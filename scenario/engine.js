/* ============================================================
   멸망의 각본: 마지막 독자 — 게임 엔진
   ============================================================ */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const el = (tag, cls, html) => { const d = document.createElement(tag); if (cls) d.className = cls; if (html !== undefined) d.innerHTML = html; return d; };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // 받침 유무에 따라 조사를 고른다. kind: "이" → 이/가, "을" → 을/를
  function josa(word, kind) {
    const w = String(word || "").trim();
    const last = w ? w.charCodeAt(w.length - 1) : 0;
    const hasBatchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 > 0;
    if (kind === "을") return w + (hasBatchim ? "을" : "를");
    return w + (hasBatchim ? "이" : "가");
  }

  const LS_SAVE = "lr_save_v2";
  const LS_ARCH = "lr_archive_v2";
  const LS_PREFS = "lr_prefs_v1";
  const TOTAL_ENDINGS = STORY.endingOrder.length;

  let st = null;            // 현재 게임 상태
  let archive = { endings: {}, runs: 0, actsSeen: {} };
  let prefs = { bgm: true, gmPass: false };
  let hasSave = false;
  let lastAct = 0;          // 막 배너용
  let shopTab = "stat";
  let combat = null;
  let archiveFrom = "screen-title";
  let introIdx = 0;
  let introOpen = false;
  let activeTab = "story";  // v2.0 하단 탭: story | party | record
  let recordTab = "inv";    // v2.0 기록 탭: inv | ending | flag | route
  let partyReaction = null; // v2.0 파티 대화/선물 최근 반응
  let previewFrom = "screen-title";
  const NUMERALS = ["①", "②", "③", "④", "⑤", "⑥", "⑦"];
  // v3.0 — 인연 인물 3인 + 무한 AI 성좌 엔진
  const AI = window.ConstellationAI;
  const CORE_IDS = ["seoha", "dojin", "miso", "hyunwoo"];
  const ALLY_IDS = ["jaemin", "ian", "hayun"];
  const ALL_COMP_IDS = CORE_IDS.concat(ALLY_IDS);
  let bondState = null;        // v3.0 인연 스토리 진행 상태
  let channelFilter = "all";   // v3.0 도감 필터: all | fav
  // v4.0 — 랭킹 · 뽑기 · 일괄 레벨업 · 돌발 이벤트
  let rankFilter = "all";      // all | stars | coin
  let gachaTab = "relic";      // relic | skillbook | bond
  let gachaLast = null;        // 마지막 뽑기 결과 (모달 내 유지)
  let bulkMult = 1;            // +1 / +10 / +100 / +1000 공통 배율
  const BULK_MULTS = [1, 10, 100, 1000];
  let eventTicker = null;

  /* ───────────── 저장소 ───────────── */
  function loadArchive() {
    try { const a = JSON.parse(localStorage.getItem(LS_ARCH) || "null"); if (a && typeof a === "object") return Object.assign({ endings: {}, runs: 0, actsSeen: {} }, a); } catch (e) {}
    return { endings: {}, runs: 0, actsSeen: {} };
  }
  function saveArchive() { try { localStorage.setItem(LS_ARCH, JSON.stringify(archive)); } catch (e) {} }
  function loadPrefs() { try { const p = JSON.parse(localStorage.getItem(LS_PREFS) || "null"); if (p && typeof p === "object") return Object.assign({ bgm: true, gmPass: false, gmFreeGacha: false }, p); } catch (e) {} return { bgm: true, gmPass: false, gmFreeGacha: false }; }
  function savePrefs() { try { localStorage.setItem(LS_PREFS, JSON.stringify(prefs)); } catch (e) {} }
  function saveGame() { if (!st) return; try { localStorage.setItem(LS_SAVE, JSON.stringify({ v: 2, at: Date.now(), st })); hasSave = true; } catch (e) {} }
  // v3.0 — 구버전(v2.0.x) 세이브에 새 필드(신규 인연 신뢰·AI 채팅·돌발 미션·인연 진행)를 안전하게 보충
  function normalizeState(s) {
    if (!s) return s;
    if (!s.trust || typeof s.trust !== "object") s.trust = {};
    CORE_IDS.forEach((id) => { if (typeof s.trust[id] !== "number") s.trust[id] = 5; });
    ALLY_IDS.forEach((id) => { if (typeof s.trust[id] !== "number") s.trust[id] = 5; });
    if (!s.talk || typeof s.talk !== "object") s.talk = {};
    ALL_COMP_IDS.forEach((id) => { if (typeof s.talk[id] !== "number") s.talk[id] = 0; });
    if (!s.flags || typeof s.flags !== "object") s.flags = {};
    if (!Array.isArray(s.aiChat)) s.aiChat = [];
    if (s.aiQuest === undefined) s.aiQuest = null;
    if (s.aiOffer === undefined) s.aiOffer = null;
    if (!Array.isArray(s.aiActive)) s.aiActive = [];
    if (typeof s.aiSummons !== "number") s.aiSummons = 0;
    /* v4.0 — 스킬 레벨 · 유물 · 뽑기 천장 · 닉네임 · 이벤트 필드 보충 */
    if (!s.skillLv || typeof s.skillLv !== "object") s.skillLv = {};
    (s.skills || []).forEach((sid) => { if (typeof s.skillLv[sid] !== "number" || s.skillLv[sid] < 1) s.skillLv[sid] = 1; });
    if (!s.relics || typeof s.relics !== "object") s.relics = {};
    if (!s.gachaPity || typeof s.gachaPity !== "object") s.gachaPity = {};
    ["relic", "skillbook", "bond"].forEach((p) => {
      const gp = s.gachaPity[p] || (s.gachaPity[p] = {});
      if (typeof gp.legend !== "number") gp.legend = 0;
      if (typeof gp.myth !== "number") gp.myth = 0;
    });
    if (!s.gachaStats || typeof s.gachaStats !== "object") s.gachaStats = { pulls: 0, best: "", bestName: "", bestPool: "" };
    if (typeof s.gachaStats.pulls !== "number") s.gachaStats.pulls = 0;
    if (typeof s.gachaStats.best !== "string") s.gachaStats.best = "";
    if (typeof s.gachaStats.bestName !== "string") s.gachaStats.bestName = "";
    if (typeof s.gachaStats.bestPool !== "string") s.gachaStats.bestPool = "";
    if (typeof s.nickname !== "string" || !s.nickname.trim()) s.nickname = STORY.defaultNickname;
    if (s.event === undefined) s.event = null;
    if (s.eventBuff === undefined) s.eventBuff = null;
    if (typeof s.nextEventAt !== "number") s.nextEventAt = 0;
    if (s.lastCombat === undefined) s.lastCombat = null;
    if (s.lastEventId === undefined) s.lastEventId = null;
    if (typeof s.starBonds !== "number") s.starBonds = 0;
    if (typeof s.eventCount !== "number") s.eventCount = 0;
    return s;
  }
  function readSave() {
    try { const o = JSON.parse(localStorage.getItem(LS_SAVE) || "null"); if (o && o.v === 2 && o.st && STORY.scenes[o.st.scene]) return normalizeState(o.st); } catch (e) {}
    return null;
  }
  function clearSave() { try { localStorage.removeItem(LS_SAVE); } catch (e) {} hasSave = false; }

  /* ───────────── 오디오 ───────────── */
  const audio = {
    main: null, battle: null, current: "main",
    init() {
      audio.main = new Audio("assets/bgm-main.mp3");
      audio.battle = new Audio("assets/bgm-battle.mp3");
      audio.main.loop = true; audio.battle.loop = true;
      audio.main.volume = 0.32; audio.battle.volume = 0.34;
      audio.main.preload = "auto"; audio.battle.preload = "auto";
    },
    play(which) {
      if (!audio.main) return;
      audio.current = which;
      if (!prefs.bgm) return;
      const a = which === "battle" ? audio.battle : audio.main;
      const b = which === "battle" ? audio.main : audio.battle;
      try { b.pause(); } catch (e) {}
      try { a.currentTime = a.currentTime > 1 ? a.currentTime : 0; a.play().catch(() => {}); } catch (e) {}
      updateBgmButtons();
    },
    pauseAll() { try { audio.main && audio.main.pause(); audio.battle && audio.battle.pause(); } catch (e) {} },
    toggle() {
      prefs.bgm = !prefs.bgm; savePrefs();
      if (prefs.bgm) audio.play(audio.current); else audio.pauseAll();
      updateBgmButtons();
      toast(prefs.bgm ? "🎵 BGM 켜짐" : "🔇 BGM 꺼짐");
    }
  };
  let sfxReady = false, actx = null;
  function sfx(kind) {
    try {
      if (!prefs.bgm) return;
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const t = actx.currentTime;
      const o = actx.createOscillator(), g = actx.createGain();
      o.connect(g); g.connect(actx.destination);
      const map = {
        click: [660, 0.06, "sine", 0.04],
        coin: [1320, 0.12, "triangle", 0.05],
        hit: [180, 0.1, "square", 0.06],
        crit: [320, 0.16, "sawtooth", 0.06],
        heal: [880, 0.2, "sine", 0.05],
        star: [990, 0.22, "sine", 0.05],
        win: [1046, 0.35, "triangle", 0.06]
      };
      const [f, d, type, v] = map[kind] || map.click;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (kind === "coin" || kind === "win" || kind === "heal") o.frequency.exponentialRampToValueAtTime(f * 1.5, t + d);
      if (kind === "hit" || kind === "crit") o.frequency.exponentialRampToValueAtTime(f * 0.4, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.start(t); o.stop(t + d + 0.02);
      sfxReady = true;
    } catch (e) {}
  }

  /* ───────────── 토스트 / 배너 ───────────── */
  function toast(msg, ms = 2300) {
    const w = $("#toast-wrap"); if (!w) return;
    const d = el("div", "toast", esc(msg));
    w.appendChild(d);
    setTimeout(() => d.classList.add("out"), ms);
    setTimeout(() => d.remove(), ms + 400);
  }
  function showActBanner(actN) {
    const a = STORY.acts[actN - 1]; if (!a) return;
    const b = $("#act-banner");
    b.innerHTML = `<div class="ab-sub">${esc(a.sub)}</div><div class="ab-name">${esc(a.name)}</div><div class="ab-line"></div>`;
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
    setTimeout(() => b.classList.remove("show"), 2400);
  }

  /* ───────────── 화면 전환 ───────────── */
  function showScreen(id) {
    $$(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
    document.body.classList.remove("in-combat");
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function openModal(id) { const m = $("#" + id); if (m) m.classList.remove("hidden"); }
  function isOpen(id) { const m = $("#" + id); return !!(m && !m.classList.contains("hidden")); }
  function closeModal(id) {
    const m = $("#" + id); if (m) m.classList.add("hidden");
    if (id === "modal-gacha" || id === "modal-shop") syncNav();
  }
  // 상점에서 스탯을 바꾼 뒤, 현재 장면의 잠금/해금 표시를 즉시 갱신한다.
  function refreshChoicesAfterChange() {
    if (!st || combat) return;
    if (!$("#screen-game").classList.contains("active")) return;
    if (!$("#btn-continue-result").classList.contains("hidden")) return; // 결과 패널이 열려 있을 때는 선택지를 숨김
    if ($("#choice-list").classList.contains("hidden")) return;
    const sc = STORY.scenes[st.scene];
    if (sc && !sc.endingId) renderChoices(sc);
  }
  function closeAllModals() { $$(".overlay").forEach((m) => { if (m.id !== "combat-layer" && !m.classList.contains("persist")) m.classList.add("hidden"); }); }

  /* ───────────── 상태 / 요구조건 / 효과 ───────────── */
  function newState() { // v3: 7인 신뢰 · AI 성좌 채팅·돌발 미션
    const s = STORY.meta.startStats;
    return {
      scene: STORY.meta.startScene, act: 1,
      hp: s.hp, hpMax: s.hpMax, san: s.san, sanMax: s.sanMax,
      coin: 0, str: s.str, agi: s.agi, know: s.know, insight: s.insight,
      trust: { seoha: 5, dojin: 5, miso: 5, hyunwoo: 5, jaemin: 5, ian: 5, hayun: 5 },
      talk: { seoha: 0, dojin: 0, miso: 0, hyunwoo: 0, jaemin: 0, ian: 0, hayun: 0 },
      interest: { night: 10, judge: 10, scale: 10, mask: 10 },
      items: {}, skills: ["s_edit"], flags: {}, sponsor: null,
      channelLog: [],
      shopStat: { str: 0, agi: 0, know: 0, insight: 0 }, shopHp: 0, shopSan: 0,
      visited: {}, kills: 0,
      aiChat: [], aiQuest: null, aiOffer: null, aiActive: [], aiSummons: 0, aiLastSummon: null, lastChoice: "",
      /* v4.0 */
      skillLv: { s_edit: 1 }, relics: {},
      gachaPity: { relic: { legend: 0, myth: 0 }, skillbook: { legend: 0, myth: 0 }, bond: { legend: 0, myth: 0 } },
      gachaStats: { pulls: 0, best: "", bestName: "", bestPool: "" },
      nickname: STORY.defaultNickname || "한결",
      event: null, eventBuff: null, nextEventAt: 0, lastEventId: null, eventCount: 0,
      lastCombat: null, starBonds: 0
    };
  }
  // v3.0 — trustSum/trustAll은 진 엔딩·시험 조건의 균형 유지를 위해 핵심 동료 4인 기준
  function trustSum(s = st) { return CORE_IDS.reduce((a, id) => a + ((s.trust && s.trust[id]) || 0), 0); }
  function allyTrustSum(s = st) { return ALLY_IDS.reduce((a, id) => a + ((s.trust && s.trust[id]) || 0), 0); }

  /* ───────────── v4.0 헬퍼: 무성좌 · 스킬 레벨 · 유물 · 랭킹 ───────────── */
  function sponsorInfo(id) {
    if (!id) return null;
    if (id === "NONE_REJECTED") return STORY.rejectedSponsor;
    return STORY.constellations[id] || null;
  }
  function isRejected() { return !!(st && st.sponsor === "NONE_REJECTED"); }
  function skillLvOf(sid) {
    if (!st || !st.skills || !st.skills.includes(sid)) return 0;
    return Math.max(1, (st.skillLv && st.skillLv[sid]) || 1);
  }
  function skillMaxLv() { return (STORY.skillLevel && STORY.skillLevel.max) || 1000; }
  function skillMultOf(sk, lv) { return (sk && sk.mult ? sk.mult : 1) * (1 + ((STORY.skillLevel && STORY.skillLevel.dmgPerLv) || 0.08) * (Math.max(1, lv) - 1)); }
  function skillHealPctOf(lv) { return Math.min(1, ((STORY.skillLevel && STORY.skillLevel.healBase) || 0.3) + ((STORY.skillLevel && STORY.skillLevel.healPerLv) || 0.02) * (Math.max(1, lv) - 1)); }
  function skillGuardBonusOf(lv) { return Math.min(1.5, 0.25 + ((STORY.skillLevel && STORY.skillLevel.guardPerLv) || 0.01) * (Math.max(1, lv) - 1)); }
  function skillDodgeMultOf(lv) { return 1.2 + ((STORY.skillLevel && STORY.skillLevel.dodgePerLv) || 0.08) * (Math.max(1, lv) - 1); }
  function skillLvCost(sk, curLv) { return STORY.skillLevel.cost(sk, curLv); }
  function skillBulkCost(sk, curLv, n) {
    let c = 0; const max = skillMaxLv();
    for (let i = 0; i < n && curLv + i < max; i++) c += skillLvCost(sk, curLv + i);
    return c;
  }
  function skillBulkAffordable(sk, curLv, n, coin) {
    let c = 0, m = 0; const max = skillMaxLv();
    for (let i = 0; i < n && curLv + i < max; i++) {
      const step = skillLvCost(sk, curLv + i);
      if (c + step > coin) break;
      c += step; m++;
    }
    return { n: m, cost: c };
  }
  function statBulkCost(k, n) {
    let c = 0; const base = (st.shopStat && st.shopStat[k]) || 0;
    for (let i = 0; i < n; i++) c += priceOf(STORY.shop.statCost(base + i));
    return c;
  }
  function statBulkAffordable(k, n) {
    const base = (st.shopStat && st.shopStat[k]) || 0;
    let c = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const step = priceOf(STORY.shop.statCost(base + i));
      if (c + step > st.coin) break;
      c += step; m++;
    }
    return { n: m, cost: c };
  }
  function barBulkCost(kind, n) {
    let c = 0;
    const base = kind === "hp" ? (st.shopHp || 0) : (st.shopSan || 0);
    for (let i = 0; i < n; i++) c += priceOf(kind === "hp" ? STORY.shop.hpCost(base + i) : STORY.shop.sanCost(base + i));
    return c;
  }
  function barBulkAffordable(kind, n) {
    const base = kind === "hp" ? (st.shopHp || 0) : (st.shopSan || 0);
    let c = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const step = priceOf(kind === "hp" ? STORY.shop.hpCost(base + i) : STORY.shop.sanCost(base + i));
      if (c + step > st.coin) break;
      c += step; m++;
    }
    return { n: m, cost: c };
  }
  function gachaGradeOrder() { return STORY.gachaGradeOrder || ["common", "rare", "hero", "legend", "myth", "genesis"]; }
  function gachaGradeById(id) { return (STORY.gachaGrades || []).find((g) => g.id === id) || (STORY.gachaGrades || [])[0]; }
  function gachaGradeIdx(id) { const i = gachaGradeOrder().indexOf(id); return i < 0 ? 0 : i; }
  function relicDef(id) { return (STORY.gachaRelics || []).find((r) => r.id === id) || null; }
  function relicPtsOf(r) { const g = gachaGradeById(r.grade); return g ? (g.relicPts || 0) : 0; }
  function ownedEquippedCount() { return Object.keys(st.relics || {}).filter((id) => st.relics[id] && st.relics[id].eq).length; }
  function applyRelicFx(r, sign) {
    if (!r || !r.fx) return;
    const f = r.fx;
    ["str", "agi", "know", "insight"].forEach((k) => { if (f[k]) st[k] = Math.max(1, st[k] + sign * f[k]); });
    if (f.hpMax) { st.hpMax = Math.max(20, st.hpMax + sign * f.hpMax); st.hp = clamp(st.hp, 0, st.hpMax); }
    if (f.sanMax) { st.sanMax = Math.max(20, st.sanMax + sign * f.sanMax); st.san = clamp(st.san, 0, st.sanMax); }
  }
  function userPowerRow() {
    const statSum = st.str + st.agi + st.know + st.insight;
    let skillSum = 0;
    (st.skills || []).forEach((sid) => { skillSum += skillLvOf(sid); });
    const coin = st.coin || 0;
    const codexN = AI ? (AI.codexStats().total || 0) : 0;
    const stars = 4 + codexN;
    const endings = STORY.endingOrder.filter((id) => archive.endings && archive.endings[id]).length;
    let relicPts = 0;
    Object.keys(st.relics || {}).forEach((id) => { const r = relicDef(id); if (r && st.relics[id] && st.relics[id].n > 0) relicPts += relicPtsOf(r); });
    const power = statSum * 10 + skillSum * 25 + Math.floor(coin / 10) + stars * 120 + endings * 400 + relicPts;
    return { isUser: true, id: "me", nick: (st.nickname || STORY.defaultNickname || "한결"), glyph: "✒️", color: "#ffd479", title: "마지막 독자 (나)", statSum, skillSum, coin, stars, endings, relicPts, power };
  }
  function computeRank() {
    const minute = Math.floor(Date.now() / 60000);
    const rows = [userPowerRow()];
    (STORY.ranking || []).forEach((r, i) => {
      const jitter = Math.round(Math.sin((minute + i * 17) / 4) * 30);
      const power = r.statSum * 10 + r.skillSum * 25 + Math.floor(r.coin / 10) + r.stars * 120 + r.endings * 400 + r.relicPts + jitter;
      rows.push({ id: r.id, nick: r.nick, glyph: r.glyph, color: r.color, title: r.title, statSum: r.statSum, skillSum: r.skillSum, coin: r.coin, stars: r.stars, endings: r.endings, relicPts: r.relicPts, power });
    });
    const key = rankFilter === "stars" ? "stars" : rankFilter === "coin" ? "coin" : "power";
    rows.sort((a, b) => (b[key] - a[key]) || String(a.nick).localeCompare(String(b.nick)));
    rows.forEach((r, i) => { r.rank = i + 1; });
    return { rows, key };
  }
  function eventDef(id) { return (STORY.events || []).find((e) => e.id === id) || null; }
  function checkReq(req, s = st, ignoreGm) {
    if (!req) return true;
    if (prefs.gmPass && !ignoreGm) return true; // v2.0 GM 프리패스
    for (const k of Object.keys(req)) {
      const v = req[k];
      switch (k) {
        case "str": case "agi": case "know": case "insight": case "hp": case "san": case "coin":
          if (s[k] < v) return false; break;
        case "trust": for (const c of Object.keys(v)) if ((s.trust[c] || 0) < v[c]) return false; break;
        case "trustSum": if (trustSum(s) < v) return false; break;
        case "trustAll": for (const c of CORE_IDS) { if ((s.trust[c] || 0) < v) return false; } break;
        case "interest": for (const c of Object.keys(v)) if ((s.interest[c] || 0) < v[c]) return false; break;
        case "flag": if (!s.flags[v]) return false; break;
        case "allFlags": if (!v.every((f) => s.flags[f])) return false; break;
        case "anyFlag": if (!v.some((f) => s.flags[f])) return false; break;
        case "notFlag": if (s.flags[v]) return false; break;
        case "item": if (!((s.items[v] || 0) > 0)) return false; break;
        case "skill": if (!s.skills.includes(v)) return false; break;
        case "sponsor": if (s.sponsor !== v) return false; break;
        case "anyReq": if (!v.some((r) => checkReq(r, s))) return false; break;
        case "allReq": if (!v.every((r) => checkReq(r, s))) return false; break;
        default: break;
      }
    }
    return true;
  }
  function addCoin(n) {
    if (n > 0) {
      if (st.sponsor === "scale") n = Math.round(n * 1.2);
      if (st.eventBuff && st.eventBuff.kind === "fever" && Date.now() < st.eventBuff.until) n = Math.round(n * 2);
    }
    st.coin = Math.max(0, st.coin + n);
    return n;
  }
  function applyFx(fx) {
    if (!fx) return;
    if (fx.hp) st.hp = clamp(st.hp + fx.hp, 0, st.hpMax);
    if (fx.hpMax) { st.hpMax += fx.hpMax; st.hp = clamp(st.hp + fx.hpMax, 0, st.hpMax); }
    if (fx.san) {
      let d = fx.san;
      if (d < 0 && isRejected()) d = -Math.floor(Math.abs(d) * 0.8); // v4.0 무성좌 — 멘탈 저항 +20%
      st.san = clamp(st.san + d, 0, st.sanMax);
    }
    if (fx.sanMax) { st.sanMax += fx.sanMax; st.san = clamp(st.san + fx.sanMax, 0, st.sanMax); }
    if (fx.coin) addCoin(fx.coin);
    ["str", "agi", "know", "insight"].forEach((k) => { if (fx[k]) st[k] += fx[k]; });
    if (fx.trust) for (const c of Object.keys(fx.trust)) { const before = st.trust[c] || 0; st.trust[c] = clamp(before + fx.trust[c], 0, 100); const d = st.trust[c] - before; if (d > 0) noteTrustForQuest(c, d); }
    if (fx.interest) for (const c of Object.keys(fx.interest)) st.interest[c] = clamp((st.interest[c] || 0) + fx.interest[c], 0, 100);
    if (fx.items) for (const n of Object.keys(fx.items)) st.items[n] = (st.items[n] || 0) + fx.items[n];
    if (fx.removeItems) for (const n of Object.keys(fx.removeItems)) st.items[n] = Math.max(0, (st.items[n] || 0) - fx.removeItems[n]);
    if (fx.skills) fx.skills.forEach((s) => { if (!st.skills.includes(s)) { st.skills.push(s); if (!st.skillLv) st.skillLv = {}; if (!st.skillLv[s]) st.skillLv[s] = 1; } });
    if (fx.flags) fx.flags.forEach((f) => { st.flags[f] = true; });
  }
  function grantStars(list) {
    if (!list || !list.length) return [];
    const out = [];
    list.forEach((s) => {
      const c = STORY.constellations[s.id];
      if (!c) return;
      let got = 0;
      if (s.coin) got = addCoin(s.coin);
      if (s.int) st.interest[s.id] = clamp((st.interest[s.id] || 0) + s.int, 0, 100);
      const msg = { id: s.id, text: s.text, coin: got, name: c.name, glyph: c.glyph, color: c.color };
      st.channelLog.unshift(msg);
      out.push(msg);
    });
    st.channelLog = st.channelLog.slice(0, 40);
    return out;
  }

  /* ───────────── HUD (v5.0 — 2줄 슬림 바) ───────────── */
  function updateHud() {
    if (!st) return;
    const act = STORY.acts[st.act - 1] || STORY.acts[0];
    const sub = $("#hud-act-sub"); if (sub) sub.textContent = act.sub;
    const hpLow = st.hp / st.hpMax <= 0.3, sanLow = st.san / st.sanMax <= 0.3;
    const hpFill = $("#hud-hp-fill"); if (hpFill) { hpFill.style.width = Math.round((st.hp / st.hpMax) * 100) + "%"; hpFill.classList.toggle("low", hpLow); }
    const sanFill = $("#hud-san-fill"); if (sanFill) { sanFill.style.width = Math.round((st.san / st.sanMax) * 100) + "%"; sanFill.classList.toggle("low", sanLow); }
    const hpNum = $("#hud-hp-num"); if (hpNum) { hpNum.textContent = `❤️ ${st.hp}`; hpNum.title = `체력 ${st.hp}/${st.hpMax}`; hpNum.classList.toggle("low", hpLow); }
    const sanNum = $("#hud-san-num"); if (sanNum) { sanNum.textContent = `🧠 ${st.san}`; sanNum.title = `멘탈 ${st.san}/${st.sanMax}`; sanNum.classList.toggle("low", sanLow); }
    const coin = $("#hud-coin"); if (coin) { coin.textContent = "🪙 " + st.coin; coin.title = "코인 " + st.coin; }
    // MAIN QUEST · GM 프리패스 배지 (더보기 패널 안에만 존재)
    const q = STORY.quests && STORY.quests[st.act];
    if (q) { const qg = $("#quest-goal"); if (qg) qg.textContent = q.goal; }
    const gb = $("#gm-badge"); if (gb) gb.classList.toggle("hidden", !prefs.gmPass);
    document.body.classList.toggle("gm-pass-on", !!prefs.gmPass);
  }

  /* ───────────── 장면 렌더링 ───────────── */
  function renderScene(id) {
    const sc = STORY.scenes[id];
    if (!sc) { console.error("[last-reader] missing scene:", id); toast("장면을 불러오지 못했습니다: " + id); return; }
    if (sc.endingId) { showEnding(sc.endingId, sc); return; }
    st.scene = id; st.act = sc.act;
    st.visited[id] = true;
    if (!archive.actsSeen[sc.act]) { archive.actsSeen[sc.act] = true; saveArchive(); }
    showScreen("screen-game");
    if (activeTab !== "story") switchTab("story");
    $("#combat-layer").classList.add("hidden");
    updateHud();
    setSceneContent(sc);
    renderChoices(sc);
    maybeExpireQuest();
    saveGame();
    maybeTriggerEvent(0.1);
    if (sc.act !== lastAct) { lastAct = sc.act; showActBanner(sc.act); }
    audio.play("main");
  }

  /* ───────────── v2.0 대사 자동 파싱 → 캐릭터 버블 ───────────── */
  function speakerKeyOf(q) {
    const key = STORY.dialogueSpeakers && STORY.dialogueSpeakers[q];
    return key && STORY.speakers && STORY.speakers[key] ? key : null;
  }
  function buildDialogue(paragraphs) {
    const frag = document.createDocumentFragment();
    const re = /“([^”]+)”/g;
    (paragraphs || []).forEach((p) => {
      const wrap = el("div", "dlg-para");
      let last = 0, m, has = false;
      while ((m = re.exec(p))) {
        has = true;
        const before = p.slice(last, m.index);
        if (before.trim()) wrap.appendChild(el("p", "narr", esc(before.trim())));
        const inner = m[1].trim();
        const key = speakerKeyOf(inner);
        if (key) {
          const sp = STORY.speakers[key];
          const line = el("div", "dlg-line" + (key === "han" ? " is-hero" : ""));
          line.style.setProperty("--c", sp.color);
          const ava = sp.img
            ? `<div class="dlg-ava"><img src="${sp.img}" alt="${esc(sp.name)}" decoding="sync" /></div>`
            : `<div class="dlg-ava dlg-ava-glyph"><span>${sp.glyph || "✦"}</span></div>`;
          line.innerHTML = `${ava}<div class="dlg-bubble"><div class="dlg-who"><b class="dlg-name">${esc(sp.name)}</b><span class="dlg-role">${esc(sp.role || "")}</span></div><div class="dlg-text">${esc(inner)}</div></div>`;
          wrap.appendChild(line);
        } else {
          wrap.appendChild(el("div", "dlg-narr-quote", esc("“" + inner + "”")));
        }
        last = re.lastIndex;
      }
      const tail = p.slice(last);
      if (!has) { const d = el("p"); d.textContent = p; wrap.appendChild(d); }
      else if (tail.trim()) wrap.appendChild(el("p", "narr", esc(tail.trim())));
      wrap.classList.toggle("plain", !has);
      frag.appendChild(wrap);
    });
    return frag;
  }

  let sceneTimer = null;
  function setSceneContent(sc) {
    $("#scene-img").src = sc.bg || "assets/cover.jpg";
    $("#scene-img").alt = sc.title || "";
    $("#scene-sub").textContent = sc.sub || "";
    $("#scene-title").textContent = sc.title || "";
    const sys = $("#scene-system"); sys.innerHTML = "";
    (sc.system || []).forEach((t, i) => {
      const d = el("div", "sys-card"); d.style.animationDelay = (i * 0.16) + "s"; d.textContent = t; sys.appendChild(d);
    });
    const tx = $("#scene-text"); tx.innerHTML = "";
    tx.appendChild(buildDialogue(sc.text || []));
    const lf = $("#live-feed"); if (lf) lf.innerHTML = "";
    $("#result-panel").classList.add("hidden");
    $("#result-panel").innerHTML = "";
    $("#star-panel").innerHTML = "";
    $("#choice-list").classList.remove("hidden");
    $("#btn-continue-result").classList.add("hidden");
    const ss = $("#story-scroll");
    ss.scrollTop = 0;
    // hero fade
    const hero = $("#scene-hero");
    hero.classList.remove("fadein"); void hero.offsetWidth; hero.classList.add("fadein");
    tx.classList.remove("fadein"); void tx.offsetWidth; tx.classList.add("fadein");
  }

  function renderChoices(sc) {
    const list = $("#choice-list"); list.innerHTML = "";
    list.classList.remove("hidden");
    $("#btn-continue-result").classList.add("hidden");
    if (sc.sponsorChoices) {
      const b = el("button", "choice-btn sponsor-open");
      b.innerHTML = `<span class="choice-ico">📜</span><span class="choice-main"><span class="choice-t">성좌 계약서를 펼친다</span><span class="choice-sub">계약 또는 거부(무성좌) · 되돌릴 수 없음</span></span>`;
      b.onclick = () => { sfx("click"); openSponsor(sc); };
      list.appendChild(b);
      return;
    }
    (sc.choices || []).forEach((ch, idx) => {
      const baseOk = prefs.gmPass ? checkReq(ch.req, st, true) : checkReq(ch.req);
      const gmUnlock = !baseOk && prefs.gmPass;
      const ok = baseOk || prefs.gmPass;
      const btn = el("button", "choice-btn" + (ok ? "" : " locked") + (gmUnlock ? " gm-unlocked" : ""));
      let tag = "";
      if (ch.ending) tag = `<span class="choice-tag ending">ENDING</span>`;
      else if (ch.combat) tag = `<span class="choice-tag battle">BATTLE</span>`;
      else if (ch.shop && !ch.next) tag = `<span class="choice-tag shop">성장</span>`;
      if (gmUnlock) tag += `<span class="choice-tag gm">👑 GM</span>`;
      btn.innerHTML = `<span class="choice-ico">${NUMERALS[idx] || "▸"}</span><span class="choice-main"><span class="choice-t">${esc(ch.t)}</span>${tag}${ok ? "" : `<span class="choice-lock">${esc(shortLockText(ch))}</span>`}</span>`;
      if (ok) btn.onclick = () => { sfx("click"); onChoice(ch); };
      else btn.disabled = true;
      list.appendChild(btn);
    });
  }

  /* v5.0 — 잠긴 선택지는 딱 한 단어로: ‘🔒 지식 12’ */
  function shortLockText(ch) {
    const req = ch.req || {};
    const keys = Object.keys(req);
    const nm = { str: "근력", agi: "민첩", know: "지식", insight: "통찰", coin: "코인" };
    if (keys.length === 1) {
      const k = keys[0];
      if (nm[k] != null) return `🔒 ${nm[k]} ${req[k]}`;
      if (k === "trust") { const cid = Object.keys(req.trust)[0]; const c = STORY.companions[cid]; return `🔒 ${c ? c.name : cid} ${req.trust[cid]}`; }
      if (k === "trustSum") return `🔒 신뢰 합계 ${req.trustSum}`;
    }
    let t = (ch.lock || "🔒 조건 미충족").replace(/^\s*🔒\s*/, "").replace(/\s*필요\s*$/, "").replace(/\s*이상\s*$/, "");
    const first = t.split(/ 또는 | · | \+ /)[0].trim();
    return "🔒 " + (first || t);
  }

  let currentChoice = null;
  function onChoice(ch) {
    if (ch.shop && !ch.next && !ch.combat && !ch.ending) { switchTab("growth"); toast("⚡ 성장 탭에서 능력치·스킬·아이템을 보강하세요"); return; }
    // 후원 계약 (v4.0 — 무성좌 계약 거부 포함)
    if (ch.sponsor) {
      st.sponsor = ch.sponsor;
      const c = sponsorInfo(ch.sponsor);
      if (c && c.contract && c.contract.fx) applyFx(c.contract.fx);
      if (ch.sponsor !== "NONE_REJECTED") st.interest[ch.sponsor] = clamp((st.interest[ch.sponsor] || 0) + 0, 0, 100);
      if (ch.sponsor === "NONE_REJECTED") { sfx("star"); toast("🚫 무성좌로 각성 — 독립 각성 버프 활성화! (피해 +20% · 멘탈 저항 +20% · 이벤트 +20%)", 3200); }
      else { const sc2 = STORY.constellations[ch.sponsor]; if (sc2) toast(`${sc2.glyph} 성좌 ‘${sc2.name}’와 계약 성립!`); }
    }
    applyFx(ch.fx);
    st.lastChoice = ch.t || "";
    const stars = grantStars(ch.star);
    if (stars.length) sfx("star");
    // v3.0 — 돌발 미션: ‘위험한 길’ 선택 체크
    const fx0 = ch.fx || {};
    const dares = (fx0.hp && fx0.hp < 0) || (fx0.san && fx0.san <= -5) || (fx0.coin && fx0.coin < 0) || /도박|걸|내기|경매|허세|모두 쏟|전 재산/.test(ch.t || "");
    if (dares) checkQuest("dare", { dare: true });

    // 사망 / 광기
    if (st.hp <= 0) { finishRun("e_erased"); return; }
    if (st.san <= 0) { finishRun("e_puppet"); return; }

    currentChoice = ch;
    updateHud();
    showResult(ch, stars);
    saveGame();
  }

  function showResult(ch, stars) {
    const rp = $("#result-panel");
    rp.classList.remove("hidden");
    rp.innerHTML = `<div class="result-head">✦ 선택의 결과</div><div class="result-text" id="result-text"></div>`;
    $("#result-text").appendChild(buildDialogue([ch.res || ""]));
    const sp = $("#star-panel"); sp.innerHTML = "";
    const aiStars = aiChoiceReaction(ch);
    const allStars = (stars || []).concat(aiStars);
    allStars.forEach((s, i) => {
      const d = el("div", "star-card" + (s.ai ? " ai" : ""));
      d.style.setProperty("--c", s.color);
      d.style.animationDelay = (i * 0.16) + "s";
      const gb = s.grade ? `<span class="star-grade" style="--gc:${s.gradeColor || "#ffd479"}">${esc(s.grade)}</span>` : "";
      d.innerHTML = `<div class="star-ico">${s.glyph}</div><div class="star-body"><div class="star-name">성좌 ‘${esc(s.name)}’ ${gb}${s.coin ? `<span class="star-coin">+${s.coin} 🪙</span>` : ""}</div><div class="star-msg">${esc(s.text)}</div></div>`;
      sp.appendChild(d);
    });
    // v3.0 — 돌발 미션 제안/진행 표시 · 위기 성좌 반응
    if (!ch.ending) maybeOfferQuest();
    if (st.aiQuest) renderActiveQuestInto(sp);
    if (st.hp / st.hpMax <= 0.3 || st.san / st.sanMax <= 0.3) setTimeout(() => pushAiFeed("crisis"), 600);
    // 선택지 숨기고 계속 버튼
    $("#choice-list").classList.add("hidden");
    const cont = $("#btn-continue-result");
    if (ch.next || ch.combat || ch.ending) {
      cont.classList.remove("hidden");
      cont.textContent = ch.combat ? "⚔️ 전투 시작 ▸" : ch.ending ? "✦ 엔딩 보기 ▸" : "계속 ▸";
      cont.onclick = () => continueAfterChoice(ch);
    } else {
      cont.classList.add("hidden");
    }
    setTimeout(() => {
      const target = rp;
      try { target.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
      const ss = $("#story-scroll");
      if (ss) ss.scrollTo({ top: ss.scrollHeight, behavior: "smooth" });
    }, 90);
    if (stars.length) sfx("coin");
    liveFeedBurst(stars.length ? 2 : 1);
  }

  function continueAfterChoice(ch) {
    if (ch.combat) { startCombat(ch.combat); return; }
    if (ch.ending) { showEnding(ch.ending); return; }
    if (ch.next) { renderScene(ch.next); return; }
  }

  /* ───────────── 후원 계약 모달 ───────────── */
  function openSponsor(sc) {
    const body = $("#sponsor-body"); body.innerHTML = "";
    sc.choices.forEach((ch) => {
      const c = sponsorInfo(ch.sponsor);
      if (!c) return;
      const isReject = ch.sponsor === "NONE_REJECTED";
      const card = el("div", "sponsor-card" + (isReject ? " reject" : ""));
      card.style.setProperty("--c", c.color);
      card.innerHTML = isReject
        ? `<div class="sp-head"><span class="sp-glyph">${c.glyph}</span><div><div class="sp-name">${esc(c.name)} · 자유의 독자</div><div class="sp-tag">${esc(c.tag)}</div></div></div>
          <p class="sp-desc">${esc(c.desc)} 모든 성좌의 계약을 거부하고, 후원 없이 자신의 문장만으로 이 세계를 읽는다. 계약하지 않을 자유도, 독자의 몫이다.</p>
          <div class="sp-contract"><div class="sp-cname">각성 「${esc(c.contract.name)}」</div><div class="sp-cdesc">${esc(c.contract.desc)}</div></div>
          <button class="btn primary wide sp-sign reject-sign">🚫 계약을 거부하고 자유의 독자가 된다</button>`
        : `<div class="sp-head"><span class="sp-glyph">${c.glyph}</span><div><div class="sp-name">${esc(c.name)}</div><div class="sp-tag">${esc(c.tag)} · 좋아하는 것: ${esc(c.likes)}</div></div></div>
          <p class="sp-desc">${esc(c.desc)}</p>
          <div class="sp-contract"><div class="sp-cname">계약 「${esc(c.contract.name)}」</div><div class="sp-cdesc">${esc(c.contract.desc)}</div></div>
          <button class="btn primary wide sp-sign">이 계약서에 서명한다</button>`;
      card.querySelector("button").onclick = () => { sfx("click"); closeModal("modal-sponsor"); onChoice(ch); };
      body.appendChild(card);
    });
    openModal("modal-sponsor");
  }

  /* ───────────── 성좌 채널 모달 (v3.0 — 무한 AI 성좌 엔진) ───────────── */
  function openChannel() {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    channelFilter = "all";
    renderChannel();
    openModal("modal-channel");
  }

  function chMsgHtml(m) {
    const grade = m.grade ? `<span class="ai-grade-badge" style="--gc:${m.gradeColor || "#ffd479"}">${esc(m.grade)}</span>` : "";
    const aiTag = m.ai ? `<span class="ai-tag">AI</span>` : "";
    return `<div class="ch-msg ${m.ai ? "ai" : ""}" style="--c:${m.color || "#b07cff"}"><span class="ch-msg-ico">${m.glyph || "✦"}</span><div class="ch-msg-body"><div class="ch-msg-name">성좌 ‘${esc(m.name)}’ ${grade}${aiTag} ${m.coin ? `<span class="ch-msg-coin">+${m.coin} 🪙</span>` : ""}</div><div class="ch-msg-text">${esc(m.text)}</div></div></div>`;
  }

  function aiChatHtml() {
    const chat = (st.aiChat || []).slice(-18);
    if (!chat.length) return `<div class="ch-empty">성좌들에게 말을 걸어 보세요. 성격·지금 막·체력·코인·동료 신뢰·직전 선택을 읽고 대답합니다.</div>`;
    return chat.map((m) => m.who === "me"
      ? `<div class="ai-bubble me"><span class="ai-b-name">한결</span><span>${esc(m.text)}</span></div>`
      : `<div class="ai-bubble star" style="--c:${m.color || "#b07cff"}"><span class="ai-b-ico">${m.glyph || "✦"}</span><div><b>${esc(m.name)}${m.grade ? ` <em class="ai-grade-badge" style="--gc:${m.gradeColor || "#ffd479"}">${esc(m.grade)}</em>` : ""}</b><span>${esc(m.text)}</span></div></div>`
    ).join("");
  }

  function codexHtml() {
    let list = AI ? AI.listCodex() : [];
    if (channelFilter === "fav") list = list.filter((e) => e.fav);
    if (!list.length) return `<div class="ch-empty">${channelFilter === "fav" ? "즐겨찾기한 성좌가 없습니다. 도감에서 ⭐를 눌러 보세요." : "아직 발견한 성좌가 없습니다. ‘새 성좌 소환’으로 첫 성좌를 만나 보세요."}</div>`;
    const shown = list.slice(0, 80);
    let h = shown.map((e) => {
      const gc = (AI.gradeById(e.grade) || {}).color || "#ffd479";
      return `<div class="ai-codex-card ${e.fav ? "fav" : ""}" style="--c:${e.color}">
        <div class="acc-top"><span class="acc-glyph">${e.glyph}</span><div class="acc-name"><b>${esc(e.name)}</b><span><em class="ai-grade-badge" style="--gc:${gc}">${esc(e.gradeName || "")}</em> ${esc(e.personalityName || "")} · ${esc(e.domainName || "")}</span></div>
        <button class="acc-fav ${e.fav ? "on" : ""}" data-ai-fav="${e.id}" type="button" title="즐겨찾기">${e.fav ? "⭐" : "☆"}</button></div>
        <div class="acc-likes">좋아하는 것 · ${esc(e.likes || "")}</div>
        <div class="acc-btns"><span class="acc-seen">만난 횟수 ${e.seen || 1}</span><button class="acc-summon" data-ai-resummon="${e.id}" type="button">📣 재소환</button></div>
      </div>`;
    }).join("");
    if (list.length > shown.length) h += `<div class="ch-empty">…그리고 ${list.length - shown.length}명 더 (도감은 계속 누적됩니다)</div>`;
    return h;
  }

  function questSlotHtml() {
    let h = "";
    if (st.aiOffer) {
      const q = st.aiOffer;
      h += `<div class="ai-quest-card offer" style="--c:${q.giver.color}"><div class="aq-top"><span>⚡ 돌발 미션 제안</span><b>+${q.reward} 🪙</b></div><div class="aq-giver">성좌 ‘${esc(q.giver.name)}’ ${q.giver.gradeName ? `<em class="ai-grade-badge" style="--gc:${q.giver.gradeColor || "#ffd479"}">${esc(q.giver.gradeName)}</em>` : ""}</div><div class="aq-desc">${esc(q.desc)}</div><div class="quest-btns"><button class="quest-btn accept" data-ai-quest="accept" type="button">🤝 수락</button><button class="quest-btn decline" data-ai-quest="decline" type="button">거절</button></div></div>`;
    }
    if (st.aiQuest) {
      const q = st.aiQuest; const prog = q.type === "trustUp" ? ` (${q.progress || 0}/${q.need})` : "";
      h += `<div class="ai-quest-card active" style="--c:${q.giver.color}"><div class="aq-top"><span>🎯 진행 중인 돌발 미션</span><b>+${q.reward} 🪙</b></div><div class="aq-giver">성좌 ‘${esc(q.giver.name)}’</div><div class="aq-desc">${esc(q.label)}${prog}</div></div>`;
    }
    return h || `<div class="ai-quest-none">진행 중인 돌발 미션이 없습니다. 선택 직후 성좌가 미션을 걸어올지도 모릅니다.</div>`;
  }

  function renderChannel(keepScroll) {
    const body = $("#channel-body"); if (!body || !st) return;
    const scTop = keepScroll ? body.scrollTop : 0;
    const sp = sponsorInfo(st.sponsor);
    const stats = AI ? AI.codexStats() : { total: 0, favs: 0, byGrade: {} };
    const tc = AI ? AI.tableCounts : { prefixes: 0, cores: 0, domains: 0, personalities: 0, combinations: 0 };
    let html = "";
    html += `<div class="ch-sponsor">` + (sp
      ? `<span class="ch-sp-glyph" style="color:${sp.color}">${sp.glyph}</span><div><div class="ch-sp-name">${st.sponsor === "NONE_REJECTED" ? "계약 거부 — 무성좌 · 자유의 독자" : "후원 계약 — " + esc(sp.contract.name)}</div><div class="ch-sp-desc">${esc(sp.name)} · ${esc(sp.contract.desc)}</div></div>`
      : `<div><div class="ch-sp-name">아직 후원 계약이 없습니다</div><div class="ch-sp-desc">제2막 중반 ‘성좌 계약의 시간’에서 계약을 맺거나 거부(무성좌)할 수 있습니다.</div></div>`) + `</div>`;
    html += `<div class="ai-engine-banner"><span class="ai-eng-ico">✨</span><div><b>로컬 AI 성좌 엔진 · 무제한 생성</b><small>${tc.prefixes}×${tc.cores}×${tc.domains}×${tc.personalities} = ${Number(tc.combinations).toLocaleString()}가지 조합 · 외부 유료 API 없이 이 기기에서만 동작</small></div></div>`;
    html += `<div class="ai-summon-row"><button id="ai-summon" class="ai-btn primary" type="button">✨ 새 성좌 소환/난입</button><button id="ai-summon-3" class="ai-btn" type="button">🎲 3명 연속 소환</button></div>`;
    html += `<div class="ai-counts"><span>📡 채널 시청 ${stats.total}명</span><span>⭐ 즐겨찾기 ${stats.favs}</span><span>🪙 ${st.coin}</span></div>`;
    html += `<div id="ai-quest-slot">${questSlotHtml()}</div>`;
    html += `<div class="ch-log-title">📡 실시간 채널</div><div class="ai-live-list" id="ai-live-list">`;
    const logs = (st.channelLog || []).slice(0, 12);
    if (!logs.length) html += `<div class="ch-empty">아직 채널이 조용합니다. ‘새 성좌 소환’을 눌러 첫 관객을 불러 보세요.</div>`;
    logs.forEach((m) => { html += chMsgHtml(m); });
    html += `</div>`;
    html += `<div class="ai-talk-box"><div class="ch-log-title">💬 성좌에게 말 걸기</div><div class="ai-chat" id="ai-chat">${aiChatHtml()}</div>`;
    html += `<div class="ai-quick-row">${["도진은 믿어도 돼?", "나를 평가해 봐", "지금 뭐가 제일 위험해?", "성좌님들은 뭘 좋아해?"].map((q) => `<button class="ai-quick" data-ai-quick="${esc(q)}" type="button">${esc(q)}</button>`).join("")}</div>`;
    html += `<div class="ai-talk-input-row"><input id="ai-talk-input" type="text" maxlength="80" placeholder="성좌들에게 한마디…" autocomplete="off" /><button id="ai-talk-send" class="ai-btn primary" type="button">전송</button></div></div>`;
    const gradeLine = ["common", "rare", "hero", "legend", "myth", "genesis"].map((gid) => { const g = AI ? AI.gradeById(gid) : null; return g ? `${g.name} ${(stats.byGrade && stats.byGrade[gid]) || 0}` : ""; }).filter(Boolean).join(" · ");
    html += `<div class="ai-codex-head"><span>📜 발견한 성좌 도감</span><b>${stats.total}</b><small>${gradeLine}</small></div>`;
    html += `<div class="ai-codex-tabs"><button data-ai-filter="all" class="${channelFilter === "all" ? "on" : ""}" type="button">전체</button><button data-ai-filter="fav" class="${channelFilter === "fav" ? "on" : ""}" type="button">⭐ 즐겨찾기</button></div>`;
    html += `<div class="ai-codex-list">${codexHtml()}</div>`;
    body.innerHTML = html;
    body.scrollTop = scTop;
  }

  /* ── v3.0 AI 성좌 헬퍼 (v4.0 상태 깊은 인식 확장) ── */
  function aiCtx(extra) {
    const s = st || {};
    const act = STORY.acts[(s.act || 1) - 1] || STORY.acts[0];
    const sc = STORY.scenes[s.scene] || {};
    let rank = null, rankTotal = 16, rank1 = false, power = 0;
    try { const rr = computeRank(); const me = rr.rows.find((r) => r.isUser); if (me) { rank = me.rank; rankTotal = rr.rows.length; rank1 = me.rank === 1; power = me.power; } } catch (e) {}
    const bondsDone = Object.keys(s.flags || {}).filter((k) => k.indexOf("bondstory_") === 0 && s.flags[k]).length;
    let maxSkillLv = 1;
    Object.keys(s.skillLv || {}).forEach((k) => { if ((s.skills || []).includes(k)) maxSkillLv = Math.max(maxSkillLv, s.skillLv[k] || 1); });
    const ev = s.event ? eventDef(s.event.id) : null;
    return Object.assign({
      act: s.act || 1, actName: act.name, sceneTitle: sc.title || "",
      hp: s.hp, hpMax: s.hpMax, san: s.san, sanMax: s.sanMax, coin: s.coin,
      trust: s.trust || {}, scenes: Object.keys(s.visited || {}).length,
      companions: ALL_COMP_IDS.slice(), lastChoice: s.lastChoice || "",
      /* v4.0 상태 깊은 인식 */
      rejected: s.sponsor === "NONE_REJECTED",
      sponsorName: sponsorInfo(s.sponsor) ? sponsorInfo(s.sponsor).name : "",
      rank, rankTotal, rank1, power,
      bestGacha: (s.gachaStats && s.gachaStats.bestName) || "",
      activeEvent: ev ? ev.name : "",
      lastCombat: s.lastCombat || null,
      bondsDone, maxSkillLv, skillsOwned: (s.skills || []).length
    }, extra || {});
  }
  function aiRemember(c) {
    if (!st || !c) return;
    if (!Array.isArray(st.aiActive)) st.aiActive = [];
    st.aiActive = [c.id].concat(st.aiActive.filter((id) => id !== c.id)).slice(0, 16);
  }
  function aiPickGiver() {
    if (st && st.aiActive && st.aiActive.length) {
      const e = AI.findEntry(pick(st.aiActive));
      if (e) return AI.entryToConstellation(e);
    }
    const c = AI.pickFromCodex();
    if (c) return c;
    const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc); return nc;
  }
  function aiChoiceReaction(ch) {
    if (!AI || !st || !ch) return [];
    const force = !!ch.aiStar;
    if (!force && Math.random() > 0.5) return [];
    let c = null;
    if (!force && st.aiActive && st.aiActive.length && Math.random() < 0.55) {
      const e = AI.findEntry(pick(st.aiActive));
      if (e) c = AI.entryToConstellation(e);
    }
    if (!c) { c = AI.generate(); AI.record(c, {}); }
    aiRemember(c);
    const tone = AI.toneOf(ch);
    const text = AI.reactChoice(c, aiCtx({ tone, choice: ch.t }));
    const g = AI.gradeById(c.grade);
    const coin = g.coin[0] + Math.floor(Math.random() * (g.coin[1] - g.coin[0] + 1));
    const got = addCoin(coin);
    const msg = { id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text, coin: got };
    st.channelLog.unshift(msg);
    st.channelLog = st.channelLog.slice(0, 60);
    return [msg];
  }
  function aiFeedItem(kind) {
    if (!AI || !st) return null;
    let c = null;
    const r = Math.random();
    if (st.aiActive && st.aiActive.length && r < 0.45) {
      const e = AI.findEntry(pick(st.aiActive));
      if (e) c = AI.entryToConstellation(e);
    }
    if (!c && r < 0.7) c = AI.pickFromCodex();
    if (!c) { c = AI.generate(); AI.record(c, {}); aiRemember(c); }
    const text = AI.feedLine(c, kind || "choice", aiCtx());
    return { name: c.name, glyph: c.glyph, color: c.color, text };
  }
  function pushAiFeed(kind) {
    if (!AI || !st) return;
    const inCombat = combat && !combat.over;
    const box = inCombat ? $("#cb-live-feed") : (activeTab === "story" ? $("#live-feed") : null);
    if (!box) return;
    const it = aiFeedItem(kind);
    if (it) pushFeed(box, it);
  }
  function pushFeedText(c, text) {
    const box = (combat && !combat.over) ? $("#cb-live-feed") : $("#live-feed");
    if (box) pushFeed(box, { name: c.name, glyph: c.glyph || "✦", color: c.color || "#ffd479", text });
  }
  function aiEndingWords() {
    if (!AI || !st) return [];
    const out = [];
    const actives = (st.aiActive || []).map((id) => AI.findEntry(id)).filter(Boolean).slice(0, 2);
    actives.forEach((e) => {
      const c = AI.entryToConstellation(e);
      out.push({ name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: AI.gradeById(c.grade).color, text: AI.endingLine(c) });
    });
    const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc);
    out.push({ name: nc.name, glyph: nc.glyph, color: nc.color, grade: nc.gradeName, gradeColor: AI.gradeById(nc.grade).color, text: AI.endingLine(nc) });
    return out;
  }

  /* ── v3.0 돌발 미션 ── */
  function maybeOfferQuest() {
    if (!AI || !st || st.aiQuest || st.aiOffer) return;
    if (Math.random() > 0.34) return;
    const giver = aiPickGiver();
    const q = AI.makeQuest(giver, aiCtx());
    q.scene = st.scene;
    q.at = Date.now();
    st.aiOffer = q;
    renderQuestOfferInto($("#star-panel"));
    sfx("star");
  }
  function renderQuestOfferInto(box) {
    if (!box || !st || !st.aiOffer) return;
    const q = st.aiOffer;
    const d = el("div", "star-card quest-offer");
    d.style.setProperty("--c", q.giver.color || "#ffd479");
    d.innerHTML = `<div class="star-ico">⚡</div><div class="star-body"><div class="star-name">돌발 미션 제안 — 성좌 ‘${esc(q.giver.name)}’ <span class="quest-coin">+${q.reward} 🪙</span></div><div class="star-msg">${esc(q.desc)}</div><div class="quest-btns"><button class="quest-btn accept" data-ai-quest="accept" type="button">🤝 수락</button><button class="quest-btn decline" data-ai-quest="decline" type="button">거절</button></div></div>`;
    box.appendChild(d);
  }
  function renderActiveQuestInto(box) {
    if (!box || !st || !st.aiQuest) return;
    $$(".quest-active", box).forEach((n) => n.remove());
    const q = st.aiQuest;
    const prog = q.type === "trustUp" ? ` (${q.progress || 0}/${q.need})` : "";
    const d = el("div", "star-card quest-active");
    d.style.setProperty("--c", q.giver.color || "#ffd479");
    d.innerHTML = `<div class="star-ico">🎯</div><div class="star-body"><div class="star-name">진행 중인 돌발 미션 <span class="quest-coin">+${q.reward} 🪙</span></div><div class="star-msg">${esc(q.label)}${prog} — <span class="quest-giver">성좌 ‘${esc(q.giver.name)}’</span></div></div>`;
    box.appendChild(d);
  }
  function acceptQuestOffer() {
    if (!st || !st.aiOffer) return;
    st.aiQuest = st.aiOffer; st.aiOffer = null;
    sfx("star"); toast(`⚡ 돌발 미션 수락 — ${st.aiQuest.label} (+${st.aiQuest.reward}🪙)`);
    refreshQuestUi();
  }
  function declineQuestOffer() {
    if (!st || !st.aiOffer) return;
    const g = st.aiOffer.giver;
    st.aiOffer = null;
    toast(`성좌 ‘${g.name}’ — 거절이군. …아쉽네.`);
    refreshQuestUi();
  }
  function refreshQuestUi() {
    if (!st) return;
    const sp = $("#star-panel");
    if (sp) {
      $$(".quest-offer, .quest-active", sp).forEach((n) => n.remove());
      if (st.aiOffer) renderQuestOfferInto(sp);
      if (st.aiQuest) renderActiveQuestInto(sp);
    }
    if ($("#modal-channel") && !$("#modal-channel").classList.contains("hidden")) renderChannel(true);
    updateHud(); saveGame();
  }
  function noteTrustForQuest(cid, amount) {
    if (st && st.aiQuest && st.aiQuest.type === "trustUp") checkQuest("trust", { cid, amount });
  }
  function checkQuest(kind, data) {
    if (!st || !st.aiQuest || !AI) return false;
    const q = st.aiQuest;
    let done = false;
    if (q.type === "winCombat" && kind === "winCombat") done = true;
    else if (q.type === "useComp" && kind === "useComp") done = true;
    else if (q.type === "trustUp" && kind === "trust" && data && data.cid === q.cid) {
      q.progress = (q.progress || 0) + Math.max(0, data.amount || 0);
      if (q.progress >= q.need) done = true;
      else { toast(`⚡ 돌발 미션 진행 — ${q.cpName} 신뢰 +${q.progress}/${q.need}`); renderActiveQuestInto($("#star-panel")); saveGame(); return false; }
    }
    else if (q.type === "gift" && kind === "gift") done = true;
    else if (q.type === "talk" && kind === "talk") done = true;
    else if (q.type === "dare" && kind === "dare" && data && data.dare) done = true;
    else if (q.type === "summon" && kind === "summon") done = true;
    if (!done) return false;
    const g = q.giver;
    const got = addCoin(q.reward);
    const c = { id: g.id, name: g.name, glyph: g.glyph, color: g.color, personality: g.personality, grade: g.grade };
    const text = AI.rewardLine(c, got);
    st.channelLog.unshift({ id: g.id, ai: true, name: g.name, glyph: g.glyph, color: g.color, grade: g.gradeName, gradeColor: g.gradeColor, text, coin: got });
    st.channelLog = st.channelLog.slice(0, 60);
    st.aiQuest = null;
    sfx("win"); toast(`⚡ 돌발 미션 성공! +${got} 🪙`);
    pushFeedText(g, text);
    refreshQuestUi();
    return true;
  }
  function maybeExpireQuest() {
    if (!st) return;
    if (st.aiOffer && st.aiOffer.scene !== st.scene) st.aiOffer = null;
    if (!st.aiQuest || !AI) return;
    const vis = Object.keys(st.visited || {}).length;
    if (st.aiQuest.expiresAt && vis > st.aiQuest.expiresAt) {
      const q = st.aiQuest; st.aiQuest = null;
      const g = q.giver;
      const c = { id: g.id, name: g.name, glyph: g.glyph, color: g.color, personality: g.personality, grade: g.grade };
      const text = AI.failLine(c);
      st.channelLog.unshift({ id: g.id, ai: true, name: g.name, glyph: g.glyph, color: g.color, grade: g.gradeName, gradeColor: g.gradeColor, text, coin: 0 });
      st.channelLog = st.channelLog.slice(0, 60);
      toast("⚡ 돌발 미션 실패 — 시간이 지났습니다.");
      saveGame();
    }
  }

  /* ── v3.0 성좌 소환 · 말 걸기 · 재소환 ── */
  function aiSummon(n) {
    if (!AI || !st) return;
    const count = Math.max(1, Math.min(5, n || 1));
    const ctx = aiCtx();
    let newly = 0;
    for (let i = 0; i < count; i++) {
      const c = AI.generate();
      const r = AI.record(c, {});
      aiRemember(c);
      if (r.isNew) newly++;
      const line = AI.enterLine(c, ctx);
      const g = AI.gradeById(c.grade);
      let got = 0;
      if (Math.random() < 0.78) {
        const coin = g.coin[0] + Math.floor(Math.random() * (g.coin[1] - g.coin[0] + 1));
        got = addCoin(coin);
      }
      st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text: line, coin: got });
      st.aiSummons = (st.aiSummons || 0) + 1;
      st.aiLastSummon = c.id;
    }
    st.channelLog = st.channelLog.slice(0, 60);
    sfx("star");
    toast(`✨ 새 성좌 ${count}명이 채널에 난입했습니다!${newly ? ` (새 발견 ${newly}명)` : ""}`);
    checkQuest("summon");
    updateHud(); saveGame();
    if ($("#modal-channel") && !$("#modal-channel").classList.contains("hidden")) {
      renderChannel(true);
      const list = $("#ai-live-list"); if (list) list.scrollTop = 0;
    }
  }
  function aiResummon(id) {
    if (!AI || !st) return;
    const e = AI.findEntry(id); if (!e) return;
    const c = AI.entryToConstellation(e);
    const line = AI.enterLine(c, aiCtx());
    const g = AI.gradeById(c.grade);
    const got = addCoin(g.coin[0]);
    AI.record(c, {});
    aiRemember(c);
    st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text: line, coin: got });
    st.channelLog = st.channelLog.slice(0, 60);
    sfx("star"); toast(`📣 성좌 ‘${c.name}’ 재소환!`);
    updateHud(); saveGame(); renderChannel(true);
  }
  function aiTalkSend() {
    if (!AI || !st) return;
    const input = $("#ai-talk-input");
    const text = ((input && input.value) || "").trim();
    if (!text) { toast("성좌들에게 한마디 적어 주세요."); return; }
    if (input) input.value = "";
    if (!Array.isArray(st.aiChat)) st.aiChat = [];
    // v4.0 단기 대화 메모리 — 직전 3개 발화(현재 발화 제외)를 기억
    const memories = st.aiChat.filter((m) => m && m.who === "me").slice(-3).map((m) => m.text).reverse();
    st.aiChat.push({ who: "me", text, t: Date.now() });
    const ctx = aiCtx({ memories });
    let primary = null;
    if (st.aiActive && st.aiActive.length) {
      const e = AI.findEntry(pick(st.aiActive));
      if (e) primary = AI.entryToConstellation(e);
    }
    if (!primary) primary = AI.pickFromCodex();
    if (!primary) { primary = AI.generate(); AI.record(primary, {}); aiRemember(primary); }
    aiRemember(primary);
    // v4.0 — 성격이 다른 2~3명 성좌의 실시간 티키타카
    const speakers = [primary];
    const others = [];
    (st.aiActive || []).forEach((id) => { const e = AI.findEntry(id); if (e && e.id !== primary.id && !others.some((o) => o.id === e.id)) others.push(AI.entryToConstellation(e)); });
    if (others.length) speakers.push(pick(others));
    if (Math.random() < 0.72) {
      const rest = others.filter((o) => !speakers.some((s) => s.id === o.id));
      let third = rest.length ? pick(rest) : null;
      if (!third) { const fc = AI.pickFromCodex(); if (fc && !speakers.some((s) => s.id === fc.id)) third = fc; }
      if (!third) { const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc); third = nc; }
      if (third) speakers.push(third);
    }
    if (speakers.length < 2) { const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc); speakers.push(nc); }
    const lines = AI.tikiTaka(speakers, text, ctx);
    lines.forEach((ln) => {
      const c = ln.c, g = AI.gradeById(c.grade);
      st.aiChat.push({ who: "star", id: c.id, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text: ln.text, t: Date.now() });
      st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text: ln.text, coin: 0 });
    });
    // 가끔 소액 후원
    const pg = AI.gradeById(primary.grade);
    let tip = 0;
    if (Math.random() < 0.4) { tip = addCoin(pg.coin[0]); }
    st.aiChat = st.aiChat.slice(-40);
    st.channelLog = st.channelLog.slice(0, 60);
    sfx("star");
    checkQuest("talk");
    updateHud(); saveGame();
    const chatBox = $("#ai-chat"); if (chatBox) { chatBox.innerHTML = aiChatHtml(); chatBox.scrollTop = chatBox.scrollHeight; }
    const live = $("#ai-live-list"); if (live) live.innerHTML = (st.channelLog || []).slice(0, 12).map(chMsgHtml).join("");
    if (tip) toast(`성좌 ‘${primary.name}’의 소액 후원 +${tip}🪙`);
  }
  function onChannelClick(e) {
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest("#ai-summon")) { sfx("click"); aiSummon(1); return; }
    if (t.closest("#ai-summon-3")) { sfx("click"); aiSummon(3); return; }
    if (t.closest("#ai-talk-send")) { aiTalkSend(); return; }
    const qk = t.closest("[data-ai-quick]");
    if (qk) { const inp = $("#ai-talk-input"); if (inp) inp.value = qk.dataset.aiQuick || ""; aiTalkSend(); return; }
    const fv = t.closest("[data-ai-fav]");
    if (fv) { const on = AI.setFavorite(fv.dataset.aiFav); sfx("click"); toast(on ? "⭐ 즐겨찾기에 추가했습니다." : "즐겨찾기를 해제했습니다."); renderChannel(true); return; }
    const rs = t.closest("[data-ai-resummon]"); if (rs) { aiResummon(rs.dataset.aiResummon); return; }
    const ft = t.closest("[data-ai-filter]");
    if (ft) { channelFilter = ft.dataset.aiFilter; sfx("click"); renderChannel(false); return; }
  }

  /* ── v3.0 인연 스토리 (파티 → 📖 인연 스토리) ── */
  function bondBubbleHtml(who, text) {
    const sp = STORY.speakers[who];
    if (!sp) return `<div class="dlg-narr-quote">${esc(text)}</div>`;
    const ava = sp.img
      ? `<div class="dlg-ava"><img src="${sp.img}" alt="${esc(sp.name)}" decoding="sync" /></div>`
      : `<div class="dlg-ava dlg-ava-glyph"><span>${sp.glyph || "✦"}</span></div>`;
    return `<div class="dlg-line ${who === "han" ? "is-hero" : ""}" style="--c:${sp.color}">${ava}<div class="dlg-bubble"><div class="dlg-who"><b class="dlg-name">${esc(sp.name)}</b><span class="dlg-role">${esc(sp.role || "")}</span></div><div class="dlg-text">${esc(text)}</div></div></div>`;
  }
  function openBond(cid) {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    const bs = STORY.bondStories && STORY.bondStories[cid];
    if (!bs) return;
    bondState = { cid, stage: 0, phase: "story", resIdx: -1, starMsg: null, aiMsg: null, completed: false, firstDone: false };
    const m = $("#modal-bond"); if (m) m.classList.remove("hidden");
    sfx("click");
    renderBond();
  }
  function closeBond() {
    bondState = null;
    const m = $("#modal-bond"); if (m) m.classList.add("hidden");
    if (st) { saveGame(); if (isOpen("modal-party")) renderParty(); }
  }
  function renderBond() {
    if (!bondState || !st) return;
    const bs = STORY.bondStories[bondState.cid];
    const cp = STORY.companions[bondState.cid];
    const stg = bs.stages[bondState.stage];
    const box = $("#bond-body"); if (!box || !stg) return;
    const done = !!(st.flags && st.flags["bondstory_" + bondState.cid]);
    const total = bs.stages.length;
    let h = `<div class="bond-top" style="--c:${bs.color}">
      <div class="bond-art" style="background-image:url('${cp.img}')"></div>
      <div class="bond-meta"><span class="bond-kicker">📖 인연 스토리 ${bondState.stage + 1} / ${total}</span><b>${esc(cp.name)} — ${esc(bs.title)}</b><span class="bond-tag">${esc(bs.tagline)}</span>${done ? `<span class="bond-done-badge">✦ 인연 완료</span>` : ""}</div>
    </div>
    <div class="bond-steps">${bs.stages.map((_, i) => `<span class="bond-step ${i <= bondState.stage ? "on" : ""}"></span>`).join("")}</div>
    <div class="bond-stage-title">${esc(stg.title)}</div>`;
    h += `<div class="bond-dialog">${stg.dialog.map((d) => bondBubbleHtml(d.who, d.text)).join("")}</div>`;
    if (bondState.phase === "story") {
      h += `<div class="bond-choices">` + stg.choices.map((c, i) => `<button class="choice-btn bond-choice" data-bond-choice="${i}" type="button"><span class="choice-ico">${NUMERALS[i] || "▸"}</span><span class="choice-main"><span class="choice-t">${esc(c.t)}</span></span></button>`).join("") + `</div>`;
    } else {
      const ch = stg.choices[bondState.resIdx];
      h += `<div class="bond-result"><div class="bond-result-head">✦ 선택의 결과</div><div class="bond-res-text">${esc(ch.res)}</div>`;
      if (ch.resDialog && ch.resDialog.length) h += `<div class="bond-dialog">${ch.resDialog.map((d) => bondBubbleHtml(d.who, d.text)).join("")}</div>`;
      if (bondState.starMsg) h += `<div class="star-card bond-star" style="--c:${bondState.starMsg.color}"><div class="star-ico">${bondState.starMsg.glyph}</div><div class="star-body"><div class="star-name">성좌 ‘${esc(bondState.starMsg.name)}’ <span class="star-coin">+${bondState.starMsg.coin} 🪙</span></div><div class="star-msg">${esc(bondState.starMsg.text)}</div></div></div>`;
      if (bondState.aiMsg) h += `<div class="star-card ai" style="--c:${bondState.aiMsg.color}"><div class="star-ico">${bondState.aiMsg.glyph}</div><div class="star-body"><div class="star-name">성좌 ‘${esc(bondState.aiMsg.name)}’ <span class="star-grade" style="--gc:${bondState.aiMsg.gradeColor}">${esc(bondState.aiMsg.grade)}</span> <span class="star-coin">+${bondState.aiMsg.coin} 🪙</span></div><div class="star-msg">${esc(bondState.aiMsg.text)}</div></div></div>`;
      h += `</div>`;
      if (bondState.completed) {
        const r = bs.rewardFx || {};
        h += `<div class="bond-reward" style="--c:${bs.color}"><b>✦ 인연 스토리 완료 — ${esc(cp.name)}</b>` + (bondState.firstDone
          ? `<span>신뢰 +${(r.trust && r.trust[bondState.cid]) || 0}${r.coin ? ` · 🪙 +${r.coin}` : ""}${r.str ? " · 💪 +" + r.str : ""}${r.agi ? " · 🌀 +" + r.agi : ""}${r.know ? " · 📚 +" + r.know : ""}${r.insight ? " · 👁️ +" + r.insight : ""}${r.sanMax ? " · 🧠 최대 멘탈 +" + r.sanMax : ""}</span><span class="bond-unlock">${esc(bs.unlockLine)}</span>`
          : `<span>이미 완료한 인연입니다 — 보상은 첫 완료 시 1회 지급됩니다.</span><span class="bond-unlock">${esc(bs.unlockLine)}</span>`) + `</div>`;
        h += `<div class="bond-actions"><button class="btn primary wide" data-bond-action="close" type="button">파티로 돌아가기</button></div>`;
      } else {
        h += `<div class="bond-actions"><button class="btn primary wide" data-bond-action="next" type="button">다음 장 ▸</button></div>`;
      }
    }
    box.innerHTML = h;
    box.scrollTop = 0;
  }
  function onBondChoice(i) {
    if (!bondState || !st || bondState.phase !== "story") return;
    const bs = STORY.bondStories[bondState.cid];
    const stg = bs.stages[bondState.stage];
    const ch = stg.choices[i]; if (!ch) return;
    bondState.resIdx = i; bondState.phase = "result"; bondState.starMsg = null; bondState.aiMsg = null; bondState.completed = false; bondState.firstDone = false;
    applyFx(ch.fx);
    if (ch.star) {
      const c = STORY.constellations[ch.star.id];
      const got = ch.star.coin ? addCoin(ch.star.coin) : 0;
      if (ch.star.int && c) st.interest[ch.star.id] = clamp((st.interest[ch.star.id] || 0) + ch.star.int, 0, 100);
      const full = { id: ch.star.id, name: c ? c.name : ch.star.id, glyph: c ? c.glyph : "✦", color: c ? c.color : "#ffd479", text: ch.star.text, coin: got };
      st.channelLog.unshift(full); st.channelLog = st.channelLog.slice(0, 60);
      bondState.starMsg = full;
    }
    if (AI && Math.random() < 0.7) {
      const g = aiPickGiver();
      const tone = AI.toneOf(ch);
      const text = AI.reactChoice(g, { tone });
      const gg = AI.gradeById(g.grade);
      const coin = gg.coin[0];
      const got = addCoin(coin);
      const msg = { id: g.id, ai: true, name: g.name, glyph: g.glyph, color: g.color, grade: g.gradeName, gradeColor: gg.color, text, coin: got };
      st.channelLog.unshift(msg); st.channelLog = st.channelLog.slice(0, 60);
      bondState.aiMsg = msg;
    }
    const last = bondState.stage >= bs.stages.length - 1;
    if (last) {
      bondState.completed = true;
      const flag = "bondstory_" + bondState.cid;
      if (!st.flags[flag]) {
        bondState.firstDone = true;
        st.flags[flag] = true;
        const r = bs.rewardFx || {};
        applyFx({ trust: r.trust, coin: r.coin, str: r.str, agi: r.agi, know: r.know, insight: r.insight, sanMax: r.sanMax });
        archive = loadArchive();
        archive.bonds = archive.bonds || {};
        archive.bonds[bondState.cid] = Date.now();
        saveArchive();
      }
    }
    sfx("star"); updateHud(); saveGame(); renderBond();
  }
  function onBondNext() {
    if (!bondState) return;
    const bs = STORY.bondStories[bondState.cid];
    if (bondState.stage < bs.stages.length - 1) {
      bondState.stage++; bondState.phase = "story"; bondState.resIdx = -1; bondState.starMsg = null; bondState.aiMsg = null;
      sfx("click"); renderBond();
    } else {
      closeBond();
    }
  }
  /* ───────────── ⚡ 성장 패널 (v5.0 — 스탯 · 스킬 · 아이템 · 일괄 강화) ───────────── */
  function priceOf(base) { return Math.ceil(base * (st.sponsor === "scale" ? (1 - STORY.shop.discount) : 1)); }
  function openShop(tab) { switchTab("growth"); }

  /* v4.0 — 공통 배율 선택기 [+1][+10][+100][+1,000] */
  function multButtonsHtml() {
    return `<div class="mult-row">${BULK_MULTS.map((m) => `<button class="mult-btn ${bulkMult === m ? "on" : ""}" data-mult="${m}" type="button">+${m >= 1000 ? "1,000" : m}</button>`).join("")}</div>`;
  }

  function renderGrowth() {
    if (!st) return;
    const box = $("#panel-growth"); if (!box) return;
    const scTop = box.scrollTop;
    const bm = bulkMult >= 1000 ? "1,000" : bulkMult;
    const spc = sponsorInfo(st.sponsor);
    let h = `<div class="growth-wrap">
      <div class="panel-head"><b class="panel-title">⚡ 성장</b><span class="panel-coin">🪙 ${st.coin}</span></div>`;
    if (spc) h += `<div class="growth-chips"><span class="gchip ${st.sponsor === "NONE_REJECTED" ? "reject" : ""}" style="--c:${spc.color}">${spc.glyph} ${esc(spc.name)}${st.sponsor === "NONE_REJECTED" ? " · 자유의 독자" : ""}</span></div>`;
    h += `<div class="growth-mult"><div class="shop-mult-label">⚡ 한 번에 +${bm}레벨</div>${multButtonsHtml()}</div>`;
    h += `<div class="growth-sec">능력치</div>`;
    const statSub = { str: "공격 피해", agi: "회피 · 민첩 판정", know: "지식 판정 · 해독", insight: "통찰 판정 · 숨겨진 문장" };
    ["str", "agi", "know", "insight"].forEach((k) => {
      const fullCost = statBulkCost(k, bulkMult);
      const aff = statBulkAffordable(k, bulkMult);
      h += `<div class="g-row">
        <span class="g-ico">${STORY.shop.statIcons[k]}</span>
        <div class="g-info"><div class="g-name">${STORY.shop.statNames[k]} <b>${st[k]}</b></div><div class="g-sub">${statSub[k]}</div></div>
        <div class="buy-col"><button class="buy-btn" data-buy="stat:${k}" type="button" ${aff.n > 0 ? "" : "disabled"}>+${bulkMult} · ${fullCost.toLocaleString()}🪙</button>${aff.n > 0 && aff.n < bulkMult ? `<span class="buy-sub">가능 최대 +${aff.n}</span>` : (aff.n === 0 ? `<span class="buy-sub">🪙 부족</span>` : "")}</div>
      </div>`;
    });
    const hpFull = barBulkCost("hp", bulkMult), hpAff = barBulkAffordable("hp", bulkMult);
    h += `<div class="g-row"><span class="g-ico">❤️</span><div class="g-info"><div class="g-name">최대 HP <b>${st.hpMax}</b></div><div class="g-sub">+20 × ${bm} · 늘어난 만큼 회복</div></div>
      <div class="buy-col"><button class="buy-btn" data-buy="hp" type="button" ${hpAff.n > 0 ? "" : "disabled"}>+${bulkMult} · ${hpFull.toLocaleString()}🪙</button>${hpAff.n > 0 && hpAff.n < bulkMult ? `<span class="buy-sub">가능 최대 +${hpAff.n}</span>` : (hpAff.n === 0 ? `<span class="buy-sub">🪙 부족</span>` : "")}</div></div>`;
    const sanFull = barBulkCost("san", bulkMult), sanAff = barBulkAffordable("san", bulkMult);
    h += `<div class="g-row"><span class="g-ico">🧠</span><div class="g-info"><div class="g-name">최대 SAN <b>${st.sanMax}</b></div><div class="g-sub">+15 × ${bm} · 늘어난 만큼 회복</div></div>
      <div class="buy-col"><button class="buy-btn" data-buy="san" type="button" ${sanAff.n > 0 ? "" : "disabled"}>+${bulkMult} · ${sanFull.toLocaleString()}🪙</button>${sanAff.n > 0 && sanAff.n < bulkMult ? `<span class="buy-sub">가능 최대 +${sanAff.n}</span>` : (sanAff.n === 0 ? `<span class="buy-sub">🪙 부족</span>` : "")}</div></div>`;
    h += `<div class="growth-sec">문장 스킬</div>`;
    ["s_edit"].concat(STORY.shopSkills).forEach((sid) => {
      const sk = STORY.skills[sid]; if (!sk) return;
      const owned = st.skills.includes(sid);
      const tierLocked = sk.tier === 2 && !(st.flags.shop_tier2 || st.sponsor === "mask" || st.flags.mask_deal);
      const cost = priceOf(sk.price);
      const can = !owned && !tierLocked && st.coin >= cost;
      let right = "";
      if (owned) {
        const lv = skillLvOf(sid), maxLv = skillMaxLv();
        if (lv >= maxLv) right = `<span class="owned-tag">MAX</span>`;
        else {
          const step = Math.min(bulkMult, maxLv - lv);
          const full = skillBulkCost(sk, lv, step);
          const aff = skillBulkAffordable(sk, lv, step, st.coin);
          right = `<div class="buy-col"><button class="buy-btn" data-buy="skilllv:${sid}" type="button" ${aff.n > 0 ? "" : "disabled"}>+${step} · ${full.toLocaleString()}🪙</button>${aff.n > 0 && aff.n < step ? `<span class="buy-sub">가능 최대 +${aff.n}</span>` : (aff.n === 0 ? `<span class="buy-sub">🪙 부족</span>` : "")}</div>`;
        }
      } else if (tierLocked) right = `<span class="locked-tag">🔒 특별</span>`;
      else right = `<button class="buy-btn" data-buy="skill:${sid}" type="button" ${can ? "" : "disabled"}>${cost.toLocaleString()}🪙</button>`;
      const eff = owned ? skillEffectLine(sid, skillLvOf(sid)).replace(/^…\s*현재:\s*/, "") : esc(sk.desc);
      const sub = owned ? `${esc(eff)} · Lv.${skillLvOf(sid)} · 쿨다운 ${sk.cd}` : `${eff} · 쿨다운 ${sk.cd}`;
      h += `<div class="g-row"><span class="g-ico">${sk.icon}</span><div class="g-info"><div class="g-name">${esc(sk.name)} ${owned ? `<b>Lv.${skillLvOf(sid)}</b>` : ""}</div><div class="g-sub">${sub}</div></div>${right}</div>`;
    });
    h += `<details class="growth-items"><summary>🎒 아이템 구매 · 사용</summary>`;
    STORY.shopItems.forEach((name) => {
      const it = STORY.items[name]; const cost = priceOf(it.price); const own = st.items[name] || 0;
      h += `<div class="g-row item"><span class="g-ico">${it.icon}</span><div class="g-info"><div class="g-name">${esc(name)} <b>×${own}</b></div><div class="g-sub">${esc(it.desc)}</div></div><div class="sr-btns">${own > 0 && it.use !== "revive" ? `<button class="use-btn" data-use="${esc(name)}" type="button">사용</button>` : ""}<button class="buy-btn" data-buy="item:${esc(name)}" type="button" ${st.coin >= cost ? "" : "disabled"}>${cost}🪙</button></div></div>`;
    });
    h += `</details></div>`;
    box.innerHTML = h;
    box.scrollTop = scTop;
  }
  function skillEffectLine(sid, lv) {
    const sk = STORY.skills[sid]; if (!sk) return "";
    if (sk.type === "attack") return `… 현재: ${Math.round(skillMultOf(sk, lv) * 100)}% 피해`;
    if (sk.type === "expose") return `… 현재: 노출 2턴 · ${Math.round(skillMultOf(sk, lv) * 100)}% 피해`;
    if (sk.type === "heal") return `… 현재: 체력 ${Math.round(skillHealPctOf(lv) * 100)}% 회복`;
    if (sk.type === "guard") return `… 현재: 다음 공격 +${Math.round(skillGuardBonusOf(lv) * 100)}%`;
    if (sk.type === "dodge") return `… 현재: 반격 ${Math.round(skillDodgeMultOf(lv) * 100)}%`;
    return "";
  }
  function applyStatBuy(k, n) { // v4.0 일괄 스탯 강화 (코인 부족 시 가능한 최대 레벨만큼)
    const aff = statBulkAffordable(k, n);
    if (aff.n <= 0) { toast("코인이 부족합니다."); return 0; }
    st.coin -= aff.cost;
    st[k] += aff.n;
    st.shopStat[k] = (st.shopStat[k] || 0) + aff.n;
    sfx("coin");
    toast(`${STORY.shop.statNames[k]} +${aff.n} (코인 -${aff.cost})${aff.n < n ? ` · 코인 부족 — 가능한 최대 ${aff.n}레벨 상승` : ""}`);
    return aff.n;
  }
  function onShopClick(e) {
    const buy = e.target.closest("[data-buy]");
    const use = e.target.closest("[data-use]");
    if (buy) {
      const [kind, key] = buy.dataset.buy.split(":");
      let ok = false;
      if (kind === "stat") { ok = applyStatBuy(key, bulkMult) > 0; }
      else if (kind === "hp") {
        const aff = barBulkAffordable("hp", bulkMult);
        if (aff.n > 0) { st.coin -= aff.cost; st.hpMax += 20 * aff.n; st.hp = clamp(st.hp + 20 * aff.n, 0, st.hpMax); st.shopHp = (st.shopHp || 0) + aff.n; ok = true; sfx("coin"); toast(`최대 체력 +${20 * aff.n} (코인 -${aff.cost})${aff.n < bulkMult ? ` · 가능한 최대 ${aff.n}단계 상승` : ""}`); }
        else toast("코인이 부족합니다.");
      } else if (kind === "san") {
        const aff = barBulkAffordable("san", bulkMult);
        if (aff.n > 0) { st.coin -= aff.cost; st.sanMax += 15 * aff.n; st.san = clamp(st.san + 15 * aff.n, 0, st.sanMax); st.shopSan = (st.shopSan || 0) + aff.n; ok = true; sfx("coin"); toast(`최대 멘탈 +${15 * aff.n} (코인 -${aff.cost})${aff.n < bulkMult ? ` · 가능한 최대 ${aff.n}단계 상승` : ""}`); }
        else toast("코인이 부족합니다.");
      }
      else if (kind === "skill") {
        const sk = STORY.skills[key]; const cost = priceOf(sk.price);
        const tierLocked = sk.tier === 2 && !(st.flags.shop_tier2 || st.sponsor === "mask" || st.flags.mask_deal);
        if (!st.skills.includes(key) && !tierLocked && st.coin >= cost) { st.coin -= cost; st.skills.push(key); if (!st.skillLv) st.skillLv = {}; st.skillLv[key] = 1; ok = true; sfx("coin"); toast(`스킬 해금 — ${sk.name} Lv.1`); }
        else if (st.coin < cost) toast("코인이 부족합니다.");
      }
      else if (kind === "skilllv") {
        const sk = STORY.skills[key]; const lv = skillLvOf(key); const maxLv = skillMaxLv();
        const step = Math.min(bulkMult, maxLv - lv);
        const aff = skillBulkAffordable(sk, lv, step, st.coin);
        if (aff.n > 0) {
          st.coin -= aff.cost; st.skillLv[key] = lv + aff.n; ok = true;
          sfx("coin"); toast(`${sk.name} Lv.${lv} → Lv.${lv + aff.n}${aff.n < step ? ` · 코인 부족 — 가능한 최대 ${aff.n}레벨 상승` : ""}`);
        } else toast("코인이 부족합니다.");
      }
      else if (kind === "item") { const it = STORY.items[key]; const cost = priceOf(it.price); if (st.coin >= cost) { st.coin -= cost; st.items[key] = (st.items[key] || 0) + 1; ok = true; sfx("coin"); toast(`구매 완료 — ${key}`); } }
      if (ok) { updateHud(); renderGrowth(); saveGame(); refreshChoicesAfterChange(); }
    } else if (use) {
      const name = use.dataset.use; const it = STORY.items[name];
      if ((st.items[name] || 0) <= 0) return;
      if (it.use === "heal") { if (st.hp >= st.hpMax) { toast("이미 체력이 가득합니다."); return; } st.items[name]--; const h = Math.round(st.hpMax * 0.4); st.hp = clamp(st.hp + h, 0, st.hpMax); sfx("heal"); toast(`체력 +${h}`); }
      else if (it.use === "san") { if (st.san >= st.sanMax) { toast("이미 멘탈이 안정적입니다."); return; } st.items[name]--; st.san = clamp(st.san + 25, 0, st.sanMax); sfx("heal"); toast("멘탈 +25"); }
      updateHud(); renderGrowth(); saveGame();
    }
  }

  /* ═════════════ v2.0 — 하단 탭 · 파티 · 기록 · 라이브 피드 · GM ═════════════ */
  function fragmentCount(s = st) {
    if (!s) return 0;
    return (STORY.pencil.fragments || []).reduce((n, f, i) => n + ((s.flags["frag_" + (i + 1)] || (s.items[f] || 0) > 0) ? 1 : 0), 0);
  }
  function pencilGradeOf(n) {
    let g = STORY.pencil.grades[0];
    for (const x of STORY.pencil.grades) if (n >= x.min) g = x;
    return g;
  }
  function tierOf(v) { let t = STORY.trustTiers[0]; for (const x of STORY.trustTiers) if (v >= x.min) t = x; return t; }
  function nextTierOf(v) { for (const x of STORY.trustTiers) if (v < x.min) return x; return null; }

  /* ── v5.0 하단 4탭 전환 (이야기 · 뽑기 · 성장 · 더보기) ── */
  function syncNav() {
    $$("#bottom-nav button").forEach((b) => b.classList.toggle("on", b.dataset.nav === activeTab));
  }
  function switchTab(tab) {
    if ((tab === "growth" || tab === "more") && !st) { toast("이야기를 시작하면 열립니다."); return; }
    if (tab === "gacha") {
      sfx("click");
      if (!st) { toast("이야기를 시작하면 열립니다."); return; }
      $$("#bottom-nav button").forEach((b) => b.classList.toggle("on", b.dataset.nav === "gacha"));
      openGacha(); return;
    }
    if (tab === "channel") { sfx("click"); openChannel(); return; }
    if (tab === "shop") tab = "growth";
    if (tab !== "story" && tab !== "growth" && tab !== "more") tab = "story";
    activeTab = tab;
    const ss = $("#story-scroll"); if (ss) ss.classList.toggle("hidden", tab !== "story");
    const cp = $("#choice-panel"); if (cp) cp.classList.toggle("hidden", tab !== "story");
    const pg = $("#panel-growth"); if (pg) pg.classList.toggle("hidden", tab !== "growth");
    const pm = $("#panel-more"); if (pm) pm.classList.toggle("hidden", tab !== "more");
    const lf = $("#live-feed"); if (lf) lf.style.display = tab === "story" ? "" : "none";
    syncNav();
    if (tab === "growth") renderGrowth();
    if (tab === "more") renderMore();
    if (tab === "story") refreshChoicesAfterChange();
  }

  /* ── ⋯ 더보기 패널 (2×3 메뉴 카드) ── */
  function renderMore() {
    if (!st) return;
    const box = $("#panel-more"); if (!box) return;
    const q = STORY.quests && STORY.quests[st.act];
    const spc = sponsorInfo(st.sponsor);
    const cards = [
      ["party", "👥", "동료·인연", "7명 카드 · 신뢰 · 인연 스토리"],
      ["channel", "🌌", "AI 성좌", "무한 소환 · 채팅 · 도감"],
      ["rank", "🏆", "랭킹", "1위 금색 닉 · 닉네임 변경"],
      ["event", "🎪", "이벤트", "돌발 이벤트 발동"],
      ["record", "📜", "엔딩·기록", "인벤 · 엔딩 7종 · 경로"],
      ["gm", "👑", "GM 모드", "무료 뽑기 · 워프 · 스탯"]
    ];
    let h = `<div class="more-wrap">
      <div class="panel-head"><b class="panel-title">⋯ 더보기</b><span class="panel-coin">🪙 ${st.coin}</span></div>
      <div class="more-quest"><span class="mq-tag">MAIN QUEST</span><span id="quest-goal">${esc((q && q.goal) || "")}</span><span id="gm-badge" class="gm-badge ${prefs.gmPass ? "" : "hidden"}">👑 GM</span></div>
      <div class="more-grid">${cards.map(([k, ico, name, sub]) => `<button class="more-card" data-more="${k}" type="button"><i>${ico}</i><b>${name}</b><small>${sub}</small></button>`).join("")}</div>`;
    if (spc) h += `<div class="more-sponsor" style="--c:${spc.color}">${spc.glyph} ${st.sponsor === "NONE_REJECTED" ? "🚫 무성좌 · 자유의 독자 — 독립 각성 버프" : `후원 계약 · ${esc(spc.name)} — ${esc(spc.contract.name)}`}</div>`;
    h += `<p class="more-foot">진행 상황은 장면마다 자동 저장됩니다 · v5.0</p></div>`;
    box.innerHTML = h;
  }
  function onMoreCard(kind) {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    if (kind === "party") openParty();
    else if (kind === "channel") openChannel();
    else if (kind === "rank") openRank();
    else if (kind === "event") {
      if (st.event) { openEventModal(); return; }
      const cd = Math.ceil(((st.nextEventAt || 0) - Date.now()) / 1000);
      if (cd > 0) { toast(`🎪 이벤트 쿨다운 — ${cd}초 후에 다시 열립니다.`); return; }
      triggerEvent(true);
      openEventModal();
    }
    else if (kind === "record") openRecord("inv");
    else if (kind === "gm") openGm();
  }

  /* ── 더보기 카드 → 모달 열기 ── */
  function openParty() {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    renderParty();
    openModal("modal-party");
  }
  function openRank() {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    renderRank();
    openModal("modal-rank");
  }
  function renderRank() {
    const box = $("#rank-body"); if (!box || !st) return;
    box.innerHTML = `<div class="record-wrap"><div class="rec-body">${recordRankHtml()}</div></div>`;
  }
  function openRecord(tab) {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    if (tab) recordTab = tab;
    renderRecord();
    openModal("modal-record");
  }
  function refreshAuxModals() {
    if (isOpen("modal-party")) renderParty();
    if (isOpen("modal-record")) renderRecord();
    if (isOpen("modal-rank")) renderRank();
    if (activeTab === "growth") renderGrowth();
    if (activeTab === "more") renderMore();
  }

  /* ── 동료·인연 패널 (파티 모달) ── */
  function renderParty() {
    if (!st) return;
    const box = $("#party-body"); if (!box) return;
    const scTop = box.scrollTop;
    let html = `<div class="party-wrap">
      <div class="party-hint">💬 대화 · 🎁 선물로 신뢰를 쌓고, 📖 인연 스토리로 각 인물의 사연을 만나 보세요. 신뢰 15 이상이면 전투에서 지원 스킬이 열립니다.</div>`;
    Object.values(STORY.companions).forEach((cp) => {
      const t = st.trust[cp.id] || 0;
      const tier = tierOf(t), nt = nextTierOf(t);
      const locked = t < cp.assist.need;
      const used = st.talk[cp.id] || 0;
      const react = partyReaction && partyReaction.cid === cp.id ? partyReaction : null;
      const bs = STORY.bondStories && STORY.bondStories[cp.id];
      const bsDone = !!(st.flags && st.flags["bondstory_" + cp.id]);
      html += `
        <article class="pc-card" style="--c:${cp.color}">
          <div class="pc-art" style="background-image:url('${cp.img}')">
            <div class="pc-art-shade"></div>
            <span class="pc-glyph">${cp.glyph}</span>
            <div class="pc-art-name"><b>${esc(cp.name)}</b><span>${esc(cp.role)}</span></div>
          </div>
          <div class="pc-body">
            <div class="pc-tags">${cp.ally ? `<span class="pc-ally-badge">✦ 인연</span>` : ""}<span class="pc-pos">${esc(cp.position || "")}</span><span class="pc-tag2">${esc(cp.tag || "")}</span><span class="pc-tier" style="--tc:${tier.color}">${tier.icon} ${esc(tier.name)}</span></div>
            <p class="pc-bio">${esc(cp.personality || "")}</p>
            <p class="pc-bg">${esc(cp.background || "")}</p>
            <div class="pc-trust">
              <div class="pc-trust-top"><span>신뢰도</span><b>${t} <small>/ 100</small></b></div>
              <div class="pc-track"><div class="pc-fill" style="width:${t}%"></div></div>
              <div class="pc-trust-foot">${nt ? `${nt.icon} 다음 단계 ‘${esc(nt.name)}’까지 ${nt.min - t}` : "✦ 최고 단계 달성 — 영혼의 공범"}</div>
            </div>
            <div class="pc-skill ${locked ? "locked" : "open"}">
              <span class="pc-skill-ico">${cp.glyph}</span>
              <div><b>${esc(cp.assist.name)} <em>${locked ? `🔒 신뢰 ${cp.assist.need}` : "지원 준비 완료"}</em></b><p>${esc(cp.assist.desc)}</p></div>
            </div>
            <p class="pc-quote">“${esc(cp.quote || cp.line)}”</p>
            ${react ? `<div class="pc-react ${react.kind}"><span class="pc-react-ava"><img src="${cp.img}" alt="" /></span><div><b>${esc(cp.name)} <em>신뢰 +${react.delta}</em></b><p>“${esc(react.text)}”</p></div></div>` : ""}
            <div class="pc-actions">
              <button class="pc-btn talk" data-talk="${cp.id}" type="button" ${used >= STORY.party.talkMax ? "disabled" : ""}>💬 대화 <small>${used}/${STORY.party.talkMax} · 신뢰 +${STORY.party.talkTrust}</small></button>
              <button class="pc-btn gift" data-gift="${cp.id}" type="button" ${st.coin < STORY.party.giftCost ? "disabled" : ""}>🎁 선물 <small>${STORY.party.giftCost}🪙 · 신뢰 +${STORY.party.giftTrust}</small></button>
            </div>
            ${bs ? `<button class="pc-btn bond ${bsDone ? "done" : ""}" data-bond="${cp.id}" type="button">📖 인연 스토리 ${bsDone ? "<small>✦ 완료 · 다시 보기</small>" : `<small>${esc(bs.title)} · ${bs.stages.length}장</small>`}</button>` : ""}
            <p class="pc-likes">🎀 좋아하는 것 · ${esc(cp.likes || "")}</p>
          </div>
        </article>`;
    });
    html += `</div>`;
    box.innerHTML = html;
    box.scrollTop = scTop;
  }

  function partyAction(kind, cid) {
    if (!st) return;
    const cp = STORY.companions[cid];
    if (!cp) return;
    let before = 0, after = 0;
    if (kind === "talk") {
      const used = st.talk[cid] || 0;
      if (used >= STORY.party.talkMax) { toast(`${cp.name} — 지금은 할 이야기가 다 떨어졌어요. 선물을 건네보세요.`); return; }
      st.talk[cid] = used + 1;
      before = st.trust[cid]; after = clamp(before + STORY.party.talkTrust, 0, 100);
      st.trust[cid] = after;
      partyReaction = { cid, kind, text: pick(cp.talk), delta: after - before };
      sfx("click");
    } else if (kind === "gift") {
      if (st.coin < STORY.party.giftCost) { toast("코인이 부족합니다."); return; }
      st.coin -= STORY.party.giftCost;
      before = st.trust[cid]; after = clamp(before + STORY.party.giftTrust, 0, 100);
      st.trust[cid] = after;
      partyReaction = { cid, kind, text: pick(cp.gift), delta: after - before };
      sfx("coin");
    } else return;
    const t0 = tierOf(before), t1 = tierOf(after);
    toast(`${cp.glyph} ${cp.name} 신뢰 +${partyReaction.delta}${t1.name !== t0.name ? ` · “${t1.name}” 승급!` : ""}`);
    if (t1.name !== t0.name) setTimeout(() => toast(`✦ ${cp.name} — 신뢰 단계 상승: ${t1.name}`), 700);
    if (after > before) noteTrustForQuest(cid, after - before);
    if (kind === "gift") checkQuest("gift");
    if (kind === "talk") checkQuest("talk");
    if (t1.name !== t0.name && AI) setTimeout(() => pushAiFeed("trust"), 500);
    updateHud(); renderParty(); saveGame();
  }

  /* ── 기록 패널 ── */
  function renderRecord() {
    if (!st) return;
    const box = $("#record-body"); if (!box) return;
    if (recordTab === "rank") recordTab = "inv"; // v5.0 — 랭킹은 더보기 카드에서 단독 모달로 열린다
    const tabs = [["inv", "🎒 인벤"], ["ending", "🏆 엔딩"], ["flag", "🚩 플래그"], ["route", "🗺️ 경로"]];
    let inner = "";
    if (recordTab === "inv") inner = recordInventoryHtml();
    else if (recordTab === "ending") inner = recordEndingHtml();
    else if (recordTab === "flag") inner = recordFlagHtml();
    else inner = recordRouteHtml();
    box.innerHTML = `<div class="record-wrap"><div class="rec-tabs">${tabs.map(([k, l]) => `<button data-rectab="${k}" class="${recordTab === k ? "on" : ""}" type="button">${l}</button>`).join("")}</div><div class="rec-body">${inner}</div></div>`;
  }
  function recordInventoryHtml() {
    const frags = fragmentCount(); const pg = pencilGradeOf(frags);
    let h = `<div class="inv-pencil" style="--c:${pg.color}">
      <div class="inv-pencil-art"><span>✏️</span></div>
      <div class="inv-pencil-body">
        <div class="inv-pencil-top"><b>${esc(pg.label)}</b><span class="inv-grade">${esc(pg.grade)}</span></div>
        <div class="inv-pencil-sub">${esc(STORY.pencil.name)} · 각본 파편 ${frags}/3</div>
        <p>${esc(pg.desc)}</p>
        <div class="inv-frags">${STORY.pencil.fragments.map((f, i) => `<span class="inv-frag ${frags > i ? "on" : ""}">파편 ${["Ⅰ", "Ⅱ", "Ⅲ"][i]}</span>`).join("")}</div>
      </div>
    </div>`;
    h += `<div class="rec-sec">🧰 아이템 · 사용</div>`;
    STORY.shopItems.forEach((name) => {
      const it = STORY.items[name]; const own = st.items[name] || 0;
      h += `<div class="inv-row"><span class="inv-ico">${it.icon}</span><div class="inv-info"><b>${esc(name)} <small>×${own}</small></b><p>${esc(it.desc)}</p></div>`;
      h += it.use === "revive" ? `<span class="inv-passive">전투 중 자동</span>` : `<button class="use-btn" data-use-item="${esc(name)}" type="button" ${own > 0 ? "" : "disabled"}>사용</button>`;
      h += `</div>`;
    });
    const specials = Object.keys(st.items).filter((n) => !STORY.items[n] && (st.items[n] || 0) > 0);
    if (specials.length) {
      h += `<div class="rec-sec">🔮 특수 유물</div>`;
      specials.forEach((n) => {
        const r = STORY.relics[n] || { icon: "✦", desc: "" };
        h += `<div class="inv-row relic"><span class="inv-ico">${r.icon}</span><div class="inv-info"><b>${esc(n)} <small>×${st.items[n]}</small></b><p>${esc(r.desc)}</p></div></div>`;
      });
    }
    h += `<div class="rec-sec">📊 현재 스탯</div><div class="inv-stats"><span>💪 근력 <b>${st.str}</b></span><span>🌀 민첩 <b>${st.agi}</b></span><span>📚 지식 <b>${st.know}</b></span><span>👁️ 통찰 <b>${st.insight}</b></span><span>❤️ HP <b>${st.hp}/${st.hpMax}</b></span><span>🧠 SAN <b>${st.san}/${st.sanMax}</b></span></div>`;
    /* v4.0 — 무성좌 버프 · 뽑기 유물 · 스킬 레벨 */
    if (isRejected()) h += `<div class="inv-buff reject"><b>🚫 무성좌 · 독립 각성 버프</b><span>전투 피해 +20% · 멘탈 저항 +20%(SAN 감소 -20%) · 돌발 이벤트 보상 +20%</span></div>`;
    if (st.eventBuff && st.eventBuff.kind === "fever" && Date.now() < st.eventBuff.until) { const left = Math.ceil((st.eventBuff.until - Date.now()) / 1000); h += `<div class="inv-buff fever"><b>🔥 피버타임 — 획득 코인 2배</b><span>남은 시간 ${left}초</span></div>`; }
    const relicIds = Object.keys(st.relics || {}).filter((id) => st.relics[id] && st.relics[id].n > 0);
    if (relicIds.length) {
      h += `<div class="rec-sec">🔮 뽑기 유물 <small>장착 ${ownedEquippedCount()} / ${STORY.gacha.maxEquipRelics}</small></div>`;
      relicIds.forEach((id) => {
        const r = relicDef(id); if (!r) return;
        const g = gachaGradeById(r.grade); const rec = st.relics[id];
        h += `<div class="inv-row relic"><span class="inv-ico">${r.icon}</span><div class="inv-info"><b>${esc(r.name)} <small style="color:${g.color}">${g.name}</small> ×${rec.n}</b><p>${esc(r.desc)}</p></div>${rec.eq ? `<span class="inv-passive">장착 중</span>` : `<span class="inv-off">미장착</span>`}</div>`;
      });
    }
    const skIds = (st.skills || []).slice();
    if (skIds.length) {
      h += `<div class="rec-sec">⚔️ 문장 스킬 레벨</div><div class="inv-skills">${skIds.map((sid) => { const sk = STORY.skills[sid]; return sk ? `<span class="inv-skill">${sk.icon} ${esc(sk.name)} <b>Lv.${skillLvOf(sid)}</b></span>` : ""; }).join("")}</div>`;
    }
    return h;
  }
  function recordEndingHtml() {
    const found = STORY.endingOrder.filter((id) => archive.endings[id]).length;
    let h = `<div class="rec-prog"><b>${found}</b> / ${TOTAL_ENDINGS} 엔딩 발견 · ${archive.runs || 0}회차</div><div class="rec-egrid">`;
    STORY.endingOrder.forEach((id) => {
      const e = STORY.endings[id]; const got = archive.endings[id];
      h += `<div class="rec-ecard ${got ? "got" : "locked"}" style="--c:${e.color}"><div class="rec-ecard-img" style="background-image:url('${e.img}')"></div><div><b>${got ? esc(e.name) : "？？？"}</b><span>${esc(got ? e.type : "힌트 — " + e.hint)}</span></div></div>`;
    });
    h += `</div><button class="btn ghost wide" id="rec-open-archive" type="button">🏆 엔딩 도감 · 각본 지도 전체 화면</button>`;
    return h;
  }
  function recordFlagHtml() {
    const keys = Object.keys(st.flags || {}).filter((k) => st.flags[k]);
    let h = `<div class="rec-prog">방문한 장면 <b>${Object.keys(st.visited || {}).length}</b> · 선택 플래그 <b>${keys.length}</b> · 처치 <b>${st.kills || 0}</b></div>`;
    if (!keys.length) h += `<div class="rec-empty">아직 기록된 선택이 없습니다.</div>`;
    else h += `<div class="flag-grid">${keys.map((k) => `<span class="flag-chip">${esc((STORY.flagLabels && STORY.flagLabels[k]) || k)}</span>`).join("")}</div>`;
    return h;
  }
  function recordRouteHtml() {
    let h = `<div class="rec-prog">각본 경로 지도 · 열람한 막 ${Object.keys(archive.actsSeen || {}).length} / 5</div><div class="route-map">`;
    STORY.routeMap.forEach((rm) => {
      const seen = !!archive.actsSeen[rm.act];
      h += `<div class="rm-act ${seen ? "seen" : ""}"><div class="rm-head"><span class="rm-no">ACT ${rm.act}</span><b>${esc(rm.title)}</b>${seen ? '<span class="rm-seen">열람</span>' : '<span class="rm-unseen">미열람</span>'}</div><div class="rm-nodes">${rm.nodes.map((n) => `<span class="rm-node">${esc(n)}</span>`).join("<i>›</i>")}</div></div>`;
    });
    h += `</div>`;
    return h;
  }

  /* ── v4.0 랭킹 서브뷰 ── */
  function recordRankHtml() {
    const { rows, key } = computeRank();
    const me = rows.find((r) => r.isUser);
    const filters = [["all", "🏆 종합 랭킹"], ["stars", "📡 성좌 수집"], ["coin", "🪙 코인 부자"]];
    const metricOf = (r) => key === "stars" ? `성좌 ${r.stars}명` : key === "coin" ? `🪙 ${Number(r.coin).toLocaleString()}` : `⚔️ ${Number(r.power).toLocaleString()}`;
    let h = `<div class="rank-note">🏆 <b>기기 내 로컬 시뮬레이션 랭킹</b> — 온라인 서버가 아닌 이 기기에서 계산되는 가상 순위입니다. AI 라이벌 독자 ${STORY.ranking.length}명 + 나</div>`;
    h += `<div class="rank-filters">${filters.map(([k, l]) => `<button data-rankfilter="${k}" class="${rankFilter === k ? "on" : ""}" type="button">${l}</button>`).join("")}</div>`;
    h += `<div class="rank-me-card ${me.rank === 1 ? "first" : ""}">
      <div class="rmc-top">${me.rank === 1 ? "👑 " : ""}<b>내 순위</b><span class="rmc-rank">${me.rank}위 / ${rows.length}명</span></div>
      <div class="rmc-nick ${me.rank === 1 ? "gold" : ""}">${me.rank === 1 ? "👑 " : ""}${esc(me.nick)}</div>
      <div class="rmc-score">${key === "power" ? `종합 전투력 <b>${me.power.toLocaleString()}</b>` : key === "stars" ? `발견 성좌 <b>${me.stars}</b>명` : `보유 코인 <b>${me.coin.toLocaleString()}</b>`}</div>
      <div class="rmc-formula">${esc(STORY.rankingFormula)}<br />스탯 ${me.statSum}×10 + 스킬 Lv ${me.skillSum}×25 + ⌊${me.coin}÷10⌋ + 성좌 ${me.stars}×120 + 엔딩 ${me.endings}×400 + 유물 ${me.relicPts} = <b>${me.power.toLocaleString()}</b></div>
      <div class="rank-nick-edit"><input id="rank-nick-input" type="text" maxlength="12" value="${esc(me.nick)}" placeholder="닉네임 (최대 12자)" autocomplete="off" /><button id="rank-nick-save" type="button">닉네임 저장</button></div>
    </div>`;
    h += `<div class="rank-list">` + rows.map((r) => {
      const isFirst = r.rank === 1;
      return `<div class="rank-row ${r.isUser ? "me" : ""} ${isFirst ? "rank1" : ""}" style="--c:${r.color || "#ffd479"}">
        <span class="rk-no">${isFirst ? "👑" : r.rank}</span>
        <span class="rk-glyph">${r.glyph || "✦"}</span>
        <div class="rk-body"><div class="rk-nick ${isFirst ? "gold" : ""}">${esc(r.nick)}${r.isUser ? ` <em class="rk-me-tag">나</em>` : ""}</div><small class="rk-title">${esc(r.title || "")}</small></div>
        <span class="rk-metric">${metricOf(r)}</span>
      </div>`;
    }).join("") + `</div>`;
    h += `<div class="rank-foot">종합 전투력 = 스탯 합계×10 + 스킬 Lv 합×25 + ⌊코인÷10⌋ + 발견 성좌×120 + 엔딩×400 + 유물 등급 점수 · 라이벌 점수는 매분 미세하게 변동합니다.</div>`;
    return h;
  }
  function useItemOutside(name) {
    if (!st) return;
    const it = STORY.items[name];
    if (!it || (st.items[name] || 0) <= 0) return;
    if (it.use === "heal") {
      if (st.hp >= st.hpMax) { toast("이미 체력이 가득합니다."); return; }
      st.items[name]--; const h = Math.round(st.hpMax * 0.4); st.hp = clamp(st.hp + h, 0, st.hpMax); sfx("heal"); toast(`🧰 체력 +${h}`);
    } else if (it.use === "san") {
      if (st.san >= st.sanMax) { toast("이미 멘탈이 안정적입니다."); return; }
      st.items[name]--; st.san = clamp(st.san + 25, 0, st.sanMax); sfx("heal"); toast("💊 멘탈 +25");
    } else return;
    updateHud(); renderRecord(); saveGame();
  }

  /* ── 성좌 라이브 방송 피드 ── */
  function pushFeed(container, item) {
    if (!container) return;
    while (container.children.length >= 3) container.removeChild(container.firstChild);
    const d = el("div", "feed-item");
    d.style.setProperty("--c", item.color || "#b07cff");
    d.innerHTML = `<span class="feed-ico">${item.glyph || "✦"}</span><span class="feed-body"><b>${esc(item.name)}</b> ${esc(item.text)}</span>`;
    container.appendChild(d);
    setTimeout(() => d.classList.add("out"), 4200);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 4900);
  }
  function randomFeedItem() {
    const r = Math.random();
    if (r < 0.24) {
      const id = pick(Object.keys(STORY.liveFeed.stars));
      const c = STORY.constellations[id];
      return { name: c.name, glyph: c.glyph, color: c.color, text: pick(STORY.liveFeed.stars[id]) };
    }
    if (r < 0.72 && AI && st) {
      const it = aiFeedItem("choice");
      if (it) return it;
    }
    if (r < 0.9) {
      const a = pick(STORY.liveFeed.anon);
      return { name: a.name, glyph: "✦", color: a.color, text: a.text };
    }
    return { name: "성좌 채널", glyph: "📡", color: "#ffd479", text: pick(STORY.liveFeed.combat) };
  }
  function liveFeedBurst(n) {
    const box = $("#live-feed");
    if (!box || activeTab !== "story") return;
    for (let i = 0; i < (n || 1); i++) setTimeout(() => pushFeed(box, randomFeedItem()), 400 + i * 1100);
  }
  function cbFeedBurst(n) {
    const box = $("#cb-live-feed");
    for (let i = 0; i < (n || 1); i++) setTimeout(() => { if (combat) pushFeed(box, randomFeedItem()); }, 350 + i * 900);
  }

  /* ── v2.0 GM 컨트롤 패널 ── */
  function openGm() { sfx("click"); renderGm(); openModal("modal-gm"); }
  function renderGm() {
    const body = $("#gm-body"); if (!body) return;
    const pass = !!prefs.gmPass;
    const free = !!prefs.gmFreeGacha;
    const bm = bulkMult >= 1000 ? "1,000" : bulkMult;
    const stLine = st ? `진행 중 · 코인 🪙 ${st.coin} · ${STORY.acts[(st.act || 1) - 1].sub} ${STORY.acts[(st.act || 1) - 1].name}` : "진행 중인 이야기가 없습니다 (기능을 누르면 자동으로 시작됩니다).";
    body.innerHTML = `
      <div class="gm-top">
        <div class="gm-pass ${pass ? "on" : ""}">
          <div class="gm-pass-ico">👑</div>
          <div class="gm-pass-txt"><b>GM 프리패스</b><span>모든 잠긴 선택지의 조건(스탯·신뢰·코인·파편·플래그)을 무시하고 즉시 선택할 수 있습니다.</span></div>
          <button id="gm-pass-toggle" class="gm-switch ${pass ? "on" : ""}" type="button">${pass ? "ON" : "OFF"}</button>
        </div>
        <div class="gm-pass ${free ? "on" : ""}">
          <div class="gm-pass-ico">🎰</div>
          <div class="gm-pass-txt"><b>GM 무료 무한뽑기</b><span>뽑기(1/10/30/100/300회)를 코인 소모 없이 무제한으로 실행합니다.</span></div>
          <button id="gm-free-gacha-toggle" class="gm-switch ${free ? "on" : ""}" type="button">${free ? "ON" : "OFF"}</button>
        </div>
        <p class="gm-note">로컬 전용 — 결제·외부 전송 없이 이 기기에서만 동작합니다.<br />${esc(stLine)}</p>
      </div>
      <div class="gm-sec">💰 재화 · 회복</div>
      <div class="gm-grid">
        <button data-gm="coin" type="button">🪙 코인 +99,999</button>
        <button data-gm="heal" type="button">❤️ HP·SAN 100% 회복</button>
        <button data-gm="stats" type="button">📊 4대 스탯 +10</button>
        <button data-gm="maxbar" type="button">💗 최대 HP·SAN +50</button>
      </div>
      <div class="gm-sec">⚡ 레벨 · 스탯 · 스킬 일괄 강화 <small>배율을 고르고 한 번에</small></div>
      ${multButtonsHtml()}
      <div class="gm-grid">
        <button data-gm="statbulk" type="button">📊 4대 스탯 +${bm}</button>
        <button data-gm="skilllvbulk" type="button">⚔️ 보유 스킬 Lv +${bm}</button>
        <button data-gm="maxbarbulk" type="button">💗 최대 HP·SAN +${(bulkMult * 10).toLocaleString()}</button>
        <button data-gm="trustbulk" type="button">🤝 전 동료 신뢰 +${bm}</button>
      </div>
      <div class="gm-sec">🎪 돌발 이벤트</div>
      <div class="gm-grid">
        <button data-gm="event" type="button">🎪 이벤트 즉시 발동</button>
        <button data-gm="eventclear" type="button">🧹 활성 이벤트 · 피버 해제</button>
      </div>
      <div class="gm-sec">🤝 동료</div>
      <div class="gm-grid">
        <button data-gm="trust30" type="button">🤝 전 동료 신뢰도 +30</button>
        <button data-gm="trust100" type="button">💞 전 동료 신뢰도 100 (MAX)</button>
      </div>
      <div class="gm-sec">📜 진행 · 아이템</div>
      <div class="gm-grid">
        <button data-gm="frags" type="button">📜 각본 파편 3장 즉시 획득</button>
        <button data-gm="skills" type="button">✨ 전 스킬 해금 (Lv.1)</button>
        <button data-gm="items" type="button">🎒 응급키트·안정제·여분의 페이지 +5</button>
      </div>
      <div class="gm-sec">⚡ 장면 워프</div>
      <div class="gm-warp">
        <select id="gm-warp-select" aria-label="장면 선택">${STORY.gmWarp.map((g) => `<optgroup label="${esc(g.group)}">${g.items.map((it) => `<option value="${it.id}">${esc(it.label)}</option>`).join("")}</optgroup>`).join("")}</select>
        <button id="gm-warp-go" class="btn primary small" type="button">워프 ▸</button>
      </div>
      <div class="gm-sec">🏆 엔딩 도감 프리뷰 <small>도감에는 기록되지 않음</small></div>
      <div class="gm-endings">${STORY.endingOrder.map((id) => { const e = STORY.endings[id]; return `<button data-gm-ending="${id}" style="--c:${e.color}" type="button"><span>${String(e.no).padStart(2, "0")}</span><b>${esc(e.name)}</b><small>${esc(e.type)}</small></button>`; }).join("")}</div>
      <div class="gm-sec danger">⚠️ 위험 구역</div>
      <button class="gm-reset" data-gm="reset" type="button">🧹 완전 초기화 — 저장·엔딩 도감·설정 전체 삭제</button>`;
  }
  function ensureState() {
    archive = loadArchive();
    if (st) return;
    const s = readSave();
    if (s) { st = s; lastAct = s.act; }
    else { st = newState(); archive.runs = (archive.runs || 0) + 1; saveArchive(); lastAct = 0; }
    renderScene(s ? s.scene : STORY.meta.startScene);
  }
  function gmAction(a) {
    if (a === "reset") {
      uiConfirm("완전 초기화", "저장된 진행·엔딩 도감·설정이 모두 삭제됩니다. 되돌릴 수 없습니다.", "초기화", () => { fullReset(); });
      return;
    }
    ensureState();
    switch (a) {
      case "coin": st.coin += 99999; toast("👑 🪙 코인 +99,999"); break;
      case "heal": st.hp = st.hpMax; st.san = st.sanMax; toast("👑 ❤️ HP·SAN 100% 회복"); break;
      case "stats": ["str", "agi", "know", "insight"].forEach((k) => { st[k] += 10; }); toast("👑 📊 4대 스탯 +10"); break;
      case "maxbar": st.hpMax += 50; st.sanMax += 50; st.hp = clamp(st.hp + 50, 0, st.hpMax); st.san = clamp(st.san + 50, 0, st.sanMax); toast("👑 💗 최대 HP·SAN +50"); break;
      case "trust30": Object.keys(st.trust).forEach((c) => { st.trust[c] = clamp(st.trust[c] + 30, 0, 100); }); toast("👑 🤝 전 동료 신뢰도 +30"); break;
      case "trust100": Object.keys(st.trust).forEach((c) => { st.trust[c] = 100; }); toast("👑 💞 전 동료 신뢰도 MAX"); break;
      case "frags": st.flags.frag_1 = st.flags.frag_2 = st.flags.frag_3 = true; ["각본 파편 Ⅰ", "각본 파편 Ⅱ", "각본 파편 Ⅲ"].forEach((n) => { st.items[n] = Math.max(st.items[n] || 0, 1); }); toast("👑 📜 각본 파편 3장 획득 — 교정연필 진화!"); break;
      case "skills": Object.keys(STORY.skills).forEach((s) => { if (!st.skills.includes(s)) st.skills.push(s); if (!st.skillLv) st.skillLv = {}; if (!st.skillLv[s]) st.skillLv[s] = 1; }); toast("👑 ✨ 전 스킬 해금 (Lv.1)"); break;
      case "items": ["응급키트", "안정제", "여분의 페이지"].forEach((n) => { st.items[n] = (st.items[n] || 0) + 5; }); toast("👑 🎒 아이템 +5개씩"); break;
      /* v4.0 — 일괄 레벨/스탯/스킬 강화 + 이벤트 */
      case "statbulk": ["str", "agi", "know", "insight"].forEach((k) => { st[k] += bulkMult; }); toast(`👑 📊 4대 스탯 +${bulkMult}`); break;
      case "skilllvbulk": (st.skills || []).forEach((sid) => { if (!st.skillLv) st.skillLv = {}; st.skillLv[sid] = Math.min(skillMaxLv(), (st.skillLv[sid] || 1) + bulkMult); }); toast(`👑 ⚔️ 보유 스킬 Lv +${bulkMult}`); break;
      case "maxbarbulk": { const d = bulkMult * 10; st.hpMax += d; st.sanMax += d; st.hp = clamp(st.hp + d, 0, st.hpMax); st.san = clamp(st.san + d, 0, st.sanMax); toast(`👑 💗 최대 HP·SAN +${d.toLocaleString()}`); break; }
      case "trustbulk": Object.keys(st.trust).forEach((c) => { st.trust[c] = clamp(st.trust[c] + bulkMult, 0, 100); }); toast(`👑 🤝 전 동료 신뢰 +${bulkMult}`); break;
      case "event": triggerEvent(true); break;
      case "eventclear": st.event = null; st.eventBuff = null; updateEventBanner(); saveGame(); toast("👑 활성 이벤트·피버 해제"); break;
      default: return;
    }
    sfx("coin"); updateHud(); refreshChoicesAfterChange(); saveGame(); renderGm();
    refreshAuxModals();
    if (combat && !combat.over) { renderCombatParty(); renderCombatActions(); updateCombatUi(); }
    if (AI) setTimeout(() => pushAiFeed("gm"), 400);
  }
  function gmWarpTo(id) {
    if (!STORY.scenes[id]) { toast("없는 장면입니다: " + id); return; }
    if (!st) { archive = loadArchive(); st = newState(); }
    closeModal("modal-gm");
    if (combat) closeCombat();
    activeTab = "story"; switchTab("story");
    lastAct = 0;
    renderScene(id);
    toast("👑 GM 워프 — " + (STORY.scenes[id].title || id));
    sfx("star");
  }
  function previewEnding(id) {
    if (!st) { archive = loadArchive(); st = newState(); }
    previewFrom = $("#screen-game").classList.contains("active") ? "screen-game" : "screen-title";
    closeModal("modal-gm");
    showEnding(id, null, { preview: true });
    toast("👑 GM 엔딩 프리뷰 — 도감에는 기록되지 않습니다");
  }
  function fullReset() {
    try { localStorage.removeItem(LS_SAVE); localStorage.removeItem(LS_ARCH); localStorage.removeItem(LS_PREFS); } catch (e) {}
    try { if (AI) AI.resetCodex(); } catch (e) {}
    st = null; archive = { endings: {}, runs: 0, actsSeen: {} }; prefs = { bgm: true, gmPass: false, gmFreeGacha: false }; hasSave = false;
    partyReaction = null; activeTab = "story"; recordTab = "inv"; bondState = null; channelFilter = "all";
    rankFilter = "all"; gachaTab = "relic"; gachaLast = null; bulkMult = 1;
    updateEventBanner();
    closeAllModals();
    if (combat) closeCombat();
    goTitle(); updateBgmButtons(); document.body.classList.remove("gm-pass-on");
    toast("🧹 완전 초기화 완료");
  }
  function applyGmUi() {
    updateHud();
    if (st && !combat) refreshChoicesAfterChange();
    refreshAuxModals();
  }

  /* ───────────── 전투 ───────────── */
  function cbLog(text, cls) {
    const box = $("#cb-log");
    const d = el("div", "cb-line " + (cls || ""), esc(text));
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    while (box.children.length > 40) box.removeChild(box.firstChild);
  }
  function floatNum(text, crit) {
    const box = $("#cb-floaters");
    const d = el("div", "floater" + (crit ? " crit" : ""), text);
    d.style.left = (35 + Math.random() * 30) + "%";
    box.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }
  function enemyFx(kind) {
    const img = $("#cb-enemy-img");
    img.classList.remove("fx-hit", "fx-crit");
    void img.offsetWidth;
    img.classList.add(kind === "crit" ? "fx-crit" : "fx-hit");
    if (kind === "crit") { $("#combat-layer").classList.add("shake"); setTimeout(() => $("#combat-layer").classList.remove("shake"), 320); }
    setTimeout(() => img.classList.remove("fx-hit", "fx-crit"), 420);
  }
  function playerFx() {
    const card = $("#cb-player-card");
    card.classList.remove("fx-hurt"); void card.offsetWidth; card.classList.add("fx-hurt");
    setTimeout(() => card.classList.remove("fx-hurt"), 400);
  }

  function startCombat(enemyId) {
    const def = STORY.enemies[enemyId];
    if (!def) { console.error("[last-reader] missing enemy:", enemyId); return; }
    let hpMult = 1, atkDelta = 0; const notes = [];
    (def.mods || []).forEach((m) => { if (st.flags[m.flag]) { if (m.hpMult) hpMult *= m.hpMult; if (m.atkDelta) atkDelta += m.atkDelta; if (m.note) notes.push(m.note); } });
    const ehpMax = Math.max(1, Math.round(def.hp * hpMult));
    combat = {
      def, id: enemyId, ehp: ehpMax, ehpMax, eatk: def.atk + atkDelta, edef: def.def,
      turn: 1, cds: {}, usedComp: {}, exposed: 0, stun: 0, guard: false, dodgeNext: false,
      atkBonus: 0, atkDownTurns: 0, busy: false, phased: false, revived: false, over: false
    };
    $("#combat-layer").classList.remove("hidden");
    $("#combat-layer").style.setProperty("--ec", def.color || "#ff7a4d");
    document.body.classList.add("in-combat");
    $("#cb-enemy-name").textContent = def.name;
    $("#cb-enemy-title").textContent = def.title || "";
    $("#cb-enemy-img").src = def.img;
    $("#cb-enemy-img").alt = def.name;
    $("#cb-enemy-img").style.objectPosition = def.pos || "center 26%";
    $("#cb-log").innerHTML = "";
    $("#cb-floaters").innerHTML = "";
    const cbf = $("#cb-live-feed"); if (cbf) cbf.innerHTML = "";
    audio.play("battle");
    cbLog("── " + def.intro, "sys");
    notes.forEach((n) => cbLog("▲ " + n, "buff"));
    cbLog(`—— 전투 시작 — ${def.name} (HP ${ehpMax} · 공격 ${combat.eatk}) ——`, "turn");
    renderCombatParty();
    updateCombatUi();
    cbFeedBurst(1);
  }
  function renderCombatParty() {
    const box = $("#cb-party-strip"); if (!box || !st) return;
    box.innerHTML = "";
    Object.values(STORY.companions).forEach((cp) => {
      const locked = (st.trust[cp.id] || 0) < cp.assist.need;
      const d = el("div", "cb-mini" + (locked ? " locked" : ""));
      d.style.setProperty("--c", cp.color);
      d.title = `${cp.name} · 신뢰 ${st.trust[cp.id] || 0}${locked ? " · 지원 잠금" : " · 지원 준비"}`;
      d.innerHTML = `<img src="${cp.img}" alt="${esc(cp.name)}" />`;
      box.appendChild(d);
    });
  }
  function closeCombat() {
    $("#combat-layer").classList.add("hidden");
    document.body.classList.remove("in-combat");
    combat = null;
    audio.play("main");
  }

  function updateCombatUi() {
    if (!combat) return;
    const c = combat;
    $("#cb-enemy-fill").style.width = Math.round((c.ehp / c.ehpMax) * 100) + "%";
    $("#cb-enemy-hp").textContent = `${c.ehp} / ${c.ehpMax}`;
    $("#cb-player-hp-fill").style.width = Math.round((st.hp / st.hpMax) * 100) + "%";
    $("#cb-player-hp-text").textContent = `${st.hp}/${st.hpMax}`;
    $("#cb-player-san-fill").style.width = Math.round((st.san / st.sanMax) * 100) + "%";
    $("#cb-player-san-text").textContent = `${st.san}/${st.sanMax}`;
    // 상태 칩
    const chips = [];
    if (c.exposed > 0) chips.push(`🎯 약점 노출 ${c.exposed}턴`);    if (c.stun > 0) chips.push(`💫 기절 ${c.stun}턴`);
    if (c.atkDownTurns > 0) chips.push(`⬇️ 적 공격 -30% ${c.atkDownTurns}턴`);
    if (c.guard) chips.push("🛡️ 방어 태세");
    if (c.dodgeNext) chips.push("🎭 회피 태세");
    if (c.atkBonus > 0) chips.push("⚡ 다음 공격 +25%");
    if (c.phased) chips.push("🔥 각본가 격노");
    /* v4.0 — 무성좌 독립 각성 · 피버타임 상태 칩 */
    if (isRejected()) chips.push("🚫 무성좌 각성 · 피해 +20%");
    if (st.eventBuff && st.eventBuff.kind === "fever" && Date.now() < st.eventBuff.until) chips.push("🔥 피버타임 · 코인 2배");
    const sb = $("#cb-status"); sb.innerHTML = chips.map((t) => `<span class="cb-chip">${esc(t)}</span>`).join("");
    if (!c.over) renderCombatActions();
  }

  function mkAct(icon, name, sub, color, ava) {
    const b = el("button", "cb-act");
    if (color) b.style.setProperty("--ac", color);
    const lead = ava ? `<span class="cb-act-ava"><img src="${ava}" alt="" /></span>` : `<span class="cb-act-ico">${icon}</span>`;
    b.innerHTML = `${lead}<span class="cb-act-body"><span class="cb-act-name">${esc(name)}</span><span class="cb-act-sub">${esc(sub)}</span></span>`;
    return b;
  }
  function renderCombatActions() {
    const box = $("#cb-actions"); box.innerHTML = "";
    const c = combat;
    box.appendChild(el("div", "act-label", "— 공격 · 스킬 —"));
    const row1 = el("div", "act-row");
    const bAtk = mkAct("⚔️", "기본 공격", `${Math.round((8 + st.str * 2))} 위력${isRejected() ? " · +20%" : ""}`, "#ff8a4c");
    bAtk.classList.add("cb-act-basic");
    bAtk.onclick = () => actBasic();
    row1.appendChild(bAtk);
    st.skills.forEach((sid) => {
      const sk = STORY.skills[sid]; const cd = c.cds[sid] || 0; const lv = skillLvOf(sid);
      const sub = cd > 0 ? `쿨다운 ${cd}`
        : sk.type === "attack" ? `${Math.round(skillMultOf(sk, lv) * 100)}% 피해 · Lv.${lv}`
        : sk.type === "heal" ? `체력 ${Math.round(skillHealPctOf(lv) * 100)}% 회복 · Lv.${lv}`
        : sk.type === "guard" ? `피해 -65% · 다음 공격 +${Math.round(skillGuardBonusOf(lv) * 100)}%`
        : sk.type === "dodge" ? `회피 + 반격 ${Math.round(skillDodgeMultOf(lv) * 100)}%`
        : sk.type === "expose" ? `노출 2턴 · ${Math.round(skillMultOf(sk, lv) * 100)}% 피해`
        : "보조";
      const b = mkAct(sk.icon, sk.name, sub);
      if (cd > 0) b.disabled = true;
      b.onclick = () => actSkill(sid);
      row1.appendChild(b);
    });
    box.appendChild(row1);
    // 동료
    const compIds = Object.keys(STORY.companions).filter((cid) => st.trust[cid] >= STORY.companions[cid].assist.need);
    if (compIds.length) {
      box.appendChild(el("div", "act-label", "— 동료 지원 (전투당 1회) —"));
      const row2 = el("div", "act-row");
      compIds.forEach((cid) => {
        const cp = STORY.companions[cid]; const used = !!c.usedComp[cid];
        const b = mkAct(cp.glyph, cp.assist.name, used ? "사용됨" : `${cp.name} · 신뢰 ${st.trust[cid]}`, cp.color, cp.img);
        b.disabled = used || c.busy;
        b.onclick = () => actCompanion(cid);
        row2.appendChild(b);
      });
      box.appendChild(row2);
    }
    // 아이템
    const items = Object.keys(st.items).filter((n) => st.items[n] > 0 && STORY.items[n] && (STORY.items[n].use === "heal" || STORY.items[n].use === "san"));
    if (items.length) {
      box.appendChild(el("div", "act-label", "— 아이템 —"));
      const row3 = el("div", "act-row");
      items.forEach((n) => {
        const it = STORY.items[n];
        const b = mkAct(it.icon, n, `×${st.items[n]}`);
        b.onclick = () => actItem(n);
        row3.appendChild(b);
      });
      box.appendChild(row3);
    }
  }

  function playerDamage(mult, pierce) {
    let base = 8 + st.str * 2;
    const critChance = 0.04 + st.agi * 0.004 + st.insight * 0.002 + (st.sponsor === "night" ? 0.10 : 0);
    const crit = Math.random() < critChance;
    let dmg = base * (mult || 1) * (0.9 + Math.random() * 0.2);
    if (crit) dmg *= 1.6;
    if (st.sponsor === "judge") dmg *= 1.12;
    if (isRejected()) dmg *= 1.20; // v4.0 무성좌 — 독립 각성: 전투 피해 +20%
    if (combat.atkBonus > 0) { dmg *= (1 + combat.atkBonus); combat.atkBonus = 0; }
    if (combat.exposed > 0) dmg *= 1.6;
    const effDef = combat.edef * (1 - (pierce || 0));
    dmg = Math.max(1, Math.round(dmg - effDef));
    return { dmg, crit };
  }
  function hitEnemy(dmg, crit, label) {
    const c = combat;
    c.ehp = Math.max(0, c.ehp - dmg);
    cbLog(`⚔ ${label} — ${c.def.name}에게 ${dmg} 피해${crit ? "! (치명타)" : ""}`, crit ? "crit" : "dmg");
    floatNum(String(dmg) + (crit ? "!" : ""), crit);
    enemyFx(crit ? "crit" : "hit");
    sfx(crit ? "crit" : "hit");
    updateCombatUi();
    const d = c.def;
    if (crit) pushFeed($("#cb-live-feed"), randomFeedItem());
    if (d.phaseAt && !c.phased && c.ehp > 0 && c.ehp <= Math.round(c.ehpMax * d.phaseAt)) {
      c.phased = true; c.eatk += d.phaseAtk || 0;
      cbLog("🔥 " + (d.phaseLine || "적이 격노한다!"), "sys");
      enemyFx("crit");
    }
    if (c.ehp <= 0) { setTimeout(winCombat, 480); return true; }
    return false;
  }

  function actBasic() {
    if (!combat || combat.busy || combat.over) return;
    combat.busy = true; renderCombatActions();
    const r = playerDamage(1, 0);
    const dead = hitEnemy(r.dmg, r.crit, "기본 공격");
    if (!dead) setTimeout(enemyTurn, 680);
  }

  function actSkill(sid) {
    if (!combat || combat.busy || combat.over) return;
    const sk = STORY.skills[sid];
    if (!sk || (combat.cds[sid] || 0) > 0) return;
    combat.busy = true;
    combat.cds[sid] = sk.cd;
    renderCombatActions();
    const lv = skillLvOf(sid);
    if (sk.type === "attack" || sk.type === "expose") {
      if (sk.type === "expose") { combat.exposed = 2; }
      cbLog(`${sk.icon} ${sk.name} Lv.${lv}!` + (sk.type === "expose" ? " — 약점을 드러냈다! (2턴)" : ""), "skill");
      const r = playerDamage(skillMultOf(sk, lv), sk.pierce || 0);
      const dead = hitEnemy(r.dmg, r.crit, sk.name);
      if (!dead) setTimeout(enemyTurn, 680);
    } else if (sk.type === "guard") {
      const gb = skillGuardBonusOf(lv);
      combat.guard = true; combat.atkBonus = Math.max(combat.atkBonus, gb);
      st.san = clamp(st.san + 5, 0, st.sanMax);
      cbLog(`🛡️ 방어의 문장 Lv.${lv} — 이번 턴 피해 -65%, 다음 공격 +${Math.round(gb * 100)}%`, "skill");
      updateCombatUi();
      setTimeout(enemyTurn, 580);
    } else if (sk.type === "heal") {
      const heal = Math.round(st.hpMax * skillHealPctOf(lv));
      st.hp = clamp(st.hp + heal, 0, st.hpMax); st.san = clamp(st.san + 6, 0, st.sanMax);
      cbLog(`💉 응급 처치 Lv.${lv} — 체력 +${heal}`, "heal");
      floatNum("+" + heal); sfx("heal");
      updateCombatUi();
      setTimeout(enemyTurn, 580);
    } else if (sk.type === "dodge") {
      combat.dodgeNext = true; combat.dodgeMult = skillDodgeMultOf(lv);
      cbLog(`🎭 가면의 한 걸음 Lv.${lv} — 자세를 낮추고 상대의 문장을 읽는다.`, "skill");
      updateCombatUi();
      setTimeout(enemyTurn, 520);
    }
  }

  function actCompanion(cid) {
    if (!combat || combat.busy || combat.over || combat.usedComp[cid]) return;
    const cp = STORY.companions[cid];
    if (st.trust[cid] < cp.assist.need) return;
    combat.busy = true; combat.usedComp[cid] = true;
    renderCombatActions();
    let dead = false;
    if (cid === "dojin") {
      const dmg = Math.max(1, Math.round((10 + st.str * 2.2) * (0.9 + Math.random() * 0.2) - combat.edef * 0.5));
      cbLog(`🔥 도진의 강철 주먹! — ${dmg} 피해`, "skill");
      dead = hitEnemy(dmg, false, "강철 주먹");
    } else if (cid === "seoha") {
      const heal = Math.round(st.hpMax * 0.28);
      st.hp = clamp(st.hp + heal, 0, st.hpMax); st.san = clamp(st.san + 8, 0, st.sanMax);
      cbLog(`🩺 서하의 응급 처치 — 체력 +${heal}, 멘탈 +8`, "heal");
      floatNum("+" + heal); sfx("heal");
      updateCombatUi();
    } else if (cid === "miso") {
      combat.stun = 1; combat.exposed = 2;
      cbLog("📓 미소의 해독 — 가면의 진짜 얼굴을 읽었다! 적 1턴 기절 · 약점 노출(2턴)", "skill");
      updateCombatUi();
    } else if (cid === "hyunwoo") {
      combat.atkDownTurns = 2; addCoin(30);
      cbLog("🖋️ 현우의 한 수 앞의 수 — 적 공격 -30%(2턴), 코인 +30", "skill");
      updateCombatUi();
    } else if (cid === "jaemin") {
      combat.exposed = Math.max(combat.exposed || 0, 1); addCoin(25);
      cbLog("🏮 송재민의 정보 거래 — 적 약점 노출(1턴), 코인 +25", "skill");
      updateCombatUi();
    } else if (cid === "ian") {
      const dmg = Math.max(1, Math.round((8 + st.str * 1.6) * (0.9 + Math.random() * 0.2)));
      combat.stun = Math.max(combat.stun || 0, 1);
      cbLog(`📐 최이안의 각본 역설 — 방어를 무시하는 ${dmg} 피해, 적 1턴 기절`, "skill");
      dead = hitEnemy(dmg, false, "각본 역설");
    } else if (cid === "hayun") {
      combat.atkDownTurns = Math.max(combat.atkDownTurns || 0, 2);
      st.san = clamp(st.san + 12, 0, st.sanMax);
      cbLog("🎥 하윤의 송출 컷 — 적 공격 -30%(2턴), 멘탈 +12", "skill");
      updateCombatUi();
    }
    checkQuest("useComp");
    if (!dead) setTimeout(enemyTurn, 650);
  }

  function actItem(name) {
    if (!combat || combat.busy || combat.over) return;
    const it = STORY.items[name];
    if (!it || (st.items[name] || 0) <= 0) return;
    if (it.use !== "heal" && it.use !== "san") return;
    combat.busy = true; st.items[name]--;
    if (it.use === "heal") {
      const heal = Math.round(st.hpMax * 0.40);
      st.hp = clamp(st.hp + heal, 0, st.hpMax);
      cbLog(`🧰 응급키트 — 체력 +${heal}`, "heal");
      floatNum("+" + heal); sfx("heal");
    } else {
      st.san = clamp(st.san + 25, 0, st.sanMax);
      cbLog("💊 안정제 — 멘탈 +25", "heal");
      sfx("heal");
    }
    renderCombatActions(); updateCombatUi();
    setTimeout(enemyTurn, 600);
  }

  function enemyTurn() {
    if (!combat || combat.over) return;
    const c = combat, d = c.def;
    if (c.stun > 0) {
      c.stun = Math.max(0, c.stun - 1);
      cbLog(`💫 ${josa(d.name, "이")} 기절해 움직이지 못한다!`, "buff");
      endRound(); return;
    }
    const isSpecial = d.specialEvery && c.turn % d.specialEvery === 0;
    if (isSpecial) cbLog(`⚡ ${d.name}의 필살기 — ${d.specialName}!`, "sys");
    let atk = c.eatk * (c.atkDownTurns > 0 ? 0.7 : 1);
    if (isSpecial) atk *= (d.specialMult || 1.5);
    // 회피 태세
    if (c.dodgeNext) {
      c.dodgeNext = false;
      cbLog("🎭 가면의 한 걸음 — 공격을 흘려보내고 반격한다!", "skill");
      const r = playerDamage(c.dodgeMult || 1.2, 0);
      const dead = hitEnemy(r.dmg, r.crit, "가면의 반격");
      if (!dead) endRound();
      return;
    }
    // 자연 회피
    const evade = 0.02 + st.agi * 0.004 + (st.sponsor === "mask" ? 0.10 : 0);
    if (Math.random() < evade) {
      cbLog(`💨 ${d.name}의 공격을 아슬아슬하게 피했다!`, "buff");
      endRound(); return;
    }
    let dmg = atk * (0.85 + Math.random() * 0.3) - st.agi * 0.4;
    if (c.guard) { dmg *= 0.35; c.guard = false; cbLog("🛡️ 방어의 문장이 공격을 막아냈다!", "buff"); }
    dmg = Math.max(1, Math.round(dmg));
    st.hp -= dmg;
    cbLog(`💥 ${d.name}의 공격 — 체력 -${dmg}`, "enemy");
    if (Math.random() < 0.45) pushFeed($("#cb-live-feed"), randomFeedItem());
    playerFx(); sfx("hit");
    updateCombatUi();
    if (st.hp <= 0) {
      if ((st.items["여분의 페이지"] || 0) > 0 && !c.revived) {
        st.items["여분의 페이지"]--; c.revived = true;
        st.hp = Math.round(st.hpMax * 0.35);
        cbLog("📄 여분의 페이지가 타올라, 당신을 다시 세웠다! (체력 35%)", "heal");
        sfx("heal");
        updateCombatUi();
      } else {
        setTimeout(loseCombat, 480);
        return;
      }
    }
    endRound();
  }

  function endRound() {
    if (!combat || combat.over) return;
    const c = combat;
    for (const k of Object.keys(c.cds)) c.cds[k] = Math.max(0, c.cds[k] - 1);
    if (c.exposed > 0) c.exposed--;
    if (c.atkDownTurns > 0) c.atkDownTurns--;
    c.turn++;
    c.busy = false;
    updateCombatUi();
    renderCombatActions();
  }

  function winCombat() {
    if (!combat || combat.over) return;
    const c = combat;
    c.over = true; c.busy = true;
    st.kills = (st.kills || 0) + 1;
    st.lastCombat = { result: "win", enemy: c.def.name, at: Date.now() };
    const rw = c.def.reward || {};
    const got = rw.coin ? addCoin(rw.coin) : 0;
    checkQuest("winCombat");
    c.ehp = 0;
    cbLog(`🏆 승리! ${c.def.name} 격파!${got ? ` (+${got} 코인)` : ""}`, "win");
    sfx("win");
    cbFeedBurst(2);
    updateCombatUi();
    audio.play("main");
    const box = $("#cb-actions"); box.innerHTML = "";
    const b = el("button", "btn primary wide", "계속 ▸");
    b.id = "btn-combat-continue";
    b.onclick = () => { const next = c.def.winNext; closeCombat(); renderScene(next); };
    box.appendChild(b);
    updateHud();
    saveGame();
    maybeTriggerEvent(0.15);
  }

  function loseCombat() {
    if (!combat || combat.over) return;
    const c = combat;
    c.over = true; c.busy = true;
    st.hp = Math.max(12, Math.round(st.hpMax * 0.25));
    const sanLoss = isRejected() ? Math.round(12 * 0.8) : 12; // v4.0 무성좌 — 멘탈 저항 +20%
    st.san = Math.max(1, st.san - sanLoss);
    st.lastCombat = { result: "lose", enemy: c.def.name, at: Date.now() };
    cbLog("💀 쓰러졌다… 그러나 이야기는 아직 끝나지 않았다.", "enemy");
    cbFeedBurst(1);
    updateCombatUi();
    audio.play("main");
    const box = $("#cb-actions"); box.innerHTML = "";
    const b = el("button", "btn primary wide", "정신을 차린다 ▸");
    b.id = "btn-combat-continue";
    b.onclick = () => { const next = c.def.loseNext; closeCombat(); renderScene(next); };
    box.appendChild(b);
    updateHud();
    saveGame();
  }

  /* ───────────── 엔딩 ───────────── */
  function finishRun(endingId) {
    const sc = STORY.scenes[endingId];
    showEnding(endingId, sc);
  }
  function showEnding(endingId, sc, opts) {
    sc = sc || STORY.scenes[endingId];
    const e = STORY.endings[endingId];
    if (!e || !sc) { console.error("[last-reader] ending missing:", endingId); return; }
    const preview = !!(opts && opts.preview);
    const prev = archive.endings[endingId];
    if (!preview) {
      archive.endings[endingId] = { count: (prev?.count || 0) + 1, first: prev?.first || Date.now(), last: Date.now() };
      saveArchive();
      clearSave();
    }
    const found = Object.keys(archive.endings).length;
    const isNew = !prev && !preview;
    const screen = $("#screen-ending");
    const sp = sponsorInfo(st.sponsor);
    const trustLine = Object.keys(STORY.companions).map((c) => `${STORY.companions[c].glyph} ${STORY.companions[c].name} ${st.trust[c] || 0}`).join(" · ");
    const endWords = aiEndingWords();
    const endWordsHtml = endWords.length ? `<div class="ending-stars"><div class="es-title">📡 성좌들의 마지막 한마디</div>${endWords.map((w) => `<div class="ending-star" style="--c:${w.color}"><span class="es-ico">${w.glyph}</span><div><b>${esc(w.name)} ${w.grade ? `<em class="star-grade" style="--gc:${w.gradeColor || "#ffd479"}">${esc(w.grade)}</em>` : ""}</b><p>${esc(w.text)}</p></div></div>`).join("")}</div>` : "";
    screen.innerHTML = `
      <div class="ending-bg" style="background-image:url('${e.img}')"></div>
      <div class="ending-shade"></div>
      <div class="ending-scroll">
        <div class="ending-top">
          <span class="ending-seal" style="--c:${e.color}">${esc(e.seal)}</span>
          ${preview ? `<span class="ending-preview-tag">👑 GM PREVIEW</span>` : isNew ? `<span class="ending-new">NEW</span>` : `<span class="ending-owned">도감 ${e.no} / ${TOTAL_ENDINGS}</span>`}
        </div>
        <div class="ending-no">ENDING ${String(e.no).padStart(2, "0")} / ${String(TOTAL_ENDINGS).padStart(2, "0")}</div>
        <h1 class="ending-name" style="--c:${e.color}">${esc(e.name)}</h1>
        <div class="ending-type">${esc(e.type)}</div>
        <div class="ending-text">${(sc.text || []).map((p) => `<p>${esc(p)}</p>`).join("")}</div>
        <div class="ending-summary">
          <div class="es-row"><span>진행 회차</span><b>${archive.runs}회차</b></div>
          <div class="es-row"><span>최종 스탯</span><b>💪${st.str} 🌀${st.agi} 📚${st.know} 👁️${st.insight}</b></div>
          <div class="es-row"><span>후원 성좌</span><b>${sp ? sp.glyph + " " + esc(sp.name) : "없음"}</b></div>
          <div class="es-row"><span>동료 신뢰</span><b class="es-trust">${trustLine}</b></div>
          <div class="es-row"><span>발견한 엔딩</span><b>${found} / ${TOTAL_ENDINGS}</b></div>
        </div>
        ${endWordsHtml}
        <div class="ending-btns">
          ${preview ? `<button class="btn primary wide" id="btn-ending-back">← GM 패널로 돌아가기</button>
          <div class="row2">
            <button class="btn ghost" id="btn-ending-gm2">👑 다른 엔딩 보기</button>
            <button class="btn ghost" id="btn-ending-title">🏠 타이틀</button>
          </div>` : `<button class="btn primary wide" id="btn-ending-regress">🔄 회귀 — 새 이야기 시작</button>
          <div class="row2">
            <button class="btn ghost" id="btn-ending-archive">🏆 엔딩 도감</button>
            <button class="btn ghost" id="btn-ending-title">🏠 타이틀</button>
          </div>`}
        </div>
        <div class="ending-foot">— 멸망의 각본: 마지막 독자 —</div>
      </div>`;
    if (preview) {
      $("#btn-ending-back").onclick = () => {
        sfx("click");
        if (previewFrom === "screen-game" && st) { showScreen("screen-game"); } else { goTitle(); }
        openModal("modal-gm");
      };
      $("#btn-ending-gm2").onclick = () => { sfx("click"); openGm(); };
      $("#btn-ending-title").onclick = () => { sfx("click"); goTitle(); };
    } else {
      $("#btn-ending-regress").onclick = () => { sfx("click"); startNewRun(); };
      $("#btn-ending-archive").onclick = () => { sfx("click"); openArchive("screen-ending"); };
      $("#btn-ending-title").onclick = () => { sfx("click"); goTitle(); };
    }
    showScreen("screen-ending");
    audio.play("main");
    updateTitleProgress();
    try { $("#screen-ending .ending-scroll").scrollTop = 0; } catch (err) {}
  }
  function syncTitleButtons() {
    const cont = $("#btn-continue"), nw = $("#btn-new");
    if (cont) { cont.classList.toggle("hidden", !hasSave); cont.textContent = "이어하기"; }
    if (nw) { nw.classList.toggle("primary", !hasSave); nw.classList.toggle("ghost", hasSave); }
  }
  function goTitle() {
    archive = loadArchive();
    updateTitleProgress();
    hasSave = !!readSave();
    syncTitleButtons();
    showScreen("screen-title");
    audio.play("main");
  }

  /* ───────────── 엔딩 도감 ───────────── */
  function updateTitleProgress() {
    const found = STORY.endingOrder.filter((id) => archive.endings[id]).length;
    const elp = $("#title-progress"); if (elp) elp.textContent = `🏆 발견한 엔딩 ${found} / ${TOTAL_ENDINGS} · ${archive.runs || 0}회차`;
    const mp = $("#menu-progress"); if (mp) mp.textContent = `🏆 발견한 엔딩 ${found} / ${TOTAL_ENDINGS} · ${archive.runs || 0}회차`;
  }
  function openArchive(from) {
    archiveFrom = from || "screen-title";
    archive = loadArchive();
    renderArchive();
    showScreen("screen-archive");
  }
  function renderArchive() {
    const found = STORY.endingOrder.filter((id) => archive.endings[id]).length;
    const body = $("#archive-body");
    let html = `
      <div class="arch-progress">
        <div class="ap-num"><b>${found}</b> / ${TOTAL_ENDINGS}</div>
        <div class="ap-label">발견한 엔딩 · ${archive.runs || 0}회차 진행</div>
        <div class="ap-track"><div class="ap-fill" style="width:${Math.round((found / TOTAL_ENDINGS) * 100)}%"></div></div>
      </div>
      <div class="arch-title">✦ 엔딩 도감</div>
      <div class="ending-grid">`;
    STORY.endingOrder.forEach((id) => {
      const e = STORY.endings[id]; const got = archive.endings[id];
      html += `<div class="ecard ${got ? "got" : "locked"}" style="--c:${e.color}">
        ${got ? `<div class="ecard-img" style="background-image:url('${e.img}')"></div>` : `<div class="ecard-img locked-img"><span>?</span></div>`}
        <div class="ecard-body">
          <div class="ecard-top"><span class="ecard-no">${String(e.no).padStart(2, "0")}</span><span class="ecard-seal">${esc(got ? e.tag : e.seal)}</span></div>
          <div class="ecard-name">${got ? esc(e.name) : "？？？"}</div>
          <div class="ecard-desc">${got ? esc(e.desc) : esc("힌트 — " + e.hint)}</div>
          ${got ? `<div class="ecard-meta">${esc(e.type)} · ${got.count}회 달성</div>` : `<div class="ecard-meta locked">미발견</div>`}
        </div>
      </div>`;
    });
    html += `</div>
      <div class="arch-title">🗺️ 각본 경로 지도</div>
      <div class="route-map">`;
    STORY.routeMap.forEach((rm) => {
      const seen = !!archive.actsSeen[rm.act];
      html += `<div class="rm-act ${seen ? "seen" : ""}">
        <div class="rm-head"><span class="rm-no">ACT ${rm.act}</span><b>${esc(rm.title)}</b>${seen ? '<span class="rm-seen">열람</span>' : '<span class="rm-unseen">미열람</span>'}</div>
        <div class="rm-nodes">${rm.nodes.map((n) => `<span class="rm-node">${esc(n)}</span>`).join('<i>›</i>')}</div>
      </div>`;
    });
    html += `</div>
      <div class="arch-help">
        <p>· 엔딩은 7개입니다. 각 회차의 선택과 신뢰도에 따라 다른 결말이 열립니다.</p>
        <p>· <b>회귀</b>하면 발견한 엔딩 1개당 50 코인(최대 250)의 회귀 보너스로 새 이야기를 시작합니다.</p>
        <p>· 진 엔딩은 <b>각본 파편 3장 · 각본가의 속내 · 전원 신뢰 30+</b>, 숨겨진 엔딩은 <b>무대 뒤의 진실 · 빈 페이지의 해독</b>이 필요합니다.</p>
      </div>
      <div class="arch-btns"><button class="btn primary wide" id="btn-arch-regress">🔄 회귀 — 새 이야기 시작</button></div>`;
    body.innerHTML = html;
    $("#btn-arch-regress").onclick = () => { sfx("click"); startNewRun(); };
    body.scrollTop = 0;
  }

  /* ───────────── 새 이야기 / 인트로 ───────────── */
  function startNewRun() {
    archive = loadArchive();
    archive.runs = (archive.runs || 0) + 1;
    saveArchive();
    const prevFound = Object.keys(archive.endings || {}).length;
    st = newState();
    const bonus = Math.min(250, prevFound * 50);
    if (bonus > 0) { st.coin += bonus; setTimeout(() => toast(`🔄 회귀 보너스 +${bonus} 코인 (발견한 엔딩 ${prevFound}개)`), 900); }
    lastAct = 0;
    partyReaction = null; activeTab = "story";
    $("#combat-layer").classList.add("hidden");
    closeAllModals();
    renderScene(STORY.meta.startScene);
  }

  function playIntro() {
    showScreen("screen-intro");
    introIdx = 0; introOpen = true;
    $("#intro-titlecard").classList.add("hidden");
    renderIntroStep();
  }
  function renderIntroStep() {
    const step = STORY.intro[introIdx];
    if (!step) { showIntroTitle(); return; }
    const bg = $("#intro-bg");
    bg.style.backgroundImage = `url('${step.bg}')`;
    bg.classList.remove("fadein"); void bg.offsetWidth; bg.classList.add("fadein");
    $("#intro-tag").textContent = step.tag;
    const tx = $("#intro-text"); tx.textContent = step.text;
    tx.classList.remove("fadein"); void tx.offsetWidth; tx.classList.add("fadein");
    $("#intro-step").textContent = `${introIdx + 1} / ${STORY.intro.length}`;
    sfx("click");
  }
  function introNext() {
    if (!introOpen) return;
    if (!$("#intro-titlecard").classList.contains("hidden")) return;
    introIdx++;
    if (introIdx >= STORY.intro.length) showIntroTitle();
    else renderIntroStep();
  }
  function showIntroTitle() {
    $("#intro-titlecard").classList.remove("hidden");
    introOpen = false;
  }

  /* ═════════════ v4.0 — 뽑기(소환) · 돌발 이벤트 · AI 티키타카 버스트 ═════════════ */
  function gachaPityOf(pool) {
    if (!st.gachaPity) st.gachaPity = {};
    if (!st.gachaPity[pool]) st.gachaPity[pool] = { legend: 0, myth: 0 };
    const gp = st.gachaPity[pool];
    if (typeof gp.legend !== "number") gp.legend = 0;
    if (typeof gp.myth !== "number") gp.myth = 0;
    return gp;
  }
  function rollGachaGrade(pool, gp) {
    const order = gachaGradeOrder();
    const gi = (id) => order.indexOf(id);
    const P = STORY.gacha.pity;
    let minIdx = 0;
    if (gp.myth + 1 >= P.myth) minIdx = Math.max(minIdx, gi("myth"));
    else if (gp.legend + 1 >= P.legend) minIdx = Math.max(minIdx, gi("legend"));
    if (pool === "bond") minIdx = Math.max(minIdx, gi(STORY.gacha.bondMinGrade || "rare"));
    const poolG = STORY.gachaGrades.filter((g) => gi(g.id) >= minIdx && g.weight > 0);
    const total = poolG.reduce((s, g) => s + g.weight, 0);
    let r = Math.random() * total;
    for (const g of poolG) { r -= g.weight; if (r <= 0) return g; }
    return poolG[0] || STORY.gachaGrades[0];
  }
  function addSkillLevel(sid, n) {
    if (!st.skills.includes(sid)) { st.skills.push(sid); if (!st.skillLv) st.skillLv = {}; st.skillLv[sid] = 1; }
    const cur = skillLvOf(sid);
    const nv = Math.min(skillMaxLv(), cur + n);
    st.skillLv[sid] = nv;
    return nv - cur;
  }
  function grantRelic(r) {
    if (!st.relics) st.relics = {};
    const g = gachaGradeById(r.grade);
    if (st.relics[r.id] && st.relics[r.id].n > 0) {
      st.relics[r.id].n++;
      const refund = addCoin(g.dupCoin || 20);
      return { dup: true, refund };
    }
    st.relics[r.id] = { eq: false, n: 1 };
    let equipped = false;
    if (ownedEquippedCount() < (STORY.gacha.maxEquipRelics || 3)) { st.relics[r.id].eq = true; equipped = true; applyRelicFx(r, 1); }
    return { dup: false, equipped };
  }
  function toggleRelicEquip(id) {
    if (!st || !st.relics || !st.relics[id] || st.relics[id].n <= 0) return;
    const r = relicDef(id); if (!r) return;
    const rec = st.relics[id];
    if (rec.eq) { rec.eq = false; applyRelicFx(r, -1); sfx("click"); toast(`${r.icon} ${r.name} 장착 해제`); }
    else {
      if (ownedEquippedCount() >= (STORY.gacha.maxEquipRelics || 3)) { toast(`장착 슬롯이 가득 찼습니다 (최대 ${STORY.gacha.maxEquipRelics || 3}개)`); return; }
      rec.eq = true; applyRelicFx(r, 1); sfx("star"); toast(`${r.icon} ${r.name} 장착 — ${r.desc}`);
    }
    updateHud(); saveGame(); renderGacha(true);
  }
  function doGacha(count) {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    const pool = gachaTab;
    const price = (STORY.gacha.prices && STORY.gacha.prices[count]) || count * 60;
    const free = !!prefs.gmFreeGacha;
    if (!free) {
      if (st.coin < price) { toast(`코인이 부족합니다 — ${count}회 뽑기 ${price.toLocaleString()}🪙 필요`); return; }
      st.coin -= price;
    }
    const gp = gachaPityOf(pool);
    const results = [];
    const counts = {};
    gachaGradeOrder().forEach((id) => { counts[id] = 0; });
    let coinGain = 0, newRelics = 0, levelGain = 0, newSkills = 0, newStars = 0;
    for (let i = 0; i < count; i++) {
      const g = rollGachaGrade(pool, gp);
      const gi = gachaGradeIdx(g.id);
      if (gi >= gachaGradeIdx("legend")) gp.legend = 0; else gp.legend++;
      if (gi >= gachaGradeIdx("myth")) gp.myth = 0; else gp.myth++;
      counts[g.id]++;
      if (pool === "relic") {
        const poolR = STORY.gachaRelics.filter((r) => r.grade === g.id);
        const r = pick(poolR.length ? poolR : STORY.gachaRelics);
        const res = grantRelic(r);
        if (res.dup) coinGain += res.refund; else if (res.equipped) newRelics++;
        results.push({ pool, gradeId: g.id, gradeName: g.name, gradeColor: g.color, icon: r.icon, name: r.name, sub: res.dup ? `중복 → +${res.refund}🪙` : (res.equipped ? "신규 · 자동 장착" : "신규 · 미장착"), isNew: !res.dup });
      } else if (pool === "skillbook") {
        const allSids = Object.keys(STORY.skills);
        const unowned = allSids.filter((sid) => !st.skills.includes(sid));
        let sid;
        if (unowned.length && Math.random() < 0.45) sid = pick(unowned); else sid = pick(allSids);
        if (!st.skills.includes(sid)) {
          addSkillLevel(sid, Math.max(0, (g.skillLv || 1) - 1));
          newSkills++; levelGain += Math.max(0, (g.skillLv || 1) - 1);
          results.push({ pool, gradeId: g.id, gradeName: g.name, gradeColor: g.color, icon: STORY.skills[sid].icon, name: STORY.skills[sid].name, sub: `신규 해금 · Lv.${skillLvOf(sid)}`, isNew: true });
        } else {
          const before = skillLvOf(sid);
          const added = addSkillLevel(sid, g.skillLv || 1);
          levelGain += added;
          results.push({ pool, gradeId: g.id, gradeName: g.name, gradeColor: g.color, icon: STORY.skills[sid].icon, name: STORY.skills[sid].name, sub: `Lv.${before} → Lv.${skillLvOf(sid)} (+${added})`, isNew: false });
        }
      } else {
        let c;
        if (typeof AI.generateWithGrade === "function") c = AI.generateWithGrade(AI.gradeById(g.id));
        else c = AI.generateMinGrade ? AI.generateMinGrade("rare") : AI.generate();
        const r = AI.record(c, { noSave: true });
        aiRemember(c);
        const ac = AI.gradeById(c.grade);
        const coin = Math.floor(ac.coin[0] + Math.random() * (ac.coin[1] - ac.coin[0] + 1));
        const got = addCoin(coin); coinGain += got;
        st.starBonds = (st.starBonds || 0) + 1;
        if (r.isNew) newStars++;
        const line = AI.enterLine(c, aiCtx());
        st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: ac.color, text: line, coin: got });
        results.push({ pool, gradeId: g.id, gradeName: g.name, gradeColor: g.color, icon: c.glyph, name: c.name, sub: `${r.isNew ? "새 조우" : "재조우"} · +${got}🪙`, isNew: !!r.isNew });
      }
    }
    if (pool === "bond" && AI && AI.saveCodexNow) AI.saveCodexNow();
    st.channelLog = (st.channelLog || []).slice(0, 60);
    st.gachaStats = st.gachaStats || { pulls: 0, best: "", bestName: "", bestPool: "" };
    st.gachaStats.pulls = (st.gachaStats.pulls || 0) + count;
    let bestGrade = null;
    results.forEach((r) => { if (!bestGrade || gachaGradeIdx(r.gradeId) > gachaGradeIdx(bestGrade.id)) bestGrade = gachaGradeById(r.gradeId); });
    if (bestGrade && (!st.gachaStats.best || gachaGradeIdx(bestGrade.id) > gachaGradeIdx(st.gachaStats.best))) {
      st.gachaStats.best = bestGrade.id; st.gachaStats.bestName = bestGrade.name; st.gachaStats.bestPool = pool;
    }
    st.lastGacha = { pool, count, bestId: bestGrade ? bestGrade.id : "", bestName: bestGrade ? bestGrade.name : "", at: Date.now() };
    gachaLast = { pool, count, results, counts, bestId: bestGrade ? bestGrade.id : "common", coinGain, newRelics, levelGain, newSkills, newStars, pullIndex: st.gachaStats.pulls, price: free ? 0 : price };
    sfx(gachaGradeIdx(gachaLast.bestId) >= gachaGradeIdx("myth") ? "win" : (gachaGradeIdx(gachaLast.bestId) >= gachaGradeIdx("hero") ? "star" : "coin"));
    const topMsg = `🎰 ${STORY.gacha.pools[pool].name} ${count}회 완료 — 최고 등급: ${gachaLast.bestId ? gachaGradeById(gachaLast.bestId).name : "-"}${free ? " (GM 무료)" : ` (-${price.toLocaleString()}🪙)`}`;
    toast(topMsg, 3000);
    updateHud(); saveGame();
    if ($("#modal-gacha") && !$("#modal-gacha").classList.contains("hidden")) renderGacha(true);
    if (gachaGradeIdx(gachaLast.bestId) >= gachaGradeIdx("hero")) aiBanterBurst(`${STORY.gacha.pools[pool].name} ${bestGrade ? bestGrade.name : ""}`);
    maybeTriggerEvent(0.1);
    refreshAuxModals();
  }
  function gachaPullBtnHtml(n) {
    const price = (STORY.gacha.prices && STORY.gacha.prices[n]) || n * 60;
    const free = !!prefs.gmFreeGacha;
    const can = free || (st && st.coin >= price);
    return `<button class="gacha-pull ${n >= 30 ? "big" : ""}" data-pull="${n}" type="button" ${can ? "" : "disabled"}><b>${n}회</b><span>${free ? "무료" : price.toLocaleString() + "🪙"}</span></button>`;
  }
  function renderGacha(keepResult) {
    if (!st) return;
    const body = $("#gacha-body"); if (!body) return;
    const scTop = keepResult ? body.scrollTop : 0;
    const pool = STORY.gacha.pools[gachaTab];
    const gp = gachaPityOf(gachaTab);
    const P = STORY.gacha.pity;
    const free = !!prefs.gmFreeGacha;
    const gcoin = $("#gacha-coin"); if (gcoin) gcoin.textContent = "🪙 " + st.coin;
    $$("#modal-gacha .gacha-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.gachaTab === gachaTab));
    let h = `<div class="gacha-honest">🎰 <b>기기 내 로컬 뽑기</b> · 게임 코인 전용 · 외부 결제 없음</div>`;
    if (free) h += `<div class="gacha-free-banner">👑 GM 무료 무한뽑기 ON — 코인 소모 없음</div>`;
    h += `<div class="gacha-pool-desc"><b>${pool.icon} ${esc(pool.name)}</b><span>${esc(pool.desc)}</span></div>`;
    h += `<div class="gacha-pull-row">${STORY.gacha.counts.map((n) => gachaPullBtnHtml(n)).join("")}</div>`;
    h += `<div class="gacha-pity"><span>천장(Pity) — 전설+ 확정까지 <b>${Math.max(0, P.legend - gp.legend)}회</b></span><span>신화+ 확정까지 <b>${Math.max(0, P.myth - gp.myth)}회</b></span><span>누적 ${st.gachaStats.pulls || 0}회</span></div>`;
    if (gachaTab === "bond") h += `<div class="gacha-note">✨ <b>희귀 이상 AI 성좌 확정 조우</b> · 도감 영구 기록 · 후원 코인</div>`;
    if (gachaLast) h += renderGachaResult(gachaLast);
    if (gachaTab === "relic") {
      const ownedIds = Object.keys(st.relics || {}).filter((id) => st.relics[id] && st.relics[id].n > 0);
      h += `<div class="rec-sec">🔮 보유 유물 — 장착 ${ownedEquippedCount()} / ${STORY.gacha.maxEquipRelics} <small>장착한 유물의 패시브 스탯이 바로 적용됩니다</small></div>`;
      if (!ownedIds.length) h += `<div class="ch-empty">아직 보유한 유물이 없습니다. 위에서 뽑기를 실행해 보세요.</div>`;
      else h += `<div class="relic-list">` + ownedIds.map((id) => {
        const r = relicDef(id); if (!r) return "";
        const g = gachaGradeById(r.grade); const rec = st.relics[id];
        return `<div class="relic-card ${rec.eq ? "eq" : ""}" style="--c:${g.color}">
          <span class="relic-ico">${r.icon}</span>
          <div class="relic-body"><b>${esc(r.name)} <em>${g.name}</em>${rec.n > 1 ? ` ×${rec.n}` : ""}</b><span>${esc(r.desc)}</span></div>
          <button class="relic-eq-btn ${rec.eq ? "on" : ""}" data-relic-eq="${id}" type="button">${rec.eq ? "장착 해제" : "장착"}</button>
        </div>`;
      }).join("") + `</div>`;
    } else if (gachaTab === "skillbook") {
      h += `<div class="rec-sec">📖 보유 스킬 <small>등급에 따라 Lv. +1 ~ +10</small></div><div class="inv-skills">${(st.skills || []).map((sid) => { const sk = STORY.skills[sid]; return sk ? `<span class="inv-skill">${sk.icon} ${esc(sk.name)} <b>Lv.${skillLvOf(sid)}</b></span>` : ""; }).join("")}</div>`;
    } else {
      const stt = AI ? AI.codexStats() : { total: 0 };
      h += `<div class="gacha-note">📜 현재 도감 — 발견한 AI 성좌 <b>${stt.total}명</b> · 인연 조우 누적 <b>${st.starBonds || 0}회</b></div>`;
    }
    h += `<details class="prob-table"><summary>📊 투명 확률표 — 등급별 확률 (1회 기준)</summary><table><thead><tr><th>등급</th><th>확률</th><th>비고</th></tr></thead><tbody>`;
    const totalW = STORY.gachaGrades.reduce((s, g) => s + g.weight, 0);
    STORY.gachaGrades.forEach((g) => {
      const pct = (g.weight / totalW * 100);
      const note = gachaTab === "relic" ? `중복 시 +${g.dupCoin}🪙` : gachaTab === "skillbook" ? `스킬 Lv. +${g.skillLv}` : `${g.name} 이상 성좌 조우`;
      h += `<tr style="color:${g.color}"><td>${g.name}</td><td>${pct < 1 ? pct.toFixed(2) : pct.toFixed(1)}%</td><td>${esc(note)}</td></tr>`;
    });
    h += `</tbody></table><p class="prob-note">천장: ${P.legend}회 내 전설 이상 확정 · ${P.myth}회 내 신화 이상 확정 (등급별 뽑기마다 카운트 갱신)${gachaTab === "bond" ? " · 성좌 인연 뽑기는 최소 희귀 이상" : ""}</p></details>`;
    body.innerHTML = h;
    body.scrollTop = scTop;
  }
  function renderGachaResult(res) {
    const gtop = gachaGradeById(res.bestId);
    const gradeChips = gachaGradeOrder().map((id) => { const g = gachaGradeById(id); const n = res.counts[id] || 0; return n > 0 ? `<span class="gs-chip" style="--gc:${g.color}">${g.name} ×${n}</span>` : ""; }).join("");
    if (res.count <= 10) {
      return `<div class="gacha-result"><div class="gr-head">✦ ${res.count}회 뽑기 결과 <span class="gr-best" style="color:${gtop.color}">최고: ${gtop.name}</span></div>
        <div class="gr-list">${res.results.map((r) => `<div class="gr-item" style="--gc:${r.gradeColor}"><span class="gr-ico">${r.icon || "✦"}</span><div class="gr-body"><b>${esc(r.name)}</b><small>${r.gradeName} · ${esc(r.sub)}</small></div></div>`).join("")}</div></div>`;
    }
    const sorted = res.results.slice().sort((a, b) => gachaGradeIdx(b.gradeId) - gachaGradeIdx(a.gradeId));
    const top = sorted.slice(0, 6);
    const extra = [];
    if (res.coinGain) extra.push(`코인 환급 +${res.coinGain.toLocaleString()}🪙`);
    if (res.newRelics) extra.push(`신규 유물 ${res.newRelics}개 자동 장착`);
    if (res.levelGain) extra.push(`스킬 레벨 합 +${res.levelGain}`);
    if (res.newSkills) extra.push(`신규 스킬 ${res.newSkills}개`);
    if (res.newStars) extra.push(`새 성좌 ${res.newStars}명`);
    return `<div class="gacha-result gacha-summary">
      <div class="gs-head">📦 ${res.count}회 묶음 결과 요약 <span class="gs-best" style="color:${gtop.color}">최고 등급 · ${gtop.name}</span></div>
      <div class="gs-grades">${gradeChips}</div>
      <div class="gs-top-title">하이라이트</div>
      <div class="gs-top">${top.map((r) => `<div class="gs-item" style="--gc:${r.gradeColor}"><span>${r.icon || "✦"}</span><div><b>${esc(r.name)}</b><small>${r.gradeName} · ${esc(r.sub)}</small></div></div>`).join("")}</div>
      ${extra.length ? `<div class="gs-foot">${esc(extra.join(" · "))}</div>` : ""}
      <div class="gs-note">나머지 ${Math.max(0, res.count - top.length)}건은 위 등급별 집계에 합산되었습니다 — 빠른 확인용 묶음 요약.</div>
    </div>`;
  }
  function openGacha(tab) {
    if (!st) { toast("이야기를 시작하면 열립니다."); return; }
    if (tab) gachaTab = tab;
    renderGacha(false);
    openModal("modal-gacha");
  }
  function onGachaClick(e) {
    const p = e.target.closest("[data-pull]"); if (p) { sfx("click"); doGacha(+p.dataset.pull); return; }
    const eq = e.target.closest("[data-relic-eq]"); if (eq) { toggleRelicEquip(eq.dataset.relicEq); return; }
  }

  /* ── v4.0 돌발 이벤트 ── */
  function updateEventBanner() {
    const b = $("#event-banner"); if (!b) return;
    if (!st) { b.classList.add("hidden"); return; }
    const ev = st.event ? eventDef(st.event.id) : null;
    const now = Date.now();
    const fever = st.eventBuff && st.eventBuff.kind === "fever" && now < st.eventBuff.until;
    if (!ev && !fever) { b.classList.add("hidden"); return; }
    b.classList.remove("hidden");
    const ico = $("#event-ico"), nm = $("#event-name"), ds = $("#event-desc"), tm = $("#event-timer"), jn = $("#event-join");
    if (ev) {
      const left = Math.max(0, Math.ceil((st.event.until - now) / 1000));
      if (ico) ico.textContent = ev.icon;
      if (nm) nm.textContent = `${ev.name}${fever ? ` · 🔥 피버 ${Math.max(0, Math.ceil((st.eventBuff.until - now) / 1000))}s` : ""}`;
      if (ds) ds.textContent = ev.desc;
      if (tm) tm.textContent = `⏳ ${left}s`;
      if (jn) { jn.textContent = "참여 ▸"; jn.classList.remove("hidden"); }
    } else {
      const left = Math.max(0, Math.ceil((st.eventBuff.until - now) / 1000));
      if (ico) ico.textContent = "🔥";
      if (nm) nm.textContent = "성좌 시청자 폭주 피버타임 — 획득 코인 2배!";
      if (ds) ds.textContent = "지금 획득하는 모든 코인이 2배로 들어옵니다.";
      if (tm) tm.textContent = `⏳ ${left}s`;
      if (jn) jn.classList.add("hidden");
    }
  }
  function tickEvent() {
    if (!st) { updateEventBanner(); return; }
    const now = Date.now();
    if (st.event && now > st.event.until) {
      st.event = null;
      if (typeof st.nextEventAt !== "number") st.nextEventAt = 0;
      st.nextEventAt = Math.max(st.nextEventAt, now + 45000);
      toast("🎪 돌발 이벤트 시간이 종료되었습니다.");
      saveGame();
    }
    if (st.eventBuff && now > st.eventBuff.until) {
      st.eventBuff = null;
      toast("🔥 피버타임 종료");
      saveGame();
    }
    updateEventBanner();
  }
  function triggerEvent(force) {
    if (!st) return;
    if (!force && st.event) return;
    if (!force && Date.now() < (st.nextEventAt || 0)) return;
    const pool = STORY.events.filter((e) => e.id !== st.lastEventId);
    const ev = pick(pool.length ? pool : STORY.events);
    if (!ev) return;
    st.event = { id: ev.id, at: Date.now(), until: Date.now() + (ev.seconds || 90) * 1000 };
    st.lastEventId = ev.id;
    st.eventCount = (st.eventCount || 0) + 1;
    updateEventBanner();
    sfx("star");
    toast(`🎪 돌발 이벤트 — ${ev.icon} ${ev.name}!`, 3000);
    saveGame();
    if ($("#modal-event") && !$("#modal-event").classList.contains("hidden")) renderEventModal();
    aiBanterBurst(ev.name);
  }
  function maybeTriggerEvent(prob) {
    if (!st || st.event) return;
    if (Date.now() < (st.nextEventAt || 0)) return;
    if (Math.random() > (prob == null ? 0.1 : prob)) return;
    triggerEvent(false);
  }
  function openEventModal() {
    if (!st) return;
    if (!st.event) { toast("지금은 진행 중인 이벤트가 없습니다."); return; }
    renderEventModal();
    openModal("modal-event");
  }
  function renderEventModal(resultHtml) {
    const body = $("#event-body"); if (!body || !st) return;
    if (resultHtml) { body.innerHTML = resultHtml; return; }
    if (!st.event) return;
    const ev = eventDef(st.event.id); if (!ev) return;
    const left = Math.max(0, Math.ceil((st.event.until - Date.now()) / 1000));
    let h = `<div class="event-head" style="--ec:${ev.color}"><span class="event-big-ico">${ev.icon}</span><div><b>${esc(ev.name)}</b><span>⏳ 남은 시간 ${left}초</span></div></div>`;
    h += `<p class="event-desc">${esc(ev.desc)}</p>`;
    h += `<div class="event-choices">` + ev.choices.map((ch, i) => {
      const can = !ch.cost || st.coin >= ch.cost;
      const sub = ch.sub ? ` <small>${esc(ch.sub)}</small>` : (ch.cost ? ` <small>${ch.cost}🪙</small>` : "");
      return `<button class="choice-btn event-choice" data-event-choice="${i}" type="button" ${can ? "" : "disabled"}><span class="choice-ico">${NUMERALS[i] || "▸"}</span><span class="choice-main"><span class="choice-t">${esc(ch.t)}</span>${sub}${can ? "" : `<span class="choice-lock">🔒 코인 ${ch.cost} 필요</span>`}</span></button>`;
    }).join("") + `</div>`;
    h += `<div class="event-foot">${isRejected() ? "🚫 무성좌 보너스 — 이벤트 코인 보상 +20%" : "이벤트 시간이 끝나면 자동으로 닫힙니다."}</div>`;
    body.innerHTML = h;
  }
  function applyEventGain(gain, ev) {
    const lines = [];
    if (!gain) return lines;
    if (gain.coin) { let c = gain.coin; if (isRejected() && c > 0) { c = Math.round(c * 1.2); lines.push("🚫 무성좌 보너스 +20%"); } const got = addCoin(c); lines.push(`🪙 ${got >= 0 ? "+" : ""}${got}`); }
    if (gain.coinRange) { let c = gain.coinRange[0] + Math.floor(Math.random() * (gain.coinRange[1] - gain.coinRange[0] + 1)); if (isRejected()) { c = Math.round(c * 1.2); lines.push("🚫 무성좌 보너스 +20%"); } const got = addCoin(c); lines.push(`🪙 +${got}`); }
    if (gain.items) { Object.keys(gain.items).forEach((n) => { st.items[n] = (st.items[n] || 0) + gain.items[n]; lines.push(`🎒 ${n} ×${gain.items[n]}`); }); }
    let fxObj = gain.fx;
    if (!fxObj) {
      const o = {}; let has = false;
      ["str", "agi", "know", "insight", "hp", "san", "hpMax", "sanMax"].forEach((k) => { if (gain[k] != null) { o[k] = gain[k]; has = true; } });
      if (has) fxObj = o;
    }
    if (fxObj) {
      applyFx(fxObj);
      if (fxObj.str) lines.push(`💪 +${fxObj.str}`);
      if (fxObj.agi) lines.push(`🌀 +${fxObj.agi}`);
      if (fxObj.know) lines.push(`📚 +${fxObj.know}`);
      if (fxObj.insight) lines.push(`👁️ +${fxObj.insight}`);
      if (fxObj.san) { const shown = (fxObj.san < 0 && isRejected()) ? -Math.floor(Math.abs(fxObj.san) * 0.8) : fxObj.san; lines.push(`🧠 ${shown >= 0 ? "+" : ""}${shown}`); }
      if (fxObj.hp) lines.push(`❤️ ${fxObj.hp >= 0 ? "+" : ""}${fxObj.hp}`);
    }
    if (gain.trustAll) { Object.keys(st.trust).forEach((c) => { st.trust[c] = clamp(st.trust[c] + gain.trustAll, 0, 100); }); lines.push(`🤝 전 동료 신뢰 +${gain.trustAll}`); }
    if (gain.buff && gain.buff.kind === "fever") {
      st.eventBuff = { kind: "fever", until: Date.now() + (gain.buff.seconds || 60) * 1000 };
      lines.push(`🔥 피버타임 — ${gain.buff.seconds || 60}초 동안 획득 코인 2배!`);
    }
    if (gain.special === "companionBet") {
      const cid = pick(ALL_COMP_IDS); const cp = STORY.companions[cid]; const tr = st.trust[cid] || 0;
      const winIt = tr >= 40 ? true : Math.random() < 0.55;
      if (winIt) { const got = addCoin(140); st.trust[cid] = clamp(tr + 5, 0, 100); lines.push(`${cp.glyph} ${cp.name}과의 내기 승리! 🪙 +${got} · 신뢰 +5`); }
      else { const got = addCoin(50); st.trust[cid] = clamp(tr + 5, 0, 100); lines.push(`${cp.glyph} ${cp.name}의 승리! 위로금 🪙 +${got} · 신뢰 +5`); }
    } else if (gain.special === "legendRelic") {
      const poolR = STORY.gachaRelics.filter((r) => r.grade === "legend");
      const r = pick(poolR); const res = grantRelic(r);
      lines.push(res.dup ? `${r.icon} ${r.name} (중복) → +${res.refund}🪙` : `${r.icon} ${r.name} 획득${res.equipped ? " · 자동 장착" : ""}`);
    } else if (gain.special === "skillbook") {
      const allSids = Object.keys(STORY.skills); const unowned = allSids.filter((sid) => !st.skills.includes(sid));
      const sid = unowned.length && Math.random() < 0.5 ? pick(unowned) : pick(allSids);
      if (!st.skills.includes(sid)) { addSkillLevel(sid, 0); lines.push(`📖 ${STORY.skills[sid].icon} ${STORY.skills[sid].name} 신규 해금 · Lv.${skillLvOf(sid)}`); }
      else { const before = skillLvOf(sid); const added = addSkillLevel(sid, 2); lines.push(`📖 ${STORY.skills[sid].icon} ${STORY.skills[sid].name} Lv.${before} → Lv.${skillLvOf(sid)} (+${added})`); }
    } else if (gain.special === "rival") {
      const me = userPowerRow();
      const pOf = (r) => r.statSum * 10 + r.skillSum * 25 + Math.floor(r.coin / 10) + r.stars * 120 + r.endings * 400 + r.relicPts;
      const rivals = STORY.ranking.slice().sort((a, b) => pOf(a) - pOf(b));
      const near = rivals.filter((r) => Math.abs(pOf(r) - me.power) < 4000)[0] || rivals[Math.min(rivals.length - 1, 3)];
      const rp = pOf(near);
      if (me.power >= rp) { const got = addCoin(200); lines.push(`⚔️ ${near.nick}을(를) 이겼다! 🪙 +${got} · 전투력 ${me.power.toLocaleString()} > ${rp.toLocaleString()}`); }
      else { const loss = isRejected() ? 4 : 5; st.san = clamp(st.san - loss, 0, st.sanMax); const got = addCoin(30); lines.push(`⚔️ ${near.nick}에게 패했다… 상대 전투력 ${rp.toLocaleString()} vs 내 ${me.power.toLocaleString()} · 🪙 +${got} · SAN -${loss}`); }
    } else if (gain.special === "starGift") {
      const c = AI.generate(); const r = AI.record(c, {}); aiRemember(c); const ac = AI.gradeById(c.grade);
      const coin = ac.coin[1] + 30; const got = addCoin(coin);
      st.starBonds = (st.starBonds || 0) + 1;
      const line = AI.enterLine(c, aiCtx());
      st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: ac.color, text: line, coin: got });
      st.channelLog = st.channelLog.slice(0, 60);
      lines.push(`${c.glyph} 성좌 ‘${c.name}’ (${c.gradeName}) 난입! 🪙 +${got}${r.isNew ? " · 도감 신규 등록" : ""}`);
    }
    return lines;
  }
  function resolveEventChoice(i) {
    if (!st || !st.event) return;
    const ev = eventDef(st.event.id); if (!ev) return;
    const ch = ev.choices[i]; if (!ch) return;
    if (ch.cost && st.coin < ch.cost) { toast("코인이 부족합니다."); return; }
    if (ch.cost) st.coin -= ch.cost;
    let success = true, rollLine = "", resText = ch.res || "";
    if (ch.check) {
      const v = st[ch.check.stat] != null ? st[ch.check.stat] : 0;
      const roll = 1 + Math.floor(Math.random() * 10);
      const total = v + roll;
      success = total >= ch.check.dc;
      const statName = (STORY.shop.statNames && STORY.shop.statNames[ch.check.stat]) || ch.check.stat;
      rollLine = `🎲 ${statName} 판정 — ${v} + 주사위 ${roll} = ${total} vs ${ch.check.dc} → ${success ? "성공!" : "실패…"}`;
      resText = success ? (ch.winRes || ch.res || "") : (ch.failRes || ch.res || "");
    }
    const gain = ch.check ? (success ? ch.win : ch.fail) : ch.gain;
    const lines = applyEventGain(gain, ev);
    st.event = null;
    st.nextEventAt = Date.now() + 45000;
    updateEventBanner(); updateHud(); saveGame();
    const html = `<div class="event-result ${success ? "ok" : "fail"}">
      <div class="er-head">${ev.icon} ${esc(ev.name)} — 결과</div>
      ${rollLine ? `<div class="er-roll">${esc(rollLine)}</div>` : ""}
      <p class="er-text">${esc(resText)}</p>
      ${lines.length ? `<div class="er-gains">${lines.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
      <button class="btn primary wide" id="event-result-close" type="button">닫기</button>
    </div>`;
    renderEventModal(html);
    const cb = $("#event-result-close"); if (cb) cb.onclick = () => { sfx("click"); closeModal("modal-event"); refreshChoicesAfterChange(); refreshAuxModals(); };
    sfx(success ? "win" : "click");
  }

  /* ── v4.0 AI 방송 티키타카 버스트 (이벤트 · 뽑기 직후 2~3줄) ── */
  function aiBanterBurst(label) {
    if (!AI || !st) return;
    const speakers = [];
    const c1 = aiPickGiver(); if (c1) speakers.push(c1);
    const others = (st.aiActive || []).map((id) => AI.findEntry(id)).filter((e) => e && c1 && e.id !== c1.id).map((e) => AI.entryToConstellation(e));
    if (others.length) speakers.push(pick(others));
    if (speakers.length < 2) { const c2 = AI.pickFromCodex(); if (c2 && c1 && c2.id !== c1.id) speakers.push(c2); }
    if (speakers.length < 2) { const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc); speakers.push(nc); }
    if (speakers.length < 3 && Math.random() < 0.6) { const nc = AI.generate(); AI.record(nc, {}); aiRemember(nc); speakers.push(nc); }
    const lines = AI.eventBanter(speakers, label);
    lines.forEach((ln) => {
      const c = ln.c, g = AI.gradeById(c.grade);
      st.channelLog.unshift({ id: c.id, ai: true, name: c.name, glyph: c.glyph, color: c.color, grade: c.gradeName, gradeColor: g.color, text: ln.text, coin: 0 });
      pushFeedText(c, ln.text);
    });
    st.channelLog = st.channelLog.slice(0, 60);
    saveGame();
    if ($("#modal-channel") && !$("#modal-channel").classList.contains("hidden")) renderChannel(true);
  }

  /* ── v4.0 공통 배율 UI 재렌더 ── */
  function rerenderBulkUi() {
    if (!st) return;
    if (activeTab === "growth") renderGrowth();
    if (isOpen("modal-gm")) renderGm();
    if (isOpen("modal-party")) renderParty();
  }

  /* ───────────── 메뉴 / 도움말 / 확인 ───────────── */
  let confirmCb = null;
  function uiConfirm(title, msg, yesText, cb) {
    confirmCb = cb;
    $("#confirm-title").textContent = title;
    $("#confirm-msg").textContent = msg;
    $("#confirm-yes").textContent = yesText || "확인";
    openModal("modal-confirm");
  }

  /* ───────────── 메뉴/설정 모달 (타이틀 ⚙️ · 게임 ≡ 공용) ───────────── */
  function openMenu() {
    const inGame = $("#screen-game").classList.contains("active") && !!st;
    const sheet = $("#menu-sheet"); if (sheet) sheet.classList.toggle("on-title", !inGame);
    const t = $("#menu-title-text"); if (t) t.textContent = inGame ? "≡ 메뉴" : "⚙️ 설정";
    updateBgmButtons();
    updateTitleProgress();
    openModal("modal-menu");
  }

  /* ───────────── 이벤트 바인딩 ───────────── */
  function bind() {
    // 타이틀
    $("#btn-new").onclick = () => {
      sfx("click");
      if (hasSave) uiConfirm("새 이야기", "기존 진행 상황이 사라집니다. 처음부터 새 이야기를 시작할까요?", "새로 시작", () => { closeModal("modal-confirm"); playIntro(); });
      else playIntro();
    };
    $("#btn-continue").onclick = () => {
      sfx("click");
      const s = readSave();
      if (!s) { toast("저장된 진행이 없습니다."); return; }
      st = s; lastAct = s.act;
      renderScene(s.scene);
    };
    $("#btn-title-gm").onclick = () => { sfx("click"); openGm(); };
    $("#btn-title-menu").onclick = () => { sfx("click"); openMenu(); };

    // 인트로
    $("#screen-intro").onclick = (e) => { if (e.target.closest("button")) return; introNext(); };
    $("#btn-intro-skip").onclick = (e) => { e.stopPropagation(); showIntroTitle(); };
    $("#btn-intro-start").onclick = (e) => { e.stopPropagation(); sfx("click"); startNewRun(); };

    // HUD — ≡ 메뉴 (BGM · GM · 처음부터) · 이벤트 알림 칩
    $("#btn-menu").onclick = () => { sfx("click"); openMenu(); };
    if ($("#event-join")) $("#event-join").onclick = () => { sfx("click"); openEventModal(); };

    // v5.0 하단 4탭 네비게이션 (이야기 · 뽑기 · 성장 · 더보기)
    $$("#bottom-nav button").forEach((b) => { b.onclick = () => switchTab(b.dataset.nav); });

    // ⚡ 성장 패널 — 스탯 · 스킬 · 아이템 구매/사용 (onShopClick 재사용)
    const growthPanel = $("#panel-growth");
    if (growthPanel) growthPanel.addEventListener("click", onShopClick);

    // ⋯ 더보기 패널 — 2×3 메뉴 카드
    const morePanel = $("#panel-more");
    if (morePanel) morePanel.addEventListener("click", (e) => {
      const m = e.target.closest("[data-more]"); if (!m) return;
      sfx("click"); onMoreCard(m.dataset.more);
    });

    // 👥 동료·인연 모달 — 대화 / 선물 / 인연 스토리
    const partyBody = $("#party-body");
    if (partyBody) partyBody.addEventListener("click", (e) => {
      const bd = e.target.closest("[data-bond]"); if (bd) { openBond(bd.dataset.bond); return; }
      const t = e.target.closest("[data-talk]"); if (t) { partyAction("talk", t.dataset.talk); return; }
      const g = e.target.closest("[data-gift]"); if (g) { partyAction("gift", g.dataset.gift); }
    });

    // 📜 엔딩·기록 모달 — 서브탭 · 아이템 사용 · 엔딩 도감
    const recordBody = $("#record-body");
    if (recordBody) {
      recordBody.addEventListener("click", (e) => {
        const tb = e.target.closest("[data-rectab]"); if (tb) { recordTab = tb.dataset.rectab; sfx("click"); renderRecord(); return; }
        const use = e.target.closest("[data-use-item]"); if (use) { useItemOutside(use.dataset.useItem); return; }
        if (e.target.closest("#rec-open-archive")) { sfx("click"); closeModal("modal-record"); openArchive("screen-game"); }
      });
    }
    // 🏆 랭킹 모달 — 필터 · 닉네임 변경
    const rankBody = $("#rank-body");
    if (rankBody) {
      rankBody.addEventListener("click", (e) => {
        const rf = e.target.closest("[data-rankfilter]"); if (rf) { rankFilter = rf.dataset.rankfilter; sfx("click"); renderRank(); return; }
        if (e.target.closest("#rank-nick-save")) {
          const inp = $("#rank-nick-input"); const v = ((inp && inp.value) || "").trim().slice(0, 12);
          st.nickname = v || STORY.defaultNickname || "한결"; saveGame(); sfx("click"); toast(`🏆 닉네임 저장 — ${st.nickname}`); renderRank(); return;
        }
      });
      rankBody.addEventListener("keydown", (e) => {
        if (e.target && e.target.id === "rank-nick-input" && e.key === "Enter") { e.preventDefault(); const btn = $("#rank-nick-save"); if (btn) btn.click(); }
      });
    }

    // v2.0 GM 패널 버튼 (동적 렌더링 → 이벤트 위임)
    $("#gm-body").addEventListener("click", (e) => {
      if (e.target.closest("#gm-pass-toggle")) {
        prefs.gmPass = !prefs.gmPass; savePrefs(); renderGm(); applyGmUi(); sfx("click");
        toast(prefs.gmPass ? "👑 GM 프리패스 ON — 모든 선택지 해금" : "GM 프리패스 OFF");
        return;
      }
      if (e.target.closest("#gm-free-gacha-toggle")) {
        prefs.gmFreeGacha = !prefs.gmFreeGacha; savePrefs(); renderGm(); sfx("click");
        toast(prefs.gmFreeGacha ? "👑 🎰 GM 무료 무한뽑기 ON" : "GM 무료 무한뽑기 OFF");
        if (isOpen("modal-gacha")) renderGacha(true);
        return;
      }
      if (e.target.closest("#gm-warp-go")) { gmWarpTo($("#gm-warp-select").value); return; }
      const a = e.target.closest("[data-gm]"); if (a) { gmAction(a.dataset.gm); return; }
      const en = e.target.closest("[data-gm-ending]"); if (en) { previewEnding(en.dataset.gmEnding); }
    });
    // v4.0 — 공통 배율 선택기 [+1][+10][+100][+1,000] (성장 · GM · 동료 공용)
    document.addEventListener("click", (e) => {
      const mb = e.target && e.target.closest && e.target.closest("[data-mult]");
      if (!mb) return;
      const v = +mb.dataset.mult; if (BULK_MULTS.indexOf(v) < 0) return;
      bulkMult = v; sfx("click"); rerenderBulkUi();
    });
    // v4.0 — 뽑기 모달 · 이벤트 모달
    $$("#modal-gacha .gacha-tabs button").forEach((b) => { b.onclick = () => { if (gachaTab !== b.dataset.gachaTab) gachaLast = null; gachaTab = b.dataset.gachaTab; sfx("click"); renderGacha(false); }; });
    if ($("#gacha-body")) $("#gacha-body").addEventListener("click", onGachaClick);
    if ($("#event-body")) $("#event-body").addEventListener("click", (e) => {
      const c = e.target.closest("[data-event-choice]"); if (c) { sfx("click"); resolveEventChoice(+c.dataset.eventChoice); return; }
      if (e.target.closest("#event-result-close")) { sfx("click"); closeModal("modal-event"); refreshChoicesAfterChange(); refreshAuxModals(); }
    });

    // 오버레이 닫기 (배경 클릭 or X)
    $$(".overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target !== ov || ov.id === "combat-layer") return;
        if (ov.id === "modal-bond") { closeBond(); return; }
        ov.classList.add("hidden");
        if (ov.id === "modal-gacha") syncNav();
      });
    });
    $$("[data-close]").forEach((b) => { b.onclick = () => closeModal(b.dataset.close); });
    // v3.0 — 성좌 채널(무한 AI 성좌) · 인연 스토리 · 돌발 미션 이벤트
    if ($("#bond-close")) $("#bond-close").onclick = () => closeBond();
    const chBody = $("#channel-body");
    if (chBody) {
      chBody.addEventListener("click", onChannelClick);
      chBody.addEventListener("keydown", (e) => {
        if (e.target && e.target.id === "ai-talk-input" && e.key === "Enter") { e.preventDefault(); aiTalkSend(); }
      });
    }
    const bondBody = $("#bond-body");
    if (bondBody) bondBody.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bond-choice]"); if (b) { onBondChoice(+b.dataset.bondChoice); return; }
      const a = e.target.closest("[data-bond-action]");
      if (a) { if (a.dataset.bondAction === "next") onBondNext(); else closeBond(); }
    });
    document.addEventListener("click", (e) => {
      const q = e.target && e.target.closest && e.target.closest("[data-ai-quest]");
      if (!q) return;
      if (q.dataset.aiQuest === "accept") acceptQuestOffer(); else declineQuestOffer();
    });

    // 메뉴 / 설정 모달
    $("#menu-bgm").onclick = () => { audio.toggle(); };
    $("#menu-gm").onclick = () => { closeModal("modal-menu"); sfx("click"); openGm(); };
    $("#menu-archive").onclick = () => { closeModal("modal-menu"); sfx("click"); openArchive($("#screen-game").classList.contains("active") && st ? "screen-game" : "screen-title"); };
    $("#menu-help").onclick = () => { closeModal("modal-menu"); sfx("click"); openModal("modal-help"); };
    $("#menu-restart").onclick = () => {
      closeModal("modal-menu");
      uiConfirm("처음부터", "현재 진행 상황이 사라집니다. 처음부터 새 이야기를 시작할까요?", "새로 시작", () => { closeModal("modal-confirm"); playIntro(); });
    };
    $("#menu-title").onclick = () => {
      closeModal("modal-menu");
      uiConfirm("타이틀로", "현재 진행은 저장되어 있습니다. 타이틀 화면으로 돌아갈까요?", "타이틀로", () => { closeModal("modal-confirm"); goTitle(); });
    };

    // 확인 모달
    $("#confirm-yes").onclick = () => { const cb = confirmCb; closeModal("modal-confirm"); if (cb) cb(); };
    $("#confirm-no").onclick = () => { closeModal("modal-confirm"); };

    // 도감 뒤로
    $("#btn-archive-back").onclick = () => { sfx("click"); if (archiveFrom === "screen-ending") { showScreen("screen-ending"); } else if (archiveFrom === "screen-game" && st) { showScreen("screen-game"); } else goTitle(); };

    // 결과 계속 버튼
    // (동적 바인딩)

    // 키보드 (데스크톱 편의)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { $$(".overlay").forEach((m) => { if (m.id !== "combat-layer") m.classList.add("hidden"); }); syncNav(); }
      if ($("#screen-game").classList.contains("active") && !combat && st && activeTab === "story") {
        const all = $$("#choice-list .choice-btn");
        const target = /^[1-9]$/.test(e.key) ? all[+e.key - 1] : null;
        if (target && !target.disabled) target.click();
        else if (e.key === "Enter" && !$("#btn-continue-result").classList.contains("hidden")) $("#btn-continue-result").click();
      }
    });

    // 첫 상호작용에 오디오 잠금 해제
    document.addEventListener("pointerdown", () => { if (prefs.bgm) audio.play(audio.current); }, { once: true });
  }

  function updateBgmButtons() {
    const m = $("#menu-bgm"); if (m) m.textContent = prefs.bgm ? "🎵 BGM 켜짐 — 누르면 끄기" : "🔇 BGM 꺼짐 — 누르면 켜기";
  }

  // v3.0 — 주인공·동료 7인 초상화 선로딩 (대화 버블·파티·전투·인연 스토리에서 즉시 표시)
  function preloadArt() {
    ["assets/hero.jpg", "assets/seoha.jpg", "assets/dojin.jpg", "assets/miso.jpg", "assets/hyunwoo.jpg", "assets/jaemin.jpg", "assets/ian.jpg", "assets/hayun.jpg"].forEach((src) => {
      const i = new Image(); i.decoding = "async"; i.src = src;
    });
  }

  /* ───────────── PWA ───────────── */
  function registerSW() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {});
      });
    }
  }

  /* ───────────── 스토리 검증 유틸 ───────────── */
  window.validateStory = function () {
    const errs = []; const scenes = STORY.scenes;
    const ids = new Set(Object.keys(scenes));
    const seen = new Set(); const q = [STORY.meta.startScene]; const endingsReach = new Set();
    while (q.length) {
      const id = q.shift(); if (seen.has(id)) continue;
      const sc = scenes[id];
      if (!sc) { errs.push("missing scene: " + id); continue; }
      seen.add(id);
      if (sc.endingId) { endingsReach.add(sc.endingId); if (!STORY.endings[sc.endingId]) errs.push("unknown endingId " + sc.endingId); continue; }
      if (!sc.choices || !sc.choices.length) { errs.push("no choices: " + id); continue; }
      if (!sc.sponsorChoices && !sc.choices.some((c) => !c.req)) errs.push("no unconditional choice: " + id);
      sc.choices.forEach((c, i) => {
        const tag = `${id}[${i}]`;
        if (c.next) { if (!ids.has(c.next)) errs.push(`${tag} next missing: ${c.next}`); else q.push(c.next); }
        if (c.combat) { const e = STORY.enemies[c.combat]; if (!e) errs.push(`${tag} enemy missing: ${c.combat}`); else { q.push(e.winNext); q.push(e.loseNext); } }
        if (c.ending) { if (!STORY.endings[c.ending]) errs.push(`${tag} ending missing: ${c.ending}`); else q.push(c.ending); }
        if (c.sponsor && c.sponsor !== "NONE_REJECTED" && !STORY.constellations[c.sponsor]) errs.push(`${tag} sponsor missing: ${c.sponsor}`);
        if (c.fx && c.fx.skills) c.fx.skills.forEach((s) => { if (!STORY.skills[s]) errs.push(`${tag} skill missing: ${s}`); });
        if (c.fx && c.fx.items) Object.keys(c.fx.items).forEach((n) => { if (!STORY.items[n] && !/각본 파편|펜|빈 페이지|가면의 조각/.test(n)) errs.push(`${tag} item missing: ${n}`); });
      });
    }
    Object.entries(STORY.enemies).forEach(([k, e]) => {
      if (!ids.has(e.winNext)) errs.push(`enemy ${k} winNext missing: ${e.winNext}`);
      if (!ids.has(e.loseNext)) errs.push(`enemy ${k} loseNext missing: ${e.loseNext}`);
      if (!ids.has("e_" + k)) { /* noop */ }
    });
    // HP 0 / SAN 0 처럼 선택지가 아닌 상태 조건으로 도달하는 엔딩도 정상 경로다.
    ["e_erased", "e_puppet"].forEach((id) => { if (scenes[id] && !seen.has(id)) { seen.add(id); endingsReach.add(id); } });
    STORY.endingOrder.forEach((e) => { if (!scenes[e]) errs.push("ending scene missing: " + e); if (!endingsReach.has(e)) errs.push("ending unreachable: " + e); });
    const unreach = [...ids].filter((id) => !seen.has(id));
    if (unreach.length) errs.push("unreachable scenes: " + unreach.join(", "));
    // v2.0 대사 버블 매핑 점검
    let qTotal = 0, qMapped = 0; const qUnmapped = [];
    Object.values(scenes).forEach((sc) => {
      (sc.text || []).concat(sc.res ? [sc.res] : []).forEach((p) => {
        const re = /“([^”]+)”/g; let m;
        while ((m = re.exec(p))) {
          qTotal++; const q = m[1].trim();
          if (STORY.dialogueSpeakers && STORY.dialogueSpeakers[q] && STORY.speakers[STORY.dialogueSpeakers[q]]) qMapped++;
          else qUnmapped.push(q);
        }
      });
    });
    // v3.0 — 선택지 수 · 인연 스토리 · 성좌 star id · AI 엔진 자체 점검
    let choiceCount = 0;
    Object.values(scenes).forEach((sc) => { choiceCount += (sc.choices || []).length; });
    Object.entries(scenes).forEach(([id, sc]) => {
      (sc.choices || []).forEach((c, i) => {
        (c.star || []).forEach((s, k) => { if (!STORY.constellations[s.id]) errs.push(`${id}[${i}].star[${k}] unknown constellation: ${s.id}`); });
        if (c.fx && c.fx.trust) Object.keys(c.fx.trust).forEach((k) => { if (!STORY.companions[k]) errs.push(`${id}[${i}] trust unknown: ${k}`); });
      });
    });
    const bondStories = STORY.bondStories || {};
    let bondStages = 0, bondChoices = 0;
    Object.keys(STORY.companions).forEach((cid) => {
      const bs = bondStories[cid];
      if (!bs) { errs.push("bond story missing: " + cid); return; }
      if (!Array.isArray(bs.stages) || bs.stages.length < 2) errs.push(`bond story <2 stages: ${cid}`);
      (bs.stages || []).forEach((stg, si) => {
        bondStages++;
        if (!stg.choices || !stg.choices.length) errs.push(`bond ${cid}[${si}] no choices`);
        (stg.choices || []).forEach((ch, ci) => {
          bondChoices++;
          if (!ch.res) errs.push(`bond ${cid}[${si}][${ci}] no res`);
          if (ch.star && !STORY.constellations[ch.star.id]) errs.push(`bond ${cid}[${si}][${ci}] star missing: ${ch.star.id}`);
          if (ch.fx && ch.fx.trust) Object.keys(ch.fx.trust).forEach((k) => { if (!STORY.companions[k]) errs.push(`bond ${cid}[${si}][${ci}] trust unknown: ${k}`); });
        });
      });
      if (bs.rewardFx && bs.rewardFx.trust) Object.keys(bs.rewardFx.trust).forEach((k) => { if (!STORY.companions[k]) errs.push(`bond ${cid} reward trust unknown: ${k}`); });
    });
    Object.keys(bondStories).forEach((cid) => { if (!STORY.companions[cid]) errs.push("bond story for unknown companion: " + cid); });
    let aiInfo = null;
    try { aiInfo = AI ? AI.selfTest() : null; if (!aiInfo) errs.push("ConstellationAI missing"); } catch (e) { errs.push("ConstellationAI selfTest error: " + e.message); }
    /* v4.0 — 무성좌 · 뽑기 · 랭킹 · 이벤트 데이터 검증 */
    const sponsorScenes = Object.keys(scenes).filter((id) => scenes[id].sponsorChoices);
    let hasRejectChoice = false;
    sponsorScenes.forEach((id) => {
      const sc = scenes[id];
      sc.choices.forEach((c) => { if (c.sponsor === "NONE_REJECTED") hasRejectChoice = true; });
      if (sc.act < 2 && sc.choices.some((c) => c.sponsor === "NONE_REJECTED")) errs.push(`sponsor reject choice too early (act ${sc.act}): ${id}`);
    });
    if (!hasRejectChoice) errs.push("no NONE_REJECTED sponsor choice");
    if (!sponsorScenes.some((id) => scenes[id].act >= 2)) errs.push("sponsorChoices scene not delayed to act >= 2");
    const a1sc = scenes["a1_sponsor"];
    if (a1sc && a1sc.sponsorChoices) errs.push("a1_sponsor still forces sponsor contract in act 1");
    const gradeIds = (STORY.gachaGrades || []).map((g) => g.id);
    (STORY.gachaGradeOrder || []).forEach((g) => { if (gradeIds.indexOf(g) < 0) errs.push("gachaGradeOrder missing grade: " + g); });
    if ((STORY.gachaGrades || []).length !== 6) errs.push("gachaGrades length != 6");
    (STORY.gachaRelics || []).forEach((r) => { if (gradeIds.indexOf(r.grade) < 0) errs.push("relic grade invalid: " + r.id); if (!r.fx) errs.push("relic fx missing: " + r.id); });
    (STORY.gacha.counts || []).forEach((n) => { if (!STORY.gacha.prices[n]) errs.push("gacha price missing: " + n); });
    if ((STORY.gacha.counts || []).join(",") !== "1,10,30,100,300") errs.push("gacha counts must be 1,10,30,100,300");
    ["relic", "skillbook", "bond"].forEach((p) => { if (!STORY.gacha.pools || !STORY.gacha.pools[p]) errs.push("gacha pool missing: " + p); });
    if (!STORY.rejectedSponsor || !STORY.rejectedSponsor.contract) errs.push("rejectedSponsor missing");
    if (!STORY.skillLevel || STORY.skillLevel.max !== 1000) errs.push("skillLevel.max != 1000");
    if ((STORY.events || []).length < 8) errs.push("events < 8: " + (STORY.events || []).length);
    (STORY.events || []).forEach((ev) => {
      if (!ev.choices || ev.choices.length < 2) errs.push("event choices < 2: " + ev.id);
      (ev.choices || []).forEach((ch, ci) => {
        if (!ch.t) errs.push(`event ${ev.id}[${ci}] no label`);
        if (ch.check && !ch.win && !ch.fail) errs.push(`event ${ev.id}[${ci}] check without win/fail`);
      });
    });
    if ((STORY.ranking || []).length !== 15) errs.push("ranking rivals != 15");
    (STORY.ranking || []).forEach((r) => { if (!r.nick || typeof r.statSum !== "number" || typeof r.coin !== "number" || typeof r.stars !== "number") errs.push("ranking rival invalid: " + r.id); });
    const compCount = Object.keys(STORY.companions).length;
    const allyCount = Object.values(STORY.companions).filter((c) => c.ally).length;
    return { scenes: ids.size, reachable: seen.size, endingsReachable: [...endingsReach], errors: errs, choices: choiceCount, companions: compCount, allies: allyCount, bondStories: Object.keys(bondStories).length, bondStages, bondChoices, dialogueQuotes: qTotal, dialogueMapped: qMapped, dialogueUnmapped: qUnmapped, ai: aiInfo, rankingRivals: (STORY.ranking || []).length, events: (STORY.events || []).length, gachaRelics: (STORY.gachaRelics || []).length, gachaGrades: gradeIds.length, sponsorScenes, hasRejectChoice, version: STORY.meta.version };
  };

  /* ───────────── 부트 ───────────── */
  function boot() {
    archive = loadArchive();
    prefs = loadPrefs();
    audio.init();
    preloadArt();
    bind();
    updateBgmButtons();
    /* v4.0 — 돌발 이벤트 · 피버타임 카운트다운 티커 */
    if (eventTicker) clearInterval(eventTicker);
    eventTicker = setInterval(tickEvent, 1000);
    updateEventBanner();
    const s = readSave();
    hasSave = !!s;
    syncTitleButtons();
    updateTitleProgress();
    showScreen("screen-title");
    registerSW();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})();
