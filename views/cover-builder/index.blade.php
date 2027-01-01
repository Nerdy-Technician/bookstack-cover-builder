@extends('layouts.simple')

@php
    $stats = [];
    foreach (['book', 'bookshelf'] as $t) {
        $all = count($rows[$t]);
        $with = count(array_filter($rows[$t], function ($r) { return (bool) $r['cover']; }));
        $firstMissing = null;
        foreach ($rows[$t] as $r) { if (!$r['cover']) { $firstMissing = $r; break; } }
        $stats[$t] = ['all' => $all, 'with' => $with, 'pct' => $all ? round($with / $all * 100) : 0, 'first' => $firstMissing];
    }
@endphp

@section('body')
<div class="container cbldx" data-covers>
    <div class="card content-wrap auto-height cbldx-head">
        <div class="cbldx-title">
            <h1 class="list-heading mb-xs">Covers</h1>
            <p class="text-muted mb-none">Design covers for the books and shelves you can edit.</p>
        </div>
        <div class="cbldx-stats">
            @foreach(['book' => 'Books', 'bookshelf' => 'Shelves'] as $t => $label)
                @if($stats[$t]['all'])
                    <div class="cbldx-stat">
                        <div class="cbldx-stat-top"><strong>{{ $stats[$t]['with'] }} of {{ $stats[$t]['all'] }}</strong> <span class="text-muted">{{ strtolower($label) }} have a cover</span></div>
                        <div class="cbldx-bar" role="progressbar" aria-valuenow="{{ $stats[$t]['pct'] }}" aria-valuemin="0" aria-valuemax="100" aria-label="{{ $label }} with covers"><span style="width: {{ $stats[$t]['pct'] }}%"></span></div>
                        @if($stats[$t]['first'])
                            <a class="button outline cbldx-next" href="{{ url('/covers/' . $t . '/' . $stats[$t]['first']['id'] . '?queue=missing') }}">Design {{ $stats[$t]['all'] - $stats[$t]['with'] }} without a cover, one by one</a>
                        @endif
                    </div>
                @endif
            @endforeach
        </div>
    </div>

    <div class="card content-wrap auto-height">
        <div class="cbldx-toolbar">
            <div class="cbldx-seg" role="tablist" aria-label="Type">
                <button type="button" data-type="book" class="on">Books <span>{{ $stats['book']['all'] }}</span></button>
                <button type="button" data-type="bookshelf">Shelves <span>{{ $stats['bookshelf']['all'] }}</span></button>
            </div>
            <input type="search" data-q placeholder="Search by name or shelf" aria-label="Search covers">
            <select data-filter aria-label="Show">
                <option value="all">All</option>
                <option value="missing">Without a cover</option>
                <option value="has">With a cover</option>
            </select>
            <select data-sort aria-label="Sort">
                <option value="name">Name</option>
                <option value="updated">Recently updated</option>
            </select>
            <label class="cbldx-check" data-group-wrap><input type="checkbox" data-group checked> Group by shelf</label>
        </div>
        <div class="cbldx-selbar" data-selbar hidden>
            <span data-selcount></span>
            <a class="button" data-sel-design href="#">Design one and apply to the rest</a>
            <button type="button" class="button outline" data-sel-clear>Clear selection</button>
        </div>
        <p class="text-muted text-small" data-empty hidden>Nothing matches. Try a different search or filter.</p>
        <div data-list></div>
    </div>
</div>

<script type="application/json" id="cbldx-data">{!! json_encode(['rows' => $rows, 'base' => url('/covers')], JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
<style>
    .cbldx-head { display: flex; flex-wrap: wrap; gap: 1.25rem 2rem; justify-content: space-between; align-items: flex-start; }
    .cbldx-stats { display: flex; flex-wrap: wrap; gap: 1.25rem 2rem; }
    .cbldx-stat { min-width: 230px; display: flex; flex-direction: column; gap: .45rem; }
    .cbldx-stat-top { font-size: .9rem; }
    .cbldx-bar { height: 8px; border-radius: 4px; background: rgba(127,127,127,.18); overflow: hidden; }
    .cbldx-bar span { display: block; height: 100%; background: var(--color-positive); border-radius: 4px; }
    .cbldx-next { align-self: flex-start; font-size: .85rem; }
    .cbldx-toolbar { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; margin-bottom: 1rem; }
    .cbldx-toolbar input[type="search"] { flex: 1 1 220px; }
    .cbldx-toolbar select { width: auto; }
    .cbldx-seg { display: inline-flex; border: 1px solid rgba(127,127,127,.35); border-radius: 6px; overflow: hidden; }
    .cbldx-seg button { padding: .4rem .8rem; border: 0; background: none; color: inherit; cursor: pointer; font-size: .88rem; }
    .cbldx-seg button + button { border-inline-start: 1px solid rgba(127,127,127,.35); }
    .cbldx-seg button.on { background: var(--color-primary); color: #fff; }
    .cbldx-seg span { opacity: .7; font-size: .8em; margin-inline-start: .2rem; }
    .cbldx-check { display: inline-flex; align-items: center; gap: .4rem; margin: 0; font-weight: 400; font-size: .88rem; }
    .cbldx-check input { width: auto; margin: 0; }
    .cbldx-selbar { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; padding: .6rem .8rem; margin-bottom: 1rem; border-radius: 8px;
        background: color-mix(in srgb, var(--color-primary) 9%, transparent); border: 1px solid color-mix(in srgb, var(--color-primary) 30%, transparent); }
    .cbldx-group { margin-bottom: 1.5rem; }
    .cbldx-group h2 { font-size: 1rem; margin: 0 0 .6rem; display: flex; gap: .5rem; align-items: baseline; }
    .cbldx-group h2 span { font-weight: 400; color: var(--color-text-muted, #777); font-size: .85rem; }
    .cbldx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1.5rem 1.25rem; }
    .cbldx-item { position: relative; display: flex; flex-direction: column; gap: .3rem; }
    .cbldx-item > a { color: inherit; text-decoration: none; display: flex; flex-direction: column; gap: .3rem; }
    .cbldx-img { position: relative; display: block; aspect-ratio: 2 / 1; border-radius: 8px; overflow: hidden; border: 1px solid rgba(127,127,127,.2); }
    .cbldx-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cbldx-ph { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; font-size: 2rem; font-weight: 700;
        color: rgba(255,255,255,.92); background: linear-gradient(135deg, hsl(var(--h) 55% 46%), hsl(calc(var(--h) + 40) 60% 30%)); }
    .cbldx-missing { position: absolute; left: .45rem; bottom: .45rem; padding: .05rem .5rem; border-radius: 999px; font-size: .7rem;
        color: #fff; background: rgba(0,0,0,.55); }
    .cbldx-item > a:hover .cbldx-img, .cbldx-item > a:focus-visible .cbldx-img, .cbldx-item.sel .cbldx-img {
        border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent); }
    /* what clicking does, shown on hover over the cover */
    .cbldx-act { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; opacity: 0;
        background: rgba(0,0,0,.45); color: #fff; font-weight: 600; font-size: .9rem; transition: opacity .15s; }
    .cbldx-act span { padding: .35rem .9rem; border-radius: 999px; background: rgba(0,0,0,.55); border: 1px solid rgba(255,255,255,.35); }
    .cbldx-item > a:hover .cbldx-act, .cbldx-item > a:focus-visible .cbldx-act { opacity: 1; }
    .cbldx-name { font-weight: 600; font-size: .95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: .15rem; }
    .cbldx-meta { display: flex; justify-content: space-between; align-items: baseline; gap: .5rem; font-size: .8rem; }
    .cbldx-meta a { color: var(--color-text-muted, #888); text-decoration: underline; text-decoration-color: rgba(127,127,127,.4); text-underline-offset: 2px; }
    .cbldx-meta a:hover { color: var(--color-primary); }
    /* selection checkbox sits beside the name, never on the cover: faint until hovered or selecting */
    .cbldx-title { display: flex; align-items: center; gap: .5rem; min-width: 0; margin-top: .15rem; }
    .cbldx-title .cbldx-name { margin-top: 0; color: inherit; text-decoration: none; }
    .cbldx-title .cbldx-name:hover { color: var(--color-primary); }
    .cbldx-pickwrap { flex: none; display: inline-flex; margin: 0; opacity: .3; transition: opacity .15s; cursor: pointer; }
    .cbldx-pick { width: 1rem; height: 1rem; margin: 0; cursor: pointer; accent-color: var(--color-primary); }
    .cbldx-item:hover .cbldx-pickwrap, .cbldx-item.sel .cbldx-pickwrap, .cbldx-pickwrap:focus-within, [data-covers].selecting .cbldx-pickwrap { opacity: 1; }
    @media (hover: none) { .cbldx-pickwrap { opacity: 1; } .cbldx-act { display: none; } }
    @media (prefers-reduced-motion: reduce) { .cbldx-act, .cbldx-pickwrap { transition: none; } }
</style>
<script nonce="{{ $cspNonce ?? '' }}">
(function () {
    var D = JSON.parse(document.getElementById('cbldx-data').textContent);
    var $ = function (s) { return document.querySelector(s); };
    var type = 'book', picked = {};
    try { var saved = JSON.parse(sessionStorage.getItem('cbldx') || '{}'); if (saved.type) type = saved.type; } catch (e) {}

    function el(tag, attrs, kids) {
        var n = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) {
            if (k === 'class') n.className = attrs[k]; else if (k === 'text') n.textContent = attrs[k];
            else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
        });
        (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
        return n;
    }
    // "Lab Docs: Network Overview" -> NO, "SRV01" -> SRV01, "Rewst Flows" -> RF
    function monogram(name) {
        var part = name.indexOf(':') > -1 ? name.slice(name.indexOf(':') + 1) : name;
        var words = part.split(/[\s\-_/]+/).map(function (w) { return w.replace(/[^\p{L}\p{N}]/gu, ''); }).filter(Boolean);
        var coded = words.filter(function (w) { return /\d/.test(w) && w.length <= 5; }).pop();
        return coded ? coded.toUpperCase() : (words.slice(0, 2).map(function (w) { return w[0]; }).join('') || '?').toUpperCase();
    }
    function ago(iso) {
        if (!iso) return '';
        var d = (Date.now() - Date.parse(iso)) / 1000, u = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
        for (var i = 0; i < u.length; i++) { var n = Math.floor(d / u[i][0]); if (n >= 1) return n + ' ' + u[i][1] + (n > 1 ? 's' : '') + ' ago'; }
        return 'just now';
    }
    function card(r) {
        var href = D.base + '/' + type + '/' + r.id;
        var img = r.cover ? el('img', { src: r.cover, alt: '', loading: 'lazy' })
            : el('span', { class: 'cbldx-ph', style: '--h:' + r.hue, text: r.emoji || monogram(r.plain || r.name) });
        var box = el('span', { class: 'cbldx-img' }, [img, r.cover ? null : el('span', { class: 'cbldx-missing', text: 'No cover' }),
            el('span', { class: 'cbldx-act', 'aria-hidden': 'true' }, [el('span', { text: r.cover ? 'Redesign' : 'Design cover' })])]);
        var pick = el('input', { type: 'checkbox', class: 'cbldx-pick', 'aria-label': 'Select ' + r.name });
        pick.checked = !!picked[r.id];
        var item = el('div', { class: 'cbldx-item' + (picked[r.id] ? ' sel' : '') }, [
            el('a', { href: href, title: (r.cover ? 'Redesign' : 'Design') + ' the cover for ' + r.name }, [box]),
            el('div', { class: 'cbldx-title' }, [
                el('label', { class: 'cbldx-pickwrap', title: 'Select to design several at once' }, [pick]),
                el('a', { class: 'cbldx-name', href: href, text: r.name })
            ]),
            el('span', { class: 'cbldx-meta' }, [
                el('span', { class: 'text-muted', text: r.updated ? 'Updated ' + ago(r.updated) : '' }),
                el('a', { href: r.url, text: type === 'book' ? 'Open book' : 'Open shelf' })
            ])
        ]);
        pick.addEventListener('change', function () {
            if (pick.checked) picked[r.id] = r; else delete picked[r.id];
            item.classList.toggle('sel', pick.checked);
            selbar();
        });
        return item;
    }
    function selbar() {
        var ids = Object.keys(picked);
        $('[data-selbar]').hidden = !ids.length;
        $('[data-covers]').classList.toggle('selecting', ids.length > 0);
        $('[data-selcount]').textContent = ids.length + ' selected';
        var first = ids[0], rest = ids.slice(1);
        $('[data-sel-design]').href = first ? D.base + '/' + type + '/' + first + (rest.length ? '?apply=' + rest.join(',') : '') : '#';
        $('[data-sel-design]').textContent = rest.length ? 'Design one and apply to the other ' + rest.length : 'Design the selected cover';
    }
    function render() {
        try { sessionStorage.setItem('cbldx', JSON.stringify({ type: type })); } catch (e) {}
        document.querySelectorAll('[data-type]').forEach(function (b) { b.classList.toggle('on', b.dataset.type === type); });
        $('[data-group-wrap]').hidden = type !== 'book';
        var q = $('[data-q]').value.trim().toLowerCase(), f = $('[data-filter]').value, sort = $('[data-sort]').value;
        var rows = (D.rows[type] || []).filter(function (r) {
            if (f === 'missing' && r.cover) return false;
            if (f === 'has' && !r.cover) return false;
            return !q || (r.name + ' ' + (r.shelves || []).join(' ')).toLowerCase().indexOf(q) > -1;
        });
        rows.sort(function (a, b) { return sort === 'updated' ? String(b.updated).localeCompare(String(a.updated)) : a.plain.localeCompare(b.plain); });
        var list = $('[data-list]');
        list.textContent = '';
        $('[data-empty]').hidden = rows.length > 0;
        var groups = [['', rows]];
        if (type === 'book' && $('[data-group]').checked) {
            var by = {};
            rows.forEach(function (r) { (r.shelves.length ? r.shelves : ['Not on a shelf']).forEach(function (s) { (by[s] = by[s] || []).push(r); }); });
            groups = Object.keys(by).sort(function (a, b) { return (a === 'Not on a shelf') - (b === 'Not on a shelf') || a.localeCompare(b); }).map(function (k) { return [k, by[k]]; });
        }
        groups.forEach(function (g) {
            var missing = g[1].filter(function (r) { return !r.cover; }).length;
            var sec = el('section', { class: 'cbldx-group' });
            if (g[0]) sec.appendChild(el('h2', {}, [g[0], el('span', { text: g[1].length + (missing ? ', ' + missing + ' without a cover' : ', all have covers') })]));
            var grid = el('div', { class: 'cbldx-grid' });
            g[1].forEach(function (r) { grid.appendChild(card(r)); });
            sec.appendChild(grid);
            list.appendChild(sec);
        });
    }
    document.querySelectorAll('[data-type]').forEach(function (b) { b.addEventListener('click', function () { type = b.dataset.type; picked = {}; selbar(); render(); }); });
    ['[data-q]', '[data-filter]', '[data-sort]', '[data-group]'].forEach(function (s) { $(s).addEventListener(s === '[data-q]' ? 'input' : 'change', render); });
    $('[data-sel-clear]').addEventListener('click', function () { picked = {}; selbar(); render(); });
    render();
})();
</script>
@stop
