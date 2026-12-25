/*
 * 原模板作者: imsyy
 * 主页：https://www.imsyy.top/
 * GitHub：https://github.com/imsyy/home
 * 版权所有，请勿删除
 */

/* 自定义配置：从站点根目录 setting.json 读取 */
$(function () {
    $.getJSON("./setting.json", function (data) {
        /* 页头数据 */
        if (data.title) $('title').text(data.title);
        if (data.title) $('#loading-title').text(data.title);
        if (data.description) $("meta[name='description']").attr('content', data.description);
        if (data.keywords) $("meta[name='keywords']").attr('content', data.keywords);
        if (data.author) $("meta[name='author']").attr('content', data.author);
        /* 基础信息 */
        if (data.logo_img) $('#logo-img').attr('src', data.logo_img);
        if (data.logo_text_1) {
            $('#logo-text-1').text(data.logo_text_1);
            $('#logo-title-other').text(data.logo_text_1);
            $('#logo-text-small').text(data.logo_text_1 + '.' + (data.logo_text_2 || 'io'));
        }
        if (data.logo_text_2) {
            $('#logo-text-2').text('.' + data.logo_text_2);
            $('#logo-title-other-small').text('.' + data.logo_text_2);
        }
        /* 社交链接（空配置项保留 HTML 默认值） */
        if (data.github) $('#github').attr('href', 'https://github.com/' + data.github);
        if (data.qq) $('#qq').attr('href', 'https://wpa.qq.com/msgrd?v=3&uin=' + encodeURIComponent(data.qq) + '&site=qq&menu=yes');
        if (data.email) $('#email').attr('href', 'mailto:' + data.email);
        if (data.bilibili) $('#bilibili').attr('href', 'https://space.bilibili.com/' + data.bilibili);
        if (data.telegram) $('#telegram').attr('href', 'https://github.com/' + data.telegram);
        /* 快捷链接：支持任意数量 link_1 ... link_9 */
        for (let i = 1; i <= 9; i++) {
            const cfg = data['link_' + i];
            if (Array.isArray(cfg) && cfg.length >= 3) {
                $('#link-url-' + i).attr('href', cfg[0]);
                $('#link-icon-' + i).attr('class', cfg[1]);
                $('#link-name-' + i).text(cfg[2]);
            }
        }
        /* 页脚版权 */
        if (data.Copyright_text) $('#power-text').html(data.Copyright_text);
        if (data.beian) $('#beian').html('&nbsp;·&nbsp;' + data.beian);
    }).fail(function () {
        console.warn('setting.json 加载失败，已使用页面内置默认配置');
    });
});

/* 背景图片 Cookies */
function setBgImg(bg_img) {
    if (bg_img) {
        Cookies.set('bg_img', bg_img, { expires: 36500 });
        return true;
    }
    return false;
}

function getBgImg() {
    var bg_img_local = Cookies.get('bg_img');
    if (bg_img_local && bg_img_local !== '{}') {
        try {
            return JSON.parse(bg_img_local);
        } catch (e) {
            console.warn('壁纸 Cookie 解析失败，恢复默认');
        }
    }
    setBgImg(bg_img_preinstall);
    return bg_img_preinstall;
}

function dailySeed() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

const bg_img_preinstall = {
    "type": "1", // 1:默认壁纸 2:每日一图 3:随机风景 4:随机壁纸
    "2": "https://picsum.photos/seed/" + dailySeed() + "/1920/1080",
    "3": "https://picsum.photos/1920/1080?nature",
    "4": "https://picsum.photos/1920/1080?random=" + Date.now()
};

function resolveWallpaper(type) {
    switch (String(type)) {
        case "1": return `./img/background${1 + ~~(Math.random() * 10)}.webp`;
        case "2": return "https://picsum.photos/seed/" + dailySeed() + "/1920/1080";
        case "3": return "https://picsum.photos/seed/landscape-" + (1 + ~~(Math.random() * 9999)) + "/1920/1080";
        case "4": return "https://picsum.photos/1920/1080?random=" + Date.now();
        default: return "./img/background1.webp";
    }
}

function setBgImgInit() {
    var bg_img = getBgImg();
    $("input[name='wallpaper-type'][value=" + bg_img["type"] + "]").click();
    $('#bg').off('error.fx').on('error.fx', function () {
        this.onerror = null;
        $(this).attr('src', './img/background1.webp');
    });
    $('#bg').attr('src', resolveWallpaper(bg_img["type"]));
}

$(document).ready(function () {
    setBgImgInit();
    $("#wallpaper").on("click", ".set-wallpaper", function () {
        var type = $(this).val();
        var bg_img = getBgImg();
        bg_img["type"] = type;
        setBgImg(bg_img);
        $('#bg').attr('src', resolveWallpaper(type));
        if (typeof iziToast !== 'undefined') {
            iziToast.show({ icon: 'fa-solid fa-image', timeout: 2200, message: '壁纸设置成功' });
        }
    });
});
