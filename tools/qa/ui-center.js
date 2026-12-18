// 커맨드 센터(2026-12-18 · 결정 295 · 306 · 323 · 324): 채팅 서버(0074)가 있으면 메뉴 맨 위 「커맨드 센터」 · 프론트 첫 화면 · 기록 흐름(로그형 꼬리표) + 배치도
//   ① 0074 전: 메뉴에 커맨드 센터 없음 · 첫 화면 그대로
//   ② 0074 있으면: 메뉴 맨 위 커맨드 센터 · 프론트 첫 화면 = 커맨드 센터 · 「같이」 = 기록 왼쪽 · 배치도 오른쪽(306)
//   ③ 기록 흐름: 해석된 글 꼬리표(DLV) · 자동 글 AUTO · 쓰던 글이 화면을 다시 그려도 그대로
//   ④ 배치도: 열린 업무가 있는 방만 살아 있음(테두리 + 숫자) · 나머지 흐림 · 누르면 객실 창 · [현황판 크게] = 모든 층, 할 일 있는 층이 맨 위(324)
//   ⑤ 다른 메뉴로 가면 채팅 칸이 빠지고(오른쪽 창으로 뜨지 않음) 돌아오면 그대로 · 머리줄 [업무 대화] = 커맨드 센터로
//   ⑥ 휴대폰: [채팅 | 현황판] · 넘침 0
//   ⑩ 「중요」 고정(0081, 결정 298): 부서장 고정 → 메인 알림 띠 맨 앞 → 누르면 그 글 · 내리면 · 연결 업무가 끝나면 빠짐 · 일반 직원 · 0081 전엔 단추 없음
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
        if (fn === 'chat_pin') { window.__pins = window.__pins || []; const p = window.__pins.find(x => x.msg_id === args.p_id);
          if (args.p_on) { if (p) p.off_at = null; else window.__pins.push({ msg_id: args.p_id, by_name: OPS.Auth.name, at: new Date().toISOString(), off_at: null }); } else if (p) p.off_at = new Date().toISOString();
          return { data: { id: args.p_id, on: !!args.p_on }, error: null }; }
        if (fn === 'chat_parse_edit') { const r = window.__rows.find(x => x.id === args.p_id); r.parse = args.p_parse; return { data: { id: r.id }, error: null }; }
        if (fn === 'chat_need') return { data: window.__need || [], error: null };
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
      // ⑦ 해석 → 기록(2차-나): 미리보기 → 보내기 → 불출 기록 + 연결 → 결과 줄 접수 → 다른 곳에서 끝내면 ✓ 완료
      { const rid = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.find(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1])); });   // 본관에만 있는 호수(두 동에 같은 호수면 해석이 동을 묻는다 — 아래 따로)
        const no = rid.split('-')[1];
        await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 생수 3병 부탁해요'); await page.waitForTimeout(200);
        const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
        rec('⑦ 보내기 전 미리보기 = 「→ 불출 · 본관 호수 · 생수 3」', new RegExp('→ 불출 · 본관 ' + no + ' · 생수 3').test(pv), pv);
        await page.click('#chatSend'); await page.waitForTimeout(900);
        const sent = await page.evaluate(() => window.__calls.filter(c => c[0] === 'chat_send').slice(-1)[0][1]);
        const link = await page.evaluate(() => window.__calls.filter(c => c[0] === 'chat_link').slice(-1)[0]);
        const deliv = await page.evaluate(rid => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => d.roomId === rid).length, rid);
        rec('⑦ 보내면 해석이 실리고(kind deliv) · 불출 기록 1건 · 글에 연결(chat_link)', sent.p_parse && sent.p_parse.kind === 'deliv' && deliv >= 1 && link && link[1].p_col === 'deliveries', JSON.stringify({ p: sent.p_parse && sent.p_parse.kind, deliv, link: link && link[1].p_col }));
        const r1 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; return L.length ? L[L.length - 1].textContent : ''; });
        await page.evaluate(() => { const r = window.__rows[window.__rows.length - 1]; window.__state = { [r.ref_id]: 'done' }; return OPS.Chat.refresh(); }); await page.waitForTimeout(300);
        const r2 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; return L.length ? L[L.length - 1].textContent : ''; });
        rec('⑦ 결과 줄: 접수 → 다른 곳에서 끝내면 ✓ 완료(양방향 ✓ 화면 쪽)', /접수/.test(r1) && /✓ 완료/.test(r2), r1 + ' → ' + r2); }
      // ⑦-2 두 동에 같은 호수: 미리보기 "본관 · 신관" → 보낸 뒤 결과 줄 [본관 n | 신관 n] 1번 → 그 동 불출 · 연결
      { const no = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); const k = K.find(k => /^main-/.test(k) && K.includes('annex-' + k.split('-')[1])); return k && k.split('-')[1]; });
        if (no) { await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 생수 2병'); await page.waitForTimeout(150); await page.click('#chatSend'); await page.waitForTimeout(800);
          const btn = page.locator(`#chatPane [data-chbld$="|annex"]`).last(); const has = await btn.count(); if (has) { await btn.click(); await page.waitForTimeout(900); }
          const L = await page.evaluate(no => ({ link: window.__calls.filter(c => c[0] === 'chat_link').slice(-1)[0][1], edit: window.__calls.filter(c => c[0] === 'chat_parse_edit').length, d: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => d.roomId === 'annex-' + no).length }), no);
          rec('⑦-2 두 동 같은 호수 → [신관 n] 1번 → 신관 불출 · 연결', has === 1 && L.edit >= 1 && L.d >= 1 && L.link.p_col === 'deliveries', JSON.stringify(L)); } }
      // ⑧ 채팅 쪽에서 끝내기(296): 분실물 결과 줄 [받았음](프론트) · "호수 완료"(그 방 열린 일이 하나일 때) → 같은 기록에 받음 · 결과 줄 ✓
      { const R2 = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1])).slice(1, 3).map(k => k.split('-')[1]); });
        const seen = no => page.evaluate(no => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).filter(d => d.roomId === 'main-' + no && d.seen).length, no);
        const say = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(900); };
        await say(R2[0] + ' 지갑 두고 갔어요');
        const b1 = page.locator('#chatPane [data-chdone]').last(); const has = await b1.count(); const lab = has ? await b1.textContent() : '';
        if (has) { await b1.click(); await page.waitForTimeout(700); }
        const s1 = await seen(R2[0]), line1 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; return L.length ? L[L.length - 1].textContent : ''; });
        rec('⑧ 분실물 결과 줄 [받았음] 1번 → 분실물 받음 기록 · 결과 줄 ✓ 완료', has === 1 && /받았음/.test(lab) && s1 === 1 && /✓ 완료/.test(line1), JSON.stringify({ lab, s1, line1 }));
        await say(R2[1] + ' 지갑 두고 갔어요'); await say(R2[1] + ' 완료');
        const s2 = await seen(R2[1]), msg = await page.evaluate(() => document.getElementById('chatMsg').textContent);
        rec('⑧ "호수 완료" = 그 방 열린 일 하나 → 끝냄 · 안내 한 줄', s2 === 1 && new RegExp(R2[1] + ' 완료').test(msg), JSON.stringify({ s2, msg })); }
      // ⑨ 「확인 필요」: 못 알아본 글 → 칩 「확인 필요 1」 → 누르면 그 글만 → [시설로] 1번 → 시설 업무 · 연결 · 목록에서 빠짐
      { const rid = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1]))[3]; });
        await page.evaluate(rid => { const id = Math.max(...window.__rows.map(r => r.id)) + 1; const x = { id, at: new Date().toISOString(), uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: rid.split('-')[1] + ' 손님이 뭔가 이상하대요', rooms: [rid], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: { kind: 'none' }, photos: [], deleted_at: null, ref_col: null, ref_id: null };
          window.__rows.push(x); window.__ch.h.INSERT({ new: x }); window.__need = [{ id, why: 'unknown', rooms: [rid] }]; return OPS.Chat.refresh(); }, rid);
        await page.waitForTimeout(300);
        const chip = page.locator('#chatChips [data-chneed]'); const c1 = await chip.count(); const ct = c1 ? await chip.textContent() : '';
        if (c1) { await chip.click(); await page.waitForTimeout(200); }
        const only = await page.evaluate(() => document.querySelectorAll('#chatFeed .chmsg').length);
        await page.evaluate(() => { window.__need = []; });
        const b = page.locator('#chatFeed [data-chfix$="|defect"]'); const hb = await b.count(); if (hb) { await b.click(); await page.waitForTimeout(900); }
        const r = await page.evaluate(rid => ({ edit: (window.__calls.filter(c => c[0] === 'chat_parse_edit').slice(-1)[0] || [])[1], link: (window.__calls.filter(c => c[0] === 'chat_link').slice(-1)[0] || [])[1], task: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => t.roomId === rid && t.toDept === 'FM').length, chip: !!document.querySelector('#chatChips [data-chneed]') }), rid);
        rec('⑨ 확인 필요: 칩 1 → 그 글만 → [시설로] → 시설 업무 · 연결 · 칩 사라짐', c1 === 1 && /확인 필요 1/.test(ct) && only === 1 && hb === 1 && r.edit && r.edit.p_parse.kind === 'defect' && r.task >= 1 && r.link && r.link.p_col === 'tasks' && !r.chip, JSON.stringify({ ct, only, hb, ...r, edit: r.edit && r.edit.p_parse })); }
      rec('오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    // ⑩ 「중요」 고정(0081, 결정 298): 부서장만 [「중요」로 고정] → 메인 알림 띠 맨 앞 「중요 · …」 → 누르면 그 글 → [고정 내리기] → 띠에서 빠짐
    { const { ctx, page, log } = await boot(b, { dept: 'FO', head: true, name: '시험프론트장' });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      await page.click('#chatFeed [data-chsel="12"]'); await page.waitForTimeout(200);
      const pb = page.locator('#chatFeed [data-chpin="12|1"]'); const h1 = await pb.count(); if (h1) { await pb.click(); await page.waitForTimeout(700); }
      const band = await page.evaluate(() => { const b = document.querySelector('#openbar [data-pinopen]'); return { call: (window.__calls.filter(c => c[0] === 'chat_pin').slice(-1)[0] || [])[1], band: b ? b.textContent : '', first: b ? b === document.querySelector('#openbar .obr .ob') : false, tag: !!document.querySelector('#chatFeed [data-cid="12"] .chpin'), list: OPS.ChatPins.list().length }; });
      rec('⑩ 부서장 [「중요」로 고정] → chat_pin · 띠 맨 앞 「중요 · …」 · 글에 「중요」 꼬리표', h1 === 1 && band.call && band.call.p_id === 12 && band.call.p_on === true && /^중요 · /.test(band.band) && band.first && band.tag && band.list === 1, JSON.stringify(band));
      await shut(page); await go(page, 'board'); await page.waitForTimeout(400);
      await page.click('#openbar [data-pinopen]'); await page.waitForTimeout(600);
      const op = await page.evaluate(() => ({ on: document.body.classList.contains('cc-on'), hit: !!document.querySelector('#chatFeed [data-cid="12"].hit') }));
      rec('⑩ 띠 「중요」를 누르면 커맨드 센터의 그 글', op.on && op.hit, JSON.stringify(op));
      await page.click('#chatFeed [data-chsel="12"]'); await page.waitForTimeout(200);
      const ub = page.locator('#chatFeed [data-chpin="12|0"]'); const h2 = await ub.count(); if (h2) { await ub.click(); await page.waitForTimeout(700); }
      const off = await page.evaluate(() => ({ band: !!document.querySelector('#openbar [data-pinopen]'), list: OPS.ChatPins.list().length, tag: !!document.querySelector('#chatFeed [data-cid="12"] .chpin') }));
      rec('⑩ [고정 내리기] → 띠 · 꼬리표에서 빠짐', h2 === 1 && !off.band && off.list === 0 && !off.tag, JSON.stringify(off));
      // 연결 기록이 끝난 고정 글은 띠에서 저절로 빠짐(서버 줄은 그대로)
      await page.evaluate(() => { const r = window.__rows.find(x => x.id === 14); r.ref_col = 'tasks'; r.ref_id = 'T-pin'; r.parse = { kind: 'defect', rid: 'annex-1405', room: '1405', items: [] }; window.__pins.push({ msg_id: 14, by_name: '시험프론트장', at: new Date().toISOString(), off_at: null }); window.__state = { 'T-pin': 'open' }; window.__ch.h.UPDATE({ new: Object.assign({}, r) }); return OPS.ChatPins.reload(); }); await page.waitForTimeout(400);
      const a1 = await page.evaluate(() => OPS.ChatPins.list().length);
      await page.evaluate(() => { window.__state = { 'T-pin': 'done' }; return OPS.Chat.refresh(); }); await page.waitForTimeout(400);
      const a2 = await page.evaluate(() => ({ n: OPS.ChatPins.list().length, band: !!document.querySelector('#openbar [data-pinopen]') }));
      rec('⑩ 연결 업무가 끝나면 띠에서 저절로 빠짐', a1 === 1 && a2.n === 0 && !a2.band, JSON.stringify({ a1, a2 }));
      rec('오류 없음(고정)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO' });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      await page.click('#chatFeed [data-chsel="12"]'); await page.waitForTimeout(200);
      const n = await page.evaluate(() => document.querySelectorAll('#chatFeed [data-chpin]').length);
      rec('⑩ 일반 직원에게는 고정 단추 없음', n === 0, String(n)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO', head: true }, { noPins: true });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      await page.click('#chatFeed [data-chsel="12"]'); await page.waitForTimeout(200);
      const n = await page.evaluate(() => ({ btn: document.querySelectorAll('#chatFeed [data-chpin]').length, list: OPS.ChatPins.list().length }));
      rec('⑩ 0081 전(고정 표 없음): 단추 숨김 · 띠 그대로', n.btn === 0 && n.list === 0, JSON.stringify(n)); await ctx.close(); }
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
