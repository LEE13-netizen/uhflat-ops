// 2026-12-21 대표 결정 421 = 가: 「의견 보내기」 자리
//   ① PC 1440(왼쪽 메뉴 줄 보임): 줄 맨 아래 연결 점(.rst) 바로 위에 아이콘 + 「의견」(44px · 대비 4.5) · 단추는 화면에 하나 · 누르면 같은 의견 창
//   ② 숫자 점(fbdot) 그대로(OWNER = 새 의견 수)
//   ③ 휴대폰 390 · 1100~1439px 「청소 · 재실」(줄이 접힘): 「내 계정」 쪽 제자리 「의견 보내기」로 돌아감
//   ④ 영어 화면: 줄의 「의견」에 한글이 남지 않음
//   가짜 서버(OPS.SB)만 — 시험 DB · 운영 DB에 연결하지 않음
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
async function boot(b, vp, mobile) {
  const ctx = mobile ? null : await b.newContext({ viewport: vp, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const { ctx: c2, page: P, log } = await open(b, { role: 'fo', mobile, keep: ctx || undefined });
  if (!(await P.evaluate(() => !!window.OPS_FEEDBACK))) await P.addScriptTag({ url: 'http://127.0.0.1:8765/web/feedback.js' });
  await P.evaluate(() => {
    OPS.Auth = { kind: 'personal', uid: 'u-own', name: '시험주인', owner: true, head: false, lead: false, dept: 'MG', homeB: '', allowed: ['FO', 'HK', 'FM', 'MG'] };
    const q = { select() { return q; }, eq() { return Promise.resolve({ count: 3, data: [] }); }, order() { return q; }, limit() { return Promise.resolve({ data: [] }); } };
    OPS.SB = Object.assign(OPS.SB || {}, { from: () => q });
    window.OPS_FEEDBACK.mount();
  });
  await P.waitForTimeout(400);
  await P.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await P.waitForTimeout(700); await shut(P);
  return { ctx: ctx || c2, P, log };
}
const where = P => P.evaluate(() => {
  const b = document.getElementById('fbBtn'); if (!b) return null;
  const r = b.getBoundingClientRect(), rail = b.closest('#rail'), cs = getComputedStyle(b);
  const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lum = c => { const a = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  let bg = 'rgba(0, 0, 0, 0)', e = b; while (e && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(e).backgroundColor; e = e.parentElement; }
  const L1 = lum(rgb(cs.color)), L2 = lum(rgb(bg)), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  return { n: document.querySelectorAll('#fbBtn').length, rail: !!rail, nextRst: !!(b.nextElementSibling && b.nextElementSibling.classList.contains('rst')), t: b.textContent.replace(/\s+/g, ' ').trim(), icon: !!b.querySelector('svg'), h: Math.round(r.height), vis: r.width > 0 && r.height > 0, cr: Math.round(cr * 10) / 10, dot: (b.querySelector('.fbdot') || {}).textContent || '' };
});
(async () => {
  const b = await chromium.launch(); const errs = [];
  { const { ctx, P, log } = await boot(b, { width: 1440, height: 900 });
    await P.waitForTimeout(500); const w = await where(P);
    rec('① PC 1440: 「의견」 = 왼쪽 메뉴 줄 · 연결 점 바로 위 · 아이콘 · 44px 이상 · 대비 4.5 이상 · 화면에 하나', w && w.n === 1 && w.rail && w.nextRst && /^의견/.test(w.t) && !/의견 보내기/.test(w.t) && w.icon && w.h >= 44 && w.cr >= 4.5, JSON.stringify(w));
    rec('② 숫자 점 그대로(OWNER = 새 의견 3)', w && w.dot === '3', w && w.dot);
    await P.locator('#fbBtn').click(); await P.waitForTimeout(400);
    const pan = await P.evaluate(() => { const x = document.getElementById('fbPanel'); return !!x && x.getBoundingClientRect().width > 0; });
    rec('① 누르면 같은 의견 창(#fbPanel)', pan, String(pan));
    await P.evaluate(() => { const x = document.querySelector('#fbPanel [data-fb="close"]'); if (x) x.click(); });
    // ③ 1280 「청소 · 재실」: 줄이 접힘 → 제자리
    await P.setViewportSize({ width: 1280, height: 900 });
    await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(800); await shut(P);
    const w2 = await where(P);
    rec('③ 1280 「청소 · 재실」(줄 접힘): 제자리 「의견 보내기」 · 하나', w2 && w2.n === 1 && !w2.rail && /의견 보내기/.test(w2.t), JSON.stringify(w2));
    await P.setViewportSize({ width: 1440, height: 900 }); await P.waitForTimeout(400);
    const w3 = await where(P);
    rec('③ 다시 1440: 줄로 돌아옴(창 크기를 바꿔도 하나)', w3 && w3.n === 1 && w3.rail && w3.nextRst, JSON.stringify(w3));
    // ④ 영어 화면
    await P.evaluate(() => { const b = document.getElementById('langBtn'); if (b) b.click(); }); await P.waitForTimeout(700);
    await P.mouse.move(900, 450); await P.waitForTimeout(200);   // 단추 위 hover(반투명 바탕)를 대비 계산에서 빼려고
    const w4 = await where(P);
    rec('④ 영어 화면: 줄의 「의견」에 한글 없음 · 대비 4.5 이상', w4 && w4.rail && !/[가-힣]/.test(w4.t) && w4.cr >= 4.5, JSON.stringify(w4));
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close(); }
  { const { ctx, P, log } = await boot(b, null, true);
    const w = await where(P);
    rec('③ 휴대폰 390: 메뉴 줄 없음 → 제자리 「의견 보내기」 · 하나', w && w.n === 1 && !w.rail && /의견 보내기/.test(w.t), JSON.stringify(w));
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close(); }
  rec('화면 오류 0', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `ui-fb-rail: 실패 ${f}/${R.length}` : `ui-fb-rail: 통과 ${R.length}/${R.length}`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
