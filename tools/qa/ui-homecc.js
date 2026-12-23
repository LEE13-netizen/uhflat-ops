// 홈 = 커맨드 센터(2026-12-19 대표 지시 "메인 화면을 커맨드센터로 두고 홈으로 돌아가기를 모든 화면에 반영해서 돌아갈수있께 … 아이콘도 좀 넣어줘 커맨드센터용으로")
//   ① 첫 화면 = 커맨드 센터(295) · 제목 · 메뉴에 같은 아이콘
//   ② 모든 화면(메뉴에 보이는 것 전부 + 운영판 보기 3개) 위에 [커맨드 센터] 1번 → 커맨드 센터 · 빠진 화면 0
//   ③ 머리줄 UHC 로고 = 홈 · 휴대폰 왼쪽 아래 둥근 단추(커맨드 센터에서는 숨김, 44px 이상, 넘침 0) · 띄운 창 × 옆 홈 → 창 닫고 커맨드 센터
//   ④ 0074 전: 돌아가기 줄은 지금처럼 「운영판」 · 단순 화면(룸메이드): 둥근 홈 단추를 두지 않음 — [전체 방 보기]의 [← 뒤로] 1번이 첫 목록(같은 뜻 단추 하나, 원칙 6)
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
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; }, is(c, v) { st.f.push(r => (r[c] == null ? null : r[c]) === v); return api; }, in(c, v) { st.f.push(r => v.includes(r[c])); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (opt.missing && tbl === 'chat_msgs') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_msgs'" } };
        if (tbl === 'ops_docs') return { data: [{ data: JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {} }], error: null };   // 해석 재료(객실 목록)
        if (tbl === 'chat_dict') return { data: [], error: null };
        if (tbl === 'chat_pins') { if (opt.noPins) return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_pins'" } }; return { data: (window.__pins || []).filter(r => st.f.every(f => f(r))), error: null }; }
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
          window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'common', mention_uids: args.p_mentions || [], mention_depts: [], client_id: args.p_client_id, lang: null, tr: null, parse: args.p_parse || null, photos: [], deleted_at: null, ref_col: null, ref_id: null });
          return { data: { id, dup: false }, error: null };
        }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        if (fn === 'audit_mine') { const L = window.__aud || []; const r = L.filter(x => (!args.p.doc_id || x.doc_id === args.p.doc_id)).slice(-1); return { data: { rows: r }, error: null }; }
        if (fn === 'audit_undo') { const x = (window.__aud || []).find(y => y.id === args.p_id); if (!x) return { data: null, error: { code: 'x', message: '없음' } };
          if (!args.p_confirm) return { data: { method: 'restore', note: '시험' }, error: null };
          const [dt, rid] = x.doc_id.split('__'), cur = await OPS.Store.get('roomSvc', x.doc_id); await OPS.Svc.clearReply(dt, rid, cur, { name: 'qa', uid: 'u-me', role: 'FO' }); x.undone = true; /* 서버가 되돌린 것처럼(시험: 넣기 전 값이 없음) */ x.can = false; return { data: { ok: true }, error: null }; }
        if (fn === 'chat_pin') { window.__pins = window.__pins || []; const p = window.__pins.find(x => x.msg_id === args.p_id);
          if (args.p_on) { if (p) p.off_at = null; else window.__pins.push({ msg_id: args.p_id, by_name: OPS.Auth.name, at: new Date().toISOString(), off_at: null }); } else if (p) p.off_at = new Date().toISOString();
          return { data: { id: args.p_id, on: !!args.p_on }, error: null }; }
        if (fn === 'chat_parse_edit') { const r = window.__rows.find(x => x.id === args.p_id); r.parse = args.p_parse; return { data: { id: r.id }, error: null }; }
        if (fn === 'chat_need') return { data: (window.__need || []).filter(n => { const r = window.__rows.find(x => x.id === n.id); return r && !r.ref_id; }), error: null };   // 서버 0076처럼 기록에 연결된 글은 빠짐
        if (fn === 'chat_link') { const r = window.__rows.find(x => x.id === args.p_id); r.ref_col = args.p_col; r.ref_id = args.p_ref; return { data: { id: r.id }, error: null }; }
        if (fn === 'chat_ref_status') return { data: window.__rows.filter(r => args.p_ids.includes(r.id) && r.ref_id).map(r => ({ id: r.id, col: r.ref_col, ref: r.ref_id, state: (window.__state || {})[r.ref_id] || (() => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:' + r.ref_col) || '{}')[r.ref_id] || {}; return r.ref_col === 'lostFound' ? (d.seen ? 'done' : 'open') : r.ref_col === 'deliveries' ? (d.done ? 'done' : d.go ? 'doing' : 'open') : /완료/.test(d.status || '') ? 'done' : 'open'; })(), gone: false })), error: null };   // 기록 상태 = 이 기기 저장소(서버 0076과 같은 판정)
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
  const SH = process.env.HOME_SHOT || '';
  const onC = page => page.evaluate(() => document.body.classList.contains('cc-on'));
  try {
    { const { ctx, page } = await boot(b, { dept: 'FO' });
      await shut(page);
      const a = await page.evaluate(() => ({ on: document.body.classList.contains('cc-on'), t: !!document.querySelector('.cct .ccico'), m: !!document.querySelector('#tabs [data-tab="center"] .ccico'), fab: document.getElementById('homeFab').hidden }));
      rec('① 첫 화면 = 커맨드 센터 · 제목 · 메뉴에 아이콘 · 홈 단추 숨김', a.on && a.t && a.m && a.fab, JSON.stringify(a));
      if (SH) await page.screenshot({ path: SH + '/pc-center.png' });
      await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '근무 시작' && b.offsetParent); x && x.click(); }); await page.waitForTimeout(500); await shut(page);
      rec('① 근무 시작 뒤에도 커맨드 센터 그대로', await onC(page), '');
      // ② 메뉴에 보이는 모든 화면 + 운영판 보기
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab).filter(t => t !== 'center').concat(['ctl']));
      const miss = [];
      for (const t of tabs) {
        await page.evaluate(t => { const x = document.querySelector(`#tabs [data-tab="${t}"]`) || document.querySelector(`#view [data-tab="${t}"]`); if (x) x.click(); else { OPS.homeGo(); document.querySelector('#view [data-tab="board"], #tabs [data-tab="board"]').click(); document.querySelector(`#view [data-tab="${t}"]`).click(); } }, t); await page.waitForTimeout(250); await shut(page);
        const h = await page.evaluate(() => { const x = document.querySelector('#view .backbar.ccback .home[data-home]'); return x ? Math.round(x.getBoundingClientRect().height) : 0; });
        if (h < 44) { miss.push(t + ':' + h); continue; }
        if (SH && t === 'rooms') await page.screenshot({ path: SH + '/pc-rooms.png' });
        await page.click('#view .backbar.ccback .home[data-home]'); await page.waitForTimeout(250);
        if (!(await onC(page))) miss.push(t + ':notcenter');
      }
      rec('② 모든 화면 위 [커맨드 센터](44px 이상) 1번 → 커맨드 센터 · 빠진 화면 0', miss.length === 0 && tabs.length >= 8, JSON.stringify({ tabs, miss }));
      await page.evaluate(() => document.querySelector('#tabs [data-tab="rooms"]').click()); await page.waitForTimeout(250); await page.click('header .mark[data-home]:visible, #rail .rlg:visible');   /* 2026-12-19 결정 367: PC는 왼쪽 메뉴 줄 맨 위 UHC */ await page.waitForTimeout(250);
      rec('③ 머리줄 UHC 로고 = 커맨드 센터', await onC(page), '');
      // 띄운 창: 배치도에서 객실을 눌러 창 → × 옆 홈 → 창 닫고 커맨드 센터
      await page.evaluate(() => document.querySelector('#tabs [data-tab="board"]').click()); await page.waitForTimeout(400); await shut(page);
      await page.evaluate(() => { const x = document.querySelector('#view [data-room]'); x && x.click(); }); await page.waitForTimeout(400);
      const d = await page.evaluate(() => { const g = document.getElementById('dlg'), h = g.querySelector('.dlg > .dlghome'), x = g.querySelector('.dlg > .x'); if (!h || !x) return { open: g.open, h: !!h };
        const a = h.getBoundingClientRect(), c = x.getBoundingClientRect(); return { open: g.open, h: true, sz: Math.round(a.height), overlap: !(a.right <= c.left || c.right <= a.left || a.bottom <= c.top || c.bottom <= a.top) }; });
      if (SH) await page.screenshot({ path: SH + '/pc-dlg.png' });
      await page.click('#dlg .dlghome'); await page.waitForTimeout(300);
      const d2 = await page.evaluate(() => ({ open: document.getElementById('dlg').open, on: document.body.classList.contains('cc-on') }));
      rec('③ 객실 창 × 옆 홈(44px · 겹침 없음) → 창 닫고 커맨드 센터', d.open && d.h && d.sz >= 44 && !d.overlap && !d2.open && d2.on, JSON.stringify({ d, d2 }));
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO' }, { mobile: true });
      await shut(page);
      const f0 = await page.evaluate(() => document.getElementById('homeFab').hidden);
      await page.evaluate(() => { document.querySelector('#tabs [data-tab="rooms"]').click(); }); await page.waitForTimeout(300); await shut(page);
      const f00 = await page.evaluate(() => document.getElementById('homeFab').getBoundingClientRect().width === 0);   // 2026-12-23 재검수 A17: 위 [커맨드 센터]가 보이는 동안은 숨음
      await page.evaluate(() => { const p = document.createElement('div'); p.id = 'qaPad0'; p.style.height = '3000px'; document.getElementById('view').appendChild(p); window.scrollTo(0, 900); }); await page.waitForTimeout(300); await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(500);
      const f = await page.evaluate(() => { const x = document.getElementById('homeFab'), r = x.getBoundingClientRect(); return { hid: x.hidden, w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), bot: Math.round(innerHeight - r.bottom), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
      if (SH) await page.screenshot({ path: SH + '/m-rooms.png' });
      { // #649 C6: 내리는 동안 비켜 있고(글 가림 없음) · 위로 올리면 다시
        await page.evaluate(() => { const p = document.createElement('div'); p.id = 'qaPad'; p.style.height = '3000px'; document.getElementById('view').appendChild(p); });
        await page.evaluate(() => window.scrollTo(0, 120)); await page.waitForTimeout(150); await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(400);
        const dn = await page.evaluate(() => { const x = document.getElementById('homeFab'); return { away: x.classList.contains('away'), pe: getComputedStyle(x).pointerEvents }; });
        await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(400);
        const up = await page.evaluate(() => document.getElementById('homeFab').classList.contains('away'));
        await page.evaluate(() => { document.getElementById('qaPad').remove(); window.scrollTo(0, 0); }); await page.waitForTimeout(300);
        rec('③ 휴대폰 홈 단추: 아래로 내리는 동안 비켜 있음(누르기 막힘) · 위로 올리면 다시(C6)', dn.away && dn.pe === 'none' && !up, JSON.stringify({ dn, up })); }
      await page.evaluate(() => { const p = document.getElementById('qaPad0'); if (!p) { const q = document.createElement('div'); q.id = 'qaPad0'; q.style.height = '3000px'; document.getElementById('view').appendChild(q); } window.scrollTo(0, 900); }); await page.waitForTimeout(300); await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(500);
      await page.click('#homeFab'); await page.waitForTimeout(300);
      const on = await onC(page), f1 = await page.evaluate(() => document.getElementById('homeFab').hidden);
      rec('③ 휴대폰: 커맨드 센터에선 숨김 · 다른 화면에선 왼쪽 아래 둥근 단추(44px 이상 · 넘침 0) → 커맨드 센터', f0 && f00 && !f.hid && f.w >= 44 && f.h >= 44 && f.l < 40 && f.bot < 60 && f.sw <= f.cw && on && f1, JSON.stringify({ f0, f00, f, on, f1 }));
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO' }, { missing: true });
      await shut(page); await page.evaluate(() => document.querySelector('#tabs [data-tab="rooms"]').click()); await page.waitForTimeout(300);
      const x = await page.evaluate(() => ({ old: !!document.querySelector('#view .backbar .home[data-tab="board"]'), cc: !!document.querySelector('#view .ccback'), fab: document.getElementById('homeFab').hidden }));
      await page.evaluate(() => document.querySelector('#tabs [data-tab="board"]').click()); await page.waitForTimeout(300); await page.evaluate(() => { const r = document.querySelector('#view [data-room]'); r && r.click(); }); await page.waitForTimeout(300);
      x.dlgHome = await page.evaluate(() => !!document.querySelector('#dlg .dlghome'));
      rec('④ 0074 전: 지금 그대로(돌아가기 줄 「운영판」 · 둥근 단추 · 창 홈 없음)', x.old && !x.cc && x.fab && !x.dlgHome, JSON.stringify(x)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'HK', role: 'staff' }, { mobile: true });
      await shut(page);
      const s0 = await page.evaluate(() => ({ fs: document.body.classList.contains('fsimple'), hid: document.getElementById('homeFab').hidden, all: !!document.querySelector('[data-fsall="1"],[data-fsall="2"]') }));
      await page.evaluate(() => { const x = [...document.querySelectorAll('#view button')].find(b => /본관 근무 시작/.test(b.textContent)); x && x.click(); }); await page.waitForTimeout(500); await shut(page);
      const s0b = await page.evaluate(() => ({ hid: document.getElementById('homeFab').hidden, all: !!document.querySelector('[data-fsall="1"],[data-fsall="2"]') }));
      if (SH) await page.screenshot({ path: SH + '/m-fs.png' });
      // 2026-12-21 대표 지시: 개인 계정 룸메이드는 [전체 방 보기]가 없다 → 첫 목록 하나뿐(뒤로 갈 곳 없음)
      rec('④ 룸메이드 단순 화면: 둥근 홈 단추 없음 · [전체 방 보기] 없음(첫 목록 하나)', s0.fs && s0.hid && s0b.hid && !s0.all && !s0b.all, JSON.stringify({ s0, s0b }));
      await ctx.close(); }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
