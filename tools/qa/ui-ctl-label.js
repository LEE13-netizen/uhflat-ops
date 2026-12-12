// 2026-12-12 대표 지적(Ops 5기 06:45 UTC "상황판에서 15시 입실 이랑 지금 2실 단어 겹쳐서 나오네"): 운영 요약 「오늘 정비 진행」 그림의
//   "15:00 입실" 글자(15시 선 오른쪽)와 "지금 n실" 글자(지금 선 왼쪽)가 15~17시 사이에 같은 자리에 그려졌다.
//   시험: 여러 시각(14:30 · 15:10 · 15:45 · 16:30 · 18:00) × 폭(360 · 390 · 1280 · 1280 전체 화면)에서 두 글자 상자가 겹치지 않음 · 15시 선 · 지금 선이 다른 글자를 가로지르지 않음 · 그림 밖으로 넘치지 않음.
//   가짜 자료(시험판 기본 예약표) · 로컬 저장만.
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
async function progress(page) {
  await page.evaluate(async T => {
    const day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[T];
    const ids = Object.entries(day.rooms).filter(([id, s]) => s.stay === '퇴실·입실' || s.stay === '퇴실').map(([id]) => id);
    const cur = id => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null;
    const A = r => ({ name: 'qa', uid: '', role: r });
    for (const id of ids.slice(0, 6)) await OPS.Svc.checkout(T, id, cur(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] });
    for (const id of ids.slice(0, 4)) await OPS.Svc.start(T, id, cur(id), A('HK'));
    for (const id of ids.slice(0, 4)) await OPS.Svc.cleaned(T, id, cur(id), A('HK'));
    for (const id of ids.slice(0, 2)) await OPS.Svc.done(T, id, cur(id), A('HK'), 0, 0);
  }, T);
}
const boxes = page => page.evaluate(() => {
  const s = document.querySelector('.ctl-svg'); if (!s) return null;
  const r = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  const lx = e => { if (!e) return null; const b = e.getBoundingClientRect(); return (b.left + b.right) / 2; };
  return { svg: r(s), d: r(s.querySelector('.dlt')), n: r(s.querySelector('.nwt')), nt: (s.querySelector('.nwt') || {}).textContent || '', dlx: lx(s.querySelector('line.dl')), nwx: lx(s.querySelector('line.nw')) };
});
const hit = (a, b) => !!(a && b) && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const hm of ['14:30', '15:10', '15:45', '16:30', '18:00']) {
    const { ctx, page, log } = await open(b, { role: 'mg', time: `${T}T${hm}:00+09:00` });
    await progress(page); await page.waitForTimeout(400);
    await page.evaluate(() => { const t = document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]') && (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))); if (t) t.click(); }); await page.waitForTimeout(400);
    const res = [];
    for (const [w, tv] of [[360, 0], [390, 0], [1280, 0], [1280, 1]]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.evaluate(tv => { document.body.classList.toggle('ctltv', !!tv); }, tv); await page.waitForTimeout(250);
      const x = await boxes(page);
      const cross = (bx, lx) => !!(bx && lx != null) && lx > bx.l + 0.5 && lx < bx.r - 0.5;   // 선이 글자 상자를 가로지름
      const ok = x && x.d && x.n && !hit(x.d, x.n) && !cross(x.d, x.nwx) && !cross(x.n, x.dlx) && x.n.l >= x.svg.l - 0.5 && x.n.r <= x.svg.r + 0.5 && x.d.r <= x.svg.r + 0.5;
      res.push({ w: w + (tv ? 'tv' : ''), ok, x });
    }
    const bad = res.filter(r => !r.ok);
    rec(`${hm} "15:00 입실" · "지금 n실" 글자 겹침 0 · 선이 글자를 가로지르지 않음 · 그림 밖 넘침 0(360 · 390 · 1280 · 전체 화면)`, !bad.length, bad.length ? JSON.stringify(bad.map(r => ({ w: r.w, d: r.x && r.x.d, n: r.x && r.x.n }))).slice(0, 300) : res.map(r => r.w).join(' · ') + ` · ${res[0].x && res[0].x.nt}`);
    errs.push(...log.filter(x => /pageerror|^error/.test(x)));
    if (process.env.SHOT && hm === '15:45') for (const w of [390, 1280]) { await page.evaluate(() => document.body.classList.remove('ctltv')); await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200); const el = await page.$('.ctl-time'); if (el) await el.screenshot({ path: `${process.env.SHOT}/ctl-label-${w}.png` }); }
    await ctx.close();
  }
  rec('화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n운영 요약 글자 겹침 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
