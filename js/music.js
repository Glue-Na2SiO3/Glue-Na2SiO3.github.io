/* music.js — 秋萤电台 · 云端曲库版
 * 曲库来自公开的 Meting 云端接口（网易云歌单），站内直接播放、自动连播、可切歌单，
 * 不读本地文件、不跳转网易云页面；接口异常时给出提示并保留重试。
 */
(function () {
    'use strict';

    var API_PRIMARY = 'https://api.injahow.cn/meting/';
    var API_FALLBACK = 'https://api.i-meto.com/meting/api';
    var CHANNELS = [
        { id: '3778678', name: '热歌榜', tag: '大家都在听' },
        { id: '19723756', name: '飙升榜', tag: '正在升温' },
        { id: '3779629', name: '新歌榜', tag: '新鲜出炉' },
        { id: '2884035', name: '原创榜', tag: '独立声音' }
    ];
    var CACHE_TTL = 30 * 60 * 1000;
    var STORE_CH = 'site-radio-channel';
    var STORE_TRACK = 'site-radio-track';
    var MAX_LIST = 100;

    var state = { ch: 0, idx: 0, list: [], loading: false, lrc: [], lrcAt: null, libIO: null };

    var musicEl = document.getElementById('music');
    var audio = document.getElementById('music-audio');
    if (!audio) {
        audio = document.createElement('audio');
        audio.id = 'music-audio';
        document.body.appendChild(audio);
    }
    audio.preload = 'metadata';

    function $(s, r) { return (r || document).querySelector(s); }
    function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
        });
    }
    function fmt(sec) {
        if (!isFinite(sec) || sec < 0) sec = 0;
        var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    function toast(msg, ms) {
        if (typeof iziToast !== 'undefined' && iziToast.show) {
            iziToast.show({ timeout: ms || 2200, icon: false, message: msg });
        }
    }
    function channel() { return CHANNELS[state.ch] || CHANNELS[0]; }
    function track() { return state.list[state.idx] || null; }
    function fullName(t) { t = t || track(); return t ? (t.name + (t.artist ? ' · ' + t.artist : '')) : '未播放音乐'; }
    function isPanelOpen() { return !!musicEl && getComputedStyle(musicEl).display !== 'none'; }
    function setChannelMemory() {
        try {
            localStorage.setItem(STORE_CH, String(state.ch));
            localStorage.setItem(STORE_TRACK, String(state.idx));
        } catch (e) {}
    }

    /* ---------------- 封面直链解析 ----------------
     * 歌单接口返回的 pic 是 API 中转地址（302 到网易云 CDN），一次性加载整排封面或反复请求容易被限流，
     * 返回 HTML 后会被浏览器 ORB 拦截。这里先按需 fetch 一次拿到 302 后的 CDN 直链并缓存，
     * 页面上的封面图只请求直链，稳定且更快。 */
    var coverCache = {};
    var coverWait = {};
    function coverDirect(t) { return (t && t.cover && coverCache[t.cover]) || ''; }
    function resolveCover(url, cb) {
        if (!url) { if (cb) cb(''); return; }
        if (coverCache[url]) { if (cb) cb(coverCache[url]); return; }
        if (coverWait[url]) { if (cb) coverWait[url].push(cb); return; }
        coverWait[url] = cb ? [cb] : [];
        var settled = false;
        var timer = setTimeout(function () { done(null); }, 6000);
        function done(direct) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            coverCache[url] = (direct && /^https?:/i.test(direct) && direct !== url) ? direct : url;
            var list = coverWait[url] || [];
            delete coverWait[url];
            list.forEach(function (fn) { try { fn(coverCache[url]); } catch (e) {} });
        }
        try {
            fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'force-cache' })
                .then(function (r) { return r.arrayBuffer().then(function () { done(r.url || null); }); })
                .catch(function () { done(null); });
        } catch (e) { done(null); }
    }

    /* ---------------- 云端曲库 ---------------- */
    function playlistUrl(base, id) {
        return base.indexOf('?') > -1
            ? base + '&server=netease&type=playlist&id=' + id
            : base + '?server=netease&type=playlist&id=' + id;
    }
    function fetchJson(url, ms) {
        return new Promise(function (resolve, reject) {
            var ctrl = window.AbortController ? new AbortController() : null;
            var timer = setTimeout(function () { if (ctrl) ctrl.abort(); reject(new Error('timeout')); }, ms || 12000);
            fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .then(function (d) { clearTimeout(timer); resolve(d); })
                .catch(function (e) { clearTimeout(timer); reject(e); });
        });
    }
    function mapTracks(arr, ch) {
        var out = [];
        for (var i = 0; i < arr.length && out.length < MAX_LIST; i++) {
            var t = arr[i] || {};
            if (!t.url || !t.name) continue;
            out.push({
                id: String(t.id || i),
                name: String(t.name).trim(),
                artist: String(t.artist || '未知歌手').replace(/\s*\/\s*/g, ' / '),
                src: t.url,
                cover: t.pic || '',
                lrc: t.lrc || '',
                channel: ch.name,
                tag: ch.tag
            });
        }
        return out;
    }
    function cacheKey(ch) { return 'site-radio-v1-' + ch.id; }
    function readCache(ch) {
        try {
            var raw = sessionStorage.getItem(cacheKey(ch));
            if (!raw) return null;
            var d = JSON.parse(raw);
            if (!d || Date.now() - d.t > CACHE_TTL || !Array.isArray(d.list) || !d.list.length) return null;
            return d.list;
        } catch (e) { return null; }
    }
    function writeCache(ch, list) {
        try { sessionStorage.setItem(cacheKey(ch), JSON.stringify({ t: Date.now(), list: list })); } catch (e) {}
    }
    function loadChannel(chIdx, cb, opt) {
        chIdx = Math.max(0, Math.min(CHANNELS.length - 1, Number(chIdx) || 0));
        var ch = CHANNELS[chIdx];
        state.loading = true;
        paintChannels();
        if (!state.list.length) setLoadingText('正在调频…');
        function done(list) {
            state.loading = false;
            state.ch = chIdx;
            state.list = list;
            state.idx = 0;
            var saved = 0;
            try { saved = parseInt(localStorage.getItem(STORE_TRACK) || '0', 10) || 0; } catch (e) {}
            if (!opt || opt.reset !== false) {
                if (saved > 0 && saved < list.length) state.idx = saved;
            }
            if (opt && opt.start != null) state.idx = Math.max(0, Math.min(list.length - 1, opt.start));
            setChannelMemory();
            buildChannels();
            buildList();
            buildLibrary();
            load(state.idx, false);
            if (typeof cb === 'function') cb();
        }
        var cached = readCache(ch);
        if (cached) { setTimeout(function () { done(cached); }, 0); return; }
        fetchJson(playlistUrl(API_PRIMARY, ch.id), 12000)
            .then(function (arr) {
                if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
                var list = mapTracks(arr, ch);
                if (!list.length) throw new Error('bad');
                writeCache(ch, list);
                done(list);
            })
            .catch(function () {
                return fetchJson(playlistUrl(API_FALLBACK, ch.id), 12000).then(function (arr) {
                    if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
                    var list = mapTracks(arr, ch);
                    if (!list.length) throw new Error('bad');
                    writeCache(ch, list);
                    done(list);
                });
            })
            .catch(function () {
                state.loading = false;
                paintChannels();
                if (!state.list.length) setLoadingText('云端曲库暂时调不出来，点播放重试');
                toast('云端曲库没调出来，稍后再试试');
                if (typeof cb === 'function') cb();
            });
    }
    function setLoadingText(txt) {
        var nameEl = document.getElementById('music-name');
        if (nameEl && !track()) nameEl.textContent = txt;
    }

    /* ---------------- 界面绘制 ---------------- */
    function updateProgress() {
        var bar = document.getElementById('music-progress');
        var fill = document.getElementById('music-progress-fill');
        var p = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
        p = Math.max(0, Math.min(1, p));
        if (fill) fill.style.width = (p * 100).toFixed(2) + '%';
        if (bar) {
            bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
            var dot = bar.querySelector('b');
            if (dot) dot.style.left = (p * 100).toFixed(2) + '%';
        }
    }
    function updateTime() {
        var el = document.getElementById('music-time');
        if (el) el.textContent = fmt(audio.currentTime) + ' / ' + (audio.duration > 0 ? fmt(audio.duration) : '--:--');
    }
    function setCoverVars(u) {
        if (!musicEl) return;
        var cover = u ? 'url("' + u + '")' : 'none';
        musicEl.style.setProperty('--disc-cover', cover);
        musicEl.style.setProperty('--music-cover', cover);
    }
    function paintTrack() {
        var t = track();
        var nameEl = document.getElementById('music-name');
        if (nameEl) {
            nameEl.textContent = t ? fullName(t) : (state.loading ? '正在调频…' : '未播放音乐');
            nameEl.title = t ? (t.channel + ' · ' + t.tag) : '秋萤电台';
        }
        if (musicEl) {
            var direct = coverDirect(t);
            setCoverVars(direct);
            if (t && t.cover && !direct) {
                var key = t.cover;
                resolveCover(key, function (u) {
                    var cur = track();
                    if (!cur || cur.cover !== key || !musicEl) return;
                    setCoverVars(u);
                    paintMediaSession();
                });
            }
            /* 预取下一首封面直链，切歌时封面秒出 */
            var nextT = state.list.length ? state.list[(state.idx + 1) % state.list.length] : null;
            if (nextT && nextT.cover && !coverCache[nextT.cover] && !coverWait[nextT.cover]) resolveCover(nextT.cover);
        }
        $$('.mlp-item').forEach(function (b) {
            b.classList.toggle('active', parseInt(b.getAttribute('data-index'), 10) === state.idx);
        });
        $$('.lib-item').forEach(function (b) {
            b.classList.toggle('active', parseInt(b.getAttribute('data-index'), 10) === state.idx);
        });
        updateTime();
        updateProgress();
        paintLyric(true);
        paintMediaSession();
    }
    function updateBallState(playing) {
        var ball = document.getElementById('music-ball');
        if (!ball) return;
        ball.classList.toggle('playing', !!playing);
        var ico = ball.querySelector('.mb-play i');
        if (ico) ico.className = playing ? 'fa-solid fa-pause' : 'fa-solid fa-play';
    }
    function showMusicBall(show) {
        var ball = document.getElementById('music-ball');
        if (ball) ball.classList.toggle('show', !!show);
    }
    function setPlayingUI(onNow) {
        if (musicEl) musicEl.classList.toggle('playing', !!onNow);
        /* 首页九宫格「音乐」磁贴的直播呼吸灯 */
        try { document.body.classList.toggle('radio-on', !!onNow); } catch (e) {}
        var playBtn = document.getElementById('play');
        if (playBtn) {
            playBtn.innerHTML = onNow ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
            playBtn.setAttribute('aria-label', onNow ? '暂停' : '播放');
            playBtn.setAttribute('aria-pressed', onNow ? 'true' : 'false');
        }
        var powerEl = document.querySelector('.power');
        var lrcEl = document.getElementById('lrc');
        var showLrc = !!onNow && window.innerWidth >= 990;
        if (powerEl) powerEl.style.display = showLrc ? 'none' : '';
        if (lrcEl) {
            lrcEl.style.display = showLrc ? 'block' : '';
            if (!showLrc) lrcEl.innerHTML = '';
        }
        paintLyric(true);
        updateBallState(onNow);
        paintMediaSession(onNow);
    }
    function paintMediaSession(playing) {
        try {
            if (!('mediaSession' in navigator)) return;
            var t = track();
            if (!t) return;
            navigator.mediaSession.metadata = new MediaMetadata({
                title: t.name,
                artist: t.artist,
                album: '秋萤电台 · ' + t.channel,
                artwork: (function () { var a = coverDirect(t); return a ? [{ src: a, sizes: '300x300', type: 'image/jpeg' }] : []; })()
            });
            if (playing !== undefined) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
        } catch (e) {}
    }

    /* ---------------- 歌词 ---------------- */
    function parseLrc(text) {
        var out = [];
        String(text || '').split(/\r?\n/).forEach(function (line) {
            var m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\](.*)$/.exec(line.trim());
            if (!m) return;
            var txt = m[4].replace(/^[\s　]+|[\s　]+$/g, '');
            if (!txt) return;
            var ms = m[3] ? parseInt((m[3] + '00').slice(0, 3), 10) : 0;
            out.push({ t: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + ms / 1000, s: txt });
        });
        out.sort(function (a, b) { return a.t - b.t; });
        return out;
    }
    function loadLyric(t) {
        state.lrc = [];
        state.lrcAt = null;
        if (!t || !t.lrc) { paintLyric(true); return; }
        fetch(t.lrc, { cache: 'force-cache' })
            .then(function (r) { return r.ok ? r.text() : ''; })
            .then(function (txt) {
                if (track() !== t) return;
                state.lrc = parseLrc(txt);
                paintLyric(true);
            })
            .catch(function () { state.lrc = []; paintLyric(true); });
    }
    function paintLyric(force) {
        var lyric = document.getElementById('music-lyric');
        var lrcEl = document.getElementById('lrc');
        var t = track();
        var line = '';
        if (state.lrc.length && t) {
            var at = 0;
            for (var i = 0; i < state.lrc.length; i++) {
                if (state.lrc[i].t <= audio.currentTime + 0.25) at = i; else break;
            }
            line = state.lrc[at] ? state.lrc[at].s : '';
        }
        if (!line && t) line = t.channel + ' · ' + t.tag + ' · 第 ' + (state.idx + 1) + ' / ' + state.list.length + ' 首';
        if (!line) line = state.loading ? '正在调频云端曲库…' : '云端曲库 · 点播放即可收听';
        if (!force && line === state.lrcAt) return;
        state.lrcAt = line;
        if (lyric) {
            lyric.textContent = line;
            lyric.title = line;
            lyric.classList.remove('swap');
            void lyric.offsetWidth;
            lyric.classList.add('swap');
        }
        if (lrcEl) {
            lrcEl.innerHTML = t
                ? '<span class="lrc-show"><i class="fa-solid fa-music"></i> ' + escapeHtml(line) + ' <i class="fa-solid fa-music"></i></span>'
                : '';
        }
    }

    /* ---------------- 播放控制 ---------------- */
    function load(i, autoplay) {
        if (!state.list.length) return;
        i = ((i % state.list.length) + state.list.length) % state.list.length;
        state.idx = i;
        setChannelMemory();
        var t = track();
        audio.src = t.src;
        try { audio.load(); } catch (e) {}
        paintTrack();
        loadLyric(t);
        if (autoplay) play();
        else setPlayingUI(false);
    }
    function play() {
        if (!state.list.length) {
            if (state.loading) return;
            loadChannel(state.ch, function () { if (state.list.length) play(); }, { reset: false });
            return;
        }
        var p = audio.play();
        if (p && typeof p.catch === 'function') {
            p.catch(function () {
                toast('音源还在缓冲，再点一次播放键试试');
                setPlayingUI(false);
            });
        }
    }
    function pause() { audio.pause(); }
    function toggle() { if (audio.paused) play(); else pause(); }
    function next(autoplay) {
        if (!state.list.length) { play(); return; }
        load(state.idx + 1, autoplay !== false);
    }
    function prev() {
        if (audio.currentTime > 3) { audio.currentTime = 0; return; }
        if (!state.list.length) return;
        load(state.idx - 1, true);
    }
    function openPanel() {
        var hito = document.getElementById('hitokoto');
        if (hito) hito.style.display = 'none';
        if (musicEl) musicEl.style.display = 'flex';
        showMusicBall(false);
        if (musicEl && musicEl.scrollIntoView) {
            try { musicEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        }
    }

    /* ---------------- 频道切换 / 歌单 ---------------- */
    function buildChannels() {
        var box = document.getElementById('music-channels');
        if (!box) return;
        box.innerHTML = CHANNELS.map(function (c, i) {
            return '<button type="button" class="mch' + (i === state.ch ? ' active' : '') + '" role="tab" aria-selected="' + (i === state.ch ? 'true' : 'false') + '" data-ch="' + i + '">' + escapeHtml(c.name) + '</button>';
        }).join('');
        on(box, 'click', function (e) {
            var b = e.target.closest && e.target.closest('.mch');
            if (!b) return;
            var i = parseInt(b.getAttribute('data-ch'), 10) || 0;
            if (i === state.ch && state.list.length) return;
            var wasPlaying = !audio.paused;
            loadChannel(i, function () { if (wasPlaying && state.list.length) play(); }, { reset: true });
            toast('切到「' + CHANNELS[i].name + '」');
        });
    }
    function paintChannels() {
        $$('#music-channels .mch').forEach(function (b, i) {
            b.classList.toggle('active', i === state.ch);
            b.setAttribute('aria-selected', i === state.ch ? 'true' : 'false');
        });
    }
    function buildList() {
        var box = document.getElementById('music-list');
        if (!box) return;
        if (!state.list.length) {
            box.innerHTML = '<div class="mlp-empty">' + (state.loading ? '正在调频…' : '曲库是空的，点播放重试') + '</div>';
            return;
        }
        box.innerHTML = state.list.map(function (t, i) {
            return '<button type="button" class="mlp-item" data-index="' + i + '">' +
                '<span class="mlp-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
                '<span class="mlp-name">' + escapeHtml(t.name) + '</span>' +
                '<span class="mlp-artist">' + escapeHtml(t.artist) + '</span>' +
                '</button>';
        }).join('');
        on(box, 'click', function (e) {
            var b = e.target.closest && e.target.closest('.mlp-item');
            if (!b) return;
            load(parseInt(b.getAttribute('data-index'), 10) || 0, true);
        });
    }
    function buildLibrary() {
        var box = document.getElementById('aplayer');
        if (!box) return;
        if (state.libIO) { try { state.libIO.disconnect(); } catch (e) {} state.libIO = null; }
        if (!state.list.length) {
            box.innerHTML = '<div class="lib-list"><div class="lib-title"><i class="fa-solid fa-compact-disc"></i><span>秋萤电台</span><small>' + (state.loading ? '正在调频…' : '曲库暂时不可用') + '</small></div></div>';
            return;
        }
        var ch = channel();
        box.innerHTML = '<div class="lib-list">' +
            '<div class="lib-title"><i class="fa-solid fa-compact-disc"></i><span>秋萤电台 · ' + escapeHtml(ch.name) + '</span><small>云端曲库 · ' + state.list.length + ' 首 · 自动循环</small></div>' +
            state.list.map(function (t, i) {
                return '<button type="button" class="lib-item" data-index="' + i + '">' +
                    '<span class="lib-cover"' + (t.cover ? ' data-cover="' + escapeHtml(t.cover) + '"' : '') + '></span>' +
                    '<span class="lib-txt"><b>' + escapeHtml(t.name) + '</b><small>' + escapeHtml(t.artist) + ' · ' + escapeHtml(ch.tag) + '</small></span>' +
                    '<span class="lib-play" aria-hidden="true"><i class="fa-solid fa-play"></i></span>' +
                    '</button>';
            }).join('') +
            '<div class="lib-foot">歌单来自公开云端接口（Meting · 网易云歌单）· 站内直接播放，不跳外站</div>' +
            '</div>';
        $$('.lib-item', box).forEach(function (b) {
            on(b, 'click', function () {
                load(parseInt(b.getAttribute('data-index'), 10) || 0, true);
            });
        });
        /* 曲库封面按需加载：滚到哪张才解析哪张，避免一次打完所有请求 */
        var covers = $$('.lib-cover', box);
        var paint = function (el) {
            var raw = el.getAttribute('data-cover');
            if (!raw) return;
            resolveCover(raw, function (u) { if (u) el.style.backgroundImage = 'url("' + u + '")'; });
        };
        if (window.IntersectionObserver) {
            state.libIO = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (!en.isIntersecting) return;
                    state.libIO.unobserve(en.target);
                    paint(en.target);
                });
            }, { rootMargin: '90px' });
            covers.forEach(function (el) { if (el.getAttribute('data-cover')) state.libIO.observe(el); });
        } else {
            covers.forEach(paint);
        }
    }

    /* ---------------- 进度条拖动 ---------------- */
    function bindSeek() {
        var bar = document.getElementById('music-progress');
        if (!bar) return;
        function seekTo(clientX) {
            var r = bar.getBoundingClientRect();
            if (!r.width || !(audio.duration > 0)) return;
            var p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
            audio.currentTime = p * audio.duration;
            updateProgress();
            updateTime();
        }
        var dragging = false;
        on(bar, 'pointerdown', function (e) {
            if (!(audio.duration > 0)) return;
            dragging = true;
            try { bar.setPointerCapture(e.pointerId); } catch (x) {}
            seekTo(e.clientX);
            e.preventDefault();
        });
        on(bar, 'pointermove', function (e) { if (dragging) seekTo(e.clientX); });
        on(bar, 'pointerup', function () { dragging = false; });
        on(bar, 'pointercancel', function () { dragging = false; });
        on(bar, 'keydown', function (e) {
            if (!(audio.duration > 0)) return;
            if (e.key === 'ArrowLeft') { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
        });
    }

    /* ---------------- 界面事件 ---------------- */
    function bindUi() {
        on(document.getElementById('play'), 'click', toggle);
        on(document.getElementById('last'), 'click', prev);
        on(document.getElementById('next'), 'click', function () { next(true); });
        [['play', toggle], ['last', prev], ['next', function () { next(true); }]].forEach(function (p) {
            var el = document.getElementById(p[0]);
            on(el, 'keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p[1](); }
            });
        });

        var vol = document.getElementById('volume');
        function paintVol() {
            var v = audio.volume;
            var ico = document.getElementById('volume-ico');
            if (ico) {
                var cls = v === 0 ? 'fa-volume-xmark' : (v <= 0.3 ? 'fa-volume-off' : (v <= 0.6 ? 'fa-volume-low' : 'fa-volume-high'));
                ico.innerHTML = "<i class='fa-solid " + cls + "'></i>";
            }
            if (vol && document.activeElement !== vol) vol.value = String(v);
        }
        if (vol) {
            vol.value = String(audio.volume);
            on(vol, 'input', function () {
                audio.volume = Math.max(0, Math.min(1, Number(vol.value)));
                paintVol();
            });
        }
        audio.addEventListener('volumechange', paintVol);
        paintVol();

        on(document.getElementById('music-list-toggle'), 'click', function (e) {
            e.stopPropagation();
            if (!musicEl) return;
            var open = !musicEl.classList.contains('list-open');
            musicEl.classList.toggle('list-open', open);
            var panel = document.getElementById('music-list-panel');
            if (panel) panel.setAttribute('aria-hidden', open ? 'false' : 'true');
        });
        on(document.getElementById('music-list-close'), 'click', function () {
            if (musicEl) musicEl.classList.remove('list-open');
            var panel = document.getElementById('music-list-panel');
            if (panel) panel.setAttribute('aria-hidden', 'true');
        });

        on(document.getElementById('music-close'), 'click', function () {
            if (musicEl) musicEl.style.display = 'none';
            if (musicEl) musicEl.classList.remove('list-open');
            var panel = document.getElementById('music-list-panel');
            if (panel) panel.setAttribute('aria-hidden', 'true');
            var hito = document.getElementById('hitokoto');
            if (hito) hito.style.display = 'flex';
            showMusicBall(true);
        });
        on(document.getElementById('music-open'), 'click', function () {
            if (window.innerWidth >= 990) {
                var box = document.getElementById('box');
                var row = document.getElementById('row');
                var more = document.getElementById('more');
                if (box) box.style.display = 'block';
                if (row) row.style.display = 'none';
                if (more) more.style.cssText = 'display:none !important';
            } else {
                var toggleBtn = document.getElementById('music-list-toggle');
                if (toggleBtn) toggleBtn.click();
            }
        });
        on(document.getElementById('music-ball-main'), 'click', function (e) { e.stopPropagation(); openPanel(); });
        on(document.getElementById('music-ball-play'), 'click', function (e) { e.stopPropagation(); toggle(); });

        document.addEventListener('keydown', function (e) {
            if (e.code !== 'Space' && e.keyCode !== 32) return;
            var tag = e.target && e.target.tagName ? e.target.tagName : '';
            if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag) || (e.target && e.target.isContentEditable)) return;
            if (e.target && e.target.closest && e.target.closest('#cmdk')) return;
            var box = document.getElementById('box');
            if (box && box.style.display === 'block') return;
            e.preventDefault();
            toggle();
        });
    }

    /* ---------------- 音频事件 ---------------- */
    var errStreak = 0;
    function bindAudio() {
        audio.addEventListener('play', function () {
            errStreak = 0;
            setPlayingUI(true);
            if (audio.currentTime < 0.6) toast('正在播放 · ' + fullName(), 2000);
        });
        audio.addEventListener('pause', function () { setPlayingUI(false); });
        audio.addEventListener('ended', function () { next(true); });
        audio.addEventListener('timeupdate', function () { updateTime(); updateProgress(); paintLyric(false); });
        audio.addEventListener('loadedmetadata', function () { updateTime(); updateProgress(); });
        audio.addEventListener('durationchange', function () { updateTime(); updateProgress(); });
        audio.addEventListener('error', function () {
            if (!audio.getAttribute('src') || !state.list.length) return;
            errStreak++;
            if (errStreak <= Math.min(4, state.list.length)) {
                toast('这首暂时播不了，已自动切到下一首');
                next(true);
            } else {
                toast('云端音源暂时不可用，稍后再试试');
                setPlayingUI(false);
            }
        });
        if ('mediaSession' in navigator) {
            try {
                navigator.mediaSession.setActionHandler('play', function () { play(); });
                navigator.mediaSession.setActionHandler('pause', function () { pause(); });
                navigator.mediaSession.setActionHandler('previoustrack', function () { prev(); });
                navigator.mediaSession.setActionHandler('nexttrack', function () { next(true); });
            } catch (e) {}
        }
    }

    /* ---------------- 初始化 ---------------- */
    function init() {
        audio.volume = 0.6;
        var startCh = 0;
        try { startCh = parseInt(localStorage.getItem(STORE_CH) || '0', 10) || 0; } catch (e) {}
        if (startCh < 0 || startCh >= CHANNELS.length) startCh = 0;
        state.ch = startCh;
        buildChannels();
        buildList();
        buildLibrary();
        bindUi();
        bindSeek();
        bindAudio();

        window.musicPlayer = {
            toggle: toggle, play: play, pause: pause,
            skipForward: function () { next(true); },
            skipBack: prev,
            audio: audio,
            channels: CHANNELS,
            loadChannel: loadChannel,
            get library() { return state.list; },
            get index() { return state.idx; },
            get channel() { return state.ch; },
            get loading() { return state.loading; }
        };

        loadChannel(state.ch, function () {
            window.dispatchEvent(new CustomEvent('site:radio-ready', { detail: { tracks: state.list.length, channel: channel().name } }));
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
