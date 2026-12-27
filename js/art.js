// 그림. 마을 상태를 받아 SVG 글자열을 돌려준다. 이미지 파일은 쓰지 않는다.
(function (root) {
  const S = root.Sim;
  const hash = t => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const SKIN = ['#f6d3b3', '#efc09a', '#e2a97f', '#f9dcc4'], HAIR = ['#2d2422', '#4a3026', '#6b4226', '#1f2430', '#8a5a34'];
  const WEAR = ['#d9583b', '#3b7ea1', '#5a9367', '#e0a030', '#7d5ba6', '#c8527a', '#4c6a92', '#2f8f83'];
  const rect = (x, y, w, h, f, more) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${more || ''}/>`;
  const text = (x, y, t, size, fill, more) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill || '#2b2118'}" text-anchor="middle" ${more || ''}>${t}</text>`;

  // ---- 인물: 폭 60, 키 118 안에 그린다. 머리 가운데가 (30, 26) ----
  const LOOK = {
    bakery: { skin: 0, hair: 1, wear: '#f4efe6', style: 'short', hat: 'chef', apron: '#d9583b' },
    flower: { skin: 3, hair: 2, wear: '#8fbf7f', style: 'long', hat: 'bloom', apron: '#f2f0e4' },
    diner: { skin: 1, hair: 0, wear: '#c9422e', style: 'bun', hat: 'band', apron: '#f4efe6' },
    tools: { skin: 1, hair: 5, wear: '#4c6a92', style: 'short', hat: 'cap', beard: true, apron: '#8a6a3f' },
    clothes: { skin: 0, hair: 3, wear: '#7d5ba6', style: 'bob', glasses: true },
  };
  function person(id, o) {
    o = o || {}; const h = hash(id), L = LOOK[id] || { skin: h % 4, hair: (h >>> 3) % 5, wear: WEAR[(h >>> 5) % 8], style: ['short', 'long', 'bob', 'bun'][(h >>> 8) % 4], glasses: h % 7 === 0 };
    const skin = SKIN[L.skin], hair = L.hair === 5 ? '#9b9b98' : HAIR[L.hair], wear = o.wear || L.wear, sad = o.mood === 'sad';
    let g = '';
    if (L.style === 'long') g += `<path d="M12 24 Q10 58 17 60 H43 Q50 58 48 24Z" fill="${hair}"/>`;
    if (L.style === 'bob') g += `<path d="M11 24 Q9 46 15 47 H45 Q51 46 49 24Z" fill="${hair}"/>`;
    if (o.sit) g += rect(16, 84, 12, 10, '#3a4458') + rect(32, 84, 12, 10, '#3a4458') + rect(16, 92, 9, 18, '#3a4458') + rect(35, 92, 9, 18, '#3a4458');
    else if (!o.bust) g += rect(19, 86, 9, 26, '#3a4458', 'rx="3"') + rect(32, 86, 9, 26, '#3a4458', 'rx="3"') + `<path d="M17 112h12v5H17zM31 112h12v5H31z" fill="#2b2118"/>`;
    g += `<path d="M10 92 V62 Q10 48 24 47 H36 Q50 48 50 62 V92 Z" fill="${wear}"/>` + rect(25, 40, 10, 12, skin);
    g += `<path d="M10 62 q-6 12 -2 24" stroke="${wear}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M50 62 q6 12 2 24" stroke="${wear}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
    if (L.apron || o.apron) g += `<path d="M18 58 H42 V92 H18Z" fill="${L.apron || o.apron}"/><path d="M20 58 L24 47 M40 58 L36 47" stroke="${L.apron || o.apron}" stroke-width="3"/>`;
    g += `<circle cx="30" cy="26" r="18" fill="${skin}"/>`;
    g += `<path d="M12 26 Q10 6 30 6 Q50 6 48 26 Q44 15 33 15 Q19 14 12 26Z" fill="${hair}"/>`;
    if (L.style === 'bun') g += `<circle cx="30" cy="4" r="7" fill="${hair}"/>`;
    g += `<circle cx="23" cy="27" r="2" fill="#2b2118"/><circle cx="37" cy="27" r="2" fill="#2b2118"/><circle cx="18" cy="33" r="3" fill="#e98f7a" opacity=".45"/><circle cx="42" cy="33" r="3" fill="#e98f7a" opacity=".45"/>`;
    g += sad ? `<path d="M25 37 q5 -5 10 0" stroke="#7a3b2c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M19 21l7 -2M41 21l-7 -2" stroke="${hair}" stroke-width="2"/>` : `<path d="M24 34 q6 6 12 0" stroke="#7a3b2c" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    if (L.beard) g += `<path d="M20 33 q10 -5 20 0 q-3 6 -10 3 q-7 3 -10 -3" fill="${hair}"/>`;
    if (L.glasses) g += `<g fill="none" stroke="#2b2118" stroke-width="1.6"><circle cx="23" cy="27" r="5.5"/><circle cx="37" cy="27" r="5.5"/><path d="M28.500 27h3"/></g>`;
    if (L.hat === 'chef') g += `<path d="M15 12 V4 Q8 -8 19 -11 Q30 -20 41 -11 Q52 -8 45 4 V12Z" fill="#fff" stroke="#d8d0c0"/>`;
    if (L.hat === 'cap') g += `<path d="M12 16 Q14 0 30 0 Q46 0 48 16 H56 V19 H12Z" fill="#c98a2b"/>`;
    if (L.hat === 'band') g += `<path d="M12 18 Q30 6 48 18 V12 Q30 0 12 12Z" fill="#fff"/>`;
    if (L.hat === 'bloom') g += [0, 72, 144, 216, 288].map(a => `<circle cx="${45 + 5 * Math.cos(a / 57.3)}" cy="${12 + 5 * Math.sin(a / 57.3)}" r="4" fill="#f08bab"/>`).join('') + '<circle cx="45" cy="12" r="3" fill="#ffd45e"/>';
    return g;
  }
  const at = (x, y, k, g, more) => `<g transform="translate(${x} ${y}) scale(${k})" ${more || ''}>${g}</g>`;
  const portrait = (id, sad) => `<svg viewBox="-4 -22 68 104" aria-hidden="true">${person(id, { bust: true, mood: sad ? 'sad' : '' })}</svg>`;

  // ---- 가게 ----
  const SHOP = {
    bakery: { wall: '#f3c98b', dark: '#a8662f', a: '#d9583b', b: '#fff4e2' },
    flower: { wall: '#bfe0c4', dark: '#3f7a56', a: '#ef7f9f', b: '#fff4f6' },
    diner: { wall: '#f1a889', dark: '#8c3526', a: '#c9422e', b: '#ffe9b8' },
    tools: { wall: '#b9c6d3', dark: '#3e566f', a: '#3e6f9e', b: '#e8eef3' },
    clothes: { wall: '#d5c3e6', dark: '#5f4585', a: '#7d5ba6', b: '#f6effc' },
  };
  function goods(id) { // 진열창 아래 놓인 물건
    if (id === 'bakery') return [0, 1, 2, 3].map(i => `<ellipse cx="${36 + i * 23}" cy="107" rx="10" ry="6" fill="#c98238"/><path d="M${31 + i * 23} 105l4 4M${36 + i * 23} 103l4 4" stroke="#8a5320" stroke-width="1.500"/>`).join('');
    if (id === 'flower') return ['#ef5f86', '#ffd45e', '#8f6bd1', '#f4874b'].map((c, i) => `<path d="M${36 + i * 23} 112v-12" stroke="#3f7a56" stroke-width="3"/><circle cx="${36 + i * 23}" cy="98" r="7" fill="${c}"/><circle cx="${36 + i * 23}" cy="98" r="2.500" fill="#fff7d8"/>`).join('');
    if (id === 'diner') return [0, 1, 2].map(i => `<path d="M${32 + i * 32} 100h22q-2 12 -11 12t-11 -12" fill="#fff"/><path d="M${39 + i * 32} 96q-3 -4 0 -8M${46 + i * 32} 96q-3 -4 0 -8" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>`).join('');
    if (id === 'tools') return `<path d="M34 112l14 -16" stroke="#8a5a34" stroke-width="4"/>${rect(42, 90, 16, 7, '#59636e', 'transform="rotate(40 50 94)"')}<circle cx="82" cy="104" r="8" fill="none" stroke="#59636e" stroke-width="5"/>${rect(102, 98, 16, 14, '#c98a2b')}`;
    return ['#c8527a', '#3b7ea1', '#e0a030'].map((c, i) => `<path d="M${32 + i * 32} 94l6 -4h10l6 4 -4 6 -2 -2v14h-10v-14l-2 2z" fill="${c}"/>`).join('');
  }
  function shop(s, x, i) { // 폭 200, 바닥이 y=0이 되도록 위로 쌓는다
    const c = SHOP[x.id], floors = s.rank, H = 160, up = (floors - 1) * 62, open = x.open;
    const why = (k, label, inner) => `<g class="hot" data-shop="${x.id}" data-k="${k}" role="button" tabindex="0" aria-label="${label}">${inner}</g>`;
    let g = `<ellipse cx="100" cy="3" rx="108" ry="7" fill="#000" opacity=".12"/>`;
    for (let f = 1; f < floors; f++) { // 위층
      const y = -H - f * 62;
      g += rect(8, y, 184, 64, open ? c.wall : '#c3bfb8') + rect(4, y - 2, 192, 6, c.dark);
      for (let w = 0; w < 4; w++) g += rect(24 + w * 41, y + 16, 28, 32, open && x.staff > 0 ? '#ffe9a8' : '#8fa5b3', `stroke="${c.dark}" stroke-width="3"`) + rect(37 + w * 41, y + 16, 2, 32, c.dark);
    }
    g += rect(0, -H, 200, H, open ? c.wall : '#c3bfb8') + `<path d="M0 -20h200v20H0z" fill="${c.dark}" opacity=".35"/>`;
    if (floors === 1) g += `<path d="M-8 ${-H} L20 ${-H - 34} H180 L208 ${-H}Z" fill="${c.dark}"/><path d="M20 ${-H - 34}h160l6 7H14z" fill="#fff" opacity=".18"/>`;
    g += rect(30, -H + 6, 140, 28, c.dark, 'rx="5"') + text(100, -H + 26, x.name, 18, '#fff', 'font-weight="700"');
    if (!open) {
      g += why('staff', `${x.name} 폐업, 이유 보기`, rect(14, -118, 172, 118, '#9aa0a3') + Array.from({ length: 11 }, (_, k) => rect(14, -114 + k * 10.500, 172, 2, '#7d8386')).join('') + rect(56, -84, 88, 40, '#fff', 'stroke="#a32a2a" stroke-width="3" transform="rotate(-4 100 -64)"') + text(100, -57, '폐업', 22, '#a32a2a', 'font-weight="800" transform="rotate(-4 100 -64)"'));
    } else {
      // 진열창 안에 직원이 보인다
      let win = rect(14, -104, 124, 76, x.staff ? '#fff1c4' : '#a9bcc6', `stroke="${c.dark}" stroke-width="4"`);
      const team = s.residents.filter(r => r.job === x.id), n = team.length, gap = Math.min(28, 104 / Math.max(1, n));
      win += `<svg x="16" y="-102" width="120" height="72" viewBox="0 0 120 72">${team.map((r, k) => at(4 + k * gap, 12, 0.55, person(r.name, { bust: true, apron: c.a }))).join('')}</svg>`;
      if (x.extra) win += `<g transform="translate(122 -90)"><circle r="8" fill="none" stroke="#59636e" stroke-width="5" stroke-dasharray="4 2.300"/><circle r="4" fill="#59636e"/></g>`;
      win += `<g transform="translate(0 -138)">${rect(16, 104, 120, 8, c.dark)}${goods(x.id)}</g>`;
      g += why('staff', `${x.name} 직원 ${x.staff}명, 이유 보기`, win);
      g += rect(148, -98, 40, 98, c.dark, 'rx="3"') + rect(154, -90, 28, 46, '#cfe3ea') + `<circle cx="156" cy="-34" r="3" fill="#ffd45e"/>`;
      g += `<g>${Array.from({ length: 10 }, (_, k) => `<path d="M${k * 20} -126h20v16q-10 10 -20 0z" fill="${k % 2 ? c.b : c.a}"/>`).join('')}</g>`;
      const won = (Math.round(x.price0 * x.price / 50) * 50).toLocaleString('ko-KR'), trend = x.price > 1.05 ? '#a32a2a' : x.price < 0.95 ? '#235a9c' : '#2b2118';
      g += why('price', `${x.name} 가격 ${won}원, 이유 보기`, rect(140, -76, 58, 26, '#fffdf4', 'stroke="#2b2118" stroke-width="2" rx="3"') + text(169, -58, won, won.length > 5 ? 14 : 16, trend, 'font-weight="700"'));
      if (x.ratio < 0.8) g += rect(20, -46, 40, 15, '#fffdf4', 'stroke="#235a9c" rx="2"') + text(40, -35, '한산', 11, '#235a9c');
    }
    if (x.shadow) g += why('flag', `${x.name} 사채 사용 중, 이유 보기`, [[8, -150, -8], [150, -46, 9], [64, -30, 5]].map(([a, b, r]) => `<g transform="translate(${a} ${b}) rotate(${r})">${rect(0, 0, 44, 26, '#d22f27')}${text(22, 12, '급전', 11, '#fff', 'font-weight="800"')}${text(22, 22, '당일 대출', 8, '#ffe27a')}</g>`).join(''));
    if (s.rank >= 3 && s.premium > 1.08 && open) g += `<g transform="translate(26 ${-H - up - 26})">${rect(0, 0, 148, 24, '#ffd45e', 'stroke="#a8662f" stroke-width="2"')}${text(74, 17, `권리금 +${Math.round((s.premium - 1) * 100)}%`, 14, '#8c3526', 'font-weight="800"')}</g>`;
    if (open) { // 가게 앞 줄
      const q = Math.max(0, Math.min(9, Math.round((x.ratio - 0.88) * 20)));
      const line = Array.from({ length: q }, (_, k) => at(128 - k * 17, -46, 0.52, person(`${x.id}${k}${s.month % 3}`), `class="bob" style="animation-delay:${-(k * 0.23).toFixed(2)}s"`)).reverse().join('');
      g += why('queue', `${x.name} 앞 줄 ${q}명, 이유 보기`, rect(0, -26, 146, 44, 'transparent') + line);
    }
    return `<g transform="translate(${36 + i * 226} 356)">${g}</g>`;
  }

  // ---- 거리 전체 ----
  const SEASON = m => m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall';
  function tree(x, y, k, m) {
    const c = { winter: ['#dfe8ec', '#c9d8df'], spring: ['#f6b5c8', '#ef9ab4'], summer: ['#5fa463', '#478a4e'], fall: ['#e08a3c', '#c96a2a'] }[SEASON(m)];
    return at(x, y, k, `${rect(-5, -46, 10, 46, '#7a5232')}<circle cx="0" cy="-70" r="30" fill="${c[0]}"/><circle cx="-20" cy="-54" r="20" fill="${c[1]}"/><circle cx="20" cy="-56" r="21" fill="${c[1]}"/>`);
  }
  function street(s) {
    const on = id => S.active(s, id), se = SEASON(s.month), W = 1420, X = 1200, // X: 화면이 넓을 때 양옆으로 더 그려두는 폭
      y0 = [0, 104, 56, 10][s.rank]; // 건물이 높아질수록 하늘을 넓게 잡는다
    const dry = on('drought'), gloom = on('squeeze') || on('hike') || on('correction');
    const sky = dry ? ['#f2b45c', '#fbe3ad'] : gloom ? ['#8697a8', '#cdd6dc'] : { winter: ['#a9c8de', '#eaf2f6'], spring: ['#8fcdea', '#eaf7ee'], summer: ['#58b4e5', '#d5f0f7'], fall: ['#8dbbd9', '#fbeacb'] }[se];
    const ground = se === 'winter' ? '#eef3f5' : dry ? '#d9b77a' : '#a9cf86';
    let g = `<defs><linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="440"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>${rect(-X, -900, W + 2 * X, 1340, 'url(#sky)')}`;
    g += gloom ? '' : `<circle cx="1290" cy="${y0 + 52}" r="${dry ? 46 : 30}" fill="${dry ? '#ef6a33' : '#ffe07a'}"/>`;
    const cloud = (x, y, k) => at(x, y0 + y * 0.6, k, `<path d="M0 30 q-22 0 -20 -16 q2 -14 18 -12 q8 -18 28 -12 q18 -10 28 6 q22 -4 22 16 q0 18 -20 18z" fill="${gloom ? '#6f7f8e' : '#fff'}" opacity=".9"/>`);
    if (!dry) g += `<g class="drift">${cloud(180, 40, 1.1)}${cloud(640, 24, 0.9)}${cloud(1010, 52, 1.2)}${gloom ? cloud(400, 60, 1.4) + cloud(850, 70, 1.3) + cloud(1240, 34, 1.4) : ''}</g>`;
    g += `<path d="M${-X} 300 H0 Q180 190 380 270 T780 250 T1140 262 T1420 230 H${W + X} V360 H${-X}Z" fill="${se === 'winter' ? '#d3e1e8' : dry ? '#c9a566' : '#8fbf83'}"/>`;
    if (s.rank >= 2) for (let i = -10; i < 22; i++) g += rect(20 + i * 120, 250 - ((i + 70) * 53 % 70) - (s.rank - 2) * 34, 64, 120, i % 2 ? '#9fb2c0' : '#b1c1cc', 'opacity=".7"'); // 승진하면 뒤쪽에 빌딩이 선다
    g += rect(-X, 340, W + 2 * X, 100, ground) + rect(-X, 356, W + 2 * X, 34, '#d9d0c2') + rect(-X, 390, W + 2 * X, 50, '#5d6166') + Array.from({ length: 42 }, (_, i) => rect(20 + (i - 13) * 92, 412, 46, 5, '#e9e4d6')).join('');
    if (se === 'winter') g += `<g fill="#fff" class="snow">${Array.from({ length: 110 }, (_, i) => `<circle cx="${(i * 137) % (W + 1600) - 800}" cy="${(i * 71) % 430 - 100}" r="${2 + i % 3}"/>`).join('')}</g>`;
    const fade = s.vital < 0.93 ? ` style="filter:saturate(${Math.max(0.35, (s.vital - 0.6) * 2.4).toFixed(2)})"` : ''; // 투자가 없으면 거리가 바랜다
    g += `<g${fade}>${s.shops.map((x, i) => shop(s, x, i)).join('')}</g>`;
    if (on('festival')) for (let i = 0; i < 5; i++) g += `<path d="M${20 + i * 230} 150 q115 50 230 0" stroke="#8c3526" stroke-width="2" fill="none"/>` + Array.from({ length: 9 }, (_, k) => { const t = (k + 0.5) / 9, px = 20 + i * 230 + 230 * t, py = 150 + 100 * t * (1 - t); return `<path d="M${px - 9} ${py}h18l-9 16z" fill="${['#d9583b', '#ffd45e', '#3b7ea1', '#5a9367'][k % 4]}"/>`; }).join('');
    // 공원: 일이 없는 주민
    const idle = s.residents.filter(r => !r.job), stall = s.residents.filter(r => r.job === 'stall');
    g += rect(1168, 340, 252, 50, se === 'winter' ? '#e4ecef' : '#8fbf6f') + tree(1200, 352, 1.1, s.month) + tree(1392, 350, 0.9, s.month);
    g += text(1296, 250, `공원 · 일이 없는 주민 ${idle.length}명`, 16, '#2b2118', 'font-weight="700" paint-order="stroke" stroke="#fff" stroke-width="4"');
    if (!stall.length || idle.length) g += rect(1222, 348, 150, 7, '#8a5a34') + rect(1232, 355, 6, 18, '#5d4027') + rect(1356, 355, 6, 18, '#5d4027');
    g += idle.slice(0, 8).map((r, k) => at(1222 + (k % 5) * 28 + (k > 4 ? 14 : 0), k > 4 ? 326 : 298, 0.56, person(r.name, { mood: 'sad', sit: k < 5 }))).join('');
    g += stall.slice(0, 3).map((r, k) => { const l = s.resLoans.find(l => l.who === r.name && l.warn); return `<g class="hot" data-shop="stall:${r.name}" data-k="stall" role="button" tabindex="0" aria-label="${r.name}의 수레${l ? ', 힘들어함' : ''}, 이유 보기">${at(1190 + k * 76, 392, 1, `${rect(0, -34, 60, 30, '#e0a030', 'stroke="#8a5a34" stroke-width="3"')}<circle cx="12" cy="0" r="7" fill="#3a3430"/><circle cx="48" cy="0" r="7" fill="#3a3430"/>${at(16, -84, 0.5, person(r.name, { mood: l ? 'sad' : '' }))}<path d="M-4 -78h68l-8 -14H4z" fill="#d9583b"/>${rect(0, -78, 3, 46, '#8a5a34')}${rect(57, -78, 3, 46, '#8a5a34')}${rect(0, -34, 60, 30, '#e0a030', 'stroke="#8a5a34" stroke-width="3"')}${text(30, -14, '붕어빵', 14, '#5d2a14', 'font-weight="800"')}${l ? `<circle cx="58" cy="-84" r="11" fill="#a32a2a"/>${text(58, -78, '!', 17, '#fff', 'font-weight="800"')}` : ''}`)}</g>`; }).join('');
    return `<svg viewBox="0 ${y0} ${W} ${430 - y0}" preserveAspectRatio="xMidYMax meet" role="group" aria-label="마을 거리">${g}</svg>`;
  }

  // ---- 책상 위 물건 ----
  function safe(s) {
    const n = Math.max(0, Math.min(15, Math.round(s.vault / 1000))), low = s.vault < 3000;
    return `<svg viewBox="0 0 200 128" aria-hidden="true">${rect(4, 4, 192, 116, '#4b5560', 'rx="8"')}${rect(14, 14, 172, 96, low ? '#4a2320' : '#20272e', 'rx="4"')}${rect(20, 120, 24, 7, '#2f363d')}${rect(156, 120, 24, 7, '#2f363d')}`
      + Array.from({ length: n }, (_, k) => { const c = k % 5, r = Math.floor(k / 5); return `<g transform="translate(${22 + c * 32} ${84 - r * 28})">${rect(0, 0, 28, 22, '#6fae74', 'rx="2" stroke="#3f7a56"')}${rect(10, 0, 8, 22, '#f0e3b2')}</g>`; }).join('')
      + (n ? '' : text(100, 68, '비었음', 18, '#ff9a86', 'font-weight="700"')) + '</svg>';
  }
  function dial(v, min, max) {
    const a = t => Math.PI * (1 - (t - min) / (max - min)), pt = (t, r) => `${(70 + r * Math.cos(a(t))).toFixed(1)} ${(70 - r * Math.sin(a(t))).toFixed(1)}`;
    let g = `<path d="M10 70 A60 60 0 0 1 130 70Z" fill="#f8f1df" stroke="#6b4423" stroke-width="5"/>`;
    for (let t = min; t <= max; t++) g += `<path d="M${pt(t, 54)}L${pt(t, 46)}" stroke="#6b4423" stroke-width="2"/>` + ((t - min) % 2 === 0 ? `<text x="${pt(t, 37).split(' ')[0]}" y="${+pt(t, 37).split(' ')[1] + (t === min || t === max ? -4 : 4)}" font-size="11" text-anchor="middle" fill="#6b4423">${t}</text>` : '');
    return `<svg viewBox="4 4 132 74" aria-hidden="true">${g}<path d="M70 70L${pt(v, 50)}" stroke="#c9422e" stroke-width="4" stroke-linecap="round"/><circle cx="70" cy="70" r="7" fill="#6b4423"/></svg>`;
  }
  const ICON = {
    paper: '<path d="M5 8h25v26H8q-3 0 -3 -3z" fill="#fff8e2" stroke="#4a3a2c"/><path d="M30 14h5v17q0 3 -3 3h-2z" fill="#e5d8b8" stroke="#4a3a2c"/><path d="M9 13h17M9 18h8M9 22h8M9 26h17M9 30h17" stroke="#4a3a2c" stroke-width="2"/><path d="M20 17h6v6h-6z" fill="#d9583b"/>',
    rewind: '<circle cx="20" cy="21" r="14" fill="#fff8e2" stroke="#6b4423" stroke-width="3"/><path d="M20 13v8l6 4" stroke="#2b2118" stroke-width="3" fill="none"/><path d="M3 12l5 9 8 -6z" fill="#c9422e"/>',
    book: '<path d="M7 6h22q4 0 4 4v24H11q-4 0 -4 -4z" fill="#3b7ea1" stroke="#1f4c66"/><path d="M11 29h22v5H11q-3 -2 0 -5" fill="#fff8e2" stroke="#1f4c66"/><path d="M14 12h12v7H14z" fill="#ffd45e"/>',
    special: '<path d="M8 26h24v6H8zM10 19h20v6H10zM12 12h16v6H12z" fill="#ffd45e" stroke="#8a5a14"/><path d="M34 22v-14m-5 5l5 -5 5 5" stroke="#3f7a56" stroke-width="3" fill="none"/>',
    refi: '<path d="M6 22q8 -10 14 -4l4 3q8 -8 10 -2 0 4 -10 11h-10z" fill="#f0c09a" stroke="#8a5a34"/><path d="M20 6c-5 -6 -11 2 0 9 11 -7 5 -15 0 -9" fill="#d9583b"/>',
    guarantee: '<path d="M20 4l13 5v10q0 11 -13 17q-13 -6 -13 -17V9z" fill="#3b7ea1" stroke="#1f4c66"/><path d="M13 19l5 6 10 -11" stroke="#fff" stroke-width="3" fill="none"/>',
    bond: '<path d="M8 5h24v30H8z" fill="#fff8e2" stroke="#8a5a34"/><path d="M12 12h16M12 18h16" stroke="#8a5a34" stroke-width="2"/><circle cx="25" cy="27" r="5" fill="#c9422e"/>',
    voucher: '<path d="M3 12h34v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0 -6z" fill="#ef9ab4" stroke="#8c3550"/><path d="M26 12v16" stroke="#8c3550" stroke-dasharray="3 2"/>',
    convert: '<rect x="8" y="17" width="24" height="18" rx="3" fill="#e0a030" stroke="#6b4423"/><path d="M13 17v-5a7 7 0 0 1 14 0v5" stroke="#6b4423" stroke-width="3" fill="none"/><circle cx="20" cy="26" r="3" fill="#6b4423"/>',
    ltv: '<path d="M6 34V18l9 -8 9 8v16z" fill="#b1c1cc" stroke="#3e566f"/><circle cx="27" cy="25" r="9" fill="none" stroke="#c9422e" stroke-width="3"/><path d="M21 31l12 -12" stroke="#c9422e" stroke-width="3"/>',
  };
  const icon = id => `<svg viewBox="0 0 40 40" aria-hidden="true">${ICON[id]}</svg>`;
  root.Art = { street, portrait, safe, dial, icon };
})(window);
