/* v6.js - 沉浸氛围 / 仪式感 / 交互增强（零依赖） */
(function () {
    'use strict';

    var root = document.documentElement;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isMobile = /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent);

    function $(s, r) { return (r || document).querySelector(s); }
    function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function rand(a, b) { return a + Math.random() * (b - a); }
    function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
        });
    }
    function toast(msg, ms) {
        if (typeof iziToast !== 'undefined' && iziToast.show) {
            iziToast.show({ timeout: ms || 2200, icon: false, message: msg });
            return;
        }
        if (typeof window.eggToast === 'function') window.eggToast(msg);
    }

    /* ---------------- 偏好设置 ---------------- */
    var PREF_KEY = 'site-prefs';
    var prefs = { sound: false, mascot: true, trail: true, tw: true };
    try {
        var savedPrefs = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
        if (savedPrefs && typeof savedPrefs === 'object') {
            ['sound', 'mascot', 'trail', 'tw'].forEach(function (k) {
                if (typeof savedPrefs[k] === 'boolean') prefs[k] = savedPrefs[k];
            });
        }
    } catch (e) {}
    function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} }

    /* ---------------- 音效（WebAudio 合成，默认静音） ---------------- */
    var actx = null;
    function sound(type) {
        if (!prefs.sound) return;
        try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!actx) actx = new AC();
            if (actx.state === 'suspended') actx.resume();
            var t = actx.currentTime;
            var notes = type === 'ok' ? [[880, 0], [1320, 0.08]]
                : type === 'sparkle' ? [[988, 0], [1319, 0.06], [1568, 0.12]]
                    : [[660, 0]];
            notes.forEach(function (n) {
                var o = actx.createOscillator(), g = actx.createGain();
                o.type = 'sine';
                o.frequency.value = n[0];
                g.gain.setValueAtTime(0.0001, t + n[1]);
                g.gain.exponentialRampToValueAtTime(0.045, t + n[1] + 0.012);
                g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.16);
                o.connect(g);
                g.connect(actx.destination);
                o.start(t + n[1]);
                o.stop(t + n[1] + 0.18);
            });
        } catch (e) {}
    }
    document.addEventListener('pointerdown', function (e) {
        if (!prefs.sound || !e.target || !e.target.closest) return;
        if (e.target.closest('a, button, .link-card, .quote-tool, .quote-tab, .theme-chip, #play, #last, #next, .chip, .pref-toggle, .m-figure-wrap')) sound('tap');
    }, { passive: true });

    /* ---------------- 时辰 / 季节 氛围 ---------------- */
    function periodOf(h) {
        if (h < 1) return ['midnight', '午夜'];
        if (h < 5) return ['predawn', '破晓前'];
        if (h < 7) return ['dawn', '破晓'];
        if (h < 11) return ['morning', '清晨'];
        if (h < 14) return ['noon', '正午'];
        if (h < 17) return ['afternoon', '午后'];
        if (h < 19) return ['dusk', '黄昏'];
        if (h < 23) return ['night', '入夜'];
        return ['midnight', '午夜'];
    }
    var TINTS = {
        midnight: 'linear-gradient(180deg, rgba(40,50,120,.34), rgba(90,60,180,.2))',
        predawn: 'linear-gradient(180deg, rgba(70,80,160,.3), rgba(140,120,220,.16))',
        dawn: 'linear-gradient(180deg, rgba(255,170,130,.28), rgba(120,150,255,.18) 55%, transparent)',
        morning: 'linear-gradient(180deg, rgba(255,214,150,.22), rgba(150,215,255,.14))',
        noon: 'linear-gradient(180deg, rgba(255,240,200,.16), rgba(140,200,255,.12))',
        afternoon: 'linear-gradient(180deg, rgba(255,190,120,.22), rgba(160,180,255,.12))',
        dusk: 'linear-gradient(180deg, rgba(255,130,100,.3), rgba(150,110,255,.24))',
        night: 'linear-gradient(180deg, rgba(90,120,255,.24), rgba(180,110,255,.14))'
    };
    function applyAtmosphere() {
        var now = new Date();
        var p = periodOf(now.getHours());
        root.setAttribute('data-period', p[0]);
        root.style.setProperty('--atmo-tint', TINTS[p[0]] || 'transparent');
        var m = now.getMonth() + 1;
        root.setAttribute('data-season', (m >= 3 && m <= 5) ? 'spring' : (m >= 6 && m <= 8) ? 'summer' : (m >= 9 && m <= 11) ? 'autumn' : 'winter');
        var sc = document.getElementById('shichen-text');
        if (sc) sc.textContent = p[1];
        weatherFx.refresh();
    }

    /* ---------------- 加载页：进度条 + 诗句 ---------------- */
    var VERSES = [
        '山有木兮木有枝，心悦君兮君不知',
        '星垂平野阔，月涌大江流',
        '落霞与孤鹜齐飞，秋水共长天一色',
        '愿我如星君如月，夜夜流光相皎洁',
        '人间烟火气，最抚凡人心'
    ];
    (function loadingFx() {
        var box = document.getElementById('loading-box');
        var fill = document.getElementById('loading-bar-fill');
        var pct = document.getElementById('loading-percent');
        var verse = document.getElementById('loading-verse');
        if (!box || !fill || !pct) return;
        if (verse) verse.textContent = VERSES[Math.floor(Math.random() * VERSES.length)];
        var p = 0, done = false;
        function paint() {
            fill.style.width = p + '%';
            pct.textContent = Math.round(p) + '%';
        }
        paint();
        var timer = setInterval(function () {
            if (done) return;
            p += Math.max(0.4, (92 - p) * 0.08);
            if (p > 92) p = 92;
            paint();
        }, 90);
        function finish() {
            if (done) return;
            done = true;
            clearInterval(timer);
            p = 100;
            paint();
        }
        if (window.MutationObserver) {
            var mo = new MutationObserver(function () {
                if (box.classList.contains('loaded')) { finish(); mo.disconnect(); }
            });
            mo.observe(box, { attributes: true, attributeFilter: ['class'] });
        }
        if (box.classList.contains('loaded')) finish();
        window.setTimeout(finish, 4000);
    })();

    /* ---------------- 天气粒子画布（雨 / 雪 / 星） ---------------- */
    var weatherFx = (function () {
        var cv = document.getElementById('fx-weather');
        var ctx = cv ? cv.getContext('2d') : null;
        var mode = '';
        var parts = [];
        var raf = 0, last = 0, running = false;
        var W = 0, H = 0;

        function seed() {
            parts = [];
            var i, n;
            if (mode === 'rain' || mode === 'storm') {
                n = isMobile ? 44 : 92;
                for (i = 0; i < n; i++) parts.push({ x: rand(0, W), y: rand(0, H), l: rand(9, 22), v: rand(9, 17), w: rand(0.6, 1.3), o: rand(0.16, 0.5) });
            } else if (mode === 'snow') {
                n = isMobile ? 28 : 60;
                for (i = 0; i < n; i++) parts.push({ x: rand(0, W), y: rand(0, H), r: rand(1, 2.6), v: rand(0.5, 1.5), p: rand(0, 6.28), s: rand(0.01, 0.03), o: rand(0.45, 0.95) });
            } else if (mode === 'stars') {
                n = isMobile ? 32 : 76;
                for (i = 0; i < n; i++) parts.push({ x: rand(0, W), y: rand(0, H * 0.82), r: rand(0.6, 1.7), p: rand(0, 6.28), s: rand(0.01, 0.04) });
            }
        }
        function resize() {
            if (!cv || !ctx) return;
            W = window.innerWidth;
            H = window.innerHeight;
            var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            cv.width = Math.floor(W * dpr);
            cv.height = Math.floor(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            seed();
        }
        function draw(ts) {
            if (!running) return;
            if (!document.hidden && ts - last > 32) {
                var dt = last ? Math.min(64, ts - last) : 33;
                last = ts;
                ctx.clearRect(0, 0, W, H);
                var i;
                if (mode === 'rain' || mode === 'storm') {
                    ctx.strokeStyle = 'rgba(180,210,255,.55)';
                    ctx.lineCap = 'round';
                    for (i = 0; i < parts.length; i++) {
                        var d = parts[i];
                        d.y += d.v * dt / 16;
                        d.x += d.v * 0.28 * dt / 16;
                        if (d.y > H + 24) { d.y = -24; d.x = rand(-40, W); }
                        if (d.x > W + 30) d.x = -30;
                        ctx.globalAlpha = d.o;
                        ctx.lineWidth = d.w;
                        ctx.beginPath();
                        ctx.moveTo(d.x, d.y);
                        ctx.lineTo(d.x - d.l * 0.28, d.y - d.l);
                        ctx.stroke();
                    }
                } else if (mode === 'snow') {
                    ctx.fillStyle = '#ffffff';
                    for (i = 0; i < parts.length; i++) {
                        var f = parts[i];
                        f.p += f.s * dt / 16;
                        f.y += f.v * dt / 16;
                        f.x += Math.sin(f.p) * 0.5;
                        if (f.y > H + 6) { f.y = -6; f.x = rand(0, W); }
                        if (f.x > W + 6) f.x = -6; else if (f.x < -6) f.x = W + 6;
                        ctx.globalAlpha = f.o * (0.6 + 0.4 * Math.sin(f.p * 2));
                        ctx.beginPath();
                        ctx.arc(f.x, f.y, f.r, 0, 6.283);
                        ctx.fill();
                    }
                } else if (mode === 'stars') {
                    for (i = 0; i < parts.length; i++) {
                        var st = parts[i];
                        st.p += st.s * dt / 16;
                        ctx.globalAlpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(st.p));
                        ctx.fillStyle = st.r > 1.2 ? '#fff6dc' : '#d7e6ff';
                        ctx.beginPath();
                        ctx.arc(st.x, st.y, st.r, 0, 6.283);
                        ctx.fill();
                    }
                }
                ctx.globalAlpha = 1;
            }
            raf = requestAnimationFrame(draw);
        }
        function start() {
            if (running || !ctx || reduceMotion || !mode) return;
            running = true;
            raf = requestAnimationFrame(draw);
        }
        function stop() {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            if (ctx) ctx.clearRect(0, 0, W, H);
        }
        function setMode(next) {
            next = next || '';
            if (next === mode) return;
            mode = next;
            if (!ctx) return;
            if (!mode) { stop(); parts = []; return; }
            seed();
            last = 0;
            start();
        }
        function refresh() {
            var w = root.getAttribute('data-weather') || '';
            var p = root.getAttribute('data-period') || '';
            var next = '';
            if (w === 'rain' || w === 'storm' || w === 'snow') next = w;
            else if (w === 'clear' && (p === 'night' || p === 'midnight' || p === 'predawn' || p === 'dusk')) next = 'stars';
            setMode(next);
        }
        if (cv && ctx) {
            resize();
            on(window, 'resize', resize);
            on(document, 'visibilitychange', function () { if (document.hidden) stop(); else start(); });
        }
        return { refresh: refresh, setMode: setMode };
    })();

    function weatherKind(code) {
        code = Number(code);
        if (code === 0) return 'clear';
        if (code <= 3) return 'cloud';
        if (code <= 48) return 'fog';
        if (code <= 67) return 'rain';
        if (code <= 77) return 'snow';
        if (code <= 82) return 'rain';
        if (code <= 86) return 'snow';
        return 'storm';
    }

    /* ---------------- 格言：打字机 / 收藏 / 翻转 ---------------- */
    var quote = { text: '', from: '', mode: 'hitokoto' };
    var FAV_KEY = 'site-fav-quotes';
    var favs = [];
    try {
        favs = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
        if (!Array.isArray(favs)) favs = [];
    } catch (e) { favs = []; }
    function saveFavs() {
        try { localStorage.setItem(FAV_KEY, JSON.stringify(favs.slice(0, 40))); } catch (e) {}
    }
    function quoteModeLabel(m) { return m === 'poetry' ? '诗词' : (m === 'daily' ? '格言' : '一言'); }
    function quoteNote(m) {
        if (m === 'poetry') return '来自「今日诗词」接口，每天随机送你一句古诗词，附作者与原题。';
        if (m === 'daily') return '来自站内本地的每日格言，每天零点自动换一句。';
        return '来自「一言」开放接口，由网友投稿的短句，点击卡片可以再抽一句。';
    }

    var typeTimer = null;
    function typeOut(text) {
        var el = document.getElementById('hitokoto_text');
        if (!el) return;
        clearInterval(typeTimer);
        typeTimer = null;
        if (!prefs.tw || reduceMotion) {
            el.textContent = text;
            el.classList.remove('typing');
            return;
        }
        el.classList.add('typing');
        el.textContent = '';
        var i = 0;
        var step = Math.max(16, Math.min(36, 560 / Math.max(8, text.length)));
        typeTimer = setInterval(function () {
            i++;
            el.textContent = text.slice(0, i);
            if (i >= text.length) {
                clearInterval(typeTimer);
                typeTimer = null;
                el.classList.remove('typing');
            }
        }, step);
    }
    function paintBack() {
        var f = document.getElementById('qb-from');
        if (f) f.textContent = quote.from || '無名';
        var m = document.getElementById('qb-mode');
        if (m) m.textContent = quoteModeLabel(quote.mode);
        var t = document.getElementById('qb-tag');
        if (t) t.textContent = quoteModeLabel(quote.mode) + ' · 收录于本站';
        var n = document.getElementById('qb-note');
        if (n) n.textContent = quoteNote(quote.mode);
        var btn = document.querySelector('.quote-tool[data-tool="fav"]');
        if (btn) {
            var has = favs.some(function (x) { return x.text === quote.text; });
            btn.classList.toggle('on', has);
            btn.setAttribute('aria-pressed', has ? 'true' : 'false');
            var ic = btn.querySelector('i');
            if (ic) ic.className = has ? 'fa-solid fa-star' : 'fa-regular fa-star';
        }
    }
    function closeFlip() {
        var card = document.getElementById('hitokoto');
        if (!card) return;
        card.classList.remove('flipped');
        var fb = document.querySelector('.quote-tool[data-tool="flip"]');
        if (fb) { fb.classList.remove('on'); fb.setAttribute('aria-pressed', 'false'); }
        var back = $('.quote-back');
        if (back) back.setAttribute('aria-hidden', 'true');
    }
    function renderQuote(text, from) {
        var wrap = $('.hitokoto-all');
        if (wrap) {
            wrap.classList.remove('quote-swap');
            void wrap.offsetWidth;
            wrap.classList.add('quote-swap');
        }
        var tab = $('.quote-tab.active');
        quote.text = text || '';
        quote.from = from || '無名';
        if (tab && tab.getAttribute('data-quote')) quote.mode = tab.getAttribute('data-quote');
        var el = document.getElementById('from_text');
        if (el) el.textContent = quote.from;
        closeFlip();
        typeOut(quote.text);
        paintBack();
    }
    if (typeof window.renderQuote === 'function') window.renderQuote = renderQuote;

    function renderFavs() {
        var box = document.getElementById('fav-quotes');
        if (!box) return;
        if (!favs.length) {
            box.innerHTML = '<div class="fav-empty">还没有收藏的句子。<br>点格言卡右上角的星标，把喜欢的句子留在这里。</div>';
            return;
        }
        box.innerHTML = favs.map(function (q, i) {
            return '<div class="fav-quote" data-idx="' + i + '">' +
                '<i class="fa-solid fa-star fq-star"></i>' +
                '<div class="fq-body"><div class="fq-text">' + esc(q.text) + '</div>' +
                '<div class="fq-from">— ' + esc(q.from || '無名') + ' · ' + quoteModeLabel(q.mode) + '</div></div>' +
                '<button type="button" class="fq-del" data-del="' + i + '" aria-label="删除这条收藏"><i class="fa-solid fa-xmark"></i></button>' +
                '</div>';
        }).join('');
    }
    function toggleFav() {
        if (!quote.text) return;
        var idx = -1;
        for (var i = 0; i < favs.length; i++) if (favs[i].text === quote.text) { idx = i; break; }
        if (idx >= 0) {
            favs.splice(idx, 1);
            toast('已经从收藏里拿出来了');
        } else {
            favs.unshift({ text: quote.text, from: quote.from, mode: quote.mode });
            toast('已收藏，去「更多」抽屉里可以翻到');
        }
        saveFavs();
        renderFavs();
        paintBack();
        sound('ok');
    }
    function bindQuoteTools() {
        var card = document.getElementById('hitokoto');
        if (!card) return;
        var twBtn = card.querySelector('.quote-tool[data-tool="tw"]');
        if (twBtn) {
            twBtn.classList.toggle('on', !!prefs.tw);
            twBtn.setAttribute('aria-pressed', prefs.tw ? 'true' : 'false');
        }
        on(card, 'click', function (e) {
            var btn = e.target.closest && e.target.closest('.quote-tool');
            if (btn) {
                e.stopPropagation();
                var tool = btn.getAttribute('data-tool');
                var ic = btn.querySelector('i');
                if (tool === 'tw') {
                    prefs.tw = !prefs.tw;
                    savePrefs();
                    btn.classList.toggle('on', prefs.tw);
                    btn.setAttribute('aria-pressed', prefs.tw ? 'true' : 'false');
                    if (ic) { ic.classList.remove('tw'); void ic.offsetWidth; ic.classList.add('tw'); }
                    if (prefs.tw) typeOut(quote.text);
                    else {
                        clearInterval(typeTimer);
                        typeTimer = null;
                        var el = document.getElementById('hitokoto_text');
                        if (el) { el.textContent = quote.text; el.classList.remove('typing'); }
                    }
                    toast(prefs.tw ? '打字机效果已开启' : '打字机效果已关闭');
                    sound('tap');
                } else if (tool === 'fav') {
                    toggleFav();
                } else if (tool === 'flip') {
                    var open = !card.classList.contains('flipped');
                    card.classList.toggle('flipped', open);
                    btn.classList.toggle('on', open);
                    btn.setAttribute('aria-pressed', open ? 'true' : 'false');
                    var back = $('.quote-back');
                    if (back) back.setAttribute('aria-hidden', open ? 'false' : 'true');
                    paintBack();
                    sound('tap');
                }
                return;
            }
            if (e.target.closest && e.target.closest('.qb-close')) {
                e.stopPropagation();
                closeFlip();
            }
        });
        var favBox = document.getElementById('fav-quotes');
        on(favBox, 'click', function (e) {
            var del = e.target.closest('.fq-del');
            if (del) {
                favs.splice(parseInt(del.getAttribute('data-del'), 10) || 0, 1);
                saveFavs();
                renderFavs();
                paintBack();
                return;
            }
            var item = e.target.closest('.fav-quote');
            if (!item) return;
            var q = favs[parseInt(item.getAttribute('data-idx'), 10) || 0];
            if (!q) return;
            var music = document.getElementById('music');
            var hito = document.getElementById('hitokoto');
            if (music) music.style.display = 'none';
            if (hito) hito.style.display = 'flex';
            quote.mode = q.mode || 'hitokoto';
            $all('.quote-tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-quote') === quote.mode); });
            renderQuote(q.text, q.from);
            if (document.getElementById('container').classList.contains('mores')) {
                var sw = document.getElementById('switchmore');
                if (sw) sw.click();
            }
            toast('从收藏里翻出来了：' + (q.from || '無名'), 1600);
        });
    }

    /* ---------------- 更多抽屉：搜索 ---------------- */
    function bindMoreSearch() {
        var more = document.getElementById('more');
        var input = document.getElementById('more-q');
        var wrap = document.getElementById('more-search');
        var clearBtn = document.getElementById('more-q-clear');
        var empty = document.getElementById('more-empty');
        if (!more || !input || !wrap) return;
        function entries() {
            return $all('#more > .row, #more > .gh-more-link, #more .fav-quote, #more .api-item, #more .date .item', more);
        }
        function apply() {
            var kw = input.value.trim().toLowerCase();
            wrap.classList.toggle('has-value', !!kw);
            var els = entries();
            els.forEach(function (el) {
                var hit = !kw || (el.getAttribute('data-text') || el.textContent || '').toLowerCase().indexOf(kw) >= 0;
                el.classList.toggle('filter-hide', !hit);
            });
            var visible = els.filter(function (el) { return !el.classList.contains('filter-hide'); }).length;
            var kids = Array.prototype.slice.call(more.children);
            kids.forEach(function (child, i) {
                if (!child.classList.contains('line')) return;
                if (!kw) { child.classList.remove('filter-hide'); return; }
                var has = false;
                for (var j = i + 1; j < kids.length; j++) {
                    var n = kids[j];
                    if (n.classList.contains('line')) break;
                    if (n.classList.contains('filter-hide')) continue;
                    if (n.classList.contains('row') || n.classList.contains('gh-more-link')) { has = true; break; }
                    if (n.classList.contains('fav-quotes') && n.querySelector('.fav-quote:not(.filter-hide)')) { has = true; break; }
                    if (n.classList.contains('api-check') && n.querySelector('.api-item:not(.filter-hide)')) { has = true; break; }
                    if (n.classList.contains('date') && n.querySelector('.item:not(.filter-hide)')) { has = true; break; }
                }
                child.classList.toggle('filter-hide', !has);
            });
            if (empty) empty.classList.toggle('show', !!kw && visible === 0);
        }
        on(input, 'input', apply);
        on(clearBtn, 'click', function () { input.value = ''; apply(); input.focus(); });
        on(more, 'submit', function (e) { e.preventDefault(); });
    }

    /* ---------------- 主题实时预览 ---------------- */
    function bindThemePreview() {
        function restore() {
            var cur = '';
            try { cur = localStorage.getItem('site-theme') || ''; } catch (e) {}
            if (cur) root.setAttribute('data-theme', cur); else root.removeAttribute('data-theme');
        }
        $all('.theme-chip').forEach(function (chip) {
            var id = chip.getAttribute('data-theme-opt') || '';
            chip.addEventListener('mouseenter', function () {
                if (id) root.setAttribute('data-theme', id); else root.removeAttribute('data-theme');
            });
            chip.addEventListener('mouseleave', restore);
            chip.addEventListener('focus', function () {
                if (id) root.setAttribute('data-theme', id); else root.removeAttribute('data-theme');
            });
            chip.addEventListener('blur', restore);
        });
    }

    /* ---------------- 偏好开关 ---------------- */
    function bindToggle(id, key, after) {
        var el = document.getElementById(id);
        if (!el) return;
        el.setAttribute('aria-checked', prefs[key] ? 'true' : 'false');
        el.addEventListener('click', function () {
            prefs[key] = !prefs[key];
            el.setAttribute('aria-checked', prefs[key] ? 'true' : 'false');
            savePrefs();
            if (after) after(prefs[key]);
            sound('tap');
        });
    }

    /* ---------------- 光标磁吸圆环 + 拖尾光点 ---------------- */
    var setTrailVisible = function () {};
    (function cursorFx() {
        var HOVER_SEL = 'a, button, .link-card, .quote-tool, .quote-tab, .theme-chip, .pref-toggle, .mlp-item, .mb-main, .mb-play, .filter, .pdetail, .m-figure-wrap, [role="button"]';
        if (!isMobile) {
            document.addEventListener('mouseover', function (e) {
                if (e.target && e.target.closest && e.target.closest(HOVER_SEL)) document.body.classList.add('fx-hover');
            });
            document.addEventListener('mouseout', function (e) {
                var to = e.relatedTarget;
                if (!to || !(to.closest && to.closest(HOVER_SEL))) document.body.classList.remove('fx-hover');
            });
        }
        var canTrail = !isMobile && !reduceMotion;
        var dots = [], N = 8, tx = -100, ty = -100, running = false, raf = 0;
        if (canTrail) {
            for (var i = 0; i < N; i++) {
                var d = document.createElement('div');
                d.className = 'cursor-dot';
                d.setAttribute('aria-hidden', 'true');
                document.body.appendChild(d);
                dots.push({ el: d, x: -100, y: -100 });
            }
            document.addEventListener('pointermove', function (e) {
                tx = e.clientX;
                ty = e.clientY;
                if (running && !raf) raf = requestAnimationFrame(loop);
            }, { passive: true });
        }
        function loop() {
            raf = 0;
            if (!running) return;
            var px = tx, py = ty;
            for (var i = 0; i < dots.length; i++) {
                var dot = dots[i];
                var k = 0.36 - i * 0.022;
                dot.x += (px - dot.x) * k;
                dot.y += (py - dot.y) * k;
                dot.el.style.transform = 'translate3d(' + (dot.x - 3).toFixed(1) + 'px,' + (dot.y - 3).toFixed(1) + 'px,0) scale(' + Math.max(0.4, 1 - i * 0.08).toFixed(2) + ')';
                px = dot.x;
                py = dot.y;
            }
            raf = requestAnimationFrame(loop);
        }
        setTrailVisible = function (onNow) {
            var ok = !!onNow && canTrail;
            document.body.classList.toggle('fx-trail', ok);
            if (ok && !running) {
                running = true;
                if (!raf) raf = requestAnimationFrame(loop);
            } else if (!ok) {
                running = false;
                if (raf) { cancelAnimationFrame(raf); raf = 0; }
            }
        };
    })();

    /* ---------------- 看板娘「小萤」 ---------------- */
    var MASCOT_SVG = [
        '<svg viewBox="0 0 160 190" role="img" aria-label="看板娘小萤">',
        '<defs>',
        '<radialGradient id="mGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffe6a8" stop-opacity=".95"/><stop offset="100%" stop-color="#ffd479" stop-opacity="0"/></radialGradient>',
        '<linearGradient id="mHair" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2f3a6b"/><stop offset="100%" stop-color="#121934"/></linearGradient>',
        '<linearGradient id="mDress" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe6b0"/><stop offset="100%" stop-color="#ffb86c"/></linearGradient>',
        '</defs>',
        '<ellipse class="m-shadow" cx="80" cy="174" rx="33" ry="6" fill="rgba(0,0,0,.36)"/>',
        '<path d="M38 88 a42 44 0 0 1 84 0 v32 q-14 8 -22 2 v-16 a20 20 0 0 0 -40 0 v16 q-8 6 -22 -2z" fill="url(#mHair)"/>',
        '<path d="M54 122 q26 -10 52 0 l9 42 q-35 10 -70 0z" fill="url(#mDress)"/>',
        '<path d="M70 122 l10 10 l10 -10" fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round"/>',
        '<circle cx="80" cy="80" r="24" fill="#ffe9d2"/>',
        '<path d="M56 78 q6 -26 24 -26 t24 26 q-10 -12 -24 -10 t-24 10z" fill="url(#mHair)"/>',
        '<g class="m-eyes">',
        '<g class="m-pupils">',
        '<ellipse cx="70" cy="84" rx="3.2" ry="4.4" fill="#1a2036"/>',
        '<ellipse cx="90" cy="84" rx="3.2" ry="4.4" fill="#1a2036"/>',
        '<circle cx="71.2" cy="82.4" r="1.1" fill="#ffffff"/>',
        '<circle cx="91.2" cy="82.4" r="1.1" fill="#ffffff"/>',
        '</g>',
        '</g>',
        '<ellipse cx="63" cy="92" rx="4" ry="2.2" fill="#ff9fc4" opacity=".55"/>',
        '<ellipse cx="97" cy="92" rx="4" ry="2.2" fill="#ff9fc4" opacity=".55"/>',
        '<path d="M76 94 q4 4 8 0" fill="none" stroke="#c97a7a" stroke-width="1.6" stroke-linecap="round"/>',
        '<g class="m-ant">',
        '<path d="M74 55 q-6 -13 1 -19" fill="none" stroke="#3a4675" stroke-width="2" stroke-linecap="round"/>',
        '<circle cx="76" cy="34" r="3.2" fill="#ffd479"/>',
        '<path d="M86 55 q6 -13 -1 -19" fill="none" stroke="#3a4675" stroke-width="2" stroke-linecap="round"/>',
        '<circle cx="84" cy="34" r="3.2" fill="#ffd479"/>',
        '</g>',
        '<g class="m-lantern">',
        '<path d="M112 118 q9 6 5 14" fill="none" stroke="#8a6a3a" stroke-width="1.4" stroke-linecap="round"/>',
        '<circle cx="116" cy="136" r="12" fill="url(#mGlow)"/>',
        '<circle cx="116" cy="136" r="4.6" fill="#ffe6a8"/>',
        '</g>',
        '<g class="m-notes" aria-hidden="true">',
        '<text x="108" y="56" font-size="15" fill="#ffd479">♪</text>',
        '<text x="124" y="42" font-size="11" fill="#ffe6a8">♫</text>',
        '</g>',
        '</svg>'
    ].join('');

    var mascotEl = document.getElementById('mascot');
    var bubbleEl = document.getElementById('mascot-bubble');
    var figureEl = document.getElementById('mascot-figure');
    var talkTimer = 0;
    var LINES = {
        hello: ['嗨，我是小萤～今天也陪你一起逛小站', '欢迎回来呀，看看今天有什么新发现', '灯亮啦，我又可以出来玩了'],
        idle: ['要不要去项目展厅看看？那里有好多作品', '点一下格言卡的星标，可以把喜欢的句子留下来', '试试连点头像五次，会有小惊喜', '夜深了就早点休息，小站会一直亮着', '外面在下雨的话，记得带伞呀', '去百宝箱逛逛吧，那里藏着 81 个小玩意'],
        click: ['嘿嘿，别挠我啦～', '今天也要发光呀', '我在呢，有什么事吗？', '被发现了，我是偷偷住在右下角的小萤', '要不要一起去看星星？'],
        theme: ['这个颜色我喜欢', '换新衣服啦～']
    };
    function mascotSay(text, ms) {
        if (!mascotEl || !bubbleEl) return;
        bubbleEl.textContent = text;
        mascotEl.classList.add('talking');
        clearTimeout(talkTimer);
        talkTimer = setTimeout(function () { mascotEl.classList.remove('talking'); }, ms || 4200);
    }
    function mascotSayRandom(list, ms) {
        if (!list || !list.length) return;
        mascotSay(list[(Math.random() * list.length) | 0], ms);
    }
    function setMascotVisible(onNow) {
        if (!mascotEl) return;
        mascotEl.classList.toggle('hidden', !onNow);
        if (onNow) {
            clearTimeout(talkTimer);
            talkTimer = setTimeout(function () { mascotSayRandom(LINES.hello, 4200); }, 1000);
        } else {
            clearTimeout(talkTimer);
            mascotEl.classList.remove('talking');
        }
    }
    function bindMascot() {
        if (!mascotEl || !figureEl) return;
        figureEl.innerHTML = MASCOT_SVG;

        /* 眼神跟随光标 */
        var pupils = figureEl.querySelector('.m-pupils');
        if (pupils && !isMobile && !reduceMotion) {
            var eyeRaf = 0, eyeTx = 0, eyeTy = 0, eyeX = 0, eyeY = 0;
            document.addEventListener('pointermove', function (e) {
                if (!prefs.mascot || eyeRaf) return;
                eyeRaf = requestAnimationFrame(function () {
                    eyeRaf = 0;
                    var r = figureEl.getBoundingClientRect();
                    if (!r.width || !r.height) return;
                    var cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.44;
                    var dx = e.clientX - cx, dy = e.clientY - cy;
                    var d = Math.sqrt(dx * dx + dy * dy) || 1;
                    var k = Math.min(1, d / 280);
                    eyeTx = (dx / d) * 1.9 * k;
                    eyeTy = (dy / d) * 1.5 * k;
                    if (Math.abs(eyeTx - eyeX) < 0.04 && Math.abs(eyeTy - eyeY) < 0.04) return;
                    eyeX = eyeTx; eyeY = eyeTy;
                    pupils.style.transform = 'translate(' + eyeTx.toFixed(2) + 'px,' + eyeTy.toFixed(2) + 'px)';
                });
            }, { passive: true });
        }

        /* 音乐响起时跟着哼歌 */
        var musicBox = document.getElementById('music');
        if (musicBox && window.MutationObserver) {
            var mo = new MutationObserver(function () {
                mascotEl.classList.toggle('singing', musicBox.classList.contains('playing'));
            });
            mo.observe(musicBox, { attributes: true, attributeFilter: ['class'] });
        }

        on(figureEl, 'click', function () {
            mascotEl.classList.add('happy');
            setTimeout(function () { mascotEl.classList.remove('happy'); }, 720);
            mascotSayRandom(LINES.click, 4200);
            sound('sparkle');
            if (typeof window.addRipple === 'function') {
                var r = figureEl.getBoundingClientRect();
                window.addRipple(r.left + r.width / 2, r.top + r.height * 0.35, 'rgba(255,214,130,.85)');
            }
        });
        on(figureEl, 'dblclick', function () {
            mascotEl.classList.add('spin');
            setTimeout(function () { mascotEl.classList.remove('spin'); }, 960);
            mascotSay('转一圈～今天也要发光呀', 3800);
        });
        on(figureEl, 'keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); figureEl.click(); }
        });
        on(document.getElementById('mascot-hide'), 'click', function () {
            prefs.mascot = false;
            savePrefs();
            var tg = document.getElementById('pref-mascot');
            if (tg) tg.setAttribute('aria-checked', 'false');
            setMascotVisible(false);
            toast('小萤先躲起来啦，设置里可以再叫她出来');
        });
        window.setInterval(function () {
            if (!prefs.mascot || document.hidden || !mascotEl) return;
            if (mascotEl.classList.contains('talking')) return;
            mascotSayRandom(LINES.idle, 4200);
        }, 26000);
        setMascotVisible(prefs.mascot);
    }

    /* ---------------- 天气事件 -> 页面氛围 ---------------- */
    function applyWeatherDetail(d) {
        d = d || {};
        var kind = weatherKind(d.code);
        root.setAttribute('data-weather', kind);
        var card = document.getElementById('upWeather');
        if (card) {
            card.setAttribute('data-wea', kind);
            card.setAttribute('data-day', d.isDay ? '1' : '0');
        }
        weatherFx.refresh();
        if (prefs.mascot && mascotEl && !mascotEl.classList.contains('talking')) {
            var map = {
                rain: '外面在下雨，记得带伞呀～',
                snow: '下雪啦！小萤想去看雪',
                storm: '雷雨来了，别站在窗边哦',
                clear: d.isDay ? '今天晴得很，适合出去走走' : '今晚星星很多，适合发呆',
                cloud: '云有点多，不过风很舒服',
                fog: '起雾了，走路小心一点'
            };
            if (map[kind] && Math.random() < 0.85) mascotSay(map[kind], 4600);
        }
    }
    document.addEventListener('site:weather', function (e) { applyWeatherDetail(e.detail); });

    /* ---------------- 快捷入口点击波纹 ---------------- */
    function bindLinkPop() {
        $all('#quick-links .link-card').forEach(function (card) {
            card.addEventListener('click', function () {
                card.classList.remove('pop');
                void card.offsetWidth;
                card.classList.add('pop');
                window.setTimeout(function () { card.classList.remove('pop'); }, 650);
                sound('tap');
            });
        });
    }

    /* ---------------- 首屏小站数据（数字滚动） ---------------- */
    function heroStats() {
        var box = document.getElementById('hero-stats');
        if (!box) return;
        var start = new Date(2022, 10, 1).getTime();
        var days = Math.max(1, Math.floor((Date.now() - start) / 86400000));
        var nodes = $all('b', box);
        if (!nodes.length) return;
        var targets = nodes.map(function (b, i) {
            if (i === 2) return days;
            return parseInt(b.getAttribute('data-hs') || b.textContent, 10) || 0;
        });
        targets.forEach(function (v, i) { nodes[i].setAttribute('data-hs', String(v)); });
        if (reduceMotion) {
            nodes.forEach(function (b, i) { b.textContent = String(targets[i]); });
            return;
        }
        nodes.forEach(function (b) { b.textContent = '0'; });
        var t0 = 0, dur = 1200;
        function step(ts) {
            if (!t0) t0 = ts;
            var p = Math.min(1, (ts - t0) / dur);
            var e = 1 - Math.pow(1 - p, 3);
            nodes.forEach(function (b, i) { b.textContent = String(Math.round(targets[i] * e)); });
            if (p < 1) requestAnimationFrame(step);
        }
        window.setTimeout(function () { requestAnimationFrame(step); }, 200);
    }

    /* ---------------- 快捷指令面板（Ctrl / ⌘ + K 或 /） ---------------- */
    function bindCmdk() {
        var box = document.getElementById('cmdk');
        var input = document.getElementById('cmdk-input');
        var list = document.getElementById('cmdk-list');
        var empty = document.getElementById('cmdk-empty');
        var openBtn = document.getElementById('cmdk-open');
        if (!box || !input || !list) return;

        var isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
        var combo = isMac ? '⌘ K' : 'Ctrl K';
        $all('.foot-cmdk kbd').forEach(function (k) { k.textContent = combo; });

        var items = [];
        var seen = {};
        function icoOf(a) {
            var i = a.querySelector('i');
            return i ? i.className : 'fa-solid fa-link';
        }
        function add(group, title, sub, ico, kw, run) {
            items.push({
                group: group, title: title, sub: sub || '', ico: ico,
                kw: (title + ' ' + (sub || '') + ' ' + (kw || '')).toLowerCase(),
                run: run
            });
        }
        function go(href) { return function () { location.href = href; }; }
        function openTab(href) {
            return function () {
                if (!/^https?:/i.test(href)) { location.href = href; return; }
                var a = document.createElement('a');
                a.href = href;
                a.target = '_blank';
                a.rel = 'noopener';
                document.body.appendChild(a);
                a.click();
                a.remove();
            };
        }
        function clickEl(sel) {
            return function () { var el = typeof sel === 'string' ? document.querySelector(sel) : sel; if (el) el.click(); };
        }

        /* 页面 */
        [
            ['小站首页', '回到小站首页', 'fa-solid fa-house', './', 'home index 首页 主页 回到'],
            ['GitHub 项目展厅', '6 个开源作品的展示页', 'fa-brands fa-github', './projects.html', 'github projects 项目 展厅 作品 开源'],
            ['时光相册', '灯箱看大图与胶片滤镜', 'fa-regular fa-images', './photos.html', 'photos 相册 照片 图片 灯箱'],
            ['百宝箱', '81 个前端小玩意', 'fa-solid fa-gift', './baibaoxiang/index.html', 'box 百宝箱 小玩意 工具 项目'],
            ['关于我', '个人名片、成长时间线与代表作', 'fa-solid fa-user-large', './about.html', 'about 关于 我 名片 时间线 简介'],
            ['实验室', '一些还没整理好的实验页面', 'fa-solid fa-flask', './mosi/index.html', 'lab 实验室 实验'],
            ['文件库', '按目录归档的文件索引', 'fa-solid fa-box-archive', './shiyan/dirc.html', 'file 文件库 文件 目录']
        ].forEach(function (p) {
            seen[p[3]] = 1;
            add('页面', p[0], p[1], p[2], p[4], go(p[3]));
        });
        /* 首屏磁贴里剩余的外部入口 */
        $all('#quick-links a').forEach(function (a) {
            var href = a.getAttribute('href') || '';
            if (!href || seen[href]) return;
            seen[href] = 1;
            var nameEl = a.querySelector('.link-name');
            var name = nameEl ? nameEl.textContent.trim() : '入口';
            var ext = /^https?:/i.test(href);
            add('入口', name, ext ? '外部网站 · 新窗口访问' : '站内页面', icoOf(a), 'link 入口 快捷 ' + name, ext ? openTab(a.href) : go(href));
        });
        /* 抽屉里的工具入口 */
        $all('#more .row a[href]').forEach(function (a) {
            var href = a.getAttribute('href') || '';
            if (!href || seen[href]) return;
            seen[href] = 1;
            var nameEl = a.querySelector('.link-name');
            var name = nameEl ? nameEl.textContent.trim() : '工具';
            var ext = /^https?:/i.test(href);
            add('工具', name, ext ? '更多抽屉里的外部工具' : '更多抽屉里的站内页面', icoOf(a), 'tool 工具 ' + name, ext ? openTab(a.href) : go(href));
        });
        /* 接口直达 */
        $all('#more .api-item').forEach(function (a) {
            var nameEl = a.querySelector('.api-name');
            var name = nameEl ? nameEl.textContent.trim() : '接口';
            add('接口', name, '接口自检里的直达链接', 'fa-solid fa-plug', 'api 接口 ' + name, openTab(a.href));
        });
        /* 动作 */
        add('动作', '换一句格言', '再抽一句一言 / 诗词 / 格言', 'fa-solid fa-feather-pointed', 'quote 格言 一言 诗词 换一句', function () {
            var h = document.getElementById('hitokoto');
            if (h) h.click();
        });
        add('动作', '打开 / 收起「更多」抽屉', '工具、接口自检与时间胶囊', 'fa-solid fa-layer-group', 'more drawer 抽屉 更多', clickEl('#switchmore'));
        add('动作', '打开设置面板', '主题配色、偏好开关与更新日志', 'fa-solid fa-sliders', 'setting 设置 主题 偏好', function () {
            var c = document.getElementById('container');
            if (c && !c.classList.contains('mores')) {
                var sw = document.getElementById('switchmore');
                if (sw) sw.click();
                setTimeout(function () { var om = document.getElementById('openmore'); if (om) om.click(); }, 140);
            } else {
                var om2 = document.getElementById('openmore');
                if (om2) om2.click();
            }
        });
        add('动作', '打开音乐播放器', '歌单、歌词与律动频谱', 'fa-solid fa-compact-disc', 'music 音乐 播放器 歌单 播放', function () {
            var om = document.getElementById('open-music');
            if (om) om.click();
        });
        [['暖金', ''], ['冰蓝', 'ice'], ['樱粉', 'sakura'], ['暗夜紫', 'night']].forEach(function (t) {
            add('动作', '切换主题：' + t[0], '立即换一套配色', 'fa-solid fa-palette', 'theme 主题 配色 ' + t[0], function () {
                var chip = document.querySelector('.theme-chip[data-theme-opt="' + t[1] + '"]');
                if (chip) chip.click();
            });
        });
        add('动作', '收起 / 唤出看板娘小萤', '右下角那个提灯笼的小家伙', 'fa-solid fa-wand-magic-sparkles', 'mascot 看板娘 小萤 隐藏 显示', clickEl('#pref-mascot'));
        add('动作', '开关点击音效', 'WebAudio 合成的轻音反馈，默认关闭', 'fa-solid fa-volume-high', 'sound 音效 声音 静音', clickEl('#pref-sound'));
        add('动作', '开关光标拖尾', '鼠标划过时的小光点', 'fa-solid fa-arrow-pointer', 'trail 光标 拖尾 鼠标', clickEl('#pref-trail'));
        add('动作', '放一场星夜烟花', '触发隐藏彩蛋', 'fa-solid fa-fire', 'fireworks 烟花 彩蛋 celebrate', function () {
            if (typeof window.celebrate === 'function') window.celebrate();
        });
        add('动作', '唤醒一片萤火虫', '触发隐藏彩蛋', 'fa-solid fa-worm', 'firefly 萤火虫 彩蛋', function () {
            if (typeof window.fireflyBoost === 'function') window.fireflyBoost(9);
        });
        add('动作', '打开秘密终端', '查看所有隐藏彩蛋', 'fa-solid fa-terminal', 'egg 彩蛋 秘密 终端 secret', function () {
            try { document.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true })); } catch (e) {}
        });

        var active = 0, shown = [];

        function match(q) {
            q = String(q || '').trim().toLowerCase();
            if (!q) return items.slice();
            var toks = q.split(/\s+/);
            return items.filter(function (it) {
                return toks.every(function (t) { return it.kw.indexOf(t) >= 0; });
            });
        }
        function paintActive() {
            $all('.cmdk-item', list).forEach(function (el, i) {
                var onNow = i === active;
                el.classList.toggle('active', onNow);
                el.setAttribute('aria-selected', onNow ? 'true' : 'false');
            });
            var cur = list.querySelector('.cmdk-item.active');
            if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
        }
        function render() {
            shown = match(input.value);
            if (active >= shown.length) active = 0;
            if (active < 0) active = 0;
            var html = '', lastGroup = '';
            shown.forEach(function (it, i) {
                if (it.group !== lastGroup) {
                    html += '<div class="cmdk-group" role="presentation">' + esc(it.group) + '</div>';
                    lastGroup = it.group;
                }
                html += '<button type="button" class="cmdk-item' + (i === active ? ' active' : '') + '" role="option" aria-selected="' + (i === active ? 'true' : 'false') + '" data-i="' + i + '">' +
                    '<span class="ci-ico" aria-hidden="true"><i class="' + esc(it.ico) + '"></i></span>' +
                    '<span class="ci-txt"><b>' + esc(it.title) + '</b>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span>' +
                    '<span class="ci-g">' + esc(it.group) + '</span>' +
                    '</button>';
            });
            list.innerHTML = html;
            list.style.display = shown.length ? '' : 'none';
            if (empty) empty.classList.toggle('show', shown.length === 0);
            paintActive();
        }
        function open() {
            box.classList.add('open');
            box.setAttribute('aria-hidden', 'false');
            document.body.classList.add('cmdk-open');
            input.value = '';
            active = 0;
            render();
            window.setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
        }
        function close() {
            if (!box.classList.contains('open')) return;
            box.classList.remove('open');
            box.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('cmdk-open');
            try { input.blur(); } catch (e) {}
        }
        function run(i) {
            var it = shown[i];
            if (!it) return;
            close();
            sound('ok');
            try { it.run(); } catch (e) {}
        }

        on(input, 'input', function () { active = 0; render(); });
        on(list, 'click', function (e) {
            var b = e.target.closest && e.target.closest('.cmdk-item');
            if (!b) return;
            run(parseInt(b.getAttribute('data-i'), 10) || 0);
        });
        on(list, 'mousemove', function (e) {
            var b = e.target.closest && e.target.closest('.cmdk-item');
            if (!b) return;
            var i = parseInt(b.getAttribute('data-i'), 10) || 0;
            if (i === active) return;
            active = i;
            paintActive();
        });
        on(input, 'keydown', function (e) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!shown.length) return;
                active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
                paintActive();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                run(active);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
            } else if (e.key === 'Tab') {
                e.preventDefault();
            }
        });
        on(box, 'click', function (e) { if (e.target === box) close(); });
        on(openBtn, 'click', function () { open(); });
        document.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
                e.preventDefault();
                if (box.classList.contains('open')) close(); else open();
                return;
            }
            if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                var t = e.target, tag = t && t.tagName ? t.tagName : '';
                if (/INPUT|TEXTAREA|SELECT/.test(tag) || (t && t.isContentEditable)) return;
                if (box.classList.contains('open')) return;
                e.preventDefault();
                open();
            }
        }, true);
    }

    /* ---------------- 初始化 ---------------- */
    function initV6() {
        /* 同步首屏已有格言，保证工具条状态与显示一致 */
        try {
            if (!quote.text) {
                var t0 = document.getElementById('hitokoto_text');
                var f0 = document.getElementById('from_text');
                var a0 = document.querySelector('.quote-tab.active');
                quote.text = t0 ? t0.textContent.trim() : '';
                quote.from = f0 ? f0.textContent.trim() : '無名';
                quote.mode = (a0 && a0.getAttribute('data-quote')) || 'hitokoto';
                paintBack();
            }
        } catch (e) {}
        if (window.__lastWeather) applyWeatherDetail(window.__lastWeather);
        applyAtmosphere();
        window.setInterval(function () { if (!document.hidden) applyAtmosphere(); }, 60000);
        bindQuoteTools();
        renderFavs();
        paintBack();
        bindMoreSearch();
        bindThemePreview();
        bindToggle('pref-sound', 'sound', function (onNow) { if (onNow) sound('ok'); });
        bindToggle('pref-mascot', 'mascot', setMascotVisible);
        bindToggle('pref-trail', 'trail', function (onNow) { setTrailVisible(onNow); });
        setTrailVisible(prefs.trail);
        bindMascot();
        bindLinkPop();
        heroStats();
        bindCmdk();
        $all('.theme-chip').forEach(function (chip) {
            chip.addEventListener('click', function () {
                if (!prefs.mascot) return;
                var names = { '': '暖金', ice: '冰蓝', sakura: '樱粉', night: '暗夜紫' };
                mascotSay('换成「' + (names[chip.getAttribute('data-theme-opt') || ''] || '新配色') + '」啦，' + LINES.theme[(Math.random() * LINES.theme.length) | 0], 3600);
            });
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeFlip();
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initV6);
    else initV6();
})();
