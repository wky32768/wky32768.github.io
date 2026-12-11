(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function el(tag, attrs, text) {
        const node = document.createElement(tag);
        if (attrs) {
            Object.entries(attrs).forEach(([k, v]) => {
                if (v !== undefined && v !== null) node.setAttribute(k, String(v));
            });
        }
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function svgEl(tag, attrs) {
        const node = document.createElementNS(SVG_NS, tag);
        if (attrs) {
            Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
        }
        return node;
    }

    function playInPlayer(containerId, bvid, title) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const iframe = document.createElement('iframe');
        iframe.src = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=1&autoplay=1&high_quality=1`;
        iframe.title = title;
        iframe.allow = 'fullscreen; picture-in-picture; autoplay';
        iframe.allowFullscreen = true;
        const current = container.querySelector('iframe, .video-facade');
        if (current) current.replaceWith(iframe);
        container.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    /* ----------------------------------------------------
       1. INTERACTIVE WORLD LANGUAGE ATLAS
       ---------------------------------------------------- */
    function initLanguageAtlas(data) {
        const stage = document.getElementById('atlasStage');
        const legend = document.getElementById('familyLegend');
        const spotlight = document.getElementById('atlasSpotlight');
        const tagsWrap = document.getElementById('languageTags');
        if (!stage || !legend || !spotlight || !tagsWrap) return;

        const { map, families, languages } = data;
        const familyMap = new Map(families.map(f => [f.id, f]));

        let activeFamily = 'all';
        let selectedId = 'no'; // default spotlight matches featured Norwegian episode

        // Build SVG map (Natural Earth full-world projection)
        const svg = svgEl('svg', {
            class: 'atlas-svg',
            viewBox: map.viewBox,
            role: 'img',
            'aria-label': 'Interactive world map of 23 languages covered in Language Discussion Community'
        });

        // Curved globe ocean silhouette
        if (map.outlinePath) {
            svg.append(svgEl('path', { class: 'atlas-ocean', d: map.outlinePath }));
        }

        // Curved graticule lines
        if (map.graticulePath) {
            svg.append(svgEl('path', { class: 'atlas-graticule', d: map.graticulePath }));
        }

        // Base country silhouettes
        svg.append(svgEl('path', { class: 'atlas-countries', d: map.countriesPath }));

        // Separate layers so small sub-regions (Basque, Latium, Israel, Portugal) stay clickable above larger neighbors
        const regionsGroup = svgEl('g', { class: 'atlas-regions' });
        const overlaysGroup = svgEl('g', { class: 'atlas-overlays' });
        svg.append(regionsGroup, overlaysGroup);

        stage.append(svg);

        // Smooth viewBox zoom & pan state (base 0 0 1000 500)
        const BASE_W = 1000, BASE_H = 500, MAX_ZOOM = 6;
        const PRESETS = [
            { id: 'world',    label: 'World',    x: 0,   y: 0,   w: 1000, h: 500 },
            { id: 'europe',   label: 'Europe',   x: 366, y: 10,  w: 314,  h: 157 },
            { id: 'asia',     label: 'Asia',     x: 500, y: 43,  w: 434,  h: 217 },
            { id: 'africa',   label: 'Africa',   x: 269, y: 107, w: 556,  h: 278 },
            { id: 'americas', label: 'Americas', x: 0,   y: 113, w: 664,  h: 332 }
        ];
        let vb = { x: 0, y: 0, w: BASE_W, h: BASE_H };
        let animId = null;
        let activePreset = 'world';

        // Floating region preset pills (top-left)
        const presetsBar = el('div', { class: 'atlas-presets', role: 'group', 'aria-label': 'Map region views' });
        const presetBtns = new Map();
        PRESETS.forEach(p => {
            const btn = el('button', {
                type: 'button',
                class: 'atlas-preset-btn',
                'aria-pressed': String(p.id === 'world')
            }, p.label);
            btn.addEventListener('click', () => {
                activePreset = p.id;
                animateViewBox({ x: p.x, y: p.y, w: p.w, h: p.h });
                syncZoomUI();
            });
            presetsBar.append(btn);
            presetBtns.set(p.id, btn);
        });
        stage.append(presetsBar);

        // Floating zoom controls (top-right)
        const zoomBar = el('div', { class: 'atlas-zoom-controls', role: 'group', 'aria-label': 'Map zoom controls' });
        const btnZoomIn = el('button', { type: 'button', class: 'atlas-zoom-btn', 'aria-label': 'Zoom in', title: 'Zoom in' }, '+');
        const btnZoomOut = el('button', { type: 'button', class: 'atlas-zoom-btn', 'aria-label': 'Zoom out', title: 'Zoom out' }, '−');
        const btnReset = el('button', { type: 'button', class: 'atlas-zoom-btn atlas-reset-btn', 'aria-label': 'Reset map zoom', title: 'Reset view' }, '1×');
        zoomBar.append(btnZoomIn, btnZoomOut, btnReset);
        stage.append(zoomBar);

        function clampViewBox(next) {
            const w = Math.max(BASE_W / MAX_ZOOM, Math.min(BASE_W, next.w));
            const h = w * (BASE_H / BASE_W);
            const x = Math.max(0, Math.min(BASE_W - w, next.x));
            const y = Math.max(0, Math.min(BASE_H - h, next.y));
            return { x, y, w, h };
        }

        function applyViewBox(next) {
            vb = clampViewBox(next);
            svg.setAttribute('viewBox', `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`);
            stage.classList.toggle('is-zoomed', vb.w < BASE_W - 1);
            syncZoomUI();
        }

        function syncZoomUI() {
            const zoom = BASE_W / vb.w;
            btnZoomIn.disabled = zoom >= MAX_ZOOM - 0.05;
            btnZoomOut.disabled = zoom <= 1.02;
            btnReset.textContent = zoom <= 1.02 ? '1×' : `${zoom.toFixed(1)}×`;
            presetBtns.forEach((btn, id) => {
                btn.setAttribute('aria-pressed', String(id === activePreset));
            });
        }

        function animateViewBox(target) {
            if (animId) cancelAnimationFrame(animId);
            const start = { ...vb };
            const end = clampViewBox(target);
            const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280;
            if (!duration) { applyViewBox(end); return; }
            const t0 = performance.now();
            function tick(now) {
                const t = Math.min(1, (now - t0) / duration);
                const e = 1 - Math.pow(1 - t, 3);
                applyViewBox({
                    x: start.x + (end.x - start.x) * e,
                    y: start.y + (end.y - start.y) * e,
                    w: start.w + (end.w - start.w) * e,
                    h: start.h + (end.h - start.h) * e
                });
                if (t < 1) animId = requestAnimationFrame(tick);
                else animId = null;
            }
            animId = requestAnimationFrame(tick);
        }

        function zoomAround(factor, anchorX, anchorY) {
            activePreset = '';
            const nextW = Math.max(BASE_W / MAX_ZOOM, Math.min(BASE_W, vb.w / factor));
            const nextH = nextW * (BASE_H / BASE_W);
            const rx = (anchorX - vb.x) / vb.w;
            const ry = (anchorY - vb.y) / vb.h;
            animateViewBox({
                x: anchorX - rx * nextW,
                y: anchorY - ry * nextH,
                w: nextW,
                h: nextH
            });
        }

        btnZoomIn.addEventListener('click', () => zoomAround(1.6, vb.x + vb.w / 2, vb.y + vb.h / 2));
        btnZoomOut.addEventListener('click', () => zoomAround(1 / 1.6, vb.x + vb.w / 2, vb.y + vb.h / 2));
        btnReset.addEventListener('click', () => {
            activePreset = 'world';
            animateViewBox({ x: 0, y: 0, w: BASE_W, h: BASE_H });
        });

        // Double-click to zoom into clicked map point
        svg.addEventListener('dblclick', e => {
            const rect = svg.getBoundingClientRect();
            const sx = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
            const sy = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
            zoomAround(1.8, sx, sy);
        });

        // Ctrl/Cmd + Wheel zoom (or wheel when already zoomed) without hijacking normal page scroll
        svg.addEventListener('wheel', e => {
            if (!e.ctrlKey && !e.metaKey && vb.w >= BASE_W - 1) return;
            e.preventDefault();
            const rect = svg.getBoundingClientRect();
            const sx = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
            const sy = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
            const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
            activePreset = '';
            const nextW = Math.max(BASE_W / MAX_ZOOM, Math.min(BASE_W, vb.w / factor));
            const nextH = nextW * (BASE_H / BASE_W);
            const rx = (sx - vb.x) / vb.w;
            const ry = (sy - vb.y) / vb.h;
            applyViewBox({ x: sx - rx * nextW, y: sy - ry * nextH, w: nextW, h: nextH });
        }, { passive: false });

        // Drag-to-pan when zoomed in
        let drag = null;
        let didDrag = false;
        svg.addEventListener('pointerdown', e => {
            if (vb.w >= BASE_W - 1 || e.button !== 0) return;
            if (animId) { cancelAnimationFrame(animId); animId = null; }
            drag = { x: e.clientX, y: e.clientY, startVb: { ...vb }, pointerId: e.pointerId };
            didDrag = false;
        });
        window.addEventListener('pointermove', e => {
            if (!drag) return;
            const dxPx = e.clientX - drag.x;
            const dyPx = e.clientY - drag.y;
            if (!didDrag && Math.hypot(dxPx, dyPx) < 4) return;
            didDrag = true;
            stage.classList.add('is-dragging');
            activePreset = '';
            const rect = svg.getBoundingClientRect();
            const dx = (dxPx / rect.width) * drag.startVb.w;
            const dy = (dyPx / rect.height) * drag.startVb.h;
            applyViewBox({
                x: drag.startVb.x - dx,
                y: drag.startVb.y - dy,
                w: drag.startVb.w,
                h: drag.startVb.h
            });
            hideTooltip();
        });
        window.addEventListener('pointerup', () => {
            if (!drag) return;
            drag = null;
            stage.classList.remove('is-dragging');
            if (didDrag) setTimeout(() => { didDrag = false; }, 50);
        });

        // Floating tooltip
        const tooltip = el('div', { class: 'atlas-tooltip', role: 'tooltip', 'aria-hidden': 'true' });
        stage.append(tooltip);

        const regionEls = new Map();
        const tagEls = new Map();

        function showTooltip(lang) {
            if (drag && didDrag) return;
            const x = lang.tx !== undefined ? lang.tx : 500;
            const y = lang.ty !== undefined ? lang.ty : 250;
            const px = ((x - vb.x) / vb.w) * 100;
            const py = ((y - vb.y) / vb.h) * 100;
            if (px < 0 || px > 100 || py < 0 || py > 100) {
                hideTooltip();
                return;
            }
            tooltip.style.left = `${Math.max(10, Math.min(90, px))}%`;
            tooltip.style.top = `${Math.max(16, Math.min(94, py))}%`;
            tooltip.innerHTML = `<strong>${lang.en} · ${lang.zh}</strong><span>${lang.branch}${lang.note ? ' · ' + lang.note : ''}</span>`;
            tooltip.classList.add('visible');
        }

        syncZoomUI();

        function hideTooltip() {
            tooltip.classList.remove('visible');
        }

        function renderSpotlight(lang) {
            const fam = familyMap.get(lang.family);
            const biliUrl = `https://www.bilibili.com/video/${lang.bvid}/`;
            spotlight.innerHTML = '';

            const meta = el('div', { class: 'spotlight-meta' });
            const titleRow = el('div', { class: 'spotlight-title' });
            const dot = el('span', { class: 'family-dot' });
            dot.style.background = fam.color;
            titleRow.append(
                dot,
                document.createTextNode(`${lang.en} ${lang.zh}`),
                el('span', { class: 'spotlight-branch' }, `${fam.label} · ${lang.branch}`)
            );
            meta.append(titleRow, el('div', { class: 'spotlight-ep' }, lang.title + (lang.note ? ` (${lang.note})` : '')));

            const actions = el('div', { class: 'spotlight-actions' });
            const playBtn = el('button', { type: 'button', class: 'spotlight-btn spotlight-btn-play' });
            playBtn.innerHTML = '<svg class="icon icon-fill" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg> Play here';
            playBtn.addEventListener('click', () => playInPlayer('langPlayerWrap', lang.bvid, lang.title));
            actions.append(playBtn);

            const biliLink = el('a', {
                href: biliUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                class: 'spotlight-btn spotlight-btn-link'
            });
            biliLink.innerHTML = 'Watch on Bilibili <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
            actions.append(biliLink);

            if (lang.bvidPart2) {
                const part2 = el('a', {
                    href: `https://www.bilibili.com/video/${lang.bvidPart2}/`,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    class: 'spotlight-btn spotlight-btn-link'
                }, 'Part 2 ↗');
                actions.append(part2);
            }

            spotlight.append(meta, actions);
        }

        function syncSelection() {
            languages.forEach(lang => {
                const dim = activeFamily !== 'all' && lang.family !== activeFamily;
                const active = lang.id === selectedId;
                const reg = regionEls.get(lang.id);
                const tag = tagEls.get(lang.id);
                if (reg) {
                    reg.classList.toggle('is-dimmed', dim);
                    reg.classList.toggle('is-active', active);
                    if (active && reg.parentNode) reg.parentNode.appendChild(reg);
                }
                if (tag) {
                    tag.classList.toggle('is-dimmed', dim);
                    tag.classList.toggle('is-active', active);
                }
            });
            const sel = languages.find(l => l.id === selectedId);
            if (sel) renderSpotlight(sel);
        }

        // Build filled language territory blocks
        languages.forEach(lang => {
            const fam = familyMap.get(lang.family);
            if (!lang.regionPath) return;
            const classes = ['lang-region'];
            if (lang.isOverlay) classes.push('is-overlay');
            if (lang.id === 'la') classes.push('is-latin');
            const g = svgEl('g', {
                class: classes.join(' '),
                tabindex: '0',
                role: 'button',
                'aria-label': `${lang.en} (${lang.zh}) — ${lang.branch}. Click to inspect episode.`
            });
            const path = svgEl('path', {
                class: 'region-shape',
                d: lang.regionPath,
                fill: fam.color
            });
            g.append(path);

            g.addEventListener('mouseenter', () => {
                g.classList.add('is-hovered');
                showTooltip(lang);
            });
            g.addEventListener('mouseleave', () => {
                g.classList.remove('is-hovered');
                hideTooltip();
            });
            g.addEventListener('focus', () => showTooltip(lang));
            g.addEventListener('blur', hideTooltip);
            g.addEventListener('click', () => {
                if (didDrag) return;
                selectedId = lang.id;
                syncSelection();
            });
            g.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectedId = lang.id;
                    syncSelection();
                }
            });

            (lang.isOverlay ? overlaysGroup : regionsGroup).append(g);
            regionEls.set(lang.id, g);
        });

        // Build family filter chips
        const allBtn = el('button', { type: 'button', class: 'family-chip', 'aria-pressed': 'true' }, `All (${languages.length})`);
        allBtn.addEventListener('click', () => {
            activeFamily = 'all';
            legend.querySelectorAll('.family-chip').forEach(b => b.setAttribute('aria-pressed', 'false'));
            allBtn.setAttribute('aria-pressed', 'true');
            syncSelection();
        });
        legend.append(allBtn);

        families.forEach(fam => {
            const count = languages.filter(l => l.family === fam.id).length;
            const btn = el('button', { type: 'button', class: 'family-chip', 'aria-pressed': 'false' });
            const dot = el('span', { class: 'family-dot' });
            dot.style.background = fam.color;
            btn.append(dot, document.createTextNode(`${fam.label} (${count})`));
            btn.addEventListener('click', () => {
                activeFamily = activeFamily === fam.id ? 'all' : fam.id;
                legend.querySelectorAll('.family-chip').forEach(b => b.setAttribute('aria-pressed', 'false'));
                if (activeFamily === 'all') {
                    allBtn.setAttribute('aria-pressed', 'true');
                } else {
                    btn.setAttribute('aria-pressed', 'true');
                    const first = languages.find(l => l.family === activeFamily);
                    if (first) selectedId = first.id;
                }
                syncSelection();
            });
            legend.append(btn);
        });

        // Build clickable language directory links (direct to Bilibili + map highlight on hover)
        languages.forEach(lang => {
            const fam = familyMap.get(lang.family);
            const link = el('a', {
                href: `https://www.bilibili.com/video/${lang.bvid}/`,
                target: '_blank',
                rel: 'noopener noreferrer',
                class: 'language-tag',
                title: `Watch ${lang.title} on Bilibili`
            });
            const dot = el('span', { class: 'family-dot' });
            dot.style.background = fam.color;
            link.append(
                dot,
                document.createTextNode(lang.en + ' '),
                el('span', { class: 'lang-zh' }, lang.zh)
            );
            link.insertAdjacentHTML('beforeend', '<svg class="icon lang-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>');

            link.addEventListener('mouseenter', () => {
                selectedId = lang.id;
                syncSelection();
                showTooltip(lang);
            });
            link.addEventListener('mouseleave', hideTooltip);
            link.addEventListener('focus', () => {
                selectedId = lang.id;
                syncSelection();
                showTooltip(lang);
            });
            link.addEventListener('blur', hideTooltip);

            tagsWrap.append(link);
            tagEls.set(lang.id, link);
        });

        syncSelection();
    }

    /* ----------------------------------------------------
       2. TEYVAT ALBUM × TRACKLIST × VIDEO SHOWCASE
       ---------------------------------------------------- */
    function initTeyvatAlbum(album) {
        const host = document.getElementById('teyvatAlbumSection');
        if (!host || !album) return;

        const covered = album.tracks.filter(t => t.episode);
        let filterMode = 'all';
        let activeBvid = covered[0]?.episode?.bvid || null;

        const banner = el('div', { class: 'album-banner' });
        const left = el('div');
        left.append(
            el('p', { class: 'album-meta-eyebrow' }, album.artist),
            el('h3', { class: 'album-title' }, `${album.albumZh} ${album.albumEn}`),
            el('p', { class: 'album-sub' }, `${album.discZh} · ${album.discEn}`)
        );

        const right = el('div', { class: 'album-progress-wrap' });
        const progressText = el('div', { class: 'album-progress-text' });
        progressText.innerHTML = `<strong>${covered.length} / ${album.tracks.length}</strong> tracks decoded in this disc`;
        const bar = el('div', { class: 'album-progress-bar' });
        const fill = el('div', { class: 'album-progress-fill' });
        fill.style.width = `${Math.round((covered.length / album.tracks.length) * 100)}%`;
        bar.append(fill);

        const tabs = el('div', { class: 'album-filter-tabs', role: 'group', 'aria-label': 'Filter album tracks' });
        const btnAll = el('button', { type: 'button', class: 'album-filter-btn', 'aria-pressed': 'true' }, `All ${album.tracks.length} Tracks`);
        const btnVid = el('button', { type: 'button', class: 'album-filter-btn', 'aria-pressed': 'false' }, `With Video (${covered.length})`);
        tabs.append(btnAll, btnVid);
        right.append(progressText, bar, tabs);
        banner.append(left, right);

        const list = el('ol', { class: 'tracklist' });
        host.append(banner, list);

        function renderTracks() {
            list.innerHTML = '';
            const visible = filterMode === 'video' ? covered : album.tracks;

            visible.forEach(track => {
                const hasEp = Boolean(track.episode);
                const li = el('li', {
                    class: 'track-row' + (hasEp ? ' has-video' : '') + (hasEp && track.episode.bvid === activeBvid ? ' is-playing' : '')
                });

                li.append(el('span', { class: 'track-num' }, String(track.no).padStart(2, '0')));

                const main = el('div', { class: 'track-main' });
                const names = el('div', { class: 'track-names' });
                names.append(el('span', { class: 'track-zh' }, track.zh), el('span', { class: 'track-en' }, track.en));
                main.append(names);

                if (hasEp) {
                    const note = el('p', { class: 'track-ep-note' });
                    note.append(
                        el('span', { class: 'track-ep-badge' }, `EP ${track.episode.ep}`),
                        document.createTextNode(track.episode.title)
                    );
                    main.append(note);
                }
                li.append(main);

                const actions = el('div', { class: 'track-actions' });
                if (hasEp) {
                    const playBtn = el('button', { type: 'button', class: 'spotlight-btn spotlight-btn-play' });
                    playBtn.innerHTML = '<svg class="icon icon-fill" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg> Play';
                    playBtn.addEventListener('click', () => {
                        activeBvid = track.episode.bvid;
                        renderTracks();
                        playInPlayer('teyvatPlayerWrap', track.episode.bvid, `Teyvat in Track Titles EP ${track.episode.ep}: ${track.zh}`);
                    });

                    const biliLink = el('a', {
                        href: `https://www.bilibili.com/video/${track.episode.bvid}/`,
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        class: 'spotlight-btn spotlight-btn-link',
                        'aria-label': `Watch EP ${track.episode.ep} (${track.zh}) on Bilibili`
                    });
                    biliLink.innerHTML = 'Bilibili <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
                    actions.append(playBtn, biliLink);
                } else {
                    actions.append(el('span', { class: 'track-status-muted' }, 'OST track'));
                }
                li.append(actions);
                list.append(li);
            });
        }

        btnAll.addEventListener('click', () => {
            filterMode = 'all';
            btnAll.setAttribute('aria-pressed', 'true');
            btnVid.setAttribute('aria-pressed', 'false');
            renderTracks();
        });
        btnVid.addEventListener('click', () => {
            filterMode = 'video';
            btnVid.setAttribute('aria-pressed', 'true');
            btnAll.setAttribute('aria-pressed', 'false');
            renderTracks();
        });

        renderTracks();
    }

    fetch('assets/interests-data.json?v=20261211d')
        .then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        })
        .then(data => {
            initLanguageAtlas(data);
            initTeyvatAlbum(data.teyvatAlbum);
        })
        .catch(err => console.error('Failed to initialize interests interactive modules:', err));
})();
