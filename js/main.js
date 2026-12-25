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

body.addEventListener('mousemove', (e) => {
    window.requestAnimationFrame(function () {
        setPosition(e.clientX, e.clientY);
    });
});

if (navigator.userAgent.indexOf('Mobile') > 0) {
    $('#g-pointer-2').css('display', 'none');
}

/* 加载完成后执行 */
window.addEventListener('load', function () {
    $('#loading-box').attr('class', 'loaded');
    $('#bg').css('cssText', 'transform: scale(1);filter: blur(0px);transition: ease 1.5s;');
    $('.cover').css('cssText', 'opacity: 1;transition: ease 1.5s;');
    $('#section').css('cssText', 'transform: scale(1) !important;opacity: 1 !important;filter: blur(0px) !important');

    setTimeout(function () {
        if (typeof hello === 'undefined') return;
        iziToast.show({ timeout: 2500, icon: false, title: hello, message: '欢迎来到我的主页' });
    }, 800);

    // 延迟加载音乐播放器
    var script = document.createElement('script');
    script.src = './js/music.js';
    document.body.appendChild(script);

    runApiChecks();
    if (location.search.includes('panel=more') || location.hash === '#more') {
        $('#switchmore').trigger('click');
    }
}, false);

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
function fetchWithTimeout(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 8000);
    return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

/* 获取一言 */
function loadHitokoto() {
    return fetchWithTimeout('https://v1.hitokoto.cn?max_length=24', 8000)
        .then(r => r.json())
        .then(data => {
            $('#hitokoto_text').text(data.hitokoto || '每一个人都应该明确自己的方向和位置');
            $('#from_text').text(data.from || '無名');
        })
        .catch(() => {
            $('#hitokoto_text').text('每一个人都应该明确自己的方向和位置');
            $('#from_text').text('無名');
        });
}
loadHitokoto();

var times = 0;
$('#hitokoto').on('click', function (e) {
    if ($(e.target).closest('#open-music').length) return;
    if (times === 0) {
        times = 1;
        setTimeout(() => { times = 0; }, 1000);
        loadHitokoto();
    } else {
        iziToast.show({ timeout: 1000, icon: 'fa-solid fa-circle-exclamation', message: '你点太快了吧' });
    }
});

/* 天气：免密钥 Open-Meteo，IP 定位使用 ipwho.is */
const WMO_WEATHER = {
    0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '冻雾',
    51: '毛毛雨', 53: '小雨', 55: '中雨', 56: '冻雨', 57: '冻雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '阵雨', 81: '阵雨', 82: '强阵雨', 85: '阵雪', 86: '强阵雪',
    95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '强雷雨'
};

function renderWeather(city, data) {
    const cur = data && data.current;
    if (!cur) throw new Error('天气数据为空');
    $('#city_text').text(city);
    $('#wea_text').text(WMO_WEATHER[cur.weather_code] || '天气良好');
    $('#tem_text').text(cur.temperature_2m + '°C ');
    $('#win_text').text('风速 ');
    $('#win_speed').text(cur.wind_speed_10m + ' km/h');
}

function fetchWeatherByCoords(city, lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
    return fetchWithTimeout(url, 8000).then(r => {
        if (!r.ok) throw new Error('天气接口返回 ' + r.status);
        return r.json();
    }).then(data => renderWeather(city, data));
}

function getWeather() {
    $('#wea_text').text('加载中');
    fetchWithTimeout('https://ipwho.is/', 6000)
        .then(r => r.json())
        .then(loc => {
            if (!loc.success) throw new Error('定位失败');
            const city = (loc.city || '西安').replace(/市$/, '');
            return fetchWeatherByCoords(city, loc.latitude, loc.longitude);
        })
        .catch(() => {
            // 定位失败时回退到西安
            return fetchWeatherByCoords('西安', 34.34, 108.94);
        })
        .catch(() => {
            $('#city_text').text('西安');
            $('#wea_text').text('暂时无法获取');
            $('#tem_text').text('');
            $('#win_text').text('');
            $('#win_speed').text('');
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
    if (shoemore && $(document).width() >= 990) {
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
    hitokoto: 'https://v1.hitokoto.cn?max_length=24',
    weather: 'https://api.open-meteo.com/v1/forecast?latitude=34.34&longitude=108.94&current=temperature_2m,weather_code',
    wallpaper: 'https://picsum.photos/1920/1080',
    music: 'https://api.injahow.cn/meting/?server=netease&type=playlist&id=7452421335',
    cdn: 'https://cdn.jsdelivr.net/npm/jquery@3.5.1/dist/jquery.min.js'
};

function setApiBadge(key, ok, ms) {
    const item = document.querySelector(`.api-item[data-api="${key}"]`);
    if (!item) return;
    const badge = item.querySelector('.api-badge');
    badge.textContent = ok ? `正常 ${ms}ms` : '异常';
    badge.className = 'api-badge ' + (ok ? 'ok' : 'fail');
}

function checkApi(key, url, noCors) {
    const start = performance.now();
    const opts = noCors ? { mode: 'no-cors', cache: 'no-store' } : { cache: 'no-store' };
    return fetchWithTimeout(url, 8000)
        .then(res => setApiBadge(key, res.ok || res.type === 'opaque', Math.round(performance.now() - start)))
        .catch(() => setApiBadge(key, false, 0));
}

function runApiChecks() {
    checkApi('wallpaper', API_TARGETS.wallpaper + '?t=' + Date.now(), true);
    checkApi('hitokoto', API_TARGETS.hitokoto, false);
    checkApi('weather', API_TARGETS.weather, false);
    checkApi('music', API_TARGETS.music, false);
    checkApi('cdn', API_TARGETS.cdn, true);
}
