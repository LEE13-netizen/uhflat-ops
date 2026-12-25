// 정산 세 자료 한 줄 시안(결정 516) 그림 + 점검(넘침 · 대비 4.5 · 휴대폰 44px). 가짜 자료만.
// 쓰는 법: node tools/mock/settle-3way/render.js   (저장소 맨 위에서)
const { chromium } = require('playwright');
const path = require('path');
const DIR = __dirname, U = 'file://' + path.join(DIR, 'mock.html');
const SHOTS = [];  // new-<화면>-<pc|phone>-<day|navy>.png
for (const s of ['daily', 'month']) for (const [n, t] of [['day', 'day'], ['dark', 'navy']]) { SHOTS.push([`${s}-pc-${n}`, `${U}?s=${s}&theme=${t}`, 1440, 900]); SHOTS.push([`${s}-phone-${n}`, `${U}?s=${s}&theme=${t}`, 390, 844]); }
const CHECK = () => {
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
  const alpha = c => { const m = c.match(/[\d.]+/g); return m.length > 3 ? +m[3] : 1; };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (alpha(b) > .9) return b; } return getComputedStyle(document.body).backgroundColor; };
  const out = { overflow: [], contrast: [], small: [] }, vw = innerWidth;
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    if (r.right > vw + 1) out.overflow.push(el.className || el.tagName);
    if (el.scrollWidth > el.clientWidth + 1 && cs.overflow === 'visible' && cs.textOverflow !== 'ellipsis' && el.children.length === 0) out.overflow.push('넘침:' + (el.className || el.tagName) + ':' + el.textContent.slice(0, 20));
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (own) {
      const a = lum(cs.color), b = lum(bgOf(el)); const cr = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (cr < 4.5) out.contrast.push(`${el.className || el.tagName}:${el.textContent.trim().slice(0, 14)}:${cr.toFixed(2)}`); }
    if (vw < 600 && el.tagName === 'BUTTON' && r.height < 44) out.small.push(el.textContent.trim().slice(0, 10) + ':' + Math.round(r.height));
  });
  return out;
};
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [n, u, w, h] of SHOTS) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto(u); const r = await p.evaluate(CHECK);
    await p.screenshot({ path: path.join(DIR, n + '.png'), fullPage: true });
    const k = r.overflow.length + r.contrast.length + r.small.length; bad += k;
    console.log(`${k ? '[FAIL]' : '[PASS]'} ${n} 넘침 ${r.overflow.length} · 대비 ${r.contrast.length} · 44px ${r.small.length}` + (k ? ' — ' + [...r.overflow, ...r.contrast, ...r.small].slice(0, 6).join(' | ') : ''));
    await p.close();
  }
  await b.close(); console.log(bad ? 'SOME FAIL' : 'ALL PASS');
})();
