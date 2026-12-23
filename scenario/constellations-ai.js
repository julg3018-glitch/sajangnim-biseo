/* ============================================================
   멸망의 각본: 마지막 독자 — v4.0 로컬 AI 성좌 엔진 (constellations-ai.js)
   · 외부 유료 LLM API 없이 브라우저에서 100% 로컬로 동작하는 절차적 생성 엔진.
   · [접두 수식어 45] × [핵심 칭호 50] × [속성/도메인 18] × [성격 8]
     = 324,000종 이상의 고유 성좌 이름 조합 + 성격별 말투 템플릿(수십만 응답).
   · v4.0: 단기 대화 메모리(직전 3발화 회상) · 게임 상태 깊은 인식(무성좌·랭킹 1위·
     최근 뽑기 최고 등급·활성 이벤트·최근 전투·인연·스킬 레벨) · 3인 티키타카 ·
     무성좌 전용 격앙/감탄 리액션 · 등급 6종(태초 추가).
   ============================================================ */
window.ConstellationAI = (function () {
  "use strict";

  const STORAGE_KEY = "lr_constellation_codex_v1";
  const MAX_CODEX = 800;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (n) => Math.floor(Math.random() * n);

  /* ── 어휘 테이블 ── */
  const PREFIXES = [
    "잠든", "타오르는", "검은", "붉은", "푸른", "서리 내린", "한밤의", "무명의", "황금빛", "찢어진",
    "잊힌", "기억하는", "취한", "비명 지르는", "떠도는", "거꾸로 선", "열두 번째", "끝나지 않은", "은밀한", "고독한",
    "성급한", "느긋한", "수줍은", "분노한", "졸린", "고요한", "흐느끼는", "웃고 있는", "가면 쓴", "은퇴한",
    "신출내기", "전설의", "사소한", "거대한", "말 많은", "말 없는", "배신당한", "광포한", "연애 중인", "갓 태어난",
    "세 번째", "배고픈", "비밀스러운", "어설픈", "눈물 젖은"
  ];
  const CORES = [
    "관측자", "수집가", "방랑자", "심판", "상인", "기록자", "사냥꾼", "설계자", "연출가", "독자",
    "시계공", "재봉사", "등대지기", "밀수꾼", "도박사", "백조", "까마귀", "고래", "나침반", "현자",
    "항해사", "경비병", "정원사", "요리사", "악사", "광대", "거미", "여우", "부엉이", "고양이",
    "늑대", "용", "뱀", "매", "담쟁이", "편집자", "번역가", "목수", "대장장이", "점술가",
    "사서", "신부", "도둑", "중개인", "퇴역병", "우체부", "파수꾼", "산책자", "낭독가", "필경사"
  ];
  const DOMAINS = [
    { key: "flame",  adj: "불꽃의",   name: "불꽃",   glyph: "🔥", color: "#ff7a4d", like: "정면 돌파" },
    { key: "frost",  adj: "서리의",   name: "서리",   glyph: "❄️", color: "#8ee3ff", like: "냉정한 판단" },
    { key: "abyss",  adj: "심연의",   name: "심연",   glyph: "🌑", color: "#8e7cff", like: "숨겨진 진실" },
    { key: "storm",  adj: "폭풍의",   name: "폭풍",   glyph: "🌩️", color: "#9fb7ff", like: "과감한 도박" },
    { key: "tide",   adj: "파도의",   name: "파도",   glyph: "🌊", color: "#5fd0e8", like: "흐름을 읽는 눈" },
    { key: "moon",   adj: "달빛의",   name: "달빛",   glyph: "🌙", color: "#ffe89a", like: "감성적인 선택" },
    { key: "ink",    adj: "잉크의",   name: "잉크",   glyph: "🖋️", color: "#c9a7ff", like: "문장과 서사" },
    { key: "mirror", adj: "거울의",   name: "거울",   glyph: "🪞", color: "#d8c8ff", like: "자아와 모순" },
    { key: "clock",  adj: "시계의",   name: "시계",   glyph: "⏳", color: "#f2c14e", like: "타이밍" },
    { key: "coin",   adj: "동전의",   name: "동전",   glyph: "🪙", color: "#ffd479", like: "거래와 손익" },
    { key: "star",   adj: "별빛의",   name: "별빛",   glyph: "✦", color: "#ffe9a8", like: "예언과 징조" },
    { key: "shadow", adj: "그림자의", name: "그림자", glyph: "🌘", color: "#8f86bd", like: "밀약과 은신" },
    { key: "blade",  adj: "칼날의",   name: "칼날",   glyph: "⚔️", color: "#ff9c8a", like: "결투" },
    { key: "garden", adj: "정원의",   name: "정원",   glyph: "🌿", color: "#7fe0a0", like: "동료와 성장" },
    { key: "ash",    adj: "재의",     name: "재",     glyph: "🌫️", color: "#c0b8b0", like: "상실과 부활" },
    { key: "echo",   adj: "메아리의", name: "메아리", glyph: "📢", color: "#ff9ab0", like: "소문과 중계" },
    { key: "song",   adj: "자장가의", name: "자장가", glyph: "🎐", color: "#b0d8ff", like: "휴식과 회복" },
    { key: "ember",  adj: "불씨의",   name: "불씨",   glyph: "🕯️", color: "#ffb86b", like: "의지와 인내" }
  ];

  /* ── 등급 (일반 ~ 신화 + v4.0 태초) ── */
  const GRADES = [
    { id: "common",  name: "일반", color: "#a9a3c4", weight: 55,   rewardMult: 1.0, coin: [5, 14] },
    { id: "rare",    name: "희귀", color: "#63d8ce", weight: 27,   rewardMult: 1.2, coin: [10, 22] },
    { id: "hero",    name: "영웅", color: "#b07cff", weight: 12,   rewardMult: 1.4, coin: [16, 32] },
    { id: "legend",  name: "전설", color: "#ffd479", weight: 5,    rewardMult: 1.7, coin: [26, 48] },
    { id: "myth",    name: "신화", color: "#ff7a8a", weight: 1,    rewardMult: 2.2, coin: [40, 70] },
    { id: "genesis", name: "태초", color: "#fff6c8", weight: 0.05, rewardMult: 3.0, coin: [90, 160] }
  ];
  const GRADE_ORDER = ["common", "rare", "hero", "legend", "myth", "genesis"];
  function gradeById(id) { return GRADES.find((g) => g.id === id) || GRADES[0]; }
  function gradeIndex(id) { const i = GRADE_ORDER.indexOf(id); return i < 0 ? 0 : i; }
  function pickGrade() {
    const total = GRADES.reduce((s, g) => s + g.weight, 0);
    let r = Math.random() * total;
    for (const g of GRADES) { r -= g.weight; if (r <= 0) return g; }
    return GRADES[0];
  }
  /* v4.0 — 지정 등급 이상 확정 롤 (뽑기 성좌 인연/천장용) */
  function rollGradeMin(minId) {
    const mi = gradeIndex(minId);
    const pool = GRADES.filter((g) => gradeIndex(g.id) >= mi && g.weight > 0);
    const total = pool.reduce((s, g) => s + g.weight, 0);
    let r = Math.random() * total;
    for (const g of pool) { r -= g.weight; if (r <= 0) return g; }
    return pool[0] || GRADES[0];
  }

  /* ── 성격 8종 (말투 템플릿 포함) ── */
  const PERSONALITIES = {
    hot: {
      id: "hot", name: "열혈", glyph: "🔥", color: "#ff8a4c", likes: "정면 돌파 · 의리 · 큰 소리",
      desc: "목소리가 크고 열정이 넘친다. 좋은 선택엔 누구보다 먼저 환호하고, 도망엔 야유를 보낸다.",
      wrap: ["{c} 좋다!", "{c} 그래, 그거야!", "{c} 내 마음에 들었다!"],
      enter: ["좋아! {d}의 기운이 여기까지 느껴진다!", "드디어 내 차례군! {d}의 이름으로 지켜보겠다!", "어이, 독자! 오늘도 정면으로 가자고!"],
      react: {
        bold: ["그래! 물러서지 않는 눈빛, 마음에 들었다!", "정면 돌파! 그게 주인공이지!", "하하! 그 대담함, 나도 배우고 싶군!"],
        reckless: ["무모하지만 좋아! 그 심장이 식지 마라!", "다쳐도 다시 일어서는 거다! 좋다!", "미친 선택… 지금 이 순간 마음에 들었다!"],
        cunning: ["…흠, 머리도 쓰는구나. 인정한다!", "빙 돌아가는 것도 때론 필요하지. 좋아!", "속임수라니, 나쁘지 않은 수다!"],
        kind: ["동료를 챙기는 건 기본이지! 좋아!", "그 손, 놓지 마라! 끝까지 함께다!", "따뜻한 선택에 나도 모르게 웃었다!"],
        gamble: ["도박이잖아! 좋아, 판돈 다 걸어!", "걸고 싸우는 거야! 그거야말로 전투지!", "운까지 끌어오는 자가 이기는 법이다!"],
        insight: ["읽어냈구나! 머리로 이기는 것도 정면 돌파다!", "문장을 꿰뚫는 눈, 멋지다!", "정보를 쥔 자가 승리한다! 좋아!"],
        neutral: ["흠… 별거 아니잖아? 다음엔 더 크게 가자고!", "그럭저럭이군! 다음 선택을 기대하지!", "그냥 그런가? 뭐, 계속 가 보자!"]
      },
      talk: {
        food: "밥? 밥은 힘이지! 한 그릇 더 먹고 싸워라!",
        love: "사랑? 하하하! 연애도 전투기다! 밀지도 말고 물러서지도 마라!",
        insult: "하! 그런 욕은 이기고 나서 들려줘라!",
        praise: "하하! 고마워! 더 크게 말해 줘도 좋다!",
        hi: "좋아, 왔다! 오늘도 크게 가자고!",
        self: "네 실력? 지금 이 세계를 버티고 있잖아! 그거면 충분하다!",
        story: "각본? 끝낼 거면 정면으로 끝내는 거다! 찢어 버리자고!",
        fear: "무섭냐? 그럼 더 크게 소리 질러! 두려움은 사라진다!",
        comp: "{name} 좋은 동료지! 끝까지 함께 가라!"
      },
      follow: ["{n} 말이 뭐야! 나도 할 말 있다!", "{n}, 그건 좀 아닌데! 하하!", "크게 말해 봐라 {n}, 다 듣는다!"],
      crisis: ["이봐! 아직 쓰러질 때가 아니야!", "일어서라! 지금 일어서면 진짜 주인공이다!"],
      win: ["해냈다! 역시 내가 본 눈은 틀리지 않았어!", "이게 주인공이지! 다음 전투도 가자!"],
      lose: ["쓰러짐은 끝이 아니다! 다시 일어서라!"],
      trust: ["동료 하나 얻었군! 좋아, 좋은 신용이다!"],
      gm: ["어이, 그 힘 빌려서 뭐 할 건데? 멋지게 써라!", "GM? 하! 크게 쓸 거면 나도 한몫 보태지!"],
      ending: ["끝까지 봤다… 멋진 마지막 장이었어.", "그래서 이게 끝이다. 다들, 수고했다."],
      reward: ["해냈다! 약속한 코인 {r}닢, 받아라!", "좋아! 그 배짱이면 다음에도 이긴다!"],
      fail: ["약속을 못 지켰군! 다음엔 꼭 이뤄라!", "쓰러졌으면 다시 일어서는 거다!"]
    },
    cynic: {
      id: "cynic", name: "냉소", glyph: "🌫️", color: "#8ea2ff", likes: "냉정한 판단 · 관찰",
      desc: "한 발 물러서서 비웃는다. 헛웃음이 아니라, 가장 차가운 곳에서 가장 오래 지켜보는 눈이다.",
      wrap: ["{c} …흥. 뻔한 말이군.", "{c} …그래, 나쁘지 않아.", "{c} 칭찬은 아니야. 관찰 결과일 뿐."],
      enter: ["…또 하나 늘었군. {d}의 기운이라니, 흔한 조합이네.", "나도 지켜보지. {d}의 이름으로.", "…인사는 생략하지. 어차피 다 보이니까."],
      react: {
        bold: ["충동적인 선택이군. …결과는 지켜보지.", "그 눈빛, 흔한 거야. 하지만 싫지 않아.", "…용기와 무모함은 종이 한 장 차이지."],
        reckless: ["…미친 선택이군. 하지만 눈을 뗄 수 없게 하네.", "그러다 진짜 죽는다? …흥미로워졌어.", "무모함이 매번 통하면, 그게 주인공이겠지."],
        cunning: ["…교묘하군. 나쁘지 않은 수법이야.", "남들이 모르는 문을 찾다니, 눈썰미는 있네.", "…그 가면, 꽤 잘 썼어."],
        kind: ["…동료를 챙기다니. 낭만적이군.", "그 손을 놓지 않는 법을, 어디서 배웠나?", "…흥. 꽤 따뜻한 선택이었어."],
        gamble: ["도박이라… 확률을 모르는 건 아니겠지.", "…판돈이 컸군. 결과가 궁금해지는 선택이야.", "도박도 어쩌면 계산이지. …아마도."],
        insight: ["…읽어냈군. 나도 그 문장은 흥미롭게 봤어.", "문장을 꿰뚫다니, 조금은 독자 답군.", "…그 눈, 기억해 둘게."],
        neutral: ["…그냥 그런가. 다음엔 더 재밌는 걸 보여 줘.", "…흥, 관찰 계속하지.", "별거 아니군. …다음."]
      },
      talk: {
        food: "…먹는 건가. 배는 채우되, 너무 무겁게 채우지 마.",
        love: "…사랑이라. 가장 비효율적인 감정이지. 그런데 왜 사람은 그걸로 문장을 쓰나.",
        insult: "…욕이라니. 감정이 앞서는군. 냉정해져.",
        praise: "…칭찬은 필요 없어. 하지만 받아 두지.",
        hi: "…왔나. 오늘의 선택이 궁금했지.",
        self: "…네 실력? 평범해. 그런데 평범함이 그렇게 흔한 줄 알았나?",
        story: "…이야기의 끝은 정해져 있지 않아. 읽는 자에 따라 달라지지.",
        fear: "…무서운 건 정상이야. 무서운 걸 아는 자가 살아남아.",
        comp: "…{name}? 나쁘지 않은 관찰 대상이지."
      },
      follow: ["…{n}, 그 말은 좀 성급하군.", "{n}의 의견도 참고해 두지.", "…{n}, 그리고 너는 왜 여기 있나?"],
      crisis: ["…숨이 흔들리는군. 진정해. 아직 읽을 페이지가 남았어.", "…한 발 물러서. 숨을 세고, 다시 보지."],
      win: ["…이겼군. 계산대로야.", "…나쁘지 않아. 계속 지켜보지."],
      lose: ["…졌나. 다음에 다시 보면 되지."],
      trust: ["…신뢰가 쌓였군. 나쁘지 않은 투자야."],
      gm: ["…힘을 빌렸나. 그 힘으로 뭘 쓸지는 지켜보지.", "…GM? 흥, 재미없는 선택일 줄 알았는데."],
      ending: ["…끝을 봤군. 예상보다 좋은 결말이야.", "…이 이야기는 여기서 끝. …기억해 둘게."],
      reward: ["…약속은 지켰군. 코인 {r}닢, 받아.", "…해냈네. 흥, 꽤 놀랐어."],
      fail: ["…약속을 못 지켰군. 다음을 기대하지.", "…뭐, 도박은 원래 그래."]
    },
    glutton: {
      id: "glutton", name: "먹보", glyph: "🍗", color: "#ffb36b", likes: "맛있는 것 · 넉넉한 후원",
      desc: "배고픔에 모든 것을 비유한다. 가장 먼저 후원하는 것도, 가장 오래 곁에 남는 것도 이 먹보 성좌다.",
      wrap: ["{c} 냠냠, 잘 먹었다.", "{c} …한 그릇 더 생각나는데.", "{c} 이거, 맛있는 선택이네."],
      enter: ["냄새가 났어… {d}의 냄새. 한 입만 보여 줘!", "등장! {d}의 이름으로 지켜보지. 냠냠.", "여기 앉아도 되나? 관객석 간식 남았어."],
      react: {
        bold: ["크윽, 고기 먹고 싶어지는 선택이네!", "한입 가득! 좋아, 힘 좋아!", "냠냠… 그 기세, 맛있다."],
        reckless: ["와, 이거 매운데! 근데 자꾸 손이 가…", "맵고 짠 선택이지만, 개운하지!", "불맛이 나는 전개다! 냠!"],
        cunning: ["호로록… 슬쩍 맛보는 그 느낌, 좋아.", "잘 익은 한 수네. 냠냠.", "비벼 먹는 것처럼 교묘하군! 좋아."],
        kind: ["나눠 주는 맛이 진짜 맛이지!", "따뜻한 국물 같은 선택이야… 배가 고파져.", "동료에게 한 젓가락… 흠, 좋은 배포야."],
        gamble: ["도박? 이 계란, 진짜 노른자인가 봐!", "도박은 크게 걸수록 맛있지! 냠!", "크게 한 입! 즐겁다, 즐거워!"],
        insight: ["잘 씹어 읽었군! 소화 잘 되게!", "문장을 냠냠 먹어 치우네, 맛있어!", "눈이 좋아… 그 먹거리, 나도 한입."],
        neutral: ["냠냠… 평범한 맛이군. 소금 조금 더!", "그럭저럭. 다음 접시는 뭐지?", "한 입 더 주면 안 돼?"]
      },
      talk: {
        food: "밥! 그건 최고의 화제야. 돼지김치찌개에 밥 두 공기, 그게 정답이지! 냠냠!",
        love: "사랑은 디저트지! 국물 다음에 나와야 제맛이야.",
        insult: "흥흥… 맛없는 소리는 삼키지 마. 목에 걸려.",
        praise: "헤헤, 칭찬이 이렇게 맛있을 수도 있구나!",
        hi: "어서 와! 간식 남았어. 나눠 먹지!",
        self: "네 실력? 음식에 비하면… 지금 막 국물이 우러나는 중이야.",
        story: "이야기? 잘 익으려면 시간이 필요하지. …너무 타면 태우고.",
        fear: "무서우면 한 입 먹어. 배가 부르면 덜 무섭거든.",
        comp: "{name}? 같이 먹기 좋은 동료네. 한 젓가락 줘 봐!"
      },
      follow: ["{n}! 그보다 밥은 안 먹나?", "{n} 말도 맛있지만, 내 말도 들어 봐!", "냠냠, {n} 너는 굶은 얼굴이야."],
      crisis: ["야, 밥부터 먹어! 쓰러져서 밥 못 먹으면 어떻게 해!", "냠… 체력이 떨어졌어. 응급키트, 냠냠."],
      win: ["맛있었다! 이기면 한 끼지!", "한 상 차려진 전투였어! 굿!"],
      lose: ["배가 아플 만큼 아팠겠다… 다음엔 잘 먹고 가자."],
      trust: ["동료가 생겼네! 밥 한 그릇 더 끓여야겠어."],
      gm: ["GM? 음, 엄청 큰 간식이다! 냠냠!", "그 힘으로 뭐 먹을 거야? 나도 끼워 줘!"],
      ending: ["끝까지 맛있게 잘 먹었다…", "이런 결말이면, 밥 한 그릇 더 먹고 싶어지네."],
      reward: ["약속한 코인 {r}닢! 냠냠, 잘 먹을게!", "해냈어! 이거, 꽤 맛있는 놈이야!"],
      fail: ["아아… 약속이 날아갔어. 배고파…", "냠냠… 실패도 한 끼지. 다음엔 잘 먹자."]
    },
    gambler: {
      id: "gambler", name: "도박꾼", glyph: "🎲", color: "#ffd479", likes: "큰 판돈 · 역전 · 무모한 확률",
      desc: "확률과 판돈을 사랑한다. 어떤 선택에서도 ‘걸어 볼 만한가’를 먼저 따진다.",
      wrap: ["{c} …확률은 좋다. 좋아!", "{c} 이거, 걸어 볼 만한데?", "{c} 판돈이 하나 올라갔어."],
      enter: ["드디어 내 차례! {d}의 이름으로 판돈을 걸지!", "확률 계산 끝! {d}의 패로 지켜보겠다!", "한 판 걸어 보자고? {d}의 냄새가 나는군!"],
      react: {
        bold: ["와! 그건 올인이잖아! 좋다!", "판돈 걸고 정면! 이게 도박꾼이지!", "이런 배짱, 확률이 스스로 비켜 주지!"],
        reckless: ["미쳤다! …근데 이게 진짜 재밌는 거야!", "확률 따위 내던졌군! 좋아, 결과를 보자!", "이런 대박은 화면 밖으로 나가는 순간이지!"],
        cunning: ["호오, 속임수 쓴 판! 판을 흔드는 건 언제나 재밌어!", "꽁꽁 숨긴 패 한 장. 흥미롭군!", "판을 다시 짜다니, 이거 고수인데?"],
        kind: ["동료를 챙기는 건 지는 판에서 이기는 법이지!", "그 신용, 이자 붙어 돌아올 거야!", "따뜻한 선택… 나쁘지 않은 배당이야."],
        gamble: ["이건 내 전문영역이지! 판돈이 커졌어!", "걸었군! 배당을 계산해 보자!", "와아, 이제부터가 진짜 도박이야!"],
        insight: ["정보를 읽었군! 정보가 곧 배당이다!", "문장을 꿰뚫다니… 판을 보는 눈이네!", "이 한 수, 꽤 높은 배당률이지."],
        neutral: ["흠… 판돈이 너무 작은데? 다음엔 크게!", "배당률 1배. 재미없는 판이야.", "이번 판은 패스했어야 했나?"]
      },
      talk: {
        food: "밥? 한 끼에 판돈까지는 안 걸어도 되지만… 걸면 재밌지!",
        love: "사랑? 확률 50 대 50이지만, 승률은 기대치를 웃돌아!",
        insult: "욕? 지는 판에서 하는 말이지. …승부는 아직 안 끝났어.",
        praise: "칭찬이라니. 이 판, 배당이 오르는군!",
        hi: "어서 와! 오늘은 어떤 판을 걸지?",
        self: "네 실력? 지금까지의 승률을 보면… 나쁘지 않은 카드야!",
        story: "각본상을 봐? 결말은 작가도 못 정했어. 판을 다시 짜는 건 독자 몫이지!",
        fear: "무섭다고? 도박도 무서운 거야. 그래서 재밌는 거지!",
        comp: "{name}? 그 사람은 판돈이 아니라 신용으로 거래하는 타입이군!"
      },
      follow: ["{n}, 너 판을 읽는 눈이 없어!", "{n} 말도 나쁘지 않지. 근데 내 쪽에 더 배당이 붙을걸?", "자, {n}! 오늘 판, 너도 걸어 볼래?"],
      crisis: ["체력이 걸레짝인데! …역전의 기회를 노려!", "위기일수록 배당이 높지. …한 번 더!"],
      win: ["이겼다! 대박! 배당 확인해!"],
      lose: ["졌네… 괜찮아. 다음 판이 있지!"],
      trust: ["신뢰 한 장 추가! 이건 안전한 배당이야."],
      gm: ["GM? 외부 도핑이잖아… 좋아, 나도 구경할게!", "그 힘으로 판돈을 걸면… 재밌겠는데?"],
      ending: ["판이 끝났어. 아쉽지만, 좋은 승부였지.", "마지막 판, 결말이 정해졌군… 배당은 너의 거야."],
      reward: ["약속한 코인 {r}닢! 판돈 회수, 배당까지!", "해냈다! 이 판, 너의 승리야!"],
      fail: ["아깝다… 한 칸 차이였는데.", "패배도 데이터지. 다음 판은 다를 거야."]
    },
    scholar: {
      id: "scholar", name: "고고한 학자", glyph: "📚", color: "#c9a7ff", likes: "정확한 문장 · 모순 분석",
      desc: "모든 선택을 문헌으로 검증한다. 고고한 말투 뒤에 숨은 건, 좋은 문장에 대한 순수한 집착이다.",
      wrap: ["{c} …음, 학술적으로 나쁘지 않은 선택이다.", "{c} 기록해 둘 만하군.", "{c} 문법적으로는 맞다. 서사적으로도, 꽤."],
      enter: ["흥미로운 조합이군. {d}의 힘에 주목하겠다.", "{d}의 사례 연구가 필요하겠어. 지켜보겠다.", "…방해하지 마라. 이 독자의 선택을 기록 중이다."],
      react: {
        bold: ["정면 선택… 단순하지만 강한 논증이지.", "용기란 결국 가장 짧은 논리다. 좋다.", "…그 결단, 논문 한 장 분량이다."],
        reckless: ["무모하다… 그러나 예외 사례는 항상 흥미롭지.", "가설을 증명할 시간이군. 살아남기를.", "…통계 밖의 선택이다. 기록해 둔다."],
        cunning: ["교묘한 논리다. 반박할 여지가 없군.", "…숨은 전제를 찾아냈군. 훌륭하다.", "그 우회로, 지도에 없던 길이네."],
        kind: ["동료를 변수에서 사람으로 되돌리다. 좋은 교정이다.", "…그 마음, 각주가 아니라 본문에 들어가야겠군.", "신뢰란 가장 오래된 사회적 문법이지."],
        gamble: ["확률에 의존하는 선택이군. …검증은 결과가 하겠지.", "가설 검정 중이다. 결과를 보자.", "도박도 가설이지. 틀리면 아프겠지만."],
        insight: ["정확한 독해다. 표절이 아닌 해석이군.", "…문헌을 꿰뚫다니, 나도 배우겠다.", "좋은 독법이다. 밑줄 쳐 두겠다."],
        neutral: ["…평범한 문장이다. 수정할 곳이 보이지만.", "무난하다. 다만 조금 지루하군.", "다음 장을 기대하지."]
      },
      talk: {
        food: "식사라… 문헌에 따르면, 배가 고픈 학자는 문장을 잘 읽지 못한다고 한다.",
        love: "사랑… 정의하기 어려운 개념이지. 그래서 문학의 영원한 주제다.",
        insult: "…비학술적이군. 반박은 논리로 하지.",
        praise: "칭찬은 검증 절차가 필요 없다. …고맙게 받겠다.",
        hi: "…왔다. 오늘 읽을 장은 어디였지?",
        self: "너의 독해력은… 초고를 수정할 만한 수준이다. 조금 더 읽어라.",
        story: "각본은 결국 문장이다. 빈칸이 있는 한, 수정은 가능하지.",
        fear: "공포는 미지의 문법이다. 읽히면 줄어든다.",
        comp: "{name}? 흥미로운 사례군. 그 사람의 문장을 따로 기록해 두었다."
      },
      follow: ["{n}의 주장에는 근거가 부족하다.", "…{n}의 견해도 각주로 남겨 두지.", "{n}, 논지는 좋으나 논증이 짧군."],
      crisis: ["…몸이 손상됐군. 문장을 읽을 체력부터 회복해라.", "숨을 고르라. 사고가 흐려지고 있다."],
      win: ["…가설이 증명됐군. 훌륭하다.", "기록 완료. 좋은 사례다."],
      lose: ["…반례가 생겼군. 다음에 수정하자."],
      trust: ["…신뢰라는 각주가 하나 늘었다."],
      gm: ["…외부 변수를 끌어들이는가. 학술적으로 반칙이지만.", "그 힘, 기록에는 남기지 않겠다."],
      ending: ["…각본의 결말을 읽었다. 좋은 논문이군.", "이로써 한 장이 닫혔다. 기록을 마친다."],
      reward: ["약속한 코인 {r}닢. 계약 이행은 학문의 기본이지.", "해냈군. …칭찬은 생략하지."],
      fail: ["…가설이 틀렸군. 수정이 필요하다.", "아쉽다. 다음엔 더 정확히 읽어라."]
    },
    sentimental: {
      id: "sentimental", name: "감성충만", glyph: "💫", color: "#ff9ab0", likes: "감동 · 눈물 · 별빛",
      desc: "모든 선택에서 별빛과 눈물을 찾는다. 사소한 문장 하나에도 감탄하고, 동료의 이름에 울먹인다.",
      wrap: ["{c} …아, 눈물이 나.", "{c} 이 문장, 마음에 남아.", "{c} 별빛이 느껴지는 선택이야."],
      enter: ["…어머, {d}의 빛이 너무 예뻐. 지켜볼게요.", "{d} 아래서 이 이야기를 기다렸어요…", "이 장면, 마지막까지 보고 싶네요."],
      react: {
        bold: ["…그 용기, 별처럼 빛나요.", "눈물이 날 것 같아… 너무 멋져요.", "저런 대담함, 마음이 울려요."],
        reckless: ["아아… 위험한데, 왜 이렇게 아름답지.", "그런 무모함에 마음이 아파요…", "이름 모를 선택인데, 기억에 남을 거예요."],
        cunning: ["…슬쩍 만드는 여백, 멋져요.", "그런 숨은 마음, 누가 알아줄까요.", "…가면 뒤의 진심이 느껴져요."],
        kind: ["아아… 동료를 챙기는 마음, 최고예요.", "그 손길, 별빛보다 따뜻해요.", "…그런 말 한마디가 사람을 살리죠."],
        gamble: ["도박…? 운명을 거는 그 순간이 멋져요.", "…걸어 보는 거죠, 청춘이니까.", "그 판돈, 마음 한쪽이 아파요."],
        insight: ["…문장 속에서 별을 읽다니, 아름다워.", "그 통찰, 시 한 줄 같아요.", "…깊은 독해에 가슴이 떨려요."],
        neutral: ["…음, 잔잔한 장면이네요.", "다음 장엔 더 감동적인 순간이 오겠죠?", "그냥 그런… 그래도 별은 빛나요."]
      },
      talk: {
        food: "밥… 따뜻한 한 끼가 누군가의 하루를 살리죠. 눈물 나는 이야기예요.",
        love: "사랑… 그건 서사를 완성하는 유일한 문장이에요.",
        insult: "…그 말, 마음에 상처가 돼요. 별은 그래도 빛나지만요.",
        praise: "…고마워요. 별빛처럼 가슴에 남을게요.",
        hi: "안녕하세요… 오늘의 밤도 예쁘게 빛나네요.",
        self: "당신의 이야기는… 아직 첫 장이에요. 그게 가장 아름다운 거죠.",
        story: "이야기 끝에는 꼭 새벽이 오면 좋겠어요. …와 주실 거죠?",
        fear: "무서워도 괜찮아요. 무서움을 아는 사람이 더 다정해지니까요.",
        comp: "{name}… 그 이름만 들어도 마음이 따뜻해져요."
      },
      follow: ["{n}… 그 말에도 마음이 울려요.", "{n}, 너무 차갑지 않나요…", "…{n}의 말이 별처럼 반짝였어요."],
      crisis: ["…힘이 드시나요. 괜찮아요, 별은 아직 꺼지지 않았어요.", "숨 한 번, 깊게 쉬어요. 제가 옆에 있을게요."],
      win: ["…해냈어요. 눈물이 날 것 같아요.", "이 장면, 평생 기억할 거예요."],
      lose: ["…괜찮아요. 쓰러져도 별은 남으니까요."],
      trust: ["…마음이 하나 더 이어졌어요. 따뜻해요."],
      gm: ["…힘이 빼앗기듯 들어오네요. 그 힘으로 더 다정해지세요.", "어머… 별빛이 한꺼번에 쏟아졌어요."],
      ending: ["…끝까지 봤어요. 이 결말, 가슴에 남아요.", "새벽이 오네요… 고마워요, 이 이야기를 보여 줘서."],
      reward: ["약속한 코인 {r}닢… 따뜻한 마음에요.", "해냈어요! 이 순간을 기억할게요."],
      fail: ["아아… 약속이 사라졌어요. 그래도 별은 빛나요.", "괜찮아요. 다음 장에서 웃으면 되니까요."]
    },
    mad: {
      id: "mad", name: "광기", glyph: "🌀", color: "#b07cff", likes: "예상 밖 · 피비린내 · 아름다움",
      desc: "웃음이 비틀려 있다. 그러나 아무도 못 볼 때 가장 정직하게 ‘재미’를 말하는 존재다.",
      wrap: ["{c} 크하하하! 좋아, 좋아!", "{c} 이거… 재밌어지잖아?", "{c} 미친 선택이네! 아주 마음에 들어."],
      enter: ["크하하! {d}의 아이가 여기 있군!", "어쩌면 좋지… {d}의 새 장난감이 도착했어!", "나를 불렀나? {d}의 웃음소리를 선물하지."],
      react: {
        bold: ["그래! 부딪혀! 부서져도 좋아!", "크하하! 그 눈! 나는 그 눈이 좋아!", "정면 돌파라니! 씹어 먹어 치워!"],
        reckless: ["크하하하! 미쳤어! 최고야!", "그래, 그렇게 죽을 수도 있는 거지! 아름다워!", "와아! 이건 내가 본 중 제일 웃긴 선택이야!"],
        cunning: ["히히… 속이는 거야? 나도 끼워 줘!", "그 가면, 나도 하나 쓸래!", "크크, 그래서 다들 속지! 재밌어!"],
        kind: ["흥… 따뜻한 거라니, 조금 심심한데.", "사람을 챙기다니… 크하, 나쁘진 않아.", "이렇게 착하면 어떻게 무서운 이야기가 되겠어?"],
        gamble: ["걸었어! 크하하, 판이 커졌다!", "운명에 창을 꽂다니! 아름다워!", "크크크… 그 판돈, 다 날아가도 재밌겠다!"],
        insight: ["꿰뚫어 봤나? 크하, 나도 그 문장 좋아해!", "와, 그걸 읽다니! 너도 좀 미쳤구나?", "히히… 그래서 각본이 무서운 거야."],
        neutral: ["에이… 재미없어. 다음엔 피가 튀는 경로로.", "크크… 평범하네. 그래도 참아 주지.", "지루해! 다음 선택, 기대한다?"]
      },
      talk: {
        food: "먹어! 다 먹어 버려! 그리고 그릇도! 크하하!",
        love: "사랑? 크하하! 사랑은 가장 잔인한 결말이지! 좋아!",
        insult: "욕? 헤헤, 더 세게! 나는 그런 게 좋아!",
        praise: "칭찬이야? 크하, 더 해 줘! 더!",
        hi: "어서 와, 독자! 오늘은 어떤 피를 보여 줄래?",
        self: "너? 미쳤지! 그게 네 가장 큰 장점이야! 크하하!",
        story: "이야기? 끝내 버리자! 끝나야 진짜가 되지! 크크.",
        fear: "무서워? 헤헤, 무서우면 더 재밌잖아!",
        comp: "{name}? 좋은 사냥감… 아니, 좋은 동료지. 크하."
      },
      follow: ["{n}… 크하하, 너는 재미없는 소리를 하네.", "{n} 말도 웃기고, 나는 더 웃겨!", "크크, {n}… 너까지 미쳐 버릴래?"],
      crisis: ["아아, 다 죽어 가네! 이건, 이건 너무 아름다워…", "크하하! 벼랑 끝! 여기서 무엇을 골라?!"],
      win: ["죽였다! 크하하하! 최고야!", "아름다워… 이 장면, 몇 번이고 보고 싶어."],
      lose: ["쓰러졌네! 크크… 그래도 아직 안 끝났잖아?"],
      trust: ["동료? 크크… 귀여운 시도네."],
      gm: ["크하하! 힘이 넘쳐나! 그 힘으로 뭘 지워 볼까?", "GM? 응, 재미있어! 더 망가뜨려 봐!"],
      ending: ["크하하하… 끝났어! 최고의 장면이었어!", "끝을 봤네. …아, 조금 아쉽다? 아니, 재밌었어!"],
      reward: ["약속한 {r}닢! 크하, 받아!", "해냈어! 이건, 내가 웃어 줘야겠는걸?"],
      fail: ["아하하… 약속이 깨졌어! 재밌다!", "실패라니… 크크, 다음엔 더 크게 망해 보자."]
    },
    tsundere: {
      id: "tsundere", name: "츤데레", glyph: "😤", color: "#63d8ce", likes: "솔직함 · 한 번 더 기회",
      desc: "관심 있는 척 안 하면서 매 선택마다 가장 먼저 반응한다. 칭찬은 못 하지만, 코인은 누구보다 빨리 던진다.",
      wrap: ["{c} …딱히 칭찬하는 건 아니야.", "{c} 흥, 뭐, 나쁘지 않은데.", "{c} …다음엔 더 잘할 수 있겠지."],
      enter: ["…뭐, 잠깐 들러 봤어. {d}의 기운이 신경 쓰여서.", "흥, {d}라니… 나쁘지 않은 조합이긴 하네.", "…딱히 기대한 건 아니야. 그냥 지켜보는 거야."],
      react: {
        bold: ["흥… 그 정도는 해야 주인공이지.", "…딱히 대단해서가 아니라, 눈에 띄어서야.", "무모한 거야. …근데 싫진 않아."],
        reckless: ["바보… 그러다 죽으면 어떡해!", "정말…! 어쩔 수 없는 녀석이네.", "…다음엔 다치지 마. 들으라고."],
        cunning: ["흥… 머리 좀 쓰네.", "…그런 속임수는, 나도 가끔 써.", "뭐… 나쁘지 않아. 딱히 칭찬은 아니고."],
        kind: ["…동료가 있다는 건 좋은 거야. 흥.", "그런 건… 좀 멋있잖아. 아니! 아닌데.", "…다들 챙겨 줘야 해? 바보."],
        gamble: ["또 도박이야? …정말 어쩔 수 없다니까.", "걸어 버리다니… 흥, 결과는 내가 봐 줄게.", "…이번엔 이겨야 해. 알았지?"],
        insight: ["…읽어냈구나. 흥, 눈은 있네.", "그건 좀 대단한데… 아, 아니야.", "…알아챈 건 좋은데, 기다려 줄게."],
        neutral: ["…뭐야, 그거? 다음엔 더 잘해 봐.", "흥… 별거 아니잖아. …뭐, 괜찮았어.", "…기대했는데. 조금만 더."]
      },
      talk: {
        food: "밥… 먹었어? 안 먹었으면 꼭 먹어. …내가 먹으라고 한 건 아니야!",
        love: "사… 사랑이라니! 갑자기 무슨! …뭐, 싫지는 않지.",
        insult: "흥! 그런 말 들으러 온 거 아니야!",
        praise: "칭찬 아니야? …흥, 고맙…다고 해 둘게.",
        hi: "…왔어? 딱히 기다린 건 아니야!",
        self: "너… 실력은 있잖아. 흥, 인정하기는 싫지만.",
        story: "결말이 정해졌다고? …아니, 아직 정해지지 않았어. 네가 쓰는 거야.",
        fear: "무서우면 말해… 내가, 같이 봐 줄게. 딱히 아니고.",
        comp: "{name}… 그 사람은 믿어도 돼. …딱히 아는 척은 아니고."
      },
      follow: ["{n}… 그 말도 틀린 건 아니야. 흥.", "…{n}, 너는 좀 조용히 해. 내가 말하는 중이잖아.", "흥, {n} 말은 절반만 들어."],
      crisis: ["야… 괜찮아?! 그러다 진짜 죽으면…!", "흥, 지금 일어나. …내가 보는 앞에서 쓰러지지 마."],
      win: ["…이겼네. 흥, 당연한 거잖아.", "해냈구나. …뭐, 잘했어."],
      lose: ["진 게 아니야… 아직 끝난 거 아니야. 일어나."],
      trust: ["…동료가 생겼네. 흥, 나쁘지 않아."],
      gm: ["…그 힘, 반칙이잖아. 흥.", "힘을 빌려서라도 가는 거야? …뭐, 그것도 방법이지."],
      ending: ["…끝났어. 흥, 생각보다 좋은 결말이었어.", "…수고했어. 딱히 아쉽지도 않아."],
      reward: ["약속한 {r}닢… 받아. 안 받으면 섭섭하잖아.", "해냈구나… 흥, 조금 놀랐어."],
      fail: ["아… 흥, 다음엔 꼭 해. 알았지?", "약속 못 지켰어? …괜찮아, 다음 게 있으니까."]
    }
  };
  const P_IDS = Object.keys(PERSONALITIES);

  /* ── 상태 / 저장 ── */
  let codex = null;            // { seq, list:[entry...] }
  const sessionNames = new Set(); // 이번 세션에서 이미 만든 이름(record 전 중복 방지)

  function freshCodex() { return { seq: 0, list: [] }; }
  function loadCodex() {
    if (codex) return codex;
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (raw && typeof raw === "object" && Array.isArray(raw.list)) {
        codex = { seq: raw.seq || 0, list: raw.list.filter((e) => e && e.name) };
      } else codex = freshCodex();
    } catch (e) { codex = freshCodex(); }
    return codex;
  }
  function saveCodex() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(codex)); } catch (e) {}
  }
  function resetCodex() {
    codex = freshCodex(); sessionNames.clear();
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }
  function findEntry(idOrName) {
    const c = loadCodex();
    return c.list.find((e) => e.id === idOrName || e.name === idOrName) || null;
  }

  /* ── 생성 ── */
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0);
  }
  function makeDesc(d, p) {
    return `${d.name}의 힘을 품은 ${p.name} 성좌. ${p.desc} 좋아하는 것: ${d.like}.`;
  }
  function generate() {
    const c = loadCodex();
    for (let i = 0; i < 60; i++) {
      const prefix = pick(PREFIXES), core = pick(CORES), d = pick(DOMAINS), pid = pick(P_IDS), g = pickGrade();
      const name = `${prefix} ${d.adj} ${core}`;
      if (sessionNames.has(name)) continue;
      if (c.list.some((e) => e.name === name)) continue;
      const p = PERSONALITIES[pid];
      sessionNames.add(name);
      return {
        id: "ai_" + (++c.seq).toString(36) + "_" + hashStr(name).toString(36),
        name, glyph: d.glyph, color: d.color,
        grade: g.id, gradeName: g.name, gradeColor: g.color, gradeWeight: g.weight,
        domain: d.key, domainName: d.name, domainLike: d.like,
        personality: pid, personalityName: p.name, personalityGlyph: p.glyph,
        likes: d.like + " · " + p.likes,
        desc: makeDesc(d, p),
        first: Date.now(), last: Date.now(), fav: false, seen: 1
      };
    }
    // 예외적 중복 폭주 시 — 접두에 일련번호를 붙여 유일성 보장
    const d = pick(DOMAINS), pid = pick(P_IDS), g = pickGrade();
    const name = `${pick(PREFIXES)} ${d.adj} ${pick(CORES)} ${c.seq + 1}호`;
    sessionNames.add(name);
    return {
      id: "ai_" + (++c.seq).toString(36) + "_" + hashStr(name).toString(36),
      name, glyph: d.glyph, color: d.color, grade: g.id, gradeName: g.name, gradeColor: g.color,
      domain: d.key, domainName: d.name, domainLike: d.like,
      personality: pid, personalityName: PERSONALITIES[pid].name, personalityGlyph: PERSONALITIES[pid].glyph,
      likes: d.like + " · " + PERSONALITIES[pid].likes, desc: makeDesc(d, PERSONALITIES[pid]),
      first: Date.now(), last: Date.now(), fav: false, seen: 1
    };
  }

  /* v4.0 — 지정 등급으로 성좌 생성 (뽑기 · 천장 확정용) */
  function generateWithGrade(g) {
    const c = generate();
    const gg = g || GRADES[0];
    c.grade = gg.id; c.gradeName = gg.name; c.gradeColor = gg.color; c.gradeWeight = gg.weight;
    return c;
  }
  function generateMinGrade(minId) {
    return generateWithGrade(rollGradeMin(minId));
  }

  /* 도감 기록(발견). 이미 있으면 seen+1, last 갱신. */
  function record(c, opts) {
    const cx = loadCodex();
    sessionNames.add(c.name);
    let e = cx.list.find((x) => x.name === c.name);
    let isNew = false;
    if (e) {
      e.seen = (e.seen || 1) + 1; e.last = Date.now();
      if (opts && opts.force) e.fav = true;
    } else {
      e = Object.assign({}, c, { first: Date.now(), last: Date.now(), fav: !!(opts && opts.force), seen: 1 });
      cx.list.push(e);
      isNew = true;
      if (cx.list.length > MAX_CODEX) {
        // 즐겨찾기 우선 보존, 오래된 비즐겨찾기부터 정리
        const over = cx.list.length - MAX_CODEX;
        const victims = cx.list.filter((x) => !x.fav).sort((a, b) => (a.last || 0) - (b.last || 0)).slice(0, over);
        const vset = new Set(victims.map((v) => v.id));
        cx.list = cx.list.filter((x) => !vset.has(x.id));
      }
    }
    if (!(opts && opts.noSave)) saveCodex();
    return { isNew, entry: e };
  }
  /* v4.0 — 뽑기 대량 소환 시 저장을 묶어서 1회만 수행 */
  function saveCodexNow() { saveCodex(); }
  function entryToConstellation(e) {
    return {
      id: e.id, name: e.name, glyph: e.glyph, color: e.color,
      grade: e.grade, gradeName: e.gradeName, gradeColor: e.gradeColor,
      domain: e.domain, domainName: e.domainName,
      personality: e.personality, personalityName: e.personalityName, personalityGlyph: e.personalityGlyph,
      likes: e.likes, desc: e.desc, fav: !!e.fav
    };
  }
  function setFavorite(id, v) {
    const e = findEntry(id);
    if (!e) return false;
    e.fav = v === undefined ? !e.fav : !!v;
    saveCodex();
    return e.fav;
  }
  function listCodex() {
    const cx = loadCodex();
    return cx.list.slice().sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.last || 0) - (a.last || 0));
  }
  function codexStats() {
    const cx = loadCodex();
    const byGrade = {};
    GRADES.forEach((g) => { byGrade[g.id] = 0; });
    cx.list.forEach((e) => { byGrade[e.grade] = (byGrade[e.grade] || 0) + 1; });
    return { total: cx.list.length, favs: cx.list.filter((e) => e.fav).length, byGrade };
  }
  /* 도감에서 무작위 1명 (즐겨찾기 가중) */
  function pickFromCodex(wantFav) {
    const cx = loadCodex();
    if (!cx.list.length) return null;
    if (wantFav) {
      const favs = cx.list.filter((e) => e.fav);
      if (favs.length) return entryToConstellation(pick(favs));
    }
    const favs = cx.list.filter((e) => e.fav);
    const others = cx.list.filter((e) => !e.fav);
    const pool = Math.random() < 0.35 && favs.length ? favs : (others.length ? others : favs);
    return entryToConstellation(pick(pool));
  }

  /* ── 문장 생성 helpers ── */
  function P(c) { return PERSONALITIES[c.personality] || PERSONALITIES.cynic; }
  function fill(tpl, map) {
    return String(tpl).replace(/\{(\w+)\}/g, (_, k) => (map && map[k] !== undefined ? map[k] : ""));
  }
  function enterLine(c, ctx) {
    const p = P(c);
    if (ctx && ctx.rejected && Math.random() < 0.6) return fill(pick(REJECT_ENTER), { d: c.domainName || "별" });
    return fill(pick(p.enter), { d: c.domainName || "별" });
  }
  function toneOf(ch) {
    if (!ch) return "neutral";
    const f = ch.fx || {};
    const t = ch.t || "";
    if ((f.hp && f.hp < 0) || (f.san && f.san <= -6)) return "reckless";
    if (/허세|척|부린|거짓|흉내|가로채|사칭|사도의 가면인/.test(t)) return "cunning";
    if ((f.coin && f.coin < 0) || /도박|걸|내기|경매|판돈/.test(t)) return "gamble";
    if (f.trust) return "kind";
    if (f.insight || f.know) return "insight";
    if (f.str || f.agi) return "bold";
    return "neutral";
  }
  function reactChoice(c, ctx) {
    const p = P(c);
    const x = ctx || {};
    if (x.rejected && Math.random() < 0.6) {
      const arr = REJECT_REACT[c.personality];
      if (arr && arr.length) return pick(arr);
    }
    if (x.rank1 && Math.random() < 0.25) return pick(RANK1_REACT[c.personality] || RANK1_REACT.hot);
    const tone = x.tone || "neutral";
    return pick(p.react[tone] || p.react.neutral);
  }
  function feedLine(c, kind, ctx) {
    const p = P(c);
    if (kind === "crisis") return pick(p.crisis);
    if (kind === "trust") return pick(p.trust);
    if (kind === "gm") return pick(p.gm);
    if (kind === "ending") return pick(p.ending);
    if (kind === "combat") return pick(p.react.bold.concat(p.react.reckless));
    if (kind === "choice") return reactChoice(c, ctx);
    return pick(p.react.neutral);
  }
  function crisisLine(c) { return pick(P(c).crisis); }
  function combatLine(c, kind) {
    const p = P(c);
    if (kind === "win") return pick(p.win);
    if (kind === "lose") return pick(p.lose);
    return pick(p.react.bold);
  }
  function endingLine(c) { return pick(P(c).ending); }
  function trustLine(c) { return pick(P(c).trust); }
  function gmLine(c) { return pick(P(c).gm); }
  function rewardLine(c, r) { return fill(pick(P(c).reward), { r }); }
  function failLine(c) { return pick(P(c).fail); }

  /* ── 입력 분석 & ‘성좌에게 말 걸기’ ── */
  const COMP_WORDS = [
    ["서하", "seoha"], ["도진", "dojin"], ["미소", "miso"], ["현우", "hyunwoo"],
    ["재민", "jaemin"], ["이안", "ian"], ["하윤", "hayun"]
  ];
  function detectTopic(text) {
    const t = String(text || "").toLowerCase();
    for (const [k, id] of COMP_WORDS) if (t.includes(k)) return { key: "comp", cid: id, label: k };
    if (/안녕|하이|ㅎㅇ|반가|hi|hello|ㅋㅋ/.test(t)) return { key: "hi" };
    /* v4.0 신규 주제 */
    if (/랭킹|순위|몇\s*등|1위|일등|최강|전투력|라이벌/.test(t)) return { key: "rank" };
    if (/뽑기|가챠|소환|뽑았|뽑아|신화|태초|유물/.test(t)) return { key: "gacha" };
    if (/이벤트|축제|야시장|경매|피버|폭주/.test(t)) return { key: "event" };
    if (/무성좌|계약|거부|독립/.test(t)) return { key: "reject" };
    if (/인연|사연|스토리북/.test(t)) return { key: "bond" };
    if (/스킬|레벨|렙|강화|업그레이드/.test(t)) return { key: "skill" };
    if (/코인|돈|부자|벌|상점|가격|판돈|금|월급|배당/.test(t)) return { key: "coin" };
    if (/전투|싸움|이길|보스|각본가|죽|위험|공격|맞서|이겨/.test(t)) return { key: "fight" };
    if (/각본|이야기|엔딩|결말|작가|서명진|무대|컷|방송/.test(t)) return { key: "story" };
    if (/사랑|좋아|팬|결혼|순애|짝/.test(t)) return { key: "love" };
    if (/밥|배고|먹|찌개|치킨|라면|커피|간식/.test(t)) return { key: "food" };
    if (/멍청|닥쳐|꺼져|최악|싫어|바보|재수|한심/.test(t)) return { key: "insult" };
    if (/최고|멋져|멋있|짱|굿|고마|대단|천재/.test(t)) return { key: "praise" };
    if (/무서|겁|떨|불안|힘들|지쳐|살려|도와|아파/.test(t)) return { key: "fear" };
    if (/내가|나를|나 어때|평가|실력|재능|자격|나는/.test(t)) return { key: "self" };
    if (/누구|정체|진실|뭐야|뭐임|왜/.test(t)) return { key: "question" };
    return { key: "random" };
  }
  function keywordOf(input) {
    const raw = String(input || "").replace(/[^\uAC00-\uD7A3a-zA-Z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 2);
    const STOP = { "지금": 1, "그리고": 1, "그러면": 1, "아까": 1, "방금": 1, "진짜": 1, "그냥": 1, "아니": 1, "근데": 1, "그래서": 1, "나는": 1, "내가": 1, "너는": 1, "네가": 1, "우리": 1, "뭐야": 1, "뭐지": 1, "있어": 1, "없어": 1, "해줘": 1, "할까": 1, "갈까": 1, "볼까": 1, "하는": 1, "거야": 1, "거지": 1, "정말": 1, "너무": 1, "계속": 1, "다시": 1, "어떻게": 1, "왜냐": 1, "the": 1, "and": 1 };
    let words = raw.filter((w) => !STOP[w]);
    if (!words.length) words = raw;
    words.sort((a, b) => b.length - a.length);
    return words[0] ? words[0].slice(0, 14) : "";
  }
  function topicCore(c, t, input, ctx) {
    const x = ctx || {};
    const hp = x.hp != null ? x.hp : 100, hpMax = x.hpMax || 100;
    const san = x.san != null ? x.san : 100, sanMax = x.sanMax || 100;
    switch (t.key) {
      case "comp": {
        const cp = ((window.STORY && STORY.companions) || {})[t.cid] || { name: t.label };
        const tr = (x.trust && x.trust[t.cid]) || 0;
        const rel = tr >= 80 ? "이미 영혼의 공범이지. 그 사람을 잃으면 너도 무너진다."
          : tr >= 50 ? "꽤 단단한 신뢰던데. 그 사람 곁에 있어라."
          : tr >= 25 ? "신뢰가 쌓여 가는군. 조금 더 챙겨."
          : "아직 거리가 있어 보이는군. 말 한마디 걸어 봐라.";
        return `‘${cp.name}’? ${rel}`;
      }
      case "coin":
        return `네 주머니엔 지금 ${x.coin != null ? x.coin : 0}닢. 코인은 입을 열고 문을 열지. 그러나 코인으로 못 여는 문도 있지.`;
      case "fight":
        return `체력 ${hp}/${hpMax}, 멘탈 ${san}/${sanMax}. …싸움은 결국 숫자와 각오의 문제다. 지금 각오는 어느 쪽이지?`;
      case "story":
        return `지금은 제${x.act || 1}막 ‘${x.actName || "붉은 종착역"}’ — ‘${x.sceneTitle || "03호선 막차"}’. 각본은 끝을 정해 두지 않았다. 그 빈칸이 네 몫이지.`;
      case "self":
        return x.lastChoice ? `직전 선택은 ‘${x.lastChoice}’. 나쁘지 않은 문장이었다. …다음 문장이 더 궁금해지는군.` : "네 실력을 묻는가. 아직 첫 문장이지만, 글씨는 괜찮아 보인다.";
      case "hi":
        return `어서 오너라, 독자여. 제${x.act || 1}막 한가운데서 만나다니 묘한 인연이군.`;
      case "love":
        return "사랑? 이 이야기에서 사랑은 가장 비싼 서사지. 지키든, 잃든, 결말을 바꿔 놓는다.";
      case "food":
        return "배가 고픈가? 각본 속 시간은 멈췄어도 배는 꺼지는 법이지. …먹고 다시 읽어라.";
      case "praise":
        return "칭찬이라니, 입에 단내가 나는군. …좋게 들었다.";
      case "insult":
        return "독설인가. 성좌는 욕이 아니라 ‘재미’로 움직인다는 걸 기억해 두어라.";
      case "fear":
        return (hp <= hpMax * 0.35 || san <= sanMax * 0.35 ? "…숨이 차 보이는군. " : "") + "두려움은 문장을 읽는 눈을 흐리게 한다. 한 번, 숨을 세라.";
      case "question":
        return `정체를 묻다니… 나는 ‘${c.name}’. 그 이름이 답일 수도, 아닐 수도 있지.`;
      /* v4.0 상태 깊은 인식 주제 */
      case "rank": {
        const r = x.rank, tot = x.rankTotal || 16;
        if (x.rank1 || r === 1) return "종합 랭킹 1위… 흥, 성좌 채널 전체가 너를 주목한다. 1위의 자리는 춥지 않나?";
        return `지금 종합 랭킹 ${r != null ? r + "위" : "?"} / ${tot}명.${x.power ? " 네 전투력은 " + Number(x.power).toLocaleString() + "." : ""} 1위는 ‘검은 여우’… 아직 넘을 벽이 있지.`;
      }
      case "gacha": {
        if (x.bestGacha === "태초" || x.bestGacha === "신화") return `뽑기에서 ‘${x.bestGacha}’ 등급이 나왔다고? 크… 그건 내 채널에서도 난리 날 패야.`;
        return "뽑기는 확률이지. …천장은 반드시 온다. 성좌의 말은 믿어도 되고.";
      }
      case "event":
        return x.activeEvent ? `지금 ‘${x.activeEvent}’ 이벤트가 열려 있지. 카운트다운이 끝나기 전에 참여해라.` : "지금은 조용한 밤이군. …곧 뭔가 터질지도 모르지.";
      case "reject":
        return x.rejected ? "무성좌 — 모든 계약을 거부한 자유의 독자. 크하, 성좌들이 네 눈치를 보고 있다. …계속 그렇게 살아라." : "계약은 … 네 선택이다. 성좌가 뭘 주든, 빼앗지는 않으니까.";
      case "bond":
        return x.bondsDone ? `지금까지 ${x.bondsDone}편의 인연 스토리를 읽었다고? …동료들의 사연이 네 각본을 두껍게 만드는군.` : "인연 스토리는 파티 탭에서 열린다. 동료들의 사연을 읽어라 — 각본에 없는 문장이 쌓인다.";
      case "skill":
        return x.maxSkillLv ? `가장 높은 스킬 레벨은 Lv.${x.maxSkillLv}. …강화할수록 문장이 두꺼워지지.` : "스킬이 아직 얇군. 상점에서 강화해라 — 한 번에 10, 100, 1000씩도 오른다.";
      default: {
        const kw = keywordOf(input);
        return kw ? `‘${kw}’… 흥미로운 단어군. 그 단어는 각본 어딘가에도 적혀 있을지 모르겠어.` : "…그 말은 조금 어렵군. 다시 한 번, 읽을 수 있게 말해 보렴.";
      }
    }
  }
  function talkReply(c, input, ctx) {
    const p = P(c);
    const t = detectTopic(input);
    let core;
    if (t.key === "comp") {
      core = topicCore(c, t, input, ctx);
      if (p.talk && p.talk.comp) core = fill(p.talk.comp, { name: t.label }) + " " + core;
    } else if (p.talk && p.talk[t.key]) {
      core = p.talk[t.key];
    } else {
      core = topicCore(c, t, input, ctx);
    }
    let out = fill(pick(p.wrap), { c: core });
    const x = ctx || {};
    /* v4.0 단기 대화 메모리 — 직전 3개 발화를 회상해 연속 맥락 응답 */
    if (Array.isArray(x.memories) && x.memories.length) {
      const prev = x.memories.find((m) => m && keywordOf(m));
      if (prev && Math.random() < 0.82) {
        const kw = keywordOf(prev), kw2 = keywordOf(input) || kw;
        out = fill(pick(MEMORY_TPL), { kw, kw2 }) + " " + out;
      }
    }
    /* v4.0 상태 깊은 인식 — 무성좌/랭킹 1위/최근 뽑기/이벤트/전투/인연/스킬 flavor */
    if (Math.random() < 0.5) {
      const fl = stateFlavor(c, x);
      if (fl) out += " " + fl;
    }
    return out;
  }
  function followUp(c2, c1, input) {
    return fill(pick(P(c2).follow), { n: c1.name });
  }
  /* 성좌끼리 설전(두 줄) — 채널 피드용 */
  function debate(a, b) {
    const pa = P(a), pb = P(b);
    const la = pick(pa.react[["bold", "cunning", "gamble", "insight"][rnd(4)]]);
    const lb = fill(pick(pb.follow), { n: a.name });
    return [{ c: a, text: la }, { c: b, text: lb }];
  }

  /* ────────────────────────────────────────────────
     v4.0 스마트 AI 확장 — 단기 기억 · 상태 인식 · 3인 티키타카 · 무성좌 반응
     ──────────────────────────────────────────────── */
  const MEMORY_TPL = [
    "아까 ‘{kw}’라고 하더니… {core}",
    "아까 ‘{kw}’ 얘기에서 이어지는군. {core}",
    "방금 전 ‘{kw}’라고 했다가, 이번엔 ‘{kw2}’인가. {core}",
    "‘{kw}’… 아까 그 말, 아직 내 채널에 남아 있다. {core}",
    "아까 ‘{kw}’라고 하더니, 또 그 얘기가 나오는군. {core}"
  ];

  const REJECT_REACT = {
    hot: ["계약을 거부했다고?! 크하하, 그 배짱 마음에 든다! 성좌 없이도 증명해 보여줘!", "좋아! 무성좌의 독자! 이제 네 이야기는 100% 네 것이군! 씹어 먹어 보자고!"],
    cynic: ["…계약을 거부했다. 흥미롭군. 성좌를 필요로 하지 않는 독자라니, 지켜볼 가치가 생겼어.", "…후원 없는 자의 문장은 오히려 선명하더군. 계속 보지."],
    glutton: ["어? 계약을 안 받았어? 그럼 내 간식도 없는 건데… 뭐, 네 뚝심은 있어 보이네.", "냠냠… 성좌 없이 버티다니, 식사 대신 근성으로 배를 채우는 타입인가."],
    gambler: ["계약을 거부했다? 하! 판돈 없는 게임에 올인했군! …그 도박, 흥미롭다!", "후원이라는 확률을 버리고 혼자 남았군. 배당이 어떻게 될지 지켜보지."],
    scholar: ["…계약 거부라니. 독립이라는 가설을 실증하는 사례군. 기록해 두겠다.", "…외부 변수 없는 문장. 순수한 독해를 보여 주지."],
    sentimental: ["계약을… 거부했어요? …외롭지 않나요. 그래도 당신의 선택, 별처럼 빛나요.", "아아… 혼자서 모든 문장을 읽겠다니. 그 고독조차 아름다워요."],
    mad: ["계약 거부? 크하하하! 좋아, 미쳤군! 성좌 없이도 재미있게 만들어 봐!", "히히, 후원자들을 전부 버리다니… 그 눈, 나는 좋아해!"],
    tsundere: ["…계약을 거부했다고? 바보! 성좌가 있으면 편한데… 뭐, 네 의지가 그만큼 센 거겠지. 흥.", "흥… 혼자 가겠다니. …다쳐서 울지 마. 내가 보니까."]
  };

  const RANK1_REACT = {
    hot: ["랭킹 1위라니! 하하하, 역시 내가 본 눈은 틀리지 않았어!", "1위다! 이제 모두가 널 쳐다본다! 좋아, 더 크게 가자고!"],
    cynic: ["…종합 랭킹 1위라. 계산보다 빠르군. …흥미롭게 됐어.", "…1위의 자리는 차갑지. 계속 지켜볼 수 있을까?"],
    glutton: ["1위라니… 그 자리, 한 상 가득 차려진 것 같은데? 냠냠.", "맛있다! 1위의 맛은 어떤지 나도 한 입 먹어 보고 싶군."],
    gambler: ["1위! 배당 1순위에 올랐어! 이제 판돈이 달라지겠는데?", "대박이다! …이제 모두가 너를 이기려 들 거야. 재밌겠지."],
    scholar: ["…종합 1위. 데이터가 말해 준다. 기록해 두겠다.", "…문장의 밀도가 다르군. 1위는 우연이 아니다."],
    sentimental: ["1위…! 별빛이 한꺼번에 쏟아지는 것 같아요.", "…당신이 만든 이 장면, 가슴에 남아요."],
    mad: ["1위! 크하하하! 이제 모두가 널 찢어 먹으려 할 거야! 최고로 재밌어!", "히히… 꼭대기야말로 제일 아름다운 벼랑이지!"],
    tsundere: ["…1위잖아. 흥, 당연한 거지. …근데 진짜 잘했어.", "흥… 1위라니. 자랑스럽… 아니, 아무것도 아니야."]
  };

  const REJECT_ENTER = [
    "계약 없는 무성좌의 독자라니… {d}의 기운도 제 발로 고른 모양이군. 흥미롭다.",
    "후원자 없는 {d}… 크, 이건 꽤 재밌는 방송이 되겠는데?",
    "무성좌의 독자가 {d}에 들어섰다. …성좌들이 다들 안절부절이군."
  ];

  const BANTER_JOIN = [
    "{n}의 말에 한 마디 보태자면, 독자가 ‘{kw}’라고 말한 건 성급한 추측이긴 하군.",
    "{n}, 그건 네가 좋아하는 전개일 뿐이야. 나는 ‘{kw}’ 쪽에 한 표를 던지지.",
    "그래 그래, {n}. 하지만 ‘{kw}’… 그 단어에는 내 채널도 술렁였어.",
    "아, 나도 끼어들래! {n} 말은 절반만 맞고, ‘{kw}’ 쪽은 내가 더 잘 알아.",
    "{n} 말도 나쁘지 않지만… 독자가 ‘{kw}’라고 말한 이유가 있지 않겠나?",
    "흥, {n}은 저렇게 말하지만 — ‘{kw}’라는 단어는 좀 더 조용히 지켜볼 만하지.",
    "{n}… 크하, 너는 재미없는 소리를 하네. ‘{kw}’라니, 좀 더 과감하게 볼 것도 있지!",
    "{n} 말은 절반만 들어. ‘{kw}’… 그냥 지나치기에는 아까운 단어야."
  ];

  const STATE_TPL = {
    rejected: ["…계약 거부한 무성좌의 독자. 성좌들이 네 눈치를 보고 있다.", "후원 없는 몸으로 계속 읽다니… …흥미로워졌군.", "무성좌의 행보, 채널 반응이 뜨겁다."],
    rank1: ["종합 랭킹 1위… 채널 전체가 너를 주목한다.", "1위의 자리… 계산보다 빠르군. 지켜보지.", "랭킹 1위! 이제 모두가 네 뒤를 쫓는다."],
    gacha: ["뽑기에서 ‘{g}’ 등급이 나왔다고? 채널에서도 난리였어.", "‘{g}’ 등급… 흥, 꽤 좋은 패를 쥐었군."],
    event: ["지금 ‘{e}’ 이벤트가 열려 있지. 카운트다운이 끝나기 전에 참여해라.", "‘{e}’… 놓치기 아까운 판이야."],
    combat: ["{en}을(를) 꺾었다고? 그 전투, 잘 봤다.", "{en}전… 나쁘지 않은 승부였지."],
    bond: ["지금까지 {b}편의 인연 스토리를 읽었다고? …동료들의 사연이 네 각본을 두껍게 만드는군.", "인연 {b}편… 각본에 없는 문장이 쌓이고 있군."],
    skill: ["가장 높은 스킬 레벨이 Lv.{s}라니… 문장이 두꺼워지고 있군.", "스킬 Lv.{s}… 강화할수록 산이 된다는 걸 아는군."]
  };

  function stateFlavor(c, x) {
    const bits = [];
    if (x.rejected) bits.push(pick(STATE_TPL.rejected));
    if (x.rank1) bits.push(pick(STATE_TPL.rank1));
    if (x.bestGacha) bits.push(fill(pick(STATE_TPL.gacha), { g: x.bestGacha }));
    if (x.activeEvent) bits.push(fill(pick(STATE_TPL.event), { e: x.activeEvent }));
    if (x.lastCombat) bits.push(fill(pick(STATE_TPL.combat), { en: x.lastCombat.enemy || "적" }));
    if (x.bondsDone) bits.push(fill(pick(STATE_TPL.bond), { b: x.bondsDone }));
    if (x.maxSkillLv && x.maxSkillLv >= 5) bits.push(fill(pick(STATE_TPL.skill), { s: x.maxSkillLv }));
    if (!bits.length) return "";
    return pick(bits);
  }

  /* v4.0 — 성격이 다른 2~3명 성좌의 티키타카 (연속 맥락 + 반박/조롱/옹호) */
  function tikiTaka(speakers, input, ctx) {
    const list = (speakers || []).filter(Boolean).slice(0, 3);
    const out = [];
    const kw = keywordOf(input) || "그 말";
    const prevNames = [];
    list.forEach((c, i) => {
      let text;
      if (i === 0) text = talkReply(c, input, ctx);
      else if (Math.random() < 0.45) text = fill(pick(P(c).follow), { n: pick(prevNames) });
      else text = fill(pick(BANTER_JOIN), { n: pick(prevNames), kw });
      out.push({ c, text });
      prevNames.push(c.name);
    });
    return out;
  }

  /* v4.0 — 이벤트/뽑기 직후 2~3인 방송 채팅 */
  function eventBanter(speakers, label) {
    const list = (speakers || []).filter(Boolean).slice(0, 3);
    const kw = label || "이벤트";
    return list.map((c, i) => {
      if (i === 0) {
        const pc = P(c);
        const line = pick(pc.react.bold.concat(pc.react.gamble));
        return { c, text: `‘${label}’? ${line}` };
      }
      return { c, text: fill(pick(BANTER_JOIN), { n: list[i - 1].name, kw }) };
    });
  }

  /* ── 돌발 미션 ── */
  function giverOf(c) {
    return { id: c.id, name: c.name, glyph: c.glyph, color: c.color, grade: c.grade, gradeName: c.gradeName, gradeColor: c.gradeColor, personality: c.personality };
  }
  function makeQuest(c, ctx) {
    const g = gradeById(c.grade);
    const reward = Math.round((20 + rnd(18)) * g.rewardMult / 5) * 5;
    const x = ctx || {};
    const comps = (x.companions && x.companions.length) ? x.companions : ["seoha", "dojin", "miso", "hyunwoo"];
    const poolByP = {
      hot: ["winCombat", "dare", "useComp", "trustUp"],
      cynic: ["talk", "trustUp", "summon", "winCombat"],
      glutton: ["gift", "talk", "winCombat", "trustUp"],
      gambler: ["dare", "winCombat", "gift", "summon"],
      scholar: ["trustUp", "talk", "useComp", "summon"],
      sentimental: ["trustUp", "gift", "talk", "winCombat"],
      mad: ["dare", "winCombat", "summon", "useComp"],
      tsundere: ["trustUp", "gift", "talk", "winCombat"]
    };
    const type = pick(poolByP[c.personality] || ["winCombat", "trustUp", "talk", "gift"]);
    const q = { id: "q" + Date.now().toString(36) + rnd(999), type, reward, giver: giverOf(c), expiresAt: (x.scenes || 0) + 5, progress: 0 };
    if (type === "winCombat") { q.need = 1; q.label = "다음 전투에서 승리하라"; }
    else if (type === "useComp") { q.need = 1; q.label = "다음 전투에서 동료 지원 스킬을 사용하라"; }
    else if (type === "trustUp") {
      const cid = pick(comps); q.cid = cid; q.need = 5;
      const cp = ((window.STORY && STORY.companions) || {})[cid] || { name: cid };
      q.cpName = cp.name; q.label = `${cp.name}의 신뢰를 +5 올려라`;
    }
    else if (type === "gift") { q.need = 1; q.label = "동료 한 명에게 선물(20🪙)을 건네라"; }
    else if (type === "talk") { q.need = 1; q.label = "성좌 탭에서 나에게 말을 걸어라"; }
    else if (type === "dare") { q.need = 1; q.label = "다음 선택에서 위험한 길(HP·SAN·코인을 거는 선택)을 골라라"; }
    else { q.need = 1; q.label = "성좌 탭에서 새 성좌를 한 명 소환하라"; }
    q.desc = `${q.label} — 성공하면 ${reward}🪙!`;
    return q;
  }

  /* ── 셀프 테스트 (검증기용) ── */
  function selfTest() {
    const combos = PREFIXES.length * CORES.length * DOMAINS.length * P_IDS.length;
    // 메모리상에서만 1000개 샘플 생성 (실제 도감은 건드리지 않음)
    const seen = new Set(); let unique = 0, talkOk = 0, reactOk = 0, questOk = 0;
    let memoryOk = 0, tikiOk = 0, rejectOk = 0, stateOk = 0;
    const ctxRich = {
      hp: 80, hpMax: 100, san: 70, sanMax: 100, coin: 500, act: 2, actName: "무너진 서울", sceneTitle: "성좌 계약의 시간",
      trust: { dojin: 30 }, rejected: true, rank: 1, rankTotal: 16, rank1: true, power: 15000,
      bestGacha: "태초", activeEvent: "황금 성좌 코인 비", lastCombat: { result: "win", enemy: "거울 사제" },
      bondsDone: 3, maxSkillLv: 25, memories: ["도진은 믿어도 돼?", "랭킹 1위 하고 싶어"]
    };
    for (let i = 0; i < 1000; i++) {
      let name = null;
      for (let k = 0; k < 40; k++) {
        const n = `${pick(PREFIXES)} ${pick(DOMAINS).adj} ${pick(CORES)}`;
        if (!seen.has(n)) { name = n; break; }
      }
      if (!name) name = `${pick(PREFIXES)} ${pick(DOMAINS).adj} ${pick(CORES)} #${i}`;
      seen.add(name);
      const c = {
        id: "t" + i, name, glyph: "✦", color: "#fff",
        grade: pickGrade().id, gradeName: "", domainName: pick(DOMAINS).name,
        personality: pick(P_IDS), likes: ""
      };
      c.gradeName = gradeById(c.grade).name;
      if (talkReply(c, "도진은 믿어도 돼?", { hp: 80, hpMax: 100, san: 70, sanMax: 100, coin: 50, act: 2, trust: { dojin: 30 } }).length > 3) talkOk++;
      if (reactChoice(c, { tone: "bold" }).length > 3) reactOk++;
      const mr = talkReply(c, "지금 랭킹 몇 위야?", ctxRich);
      if (mr.includes("아까") || mr.includes("방금") || mr.includes("채널에 남아")) memoryOk++;
      if (talkReply(c, "무성좌는 뭐야?", ctxRich).length > 3) stateOk++;
      if (reactChoice(c, { tone: "bold", rejected: true }).length > 3) rejectOk++;
      const c2 = Object.assign({}, c, { id: c.id + "b", name: c.name + " · 둘째" });
      const c3 = Object.assign({}, c, { id: c.id + "c", name: c.name + " · 셋째" });
      const tk = tikiTaka([c, c2, c3], "뽑기 또 할까?", ctxRich);
      if (tk.length === 3 && tk[1].text.length > 3 && tk[2].text.length > 3) tikiOk++;
      const q = makeQuest(c, { companions: ["seoha", "dojin"], scenes: 3 });
      if (q && q.label && q.reward > 0) questOk++;
    }
    unique = seen.size;
    return {
      prefixes: PREFIXES.length, cores: CORES.length, domains: DOMAINS.length, personalities: P_IDS.length,
      combinations: combos, sample: 1000, uniqueNames: unique, talkOk, reactOk, questOk,
      memoryOk, tikiOk, rejectOk, stateOk,
      grades: GRADES.length, codexStored: loadCodex().list.length
    };
  }

  return {
    STORAGE_KEY,
    loadCodex, resetCodex, listCodex, codexStats, findEntry, setFavorite, record, saveCodexNow, pickFromCodex, entryToConstellation,
    generate, generateWithGrade, generateMinGrade, rollGradeMin, gradeIndex, gradeById,
    enterLine, toneOf, reactChoice, feedLine, crisisLine, combatLine, endingLine, trustLine, gmLine,
    rewardLine, failLine, talkReply, followUp, debate, tikiTaka, eventBanter, stateFlavor, keywordOf, makeQuest, selfTest,
    tableCounts: { prefixes: PREFIXES.length, cores: CORES.length, domains: DOMAINS.length, personalities: P_IDS.length,
      combinations: PREFIXES.length * CORES.length * DOMAINS.length * P_IDS.length }
  };
})();
