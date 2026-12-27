// 화면. 계산은 sim.js, 그림은 art.js, 신문은 paper.js가 한다.
(function () {
  const S = window.Sim, Art = window.Art, app = document.getElementById('app'), dexBox = document.getElementById('dex');
  const WEEK_MS = 7500, FAST = 14; // 한 달 약 30초, 빨리감기 배속
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let s, speed = 1, fast = false, clock = 0, snaps = {}, rewinds = 0, ghost = null, reason = null, view = 'title', msg = '', stamping = false, panel = null, chosen = null, choice = null;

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
  const ruleOf = (id, st) => id === 'jobs' ? `주민 ${st.residents.length}명 중 ${S.jobsGoal(st)}명 이상이 일한다` : S.PLEDGES[id].rule;

  // ---- 용어 도감: 한 번 겪은 말은 다음 판에도 남는다 ----
  let known = [];
  try { known = JSON.parse(localStorage.getItem('econ-dex') || '[]').filter(k => S.TERMS[k]); } catch (e) { /* 저장이 막힌 브라우저에서는 이번 판만 기억한다 */ }
  function learn() {
    const more = s.terms.filter(k => !known.includes(k)); if (!more.length) return;
    known.push(...more); try { localStorage.setItem('econ-dex', JSON.stringify(known)); } catch (e) { /* 위와 같음 */ }
  }
  const dexCount = () => `용어 도감 ${known.length}/${Object.keys(S.TERMS).length}`;
  function openDex() {
    const was = speed; speed = 0;
    dexBox.replaceChildren(h('div', { class: 'dexhead' }, h('h2', { id: 'dex-title' }, dexCount()), h('button', { onclick: () => dexBox.close() }, '닫기')),
      h('p', { class: 'dim' }, '게임에서 직접 겪은 말만 열립니다.'),
      h('dl', { class: 'dex' }, Object.entries(S.TERMS).map(([k, [n, d]]) => known.includes(k) ? h('div', {}, h('dt', {}, n), h('dd', {}, d)) : h('div', { class: 'locked' }, h('dt', {}, '아직 겪지 않음'), h('dd', {}, '？')))));
    dexBox.onclose = () => { speed = was; if (view === 'play') drawTop(); };
    dexBox.showModal();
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
    s = d.s; snaps = d.snaps || {}; rewinds = d.rewinds || 0; ghost = d.ghost || null; reason = null;
    if (d.view === 'setup') setup(d.choice);
    else if (d.view === 'result') finish();
    else { play(0); msg = '저장된 곳에서 이어집니다. "보통"을 누르면 시간이 흐릅니다.'; drawTop(); }
  }
  addEventListener('pagehide', () => { if (view !== 'title') save(); });

  // ---- 시작 화면 ----------------------------------------------------------
  function title() {
    view = 'title';
    const demo = S.newTown(5), d = saved(); demo.month = 4;
    let sure = !d; // 저장된 마을이 있으면 한 번 더 묻고 지운다
    const fresh = h('button', { class: d ? null : 'main big', onclick: () => { if (!sure) { sure = true; fresh.textContent = '저장된 마을을 지우고 시작하기'; return; } s = S.newTown(newSeed()); setup(); } }, d ? '새 마을에서 시작' : '은행 맡기');
    const where = d && `${d.s.year}년 차 ${d.view === 'setup' ? '준비' : d.view === 'result' ? '결과' : d.s.month + '월'} · ${S.RANKS[d.s.rank].name}`;
    show(h('div', { class: 'title' }, svg('scene', Art.street(demo)), h('div', { class: 'titlebox' },
      h('h1', {}, '마을 은행장'), h('p', {}, '작은 마을에 하나뿐인 은행을 맡았습니다. 금리를 정하고, 찾아온 손님에게 돈을 빌려줄지 결정하세요. 내 결정이 거리의 모습을 바꿉니다.'),
      h('div', { class: 'row' }, d && h('button', { class: 'main big', onclick: () => resume(d) }, `이어하기 (${where})`), fresh, h('button', { onclick: openDex }, dexCount())),
      h('ul', { class: 'dim' }, h('li', {}, '한 해는 약 6분입니다. 진행은 이 브라우저에 자동으로 저장됩니다.'), h('li', {}, '금리의 효과는 몇 달 뒤에 나타납니다. 가게 앞 줄을 보고 미리 움직이세요.')))));
  }

  // ---- 연초 준비: 전망, 난이도, 공약, 정책 3칸 --------------------------------
  function setup(keep) {
    view = 'setup'; keep = keep || null;
    let diff = keep ? keep.diff : 'easy', picked = keep ? keep.pledges : [], slots = keep ? keep.slots : [];
    const o = S.outlook(s), list = S.policyList(s), box = h('div', { class: 'setup' });
    const eventText = { easy: '돌발 사건 1번, 되감기 무제한, 손님이 오면 멈춤', normal: '돌발 사건 2번, 되감기 3번', hard: '돌발 사건 3번, 소문으로만 예고, 되감기 1번' };
    function draw(focusId) {
      const need = S.DIFF[diff].pledges; if (diff === 'hard') picked = Object.keys(S.PLEDGES);
      choice = { diff, pledges: picked, slots }; save();
      const err = S.checkPledgeChoice(s, diff, picked) || (slots.length < 3 ? `정책을 ${3 - slots.length}개 더 골라주세요.` : null);
      box.replaceChildren(
        h('header', {}, h('h1', { tabindex: '-1' }, `${s.year}년 차 준비`), h('p', {}, `${S.RANKS[s.rank].name} · 신뢰 별 ${starText(s.stars)} · 별 3개를 모으면 ${s.rank < 3 ? '승진' : '완주'}합니다.`), noSave && h('p', { class: 'bad' }, '이 브라우저에서는 저장이 막혀 있습니다. 탭을 닫으면 진행이 사라집니다.'),
          s.rankYear === 1 && s.rank > 1 && h('p', { class: 'unlock' }, S.RANKS[s.rank].unlock)),
        h('section', { class: 'memo' + (o.turn ? ' storm' : '') }, h('h2', {}, `올해 경기 전망: ${o.turn ? S.TURNS[o.turn].name : '평상시'}`), h('p', {}, o.text), s.year > 1 && o.why.length ? h('p', { class: 'why' }, h('b', {}, '작년에 쌓인 것: '), o.why.join(' ')) : null),
        h('fieldset', {}, h('legend', {}, '난이도'), Object.entries(S.DIFF).map(([id, d]) => h('label', { class: 'pick' },
          h('input', { type: 'radio', name: 'diff', id: 'd-' + id, checked: id === diff, onchange: () => { diff = id; picked = []; draw('d-' + id); } }),
          h('span', {}, h('b', {}, `${d.name} · 성공하면 별 ${d.stars}개`), h('br'), h('span', { class: 'dim' }, `공약 ${d.pledges}개, ${eventText[id]}`))))),
        h('fieldset', {}, h('legend', {}, `지킬 공약 ${need}개`), Object.keys(S.PLEDGES).map(id => h('label', { class: 'pick' },
          h('input', { type: need === 1 ? 'radio' : 'checkbox', name: 'pledge', id: 'p-' + id, checked: picked.includes(id), disabled: diff === 'hard' || (need > 1 && picked.length >= need && !picked.includes(id)),
            onchange: e => { picked = need === 1 ? [id] : e.target.checked ? [...picked, id] : picked.filter(x => x !== id); draw('p-' + id); } }),
          h('span', {}, h('b', {}, S.PLEDGES[id].name + (s.lastPledges.includes(id) ? ' (작년 공약)' : '')), h('br'), h('span', { class: 'dim' }, ruleOf(id, s))))),
          h('p', { class: 'dim' }, `10~12월 평균으로 판정합니다. 은행의 본업인 새 대출을 ${S.T.minLoans}건 이상 해야 별을 받습니다.`)),
        h('fieldset', { class: 'wide' }, h('legend', {}, `책상에 올릴 정책 (${slots.length}/3) `, h('span', { class: 'dim' }, '올해 원하는 때에 한 번씩 씁니다. 전망을 보고 고르세요.')),
          h('div', { class: 'policies' }, list.map(id => { const P = S.POLICIES[id], on = slots.includes(id);
            return h('button', { class: 'policy', id: 'c-' + id, 'aria-pressed': String(on), disabled: !on && slots.length >= 3, onclick: () => { slots = on ? slots.filter(x => x !== id) : [...slots, id]; draw('c-' + id); } },
              svg('icon', Art.icon(id)), h('b', {}, P.name), h('span', {}, P.good), h('span', { class: 'cost' }, P.cost)); }))),
        h('div', { class: 'row wide' }, h('button', { class: 'main big', disabled: !!err, onclick: () => begin(diff, picked, slots) }, '1년 시작'), err && h('span', { role: 'status' }, err)));
      if (focusId) document.getElementById(focusId)?.focus();
    }
    show(box); draw();
  }
  function begin(diff, pledges, slots) {
    const start = S.clone(s);
    S.startYear(s, diff, pledges, slots);
    snaps = { start, 1: S.clone(s) }; rewinds = 0; ghost = null; reason = null; play(1);
  }
  function retry() { // 그해를 처음부터: 사건이 새로 뽑히고, 정책도 다시 고른다
    const keep = { diff: s.difficulty, pledges: s.pledges.slice(), slots: s.slots.slice() };
    s = S.clone(snaps.start); s.seed = newSeed(); setup(keep);
  }
  const rewindsLeft = () => S.DIFF[s.difficulty].rewinds - rewinds;
  function rewind(month) {
    if (rewindsLeft() <= 0 || !snaps[month]) return;
    ghost = { history: S.clone(s.history), from: month };
    const was = s, open = view === 'play' ? panel : 'rewind'; s = S.clone(snaps[month]); rewinds++; reason = null;
    for (const k of Object.keys(snaps)) if (+k > month) delete snaps[k];
    play(0); panel = open; drawPanel();
    const lent = was.lentSum - s.lentSum; // 금고가 왜 달라졌는지 알려준다
    msg = `${month}월 초로 돌아왔습니다. 금고 ${S.money(was.vault)} → ${S.money(s.vault)}.` + (lent > 0 ? ` 그 사이 빌려준 ${josaUl(S.money(lent))} 없던 일로 되돌렸습니다.` : ' 그 사이 들어오고 나간 돈을 되돌렸습니다.') + ' 바꿀 것을 바꾸고 "보통"을 누르세요.';
    drawTop(); save();
  }
  const josaUl = t => S.josa(t, '을', '를');

  // ---- 놀이 화면: PC에서는 스크롤 없이 한 화면 ---------------------------------
  const el = {};
  function play(startSpeed) {
    view = 'play'; speed = startSpeed; fast = false; clock = 0; msg = ''; stamping = false; panel = null; chosen = null;
    for (const k of ['top', 'scene', 'reason', 'desk', 'policy', 'cards', 'slots', 'tools', 'panel']) el[k] = h('div', { id: k });
    el.ticker = h('button', { id: 'ticker', 'aria-label': '마을 소식 열기', onclick: () => toggle('news') });
    el.scene.className = 'scene'; el.scene.tabIndex = 0; el.cards.setAttribute('aria-live', 'polite'); el.reason.setAttribute('role', 'status');
    const hit = e => { const g = e.target.closest('[data-shop]'); if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (!g) { reason = null; drawReason(); return; }
      e.preventDefault(); const same = reason && reason.shop === g.dataset.shop && reason.k === g.dataset.k; reason = same ? null : { shop: g.dataset.shop, k: g.dataset.k }; drawReason(); };
    el.scene.addEventListener('click', hit); el.scene.addEventListener('keydown', hit);
    el.safe = h('button', { id: 'safe', onclick: () => toggle('money') });
    el.panel.hidden = true; buildTop(); buildPolicy(); buildTools();
    el.desk.append(h('div', { class: 'side' }, el.policy, el.safe), el.cards, h('div', { class: 'side' }, el.slots, el.tools));
    show(h('div', { class: 'game' }, el.top, h('div', { class: 'stage' }, el.scene, el.state, el.reason), el.ticker, el.desk, el.panel));
    draw(); save();
  }
  function buildTop() {
    el.date = h('strong'); el.fill = h('i'); el.state = h('div', { class: 'state', role: 'status' }); el.rank = h('span', { class: 'rank' });
    el.speeds = [[0, '멈춤'], [1, '보통'], [2, '2배']].map(([v, t]) => h('button', { onclick: () => { speed = v; fast = false; msg = ''; drawTop(); }, 'data-v': String(v) }, t));
    el.fast = h('button', { class: 'fast', onclick: () => { fast = !fast; if (speed === 0) speed = 1; msg = ''; drawTop(); } }, '다음 사건까지 ⏭');
    el.pledges = h('button', { id: 'pledges', onclick: () => toggle('pledges') });
    el.top.replaceChildren(h('div', { class: 'clock' }, el.date, h('div', { class: 'bar' }, el.fill)), h('div', { class: 'row' }, el.speeds, el.fast), el.pledges, el.rank);
  }
  const waiting = () => s.difficulty === 'easy' && s.cards.length > 0;
  function drawTop() {
    el.date.textContent = `${s.year}년 차 ${s.month}월`;
    el.speeds.forEach(b => b.setAttribute('aria-pressed', String(!fast && +b.dataset.v === speed)));
    el.fast.setAttribute('aria-pressed', String(fast)); el.fast.disabled = waiting();
    el.rank.textContent = `${S.RANKS[s.rank].name} ${starText(s.stars)}`; el.dex.querySelector('span').textContent = `도감 ${known.length}`;
    const t = msg || (speed === 0 ? '멈춰 있습니다.' : waiting() ? '손님이 기다려서 시간이 멈췄습니다.' : ''); if (el.state.textContent !== t) el.state.textContent = t;
    el.fill.style.width = `${(s.week + clock / WEEK_MS) * 25}%`;
  }
  function buildPolicy() { // 다이얼은 돌리는 중 사라지면 안 되므로 한 번만 만든다
    const dial = (id, name, key, min, max, hint) => {
      const out = h('b', {}, s[key].toFixed(1) + '%'), face = svg('dial', Art.dial(s[key], min, max));
      return h('div', { class: 'knob', title: hint }, h('label', { for: id }, name + ' ', out), face,
        h('input', { type: 'range', id, min: String(min), max: String(max), step: '0.5', value: String(s[key]), onchange: save, oninput: e => { s[key] = +e.target.value; out.textContent = s[key].toFixed(1) + '%'; face.innerHTML = Art.dial(s[key], min, max); drawMoney(); drawPanel(); } }));
    };
    el.depShown = s.depUnlocked; el.policy.className = 'paperbox';
    el.base = h('p', { class: 'base' });
    el.policy.replaceChildren(el.base, h('div', { class: 'knobs' },
      dial('loan', '대출금리', 'loanRate', S.T.loanMin, S.T.loanMax, '내리면 빌리러 오고, 올리면 변동금리 가게가 힘들어집니다.'),
      s.depUnlocked ? dial('dep', '예금금리', 'depRate', S.T.depMin, S.T.depMax, '올리면 예금이 들어오지만, 이자도 더 나갑니다.') : h('p', { class: 'dim' }, '예금금리는 3월이나 금고가 줄어들 때 열립니다.')));
  }
  function buildTools() {
    const tool = (id, name, go) => h('button', { 'data-tool': id, onclick: go }, svg('icon', Art.icon(id)), h('span', {}, name));
    el.dex = tool('book', '도감', openDex);
    el.tools.replaceChildren(tool('paper', '소식', () => toggle('news')), tool('rewind', '되감기', () => toggle('rewind')), el.dex);
  }
  function drawMoney() {
    const low = s.vault < 3000;
    el.safe.className = low ? 'low' : ''; el.safe.replaceChildren(svg('safe', Art.safe(s)), h('span', {}, low ? '금고가 거의 비었어요' : '금고', h('b', {}, S.money(s.vault))));
    el.base.textContent = s.rank >= 2 ? `중앙은행 기준금리 ${S.pct(s.baseRate)}` : ''; el.base.hidden = s.rank < 2;
  }
  function pledgeLines() {
    const m = S.metrics(s), gap = m.equity - s.base.equity, pc = (m.price / s.base.price - 1) * 100;
    const now = { jobs: [`일자리 ${m.jobs}/${m.goal}명`, `지금 ${m.jobs}명 일함`], price: [`빵값 ${pc >= 0 ? '+' : ''}${pc.toFixed(1)}%`, `지금 빵값 ${m.bread.toLocaleString('ko-KR')}원 (${pc.toFixed(1)}%)`], bank: [`재산 ${signed(gap)}`, `지금 연초보다 ${signed(gap)}`] };
    return s.pledges.map(p => ({ ok: S.meets(s, p, m), name: S.PLEDGES[p].name, rule: ruleOf(p, s), short: now[p][0], long: now[p][1] }));
  }
  function drawPledges() {
    const done = s.lent >= S.T.minLoans;
    el.pledges.replaceChildren(h('span', { class: 'label' }, '공약'), ...pledgeLines().map(p => h('span', { class: p.ok ? 'good' : 'bad' }, `${p.ok ? '✓' : '✗'} ${p.short}`)), h('span', { class: done ? 'good' : null }, `${done ? '✓ ' : ''}새 대출 ${s.lent}/${S.T.minLoans}건`));
  }
  function policyState(id) {
    const used = s.used.includes(id), left = (s.fx[id] || 0) - S.abs(s);
    return used ? (left > 0 ? `발동 중, ${left}개월 남음` : '올해는 썼습니다') : S.policyBlock(s, id) ? '지금은 못 씀' : '쓸 수 있음';
  }
  function drawSlots() {
    const f = el.slots.contains(document.activeElement) && document.activeElement.dataset.p;
    el.slots.replaceChildren(...s.slots.map(id => h('button', { class: 'slot' + (s.used.includes(id) ? ' used' : ''), 'data-p': id, 'aria-expanded': String(panel === 'p:' + id), onclick: () => toggle('p:' + id) }, svg('icon', Art.icon(id)), h('b', {}, S.POLICIES[id].name), h('span', { class: 'dim' }, policyState(id)))));
    if (f) el.slots.querySelector(`[data-p="${f}"]`)?.focus();
  }
  const josa = w => S.josa(w, '을', '를');
  function drawScene() { const x = el.scene.scrollLeft, f = document.activeElement, key = el.scene.contains(f) && f.dataset.shop ? [f.dataset.shop, f.dataset.k] : null; el.scene.innerHTML = Art.street(s); el.scene.scrollLeft = x; if (key) hot(key[0], key[1])?.focus({ preventScroll: true }); }
  const hot = (shop, k) => el.scene.querySelector(`[data-shop="${shop}"][data-k="${k}"]`);
  function drawReason() {
    const who = reason && reason.k === 'stall' ? reason.shop.slice(6) : null, x = reason && !who && S.shopOf(s, reason.shop), name = { price: '가격', staff: x && x.open ? '직원' : '폐업', queue: '손님', flag: '전단지' };
    const spot = reason && hot(reason.shop, reason.k); if (reason && !spot) reason = null; // 그 사이 사라진 것
    let out = [];
    if (reason && who) {
      const l = s.resLoans.find(l => l.who === who), v = l && S.stall(s, l);
      out = [h('b', {}, `${who}의 수레 `), !l ? '빚 없이 장사하고 있어요.' : l.warn ? '힘들어해요. 다음 달에도 이대로면 장사를 접어야 해요.' : '붕어빵을 사러 오는 손님이 있어 버티고 있어요.',
        l && h('span', { class: 'dim' }, ` · 거리 손님 평소의 ${Math.round(v.crowd * 100)}% (${S.T.stallNeed * 100}%는 있어야 버팀) · 이자 ${S.pct(v.rate)} (${S.T.stallRate}%까지 감당) · 빚 ${S.money(l.p)}`)];
    } else if (reason) out = [h('b', {}, `${x.name} ${name[reason.k]} `), x.why[reason.k] || '지금은 특별한 일이 없어요.', h('span', { class: 'dim' }, x.open ? ` · 직원 ${x.staff}명${x.extra ? ', 기계 있음' : ''} · 빚 ${S.money(S.debt(x))}` : '')];
    else if (s.year === 1 && s.month <= 2) out = [h('span', { class: 'dim' }, '가격표, 창문, 줄을 누르면 이유가 보입니다.')];
    el.reason.replaceChildren(...out); el.reason.hidden = !out.length;
    if (reason) { const a = spot.getBoundingClientRect(), b = el.scene.getBoundingClientRect(), w = Math.min(340, b.width); el.reason.style.left = `${Math.max(12, Math.min(b.width - w - 12, a.left + a.width / 2 - b.left - w / 2))}px`; } else el.reason.style.left = '';
  }
  function drawCards() { // 맨 앞 손님의 서류만 펼치고, 나머지는 줄을 세운다
    const c = s.cards.find(c => c.id === chosen) || s.cards[0]; chosen = c ? c.id : null;
    if (!c) { el.cards.replaceChildren(h('div', { class: 'empty' }, h('p', {}, '창구가 비어 있습니다.'), h('p', {}, '거리를 살피거나 "다음 사건까지"를 눌러 시간을 넘기세요.'))); return; }
    const whoOf = c => c.shop ? S.shopOf(s, c.shop).name + ' 주인' : `주민 ${c.who}`, timed = s.difficulty !== 'easy', left = c => c.wait > 1 ? `${c.wait - 1}주` : '곧 떠남';
    const face = c => svg('portrait', Art.portrait(c.shop || c.who, c.kind === 'rescue' || c.what === 'stall'));
    const kind = { expand: '확장 대출', rescue: '급한 대출', resident: '주민 대출', spec: '권리금 투자 대출', maturity: '만기' }[c.kind], who = whoOf(c);
    const f = el.cards.contains(document.activeElement) && document.activeElement.dataset.f;
    const card = h('section', { class: 'doc', 'aria-label': `${who} ${kind}` });
    const act = o => () => { if (stamping) return;
      const go = () => { stamping = false; const r = S.answer(s, c.id, o.id); msg = r.why || ''; learn(); draw(); save(); };
      if (calmMotion.matches) return go();
      stamping = true; card.append(h('div', { class: 'stamp ' + o.id }, o.label)); card.querySelectorAll('button').forEach(b => { b.disabled = true; }); setTimeout(go, 520); };
    card.append(h('div', { class: 'who' }, face(c), h('span', { class: 'kind' }, kind), h('h3', {}, who), h('p', { class: 'sum' }, S.money(c.amount)), timed && h('p', { class: c.wait > 1 ? 'dim' : 'bad' }, c.wait > 1 ? `${left(c)} 더 기다립니다` : '곧 떠납니다')),
      h('div', { class: 'talk' }, h('blockquote', {}, `"${c.say}"`), h('ul', { class: 'clues' }, c.clueText.map(t => h('li', {}, t)))),
      h('div', { class: 'offers' }, S.offers(s, c).map(o => { const poor = o.amount && s.vault <= o.amount, off = o.off;
        return h('button', { class: 'offer ' + o.id, 'data-f': o.id, disabled: poor || off, onclick: act(o) }, h('b', {}, o.label + (o.amount && o.amount !== c.amount ? ` · ${S.money(o.amount)}` : '')), h('span', {}, poor ? '금고 돈이 모자랍니다.' : off ? '규제 중에는 쓸 수 없습니다.' : o.text)); })));
    const line = s.cards.length > 1 && h('div', { class: 'line', role: 'group', 'aria-label': '기다리는 손님' }, s.cards.map(k => h('button', { 'data-f': k.id, 'aria-pressed': String(k === c), 'aria-label': `${whoOf(k)} 서류 보기`, onclick: () => { if (!stamping) { chosen = k.id; drawCards(); } } }, face(k), timed && h('span', { class: k.wait > 1 ? null : 'bad' }, left(k)))));
    el.cards.replaceChildren(...[line, card].filter(Boolean));
    if (f) el.cards.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true });
  }
  const BIG = ['event', 'notice', 'unlock', 'crisis', 'close', 'warn']; // 멈춰서 볼 만한 소식
  function drawTicker() { // 최신 소식 한 줄. 이번 달에 큰일이 있었으면 그것부터
    const n = s.news.filter(n => BIG.includes(n.kind) && n.y === s.year && n.m === s.month).pop() || s.news[s.news.length - 1], bad = n && /crisis|close|warn/.test(n.kind);
    el.ticker.className = bad ? 'alert' : ''; el.ticker.replaceChildren(svg('icon', Art.icon('paper')), h('b', {}, bad ? '속보' : '소식'), h('span', { class: 'line1' }, n ? `${n.m}월 ${n.text}` : ''), h('span', { class: 'more' }, '모두 보기'));
  }

  // ---- 책상 위로 펼치는 종이: 소식, 금고, 공약, 되감기, 정책 ----
  function toggle(id) {
    const opener = document.activeElement; panel = panel === id ? null : id; el.panel.dataset.key = ''; drawPanel(); drawSlots();
    if (panel) { el.opener = opener; el.panel.querySelector('.close')?.focus({ preventScroll: true }); } else back();
  }
  function back() { const o = el.opener; if (o && o.dataset && o.dataset.p) el.slots.querySelector(`[data-p="${o.dataset.p}"]`)?.focus(); else if (o && o.isConnected) o.focus({ preventScroll: true }); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && view === 'play' && panel && !dexBox.open) toggle(panel); });
  function drawPanel() {
    el.panel.hidden = !panel; if (!panel) { el.panel.replaceChildren(); el.panel.dataset.key = ''; return; }
    const key = panel === 'rewind' ? `rewind/${s.month}/${rewinds}` : ''; if (key && el.panel.dataset.key === key) return; // 달을 고르는 중에 바뀌지 않게
    const focus = el.panel.contains(document.activeElement) && document.activeElement.dataset.f, top = el.panel.querySelector('.news')?.scrollTop || 0;
    const [name, ...body] = panel === 'news' ? newsPage() : panel === 'money' ? moneyPage() : panel === 'pledges' ? pledgePage() : panel === 'rewind' ? rewindPage() : policyPage(panel.slice(2));
    el.panel.dataset.key = key; el.panel.className = 'paperbox'; el.panel.setAttribute('role', 'region'); el.panel.setAttribute('aria-label', name);
    el.panel.replaceChildren(h('div', { class: 'dexhead' }, h('h2', {}, name), h('button', { class: 'close', 'data-f': 'close', onclick: () => toggle(panel) }, '닫기')), ...body.filter(Boolean));
    const list = el.panel.querySelector('.news'); if (list) list.scrollTop = top;
    if (focus) el.panel.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
  }
  const newsPage = () => ['마을 소식', h('ul', { class: 'news', tabindex: '0', 'data-f': 'news', 'aria-label': '마을 소식' }, s.news.slice(-60).reverse().map(n => h('li', { class: n.kind }, h('span', { class: 'dim' }, `${n.y}년 ${n.m}월 `), n.text)))];
  function moneyPage() {
    const diff = S.equity(s) - s.base.equity, L = S.loansTotal(s), row = (a, b, c) => [h('dt', {}, a), h('dd', { class: c }, b)];
    return ['금고 장부', h('dl', { class: 'nums' }, row('금고 돈', S.money(s.vault), s.vault < 3000 ? 'bad' : null),
      row('빌려준 돈', S.money(L)), row('그중 변동금리', `${L ? Math.round(S.varTotal(s) / L * 100) : 0}%`), row('주민 예금', S.money(s.deposits)), s.bond ? row('갚을 은행채', S.money(s.bond), 'bad') : null,
      row('받는 이자(월)', S.money(S.monthlyIn(s))), row('주는 이자(월)', S.money(S.monthlyOut(s))), row('재산, 연초보다', signed(diff), diff >= 0 ? 'good' : 'bad'))];
  }
  const pledgePage = () => [`올해 공약 (난이도 ${S.DIFF[s.difficulty].name})`, h('ul', { class: 'pledges' }, pledgeLines().map(p => h('li', {}, h('b', { class: p.ok ? 'good' : 'bad' }, p.ok ? '지키는 중 ' : '기준 밖 '), p.name, h('div', { class: 'dim' }, p.rule), h('div', {}, p.long))),
    h('li', {}, h('b', { class: s.lent >= S.T.minLoans ? 'good' : null }, s.lent >= S.T.minLoans ? '채움 ' : '진행 중 '), `본업: 새 대출 ${s.lent}/${S.T.minLoans}건`)), h('p', { class: 'dim' }, '10~12월 평균으로 판정합니다.')];
  function policyPage(id) {
    const P = S.POLICIES[id], used = s.used.includes(id), why = used ? policyState(id) : S.policyBlock(s, id);
    return [P.name, h('div', { class: 'bill' }, svg('icon', Art.icon(id)), h('div', {}, h('p', {}, P.good), h('p', { class: 'bad' }, P.cost))),
      h('div', { class: 'row' }, h('button', { class: 'main', 'data-f': 'go', disabled: !!why, onclick: () => { const r = S.activate(s, id); msg = r.why || `${josa(P.name)} 발동했습니다.`; learn(); toggle(panel); draw(); save(); } }, '발동'), h('span', { class: 'dim' }, why || '올해 한 번 쓸 수 있습니다.'))];
  }
  const rewindPage = () => ['되감기', h('p', { class: 'dim' }, '그달 초의 금고, 대출, 금리로 되돌아갑니다. 그 뒤에 한 일은 없던 일이 됩니다.'), rewindControl(), ghostPage()];
  function compare(old, now) {
    const cell = m => m.shops.map(x => x.open ? `${x.name} ${x.staff}명` : `${x.name} 폐업`).join(', ');
    const rows = [['일하는 주민', m => `${m.jobs}명`], ['빵값', m => `${m.bread.toLocaleString('ko-KR')}원`], ['금고 돈', m => S.money(m.vault)], ['은행 재산', m => S.money(m.equity)], ['대출금리', m => `${m.loanRate}%`], ['예금금리', m => `${m.depRate}%`], ['가게 직원', cell]];
    return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '되감기 전'), h('th', {}, '지금'))), h('tbody', {}, rows.map(([n, f]) => h('tr', {}, h('th', {}, n), h('td', {}, f(old)), h('td', {}, f(now))))));
  }
  function ghostPage() {
    if (!ghost) return null;
    const last = s.history[s.history.length - 1], old = last && ghost.history.find(x => x.month === last.month);
    if (!last || last.month < ghost.from) return h('p', { class: 'dim' }, `${ghost.from}월이 끝나면 되감기 전 마을과 비교해 보여줍니다.`);
    return h('div', { class: 'ghost' }, h('h3', {}, `두 마을 비교 (${last.month}월 말)`), old ? compare(old, last) : h('p', { class: 'dim' }, '되감기 전에는 여기까지 가보지 않았습니다. 이제부터는 새로운 길입니다.'));
  }
  function rewindControl(def) {
    const left = rewindsLeft(), months = Object.keys(snaps).filter(k => k !== 'start').map(Number);
    const sel = h('select', { 'aria-label': '돌아갈 달', 'data-f': 'sel' }, months.map(m => h('option', { value: String(m) }, `${m}월 초`)));
    sel.value = String(def && months.includes(def) ? def : months[Math.max(0, months.length - 2)]); // 이번 달이 아니라 지난달을 먼저 고른다
    return h('div', { class: 'row' }, sel, h('button', { class: 'main', 'data-f': 'back', disabled: left <= 0, onclick: () => rewind(+sel.value) }, '되감기'), h('span', { class: 'dim' }, left === Infinity ? '무제한' : `${left}번 남음`));
  }
  function draw() {
    if (el.depShown !== s.depUnlocked) buildPolicy();
    drawTop(); drawScene(); drawMoney(); drawPledges(); drawSlots(); drawReason(); drawCards(); drawTicker(); drawPanel();
  }

  // ---- 한 해의 결과 ----------------------------------------------------------
  function finish() {
    view = 'result'; learn(); save();
    const j = S.judge(s), n = window.paper(s), last = s.history[s.history.length - 1], old = ghost && ghost.history.find(x => x.month === last.month);
    const mean = { jobs: `평균 ${j.mean.jobs.toFixed(1)}명`, price: `평균 ${(j.mean.price / s.base.price * 100 - 100).toFixed(1)}% 변화`, bank: `평균 ${signed(j.mean.equity - s.base.equity)}` };
    const heading = s.dead ? '은행이 문을 닫았습니다' : j.cleared ? '총괄 은행장으로 완주했습니다' : j.promoted ? `${S.RANKS[s.rank + 1].name}으로 승진합니다` : j.stars ? '1년을 잘 마쳤습니다' : '별을 받지 못했습니다';
    const next = () => { S.finishYear(s); setup(); };
    show(h('div', { class: 'result' }, h('header', {}, h('h1', { tabindex: '-1' }, heading),
      h('p', {}, `난이도 ${S.DIFF[s.difficulty].name} · 이번에 얻은 별 ${j.stars}개 · 모은 별 ${starText(j.total)}`)),
      h('article', { class: 'gazette' }, h('div', { class: 'mast' }, h('b', {}, '마을경제신문'), h('span', {}, `호외 · ${s.year}년 ${s.month}월`)), h('h2', {}, n.head), svg('scene', Art.street(s)), h('p', {}, n.body), h('p', { class: 'real' }, h('b', {}, '현실에서는 '), n.real)),
      h('div', { class: 'stack' }, h('div', { class: 'paperbox' }, h('ul', { class: 'pledges' }, j.result.map(r => h('li', {}, h('b', { class: r.ok ? 'good' : 'bad' }, r.ok ? '지킴 ' : '못 지킴 '), S.PLEDGES[r.id].name, h('div', { class: 'dim' }, s.dead ? '은행이 문을 닫으면 공약은 모두 실패합니다.' : `${ruleOf(r.id, s)} · ${mean[r.id]}`))),
        !s.dead && h('li', {}, h('b', { class: j.worked ? 'good' : 'bad' }, j.worked ? '채움 ' : '못 채움 '), `본업: 새 대출 ${s.lent}/${S.T.minLoans}건`))),
      j.broke && h('div', { class: 'paperbox' }, h('p', {}, h('b', {}, `${j.broke}월부터 무너지기 시작했습니다. `), h('span', { class: 'dim' }, '금리의 효과는 늦게 나타나니, 몇 달 앞으로 돌아가 보는 것도 좋습니다.')),
        h('ul', { class: 'why' }, s.news.filter(k => k.y === s.year && k.m === j.broke && k.kind !== 'term').slice(-3).map(k => h('li', {}, k.text))), rewindControl(j.broke)),
      old ? h('details', { class: 'paperbox' }, h('summary', {}, '되감기 전 마을과 비교'), compare(old, last)) : null,
      h('div', { class: 'row' }, j.cleared ? h('button', { class: 'main big', onclick: () => { forget(); title(); } }, '새 마을에서 한 판 더') : j.stars ? h('button', { class: 'main big', onclick: next }, j.promoted ? '새 자리로' : '다음 해로') : null,
        !j.promoted && h('button', { class: j.stars ? null : 'main big', onclick: retry }, '이 해를 처음부터 다시'), h('button', { onclick: openDex }, dexCount())))));
    app.querySelector('h1').focus({ preventScroll: true });
  }

  // ---- 시간 ---------------------------------------------------------------
  function brake(before, cards) { // 결정할 순간이 오면 빨리감기를 멈춘다
    const fresh = s.news.filter(n => !before.has(n) && BIG.includes(n.kind));
    if (!fresh.length && !s.cards.some(c => !cards.has(c) || c.wait <= 1)) return;
    fast = false;
    if (s.difficulty === 'easy' && fresh.length) { speed = 0; msg = '새 소식이 있어 멈췄습니다. "보통"이나 "다음 사건까지"를 누르세요.'; }
  }
  let last = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(250, now - last); last = now;
    if (view !== 'play' || speed === 0 || waiting() || stamping || document.hidden) return;
    clock += dt * (fast ? FAST : speed);
    if (clock >= WEEK_MS) {
      clock = 0; const month = s.month, before = new Set(s.news), cards = new Set(s.cards); S.step(s); learn();
      if (s.dead || s.ended) { finish(); return; }
      if (s.month !== month) snaps[s.month] = S.clone(s);
      if (fast) brake(before, cards);
      draw(); save();
    } else drawTop();
  }, 100);

  window.Game = { get state() { return s; }, get view() { return view; } }; // 확인용
  title();
})();
