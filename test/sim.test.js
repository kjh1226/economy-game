// node --test
const test = require('node:test'), assert = require('node:assert');
const S = require('../js/sim.js');
const ALL = ['jobs', 'price', 'bank'];
function run(seed, diff, decide, years = 1) {
  const s = S.newTown(seed);
  for (let y = 0; y < years; y++) {
    S.startYear(s, diff, ALL, S.policyList(s).slice(-3));
    while (!s.ended && !s.dead) { S.step(s); decide && decide(s); check(s); }
    if (s.dead) break;
    if (y < years - 1) S.finishYear(s);
  }
  return s;
}
function check(s) {
  for (const x of s.shops) {
    assert.ok(x.loans.every(l => l.p > 0 && Number.isFinite(l.p)) && x.shadow >= 0);
    assert.equal(s.residents.filter(r => r.job === x.id).length, x.staff, '직원 수와 주민의 일터가 일치');
    assert.ok(Number.isFinite(x.price) && Number.isFinite(x.cash));
  }
  assert.ok(Number.isFinite(s.vault) && s.deposits >= 0);
}
const yes = s => s.cards.slice().forEach(c => S.answer(s, c.id, true));
const mixed = s => s.cards.slice().forEach((c, i) => S.answer(s, c.id, (s.month + i) % 3 !== 0));

test('시작할 때 은행 재산은 5,000만 원', () => { const s = S.newTown(1); assert.equal(S.equity(s), 5000); assert.equal(S.employed(s), 6); });
test('대출은 재산을 바꾸지 않고 금고만 줄인다', () => {
  const s = S.newTown(1); S.startYear(s, 'easy', ['jobs']);
  while (!s.cards.length) S.step(s);
  const c = s.cards[0], v = s.vault, e = S.equity(s);
  S.answer(s, c.id, true);
  assert.ok(Math.abs(S.equity(s) - e) < 1e-6); assert.equal(s.lent, 1); assert.ok(Math.abs(v - s.vault - c.amount) < 1e-6);
});
test('3년을 해도 상태가 깨지지 않는다', () => { for (let i = 0; i < 200; i++) for (const d of ['easy', 'normal', 'hard']) { run(i, d, mixed, 3); run(i, d, null, 3); } });
test('되감으면 같은 이벤트와 손님이 온다', () => {
  const a = run(5, 'hard', null), b = run(5, 'hard', null); assert.deepEqual(a, b);
  const s = S.newTown(5); S.startYear(s, 'hard', ALL); for (let i = 0; i < 12; i++) S.step(s);
  const c = S.clone(s); while (!s.ended && !s.dead) S.step(s); while (!c.ended && !c.dead) S.step(c);
  assert.deepEqual(s, c);
});
test('이벤트는 3~10월에, 같은 해에 겹치지 않는 종류로', () => { for (let i = 0; i < 300; i++) { const s = S.newTown(i); S.startYear(s, 'hard', ALL);
  assert.equal(new Set(s.events.map(e => e.id)).size, 3); s.events.forEach(e => assert.ok(e.start >= 3 && e.start <= 10)); } });
test('옆 마을 은행 이벤트가 오면 예금금리가 이미 열려 있다', () => { for (let i = 0; i < 300; i++) run(i, 'hard', s => { if (S.active(s, 'rival')) assert.ok(s.depUnlocked); }); });
test('별: 상은 2개 지키면 1개, 중은 1개만 지키면 0개', () => {
  const mk = (d, p, h) => { const s = S.newTown(1); S.startYear(s, d, p); s.lent = 3; s.history = Array(3).fill({ jobs: 9, price: 1, equity: 6000, breadOpen: true, ...h }); return S.judge(s); };
  assert.equal(mk('hard', ALL, {}).stars, 3); assert.equal(mk('hard', ALL, { jobs: 5 }).stars, 1); assert.equal(mk('hard', ALL, { jobs: 5, price: 1.2 }).stars, 0);
  assert.equal(mk('normal', ['jobs', 'price'], {}).stars, 2); assert.equal(mk('normal', ['jobs', 'price'], { jobs: 5 }).stars, 0); assert.equal(mk('easy', ['jobs'], {}).stars, 1);
});
test('파산하면 별이 없다', () => { let seen = 0; for (let i = 0; i < 50; i++) { const s = run(i, 'hard', yes); if (s.dead) { seen++; assert.equal(S.judge(s).stars, 0); } } assert.ok(seen); });
test('작년 공약만 다시 고를 수 없다', () => { const s = S.newTown(1); s.lastPledges = ['jobs', 'price'];
  assert.ok(S.checkPledgeChoice(s, 'easy', ['jobs'])); assert.equal(S.checkPledgeChoice(s, 'easy', ['bank']), null); assert.equal(S.checkPledgeChoice(s, 'normal', ['jobs', 'bank']), null); });
test('금리를 올리면 몇 달 뒤 빵집 줄이 짧아진다', () => {
  const go = r => { const s = S.newTown(3); S.startYear(s, 'easy', ['jobs']); s.loanRate = r; const q = []; for (let i = 0; i < 20; i++) { S.step(s); if (i % 4 === 2) q.push(s.shops[0].ratio); } return q; };
  const a = go(5), b = go(8); assert.equal(a[0], b[0]); assert.ok(b[3] < a[3]);
});
test('돈 표기', () => { assert.equal(S.money(12000), '1억 2,000만 원'); assert.equal(S.money(20000), '2억 원'); assert.equal(S.money(0), '0만 원'); assert.equal(S.money(-300), '-300만 원'); });
test('조사', () => { assert.equal(S.josa('태오', '을', '를'), '태오를'); assert.equal(S.josa('민수', '이', '가'), '민수가'); assert.equal(S.josa('하늘', '을', '를'), '하늘을'); });

// ---- v0.2 ----
const until = (s, f, max = 400) => { while (max-- && !f(s) && !s.ended && !s.dead) S.step(s); return f(s); };
const fresh = (rank = 1, slots = []) => { const s = S.newTown(5); s.rank = rank; S.startYear(s, 'normal', ['jobs', 'bank'], slots); return s; };
test('새 대출이 3건보다 적으면 별이 없다', () => { const s = fresh(); s.lent = 2; s.history = Array(3).fill({ jobs: 9, price: 1, equity: 6000 }); assert.equal(S.judge(s).stars, 0); s.lent = 3; assert.equal(S.judge(s).stars, 2); });
test('고정금리 대출은 금리를 올려도 이자가 그대로', () => { const s = fresh(), b = s.shops[0], v = S.monthlyIn(s); s.loanRate = 9; assert.equal(b.loans[0].fix, 5); assert.ok(Math.abs(S.monthlyIn(s) - v - 10000 * 4 / 1200) < 1e-9); });
test('다이얼에 보이는 금리가 그달 이자와 창구 금리에 그대로 쓰인다', () => { for (const rank of [1, 2]) { const s = fresh(rank); while (!s.cards.some(c => c.kind === 'resident') && s.month < 12) S.closeMonth(s); S.setLoan(s, s.loanRate + 0.5); const c = s.cards.find(c => c.kind === 'resident'); assert.ok(S.offers(s, c)[0].text.includes(S.pct(s.loanRate))); S.answer(s, c.id, 'alt'); assert.equal(s.resLoans.at(-1).fix, s.loanRate); S.step(s); assert.equal(S.avgLoan(s), s.loanRate); } });
test('첫 달 단서가 실제 손님 수와 맞는다', () => { const s = S.newTown(5); const r = Object.fromEntries(s.shops.map(x => [x.id, x.ratio])); assert.ok(r.bakery > 1.04); assert.ok(r.flower < 0.93); });
test('찾아온 손님은 그달 마감까지 책상에 남고, 답이 없으면 다음 마감에 떠난다', () => { let n = 0; for (let i = 0; i < 100; i++) { const s = S.newTown(i); S.startYear(s, 'normal', ['jobs', 'bank']);
  while (!s.ended && !s.dead) { S.closeMonth(s); if (s.ended || s.dead) break; assert.equal(s.week, 0); for (const c of s.cards) { n++; assert.equal(c.since, S.abs(s) - 1); if (c.what === 'stall') assert.ok(!s.residents.find(r => r.name === c.who).job); } } } assert.ok(n > 300); });
test('다음 달부터라는 예고는 마감 뒤에 읽어도 맞는 말이다', () => { for (const d of ['easy', 'normal', 'hard']) for (let i = 0; i < 40; i++) { const s = S.newTown(i); S.startYear(s, d, ALL); const e = s.events[0], says = n => [S.EVENTS[e.id].detail, S.EVENTS[e.id].short, S.EVENTS[e.id].rumor].includes(n.text);
  while (s.month < e.start - 1) S.closeMonth(s); assert.ok(s.news.some(says)); assert.ok(!e.on); S.closeMonth(s); assert.ok(!e.on); S.closeMonth(s); assert.ok(e.on); } });
test('빵값이 오르면 한꺼번에가 아니라 한 명씩 불만이 생긴다', () => { const s = fresh(), m = g => { s.shops[0].price = s.base.price * (1 + g); return S.mood(s); }; const a = m(0), b = m(0.12), c = m(0.2); assert.ok(a > b && b > c && c > 0); assert.equal(m(0.32), 0); });
test('민심이 두 달 넘게 절반 아래면 예금금리를 올려도 예금이 빠지고, 돌아오면 멈춘다', () => { const s = fresh(); s.events = []; s.depRate = 8; s.depWeeks = [8, 8, 8, 8]; s.residents.forEach(r => { r.job = null; }); s.shops.forEach(x => { x.staff = 0; x.slots = 0; });
  assert.ok(S.sour(s)); S.closeMonth(s); assert.ok(s.news.some(n => n.kind === 'warn' && /불만/.test(n.text))); const d = s.deposits; assert.ok(d > 25000); S.closeMonth(s); assert.ok(s.deposits < d);
  s.residents.forEach((r, i) => { r.job = s.shops[i % 5].id; s.shops[i % 5].staff++; s.shops[i % 5].cash = 900; s.shops[i % 5].slots = 2; }); s.shops.forEach(x => { x.price = 1; }); assert.ok(!S.sour(s)); const low = s.deposits; S.closeMonth(s); assert.equal(s.angry, 0); assert.ok(s.deposits > low); });
test('첫해 6월과 9월에 만기가 온다', () => { const s = fresh(); assert.ok(until(s, s => s.cards.some(c => c.kind === 'maturity'))); assert.equal(s.month, 6); S.answer(s, s.cards.find(c => c.kind === 'maturity').id, 'full'); assert.ok(until(s, s => s.cards.some(c => c.kind === 'maturity'))); assert.equal(s.month, 9); });
test('잘되는 가게는 만기에 직원을 내보내지 않고 갚는다', () => { const s = fresh(); until(s, s => s.cards.some(c => c.kind === 'maturity')); const x = S.shopOf(s, 'diner'); x.profit = 50; x.cash = 900; const n = x.staff, v = s.vault; S.answer(s, s.cards.find(c => c.kind === 'maturity').id, 'no'); assert.equal(x.staff, n); assert.equal(x.loans.length, 0); assert.ok(s.vault > v); });
test('정책은 고른 것만, 한 해에 한 번만', () => { const s = fresh(1, ['bond']); assert.equal(S.activate(s, 'special').ok, false); const e = S.equity(s), v = s.vault; assert.ok(S.activate(s, 'bond').ok); assert.equal(s.vault, v + 4000); assert.equal(S.equity(s), e); assert.equal(S.activate(s, 'bond').ok, false); });
test('안심전환 뒤에는 변동금리 대출이 없다', () => { const s = fresh(2, ['convert']); S.activate(s, 'convert'); assert.equal(S.varTotal(s), 0); });
test('대환대출은 사채를 은행 대출로 바꾼다', () => { const s = fresh(2, ['refi']); s.shops[1].shadow = 1500; const e = S.equity(s); assert.ok(S.activate(s, 'refi').ok); assert.equal(s.shops[1].shadow, 0); assert.ok(Math.abs(S.equity(s) - e) < 1e-6); });
test('1직급에는 사채와 기준금리가 없다', () => { for (let i = 0; i < 60; i++) { const s = run(i, 'hard', s => s.cards.slice().forEach(c => S.answer(s, c.id, 'no')), 2); assert.ok(s.shops.every(x => !x.shadow)); assert.equal(s.baseRate, 3); } });
test('첫해는 평상시, 전환기 다음 해도 평상시', () => { for (let i = 0; i < 60; i++) { const s = S.newTown(i); let prev = true; for (let y = 0; y < 8; y++) { const t = S.outlook(s).turn; if (prev) assert.equal(t, null); S.startYear(s, 'easy', ['jobs']); while (!s.ended && !s.dead) { S.step(s); mixed(s); } if (s.dead) break; S.finishYear(s); prev = !!t; } } });
test('별 3개면 승진하고 주민이 늘며, 재산은 그대로', () => { const s = fresh(); s.stars = 3; s.lent = 0; s.history = [{ jobs: 1, price: 1, equity: 0 }]; const e = S.equity(s); S.finishYear(s); assert.equal(s.rank, 2); assert.equal(s.stars, 0); assert.equal(s.residents.length, 12); assert.equal(S.jobsGoal(s), 10); assert.ok(Math.abs(S.equity(s) - e) < 1e-6); });
test('문 닫은 가게에는 다음 해에 새 주인이 온다', () => { const s = fresh(); Object.assign(s.shops[0], { open: false, staff: 0, loans: [] }); s.residents.forEach(r => { if (r.job === 'bakery') r.job = null; }); s.history = [{ jobs: 1, price: 1, equity: 0 }]; S.finishYear(s); S.startYear(s, 'easy', ['price']); assert.ok(s.shops[0].open); check(s); });
test('권리금이 꺼지면 투기 대출이 부실해지고, 한도를 줄였으면 거의 돌려받는다', () => { const go = rec => { const s = fresh(3); s.shops[2].loans.push({ p: 4000, due: 99, kind: 'spec', fix: null, add: 0, rec, level: 1.4 }); s.premium = 1.3; s.loanRate = 9; s.rateWeeks = [9, 9, 9, 9]; until(s, s => !s.shops[2].loans.some(l => l.kind === 'spec')); return S.equity(s); }; assert.ok(go(0.95) - go(0.5) > 1500); });
test('카드마다 답이 세 가지', () => { for (let i = 0; i < 40; i++) run(i, 'hard', s => { s.cards.slice().forEach((c, k) => { const o = S.offers(s, c); assert.equal(o.length, 3); assert.ok(o.every(x => x.text && x.label)); S.answer(s, c.id, ['full', 'alt', 'no'][(k + s.month) % 3]); }); }, 4); });

// ---- 수레 장사와 되감기 안내 ----
const cart = () => { const s = fresh(), who = s.residents.find(r => !r.job); who.job = 'stall'; s.resLoans.push({ p: 2000, due: 99, kind: 'stall', fix: null, add: 0, rec: 0.7, who: who.name }); s.events = []; return s; };
test('가게가 기계를 들여도 수레 손님은 그대로', () => { const s = cart(), c = S.clone(s); c.shops.forEach(x => { x.extra = 3; }); for (let i = 0; i < 3; i++) { S.step(s); S.step(c); } assert.equal(S.stall(s, s.resLoans[0]).crowd, S.stall(c, c.resLoans[0]).crowd); });
test('수레는 접기 한 달 전에 경고하고, 나아지면 버틴다', () => {
  const s = cart(); s.traffic = 5; S.step(s); S.step(s); assert.ok(s.resLoans[0].warn); assert.equal(s.news.filter(n => n.kind === 'warn').length, 1);
  const c = S.clone(s), week = x => { for (let i = 0; i < 4; i++) { x.traffic = i === 3 ? x.low : x.traffic; S.step(x); } };
  s.low = 5; c.low = 20; week(s); week(c);
  assert.equal(s.resLoans.length, 0); assert.ok(s.news.some(n => n.kind === 'close' && /600만|1,400만/.test(n.text)));
  assert.equal(c.resLoans.length, 1); assert.equal(c.resLoans[0].warn, false);
});
test('올해 빌려준 금액을 세고, 되감으면 그만큼 되돌아간다', () => { const s = S.newTown(1); S.startYear(s, 'easy', ['jobs']); const c = S.clone(s); while (!s.cards.length) S.step(s); const a = s.cards[0].amount; S.answer(s, s.cards[0].id, 'full'); assert.equal(s.lentSum - c.lentSum, a); });

// ---- 주민 대화와 무너진 이유 ----
const Talk = require('../js/talk.js'), clean = x => assert.ok(!/undefined|NaN|Infinity|null/.test(JSON.stringify(x)), JSON.stringify(x));
test('모든 주민이 언제나 할 말이 있고, 만족한 주민 수가 맞는다', () => { for (let i = 0; i < 40; i++) run(i, 'hard', s => { if (s.week === 2) for (const r of s.residents) for (let k = 0; k < 4; k++) { const v = Talk.talk(s, r.name, k); clean(v); assert.ok(v.say && !v.hint); } assert.ok(S.mood(s) <= s.residents.length); i % 2 ? yes(s) : mixed(s); }, 4); });
test('파산 장부를 모두 더하면 마지막에 모자란 돈과 같다', () => { let n = 0; for (let i = 0; i < 80; i++) { const s = run(i, 'hard', yes); if (!s.dead) continue; n++; const [a] = Talk.autopsy(s, S.judge(s)); clean(a); assert.ok(Math.abs(a.flows.reduce((x, [, v]) => x + v, 0) + s.over) < 300); } assert.ok(n); });
test('못 지킨 공약마다 이유와 개념과 방법이 있다', () => { for (let i = 0; i < 80; i++) for (const f of [yes, mixed, null]) { const s = run(i, 'hard', f), j = S.judge(s), a = Talk.autopsy(s, j); a.forEach(x => { clean(x); assert.ok(x.why && x.tips.length && S.TERMS[x.term]); }); assert.equal(a.length > 0, s.dead || !j.worked || j.kept < 3); } });

// ---- 연말 예상과 상반기 점검 ----
const Plan = require('../js/plan.js');
test('연말 예상은 진짜 마을을 건드리지 않고, 금리를 올리면 내려간다', () => { for (let i = 0; i < 30; i++) { const s = S.newTown(i); S.startYear(s, 'hard', ['jobs', 'price', 'bank']); const was = JSON.stringify(s), a = Plan.forecast(s); clean(a); assert.equal(JSON.stringify(s), was); s.loanRate = 9; const b = Plan.forecast(s); assert.ok(a.lo < a.hi && b.lo < a.lo && b.hi < a.hi); } });
test('연말 예상은 예고되지 않은 사건을 새어 나가게 하지 않는다', () => { for (const id of ['drought', 'festival', 'rival']) { const s = S.newTown(5); S.startYear(s, 'easy', ['price']); s.events[0].id = 'drought'; const a = Plan.forecast(s); s.events[0].id = id; s.events[0].start = 7; assert.deepEqual(Plan.forecast(s), a); } });
test('같은 금리로 다시 돌리면 진짜 마을과 똑같다', () => { for (let i = 0; i < 40; i++) { const s = S.newTown(i); if (i % 2) s.rank = 2; S.startYear(s, 'hard', ['jobs', 'price', 'bank'], ['special', 'refi', 'bond']); const snap = S.clone(s);
  for (let w = 0; w < 24 && !s.dead; w++) { s.loanRate = 4 + (w * 7 + i) % 5; if (s.depUnlocked) s.depRate = 1 + w % 4; if (w === 10) s.slots.forEach(id => S.activate(s, id)); S.step(s); (i % 3 ? mixed : yes)(s); }
  const t = Plan.twin(snap, s.log), k = x => { const c = S.clone(x); delete c.log; delete c.news; delete c.loanRate; delete c.depRate; delete c.skipped; return c; }; assert.deepEqual(k(t), k(s)); } });
test('상반기 점검은 바꾼 금리를 달마다 적고, 안 바꿨으면 1%p 올린 마을과 견준다', () => { const go = f => { const s = S.newTown(8); S.startYear(s, 'easy', ['price']); const snap = S.clone(s); while (s.month < 6) { f(s); S.step(s); mixed(s); } return Plan.review(s, snap); };
  const a = go(s => { if (s.month === 2) s.loanRate = 8; }), b = go(() => {}); clean(a); clean(b); assert.deepEqual(a.moves, [{ m: 2, from: 5, to: 8 }]); assert.equal(a.other, 5); assert.ok(!b.moved && b.other === 6 && b.rows); });

test('대출금리는 달이 시작할 때의 금리에서 1%p까지만 움직이고, 그 안에서는 되돌릴 수 있다', () => { const s = S.newTown(1); S.startYear(s, 'easy', ['price']); assert.deepEqual(S.loanRange(s), [4, 6]);
  assert.equal(S.setLoan(s, 9), false); assert.equal(s.loanRate, 6); assert.ok(S.setLoan(s, 4)); assert.ok(S.setLoan(s, 6)); assert.deepEqual(S.loanRange(s), [4, 6]); // 여러 번 돌려도 한도는 그대로
  while (s.month === 1) S.step(s); assert.deepEqual(S.loanRange(s), [5, 7]); s.monthRate = s.loanRate = 12; assert.deepEqual(S.loanRange(s), [11, 12]); });
test('빵이 모자란다는 말은 예상에서 빵집이 직원을 내보낼 때만 한다', () => { for (let i = 0; i < 20; i++) { const s = S.newTown(i); S.startYear(s, 'hard', ['price']); assert.equal(Plan.forecast(s).short, false); assert.equal(S.strained(s), false); s.loanRate = 11; assert.equal(Plan.forecast(s).short, true); assert.equal(S.strained(s), true); } });

// ---- 이유를 바르게 말하는가 ----
const paper = require('../js/paper.js'), ALL3 = ['jobs', 'price', 'bank'], begin = (seed, diff, slots, rank) => { const s = S.newTown(seed); s.rank = rank || 1; S.startYear(s, diff, ALL3, slots || []); return s; };
test('점검의 비교 마을도 같은 대출을 해준다: 못 해준 것은 센다', () => { let lent = 0, gone = 0, skip = 0; for (let i = 0; i < 80; i++) for (const r of [3, 5, 7]) { const s = begin(i * 7919 + 13, 'normal'), snap = S.clone(s); while (s.month < 6 && !s.dead) { if (s.month > 1) s.loanRate = r; S.step(s); if (!s.dead) mixed(s); }
  if (s.dead) continue; const t = Plan.twin(snap, s.log, r === 5 ? 6 : 5); if (t.dead) continue; lent += s.lent; gone += Math.max(0, s.lent - t.lent); skip += t.skipped; assert.equal(s.lent - t.lent, t.skipped); } assert.ok(lent > 100 && gone / lent < 0.05, `${gone}/${lent}`); });
test('이자가 흑자면 나간 돈이 더 많았다고 말하지 않는다', () => { let n = 0; for (let i = 0; i < 300; i++) for (const f of [mixed, s => s.cards.slice().forEach(c => S.answer(s, c.id, 'no'))]) { const s = begin(i, 'easy', ['voucher', 'guarantee', 'refi']); while (!s.ended && !s.dead) { if (s.month === 3) s.slots.forEach(x => S.activate(s, x)); S.step(s); if (!s.dead) f(s); }
  if (s.dead) continue; const a = Talk.autopsy(s, S.judge(s)).find(x => /튼튼/.test(x.title)); if (!a) continue; n++; clean(a); if (s.book.net >= 0) assert.ok(!/더 많았습니다/.test(a.why), a.why); } assert.ok(n); });
test('빌려준 돈이 없으면 대출 탓으로 돌리지 않고, 사채를 대신 갚은 돈을 적는다', () => { const s = begin(1, 'easy', ['refi'], 2); s.vault = 3200; s.base.vault = 3200; for (const x of s.shops.slice(0, 2)) x.shadow = 1500; assert.ok(S.activate(s, 'refi').ok); s.vault = 1; s.deposits = 90000; s.depRate = 8; s.depWeeks = [8, 8, 8, 8]; while (!s.dead && !s.ended) S.step(s); assert.ok(s.dead); const [a] = Talk.autopsy(s, S.judge(s)); clean(a); assert.ok(!/ 0만 원/.test(a.why), a.why); assert.ok(a.flows.some(([n, v]) => n === '정책 지출' && v === -3000)); });
test('창구에서 답을 기다리는 가게는 몰래 사채를 쓰지 않는다', () => { let seen = 0; for (let i = 0; i < 120; i++) { const s = begin(i, 'hard', [], 2); while (!s.ended && !s.dead) { s.loanRate = 9; const was = s.cards.filter(c => c.kind === 'rescue' && !S.shopOf(s, c.shop).shadow).map(c => c.id); S.step(s); s.vault = Math.max(s.vault, 5000);
  for (const c of s.cards) if (was.includes(c.id)) { seen++; assert.ok(!S.shopOf(s, c.shop).shadow); } } } assert.ok(seen > 20); });
test('흉작이 해를 넘기면 신문이 흉작을 말하고, 새해 값은 저절로 내려가지 않는다', () => { const s = begin(3, 'easy'); s.events = [{ id: 'drought', on: false, done: false, start: 10, months: 4 }]; while (!s.ended) { S.step(s); s.vault = Math.max(s.vault, 5000); } assert.ok(s.events[0].on && s.shops[0].costUp > 0.04); const up = s.shops[0].price; s.shops[0].price = s.base.price * 1.2; s.history[11].price = s.shops[0].price; s.shops.forEach(x => { x.shadow = 0; }); s.history[11].shadows = 0;
  if (s.shops.every(x => x.open)) assert.match(paper(s).head, /흉작/); s.shops[0].price = up; S.finishYear(s); S.startYear(s, 'easy', ['price'], [], 3); assert.ok(s.base.price < up); assert.equal(s.shops[0].costUp, 0); });
test('금고가 50만 원 이하면 신용보증을 쓸 수 없다', () => { const s = begin(1, 'easy', ['guarantee']); s.vault = 50; assert.ok(S.policyBlock(s, 'guarantee')); s.vault = 51; assert.equal(S.policyBlock(s, 'guarantee'), null); });
test('상에서는 소문이 난 뒤에야 주민이 사건을 말한다', () => { for (let i = 0; i < 40; i++) { const s = begin(i, 'hard'), e = s.events[0]; while (s.month < e.start - 2) S.step(s); assert.ok(!S.heard(s, e)); S.step(s); assert.ok(!S.heard(s, e)); S.step(s); S.step(s); assert.ok(S.heard(s, e) && s.news.some(n => n.text === S.EVENTS[e.id].rumor)); } });
test('집수리 대출이 있어도 수레 주인은 수레 빚을 말한다', () => { const s = cart(), l = s.resLoans.find(l => l.kind === 'stall'); s.resLoans.unshift({ p: 1000, due: 99, kind: 'resident', fix: null, add: 9, rec: 0.7, who: l.who }); assert.match(Talk.talk(s, l.who, 0).hint, new RegExp(`이자는 ${S.pct(S.stall(s, l).rate)}`)); });

// ---- 난이도별로 알려주는 정도 ----
test('힌트는 하에서 방법까지, 중에서 사실만, 상에서는 없다', () => { let more = 0; for (let i = 0; i < 20; i++) { const s = run(i, 'easy', mixed); for (const r of s.residents) for (let k = 0; k < 5; k++) { const at = d => { s.difficulty = d; return Talk.talk(s, r.name, k); }, e = at('easy'), n = at('normal'), h = at('hard'); assert.ok(n.hint && e.hint.startsWith(n.hint) && !/\|/.test(e.hint)); assert.equal(h.hint, ''); assert.equal(h.say, e.say); if (e.hint.length > n.hint.length) more++; } } assert.ok(more); });
test('밀가루가 적을수록 석 달 뒤 빵값이 더 오른다', () => { const low = [], high = []; for (let i = 0; i < 80; i++) { const s = S.newTown(i), h = []; S.startYear(s, 'hard', ALL); while (!s.ended && !s.dead) { h.push([S.signs(s).flour, s.shops[0].price]); s.loanRate = i % 2 ? 7 : 4; S.closeMonth(s); if (!s.dead) mixed(s); } h.forEach((x, k) => { if (h[k + 3]) (x[0] <= 2 ? low : high).push(h[k + 3][1] / x[1]); }); }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length; assert.ok(low.length > 30 && high.length > 30 && avg(low) > avg(high) + 0.02); });
test('은행 앞 단서는 다이얼을 돌리는 중에 바뀌지 않고, 모르는 사건을 새지 않는다', () => { const s = begin(5, 'hard'), a = S.signs(s); s.loanRate = 9; s.depRate = 0; assert.deepEqual(S.signs(s), a); s.events.forEach(e => { e.id = 'rival'; e.start = 8; }); assert.deepEqual(S.signs(s), a); });
test('방향과 체감경기에는 지어낸 값이 없다', () => { for (let i = 0; i < 20; i++) { const s = S.newTown(i); S.startYear(s, 'normal', ['price', 'jobs']); const snap = S.clone(s); while (s.month < 6 && !s.dead) { s.loanRate = 6; S.closeMonth(s); if (!s.dead) mixed(s); } if (s.dead) continue; const r = Plan.review(s, snap), v = Plan.survey(s); clean(r); clean(v); assert.equal(v.good + v.soso + v.bad, v.total); if (r.words) r.words.forEach(([, t]) => assert.ok(!/[0-9]/.test(t))); assert.ok(['up', 'down', 'flat'].includes(Plan.trend(s, Plan.forecast(s)).dir)); } });

// ---- 투기 대출, 사채, 성장 목표 ----
const specAt = choice => { const s = fresh(3); s.vault = 20000; s.premium = 1.2; s.cards = [{ id: 'diner-spec', kind: 'spec', alt: 'ltv', shop: 'diner', amount: 4000, rate: 5, use: '점포 권리금 투자', clueText: [] }]; const e = S.equity(s); assert.ok(S.answer(s, 'diner-spec', choice).ok); return { s, gain: S.equity(s) - e, loan: S.shopOf(s, 'diner').loans.find(l => l.kind === 'spec') }; };
test('투기 대출은 전액이면 수수료와 가산금리를, 절반이면 적은 수수료만 받는다', () => { const a = specAt('full'), b = specAt('alt'); assert.ok(Math.abs(a.gain - 4000 * S.T.specFee) < 1e-6); assert.equal(a.loan.add, S.T.specAdd); assert.equal(a.loan.rec, 0.5); assert.ok(Math.abs(b.gain - 2000 * S.T.specHalfFee) < 1e-6); assert.equal(b.loan.add, 0); assert.equal(b.loan.rec, S.T.secured); });
test('기준금리 인상기에는 권리금이 꺾여 투기 대출이 부실해진다', () => { const go = hike => { const { s } = specAt('full'); s.events = []; s.turn = hike ? { id: 'hike', on: false, done: false, start: 4, months: 8 } : null; while (!s.ended && !s.dead) { s.vault = Math.max(s.vault, 9000); S.closeMonth(s); } return s.news.some(n => /투기 대출이 부실/.test(n.text)); }; assert.ok(go(true)); assert.ok(!go(false)); });
test('투기 대출 만기에 권리금이 살아 있으면 직원을 내보내지 않고 갚는다', () => { const go = premium => { const { s, loan } = specAt('full'), x = S.shopOf(s, 'diner'), staff = x.staff, v = s.vault; Object.assign(x, { profit: -10, cash: 100 }); s.premium = premium; s.cards = [{ id: 'm', kind: 'maturity', spec: true, shop: 'diner', due: loan.due, amount: loan.p, rate: 5, use: '만기 연장', clueText: [] }]; S.answer(s, 'm', 'no'); assert.equal(s.vault, v + 4000); return staff - x.staff; }; assert.equal(go(1.25), 0); assert.equal(go(1.1), 1); });
test('사채를 쓰는 가게가 있으면 예금이 더 빠진다', () => { const go = n => { const s = fresh(2); s.events = []; s.shops.slice(0, n).forEach(x => { x.shadow = 1500; }); S.closeMonth(s); return s.deposits; }; assert.ok(go(1) < go(0) && go(2) < go(1)); });
test('재산 성장 목표는 3직급에만 있고, 중간에는 지금까지의 몫만 본다', () => { const go = (rank, gain, month) => { const s = fresh(rank), e = s.base.equity; return S.meets(s, 'bank', { equity: e * (1 + gain), month }); }; assert.ok(go(1, 0) && go(2, 0)); assert.ok(!go(3, 0) && !go(3, S.T.bankGoal - 0.01) && go(3, S.T.bankGoal + 0.001)); assert.ok(go(3, 0, 1) && go(3, S.T.bankGoal / 2, 6) && !go(3, 0, 6)); });
test('늘었지만 목표에 모자라면 그렇게 말한다', () => { const s = fresh(3); s.pledges = ['bank']; s.lent = 3; const e = s.base.equity; s.history = [10, 11, 12].map(month => ({ month, jobs: 12, price: 1, equity: e + 50, breadOpen: true })); const [a] = Talk.autopsy(s, S.judge(s)); clean(a); assert.match(a.why, /늘었지만 목표/); });

// ---- 설비 지원금, 조용한 해 ----
test('설비 지원금은 가장 붐비는 가게의 줄을 줄이고 은행 돈을 쓴다', () => { const go = use => { const s = S.newTown(4); S.startYear(s, 'hard', ALL, ['gear']); while (s.month < 5) S.closeMonth(s); s.shops[0].ratio = 1.4; const v = s.vault, e = S.equity(s), jobs = S.employed(s); if (use) { assert.equal(S.busiest(s).id, 'bakery'); assert.ok(S.activate(s, 'gear').ok); assert.ok(s.shops[0].ratio < 1.4); assert.equal(v - s.vault, S.T.gearCost); assert.ok(Math.abs(e - S.equity(s) - S.T.gearCost) < 1e-6); assert.equal(S.employed(s), jobs); assert.ok(!S.activate(s, 'gear').ok); } while (!s.ended && !s.dead) { s.vault = Math.max(s.vault, 9000); S.closeMonth(s); } return s.shops[0].price; }; assert.ok(go(true) < go(false) - 0.01); });
test('줄을 선 가게가 없으면 설비 지원금을 쓸 수 없다', () => { const s = begin(3, 'easy', ['gear']); s.shops.forEach(x => { x.ratio = 1; }); assert.match(S.policyBlock(s, 'gear'), /줄을 선/); s.shops[2].ratio = 1.2; assert.equal(S.policyBlock(s, 'gear'), null); s.shops[2].open = false; assert.ok(S.policyBlock(s, 'gear')); });
const tameYear = (o = {}) => { const s = fresh(o.rank || 3); s.lent = 3; s.heat = o.heat === undefined ? 1 : o.heat; s.quiet = !!o.quiet; s.turn = o.turn ? { id: o.turn } : null; s.premium = o.end || 1.05; s.history = [1.05, o.peak || 1.2, s.premium].map((premium, i) => ({ month: 10 + i, jobs: 12, price: 1, equity: S.equity(s), premium })); S.finishYear(s); return S.outlook(s); };
test('거품을 터지기 전에 식히면 위기가 한 해 미뤄진다', () => { const o = tameYear(); assert.equal(o.turn, null); assert.ok(o.quiet); for (const miss of [{ peak: 1.12 }, { end: 1.12 }, { quiet: true }, { rank: 2 }]) assert.ok(tameYear(miss).turn, JSON.stringify(miss)); assert.ok(!tameYear({ turn: 'correction' }).quiet); assert.ok(!tameYear({ heat: 0 }).quiet); });
test('조용한 해 다음에는 미뤄둔 위기가 온다', () => { const s = fresh(3); Object.assign(s, { quiet: true, heat: 2, lent: 3, turn: null }); s.history = [{ month: 12, jobs: 12, price: 1, equity: S.equity(s), premium: 1.3 }]; S.finishYear(s); assert.ok(!s.quiet && s.heat > 2 && S.outlook(s).turn); });
test('승진을 정하는 마지막 별은 "하"로 받을 수 없다', () => { const s = S.newTown(1); for (const [stars, blocked] of [[0, false], [1, false], [2, true]]) { s.stars = stars; assert.equal(!!S.checkPledgeChoice(s, 'easy', ['jobs']), blocked); assert.equal(S.checkPledgeChoice(s, 'normal', ['jobs', 'price']), null); assert.equal(S.checkPledgeChoice(s, 'hard', ALL), null); } });

// ---- 2직급 개편: 가산금리, 통보, 고정과 변동 ----
const plan2 = (moves, slots) => { const s = fresh(2, slots); s.events = []; s.turn = null; s.nation = 'calm'; s.bankPlan = moves; return s; };
test('2직급부터 나는 가산금리만 정하고, 기준금리가 바뀌면 대출금리가 따라간다', () => { const s = plan2([1, 0, 0]); assert.deepEqual(S.pledgeList(s), ['jobs', 'steady', 'bank']); assert.deepEqual(S.loanRange(s), [4, 6]);
  while (s.month < 5) S.closeMonth(s); assert.equal(s.baseRate, 4); assert.equal(s.loanRate, 6); assert.equal(S.spreadOf(s), 2); s.monthRate = s.loanRate = 4; assert.equal(S.loanRange(s)[0], 4); });
test('1직급은 가산금리도 통보도 없다', () => { const s = fresh(1); assert.equal(s.bankPlan, null); assert.equal(S.omen(s), null); assert.deepEqual(S.pledgeList(s), ['jobs', 'price', 'bank']); while (!s.ended && !s.dead) S.closeMonth(s); assert.equal(s.notice, null); assert.equal(s.baseRate, 3); });
test('기준금리는 우리 마을 빵값과 상관없이 움직인다', () => { for (let i = 0; i < 20; i++) { const go = price => { const s = S.newTown(i); s.rank = 2; S.startYear(s, 'normal', ['jobs', 'steady']); s.shops[0].price = price; return [s.nation, ...s.bankPlan]; }; assert.deepEqual(go(0.7), go(1.5)); } });
test('준비 화면에서 본 나라 경기가 그해에 그대로 온다', () => { for (let i = 0; i < 30; i++) { const s = S.newTown(i); s.rank = 2; s.heat = i % 4; const n = S.nation(s); S.startYear(s, 'normal', ['jobs', 'steady']); assert.equal(s.nation, n.mood); assert.deepEqual(s.bankPlan, n.moves); } });
test('통보는 두 달 전에 예고한다', () => { for (const d of ['easy', 'normal', 'hard']) { const s = S.newTown(5); s.rank = 2; S.startYear(s, d, ['steady']); s.bankPlan = [1, 0, 0]; assert.equal(S.omen(s).heard, false); S.closeMonth(s); assert.equal(s.news.filter(n => /금리가 오를|올릴 거라는|심상치/.test(n.text)).length, 0); S.closeMonth(s); assert.equal(s.news.filter(n => /금리가 오를|올릴 거라는|심상치/.test(n.text)).length, 1); assert.deepEqual([S.omen(s).at, S.omen(s).heard, S.omen(s).dir], [4, true, 'up']); } });
test('금리가 오르면 변동금리 가게만 부담이 늘고, 가산금리를 내리면 바로 줄어든다', () => { const s = plan2([1, 0, 0]); while (s.month < 5) S.closeMonth(s); const q = id => s.notice.shops.find(x => x.id === id);
  assert.ok(q('diner').more > 50); assert.ok(Math.abs(q('tools').more) < 1e-9); assert.ok(q('diner').floating && !q('tools').floating); const x = S.shopOf(s, 'diner'), before = S.burden(s, x); assert.ok(S.setLoan(s, s.loanRate - 1)); S.step(s); assert.ok(S.burden(s, x) < before - 50); });
test('이자 때문에 두 달 이어 적자면 직원을 내보내고 공약이 깨진다. 한 달 안에 손쓰면 막는다', () => { const go = help => { const s = plan2([1, 0, 0]); while (s.month < 4) S.closeMonth(s); const x = S.shopOf(s, 'diner'); x.loans[0].p = 16000; x.cash = 5000; S.closeMonth(s); assert.equal(x.tight, 1); assert.ok(S.meets(s, 'steady', S.metrics(s))); if (help) S.setLoan(s, s.loanRate - 1); S.closeMonth(s); return S.meets(s, 'steady', S.metrics(s)); }; assert.equal(go(false), false); assert.equal(go(true), true); });
test('만기 때 고정과 변동을 다시 고르고, 답이 없으면 지금 방식 그대로 연장한다', () => { for (const [pick, fixed] of [['alt', true], ['full', false], [null, false]]) { const s = plan2([0, 0, 0]); while (!s.cards.some(c => c.kind === 'maturity')) S.closeMonth(s); const c = s.cards.find(c => c.kind === 'maturity'), x = S.shopOf(s, c.shop); assert.equal(c.fixed, false); if (pick) S.answer(s, c.id, pick); else S.closeMonth(s); assert.ok(x.loans.length); assert.equal(x.loans[0].fix !== null, fixed); } });
test('연말 예상은 아직 모르는 통보를 엿보지 않는다', () => { const f = m => Plan.forecast(plan2(m)); assert.deepEqual(f([1, 1, 1]), f([-1, -1, 0])); });
test('2직급도 같은 가산금리로 다시 돌리면 진짜 마을과 똑같다', () => { const s = plan2([1, 0, 0]), snap = S.clone(s); while (s.month < 6) S.closeMonth(s); assert.equal(S.equity(Plan.twin(snap, s.log, 2)), S.equity(s)); assert.equal(Plan.review(s, snap).moves.length, 0); });
test('예전 규칙으로 저장한 2직급 마을도 이어서 할 수 있다', () => { for (let i = 0; i < 20; i++) { const s = S.newTown(i); s.rank = 2; s.baseRate = 4.25; S.startYear(s, 'normal', ['jobs', 'price']); for (const k of ['bankPlan', 'nation', 'shaken', 'notice']) delete s[k]; s.loanRate = 3; while (s.month < 3) { s.month++; } S.adopt(s); assert.ok(s.loanRate >= s.baseRate && s.bankPlan.length === 3); while (!s.ended && !s.dead) { S.closeMonth(s); assert.ok(s.baseRate >= S.T.baseMin && s.baseRate <= S.T.baseMax); } assert.ok(Number.isFinite(s.vault)); S.judge(s); } });
test('민심은 불만인 까닭을 사람 수로 말하고, 더하면 전체 주민이다', () => { for (let i = 0; i < 20; i++) { const s = run(i, 'hard', mixed), n = S.gripes(s).reduce((a, [, v]) => a + v, 0); assert.equal(n + S.mood(s), s.residents.length); } });
test('흔들린 마을은 무엇이 흔들렸는지 말해준다', () => { const s = plan2([1, 0, 0]); s.lent = 3; s.pledges = ['steady']; s.shaken = [{ m: 5, shop: '꽃집', what: '민지를 내보냄' }]; s.history = Array(3).fill(S.metrics(s)); const a = Talk.autopsy(s, S.judge(s))[0]; assert.match(a.why, /5월 꽃집 민지를 내보냄/); assert.match(a.why, /기준금리/); });

// ---- 직접 해보고 찾은 문제 ----
test('예금금리 다이얼을 돌려도 은행 앞 풍경이 바뀌지 않는다', () => { for (let i = 0; i < 20; i++) { const s = S.newTown(i); S.startYear(s, 'hard', ALL); while (s.month < 4) S.closeMonth(s); const was = S.signs(s); for (const d of [0, 4, 8]) { s.depRate = d; assert.deepEqual(S.signs(s), was); } } });
test('"상"을 한 다음 해에도 "중"을 고를 수 있다', () => { const s = S.newTown(1); s.lastPledges = ALL; for (const p of [['jobs', 'price'], ['price', 'bank']]) assert.equal(S.checkPledgeChoice(s, 'normal', p), null); });
test('기준금리는 몇 해를 이어 해도 5%를 넘지 않고, 이미 높으면 인상기가 오지 않는다', () => { for (let i = 0; i < 40; i++) { const s = S.newTown(i); s.rank = 2; s.baseRate = i % 2 ? 3 : 8; s.loanRate = s.baseRate + 2; for (let y = 0; y < 8; y++) { S.startYear(s, 'normal', ['jobs', 'steady']); if (s.baseRate > S.T.hikeFrom) assert.notEqual(s.turn && s.turn.id, 'hike'); while (!s.ended && !s.dead) { s.vault = Math.max(s.vault, 9000); S.closeMonth(s); assert.ok(s.baseRate >= 1 && s.baseRate <= 5); } S.finishYear(s); s.rank = 2; } } });
test('해를 넘긴 수레 경고는 새해에 다시 알리고 한 달을 더 준다', () => { const s = S.newTown(3), r = s.residents.find(r => !r.job); r.job = 'stall'; s.resLoans.push({ p: 2000, due: 40, kind: 'stall', fix: 12, add: 0, rec: 0.7, who: r.name, warn: true }); s.year = 2; S.startYear(s, 'easy', ['bank']); assert.ok(s.news.some(n => n.y === 2 && n.kind === 'warn' && n.text.includes(r.name))); S.closeMonth(s); assert.equal(r.job, 'stall'); S.closeMonth(s); assert.equal(r.job, null); });
test('주민에게 빌려주면 예금 목표가 늘고 빵값에 흔들리지 않는다. 두 번째에는 다시 늘지 않는다', () => { const s = fresh(); while (!s.cards.some(c => c.kind === 'resident') && s.month < 12) S.closeMonth(s); const c = s.cards.find(c => c.kind === 'resident'), d = s.depBase, r = s.residents.find(r => r.name === c.who); assert.match(S.offers(s, c)[0].text, /월급 통장/); S.answer(s, c.id, 'full'); assert.equal(s.depBase, d + S.T.payday); s.shops[0].price = s.base.price * 1.5; assert.notEqual(S.gripe(s, r), 'bread'); assert.ok(!/월급 통장/.test(S.offers(s, c)[0].text)); });
test('2직급부터 설비 지원금은 가장 위험한 가게의 고정비를 1년 동안 줄인다', () => { const go = use => { const s = plan2([0, 0, 0], ['gear']); while (s.month < 3) S.closeMonth(s); const x = S.gearShop(s); assert.ok(S.policyInfo(s, 'gear').good.includes(x.name)); if (use) assert.ok(S.activate(s, 'gear').ok); S.closeMonth(s); return S.shopOf(s, x.id).profit; }; assert.ok(Math.abs(go(true) - go(false) - S.T.gearSave) < 1e-6); });
test('돌아올 돈은 가까운 만기부터 보여준다', () => { const s = fresh(), due = S.nextDue(s); assert.deepEqual([due[0].who, due[0].p, due[0].at], ['식당', 5000, 7]); assert.ok(due.every((d, i) => !i || d.at >= due[i - 1].at)); while (s.month < 7) S.closeMonth(s); assert.ok(s.cards.some(c => c.kind === 'maturity' && c.shop === 'diner')); });
