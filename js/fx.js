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
        { id: 'sakura', name: '樱粉' },
        { id: 'night', name: '暗夜紫' }
    ];
    function applyTheme(id) {
        if (id) document.documentElement.setAttribute('data-theme', id);
        else document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem('site-theme', id); } catch (e) {}
        /* 主题切换时短暂开启颜色过渡 */
        var root = document.documentElement;
        root.classList.add('theme-anim');
        clearTimeout(applyTheme._t);
        applyTheme._t = setTimeout(function () { root.classList.remove('theme-anim'); }, 700);
        /* 同步设置弹窗里的主题 chips */
        document.querySelectorAll('.theme-chip').forEach(function (chip) {
            chip.classList.toggle('active', (chip.getAttribute('data-theme-opt') || '') === (id || ''));
        });
    }
    window.__applyTheme = applyTheme;
    try {
        var savedTheme = localStorage.getItem('site-theme');
        if (savedTheme) applyTheme(savedTheme);
    } catch (e) {}
    /* 设置弹窗主题选择 */
    document.querySelectorAll('.theme-chip').forEach(function (chip) {
        chip.classList.toggle('active', (chip.getAttribute('data-theme-opt') || '') === (document.documentElement.getAttribute('data-theme') || ''));
        chip.addEventListener('click', function () {
            applyTheme(chip.getAttribute('data-theme-opt') || '');
        });
    });
    function cycleTheme() {
        var cur = document.documentElement.getAttribute('data-theme') || '';
        var idx = 0;
        for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === cur) idx = i;
        var next = THEMES[(idx + 1) % THEMES.length];
        applyTheme(next.id);
        eggToast('主题已切换 · ' + next.name);
    }

    /* ---------- background fireflies + meteors ---------- */
    var bgCanvas = document.getElementById('fx-canvas');
    var ctx = bgCanvas ? bgCanvas.getContext('2d') : null;
    var flies = [];
    var meteors = [];
    var nextMeteor = 0;
    var boost = 0;
    var pointer = { x: -999, y: -999 };
    var glowEl = document.getElementById('g-pointer-1');
    var glow = { x: -200, y: -200, tx: -200, ty: -200 };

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

    function spawnMeteor(now) {
        var w = window.innerWidth, h = window.innerHeight;
        var fromLeft = Math.random() > 0.55;
        var speed = rand(6.5, 11);
        var ang = fromLeft ? rand(0.32, 0.52) : Math.PI - rand(0.32, 0.52);
        meteors.push({
            x: fromLeft ? rand(-40, w * 0.45) : rand(w * 0.55, w + 40),
            y: rand(-30, h * 0.32),
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            len: rand(90, 170),
            life: 1,
            decay: rand(0.011, 0.018),
            width: rand(1.1, 2)
        });
        nextMeteor = now + rand(4200, 9800) - (boost > 0 ? 2400 : 0);
    }

    function drawMeteors(now, k) {
        if (now > nextMeteor) spawnMeteor(now);
        if (!meteors.length) return;
        var w = window.innerWidth, h = window.innerHeight;
        ctx.lineCap = 'round';
        for (var i = meteors.length - 1; i >= 0; i--) {
            var m = meteors[i];
            m.x += m.vx * k * 1.5;
            m.y += m.vy * k * 1.5;
            m.life -= m.decay * k;
            if (m.life <= 0 || m.x < -220 || m.x > w + 220 || m.y > h + 220) { meteors.splice(i, 1); continue; }
            var mag = Math.sqrt(m.vx * m.vx + m.vy * m.vy) || 1;
            var tx = m.x - (m.vx / mag) * m.len;
            var ty = m.y - (m.vy / mag) * m.len;
            var grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
            grad.addColorStop(0, 'rgba(255,244,214,' + (0.85 * m.life) + ')');
            grad.addColorStop(0.35, 'rgba(255,214,130,' + (0.35 * m.life) + ')');
            grad.addColorStop(1, 'rgba(255,214,130,0)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = m.width;
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            /* head glow */
            ctx.globalAlpha = 0.9 * m.life;
            ctx.fillStyle = '#fff6dc';
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.width * 1.1, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
    }

    function drawFlies(now, dt) {
        if (!ctx) return;
        var w = window.innerWidth, h = window.innerHeight;
        var k = Math.max(0.4, Math.min(2.2, dt / 33));
        ctx.clearRect(0, 0, w, h);
        var boosting = boost > 0;
        drawMeteors(now, k);
        for (var i = 0; i < flies.length; i++) {
            var f = flies[i];
            var step = (boosting ? 4.2 : 1) * k;
            f.x += f.vx * step;
            f.y += f.vy * step;
            f.phase += f.speed * (boosting ? 2.4 : 1) * k;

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
        if (!document.hidden && ts - lastFly > (isMobile ? 48 : 30)) {
            var dt = lastFly ? ts - lastFly : 33;
            lastFly = ts;
            drawFlies(ts, dt);
            if (glowEl && !isMobile) {
                glow.x += (glow.tx - glow.x) * 0.14;
                glow.y += (glow.ty - glow.y) * 0.14;
                glowEl.style.transform = 'translate3d(' + (glow.x - 23).toFixed(1) + 'px,' + (glow.y - 23).toFixed(1) + 'px,0)';
            }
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

    /* ---------- foreground sparks, ripples & fireworks ---------- */
    var spCanvas = document.getElementById('fx-spark');
    var sctx = spCanvas ? spCanvas.getContext('2d') : null;
    var sparks = [];
    var ripples = [];
    var sparkRunning = false;

    function sparkLoop() {
        if (!sctx) return;
        sctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        /* expanding click ripples */
        for (var r = ripples.length - 1; r >= 0; r--) {
            var rp = ripples[r];
            rp.r += (rp.max - rp.r) * 0.14 + 0.6;
            rp.life -= 0.035;
            if (rp.life <= 0) { ripples.splice(r, 1); continue; }
            sctx.globalAlpha = Math.max(0, rp.life);
            sctx.strokeStyle = rp.color;
            sctx.lineWidth = 1.6;
            sctx.beginPath();
            sctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
            sctx.stroke();
            if (rp.life > 0.55) {
                sctx.globalAlpha = (rp.life - 0.55) * 1.6;
                sctx.lineWidth = 1;
                sctx.beginPath();
                sctx.arc(rp.x, rp.y, rp.r * 0.55, 0, Math.PI * 2);
                sctx.stroke();
            }
        }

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
            if (p.rect) {
                /* 彩纸屑：旋转的小矩形，带一点横向摆动 */
                p.rot += p.vr;
                p.x += Math.sin(p.life * 0.09 + p.rot) * 0.6;
                sctx.save();
                sctx.translate(p.x, p.y);
                sctx.rotate(p.rot);
                sctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                sctx.restore();
            } else {
                sctx.beginPath();
                sctx.arc(p.x, p.y, Math.max(0.4, p.size * alpha), 0, Math.PI * 2);
                sctx.fill();
            }
        }
        sctx.globalAlpha = 1;
        if (sparks.length || ripples.length) {
            requestAnimationFrame(sparkLoop);
        } else {
            sparkRunning = false;
        }
    }

    function kickSparks() {
        if (!sparkRunning) {
            sparkRunning = true;
            requestAnimationFrame(sparkLoop);
        }
    }

    function addRipple(x, y, color) {
        if (!sctx || reduced) return;
        ripples.push({
            x: x, y: y,
            r: 1,
            max: rand(38, 62),
            life: 1,
            color: color || 'rgba(255,214,130,.9)'
        });
        kickSparks();
    }

    function addSparks(x, y, count, opts) {
        if (!sctx || !spCanvas) return;
        opts = opts || {};
        var colors = opts.colors || ['#ffd479', '#9bd7ff', '#ffffff', '#ffb86c', '#ff9fc4'];
        for (var i = 0; i < count; i++) {
            var ang = opts.angle != null ? opts.angle + rand(-0.5, 0.5) : rand(0, Math.PI * 2);
            var spd = rand(opts.minSpeed || 1.5, opts.maxSpeed || 6.5);
            var life = Math.round(rand(opts.minLife || 26, opts.maxLife || 58));
            var isRect = !!opts.rect;
            sparks.push({
                x: x, y: y,
                vx: Math.cos(ang) * spd * (isRect ? 1.8 : 1),
                vy: Math.sin(ang) * spd - (opts.lift || 0),
                gravity: opts.gravity != null ? opts.gravity : 0.045,
                size: rand(1.2, 3.2),
                color: colors[(Math.random() * colors.length) | 0],
                life: life, maxLife: life,
                rect: isRect,
                w: isRect ? rand(4, 7.5) : 0,
                h: isRect ? rand(2, 4) : 0,
                rot: isRect ? rand(0, Math.PI * 2) : 0,
                vr: isRect ? rand(-0.28, 0.28) : 0
            });
        }
        kickSparks();
    }
    window.addRipple = addRipple;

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
                addRipple(pt[0], pt[1], 'rgba(255,214,130,.7)');
            }, i * 260);
        });
        /* 彩纸屑从上方飘落 */
        [0, 220, 460].forEach(function (delay) {
            setTimeout(function () {
                addSparks(w * rand(0.25, 0.75), -12, 22, {
                    angle: Math.PI / 2, minSpeed: 0.8, maxSpeed: 2.6, minLife: 120, maxLife: 200,
                    gravity: 0.045, rect: true,
                    colors: ['#ffd479', '#9bd7ff', '#ff9fc4', '#b39dff', '#7ef0c4', '#ffffff']
                });
            }, delay);
        });
        eggToast('🎆 星夜烟花为你绽放');
    }
    window.celebrate = celebrate;

    function fireflyBoost(sec) {
        boost = (sec || 7) * 1000;
        document.body.classList.add('egg-fireflies');
        eggToast('✨ 萤火虫全都醒啦');
        nextMeteor = Math.min(nextMeteor, performance.now() + 300);
        clearTimeout(fireflyBoost._t);
        fireflyBoost._t = setTimeout(function () {
            boost = 0;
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

    /* ---------- click spark + ripple ---------- */
    document.addEventListener('pointerdown', function (e) {
        if (reduced) return;
        if (e.target.closest('input, textarea, select')) return;
        addRipple(e.clientX, e.clientY);
        addSparks(e.clientX, e.clientY, 8, { minSpeed: 0.6, maxSpeed: 3.4, minLife: 16, maxLife: 34, gravity: 0.03 });
    }, { passive: true });

    /* ---------- pointer parallax ---------- */
    var pxRaf = 0, rawX = 0, rawY = 0;
    function applyParallax() {
        pxRaf = 0;
        var nx = (rawX / window.innerWidth - 0.5) * 2;
        var ny = (rawY / window.innerHeight - 0.5) * 2;
        var root = document.documentElement.style;
        root.setProperty('--pgx', nx.toFixed(3));
        root.setProperty('--pgy', ny.toFixed(3));
    }
    document.addEventListener('pointermove', function (e) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        glow.tx = e.clientX;
        glow.ty = e.clientY;
        if (reduced || isMobile) return;
        rawX = e.clientX;
        rawY = e.clientY;
        if (pxRaf) return;
        pxRaf = requestAnimationFrame(applyParallax);
    }, { passive: true });

    /* ---------- stagger entrance (triggered when loading mask lifts) ---------- */
    var revealed = false;
    function staggerIn() {
        if (reduced) return;
        /* 只选首屏可见元素，避免抽屉内元素在展开时被延迟隐藏 */
        var items = $all('.main-img, #switchmore, #social, .main-right > .line, #hitokoto, #upWeather, #quick-links .link-card');
        items.forEach(function (el, i) {
            el.classList.add('stagger-in');
            el.style.animationDelay = (0.055 * i) + 's';
        });
    }
    function revealFx() {
        if (revealed) return;
        revealed = true;
        /* 等一帧，确保 loading 遮罩退场时动画正好开始 */
        requestAnimationFrame(function () { window.setTimeout(staggerIn, 140); });
    }
    window.__revealFx = revealFx;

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
                addRipple(r.left + r.width / 2, r.top + r.height / 2, 'rgba(255,159,196,.9)');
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

        if (!reduced && ctx) {
            sizeCanvas(bgCanvas, ctx);
            initFlies();
            nextMeteor = performance.now() + rand(1600, 3600);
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

        /* 兜底：若主脚本未及时触发揭示（异常情况），2.8s 后也播放入场 */
        window.setTimeout(revealFx, 2800);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initFx);
    } else {
        initFx();
    }
})();
