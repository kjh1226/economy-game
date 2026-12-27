// 손님 카드 15장. 단서는 여기 적지 않고, 가게의 실제 상태에서 만들어낸다(sim.js의 clues).
// kind: expand(확장) | rescue(급한 돈) | resident(주민)
// maxRate: 대출금리가 이보다 높으면 찾아오지 않는다.
(function (root) {
  const CARDS = [
    { id: 'bakery-oven', shop: 'bakery', kind: 'expand', amount: 5000, maxRate: 8, clues: ['customers', 'debt'],
      say: '줄이 너무 길어요. 오븐을 하나 더 놓고 싶어요.', use: '오븐 구입' },
    { id: 'bakery-cart', shop: 'bakery', kind: 'expand', amount: 3000, maxRate: 6, clues: ['customers', 'use'],
      say: '배달 수레를 사면 옆 동네까지 팔 수 있을 것 같아요.', use: '배달 수레 구입' },
    { id: 'diner-table', shop: 'diner', kind: 'expand', amount: 4000, maxRate: 7, clues: ['customers', 'debt'],
      say: '점심때 돌려보내는 손님이 아까워요. 테이블을 늘릴래요.', use: '테이블 추가' },
    { id: 'diner-kitchen', shop: 'diner', kind: 'expand', amount: 5000, maxRate: 5.5, clues: ['debt', 'use'],
      say: '주방을 넓히면 저녁 장사도 할 수 있어요. 이번엔 자신 있어요.', use: '주방 확장' },
    { id: 'tools-storage', shop: 'tools', kind: 'expand', amount: 4000, maxRate: 6.5, clues: ['customers', 'debt'],
      say: '창고를 지으면 물건을 더 들여놓을 수 있습니다.', use: '창고 짓기' },
    { id: 'clothes-machine', shop: 'clothes', kind: 'expand', amount: 3000, maxRate: 7, clues: ['customers', 'use'],
      say: '재봉틀을 들이면 수선 손님도 받을 수 있어요.', use: '재봉틀 구입' },
    { id: 'clothes-season', shop: 'clothes', kind: 'expand', amount: 4000, maxRate: 5.5, clues: ['customers', 'debt'],
      say: '이번 유행은 확실해요. 매장을 넓혀서 크게 가보려고요.', use: '매장 확장' },
    { id: 'flower-wedding', shop: 'flower', kind: 'expand', amount: 3000, maxRate: 6, clues: ['customers', 'debt'],
      say: '결혼식 꽃장식을 시작하면 분명히 잘될 거예요!', use: '작업실 마련' },
    { id: 'bakery-rescue', shop: 'bakery', kind: 'rescue', amount: 3000, maxRate: 10, clues: ['customers', 'debt'],
      say: '재료비가 밀렸어요. 이번만 도와주시면 금방 회복할게요.', use: '밀린 재료비' },
    { id: 'diner-rescue', shop: 'diner', kind: 'rescue', amount: 3000, maxRate: 10, clues: ['customers', 'debt'],
      say: '직원 월급날이 다가오는데 금고가 비었어요.', use: '밀린 월급' },
    { id: 'tools-rescue', shop: 'tools', kind: 'rescue', amount: 3000, maxRate: 10, clues: ['debt', 'promise'],
      say: '30년 지킨 가게입니다. 조금만 버티면 됩니다.', use: '밀린 물건값' },
    { id: 'clothes-rescue', shop: 'clothes', kind: 'rescue', amount: 2000, maxRate: 10, clues: ['customers', 'promise'],
      say: '재고만 팔리면 바로 갚을 수 있어요.', use: '밀린 물건값' },
    { id: 'flower-rescue', shop: 'flower', kind: 'rescue', amount: 3000, maxRate: 10, clues: ['customers', 'debt'],
      say: '이번 고비만 넘기면 괜찮아질 거예요.', use: '밀린 꽃값' },
    { id: 'resident-house', kind: 'resident', what: 'house', amount: 2000, maxRate: 6.5,
      say: '비가 새서 지붕을 고쳐야 해요. 월급에서 꼬박꼬박 갚을게요.', use: '집수리' },
    { id: 'resident-stall', kind: 'resident', what: 'stall', amount: 2000, maxRate: 7,
      say: '일자리가 안 구해져서요. 붕어빵 수레라도 해보려고요.', use: '수레 장사 시작' },
  ];
  if (typeof module !== 'undefined') module.exports = CARDS;
  else root.CARDS = CARDS;
})(this);
