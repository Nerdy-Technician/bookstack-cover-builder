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
        'next' => $next, 'preselect' => $preselect, 'logoUrl' => url('/covers/logo'),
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
            <button type="button" class="button outline" data-act="shortcuts" title="Keyboard shortcuts (?)">Shortcuts</button>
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
                    <label class="cbld-check" title="Book cards cut off the top and bottom; phone lists show a near-square middle"><input type="checkbox" data-opt="crop"> Show what's visible in BookStack</label>
                    <label class="cbld-check"><input type="checkbox" data-opt="snap" checked> Snap to guides</label>
                    <span class="text-small text-muted cbld-hint">Drag to move, or drag a box to select several. Double-click text to edit it.</span>
                </div>
            </div>

            <div class="cbld-previews card" aria-label="How the cover will look in BookStack">
                <div class="cbld-panel-head">
                    <h2 class="list-heading">How it looks in BookStack</h2>
                    <span class="text-small text-muted">Real sizes and crops</span>
                </div>
                <div class="cbld-preview-grid">
                    <figure class="cbld-pv">
                        <div class="cbld-pv-card">
                            <canvas width="680" height="280" data-preview="card" aria-hidden="true"></canvas>
                            <div class="cbld-pv-card-body">
                                <strong>{{ $entity->name }}</strong>
                                <span class="cbld-pv-line"></span><span class="cbld-pv-line short"></span>
                            </div>
                        </div>
                        <figcaption>Book card</figcaption>
                    </figure>
                    <div class="cbld-pv-stack">
                        <figure class="cbld-pv">
                            <div class="cbld-pv-row">
                                <canvas width="280" height="152" data-preview="list" aria-hidden="true"></canvas>
                                <div><strong>{{ $entity->name }}</strong><span class="cbld-pv-line"></span><span class="cbld-pv-line short"></span></div>
                            </div>
                            <figcaption>List view</figcaption>
                        </figure>
                        <figure class="cbld-pv">
                            <div class="cbld-pv-row cbld-pv-phone">
                                <canvas width="160" height="152" data-preview="phone" aria-hidden="true"></canvas>
                                <div><strong>{{ $entity->name }}</strong><span class="cbld-pv-line"></span></div>
                            </div>
                            <figcaption>List view on a phone</figcaption>
                        </figure>
                    </div>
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
                <p>Saved at 512×256. Book cards trim the top and bottom, and phone lists show a near-square middle, so keep key details central. Tick "Show what's visible" to see the safe area.</p>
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
                    <button type="button" class="button outline" data-add="emoji">Emoji…</button>
                    <label class="button outline cbld-file">Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" data-upload="layer"></label>
                </div>
                <h3 class="cbld-sub">Icons and logos</h3>
                <div class="cbld-lib-tabs">
                    <button type="button" data-lib="all">All sources</button>
                    <button type="button" data-lib="dashboard">Dashboard Icons</button>
                    <button type="button" data-lib="selfhst">selfh.st Icons</button>
                    <button type="button" data-lib="simple">Brands</button>
                    <button type="button" data-lib="emoji">Emoji</button>
                    <button type="button" data-lib="logo">Logo from website</button>
                </div>
                <div class="cbld-logo" data-logo-panel hidden>
                    <form class="cbld-search" data-logo-form>
                        <input type="text" data-logo-domain placeholder="Company website, e.g. datto.com" aria-label="Company website" autocomplete="off">
                        <button type="submit" class="button outline">Get logo</button>
                    </form>
                    <p class="text-small text-muted mb-xs">For commercial tools that aren't in the icon libraries. BookStack fetches the logo from the website and keeps a copy.</p>
                    <div class="cbld-chips" data-logo-picks aria-label="Common IT and MSP tools"></div>
                </div>
                <div class="cbld-emoji-tools" data-emoji-tools hidden>
                    <div class="cbld-chips" data-emoji-groups aria-label="Emoji categories"></div>
                    <div class="cbld-emoji-opts">
                        <label>Skin tone
                            <select data-skin>
                                <option value="0">Default</option><option value="1">Light</option><option value="2">Medium-light</option>
                                <option value="3">Medium</option><option value="4">Medium-dark</option><option value="5">Dark</option>
                            </select>
                        </label>
                        <label>Style
                            <select data-emoji-style>
                                <option value="twemoji">Twemoji</option><option value="openmoji">OpenMoji</option><option value="system">System</option>
                            </select>
                        </label>
                    </div>
                </div>
                <div class="cbld-search" data-lib-search>
                    <input type="search" data-query placeholder="Search, e.g. proxmox, jellyfin, traefik" aria-label="Search icons">
                    <select data-variant aria-label="Icon variant" hidden>
                        <option value="">Colour</option><option value="light">Light</option><option value="dark">Dark</option>
                    </select>
                </div>
                <div class="cbld-lib-meta">
                    <p class="text-small text-muted mb-xs" data-lib-info></p>
                    <label class="cbld-check" data-browse-wrap><input type="checkbox" data-browse-all> Show all icons</label>
                </div>
                <div class="cbld-results" data-results></div>
                <p class="text-small text-muted mt-xs mb-none" data-lib-credit></p>
                <p class="text-small text-muted mb-none">Clicking an icon adds it, or replaces the selected image.</p>
            </section>

            <section class="card cbld-panel" data-panel="props" hidden>
                <div data-props></div>
            </section>

            <section class="card cbld-panel" data-panel="bg" hidden>
                <div class="cbld-bg-head">
                    <h3 class="cbld-sub mt-none mb-none">Colours</h3>
                    <button type="button" class="button outline" data-act="bg-random" title="Random palette, style and pattern">Surprise me</button>
                </div>
                <div class="cbld-swatches" data-presets aria-label="Colour presets"></div>
                <div class="cbld-fields" data-bg-fields></div>
                <h3 class="cbld-sub">Overlays</h3>
                <div class="cbld-fields" data-bg-overlay-fields></div>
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

<dialog class="cbld-dialog" data-shortcuts aria-label="Keyboard shortcuts">
    <form method="dialog">
        <h3>Keyboard shortcuts</h3>
        <dl>
            <div><dt>Click, Shift-click</dt><dd>Select, add to selection</dd></div>
            <div><dt>Drag on empty space</dt><dd>Select everything in the box</dd></div>
            <div><dt><kbd>Ctrl</kbd> <kbd>A</kbd></dt><dd>Select all</dd></div>
            <div><dt>Arrow keys</dt><dd>Nudge 1px (Shift: 10px)</dd></div>
            <div><dt><kbd>Ctrl</kbd> <kbd>Z</kbd> / <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd></dt><dd>Undo / redo</dd></div>
            <div><dt><kbd>Ctrl</kbd> <kbd>C</kbd> / <kbd>Ctrl</kbd> <kbd>V</kbd></dt><dd>Copy / paste layers (also between covers)</dd></div>
            <div><dt><kbd>Ctrl</kbd> <kbd>D</kbd></dt><dd>Duplicate</dd></div>
            <div><dt><kbd>Delete</kbd></dt><dd>Delete selected</dd></div>
            <div><dt><kbd>[</kbd> / <kbd>]</kbd></dt><dd>Send backward / bring forward</dd></div>
            <div><dt>Double-click text, or <kbd>Enter</kbd></dt><dd>Edit text on the cover</dd></div>
            <div><dt>Shift while resizing</dt><dd>Keep proportions (text: scale size)</dd></div>
            <div><dt>Alt while dragging</dt><dd>Don't snap</dd></div>
            <div><dt><kbd>Esc</kbd></dt><dd>Deselect, or finish editing text</dd></div>
        </dl>
        <button class="button" value="close">Close</button>
    </form>
</dialog>

<script type="application/json" id="cbld-config">{!! json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
<style>{!! cbld_asset('editor.css') !!}</style>
<script nonce="{{ $cspNonce ?? '' }}">{!! cbld_asset('editor.js') !!}</script>
@stop
