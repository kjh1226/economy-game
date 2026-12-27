// 마을 경제 계산. 화면과 무관하며, 같은 씨앗과 같은 선택이면 항상 같은 결과가 나온다.
// 돈의 단위는 모두 "만 원"이다.
(function (root) {
  const CARDS = typeof module !== 'undefined' ? require('./cards.js') : root.CARDS;

  // ---- 조정용 숫자 -------------------------------------------------------
  const T = {
    vault: 10000, deposits: 25000, loanRate: 5, depRate: 2,
    loanMin: 2, loanMax: 10, depMin: 0, depMax: 6,
    wage: 200,          // 직원 한 명의 월급
    fixed: 230,         // 가게 월세와 주인 생활비
    unit: 250,          // 한 사람이 한 달에 벌 수 있는 돈
    bakeryShare: 0.31,  // 빵집은 처음부터 줄이 길다
    outside: 6.0,       // 마을 밖에서 오는 기본 손님
    spend: 0.9,         // 일하는 주민 한 명이 만드는 손님
    bankCost: 45,       // 은행 운영비(월). 새로 빌려주지 않으면 재산이 서서히 준다
    rateEffect: 0.03,   // 금리 1%p가 손님 수에 미치는 영향
    rateShock: 0.06,   // 금리가 7%를 넘으면 1%p마다 손님이 더 크게 준다
    priceDown: 0.3,     // 한산할 때 값이 내리는 빠르기
    priceUp: 0.11,      // 줄이 길 때 값이 오르는 빠르기
    recover: 0.7,       // 폐업 때 돌려받는 비율
    rescueCash: 0.15,   // 급한 대출 중 가게에 실제로 남는 돈의 비율
    jobsGoal: 8, priceBand: 0.10, starsToPromote: 3,
  };
  const DIFF = {
    easy: { name: '하', pledges: 1, stars: 1, events: [6], rewinds: Infinity, notice: 'detail' },
    normal: { name: '중', pledges: 2, stars: 2, events: [4, 8], rewinds: 3, notice: 'short' },
    hard: { name: '상', pledges: 3, stars: 3, events: [3, 6, 9], rewinds: 1, notice: 'rumor' },
  };
  const PLEDGES = {
    jobs: { name: '일자리 많은 마을', rule: '주민 10명 중 8명 이상이 일한다' },
    price: { name: '물가가 안정된 마을', rule: '빵값이 연초보다 10% 넘게 오르거나 내리지 않는다' },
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
      detail: '옆 마을 은행이 다음 달부터 예금금리 4%를 준대요. 우리 예금이 빠져나갈 수 있어요.',
      short: '주민들이 옆 마을 은행 전단지를 보고 있어요.', rumor: '이자를 더 주는 곳이 있다는 소문이 돌아요.',
      start: '옆 마을 은행이 예금금리 4%를 내걸었어요. 주민들이 예금을 옮기려 해요.', end: '옆 마을 은행의 특별 예금이 끝났어요.' },
  };
  const TERMS = {
    loan: ['대출금리', '돈을 빌린 대가로 내는 이자의 비율이에요. 오르면 빚 있는 가게의 부담이 커져요.'],
    margin: ['예대마진', '대출이자로 받는 돈과 예금이자로 주는 돈의 차이예요. 은행은 이 차이로 살아가요.'],
    inflation: ['인플레이션', '물건값이 전반적으로 계속 오르는 현상이에요. 사려는 사람이 만들 수 있는 양보다 많으면 생겨요.'],
    cost: ['비용 인상 인플레이션', '손님이 늘지 않아도 재료비가 오르면 물건값이 올라요.'],
    default: ['부도', '빚을 갚지 못하게 된 상태예요. 은행도 빌려준 돈의 일부를 잃어요.'],
    liquidity: ['유동성', '바로 쓸 수 있는 현금이 얼마나 있는지예요. 재산이 많아도 현금이 없으면 은행은 멈춰요.'],
    lag: ['정책 시차', '금리를 바꿔도 효과는 몇 달 뒤에 나타나요. 그래서 미리 움직여야 해요.'],
  };
  const NAMES = ['민수', '지은', '서준', '하늘', '유나', '도윤', '은지', '태오', '보라', '준호'];

  // ---- 도우미 -------------------------------------------------------------
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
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
  // 받침에 맞는 조사를 붙인다: josa('태오', '을', '를') → '태오를'
  const josa = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? a : b);
  const abs = s => (s.year - 1) * 12 + s.month;
  const debt = shop => shop.loans.reduce((a, l) => a + l.p, 0);
  const loansTotal = s => s.shops.reduce((a, x) => a + debt(x), 0) + s.resLoans.reduce((a, l) => a + l.p, 0);
  const equity = s => s.vault + loansTotal(s) - s.deposits;
  const employed = s => s.residents.filter(r => r.job).length;
  const bakery = s => s.shops[0];
  const breadPrice = s => Math.round(3000 * bakery(s).price / 50) * 50;
  const active = (s, id) => s.events.some(e => e.id === id && e.on);
  const shopOf = (s, id) => s.shops.find(x => x.id === id);

  function news(s, text, kind) { s.news.push({ y: s.year, m: s.month, text, kind: kind || 'info' }); }
  function term(s, key) {
    if (s.terms.includes(key)) return;
    s.terms.push(key);
    news(s, `방금 겪은 일: ${TERMS[key][0]}. ${TERMS[key][1]}`, 'term');
  }

  // ---- 시작 ---------------------------------------------------------------
  function newTown(seed) {
    const shop = (id, name, price0, staff, share, cash, p) => ({
      id, name, price0, staff, slots: staff, share, cash, loans: [{ p, due: null }], price: 1,
      open: true, ratio: 1, profit: 0, missed: false, pending: [], refused: null,
      why: { price: '아직 값이 바뀌지 않았어요.', staff: '아직 직원이 바뀌지 않았어요.', queue: '평소만큼 손님이 와요.' },
    });
    const s = {
      seed, year: 1, month: 1, week: 0, vault: T.vault, deposits: T.deposits,
      loanRate: T.loanRate, depRate: T.depRate, rateHist: [5, 5, 5], depUnlocked: false, stars: 0,
      shops: [
        shop('bakery', '빵집', 3000, 2, T.bakeryShare, 400, 5000),
        shop('diner', '식당', 9000, 1, 0.20, 250, 5000),
        shop('tools', '철물점', 12000, 1, 0.18, 220, 5000),
        shop('clothes', '옷가게', 30000, 1, 0.18, 220, 3000),
        shop('flower', '꽃집', 10000, 1, 0.15, 200, 2000),
      ],
      residents: NAMES.map(name => ({ name, job: null, idle: 0 })), resLoans: [],
      demandJobs: 6, houseBoost: 0, cards: [], cardLog: {}, visitors: 0,
      events: [], news: [], terms: [], history: [], lastPledges: [], dead: false, ended: false,
    };
    let i = 0;
    for (const x of s.shops) for (let k = 0; k < x.staff; k++) s.residents[i++].job = x.id;
    return s;
  }

  function startYear(s, difficulty, pledges, seed) {
    if (seed !== undefined) s.seed = seed;
    const d = DIFF[difficulty], ids = Object.keys(EVENTS);
    s.difficulty = difficulty; s.pledges = pledges.slice();
    s.month = 1; s.week = 0; s.ended = false; s.dead = false; s.history = []; s.cards = []; s.cardLog = {}; s.visitors = 0;
    s.base = { price: bakery(s).price, equity: equity(s) };
    for (let i = ids.length - 1; i > 0; i--) { // 같은 해에 같은 이벤트는 한 번만
      const j = Math.floor(rand(s.seed, 900 + s.year, i) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    s.events = d.events.map((m, i) => ({
      id: ids[i], on: false, done: false,
      start: clamp(m + Math.floor(rand(s.seed, 800 + s.year, i) * 3) - 1, 3, 10),
      // 3년 차부터는 영향이 오래가 서로 겹칠 수 있다
      months: EVENTS[ids[i]].months + (s.year >= 3 ? 1 : 0),
    }));
    news(s, `${s.year}년 차가 시작됐어요. 공약: ${pledges.map(p => PLEDGES[p].name).join(', ')}`);
    return s;
  }

  function checkPledgeChoice(s, difficulty, pledges) {
    const n = DIFF[difficulty].pledges;
    if (new Set(pledges).size !== n) return `공약을 ${n}개 골라주세요.`;
    if (n < 3 && s.lastPledges.length && pledges.every(p => s.lastPledges.includes(p)))
      return '작년에 고르지 않은 공약을 1개 이상 넣어주세요.';
    return null;
  }

  // ---- 손님 카드 -----------------------------------------------------------
  function clues(s, card) {
    if (card.who) {
      const r = s.residents.find(x => x.name === card.who);
      return [r.job ? '지금 일하고 있음' : `${Math.max(1, r.idle)}개월째 일이 없음`, `쓸 곳: ${card.use}`];
    }
    const x = shopOf(s, card.shop);
    const make = {
      customers: () => x.ratio > 1.04 ? '손님이 많아 줄을 섬' : x.ratio >= 0.93 ? '손님이 꾸준함' : '손님이 줄어 한산함',
      debt: () => debt(x) ? `이미 빚 ${money(debt(x))}` : '기존 빚 없음',
      use: () => `쓸 곳: ${card.use}`,
      promise: () => x.missed ? '이자를 밀린 적이 있음' : '이자를 밀린 적이 없음',
    };
    return card.clues.map(k => make[k]());
  }

  function addCard(s, c) {
    const card = Object.assign({}, c, { since: abs(s) });
    if (c.kind === 'maturity') card.clueText = clues(s, Object.assign({ clues: ['customers', 'debt'], use: '만기 연장' }, card));
    else card.clueText = clues(s, card);
    s.cards.push(card); s.visitors++;
  }

  function visit(s, slot) {
    const want = slot === 0 ? 1 : clamp(0.55 - (s.loanRate - 5) * 0.13, 0.05, 0.95);
    if (slot === 0 && s.loanRate > 7 && rand(s.seed, abs(s), 50) > 0.6) return;
    if (rand(s.seed, abs(s), 40 + slot) > want) return;
    const ok = CARDS.filter(c => {
      const log = s.cardLog[c.id];
      if (s.cards.some(k => k.id === c.id || (c.shop && k.shop === c.shop))) return false;
      if (log && (log.yes || log.times >= 2 || abs(s) - log.at < 2)) return false;
      if (s.loanRate > c.maxRate) return false;
      if (c.kind === 'resident') return s.residents.some(r => c.what === 'stall' ? !r.job : r.job) ;
      const x = shopOf(s, c.shop);
      if (!x.open || x.pending.length) return false;
      if (c.kind === 'rescue') return x.profit < 0 && x.cash < 170;
      return x.staff >= x.slots && x.cash > 60 && !(x.profit < 0 && x.cash < 170);
    });
    if (!ok.length) return;
    const urgent = ok.filter(c => c.kind === 'rescue');
    const pool = urgent.length ? urgent : ok;
    const c = Object.assign({}, pool[Math.floor(rand(s.seed, abs(s), 60 + slot) * pool.length)]);
    if (c.kind === 'resident') {
      const who = s.residents.filter(r => c.what === 'stall' ? !r.job : r.job);
      c.who = who[Math.floor(rand(s.seed, abs(s), 70) * who.length)].name;
    }
    if (s.cardLog[c.id]) c.say = '지난번엔 돌아갔지만, 사정이 더 급해졌어요. ' + c.say;
    addCard(s, c);
  }

  function promise(s, card) { // 승낙했을 때 무엇이 달라지는지
    if (card.kind === 'maturity') return '승낙: 1년 더 빌려준다 / 거절: 돈을 돌려받지만, 가게는 직원을 줄이거나 문을 닫는다';
    if (card.kind === 'expand') return '승낙하면: 다음 달 자리가 하나 늘고, 손님이 있으면 직원을 뽑는다';
    if (card.kind === 'rescue') return '승낙하면: 당장의 고비를 넘긴다';
    return card.what === 'stall' ? '승낙하면: 일자리가 하나 생긴다' : '승낙하면: 몇 달 동안 철물점 손님이 늘어난다';
  }

  function answer(s, id, yes) {
    const i = s.cards.findIndex(c => c.id === id);
    if (i < 0) return { ok: false };
    const c = s.cards[i], who = c.shop ? shopOf(s, c.shop).name + ' 주인' : c.who;
    if (yes && c.kind !== 'maturity' && s.vault <= c.amount) return { ok: false, why: '금고 돈이 모자라요.' };
    s.cards.splice(i, 1);
    if (c.kind === 'maturity') { mature(s, c, yes); return { ok: true }; }
    const log = s.cardLog[c.id] || { times: 0 };
    s.cardLog[c.id] = { times: log.times + 1, at: abs(s), yes };
    if (!yes) {
      if (c.shop) shopOf(s, c.shop).refused = abs(s);
      news(s, `${who}의 부탁을 거절했어요. (${c.use})`);
      return { ok: true };
    }
    s.vault -= c.amount;
    const loan = { p: c.amount, due: abs(s) + 12, kind: c.kind };
    if (c.shop) {
      const x = shopOf(s, c.shop);
      x.loans.push(loan);
      if (c.kind === 'expand') x.pending.push(abs(s) + 1);
      else x.cash += c.amount * T.rescueCash;
    } else {
      loan.who = c.who; s.resLoans.push(loan);
      if (c.what === 'stall') { const r = s.residents.find(r => r.name === c.who); r.job = 'stall'; r.idle = 0; loan.kind = 'stall'; }
      else s.houseBoost = 4;
    }
    news(s, `${who}에게 ${money(c.amount)}을 빌려줬어요. (${c.use})`, 'good');
    return { ok: true };
  }

  function mature(s, c, yes) {
    if (c.who) {
      const l = s.resLoans.find(l => l.who === c.who && l.due === c.due);
      if (!l) return;
      if (yes) { l.due += 12; news(s, `${c.who}의 대출을 1년 연장했어요.`); return; }
      s.resLoans.splice(s.resLoans.indexOf(l), 1); s.vault += l.p;
      const r = s.residents.find(r => r.name === c.who);
      if (l.kind === 'stall' && r.job === 'stall') { r.job = null; news(s, `${josa(c.who, '이', '가')} 수레를 팔아 빚을 갚고, 일자리를 잃었어요.`, 'bad'); }
      else news(s, `${josa(c.who, '이', '가')} 빚을 모두 갚았어요.`);
      return;
    }
    const x = shopOf(s, c.shop), l = x.loans.find(l => l.due === c.due);
    if (!x.open || !l) return;
    if (yes) { l.due += 12; news(s, `${x.name}의 대출을 1년 연장했어요.`); return; }
    if (x.staff < 1) { close(s, x, '빚을 한꺼번에 갚을 수 없어서'); return; }
    x.loans.splice(x.loans.indexOf(l), 1); s.vault += l.p;
    x.slots = Math.max(0, x.slots - 1); fire(s, x, '빚을 갚으려고 설비를 팔아서');
  }

  // ---- 가게의 변화 ----------------------------------------------------------
  function hire(s, x) {
    const r = s.residents.find(r => !r.job); if (!r) return;
    r.job = x.id; r.idle = 0; x.staff++;
    x.why.staff = `손님이 많고 자리가 늘어서 ${josa(r.name, '을', '를')} 뽑았어요.`;
    news(s, `${x.name}: ${x.why.staff}`, 'good');
  }
  function fire(s, x, why) {
    const r = s.residents.find(r => r.job === x.id); if (!r) return;
    r.job = null; r.idle = 0; x.staff--;
    x.why.staff = `${why} ${josa(r.name, '을', '를')} 내보냈어요.`;
    news(s, `${x.name}: ${x.why.staff}`, 'bad');
  }
  function close(s, x, why) {
    const d = debt(x), back = d * T.recover;
    x.open = false; x.loans = []; x.staff = 0; x.pending = []; s.vault += back;
    for (const r of s.residents) if (r.job === x.id) { r.job = null; r.idle = 0; }
    s.cards = s.cards.filter(c => c.shop !== x.id);
    x.why.staff = `${why} 문을 닫았어요.`;
    news(s, `${x.name}: ${x.why.staff} 빌려준 ${money(d)} 중 ${money(back)}만 돌려받았어요.`, 'bad');
    term(s, 'default');
  }
  function troubleReason(s, x) {
    const r = [];
    if (x.ratio < 0.93) r.push('손님이 줄었고');
    if (debt(x) * (s.loanRate - 5) / 1200 > 8) r.push('금리가 올라 이자가 늘었고');
    if (active(s, 'drought') && (x.id === 'bakery' || x.id === 'diner')) r.push('재료비가 올랐고');
    if (debt(x) > 5000) r.push('이미 빚이 많았고');
    return (r.length ? r.slice(0, 2).join(' ') : '번 돈보다 나가는 돈이 많았고') + ' 남은 돈이 바닥나서';
  }

  // ---- 한 주씩 진행 ----------------------------------------------------------
  const WEEKS = [
    function interest(s) {
      if (!s.depUnlocked && s.month >= 3) unlockDeposit(s);
      for (const e of s.events) {
        const E = EVENTS[e.id], d = DIFF[s.difficulty];
        if (!e.on && !e.done && s.month === e.start) { e.on = true; e.until = s.month + e.months; news(s, E.start, 'event'); }
        else if (e.on && s.month >= e.until) { e.on = false; e.done = true; news(s, E.end, 'event'); }
        if (d.notice !== 'rumor' && s.month === e.start - 1) news(s, E[d.notice], 'event');
      }
      let got = 0;
      for (const x of s.shops) if (x.open) {
        const due = debt(x) * s.loanRate / 1200;
        const cost = active(s, 'drought') && (x.id === 'bakery' || x.id === 'diner') ? 0.10 : 0;
        const cap = 1 + x.staff, sales = Math.min(cap, x.ratio * cap);
        x.profit = sales * T.unit * (1 + 0.6 * (x.price - 1) - cost) - x.staff * T.wage - T.fixed - due;
        x.cash += x.profit; got += due;
        if (x.cash < 0) x.missed = true;
      }
      for (const l of s.resLoans) got += l.p * s.loanRate / 1200;
      s.vault += got - s.deposits * s.depRate / 1200 - T.bankCost;
      s.lastInterest = { got, paid: s.deposits * s.depRate / 1200 };
      if (s.month === 2) term(s, 'loan');
      for (const x of s.shops) for (const l of x.loans) if (l.due === abs(s)) maturityCard(s, l, x);
      for (const l of s.resLoans) if (l.due === abs(s)) maturityCard(s, l);
      visit(s, 0);
    },
    function staff(s) {
      for (const x of s.shops) if (x.open) {
        while (x.pending.length && x.pending[0] <= abs(s)) { x.pending.shift(); x.slots++; x.share *= 1.08; }
        if (x.cash < 0) {
          if (x.staff > 0) { fire(s, x, troubleReason(s, x)); x.slots = Math.min(x.slots, x.staff); x.cash = Math.max(x.cash, 0); }
          else close(s, x, troubleReason(s, x));
        } else if (x.staff > 0 && x.profit < 0 && x.cash < -2 * x.profit) {
          fire(s, x, troubleReason(s, x)); x.slots = Math.min(x.slots, x.staff);
        } else if (x.staff < x.slots && x.ratio > 0.97 && x.cash > 40) hire(s, x);
      }
      for (const l of s.resLoans.slice()) { // 수레 장사는 마을에 손님이 있어야 버틴다
        const r = s.residents.find(r => r.name === l.who);
        if (l.kind === 'stall' && r.job === 'stall' && (s.crowd < 0.86 || s.loanRate > 8.5)) {
          r.job = null; r.idle = 0; s.resLoans.splice(s.resLoans.indexOf(l), 1); s.vault += l.p * T.recover;
          news(s, `${r.name}의 수레가 ${s.crowd < 0.86 ? '손님이 줄어서' : '이자를 감당하지 못해서'} 장사를 접었어요.`, 'bad'); term(s, 'default');
        }
      }
      for (const r of s.residents) if (!r.job) r.idle++;
      if (DIFF[s.difficulty].notice === 'rumor') for (const e of s.events) if (s.month === e.start - 1) e.rumor = true;
    },
    function customers(s) {
      const rate = s.rateHist[s.rateHist.length - 2]; // 두 달 전 금리의 영향
      const mult = 1 - T.rateEffect * (rate - 5) - T.rateShock * Math.max(0, rate - 7) - 0.008 * (s.depRate - 2);
      const total = (T.outside + T.spend * s.demandJobs) * mult + (active(s, 'festival') ? 1.8 : 0);
      const open = s.shops.filter(x => x.open);
      const weight = x => x.share * (x.id === 'flower' && s.month >= 3 && s.month <= 5 ? 1.15 : 1)
        * (x.id === 'tools' && s.houseBoost > 0 ? 1.15 : 1) / Math.pow(x.price, 0.6);
      const closedShare = s.shops.filter(x => !x.open).reduce((a, x) => a + x.share, 0);
      let cap = 0;
      for (const x of open) {
        // 문 닫은 가게 손님의 절반은 다른 가게로 간다
        const demand = total * weight(x) * (1 + 0.5 * closedShare);
        const before = x.ratio; x.ratio = demand / (1 + x.staff); cap += 1 + x.staff;
        const f = active(s, 'festival'), up = x.ratio > before + 0.02, down = x.ratio < before - 0.02;
        if (up) x.why.queue = f ? '축제 손님이 몰려 줄이 길어졌어요.' : rate < 5 ? '금리가 낮아 주민들이 돈을 더 써요.' : s.demandJobs >= 7 ? '일하는 주민이 늘어 손님이 많아졌어요.' : '손님이 조금 늘었어요.';
        if (down) x.why.queue = rate > 5 ? '두 달 전 오른 금리 탓에 주민들이 돈을 아껴요.' : s.demandJobs < 6 ? '일자리를 잃은 주민이 많아 손님이 줄었어요.' : '일손이 늘었거나 손님이 줄어 줄이 짧아졌어요.';
      }
      s.crowd = open.length ? open.reduce((a, x) => a + x.ratio * (1 + x.staff), 0) / cap : 0;
      s.demandJobs = employed(s); if (s.houseBoost) s.houseBoost--;
      visit(s, 1);
      for (const e of s.events) if (e.rumor) { e.rumor = false; news(s, EVENTS[e.id].rumor, 'event'); }
    },
    function prices(s) {
      for (const x of s.shops) if (x.open) {
        const food = x.id === 'bakery' || x.id === 'diner', bad = food && active(s, 'drought');
        const r = x.lastRatio === undefined ? 1 : x.lastRatio; // 지난달 줄이 이번 달 값을 바꾼다
        let d = r > 1.06 ? clamp((r - 1.06) * T.priceUp, 0, 0.03) : r < 0.95 ? -clamp((0.95 - r) * T.priceDown, 0, 0.03) : 0;
        if (bad) d += 0.018;
        else if (food && x.costUp > 0) { const back = Math.min(x.costUp, 0.018); x.costUp -= back; d -= back; }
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
      const rival = active(s, 'rival') ? 2 : 0;
      const target = T.deposits * (s.growth || 1) * clamp(1 + 0.25 * (s.depRate - 2 - rival), 0.3, 2);
      const flow = (target - s.deposits) * 0.15;
      s.deposits += flow; s.vault += flow; s.flow = flow;
      if (Math.abs(flow) > 400) news(s, flow < 0 ? `예금 ${money(-flow)}이 빠져나갔어요. ${rival ? '옆 마을 은행이 이자를 더 주기 때문이에요.' : '예금금리가 낮아서예요.'}` : `예금 ${money(flow)}이 들어왔어요. 예금금리가 높아서예요.`, flow < 0 ? 'bad' : 'good');
      if (!s.depUnlocked && s.vault < 5000) unlockDeposit(s);
      if (s.vault < 3000) { news(s, '금고가 거의 비었어요!', 'bad'); term(s, 'liquidity'); }
      if (s.rateHist[s.rateHist.length - 1] !== s.loanRate) term(s, 'lag');
      s.rateHist.push(s.loanRate); if (s.rateHist.length > 4) s.rateHist.shift();
    },
  ];
  function unlockDeposit(s) {
    s.depUnlocked = true;
    news(s, '레벨 2! 예금금리를 정할 수 있게 됐어요. 올리면 예금이 들어와 빌려줄 돈이 늘지만, 이자도 더 내야 해요.', 'unlock');
    term(s, 'margin');
  }
  function maturityCard(s, l, x) {
    addCard(s, { id: `due-${x ? x.id : l.who}-${l.due}`, kind: 'maturity', shop: x && x.id, who: x ? undefined : l.who,
      due: l.due, amount: l.p, say: '빌린 지 1년이 됐네요. 1년만 더 쓰게 해주시겠어요?', use: '만기 연장' });
  }

  function step(s) { // 한 주
    if (s.ended || s.dead) return s;
    WEEKS[s.week](s);
    if (s.vault <= 0) { s.vault = 0; s.dead = true; news(s, '금고 돈이 바닥나 은행이 문을 닫았어요.', 'bad'); record(s); return s; }
    if (++s.week === 4) {
      for (const c of s.cards.slice()) {
        const who = c.shop ? shopOf(s, c.shop).name + ' 주인' : c.who;
        if (c.kind === 'maturity') { answer(s, c.id, true); continue; } // 답이 없으면 자동 연장
        answer(s, c.id, false); s.news.pop(); news(s, `${josa(who, '이', '가')} 기다리다 돌아갔어요. (${c.use})`);
      }
      record(s); s.week = 0;
      if (s.month === 12) s.ended = true; else s.month++;
    }
    return s;
  }
  function metrics(s) {
    return { month: s.month, jobs: employed(s), price: bakery(s).price, bread: breadPrice(s), breadOpen: bakery(s).open,
      vault: s.vault, equity: equity(s), deposits: s.deposits, loans: loansTotal(s), loanRate: s.loanRate, depRate: s.depRate,
      shops: s.shops.map(x => ({ name: x.name, open: x.open, staff: x.staff })) };
  }
  function record(s) { s.history.push(metrics(s)); }

  // ---- 판정 ---------------------------------------------------------------
  const EPS = 1e-6;
  function meets(s, pledge, h) {
    if (pledge === 'jobs') return h.jobs >= T.jobsGoal - EPS;
    if (pledge === 'price') return h.breadOpen !== false && Math.abs(h.price / s.base.price - 1) <= T.priceBand + EPS;
    return h.equity >= s.base.equity - EPS;
  }
  function judge(s) {
    const last = s.history.slice(-3), avg = k => last.reduce((a, h) => a + h[k], 0) / last.length;
    const mean = { jobs: avg('jobs'), price: avg('price'), equity: avg('equity'), breadOpen: bakery(s).open };
    const result = s.pledges.map(p => ({ id: p, ok: !s.dead && meets(s, p, mean) }));
    const kept = result.filter(r => r.ok).length, d = DIFF[s.difficulty];
    const stars = s.dead ? 0 : kept === d.pledges ? d.stars : (s.difficulty === 'hard' && kept === 2 ? 1 : 0);
    let broke = null;
    const from = test => { let m = null; for (const h of s.history) { if (test(h)) { if (m === null) m = h.month; } else m = null; } return m; };
    if (s.dead) broke = from(h => h.vault < 5000);
    else for (const r of result) if (!r.ok) { const m = from(h => !meets(s, r.id, h)); if (m && (broke === null || m < broke)) broke = m; }
    return { mean, result, kept, stars, broke, total: Math.min(T.starsToPromote, s.stars + stars), promoted: s.stars + stars >= T.starsToPromote };
  }
  function finishYear(s) { // 별을 더하고 다음 해로
    const j = judge(s);
    s.stars = j.total; s.lastPledges = s.pledges.slice(); s.year++; s.month = 1; s.week = 0;
    return j;
  }
  const clone = s => JSON.parse(JSON.stringify(s));

  const api = { T, DIFF, PLEDGES, EVENTS, TERMS, CARDS, newTown, startYear, checkPledgeChoice, step, answer, promise, judge, finishYear,
    metrics, clone, money, josa, equity, loansTotal, employed, breadPrice, debt, shopOf, active, meets };
  if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(this);
