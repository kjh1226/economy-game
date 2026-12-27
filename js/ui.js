// 네모와 글자로 된 화면. 계산은 모두 sim.js가 한다.
(function () {
  const S = window.Sim, app = document.getElementById('app');
  const WEEK_MS = 7500; // 한 달 약 30초
  let s, speed = 1, clock = 0, snaps = {}, rewinds = 0, ghost = null, reason = null, view = 'title', result = null, msg = '';

  // h('div', {class:'x', onclick:f}, 자식...) 형태로 요소를 만든다
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v);
    }
    e.append(...kids.flat(3).filter(k => k !== null && k !== undefined && k !== false));
    return e;
  }
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);
  const starText = n => '★'.repeat(n) + '☆'.repeat(S.T.starsToPromote - n);
  const show = (...kids) => app.replaceChildren(...kids);

  // ---- 시작 화면 ----------------------------------------------------------
  function title() {
    view = 'title';
    show(h('div', { class: 'narrow' },
      h('div', {}, h('h1', {}, '마을 은행장'), h('p', {}, '작은 마을에 하나뿐인 은행을 맡았습니다. 금리를 정하고, 찾아온 손님에게 돈을 빌려줄지 결정하세요.')),
      h('div', { class: 'box' }, h('ul', {},
        h('li', {}, '한 달은 약 30초입니다. 언제든 멈출 수 있습니다.'),
        h('li', {}, '금리를 바꾸면 효과는 몇 달 뒤에 나타납니다. 가게 앞 줄을 보고 미리 움직이세요.'),
        h('li', {}, '가게의 줄, 가격표, 직원을 누르면 왜 변했는지 알려줍니다.'),
        h('li', {}, '금고 돈이 0원이 되면 은행은 문을 닫습니다.'))),
      h('div', {}, h('button', { class: 'main', onclick: () => { s = S.newTown(newSeed()); setup(); } }, '은행 맡기'))));
  }

  // ---- 난이도와 공약 --------------------------------------------------------
  function setup() {
    view = 'setup';
    let diff = 'easy', picked = [];
    const box = h('div', { class: 'narrow' });
    const eventText = { easy: '돌발 이벤트 1번, 되감기 무제한, 손님이 오면 시간이 멈춤', normal: '돌발 이벤트 2번, 되감기 3번', hard: '돌발 이벤트 3번, 소문으로만 예고, 되감기 1번' };
    function draw(focusId) {
      const need = S.DIFF[diff].pledges; if (diff === 'hard') picked = Object.keys(S.PLEDGES);
      const err = S.checkPledgeChoice(s, diff, picked);
      box.replaceChildren(
        h('div', {}, h('h1', {}, `${s.year}년 차 준비`), h('p', {}, `신뢰 별 ${starText(s.stars)} · 별 3개를 모으면 승진합니다.`)),
        h('fieldset', {}, h('legend', {}, '난이도'), Object.entries(S.DIFF).map(([id, d]) => h('label', { class: 'pick' },
          h('input', { type: 'radio', name: 'diff', id: 'd-' + id, checked: id === diff, onchange: () => { diff = id; picked = []; draw('d-' + id); } }),
          h('span', {}, h('b', {}, `${d.name} · 성공하면 별 ${d.stars}개`), h('br'), h('span', { class: 'dim' }, `공약 ${d.pledges}개, ${eventText[id]}`))))),
        h('fieldset', {}, h('legend', {}, `지킬 공약 ${need}개`), Object.entries(S.PLEDGES).map(([id, p]) => h('label', { class: 'pick' },
          h('input', { type: need === 1 ? 'radio' : 'checkbox', name: 'pledge', id: 'p-' + id, checked: picked.includes(id), disabled: diff === 'hard' || (need > 1 && picked.length >= need && !picked.includes(id)),
            onchange: e => { picked = need === 1 ? [id] : e.target.checked ? [...picked, id] : picked.filter(x => x !== id); draw('p-' + id); } }),
          h('span', {}, h('b', {}, p.name + (s.lastPledges.includes(id) ? ' (작년 공약)' : '')), h('br'), h('span', { class: 'dim' }, p.rule))))),
        h('p', { class: 'dim' }, '10~12월 평균으로 판정합니다.'),
        h('div', { class: 'row' }, h('button', { class: 'main', disabled: !!err, onclick: () => begin(diff, picked) }, '1년 시작'), err && h('span', { class: 'dim' }, err)));
      if (focusId) document.getElementById(focusId)?.focus();
    }
    show(box); draw();
  }
  function begin(diff, pledges) {
    const start = S.clone(s);
    S.startYear(s, diff, pledges);
    snaps = { start, 1: S.clone(s) }; rewinds = 0; ghost = null; reason = null; play();
  }
  function retry() { // 그해를 처음부터: 이벤트가 새로 뽑힌다
    const { difficulty, pledges } = s;
    s = S.clone(snaps.start); s.seed = newSeed(); begin(difficulty, pledges);
  }
  const rewindsLeft = () => S.DIFF[s.difficulty].rewinds - rewinds;
  function rewind(month) {
    if (rewindsLeft() <= 0 || !snaps[month]) return;
    ghost = { history: S.clone(s.history), from: month };
    s = S.clone(snaps[month]); rewinds++; reason = null;
    for (const k of Object.keys(snaps)) if (+k > month) delete snaps[k];
    play();
  }

  // ---- 놀이 화면 -----------------------------------------------------------
  const el = {};
  function play() {
    view = 'play'; speed = 0; clock = 0; msg = '';
    for (const k of ['top', 'policy', 'money', 'pledges', 'sign', 'street', 'reason', 'park', 'cards', 'ghost', 'news', 'rewind']) el[k] = h('div', { id: k });
    el.news.className = 'box'; el.reason.className = 'dim'; el.cards.setAttribute('aria-live', 'polite');
    buildTop(); buildPolicy();
    show(el.top, h('div', { class: 'cols' },
      h('div', { class: 'stack' }, el.policy, el.money, el.pledges, el.rewind),
      h('div', { class: 'stack town' }, el.sign, h('div', { class: 'box stack' }, el.street, el.reason, el.park), el.cards, el.ghost, el.news)));
    draw();
  }
  function buildTop() {
    el.top.className = 'top';
    el.date = h('strong'); el.fill = h('i'); el.state = h('span', { class: 'dim', role: 'status' });
    el.speeds = [[0, '멈춤'], [1, '보통'], [2, '2배']].map(([v, t]) => h('button', { onclick: () => { speed = v; drawTop(); }, 'data-v': String(v) }, t));
    el.stars = h('span', { title: '신뢰 별' });
    el.top.replaceChildren(el.date, h('div', { class: 'bar' }, el.fill), h('div', { class: 'row' }, el.speeds), el.stars, el.state);
  }
  const waiting = () => s.difficulty === 'easy' && s.cards.length > 0;
  function drawTop() {
    el.date.textContent = `${s.year}년 차 ${s.month}월`;
    el.speeds.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === speed)));
    el.stars.textContent = `별 ${starText(s.stars)}`;
    el.state.textContent = speed === 0 ? '멈춰 있습니다. "보통"을 누르면 시간이 흐릅니다.' : waiting() ? '손님이 기다려서 시간이 멈췄습니다.' : '';
    el.fill.style.width = `${(s.week + clock / WEEK_MS) * 25}%`;
  }
  function buildPolicy() { // 슬라이더는 드래그 중 사라지면 안 되므로 한 번만 만든다
    const slider = (id, name, key, min, max, hint) => {
      const out = h('b', {}, s[key].toFixed(1) + '%');
      return h('div', {}, h('label', { for: id }, `${name} `, out),
        h('input', { type: 'range', id, min: String(min), max: String(max), step: '0.5', value: String(s[key]), oninput: e => { s[key] = +e.target.value; out.textContent = s[key].toFixed(1) + '%'; drawMoney(); } }),
        h('p', { class: 'dim' }, hint));
    };
    el.policy.className = 'box'; el.depShown = s.depUnlocked;
    el.policy.replaceChildren(h('h2', {}, '금리'),
      slider('loan', '대출금리', 'loanRate', S.T.loanMin, S.T.loanMax, '내리면 빌리러 오는 사람이 늘고, 올리면 빚 있는 가게가 힘들어집니다.'),
      s.depUnlocked ? slider('dep', '예금금리', 'depRate', S.T.depMin, S.T.depMax, '올리면 예금이 들어오고, 이자로 나가는 돈도 늘어납니다.')
        : h('p', { class: 'dim' }, '예금금리: 레벨 2에서 열립니다.'));
  }
  function drawMoney() {
    const eq = S.equity(s), diff = eq - s.base.equity, L = S.loansTotal(s);
    const row = (a, b, c) => [h('dt', {}, a), h('dd', { class: c }, b)];
    el.money.className = 'box';
    el.money.replaceChildren(h('h2', {}, '은행의 돈'), h('dl', { class: 'nums' },
      row('금고 돈', S.money(s.vault), s.vault < 3000 ? 'bad' : null), row('빌려준 돈', S.money(L)), row('주민 예금', S.money(s.deposits)),
      row('은행 재산', S.money(eq)), row('연초보다', (diff >= 0 ? '+' : '') + S.money(diff), diff >= 0 ? 'good' : 'bad'),
      row('받을 이자(월)', S.money(L * s.loanRate / 1200)), row('줄 이자(월)', S.money(s.deposits * s.depRate / 1200))));
  }
  function drawPledges() {
    const m = S.metrics(s), now = { jobs: `${m.jobs}명 일함`, price: `빵값 ${m.bread.toLocaleString('ko-KR')}원 (${((m.price / s.base.price - 1) * 100).toFixed(1)}%)`, bank: `연초보다 ${S.money(m.equity - s.base.equity)}` };
    el.pledges.className = 'box';
    el.pledges.replaceChildren(h('h2', {}, `공약 (난이도 ${S.DIFF[s.difficulty].name})`), h('ul', { class: 'pledges' }, s.pledges.map(p => {
      const ok = S.meets(s, p, m);
      return h('li', {}, h('b', { class: ok ? 'good' : 'bad' }, ok ? '지키는 중 ' : '기준 밖 '), S.PLEDGES[p].name, h('div', { class: 'dim' }, `${S.PLEDGES[p].rule} · 지금 ${now[p]}`));
    })));
  }
  function drawStreet() {
    const why = (x, k, label) => () => { reason = { shop: x.id, k, label }; drawReason(); };
    el.street.className = 'street';
    el.street.replaceChildren(...s.shops.map(x => {
      if (!x.open) return h('div', { class: 'shop closed' }, h('b', {}, x.name), '문 닫음', h('button', { onclick: why(x, 'staff', '폐업') }, '왜?'));
      const n = Math.max(0, Math.min(10, Math.round((x.ratio - 0.9) * 22)));
      return h('div', { class: 'shop' }, h('b', {}, x.name),
        h('button', { class: 'price', onclick: why(x, 'price', '가격') }, `${(Math.round(x.price0 * x.price / 50) * 50).toLocaleString('ko-KR')}원`),
        h('button', { onclick: why(x, 'staff', '직원'), 'aria-label': `${x.name} 직원 ${x.staff}명, 이유 보기` }, h('span', { class: 'dim' }, `직원 ${x.staff}명`),
          h('div', { class: 'people' }, s.residents.filter(r => r.job === x.id).map(r => h('span', { class: 'person' }, r.name)))),
        h('button', { onclick: why(x, 'queue', '손님'), 'aria-label': `${x.name} 앞 줄 ${n}명, 이유 보기` }, h('span', { class: 'dim' }, n ? `줄 ${n}명` : '한산함'), h('div', { class: 'queue' }, Array.from({ length: n }, () => h('i')))));
    }));
    const idle = s.residents.filter(r => !r.job), stall = s.residents.filter(r => r.job === 'stall');
    el.park.replaceChildren(h('b', {}, `공원 (일이 없는 주민 ${idle.length}명)`), h('div', { class: 'people' }, idle.map(r => h('span', { class: 'person idle' }, r.name))),
      stall.length ? h('div', {}, h('b', {}, '붕어빵 수레 '), stall.map(r => h('span', { class: 'person' }, r.name))) : '');
  }
  function drawReason() {
    const x = reason && S.shopOf(s, reason.shop);
    el.reason.textContent = x ? `${x.name} ${reason.label}: ${x.why[reason.k]}` : '가격표, 직원, 줄을 누르면 이유가 나옵니다.';
  }
  function drawCards() {
    el.cards.className = s.cards.length ? 'cards' : '';
    el.cards.replaceChildren(...s.cards.map(c => {
      const who = c.shop ? S.shopOf(s, c.shop).name + ' 주인' : `주민 ${c.who}`, due = c.kind === 'maturity', poor = !due && s.vault <= c.amount;
      const act = yes => () => { const r = S.answer(s, c.id, yes); msg = r.why || ''; draw(); };
      return h('section', { class: 'card' }, h('b', {}, `${who} · ${S.money(c.amount)}${due ? ' 만기' : ''}`), h('blockquote', {}, `"${c.say}"`),
        h('ul', {}, c.clueText.map(t => h('li', {}, t))), h('p', { class: 'dim' }, S.promise(s, c)),
        h('div', { class: 'row' }, h('button', { class: 'main', disabled: poor, onclick: act(true) }, due ? '1년 연장' : '승낙'), h('button', { onclick: act(false) }, due ? '돌려받기' : '거절'),
          poor && h('span', { class: 'bad' }, '금고 돈이 모자랍니다.')));
    }));
  }
  function drawSign() {
    const on = s.events.filter(e => e.on), said = s.news.filter(n => n.kind === 'event' && n.y === s.year && n.m === s.month).pop();
    const text = on.length ? '진행 중: ' + on.map(e => S.EVENTS[e.id].name).join(', ') : said ? said.text : '';
    el.sign.className = text ? 'sign' : ''; if (el.sign.textContent !== text) el.sign.textContent = text;
  }
  function drawNews() {
    const top = el.news.querySelector('ul')?.scrollTop || 0;
    const list = h('ul', { class: 'news', tabindex: '0', 'aria-label': '마을 소식' }, s.news.slice(-60).reverse().map(n => h('li', { class: n.kind }, h('span', { class: 'dim' }, `${n.y}년 ${n.m}월 `), n.text)));
    el.news.replaceChildren(h('h2', {}, '마을 소식'), list); list.scrollTop = top;
  }
  function compare(old, now) {
    const cell = m => m ? m.shops.map(x => x.open ? `${x.name} ${x.staff}명` : `${x.name} 폐업`).join(', ') : '-';
    const rows = [['일하는 주민', m => `${m.jobs}명`], ['빵값', m => `${m.bread.toLocaleString('ko-KR')}원`], ['금고 돈', m => S.money(m.vault)], ['은행 재산', m => S.money(m.equity)], ['대출금리', m => `${m.loanRate}%`], ['예금금리', m => `${m.depRate}%`]];
    return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '되감기 전'), h('th', {}, '지금'))),
      h('tbody', {}, rows.map(([n, f]) => h('tr', {}, h('th', {}, n), h('td', {}, old ? f(old) : '-'), h('td', {}, f(now)))),
        h('tr', {}, h('th', {}, '가게 직원'), h('td', {}, cell(old)), h('td', {}, cell(now)))));
  }
  function drawGhost() {
    if (!ghost) { el.ghost.className = ''; el.ghost.replaceChildren(); return; }
    const last = s.history[s.history.length - 1]; el.ghost.className = 'box';
    if (!last || last.month < ghost.from) { el.ghost.replaceChildren(h('h2', {}, '두 마을 비교'), h('p', { class: 'dim' }, `${ghost.from}월이 끝나면 되감기 전 마을과 비교해 보여줍니다.`)); return; }
    el.ghost.replaceChildren(h('h2', {}, `두 마을 비교 (${last.month}월 말)`), compare(ghost.history.find(x => x.month === last.month), last));
  }
  function rewindControl(def) {
    const left = rewindsLeft(), months = Object.keys(snaps).filter(k => k !== 'start').map(Number);
    if (!months.length) return h('span');
    const sel = h('select', { 'aria-label': '돌아갈 달' }, months.map(m => h('option', { value: String(m) }, `${m}월 초`)));
    sel.value = String(def && months.includes(def) ? def : months[months.length - 1]);
    return h('div', { class: 'row' }, sel, h('button', { disabled: left <= 0, onclick: () => rewind(+sel.value) }, '되감기'), h('span', { class: 'dim' }, left === Infinity ? '무제한' : `${left}번 남음`));
  }
  function drawRewind() {
    const key = `${s.month}/${rewinds}`; if (el.rewind.dataset.key === key) return; // 고르는 중에 바뀌지 않게
    el.rewind.dataset.key = key; el.rewind.className = 'box';
    el.rewind.replaceChildren(h('h2', {}, '되감기'), rewindControl());
  }
  function draw() {
    if (el.depShown !== s.depUnlocked) buildPolicy();
    drawTop(); drawMoney(); drawPledges(); drawSign(); drawStreet(); drawReason(); drawCards(); drawGhost(); drawNews(); drawRewind();
    if (msg) { el.state.textContent = msg; msg = ''; }
  }

  // ---- 한 해의 결과 ----------------------------------------------------------
  function finish() {
    view = 'result'; result = S.judge(s);
    const j = result, name = S.DIFF[s.difficulty].name;
    const mean = { jobs: `평균 ${j.mean.jobs.toFixed(1)}명`, price: `평균 ${(j.mean.price / s.base.price * 100 - 100).toFixed(1)}% 변화`, bank: `평균 ${S.money(j.mean.equity - s.base.equity)} 변화` };
    const heading = s.dead ? '은행이 문을 닫았습니다' : j.promoted ? '승진했습니다' : j.stars ? '1년을 잘 마쳤습니다' : '공약을 지키지 못했습니다';
    show(h('div', { class: 'narrow' }, h('h1', { tabindex: '-1' }, heading),
      h('p', {}, `난이도 ${name} · 이번에 얻은 별 ${j.stars}개 · 모은 별 ${starText(j.total)}`),
      h('div', { class: 'box' }, h('ul', { class: 'pledges' }, j.result.map(r => h('li', {}, h('b', { class: r.ok ? 'good' : 'bad' }, r.ok ? '지킴 ' : '못 지킴 '), S.PLEDGES[r.id].name, h('div', { class: 'dim' }, s.dead ? '은행이 문을 닫으면 공약은 모두 실패합니다.' : `${S.PLEDGES[r.id].rule} · ${mean[r.id]}`))))),
      j.broke && h('div', { class: 'box' }, h('p', {}, h('b', {}, `${j.broke}월부터 무너지기 시작했습니다.`)), h('p', { class: 'dim' }, '금리의 효과는 늦게 나타나므로, 그보다 몇 달 앞으로 돌아가 보는 것도 좋습니다.'),
        h('ul', {}, s.news.filter(n => n.y === s.year && n.m === j.broke && n.kind !== 'term').slice(-5).map(n => h('li', {}, n.text))), rewindControl(j.broke)),
      ghost && ghost.history.some(x => x.month === s.history[s.history.length - 1].month) ? h('div', { class: 'box' }, h('h2', {}, '두 마을 비교 (마지막 달)'), compare(ghost.history.find(x => x.month === s.history[s.history.length - 1].month), s.history[s.history.length - 1])) : null,
      j.promoted ? h('p', {}, '별 3개를 모아 도시 은행장으로 승진했습니다. 첫 버전은 여기까지입니다.') : null,
      h('div', { class: 'row' },
        j.promoted ? h('button', { class: 'main', onclick: title }, '새 마을에서 한 판 더')
          : j.stars ? h('button', { class: 'main', onclick: () => { S.finishYear(s); setup(); } }, '다음 해로') : null,
        !j.promoted && h('button', { class: j.stars ? null : 'main', onclick: retry }, '이 해를 처음부터 다시'))));
    app.querySelector('h1').focus();
  }

  // ---- 시간 ---------------------------------------------------------------
  let last = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(250, now - last); last = now;
    if (view !== 'play' || speed === 0 || waiting() || document.hidden) return;
    clock += dt * speed;
    if (clock >= WEEK_MS) {
      clock = 0; const month = s.month; S.step(s);
      if (s.dead || s.ended) { finish(); return; }
      if (s.month !== month) snaps[s.month] = S.clone(s);
      draw();
    } else drawTop();
  }, 100);

  window.Game = { get state() { return s; }, get view() { return view; } }; // 확인용
  title();
})();
