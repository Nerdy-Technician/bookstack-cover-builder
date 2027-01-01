<?php
/**
 * Cover Builder for BookStack (theme module).
 *
 *   GET  /covers                           books & shelves you can edit, with their covers
 *   GET  /covers/{book|bookshelf}/{id}     the editor
 *   POST /covers/{book|bookshelf}/{id}     save a PNG as the cover (multipart "image", optional "design")
 *   GET  /covers/templates                 shared templates (JSON)
 *   POST /covers/templates                 save a template
 *   POST /covers/templates/{id}/delete     delete a template
 *
 * Covers are rendered in the browser and saved through BookStack's own cover handling.
 * Shared templates and each cover's editable design are stored in the theme folder
 * (cover-builder-data/) so they survive module updates.
 */

use BookStack\Entities\Models\Book;
use BookStack\Entities\Models\Bookshelf;
use BookStack\Facades\Theme;
use Illuminate\Http\Request;

// Note: function declarations below exist before this file runs, so guard with a constant, not function_exists()
if (!class_exists(Theme::class) || defined('CBLD_LOADED')) {
    return; // theme API missing, or the module is loaded twice
}
define('CBLD_LOADED', true);

function cbld_norm(string $s): string
{
    return strtolower(preg_replace('/[^\p{L}\p{N}]+/u', '', $s));
}

/** A stable hue per shelf (books use their first shelf's), so covers can match shelf colours. */
function cbld_hue(Book|Bookshelf $e): int
{
    $name = $e->name;
    if ($e instanceof Book) {
        $shelf = \Illuminate\Support\Facades\DB::table('bookshelves_books')
            ->join('entities', function ($j) {
                $j->on('entities.id', '=', 'bookshelves_books.bookshelf_id')->where('entities.type', 'bookshelf');
            })
            ->whereNull('entities.deleted_at')->where('bookshelves_books.book_id', $e->id)
            ->orderBy('bookshelves_books.order')->value('entities.name');
        $name = $shelf ?: $name;
    }
    return crc32(cbld_norm($name)) % 360;
}

function cbld_entity(string $type, int $id): Book|Bookshelf
{
    $entity = match ($type) {
        'book' => Book::visible()->find($id),
        'bookshelf' => Bookshelf::visible()->find($id),
        default => null,
    };
    if (!$entity) {
        abort(404);
    }
    if (!userCan($type . '-update', $entity)) {
        abort(403);
    }
    return $entity;
}

function cbld_cover_url(Book|Bookshelf $e): ?string
{
    try {
        $img = $e->coverInfo()->getImage();
        return $img ? $img->url : null;
    } catch (\Throwable $ex) {
        return null;
    }
}

function cbld_can_manage_templates(): bool
{
    return userCan('settings-manage') || userCan('book-update-all') || userCan('bookshelf-update-all');
}

function cbld_templates_file(): ?string
{
    $base = theme_path('cover-builder-data');
    return $base ? $base . '/templates.json' : null;
}

function cbld_templates(): array
{
    $f = cbld_templates_file();
    return $f && is_readable($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
}

function cbld_save_templates(array $list): void
{
    $f = cbld_templates_file();
    if (!$f) {
        abort(500, 'No theme folder to store templates in');
    }
    if (!is_dir(dirname($f))) {
        mkdir(dirname($f), 0775, true);
    }
    file_put_contents($f . '.tmp', json_encode(array_values($list), JSON_UNESCAPED_SLASHES));
    rename($f . '.tmp', $f);
}

/** Where a cover's editable design is kept, so "Redesign" reopens the layers from any browser. */
function cbld_design_file(string $type, int $id): ?string
{
    $base = theme_path('cover-builder-data');
    return $base ? $base . '/designs/' . $type . '-' . $id . '.json' : null;
}

function cbld_leading_emoji(string $name): string
{
    preg_match('/^\X/u', $name, $m);
    return preg_match('/\p{Extended_Pictographic}/u', $m[0] ?? '') ? $m[0] : '';
}

function cbld_plain_name(string $name): string
{
    $e = cbld_leading_emoji($name);
    return trim($e ? mb_substr($name, mb_strlen($e)) : $name);
}

/** Words to suggest icons from: the name plus tag names/values (e.g. service=proxmox). */
function cbld_keywords(Book|Bookshelf $e): array
{
    $words = preg_split('/[^\p{L}\p{N}]+/u', strtolower(cbld_plain_name($e->name)));
    foreach ($e->tags as $t) {
        // "Proxmox VE 9.2.0" -> proxmox, (ve dropped as too short), and the whole value for multi-word icon names
        foreach ([$t->value, $t->name] as $v) {
            $v = strtolower((string) $v);
            $words = array_merge($words, preg_split('/[^\p{L}\p{N}]+/u', $v));
            if (str_contains($v, ' ') && !preg_match('/\d/', $v)) {
                $words[] = str_replace(' ', '-', $v);
            }
        }
    }
    $stop = ['the', 'and', 'for', 'with', 'docs', 'guide', 'notes', 'home', 'lab', 'homelab', 'type', 'host', 'status', 'service', 'ip', 'os'];
    return array_values(array_unique(array_filter(array_map('trim', $words), fn ($w) => mb_strlen($w) >= 3 && !in_array($w, $stop) && !preg_match('/^[\d.]+$/', $w))));
}

/** Other books/shelves this user can edit, for "Apply to others". Same-shelf books first. */
function cbld_targets(Book|Bookshelf $e, string $type): array
{
    $near = [];
    if ($e instanceof Book) {
        $shelfIds = \Illuminate\Support\Facades\DB::table('bookshelves_books')->where('book_id', $e->id)->pluck('bookshelf_id');
        $near = \Illuminate\Support\Facades\DB::table('bookshelves_books')->whereIn('bookshelf_id', $shelfIds)->pluck('book_id')->flip()->all();
    }
    $items = $type === 'book' ? Book::visible()->orderBy('name')->get() : Bookshelf::visible()->orderBy('name')->get();
    $out = [];
    foreach ($items as $i) {
        if ($i->id === $e->id || !userCan($type . '-update', $i)) {
            continue;
        }
        $out[] = ['id' => $i->id, 'name' => cbld_plain_name($i->name), 'emoji' => cbld_leading_emoji($i->name), 'near' => isset($near[$i->id])];
    }
    usort($out, fn ($a, $b) => [$b['near'], $a['name']] <=> [$a['near'], $b['name']]);
    return $out;
}

function cbld_asset(string $file): string
{
    return (string) @file_get_contents(__DIR__ . '/assets/' . $file);
}

Theme::listen('routes_register_web_auth', function ($router) {
    $router->get('/covers', function () {
        $rows = [];
        foreach (['bookshelf' => Bookshelf::visible()->orderBy('name')->get(), 'book' => Book::visible()->orderBy('name')->get()] as $type => $items) {
            foreach ($items as $e) {
                if (userCan($type . '-update', $e)) {
                    $rows[$type][] = ['id' => $e->id, 'name' => $e->name, 'cover' => cbld_cover_url($e), 'hue' => cbld_hue($e)];
                }
            }
        }
        return view('cover-builder.index', ['rows' => $rows]);
    });

    $router->get('/covers/templates', function () {
        return response()->json(array_map(fn ($t) => $t + ['mine' => ($t['by_id'] ?? null) === user()->id], cbld_templates()));
    });

    $router->post('/covers/templates', function (Request $request) {
        if (!cbld_can_manage_templates()) {
            abort(403);
        }
        $request->validate(['name' => ['required', 'string', 'max:60'], 'design' => ['required', 'string', 'max:3000000']]);
        $design = json_decode($request->input('design'), true);
        if (!is_array($design) || !isset($design['layers'])) {
            abort(422, 'Invalid design');
        }
        $list = cbld_templates();
        array_unshift($list, [
            'id' => bin2hex(random_bytes(6)), 'name' => $request->input('name'), 'design' => $design,
            'by' => user()->name, 'by_id' => user()->id, 'at' => date(DATE_ATOM),
        ]);
        cbld_save_templates(array_slice($list, 0, 60));
        return response()->json(['ok' => true]);
    });

    $router->post('/covers/templates/{tid}/delete', function (string $tid) {
        if (!cbld_can_manage_templates()) {
            abort(403);
        }
        cbld_save_templates(array_filter(cbld_templates(), fn ($t) => $t['id'] !== $tid));
        return response()->json(['ok' => true]);
    });

    $router->get('/covers/{type}/{id}', function (string $type, int $id) {
        $e = cbld_entity($type, $id);
        $shelfHues = Bookshelf::visible()->get()->map(fn ($s) => cbld_hue($s))->unique()->values()->all();
        $designFile = cbld_design_file($type, $e->id);
        $saved = $designFile && is_readable($designFile) ? json_decode((string) file_get_contents($designFile), true) : null;
        return view('cover-builder.editor', [
            'entity' => $e, 'type' => $type, 'hue' => cbld_hue($e), 'shelfHues' => $shelfHues,
            'cover' => cbld_cover_url($e), 'canTemplates' => cbld_can_manage_templates(),
            'savedDesign' => $saved, 'keywords' => cbld_keywords($e), 'targets' => cbld_targets($e, $type),
        ]);
    })->where('type', 'book|bookshelf');

    $router->post('/covers/{type}/{id}', function (Request $request, string $type, int $id) {
        $e = cbld_entity($type, $id);
        $request->validate(['image' => ['required', 'file', 'mimes:png', 'max:8000'], 'design' => ['nullable', 'string', 'max:6000000']]);
        app(\BookStack\Entities\Repos\BaseRepo::class)->updateCoverImage($e, $request->file('image'));
        // keep the editable design next to the cover (best effort: the cover is what matters)
        $design = json_decode((string) $request->input('design'), true);
        $file = cbld_design_file($type, $e->id);
        if (is_array($design) && isset($design['layers']) && $file) {
            if (!is_dir(dirname($file))) {
                @mkdir(dirname($file), 0775, true);
            }
            @file_put_contents($file, json_encode($design + ['savedAt' => date(DATE_ATOM)], JSON_UNESCAPED_SLASHES));
        }
        \BookStack\Facades\Activity::add($type . '_update', $e); // shows in the audit log like any edit
        return response()->json(['ok' => true, 'cover' => cbld_cover_url($e->refresh()), 'url' => $e->getUrl()]);
    })->where('type', 'book|bookshelf');
});

// "Covers" link in the header for anyone who can edit books or shelves
Theme::listen('theme_register_views', function ($views) {
    try {
        $views->renderAfter('layouts.parts.header-links-start', 'cover-builder.header-link');
    } catch (\Throwable $e) {
        // header partial renamed in a future BookStack: no header link, /covers still works
    }
});

// "Cover" block on book and shelf pages (admins can move/hide it in the layout settings)
if (interface_exists(\BookStack\View\ViewBlockInterface::class)) {
    class CbldCoverBlock implements \BookStack\View\ViewBlockInterface
    {
        public static function getId(): string { return 'cover-builder_cover'; }
        public static function getLabel(): string { return 'Cover builder'; }
        public function getView(array $viewData): string { return 'cover-builder.block'; }
        public function getViewData(array $viewData): array
        {
            $e = $viewData['book'] ?? $viewData['shelf'] ?? null;
            return ['cbldEntity' => ($e instanceof Book || $e instanceof Bookshelf) ? $e : null];
        }
    }

    Theme::listen('view_blocks_register', function ($manager) {
        try {
            $manager->register('books-show', 'right', CbldCoverBlock::class);
            $manager->register('shelves-show', 'right', CbldCoverBlock::class);
        } catch (\Throwable $e) {
            // layout API changed: the block just doesn't appear; /covers still works
        }
    });
}
