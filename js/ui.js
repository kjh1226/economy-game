// 화면. 계산은 sim.js, 그림은 art.js, 신문은 paper.js가 한다.
(function () {
  const S = window.Sim, Art = window.Art, Talk = window.Talk, Plan = window.Plan, app = document.getElementById('app'), dexBox = document.getElementById('dex');
  const WEEK_MS = 500; // 마감 연출: 한 주에 0.5초, 한 달에 2초
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let s, closing = null, snaps = {}, rewinds = 0, ghost = null, reason = null, view = 'title', msg = '', stamping = false, choice = null, openSlot = null;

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
  const svg = (cls, code) => { const e = h('div', { class: cls }); e.innerHTML = code; return e; }; // 우리가 만든 그림만 넣는다
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);
  const starText = n => '★'.repeat(n) + '☆'.repeat(S.T.starsToPromote - n);
  const show = (...kids) => { app.replaceChildren(...kids); scrollTo(0, 0); };
  const signed = v => (v >= 0 ? '+' : '') + S.money(v);
  const ruleOf = (id, st) => id === 'jobs' ? `주민 ${st.residents.length}명 중 ${S.jobsGoal(st)}명 이상이 일한다` : id === 'bank' && S.bankGoal(st) ? `은행 재산이 연초보다 ${S.bankGoal(st) * 100}% 이상 늘어난다` : S.PLEDGES[id].rule;
  const goalText = () => S.bankGoal(s) ? ` (연말 목표 ${signed(s.base.equity * S.bankGoal(s))})` : ''; // 3직급은 재산이 늘어야 한다

  // ---- 용어 도감: 한 번 겪은 말은 다음 판에도 남는다 ----
  let known = [];
  try { known = JSON.parse(localStorage.getItem('econ-dex') || '[]').filter(k => S.TERMS[k]); } catch (e) { /* 저장이 막힌 브라우저에서는 이번 판만 기억한다 */ }
  function learn() {
    const more = s.terms.filter(k => !known.includes(k)); if (!more.length) return;
    known.push(...more); try { localStorage.setItem('econ-dex', JSON.stringify(known)); } catch (e) { /* 위와 같음 */ }
  }
  const dexCount = () => `용어 도감 ${known.length}/${Object.keys(S.TERMS).length}`;
  function openDex() {
    dexBox.replaceChildren(h('div', { class: 'dexhead' }, h('h2', { id: 'dex-title' }, dexCount()), h('button', { onclick: () => dexBox.close() }, '닫기')),
      h('p', { class: 'dim note' }, '게임에서 직접 겪은 말만 열립니다.'),
      h('dl', { class: 'dex' }, Object.entries(S.TERMS).map(([k, [n, d]]) => known.includes(k) ? h('div', {}, h('dt', {}, n), h('dd', {}, d)) : h('div', { class: 'locked' }, h('dt', {}, '아직 겪지 않음'), h('dd', {}, '？')))));
    dexBox.onclose = null; dexBox.showModal();
  }

  // ---- 자동 저장: 이 브라우저에 마을 하나를 기억한다 ----
  const SAVE = 'econ-save', VERSION = 1; let noSave = false;
  function save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ v: VERSION, view, s, snaps, rewinds, ghost, choice })); noSave = false; } catch (e) { noSave = true; }
  }
  function saved() {
    try { const d = JSON.parse(localStorage.getItem(SAVE)); return d && d.v === VERSION && d.s && d.s.shops && ['setup', 'play', 'result'].includes(d.view) ? d : null; } catch (e) { return null; }
  }
  function forget() { try { localStorage.removeItem(SAVE); } catch (e) { /* 저장이 막혀 있으면 지울 것도 없다 */ } }
  function resume(d) {
    s = d.s; snaps = d.snaps || {}; for (const t of [s, ...Object.values(snaps)]) { if (t.monthRate === undefined) t.monthRate = t.loanRate; S.adopt(t); } // 예전 규칙으로 하던 저장
    rewinds = d.rewinds || 0; ghost = d.ghost || null; reason = null;
    if (d.view === 'setup') setup(d.choice);
    else if (d.view === 'result') finish();
    else { play(); msg = '저장된 곳에서 이어집니다.'; drawTop(); }
  }
  addEventListener('pagehide', () => { if (closing) settle(); if (view !== 'title') save(); });

  // ---- 시작 화면: 마을에 아침이 오고 간판이 내려온다 ------------------------------
  let opened = false; // 여는 장면은 처음 한 번만
  function openHelp() {
    dexBox.replaceChildren(h('div', { class: 'dexhead' }, h('h2', { id: 'dex-title' }, '게임 방법'), h('button', { onclick: () => dexBox.close() }, '닫기')),
      h('div', { class: 'guide' }, svg('portrait', Art.portrait('banker')), h('p', {}, '작은 마을에 하나뿐인 은행을 맡았습니다. 금리를 정하고, 찾아온 손님에게 돈을 빌려줄지 결정하세요. 내 결정이 거리의 모습을 바꿉니다.')),
      h('ul', { class: 'help' }, h('li', {}, '금리의 효과는 몇 달 뒤에 나타납니다. 가게 앞 줄을 보고 미리 움직이세요.'), h('li', {}, '거리의 가격표, 창문, 줄을 누르면 왜 변했는지 알려줍니다.'), h('li', {}, '한 달치 결정을 마치면 "마감하기"를 누르세요. 답하지 않은 손님은 돌아갑니다. 한 해는 12번, 약 3분입니다.'), h('li', {}, '만족한 주민이 절반보다 적은 달이 이어지면 예금이 빠져나갑니다. 위쪽의 민심을 살피세요. 진행은 이 브라우저에 자동으로 저장됩니다.')));
    dexBox.onclose = null; dexBox.showModal();
  }
  function title() {
    view = 'title';
    const demo = S.newTown(5), d = saved(); demo.month = 4;
    let sure = !d; // 저장된 마을이 있으면 한 번 더 묻고 지운다
    const fresh = h('button', { class: d ? null : 'main big', onclick: () => { if (!sure) { sure = true; fresh.textContent = '저장된 마을을 지우고 시작하기'; return; } s = S.newTown(newSeed()); setup(); } }, d ? '새 마을에서 시작' : '시작하기');
    const where = d && `${d.s.year}년 차 ${d.view === 'setup' ? '준비' : d.view === 'result' ? '결과' : d.s.month + '월'} · ${S.RANKS[d.s.rank].name}`;
    const town = svg('town', Art.title(demo)); town.inert = true; town.setAttribute('aria-hidden', 'true'); // 시작 화면의 마을은 보기만 한다
    const box = h('div', { class: 'title' }, town,
      h('div', { class: 'board' }, h('h1', {}, svg('logo', window.logo()), h('span', { class: 'hidden' }, '은행장 키우기')), h('p', {}, '작은 마을에 하나뿐인 은행을 맡아보세요')),
      h('div', { class: 'menu' }, d ? h('button', { class: 'main big', onclick: () => resume(d) }, '이어하기', h('small', {}, where)) : fresh,
        h('div', { class: 'row' }, d && fresh, h('button', { onclick: openHelp }, '게임 방법'), h('button', { onclick: openDex }, dexCount()))));
    if (!opened && !calmMotion.matches) { // 누르거나 키를 치면 바로 아침이 된다
      const wake = e => { if (e && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); clearTimeout(timer); box.classList.remove('intro'); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); };
      const timer = setTimeout(wake, 5200); box.classList.add('intro'); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    }
    const fit = () => { if (view !== 'title') { removeEventListener('resize', fit); return; } town.firstChild.setAttribute('viewBox', Art.titleView(innerWidth, innerHeight)); };
    addEventListener('resize', fit); fit();
    opened = true; show(box);
  }

  // ---- 연초 준비: 전망, 난이도, 공약, 정책 3칸 --------------------------------
  function setup(keep) {
    view = 'setup'; keep = keep || null;
    const locked = id => S.tooEasy(s, id);
    let diff = keep ? keep.diff : 'easy', picked = keep ? keep.pledges.filter(p => S.pledgeList(s).includes(p)) : [], slots = keep ? keep.slots : [];
    if (locked(diff)) { diff = 'normal'; picked = []; }
    const o = S.outlook(s), list = S.policyList(s), box = h('div', { class: 'setup' });
    const tied = S.tied(s), sky = tied ? S.NATION[S.nation(s).mood] : null, eventText = tied ? { easy: '돌발 사건 1번, 되감기 무제한, 금리가 오르면 위험해질 가게의 이름을 알려줌', normal: '돌발 사건 2번, 되감기 3번, 위험해질 가게가 몇 곳인지만 알려줌', hard: '돌발 사건 3번, 소문으로만 예고, 되감기 1번, 거리의 단서만 보임' } : { easy: '돌발 사건 1번, 되감기 무제한, 연말 빵값을 막대로 보여줌', normal: '돌발 사건 2번, 되감기 3번, 빵값이 오를지 내릴지만 알려줌', hard: '돌발 사건 3번, 소문으로만 예고, 되감기 1번, 예상 없이 거리의 단서만 보임' };
    function draw(focusId) {
      const need = S.DIFF[diff].pledges; if (diff === 'hard') picked = S.pledgeList(s);
      choice = { diff, pledges: picked, slots }; save();
      const err = S.checkPledgeChoice(s, diff, picked) || (slots.length < 3 ? `정책을 ${3 - slots.length}개 더 골라주세요.` : null);
      box.replaceChildren(
        h('header', {}, h('h1', { tabindex: '-1' }, `${s.year}년 차 준비`), h('p', {}, `${S.RANKS[s.rank].name} · 신뢰 별 ${starText(s.stars)} · 별 3개를 모으면 ${s.rank < 3 ? '승진' : '완주'}합니다.`), noSave && h('p', { class: 'bad' }, '이 브라우저에서는 저장이 막혀 있습니다. 탭을 닫으면 진행이 사라집니다.'),
          s.rankYear === 1 && s.rank > 1 && h('p', { class: 'unlock' }, S.RANKS[s.rank].unlock)),
        h('section', { class: 'memo' + (o.turn ? ' storm' : '') }, h('h2', {}, `올해 경기 전망: ${o.turn ? S.TURNS[o.turn].name : o.quiet ? '조용한 해' : '평상시'}`), h('p', {}, o.text), sky && h('p', {}, h('b', {}, `나라 경기: ${sky.name} `), sky.text), s.year > 1 && o.why.length ? h('p', { class: 'why' }, h('b', {}, '작년에 쌓인 것: '), o.why.join(' ')) : null),
        h('fieldset', {}, h('legend', {}, '난이도'), Object.entries(S.DIFF).map(([id, d]) => h('label', { class: 'pick' },
          h('input', { type: 'radio', name: 'diff', id: 'd-' + id, checked: id === diff, disabled: locked(id), onchange: () => { diff = id; picked = []; draw('d-' + id); } }),
          h('span', {}, h('b', {}, `${d.name} · 성공하면 별 ${d.stars}개`), h('br'), h('span', { class: 'dim' }, locked(id) ? `${s.rank < 3 ? '승진을' : '완주를'} 정하는 마지막 별은 "중"이나 "상"에서 받아야 합니다.` : `공약 ${d.pledges}개, ${eventText[id]}`))))),
        h('fieldset', {}, h('legend', {}, `지킬 공약 ${need}개`), S.pledgeList(s).map(id => h('label', { class: 'pick' },
          h('input', { type: need === 1 ? 'radio' : 'checkbox', name: 'pledge', id: 'p-' + id, checked: picked.includes(id), disabled: diff === 'hard' || (need > 1 && picked.length >= need && !picked.includes(id)),
            onchange: e => { picked = need === 1 ? [id] : e.target.checked ? [...picked, id] : picked.filter(x => x !== id); draw('p-' + id); } }),
          h('span', {}, h('b', {}, S.PLEDGES[id].name + (s.lastPledges.includes(id) ? ' (작년 공약)' : '')), h('br'), h('span', { class: 'dim' }, ruleOf(id, s))))),
          h('p', { class: 'dim' }, `10~12월 평균으로 판정합니다. ${tied ? '"흔들리지 않는 마을"만 한 해 내내 살핍니다. ' : ''}은행의 본업인 새 대출을 ${S.T.minLoans}건 이상 해야 별을 받습니다.`)),
        h('fieldset', { class: 'wide' }, h('legend', {}, `책상에 올릴 정책 (${slots.length}/3)`), h('p', { class: 'dim' }, '올해 원하는 때에 한 번씩 쓸 수 있습니다. 전망을 보고 고르세요.'),
          h('div', { class: 'policies' }, list.map(id => { const P = S.POLICIES[id], on = slots.includes(id);
            return h('button', { class: 'policy', id: 'c-' + id, 'aria-pressed': String(on), disabled: !on && slots.length >= 3, onclick: () => { slots = on ? slots.filter(x => x !== id) : [...slots, id]; draw('c-' + id); } },
              svg('icon', Art.icon(id)), h('b', {}, P.name), h('span', {}, S.policyInfo(s, id).good), h('span', { class: 'cost' }, S.policyInfo(s, id).cost)); }))),
        h('div', { class: 'row wide' }, h('button', { class: 'main big', disabled: !!err, onclick: () => begin(diff, picked, slots) }, '1년 시작'), err && h('span', { role: 'status' }, err)));
      if (focusId) document.getElementById(focusId)?.focus();
    }
    show(box); draw();
  }
  function begin(diff, pledges, slots) {
    const start = S.clone(s);
    S.startYear(s, diff, pledges, slots);
    snaps = { start, 1: S.clone(s) }; rewinds = 0; ghost = null; reason = null; play();
  }
  function retry() { // 그해를 처음부터: 사건이 새로 뽑히고, 정책도 다시 고른다
    const keep = { diff: s.difficulty, pledges: s.pledges.slice(), slots: s.slots.slice() };
    s = S.clone(snaps.start); s.seed = newSeed(); setup(keep);
  }
  const rewindsLeft = () => S.DIFF[s.difficulty].rewinds - rewinds;
  function rewind(month) {
    if (rewindsLeft() <= 0 || !snaps[month]) return;
    ghost = { history: S.clone(s.history), from: month };
    const was = s; s = S.clone(snaps[month]); rewinds++; reason = null;
    for (const k of Object.keys(snaps)) if (+k > month) delete snaps[k];
    play();
    const lent = was.lentSum - s.lentSum; // 금고가 왜 달라졌는지 알려준다
    msg = `${month}월 초로 돌아왔습니다. 금고 ${S.money(was.vault)} → ${S.money(s.vault)}.` + (lent > 0 ? ` 그 사이 빌려준 ${josaUl(S.money(lent))} 없던 일로 되돌렸습니다.` : ' 그 사이 들어오고 나간 돈을 되돌렸습니다.') + ' 바꿀 것을 바꾸고 마감하세요.';
    drawTop(); save();
  }
  const josaUl = t => S.josa(t, '을', '를');

  // ---- 놀이 화면 -----------------------------------------------------------
  const el = {};
  function play() {
    view = 'play'; closing = null; msg = ''; stamping = false; openSlot = null;
    for (const k of ['top', 'sign', 'scene', 'reason', 'desk', 'policy', 'money', 'pledges', 'due', 'cards', 'slots', 'ghost', 'news', 'rewind', 'close']) el[k] = h('div', { id: k });
    el.scene.className = 'scene'; el.scene.tabIndex = 0; el.cards.setAttribute('aria-live', 'polite'); el.reason.setAttribute('role', 'status');
    const hit = e => { const g = e.target.closest('[data-shop]'); if (!g || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); const again = reason && reason.shop === g.dataset.shop && reason.k === g.dataset.k; reason = { shop: g.dataset.shop, k: g.dataset.k, turn: again ? (reason.turn || 0) + 1 : 0 }; drawReason(); };
    el.scene.addEventListener('click', hit); el.scene.addEventListener('keydown', hit);
    buildTop(); buildPolicy(); el.state.className = 'state';
    el.desk.append(h('div', { class: 'side' }, el.policy), h('div', { class: 'mid' }, el.cards), h('div', { class: 'side' }, el.slots, el.pledges, el.due)); // 자주 보는 것은 위에, 금고 장부와 되감기는 아래에
    show(el.top, h('div', { class: 'stage' }, el.scene, el.sign, el.state), h('div', { class: 'under' }, el.reason, el.news), el.desk, h('div', { class: 'drawer' }, el.money, h('div', { class: 'stack' }, el.rewind, el.ghost)), el.close);
    draw(); save();
  }
  function buildTop() {
    el.date = h('strong'); el.fill = h('i'); el.state = h('span', { class: 'state', role: 'status' }); el.rank = h('span'); el.cash = h('span', { class: 'purse' }); el.mood = h('span');
    el.dex = h('button', { onclick: openDex });
    el.top.replaceChildren(el.date, h('div', { class: 'bar' }, el.fill), el.cash, el.mood, el.rank, el.dex);
  }
  const gripeText = k => S.gripes(s).slice(0, k).map(([t, n]) => `${t} ${n}명`).join(', '); // 불만인 이유와 사람 수
  const noticing = () => !!s.notice && !s.notice.seen && !closing; // 통보를 읽는 동안도 마찬가지
  const reviewing = () => s.month === 6 && !s.reviewed; // 6월 점검을 읽는 동안은 마감할 수 없다
  function drawTop() {
    el.date.textContent = `${s.year}년 차 ${s.month}월`;
    el.rank.textContent = `${S.RANKS[s.rank].name} ${starText(s.stars)}`; el.dex.textContent = dexCount();
    const t = (noticing() ? '중앙은행 통보가 왔습니다. 책상을 봐주세요.' : msg) || (reviewing() ? '상반기 점검이 왔습니다. 책상을 봐주세요.' : closing ? `${closing.month}월이 지나갑니다...` : ''); if (el.state.textContent !== t) el.state.textContent = t;
    const n = S.mood(s); el.mood.replaceChildren(`민심 ${n}/${s.residents.length}명`, gripeText(2) && h('small', {}, ` · ${gripeText(2)}`)); el.mood.className = 'purse' + (S.sour(s) ? ' bad' : '');
    el.fill.style.width = `${((s.month - 1) * 4 + s.week) / 48 * 100}%`;
  }
  const policyKey = () => `${s.depUnlocked}/${s.baseRate}`; // 예금금리가 열리거나 기준금리가 바뀌면 다이얼을 다시 만든다
  function drawBase() { // 기준금리 + 가산금리 = 대출금리
    el.base.hidden = !S.tied(s); if (!S.tied(s)) return;
    el.base.replaceChildren(`기준금리 ${S.pct(s.baseRate)} + 내 몫 ${S.pct(S.spreadOf(s))}`, h('br'), h('strong', {}, `= 대출금리 ${S.pct(s.loanRate)}`));
  }
  function buildPolicy() { // 다이얼은 돌리는 중 사라지면 안 되므로 한 번만 만든다
    const dial = (id, name, key, min, max, hint, under) => {
      const loan = key === 'loanRate', add = loan && S.tied(s), off = () => add ? s.baseRate : 0; // 2직급부터 다이얼은 가산금리만 정한다
      const val = () => s[key] - off(), show = () => val().toFixed(1) + (add ? '%p' : '%'), turn = () => Art.dial(val(), min, max, loan ? S.loanRange(s).map(v => v - off()) : null), out = h('b', {}, show()), face = svg('dial', turn()), note = h('p', { class: 'dim' }, hint);
      if (loan) { el.loanHint = note; el.turnLoan = () => { face.innerHTML = turn(); }; }
      return h('div', { class: 'knob' }, h('label', { for: id }, name + ' ', out), face,
        h('input', { type: 'range', id, min: String(min), max: String(max), step: '0.5', value: String(val()), onchange: save, oninput: e => { const v = +e.target.value, free = loan ? S.setLoan(s, v + off()) : (s[key] = v, true); if (!free) e.target.value = String(val()); out.textContent = show(); drawBase(); face.innerHTML = turn(); drawMoney(); drawForecast(!free); if (reviewing()) drawReview(); else if (loan && !noticing()) drawCards(); } }), under, note); // 창구에 적힌 금리도 다이얼을 따라간다
    };
    el.policyShown = policyKey(); el.policy.className = 'paperbox';
    el.base = h('p', { class: 'base' }); el.forecast = h('div', { class: 'forecast' });
    el.policy.replaceChildren(h('h2', {}, '금리 다이얼'), el.base, h('div', { class: 'knobs' },
      S.tied(s) ? dial('loan', '내 가산금리', 'loanRate', 0, S.T.spreadMax, SPREAD_HINT, el.forecast) : dial('loan', '대출금리', 'loanRate', S.T.loanMin, S.T.loanMax, LOAN_HINT, el.forecast),
      s.depUnlocked ? dial('dep', '예금금리', 'depRate', S.T.depMin, S.T.depMax, '올리면 예금이 들어오지만, 이자도 더 나갑니다.') : h('p', { class: 'dim' }, '예금금리는 3월이나 금고가 줄어들 때 열립니다.')));
  }
  const wons = (a, b) => a === b ? `${a.toLocaleString('ko-KR')}원` : `${a.toLocaleString('ko-KR')}~${b.toLocaleString('ko-KR')}원`;
  const riskText = f => { const band = `${s.pledges.includes('price') ? '공약' : '안정'} 범위`;
    return { low: `${band}보다 쌉니다`, high: `${band}를 넘습니다`, both: '아직 어느 쪽으로든 갈 수 있습니다', maybeHigh: `${band}를 넘을 수 있습니다`, maybeLow: `${band} 아래로 내려갈 수 있습니다` }[f.risk] || `${band} 안입니다`; };
  const SPREAD_HINT = '내리면 변동금리 가게가 숨을 돌리지만, 은행이 버는 몫이 줄어듭니다.';
  const LOAN_HINT = '내리면 빌리러 오고, 올리면 변동금리 가게가 힘들어집니다.';
  function loanHint(f, capped, quiet) { // 한 줄만 보여준다. 금리 숫자 대신 마을에서 벌어지는 일을 말한다
    if (capped) return `${S.tied(s) ? '가산금리' : '대출금리'}는 한 달에 ${S.T.loanStep}%p까지만 바꿀 수 있습니다.`;
    if (S.tied(s)) return SPREAD_HINT;
    if (quiet) return LOAN_HINT;
    if (f && f.short) return '이대로면 빵집이 직원을 내보내 빵이 모자랍니다. 손님이 줄어도 값은 덜 내려갑니다.';
    return S.strained(s) ? '이자가 부담스러워 빌리러 오는 가게가 줄고, 주민들도 지갑을 닫습니다.' : LOAN_HINT;
  }
  const viewOf = () => S.DIFF[s.difficulty].view; // 난이도마다 앞일을 알려주는 정도가 다르다
  const trendText = f => { const t = Plan.trend(s, f); return (t.sure ? '' : '아직 확실하지 않지만, ') + { up: '지금보다 오를 것 같습니다', down: '지금보다 내릴 것 같습니다', flat: '지금과 비슷할 것 같습니다' }[t.dir]; };
  const lagText = () => s.month <= 9 ? `지금 금리를 바꾸면 줄은 ${s.month + 2}월, 빵값은 ${s.month + 3}월부터 움직입니다.` : '지금 금리를 바꿔도 올해 빵값은 거의 움직이지 않습니다.';
  function drawSigns(capped) {
    const v = S.signs(s), key = JSON.stringify(v) + s.month, hint = loanHint(null, capped, true); if (el.loanHint.textContent !== hint) el.loanHint.textContent = hint; el.turnLoan();
    if (el.forecast.dataset.key === key) return; el.forecast.dataset.key = key;
    el.forecast.replaceChildren(h('p', {}, h('b', {}, '은행 앞 풍경')), svg('signs', Art.signs(v)), h('p', { class: 'dim' }, '밀가루가 적으면 빵이 모자라고, 상담 줄이 길면 돈 빌릴 가게가 많고, 인출 줄이 길면 예금이 빠집니다. ' + lagText()));
  }
  function nextNotice() { // 다음 통보 한 줄. 소문만 듣는 난이도에서는 방향을 말하지 않는다
    const o = S.omen(s); if (!o) return '올해 통보는 모두 끝났습니다.';
    const known = o.heard && S.DIFF[s.difficulty].notice !== 'rumor';
    return `다음 통보는 ${o.at}월입니다.` + (known ? ` ${{ up: '금리가 오를 것 같습니다.', down: '금리가 내릴 것 같습니다.', flat: '금리는 그대로일 것 같습니다.' }[o.dir]}` : '');
  }
  function drawGuard(capped) { // 2직급부터: 연말 빵값 대신, 금리가 오르면 어디가 흔들릴지 보여준다
    const hint = loanHint(null, capped); if (el.loanHint.textContent !== hint) el.loanHint.textContent = hint; el.turnLoan();
    const now = S.shaky(s), more = S.shaky(s, 1).filter(x => !now.includes(x)), names = l => l.map(x => x.name).join(', '), bar = viewOf() === 'bar';
    el.forecast.dataset.key = '';
    el.forecast.replaceChildren(h('p', {}, nextNotice()), ...(viewOf() === 'signs' ? [h('p', { class: 'dim' }, '가게 간판 옆 화살표는 변동금리, 자물쇠는 고정금리 빚입니다.')] : [
      h('p', {}, '기준금리가 1%p 더 오르면'), h('p', { class: more.length ? 'bad' : 'good' }, h('b', { class: 'wrap' }, more.length ? (bar ? `${names(more)} 적자` : `가게 ${more.length}곳이 적자`) : '새로 적자가 될 가게 없음')),
      now.length > 0 && h('p', { class: 'bad' }, bar ? `이대로면 적자: ${names(now)}` : `이대로면 적자인 가게 ${now.length}곳`)]).filter(Boolean));
  }
  function drawForecast(capped) { // 지금 금리를 그대로 두면 연말 빵값이 어디쯤일까
    if (S.tied(s)) { drawGuard(capped); return; }
    if (viewOf() === 'signs') { drawSigns(capped); return; }
    const f = Plan.forecast(s), hint = loanHint(f, capped); if (el.loanHint.textContent !== hint) el.loanHint.textContent = hint; el.turnLoan();
    if (!f) { el.forecast.replaceChildren(h('p', {}, '빵집이 문을 닫아 빵값을 예상할 수 없습니다.')); return; }
    if (viewOf() === 'trend') { el.forecast.replaceChildren(h('p', {}, '금리를 이대로 두면 연말 빵값은'), h('p', {}, h('b', { class: 'wrap' }, trendText(f))), h('p', { class: 'dim' }, lagText())); return; }
    const x = v => Math.max(0, Math.min(100, (v + 0.25) * 200)), bar = (c, a, b) => { const i = h('i', { class: c }); i.style.left = x(a) + '%'; i.style.width = Math.max(1.5, x(b) - x(a)) + '%'; return i; }; // 눈금은 연초의 -25%에서 +25%
    const band = S.T.priceBand, now = S.shopOf(s, 'bakery').price / s.base.price - 1;
    el.forecast.replaceChildren(h('p', {}, `금리를 이대로 두면 연말 빵값 `, h('b', {}, wons(f.wonLo, f.wonHi))),
      h('div', { class: 'track', 'aria-hidden': 'true' }, bar('safe', -band, band), bar('range' + (f.risk ? ' risky' : ''), f.lo, f.hi), bar('now', now - 0.003, now + 0.003)),
      h('p', { class: f.risk ? 'bad' : 'good' }, riskText(f)), h('p', { class: 'dim' }, `초록 칸은 ${wons(f.safe[0], f.safe[1])}, 검은 선은 지금 빵값입니다. ` + lagText()));
  }
  function drawReview() {
    const r = Plan.review(s, snaps[1]), view = viewOf(), tied = S.tied(s), what = r.name || (tied ? '가산금리' : '대출금리'), f = view === 'signs' || tied ? null : Plan.forecast(s), v = Plan.survey(s), m = S.metrics(s), pc = v => v.toFixed(1) + (tied ? '%p' : '%');
    const now = { steady: shakenText(), jobs: `${m.jobs}명 일함`, bank: `연초보다 ${signed(m.equity - s.base.equity)}${goalText()}`, price: `지금 ${m.bread.toLocaleString('ko-KR')}원` + (!f ? '' : view === 'bar' ? `, 연말 예상 ${wons(f.wonLo, f.wonHi)}` : `. 연말에는 ${trendText(f)}`) };
    el.cards.replaceChildren(h('section', { class: 'doc review', 'aria-label': '상반기 점검' }, h('h3', {}, '상반기 점검'),
      h('p', {}, r.moved ? `올해 ${what}: ${r.moves.map(v => `${v.m}월 ${pc(v.from)} → ${pc(v.to)}`).join(', ')}` : r.rows || r.say ? `올해 ${what}를 ${pc(r.from)}로 그대로 두었습니다.` : '이 해는 금리 기록이 없어 비교는 내년부터 보여드립니다.'),
      r.say && (view === 'bar' || (view === 'trend' && !r.rows)) && h('p', { class: 'lesson' }, r.say),
      view === 'trend' && r.words && [h('p', {}, h('b', {}, r.moved ? `${what}를 계속 ${pc(r.other)}로 둔 마을과 견주면` : `연초에 ${what}를 ${pc(r.other)}로 바꾼 마을과 견주면`)), h('table', {}, h('tbody', {}, r.words.map(([n, t]) => h('tr', {}, h('th', {}, n), h('td', {}, t)))))],
      view === 'signs' && [h('p', {}, h('b', {}, `가게 주인 ${v.total}명에게 물었습니다`)), h('table', {}, h('tbody', {}, [['요즘 장사', `잘된다 ${v.good}명, 그저 그렇다 ${v.soso}명, 어렵다 ${v.bad}명`], ['앞으로 값을', `올리겠다 ${v.raise}명, 그대로 두겠다 ${v.total - v.raise - v.cut}명, 내리겠다 ${v.cut}명`]].map(([n, t]) => h('tr', {}, h('th', {}, n), h('td', {}, t)))))],
      view === 'bar' && r.rows && h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '지금 마을'), h('th', {}, r.moved ? `계속 ${pc(r.other)}였다면` : `연초에 ${pc(r.other)}로 바꿨다면`))), h('tbody', {}, r.rows.map(([n, a, b]) => h('tr', {}, h('th', {}, n), h('td', {}, a), h('td', {}, b))))),
      view !== 'signs' && r.rows && h('p', { class: 'dim' }, '대출과 정책 결정은 똑같이 하고, ' + what + '만 바꿔 다시 돌려본 결과입니다.' + (r.skipped ? ` 그 마을에서는 금고가 모자라거나 받을 사람이 없어 ${r.skipped}건을 빌려주지 못했습니다.` : '')),
      h('ul', { class: 'pledges' }, s.pledges.map(p => { const ok = S.meets(s, p, m); return h('li', {}, h('b', { class: ok ? 'good' : 'bad' }, ok ? '지키는 중 ' : '기준 밖 '), S.PLEDGES[p].name, h('div', { class: 'dim' }, now[p])); })),
      s.pledges.includes('price') && h('p', {}, '물가 공약은 10~12월 평균으로 따집니다. 금리로 빵값을 옮기려면 7월까지는 움직여야 합니다.'),
      h('button', { class: 'main', id: 'review-ok', onclick: () => { s.reviewed = true; msg = ''; draw(); save(); } }, '점검 마치기')));
  }
  function drawMoney() {
    el.cash.textContent = `금고 ${S.money(s.vault)}`; el.cash.className = 'purse' + (s.vault < 3000 ? ' bad' : '');
    const diff = S.equity(s) - s.base.equity, L = S.loansTotal(s), row = (a, b, c) => [h('dt', {}, a), h('dd', { class: c }, b)];
    el.money.className = 'paperbox';
    el.money.replaceChildren(h('h2', {}, '금고 장부'), svg('safe', Art.safe(s)), h('p', { class: 'cash' + (s.vault < 3000 ? ' bad' : '') }, S.money(s.vault)), h('dl', { class: 'nums' },
      row('빌려준 돈', S.money(L)), row('그중 변동금리', `${L ? Math.round(S.varTotal(s) / L * 100) : 0}%`), row('주민 예금', S.money(s.deposits)), s.bond ? row('갚을 은행채', S.money(s.bond), 'bad') : null,
      row('받는 이자(월)', S.money(S.monthlyIn(s))), row('주는 이자(월)', S.money(S.monthlyOut(s))), row('재산, 연초보다', signed(diff), diff >= 0 ? 'good' : 'bad')));
    drawBase();
  }
  const shakenText = () => { const l = s.shaken || [], last = l[l.length - 1]; return l.length ? `${last.m}월 ${last.shop} ${last.what}` + (l.length > 1 ? ` 등 ${l.length}번` : '') : '흔들린 가게 없음'; };
  function drawDue() { // 만기 일정: 언제 어떤 돈이 돌아올 수 있는지
    const all = S.nextDue(s), list = all.slice(0, 4), when = d => { const y = Math.floor((d.at - 1) / 12) + 1, m = (d.at - 1) % 12 + 1; return y === s.year ? `${m}월` : y === s.year + 1 ? `내년 ${m}월` : `${y}년 ${m}월`; };
    el.due.className = 'paperbox'; el.due.hidden = !list.length;
    el.due.replaceChildren(h('h2', {}, '돌아올 돈'), h('dl', { class: 'nums' }, list.map(d => [h('dt', {}, `${when(d)} ${d.who}`), h('dd', {}, S.money(d.p))])), h('p', { class: 'dim' }, '만기에 "모두 돌려받기"를 고르면 금고로 들어옵니다.' + (all.length > list.length ? ` 그 뒤로 ${all.length - list.length}건 더 있습니다.` : '')));
  }
  function drawPledges() {
    const m = S.metrics(s), now = { steady: shakenText(), jobs: `${m.jobs}명 일함`, price: `빵값 ${m.bread.toLocaleString('ko-KR')}원 (${((m.price / s.base.price - 1) * 100).toFixed(1)}%)`, bank: `연초보다 ${signed(m.equity - s.base.equity)}${goalText()}` };
    const line = (ok, name, rule, cur) => h('li', {}, h('b', { class: ok ? 'good' : 'bad' }, ok ? '지키는 중 ' : '기준 밖 '), name, h('div', { class: 'dim' }, rule), h('div', {}, cur));
    el.pledges.className = 'paperbox';
    el.pledges.replaceChildren(h('h2', {}, `공약 (난이도 ${S.DIFF[s.difficulty].name})`), h('ul', { class: 'pledges' }, s.pledges.map(p => line(S.meets(s, p, m), S.PLEDGES[p].name, ruleOf(p, s), '지금 ' + now[p])),
      h('li', {}, h('b', { class: s.lent >= S.T.minLoans ? 'good' : null }, s.lent >= S.T.minLoans ? '채움 ' : '진행 중 '), `본업: 새 대출 ${Math.min(s.lent, 99)}/${S.T.minLoans}건`)));
  }
  function drawSlots() { // 접힌 카드는 이름과 상태만, 누르면 설명과 발동 단추가 펼쳐진다
    const f = el.slots.contains(document.activeElement) ? document.activeElement.id : null;
    el.slots.className = 'slots';
    el.slots.replaceChildren(h('h2', {}, '정책 카드'), h('div', { class: 'slotrow' }, s.slots.map(id => {
      const P = S.policyInfo(s, id), used = s.used.includes(id), left = (s.fx[id] || 0) - S.abs(s), why = used ? null : S.policyBlock(s, id), on = openSlot === id;
      const state = used ? (left > 0 ? `발동 중, ${left}개월 남음` : '올해는 썼습니다') : why ? '지금은 못 씀' : '쓸 수 있음';
      return h('div', { class: 'slot' + (used ? ' used' : '') }, h('button', { class: 'slothead', id: 's-' + id, 'aria-expanded': String(on), onclick: () => { openSlot = on ? null : id; drawSlots(); } }, svg('icon', Art.icon(id)), h('b', {}, P.name), h('span', { class: 'dim' }, state)),
        on && h('div', { class: 'slotbody' }, h('p', {}, P.good), h('p', { class: 'bad' }, P.cost), !used && h('button', { class: 'main', id: 'go-' + id, disabled: !!why, onclick: () => { const r = S.activate(s, id); msg = r.why || `${josa(P.name)} 발동했습니다.`; if (r.ok) openSlot = null; learn(); draw(); save(); document.getElementById('s-' + id)?.focus(); } }, '발동'), why && h('p', { class: 'dim' }, why)));
    })));
    if (f) document.getElementById(f)?.focus({ preventScroll: true });
  }
  const josa = w => S.josa(w, '을', '를');
  function drawScene() { const x = el.scene.scrollLeft, f = document.activeElement, key = el.scene.contains(f) && f.dataset.shop ? [f.dataset.shop, f.dataset.k] : null; el.scene.innerHTML = Art.street(s); el.scene.scrollLeft = x; if (key) el.scene.querySelector(`[data-shop="${key[0]}"][data-k="${key[1]}"]`)?.focus({ preventScroll: true }); }
  function drawReason() {
    const who = reason && reason.k === 'talk' ? reason.shop.slice(4) : null, v = who && Talk.talk(s, who, reason.turn);
    const x = reason && !who && S.shopOf(s, reason.shop), name = { price: '가격', staff: x && x.open ? '직원' : '폐업', queue: '손님', flag: '전단지', rate: '빚' };
    el.reason.className = v ? 'talking' : '';
    el.reason.replaceChildren(...(v ? [svg('portrait', Art.portrait(who, !v.happy)), h('div', {}, h('p', {}, h('b', {}, who + ' '), `"${v.say}"`), v.hint && h('p', { class: 'dim' }, h('b', {}, '힌트 '), v.hint)),
      h('p', { class: 'mood' }, `민심 ${S.mood(s)}/${s.residents.length}명 만족`, h('br'), gripeText(3) && h('span', { class: 'dim' }, gripeText(3)), gripeText(3) && h('br'), v.more && h('span', { class: 'dim' }, '한 번 더 누르면 다른 이야기'))]
      : x ? [h('b', {}, `${x.name} ${name[reason.k]} `), (reason.k === 'rate' ? rateText(x) : x.why[reason.k]) || '지금은 특별한 일이 없어요.', h('span', { class: 'dim' }, x.open ? ` · 직원 ${x.staff}명${x.extra ? ', 기계 있음' : ''} · 빚 ${S.money(S.debt(x))}` : '')]
        : [h('span', { class: 'dim' }, '주민을 누르면 마을 이야기를 들려줍니다. 가격표, 창문, 줄을 누르면 왜 변했는지 알려줍니다.')]));
  }
  function rateText(x) {
    const L = x.loans, sum = f => L.filter(f).reduce((a, l) => a + l.p, 0), v = sum(l => l.fix === null), w = sum(l => l.fix !== null);
    return [v && `변동금리로 ${S.money(v)}을 빌렸습니다. 기준금리나 가산금리가 바뀌면 부담도 바로 바뀝니다.`, w && `고정금리로 ${S.money(w)}을 빌렸습니다. 금리가 올라도 그대로입니다.`].filter(Boolean).join(' ');
  }
  function drawNotice() { // 통보 날: 가장 큰 문제 하나를 크게, 가게마다 달라진 이자는 그 아래에
    const n = s.notice, up = n.d > 0, hit = n.shops.filter(x => x.newRisk), net = Math.round(n.got - n.paid), names = l => l.map(x => x.name).join(', '), won = v => `${v > 0 ? '+' : v < 0 ? '-' : ''}${S.money(Math.abs(Math.round(v)))}`;
    const [head, body, tone] = up
      ? hit.length ? [`${S.josa(names(hit), '이', '가')} 이자를 버티기 어렵습니다`, '다음 달에도 적자면 직원을 내보냅니다. 가산금리를 내리면 이자가 바로 줄어듭니다.' + (n.slump ? ' 거리는 한산하지만, 중앙은행은 나라 전체를 보고 올렸습니다.' : ''), 'bad']
        : net < -10 ? [`은행이 매달 ${S.money(-net)}씩 덜 법니다`, '예금이자는 올랐는데, 고정금리로 빌려준 돈의 이자는 그대로입니다. 가게들은 덕분에 안전합니다.', 'bad']
          : n.slump ? ['마을은 한산한데 금리가 올랐습니다', '중앙은행은 우리 마을이 아니라 나라 전체의 물가를 봅니다. 새로 위험해진 가게는 없습니다.', 'bad']
            : ['이번 인상은 무사히 넘겼습니다', '새로 위험해진 가게가 없습니다.', 'good']
      : net < -10 ? [`은행이 매달 ${S.money(-net)}씩 덜 법니다`, '변동금리 이자가 예금이자보다 더 많이 줄었습니다. 가게들은 숨을 돌립니다.', 'bad']
        : ['변동금리 가게가 숨을 돌립니다', '고정금리로 빌린 가게는 내린 금리의 혜택을 받지 못합니다.', 'good'];
    el.cards.replaceChildren(h('section', { class: 'doc notice', 'aria-label': '중앙은행 통보' },
      h('p', { class: 'kind' }, `중앙은행 통보 · ${n.month}월`), h('p', { class: 'jump ' + (up ? 'bad' : 'good') }, `기준금리 ${S.pct(n.old)} → ${S.pct(n.now)}`),
      h('h3', { class: tone }, head), h('p', {}, body),
      h('div', { class: 'faces' }, n.shops.filter(x => x.debt > 0).map(x => h('div', { class: x.newRisk ? 'risk' : null }, svg('portrait', Art.portrait(x.id, up && x.more > 1)), h('b', {}, x.name), h('span', { class: 'lockline' }, svg('mark', Art.mark(x.floating ? (up ? 'up' : 'down') : 'lock')), x.floating ? '변동' : Math.abs(x.more) > 1 ? '일부 변동' : '고정'), h('span', { class: x.more > 1 ? 'bad' : x.more < -1 ? 'good' : 'dim' }, Math.abs(x.more) < 1 ? '그대로' : won(x.more))))),
      h('p', { class: 'flow' }, `받는 이자 ${won(n.got)} · 주는 이자 ${won(n.paid)}`), h('p', { class: 'dim' }, '한 달에 더 내거나 덜 내는 돈입니다. 변동금리 가게는 거래처에 진 외상값의 이자까지 함께 움직입니다.'),
      h('button', { class: 'main', id: 'notice-ok', onclick: () => { n.seen = true; draw(); save(); } }, '확인하고 책상 보기')));
  }
  const riskClue = c => { // 이 가게에 변동으로 빌려줘도 되는가
    const r = S.rateRisk(s, c), v = viewOf(); if (!r || v === 'signs') return null;
    return v === 'bar' ? `변동이면 금리 1%p 오를 때 월 순익 ${Math.round(r.now)}만 → ${Math.round(r.after)}만 원` : r.after < 0 ? '변동이면 금리 인상을 버티기 어려움' : '변동이어도 금리 인상을 버틸 만함'; };
  function drawCards() {
    el.cards.className = 'cards'; if (noticing()) { if (!document.getElementById('notice-ok')) drawNotice(); return; } if (reviewing()) { if (!document.getElementById('review-ok')) drawReview(); return; }
    if (!s.cards.length) { el.cards.replaceChildren(h('div', { class: 'empty' }, h('p', {}, '책상이 비어 있습니다.'), h('p', {}, '거리를 살피고 금리를 정한 뒤 이번 달을 마감하세요.'))); return; }
    const queue = s.cards.length; // 한 번에 한 명씩: 답하면 다음 손님이 들어온다
    el.cards.replaceChildren(...s.cards.slice(0, 1).map(c => {
      const who = c.shop ? S.shopOf(s, c.shop).name + ' 주인' : `주민 ${c.who}`, due = c.kind === 'maturity';
      const kind = { expand: '확장 대출', rescue: '급한 대출', resident: '주민 대출', spec: '권리금 투자 대출', maturity: c.spec ? '권리금 투자 대출 만기' : '만기' }[c.kind];
      const card = h('section', { class: 'doc', 'aria-label': `${who} ${kind}` });
      const act = o => () => { if (stamping) return;
        const go = () => { stamping = false; const r = S.answer(s, c.id, o.id); msg = r.why || ''; learn(); draw(); save(); };
        if (calmMotion.matches) return go();
        stamping = true; card.append(h('div', { class: 'stamp ' + o.id }, o.label)); card.querySelectorAll('button').forEach(b => { b.disabled = true; }); setTimeout(go, 520); };
      card.append(h('div', { class: 'dochead' }, svg('portrait', Art.portrait(c.shop || c.who, c.kind === 'rescue' || (c.what === 'stall'))), h('div', {}, h('span', { class: 'kind' }, kind, queue > 1 && h('span', { class: 'queue' }, `뒤에 ${queue - 1}명 더 기다림`)), h('h3', {}, who), h('p', { class: 'sum' }, S.money(c.amount)), h('p', { class: 'dim' }, due ? (S.tied(s) && !c.spec ? `지금은 ${c.fixed ? '고정' : '변동'}금리 · 답이 없으면 그대로 연장` : '답이 없으면 1년 연장됩니다') : '이번 달까지만 기다립니다'))),
        h('blockquote', {}, `"${c.say}"`), h('ul', { class: 'clues' }, c.clueText.concat(riskClue(c) || []).map(t => h('li', {}, t))),
        h('div', { class: 'offers' }, S.offers(s, c).map(o => { const poor = o.amount && s.vault <= o.amount, off = o.off;
          return h('button', { class: 'offer ' + o.id, disabled: poor || off, onclick: act(o) }, h('b', {}, o.label + (o.amount && o.amount !== c.amount ? ` · ${S.money(o.amount)}` : '')), h('span', {}, poor ? '금고 돈이 모자랍니다.' : off ? '규제 중에는 쓸 수 없습니다.' : o.text)); })));
      return card;
    }));
  }
  const BIG = ['event', 'notice', 'unlock', 'crisis', 'close', 'warn']; // 거리 위에 크게 띄울 소식
  function drawSign() {
    const on = s.events.filter(e => e.on).map(e => S.EVENTS[e.id].name).concat(s.turn && s.turn.on ? [S.TURNS[s.turn.id].name] : []);
    const from = closing ? s.month : s.month - 1, said = s.news.filter(n => BIG.includes(n.kind) && n.y === s.year && n.m >= from).slice(-2); // 방금 마감한 달의 큰 소식 두 개까지
    const list = said.length ? said.map(n => n.text) : on.length ? ['진행 중: ' + on.join(', ')] : [], t = list.join('');
    el.sign.className = t ? 'sign' + (said.some(n => /crisis|close|warn/.test(n.kind)) ? ' alert' : '') : ''; if (el.sign.textContent !== t) el.sign.replaceChildren(...list.map(x => h('div', {}, x)));
  }
  function drawNews() {
    const top = el.news.querySelector('ul')?.scrollTop || 0;
    const list = h('ul', { class: 'news', tabindex: '0', 'aria-label': '마을 소식' }, s.news.slice(-60).reverse().map(n => h('li', { class: n.kind }, h('span', { class: 'dim' }, `${n.y}년 ${n.m}월 `), n.text)));
    el.news.className = 'paperbox'; el.news.replaceChildren(h('h2', {}, '마을 소식'), list); list.scrollTop = top;
  }
  function compare(old, now) {
    const cell = m => m.shops.map(x => x.open ? `${x.name} ${x.staff}명` : `${x.name} 폐업`).join(', ');
    const rows = [['일하는 주민', m => `${m.jobs}명`], ['빵값', m => `${m.bread.toLocaleString('ko-KR')}원`], ['금고 돈', m => S.money(m.vault)], ['은행 재산', m => S.money(m.equity)], ['대출금리', m => `${m.loanRate}%`], ['예금금리', m => `${m.depRate}%`], ['가게 직원', cell]];
    return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '되감기 전'), h('th', {}, '지금'))), h('tbody', {}, rows.map(([n, f]) => h('tr', {}, h('th', {}, n), h('td', {}, f(old)), h('td', {}, f(now))))));
  }
  function drawGhost() {
    if (!ghost) { el.ghost.className = ''; el.ghost.replaceChildren(); return; }
    const last = s.history[s.history.length - 1], old = last && ghost.history.find(x => x.month === last.month); el.ghost.className = 'paperbox';
    if (!last || last.month < ghost.from) { el.ghost.replaceChildren(h('h2', {}, '두 마을 비교'), h('p', { class: 'dim' }, `${ghost.from}월이 끝나면 되감기 전 마을과 비교해 보여줍니다.`)); return; }
    el.ghost.replaceChildren(h('h2', {}, `두 마을 비교 (${last.month}월 말)`), old ? compare(old, last) : h('p', { class: 'dim' }, '되감기 전에는 여기까지 가보지 않았습니다. 이제부터는 새로운 길입니다.'));
  }
  function rewindControl(def) {
    const left = rewindsLeft(), months = Object.keys(snaps).filter(k => k !== 'start').map(Number);
    const sel = h('select', { 'aria-label': '돌아갈 달' }, months.map(m => h('option', { value: String(m) }, `${m}월 초`)));
    sel.value = String(def && months.includes(def) ? def : months[Math.max(0, months.length - 2)]); // 이번 달이 아니라 지난달을 먼저 고른다
    return h('div', { class: 'row' }, sel, h('button', { disabled: left <= 0, onclick: () => rewind(+sel.value) }, '되감기'), h('span', { class: 'dim' }, left === Infinity ? '무제한' : `${left}번 남음`));
  }
  function drawRewind() {
    const key = `${s.month}/${rewinds}`; if (el.rewind.dataset.key === key) return; // 고르는 중에 바뀌지 않게
    el.rewind.dataset.key = key; el.rewind.className = 'paperbox';
    el.rewind.replaceChildren(h('h2', {}, '되감기'), rewindControl());
  }
  function draw() {
    if (el.policyShown !== policyKey()) buildPolicy();
    drawTop(); drawScene(); drawMoney(); drawForecast(); drawPledges(); drawDue(); drawSlots(); drawSign(); drawReason(); drawCards(); drawGhost(); drawNews(); drawRewind(); drawClose();
  }

  // ---- 한 해의 결과 ----------------------------------------------------------
  function cheer(j) { // 승진 축하: 별이 차오르고, 이름표가 바뀌고, 거리가 자란다. 버튼이나 Esc로 닫으면 신문이 나온다
    const after = S.clone(s); S.finishYear(after);
    const now = S.RANKS[s.rank].name, up = j.cleared ? null : S.RANKS[after.rank].name, gold = ['#ffd45e', '#e8543a', '#3b8fc4', '#5fae6e', '#c86bb0', '#fff3cf'];
    const paper = Array.from({ length: j.cleared ? 110 : 70 }, (_, i) => { const r = Math.random; // 색종이
      return h('i', { style: `left:${(r() * 100).toFixed(1)}%;background:${gold[i % gold.length]};animation-delay:${(0.5 + r() * 1.8).toFixed(2)}s;animation-duration:${(2.6 + r() * 2).toFixed(2)}s;--turn:${Math.round(360 + r() * 900)}deg;--sway:${Math.round(r() * 160 - 80)}px` }); });
    const town = h('div', { class: 'cheertown' }, svg('was', Art.street(s)), up && svg('will', Art.street(after))); town.inert = true; town.setAttribute('aria-hidden', 'true');
    const box = h('dialog', { class: 'cheer' + (j.cleared ? ' final' : ''), 'aria-labelledby': 'cheer-title' }, h('div', { class: 'cheercard' },
      h('div', { class: 'cheerstars', 'aria-hidden': 'true' }, Array.from({ length: S.T.starsToPromote }, (_, i) => h('b', { style: `animation-delay:${0.15 + i * 0.22}s` }, '★'))),
      h('h2', { id: 'cheer-title' }, up ? '승진을 축하합니다!' : '완주를 축하합니다!'), town,
      h('div', { class: 'plate' }, svg('portrait', Art.portrait('banker')), h('div', {}, up && h('s', {}, now), h('strong', {}, up || now))),
      h('p', {}, up ? '주민이 2명 늘고, 거리의 건물이 한 층 높아집니다.' : `${s.year}년 만에 작은 마을을 큰 도시로 키웠습니다.`),
      h('button', { class: 'main big', onclick: () => box.close() }, '신문 보기')), h('div', { class: 'confetti', 'aria-hidden': 'true' }, paper));
    box.onclose = () => { box.remove(); app.querySelector('h1').focus({ preventScroll: true }); };
    document.body.append(box); box.showModal();
  }
  function finish(fresh) { // fresh: 방금 한 해가 끝났는가. 저장된 결과를 다시 볼 때는 축하를 되풀이하지 않는다
    view = 'result'; learn(); save();
    const j = S.judge(s), n = window.paper(s), last = s.history[s.history.length - 1], old = ghost && ghost.history.find(x => x.month === last.month);
    const mean = { steady: shakenText(), jobs: `평균 ${j.mean.jobs.toFixed(1)}명`, price: `평균 ${(j.mean.price / s.base.price * 100 - 100).toFixed(1)}% 변화`, bank: `평균 ${signed(j.mean.equity - s.base.equity)}${goalText()}` };
    const heading = s.dead ? '은행이 문을 닫았습니다' : j.cleared ? '총괄 은행장으로 완주했습니다' : j.promoted ? `${S.RANKS[s.rank + 1].name}으로 승진합니다` : j.stars ? '1년을 잘 마쳤습니다' : '별을 받지 못했습니다';
    const next = () => { S.finishYear(s); setup(); };
    show(h('div', { class: 'result' }, h('h1', { tabindex: '-1' }, heading),
      h('p', {}, `난이도 ${S.DIFF[s.difficulty].name} · 이번에 얻은 별 ${j.stars}개 · 모은 별 ${starText(j.total)}`),
      h('article', { class: 'gazette' }, h('div', { class: 'mast' }, h('b', {}, '마을경제신문'), h('span', {}, `호외 · ${s.year}년 ${s.month}월`)), h('h2', {}, n.head), svg('scene', Art.street(s)), h('p', {}, n.body), h('p', { class: 'real' }, h('b', {}, '현실에서는 '), n.real)),
      h('div', { class: 'paperbox' }, h('ul', { class: 'pledges' }, j.result.map(r => h('li', {}, h('b', { class: r.ok ? 'good' : 'bad' }, r.ok ? '지킴 ' : '못 지킴 '), S.PLEDGES[r.id].name, h('div', { class: 'dim' }, s.dead ? '은행이 문을 닫으면 공약은 모두 실패합니다.' : `${ruleOf(r.id, s)} · ${mean[r.id]}`))),
        !s.dead && h('li', {}, h('b', { class: j.worked ? 'good' : 'bad' }, j.worked ? '채움 ' : '못 채움 '), `본업: 새 대출 ${s.lent}/${S.T.minLoans}건`))),
      Talk.autopsy(s, j).map(a => h('section', { class: 'paperbox autopsy' }, h('h2', {}, a.title), h('p', {}, a.why),
        a.flows.length ? h('dl', { class: 'nums flows' }, a.flows.map(([n, v], i) => [h('dt', {}, n), h('dd', { class: i && v < 0 ? 'bad' : i ? 'good' : null }, i ? signed(v) : S.money(v))])) : null,
        h('p', { class: 'lesson' }, h('b', {}, S.TERMS[a.term][0] + ' '), S.TERMS[a.term][1]),
        h('p', {}, h('b', {}, '이렇게 해볼 수 있었습니다')), h('ul', {}, a.tips.map(x => h('li', {}, x))))),
      (j.broke || !j.worked) && h('div', { class: 'paperbox' }, h('p', {}, j.broke ? '금리는 늦게 나타나므로, 문제가 보이기 두 달 전을 골라두었습니다.' : '여름으로 돌아가 찾아온 손님에게 다시 답해보세요.'), rewindControl(j.broke ? Math.max(1, j.broke - 2) : 6)),
      old ? h('div', { class: 'paperbox' }, h('h2', {}, '두 마을 비교 (마지막 달)'), compare(old, last)) : null,
      h('div', { class: 'row' }, j.cleared ? h('button', { class: 'main big', onclick: () => { forget(); title(); } }, '새 마을에서 한 판 더') : j.stars ? h('button', { class: 'main big', onclick: next }, j.promoted ? '새 자리로' : '다음 해로') : null,
        !j.promoted && h('button', { class: j.stars ? null : 'main big', onclick: retry }, '이 해를 처음부터 다시'), h('button', { onclick: openDex }, dexCount()))));
    app.querySelector('h1').focus({ preventScroll: true });
    if (fresh && j.promoted) cheer(j);
  }

  // ---- 이번 달 마감 --------------------------------------------------------
  function drawClose() {
    const due = s.cards.filter(c => c.kind === 'maturity').length, left = s.cards.length - due, busy = !!closing;
    const note = busy ? '' : noticing() ? '통보를 확인하면 이번 달을 이어갑니다.' : reviewing() ? '점검을 마치면 이번 달을 이어갑니다.' : [left && `답하지 않은 손님 ${left}명은 돌아갑니다.`, due && `만기 ${due}건은 1년 연장됩니다.`].filter(Boolean).join(' ') || '금리와 정책을 정했으면 넘기세요.';
    el.close.className = 'closebar';
    if (!el.closeBtn || !el.close.contains(el.closeBtn)) { el.closeNote = h('span', { class: 'dim' }); el.closeBtn = h('button', { class: 'main big', id: 'close-month', onclick: closeMonth }); el.close.replaceChildren(el.closeNote, el.closeBtn); }
    el.closeNote.textContent = note; el.closeBtn.textContent = busy ? '건너뛰기' : `${s.month}월 마감하기`; el.closeBtn.disabled = !busy && (reviewing() || noticing());
    for (const k of ['policy', 'slots', 'cards', 'rewind']) el[k].inert = busy; // 지나가는 달에는 손댈 수 없다
  }
  function closeMonth() {
    if (closing) { settle(); return; }
    if (view !== 'play' || stamping || reviewing() || noticing()) return;
    closing = { month: s.month, was: S.metrics(s), timer: 0 }; msg = ''; reason = null;
    if (calmMotion.matches) { settle(); return; }
    if (el.scene.getBoundingClientRect().bottom < 120) scrollTo({ top: 0, behavior: 'smooth' }); // 달라지는 거리를 보여준다
    const tick = () => {
      S.step(s); if (s.month !== closing.month || s.dead || s.ended) { settle(); return; }
      drawTop(); drawScene(); drawSign(); drawNews(); closing.timer = setTimeout(tick, WEEK_MS);
    };
    drawTop(); drawSign(); drawReason(); drawClose(); closing.timer = setTimeout(tick, WEEK_MS);
  }
  function settle() { // 남은 주를 모두 넘기고 다음 결정으로. 건너뛰기를 누르거나 탭을 닫아도 결과는 같다
    const { month, was, timer } = closing; clearTimeout(timer);
    while (s.month === month && !s.dead && !s.ended) S.step(s);
    closing = null; learn();
    if (s.dead || s.ended) { finish(true); return; }
    snaps[s.month] = S.clone(s); msg = recap(month, was, S.metrics(s)); draw(); save();
  }
  function recap(month, a, b) { // 지난달과 달라진 것만 한 줄로
    const out = [], add = (name, d, t) => { if (d) out.push(`${name} ${d > 0 ? '+' : '-'}${t(Math.abs(d))}`); };
    add('빵값', b.bread - a.bread, v => `${v}원`); add('일하는 주민', b.jobs - a.jobs, v => `${v}명`); add('금고', Math.round(b.vault - a.vault), S.money);
    return `${month}월 마감: ` + (out.join(', ') || '달라진 것이 없습니다');
  }

  window.Game = { get state() { return s; }, get view() { return view; } }; // 확인용
  title();
})();
