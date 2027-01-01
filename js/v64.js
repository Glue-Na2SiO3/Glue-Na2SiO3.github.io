/* v64.js — v6.4 星图细节层：阅读星轨、星图彩蛋、控制台签名、彩蛋面板扩展
 * 全部为渐进增强：任何一段失败都不影响主页面。
 */
(function () {
    'use strict';

    /* 1. 顶部星轨：随页面滚动亮起的极细进度线 + 一颗引路星 */
    (function scrollRail() {
        var rail = document.createElement('div');
        rail.className = 'scroll-rail';
        rail.setAttribute('aria-hidden', 'true');
        rail.innerHTML = '<b></b><i></i>';
        document.body.appendChild(rail);
        var bar = rail.querySelector('b');
        var dot = rail.querySelector('i');
        var raf = 0;
        function paint() {
            raf = 0;
            var doc = document.documentElement;
            var max = doc.scrollHeight - window.innerHeight;
            var y = window.scrollY || doc.scrollTop || 0;
            var can = max > 60;
            rail.classList.toggle('on', can && y > 4);
            if (!can) return;
            var p = Math.max(0, Math.min(1, y / max));
            bar.style.width = (p * 100).toFixed(2) + '%';
            dot.style.left = (p * 100).toFixed(2) + '%';
        }
        function onScroll() { if (!raf) raf = requestAnimationFrame(paint); }
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        paint();
    })();

    /* 2. 星图彩蛋：双击「网站列表」标题，或输入 starmap / xingtu */
    var starTimer = 0;
    function starmap() {
        var wrap = document.getElementById('quick-links');
        if (!wrap) return;
        document.body.classList.remove('starmap-on');
        void wrap.offsetWidth;
        document.body.classList.add('starmap-on');
        clearTimeout(starTimer);
        starTimer = setTimeout(function () { document.body.classList.remove('starmap-on'); }, 5200);
        if (typeof window.fireflyBoost === 'function') window.fireflyBoost(4);
        if (typeof window.eggToast === 'function') window.eggToast('星图已展开 · 每条连线都通往一个小小的入口');
    }
    window.__starmap = starmap;
    var titleLine = document.querySelector('.line-links');
    if (titleLine) titleLine.addEventListener('dblclick', function (e) { e.preventDefault(); starmap(); });
    var buf = '';
    document.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var tag = e.target && e.target.tagName ? e.target.tagName : '';
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.target.isContentEditable) return;
        if (e.key && e.key.length === 1) {
            buf = (buf + e.key.toLowerCase()).slice(-10);
            if (buf.indexOf('starmap') >= 0 || buf.indexOf('xingtu') >= 0) { buf = ''; starmap(); }
        }
    });

    /* 3. 秘密终端：换一只看板娘 */
    var eggNext = document.getElementById('egg-next-model');
    if (eggNext) {
        eggNext.addEventListener('click', function () {
            if (!window.SiteLive2D || typeof window.SiteLive2D.nextModel !== 'function') {
                if (typeof window.eggToast === 'function') window.eggToast('小萤还在赶来的路上，稍等一下');
                return;
            }
            window.SiteLive2D.nextModel();
            var modal = document.getElementById('egg-modal');
            if (modal) modal.classList.remove('show');
        });
    }

    /* 4. 离开标签页时，小萤提着灯在标题里等你回来 */
    var baseTitle = document.title;
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            try {
                var p = JSON.parse(localStorage.getItem('site-prefs') || '{}');
                if (p && p.mascot === false) return;
            } catch (e) {}
            document.title = '小萤提着灯在等你回来 · 秋萤野马';
        } else {
            document.title = baseTitle;
        }
    });

    /* 5. 控制台签名：留给好奇翻开的开发者 */
    try {
        console.log(
            '%c秋萤野马 %c.io%c\n  愿每一次打开，都有一点点光。\n\n  ✦ 输入 firefly / yinghuo  唤醒一片萤火虫\n  ✦ 输入 starmap / xingtu   展开九宫格星图\n  ✦ 双击「网站列表」标题     也有同样的星图\n  ✦ 按 ?                     打开秘密终端\n  ✦ Ctrl / ⌘ + K            唤出快捷指令面板',
            'font-size:20px;font-weight:700;color:#ffd678;text-shadow:0 0 14px rgba(255,214,122,.65);letter-spacing:.08em',
            'font-size:12px;color:#8b7bf0;letter-spacing:.16em',
            'font-size:11px;color:#aeb4d6;line-height:1.75;padding-top:6px'
        );
    } catch (e) {}
})();

/* 6. 弹层打开时让看板娘自动让位（v6.6）：抽屉 / 设置盒 / 秘密终端 / 快捷指令打开时收起小萤，
      避免她盖在面板文字上；关闭后自动回来。用 MutationObserver 同步，不改动原有开关逻辑。 */
(function () {
    if (!document.body) return;
    var body = document.body, raf = 0;
    function sync() {
        raf = 0;
        var open = false;
        ['box', 'more', 'egg-modal', 'cmdk', 'pj-modal'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            if (el.classList.contains('show') || el.classList.contains('open') || getComputedStyle(el).display !== 'none') open = true;
        });
        if (body.classList.contains('overlay-open') !== open) body.classList.toggle('overlay-open', open);
    }
    function queue() { if (!raf) raf = requestAnimationFrame(sync); }
    try {
        new MutationObserver(queue).observe(body, { attributes: true, attributeFilter: ['style', 'class'], subtree: true });
    } catch (e) {}
    window.addEventListener('resize', queue, { passive: true });
    sync();
})();
