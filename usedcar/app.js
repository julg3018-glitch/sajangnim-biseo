/* =========================================================
   중고차 허브 — 앱 로직
   탭 · 조건 필터 · 도감 · 찜/비교함(localStorage) · 총비용 계산기 · 체크리스트
   ========================================================= */
(function () {
  'use strict';

  var D = window.USEDCAR_DATA;
  if (!D) return;

  /* ---------- helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n).toLocaleString('ko-KR'); }
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 저장 불가 무시 */ }
  }

  var LS = { wish: 'usedcar.wish.v1', compare: 'usedcar.compare.v1', check: 'usedcar.check.v1' };

  var brandById = {}, optById = {}, modelById = {};
  D.brands.forEach(function (b) { brandById[b.id] = b; });
  D.options.forEach(function (o) { optById[o.id] = o; });
  D.models.forEach(function (m) { modelById[m.id] = m; });

  var BUDGET_TEXT = {
    all: '무관', b1: '1,000만원 이하', b2: '1,000~2,000만원', b3: '2,000~3,500만원', b4: '3,500~5,000만원', b5: '5,000만원 이상'
  };

  var state = {
    tab: 'finder',
    filters: { budget: 'all', brands: [], year: 'all', km: 'all', body: 'all', model: 'all', fuel: 'all', options: [] },
    dexBrand: 'all',
    dexBody: 'all',
    dexModel: 'all',
    dexSort: 'default',
    wish: (load(LS.wish, []) || []).filter(function (id) { return !!modelById[id]; }),
    compare: (load(LS.compare, []) || []).filter(function (id) { return !!modelById[id]; }).slice(0, 3),
    check: (load(LS.check, []) || []).filter(function (i) { return typeof i === 'number' && i >= 0 && i < D.checklist.length; }),
    modal: null
  };

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
      setTimeout(function () { el.hidden = true; }, 220);
    }, 2200);
  }

  /* ---------- copy ---------- */
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg || '복사했습니다.'); }
      catch (e) { toast('복사가 안 되면 직접 선택해 복사해 주세요.'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, fallback);
    } else { fallback(); }
  }

  /* ---------- tabs ---------- */
  function setTab(name, opts) {
    if (['finder', 'models', 'calc', 'safety'].indexOf(name) < 0) name = 'finder';
    state.tab = name;
    $$('.tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    $$('.panel').forEach(function (p) {
      var on = p.id === 'panel-' + name;
      p.hidden = !on;
      p.classList.toggle('is-active', on);
    });
    if (opts && opts.updateHash) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ }
    }
    if (opts && opts.scroll) {
      var bar = $('.tabbar');
      if (bar) {
        var y = bar.getBoundingClientRect().top + window.pageYOffset - 2;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }
    if (name === 'calc') renderCalc();
  }

  /* ---------- filter rendering ---------- */
  function chip(label, value, on, attrs) {
    return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-' + (attrs || 'v') + '="' + esc(value) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>';
  }

  function renderFilterChips() {
    var f = state.filters;
    $('#fBudgets').innerHTML = D.budgets.map(function (b) { return chip(b.label, b.id, f.budget === b.id, 'budget'); }).join('');
    $('#fBrands').innerHTML =
      '<button type="button" class="chip' + (f.brands.length === 0 ? ' is-on' : '') + '" data-brand="__all" aria-pressed="' + (f.brands.length === 0 ? 'true' : 'false') + '">전체</button>' +
      D.brands.map(function (b) { return chip(b.name, b.id, f.brands.indexOf(b.id) >= 0, 'brand'); }).join('');
    $('#fYears').innerHTML = D.years.map(function (y) { return chip(y.label, y.id, f.year === y.id, 'year'); }).join('');
    $('#fKms').innerHTML = D.kms.map(function (k) { return chip(k.label, k.id, f.km === k.id, 'km'); }).join('');

    // 브랜드를 고르면 해당 브랜드에 존재하는 차종만 카운트·강조하고, 세부 모델 칩을 펼친다
    var pool = f.brands.length ? D.models.filter(function (m) { return f.brands.indexOf(m.brand) >= 0; }) : [];
    var hasBrand = f.brands.length > 0;
    $('#fBodies').innerHTML = D.bodies.map(function (b) {
      var cnt = null;
      if (hasBrand) cnt = b.id === 'all' ? pool.length : pool.filter(function (m) { return m.body === b.id; }).length;
      var dim = hasBrand && b.id !== 'all' && cnt === 0;
      var on = f.body === b.id;
      var label = esc(b.label) + (hasBrand ? ' <small>' + cnt + '</small>' : '');
      return '<button type="button" class="chip' + (on ? ' is-on' : '') + (dim ? ' is-dim' : '') + '" data-body="' + esc(b.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
    }).join('');
    var bh = $('#fBodyHint');
    if (bh) bh.textContent = hasBrand ? '선택한 브랜드 기준 ' + pool.length + '종' : '브랜드를 고르면 해당 브랜드 차종 개수가 표시돼요';

    var mg = $('#fModelGroup'), mEl = $('#fModels'), mh = $('#fModelHint');
    if (mg && mEl) {
      if (!hasBrand) {
        mg.hidden = true; mEl.innerHTML = ''; if (mh) mh.textContent = '';
      } else {
        var elig = pool.filter(function (m) { return f.body === 'all' || m.body === f.body; });
        mg.hidden = false;
        if (mh) mh.textContent = (f.body !== 'all' ? f.body + ' ' : '') + elig.length + '개 모델 · 원탭으로 바로 선택';
        mEl.innerHTML = '<button type="button" class="chip' + (f.model === 'all' ? ' is-on' : '') + '" data-fmodel="all" aria-pressed="' + (f.model === 'all' ? 'true' : 'false') + '">전체 모델 <small>' + elig.length + '</small></button>' +
          elig.map(function (m) { return chip(m.name, m.id, f.model === m.id, 'fmodel'); }).join('');
      }
    }

    $('#fFuels').innerHTML = D.fuels.map(function (b) { return chip(b.label, b.id, f.fuel === b.id, 'fuel'); }).join('');
    $('#fOptions').innerHTML = D.options.map(function (o) {
      return '<button type="button" class="chip chip-opt' + (f.options.indexOf(o.id) >= 0 ? ' is-on' : '') + '" data-opt="' + o.id + '" aria-pressed="' + (f.options.indexOf(o.id) >= 0 ? 'true' : 'false') + '"><span aria-hidden="true">' + o.icon + '</span> ' + esc(o.name) + '</button>';
    }).join('');
  }

  function filterModels() {
    var f = state.filters;
    var b = D.budgets.filter(function (x) { return x.id === f.budget; })[0] || D.budgets[0];
    var y = D.years.filter(function (x) { return x.id === f.year; })[0] || D.years[0];
    return D.models.filter(function (m) {
      if (f.brands.length && f.brands.indexOf(m.brand) < 0) return false;
      if (f.model !== 'all' && m.id !== f.model) return false;
      if (m.yMax < y.after) return false;
      if (f.body !== 'all' && m.body !== f.body) return false;
      if (f.fuel !== 'all' && m.fuel.indexOf(f.fuel) < 0) return false;
      for (var i = 0; i < f.options.length; i++) {
        if (m.opts.indexOf(f.options[i]) < 0) return false;
      }
      if (b.id !== 'all') {
        if (!(m.price[0] <= b.max && m.price[1] >= b.min)) return false;
      }
      return true;
    });
  }

  function conditionParts() {
    var f = state.filters, parts = [];
    if (f.budget !== 'all') parts.push(['예산', BUDGET_TEXT[f.budget]]);
    if (f.brands.length) parts.push(['브랜드', f.brands.map(function (id) { return brandById[id].name; }).join(', ')]);
    if (f.year !== 'all') parts.push(['연식', (D.years.filter(function (y) { return y.id === f.year; })[0] || {}).label + '']);
    if (f.km !== 'all') parts.push(['주행거리', (D.kms.filter(function (k) { return k.id === f.km; })[0] || {}).label + '']);
    if (f.body !== 'all') parts.push(['차종', f.body]);
    if (f.model !== 'all' && modelById[f.model]) parts.push(['세부 모델', modelById[f.model].name]);
    if (f.fuel !== 'all') parts.push(['연료', f.fuel]);
    if (f.options.length) parts.push(['필수 옵션', f.options.map(function (id) { return optById[id].name; }).join(', ')]);
    return parts;
  }

  function conditionText() {
    var parts = conditionParts();
    var lines = ['[중고차 검색 조건]'];
    if (!parts.length) lines.push('· 조건 없음 (전체 모델)');
    parts.forEach(function (p) { lines.push('· ' + p[0] + ': ' + p[1]); });
    lines.push('· 출처: 사장님 비서 중고차 허브');
    return lines.join('\n');
  }

  /* ---------- model card ---------- */
  function optChipsSmall(m) {
    var show = m.opts.slice(0, 3), rest = m.opts.length - show.length;
    var html = show.map(function (id) {
      var o = optById[id];
      return '<span class="opt-chip">' + (o ? '<span aria-hidden="true">' + o.icon + '</span> ' + esc(o.name) : esc(id)) + '</span>';
    }).join('');
    if (rest > 0) html += '<span class="opt-chip opt-more">+' + rest + '</span>';
    return html;
  }

  function fuelTags(m) {
    return m.fuel.filter(function (f) { return !(m.fuel.length === 1 && f === m.body); }).map(function (f) {
      return '<span class="tag tag-fuel">' + esc(f) + '</span>';
    }).join('');
  }

  function cardHTML(m) {
    var b = brandById[m.brand];
    var img = D.images[m.img];
    var inWish = state.wish.indexOf(m.id) >= 0;
    var inCmp = state.compare.indexOf(m.id) >= 0;
    return '<article class="model-card" data-id="' + m.id + '">' +
      '<div class="card-media" data-open="' + m.id + '">' +
        '<img src="' + img.webp + '" alt="' + esc(b.name + ' ' + m.name + ' — ' + img.alt) + '" loading="lazy" width="800" height="450" />' +
        '<span class="brand-badge" style="--bc:' + b.color + '">' + esc(b.name) + '</span>' +
        '<button type="button" class="wish-btn' + (inWish ? ' is-on' : '') + '" data-wish="' + m.id + '" aria-pressed="' + (inWish ? 'true' : 'false') + '" aria-label="' + esc(m.name) + ' 찜하기">' + (inWish ? '★' : '☆') + '</button>' +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-title-row"><h3 class="card-title">' + esc(m.name) + '</h3><span class="card-gen">' + esc(m.gen) + '</span></div>' +
        '<p class="card-tags"><span class="tag">' + esc(m.body) + '</span>' + fuelTags(m) + '</p>' +
        '<p class="card-price"><small>2026.12 참고 시세</small><strong>' + num(m.price[0]) + '~' + num(m.price[1]) + '만원</strong></p>' +
        '<div class="opt-chips">' + optChipsSmall(m) + '</div>' +
        '<div class="card-actions">' +
          '<button type="button" class="btn btn-ghost btn-small cmp-btn' + (inCmp ? ' is-on' : '') + '" data-cmp="' + m.id + '" aria-pressed="' + (inCmp ? 'true' : 'false') + '">' + (inCmp ? '✓ 비교 담김' : '＋ 비교') + '</button>' +
          '<button type="button" class="btn btn-primary btn-small" data-open="' + m.id + '">상세 보기 →</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  /* ---------- finder ---------- */
  function renderFinder() {
    var f = state.filters;
    var parts = conditionParts();
    $('#fSummary').textContent = parts.length
      ? parts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' · ')
      : '조건 없음 — 전체 모델 40종을 보고 있어요.';

    var list = filterModels();
    $('#finderCount').textContent = list.length;
    $('#finderGrid').innerHTML = list.map(cardHTML).join('');
    $('#finderEmpty').hidden = list.length > 0;
    $('#btnGotoModels').hidden = false;
    renderPlatforms();
  }

  function renderPlatforms() {
    var grid = $('#platformGrid');
    if (!grid) return;
    var selBrands = state.filters.brands;
    grid.innerHTML = D.platforms.map(function (p) {
      var links = p.links.map(function (l) {
        return '<a class="btn btn-ghost btn-small pf-link" href="' + l.url + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + ' ↗</a>';
      }).join('');
      var brandLinks = '';
      if (p.id === 'heydealer' && selBrands.length) {
        brandLinks = '<div class="pf-brandrow"><span>선택한 브랜드:</span>' + selBrands.map(function (id) {
          var b = brandById[id];
          return '<a class="pf-brandlink" href="https://www.heydealer.com/market/cars?brand=' + b.hd + '" target="_blank" rel="noopener noreferrer">' + esc(b.name) + ' ↗</a>';
        }).join('') + '</div>';
      } else if (p.id === 'heydealer') {
        brandLinks = '<div class="pf-brandrow"><span>브랜드를 고르면 브랜드별 매물 바로가기가 열립니다.</span></div>';
      }
      return '<article class="platform-card" style="--pc:' + p.accent + '">' +
        '<div class="platform-top"><span class="platform-dot" aria-hidden="true"></span><h4>' + esc(p.name) + '</h4><small>' + esc(p.en) + '</small></div>' +
        '<p class="platform-desc">' + esc(p.desc) + '</p>' +
        '<div class="pf-links">' + links + '</div>' + brandLinks +
      '</article>';
    }).join('');
  }

  /* ---------- dex ---------- */
  function renderDexBrands() {
    var html = '<button type="button" class="chip' + (state.dexBrand === 'all' ? ' is-on' : '') + '" data-dexbrand="all" aria-pressed="' + (state.dexBrand === 'all' ? 'true' : 'false') + '">전체 <small>' + D.models.length + '</small></button>';
    html += D.brands.map(function (b) {
      var n = D.models.filter(function (m) { return m.brand === b.id; }).length;
      return '<button type="button" class="chip' + (state.dexBrand === b.id ? ' is-on' : '') + '" data-dexbrand="' + b.id + '" aria-pressed="' + (state.dexBrand === b.id ? 'true' : 'false') + '">' + esc(b.name) + ' <small>' + n + '</small></button>';
    }).join('');
    $('#dexBrands').innerHTML = html;
  }

  function dexPool() {
    return D.models.filter(function (m) { return state.dexBrand === 'all' || m.brand === state.dexBrand; });
  }

  // 2단: 선택한 브랜드에 존재하는 차종만 카운트와 함께 표시
  function renderDexBodies() {
    var pool = dexPool();
    var counts = {};
    pool.forEach(function (m) { counts[m.body] = (counts[m.body] || 0) + 1; });
    var html = '<button type="button" class="chip' + (state.dexBody === 'all' ? ' is-on' : '') + '" data-dexbody="all" aria-pressed="' + (state.dexBody === 'all' ? 'true' : 'false') + '">전체 <small>' + pool.length + '</small></button>';
    html += D.bodies.filter(function (b) { return b.id !== 'all' && counts[b.id]; }).map(function (b) {
      var on = state.dexBody === b.id;
      return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-dexbody="' + esc(b.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(b.label) + ' <small>' + counts[b.id] + '</small></button>';
    }).join('');
    $('#dexBodies').innerHTML = html;
  }

  // 3단: 특정 브랜드를 고르면 세부 모델 칩을 펼친다 (브랜드 + 차종 교집합)
  function renderDexModels() {
    var step = $('#dexModelStep');
    if (!step) return;
    if (state.dexBrand === 'all') { step.hidden = true; $('#dexModels').innerHTML = ''; return; }
    var pool = dexPool().filter(function (m) { return state.dexBody === 'all' || m.body === state.dexBody; });
    step.hidden = false;
    var hint = $('#dexModelHint');
    if (hint) hint.textContent = brandById[state.dexBrand].name + (state.dexBody !== 'all' ? ' · ' + state.dexBody : '') + ' — ' + pool.length + '개 모델';
    var html = '<button type="button" class="chip' + (state.dexModel === 'all' ? ' is-on' : '') + '" data-dexmodel="all" aria-pressed="' + (state.dexModel === 'all' ? 'true' : 'false') + '">전체 모델 <small>' + pool.length + '</small></button>';
    html += pool.map(function (m) {
      var on = state.dexModel === m.id;
      return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-dexmodel="' + m.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(m.name) + '</button>';
    }).join('');
    $('#dexModels').innerHTML = html;
  }

  function sortDexList(list) {
    var out = list.slice();
    if (state.dexSort === 'price-asc') out.sort(function (a, b) { return a.price[0] - b.price[0] || a.price[1] - b.price[1]; });
    else if (state.dexSort === 'price-desc') out.sort(function (a, b) { return b.price[1] - a.price[1] || b.price[0] - a.price[0]; });
    else if (state.dexSort === 'wish') out.sort(function (a, b) { return (state.wish.indexOf(b.id) >= 0 ? 1 : 0) - (state.wish.indexOf(a.id) >= 0 ? 1 : 0); });
    return out;
  }

  function dexList() {
    var list = D.models.filter(function (m) {
      if (state.dexBrand !== 'all' && m.brand !== state.dexBrand) return false;
      if (state.dexBody !== 'all' && m.body !== state.dexBody) return false;
      if (state.dexModel !== 'all' && m.id !== state.dexModel) return false;
      return true;
    });
    return sortDexList(list);
  }

  function renderDex() {
    var list = dexList();
    $('#dexCount').textContent = list.length;
    $('#dexGrid').innerHTML = list.map(cardHTML).join('');
    $('#dexEmpty').hidden = list.length > 0;

    var parts = [];
    if (state.dexBrand !== 'all' && brandById[state.dexBrand]) parts.push(brandById[state.dexBrand].name);
    if (state.dexBody !== 'all') parts.push(state.dexBody);
    if (state.dexModel !== 'all' && modelById[state.dexModel]) parts.push(modelById[state.dexModel].name);
    var active = $('#dexActive');
    if (active) {
      active.hidden = parts.length === 0;
      if (parts.length) $('#dexBadgeText').textContent = parts.join(' · ') + ' · ' + list.length + '종 모델';
    }
  }

  function renderDexControls() {
    renderDexBrands();
    renderDexBodies();
    renderDexModels();
    renderDex();
  }

  // 브랜드·차종이 바뀌면 더 이상 존재하지 않는 차종·모델 선택을 안전하게 전체로 초기화
  function sanitizeDex() {
    if (state.dexBrand === 'all') state.dexModel = 'all';
    var pool = dexPool();
    if (state.dexBody !== 'all' && !pool.some(function (m) { return m.body === state.dexBody; })) state.dexBody = 'all';
    if (state.dexModel !== 'all') {
      var mm = modelById[state.dexModel];
      if (!mm || (state.dexBrand !== 'all' && mm.brand !== state.dexBrand) || (state.dexBody !== 'all' && mm.body !== state.dexBody)) state.dexModel = 'all';
    }
  }

  // 맞춤 찾기: 브랜드·차종 변경 시 존재하지 않는 선택을 자동 초기화
  function sanitizeFinder() {
    var f = state.filters;
    var pool = f.brands.length ? D.models.filter(function (m) { return f.brands.indexOf(m.brand) >= 0; }) : null;
    if (pool && f.body !== 'all' && !pool.some(function (m) { return m.body === f.body; })) f.body = 'all';
    if (f.model !== 'all') {
      var mm = modelById[f.model];
      if (!mm || (pool && pool.indexOf(mm) < 0) || (f.body !== 'all' && mm.body !== f.body)) f.model = 'all';
    }
  }

  function renderGrids() {
    renderFinder();
    renderDex();
  }

  /* ---------- wish / compare ---------- */
  function toggleWish(id) {
    if (!modelById[id]) return;
    var i = state.wish.indexOf(id);
    if (i >= 0) { state.wish.splice(i, 1); toast('찜을 해제했어요.'); }
    else { state.wish.push(id); toast('★ 찜 목록에 담았어요.'); }
    save(LS.wish, state.wish);
    renderGrids();
    if (state.modal && state.modal.type === 'model' && state.modal.id === id) openModel(id, true);
  }

  function toggleCompare(id) {
    if (!modelById[id]) return;
    var i = state.compare.indexOf(id);
    if (i >= 0) { state.compare.splice(i, 1); toast('비교함에서 뺐어요.'); }
    else {
      if (state.compare.length >= 3) { toast('비교함은 최대 3대까지 담을 수 있어요.'); return; }
      state.compare.push(id); toast('⚖️ 비교함에 담았어요 (' + state.compare.length + '/3)');
    }
    save(LS.compare, state.compare);
    renderGrids();
    renderCompareBar();
    if (state.modal && state.modal.type === 'model') openModel(state.modal.id, true);
    if (state.modal && state.modal.type === 'compare') {
      if (state.compare.length < 2) { closeModal(); toast('비교함에 2대 이상 남아야 비교표를 볼 수 있어요.'); }
      else openCompare();
    }
  }

  function renderCompareBar() {
    var bar = $('#compareBar');
    if (!bar) return;
    var n = state.compare.length;
    bar.hidden = n === 0;
    document.body.classList.toggle('compare-active', n > 0);
    $('#compareCount').textContent = n;
    var openBtn = $('#btnCompareOpen');
    openBtn.disabled = n < 2;
    openBtn.setAttribute('aria-disabled', n < 2 ? 'true' : 'false');
    openBtn.textContent = n < 2 ? '1대 더 담기' : '비교하기 (' + n + ')';
  }

  /* ---------- modal ---------- */
  var lastFocus = null;

  function openModalHTML(html) {
    var modal = $('#modal');
    var wasHidden = modal.hidden;
    $('#modalBody').innerHTML = html;
    if (wasHidden) {
      lastFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add('modal-open');
      var sheet = modal.querySelector('.modal-sheet');
      if (sheet) sheet.scrollTop = 0;
    }
  }

  function closeModal() {
    var modal = $('#modal');
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    state.modal = null;
    $('#modalBody').innerHTML = '';
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* ignore */ } }
  }

  function openModel(id, silent) {
    var m = modelById[id];
    if (!m) return;
    state.modal = { type: 'model', id: id };
    var b = brandById[m.brand];
    var img = D.images[m.img];
    var inWish = state.wish.indexOf(id) >= 0;
    var inCmp = state.compare.indexOf(id) >= 0;

    var encar = (m.fuel.length === 1 && m.fuel[0] === '전기')
      ? { label: '엔카 전기·친환경 ↗', url: 'https://www.encar.com/ev/ev_carsearchlist.do?carType=ev' }
      : b.domestic
        ? { label: '엔카 국산차 검색 ↗', url: 'https://www.encar.com/dc/dc_carsearchlist.do?carType=kor' }
        : { label: '엔카 수입차 검색 ↗', url: 'https://www.encar.com/fc/fc_carsearchlist.do?carType=for' };

    var html =
      '<div class="md-media"><img src="' + img.webp + '" alt="' + esc(b.name + ' ' + m.name + ' — ' + img.alt) + '" width="800" height="450" />' +
      '<span class="brand-badge" style="--bc:' + b.color + '">' + esc(b.name) + '</span></div>' +
      '<h2 class="md-title" id="modalTitle">' + esc(m.name) + ' <small>' + esc(m.gen) + '</small></h2>' +
      '<p class="md-tags"><span class="tag">' + esc(m.body) + '</span>' + fuelTags(m) + '<span class="tag tag-year">' + esc(m.years) + '</span></p>' +
      '<div class="md-price"><small>2026.12 참고 시세</small><strong>' + num(m.price[0]) + '~' + num(m.price[1]) + '만원</strong><span>실제 매물 가격·옵션은 공식 사이트에서 확인</span></div>' +
      '<div class="md-actions">' +
        '<button type="button" class="btn ' + (inWish ? 'btn-primary' : 'btn-ghost') + '" data-wish="' + m.id + '" aria-pressed="' + (inWish ? 'true' : 'false') + '">' + (inWish ? '★ 찜함' : '☆ 찜하기') + '</button>' +
        '<button type="button" class="btn ' + (inCmp ? 'btn-primary' : 'btn-ghost') + '" data-cmp="' + m.id + '" aria-pressed="' + (inCmp ? 'true' : 'false') + '">' + (inCmp ? '✓ 비교함에 담김' : '＋ 비교함 담기') + '</button>' +
      '</div>' +
      '<h3 class="md-h">추천 트림</h3><p class="md-p">' + esc(m.trim) + '</p>' +
      '<h3 class="md-h">인기 옵션</h3><div class="opt-chips opt-chips-lg">' + m.opts.map(function (o) { var op = optById[o]; return '<span class="opt-chip is-static">' + (op ? '<span aria-hidden="true">' + op.icon + '</span> ' + esc(op.name) : esc(o)) + '</span>'; }).join('') + '</div>' +
      '<h3 class="md-h">체크포인트</h3><ul class="md-checks">' + m.checks.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
      '<h3 class="md-h">유지비 팁</h3><p class="md-tip"><span aria-hidden="true">💡</span> ' + esc(m.tip) + '</p>' +
      '<h3 class="md-h">이 모델, 공식 사이트에서 검색</h3>' +
      '<div class="md-links">' +
        '<a class="btn btn-primary btn-small" href="' + encar.url + '" target="_blank" rel="noopener noreferrer">' + encar.label + '</a>' +
        '<a class="btn btn-ghost btn-small" href="https://www.kbchachacha.com/public/car/list/kbcar" target="_blank" rel="noopener noreferrer">KB차차차 매물 검색 ↗</a>' +
        '<a class="btn btn-ghost btn-small" href="https://www.kcar.com/bc/search" target="_blank" rel="noopener noreferrer">K Car 차량 검색 ↗</a>' +
        '<a class="btn btn-ghost btn-small" href="https://www.heydealer.com/market/cars?brand=' + b.hd + '" target="_blank" rel="noopener noreferrer">헤이딜러 ' + esc(b.name) + ' 매물 ↗</a>' +
        '<button type="button" class="btn btn-ghost btn-small" data-copy-model="' + m.id + '">📋 모델명 복사</button>' +
      '</div>' +
      '<p class="micro-note">검색창에 모델명(<b>' + esc(m.name) + '</b>)을 붙여넣으면 더 정확하게 찾을 수 있어요. 링크는 각 사이트의 공식 검색 페이지로 연결됩니다.</p>';
    openModalHTML(html);
    if (!silent) {
      var sheet = $('#modal .modal-sheet');
      if (sheet) sheet.focus();
    }
  }

  function openCompare() {
    if (state.compare.length < 2) { toast('비교는 2대 이상 담아야 볼 수 있어요.'); return; }
    state.modal = { type: 'compare' };
    var ids = state.compare;
    var esc2 = esc;

    function row(label, cells) {
      return '<div class="cmp-row"><div class="cmp-label">' + esc2(label) + '</div>' + cells.join('') + '</div>';
    }
    var cols = ids.map(function (id) {
      var m = modelById[id], b = brandById[m.brand], img = D.images[m.img];
      return {
        m: m, b: b, img: img,
        head: '<div class="cmp-cell cmp-head"><div class="cmp-media"><img src="' + img.webp + '" alt="' + esc2(b.name + ' ' + m.name) + '" width="800" height="450" /></div>' +
          '<button type="button" class="cmp-name" data-open="' + m.id + '">' + esc2(m.name) + '</button>' +
          '<span class="cmp-brand" style="--bc:' + b.color + '">' + esc2(b.name) + '</span></div>',
        price: '<div class="cmp-cell cmp-strong">' + num(m.price[0]) + '~' + num(m.price[1]) + '만원</div>',
        years: '<div class="cmp-cell">' + esc2(m.years) + '</div>',
        body: '<div class="cmp-cell">' + esc2(m.body) + '</div>',
        fuel: '<div class="cmp-cell">' + esc2(m.fuel.join(', ')) + '</div>',
        opts: '<div class="cmp-cell"><div class="opt-chips">' + m.opts.map(function (o) { var op = optById[o]; return '<span class="opt-chip">' + (op ? op.icon + ' ' + esc2(op.name) : esc2(o)) + '</span>'; }).join('') + '</div></div>',
        trim: '<div class="cmp-cell">' + esc2(m.trim) + '</div>',
        tip: '<div class="cmp-cell cmp-tip">' + esc2(m.tip) + '</div>',
        rm: '<div class="cmp-cell"><button type="button" class="btn btn-ghost btn-small" data-cmp="' + m.id + '">비교함에서 빼기</button></div>'
      };
    });

    var html =
      '<h2 class="md-title" id="modalTitle">⚖️ 비교함 <small>' + ids.length + '/3</small></h2>' +
      '<p class="micro-note">가격은 2026.12 기준 참고 시세입니다. 실제 매물은 각 공식 사이트에서 확인하세요.</p>' +
      '<div class="cmp-scroll"><div class="cmp-grid" style="--cols:' + ids.length + '">' +
        row('', cols.map(function (c) { return c.head; })) +
        row('참고 시세', cols.map(function (c) { return c.price; })) +
        row('연식', cols.map(function (c) { return c.years; })) +
        row('차종', cols.map(function (c) { return c.body; })) +
        row('연료', cols.map(function (c) { return c.fuel; })) +
        row('인기 옵션', cols.map(function (c) { return c.opts; })) +
        row('추천 트림', cols.map(function (c) { return c.trim; })) +
        row('유지비 팁', cols.map(function (c) { return c.tip; })) +
        row('', cols.map(function (c) { return c.rm; })) +
      '</div></div>';
    openModalHTML(html);
    var sheet = $('#modal .modal-sheet');
    if (sheet) sheet.focus();
  }

  /* ---------- calc ---------- */
  var calcTypes = [
    { id: 'general', label: '일반 승용', rate: 0.07, cap: 0 },
    { id: 'light', label: '경차', rate: 0.04, cap: 750000 },
    { id: 'commercial', label: '승합·화물', rate: 0.05, cap: 0 },
    { id: 'eco', label: '친환경(전기·수소)', rate: 0.07, cap: 1400000 }
  ];
  /* 취득 시기 — 전기차 취득세 감면 한도 (2026-12-28 확인)
     · 2026년: 현행 140만원 한도 (지방세특례제한법 제66조 제4항, 2026.12.31 취득분까지)
     · 2027년: 개정안 90만원 한도 (2026.12.21 행안위·법사위 통과, 12.29 본회의·12.31 공포 전) */
  var calcYears = [
    { id: 'y2026', label: '2026년 취득', ecoCap: 1400000, status: '현행 확정' },
    { id: 'y2027', label: '2027년 취득', ecoCap: 900000, status: '개정안 · 공포 전' }
  ];
  var calcYearDefault = (new Date() >= new Date(2027, 0, 1)) ? 'y2027' : 'y2026';
  var calcRegions = [
    { id: 'seoul', label: '서울', rate: 0.06 },
    { id: 'metro', label: '경기·부산', rate: 0.04 },
    { id: 'daegu', label: '대구', rate: 0 }
  ];
  var calc = { price: 2000, type: 'general', region: 'seoul', year: calcYearDefault, under1600: true, dealer: false, inspect: false, plate: false };

  function renderCalcControls() {
    var tEl = $('#calcTypes');
    if (tEl) tEl.innerHTML = calcTypes.map(function (t) {
      return '<button type="button" class="chip' + (calc.type === t.id ? ' is-on' : '') + '" data-ctype="' + t.id + '" aria-pressed="' + (calc.type === t.id ? 'true' : 'false') + '">' + esc(t.label) + '</button>';
    }).join('');
    var yEl = $('#calcYears');
    if (yEl) yEl.innerHTML = calcYears.map(function (y) {
      return '<button type="button" class="chip' + (calc.year === y.id ? ' is-on' : '') + '" data-cyear="' + y.id + '" aria-pressed="' + (calc.year === y.id ? 'true' : 'false') + '">' + esc(y.label) + ' <small>(' + esc(y.status) + ')</small></button>';
    }).join('');
    var yh = $('#calcYearHelp');
    if (yh) yh.innerHTML = calc.year === 'y2027'
      ? '2027년 전기차 감면 한도는 국회 본회의(12.29 예정)·공포(12.31) 전인 <b>개정안 90만원</b> 기준입니다. 불발되면 2027.1.1 취득분부터 감면 0원. 수소차는 2027년에도 140만원 한도가 유지됩니다.'
      : '2026.12.31까지 취득분은 산출 취득세 <b>140만원</b> 한도 감면이 확정돼 있습니다(수소차는 2027.12.31까지). 2027년 개정안은 90만원 한도(공포 전)입니다.';
    var rEl = $('#calcRegions');
    if (rEl) rEl.innerHTML = calcRegions.map(function (r) {
      return '<button type="button" class="chip' + (calc.region === r.id ? ' is-on' : '') + '" data-cregion="' + r.id + '" aria-pressed="' + (calc.region === r.id ? 'true' : 'false') + '">' + esc(r.label) + (r.rate ? ' ' + Math.round(r.rate * 100) + '%' : ' 면제') + '</button>';
    }).join('');
    var u = $('#calcUnder1600'); if (u) u.checked = !!calc.under1600;
    var d = $('#calcDealer'); if (d) d.checked = !!calc.dealer;
    var ins = $('#calcInspect'); if (ins) ins.checked = !!calc.inspect;
    var p = $('#calcPlate'); if (p) p.checked = !!calc.plate;
  }

  function computeCalc() {
    var priceMan = Math.max(0, Math.min(100000, Number(calc.price) || 0));
    var P = Math.round(priceMan * 10000);
    var t = calcTypes.filter(function (x) { return x.id === calc.type; })[0] || calcTypes[0];
    var yr = calcYears.filter(function (x) { return x.id === calc.year; })[0] || calcYears[0];
    var rawTax = P <= 500000 ? 0 : Math.round(P * t.rate);
    var cap = t.id === 'eco' ? yr.ecoCap : t.cap;
    var discount = cap ? Math.min(rawTax, cap) : 0;
    var tax = rawTax - discount;

    var reg = calcRegions.filter(function (x) { return x.id === calc.region; })[0] || calcRegions[0];
    var bondExempt = calc.under1600 || calc.type === 'light' || calc.type === 'eco';
    var bondRate = bondExempt ? 0 : reg.rate;
    var bond = bondRate > 0 ? Math.ceil(P * bondRate / 5000) * 5000 : 0;
    var bondLoss = Math.round(bond * 0.10);

    var fee = 1000 + 3000;
    var dealer = calc.dealer ? 300000 : 0;
    var inspect = calc.inspect ? 50000 : 0;
    var plate = calc.plate ? 20000 : 0;

    var actualTotal = P + tax + bondLoss + fee + dealer + inspect + plate;
    var cashNeeded = P + tax + bond + fee + dealer + inspect + plate;

    return {
      priceMan: priceMan, P: P, t: t, yr: yr, rawTax: rawTax, discount: discount, tax: tax,
      reg: reg, bondExempt: bondExempt, bondRate: bondRate, bond: bond, bondLoss: bondLoss,
      fee: fee, dealer: dealer, inspect: inspect, plate: plate,
      actualTotal: actualTotal, cashNeeded: cashNeeded
    };
  }

  function renderCalc() {
    renderCalcControls();
    var c = computeCalc();
    var taxNote = '';
    if (c.t.id === 'general') taxNote = '일반 승용 7%' + (c.P <= 500000 ? ' · 취득가액 50만원 이하 비과세' : '');
    else if (c.t.id === 'light') taxNote = '경차 4% · 산출 ' + won(c.rawTax) + ' − 감면 ' + won(c.discount) + ' (75만원 한도)';
    else if (c.t.id === 'commercial') taxNote = '비영업용 승합·화물 5% (경차 승합·화물은 전액 면제)';
    else if (c.yr.id === 'y2027') taxNote = '전기 7% · 산출 ' + won(c.rawTax) + ' − 감면 ' + won(c.discount) + ' (2027년 개정안 90만원 한도 · 12.29 본회의·12.31 공포 전, 불발 시 0원)';
    else taxNote = '전기·수소 7% · 산출 ' + won(c.rawTax) + ' − 감면 ' + won(c.discount) + ' (140만원 한도, 전기차는 2026.12.31 취득분까지)';

    var bondNote;
    if (c.bondExempt) {
      bondNote = calc.type === 'light' ? '경차 — 매입 의무 면제' : calc.type === 'eco' ? '친환경차 — 면제(지역 조례 확인)' : '1,600cc 미만 — 매입 의무 면제';
    } else if (c.bondRate === 0) {
      bondNote = c.reg.label + ' — 이전등록 채권 매입 면제';
    } else {
      bondNote = '매입액 ' + won(c.bond) + ' (' + Math.round(c.bondRate * 100) + '%) · 즉시매도 할인 10% 가정 → 손실 ' + won(c.bondLoss);
    }

    function item(label, sub, value, cls) {
      return '<li class="' + (cls || '') + '"><div class="bd-label"><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><b>' + value + '</b></li>';
    }

    var html =
      '<div class="result-hero">' +
        '<p class="result-eyebrow">총 구매 예상 비용 <small>(실제 부담 · 공채 즉시매도 가정)</small></p>' +
        '<p class="result-total">' + won(c.actualTotal) + '</p>' +
        '<p class="result-sub">차량 가격 ' + num(c.priceMan) + '만원 기준 · 세금·공채 손실·부대비용 포함</p>' +
      '</div>' +
      '<ul class="breakdown">' +
        item('차량 가격', '', won(c.P)) +
        item('취득세', taxNote, won(c.tax)) +
        item('공채 할인 손실 <small>(참고)</small>', bondNote, won(c.bondLoss)) +
        item('이전등록 수수료·인지세', '증지 1,000원 + 인지세 3,000원', won(c.fee)) +
        (c.dealer ? item('매매상사 관리·대행비', '참고 평균 30만원', won(c.dealer)) : '') +
        (c.inspect ? item('성능·상태점검·책임보험', '3~7만원 중 5만원으로 계산', won(c.inspect)) : '') +
        (c.plate ? item('번호판 교체', '1~3만원 중 2만원으로 계산', won(c.plate)) : '') +
        '<li class="bd-total"><div class="bd-label"><span>실제 부담 합계</span></div><b>' + won(c.actualTotal) + '</b></li>' +
      '</ul>' +
      '<div class="result-extra">' +
        '<p><span>등록 당일 통장 필요액 <small>(공채 매입액 포함)</small></span><b>' + won(c.cashNeeded) + '</b></p>' +
        '<p class="micro-note">공채 매입액 ' + won(c.bond) + '은 즉시 되팔면 대부분 돌아오지만, 할인율(5~15%)만큼은 실제 비용이 됩니다.</p>' +
      '</div>' +
      (c.t.id === 'eco' ? (
        c.yr.id === 'y2027'
          ? '<p class="micro-note" style="margin-top:10px;">※ 2027년 전기차 감면은 2026.12.21 행안위·법사위를 통과한 개정안(2027년 90만원 · 2028~2029년 70만원, 2029.12.31까지 연장) 기준 계산입니다. 12.28 현재 본회의 표결 전이며, 불발 시 2027.1.1 취득분부터 감면이 0원이 되어 취득세가 ' + won(c.rawTax) + '이 됩니다. 수소전기차는 2027.12.31까지 140만원 한도가 유지됩니다.</p>'
          : '<p class="micro-note" style="margin-top:10px;">※ 취득세 감면 기준일은 계약일이 아니라 <b>취득일(인도일과 잔금지급일 중 빠른 날)</b>입니다. 2027년 전기차 감면은 개정안(90만원 한도)이 12.29 본회의·12.31 공포를 거쳐야 시행됩니다.</p>'
      ) : '');
    $('#calcResult').innerHTML = html;
  }

  /* ---------- safety ---------- */
  function renderSafety() {
    var grid = $('#safetyLinks');
    if (grid) {
      grid.innerHTML = D.safetyLinks.map(function (l) {
        return '<a class="safety-card" href="' + l.url + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="safety-icon" aria-hidden="true">' + l.icon + '</span>' +
          '<span class="safety-text"><strong>' + esc(l.name) + '</strong><small>' + esc(l.desc) + '</small></span>' +
          '<span class="safety-tag">' + esc(l.tag) + ' ↗</span>' +
        '</a>';
      }).join('');
    }
    var ul = $('#checklist');
    if (ul) {
      ul.innerHTML = D.checklist.map(function (text, i) {
        var on = state.check.indexOf(i) >= 0;
        return '<li class="check-item' + (on ? ' is-on' : '') + '">' +
          '<label><input type="checkbox" data-check="' + i + '"' + (on ? ' checked' : '') + ' />' +
          '<span class="check-box" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
          '<span class="check-text">' + esc(text) + '</span></label></li>';
      }).join('');
    }
    var n = state.check.length;
    var pct = Math.round(n / D.checklist.length * 100);
    var bar = $('#checkProgressBar'); if (bar) bar.style.width = pct + '%';
    var txt = $('#checkProgressText'); if (txt) txt.textContent = n + ' / ' + D.checklist.length + ' 완료' + (n === D.checklist.length ? ' — 안전 기준을 모두 확인했어요! 🎉' : '');
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var el;

    if ((el = t.closest('[data-wish]'))) { ev.preventDefault(); toggleWish(el.getAttribute('data-wish')); return; }
    if ((el = t.closest('[data-cmp]'))) { ev.preventDefault(); toggleCompare(el.getAttribute('data-cmp')); return; }
    if ((el = t.closest('[data-open]'))) { openModel(el.getAttribute('data-open')); return; }
    if ((el = t.closest('[data-close]'))) { closeModal(); return; }

    if ((el = t.closest('.tab'))) { setTab(el.getAttribute('data-tab'), { updateHash: true, scroll: true }); return; }

    if ((el = t.closest('[data-budget]'))) { state.filters.budget = el.getAttribute('data-budget'); afterFilterChange(); return; }
    if ((el = t.closest('[data-brand]'))) {
      var bv = el.getAttribute('data-brand');
      if (bv === '__all') state.filters.brands = [];
      else {
        var i = state.filters.brands.indexOf(bv);
        if (i >= 0) state.filters.brands.splice(i, 1); else state.filters.brands.push(bv);
      }
      sanitizeFinder();
      afterFilterChange(); return;
    }
    if ((el = t.closest('[data-year]'))) { state.filters.year = el.getAttribute('data-year'); afterFilterChange(); return; }
    if ((el = t.closest('[data-km]'))) { state.filters.km = el.getAttribute('data-km'); afterFilterChange(); return; }
    if ((el = t.closest('[data-body]'))) { state.filters.body = el.getAttribute('data-body'); sanitizeFinder(); afterFilterChange(); return; }
    if ((el = t.closest('[data-fmodel]'))) { state.filters.model = el.getAttribute('data-fmodel'); afterFilterChange(); return; }
    if ((el = t.closest('[data-fuel]'))) { state.filters.fuel = el.getAttribute('data-fuel'); afterFilterChange(); return; }
    if ((el = t.closest('[data-opt]'))) {
      var ov = el.getAttribute('data-opt');
      var oi = state.filters.options.indexOf(ov);
      if (oi >= 0) state.filters.options.splice(oi, 1); else state.filters.options.push(ov);
      afterFilterChange(); return;
    }
    if ((el = t.closest('[data-dexbrand]'))) { state.dexBrand = el.getAttribute('data-dexbrand'); sanitizeDex(); renderDexControls(); return; }
    if ((el = t.closest('[data-dexbody]'))) { state.dexBody = el.getAttribute('data-dexbody'); sanitizeDex(); renderDexBodies(); renderDexModels(); renderDex(); return; }
    if ((el = t.closest('[data-dexmodel]'))) {
      var dm = el.getAttribute('data-dexmodel');
      state.dexModel = (dm === 'all' || state.dexModel === dm) ? 'all' : dm;
      renderDexModels(); renderDex(); return;
    }
    if (t.closest('#btnDexReset')) {
      state.dexBrand = 'all'; state.dexBody = 'all'; state.dexModel = 'all';
      renderDexControls(); toast('도감 필터를 초기화했어요.'); return;
    }

    if (t.closest('#btnResetFinder') || t.closest('#btnEmptyReset')) {
      state.filters = { budget: 'all', brands: [], year: 'all', km: 'all', body: 'all', model: 'all', fuel: 'all', options: [] };
      afterFilterChange(); toast('조건을 초기화했어요.'); return;
    }
    if (t.closest('#btnCopyCond')) { copyText(conditionText(), '검색 조건을 복사했어요. 공식 사이트 검색창에 붙여넣어 보세요.'); return; }
    if (t.closest('#btnGotoModels')) { setTab('models', { updateHash: true, scroll: true }); return; }

    if ((el = t.closest('[data-copy-model]'))) {
      var mm = modelById[el.getAttribute('data-copy-model')];
      if (mm) copyText(mm.name, '모델명 "' + mm.name + '"을(를) 복사했어요.');
      return;
    }

    if (t.closest('#btnCompareOpen')) {
      if (state.compare.length < 2) { toast('비교는 2대 이상 담아야 볼 수 있어요.'); return; }
      openCompare(); return;
    }
    if (t.closest('#btnCompareClear')) {
      state.compare = []; save(LS.compare, state.compare);
      renderGrids(); renderCompareBar();
      if (state.modal && state.modal.type === 'compare') closeModal();
      toast('비교함을 비웠어요.'); return;
    }
    if (t.closest('#modalClose')) { closeModal(); return; }
    if (t.closest('#btnResetChecklist')) { state.check = []; save(LS.check, state.check); renderSafety(); toast('체크리스트를 초기화했어요.'); return; }

    if ((el = t.closest('[data-ctype]'))) { calc.type = el.getAttribute('data-ctype'); renderCalc(); return; }
    if ((el = t.closest('[data-cregion]'))) { calc.region = el.getAttribute('data-cregion'); renderCalc(); return; }
    if ((el = t.closest('[data-cyear]'))) { calc.year = el.getAttribute('data-cyear'); renderCalc(); return; }
    if ((el = t.closest('[data-price]'))) {
      calc.price = Number(el.getAttribute('data-price'));
      var pi = $('#calcPrice'); if (pi) pi.value = calc.price;
      renderCalc(); return;
    }
  });

  // 키보드: 카드 미디어 Enter/Space 로 상세 열기
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && $('#modal') && !$('#modal').hidden) { closeModal(); return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.matches && ev.target.matches('.card-media[data-open]')) {
      ev.preventDefault();
      openModel(ev.target.getAttribute('data-open'));
      return;
    }
    if (ev.key === 'Tab' && $('#modal') && !$('#modal').hidden) {
      var f = $$('#modal .modal-sheet a[href], #modal .modal-sheet button, #modal .modal-sheet input, #modal .modal-sheet [tabindex="0"]').filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
    // 탭 화살표 이동
    if (ev.target && ev.target.classList && ev.target.classList.contains('tab') && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      var tabs = $$('.tab');
      var idx = tabs.indexOf(ev.target);
      var next = tabs[(idx + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus(); setTab(next.getAttribute('data-tab'), { updateHash: true });
    }
  });

  document.addEventListener('input', function (ev) {
    if (ev.target && ev.target.id === 'calcPrice') {
      var v = Number(ev.target.value);
      calc.price = isNaN(v) ? 0 : Math.max(0, Math.min(100000, v));
      renderCalc();
    }
  });

  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t) return;
    if (t.id === 'dexSort') { state.dexSort = t.value; renderDex(); return; }
    if (t.id === 'calcUnder1600') { calc.under1600 = t.checked; renderCalc(); return; }
    if (t.id === 'calcDealer') { calc.dealer = t.checked; renderCalc(); return; }
    if (t.id === 'calcInspect') { calc.inspect = t.checked; renderCalc(); return; }
    if (t.id === 'calcPlate') { calc.plate = t.checked; renderCalc(); return; }
    if (t.hasAttribute && t.hasAttribute('data-check')) {
      var i = Number(t.getAttribute('data-check'));
      var pos = state.check.indexOf(i);
      if (t.checked && pos < 0) state.check.push(i);
      if (!t.checked && pos >= 0) state.check.splice(pos, 1);
      state.check.sort(function (a, b) { return a - b; });
      save(LS.check, state.check);
      renderSafety();
      if (state.check.length === D.checklist.length) toast('체크리스트 10항목을 모두 확인했어요! 🎉');
      return;
    }
  });

  function afterFilterChange() {
    sanitizeFinder();
    renderFilterChips();
    renderFinder();
  }

  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (['finder', 'models', 'calc', 'safety'].indexOf(h) >= 0 && h !== state.tab) setTab(h);
  });

  /* ---------- init ---------- */
  function init() {
    renderFilterChips();
    renderFinder();
    renderDexControls();
    renderCompareBar();
    renderCalc();
    renderSafety();

    var h = (location.hash || '').replace('#', '');
    if (['finder', 'models', 'calc', 'safety'].indexOf(h) >= 0) {
      setTab(h);
      if (h !== 'finder') {
        // 딥링크(#models 등)로 열면 해당 패널이 바로 보이게 스크롤
        var panel = document.getElementById('panel-' + h);
        if (panel) {
          var bar = $('.tabbar');
          var offset = (bar ? bar.getBoundingClientRect().height : 0) + ($('.topbar') ? $('.topbar').getBoundingClientRect().height : 0) + 6;
          var top = panel.getBoundingClientRect().top + window.pageYOffset - offset;
          if (top > 0) window.scrollTo(0, top);
        }
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
