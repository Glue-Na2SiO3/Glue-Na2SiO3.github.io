/* swipe.js - 手机端左右滑动切换页面（首页 ⇄ 项目展厅 ⇄ 时光相册 ⇄ 百宝箱） */
(function () {
    'use strict';
    if (!/Mobile|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return;

    var BASE = location.pathname.indexOf('/baibaoxiang/') >= 0 ? '../' : './';
    var PAGES = [BASE + 'index.html', BASE + 'projects.html', BASE + 'photos.html', BASE + 'baibaoxiang/index.html'];
    var NAMES = ['首页', 'GitHub 项目展厅', '时光相册', '百宝箱'];

    var name = location.pathname.split('/').pop() || 'index.html';
    var current = 0;
    if (name === 'projects.html') current = 1;
    else if (name === 'photos.html') current = 2;
    else if (location.pathname.indexOf('/baibaoxiang/') >= 0) current = 3;

    function blocked(target) {
        if (!target || !target.closest) return false;
        if (target.closest('input, textarea, select, .aplayer, .mlp-list, #pj-modal, #box, #more, .egg-modal, .lightbox, .mascot')) return true;
        var box = document.getElementById('box');
        if (box && getComputedStyle(box).display !== 'none') return true;
        var c = document.getElementById('container');
        if (c && c.classList.contains('mores')) return true;
        var egg = document.getElementById('egg-modal');
        if (egg && egg.classList.contains('show')) return true;
        return false;
    }

    var sx = 0, sy = 0, tracking = false, fired = false;

    document.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) return;
        if (blocked(e.target)) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        tracking = true;
        fired = false;
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
        if (!tracking) return;
        var dx = e.touches[0].clientX - sx;
        var dy = e.touches[0].clientY - sy;
        if (Math.abs(dx) > 30 && Math.abs(dy) < 60) fired = true;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
        if (!tracking) return;
        tracking = false;
        if (!e.changedTouches || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - sx;
        var dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 72 || Math.abs(dy) > 56) return;
        var dir = dx < 0 ? 1 : -1;
        var next = current + dir;
        if (next < 0 || next >= PAGES.length) {
            if (typeof iziToast !== 'undefined' && iziToast.show) {
                iziToast.show({ timeout: 1400, icon: false, message: dir > 0 ? '已经是最后一个页面啦' : '已经是第一个页面啦' });
            }
            return;
        }
        go(PAGES[next], NAMES[next], dir);
    }, { passive: true });

    function go(url, label, dir) {
        var root = document.documentElement;
        root.style.transition = 'opacity .22s ease, transform .22s ease';
        root.style.opacity = '0';
        root.style.transform = dir > 0 ? 'translateX(-26px)' : 'translateX(26px)';
        try { sessionStorage.setItem('site-swipe-hint', label); } catch (e) {}
        setTimeout(function () { location.href = url; }, 200);
    }

    /* 到达新页面后给一句轻提示，并复位过渡状态 */
    try {
        var hint = sessionStorage.getItem('site-swipe-hint');
        if (hint) {
            sessionStorage.removeItem('site-swipe-hint');
            document.documentElement.style.opacity = '1';
            document.documentElement.style.transform = 'none';
            setTimeout(function () {
                if (typeof iziToast !== 'undefined' && iziToast.show) {
                    iziToast.show({ timeout: 1600, icon: false, message: '滑动来到 · ' + hint });
                }
            }, 900);
        }
    } catch (e) {}

    /* 页面从 bfcache 恢复时复位透明度 */
    window.addEventListener('pageshow', function () {
        document.documentElement.style.opacity = '1';
        document.documentElement.style.transform = 'none';
    });
})();
