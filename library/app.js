/* 书房 // LIBRARY
   数据由 tools/build_library.py 生成到 library/data.js */
(function () {
  'use strict';

  var LIB = window.LIBRARY;
  var app = document.getElementById('app');
  if (!LIB || !LIB.books) {
    app.innerHTML = '<div class="wrap noscript">书目数据没有加载成功。请确认 library/data.js 存在，然后刷新页面。</div>';
    return;
  }

  var CATS = LIB.categories;
  var BOOKS = LIB.books;
  var BGS = LIB.backgrounds || [];
  var BY_ID = {};
  CATS.forEach(function (c) { BY_ID[c.id] = c; });

  var collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' });
  var PUBLIC_CATALOG = !!window.PUBLIC_CATALOG;
  var state = { query: '' };
  var HINTS = ['资治通鉴', '托洛茨基', '齐泽克'];

  /* ---------- 图标（Lucide） ---------------------------------------------- */

  var ICON_SEARCH = '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
  var ICON_SEARCH_SM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>';
  var ICON_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>';

  /* ---------- 小工具 ------------------------------------------------------ */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function encodePath(p) {
    return String(p).split('/').map(encodeURIComponent).join('/');
  }

  function fmtSize(mb) {
    if (mb == null || isNaN(mb)) return '';
    if (mb >= 1024) return (mb / 1024).toFixed(1) + ' GB';
    if (mb >= 10) return Math.round(mb) + ' MB';
    if (mb >= 1) return mb.toFixed(1) + ' MB';
    return Math.max(1, Math.round(mb * 1024)) + ' KB';
  }

  function cnNum(n) {
    var digits = '零一二三四五六七八九';
    if (n < 10) return digits[n];
    if (n < 20) return '十' + (n % 10 ? digits[n % 10] : '');
    if (n < 100) return digits[Math.floor(n / 10)] + '十' + (n % 10 ? digits[n % 10] : '');
    if (n < 1000) {
      var head = digits[Math.floor(n / 100)] + '百';
      var rest = n % 100;
      if (!rest) return head;
      if (rest < 10) return head + '零' + digits[rest];
      return head + cnNum(rest);
    }
    return String(n);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function mix(hexA, hexB, t) {
    function parse(h) {
      h = h.replace('#', '');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    var a = parse(hexA), b = parse(hexB);
    var out = a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); });
    return '#' + out.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  function rgba(hex, alpha) {
    var h = hex.replace('#', '');
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + alpha + ')';
  }

  function hashNum(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function highlight(text, q) {
    var safe = esc(text);
    var tokens = fold(q).trim().split(/\s+/).filter(Boolean).map(escapeReg);
    if (!tokens.length) return safe;
    tokens.sort(function (a, b) { return b.length - a.length; });
    return safe.replace(new RegExp('(' + tokens.join('|') + ')', 'gi'), '<mark>$1</mark>');
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function sortByVol(a, b) {
    var av = a.vol, bv = b.vol;
    if (av != null && bv != null) return av - bv || collator.compare(a.title, b.title);
    if (av != null) return -1;
    if (bv != null) return 1;
    return collator.compare(a.title, b.title);
  }

  /* ---------- 封面配色 ---------------------------------------------------- */

  var COVER_PALETTES = [
    ['#ff5f8f', '#ffb36b'],
    ['#5ee7ff', '#4f7cff'],
    ['#b07cff', '#ff5fcf'],
    ['#ffd166', '#ff7a59'],
    ['#5ef2b8', '#3aa6ff'],
    ['#ff8fa3', '#c084fc'],
    ['#9be15d', '#00b3a4'],
    ['#ffb86b', '#ff4d6d'],
    ['#7be0ff', '#a78bfa'],
    ['#ff6fb5', '#ffd166'],
    ['#4fd1c5', '#2b6cb0'],
    ['#f9a8d4', '#8b5cf6']
  ];

  var SERIES_PALETTES = {};
  CATS.forEach(function (cat) {
    var seen = {};
    var names = [];
    BOOKS.forEach(function (b) {
      if (b.category === cat.id && b.series && !seen[b.series]) {
        seen[b.series] = 1;
        names.push(b.series);
      }
    });
    names.sort(function (a, b) { return collator.compare(a, b); });
    names.forEach(function (name, i) {
      SERIES_PALETTES[cat.id + '|' + name] = COVER_PALETTES[i % COVER_PALETTES.length];
    });
  });

  function coverTitle(b, fs) {
    if (!/[\u3400-\u9fff]/.test(b.title)) return esc(b.title);
    var chars = Array.from(b.title);
    var capacity = Math.max(3, Math.floor(150 / (fs * 1.12)));
    if (chars.length <= capacity) {
      return '<span class="cover-line">' + esc(b.title) + '</span>';
    }
    var cols = Math.ceil(chars.length / capacity);
    var per = Math.ceil(chars.length / cols);
    var lines = [];
    for (var i = 0; i < chars.length; i += per) lines.push(chars.slice(i, i + per).join(''));
    return lines.map(function (line) {
      return '<span class="cover-line">' + esc(line) + '</span>';
    }).join('');
  }

  /* ---------- 背景切换 ---------------------------------------------------- */

  var bgState = { index: 0, active: 'a', toastTimer: 0, preloadTimer: 0 };

  function showToast(text) {
    var el = document.getElementById('bg-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(bgState.toastTimer);
    bgState.toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2200);
  }

  function updateBgUI(item, index, announce) {
    var counter = document.getElementById('bg-count');
    if (counter) counter.textContent = pad2(index + 1) + ' / ' + pad2(BGS.length);
    var btn = document.getElementById('bg-switch');
    if (btn) {
      btn.title = '更换背景：' + item.name;
      btn.setAttribute('aria-label', '更换背景，当前 ' + item.name);
    }
    if (announce) showToast('BG ' + pad2(index + 1) + ' / ' + pad2(BGS.length) + ' · ' + item.name);
  }

  function preloadNext(index) {
    clearTimeout(bgState.preloadTimer);
    if (BGS.length < 2) return;
    bgState.preloadTimer = setTimeout(function () {
      var next = BGS[(index + 1) % BGS.length];
      if (!next) return;
      var img = new Image();
      img.src = encodePath(next.path);
    }, 700);
  }

  function loadBackground(index, immediate, announce, attempt) {
    if (!BGS.length) return;
    attempt = attempt || 0;
    index = (index + BGS.length) % BGS.length;
    var item = BGS[index];
    var currentKey = bgState.active;
    var nextKey = currentKey === 'a' ? 'b' : 'a';
    var currentLayer = document.getElementById('bg-layer-' + currentKey);
    var nextLayer = document.getElementById('bg-layer-' + nextKey);
    if (!nextLayer) return;

    var url = encodePath(item.path);
    nextLayer.classList.toggle('is-gif', item.type === 'GIF');
    nextLayer.dataset.name = item.name;

    var img = new Image();
    img.onload = function () {
      nextLayer.style.backgroundImage = 'url("' + url + '")';
      var ambient = document.getElementById('bg-ambient');
      if (ambient) ambient.style.backgroundImage = 'url("' + url + '")';
      if (immediate) {
        nextLayer.style.transition = 'none';
        nextLayer.classList.add('is-active');
        if (currentLayer) currentLayer.classList.remove('is-active');
        void nextLayer.offsetWidth;
        nextLayer.style.transition = '';
      } else {
        nextLayer.classList.add('is-active');
        if (currentLayer) currentLayer.classList.remove('is-active');
      }
      bgState.active = nextKey;
      bgState.index = index;
      updateBgUI(item, index, announce);
      preloadNext(index);
    };
    img.onerror = function () {
      if (attempt < BGS.length - 1) {
        loadBackground((index + 1) % BGS.length, immediate, announce, attempt + 1);
      } else {
        showToast('背景加载失败');
      }
    };
    img.src = url;
  }

  function initBackground() {
    var btn = document.getElementById('bg-switch');
    if (!BGS.length) {
      if (btn) btn.hidden = true;
      return;
    }
    var forced = null;
    try { forced = new URLSearchParams(location.search).get('bg'); } catch (e) { forced = null; }
    var start = forced !== null && /^\d+$/.test(forced)
      ? parseInt(forced, 10) % BGS.length
      : Math.floor(Math.random() * BGS.length);

    loadBackground(start, true, false);
    if (btn) {
      btn.addEventListener('click', function () {
        loadBackground(bgState.index + 1, false, true);
      });
    }
  }

  /* ---------- 只看背景（观景模式） ---------------------------------------- */

  function enterViewer() {
    document.body.classList.add('is-viewing');
    var exit = document.getElementById('view-exit');
    if (exit) {
      requestAnimationFrame(function () { exit.focus(); });
    }
  }

  function exitViewer() {
    document.body.classList.remove('is-viewing');
    var btn = document.getElementById('view-btn');
    if (btn) btn.focus();
  }

  function toggleViewer() {
    if (document.body.classList.contains('is-viewing')) exitViewer();
    else enterViewer();
  }

  /* ---------- 搜索 -------------------------------------------------------- */

  function scoreBooks(list, q) {
    var tokens = fold(q).trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    var scored = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var cat = BY_ID[b.category] || { label: '', name: '', en: '' };
      var title = fold(b.title);
      var author = fold(b.author);
      var series = fold(b.series);
      var hay = [title, fold(b.subtitle), author, series, fold(b.volLabel), fold(cat.label), fold(cat.name), fold(cat.en), fold(cat.char), fold(b.format), fold(b.lang)].join(' ');
      var ok = true;
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) { ok = false; break; }
      }
      if (!ok) continue;
      var score = 0;
      tokens.forEach(function (token) {
        if (title === token) score += 40;
        else if (title.indexOf(token) === 0) score += 22;
        else if (title.indexOf(token) > -1) score += 14;
        if (author.indexOf(token) > -1) score += 7;
        if (series.indexOf(token) > -1) score += 4;
        if (fold(cat.label).indexOf(token) > -1) score += 1;
      });
      scored.push({ book: b, score: score });
    }
    scored.sort(function (x, y) {
      var a = x.book, b = y.book;
      return y.score - x.score ||
        collator.compare(a.title, b.title) ||
        (a.vol != null && b.vol != null ? a.vol - b.vol : a.vol != null ? -1 : b.vol != null ? 1 : 0);
    });
    return scored.map(function (s) { return s.book; });
  }

  function categoryHit(q) {
    var key = q.trim().toLowerCase();
    if (!key) return null;
    for (var i = 0; i < CATS.length; i++) {
      var c = CATS[i];
      if (key === c.label || key === c.name || key === c.char ||
          key === c.id || key === (c.en || '').toLowerCase()) return c;
    }
    return null;
  }

  /* ---------- 书卡 -------------------------------------------------------- */

  function bookCard(b, opts) {
    opts = opts || {};
    var cat = BY_ID[b.category] || CATS[0];
    var pal = b.series
      ? (SERIES_PALETTES[b.category + '|' + b.series] || COVER_PALETTES[hashNum(b.id) % COVER_PALETTES.length])
      : COVER_PALETTES[hashNum(b.id) % COVER_PALETTES.length];
    var coverA = mix(pal[0], '#0b0e1a', 0.12 + (hashNum(b.id) % 90) / 900);
    var coverB = mix(pal[1], '#0b0e1a', 0.52 + (hashNum(b.id + 'b') % 100) / 1000);
    var cjk = /[\u3400-\u9fff]/.test(b.title);
    var len = Array.from(b.title.replace(/\s+/g, '')).length;
    var fs;

    if (cjk) {
      if (len <= 3) fs = 30;
      else if (len <= 5) fs = 26;
      else if (len <= 8) fs = 22;
      else if (len <= 12) fs = 19;
      else fs = 17;
    } else {
      if (len <= 14) fs = 18;
      else if (len <= 24) fs = 16;
      else if (len <= 36) fs = 14;
      else fs = 12.5;
    }

    var epub = b.format === 'EPUB';
    var linkAttrs = epub ? ' download' : ' target="_blank" rel="noopener"';
    var titleHTML = opts.q ? highlight(b.title, opts.q) : esc(b.title);
    var coverHTML = coverTitle(b, fs);
    var meta = [
      b.volLabel || '',
      opts.showCategory ? cat.label : '',
      fmtSize(b.size),
      b.lang && b.lang !== '中' ? b.lang : ''
    ].filter(Boolean).join(' · ');

    var inner = '<div class="cover" style="--cover-a:' + coverA + ';--cover-b:' + coverB + ';--accent:' + cat.color + ';--glow:' + pal[0] + '">' +
        '<span class="cover-format">' + b.format + '</span>' +
        (b.volLabel ? '<span class="cover-vol">' + esc(b.volLabel) + '</span>' : '') +
        '<span class="cover-title ' + (cjk ? 'is-cn' : 'is-en') + '" style="font-size:' + fs + 'px">' + coverHTML + '</span>' +
        '<span class="cover-seal" aria-hidden="true">' + esc(cat.char) + '</span>' +
      '</div>' +
      '<div class="book-info">' +
        '<h3 class="book-title">' + titleHTML + '</h3>' +
        (b.author ? '<p class="book-author">' + esc(b.author) + '</p>' : '') +
        '<p class="book-meta">' + meta + '</p>' +
      '</div>';

    if (PUBLIC_CATALOG) {
      return '<div class="book is-catalog" role="button" tabindex="0" data-title="' + esc(b.title) + '"' +
        ' aria-label="' + esc(b.title) + '，公开目录，仅书目">' + inner + '</div>';
    }

    return '<a class="book" href="' + encodePath(b.path) + '"' + linkAttrs +
      ' aria-label="' + esc(b.title) + '，' + b.format + '" title="' + esc(b.title) + '">' +
      inner +
    '</a>';
  }

  function gridHTML(books, opts) {
    return '<div class="book-grid is-flat">' + books.map(function (b) { return bookCard(b, opts); }).join('') + '</div>';
  }

  /* ---------- 首页 -------------------------------------------------------- */

  function categoriesHTML() {
    return '<section class="section" id="categories">' +
      '<div class="section-head">' +
        '<div class="section-title"><h2>分类</h2><span class="sec-en">// BROWSE</span></div>' +
        '<span class="sec-meta">' + pad2(CATS.length) + ' / CATEGORIES</span>' +
      '</div>' +
      '<div class="cat-grid">' +
        CATS.map(function (c) {
          return '<a class="cat-card" href="#/c/' + c.id + '" style="--cat:' + c.color + ';--cat-ink:' + mix(c.color, '#16213a', .42) + ';--cat-soft:' + rgba(c.color, .14) + ';--cat-soft-2:' + rgba(c.color, .26) + '" aria-label="' + esc(c.label) + '，' + c.count + ' 册">' +
            '<span class="cat-big" aria-hidden="true">' + esc(c.char) + '</span>' +
            '<span class="cat-name">' + esc(c.label) + '</span>' +
            '<span class="cat-en">' + esc(c.en) + '</span>' +
            '<span class="cat-count">' + c.count + ' <small>册</small></span>' +
          '</a>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function pickShelf() {
    var picks = [];
    var seen = {};
    shuffle(CATS).forEach(function (c) {
      if (picks.length >= 6) return;
      var list = BOOKS.filter(function (b) { return b.category === c.id; });
      if (!list.length) return;
      var b = list[Math.floor(Math.random() * list.length)];
      if (!seen[b.id]) { seen[b.id] = 1; picks.push(b); }
    });
    if (picks.length < 6) {
      shuffle(BOOKS).forEach(function (b) {
        if (picks.length < 6 && !seen[b.id]) { seen[b.id] = 1; picks.push(b); }
      });
    }
    return picks;
  }

  function shelfHTML() {
    return '<section class="section" id="shelf">' +
      '<div class="section-head">' +
        '<div class="section-title"><h2>随手翻</h2><span class="sec-en">// RANDOM</span></div>' +
        '<button class="ghost-btn" id="reshuffle" type="button">' + ICON_REFRESH + '换一批</button>' +
      '</div>' +
      '<div class="book-grid is-six" id="shelf-grid">' + pickShelf().map(function (b) { return bookCard(b); }).join('') + '</div>' +
    '</section>';
  }

  function renderHome() {
    document.body.dataset.view = 'home';
    document.title = PUBLIC_CATALOG ? '书房 · 公开目录' : '书房 // LIBRARY';
    state.query = '';

    app.innerHTML =
      '<section class="hero wrap">' +
        '<p class="hero-kicker"><span>//</span> PRIVATE LIBRARY</p>' +
        '<h1 class="hero-title">书房</h1>' +
        '<p class="hero-lede"><strong>' + cnNum(BOOKS.length) + '</strong>册，分作<strong>' + cnNum(CATS.length) + '</strong>类。' +
          '<span class="sub">找一本，或者随便翻翻。</span>' +
        '</p>' +
        '<div class="search-wrap">' +
          '<div class="search">' +
            ICON_SEARCH +
            '<input id="search-input" class="js-main-input" type="text" inputmode="search" autocomplete="off" spellcheck="false" aria-label="搜索书名、作者或分类" placeholder="搜索书名 / 作者 / 分类">' +
            '<kbd>/</kbd>' +
          '</div>' +
          '<div class="search-hints">' +
            '<span class="hints-label">TRY</span>' +
            HINTS.map(function (h) { return '<button type="button" data-q="' + esc(h) + '">' + esc(h) + '</button>'; }).join('') +
          '</div>' +
        '</div>' +
      '</section>' +
      '<div class="wrap">' +
        '<section class="results" id="search-results" hidden></section>' +
        '<div id="browse">' + categoriesHTML() + shelfHTML() + '</div>' +
      '</div>';

    var input = document.getElementById('search-input');
    input.addEventListener('input', function () {
      state.query = input.value;
      updateSearch();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value) {
          input.value = '';
          state.query = '';
          updateSearch();
        } else {
          input.blur();
        }
      }
    });
  }

  function updateSearch() {
    var q = (state.query || '').trim();
    var results = document.getElementById('search-results');
    var browse = document.getElementById('browse');
    if (!results || !browse) return;

    if (!q) {
      results.hidden = true;
      results.innerHTML = '';
      browse.hidden = false;
      document.body.classList.remove('is-searching');
      return;
    }

    var books = scoreBooks(BOOKS, q);
    var cat = categoryHit(q);
    var html = '<header class="results-head">' +
      '<div class="result-title"><span class="result-tag">RESULT</span>' +
        '<p>「<span class="q">' + esc(q) + '</span>」 · 找到 <strong>' + books.length + '</strong> 本</p>' +
      '</div>' +
      '<button class="clear-btn" type="button" id="clear-search">CLEAR</button>' +
    '</header>';

    if (cat) {
      html += '<a class="cat-jump" href="#/c/' + cat.id + '" style="--cat:' + cat.color + ';--cat-ink:' + mix(cat.color, '#16213a', .42) + ';--cat-soft:' + rgba(cat.color, .14) + '">' +
        '<span class="jump-char" aria-hidden="true">' + esc(cat.char) + '</span>' +
        '<span class="jump-main"><strong>' + esc(cat.label) + '</strong><em>' + esc(cat.note) + '</em></span>' +
        '<span class="jump-arrow">进入分类 →</span>' +
      '</a>';
    }

    html += books.length
      ? gridHTML(books, { showCategory: true, q: q })
      : '<div class="empty"><span class="empty-tag">NO RESULT</span><p>「' + esc(q) + '」没有找到</p><p class="hint">试试书名里的两三个字、作者名，或按 Esc 清除。</p></div>';

    results.innerHTML = html;
    results.hidden = false;
    browse.hidden = true;
    document.body.classList.add('is-searching');

    var clear = document.getElementById('clear-search');
    if (clear) {
      clear.addEventListener('click', function () {
        var input = document.getElementById('search-input');
        input.value = '';
        state.query = '';
        updateSearch();
        input.focus();
      });
    }
  }

  /* ---------- 分类页 ------------------------------------------------------ */

  function groupSeries(books) {
    var map = {};
    books.forEach(function (b) {
      var key = b.series || '';
      (map[key] = map[key] || []).push(b);
    });
    var groups = [];
    var singles = (map[''] || []).slice();
    Object.keys(map).filter(Boolean).forEach(function (name) {
      var list = map[name].sort(sortByVol);
      if (list.length >= 2) groups.push({ name: name, books: list });
      else singles = singles.concat(list);
    });
    groups.sort(function (a, b) {
      return b.books.length - a.books.length || collator.compare(a.name, b.name);
    });
    singles.sort(function (a, b) { return collator.compare(a.title, b.title); });
    return { groups: groups, singles: singles };
  }

  function catListHTML(cat, q) {
    var all = BOOKS.filter(function (b) { return b.category === cat.id; });
    var query = (q || '').trim();

    if (query) {
      var found = scoreBooks(all, query);
      var html = found.length
        ? gridHTML(found, { q: query })
        : '<div class="empty"><span class="empty-tag">NO RESULT</span><p>这一类里没有「' + esc(query) + '」</p><p class="hint">换个词试试，或按 Esc 清除。</p></div>';
      return { html: html, count: found.length, total: all.length };
    }

    var grouped = groupSeries(all);
    var out = '';
    grouped.groups.forEach(function (g) {
      out += '<section class="series">' +
        '<header class="series-head">' +
          '<span class="series-tag">SERIES</span>' +
          '<h2>' + esc(g.name) + '</h2>' +
          '<span class="series-count">' + g.books.length + ' 册</span>' +
          '<span class="series-rule"></span>' +
        '</header>' +
        gridHTML(g.books) +
      '</section>';
    });
    if (grouped.singles.length) {
      var label = grouped.groups.length ? '单本' : '全部';
      out += '<section class="series">' +
        '<header class="series-head is-single">' +
          '<span class="series-tag">SINGLE</span>' +
          '<h2>' + label + '</h2>' +
          '<span class="series-count">' + grouped.singles.length + ' 册</span>' +
          '<span class="series-rule"></span>' +
        '</header>' +
        gridHTML(grouped.singles) +
      '</section>';
    }
    return { html: out, count: all.length, total: all.length };
  }

  function renderCategory(id) {
    var cat = BY_ID[id];
    if (!cat) { renderHome(); return; }
    var all = BOOKS.filter(function (b) { return b.category === cat.id; });
    var size = all.reduce(function (s, b) { return s + b.size; }, 0);
    var initial = catListHTML(cat, '');

    document.body.dataset.view = 'category';
    document.title = PUBLIC_CATALOG ? cat.label + ' · 公开目录' : cat.label + ' // 书房';
    state.query = '';

    app.innerHTML =
      '<section class="cat-view wrap">' +
        '<a class="back" href="#/">' + ICON_BACK + '返回书房</a>' +
        '<header class="cat-head" style="--cat:' + cat.color + ';--cat-ink:' + mix(cat.color, '#16213a', .42) + '">' +
          '<div class="cat-copy">' +
            '<p class="cat-page-en">// ' + esc(cat.en) + '</p>' +
            '<h1>' + esc(cat.label) + '</h1>' +
            '<p class="cat-note">' + esc(cat.note) + '</p>' +
            '<p class="cat-stat">' + all.length + ' 册 <span>/</span> ' + fmtSize(size) + '</p>' +
          '</div>' +
          '<span class="cat-ghost" aria-hidden="true">' + esc(cat.char) + '</span>' +
        '</header>' +
        '<div class="cat-tools">' +
          '<label class="filter">' + ICON_SEARCH_SM +
            '<input id="cat-filter" class="js-main-input" type="text" autocomplete="off" spellcheck="false" aria-label="在' + esc(cat.label) + '中筛选" placeholder="在「' + esc(cat.label) + '」中筛选…">' +
          '</label>' +
          '<p class="cat-tools-meta" id="cat-tools-meta">SORT // 卷次 · 书名</p>' +
        '</div>' +
        '<div id="cat-list">' + initial.html + '</div>' +
      '</section>';

    var input = document.getElementById('cat-filter');
    input.addEventListener('input', function () {
      var result = catListHTML(cat, input.value);
      document.getElementById('cat-list').innerHTML = result.html;
      document.getElementById('cat-tools-meta').textContent = (input.value || '').trim()
        ? 'RESULT // ' + result.count + ' / ' + result.total + ' 册'
        : 'SORT // 卷次 · 书名';
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value) {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          input.blur();
        }
      }
    });
  }

  /* ---------- 路由与全局交互 ---------------------------------------------- */

  function route() {
    var hash = location.hash || '#/';
    var m = hash.match(/^#\/c\/([A-Za-z0-9_-]+)/);
    if (m && BY_ID[m[1]]) renderCategory(m[1]);
    else renderHome();
    window.scrollTo(0, 0);
  }

  function clearCurrentSearch() {
    var input = document.getElementById('search-input');
    if (input) {
      input.value = '';
      state.query = '';
      updateSearch();
      input.focus();
    }
  }

  document.addEventListener('keydown', function (e) {
    var active = document.activeElement;
    var typing = active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable);
    var viewing = document.body.classList.contains('is-viewing');

    if (!typing && (e.key === 'Enter' || e.key === ' ') && active && active.classList.contains('is-catalog')) {
      e.preventDefault();
      showToast('公开目录 · 《' + (active.getAttribute('data-title') || '') + '》仅保存在本机');
      return;
    }

    if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault();
      toggleViewer();
      return;
    }

    if (e.key === 'Escape' && viewing) {
      e.preventDefault();
      exitViewer();
      return;
    }

    if (viewing) return;

    var mainInput = document.querySelector('.js-main-input');

    if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      if (mainInput) {
        e.preventDefault();
        mainInput.focus();
        if (mainInput.select) mainInput.select();
      }
      return;
    }

    if (e.key === 'Escape' && !typing && state.query) {
      e.preventDefault();
      clearCurrentSearch();
    }
  });

  document.addEventListener('click', function (e) {
    var catalogCard = e.target.closest('.book.is-catalog');
    if (catalogCard) {
      e.preventDefault();
      showToast('公开目录 · 《' + (catalogCard.getAttribute('data-title') || '') + '》仅保存在本机');
      return;
    }

    var chip = e.target.closest('[data-q]');
    if (chip) {
      var input = document.getElementById('search-input');
      if (input) {
        input.value = chip.getAttribute('data-q');
        state.query = input.value;
        updateSearch();
        input.focus();
      }
      return;
    }

    var reshuffle = e.target.closest('#reshuffle');
    if (reshuffle) {
      var grid = document.getElementById('shelf-grid');
      if (grid) grid.innerHTML = pickShelf().map(function (b) { return bookCard(b); }).join('');
    }
  });

  document.getElementById('topbar-meta').textContent =
    BOOKS.length + ' 册 / ' + (LIB.totalSizeMB / 1024).toFixed(1) + ' GB';
  document.getElementById('footer-meta').textContent =
    'INDEX // ' + LIB.generatedAt;

  if (PUBLIC_CATALOG) {
    var footerHint = document.querySelector('.footer-hint');
    if (footerHint) footerHint.textContent = '公开目录 · 书籍文件仅保存在本机';
  }

  var viewBtn = document.getElementById('view-btn');
  if (viewBtn) viewBtn.addEventListener('click', enterViewer);
  var viewExit = document.getElementById('view-exit');
  if (viewExit) viewExit.addEventListener('click', exitViewer);

  initBackground();
  window.addEventListener('hashchange', route);
  route();
})();
