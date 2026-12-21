// 예약표 자동 반영 멈춤 경고 ↔ 붙어 있는 「미마감」 띠 겹침 0(2026-12-21 Ops 전달: 운영 v6.73 PC 프론트, 커맨드 센터 · 처리 대기에서 경고 글자가 띠 밑으로 반쯤 가려짐)
//   원인: 띠(#openbar)는 화면에 붙고(sticky) 경고(.resvtop)는 따라 올라가 조금만 내려도 띠 밑으로 들어감 → PC는 경고도 띠 바로 아래에 붙임(web/web.css .resvtop)
//   ① PC 1440 · 1280: 커맨드 센터 · 처리 대기, 맨 위 · 60px 내린 뒤 모두 겹침 0 · 경고 전부 화면 안
//   ② 휴대폰 390: 커맨드 센터 맨 위 · 내린 뒤 겹침 0
const { open, chromium, go } = require('./ui-common.js');
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [{ id: 12, at: '2026-12-02T00:10:00Z', uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: '1713 생수 3병 부탁해요', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }];
async function boot(b, vp) {
  const { ctx, page, log } = await open(b, { role: 'fo', mobile: !vp });
  if (vp) await page.setViewportSize(vp);
  await page.evaluate(rows => {
    window.__rows = rows;
    OPS.Auth = { kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: ['FO'] };
    const q = tbl => { const st = { f: [], lim: null };
      const api = { select() { return api; }, order() { return api; }, limit(n) { st.lim = n; return api; }, lt() { return api; }, gte() { return api; }, gt() { return api; }, is() { return api; }, in() { return api; },
        eq(c, v) { st.f.push(r => r[c] === v); return api; }, maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (tbl === 'sync_state') return { data: st.f.every(f => f({ source: 'resv' })) ? [{ last_ok_at: '2026-12-01T16:28:00Z', last_code: 'err', last_msg: '예약번호 꼴이 아님 — 결과 전체 거절 · 다시 시도 중', fail_streak: 9, rooms_changed: 0, hold_at: null, hold_diff: null }] : [], error: null };
        if (tbl === 'ops_docs') return { data: [{ data: JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {} }], error: null };
        if (tbl === 'chat_msgs') return { data: window.__rows.slice(), error: null };
        if (tbl === 'chat_reads') return { data: [], error: null };
        return { data: [], error: null }; };
      return api; };
    OPS.SB = { from: q, rpc: async fn => fn === 'chat_need' || fn === 'chat_ref_status' ? { data: [], error: null } : { data: null, error: { code: 'x', message: 'no' } },
      channel() { const c = { on() { return c; }, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; } };
  }, ROWS);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(500);
  return { ctx, page, log };
}
const ov = page => page.evaluate(() => {
  const ob = document.getElementById('openbar'), rt = document.querySelector('.resvtop .stale'); if (!ob || !rt) return { ob: !!ob, rt: !!rt };
  const a = ob.getBoundingClientRect(), c = rt.getBoundingClientRect();
  return { y: Math.round(scrollY), overlap: Math.max(0, Math.round(Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top))), inView: c.top >= 0 && c.bottom <= innerHeight, obB: Math.round(a.bottom), rtT: Math.round(c.top) };
});
(async () => {
  const b = await chromium.launch();
  try {
    for (const [vp, tabs] of [[{ width: 1440, height: 900 }, ['center', 'work']], [{ width: 1280, height: 800 }, ['center', 'work']], [null, ['center']]]) {
      for (const tab of tabs) {
        const { ctx, page, log } = await boot(b, vp); await shut(page);
        await go(page, tab); await page.waitForTimeout(1500); await shut(page);
        await page.addStyleTag({ content: '#conn{display:none!important}' }); await page.evaluate(() => dispatchEvent(new Event('resize'))); await page.waitForTimeout(400);
        const a = await ov(page); await page.evaluate(() => window.scrollTo(0, 60)); await page.waitForTimeout(300); const c = await ov(page);
        const w = vp ? vp.width : 390, need = w > 600;   // 휴대폰은 경고가 따라 올라가 화면 밖으로 나가는 것이 정상(붙이지 않음) — 겹침만 0
        rec(`${w === 390 ? '②' : '①'} ${w} ${tab === 'center' ? '커맨드 센터' : '처리 대기'}: 경고 있음 · 맨 위 / 60px 내린 뒤 겹침 0${need ? ' · 경고 화면 안' : ''}`,
          a.overlap === 0 && c.overlap === 0 && (!need || (a.inView && c.inView)) && !log.some(x => /pageerror/.test(x)), JSON.stringify({ a, c, err: log.filter(x => /pageerror/.test(x)).slice(0, 1) }));
        await ctx.close();
      }
    }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
