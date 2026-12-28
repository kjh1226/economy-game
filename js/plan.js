// 연말 예상과 상반기 점검. 게임 규칙(sim.js)을 복사본에서 미리 돌려볼 뿐, 진짜 마을은 건드리지 않는다.
(function (root) {
  const S = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
  const SEEDS = [101, 2027, 40503, 77]; // 진짜 마을과 다른 우연: 앞으로 올 손님을 엿보지 않는다
  const PAD = 0.015; // 예상 못 한 일의 몫

  const known = S.heard;
  // 아직 모르는 사건 자리에는 진짜 대신 있을 법한 사건을 넣는다
  function guess(s, k) {
    const plan = S.DIFF[s.difficulty].events, seen = s.events.filter(e => known(s, e)).map(e => e.id), rest = Object.keys(S.EVENTS).filter(id => !seen.includes(id));
    let n = k;
    return s.events.map((e, i) => { if (known(s, e)) return e;
      const id = rest.splice(n++ % rest.length, 1)[0]; return { id, on: false, done: false, start: Math.max(s.month + 1, plan[i] + k % 3 - 1), months: S.EVENTS[id].months }; });
  }
  // 지금 금리를 그대로 두면 연말(10~12월 평균) 빵값이 어디쯤일까
  function forecast(s) {
    if (!S.shopOf(s, 'bakery').open) return null;
    const out = [], crew = S.shopOf(s, 'bakery').staff; let short = 0; // 빵집이 직원을 내보내 빵이 모자라게 되는 복사본 수
    SEEDS.forEach((seed, k) => { for (const choice of ['no', 'full', 'mix']) { // 대출을 모두 거절할 때부터 모두 해줄 때까지
      const c = S.clone(Object.assign({}, s, { news: [], log: null }));
      c.seed = seed; c.events = guess(c, k); if (c.bankPlan) { const o = S.omen(s); c.bankPlan = c.bankPlan.map((d, i) => o && o.heard && 4 + i * 3 === o.at ? d : 0); } // 아직 모르는 통보는 엿보지 않는다
      while (!c.ended && !c.dead) {
        c.vault = Math.max(c.vault, 9000); S.closeMonth(c);
        for (const q of c.cards.slice()) S.answer(c, q.id, q.kind === 'maturity' ? 'full' : choice === 'mix' ? (c.month % 2 ? 'full' : 'no') : choice);
      }
      out.push(S.judge(c).mean.price / s.base.price - 1);
      const b = S.shopOf(c, 'bakery'); if (b.open && b.staff < crew && b.ratio > 1) short++;
    } });
    const pad = PAD * Math.sqrt((12 - s.month) / 6), lo = Math.min(...out) - pad, hi = Math.max(...out) + pad, band = S.T.priceBand;
    const won = v => Math.round(3000 * s.base.price * (1 + v) / 50) * 50;
    return { lo, hi, short: short * 2 >= out.length, wonLo: won(lo), wonHi: won(hi), safe: [won(-band), won(band)], risk: hi < -band ? 'low' : lo > band ? 'high' : hi > band && lo < -band ? 'both' : hi > band ? 'maybeHigh' : lo < -band ? 'maybeLow' : null };
  }
  // "중"에서 보여주는 방향: 연말 빵값이 지금보다 오를지 내릴지만 말한다
  function trend(s, f) {
    const now = S.shopOf(s, 'bakery').price / s.base.price - 1, d = (f.lo + f.hi) / 2 - now, dir = d > 0.02 ? 'up' : d < -0.02 ? 'down' : 'flat';
    return { dir, sure: dir === 'up' ? f.lo >= now : dir === 'down' ? f.hi <= now : f.hi - f.lo < 0.08 };
  }
  // "상"의 상반기 점검: 가게 주인들에게 물어본 체감경기. 실제 상태에서 뽑는다
  function survey(s) {
    const open = s.shops.filter(x => x.open), n = f => open.filter(f).length, bad = n(x => x.profit < 0 || x.ratio < 0.93), good = n(x => x.profit >= 0 && x.ratio > 1.04);
    return { total: open.length, good, bad, soso: open.length - good - bad, raise: n(x => x.ratio > 1.06), cut: n(x => x.ratio < 0.95) };
  }
  // 같은 결정을 하되 대출금리만 달랐다면. rate를 비우면 실제 금리 그대로 다시 돌린다
  function twin(snap, log, rate) { // 2직급부터 rate는 대출금리가 아니라 가산금리다
    const t = S.clone(Object.assign({}, snap, { news: [], log: null })); t.skipped = 0;
    for (let i = 0; i <= log.dep.length; i++) {
      for (const [at, kind, id, choice, card] of log.act) if (at === i) { t.loanRate = rate !== undefined ? rate + (S.tied(t) ? t.baseRate : 0) : card && card.rate !== undefined ? card.rate : t.loanRate; if (kind === 'policy') S.activate(t, id); else replay(t, id, choice, card); }
      if (i === log.dep.length || t.dead) break;
      t.loanRate = rate === undefined ? log.rate[i] : rate + (S.tied(t) ? t.baseRate : 0); t.depRate = log.dep[i]; S.step(t);
      if (log.seen) t.cards = t.cards.filter(c => c.kind === 'maturity' || log.seen.includes(c.id)); // 진짜 마을에 온 적 없는 손님은 결정할 수 없으니 돌려보낸다
    }
    return t;
  }
  // 금리가 다르면 찾아오는 손님도 달라진다. 진짜 마을에서 내린 결정은 그 손님을 데려와서라도 똑같이 해본다
  function replay(t, id, choice, card) {
    if (!t.cards.some(c => c.id === id) && card && card.kind !== 'maturity') {
      if (choice === 'no' && card.kind !== 'rescue') return;
      const c = Object.assign({}, card, { rate: S.avgLoan(t) }), x = c.shop && S.shopOf(t, c.shop);
      if (c.what === 'stall' && !t.residents.some(r => r.name === c.who && !r.job)) { const r = t.residents.find(r => !r.job); if (r) c.who = r.name; else c.who = null; }
      if (x ? !x.open : !c.who) { if (choice !== 'no') t.skipped++; return; }
      t.cards = t.cards.filter(k => !(k.shop && k.shop === c.shop && k.kind !== 'maturity')); t.cards.push(c);
    }
    const had = t.cards.some(c => c.id === id);
    if (had && !S.answer(t, id, choice).ok) { t.skipped++; S.answer(t, id, 'no'); }
  }
  function review(s, snap) { // 6월 초에 보는 상반기 점검
    const log = s.log, out = { moves: [], rows: null, words: null, say: null };
    if (!log || !snap || !snap.log || !log.rate.length) return out;
    const tied = S.tied(s); if (tied && !log.base) return out; // 기준금리 기록이 없는 저장
    const own = tied ? log.rate.map((r, i) => r - log.base[i]) : log.rate, from = tied ? S.spreadOf(snap) : snap.loanRate, name = tied ? '가산금리' : '금리'; let old = from; // 내가 정한 몫만 견준다
    out.name = tied ? '가산금리' : '대출금리';
    own.forEach((r, i) => { // 한 달 안에 여러 번 돌렸으면 마지막 값만
      if (r === old) return; const m = Math.floor(i / 4) + 1, last = out.moves[out.moves.length - 1];
      if (last && last.m === m) last.to = r; else out.moves.push({ m, from: old, to: r }); old = r;
    });
    out.moves = out.moves.filter(v => v.from !== v.to);
    const moved = out.moves.length > 0, other = moved ? from : from + 1 <= (tied ? S.T.spreadMax : S.T.loanMax) ? from + 1 : from - 1, t = twin(snap, log, other);
    const crowd = v => Math.round(S.stall(v, { fix: null, add: 0 }).crowd * 100);
    out.from = from; out.other = other; out.moved = moved; out.skipped = t.skipped;
    if (t.dead) { out.say = `${name}가 ${other.toFixed(1)}%${tied ? 'p' : ''}였다면 은행이 이미 문을 닫았을 것입니다.`; return out; }
    const a = S.breadPrice(s), b = S.breadPrice(t);
    out.rows = [['빵값', `${a.toLocaleString('ko-KR')}원`, `${b.toLocaleString('ko-KR')}원`], ['거리 손님', `평소의 ${crowd(s)}%`, `평소의 ${crowd(t)}%`],
      ['일하는 주민', `${S.employed(s)}명`, `${S.employed(t)}명`], ['은행 재산', S.money(S.equity(s)), S.money(S.equity(t))]];
    const cmp = (d, min, up, down) => d >= min ? up : d <= -min ? down : '비슷합니다'; // 숫자를 뺀 비교: "중"에서 쓴다
    out.words = [['빵값', cmp(a - b, 50, '더 비쌉니다', '더 쌉니다')], ['거리 손님', cmp(crowd(s) - crowd(t), 2, '더 많습니다', '더 적습니다')], ['일하는 주민', cmp(S.employed(s) - S.employed(t), 1, '더 많습니다', '더 적습니다')], ['은행 재산', cmp(S.equity(s) - S.equity(t), 30, '더 많습니다', '더 적습니다')]];
    t.loanRate = other + (tied ? t.baseRate : 0); const fa = forecast(s), fb = forecast(t), wons = f => f ? `${f.wonLo.toLocaleString('ko-KR')}~${f.wonHi.toLocaleString('ko-KR')}원` : '빵집 폐업';
    out.rows.splice(1, 0, ['연말 예상 빵값', wons(fa), wons(fb)]);
    const won = v => Math.abs(v).toLocaleString('ko-KR') + '원', dc = crowd(s) - crowd(t), end = fa && fb ? Math.round((fa.lo + fa.hi - fb.lo - fb.hi) / 2 * 3000 * s.base.price / 50) * 50 : null;
    if (moved) {
      out.say = name + '를 바꾼 뒤로 ' + (Math.abs(dc) < 2 ? '거리 손님은 아직 비슷하고, ' : `거리 손님은 ${Math.abs(dc)}%p ${dc < 0 ? '적고' : '많고'}, `) + (a === b ? `빵값${Math.abs(dc) < 2 ? '도' : '은'} 아직 그대로입니다.` : `빵값은 ${won(a - b)} ${a < b ? '쌉니다' : '비쌉니다'}.`)
        + (end === null ? '' : end ? ` 연말에는 약 ${won(end)} 더 ${end < 0 ? '쌀' : '비쌀'} 것으로 보입니다.` : ' 연말 빵값도 거의 같을 것으로 보입니다.');
    } else out.say = `연초에 ${name}를 ${other.toFixed(1)}%${tied ? 'p' : ''}로 바꿨다면 ` + (a === b ? '지금 빵값은 같고' : `지금 빵값은 ${won(a - b)} ${b < a ? '싸고' : '비싸고'}`)
        + (end ? `, 연말에는 약 ${won(end)} ${end > 0 ? '쌀' : '비쌀'} 것으로 보입니다.` : ', 연말에도 거의 같을 것으로 보입니다.');
    return out;
  }
  const api = { forecast, trend, survey, twin, review };
  if (typeof module !== 'undefined') module.exports = api; else root.Plan = api;
})(this);
