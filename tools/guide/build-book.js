// OPS 사용 가이드 책자(직급마다 A4 여러 쪽) — 근거: 2026-12-24 대표 지적(Ops 11기 전달) "사용 법 전체적으로 가이드해줘야지 숫자랑 이거 빨간색 좀 너무 심하다"
// 쓰는 법(저장소 맨 위에서): node tools/guide/build-book.js 프론트 → docs/사용가이드/책자/<이름>.pdf
// 글 = 책자/<이름>.md, 그림 = 책자/<이름>-그림/. 줄 규칙: `## 상황 |그림` · `=== 묶음` · `---` 쪽 나눔 · `주의: …` · `- 찾는 것 | 여는 곳` · `@조각.md`(따로 둔 상황을 끼움)
// 색은 검정 · 회색 · 흰색만. 붉은색은 「긴급」 두 글자에만(|urgent 상황 = 가는 테두리 상자)
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../docs/사용가이드/책자');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const txt = s => esc(s).replace(/\[(긴급)\]/g, '<b class="red">$1</b>').replace(/\[([^\]]+)\]/g, '<b>[$1]</b>')
  .replace(/(「[^」<]{1,14}」|<b>\[[^\]]{1,12}\]<\/b>)([가-힣]{0,3})(?![가-힣])/g, '<span class="nb">$1$2</span>');   // 단추 · 화면 이름과 조사는 줄에서 갈라지지 않게
const pic = (name, n) => { const f = path.join(DIR, name + '-그림', n + '.png'), b = fs.readFileSync(f); return `<img alt="" style="width:${Math.min(82, b.readUInt32BE(16) / 2 * .205).toFixed(1)}mm" src="data:image/png;base64,${b.toString('base64')}">`; };
// 전체 화면 한 장 + 부분 이름(가는 선): `%% 그림 | 위 이름 x y start ; 아래 이름 x y middle` — x · y는 그림의 화면 픽셀(2배 그림의 절반), 이름은 그림 밖 위 · 아래
function whole(name, l) {
  const [img, L] = l.split('|').map(x => x.trim()), b = fs.readFileSync(path.join(DIR, name + '-그림', img + '.png')), w = b.readUInt32BE(16) / 2, h = b.readUInt32BE(20) / 2, G = 46;
  const m = L.split(';').map(x => x.trim().match(/^(위|아래) (.+) (\d+) (\d+) (start|middle|end)$/)).map(([, s, n, x, y, a]) => { const y0 = s === '위' ? -10 : h + 10, ln = c => `<path d="M${x} ${y0}V${y}" ${c}/>`; return ln('stroke="#fff" stroke-width="5"') + ln('stroke="#1D1D1F" stroke-width="1.6"') + `<circle cx="${x}" cy="${y}" r="5" fill="#1D1D1F" stroke="#fff" stroke-width="2"/><text x="${a === 'start' ? x - 6 : a === 'end' ? +x + 6 : x}" y="${s === '위' ? -18 : h + 36}" text-anchor="${a}">${esc(n)}</text>`; }).join('');
  return `<svg class="whole" viewBox="0 ${-G} ${w} ${h + 2 * G}"><image href="data:image/png;base64,${b.toString('base64')}" width="${w}" height="${h}"/><rect width="${w}" height="${h}" fill="none" stroke="#C9C9C6"/>${m}</svg>`;
}
function build(name) {
  const src = fs.readFileSync(path.join(DIR, name + '.md'), 'utf8').replace(/^@(.+)$/gm, (_, f) => fs.readFileSync(path.join(DIR, f), 'utf8').trim());
  const pages = [[]], toc = []; let title = '', flow = '', cur = null, grp = null;   // grp = 지금 묶음 이름(쪽이 넘어가면 맨 위에 다시 적음)
  const add = h => { cur = null; pages[pages.length - 1].push(h); };
  for (const l of src.split('\n').map(x => x.trim())) {
    if (!l) continue;
    if (l.startsWith('# ')) title = l.slice(2);
    else if (l.startsWith('흐름:')) flow = l.slice(3).trim();
    else if (l === '---') { pages.push([]); cur = null; grp = grp && [grp[0], 1]; }
    else if (l.startsWith('=== ')) { grp = [l.slice(4), 0]; add(`<h2>${esc(grp[0])}</h2>`); }
    else if (l.startsWith('## ')) { if (grp && grp[1]) { add(`<h2>${esc(grp[0])}</h2>`); grp[1] = 0; } const [t, img, k] = l.slice(3).split('|').map(x => x.trim()); toc.push([t, pages.length]); cur = { t, img, k, p: [] }; pages[pages.length - 1].push(cur); }
    else if (l.startsWith('%% ')) add(whole(name, l.slice(3)));
    else if (l.startsWith('- ')) { const [a, b] = l.slice(2).split('|').map(x => x.trim()); add(`<div class="etc"><b>${esc(a)}</b><span>${txt(b)}</span></div>`); }
    else if (cur) cur.p.push(l); else throw new Error('상황 밖의 글: ' + l);
  }
  const sit = s => typeof s === 'string' ? s : `<section class="s${s.k === 'urgent' ? ' urg' : ''}"><div class="pic">${pic(name, s.img)}</div><div class="tx"><h3>${s.k === 'urgent' ? `${esc(s.t)} <span class="red">긴급</span>` : esc(s.t)}</h3>${s.p.map(x => x.startsWith('주의:') ? `<p class="c"><b>주의</b> ${txt(x.slice(3).trim())}</p>` : `<p>${txt(x)}</p>`).join('')}</div></section>`;
  const steps = flow.split('→').map(x => `<span>${esc(x.trim())}</span>`).join('<i>→</i>');
  const list = toc.map(([t, p]) => `<div><span>${esc(t)}</span><em>${p}</em></div>`).join('');
  const css = `@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact}body{margin:0;font-family:"Noto Sans KR","Apple SD Gothic Neo",sans-serif;color:#1D1D1F;font-size:10.5pt;line-height:1.62;word-break:keep-all;font-feature-settings:"halt"}
.pg{width:210mm;height:297mm;padding:13mm 14mm 14mm;position:relative;overflow:hidden;break-after:page;display:flex;flex-direction:column}.pg:last-child{break-after:auto}
h1{font-size:25pt;line-height:1.2;margin:2mm 0 5mm;letter-spacing:-.02em}
.flow{display:flex;justify-content:space-between;align-items:center;border-top:1.2pt solid #1D1D1F;border-bottom:.5pt solid #C9C9C6;padding:3.6mm 1mm;font-weight:700;font-size:11pt}.flow i{color:#9A9A97;font-style:normal;font-weight:400}
.toc{columns:2;column-gap:10mm;margin:5mm 0 3mm;font-size:10.5pt}.toc div{display:flex;justify-content:space-between;break-inside:avoid;padding:.8mm 0;border-bottom:.4pt solid #E3E3E0}.toc em{font-style:normal;color:#6F6F6F}
h2{font-size:10pt;font-weight:700;color:#6F6F6F;margin:0 0 1mm;padding-bottom:1mm;border-bottom:.5pt solid #C9C9C6}.s+h2,.toc+h2{margin-top:3mm}
.s{display:flex;gap:8mm;padding:3.6mm 0;align-items:flex-start}.s+.s{border-top:.4pt solid #E3E3E0}.pic{width:82mm;flex:none}.pic img{display:block;border:.5pt solid #D6D6D3;border-radius:1.6mm}
.tx{flex:1}h3{font-size:14.5pt;line-height:1.3;margin:0 0 1.4mm;letter-spacing:-.01em}.tx p{margin:0 0 1.2mm}.c{color:#4A4A48;font-size:10pt}.c b{color:#1D1D1F;margin-right:1mm}.whole{width:182mm;display:block;margin:2mm 0 1mm;flex:none}.whole text{font-size:27px;font-weight:700;fill:#1D1D1F}.whole+.s{border-top:.4pt solid #E3E3E0}.red{color:#C83B43}.nb{white-space:nowrap}
.urg{border:.8pt solid #1D1D1F!important;border-radius:2mm;padding:3.6mm 4mm;margin:2mm -4mm}.urg+.s{border-top:0}
.etc{display:flex;gap:6mm;padding:1.3mm 0;border-bottom:.4pt solid #E3E3E0;font-size:10.5pt;line-height:1.5}.etc>b{width:62mm;flex:none}.etc span b{font-weight:700}
.ft{position:absolute;left:14mm;right:14mm;bottom:6.5mm;display:flex;justify-content:space-between;color:#6F6F6F;font-size:8.5pt}`;
  const body = pages.map((p, i) => `<div class="pg">${i ? '' : `<h1>${esc(title)}</h1><div class="flow">${steps}</div><div class="toc">${list}</div>`}${p.map(sit).join('')}<div class="ft"><span>${esc(title)}</span><span>${i + 1} / ${pages.length}</span></div></div>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style>${body}`;
}
(async () => {
  const b = await chromium.launch();
  for (const name of process.argv.slice(2)) {
    const p = await b.newPage({ viewport: { width: 794, height: 1123 } }); await p.setContent(build(name)); await p.evaluate(() => document.fonts.ready);
    const bad = await p.evaluate(() => [...document.querySelectorAll('.pg')].map((g, i) => { const f = g.querySelector('.ft').getBoundingClientRect().top, l = g.querySelector('.ft').previousElementSibling.getBoundingClientRect().bottom; return `${i + 1}쪽 남은 높이 ${Math.round((f - l) / 3.78)}mm`; }));
    console.log(name, bad.join(' · ')); if (bad.some(x => / -\d/.test(x))) process.exitCode = 1;   // 넘치면 실패(글이 잘린 채 나가지 않게)
    await p.pdf({ path: path.join(DIR, name + '.pdf'), printBackground: true, preferCSSPageSize: true }); await p.close();
  }
  await b.close();
})();
