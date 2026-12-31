/* live2d.js — Live2D 看板娘（开源项目 oh-my-live2d · 模型来自 GitHub 开源的 Cubism 模型库）
 * 思路：直接引用开源项目的 CDN 资源，把多款 Live2D 模型挂到页面上，可随时切换款式；
 *       模型加载成功前先用轻量 SVG 小萤兜底，成功后再无缝换成 Live2D。
 *       可在 设置 → 看板娘 里随时开关 / 换款式，全部失败时自动回退到 SVG 版本。
 */
(function () {
    'use strict';

    var SCRIPT_CDNS = [
        'https://testingcf.jsdelivr.net/npm/oh-my-live2d@0.19.3/dist/index.min.js',
        'https://cdn.jsdelivr.net/npm/oh-my-live2d@0.19.3/dist/index.min.js',
        'https://unpkg.com/oh-my-live2d@0.19.3/dist/index.min.js'
    ];
    /* 模型仓库固定在某个提交号：jsDelivr 会永久缓存，加载更快也更稳 */
    var OFFICIAL_SHA = 'b7d5a30d92e545d06fa85fc3732fd7b3ac06be84';
    var SENKO_SHA = '7e446cbd95ec352cdb0f73c079e4d075d7d528ac';
    function official(name) {
        return 'https://testingcf.jsdelivr.net/gh/Live2D/CubismWebSamples@' + OFFICIAL_SHA +
            '/Samples/Resources/' + name + '/' + name + '.model3.json';
    }
    /* 多款看板娘：path 来自 GitHub 开源模型库，切换时由 oh-my-live2d 的 loadModelByIndex 完成 */
    var MODELS = [
        {
            key: 'senko', name: '仙狐', title: '小萤 · 仙狐',
            path: 'https://testingcf.jsdelivr.net/gh/Eikanya/Live2d-model@' + SENKO_SHA + '/Live2D/Senko_Normals/senko.model3.json',
            scale: 0.112, pos: [-96, 46], mScale: 0.078, mPos: [-60, 26],
            hello: '仙狐小萤归位，尾巴今天也很蓬松～'
        },
        {
            key: 'hiyori', name: '日和', title: '小萤 · 日和',
            path: official('Hiyori'),
            scale: 0.10, pos: [-88, 48], mScale: 0.07, mPos: [-60, 30],
            hello: '换上了日和的款式，今天也请多指教呀'
        },
        {
            key: 'haru', name: '春野', title: '小萤 · 春野',
            path: official('Haru'),
            scale: 0.094, pos: [-86, 60], mScale: 0.066, mPos: [-58, 37],
            hello: '春野小萤上线，今天也要元气满满'
        },
        {
            key: 'mao', name: '魔女', title: '小萤 · 魔女',
            path: official('Mao'),
            scale: 0.056, pos: [-102, 36], mScale: 0.039, mPos: [-69, 22],
            hello: '小魔女小萤来值班啦，帽子里藏着星星哦'
        },
        {
            key: 'rice', name: '雪团', title: '小萤 · 雪团',
            path: official('Rice'),
            scale: 0.14, pos: [-320, 30], mScale: 0.098, mPos: [-218, 19],
            hello: '雪团小萤报道，今天也安安静静陪着你'
        },
        {
            key: 'wanko', name: '小汪', title: '小萤 · 小汪',
            path: official('Wanko'),
            scale: 0.30, pos: [-76, 22], mScale: 0.21, mPos: [-52, 14],
            hello: '汪汪！小汪小萤也来守店啦'
        }
    ];

    var PREF_KEY = 'site-prefs';
    var MODEL_KEY = 'site-live2d-model';
    var state = {
        started: false, loaded: false, failed: false, visible: true, oml: null,
        scriptIdx: 0, startIdx: 0, order: [], tries: 0, pendingSay: '', timer: 0
    };

    function modelByKey(key) {
        for (var i = 0; i < MODELS.length; i++) if (MODELS[i].key === key) return MODELS[i];
        return MODELS[0];
    }
    function savedIdx() {
        try {
            var k = localStorage.getItem(MODEL_KEY);
            for (var i = 0; i < MODELS.length; i++) if (MODELS[i].key === k) return i;
        } catch (e) {}
        return 0;
    }
    function persist(key) {
        try { localStorage.setItem(MODEL_KEY, key); } catch (e) {}
    }
    function prefsMascot() {
        try {
            var p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
            return !(p && p.mascot === false);
        } catch (e) { return true; }
    }
    function isSmall() { return window.innerWidth <= 720; }
    function setClass(on) {
        document.body.classList.toggle('live2d-on', !!on);
    }
    function say(text, ms) {
        if (!state.oml || !text) return;
        try { state.oml.tipsMessage(String(text), ms || 4200, 5); } catch (e) {}
    }
    function hideAll() {
        if (state.oml) { try { state.oml.stageSlideOut(); } catch (e) {} }
        setClass(false);
    }
    function showAgain() {
        if (!state.loaded) { init(); return; }
        if (state.oml) { try { state.oml.stageSlideIn(); } catch (e) {} }
        setClass(state.loaded && state.visible !== false);
    }
    function rotIndex() {
        if (state.oml && typeof state.oml.modelIndex === 'number') return state.oml.modelIndex;
        return 0;
    }
    function currentModel() {
        var key = state.order[rotIndex()];
        return modelByKey(key || MODELS[state.startIdx].key);
    }
    function currentIndex() {
        var m = currentModel();
        for (var i = 0; i < MODELS.length; i++) if (MODELS[i].key === m.key) return i;
        return 0;
    }
    function updateSettings(m) {
        m = m || currentModel();
        var el = document.getElementById('pref-live2d-name');
        if (el) el.textContent = '当前：' + m.title + ' · 共 ' + MODELS.length + ' 款可换';
        var btn = document.getElementById('pref-live2d-next');
        if (btn) btn.setAttribute('aria-label', '换一只看板娘款式，当前' + m.title);
    }

    function modelOptions(m) {
        var small = isSmall();
        return {
            name: m.title,
            path: m.path,
            scale: small ? m.mScale : m.scale,
            position: small ? m.mPos : m.pos,
            volume: 0,
            motionPreloadStrategy: 'IDLE',
            stageStyle: { width: small ? 168 : 232, height: small ? 228 : 322, background: 'transparent' },
            mobileScale: m.mScale,
            mobilePosition: m.mPos,
            mobileStageStyle: { width: 168, height: 228, background: 'transparent' }
        };
    }


    function build() {
        if (!window.OML2D || state.loaded) return;
        /* 按上次保存的款式旋转模型顺序：把当前款放在第一位，oh-my-live2d 直接加载它 */
        var keys = MODELS.map(function (m) { return m.key; });
        var start = state.startIdx % MODELS.length;
        state.order = keys.slice(start).concat(keys.slice(0, start));
        try {
            state.oml = window.OML2D.loadOml2d({
                dockedPosition: 'right',
                mobileDisplay: true,
                primaryColor: '#8b7bf0',
                sayHello: false,
                transitionTime: 700,
                statusBar: {
                    loadingMessage: '小萤赶来中',
                    switchingMessage: '小萤换装中',
                    loadSuccessMessage: '小萤上线啦',
                    loadFailMessage: '小萤迷路了',
                    restMessage: '小萤打盹中',
                    reloadMessage: '重新召唤'
                },
                models: state.order.map(function (k) { return modelOptions(modelByKey(k)); }),
                tips: {
                    messageLine: 2,
                    idleTips: {
                        duration: 5400,
                        interval: 16000,
                        priority: 2,
                        message: [
                            '今晚的电台很适合发呆，要不要听一首？',
                            '试试 Ctrl / ⌘ + K，可以叫出快捷指令面板',
                            '点一下我，我会换个姿势营业～',
                            '把鼠标放到我身上，旁边的菜单可以给我换款式',
                            '点一下格言卡的星标，就可以收藏喜欢的句子哦',
                            '天气卡会跟着 24 节气与时辰换氛围，你发现了吗？',
                            '新的星图九宫格已经上线，每个磁贴都藏着自己的光',
                            '小站有 80 多个小玩意，去百宝箱逛逛吧'
                        ]
                    },
                    welcomeTips: {
                        duration: 5800,
                        priority: 3,
                        message: {
                            daybreak: '天快亮了，小萤陪你等第一缕光',
                            morning: '上午好呀，今天想去哪里逛逛？',
                            noon: '中午啦，记得好好吃饭，别只盯着屏幕',
                            afternoon: '下午好，泡杯茶再继续吧',
                            dusk: '傍晚好，辛苦一天啦，看看晚霞吧',
                            night: '晚上好，要不要听首云端电台？',
                            lateNight: '夜深了，小站还亮着灯陪你',
                            weeHours: '这么晚还不睡吗？我陪着你'
                        }
                    },
                    style: {
                        background: 'linear-gradient(150deg, rgba(24,28,52,.94), rgba(12,15,30,.97))',
                        border: '1px solid rgba(139,123,240,.5)',
                        borderRadius: '14px',
                        boxShadow: '0 14px 34px -14px rgba(0,0,0,.85), 0 0 22px -8px rgba(139,123,240,.6)',
                        color: '#eef1ff',
                        fontSize: '12px',
                        lineHeight: '1.6',
                        letterSpacing: '.02em',
                        minHeight: '0',
                        minWidth: '0',
                        width: 'auto',
                        maxWidth: '204px',
                        padding: '9px 12px'
                    },
                    mobileStyle: {
                        background: 'linear-gradient(150deg, rgba(24,28,52,.94), rgba(12,15,30,.97))',
                        border: '1px solid rgba(139,123,240,.5)',
                        borderRadius: '12px',
                        boxShadow: '0 12px 28px -14px rgba(0,0,0,.85), 0 0 18px -8px rgba(139,123,240,.55)',
                        color: '#eef1ff',
                        fontSize: '11px',
                        lineHeight: '1.55',
                        letterSpacing: '.02em',
                        minHeight: '0',
                        minWidth: '0',
                        width: '146px',
                        maxWidth: '146px',
                        padding: '8px 10px'
                    }
                },
                menus: {
                    disable: false,
                    items: [
                        {
                            id: 'SwitchModel', icon: 'icon-switch', title: '换一只小萤',
                            onClick: function () { nextModel(); }
                        },
                        {
                            id: 'Radio', icon: 'icon-like', title: '打开秋萤电台',
                            onClick: function () {
                                var om = document.getElementById('open-music');
                                if (om) om.click();
                                say('电台帮你调好啦，想听哪一频道？', 3600);
                            }
                        },
                        {
                            id: 'Rest', icon: 'icon-rest', title: '让小萤休息',
                            onClick: function (oml) {
                                try {
                                    oml.statusBarOpen(oml.options.statusBar.restMessage);
                                    oml.clearTips();
                                    oml.setStatusBarClickEvent(function () {
                                        oml.statusBarClose();
                                        oml.stageSlideIn();
                                        oml.statusBarClearEvents();
                                    });
                                    oml.stageSlideOut();
                                } catch (e) {}
                            }
                        }
                    ]
                },
                initialStatus: 'active'
            });
        } catch (e) {
            state.failed = true;
            return;
        }
        var oml = state.oml;
        if (oml && typeof oml.onLoad === 'function') {
            oml.onLoad(function (status) {
                if (status === 'success') {
                    clearTimeout(state.timer);
                    var first = !state.loaded;
                    state.loaded = true;
                    state.failed = false;
                    state.tries = 0;
                    setClass(state.visible !== false);
                    var m = currentModel();
                    persist(m.key);
                    updateSettings(m);
                    document.dispatchEvent(new CustomEvent('site:live2d', {
                        detail: { status: 'success', model: m.key, name: m.title, index: currentIndex(), total: MODELS.length }
                    }));
                    document.dispatchEvent(new CustomEvent('site:live2d:model', {
                        detail: { key: m.key, title: m.title, index: currentIndex(), total: MODELS.length, first: first }
                    }));
                    if (!first || state.pendingSay) {
                        var line = state.pendingSay || m.hello;
                        state.pendingSay = '';
                        window.setTimeout(function () { say(line, 4600); }, 520);
                    }
                    if (window.__lastWeather) applyWeatherWords(window.__lastWeather);
                    return;
                }
                if (status === 'fail') {
                    clearTimeout(state.timer);
                    state.tries += 1;
                    var total = (oml.options && oml.options.models && oml.options.models.length) || 0;
                    if (total > 1 && state.tries < total) {
                        /* 当前款式加载失败：自动换下一款试试，全部失败才退回 SVG 小萤 */
                        var next = ((oml.modelIndex || 0) + 1) % total;
                        state.pendingSay = '';
                        setTimeout(function () {
                            if (!state.oml) return;
                            try { state.oml.loadModelByIndex(next, 0); } catch (e) {}
                        }, 450);
                        return;
                    }
                    try { if (oml.destroy) oml.destroy(); } catch (e) {}
                    state.oml = null;
                    state.loaded = false;
                    state.failed = true;
                    state.tries = 0;
                    setClass(false);
                    document.dispatchEvent(new CustomEvent('site:live2d', { detail: { status: 'fail' } }));
                }
            });
        }
    }

    /* 换下一款；加载完成后由 onLoad('success') 更新设置面板与提示 */
    function nextModel() {
        if (state.loaded && state.oml && state.oml.options && state.oml.options.models) {
            var total = state.oml.options.models.length;
            var next = (rotIndex() + 1) % total;
            var key = state.order[next];
            var m = modelByKey(key);
            persist(m.key);
            updateSettings(m);
            state.pendingSay = '';
            try { state.oml.loadModelByIndex(next, 0); } catch (e) {}
            return m;
        }
        /* 还没加载完成：只改保存的款式，下次初始化生效 */
        var s = (savedIdx() + 1) % MODELS.length;
        persist(MODELS[s].key);
        updateSettings(MODELS[s]);
        return MODELS[s];
    }
    function setModel(target) {
        var idx = typeof target === 'number' ? target : -1;
        if (typeof target === 'string') {
            for (var i = 0; i < MODELS.length; i++) if (MODELS[i].key === target) idx = i;
        }
        if (idx < 0 || idx >= MODELS.length) return null;
        var m = MODELS[idx];
        persist(m.key);
        updateSettings(m);
        if (state.loaded && state.oml && state.oml.options && state.oml.options.models) {
            var rot = state.order.indexOf(m.key);
            if (rot > -1 && rot !== rotIndex()) {
                state.pendingSay = '';
                try { state.oml.loadModelByIndex(rot, 0); } catch (e) {}
            }
        } else if (!state.started) {
            state.startIdx = idx;
            init();
        }
        return m;
    }

    function applyWeatherWords(d) {
        d = d || {};
        var code = Number(d.code);
        var map = [
            [[51, 53, 55, 61, 63, 65, 80, 81, 82], '外面在下雨，记得带伞呀～'],
            [[71, 73, 75], '下雪啦！想和你一起看雪'],
            [[95, 96, 99], '打雷了，别站在窗边哦'],
            [[0, 1], d.isDay === false ? '今晚星星很多，适合发呆' : '今天天气很好，适合出去走走'],
            [[2, 3, 45, 48], '云有点多，不过风很舒服']
        ];
        for (var i = 0; i < map.length; i++) {
            if (map[i][0].indexOf(code) > -1) { say(map[i][1], 4600); return; }
        }
    }

    function init() {
        if (state.started || state.loaded) return;
        if (!prefsMascot()) { state.started = false; return; }
        if (!state.tries) state.startIdx = savedIdx();
        state.started = true;
        if (window.OML2D) { build(); return; }
        loadScript(0);
    }
    function loadScript(i) {
        if (i >= SCRIPT_CDNS.length) {
            state.started = false;
            state.failed = true;
            setClass(false);
            document.dispatchEvent(new CustomEvent('site:live2d', { detail: { status: 'fail' } }));
            return;
        }
        var s = document.createElement('script');
        s.src = SCRIPT_CDNS[i];
        s.async = true;
        s.onload = function () { build(); };
        s.onerror = function () { s.remove(); loadScript(i + 1); };
        document.head.appendChild(s);
    }

    window.SiteLive2D = {
        models: MODELS,
        isOn: function () { return state.loaded && document.body.classList.contains('live2d-on'); },
        isLoaded: function () { return state.loaded; },
        current: function () { return currentModel(); },
        currentIndex: function () { return currentIndex(); },
        nextModel: nextModel,
        setModel: setModel,
        say: say,
        setVisible: function (onNow) {
            state.visible = !!onNow;
            if (onNow) { showAgain(); } else { hideAll(); }
        },
        retry: function () {
            if (state.loaded) { showAgain(); return; }
            state.started = false;
            state.tries = 0;
            state.startIdx = savedIdx();
            state.failed = false;
            init();
        }
    };

    function boot() {
        if (!prefsMascot()) return;
        updateSettings(MODELS[savedIdx()]);
        if (window.requestIdleCallback) window.requestIdleCallback(function () { init(); }, { timeout: 2600 });
        else setTimeout(init, 1400);
    }
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot);
})();
