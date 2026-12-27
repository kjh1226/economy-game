// 여러 방식의 자동 플레이로 난이도 균형을 살펴본다: node test/balance.js
const S = require('../js/sim.js');
const N = 300;
if (process.env.T) Object.assign(S.T, JSON.parse(process.env.T)); // 숫자를 바꿔 시험
const bots = {
  '아무것도 안 함': { card: () => null },
  '모두 거절': { card: () => false },
  '모두 승낙': { card: () => true },
  '모두 승낙+저금리': { card: () => true, rate: () => 2 },
  '모두 거절+고금리': { card: () => false, rate: () => 10 },
  '모두 승낙+고금리': { card: () => true, rate: () => 9 },
  '단서 보고 결정': { card: careful },
  '일자리 노림': { card: (s, c) => c.kind === 'maturity' || (s.vault - c.amount > 1200 && !(c.kind === 'expand' && /한산/.test(c.clueText.join()))), rate: () => 3.5, dep: s => S.active(s, 'rival') ? 4.5 : s.vault < 9000 ? 4 : 2.5 },
  '물가 노림': { card: (s, c) => c.id === 'bakery-oven' || careful(s, c), rate: steer(5), dep: s => S.active(s, 'rival') ? 3.5 : 2 },
  '은행 노림': { card: careful, rate: () => 6.5, dep: s => S.active(s, 'rival') ? 3 : s.vault < 4000 ? 2.5 : 1.5 },
  '균형 잡기': { card: (s, c) => c.id === 'bakery-oven' || careful(s, c), rate: steer(4.8),
    dep: s => S.active(s, 'rival') ? 3.5 : s.vault < 5000 ? 3 : 2 },
};
function steer(mid) { // 줄이 길어지면 값이 오르기 전에 미리 금리를 움직인다
  return s => { const x = s.shops[0], gap = x.price / s.base.price - 1;
    return Math.round(Math.max(3, Math.min(9, mid + (x.ratio - 1.03) * 10 + (gap - 0.02) * 30)) * 2) / 2; };
}
function careful(s, c) {
  if (c.kind === 'maturity') return true;
  if (s.vault - c.amount < 1500) return false;
  if (c.kind === 'resident') return true;
  const t = c.clueText.join(' ');
  if (/한산|밀린 적이 있음/.test(t)) return false;
  return c.kind !== 'rescue';
}
function play(bot, diff, seed) {
  const s = S.newTown(seed); S.startYear(s, diff, ['jobs', 'price', 'bank']);
  while (!s.ended && !s.dead) {
    if (bot.rate) s.loanRate = bot.rate(s);
    if (bot.dep && s.depUnlocked) s.depRate = bot.dep(s);
    S.step(s);
    for (const c of s.cards.slice()) { const a = bot.card(s, c); if (a !== null) S.answer(s, c.id, a); }
  }
  return s;
}
for (const diff of ['easy', 'normal', 'hard']) {
  console.log(`\n[${S.DIFF[diff].name}] 공약별 성공률(%) | 파산 | 평균 일자리, 빵값, 재산 변화, 최저 금고, 손님, 폐업`);
  for (const [name, bot] of Object.entries(bots)) {
    const ok = { jobs: 0, price: 0, bank: 0 }; let all = 0, dead = 0, a = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const s = play(bot, diff, i * 7919 + 13), j = S.judge(s);
      j.result.forEach(r => { if (r.ok) ok[r.id]++; }); if (j.kept === 3) all++; if (s.dead) dead++;
      [j.mean.jobs, j.mean.price * 3000, j.mean.equity - s.base.equity, Math.min(...s.history.map(h => h.vault)), s.visitors, s.shops.filter(x => !x.open).length].forEach((v, k) => a[k] += v / N);
    }
    const p = v => String(Math.round(v / N * 100)).padStart(3);
    console.log(`${name.padEnd(12)}\t일자리${p(ok.jobs)} 물가${p(ok.price)} 은행${p(ok.bank)} 셋다${p(all)} | ${p(dead)} | ${a.map(v => v.toFixed(1)).join(', ')}`);
  }
}
