// 룸메이드 v7 시안 — "지금 | 새" 나란히 묶기(2026-12-21). capture.js가 찍은 그림을 받아 tools/mock/maid-v7/에 PNG로 남긴다.
//   사용: SHOTS=<capture.js OUT 폴더> node tools/mock/maid-v7/compose.js
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const SHOTS = process.env.SHOTS, OUT = path.join(__dirname);
const SETS = [['01-phone-day', 'phone-day', '휴대폰 390 · 주간', 390], ['02-phone-dark', 'phone-night', '휴대폰 390 · 다크', 390], ['03-phone-day-en', 'phone-day-en', '휴대폰 390 · 영어', 390],
  ['04-pc-day', 'pc-day', 'PC 1440 · 주간', 720], ['05-pc-dark', 'pc-night', 'PC 1440 · 다크', 720]];
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 })).newPage();
  for (const [name, tag, title, w] of SETS) {
    const img = f => 'data:image/png;base64,' + fs.readFileSync(path.join(SHOTS, f)).toString('base64');
    await p.setContent(`<body style="margin:0;padding:16px;background:#e9e9e6;font:600 15px -apple-system,'Noto Sans KR',sans-serif;display:inline-block">
      <div style="margin:0 0 10px">룸메이드 단순 화면 v7 맞춤 시안 · ${title} · 가짜 자료</div>
      <div style="display:flex;gap:16px">${[['지금(v7.01)', 'now'], ['새 시안', 'new']].map(([t, k]) => `<figure style="margin:0"><figcaption style="margin:0 0 6px">${t}</figcaption><img style="width:${w}px;display:block;border:1px solid #bbb" src="${img(k + '-' + tag + '.png')}"></figure>`).join('')}</div></body>`);
    await p.waitForTimeout(200); await p.locator('body').screenshot({ path: path.join(OUT, name + '.png') }); console.log('묶음', name);
  }
  await b.close();
})();
