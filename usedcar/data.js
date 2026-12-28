/* =========================================================
   중고차 허브 — 데이터 (2026.12 기준 참고 데이터)
   · 실제 매물 데이터는 수집·복제하지 않으며, 모든 가격은
     "참고용 시세 추정 범위"입니다. 실제 매물 가격·사진·옵션은
     각 공식 사이트에서 확인해야 합니다.
   ========================================================= */
window.USEDCAR_DATA = {
  updated: '2026-12-28',

  /* 8개 필수 옵션 */
  options: [
    { id: 'sunroof',  name: '선루프',        icon: '🌤️' },
    { id: 'vent',     name: '통풍시트',      icon: '❄️' },
    { id: 'heated',   name: '열선시트',      icon: '🔥' },
    { id: 'avm',      name: '어라운드뷰',    icon: '🕹️' },
    { id: 'scc',      name: '스마트크루즈',  icon: '🛣️' },
    { id: 'hud',      name: '헤드업디스플레이', icon: '📽️' },
    { id: 'carplay',  name: '애플카플레이',  icon: '📱' },
    { id: 'tailgate', name: '전동트렁크',    icon: '🚪' }
  ],

  /* 브랜드 (hd = 헤이딜러 공식 브랜드 필터 코드 — 실제 페이지 링크에서 확인) */
  brands: [
    { id: 'hyundai',  name: '현대',        en: 'HYUNDAI',   color: '#4F8FF7', hd: 'xoKegB', domestic: true },
    { id: 'kia',      name: '기아',        en: 'KIA',       color: '#F05650', hd: '2oV0gK', domestic: true },
    { id: 'genesis',  name: '제네시스',    en: 'GENESIS',   color: '#C7A76C', hd: 'vgm7Do', domestic: true },
    { id: 'chevrolet',name: '쉐보레',      en: 'CHEVROLET', color: '#D4A017', hd: 'Lgyakg', domestic: true },
    { id: 'renault',  name: '르노코리아',  en: 'RENAULT',   color: '#F5C451', hd: 'xgrX7o', domestic: true },
    { id: 'kgm',      name: 'KG모빌리티',  en: 'KGM',       color: '#7DD3FC', hd: 'bZ9GWp', domestic: true },
    { id: 'bmw',      name: 'BMW',         en: 'BMW',       color: '#60A5FA', hd: '0W5AWm', domestic: false },
    { id: 'benz',     name: '벤츠',        en: 'BENZ',      color: '#C9CDD4', hd: 'lgBNgw', domestic: false },
    { id: 'audi',     name: '아우디',      en: 'AUDI',      color: '#E5E7EB', hd: 'RgMAjg', domestic: false },
    { id: 'tesla',    name: '테슬라',      en: 'TESLA',     color: '#E82127', hd: 'xozX5g', domestic: false },
    { id: 'volvo',    name: '볼보',        en: 'VOLVO',     color: '#93A5C4', hd: 'Jo6rOo', domestic: false },
    { id: 'lexus',    name: '렉서스',      en: 'LEXUS',     color: '#B6A58B', hd: 'EW3do3', domestic: false }
  ],

  /* 예산 구간(만원) */
  budgets: [
    { id: 'all',     label: '전체',          min: 0,    max: Infinity },
    { id: 'b1',      label: '~1,000만',      min: 0,    max: 1000 },
    { id: 'b2',      label: '1,000~2,000만', min: 1000, max: 2000 },
    { id: 'b3',      label: '2,000~3,500만', min: 2000, max: 3500 },
    { id: 'b4',      label: '3,500~5,000만', min: 3500, max: 5000 },
    { id: 'b5',      label: '5,000만+',      min: 5000, max: Infinity }
  ],

  years: [
    { id: 'all', label: '무관',       after: 0 },
    { id: 'y18', label: '2018년 이후', after: 2018 },
    { id: 'y20', label: '2020년 이후', after: 2020 },
    { id: 'y22', label: '2022년 이후', after: 2022 }
  ],

  kms: [
    { id: 'all',  label: '무관',         max: Infinity },
    { id: 'k5',   label: '5만km 이하',   max: 5 },
    { id: 'k10',  label: '10만km 이하',  max: 10 },
    { id: 'k15',  label: '15만km 이하',  max: 15 }
  ],

  bodies: [
    { id: 'all',    label: '전체' },
    { id: '경차',   label: '경차' },
    { id: '준중형', label: '준중형' },
    { id: '중형',   label: '중형' },
    { id: '대형',   label: '대형' },
    { id: 'SUV',    label: 'SUV' },
    { id: '미니밴', label: '미니밴' },
    { id: '전기',   label: '전기' }
  ],

  fuels: [
    { id: 'all',    label: '전체' },
    { id: '가솔린', label: '가솔린' },
    { id: '디젤',   label: '디젤' },
    { id: '하이브리드', label: '하이브리드' },
    { id: '전기',   label: '전기' }
  ],

  /* 차종별 대표 이미지 (AI 생성 클린 스튜디오 이미지 — 브랜드 로고·번호판 없음) */
  images: {
    light:   { webp: 'assets/light.webp',   jpg: 'assets/light.jpg',   alt: '경차 대표 스튜디오 이미지' },
    compact: { webp: 'assets/compact.webp', jpg: 'assets/compact.jpg', alt: '준중형 세단 대표 스튜디오 이미지' },
    midsize: { webp: 'assets/midsize.webp', jpg: 'assets/midsize.jpg', alt: '중형 세단 대표 스튜디오 이미지' },
    large:   { webp: 'assets/large.webp',   jpg: 'assets/large.jpg',   alt: '대형 세단 대표 스튜디오 이미지' },
    suv:     { webp: 'assets/suv.webp',     jpg: 'assets/suv.jpg',     alt: 'SUV 대표 스튜디오 이미지' },
    minivan: { webp: 'assets/minivan.webp', jpg: 'assets/minivan.jpg', alt: '미니밴 대표 스튜디오 이미지' },
    ev:      { webp: 'assets/ev.webp',      jpg: 'assets/ev.jpg',      alt: '전기차 대표 스튜디오 이미지' },
    suvCompact:  { webp: 'assets/suv-compact.webp',  jpg: 'assets/suv-compact.jpg',  alt: '소형 SUV 대표 스튜디오 이미지' },
    suvMid:      { webp: 'assets/suv-mid.webp',      jpg: 'assets/suv-mid.jpg',      alt: '중형 SUV 대표 스튜디오 이미지' },
    suvLarge:    { webp: 'assets/suv-large.webp',    jpg: 'assets/suv-large.jpg',    alt: '대형 SUV 대표 스튜디오 이미지' },
    sedanImport: { webp: 'assets/sedan-import.webp', jpg: 'assets/sedan-import.jpg', alt: '수입 세단 대표 스튜디오 이미지' },
    evSuv:       { webp: 'assets/ev-suv.webp',       jpg: 'assets/ev-suv.jpg',       alt: '전기 SUV 대표 스튜디오 이미지' }
  },

  /* 5대 공식 중고차 사이트 — 실제 접속 확인된 공식 검색/메인 URL만 사용 */
  platforms: [
    {
      id: 'encar', name: '엔카', en: 'ENCAR', accent: '#FF6A3D',
      desc: '국내 최대 중고차 매물 검색',
      links: [
        { label: '국산차 검색', url: 'https://www.encar.com/dc/dc_carsearchlist.do?carType=kor' },
        { label: '수입차 검색', url: 'https://www.encar.com/fc/fc_carsearchlist.do?carType=for' },
        { label: '전기·친환경', url: 'https://www.encar.com/ev/ev_carsearchlist.do?carType=ev' }
      ]
    },
    {
      id: 'kb', name: 'KB차차차', en: 'KB CHACHACHA', accent: '#FFC53D',
      desc: 'KB금융 계열 중고차 매매 플랫폼',
      links: [
        { label: '매물 검색', url: 'https://www.kbchachacha.com/public/car/list/kbcar' }
      ]
    },
    {
      id: 'kcar', name: 'K Car 케이카', en: 'K CAR', accent: '#3DA5FF',
      desc: '전국 직영점 인증중고차 검색',
      links: [
        { label: '차량 검색', url: 'https://www.kcar.com/bc/search' }
      ]
    },
    {
      id: 'heydealer', name: '헤이딜러', en: 'HEYDEALER', accent: '#39D98A',
      desc: '진단·보증 인증중고차 매물',
      links: [
        { label: '매물 보기', url: 'https://www.heydealer.com/market/cars' }
      ]
    },
    {
      id: 'danawa', name: '다나와 자동차', en: 'DANAWA AUTO', accent: '#A78BFA',
      desc: '중고차 시세·매물 비교 검색',
      links: [
        { label: '중고차 검색', url: 'https://auto.danawa.com/usedcar' }
      ]
    }
  ],

  /* 공식 조회 링크 (실제 HTTP 200 확인) */
  safetyLinks: [
    { id: 'carhistory', icon: '📋', name: '보험개발원 카히스토리', desc: '사고·침수·전손·주행거리 이력 조회', url: 'https://www.carhistory.or.kr/main.car', tag: '공식' },
    { id: 'car365',     icon: '🏛️', name: '국토교통부 자동차365', desc: '자동차 이력·침수차량 조회, 이전등록 안내', url: 'https://www.car365.go.kr', tag: '공식' },
    { id: 'recall',     icon: '🔧', name: '자동차리콜센터', desc: '차대번호로 리콜 대상 여부 조회', url: 'https://www.car.go.kr', tag: '공식' },
    { id: 'thecheat',   icon: '🕵️', name: '더치트', desc: '사기 계좌·전화번호 이력 조회', url: 'https://thecheat.co.kr/rb/?mod=_search', tag: '민간' },
    { id: 'ecrm',       icon: '🚓', name: '경찰청 사이버범죄 신고(ECRM)', desc: '허위매물·중고차 사기 신고 접수', url: 'https://ecrm.police.go.kr/minwon/main', tag: '공식' },
    { id: 'wetax',      icon: '🧾', name: '위택스', desc: '취득세 신고·납부, 지방세 안내', url: 'https://www.wetax.go.kr', tag: '공식' },
    { id: 'car365-guide', icon: '📝', name: '자동차365 이전등록 안내', desc: '이전등록 절차·수수료·증지 안내', url: 'https://www.car365.go.kr/ccpt/cvlcpt/guid/detailGuidance.do?_menuId=M610101005&cvlcptCd=4', tag: '공식' }
  ],

  checklist: [
    '성능·상태점검기록부를 받았고, 점검일이 120일 이내인지 확인했다.',
    '카히스토리에서 사고·침수·전손 이력을 확인했다.',
    '주행거리 조작 의심 흔적(정비 이력·타이어·페달 마모)을 확인했다.',
    '자동차등록원부로 소유자·압류·저당 여부를 확인했다.',
    '매매상사(등록사업자) 여부와 직영·위탁 구분을 확인했다.',
    '같은 연식·주행거리의 시세보다 지나치게 싼 매물은 아닌지 비교했다.',
    '계좌이체 전에 매매업체(또는 소유자) 명의의 계좌인지 확인했다.',
    '시운전과 냉각수·오일·냉난방·전장 작동 상태를 점검했다.',
    '의무보험 가입이 확인된 뒤 차량을 인수했다.',
    '이전등록 15일 이내 신청·취득세 신고·납부 일정을 확인했다.'
  ],

  /* 도감 모델 40종 (참고 시세는 2026.12 기준 추정 범위, 만원 단위) */
  models: [
    /* ── 현대 ── */
    {
      id: 'avante', brand: 'hyundai', name: '아반떼', gen: 'CN7', body: '준중형', fuel: ['가솔린', '하이브리드'],
      price: [1300, 2600], years: '2020~2024', yMax: 2024, img: 'compact',
      opts: ['carplay', 'heated', 'scc', 'vent'],
      trim: '1.6 가솔린 인스퍼레이션 / 1.6 하이브리드 모던',
      checks: ['CN7 초기형(2020~2021년식) 실내 소음·전동식 주차브레이크 작동 상태 확인', '하이브리드 배터리 보증(10년/20만km) 잔여 기간 확인'],
      tip: '가솔린 15km/L·하이브리드 20km/L 내외. 연 1.5만km 이상 타면 하이브리드 유지비가 유리합니다.'
    },
    {
      id: 'sonata', brand: 'hyundai', name: '쏘나타', gen: 'DN8', body: '중형', fuel: ['가솔린', '하이브리드'],
      price: [1800, 3400], years: '2020~2024', yMax: 2024, img: 'midsize',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'carplay'],
      trim: '2.0 가솔린 프리미엄 / 1.6 터보·하이브리드 인스퍼레이션',
      checks: ['DN8 초기 2.0 가솔린 엔진 소음·오일 소모 이력 확인', '하이브리드 배터리·인버터 보증 잔여 기간 확인'],
      tip: '2.0 가솔린 13km/L·하이브리드 19km/L 내외. 하이브리드는 전용 부품 정비 이력을 꼭 확인하세요.'
    },
    {
      id: 'grandeur', brand: 'hyundai', name: '그랜저', gen: 'IG·GN7', body: '대형', fuel: ['가솔린', '하이브리드'],
      price: [2800, 5300], years: '2019~2024', yMax: 2024, img: 'large',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm'],
      trim: '2.5 가솔린 프리미엄 / 1.6 터보 하이브리드 프리미엄',
      checks: ['IG(2019~2022년식) 2.2 디젤은 DPF·요소수 이력 확인', 'GN7(2023~) 초기형 전기식 변속기·소프트웨어 업데이트 여부 확인'],
      tip: '하이브리드 18km/L 내외, 2.5 가솔린은 12km/L 내외로 연료비 차이가 큽니다.'
    },
    {
      id: 'tucson', brand: 'hyundai', name: '투싼', gen: 'NX4', body: 'SUV', fuel: ['가솔린', '디젤', '하이브리드'],
      price: [2300, 3900], years: '2021~2024', yMax: 2024, img: 'suv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'tailgate'],
      trim: '1.6 터보 가솔린 인스퍼레이션 / 1.6 하이브리드 인스퍼레이션',
      checks: ['2021~2022년식 1.6 터보 7단 DCT 저속 울컥거림·클러치 상태 확인', '디젤 모델은 DPF·요소수 이력 확인'],
      tip: '하이브리드 18km/L·가솔린 12km/L 내외. SUV는 타이어·하체 소모가 빨라 하체 점검이 필수입니다.'
    },
    {
      id: 'santafe', brand: 'hyundai', name: '싼타페', gen: 'TM', body: 'SUV', fuel: ['가솔린', '디젤', '하이브리드'],
      price: [2800, 5000], years: '2021~2024', yMax: 2024, img: 'suvMid',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate'],
      trim: '2.5 가솔린 프레스티지 / 1.6 터보 하이브리드 익스클루시브',
      checks: ['하이브리드 배터리·모터 이력, 2.5 가솔린 오일 소모 확인', '2021년식 초기형 2.2 디젤 EGR·DPF 이력 확인'],
      tip: '하이브리드 16km/L 내외. 7인승·2열 독립시트 등 사양 차이가 시세에 크게 반영됩니다.'
    },
    {
      id: 'palisade', brand: 'hyundai', name: '팰리세이드', gen: 'LX2', body: 'SUV', fuel: ['가솔린', '디젤'],
      price: [3800, 6000], years: '2020~2024', yMax: 2024, img: 'suvLarge',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate', 'hud'],
      trim: '3.8 가솔린 프레스티지 / 2.2 디젤 캘리그래피',
      checks: ['3.8 가솔린 8단 변속기·엔진 오일 누유 확인', '7인승·8인승 및 2열 캡틴시트 사양 확인'],
      tip: '대형 SUV는 연료비·보험료·19~20인치 타이어 비용이 큽니다. 연간 유지비를 먼저 계산해 보세요.'
    },
    {
      id: 'casper', brand: 'hyundai', name: '캐스퍼', gen: 'AX1', body: '경차', fuel: ['가솔린'],
      price: [900, 1600], years: '2021~2024', yMax: 2024, img: 'light',
      opts: ['heated', 'scc', 'avm', 'carplay'],
      trim: '1.0 가솔린 인스퍼레이션',
      checks: ['2021~2022년식 초기형 실내 잡소리·시트 상태 확인', '4인승 모델 — 뒷좌석 성인 탑승 용도를 먼저 확인'],
      tip: '취득세 4%·경차 감면(최대 75만원)으로 등록 부담이 작고 보험료·주차가 유리합니다. 14~15km/L.'
    },
    {
      id: 'ioniq5', brand: 'hyundai', name: '아이오닉 5', gen: 'NE', body: '전기', fuel: ['전기'],
      price: [2800, 4400], years: '2022~2024', yMax: 2024, img: 'ev',
      opts: ['vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: '롱레인지 2WD 익스클루시브 / E-GMP 800V',
      checks: ['배터리 SOH(잔존용량) 진단·충전 이력 확인', '2022년식 초기형 ICCU·충전구 서비스 이력 확인'],
      tip: '전비 5.5~6km/kWh 내외. 2026.12.31까지 취득 시 취득세 140만원 감면. 2027년은 개정안 통과 시 90만원 한도(12.29 표결·공포 전, 불발 시 0원).'
    },

    /* ── 기아 ── */
    {
      id: 'morning', brand: 'kia', name: '모닝', gen: 'JA', body: '경차', fuel: ['가솔린'],
      price: [700, 1300], years: '2020~2024', yMax: 2024, img: 'light',
      opts: ['heated', 'carplay', 'scc'],
      trim: '1.0 가솔린 어반 시그니처',
      checks: ['감가폭이 작아 신차 가격과 비교 후 구매 결정', '트림(프레스티지·시그니처) 옵션 차이 확인'],
      tip: '15~16km/L. 경차 취득세 4% + 75만원 감면, 도시철도채권 매입 면제 대상입니다.'
    },
    {
      id: 'ray', brand: 'kia', name: '레이', gen: 'JA', body: '경차', fuel: ['가솔린'],
      price: [900, 1600], years: '2021~2024', yMax: 2024, img: 'light',
      opts: ['heated', 'carplay', 'scc', 'avm'],
      trim: '1.0 가솔린 프레스티지',
      checks: ['시그니처·프레스티지 사양 차이 확인', '슬라이딩 도어 모델 여부와 작동 상태 확인'],
      tip: '박스형 경차로 중고 시세가 높은 편입니다. 13~14km/L.'
    },
    {
      id: 'seltos', brand: 'kia', name: '셀토스', gen: 'SP2', body: 'SUV', fuel: ['가솔린'],
      price: [1700, 2800], years: '2020~2024', yMax: 2024, img: 'suvCompact',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'carplay'],
      trim: '1.6 터보 시그니처',
      checks: ['2020~2021년식 1.6 터보 엔진·변속기 이력 확인', '시그니처·스탠다드 옵션 차이 확인'],
      tip: '1.6 터보 12km/L 내외. 소형 SUV 중 잔존가치가 높은 편이라 상급 트림 시세를 함께 비교하세요.'
    },
    {
      id: 'k5', brand: 'kia', name: 'K5', gen: 'DL3', body: '중형', fuel: ['가솔린', '하이브리드'],
      price: [1700, 3100], years: '2020~2024', yMax: 2024, img: 'midsize',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'carplay'],
      trim: '2.0 가솔린 프레스티지 / 1.6 터보 하이브리드 노블레스',
      checks: ['DL3 초기 2.0 가솔린 엔진 소음·누유 확인', '하이브리드 배터리 보증 잔여 기간 확인'],
      tip: '하이브리드 19km/L·가솔린 12~13km/L 내외.'
    },
    {
      id: 'k8', brand: 'kia', name: 'K8', gen: 'GL3', body: '대형', fuel: ['가솔린', '하이브리드'],
      price: [2600, 4600], years: '2021~2024', yMax: 2024, img: 'large',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm'],
      trim: '2.5 가솔린 노블레스 / 1.6 터보 하이브리드 노블레스',
      checks: ['2021년식 초기형 전동식 파킹브레이크·소프트웨어 이력 확인', '3.5 가솔린 AWD는 타이어·연료비 부담 확인'],
      tip: '하이브리드 17km/L 내외. 대형 세단은 배기량에 따라 자동차세·보험료 차이가 큽니다.'
    },
    {
      id: 'sportage', brand: 'kia', name: '스포티지', gen: 'NQ5', body: 'SUV', fuel: ['가솔린', '하이브리드', '디젤'],
      price: [2200, 3900], years: '2022~2024', yMax: 2024, img: 'suv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate'],
      trim: '1.6 터보 가솔린 시그니처 / 1.6 하이브리드 시그니처',
      checks: ['2022년식 초기형 1.6 터보 DCT 상태·리콜 이력 확인', '하이브리드 배터리·모터 이력 확인'],
      tip: '하이브리드 17km/L 내외. 2022년식은 주행거리 편차가 커서 같은 연식 내 시세 차이가 큽니다.'
    },
    {
      id: 'sorento', brand: 'kia', name: '쏘렌토', gen: 'MQ4', body: 'SUV', fuel: ['가솔린', '하이브리드', '디젤'],
      price: [3000, 5000], years: '2021~2024', yMax: 2024, img: 'suvLarge',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate', 'hud'],
      trim: '2.5 터보 가솔린 시그니처 / 1.6 하이브리드 시그니처',
      checks: ['2021년식 2.2 디젤 DPF·EGR, 2.5 가솔린 오일 소모 확인', '6인승(2열 캡틴)·7인승 사양 확인'],
      tip: '하이브리드 16km/L 내외. 6인승이 7인승보다 시세가 높은 경우가 많습니다.'
    },
    {
      id: 'carnival', brand: 'kia', name: '카니발', gen: 'KA4', body: '미니밴', fuel: ['가솔린', '디젤', '하이브리드'],
      price: [3000, 5400], years: '2021~2024', yMax: 2024, img: 'minivan',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate'],
      trim: '2.2 디젤 노블레스 / 3.5 가솔린 노블레스',
      checks: ['2021년식 2.2 디젤 DPF·요소수 이력 확인', '9인승·7인승 및 2열 시트 사양 확인(시세 차이 큼)'],
      tip: '미니밴은 실내 사용 흔적과 시트 상태가 시세를 좌우합니다. 디젤 13km/L 내외.'
    },
    {
      id: 'ev6', brand: 'kia', name: 'EV6', gen: 'CV', body: '전기', fuel: ['전기'],
      price: [2600, 4300], years: '2022~2024', yMax: 2024, img: 'evSuv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: '롱레인지 2WD 어스 / GT-Line',
      checks: ['배터리 SOH 진단·급속충전 이력 확인', '2022년식 ICCU·소프트웨어 업데이트 이력 확인'],
      tip: '전비 5km/kWh 내외. 전기차는 연료비가 내연기관의 1/4 수준이지만 보험료가 높은 편입니다.'
    },

    /* ── 제네시스 ── */
    {
      id: 'g80', brand: 'genesis', name: 'G80', gen: 'RG3', body: '대형', fuel: ['가솔린'],
      price: [3600, 6200], years: '2021~2024', yMax: 2024, img: 'large',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm'],
      trim: '2.5 터보 프리미엄 / 3.5 터보 AWD',
      checks: ['2021년식 초기형 소프트웨어·사양(후륜조향 등) 확인', '에어 서스펜션(옵션) 작동 상태 확인'],
      tip: '2.5 터보 11km/L 내외. 19인치 타이어·보험료 등 대형 세단 유지비를 고려하세요.'
    },
    {
      id: 'gv70', brand: 'genesis', name: 'GV70', gen: 'JK1', body: 'SUV', fuel: ['가솔린'],
      price: [3300, 5600], years: '2021~2024', yMax: 2024, img: 'suv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: '2.5 터보 가솔린 AWD / 3.5 터보',
      checks: ['2021년식 초기형 소프트웨어·배터리 이력 확인', '2.5 터보 AWD 오일 소모·변속기 상태 확인'],
      tip: '2.5 터보 AWD 10km/L 내외. 수입 SUV 대비 정비 접근성이 좋은 편입니다.'
    },
    {
      id: 'gv80', brand: 'genesis', name: 'GV80', gen: 'JX1', body: 'SUV', fuel: ['가솔린', '디젤'],
      price: [4500, 7500], years: '2021~2024', yMax: 2024, img: 'suvLarge',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: '2.5 터보 가솔린 AWD / 3.0 디젤 AWD',
      checks: ['3.0 디젤 DPF·요소수 이력, 2.5 터보 오일 소모 확인', '5·6·7인승 사양 차이 확인'],
      tip: '2.5 터보 AWD 9~10km/L 내외. 대형 SUV는 보험료·타이어 비용이 크므로 함께 계산하세요.'
    },

    /* ── 쉐보레 ── */
    {
      id: 'trax', brand: 'chevrolet', name: '트랙스 크로스오버', gen: '2세대', body: 'SUV', fuel: ['가솔린'],
      price: [1800, 2800], years: '2023~2024', yMax: 2024, img: 'suvCompact',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'carplay'],
      trim: '1.2 터보 액티브',
      checks: ['2023년식 초기형 1.2 터보 엔진·변속기 이력 확인', '트림별 옵션 차이(액티브·레드라인) 확인'],
      tip: '1.2 터보 14km/L 내외. 해외 생산 모델이므로 부품 수급·정비망을 확인하세요.'
    },
    {
      id: 'malibu', brand: 'chevrolet', name: '말리부', gen: '9세대', body: '중형', fuel: ['가솔린'],
      price: [1400, 2600], years: '2019~2023', yMax: 2023, img: 'midsize',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'carplay', 'avm'],
      trim: '1.5 터보 LT / 2.0 터보 프리미어',
      checks: ['2022년 단종 모델 — 부품 수급·정비망 확인', '1.5 터보 엔진 오일 소모·냉각수 이력 확인'],
      tip: '1.5 터보 13km/L 내외. 단종 모델이라 동일 가격대 국산 중형보다 시세가 낮습니다.'
    },

    /* ── 르노코리아 ── */
    {
      id: 'grandcolleos', brand: 'renault', name: '그랑 콜레오스', gen: '오로라', body: 'SUV', fuel: ['가솔린', '하이브리드'],
      price: [2700, 3900], years: '2024', yMax: 2024, img: 'suvMid',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'carplay'],
      trim: '2.0 터보 가솔린 에스프리 알핀 / 1.5 E-테크 하이브리드',
      checks: ['2024년식 신차급 — 주행거리·사고 이력 위주로 확인', '르노코리아 정비망·부품 수급 확인'],
      tip: '하이브리드 15km/L 내외. 신모델이라 중고 물량이 적어 시세 변동이 큽니다.'
    },
    {
      id: 'xm3', brand: 'renault', name: 'XM3', gen: '1세대', body: 'SUV', fuel: ['가솔린'],
      price: [1400, 2400], years: '2020~2024', yMax: 2024, img: 'suvCompact',
      opts: ['sunroof', 'heated', 'scc', 'carplay'],
      trim: '1.6 GTe 인스파이어',
      checks: ['1.6 GTe 엔진·변속기 이력, 쿠페형 SUV 뒷좌석 공간 확인', '2020~2021년식 초기형 소음·내장 상태 확인'],
      tip: '1.6 GTe 14km/L 내외. 쿠페형 SUV라 뒷좌석 머리·적재 공간이 작습니다.'
    },

    /* ── KG모빌리티 ── */
    {
      id: 'torres', brand: 'kgm', name: '토레스', gen: '1세대', body: 'SUV', fuel: ['가솔린'],
      price: [2000, 3000], years: '2022~2024', yMax: 2024, img: 'suvCompact',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'carplay'],
      trim: '1.5 터보 리미티드',
      checks: ['1.5 터보 가솔린 엔진 오일·냉각수 상태 확인', '2022년식 초기형 소프트웨어·내장 마감 확인'],
      tip: '1.5 터보 11~12km/L. 국산 SUV 중 가성비 대안으로 시세가 비교적 저렴합니다.'
    },
    {
      id: 'rexton-sports', brand: 'kgm', name: '렉스턴 스포츠', gen: 'Q200', body: 'SUV', fuel: ['디젤'],
      price: [1800, 3100], years: '2018~2023', yMax: 2023, img: 'suvMid',
      opts: ['heated', 'scc', 'avm', 'carplay'],
      trim: '2.2 디젤 노블레스 / 칸',
      checks: ['2.2 디젤 DPF·요소수 이력, 적재함 사용 흔적 확인', '4WD 작동 상태 확인'],
      tip: '픽업은 적재·견인 용도에 맞는지 먼저 확인하세요. 디젤 10km/L 내외, 요소수 비용도 고려.'
    },

    /* ── BMW ── */
    {
      id: 'bmw3', brand: 'bmw', name: '3시리즈', gen: 'G20', body: '준중형', fuel: ['가솔린'],
      price: [2800, 5200], years: '2020~2024', yMax: 2024, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'carplay'],
      trim: '320i / 330i M 스포츠',
      checks: ['B48 엔진 냉각수·오일 누유, 실내 크랙·부품 상태 확인', '수입차 정비 이력·보증 만료 여부 확인'],
      tip: '320i 12km/L 내외. 수입차는 부품·정비비가 국산의 2~3배 수준일 수 있습니다.'
    },
    {
      id: 'bmw5', brand: 'bmw', name: '5시리즈', gen: 'G30·G60', body: '대형', fuel: ['가솔린'],
      price: [3500, 7000], years: '2020~2024', yMax: 2024, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: '520i / 530i xDrive M 스포츠',
      checks: ['2020~2023년식 G30 냉각수·오일 누유와 에어 서스펜션 상태 확인', '정비 이력서·보증 연장 여부 확인'],
      tip: '520i 12km/L 내외. 에어 서스펜션 수리는 고가라 작동 상태를 반드시 점검하세요.'
    },
    {
      id: 'bmwx3', brand: 'bmw', name: 'X3', gen: 'G01', body: 'SUV', fuel: ['가솔린'],
      price: [3500, 5800], years: '2021~2024', yMax: 2024, img: 'suv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: 'xDrive20i / xDrive30e',
      checks: ['B48 냉각수 누수·오일 누유 이력 확인', 'xDrive 구동계·타이어 마모 상태 확인'],
      tip: '20i 11km/L 내외. 수입 SUV는 19~20인치 타이어 교체비가 큽니다.'
    },
    {
      id: 'bmwx5', brand: 'bmw', name: 'X5', gen: 'G05', body: 'SUV', fuel: ['가솔린'],
      price: [6000, 9500], years: '2020~2024', yMax: 2024, img: 'suvLarge',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: 'xDrive40i M 스포츠',
      checks: ['에어 서스펜션·냉각계통 이력 확인', '2020~2021년식 초기형 소프트웨어·부품 상태 확인'],
      tip: '40i 10km/L 내외. 공차중량이 커서 타이어·브레이크 소모가 빠릅니다.'
    },

    /* ── 벤츠 ── */
    {
      id: 'cclass', brand: 'benz', name: 'C클래스', gen: 'W206·W205', body: '준중형', fuel: ['가솔린'],
      price: [3300, 5500], years: '2021~2024', yMax: 2024, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'carplay'],
      trim: 'C200 아방가르드 / C300 AMG 라인',
      checks: ['48V 마일드 하이브리드 배터리·시동 상태 확인', '정비 이력(오일·브레이크) 및 보증 만료 확인'],
      tip: 'C200 12km/L 내외. 벤츠는 부품·정비 비용이 높아 정비 이력서 확인이 필수입니다.'
    },
    {
      id: 'eclass', brand: 'benz', name: 'E클래스', gen: 'W213·W214', body: '대형', fuel: ['가솔린'],
      price: [4200, 7500], years: '2020~2024', yMax: 2024, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: 'E300 아방가르드 / E250',
      checks: ['2020~2023년식 W213 에어 서스펜션·냉각계통 이력 확인', '정비 이력서·보증 연장 여부 확인'],
      tip: 'E300 11km/L 내외. 대형 수입 세단은 보험료·정비비가 유지비의 큰 비중을 차지합니다.'
    },
    {
      id: 'glc', brand: 'benz', name: 'GLC', gen: 'X254·X253', body: 'SUV', fuel: ['가솔린'],
      price: [4500, 6800], years: '2021~2024', yMax: 2024, img: 'suvMid',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: 'GLC300 4MATIC / GLC200',
      checks: ['에어 서스펜션(옵션)·4MATIC 구동계 상태 확인', '정비 이력·보증 만료 확인'],
      tip: 'GLC300 10km/L 내외. 수입 SUV는 타이어·브레이크·보험료가 유지비 상위 항목입니다.'
    },

    /* ── 아우디 ── */
    {
      id: 'audia6', brand: 'audi', name: 'A6', gen: 'C8', body: '대형', fuel: ['가솔린'],
      price: [3300, 5800], years: '2020~2023', yMax: 2023, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'carplay'],
      trim: '45 TFSI 콰트로 프리미엄',
      checks: ['콰트로 구동계·에어 서스펜션(옵션) 상태 확인', '아우디 정비 이력·부품 수급 확인'],
      tip: '45 TFSI 11km/L 내외. 수입차 정비 이력서와 보증 만료 여부를 확인하세요.'
    },
    {
      id: 'audiq5', brand: 'audi', name: 'Q5', gen: 'FY', body: 'SUV', fuel: ['가솔린'],
      price: [3500, 5500], years: '2021~2024', yMax: 2024, img: 'suvMid',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'avm', 'tailgate', 'carplay'],
      trim: '40 TFSI 콰트로 프리미엄',
      checks: ['콰트로 구동계·변속기 이력 확인', '정비 이력서·타이어 상태 확인'],
      tip: '40 TFSI 10km/L 내외. 콰트로 모델은 네 바퀴 타이어 마모가 균등한지 확인하세요.'
    },

    /* ── 테슬라 ── */
    {
      id: 'model3', brand: 'tesla', name: '모델 3', gen: '2021~2024', body: '전기', fuel: ['전기'],
      price: [2600, 4300], years: '2021~2024', yMax: 2024, img: 'ev',
      opts: ['heated', 'scc', 'tailgate'],
      trim: '롱레인지 AWD / RWD',
      checks: ['배터리 SOH·충전 이력, 12V 배터리 상태 확인', '2021~2022년식 초기형 패널 정렬·소음 확인'],
      tip: '전비 5.5km/kWh 내외. 테슬라 보험료가 높은 편이니 보험료 견적을 먼저 확인하세요.'
    },
    {
      id: 'modely', brand: 'tesla', name: '모델 Y', gen: '2021~2024', body: '전기', fuel: ['전기'],
      price: [2900, 4600], years: '2021~2024', yMax: 2024, img: 'evSuv',
      opts: ['heated', 'scc', 'tailgate'],
      trim: '롱레인지 AWD / RWD',
      checks: ['배터리 SOH·충전 이력 확인', '2021~2022년식 초기형 하체·소음 확인'],
      tip: '전비 5km/kWh 내외. SUV형 전기차 중 중고 물량이 많아 시세 비교가 쉽습니다.'
    },

    /* ── 볼보 ── */
    {
      id: 'xc60', brand: 'volvo', name: 'XC60', gen: '2세대', body: 'SUV', fuel: ['가솔린', '하이브리드'],
      price: [3400, 5600], years: '2021~2024', yMax: 2024, img: 'suv',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm', 'tailgate'],
      trim: 'B5 인스크립션 / T8 리차지',
      checks: ['B5 마일드 하이브리드 배터리·시동 상태 확인', '볼보 정비 이력·보증 만료 확인'],
      tip: 'B5 11km/L 내외. T8 플러그인 하이브리드는 충전·배터리 상태를 확인하세요.'
    },

    /* ── 렉서스 ── */
    {
      id: 'lexus-es', brand: 'lexus', name: 'ES', gen: 'XZ10', body: '대형', fuel: ['가솔린', '하이브리드'],
      price: [4000, 6300], years: '2021~2024', yMax: 2024, img: 'sedanImport',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'avm'],
      trim: 'ES300h / ES250',
      checks: ['하이브리드 배터리·인버터 이력 확인', '정비 이력·보증 만료 확인'],
      tip: 'ES300h 17km/L 내외. 하이브리드 내구성 평판이 좋지만 수입차 정비비는 고려하세요.'
    },

    /* ── 현대(추가) ── */
    {
      id: 'kona', brand: 'hyundai', name: '코나', gen: 'OS·SX2', body: 'SUV', fuel: ['가솔린', '하이브리드'],
      price: [1400, 2600], years: '2020~2024', yMax: 2024, img: 'suvCompact',
      opts: ['sunroof', 'vent', 'heated', 'scc', 'hud', 'carplay'],
      trim: '1.6 터보 인스퍼레이션 / 1.6 하이브리드',
      checks: ['하이브리드 배터리 보증 잔여 기간 확인', 'OS(2020년식) 1.6 터보 엔진 오일 소모 확인'],
      tip: '하이브리드 19km/L·가솔린 12km/L 내외.'
    }
  ]
};
