// OPS 사용 가이드 책자(직급마다 A4 여러 쪽) — 근거: 2026-12-24 대표 지적(Ops 11기 전달) "사용 법 전체적으로 가이드해줘야지 숫자랑 이거 빨간색 좀 너무 심하다"
// 쓰는 법(저장소 맨 위에서): node tools/guide/build-book.js 프론트 → docs/사용가이드/책자/<이름>.pdf
// 글 = 책자/<이름>.md, 그림 = 책자/<이름>-그림/. 줄 규칙: `## 상황 |그림` · `=== 묶음` · `---` 쪽 나눔 · `주의: …` · `- 찾는 것 | 여는 곳` · `@조각.md`(따로 둔 상황을 끼움)
// 한 벌: node tools/guide/build-book.js 전체 → 직함별 PDF(SETS, 쪽 번호가 이어짐) + 표지를 붙인 전체 한 권. 판 날짜 = 만든 날(한국), 바꾸려면 끝에 2026-12-27처럼 적음
// 한 권만 보기: node tools/guide/build-book.js 프론트 → 책자/보기-프론트.pdf(저장소에 넣지 않음)
// 색은 검정 · 회색 · 흰색만. 붉은색은 「긴급」 두 글자에만(|urgent 상황 = 가는 테두리 상자)
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../docs/사용가이드/책자');
// 책 이름 → 전체 표지에 적는 누구 것(순서 = 전체 순서)
const BOOKS = { '프론트': '프론트 직원', '프론트야간': '프론트 야간', '룸메이드': '룸메이드', 'Room-attendant': 'Room attendants (English)', '하우스맨': '하우스맨', '시설': '시설 직원', '키핑부서장': '키핑 부서장', '부서장': '모든 부서장이 함께 보는 것', '관리': '관리 부서 · SYSTEM OWNER' };
// 직함별 묶음(2026-12-25 대표 원문 "각 부서 직함별 가이드 북 전체 다시 정리해서 보내줘", Ops 11기 전달) = 직함 → 들어가는 책. 파일 이름 = 순서 번호 + 직함
const SETS = { '프론트 직원': ['프론트'], '프론트 부서장 · 책임 매니저': ['프론트', '부서장'], '룸메이드': ['룸메이드'], 'Room attendant (English)': ['Room-attendant'], '하우스맨': ['하우스맨'], '키핑 부서장': ['키핑부서장', '부서장'], '시설 직원': ['시설'], '시설 부서장': ['시설', '부서장'], '관리 · OWNER': ['관리', '부서장'] };
const file = (n, t) => 'OPS 사용가이드 - ' + String(n).padStart(2, '0') + ' ' + t.replace(/ · /g, ' ') + '.pdf';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const txt = s => esc(s).replace(/\[(긴급|Emergency)\]/g, '<b class="red">$1</b>').replace(/\[([^\]]+)\]/g, '<b>[$1]</b>')
  .replace(/(「[^」<]{1,14}」|<b>\[[^\]]{1,12}\]<\/b>)([가-힣]{0,3})(?![가-힣])/g, '<span class="nb">$1$2</span>');   // 단추 · 화면 이름과 조사는 줄에서 갈라지지 않게
const pic = (name, n) => { const f = path.join(DIR, name + '-그림', n + '.png'), b = fs.readFileSync(f); return `<img alt="" style="width:${Math.min(82, b.readUInt32BE(16) / 2 * .205).toFixed(1)}mm" src="data:image/png;base64,${b.toString('base64')}">`; };
// 전체 화면 한 장 + 부분 이름(가는 선): `%% 그림 | 위 이름 x y start ; 아래 이름 x y middle` — x · y는 그림의 화면 픽셀(2배 그림의 절반), 이름은 그림 밖.
//   휴대폰 그림은 `왼 이름 x y` · `오 이름 x y`(그림을 가운데 두고 양옆에 이름). 이름 자리를 옮기려면 끝에 이름 높이를 하나 더 적음
function whole(name, l) {
  const [img, L] = l.split('|').map(x => x.trim()), b = fs.readFileSync(path.join(DIR, name + '-그림', img + '.png')), w = b.readUInt32BE(16) / 2, h = b.readUInt32BE(20) / 2, side = /^(왼|오) /.test(L);
  const W = side ? w * 182 / 66 : w, ox = (W - w) / 2, G = side ? 16 : 46, fz = W * 3.75 / 182;
  const line = d => `<path d="${d}" stroke="#fff" stroke-width="${fz * .19}" fill="none"/><path d="${d}" stroke="#1D1D1F" stroke-width="${fz * .06}" fill="none"/>`;
  const m = L.split(';').map(x => x.trim()).map(x => {
    const v = side ? x.match(/^(왼|오) (.+?) (\d+) (\d+)(?: (\d+))?$/) : x.match(/^(위|아래) (.+) (\d+) (\d+) (start|middle|end)$/); if (!v) throw new Error('이름표 줄: ' + x);
    const n = v[2], px = +v[3] + ox, py = +v[4], dot = `<circle cx="${px}" cy="${py}" r="${fz * .19}" fill="#1D1D1F" stroke="#fff" stroke-width="${fz * .07}"/>`;
    if (side) { const y = +(v[5] || v[4]), lx = v[1] === '왼' ? ox - fz * .8 : ox + w + fz * .8; return line(`M${lx} ${y}L${v[1] === '왼' ? ox - 2 : ox + w + 2} ${y}L${px} ${py}`) + dot + `<text x="${v[1] === '왼' ? lx - fz * .3 : lx + fz * .3}" y="${y + fz * .35}" text-anchor="${v[1] === '왼' ? 'end' : 'start'}">${esc(n)}</text>`; }
    const y0 = v[1] === '위' ? -10 : h + 10, a = v[5];
    return line(`M${px} ${y0}V${py}`) + dot + `<text x="${a === 'start' ? px - 6 : a === 'end' ? px + 6 : px}" y="${v[1] === '위' ? -18 : h + 36}" text-anchor="${a}">${esc(n)}</text>`;
  }).join('');
  return `<svg class="whole" style="font-size:${fz.toFixed(1)}px" viewBox="0 ${-G} ${W} ${h + 2 * G}"><image href="data:image/png;base64,${b.toString('base64')}" x="${ox}" width="${w}" height="${h}"/><rect x="${ox}" width="${w}" height="${h}" fill="none" stroke="#C9C9C6"/>${m}</svg>`;
}
function build(name, cuts, set) {   // set = { at 앞 쪽수, n 묶음 전체 쪽수, who 첫 쪽에 적는 직함, parts } → 차례 · 쪽 번호를 이어서 적고 쪽 HTML만 돌려줌
  const src = fs.readFileSync(path.join(DIR, name + '.md'), 'utf8').replace(/^@(.+)$/gm, (_, f) => fs.readFileSync(path.join(DIR, f), 'utf8').trim());
  const items = [], toc = []; let title = '', flow = '', cur = null, grp = '', maxH = 0;   // items = 책 순서대로(묶음 이름 · 상황 · 전체 화면 · 찾는 것), g = 속한 묶음
  const add = (k, h) => { cur = null; items.push({ k, h, g: grp }); };
  for (const l of src.split('\n').map(x => x.trim())) {
    if (!l) continue;
    if (l.startsWith('# ')) title = l.slice(2);
    else if (/^(흐름|Flow):/.test(l)) flow = l.replace(/^[^:]+:/, '').trim();
    else if (l.startsWith('그림높이:')) maxH = +l.slice(5);   // 긴 그림이 많은 책(영어)에서 그림 최대 높이(mm)
    else if (l === '---') add('cut');
    else if (l.startsWith('=== ')) { grp = l.slice(4); add('h2', `<h2>${esc(grp)}</h2>`); }
    else if (l.startsWith('## ')) { const [t, img, k] = l.slice(3).split('|').map(x => x.trim()); cur = { t, img, k, p: [] }; items.push({ k: 's', h: cur, g: grp }); }
    else if (l.startsWith('%% ')) add('whole', whole(name, l.slice(3)));
    else if (l.startsWith('- ')) { const [a, b] = l.slice(2).split('|').map(x => x.trim()); add('etc', `<div class="etc"><b>${esc(a)}</b><span>${txt(b)}</span></div>`); }
    else if (cur) cur.p.push(l); else throw new Error('상황 밖의 글: ' + l);
  }
  // 쪽 나눔: cuts = 새 쪽이 시작되는 items 번호(넘치는 자리는 아래에서 재서 넣음). 새 쪽이 묶음 중간이면 묶음 이름을 다시 적음
  const pages = [[]];
  items.forEach((x, i) => {
    if (x.k === 'cut' || cuts.includes(i)) { if (pages[pages.length - 1].length) pages.push([]); if (x.k === 'cut') return; }
    const P = pages[pages.length - 1]; if (!P.length && pages.length > 1 && x.k !== 'h2') P.push(`<h2>${esc(x.g)}</h2>`);
    P.push(Object.assign(typeof x.h === 'string' ? {} : x.h, typeof x.h === 'string' ? { raw: x.h, i } : { i })); if (x.k === 's') toc.push([x.h.t, pages.length]);
  });
  const sit = s => typeof s === 'string' ? s : s.raw ? s.raw.replace(/^<\w+/, m => m + ` data-i="${s.i}"`) : `<section data-i="${s.i}" class="s${s.k === 'urgent' ? ' urg' : ''}"><div class="pic">${pic(name, s.img)}</div><div class="tx"><h3>${s.k === 'urgent' ? `${esc(s.t)} <span class="red">${/[가-힣]/.test(s.t) ? '긴급' : 'Emergency'}</span>` : esc(s.t)}</h3>${s.p.map(x => /^(주의|Note):/.test(x) ? `<p class="c"><b>${x.split(':')[0]}</b> ${txt(x.replace(/^[^:]+:/, '').trim())}</p>` : `<p>${txt(x)}</p>`).join('')}</div></section>`;
  const steps = flow.split('→').map(x => `<span>${esc(x.trim())}</span>`).join('<i>→</i>');
  const list = toc.map(([t, p]) => `<div><span>${esc(t)}</span><em>${p + (set ? set.at : 0)}</em></div>`).join('');
  const css = `.mh .pic img{width:auto!important;max-width:82mm;max-height:var(--mh)}@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact}body{margin:0;font-family:"Noto Sans KR","Apple SD Gothic Neo",sans-serif;color:#1D1D1F;font-size:10.5pt;line-height:1.62;word-break:keep-all;font-feature-settings:"halt"}
.pg{width:210mm;height:297mm;padding:13mm 14mm 14mm;position:relative;overflow:hidden;break-after:page;display:flex;flex-direction:column}.pg:last-child{break-after:auto}
h1{font-size:25pt;line-height:1.2;margin:2mm 0 5mm;letter-spacing:-.02em}
.flow{display:flex;justify-content:space-between;align-items:center;border-top:1.2pt solid #1D1D1F;border-bottom:.5pt solid #C9C9C6;padding:3.6mm 1mm;font-weight:700;font-size:11pt}.flow i{color:#9A9A97;font-style:normal;font-weight:400}
.toc{columns:2;column-gap:10mm;margin:5mm 0 3mm;font-size:10.5pt}.toc div{display:flex;justify-content:space-between;break-inside:avoid;padding:.8mm 0;border-bottom:.4pt solid #E3E3E0}.toc em{font-style:normal;color:#6F6F6F}
h2{font-size:10pt;font-weight:700;color:#6F6F6F;margin:0 0 1mm;padding-bottom:1mm;border-bottom:.5pt solid #C9C9C6}.s+h2,.toc+h2{margin-top:3mm}
.s{display:flex;gap:8mm;padding:3.6mm 0;align-items:flex-start}.s+.s{border-top:.4pt solid #E3E3E0}.pic{width:82mm;flex:none}.pic img{display:block;border:.5pt solid #D6D6D3;border-radius:1.6mm}
.tx{flex:1}h3{font-size:14.5pt;line-height:1.3;margin:0 0 1.4mm;letter-spacing:-.01em}.tx p{margin:0 0 1.2mm}.c{color:#4A4A48;font-size:10pt}.c b{color:#1D1D1F;margin-right:1mm}.whole{width:182mm;display:block;margin:2mm 0 1mm;flex:none}.whole text{font-weight:700;fill:#1D1D1F}.whole+.s{border-top:.4pt solid #E3E3E0}.red{color:#C83B43}.nb{white-space:nowrap}
.urg{border:.8pt solid #1D1D1F!important;border-radius:2mm;padding:3.6mm 4mm;margin:2mm -4mm}.urg+.s{border-top:0}
.etc{display:flex;gap:6mm;padding:1.3mm 0;border-bottom:.4pt solid #E3E3E0;font-size:10.5pt;line-height:1.5}.etc>b{width:62mm;flex:none}.etc span b{font-weight:700}
.who{position:absolute;left:14mm;right:14mm;top:6mm;display:flex;justify-content:space-between;align-items:baseline;font-size:11pt;line-height:1.2}.who span{color:#6F6F6F;font-size:9pt}
.ft{position:absolute;left:14mm;right:14mm;bottom:6.5mm;display:flex;justify-content:space-between;color:#6F6F6F;font-size:8.5pt}`;
  const body = pages.map((p, i) => `<div class="pg${maxH ? ' mh' : ''}"${maxH ? ` style="--mh:${maxH}mm"` : ''}>${i ? '' : `${set && set.who ? `<div class="who"><b>${esc(set.who)}</b><span>${esc(set.parts)}</span></div>` : ''}<h1>${esc(title)}</h1><div class="flow">${steps}</div><div class="toc">${list}</div>`}${p.map(sit).join('')}<div class="ft"><span>${esc(title)}</span><span>${i + 1 + (set ? set.at : 0)} / ${set ? set.n : pages.length}</span></div></div>`).join('');
  if (set) return { body, n: pages.length, css };
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style>${body}`;
}
const save = async (b, html, f) => { const p = await b.newPage(); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.pdf({ path: path.join(DIR, f), printBackground: true, preferCSSPageSize: true }); await p.close(); };
const page = (title, css, body) => `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style>${body}`;
(async () => {
  const b = await chromium.launch();
  const args = process.argv.slice(2), one = args.includes('전체'), day = args.find(x => /^\d{4}-\d\d-\d\d$/.test(x)) || new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), done = {};
  for (const name of one ? Object.keys(BOOKS) : args) {
    const p = await b.newPage({ viewport: { width: 794, height: 1123 } }), cuts = [];
    for (let n = 0; n < 60; n++) {   // 한 쪽에 들어가는 만큼 채우고, 넘치는 첫 자리에서 다음 쪽으로(묶음 이름만 쪽 끝에 남지 않게)
      await p.setContent(build(name, cuts)); await p.evaluate(() => document.fonts.ready);
      const c = await p.evaluate(() => { for (const g of document.querySelectorAll('.pg')) { const f = g.querySelector('.ft').getBoundingClientRect().top, L = [...g.querySelectorAll('[data-i]')], k = L.findIndex(e => e.getBoundingClientRect().bottom > f - 1);
        if (k > 0) { let j = k; while (j > 1 && L[j - 1].tagName === 'H2') j--; return +L[j].dataset.i; } } return -1; });
      if (c < 0 || cuts.includes(c)) break; cuts.push(c);
    }
    const bad = await p.evaluate(() => [...document.querySelectorAll('.pg')].map((g, i) => { const f = g.querySelector('.ft').getBoundingClientRect().top, l = g.querySelector('.ft').previousElementSibling.getBoundingClientRect().bottom; return `${i + 1}쪽 남은 높이 ${Math.round((f - l) / 3.78)}mm`; }));
    console.log(name, bad.join(' · ')); if (bad.some(x => / -\d/.test(x))) process.exitCode = 1;   // 넘치면 실패(글이 잘린 채 나가지 않게)
    if (!one) await p.pdf({ path: path.join(DIR, '보기-' + name + '.pdf'), printBackground: true, preferCSSPageSize: true }); await p.close(); done[name] = cuts;
  }
  if (one) {
    const len = n => build(n, done[n], { at: 0, n: 0 }).n, NM = { '부서장': '부서장 공통' };
    for (const f of fs.readdirSync(DIR)) if (/^OPS 사용가이드 - .*\.pdf$/.test(f)) fs.unlinkSync(path.join(DIR, f));   // 이름이 바뀐 옛 묶음이 남지 않게
    let no = 0; const list = [];
    for (const [who, L] of Object.entries(SETS)) {
      const n = L.reduce((a, x) => a + len(x), 0); let at = 0, body = '', css = '', parts = [];
      if (L.length > 1) L.reduce((a, x) => (parts.push(`${NM[x] || who.split(' ')[0]} ${a + 1}쪽부터`), a + len(x)), 0);
      for (const x of L) { const r = build(x, done[x], { at, n, who: at ? '' : who, parts: parts.join(' · ') }); body += r.body; css = r.css; at += r.n; }
      const f = file(++no, who); await save(b, page(who + ' 사용 가이드', css, body), f); list.push(f + ' ' + n + '쪽');
    }
    // 전체: 표지 1쪽 + 모든 책
    const n = 1 + Object.keys(BOOKS).reduce((a, x) => a + len(x), 0); let at = 1, rows = '', body = '', css = '';
    for (const x of Object.keys(BOOKS)) { const r = build(x, done[x], { at, n }); rows += `<div><b>${esc(BOOKS[x])}</b><em>${at + 1}</em></div>`; body += r.body; css = r.css; at += r.n; }
    const cover = `<div class="pg"><div style="margin-top:46mm"><h1 style="font-size:34pt">UHC OPS 사용 가이드</h1><div class="cv">${rows}</div><p class="cn">내 직함의 쪽부터 봅니다. 부서장은 자기 부서 것과 부서장이 함께 보는 것을 같이 봅니다.</p></div><div class="ft"><span>${day} 판</span><span>1 / ${n}</span></div></div>`;
    css += '.cv{border-top:1.2pt solid #1D1D1F;margin-top:9mm}.cv div{display:flex;justify-content:space-between;padding:3mm 1mm;border-bottom:.4pt solid #D6D6D3;font-size:14pt}.cv em{font-style:normal;color:#6F6F6F}.cn{color:#4A4A48;margin-top:7mm}';
    const f = file(++no, '전체'); await save(b, page('UHC OPS 사용 가이드 ' + day, css, cover + body), f); list.push(f + ' ' + n + '쪽'); console.log(list.join('\n') + '\n' + day + ' 판');
  }
  await b.close();
})();
