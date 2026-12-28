// 마을 경제 계산. 화면과 무관하며, 같은 씨앗과 같은 선택이면 항상 같은 결과가 나온다.
// 돈의 단위는 모두 "만 원"이다. 규칙 설명은 docs/design/v2-design.md에 있다.
(function (root) {
  const CARDS = typeof module !== 'undefined' ? require('./cards.js') : root.CARDS;

  // ---- 조정용 숫자 -------------------------------------------------------
  const T = {
    vault: 10000, deposits: 25000, loanRate: 5, depRate: 2,
    loanMin: 2, loanMax: 12, depMin: 0, depMax: 8,
    loanStep: 1,        // 대출금리는 한 달에 이만큼까지만(%p) 바꿀 수 있다
    wage: 200,          // 직원 한 명의 월급
    fixed: 230,         // 가게 월세와 주인 생활비
    unit: 250,          // 한 사람이 한 달에 벌 수 있는 돈
    bakeryShare: 0.31,  // 빵집은 처음부터 줄이 길다
    outside: 6.0,       // 마을 밖에서 오는 기본 손님
    spend: 0.9,         // 일하는 주민 한 명이 만드는 손님
    rankCrowd: 2.1,     // 승진할 때마다 마을 밖 손님이 늘어나는 양
    bankCost: [0, 38, 51, 54], // 은행 운영비(월). 승진하면 직원과 지점이 는다
    rateEffect: 0.03,   // 금리 1%p가 손님 수에 미치는 영향
    rateShock: 0.06,    // 금리가 7%를 넘으면 1%p마다 손님이 더 크게 준다
    priceDown: 0.3, priceUp: 0.06,
    recover: 0.7, secured: 0.95, // 폐업 때 돌려받는 비율, 담보나 보증이 있을 때
    rescueCash: 0.3,    // 급한 대출 중 가게에 실제로 남는 돈의 비율
    aging: 0.008,       // 투자가 없으면 매달 거리가 낡는 정도
    renew: 0.035,       // 투자 대출 하나가 거리를 되살리는 정도
    vitalMin: 0.75, vitalMax: 1.03,
    shadowDrag: 0.03, closedDrag: 0.03,
    specialCost: 0.5, refiRate: 4,
    angryDrain: 0.2,    // 민심이 두 달 넘게 절반 아래면 예금 목표가 이만큼 낮아진다(한 달에 그 15%가 빠진다)
    stallNeed: 0.9, stallRate: 8.5, // 수레 장사가 버티는 손님 수(평소 대비)와 이자
    priceBand: 0.10, starsToPromote: 3, turnAt: 2,
    rankLoan: [0, 1, 1.25, 1.5], growNew: 1.06, extra: 0.6, // 새 설비가 손님을 끄는 힘, 기계 한 대가 하는 일
    specFee: 0.05, specAdd: 2, specHalfFee: 0.025, // 투기 대출: 바로 받는 수수료 비율(전액), 더 받는 금리(%p, 전액만), 절반일 때의 수수료 비율
    bankGoal: 0.04,     // 3직급의 '튼튼한 은행': 재산이 연초보다 이만큼 늘어야 한다
    hikeCool: 0.035,    // 기준금리 인상기에 권리금이 매달 빠지는 정도: 여덟 달이면 투기 대출이 부실해진다
    shadowLeak: 0.1,    // 사채를 쓰는 가게 하나마다 예금 목표가 이만큼 줄어든다
    gearCost: 100, gearPower: 0.6, gearNeed: 1.04, gearSave: 80, gearMonths: 12, // 설비 지원금: 은행이 내는 돈, 기계가 하는 일, 이만큼은 붐벼야 쓸 수 있다
    quietPeak: 1.15, quietEnd: 1.1, // 권리금이 이만큼 올랐다가 연말에 이 아래로 내려오면 거품을 잡은 해
    // 2직급부터: 대출금리 = 기준금리 + 가산금리
    spreadMax: 6, baseMin: 1, baseMax: 5, hikeFrom: 4, // 기준금리의 범위, 이보다 높으면 더 올리지 않고 내릴 때를 기다린다
    depFollow: 1,     // 기준금리가 1%p 움직이면 예금금리는 이만큼 따라간다
    crowdFollow: 0.5,   // 기준금리가 1%p 움직이면 손님은 대출금리가 이만큼 바뀐 것처럼 반응한다
    varBite: 22,         // 변동금리 가게는 거래처 외상값의 이자도 함께 움직여, 이자 변화의 이 배만큼 더 부담하거나 던다
    tightMonths: 2,     // 이자 때문에 적자가 이만큼 이어지면, 모아둔 돈이 있어도 직원부터 줄인다
    varAdapt: 0.05,     // 가게가 바뀐 이자에 적응하는 속도(월)
    nationCrowd: { hot: 0, calm: 0, cold: -0.08 }, // 나라 경기가 거리 손님에 주는 영향
    payday: 400,        // 주민 대출을 해주면 월급 통장을 옮겨 와 늘어나는 예금 목표
    minLoans: 3,        // 은행의 본업: 1년에 새 대출이 이보다 적으면 별이 없다
  };
  const RANKS = [null,
    { name: '초임 지점장', unlock: '대출, 예금, 만기를 다룹니다.' },
    { name: '번화가 은행장', unlock: '이제 대출금리는 중앙은행의 기준금리를 따라 움직이고, 은행장은 그 위에 붙이는 가산금리만 정합니다. 금리가 오르기 전에 고정과 변동을 잘 나눠두세요. 거절당한 가게는 사채를 쓸 수 있습니다.' },
    { name: '총괄 은행장', unlock: '점포 권리금이 오르내립니다. 낮은 금리가 이어지면 거품이 끼고, 투기 손님이 큰 수수료를 내겠다며 찾아옵니다. 본점은 은행 재산을 지키는 데서 그치지 않고 늘리기를 바랍니다. 부푼 거품을 연말까지 미리 식히면 다음 해 위기가 한 해 미뤄집니다.' },
  ];
  // view: 앞일을 얼마나 알려주는가. bar(예상 막대와 자세한 힌트) | trend(방향만) | signs(거리의 단서만)
  const DIFF = {
    easy: { name: '하', pledges: 1, stars: 1, events: [6], rewinds: Infinity, notice: 'detail', view: 'bar' },
    normal: { name: '중', pledges: 2, stars: 2, events: [4, 8], rewinds: 3, notice: 'short', view: 'trend' },
    hard: { name: '상', pledges: 3, stars: 3, events: [3, 6, 9], rewinds: 1, notice: 'rumor', view: 'signs' },
  };
  const PLEDGES = {
    jobs: { name: '일자리 많은 마을', rule: '주민 10명 중 8명 이상이 일한다' },
    price: { name: '물가가 안정된 마을', rule: '빵값이 연초보다 10% 넘게 오르거나 내리지 않는다' },
    steady: { name: '흔들리지 않는 마을', rule: '한 해 동안 문을 닫거나 이자 때문에 직원을 내보낸 가게가 없다' },
    bank: { name: '튼튼한 은행', rule: '은행 재산이 연초보다 줄지 않는다' },
  };
  const EVENTS = {
    drought: { name: '밀 흉작', months: 4,
      detail: '옆 마을에 비가 안 온대요. 다음 달부터 밀가루가 비싸져 빵과 음식 값이 오를 수 있어요.',
      short: '옆 마을에 비가 안 온대요.', rumor: '밀밭이 말랐다는 소문이 돌아요.',
      start: '흉작으로 밀가루 값이 뛰었어요. 빵집과 식당의 재료비가 올라요.', end: '밀가루 값이 제자리로 돌아왔어요.' },
    festival: { name: '마을 축제', months: 2,
      detail: '다음 달 마을 축제가 열려요. 두 달 동안 손님이 몰리고, 값도 오를 수 있어요.',
      short: '거리에 축제 현수막이 걸렸어요.', rumor: '곧 큰 행사가 있다는 소문이 돌아요.',
      start: '축제가 시작됐어요! 마을 밖에서 손님이 몰려와요.', end: '축제가 끝나고 손님들이 돌아갔어요.' },
    rival: { name: '옆 마을 은행의 고금리 예금', months: 3,
      detail: '옆 마을 은행이 다음 달부터 이자를 2%p 더 준대요. 우리 예금이 빠져나갈 수 있어요.',
      short: '주민들이 옆 마을 은행 전단지를 보고 있어요.', rumor: '이자를 더 주는 곳이 있다는 소문이 돌아요.',
      start: '옆 마을 은행이 이자를 2%p 더 주기 시작했어요. 예금을 많이 모아둔 은행일수록 더 많이 빠져나가요.', end: '옆 마을 은행의 특별 예금이 끝났어요.' },
  };
  const TURNS = {
    squeeze: { name: '유동성 경색', months: 4, outlook: '여름 무렵 돈이 귀해질 조짐이 보입니다. 예금이 크게 빠져나갈 수 있으니 금고를 채울 방법을 준비하세요.',
      start: '돈줄이 말랐어요. 주민과 가게가 앞다퉈 예금을 찾아가요.', end: '돈이 다시 돌기 시작했어요. 예금이 돌아와요.' },
    hike: { name: '기준금리 인상기', months: 8, outlook: '중앙은행이 금리를 연달아 올릴 태세입니다. 변동금리로 빌린 가게가 흔들리고, 예금도 더 비싸집니다.',
      start: '중앙은행이 금리를 본격적으로 올리기 시작했어요.', end: '중앙은행이 금리 인상을 멈췄어요.' },
    correction: { name: '버블 조정기', months: 5, outlook: '권리금이 너무 올랐다는 말이 나옵니다. 거품이 꺼지면 권리금을 믿고 빌려준 돈부터 위험해집니다.',
      start: '권리금이 떨어지기 시작했어요. 팔려는 사람만 있고 사려는 사람이 없어요.', end: '권리금 하락이 멈췄어요.' },
  };
  // 나라 경기: 우리 마을과 상관없이 중앙은행을 움직인다
  const NATION = {
    hot: { name: '과열', text: '나라 전체의 물가가 빠르게 오릅니다. 중앙은행이 올해 금리를 올릴 것으로 보입니다.' },
    calm: { name: '안정', text: '나라 경기는 잔잔합니다. 금리는 거의 그대로이거나 한 번쯤 움직일 것으로 보입니다.' },
    cold: { name: '침체', text: '나라 전체에 손님이 줄었습니다. 우리 거리도 한산해질 수 있고, 중앙은행은 금리를 내릴 것으로 보입니다.' },
  };
  const OMENS = { // 통보 두 달 전에 들리는 이야기
    up: { detail: (m, d) => `중앙은행이 ${m}월에 기준금리를 ${d}%p 올릴 거라는 전망이 나왔어요. 변동금리로 빌린 가게를 살펴보세요.`, short: m => `${m}월에 금리가 오를 거라는 뉴스가 나왔어요.`, rumor: () => '전국의 물가가 심상치 않다는 소문이 돌아요.' },
    down: { detail: (m, d) => `중앙은행이 ${m}월에 기준금리를 ${d}%p 내릴 거라는 전망이 나왔어요. 고정금리로 빌린 가게는 혜택을 못 받아요.`, short: m => `${m}월에 금리가 내릴 거라는 뉴스가 나왔어요.`, rumor: () => '전국의 가게가 손님이 없어 울상이라는 소문이 돌아요.' },
    flat: { detail: m => `${m}월에는 기준금리가 그대로일 거라는 전망이 나왔어요.`, short: m => `${m}월에는 금리가 그대로일 것 같다는 뉴스가 나왔어요.`, rumor: () => '나라 경기가 잠잠하다는 소문이 돌아요.' },
  };
  const POLICIES = {
    special: { rank: 1, name: '특판예금', good: '4개월 동안 예금이 더 들어오고, 일부는 단골로 남습니다.', cost: '그동안 예금이자가 0.5%p 더 나갑니다. 끝나면 늘어난 예금이 다시 빠지니 모두 빌려주지 마세요.', months: 4 },
    refi: { rank: 1, name: '서민 대환대출', good: '어려운 가게의 대출을 연 4% 고정금리로 바꾸고 사채를 갚아줍니다. 가게는 정부 지원금으로 숨을 돌립니다.', cost: '이자 수입이 줄어듭니다. 사채가 있으면 가게마다 1,500만 원이 금고에서 나갑니다.' },
    guarantee: { rank: 1, name: '신용보증', good: '6개월 동안 가게가 망해도 빌려준 돈의 95%를 돌려받습니다. 투기 대출은 빠집니다.', cost: '보증료 50만 원을 냅니다.', months: 6 },
    bond: { rank: 1, name: '긴급 은행채', good: '금고에 바로 4,000만 원이 들어옵니다.', cost: '연 6% 이자를 내고, 여섯 달 뒤부터 매달 500만 원씩 갚습니다.' },
    voucher: { rank: 1, name: '지역상품권', good: '3개월 동안 거리에 손님이 늘어납니다.', cost: '발행비 50만 원이 들고, 값이 오르기 쉽습니다.', months: 3 },
    gear: { rank: 1, name: '설비 지원금', good: '가장 붐비는 가게에 기계를 들여 줄을 줄입니다. 값이 오르는 속도가 느려집니다.', cost: `은행 돈 ${T.gearCost}만 원이 나갑니다. 기계가 일손을 대신해 그 가게가 사람을 덜 뽑을 수 있습니다.` },
    convert: { rank: 2, name: '안심전환', good: '변동금리 대출을 모두 지금보다 1%p 높은 고정금리로 바꿉니다. 앞으로 금리가 더 올라도 가게가 안전합니다.', cost: '당장은 가게 부담이 늘고, 금리가 올라도 이자 수입이 늘지 않습니다.' },
    ltv: { rank: 3, name: '투기지역 LTV 규제', good: '6개월 동안 권리금 거품이 식고, 투기 대출은 절반까지만 나갑니다.', cost: '거래가 줄어 손님이 조금 줍니다.', months: 6 },
  };
  const TERMS = {
    loan: ['대출금리', '돈을 빌린 대가로 내는 이자의 비율이에요. 오르면 빚 있는 가게의 부담이 커져요.'],
    margin: ['예대마진', '대출이자로 받는 돈과 예금이자로 주는 돈의 차이예요. 은행은 이 차이로 살아가요.'],
    fixed: ['고정금리와 변동금리', '고정금리는 빌릴 때 이자가 끝까지 가고, 변동금리는 시장 금리를 따라 바뀌어요. 금리가 오를 때 고정은 은행이, 변동은 빌린 사람이 손해를 봐요.'],
    spread: ['가산금리', '기준금리 위에 은행이 덧붙이는 이자예요. 떼일 위험이 큰 손님에게는 더 받기도 해요. 은행은 안전해지지만 손님의 부담은 커져요.'],
    collateral: ['담보', '빚을 못 갚을 때 대신 가져가기로 한 재산이에요.'],
    rollover: ['만기 연장', '갚기로 한 날을 미루는 일이에요. 멀쩡한 가게도 연장이 막히면 위험해질 수 있어요.'],
    inflation: ['인플레이션', '물건값이 전반적으로 계속 오르는 현상이에요. 사려는 사람이 만들 수 있는 양보다 많으면 생겨요.'],
    cost: ['비용 인상 인플레이션', '손님이 늘지 않아도 재료비가 오르면 물건값이 올라요.'],
    default: ['부도', '빚을 갚지 못하게 된 상태예요. 은행도 빌려준 돈의 일부를 잃어요.'],
    liquidity: ['유동성', '바로 쓸 수 있는 현금이 얼마나 있는지예요. 재산이 많아도 현금이 없으면 은행은 멈춰요.'],
    payday: ['주거래 은행', '월급이 들어오고 생활비가 나가는 은행이에요. 대출로 맺은 인연이 예금으로 돌아와, 은행이 빌려줄 돈이 늘어요.'],
    overhead: ['고정비', '손님이 없어도 매달 나가는 돈이에요. 월세나 전기료, 이자가 여기 들어가요. 고정비가 낮은 가게는 불황에도 오래 버텨요.'],
    lag: ['정책 시차', '금리를 바꿔도 효과는 몇 달 뒤에 나타나요. 그래서 미리 움직여야 해요.'],
    multiplier: ['승수효과', '한 사람이 받은 월급이 다른 가게의 매출이 되고, 그 가게가 또 사람을 뽑아요.'],
    base: ['기준금리', '중앙은행이 정하는 금리의 출발점이에요. 오르면 예금과 대출의 금리도 따라 움직여요.'],
    reverse: ['역마진', '주는 이자가 받는 이자보다 많은 상태예요. 영업을 할수록 은행이 손해를 봐요.'],
    shadow: ['사채', '은행에서 못 빌린 사람이 비싼 이자로 쓰는 돈이에요. 이자가 새어 나가 마을 씀씀이가 줄고, 은행 예금도 사채업자에게 빠져나가요.'],
    bubble: ['거품', '실제 쓸모보다 값이 오를 거라는 기대만으로 가격이 부푼 상태예요. 기대가 꺾이면 빠르게 꺼져요.'],
    ltv: ['담보 한도(LTV)', '담보 가치에서 얼마까지 빌려주는지의 비율이에요. 낮추면 값이 떨어져도 은행이 안전해요.'],
  };
  const NAMES = ['민수', '지은', '서준', '하늘', '유나', '도윤', '은지', '태오', '보라', '준호', '수아', '현우', '다인', '시윤'];

  // ---- 도우미 -------------------------------------------------------------
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  function rand(seed, a, b) { // 상태 없는 난수: 되감아도 같은 달에는 같은 값
    let h = (seed ^ Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  function money(v) {
    const n = Math.round(Math.abs(v)), e = Math.floor(n / 10000), m = n % 10000;
    const s = (e ? e + '억 ' : '') + (m || !e ? m.toLocaleString('ko-KR') + '만 ' : '');
    return (v < 0 && n ? '-' : '') + s + '원';
  }
  const josa = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? a : b);
  const pct = r => (Math.round(r * 100) / 100).toFixed(2).replace(/0$/, '') + '%';
  const abs = s => (s.year - 1) * 12 + s.month;
  const capOf = x => 1 + x.staff + x.extra; // 주인 + 직원 + 기계가 해내는 일의 양
  const debt = x => x.loans.reduce((a, l) => a + l.p, 0);
  const allLoans = s => s.shops.flatMap(x => x.loans).concat(s.resLoans);
  const loansTotal = s => allLoans(s).reduce((a, l) => a + l.p, 0);
  const varTotal = s => allLoans(s).filter(l => l.fix === null).reduce((a, l) => a + l.p, 0);
  const equity = s => s.vault + loansTotal(s) - s.deposits - s.bond;
  const employed = s => s.residents.filter(r => r.job).length;
  const jobsGoal = s => Math.ceil(s.residents.length * 0.8 - 1e-9);
  const bankGoal = s => s.rank >= 3 ? T.bankGoal : 0; // 올해 재산이 늘어야 하는 비율
  const bakery = s => s.shops[0];
  const breadPrice = s => Math.round(3000 * bakery(s).price / 50) * 50;
  const active = (s, id) => s.events.some(e => e.id === id && e.on) || !!(s.turn && s.turn.id === id && s.turn.on);
  const heard = (s, e) => e.on || e.done || s.month >= e.start - 1 || (s.month === e.start - 2 && s.week >= (DIFF[s.difficulty].notice === 'rumor' ? 3 : 1)); // 주민과 은행장이 이미 아는 사건인가. 두 달 전에 예고해야, 달을 마감한 뒤 "다음 달부터"가 맞는 말이 된다
  const fx = (s, id) => (s.fx[id] || 0) > abs(s);
  const shopOf = (s, id) => s.shops.find(x => x.id === id);
  const avgLoan = s => mean(s.rateWeeks), avgDep = s => mean(s.depWeeks);
  const rateOf = (s, l, avg) => (l.fix === null ? (avg === undefined ? avgLoan(s) : avg) : l.fix) + l.add;
  const tied = s => s.rank >= 2; // 대출금리가 기준금리에 묶여 있는가
  const pledgeList = s => tied(s) ? ['jobs', 'steady', 'bank'] : ['jobs', 'price', 'bank'];
  const spreadOf = s => s.loanRate - s.baseRate;
  const shift = s => s.rank >= 2 ? s.baseRate - 3 : 0; // 기준금리가 3%에서 벗어난 만큼 '보통' 금리도 움직인다
  // 이번 달에 고를 수 있는 대출금리: 달이 시작할 때의 금리에서 위아래로 loanStep까지
  const loanRange = s => { const from = s.monthRate === undefined ? s.loanRate : s.monthRate; const [lo, hi] = tied(s) ? [s.baseRate, s.baseRate + T.spreadMax] : [T.loanMin, T.loanMax]; return [Math.max(lo, from - T.loanStep), Math.min(hi, from + T.loanStep)]; };
  const crowdRate = s => avgLoan(s) - (1 - T.crowdFollow) * shift(s); // 거리 손님이 느끼는 금리
  function setLoan(s, v) { const [a, b] = loanRange(s); s.loanRate = clamp(v, a, b); return s.loanRate === v; } // 한도에 걸리면 false
  const strained = s => s.loanRate - shift(s) > 7; // 손님과 씀씀이가 빠르게 줄기 시작하는 금리인가
  const patience = (s, r) => 0.08 + 0.025 * (s.residents.indexOf(r) * 3 % 10); // 빵값이 연초보다 얼마나 올라야 불만인지는 주민마다 다르다(8~30%)
  function gripe(s, r) { // 불만인 까닭. 일이 있고, 일터가 멀쩡하고, 빵값이 참을 만하면 만족한다(null)
    if (!r.job) return 'job';
    const x = shopOf(s, r.job), l = !x && s.resLoans.find(l => l.who === r.name && l.kind === 'stall');
    if (x ? x.shadow || (x.profit < 0 && x.cash < 170) : l && l.warn) return 'shop';
    return !r.regular && bakery(s).price / s.base.price - 1 > patience(s, r) ? 'bread' : null; // 단골은 빵값이 올라도 은행 편이다
  }
  const happy = (s, r) => !gripe(s, r);
  function gripes(s) { // 많은 불만부터: [이름, 사람 수]
    const n = { bread: 0, job: 0, shop: 0 }; for (const r of s.residents) { const g = gripe(s, r); if (g) n[g]++; }
    return [['빵값 불만', n.bread], ['일자리 없음', n.job], ['일터가 어려움', n.shop]].filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
  }
  const mood = s => s.residents.filter(r => happy(s, r)).length;
  const sour = s => mood(s) * 2 < s.residents.length; // 민심이 절반 아래인가
  const depRef = s => 2 + T.depFollow * shift(s);
  // 변동금리 가게의 추가 부담: 익숙하던 금리(l.from)보다 오른 만큼. 내렸으면 음수로, 그만큼 숨을 돌린다
  const bite = (s, x, plus) => tied(s) ? x.loans.reduce((a, l) => a + (l.fix === null && l.from !== undefined ? l.p * (rateOf(s, l) + (plus || 0) - l.from) * T.varBite / 1200 : 0), 0) : 0;
  const dueOf = (s, x, plus) => x.loans.reduce((a, l) => a + l.p * (rateOf(s, l) + (l.fix === null ? plus || 0 : 0)) / 1200, 0);
  const burden = (s, x, plus) => dueOf(s, x, plus) + bite(s, x, plus) + x.shadow * 0.18 / 12; // 한 달에 빚 때문에 나가는 돈
  // 기준금리가 plus만큼 더 움직이면 적자가 되는 가게
  const turned = s => s.loanRate - avgLoan(s); // 이번 달에 다이얼을 돌린 만큼은 다음 이자에 반영된다
  const shaky = (s, plus) => s.shops.filter(x => x.open && x.profit - (burden(s, x, (plus || 0) + turned(s)) - burden(s, x)) < 0);
  const floating = x => x.loans.length > 0 && x.loans.reduce((a, l) => a + (l.fix === null ? l.p : 0), 0) * 2 > debt(x); // 빚의 절반 넘게 변동금리인가
  // 창구에서 보여줄 단서: 이 대출을 변동으로 해주고 기준금리가 1%p 오르면 가게가 버티는가
  function rateRisk(s, c) {
    if (!tied(s) || !c.shop || c.kind === 'spec') return null;
    const x = shopOf(s, c.shop), p = c.amount, d = turned(s), rate = s.loanRate, now = x.profit - (burden(s, x, d) - burden(s, x)) - (c.kind === 'maturity' ? 0 : p * rate / 1200);
    const own = c.kind === 'maturity' && !c.fixed ? 0 : p * (1 + T.varBite) / 1200; // 이미 변동인 빚은 가게 몫에 들어 있다
    return { now, after: now - (burden(s, x, 1 + d) - burden(s, x, d)) - own };
  }
  // 앞으로 돌아올 만기: 창구에 카드가 놓이는 달(만기 달을 마감한 다음 달)을 기준으로 가까운 것부터
  const nextDue = s => s.shops.filter(x => x.open).flatMap(x => x.loans.map(l => ({ who: x.name, p: l.p, at: l.due + 1, easy: healthy(x, l.p) })))
    .concat(s.resLoans.map(l => ({ who: l.who, p: l.p, at: l.due + 1, easy: l.kind !== 'stall' }))).filter(d => d.at > abs(s)).sort((a, b) => a.at - b.at);
  const healthy = (x, p) => x.profit > 0 && x.cash >= p * 0.06;
  const monthlyIn = s => allLoans(s).reduce((a, l) => a + l.p * rateOf(s, l, s.loanRate) / 1200, 0);
  const monthlyOut = s => s.deposits * (s.depRate + (fx(s, 'special') ? T.specialCost : 0)) / 1200 + s.bond * 6 / 1200;

  const tally = (s, k, v) => { s.book = s.book || {}; s.book[k] = (s.book[k] || 0) + v; }; // 올해 금고의 큰 흐름: 무너진 이유를 알려줄 때 쓴다
  function news(s, text, kind) { s.news.push({ y: s.year, m: s.month, text, kind: kind || 'info' }); if (s.news.length > 150) s.news.shift(); }
  function term(s, key) {
    if (s.terms.includes(key)) return;
    s.terms.push(key);
    news(s, `방금 겪은 일: ${TERMS[key][0]}. ${TERMS[key][1]}`, 'term');
  }

  // ---- 시작 ---------------------------------------------------------------
  const mkLoan = (p, due, kind, fix, add, rec) => ({ p, due, kind, fix: fix === undefined ? null : fix, add: add || 0, rec: rec || T.recover });
  function newTown(seed) {
    const shop = (id, name, price0, staff, share, cash, loan) => ({
      id, name, price0, staff, slots: staff, extra: 0, share, cash, loans: [loan], price: 1,
      open: true, ratio: 1, profit: 0, missed: false, pending: [], shadow: 0,
      why: { price: '아직 값이 바뀌지 않았어요.', staff: '아직 직원이 바뀌지 않았어요.', queue: '평소만큼 손님이 와요.' },
    });
    const s = {
      seed, year: 1, month: 1, week: 0, rank: 1, rankYear: 1, vault: T.vault, deposits: T.deposits, depBase: T.deposits, bond: 0, bondFrom: 0,
      loanRate: T.loanRate, depRate: T.depRate, rateWeeks: [5, 5, 5, 5], depWeeks: [2, 2, 2, 2], rateHist: [5, 5, 5],
      baseRate: 3, depUnlocked: false, stars: 0, vital: 1, premium: 1, peak: 1, heat: 0, heatWhy: [], turn: null,
      shops: [
        shop('bakery', '빵집', 3000, 2, T.bakeryShare, 400, mkLoan(5000, 15, 'old', 5)),
        shop('flower', '꽃집', 10000, 1, 0.15, 200, mkLoan(2000, 21, 'old')),
        shop('diner', '식당', 9000, 1, 0.20, 250, mkLoan(5000, 6, 'old')),
        shop('tools', '철물점', 12000, 1, 0.18, 220, mkLoan(5000, 9, 'old', 5)),
        shop('clothes', '옷가게', 30000, 1, 0.18, 220, mkLoan(3000, 18, 'old')),
      ],
      residents: NAMES.slice(0, 10).map(name => ({ name, job: null, idle: 0 })), resLoans: [],
      demandJobs: 6, houseBoost: 0, storage: false, cards: [], cardLog: {}, visitors: 0, lent: 0, lentSum: 0,
      slots: [], used: [], fx: {}, events: [], news: [], terms: [], history: [], lastPledges: [], dead: false, ended: false,
    };
    let i = 0;
    for (const x of s.shops) for (let k = 0; k < x.staff; k++) s.residents[i++].job = x.id;
    s.traffic = traffic(s, 5); demand(s, 5).forEach(([x, r]) => { x.ratio = r; }); // 첫 손님의 단서도 사실이 되도록 처음부터 계산해 둔다
    return s;
  }

  // 올해의 경기 전망: 압력이 쌓였으면 전환기, 아니면 평상시
  function outlook(s) {
    if (s.quiet) return { turn: null, quiet: true, text: '작년에 거품이 터지기 전에 식힌 덕분에 올해는 조용합니다. 다만 쌓인 압력은 사라지지 않고 내년으로 미뤄졌습니다.', why: s.heatWhy };
    if (s.heat < T.turnAt) return { turn: null, text: '큰 위기의 조짐은 없습니다. 마을을 키우기 좋은 해입니다. 다만 지금의 결정이 다음 해의 압력으로 쌓입니다.', why: s.heatWhy };
    const id = s.rank >= 3 && s.premium > 1.1 ? 'correction' : s.rank >= 2 && s.baseRate <= T.hikeFrom ? 'hike' : 'squeeze'; // 이미 높은 금리는 더 오르지 않는다. 그때는 돈줄이 마른다
    return { turn: id, text: TURNS[id].outlook + (id === 'hike' && s.rank >= 3 ? ' 권리금도 꺾이기 쉬우니 투기 대출을 조심하세요.' : ''), why: s.heatWhy };
  }
  // 올해 나라 경기와 기준금리 움직임(4, 7, 10월). 마을 사정은 보지 않는다
  function nation(s) {
    const r = k => rand(s.seed, 700 + s.year, k), base = Math.min(s.baseRate, T.baseMax), lean = (base - 3) * 0.16, surge = outlook(s).turn === 'hike';
    const mood = surge || (base <= T.hikeFrom && r(0) < 0.42 - lean) ? 'hot' : base > T.baseMin + 1 && r(0) > 0.7 - lean ? 'cold' : 'calm';
    const pick = [[1, 1, 0], [1, 0, 1], [0, 1, 1]][Math.floor(r(1) * 3)], one = [0, 0, 0]; if (r(2) < 0.6) one[Math.floor(r(1) * 3)] = r(3) < 0.5 ? 1 : -1;
    let at = base;
    const moves = (surge ? [1, 1, 1] : mood === 'hot' ? pick : mood === 'cold' ? pick.map(d => -d) : one).map(d => { const to = clamp(at + d, T.baseMin, T.baseMax), v = to - at; at = to; return v; });
    return { mood, moves };
  }
  // 다가오는 통보: 이미 소문이 돌았을 때만 방향을 알려준다
  function omen(s) {
    if (!tied(s) || !s.bankPlan) return null;
    const i = [4, 7, 10].findIndex(m => s.month <= m); if (i < 0) return null;
    const at = 4 + i * 3, d = s.bankPlan[i];
    return { at, heard: s.month >= at - 1, d, dir: d > 0 ? 'up' : d < 0 ? 'down' : 'flat' };
  }
  const policyList = s => Object.keys(POLICIES).filter(id => POLICIES[id].rank <= s.rank);

  function startYear(s, difficulty, pledges, slots, seed) {
    if (seed !== undefined) s.seed = seed;
    const d = DIFF[difficulty], ids = Object.keys(EVENTS), o = outlook(s);
    s.difficulty = difficulty; s.pledges = pledges.slice(); s.slots = (slots || []).slice(0, 3); s.used = []; s.fx = {};
    s.monthRate = s.loanRate; s.month = 1; s.week = 0; s.ended = false; s.dead = false; s.history = []; s.cards = []; s.cardLog = {}; s.visitors = 0; s.lent = 0; s.lentSum = 0; s.book = {};
    s.reviewed = false; s.over = 0; s.angry = 0; s.log = { rate: [], base: [], dep: [], act: [], seen: [] }; // 올해 내린 결정: 6월 점검에서 "금리만 달랐다면"을 다시 돌려볼 때 쓴다
    for (const x of s.shops) if (!x.open) { // 빈 점포에는 새 주인이 들어온다
      Object.assign(x, { open: true, staff: 0, slots: 1, extra: 0, cash: 300, loans: [], shadow: 0, pending: [], missed: false, profit: 0, lastRatio: undefined });
      x.why.staff = '새 주인이 가게를 열었어요.'; news(s, `${x.name} 자리에 새 주인이 들어왔어요.`, 'good');
    }
    for (const x of s.shops) if (food(x) && x.costUp > 0.001) { // 해를 넘긴 흉작은 새해에 끝난다. 부푼 값이 새해 기준이 되지 않게 먼저 되돌린다
      x.price *= 1 - x.costUp; x.why.price = '새 밀이 들어와 재료비가 내렸어요.'; news(s, `새 밀이 들어와 ${x.name}의 값이 제자리로 돌아왔어요.`, 'good');
    }
    for (const x of s.shops) { x.costUp = 0; x.tight = 0; x.saveTo = 0; }
    for (const l of s.resLoans) if (l.warn) { // 작년 말의 경고는 신문에 묻혀 못 봤을 수 있다. 새해에 다시 알리고 한 달을 더 준다
      l.warn = 'again'; const { bad } = stall(s, l); news(s, `${l.who}의 수레가 ${bad || '작년 말부터'} 힘들어해요. 2월까지 나아지지 않으면 장사를 접어요.`, 'warn');
    }
    if (tied(s) && s.baseRate > T.baseMax) { const d = s.baseRate - T.baseMax; s.baseRate -= d; s.loanRate -= d; s.depRate = clamp(s.depRate - d, T.depMin, T.depMax); news(s, `나라 물가가 잡혀 중앙은행이 새해 기준금리를 ${pct(s.baseRate)}로 내렸어요.`, 'notice'); } // 예전 저장에서 너무 높이 오른 금리
    if (tied(s)) { const n = nation(s); s.nation = n.mood; s.bankPlan = n.moves; s.loanRate = clamp(s.loanRate, s.baseRate, s.baseRate + T.spreadMax); s.monthRate = s.loanRate; } else { s.nation = null; s.bankPlan = null; }
    s.shaken = []; s.notice = null;
    s.base = { price: bakery(s).price, equity: equity(s), vault: s.vault };
    for (let i = ids.length - 1; i > 0; i--) { // 같은 해에 같은 이벤트는 한 번만
      const j = Math.floor(rand(s.seed, 900 + s.year, i) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    s.events = d.events.map((m, i) => ({ id: ids[i], on: false, done: false,
      start: clamp(m + Math.floor(rand(s.seed, 800 + s.year, i) * 3) - 1, 3, 10), months: EVENTS[ids[i]].months }));
    s.turn = o.turn ? { id: o.turn, on: false, done: false, start: o.turn === 'hike' ? 4 : 5, months: TURNS[o.turn].months } : null;
    news(s, `${s.year}년 차가 시작됐어요. 공약: ${pledges.map(p => PLEDGES[p].name).join(', ')}`);
    return s;
  }
  const tooEasy = (s, difficulty) => difficulty === 'easy' && s.stars + DIFF.easy.stars >= T.starsToPromote; // 승진을 정하는 마지막 별은 "중"이나 "상"에서만 받는다
  function checkPledgeChoice(s, difficulty, pledges) {
    if (tooEasy(s, difficulty)) return '마지막 별은 난이도 "중"이나 "상"에서 받아야 해요.';
    const n = DIFF[difficulty].pledges;
    if (new Set(pledges).size !== n) return `공약을 ${n}개 골라주세요.`;
    if (n < 3 && s.lastPledges.length && s.lastPledges.length < 3 && pledges.every(p => s.lastPledges.includes(p))) return '작년에 고르지 않은 공약을 1개 이상 넣어주세요.';
    return null;
  }

  // ---- 손님 카드 -----------------------------------------------------------
  function clues(s, card) {
    if (card.who) {
      const r = s.residents.find(x => x.name === card.who);
      return [r.job ? '지금 일하고 있음' : `${Math.max(1, r.idle)}개월째 일이 없음`, card.what === 'stall' ? `거리 손님이 평소의 ${Math.round(s.traffic / usual(s) * 100)}% (${T.stallNeed * 100}% 필요)` : `쓸 곳: ${card.use}`];
    }
    const x = shopOf(s, card.shop);
    const make = {
      customers: () => x.ratio > 1.04 ? '손님이 많아 줄을 섬' : x.ratio >= 0.93 ? '손님이 지금 일손에 딱 맞음' : '손님이 줄어 한산함',
      debt: () => debt(x) ? `이미 빚 ${money(debt(x))}` : '기존 빚 없음',
      use: () => `쓸 곳: ${card.use}`,
      promise: () => x.missed ? '이자를 밀린 적이 있음' : '이자를 밀린 적이 없음',
      cash: () => healthy(x, card.amount) ? '모아둔 돈이 넉넉함' : '모아둔 돈이 빠듯함',
      premium: () => s.premium > 1.03 ? `권리금이 원래보다 ${Math.round((s.premium - 1) * 100)}% 오름` : s.premium < 0.97 ? '권리금이 떨어지는 중' : '권리금은 아직 제자리',
    };
    const out = card.clues.map(k => make[k]());
    if (x.shadow) out.push('사채를 쓰고 있음');
    return out;
  }
  function addCard(s, c) {
    const card = Object.assign({}, c, { since: abs(s), rate: avgLoan(s) });
    card.clueText = clues(s, card);
    s.cards.push(card); if (c.kind !== 'maturity') s.visitors++;
  }
  function askers(s) { // 지금 금리라면 돈을 빌리러 올 만한 손님
    const r = avgLoan(s) - shift(s); // 기준금리가 오른 만큼은 손님도 받아들인다
    return CARDS.filter(c => {
      const log = s.cardLog[c.id];
      if (s.cards.some(k => k.id === c.id || (c.shop && k.shop === c.shop))) return false;
      if (log && (log.yes || log.times >= 2 || abs(s) - log.at < 2)) return false;
      if (r > c.maxRate) return false;
      if (c.kind === 'resident') return s.residents.some(p => c.what === 'stall' ? !p.job : p.job && !s.resLoans.some(l => l.who === p.name));
      const x = shopOf(s, c.shop);
      if (!x.open || x.pending.length) return false;
      if (c.kind === 'spec') return s.rank >= 3 && s.premium > 1.03 && !active(s, 'correction') && !x.loans.some(l => l.kind === 'spec') && x.cash > 60;
      const weak = x.profit < 0 && x.cash < 170;
      if (c.kind === 'rescue') return weak && !x.shadow;
      return (x.staff >= x.slots || !s.residents.some(p => !p.job)) && x.cash > 60 && !weak;
    });
  }
  function visit(s, slot) {
    const r = avgLoan(s) - shift(s), want = slot === 0 ? (r > 7 ? 0.6 : 1) : clamp(0.55 - (r - 5) * 0.13, 0.05, 0.95);
    if (rand(s.seed, abs(s), 40 + slot) > want) return;
    const ok = askers(s);
    if (!ok.length) return;
    const urgent = ok.filter(c => c.kind === 'rescue'), hot = ok.filter(c => c.kind === 'spec');
    const pool = urgent.length ? urgent : hot.length && rand(s.seed, abs(s), 90 + slot) < 0.5 ? hot : ok;
    const c = Object.assign({}, pool[Math.floor(rand(s.seed, abs(s), 60 + slot) * pool.length)]);
    if (c.kind === 'resident') {
      const who = s.residents.filter(p => c.what === 'stall' ? !p.job : p.job && !s.resLoans.some(l => l.who === p.name));
      c.who = who[Math.floor(rand(s.seed, abs(s), 70) * who.length)].name;
    }
    if (c.kind !== 'resident' && c.kind !== 'spec') c.amount = Math.round(c.amount * T.rankLoan[s.rank] / 500) * 500; // 번화가일수록 큰돈이 오간다
    if (tied(s) && c.kind === 'expand') c.alt = 'fixed'; // 이제 물어볼 것은 고정이냐 변동이냐다
    if (c.kind === 'expand' && s.storage && c.shop !== 'tools') c.amount -= 500;
    if (s.cardLog[c.id]) c.say = '지난번엔 돌아갔지만, 사정이 더 급해졌어요. ' + c.say;
    addCard(s, c);
  }

  // 창구의 세 가지 답: 이름, 빌려줄 돈, 무엇이 달라지는지
  function offers(s, c) {
    c = Object.assign({}, c, { rate: s.loanRate }); // 창구의 금리는 언제나 지금 다이얼의 금리다
    const half = Math.round(c.amount / 2), r = pct(c.rate), no = t => ({ id: 'no', label: '거절', amount: 0, text: t });
    if (c.kind === 'maturity' && tied(s) && !c.spec) return [
      { id: 'full', label: '변동으로 연장', amount: 0, text: `지금은 ${pct(c.rate + (c.add || 0))}. 앞으로 기준금리를 따라 함께 움직입니다.` },
      { id: 'alt', label: '고정으로 연장', amount: 0, text: `1년 동안 ${pct(c.rate + (c.add || 0))}로 묶습니다. 금리가 오르면 가게가 안전하고, 내리면 가게만 손해입니다.` },
      { id: 'no', label: '모두 돌려받기', amount: 0, text: c.who ? '돈을 모두 돌려받습니다. 수레 장사라면 일자리를 잃습니다.' : '잘되는 가게는 깔끔하게 갚고, 어려운 가게는 설비를 팔고 직원을 내보냅니다.' }];
    if (c.kind === 'maturity') return [
      { id: 'full', label: '1년 연장', amount: 0, text: `지금 금리(${pct(c.rate + (c.add || 0))})로 1년 더 빌려줍니다.` + (c.spec ? ' 그 안에 권리금이 꺼지면 손해를 봅니다.' : '') },
      { id: 'alt', label: '일부 갚고 연장', amount: 0, text: `${money(c.amount * 0.3)}을 먼저 돌려받습니다. 가게의 현금이 줄어듭니다.` },
      { id: 'no', label: '모두 돌려받기', amount: 0, text: c.spec ? '권리금이 빌릴 때보다 높으면 점포를 팔아 깔끔하게 갚습니다. 아니면 설비를 팔고 직원을 내보냅니다.' : c.who ? '돈을 모두 돌려받습니다. 수레 장사라면 일자리를 잃습니다.' : '잘되는 가게는 깔끔하게 갚고, 어려운 가게는 설비를 팔고 직원을 내보냅니다.' }];
    // 주민에게 빌려주면 무엇이 좋은가: 월급 통장(예금), 일자리나 철물점 손님, 빵값에 덜 흔들리는 단골
    const guest = c.who && s.residents.find(x => x.name === c.who), gain = !c.who ? '' : (c.what === 'stall' ? `일자리가 하나 생깁니다. 이자는 ${T.stallRate}%까지 버팁니다.${c.rate > T.stallRate ? ' 지금 금리로는 못 버팁니다.' : ''}` : '몇 달 동안 철물점 손님이 늘어납니다.') + (guest && guest.regular ? '' : ` 단골이 되어 월급 통장을 옮겨 오고(예금 약 +${T.payday}만 원), 빵값이 올라도 불만을 갖지 않습니다.`);
    if (tied(s) && c.alt === 'fixed') return [
      { id: 'full', label: '변동금리로', amount: c.amount, text: `지금은 ${r}. 기준금리가 오르면 ${c.shop ? '가게' : '주민'}의 부담이 커지고, 내리면 가벼워집니다. ${gain}`.trim() },
      { id: 'alt', label: '고정금리로', amount: c.amount, text: `1년 동안 ${r}. 기준금리가 오르면 ${c.shop ? '가게' : '주민'}는 안전하고 은행이 손해를 봅니다.`.replace('주민는', '주민은') },
      no(c.shop ? '가게는 지금 크기로 버팁니다. 두 달 뒤 다시 올 수 있습니다.' : '주민은 혼자 해결해야 합니다.')];
    if (c.kind === 'expand') return [
      { id: 'full', label: '승낙', amount: c.amount, text: `변동금리 ${r}. 다음 달 자리가 하나 늘고, 새 설비 덕에 손님도 늘어납니다.` },
      c.alt === 'fixed' ? { id: 'alt', label: '고정금리로', amount: c.amount, text: `${r}로 고정합니다. 금리가 올라도 가게는 안전하지만, 은행 수입도 늘지 않습니다.` }
        : { id: 'alt', label: '절반만', amount: half, text: '중고 설비로 시작합니다. 자리는 석 달 뒤에 늘고, 손님은 그대로입니다.' },
      no('가게는 지금 크기로 버팁니다. 두 달 뒤 다시 올 수 있습니다.')];
    if (c.kind === 'rescue') return [
      { id: 'full', label: '승낙', amount: c.amount, text: `담보 없이 변동금리 ${r}. 망하면 70%만 돌려받습니다.` },
      { id: 'alt', label: '담보 잡고 +2%p', amount: c.amount, text: `금리 ${pct(c.rate + 2)}. 망해도 95%를 돌려받지만, 가게의 부담이 커집니다.` },
      no(s.rank >= 2 ? '가게가 사채를 찾아갈 수 있습니다. 그러면 거리의 손님과 우리 예금이 함께 줄어듭니다.' : '가게는 혼자 버텨야 합니다.')];
    if (c.kind === 'spec') return [
      { id: 'full', label: '전액 승낙', amount: c.amount, off: fx(s, 'ltv'), text: `수수료 ${money(c.amount * T.specFee)}을 바로 받고, 금리도 ${pct(c.rate + T.specAdd)}로 높습니다. 만기인 1년 안에 권리금이 꺼지면 절반을 잃습니다.` },
      { id: 'alt', label: '한도 줄여 절반', amount: half, text: `수수료 ${money(half * T.specHalfFee)}, 금리 ${r}. 담보 한도를 낮춰, 권리금이 꺼져도 95%를 돌려받습니다.` },
      no('장사에 집중하라고 돌려보냅니다.')];
    return [
      { id: 'full', label: '승낙', amount: c.amount, text: `변동금리 ${r}. ` + gain },
      { id: 'alt', label: '고정금리로', amount: c.amount, text: `${r}로 고정합니다. 금리가 올라도 부담이 그대로입니다.` },
      no('주민은 혼자 해결해야 합니다.')];
  }

  function answer(s, id, choice, silent) {
    const i = s.cards.findIndex(c => c.id === id);
    if (i < 0) return { ok: false };
    choice = choice === true ? 'full' : choice === false ? 'no' : choice;
    const c = Object.assign({}, s.cards[i], { rate: s.loanRate }), o = offers(s, c).find(k => k.id === choice), who = c.shop ? shopOf(s, c.shop).name + ' 주인' : c.who;
    if (o.off) return { ok: false, why: '규제 중에는 절반까지만 빌려줄 수 있어요.' };
    if (o.amount && s.vault <= o.amount) return { ok: false, why: '금고 돈이 모자라요.' };
    s.cards.splice(i, 1); if (s.log) s.log.act.push([s.log.dep.length, 'card', id, choice, c]);
    if (c.kind === 'maturity') { mature(s, c, choice); return { ok: true }; }
    const log = s.cardLog[c.id] || { times: 0 };
    s.cardLog[c.id] = { times: log.times + 1, at: abs(s), yes: choice !== 'no' };
    if (choice === 'no') {
      if (!silent) news(s, `${who}의 부탁을 거절했어요. (${c.use})`);
      if (c.kind === 'rescue') borrowShadow(s, shopOf(s, c.shop));
      return { ok: true };
    }
    const alt = choice === 'alt';
    const fix = alt && c.alt === 'fixed' ? c.rate : null;
    const loan = mkLoan(o.amount, abs(s) + 12, c.kind, fix, alt && c.alt === 'secured' ? 2 : c.kind === 'spec' && !alt ? T.specAdd : 0, (alt && (c.alt === 'secured' || c.alt === 'ltv')) ? T.secured : c.kind === 'spec' ? 0.5 : T.recover);
    if (tied(s) && fix === null) loan.from = s.loanRate + loan.add;
    s.vault -= o.amount; s.lent++; s.lentSum += o.amount;
    if (fix !== null) term(s, 'fixed');
    if (alt && c.alt === 'secured') { term(s, 'spread'); term(s, 'collateral'); }
    if (alt && c.alt === 'ltv') term(s, 'ltv');
    if (c.shop) {
      const x = shopOf(s, c.shop);
      x.loans.push(loan);
      if (c.kind === 'expand') {
        const used = alt && c.alt === 'half';
        x.pending.push({ at: abs(s) + (used ? 3 : 1), grow: used ? 1 : T.growNew });
        s.vital = Math.min(T.vitalMax, s.vital + T.renew * (used ? 0.6 : 1));
        if (c.id === 'tools-storage') { s.storage = true; news(s, '철물점 창고가 커져 다른 가게의 설비값이 500만 원 싸졌어요.', 'good'); }
      } else if (c.kind === 'rescue') x.cash += o.amount * T.rescueCash;
      else { loan.level = s.premium; const fee = o.amount * (alt ? T.specHalfFee : T.specFee); s.vault += fee; tally(s, 'fee', fee); if (!alt) term(s, 'spread'); }
    } else {
      const who = s.residents.find(r => r.name === c.who); if (!who.regular) { who.regular = true; s.depBase += T.payday; } term(s, 'payday');
      loan.who = c.who; s.resLoans.push(loan); s.vital = Math.min(T.vitalMax, s.vital + T.renew * 0.4);
      if (c.what === 'stall') { const r = s.residents.find(r => r.name === c.who); r.job = 'stall'; r.idle = 0; loan.kind = 'stall'; }
      else s.houseBoost = 4;
    }
    news(s, `${who}에게 ${money(o.amount)}을 빌려줬어요. (${c.use})`, 'good');
    return { ok: true };
  }
  function borrowShadow(s, x) {
    if (s.rank < 2 || x.shadow || !x.open) return;
    x.shadow = 1500; x.cash += 350;
    x.why.flag = '은행에서 못 빌려 연 18% 사채를 썼어요. 이자가 마을 밖으로 새어 나가요.';
    news(s, `${josa(x.name, '이', '가')} 사채를 썼어요. 거리의 씀씀이가 줄고, 이자를 더 준다는 사채업자에게 우리 예금도 빠져나가요.`, 'bad'); term(s, 'shadow');
  }

  function mature(s, c, choice) {
    term(s, 'rollover');
    const split = tied(s) && !c.spec; // 2직급부터는 연장할 때 고정과 변동을 다시 고른다
    const renew = l => { l.due += 12; if (split) { l.fix = choice === 'alt' ? c.rate : null; l.from = c.rate + l.add; if (choice === 'alt') term(s, 'fixed'); } else if (l.fix !== null) l.fix = c.rate; };
    const kept = split ? (choice === 'alt' ? '고정금리로 ' : '변동금리로 ') : '';
    if (c.who) {
      const l = s.resLoans.find(l => l.who === c.who && l.due === c.due);
      if (!l) return;
      if (choice === 'full' || (split && choice === 'alt')) { renew(l); news(s, `${c.who}의 대출을 ${kept}1년 연장했어요.`); return; }
      if (choice === 'alt') { const q = l.p * 0.3; l.p -= q; s.vault += q; renew(l); news(s, `${josa(c.who, '이', '가')} ${money(q)}을 갚고 1년 연장했어요.`); return; }
      s.resLoans.splice(s.resLoans.indexOf(l), 1); s.vault += l.p;
      const r = s.residents.find(r => r.name === c.who);
      if (l.kind === 'stall' && r.job === 'stall') { r.job = null; news(s, `${josa(c.who, '이', '가')} 수레를 팔아 빚을 갚고, 일자리를 잃었어요.`, 'bad'); }
      else news(s, `${josa(c.who, '이', '가')} 빚을 모두 갚았어요.`, 'good');
      return;
    }
    const x = shopOf(s, c.shop), l = x.loans.find(l => l.due === c.due);
    if (!x.open || !l) return;
    if (choice === 'full' || (split && choice === 'alt')) { renew(l); news(s, `${x.name}의 대출을 ${kept}1년 연장했어요.`); return; }
    if (choice === 'alt') { const q = l.p * 0.3; l.p -= q; s.vault += q; x.cash -= q * 0.1; renew(l); news(s, `${josa(x.name, '이', '가')} ${money(q)}을 갚고 1년 연장했어요.`); return; }
    if (l.kind === 'spec' && s.premium >= l.level) { // 권리금이 살아 있으면 자리를 팔아 갚는다
      x.loans.splice(x.loans.indexOf(l), 1); s.vault += l.p; news(s, `${josa(x.name, '이', '가')} 사둔 점포를 팔아 투기 대출을 모두 갚았어요.`, 'good'); return;
    }
    if (healthy(x, l.p)) {
      x.loans.splice(x.loans.indexOf(l), 1); s.vault += l.p; x.cash -= l.p * 0.05;
      news(s, `${josa(x.name, '이', '가')} 모아둔 돈에 다른 은행 대출을 보태 빚을 깔끔하게 갚았어요.`, 'good'); return;
    }
    if (x.staff < 1) { close(s, x, '빚을 한꺼번에 갚을 수 없어서'); return; }
    x.loans.splice(x.loans.indexOf(l), 1); s.vault += l.p;
    x.slots = Math.max(0, x.slots - 1); fire(s, x, '빚을 갚으려고 설비를 팔아서', true);
  }

  // ---- 정책 ----------------------------------------------------------------
  const weakShops = s => s.shops.filter(x => x.open && (x.shadow || (x.tight && x.loans.some(l => rateOf(s, l) > T.refiRate)) || ((x.profit < 0 || x.cash < 130) && x.loans.some(l => rateOf(s, l) > T.refiRate))));
  const busiest = s => s.shops.filter(x => x.open).reduce((a, x) => !a || x.ratio > a.ratio ? x : a, null); // 일손에 비해 손님이 가장 많은 가게
  // 2직급부터 설비 지원금은 줄이 아니라 버틸 힘을 산다: 금리가 1%p 오르면 가장 위험한 가게의 고정비를 낮춘다
  const gearShop = s => tied(s) ? s.shops.filter(x => x.open && !(x.saveTo > abs(s))).map(x => [x, x.profit - (burden(s, x, 1 + turned(s)) - burden(s, x))]).sort((a, b) => a[1] - b[1]).map(([x]) => x)[0] : busiest(s);
  function policyInfo(s, id) { // 직급에 따라 달라지는 설명까지 담은 정책 카드
    const P = POLICIES[id]; if (id !== 'gear' || !tied(s)) return P;
    const x = s.pledges && s.shops.some(x => x.open) && gearShop(s);
    return Object.assign({}, P, { good: `금리가 오르면 가장 위험할 가게${x ? `(지금은 ${x.name})` : ''}에 절약 설비를 들여, 1년 동안 고정비를 매달 ${T.gearSave}만 원 줄입니다.`, cost: `은행 돈 ${T.gearCost}만 원이 나갑니다. 빚 자체가 줄지는 않습니다.` });
  }
  function policyBlock(s, id) { // 지금 쓸 수 없으면 이유를 돌려준다
    if (s.dead || s.ended) return '올해가 끝났어요.';
    if (s.used.includes(id)) return '올해는 이미 썼어요.';
    if (id === 'refi' && !weakShops(s).length) return '지금은 도울 만큼 어려운 가게가 없어요.';
    if (id === 'refi' && weakShops(s).reduce((a, x) => a + x.shadow, 0) >= s.vault) return '금고 돈이 모자라요.';
    if (id === 'convert' && !varTotal(s)) return '변동금리 대출이 없어요.';
    if (id === 'gear' && tied(s) && !gearShop(s)) return '도울 가게가 없어요.';
    if (id === 'gear' && !tied(s) && !(busiest(s) && busiest(s).ratio > T.gearNeed)) return '지금은 줄을 선 가게가 없어요.';
    if (id === 'gear' && s.vault <= T.gearCost) return '금고 돈이 모자라요.';
    if ((id === 'voucher' || id === 'guarantee') && s.vault <= 50) return '금고 돈이 모자라요.';
    return null;
  }
  function activate(s, id) {
    const P = policyInfo(s, id), why = !s.slots.includes(id) ? '올해 고르지 않은 정책이에요.' : policyBlock(s, id);
    if (why) return { ok: false, why };
    if (s.log) s.log.act.push([s.log.dep.length, 'policy', id, null, { rate: s.loanRate }]);
    s.used.push(id); if (P.months) s.fx[id] = abs(s) + P.months;
    if (id === 'refi') for (const x of weakShops(s)) {
      for (const l of x.loans) if (rateOf(s, l) > T.refiRate) { l.fix = T.refiRate; l.add = 0; }
      x.cash += 120;
      if (x.shadow) { s.vault -= x.shadow; tally(s, 'policy', x.shadow); tally(s, 'swap', x.shadow); x.loans.push(mkLoan(x.shadow, abs(s) + 12, 'refi', T.refiRate)); x.shadow = 0; }
      news(s, `${x.name}의 빚을 연 4% 고정금리로 바꿔줬어요.`, 'good');
    }
    if (id === 'bond') { s.vault += 4000; s.bond += 4000; s.bondFrom = abs(s) + 6; tally(s, 'bondIn', 4000); }
    if (id === 'voucher' || id === 'guarantee') { s.vault -= 50; tally(s, 'policy', 50); }
    if (id === 'gear' && tied(s)) {
      const x = gearShop(s); x.saveTo = abs(s) + T.gearMonths; x.profit += T.gearSave; s.vault -= T.gearCost; tally(s, 'policy', T.gearCost); term(s, 'overhead');
      news(s, `${x.name}에 절약 설비를 들였어요. 매달 나가는 돈이 ${T.gearSave}만 원 줄어요.`, 'good');
    } else if (id === 'gear') {
      const x = busiest(s), cap = capOf(x);
      x.extra += T.gearPower; x.ratio *= cap / capOf(x); s.vault -= T.gearCost; tally(s, 'policy', T.gearCost); // 줄은 바로 줄고, 값은 다음 달부터 천천히 따라온다
      x.why.queue = '은행이 지원한 기계 덕분에 줄이 짧아졌어요.'; news(s, `${x.name}에 기계를 들였어요. 줄이 짧아져 값이 덜 오르지만, 사람을 덜 뽑을 수 있어요.`, 'good');
    }
    if (id === 'ltv') term(s, 'ltv');
    if (id === 'special') s.depBase += 800;
    if (id === 'convert') { const r = avgLoan(s); for (const l of allLoans(s)) if (l.fix === null) l.fix = r + 1; term(s, 'fixed'); }
    news(s, `정책 발동: ${P.name}. ${P.good}`, 'policy');
    return { ok: true };
  }

  // ---- 가게의 변화 ----------------------------------------------------------
  function hire(s, x) {
    const r = s.residents.find(r => !r.job); if (!r) return;
    r.job = x.id; r.idle = 0; x.staff++;
    const had = s.cards.length; s.cards = s.cards.filter(c => !(c.what === 'stall' && c.who === r.name)); // 답을 기다리는 사이 취직하면 수레는 필요 없다
    if (s.cards.length < had) news(s, `${josa(r.name, '이', '가')} 취직해서 수레 대출을 거둬들였어요.`);
    x.why.staff = `손님이 많고 자리가 늘어서 ${josa(r.name, '을', '를')} 뽑았어요.`;
    news(s, `${x.name}: ${x.why.staff}`, 'good');
    if (employed(s) >= 8) term(s, 'multiplier');
  }
  function shake(s, x, what) { if (s.shaken) s.shaken.push({ m: s.month, shop: x.name, what }); } // '흔들리지 않는 마을' 공약을 깨는 일
  function fire(s, x, why, byDebt) { // byDebt: 빚만 아니었으면 내보내지 않았을 직원인가
    const r = s.residents.find(r => r.job === x.id); if (!r) return;
    if (byDebt) shake(s, x, `${josa(r.name, '을', '를')} 내보냄`);
    r.job = null; r.idle = 0; x.staff--;
    x.why.staff = `${why} ${josa(r.name, '을', '를')} 내보냈어요.`;
    news(s, `${x.name}: ${x.why.staff}`, 'bad');
  }
  function close(s, x, why) {
    const d = debt(x), back = x.loans.reduce((a, l) => a + l.p * (fx(s, 'guarantee') && l.kind !== 'spec' ? T.secured : l.rec), 0);
    shake(s, x, '폐업');
    x.open = false; x.loans = []; x.staff = 0; x.pending = []; x.shadow = 0; s.vault += back; tally(s, 'loss', d - back);
    for (const r of s.residents) if (r.job === x.id) { r.job = null; r.idle = 0; }
    s.cards = s.cards.filter(c => c.shop !== x.id);
    x.why.staff = `${why} 문을 닫았어요.`;
    news(s, `${x.name}: ${x.why.staff}` + (d ? ` 빌려준 ${money(d)} 중 ${money(back)}만 돌려받았어요.` : ''), 'close');
    term(s, 'default');
  }
  function troubleReason(s, x) {
    const r = [];
    if (x.ratio < 0.93) r.push('손님이 줄었고');
    if (x.shadow) r.push('사채 이자가 무거웠고');
    if (x.loans.some(l => l.p * (rateOf(s, l) - 5) / 1200 > 5)) r.push('금리가 올라 이자가 늘었고'); else if (bite(s, x) > 8) r.push('금리가 올라 변동금리 이자와 외상값이 불어났고');
    if (active(s, 'drought') && food(x)) r.push('재료비가 올랐고');
    if (debt(x) > 5000) r.push('이미 빚이 많았고');
    if (s.premium > 1.15) r.push('권리금을 따라 월세가 올랐고');
    return (r.length ? r.slice(0, 2).join(' ') : '번 돈보다 나가는 돈이 많았고') + ' 남은 돈이 바닥나서';
  }
  const debtHurts = (s, x) => x.profit < 0 && x.profit + burden(s, x) >= 0; // 이자만 없었으면 흑자였을 가게
  const food = x => x.id === 'bakery' || x.id === 'diner';

  // 거리에 나온 손님 수. 가게의 일손이나 기계와는 상관없다
  function traffic(s, rate) {
    const r = rate; // rate는 거리 손님이 느끼는 금리(crowdRate)
    let mult = 1 - T.rateEffect * (r - 5) - T.rateShock * Math.max(0, r - 7) - 0.008 * (avgDep(s) - depRef(s)); // 다이얼을 돌리는 동안에는 바뀌지 않게 지나온 예금금리만 본다
    mult *= s.vital * (1 - T.shadowDrag * s.shops.filter(x => x.shadow).length) * (1 - T.closedDrag * s.shops.filter(x => !x.open).length);
    if (fx(s, 'ltv')) mult *= 0.97;
    if (s.nation) mult *= 1 + T.nationCrowd[s.nation] * Math.min(1, s.month / 4); // 나라 경기는 봄이 되면 우리 거리에도 닿는다
    return (T.outside + T.rankCrowd * (s.rank - 1) + T.spend * s.demandJobs) * mult + (active(s, 'festival') ? 1.8 : 0) + (fx(s, 'voucher') ? 1.2 : 0);
  }
  const usual = s => T.outside + T.rankCrowd * (s.rank - 1) + T.spend * s.residents.length * 0.6; // 주민 60%가 일할 때의 평소 거리
  function stall(s, l) { // 수레 장사는 거리 손님과 자기 이자만 본다
    const crowd = s.traffic / usual(s), rate = rateOf(s, l);
    return { crowd, rate, bad: crowd < T.stallNeed ? '거리에 손님이 줄어서' : rate > T.stallRate ? '이자를 감당하지 못해서' : null };
  }
  // 가게마다 손님이 일손의 몇 배나 오는지
  function demand(s, rate) {
    const total = traffic(s, rate);
    const crowdBakery = s.shops[0].open && s.shops[0].ratio > 1.05;
    const weight = x => x.share * (x.id === 'flower' ? (s.month >= 3 && s.month <= 5 ? 1.12 : 1) * (crowdBakery ? 1.08 : 1) : 1)
      * (x.id === 'tools' && s.houseBoost > 0 ? 1.15 : 1) / Math.pow(x.price, 0.6);
    const closedShare = s.shops.filter(x => !x.open).reduce((a, x) => a + x.share, 0);
    return s.shops.filter(x => x.open).map(x => [x, total * weight(x) * (1 + 0.5 * closedShare) / capOf(x)]);
  }

  function depFlow(s, rival, dry, lost) { // 한 달 동안 드나드는 예금
    const target = s.depBase * clamp(1 + 0.25 * (avgDep(s) - depRef(s) - rival), 0.3, 2) * (dry ? 0.7 : 1) * (fx(s, 'special') ? 1.3 : 1) * (1 - T.shadowLeak * s.shops.filter(x => x.shadow).length); // 사채업자도 돈을 모으러 다닌다
    return ((lost ? Math.min(target, s.deposits) * (1 - T.angryDrain) : target) - s.deposits) * 0.15;
  }
  // 은행 앞에서 보이는 단서: 밀가루 포대(0~6), 상담 대기와 ATM 줄(0~5). 지금까지 정한 금리와 이번 달의 사건만 보고, 다이얼을 돌리는 중에는 바뀌지 않는다
  function signs(s) {
    const now = id => s.events.concat(s.turn || []).some(e => e.id === id && e.start <= s.month && s.month < e.start + e.months);
    const bread = demand(s, s.rateHist[s.rateHist.length - 1]).find(([x]) => x.id === 'bakery'); // 지난달 금리가 만들 다음 달 손님
    return { flour: bread ? clamp(Math.round(4 - (bread[1] - 0.95) * 8 - (now('drought') ? 1.5 : 0)), 0, 6) : 0,
      loans: clamp(Math.ceil(askers(s).length / 2), 0, 5),
      atm: clamp(Math.round(-depFlow(s, now('rival') ? 2 : 0, now('squeeze'), s.angry > 0 && sour(s)) / s.deposits / 0.015), 0, 5) };
  }

  // ---- 한 주씩 진행 ----------------------------------------------------------
  function runEvent(s, e, E) {
    if (!e.on && !e.done && s.month === e.start) { e.on = true; e.until = s.month + e.months; news(s, E.start, 'event'); }
    else if (e.on && s.month >= e.until) { e.on = false; e.done = true; news(s, E.end, 'event'); }
  }
  function centralBank(s) {
    if (!tied(s)) return;
    if (!s.bankPlan) adopt(s);
    const i = [4, 7, 10].indexOf(s.month), next = [2, 5, 8].indexOf(s.month);
    if (next >= 0) { const d = s.bankPlan[next]; news(s, OMENS[d > 0 ? 'up' : d < 0 ? 'down' : 'flat'][DIFF[s.difficulty].notice](4 + next * 3, Math.abs(d)), 'event'); }
    if (i < 0) return;
    const old = s.baseRate, d = clamp(old + s.bankPlan[i], T.baseMin, T.baseMax) - old; term(s, 'base');
    if (!d) { news(s, `중앙은행 통보: 기준금리를 ${pct(old)}로 유지합니다.`, 'notice'); return; }
    const open = s.shops.filter(x => x.open), was = open.map(x => [x, burden(s, x), x.profit]), got = monthlyIn(s), paid = monthlyOut(s);
    for (const l of s.shops.flatMap(x => x.loans)) if (l.fix === null && l.from === undefined) l.from = rateOf(s, l);
    s.baseRate += d; s.loanRate += d; s.monthRate += d; s.rateWeeks = s.rateWeeks.map(v => v + d); // 변동금리는 통보 날 바로 따라간다
    const dep = clamp(s.depRate + d * T.depFollow, T.depMin, T.depMax) - s.depRate; s.depRate += dep; s.depWeeks = s.depWeeks.map(v => v + dep);
    const shops = was.map(([x, b, p]) => { const more = burden(s, x) - b; return { id: x.id, name: x.name, debt: debt(x), floating: floating(x), more, was: p }; });
    s.notice = { month: s.month, old, now: s.baseRate, d, shops, got: monthlyIn(s) - got, paid: monthlyOut(s) - paid,
      slump: d > 0 && open.filter(x => x.ratio < 0.95).length * 2 >= open.length }; // 마을은 한산한데 금리가 올랐는가
    news(s, `중앙은행 통보: 나라 ${d > 0 ? '물가가 올라' : '경기가 식어'} 기준금리를 ${pct(old)}에서 ${pct(s.baseRate)}로 ${d > 0 ? '올립니다' : '내립니다'}. 대출금리도 ${pct(s.loanRate)}가 됐어요.`, 'notice');
  }
  function adopt(s) { // 가산금리 규칙이 생기기 전의 저장을 새 규칙에 맞춘다
    if (!tied(s) || s.bankPlan !== undefined) return;
    if (!s.base) { s.bankPlan = null; return; } // 아직 첫해를 시작하지 않은 마을
    const n = nation(s); s.nation = n.mood; s.bankPlan = n.moves; s.shaken = []; s.notice = null; s.log = null;
    s.loanRate = clamp(s.loanRate, s.baseRate, s.baseRate + T.spreadMax); s.monthRate = s.loanRate; s.rateWeeks = s.rateWeeks.map(() => s.loanRate);
  }
  const WEEKS = [
    function interest(s) {
      if (!s.depUnlocked && s.month >= 2) unlockDeposit(s); // 2월을 마감하면 열려, 3월부터 정할 수 있다
      const note = DIFF[s.difficulty].notice;
      for (const e of s.events) { runEvent(s, e, EVENTS[e.id]); if (note !== 'rumor' && s.month === e.start - 2) news(s, EVENTS[e.id][note], 'event'); }
      if (s.turn) runEvent(s, s.turn, TURNS[s.turn.id]);
      centralBank(s);
      let got = 0;
      for (const x of s.shops) if (x.open) {
        const due = x.loans.reduce((a, l) => a + l.p * rateOf(s, l) / 1200, 0);
        const cost = active(s, 'drought') && food(x) ? 0.10 : 0;
        const cap = capOf(x), sales = Math.min(cap, x.ratio * cap);
        x.profit = sales * T.unit * (1 + 0.6 * (x.price - 1) - cost) - x.staff * T.wage + (x.saveTo > abs(s) ? T.gearSave : 0) - T.fixed * (1 + 0.3 * Math.max(0, s.premium - 1)) - due - bite(s, x) - x.shadow * 0.18 / 12;
        x.cash += x.cash > 600 && x.profit > 0 ? x.profit * 0.5 : x.profit; got += due; // 넉넉하면 절반은 주인이 생활비로 쓴다
        if (x.shadow && x.profit > 60) { x.cash -= 100; x.shadow = Math.max(0, x.shadow - 100); if (!x.shadow) news(s, `${josa(x.name, '이', '가')} 사채를 다 갚았어요.`, 'good'); }
        if (x.cash < 0) x.missed = true;
      }
      if (s.notice && s.notice.month === s.month) for (const q of s.notice.shops) { // 통보 뒤 첫 이자를 내보니 정말 적자가 됐는가
        const x = shopOf(s, q.id); q.risk = x.profit < 0; q.newRisk = q.risk && q.was >= 0 && q.more > 1;
      }
      for (const l of s.resLoans) got += l.p * rateOf(s, l) / 1200;
      if (tied(s)) for (const x of s.shops) for (const l of x.loans) if (l.fix === null) l.from = l.from === undefined ? rateOf(s, l) : l.from + (rateOf(s, l) - l.from) * T.varAdapt;
      const paid = s.deposits * (avgDep(s) + (fx(s, 'special') ? T.specialCost : 0)) / 1200 + s.bond * 6 / 1200;
      s.vault += got - paid - T.bankCost[s.rank]; tally(s, 'net', got - paid - T.bankCost[s.rank]);
      s.lastInterest = { got, paid };
      if (paid > got) term(s, 'reverse');
      if (s.bond && abs(s) >= s.bondFrom) { const q = Math.min(500, s.bond); s.bond -= q; s.vault -= q; tally(s, 'bond', q); }
      if (s.year === 1 && s.month === 2) term(s, 'loan');
      for (const x of s.shops) for (const l of x.loans.slice()) if (l.due === abs(s)) {
        if (x.cash - 300 >= l.p) { x.loans.splice(x.loans.indexOf(l), 1); x.cash -= l.p; s.vault += l.p; news(s, `${josa(x.name, '이', '가')} 모아둔 돈으로 빚 ${money(l.p)}을 다 갚았어요!`, 'good'); }
        else if (s.cards.some(c => c.kind === 'maturity' && c.shop === x.id)) l.due++; // 한 번에 한 건씩
        else maturityCard(s, l, x);
      }
      for (const l of s.resLoans) if (l.due === abs(s)) maturityCard(s, l);
      visit(s, 0);
    },
    function staff(s) {
      for (const x of s.shops) if (x.open) {
        while (x.pending.length && x.pending[0].at <= abs(s)) { const p = x.pending.shift(); x.slots++; x.share *= p.grow; }
        if (s.cards.some(c => c.kind === 'rescue' && c.shop === x.id)) continue; // 창구에서 답을 기다리는 동안은 버틴다
        if (tied(s)) { // 첫 달에 경고하고, 그 사이 이자를 덜어주면 버틴다
          x.tight = debtHurts(s, x) && x.staff > 0 ? (x.tight || 0) + 1 : 0;
          if (x.tight === 1) news(s, `${josa(x.name, '이', '가')} 이자 때문에 적자예요. 다음 달에도 이러면 직원을 줄인대요.`, 'warn');
          if (x.tight >= T.tightMonths) { fire(s, x, '이자를 내느라 적자가 이어져', true); x.slots = Math.min(x.slots, x.staff); x.tight = 0; continue; }
        }
        if (x.cash < 0) {
          if (x.staff > 0) { fire(s, x, troubleReason(s, x), debtHurts(s, x)); x.slots = Math.min(x.slots, x.staff); x.cash = 0; }
          else close(s, x, troubleReason(s, x));
        } else if (x.staff > 0 && x.profit < 0 && x.cash < -2 * x.profit) {
          fire(s, x, troubleReason(s, x), debtHurts(s, x)); x.slots = Math.min(x.slots, x.staff);
        } else if (x.staff < x.slots && x.ratio > 0.97 && x.cash > 40) hire(s, x);
        if (x.staff < x.slots && x.cash > 40 && !s.residents.some(p => !p.job)) { // 일할 사람이 없으면 기계로 대신한다
          x.slots--; x.extra += T.extra; x.why.staff = '일할 사람을 못 구해 기계를 들였어요.'; news(s, `${x.name}: ${x.why.staff}`, 'good');
        }
        // 금리가 너무 높으면 은행에 오지도 못하고 사채를 찾는다
        if (x.open && avgLoan(s) - shift(s) >= 8 && x.profit < 0 && x.cash < 170) borrowShadow(s, x);
      }
      for (const l of s.resLoans.slice()) { // 수레 장사: 한 달 전에 경고하고, 그래도 나아지지 않으면 접는다
        const r = s.residents.find(r => r.name === l.who);
        if (l.kind !== 'stall' || r.job !== 'stall') continue;
        const { bad } = stall(s, l);
        if (!bad) { if (l.warn) { l.warn = false; news(s, `${r.name}의 수레가 고비를 넘겼어요.`, 'good'); } continue; }
        if (!l.warn || l.warn === 'again') { l.warn = true; news(s, `${r.name}의 수레가 ${bad} 힘들어해요. 다음 달에도 이대로면 장사를 접어야 해요.`, 'warn'); continue; }
        r.job = null; r.idle = 0; s.resLoans.splice(s.resLoans.indexOf(l), 1); const back = l.p * (fx(s, 'guarantee') ? T.secured : l.rec); s.vault += back; tally(s, 'loss', l.p - back);
        s.cards = s.cards.filter(c => !(c.kind === 'maturity' && c.who === l.who));
        news(s, `${r.name}의 수레가 ${bad} 장사를 접었어요. 빌려준 ${money(l.p)} 중 ${money(back)}만 돌려받았어요.`, 'close'); term(s, 'default');
      }
      for (const r of s.residents) if (!r.job) r.idle++;
      if (DIFF[s.difficulty].notice === 'rumor') for (const e of s.events) if (s.month === e.start - 2) e.rumor = true;
    },
    function customers(s) {
      const rate = s.rateHist[s.rateHist.length - 2]; // 두 달 전 금리의 영향
      s.vital = Math.max(T.vitalMin, s.vital - T.aging);
      s.traffic = traffic(s, rate);
      const r = rate, list = demand(s, rate), old = s.vital < 0.93;
      for (const [x, ratio] of list) {
        const before = x.ratio; x.ratio = ratio;
        const up = ratio > before + 0.02, down = ratio < before - 0.02;
        if (up) x.why.queue = active(s, 'festival') ? '축제 손님이 몰려 줄이 길어졌어요.' : fx(s, 'voucher') ? '지역상품권을 쓰려는 손님이 늘었어요.' : r < 5 ? '금리가 낮아 주민들이 돈을 더 써요.' : x.id === 'flower' && s.shops[0].ratio > 1.05 ? '빵집에 줄 선 손님들이 들렀다 가요.' : '일하는 주민이 늘어 손님이 많아졌어요.';
        if (down) x.why.queue = s.shops.some(k => k.shadow) ? '사채 이자로 돈이 새어 나가 주민들이 지갑을 닫았어요.' : r > 5.4 ? '두 달 전 오른 금리 탓에 주민들이 돈을 아껴요.' : s.shops.some(k => !k.open) ? '문 닫은 가게가 있어 거리가 썰렁해졌어요.' : s.nation === 'cold' ? '나라 전체가 불황이라 마을 밖 손님이 줄었어요.' : old ? '새 투자가 없어 거리가 낡아 손님이 줄었어요.' : '일손이 늘었거나 손님이 줄어 줄이 짧아졌어요.';
      }
      s.demandJobs = employed(s); if (s.houseBoost) s.houseBoost--;
      visit(s, 1);
      for (const e of s.events) if (e.rumor) { e.rumor = false; news(s, EVENTS[e.id].rumor, 'event'); }
    },
    function prices(s) {
      for (const x of s.shops) x.priceWas = x.price; // 가격표 색은 지난달과 견준다
      for (const x of s.shops) if (x.open) {
        const bad = food(x) && active(s, 'drought');
        const r = x.lastRatio === undefined ? 1 : x.lastRatio; // 지난달 줄이 이번 달 값을 바꾼다
        let d = r > 1.06 ? clamp((r - 1.06) * T.priceUp, 0, 0.03) : r < 0.95 ? -clamp((0.95 - r) * T.priceDown, 0, 0.03) : 0;
        if (bad) d += 0.018;
        else if (food(x) && x.costUp > 0) { const back = Math.min(x.costUp, 0.018); x.costUp -= back; d -= back; }
        if (bad) x.costUp = (x.costUp || 0) + 0.018;
        const old = Math.round(x.price0 * x.price / 50); x.price *= 1 + d; x.lastRatio = x.ratio;
        const now = Math.round(x.price0 * x.price / 50);
        if (now !== old) {
          x.why.price = now > old ? (bad ? '흉작으로 밀가루 값이 올라 값을 올렸어요.' : '줄이 길어 만드는 양이 모자라서 값을 올렸어요.')
            : (r < 0.95 ? '손님이 줄어 값을 내렸어요.' : '재료비가 내려 값을 내렸어요.');
          if (x.id === 'bakery') news(s, `빵값이 ${breadPrice(s).toLocaleString('ko-KR')}원이 됐어요. ${x.why.price}`);
          if (bad) term(s, 'cost'); else if (x.price > 1.05) term(s, 'inflation');
        }
      }
      const rival = active(s, 'rival') ? 2 : 0, dry = active(s, 'squeeze');
      const was = s.angry || 0, need = `민심 ${mood(s)}/${s.residents.length}명, ${gripes(s).map(([t, n]) => `${t} ${n}명`).join(', ')}`; s.angry = sour(s) ? was + 1 : 0; // 첫 달은 경고만, 다음 달부터 빠진다
      const lost = s.angry > 1; // 믿음을 잃으면 예금금리를 올려도 돈이 남지 않는다
      const flow = depFlow(s, rival, dry, lost);
      s.deposits += flow; s.vault += flow; s.flow = flow; tally(s, 'dep', flow); if (lost) tally(s, 'angry', -flow);
      if (s.angry === 1) news(s, `주민 절반 이상이 불만이에요(${need}). 다음 달에도 이러면 예금을 찾아가기 시작해요.`, 'warn');
      else if (s.angry === 2) news(s, `주민들이 은행을 못 믿겠다며 예금을 찾아가기 시작했어요(${need}). 예금금리를 올려도 소용없어요.`, 'warn');
      else if (was > 1 && !s.angry) news(s, '민심이 돌아와 예금 인출이 멈췄어요.', 'good');
      if (Math.abs(flow) > 400) news(s, flow < 0 ? `예금 ${money(-flow)}이 빠져나갔어요. ${lost ? '민심이 나빠서예요.' : dry ? '돈줄이 말라 모두 현금을 찾아요.' : rival ? '옆 마을 은행이 이자를 더 주기 때문이에요.' : s.shops.some(x => x.shadow) ? '이자를 더 준다는 사채업자에게 옮겨 갔어요.' : '예금금리가 낮아서예요.'}` : `예금 ${money(flow)}이 들어왔어요.`, flow < 0 ? 'bad' : 'good');
      if (s.rank >= 3) bubble(s);
      if (!s.depUnlocked && s.vault < 5000) unlockDeposit(s);
      if (s.vault < 3000) { news(s, '금고가 거의 비었어요!', 'crisis'); term(s, 'liquidity'); }
      if (Math.abs(s.rateHist[s.rateHist.length - 1] - crowdRate(s)) > 0.2) term(s, 'lag');
      s.rateHist.push(crowdRate(s)); if (s.rateHist.length > 4) s.rateHist.shift();
    },
  ];
  function bubble(s) {
    const r = avgLoan(s) - shift(s), spec = allLoans(s).filter(l => l.kind === 'spec').length;
    let g = r <= 4 ? 0.035 : r <= 5 ? 0.015 : r >= 6.5 ? -0.05 : -0.005;
    if (g > 0) g += 0.012 * spec;
    if (active(s, 'correction')) g = -0.07; else if (active(s, 'hike')) g = Math.min(g, -T.hikeCool); else if (fx(s, 'ltv')) g = Math.min(g, -0.01);
    s.premium = clamp(s.premium * (1 + g), 0.8, 2); s.peak = Math.max(s.peak * 0.995, s.premium);
    if (s.premium > 1.15) term(s, 'bubble');
    for (const x of s.shops) for (const l of x.loans.slice()) if (l.kind === 'spec' && s.premium < l.level * 0.87) {
      x.loans.splice(x.loans.indexOf(l), 1); s.vault += l.p * l.rec; tally(s, 'loss', l.p * (1 - l.rec));
      s.cards = s.cards.filter(c => !(c.kind === 'maturity' && c.shop === x.id && c.due === l.due));
      news(s, `권리금이 꺼져 ${x.name}의 투기 대출이 부실해졌어요. ${money(l.p)} 중 ${money(l.p * l.rec)}만 돌려받았어요.`, 'close');
      term(s, 'default'); fire(s, x, '권리금 투자로 큰 손해를 봐서', true); x.slots = Math.min(x.slots, x.staff);
    }
  }
  function unlockDeposit(s) {
    s.depUnlocked = true;
    news(s, '이제 예금금리도 정할 수 있어요. 올리면 예금이 들어와 빌려줄 돈이 늘지만, 이자도 더 내야 해요.', 'unlock');
    term(s, 'margin');
  }
  function maturityCard(s, l, x) {
    addCard(s, { id: `due-${x ? x.id : l.who}-${l.due}`, kind: 'maturity', alt: 'part', shop: x && x.id, who: x ? undefined : l.who,
      due: l.due, amount: l.p, spec: l.kind === 'spec', add: l.add, fixed: l.fix !== null, clues: l.kind === 'spec' ? ['premium', 'cash'] : ['customers', 'cash'], say: '갚기로 한 날이 됐네요. 1년만 더 쓰게 해주시겠어요?', use: '만기 연장' });
  }

  function step(s) { // 한 주
    if (s.ended || s.dead) return s;
    const log = s.log; if (log) { log.rate.push(s.loanRate); log.dep.push(s.depRate); if (log.base) log.base.push(s.baseRate); }
    if (s.week === 0) s.rateWeeks = s.rateWeeks.map(() => s.loanRate); // 금리는 달마다 한 번 정하므로, 다이얼에 보이는 값을 그달 이자와 대출에 그대로 쓴다
    s.log = null; week(s); s.log = log; // 저절로 일어난 일은 적지 않는다
    if (log && log.seen) for (const c of s.cards) if (!log.seen.includes(c.id)) log.seen.push(c.id);
    return s;
  }
  function week(s) {
    s.rateWeeks.push(s.loanRate); s.rateWeeks.shift(); s.depWeeks.push(s.depRate); s.depWeeks.shift();
    if (s.week === 0) for (const c of s.cards.slice()) expire(s, c); // 그달 안에 답하지 않은 손님은 떠난다
    WEEKS[s.week](s);
    if (s.vault <= 0) { s.over = -s.vault; s.vault = 0; s.dead = true; news(s, '금고 돈이 바닥나 은행이 문을 닫았어요.', 'crisis'); record(s); return s; }
    if (++s.week === 4) {
      record(s); s.week = 0;
      if (s.month === 12) { for (const c of s.cards.slice()) if (c.kind === 'maturity') answer(s, c.id, asIs(s, c)); s.cards = []; s.ended = true; } else { s.month++; s.monthRate = s.loanRate; for (const c of s.cards) c.clueText = clues(s, c); } // 결정하는 순간의 단서가 사실이 되게 다시 본다
    }
    return s;
  }
  function closeMonth(s) { // 이번 달 마감: 다음 달 초까지 넘긴다
    do step(s); while (s.week && !s.ended && !s.dead);
    return s;
  }
  const asIs = (s, c) => tied(s) && !c.spec && c.fixed ? 'alt' : 'full'; // 답이 없으면 지금 방식 그대로 연장
  function expire(s, c) {
    if (c.kind === 'maturity') { answer(s, c.id, asIs(s, c)); return; } // 답이 없으면 자동 연장
    news(s, `${josa(c.shop ? shopOf(s, c.shop).name + ' 주인' : c.who, '이', '가')} 기다리다 돌아갔어요. (${c.use})`);
    answer(s, c.id, 'no', true);
  }
  function metrics(s) {
    return { month: s.month, baseRate: s.baseRate, shaken: (s.shaken || []).length, jobs: employed(s), goal: jobsGoal(s), price: bakery(s).price, bread: breadPrice(s), breadOpen: bakery(s).open,
      vault: s.vault, equity: equity(s), deposits: s.deposits, loans: loansTotal(s), loanRate: s.loanRate, depRate: s.depRate, premium: s.premium,
      shadows: s.shops.filter(x => x.shadow).length, shops: s.shops.map(x => ({ name: x.name, open: x.open, staff: x.staff })) };
  }
  function record(s) { s.history.push(metrics(s)); }

  // ---- 판정 ---------------------------------------------------------------
  const EPS = 1e-6;
  function meets(s, pledge, h) {
    if (pledge === 'jobs') return h.jobs >= jobsGoal(s) - EPS;
    if (pledge === 'steady') return !h.shaken; // 한 번이라도 흔들리면 그해에는 되돌릴 수 없다
    if (pledge === 'price') return h.breadOpen !== false && Math.abs(h.price / s.base.price - 1) <= T.priceBand + EPS;
    return h.equity >= s.base.equity * (1 + bankGoal(s) * (h.month === undefined ? 1 : (h.month - 1) / 12)) - EPS; // 한 해 중간에는 지금까지의 몫만큼 늘었는지 본다
  }
  function judge(s) {
    const last = s.history.slice(-3), avg = k => last.reduce((a, h) => a + h[k], 0) / last.length;
    const m = { jobs: avg('jobs'), price: avg('price'), equity: avg('equity'), shaken: (s.shaken || []).length, breadOpen: bakery(s).open };
    const result = s.pledges.map(p => ({ id: p, ok: !s.dead && meets(s, p, m) }));
    const kept = result.filter(r => r.ok).length, d = DIFF[s.difficulty];
    const worked = s.lent >= T.minLoans, stars = s.dead || !worked ? 0 : kept === d.pledges ? d.stars : (s.difficulty === 'hard' && kept === 2 ? 1 : 0);
    let broke = null;
    const from = test => { let k = null; for (const h of s.history) { if (test(h)) { if (k === null) k = h.month; } else k = null; } return k; };
    if (s.dead) broke = from(h => h.vault < 5000) || s.month;
    else for (const r of result) if (!r.ok) { const k = from(h => !meets(s, r.id, h)) || 10; if (broke === null || k < broke) broke = k; }
    const promoted = s.stars + stars >= T.starsToPromote;
    return { mean: m, result, kept, stars, worked, broke, total: Math.min(T.starsToPromote, s.stars + stars), promoted, cleared: promoted && s.rank === 3 };
  }
  function pressures(s) { // 물밑에서 쌓이는 압력
    const w = [];
    if (bakery(s).price / s.base.price > 1.05) w.push('빵값이 5% 넘게 올랐습니다.');
    if (loansTotal(s) && varTotal(s) / loansTotal(s) >= 0.6) w.push('빌려준 돈의 60% 이상이 변동금리입니다.');
    if (s.shops.some(x => x.shadow)) w.push('사채를 쓰는 가게가 있습니다.');
    if (s.premium > 1.15) w.push('점포 권리금이 15% 넘게 올랐습니다.');
    return w;
  }
  // 3직급에서 부푼 거품을 터지기 전에 식혔는가. 조용한 해는 두 해 연속으로 오지 않는다
  const tamed = s => s.rank >= 3 && !s.quiet && !(s.turn && s.turn.id === 'correction') && Math.max(1, ...s.history.map(h => h.premium || 1)) > T.quietPeak && s.premium < T.quietEnd;
  function finishYear(s) { // 별을 더하고 다음 해로
    const j = judge(s), w = pressures(s), calm = tamed(s);
    if (s.turn) { s.heat = 0; s.heatWhy = ['전환기가 지나가 압력이 풀렸습니다.']; }
    else { s.heat += 1 + w.length; s.heatWhy = w.length ? w : ['겉으로는 조용했지만, 좋은 시절이 길어지면 모두 조금씩 무리하게 됩니다.']; }
    s.quiet = calm && s.heat >= T.turnAt; // 올 위기가 있을 때만 한 해 미룬다
    s.stars = j.total; s.lastPledges = s.pledges.slice(); s.year++; s.rankYear++; s.month = 1; s.week = 0; s.turn = null;
    if (j.promoted && s.rank < 3) {
      s.rank++; s.rankYear = 1; s.stars = 0;
      s.residents.push(...NAMES.slice(s.residents.length, s.residents.length + 2).map(name => ({ name, job: null, idle: 0 })));
      s.depBase += 5000; s.deposits += 5000; s.vault += 5000;
      news(s, `${RANKS[s.rank].name}으로 승진했어요! ${RANKS[s.rank].unlock}`, 'unlock');
    }
    return j;
  }
  const clone = s => JSON.parse(JSON.stringify(s));

  const api = { gearShop, policyInfo, nextDue, gripe, gripes, rateRisk, adopt, NATION, tied, pledgeList, spreadOf, nation, omen, bite, burden, shaky, floating, crowdRate, T, RANKS, DIFF, PLEDGES, EVENTS, TURNS, POLICIES, TERMS, CARDS, newTown, outlook, policyList, startYear, tooEasy, checkPledgeChoice, step, closeMonth, happy, mood, sour, signs, answer, offers,
    policyBlock, busiest, tamed, activate, judge, finishYear, pressures, metrics, clone, money, pct, josa, equity, bankGoal, loansTotal, varTotal, monthlyIn, monthlyOut, avgLoan, employed, jobsGoal,
    breadPrice, capOf, debt, shopOf, active, heard, fx, abs, meets, healthy, stall, loanRange, setLoan, strained };
  if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(this);
