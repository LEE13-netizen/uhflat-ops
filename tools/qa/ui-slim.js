// 첫 화면에 객실이 보이는지 · 겹치던 칸을 뺀 뒤에도 급한 것이 숨지 않는지(2026-12-23 대표 결정 473 = 가 "시험 운영 전에는 빼기만")
//   환경 변수: SLIM_SHOT = 그림을 둘 폴더(없으면 안 찍음)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.SLIM_SHOT || '', D = '2026-12-02';
const FO = { dept: 'FO', role: 'staff', allowed: ['FO'] };
async function boot(b, { role = 'fo', auth = FO, w = 1440, h = 900, busy = true, time = D + 'T10:00:00+09:00' } = {}) {
  const { ctx, page, log } = await open(b, { role, time, bmode: '' });
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(auth => {
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', owner: false, head: false, lead: false }, auth);
    const msg = (id, m, x) => Object.assign({ id, at: '2026-12-02T00:' + m + ':00Z', uid: 'u-1', name: '시험프론트', dept: 'FO', kind: 'user', body: '', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }, x);
    const rows = [msg(12, '10', { body: '1713 생수 3병 부탁해요', rooms: ['main-1713'], ref_col: 'deliveries', ref_id: 'x1' }), msg(13, '12', { uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1203 청소 시작', rooms: ['main-1203'] }), msg(14, '20', { body: '1405 뭔가 이상해요', rooms: ['annex-1405'], bld: 'annex' })];
    window.__notices = [{ id: 1, unread: true, title: '시험 공지 — 로비 공사', scopeName: '전체' }];
    OPS.Notices = Object.assign({}, OPS.Notices, { state: () => ({ on: true }), list: () => window.__notices, btn: () => '<button type="button" class="btn sm ntcbtn" data-ntcopen="1">공지 <em class="ntcn">1</em></button>', band: () => window.__notices.map(n => ({ id: 'n:' + n.id, notice: true, label: n.title, at: 1, title: n.title })) });
    const data = t => t === 'chat_msgs' ? rows.slice().reverse() : t === 'chat_reads' ? [{ last_id: 0 }] : t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    OPS.SB = { from: q, rpc: async (fn, a) => fn === 'chat_read' ? { data: a.p_last, error: null } : fn === 'chat_need' ? { data: [{ id: 14, why: 'unread' }], error: null } : fn === 'chat_ref_status' ? { data: [{ id: 12, col: 'deliveries', ref: 'x1', state: 'open' }], error: null } : { data: null, error: { code: 'x', message: 'no' } },
      channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} };
  }, auth);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/' + f });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  await page.addStyleTag({ content: '#conn{display:none!important}' });
  await page.evaluate(() => { const w = document.createElement('span'); w.id = 'loginWho'; w.hidden = true; document.querySelector('.me').appendChild(w); });
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/header.js' }); await page.evaluate(() => window.OPS_HEADER.mount());
  if (busy) await page.evaluate(async D => {   // 새 분실물 3 · 다른 부서에서 온 업무 1(긴급)
    const hk = { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }; window.__guardRole = 'HK';
    for (let i = 0; i < 3; i++) await OPS.Desk.addLost({ date: D, b: 'main', building: '본관', no: '120' + (i + 1), roomId: 'main-120' + (i + 1), item: '가짜 물건 ' + (i + 1), place: '린넨실' }, hk);
    await OPS.Core.createTask({ kind: 'etc', title: '시험 확인 부탁', room: '1010', building: '본관', toDept: 'FO', priority: '긴급' }, hk); window.__guardRole = '';
  }, D).catch(e => console.log('[NOTE] 자료 만들기: ' + String(e).slice(0, 200)));
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(500);
  return { ctx, page, log };
}
const goTab = async (page, t) => { await page.evaluate(t => { const d = document.getElementById('dlg'); if (d.open) d.close(); const q = t => document.querySelector(`#tabs [data-tab="${t}"]`) || document.querySelector(`#view [data-tab="${t}"]`); let x = q(t); if (!x) { q('board').click(); x = q(t); } x.click(); scrollTo(0, 0); }, t); await page.waitForTimeout(500); };
// 첫 화면(밀지 않고)에 온전히 보이는 객실 칸 · 줄 수와 첫 객실의 자리
const rooms = page => page.evaluate(() => { const c = [...document.querySelectorAll('#view .fpc:not(.other),#view .ctwrap tbody tr[data-ctrow],#view .fpfl>.fph')].filter(e => e.offsetParent); let n = 0, y = 1e9;
  c.forEach(e => { const r = e.getBoundingClientRect(), b = e.closest('.opsscroll,.ctwrap,.fpw,#view').getBoundingClientRect(); if (r.width < 2) return; y = Math.min(y, r.top); if (r.top >= 0 && r.bottom <= innerHeight + .5 && r.left >= b.left - 1 && r.right <= b.right + 1) n++; });
  return { n, y: Math.round(y), over: document.documentElement.scrollWidth - innerWidth }; });
module.exports = { boot, goTab, rooms };
if (require.main !== module) return;
(async () => {
  const b = await chromium.launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 780]]) for (const busy of [true, false]) {
      const { ctx, page, log } = await boot(b, { w, h, busy });
      for (const [t, nm] of [['center', '커맨드 센터'], ['board', '배치도'], ['svc', '청소표']]) {
        await goTab(page, t); const m = await rooms(page);
        rec(`프론트 ${w}×${h} ${nm} · 새 분실물 ${busy ? '3 · 다른 부서 1' : '0'}: 첫 화면에 객실이 보임`, (w < 600 && t === 'center' ? true : m.n > 0) && m.over <= 1, JSON.stringify(m));
        if (SHOT) await page.screenshot({ path: `${SHOT}/${w}-${t}-${busy ? 'busy' : 'calm'}.png` });
      }
      rec(`프론트 ${w} 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '0');
      await ctx.close();
    }
    for (const [w, h] of [[1440, 900], [390, 780]]) {   // 띠 칩에서 뺀 「필요 시간당 · 최근 1시간」 = 칩을 누르면 첫 화면 안에 글자로
      const { ctx, page } = await boot(b, { w, h, time: D + 'T12:30:00+09:00' }); await goTab(page, 'board');
      if (await page.locator('[data-obmore][aria-expanded="false"]').count()) await page.click('[data-obmore]');
      await page.click('#openbar .ob[data-bfset="o-arrnot"]'); await page.waitForTimeout(500);
      const m = await page.evaluate(() => { const e = document.querySelector('.bfline .bfpace'); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, y: Math.round(r.top), in: r.width > 0 && r.top > 0 && r.bottom <= innerHeight && r.right <= innerWidth }; });
      rec(`${w}: 「입실 준비 안 됨」 칩 1번 → 필요 · 실제 속도가 첫 화면에 보임`, !!m && m.in && /필요 시간당 \d+실 · 최근 1시간 \d+실/.test(m.t), JSON.stringify(m));
      if (SHOT) await page.screenshot({ path: `${SHOT}/${w}-pace.png` });
      await ctx.close(); }
    for (const [role, dept, nm] of [['fo', 'FO', '프론트'], ['hk', 'HK', '키핑 부서장'], ['fm', 'FM', '시설 부서장']]) {   // 청소표 화면임을 알리는 글 = 맨 위 눌린 보기(제목 글을 뺀 대신)
      const { ctx, page } = await boot(b, { role, auth: { dept, role: 'staff', head: dept !== 'FO', allowed: [dept], homeB: 'main', hbKnown: true }, w: 390, h: 780, busy: false }); await goTab(page, 'svc');
      const t = await page.evaluate(() => [...document.querySelectorAll('#view .viewsw [aria-pressed="true"],#view h2')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }).map(x => x.textContent.trim()).filter(x => x === '청소표'));
      rec(`${nm} 휴대폰: 지금 화면이 「청소표」임이 첫 화면에 보임`, t.length >= 1, JSON.stringify(t)); await ctx.close(); }
    { // 급한 것이 숨지 않음(12:10 — 퇴실 시간 지남) · 옮긴 칸이 모두 있음
      const { ctx, page } = await boot(b, { time: D + 'T12:10:00+09:00' });
      const look = () => page.evaluate(() => { const v = e => !!e && !!e.offsetParent, T = q => [...document.querySelectorAll(q)].filter(v).map(e => e.textContent.replace(/\s+/g, ' ').trim());
        return { hot: T('#openbar .ob.hot'), fold: T('#openbar .obf'), bars: T('#openbar .obpg').length, kpi: T('.cckpi .kp,.cckpi .chst'), chips: T('#chatChips button'), card: T('#view .inbar,#view .lostbar,.ccbar .lostbar').length, home: T('.backbar .home').length + (document.getElementById('homeFab') && document.getElementById('homeFab').getBoundingClientRect().height > 0 ? 1 : 0) + T('#rail .rm[data-tab="center"]').length }; });
      await goTab(page, 'center'); const c = await look();
      rec('커맨드 센터 숫자 칸 5 · 진행 중 / 확인 필요는 거르기 칩', c.kpi.length === 5 && ['퇴실 처리', '입실 준비', '재실 안내', '20분 넘은 업무', '열린 하자'].every(n => c.kpi.some(k => k.startsWith(n))) && c.chips.includes('진행 중 1') && c.chips.includes('확인 필요 1'), JSON.stringify({ kpi: c.kpi, chips: c.chips }));
      await page.click('#chatChips [data-chneed]'); await page.waitForTimeout(200);
      rec('[확인 필요] 칩 = 그 글만', (await page.locator('#chatFeed .chmsg').count()) === 1, '');
      await page.click('#chatTabs [data-chtab="ntc"]'); await page.waitForTimeout(200);
      rec('공지 탭에서 [공지 쓰기 · 지난 공지]로 공지 창에 감', (await page.locator('#chatTabP .chntcw [data-ntcopen]').count()) === 1 && (await page.locator('#ccBar .ntcbtn').count()) === 0, '');
      await goTab(page, 'board'); const o = await look();
      rec('배치도: 진행 막대 없음 · 기한 지난 것은 빨간 칩(최대 3 + n)', o.bars === 0 && [/^퇴실 시간 지남 \d/, /^재실 안내 안 보냄 \d/, /^입실 준비 안 됨 \d/].some(r => o.hot.some(t => r.test(t))), JSON.stringify(o.hot));
      if (await page.locator('[data-obmore][aria-expanded="false"]').count()) await page.click('[data-obmore]'); const o2 = await look();
      rec('배치도: [+n]까지 펴면 기한 지난 셋이 모두 있음', [/^퇴실 시간 지남 \d/, /^재실 안내 안 보냄 \d/, /^입실 준비 안 됨 \d/].every(r => o2.hot.some(t => r.test(t))), JSON.stringify(o2.hot));
      rec('배치도: 다른 부서 · 새 분실물 = 칩 2개, 카드 0 · 커맨드 센터로 가는 단추 하나(왼쪽 메뉴)', o.fold.length === 2 && /^다른 부서 1/.test(o.fold[0]) && /^새 분실물 3/.test(o.fold[1]) && o.card === 0 && o.home === 1, JSON.stringify({ f: o.fold, home: o.home }));
      await page.click('[data-obfold="lost"]'); await page.waitForTimeout(200); await page.click('#obPanel [data-lostseen]'); await page.waitForTimeout(500);
      rec('[새 분실물] → [받았음] 2번 누름 → 2건 남고 펼친 채', /^새 분실물 2/.test((await look()).fold[1]) && (await page.locator('#obPanel [data-lostseen]').count()) === 2, '');
      await page.click('#catBtn'); await page.waitForTimeout(250); const cats = await page.locator('.cats .cat').filter({ visible: true }).count();
      rec('배치도: [분류로 거르기] = 전과 같은 7칸 · 상태 숫자 6 · 예전 보기 3 · 타입 보기 그대로', cats === 7 && (await page.locator('.fpsum button').count()) === 6 && (await page.locator('.fpold [data-bmode]').filter({ visible: true }).count()) === 3 && (await page.locator('[data-fptype]').count()) === 1, 'cats ' + cats);
      await goTab(page, 'svc'); await page.click('[data-notefold]'); await page.waitForTimeout(250);
      rec('청소표: [수단 ▾] = 재실 안내 상자(수단 5) · [내일 청소표 만들기] · 다른 동 안 보낸 방 그대로', (await page.locator('#sv-note [data-notevia]').count()) === 5 && (await page.locator('.opsline [data-ctm="open"]').filter({ visible: true }).count()) === 1 && (await page.locator('#ctCard [data-svcb]').count()) >= 1, '');
      for (const t of ['tpl', 'desk', 'rooms']) { await goTab(page, t); const x = await look(); if (x.fold.length || x.card) rec(t + ' 화면에는 따라오지 않음', false, JSON.stringify(x)); }
      rec('템플릿 · 재고 · 보관함: 두 칩 · 카드 없음, 긴급 업무 줄은 그대로', /긴급 1건/.test(await page.evaluate(() => document.getElementById('alert').innerText)) && (await look()).fold.length === 0, '');
      const hm = []; for (const w of [390, 800, 1200, 1440, 1920]) { await page.setViewportSize({ width: w, height: 900 }); for (const t of ['board', 'svc', 'rooms']) { await goTab(page, t); const n = (await look()).home; if (n !== 1) hm.push(`${w} ${t}: ${n}`); } }
      rec('커맨드 센터로 가는 단추는 폭 5 × 화면 3에서 늘 하나', hm.length === 0, hm.join(' | ') || '0');
      await ctx.close(); }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
