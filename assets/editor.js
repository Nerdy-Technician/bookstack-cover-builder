// Cover Builder for BookStack — freeform layer editor.
// Layers: image/icon, text, shape, emoji. Drag to move, corner handles resize, top handle rotates,
// snapping guides, undo/redo, shared templates. Rendered at 1024×512 and saved as the cover.
// Icons come from Dashboard Icons and selfh.st Icons via jsDelivr (CORS-enabled so export works).
(function () {
    'use strict';
    var CFG = JSON.parse(document.getElementById('cbld-config').textContent);
    var W = 1024, H = 512;
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    var canvas = $('[data-canvas]'), ctx = canvas.getContext('2d');
    var overlay = $('[data-overlay]'), octx = overlay.getContext('2d');
    var STORE_KEY = 'cbld:' + CFG.type + ':' + CFG.id;
    var TOKEN = ($('meta[name="token"]') || {}).content || '';

    /* =====================================================================
       Helpers
       ===================================================================== */
    function el(tag, attrs, kids) {
        var n = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) {
            if (k === 'class') n.className = attrs[k];
            else if (k === 'text') n.textContent = attrs[k];
            else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
            else if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
        });
        (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
        return n;
    }
    function uid() { return Math.random().toString(36).slice(2, 9); }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function hsl2hex(h, s, l) {
        s /= 100; l /= 100;
        var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
        var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
        return '#' + [f(0), f(8), f(4)].map(function (x) { return Math.round(x * 255).toString(16).padStart(2, '0'); }).join('');
    }
    function hexA(hex, a) {
        var n = parseInt((hex || '#000000').slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function luminance(hex) {
        var n = parseInt(hex.slice(1), 16);
        var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function status(msg, tone) {
        var s = $('[data-status]');
        s.textContent = msg || '';
        s.className = 'cbld-status text-small' + (tone ? ' text-' + tone : '');
    }
    var NAME = CFG.name; // what {name} becomes (changes briefly while rendering other books)
    function fillName(text) { return String(text || '').replace(/\{name\}/g, NAME); }
    var SVG = {
        eye: '<svg viewBox="0 0 24 24"><path d="M12 5C6.5 5 2.7 9.6 1.5 12c1.2 2.4 5 7 10.5 7s9.3-4.6 10.5-7C21.3 9.6 17.5 5 12 5zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
        lock: '<svg viewBox="0 0 24 24"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zm-7-2a2 2 0 1 1 4 0v2h-4V7z"/></svg>',
        up: '<svg viewBox="0 0 24 24"><path d="M12 6l-7 7 1.4 1.4L12 8.8l5.6 5.6L19 13z"/></svg>',
        down: '<svg viewBox="0 0 24 24"><path d="M12 18l7-7-1.4-1.4-5.6 5.6-5.6-5.6L5 11z"/></svg>',
        copy: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>',
        trash: '<svg viewBox="0 0 24 24"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>'
    };
    function iconBtn(name, label, onclick, on) {
        var b = el('button', { type: 'button', class: 'cbld-icon-btn' + (on ? ' on' : ''), 'aria-label': label, title: label, onclick: onclick });
        b.innerHTML = SVG[name]; // static, trusted markup defined above
        return b;
    }

    /* =====================================================================
       Fonts (Google Fonts loaded on demand; canvas waits for them)
       ===================================================================== */
    var FONTS = {
        system: { label: 'System', css: 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif' },
        inter: { label: 'Inter', css: '"Inter", sans-serif', g: 'Inter:wght@400;600;700;800' },
        poppins: { label: 'Poppins', css: '"Poppins", sans-serif', g: 'Poppins:wght@400;600;700;800' },
        montserrat: { label: 'Montserrat', css: '"Montserrat", sans-serif', g: 'Montserrat:wght@400;600;700;800' },
        spacegrotesk: { label: 'Space Grotesk', css: '"Space Grotesk", sans-serif', g: 'Space+Grotesk:wght@400;600;700' },
        bebas: { label: 'Bebas Neue', css: '"Bebas Neue", sans-serif', g: 'Bebas+Neue' },
        robotoslab: { label: 'Roboto Slab', css: '"Roboto Slab", serif', g: 'Roboto+Slab:wght@400;600;800' },
        playfair: { label: 'Playfair Display', css: '"Playfair Display", serif', g: 'Playfair+Display:wght@400;700;900' },
        jetbrains: { label: 'JetBrains Mono', css: '"JetBrains Mono", monospace', g: 'JetBrains+Mono:wght@400;700;800' }
    };
    var fontReady = {}; // key -> Promise that resolves once the Google Fonts stylesheet has loaded
    function ensureFont(key, weight) {
        var f = FONTS[key];
        if (!f || !f.g) return;
        if (!fontReady[key]) {
            fontReady[key] = new Promise(function (resolve) {
                var link = el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=' + f.g + '&display=swap' });
                link.onload = resolve;
                link.onerror = resolve; // offline: fall back to the system font
                document.head.appendChild(link);
            });
        }
        fontReady[key].then(function () {
            if (!document.fonts || !document.fonts.load) return render();
            // load the exact weight, then the regular one (single-weight fonts like Bebas Neue)
            Promise.all([document.fonts.load(weight + ' 48px ' + f.css.split(',')[0]), document.fonts.load('400 48px ' + f.css.split(',')[0])])
                .then(render, render);
        });
    }

    /* =====================================================================
       State, persistence, history
       ===================================================================== */
    function defaultBg() {
        return { style: 'linear', c1: hsl2hex(CFG.hue, 55, 46), c2: hsl2hex((CFG.hue + 40) % 360, 60, 28), c3: hsl2hex((CFG.hue + 200) % 360, 70, 55),
                 stops: 2, angle: 135, pattern: 'dots', patternAlpha: 10, patternColor: 'auto', patternCustom: '#ffffff', patternScale: 100,
                 patternEmoji: CFG.emoji || '📚', vignette: 0, grain: 0, shade: 0, image: null, imageDim: 35, imageBlur: 0 };
    }
    var state = null, selIds = [];
    var undoStack = [], redoStack = [], lastSnap = null, commitTimer = null;

    function snapshot() { return JSON.stringify(state); }
    function persist() {
        try {
            var s = snapshot();
            if (s.length < 4500000) { localStorage.setItem(STORE_KEY, s); localStorage.setItem(STORE_KEY + ':t', String(Date.now())); }
        } catch (e) {}
    }
    function commit() {
        clearTimeout(commitTimer);
        var now = snapshot();
        if (now === lastSnap) return;
        if (lastSnap !== null) { undoStack.push(lastSnap); if (undoStack.length > 80) undoStack.shift(); }
        redoStack = [];
        lastSnap = now;
        persist();
        syncToolbar();
    }
    function commitSoon() { clearTimeout(commitTimer); commitTimer = setTimeout(commit, 450); }
    function restore(json) {
        state = JSON.parse(json);
        selIds = selIds.filter(function (id) { return layerById(id); });
        lastSnap = json;
        persist();
        refreshAll();
    }
    function undo() { commit(); if (!undoStack.length) return; redoStack.push(lastSnap); restore(undoStack.pop()); syncToolbar(); }
    function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); restore(redoStack.pop()); syncToolbar(); }
    function syncToolbar() {
        $('[data-act="undo"]').disabled = !undoStack.length && snapshot() === lastSnap;
        $('[data-act="redo"]').disabled = !redoStack.length;
    }

    function layerById(id) { return state && state.layers.filter(function (l) { return l.id === id; })[0]; }
    // selected(): the single selected layer (null when none or several); selectedLayers(): all of them
    function selected() { return selIds.length === 1 ? layerById(selIds[0]) : null; }
    function selectedLayers() { return state.layers.filter(function (l) { return selIds.indexOf(l.id) > -1; }); }
    function isSel(l) { return selIds.indexOf(l.id) > -1; }

    /* =====================================================================
       Layer factories
       ===================================================================== */
    function base(type, name, extra) {
        return Object.assign({ id: uid(), type: type, name: name, x: W / 2, y: H / 2, w: 200, h: 200, rot: 0, opacity: 100,
                               shadow: true, hidden: false, locked: false }, extra || {});
    }
    function newImage(src, name, meta) {
        return base('image', name || 'Image', { src: src, fallback: meta && meta.fallback, lib: meta && meta.lib, libId: meta && meta.libId,
            backing: 'none', backingColor: '#ffffff', backingAlpha: 16, backingPad: 28, tint: false, tintColor: '#ffffff', fitOnLoad: true,
            radius: 0, flipX: false, flipY: false, bright: 100, contrast: 100, sat: 100, invert: false });
    }
    function newText(text, extra) {
        return base('text', 'Text', Object.assign({ text: text || '{name}', font: 'system', weight: 700, size: 72, color: 'auto',
            align: 'center', upper: false, spacing: 0, lineHeight: 115, w: 820, h: 90,
            stroke: 0, strokeColor: '#000000', bgStyle: 'none', bgColor: '#000000', bgAlpha: 45, bgPad: 18 }, extra || {}));
    }
    function newShape(shape, extra) {
        return base('shape', 'Shape', Object.assign({ shape: shape || 'roundrect', fill: '#ffffff', fillAlpha: 16, stroke: '#ffffff',
            strokeWidth: 0, radius: 28, w: 320, h: 180, shadow: false }, extra || {}));
    }
    function newEmoji(ch, extra) { return base('emoji', 'Emoji', Object.assign({ char: ch || '📚', style: emojiStyle, w: 220, h: 220 }, extra || {})); }

    // Emoji can be drawn as the system font, or as Twemoji/OpenMoji images so covers look the same on every computer
    var EMOJI_STYLES = { system: 'System', twemoji: 'Twemoji', openmoji: 'OpenMoji' };
    var emojiStyle = (function () { try { return localStorage.getItem('cbld:emoji-style') || 'twemoji'; } catch (e) { return 'twemoji'; } })();
    function emojiCodes(ch) { return Array.from(String(ch || '')).map(function (c) { return c.codePointAt(0).toString(16); }); }
    function emojiUrl(ch, style) {
        var cps = emojiCodes(ch);
        if (!cps.length) return null;
        var zwj = cps.indexOf('200d') > -1;
        if (style === 'twemoji') {
            var tw = zwj ? cps : cps.filter(function (c) { return c !== 'fe0f'; });
            return 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg/' + tw.join('-') + '.svg';
        }
        if (style === 'openmoji') {
            var om = zwj ? cps : cps.filter(function (c) { return c !== 'fe0f'; });
            return 'https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/' + om.join('-').toUpperCase() + '.svg';
        }
        return null;
    }

    /* =====================================================================
       Built-in starting layouts
       ===================================================================== */
    var ICON = CFG.emoji || '📚';
    var STARTERS = [
        { name: 'Icon', make: function () { return { bg: defaultBg(), layers: [newEmoji(ICON, { w: 240, h: 240 })] }; } },
        { name: 'Icon and title', make: function () {
            return { bg: defaultBg(), layers: [
                newShape('roundrect', { x: W / 2, y: 195, w: 170, h: 170, radius: 38, name: 'Backing' }),
                newEmoji(ICON, { x: W / 2, y: 195, w: 116, h: 116 }),
                newText('{name}', { y: 358, size: 58 })] };
        } },
        { name: 'Side by side', make: function () {
            return { bg: Object.assign(defaultBg(), { pattern: 'circuit' }), layers: [
                newShape('circle', { x: 270, y: H / 2, w: 260, h: 260, fill: '#ffffff', fillAlpha: 100, name: 'Circle' }),
                newEmoji(ICON, { x: 270, y: H / 2, w: 165, h: 165 }),
                newText('{name}', { x: 700, y: 228, w: 560, align: 'left', size: 70 }),
                newText('Homelab documentation', { x: 700, y: 310, w: 560, align: 'left', size: 30, weight: 400, name: 'Subtitle' })] };
        } },
        { name: 'Title only', make: function () {
            return { bg: Object.assign(defaultBg(), { style: 'radial', pattern: 'grid', patternAlpha: 8 }), layers: [
                newText('{name}', { size: 96, weight: 800, font: 'inter' }),
                newShape('pill', { y: 330, w: 120, h: 10, fill: '#ffffff', fillAlpha: 85, name: 'Underline' })] };
        } },
        { name: 'Badge', make: function () {
            return { bg: Object.assign(defaultBg(), { pattern: 'diagonal', patternAlpha: 7 }), layers: [
                newShape('pill', { w: 700, h: 150, fill: '#0f1117', fillAlpha: 70, radius: 75, name: 'Badge', shadow: true }),
                newEmoji(ICON, { x: 250, y: H / 2, w: 100, h: 100 }),
                newText('{name}', { x: 560, w: 480, align: 'left', size: 56, color: '#ffffff' })] };
        } },
        { name: 'Blank', make: function () { return { bg: defaultBg(), layers: [] }; } }
    ];

    /* =====================================================================
       Image cache
       ===================================================================== */
    var images = {};
    function getImage(src, fallback, onFirstLoad) {
        if (!src) return null;
        var rec = images[src];
        if (rec) return rec.ok ? rec.img : null;
        rec = images[src] = { ok: false, img: new Image(), shown: src };
        if (!/^data:/.test(src)) rec.img.crossOrigin = 'anonymous';
        rec.img.onload = function () { rec.ok = true; if (onFirstLoad) onFirstLoad(rec.img); render(); renderLayers(); };
        rec.img.onerror = function () {
            // SVG missing or undecodable: try the library's PNG once
            if (fallback && rec.shown !== fallback) { rec.shown = fallback; rec.img.src = fallback; }
            else { rec.failed = true; render(); }
        };
        rec.img.src = src;
        return null;
    }

    /* =====================================================================
       Rendering
       ===================================================================== */
    function textColour(l) {
        if (l.color && l.color !== 'auto') return l.color;
        return bgLuma(state.bg) > 0.5 ? '#1f2328' : '#ffffff';
    }
    function seeded(seed) { return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }; }
    function roundRect(c, x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    // Fill in settings older designs don't have
    function bgv(bg, k) { var d = defaultBg(); return bg[k] === undefined ? d[k] : bg[k]; }
    var grainTile = null;
    function grain() {
        if (grainTile) return grainTile;
        grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 160;
        var g = grainTile.getContext('2d'), img = g.createImageData(160, 160);
        for (var i = 0; i < img.data.length; i += 4) { var v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
        g.putImageData(img, 0, 0);
        return grainTile;
    }
    function bgLuma(bg) {
        if (bg.image) return 0.1;
        if (bg.style === 'solid') return luminance(bg.c1);
        var l = luminance(bg.c1) + luminance(bg.c2), n = 2;
        if (bgv(bg, 'stops') === 3 || bg.style === 'mesh') { l += luminance(bgv(bg, 'c3')); n = 3; }
        return l / n;
    }

    function drawBackground(c, bg) {
        var three = bgv(bg, 'stops') === 3, c3 = bgv(bg, 'c3'), g;
        var stops = function (grad) {
            grad.addColorStop(0, bg.c1);
            if (three) grad.addColorStop(0.5, c3);
            grad.addColorStop(1, bg.c2);
            return grad;
        };
        if (bg.style === 'solid') g = bg.c1;
        else if (bg.style === 'radial') g = stops(c.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H / 2, W * 0.62));
        else if (bg.style === 'conic' && c.createConicGradient) {
            g = c.createConicGradient((bg.angle - 90) * Math.PI / 180, W / 2, H / 2);
            g.addColorStop(0, bg.c1); g.addColorStop(three ? 0.33 : 0.5, bg.c2); if (three) g.addColorStop(0.66, c3); g.addColorStop(1, bg.c1);
        } else if (bg.style !== 'mesh') {
            var a = (bg.angle - 90) * Math.PI / 180, r = Math.hypot(W, H) / 2;
            g = stops(c.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r));
        }
        if (bg.style === 'mesh') {
            // soft blobs of each colour, like a mesh gradient
            c.fillStyle = bg.c1; c.fillRect(0, 0, W, H);
            var rb = seeded(CFG.id * 13 + 7);
            [[bg.c2, 0.15, 0.2], [c3, 0.85, 0.3], [bg.c2, 0.7, 0.95], [c3, 0.2, 0.9], [bg.c1, 0.5, 0.5]].forEach(function (blob) {
                var bx = W * (blob[1] + (rb() - 0.5) * 0.2), by = H * (blob[2] + (rb() - 0.5) * 0.2), br = W * (0.35 + rb() * 0.2);
                var rg = c.createRadialGradient(bx, by, 0, bx, by, br);
                rg.addColorStop(0, hexA(blob[0], 0.95)); rg.addColorStop(1, hexA(blob[0], 0));
                c.fillStyle = rg; c.fillRect(0, 0, W, H);
            });
        } else { c.fillStyle = g; c.fillRect(0, 0, W, H); }

        if (bg.image) {
            var img = getImage(bg.image);
            if (img) {
                var s2 = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * s2, ih = img.naturalHeight * s2;
                c.save();
                if (bg.imageBlur) c.filter = 'blur(' + bg.imageBlur + 'px)';
                c.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
                c.restore();
                c.fillStyle = 'rgba(0,0,0,' + (bg.imageDim / 100) + ')'; c.fillRect(0, 0, W, H);
            }
        }

        drawPattern(c, bg);

        // Overlays: bottom shade (helps text read), vignette, grain
        var shade = bgv(bg, 'shade'), vig = bgv(bg, 'vignette'), gr = bgv(bg, 'grain');
        if (shade) { var sg = c.createLinearGradient(0, H * 0.35, 0, H); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,' + shade / 100 + ')'); c.fillStyle = sg; c.fillRect(0, 0, W, H); }
        if (vig) { var vg = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + vig / 100 + ')'); c.fillStyle = vg; c.fillRect(0, 0, W, H); }
        if (gr) { c.save(); c.globalAlpha = gr / 100; c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(grain(), 'repeat'); c.fillRect(0, 0, W, H); c.restore(); }
    }

    function drawPattern(c, bg) {
        var p = bg.pattern;
        if (!p || p === 'none') return;
        var k = bgv(bg, 'patternScale') / 100, pc = bgv(bg, 'patternColor');
        var ink = pc === 'custom' ? bgv(bg, 'patternCustom') : pc === 'dark' ? '#000000' : pc === 'light' ? '#ffffff' : (bgLuma(bg) < 0.5 ? '#ffffff' : '#000000');
        var x, y, i, rnd = seeded(CFG.id * 7 + 3);
        c.save();
        c.globalAlpha = bg.patternAlpha / 100;
        c.fillStyle = c.strokeStyle = ink;
        c.lineWidth = 2 * Math.max(0.6, k);
        var step;
        if (p === 'dots') { step = 30 * k; for (y = step / 2; y < H; y += step) for (x = step / 2; x < W; x += step) { c.beginPath(); c.arc(x, y, 2.4 * k, 0, 7); c.fill(); } }
        else if (p === 'grid') { step = 48 * k; c.beginPath(); for (x = 0; x <= W; x += step) { c.moveTo(x, 0); c.lineTo(x, H); } for (y = 0; y <= H; y += step) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke(); }
        else if (p === 'diagonal') { step = 36 * k; c.lineWidth = 10 * k; c.beginPath(); for (x = -H; x < W + H; x += step) { c.moveTo(x, H); c.lineTo(x + H, 0); } c.stroke(); }
        else if (p === 'stripes') { step = 40 * k; for (x = 0; x < W; x += step * 2) c.fillRect(x, 0, step, H); }
        else if (p === 'waves') { step = 38 * k; for (y = 20; y < H + 40; y += step) { c.beginPath(); for (x = 0; x <= W; x += 8) c.lineTo(x, y + Math.sin(x / (60 * k) + y / 30) * 10 * k); c.stroke(); } }
        else if (p === 'zigzag') { step = 34 * k; for (y = 0; y < H + step; y += step) { c.beginPath(); for (x = 0, i = 0; x <= W + step; x += step / 2, i++) c.lineTo(x, y + (i % 2 ? step / 3 : 0)); c.stroke(); } }
        else if (p === 'circuit') {
            c.lineWidth = 3 * k;
            for (i = 0; i < 46; i++) {
                x = Math.round(rnd() * W / (32 * k)) * 32 * k; y = Math.round(rnd() * H / (32 * k)) * 32 * k;
                var len = (48 + Math.round(rnd() * 4) * 32) * k, d = rnd() > 0.5, ex = d ? x + len + 24 * k : x + 24 * k, ey = d ? y + 24 * k : y + len + 24 * k;
                c.beginPath(); c.moveTo(x, y); c.lineTo(d ? x + len : x, d ? y : y + len); c.lineTo(ex, ey); c.stroke();
                c.beginPath(); c.arc(ex, ey, 5 * k, 0, 7); c.fill();
            }
        }
        else if (p === 'hexagons') {
            var hr = 26 * k, hw = Math.sqrt(3) * hr;
            for (y = 0, i = 0; y < H + hr * 2; y += hr * 1.5, i++) for (x = (i % 2 ? hw / 2 : 0); x < W + hw; x += hw) {
                c.beginPath();
                for (var v = 0; v < 6; v++) { var an = Math.PI / 3 * v + Math.PI / 6; c.lineTo(x + hr * Math.cos(an), y + hr * Math.sin(an)); }
                c.closePath(); c.stroke();
            }
        }
        else if (p === 'triangles') {
            var ts = 48 * k, th = ts * Math.sqrt(3) / 2;
            for (y = 0, i = 0; y < H + th; y += th, i++) for (x = (i % 2 ? -ts / 2 : 0); x < W + ts; x += ts) {
                c.beginPath(); c.moveTo(x, y + th); c.lineTo(x + ts / 2, y); c.lineTo(x + ts, y + th); c.closePath(); c.stroke();
            }
        }
        else if (p === 'isometric') {
            step = 40 * k; c.beginPath();
            for (x = -H * 2; x < W + H * 2; x += step) { c.moveTo(x, 0); c.lineTo(x + H * 1.732, H); c.moveTo(x, 0); c.lineTo(x - H * 1.732, H); }
            for (x = 0; x <= W; x += step * 0.866 * 2) { c.moveTo(x, 0); c.lineTo(x, H); }
            c.stroke();
        }
        else if (p === 'plus') { step = 40 * k; var pl = 6 * k; c.beginPath(); for (y = step / 2; y < H; y += step) for (x = step / 2; x < W; x += step) { c.moveTo(x - pl, y); c.lineTo(x + pl, y); c.moveTo(x, y - pl); c.lineTo(x, y + pl); } c.stroke(); }
        else if (p === 'rings') { step = 34 * k; for (var rr = step; rr < W * 1.2; rr += step) { c.beginPath(); c.arc(W * 0.85, H * 0.15, rr, 0, 7); c.stroke(); } }
        else if (p === 'rays') { var n = Math.round(36 / Math.max(0.5, k)); for (i = 0; i < n; i += 2) { var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2; c.beginPath(); c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, W, a0, a1); c.closePath(); c.fill(); } }
        else if (p === 'topo') {
            // contour lines around a few seeded hills
            var hills = [[rnd() * W, rnd() * H], [rnd() * W, rnd() * H], [rnd() * W, rnd() * H]];
            for (var lv = 1; lv < 14; lv++) {
                hills.forEach(function (hl, hi) {
                    c.beginPath();
                    for (var t = 0; t <= 64; t++) {
                        var an = t / 64 * Math.PI * 2, wob = 1 + 0.18 * Math.sin(an * 3 + hi + lv * 0.4) + 0.08 * Math.sin(an * 7 + lv);
                        var rad = lv * 26 * k * wob;
                        c.lineTo(hl[0] + Math.cos(an) * rad, hl[1] + Math.sin(an) * rad * 0.8);
                    }
                    c.closePath(); c.stroke();
                });
            }
        }
        else if (p === 'stars') {
            for (i = 0; i < 70; i++) {
                x = rnd() * W; y = rnd() * H; var sz = (2 + rnd() * 7) * k;
                c.beginPath(); c.moveTo(x, y - sz); c.quadraticCurveTo(x, y, x + sz, y); c.quadraticCurveTo(x, y, x, y + sz); c.quadraticCurveTo(x, y, x - sz, y); c.quadraticCurveTo(x, y, x, y - sz); c.fill();
            }
        }
        else if (p === 'confetti') {
            var cols = [bg.c1, bg.c2, bgv(bg, 'c3'), '#ffffff'];
            c.globalAlpha = Math.min(1, bg.patternAlpha / 100 * 2.5);
            for (i = 0; i < 90; i++) {
                c.save(); c.translate(rnd() * W, rnd() * H); c.rotate(rnd() * Math.PI);
                c.fillStyle = pc === 'auto' ? cols[i % cols.length] : ink; c.fillRect(-5 * k, -2 * k, 10 * k, 4 * k); c.restore();
            }
        }
        else if (p === 'bubbles') { for (i = 0; i < 14; i++) { c.beginPath(); c.arc(rnd() * W, rnd() * H, (30 + rnd() * 140) * k, 0, 7); c.fill(); } }
        else if (p === 'emoji') {
            // wallpaper of one emoji, offset rows, slightly tilted
            var ch = bgv(bg, 'patternEmoji') || '📚', es = 44 * k, eurl = emojiUrl(ch, emojiStyle), eimg = eurl ? getImage(eurl) : null;
            c.font = es + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            for (y = es / 2, i = 0; y < H + es; y += es * 1.6, i++) for (x = (i % 2 ? es * 0.9 : 0); x < W + es; x += es * 1.8) {
                c.save(); c.translate(x, y); c.rotate(-0.2);
                if (eimg) c.drawImage(eimg, -es / 2, -es / 2, es, es); else c.fillText(ch, 0, 0);
                c.restore();
            }
        }
        c.restore();
    }

    function textLines(c, l) {
        var font = FONTS[l.font] || FONTS.system;
        c.font = l.weight + ' ' + l.size + 'px ' + font.css;
        if ('letterSpacing' in c) c.letterSpacing = (l.spacing || 0) + 'px';
        var raw = fillName(l.text);
        if (l.upper) raw = raw.toUpperCase();
        var out = [];
        raw.split('\n').forEach(function (para) {
            var words = para.split(/\s+/).filter(Boolean), line = '';
            if (!words.length) { out.push(''); return; }
            words.forEach(function (w) {
                var t = line ? line + ' ' + w : w;
                if (c.measureText(t).width > l.w && line) { out.push(line); line = w; } else line = t;
            });
            out.push(line);
        });
        return out;
    }

    var tintCanvas = document.createElement('canvas'), tintCtx = tintCanvas.getContext('2d');
    var textWidths = {}; // visible width of each text layer, for aligning text by what you see
    function drawLayer(c, l) {
        if (l.hidden || (l.id === editingId && c === ctx)) return;
        c.save();
        c.translate(l.x, l.y);
        c.rotate(l.rot * Math.PI / 180);
        c.globalAlpha = l.opacity / 100;
        var shadow = function (blur, oy, a) { if (l.shadow) { c.shadowColor = 'rgba(0,0,0,' + (a || 0.3) + ')'; c.shadowBlur = blur; c.shadowOffsetY = oy; } };
        var noShadow = function () { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; };

        if (l.type === 'image') {
            if (l.backing !== 'none') {
                var pad = Math.max(l.w, l.h) * l.backingPad / 100, bw = l.w + pad * 2, bh = l.h + pad * 2;
                if (l.backing === 'circle') bw = bh = Math.max(bw, bh);
                shadow(30, 10, 0.28);
                c.fillStyle = hexA(l.backingColor, l.backingAlpha / 100);
                if (l.backing === 'circle') { c.beginPath(); c.arc(0, 0, bw / 2, 0, 7); } else roundRect(c, -bw / 2, -bh / 2, bw, bh, Math.min(bw, bh) * 0.22);
                c.fill();
                noShadow();
            } else shadow(24, 8, 0.32);
            var img = getImage(l.src, l.fallback, l.fitOnLoad ? function (im) { fitImageLayer(l, im); } : null);
            if (img) {
                c.save();
                if (l.flipX || l.flipY) c.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
                if (l.radius > 0) { roundRect(c, -l.w / 2, -l.h / 2, l.w, l.h, Math.min(l.w, l.h) * l.radius / 100); c.clip(); }
                var fl = [];
                if ((l.bright || 100) !== 100) fl.push('brightness(' + l.bright + '%)');
                if ((l.contrast || 100) !== 100) fl.push('contrast(' + l.contrast + '%)');
                if (l.sat !== undefined && l.sat !== 100) fl.push('saturate(' + l.sat + '%)');
                if (l.invert) fl.push('invert(1)');
                if (fl.length) c.filter = fl.join(' ');
                if (l.tint) {
                    tintCanvas.width = Math.max(1, Math.round(l.w)); tintCanvas.height = Math.max(1, Math.round(l.h));
                    tintCtx.clearRect(0, 0, tintCanvas.width, tintCanvas.height);
                    tintCtx.globalCompositeOperation = 'source-over';
                    tintCtx.drawImage(img, 0, 0, tintCanvas.width, tintCanvas.height);
                    tintCtx.globalCompositeOperation = 'source-in';
                    tintCtx.fillStyle = l.tintColor; tintCtx.fillRect(0, 0, tintCanvas.width, tintCanvas.height);
                    c.drawImage(tintCanvas, -l.w / 2, -l.h / 2, l.w, l.h);
                } else c.drawImage(img, -l.w / 2, -l.h / 2, l.w, l.h);
                c.restore();
            }
        } else if (l.type === 'emoji') {
            shadow(24, 8, 0.3);
            var eurl = l.style && l.style !== 'system' ? emojiUrl(l.char, l.style) : null;
            var eimg = eurl ? getImage(eurl) : null;
            var esz = Math.min(l.w, l.h);
            if (eimg) c.drawImage(eimg, -esz * 0.46, -esz * 0.46, esz * 0.92, esz * 0.92);
            else { // system font: chosen, still loading, or the image set lacks this emoji
                c.font = Math.round(esz * 0.88) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
                c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillText(l.char || '📚', 0, esz * 0.05);
            }
        } else if (l.type === 'shape') {
            shadow(26, 8, 0.25);
            c.fillStyle = hexA(l.fill, l.fillAlpha / 100);
            c.strokeStyle = l.stroke; c.lineWidth = l.strokeWidth;
            if (l.shape === 'circle') { c.beginPath(); c.ellipse(0, 0, l.w / 2, l.h / 2, 0, 0, 7); }
            else if (l.shape === 'rect') { c.beginPath(); c.rect(-l.w / 2, -l.h / 2, l.w, l.h); }
            else if (l.shape === 'pill') roundRect(c, -l.w / 2, -l.h / 2, l.w, l.h, l.h / 2);
            else if (l.shape === 'line') { c.beginPath(); c.moveTo(-l.w / 2, 0); c.lineTo(l.w / 2, 0); c.lineWidth = Math.max(2, l.h); c.lineCap = 'round'; c.strokeStyle = hexA(l.fill, l.fillAlpha / 100); c.stroke(); c.restore(); return; }
            else roundRect(c, -l.w / 2, -l.h / 2, l.w, l.h, l.radius);
            c.fill();
            if (l.strokeWidth > 0) { noShadow(); c.stroke(); }
        } else if (l.type === 'text') {
            var lines = textLines(c, l), lh = l.size * l.lineHeight / 100;
            l.h = Math.max(lh, lines.length * lh); // height follows the wrapped text
            var colour = textColour(l);
            var tx = l.align === 'left' ? -l.w / 2 : l.align === 'right' ? l.w / 2 : 0;
            textWidths[l.id] = Math.max.apply(null, lines.map(function (t) { return c.measureText(t).width; }).concat([1]));
            if (l.bgStyle && l.bgStyle !== 'none') {
                // highlight behind the text, sized to the widest line
                var widest = Math.max.apply(null, lines.map(function (t) { return c.measureText(t).width; }).concat([1]));
                var pad = l.bgPad, bw = widest + pad * 2, bh = l.h + pad * 1.2;
                var bx = l.align === 'left' ? -l.w / 2 - pad : l.align === 'right' ? l.w / 2 - widest - pad : -bw / 2;
                shadow(20, 6, 0.25);
                c.fillStyle = hexA(l.bgColor, l.bgAlpha / 100);
                roundRect(c, bx, -bh / 2, bw, bh, l.bgStyle === 'pill' ? bh / 2 : Math.min(14, bh / 4));
                c.fill();
                noShadow();
            } else if (l.shadow && colour.toLowerCase() === '#ffffff') shadow(14, 3, 0.28);
            c.textAlign = l.align; c.textBaseline = 'middle';
            if (l.stroke > 0) {
                c.save(); noShadow();
                c.lineJoin = 'round'; c.lineWidth = l.stroke * 2; c.strokeStyle = l.strokeColor;
                lines.forEach(function (line, i) { c.strokeText(line, tx, -l.h / 2 + lh * (i + 0.5)); });
                c.restore();
            }
            c.fillStyle = colour;
            lines.forEach(function (line, i) { c.fillText(line, tx, -l.h / 2 + lh * (i + 0.5)); });
        }
        c.restore();
    }
    function fitImageLayer(l, img) {
        if (!l.fitOnLoad) return;
        var r = img.naturalHeight / img.naturalWidth || 1;
        if (r > 1) l.w = l.h / r; else l.h = l.w * r;
        delete l.fitOnLoad;
        lastSnap = snapshot();
        persist();
    }

    function renderTo(c, st) {
        var prev = state; state = st;
        c.clearRect(0, 0, W, H);
        drawBackground(c, st.bg);
        st.layers.forEach(function (l) { drawLayer(c, l); });
        state = prev;
    }
    var rafPending = false;
    function render() {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(function () { rafPending = false; renderTo(ctx, state); drawOverlay(); updatePreviews(); });
    }

    // The part of the cover BookStack shows in a box of the given aspect ratio (background-size: cover, centred)
    function coverCrop(ratio) {
        var w = W, h = W / ratio;
        if (h > H) { h = H; w = H * ratio; }
        return { x: (W - w) / 2, y: (H - h) / 2, w: w, h: h };
    }
    var CROPS = { card: 340 / 140, list: 140 / 76, phone: 80 / 76 };
    // How the cover will look in BookStack, at the real sizes and crops
    var previewTimer = null;
    function updatePreviews() {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(function () {
            $$('[data-preview]').forEach(function (pc) {
                // crop like BookStack's background-size: cover, centred
                var p2 = pc.getContext('2d'), cr = coverCrop(pc.width / pc.height);
                p2.clearRect(0, 0, pc.width, pc.height);
                p2.drawImage(canvas, cr.x, cr.y, cr.w, cr.h, 0, 0, pc.width, pc.height);
            });
        }, 120);
    }

    /* =====================================================================
       Selection overlay, handles, guides
       ===================================================================== */
    var guides = [];
    var opts = { crop: false, snap: true };
    function px() { return W / overlay.getBoundingClientRect().width; } // canvas units per screen pixel
    function corners(l) {
        var a = l.rot * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) {
            var dx = s[0] * l.w / 2, dy = s[1] * l.h / 2;
            return { x: l.x + dx * cs - dy * sn, y: l.y + dx * sn + dy * cs, sx: s[0], sy: s[1] };
        });
    }
    function rotHandle(l) {
        var a = l.rot * Math.PI / 180, d = l.h / 2 + 34 * px();
        return { x: l.x + Math.sin(a) * d, y: l.y - Math.cos(a) * d };
    }
    function drawOverlay() {
        octx.clearRect(0, 0, W, H);
        var u = px();
        if (opts.crop) {
            // shade what book cards cut off, outline the phone list's near-square middle
            var card = coverCrop(CROPS.card), phone = coverCrop(CROPS.phone);
            octx.fillStyle = 'rgba(0,0,0,.5)';
            octx.fillRect(0, 0, W, card.y); octx.fillRect(0, card.y + card.h, W, H - card.y - card.h);
            octx.setLineDash([8 * u, 6 * u]); octx.lineWidth = 2 * u;
            octx.strokeStyle = 'rgba(255,255,255,.9)'; octx.strokeRect(phone.x, phone.y + 1, phone.w, phone.h - 2);
            octx.setLineDash([]);
            octx.font = (12 * u) + 'px system-ui, sans-serif'; octx.fillStyle = 'rgba(255,255,255,.95)'; octx.textBaseline = 'top';
            octx.fillText('Hidden on book cards', 10 * u, 8 * u);
            octx.fillText('Phone list shows this area', phone.x + 8 * u, card.y + 8 * u);
        }
        guides.forEach(function (g) {
            octx.strokeStyle = '#ff3ea5'; octx.lineWidth = 1.5 * u; octx.beginPath();
            if (g.x !== undefined) { octx.moveTo(g.x, 0); octx.lineTo(g.x, H); } else { octx.moveTo(0, g.y); octx.lineTo(W, g.y); }
            octx.stroke();
        });
        if (marquee) {
            octx.fillStyle = 'rgba(47,155,255,.12)'; octx.strokeStyle = '#2f9bff'; octx.lineWidth = 1.5 * u;
            var mx = Math.min(marquee.x0, marquee.x1), my = Math.min(marquee.y0, marquee.y1);
            octx.fillRect(mx, my, Math.abs(marquee.x1 - marquee.x0), Math.abs(marquee.y1 - marquee.y0));
            octx.strokeRect(mx, my, Math.abs(marquee.x1 - marquee.x0), Math.abs(marquee.y1 - marquee.y0));
        }
        octx.strokeStyle = '#2f9bff'; octx.lineWidth = 2 * u;
        selectedLayers().forEach(function (o) {
            if (o.hidden) return;
            var oc = corners(o);
            octx.beginPath(); oc.forEach(function (p, i) { octx[i ? 'lineTo' : 'moveTo'](p.x, p.y); }); octx.closePath(); octx.stroke();
        });
        var l = selected();
        if (!l || l.hidden || l.locked || editingId === l.id) return;
        var cs = corners(l);
        var r = rotHandle(l), top = { x: (cs[0].x + cs[1].x) / 2, y: (cs[0].y + cs[1].y) / 2 };
        octx.beginPath(); octx.moveTo(top.x, top.y); octx.lineTo(r.x, r.y); octx.stroke();
        octx.fillStyle = '#ffffff';
        var hs = 7 * u;
        cs.forEach(function (p) { octx.beginPath(); octx.rect(p.x - hs, p.y - hs, hs * 2, hs * 2); octx.fill(); octx.stroke(); });
        octx.beginPath(); octx.arc(r.x, r.y, hs * 1.1, 0, 7); octx.fill(); octx.stroke();
    }

    /* =====================================================================
       Pointer interaction
       ===================================================================== */
    function toCanvas(e) {
        var r = overlay.getBoundingClientRect();
        return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    }
    function toLocal(l, p) {
        var a = -l.rot * Math.PI / 180, dx = p.x - l.x, dy = p.y - l.y;
        return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
    }
    function hit(p) {
        for (var i = state.layers.length - 1; i >= 0; i--) {
            var l = state.layers[i];
            if (l.hidden || l.locked) continue;
            var q = toLocal(l, p), pad = 4 * px();
            if (Math.abs(q.x) <= l.w / 2 + pad && Math.abs(q.y) <= l.h / 2 + pad) return l;
        }
        return null;
    }
    var drag = null, marquee = null, editingId = null;
    // The box you actually see: text layers shrink to their visible words (plus highlight)
    var measureCtx = document.createElement('canvas').getContext('2d');
    function textWidthOf(o) {
        if (textWidths[o.id]) return textWidths[o.id];
        // not drawn yet (e.g. the tab was in the background): measure directly
        var lines = textLines(measureCtx, o);
        return Math.max.apply(null, lines.map(function (t) { return measureCtx.measureText(t).width; }).concat([1]));
    }
    function visBox(o) {
        if (o.type !== 'text') return o;
        var tw = Math.min(o.w, textWidthOf(o)) + (o.bgStyle && o.bgStyle !== 'none' ? o.bgPad * 2 : 0);
        var shift = o.align === 'left' ? -o.w / 2 + tw / 2 : o.align === 'right' ? o.w / 2 - tw / 2 : 0;
        var a = o.rot * Math.PI / 180;
        return { x: o.x + shift * Math.cos(a), y: o.y + shift * Math.sin(a), w: tw, h: o.h, rot: o.rot };
    }
    function bounds(o) {
        var cs = corners(visBox(o));
        var xs = cs.map(function (p) { return p.x; }), ys = cs.map(function (p) { return p.y; });
        return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
    }
    // Snap a box's left/centre/right (and top/middle/bottom) to the cover margins, centre, thumbnail
    // area and other layers' edges and centres. Returns the adjustment and the guides to draw.
    function snapBox(b, skip) {
        var t = 8 * px(), M = 40;
        var ph = coverCrop(CROPS.phone), cd = coverCrop(CROPS.card);
        var xs = [M, ph.x, W / 2, ph.x + ph.w, W - M], ys = [M, cd.y, H / 2, cd.y + cd.h, H - M];
        state.layers.forEach(function (o) {
            if (skip.indexOf(o) > -1 || o.hidden) return;
            var ob = bounds(o);
            xs.push(ob.x0, (ob.x0 + ob.x1) / 2, ob.x1); ys.push(ob.y0, (ob.y0 + ob.y1) / 2, ob.y1);
        });
        var best = function (vals, cands) {
            var out = null;
            vals.forEach(function (v) { cands.forEach(function (c) { var d = c - v; if (Math.abs(d) < t && (!out || Math.abs(d) < Math.abs(out.d))) out = { d: d, at: c }; }); });
            return out;
        };
        var sx = best([b.x0, (b.x0 + b.x1) / 2, b.x1], xs), sy = best([b.y0, (b.y0 + b.y1) / 2, b.y1], ys);
        var g = [];
        if (sx) g.push({ x: sx.at });
        if (sy) g.push({ y: sy.at });
        return { dx: sx ? sx.d : 0, dy: sy ? sy.d : 0, guides: g };
    }
    overlay.addEventListener('pointerdown', function (e) {
        if (editingId) finishTextEdit();
        overlay.focus({ preventScroll: true });
        var p = toCanvas(e), l = selected(), hs = 12 * px();
        if (l && !l.locked && !l.hidden) {
            var r = rotHandle(l);
            if (Math.hypot(p.x - r.x, p.y - r.y) < hs) { drag = { mode: 'rotate', l: l }; }
            else corners(l).some(function (c) {
                if (Math.abs(p.x - c.x) < hs && Math.abs(p.y - c.y) < hs) {
                    drag = { mode: 'resize', l: l, sx: c.sx, sy: c.sy, start: { w: l.w, h: l.h, size: l.size } };
                    return true;
                }
                return false;
            });
        }
        if (!drag) {
            var target = hit(p), additive = e.shiftKey || e.ctrlKey || e.metaKey;
            if (target && additive) { select(target.id, true); }
            else if (target) {
                if (!isSel(target)) select(target.id);
                var group = selectedLayers().filter(function (o) { return !o.locked; });
                drag = { mode: 'move', l: target, start: p, orig: group.map(function (o) { return { o: o, x: o.x, y: o.y }; }) };
            } else {
                if (!additive) select(null);
                marquee = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, add: additive };
                drag = { mode: 'marquee' };
            }
        }
        if (drag) { overlay.setPointerCapture(e.pointerId); e.preventDefault(); }
    });
    overlay.addEventListener('pointermove', function (e) {
        var p = toCanvas(e);
        if (!drag) {
            var l = selected(), hs = 12 * px(), cursor = hit(p) ? 'move' : 'default';
            if (l && !l.locked) {
                var r = rotHandle(l);
                if (Math.hypot(p.x - r.x, p.y - r.y) < hs) cursor = 'grab';
                corners(l).forEach(function (c) { if (Math.abs(p.x - c.x) < hs && Math.abs(p.y - c.y) < hs) cursor = c.sx === c.sy ? 'nwse-resize' : 'nesw-resize'; });
            }
            overlay.style.cursor = cursor;
            return;
        }
        var L = drag.l;
        if (drag.mode === 'marquee') {
            marquee.x1 = p.x; marquee.y1 = p.y;
            drawOverlay();
            return;
        }
        if (drag.mode === 'move') {
            var dx = p.x - drag.start.x, dy = p.y - drag.start.y;
            drag.orig.forEach(function (r) { r.o.x = r.x + dx; r.o.y = r.y + dy; });
            guides = [];
            if (opts.snap && !e.altKey) {
                // snap the whole group's bounding box
                var bs = drag.orig.map(function (r) { return bounds(r.o); });
                var gb = { x0: Math.min.apply(null, bs.map(function (b) { return b.x0; })), x1: Math.max.apply(null, bs.map(function (b) { return b.x1; })),
                           y0: Math.min.apply(null, bs.map(function (b) { return b.y0; })), y1: Math.max.apply(null, bs.map(function (b) { return b.y1; })) };
                var sn = snapBox(gb, drag.orig.map(function (r) { return r.o; }));
                drag.orig.forEach(function (r) { r.o.x += sn.dx; r.o.y += sn.dy; });
                guides = sn.guides;
            }
            drag.orig.forEach(function (r) { r.o.x = Math.round(r.o.x); r.o.y = Math.round(r.o.y); });
        } else if (drag.mode === 'rotate') {
            var ang = Math.atan2(p.y - L.y, p.x - L.x) * 180 / Math.PI + 90;
            if (e.shiftKey || opts.snap) { var snapped = Math.round(ang / 15) * 15; if (e.shiftKey || Math.abs(snapped - ang) < 4) ang = snapped; }
            L.rot = Math.round(((ang + 540) % 360) - 180);
        } else if (drag.mode === 'resize') {
            var q = toLocal(L, p);
            var ox = -drag.sx * L.w / 2, oy = -drag.sy * L.h / 2; // opposite corner stays put
            var nw = Math.max(12, Math.abs(q.x - ox)), nh = Math.max(12, Math.abs(q.y - oy));
            var keep = e.shiftKey || L.type === 'image' || L.type === 'emoji' || (L.type === 'shape' && L.shape === 'circle' && !e.altKey);
            if (L.type === 'text') {
                var k = nw / drag.start.w;
                L.size = clamp(Math.round(drag.start.size * (e.shiftKey ? k : 1)), 8, 400);
                nh = L.h;
            } else if (keep) {
                var ratio = drag.start.h / drag.start.w;
                if (nw * ratio > nh) nh = nw * ratio; else nw = nh / ratio;
            }
            var cxL = ox + drag.sx * nw / 2, cyL = L.type === 'text' ? 0 : oy + drag.sy * nh / 2;
            var a = L.rot * Math.PI / 180;
            L.x = Math.round(L.x + cxL * Math.cos(a) - cyL * Math.sin(a));
            L.y = Math.round(L.y + cxL * Math.sin(a) + cyL * Math.cos(a));
            L.w = Math.round(nw); if (L.type !== 'text') L.h = Math.round(nh);
        }
        render();
        renderPropsValues();
    });
    function endDrag() {
        if (!drag) return;
        if (drag.mode === 'marquee') {
            var m = { x0: Math.min(marquee.x0, marquee.x1), x1: Math.max(marquee.x0, marquee.x1), y0: Math.min(marquee.y0, marquee.y1), y1: Math.max(marquee.y0, marquee.y1) };
            if (m.x1 - m.x0 > 4 || m.y1 - m.y0 > 4) {
                var inside = state.layers.filter(function (o) {
                    if (o.hidden || o.locked) return false;
                    var b = bounds(o);
                    return b.x1 > m.x0 && b.x0 < m.x1 && b.y1 > m.y0 && b.y0 < m.y1; // touching the box counts
                }).map(function (o) { return o.id; });
                selIds = marquee.add ? selIds.concat(inside.filter(function (id) { return selIds.indexOf(id) < 0; })) : inside;
            }
            marquee = null; drag = null;
            renderLayers(); renderProps(); render();
            if (selIds.length) showTab('props');
            return;
        }
        drag = null; guides = [];
        commit(); render(); renderProps();
    }
    overlay.addEventListener('pointerup', endDrag);
    overlay.addEventListener('pointercancel', endDrag);
    overlay.addEventListener('dblclick', function (e) {
        var target = hit(toCanvas(e));
        if (target && target.type === 'text') { select(target.id); startTextEdit(target); }
    });

    /* ---------- Edit text directly on the cover ---------- */
    var editor = null;
    function startTextEdit(l) {
        finishTextEdit();
        var wrap = $('[data-drop]'), k = overlay.getBoundingClientRect().width / W, f = FONTS[l.font] || FONTS.system;
        editingId = l.id;
        editor = el('textarea', { class: 'cbld-inline-text', 'aria-label': 'Edit text', spellcheck: 'true' });
        editor.value = l.text;
        var st = editor.style;
        st.left = (l.x - l.w / 2) * k + 'px'; st.top = (l.y - l.h / 2) * k + 'px';
        st.width = l.w * k + 'px'; st.minHeight = l.h * k + 'px';
        st.font = l.weight + ' ' + l.size * k + 'px ' + f.css;
        st.lineHeight = String(l.lineHeight / 100);
        st.textAlign = l.align; st.color = textColour(l);
        st.letterSpacing = (l.spacing || 0) * k + 'px';
        st.textTransform = l.upper ? 'uppercase' : 'none';
        st.transform = 'rotate(' + l.rot + 'deg)';
        editor.addEventListener('input', function () { l.text = editor.value; render(); renderLayers(); });
        editor.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); finishTextEdit(); }
            ev.stopPropagation();
        });
        editor.addEventListener('blur', function () { setTimeout(finishTextEdit, 0); });
        wrap.appendChild(editor);
        editor.focus(); editor.select();
        render();
        status('Editing text. {name} shows this ' + CFG.typeLabel + '\'s name. Press Esc or click away to finish.');
    }
    function finishTextEdit() {
        if (!editor) return;
        var e0 = editor; editor = null; editingId = null;
        e0.remove();
        status('');
        commit(); render(); renderProps();
    }

    // Keyboard (when the editor has focus and you're not typing in a field)
    document.addEventListener('keydown', function (e) {
        var t = e.target, typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
        var mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
        if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
        if (typing) return;
        if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteLayer(); return; }
        if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); selIds = state.layers.filter(function (o) { return !o.hidden && !o.locked; }).map(function (o) { return o.id; }); renderLayers(); renderProps(); render(); showTab('props'); return; }
        if (e.key === '?') { e.preventDefault(); showShortcuts(); return; }
        var many = selectedLayers();
        if (!many.length) return;
        var l = selected();
        if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateMany(many); return; }
        if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); copyLayers(many); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeMany(many); return; }
        if (e.key === 'Escape') { select(null); return; }
        if (e.key === 'Enter' && l && l.type === 'text') { e.preventDefault(); startTextEdit(l); return; }
        if (l && e.key === ']') { move(l, 1); return; }
        if (l && e.key === '[') { move(l, -1); return; }
        var step = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (d) {
            e.preventDefault();
            many.forEach(function (o) { if (!o.locked) { o.x += d[0]; o.y += d[1]; } });
            render(); renderPropsValues(); commitSoon();
        }
    });

    /* =====================================================================
       Layer operations
       ===================================================================== */
    function addLayer(l) {
        // stagger new layers slightly so they don't stack exactly
        var same = state.layers.filter(function (o) { return o.x === l.x && o.y === l.y; }).length;
        l.x += same * 24; l.y += same * 24;
        state.layers.push(l);
        selIds = [l.id];
        commit(); refreshAll(); showTab('props');
    }
    function removeLayer(l) {
        removeMany([l]);
    }
    function duplicate(l) {
        var c = JSON.parse(JSON.stringify(l));
        c.id = uid(); c.x += 24; c.y += 24; c.name = l.name + ' copy';
        state.layers.splice(state.layers.indexOf(l) + 1, 0, c);
        selIds = [c.id];
        commit(); refreshAll();
    }
    function removeMany(list) {
        state.layers = state.layers.filter(function (o) { return list.indexOf(o) < 0; });
        selIds = selIds.filter(function (id) { return layerById(id); });
        commit(); refreshAll();
    }
    function duplicateMany(list) {
        var copies = list.map(function (l) {
            var c = JSON.parse(JSON.stringify(l));
            c.id = uid(); c.x += 24; c.y += 24; if (c.label) c.label += ' copy';
            return c;
        });
        state.layers = state.layers.concat(copies);
        selIds = copies.map(function (c) { return c.id; });
        commit(); refreshAll();
    }
    var CLIP_KEY = 'cbld:clipboard';
    function copyLayers(list) {
        if (!list.length) return;
        try {
            localStorage.setItem(CLIP_KEY, JSON.stringify(list));
            status((list.length === 1 ? 'Layer' : list.length + ' layers') + ' copied. Paste here or on another cover.');
        } catch (e) { status('Too large to copy.', 'neg'); }
    }
    function copyLayer(l) { copyLayers([l]); }
    function pasteLayer() {
        var list;
        try { list = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); } catch (e) { list = null; }
        if (list && !Array.isArray(list)) list = [list];
        if (!list || !list.length) { status('Nothing copied yet. Select a layer and press Copy.'); return; }
        var here = state.layers.map(function (o) { return o.x + ',' + o.y; });
        var off = list.some(function (l) { return here.indexOf(l.x + ',' + l.y) > -1; }) ? 24 : 0; // nudge if pasting onto itself
        list.forEach(function (l) { l.id = uid(); l.x += off; l.y += off; });
        state.layers = state.layers.concat(list);
        selIds = list.map(function (l) { return l.id; });
        commit(); refreshAll(); showTab('props');
    }
    function move(l, dir) {
        var i = state.layers.indexOf(l), j = clamp(i + dir, 0, state.layers.length - 1);
        if (i === j) return;
        state.layers.splice(i, 1); state.layers.splice(j, 0, l);
        commit(); refreshAll();
    }
    function align(l, where) {
        var M = 40, box = visBox(l);
        var cs = corners(box);
        var before = { x: box.x, y: box.y };
        var minX = Math.min.apply(null, cs.map(function (p) { return p.x; })), maxX = Math.max.apply(null, cs.map(function (p) { return p.x; }));
        var minY = Math.min.apply(null, cs.map(function (p) { return p.y; })), maxY = Math.max.apply(null, cs.map(function (p) { return p.y; }));
        var dx = 0, dy = 0;
        if (where === 'left') dx = M - minX;
        if (where === 'right') dx = (W - M) - maxX;
        if (where === 'hcenter') dx = W / 2 - before.x;
        if (where === 'top') dy = M - minY;
        if (where === 'bottom') dy = (H - M) - maxY;
        if (where === 'vmiddle') dy = H / 2 - before.y;
        l.x += dx; l.y += dy;
        l.x = Math.round(l.x); l.y = Math.round(l.y);
        commit(); render(); renderPropsValues();
    }
    function select(id, additive) {
        if (!id) selIds = [];
        else if (additive) selIds = isSel({ id: id }) ? selIds.filter(function (x) { return x !== id; }) : selIds.concat([id]);
        else selIds = [id];
        renderLayers(); renderProps(); render();
        if (selIds.length) showTab('props');
    }
    // Align several layers to each other, or space them evenly
    function alignGroup(list, where) {
        var bs = list.map(function (o) { return { o: o, b: bounds(o) }; });
        var g = { x0: Math.min.apply(null, bs.map(function (r) { return r.b.x0; })), x1: Math.max.apply(null, bs.map(function (r) { return r.b.x1; })),
                  y0: Math.min.apply(null, bs.map(function (r) { return r.b.y0; })), y1: Math.max.apply(null, bs.map(function (r) { return r.b.y1; })) };
        if (where === 'dist-h' || where === 'dist-v') {
            var hz = where === 'dist-h';
            bs.sort(function (a, b) { return hz ? a.b.x0 - b.b.x0 : a.b.y0 - b.b.y0; });
            var total = bs.reduce(function (s2, r) { return s2 + (hz ? r.b.x1 - r.b.x0 : r.b.y1 - r.b.y0); }, 0);
            var gap = ((hz ? g.x1 - g.x0 : g.y1 - g.y0) - total) / (bs.length - 1), pos = hz ? g.x0 : g.y0;
            bs.forEach(function (r) {
                var size = hz ? r.b.x1 - r.b.x0 : r.b.y1 - r.b.y0;
                if (hz) r.o.x += pos - r.b.x0; else r.o.y += pos - r.b.y0;
                pos += size + gap;
            });
        } else {
            bs.forEach(function (r) {
                if (where === 'left') r.o.x += g.x0 - r.b.x0;
                if (where === 'right') r.o.x += g.x1 - r.b.x1;
                if (where === 'hcenter') r.o.x += (g.x0 + g.x1) / 2 - (r.b.x0 + r.b.x1) / 2;
                if (where === 'top') r.o.y += g.y0 - r.b.y0;
                if (where === 'bottom') r.o.y += g.y1 - r.b.y1;
                if (where === 'vmiddle') r.o.y += (g.y0 + g.y1) / 2 - (r.b.y0 + r.b.y1) / 2;
            });
        }
        list.forEach(function (o) { o.x = Math.round(o.x); o.y = Math.round(o.y); });
        commit(); render();
    }

    /* =====================================================================
       Layers panel
       ===================================================================== */
    function layerThumb(l) {
        var t = el('span', { class: 'cbld-layer-thumb', 'aria-hidden': 'true' });
        if (l.type === 'image' && l.src) t.appendChild(el('img', { src: images[l.src] ? images[l.src].shown : l.src, alt: '' }));
        else if (l.type === 'emoji') t.textContent = l.char;
        else if (l.type === 'text') t.textContent = 'T';
        else t.textContent = '■';
        return t;
    }
    function layerLabel(l) {
        if (l.label) return l.label;
        if (l.type === 'text') return fillName(l.text).split('\n')[0].slice(0, 40) || 'Text';
        return l.name;
    }
    function renameLayer(l, nameEl) {
        var input = el('input', { type: 'text', class: 'cbld-rename', value: layerLabel(l), maxlength: 60, 'aria-label': 'Layer name' });
        var done = function (save) {
            if (!input.parentNode) return;
            if (save) { var v = input.value.trim(); if (v) l.label = v; else delete l.label; commit(); }
            renderLayers();
        };
        input.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); });
        input.addEventListener('blur', function () { done(true); });
        input.addEventListener('click', function (ev) { ev.stopPropagation(); });
        nameEl.replaceWith(input);
        input.focus(); input.select();
    }
    function renderLayers() {
        var list = $('[data-layers]');
        list.textContent = '';
        state.layers.slice().reverse().forEach(function (l) {
            var nameEl = el('span', { class: 'cbld-layer-name', text: layerLabel(l), title: 'Double-click to rename' });
            nameEl.addEventListener('dblclick', function (e) { e.stopPropagation(); renameLayer(l, nameEl); });
            var row = el('li', { class: 'cbld-layer' + (isSel(l) ? ' selected' : '') + (l.hidden ? ' is-hidden' : ''), onclick: function (e) {
                if (e.target.closest('button, input')) return; select(l.id, e.shiftKey || e.ctrlKey || e.metaKey);
            } }, [layerThumb(l), nameEl]);
            var btns = el('span', { class: 'cbld-layer-btns' });
            btns.appendChild(iconBtn('eye', l.hidden ? 'Show' : 'Hide', function () { l.hidden = !l.hidden; commit(); refreshAll(); }, !l.hidden));
            btns.appendChild(iconBtn('lock', l.locked ? 'Unlock' : 'Lock', function () { l.locked = !l.locked; commit(); refreshAll(); }, l.locked));
            btns.appendChild(iconBtn('up', 'Bring forward', function () { move(l, 1); }));
            btns.appendChild(iconBtn('down', 'Send backward', function () { move(l, -1); }));
            btns.appendChild(iconBtn('trash', 'Delete layer', function () { removeLayer(l); }));
            row.appendChild(btns);
            list.appendChild(row);
        });
    }

    /* =====================================================================
       Property panels
       ===================================================================== */
    function field(label, input, cls) { return el('label', { class: 'cbld-field' + (cls ? ' ' + cls : '') }, [label, input]); }
    function bind(obj, key, input, opts2) {
        opts2 = opts2 || {};
        var isCheck = input.type === 'checkbox';
        var read = function () { return isCheck ? input.checked : (input.type === 'range' || input.type === 'number') ? Number(input.value) : input.value; };
        if (isCheck) input.checked = !!obj[key]; else input.value = obj[key] === undefined || obj[key] === null ? '' : obj[key];
        input.dataset.key = key;
        input.addEventListener(isCheck || input.tagName === 'SELECT' ? 'change' : 'input', function () {
            obj[key] = read();
            if (opts2.after) opts2.after();
            render();
            if (isCheck || input.tagName === 'SELECT' || opts2.rerender) { commit(); if (opts2.rerender) opts2.rerender(); }
            else commitSoon();
            if (opts2.layers) renderLayers();
        });
        return input;
    }
    function range(obj, key, min, max, step, suffix, o) {
        var inp = el('input', { type: 'range', min: min, max: max, step: step || 1 });
        var out = el('output');
        var sync = function () { out.textContent = Math.round(Number(inp.value)) + (suffix || ''); };
        bind(obj, key, inp, Object.assign({}, o || {}, { after: function () { sync(); if (o && o.after) o.after(); } }));
        sync();
        inp.addEventListener('input', sync);
        var row = el('span', { class: 'cbld-range-row' }, [inp, out]);
        row.dataset.key = key;
        return row;
    }
    function number(obj, key) { return bind(obj, key, el('input', { type: 'number', step: 1 })); }
    function pick(obj, key, options, o) {
        var s = el('select');
        options.forEach(function (op) { s.appendChild(el('option', { value: op[0], text: op[1] })); });
        return bind(obj, key, s, o);
    }
    function colour(obj, key) { return bind(obj, key, el('input', { type: 'color' })); }
    function check(obj, key, label, o) { return el('label', { class: 'cbld-field check' }, [bind(obj, key, el('input', { type: 'checkbox' }), o), label]); }
    function seg(obj, key, options, o) {
        var box = el('span', { class: 'cbld-seg', role: 'group' });
        options.forEach(function (op) {
            box.appendChild(el('button', { type: 'button', class: obj[key] === op[0] ? 'on' : '', text: op[1], onclick: function () {
                obj[key] = op[0];
                $$('button', box).forEach(function (b) { b.classList.remove('on'); });
                this.classList.add('on');
                render(); commit(); if (o && o.rerender) o.rerender();
            } }));
        });
        return box;
    }

    function renderProps() {
        var box = $('[data-props]');
        box.textContent = '';
        var many = selectedLayers();
        if (many.length > 1) { renderMultiProps(box, many); return; }
        var l = selected();
        if (!l) {
            box.appendChild(el('p', { class: 'cbld-empty', text: 'Nothing selected. Click something on the cover, or pick a layer from the list.' }));
            return;
        }
        var typeName = { image: 'Image', text: 'Text', shape: 'Shape', emoji: 'Emoji' }[l.type];
        box.appendChild(el('div', { class: 'cbld-props-head' }, [el('h3', { text: typeName })]));
        var f = el('div', { class: 'cbld-fields' });
        var rer = { rerender: renderProps };

        if (l.type === 'text') {
            var ta = el('textarea', { rows: 3 });
            f.appendChild(field('Text', bind(l, 'text', ta, { layers: true }), 'wide'));
            f.appendChild(el('p', { class: 'text-small text-muted wide', style: 'grid-column:1/-1;margin:-.4rem 0 0', text: '{name} becomes this book or shelf\'s name.' }));
            var fontSel = pick(l, 'font', Object.keys(FONTS).map(function (k) { return [k, FONTS[k].label]; }), { after: function () { ensureFont(l.font, l.weight); } });
            f.appendChild(field('Font', fontSel));
            f.appendChild(field('Weight', pick(l, 'weight', [[400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold']].map(function (o) { return [String(o[0]), o[1]]; }), { after: function () { l.weight = Number(l.weight); ensureFont(l.font, l.weight); } })));
            f.appendChild(field('Size', range(l, 'size', 10, 240, 1, 'px')));
            f.appendChild(field('Box width', range(l, 'w', 60, W, 1, 'px')));
            f.appendChild(field('Align', seg(l, 'align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']])));
            var auto = el('input', { type: 'checkbox' }); auto.checked = l.color === 'auto';
            var col = el('input', { type: 'color' }); col.value = l.color === 'auto' ? textColour(l) : l.color; col.disabled = l.color === 'auto';
            auto.addEventListener('change', function () { l.color = auto.checked ? 'auto' : col.value; col.disabled = auto.checked; render(); commit(); });
            col.addEventListener('input', function () { l.color = col.value; render(); commitSoon(); });
            f.appendChild(field('Colour', col));
            f.appendChild(el('label', { class: 'cbld-field check' }, [auto, 'Automatic colour']));
            f.appendChild(field('Letter spacing', range(l, 'spacing', -5, 30, 1, 'px')));
            f.appendChild(field('Line height', range(l, 'lineHeight', 80, 200, 5, '%')));
            f.appendChild(check(l, 'upper', 'Uppercase'));
            f.appendChild(field('Outline', range(l, 'stroke', 0, 14, 1, 'px')));
            f.appendChild(field('Outline colour', colour(l, 'strokeColor')));
            f.appendChild(field('Highlight', seg(l, 'bgStyle', [['none', 'None'], ['box', 'Box'], ['pill', 'Pill']], rer), 'wide'));
            if (l.bgStyle && l.bgStyle !== 'none') {
                f.appendChild(field('Highlight colour', colour(l, 'bgColor')));
                f.appendChild(field('Highlight opacity', range(l, 'bgAlpha', 0, 100, 1, '%')));
                f.appendChild(field('Highlight padding', range(l, 'bgPad', 0, 80, 1, 'px')));
            }
        } else if (l.type === 'image') {
            f.appendChild(field('Backing', pick(l, 'backing', [['none', 'None'], ['rounded', 'Rounded square'], ['circle', 'Circle']], rer)));
            if (l.backing !== 'none') {
                f.appendChild(field('Backing colour', colour(l, 'backingColor')));
                f.appendChild(field('Backing opacity', range(l, 'backingAlpha', 0, 100, 1, '%')));
                f.appendChild(field('Backing padding', range(l, 'backingPad', 0, 80, 1, '%')));
            }
            f.appendChild(check(l, 'tint', 'Single colour', rer));
            if (l.tint) f.appendChild(field('Colour', colour(l, 'tintColor')));
            f.appendChild(field('Corner rounding', range(l, 'radius', 0, 50, 1, '%')));
            ['bright', 'contrast', 'sat'].forEach(function (k) { if (l[k] === undefined) l[k] = 100; });
            f.appendChild(field('Brightness', range(l, 'bright', 0, 200, 1, '%')));
            f.appendChild(field('Contrast', range(l, 'contrast', 0, 200, 1, '%')));
            f.appendChild(field('Saturation', range(l, 'sat', 0, 200, 1, '%')));
            f.appendChild(check(l, 'invert', 'Invert colours'));
            f.appendChild(el('p', { class: 'text-small text-muted', style: 'margin:-.3rem 0 0;align-self:end', text: '50% crops a square image to a circle.' }));
        } else if (l.type === 'emoji') {
            var e = el('input', { type: 'text', maxlength: 16 });
            f.appendChild(field('Emoji', bind(l, 'char', e, { layers: true }), 'wide'));
            if (!l.style) l.style = 'system';
            f.appendChild(field('Style', pick(l, 'style', Object.keys(EMOJI_STYLES).map(function (k) { return [k, EMOJI_STYLES[k]]; }))));
            f.appendChild(el('div', { class: 'cbld-field', style: 'align-self:end' }, [el('button', { type: 'button', class: 'button outline', text: 'Change emoji…',
                onclick: function () { showTab('add'); openLib('emoji'); $('[data-query]').focus(); } })]));
        } else if (l.type === 'shape') {
            f.appendChild(field('Shape', pick(l, 'shape', [['roundrect', 'Rounded rectangle'], ['rect', 'Rectangle'], ['circle', 'Circle / ellipse'], ['pill', 'Pill'], ['line', 'Line']], rer)));
            f.appendChild(field('Fill', colour(l, 'fill')));
            f.appendChild(field('Fill opacity', range(l, 'fillAlpha', 0, 100, 1, '%')));
            if (l.shape !== 'line') {
                f.appendChild(field('Border', colour(l, 'stroke')));
                f.appendChild(field('Border width', range(l, 'strokeWidth', 0, 30, 1, 'px')));
            }
            if (l.shape === 'roundrect') f.appendChild(field('Corner radius', range(l, 'radius', 0, 200, 1, 'px')));
        }

        // Common
        f.appendChild(field('X', number(l, 'x')));
        f.appendChild(field('Y', number(l, 'y')));
        if (l.type !== 'text') {
            f.appendChild(field('Width', number(l, 'w')));
            f.appendChild(field('Height', number(l, 'h')));
        }
        f.appendChild(field('Rotation', range(l, 'rot', -180, 180, 1, '°')));
        f.appendChild(field('Opacity', range(l, 'opacity', 0, 100, 1, '%')));
        f.appendChild(check(l, 'shadow', 'Drop shadow'));
        box.appendChild(f);

        // Align to the cover edges (using the rotated bounding box) with a small margin
        var alignRow = el('div', { class: 'cbld-align', role: 'group', 'aria-label': 'Align on cover' });
        [['left', 'Left'], ['hcenter', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['vmiddle', 'Middle'], ['bottom', 'Bottom']].forEach(function (a) {
            alignRow.appendChild(el('button', { type: 'button', text: a[1], title: 'Align ' + a[1].toLowerCase(), onclick: function () { align(l, a[0]); } }));
        });
        box.appendChild(el('div', { class: 'cbld-field wide', style: 'margin-top:.9rem' }, ['Align on cover', alignRow]));

        var acts = el('div', { class: 'cbld-props-actions' });
        acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Duplicate', onclick: function () { duplicate(l); } }));
        if (l.type === 'image') {
            acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Flip horizontal', onclick: function () { l.flipX = !l.flipX; commit(); render(); } }));
            acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Flip vertical', onclick: function () { l.flipY = !l.flipY; commit(); render(); } }));
        }
        if (l.type === 'image' && l.lib) acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Replace icon', onclick: function () { showTab('add'); $('[data-query]').focus(); } }));
        acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Delete', onclick: function () { removeLayer(l); } }));
        box.appendChild(acts);
    }
    function renderMultiProps(box, many) {
        box.appendChild(el('div', { class: 'cbld-props-head' }, [el('h3', { text: many.length + ' layers selected' })]));
        var row = function (label, items, fn) {
            var g = el('div', { class: 'cbld-align', role: 'group', 'aria-label': label });
            items.forEach(function (a) { g.appendChild(el('button', { type: 'button', text: a[1], title: label + ': ' + a[1], onclick: function () { fn(a[0]); } })); });
            return el('div', { class: 'cbld-field wide', style: 'margin-bottom:.8rem' }, [label, g]);
        };
        var sides = [['left', 'Left'], ['hcenter', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['vmiddle', 'Middle'], ['bottom', 'Bottom']];
        box.appendChild(row('Align to each other', sides, function (w) { alignGroup(many, w); }));
        box.appendChild(row('Align on cover', sides, function (w) {
            // move the group as one block
            var bs = many.map(bounds);
            var g = { x0: Math.min.apply(null, bs.map(function (b) { return b.x0; })), x1: Math.max.apply(null, bs.map(function (b) { return b.x1; })),
                      y0: Math.min.apply(null, bs.map(function (b) { return b.y0; })), y1: Math.max.apply(null, bs.map(function (b) { return b.y1; })) };
            var M = 40, dx = 0, dy = 0;
            if (w === 'left') dx = M - g.x0; if (w === 'right') dx = W - M - g.x1; if (w === 'hcenter') dx = W / 2 - (g.x0 + g.x1) / 2;
            if (w === 'top') dy = M - g.y0; if (w === 'bottom') dy = H - M - g.y1; if (w === 'vmiddle') dy = H / 2 - (g.y0 + g.y1) / 2;
            many.forEach(function (o) { o.x = Math.round(o.x + dx); o.y = Math.round(o.y + dy); });
            commit(); render();
        }));
        if (many.length > 2) box.appendChild(row('Space evenly', [['dist-h', 'Horizontally'], ['dist-v', 'Vertically']], function (w) { alignGroup(many, w); }));
        var op = { opacity: Math.round(many.reduce(function (s2, o) { return s2 + o.opacity; }, 0) / many.length) };
        var opRow = range(op, 'opacity', 0, 100, 1, '%', { after: function () { many.forEach(function (o) { o.opacity = op.opacity; }); } });
        box.appendChild(el('div', { class: 'cbld-fields' }, [field('Opacity', opRow)]));
        var acts = el('div', { class: 'cbld-props-actions' });
        acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Duplicate', onclick: function () { duplicateMany(many); } }));
        acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Copy', onclick: function () { copyLayers(many); } }));
        acts.appendChild(el('button', { type: 'button', class: 'button outline', text: 'Delete', onclick: function () { removeMany(many); } }));
        box.appendChild(acts);
        box.appendChild(el('p', { class: 'text-small text-muted mt-s mb-none', text: 'Drag any of them to move all. Shift-click to add or remove a layer.' }));
    }
    // Update just the numbers while dragging (rebuilding the form would steal focus)
    function renderPropsValues() {
        var l = selected();
        if (!l) return;
        $$('[data-props] [data-key]').forEach(function (inp) {
            var k = inp.dataset.key;
            if (inp.classList && inp.classList.contains('cbld-range-row')) {
                var r = $('input', inp), o = $('output', inp);
                r.value = l[k]; o.textContent = Math.round(l[k]) + (o.textContent.replace(/^-?[\d.]+/, ''));
            } else if (inp.type === 'number' && document.activeElement !== inp) inp.value = Math.round(l[k]);
        });
    }

    /* =====================================================================
       Background panel
       ===================================================================== */
    var PRESETS = [
        ['Midnight', '#1e2a4a', '#0b1020', '#3b4a8a'], ['Ocean', '#0ea5e9', '#1e3a8a', '#22d3ee'], ['Forest', '#16a34a', '#064e3b', '#84cc16'],
        ['Sunset', '#f97316', '#be123c', '#facc15'], ['Grape', '#8b5cf6', '#4c1d95', '#ec4899'], ['Slate', '#64748b', '#1e293b', '#94a3b8'],
        ['Ember', '#ef4444', '#7c2d12', '#f59e0b'], ['Teal', '#14b8a6', '#134e4a', '#5eead4'], ['Gold', '#f59e0b', '#92400e', '#fde047'],
        ['Rose', '#ec4899', '#831843', '#f9a8d4'], ['Snow', '#f8fafc', '#cbd5e1', '#e0f2fe'], ['Graphite', '#374151', '#111827', '#6b7280'],
        ['Aurora', '#22c55e', '#312e81', '#06b6d4'], ['Lagoon', '#06b6d4', '#0f766e', '#a5f3fc'], ['Peach', '#fdba74', '#fb7185', '#fde68a'],
        ['Mint', '#a7f3d0', '#059669', '#ecfccb'], ['Night sky', '#0f172a', '#1e1b4b', '#6366f1'], ['Cherry', '#be123c', '#4c0519', '#fb7185'],
        ['Steel', '#94a3b8', '#334155', '#e2e8f0'], ['Sand', '#fde68a', '#b45309', '#fef3c7'], ['Neon', '#a3e635', '#7c3aed', '#22d3ee'],
        ['Royal', '#4338ca', '#1e1b4b', '#f59e0b'], ['Moss', '#65a30d', '#1a2e05', '#bef264'], ['Dusk', '#7c3aed', '#f97316', '#fb7185']
    ];
    var PATTERNS = [['none', 'None'], ['dots', 'Dots'], ['grid', 'Grid'], ['plus', 'Plus signs'], ['diagonal', 'Diagonal lines'], ['stripes', 'Stripes'],
        ['waves', 'Waves'], ['zigzag', 'Zigzag'], ['hexagons', 'Hexagons'], ['triangles', 'Triangles'], ['isometric', 'Isometric'],
        ['circuit', 'Circuit'], ['topo', 'Topographic'], ['rings', 'Rings'], ['rays', 'Sunburst'], ['stars', 'Sparkles'],
        ['confetti', 'Confetti'], ['bubbles', 'Bubbles'], ['emoji', 'Emoji wallpaper']];
    function renderBg() {
        var b = state.bg, f = $('[data-bg-fields]'), pf = $('[data-bg-photo-fields]'), of = $('[data-bg-overlay-fields]');
        f.textContent = ''; pf.textContent = ''; of.textContent = '';
        Object.keys(defaultBg()).forEach(function (k) { if (b[k] === undefined) b[k] = bgv(b, k); });
        var rer = { rerender: renderBg };
        f.appendChild(field('Style', pick(b, 'style', [['linear', 'Gradient'], ['radial', 'Glow'], ['conic', 'Conic'], ['mesh', 'Mesh'], ['solid', 'Solid']], rer)));
        if (b.style !== 'solid' && b.style !== 'mesh') f.appendChild(field('Colours', seg(b, 'stops', [[2, 'Two'], [3, 'Three']], rer)));
        f.appendChild(field('Colour 1', colour(b, 'c1')));
        if (b.style !== 'solid') f.appendChild(field(b.stops === 3 && b.style !== 'mesh' ? 'Colour 3 (end)' : 'Colour 2', colour(b, 'c2')));
        if (b.style === 'mesh' || (b.stops === 3 && b.style !== 'solid')) f.appendChild(field(b.style === 'mesh' ? 'Colour 3' : 'Colour 2 (middle)', colour(b, 'c3')));
        if (b.style === 'linear' || b.style === 'conic') f.appendChild(field('Angle', range(b, 'angle', 0, 360, 5, '°')));

        f.appendChild(field('Pattern', pick(b, 'pattern', PATTERNS, rer), 'wide'));
        if (b.pattern !== 'none') {
            f.appendChild(field('Strength', range(b, 'patternAlpha', 2, 60, 1, '%')));
            f.appendChild(field('Scale', range(b, 'patternScale', 40, 250, 5, '%')));
            f.appendChild(field('Pattern colour', pick(b, 'patternColor', [['auto', 'Automatic'], ['light', 'White'], ['dark', 'Black'], ['custom', 'Custom']], rer)));
            if (b.patternColor === 'custom') f.appendChild(field('Custom colour', colour(b, 'patternCustom')));
            if (b.pattern === 'emoji') {
                var ei = el('input', { type: 'text', maxlength: 16 });
                f.appendChild(field('Wallpaper emoji', bind(b, 'patternEmoji', ei)));
            }
        }
        of.appendChild(field('Bottom shade', range(b, 'shade', 0, 85, 1, '%')));
        of.appendChild(field('Vignette', range(b, 'vignette', 0, 85, 1, '%')));
        of.appendChild(field('Grain', range(b, 'grain', 0, 60, 1, '%')));
        $('[data-act="bg-clear"]').hidden = !b.image;
        if (b.image) {
            pf.appendChild(field('Darken', range(b, 'imageDim', 0, 85, 1, '%')));
            pf.appendChild(field('Blur', range(b, 'imageBlur', 0, 30, 1, 'px')));
        }
    }
    function applyPreset(p) {
        var b = state.bg;
        b.c1 = p[1]; b.c2 = p[2]; b.c3 = p[3] || b.c3;
        if (b.style === 'solid') b.style = 'linear';
        commit(); renderBg(); render();
    }
    (function presets() {
        var box = $('[data-presets]');
        var shelf = function (h, label) { return [label, hsl2hex(h, 55, 46), hsl2hex((h + 40) % 360, 60, 28), hsl2hex((h + 200) % 360, 70, 55)]; };
        var list = [shelf(CFG.hue, 'This shelf')];
        (CFG.shelfHues || []).filter(function (h) { return h !== CFG.hue; }).slice(0, 6).forEach(function (h) { list.push(shelf(h, 'Shelf colour')); });
        list.concat(PRESETS).forEach(function (p) {
            box.appendChild(el('button', { type: 'button', class: 'cbld-swatch', title: p[0], 'aria-label': p[0],
                style: 'background:linear-gradient(135deg,' + p[1] + ',' + (p[3] || p[2]) + ' 55%,' + p[2] + ')', onclick: function () { applyPreset(p); } }));
        });
    })();
    // Surprise me: a random palette, style and pattern (undo brings the old one back)
    $('[data-act="bg-random"]').addEventListener('click', function () {
        var r = function (a) { return a[Math.floor(Math.random() * a.length)]; }, b = state.bg, p = r(PRESETS);
        b.c1 = p[1]; b.c2 = p[2]; b.c3 = p[3];
        b.style = r(['linear', 'linear', 'radial', 'mesh', 'conic']);
        b.stops = Math.random() < 0.35 ? 3 : 2;
        b.angle = r([45, 90, 135, 160, 200, 315]);
        b.pattern = r(['none', 'dots', 'grid', 'hexagons', 'topo', 'circuit', 'waves', 'plus', 'stars', 'isometric', 'triangles', 'rings']);
        b.patternAlpha = 6 + Math.round(Math.random() * 10);
        b.patternScale = r([80, 100, 100, 130]);
        b.vignette = r([0, 0, 25, 35]); b.grain = r([0, 0, 0, 12]);
        commit(); renderBg(); render();
        status('Background shuffled: ' + p[0] + '. Undo to go back.');
    });
    $('[data-act="bg-clear"]').addEventListener('click', function () { state.bg.image = null; commit(); renderBg(); render(); });

    /* =====================================================================
       Icon libraries
       ===================================================================== */
    var LIBS = {
        dashboard: {
            label: 'Dashboard Icons', base: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/',
            index: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/tree.json', credit: 'Dashboard Icons by homarr-labs (jsDelivr).',
            parse: function (tree) {
                var seen = {};
                (tree.svg || []).forEach(function (f) { seen[f.replace(/\.svg$/, '')] = 'svg'; });
                (tree.png || []).forEach(function (f) { var n = f.replace(/\.png$/, ''); if (!seen[n]) seen[n] = 'png'; });
                return Object.keys(seen).sort().map(function (n) { return { id: n, name: n.replace(/-/g, ' '), ext: seen[n] }; });
            },
            url: function (i) { return this.base + i.ext + '/' + i.id + '.' + i.ext; },
            fallback: function (i) { return this.base + 'png/' + i.id + '.png'; }
        },
        selfhst: {
            label: 'selfh.st Icons', base: 'https://cdn.jsdelivr.net/gh/selfhst/icons/',
            index: 'https://cdn.jsdelivr.net/gh/selfhst/icons/index.json', credit: 'selfh.st/icons (jsDelivr).',
            parse: function (list) {
                return list.map(function (i) { return { id: i.Reference, name: i.Name, ext: i.SVG === 'Yes' ? 'svg' : 'png', light: i.Light === 'Yes', dark: i.Dark === 'Yes', tags: (i.Tags || '').toLowerCase() }; });
            },
            url: function (i, v) { var s = (v === 'light' && i.light) ? '-light' : (v === 'dark' && i.dark) ? '-dark' : ''; return this.base + i.ext + '/' + i.id + s + '.' + i.ext; },
            fallback: function (i) { return this.base + 'png/' + i.id + '.png'; }
        }
    };
    var SI = 'https://cdn.jsdelivr.net/npm/simple-icons@16.42.0/';
    LIBS.simple = {
        label: 'Brands', base: SI + 'icons/', index: SI + 'data/simple-icons.json',
        credit: 'Brand icons from Simple Icons (CC0). Logos are trademarks of their owners.',
        parse: function (d) {
            return (d.icons || d).map(function (i) {
                var slug = i.slug || i.title.toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
                var al = i.aliases ? [].concat(i.aliases.aka || [], i.aliases.dup ? i.aliases.dup.map(function (x) { return x.title; }) : []) : [];
                return { id: slug, name: i.title, ext: 'svg', hex: i.hex, tags: al.join(' ').toLowerCase() };
            });
        },
        url: function (i) { return this.base + i.id + '.svg'; },
        fallback: function (i) { return this.base + i.id + '.svg'; }
    };
    var EMOJI_GROUPS = [[0, 'Smileys'], [1, 'People'], [3, 'Animals & nature'], [4, 'Food'], [5, 'Travel & places'],
        [6, 'Activities'], [7, 'Objects'], [8, 'Symbols'], [9, 'Flags']];
    LIBS.emoji = {
        label: 'Emoji', index: 'https://cdn.jsdelivr.net/npm/emojibase-data@18.0.0/en/compact.json',
        credit: 'Emoji names from Emojibase. Drawn with Twemoji (CC BY 4.0), OpenMoji (CC BY-SA 4.0) or your system font.',
        parse: function (list) {
            return list.filter(function (e) { return e.group !== undefined && e.group !== 2; }) // skip skin-tone components
                .sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
                .map(function (e) {
                    return { id: e.hexcode, name: e.label, char: e.unicode, group: e.group, tags: (e.tags || []).join(' '),
                             skins: e.skins ? e.skins.map(function (k) { return k.unicode; }) : null };
                });
        },
        url: function () { return null; }, fallback: function () { return null; }
    };
    var EMOJI_SUGGEST = '📚 📘 🖥️ 💻 🗄️ 🌐 🔒 🛡️ 🐳 ⚙️ 🔧 🧰 📦 🚀 💾 🧠 📡 🔌 🏠 🎬 🎵 📷 🧪 ☁️ ⚡ 🧭 📝 💡 🔥 🧩 🗺️ 📊 🔑 🧑‍💻 📈 🛠️ 🏢 📱 🖨️ 🎮'.split(' ');
    var emojiGroup = null, skinTone = 0;
    var SOURCE_KEYS = ['dashboard', 'selfhst', 'simple', 'emoji'];
    // Common IT/MSP tools for "Logo from website" (commercial tools the open libraries don't carry)
    var LOGO_PICKS = [['Datto RMM', 'datto.com'], ['NinjaOne', 'ninjaone.com'], ['ConnectWise', 'connectwise.com'], ['Kaseya', 'kaseya.com'],
        ['N-able', 'n-able.com'], ['Huntress', 'huntress.com'], ['SentinelOne', 'sentinelone.com'], ['Sophos', 'sophos.com'],
        ['Bitdefender', 'bitdefender.com'], ['Microsoft', 'microsoft.com'], ['Rewst', 'rewst.io'], ['HaloPSA', 'halopsa.com'],
        ['Autotask', 'autotask.net'], ['IT Glue', 'itglue.com'], ['Hudu', 'hudu.com'], ['Pax8', 'pax8.com'], ['Mimecast', 'mimecast.com'],
        ['Proofpoint', 'proofpoint.com'], ['Duo', 'duo.com'], ['Veeam', 'veeam.com'], ['Acronis', 'acronis.com'], ['ScreenConnect', 'screenconnect.com'],
        ['Splashtop', 'splashtop.com'], ['Liongard', 'liongard.com'], ['Auvik', 'auvik.com'], ['Keeper', 'keepersecurity.com'],
        ['WatchGuard', 'watchguard.com'], ['SonicWall', 'sonicwall.com'], ['Barracuda', 'barracuda.com'], ['Cisco Meraki', 'meraki.cisco.com'],
        ['CIPP', 'cipp.app'], ['Avanan', 'avanan.com']];
    var SUGGEST = ['proxmox', 'docker', 'linux', 'ubuntu-linux', 'debian-linux', 'ubuntu', 'debian', 'jellyfin', 'plex', 'emby', 'traefik', 'nginx',
        'cloudflare', 'authentik', 'home-assistant', 'truenas', 'unraid', 'synology', 'portainer', 'grafana', 'prometheus', 'uptime-kuma',
        'gitlab', 'github', 'gitea', 'nextcloud', 'vaultwarden', 'bitwarden', 'pi-hole', 'adguard-home', 'wireguard', 'tailscale', 'crowdsec',
        'homarr', 'bookstack', 'ansible', 'kubernetes', 'microsoft', 'microsoft-365', 'windows', 'powershell', 'apple', 'android',
        'raspberry-pi', 'mailcow', 'immich', 'paperless-ngx', 'sonarr', 'radarr', 'overseerr', 'jellyseerr'];
    var lib = 'dashboard', variant = '', indexes = {}, searchTimer;

    function loadIndex(key) {
        if (indexes[key]) return Promise.resolve(indexes[key]);
        return fetch(LIBS[key].index).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (d) { indexes[key] = LIBS[key].parse(d).map(function (i) { i.lib = key; return i; }); return indexes[key]; });
    }
    function openLib(key) {
        lib = key;
        $$('[data-lib]').forEach(function (b) { b.classList.toggle('active', b.dataset.lib === key); });
        var isLogo = key === 'logo';
        $('[data-logo-panel]').hidden = !isLogo;
        $('[data-lib-search]').hidden = isLogo;
        $('[data-browse-wrap]').hidden = isLogo;
        $('[data-variant]').hidden = key !== 'selfhst' && key !== 'all';
        $('[data-emoji-tools]').hidden = key !== 'emoji';
        $('[data-lib-credit]').textContent = key === 'all' ? 'Dashboard Icons, selfh.st Icons, Simple Icons and emoji (jsDelivr).'
            : isLogo ? 'Logos are trademarks of their owners.' : LIBS[key].credit;
        if (isLogo) { renderLogoRecent(); return; }
        var keys = key === 'all' ? SOURCE_KEYS : [key];
        if (keys.every(function (k) { return indexes[k]; })) return search();
        $('[data-lib-info]').textContent = 'Loading ' + (key === 'all' ? 'all icon libraries' : LIBS[key].label) + '…';
        $('[data-results]').textContent = '';
        Promise.all(keys.map(loadIndex)).then(search)
            .catch(function () { $('[data-lib-info]').textContent = 'Could not load the icons. Check the connection and try again.'; });
    }
    function currentList() {
        if (lib === 'all') return SOURCE_KEYS.reduce(function (a, k) { return a.concat(indexes[k] || []); }, []);
        return indexes[lib];
    }
    var browseAll = false, pending = [], shown = 0, moreObserver = null;
    function search() {
        if (lib === 'logo') return;
        var list = currentList();
        if (!list) return;
        var q = $('[data-query]').value.trim().toLowerCase().replace(/\s+/g, ' '), qc = q.replace(/[\s_-]/g, '');
        var hits;
        var suggestedCount = 0, recentCount = 0;
        if (lib === 'emoji' && emojiGroup !== null) list = list.filter(function (i) { return i.group === emojiGroup; });
        if (!q && lib === 'emoji' && emojiGroup === null) {
            // homelab-friendly emoji first, then everything in the usual emoji order
            var byChar = {}; list.forEach(function (i) { byChar[i.char] = i; });
            var top = EMOJI_SUGGEST.map(function (c) { return byChar[c]; }).filter(Boolean);
            hits = top.concat(list.filter(function (i) { return top.indexOf(i) < 0; }));
            suggestedCount = top.length;
        } else if (!q && lib === 'emoji') {
            hits = list.slice();
        } else if (!q) {
            var byId = {}; list.forEach(function (i) { if (!byId[i.id]) byId[i.id] = i; }); // first library wins
            // icons matching this book's name and tags first, then popular homelab icons
            var mine = [];
            (CFG.keywords || []).forEach(function (k) {
                var kc = k.replace(/[\s_-]/g, '');
                list.forEach(function (i) {
                    var id = i.id.replace(/-/g, '');
                    if ((id === kc || id.indexOf(kc) === 0 || (kc.length >= 5 && id.indexOf(kc) > -1)) && mine.indexOf(i) < 0 && mine.length < 18) mine.push(i);
                });
            });
            var recent = recentIcons().filter(function (r) { return lib === 'all' || r.lib === lib; })
                .map(function (r) { return list.filter(function (i) { return i.lib === r.lib && i.id === r.item.id; })[0]; }).filter(Boolean).slice(0, 8);
            recentCount = recent.length;
            mine = mine.filter(function (i) { return recent.indexOf(i) < 0; });
            suggestedCount = mine.length;
            hits = recent.concat(mine, SUGGEST.map(function (id) { return byId[id]; }).filter(function (i) { return i && mine.indexOf(i) < 0 && recent.indexOf(i) < 0; }));
        } else {
            hits = list.filter(function (i) {
                var hay = (i.id + ' ' + i.name + ' ' + (i.tags || '')).toLowerCase();
                return hay.indexOf(q) > -1 || hay.replace(/[\s_-]/g, '').indexOf(qc) > -1;
            }).sort(function (a, b) { return (a.id.indexOf(qc) === 0 ? 0 : 1) - (b.id.indexOf(qc) === 0 ? 0 : 1) || a.id.length - b.id.length; });
        }
        if (browseAll && !q) {
            // every icon, A to Z, loaded as you scroll
            hits = lib === 'emoji' ? list.slice() : list.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
            recentCount = suggestedCount = 0;
        }
        var limit = browseAll || lib === 'emoji' ? Infinity : 96;
        $('[data-lib-info]').textContent = lib === 'emoji' && !q ? hits.length.toLocaleString() + ' emoji' + (emojiGroup === null ? ', homelab favourites first' : '') + '. Click as many as you like.'
            : browseAll && !q ? 'All ' + hits.length.toLocaleString() + ' icons, A to Z. Scroll for more.'
            : !q ? [recentCount ? 'Recently used' : '', suggestedCount ? 'suggested for this ' + CFG.typeLabel : '', 'popular homelab icons']
                .filter(Boolean).join(', ').replace(/^./, function (c) { return c.toUpperCase(); }) + '. Search all ' + list.length.toLocaleString() + ', or tick Show all icons.'
            : hits.length ? (hits.length > limit ? 'Showing 96 of ' + hits.length.toLocaleString() + ' matches. Tick Show all icons to see every match.' : hits.length.toLocaleString() + (hits.length === 1 ? ' match' : ' matches'))
            : 'No icons match “' + q + '”. Try another name, Logo from website, or upload your own.';
        var box = $('[data-results]');
        box.textContent = '';
        if (moreObserver) { moreObserver.disconnect(); moreObserver = null; }
        pending = hits.slice(0, limit).map(function (item, idx) {
            return { item: item, recent: !q && !browseAll && idx < recentCount, sugg: !q && !browseAll && idx >= recentCount && idx < recentCount + suggestedCount };
        });
        shown = 0;
        renderMore();
    }
    // Render results in batches; a sentinel at the end loads the next batch when it scrolls into view
    function renderMore() {
        var box = $('[data-results]'), batch = pending.slice(shown, shown + 150);
        var old = $('.cbld-more', box); if (old) old.remove();
        batch.forEach(function (r) { box.appendChild(resultButton(r.item, r.recent, r.sugg)); });
        shown += batch.length;
        if (shown < pending.length) {
            var more = el('button', { type: 'button', class: 'cbld-more', text: 'Show more (' + (pending.length - shown).toLocaleString() + ' left)', onclick: renderMore });
            box.appendChild(more);
            if ('IntersectionObserver' in window) {
                moreObserver = moreObserver || new IntersectionObserver(function (entries) { if (entries.some(function (e) { return e.isIntersecting; })) renderMore(); }, { root: box, rootMargin: '200px' });
                moreObserver.observe(more);
            }
        }
    }
    // Backup for the observer: load more when scrolled near the bottom
    $('[data-results]').addEventListener('scroll', function () {
        var b = this;
        if (shown < pending.length && b.scrollTop + b.clientHeight > b.scrollHeight - 300) renderMore();
    }, { passive: true });
    function emojiFor(item) { return skinTone && item.skins && item.skins[skinTone - 1] ? item.skins[skinTone - 1] : item.char; }
    function resultButton(item, isRecent, sugg) {
        var L = LIBS[item.lib || lib], thumb;
        if (item.lib === 'emoji') {
            var ech = emojiFor(item), eu = emojiUrl(ech, emojiStyle);
            if (eu) {
                thumb = el('img', { loading: 'lazy', alt: '', src: eu });
                thumb.onerror = function () { thumb.replaceWith(el('span', { class: 'cbld-emoji-thumb', text: ech })); };
            } else thumb = el('span', { class: 'cbld-emoji-thumb', text: ech });
        } else if (item.lib === 'simple') {
            // Simple Icons are single-colour SVGs: show them in the brand's colour
            thumb = el('span', { class: 'cbld-mask', style: '--m:url(' + L.url(item) + ');background-color:#' + (item.hex || '888') });
        } else {
            thumb = el('img', { loading: 'lazy', alt: '', src: L.url(item, variant) });
            thumb.onerror = function () { thumb.onerror = null; thumb.src = L.fallback(item); };
        }
        var srcName = lib === 'all' ? ' · ' + L.label : '';
        return el('button', { type: 'button', class: 'cbld-result' + (sugg ? ' suggested' : '') + (isRecent ? ' recent' : ''),
            title: item.name + srcName + (isRecent ? ' (recently used)' : sugg ? ' (suggested)' : ''), 'aria-label': item.name, onclick: function () { useIcon(item); } },
            [thumb, el('span', { text: item.name })]);
    }
    $('[data-browse-all]').addEventListener('change', function (e) { browseAll = e.target.checked; search(); });
    (function emojiTools() {
        var chips = $('[data-emoji-groups]');
        [[null, 'All']].concat(EMOJI_GROUPS).forEach(function (g) {
            chips.appendChild(el('button', { type: 'button', class: 'cbld-chip' + (g[0] === null ? ' on' : ''), text: g[1], onclick: function () {
                emojiGroup = g[0];
                $$('.cbld-chip', chips).forEach(function (b) { b.classList.remove('on'); });
                this.classList.add('on');
                search();
            } }));
        });
        $('[data-skin]').addEventListener('change', function (e) { skinTone = Number(e.target.value); search(); });
        var st = $('[data-emoji-style]');
        st.value = emojiStyle;
        st.addEventListener('change', function () {
            emojiStyle = st.value;
            try { localStorage.setItem('cbld:emoji-style', emojiStyle); } catch (e) {}
            // restyle the selected emoji layers too
            var changed = selectedLayers().filter(function (l) { return l.type === 'emoji'; });
            changed.forEach(function (l) { l.style = emojiStyle; });
            if (changed.length) { commit(); }
            render(); search(); // thumbnails follow the chosen style
        });
    })();

    /* ---------- Logo from website ---------- */
    var LOGO_RECENT = 'cbld:logos';
    function renderLogoRecent() {
        var picks = $('[data-logo-picks]');
        picks.textContent = '';
        var recent = []; try { recent = JSON.parse(localStorage.getItem(LOGO_RECENT) || '[]'); } catch (e) {}
        var seen = {};
        recent.concat(LOGO_PICKS).forEach(function (p) {
            if (seen[p[1]]) return; seen[p[1]] = true;
            picks.appendChild(el('button', { type: 'button', class: 'cbld-chip', title: p[1], onclick: function () { getLogo(p[1], p[0]); } }, [p[0]]));
        });
        $('[data-lib-info]').textContent = '';
        $('[data-results]').textContent = '';
    }
    function getLogo(domain, name) {
        domain = String(domain || '').trim();
        if (!domain) return;
        var url = CFG.logoUrl + '?domain=' + encodeURIComponent(domain);
        status('Fetching the logo for ' + domain + '…');
        fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.message || 'No logo found for ' + domain); });
            var label = name || domain.replace(/^www\./, '').split('.')[0].replace(/^./, function (c) { return c.toUpperCase(); });
            try {
                var recent = JSON.parse(localStorage.getItem(LOGO_RECENT) || '[]').filter(function (p) { return p[1] !== domain; });
                recent.unshift([label, domain]);
                localStorage.setItem(LOGO_RECENT, JSON.stringify(recent.slice(0, 12)));
            } catch (e) {}
            status('');
            var s2 = selected();
            if (s2 && s2.type === 'image') { s2.src = url; s2.fallback = null; s2.lib = 'logo'; s2.name = label; s2.tint = false; s2.fitOnLoad = true; commit(); refreshAll(); }
            else addLayer(newImage(url, label, { lib: 'logo' }));
        }).catch(function (err) { status(err.message, 'neg'); });
    }
    $('[data-logo-form]').addEventListener('submit', function (e) { e.preventDefault(); getLogo($('[data-logo-domain]').value); });
    var RECENT_KEY = 'cbld:recent';
    function recentIcons() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } }
    function remember(item) {
        var key = item.lib || lib;
        var list = recentIcons().filter(function (r) { return !(r.lib === key && r.item.id === item.id); });
        list.unshift({ lib: key, item: item });
        try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12))); } catch (e) {}
    }
    function useIcon(item) {
        remember(item);
        var key = item.lib || lib, L = LIBS[key], src = L.url(item, variant), s = selected();
        if (key === 'emoji') {
            var ch = emojiFor(item);
            if (s && s.type === 'emoji') { s.char = ch; s.name = item.name; commit(); refreshAll(); }
            else addLayer(newEmoji(ch, { name: item.name }));
            return;
        }
        var brand = key === 'simple' ? { tint: true, tintColor: '#' + (item.hex || 'ffffff') } : { tint: false };
        if (s && s.type === 'image') {
            Object.assign(s, { src: src, fallback: L.fallback(item), lib: key, libId: item.id, name: item.name, fitOnLoad: true }, brand);
            var keep = Math.max(s.w, s.h); s.w = s.h = keep;
            commit(); refreshAll();
        } else {
            addLayer(Object.assign(newImage(src, item.name, { fallback: L.fallback(item), lib: key, libId: item.id }), brand));
        }
    }
    $$('[data-lib]').forEach(function (b) { b.addEventListener('click', function () { openLib(b.dataset.lib); }); });
    $('[data-query]').addEventListener('input', function () { clearTimeout(searchTimer); searchTimer = setTimeout(search, 150); });
    $('[data-variant]').addEventListener('change', function (e) { variant = e.target.value; search(); });

    /* =====================================================================
       Uploads (layer or background) + drag & drop
       ===================================================================== */
    function readFile(file, cb) {
        if (!file || !/^image\//.test(file.type)) { status('Choose an image file (PNG, JPG, WebP, SVG or GIF).', 'neg'); return; }
        if (file.size > 6 * 1024 * 1024) { status('That image is over 6 MB. Try a smaller one.', 'neg'); return; }
        var r = new FileReader();
        r.onload = function () { status(''); cb(r.result, file.name.replace(/\.[^.]+$/, '')); };
        r.readAsDataURL(file);
    }
    $('[data-upload="layer"]').addEventListener('change', function (e) {
        readFile(e.target.files[0], function (data, name) { addLayer(newImage(data, name || 'Image')); });
        e.target.value = '';
    });
    $('[data-upload="bg"]').addEventListener('change', function (e) {
        readFile(e.target.files[0], function (data) { state.bg.image = data; if (state.bg.pattern !== 'none') state.bg.pattern = 'none'; commit(); renderBg(); render(); });
        e.target.value = '';
    });
    var drop = $('[data-drop]');
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('dragging'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('dragging'); }); });
    drop.addEventListener('drop', function (e) { readFile(e.dataTransfer.files[0], function (data, name) { addLayer(newImage(data, name || 'Image')); }); });

    $$('[data-add]').forEach(function (b) {
        b.addEventListener('click', function () {
            var t = b.dataset.add;
            if (t === 'emoji') { openLib('emoji'); $('[data-query]').focus(); return; }
            addLayer(t === 'text' ? newText(state.layers.some(function (l) { return l.type === 'text'; }) ? 'New text' : '{name}') : newShape());
        });
    });

    /* =====================================================================
       Templates (built-in starters + shared, stored on the server)
       ===================================================================== */
    function thumb(design) {
        var c = el('canvas', { width: W, height: H });
        renderTo(c.getContext('2d'), design);
        return c;
    }
    function applyDesign(design) {
        var d = JSON.parse(JSON.stringify(design));
        d.layers.forEach(function (l) { l.id = uid(); });
        state = d; selIds = [];
        commit(); refreshAll();
        status('Template applied. Undo brings back your previous design.');
    }
    function renderStarters() {
        var box = $('[data-starters]');
        box.textContent = '';
        STARTERS.forEach(function (s) {
            var d = s.make();
            var b = el('button', { type: 'button', class: 'cbld-tpl', onclick: function () { applyDesign(s.make()); } }, [thumb(d), el('span', { text: s.name })]);
            box.appendChild(b);
        });
    }
    var savedTemplates = [];
    function loadSaved() {
        var box = $('[data-saved]');
        fetch(CFG.templatesUrl, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (list) {
                savedTemplates = list || [];
                box.textContent = '';
                if (!savedTemplates.length) { box.appendChild(el('p', { class: 'text-small text-muted', style: 'grid-column:1/-1;margin:0', text: 'No shared templates yet.' })); return; }
                savedTemplates.forEach(function (t) {
                    var b = el('button', { type: 'button', class: 'cbld-tpl', title: 'By ' + t.by, onclick: function (e) {
                        if (e.target.closest('.cbld-tpl-del')) return; applyDesign(t.design);
                    } }, [thumb(t.design), el('span', { text: t.name })]);
                    if (CFG.canTemplates) {
                        b.appendChild(el('span', { class: 'cbld-tpl-del', role: 'button', tabindex: '0', 'aria-label': 'Delete template ' + t.name, text: '×', onclick: function () {
                            if (!confirm('Delete the template “' + t.name + '” for everyone?')) return;
                            post(CFG.templatesUrl + '/' + encodeURIComponent(t.id) + '/delete', new FormData()).then(loadSaved);
                        } }));
                    }
                    box.appendChild(b);
                });
            })
            .catch(function () { box.textContent = ''; box.appendChild(el('p', { class: 'text-small text-muted', text: 'Could not load shared templates.' })); });
    }
    function post(url, fd) {
        fd.append('_token', TOKEN);
        return fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-CSRF-TOKEN': TOKEN, Accept: 'application/json' } })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.message || ('HTTP ' + r.status)); return j; }); });
    }
    var tplForm = $('[data-save-tpl]');
    if (tplForm) {
        tplForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var input = $('input', tplForm), name = input.value.trim();
            if (!name) return;
            // store the real name as {name} so the template works for any book
            var d = JSON.parse(snapshot());
            d.layers.forEach(function (l) { if (l.type === 'text' && CFG.name) l.text = l.text.split(CFG.name).join('{name}'); });
            var fd = new FormData(); fd.append('name', name); fd.append('design', JSON.stringify(d));
            status('Saving template…');
            post(CFG.templatesUrl, fd).then(function () { input.value = ''; status('Template “' + name + '” saved for everyone.', 'pos'); loadSaved(); })
                .catch(function (err) { status('Could not save the template: ' + err.message, 'neg'); });
        });
    }

    /* =====================================================================
       Saved designs and "use this design on others"
       ===================================================================== */
    // A design with this cover's name stored as {name}, so it works on any book
    function portable(st, emojiFor) {
        var d = JSON.parse(JSON.stringify(st));
        d.layers.forEach(function (l) {
            if (l.type === 'text' && CFG.name) l.text = l.text.split(CFG.name).join('{name}');
            if (emojiFor && l.type === 'emoji' && l.char === ICON) l.char = emojiFor;
        });
        delete d.savedAt;
        return JSON.stringify(d);
    }
    function renderBlob(design, name, cb) {
        var c = el('canvas', { width: W, height: H });
        NAME = name;
        try { renderTo(c.getContext('2d'), design); } finally { NAME = CFG.name; }
        c.toBlob(function (b) { cb(b); }, 'image/png');
    }

    if (CFG.savedDesign && CFG.savedDesign.layers) {
        $('[data-saved-design]').hidden = false;
        var when = CFG.savedDesign.savedAt ? new Date(CFG.savedDesign.savedAt).toLocaleString() : '';
        $('[data-saved-design-slot]').appendChild(el('button', { type: 'button', class: 'cbld-tpl', title: 'Saved ' + when, onclick: function () {
            applyDesign(CFG.savedDesign); status('Reopened the design saved with the current cover.');
        } }, [thumb(CFG.savedDesign), el('span', { text: 'Saved ' + when })]));
    }

    (function bulk() {
        var box = $('[data-bulk]');
        if (!box) return;
        var list = $('[data-bulk-list]'), btn = $('[data-bulk-apply]'), out = $('[data-bulk-status]');
        (CFG.targets || []).forEach(function (t) {
            var cb = el('input', { type: 'checkbox', value: t.id });
            cb.dataset.near = t.near ? '1' : '';
            list.appendChild(el('li', {}, [el('label', { class: 'cbld-check' }, [cb, (t.emoji ? t.emoji + ' ' : '') + t.name,
                t.near ? el('span', { class: 'text-small text-muted', text: ' same shelf' }) : null])]));
        });
        var boxes = function () { return $$('input[type="checkbox"]', list); };
        var count = function () {
            var n = boxes().filter(function (b) { return b.checked; }).length;
            btn.disabled = !n; btn.textContent = 'Apply to ' + n;
        };
        list.addEventListener('change', count);
        $$('[data-bulk-select]').forEach(function (b) {
            b.addEventListener('click', function () {
                var mode = b.dataset.bulkSelect;
                boxes().forEach(function (c) { c.checked = mode === 'all' || (mode === 'near' && !!c.dataset.near); });
                count();
            });
        });
        btn.addEventListener('click', function () {
            var picked = boxes().filter(function (b) { return b.checked; }).map(function (b) {
                return CFG.targets.filter(function (t) { return String(t.id) === b.value; })[0];
            });
            if (!picked.length || !confirm('Replace the cover of ' + picked.length + ' ' + CFG.typeLabel + (picked.length === 1 ? '' : 's') + ' with this design?')) return;
            var useEmoji = $('[data-bulk-emoji]').checked, done = 0, failed = [];
            btn.disabled = true;
            (function next(i) {
                if (i >= picked.length) {
                    btn.disabled = false;
                    out.className = 'text-small mb-none ' + (failed.length ? 'text-warn' : 'text-pos');
                    out.textContent = 'Updated ' + done + ' of ' + picked.length + '.' + (failed.length ? ' Failed: ' + failed.join(', ') + '.' : '');
                    return;
                }
                var t = picked[i];
                out.className = 'text-small mb-none';
                out.textContent = 'Saving ' + (i + 1) + ' of ' + picked.length + ': ' + t.name + '…';
                var design = JSON.parse(portable(state, useEmoji && t.emoji ? t.emoji : null));
                renderBlob(design, t.name, function (blob) {
                    var fd = new FormData();
                    fd.append('image', blob, 'cover.png');
                    fd.append('design', JSON.stringify(design));
                    post(CFG.coversUrl + '/' + CFG.type + '/' + t.id, fd)
                        .then(function () { done++; }, function () { failed.push(t.name); })
                        .then(function () { next(i + 1); });
                });
            })(0);
        });
    })();

    /* =====================================================================
       Tabs, options, export
       ===================================================================== */
    function showTab(name) {
        $$('[data-tab]').forEach(function (b) { var on = b.dataset.tab === name; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
        $$('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== name; });
        if (name === 'templates' && !showTab.loaded) { showTab.loaded = true; renderStarters(); loadSaved(); }
    }
    $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });
    $('[data-opt="crop"]').addEventListener('change', function (e) { opts.crop = e.target.checked; drawOverlay(); });
    $('[data-opt="snap"]').addEventListener('change', function (e) { opts.snap = e.target.checked; });
    window.addEventListener('resize', function () { drawOverlay(); });

    function exportBlob(cb) {
        var c = el('canvas', { width: W, height: H });
        renderTo(c.getContext('2d'), state);
        try {
            c.toBlob(function (b) { if (b) cb(b); else status('Could not create the image.', 'neg'); }, 'image/png');
        } catch (e) { status('One of the images can’t be exported because its server blocks it. Replace it or upload a copy.', 'neg'); }
    }
    function showShortcuts() {
        var d = $('[data-shortcuts]');
        if (d && d.showModal && !d.open) d.showModal();
    }
    $('[data-act="shortcuts"]').addEventListener('click', showShortcuts);
    $('[data-act="copy"]').addEventListener('click', function () { var m = selectedLayers(); if (m.length) copyLayers(m); else status('Select a layer to copy.'); });
    $('[data-act="paste"]').addEventListener('click', pasteLayer);
    $('[data-act="undo"]').addEventListener('click', undo);
    $('[data-act="redo"]').addEventListener('click', redo);
    $('[data-act="download"]').addEventListener('click', function () {
        exportBlob(function (blob) {
            var a = el('a', { href: URL.createObjectURL(blob), download: (CFG.slug || 'cover') + '-cover.png' });
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        });
    });
    $('[data-act="save"]').addEventListener('click', function () {
        var btn = this;
        btn.disabled = true;
        status('Saving cover…');
        exportBlob(function (blob) {
            var fd = new FormData(); fd.append('image', blob, 'cover.png'); fd.append('design', portable(state));
            post(CFG.saveUrl, fd).then(function (j) {
                btn.disabled = false;
                var s = $('[data-status]');
                s.className = 'cbld-status text-small text-pos';
                s.textContent = 'Cover saved. ';
                s.appendChild(el('a', { href: j.url, text: 'View ' + (CFG.type === 'book' ? 'book' : 'shelf') }));
                if (CFG.next) {
                    s.appendChild(document.createTextNode(' · Next without a cover: '));
                    s.appendChild(el('a', { href: CFG.next.url, text: CFG.next.name }));
                    s.appendChild(document.createTextNode(' (' + CFG.next.left + ' left)'));
                }
                var cur = $('[data-current]');
                if (cur && j.cover) cur.replaceWith(el('img', { src: j.cover + '?v=' + Date.now(), alt: 'Current cover', 'data-current': '' }));
            }).catch(function (err) { btn.disabled = false; status('Could not save the cover: ' + err.message, 'neg'); });
        });
    });

    function refreshAll() {
        state.layers.forEach(function (l) { if (l.type === 'text') ensureFont(l.font, l.weight); });
        renderLayers(); renderProps(); renderBg(); render(); syncToolbar();
    }

    /* =====================================================================
       Start
       ===================================================================== */
    var localT = 0;
    try { state = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); localT = Number(localStorage.getItem(STORE_KEY + ':t') || 0); } catch (e) { state = null; }
    var serverT = CFG.savedDesign && CFG.savedDesign.savedAt ? Date.parse(CFG.savedDesign.savedAt) : 0;
    if (CFG.savedDesign && CFG.savedDesign.layers && (!state || serverT > localT)) {
        state = JSON.parse(JSON.stringify(CFG.savedDesign));
        delete state.savedAt;
    }
    if (!state || !state.bg || !Array.isArray(state.layers)) state = STARTERS[1].make();
    lastSnap = snapshot();
    refreshAll();
    showTab('add');
    openLib('dashboard');
    if (CFG.next) {
        status('Working through ' + CFG.typeLabel + 's without a cover. ');
        $('[data-status]').appendChild(el('a', { href: CFG.next.url, text: 'Skip to ' + CFG.next.name }));
    }
    if (CFG.preselect && CFG.preselect.length && $('[data-bulk]')) {
        var want = CFG.preselect.map(String), n = 0;
        $$('[data-bulk-list] input[type="checkbox"]').forEach(function (c) { if (want.indexOf(c.value) > -1) { c.checked = true; n++; } });
        $('[data-bulk-list]').dispatchEvent(new Event('change'));
        $('[data-bulk]').open = true;
        showTab('templates');
        status('Design this cover, then use “Apply to ' + n + '” in the Templates tab to give the other ' + n + ' the same design.');
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
})();
