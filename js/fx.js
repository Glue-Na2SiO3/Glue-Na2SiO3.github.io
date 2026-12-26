/* fx.js - dynamic visual layer + hidden easter eggs (no dependency) */
(function () {
    'use strict';

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isMobile = /Mobile|Android|iPhone|iPad/i.test(navigator.userAgent);

    /* ---------- tiny helpers ---------- */
    function $(sel) { return document.querySelector(sel); }
    function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
    function rand(a, b) { return a + Math.random() * (b - a); }

    function eggToast(msg) {
        var el = document.getElementById('egg-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'egg-toast';
            el.className = 'egg-toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(el._timer);
        el._timer = setTimeout(function () { el.classList.remove('show'); }, 2800);
    }
    window.eggToast = eggToast;

    /* ---------- theme (triple click clock) ---------- */
    var THEMES = [
        { id: '', name: '暖金' },
        { id: 'ice', name: '冰蓝' },
        { id: 'sakura', name: '樱粉' }
    ];
    function applyTheme(id) {
        if (id) document.documentElement.setAttribute('data-theme', id);
        else document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem('site-theme', id); } catch (e) {}
    }
    try {
        var savedTheme = localStorage.getItem('site-theme');
        if (savedTheme) applyTheme(savedTheme);
    } catch (e) {}
    function cycleTheme() {
        var cur = document.documentElement.getAttribute('data-theme') || '';
        var idx = 0;
        for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === cur) idx = i;
        var next = THEMES[(idx + 1) % THEMES.length];
        applyTheme(next.id);
        eggToast('主题已切换 · ' + next.name);
    }

    /* ---------- background fireflies ---------- */
    var bgCanvas = document.getElementById('fx-canvas');
    var ctx = bgCanvas ? bgCanvas.getContext('2d') : null;
    var flies = [];
    var boost = 0;
    var pointer = { x: -999, y: -999 };

    function sizeCanvas(c, context) {
        if (!c || !context) return;
        var dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
        c.width = Math.floor(window.innerWidth * dpr);
        c.height = Math.floor(window.innerHeight * dpr);
        c.style.width = window.innerWidth + 'px';
        c.style.height = window.innerHeight + 'px';
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initFlies() {
        if (!ctx) return;
        var count = isMobile
            ? Math.max(14, Math.min(34, Math.floor(window.innerWidth * window.innerHeight / 34000)))
            : Math.max(26, Math.min(88, Math.floor(window.innerWidth * window.innerHeight / 17000)));
        flies = [];
        for (var i = 0; i < count; i++) {
            flies.push({
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
                vx: rand(-0.16, 0.16),
                vy: rand(-0.16, 0.16),
                r: rand(1.1, 2.8),
                phase: rand(0, Math.PI * 2),
                speed: rand(0.012, 0.03),
                hue: Math.random() > 0.72 ? 195 : 42
            });
        }
    }

    /* 离屏预渲染光晕，避免每帧每粒子新建径向渐变 */
    var glowSprites = {};
    function getGlowSprite(hue) {
        var key = String(hue);
        if (glowSprites[key]) return glowSprites[key];
        var col = hue === 42 ? '255,214,130' : '155,215,255';
        var size = 128;
        var cv = document.createElement('canvas');
        cv.width = cv.height = size;
        var g = cv.getContext('2d');
        var grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(' + col + ',0.85)');
        grad.addColorStop(0.35, 'rgba(' + col + ',0.28)');
        grad.addColorStop(1, 'rgba(' + col + ',0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        glowSprites[key] = cv;
        return cv;
    }

    function drawFlies() {
        if (!ctx) return;
        var w = window.innerWidth, h = window.innerHeight;
        ctx.clearRect(0, 0, w, h);
        var boosting = boost > 0;
        for (var i = 0; i < flies.length; i++) {
            var f = flies[i];
            f.x += f.vx * (boosting ? 4.2 : 1);
            f.y += f.vy * (boosting ? 4.2 : 1);
            f.phase += f.speed * (boosting ? 2.4 : 1);

            /* gentle drift around pointer */
            var dx = pointer.x - f.x, dy = pointer.y - f.y;
            var d2 = dx * dx + dy * dy;
            if (d2 < 26000 && d2 > 1) {
                var pull = (1 - d2 / 26000) * (boosting ? 0.09 : 0.035);
                f.vx += dx * pull * 0.002;
                f.vy += dy * pull * 0.002;
            }
            f.vx = Math.max(-0.6, Math.min(0.6, f.vx * 0.995));
            f.vy = Math.max(-0.6, Math.min(0.6, f.vy * 0.995));

            if (f.x < -30) f.x = w + 30; else if (f.x > w + 30) f.x = -30;
            if (f.y < -30) f.y = h + 30; else if (f.y > h + 30) f.y = -30;

            var glow = 0.32 + 0.42 * (0.5 + 0.5 * Math.sin(f.phase));
            var radius = f.r * (boosting ? 1.8 : 1) * (0.85 + 0.35 * Math.sin(f.phase));
            var size = radius * 13;
            ctx.globalAlpha = glow;
            ctx.drawImage(getGlowSprite(f.hue), f.x - size / 2, f.y - size / 2, size, size);
        }
        ctx.globalAlpha = 1;

        /* thin lines between nearby fireflies（移动端省略，降低开销） */
        if (isMobile) return;
        ctx.lineWidth = 0.6;
        for (var a = 0; a < flies.length; a++) {
            for (var b = a + 1; b < flies.length; b++) {
                var ax = flies[a].x - flies[b].x, ay = flies[a].y - flies[b].y;
                var dist = Math.sqrt(ax * ax + ay * ay);
                if (dist < 96) {
                    ctx.strokeStyle = 'rgba(255,225,170,' + ((1 - dist / 96) * 0.1) + ')';
                    ctx.beginPath();
                    ctx.moveTo(flies[a].x, flies[a].y);
                    ctx.lineTo(flies[b].x, flies[b].y);
                    ctx.stroke();
                }
            }
        }
    }

    var lastFly = 0, flyRaf = 0, flyRunning = false;
    function flyLoop(ts) {
        if (!flyRunning) return;
        if (!document.hidden && ts - lastFly > (isMobile ? 48 : 32)) {
            lastFly = ts;
            drawFlies();
        }
        flyRaf = requestAnimationFrame(flyLoop);
    }
    function startFlies() {
        if (!ctx || reduced || flyRunning) return;
        flyRunning = true;
        flyRaf = requestAnimationFrame(flyLoop);
    }
    function stopFlies() {
        flyRunning = false;
        if (flyRaf) cancelAnimationFrame(flyRaf);
        flyRaf = 0;
    }
    /* ---------- foreground sparks & fireworks ---------- */
    var spCanvas = document.getElementById('fx-spark');
    var sctx = spCanvas ? spCanvas.getContext('2d') : null;
    var sparks = [];
    var sparkRunning = false;

    function sparkLoop() {
        if (!sctx) return;
        sctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        for (var i = sparks.length - 1; i >= 0; i--) {
            var p = sparks[i];
            p.life -= 1;
            if (p.life <= 0) { sparks.splice(i, 1); continue; }
            p.vy += p.gravity;
            p.vx *= 0.985;
            p.vy *= 0.985;
            p.x += p.vx;
            p.y += p.vy;
            var alpha = Math.max(0, p.life / p.maxLife);
            sctx.globalAlpha = alpha;
            sctx.fillStyle = p.color;
            sctx.beginPath();
            sctx.arc(p.x, p.y, Math.max(0.4, p.size * alpha), 0, Math.PI * 2);
            sctx.fill();
        }
        sctx.globalAlpha = 1;
        if (sparks.length) {
            requestAnimationFrame(sparkLoop);
        } else {
            sparkRunning = false;
        }
    }

    function addSparks(x, y, count, opts) {
        if (!sctx || !spCanvas) return;
        opts = opts || {};
        var colors = opts.colors || ['#ffd479', '#9bd7ff', '#ffffff', '#ffb86c', '#ff9fc4'];
        for (var i = 0; i < count; i++) {
            var ang = opts.angle != null ? opts.angle + rand(-0.5, 0.5) : rand(0, Math.PI * 2);
            var spd = rand(opts.minSpeed || 1.5, opts.maxSpeed || 6.5);
            var life = Math.round(rand(opts.minLife || 26, opts.maxLife || 58));
            sparks.push({
                x: x, y: y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - (opts.lift || 0),
                gravity: opts.gravity != null ? opts.gravity : 0.045,
                size: rand(1.2, 3.2),
                color: colors[(Math.random() * colors.length) | 0],
                life: life, maxLife: life
            });
        }
        if (!sparkRunning) {
            sparkRunning = true;
            requestAnimationFrame(sparkLoop);
        }
    }

    function celebrate() {
        if (reduced) { eggToast('✦ 星夜烟花 ✦'); return; }
        var w = window.innerWidth, h = window.innerHeight;
        var spots = [
            [w * 0.28, h * 0.28], [w * 0.52, h * 0.2], [w * 0.74, h * 0.32],
            [w * 0.4, h * 0.44], [w * 0.66, h * 0.48]
        ];
        spots.forEach(function (pt, i) {
            setTimeout(function () {
                addSparks(pt[0], pt[1], 34, { minSpeed: 2, maxSpeed: 8.5, minLife: 40, maxLife: 82, gravity: 0.05, lift: 1.2 });
                addSparks(pt[0], pt[1], 14, { minSpeed: 0.8, maxSpeed: 3, minLife: 50, maxLife: 90, gravity: 0.035 });
            }, i * 260);
        });
        eggToast('🎆 星夜烟花为你绽放');
    }
    window.celebrate = celebrate;

    function fireflyBoost(sec) {
        boost = (sec || 7) * 1000;
        document.body.classList.add('egg-fireflies');
        eggToast('✨ 萤火虫全都醒啦');
        clearTimeout(fireflyBoost._t);
        fireflyBoost._t = setTimeout(function () {
            document.body.classList.remove('egg-fireflies');
        }, (sec || 7) * 1000);
    }
    window.fireflyBoost = fireflyBoost;
    /* ---------- card spotlight + tilt ---------- */
    function bindCard(el) {
        if (el._fxBound) return;
        el._fxBound = true;
        var tilt = el.matches('#quick-links .link-card, #hitokoto, #upWeather, #switchmore');
        el.addEventListener('mousemove', function (e) {
            var r = el.getBoundingClientRect();
            var px = (e.clientX - r.left) / r.width;
            var py = (e.clientY - r.top) / r.height;
            el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
            el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
            if (tilt && !reduced && !isMobile) {
                var ry = (px - 0.5) * 9;
                var rx = (0.5 - py) * 7;
                el.style.transform = 'perspective(760px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-4px)';
            }
        });
        el.addEventListener('mouseleave', function () {
            if (tilt) el.style.transform = '';
        });
    }
    function bindCards() {
        $all('.cards').forEach(bindCard);
    }

    /* ---------- click spark ---------- */
    document.addEventListener('pointerdown', function (e) {
        if (reduced) return;
        if (e.target.closest('input, textarea, select')) return;
        addSparks(e.clientX, e.clientY, 7, { minSpeed: 0.6, maxSpeed: 3.2, minLife: 16, maxLife: 32, gravity: 0.03 });
    }, { passive: true });

    /* ---------- stagger entrance ---------- */
    function staggerIn() {
        if (reduced) return;
        var items = $all('.main-img, #switchmore, #social, .line, #hitokoto, #upWeather, #quick-links .link-card');
        items.forEach(function (el, i) {
            el.classList.add('stagger-in');
            el.style.animationDelay = (0.06 * i) + 's';
        });
    }

    /* ---------- easter egg 1: konami code -> fireworks ---------- */
    var KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    var konamiPos = 0;
    function checkKonami(key) {
        if (key === KONAMI[konamiPos]) {
            konamiPos++;
            if (konamiPos === KONAMI.length) {
                konamiPos = 0;
                celebrate();
                fireflyBoost(6);
            }
        } else {
            konamiPos = (key === KONAMI[0]) ? 1 : 0;
        }
    }

    /* ---------- easter egg 2: 5 quick clicks on avatar ---------- */
    var avatarClicks = [];
    function bindAvatarEgg() {
        var img = document.getElementById('logo-img');
        if (!img) return;
        img.addEventListener('click', function () {
            var now = Date.now();
            avatarClicks.push(now);
            avatarClicks = avatarClicks.filter(function (t) { return now - t < 2200; });
            if (avatarClicks.length >= 5) {
                avatarClicks = [];
                img.classList.add('egg-spin');
                setTimeout(function () { img.classList.remove('egg-spin'); }, 1200);
                var r = img.getBoundingClientRect();
                addSparks(r.left + r.width / 2, r.top + r.height / 2, 40, {
                    minSpeed: 1.5, maxSpeed: 6, minLife: 36, maxLife: 70, gravity: -0.02,
                    colors: ['#ff9fc4', '#ffd479', '#ffffff']
                });
                eggToast('原来你也在这里 ✨');
            }
        });
    }

    /* ---------- easter egg 3: triple click clock -> switch theme ---------- */
    var clockClicks = [];
    function bindClockEgg() {
        var clock = document.querySelector('.timeshow');
        if (!clock) return;
        clock.addEventListener('click', function (e) {
            e.stopPropagation();
            var now = Date.now();
            clockClicks.push(now);
            clockClicks = clockClicks.filter(function (t) { return now - t < 1400; });
            if (clockClicks.length >= 3) {
                clockClicks = [];
                cycleTheme();
                var tt = document.querySelector('.time-text');
                if (tt && !reduced) {
                    tt.classList.add('egg-flip');
                    setTimeout(function () { tt.classList.remove('egg-flip'); }, 1000);
                }
            }
        });
    }
    /* ---------- easter egg 4: type "firefly" / "yinghuo" ---------- */
    var wordBuf = '';
    function onKeyDown(e) {
        var tag = e.target && e.target.tagName ? e.target.tagName : '';
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.target.isContentEditable) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        if (e.key === '?') { openEggModal(); return; }
        if (e.key === 'Escape') { closeEggModal(); return; }
        if (e.key.length === 1) {
            wordBuf = (wordBuf + e.key.toLowerCase()).slice(-12);
            if (wordBuf.indexOf('firefly') >= 0 || wordBuf.indexOf('yinghuo') >= 0) {
                wordBuf = '';
                fireflyBoost(9);
                return;
            }
        }
        checkKonami(e.key);
    }

    /* ---------- easter egg 5: 5 clicks on footer -> secret panel ---------- */
    var footerClicks = [];
    function bindFooterEgg() {
        var el = document.getElementById('power-text');
        if (!el) return;
        el.addEventListener('click', function () {
            var now = Date.now();
            footerClicks.push(now);
            footerClicks = footerClicks.filter(function (t) { return now - t < 3600; });
            if (footerClicks.length >= 5) {
                footerClicks = [];
                openEggModal();
                fireflyBoost(4);
            }
        });
    }

    function openEggModal() {
        var m = document.getElementById('egg-modal');
        if (m) m.classList.add('show');
    }
    function closeEggModal() {
        var m = document.getElementById('egg-modal');
        if (m) m.classList.remove('show');
    }

    /* ---------- init ---------- */
    function initFx() {
        bindCards();
        bindAvatarEgg();
        bindClockEgg();
        bindFooterEgg();
        document.addEventListener('keydown', onKeyDown);

        var modal = document.getElementById('egg-modal');
        if (modal) {
            modal.addEventListener('click', function (e) {
                if (e.target === modal) closeEggModal();
            });
            // 隐藏深链：?egg=1 直接打开秘密面板
            if (/(?:^|[?&])egg=1(?:&|$)/.test(location.search)) {
                setTimeout(openEggModal, 600);
            }
        }
        var closeBtn = document.getElementById('egg-close');
        if (closeBtn) closeBtn.addEventListener('click', closeEggModal);
        var fireBtn = document.getElementById('egg-fireworks');
        if (fireBtn) fireBtn.addEventListener('click', function () { celebrate(); closeEggModal(); });
        var flyBtn = document.getElementById('egg-fireflies');
        if (flyBtn) flyBtn.addEventListener('click', function () { fireflyBoost(9); closeEggModal(); });

        document.addEventListener('pointermove', function (e) {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
        }, { passive: true });

        if (!reduced && ctx) {
            sizeCanvas(bgCanvas, ctx);
            initFlies();
            startFlies();
            document.addEventListener('visibilitychange', function () {
                if (document.hidden) stopFlies();
                else startFlies();
            });
        }
        if (sctx) sizeCanvas(spCanvas, sctx);

        window.addEventListener('resize', function () {
            if (ctx) { sizeCanvas(bgCanvas, ctx); initFlies(); }
            if (sctx) sizeCanvas(spCanvas, sctx);
        });

        /* stagger reveal after the loading mask fades */
        window.setTimeout(staggerIn, 500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initFx);
    } else {
        initFx();
    }
})();
