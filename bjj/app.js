/* =========================================================
   BJJ 도감 — app.js
   ========================================================= */
(function () {
  'use strict';

  const DATA = window.BJJ_DATA;
  const TECHS = DATA.techniques || [];
  const TECH_MAP = Object.fromEntries(TECHS.map(t => [t.id, t]));
  const SITE_URL = 'https://julg3018-glitch.github.io/sajangnim-biseo/bjj/';

  const CATS = ['전체', '포지션', '서브미션', '가드', '패스', '스윕', '테이크다운', '이스케이프'];
  const LEVELS = ['전체', '화이트', '블루', '퍼플'];
  const MODES = [
    { v: '전체', label: '전체' },
    { v: 'gi', label: '기 (Gi)' },
    { v: 'nogi', label: '노기 (No-Gi)' },
    { v: 'both', label: '공통' }
  ];
  const CAT_CLASS = {
    '포지션': 'pos', '서브미션': 'sub', '가드': 'guard', '패스': 'pass',
    '스윕': 'sweep', '테이크다운': 'td', '이스케이프': 'esc'
  };
  const CAT_ICON = {
    '포지션': '🧭', '서브미션': '🔥', '가드': '🛡️', '패스': '↔️',
    '스윕': '🔄', '테이크다운': '💥', '이스케이프': '🚪'
  };
  const MODE_LABEL = { gi: '기 (Gi)', nogi: '노기 (No-Gi)', both: '공통' };
  const LS_FAV = 'bjj_favorites_v1';
  const LS_KNOW = 'bjj_knowledge_best_v1';
  const LS_STYLE = 'bjj_style_best_v1';
  const LS_CHECKLIST = 'bjj_checklist_v1';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }

  /* ---------------- State ---------------- */
  const state = {
    tab: 'dex',
    filters: { cat: '전체', level: '전체', mode: '전체' },
    query: '',
    favOnly: false,
    favs: new Set(loadJSON(LS_FAV, [])),
    glossaryQuery: '',
    lastFocus: null,
    modalTechId: null,
    rankSource: 'p4p',
    rankCat: 'all'
  };

  /* ---------------- Toast ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  /* ---------------- Tabs ---------------- */
  const TABS = ['dex', 'map', 'quiz', 'rankings', 'ref'];
  function switchTab(tab, opts) {
    if (!TABS.includes(tab)) tab = 'dex';
    state.tab = tab;
    $$('.tab').forEach(btn => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    TABS.forEach(t => {
      const panel = $('#panel-' + t);
      if (panel) panel.hidden = t !== tab;
    });
    if (!opts || opts.scroll !== false) {
      const panel = $('#panel-' + tab);
      const anchorEl = opts && opts.anchor ? document.getElementById(opts.anchor) : null;
      const target = () => {
        const stickyBottom = $('.tabbar').getBoundingClientRect().bottom;
        const isAnchor = !!(anchorEl && anchorEl.getClientRects().length);
        const baseEl = isAnchor ? anchorEl : panel;
        const pTop = baseEl.getBoundingClientRect().top + window.scrollY;
        return Math.max(0, pTop - stickyBottom + (isAnchor ? -8 : 4));
      };
      const jump = () => {
        try { window.scrollTo({ top: target(), behavior: 'instant' }); }
        catch (e) { window.scrollTo(0, target()); }
      };
      jump();
      requestAnimationFrame(jump);
      setTimeout(jump, 90);
      setTimeout(jump, 360);
    }
    try {
      history.replaceState(null, '', '#' + tab);
    } catch (e) { /* ignore */ }
  }

  function initTabs() {
    $$('.tab').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    const tabbar = $('.tabbar-inner');
    tabbar.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const idx = TABS.indexOf(state.tab);
      const next = e.key === 'ArrowRight' ? (idx + 1) % TABS.length : (idx - 1 + TABS.length) % TABS.length;
      switchTab(TABS[next], { scroll: false });
      const target = $('.tab[data-tab="' + TABS[next] + '"]');
      if (target) target.focus();
      e.preventDefault();
    });
    document.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (goto) {
        const anchor = goto.dataset.anchor;
        switchTab(goto.dataset.goto, anchor ? { anchor: anchor } : undefined);
      }
    });
    const hash = (location.hash || '').replace('#', '');
    if (TABS.includes(hash)) switchTab(hash, { scroll: false });
    else switchTab('dex', { scroll: false });
  }

  /* ---------------- Filters ---------------- */
  function buildChips(container, values, current, onPick) {
    container.innerHTML = '';
    values.forEach(v => {
      const val = typeof v === 'string' ? v : v.v;
      const label = typeof v === 'string' ? v : v.label;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (current === val ? ' is-active' : '');
      b.textContent = label;
      b.dataset.value = val;
      b.setAttribute('aria-pressed', current === val ? 'true' : 'false');
      b.addEventListener('click', () => onPick(val));
      container.appendChild(b);
    });
  }

  function initFilters() {
    const catBox = $('.chips[data-filter="cat"]');
    const lvlBox = $('.chips[data-filter="level"]');
    const modeBox = $('.chips[data-filter="mode"]');

    buildChips(catBox, CATS, state.filters.cat, v => {
      state.filters.cat = v;
      refreshChips();
      renderDex();
    });
    buildChips(lvlBox, LEVELS, state.filters.level, v => { state.filters.level = v; refreshChips(); renderDex(); });
    buildChips(modeBox, MODES, state.filters.mode, v => { state.filters.mode = v; refreshChips(); renderDex(); });

    const search = $('#dexSearch');
    const clear = $('#dexClear');
    search.addEventListener('input', () => {
      state.query = search.value.trim();
      clear.hidden = !state.query;
      renderDex();
    });
    clear.addEventListener('click', () => {
      search.value = '';
      state.query = '';
      clear.hidden = true;
      search.focus();
      renderDex();
    });
    const favToggle = $('#favToggle');
    favToggle.addEventListener('click', () => {
      state.favOnly = !state.favOnly;
      favToggle.setAttribute('aria-pressed', state.favOnly ? 'true' : 'false');
      renderDex();
    });
    $('#dexReset').addEventListener('click', resetFilters);
    $('#emptyReset').addEventListener('click', resetFilters);
  }

  function refreshChips() {
    $$('.chips[data-filter="cat"] .chip').forEach(c => {
      const on = c.dataset.value === state.filters.cat;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('.chips[data-filter="level"] .chip').forEach(c => {
      const on = c.dataset.value === state.filters.level;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('.chips[data-filter="mode"] .chip').forEach(c => {
      const on = c.dataset.value === state.filters.mode;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function resetFilters() {
    state.filters = { cat: '전체', level: '전체', mode: '전체' };
    state.query = '';
    state.favOnly = false;
    const search = $('#dexSearch');
    if (search) search.value = '';
    const clear = $('#dexClear');
    if (clear) clear.hidden = true;
    const favToggle = $('#favToggle');
    if (favToggle) favToggle.setAttribute('aria-pressed', 'false');
    refreshChips();
    renderDex();
  }

  function modeMatches(mode, filter) {
    if (filter === '전체') return true;
    if (filter === 'gi') return mode === 'gi' || mode === 'both';
    if (filter === 'nogi') return mode === 'nogi' || mode === 'both';
    if (filter === 'both') return mode === 'both';
    return true;
  }

  function filteredTechs() {
    const q = state.query.toLowerCase();
    return TECHS.filter(t => {
      if (state.filters.cat !== '전체' && t.cat !== state.filters.cat) return false;
      if (state.filters.level !== '전체' && t.level !== state.filters.level) return false;
      if (!modeMatches(t.mode, state.filters.mode)) return false;
      if (state.favOnly && !state.favs.has(t.id)) return false;
      if (q) {
        const hay = [t.ko, t.en, t.cat, t.summary, t.level, MODE_LABEL[t.mode]].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function shortScore(t) {
    if (t.cat === '서브미션') return '서브미션 승리 🏆';
    if (t.cat === '이스케이프') return '점수 없음 · 방어';
    const idx = t.score.indexOf('IBJJF');
    if (idx === -1) return t.score.split('.')[0];
    let s = t.score.slice(idx);
    const cut = s.search(/[.(]/);
    if (cut > 0) s = s.slice(0, cut);
    return s.trim();
  }

  function techCardHTML(t) {
    const fav = state.favs.has(t.id);
    return (
      '<article class="tcard" role="button" tabindex="0" data-tech="' + t.id + '" aria-label="' + esc(t.ko) + ' 상세 보기">' +
        '<div class="tcard-top">' +
          '<span class="pill cat-' + CAT_CLASS[t.cat] + '">' + CAT_ICON[t.cat] + ' ' + esc(t.cat) + '</span>' +
          '<span class="pill pill-level lv-' + t.level + '">' + esc(t.level) + '</span>' +
          '<span class="pill pill-mode">' + esc(MODE_LABEL[t.mode]) + '</span>' +
        '</div>' +
        '<button type="button" class="tcard-fav" data-fav="' + t.id + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="' + esc(t.ko) + ' 즐겨찾기">★</button>' +
        '<h3 class="tcard-title">' + esc(t.ko) + '</h3>' +
        '<p class="tcard-en">' + esc(t.en) + '</p>' +
        '<p class="tcard-summary">' + esc(t.summary) + '</p>' +
        '<div class="tcard-foot">' +
          '<span class="tcard-score">' + esc(shortScore(t)) + '</span>' +
          '<span class="tcard-actions">' +
            '<button type="button" class="tcard-video" data-video="' + t.id + '" aria-label="' + esc(t.ko) + ' 영상 보기">▶ 영상</button>' +
            '<span class="tcard-more">자세히 →</span>' +
          '</span>' +
        '</div>' +
      '</article>'
    );
  }

  function renderDex() {
    const list = filteredTechs();
    const grid = $('#techGrid');
    grid.innerHTML = list.map(techCardHTML).join('');
    const isEmpty = list.length === 0;
    $('#dexEmpty').hidden = !isEmpty;
    const count = $('#dexCount');
    const hasFilter = state.query || state.filters.cat !== '전체' || state.filters.level !== '전체' || state.filters.mode !== '전체' || state.favOnly;
    count.innerHTML = hasFilter
      ? '전체 <strong>' + TECHS.length + '</strong>개 중 <strong>' + list.length + '</strong>개 기술'
      : '전체 <strong>' + TECHS.length + '</strong>개 기술 · 화이트벨트 필수부터 퍼플벨트 핵심까지';
    $('#dexReset').hidden = !hasFilter;
  }

  function initTechGrid() {
    const grid = $('#techGrid');
    grid.addEventListener('click', (e) => {
      const videoBtn = e.target.closest('[data-video]');
      if (videoBtn) {
        e.stopPropagation();
        openVideo(videoBtn.dataset.video);
        return;
      }
      const favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        e.stopPropagation();
        toggleFav(favBtn.dataset.fav);
        return;
      }
      const card = e.target.closest('.tcard');
      if (card) openTech(card.dataset.tech);
    });
    grid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-fav]') || e.target.closest('[data-video]')) return;
      const card = e.target.closest('.tcard');
      if (card) { e.preventDefault(); openTech(card.dataset.tech); }
    });
  }

  function videoUrl(id) { return 'https://www.youtube.com/watch?v=' + id; }
  function ytSearchUrl(query) {
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
  }
  function openVideo(id) {
    const v = (DATA.videos || {})[id];
    if (v && v.id) {
      window.open(videoUrl(v.id), '_blank', 'noopener,noreferrer');
    } else {
      openTech(id, { scrollToVideo: true });
    }
  }

  function toggleFav(id) {
    if (state.favs.has(id)) state.favs.delete(id);
    else state.favs.add(id);
    saveJSON(LS_FAV, Array.from(state.favs));
    const on = state.favs.has(id);
    $$('[data-fav="' + id + '"]').forEach(b => b.setAttribute('aria-pressed', on ? 'true' : 'false'));
    if (state.modalTechId === id) updateModalFav();
    if (state.favOnly) renderDex();
  }

  /* ---------------- Technique modal ---------------- */
  const modal = $('#techModal');
  const sheet = $('.modal-sheet', modal);

  function openTech(id, opts) {
    const t = TECH_MAP[id];
    if (!t) return;
    if (modal.hidden) state.lastFocus = document.activeElement;
    state.modalTechId = id;
    $('#modalKicker').innerHTML =
      '<span class="pill cat-' + CAT_CLASS[t.cat] + '">' + CAT_ICON[t.cat] + ' ' + esc(t.cat) + '</span>' +
      '<span class="pill pill-level lv-' + esc(t.level) + '">' + esc(t.level) + '</span>' +
      '<span class="pill pill-mode">' + esc(MODE_LABEL[t.mode]) + '</span>';
    $('#modalTitle').textContent = t.ko;
    $('#modalEn').textContent = t.en;

    const chainHTML = (t.chain || []).map(cid => {
      const c = TECH_MAP[cid];
      if (!c) return '';
      return '<button type="button" class="tchip" data-tech="' + c.id + '">' + esc(c.ko) + ' <span>→</span></button>';
    }).join('');

    const counters = (t.counters || []).filter(c => c && c !== '—');
    const counterHTML = counters.length
      ? '<ul class="m-counter">' + counters.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>'
      : '<p class="m-counter-empty">방어보다 먼저 자세를 지키는 것이 최선입니다.</p>';

    const vid = (DATA.videos || {})[t.id];
    const ytTutorial = ytSearchUrl(t.ko + ' ' + t.en + ' bjj tutorial');
    const ytMatch = ytSearchUrl(t.en + ' bjj competition highlights');
    const videoHTML =
      '<div class="m-section m-video" id="modalVideo">' +
        '<h4 class="m-h4">🎬 영상으로 배우기</h4>' +
        (vid && vid.id
          ? '<a class="m-video-card" href="' + videoUrl(vid.id) + '" target="_blank" rel="noopener noreferrer">' +
              '<span class="m-video-thumb"><img src="https://i.ytimg.com/vi/' + esc(vid.id) + '/mqdefault.jpg" alt="" loading="lazy" width="160" height="90" /><span class="m-video-play" aria-hidden="true">▶</span></span>' +
              '<span class="m-video-info">' +
                '<span class="m-video-badge">✓ 확인된 YouTube 직접 영상</span>' +
                '<strong class="m-video-title">' + esc(vid.title) + '</strong>' +
                '<span class="m-video-ch">' + esc(vid.channel) + ' · YouTube에서 보기 ↗</span>' +
              '</span>' +
            '</a>'
          : '') +
        '<div class="m-video-links">' +
          '<a class="m-search-link" href="' + ytTutorial + '" target="_blank" rel="noopener noreferrer">▶ 튜토리얼 영상 검색</a>' +
          '<a class="m-search-link" href="' + ytMatch + '" target="_blank" rel="noopener noreferrer">▶ 경기 실전/하이라이트</a>' +
        '</div>' +
        '<p class="m-video-note">직접 영상은 채널명·제목을 확인해 연결했고, 검색 링크로는 최신 튜토리얼·경기 영상을 찾아볼 수 있어요.</p>' +
      '</div>';

    $('#modalBody').innerHTML =
      '<p class="m-summary">' + esc(t.summary) + '</p>' +
      videoHTML +
      '<div class="m-section">' +
        '<h4 class="m-h4">🎯 핵심 포인트</h4>' +
        '<ol class="m-steps">' + t.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' +
      '</div>' +
      '<div class="m-section">' +
        '<div class="m-box m-score"><b>📊 IBJJF 점수</b>' + esc(t.score) + '</div>' +
      '</div>' +
      '<div class="m-section">' +
        '<div class="m-box m-warn"><b>⚠️ 위험 · 주의사항</b>' + esc(t.danger) + '</div>' +
      '</div>' +
      '<div class="m-section">' +
        '<h4 class="m-h4">🔗 이어지는 연계 기술</h4>' +
        '<div class="m-chips">' + (chainHTML || '<span class="m-counter-empty">연계 기술 정보 없음</span>') + '</div>' +
      '</div>' +
      '<div class="m-section">' +
        '<h4 class="m-h4">🛡️ 대표 카운터 · 방어법</h4>' + counterHTML +
      '</div>';

    updateModalFav();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const mBody = $('#modalBody');
    mBody.scrollTop = 0;
    sheet.focus();
    if (opts && opts.scrollToVideo) {
      const vs = $('#modalVideo');
      if (vs) {
        const vr = vs.getBoundingClientRect();
        const br = mBody.getBoundingClientRect();
        mBody.scrollTop += Math.max(0, vr.top - br.top - 10);
      }
    }
  }

  function updateModalFav() {
    const on = state.modalTechId && state.favs.has(state.modalTechId);
    const btn = $('#modalFavBtn');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('#modalFavLabel').textContent = on ? '즐겨찾기 해제' : '즐겨찾기';
  }

  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    state.modalTechId = null;
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      try { state.lastFocus.focus(); } catch (e) { /* ignore */ }
    }
  }

  function initModal() {
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-modal]')) { closeModal(); return; }
      const link = e.target.closest('.tchip[data-tech]');
      if (link) { openTech(link.dataset.tech); return; }
    });
    $('#modalFavBtn').addEventListener('click', () => {
      if (state.modalTechId) toggleFav(state.modalTechId);
    });
    document.addEventListener('keydown', (e) => {
      if (modal.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (e.key === 'Tab') {
        const focusables = $$('button, [href], input, [tabindex]:not([tabindex="-1"])', sheet).filter(el => !el.disabled && el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------------- Position map ---------------- */
  function renderFlow() {
    $('#flowMap').innerHTML = (DATA.flowStages || []).map(s =>
      '<li class="flow-step">' +
        '<div class="flow-top"><span class="flow-num">' + esc(s.num) + '</span><span class="flow-ic" aria-hidden="true">' + s.ic + '</span></div>' +
        '<h3>' + esc(s.ko) + '</h3>' +
        '<p class="flow-en">' + esc(s.en) + '</p>' +
        '<p class="flow-desc">' + esc(s.desc) + '</p>' +
        '<div class="flow-tag">' + esc(s.tag) + '</div>' +
      '</li>'
    ).join('');
  }

  function renderPositions() {
    $('#posGrid').innerHTML = (DATA.positionsMap || []).map(p => {
      const techChips = (p.techs || []).map(id => {
        const t = TECH_MAP[id];
        if (!t) return '';
        return '<button type="button" class="pos-tech" data-tech="' + t.id + '">' + esc(t.ko) + '</button>';
      }).join('');
      return (
        '<article class="pos-card" id="pos-' + esc(p.id) + '">' +
          '<div class="pos-head">' +
            '<div><h3 class="pos-title">' + esc(p.ko) + '</h3><p class="pos-en">' + esc(p.en) + '</p></div>' +
            '<span class="adv-badge adv-' + p.adv + '">' + esc(p.advLabel) + '</span>' +
          '</div>' +
          '<div class="pos-score">📊 ' + esc(p.score) + '</div>' +
          '<div class="pos-cols">' +
            '<div class="pos-col top"><h5>🔴 상위(탑) 전략</h5><ul>' + p.top.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
            '<div class="pos-col bot"><h5>🔵 하위(바텀) 전략</h5><ul>' + p.bottom.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
          '</div>' +
          '<div class="pos-foot"><span class="pos-foot-label">주요 기술</span>' + techChips + '</div>' +
        '</article>'
      );
    }).join('');
  }

  function initPositions() {
    $('#panel-map').addEventListener('click', (e) => {
      const chip = e.target.closest('.pos-tech[data-tech]');
      if (chip) openTech(chip.dataset.tech);
    });
  }

  /* ---------------- Glossary ---------------- */
  function renderGlossary() {
    const q = state.glossaryQuery.trim().toLowerCase();
    const list = (DATA.glossary || []).filter(g => !q || (g.term + ' ' + g.en + ' ' + g.def).toLowerCase().includes(q));
    $('#glossaryCount').textContent = list.length + '개 용어';
    $('#glossaryEmpty').hidden = list.length !== 0;
    const re = q ? new RegExp('(' + escRe(state.glossaryQuery.trim()) + ')', 'gi') : null;
    function hl(text) {
      const safe = esc(text);
      if (!re) return safe;
      return safe.replace(re, '<mark>$1</mark>');
    }
    $('#glossaryGrid').innerHTML = list.map(g =>
      '<div class="gloss-item">' +
        '<p class="gloss-term">' + hl(g.term) + ' <small>' + hl(g.en) + '</small></p>' +
        '<p class="gloss-def">' + hl(g.def) + '</p>' +
      '</div>'
    ).join('');
  }

  function initGlossary() {
    const input = $('#glossarySearch');
    input.addEventListener('input', () => {
      state.glossaryQuery = input.value;
      renderGlossary();
    });
    renderGlossary();
  }

  /* ---------------- Clipboard / Share ---------------- */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fallback below */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  async function shareText(text) {
    if (navigator.share) {
      try {
        await navigator.share({ title: '🥋 BJJ 도감 — 주짓수 퀴즈', text: text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    const ok = await copyText(text);
    toast(ok ? '공유 텍스트를 복사했어요. 붙여넣기만 하면 돼요!' : '복사가 안 돼요. 텍스트를 길게 눌러 복사해 주세요.');
  }

  /* ---------------- Quiz ---------------- */
  const quiz = {
    mode: null,        // 'knowledge' | 'style'
    questions: [],
    idx: 0,
    score: 0,
    answered: false,
    records: [],       // knowledge: boolean[]
    styleCounts: null,
    shareText: ''
  };
  const quizStage = $('#quizStage');
  const quizHome = $('#quizHome');

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function computeTier(score) {
    return score >= 9 ? { key: 'black', name: '블랙벨트', icon: '🥋', title: '룰 마스터!', desc: 'IBJJF 점수·페널티·기술 원리를 완벽에 가깝게 꿰고 있어요. 이제 매트 위에서 직접 보여줄 차례입니다.' }
      : score >= 7 ? { key: 'brown', name: '브라운벨트', icon: '🥋', title: '룰까지 꿰고 있어요', desc: '경기 흐름과 점수 체계를 잘 이해하고 있어요. 3초 룰과 페널티 누적만 한 번 더 확인하면 블랙벨트!' }
      : score >= 5 ? { key: 'purple', name: '퍼플벨트', icon: '🥋', title: '중급자 눈이 열렸어요', desc: '기본 점수표는 확실히 잡았어요. 어드밴티지·금지 기술·연속 점수 규칙을 도감에서 복습해 보세요.' }
      : score >= 3 ? { key: 'blue', name: '블루벨트', icon: '🥋', title: '기본기는 충실해요', desc: '기본 용어와 점수 감각이 잡혀가고 있어요. 틀린 문제의 해설을 다시 읽고 도감에서 해당 기술을 찾아보세요.' }
      : { key: 'white', name: '화이트벨트', icon: '🥋', title: '이제 막 매트에 발을 디뎠어요', desc: '괜찮아요! 점수표와 용어만 익혀도 금방 올라갑니다. 도감의 화이트벨트 기술부터 하나씩 훑어보세요.' };
  }

  function updateBestLabels() {
    const kb = loadJSON(LS_KNOW, null);
    const kbEl = $('#knowledgeBest');
    if (kb && typeof kb.score === 'number') {
      const tier = computeTier(kb.score);
      kbEl.innerHTML = '최고 기록: <b>' + kb.score + '/10 · ' + esc(tier.name) + '</b>';
    } else {
      kbEl.textContent = '아직 기록 없음 · 10문항 랜덤';
    }
    const sb = loadJSON(LS_STYLE, null);
    const sbEl = $('#styleBest');
    if (sb && sb.type && DATA.styleTypes[sb.type]) {
      sbEl.innerHTML = '지난 결과: <b>' + esc(DATA.styleTypes[sb.type].name) + '</b>';
    } else {
      sbEl.textContent = '아직 결과 없음 · 7문항';
    }
  }

  function startKnowledge() {
    quiz.mode = 'knowledge';
    const picked = shuffle(DATA.quizPool).slice(0, 10);
    quiz.questions = picked.map(q => {
      const correct = q.a;
      const opts = shuffle(q.options.map((text, i) => ({ text, correct: i === correct })));
      return { q: q.q, exp: q.exp, opts: opts, correctIdx: opts.findIndex(o => o.correct) };
    });
    quiz.idx = 0;
    quiz.score = 0;
    quiz.records = [];
    quiz.answered = false;
    quizHome.hidden = true;
    quizStage.hidden = false;
    renderKnowledgeQuestion();
  }

  function renderKnowledgeQuestion() {
    quiz.answered = false;
    const total = quiz.questions.length;
    const item = quiz.questions[quiz.idx];
    const keys = ['A', 'B', 'C', 'D'];
    quizStage.innerHTML =
      '<div class="quiz-card">' +
        '<div class="quiz-top">' +
          '<span class="quiz-mode-label">📜 IBJJF 룰·기술 상식 퀴즈</span>' +
          '<span class="quiz-counter">Q ' + (quiz.idx + 1) + ' / ' + total + '</span>' +
        '</div>' +
        '<div class="progress" aria-hidden="true"><div class="progress-fill" style="width:' + ((quiz.idx) / total * 100) + '%"></div></div>' +
        '<h3 class="q-text" id="qText">' + esc(item.q) + '</h3>' +
        '<div class="options" id="qOptions" role="group" aria-labelledby="qText">' +
          item.opts.map((o, i) =>
            '<button type="button" class="option" data-opt="' + i + '"><span class="option-key">' + keys[i] + '</span><span>' + esc(o.text) + '</span></button>'
          ).join('') +
        '</div>' +
        '<div id="qFeedback"></div>' +
      '</div>';

    $$('#qOptions .option', quizStage).forEach(btn => {
      btn.addEventListener('click', () => answerKnowledge(parseInt(btn.dataset.opt, 10)));
    });
  }

  function answerKnowledge(chosen) {
    if (quiz.answered) return;
    quiz.answered = true;
    const item = quiz.questions[quiz.idx];
    const total = quiz.questions.length;
    const correct = chosen === item.correctIdx;
    if (correct) quiz.score++;
    quiz.records.push(correct);

    $$('#qOptions .option', quizStage).forEach((btn, i) => {
      btn.disabled = true;
      if (i === item.correctIdx) btn.classList.add('is-correct');
      else if (i === chosen) btn.classList.add('is-wrong');
      else btn.classList.add('is-dim');
    });
    const fill = $('.progress-fill', quizStage);
    if (fill) fill.style.width = ((quiz.idx + 1) / total * 100) + '%';

    const fb = $('#qFeedback', quizStage);
    fb.innerHTML =
      '<div class="explain-box ' + (correct ? 'good' : 'bad') + '">' +
        '<p class="explain-title">' + (correct ? '✅ 정답!' : '❌ 아쉽지만 정답은 "' + esc(item.opts[item.correctIdx].text) + '"') + '</p>' +
        '<p>' + esc(item.exp) + '</p>' +
      '</div>' +
      '<div class="quiz-actions">' +
        '<button type="button" class="btn btn-ghost" id="quizHomeBack">퀴즈 홈</button>' +
        '<button type="button" class="btn btn-primary" id="quizNext">' + (quiz.idx + 1 >= total ? '결과 보기 →' : '다음 문제 →') + '</button>' +
      '</div>';

    $('#quizNext').addEventListener('click', () => {
      if (quiz.idx + 1 >= total) { showKnowledgeResult(); return; }
      quiz.idx++;
      renderKnowledgeQuestion();
      const q = $('#qText', quizStage);
      if (q) q.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    $('#quizHomeBack').addEventListener('click', goQuizHome);
  }

  function showKnowledgeResult() {
    const total = quiz.questions.length;
    const tier = computeTier(quiz.score);
    const best = loadJSON(LS_KNOW, null);
    if (!best || quiz.score > best.score) saveJSON(LS_KNOW, { score: quiz.score, at: Date.now() });
    updateBestLabels();

    const shareText =
      '🥋 주짓수 상식 퀴즈 결과: ' + quiz.score + '/' + total + ' — ' + tier.name + '!\n' +
      '나도 한판 풀어보기 → ' + SITE_URL;

    quizStage.innerHTML =
      '<div class="result-card' + (tier.key === 'black' || tier.key === 'brown' ? ' gold' : '') + '">' +
        '<p class="result-kicker">IBJJF RULE QUIZ RESULT</p>' +
        '<div class="result-emblem emblem-' + tier.key + '" aria-hidden="true">' + tier.icon + '</div>' +
        '<h3 class="result-title">' + esc(tier.name) + '</h3>' +
        '<p class="result-sub">' + esc(tier.title) + '</p>' +
        '<p class="result-score">' + quiz.score + ' / ' + total + '<span> 정답</span></p>' +
        '<div class="mini-results">' +
          quiz.records.map((ok, i) => '<span class="mini-badge">Q' + (i + 1) + ' ' + (ok ? '✅' : '❌') + '</span>').join('') +
        '</div>' +
        '<p class="result-desc">' + esc(tier.desc) + '</p>' +
        '<div class="result-section"><h4>공유 텍스트</h4><div class="share-box" id="shareBox">' + esc(shareText) + '</div></div>' +
        '<div class="share-actions">' +
          '<button type="button" class="btn btn-primary" id="shareBtn">📤 친구에게 공유</button>' +
          '<button type="button" class="btn btn-ghost" id="copyBtn">📋 결과 복사</button>' +
        '</div>' +
        '<div class="share-actions result-again">' +
          '<button type="button" class="btn btn-gold" id="retryBtn">🔄 다시 도전 (10문항 랜덤)</button>' +
          '<button type="button" class="btn btn-ghost" id="homeBtn">다른 퀴즈 보기</button>' +
        '</div>' +
      '</div>';

    bindShareButtons(shareText);
    $('#retryBtn').addEventListener('click', startKnowledge);
    $('#homeBtn').addEventListener('click', goQuizHome);
  }

  /* ---- Style test ---- */
  const STYLE_ORDER = ['guard', 'pressure', 'back', 'hunter'];

  function startStyle() {
    quiz.mode = 'style';
    quiz.questions = DATA.styleQuestions;
    quiz.idx = 0;
    quiz.styleCounts = { guard: 0, pressure: 0, back: 0, hunter: 0 };
    quiz.records = [];
    quiz.answered = false;
    quizHome.hidden = true;
    quizStage.hidden = false;
    renderStyleQuestion();
  }

  function renderStyleQuestion() {
    quiz.answered = false;
    const total = quiz.questions.length;
    const item = quiz.questions[quiz.idx];
    const keys = ['A', 'B', 'C', 'D'];
    quizStage.innerHTML =
      '<div class="quiz-card">' +
        '<div class="quiz-top">' +
          '<span class="quiz-mode-label gold">🎭 내 주짓수 플레이 스타일 테스트</span>' +
          '<span class="quiz-counter">Q ' + (quiz.idx + 1) + ' / ' + total + '</span>' +
        '</div>' +
        '<div class="progress" aria-hidden="true"><div class="progress-fill gold" style="width:' + (quiz.idx / total * 100) + '%"></div></div>' +
        '<h3 class="q-text" id="qText">' + esc(item.q) + '</h3>' +
        '<div class="options" id="qOptions" role="group" aria-labelledby="qText">' +
          item.options.map((o, i) =>
            '<button type="button" class="option" data-opt="' + i + '"><span class="option-key">' + keys[i] + '</span><span>' + esc(o.text) + '</span></button>'
          ).join('') +
        '</div>' +
        '<div class="quiz-actions"><button type="button" class="btn btn-ghost" id="quizHomeBack">퀴즈 홈</button><span class="quiz-counter">가장 끌리는 답을 골라주세요</span></div>' +
      '</div>';

    $$('#qOptions .option', quizStage).forEach(btn => {
      btn.addEventListener('click', () => answerStyle(parseInt(btn.dataset.opt, 10)));
    });
    $('#quizHomeBack').addEventListener('click', goQuizHome);
  }

  function answerStyle(chosen) {
    if (quiz.answered) return;
    quiz.answered = true;
    const item = quiz.questions[quiz.idx];
    const chosenType = item.options[chosen].type;
    quiz.styleCounts[chosenType]++;
    quiz.records.push(chosenType);

    $$('#qOptions .option', quizStage).forEach((btn, i) => {
      btn.disabled = true;
      if (i === chosen) btn.classList.add('is-correct');
      else btn.classList.add('is-dim');
    });
    const fill = $('.progress-fill', quizStage);
    if (fill) fill.style.width = ((quiz.idx + 1) / quiz.questions.length * 100) + '%';

    setTimeout(() => {
      if (quiz.idx + 1 >= quiz.questions.length) { showStyleResult(); return; }
      quiz.idx++;
      renderStyleQuestion();
    }, 240);
  }

  function dominantStyle() {
    const c = quiz.styleCounts;
    const max = Math.max(...STYLE_ORDER.map(k => c[k]));
    const winners = STYLE_ORDER.filter(k => c[k] === max);
    if (winners.length !== 1) return 'balanced';
    return winners[0];
  }

  function showStyleResult() {
    const key = dominantStyle();
    const type = DATA.styleTypes[key];
    const best = loadJSON(LS_STYLE, null);
    saveJSON(LS_STYLE, { type: key, at: Date.now() });
    updateBestLabels();

    const sigs = (type.signature || []).map(id => TECH_MAP[id]).filter(Boolean);
    const shareText =
      '🥋 내 주짓수 플레이 스타일: ' + type.name + ' — ' + type.tagline + '\n' +
      '시그니처 기술: ' + sigs.map(s => s.ko).join(' · ') + '\n' +
      '나도 테스트해보기 → ' + SITE_URL;

    quizStage.innerHTML =
      '<div class="result-card' + (type.accent === 'gold' ? ' gold' : '') + '">' +
        '<p class="result-kicker">BJJ PLAY STYLE TEST</p>' +
        '<div class="result-emblem" aria-hidden="true">' + type.icon + '</div>' +
        '<h3 class="result-title">' + esc(type.name) + '</h3>' +
        '<p class="result-sub">' + esc(type.tagline) + '</p>' +
        '<p class="result-desc">' + type.desc + '</p>' +
        '<div class="result-section"><h4>나의 키워드</h4><div class="result-chips">' +
          type.keywords.map(k => '<span class="kw-chip">#' + esc(k) + '</span>').join('') +
        '</div></div>' +
        '<div class="result-section"><h4>추천 시그니처 기술</h4><div class="sig-list">' +
          sigs.map((s, i) =>
            '<button type="button" class="sig-item" data-tech="' + s.id + '">' +
              '<span class="sig-item-ic" aria-hidden="true">' + ['🥇', '🥈', '🥉'][i] + '</span>' +
              '<span><b>' + esc(s.ko) + '</b><small>' + esc(s.summary) + '</small></span>' +
              '<span class="go">보기 →</span>' +
            '</button>'
          ).join('') +
        '</div></div>' +
        '<div class="training-tip"><b>💡 한 줄 훈련 팁</b><br>' + esc(type.tip) + '</div>' +
        '<div class="result-section"><h4>공유 텍스트</h4><div class="share-box" id="shareBox">' + esc(shareText) + '</div></div>' +
        '<div class="share-actions">' +
          '<button type="button" class="btn btn-primary" id="shareBtn">📤 친구에게 공유</button>' +
          '<button type="button" class="btn btn-ghost" id="copyBtn">📋 결과 복사</button>' +
        '</div>' +
        '<div class="share-actions result-again">' +
          '<button type="button" class="btn btn-gold" id="retryBtn">🔄 다시 테스트</button>' +
          '<button type="button" class="btn btn-ghost" id="homeBtn">다른 퀴즈 보기</button>' +
        '</div>' +
      '</div>';

    quizStage.querySelectorAll('.sig-item[data-tech]').forEach(btn => {
      btn.addEventListener('click', () => openTech(btn.dataset.tech));
    });
    bindShareButtons(shareText);
    $('#retryBtn').addEventListener('click', startStyle);
    $('#homeBtn').addEventListener('click', goQuizHome);
  }

  function bindShareButtons(text) {
    const shareBtn = $('#shareBtn');
    const copyBtn = $('#copyBtn');
    if (shareBtn) shareBtn.addEventListener('click', () => shareText(text));
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const ok = await copyText(text);
      toast(ok ? '결과 텍스트를 복사했어요! 📋' : '복사가 안 돼요. 텍스트를 길게 눌러 복사해 주세요.');
    });
  }

  function goQuizHome() {
    quiz.mode = null;
    quizStage.hidden = true;
    quizStage.innerHTML = '';
    quizHome.hidden = false;
    updateBestLabels();
  }

  function initQuiz() {
    $('#startKnowledge').addEventListener('click', startKnowledge);
    $('#startStyle').addEventListener('click', startStyle);
    updateBestLabels();
  }

  /* ---------------- Rankings ---------------- */
  const RANK = DATA.rankings || { boards: {}, ibjjf: {}, sources: [] };
  const RANK_CATS = [
    { v: 'all', label: '전체', boards: ['gi-m', 'nogi-m', 'gi-w', 'nogi-w'] },
    { v: 'gi', label: '기(Gi)', boards: ['gi-m'] },
    { v: 'nogi', label: '노기(No-Gi)', boards: ['nogi-m'] },
    { v: 'women', label: '여성(Women)', boards: ['gi-w', 'nogi-w'] }
  ];
  const RANK_SOURCES = [
    { v: 'p4p', label: 'FloGrappling P4P' },
    { v: 'ibjjf', label: 'IBJJF 공식 포인트' }
  ];
  const COUNTRY_FLAG = { BRA: '🇧🇷', USA: '🇺🇸', POL: '🇵🇱', RSA: '🇿🇦', AUS: '🇦🇺', CAN: '🇨🇦', JPN: '🇯🇵', GBR: '🇬🇧' };

  function fmtPts(p) {
    const n = Number(p);
    return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(p);
  }

  function buildRankingCards(fighters) {
    return fighters.map(f => {
      const sig = (f.sig || []).map(id => {
        const t = TECH_MAP[id];
        if (!t) return '';
        return '<button type="button" class="rank-sig-btn" data-tech="' + t.id + '" aria-label="' + esc(t.ko) + ' 기술 도감 보기">' + esc(t.ko) + ' →</button>';
      }).join('');
      const flag = COUNTRY_FLAG[f.country] ? COUNTRY_FLAG[f.country] + ' ' : '';
      return (
        '<li class="rank-card' + (f.rank <= 3 ? ' is-top' : '') + '">' +
          '<div class="rank-card-top">' +
            '<span class="rank-num" aria-label="' + f.rank + '위">' + f.rank + '</span>' +
            '<div class="rank-id">' +
              '<p class="rank-name">' + esc(f.name) + '</p>' +
              '<p class="rank-ko">' + esc(f.ko) + '</p>' +
              '<p class="rank-sub">' + flag + esc(f.country) + ' · ' + esc(f.team) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="rank-tags">' +
            '<span class="rank-tag weight">체급 ' + esc(f.weight) + '</span>' +
          '</div>' +
          '<ul class="rank-titles">' + (f.titles || []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
          (sig ? '<div class="rank-sig"><span class="rank-sig-label">주특기</span>' + sig + '</div>' : '') +
          '<a class="rank-video" href="' + ytSearchUrl(f.name + ' bjj highlights') + '" target="_blank" rel="noopener noreferrer">▶ 하이라이트 영상 보기</a>' +
        '</li>'
      );
    }).join('');
  }

  function renderRankings() {
    const boardsEl = $('#rankBoards');
    if (!boardsEl) return;
    const cat = RANK_CATS.find(c => c.v === state.rankCat) || RANK_CATS[0];
    const isIb = state.rankSource === 'ibjjf';
    let html = '';
    cat.boards.forEach(bid => {
      if (isIb) {
        const b = (RANK.ibjjf || {})[bid];
        if (!b) return;
        html +=
          '<section class="rank-board" aria-label="' + esc(b.label) + ' IBJJF 공식 랭킹">' +
            '<div class="rank-board-head">' +
              '<div><p class="rank-board-kicker">IBJJF OFFICIAL · POINTS</p><h3>' + esc(b.label) + ' 공식 포인트 랭킹</h3></div>' +
              '<a class="rank-origin" href="' + b.url + '" target="_blank" rel="noopener noreferrer">IBJJF 원본 ↗</a>' +
            '</div>' +
            '<p class="rank-board-src">IBJJF 공식 · 2025-2026 시즌 · ' + esc(RANK.ibjjfUpdated || '2026-12-21') + ' 갱신 · 최근 3개 시즌 포인트 합산</p>' +
            '<ol class="ib-list">' + b.rows.map(r =>
              '<li class="ib-row">' +
                '<span class="ib-rank">' + r.rank + '</span>' +
                '<span class="ib-name">' + esc(r.name) + '<small>' + esc(r.team) + '</small></span>' +
                '<span class="ib-pts">' + fmtPts(r.pts) + '점</span>' +
              '</li>'
            ).join('') + '</ol>' +
          '</section>';
      } else {
        const b = (RANK.boards || {})[bid];
        if (!b) return;
        html +=
          '<section class="rank-board" aria-label="' + esc(b.label) + ' P4P 랭킹">' +
            '<div class="rank-board-head">' +
              '<div><p class="rank-board-kicker">FLOGRAPPLING · POUND FOR POUND</p><h3>' + esc(b.label) + ' P4P 랭킹</h3></div>' +
              '<a class="rank-origin" href="' + b.url + '" target="_blank" rel="noopener noreferrer">원본 보기 ↗</a>' +
            '</div>' +
            '<p class="rank-board-src">' + esc(b.source) + ' · ' + esc(b.updated) + ' 갱신</p>' +
            '<ol class="rank-grid">' + buildRankingCards(b.fighters) + '</ol>' +
          '</section>';
      }
    });
    boardsEl.innerHTML = html;

    const total = cat.boards.reduce((n, bid) => {
      const b = isIb ? (RANK.ibjjf || {})[bid] : (RANK.boards || {})[bid];
      return n + (b ? (isIb ? b.rows.length : b.fighters.length) : 0);
    }, 0);
    $('#rankMeta').innerHTML = isIb
      ? 'IBJJF 공식 포인트 랭킹 · <strong>' + total + '</strong>명 · 2026-12-21 갱신'
      : 'FloGrappling P4P 랭킹 · <strong>' + total + '</strong>명 · 2026-12-15 갱신';
    const origin = $('#rankOriginTop');
    if (origin) origin.href = isIb ? (RANK.ibjjfUrl || 'https://ibjjf.com/2026-athletes-ranking') : 'https://www.flograppling.com/rankings';
  }

  function refreshRankChips() {
    $$('#rankSourceChips .chip').forEach(c => {
      const on = c.dataset.value === state.rankSource;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#rankCatChips .chip').forEach(c => {
      const on = c.dataset.value === state.rankCat;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function initRankings() {
    if (!RANK || !RANK.boards) return;
    const srcBox = $('#rankSources');
    if (srcBox) {
      srcBox.innerHTML = (RANK.sources || []).map(s =>
        '<a class="rank-source-link" href="' + s.url + '" target="_blank" rel="noopener noreferrer">' +
          '<span>' + esc(s.name) + '</span><small>' + esc(s.desc) + '</small> ↗' +
        '</a>'
      ).join('');
    }
    buildChips($('#rankSourceChips'), RANK_SOURCES, state.rankSource, v => {
      state.rankSource = v;
      refreshRankChips();
      renderRankings();
    });
    buildChips($('#rankCatChips'), RANK_CATS.map(c => ({ v: c.v, label: c.label })), state.rankCat, v => {
      state.rankCat = v;
      refreshRankChips();
      renderRankings();
    });
    refreshRankChips();
    renderRankings();
    const boardsEl = $('#rankBoards');
    if (boardsEl) {
      boardsEl.addEventListener('click', (e) => {
        const chip = e.target.closest('.rank-sig-btn[data-tech]');
        if (chip) openTech(chip.dataset.tech);
      });
    }
  }

  /* ---------------- Beginner guide (v2.1) ---------------- */
  const BEGIN = DATA.beginner || {};
  const bg = {
    open: new Set(),
    checked: new Set(loadJSON(LS_CHECKLIST, []))
  };

  function scrollToEl(el) {
    if (!el) return;
    const stickyBottom = $('.tabbar').getBoundingClientRect().bottom;
    const top = el.getBoundingClientRect().top + window.scrollY - stickyBottom - 4;
    try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
    catch (e) { window.scrollTo(0, Math.max(0, top)); }
  }

  function renderQuickRules() {
    const el = $('#rules3');
    if (!el) return;
    el.innerHTML = (BEGIN.quickRules || []).map(r =>
      '<article class="rule-card rule-' + esc(r.color) + '">' +
        '<div class="rule-top"><span class="rule-num" aria-hidden="true">' + esc(r.num) + '</span><span class="rule-ic" aria-hidden="true">' + r.icon + '</span></div>' +
        '<h4 class="rule-title">' + esc(r.title) + '</h4>' +
        '<p class="rule-desc">' + esc(r.desc) + '</p>' +
        '<span class="rule-tag">' + esc(r.tag) + '</span>' +
      '</article>'
    ).join('');
  }

  function renderSituations() {
    const el = $('#sitGrid');
    if (!el) return;
    el.innerHTML = (BEGIN.situations || []).map((s, i) => {
      const open = bg.open.has(i);
      return '<button type="button" class="qs-card' + (open ? ' is-open' : '') + '" data-sit="' + i + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="sitAns' + i + '">' +
        '<span class="qs-top"><span class="qs-idx">Q' + (i + 1) + '</span><span class="qs-hint">' + (open ? '다시 누르면 접혀요' : '눌러서 정답 보기') + '</span></span>' +
        '<span class="qs-q">' + esc(s.q) + '</span>' +
        '<span class="qs-answer" id="sitAns' + i + '"' + (open ? '' : ' hidden') + '>' +
          '<span class="qs-pts tone-' + esc(s.tone) + '">' + esc(s.pts) + '</span>' +
          '<span class="qs-label">' + esc(s.label) + '</span>' +
          '<span class="qs-exp">' + esc(s.exp) + '</span>' +
        '</span>' +
      '</button>';
    }).join('');
    updateSitProgress();
  }

  function updateSitProgress() {
    const total = (BEGIN.situations || []).length;
    const n = bg.open.size;
    const count = $('#sitCount');
    if (count) count.innerHTML = '정답 확인 <b>' + n + '</b> / ' + total + ' — 카드를 누르면 정답이 펼쳐져요';
    const reset = $('#sitReset');
    if (reset) reset.hidden = n === 0;
  }

  function initSituations() {
    const grid = $('#sitGrid');
    if (!grid) return;
    grid.addEventListener('click', (e) => {
      const card = e.target.closest('.qs-card');
      if (!card) return;
      const i = parseInt(card.dataset.sit, 10);
      const ans = card.querySelector('.qs-answer');
      const hint = card.querySelector('.qs-hint');
      const open = !bg.open.has(i);
      if (open) bg.open.add(i); else bg.open.delete(i);
      card.classList.toggle('is-open', open);
      card.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (ans) ans.hidden = !open;
      if (hint) hint.textContent = open ? '다시 누르면 접혀요' : '눌러서 정답 보기';
      updateSitProgress();
    });
    const reset = $('#sitReset');
    if (reset) reset.addEventListener('click', () => {
      bg.open.clear();
      renderSituations();
    });
  }

  function renderFouls() {
    const el = $('#foulList');
    if (!el) return;
    el.innerHTML = (BEGIN.fouls || []).map((f, i) =>
      '<article class="foul-item">' +
        '<div class="foul-head"><span class="foul-rank">' + (i + 1) + '</span><span class="foul-ic" aria-hidden="true">' + f.icon + '</span><h4 class="foul-title">' + esc(f.title) + '</h4></div>' +
        '<p class="foul-why"><b>왜 위험?</b> ' + esc(f.why) + '</p>' +
        '<p class="foul-alt"><b>대신 이렇게</b> ' + esc(f.alt) + '</p>' +
      '</article>'
    ).join('');
    const note = $('#foulNote');
    if (note) note.textContent = BEGIN.foulNote || '';
  }

  function renderBelts() {
    const el = $('#beltTrack');
    if (!el) return;
    el.innerHTML = (BEGIN.belts || []).map(b =>
      '<li class="belt-item">' +
        '<span class="belt-bar" style="background:' + esc(b.color) + '" aria-hidden="true"></span>' +
        '<span class="belt-name">' + esc(b.ko) + '</span>' +
        '<span class="belt-en">' + esc(b.en) + '</span>' +
        '<span class="belt-phase">' + esc(b.phase) + '</span>' +
        '<span class="belt-period">' + esc(b.period) + '</span>' +
      '</li>'
    ).join('');
    const note = $('#beltNote');
    if (note) note.textContent = BEGIN.beltNote || '';
  }

  function renderGiCompare() {
    const el = $('#giTable');
    if (!el) return;
    const head = '<div class="gi-row gi-head-row" role="row">' +
      '<span class="gi-label" role="columnheader">구분</span>' +
      '<span class="gi-col gi-col-gi" role="columnheader">🥋 기 (Gi)</span>' +
      '<span class="gi-col gi-col-nogi" role="columnheader">🩳 노기 (No-Gi)</span>' +
      '</div>';
    el.innerHTML = head + (BEGIN.giCompare || []).map(r =>
      '<div class="gi-row" role="row">' +
        '<span class="gi-label" role="rowheader">' + esc(r.label) + '</span>' +
        '<span class="gi-col" role="cell">' + esc(r.gi) + '</span>' +
        '<span class="gi-col" role="cell">' + esc(r.nogi) + '</span>' +
      '</div>'
    ).join('');
  }

  function renderChecklist() {
    const el = $('#checkList');
    if (!el) return;
    el.innerHTML = (BEGIN.checklist || []).map(c => {
      const done = bg.checked.has(c.id);
      return '<label class="check-item' + (done ? ' is-done' : '') + '">' +
        '<input type="checkbox" data-check="' + esc(c.id) + '"' + (done ? ' checked' : '') + ' />' +
        '<span class="check-text"><strong>' + esc(c.text) + '</strong><small>' + esc(c.tip) + '</small></span>' +
      '</label>';
    }).join('');
    updateChecklistUI();
  }

  function updateChecklistUI() {
    const total = (BEGIN.checklist || []).length;
    const valid = (BEGIN.checklist || []).filter(c => bg.checked.has(c.id)).length;
    const count = $('#checkCount');
    if (count) count.innerHTML = '준비 완료 <b>' + valid + '</b> / ' + total;
    const fill = $('#checkFill');
    if (fill) fill.style.width = (total ? (valid / total * 100) : 0) + '%';
    const reset = $('#checkReset');
    if (reset) reset.disabled = valid === 0;
  }

  function initBeginner() {
    if (!BEGIN.quickRules) return;
    renderQuickRules();
    renderSituations();
    initSituations();
    renderFouls();
    renderBelts();
    renderGiCompare();
    renderChecklist();

    const list = $('#checkList');
    if (list) {
      list.addEventListener('change', (e) => {
        const cb = e.target.closest('input[data-check]');
        if (!cb) return;
        const items = BEGIN.checklist || [];
        const before = items.filter(c => bg.checked.has(c.id)).length;
        if (cb.checked) bg.checked.add(cb.dataset.check); else bg.checked.delete(cb.dataset.check);
        const after = items.filter(c => bg.checked.has(c.id)).length;
        saveJSON(LS_CHECKLIST, items.filter(c => bg.checked.has(c.id)).map(c => c.id));
        const item = cb.closest('.check-item');
        if (item) item.classList.toggle('is-done', cb.checked);
        updateChecklistUI();
        if (after === items.length && before < items.length) toast('첫날 준비 완료! 🥋 자신 있게 가세요!');
      });
    }
    const reset = $('#checkReset');
    if (reset) reset.addEventListener('click', () => {
      bg.checked.clear();
      saveJSON(LS_CHECKLIST, []);
      renderChecklist();
    });

    $$('.bg-jump a').forEach(a => {
      a.addEventListener('click', (e) => {
        const id = (a.getAttribute('href') || '').replace('#', '');
        const target = document.getElementById(id);
        if (!target) return;
        e.preventDefault();
        scrollToEl(target);
      });
    });
  }

  /* ---------------- Init ---------------- */
  function init() {
    initTabs();
    initFilters();
    initTechGrid();
    initModal();
    renderFlow();
    renderPositions();
    initPositions();
    initGlossary();
    initQuiz();
    initRankings();
    initBeginner();
    renderDex();
    refreshChips();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
