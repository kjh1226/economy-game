// 연말 《마을경제신문》 호외. 그해에 실제로 일어난 일 중 가장 큰 것을 머리기사로 뽑고, 닮은 현실 사건을 붙인다.
(function (root) {
  const S = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
  function paper(s) {
    const h = s.history, first = h[0], last = h[h.length - 1], gap = last.price / s.base.price - 1, avgRate = h.reduce((a, x) => a + x.loanRate, 0) / h.length;
    const closed = last.shops.filter(x => !x.open).map(x => x.name), t = s.turn && s.turn.id, jobs = last.jobs, goal = S.jobsGoal(s), said = k => s.news.some(n => n.y === s.year && k.test(n.text));
    const P = (head, body, real) => ({ head, body, real });
    if (s.dead) return P('마을 은행, 금고 바닥나 문 닫아', `장부에는 빌려준 돈이 ${S.money(last.loans)}이나 있었지만, 당장 내줄 현금이 없었다.`,
      '2023년 미국 실리콘밸리은행은 금리가 올라 가진 채권의 값이 떨어진 상태에서 예금이 한꺼번에 빠져나가자, 며칠 만에 문을 닫았습니다.');
    if (said(/권리금이 꺼져/)) return P('권리금 거품 꺼졌다… 투기 대출 부실', '오를 거라는 기대로 빌린 돈이 값이 떨어지자 그대로 빚으로 남았다.',
      '1990년대 초 일본에서도 부동산값이 꺾이자 담보를 믿고 빌려준 은행들이 오랫동안 부실에 시달렸습니다.');
    const rose = S.tied(s) && last.baseRate - first.baseRate, shook = (s.shaken || []).length;
    if (rose < 0 && !shook) return P(`기준금리 ${S.pct(last.baseRate)}까지 내려… 가게들 한숨 돌려`, '나라 경기가 식자 중앙은행이 금리를 내렸고, 변동금리로 빌린 가게의 이자가 함께 줄었다.',
      '2020년 봄 한국은행은 코로나19로 경기가 얼어붙자 기준금리를 1.25%에서 0.5%까지 내렸습니다.');
    if (t === 'hike' || rose > 0) return P(shook && !closed.length ? '금리 인상에 직원 내보낸 가게 속출' : closed.length ? `금리 인상에 ${closed.join(', ')} 문 닫아` : '금리 인상의 파도, 마을이 버텨냈다', `기준금리가 ${S.pct(s.baseRate)}까지 움직이는 동안 변동금리로 빌린 가게의 이자 부담이 커졌다.`,
      '한국은행은 2021년 8월부터 2023년 1월까지 기준금리를 0.5%에서 3.5%로 올렸고, 변동금리 대출을 받은 사람들의 이자가 크게 늘었습니다.');
    if (t === 'squeeze') return P('돈줄 마른 여름, 은행 창구에 긴 줄', `예금을 찾는 사람이 몰리며 금고가 한때 ${S.money(Math.min(...h.map(x => x.vault)))}까지 줄었다.`,
      '2008년 세계 금융위기 때는 은행끼리도 돈을 빌려주지 않아, 멀쩡한 회사까지 자금난을 겪었습니다.');
    if (last.shadows) return P('은행 문턱 높자 골목에 "급전" 전단지', '거절당한 가게가 비싼 사채를 쓰면서 거리의 씀씀이가 함께 줄었다.',
      '금융회사가 대출을 갑자기 줄이는 현상을 신용경색이라고 합니다. 형편이 어려운 사람부터 비싼 돈으로 밀려납니다.');
    if (closed.length) return P(`${closed.join(', ')} 폐업… 거리가 썰렁해졌다`, S.shopOf(s, s.shops.find(x => !x.open).id).why.staff,
      '가게 하나가 문을 닫으면 직원의 소비가 줄고 옆 가게 매출도 줄어듭니다. 불황이 번지는 방식이 이렇습니다.');
    if (gap > 0.1 && s.events.some(e => e.id === 'drought' && (e.on || e.done))) return P(`흉작에 빵값 ${last.bread.toLocaleString('ko-KR')}원, 장바구니 비상`, '재료비가 오르자 손님이 늘지 않아도 값이 뛰었다.',
      '1970년대 석유 파동 때는 기름값이 오르자 거의 모든 물건값이 함께 올랐습니다.');
    if (gap > 0.1) return P(`호황의 그늘, 빵값 ${last.bread.toLocaleString('ko-KR')}원`, `가게 앞 줄이 길어지는 동안 값도 연초보다 ${(gap * 100).toFixed(0)}% 올랐다.`,
      '2021~2022년 여러 나라에서 풀린 돈과 살아난 소비에 공급 차질이 겹쳐 물가가 크게 올랐습니다.');
    if (gap < -0.08) return P('값은 싸졌는데 손님이 없다', `빵값이 연초보다 ${(-gap * 100).toFixed(0)}% 내렸다. 반가운 소식 같지만 거리는 조용하다.`,
      '일본은 1990년대 후반부터 오랫동안 물가가 내리거나 제자리였고, 소비와 월급도 함께 움츠러들었습니다.');
    if (jobs < goal) return P('조용한 한 해, 공원에는 빈 시간이 길다', `일하는 주민은 ${jobs}명. 올해 새 대출은 ${s.lent}건이었다.`,
      '빌려주지 않는 은행은 안전해 보이지만, 가게가 크지 못해 일자리도 늘지 않습니다.');
    return P(`주민 ${jobs}명이 일한다… 빵값도 제자리`, `새 대출 ${s.lent}건이 가게를 키웠고, 평균 대출금리는 ${avgRate.toFixed(1)}%였다.`,
      '1990년대 후반 미국은 일자리가 늘면서도 물가가 안정된 시기를 보냈습니다. 뜨겁지도 차갑지도 않다는 뜻으로 골디락스 경제라고 부릅니다.');
  }
  if (typeof module !== 'undefined') module.exports = paper; else root.paper = paper;
})(this);
