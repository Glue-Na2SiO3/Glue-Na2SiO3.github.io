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
        '<svg viewBox="0 0 160 200" role="img" aria-label="看板娘小萤">',
        '<defs>',
        '<radialGradient id="mHalo" cx="50%" cy="46%" r="50%"><stop offset="0%" stop-color="#ffd9a0" stop-opacity=".3"/><stop offset="55%" stop-color="#b58cff" stop-opacity=".12"/><stop offset="100%" stop-color="#b58cff" stop-opacity="0"/></radialGradient>',
        '<linearGradient id="mGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff3d4"/><stop offset="45%" stop-color="#ffd07a"/><stop offset="100%" stop-color="#d98f3e"/></linearGradient>',
        '<linearGradient id="mHairBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#101230"/><stop offset="52%" stop-color="#231d55"/><stop offset="100%" stop-color="#4b3596"/></linearGradient>',
        '<linearGradient id="mHairFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2c2e6c"/><stop offset="100%" stop-color="#191b45"/></linearGradient>',
        '<linearGradient id="mHairShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#fff" stop-opacity="0"/><stop offset="50%" stop-color="#fff" stop-opacity=".5"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>',
        '<linearGradient id="mSkin" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff4e8"/><stop offset="100%" stop-color="#ffdcc5"/></linearGradient>',
        '<linearGradient id="mBlazer" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#43469a"/><stop offset="46%" stop-color="#23265e"/><stop offset="100%" stop-color="#0f1130"/></linearGradient>',
        '<linearGradient id="mLapel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5b60c8"/><stop offset="100%" stop-color="#1e2158"/></linearGradient>',
        '<linearGradient id="mInner" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff8ea"/><stop offset="100%" stop-color="#ecd7b6"/></linearGradient>',
        '<linearGradient id="mSkirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#262a5e"/><stop offset="100%" stop-color="#0d0f2b"/></linearGradient>',
        '<linearGradient id="mRibbon" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c9a8ff"/><stop offset="100%" stop-color="#7a56ec"/></linearGradient>',
        '<radialGradient id="mEye" cx="42%" cy="32%" r="76%"><stop offset="0%" stop-color="#fff3cd"/><stop offset="42%" stop-color="#ffb55e"/><stop offset="76%" stop-color="#c05a72"/><stop offset="100%" stop-color="#6f3fb0"/></radialGradient>',
        '<linearGradient id="mLip" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ec9aa1"/><stop offset="55%" stop-color="#d3697c"/><stop offset="100%" stop-color="#ec9aa1"/></linearGradient>',
        '<radialGradient id="mGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffe9b0" stop-opacity=".95"/><stop offset="55%" stop-color="#ffc46b" stop-opacity=".34"/><stop offset="100%" stop-color="#ffc46b" stop-opacity="0"/></radialGradient>',
        '<radialGradient id="mFlame" cx="50%" cy="68%" r="60%"><stop offset="0%" stop-color="#fffbe8"/><stop offset="45%" stop-color="#ffe08a"/><stop offset="100%" stop-color="#ff9c46"/></radialGradient>',
        '</defs>',
        /* 星环舞台 */
        '<circle cx="80" cy="86" r="60" fill="url(#mHalo)"/>',
        '<circle class="m-ring" cx="80" cy="88" r="56" fill="none" stroke="url(#mGold)" stroke-opacity=".55" stroke-width="1" stroke-dasharray="1.2 7.4" stroke-linecap="round"/>',
        '<circle cx="80" cy="88" r="46" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".8"/>',
        /* 地面投影 */
        '<ellipse class="m-shadow" cx="80" cy="190" rx="31" ry="4.2" fill="rgba(0,0,0,.42)"/>',
        /* 后发（夜风长直发） */
        '<path d="M80 28 C60 28 46 43 45 66 C44 82 42 98 39 114 C36 128 32 142 27 154 C35 153 41 147 46 137 C45 149 43 160 38 170 C49 168 57 158 62 144 L98 144 C103 158 111 168 122 170 C117 160 115 149 114 137 C119 147 125 153 133 154 C128 142 124 128 121 114 C118 98 116 82 115 66 C114 43 100 28 80 28 Z" fill="url(#mHairBack)"/>',
        '<path d="M48 92 C45 110 42 128 34 144 M112 92 C115 110 118 128 126 144" fill="none" stroke="#8a6be0" stroke-opacity=".26" stroke-width=".9" stroke-linecap="round"/>',
        /* 冷暖轮廓光 */
        '<path d="M115 62 C117 84 119 104 124 122 C128 136 132 148 135 152" fill="none" stroke="#ffcf8a" stroke-opacity=".42" stroke-width="1.3" stroke-linecap="round"/>',
        '<path d="M45 62 C43 84 41 104 36 122 C32 136 28 148 25 152" fill="none" stroke="#a99cff" stroke-opacity=".34" stroke-width="1.2" stroke-linecap="round"/>',
        /* 缎带发带（向后飘） */
        '<g class="m-ribbon">',
        '<path d="M103 55 C114 60 124 70 128 84 C130 92 128 100 124 106 C125 96 122 84 114 74 C109 68 104 64 100 62 Z" fill="url(#mRibbon)" opacity=".92"/>',
        '<path d="M101 61 C111 69 115 81 113 95 C111 85 105 75 97 69 Z" fill="url(#mRibbon)" opacity=".62"/>',
        '</g>',
        /* 墨色百褶短裙 */
        '<path d="M62 148 C68 152 92 152 98 148 L106 181 C106 185 102 187 96 187 L64 187 C58 187 54 185 54 181 Z" fill="url(#mSkirt)"/>',
        '<path d="M70 151 L67 186 M75 152 L74 187 M85 152 L86 187 M90 151 L93 186" fill="none" stroke="#8a7be0" stroke-opacity=".25" stroke-width=".9"/>',
        '<path d="M55 181.4 Q80 186.6 105 181.4" fill="none" stroke="url(#mGold)" stroke-width="1.2" stroke-opacity=".85" stroke-linecap="round"/>',
        /* 颈 */
        '<path d="M74.4 101 h11.2 v14 q-5.6 4 -11.2 0 Z" fill="#f6cdb2"/>',
        '<path d="M74.4 103.4 q5.6 4.6 11.2 0 v3.6 q-5.6 3.8 -11.2 0 Z" fill="#e2ab92" opacity=".5"/>',
        /* 象牙色真丝衬衫 */
        '<path d="M80 110 C72 111 66 116 64 124 L59 149 C67 152.4 93 152.4 101 149 L96 124 C94 116 88 111 80 110 Z" fill="url(#mInner)"/>',
        '<path d="M75 118 C73 128 72 139 72.4 149 L78 150.4 C77.6 138 78 126 79.4 113 Z" fill="#d9bb92" opacity=".35"/>',
        '<path d="M73.4 109.4 Q80 112.6 86.6 109.4 L87 114.2 Q80 117.4 73 114.2 Z" fill="#fffdf8" stroke="#e3cba6" stroke-width=".6"/>',
        '<path d="M80 112.6 v4.4" fill="none" stroke="#e3cba6" stroke-width=".7"/>',
        /* 墨色定制马甲 */
        '<path d="M75 112 C68 112.6 61 117 56.6 124 L58.6 149 C63 151.4 68 152.4 73.4 152.8 C73 140 73.2 126 75 112 Z" fill="url(#mBlazer)"/>',
        '<path d="M85 112 C92 112.6 99 117 103.4 124 L101.4 149 C97 151.4 92 152.4 86.6 152.8 C87 140 86.8 126 85 112 Z" fill="url(#mBlazer)"/>',
        '<path d="M60 128 C63 122 68 117 75 114 C69 120 65 132 64 146 C63 142 61 135 60 128 Z" fill="#fff" opacity=".07"/>',
        '<path d="M57 123.4 C61 117.4 67.6 113.4 74.6 112.4 M102.8 123.4 C98.8 117.4 92.2 113.4 85.2 112.4" fill="none" stroke="#c9c4ff" stroke-opacity=".42" stroke-width="1" stroke-linecap="round"/>',
        '<path d="M75.2 112.6 C73.2 126 73 140 73.6 152.4 M84.8 112.6 C86.8 126 87 140 86.4 152.4" fill="none" stroke="url(#mGold)" stroke-width=".9" stroke-linecap="round" opacity=".95"/>',
        '<path d="M59 148.6 C66 152 94 152 101 148.6" fill="none" stroke="url(#mGold)" stroke-width="1" stroke-opacity=".8" stroke-linecap="round"/>',
        '<circle cx="80" cy="126" r="1.7" fill="url(#mGold)"/>',
        '<circle cx="80" cy="134.6" r="1.7" fill="url(#mGold)"/>',
        '<circle cx="80" cy="143.2" r="1.7" fill="url(#mGold)"/>',
        '<circle cx="79.5" cy="125.5" r=".55" fill="#fff8e2"/>',
        '<circle cx="79.5" cy="134.1" r=".55" fill="#fff8e2"/>',
        '<circle cx="79.5" cy="142.7" r=".55" fill="#fff8e2"/>',
        /* 衣袖 */
        '<path d="M57 119 C50 125 45.4 142 44.4 158 C48 163.4 55.6 163.4 59.6 158.6 C59.6 146 60 131 63.6 123 Z" fill="url(#mInner)"/>',
        '<path d="M57 119 C50 125 45.4 142 44.4 158 C46.4 160 48.6 160.8 50.6 160.6 C50.6 146 54 130 61 120 Z" fill="#e3c39a" opacity=".45"/>',
        '<path d="M44.4 156.4 Q51 161.6 59.8 157.2" fill="none" stroke="url(#mGold)" stroke-width="1.2" stroke-linecap="round"/>',
        '<path d="M103 119 C110 125 114.6 140 115.6 154 C112 160 104.4 161 100.4 156.2 C100.4 144 100 131 96.4 123 Z" fill="url(#mInner)"/>',
        '<path d="M103 119 C110 125 114.6 140 115.6 154 C113.6 157 111 158.4 108.6 158.4 C109 144 106 130 99.4 120 Z" fill="#e3c39a" opacity=".38"/>',
        '<path d="M115.6 152.4 Q109 158 100.2 155.2" fill="none" stroke="url(#mGold)" stroke-width="1.2" stroke-linecap="round"/>',
        /* 手 */
        '<ellipse cx="51.4" cy="161" rx="4.4" ry="3.7" fill="url(#mSkin)"/>',
        '<ellipse cx="107" cy="157.6" rx="4.4" ry="3.7" fill="url(#mSkin)"/>',
        /* 琉璃灯笼 */
        '<g class="m-lantern">',
        '<circle cx="128" cy="154" r="17" fill="url(#mGlow)"/>',
        '<path d="M108 158 C115 157 121 154 125 148" fill="none" stroke="url(#mGold)" stroke-width="1" stroke-linecap="round"/>',
        '<rect x="125.6" y="142.8" width="3.4" height="2.8" rx="1" fill="url(#mGold)"/>',
        '<circle cx="128" cy="153.4" r="8.8" fill="rgba(255,236,190,.22)" stroke="url(#mGold)" stroke-width="1.1"/>',
        '<path d="M128 147.4 C132 152 134 154.6 134 157 a6 6 0 0 1 -12 0 C122 154.6 124 152 128 147.4 Z" fill="url(#mFlame)"/>',
        '<circle cx="128" cy="157.8" r="2.2" fill="#fff8e2"/>',
        '<path d="M121.4 149.4 q2 -3.8 6 -4.4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>',
        '</g>',
        /* 耳与耳坠 */
        '<path d="M102 79.6 q4.4 .4 4 5 q-.4 4.2 -4.2 3.6 Z" fill="#f9d4ba"/>',
        '<circle cx="104.6" cy="91.6" r="2.4" fill="none" stroke="url(#mGold)" stroke-width="1"/>',
        '<path d="M104.6 95.4 l.6 1.5 1.5 .6 -1.5 .6 -.6 1.5 -.6 -1.5 -1.5 -.6 1.5 -.6 Z" fill="url(#mGold)"/>',
        /* 脸 */
        '<path d="M80 45 C66 45 58 57 58 73 C58 85 62 96 69 103 C72.6 106.4 76.8 108.4 80 108.4 C83.2 108.4 87.4 106.4 91 103 C98 96 102 85 102 73 C102 57 94 45 80 45 Z" fill="url(#mSkin)"/>',
        '<path d="M69 102.6 C72.6 106.4 76.8 108.4 80 108.4 C83.2 108.4 87.4 106.4 91 102.6 C86.4 105.2 73.6 105.2 69 102.6 Z" fill="#e9b49c" opacity=".5"/>',
        '<path d="M98 74 C99.4 86 96.4 95.6 91 102 C95.4 99 100 90 100.6 80 Z" fill="#ffcf8a" opacity=".22"/>',
        '<path d="M60.4 76 C59.6 86 62.4 95.4 67.6 101 C63.6 98 60 90 60 81 Z" fill="#b9a8ff" opacity=".14"/>',
        /* 脸部冷暖轮廓光 */
        '<path d="M99.4 69 C101 80 98.8 92 93 99.8" fill="none" stroke="#ffd9a6" stroke-opacity=".42" stroke-width="1.1" stroke-linecap="round"/>',
        '<path d="M60.6 70 C59.2 81 61.2 92 66.4 99.4" fill="none" stroke="#beb2ff" stroke-opacity=".26" stroke-width="1" stroke-linecap="round"/>',
        '<ellipse cx="64" cy="90.4" rx="3.8" ry="1.8" fill="#ff9fb8" opacity=".26"/>',
        '<ellipse cx="96" cy="90.4" rx="3.8" ry="1.8" fill="#ff9fb8" opacity=".26"/>',
        /* 眉眼 */
        '<path d="M62.4 71.8 Q67.4 70.2 72.4 71.6" fill="none" stroke="#2b2858" stroke-width="1.05" stroke-linecap="round" opacity=".85"/>',
        '<path d="M87.6 71.6 Q92.6 70.2 97.6 71.8" fill="none" stroke="#2b2858" stroke-width="1.05" stroke-linecap="round" opacity=".85"/>',
        '<g class="m-eyes">',
        '<path d="M62.8 78.4 Q67.6 75.4 73.6 78" fill="none" stroke="#b98f8f" stroke-width=".7" stroke-linecap="round" opacity=".55"/>',
        '<path d="M86.4 78 Q92.4 75.4 97.2 78.4" fill="none" stroke="#b98f8f" stroke-width=".7" stroke-linecap="round" opacity=".55"/>',
        '<path d="M61.6 81.4 C63.8 77.2 72 76.8 75 81 C72.8 84.6 64.8 85.2 61.6 81.4 Z" fill="#fffbf6"/>',
        '<path d="M84.4 81 C87.4 76.8 95.6 77.2 97.8 81.4 C94.6 85.2 86.6 84.6 84.4 81 Z" fill="#fffbf6"/>',
        '<g class="m-pupils">',
        '<circle cx="68.2" cy="81" r="3.6" fill="url(#mEye)"/>',
        '<circle cx="91.2" cy="81" r="3.6" fill="url(#mEye)"/>',
        '<ellipse cx="68.2" cy="81.2" rx="1.35" ry="1.85" fill="#16122e"/>',
        '<ellipse cx="91.2" cy="81.2" rx="1.35" ry="1.85" fill="#16122e"/>',
        '<circle cx="69.3" cy="79.6" r="1.2" fill="#fff"/>',
        '<circle cx="92.3" cy="79.6" r="1.2" fill="#fff"/>',
        '<circle cx="67" cy="82.6" r=".55" fill="#fff" opacity=".85"/>',
        '<circle cx="90" cy="82.6" r=".55" fill="#fff" opacity=".85"/>',
        '</g>',
        '<path d="M60.8 81.8 C63.2 76.2 72.4 75.8 75.6 80.4 L74.5 81.3 C71.6 78 64 78.2 62.2 82.6 Z" fill="#141230"/>',
        '<path d="M61.2 82 L58.6 79.2 L62 79.8 Z" fill="#141230"/>',
        '<path d="M98.6 81.8 C96.2 76.2 87 75.8 83.8 80.4 L84.9 81.3 C87.8 78 95.4 78.2 97.2 82.6 Z" fill="#141230"/>',
        '<path d="M98.2 82 L100.8 79.2 L97.4 79.8 Z" fill="#141230"/>',
        '<path d="M64.6 84.4 q3.4 1.1 6.8 .2" fill="none" stroke="#c98f8f" stroke-width=".7" opacity=".55"/>',
        '<path d="M88.6 84.6 q3.4 .9 6.8 -.2" fill="none" stroke="#c98f8f" stroke-width=".7" opacity=".55"/>',
        '</g>',
        /* 鼻与唇 */
        '<path d="M80.4 88.2 l-.8 2 1 .4" fill="none" stroke="#e0a58d" stroke-width=".9" stroke-linecap="round" opacity=".85"/>',
        '<path d="M76.4 95.4 Q80 93.7 83.6 95.4 Q82.3 98.4 80 98.8 Q77.7 98.4 76.4 95.4 Z" fill="url(#mLip)"/>',
        '<path d="M78.8 96.6 q1.2 .5 2.4 0" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".7" stroke-linecap="round"/>',
        /* 前发：空气刘海与发冠 */
        '<path d="M80 29 C62 29 49 42 47 62 C46 70 46 78 47 86 C48 72 52 60 60 52 C66 46 73 43 80 43 C87 43 94 46 100 52 C108 60 112 72 113 86 C114 78 114 70 113 62 C111 42 98 29 80 29 Z" fill="url(#mHairFront)"/>',
        '<path d="M60 46 C56 54 54 64 54 73 C56.4 65 60 57 65 51 Z" fill="url(#mHairFront)"/>',
        '<path d="M67 44 C64 54 63 64 64 73 C66 64 69 55 73 48 Z" fill="#1d1f4f"/>',
        '<path d="M74.4 43 C72.6 52 72.6 62 74.6 71 C76.4 62 78.4 53 81 46 Z" fill="url(#mHairFront)"/>',
        '<path d="M84 44 C87 53 90 62 92.6 72 C91 62 89.6 53 88 46 Z" fill="url(#mHairFront)"/>',
        '<path d="M92 46 C97 55 102 65 105.4 78 C102 67 97 56 90 48 Z" fill="#1d1f4f"/>',
        '<path d="M100 51 C106 60 110.6 72 113 86 C111 72 107 60 102 53 Z" fill="url(#mHairFront)"/>',
        /* 鬓发垂肩 */
        '<path d="M49 72 C46 90 46 108 49 124 C51 133 54 139 57 143 C56 128 57 110 59 96 C59 88 57 79 54 72 Z" fill="url(#mHairFront)"/>',
        '<path d="M111 72 C114 90 114 108 111 124 C109 133 106 139 103 143 C104 128 103 110 101 96 C101 88 103 79 106 72 Z" fill="url(#mHairFront)"/>',
        '<path d="M50.4 110 C51 122 53 133 55.6 141 M109.6 110 C109 122 107 133 104.4 141" fill="none" stroke="#8a6be0" stroke-opacity=".42" stroke-width="1.4" stroke-linecap="round"/>',
        /* 发丝高光 */
        '<path d="M55 48 C67 38 93 38 105 48" fill="none" stroke="url(#mHairShine)" stroke-width="2.2" stroke-linecap="round"/>',
        '<path d="M82 43 C91 47 98 54 102 65 M72 44 C65 48 59 55 55 66" fill="none" stroke="#8a7fe0" stroke-opacity=".38" stroke-width=".9" stroke-linecap="round"/>',
        '<path d="M51 60 C49 74 49 90 51 104 M109 60 C111 74 111 90 109 104" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="1.1" stroke-linecap="round"/>',
        /* 发饰：双金簪与垂珠 */
        '<path d="M94 48 L105 54.6 M96.6 43.8 L107.6 50.4" fill="none" stroke="url(#mGold)" stroke-width="1.6" stroke-linecap="round"/>',
        '<path d="M107.8 49.6 L108.8 52 L111.2 53 L108.8 54 L107.8 56.4 L106.8 54 L104.4 53 L106.8 52 Z" fill="url(#mGold)"/>',
        '<path d="M102.4 57.6 q1.6 4 -.4 8" fill="none" stroke="url(#mGold)" stroke-width=".8" stroke-linecap="round"/>',
        '<circle cx="102" cy="66.6" r="1.3" fill="url(#mGold)"/>',
        /* 星屑 */
        '<path class="m-spark s1" d="M26 52 l1.3 3.3 3.3 1.3 -3.3 1.3 -1.3 3.3 -1.3 -3.3 -3.3 -1.3 3.3 -1.3 Z" fill="#ffe6a8"/>',
        '<path class="m-spark s2" d="M145 66 l1.1 2.8 2.8 1.1 -2.8 1.1 -1.1 2.8 -1.1 -2.8 -2.8 -1.1 2.8 -1.1 Z" fill="#fff3d0"/>',
        '<path class="m-spark s3" d="M31 120 l1 2.5 2.5 1 -2.5 1 -1 2.5 -1 -2.5 -2.5 -1 2.5 -1 Z" fill="#ffd479"/>',
        '<circle class="m-firefly f1" cx="22" cy="94" r="1.6" fill="#ffe6a8"/>',
        '<circle class="m-firefly f2" cx="142" cy="118" r="1.3" fill="#fff3d0"/>',
        /* 哼歌音符 */
        '<g class="m-notes" aria-hidden="true">',
        '<text x="108" y="34" font-size="15" fill="#ffd479">♪</text>',
        '<text x="128" y="26" font-size="11" fill="#ffe6a8">♫</text>',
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
        if (!text) return;
        /* 已换成 Live2D 看板娘时，把台词交给它的气泡提示 */
        if (document.body.classList.contains('live2d-on') && window.SiteLive2D && window.SiteLive2D.say) {
            window.SiteLive2D.say(text, ms || 4200);
            return;
        }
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
        if (window.SiteLive2D && typeof window.SiteLive2D.setVisible === 'function') {
            window.SiteLive2D.setVisible(!!onNow);
        }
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

    var LIB_COPY = { sub: '云端电台 · 热歌 / 飙升 / 新歌 / 原创四张歌单 · 点开即播，不跳外站' };

    /* 九宫格「音乐」磁贴：打开站内电台面板 */
    function bindMusicTile() {
        var link = document.getElementById('link-url-3');
        if (!link) return;
        on(link, 'click', function (e) {
            if ((link.getAttribute('href') || '').charAt(0) !== '#') return;
            e.preventDefault();
            var om = document.getElementById('open-music');
            if (om) om.click();
        });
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
            /* 「音乐」磁贴指向站内电台：直接打开播放器，不跳转外站 */
            if (href.charAt(0) === '#') {
                add('入口', name + ' · 云端电台', LIB_COPY.sub, icoOf(a), 'link 入口 快捷 音乐 电台 播放器 听歌 ' + name, function () {
                    var om = document.getElementById('open-music');
                    if (om) om.click();
                });
                return;
            }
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
        add('动作', '打开音乐播放器', LIB_COPY.sub, 'fa-solid fa-compact-disc', 'music 音乐 播放器 电台 歌单 播放 听歌', function () {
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
        add('动作', '换一只看板娘（Live2D）', '仙狐 / 日和 / 春野 / 猫耳 / 米团 / 小汪，六款可换', 'fa-solid fa-shirt', 'mascot live2d 看板娘 小萤 换装 切换 模型 款式 换一只', function () {
            if (!window.SiteLive2D || typeof window.SiteLive2D.nextModel !== 'function') {
                toast('看板娘还在赶来的路上，稍等一下');
                return;
            }
            var m = window.SiteLive2D.nextModel();
            if (m && !window.SiteLive2D.isLoaded()) toast('已预约「' + m.title + '」，小萤上线后就换好');
        });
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
        on(document.getElementById('pref-live2d-next'), 'click', function () {
            if (!window.SiteLive2D || typeof window.SiteLive2D.nextModel !== 'function') {
                toast('看板娘还没赶来，稍等一下再试');
                return;
            }
            var m = window.SiteLive2D.nextModel();
            if (m && !window.SiteLive2D.isLoaded()) toast('已预约「' + m.title + '」，小萤上线后就是新造型');
        });
        document.addEventListener('site:live2d:model', function (e) {
            var d = e.detail || {};
            if (!d.key || d.first) return;
            toast('小萤换上了「' + d.title + '」');
        });
        bindToggle('pref-trail', 'trail', function (onNow) { setTrailVisible(onNow); });
        setTrailVisible(prefs.trail);
        bindMascot();
        bindLinkPop();
        heroStats();
        bindCmdk();
        bindMusicTile();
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
