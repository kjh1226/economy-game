// node --test
const test = require('node:test'), assert = require('node:assert');
const S = require('../js/sim.js');
const ALL = ['jobs', 'price', 'bank'];
function run(seed, diff, decide, years = 1) {
  const s = S.newTown(seed);
  for (let y = 0; y < years; y++) {
    S.startYear(s, diff, ALL);
    while (!s.ended && !s.dead) { S.step(s); decide && decide(s); check(s); }
    if (s.dead) break;
    if (y < years - 1) S.finishYear(s);
  }
  return s;
}
function check(s) {
  for (const x of s.shops) {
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
  assert.ok(Math.abs(S.equity(s) - e) < 1e-6); assert.ok(Math.abs(v - s.vault - c.amount) < 1e-6);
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
  const mk = (d, p, h) => { const s = S.newTown(1); S.startYear(s, d, p); s.history = Array(3).fill({ jobs: 9, price: 1, equity: 6000, breadOpen: true, ...h }); return S.judge(s); };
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
