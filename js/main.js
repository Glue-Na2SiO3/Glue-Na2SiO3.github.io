if (typeof iziToast !== 'undefined') {
    iziToast.settings({
        timeout: 10000,
        progressBar: false,
        close: false,
        closeOnEscape: true,
        position: 'topCenter',
        transitionIn: 'bounceInDown',
        transitionOut: 'flipOutX',
        displayMode: 'replace',
        layout: '1',
        backgroundColor: '#00000055',
        titleColor: '#efefef',
        messageColor: '#efefef',
        icon: 'Fontawesome',
        iconColor: '#efefef',
    });
}

/* 鼠标样式 */
const body = document.querySelector("body");
const element = document.getElementById("g-pointer-1");
const element2 = document.getElementById("g-pointer-2");
const halfAlementWidth2 = element2 ? element2.offsetWidth / 2 : 0;

function setPosition(x, y) {
    if (!element2) return;
    element2.style.transform = `translate(${x - halfAlementWidth2 + 1}px, ${y - halfAlementWidth2 + 1}px)`;
}

var pointerRaf = 0, pointerX = 0, pointerY = 0;
body.addEventListener('mousemove', function (e) {
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (pointerRaf) return;
    pointerRaf = window.requestAnimationFrame(function () {
        pointerRaf = 0;
        setPosition(pointerX, pointerY);
    });
}, { passive: true });

if (navigator.userAgent.indexOf('Mobile') > 0) {
    $('#g-pointer-2').css('display', 'none');
}

/* 揭幕：不等待所有外链资源，load 或 2.2s 先到者触发，避免长期停在加载页 */
var siteRevealed = false;
function revealSite() {
    if (siteRevealed) return;
    siteRevealed = true;
    $('#loading-box').attr('class', 'loaded');
    $('#bg').css('cssText', 'transform: scale(1);filter: blur(0px);transition: ease 1.5s;');
    $('.cover').css('cssText', 'opacity: 1;transition: ease 1.5s;');
    $('#section').css('cssText', 'transform: scale(1) !important;opacity: 1 !important;filter: blur(0px) !important');

    /* 通知动态层播放交错入场，与遮罩退场同步 */
    if (typeof window.__revealFx === 'function') window.__revealFx();

    setTimeout(function () {
        if (typeof hello === 'undefined' || typeof iziToast === 'undefined') return;
        iziToast.show({ timeout: 2500, icon: false, title: hello, message: '欢迎来到我的主页' });
    }, 1300);

    // 统计脚本移出关键路径，空闲后再加载
    var loadAnalytics = function () {
        if (window.__laLoaded) return;
        window.__laLoaded = true;
        var s = document.createElement('script');
        s.src = './js/51LA.js';
        s.async = true;
        document.body.appendChild(s);
    };
    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(loadAnalytics, { timeout: 4500 });
    } else {
        setTimeout(loadAnalytics, 2600);
    }

    // 空闲时预加载音乐播放器，首屏不为其付费；用户悬停/点击则立即加载
    setTimeout(function () { ensureMusic(); }, 3200);

    runApiChecks();
    if (location.search.includes('panel=more') || location.hash === '#more') {
        setTimeout(function () { $('#switchmore').trigger('click'); }, 360);
    }
}
window.addEventListener('load', revealSite, false);
/* 兜底：外链较慢时也别让用户盯着加载页 */
setTimeout(revealSite, 2200);

setTimeout(function () {
    $('#loading-text').html('字体及文件加载可能需要一定时间');
}, 3000);

/* 火狐浏览器独立样式 */
if (navigator.userAgent.indexOf('Firefox') > 0) {
    var head = document.getElementsByTagName('head')[0];
    var link = document.createElement('link');
    link.href = './css/firefox.css';
    link.rel = 'stylesheet';
    link.type = 'text/css';
    head.appendChild(link);
}

/* 通用带超时的 fetch */
function fetchWithTimeout(url, timeoutMs, init) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 8000);
    return fetch(url, Object.assign({ signal: controller.signal }, init || {})).finally(() => clearTimeout(timer));
}

/* ---------- 一言 / 诗词 / 每日格言 三源切换 ---------- */
const DAILY_QUOTES = [
    ['我们终其一生探讨的不过也就三个字，“那咋了”。', '网络'],
    ['热爱可抵岁月漫长，温柔可挡艰难时光。', '佚名'],
    ['慢慢来，比较快。', '民间谚语'],
    ['星光不问赶路人，时光不负有心人。', '佚名'],
    ['种一棵树最好的时间是十年前，其次是现在。', '丹比萨·莫约'],
    ['生活明朗，万物可爱，人间值得，未来可期。', '佚名'],
    ['保持热爱，奔赴山海。', '佚名'],
    ['你走过的每一步，都算数。', '佚名'],
    ['心之所向，素履以往；生如逆旅，一苇以航。', '七堇年'],
    ['愿你眼里有光，心中有海，目之所及皆是璀璨。', '佚名']
];
const LOCAL_POEMS = [
    ['石溪久住思端午，馆驿楼前看发机。', '卢肇《竞渡诗》'],
    ['人生若只如初见，何事秋风悲画扇。', '纳兰性德《木兰花令》'],
    ['山重水复疑无路，柳暗花明又一村。', '陆游《游山西村》'],
    ['长风破浪会有时，直挂云帆济沧海。', '李白《行路难》']
];
const LOCAL_HITOKOTO = [
    ['每一个人都应该明确自己的方向和位置。', '無名'],
    ['万物皆有裂痕，那是光照进来的地方。', '莱昂纳德·科恩'],
    ['保持热爱，奔赴山海。', '佚名']
];

let quoteMode = 'hitokoto';
let dailyOffset = 0;

function renderQuote(text, from) {
    const $wrap = $('.hitokoto-all');
    $wrap.removeClass('quote-swap');
    if ($wrap[0]) void $wrap[0].offsetWidth;
    $('#hitokoto_text').text(text);
    $('#from_text').text(from || '無名');
    $wrap.addClass('quote-swap');
}

function getDailyQuote(offset) {
    const now = new Date();
    const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    const item = DAILY_QUOTES[(day + (offset || 0) + DAILY_QUOTES.length * 10) % DAILY_QUOTES.length];
    return { text: item[0], from: item[1] };
}

function loadHitokotoApi() {
    return fetchWithTimeout('https://v1.hitokoto.cn/?max_length=34&encode=json', 7000)
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(data => {
            if (!data || !data.hitokoto) throw new Error('empty hitokoto');
            renderQuote(data.hitokoto, data.from || '無名');
        });
}

function loadPoetryApi() {
    return fetchWithTimeout('https://v1.jinrishici.com/all.json', 7000)
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(data => {
            if (!data || !data.content) throw new Error('empty poetry');
            const origin = data.origin ? '《' + String(data.origin).split(/[\/·]/)[0].trim() + '》' : '';
            renderQuote(data.content, (data.author || '今日诗词') + origin);
        });
}

/* 从本地备用池取一条与当前展示不同的文案，避免回退时看起来"没切换" */
function pickLocalQuote(pool, exclude) {
    if (!pool || !pool.length) return ['暂无文案', '本地'];
    let p = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 6 && exclude && p[0] === exclude; i++) {
        p = pool[Math.floor(Math.random() * pool.length)];
    }
    return p;
}
function currentQuoteText() {
    const el = document.getElementById('hitokoto_text');
    return el ? el.textContent.trim() : '';
}
function loadQuote(mode) {
    quoteMode = mode || quoteMode;
    if (quoteMode === 'daily') {
        const q = getDailyQuote(dailyOffset);
        renderQuote(q.text, q.from);
        return Promise.resolve();
    }
    if (quoteMode === 'poetry') {
        return loadPoetryApi().catch(() => {
            const p = pickLocalQuote(LOCAL_POEMS, currentQuoteText());
            renderQuote(p[0], p[1]);
        });
    }
    return loadHitokotoApi().catch(loadPoetryApi).catch(() => {
        const h = pickLocalQuote(LOCAL_HITOKOTO, currentQuoteText());
        renderQuote(h[0], h[1]);
    });
}
loadQuote('hitokoto');

/* 切换标签 */
$('#hitokoto').on('click', '.quote-tab', function (e) {
    e.stopPropagation();
    const mode = $(this).data('quote');
    $('.quote-tab').removeClass('active');
    $(this).addClass('active');
    dailyOffset = 0;
    loadQuote(mode);
});

var times = 0;
$('#hitokoto').on('click', function (e) {
    if ($(e.target).closest('#open-music, .quote-tab, .quote-tools, .quote-back, #music-list-toggle').length) return;
    if (times === 0) {
        times = 1;
        setTimeout(() => { times = 0; }, 800);
        if (quoteMode === 'daily') { dailyOffset += 1; loadQuote('daily'); }
        else loadQuote(quoteMode);
    } else {
        if (typeof iziToast !== 'undefined') {
            iziToast.show({ timeout: 1000, icon: 'fa-solid fa-circle-exclamation', message: '你点太快了吧' });
        }
    }
});

/* 音乐：按需加载电台脚本 music.js，避免首屏阻塞；曲库来自公开云端接口，站内直接播放 */
var musicLoader = { state: 'idle', cbs: [] };
function ensureMusic(cb) {
    if (typeof cb === 'function') musicLoader.cbs.push(cb);
    if (musicLoader.state === 'ready') {
        musicLoader.cbs.splice(0).forEach(function (fn) { try { fn(); } catch (e) {} });
        return;
    }
    if (musicLoader.state === 'loading') return;
    musicLoader.state = 'loading';
    var m = document.createElement('script');
    m.src = './js/music.js';
    m.onerror = function () {
        musicLoader.state = 'idle';
        if ($('#music').is(':visible') && $('#music-name').text() === '曲库加载中…') {
            $('#music-name').text('播放器加载失败，点击重试');
        }
    };
    m.onload = function () {
        musicLoader.state = 'ready';
        musicLoader.cbs.splice(0).forEach(function (fn) { try { fn(); } catch (e) {} });
    };
    document.body.appendChild(m);
}

/* 音乐入口：悬停即预载，点击立刻切到播放器面板 */
$('#hitokoto').on('mouseenter', function () { ensureMusic(); })
    .on('mouseleave', function () { $('#open-music').css('display', 'none'); })
    .on('click', '#open-music', function (e) {
        e.stopPropagation();
        $('#hitokoto').css('display', 'none');
        $('#music').css('display', 'flex');
        /* 手机端从磁贴打开时，把滚动区归零让播放器卡片完整露头（scrollIntoView 会被容器自身偏移带偏，标题少一截） */
        if (window.innerWidth <= 720) {
            var rowEl = document.getElementById('row');
            if (rowEl) {
                try { rowEl.scrollTo({ top: 0, behavior: 'auto' }); } catch (x) { rowEl.scrollTop = 0; }
            }
            try { window.scrollTo(0, 0); } catch (x) {}
        }
        if (musicLoader.state !== 'ready') {
            $('#music-name').text('曲库加载中…');
            ensureMusic(function () {
                if ($('#music-name').text() === '曲库加载中…') $('#music-name').text('未播放音乐');
            });
        } else {
            ensureMusic();
        }
    });
$('#music-open').on('click', function () { ensureMusic(); });
$('#hitokoto').hover(function () { $('#open-music').css('display', 'flex'); });

/* 天气：免密钥 Open-Meteo，IP 定位使用 ipinfo.io */
const WMO_WEATHER = {
    0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '冻雾',
    51: '毛毛雨', 53: '小雨', 55: '中雨', 56: '冻雨', 57: '冻雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '阵雨', 81: '阵雨', 82: '强阵雨', 85: '阵雪', 86: '强阵雪',
    95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '强雷雨'
};

function weatherIcon(code) {
    if (code === 0) return 'fa-sun';
    if (code <= 2) return 'fa-cloud-sun';
    if (code === 3) return 'fa-cloud';
    if (code <= 48) return 'fa-smog';
    if (code <= 67) return 'fa-cloud-rain';
    if (code <= 77) return 'fa-snowflake';
    if (code <= 82) return 'fa-cloud-showers-heavy';
    if (code <= 86) return 'fa-snowflake';
    return 'fa-bolt';
}

function renderWeather(city, data) {
    const cur = data && data.current;
    if (!cur) throw new Error('天气数据为空');
    $('#upWeather').removeClass('wea-fail');
    $('#city_text').text(city);
    $('#wea_icon').attr('class', 'fa-solid ' + weatherIcon(cur.weather_code));
    $('#wea_text').text(WMO_WEATHER[cur.weather_code] || '天气良好');
    $('#tem_text').text(cur.temperature_2m + '°C ');
    $('#win_text').text('风速 ');
    $('#win_speed').text(cur.wind_speed_10m + ' km/h');

    /* 体感 / 湿度 / 风力的细节补充 */
    var extra = [];
    if (cur.apparent_temperature != null) extra.push('<span><i class="fa-solid fa-temperature-half"></i>体感 ' + Math.round(cur.apparent_temperature) + '°</span>');
    if (cur.relative_humidity_2m != null) extra.push('<span><i class="fa-solid fa-droplet"></i>湿度 ' + cur.relative_humidity_2m + '%</span>');
    if (cur.wind_speed_10m != null) extra.push('<span><i class="fa-solid fa-wind"></i>风 ' + Math.round(cur.wind_speed_10m) + ' km/h</span>');
    $('#wea-extra').html(extra.join(''));

    /* 未来三日预报 */
    var daily = data && data.daily;
    if (daily && Array.isArray(daily.time) && daily.time.length) {
        var names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        var cells = [];
        for (var i = 0; i < Math.min(3, daily.time.length); i++) {
            var d = new Date(String(daily.time[i]).replace(/-/g, '/'));
            var label = i === 0 ? '今天' : (isNaN(d.getTime()) ? '明天' : names[d.getDay()]);
            var code = Array.isArray(daily.weather_code) ? daily.weather_code[i] : cur.weather_code;
            var hi = Array.isArray(daily.temperature_2m_max) ? Math.round(daily.temperature_2m_max[i]) : '--';
            var lo = Array.isArray(daily.temperature_2m_min) ? Math.round(daily.temperature_2m_min[i]) : '--';
            cells.push('<div class="wf-day"><b>' + label + '</b><i class="fa-solid ' + weatherIcon(code) + '"></i><em>' + hi + '°<small>' + lo + '°</small></em></div>');
        }
        $('#wea-forecast').html(cells.join(''));
    }

    /* 通知 v6 氛围层：天气种类 / 昼夜 / 温度（同时缓存一份，避免脚本晚到时错过事件） */
    try {
        var weatherDetail = {
            code: cur.weather_code,
            isDay: cur.is_day !== 0,
            temp: cur.temperature_2m,
            city: city,
            text: WMO_WEATHER[cur.weather_code] || ''
        };
        window.__lastWeather = weatherDetail;
        document.dispatchEvent(new CustomEvent('site:weather', { detail: weatherDetail }));
    } catch (e) {}
}

function fetchWeatherByCoords(city, lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m,apparent_temperature,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto`;
    return fetchWithTimeout(url, 8000).then(r => {
        if (!r.ok) throw new Error('天气接口返回 ' + r.status);
        return r.json();
    }).then(data => renderWeather(city, data));
}

const CITY_CN = {
    "Xi’an": "西安", "Xi'an": "西安", "Xian": "西安",
    "Beijing": "北京", "Shanghai": "上海", "Guangzhou": "广州",
    "Shenzhen": "深圳", "Chengdu": "成都", "Hangzhou": "杭州",
    "Nanjing": "南京", "Wuhan": "武汉", "Chongqing": "重庆",
    "Tianjin": "天津", "Suzhou": "苏州"
};

function getWeather() {
    $('#upWeather').removeClass('wea-fail');
    $('#wea_text').text('加载中');
    $('#wea_icon').attr('class', 'fa-solid fa-location-dot');
    var ok = false;

    /* 先并行请求默认城市，保证天气几乎瞬时可见 */
    var defaultReq = fetchWeatherByCoords('西安', 34.34, 108.94)
        .then(function () { ok = true; })
        .catch(function () {});

    /* IP 定位成功且不在西安时，再用真实坐标刷新 */
    var geoReq = fetchWithTimeout('https://ipinfo.io/json', 5000)
        .then(function (r) { if (!r.ok) throw new Error('geo HTTP ' + r.status); return r.json(); })
        .then(function (loc) {
            if (!loc || !loc.loc) throw new Error('定位数据为空');
            var parts = String(loc.loc).split(',');
            var lat = parseFloat(parts[0]);
            var lon = parseFloat(parts[1]);
            if (!isFinite(lat) || !isFinite(lon)) throw new Error('坐标无效');
            if (Math.abs(lat - 34.34) < 0.6 && Math.abs(lon - 108.94) < 0.6) return;
            var rawCity = (loc.city || '西安').replace(/市$/, '');
            var city = CITY_CN[rawCity] || rawCity;
            return fetchWeatherByCoords(city, lat, lon).then(function () { ok = true; });
        })
        .catch(function () {});

    Promise.all([defaultReq, geoReq]).then(function () {
        if (ok) return;
        $('#city_text').text('西安');
        $('#wea_text').text('暂时无法获取');
        $('#wea_icon').attr('class', 'fa-solid fa-cloud');
        $('#tem_text').text('');
        $('#win_text').text('');
        $('#win_speed').text('');
        $('#wea-extra').html('');
        $('#wea-forecast').html('');
        /* 卡片进入「天气失联」态：CSS 会用一行可点的空态占位补齐版心 */
        $('#upWeather').addClass('wea-fail');
    });
}
getWeather();

var wea = 0;
$('#upWeather').on('click', function () {
    if (wea === 0) {
        wea = 1;
        setTimeout(() => { wea = 0; }, 60000);
        getWeather();
        iziToast.show({ timeout: 1800, icon: 'fa-solid fa-cloud-sun', message: '正在更新实时天气' });
    } else {
        iziToast.show({ timeout: 1000, icon: 'fa-solid fa-circle-exclamation', message: '请稍后再更新哦' });
    }
});

/* 获取时间 */
var t = null;
function time() {
    clearTimeout(t);
    var dt = new Date();
    var y = dt.getFullYear();
    var mm = dt.getMonth() + 1;
    var d = dt.getDate();
    var weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    var h = String(dt.getHours()).padStart(2, '0');
    var m = String(dt.getMinutes()).padStart(2, '0');
    var s = String(dt.getSeconds()).padStart(2, '0');
    $('#time').html(y + '&nbsp;年&nbsp;' + mm + '&nbsp;月&nbsp;' + d + '&nbsp;日&nbsp;' +
        "<span class='weekday'>" + weekday[dt.getDay()] + '</span><br>' +
        "<span class='time-text'>" + h + ':' + m + ':' + s + '</span>');
    t = setTimeout(time, 1000);
}
time();

/* 问候语随时段变化 */
function updateGreeting() {
    var h = new Date().getHours();
    var g = '夜深了';
    if (h < 6) g = '凌晨好';
    else if (h < 9) g = '早上好';
    else if (h < 12) g = '上午好';
    else if (h < 14) g = '中午好';
    else if (h < 17) g = '下午好';
    else if (h < 19) g = '傍晚好';
    else if (h < 23) g = '晚上好';
    $('#greeting').text(g + ' · 21 世纪小站');
}
updateGreeting();
setInterval(updateGreeting, 60000);

/* 链接提示文字 */
const LINK_TIPS = {
    github: '去 GitHub 看看',
    weixin: '通过微信文件传输助手联系',
    email: '来封 Email',
    bilibili: '来 B 站看看 ~',
    telegram: '看看我的开源项目'
};
$('#social').hover(function () {
    $('#social').addClass('hovered');
    $('#link-text').css('display', 'block');
}, function () {
    $('#social').removeClass('hovered');
    $('#link-text').css('display', 'none');
});
Object.keys(LINK_TIPS).forEach(function (id) {
    $('#' + id).mouseover(function () { $('#link-text').text(LINK_TIPS[id]); })
        .mouseout(function () { $('#link-text').text('通过这里联系我'); });
});

/* 国家纪念日自动变灰 */
var myDate = new Date();
var mon = myDate.getMonth() + 1;
var date = myDate.getDate();
var days = ['4.4', '5.12', '7.7', '9.9', '9.18', '12.13'];
for (var day of days) {
    var d = day.split('.');
    if (mon == d[0] && date == d[1]) {
        const style = document.createElement('style');
        style.textContent = 'html{filter:grayscale(100%);-webkit-filter:grayscale(100%)}';
        document.head.appendChild(style);
        $('#change').text('Silence in silence');
        $('#change1').text('今天是中国国家纪念日，全站已切换为黑白模式');
        window.addEventListener('load', function () {
            iziToast.show({ timeout: 10000, icon: 'fa-solid fa-clock', message: '今天是中国国家纪念日' });
        }, false);
    }
}

/* 更多页面切换 */
var shoemore = false;
$('#switchmore').on('click', function () {
    shoemore = !shoemore;
    if (shoemore) {
        /* 桌面与移动端统一：点击简介卡片展开「更多」抽屉 */
        $('#container').attr('class', 'container mores');
        $('#change').text('Oops !');
        $('#change1').text('哎呀，这都被你发现了（再点击一次可关闭）');
    } else {
        $('#container').attr('class', 'container');
        $('#change').text('Hello World !');
        $('#change1').text('一个建立于 21 世纪的小站，存活于互联网的边缘');
    }
});
$('#close').on('click', function () { $('#switchmore').click(); });

/* 移动端菜单栏切换 */
var switchmenu = false;
$('#switchmenu').on('click', function () {
    switchmenu = !switchmenu;
    if (switchmenu) {
        $('#row').attr('class', 'row menus');
        $('#menu').html("<i class='fa-solid fa-xmark'></i>");
    } else {
        $('#row').attr('class', 'row');
        $('#menu').html("<i class='fa-solid fa-bars'></i>");
    }
});

/* 更多弹窗页面 */
$('#openmore').on('click', function () {
    $('#box').css('display', 'block');
    $('#row').css('display', 'none');
    $('#more').css('cssText', 'display:none !important');
});
$('#closemore').on('click', function () {
    $('#box').css('display', 'none');
    $('#row').css('display', 'flex');
    $('#more').css('display', 'flex');
});

/* 监听网页宽度 */
window.addEventListener('resize', function () {
    if (window.innerWidth >= 600) {
        $('#row').attr('class', 'row');
        $('#menu').html("<i class='fa-solid fa-bars'></i>");
        $('#rightone').attr('class', 'row rightone');
    }
    if (window.innerWidth <= 990) {
        $('#container').attr('class', 'container');
        $('#change').text('Hello World !');
        $('#change1').text('一个建立于 21 世纪的小站，存活于互联网的边缘');
        $('#box').css('display', 'none');
        $('#row').css('display', 'flex');
        $('#more').css('display', 'flex');
    }
});

/* 移动端切换功能区 */
var changemore = false;
$('#changemore').on('click', function () {
    changemore = !changemore;
    $('#rightone').attr('class', changemore ? 'row menus mobile' : 'row menus');
});

/* 更多页面显示关闭按钮 */
$('#more').hover(function () {
    $('#close').css('display', 'block');
}, function () {
    $('#close').css('display', 'none');
});

/* 接口自检：逐项检测并标注状态，每项均带直达链接 */
const API_TARGETS = {
    hitokoto: 'https://v1.hitokoto.cn/?max_length=24&encode=json',
    poetry: 'https://v1.jinrishici.com/all.json',
    weather: 'https://api.open-meteo.com/v1/forecast?latitude=34.34&longitude=108.94&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto',
    geo: 'https://ipinfo.io/json',
    wallpaper: 'https://t.alcy.cc/bd',
    music: 'https://api.injahow.cn/meting/?server=netease&type=playlist&id=3778678',
    cdn: 'https://cdn.bootcdn.net/ajax/libs/jquery/3.5.1/jquery.min.js'
};

const API_METER_MAX = 1500;
function updateApiSummary() {
    const box = document.getElementById('api-summary-text');
    if (!box) return;
    const items = [...document.querySelectorAll('.api-item')];
    const okItems = items.filter(i => i.classList.contains('ok'));
    const done = items.filter(i => i.classList.contains('ok') || i.classList.contains('fail'));
    const bad = done.length - okItems.length;
    if (done.length < items.length) {
        box.className = 'api-summary-text';
        box.innerHTML = '<i class="fa-solid fa-satellite-dish"></i> 正在检测接口… ' + done.length + ' / ' + items.length;
        return;
    }
    const lat = okItems.map(i => parseInt(i.dataset.ms || '0', 10) || 0);
    const avg = lat.length ? Math.round(lat.reduce((a, b) => a + b, 0) / lat.length) : 0;
    if (bad === 0) {
        box.className = 'api-summary-text ok';
        box.innerHTML = '<i class="fa-solid fa-circle-check"></i> ' + items.length + ' / ' + items.length + ' 项全部正常 · 平均 ' + avg + 'ms';
    } else {
        box.className = 'api-summary-text bad';
        box.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> ' + okItems.length + ' / ' + items.length + ' 项正常 · ' + bad + ' 项异常';
    }
}
function setApiBadge(key, ok, ms) {
    const item = document.querySelector(`.api-item[data-api="${key}"]`);
    if (!item) return;
    const badge = item.querySelector('.api-badge');
    badge.textContent = ok ? `正常 ${ms}ms` : '异常';
    badge.className = 'api-badge ' + (ok ? 'ok' : 'fail');
    item.classList.toggle('ok', !!ok);
    item.classList.toggle('fail', !ok);
    item.dataset.ms = ok ? String(ms) : '0';
    const meter = item.querySelector('.api-meter i');
    if (meter) {
        const pct = ok ? Math.min(100, Math.max(10, Math.round(ms / API_METER_MAX * 100))) : 100;
        meter.style.width = pct + '%';
    }
    updateApiSummary();
}

function checkApi(key, url, opts, attempt) {
    opts = opts || {};
    attempt = attempt || 1;
    const start = performance.now();
    const init = { cache: 'no-store' };
    if (opts.noCors) init.mode = 'no-cors';
    return fetchWithTimeout(url, opts.timeout || 10000, init)
        .then(res => {
            if (opts.noCors) return res.type === 'opaque' || res.ok;
            if (!res.ok) throw new Error('HTTP ' + res.status);
            if (opts.json) {
                return res.json().then(data => {
                    if (opts.validate && !opts.validate(data)) throw new Error('bad payload');
                    return true;
                });
            }
            return true;
        })
        .then(ok => setApiBadge(key, !!ok, Math.round(performance.now() - start)))
        .catch(() => {
            /* 网络抖动时自动重试一次，避免误报异常 */
            if (attempt < 2) {
                setTimeout(() => checkApi(key, url, opts, attempt + 1), 650);
                return;
            }
            /* 主源彻底失败后尝试备用源（仅用于校验服务可用性） */
            if (opts.fallbackUrl) {
                var fb = opts.fallbackNoCors ? { noCors: true } : { json: true, validate: opts.fallbackValidate };
                setTimeout(function () { checkApi(key, opts.fallbackUrl, fb); }, 200);
                return;
            }
            setApiBadge(key, false, 0);
        });
}

/* 图片类接口用 Image() 检测：不受 CORS 限制，且能验证图片可解码 */
function checkImageApi(key, url, attempt) {
    attempt = attempt || 1;
    const start = performance.now();
    const img = new Image();
    let done = false;
    const finish = ok => {
        if (done) return;
        done = true;
        img.onload = img.onerror = null;
        if (ok) {
            setApiBadge(key, true, Math.round(performance.now() - start));
            return;
        }
        if (attempt < 2) {
            setTimeout(() => checkImageApi(key, url, attempt + 1), 650);
            return;
        }
        setApiBadge(key, false, 0);
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    setTimeout(() => finish(false), 12000);
    img.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now() + '_' + attempt;
}

/* 音频类接口已改为云端歌单接口，统一由 checkApi 校验歌单数组 */
function runApiChecks() {
    document.querySelectorAll('.api-item').forEach(function (item) {
        item.classList.remove('ok', 'fail');
        delete item.dataset.ms;
        const meter = item.querySelector('.api-meter i');
        if (meter) meter.style.width = '0%';
        const badge = item.querySelector('.api-badge');
        if (badge) { badge.textContent = '检测中'; badge.className = 'api-badge'; }
    });
    updateApiSummary();
    checkApi('hitokoto', API_TARGETS.hitokoto, { json: true, validate: d => !!(d && d.hitokoto) });
    checkApi('poetry', API_TARGETS.poetry, { json: true, validate: d => !!(d && d.content) });
    checkApi('weather', API_TARGETS.weather, { json: true, validate: d => !!(d && d.current) });
    checkApi('geo', API_TARGETS.geo, {
        json: true, validate: d => !!(d && d.loc), timeout: 7000,
        fallbackUrl: 'https://api.ip.sb/geoip',
        fallbackNoCors: true
    });
    checkImageApi('wallpaper', API_TARGETS.wallpaper);
    checkApi('music', API_TARGETS.music, {
        json: true, timeout: 12000,
        validate: d => Array.isArray(d) && d.length > 0 && !!(d[0] && d[0].url && d[0].name),
        fallbackUrl: 'https://api.i-meto.com/meting/api?server=netease&type=playlist&id=3778678',
        fallbackValidate: d => Array.isArray(d) && d.length > 0 && !!(d[0] && d[0].url)
    });
    checkApi('cdn', API_TARGETS.cdn + '?t=' + Date.now(), { noCors: true });
}

/* 折叠面板（替代 Bootstrap collapse，零依赖） */
document.querySelectorAll('#accordion .accordion-button').forEach(function (btn) {
    btn.addEventListener('click', function () {
        var target = document.querySelector(btn.getAttribute('data-target'));
        if (!target) return;
        var wasOpen = target.classList.contains('show');
        document.querySelectorAll('#accordion .accordion-collapse').forEach(function (p) {
            p.classList.remove('show');
        });
        document.querySelectorAll('#accordion .accordion-button').forEach(function (b) {
            b.classList.add('collapsed');
            b.setAttribute('aria-expanded', 'false');
        });
        if (!wasOpen) {
            target.classList.add('show');
            btn.classList.remove('collapsed');
            btn.setAttribute('aria-expanded', 'true');
        }
    });
});

/* 移动端「更多功能」入口 + 键盘可达性 */
var mobileMoreEntry = document.getElementById('mobile-more-entry');
if (mobileMoreEntry) {
    mobileMoreEntry.addEventListener('click', function () { $('#switchmore').trigger('click'); });
    mobileMoreEntry.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#switchmore').trigger('click'); }
    });
}
var menuBtn = document.getElementById('menu');
if (menuBtn) {
    menuBtn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#switchmenu').trigger('click'); }
    });
}

/* 接口自检：一键重新检测 */
var apiRetryBtn = document.getElementById('api-retry');
if (apiRetryBtn) {
    apiRetryBtn.addEventListener('click', function () {
        if (apiRetryBtn.classList.contains('spinning')) return;
        apiRetryBtn.classList.add('spinning');
        document.querySelectorAll('.api-item .api-badge').forEach(function (b) {
            b.textContent = '检测中';
            b.className = 'api-badge';
        });
        runApiChecks();
        var watchdog = setInterval(function () {
            if (!document.querySelector('.api-item .api-badge:not(.ok):not(.fail)')) {
                clearInterval(watchdog);
                apiRetryBtn.classList.remove('spinning');
            }
        }, 300);
        setTimeout(function () { clearInterval(watchdog); apiRetryBtn.classList.remove('spinning'); }, 28000);
    });
}
