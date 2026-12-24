// OPS 사용 가이드 md → A4 PDF + 첫 쪽 그림(PNG)
// 근거: 2026-12-19 대표 지시(Ops 10기 전달, 원문 "현재 ops사용가이드 pdf 가이드 틀만 한번 잡아줄래 ?") · docs/사용가이드/README.md 4장
// 쓰는 법(저장소 맨 위에서): node tools/guide/build-pdf.js docs/사용가이드/01-프론트.md [더 많은 md …]
// 결과: docs/사용가이드/견본/<이름>.pdf · <이름>.png
// - 새 도구 · 외부 글꼴 · 인터넷 없음: md는 아래 작은 변환기(제목 · 목록 · 번호 목록 · 인용 · 굵게 · 그림 · 문단만)로 HTML이 되고, 이미 설치된 Playwright(Chromium)로 인쇄한다.
// - 모양(v3: 흰 바탕 · 검정 · 회색 · 큰 단계 번호 · 얇은 선)은 이 파일의 CSS 한 곳에서만 고친다.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 그림 줄: ![설명](그림/x.png) — 한 줄에 여러 개면 나란히. 설명 끝에 |60 처럼 쓰면 종이 너비의 60%. 그림은 md 파일 옆 폴더에서 읽어 PDF 안에 넣는다
let baseDir = '.';
const IMG = /!\[([^\]|]*)(?:\|(\d+))?\]\(([^)]+)\)/g;
function figs(line) {
  const L = [...line.matchAll(IMG)].map(([, alt, w, src]) => {
    const f = path.join(baseDir, src); if (!fs.existsSync(f)) throw new Error('그림 없음: ' + f);
    return `<figure style="width:${w || 100}%"><img alt="${esc(alt)}" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${esc(alt)}</figcaption></figure>`;
  });
  return `<div class="figs">${L.join('')}</div>`;
}
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')            // 링크는 글자만(종이에서 못 누름)
  .replace(/\[([^\]]+)\]/g, '<span class="btn">$1</span>')   // [단추 이름] → 테두리 단추(대괄호는 빼고)
  .replace(/〔([^〕]*)〕/g, '<span class="ph">$1</span>');    // 채울 곳 자리 표시

function md2html(md) {
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { close(); continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { close(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { close(); out.push(`<p class="who">${inline(m[1])}</p>`); continue; }
    if ((m = line.match(/^\d+\.\s+(.*)$/))) { if (list !== 'ol') { close(); out.push('<ol class="steps">'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if ((m = line.match(/^[-*]\s+(.*)$/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if (/^!\[/.test(line)) { close(); out.push(figs(line)); continue; }
    close(); out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join('\n');
}

const CSS = `
@page { size: A4; margin: 13mm 14mm 12mm 14mm; }
@media screen { body { padding: 16mm 15mm; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif; color: #1D1D1F; font-size: 10pt; line-height: 1.5; background: #fff; }
.top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1D1D1F; padding-bottom: 6px; margin-bottom: 10px; }
.top .brand { font-weight: 800; letter-spacing: .14em; font-size: 9pt; }
.top .meta { color: #6F6F6F; font-size: 8.5pt; }
h1 { font-size: 19pt; margin: 4px 0 4px; letter-spacing: -.01em; }
h2 { font-size: 11.5pt; margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #E8E8E5; text-transform: none; }
p.who { margin: 0 0 6px; color: #444; background: #F5F5F3; border-left: 3px solid #1D1D1F; padding: 6px 10px; }
ol.steps { list-style: none; counter-reset: s; padding: 0; margin: 4px 0; }
ol.steps > li { counter-increment: s; position: relative; padding: 6px 0 6px 46px; border-bottom: 1px solid #E8E8E5; min-height: 41px; break-inside: avoid; }
ol.steps > li::before { content: counter(s); position: absolute; left: 0; top: 4px; width: 32px; height: 32px; border-radius: 8px; background: #1D1D1F; color: #fff; font-weight: 800; font-size: 15pt; display: flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; }
ul { padding-left: 18px; margin: 4px 0; } ul > li { margin: 3px 0; }
h2 { break-after: avoid; } ul > li, p { break-inside: avoid; }
.figs { display: flex; gap: 10px; justify-content: center; align-items: flex-start; margin: 6px 0; break-inside: avoid; }
figure { margin: 0; } figure img { display: block; width: 100%; border: 1px solid #D8D8D4; border-radius: 6px; }
figcaption { font-size: 8.5pt; color: #6F6F6F; margin-top: 3px; text-align: center; }
.btn { display: inline-block; border: 1px solid #1D1D1F; border-radius: 6px; padding: 0 5px; font-weight: 700; font-size: 9.5pt; line-height: 1.5; white-space: nowrap; }
.ph { color: #6F6F6F; background: repeating-linear-gradient(135deg,#F5F5F3 0 6px,#EDEDEA 6px 12px); border-radius: 4px; padding: 0 4px; }
code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 9pt; color: #444; }
.foot { margin-top: 14px; padding-top: 6px; border-top: 1px solid #E8E8E5; color: #6F6F6F; font-size: 8pt; display: flex; justify-content: space-between; }
`;

function page(md, name) {
  const today = new Date().toISOString().slice(0, 10);
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${CSS}</style></head><body>
<div class="top"><span class="brand">UHC OPS · 사용 가이드</span><span class="meta">${today} 판 · 그림은 지어낸 자료</span></div>
${md2html(md)}
<div class="foot"><span>원본: docs/사용가이드/${esc(name)}.md</span><span>© 2026 UHC OPERATION SYSTEM</span></div>
</body></html>`;
}

(async () => {
  const files = process.argv.slice(2);
  if (!files.length) { console.log('쓰는 법: node tools/guide/build-pdf.js docs/사용가이드/01-프론트.md'); process.exit(1); }
  const outDir = path.join('docs', '사용가이드', '견본');
  fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });   // A4 96dpi, 그림은 2배(대표가 봄)
  for (const f of files) {
    const name = path.basename(f, '.md');
    baseDir = path.dirname(f);
    await pg.setContent(page(fs.readFileSync(f, 'utf8'), name), { waitUntil: 'load' });
    await pg.emulateMedia({ media: 'screen' });
    await pg.screenshot({ path: path.join(outDir, name + '.png'), fullPage: false });   // 첫 쪽 모양(종이 여백 포함)
    await pg.emulateMedia({ media: 'print' });
    await pg.pdf({ path: path.join(outDir, name + '.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    const pages = (fs.readFileSync(path.join(outDir, name + '.pdf'), 'latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length;
    if (pages > 2) console.log('⚠ 2쪽을 넘었습니다:', name, pages + '쪽');   // README 2장: A4 2쪽까지
    console.log('만듦:', path.join(outDir, name + '.pdf'), '·', name + '.png');
  }
  await b.close();
})().catch((e) => { console.error('실패:', e.message); process.exit(1); });
