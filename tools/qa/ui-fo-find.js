// 2026-12-23 재검수 A16 · A17 · A20 · A21(결정 467): 찾기 · 휴대폰
//   ① A20 채팅 탭(업무 대화 · 금일 입실 · 공지 · 오늘 업무 · 알림)이 PC 1440 · 1280 · 휴대폰에서 모두 보임 · [자동 기록]과 겹침 0 · 다른 탭을 눌러도 탭 자리 그대로
//   ② A17 휴대폰 위 띠: 남은 수가 잘리지 않음(칩 하나 = 전부 · 둘 이상 = 수가 앞) ③ A17 떠 있는 [홈]은 위 [커맨드 센터]가 보이는 동안 숨음 → 내렸다 올리면 나옴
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
const tabsAt = page => page.evaluate(() => { const T = document.getElementById('chatTabs').getBoundingClientRect(), A = document.querySelector('#chatPane [data-chautot]').getBoundingClientRect();
  const P = document.getElementById('chatPane').getBoundingClientRect(), L = [...document.querySelectorAll('#chatTabs [data-chtab]')].map(e => { const r = e.getBoundingClientRect(); return { k: e.dataset.chtab, l: Math.round(r.left), t: Math.round(r.top - P.top), h: Math.round(r.height), in: r.left >= T.left - 1 && r.right <= T.right + 1 && r.right <= innerWidth, hit: !!A.width && r.left < A.right && r.right > A.left && r.top < A.bottom && r.bottom > A.top }; });
  return { L, sw: document.documentElement.scrollWidth - innerWidth }; });
const pos = o => o.L.map(x => x.k + x.l + ',' + x.t).join(' ');
const find = async (page, q) => { await page.evaluate(() => document.getElementById('findBtn').click()); await page.waitForTimeout(200); await page.fill('#findQ', q); await page.waitForTimeout(150); await page.press('#findQ', 'Enter'); await page.waitForTimeout(700); };
const PE = log => log.filter(x => /pageerror/.test(x)).slice(0, 1).join();
(async () => {
  const b = await chromium.launch();
  const pc = async (w, h) => {
    const { ctx, page, log } = await boot(b, { width: w, height: h }); await shut(page); await go(page, 'center'); await NTC(page); await page.waitForTimeout(700); await shut(page);
    const a = await tabsAt(page); await page.click('[data-chtab="alert"]'); await page.waitForTimeout(300); const c = await tabsAt(page);
    rec(`① ${w} 탭 5개 모두 보임 · [자동 기록]과 겹침 0 · 탭을 바꿔도 자리 그대로`, a.L.length === 5 && a.L.every(x => x.in && !x.hit) && pos(a) === pos(c) && a.sw <= 0 && !PE(log), JSON.stringify({ a: pos(a), c: pos(c) }) + PE(log));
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
    const a = await tabsAt(page);
    rec('① 휴대폰 390 탭 5개 모두 보임 · [자동 기록]과 겹침 0 · 44px', a.L.length === 5 && a.L.every(x => x.in && !x.hit && x.h >= 44) && a.sw <= 0, JSON.stringify(a));
    const chip = () => page.evaluate(() => { const o = document.querySelector('.openbar .obr').getBoundingClientRect(); return [...document.querySelectorAll('.openbar .ob.hot b')].map(e => { const r = e.getBoundingClientRect(), t = e.parentNode.getBoundingClientRect(); return { in: r.right <= o.right + 1, first: r.left - t.left < 20 }; }); });
    const c1 = await chip(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/fofind-ph.png' });
    await page.evaluate(() => { const o = document.querySelector('.openbar'), x = o.querySelector('.ob.hot'); o.classList.add('obmany'); const y = x.cloneNode(true); x.after(y); }); const c2 = await chip();
    rec('② 휴대폰 위 띠: 칩 하나면 수까지 다 보임 · 둘 이상이면 수가 맨 앞', c1.length === 1 && c1[0].in && c2.length === 2 && c2.every(x => x.first), JSON.stringify({ c1, c2 }));
    const fab = () => page.evaluate(() => { const f = document.getElementById('homeFab'), r = f.getBoundingClientRect(), h = document.querySelector('#view .ccback .home'), q = h && h.getBoundingClientRect(); return { on: r.width > 0 && !f.classList.contains('away'), top: !!q && q.bottom > 0 && q.top < innerHeight, y: Math.round(scrollY), q: q && Math.round(q.top), c: f.className, dh: document.documentElement.scrollHeight }; });
    const R1 = {}; for (const t of ['work', 'board']) { await go(page, t); await page.waitForTimeout(500); await shut(page); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); R1[t] = await fab(); }
    await page.evaluate(() => { const p = document.createElement('div'); p.style.height = '3000px'; document.getElementById('view').appendChild(p); window.scrollTo(0, 900); }); await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(500); const up = await fab();
    if (up.on) await page.click('#homeFab'); await page.waitForTimeout(500); const cc = await page.evaluate(() => document.body.classList.contains('cc-on'));
    rec('③ 떠 있는 [홈]: 위 [커맨드 센터]가 보이면 숨음(처리 대기 · 운영판) · 내렸다 올리면 나오고 누르면 커맨드 센터', Object.values(R1).every(x => x.top && !x.on) && up.on && cc && !PE(log), JSON.stringify({ R1, up, cc }) + PE(log));
    await ctx.close();
  };
  try { await Promise.all([pc(1440, 900), pc(1280, 800), phone()]); } finally { await b.close(); }
  const ok = R.length === 7 && R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
