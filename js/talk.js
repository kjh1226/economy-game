// 주민의 말과, 한 해가 무너진 이유. 마을 상태만 보고 지어낸 말은 하지 않는다.
(function (root) {
  const S = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
  const cart = (s, name) => s.resLoans.find(l => l.who === name && l.kind === 'stall'); // 집수리 대출과 헷갈리지 않게
  const priceGap = s => s.shops[0].price / s.base.price - 1;
  const extraRate = s => S.avgLoan(s) - (s.rank >= 2 ? s.baseRate - 3 : 0); // 기준금리만큼 오른 부분을 뺀 금리
  const monthAt = m => `${(m - 1) % 12 + 1}월`;

  // ---- 주민과 대화: [말, '사실|방법'] 목록. 자기 처지를 먼저, 마을 이야기를 나중에 한다 ----
  // "하"는 사실과 방법, "중"은 사실만, "상"은 말만 들려준다(talk)
  function own(s, r) {
    if (r.job === 'stall') {
      const l = cart(s, r.name); if (!l) return [['수레 빚이 없으니 마음이 편해요.', '수레 때문에 갚을 대출이 없습니다.']];
      const v = S.stall(s, l), now = `거리 손님은 평소의 ${Math.round(v.crowd * 100)}%(${S.T.stallNeed * 100}%는 있어야 버팀), 이자는 ${S.pct(v.rate)}(${S.T.stallRate}%까지 감당)입니다.`;
      return [[l.warn ? '다음 달에도 이러면 장사를 접어야 할 것 같아요.' : v.crowd < S.T.stallNeed ? '지나가는 손님이 부쩍 줄었어요. 이러다 큰일 나겠어요.' : v.bad ? '이자 내고 나면 남는 게 없어요.' : '붕어빵 하나 드세요. 아직은 버틸 만해요.', now]];
    }
    if (!r.job) {
      const open = s.shops.some(x => x.open && x.staff < x.slots);
      return [[r.idle > 1 ? `벌써 ${r.idle}개월째 쉬고 있어요. 어디 사람 뽑는 데 없을까요?` : '일자리를 알아보고 있어요. 어디 사람 뽑는 데 없을까요?',
        open ? '빈자리는 있지만 손님이나 가게 돈이 모자라 사람을 못 뽑고 있습니다.|손님을 늘리거나 가게의 빚 부담을 줄여주세요.' : '가게마다 자리가 꽉 찼습니다.|확장 대출을 해주면 자리가 새로 생깁니다.']];
    }
    const x = S.shopOf(s, r.job), floating = x.loans.some(l => l.fix === null), out = [];
    if (x.shadow) out.push([`사장님이 사채를 쓰신 뒤로 ${x.name} 분위기가 무거워요.`, '사채 이자는 마을 밖으로 새어 나가고, 우리 예금도 사채업자에게 빠져나갑니다.|서민 대환대출은 사채를 은행 빚으로 바꿔줍니다.']);
    if (x.tight) out.push([`사장님이 이자 고지서만 들여다보세요. 저 잘리는 거 아니겠죠?`, `${S.josa(x.name, '은', '는')} 이자 때문에 적자입니다. 다음 달에도 그러면 직원을 내보냅니다.|가산금리를 내리면 변동금리 이자가 바로 줄어듭니다.`]);
    else if (x.profit < 0) { const left = Math.max(0, Math.floor(x.cash / -x.profit));
      out.push([`요즘 ${S.josa(x.name, '은', '는')} 버는 것보다 나가는 게 많대요. 저 잘리는 거 아니겠죠?`, `이대로면 ${left ? `약 ${left}개월 뒤` : '곧'} 가게 돈이 바닥납니다.|` + (floating && extraRate(s) > 5.4 ? '변동금리 빚이 있어, 대출금리를 내리면 이자 부담이 바로 줄어듭니다.' : '손님이 늘거나 빚 부담이 줄어야 버팁니다.')]); }
    if (x.ratio > 1.15) out.push(['줄이 너무 길어서 점심 먹을 틈도 없어요.', '손님이 일손보다 많습니다. 오래 가면 값이 오릅니다.|확장 대출로 일손을 늘리거나 금리를 올려 줄을 줄일 수 있습니다.']);
    else if (x.ratio < 0.93) out.push([`오늘 ${S.josa(x.name, '은', '는')} 너무 한가했어요.`, '손님이 일손보다 적습니다. 오래 가면 값이 내리고 직원을 내보낼 수 있습니다.|금리를 내리면 두 달쯤 뒤 손님이 늘어납니다.']);
    if (!out.length) out.push([`${S.josa(x.name, '은', '는')} 바쁘지도 한가하지도 않아요. 딱 좋아요.`, '손님과 일손이 잘 맞습니다. 값도 크게 움직이지 않습니다.']);
    return out;
  }
  function town(s) {
    const out = [], gap = priceGap(s), bread = S.breadPrice(s).toLocaleString('ko-KR'), dry = S.active(s, 'drought'), rate = extraRate(s);
    const past = s.rateHist[s.rateHist.length - 2], felt = S.crowdRate(s), tied = S.tied(s), omen = S.omen(s), next = s.events.find(e => !e.on && !e.done && S.heard(s, e));
    if (next) out.push({ drought: ['옆 마을 밀밭이 바싹 말랐대요.', '다음 달부터 밀가루가 비싸질 수 있습니다.|빵값에 여유를 만들어 두세요.'], festival: ['곧 축제가 열린대요! 벌써 설레요.', '손님이 몰리면 줄과 값이 함께 오릅니다.|빵값이 이미 올랐다면 미리 금리를 올려 여유를 만드세요.'], rival: ['옆 마을 은행이 이자를 더 준다는데요?', '예금이 빠질 수 있습니다.|금고에 현금을 남겨두거나 특판예금을 준비하세요.'] }[next.id]);
    if (s.turn && !s.turn.on && !s.turn.done && s.month >= s.turn.start - 2) out.push({ squeeze: ['다들 현금을 집에 두기 시작했어요.', '곧 예금이 크게 빠질 수 있습니다.|금고에 현금을 넉넉히 두세요.'], hike: ['뉴스에서 금리가 많이 오를 거라네요.', '변동금리로 빌린 가게가 먼저 힘들어집니다.|안심전환은 오르기 전에 쓸수록 좋습니다.'], correction: ['가게 자리 팔겠다는 사람이 부쩍 는 것 같은데...', '권리금이 떨어질 조짐입니다.|권리금 투자 대출은 조심하세요.'] }[s.turn.id]);
    if (omen && omen.heard && omen.dir !== 'flat' && s.month < omen.at + 1) out.push(omen.dir === 'up' ? ['다른 도시 물가가 난리래요. 우리 마을은 조용한데 말이에요.', `${omen.at}월에 기준금리가 오를 수 있습니다.|변동금리 가게가 흔들리니, 위험한 가게는 고정금리로 빌려주거나 가산금리를 내리세요.`]
      : ['다른 도시는 장사가 통 안 된대요.', `${omen.at}월에 기준금리가 내릴 수 있습니다.|고정금리로 빌린 가게는 내린 금리의 혜택을 못 받습니다.`]);
    if (Math.abs(felt - past) >= 0.5) out.push([felt > past ? '이자가 올랐다던데, 거리는 아직 그대로네요?' : '이자가 내렸다던데, 손님은 아직 그대로네요?', `지금 거리의 손님은 두 달 전 금리${tied ? '' : `(${S.pct(past)})`}의 결과입니다. 이번 금리는 ${monthAt(s.month + 2)}쯤 줄에서, 그 뒤 값에서 보입니다.`]);
    if (S.sour(s)) out.push(['다들 은행을 못 믿겠대요. 저도 예금을 찾아야 하나...', `만족한 주민이 ${S.mood(s)}명으로 절반이 안 됩니다. 두 달 이어지면 예금이 빠져나갑니다.|일자리, 빵값, 어려운 가게를 살피세요.`]);
    if (s.vault < 4000) out.push(['요즘 은행에 현금이 없다는 소문이 돌던데, 제 예금은 괜찮은 거죠?', '금고가 비면 은행이 문을 닫습니다.|당분간 새 대출을 줄이고, 예금금리나 정책으로 현금을 모으세요.']);
    if (gap > 0.05) out.push([`빵 하나에 ${bread}원이라니, 장 보기가 무서워요.`, dry ? '흉작으로 재료비가 오른 탓입니다.|금리를 올려도 밀가루 값은 내려가지 않습니다.' : `빵값이 연초보다 ${(gap * 100).toFixed(0)}% 올랐습니다. 손님이 일손보다 많아서입니다.|금리를 올려도 서너 달 뒤에야 값이 움직입니다.`]);
    if (gap < -0.05) out.push(['값은 싸졌는데, 다들 통 지갑을 안 열어요.', '손님이 모자라 값이 내렸습니다.|금리를 내리거나 지역상품권으로 손님을 늘릴 수 있습니다.']);
    if (rate >= 6.5) out.push(['이자가 비싸서 돈 빌릴 엄두가 안 나요.', '금리가 높으면 빌리러 오는 손님과 거리 손님이 함께 줄어듭니다.']);
    if (S.active(s, 'rival') || S.active(s, 'squeeze')) out.push(['저도 예금을 찾을까 고민이에요.', '지금은 예금이 빠지는 때입니다.|예금금리를 올리거나 특판예금으로 붙잡을 수 있습니다.']);
    if (s.rank >= 3 && s.premium > 1.15) out.push(['요즘은 다들 가게 자리만 사두면 돈 번대요.', `권리금이 원래보다 ${Math.round((s.premium - 1) * 100)}% 올랐습니다. 기대만으로 오른 값은 빠르게 꺼집니다.`]);
    if (s.vital < 0.93) out.push(['거리가 좀 낡았죠? 새로 생긴 게 없어요.', '새 투자가 없으면 거리가 낡고 손님이 조금씩 줍니다.|확장 대출이 거리를 되살립니다.']);
    if (s.shops.some(x => !x.open)) out.push(['문 닫은 가게 앞을 지나면 마음이 안 좋아요.', '폐업한 가게가 있으면 거리 전체의 손님이 줄어듭니다.']);
    return out;
  }
  function calm(s) { // 별일이 없을 때도 할 수 있는 이야기
    const jobless = s.residents.filter(r => !r.job).length, busy = s.shops.filter(x => x.open).sort((a, b) => b.ratio - a.ratio)[0], out = [];
    out.push([`우리 마을은 일하는 사람이 ${S.employed(s)}명이래요.`, jobless ? `${jobless}명이 일을 찾고 있습니다. 한 명이 취직하면 그 월급이 다른 가게의 손님이 됩니다.` : '모두 일하고 있습니다. 손님이 더 늘면 일손이 모자라 값이 오르기 쉽습니다.']);
    if (busy) out.push([`요즘은 ${busy.name} 앞이 제일 붐벼요.`, `손님이 일손의 ${Math.round(busy.ratio * 100)}%입니다. 100%보다 많으면 값이 오르고, 적으면 내립니다.`]);
    out.push([`빵 하나에 ${S.breadPrice(s).toLocaleString('ko-KR')}원이면 괜찮죠?`, `연초보다 ${Math.abs(priceGap(s) * 100).toFixed(0)}% ${priceGap(s) < 0 ? '내린' : '오른'} 값입니다.` + (S.tied(s) ? '' : ' 물가 공약은 10~12월 평균으로 따집니다.')]);
    out.push(['은행장님은 예금 받은 돈을 다 어디에 두세요?', `예금은 대부분 대출로 나가고, 금고에는 ${S.money(s.vault)}이 있습니다. 한꺼번에 찾으러 오면 금고만큼만 내줄 수 있습니다.`]);
    return out;
  }
  function talk(s, name, turn) { // turn번째로 말을 걸었을 때
    const r = s.residents.find(r => r.name === name); if (!r) return null;
    // 자기 사정이 급하면 그 말부터, 아니면 주민마다 다른 이야기부터 꺼낸다
    const mine = own(s, r), t = town(s).concat(calm(s)), i = s.residents.indexOf(r), k = i % t.length, rest = t.slice(k).concat(t.slice(0, k)), x = S.shopOf(s, r.job);
    const urgent = !x || x.shadow || x.profit < 0 || ((x.ratio > 1.15 || x.ratio < 0.93) && s.residents.find(o => o.job === r.job) === r), all = urgent ? mine.concat(rest) : rest.concat(mine), [say, both] = all[(turn || 0) % all.length], [fact, way] = both.split('|'), view = S.DIFF[s.difficulty].view;
    return { say, hint: view === 'bar' ? fact + (way ? ' ' + way : '') : view === 'trend' ? fact : '', more: all.length > 1, happy: S.happy(s, r) };
  }
  // ---- 무너진 이유 ----
  // why: 이유, flows: 금고의 큰 흐름, term: 관련 개념, tips: 해볼 만했던 것
  function ruin(s) {
    const b = s.book || {}, g = k => b[k] || 0, squeeze = s.turn && s.turn.id === 'squeeze', rival = s.events.some(e => e.id === 'rival' && (e.on || e.done));
    const rows = [['빌려준 돈', -(s.lentSum || 0)], ['주민 예금', g('dep')], ['이자와 운영비', g('net')], ['은행채 상환', -g('bond')], ['정책 지출', -g('policy')]];
    const start = s.base.vault, rest = start === undefined ? 0 : s.vault - (s.over || 0) - start - g('bondIn') - rows.reduce((a, [, v]) => a + v, 0);
    rows.push(['은행채로 빌린 돈', g('bondIn')], [rest >= 0 ? '돌려받은 돈 등' : '그 밖의 지출', rest]);
    const worst = rows.slice(0, 5).sort((a, c) => a[1] - c[1])[0][0];
    const M = S.money, out = {
      '빌려준 돈': { why: `올해 ${M(s.lentSum || 0)}을 빌려줘 금고에 남은 현금이 모자랐습니다. 빌려준 돈은 은행의 재산이지만, 만기가 오기 전에는 꺼내 쓸 수 없습니다.` + (g('dep') < -1000 ? ` 거기에 예금 ${M(-g('dep'))}까지 빠져나갔습니다.` : ''), term: 'liquidity',
        tips: ['금고에 3,000만 원쯤 남겨두고, 큰 대출은 절반만 빌려주거나 거절해 보세요.', '만기가 온 대출을 연장하지 않으면 현금이 돌아옵니다.', '급할 때는 긴급 은행채가 바로 현금을 채워줍니다.'] },
      '주민 예금': { why: `예금 ${M(-g('dep'))}이 빠져나갔습니다. ` + (g('angry') * 2 > -g('dep') ? '일이 없거나 형편이 어려운 주민이 절반을 넘어 은행을 믿지 못했습니다.' : squeeze ? '돈줄이 말라 모두 현금을 찾았습니다.' : rival ? '옆 마을 은행이 이자를 더 줬습니다.' : s.shops.some(x => x.shadow) ? '사채업자가 이자를 더 주겠다며 예금을 끌어갔습니다.' : '예금금리가 낮아 돈을 맡길 이유가 줄었습니다.'), term: 'liquidity',
        tips: [g('angry') * 2 > -g('dep') ? '민심이 절반 아래로 내려가면 한 달 안에 일자리를 늘리거나 어려운 가게를 도우세요. 예금금리로는 붙잡을 수 없습니다.' : '예금금리는 천천히 효과가 나니, 빠지기 전에 올리세요.', '특판예금은 예금이 빠지기 시작할 때 가장 쓸모가 큽니다.', '예금이 줄 것 같으면 새 대출을 미루고 현금을 남겨두세요.'] },
      '이자와 운영비': { why: `받은 이자보다 나간 돈이 많아 ${M(-g('net'))}을 잃었습니다. 예금이자와 은행 운영비가 대출이자를 넘었습니다.`, term: g('net') < 0 ? 'reverse' : 'margin',
        tips: ['예금금리를 낮추거나 대출금리를 올려 차이를 벌리세요.', '예금만 많고 빌려준 돈이 적으면 이자를 낼수록 손해입니다.'] },
      '은행채 상환': { why: `은행채 ${M(g('bond'))}을 갚는 동안 현금이 말랐습니다. 빌린 돈은 여섯 달 뒤부터 매달 나갑니다.`, term: 'liquidity', tips: ['은행채를 쓰면 갚을 달의 현금을 미리 남겨두세요.'] },
      '정책 지출': { why: `정책에 ${M(g('policy'))}을 쓰느라 금고가 비었습니다.` + (g('swap') ? ` 그중 ${M(g('swap'))}은 가게의 사채를 대신 갚은 돈입니다.` : ''), term: 'liquidity', tips: ['서민 대환대출은 사채를 쓰는 가게마다 1,500만 원이 나갑니다. 금고에 여유가 있을 때 쓰세요.'] },
    }[worst];
    if (s.over >= 1) out.why += ` 마지막 달에는 ${M(s.over)}이 모자랐습니다.`;
    return Object.assign(out, { title: '무너진 이유', flows: start === undefined ? [] : [['연초 금고', start]].concat(rows.filter(([, v]) => Math.abs(v) >= 50)) });
  }
  function missed(s, id, m) { // 지키지 못한 공약 하나의 이유. m은 10~12월 평균
    const b = s.book || {}, g = k => b[k] || 0, shut = s.shops.filter(x => !x.open).map(x => x.name), dry = s.shops[0].costUp > 0.02; // 연말까지 값에 남아 있는 재료비
    if (id === 'price') {
      const up = m.price > s.base.price;
      if (!m.breadOpen) return { why: '빵집이 문을 닫아 빵값을 지킬 수 없었습니다.', term: 'default', tips: ['빵집이 적자일 때 급한 대출이나 서민 대환대출로 버티게 도와주세요.'] };
      if (!up) return { why: '손님이 일손보다 적은 달이 이어져 빵값이 내렸습니다.', term: 'lag', tips: ['빵집 앞 줄이 사라지면 바로 금리를 내리세요. 줄은 두 달 뒤, 값은 서너 달 뒤에 움직입니다.', '지역상품권은 금리보다 빨리 손님을 늘립니다.'] };
      return dry ? { why: '흉작으로 재료비가 오른 데다 이미 오른 값이 겹쳐 10%를 넘었습니다.', term: 'cost', tips: ['재료비는 금리로 막을 수 없습니다. 흉작 전에 줄을 줄여 값에 여유를 만들어 두세요.'] }
        : { why: '빵집에 손님이 일손보다 많은 달이 이어져 값이 계속 올랐습니다.', term: 'inflation', tips: ['줄이 길어지기 시작할 때 금리를 올리세요. 값이 오른 뒤에는 이미 늦습니다.', '빵집에 확장 대출을 해주면 일손이 늘어 줄이 짧아집니다.', '설비 지원금은 가장 붐비는 가게의 줄을 바로 줄여줍니다.'] };
    }
    if (id === 'steady') {
      const l = s.shaken || [], byRate = s.bankPlan && l.some(e => s.bankPlan.some((d, i) => d > 0 && e.m >= 4 + i * 3 && e.m <= 7 + i * 3));
      return { why: `${l.slice(0, 3).map(e => `${e.m}월 ${e.shop} ${e.what}`).join(', ')}${l.length > 3 ? ` 등 ${l.length}번` : ''}.` + (byRate ? ' 기준금리가 오른 뒤 변동금리 가게의 부담이 커졌습니다.' : ' 가게가 번 돈으로 이자를 감당하지 못했습니다.'), term: byRate ? 'fixed' : 'default',
        tips: ['금리가 오를 것 같으면, 버티기 어려운 가게는 만기 때 고정금리로 바꿔주세요.', '이자 때문에 적자라는 소식이 오면 한 달 안에 가산금리를 내리세요.', '안심전환은 변동금리 빚을 한꺼번에 고정으로 바꿉니다.'] };
    }
    if (id === 'jobs') {
      if (shut.length) return { why: `${S.josa(shut.join(', '), '이', '가')} 문을 닫아 일자리가 사라졌습니다.`, term: 'default', tips: ['가게가 적자일 때 창문 안 직원에게 말을 걸면 남은 시간을 알 수 있습니다.', '서민 대환대출은 어려운 가게의 숨통을 틔워줍니다.'] };
      if (s.shops.some(x => x.open && x.staff < x.slots) || s.shops.filter(x => x.ratio < 0.95).length >= 3) return { why: '손님이 모자라 가게들이 사람을 뽑지 못했습니다.', term: 'multiplier', tips: ['금리를 내리면 두 달쯤 뒤 손님이 늘어납니다.', '일하는 주민이 늘면 그 월급이 다시 다른 가게의 손님이 됩니다.'] };
      return { why: `가게마다 자리가 꽉 차 더 뽑을 수 없었습니다. 올해 새 대출은 ${s.lent}건이었습니다.`, term: 'multiplier', tips: ['확장 대출 하나가 일자리 하나를 만듭니다.', '금리가 높으면 빌리러 오는 가게가 줄어듭니다.'] };
    }
    const net = g('net'), paid = g('policy') - g('swap'), earned = net > 0 ? ` 이자로 ${S.money(net)}을 벌었지만 메우지 못했습니다.` : '';
    if (s.news.some(n => n.y === s.year && /투기 대출이 부실/.test(n.text))) return { why: `권리금이 꺼져 투기 대출을 떼였습니다. 올해 돌려받지 못한 돈은 모두 ${S.money(g('loss'))}입니다.${earned}`, term: 'bubble', tips: ['투기 대출은 만기가 1년입니다. 내년 봄부터 기준금리가 오를 것 같으면 가을 이후에는 빌려주지 마세요.', '만기가 왔을 때 권리금이 높으면 모두 돌려받으세요. 점포를 팔아 깔끔하게 갚습니다.'] };
    if (g('loss') > 0 && g('loss') >= Math.max(-net, paid)) return { why: `빌려준 돈 ${S.money(g('loss'))}을 돌려받지 못했습니다.${earned}`, term: 'default', tips: ['단서에 "빠듯함"이나 "밀린 적"이 있으면 담보를 잡거나 거절하세요.', '위험한 가게가 많으면 신용보증을 먼저 켜두세요.'] };
    if (m.equity >= s.base.equity) return { why: `재산이 ${S.money(m.equity - s.base.equity)} 늘었지만 목표인 ${S.money(s.base.equity * S.bankGoal(s))}에는 모자랐습니다.`, term: 'margin', tips: ['예금금리와 대출금리의 차이를 조금 더 벌리세요.', '권리금 투기 대출은 수수료가 크지만 위험합니다. 인상기가 멀리 있을 때만 받아보세요.'] };
    if (paid > 0 && paid >= -net) return { why: `정책 비용으로 ${S.money(paid)}을 썼습니다.${earned}`, term: 'margin', tips: ['지역상품권과 신용보증은 한 번에 50만 원, 설비 지원금은 100만 원이 듭니다. 이자 수입이 적은 해에는 부담이 됩니다.', '예금금리와 대출금리의 차이를 조금 벌리면 정책 비용을 메울 수 있습니다.'] };
    if (net >= 0) return { why: '한 해 전체로는 이자가 남았지만, 10~12월 평균 재산은 연초보다 적었습니다.', term: 'margin', tips: ['공약은 10~12월 평균으로 따집니다. 가을 전에 이자 수입을 늘려두세요.'] };
    return { why: `받은 이자보다 예금이자와 운영비가 ${S.money(-net)} 더 많았습니다.`, term: 'margin', tips: ['예금금리와 대출금리의 차이를 벌리세요.', '빌려준 돈이 적으면 이자 수입도 적습니다.'] };
  }
  function autopsy(s, j) {
    if (s.dead) return [ruin(s)];
    const out = j.result.filter(r => !r.ok).map(r => Object.assign(missed(s, r.id, j.mean), { title: `${S.PLEDGES[r.id].name}, 왜 못 지켰을까`, flows: [] }));
    if (!j.worked) out.push({ title: '본업을 못 채운 이유', why: `새 대출이 ${s.lent}건이었습니다. ${S.T.minLoans}건은 되어야 별을 받습니다.`, term: 'margin', tips: ['금리가 높으면 손님이 덜 옵니다. 5% 안팎에서 더 자주 찾아옵니다.'], flows: [] });
    return out;
  }
  const api = { talk, autopsy };
  if (typeof module !== 'undefined') module.exports = api; else root.Talk = api;
})(this);
