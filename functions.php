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
 *   GET  /covers/logo?domain=example.com   fetch a company's logo from its website (server-side, cached)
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

/* ---------------------------------------------------------------------------
 * Brand logos by website. Fetched on the server so the result is same-origin (the canvas can
 * still be exported) and works for commercial tools no icon library carries.
 * Locked down: editors only, public DNS names only (private/reserved IPs refused, IP pinned per
 * request), HTTPS, 2 MB cap, images only, max 3 redirects, results cached for 30 days.
 * ------------------------------------------------------------------------- */
function cbld_can_edit_any(): bool
{
    return !user()->isGuest() && (userCan('book-update-all') || userCan('bookshelf-update-all')
        || userCan('book-update-own') || userCan('bookshelf-update-own') || userCan('settings-manage'));
}

function cbld_clean_domain(string $input): ?string
{
    $d = strtolower(trim($input));
    $d = preg_replace('#^[a-z]+://#', '', $d);
    $d = preg_replace('#[/?\#:].*$#', '', $d);
    $d = preg_replace('/^www\./', '', $d);
    return preg_match('/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/', $d) ? $d : null;
}

/** Resolve a host to a public IPv4 address, or null if it resolves anywhere private/reserved. */
function cbld_public_ip(string $host): ?string
{
    $ips = @gethostbynamel($host) ?: [];
    if (!$ips) {
        return null;
    }
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return null;
        }
    }
    return $ips[0];
}

/** GET a URL with the host pinned to a checked public IP. Returns [body, contentType, finalUrl] or null. */
function cbld_http_get(string $url, int $maxBytes, int $redirects = 3): ?array
{
    $parts = parse_url($url);
    if (($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) || isset($parts['user'])
        || (isset($parts['port']) && (int) $parts['port'] !== 443)) {
        return null; // HTTPS on 443 only, so the pinned address below always applies
    }
    $host = strtolower($parts['host']);
    $ip = cbld_public_ip($host);
    if (!$ip) {
        return null;
    }
    $body = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RESOLVE => [$host . ':443:' . $ip],
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_PROXY => '',
        CURLOPT_NOPROXY => '*',
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (BookStack Cover Builder logo fetch)',
        CURLOPT_HTTPHEADER => ['Accept: text/html,image/*;q=0.9,*/*;q=0.5'],
        CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$body, $maxBytes) {
            $body .= $chunk;
            return strlen($body) > $maxBytes ? 0 : strlen($chunk); // abort oversized downloads
        },
    ]);
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $type = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    $location = (string) curl_getinfo($ch, CURLINFO_REDIRECT_URL);
    $connected = (string) curl_getinfo($ch, CURLINFO_PRIMARY_IP);
    curl_close($ch);
    if ($connected !== '' && $connected !== $ip) {
        return null; // defence in depth: only accept what came from the checked address
    }
    if ($code >= 300 && $code < 400 && $location && $redirects > 0) {
        return cbld_http_get($location, $maxBytes, $redirects - 1);
    }
    if ($code !== 200 || $body === '' || strlen($body) > $maxBytes) {
        return null;
    }
    return [$body, strtolower($type), $url];
}

/** Sniff an image and return [mime, pixels] (SVG counts as very large), or null if not an image. */
function cbld_image_info(string $bytes): ?array
{
    $head = ltrim(substr($bytes, 0, 512));
    if (stripos($head, '<svg') !== false || (str_starts_with($head, '<?xml') && stripos(substr($bytes, 0, 2048), '<svg') !== false)) {
        return ['image/svg+xml', 100000];
    }
    if (str_starts_with($bytes, "\x00\x00\x01\x00")) { // .ico: largest entry
        $count = unpack('v', substr($bytes, 4, 2))[1] ?? 0;
        $best = 0;
        for ($i = 0; $i < min($count, 20); $i++) {
            $w = ord($bytes[6 + $i * 16] ?? "\0") ?: 256;
            $best = max($best, $w);
        }
        return ['image/x-icon', $best * $best];
    }
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info['mime'], ['image/png', 'image/jpeg', 'image/gif', 'image/webp'])) {
        return null;
    }
    return [$info['mime'], $info[0] * $info[1]];
}

function cbld_fetch_logo(string $domain): ?array
{
    $candidates = [];
    $page = cbld_http_get('https://' . $domain . '/', 1500000) ?? cbld_http_get('https://www.' . $domain . '/', 1500000);
    if ($page && str_contains($page[1], 'html')) {
        $base = $page[2];
        $doc = new \DOMDocument();
        @$doc->loadHTML(substr($page[0], 0, 400000));
        $abs = function (string $href) use ($base) {
            if (preg_match('#^https://#i', $href)) return $href;
            if (str_starts_with($href, '//')) return 'https:' . $href;
            $b = parse_url($base);
            return 'https://' . $b['host'] . (str_starts_with($href, '/') ? $href : rtrim(dirname($b['path'] ?? '/'), '/') . '/' . $href);
        };
        foreach ($doc->getElementsByTagName('link') as $link) {
            $rel = strtolower($link->getAttribute('rel'));
            $href = trim($link->getAttribute('href'));
            if (!$href || str_starts_with($href, 'data:')) continue;
            if ($rel === 'manifest') {
                $man = cbld_http_get($abs($href), 300000);
                $json = $man ? json_decode($man[0], true) : null;
                foreach (($json['icons'] ?? []) as $ic) {
                    if (!empty($ic['src'])) $candidates[] = $abs(preg_match('#^https?://#', $ic['src']) ? $ic['src'] : (str_starts_with($ic['src'], '/') ? $ic['src'] : dirname(parse_url($abs($href), PHP_URL_PATH)) . '/' . $ic['src']));
                }
            } elseif (preg_match('/(^|\s)(apple-touch-icon(-precomposed)?|icon|shortcut icon|mask-icon)(\s|$)/', $rel)) {
                $candidates[] = $abs($href);
            }
        }
    }
    $candidates[] = 'https://' . $domain . '/apple-touch-icon.png';
    $candidates[] = 'https://www.google.com/s2/favicons?domain=' . rawurlencode($domain) . '&sz=256';
    $candidates[] = 'https://icons.duckduckgo.com/ip3/' . rawurlencode($domain) . '.ico';

    $best = null;
    foreach (array_slice(array_unique($candidates), 0, 12) as $url) {
        $got = cbld_http_get($url, 2000000);
        $info = $got ? cbld_image_info($got[0]) : null;
        if ($info && (!$best || $info[1] > $best['px'])) {
            $best = ['bytes' => $got[0], 'mime' => $info[0], 'px' => $info[1]];
            if ($info[1] >= 180 * 180) break; // good enough
        }
    }
    return $best;
}

function cbld_asset(string $file): string
{
    return (string) @file_get_contents(__DIR__ . '/assets/' . $file);
}

Theme::listen('routes_register_web_auth', function ($router) {
    $router->get('/covers', function () {
        $shelfNames = Bookshelf::visible()->pluck('name', 'id'); // only shelves this user may see
        $bookShelves = [];
        foreach (\Illuminate\Support\Facades\DB::table('bookshelves_books')->orderBy('order')->get() as $r) {
            if (isset($shelfNames[$r->bookshelf_id])) $bookShelves[$r->book_id][] = $shelfNames[$r->bookshelf_id];
        }
        $rows = ['bookshelf' => [], 'book' => []];
        foreach (['bookshelf' => Bookshelf::visible()->orderBy('name')->get(), 'book' => Book::visible()->orderBy('name')->get()] as $type => $items) {
            foreach ($items as $e) {
                if (!userCan($type . '-update', $e)) continue;
                $rows[$type][] = [
                    'id' => $e->id, 'name' => $e->name, 'plain' => cbld_plain_name($e->name), 'emoji' => cbld_leading_emoji($e->name),
                    'cover' => cbld_cover_url($e), 'hue' => cbld_hue($e), 'url' => $e->getUrl(),
                    'shelves' => $type === 'book' ? ($bookShelves[$e->id] ?? []) : [],
                    'updated' => $e->updated_at?->toIso8601String(),
                    'designed' => ($f = cbld_design_file($type, $e->id)) && is_file($f),
                ];
            }
        }
        return view('cover-builder.index', ['rows' => $rows]);
    });

    $router->get('/covers/logo', function (Request $request) {
        if (!cbld_can_edit_any()) abort(403);
        $domain = cbld_clean_domain((string) $request->query('domain'));
        if (!$domain) {
            return response()->json(['message' => 'Enter a website like datto.com'], 422);
        }
        $dir = theme_path('cover-builder-data/logos');
        $cached = $dir ? glob($dir . '/' . $domain . '.*') : [];
        $file = $cached[0] ?? null;
        if (!$file || filemtime($file) < time() - 30 * 86400) {
            $logo = cbld_fetch_logo($domain);
            if (!$logo) {
                return response()->json(['message' => 'No logo found for ' . $domain . '. Try the company\'s main website, or upload the logo.'], 404);
            }
            $ext = ['image/svg+xml' => 'svg', 'image/x-icon' => 'ico', 'image/png' => 'png', 'image/jpeg' => 'jpg', 'image/gif' => 'gif', 'image/webp' => 'webp'][$logo['mime']];
            if ($dir) {
                if (!is_dir($dir)) @mkdir($dir, 0775, true);
                foreach ($cached as $old) @unlink($old);
                $file = $dir . '/' . $domain . '.' . $ext;
                @file_put_contents($file, $logo['bytes']);
            }
            $bytes = $logo['bytes']; $mime = $logo['mime'];
        } else {
            $bytes = file_get_contents($file);
            $mime = cbld_image_info($bytes)[0] ?? 'application/octet-stream';
        }
        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
            // never let a fetched SVG run anything if it's opened directly
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ]);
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
        $next = null;
        if (request()->query('queue') === 'missing') {
            $items = $type === 'book' ? Book::visible()->orderBy('name')->get() : Bookshelf::visible()->orderBy('name')->get();
            $missing = $items->filter(fn ($i) => $i->id !== $e->id && userCan($type . '-update', $i) && !cbld_cover_url($i))->values();
            $after = $missing->first(fn ($i) => strcasecmp($i->name, $e->name) > 0) ?? $missing->first();
            if ($after) $next = ['name' => $after->name, 'url' => url('/covers/' . $type . '/' . $after->id . '?queue=missing'), 'left' => $missing->count()];
        }
        $preselect = array_values(array_filter(array_map('intval', explode(',', (string) request()->query('apply')))));
        $designFile = cbld_design_file($type, $e->id);
        $saved = $designFile && is_readable($designFile) ? json_decode((string) file_get_contents($designFile), true) : null;
        return view('cover-builder.editor', [
            'entity' => $e, 'type' => $type, 'hue' => cbld_hue($e), 'shelfHues' => $shelfHues,
            'cover' => cbld_cover_url($e), 'canTemplates' => cbld_can_manage_templates(),
            'savedDesign' => $saved, 'keywords' => cbld_keywords($e), 'targets' => cbld_targets($e, $type),
            'next' => $next, 'preselect' => $preselect,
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
