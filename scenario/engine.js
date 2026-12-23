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

  /* ───────────── 저장소 ───────────── */
  function loadArchive() {
    try { const a = JSON.parse(localStorage.getItem(LS_ARCH) || "null"); if (a && typeof a === "object") return Object.assign({ endings: {}, runs: 0, actsSeen: {} }, a); } catch (e) {}
    return { endings: {}, runs: 0, actsSeen: {} };
  }
  function saveArchive() { try { localStorage.setItem(LS_ARCH, JSON.stringify(archive)); } catch (e) {} }
  function loadPrefs() { try { const p = JSON.parse(localStorage.getItem(LS_PREFS) || "null"); if (p && typeof p === "object") return Object.assign({ bgm: true, gmPass: false }, p); } catch (e) {} return { bgm: true, gmPass: false }; }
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
  function closeModal(id) {
    const m = $("#" + id); if (m) m.classList.add("hidden");
    if (id === "modal-shop") refreshChoicesAfterChange();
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
      aiChat: [], aiQuest: null, aiOffer: null, aiActive: [], aiSummons: 0, aiLastSummon: null, lastChoice: ""
    };
  }
  // v3.0 — trustSum/trustAll은 진 엔딩·시험 조건의 균형 유지를 위해 핵심 동료 4인 기준
  function trustSum(s = st) { return CORE_IDS.reduce((a, id) => a + ((s.trust && s.trust[id]) || 0), 0); }
  function allyTrustSum(s = st) { return ALLY_IDS.reduce((a, id) => a + ((s.trust && s.trust[id]) || 0), 0); }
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
    if (n > 0 && st.sponsor === "scale") n = Math.round(n * 1.2);
    st.coin = Math.max(0, st.coin + n);
    return n;
  }
  function applyFx(fx) {
    if (!fx) return;
    if (fx.hp) st.hp = clamp(st.hp + fx.hp, 0, st.hpMax);
    if (fx.hpMax) { st.hpMax += fx.hpMax; st.hp = clamp(st.hp + fx.hpMax, 0, st.hpMax); }
    if (fx.san) st.san = clamp(st.san + fx.san, 0, st.sanMax);
    if (fx.sanMax) { st.sanMax += fx.sanMax; st.san = clamp(st.san + fx.sanMax, 0, st.sanMax); }
    if (fx.coin) addCoin(fx.coin);
    ["str", "agi", "know", "insight"].forEach((k) => { if (fx[k]) st[k] += fx[k]; });
    if (fx.trust) for (const c of Object.keys(fx.trust)) { const before = st.trust[c] || 0; st.trust[c] = clamp(before + fx.trust[c], 0, 100); const d = st.trust[c] - before; if (d > 0) noteTrustForQuest(c, d); }
    if (fx.interest) for (const c of Object.keys(fx.interest)) st.interest[c] = clamp((st.interest[c] || 0) + fx.interest[c], 0, 100);
    if (fx.items) for (const n of Object.keys(fx.items)) st.items[n] = (st.items[n] || 0) + fx.items[n];
    if (fx.removeItems) for (const n of Object.keys(fx.removeItems)) st.items[n] = Math.max(0, (st.items[n] || 0) - fx.removeItems[n]);
    if (fx.skills) fx.skills.forEach((s) => { if (!st.skills.includes(s)) st.skills.push(s); });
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

  /* ───────────── HUD ───────────── */
  function updateHud() {
    if (!st) return;
    const act = STORY.acts[st.act - 1] || STORY.acts[0];
    $("#hud-act-sub").textContent = act.sub;
    $("#hud-act-name").textContent = act.name;
    $("#hud-hp-fill").style.width = Math.round((st.hp / st.hpMax) * 100) + "%";
    $("#hud-hp-fill").classList.toggle("low", st.hp / st.hpMax <= 0.3);
    $("#hud-hp-text").textContent = `${st.hp}/${st.hpMax}`;
    $("#hud-san-fill").style.width = Math.round((st.san / st.sanMax) * 100) + "%";
    $("#hud-san-fill").classList.toggle("low", st.san / st.sanMax <= 0.3);
    $("#hud-san-text").textContent = `${st.san}/${st.sanMax}`;
    $("#hud-coin").textContent = "🪙 " + st.coin;
    $("#hud-str").textContent = "💪 " + st.str;
    $("#hud-agi").textContent = "🌀 " + st.agi;
    $("#hud-know").textContent = "📚 " + st.know;
    $("#hud-insight").textContent = "👁️ " + st.insight;
    const sp = $("#hud-sponsor");
    if (st.sponsor) { const c = STORY.constellations[st.sponsor]; sp.textContent = c.glyph + " " + c.name; sp.style.color = c.color; sp.classList.remove("hidden"); }
    else sp.classList.add("hidden");
    // v2.0 MAIN QUEST 바 · GM 프리패스 배지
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
      b.innerHTML = `<span class="choice-ico">📜</span><span class="choice-main"><span class="choice-t">황혼의 계약서를 펼친다</span><span class="choice-sub">네 성좌 중 하나와 후원 계약을 맺습니다 · 계약은 되돌릴 수 없습니다</span></span>`;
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
      else if (ch.shop && !ch.next) tag = `<span class="choice-tag shop">SHOP</span>`;
      if (gmUnlock) tag += `<span class="choice-tag gm">👑 GM 해금</span>`;
      btn.innerHTML = `<span class="choice-ico">${NUMERALS[idx] || "▸"}</span><span class="choice-main"><span class="choice-t">${esc(ch.t)}</span>${tag}${ok ? "" : `<span class="choice-lock">${esc(ch.lock || "🔒 조건 미충족")}</span>`}</span>`;
      if (ok) btn.onclick = () => { sfx("click"); onChoice(ch); };
      else btn.disabled = true;
      list.appendChild(btn);
    });
  }

  let currentChoice = null;
  function onChoice(ch) {
    if (ch.shop && !ch.next && !ch.combat && !ch.ending) { openShop(); return; }
    // 후원 계약
    if (ch.sponsor) {
      st.sponsor = ch.sponsor;
      const c = STORY.constellations[ch.sponsor];
      applyFx(c.contract.fx);
      st.interest[ch.sponsor] = clamp((st.interest[ch.sponsor] || 0) + 0, 0, 100);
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
      const c = STORY.constellations[ch.sponsor];
      const card = el("div", "sponsor-card");
      card.style.setProperty("--c", c.color);
      card.innerHTML = `
        <div class="sp-head"><span class="sp-glyph">${c.glyph}</span><div><div class="sp-name">${esc(c.name)}</div><div class="sp-tag">${esc(c.tag)} · 좋아하는 것: ${esc(c.likes)}</div></div></div>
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
    const chat = (st.aiChat || []).slice(-14);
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
    const sp = st.sponsor ? STORY.constellations[st.sponsor] : null;
    const stats = AI ? AI.codexStats() : { total: 0, favs: 0, byGrade: {} };
    const tc = AI ? AI.tableCounts : { prefixes: 0, cores: 0, domains: 0, personalities: 0, combinations: 0 };
    let html = "";
    html += `<div class="ch-sponsor">` + (sp
      ? `<span class="ch-sp-glyph" style="color:${sp.color}">${sp.glyph}</span><div><div class="ch-sp-name">후원 계약 — ${esc(sp.contract.name)}</div><div class="ch-sp-desc">${esc(sp.name)} · ${esc(sp.contract.desc)}</div></div>`
      : `<div><div class="ch-sp-name">아직 후원 계약이 없습니다</div><div class="ch-sp-desc">제1막에서 성좌와 계약을 맺게 됩니다.</div></div>`) + `</div>`;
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
    const gradeLine = ["common", "rare", "hero", "legend", "myth"].map((gid) => { const g = AI ? AI.gradeById(gid) : null; return g ? `${g.name} ${(stats.byGrade && stats.byGrade[gid]) || 0}` : ""; }).filter(Boolean).join(" · ");
    html += `<div class="ai-codex-head"><span>📜 발견한 성좌 도감</span><b>${stats.total}</b><small>${gradeLine}</small></div>`;
    html += `<div class="ai-codex-tabs"><button data-ai-filter="all" class="${channelFilter === "all" ? "on" : ""}" type="button">전체</button><button data-ai-filter="fav" class="${channelFilter === "fav" ? "on" : ""}" type="button">⭐ 즐겨찾기</button></div>`;
    html += `<div class="ai-codex-list">${codexHtml()}</div>`;
    body.innerHTML = html;
    body.scrollTop = scTop;
  }

  /* ── v3.0 AI 성좌 헬퍼 ── */
  function aiCtx(extra) {
    const s = st || {};
    const act = STORY.acts[(s.act || 1) - 1] || STORY.acts[0];
    const sc = STORY.scenes[s.scene] || {};
    return Object.assign({
      act: s.act || 1, actName: act.name, sceneTitle: sc.title || "",
      hp: s.hp, hpMax: s.hpMax, san: s.san, sanMax: s.sanMax, coin: s.coin,
      trust: s.trust || {}, scenes: Object.keys(s.visited || {}).length,
      companions: ALL_COMP_IDS.slice(), lastChoice: s.lastChoice || ""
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
    const text = AI.reactChoice(c, { tone, choice: ch.t });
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
    const text = AI.feedLine(c, kind || "choice", {});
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
    const ctx = aiCtx();
    if (!Array.isArray(st.aiChat)) st.aiChat = [];
    st.aiChat.push({ who: "me", text, t: Date.now() });
    let primary = null;
    if (st.aiActive && st.aiActive.length) {
      const e = AI.findEntry(pick(st.aiActive));
      if (e) primary = AI.entryToConstellation(e);
    }
    if (!primary) primary = AI.pickFromCodex();
    if (!primary) { primary = AI.generate(); AI.record(primary, {}); aiRemember(primary); }
    aiRemember(primary);
    const pg = AI.gradeById(primary.grade);
    const reply = AI.talkReply(primary, text, ctx);
    st.aiChat.push({ who: "star", id: primary.id, name: primary.name, glyph: primary.glyph, color: primary.color, grade: primary.gradeName, gradeColor: pg.color, text: reply, t: Date.now() });
    st.channelLog.unshift({ id: primary.id, ai: true, name: primary.name, glyph: primary.glyph, color: primary.color, grade: primary.gradeName, gradeColor: pg.color, text: reply, coin: 0 });
    // 다른 성좌 1명 끼어들기 — 실시간 티키타카
    let second = null;
    const others = (st.aiActive || []).map((id) => AI.findEntry(id)).filter((e) => e && e.id !== primary.id);
    if (others.length && Math.random() < 0.85) second = AI.entryToConstellation(pick(others));
    else {
      const fc = AI.pickFromCodex();
      if (fc && fc.id !== primary.id && Math.random() < 0.65) second = fc;
    }
    if (second) {
      const ftext = AI.followUp(second, primary, text);
      const sg = AI.gradeById(second.grade);
      st.aiChat.push({ who: "star", id: second.id, name: second.name, glyph: second.glyph, color: second.color, grade: second.gradeName, gradeColor: sg.color, text: ftext, t: Date.now() });
      st.channelLog.unshift({ id: second.id, ai: true, name: second.name, glyph: second.glyph, color: second.color, grade: second.gradeName, gradeColor: sg.color, text: ftext, coin: 0 });
    }
    // 가끔 소액 후원
    let tip = 0;
    if (Math.random() < 0.4) { tip = addCoin(pg.coin[0]); }
    st.aiChat = st.aiChat.slice(-30);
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
    if (st) { saveGame(); if (activeTab === "party") renderParty(); }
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
  /* ───────────── 상점 ───────────── */
  function priceOf(base) { return Math.ceil(base * (st.sponsor === "scale" ? (1 - STORY.shop.discount) : 1)); }
  function openShop(tab) { shopTab = tab || "stat"; renderShop(); openModal("modal-shop"); }
  function renderShop() {
    $("#shop-coin").textContent = "🪙 " + st.coin;
    $$("#modal-shop .shop-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === shopTab));
    const body = $("#shop-body"); body.innerHTML = "";
    if (shopTab === "stat") {
      const note = el("div", "shop-note", "코인으로 능력치를 영구히 강화합니다. 구매할수록 가격이 조금씩 올라갑니다.");
      body.appendChild(note);
      ["str", "agi", "know", "insight"].forEach((k) => {
        const cost = priceOf(STORY.shop.statCost(st.shopStat[k] || 0));
        const can = st.coin >= cost;
        const row = el("div", "shop-row");
        row.innerHTML = `<span class="sr-ico">${STORY.shop.statIcons[k]}</span><div class="sr-body"><div class="sr-name">${STORY.shop.statNames[k]} <b>${st[k]}</b></div><div class="sr-desc">${statDesc(k)}</div></div>
          <button class="buy-btn" data-buy="stat:${k}" ${can ? "" : "disabled"}>${cost} 🪙</button>`;
        body.appendChild(row);
      });
      const hpCost = priceOf(STORY.shop.hpCost(st.shopHp || 0));
      const r1 = el("div", "shop-row");
      r1.innerHTML = `<span class="sr-ico">❤️</span><div class="sr-body"><div class="sr-name">최대 체력 +20 <b>(${st.hpMax})</b></div><div class="sr-desc">최대 체력이 늘고, 늘어난 만큼 체력이 회복됩니다.</div></div>
        <button class="buy-btn" data-buy="hp" ${st.coin >= hpCost ? "" : "disabled"}>${hpCost} 🪙</button>`;
      body.appendChild(r1);
      const sanCost = priceOf(STORY.shop.sanCost(st.shopSan || 0));
      const r2 = el("div", "shop-row");
      r2.innerHTML = `<span class="sr-ico">🧠</span><div class="sr-body"><div class="sr-name">최대 멘탈 +15 <b>(${st.sanMax})</b></div><div class="sr-desc">최대 멘탈이 늘고, 늘어난 만큼 멘탈이 회복됩니다.</div></div>
        <button class="buy-btn" data-buy="san" ${st.coin >= sanCost ? "" : "disabled"}>${sanCost} 🪙</button>`;
      body.appendChild(r2);
    } else if (shopTab === "skill") {
      body.appendChild(el("div", "shop-note", "전투에서 사용하는 문장 스킬입니다. 스킬은 전투 중 쿨다운을 가지며, 조건 없이 사용할 수 있습니다."));
      STORY.shopSkills.forEach((sid) => {
        const sk = STORY.skills[sid];
        const owned = st.skills.includes(sid);
        const tierLocked = sk.tier === 2 && !(st.flags.shop_tier2 || st.sponsor === "mask" || st.flags.mask_deal);
        const cost = priceOf(sk.price);
        const can = !owned && !tierLocked && st.coin >= cost;
        const row = el("div", "shop-row");
        row.innerHTML = `<span class="sr-ico">${sk.icon}</span><div class="sr-body"><div class="sr-name">${esc(sk.name)} <span class="sr-cd">쿨다운 ${sk.cd}</span></div><div class="sr-desc">${esc(sk.desc)}</div></div>
          ${owned ? `<span class="owned-tag">보유</span>` : tierLocked ? `<span class="locked-tag">🔒 특별 진열대</span>` : `<button class="buy-btn" data-buy="skill:${sid}" ${can ? "" : "disabled"}>${cost} 🪙</button>`}`;
        body.appendChild(row);
      });
    } else {
      body.appendChild(el("div", "shop-note", "아이템은 전투 중에 사용할 수 있습니다. ‘사용’ 버튼은 지금 바로 효과를 적용합니다."));
      STORY.shopItems.forEach((name) => {
        const it = STORY.items[name];
        const cost = priceOf(it.price);
        const own = st.items[name] || 0;
        const row = el("div", "shop-row");
        row.innerHTML = `<span class="sr-ico">${it.icon}</span><div class="sr-body"><div class="sr-name">${esc(name)} <span class="sr-cd">보유 ${own}</span></div><div class="sr-desc">${esc(it.desc)}</div></div>
          <div class="sr-btns">${own > 0 && it.use !== "revive" ? `<button class="use-btn" data-use="${esc(name)}">사용</button>` : ""}<button class="buy-btn" data-buy="item:${esc(name)}" ${st.coin >= cost ? "" : "disabled"}>${cost} 🪙</button></div>`;
        body.appendChild(row);
      });
    }
  }
  function statDesc(k) {
    return {
      str: "공격 피해와 근력 판정을 높입니다.",
      agi: "회피 확률과 민첩 판정을 높입니다.",
      know: "지식 판정과 해독 선택지를 엽니다.",
      insight: "통찰 판정을 높여 숨겨진 문장과 선택지를 엽니다."
    }[k];
  }
  function onShopClick(e) {
    const buy = e.target.closest("[data-buy]");
    const use = e.target.closest("[data-use]");
    if (buy) {
      const [kind, key] = buy.dataset.buy.split(":");
      let cost = 0, ok = false;
      if (kind === "stat") { cost = priceOf(STORY.shop.statCost(st.shopStat[key] || 0)); if (st.coin >= cost) { st.coin -= cost; st[key] += 1; st.shopStat[key] = (st.shopStat[key] || 0) + 1; ok = true; } }
      else if (kind === "hp") { cost = priceOf(STORY.shop.hpCost(st.shopHp || 0)); if (st.coin >= cost) { st.coin -= cost; st.hpMax += 20; st.hp = clamp(st.hp + 20, 0, st.hpMax); st.shopHp = (st.shopHp || 0) + 1; ok = true; } }
      else if (kind === "san") { cost = priceOf(STORY.shop.sanCost(st.shopSan || 0)); if (st.coin >= cost) { st.coin -= cost; st.sanMax += 15; st.san = clamp(st.san + 15, 0, st.sanMax); st.shopSan = (st.shopSan || 0) + 1; ok = true; } }
      else if (kind === "skill") {
        const sk = STORY.skills[key]; cost = priceOf(sk.price);
        const tierLocked = sk.tier === 2 && !(st.flags.shop_tier2 || st.sponsor === "mask" || st.flags.mask_deal);
        if (!st.skills.includes(key) && !tierLocked && st.coin >= cost) { st.coin -= cost; st.skills.push(key); ok = true; }
      }
      else if (kind === "item") { const it = STORY.items[key]; cost = priceOf(it.price); if (st.coin >= cost) { st.coin -= cost; st.items[key] = (st.items[key] || 0) + 1; ok = true; } }
      if (ok) { sfx("coin"); toast(`구매 완료 — ${kind === "stat" ? STORY.shop.statNames[key] + " +1" : kind === "hp" ? "최대 체력 +20" : kind === "san" ? "최대 멘탈 +15" : kind === "skill" ? STORY.skills[key].name : key}`); updateHud(); renderShop(); saveGame(); refreshChoicesAfterChange(); }
    } else if (use) {
      const name = use.dataset.use; const it = STORY.items[name];
      if ((st.items[name] || 0) <= 0) return;
      if (it.use === "heal") { if (st.hp >= st.hpMax) { toast("이미 체력이 가득합니다."); return; } st.items[name]--; const h = Math.round(st.hpMax * 0.4); st.hp = clamp(st.hp + h, 0, st.hpMax); sfx("heal"); toast(`체력 +${h}`); }
      else if (it.use === "san") { if (st.san >= st.sanMax) { toast("이미 멘탈이 안정적입니다."); return; } st.items[name]--; st.san = clamp(st.san + 25, 0, st.sanMax); sfx("heal"); toast("멘탈 +25"); }
      updateHud(); renderShop(); saveGame();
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

  /* ── 하단 탭 전환 ── */
  function switchTab(tab) {
    if (tab === "channel") { sfx("click"); openChannel(); return; }
    if (tab === "shop") { sfx("click"); openShop(); return; }
    if ((tab === "party" || tab === "record") && !st) { toast("이야기를 시작하면 열립니다."); return; }
    activeTab = tab;
    $("#story-scroll").classList.toggle("hidden", tab !== "story");
    $("#choice-panel").classList.toggle("hidden", tab !== "story");
    $("#panel-party").classList.toggle("hidden", tab !== "party");
    $("#panel-record").classList.toggle("hidden", tab !== "record");
    const lf = $("#live-feed"); if (lf) lf.style.display = tab === "story" ? "" : "none";
    $$("#bottom-nav button").forEach((b) => b.classList.toggle("on", b.dataset.nav === tab));
    if (tab === "party") renderParty();
    if (tab === "record") renderRecord();
  }

  /* ── 파티 패널 ── */
  function renderParty() {
    if (!st) return;
    const box = $("#panel-party"); if (!box) return;
    const h = STORY.party.hero;
    const frags = fragmentCount();
    const pg = pencilGradeOf(frags);
    let html = `<div class="party-wrap">
      <div class="party-head"><div><span class="party-kicker">PARTY</span><b>동료들</b></div><span class="party-coin">🪙 ${st.coin}</span></div>
      <article class="hero-card" style="--c:${h.color}">
        <div class="hero-art" style="background-image:url('${h.img}')">
          <div class="hero-art-shade"></div>
          <span class="hero-badge">${esc(h.tag)}</span>
          <div class="hero-art-name"><b>${esc(h.name)}</b><span>${esc(h.role)}</span></div>
        </div>
        <div class="hero-info">
          <p class="hero-quote">“${esc(h.quote)}”</p>
          <p class="hero-bio">${esc(h.personality)}</p>
          <div class="hero-pencil" style="--pc:${pg.color}"><span class="hp-ico">✏️</span><div><b>${esc(pg.label)}</b><span class="hp-grade">${esc(pg.grade)}</span><small>각본 파편 ${frags}/3</small></div></div>
        </div>
      </article>
      <div class="party-hint">💬 대화·🎁 선물로 신뢰를 쌓고, 📖 인연 스토리로 각 인물의 사연을 만나 보세요. 신뢰 15 이상이면 전투에서 지원 스킬이 열립니다.</div>`;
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
    const box = $("#panel-record"); if (!box) return;
    const tabs = [["inv", "🎒 인벤토리"], ["ending", "🏆 엔딩"], ["flag", "🚩 플래그"], ["route", "🗺️ 경로"]];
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
    const stLine = st ? `진행 중 · 코인 🪙 ${st.coin} · ${STORY.acts[(st.act || 1) - 1].sub} ${STORY.acts[(st.act || 1) - 1].name}` : "진행 중인 이야기가 없습니다 (기능을 누르면 자동으로 시작됩니다).";
    body.innerHTML = `
      <div class="gm-top">
        <div class="gm-pass ${pass ? "on" : ""}">
          <div class="gm-pass-ico">👑</div>
          <div class="gm-pass-txt"><b>GM 프리패스</b><span>모든 잠긴 선택지의 조건(스탯·신뢰·코인·파편·플래그)을 무시하고 즉시 선택할 수 있습니다.</span></div>
          <button id="gm-pass-toggle" class="gm-switch ${pass ? "on" : ""}" type="button">${pass ? "ON" : "OFF"}</button>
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
      <div class="gm-sec">🤝 동료</div>
      <div class="gm-grid">
        <button data-gm="trust30" type="button">🤝 전 동료 신뢰도 +30</button>
        <button data-gm="trust100" type="button">💞 전 동료 신뢰도 100 (MAX)</button>
      </div>
      <div class="gm-sec">📜 진행 · 아이템</div>
      <div class="gm-grid">
        <button data-gm="frags" type="button">📜 각본 파편 3장 즉시 획득</button>
        <button data-gm="skills" type="button">✨ 전 스킬 해금</button>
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
      case "skills": Object.keys(STORY.skills).forEach((s) => { if (!st.skills.includes(s)) st.skills.push(s); }); toast("👑 ✨ 전 스킬 해금"); break;
      case "items": ["응급키트", "안정제", "여분의 페이지"].forEach((n) => { st.items[n] = (st.items[n] || 0) + 5; }); toast("👑 🎒 아이템 +5개씩"); break;
      default: return;
    }
    sfx("coin"); updateHud(); refreshChoicesAfterChange(); saveGame(); renderGm();
    if (activeTab === "party") renderParty();
    if (activeTab === "record") renderRecord();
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
    st = null; archive = { endings: {}, runs: 0, actsSeen: {} }; prefs = { bgm: true, gmPass: false }; hasSave = false;
    partyReaction = null; activeTab = "story"; recordTab = "inv"; bondState = null; channelFilter = "all";
    closeAllModals();
    if (combat) closeCombat();
    goTitle(); updateBgmButtons(); document.body.classList.remove("gm-pass-on");
    toast("🧹 완전 초기화 완료");
  }
  function applyGmUi() {
    updateHud();
    if (st && !combat) refreshChoicesAfterChange();
    if (activeTab === "party") renderParty();
    if (activeTab === "record") renderRecord();
  }

  /* ───────────── 전투 ───────────── */
  function cbLog(text, cls) {
    const box = $("#cb-log");
    const d = el("div", "cb-line " + (cls || ""), esc(text));
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    while (box.children.length > 60) box.removeChild(box.firstChild);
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
    if (c.exposed > 0) chips.push(`🎯 약점 노출 ${c.exposed}턴`);
    if (c.stun > 0) chips.push(`💫 기절 ${c.stun}턴`);
    if (c.atkDownTurns > 0) chips.push(`⬇️ 적 공격 -30% ${c.atkDownTurns}턴`);
    if (c.guard) chips.push("🛡️ 방어 태세");
    if (c.dodgeNext) chips.push("🎭 회피 태세");
    if (c.atkBonus > 0) chips.push("⚡ 다음 공격 +25%");
    if (c.phased) chips.push("🔥 각본가 격노");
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
    const bAtk = mkAct("⚔️", "기본 공격", `${Math.round((8 + st.str * 2))} 위력`, "#ff8a4c");
    bAtk.onclick = () => actBasic();
    row1.appendChild(bAtk);
    st.skills.forEach((sid) => {
      const sk = STORY.skills[sid]; const cd = c.cds[sid] || 0;
      const sub = cd > 0 ? `쿨다운 ${cd}` : sk.type === "attack" ? `${Math.round(sk.mult * 100)}% 피해` : sk.type === "heal" ? "체력 30% 회복" : sk.type === "guard" ? "피해 -65%" : sk.type === "dodge" ? "회피 + 반격" : sk.type === "expose" ? "노출 2턴" : "보조";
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
    if (sk.type === "attack" || sk.type === "expose") {
      if (sk.type === "expose") { combat.exposed = 2; }
      cbLog(`${sk.icon} ${sk.name}!` + (sk.type === "expose" ? " — 약점을 드러냈다! (2턴)" : ""), "skill");
      const r = playerDamage(sk.mult, sk.pierce || 0);
      const dead = hitEnemy(r.dmg, r.crit, sk.name);
      if (!dead) setTimeout(enemyTurn, 680);
    } else if (sk.type === "guard") {
      combat.guard = true; combat.atkBonus = Math.max(combat.atkBonus, 0.25);
      st.san = clamp(st.san + 5, 0, st.sanMax);
      cbLog("🛡️ 방어의 문장 — 이번 턴 피해 -65%, 다음 공격 +25%", "skill");
      updateCombatUi();
      setTimeout(enemyTurn, 580);
    } else if (sk.type === "heal") {
      const heal = Math.round(st.hpMax * 0.30);
      st.hp = clamp(st.hp + heal, 0, st.hpMax); st.san = clamp(st.san + 6, 0, st.sanMax);
      cbLog(`💉 응급 처치 — 체력 +${heal}`, "heal");
      floatNum("+" + heal); sfx("heal");
      updateCombatUi();
      setTimeout(enemyTurn, 580);
    } else if (sk.type === "dodge") {
      combat.dodgeNext = true;
      cbLog("🎭 가면의 한 걸음 — 자세를 낮추고 상대의 문장을 읽는다.", "skill");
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
      const r = playerDamage(1.2, 0);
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
  }

  function loseCombat() {
    if (!combat || combat.over) return;
    const c = combat;
    c.over = true; c.busy = true;
    st.hp = Math.max(12, Math.round(st.hpMax * 0.25));
    st.san = Math.max(1, st.san - 12);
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
    const sp = st.sponsor ? STORY.constellations[st.sponsor] : null;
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
  function goTitle() {
    archive = loadArchive();
    updateTitleProgress();
    hasSave = !!readSave();
    $("#btn-continue").classList.toggle("hidden", !hasSave);
    if (hasSave) { const s = readSave(); const a = STORY.acts[s.act - 1] || STORY.acts[0]; $("#btn-continue").textContent = `▶ 이어하기 — ${a.sub} ${a.name}`; }
    showScreen("screen-title");
    audio.play("main");
  }

  /* ───────────── 엔딩 도감 ───────────── */
  function updateTitleProgress() {
    const found = STORY.endingOrder.filter((id) => archive.endings[id]).length;
    const elp = $("#title-progress"); if (elp) elp.textContent = `🏆 발견한 엔딩 ${found} / ${TOTAL_ENDINGS} · ${archive.runs || 0}회차`;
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

  /* ───────────── 메뉴 / 도움말 / 확인 ───────────── */
  let confirmCb = null;
  function uiConfirm(title, msg, yesText, cb) {
    confirmCb = cb;
    $("#confirm-title").textContent = title;
    $("#confirm-msg").textContent = msg;
    $("#confirm-yes").textContent = yesText || "확인";
    openModal("modal-confirm");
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
    $("#btn-archive").onclick = () => { sfx("click"); openArchive("screen-title"); };
    $("#btn-title-help").onclick = () => { sfx("click"); openModal("modal-help"); };
    $("#btn-title-bgm").onclick = () => { audio.toggle(); };
    $("#btn-title-gm").onclick = () => { openGm(); }; // v2.0 GM (타이틀 상시)
    $("#btn-gm").onclick = () => { openGm(); };       // v2.0 GM (헤더 상시)

    // 인트로
    $("#screen-intro").onclick = (e) => { if (e.target.closest("button")) return; introNext(); };
    $("#btn-intro-skip").onclick = (e) => { e.stopPropagation(); showIntroTitle(); };
    $("#btn-intro-start").onclick = (e) => { e.stopPropagation(); sfx("click"); startNewRun(); };

    // HUD
    $("#btn-bgm").onclick = () => { audio.toggle(); };
    $("#btn-menu").onclick = () => { sfx("click"); openModal("modal-menu"); };

    // v2.0 하단 RPG 네비게이션바
    $$("#bottom-nav button").forEach((b) => { b.onclick = () => switchTab(b.dataset.nav); });

    // v2.0 파티 탭: 대화 / 선물 + v3.0 인연 스토리
    $("#panel-party").addEventListener("click", (e) => {
      const bd = e.target.closest("[data-bond]"); if (bd) { openBond(bd.dataset.bond); return; }
      const t = e.target.closest("[data-talk]"); if (t) { partyAction("talk", t.dataset.talk); return; }
      const g = e.target.closest("[data-gift]"); if (g) { partyAction("gift", g.dataset.gift); }
    });
    // v2.0 기록 탭: 서브탭 · 아이템 사용 · 엔딩 도감 열기
    $("#panel-record").addEventListener("click", (e) => {
      const tb = e.target.closest("[data-rectab]"); if (tb) { recordTab = tb.dataset.rectab; sfx("click"); renderRecord(); return; }
      const use = e.target.closest("[data-use-item]"); if (use) { useItemOutside(use.dataset.useItem); return; }
      if (e.target.closest("#rec-open-archive")) { sfx("click"); openArchive("screen-game"); }
    });
    // v2.0 GM 패널 버튼 (동적 렌더링 → 이벤트 위임)
    $("#gm-body").addEventListener("click", (e) => {
      if (e.target.closest("#gm-pass-toggle")) {
        prefs.gmPass = !prefs.gmPass; savePrefs(); renderGm(); applyGmUi(); sfx("click");
        toast(prefs.gmPass ? "👑 GM 프리패스 ON — 모든 선택지 해금" : "GM 프리패스 OFF");
        return;
      }
      if (e.target.closest("#gm-warp-go")) { gmWarpTo($("#gm-warp-select").value); return; }
      const a = e.target.closest("[data-gm]"); if (a) { gmAction(a.dataset.gm); return; }
      const en = e.target.closest("[data-gm-ending]"); if (en) { previewEnding(en.dataset.gmEnding); }
    });

    // 오버레이 닫기 (배경 클릭 or X)
    $$(".overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target !== ov || ov.id === "combat-layer") return;
        if (ov.id === "modal-bond") { closeBond(); return; }
        ov.classList.add("hidden");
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

    // 상점
    $$("#modal-shop .shop-tabs button").forEach((b) => { b.onclick = () => { shopTab = b.dataset.tab; renderShop(); sfx("click"); }; });
    $("#shop-body").addEventListener("click", onShopClick);

    // 메뉴
    $("#menu-resume").onclick = () => { closeModal("modal-menu"); };
    $("#menu-archive").onclick = () => { closeModal("modal-menu"); openArchive("screen-game"); };
    $("#menu-help").onclick = () => { closeModal("modal-menu"); openModal("modal-help"); };
    $("#menu-bgm").onclick = () => { audio.toggle(); };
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
      if (e.key === "Escape") { $$(".overlay").forEach((m) => { if (m.id !== "combat-layer") m.classList.add("hidden"); }); }
      if ($("#screen-game").classList.contains("active") && !combat && st) {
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
    const label = prefs.bgm ? "🎵" : "🔇";
    const t = $("#btn-title-bgm"); if (t) t.textContent = prefs.bgm ? "🎵 BGM ON" : "🔇 BGM OFF";
    const g = $("#btn-bgm"); if (g) g.innerHTML = `${label}<span>BGM</span>`;
    const m = $("#menu-bgm"); if (m) m.textContent = prefs.bgm ? "🔇 BGM 끄기" : "🎵 BGM 켜기";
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
        if (c.sponsor && !STORY.constellations[c.sponsor]) errs.push(`${tag} sponsor missing: ${c.sponsor}`);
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
    const compCount = Object.keys(STORY.companions).length;
    const allyCount = Object.values(STORY.companions).filter((c) => c.ally).length;
    return { scenes: ids.size, reachable: seen.size, endingsReachable: [...endingsReach], errors: errs, choices: choiceCount, companions: compCount, allies: allyCount, bondStories: Object.keys(bondStories).length, bondStages, bondChoices, dialogueQuotes: qTotal, dialogueMapped: qMapped, dialogueUnmapped: qUnmapped, ai: aiInfo };
  };

  /* ───────────── 부트 ───────────── */
  function boot() {
    archive = loadArchive();
    prefs = loadPrefs();
    audio.init();
    preloadArt();
    bind();
    updateBgmButtons();
    const s = readSave();
    hasSave = !!s;
    if (hasSave) { const a = STORY.acts[s.act - 1] || STORY.acts[0]; $("#btn-continue").classList.remove("hidden"); $("#btn-continue").textContent = `▶ 이어하기 — ${a.sub} ${a.name}`; }
    updateTitleProgress();
    showScreen("screen-title");
    registerSW();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})();
