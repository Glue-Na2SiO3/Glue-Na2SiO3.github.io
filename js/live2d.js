/* live2d.js — Live2D 看板娘（开源项目 oh-my-live2d · 模型来自 GitHub 开源的 Live2d-model）
 * 思路：直接引用开源项目的 CDN 资源，把 Live2D 模型挂到页面上；
 *       模型加载成功前先用轻量 SVG 小萤兜底，成功后再无缝换成 Live2D。
 *       可在 设置 → 看板娘 里随时开关，失败时自动回退到 SVG 版本。
 */
(function () {
    'use strict';

    var SCRIPT_CDNS = [
        'https://testingcf.jsdelivr.net/npm/oh-my-live2d@0.19.3/dist/index.min.js',
        'https://cdn.jsdelivr.net/npm/oh-my-live2d@0.19.3/dist/index.min.js',
        'https://unpkg.com/oh-my-live2d@0.19.3/dist/index.min.js'
    ];
    /* 模型仓库固定在某个提交号：jsDelivr 会永久缓存，加载更快也更稳 */
    var MODEL_PINS = [
        'https://testingcf.jsdelivr.net/gh/Eikanya/Live2d-model@7e446cbd95ec352cdb0f73c079e4d075d7d528ac/Live2D/Senko_Normals/senko.model3.json',
        'https://cdn.jsdelivr.net/gh/Eikanya/Live2d-model@master/Live2D/Senko_Normals/senko.model3.json'
    ];

    var PREF_KEY = 'site-prefs';
    var state = { started: false, loaded: false, failed: false, visible: true, oml: null, scriptIdx: 0, modelIdx: 0, timer: 0 };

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
        setClass(state.loaded);
    }

    function modelOptions() {
        var small = isSmall();
        return {
            name: '小萤 · 仙狐',
            path: MODEL_PINS[state.modelIdx % MODEL_PINS.length],
            scale: small ? 0.078 : 0.112,
            position: small ? [-60, 26] : [-96, 46],
            volume: 0,
            motionPreloadStrategy: 'IDLE',
            stageStyle: { width: small ? 168 : 232, height: small ? 228 : 322, background: 'transparent' },
            mobileScale: 0.078,
            mobilePosition: [-60, 26],
            mobileStageStyle: { width: 168, height: 228, background: 'transparent' }
        };
    }

    function build() {
        if (!window.OML2D || state.loaded) return;
        try {
            state.oml = window.OML2D.loadOml2d({
                dockedPosition: 'right',
                mobileDisplay: true,
                primaryColor: '#8b7bf0',
                sayHello: false,
                transitionTime: 700,
                statusBar: {
                    loadingMessage: '小萤赶来中',
                    loadSuccessMessage: '小萤上线啦',
                    loadFailMessage: '小萤迷路了',
                    restMessage: '小萤打盹中',
                    reloadMessage: '重新召唤'
                },
                models: [modelOptions()],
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
                            '格言卡的星星可以收藏喜欢的句子哦',
                            '去项目展厅看看？那里有好多小作品',
                            '夜深了，记得早点休息呀'
                        ]
                    },
                    welcomeTips: {
                        duration: 5800,
                        priority: 3,
                        message: {
                            daybreak: '天亮了，新的一天开始啦',
                            morning: '上午好～今天也要闪闪发光',
                            noon: '中午好，记得好好吃饭',
                            afternoon: '下午好，来杯茶续个杯吧',
                            dusk: '傍晚好，辛苦一天啦',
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
                menus: false,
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
                    state.loaded = true;
                    state.failed = false;
                    setClass(true);
                    document.dispatchEvent(new CustomEvent('site:live2d', { detail: { status: 'success' } }));
                    if (window.__lastWeather) applyWeatherWords(window.__lastWeather);
                    return;
                }
                if (status === 'fail') {
                    clearTimeout(state.timer);
                    try { if (oml.destroy) oml.destroy(); } catch (e) {}
                    state.oml = null;
                    /* 还有备用模型源时换源重试一次；否则回退 SVG 小萤 */
                    if (state.modelIdx + 1 < MODEL_PINS.length) {
                        state.modelIdx += 1;
                        setTimeout(build, 600);
                    } else {
                        state.failed = true;
                        setClass(false);
                        document.dispatchEvent(new CustomEvent('site:live2d', { detail: { status: 'fail' } }));
                    }
                }
            });
        }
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
        isOn: function () { return state.loaded && document.body.classList.contains('live2d-on'); },
        isLoaded: function () { return state.loaded; },
        say: say,
        setVisible: function (onNow) {
            state.visible = !!onNow;
            if (onNow) { showAgain(); } else { hideAll(); }
        },
        retry: function () {
            if (state.loaded) { showAgain(); return; }
            state.started = false;
            state.modelIdx = 0;
            init();
        }
    };

    function boot() {
        if (!prefsMascot()) return;
        if (window.requestIdleCallback) window.requestIdleCallback(function () { init(); }, { timeout: 2600 });
        else setTimeout(init, 1400);
    }
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot);
})();
