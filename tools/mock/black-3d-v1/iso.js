/* 시안: 배치도 비스듬히 보기(3D 느낌). 방 자리 = web/plan-seocho.js PlanGeo 그대로, 보는 각도만 바꾼 SVG(3D 도구 · 외부 라이브러리 없음).
   X = x·cosθ − y·sinθ, Y = (x·sinθ + y·cosθ)·sinφ − 높이·cosφ. 글자는 화면 px 그대로(줄어들지 않음), 방 벽 기울기에 맞춰 살짝 눕힘(skewY). */
(function (G) {
  const NS = 'http://www.w3.org/2000/svg', esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 바깥 벽(방 자리를 감싸는 선, 여유 7). 본관은 A동 · B동 두 덩어리, A동은 계단 모양
  const OUT = {
    '본관': [[[33, 18], [177, 18], [177, 643], [33, 643]],
      [[388, 371], [496, 371], [496, 326], [660, 326], [660, 291], [797, 291], [797, 413], [833, 413], [833, 241], [1090, 241], [1090, 374], [1102, 374], [1102, 533], [1062, 533], [1062, 675], [278, 675], [278, 491], [388, 491]]],
    '신관': [[[18, 13], [1454, 13], [1454, 394], [18, 394]]]
  };
  const LV = { hot: 46, out: 32, ing: 22, job: 18, rdy: 8, sunk: 8 };   // 솟는 높이(도면 단위) = 급한 순서
  // cells: { '01': { no, k:상태, w:글자, tag, nm, hot, need, job } | { no, other:1 } }
  const kindOf = c => c.hot ? 'hot' : c.k === 'out' ? 'out' : c.k === 'ing' ? 'ing' : c.need || c.job ? 'job' : c.k === 'rdy' ? 'rdy' : 'sunk';
  function draw(o) {
    const geo = o.geo, th = (o.yaw || 14) * Math.PI / 180, ph = (o.tilt || 52) * Math.PI / 180, s = o.scale, C = Math.cos(th), Sn = Math.sin(th), T = Math.sin(ph), U = Math.cos(ph);
    const raw = (x, y, z) => [(x * C - y * Sn) * s, ((x * Sn + y * C) * T - (z || 0) * U) * s];
    const walls = OUT[o.name], all = walls.flat().flatMap(([x, y]) => [raw(x, y, 0), raw(x, y, -16)]);
    const x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1]));
    const P = (x, y, z) => { const p = raw(x, y, z); return [p[0] - x0 + o.x, p[1] - y0 + o.y]; }, pt = a => a.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    const poly = (a, cls, st) => `<polygon points="${pt(a)}" class="${cls}"${st ? ` style="${st}"` : ''}/>`;
    const skew = Math.atan2(Sn * T, C) * 180 / Math.PI;
    let h = '', bds = '';
    // 바닥판 + 뒤쪽 낮은 벽
    walls.forEach(w => { const n = w.length, bot = w.map(([x, y]) => P(x, y, -16));
      w.forEach(([x, y], i) => { const [a, b] = w[(i + 1) % n]; h += poly([P(x, y, 0), P(a, b, 0), P(a, b, -16), P(x, y, -16)], 'slabside'); });
      h += poly(w.map(([x, y]) => P(x, y, 0)), 'slab');
      w.forEach(([x, y], i) => { const [a, b] = w[(i + 1) % n]; const back = (b === y && a > x) || (a === x && b < y); if (back) h += poly([P(x, y, 0), P(a, b, 0), P(a, b, 26), P(x, y, 26)], 'wall'); }); });
    const boxes = [];
    (geo.features || []).forEach(f => { if (f.type === 'corridor') { h += poly([P(f.x, f.y), P(f.x + f.w, f.y), P(f.x + f.w, f.y + f.h), P(f.x, f.y + f.h)], 'cor'); if (f.w > f.h) { const c = P(f.x + f.w * (o.name === '본관' ? .36 : .43), f.y + f.h / 2); h += `<text class="lb" transform="translate(${c[0].toFixed(1)} ${c[1].toFixed(1)}) skewY(${skew.toFixed(2)})" dy=".35em">복도</text>`; } }
      if (f.type === 'core') boxes.push({ g: f, z: 14, core: f.label }); });
    Object.keys(o.cells).forEach(k => { const g = geo.rooms[k]; if (!g) return; const c = o.cells[k]; boxes.push({ g, k, c, kd: c.other ? 'oth' : kindOf(c), z: c.other ? 0 : LV[kindOf(c)] }); });
    // 뒤 → 앞 순서(가려짐이 맞게)
    const behind = (a, b) => (a.x + a.w <= b.x + 1 && a.y < b.y + b.h - 1) || (a.y + a.h <= b.y + 1 && a.x < b.x + b.w - 1), seen = new Set(), ord = [];
    const visit = b => { if (seen.has(b)) return; seen.add(b); boxes.forEach(a => { if (a !== b && behind(a.g, b.g)) visit(a); }); ord.push(b); };
    boxes.slice().sort((a, b) => (a.g.x * Sn + a.g.y * C) - (b.g.x * Sn + b.g.y * C)).forEach(visit);
    const fz = Object.assign({ no: 14, w: 12, nm: 12 }, o.font || {}), info = [];
    ord.forEach(b => { const i = 3, g = { x: b.g.x + i, y: b.g.y + i, w: b.g.w - 2 * i, h: b.g.h - 2 * i }, z = b.z, a = [g.x, g.y], c = [g.x + g.w, g.y + g.h];
      const top = [P(a[0], a[1], z), P(c[0], a[1], z), P(c[0], c[1], z), P(a[0], c[1], z)], mid = P(g.x + g.w / 2, g.y + g.h / 2, z);
      const at = `translate(${mid[0].toFixed(1)} ${mid[1].toFixed(1)}) skewY(${skew.toFixed(2)})`;
      if (b.kd === 'oth') { h += `<g class="oth">${poly(top, 'top')}<text class="no" transform="${at}" dy=".35em" style="font-size:${fz.no - 2}px">${esc(b.c.no)}</text></g>`; info.push({ k: b.k, oth: 1 }); return; }
      const sides = poly([P(a[0], c[1], z), P(c[0], c[1], z), P(c[0], c[1], 0), P(a[0], c[1], 0)], 'front') + poly([P(c[0], a[1], z), P(c[0], c[1], z), P(c[0], c[1], 0), P(c[0], a[1], 0)], 'right');
      if (b.core) { h += `<g class="core">${sides}${poly(top, 'top')}<text class="lb" transform="${at}" dy=".35em">${esc(b.core)}</text></g>`; return; }
      const cl = b.c, wpx = g.w * C * s, dpx = g.h * C * T * s, lines = [['no', cl.no, fz.no]];
      const cx = draw.cx || (draw.cx = document.createElement('canvas').getContext('2d')), tw = t => { cx.font = `700 ${fz.w}px ${getComputedStyle(document.body).fontFamily}`; return cx.measureText(t).width; };
      if (cl.w) (tw(cl.w) > wpx - 5 && / /.test(cl.w) ? cl.w.split(' ') : [cl.w]).forEach(t => lines.push(['w', t, fz.w]));   // 좁으면 낱말 단위 두 줄(지금 평면 칸과 같은 규칙)
      if (cl.nm) lines.push(['nm', cl.nm, fz.nm]);
      const lh = l => l[2] * 1.22; let tot = lines.reduce((t, l) => t + lh(l), 0), cut = 0;
      while (tot > dpx + 2 && lines.length > 1) { tot -= lh(lines.pop()); cut++; }
      let y = -tot / 2; const sl = -Sn / (C * T);   // 줄마다 방의 옆벽 기울기를 따라 옆으로
      const tx = lines.map(l => { const yy = y + lh(l) / 2; y += lh(l); return `<text class="${l[0]}" x="${(yy * sl * .9).toFixed(1)}" y="${yy.toFixed(1)}" dy=".35em" style="font-size:${l[2]}px">${esc(l[1])}</text>`; }).join('');
      bds += cl.job ? (() => { const q = P(c[0], a[1], z); return `<g class="bd" transform="translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})"><rect x="-8" y="-8" width="16" height="16" rx="8"/><text dy=".35em">${cl.job}</text></g>`; })() : '';
      h += `<g class="rm k-${b.kd} s-${cl.k}${cl.need ? ' need' : ''}${o.pick === b.k ? ' pick' : ''}" data-k="${b.k}" data-w="${wpx.toFixed(1)}" data-d="${dpx.toFixed(1)}">${sides}${poly(top, 'top')}<g class="tx" transform="${at}">${tx}</g></g>`;
      info.push({ k: b.k, no: cl.no, kd: b.kd, wpx, dpx, cut, mid, top }); });
    // 앞쪽 바깥 선(바닥판 윗변)
    return { html: h + bds, w: x1 - x0, h: y1 - y0, info, P };
  }
  // 층 쌓기 그림: 위층 → 아래층. floors: [{ f, n, hot }], cur = 고른 층
  function stack(o) {
    const n = o.floors.length, st = o.step || 17, w = o.w || 96, dx = 22, dy = 13; let h = '';
    o.floors.slice().reverse().forEach((x, i) => { const y = o.y + (n - 1 - i) * st, on = x.f === o.cur, X = o.x + 34 + (on ? 8 : 0), pl = `${X},${y + dy} ${X + dx},${y} ${X + dx + w},${y} ${X + w},${y + dy}`;
      h += `<g class="fl${on ? ' on' : ''}${x.n ? ' has' : ''}"><polygon points="${pl}"/><polygon class="ed" points="${X},${y + dy} ${X + w},${y + dy} ${X + w},${y + dy + 4} ${X},${y + dy + 4}"/><polygon class="ed" points="${X + w},${y + dy} ${X + dx + w},${y} ${X + dx + w},${y + 4} ${X + w},${y + dy + 4}"/><text class="fn" x="${o.x + 26}" y="${y + dy / 2 + 2}" dy=".35em">${x.f}F</text>${x.n ? `<text class="fc${x.hot ? ' hot' : ''}" x="${X + dx + w + 10}" y="${y + dy / 2 + 2}" dy=".35em">${x.n}</text>` : ''}</g>`; });
    return h;
  }
  G.ISO = { draw, stack, kindOf, NS };
})(typeof window !== 'undefined' ? window : globalThis);
