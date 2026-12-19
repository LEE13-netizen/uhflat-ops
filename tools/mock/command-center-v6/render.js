// 커맨드 센터 v6 시안 그림(질문 367) 만들기 + 점검(넘침 · 대비 4.5 · 휴대폰 44px). 가짜 자료만.
// 쓰는 법: node tools/mock/command-center-v6/render.js   (저장소 맨 위에서)
const { chromium } = require('playwright');
const path = require('path');
const DIR = __dirname;
const URL0 = 'file://' + path.join(DIR, 'mock.html');
const SHOTS = [
  // [파일 이름, 주소 값, width, height] — f=list(관제 목록, 기본) · f=card(카드형 #647)
  ['pc-center-dark', 'v=center&theme=dark', 1440, 900],
  ['pc-center-day', 'v=center&theme=day', 1440, 900],
  ['pc-compare-dark', 'v=compare&theme=dark', 1440, 900],
  ['pc-compare-day', 'v=compare&theme=day', 1440, 900],
  ['pc-full-dark', 'v=full&theme=dark', 1440, 900],
  ['pc-full-day', 'v=full&theme=day', 1440, 900],
  ['phone-center-dark', 'v=center&theme=dark', 390, 844],
  ['phone-center-day', 'v=center&theme=day', 390, 844],
  ['pc-ops-dark', 'v=ops&theme=dark', 1440, 900],
  ['pc-ops-day', 'v=ops&theme=day', 1440, 900],
  ['pc-card-day', 'v=center&theme=day&f=card', 1440, 900],
];
const CHECK = () => {
  const lum = c => { let m = c.match(/[\d.]+/g).map(Number); if (/^color\(srgb/.test(c)) m = m.map(v => v * 255); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
  const alpha = c => { const m = c.match(/[\d.]+/g); return m.length > 3 ? +m[3] : 1; };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (alpha(b) > .9) return b; } return getComputedStyle(document.body).backgroundColor; };
  const out = { overflow: [], contrast: [], small: [] };
  const vw = innerWidth, vh = innerHeight;
  document.querySelectorAll('#app *').forEach(el => {
    const r = el.getBoundingClientRect(); if (!r.width || r.top > vh || r.bottom < 0) return;
    const cs = getComputedStyle(el);
    if (r.right > vw + 1 && !el.closest('.scr')) out.overflow.push(el.className + ' 오른쪽 넘침');
    if (cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'auto' && el.clientWidth > 0 && /hidden|clip/.test(cs.overflow)) out.overflow.push((el.className || el.tagName) + ' 안 글 넘침');
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own && !el.closest('.cap') && !el.closest('.cell.oth')) {
      const L1 = lum(cs.color), L2 = lum(bgOf(el)); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
      if (cr < 4.5) out.contrast.push(`${el.className || el.tagName} "${el.textContent.trim().slice(0, 14)}" ${cr.toFixed(2)}`);
    }
    if (vw <= 600 && /^(BUTTON)$/.test(el.tagName) && (r.height < 44 || r.width < 44)) out.small.push(`${el.textContent.trim().slice(0, 10)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  });
  return out;
};
(async () => {
  const b = await chromium.launch();
  let bad = 0;
  for (const [name, q, w, h] of SHOTS) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto(`${URL0}?${q}`);
    await p.waitForTimeout(150);
    const chk = await p.evaluate(CHECK);
    const n = chk.overflow.length + chk.contrast.length + chk.small.length;
    bad += n;
    console.log(name, n ? JSON.stringify(chk) : '점검 0건');
    await p.screenshot({ path: path.join(DIR, name + '.png') });
    await p.close();
  }
  await b.close();
  console.log(bad ? `점검 걸림 ${bad}건` : '모든 그림 점검 통과');
})();
