/* ============================================================
   멸망의 각본: 마지막 독자 — 세계관 / 시스템 데이터
   (100% 오리지널 세계관·캐릭터)
   ============================================================ */
window.STORY = window.STORY || {};

STORY.meta = {
  title: "멸망의 각본",
  subtitle: "마지막 독자",
  version: "1.0.0",
  startScene: "a1_start",
  startStats: { hp: 100, hpMax: 100, san: 100, sanMax: 100, coin: 0, str: 9, agi: 8, know: 9, insight: 10 }
};

/* ------------------------------------------------------------
   성좌 (Constellations) — 4
   ------------------------------------------------------------ */
STORY.constellations = {
  night: {
    id: "night", name: "밤의 관찰자", glyph: "🌌", color: "#8ea2ff",
    tag: "냉정한 관찰",
    desc: "모든 것을 조용히 지켜보며, 감정에 휘둘리지 않는 냉정한 판단에 흥미를 느낀다.",
    likes: "냉정한 판단 · 분석 · 지식",
    contract: {
      name: "냉정한 시선",
      desc: "통찰 +2. 모든 공격의 치명타 확률 +10%.",
      fx: { insight: 2 }
    },
    cheatLine: "…계속 지켜보겠다. 흥미로운 독자여."
  },
  judge: {
    id: "judge", name: "불멸의 심판자", glyph: "🔥", color: "#ff7a4d",
    tag: "정면 돌파",
    desc: "불꽃과 함께 타오르는 심판. 물러서지 않고 정면에서 맞서는 자에게만 관심을 준다.",
    likes: "정면 승부 · 의리 · 희생",
    contract: {
      name: "심판의 불꽃",
      desc: "근력 +2. 모든 공격 피해 +12%.",
      fx: { str: 2 }
    },
    cheatLine: "좋다! 그 불꽃을 꺼뜨리지 마라!"
  },
  scale: {
    id: "scale", name: "균형의 저울", glyph: "⚖️", color: "#f2c14e",
    tag: "공정한 거래",
    desc: "모든 것의 무게를 재는 존재. 공정한 거래와 현명한 분배, 균형 잡힌 선택을 좋아한다.",
    likes: "거래 · 분배 · 타협",
    contract: {
      name: "저울의 계약",
      desc: "획득하는 코인 +20%. 상점 가격 -12%.",
      fx: {}
    },
    cheatLine: "그 무게라면… 손익이 맞는다. 거래 성립이다."
  },
  mask: {
    id: "mask", name: "웃는 가면을 쓴 자", glyph: "🎭", color: "#b07cff",
    tag: "속임수와 여백",
    desc: "웃는 가면 뒤의 진심을 아무도 모른다. 남들이 보지 않는 길, 속임수와 숨겨진 문장을 즐긴다.",
    likes: "기습 · 숨겨진 길 · 밀약",
    contract: {
      name: "가면의 속삭임",
      desc: "민첩 +2. 회피 확률 +10%. 가면 전용 선택지가 열린다.",
      fx: { agi: 2 }
    },
    cheatLine: "후후… 재밌는 걸 보여줘야 할 텐데?"
  }
};

/* ------------------------------------------------------------
   동료 (Companions) — 4
   ------------------------------------------------------------ */
STORY.companions = {
  seoha: {
    id: "seoha", name: "윤서하", role: "전직 응급실 간호사", glyph: "🩺", color: "#63d8ce",
    img: "assets/seoha.jpg",
    line: "살릴 수 있는 사람부터 살려요. 순서가 틀리면 다 잃어요.",
    assist: { name: "응급 처치", desc: "최대 체력의 28% 회복 + 멘탈 8", need: 15 }
  },
  dojin: {
    id: "dojin", name: "강도진", role: "전직 소방관", glyph: "🔥", color: "#ff8a4c",
    img: "assets/dojin.jpg",
    line: "불이면 내가 끄고, 사람이면 내가 꺼내. 으샤!"
    , assist: { name: "강철 주먹", desc: "적에게 큰 단일 피해", need: 15 }
  },
  miso: {
    id: "miso", name: "한미소", role: "각본 해독자 · 고3", glyph: "📓", color: "#b58cff",
    img: "assets/miso.jpg",
    line: "저… 이 문장, 읽을 수 있어요. 성좌들이 쓰는 글자예요."
    , assist: { name: "가면의 진짜 얼굴", desc: "적 1턴 기절 + 약점 노출(2턴)", need: 15 }
  },
  hyunwoo: {
    id: "hyunwoo", name: "백현우", role: "전직 전략 컨설턴트", glyph: "🖋️", color: "#b9c6da",
    img: "assets/hyunwoo.jpg",
    line: "감정은 비용이고, 선택은 투자입니다. 나는 늘 수익률을 봅니다."
    , assist: { name: "한 수 앞의 수", desc: "적 공격 -30%(2턴) + 코인 +30", need: 15 }
  }
};

/* ------------------------------------------------------------
   스킬 (Skills)
   ------------------------------------------------------------ */
STORY.skills = {
  s_edit: {
    id: "s_edit", name: "문장 교정", icon: "✏️", cd: 1, type: "attack", mult: 1.5,
    desc: "교정연필로 빈칸을 고쳐 쓴다. 150% 피해.", price: 0
  },
  s_read: {
    id: "s_read", name: "틈새 읽기", icon: "📖", cd: 2, type: "expose", mult: 0.6,
    desc: "적의 약점을 읽어 노출(2턴, 받는 피해 +60%). 60% 피해.", price: 120
  },
  s_slash: {
    id: "s_slash", name: "베어 쓰기", icon: "⚔️", cd: 2, type: "attack", mult: 2.1,
    desc: "문장을 칼처럼 휘두른다. 210% 피해.", price: 130
  },
  s_guard: {
    id: "s_guard", name: "방어의 문장", icon: "🛡️", cd: 2, type: "guard",
    desc: "이번 턴 받는 피해 -65%, 멘탈 +5, 다음 공격 +25%.", price: 90
  },
  s_heal: {
    id: "s_heal", name: "응급 처치", icon: "💉", cd: 3, type: "heal",
    desc: "최대 체력의 30% 회복 + 멘탈 6.", price: 150
  },
  s_mask: {
    id: "s_mask", name: "가면의 한 걸음", icon: "🎭", cd: 3, type: "dodge",
    desc: "적의 공격을 확정 회피하고 120% 반격.", price: 190, tier: 2
  },
  s_final: {
    id: "s_final", name: "마지막 문장", icon: "🌟", cd: 4, type: "attack", mult: 3.0, pierce: 0.5,
    desc: "각본의 마지막 한 줄. 300% 피해(방어력 절반 무시).", price: 260, tier: 2
  }
};

/* ------------------------------------------------------------
   아이템 (Items)
   ------------------------------------------------------------ */
STORY.items = {
  "응급키트": { name: "응급키트", icon: "🧰", desc: "전투 중 최대 체력의 40% 회복.", price: 55, use: "heal" },
  "안정제": { name: "안정제", icon: "💊", desc: "멘탈 25 회복.", price: 45, use: "san" },
  "여분의 페이지": { name: "여분의 페이지", icon: "📄", desc: "전투에서 체력이 0이 될 때 1회 자동 부활(35%).", price: 160, use: "revive" }
};

/* ------------------------------------------------------------
   상점 설정
   ------------------------------------------------------------ */
STORY.shop = {
  statNames: { str: "근력", agi: "민첩", know: "지식", insight: "통찰" },
  statIcons: { str: "💪", agi: "🌀", know: "📚", insight: "👁️" },
  statCost: (bought) => 35 + bought * 15,
  hpCost: (bought) => 45 + bought * 15,
  sanCost: (bought) => 40 + bought * 15,
  discount: 0.12
};

/* ------------------------------------------------------------
   전투 적 (Enemies) — 6
   ------------------------------------------------------------ */
STORY.enemies = {
  e_hound: {
    id: "e_hound", name: "각본의 사냥개", title: "제1막 문턱의 포식자", img: "assets/subway.jpg", color: "#e04444",
    hp: 68, atk: 10, def: 1, specialEvery: 3, specialMult: 1.5, specialName: "핏빛 돌진",
    intro: "붉은 문틈에서 기어 나온 사냥개가 이빨을 드러낸다. 종이 냄새와 핏빛이 뒤섞인 숨결이 목덜미를 스친다.",
    winNext: "a1_after_hound", loseNext: "a1_rescue", reward: { coin: 80 },
    mods: [
      { flag: "hound_weak", hpMult: 0.75, atkDelta: -1, note: "약점을 읽었다 — 사냥개의 체력 -25%" },
      { flag: "hound_coop", hpMult: 0.8, note: "서하와 협공 — 사냥개의 체력 -20%" }
    ]
  },
  e_acolyte: {
    id: "e_acolyte", name: "재판관의 대리", title: "각본의 사도", img: "assets/gate.jpg", color: "#e04444",
    hp: 135, atk: 15, def: 3, specialEvery: 3, specialMult: 1.5, specialName: "심판의 낙인",
    intro: "가면 아래에서 갈라진 목소리가 흘러나온다. “규정 위반자를 처형한다.” 사도의 깃펜이 검처럼 번뜩인다.",
    winNext: "a2_after_raid", loseNext: "a2_raid_rescue", reward: { coin: 150 },
    mods: [
      { flag: "acolyte_weak", hpMult: 0.72, atkDelta: -2, note: "암호문 해독 — 사도의 약점을 꿰뚫었다" }
    ]
  },
  e_priest: {
    id: "e_priest", name: "거울 사제", title: "제2막의 수호자", img: "assets/constellations.jpg", color: "#f2c14e",
    hp: 230, atk: 18, def: 4, specialEvery: 3, specialMult: 1.55, specialName: "거울 심판",
    intro: "거울 조각이 사제의 얼굴을 수백 겹으로 비춘다. 그 안에서 당신의 선택들이 하나씩 되돌아 흐른다.",
    winNext: "a2_after_boss", loseNext: "a2_boss_lose", reward: { coin: 260 },
    mods: [
      { flag: "priest_weak", hpMult: 0.82, atkDelta: -3, note: "거울의 각도를 읽었다 — 사제의 힘이 흔들린다" },
      { flag: "priest_read", hpMult: 0.85, note: "이름을 올린 진심 — 사제가 흔들린다" }
    ]
  },
  e_jester: {
    id: "e_jester", name: "웃는 광대", title: "가면 성좌의 사도", img: "assets/boss-mask.jpg", color: "#b07cff",
    hp: 300, atk: 21, def: 5, specialEvery: 3, specialMult: 1.55, specialName: "가면 잔치",
    intro: "광대가 공중에 가면들을 던져 올린다. 웃음소리가 무대 전체를 흔든다. “주인공이 이리 간단한 표정이어도 되나?”",
    winNext: "a3_after_boss", loseNext: "a3_lose", reward: { coin: 420 },
    mods: [
      { flag: "jester_weak", hpMult: 0.82, atkDelta: -2, note: "가면의 진짜 얼굴을 읽었다 — 광대의 연기가 금이 간다" }
    ]
  },
  e_executor: {
    id: "e_executor", name: "마지막 집행관", title: "각본의 문지기", img: "assets/tower.jpg", color: "#ff7a4d",
    hp: 400, atk: 24, def: 6, specialEvery: 3, specialMult: 1.6, specialName: "삭제의 검",
    intro: "강철 가면의 집행관이 인쇄탑의 계단을 내려온다. 갑옷 틈마다 지워진 이름들이 파문처럼 일렁인다.",
    winNext: "a4_after_executor", loseNext: "a4_executor_lose", reward: { coin: 600 },
    mods: [
      { flag: "executor_weak", hpMult: 0.8, atkDelta: -3, note: "동료들의 포위 — 집행관의 체력과 공격력이 약해졌다" }
    ]
  },
  e_author: {
    id: "e_author", name: "각본가", title: "최종화의 집필자", img: "assets/boss-author.jpg", color: "#ffd479",
    hp: 560, atk: 28, def: 7, specialEvery: 3, specialMult: 1.55, specialName: "백지화",
    intro: "하늘을 가득 채운 원고가 회오리친다. 얼굴 없는 작가가 황금 펜을 들어 올린다. “마지막 문장을 쓸 시간이다, 독자여.”",
    winNext: "a5_final", loseNext: "a4_boss_lose", reward: { coin: 0 },
    phaseAt: 0.5, phaseAtk: 6, phaseLine: "“아직이다. 나는 아직 끝나지 않았다.” — 각본가의 펜이 타오른다!",
    mods: [
      { flag: "full_script", hpMult: 0.88, atkDelta: -2, note: "세 장의 각본 파편 — 세계의 문장이 당신 편에 서 있다" }
    ]
  }
};

/* ------------------------------------------------------------
   엔딩 (Endings) — 7
   ------------------------------------------------------------ */
STORY.endingOrder = ["e_true", "e_hidden", "e_lonely", "e_sacrifice", "e_betrayal", "e_puppet", "e_erased"];
STORY.endings = {
  e_true: {
    no: 1, id: "e_true", name: "각본 밖의 새벽", tag: "TRUE ENDING", type: "진 엔딩",
    img: "assets/finale.jpg", color: "#ffd479",
    desc: "세 장의 파편과 동료들의 손을 잡고, 각본의 마지막 페이지를 넘겨 '각본 밖'의 아침으로 걸어 나온다.",
    hint: "각본 파편 3장 · 각본가의 속내 · 모든 동료의 신뢰 30 이상",
    seal: "TRUE"
  },
  e_hidden: {
    no: 2, id: "e_hidden", name: "무대 뒤의 독자", tag: "HIDDEN ENDING", type: "숨겨진 엔딩",
    img: "assets/theater.jpg", color: "#b07cff",
    desc: "무대 뒤의 빈 페이지로 걸어 들어간다. 관객도 작가도 없는 곳에서, 당신은 처음으로 '자기 자신의 이야기'를 읽는다.",
    hint: "무대 뒤의 진실 + 빈 페이지의 해독",
    seal: "SECRET"
  },
  e_lonely: {
    no: 3, id: "e_lonely", name: "마지막 장의 왕", tag: "ENDING", type: "고독한 군주 엔딩",
    img: "assets/tower.jpg", color: "#8ea2ff",
    desc: "모든 힘을 거두어 혼자 각본을 이어 쓴다. 서울은 완전해지지만, 무대 위에는 영원히 한 사람만 남는다.",
    hint: "최종 선택에서 각본을 혼자 이어 쓰기",
    seal: "LONE"
  },
  e_sacrifice: {
    no: 4, id: "e_sacrifice", name: "꺼진 등대", tag: "ENDING", type: "희생 엔딩",
    img: "assets/cover.jpg", color: "#ff7a4d",
    desc: "각본의 심장을 찢어 무대를 끝낸다. 서울에 아침이 오고, 사람들은 당신의 이름을 기억하지 못한 채 살아간다.",
    hint: "최종 선택에서 각본의 심장을 찢기",
    seal: "SACRIFICE"
  },
  e_betrayal: {
    no: 5, id: "e_betrayal", name: "두 번째 펜", tag: "BAD ENDING", type: "배신 엔딩",
    img: "assets/hyunwoo.jpg", color: "#b9c6da",
    desc: "백현우의 펜을 받아들인 순간, 각본은 주인을 바꾼다. 당신은 새로운 작가가 되고, 그는 새로운 주인공이 된다.",
    hint: "최종 선택에서 두 번째 펜을 받아들이기",
    seal: "BAD"
  },
  e_puppet: {
    no: 6, id: "e_puppet", name: "영원한 배역", tag: "BAD ENDING", type: "꼭두각시 엔딩",
    img: "assets/boss-mask.jpg", color: "#b07cff",
    desc: "성좌들의 박수 소리에 정신이 녹아내린다. 당신은 영원히 무대 위에서 같은 장면을 반복하는 배역이 된다.",
    hint: "멘탈이 0이 되거나, 최종 선택에서 꼭두각시가 되기",
    seal: "PUPPET"
  },
  e_erased: {
    no: 7, id: "e_erased", name: "지워진 인물", tag: "GAME OVER", type: "소멸 엔딩",
    img: "assets/gate.jpg", color: "#e04444",
    desc: "체력이 다한 당신의 이름이 원고에서 지워진다. 각본은 아무 일 없었다는 듯 다음 문장을 이어 쓴다.",
    hint: "체력이 0이 되면",
    seal: "ERASED"
  }
};

/* ------------------------------------------------------------
   막 (Acts) — 5
   ------------------------------------------------------------ */
STORY.acts = [
  { n: 1, name: "붉은 종착역", sub: "제1막", img: "assets/subway.jpg" },
  { n: 2, name: "무너진 서울", sub: "제2막", img: "assets/seoul-ruin.jpg" },
  { n: 3, name: "별들의 극장", sub: "제3막", img: "assets/theater.jpg" },
  { n: 4, name: "각본의 심장", sub: "제4막", img: "assets/tower.jpg" },
  { n: 5, name: "마지막 페이지", sub: "최종막", img: "assets/finale.jpg" }
];

/* ------------------------------------------------------------
   시네마틱 인트로
   ------------------------------------------------------------ */
STORY.intro = [
  { bg: "assets/subway.jpg", tag: "23:47 — 서울 지하철 3호선, 막차", text: "터널 한가운데. 막차가 요란한 금속음을 내며 멈춰 섰다.\n형광등이 두어 번 깜빡이고, 손잡이들이 일제히 흔들린다." },
  { bg: "assets/gate.jpg", tag: "그리고, 하늘에서 목소리가 내렸다", text: "“서울 전역이 하나의 무대로 지정되었습니다.”\n차창 밖 터널 벽면에 거대한 붉은 글씨가 스며 나온다.\n[SYSTEM] 각본 제1막이 시작됩니다." },
  { bg: "assets/cover.jpg", tag: "등장인물: 서울에 남은 1,342명", text: "사람들은 비명을 지르고, 서로를 의심하고, 무릎을 꿇었다.\n그러나 한 사람만은 그 글씨를 ‘읽을 수 있었다’.\n야간 교정자, 한결. 스물아홉의 평범한 직장인." },
  { bg: "assets/hero.jpg", tag: "마지막 독자", text: "눈앞에 떠오른 건 공포가 아니라, 끝나지 않은 문장이었다.\n빈칸 하나. — 여기에 당신의 이름을 쓸 수 있을지도 모른다.\n[SYSTEM] ‘각본’이 당신을 관찰하고 있습니다." }
];

/* ------------------------------------------------------------
   상점 판매 목록 (tier 2는 shop_tier2 또는 가면 계약 등으로 해금)
   ------------------------------------------------------------ */
STORY.shopSkills = ["s_read", "s_guard", "s_slash", "s_heal", "s_mask", "s_final"];
STORY.shopItems = ["응급키트", "안정제", "여분의 페이지"];

/* ------------------------------------------------------------
   엔딩 도감용 경로 지도
   ------------------------------------------------------------ */
STORY.routeMap = [
  { act: 1, title: "붉은 종착역", nodes: ["각본의 시작", "사냥개", "첫 정산 · 성좌 계약", "문지기 무명"] },
  { act: 2, title: "무너진 서울", nodes: ["한강대교", "별빛 보관소", "백현우", "탈출 열차", "거울 사제"] },
  { act: 3, title: "별들의 극장", nodes: ["관객석", "저울의 방", "성좌 시장", "배심원의 폭로", "무대 뒤", "웃는 광대"] },
  { act: 4, title: "각본의 심장", nodes: ["인쇄탑", "마지막 불씨", "각본가의 방", "진실", "마지막 집행관", "각본가"] },
  { act: 5, title: "마지막 페이지", nodes: ["마지막 문장", "7개의 엔딩"] }
];
