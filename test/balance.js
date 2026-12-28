// 자동 플레이로 균형과 꼼수를 살펴본다: node test/balance.js [판 수]
// 숫자를 바꿔 시험: T='{"aging":0.01}' node test/balance.js
const S = require('../js/sim.js');
const N = +process.argv[2] || 200;
Object.assign(S.T, { k1: 2, k2: 15 }); // 자동 플레이가 금리를 움직이는 세기
if (process.env.T) Object.assign(S.T, JSON.parse(process.env.T));
const ALL = ['jobs', 'price', 'bank'], seed = i => i * 7919 + 13;
const ref = s => s.rank >= 2 ? s.baseRate - 3 : 0;
const half = x => Math.round(x * 2) / 2;

function careful(s, c) { // 단서만 보고 결정한다
  const t = c.clueText.join(' ');
  if (c.kind === 'maturity') return s.vault < 3500 ? 'no' : 'full';
  if (s.vault - c.amount < 2200) return c.alt === 'half' && s.vault - c.amount / 2 > 2200 ? 'alt' : 'no';
  if (c.kind === 'spec') return 'no';
  if (c.kind === 'rescue') return /밀린 적이 있음/.test(t) ? 'no' : 'alt';
  if (c.kind === 'resident') return 'full';
  if (/한산|사채/.test(t)) return 'no';
  return 'full';
}
// 2직급부터 통보에 대비한다: 금리가 오를 것 같으면 버티기 어려운 가게만 고정으로, 내릴 것 같으면 튼튼한 가게만 고정으로
const mostly = c => c.kind !== 'rescue' && c.kind !== 'spec';
const heading = s => { const o = S.omen(s); return o && o.heard && o.dir !== 'flat' ? o.dir : s.month < 8 ? { hot: 'up', cold: 'down' }[s.nation] || 'flat' : 'flat'; };
function choose(s, c) {
  if (c.kind === 'maturity' && s.vault < 7500 && /넉넉/.test(c.clueText.join(' '))) return 'no';
  const a = careful(s, c); if (!S.tied(s) || a !== 'full' || !mostly(c)) return a;
  const r = S.rateRisk(s, c), thin = !r || r.after < 20, way = heading(s);
  return way === 'up' ? (thin ? 'alt' : 'full') : way === 'down' ? (thin ? 'full' : 'alt') : thin ? 'alt' : 'full';
}
const always = a => (s, c) => { const k = c.kind === 'maturity' && s.vault < 7500 && /넉넉/.test(c.clueText.join(' ')) ? 'no' : careful(s, c); return k === 'full' && mostly(c) && S.tied(s) ? a : k; };
function spread(s) { // 위험한 가게가 있으면 내 몫을 줄이고, 재산이 줄고 있으면 늘린다
  if (!S.tied(s)) return steer(s);
  const n = S.shaky(s).filter(S.floating).length; return s.baseRate + (n > 1 ? 1 : n ? 1.5 : S.equity(s) < s.base.equity ? 2.5 : 2);
}
function steer(s) { // 줄이 길어지면 값이 오르기 전에 미리 금리를 움직인다
  const x = s.shops[0], gap = x.price / s.base.price - 1;
  return half(Math.max(3, Math.min(9, 5 + ref(s) + (x.ratio - 1.08) * S.T.k1 + (gap - 0.03) * S.T.k2)));
}
const dep = s => half(Math.max(0, 2 + ref(s) + (S.active(s, 'rival') ? 1.5 : 0) + (S.active(s, 'squeeze') && !S.fx(s, 'special') ? 1 : 0) + (s.vault < 5000 ? 1 : 0)));
function usePolicy(s) {
  const go = id => s.slots.includes(id) && !S.policyBlock(s, id) && S.activate(s, id);
  if (s.vault < 1500) go('bond');
  if (s.turn && s.turn.id === 'squeeze' ? s.turn.on : s.vault < 1500) go('special'); // 넉 달 뒤 빠질 돈이라 급할 때만
  if (s.shops.some(x => x.open && x.cash < 120 && x.profit < 0)) go('guarantee');
  if (s.shops[0].price / s.base.price < 0.96) go('voucher');
  go('refi');
  if (s.month >= 5 && S.busiest(s) && S.busiest(s).id === 'bakery' && S.busiest(s).ratio > 1.12) go('gear'); // 일찍 쓰면 금리를 못 올려 이자 수입이 준다
  if (s.turn && s.turn.id === 'hike' && s.month >= 3) go('convert');
  if (s.nation === 'hot' && s.month <= 6 && S.shaky(s, 2).length >= 2) go('convert');
  if (s.premium > 1.12) go('ltv');
}
const pick = s => ['special', 'refi', s.rank === 2 || s.turn0 === 'hike' ? 'convert' : s.rank === 3 ? 'ltv' : 'gear'];
const bots = {
  '아무것도 안 함': {},
  '모두 거절': { card: () => 'no' },
  '모두 승낙': { card: () => 'full' },
  '모두 승낙+저금리': { card: () => 'full', rate: () => 3 },
  '단서만 봄': { card: careful },
  '금리도 조절': { card: careful, rate: steer, dep },
  '정책까지 활용': { card: choose, rate: spread, dep, pick, policy: usePolicy },
};
function year(s, bot, diff, pledges) {
  s.turn0 = S.outlook(s).turn; S.startYear(s, diff, pledges || S.pledgeList(s), bot.pick ? bot.pick(s) : []);
  while (!s.ended && !s.dead) {
    if (bot.rate) S.setLoan(s, bot.rate(s)); // 사람처럼 달마다 한 번 결정하고 마감한다
    if (bot.dep && s.depUnlocked) s.depRate = bot.dep(s);
    S.closeMonth(s);
    if (s.dead || s.ended) break;
    if (bot.policy) bot.policy(s);
    if (bot.card) for (const c of s.cards.slice()) if (!S.answer(s, c.id, bot.card(s, c)).ok) S.answer(s, c.id, 'no');
  }
  return S.judge(s);
}
const p = (v, n) => String(Math.round(v / (n || N) * 100)).padStart(3);
module.exports = { S, bots, year, seed, ALL };
if (require.main !== module) return;

for (const diff of ['easy', 'normal', 'hard']) {
  console.log(`\n[1년 차, ${S.DIFF[diff].name}] 공약별 성공률(%) | 파산 | 평균 일자리, 빵값, 재산 변화, 최저 금고, 새 대출, 폐업`);
  for (const [name, bot] of Object.entries(bots)) {
    const ok = { jobs: 0, price: 0, bank: 0 }, a = [0, 0, 0, 0, 0, 0]; let all = 0, dead = 0;
    for (let i = 0; i < N; i++) {
      const s = S.newTown(seed(i)), j = year(s, bot, diff);
      j.result.forEach(r => { if (r.ok) ok[r.id]++; }); if (j.kept === 3) all++; if (s.dead) dead++;
      [j.mean.jobs, j.mean.price * 3000, j.mean.equity - s.base.equity, Math.min(...s.history.map(h => h.vault)), s.lent, s.shops.filter(x => !x.open).length].forEach((v, k) => a[k] += v / N);
    }
    console.log(`${name.padEnd(12)}\t일자리${p(ok.jobs)} 물가${p(ok.price)} 은행${p(ok.bank)} 셋다${p(all)} | ${p(dead)} | ${a.map(v => v.toFixed(1)).join(', ')}`);
  }
}
console.log('\n[이어 하기] "상"으로 6년: 직급·전환기별 셋다 / 2개 이상 / 파산(%)');
for (const name of ['단서만 봄', '금리도 조절', '정책까지 활용']) {
  const box = {}; let clear = 0, years = 0;
  for (let i = 0; i < N; i++) {
    const s = S.newTown(seed(i));
    for (let y = 0; y < 9; y++) {
      const snap = S.clone(s), turn = S.outlook(s).turn || '평상시', j = year(s, bots[name], 'hard'), k = `${s.rank}직급 ${turn}`;
      const b = box[k] = box[k] || [0, 0, 0, 0]; b[0]++; if (j.kept === 3) b[1]++; if (j.kept >= 2) b[2]++; if (s.dead) b[3]++;
      if (j.cleared) { clear++; years += y + 1; break; }
      if (!j.stars) { Object.assign(s, snap); s.seed += 101; continue; } // 실패하면 그해를 다시
      S.finishYear(s);
    }
  }
  console.log(`${name}: 9번 안에 총괄 은행장 완주 ${p(clear)}%, 평균 ${(years / (clear || 1)).toFixed(1)}년`);
  for (const k of Object.keys(box).sort()) { const b = box[k]; console.log(`   ${k.padEnd(16)} n=${String(b[0]).padStart(4)}  ${p(b[1], b[0])} / ${p(b[2], b[0])} / ${p(b[3], b[0])}`); }
}
console.log('\n[2직급] "중" 공약 2개로 4년: 별 받는 해 / 흔들리지 않는 마을 / 튼튼한 은행 / 파산(%)');
{
  const base = bots['정책까지 활용'], starts = [], n1 = { rate: s => half(Math.max(3, Math.min(9, 5 + (s.shops[0].ratio - 1.08) * S.T.k1 + (s.shops[0].price / s.base.price - 1.03) * S.T.k2))), dep: s => half(2 + (s.vault < 5000 ? 1 : 0)) };
  for (let i = 0; starts.length < N && i < N * 2; i++) { const s = S.newTown(seed(i)); for (let y = 0; y < 9 && s.rank < 2; y++) { const snap = S.clone(s); if (year(s, bots['금리도 조절'], 'normal', ['jobs', 'bank']).stars) S.finishYear(s); else { Object.assign(s, snap); s.seed += 101; } } if (s.rank === 2) starts.push(s); }
  for (const [name, bot] of Object.entries({ '1직급 방법 그대로': { card: careful, ...n1 }, '늘 변동금리': { ...base, card: always('full') }, '늘 고정금리': { ...base, card: always('alt') }, '통보에 대비': base })) {
    let n = 0, stars = 0, dead = 0; const ok = { steady: [0, 0], bank: [0, 0], jobs: [0, 0] };
    for (const st of starts) { const s = S.clone(st); for (let y = 0; y < 4 && s.rank === 2; y++) { const snap = S.clone(s), j = year(s, bot, 'normal', [['jobs', 'steady'], ['steady', 'bank']][y % 2]); n++; if (j.stars) stars++; if (s.dead) dead++; j.result.forEach(r => { ok[r.id][1]++; if (r.ok) ok[r.id][0]++; }); if (j.stars) S.finishYear(s); else { Object.assign(s, snap); s.seed += 101; } } }
    console.log(`${name.padEnd(10)}\t${p(stars, n)} / ${p(...ok.steady)} / ${p(...ok.bank)} / ${p(dead, n)}`);
  }
}
console.log('\n[투기 대출] 3직급에 막 올라온 마을에서 6년까지: 한 해에 받는 별 / 셋다 / 튼튼한 은행 / 파산(%)');
{
  const base = bots['정책까지 활용'], starts = [];
  for (let i = 0; i < N * 2; i++) { const s = S.newTown(seed(i)); for (let y = 0; y < 9 && s.rank < 3; y++) { const snap = S.clone(s); if (year(s, base, 'hard').stars) S.finishYear(s); else { Object.assign(s, snap); s.seed += 101; } } if (s.rank === 3) starts.push(s); }
  const calm = s => !s.turn && (s.month <= 6 || s.heat + 1 + S.pressures(s).length < S.T.turnAt); // 위기가 오기 전에 만기가 돌아오는가
  const picks = { '늘 거절': () => 'no', '늘 승낙': () => 'full', '늘 절반': () => 'alt', '상황 판단': s => calm(s) ? 'full' : 'no' };
  for (const [name, pick] of Object.entries(picks)) {
    let n = 0, stars = 0, all = 0, bank = 0, dead = 0;
    const bot = { ...base, card: (s, c) => { if (c.spec && name === '상황 판단') return s.turn || s.month > 6 ? 'no' : careful(s, c); if (c.kind !== 'spec') return careful(s, c); const a = pick(s); return a !== 'no' && s.vault - (a === 'full' ? c.amount : c.amount / 2) < 1500 ? 'no' : a; } };
    for (const st of starts) { const s = S.clone(st); for (let y = 0; y < 6; y++) { const snap = S.clone(s), j = year(s, bot, 'hard'); n++; stars += j.stars; if (j.kept === 3) all++; if (j.result[2].ok) bank++; if (s.dead) dead++; if (j.cleared) break; if (j.stars) S.finishYear(s); else { Object.assign(s, snap); s.seed += 101; } } }
    console.log(`${name}: ${(stars / n).toFixed(2)} / ${p(all, n)} / ${p(bank, n)} / ${p(dead, n)}`);
  }
}
console.log('\n[꼼수] 대출을 하나도 안 하고 금리만 고정: 1년 차에 별을 받는 비율이 가장 높은 조합');
let worst = [];
for (const [diff, pls] of [['easy', [['jobs'], ['price'], ['bank']]], ['normal', [['jobs', 'price'], ['jobs', 'bank'], ['price', 'bank']]], ['hard', [ALL]]]) for (const pl of pls)
  for (let r = 3; r <= 12; r += 0.5) for (const d of [0, 1, 2, 3]) {
    let win = 0; const n = 40;
    for (let i = 0; i < n; i++) if (year(S.newTown(seed(i)), { card: () => 'no', rate: () => r, dep: () => d }, diff, pl).stars) win++;
    worst.push([win / n * 100, S.DIFF[diff].name, pl.join('+'), `대출 ${r}% 예금 ${d}%`]);
  }
for (const d of ['하', '중', '상']) console.log(worst.filter(w => w[1] === d).sort((a, b) => b[0] - a[0]).slice(0, 3).map(w => `${w[1]} ${w[2]} ${w[3]}: ${w[0].toFixed(0)}%`).join(' | '));
{ let e = [0, 0]; [() => 5.25, s => s.month % 4 === 3 ? 6 : 5].forEach((rate, k) => { for (let i = 0; i < N; i++) { const s = S.newTown(seed(i)); year(s, { rate }, 'normal'); e[k] += (S.equity(s) - s.base.equity) / N; } });
  console.log(`금리 껐다 켜기: 재산 변화 평균이 같은 5.25% 고정 ${e[0].toFixed(0)}, 넉 달에 한 번만 6% ${e[1].toFixed(0)}`); }
