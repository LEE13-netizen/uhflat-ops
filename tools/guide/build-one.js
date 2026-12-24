// OPS 한 장 가이드(벽에 붙이는 쉬운 판) → A4 PDF + 그림
// 근거: 2026-12-24 대표 요청(Ops 11기 전달, 원문 "그 pdf 가이드는 한장짜리로 쉽게 만들어 줄수있어 ?")
// 쓰는 법: node tools/guide/build-one.js [이름 …]   결과: docs/사용가이드/한장/<이름>.pdf · <이름>-1.png …
// 기준: 본문 14pt 이상 · 그림 1장 + 번호 3~5개 · 번호마다 한 줄 · [단추]는 화면 글자 그대로 · 긴급 띠는 뺄 수 없음 · 한 면에 한 말만. 자세한 판 = 0?-*.md
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../docs/사용가이드/한장');
const SOS = { ko: ['119와 전화 먼저 → {w}[긴급]', '연습으로 누르거나 쓰지 않기 (진짜로 울림)'], en: ['Call 119 first → {w}[Emergency]', 'Never press or write it for practice (it really alerts everyone)'] };
const PAGES = {
  '01-프론트': [{ lang: 'ko', wide: true, img: '프론트', title: '프론트', first: '출근하면 [근무 시작] → [확인했습니다]', steps: [
    '「지금 손댈 것」 옆 글자 누르기 → 급한 방이 나옴',
    '「금일 입실」 → 손님 찾아 [입실]',
    '나간 방 누르기 → [손님 퇴실 → 퇴실 완료]',
    '<q>본관 1203 생수 2</q> 쓰고 [보내기] → 키핑이 받음',
    '퇴근할 때 [근무 끝]'], ask: '막히면 → 프론트 부서장' }],
  '02-룸메이드': [
    { lang: 'ko', img: '룸메이드-한', where: '「커맨드 센터」 → ', title: '룸메이드', first: '출근하면 [근무 시작]', steps: [
      '방에 들어가면 [▶ 시작]', '청소하고 [청소 기록 ▶] → [✔ 청소 완료]', '퇴실 청소는 O · X까지 → [✔ 체크 끝 · 인스펙 대기]', '고장 · 두고 간 물건은 [문제 알리기]', '다 끝나면 [근무 끝]'], ask: '막히면 → [도움] · 키핑 부서장' },
    { lang: 'en', img: '룸메이드-영', where: '「Command center」 → ', title: 'Room attendant', first: 'At work, tap [Start shift]', steps: [
      'Enter the room → [▶ Start]', 'Clean, then [Record cleaning ▶] → [✔ Done]', 'Check-out room: O or X → [✔ Check done · wait for inspection]', 'Broken or lost item → [Problem]', 'All done → [End shift]'], ask: 'Stuck? → [Help] or your supervisor' }],
};
const btn = s => s.replace(/\[([^\]]+)\]/g, '<span class="btn">$1</span>');
const CSS = `@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#1D1D1F;font-size:16pt;line-height:1.4;word-break:keep-all}
.pg{width:210mm;height:296.5mm;padding:11mm 12mm 10mm;display:flex;flex-direction:column;overflow:hidden;break-after:page}.pg:last-child{break-after:auto}
h1{font-size:32pt;line-height:1.1;margin:0 0 3mm;display:flex;justify-content:space-between;align-items:baseline}h1 small{font-size:14pt;letter-spacing:.12em}
.first{font-size:18pt;font-weight:700;border-top:3px solid #1D1D1F;padding:3mm 0 4mm}
.mid{flex:1;min-height:0;display:flex;gap:7mm;align-items:stretch}.wide .mid{flex-direction:column;gap:4mm}
img{display:block;border:1.5px solid #B9B9B5;border-radius:3mm;width:90mm;align-self:flex-start}.wide img{width:100%}
ol{list-style:none;margin:0;padding:0;flex:1;display:flex;flex-direction:column;justify-content:space-around}
li{display:flex;gap:4mm;align-items:flex-start;font-weight:600}.wide li{align-items:center}
li i{flex:none;width:11mm;height:11mm;border-radius:50%;background:#D7263D;color:#fff;font:800 19pt/11mm sans-serif;text-align:center}
.btn{display:inline-block;border:2px solid #1D1D1F;border-radius:2mm;padding:0 2mm;font-weight:800;line-height:1.4}q{quotes:none;background:#EFEFEC;border-radius:1.5mm;padding:0 1.5mm}
.sos{margin-top:4mm;background:#D7263D;color:#fff;border-radius:3mm;padding:3.5mm 5mm;font-size:17pt;font-weight:700}.sos .btn{border-color:#fff}.sos div+div{font-size:15pt;margin-top:1mm}
.ask{margin-top:3.5mm;font-size:16pt;font-weight:700}`;
const page = p => `<section class="pg${p.wide ? ' wide' : ''}" lang="${p.lang}"><h1>${p.title}<small>UHC OPS</small></h1><div class="first">${btn(p.first)}</div>
<div class="mid"><img alt="" src="data:image/png;base64,${fs.readFileSync(path.join(DIR, '그림', p.img + '.png')).toString('base64')}"><ol>${p.steps.map((s, i) => `<li><i>${i + 1}</i><div>${btn(s)}</div></li>`).join('')}</ol></div>
<div class="sos">${SOS[p.lang].map(s => `<div>${btn(s.replace('{w}', p.where || ''))}</div>`).join('')}</div><div class="ask">${btn(p.ask)}</div></section>`;
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PAGES)) {
    const L = PAGES[n]; if (!L) throw new Error('없는 이름: ' + n);
    const t = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
    await t.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style>${L.map(page).join('')}`);
    const over = await t.evaluate(() => [...document.querySelectorAll('.pg')].filter(p => { const m = p.querySelector('.mid'), o = p.querySelector('ol'); return p.scrollHeight > p.clientHeight + 1 || m.scrollHeight > m.clientHeight + 1 || o.scrollWidth > o.clientWidth + 1; }).length);
    if (over) { bad++; console.log('⚠ 한 면을 넘침: ' + n); }
    await t.pdf({ path: path.join(DIR, n + '.pdf'), preferCSSPageSize: true, printBackground: true });
    const S = await t.$$('.pg'); for (let i = 0; i < S.length; i++) await S[i].screenshot({ path: path.join(DIR, `${n}-${i + 1}.png`) });
    console.log('만듦: ' + n + ' · ' + L.length + '면'); await t.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
