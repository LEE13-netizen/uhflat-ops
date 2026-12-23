// 2026-12-23 재검수 A16 · A17 · A20 · A21(결정 467): 찾기 · 휴대폰
//   (A20 채팅 탭 · A17 떠 있는 [홈]은 다른 PR의 시험 ui-float · ui-homecc가 봄)
//   ② A17 휴대폰 위 띠: 남은 수가 잘리지 않음(수가 칩 맨 앞)
//   ④ A21 예약표 멈춤 경고 [예약표 올리기 ▶] → 파일 단추가 있는 칸 ⑤ A16 찾기 결과를 누르면 그 자리까지(금일 입실 탭 · 템플릿 찾기 말 · 내일 청소표 만들기 · 공지 탭)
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
const NTC = page => page.evaluate(() => { OPS.Notices = Object.assign({}, OPS.Notices, { state: () => ({ on: true }), list: () => [{ id: 1, title: '시험 공지', scopeName: '전체', unread: true, by: '시험' }], btn: () => '' }); document.dispatchEvent(new Event('ops:cctabs')); });
const find = async (page, q) => { await page.evaluate(() => document.getElementById('findBtn').click()); await page.waitForTimeout(200); await page.fill('#findQ', q); await page.waitForTimeout(150); await page.press('#findQ', 'Enter'); await page.waitForTimeout(700); };
const PE = log => log.filter(x => /pageerror/.test(x)).slice(0, 1).join();
(async () => {
  const b = await chromium.launch();
  const pc = async (w, h) => {
    const { ctx, page, log } = await boot(b, { width: w, height: h }); await shut(page); await go(page, 'center'); await NTC(page); await page.waitForTimeout(700); await shut(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/fofind-${w}.png` });
    if (w === 1440) {   // ④ ⑤
      await page.click('.resvtop [data-resvgo]'); await page.waitForTimeout(700);
      const u = await page.evaluate(() => { const e = document.getElementById('resvUpCard'), r = e && e.getBoundingClientRect(); return { on: !!r && r.height > 0 && r.top < innerHeight && r.bottom > 0, f: !!(e && e.querySelector('#rFile')) }; });
      rec('④ 예약표 멈춤 경고 [예약표 올리기 ▶] → 「예약표 반영」 칸(파일 단추)이 화면에', u.on && u.f, JSON.stringify(u));
      await find(page, '와이파이'); const t1 = await page.evaluate(() => { const e = document.getElementById('tpq'); return e && e.value; });
      await find(page, '내일 청소표'); const t2 = await page.evaluate(() => { const e = document.getElementById('ctmCard'), r = e && e.getBoundingClientRect(); return !!r && r.top < innerHeight && r.bottom > 0; });
      await find(page, '체크인'); const t3 = await page.evaluate(() => { const e = document.querySelector('[data-chtab][aria-selected="true"]'); return e && e.dataset.chtab; });
      await find(page, '공지'); const t4 = await page.evaluate(() => { const e = document.querySelector('[data-chtab][aria-selected="true"]'); return e && e.dataset.chtab; });
      rec('⑤ 찾기: 와이파이 → 템플릿(찾기 칸에 그 말) · 내일 청소표 → 만들기 칸 · 체크인 → 금일 입실 탭 · 공지 → 공지 탭', t1 === '와이파이' && t2 && t3 === 'arr' && t4 === 'ntc' && !PE(log), JSON.stringify({ t1, t2, t3, t4 }) + PE(log));
    }
    await ctx.close();
  };
  const phone = async () => {
    const { ctx, page, log } = await boot(b, null); await shut(page); await page.addStyleTag({ content: '#conn{display:none!important}' });   // 시험판의 연결 안내 상자(운영에는 없음)
    await go(page, 'center'); await NTC(page); await page.waitForTimeout(700); await shut(page);
    const chip = () => page.evaluate(() => { const o = document.querySelector('.openbar .obr').getBoundingClientRect(); return [...document.querySelectorAll('.openbar .ob.hot b')].map(e => { const r = e.getBoundingClientRect(), t = e.parentNode.getBoundingClientRect(); return { in: r.right <= o.right + 1, first: r.left - t.left < 20 }; }); });
    const c1 = await chip(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/fofind-ph.png' });
    await page.evaluate(() => { const o = document.querySelector('.openbar'), x = o.querySelector('.ob.hot'); const y = x.cloneNode(true); x.after(y); }); const c2 = await chip();
    rec('② 휴대폰 위 띠: 빨간 칩의 수가 맨 앞이라 잘리지 않음(칩 하나 · 둘)', c1.length === 1 && c1[0].in && c1[0].first && c2.length === 2 && c2.every(x => x.first), JSON.stringify({ c1, c2 }));
    await ctx.close();
  };
  try { await Promise.all([pc(1440, 900), phone()]); } finally { await b.close(); }
  const ok = R.length === 3 && R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
