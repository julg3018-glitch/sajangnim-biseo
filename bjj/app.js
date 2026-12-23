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
  const LS_EVENT_FAVS = 'bjj_event_favs_v1';
  const LS_ANALYZER = 'bjj_analyzer_recent_v1';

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
    rankMode: 'gi',
    rankGender: 'all',
    evFilter: 'all',
    evView: 'list',
    evDate: null,
    evMonth: null,
    eventFavs: new Set(loadJSON(LS_EVENT_FAVS, [])),
    modalStack: [],
    flow: { path: [], idx: 0, comboId: null }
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
  const TABS = ['dex', 'find', 'map', 'quiz', 'rankings', 'events', 'ref'];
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
    // v2.5 클린 카드: 제목 + 핵심 배지(분류·난이도·기/노기) + ▶ 영상 (설명·스텝·점수는 클릭 시 모달에서)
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
        '<div class="tcard-foot">' +
          '<span class="tcard-more">자세히 →</span>' +
          '<span class="tcard-actions">' +
            '<button type="button" class="tcard-video" data-video="' + t.id + '" aria-label="' + esc(t.ko) + ' 영상 보기">▶ 영상</button>' +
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

  function renderModalNav(id) {
    const prevBtn = $('#modalPrevBtn');
    const trail = $('#modalTrail');
    if (!prevBtn || !trail) return;
    if (state.modalStack.length) {
      const prev = TECH_MAP[state.modalStack[state.modalStack.length - 1]];
      prevBtn.hidden = false;
      prevBtn.title = prev ? prev.ko + '(으)로 돌아가기' : '';
    } else {
      prevBtn.hidden = true;
      prevBtn.removeAttribute('title');
    }
    const ids = state.modalStack.concat([id]);
    const start = Math.max(0, ids.length - 4);
    let html = '';
    if (start > 0) html += '<span class="mtrail-more" aria-hidden="true">…</span><span class="mtrail-sep" aria-hidden="true">›</span>';
    ids.slice(start).forEach((tid, k) => {
      const i = start + k;
      const tt = TECH_MAP[tid];
      if (!tt) return;
      if (i === ids.length - 1) {
        html += '<span class="mtrail-cur" aria-current="page">' + esc(tt.ko) + '</span>';
      } else {
        html += '<button type="button" class="mtrail-step" data-mtrail="' + i + '" title="' + esc(tt.ko) + '로 돌아가기">' + esc(tt.ko) + '</button><span class="mtrail-sep" aria-hidden="true">›</span>';
      }
    });
    trail.innerHTML = html;
  }

  function modalGoBack() {
    if (!state.modalStack.length) return;
    const prev = state.modalStack.pop();
    openTech(prev);
  }

  function modalGoTo(index) {
    if (isNaN(index) || index < 0 || index >= state.modalStack.length) return;
    const target = state.modalStack[index];
    state.modalStack = state.modalStack.slice(0, index);
    openTech(target);
  }

  function openTech(id, opts) {
    const t = TECH_MAP[id];
    if (!t) return;
    const o = opts || {};
    if (modal.hidden) {
      state.lastFocus = document.activeElement;
      state.modalStack = [];
    } else if (o.fromChain && state.modalTechId && state.modalTechId !== id) {
      state.modalStack.push(state.modalTechId);
    }
    state.modalTechId = id;
    $('#modalKicker').innerHTML =
      '<span class="pill cat-' + CAT_CLASS[t.cat] + '">' + CAT_ICON[t.cat] + ' ' + esc(t.cat) + '</span>' +
      '<span class="pill pill-level lv-' + esc(t.level) + '">' + esc(t.level) + '</span>' +
      '<span class="pill pill-mode">' + esc(MODE_LABEL[t.mode]) + '</span>';
    $('#modalTitle').textContent = t.ko;
    $('#modalEn').textContent = t.en;
    renderModalNav(id);

    const chainHTML = (t.chain || []).map(cid => {
      const c = TECH_MAP[cid];
      if (!c) return '';
      return '<button type="button" class="tchip" data-tech="' + c.id + '">' + esc(c.ko) + ' <span>→</span></button>';
    }).join('');
    const altIds = (DATA.altLinks || {})[t.id] || [];
    const altHTML = altIds.map(cid => {
      const c = TECH_MAP[cid];
      if (!c) return '';
      return '<button type="button" class="tchip tchip-alt" data-tech="' + c.id + '">' + esc(c.ko) + ' <span>→</span></button>';
    }).join('');

    const defenseTip = t.defenseTip
      ? '<div class="m-box m-defense-tip"><b>💡 핵심 방어 원칙</b>' + esc(t.defenseTip) + '</div>'
      : '';
    const flowNodeId = ftNodeForTech(t.id);
    const flowLink = flowNodeId
      ? '<button type="button" class="btn btn-ghost btn-small m-flow-link" data-ft-go="' + esc(flowNodeId) + '">🧭 흐름 트리에서 이 기술 보기 <span aria-hidden="true">→</span></button>'
      : '';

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
      '<div class="m-section m-next">' +
        '<h4 class="m-h4">🔗 다음 연계 기술 <span class="m-h4-arrow" aria-hidden="true">→</span></h4>' +
        '<div class="m-chips">' + (chainHTML || '<span class="m-counter-empty">연계 기술 정보 없음</span>') + '</div>' +
      '</div>' +
      '<div class="m-section m-alt">' +
        '<h4 class="m-h4">🧯 막혔을 때 대안 <span class="m-h4-arrow" aria-hidden="true">→</span></h4>' +
        '<div class="m-chips">' + (altHTML || '<span class="m-counter-empty">대안 기술 정보 없음</span>') + '</div>' +
      '</div>' +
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
      '<div class="m-section m-defense" id="modalDefense">' +
        '<h4 class="m-h4">🛡️ 카운터 · 방어법</h4>' +
        defenseTip +
        '<p class="m-defense-sub">상대가 이 기술을 걸었을 때 — 카운터 칩을 누르면 해당 기술로 바로 이동합니다.</p>' +
        counterListHTML(t) +
        flowLink +
      '</div>';

    updateModalFav();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const mBody = $('#modalBody');
    mBody.scrollTop = 0;
    sheet.focus();
    if (o.scrollToVideo) {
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
    state.modalStack = [];
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      try { state.lastFocus.focus(); } catch (e) { /* ignore */ }
    }
  }

  function initModal() {
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-modal]')) { closeModal(); return; }
      const link = e.target.closest('.tchip[data-tech]');
      if (link) { openTech(link.dataset.tech, { fromChain: true }); return; }
      const ftGo = e.target.closest('[data-ft-go]');
      if (ftGo) { ftGoFlow(ftGo.dataset.ftGo); return; }
      const trailStep = e.target.closest('.mtrail-step[data-mtrail]');
      if (trailStep) { modalGoTo(parseInt(trailStep.dataset.mtrail, 10)); return; }
      if (e.target.closest('#modalPrevBtn')) { modalGoBack(); return; }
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

  /* ---------------- Flow tree (v2.5 · 알고리즘 타고타고) ---------------- */
  const FT = (DATA.flowTree && DATA.flowTree.nodes) ? DATA.flowTree : null;
  const FT_STAGE = {
    standing: { label: '스탠딩', cls: 'st-stand' },
    guard: { label: '가드', cls: 'st-guard' },
    pass: { label: '패스', cls: 'st-pass' },
    control: { label: '컨트롤', cls: 'st-control' },
    finish: { label: '피니시', cls: 'st-finish' },
    defense: { label: '방어·탈출', cls: 'st-defense' }
  };
  const FT_KIND = {
    success: '⚡ 성공 / 유리',
    counter: '🔄 상대가 막음 / 전환',
    danger: '🛡️ 내가 깔림 / 위기',
    restart: '↺ 다시 시작 / 루트 탐색'
  };

  function ftNode(id) { return (FT && FT.nodes[id]) ? FT.nodes[id] : null; }
  function ftCombo(id) { return ((FT && FT.combos) || []).find(c => c.id === id) || null; }
  function ftNodeForTech(techId) {
    if (!FT) return null;
    const nodes = FT.nodes || {};
    const keys = Object.keys(nodes);
    for (let i = 0; i < keys.length; i++) {
      if (nodes[keys[i]] && nodes[keys[i]].tech === techId) return keys[i];
    }
    return null;
  }
  function ftPathTo(nodeId) {
    if (!FT || !ftNode(nodeId)) return null;
    const prev = {};
    const q = [FT.start];
    const seen = {};
    seen[FT.start] = true;
    while (q.length) {
      const cur = q.shift();
      if (cur === nodeId) break;
      const n = ftNode(cur);
      if (!n) continue;
      (n.branches || []).forEach(b => {
        if (!seen[b.to] && ftNode(b.to)) { seen[b.to] = true; prev[b.to] = cur; q.push(b.to); }
      });
    }
    if (nodeId !== FT.start && !prev[nodeId]) return null;
    const path = [nodeId];
    let cur = nodeId;
    let guard = 0;
    while (cur !== FT.start && guard++ < 200) { cur = prev[cur]; path.unshift(cur); }
    return path;
  }
  function ftGoFlow(nodeId) {
    const path = ftPathTo(nodeId);
    if (!path) return;
    state.flow.comboId = null;
    state.flow.path = path;
    state.flow.idx = path.length - 1;
    closeModal();
    switchTab('map');
    renderFlowTree(0);
  }

  function ftRenderCombos() {
    const box = $('#ftCombos');
    if (!box) return;
    box.innerHTML = ((FT && FT.combos) || []).map(c => {
      const on = state.flow.comboId === c.id;
      const pathText = c.path.map(pid => { const n = ftNode(pid); return n ? n.ko : pid; }).join(' › ');
      return '<button type="button" class="ft-combo' + (on ? ' is-active' : '') + '" data-ft-combo="' + esc(c.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="ft-combo-num">' + esc(c.num || '') + ' 추천 콤보</span>' +
        '<span class="ft-combo-title">' + esc(c.title) + '</span>' +
        '<span class="ft-combo-path">' + esc(pathText) + '</span>' +
      '</button>';
    }).join('');
  }

  function ftTrailHTML() {
    const f = state.flow;
    const combo = ftCombo(f.comboId);
    return f.path.map((nid, i) => {
      const n = ftNode(nid);
      if (!n) return '';
      const cls = 'ft-trail-step' + (i === f.idx ? ' is-current' : '') + (combo && i > f.idx ? ' is-pending' : '');
      return '<li><button type="button" class="' + cls + '" data-ft-jump="' + i + '"' + (i === f.idx ? ' aria-current="step"' : '') + ' title="' + esc(n.ko) + '로 이동">' + esc(n.ko) + '</button></li>';
    }).join('');
  }

  function ftCardHTML(n) {
    const f = state.flow;
    const st = FT_STAGE[n.stage] || { label: n.stage, cls: '' };
    const tech = TECH_MAP[n.tech];
    const branches = (n.branches || []).map(b => {
      const bn = ftNode(b.to);
      return '<button type="button" class="ft-branch k-' + esc(b.kind) + '" data-ft-to="' + esc(b.to) + '">' +
        '<span class="ft-b-kind">' + esc(FT_KIND[b.kind] || b.kind) + '</span>' +
        '<span class="ft-b-text">' + esc(b.label || (bn ? bn.ko : b.to)) + '</span>' +
        '<span class="ft-b-arrow" aria-hidden="true">→</span>' +
      '</button>';
    }).join('');
    return '<article class="ft-card">' +
      '<div class="ft-card-top">' +
        '<span class="ft-stage ' + st.cls + '">' + esc(st.label) + '</span>' +
        '<span class="ft-stepcount">경로 ' + (f.idx + 1) + '단계째 · 다음 분기 ' + (n.branches || []).length + '개</span>' +
      '</div>' +
      '<h3 class="ft-title">' + esc(n.ko) + '</h3>' +
      '<p class="ft-en">' + esc(n.en) + '</p>' +
      '<p class="ft-goal"><span aria-hidden="true">🎯</span> ' + esc(n.goal) + '</p>' +
      (tech ? '<div class="ft-card-actions"><button type="button" class="btn btn-ghost ft-detail" data-ft-tech="' + esc(n.tech) + '">상세·영상 보기 <span aria-hidden="true">→</span></button></div>' : '') +
      '<p class="ft-q">이 상황에서 뭘 할까?</p>' +
      '<div class="ft-branches">' + branches + '</div>' +
    '</article>';
  }

  function renderFlowTree(dir) {
    if (!FT) return;
    const f = state.flow;
    if (!f.path.length || !ftNode(f.path[f.idx])) {
      f.path = [FT.start];
      f.idx = 0;
      f.comboId = null;
    }
    const n = ftNode(f.path[f.idx]);
    const trail = $('#ftTrail');
    if (trail) trail.innerHTML = ftTrailHTML();
    const backBtn = $('#ftBack');
    if (backBtn) backBtn.disabled = f.idx <= 0;
    const combo = ftCombo(f.comboId);
    const bar = $('#ftComboBar');
    if (bar) {
      if (combo) {
        const atEnd = f.idx >= f.path.length - 1;
        bar.hidden = false;
        bar.innerHTML =
          '<p class="ft-combo-status"><b>' + esc((combo.num || '') + ' ' + combo.title) + '</b><span>' + (f.idx + 1) + ' / ' + f.path.length + ' 단계' + (atEnd ? ' · 완주 🎉' : '') + '</span></p>' +
          '<div class="ft-combo-actions">' +
            '<button type="button" class="ft-nav-btn" id="ftComboPrev"' + (f.idx <= 0 ? ' disabled' : '') + '>← 이전 단계</button>' +
            '<button type="button" class="ft-nav-btn ft-combo-next" id="ftComboNext"' + (atEnd ? ' disabled' : '') + '>' + (atEnd ? '완료 🎉' : '다음 단계 →') + '</button>' +
            '<button type="button" class="ft-nav-btn" id="ftComboExit" aria-label="콤보 종료">✕ 종료</button>' +
          '</div>';
      } else {
        bar.hidden = true;
        bar.innerHTML = '';
      }
    }
    const wrap = $('#ftCardWrap');
    if (wrap) {
      const anim = dir === 1 ? ' ft-in-right' : dir === -1 ? ' ft-in-left' : ' ft-in-fade';
      wrap.innerHTML = '<div class="ft-card-wrap' + anim + '">' + ftCardHTML(n) + '</div>';
    }
    ftRenderCombos();
  }

  function ftBranch(to) {
    if (!ftNode(to)) return;
    const f = state.flow;
    const combo = ftCombo(f.comboId);
    if (combo && f.path[f.idx + 1] === to) {
      f.idx += 1;
      renderFlowTree(1);
      return;
    }
    f.comboId = null;
    f.path = f.path.slice(0, f.idx + 1).concat([to]);
    f.idx = f.path.length - 1;
    renderFlowTree(1);
  }

  function initFlowTree() {
    if (!FT) return;
    const root = $('#panel-map');
    if (!root) return;
    root.addEventListener('click', (e) => {
      const comboBtn = e.target.closest('[data-ft-combo]');
      if (comboBtn) {
        const c = ftCombo(comboBtn.dataset.ftCombo);
        if (c) {
          state.flow.comboId = c.id;
          state.flow.path = c.path.slice();
          state.flow.idx = 0;
          renderFlowTree(0);
        }
        return;
      }
      const jump = e.target.closest('[data-ft-jump]');
      if (jump) {
        const i = parseInt(jump.dataset.ftJump, 10);
        if (!isNaN(i) && i >= 0 && i < state.flow.path.length) {
          const dir = i < state.flow.idx ? -1 : 0;
          state.flow.comboId = null;
          state.flow.path = state.flow.path.slice(0, i + 1);
          state.flow.idx = i;
          renderFlowTree(dir);
        }
        return;
      }
      const to = e.target.closest('[data-ft-to]');
      if (to) { ftBranch(to.dataset.ftTo); return; }
      const techBtn = e.target.closest('[data-ft-tech]');
      if (techBtn) { openTech(techBtn.dataset.ftTech); return; }
      if (e.target.closest('#ftBack')) {
        const f = state.flow;
        if (f.idx > 0) {
          f.comboId = null;
          f.idx -= 1;
          f.path = f.path.slice(0, f.idx + 1);
          renderFlowTree(-1);
        }
        return;
      }
      if (e.target.closest('#ftReset')) {
        state.flow.comboId = null;
        state.flow.path = [FT.start];
        state.flow.idx = 0;
        renderFlowTree(-1);
        return;
      }
      if (e.target.closest('#ftComboNext')) {
        const f = state.flow;
        if (f.comboId && f.idx < f.path.length - 1) { f.idx += 1; renderFlowTree(1); }
        return;
      }
      if (e.target.closest('#ftComboPrev')) {
        const f = state.flow;
        if (f.comboId && f.idx > 0) { f.idx -= 1; renderFlowTree(-1); }
        return;
      }
      if (e.target.closest('#ftComboExit')) {
        const f = state.flow;
        f.comboId = null;
        f.path = f.path.slice(0, f.idx + 1);
        renderFlowTree(0);
        return;
      }
    });
    renderFlowTree(0);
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

  /* ---------------- Rankings (v2.6: Gi/No-Gi + podium + athlete avatars) ---------------- */
  const RANK = DATA.rankings || { boards: {}, ibjjf: {}, sources: [], photoCredits: [] };
  const RANK_MODES = [
    { v: 'gi', label: '기(Gi)', en: 'Gi', boards: { all: ['gi-m', 'gi-w'], men: ['gi-m'], women: ['gi-w'] } },
    { v: 'nogi', label: '노기(No-Gi)', en: 'No-Gi', boards: { all: ['nogi-m', 'nogi-w'], men: ['nogi-m'], women: ['nogi-w'] } }
  ];
  const RANK_GENDERS = [
    { v: 'all', label: '전체' },
    { v: 'men', label: '남성' },
    { v: 'women', label: '여성' }
  ];
  const RANK_SOURCES = [
    { v: 'p4p', label: 'FloGrappling P4P' },
    { v: 'ibjjf', label: 'IBJJF 공식 포인트' }
  ];
  const RANK_COUNTRIES = {
    BRA: { flag: '🇧🇷', ko: '브라질' }, USA: { flag: '🇺🇸', ko: '미국' }, POL: { flag: '🇵🇱', ko: '폴란드' },
    RSA: { flag: '🇿🇦', ko: '남아프리카공화국' }, AUS: { flag: '🇦🇺', ko: '호주' }, CAN: { flag: '🇨🇦', ko: '캐나다' },
    JPN: { flag: '🇯🇵', ko: '일본' }, GBR: { flag: '🇬🇧', ko: '영국' }, MEX: { flag: '🇲🇽', ko: '멕시코' }
  };
  const AVATAR_PALETTE = [
    ['#FF8A65', '#B4232C'], ['#E8A63A', '#8A5A0F'], ['#38BDF8', '#1E40AF'], ['#A78BFA', '#5B21B6'],
    ['#34D399', '#065F46'], ['#F472B6', '#9D174D'], ['#FB923C', '#9A3412'], ['#22D3EE', '#155E75'],
    ['#818CF8', '#3730A3'], ['#F87171', '#7F1D1D']
  ];

  function fmtPts(p) {
    const n = Number(p);
    return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(p);
  }

  function hashStr(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }

  function athleteInitials(name) {
    const parts = String(name || '').replace(/[^\w\s\u00C0-\u00FF'.-]/g, ' ').split(/\s+/)
      .filter(w => w && !/^(de|da|do|dos|das|di|e|van|von|del|la)$/i.test(w));
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function avatarGradient(teamOrName) {
    return AVATAR_PALETTE[hashStr(teamOrName) % AVATAR_PALETTE.length];
  }

  // Circular photo / custom pro avatar: flag badge + team-color gradient + initials + Gi/No-Gi ring
  function athleteAvatar(f, mode, sizeClass) {
    const g = avatarGradient(f.team || f.name);
    const ini = athleteInitials(f.name);
    const country = RANK_COUNTRIES[f.country];
    const modeKey = typeof mode === 'string' ? mode : (mode && mode.v);
    const ring = modeKey === 'nogi' ? 'av-nogi' : 'av-gi';
    const eager = (sizeClass === 'ath-av--p1' || sizeClass === 'ath-av--p');
    const photo = f.photo
      ? '<img src="assets/athletes/' + encodeURIComponent(f.photo) + '" alt="' + esc(f.name) + ' 프로필 사진" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async" onerror="this.style.display=\'none\'" />'
      : '';
    return (
      '<span class="ath-wrap">' +
        '<span class="ath-av ' + ring + ' ' + sizeClass + '" style="--a1:' + g[0] + ';--a2:' + g[1] + '">' +
          '<span class="ath-av-ini" aria-hidden="true">' + esc(ini) + '</span>' + photo +
        '</span>' +
        (country ? '<span class="ath-flag" aria-label="' + esc(country.ko) + '">' + country.flag + '</span>' : '') +
      '</span>'
    );
  }

  function sigChips(f) {
    return (f.sig || []).map(id => {
      const t = TECH_MAP[id];
      if (!t) return '';
      return '<button type="button" class="rank-sig-btn" data-tech="' + t.id + '" aria-label="' + esc(t.ko) + ' 기술 도감 보기">' + esc(t.ko) + ' →</button>';
    }).join('');
  }

  function buildPodium(fighters, mode, isIb) {
    const top = fighters.filter(f => f.rank <= 3).slice(0, 3);
    if (!top.length) return '';
    const order = [2, 1, 3].map(r => top.find(f => f.rank === r)).filter(Boolean);
    return '<div class="rank-podium" aria-label="Top 3 포디움">' + order.map(f => {
      const r = f.rank;
      const avClass = r === 1 ? 'ath-av--p1' : 'ath-av--p';
      const sig = isIb ? '' : sigChips(f);
      const meta = isIb
        ? '<p class="pod-pts">' + fmtPts(f.pts) + '점</p>'
        : '<p class="pod-weight">' + esc(f.weight || '') + '</p>';
      const title = (!isIb && f.titles && f.titles.length)
        ? '<p class="pod-title" title="' + esc(f.titles.join(' / ')) + '">' + esc(f.titles[0]) + '</p>'
        : '';
      const video = !isIb
        ? '<a class="pod-video" href="' + ytSearchUrl(f.name + ' bjj highlights') + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(f.name) + ' 하이라이트 영상">▶ 영상</a>'
        : '';
      return (
        '<article class="pod pod-' + r + '">' +
          '<span class="pod-avwrap">' +
            athleteAvatar(f, mode, avClass) +
            '<span class="pod-medal pod-medal-' + r + '" aria-label="' + r + '위">' + r + '</span>' +
          '</span>' +
          '<p class="pod-name">' + esc(f.name) + '</p>' +
          (f.ko ? '<p class="pod-ko">' + esc(f.ko) + '</p>' : '') +
          (f.team ? '<p class="pod-team">' + esc(f.team) + '</p>' : '') +
          meta + title +
          (sig ? '<div class="pod-sig">' + sig + '</div>' : '') +
          video +
        '</article>'
      );
    }).join('') + '</div>';
  }

  function buildRankRows(fighters, mode) {
    const rest = fighters.filter(f => f.rank >= 4);
    if (!rest.length) return '';
    return '<ol class="rank-grid rank-grid-rest">' + rest.map(f => {
      const country = RANK_COUNTRIES[f.country];
      const sig = sigChips(f);
      return (
        '<li class="rank-card">' +
          '<div class="rank-card-top">' +
            '<span class="rank-num" aria-label="' + f.rank + '위">' + f.rank + '</span>' +
            athleteAvatar(f, mode, 'ath-av--row') +
            '<div class="rank-id">' +
              '<p class="rank-name">' + esc(f.name) + (country ? ' <span class="rank-flag-inline" aria-label="' + esc(country.ko) + '">' + country.flag + '</span>' : '') + '</p>' +
              '<p class="rank-ko">' + esc(f.ko) + '</p>' +
              '<p class="rank-sub">' + esc(f.team) + '</p>' +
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
    }).join('') + '</ol>';
  }

  function buildIbBoard(b, mode) {
    const rows = b.rows || [];
    const top3 = rows.filter(r => r.rank <= 3).map(r => ({ rank: r.rank, name: r.name, team: r.team, pts: r.pts }));
    const rest = rows.filter(r => r.rank >= 4);
    const podium = buildPodium(top3, mode, true);
    const list = rest.length
      ? '<ol class="ib-list" start="4">' + rest.map(r =>
          '<li class="ib-row">' +
            '<span class="ib-rank">' + r.rank + '</span>' +
            athleteAvatar({ name: r.name, team: r.team }, mode, 'ath-av--sm') +
            '<span class="ib-name">' + esc(r.name) + '<small>' + esc(r.team) + '</small></span>' +
            '<span class="ib-pts">' + fmtPts(r.pts) + '점</span>' +
          '</li>'
        ).join('') + '</ol>'
      : '';
    return podium + list;
  }

  function renderRankings() {
    const boardsEl = $('#rankBoards');
    if (!boardsEl) return;
    const mode = RANK_MODES.find(m => m.v === state.rankMode) || RANK_MODES[0];
    const gender = RANK_GENDERS.find(g => g.v === state.rankGender) || RANK_GENDERS[0];
    const isIb = state.rankSource === 'ibjjf';
    const bids = mode.boards[gender.v] || [];
    let html = '';
    let total = 0;
    bids.forEach(bid => {
      const b = isIb ? (RANK.ibjjf || {})[bid] : (RANK.boards || {})[bid];
      if (!b) return;
      const isWomen = bid.endsWith('-w');
      const gLabel = isWomen ? '여성' : '남성';
      const list = isIb ? (b.rows || []) : (b.fighters || []);
      total += list.length;
      const kicker = isIb ? 'IBJJF OFFICIAL · POINTS' : 'FLOGRAPPLING · POUND FOR POUND · ' + mode.en.toUpperCase();
      const title = mode.label + ' ' + gLabel + (isIb ? ' 공식 포인트 랭킹' : ' P4P 랭킹');
      const src = isIb
        ? 'IBJJF 공식 포인트 · 2025-2026 시즌 · ' + esc(RANK.ibjjfUpdated || '2026-12-21') + ' 갱신 · 최근 3시즌 합산 · 2026-12-23 조회'
        : 'FloGrappling 공식 ' + mode.en + ' P4P · ' + esc(b.updated || RANK.p4pUpdated || '') + ' 갱신 · 2026-12-23 조회';
      const body = isIb ? buildIbBoard(b, mode) : buildPodium(list, mode, false) + buildRankRows(list, mode);
      html +=
        '<section class="rank-board" aria-label="' + esc(mode.label) + ' ' + gLabel + ' ' + (isIb ? 'IBJJF 공식 포인트' : 'P4P') + ' 랭킹">' +
          '<div class="rank-board-head">' +
            '<div><p class="rank-board-kicker">' + esc(kicker) + '</p><h3>' + esc(title) + '</h3></div>' +
            '<a class="rank-origin" href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' + (isIb ? 'IBJJF 원본 ↗' : '원본 보기 ↗') + '</a>' +
          '</div>' +
          '<p class="rank-board-src">' + src + '</p>' +
          body +
        '</section>';
    });
    boardsEl.innerHTML = html;

    const gTxt = gender.v === 'all' ? '남성+여성' : gender.label;
    $('#rankMeta').innerHTML =
      '<strong>' + esc(mode.label) + ' 랭킹</strong> · ' + gTxt + ' · <strong>' + total + '</strong>명 · ' +
      (isIb ? 'IBJJF 공식 포인트' : 'FloGrappling P4P') + ' · ' + esc(isIb ? (RANK.ibjjfUpdated || '2026-12-21') : (RANK.p4pUpdated || '2026-12-15')) + ' 갱신';
    const origin = $('#rankOriginTop');
    if (origin) origin.href = isIb ? (RANK.ibjjfUrl || 'https://ibjjf.com/2026-athletes-ranking') : 'https://www.flograppling.com/rankings';
  }

  function refreshRankControls() {
    $$('#rankModeSeg .rank-mode-btn').forEach(b => {
      const on = b.dataset.rankMode === state.rankMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#rankGenderSeg .rank-g-btn').forEach(b => {
      const on = b.dataset.rankGender === state.rankGender;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#rankSourceChips .chip').forEach(c => {
      const on = c.dataset.value === state.rankSource;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderRankCredits() {
    const el = $('#rankCredits');
    if (!el) return;
    const credits = RANK.photoCredits || [];
    const lines = credits.map(c =>
      '<li><strong>' + esc(c.fighter) + '</strong> — 사진: ' + esc(c.author) + ' · ' +
        '<a href="' + esc(c.licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(c.license) + '</a> · ' +
        '<a href="' + esc(c.source) + '" target="_blank" rel="noopener noreferrer">Wikimedia Commons ↗</a></li>'
    ).join('');
    el.innerHTML =
      '<p class="rank-credits-title">사진 출처 · 라이선스</p>' +
      (lines ? '<ul class="rank-credits-list">' + lines + '</ul>' : '') +
      '<p class="rank-credits-note">Wikimedia Commons 공개 라이선스 사진은 160~240px 정사각형 크롭으로 사용했고, 사진이 없는 선수는 국기 배지 · 팀 컬러 그라데이션 · 이니셜 · Gi/No-Gi 테두리로 직접 제작한 커스텀 아바타입니다.</p>';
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
      refreshRankControls();
      renderRankings();
    });
    $$('#rankModeSeg .rank-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.rankMode = btn.dataset.rankMode === 'nogi' ? 'nogi' : 'gi';
        refreshRankControls();
        renderRankings();
      });
    });
    $$('#rankGenderSeg .rank-g-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.rankGender;
        if (!RANK_GENDERS.some(g => g.v === v)) return;
        state.rankGender = v;
        refreshRankControls();
        renderRankings();
      });
    });
    refreshRankControls();
    renderRankings();
    renderRankCredits();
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

  /* ---------------- Competition calendar (v2.3) ---------------- */
  const EV = DATA.events || { updated: '2026-12-23', platforms: [], list: [] };
  const EVENTS = (EV.list || []).slice().sort((a, b) => (a.start + a.id).localeCompare(b.start + b.id));
  const EV_UPDATED = EV.updated || '2026-12-23';
  const EV_FILTERS = [
    { v: 'all', label: '전체' },
    { v: 'kr', label: '국내' },
    { v: 'intl', label: '해외' },
    { v: 'gi', label: '기(Gi)' },
    { v: 'nogi', label: '노기(No-Gi)' },
    { v: 'fav', label: '★ 관심' }
  ];
  const EV_WD = ['일', '월', '화', '수', '목', '금', '토'];

  function evParse(s) {
    const p = String(s || '').split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function evYmd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function evToday() {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function evDays(fromDate, toStr) {
    const a = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
    const b = evParse(toStr);
    const bUtc = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((bUtc - a) / 86400000);
  }
  function evKoDate(s) {
    const d = evParse(s);
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + ' (' + EV_WD[d.getDay()] + ')';
  }
  function evShortDate(s) {
    const d = evParse(s);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function evShortCity(city) {
    return String(city || '').replace(/\s*\(.*?\)\s*/g, '').trim();
  }
  function evStyleText(ev) {
    return (ev.style || []).map(s => (s === 'gi' ? 'Gi' : 'No-Gi')).join('/');
  }
  function evDeadlineClosed(ev) {
    return !!ev.deadline && evDays(evToday(), ev.deadline) < 0;
  }
  function evDday(ev) {
    const t = evToday();
    const toStart = evDays(t, ev.start);
    const toEnd = evDays(t, ev.end || ev.start);
    if (toEnd < 0) return { label: '종료', cls: 'ended' };
    if (toStart > 0) return { label: 'D-' + toStart, cls: toStart <= 7 ? 'soon' : 'up' };
    if (toEnd === 0) return { label: '오늘', cls: 'today' };
    return { label: '진행 중', cls: 'today' };
  }
  function evDeadlineBadge(ev) {
    if (!ev.deadline) return '';
    const diff = evDays(evToday(), ev.deadline);
    if (diff < 0) return ' <span class="ev-dl-badge closed">마감됨</span>';
    if (diff === 0) return ' <span class="ev-dl-badge">오늘 마감</span>';
    return ' <span class="ev-dl-badge">D-' + diff + '</span>';
  }
  function evOnDate(ds) {
    return EVENTS.filter(e => e.start <= ds && (e.end || e.start) >= ds);
  }
  function evMonthBounds() {
    let mn = null, mx = null;
    EVENTS.forEach(e => {
      const s = evParse(e.start), ed = evParse(e.end || e.start);
      const sKey = s.getFullYear() * 12 + s.getMonth();
      const eKey = ed.getFullYear() * 12 + ed.getMonth();
      if (mn === null || sKey < mn) mn = sKey;
      if (mx === null || eKey > mx) mx = eKey;
    });
    return { mn: mn, mx: mx };
  }
  function evInitMonth() {
    if (state.evMonth) return;
    const t = evToday();
    let target = null;
    for (let i = 0; i < EVENTS.length; i++) {
      if (evDays(t, EVENTS[i].end || EVENTS[i].start) >= 0) { target = evParse(EVENTS[i].start); break; }
    }
    const d = target || t;
    state.evMonth = { y: d.getFullYear(), m: d.getMonth() + 1 };
  }
  function evShiftMonth(delta) {
    const y = state.evMonth.y, m = state.evMonth.m;
    const key = y * 12 + (m - 1) + delta;
    const b = evMonthBounds();
    if (b.mn !== null && key < b.mn) return;
    if (b.mx !== null && key > b.mx) return;
    state.evMonth = { y: Math.floor(key / 12), m: (key % 12) + 1 };
    state.evDate = null;
    renderEvCalendar();
    renderEvDay();
  }

  function evMatchFilter(e) {
    switch (state.evFilter) {
      case 'kr': return e.region === 'kr';
      case 'intl': return e.region === 'intl';
      case 'gi': return (e.style || []).indexOf('gi') !== -1;
      case 'nogi': return (e.style || []).indexOf('nogi') !== -1;
      case 'fav': return state.eventFavs.has(e.id);
      default: return true;
    }
  }

  function evFiltered() {
    return EVENTS.filter(e => {
      if (state.evDate && !(e.start <= state.evDate && (e.end || e.start) >= state.evDate)) return false;
      return evMatchFilter(e);
    });
  }

  function evGcalUrl(ev) {
    const s = evParse(ev.start), e = evParse(ev.end || ev.start);
    e.setDate(e.getDate() + 1);
    const f = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const details = [
      ev.host ? '주최: ' + ev.host : '',
      ev.venue ? '장소: ' + ev.venue : '',
      ev.city ? '지역: ' + ev.city : '',
      ev.deadline ? '접수 마감: ' + evKoDate(ev.deadline) : '',
      ev.fee ? '참가비: ' + ev.fee : '참가비: 공식 페이지 확인',
      '신청·공식 페이지: ' + ev.url,
      '기준일 ' + EV_UPDATED + ' — 일정·참가비는 공식 페이지에서 최종 확인하세요.'
    ].filter(Boolean).join('\n');
    const params = new URLSearchParams();
    params.set('action', 'TEMPLATE');
    params.set('text', '🥋 ' + ev.name);
    params.set('dates', f(s) + '/' + f(e));
    params.set('details', details);
    params.set('location', [ev.venue, ev.city].filter(Boolean).join(', '));
    return 'https://calendar.google.com/calendar/render?' + params.toString();
  }

  function evIcsText(ev) {
    const s = evParse(ev.start), e = evParse(ev.end || ev.start);
    e.setDate(e.getDate() + 1);
    const f = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const now = new Date();
    const stamp = now.getUTCFullYear() + String(now.getUTCMonth() + 1).padStart(2, '0') + String(now.getUTCDate()).padStart(2, '0') +
      'T' + String(now.getUTCHours()).padStart(2, '0') + String(now.getUTCMinutes()).padStart(2, '0') + String(now.getUTCSeconds()).padStart(2, '0') + 'Z';
    const escIcs = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const desc = [
      ev.host ? '주최: ' + ev.host : '',
      ev.deadline ? '접수 마감: ' + evKoDate(ev.deadline) : '',
      ev.fee ? '참가비: ' + ev.fee : '',
      '신청·공식 페이지: ' + ev.url,
      '기준일 ' + EV_UPDATED
    ].filter(Boolean).join('\n');
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//BJJ Dogam//Sajangnim Biseo//KO',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:' + ev.id + '@sajangnim-biseo-bjj',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + f(s),
      'DTEND;VALUE=DATE:' + f(e),
      'SUMMARY:' + escIcs('🥋 ' + ev.name),
      'LOCATION:' + escIcs([ev.venue, ev.city].filter(Boolean).join(', ')),
      'DESCRIPTION:' + escIcs(desc),
      'URL:' + ev.url,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
  }

  function evDownloadIcs(ev) {
    try {
      const blob = new Blob([evIcsText(ev)], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = ev.id + '.ics';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('캘린더 파일(.ics)을 내려받았어요! 📅');
    } catch (e) {
      toast('캘린더 파일을 만들지 못했어요. 구글 캘린더 버튼을 눌러보세요.');
    }
  }

  /* --- v2.3 clean card pieces --- */
  function evDateBadgeHTML(ev) {
    const d = evParse(ev.start);
    const dd = evDday(ev);
    const multi = ev.end && ev.end !== ev.start;
    return '<div class="ev-date" aria-hidden="true">' +
      '<span class="ev-date-md">' + (d.getMonth() + 1) + '/' + d.getDate() + '</span>' +
      (multi ? '<span class="ev-date-range">~' + evShortDate(ev.end) + '</span>' : '') +
      '<span class="ev-date-dow">' + EV_WD[d.getDay()] + '</span>' +
      '<span class="ev-date-dd ' + dd.cls + '">' + dd.label + '</span>' +
    '</div>';
  }

  function evMetaLineHTML(ev, withDate) {
    const items = [];
    if (withDate) {
      const d = evParse(ev.start);
      items.push('<span class="ev-meta-date">' + (d.getMonth() + 1) + '/' + d.getDate() + ' (' + EV_WD[d.getDay()] + ')</span>');
    }
    items.push('<span class="ev-meta-region">' + (ev.region === 'intl' ? '해외' : '국내') + '</span>');
    items.push('<span class="ev-meta-city">' + esc(evShortCity(ev.city)) + '</span>');
    items.push('<span class="ev-meta-style">' + esc(evStyleText(ev)) + '</span>');
    if (ev.deadline) {
      const closed = evDeadlineClosed(ev);
      items.push('<span class="ev-meta-dl' + (closed ? ' is-closed' : '') + '">~' + evShortDate(ev.deadline) + (closed ? ' 마감' : '') + '</span>');
    }
    return '<p class="ev-line">' + items.join('<span class="ev-sep" aria-hidden="true">·</span>') + '</p>';
  }

  function evAddCalHTML(ev) {
    return '<details class="ev-addcal">' +
      '<summary class="ev-addcal-btn" aria-label="' + esc(ev.name) + ' 캘린더에 추가">+달력</summary>' +
      '<div class="ev-addcal-menu">' +
        '<a class="ev-addcal-item" href="' + esc(evGcalUrl(ev)) + '" target="_blank" rel="noopener noreferrer">Google 캘린더</a>' +
        '<button type="button" class="ev-addcal-item" data-evics="' + ev.id + '">.ics 다운로드</button>' +
      '</div>' +
    '</details>';
  }

  function evCardHTML(ev) {
    const dd = evDday(ev);
    const fav = state.eventFavs.has(ev.id);
    const deadlineText = ev.deadline ? evKoDate(ev.deadline) + evDeadlineBadge(ev) : '공식 페이지 확인';
    const feeText = ev.fee ? esc(ev.fee) : '공식 페이지 확인';
    const extraId = 'ev-extra-' + ev.id;
    return (
      '<article class="ev-card is-' + ev.region + (dd.cls === 'ended' ? ' is-ended' : '') + '" id="ev-' + ev.id + '" data-ev="' + ev.id + '">' +
        '<div class="ev-card-main">' +
          evDateBadgeHTML(ev) +
          '<div class="ev-info">' +
            '<h4 class="ev-name">' + esc(ev.name) + '</h4>' +
            evMetaLineHTML(ev, false) +
          '</div>' +
        '</div>' +
        '<div class="ev-card-foot">' +
          '<button type="button" class="ev-more" data-evmore="' + ev.id + '" aria-expanded="false" aria-controls="' + extraId + '">자세히 <span class="ev-caret" aria-hidden="true">▾</span></button>' +
          '<div class="ev-foot-right">' +
            evAddCalHTML(ev) +
            '<button type="button" class="ev-fav" data-evfav="' + ev.id + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="' + esc(ev.name) + ' 관심 대회 등록">★</button>' +
            '<a class="ev-apply" href="' + esc(ev.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(ev.name) + ' 신청·공식 페이지">신청 <span aria-hidden="true">↗</span></a>' +
          '</div>' +
        '</div>' +
        '<div class="ev-extra" id="' + extraId + '" hidden>' +
          '<dl class="ev-extra-grid">' +
            '<div><dt>장소</dt><dd>' + esc(ev.city) + ' · ' + esc(ev.venue) + '</dd></div>' +
            '<div><dt>주최</dt><dd>' + esc(ev.host) + '</dd></div>' +
            '<div><dt>접수 마감</dt><dd>' + deadlineText + '</dd></div>' +
            '<div><dt>참가비</dt><dd>' + feeText + '</dd></div>' +
          '</dl>' +
          (ev.note ? '<p class="ev-note">※ ' + esc(ev.note) + '</p>' : '') +
        '</div>' +
      '</article>'
    );
  }

  function evMiniCardHTML(ev, withDate) {
    const dd = evDday(ev);
    const fav = state.eventFavs.has(ev.id);
    return (
      '<article class="ev-mini is-' + ev.region + (dd.cls === 'ended' ? ' is-ended' : '') + '" data-ev="' + ev.id + '">' +
        '<div class="ev-mini-info">' +
          '<h5 class="ev-mini-name">' + esc(ev.name) + '</h5>' +
          evMetaLineHTML(ev, withDate) +
        '</div>' +
        '<div class="ev-mini-actions">' +
          '<button type="button" class="ev-fav ev-fav-sm" data-evfav="' + ev.id + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="' + esc(ev.name) + ' 관심 대회 등록">★</button>' +
          '<a class="ev-apply ev-apply-sm" href="' + esc(ev.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(ev.name) + ' 신청·공식 페이지">신청 <span aria-hidden="true">↗</span></a>' +
        '</div>' +
      '</article>'
    );
  }

  function evMonthTitleText(ym) {
    const p = ym.split('-').map(Number);
    return p[0] + '년 ' + p[1] + '월';
  }

  function renderEvList() {
    const list = EVENTS.filter(evMatchFilter);
    const wrap = $('#evList');
    if (list.length) {
      const groups = [];
      let cur = null;
      list.forEach(ev => {
        const key = ev.start.slice(0, 7);
        if (!cur || cur.key !== key) { cur = { key: key, items: [] }; groups.push(cur); }
        cur.items.push(ev);
      });
      wrap.innerHTML = groups.map(g =>
        '<section class="ev-monthgroup">' +
          '<h3 class="ev-monthhead">' + evMonthTitleText(g.key) + ' <span class="ev-monthhead-n">(' + g.items.length + ')</span></h3>' +
          '<div class="ev-grid-list">' + g.items.map(evCardHTML).join('') + '</div>' +
        '</section>'
      ).join('');
    } else {
      wrap.innerHTML = '';
    }
    $('#evEmpty').hidden = list.length !== 0;
    const count = $('#evCount');
    const filterLabel = (EV_FILTERS.find(f => f.v === state.evFilter) || EV_FILTERS[0]).label;
    if (state.evFilter !== 'all') {
      count.innerHTML = esc(filterLabel) + ' · <strong>' + list.length + '</strong>개 대회';
    } else {
      const krN = EVENTS.filter(e => e.region === 'kr').length;
      count.innerHTML = '전체 <strong>' + EVENTS.length + '</strong>개 대회 · 국내 ' + krN + ' · 해외 ' + (EVENTS.length - krN);
    }
  }

  function renderEvCalendar() {
    evInitMonth();
    const y = state.evMonth.y, m = state.evMonth.m;
    const first = new Date(y, m - 1, 1);
    const last = new Date(y, m, 0);
    const daysInMonth = last.getDate();
    const startDow = first.getDay();
    const today = evToday();
    const todayStr = evYmd(today);
    const firstStr = evYmd(first), lastStr = evYmd(last);
    const monthEvents = EVENTS.filter(e => e.start <= lastStr && (e.end || e.start) >= firstStr);
    const krN = monthEvents.filter(e => e.region === 'kr').length;
    const intlN = monthEvents.filter(e => e.region === 'intl').length;
    $('#evMonthLabel').textContent = y + '년 ' + m + '월';
    $('#evMonthSub').textContent = monthEvents.length
      ? '이 달 대회 ' + monthEvents.length + '개 · 국내 ' + krN + ' · 해외 ' + intlN
      : '이 달에는 등록된 대회가 없어요';

    let html = '';
    for (let i = 0; i < startDow; i++) html += '<div class="ev-cell ev-cell-empty" aria-hidden="true"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const dayDate = new Date(y, m - 1, d);
      const ds = evYmd(dayDate);
      const dayEvents = evOnDate(ds);
      const dots = dayEvents.slice(0, 3).map(e => '<i class="ev-dot ' + (e.region === 'intl' ? 'intl' : 'kr') + '"></i>').join('') +
        (dayEvents.length > 3 ? '<i class="ev-dot more">+' + (dayEvents.length - 3) + '</i>' : '');
      const cls = ['ev-day'];
      if (dayEvents.length) cls.push('has-ev');
      if (ds === todayStr) cls.push('is-today');
      if (state.evDate === ds) cls.push('is-selected');
      html += '<div class="ev-cell">' +
        '<button type="button" class="' + cls.join(' ') + '" data-evday="' + ds + '" aria-pressed="' + (state.evDate === ds ? 'true' : 'false') + '" aria-label="' + m + '월 ' + d + '일 ' + EV_WD[dayDate.getDay()] + '요일' + (dayEvents.length ? ', 대회 ' + dayEvents.length + '개' : '') + '">' +
          '<span class="ev-day-num">' + d + '</span>' +
          '<span class="ev-dots">' + dots + '</span>' +
        '</button>' +
      '</div>';
    }
    const totalCells = startDow + daysInMonth;
    const tail = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < tail; i++) html += '<div class="ev-cell ev-cell-empty" aria-hidden="true"></div>';
    $('#evCalGrid').innerHTML = html;

    const b = evMonthBounds();
    const curKey = y * 12 + (m - 1);
    $('#evPrevMonth').disabled = b.mn === null || curKey <= b.mn;
    $('#evNextMonth').disabled = b.mx === null || curKey >= b.mx;
  }

  /* 달력 바로 아래 인라인 미리보기 — 날짜를 누르면 그날 대회, 아니면 이 달 대회 */
  function renderEvDay() {
    evInitMonth();
    const y = state.evMonth.y, m = state.evMonth.m;
    const title = $('#evDayTitle'), hint = $('#evDayHint'), listEl = $('#evDayList'), emptyEl = $('#evDayEmpty'), reset = $('#evShowAll');
    let list, withDate = false;
    if (state.evDate) {
      list = evFiltered();
      const d = evParse(state.evDate);
      title.innerHTML = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + EV_WD[d.getDay()] + ') <span class="ev-daypanel-n">' + list.length + '개 대회</span>';
      hint.textContent = '선택한 날짜의 대회만 보여주고 있어요.';
      reset.hidden = false;
    } else {
      const firstStr = evYmd(new Date(y, m - 1, 1)), lastStr = evYmd(new Date(y, m, 0));
      list = EVENTS.filter(e => e.start <= lastStr && (e.end || e.start) >= firstStr && evMatchFilter(e));
      title.innerHTML = y + '년 ' + m + '월 <span class="ev-daypanel-n">' + list.length + '개 대회</span>';
      hint.textContent = '날짜를 누르면 그날 대회만 이곳에 표시돼요.';
      reset.hidden = true;
      withDate = true;
    }
    listEl.innerHTML = list.map(e => evMiniCardHTML(e, withDate)).join('');
    emptyEl.hidden = list.length !== 0;
    emptyEl.querySelector('.empty-title').textContent = state.evDate ? '이 날은 조건에 맞는 대회가 없어요.' : '이 달에는 조건에 맞는 대회가 없어요.';
  }

  function renderEvView() {
    const isCal = state.evView === 'cal';
    $('#evListView').hidden = isCal;
    $('#evCalView').hidden = !isCal;
    $$('#evViewSeg .ev-seg').forEach(b => {
      const on = b.dataset.evview === state.evView;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (isCal) { renderEvCalendar(); renderEvDay(); }
    else renderEvList();
  }

  function scrollBelowSticky(el) {
    if (!el) return;
    const stickyBottom = $('.tabbar').getBoundingClientRect().bottom;
    const jump = () => {
      const pTop = el.getBoundingClientRect().top + window.scrollY;
      const y = Math.max(0, pTop - stickyBottom - 8);
      try { window.scrollTo({ top: y, behavior: 'instant' }); }
      catch (e) { window.scrollTo(0, y); }
    };
    jump();
    requestAnimationFrame(jump);
    setTimeout(jump, 90);
  }

  function evSetView(view) {
    if (view !== 'list' && view !== 'cal') view = 'list';
    if (state.evView === view) return;
    state.evView = view;
    state.evDate = null;
    renderEvView();
    scrollBelowSticky($(view === 'cal' ? '#evCalView' : '#evListView'));
  }

  function refreshEvChips() {
    $$('#evFilterChips .chip').forEach(c => {
      const on = c.dataset.value === state.evFilter;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function toggleEventFav(id) {
    if (state.eventFavs.has(id)) state.eventFavs.delete(id);
    else state.eventFavs.add(id);
    saveJSON(LS_EVENT_FAVS, Array.from(state.eventFavs));
    const on = state.eventFavs.has(id);
    $$('[data-evfav="' + id + '"]').forEach(b => b.setAttribute('aria-pressed', on ? 'true' : 'false'));
    toast(on ? '★ 관심 대회로 등록했어요' : '관심 대회에서 해제했어요');
    if (state.evFilter === 'fav') {
      if (state.evView === 'cal') renderEvDay();
      else renderEvList();
    }
  }

  function toggleEventMore(id, btn) {
    const extra = document.getElementById('ev-extra-' + id);
    if (!extra) return;
    const open = extra.hidden;
    extra.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.innerHTML = open ? '접기 <span class="ev-caret" aria-hidden="true">▴</span>' : '자세히 <span class="ev-caret" aria-hidden="true">▾</span>';
  }

  function evRefresh() {
    if (state.evView === 'cal') { renderEvCalendar(); renderEvDay(); }
    else renderEvList();
  }

  function initEvents() {
    if (!EVENTS.length) return;
    const pf = $('#evPlatforms');
    if (pf) {
      pf.innerHTML = (EV.platforms || []).map(p =>
        '<a class="ev-platform" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' +
          '<strong>' + esc(p.name) + '<span aria-hidden="true">↗</span></strong>' +
          '<small>' + esc(p.desc) + '</small>' +
        '</a>'
      ).join('');
    }
    evInitMonth();
    buildChips($('#evFilterChips'), EV_FILTERS, state.evFilter, v => {
      state.evFilter = v;
      refreshEvChips();
      evRefresh();
    });
    refreshEvChips();
    renderEvView();

    $$('#evViewSeg .ev-seg').forEach(btn => {
      btn.addEventListener('click', () => evSetView(btn.dataset.evview));
    });

    $('#evPrevMonth').addEventListener('click', () => evShiftMonth(-1));
    $('#evNextMonth').addEventListener('click', () => evShiftMonth(1));

    $('#evCalGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-evday]');
      if (!btn) return;
      const ds = btn.dataset.evday;
      state.evDate = state.evDate === ds ? null : ds;
      renderEvCalendar();
      renderEvDay();
    });

    $('#panel-events').addEventListener('click', (e) => {
      const favBtn = e.target.closest('[data-evfav]');
      if (favBtn) { toggleEventFav(favBtn.dataset.evfav); return; }
      const icsBtn = e.target.closest('[data-evics]');
      if (icsBtn) {
        const ev = EVENTS.find(x => x.id === icsBtn.dataset.evics);
        if (ev) evDownloadIcs(ev);
        const host = icsBtn.closest('.ev-addcal');
        if (host) host.removeAttribute('open');
        return;
      }
      const moreBtn = e.target.closest('[data-evmore]');
      if (moreBtn) { toggleEventMore(moreBtn.dataset.evmore, moreBtn); return; }
      const gcalLink = e.target.closest('.ev-addcal-menu a');
      if (gcalLink) {
        const host = gcalLink.closest('.ev-addcal');
        if (host) host.removeAttribute('open');
      }
    });

    document.addEventListener('click', (e) => {
      const inside = e.target.closest('.ev-addcal');
      $$('.ev-addcal[open]').forEach(d => { if (d !== inside) d.removeAttribute('open'); });
      const sites = e.target.closest('.ev-sites');
      $$('.ev-sites[open]').forEach(d => { if (d !== sites) d.removeAttribute('open'); });
    });

    $('#evShowAll').addEventListener('click', () => {
      state.evDate = null;
      renderEvCalendar();
      renderEvDay();
    });
    $('#evEmptyReset').addEventListener('click', () => {
      state.evFilter = 'all';
      refreshEvChips();
      renderEvList();
    });
  }

  /* ---------------- v2.7 Video Finder (링크로 기술 찾기) ---------------- */
  const AF_EXAMPLES = {
    yt: { url: 'https://www.youtube.com/watch?v=zbcRmX0UsqY', caption: '' },
    shorts: { url: 'https://www.youtube.com/shorts/kXT_YKKcvHw', caption: '' },
    insta: { url: 'https://www.instagram.com/reel/C8xYyZaBcDe/', caption: 'The spinning triangle' }
  };
  const AF_ALIASES = {
    'mount': ['full mount', 'high mount', '마운트 포지션'],
    'back-control': ['back mount', 'rear mount', '백 컨트롤', '백포지션', 'back control'],
    'closed-guard': ['full guard', '클로즈 가드', '클로즈드가드', '클로즈드 가드'],
    'open-guard': ['오픈가드'],
    'half-guard': ['하프가드', '하프 가드', '하프'],
    'deep-half-guard': ['deep half', '딥 하프', '딥하프', '딥 하프 가드'],
    'butterfly-guard': ['butterfly', '버터플라이', '버플'],
    'de-la-riva': ['de la riva', 'delariva', 'dlr', 'delahiva', 'de la hiva', '베림보로', 'berimbolo', '데라히바', '데 라 히바'],
    'spider-guard': ['spider', '스파이더'],
    'x-guard': ['xguard', 'x 가드', '엑스 가드', '엑스가드', 'ex guard'],
    'reverse-dlr': ['reverse de la riva', 'reverse dlr', 'rdlr', '리버스 데라히바', '리버스 데라 히바', '리버스dlr'],
    'rear-naked-choke': ['rnc', 'rear naked', '백초크', '백 초크', '리어네이키드', '리어 네이키드', 'mata leao'],
    'guillotine-choke': ['guillotine', '길로틴', '기요틴'],
    'triangle-choke': ['triangle', '삼각', '삼각초크', '삼각 초크', '트라이앵글'],
    'armbar': ['arm bar', '암 바', 'juji gatame', '십자고정'],
    'kimura': ['기무라', 'kimura trap', '키무라 트랩', '기무라 트랩'],
    'americana': ['keylock', 'key lock', '키락', 'ude gatame'],
    'cross-collar-choke': ['cross collar', 'cross choke', 'collar choke', '크로스 칼라', '크로스칼라', '교차 조르기'],
    'ezekiel-choke': ['ezekiel', '에제키엘'],
    'bow-and-arrow-choke': ['bow and arrow', '보우 앤 애로우', '보우앤애로우'],
    'straight-ankle-lock': ['straight ankle', 'ankle lock', '스트레이트 앤클락', '앤클락', '아킬레스', 'achilles', 'achilles lock', '발목 조르기'],
    'kneebar': ['knee bar', '니바', '니 바'],
    'heel-hook': ['heelhook', '힐훅', '힐 훅'],
    'north-south-choke': ['north south', '노스 사우스', '노스사우스'],
    'darce-choke': ['darce', 'd arce', '다스'],
    'anaconda-choke': ['anaconda', '아나콘다'],
    'loop-choke': ['loop', '루프'],
    'toe-hold': ['toehold', '토 홀드', '발가락 꺾기'],
    'arm-triangle': ['arm triangle', '암 트라이앵글', '암트라이앵글', '헤드암 초크', 'head and arm', 'kata gatame'],
    'rubber-guard': ['러버가드', '러버', 'rubber'],
    'torreando-pass': ['torreando', 'toreando', 'toreando pass', 'bullfighter pass', '토레안도', '토레안도 패스'],
    'knee-cut-pass': ['knee cut', 'knee slice', '니컷', '니 컷', '니컷 패스'],
    'over-under-pass': ['over under', '오버 언더', '오버언더', '오버-언더'],
    'double-under-pass': ['double under', '더블 언더', '더블언더'],
    'leg-drag-pass': ['leg drag', '레그 드래그', '레그드래그'],
    'long-step-pass': ['long step', '롱 스텝', '롱스텝'],
    'hip-bump-sweep': ['hip bump', '힙 범프', '힙범프'],
    'flower-sweep': ['flower', '플라워'],
    'scissor-sweep': ['scissor', 'scissors sweep', '시저', '시저스'],
    'butterfly-sweep': ['버터플라이 스윕', '버터플라이스윕', '버플 스윕'],
    'pendulum-sweep': ['pendulum', '펜듈럼'],
    'old-school-sweep': ['old school', '올드 스쿨', '올드스쿨'],
    'deep-half-sweep': ['deep half sweep', 'deep half guard sweep', '딥 하프 스윕', '딥하프 스윕', '딥하프스윕'],
    'double-leg': ['double leg', '더블 레그', '더블레그', '더블레그 태클'],
    'single-leg': ['single leg', '싱글 레그', '싱글레그', '싱글'],
    'hip-toss': ['hip toss', 'ogoshi', 'o goshi', '오고시', '힙 토스', '힙토스', 'hip throw'],
    'osoto-gari': ['osotogari', '오소토가리', '오소토 가리', '오소토'],
    'snap-down': ['snapdown', '스냅 다운', '스냅다운', '스냅'],
    'guard-pull': ['가드 풀', '가드풀', '가드 당기기'],
    'body-lock-back-take': ['body lock', 'bodylock', '바디락', '바디 락', '바디락 백테이크', '바디락 백 테이크'],
    'imanari-roll': ['imanari', '이마나리'],
    'bridge-and-shrimp': ['bridge and shrimp', 'bridge & shrimp', 'shrimp', '쉬림프', '브릿지', '브릿지 앤 쉬림프', 'hip escape'],
    'upa': ['bridge and roll', '브릿지 앤 롤', '브릿지 롤', '업아'],
    'elbow-escape': ['elbow', '엘보', '엘보이스케이프', '엘보우 이스케이프'],
    'side-control-escape': ['side control escape', 'side escape', '사이드 컨트롤 이스케이프', '사이드 이스케이프', '사이드컨트롤 이스케이프'],
    'knee-on-belly-escape': ['knee on belly escape', '니온벨리 이스케이프', '니온벨리 탈출', '무릎 이스케이프'],
    'back-escape': ['back escape', '백 이스케이프', '백이스케이프', '백 탈출'],
    'triangle-escape': ['triangle escape', '트라이앵글 이스케이프', '트라이앵글 탈출', '삼각 탈출'],
    'straight-ankle-lock-defense': ['ankle lock defense', 'ankle lock escape', '스트레이트 앤클락 방어', '앤클락 방어', '발목 방어', '앤클락 디펜스'],
    'buggy-choke': ['buggy', '버기'],
    'ninja-choke': ['ninja', '닌자'],
    'brabo-choke': ['brabo', '브라보'],
    'crucifix-choke': ['crucifix', '크루시픽스', '십자 초크'],
    'reverse-triangle': ['reverse triangle', '역삼각', '역 트라이앵글'],
    'estima-lock': ['estima', '에스티마'],
    'calf-slicer': ['calf', '캘프', '카프 슬라이서', '캘프 슬라이서'],
    'bicep-slicer': ['bicep', 'biceps slicer', '바이셉'],
    'baseball-bat-choke': ['baseball bat', '베이스볼 배트', '베이스볼배트', '야구 방망이 초크'],
    'k-guard': ['k guard', 'kguard', '케이 가드', '케이가드'],
    'worm-guard': ['worm', '웜 가드', '웜가드'],
    'z-guard': ['z guard', 'zguard', 'knee shield', '니 쉴드', '니쉴드', '제트 가드'],
    'lapel-guard': ['lapel', '라펠', '라펠 가드', '라펠가드'],
    'octopus-guard': ['octopus', '옥토퍼스'],
    'single-leg-x': ['single leg x', 'single leg x guard', 'slx', '싱글 레그 x', '싱글레그x', '싱글 레그 엑스', '싱글 레그 X 가드', '싱글x'],
    'bodylock-pass': ['bodylock pass', 'body lock pass', '바디락 패스', '바디 락 패스', '바디락패스'],
    'headquarters-pass': ['headquarters', '헤드쿼터스', '헤드 쿼터', 'hq pass'],
    'j-point-pass': ['j point', 'j포인트', '제이포인트', 'j 포인트 패스', '제이 포인트'],
    'backstep-pass': ['backstep', 'back step pass', '백스텝', '백 스텝', '백스텝 패스'],
    'russian-tie': ['russian tie', '2 on 1', '2-on-1', 'two on one', '러시안 타이', '러시안', '러시안타이'],
    'inside-trip': ['inside trip', '인사이드 트립', '인사이드트립', '인사이드'],
    'arm-drag': ['arm drag', 'armdrag', '암 드래그', '암드래그'],
    'tripod-sweep': ['tripod', '트라이포드', '트라이포드 스윕', '트라이포드스윕'],
    'x-guard-sweep': ['x guard sweep', 'x가드 스윕', 'x 가드 스윕', '엑스가드 스윕'],
    'granby-roll': ['granby', '그랜비', '그랜비 롤', '그랜비롤']
  };
  function afCompact(s) {
    return String(s || '').toLowerCase().normalize('NFKC').replace(/[^a-z0-9가-힣]+/g, '');
  }
  function afSpaced(s) {
    return String(s || '').toLowerCase().normalize('NFKC').replace(/[^a-z0-9가-힣]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const AF_INDEX = (function () {
    function asciiRegex(sp) {
      const toks = sp.split(' ').filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      if (!toks.length) return null;
      return new RegExp('(?:^|[^a-z0-9])' + toks.join('\\s*') + '(?:$|[^a-z0-9])');
    }
    const out = [];
    TECHS.forEach(t => {
      const list = [];
      const seen = {};
      function push(raw) {
        if (!raw) return;
        const label = String(raw).trim();
        const cl = afCompact(label);
        if (!cl || seen[cl]) return;
        const hasHangul = /[가-힣]/.test(label);
        const w = cl.length + (hasHangul ? 2 : 0);
        if (w < 3) return;
        seen[cl] = true;
        list.push({ label: label, w: w, hangul: hasHangul, cl: cl, re: hasHangul ? null : asciiRegex(afSpaced(label)) });
      }
      [t.ko, t.en].forEach(nm => {
        if (!nm) return;
        const m = String(nm).match(/^(.*?)\s*\((.+)\)\s*$/);
        if (m) { push(m[1]); push(m[2]); } else push(nm);
      });
      (AF_ALIASES[t.id] || []).forEach(push);
      out.push({ id: t.id, kws: list });
    });
    return out;
  })();

  function afScoreText(text) {
    const compact = afCompact(text);
    const spaced = afSpaced(text);
    const res = [];
    AF_INDEX.forEach(entry => {
      let score = 0;
      const hits = [];
      entry.kws.forEach(k => {
        const hit = k.hangul ? compact.indexOf(k.cl) !== -1 : ((k.re && k.re.test(spaced)) || (k.cl.length >= 7 && compact.indexOf(k.cl) !== -1));
        if (hit) { score += k.w; hits.push(k.label); }
      });
      if (score > 0) res.push({ id: entry.id, score: score, hits: hits });
    });
    res.sort((a, b) => b.score - a.score);
    res.forEach((r, i) => {
      const next = res[i + 1] ? res[i + 1].score : 0;
      const gap = Math.max(0, r.score - next);
      r.conf = Math.max(35, Math.min(97, Math.round(48 + r.score * 1.2 + gap * 2.5)));
    });
    return res;
  }

  function afParseInput(raw) {
    const s = String(raw || '').trim();
    let m;
    if ((m = s.match(/(?:youtube\.com\/shorts\/|youtube\.com\/live\/)([A-Za-z0-9_-]{11})/i))) return { platform: 'youtube', kind: 'shorts', id: m[1] };
    if ((m = s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/i))) return { platform: 'youtube', kind: 'short', id: m[1] };
    if ((m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/i))) return { platform: 'youtube', kind: 'watch', id: m[1] };
    if ((m = s.match(/youtube\.com\/(?:embed|v)\/([A-Za-z0-9_-]{11})/i))) return { platform: 'youtube', kind: 'embed', id: m[1] };
    if (/youtube\.com|youtu\.?be/i.test(s)) return { platform: 'youtube', kind: 'unknown', id: null };
    if (/instagr(am)?\.com|instagr\.am/i.test(s)) return { platform: 'instagram' };
    if (/tiktok\.com/i.test(s)) return { platform: 'tiktok' };
    if (/threads\.net/i.test(s)) return { platform: 'threads' };
    if (/vimeo\.com/i.test(s)) return { platform: 'vimeo' };
    if (/https?:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+\//.test(s)) return { platform: 'other' };
    return { platform: 'text' };
  }

  function afStoredTechByVideoId(vid) {
    const vids = DATA.videos || {};
    const keys = Object.keys(vids);
    for (let i = 0; i < keys.length; i++) {
      if (vids[keys[i]] && vids[keys[i]].id === vid) return keys[i];
    }
    return null;
  }

  function afFetchOembed(vid) {
    return new Promise(resolve => {
      let done = false;
      function finish(val) { if (!done) { done = true; resolve(val); } }
      let timer = null;
      try {
        const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        timer = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) { /* ignore */ } finish({ ok: false, error: 'timeout' }); }, 8000);
        const url = 'https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid) + '&format=json';
        fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
          .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
          .then(j => { clearTimeout(timer); finish({ ok: true, title: j.title || '', channel: j.author_name || '', thumb: j.thumbnail_url || '' }); })
          .catch(err => { clearTimeout(timer); finish({ ok: false, error: String((err && err.message) || err) }); });
      } catch (e) {
        if (timer) clearTimeout(timer);
        finish({ ok: false, error: String(e) });
      }
    });
  }

  function afLoadRecent() {
    const r = loadJSON(LS_ANALYZER, []);
    return Array.isArray(r) ? r : [];
  }
  const af = { res: null, focusId: null, busy: false };

  function afSaveRecent(out) {
    if (!out.scored || !out.scored.length) return;
    const top = out.scored[0];
    const t = TECH_MAP[top.id];
    if (!t) return;
    const list = afLoadRecent().filter(x => !(x && x.url === out.url && x.caption === out.caption));
    list.unshift({ url: out.url, caption: out.caption, techId: top.id, conf: top.conf, platform: out.platform, ts: Date.now() });
    saveJSON(LS_ANALYZER, list.slice(0, 5));
    afRenderRecent();
  }

  function afRenderRecent() {
    const wrap = $('#afRecentWrap');
    const box = $('#afRecent');
    if (!wrap || !box) return;
    const list = afLoadRecent();
    wrap.hidden = list.length === 0;
    const icons = { youtube: '▶', instagram: '📸', tiktok: '🎵', threads: '🧵', vimeo: '🎬', other: '🔗', text: '🔤' };
    box.innerHTML = list.map((it, i) => {
      const t = TECH_MAP[it.techId];
      const d = new Date(it.ts || Date.now());
      const date = isNaN(d.getTime()) ? '' : (d.getMonth() + 1) + '.' + d.getDate();
      const src = (it.caption || it.url || '').slice(0, 48);
      return '<button type="button" class="af-recent-item" data-af-recent="' + i + '">' +
        '<span class="af-recent-ic" aria-hidden="true">' + (icons[it.platform] || '🔗') + '</span>' +
        '<span class="af-recent-main"><strong>' + esc(t ? t.ko : '기술 미판별') + '</strong><small>' + esc(src) + '</small></span>' +
        '<span class="af-recent-meta">' + (it.conf ? it.conf + '% · ' : '') + esc(date) + '</span>' +
      '</button>';
    }).join('');
  }

  async function afRun() {
    if (af.busy) return;
    const urlEl = $('#afUrl');
    const capEl = $('#afCaption');
    const resEl = $('#afResult');
    if (!urlEl || !capEl || !resEl) return;
    const url = urlEl.value.trim();
    const caption = capEl.value.trim();
    if (!url && !caption) { toast('링크나 캡션을 먼저 넣어 주세요'); urlEl.focus(); return; }
    const p = afParseInput(url || caption);
    af.busy = true;
    const go = $('#afGo');
    if (go) { go.disabled = true; go.textContent = '⏳ 분석 중…'; }
    resEl.innerHTML = '<div class="af-loading"><span class="af-spinner" aria-hidden="true"></span> 영상을 분석하고 있어요…</div>';

    const out = { url: url, caption: caption, platform: p.platform, kind: p.kind || '', video: null, note: '', text: '', scored: [], verified: null };
    const parts = [];
    if (p.platform === 'youtube') {
      if (p.id) {
        const storedId = afStoredTechByVideoId(p.id);
        const oe = await afFetchOembed(p.id);
        const sv = storedId ? (DATA.videos[storedId] || {}) : {};
        out.video = {
          id: p.id,
          storedId: storedId,
          title: (oe.ok && oe.title) || sv.title || '',
          channel: (oe.ok && oe.channel) || sv.channel || '',
          thumb: (oe.ok && oe.thumb) || ('https://i.ytimg.com/vi/' + p.id + '/hqdefault.jpg'),
          oembed: !!oe.ok
        };
        if (out.video.title) parts.push(out.video.title);
        if (!oe.ok && !storedId && !caption) {
          out.note = '⚠️ 유튜브에서 영상 제목을 자동으로 불러오지 못했어요. 캡션·제목 칸에 기술명을 한 줄 넣어 다시 분석해 주세요.';
        }
      } else {
        out.note = '⚠️ 유튜브 링크에서 영상 ID를 찾지 못했어요. watch?v=… / youtu.be/… / shorts/… 형태의 링크를 붙여넣어 주세요.';
      }
    } else if (p.platform === 'instagram' || p.platform === 'tiktok' || p.platform === 'threads') {
      const nm = p.platform === 'instagram' ? '인스타' : p.platform === 'tiktok' ? '틱톡' : '스레드';
      if (!caption) out.note = '📸 ' + nm + '는 링크만으로는 제목을 읽을 수 없어요. 영상 캡션이나 기술명을 캡션 칸에 한 줄만 붙여 넣어 주세요!';
      else out.note = '📸 ' + nm + ' 링크는 자동 조회가 안 돼서 캡션으로 분석했어요.';
    } else if (p.platform === 'other' || p.platform === 'vimeo') {
      if (!caption) out.note = '🔗 이 플랫폼은 링크만으로는 제목을 읽을 수 없어요. 캡션·제목 칸에 기술명을 한 줄 넣어 주세요.';
    } else if (p.platform === 'text') {
      parts.push(url);
    }
    if (caption) parts.push(caption);
    out.text = parts.join(' ').trim();
    out.scored = out.text ? afScoreText(out.text) : [];
    const verTech = out.video && out.video.storedId ? out.video.storedId : null;
    if (verTech && TECH_MAP[verTech]) {
      out.verified = verTech;
      const rest = out.scored.filter(s => s.id !== verTech);
      out.scored = [{ id: verTech, score: 0, hits: [], conf: 100, verified: true }].concat(rest);
    }
    af.res = out;
    af.focusId = out.scored.length ? out.scored[0].id : null;
    af.busy = false;
    if (go) { go.disabled = false; go.textContent = '🔍 분석하기'; }
    afRender();
    if (out.scored.length) afSaveRecent(out);
  }

  function afVideoCardHTML(res) {
    const labels = { youtube: '▶ YouTube', instagram: '📸 Instagram', tiktok: '🎵 TikTok', threads: '🧵 Threads', vimeo: '🎬 Vimeo', other: '🔗 링크', text: '🔤 키워드' };
    const v = res.video;
    if (v) {
      let badge;
      if (v.storedId) badge = '<span class="af-badge af-badge-ok">✓ 도감 등록 영상 · 100% 일치</span>';
      else if (v.oembed) badge = '<span class="af-badge af-badge-info">✓ 제목·채널 자동 조회 (YouTube oEmbed)</span>';
      else badge = '<span class="af-badge af-badge-warn">⚠ 제목 자동 조회 실패 — 캡션으로 분석</span>';
      return '<div class="af-video">' +
        (v.thumb ? '<span class="af-thumb"><img src="' + esc(v.thumb) + '" alt="" loading="lazy" width="160" height="90" /></span>' : '') +
        '<div class="af-video-info">' +
          '<span class="af-platform">' + labels.youtube + (res.kind === 'shorts' ? ' · Shorts' : '') + '</span>' +
          '<p class="af-video-title">' + esc(v.title || '제목 없음') + '</p>' +
          (v.channel ? '<p class="af-video-ch">' + esc(v.channel) + '</p>' : '') +
          badge +
        '</div>' +
      '</div>';
    }
    if (res.platform !== 'text') {
      return '<div class="af-video af-video-plain"><div class="af-video-info">' +
        '<span class="af-platform">' + (labels[res.platform] || '🔗 링크') + '</span>' +
        '<p class="af-video-title">' + esc(res.url) + '</p>' +
      '</div></div>';
    }
    return '';
  }

  function afTopHTML(res, top) {
    const t = TECH_MAP[top.id];
    if (!t) return '';
    const verified = !!top.verified;
    const hits = (top.hits || []).filter(Boolean).slice(0, 4);
    const confCls = verified || top.conf >= 80 ? 'is-perfect' : top.conf >= 60 ? 'is-mid' : 'is-low';
    const points = (t.steps || []).slice(0, 2).map(s => '<li>' + esc(s) + '</li>').join('');
    return '<article class="af-top">' +
      '<div class="af-top-head">' +
        '<p class="af-kicker">' + (verified ? '🏆 도감 등록 영상 — 100% 일치' : '🎯 가장 유력한 기술') + '</p>' +
        '<span class="af-conf ' + confCls + '">신뢰도 <b>' + (verified ? '100%' : top.conf + '%') + '</b></span>' +
      '</div>' +
      '<h3 class="af-tech-ko">' + esc(t.ko) + '</h3>' +
      '<p class="af-tech-en">' + esc(t.en) + '</p>' +
      '<div class="af-pills">' +
        '<span class="pill cat-' + CAT_CLASS[t.cat] + '">' + CAT_ICON[t.cat] + ' ' + esc(t.cat) + '</span>' +
        '<span class="pill pill-level lv-' + esc(t.level) + '">' + esc(t.level) + '</span>' +
        '<span class="pill pill-mode">' + esc(MODE_LABEL[t.mode]) + '</span>' +
      '</div>' +
      (hits.length ? '<div class="af-hits"><span class="af-hits-label">매칭 키워드</span>' + hits.map(h => '<span class="af-hit">' + esc(h) + '</span>').join('') + '</div>' : '') +
      '<p class="af-summary">' + esc(t.summary) + '</p>' +
      (points ? '<div class="af-points"><b>핵심 포인트</b><ul>' + points + '</ul></div>' : '') +
      '<button type="button" class="btn btn-primary af-open-btn" data-af-open="' + esc(t.id) + '">도감 상세 열기 →</button>' +
    '</article>';
  }

  function counterListHTML(t) {
    const counters = (t.counters || []).filter(c => c && c !== '—');
    if (!counters.length) return '<p class="m-counter-empty">방어보다 먼저 자세를 지키는 것이 최선입니다.</p>';
    return '<div class="m-counters">' + counters.map(c => {
      if (typeof c === 'string') return '<span class="m-counter-item"><i aria-hidden="true">↳</i>' + esc(c) + '</span>';
      const label = c.t || c.label || '';
      if (c.techId && TECH_MAP[c.techId]) {
        return '<button type="button" class="tchip tchip-counter" data-tech="' + esc(c.techId) + '" title="' + esc(TECH_MAP[c.techId].ko) + ' 상세 보기">' + esc(label) + ' <span>→</span></button>';
      }
      return '<span class="m-counter-item"><i aria-hidden="true">↳</i>' + esc(label) + '</span>';
    }).join('') + '</div>';
  }

  function afCounterHTML(t) {
    const ytCounter = ytSearchUrl(t.ko + ' ' + t.en + ' counter defense escape bjj');
    return '<section class="af-counter-card" aria-label="' + esc(t.ko) + ' 카운터 방어 기술">' +
      '<div class="af-counter-head"><h4>🛡️ 이 기술의 카운터 · 방어 기술 <span class="af-counter-for">' + esc(t.ko) + '</span></h4></div>' +
      (t.defenseTip ? '<div class="m-box m-defense-tip"><b>💡 핵심 방어 원칙</b>' + esc(t.defenseTip) + '</div>' : '') +
      '<p class="af-counter-sub">카운터 · 방어 기술 <small>— 칩을 누르면 해당 기술 상세로 이동</small></p>' +
      counterListHTML(t) +
      '<a class="m-search-link af-counter-video" href="' + ytCounter + '" target="_blank" rel="noopener noreferrer">▶ Counter 영상 보기 ↗</a>' +
    '</section>';
  }

  function afCandsHTML(res, focusId) {
    const others = res.scored.filter(s => s.id !== focusId).slice(0, 3);
    if (!others.length) return '';
    const cur = res.scored.find(s => s.id === focusId) || res.scored[0];
    const topScore = Math.max(1, cur ? cur.score : 1);
    return '<section class="af-cands" aria-label="후보 기술">' +
      '<h4>🤔 혹시 이 기술인가요? <small>후보 기술 — 누르면 이 기술로 다시 정리</small></h4>' +
      '<div class="af-cand-list">' +
        others.map((s, i) => {
          const c = TECH_MAP[s.id];
          if (!c) return '';
          const share = s.verified ? 100 : Math.min(99, Math.max(1, Math.round(100 * s.score / topScore)));
          const kw = (s.hits || []).slice(0, 2).map(h => '<span class="af-hit af-hit-sm">' + esc(h) + '</span>').join('');
          return '<button type="button" class="af-cand" data-af-focus="' + esc(c.id) + '">' +
            '<span class="af-cand-rank">' + (i + 2) + '</span>' +
            '<span class="af-cand-main"><strong>' + esc(c.ko) + '</strong><small>' + esc(c.en) + ' · ' + (s.verified ? '도감 등록 영상 100%' : '관련도 ' + share + '%') + '</small>' +
              (kw ? '<span class="af-cand-kws">' + kw + '</span>' : '') +
            '</span>' +
            '<span class="af-cand-arrow" aria-hidden="true">→</span>' +
          '</button>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function afEmptyHTML(res) {
    const tries = ['triangle', 'kimura', '힐훅', '하프 가드', '다스 초크', '오모플라타'];
    const hasText = !!(res && res.text);
    return '<div class="af-empty">' +
      '<p class="af-empty-ic" aria-hidden="true">🤷</p>' +
      '<p class="af-empty-title">' + (hasText ? '기술을 판별하지 못했어요.' : '분석할 내용이 없어요.') + '</p>' +
      '<p class="af-empty-sub">' + (hasText
        ? '영상 제목·캡션에 기술 이름이 없었나 봐요. 캡션·제목 칸에 기술명을 한 줄 넣고 다시 눌러 보세요. 아래 키워드를 눌러 바로 다시 분석할 수도 있어요.'
        : '캡션·제목 칸에 기술명을 한 줄 넣어 주세요. 예: The spinning triangle') + '</p>' +
      '<div class="af-try">' + tries.map(k => '<button type="button" class="chip" data-af-try="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>' +
    '</div>';
  }

  function afRender() {
    const resEl = $('#afResult');
    if (!resEl) return;
    const res = af.res;
    if (!res) { resEl.innerHTML = ''; return; }
    const top = res.scored.find(s => s.id === af.focusId) || res.scored[0] || null;
    const t = top ? TECH_MAP[top.id] : null;
    let html = '';
    const vc = afVideoCardHTML(res);
    if (vc) html += vc;
    if (res.note) html += '<div class="af-note" role="status">' + esc(res.note) + '</div>';
    if (t) html += afTopHTML(res, top) + afCounterHTML(t) + afCandsHTML(res, t.id);
    else html += afEmptyHTML(res);
    resEl.innerHTML = html;
  }

  function initAnalyzer() {
    const panel = $('#panel-find');
    if (!panel) return;
    const form = $('#afForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); afRun(); });
    const pasteBtn = $('#afPaste');
    if (pasteBtn) pasteBtn.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard');
        const txt = await navigator.clipboard.readText();
        if (txt && txt.trim()) {
          $('#afUrl').value = txt.trim();
          toast('링크를 붙여넣었어요');
          afRun();
        } else toast('클립보드가 비어 있어요');
      } catch (err) {
        $('#afUrl').focus();
        toast('붙여넣기 권한이 없어요. 입력창에 직접 붙여넣어 주세요');
      }
    });
    $$('.af-ex', panel).forEach(btn => btn.addEventListener('click', () => {
      const ex = AF_EXAMPLES[btn.dataset.ex];
      if (!ex) return;
      $('#afUrl').value = ex.url;
      $('#afCaption').value = ex.caption || '';
      afRun();
    }));
    const result = $('#afResult');
    if (result) result.addEventListener('click', (e) => {
      const open = e.target.closest('[data-af-open]');
      if (open) { openTech(open.dataset.afOpen); return; }
      const chip = e.target.closest('.tchip[data-tech]');
      if (chip) { openTech(chip.dataset.tech); return; }
      const focus = e.target.closest('[data-af-focus]');
      if (focus && af.res) {
        af.focusId = focus.dataset.afFocus;
        afRender();
        const topEl = $('#afResult .af-top');
        if (topEl) {
          try { window.scrollTo({ top: topEl.getBoundingClientRect().top + window.scrollY - 128, behavior: 'smooth' }); }
          catch (err) { /* ignore */ }
        }
        return;
      }
      const tryK = e.target.closest('[data-af-try]');
      if (tryK) { $('#afCaption').value = tryK.dataset.afTry; afRun(); }
    });
    const clearBtn = $('#afRecentClear');
    if (clearBtn) clearBtn.addEventListener('click', () => { saveJSON(LS_ANALYZER, []); afRenderRecent(); toast('최근 분석 기록을 지웠어요'); });
    const recent = $('#afRecent');
    if (recent) recent.addEventListener('click', (e) => {
      const b = e.target.closest('[data-af-recent]');
      if (!b) return;
      const item = afLoadRecent()[parseInt(b.dataset.afRecent, 10)];
      if (!item) return;
      $('#afUrl').value = item.url || '';
      $('#afCaption').value = item.caption || '';
      if (item.url || item.caption) afRun();
    });
    afRenderRecent();
  }

  function handleDeepLink() {
    try {
      const params = new URLSearchParams(location.search);
      const tech = params.get('tech');
      if (tech && TECH_MAP[tech]) {
        switchTab('dex', { scroll: false });
        openTech(tech);
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------------- Hero meta (v2.4 dynamic counts) ---------------- */
  function renderHeroMeta() {
    const el = $('#heroMeta');
    if (!el) return;
    const total = TECHS.length;
    const withVideo = TECHS.filter(t => DATA.videos && DATA.videos[t.id] && DATA.videos[t.id].id).length;
    const pct = total ? Math.round((withVideo / total) * 100) : 0;
    const evCount = (DATA.events && Array.isArray(DATA.events.list)) ? DATA.events.list.length : 0;
    el.innerHTML = '기술 <b>' + total + '</b> · 대회 <b>' + evCount + '</b> · 영상 <b>' + pct + '%</b>';
  }

  /* ---------------- Init ---------------- */
  function init() {
    renderHeroMeta();
    initTabs();
    initFilters();
    initTechGrid();
    initModal();
    initAnalyzer();
    renderFlow();
    renderPositions();
    initPositions();
    initFlowTree();
    initGlossary();
    initQuiz();
    initRankings();
    initBeginner();
    initEvents();
    renderDex();
    refreshChips();
    handleDeepLink();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
