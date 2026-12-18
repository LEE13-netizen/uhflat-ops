// 커맨드 센터(2026-12-18 · 결정 295 · 306 · 323 · 324): 채팅 서버(0074)가 있으면 메뉴 맨 위 「커맨드 센터」 · 프론트 첫 화면 · 기록 흐름(로그형 꼬리표) + 배치도
//   ① 0074 전: 메뉴에 커맨드 센터 없음 · 첫 화면 그대로
//   ② 0074 있으면: 메뉴 맨 위 커맨드 센터 · 프론트 첫 화면 = 커맨드 센터 · 「같이」 = 기록 왼쪽 · 배치도 오른쪽(306)
//   ③ 기록 흐름: 해석된 글 꼬리표(DLV) · 자동 글 AUTO · 쓰던 글이 화면을 다시 그려도 그대로
//   ④ 배치도: 열린 업무가 있는 방만 살아 있음(테두리 + 숫자) · 나머지 흐림 · 누르면 객실 창 · [현황판 크게] = 모든 층, 할 일 있는 층이 맨 위(324)
//   ⑤ 다른 메뉴로 가면 채팅 칸이 빠지고(오른쪽 창으로 뜨지 않음) 돌아오면 그대로 · 머리줄 [업무 대화] = 커맨드 센터로
//   ⑥ 휴대폰: [채팅 | 현황판] · 넘침 0
const { open, chromium, go } = require('./ui-common.js');
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });   // 근무 시작 자동 창 등
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [
  { id: 11, at: '2026-12-01T23:50:00Z', uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '어제 글', rooms: [], bld: 'annex', mention_uids: [], mention_depts: [] },
  { id: 12, at: '2026-12-02T00:10:00Z', uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: '1713 생수 3병 부탁해요 키핑', rooms: ['main-1713'], bld: 'main', mention_uids: [], mention_depts: ['HK'] },
  { id: 13, at: '2026-12-02T00:12:00Z', uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1203 청소 시작 · 김메이드', rooms: ['main-1203'], bld: 'main', mention_uids: [], mention_depts: [] },
  { id: 14, at: '2026-12-02T00:20:00Z', uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '1405 수건 확인했어요', rooms: ['annex-1405'], bld: 'annex', mention_uids: [], mention_depts: [] }
];
async function boot(b, auth, opt) {
  opt = opt || {};
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo', mobile: !!opt.mobile });
  await page.evaluate(([auth, rows, opt]) => {
    window.__calls = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null }, r)); window.__ch = null; window.__fail = 0;
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: [auth.dept || 'FO'] }, auth);   // allowed = 실제 로그인과 같게(메뉴 그리기에 필요)
    const q = tbl => { const st = { tbl, f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (opt.missing && tbl === 'chat_msgs') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_msgs'" } };
        if (tbl === 'chat_reads') return { data: [{ last_id: opt.read || 0 }].filter(() => st.f.length), error: null };
        if (tbl === 'profiles') return { data: [{ user_id: 'u-me', name: '시험' }, { user_id: 'u-hkh', name: '시험키핑장', title: '부서장' }, { user_id: 'u-fo1', name: '시험프론트' }], error: null };
        let L = window.__rows.filter(r => st.f.every(f => f(r))).sort((a, b) => st.ord ? a.id - b.id : b.id - a.id);
        if (st.lim) L = L.slice(0, st.lim);
        return { data: L.map(r => Object.assign({}, r)), error: null };
      };
      return api; };
    OPS.SB = {
      from: q,
      rpc: async (fn, args) => {
        window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
        if (fn === 'chat_send') {
          if (window.__fail > 0) { window.__fail--; return { data: null, error: { code: '08006', message: 'Failed to fetch' } }; }
          const dup = window.__rows.find(r => r.client_id === args.p_client_id);
          if (dup) return { data: { id: dup.id, dup: true }, error: null };
          const id = Math.max(...window.__rows.map(r => r.id)) + 1;
          window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'common', mention_uids: args.p_mentions || [], mention_depts: [], client_id: args.p_client_id, lang: null, tr: null, parse: null, photos: [], deleted_at: null });
          return { data: { id, dup: false }, error: null };
        }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        if (fn === 'chat_delete') { const r = window.__rows.find(x => x.id === args.p_id); r.body = ''; r.deleted_at = new Date().toISOString(); return { data: { id: r.id }, error: null }; }
        return { data: null, error: { code: 'x', message: 'no' } };
      },
      channel() { const c = { h: {}, on(ev, f, cb) { c.h[f.event] = cb; return c; }, subscribe(cb) { window.__ch = c; setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, ROWS, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/ops-board.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  }
  await page.evaluate(() => window.OPS_CHAT.mount());
  await page.waitForTimeout(500);
  return { ctx, page, log };
}

(async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page } = await boot(b, { dept: 'FO' }, { missing: true });
      const m = await page.evaluate(() => ({ cc: !!document.querySelector('#tabs [data-tab="center"]'), on: document.body.classList.contains('cc-on') }));
      rec('① 0074 전: 메뉴에 커맨드 센터 없음 · 센터 화면 아님', !m.cc && !m.on, JSON.stringify(m)); await ctx.close(); }
    { const { ctx, page, log } = await boot(b, { dept: 'FO' });
      // 열린 업무 2건(같은 방 · 다른 층) — 배치도 「살아 있는 방」
      await page.evaluate(async () => { const a = { name: 'qa', uid: '', role: 'FO' }; const M = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), R = Object.values((M.main || {}).rooms || {}); window.__jobRooms = [R[0], R[R.length - 1]].filter(Boolean).map(r => r.no);
        for (const no of window.__jobRooms) await OPS.Core.createTask({ kind: 'issue', title: '센터 시험 ' + no, room: no, toDept: 'FM', priority: '일반' }, a); });
      await page.waitForTimeout(400);
      // 다른 화면에 있다가 채팅이 붙으면(첫 화면이 아직 그대로면) 커맨드 센터로 — 시험은 메뉴에서 연다
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const s = await page.evaluate(() => { const t = [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab), cc = document.getElementById('ccChat'), v = document.getElementById('view'), p = document.getElementById('chatPane');
        const cr = cc.getBoundingClientRect(), vr = v.getBoundingClientRect();
        return { first: t[0], on: document.body.classList.contains('cc-on'), both: document.body.classList.contains('cc-both'), embed: !!(p && p.classList.contains('embed') && cc.contains(p)), left: cr.right <= vr.left + 1, map: !!v.querySelector('.fpw.cc') }; });
      rec('② 메뉴 맨 위 커맨드 센터 · 「같이」 = 기록 왼쪽 · 배치도 오른쪽(306)', s.first === 'center' && s.on && s.both && s.embed && s.left && s.map, JSON.stringify(s));
      const f = await page.evaluate(() => ({ auto: document.querySelectorAll('#chatPane .chsys .chlab.auto').length, rows: document.querySelectorAll('#chatPane .chmsg').length, bub: getComputedStyle(document.querySelector('#chatPane .chmsg .bub')).borderTopWidth }));
      rec('③ 기록 흐름 = 줄 모양(말풍선 테두리 없음) · 자동 글 AUTO 꼬리표', f.auto >= 1 && f.rows >= 2 && f.bub === '0px', JSON.stringify(f));
      await page.fill('#chatIn', '쓰는 중인 글'); await page.focus('#chatIn');
      await page.evaluate(() => { const b = document.querySelector('[data-ccfloor]'); if (b) b.click(); else window.OPS && document.dispatchEvent(new Event('x')); }); await page.waitForTimeout(400);
      const keep = await page.evaluate(() => ({ v: document.getElementById('chatIn').value, still: document.getElementById('ccChat').contains(document.getElementById('chatPane')) }));
      rec('③ 화면을 다시 그려도 쓰던 글 그대로', keep.v === '쓰는 중인 글' && keep.still, JSON.stringify(keep));
      const a = await page.evaluate(() => { const C = [...document.querySelectorAll('.fpw.cc .fpc[data-room]')]; return { n: C.length, live: C.filter(c => c.classList.contains('live')).length, dim: C.filter(c => c.classList.contains('dim')).length, badge: document.querySelectorAll('.fpw.cc .fpc.live .ccbdg').length }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-both.png' });
      rec('④ 「같이」 배치도: 할 일 있는 방만 살아 있음(테두리 + 숫자) · 나머지 흐림', a.n > 0 && a.live >= 1 && a.badge === a.live && a.dim === a.n - a.live, JSON.stringify(a));
      await page.locator('.fpw.cc .fpc.live').first().click(); await page.waitForTimeout(400);
      rec('④ 살아 있는 방을 누르면 객실 창', await page.evaluate(() => !!document.getElementById('dlg').open)); await page.evaluate(() => document.getElementById('dlg').close());
      await page.click('[data-ccmode="map"]'); await page.waitForTimeout(500);
      const mp = await page.evaluate(() => { const rows = [...document.querySelectorAll('.fpw.cc .opsr')]; const firstQuiet = rows.findIndex(r => r.classList.contains('quiet')); const lastLive = rows.map((r, i) => r.classList.contains('quiet') ? -1 : i).reduce((x, y) => Math.max(x, y), -1);
        return { rows: rows.length, chat: !document.getElementById('ccChat').hidden, order: firstQuiet === -1 || lastLive < firstQuiet, mem: localStorage.getItem('opsFrameUi:ccmode') }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-map.png' });
      rec('④ [현황판 크게] = 모든 층 · 할 일 있는 층이 맨 위(324) · 채팅 칸 숨김 · 고른 보기 기억', mp.rows > 1 && !mp.chat && mp.order && /map/.test(mp.mem || ''), JSON.stringify(mp));
      await page.click('[data-ccmode="both"]'); await page.waitForTimeout(400);
      await shut(page); await go(page, 'board'); await page.waitForTimeout(500);
      const o = await page.evaluate(() => ({ on: document.body.classList.contains('cc-on'), pane: (() => { const p = document.getElementById('chatPane'); return p ? { hidden: p.hidden, inCc: document.getElementById('ccChat').contains(p) } : null; })(), ccHidden: document.getElementById('ccChat').hidden }));
      rec('⑤ 다른 메뉴로 가면 채팅 칸이 빠짐(떠 있는 창 아님)', !o.on && o.ccHidden && o.pane && o.pane.hidden && !o.pane.inCc, JSON.stringify(o));
      await page.evaluate(() => { const b = document.querySelector('[data-chopen]'); if (b) b.click(); }); await page.waitForTimeout(500);
      const back = await page.evaluate(() => ({ on: document.body.classList.contains('cc-on'), v: (document.getElementById('chatIn') || {}).value }));
      rec('⑤ [업무 대화] 단추 = 커맨드 센터로 · 쓰던 글 그대로', back.on && back.v === '쓰는 중인 글', JSON.stringify(back));
      rec('오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { const { ctx, page, log } = await boot(b, { dept: 'FO' }, { mobile: true });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const m = await page.evaluate(() => ({ modes: [...document.querySelectorAll('[data-ccmode]')].map(b => b.textContent).join('|'), ov: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('[data-ccmode], #chatSend')].filter(e => e.getBoundingClientRect().height < 43.5).length }));
      rec('⑥ 휴대폰: [채팅 | 현황판] · 넘침 0 · 단추 44', m.modes === '채팅|현황판' && m.ov <= 0 && m.small === 0, JSON.stringify(m));
      await page.click('[data-ccmode="map"]'); await page.waitForTimeout(400);
      const p = await page.evaluate(() => ({ rows: document.querySelectorAll('.fpw.cc .fph').length, ov: document.documentElement.scrollWidth - innerWidth }));
      rec('⑥ 휴대폰 [현황판]: 층 줄 · 넘침 0', p.rows > 0 && p.ov <= 0, JSON.stringify(p));
      rec('오류 없음(휴대폰)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
  } finally { await b.close(); }
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
