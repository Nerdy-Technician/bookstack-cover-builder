@extends('layouts.simple')

@php
    preg_match('/^\X/u', $entity->name, $m);
    $emoji = preg_match('/\p{Extended_Pictographic}/u', $m[0] ?? '') ? $m[0] : '';
    $config = [
        'type' => $type, 'id' => $entity->id, 'slug' => $entity->slug,
        'name' => trim($emoji ? mb_substr($entity->name, mb_strlen($emoji)) : $entity->name),
        'emoji' => $emoji, 'hue' => $hue, 'shelfHues' => $shelfHues,
        'saveUrl' => url('/covers/' . $type . '/' . $entity->id), 'templatesUrl' => url('/covers/templates'),
        'backUrl' => $entity->getUrl(), 'canTemplates' => $canTemplates,
        'savedDesign' => $savedDesign, 'keywords' => $keywords, 'targets' => $targets,
        'coversUrl' => url('/covers'), 'typeLabel' => $type === 'book' ? 'book' : 'shelf',
    ];
@endphp

@section('body')
<div class="cbld" data-cbld>
    <header class="cbld-top">
        <div class="cbld-title">
            <p class="text-small mb-none"><a href="{{ url('/covers') }}">Covers</a> <span class="text-muted">/</span> <a href="{{ $entity->getUrl() }}">{{ $entity->name }}</a></p>
            <h1 class="list-heading mb-none">Cover builder</h1>
        </div>
        <div class="cbld-toolbar" role="toolbar" aria-label="Editor actions">
            <button type="button" class="button outline" data-act="undo" title="Undo (Ctrl+Z)">Undo</button>
            <button type="button" class="button outline" data-act="redo" title="Redo (Ctrl+Shift+Z)">Redo</button>
            <button type="button" class="button outline" data-act="download">Download PNG</button>
            <button type="button" class="button" data-act="save">Save as {{ $type === 'book' ? 'book' : 'shelf' }} cover</button>
        </div>
    </header>
    <p class="cbld-status text-small" data-status role="status" aria-live="polite"></p>

    <div class="cbld-main">
        <div class="cbld-stage-col">
            <div class="cbld-stage card">
                <div class="cbld-canvas" data-drop>
                    <canvas width="1024" height="512" data-canvas aria-label="Cover preview"></canvas>
                    <canvas width="1024" height="512" data-overlay class="cbld-overlay" tabindex="0" aria-label="Cover editor: click to select, drag to move"></canvas>
                </div>
                <div class="cbld-stage-tools">
                    <label class="cbld-check"><input type="checkbox" data-opt="crop"> Show square thumbnail area</label>
                    <label class="cbld-check"><input type="checkbox" data-opt="snap" checked> Snap to guides</label>
                    <span class="text-small text-muted cbld-hint">Drag to move. Corners resize, the top handle rotates. Hold Shift to keep proportions.</span>
                </div>
            </div>

            <div class="cbld-layers card">
                <div class="cbld-panel-head">
                    <h2 class="list-heading">Layers</h2>
                    <span class="cbld-layer-tools">
                        <button type="button" class="cbld-link" data-act="copy" title="Copy layer (Ctrl+C)">Copy</button>
                        <button type="button" class="cbld-link" data-act="paste" title="Paste layer (Ctrl+V), also works on other covers">Paste</button>
                        <span class="text-small text-muted">Top of the list is in front</span>
                    </span>
                </div>
                <ol class="cbld-layer-list" data-layers></ol>
            </div>

            <div class="cbld-current text-small text-muted">
                <div>Current cover @if($cover)<img src="{{ $cover }}" alt="Current cover" data-current>@else<span class="cbld-none" data-current>None</span>@endif</div>
                <p>Saved at 512×256. Book lists show a square crop of the middle, so keep key details central.</p>
            </div>
        </div>

        <aside class="cbld-side">
            <div class="cbld-tabs" role="tablist">
                <button type="button" role="tab" data-tab="add">Add</button>
                <button type="button" role="tab" data-tab="props">Selected</button>
                <button type="button" role="tab" data-tab="bg">Background</button>
                <button type="button" role="tab" data-tab="templates">Templates</button>
            </div>

            <section class="card cbld-panel" data-panel="add">
                <div class="cbld-add-row">
                    <button type="button" class="button outline" data-add="text">Text</button>
                    <button type="button" class="button outline" data-add="shape">Shape</button>
                    <button type="button" class="button outline" data-add="emoji">Emoji</button>
                    <label class="button outline cbld-file">Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" data-upload="layer"></label>
                </div>
                <h3 class="cbld-sub">Icon libraries</h3>
                <div class="cbld-lib-tabs">
                    <button type="button" data-lib="dashboard">Dashboard Icons</button>
                    <button type="button" data-lib="selfhst">selfh.st Icons</button>
                </div>
                <div class="cbld-search">
                    <input type="search" data-query placeholder="Search, e.g. proxmox, jellyfin, traefik" aria-label="Search icons">
                    <select data-variant aria-label="Icon variant" hidden>
                        <option value="">Colour</option><option value="light">Light</option><option value="dark">Dark</option>
                    </select>
                </div>
                <p class="text-small text-muted mb-xs" data-lib-info></p>
                <div class="cbld-results" data-results></div>
                <p class="text-small text-muted mt-xs mb-none" data-lib-credit></p>
                <p class="text-small text-muted mb-none">Clicking an icon adds it, or replaces the selected icon.</p>
            </section>

            <section class="card cbld-panel" data-panel="props" hidden>
                <div data-props></div>
            </section>

            <section class="card cbld-panel" data-panel="bg" hidden>
                <div class="cbld-swatches" data-presets aria-label="Colour presets"></div>
                <div class="cbld-fields" data-bg-fields></div>
                <h3 class="cbld-sub">Photo</h3>
                <div class="cbld-add-row">
                    <label class="button outline cbld-file">Choose photo<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="bg"></label>
                    <button type="button" class="button outline" data-act="bg-clear" hidden>Remove photo</button>
                </div>
                <div class="cbld-fields" data-bg-photo-fields></div>
            </section>

            <section class="card cbld-panel" data-panel="templates" hidden>
                <div data-saved-design hidden>
                    <h3 class="cbld-sub mt-none">Last saved design</h3>
                    <div class="cbld-templates" data-saved-design-slot></div>
                </div>
                <h3 class="cbld-sub mt-none">Start from</h3>
                <div class="cbld-templates" data-starters></div>
                <h3 class="cbld-sub">Shared templates</h3>
                <div class="cbld-templates" data-saved></div>
                @if(count($targets))
                    <h3 class="cbld-sub">Use this design on other {{ $type === 'book' ? 'books' : 'shelves' }}</h3>
                    <p class="text-small text-muted">Each gets its own name wherever the text says <code>{name}</code> (or this {{ $type === 'book' ? 'book' : 'shelf' }}'s name), and the design is saved as its cover.</p>
                    <details class="cbld-bulk" data-bulk>
                        <summary class="button outline">Choose {{ $type === 'book' ? 'books' : 'shelves' }}…</summary>
                        <div class="cbld-bulk-tools">
                            <button type="button" class="cbld-link" data-bulk-select="near">Same shelf</button>
                            <button type="button" class="cbld-link" data-bulk-select="all">All</button>
                            <button type="button" class="cbld-link" data-bulk-select="none">None</button>
                        </div>
                        <ul class="cbld-bulk-list" data-bulk-list></ul>
                        <label class="cbld-check"><input type="checkbox" data-bulk-emoji checked> Use each one's own emoji for emoji layers</label>
                        <button type="button" class="button" data-bulk-apply disabled>Apply to 0</button>
                        <p class="text-small mb-none" data-bulk-status role="status" aria-live="polite"></p>
                    </details>
                @endif
                @if($canTemplates)
                    <form class="cbld-save-tpl" data-save-tpl>
                        <input type="text" maxlength="60" placeholder="Template name" aria-label="Template name" required>
                        <button type="submit" class="button outline">Save current design</button>
                    </form>
                    <p class="text-small text-muted mb-none">Text containing <code>{name}</code> becomes each book's name when the template is used.</p>
                @endif
            </section>
        </aside>
    </div>
</div>

<script type="application/json" id="cbld-config">{!! json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
<style>{!! cbld_asset('editor.css') !!}</style>
<script nonce="{{ $cspNonce ?? '' }}">{!! cbld_asset('editor.js') !!}</script>
@stop
