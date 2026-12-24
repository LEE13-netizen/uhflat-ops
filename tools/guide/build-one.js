// OPS 한 장 가이드(벽에 붙이는 쉬운 판) → A4 PDF + 그림
// 근거: 2026-12-24 대표 요청(Ops 11기 전달, 원문 "그 pdf 가이드는 한장짜리로 쉽게 만들어 줄수있어 ?")
// 쓰는 법: node tools/guide/build-one.js [이름 …]   결과: docs/사용가이드/한장/<이름>.pdf · <이름>-1.png …
// 기준: 본문 14pt 이상 · 그림 1장 + 번호 3~5개 · 번호마다 한 줄 · [단추]는 화면 글자 그대로 · 긴급 띠는 뺄 수 없음 · 한 면에 한 말만. 자세한 판 = 0?-*.md
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../docs/사용가이드/한장');
const SOS = { ko: ['119와 전화 먼저 → {w}[긴급]', '연습으로 누르거나 쓰지 않기 (진짜로 울림)'], en: ['Call 119 first → {w}[Emergency]', 'Never press or write it for practice (it really alerts everyone)'] };
const PAGES = {
  '01-프론트': [{ lang: 'ko', wide: true, img: '프론트', title: '프론트', first: '출근하면 [근무 시작] → [확인했습니다]', once: '첫날 한 번: 내 이름 → [잠금 화면 알림] → [알림 받기]', steps: [
    '「지금 손댈 것」 옆 글자 누르기 → 급한 방이 나옴',
    '「금일 입실」 → 손님 찾아 [입실]',
    '나간 방 누르기 → [손님 퇴실 → 퇴실 완료]',
    '<q>본관 1203 생수 2</q> 쓰고 [보내기] → 키핑이 받음',
    '퇴근할 때 [근무 끝]'], ask: '막히면 → 프론트 부서장' }],
  '02-룸메이드': [
    { lang: 'ko', img: '룸메이드-한', where: '「커맨드 센터」 → ', title: '룸메이드', first: '출근하면 [근무 시작]', once: '첫날 한 번 [알림 받기]', steps: [
      '방에 들어가면 [▶ 시작]', '청소하고 [청소 기록 ▶] → [✔ 청소 완료]', '퇴실 청소는 항목마다 O(좋음) · X(문제) → [✔ 체크 끝 · 인스펙 대기]', '고장 · 두고 간 물건은 [문제 알리기]', '다 끝나면 [근무 끝]'], ask: '막히면 → [도움] · 키핑 부서장' },
    { lang: 'en', img: '룸메이드-영', where: '「Command center」 → ', title: 'Room attendant', first: 'At work, tap [Start shift]', once: 'First day: [Turn on alerts]', steps: [
      'Enter the room → [▶ Start]', 'Clean, then [Record cleaning ▶] → [✔ Done]', 'Check-out room: O (good) or X (problem) → [✔ Check done · wait for inspection]', 'Broken or lost item → [Problem]', 'All done → [End shift]'], ask: 'Stuck? → [Help] or your supervisor' }],
  '03-하우스맨': [{ lang: 'ko', img: '하우스맨', title: '하우스맨', where: '「커맨드 센터」 → ', first: '출근하면 [근무 시작]', once: '첫날 한 번: ☰ 메뉴 → [잠금 화면 알림] → [알림 받기]', steps: [
    '「인스펙 대기」 누르기 → 볼 방이 나옴', '[체크 보기 · 인스펙 ▶] → 방 보고 [✔ 인스펙 완료 · 입실 가능]', '☰ 메뉴 → 「처리 대기」 → 갖다 주고 [완료]', '물어볼 것은 「커맨드 센터」에 쓰기', '퇴근할 때 ☰ 메뉴 → [근무 끝]'], ask: '막히면 → 키핑 부서장' }],
  '04-시설': [{ lang: 'ko', img: '시설', title: '시설', where: '「업무 대화」 → ', first: '출근하면 [근무 시작]', once: '첫날 한 번 [알림 받기]', steps: [
    '고치러 가면 [▶ 시작]', '다 고치면 [✔ 완료 보고] → 한 일 고르기', '못 고치면 [조치 불가] → 이유 고르기', '새로 본 고장은 [문제 알리기]', '퇴근할 때 [근무 끝]'], ask: '막히면 → [도움] · 시설 부서장' }],
  '05-부서장': [
    { lang: 'ko', wide: true, img: '부서장', title: '부서장', first: '출근하면 [근무 시작] → [확인했습니다]', once: '첫날 한 번: 내 이름 → [잠금 화면 알림] → [알림 받기]', steps: [
      '「지금 손댈 것」 옆 글자 누르기 → 급한 방이 나옴', '「오늘 업무」 누르기 → 우리 부서 할 일', '내 이름 → [직원·권한] → 새 직원 [승인]', '내 이름 → [감사 로그] → 잘못 누른 것 [되돌리기]', '퇴근할 때 [근무 끝]'], ask: '막히면 → SYSTEM OWNER' },
    { lang: 'ko', wide: true, img: '부서장-키핑', title: '키핑 부서장', where: '「커맨드 센터」 → ', first: '아침에 「운영판」 → 「청소표」', steps: [
      '「오늘 배정」 → 사람 누르고 방 누르기 → [배정 끝]', '「인스펙 대기」 → [체크 보기 · 인스펙 ▶] → [✔ 인스펙 완료 · 입실 가능]', '검은 단추 누르기 → 다음 할 일이 올라옴', '내 이름 → [직원·권한] → 새 직원 [승인]', '퇴근할 때 「메뉴」 → [근무 끝]'], ask: '막히면 → SYSTEM OWNER' }],
  '06-관리-OWNER': [{ lang: 'ko', wide: true, img: '관리', title: '관리 · OWNER', where: '「커맨드 센터」 → ', first: '로그인하면 「운영 요약」이 나옴', once: '첫날 한 번: 내 이름 → [잠금 화면 알림] → [알림 받기]', steps: [
    '맨 위 한 줄 보기 → 오늘 상태', '「손볼 곳」 누르기 → 급한 방이 나옴', '「전체 메뉴」 → 정산', '내 이름 → [감사 로그] → 누가 무엇을 했는지', '내 이름 → [직원·권한] → 새 직원 [승인]'], ask: '막히면 → OPS 담당' }],
};
const btn = s => s.replace(/\[([^\]]+)\]/g, '<span class="btn">$1</span>');
const CSS = `@page{size:A4;margin:0}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#1D1D1F;font-size:16pt;line-height:1.4;word-break:keep-all}
.pg{width:210mm;height:296.5mm;padding:11mm 12mm 10mm;display:flex;flex-direction:column;overflow:hidden;break-after:page}.pg:last-child{break-after:auto}
h1{font-size:32pt;line-height:1.1;margin:0 0 3mm;display:flex;justify-content:space-between;align-items:baseline}h1 small{font-size:14pt;letter-spacing:.12em}
.first{font-size:18pt;font-weight:700;border-top:3px solid #1D1D1F;padding:3mm 0 4mm;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1.5mm 6mm}.first small{font-size:14.5pt;font-weight:600}
.mid{flex:1;min-height:0;display:flex;gap:7mm;align-items:stretch}.wide .mid{flex-direction:column;gap:4mm}
img{display:block;border:1.5px solid #B9B9B5;border-radius:3mm;width:90mm;align-self:flex-start}.wide img{width:100%}
ol{list-style:none;margin:0;padding:0;flex:1;display:flex;flex-direction:column;justify-content:space-around}
li{display:flex;gap:4mm;align-items:flex-start;font-weight:600}.wide li{align-items:center}
li i{flex:none;width:11mm;height:11mm;border-radius:50%;background:#D7263D;color:#fff;font:800 19pt/11mm sans-serif;text-align:center}
.btn{display:inline-block;border:2px solid #1D1D1F;border-radius:2mm;padding:0 2mm;font-weight:800;line-height:1.4}q{quotes:none;background:#EFEFEC;border-radius:1.5mm;padding:0 1.5mm}
.sos{margin-top:4mm;background:#D7263D;color:#fff;border-radius:3mm;padding:3.5mm 5mm;font-size:17pt;font-weight:700}.sos .btn{border-color:#fff}.sos div+div{font-size:15pt;margin-top:1mm}
.ask{margin-top:3.5mm;font-size:16pt;font-weight:700}`;
const page = p => `<section class="pg${p.wide ? ' wide' : ''}" lang="${p.lang}"><h1>${p.title}<small>UHC OPS</small></h1><div class="first"><span>${btn(p.first)}</span>${p.once ? `<small>${btn(p.once)}</small>` : ''}</div>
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
