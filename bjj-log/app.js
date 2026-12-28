/* =========================================================
   📓 주짓수 수련 일지 & 출석 잔디밭 (BJJ LOG)
   Vanilla JS · localStorage · no external libraries
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- Constants ---------------- */
  const LS_KEY = 'bjjLog.v1';
  const TABS = ['today', 'log', 'tech', 'stats'];
  const DAY = 86400000;
  const WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
  const BJJ_BASE = '../bjj/';

  const TYPE_META = {
    gi: { ko: '기 Gi', short: '기', cls: 'badge-gi', emoji: '🥋' },
    nogi: { ko: '노기 No-Gi', short: '노기', cls: 'badge-nogi', emoji: '🤼' },
    open: { ko: '오픈매트', short: '오픈매트', cls: 'badge-open', emoji: '🧩' },
    seminar: { ko: '세미나', short: '세미나', cls: 'badge-seminar', emoji: '🎓' },
    comp: { ko: '대회', short: '대회', cls: 'badge-comp', emoji: '🏆' }
  };
  const TYPE_KEYS = ['gi', 'nogi', 'open', 'seminar', 'comp'];
  const MOODS = {
    1: { e: '😴', l: '매우 낮음' },
    2: { e: '😐', l: '낮음' },
    3: { e: '🙂', l: '보통' },
    4: { e: '💪', l: '높음' },
    5: { e: '🔥', l: '최고' }
  };
  const BELTS = {
    white: { ko: '화이트벨트', short: '화이트', cls: 'b-white' },
    blue: { ko: '블루벨트', short: '블루', cls: 'b-blue' },
    purple: { ko: '퍼플벨트', short: '퍼플', cls: 'b-purple' },
    brown: { ko: '브라운벨트', short: '브라운', cls: 'b-brown' },
    black: { ko: '블랙벨트', short: '블랙', cls: 'b-black' }
  };
  const BELT_KEYS = ['white', 'blue', 'purple', 'brown', 'black'];
  const MASTERY = ['배움', '연습중', '주특기'];
  const HEAT_WEEKS = 20;

  /* ---------------- DOM helpers ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- Date helpers ---------------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function toDateStr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseDateStr(s) {
    const p = String(s || '').split('-').map(Number);
    if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return new Date(NaN);
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0, 0);
  }
  function todayStr() { return toDateStr(new Date()); }
  function addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
  function daysDiff(aStr, bStr) { return Math.round((parseDateStr(aStr) - parseDateStr(bStr)) / DAY); }
  function fmtKoDate(s) { const d = parseDateStr(s); if (isNaN(d)) return s; return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD_KO[d.getDay()] + '요일'; }
  function fmtShort(s) { const d = parseDateStr(s); if (isNaN(d)) return s; return (d.getMonth() + 1) + '/' + d.getDate(); }
  function fmtDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    if (isNaN(d)) return '—';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDuration(min) {
    min = Math.max(0, Math.round(min || 0));
    if (min < 60) return min + '분';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? h + '시간 ' + m + '분' : h + '시간';
  }
  function isValidDateStr(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(parseDateStr(s)); }
  function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------------- Technique catalog (BJJ 도감 88종, read-only snapshot) ---------------- */
  const TECH_LIST = Array.isArray(window.BJJ_TECHS) ? window.BJJ_TECHS.slice() : [];
  const TECH_MAP = {};
  TECH_LIST.forEach((t) => { TECH_MAP[t.id] = t; });
  function bjjLink(id) { return BJJ_BASE + '?tech=' + encodeURIComponent(id) + '#dex'; }
  function techKey(t) {
    if (!t) return '';
    if (t.id) return 'id:' + t.id;
    const name = String(t.name || '').trim();
    return name ? 'custom:' + name.toLowerCase() : '';
  }

  /* ---------------- State ---------------- */
  function defaultState() {
    return {
      version: 1,
      records: [],
      mastery: {},
      belt: { color: 'white', stripes: 0, promotedAt: '', startedAt: '' },
      goals: { week: 3, month: 12 },
      updatedAt: null
    };
  }
  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    const src = raw.state && typeof raw.state === 'object' ? raw.state : raw;
    const out = base;
    if (Array.isArray(src.records)) {
      out.records = src.records.map((r) => normalizeRecord(r)).filter(Boolean);
    }
    if (src.mastery && typeof src.mastery === 'object') {
      Object.keys(src.mastery).forEach((k) => {
        const v = Number(src.mastery[k]);
        if (v === 1 || v === 2) out.mastery[k] = v; else if (v === 0) out.mastery[k] = 0;
      });
    }
    if (src.belt && typeof src.belt === 'object') {
      const b = src.belt;
      out.belt.color = BELT_KEYS.indexOf(b.color) >= 0 ? b.color : 'white';
      out.belt.stripes = Math.min(4, Math.max(0, parseInt(b.stripes, 10) || 0));
      out.belt.promotedAt = isValidDateStr(b.promotedAt) ? b.promotedAt : '';
      out.belt.startedAt = isValidDateStr(b.startedAt) ? b.startedAt : '';
    }
    const g = src.goals && typeof src.goals === 'object' ? src.goals : {};
    out.goals = {
      week: Math.min(7, Math.max(1, parseInt(g.week, 10) || 3)),
      month: Math.min(31, Math.max(1, parseInt(g.month, 10) || 12))
    };
    out.updatedAt = src.updatedAt || null;
    return out;
  }
  function normalizeRecord(r) {
    if (!r || typeof r !== 'object') return null;
    if (!isValidDateStr(r.date)) return null;
    const type = TYPE_KEYS.indexOf(r.type) >= 0 ? r.type : 'gi';
    const techniques = Array.isArray(r.techniques) ? r.techniques.map((t) => {
      if (!t || typeof t !== 'object') return null;
      if (t.id && TECH_MAP[t.id]) return { id: t.id, name: TECH_MAP[t.id].ko };
      const name = String(t.name || (t.id ? TECH_MAP[t.id] && TECH_MAP[t.id].ko : '') || '').trim().slice(0, 40);
      if (!name) return null;
      return { id: t.id || null, name: name };
    }).filter(Boolean).slice(0, 20) : [];
    return {
      id: typeof r.id === 'string' && r.id ? r.id : uid(),
      date: r.date,
      type: type,
      minutes: Math.min(600, Math.max(0, parseInt(r.minutes, 10) || 0)),
      rounds: Math.min(30, Math.max(0, parseInt(r.rounds, 10) || 0)),
      intensity: Math.min(5, Math.max(1, parseInt(r.intensity, 10) || 3)),
      techniques: techniques,
      good: String(r.good || '').slice(0, 300),
      stuck: String(r.stuck || '').slice(0, 300),
      goal: String(r.goal || '').slice(0, 300),
      quick: !!r.quick,
      sample: !!r.sample,
      createdAt: Number(r.createdAt) || Date.now(),
      updatedAt: Number(r.updatedAt) || Date.now()
    };
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }
  function saveState() {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      showToast('저장 공간이 부족해 기록을 저장하지 못했어요 😥');
      return false;
    }
  }

  let state = loadState();
  let currentTab = 'today';
  let editingId = null;
  let selectedDate = null;
  let sheetDate = null;
  let confirmResolve = null;
  let toastTimer = null;
  let techFilter = 'all';
  let techSearchQuery = '';
  let form = { type: 'gi', rounds: 0, intensity: 3, techs: [] };
  let sugRows = [];
  let sugCursor = 0;
  const UNDO_LIMIT = 20;
  const UNDO_TOAST_MS = 8000;
  let undoStack = [];
  let lastSnapshot = null;

  /* ---------------- Computations ---------------- */
  function countByDate() {
    const m = new Map();
    state.records.forEach((r) => { m.set(r.date, (m.get(r.date) || 0) + 1); });
    return m;
  }
  function computeStreaks(byDate) {
    const today = todayStr();
    let cursor = parseDateStr(today);
    if (!byDate.has(today)) cursor = addDays(cursor, -1);
    let daily = 0;
    while (byDate.has(toDateStr(cursor))) { daily++; cursor = addDays(cursor, -1); }

    const dates = Array.from(byDate.keys()).sort();
    let longest = 0, run = 0, prev = null;
    dates.forEach((ds) => {
      if (prev && daysDiff(ds, prev) === 1) run++; else run = 1;
      if (run > longest) longest = run;
      prev = ds;
    });

    const weeks = new Set();
    dates.forEach((ds) => weeks.add(toDateStr(mondayOf(parseDateStr(ds)))));
    let cw = mondayOf(new Date());
    if (!weeks.has(toDateStr(cw))) cw = addDays(cw, -7);
    let weekly = 0;
    while (weeks.has(toDateStr(cw))) { weekly++; cw = addDays(cw, -7); }
    return { daily: daily, longest: longest, weekly: weekly };
  }
  function techChipHTML(t) {
    if (t && t.id && TECH_MAP[t.id]) {
      const meta = TECH_MAP[t.id];
      return '<a class="tech-chip" href="' + bjjLink(t.id) + '" target="_blank" rel="noopener">' + esc(meta.ko) + ' <span class="arr" aria-hidden="true">↗</span></a>';
    }
    return '<span class="tech-chip is-custom">' + esc((t && t.name) || '기술') + '</span>';
  }
  function masteryOf(key) {
    const v = state.mastery[key];
    return v === 2 ? 2 : v === 1 ? 1 : 0;
  }
  function aggregateTech() {
    const map = new Map();
    state.records.forEach((r) => {
      const seen = {};
      (r.techniques || []).forEach((t) => {
        const key = techKey(t);
        if (!key || seen[key]) return;
        seen[key] = true;
        const meta = t.id ? TECH_MAP[t.id] : null;
        let a = map.get(key);
        if (!a) {
          a = {
            key: key, id: t.id || null,
            name: meta ? meta.ko : (t.name || '기술'),
            en: meta ? meta.en : '',
            cat: meta ? meta.cat : '',
            level: meta ? meta.level : '',
            isCustom: !meta,
            count: 0, dates: new Set(), last: '',
            gi: 0, nogi: 0, other: 0
          };
          map.set(key, a);
        }
        a.count++;
        a.dates.add(r.date);
        if (r.date > a.last) a.last = r.date;
        if (r.type === 'gi') a.gi++;
        else if (r.type === 'nogi') a.nogi++;
        else a.other++;
      });
    });
    return Array.from(map.values()).sort((a, b) =>
      b.count - a.count ||
      String(b.last || '').localeCompare(String(a.last || '')) ||
      a.name.localeCompare(b.name, 'ko')
    );
  }

  /* ---------------- Toast / Confirm ---------------- */
  function showToast(msg, opts) {
    opts = opts || {};
    const wrap = $('#toastWrap');
    wrap.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    const m = document.createElement('span');
    m.className = 'toast-msg';
    m.textContent = msg;
    t.appendChild(m);
    (opts.actions || []).forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-action' + (a.danger ? ' is-danger' : '') + (a.undo ? ' is-undo' : '');
      b.textContent = a.label;
      b.addEventListener('click', () => {
        if (t.parentNode) t.remove();
        if (typeof a.onClick === 'function') a.onClick();
      });
      t.appendChild(b);
    });
    wrap.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (t.parentNode) t.remove(); }, opts.timeout || 4200);
  }
  function confirmDialog(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      confirmResolve = resolve;
      $('#confirmTitle').textContent = opts.title || '확인';
      $('#confirmMsg').textContent = opts.message || '';
      const ok = $('#confirmOk');
      ok.textContent = opts.okLabel || '확인';
      ok.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
      $('#confirmCancel').textContent = opts.cancelLabel || '취소';
      $('#confirmModal').hidden = false;
      setTimeout(() => ok.focus(), 30);
    });
  }
  function closeConfirm(v) {
    const r = confirmResolve;
    confirmResolve = null;
    $('#confirmModal').hidden = true;
    if (r) r(v);
  }

  /* ---------------- Undo stack ---------------- */
  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }
  function pushUndo(label) {
    lastSnapshot = { state: cloneState(state), label: label || '작업', ts: Date.now() };
    undoStack.push(lastSnapshot);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    updateUndoUI();
  }
  function undoLast() {
    const snap = undoStack.pop();
    if (!snap) {
      showToast('되돌릴 작업이 없어요');
      return;
    }
    lastSnapshot = undoStack.length ? undoStack[undoStack.length - 1] : null;
    state = normalizeState(cloneState(snap.state));
    saveState();
    if (editingId) {
      const rec = state.records.find((r) => r.id === editingId);
      if (rec) fillForm(rec); else resetForm();
    }
    syncBeltInputs();
    renderAll();
    if (sheetDate) renderDaySheet();
    updateUndoUI();
    showToast('“' + snap.label + '” 작업을 되돌렸어요', { timeout: 3600 });
  }
  function updateUndoUI() {
    const btn = $('#undoLastBtn');
    if (btn) {
      const snap = undoStack.length ? undoStack[undoStack.length - 1] : null;
      btn.disabled = !snap;
      btn.title = snap ? ('마지막 작업: ' + snap.label) : '되돌릴 작업이 없어요';
    }
    const meta = $('#todayResetMeta');
    if (meta) {
      meta.textContent = '현재 기록 ' + state.records.length + '건 · 기술 ' + aggregateTech().length + '종 · 벨트 정보가 삭제돼요. 실수해도 실행 직후 되돌릴 수 있어요.';
    }
  }
  function undoAction(label) {
    return { label: label || '↩ 되돌리기', undo: true, onClick: undoLast };
  }

  /* ---------------- Tab navigation ---------------- */
  function switchTab(name, opts) {
    opts = opts || {};
    if (TABS.indexOf(name) < 0) name = 'today';
    currentTab = name;
    TABS.forEach((t) => {
      const panel = $('#panel-' + t);
      const btn = $('#tab-' + t);
      const on = t === name;
      panel.hidden = !on;
      if (on) {
        panel.classList.remove('is-enter');
        void panel.offsetWidth;
        panel.classList.add('is-enter');
      }
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (name === 'today') renderToday();
    else if (name === 'tech') renderTechTab();
    else if (name === 'stats') renderStatsTab();
    else if (name === 'log') { /* keep draft */ }
    if (opts.scroll !== false) {
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { window.scrollTo(0, 0); }
    }
    const headClear = $('#headerClearBtn');
    if (headClear) headClear.hidden = name !== 'log';
    document.body.classList.toggle('is-log-tab', name === 'log');
    try { history.replaceState(null, '', '#' + name); } catch (e) {}
  }

  /* ---------------- Today / dashboard ---------------- */
  function updateQuickButtons(todayRecs) {
    [['gi', '#quickGiBtn', '도복 입고 · 기본 60분으로 바로 기록'], ['nogi', '#quickNogiBtn', '래시가드 · 기본 60분으로 바로 기록']].forEach((cfg) => {
      const btn = $(cfg[1]);
      if (!btn) return;
      const done = todayRecs.filter((r) => r.type === cfg[0]);
      btn.classList.toggle('is-done', done.length > 0);
      const mark = $('.quick-mark', btn);
      const small = $('.quick-text small', btn);
      if (done.length) {
        mark.textContent = '✓';
        small.textContent = '오늘 ' + done.length + '회 기록됨 · 누르면 취소·수정';
      } else {
        mark.textContent = '＋';
        small.textContent = cfg[2];
      }
    });
    renderQuickCancels(todayRecs);
  }

  function renderQuickCancels(todayRecs) {
    const box = $('#quickCancels');
    if (!box) return;
    const rows = [];
    ['gi', 'nogi'].forEach((type) => {
      const done = todayRecs.filter((r) => r.type === type);
      if (!done.length) return;
      const label = type === 'gi' ? '기(Gi)' : '노기(No-Gi)';
      rows.push('<button type="button" class="quick-cancel-btn" data-quick-cancel="' + type + '">✕ 오늘 ' + label + ' 출석 취소' + (done.length > 1 ? ' (최근 ' + done.length + '회 중 1회)' : '') + '</button>');
    });
    box.innerHTML = rows.join('');
    box.hidden = !rows.length;
  }

  function renderToday() {
    const today = todayStr();
    const now = new Date();
    $('#todayEyebrow').textContent = WD_KO[now.getDay()] + '요일 · ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일';

    const counts = countByDate();
    const recs = state.records;
    const todayRecs = recs.filter((r) => r.date === today);
    const totalDays = counts.size;
    const totalMin = recs.reduce((s, r) => s + (r.minutes || 0), 0);

    $('#statTotalDays').textContent = String(totalDays);
    $('#statTotalSub').textContent = recs.length + '회 · ' + fmtDuration(totalMin);

    const mKey = today.slice(0, 7);
    const monthRecs = recs.filter((r) => String(r.date).slice(0, 7) === mKey);
    const monthDays = new Set(monthRecs.map((r) => r.date)).size;
    const monthMin = monthRecs.reduce((s, r) => s + (r.minutes || 0), 0);
    $('#statMonthDays').textContent = String(monthDays);
    $('#statMonthSub').textContent = monthRecs.length + '회 · ' + fmtDuration(monthMin);

    const weekMonday = toDateStr(mondayOf(now));
    const weekDays = new Set(recs.filter((r) => r.date >= weekMonday && r.date <= today).map((r) => r.date)).size;
    renderGoals(weekDays, monthDays);

    const st = computeStreaks(counts);
    $('#statStreakDays').textContent = String(st.daily);
    $('#statStreakSub').textContent = '연속 ' + st.weekly + '주 · 최장 ' + st.longest + '일';

    const badge = $('#todayBadge');
    if (todayRecs.length) {
      badge.textContent = '오늘 출석 완료 ✓ ' + todayRecs.length + '회';
      badge.classList.add('is-done');
    } else {
      badge.textContent = '오늘 아직 미출석';
      badge.classList.remove('is-done');
    }
    $('#todayGreeting').textContent = todayRecs.length
      ? '오늘 수련 완료! 잔디가 한 칸 더 자랐어요. 🥋'
      : (totalDays ? '오늘의 수련을 기록해 잔디밭을 이어가세요.' : '첫 잔디를 심어 볼까요? 오늘 수련을 기록해 보세요.');

    updateQuickButtons(todayRecs);
    renderHeatmap();
    renderTimeline();
    updateUndoUI();
  }

  function renderGoals(weekDays, monthDays) {
    const goals = (state.goals && state.goals.week >= 1) ? state.goals : { week: 3, month: 12 };
    const cfg = [
      { key: 'week', days: weekDays, goal: goals.week, row: '#goalWeekRow', text: '#goalWeekText', bar: '#goalWeekBar', fill: '#goalWeekFill', unit: '일', label: '이번 주' },
      { key: 'month', days: monthDays, goal: goals.month, row: '#goalMonthRow', text: '#goalMonthText', bar: '#goalMonthBar', fill: '#goalMonthFill', unit: '일', label: '이번 달' }
    ];
    cfg.forEach((c) => {
      const row = $(c.row), txt = $(c.text), bar = $(c.bar), fill = $(c.fill);
      if (!row || !txt || !bar || !fill) return;
      const pct = Math.min(100, Math.round(c.days / c.goal * 100));
      const done = c.days >= c.goal;
      row.classList.toggle('is-done', done);
      txt.textContent = c.days + ' / ' + c.goal + c.unit + ' (' + pct + '%)' + (done ? ' 🎉 목표 달성!' : '');
      fill.style.width = pct + '%';
      bar.setAttribute('aria-valuemax', String(c.goal));
      bar.setAttribute('aria-valuenow', String(Math.min(c.days, c.goal)));
      const sel = $(c.key === 'week' ? '#goalWeekSel' : '#goalMonthSel');
      if (sel && Number(sel.value) !== c.goal) sel.value = String(c.goal);
    });
    const pill = $('#goalPill');
    if (pill) pill.textContent = '주 ' + goals.week + '일 · 월 ' + goals.month + '일';
  }

  function initGoalSelects() {
    const wSel = $('#goalWeekSel');
    const mSel = $('#goalMonthSel');
    if (wSel && !wSel.options.length) {
      for (let i = 1; i <= 7; i++) {
        const o = document.createElement('option');
        o.value = String(i); o.textContent = '주 ' + i + '일';
        wSel.appendChild(o);
      }
    }
    if (mSel && !mSel.options.length) {
      [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30].forEach((n) => {
        const o = document.createElement('option');
        o.value = String(n); o.textContent = '월 ' + n + '일';
        mSel.appendChild(o);
      });
      const cur = (state.goals && state.goals.month) || 12;
      if (!Array.from(mSel.options).some((o) => Number(o.value) === cur)) {
        const o = document.createElement('option');
        o.value = String(cur); o.textContent = '월 ' + cur + '일';
        mSel.appendChild(o);
      }
    }
  }

  function renderHeatmap() {
    const grid = $('#heatGrid');
    const monthsEl = $('#heatMonths');
    if (!grid) return;
    const today = todayStr();
    const curMonday = mondayOf(new Date());
    const startMonday = addDays(curMonday, -7 * (HEAT_WEEKS - 1));
    const counts = countByDate();

    let html = '';
    const monthLabels = [];
    let prevMonth = -1;
    let periodDays = 0;

    for (let w = 0; w < HEAT_WEEKS; w++) {
      const mon = addDays(startMonday, w * 7);
      const m = mon.getMonth();
      if (m !== prevMonth) { monthLabels.push({ col: w, label: (m + 1) + '월' }); prevMonth = m; }
      for (let d = 0; d < 7; d++) {
        const date = addDays(mon, d);
        const ds = toDateStr(date);
        const isFuture = ds > today;
        const cnt = counts.get(ds) || 0;
        const lv = cnt >= 2 ? 2 : cnt;
        if (!isFuture && cnt) periodDays++;
        const label = (date.getMonth() + 1) + '월 ' + date.getDate() + '일 ' + WD_KO[date.getDay()] + '요일 · ' + (cnt ? cnt + '회 수련' : '기록 없음');
        const cls = 'heat-cell lv-' + lv + (ds === today ? ' is-today' : '') + (ds === selectedDate ? ' is-selected' : '');
        if (isFuture) {
          html += '<span class="' + cls + ' is-future" aria-hidden="true"></span>';
        } else {
          html += '<button type="button" class="' + cls + '" data-date="' + ds + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"></button>';
        }
      }
    }
    grid.innerHTML = html;

    let mhtml = '';
    monthLabels.forEach((lb, i) => {
      const next = i + 1 < monthLabels.length ? monthLabels[i + 1].col : HEAT_WEEKS;
      const span = next - lb.col;
      if (span >= 2) mhtml += '<span style="grid-column:' + (lb.col + 1) + ' / span ' + span + '">' + lb.label + '</span>';
    });
    monthsEl.innerHTML = mhtml;

    const st = computeStreaks(counts);
    $('#heatFoot').innerHTML = '최근 ' + HEAT_WEEKS + '주 <strong>' + periodDays + '일</strong> 출석 · 최다 연속 <strong>' + st.longest + '일</strong>';
  }

  function memoSnippet(r) {
    const parts = [];
    if (r.good) parts.push('<b>잘된 점</b> ' + esc(r.good));
    if (r.stuck) parts.push('<b>막힌 점</b> ' + esc(r.stuck));
    if (r.goal) parts.push('<b>목표</b> ' + esc(r.goal));
    return parts.join(' · ');
  }
  function recordItemHTML(r) {
    const d = parseDateStr(r.date);
    const tm = TYPE_META[r.type] || TYPE_META.gi;
    const mood = MOODS[r.intensity];
    const techs = r.techniques || [];
    const chips = techs.slice(0, 4).map(techChipHTML).join('') + (techs.length > 4 ? '<span class="tech-chip tech-chip-more">+' + (techs.length - 4) + '</span>' : '');
    const metaParts = [];
    if (r.minutes) metaParts.push('⏱ ' + r.minutes + '분');
    if (r.rounds) metaParts.push('🤼 ' + r.rounds + 'R');
    const memo = memoSnippet(r);
    return '<li class="tl-item" data-id="' + esc(r.id) + '">' +
      '<div class="tl-date"><span class="tl-day">' + d.getDate() + '</span><span class="tl-mon">' + (d.getMonth() + 1) + '월 · ' + WD_KO[d.getDay()] + '</span></div>' +
      '<div class="tl-main">' +
        '<div class="tl-top"><span class="badge ' + tm.cls + '">' + tm.emoji + ' ' + tm.ko + '</span>' +
          (metaParts.length ? '<span class="tl-meta">' + metaParts.join(' · ') + '</span>' : '') +
          (mood ? '<span class="tl-mood" title="컨디션·강도">' + mood.e + '</span>' : '') +
          (r.quick ? '<span class="pill">원탭</span>' : '') +
        '</div>' +
        (chips ? '<div class="tl-techs">' + chips + '</div>' : '') +
        (memo ? '<p class="tl-memo">' + memo + '</p>' : '') +
      '</div>' +
      '<div class="tl-actions">' +
        '<button type="button" class="icon-btn" data-act="edit" data-id="' + esc(r.id) + '" aria-label="' + esc(fmtKoDate(r.date)) + ' 기록 수정">✏️</button>' +
        '<button type="button" class="icon-btn is-danger" data-act="del" data-id="' + esc(r.id) + '" aria-label="' + esc(fmtKoDate(r.date)) + ' 기록 삭제">🗑️</button>' +
      '</div>' +
    '</li>';
  }

  function renderTimeline() {
    const list = $('#timelineList');
    const empty = $('#timelineEmpty');
    const recs = state.records.slice().sort((a, b) =>
      String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0)
    );
    $('#timelineCount').textContent = recs.length + '개';
    if (!recs.length) {
      list.innerHTML = '';
      list.hidden = true;
      empty.hidden = false;
      return;
    }
    list.hidden = false;
    empty.hidden = true;
    list.innerHTML = recs.slice(0, 10).map(recordItemHTML).join('');
  }

  /* ---------------- Quick add ---------------- */
  function quickAdd(type) {
    const today = todayStr();
    const sameType = state.records
      .filter((r) => r.date === today && r.type === type)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const existing = sameType[0];
    if (existing) {
      showToast('오늘 ' + TYPE_META[type].ko + ' 출석은 이미 기록돼 있어요', {
        timeout: 6000,
        actions: [
          { label: '방금 출석 취소', danger: true, onClick: () => cancelQuick(type) },
          { label: '수정하기', onClick: () => editRecord(existing.id) }
        ]
      });
      return;
    }
    pushUndo('원탭 출석');
    const rec = {
      id: uid(), date: today, type: type, minutes: 60, rounds: 0, intensity: 3,
      techniques: [], good: '', stuck: '', goal: '', quick: true, sample: false,
      createdAt: Date.now(), updatedAt: Date.now()
    };
    state.records.push(rec);
    saveState();
    renderToday();
    showToast('오늘 ' + TYPE_META[type].ko + ' 출석 기록! 🥋 잔디 +1', {
      timeout: UNDO_TOAST_MS,
      actions: [
        { label: '메모 추가', onClick: () => editRecord(rec.id) },
        undoAction()
      ]
    });
  }

  function cancelQuick(type) {
    const today = todayStr();
    const list = state.records
      .filter((r) => r.date === today && r.type === type)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!list.length) {
      showToast('취소할 오늘 ' + TYPE_META[type].ko + ' 출석이 없어요');
      return;
    }
    const rec = list[0];
    pushUndo('출석 취소');
    removeRecord(rec.id);
    saveState();
    renderAll();
    if (sheetDate) renderDaySheet();
    showToast('오늘 ' + TYPE_META[type].ko + ' 출석을 취소했어요', {
      timeout: UNDO_TOAST_MS,
      actions: [undoAction()]
    });
  }

  function removeRecord(id) {
    const i = state.records.findIndex((r) => r.id === id);
    if (i >= 0) state.records.splice(i, 1);
    if (editingId === id) { editingId = null; resetForm(); }
  }
  function deleteRecord(id) {
    const rec = state.records.find((r) => r.id === id);
    if (!rec) return;
    pushUndo('기록 삭제');
    removeRecord(id);
    saveState();
    renderAll();
    if (sheetDate) renderDaySheet();
    showToast(fmtKoDate(rec.date) + ' 기록을 삭제했어요', {
      timeout: UNDO_TOAST_MS,
      actions: [undoAction()]
    });
  }

  /* ---------------- Day sheet ---------------- */
  function openDaySheet(ds) {
    sheetDate = ds;
    selectedDate = ds;
    renderHeatmap();
    renderDaySheet();
    $('#daySheet').hidden = false;
    document.body.classList.add('is-locked');
    setTimeout(() => { const b = $('#daySheetClose'); if (b) b.focus(); }, 30);
  }
  function closeDaySheet() {
    $('#daySheet').hidden = true;
    document.body.classList.remove('is-locked');
    sheetDate = null;
    selectedDate = null;
    renderHeatmap();
  }
  function renderDaySheet() {
    if (!sheetDate) return;
    const recs = state.records.filter((r) => r.date === sheetDate).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const totalMin = recs.reduce((s, r) => s + (r.minutes || 0), 0);
    $('#daySheetTitle').textContent = fmtKoDate(sheetDate);
    $('#daySheetSub').textContent = recs.length ? ('수련 ' + recs.length + '회 · ' + fmtDuration(totalMin)) : '수련 기록 없음';
    const body = $('#daySheetBody');
    if (!recs.length) {
      body.innerHTML = '<div class="sheet-empty">' +
        '<p class="empty-emoji" aria-hidden="true">🌱</p>' +
        '<p class="empty-title">이 날은 수련 기록이 없어요</p>' +
        '<p class="empty-sub">아래 버튼으로 이 날짜의 기록을 추가할 수 있어요.</p>' +
      '</div>';
      return;
    }
    body.innerHTML = recs.map((r) => {
      const tm = TYPE_META[r.type] || TYPE_META.gi;
      const mood = MOODS[r.intensity];
      const meta = [];
      if (r.minutes) meta.push('⏱ ' + r.minutes + '분');
      if (r.rounds) meta.push('🤼 스파링 ' + r.rounds + 'R');
      if (mood) meta.push(mood.e + ' ' + mood.l);
      const techs = (r.techniques || []);
      const memos = [];
      if (r.good) memos.push('<p class="sheet-rec-memo"><b>✅ 잘된 점</b> ' + esc(r.good) + '</p>');
      if (r.stuck) memos.push('<p class="sheet-rec-memo"><b>🧱 막힌 점</b> ' + esc(r.stuck) + '</p>');
      if (r.goal) memos.push('<p class="sheet-rec-memo"><b>🎯 다음 목표</b> ' + esc(r.goal) + '</p>');
      return '<article class="sheet-rec" data-id="' + esc(r.id) + '">' +
        '<div class="sheet-rec-top"><span class="badge ' + tm.cls + '">' + tm.emoji + ' ' + tm.ko + '</span>' +
          '<div class="sheet-rec-actions">' +
            '<button type="button" class="btn btn-ghost btn-small" data-act="edit" data-id="' + esc(r.id) + '">✏️ 수정</button>' +
            '<button type="button" class="btn btn-danger-ghost btn-small" data-act="del" data-id="' + esc(r.id) + '">🗑️ 삭제</button>' +
          '</div>' +
        '</div>' +
        (meta.length ? '<p class="sheet-rec-meta">' + meta.join(' · ') + '</p>' : '') +
        (techs.length ? '<div class="tl-techs">' + techs.map(techChipHTML).join('') + '</div>' : '') +
        memos.join('') +
      '</article>';
    }).join('');
  }

  /* ---------------- Log form ---------------- */
  function setType(type) {
    form.type = TYPE_KEYS.indexOf(type) >= 0 ? type : 'gi';
    $$('#f-type .seg-btn').forEach((b) => {
      const on = b.dataset.type === form.type;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  function setMood(n) {
    form.intensity = Math.min(5, Math.max(1, n || 3));
    $$('#f-intensity .mood-btn').forEach((b) => {
      const on = Number(b.dataset.mood) === form.intensity;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  function setRounds(n) {
    form.rounds = Math.min(30, Math.max(0, n || 0));
    $('#f-rounds').value = String(form.rounds);
    $('#f-roundsOut').textContent = String(form.rounds);
  }
  function setPicked(techs) {
    form.techs = (techs || []).map((t) => ({ id: t.id || null, name: t.name || (t.id && TECH_MAP[t.id] ? TECH_MAP[t.id].ko : '') })).filter((t) => t.id || t.name);
    renderPicked();
  }
  function renderPicked() {
    const box = $('#pickedTechs');
    box.innerHTML = form.techs.map((t) => {
      const key = techKey(t);
      if (t.id && TECH_MAP[t.id]) {
        const meta = TECH_MAP[t.id];
        return '<span class="picked-chip" data-key="' + esc(key) + '">' +
          '<a class="chip-link" href="' + bjjLink(t.id) + '" target="_blank" rel="noopener" title="BJJ 도감에서 ' + esc(meta.ko) + ' 보기">' + esc(meta.ko) + ' <span class="chip-arrow" aria-hidden="true">↗</span></a>' +
          '<button type="button" class="chip-x" data-remove-key="' + esc(key) + '" aria-label="' + esc(meta.ko) + ' 태그 빼기">✕</button>' +
        '</span>';
      }
      return '<span class="picked-chip is-custom" data-key="' + esc(key) + '">' +
        '<span class="chip-link">' + esc(t.name) + '</span>' +
        '<button type="button" class="chip-x" data-remove-key="' + esc(key) + '" aria-label="' + esc(t.name) + ' 태그 빼기">✕</button>' +
      '</span>';
    }).join('');
  }
  function addPicked(item) {
    const key = techKey(item);
    if (!key) return;
    if (form.techs.some((t) => techKey(t) === key)) {
      showToast('이미 추가한 기술이에요');
      return;
    }
    if (item.id && TECH_MAP[item.id]) form.techs.push({ id: item.id, name: TECH_MAP[item.id].ko });
    else form.techs.push({ id: null, name: String(item.name || '').trim().slice(0, 40) });
    renderPicked();
  }
  function removePicked(key) {
    form.techs = form.techs.filter((t) => techKey(t) !== key);
    renderPicked();
  }

  function searchTechs(q) {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    const q2 = query.replace(/\s+/g, '-');
    const scored = [];
    TECH_LIST.forEach((t) => {
      const ko = t.ko.toLowerCase(), en = t.en.toLowerCase(), id = t.id.toLowerCase();
      let score = 0;
      if (ko === query || en === query) score = 100;
      else if (ko.indexOf(query) === 0 || en.indexOf(query) === 0) score = 80;
      else if (ko.indexOf(query) > 0 || en.indexOf(query) > 0) score = 60;
      else if (id.indexOf(q2) >= 0 || (t.cat && t.cat.indexOf(query) >= 0)) score = 40;
      if (score) scored.push({ t: t, score: score });
    });
    return scored.sort((a, b) => b.score - a.score || a.t.ko.length - b.t.ko.length).slice(0, 7).map((x) => x.t);
  }

  function renderSuggest() {
    const box = $('#techSuggest');
    const input = $('#f-techSearch');
    const q = input.value.trim();
    if (!q) { hideSuggest(); return; }
    const matches = searchTechs(q);
    const exact = matches.some((t) => t.ko.toLowerCase() === q.toLowerCase() || t.en.toLowerCase() === q.toLowerCase());
    sugRows = matches.map((t) => ({ type: 'tech', tech: t }));
    if (!exact) sugRows.push({ type: 'custom', name: q });
    if (sugCursor >= sugRows.length) sugCursor = 0;

    box.innerHTML = sugRows.map((row, i) => {
      if (row.type === 'custom') {
        return '<button type="button" class="sug-item is-custom' + (i === sugCursor ? ' is-cursor' : '') + '" role="option" data-sug="' + i + '">＋ 직접 태그로 추가: “' + esc(row.name) + '”</button>';
      }
      const t = row.tech;
      const added = form.techs.some((x) => x.id === t.id);
      return '<button type="button" class="sug-item' + (i === sugCursor ? ' is-cursor' : '') + (added ? ' is-added' : '') + '" role="option" data-sug="' + i + '" aria-selected="' + (i === sugCursor ? 'true' : 'false') + '">' +
        '<span class="sug-main"><span class="sug-ko">' + esc(t.ko) + (added ? ' ✓' : '') + '</span><span class="sug-en">' + esc(t.en) + '</span></span>' +
        '<span class="sug-meta"><span class="sug-tag">' + esc(t.cat) + '</span><span class="sug-tag">' + esc(t.level) + '</span></span>' +
      '</button>';
    }).join('');
    if (!matches.length) {
      box.insertAdjacentHTML('afterbegin', '<p class="sug-empty">도감 88종에 없는 기술이에요 — 직접 태그로 추가해 보세요.</p>');
    }
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function hideSuggest() {
    const box = $('#techSuggest');
    if (!box) return;
    box.hidden = true;
    box.innerHTML = '';
    $('#f-techSearch').setAttribute('aria-expanded', 'false');
    sugRows = [];
    sugCursor = 0;
  }
  function pickSuggest(i) {
    const row = sugRows[i];
    if (!row) return;
    if (row.type === 'tech') addPicked(row.tech);
    else addPicked({ id: null, name: row.name });
    const input = $('#f-techSearch');
    input.value = '';
    hideSuggest();
    input.focus();
  }

  function resetForm() {
    editingId = null;
    $('#editBanner').hidden = true;
    $('#saveLogBtn').textContent = '💾 일지 저장';
    $('#resetFormBtn').textContent = '✕ 작성 취소 / 비우기';
    $('#f-date').value = todayStr();
    $('#f-minutes').value = '';
    setType('gi');
    setMood(3);
    setRounds(0);
    setPicked([]);
    $('#f-good').value = '';
    $('#f-stuck').value = '';
    $('#f-goal').value = '';
    $('#f-techSearch').value = '';
    hideSuggest();
    $$('#minuteChips button').forEach((b) => b.classList.remove('is-active'));
  }
  function fillForm(rec) {
    editingId = rec.id;
    $('#editBanner').hidden = false;
    $('#saveLogBtn').textContent = '✏️ 수정 저장';
    $('#resetFormBtn').textContent = '↩ 수정 취소';
    $('#f-date').value = rec.date;
    $('#f-minutes').value = rec.minutes ? String(rec.minutes) : '';
    setType(rec.type);
    setMood(rec.intensity);
    setRounds(rec.rounds);
    setPicked((rec.techniques || []).map((t) => ({ id: t.id, name: t.name })));
    $('#f-good').value = rec.good || '';
    $('#f-stuck').value = rec.stuck || '';
    $('#f-goal').value = rec.goal || '';
    $('#f-techSearch').value = '';
    hideSuggest();
    $$('#minuteChips button').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.min) === rec.minutes));
  }
  function editRecord(id) {
    const rec = state.records.find((r) => r.id === id);
    if (!rec) return;
    if (sheetDate) closeDaySheet();
    fillForm(rec);
    switchTab('log');
  }
  function clearLogForm() {
    const wasEditing = !!editingId;
    resetForm();
    showToast(wasEditing ? '수정을 취소하고 새 일지 폼으로 돌아왔어요' : '입력 내용을 모두 비웠어요');
  }

  function saveLog() {
    const date = $('#f-date').value;
    if (!isValidDateStr(date)) {
      showToast('날짜를 선택해 주세요 📅');
      $('#f-date').focus();
      return;
    }
    let minutes = parseInt($('#f-minutes').value, 10);
    if (isNaN(minutes) || minutes < 0) minutes = 0;
    minutes = Math.min(600, minutes);
    const data = {
      date: date,
      type: form.type,
      minutes: minutes,
      rounds: form.rounds,
      intensity: form.intensity,
      techniques: form.techs.map((t) => ({ id: t.id || null, name: t.name })),
      good: $('#f-good').value.trim().slice(0, 300),
      stuck: $('#f-stuck').value.trim().slice(0, 300),
      goal: $('#f-goal').value.trim().slice(0, 300)
    };
    if (editingId) {
      const rec = state.records.find((r) => r.id === editingId);
      if (rec) {
        pushUndo('일지 수정');
        Object.assign(rec, data, { quick: false, updatedAt: Date.now() });
        saveState();
        resetForm();
        renderAll();
        switchTab('today');
        showToast('일지를 수정했어요 ✏️', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
        return;
      }
    }
    pushUndo('일지 저장');
    const rec = Object.assign({ id: uid(), quick: false, sample: false, createdAt: Date.now(), updatedAt: Date.now() }, data);
    state.records.push(rec);
    saveState();
    resetForm();
    renderAll();
    switchTab('today');
    showToast('수련 일지가 저장됐어요! 🥋 잔디밭에 반영했어요', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
  }

  /* ---------------- My techniques ---------------- */
  function renderTechTab() {
    const agg = aggregateTech();
    const counts = [0, 0, 0];
    agg.forEach((t) => { counts[masteryOf(t.key)]++; });
    $('#sumTechCount').textContent = String(agg.length);
    $('#sumBaeum').textContent = String(counts[0]);
    $('#sumYeon').textContent = String(counts[1]);
    $('#sumJu').textContent = String(counts[2]);
    $$('#techFilter .filter-chip').forEach((b) => {
      const on = b.dataset.filter === techFilter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderMyTechList();
  }
  function myTechCardHTML(t) {
    const mstate = masteryOf(t.key);
    const masteryBtns = MASTERY.map((lab, i) =>
      '<button type="button" role="radio" aria-checked="' + (mstate === i ? 'true' : 'false') + '" data-m="' + i + '" class="' + (mstate === i ? 'is-active' : '') + '">' + lab + '</button>'
    ).join('');
    const canLink = !!(t.id && TECH_MAP[t.id]);
    const link = canLink
      ? '<a class="btn btn-ghost btn-small" href="' + bjjLink(t.id) + '" target="_blank" rel="noopener">🎬 BJJ 도감에서 영상 보기 <span aria-hidden="true">↗</span></a>'
      : '<span class="mytech-note">🏷️ 직접 입력 태그 · 도감 미등록 기술</span>';
    const metaBits = [];
    if (t.cat) metaBits.push(t.cat);
    if (t.level) metaBits.push(t.level + ' 난이도');
    metaBits.push('최근 ' + fmtShort(t.last));
    const typeBits = [];
    if (t.gi) typeBits.push('기 ' + t.gi);
    if (t.nogi) typeBits.push('노기 ' + t.nogi);
    if (t.other) typeBits.push('기타 ' + t.other);
    return '<article class="mytech-card" data-key="' + esc(t.key) + '" data-state="' + mstate + '">' +
      '<div class="mytech-head">' +
        '<div class="mytech-title">' +
          '<span class="mytech-ico" aria-hidden="true">' + (t.isCustom ? '🏷️' : '🥋') + '</span>' +
          '<div><h3>' + esc(t.name) + (t.en ? ' <small>' + esc(t.en) + '</small>' : '') + '</h3>' +
          '<p class="mytech-meta">' + esc(metaBits.join(' · ')) + '</p></div>' +
        '</div>' +
        '<span class="count-badge" title="일지에 기록된 횟수">' + t.count + '회</span>' +
      '</div>' +
      '<div class="mastery" role="radiogroup" aria-label="' + esc(t.name) + ' 숙련도">' + masteryBtns + '</div>' +
      '<div class="mytech-foot">' +
        '<span class="mytech-last">' + (typeBits.length ? esc(typeBits.join(' · ')) + ' · ' : '') + '총 ' + t.dates.size + '일</span>' +
        link +
      '</div>' +
    '</article>';
  }
  function renderMyTechList() {
    const list = $('#myTechList');
    const empty = $('#techEmpty');
    const all = aggregateTech();
    if (!all.length) {
      list.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    const q = techSearchQuery.trim().toLowerCase();
    const items = all.filter((t) => {
      if (techFilter !== 'all' && String(masteryOf(t.key)) !== techFilter) return false;
      if (q && t.name.toLowerCase().indexOf(q) < 0 && (t.en || '').toLowerCase().indexOf(q) < 0 && (t.cat || '').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (!items.length) {
      list.innerHTML = '<div class="empty"><p class="empty-emoji" aria-hidden="true">🔍</p><p class="empty-title">조건에 맞는 기술이 없어요</p><p class="empty-sub">필터나 검색어를 바꿔 보세요.</p></div>';
      return;
    }
    list.innerHTML = items.map(myTechCardHTML).join('');
  }

  /* ---------------- Stats / belt ---------------- */
  function beltCaption(b) {
    const today = todayStr();
    const parts = [];
    if (b.promotedAt) {
      const d = daysDiff(today, b.promotedAt);
      if (d === 0) parts.push('오늘 승급! 🎉');
      else if (d > 0) parts.push('승급 후 ' + d + '일째');
      else parts.push('승급까지 ' + (-d) + '일');
    }
    if (b.startedAt) {
      const d2 = daysDiff(today, b.startedAt);
      if (d2 >= 0) parts.push('수련 시작 D+' + d2);
      else parts.push('수련 시작 D-' + (-d2));
    }
    if (!parts.length) return '승급일·수련 시작일을 입력하면 D-day를 보여드려요.';
    return parts.join(' · ');
  }
  function renderStatsTab() {
    const b = state.belt;
    if (BELT_KEYS.indexOf(b.color) < 0) b.color = 'white';
    b.stripes = Math.min(4, Math.max(0, b.stripes || 0));

    $('#beltVisual').innerHTML = '<div class="belt-band ' + BELTS[b.color].cls + '">' +
      '<span class="belt-knot"></span>' +
      '<span class="belt-stripes">' + new Array(b.stripes + 1).join('<span class="belt-stripe"></span>') + '</span>' +
      '<span class="belt-tip"></span>' +
    '</div>';
    $('#beltPill').textContent = BELTS[b.color].short + '벨트 · 그랄 ' + b.stripes;
    $('#beltCaption').textContent = beltCaption(b);

    $$('#beltPicker .belt-opt').forEach((btn) => {
      const on = btn.dataset.belt === b.color;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    $$('#stripePicker button').forEach((btn) => {
      const on = Number(btn.dataset.stripes) === b.stripes;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if ($('#beltPromotedAt').value !== (b.promotedAt || '')) $('#beltPromotedAt').value = b.promotedAt || '';
    if ($('#beltStartedAt').value !== (b.startedAt || '')) $('#beltStartedAt').value = b.startedAt || '';

    renderRatio();
    renderMonthly();
    renderDataMeta();
  }

  function renderRatio() {
    const counts = { gi: 0, nogi: 0, open: 0, seminar: 0, comp: 0 };
    state.records.forEach((r) => { if (counts[r.type] !== undefined) counts[r.type]++; });
    const other = counts.open + counts.seminar + counts.comp;
    const total = counts.gi + counts.nogi + other;
    const bar = $('#ratioBar');
    const legend = $('#ratioLegend');
    if (!total) {
      bar.innerHTML = '<span class="ratio-empty">기록을 추가하면 비율이 보여요</span>';
      legend.innerHTML = '';
      $('#ratioSub').textContent = '기록 0회 기준';
      bar.setAttribute('aria-label', '기록이 없어 비율을 계산할 수 없습니다');
      return;
    }
    const pGi = Math.round(counts.gi / total * 100);
    const pNo = Math.round(counts.nogi / total * 100);
    const pOt = Math.max(0, 100 - pGi - pNo);
    let html = '';
    if (counts.gi) html += '<span class="ratio-seg rs-gi" style="width:' + (counts.gi / total * 100) + '%">' + (pGi >= 14 ? '기 ' + pGi + '%' : '') + '</span>';
    if (counts.nogi) html += '<span class="ratio-seg rs-nogi" style="width:' + (counts.nogi / total * 100) + '%">' + (pNo >= 14 ? '노기 ' + pNo + '%' : '') + '</span>';
    if (other) html += '<span class="ratio-seg rs-other" style="width:' + (other / total * 100) + '%">' + (pOt >= 14 ? '기타 ' + pOt + '%' : '') + '</span>';
    bar.innerHTML = html;
    bar.setAttribute('aria-label', '기 ' + pGi + '퍼센트, 노기 ' + pNo + '퍼센트' + (other ? ', 기타 ' + pOt + '퍼센트' : ''));
    let lg = '<li><i class="rs-gi"></i>기 Gi <strong>' + counts.gi + '회</strong> (' + pGi + '%)</li>';
    lg += '<li><i class="rs-nogi"></i>노기 No-Gi <strong>' + counts.nogi + '회</strong> (' + pNo + '%)</li>';
    if (other) lg += '<li><i class="rs-other"></i>기타 <strong>' + other + '회</strong> (' + pOt + '%) — 오픈매트 ' + counts.open + ' · 세미나 ' + counts.seminar + ' · 대회 ' + counts.comp + '</li>';
    legend.innerHTML = lg;
    $('#ratioSub').textContent = '총 ' + total + '회 기준 · 기 ' + pGi + '% vs 노기 ' + pNo + '%' + (other ? ' · 기타 ' + pOt + '%' : '');
  }

  function renderMonthly() {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: d.getFullYear() + '-' + pad2(d.getMonth() + 1),
        label: (d.getMonth() + 1) + '월',
        dates: new Set(),
        current: i === 0
      });
    }
    const byKey = {};
    months.forEach((m) => { byKey[m.key] = m; });
    state.records.forEach((r) => {
      const m = byKey[String(r.date).slice(0, 7)];
      if (m) m.dates.add(r.date);
    });
    const counts = months.map((m) => m.dates.size);
    const maxCount = Math.max.apply(null, counts.concat([0]));
    const scale = Math.max(1, maxCount);

    $('#mchart').innerHTML = months.map((m, i) => {
      const c = counts[i];
      const h = c ? Math.max(9, Math.round(c / scale * 100)) : 0;
      return '<div class="mcol' + (m.current ? ' is-current' : '') + (c ? '' : ' is-zero') + '">' +
        '<span class="mval">' + c + '</span>' +
        '<div class="mbar-wrap"><div class="mbar" style="height:' + h + '%"></div></div>' +
        '<span class="mlab">' + m.label + (m.current ? ' · 이번 달' : '') + '</span>' +
      '</div>';
    }).join('');
    $('#mchart').setAttribute('aria-label', '최근 6개월 월별 출석 일수: ' + months.map((m, i) => m.label + ' ' + counts[i] + '일').join(', '));
    $('#chartPeak').textContent = '최다 ' + maxCount + '일';

    const counts2 = countByDate();
    const st = computeStreaks(counts2);
    const totalMin = state.records.reduce((s, r) => s + (r.minutes || 0), 0);
    const totalRounds = state.records.reduce((s, r) => s + (r.rounds || 0), 0);
    const withMood = state.records.filter((r) => r.intensity);
    const avgMood = withMood.length ? (withMood.reduce((s, r) => s + r.intensity, 0) / withMood.length) : 0;
    const mini = [
      ['총 수련 시간', fmtDuration(totalMin)],
      ['총 스파링 라운드', totalRounds + 'R'],
      ['평균 컨디션·강도', avgMood ? avgMood.toFixed(1) + ' / 5' : '—'],
      ['최장 연속 출석', st.longest + '일']
    ];
    $('#miniStats').innerHTML = mini.map((x) => '<div class="mini-stat"><span>' + x[0] + '</span><strong>' + x[1] + '</strong></div>').join('');
  }

  function renderDataMeta() {
    const agg = aggregateTech();
    $('#dataMeta').textContent = '기록 ' + state.records.length + '개 · 기술 ' + agg.length + '종 · 마지막 저장 ' + fmtDateTime(state.updatedAt);
  }

  /* ---------------- Backup / Restore / Sample / Wipe ---------------- */
  function backupData() {
    const payload = { app: 'bjj-log', version: 1, exportedAt: new Date().toISOString(), state: state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bjj-log-backup-' + todayStr() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
    showToast('백업 파일(JSON)을 저장했어요 💾');
  }

  function handleRestoreFile(file) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { showToast('파일이 너무 커요 (최대 3MB)'); return; }
    const reader = new FileReader();
    reader.onload = function () {
      let parsed;
      try { parsed = JSON.parse(String(reader.result)); } catch (e) { parsed = null; }
      if (!parsed || typeof parsed !== 'object') {
        showToast('백업 파일을 읽을 수 없어요 — 이 앱에서 저장한 JSON인지 확인해 주세요');
        return;
      }
      const src = parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
      if (!Array.isArray(src.records)) {
        showToast('백업 파일에 기록(records)이 없어요 — 올바른 백업 파일인지 확인해 주세요');
        return;
      }
      const restored = normalizeState(parsed);
      confirmDialog({
        title: '백업 복원',
        message: '백업 파일의 기록 ' + restored.records.length + '개로 현재 기록 ' + state.records.length + '개를 덮어쓸까요?\n현재 기록과 숙련도·벨트 정보가 백업 내용으로 바뀝니다.',
        okLabel: '복원',
        danger: false
      }).then((ok) => {
        if (!ok) return;
        pushUndo('백업 복원');
        state = restored;
        saveState();
        syncFormToState();
        renderAll();
        showToast('백업에서 기록 ' + state.records.length + '개를 복원했어요 📂', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
      });
    };
    reader.onerror = function () { showToast('파일을 읽지 못했어요'); };
    reader.readAsText(file);
  }

  function buildSampleRecords() {
    function mulberry32(a) {
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const rnd = mulberry32(20261223);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);

    const common = [
      'closed-guard', 'mount', 'back-control', 'side-control', 'half-guard', 'guard-pull',
      'armbar', 'triangle-choke', 'kimura', 'rear-naked-choke', 'cross-collar-choke', 'americana',
      'scissor-sweep', 'hip-bump-sweep', 'flower-sweep', 'upa', 'elbow-escape', 'bridge-and-shrimp',
      'knee-cut-pass', 'torreando-pass', 'double-leg', 'single-leg', 'guillotine-choke', 'butterfly-guard',
      'butterfly-sweep', 'guard-pass', 'x-guard', 'de-la-riva', 'omoplata', 'side-control-escape',
      'back-escape', 'arm-drag', 'snap-down', 'knee-on-belly', 'north-south-choke', 'baseball-bat-choke'
    ].filter((id) => !!TECH_MAP[id]);

    const goodMsgs = [
      '클로즈드 가드에서 크로스 칼라 그립이 잘 잡혔다', '하프 가드 언더훅으로 다리를 잘 들어올렸다',
      '토레안도 패스 각이 좋았다', '트라이앵글 세팅 발걸기 타이밍이 맞았다', '스탠딩에서 싱글레그 진입이 빨랐다',
      '업아로 마운트를 잘 빠져나왔다', '백 컨트롤에서 시트벨트를 끝까지 유지했다', '스윕 후 마운트까지 연결 성공',
      '스파링에서 호흡이 끝까지 안정적이었다', '키무라 그립 전환이 빨랐다', '가드 회복이 전보다 빨라졌다'
    ];
    const stuckMsgs = [
      '하프 가드에서 언더훅을 자주 놓쳤다', '패스할 때 무게가 앞으로 쏠렸다', '백에서 후크를 계속 빼앗겼다',
      '트라이앵글 각을 못 만들었다', '노기에서 그립 싸움이 어려웠다', '사이드 컨트롤 당했을 때 엘보 이스케이프가 늦었다',
      '스탠딩 테이크다운 상대 압박에 밀렸다', '스윕 후 자세를 다시 잡는 게 느렸다', '체력이 후반에 떨어졌다'
    ];
    const goalMsgs = [
      '다음 주는 트라이앵글 세팅 3번 연습', '하프 가드 언더훅 먼저 잡는 습관 만들기',
      '노기 라운드를 주 1회 이상 늘리기', '패스 후 사이드 유지 연습', '가드 풀 후 스윕 콤보 2개 외우기',
      '스파링 시작 5분 체력 배분 연습', '업아 10회 반복 드릴', '백 이스케이프 드릴 매일 5분',
      '스탠딩 진입 시 러시안 타이 활용하기'
    ];
    const customTags = ['라펠 그립 디테일', '스탠딩 아웃사이드 페인트', '하프가드 언더훅 세팅'];

    // 1) Decide which days were trained (d = days ago, 0 = today .. 139)
    const D = 140;
    const attended = new Array(D).fill(false);
    const weekdayProb = [0.1, 0.55, 0.6, 0.5, 0.55, 0.4, 0.25]; // Sun..Sat
    for (let d = 4; d < D; d++) {
      const date = addDays(todayMid, -d);
      attended[d] = rnd() < weekdayProb[date.getDay()];
    }
    // Forced: current 3-day streak (today, yesterday, 2 days ago) + a 6-day streak around 10~15 days ago
    attended[0] = true; attended[1] = true; attended[2] = true;
    for (let d = 10; d <= 15; d++) attended[d] = true;
    attended[3] = false; attended[9] = false; attended[16] = false;

    // 2) Every week (Mon-Sun, 20 weeks) should have at least one record
    for (let w = 0; w < HEAT_WEEKS; w++) {
      const mon = addDays(mondayOf(todayMid), -7 * (HEAT_WEEKS - 1 - w));
      let any = false;
      for (let k = 0; k < 7; k++) {
        const date = addDays(mon, k);
        const d = Math.round((todayMid - new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)) / DAY);
        if (d >= 0 && d < D && attended[d]) { any = true; break; }
      }
      if (!any) {
        // pick a non-forced-skip day inside the week (prefer Tue/Thu/Sat, never future)
        const candidates = [];
        for (let k = 0; k < 7; k++) {
          const date = addDays(mon, k);
          const d = Math.round((todayMid - new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)) / DAY);
          if (d >= 4 && d < D && d !== 3 && d !== 9 && d !== 16) candidates.push(d);
        }
        if (candidates.length) attended[candidates[Math.floor(rnd() * candidates.length)]] = true;
      }
    }

    // 3) Double-session days (to show the 2+ grass level)
    const doubleDays = [5, 19, 40, 74].filter((d) => attended[d]);
    const specialType = { 33: 'open', 62: 'seminar', 96: 'comp' };

    const records = [];
    let seq = 0;
    function addRecord(date, type, idx) {
      const dateStr = toDateStr(date);
      const isSpecial = type === 'open' || type === 'seminar' || type === 'comp';
      const minutes = isSpecial
        ? pick([90, 120, 150, 180])
        : (type === 'gi' ? pick([60, 60, 75, 90, 90, 120]) : pick([60, 60, 75, 90]));
      const rounds = isSpecial ? pick([0, 2, 3, 4]) : pick([3, 4, 4, 5, 5, 6, 6, 7]);
      const intensity = pick([2, 3, 3, 4, 4, 4, 5, 5]);
      const nTech = 1 + Math.floor(rnd() * 3);
      const techniques = [];
      const used = {};
      for (let i = 0; i < nTech; i++) {
        const id = pick(common);
        if (used[id]) continue;
        used[id] = true;
        techniques.push({ id: id, name: TECH_MAP[id].ko });
      }
      if (rnd() < 0.08) techniques.push({ id: null, name: pick(customTags) });
      const hasMemo = rnd() < 0.62;
      const ts = date.getTime() + idx * 1000 + (seq++);
      records.push({
        id: 'sample-' + dateStr + '-' + idx,
        date: dateStr, type: type, minutes: minutes, rounds: rounds, intensity: intensity,
        techniques: techniques,
        good: hasMemo && rnd() < 0.75 ? pick(goodMsgs) : '',
        stuck: hasMemo && rnd() < 0.7 ? pick(stuckMsgs) : '',
        goal: hasMemo && rnd() < 0.55 ? pick(goalMsgs) : '',
        quick: false, sample: true,
        createdAt: ts, updatedAt: ts
      });
    }

    for (let d = D - 1; d >= 0; d--) {
      if (!attended[d]) continue;
      const date = addDays(todayMid, -d);
      const dateStr = toDateStr(date);
      if (specialType[d]) {
        addRecord(date, specialType[d], 0);
        continue;
      }
      const firstType = rnd() < 0.3 ? 'nogi' : 'gi';
      addRecord(date, firstType, 0);
      if (doubleDays.indexOf(d) >= 0) addRecord(date, firstType === 'gi' ? 'nogi' : 'gi', 1);
    }
    records.sort((a, b) => a.createdAt - b.createdAt);
    return { records: records, startedAt: toDateStr(addDays(todayMid, -150)), promotedAt: toDateStr(addDays(todayMid, -45)) };
  }

  function loadSampleData() {
    const sample = buildSampleRecords();
    const count = sample.records.length;
    const proceed = state.records.length
      ? confirmDialog({
          title: '샘플 체험 데이터',
          message: '기존 기록 ' + state.records.length + '개는 그대로 두고 샘플 기록 ' + count + '개를 추가합니다.\n계속할까요?',
          okLabel: '추가하기'
        })
      : Promise.resolve(true);
    proceed.then((ok) => {
      if (!ok) return;
      pushUndo('샘플 데이터 추가');
      const existingIds = {};
      state.records.forEach((r) => { existingIds[r.id] = true; });
      sample.records.forEach((r) => {
        if (existingIds[r.id]) return;
        state.records.push(r);
      });
      // Sample mastery (only fills empty slots — keeps user-set mastery)
      const agg = aggregateTech();
      let filled = 0;
      agg.forEach((t, i) => {
        if (!t.isCustom && state.mastery[t.key] === undefined) {
          if (i === 0 || i === 1) state.mastery[t.key] = 2;
          else if (i < 6) { state.mastery[t.key] = 1; filled++; }
        }
      });
      // Sample belt only when the user has not set one yet
      const b = state.belt;
      if ((!b.promotedAt && !b.startedAt) && b.color === 'white' && !b.stripes) {
        state.belt = { color: 'white', stripes: 3, promotedAt: sample.promotedAt, startedAt: sample.startedAt };
        syncBeltInputs();
      }
      saveState();
      renderAll();
      switchTab('today');
      showToast('샘플 체험 데이터 ' + count + '개를 넣었어요 ✨ 잔디밭을 확인해 보세요', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
    });
  }

  function wipeAll() {
    const recN = state.records.length;
    const techN = aggregateTech().length;
    confirmDialog({
      title: '전체 초기화',
      message: '현재 기록 ' + recN + '건 · 기술 ' + techN + '종 숙련도 · 벨트 정보(' + BELTS[state.belt.color].short + '벨트 · 그랄 ' + state.belt.stripes + ')가 모두 삭제돼요.\n실행 직후 8초 안에 “되돌리기”로 복구할 수 있어요. 필요하면 먼저 백업(JSON)을 저장해 주세요.',
      okLabel: '초기화 실행',
      danger: true
    }).then((ok) => {
      if (!ok) return;
      pushUndo('전체 초기화');
      state = defaultState();
      try { localStorage.removeItem(LS_KEY); } catch (e) {}
      saveState();
      resetForm();
      syncBeltInputs();
      renderAll();
      if (sheetDate) renderDaySheet();
      showToast('모든 데이터를 초기화했어요', {
        timeout: UNDO_TOAST_MS,
        actions: [{ label: '↩ 방금 초기화 되돌리기', undo: true, onClick: undoLast }]
      });
    });
  }
  function syncBeltInputs() {
    $('#beltPromotedAt').value = state.belt.promotedAt || '';
    $('#beltStartedAt').value = state.belt.startedAt || '';
  }
  function syncFormToState() {
    if (editingId && !state.records.some((r) => r.id === editingId)) resetForm();
  }

  /* ---------------- renderAll ---------------- */
  function renderAll() {
    renderToday();
    renderTechTab();
    renderStatsTab();
  }

  /* ---------------- Events ---------------- */
  function bindEvents() {
    // Tab bar
    $$('.tabbar .tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    // data-goto buttons
    document.addEventListener('click', (e) => {
      const g = e.target.closest('[data-goto]');
      if (g) { switchTab(g.dataset.goto); }
      const s = e.target.closest('[data-sample-cta]');
      if (s) { loadSampleData(); }
    });

    // Heatmap cell click
    $('#heatGrid').addEventListener('click', (e) => {
      const cell = e.target.closest('button.heat-cell');
      if (!cell) return;
      openDaySheet(cell.dataset.date);
    });

    // Timeline actions
    $('#timelineList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'edit') editRecord(id);
      else if (btn.dataset.act === 'del') deleteRecord(id);
    });

    // Quick add
    $('#quickGiBtn').addEventListener('click', () => quickAdd('gi'));
    $('#quickNogiBtn').addEventListener('click', () => quickAdd('nogi'));
    $('#quickCancels').addEventListener('click', (e) => {
      const b = e.target.closest('[data-quick-cancel]');
      if (b) cancelQuick(b.dataset.quickCancel);
    });
    $('#quickOpenForm').addEventListener('click', () => { resetForm(); switchTab('log'); setTimeout(() => $('#f-date').focus(), 60); });

    // Undo / wipe shortcuts
    $('#undoLastBtn').addEventListener('click', undoLast);
    ['#timelineWipeBtn', '#todayWipeBtn', '#wipeBtn'].forEach((sel) => {
      const b = $(sel);
      if (b) b.addEventListener('click', wipeAll);
    });
    $('#headerClearBtn').addEventListener('click', clearLogForm);

    // Day sheet
    $('#daySheetClose').addEventListener('click', closeDaySheet);
    $$('#daySheet [data-sheet-close]').forEach((el) => el.addEventListener('click', closeDaySheet));
    $('#daySheetBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'edit') editRecord(id);
      else if (btn.dataset.act === 'del') deleteRecord(id);
    });
    $('#daySheetAdd').addEventListener('click', () => {
      const ds = sheetDate;
      closeDaySheet();
      resetForm();
      if (ds) $('#f-date').value = ds;
      switchTab('log');
    });

    // Confirm modal
    $('#confirmOk').addEventListener('click', () => closeConfirm(true));
    $('#confirmCancel').addEventListener('click', () => closeConfirm(false));
    $$('#confirmModal [data-confirm-cancel]').forEach((el) => el.addEventListener('click', () => closeConfirm(false)));

    // Log form: type / mood / rounds
    $('#f-type').addEventListener('click', (e) => {
      const b = e.target.closest('.seg-btn');
      if (b) setType(b.dataset.type);
    });
    $('#f-intensity').addEventListener('click', (e) => {
      const b = e.target.closest('.mood-btn');
      if (b) setMood(Number(b.dataset.mood));
    });
    $('#f-rounds').parentElement.addEventListener('click', (e) => {
      const b = e.target.closest('.step-btn');
      if (b) setRounds(form.rounds + Number(b.dataset.step));
    });
    $('#minuteChips').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-min]');
      if (!b) return;
      $('#f-minutes').value = b.dataset.min;
      $$('#minuteChips button').forEach((x) => x.classList.toggle('is-active', x === b));
    });
    $('#f-minutes').addEventListener('input', () => {
      const v = Number($('#f-minutes').value);
      $$('#minuteChips button').forEach((x) => x.classList.toggle('is-active', Number(x.dataset.min) === v));
    });

    // Tech search combobox
    const techInput = $('#f-techSearch');
    techInput.addEventListener('input', () => { sugCursor = 0; renderSuggest(); });
    techInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        if (sugRows.length) { e.preventDefault(); sugCursor = Math.min(sugRows.length - 1, sugCursor + 1); renderSuggest(); }
      } else if (e.key === 'ArrowUp') {
        if (sugRows.length) { e.preventDefault(); sugCursor = Math.max(0, sugCursor - 1); renderSuggest(); }
      } else if (e.key === 'Enter') {
        // Enter in the tech search field never submits the log form by accident
        e.preventDefault();
        if ($('#techSuggest').hidden) renderSuggest();
        if (sugRows.length) pickSuggest(sugCursor);
      } else if (e.key === 'Escape') {
        hideSuggest();
      }
    });
    $('#techSuggest').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sug]');
      if (b) pickSuggest(Number(b.dataset.sug));
    });
    $('#pickedTechs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-remove-key]');
      if (b) removePicked(b.dataset.removeKey);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.tech-field')) hideSuggest();
    });

    // Form submit / reset
    $('#logForm').addEventListener('submit', (e) => { e.preventDefault(); saveLog(); });
    $('#resetFormBtn').addEventListener('click', clearLogForm);
    $('#cancelEditBtn').addEventListener('click', clearLogForm);

    // My techniques
    $('#techFilter').addEventListener('click', (e) => {
      const b = e.target.closest('.filter-chip');
      if (!b) return;
      techFilter = b.dataset.filter;
      renderTechTab();
    });
    $('#myTechSearch').addEventListener('input', (e) => { techSearchQuery = e.target.value; renderMyTechList(); });
    $('#myTechList').addEventListener('click', (e) => {
      const b = e.target.closest('.mastery button');
      if (!b) return;
      const card = b.closest('.mytech-card');
      const key = card && card.dataset.key;
      if (!key) return;
      const m = Number(b.dataset.m);
      pushUndo('숙련도 변경');
      state.mastery[key] = m;
      saveState();
      renderTechTab();
      showToast('숙련도를 “' + MASTERY[m] + '”로 바꿨어요', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
    });

    // Stats: belt / stripes / dates
    $('#beltPicker').addEventListener('click', (e) => {
      const b = e.target.closest('.belt-opt');
      if (!b) return;
      pushUndo('벨트 변경');
      state.belt.color = b.dataset.belt;
      saveState();
      renderStatsTab();
      updateUndoUI();
    });
    $('#stripePicker').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-stripes]');
      if (!b) return;
      pushUndo('그랄 변경');
      state.belt.stripes = Number(b.dataset.stripes);
      saveState();
      renderStatsTab();
      updateUndoUI();
    });
    $('#beltPromotedAt').addEventListener('change', (e) => {
      pushUndo('승급일 변경');
      state.belt.promotedAt = isValidDateStr(e.target.value) ? e.target.value : '';
      saveState();
      renderStatsTab();
      updateUndoUI();
    });
    $('#beltStartedAt').addEventListener('change', (e) => {
      pushUndo('수련 시작일 변경');
      state.belt.startedAt = isValidDateStr(e.target.value) ? e.target.value : '';
      saveState();
      renderStatsTab();
      updateUndoUI();
    });

    // Goals (v1.3)
    const onGoalChange = (kind, sel) => {
      const v = Math.min(kind === 'week' ? 7 : 31, Math.max(1, parseInt(sel.value, 10) || (kind === 'week' ? 3 : 12)));
      if (!state.goals) state.goals = { week: 3, month: 12 };
      if (state.goals[kind] === v) return;
      pushUndo(kind === 'week' ? '주간 목표 변경' : '월간 목표 변경');
      state.goals[kind] = v;
      saveState();
      renderToday();
      updateUndoUI();
      showToast((kind === 'week' ? '주간' : '월간') + ' 출석 목표를 ' + v + '일로 설정했어요', { timeout: UNDO_TOAST_MS, actions: [undoAction()] });
    };
    if ($('#goalWeekSel')) $('#goalWeekSel').addEventListener('change', (e) => onGoalChange('week', e.target));
    if ($('#goalMonthSel')) $('#goalMonthSel').addEventListener('change', (e) => onGoalChange('month', e.target));

    // Data tools
    $('#backupBtn').addEventListener('click', backupData);
    $('#restoreBtn').addEventListener('click', () => { const inp = $('#restoreInput'); inp.value = ''; inp.click(); });
    $('#restoreInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleRestoreFile(f);
    });
    $('#sampleBtn').addEventListener('click', loadSampleData);

    // Global keys
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#confirmModal').hidden) { closeConfirm(false); return; }
      if (!$('#daySheet').hidden) { closeDaySheet(); return; }
    });
  }

  /* ---------------- Init ---------------- */
  function init() {
    initGoalSelects();
    bindEvents();
    resetForm();
    syncBeltInputs();
    renderAll();
    const hash = (location.hash || '').replace('#', '');
    switchTab(TABS.indexOf(hash) >= 0 ? hash : 'today', { scroll: false });

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
