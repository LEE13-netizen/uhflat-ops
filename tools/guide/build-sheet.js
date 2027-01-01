// 사용 가이드 새 모양(2026-12-28 대표 지시 "깔끔하게 … 너무 ai 티 나지않고 가독성 + 직관성 좋게") — 첫 장 = 하루 한 장, 그 뒤 = 그림 크게 · 글은 한 줄에 동작 하나
// 쓰는 법: node tools/guide/build-sheet.js Houseman-en [또 다른 책 …] → docs/사용가이드/책자/<out 이름>.pdf (넘치는 쪽이 있으면 실패)
// 글 = 책자/<이름>.md, 그림 = 책자/<이름>-그림/. 줄 규칙:
//   out: 파일 이름 · # 제목 · ~ 제목 아래 한 줄
//   @ 그림 | 하는 일 | 한 줄      첫 장(하루) 한 칸 · !! 굵은 말 | 글      첫 장 맨 아래 위험 줄
//   ---                            새 쪽 · --- 다른책이름 = 그 책(한 쪽짜리)을 새 쪽으로 끼워 넣음(join에서 * 로 묶을 때는 뺌 — 전체 묶음에는 한 번만)
//   {주소} = OPS 주소(아래 ADDR)
//   foot: 쪽 아래 이름(# 제목이 없는 책)
//   ## 제목 [| big]                한 가지 일(big = 큰 제목) · + 그림 폭mm(그 아래 글이 그림 옆에) · 줄 = 동작 하나 · . 작은 글
//   ### 제목 | 그림                작은 일(두 줄로 나란히) — 그 아래 글
//   == 제목 / 이름 | 어디          뒤쪽 표
//   ^ 그림 폭mm | 제목 | 글       아주 큰 글씨 한 줄(룸메이드간편) · ^^ 굵은 말 | 글      그 아래 큰 글
//   = 묶음 이름                   큰 표(왼쪽 = 보이는 것, 오른쪽 = 할 일) 안의 작은 제목 — 「안 될 때」 쪽
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../docs/사용가이드/책자');
const ADDR = 'https://lee13-netizen.github.io/uhflat-ops/';   // OPS 주소는 여기 한 곳(글의 {주소}). QR 그림은 tools/guide/shots/qr.py가 이 줄을 읽어 만든다 — 바꾸면 qr.py를 다시 돌리고 모든 책을 다시 만든다
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const t = s => esc(s).replace(/\{주소\}/g, `<b style="white-space:nowrap">${ADDR}</b>`).replace(/\[([^\]]+)\]/g, (_, x) => x.length < 26 ? `<b style="white-space:nowrap">${x}</b>` : `<b>${x}</b>`);
const css = `@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact}body{margin:0;font-family:Inter,"Noto Sans KR",sans-serif;color:#161616;font-size:12.5pt;line-height:1.45;word-break:keep-all;font-feature-settings:"halt"}
.pg{width:210mm;height:297mm;padding:15mm 16mm 14mm;position:relative;overflow:hidden;break-after:page}.pg:last-child{break-after:auto}
img{display:block;border:.4pt solid #CFCFCC;border-radius:2mm}b{font-weight:700}
h1{font-size:40pt;line-height:1;letter-spacing:-.035em;margin:0}.sub{font-size:13pt;color:#555;margin:2.5mm 0 4mm}
.d{display:grid;grid-template-columns:82mm 1fr;column-gap:9mm;padding:2.6mm 0}.d h2{font-size:17pt;line-height:1.2;margin:0 0 1mm;letter-spacing:-.015em}.d p{margin:0}
.dg{margin-top:3mm;border-top:1.4pt solid #161616;padding-top:3.4mm;font-size:13.5pt}.dg>b:first-child{font-size:17pt;margin-right:3mm}
h3{font-size:19pt;letter-spacing:-.02em;margin:0 0 4mm;line-height:1.15}h3.big{font-size:30pt;line-height:1.08;letter-spacing:-.03em;margin-bottom:6mm}*+h3{margin-top:12mm}
.r{display:grid;column-gap:9mm;margin-bottom:5mm}.r p{margin:0 0 3mm;font-size:13.5pt;line-height:1.4}.nt{color:#555;font-size:11.5pt!important}
.g{display:grid;grid-template-columns:1fr 1fr;column-gap:12mm;row-gap:9mm}.g h4{font-size:15.5pt;line-height:1.2;letter-spacing:-.015em;margin:0 0 2.6mm}.g img{max-width:83mm;margin-bottom:2.8mm}.g p{margin:0 0 1.4mm;font-size:12pt}
.g .nt{font-size:11pt!important}*+.g{margin-top:9mm}
.ld{font-size:13.5pt;line-height:1.4;margin:0 0 4mm}
table{border-collapse:collapse;width:100%;font-size:12pt}td{padding:2.1mm 0;border-top:.4pt solid #CFCFCC;vertical-align:top}td:first-child{width:72mm;font-weight:700;padding-right:6mm}
.w td:first-child{width:62mm}.w td.sh{width:auto;border-top:0;border-bottom:1.2pt solid #161616;font-size:15pt;padding:5mm 0 1.6mm}.w tr:first-child td.sh{padding-top:0}.w .sh+td,.w tr:has(.sh)+tr td{border-top:0}
.z{display:grid;column-gap:9mm;align-items:center;margin-bottom:7mm}.z h2{font-size:24pt;line-height:1.2;margin:0 0 3mm;letter-spacing:-.02em;font-weight:500}.z p{font-size:33pt;line-height:1.2;margin:0;letter-spacing:-.03em}
h1+.z{margin-top:8mm}.zz{font-size:22pt;line-height:1.3;margin:0;border-top:.6pt solid #161616;padding:2.6mm 0}.zz b:first-child{display:inline-block;min-width:60mm}
.ft{position:absolute;left:16mm;right:16mm;bottom:7mm;display:flex;justify-content:space-between;color:#777;font-size:9pt}`;
function build(name, at = 0, only) {
  const read = n => fs.readFileSync(path.join(DIR, n + '.md'), 'utf8').split('\n').map(x => x.trim()).filter(Boolean);
  const L = read(name).flatMap(l => { const m = l.match(/^--- (.+)$/); return !m ? [l] : only ? [] : ['---', ...read(m[1]).filter(x => !/^(out|foot|join):/.test(x)).map(x => (x.startsWith('+ ') ? '+ ' + m[1] + '/' + x.slice(2) : x))]; });
  const img = (n, w) => { const b = fs.readFileSync(path.join(DIR, (n.includes('/') ? n.split('/')[0] : name) + '-그림', n.split('/').pop() + '.png')); const px = b.readUInt32BE(16) / 2; return `<img alt="" src="data:image/png;base64,${b.toString('base64')}" style="width:${w || Math.min(83, px * .235).toFixed(1)}mm">`; };
  let join = '', out = name, title = '', P = [''], open = '', close = () => { P[P.length - 1] += { r: '</div></div>', c: '</div></div>', t: '</table>' }[open] || ''; open = ''; };
  const add = h => { P[P.length - 1] += h; };
  for (const l of L) {
    let m;
    if ((m = l.match(/^out:\s*(.+)$/))) out = m[1];
    else if ((m = l.match(/^join:\s*(.+)$/))) { join = m[1]; if (L.every(x => /^(out|join):/.test(x))) P = []; }   // 뒤에 붙일 책(쉼표로 여럿, 쪽 번호가 이어진다, 이름 뒤 * = 그 책의 join은 뺌). out · join만 있으면 묶기만 한다
    else if ((m = l.match(/^foot:\s*(.+)$/))) title = m[1];
    else if ((m = l.match(/^# (.+)$/))) { title = m[1]; add(`<h1>${esc(title)}</h1>`); }
    else if (l.startsWith('~ ')) add(`<div class="sub">${t(l.slice(2))}</div>`);
    else if (l.startsWith('@ ')) { const [p, h, x] = l.slice(2).split('|').map(s => s.trim()); add(`<div class="d">${img(p, 82)}<div><h2>${esc(h)}</h2><p>${t(x)}</p></div></div>`); }
    else if (l.startsWith('!! ')) { const [a, x] = l.slice(3).split('|').map(s => s.trim()); add(`<div class="dg"><b>${esc(a)}</b>${t(x)}</div>`); }
    else if (l.startsWith('^^ ')) { const [a, x] = l.slice(3).split('|').map(s => s.trim()); add(`<div class="zz"><b>${esc(a)}</b>${t(x)}</div>`); }
    else if (l.startsWith('^ ')) { const [g, h, x] = l.slice(2).split('|').map(s => s.trim()), [p, w] = g.split(/\s+/); add(`<div class="z" style="grid-template-columns:${w}mm 1fr">${img(p, w)}<div><h2>${esc(h)}</h2><p>${t(x)}</p></div></div>`); }
    else if (l === '---') { close(); P.push(''); }
    else if (l.startsWith('### ')) { const [h, p] = l.slice(4).split('|').map(s => s.trim()); if (open === 'c') add('</div>'); else { close(); add('<div class="g">'); } open = 'c'; add(`<div><h4>${esc(h)}</h4>${p ? img(p) : ''}`); }
    else if (l.startsWith('## ')) { close(); const [h, k] = l.slice(3).split('|').map(s => s.trim()); add(`<h3${k ? ' class="big"' : ''}>${esc(h)}</h3>`); }
    else if (l.startsWith('+ ')) { close(); const [p, w] = l.slice(2).split(/\s+/); add(`<div class="r" style="grid-template-columns:${w}mm 1fr">${img(p, w)}<div>`); open = 'r'; }
    else if (l.startsWith('== ')) { close(); add(`<h3>${esc(l.slice(3))}</h3><table>`); open = 't'; }
    else if (l.startsWith('= ')) { if (open !== 't') { close(); add('<table class="w">'); open = 't'; } add(`<tr><td colspan="2" class="sh">${esc(l.slice(2))}</td></tr>`); }
    else if (open === 't') { const [a, x] = l.split('|').map(s => s.trim()); add(`<tr><td>${esc(a)}</td><td>${t(x)}</td></tr>`); }
    else if (open) add(l.startsWith('. ') ? `<p class="nt">${t(l.slice(2))}</p>` : `<p>${t(l)}</p>`);
    else if (/<\/h3>$|class="ld">[^<]*(<b>[^<]*<\/b>[^<]*)*<\/p>$/.test(P[P.length - 1])) add(`<p class="ld">${t(l)}</p>`);   // 제목 바로 아래, 그림 없는 글
    else throw new Error('자리 없는 글: ' + l);
  }
  close();
  const body = P.map((h, i) => `<div class="pg">${h}${i + at ? `<div class="ft"><span>${esc(title)}</span><span>${i + at + 1}</span></div>` : ''}</div>`).join('');
  let n = P.length, tail = ''; const from = {}; if (!only) for (const j0 of join.split(',').map(x => x.trim()).filter(Boolean)) { const j = j0.replace(/\*$/, ''), r = build(j, at + n, j !== j0); from[j] = at + n + 1; tail += r.body; n += r.n; }
  const pg = h => h.replace(/\{([^{}]+)\}/g, (m, j) => (from[j] ? from[j] + '쪽' : m));   // {책 이름} = 그 책이 시작하는 쪽(차례)
  return { out, n, html: `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style>${pg(body)}${tail}`, body: pg(body) + tail };
}
(async () => {
  const b = await chromium.launch();
  for (const n of process.argv.slice(2)) {
    const r = build(n), p = await b.newPage({ viewport: { width: 794, height: 1123 } }); await p.setContent(r.html); await p.evaluate(() => document.fonts.ready);
    const left = await p.evaluate(() => [...document.querySelectorAll('.pg')].map(g => { const e = [...g.querySelectorAll(':scope > :not(.ft)')], B = Math.max(...e.map(x => x.getBoundingClientRect().bottom)); return Math.round((g.getBoundingClientRect().bottom - 53 - B) / 3.78); }));
    const wide = await p.evaluate(() => [...document.querySelectorAll('.pg *')].filter(e => e.getBoundingClientRect().right > 794 - 55).length);
    console.log(n, left.map((x, i) => `${i + 1}쪽 남은 높이 ${x}mm`).join(' · '), wide ? '옆으로 넘침 ' + wide : ''); if (left.some(x => x < 0) || wide) process.exitCode = 1;
    await p.pdf({ path: path.join(DIR, r.out + '.pdf'), printBackground: true, preferCSSPageSize: true }); await p.close();
  }
  await b.close();
})();
