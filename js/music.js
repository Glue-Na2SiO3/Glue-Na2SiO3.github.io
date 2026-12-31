/* music.js - meting player with fallback endpoints */
var server = "netease";
var type = "playlist";
var id = "7452421335";

var metingApis = [
    "https://api.injahow.cn/meting/?",
    "https://api.i-meto.com/meting/api?"
];
var metingQuery = "server=" + server + "&type=" + type + "&id=" + id;
var musicPlayer = null;

function showMusicError() {
    $("#music-name").text('音乐暂不可用');
    $("#aplayer").html(
        '<div style="text-align:center;padding:28px 16px;color:var(--muted);font-size:.88rem;line-height:2">' +
        '音乐服务暂时不可用，去网易云收听吧<br>' +
        '<a href="https://music.163.com/playlist?id=' + id + '" target="_blank" rel="noopener" style="color:var(--accent)">打开歌单 →</a>' +
        '</div>'
    );
    if (typeof iziToast !== 'undefined') {
        iziToast.info({
            timeout: 6000,
            icon: "fa-solid fa-circle-exclamation",
            displayMode: 'replace',
            message: '音乐接口暂时不可用，已提供歌单外链'
        });
    }
}

function initMusicPlayer(data) {
    const ap = new APlayer({
        container: document.getElementById('aplayer'),
        order: 'random',
        preload: 'auto',
        listMaxHeight: '336px',
        volume: '0.5',
        mutex: true,
        lrcType: 3,
        audio: data
    });
    musicPlayer = ap;

    /* 初始唱片封面（第一首） */
    try {
        if (data && data[0] && data[0].cover) {
            $('#music').css('--disc-cover', 'url("' + String(data[0].cover).replace(/"/g, '%22') + '")');
        }
    } catch (e) {}

    /* 播放列表 */
    buildMusicList(ap);

    /* 底栏歌词 + 面板歌词 */
    var lastLyric = '';
    setInterval(function () {
        var cur = $(".aplayer-lrc-current").text() || '';
        var lrc = $("<span class='lrc-show'></span>");
        lrc.append($("<i class='fa-solid fa-music'></i>"))
            .append(document.createTextNode(' ' + cur + ' '))
            .append($("<i class='fa-solid fa-music'></i>"));
        $("#lrc").empty().append(lrc);
        if (cur && cur !== lastLyric) {
            lastLyric = cur;
            var box = document.getElementById('music-lyric');
            if (box) {
                box.textContent = cur;
                box.classList.remove('swap');
                void box.offsetWidth;
                box.classList.add('swap');
            }
        }
    }, 500);

    /* 播放通知与状态 */
    ap.on('play', function () {
        var nowPlaying = $(".aplayer-title").text() + ' - ' + $(".aplayer-author").text();
        if (typeof iziToast !== 'undefined') {
            iziToast.info({
                timeout: 4000,
                icon: "fa-solid fa-circle-play",
                displayMode: 'replace',
                message: nowPlaying
            });
        }
        $("#play").html("<i class='fa-solid fa-pause'></i>");
        $("#music-name").text(nowPlaying);
        $('#music').addClass('playing');
        /* 取当前曲目封面作为播放时的模糊背景 */
        try {
            var cur = ap.list && ap.list.audios ? ap.list.audios[ap.list.index] : null;
            if (cur && cur.cover) {
                var coverUrl = 'url("' + String(cur.cover).replace(/"/g, '%22') + '")';
                $('#music').css('--music-cover', coverUrl).css('--disc-cover', coverUrl);
            }
        } catch (e) {}
        if ($(document).width() >= 990) {
            $('.power').css("cssText", "display:none");
            $('#lrc').css("cssText", "display:block !important");
        }
        updateBallState(true);
        syncActiveTrack(ap);
    });

    ap.on('pause', function () {
        $("#play").html("<i class='fa-solid fa-play'></i>");
        $('#music').removeClass('playing');
        if ($(document).width() >= 990) {
            $('#lrc').css("cssText", "display:none !important");
            $('.power').css("cssText", "display:block");
        }
        updateBallState(false);
    });

    ap.on('listswitch', function () { syncActiveTrack(ap); });

    /* 关闭播放列表弹层 */
    $('#music-list-close').off('click.music').on('click.music', function () {
        $('#music').removeClass('list-open');
        $('#music-list-panel').attr('aria-hidden', 'true');
    });

    /* 音量区与歌名切换 */
    $("#music").hover(function () {
        $('.music-text').css("display", "none");
        $('.music-volume').css("display", "flex");
    }, function () {
        $('.music-text').css("display", "block");
        $('.music-volume').css("display", "none");
    });

    /* 播放控制 */
    $('#play').on('click', function () {
        ap.toggle();
        $("#music-name").text($(".aplayer-title").text() + ' - ' + $(".aplayer-author").text());
    });

    $('#last').on('click', function () {
        ap.skipBack();
        ap.play();
        $("#music-name").text($(".aplayer-title").text() + ' - ' + $(".aplayer-author").text());
    });

    $('#next').on('click', function () {
        ap.skipForward();
        ap.play();
        $("#music-name").text($(".aplayer-title").text() + ' - ' + $(".aplayer-author").text());
    });

    document.addEventListener('keydown', function (e) {
        if (e.code !== 'Space' && e.keyCode !== 32) return;
        var tag = e.target && e.target.tagName ? e.target.tagName : '';
        if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(tag) || e.target.isContentEditable) return;
        if ($('#box').is(':visible')) return;
        e.preventDefault();
        ap.toggle();
    });

    /* 音量调节 */
    $("#volume").on('click touchend input', function () {
        var x = $("#volume").val();
        ap.volume(Number(x), true);
        if (Number(x) === 0) {
            $("#volume-ico").html("<i class='fa-solid fa-volume-xmark'></i>");
        } else if (x > 0 && x <= 0.3) {
            $("#volume-ico").html("<i class='fa-solid fa-volume-off'></i>");
        } else if (x > 0.3 && x <= 0.6) {
            $("#volume-ico").html("<i class='fa-solid fa-volume-low'></i>");
        } else {
            $("#volume-ico").html("<i class='fa-solid fa-volume-high'></i>");
        }
    });
}

/* 播放列表弹层：由歌单数据生成 */
function buildMusicList(ap) {
    var box = document.getElementById('music-list');
    if (!box || !ap || !ap.list || !ap.list.audios) return;
    var html = '';
    ap.list.audios.forEach(function (item, i) {
        html += '<button type="button" class="mlp-item" data-index="' + i + '">' +
            '<span class="mlp-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
            '<span class="mlp-name">' + escapeHtml(item.name || '未知曲目') + '</span>' +
            '<span class="mlp-artist">' + escapeHtml(item.artist || '') + '</span>' +
            '</button>';
    });
    box.innerHTML = html || '<div class="music-empty">歌单是空的</div>';
    box.querySelectorAll('.mlp-item').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var i = parseInt(btn.dataset.index, 10) || 0;
            try {
                ap.list.switch(i);
                ap.play();
            } catch (e) {}
            $('#music').removeClass('list-open');
            $('#music-list-panel').attr('aria-hidden', 'true');
        });
    });
    syncActiveTrack(ap);
}
function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
}
function syncActiveTrack(ap) {
    try {
        var idx = ap && ap.list ? ap.list.index : -1;
        document.querySelectorAll('#music-list .mlp-item').forEach(function (b) {
            b.classList.toggle('active', parseInt(b.dataset.index, 10) === idx);
        });
    } catch (e) {}
}

/* 迷你悬浮球状态 */
function updateBallState(playing) {
    var ball = document.getElementById('music-ball');
    if (!ball) return;
    ball.classList.toggle('playing', !!playing);
    var ico = ball.querySelector('.mb-play i');
    if (ico) ico.className = playing ? 'fa-solid fa-pause' : 'fa-solid fa-play';
}
function showMusicBall(show) {
    var ball = document.getElementById('music-ball');
    if (!ball) return;
    ball.classList.toggle('show', !!show);
}
function openMusicPanel() {
    $('#hitokoto').css('display', 'none');
    $('#music').css('display', 'flex');
    showMusicBall(false);
    var el = document.getElementById('music');
    if (el && el.scrollIntoView) {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    }
}

/* 播放器面板切换（脚本加载后立即生效，无需等歌单返回） */
function bindMusicUi() {
    $('#music-close').off('click.music').on('click.music', function () {
        $('#music').css("display", "none");
        $('#music').removeClass('list-open');
        $('#hitokoto').css("display", "flex");
        if (musicPlayer) showMusicBall(true);
    });
    $('#music-open').off('click.music').on('click.music', function () {
        if ($(document).width() >= 990) {
            $('#box').css("display", "block");
            $('#row').css("display", "none");
            $('#more').css("cssText", "display:none !important");
        }
    });
    /* 播放列表开关 */
    $('#music-list-toggle').off('click.music').on('click.music', function (e) {
        e.stopPropagation();
        var music = document.getElementById('music');
        var open = !music.classList.contains('list-open');
        music.classList.toggle('list-open', open);
        $('#music-list-panel').attr('aria-hidden', open ? 'false' : 'true');
    });
    /* 悬浮球控制 */
    $('#music-ball-main').off('click.music').on('click.music', function (e) {
        e.stopPropagation();
        openMusicPanel();
    });
    $('#music-ball-play').off('click.music').on('click.music', function (e) {
        e.stopPropagation();
        if (musicPlayer) musicPlayer.toggle();
    });
}

function loadMeting(index) {
    index = index || 0;
    if (index >= metingApis.length) {
        showMusicError();
        return;
    }
    $.ajax({
        url: metingApis[index] + metingQuery,
        type: "GET",
        dataType: "json",
        timeout: 9000,
        success: function (data) {
            if (!Array.isArray(data) || !data.length) {
                loadMeting(index + 1);
                return;
            }
            // 不同 meting 源字段名不一致，统一归一为 APlayer 格式
            var normalized = data.map(function (item) {
                return {
                    name: item.name || item.title || '未知曲目',
                    artist: item.artist || item.author || '未知歌手',
                    url: item.url,
                    cover: item.cover || item.pic || '',
                    lrc: item.lrc || item.lyric || ''
                };
            }).filter(function (item) { return !!item.url; });
            if (!normalized.length) {
                loadMeting(index + 1);
                return;
            }
            try {
                initMusicPlayer(normalized);
            } catch (err) {
                console.warn('Aplayer init failed:', err);
                loadMeting(index + 1);
            }
        },
        error: function () {
            loadMeting(index + 1);
        }
    });
}

bindMusicUi();
loadMeting(0);
