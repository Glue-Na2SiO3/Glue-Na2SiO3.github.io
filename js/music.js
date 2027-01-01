/* music.js — 秋萤电台 · 云端曲库版（v6.5：接入「我的红心」）
 * 曲库来自公开的 Meting 云端接口（网易云歌单），站内直接播放、自动连播、可切歌单，
 * 不读本地文件、不跳转网易云页面；接口异常时给出提示并保留重试。
 *
 * 「我的红心」= 主人网易云账号里那张公开的「我喜欢的音乐」歌单。
 * 站点不保存任何账号、密码或 Cookie，只是每隔几分钟向云端歌单核对一次：
 * 你在网易云 App 里点一颗红心，这里下一次核对就会自动多出那首歌，点开即播。
 */
(function () {
    'use strict';

    var API_PRIMARY = 'https://api.injahow.cn/meting/';
    var API_FALLBACK = 'https://api.i-meto.com/meting/api';
    /* 我的红心：uid 只是备注，真正用来读歌单的是公开歌单编号（我喜欢的音乐 · public） */
    var LIKED = { uid: '1930664045', id: '6626402490', owner: '落火逐尘', name: '我的红心' };
    var CHANNELS = [
        { id: LIKED.id, name: LIKED.name, tag: '云端同步 · 你的网易云红心', liked: true },
        { id: '3778678', name: '热歌榜', tag: '大家都在听' },
        { id: '19723756', name: '飙升榜', tag: '正在升温' },
        { id: '3779629', name: '新歌榜', tag: '新鲜出炉' },
        { id: '2884035', name: '原创榜', tag: '独立声音' }
    ];
    var CACHE_TTL = 30 * 60 * 1000;
    var LIKED_TTL = 2 * 60 * 1000;
    var LIKED_POLL = 3 * 60 * 1000;
    var STORE_CH = 'site-radio-channel';
    var STORE_TRACK = 'site-radio-track';
    var MAX_LIST = 300;

    var state = { ch: 0, idx: 0, list: [], loading: false, lrc: [], lrcAt: null, libIO: null, likedAt: 0, syncing: false, syncPromise: null, dead: {}, pollTimer: null };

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
            /* 歌曲 ID 必须稳定：优先取接口里的 id，其次从播放直链的 id 参数解析
             * （Meting 歌单不返回 id；若用数组下标，前面一加新红心，后面每首的 id 都会错位） */
            var idm = /[?&]id=(\d+)/.exec(String(t.url));
            var sid = (t.id != null && t.id !== '') ? String(t.id) : (idm ? idm[1] : 'n:' + String(t.name).trim() + '|' + String(t.artist || ''));
            out.push({
                id: sid,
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
    function cacheKey(ch) { return 'site-radio-v2-' + ch.id; }
    function readCache(ch) {
        try {
            var raw = sessionStorage.getItem(cacheKey(ch));
            if (!raw) return null;
            var d = JSON.parse(raw);
            var ttl = ch && ch.liked ? LIKED_TTL : CACHE_TTL;
            if (!d || Date.now() - d.t > ttl || !Array.isArray(d.list) || !d.list.length) return null;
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
            if (ch.liked) state.likedAt = Date.now();
            setChannelMemory();
            buildChannels();
            buildList();
            buildLibrary();
            load(state.idx, false);
            if (ch.liked) ensurePoll();
            if (typeof cb === 'function') cb();
        }
        var cached = readCache(ch);
        if (cached) {
            setTimeout(function () {
                done(cached);
                /* 红心歌单先用缓存秒开，再悄悄向云端核对一次是否有新红心 */
                if (ch.liked) setTimeout(function () { if (state.ch === chIdx && channel().liked) syncLiked(false); }, 700);
            }, 0);
            return;
        }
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
                if (!state.list.length) setLoadingText('云端曲库暂时没接通，点播放重试');
                toast('云端曲库没调出来，稍后再试试');
                if (typeof cb === 'function') cb();
            });
    }
    function setLoadingText(txt) {
        var nameEl = document.getElementById('music-name');
        if (nameEl && !track()) nameEl.textContent = txt;
    }

    /* ---------------- 我的红心：云端自动同步 ----------------
     * 网易云的「我喜欢的音乐」是一张公开歌单，所以不需要登录也能读到最新内容。
     * 这里做三件事：换频道时读一次 → 每 3 分钟核对一次 → 回到标签页时再核对一次；
     * 一旦发现新红心，就把新歌插进列表最前面（保持正在播放的那首不动）并提示一声。 */
    function ensurePoll() {
        if (state.pollTimer) return;
        state.pollTimer = setInterval(function () {
            if (document.hidden) return;
            var ch = channel();
            if (ch && ch.liked && !state.loading && !state.syncing) syncLiked(false);
        }, LIKED_POLL);
    }
    function bustUrl(base, id) {
        var sep = base.indexOf('?') > -1 ? '&' : '?';
        return base + sep + 'server=netease&type=playlist&id=' + id + '&_=' + Date.now();
    }
    function paintLikedChip(on) {
        var b = document.querySelector('#music-channels .mch.liked');
        if (b) b.classList.toggle('syncing', !!on);
        var btn = document.getElementById('lib-sync');
        if (btn) btn.classList.toggle('on', !!on);
    }
    function syncLabel() {
        if (!state.likedAt) return '等待同步';
        var sec = Math.max(0, Math.round((Date.now() - state.likedAt) / 1000));
        if (sec < 12) return '刚刚同步';
        if (sec < 60) return sec + ' 秒前同步';
        return Math.round(sec / 60) + ' 分钟前同步';
    }
    function refreshSyncLabel() {
        if (state.syncing) return;
        var el = document.getElementById('lib-sync-state');
        if (el && channel().liked && state.list.length) {
            el.textContent = LIKED.owner + ' 的红心 · ' + state.list.length + ' 首 · ' + syncLabel();
        }
    }
    function syncLiked(manual) {
        var ch = channel();
        if (!ch || !ch.liked) return Promise.resolve(false);
        /* 自动核对正在进行时，手动点击也等同一个请求的结果，不重复打接口、也不再假失败 */
        if (state.syncPromise) return state.syncPromise;
        state.syncing = true;
        paintLikedChip(true);
        var small = document.getElementById('lib-sync-state');
        if (small) small.textContent = '正在核对云端红心…';
        state.syncPromise = fetchJson(bustUrl(API_PRIMARY, ch.id), 15000)
            .then(function (arr) {
                if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
                var list = mapTracks(arr, ch);
                if (!list.length) throw new Error('bad');
                applyLiked(list, manual);
                return true;
            })
            .catch(function () {
                if (manual) toast('云端红心这次没核上，稍后会自动再试');
                return false;
            })
            .then(function (ok) {
                state.syncing = false;
                state.syncPromise = null;
                paintLikedChip(false);
                if (!ok) {
                    var el = document.getElementById('lib-sync-state');
                    if (el) el.textContent = LIKED.owner + ' 的红心 · ' + state.list.length + ' 首 · ' + syncLabel();
                }
                return ok;
            });
        return state.syncPromise;
    }
    function applyLiked(list, manual) {
        var ch = channel();
        if (!ch || !ch.liked) return;
        var seen = {};
        var cur = track();
        var curId = cur ? cur.id : null;
        var hadList = state.list.length > 0;
        state.list.forEach(function (t) { seen[t.id] = t; });
        var added = [];
        list.forEach(function (t) {
            var old = seen[t.id];
            /* 第一次拿到歌单（之前是空的）不算「新增」，只有原本有列表时多出来的才标 NEW */
            if (!old) { if (hadList) { t.fresh = true; added.push(t); } }
            else if (old.fresh) t.fresh = true;
        });
        state.list = list;
        state.likedAt = Date.now();
        var at = -1;
        if (curId) {
            for (var i = 0; i < list.length; i++) { if (list[i].id === curId) { at = i; break; } }
        }
        if (at > -1) state.idx = at;
        else state.idx = Math.max(0, Math.min(state.idx, list.length - 1));
        writeCache(ch, list);
        buildList();
        buildLibrary();
        if (at > -1) paintTrack();
        if (added.length) {
            var chip = document.querySelector('#music-channels .mch.liked');
            if (chip) {
                chip.classList.add('bump');
                setTimeout(function () { chip.classList.remove('bump'); }, 1400);
            }
            toast('红心 +' + added.length + ' · 《' + added[0].name + '》已加入歌单', 2800);
            try {
                window.dispatchEvent(new CustomEvent('site:liked-sync', { detail: { added: added.length, total: list.length, title: added[0].name } }));
            } catch (e) {}
        } else if (manual) {
            toast('红心歌单已核对 · 共 ' + list.length + ' 首，没有新变化', 2400);
        }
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
        if (!line && t) line = t.channel + ' · ' + t.tag + ' · 第 ' + (state.idx + 1) + ' / ' + state.list.length + ' 首' + (t.preview ? ' · 30 秒试听' : '');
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
        if (t && t.id) delete state.dead[t.id];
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
        var i = state.idx;
        for (var k = 0; k < state.list.length; k++) {
            i = (i + 1) % state.list.length;
            if (!state.dead[state.list[i].id]) break;
        }
        load(i, autoplay !== false);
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
            var icon = c.liked ? '<i class="fa-solid fa-heart" aria-hidden="true"></i>' : '';
            return '<button type="button" class="mch' + (c.liked ? ' liked' : '') + (i === state.ch ? ' active' : '') + '" role="tab" aria-selected="' + (i === state.ch ? 'true' : 'false') + '" data-ch="' + i + '" title="' + escapeHtml(c.tag) + '">' + icon + escapeHtml(c.name) + '</button>';
        }).join('');
    }
    function onChannelPick(e) {
        var b = e.target && e.target.closest ? e.target.closest('.mch') : null;
        if (!b) return;
        var i = parseInt(b.getAttribute('data-ch'), 10) || 0;
        var ch = CHANNELS[i] || CHANNELS[0];
        /* 再点一次当前的红心频道 = 立刻去云端核对有没有新红心 */
        if (i === state.ch && state.list.length) {
            if (ch.liked) syncLiked(true);
            return;
        }
        var wasPlaying = !audio.paused;
        loadChannel(i, function () { if (wasPlaying && state.list.length) play(); }, { reset: true });
        toast('切到「' + ch.name + '」');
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
        var ch = channel();
        var foot = document.getElementById('mlp-foot');
        if (foot) foot.textContent = ch.liked
            ? '你的网易云红心歌单 · 云端自动核对，点开即播'
            : '歌单来自云端曲库（Meting · 网易云歌单）· 站内直接播放，自动循环';
        if (!state.list.length) {
            box.innerHTML = '<div class="mlp-empty">' + (state.loading ? '正在调频…' : '曲库是空的，点播放重试') + '</div>';
            return;
        }
        box.innerHTML = state.list.map(function (t, i) {
            return '<button type="button" class="mlp-item' + (t.fresh ? ' fresh' : '') + '" data-index="' + i + '">' +
                '<span class="mlp-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
                '<span class="mlp-name">' + escapeHtml(t.name) + '</span>' +
                (t.fresh ? '<span class="mlp-new">NEW</span>' : '') +
                '<span class="mlp-artist">' + escapeHtml(t.artist) + '</span>' +
                '</button>';
        }).join('');
    }
    function buildLibrary() {
        var box = document.getElementById('aplayer');
        if (!box) return;
        if (state.libIO) { try { state.libIO.disconnect(); } catch (e) {} state.libIO = null; }
        if (!state.list.length) {
            /* 失联空态：给一段能看懂的说明 + 一个「重新调频」的台阶，别只留一行小字 */
            box.innerHTML = '<div class="lib-list"><div class="lib-empty">' +
                '<i class="fa-solid fa-satellite-dish"></i>' +
                '<b>秋萤电台</b>' +
                '<small>' + (state.loading ? '正在调频，稍等片刻…' : '云端曲库暂时没接通，可能是网络打了个盹。恢复后会自动补上，也可以现在手动再调一次。') + '</small>' +
                (state.loading ? '' : '<button type="button" class="lib-retry" id="lib-retry"><i class="fa-solid fa-rotate-right"></i> 重新调频</button>') +
                '</div></div>';
            return;
        }
        var ch = channel();
        var liked = !!ch.liked;
        var title = '秋萤电台 · ' + ch.name;
        var sub = liked
            ? (LIKED.owner + ' 的红心 · ' + state.list.length + ' 首 · ' + syncLabel())
            : ('云端曲库 · ' + state.list.length + ' 首 · 自动循环');
        box.innerHTML = '<div class="lib-list">' +
            '<div class="lib-title' + (liked ? ' liked' : '') + '"><i class="fa-solid ' + (liked ? 'fa-heart' : 'fa-compact-disc') + '"></i><span>' + escapeHtml(title) + '</span><small' + (liked ? ' id="lib-sync-state"' : '') + '>' + escapeHtml(sub) + '</small>' +
            (liked ? '<button type="button" class="lib-sync" id="lib-sync" aria-label="立即核对云端红心" title="立即去网易云核对红心"><i class="fa-solid fa-rotate"></i></button>' : '') + '</div>' +
            state.list.map(function (t, i) {
                return '<button type="button" class="lib-item' + (t.fresh ? ' fresh' : '') + '" data-index="' + i + '">' +
                    '<span class="lib-cover"' + (t.cover ? ' data-cover="' + escapeHtml(t.cover) + '"' : '') + '></span>' +
                    '<span class="lib-txt"><b>' + escapeHtml(t.name) + (t.fresh ? ' <em class="lib-new">NEW</em>' : '') + '</b><small>' + escapeHtml(t.artist) + ' · ' + escapeHtml(ch.tag) + '</small></span>' +
                    '<span class="lib-play" aria-hidden="true"><i class="fa-solid fa-play"></i></span>' +
                    '</button>';
            }).join('') +
            '<div class="lib-foot">' + (liked
                ? '来自你的网易云「我喜欢的音乐」· 每 3 分钟自动核对一次，你一点红心这里就多一首 · 站内直接播放，不跳转'
                : '歌单来自公开云端接口（Meting · 网易云歌单）· 站内直接播放，不跳外站') + '</div>' +
            '</div>';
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
        on(document.getElementById('music-channels'), 'click', onChannelPick);
        on(document.getElementById('music-list'), 'click', function (e) {
            var b = e.target && e.target.closest ? e.target.closest('.mlp-item') : null;
            if (!b) return;
            load(parseInt(b.getAttribute('data-index'), 10) || 0, true);
        });
        on(document.getElementById('aplayer'), 'click', function (e) {
            if (!e.target || !e.target.closest) return;
            if (e.target.closest('#lib-retry')) { loadChannel(state.ch); return; }
            if (e.target.closest('#lib-sync')) { syncLiked(true); return; }
            var b = e.target.closest('.lib-item');
            if (!b) return;
            load(parseInt(b.getAttribute('data-index'), 10) || 0, true);
        });
        /* 离开标签页再回来：若红心歌单已经过时（> 45 秒）就悄悄核对一次 */
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) return;
            var ch = channel();
            if (ch && ch.liked && state.list.length && Date.now() - state.likedAt > 45000) syncLiked(false);
        });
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
            /* 展开时把正在播的那一首滚进可视区，不用自己找 */
            if (open) setTimeout(function () {
                var cur = document.querySelector('#music-list .mlp-item.active');
                if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (x) {} }
            }, 80);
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
            /* 无论桌面还是手机，都展开卡片下方的播放列表浮层，不再弹设置盒 */
            var toggleBtn = document.getElementById('music-list-toggle');
            if (toggleBtn) toggleBtn.click();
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
        audio.addEventListener('loadedmetadata', function () {
            /* 会员/版权曲在匿名曲库里只给 30 秒试听：识别出来并在面板上说清楚 */
            var t = track();
            if (t && audio.duration > 0 && audio.duration <= 33 && !t.preview) {
                t.preview = true;
                toast('《' + t.name + '》是会员曲 · 试听 30 秒后自动下一首', 2400);
                paintLyric(true);
            }
            updateTime(); updateProgress();
        });
        audio.addEventListener('durationchange', function () { updateTime(); updateProgress(); });
        audio.addEventListener('error', function () {
            if (!audio.getAttribute('src') || !state.list.length) return;
            var t = track();
            if (t && t.id) state.dead[t.id] = true;
            errStreak++;
            if (errStreak <= Math.min(6, state.list.length)) {
                toast(t ? ('《' + t.name + '》暂时播不了（可能会员或版权限制），已跳到下一首') : '这首暂时播不了，已自动切到下一首', 2600);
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
            liked: LIKED,
            loadChannel: loadChannel,
            syncLiked: syncLiked,
            get library() { return state.list; },
            get index() { return state.idx; },
            get channel() { return state.ch; },
            get loading() { return state.loading; },
            get likedAt() { return state.likedAt; },
            get syncing() { return state.syncing; }
        };

        loadChannel(state.ch, function () {
            window.dispatchEvent(new CustomEvent('site:radio-ready', { detail: { tracks: state.list.length, channel: channel().name } }));
        });
        /* 让「刚刚同步 / N 分钟前同步」自己走字，不用等下一次切歌才刷新 */
        setInterval(refreshSyncLabel, 30000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
