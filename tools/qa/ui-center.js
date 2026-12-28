// 커맨드 센터(2026-12-18 · 결정 295 · 306 · 323 · 324): 채팅 서버(0074)가 있으면 메뉴 맨 위 「커맨드 센터」 · 프론트 첫 화면 · 기록 흐름(로그형 꼬리표) + 배치도
//   ① 0074 전: 메뉴에 커맨드 센터 없음 · 첫 화면 그대로
//   ② 0074 있으면: 메뉴 맨 위 커맨드 센터 · 프론트 첫 화면 = 커맨드 센터 · 「같이」 = 기록 왼쪽 · 배치도 오른쪽(306)
//   ③ 기록 흐름: 해석된 글 꼬리표(불출) · 사람 글만(자동 글은 「자동 기록」 칸, 결정 363) · 쓰던 글이 화면을 다시 그려도 그대로
//   ④ 배치도(결정 349 = 나): 흐린 칸 없음 · 할 일 있는 방 = 운영판 테두리 규칙(315) + 숫자 · 테두리 뜻 한 줄 · 누르면 객실 창 · [현황판 크게] = 모든 층, 높은 층 → 낮은 층(564) · 할 일은 층 이름 옆 숫자
//   ⑤ 다른 메뉴로 가면 채팅 칸이 빠지고(오른쪽 창으로 뜨지 않음) 돌아오면 그대로 · 머리줄 [업무 대화] = 커맨드 센터로
//   ⑥ 휴대폰: [대화 | 배치도] · 넘침 0
//   ⑮ KPI 한 줄(결정 367 = 가): 진행 · 업무 상태 · 열린 하자, 같은 숫자 한 번
//   ㉔ 「열린 하자 n」을 누르면 정확히 그 n건(2026-12-21 대표 지적) — 프론트 · 관리 · 키핑 부서장 · 휴대폰 · 영어
//   ㉓ [자동 기록 n] · 자동 기록 서랍이 채팅 탭 줄 · 거르기 칩과 겹침 0(2026-12-21 대표 "자동기록 칸이 상단 자리를 침범함") — PC 1280 · 1440 · 1920 · 휴대폰 390, 닫힘 · 열림
//   ⑭ 가독성(결정 366 = 가): PC 위쪽 한 줄(미마감 · 진행 · 근무 시작) · 글 = 카드(본문 16px) · 번역 접기 · 배치도 칸 = 상태 글자 · 타 운영사 빗금 없음
//   ⑪ 채팅 → 청소 요청(결정 326): 미리보기 · 오늘 그 방 재실 요청 · 결과 줄 · [되돌리기] · 수건만 · 오후로 봄 · 키핑은 단추 없음 · 청소표 「채팅」
//   ⑬ 보관함 「업무 대화」: 맨 앞 칸 · 날짜 고르면 그날 전체 · 거르기 · CSV(글 본문 없이, 개인 계정만) · 줄 누르면 커맨드 센터 · [어제 야간 근무 이어 보기] · 인수인계 [이 근무 대화]
//   ㉑ 「금일 입실」 탭(결정 382): 프론트만 · 같은 [입실] → 배치도 입실 완료 · [입실 취소] · 휴대폰 넘침 0 · 44px
//   ㉒ 「금일 입실」 찾기(2026-12-21 대표 지시): 호수 일부 · 성함 일부(대소문자 무시)로 그 자리에서 거름 · 0건 안내 · × 1번 · 서버 다시 안 부름 · 성함 못 보는 계정은 성함으로 안 걸림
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
const OOO = async (page, ph) => {   // ㉕ 재검수 ⑤ B1: 판매 중지 방은 커맨드 센터 배치도에서도 글자 「판매 중지」(공실 · 입실 대기로 보이지 않음)
  const put = on => page.evaluate(async on => { const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', window.__oo, { on, roomId: window.__oo, why: '시험', at: Date.now(), by: '시험', role: 'MG' }); window.__guardRole = g; }, on);
  if (ph) { await page.evaluate(() => { const i = document.querySelector('.fpw.cc .fph .opsth i.s-rdy'); if (i) i.closest('.fph').click(); }); await page.waitForTimeout(400); }
  const id = await page.evaluate(() => { const L = [...document.querySelectorAll('.fpw.cc .fpc.ops.s-rdy[data-room]')], e = L.find(x => !/\b(job|need|hot)\b/.test(x.className)) || L[0]; return window.__oo = e ? e.dataset.room : null; }); if (!id) return { id };
  await put(true); await page.waitForTimeout(700);
  const r = await page.evaluate(id => { const e = document.querySelector(`.fpw.cc .fpc.ops[data-room="${id}"]`); return { t: e.innerText.replace(/\s+/g, ' '), ooo: e.classList.contains('s-ooo'), over: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; }, id); await put(false); await page.waitForTimeout(500);
  return { id, ...r, ok: r.ooo && /판매 중지/.test(r.t) && !r.over }; };
async function boot(b, auth, opt) {
  const { pre, ...rest } = opt || {}; opt = rest;
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : auth.dept === 'FM' ? 'fm' : 'fo', mobile: !!opt.mobile, old: !!opt.old });   // old: 배치도 모양을 보는 곳은 [기존 배치]로(2026-12-27 541). 새 배치의 같은 규칙은 ui-hero · ui-hero-all
  await page.evaluate(([auth, rows, opt]) => {
    window.__calls = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null }, r)); window.__ch = null; window.__fail = 0;
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: [auth.dept || 'FO'] }, auth);   // allowed = 실제 로그인과 같게(메뉴 그리기에 필요)
    const q = tbl => { const st = { tbl, f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gte(c, v) { st.f.push(r => r[c] >= v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; }, is(c, v) { st.f.push(r => (r[c] == null ? null : r[c]) === v); return api; }, in(c, v) { st.f.push(r => v.includes(r[c])); return api; },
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
        if (fn === 'chat_ref_status') return { data: window.__rows.filter(r => args.p_ids.includes(r.id) && r.ref_id).map(r => ({ id: r.id, col: r.ref_col, ref: r.ref_id, state: (window.__state || {})[r.ref_id] || (() => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:' + r.ref_col) || '{}')[r.ref_id] || {}; return r.ref_col === 'lostFound' ? (d.seen ? 'done' : 'open') : r.ref_col === 'deliveries' ? (d.cancel ? 'cancel' : d.fail ? 'fail' : d.done ? 'done' : d.go ? 'doing' : 'open') : /완료/.test(d.status || '') ? 'done' : 'open'; })(), gone: false })), error: null };   // 기록 상태 = 이 기기 저장소(서버 0076과 같은 판정)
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
  if (pre) await pre(page);   // 커맨드 센터가 처음 열리기 전에 넣을 자료(처음 여는 동 · 층을 보는 시험)
  await page.evaluate(async () => { await window.OPS_CHAT.mount(); OPS.Chat.all(true); });   /* 588: 모든 글을 「자세히」로 — 평소 모양은 ui-chat-quiet */
  await page.waitForTimeout(500);
  return { ctx, page, log };
}

(async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page } = await boot(b, { dept: 'FO' }, { missing: true });
      const m = await page.evaluate(() => ({ cc: !!document.querySelector('#tabs [data-tab="center"]'), on: document.body.classList.contains('cc-on') }));
      rec('① 0074 전: 메뉴에 커맨드 센터 없음 · 센터 화면 아님', !m.cc && !m.on, JSON.stringify(m)); await ctx.close(); }
    { const { ctx, page, log } = await boot(b, { dept: 'FO' }, { old: true });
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
      await page.click('#chatPane .chautot'); await page.waitForTimeout(200);   // 결정 365 = 가: 자동 기록 칸은 처음 닫힘 → 1번 열고 봄
      const f = await page.evaluate(() => ({ feedAuto: document.querySelectorAll('#chatFeed .chsys').length, rail: [...document.querySelectorAll('#chatAuto .chau')].map(e => e.textContent).join('|'), rows: document.querySelectorAll('#chatPane .chmsg').length, bub: getComputedStyle(document.querySelector('#chatPane .chmsg .bub')).borderTopWidth }));
      rec('③ 기록 흐름 = 줄 모양(말풍선 테두리 없음) · 사람 글만 — 자동 글은 「자동 기록」 칸(결정 363)', f.feedAuto === 0 && /1203 청소 시작/.test(f.rail) && f.rows >= 2 && f.bub === '0px', JSON.stringify(f));
      await page.fill('#chatIn', '쓰는 중인 글'); await page.focus('#chatIn');
      await page.evaluate(() => { const b = document.querySelector('[data-ccfloor]'); if (b) b.click(); else window.OPS && document.dispatchEvent(new Event('x')); }); await page.waitForTimeout(400);
      const keep = await page.evaluate(() => ({ v: document.getElementById('chatIn').value, still: document.getElementById('ccChat').contains(document.getElementById('chatPane')) }));
      rec('③ 화면을 다시 그려도 쓰던 글 그대로', keep.v === '쓰는 중인 글' && keep.still, JSON.stringify(keep));
      const a = await page.evaluate(() => { const C = [...document.querySelectorAll('.fpw.cc .fpc[data-room]')]; return { n: C.length, job: C.filter(c => c.classList.contains('job')).length, dim: C.filter(c => c.classList.contains('dim') || +getComputedStyle(c).opacity < 1).length, badge: document.querySelectorAll('.fpw.cc .fpc.job .ccbdg').length, edge: /꽉 찬 빨강 = 긴급 · 주황 테두리 = 미확인 · 색이 찬 칸 = 열린 업무/.test(document.querySelector('.fpw.cc .cclg').getAttribute('aria-label')) && document.querySelectorAll('.fpw.cc .cclg li').length === 4 }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-both.png' });
      rec('④ 「같이」 배치도(결정 349 = 나): 흐린 칸 0 · 열린 업무 있는 방(job) + 숫자 · 칸 색 뜻 = 색 칩 4개(366 · 481)', a.n > 0 && a.job >= 1 && a.badge === a.job && a.dim === 0 && a.edge, JSON.stringify(a));
      const lg = await page.evaluate(() => { const bg = e => getComputedStyle(e).backgroundColor, c = document.querySelector('.fpw.cc .fpc.job'), k = c.className, f = x => { c.style.transition = 'none'; c.className = k.replace(/\b(s-\w+|hot|need)\b/g, '') + ' s-stay ' + x; const v = bg(c); c.className = k; return v; }; const L = s => bg(document.querySelector('.fpw.cc .cclg ' + s));
        return { hot: [L('i.e-hot'), f('hot')], job: [L('i.e-job'), f('')], t: document.querySelector('.fpw.cc .ccmh b').textContent.trim() }; });
      rec('④ 범례 색 = 칸 색(긴급 · 열린 업무) · 제목 「열린 업무 있는 방 n실」(결정 481)', lg.hot[0] === lg.hot[1] && lg.job[0] === lg.job[1] && lg.hot[0] !== lg.job[0] && /^열린 업무 있는 방 \d+실$/.test(lg.t), JSON.stringify(lg));
      await page.locator('.fpw.cc .fpc.job').first().click(); await page.waitForTimeout(400);
      rec('④ 할 일 있는 방을 누르면 객실 창', await page.evaluate(() => !!document.getElementById('dlg').open)); await page.evaluate(() => document.getElementById('dlg').close());
      { // ⑭ 결정 366 = 가: 가독성 정리(화면만)
        const T15 = { id: 15, at: '2026-12-02T00:25:00Z', uid: 'u-hk2', name: '시험메이드2', dept: 'HK', kind: 'user', body: 'Thank you, all good', lang: 'en', tr: { ko: '고마워요, 다 괜찮아요', en: 'Thank you, all good' }, rooms: [], bld: 'common', mention_uids: [], mention_depts: [], parse: null, photos: [], deleted_at: null };
        await page.evaluate(x => { window.__ch.h.INSERT({ new: x }); }, T15); await page.waitForTimeout(400);   // 이 점검 동안만(보관함 ⑬ 줄 수에 섞이지 않게 기록 목록(__rows)에는 넣지 않음)
        const r = await page.evaluate(() => { const ob = document.getElementById('openbar'), bar = document.getElementById('ccBar'), m = [...document.querySelectorAll('#chatFeed .chmsg')], b = m[0] && m[0].querySelector('.bub'), tr = document.querySelector('#chatFeed details.chtr'), cell = document.querySelector('.fpw.cc .fpc.ops.blk[data-room]'), oth = document.querySelector('.fpw.cc .fpc.other');
          return { line: !!ob && ob.classList.contains('ccline') && !ob.hidden, h: ob ? Math.round(ob.getBoundingClientRect().height) : 0, duty: !!document.querySelector('#rail .dutycell button'), dutyOut: document.querySelectorAll('.dutycell button').length - 1 + (ob ? ob.querySelectorAll('[data-duty]').length : 0) + bar.querySelectorAll('[data-duty]').length,
            card: m.length && m.every(x => { const s = getComputedStyle(x); return parseFloat(s.borderBottomWidth) >= 1 && parseFloat(s.borderTopWidth) === 0; }), fs: b ? parseFloat(getComputedStyle(b).fontSize) : 0, trShut: !!tr && !tr.open, trTxt: tr ? tr.querySelector('summary').textContent : '', word: cell ? (cell.querySelector('.fpw2') || {}).textContent || '' : '', othBg: oth ? getComputedStyle(oth).backgroundImage : 'x' }; });
        rec('⑭ PC 위쪽 한 줄: 미마감 띠 높이 ≤ 60 · 근무 시작 · 끝은 메뉴 줄 근무 칸 한 곳(결정 542)', r.line && r.h <= 60 && r.duty && r.dutyOut === 0, JSON.stringify(r));
        rec('⑭ 기록 흐름: 글마다 아래 얇은 선(2026-12-23 결정 481 — 상자 대신) · 본문 16px · 번역 = 접힌 [번역 보기] · 배치도 칸 상태 글자 · 타 운영사 빗금 없음', r.card && r.fs >= 16 && r.trShut && /번역 보기/.test(r.trTxt) && !!r.word && r.othBg === 'none', JSON.stringify(r));
        await page.click('#chatFeed details.chtr summary'); await page.waitForTimeout(250);
        const o2 = await page.evaluate(() => { const t = document.querySelector('#chatFeed details.chtr'); return { open: !!(t && t.open), txt: t ? t.textContent : '', sel: document.querySelectorAll('#chatFeed .chmsg.sel').length }; });
        rec('⑭ [번역 보기] 1번 = 번역 펼침(글 고르기와 섞이지 않음)', o2.open && /괜찮아요/.test(o2.txt) && o2.sel === 0, JSON.stringify(o2));
        await page.click('#chatFeed details.chtr summary'); await page.waitForTimeout(150);
      }
      { // ⑮ 결정 367 = 가: KPI 한 줄 — 진행 막대 · 업무 상태 4칸 · 열린 하자, 띠의 진행 막대 · 채팅 안 상태 띠는 빠짐(같은 숫자 한 번)
        const k = await page.evaluate(() => { const K = document.querySelector('#ccBar .cckpi'); return { kpi: !!K, kp: K ? [...K.querySelectorAll('.kp .kn')].map(e => e.textContent) : [], st: K ? K.querySelectorAll('#ccKpiChat .chst').length : 0, obp: document.querySelectorAll('#openbar .obp, #openbar .obpgt').length, strip: !!(document.getElementById('chatStat') || {}).hidden, h: K ? Math.max(...[...K.children].concat([...K.querySelectorAll('.chst')]).filter(e => e.getBoundingClientRect().height).map(e => e.getBoundingClientRect().height)) : 0 }; });
        rec('⑮ KPI 한 줄(367 · 473): 열린 하자 · 상태 1칸(20분 넘은 업무 — 나머지 셋은 채팅 거르기 칩) · 높이 ≤ 56 · 띠 진행 막대 0 · 채팅 안 상태 띠 숨김', k.kpi && k.kp.includes('열린 하자') && k.st === 1 && k.h <= 56 && k.obp === 0 && k.strip, JSON.stringify(k));
      }
      { // ⑯ 결정 367 = 가: 채팅 탭 [업무 대화 | 오늘 업무 | 알림](공지는 0087 있을 때) — 같은 단추, 자리만
        const tabs = await page.evaluate(() => [...document.querySelectorAll('#chatTabs [data-chtab]')].map(b => b.dataset.chtab));
        await page.click('#chatTabs [data-chtab="todo"]'); await page.waitForTimeout(250);
        const t1 = await page.evaluate(() => ({ x: document.getElementById('chatPane').classList.contains('tab-x'), feed: !!document.getElementById('chatFeed').offsetParent, body: (document.getElementById('chatTabP') || {}).innerText || '' }));
        await page.click('#chatTabs [data-chtab="alert"]'); await page.waitForTimeout(250);
        const t2 = await page.evaluate(() => ({ n: document.querySelectorAll('#chatTabP .ccal').length, go: [...document.querySelectorAll('#chatTabP .ccal')].every(b => b.dataset.gotab || b.dataset.notego || b.dataset.pinopen) }));
        await page.click('#chatTabs [data-chtab="chat"]'); await page.waitForTimeout(250);
        const t3 = await page.evaluate(() => ({ x: document.getElementById('chatPane').classList.contains('tab-x'), feed: !!document.getElementById('chatFeed').offsetParent }));
        rec('⑯ 채팅 탭: 업무 대화 · 오늘 업무 · 알림 · 오늘 업무 = 처리 대기(또는 없음 안내) · 알림 = 미마감 항목(같은 가는 곳) · 업무 대화로 돌아오면 흐름 그대로', tabs[0] === 'chat' && tabs.includes('todo') && tabs.includes('alert') && t1.x && !t1.feed && t1.body.length > 0 && t2.n > 0 && t2.go && !t3.x && t3.feed, JSON.stringify({ tabs, t1: { x: t1.x, feed: t1.feed, body: t1.body.slice(0, 40) }, t2, t3 }));
      }
      await page.click('[data-ccmode="map"]'); await page.waitForTimeout(500);
      const mp = await page.evaluate(() => { const rows = [...document.querySelectorAll('.fpw.cc .opsr')]; const P = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms), b1 = rows[0].closest('.cc1b') && rows[0].querySelector('[data-room]').dataset.room.split('-')[0];
        const all = [...new Set(P.filter(r => !b1 || r.b === b1).map(r => +r.no.slice(0, -2)))].sort((x, y) => y - x), fl = rows.map(r => parseInt(r.querySelector('.opsfn').textContent)), live = rows.filter(r => !r.classList.contains('quiet')).length, top = rows[0].getBoundingClientRect(), box = document.querySelector('.fpw.cc').getBoundingClientRect();
        return { rows: rows.length, chat: !document.getElementById('ccChat').hidden, order: fl.every((f, i) => !i || f < fl[i - 1]), miss: all.filter(f => !fl.includes(f)), live, cnt: rows.filter(r => r.querySelector('.opsfn .ccjn')).length, bad: rows.filter(r => r.classList.contains('quiet') !== !r.querySelector('.opsfn .ccjn')).length, seen: top.top >= box.top && top.top < innerHeight - 60, mem: localStorage.getItem('opsFrameUi:ccmode') }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-map.png' });
      rec('④ [현황판 크게] = 모든 층(빠짐 0) · 높은 층 → 낮은 층(564) · 처음 자리 = 맨 위 · 할 일 있는 층은 이름 옆 숫자 · 채팅 칸 숨김 · 고른 보기 기억', mp.rows > 1 && !mp.chat && mp.order && !mp.miss.length && mp.live > 0 && mp.cnt === mp.live && !mp.bad && mp.seen && /map/.test(mp.mem || ''), JSON.stringify(mp));
      { const o = await OOO(page); rec('㉕ [현황판 크게]: 판매 중지 방 = 「판매 중지」 칸 · 넘침 없음', !!o.ok, JSON.stringify(o)); }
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
      // ⑫ 이미 한 불출(결정 331): "넣어 뒀어요" → 미리보기 "불출 완료로 기록" → 보내면 불출 기록이 바로 완료(누가 = 글쓴이) · 결과 줄 ✓ + [되돌리기] → 확인 → 취소
      { const rid = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1]))[3]; });
        const no = rid.split('-')[1];
        await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 생수 3병 넣어 뒀어요'); await page.waitForTimeout(200);
        const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
        await page.click('#chatSend'); await page.waitForTimeout(900);
        const d1 = await page.evaluate(rid => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => d.roomId === rid), rid);
        await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(300);
        const r1 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; const x = L[L.length - 1]; return x ? { t: x.textContent, b: x.querySelectorAll('[data-chdundo]').length } : {}; });
        rec('⑫ 이미 한 불출: 미리보기 "불출 완료로 기록" · 불출 1건 바로 완료 · 결과 줄 ✓ + [되돌리기]', /불출 완료로 기록/.test(pv) && d1.length === 1 && !!d1[0].done && !d1[0].cancel && /✓ .*생수 3 불출 완료로 기록/.test(r1.t) && r1.b === 1, JSON.stringify({ pv, n: d1.length, done: !!(d1[0] || {}).done, r1 }));
        await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane [data-chdundo]')]; L[L.length - 1].click(); }); await page.waitForTimeout(800);
        const d2 = await page.evaluate(rid => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => d.roomId === rid), rid);
        const r2 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; return L.length ? L[L.length - 1].textContent : ''; });
        rec('⑫ [되돌리기] → 그 불출 기록 취소 · 결과 줄 "되돌림(취소)"', d2.length === 1 && !!d2[0].cancel && /되돌림\(취소\)/.test(r2), JSON.stringify({ cancel: !!(d2[0] || {}).cancel, r2 })); }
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
        const chip = page.locator('#ccKpiChat [data-chneed], #chatPane [data-chneed]').filter({ visible: true }); const c1 = await chip.count(); const ct = c1 ? await chip.textContent() : '';
        if (c1) { await chip.click(); await page.waitForTimeout(200); }
        const only = await page.evaluate(() => document.querySelectorAll('#chatFeed .chmsg').length);
        const b = page.locator('#chatFeed [data-chfix$="|defect"]'); const hb = await b.count(); if (hb) { await b.click(); await page.waitForTimeout(900); }   // 서버 목록은 기록에 연결되면 빠짐(가짜 chat_need도 같게)
        const r = await page.evaluate(rid => ({ edit: (window.__calls.filter(c => c[0] === 'chat_parse_edit').slice(-1)[0] || [])[1], link: (window.__calls.filter(c => c[0] === 'chat_link').slice(-1)[0] || [])[1], task: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => t.roomId === rid && t.toDept === 'FM').length, chip: (() => { const e = document.querySelector('#chatPane [data-chneed]'); return !!e && !/확인 필요 0/.test(e.textContent.replace(/\s+/g, ' ')); })() }), rid);
        rec('⑨ 확인 필요: 상태 띠 1 → 그 글만 → [시설로] → 시설 업무 · 연결 · 확인 필요 0', c1 === 1 && /확인 필요 1/.test(ct) && only === 1 && hb === 1 && r.edit && r.edit.p_parse.kind === 'defect' && r.task >= 1 && r.link && r.link.p_col === 'tasks' && !r.chip, JSON.stringify({ ct, only, hb, ...r, edit: r.edit && r.edit.p_parse })); }
      // ⑨-2 2026-12-22 리허설 B4: 해석은 됐지만 확인 필요(need check — "수건 셋")인 불출 글 → [이대로 불출 · 바스 3] 1번 → 확인 필요 표시를 걷고(parse_edit) 불출 · 연결
      { const rid = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1]))[4]; });
        const nD0 = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).length);
        await page.evaluate(rid => { const id = Math.max(...window.__rows.map(r => r.id)) + 1; const no = rid.split('-')[1]; const x = { id, at: new Date().toISOString(), uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: no + ' 수건 셋', rooms: [rid], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: { kind: 'deliv', room: no, rid, items: [{ id: 'big', qty: 3 }], how: '', urgent: false, need: 'check' }, photos: [], deleted_at: null, ref_col: null, ref_id: null };
          window.__rows.push(x); window.__ch.h.INSERT({ new: x }); window.__need = [{ id, why: 'check', rooms: [rid] }]; window.__b4 = id; return OPS.Chat.refresh(); }, rid);
        await page.waitForTimeout(400);
        const chip = page.locator('#ccKpiChat [data-chneed], #chatPane [data-chneed]').filter({ visible: true }); if (await chip.count()) { await chip.first().click(); await page.waitForTimeout(200); }
        const b = page.locator('#chatFeed [data-chfix$="|make"]'); const hb = await b.count(); const lab = hb ? (await b.first().textContent()) : '';
        if (hb) { await b.first().click(); await page.waitForTimeout(1000); }
        const r = await page.evaluate(() => ({ edit: (window.__calls.filter(c => c[0] === 'chat_parse_edit').slice(-1)[0] || [])[1], link: (window.__calls.filter(c => c[0] === 'chat_link').slice(-1)[0] || [])[1], nD: Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).length }));
        rec('⑨-2 B4 확인 필요 불출 글 = [이대로 불출 · 바스 타월 3](해석 그대로 1번) → 확인 필요 걷음 · 불출 1건 · 연결', hb === 1 && /이대로 불출/.test(lab) && /3/.test(lab) && r.edit && r.edit.p_parse.kind === 'deliv' && !r.edit.p_parse.need && r.nD === nD0 + 1 && r.link && r.link.p_col === 'deliveries', JSON.stringify({ lab, nD0, ...r, edit: r.edit && r.edit.p_parse })); }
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
    // ⑪ 채팅 → 청소 요청(결정 326): 대표가 든 예 — 미리보기 → 보내면 오늘 그 방 재실 요청 · 결과 줄 ✓ · [되돌리기](0039 경로) · 수건만 · 키핑은 단추 없음
    { const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const no = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); const k = K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1]))[5]; return k.split('-')[1]; });
      // 저장 기록을 감사 기록처럼 남기는 가짜(되돌리기 시험용): roomSvc에 쓰기 직전 값을 기억
      await page.evaluate(() => { const S = OPS.Svc, w = S.request, rf = S.replyRefuse; window.__aud = []; let n = 900;
        const wrap = f => async function (date, id, cur, ...a) { const doc = await f.call(S, date, id, cur, ...a); window.__aud.push({ id: ++n, doc_id: S.sid(date, id), before: cur && cur.reply || null, can: true, undone: false, at: new Date().toISOString(), label: '재실 요청' }); return doc; };
        S.request = wrap(w); S.replyRefuse = wrap(rf); });
      await page.fill('#chatIn', ''); await page.type('#chatIn', no + '호 재실정비 + 쓰레기 수거 요청 11~15'); await page.waitForTimeout(200);
      const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
      rec('⑪ 미리보기 = 「→ 청소 요청 · 본관 호수 · 11:00~15:00 · 정비 + 쓰레기 수거」', new RegExp('→ 청소 요청 · 본관 ' + no + ' · 11:00~15:00 · 정비 \\+ 쓰레기 수거').test(pv), pv);
      await page.click('#chatSend'); await page.waitForTimeout(1000);
      const r1 = await page.evaluate(no => { const k = Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')).find(k => k.endsWith('main-' + no)); const d = k && JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[k];
        const L = [...document.querySelectorAll('#chatPane .chres')]; const last = window.__rows[window.__rows.length - 1];
        return { reply: d && d.reply && { w: d.reply.window, kinds: d.reply.kinds, cm: d.reply.cm, items: d.reply.items }, last: last.id, line: L.length ? L[L.length - 1].textContent : '', undo: !!document.querySelector('#chatPane [data-chcundo]'), lab: !document.querySelector('#chatPane .chmsg .chlab') }; }, no);
      rec('⑪ 보내면 오늘 그 방 재실 요청(11:00~15:00 · 정비 + 쓰레기 수거 · 글 번호) · 메모에 글 안 옮김 · 결과 줄 ✓ · [되돌리기] · CLN', r1.reply && r1.reply.w === '11:00~15:00' && JSON.stringify(r1.reply.kinds) === '["정비","쓰레기 수거"]' && r1.reply.cm === r1.last && !r1.reply.items && /✓ 청소표에 넣음/.test(r1.line) && r1.undo && r1.lab, JSON.stringify(r1));
      await page.evaluate(() => { window.confirm = () => true; });
      await page.click('#chatPane [data-chcundo]'); await page.waitForTimeout(900);
      const r2 = await page.evaluate(no => { const D = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); const k = Object.keys(D).find(k => k.endsWith('main-' + no)); const L = [...document.querySelectorAll('#chatPane .chres')];
        return { reply: D[k] && D[k].reply || null, line: L.length ? L[L.length - 1].textContent : '', calls: window.__calls.filter(c => c[0] === 'audit_undo').length }; }, no);
      rec('⑪ [되돌리기] → audit_undo(0039 경로) → 넣기 전으로 · 결과 줄 "아직 청소표에 없음" · [청소표에 넣기]', !r2.reply && r2.calls === 2 && /아직 청소표에 없음/.test(r2.line) && /청소표에 넣기/.test(r2.line), JSON.stringify(r2));
      await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 수건만'); await page.click('#chatSend'); await page.waitForTimeout(900);
      const r3 = await page.evaluate(no => { const D = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); const k = Object.keys(D).find(k => k.endsWith('main-' + no)); return D[k] && D[k].reply; }, no);
      rec('⑪ "호수 수건만" → 청소 X · 수건만(결정 180과 같은 값)', r3 && r3.type === 'refuse' && r3.items === '수건만' && r3.cm > 0, JSON.stringify(r3));
      await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 청소 3시부터'); await page.waitForTimeout(150);
      const pv2 = await page.evaluate(() => document.getElementById('chatPrev').textContent);
      rec('⑪ "3시부터" = 15:00~(복귀 모름) · ⚠ 오후로 봄', /15:00~\(복귀 모름\)/.test(pv2) && /오후로 봄/.test(pv2), pv2);
      // 재검수(2026-12-23) A5 두 동 같은 호수 청소 → [신관 n] 1번 → 신관 청소표 · A4 저장한 시간 보임 · 시각 없는 다음 글은 그 시간 그대로 · A11 지난 시간은 저장 안 함
      { const n2 = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); const k = K.filter(k => /^main-/.test(k) && K.includes('annex-' + k.split('-')[1]))[3]; return k && k.split('-')[1]; });
        const T = h => page.evaluate(h => { const d = OPS.ymd(Date.now()); OPS.ChatData.now = () => Date.parse(d + 'T' + h + ':00+09:00'); }, h);
        const rep = b => page.evaluate(k => { const D = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); const x = Object.keys(D).find(y => y.endsWith(k)); return x && D[x].reply || null; }, b + '-' + n2);
        const say = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.waitForTimeout(150); const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent); await page.click('#chatSend'); await page.waitForTimeout(900); return pv; };
        const line = () => page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chres')]; return L.length ? L[L.length - 1].textContent : ''; });
        await T('09:30'); await say(n2 + ' 14:00 재실정비'); const l0 = await line(), before = await rep('main') || await rep('annex');
        const bt = page.locator('#chatPane [data-chbld$="|annex"]').last(), has = await bt.count(); if (has) { await bt.click(); await page.waitForTimeout(1000); }
        const r = await rep('annex'), l1 = await line();
        rec('⑪ A5 두 동 같은 호수 청소 = "어느 동?" · 저장 0 → [신관] 1번 → 신관만 저장 · 결과 줄에 저장한 시간', /어느 동/.test(l0) && !before && has >= 1 && r && r.window === '14:00~20:00' && r.noRet && !(await rep('main')) && /✓ 청소표에 넣음 · 저장 14:00~20:00\(복귀 모름\)/.test(l1), JSON.stringify({ l0, r, l1 }));
        await say('신관 ' + n2 + ' 재실정비 + 쓰레기 수거'); const r2 = await rep('annex'), l2 = await line();
        rec('⑪ A4 시각 없는 다음 글 = 넣어 둔 시간 그대로', r2 && r2.window === '14:00~20:00' && r2.kinds.includes('쓰레기 수거') && /저장 14:00~20:00/.test(l2), JSON.stringify({ r2, l2 }));
        await T('22:40'); const pv = await say('본관 ' + n2 + ' 재실 11~13'), r3 = await rep('main');
        rec('⑪ A11 22:40에 "11~13" = 미리보기 "오늘은 지난 시간 — 내일 요청인가요?" · 저장 0', /오늘은 지난 시간 — 내일 요청인가요\?/.test(pv) && !r3, JSON.stringify({ pv, r3 }));
        await page.evaluate(() => { OPS.ChatData.now = () => Date.now(); }); }
      await page.fill('#chatIn', '');
      // 청소표 「채팅」 표시 → 누르면 그 글
      const cg = await page.evaluate(() => { let hit = null; const o = OPS.Chat.open; OPS.Chat.open = id => { hit = id; }; const b = document.createElement('button'); b.dataset.chatgo = '12'; document.body.appendChild(b); b.click(); OPS.Chat.open = o; b.remove(); return hit; });
      rec('⑪ 청소표 「채팅」(data-chatgo) 누르면 그 글로', cg === 12, String(cg));
      rec('오류 없음(청소 요청)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'HK', name: '시험메이드' });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const no = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1]))[6].split('-')[1]; });
      await page.fill('#chatIn', ''); await page.type('#chatIn', no + ' 재실 11~15'); await page.waitForTimeout(150);
      const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
      await page.click('#chatSend'); await page.waitForTimeout(900);
      const h = await page.evaluate(no => ({ saved: Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')).some(k => k.endsWith('main-' + no)), btn: document.querySelectorAll('#chatPane [data-chcput], #chatPane [data-chcundo]').length }), no);
      rec('⑪ 키핑이 쓴 청소 요청: 미리보기 "프론트가 청소표에 넣음" · 저장 안 함 · 단추 없음(0021 프론트 전용)', /프론트가 청소표에 넣음/.test(pv) && !h.saved && h.btn === 0, JSON.stringify({ pv, ...h }));
      await ctx.close(); }
    // ⑬ 보관함 「업무 대화」(날짜별 + CSV): 날짜 고르면 그날 전체 · 거르기(자동 글 · 호수) · CSV는 본문 없이 · 줄 누르면 커맨드 센터 · 공용 계정은 CSV 없음
    { const { ctx, page } = await boot(b, { dept: 'FO', name: '시험프론트' });
      await shut(page); await go(page, 'rooms'); await page.waitForTimeout(500); await shut(page);
      const first = await page.evaluate(() => (document.querySelector('.abar [data-ak]') || {}).dataset.ak);
      await page.click('.abar [data-ak="chat"]'); await page.waitForTimeout(300);
      await page.fill('#acdIn', '2026-12-02'); await page.dispatchEvent('#acdIn', 'change'); await page.waitForTimeout(500);
      const a = await page.evaluate(() => ({ n: document.querySelectorAll('.chaarch .chrow').length, auto: document.querySelectorAll('.chaarch .chrow .chip.k').length, t: (document.querySelector('.chaarch .chrow .ad') || {}).textContent }));
      rec('⑬ 보관함 맨 앞 「업무 대화」 · 날짜 고르면 그날 글 전체(한국 0~24시) · 시각만', first === 'chat' && a.n === 4 && a.auto === 1 && /^\d\d:\d\d$/.test(a.t || ''), JSON.stringify({ first, ...a }));
      await page.click('.chaarch [data-acf="auto"]'); await page.waitForTimeout(200);
      const nAuto = await page.evaluate(() => document.querySelectorAll('.chaarch .chrow').length);
      await page.click('.chaarch [data-acf="all"]'); await page.fill('#aq', '1713'); await page.waitForTimeout(300);
      const nQ = await page.evaluate(() => document.querySelectorAll('.chaarch .chrow').length);
      rec('⑬ 거르기: 자동 글 1 · 호수 1713 → 1', nAuto === 1 && nQ === 1, JSON.stringify({ nAuto, nQ }));
      await page.fill('#aq', ''); await page.waitForTimeout(300);
      if (process.env.CHA_SHOT) await page.screenshot({ path: process.env.CHA_SHOT, fullPage: false });
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.chaarch [data-chacsv]')]);
      const txt = require('fs').readFileSync(await dl.path(), 'utf8');
      const lines = txt.replace(/^\ufeff/, '').split('\r\n');
      rec('⑬ CSV: 머리줄 + 4줄 · 쓴 사람 · 호수 있음 · 글 본문 없음 · 파일 이름 영문', lines.length === 5 && /쓴 사람/.test(lines[0]) && /시험프론트/.test(txt) && /1713/.test(txt) && !/부탁해요|청소 시작|수건 확인/.test(txt) && /^UHC_chat_2026-12-02_/.test(dl.suggestedFilename()), JSON.stringify({ n: lines.length, head: lines[0], f: dl.suggestedFilename() }));
      // 어제 야간 근무 이어 보기: 12/1 23:00(한국) 글 하나 → 12/2에서 [어제 야간 근무 이어 보기] → 그 글만 · [그날 0~24시로] → 다시 4줄
      await page.evaluate(() => { window.__rows.push({ id: 9, at: '2026-12-01T14:00:00Z', uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: '야간 글', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }); });
      await page.click('.chaarch [data-acnight]'); await page.waitForTimeout(500);
      const nt = await page.evaluate(() => ({ n: document.querySelectorAll('.chaarch .chrow').length, t: (document.querySelector('.chaarch .chrow .at') || {}).textContent || '', lab: (document.querySelector('.chaarch .dayf') || {}).textContent || '' }));
      await page.click('.chaarch [data-acrx]'); await page.waitForTimeout(500);
      const n4 = await page.evaluate(() => document.querySelectorAll('.chaarch .chrow').length);
      rec('⑬ [어제 야간 근무 이어 보기] = 전날 22:00 ~ 그날 08:00 글만 · [그날 0~24시로] = 그날 4줄', nt.n === 1 && /야간 글/.test(nt.t) && /어제 야간 근무/.test(nt.lab) && /12\/1 22:00 ~ 12\/2 08:00/.test(nt.lab) && n4 === 4, JSON.stringify({ nt, n4 }));
      // 인수인계 기록 「이 근무 대화」 → 보관함 「업무 대화」가 그 근무(근무 시작 ~ 근무 끝)로
      await page.evaluate(() => OPS.Store.add('handovers', { dept: 'FO', date: '2026-12-02', at: Date.parse('2026-12-02T00:15:00Z'), shiftStart: Date.parse('2026-12-01T23:00:00Z'), by: '시험프론트', uid: 'u-me', role: 'FO', memo: '', why: '', leftTotal: 0, left: [], other: [], rule: 3 }));
      await page.evaluate(() => document.querySelector('#tabs [data-tab="shift"]').click()); await page.waitForTimeout(500);
      const hasLink = await page.evaluate(() => document.querySelectorAll('[data-chshift]').length);
      if (hasLink) { await page.evaluate(() => document.querySelector('[data-chshift]').click()); await page.waitForTimeout(600); }
      const sh = await page.evaluate(() => ({ ak: !!document.querySelector('.chaarch'), n: document.querySelectorAll('.chaarch .chrow').length, lab: (document.querySelector('.chaarch .dayf') || {}).textContent || '' }));
      rec('⑬ 인수인계 기록 [이 근무 대화] → 업무 대화가 그 근무(08:00 ~ 09:15) 3줄만', hasLink >= 1 && sh.ak && sh.n === 3 && /이 근무 대화/.test(sh.lab), JSON.stringify({ hasLink, sh }));
      await page.click('.chaarch [data-chago="12"]'); await page.waitForTimeout(500);
      const on = await page.evaluate(() => document.body.classList.contains('cc-on'));
      rec('⑬ 줄을 누르면 커맨드 센터로', on, String(on)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO', kind: 'pin', name: '프론트 공용' });
      await shut(page); await go(page, 'rooms'); await page.waitForTimeout(500); await shut(page);
      await page.click('.abar [data-ak="chat"]'); await page.waitForTimeout(300);
      await page.fill('#acdIn', '2026-12-02'); await page.dispatchEvent('#acdIn', 'change'); await page.waitForTimeout(500);
      const x = await page.evaluate(() => ({ n: document.querySelectorAll('.chaarch .chrow').length, csv: document.querySelectorAll('[data-chacsv]').length }));
      rec('⑬ 공용 PIN 계정: 대화는 보이고 CSV 단추 없음(결정 86)', x.n === 4 && x.csv === 0, JSON.stringify(x)); await ctx.close(); }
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
    { // ⑰ 결정 367 = 가 ②-c: PC 왼쪽 메뉴 줄 — 메인 3개 + 지금 묶음의 다른 메뉴 · [전체 메뉴] = 지금 서랍(빠짐 0) · 머리줄 로고/[메뉴]/시계 숨김 · 1100px 미만 · 단순 화면은 없음
      const { ctx, page, log } = await boot(b, { dept: 'FO' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const r1 = await page.evaluate(() => { const r = document.getElementById('rail'), v = x => !!x && getComputedStyle(x).display !== 'none';
        return { on: v(r), main: r ? [...r.querySelectorAll('.rm')].map(x => x.textContent.trim()) : [], cur: r ? (r.querySelector('.rm[aria-current=true]') || {}).textContent : '', sub: r ? r.querySelectorAll('.rs').length : 0, menuBtn: v(document.getElementById('menuBtn')), mark: v(document.querySelector('.top .mark')), clock: v(document.querySelector('.top .clock')), rclock: /\d\d:\d\d/.test((document.getElementById('railT') || {}).textContent || ''), left: Math.round(document.querySelector('main').getBoundingClientRect().left), ov: document.documentElement.scrollWidth - innerWidth }; });
      await page.click('#rail .rm[data-tab="board"]'); await page.waitForTimeout(400);
      const r2 = await page.evaluate(() => ({ cc: document.body.classList.contains('cc-on'), cur: (document.querySelector('#rail .rm[aria-current=true]') || {}).textContent }));
      await page.click('#rail .rmenu'); await page.waitForTimeout(300);
      const r3 = await page.evaluate(() => ({ drawer: document.body.classList.contains('drawer'), roles: document.querySelectorAll('#roles [data-role]').length, tabs: document.querySelectorAll('#tabs [data-tab]').length }));
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      await page.click('#rail .rlg'); await page.waitForTimeout(300);
      const r4 = await page.evaluate(() => document.body.classList.contains('cc-on'));
      await page.setViewportSize({ width: 1024, height: 800 }); await page.waitForTimeout(200);
      const r5 = await page.evaluate(() => ({ rail: getComputedStyle(document.getElementById('rail')).display !== 'none', menuBtn: getComputedStyle(document.getElementById('menuBtn')).display !== 'none', ov: document.documentElement.scrollWidth - innerWidth }));
      rec('⑰ PC 왼쪽 메뉴 줄: 커맨드 센터 · 운영판 · 보관함(지금 것 표시) · 누르면 이동 · [전체 메뉴] = 서랍 · 로고 = 홈 · 머리줄 [메뉴]/로고/시계 숨김 · 1024px은 지금 머리줄 그대로',
        r1.on && r1.main.slice(0, 3).join('|') === '커맨드 센터|운영판|보관함' && /커맨드 센터/.test(r1.cur) && r1.sub >= 1 && !r1.menuBtn && !r1.mark && !r1.clock && r1.rclock && r1.left >= 200 && r1.ov <= 0 && !r2.cc && /운영판/.test(r2.cur) && r3.drawer && r3.roles > 0 && r3.tabs > 0 && r4 && !r5.rail && r5.menuBtn && r5.ov <= 0,
        JSON.stringify({ r1, r2, r3, r4, r5 }));
      rec('⑰ 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { // ⑱ 결정 367 = 가 ③: [전체 화면 F1] — 커맨드 센터만 한 화면 가득 · F1(어느 화면 · 글 쓰는 중에도) · Esc · [전체 화면 끝]
      const { ctx, page, log } = await boot(b, { dept: 'FO' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const st = () => page.evaluate(() => { const v = x => !!x && getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0;
        return { full: document.body.classList.contains('cc-full'), cc: document.body.classList.contains('cc-on'), head: v(document.querySelector('body>header')), rail: v(document.getElementById('rail')), chat: v(document.getElementById('chatPane')), kpi: v(document.querySelector('.cckpi')), btn: ((document.querySelector('[data-ccfull]') || {}).textContent || '').replace(/\s+/g, ' ').trim(), clk: ((document.getElementById('ccClk') || {}).textContent || ''), ov: document.documentElement.scrollWidth - innerWidth }; });
      const a0 = await st();
      await page.click('[data-ccfull]'); await page.waitForTimeout(400); const a1 = await st();
      await page.keyboard.press('Escape'); await page.waitForTimeout(400); const a2 = await st();
      await go(page, 'rooms'); await page.waitForTimeout(400); await shut(page);
      await page.keyboard.press('F1'); await page.waitForTimeout(500); const a3 = await st();
      const inp = page.locator('#chatPane textarea, #chatPane input[type=text]').filter({ visible: true }).first();
      if (await inp.count()) { await inp.click(); await inp.type('12'); }
      await page.keyboard.press('F1'); await page.waitForTimeout(400); const a4 = await st();
      rec('⑱ [전체 화면 F1]: 누르면 머리줄 · 메뉴 줄 숨김(채팅 · KPI 그대로, 시계) · Esc 끝 · 다른 화면에서 F1 → 커맨드 센터 전체 화면 · 글 쓰는 중 F1 → 끝 · 넘침 0',
        /전체 화면\s*F1/.test(a0.btn) && !a0.full && a1.full && !a1.head && !a1.rail && a1.chat && a1.kpi && /\d\d:\d\d/.test(a1.clk) && /전체 화면 끝/.test(a1.btn) && a1.ov <= 0 && !a2.full && a2.head && a3.full && a3.cc && !a4.full && a4.cc,
        JSON.stringify({ a0, a1, a2, a3, a4 }));
      rec('⑱ 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { // ⑲ 결정 367 = 가 ⑥ KPI 역할별: 키핑 부서장 = 청소 진행 · 인스펙 대기 · 배정 안 된 방 · 퇴실 · 정비 전 · 시간 지난 청소 / 프론트 = 그 칸 없음 · 매출 칸 없음(월정산 권한 밖) · 관리 + 이번 달 자료 = 매출 칸(만원, 누르면 월정산)
      const kn = page => page.evaluate(() => [...document.querySelectorAll('.cckpi .kp .kn')].map(x => x.textContent.trim()));
      const r = {};
      { const { ctx, page, log } = await boot(b, { dept: 'HK', head: true, allowed: ['HK'], homeB: 'main' });
        await page.setViewportSize({ width: 1440, height: 900 });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(700); await shut(page);
        r.hk = await kn(page);
        const ins = page.locator('.cckpi .kp[data-bfset="c-insp"]'); if (await ins.count()) { await ins.click(); await page.waitForTimeout(400); r.hkGo = await page.evaluate(() => !document.body.classList.contains('cc-on')); }
        r.hkErr = log.filter(x => /pageerror/.test(x)).slice(0, 2); await ctx.close(); }
      { const { ctx, page } = await boot(b, { dept: 'FO' });
        await page.setViewportSize({ width: 1440, height: 900 });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        r.fo = await kn(page); await ctx.close(); }
      { // 매출 칸: 월정산을 볼 수 있는 관리 화면 + 이번 달 예약표 매출 자료가 있을 때만(가짜 금액)
        const { ctx, page, log } = await boot(b, { dept: 'MG', owner: true, allowed: ['FO', 'HK', 'FM', 'MG'] });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.evaluate(async () => { const ym = OPS.ymd(Date.now()).slice(0, 7); await OPS.Store.set(OPS.Sales.COL, ym, { id: ym, main: { rooms: { '아고다': [12340000, 10, 20] }, misc: { total: 660000, n: 2, cats: {} } } }); });
        await shut(page); await page.evaluate(() => { const x = document.getElementById('adminBtn'); if (x) x.click(); }); await page.waitForTimeout(600); await shut(page);   // OWNER 관리 화면(MG)
        await go(page, 'center'); await page.waitForTimeout(900); await shut(page);
        r.mg = await page.evaluate(() => { const x = [...document.querySelectorAll('.cckpi .kp')].find(k => /이번 달 매출/.test(k.textContent)); return x ? { t: x.textContent.replace(/\s+/g, ' ').trim(), go: x.dataset.gotab || x.getAttribute('href') } : null; });
        r.mgErr = log.filter(x => /pageerror/.test(x)).slice(0, 2); await ctx.close(); }
      const HK = ['청소 진행', '인스펙 대기', '담당 없음 · 지금 할 방', '퇴실 · 정비 전', '시간 지난 청소'];   // 2차 리허설 B6: 「배정 안 된 방」 → 「담당 없음 · 지금 할 방」
      rec('⑲ KPI 역할별: 키핑 부서장 칸 5개(누르면 그 목록) · 프론트는 그 칸 없음 · 매출 칸 없음 · 오류 0',
        ['인스펙 대기', '담당 없음 · 지금 할 방', '퇴실 · 정비 전', '시간 지난 청소'].every(k => r.hk.includes(k)) && r.hk.filter(k => k === '기한 지남').length <= 1 && ['인스펙 대기'].every(k => r.hk.includes(k)) && r.hkGo === true && !HK.some(k => r.fo.includes(k)) && !r.fo.includes('이번 달 매출') && !r.hk.includes('이번 달 매출') && !r.hkErr.length && !!r.mg && /1,300\s*만원/.test(r.mg.t) && r.mg.go === 'naudit' && !r.mgErr.length,
        JSON.stringify(r)); }
    { // ㉔ 2026-12-21 대표 지적("열린하자 11개 뜨고 들어갈떄 뭐가 안보임"): KPI 「열린 하자 n」을 누르면 정확히 그 n건(시설 업무 · 수리, 긴급 → 오래된 순) — 프론트 · 관리(OWNER) · 키핑 부서장, PC 1440 · 휴대폰 390 · 영어 화면
      const seed = page => page.evaluate(async () => { window.__guardRole = 'FO'; const a = { name: 'qa', uid: '', role: 'FO' }, M = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), R = Object.values((M.main || {}).rooms || {});
        const no = i => (R[i] || R[0]).no;
        await OPS.Core.createTask({ kind: 'issue', title: '하자 시험 일반1', room: no(1), toDept: 'FM', priority: '일반' }, a);
        await OPS.Core.createTask({ kind: 'issue', title: '하자 시험 긴급', room: no(2), toDept: 'FM', priority: '긴급' }, a);
        await OPS.Core.createTask({ kind: 'repair', title: '하자 시험 수리', room: no(3), toDept: 'FM', priority: '주의' }, a);
        await OPS.Core.createTask({ kind: 'issue', title: '프론트 몫 시험', room: no(4), toDept: 'FO', priority: '일반' }, a); window.__guardRole = ''; });   // 하자 아님 — 숫자 · 목록 모두 빠져야
      const probe = page => page.evaluate(() => { const k = document.querySelector('.cckpi .kp[data-fxlist="1"]'); return k ? +k.querySelector('.num').textContent : -1; });
      const after = page => page.evaluate(() => { const c = document.querySelector('.fxcard'), rows = c ? [...c.querySelectorAll('.task')] : [];
        return { card: !!c, n: rows.length, head: c ? +(c.querySelector('h2 .c') || {}).textContent : -1, first: rows[0] ? rows[0].textContent.replace(/\s+/g, ' ') : '', other: rows.some(r => /프론트 몫 시험/.test(r.textContent)), ov: document.documentElement.scrollWidth - innerWidth }; });
      const R = {};
      for (const [key, auth, mob] of [['fo', { dept: 'FO' }, false], ['mg', { dept: 'MG', owner: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, false], ['hk', { dept: 'HK', head: true, allowed: ['HK'], homeB: 'main' }, false], ['foPh', { dept: 'FO' }, true]]) {
        const { ctx, page, log } = await boot(b, auth, { mobile: mob });
        if (!mob) await page.setViewportSize({ width: 1440, height: 900 });
        await seed(page);
        if (key === 'mg') { await shut(page); await page.evaluate(() => { const x = document.getElementById('adminBtn'); if (x) x.click(); }); await page.waitForTimeout(500); }
        await shut(page); await go(page, 'center'); await page.waitForTimeout(700); await shut(page);
        const kp = await probe(page);
        await page.locator('.cckpi .kp[data-fxlist="1"]').click(); await page.waitForTimeout(500); await shut(page);
        const a = await after(page);
        if (key === 'fo') { await page.locator('.fxcard .task').first().click(); await page.waitForTimeout(300); a.dlg = await page.evaluate(() => !!document.getElementById('dlg').open); await shut(page);
          await page.click('#langBtn'); await page.waitForTimeout(400); a.en = await after(page);
          await page.locator('.fxcard [data-fxlist="0"]').click(); await page.waitForTimeout(300); a.back = await page.evaluate(() => !document.querySelector('.fxcard') && !!document.querySelector('.lanes, .lanebar')); }
        R[key] = Object.assign({ kp }, a, { err: log.filter(x => /pageerror/.test(x)).slice(0, 2) });
        await ctx.close();
      }
      const ok = x => x.kp === 3 && x.card && x.n === 3 && x.head === 3 && /하자 시험 긴급/.test(x.first) && !x.other && x.ov <= 0 && !x.err.length;
      rec('㉔ 「열린 하자 n」 → 정확히 그 n건(긴급 먼저 · 하자 아닌 업무 빠짐) — 프론트 · 관리 · 키핑 부서장 · 휴대폰 390, 넘침 0',
        ok(R.fo) && ok(R.mg) && ok(R.hk) && ok(R.foPh), JSON.stringify(R));
      rec('㉔ 줄 누르면 업무 창 · 영어 화면도 같은 n건 · [처리 대기 전체 보기] 1번 = 원래 처리 대기',
        R.fo.dlg && R.fo.en && R.fo.en.n === 3 && R.fo.en.ov <= 0 && R.fo.back, JSON.stringify({ dlg: R.fo.dlg, en: R.fo.en, back: R.fo.back }));
    }
    { // ⑳ 2026-12-20 대표 지적: 채팅 칸 잘림 · 짧음 · 보낸 사람 — 칸이 화면 남은 높이를 다 씀(입력 줄 처음 화면에 보임 · 글 목록 하한) · 「같이」 배치도 칸도 같은 높이(칸 안에서 밀기) · 내 글에도 보낸 사람 줄
      const R = {};
      for (const [w, h, min] of [[1440, 900, 560], [1280, 800, 460]]) {   // Ops 2026-12-20 하한
        const { ctx, page, log } = await boot(b, { dept: 'FO', uid: 'u-fo1', name: '시험프론트' });
        await page.setViewportSize({ width: w, height: h });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        await page.evaluate(() => { const c = document.getElementById('conn'); if (c) { c.hidden = true; c.style.display = 'none'; } window.scrollTo(0, 0); dispatchEvent(new Event('resize')); }); await page.waitForTimeout(300);
        R[w] = await page.evaluate(() => { const f = document.getElementById('chatFeed'), i = document.getElementById('chatIn'), v = document.querySelector('.ccwrap>#view'), fr = f.getBoundingClientRect(), ir = i.getBoundingClientRect();
          const who = [...f.querySelectorAll('.chmsg')].map(m => { const x = m.querySelector('.who'); return (m.classList.contains('me') ? 'me:' : '') + (x && x.getBoundingClientRect().height > 0 ? 'Y' : 'N'); });
          return { spill: [...f.querySelectorAll('.chmsg')].filter(m => m.getBoundingClientRect().right > fr.right + 0.5).length, feedH: Math.round(fr.height), inBot: Math.round(ir.bottom), vh: innerHeight, viewOv: getComputedStyle(v).overflowY, viewMax: getComputedStyle(v).maxHeight, who: who.join(','), meName: (f.querySelector('.chmsg.me .who') || {}).textContent || '' }; });
        R[w].ok = R[w].feedH >= min && R[w].spill === 0 && R[w].inBot <= R[w].vh && R[w].viewOv === 'auto' && R[w].viewMax !== 'none' && /me:Y/.test(R[w].who) && !/N/.test(R[w].who) && /프론트/.test(R[w].meName) && /시험프론트/.test(R[w].meName);
        R[w].err = log.filter(x => /pageerror/.test(x)).slice(0, 2); await ctx.close();
      }
      { const { ctx, page } = await boot(b, { dept: 'FO', uid: 'u-fo1', name: '시험프론트' }, { mobile: true });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        await page.evaluate(() => { const c = document.getElementById('conn'); if (c) { c.hidden = true; c.style.display = 'none'; } dispatchEvent(new Event('resize')); }); await page.waitForTimeout(300);
        R.ph = await page.evaluate(() => { const i = document.getElementById('chatIn').getBoundingClientRect(), f = document.getElementById('chatFeed'), fr = f.getBoundingClientRect(), k = document.querySelector('.cckpi'), p = document.getElementById('chatPane'); return { inBot: Math.round(i.bottom), vh: innerHeight, ov: document.documentElement.scrollWidth - innerWidth, chatFirst: !!k && p.getBoundingClientRect().top < k.getBoundingClientRect().top, feedVis: Math.round(Math.min(i.top, innerHeight) - fr.top), spill: [...f.querySelectorAll('.chmsg')].filter(m => m.getBoundingClientRect().right > fr.right + 0.5).length }; });
        R.ph.ok = R.ph.inBot <= R.ph.vh && R.ph.ov <= 0 && R.ph.chatFirst && R.ph.spill === 0 && R.ph.feedVis >= 150; await ctx.close(); }
      rec('⑳ 채팅 칸: PC 입력 줄이 처음 화면에 보임 · 글 목록 1440 ≥ 560 · 1280 ≥ 460px · 「같이」 배치도 칸 안에서 밀기 · 내 글에도 [아이콘] 부서 · 이름 · 카드 넘침 0 / 휴대폰 [대화] = 채팅이 KPI 위 · 처음 화면 글 목록 ≥ 150px · 입력 줄 늘 보임 · 넘침 0 · 오류 0',
        R[1440].ok && R[1280].ok && R.ph.ok && !R[1440].err.length && !R[1280].err.length, JSON.stringify(R)); }
    { // ㉑ 2026-12-20 결정 382 = 가: 커맨드 센터 「금일 입실」 탭 = 「오늘 입실」 목록(284) 그대로 — 같은 [입실](0054 ci) · [노쇼] · 판에 바로 반영 · 키핑은 탭 없음
      const D = '2026-12-02';
      { const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' }, { old: true });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        const t0 = await page.evaluate(() => [...document.querySelectorAll('#chatTabs [data-chtab]')].map(b => b.dataset.chtab + ':' + ((b.querySelector('.num') || {}).textContent || '0')));
        await page.click('#chatTabs [data-chtab="arr"]'); await page.waitForTimeout(400);
        const a = await page.evaluate(() => { const P = document.getElementById('chatTabP'), c = P && P.querySelector('.arrcc');
          return { x: document.getElementById('chatPane').classList.contains('tab-x'), h: c ? c.querySelector('#arrHc').textContent.replace(/\s+/g, ' ') : '', rows: c ? c.querySelectorAll(':scope > .arrlist > .arr-r').length : -1, id: (c ? [...c.querySelectorAll(':scope > .arrlist [data-cido="1"]')].map(b => b.dataset.id).find(id => document.querySelector(`.fpw.cc .fpc[data-room="${id}"]`)) : '') || '', ids: document.querySelectorAll('#arrH').length + '/' + document.querySelectorAll('#arrHc').length, more: !!(c && c.querySelector('details.arrmore [data-arrmiss]')), wf: !!(c && c.querySelector('#arrWfc')) }; });
        const n0 = +((t0.find(x => x.startsWith('arr:')) || 'arr:0').split(':')[1]);
        rec('㉑ 프론트: 채팅 탭 두 번째 = 「금일 입실 n」 · 누르면 오늘 입실 줄(남은 n줄 · [입실]) · 윙스 파일 · [목록에 없는 손님] 그대로(더 보기 안) · 겹치는 id 없음', t0[0].startsWith('chat') && t0[1] && t0[1].startsWith('arr:') && n0 > 0 && a.x && /금일 입실/.test(a.h) && a.rows === n0 && !!a.id && a.more && a.wf && a.ids === '0/1', JSON.stringify({ t0, a }));
        await page.click(`#chatTabP .arrcc [data-cido="1"][data-id="${a.id}"]`); await page.waitForTimeout(900);
        const r = await page.evaluate(([D, id]) => { const doc = (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}, P = document.getElementById('chatTabP'), c = P && P.querySelector('.arrcc'), cell = document.querySelector(`.fpw.cc .fpc[data-room="${id}"]`);
          return { ci: !!(doc.ci && doc.ci.at), still: (document.querySelector('#chatTabs [aria-selected="true"]') || { dataset: {} }).dataset.chtab, n: +(((document.querySelector('#chatTabs [data-chtab="arr"] .num') || {}).textContent) || 0), done: c ? [...c.querySelectorAll('.arrdone [data-cido="0"]')].map(b => b.dataset.id) : [], cell: cell ? cell.textContent.replace(/\s+/g, ' ') : '(칸 없음)' }; }, [D, a.id]);
        rec('㉑ [입실] 1번 → roomSvc ci 기록(기존 경로) · 탭 그대로 · 남은 수 1 줄어듦 · 줄이 「처리함」 · 배치도 그 방 = 입실 완료', r.ci && r.still === 'arr' && r.n === n0 - 1 && r.done.includes(a.id) && /입실 완료/.test(r.cell), JSON.stringify(r));
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-arr.png' });
        await page.click('#chatTabP .arrcc details.arrdone summary'); await page.waitForTimeout(150);
        await page.click(`#chatTabP .arrcc .arrdone [data-cido="0"][data-id="${a.id}"]`); await page.waitForTimeout(900);
        const u = await page.evaluate(([D, id]) => ({ ci: !!(((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}).ci), n: +(((document.querySelector('#chatTabs [data-chtab="arr"] .num') || {}).textContent) || 0) }), [D, a.id]);
        rec('㉑ [입실 취소]로 되돌림 → 남은 수 원래대로', !u.ci && u.n === n0, JSON.stringify(u));
        rec('㉑ 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
        await ctx.close(); }
      { const { ctx, page } = await boot(b, { dept: 'HK', name: '시험메이드' });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        const t = await page.evaluate(() => [...document.querySelectorAll('#chatTabs [data-chtab]')].map(b => b.dataset.chtab));
        rec('㉑ 키핑: 「금일 입실」 탭 없음(프론트 · 관리 · OWNER만)', !t.includes('arr'), JSON.stringify(t)); await ctx.close(); }
      { const { ctx, page } = await boot(b, { dept: 'FO', name: '시험프론트' }, { mobile: true });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        await page.click('#chatTabs [data-chtab="arr"]'); await page.waitForTimeout(400);
        const m = await page.evaluate(() => { const c = document.querySelector('#chatTabP .arrcc'), R = c ? [...c.querySelectorAll('.arr-r')] : [];
          const sp = R.filter(r => { const b = r.getBoundingClientRect(); return [...r.querySelectorAll('*')].some(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > b.right + 1 || x.left < b.left - 1); }); }).length;
          const small = c ? [...c.querySelectorAll('.arr-act .btn')].filter(b => b.getBoundingClientRect().height < 44).length : -1;
          return { rows: R.length, ov: document.documentElement.scrollWidth - innerWidth, sp, small }; });
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-arr-phone.png' });
        rec('㉑ 휴대폰 390: 「금일 입실」 줄 · 넘침 0 · [입실] · [노쇼] 44px 이상', m.rows > 0 && m.ov <= 0 && m.sp === 0 && m.small === 0, JSON.stringify(m)); await ctx.close(); }
    }
    { // ㉓ 2026-12-21 대표 지시(원문 "자동기록 칸이 상단 자리를 침범함 교정 필요"): [자동 기록 n] · 열린 서랍이 탭 줄 · 거르기 칩과 겹침 0, 탭이 잘리지 않음(밀어 보면 다 닿음)
      const meas = page => page.evaluate(() => {
        const r = e => e && e.getBoundingClientRect(), ov = (a, c) => a && c && a.width && c.width ? Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)) : 0;
        const T = r(document.getElementById('chatTabs')), ab = document.querySelector('#chatPane [data-chautot]'), A = r(ab), tabs = [...document.querySelectorAll('#chatTabs [data-chtab]')], chips = [...document.querySelectorAll('#chatChips button')].filter(x => x.offsetWidth), dr = document.getElementById('chatAuto'), D = dr && !dr.hidden ? r(dr) : null;
        const sc = document.getElementById('chatTabs');
        const vis = t => { const x = r(t); return { left: Math.max(x.left, T.left), right: Math.min(x.right, T.right), top: x.top, bottom: x.bottom, width: Math.max(0, Math.min(x.right, T.right) - Math.max(x.left, T.left)) }; };   // 탭 줄 안에서 실제로 보이는 부분(밀어 보는 줄이라 밖은 잘려 안 보임)
        return { btn: !!(A && A.width), hit: tabs.filter(t => ov(A, vis(t)) > 0).map(t => t.textContent.trim()).concat(chips.filter(c => ov(A, r(c)) > 0).map(c => 'chip:' + c.textContent.trim())),
          drawer: D ? tabs.filter(t => ov(D, vis(t)) > 0).map(t => t.textContent.trim()).concat(chips.filter(c => ov(D, r(c)) > 0).map(c => 'chip:' + c.textContent.trim())) : [], reach: tabs.every(t => t.offsetWidth > 0) && sc.scrollWidth - sc.clientWidth <= sc.scrollWidth, cut: tabs.filter(t => { const x = r(t); return x.left < T.left - 1 && sc.scrollLeft === 0; }).length, ov: document.documentElement.scrollWidth - innerWidth };
      });
      const R = {};
      for (const [k, vp] of [['1280', { width: 1280, height: 800 }], ['1440', { width: 1440, height: 900 }], ['1920', { width: 1920, height: 1080 }], ['390', null]]) {
        const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' }, { mobile: !vp });
        if (vp) await page.setViewportSize(vp);
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        if (!vp) await page.evaluate(() => { const b = [...document.querySelectorAll('[data-ccmode]')].find(x => /대화/.test(x.textContent)); b && b.click(); }); await page.waitForTimeout(300);
        const c0 = await meas(page);
        await page.click('#chatPane [data-chautot]'); await page.waitForTimeout(300);
        const c1 = await meas(page);
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/center-autobtn-' + k + '.png' });
        R[k] = { c0, c1, err: log.filter(x => /pageerror/.test(x)).length };
        await ctx.close();
      }
      rec('㉓ [자동 기록 n] · 열린 자동 기록 서랍 = 채팅 탭 · 거르기 칩과 겹침 0 · 탭 전부 닿음 · 넘침 0(PC 1280 · 1440 · 1920 · 휴대폰 390, 닫힘 · 열림)',
        Object.values(R).every(x => x.c0.btn && !x.c0.hit.length && !x.c1.hit.length && !x.c1.drawer.length && x.c0.reach && !x.c0.cut && x.c0.ov <= 0 && x.c1.ov <= 0 && !x.err), JSON.stringify(R));
    }
    { // ㉒ 2026-12-21 대표 지시(Ops 11기 전달 "금일 입실 호수로 검색 가능하게 하거나 성함으로 검색 가능하게") — 화면에 받은 목록 안에서만 거름
      const D = '2026-12-02';
      const run = async (canName, mobile) => {
        const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' }, { mobile: !!mobile });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        await page.click('#chatTabs [data-chtab="arr"]'); await page.waitForTimeout(400);
        const ids = await page.evaluate(() => [...document.querySelectorAll('#chatTabP .arrcc [data-cido="1"]')].map(b => b.dataset.id));
        await page.evaluate(([ids, D, canName]) => { const G = OPS.Guest; G.off = () => false; G.can = () => canName;
          const rows = ids.slice(0, 2).map((id, i) => ({ room: id, ci: D, out: '2026-12-04', state: 'in', name: i ? '김시험' : 'Kim Minsu', nights: 2, platform: '가짜' }));
          G.recon = () => ({ full: canName, rows }); window.__calls.length = 0; }, [ids, D, canName]);
        await page.click('#chatTabs [data-chtab="chat"]'); await page.waitForTimeout(150); await page.click('#chatTabs [data-chtab="arr"]'); await page.waitForTimeout(400);
        const st = () => page.evaluate(() => { const c = document.querySelector('#chatTabP .arrcc'), R = [...c.querySelectorAll('.arr-r[data-arrno]')];
          return { all: R.length, vis: R.filter(r => !r.hidden && r.offsetParent).length, msg: (document.getElementById('arrQn') || {}).textContent || '', ph: (document.getElementById('arrQ') || {}).placeholder || '', x: !((c.querySelector('[data-arrqx]') || { hidden: true }).hidden) }; });
        const typ = async v => { await page.fill('#arrQ', ''); if (v) await page.type('#arrQ', v); await page.waitForTimeout(150); return st(); };
        const no0 = await page.evaluate(id => { const r = document.querySelector(`#chatTabP .arr-r[data-arrno] [data-id="${id}"]`); return r ? r.closest('.arr-r').dataset.arrno : ''; }, ids[0]);
        const s0 = await st(), part = no0.slice(0, 2), want = await page.evaluate(p => [...document.querySelectorAll('#chatTabP .arr-r[data-arrno]')].filter(r => r.dataset.arrno.includes(p)).length, part);
        const sNo = await typ(part), sNm = await typ('minsu'), sKo = await typ('김시'), sNone = await typ('zzz');
        await page.click('#chatTabP [data-arrqx]'); await page.waitForTimeout(150); const sClr = await st();
        const foc = await page.evaluate(() => document.activeElement && document.activeElement.id);
        const h = await page.evaluate(() => { const i = document.getElementById('arrQ'), x = document.querySelector('#chatTabP [data-arrqx]'); return { i: i.getBoundingClientRect().height, ov: document.documentElement.scrollWidth - innerWidth }; });
        const srv = await page.evaluate(() => window.__calls.filter(c => /guest_search|guest_recon/.test(c[0])).length);
        await ctx.close();
        return { s0, part, want, sNo, sNm, sKo, sNone, sClr, foc, h, srv, err: log.filter(x => /pageerror/.test(x)).slice(0, 1) };
      };
      const a = await run(true);
      rec('㉒ 프론트(성함 보는 계정): 찾기 칸 「호수 · 성함으로 찾기」 · 호수 일부 → 그 호수 줄만 · 영문 성함 일부(대소문자 무시) · 한글 성함 일부 → 1줄 · 맞는 것 없음 → "에 맞는 오늘 입실 없음" · × 1번 → 전부 · 칸에 커서 · 서버 다시 안 부름 · 오류 0',
        /성함/.test(a.s0.ph) && a.s0.vis === a.s0.all && a.sNo.vis === a.want && a.want < a.s0.all && a.sNm.vis === 1 && a.sKo.vis === 1 && a.sNone.vis === 0 && /zzz」에 맞는 오늘 입실 없음/.test(a.sNone.msg) && a.sNone.x && a.sClr.vis === a.s0.all && !a.sClr.x && !a.sClr.msg && a.foc === 'arrQ' && a.srv === 0 && !a.err.length, JSON.stringify(a));
      const n = await run(false);
      rec('㉒ 성함 못 보는 계정: 칸 「호수로 찾기」 · 성함으로는 안 걸림(0줄) · 호수로는 걸림', /^호수로 찾기$/.test(n.s0.ph) && n.sNm.vis === 0 && n.sKo.vis === 0 && n.sNo.vis === n.want && !n.err.length, JSON.stringify({ ph: n.s0.ph, nm: n.sNm.vis, ko: n.sKo.vis, no: n.sNo.vis, want: n.want }));
      for (const dept of ['HK', 'FM']) { const { ctx, page } = await boot(b, { dept, name: '시험' + dept });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        const t = await page.evaluate(() => ({ tab: !!document.querySelector('#chatTabs [data-chtab="arr"]'), find: !!document.getElementById('arrQ') }));
        rec(`㉒ ${dept === 'HK' ? '키핑' : '시설'} 계정: 「금일 입실」 탭 · 찾기 칸 없음(프론트 · 관리 · OWNER만, 대표 확인 "금일 입실란은 프론트만")`, !t.tab && !t.find, JSON.stringify(t)); await ctx.close(); }
      const m = await run(true, true);
      rec('㉒ 휴대폰 390: 찾기 칸 44px 이상 · 넘침 0 · 성함 일부로 1줄', m.h.i >= 44 && m.h.ov <= 0 && m.sNm.vis === 1 && !m.err.length, JSON.stringify({ h: m.h, nm: m.sNm.vis }));
    }
    { const { ctx, page, log } = await boot(b, { dept: 'FO' }, { mobile: true, old: true });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const m = await page.evaluate(() => ({ modes: [...document.querySelectorAll('[data-ccmode]')].map(b => b.textContent).join('|'), ov: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('[data-ccmode], #chatSend')].filter(e => e.getBoundingClientRect().height < 43.5).length }));
      rec('⑥ 휴대폰: [대화 | 배치도](결정 367) · 넘침 0 · 단추 44', m.modes === '대화|배치도' && m.ov <= 0 && m.small === 0, JSON.stringify(m));
      await page.click('[data-ccmode="map"]'); await page.waitForTimeout(400);
      const p = await page.evaluate(() => ({ rows: document.querySelectorAll('.fpw.cc .fph').length, ov: document.documentElement.scrollWidth - innerWidth }));
      rec('⑥ 휴대폰 [배치도]: 층 줄 · 넘침 0', p.rows > 0 && p.ov <= 0, JSON.stringify(p));
      { const o = await OOO(page, true); rec('㉕ 휴대폰 [배치도] 펼친 층: 판매 중지 방 = 「판매 중지」 칸 · 넘침 없음', !!o.ok, JSON.stringify(o)); }
      rec('오류 없음(휴대폰)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'HK', uid: 'u-hm', name: '시험하우스맨', homeB: 'main' }, { mobile: true });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page); const W = {};
      for (const t of ['todo', 'alert', 'chat']) { await page.click(`#chatTabs [data-chtab="${t}"]`); await page.waitForTimeout(250); W[t] = await page.evaluate(() => Math.round(document.getElementById('chatPane').getBoundingClientRect().width)); }
      rec('⑥ 휴대폰 키핑: 「오늘 업무」 · 「알림」에서도 채팅 칸이 화면 폭 그대로(반쪽으로 줄지 않음)', W.todo >= 340 && W.alert >= 340 && W.chat >= 340, JSON.stringify(W)); await ctx.close(); }
    // ㉔ 2026-12-21 시험 운영 리허설 R2: 「같이」 배치도가 처음 여는 동 = 담당 동 → 근무 동 → 이 기기에서 지난번 고른 동(할 일 많은 신관이 아니라)
    for (const old of [false, true]) { const T = old ? '기존 배치 ' : '새 배치 ', pick = async (auth, pre) => { const seed = async page => {
        await page.evaluate(async pre => { const g = window.__guardRole; window.__guardRole = 'FO'; if (pre) localStorage.setItem('opsFrameUi:ccB', pre); const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), R = Object.entries((P.main || {}).rooms || {}).filter(([k]) => k.startsWith('annex-')).map(x => ({ no: x[0].split('-')[1] })).slice(0, 3); if (R.length < 3) throw new Error('신관 방 없음 — 일감 0건이면 이 시험은 뜻이 없음');
          for (const r of R) await OPS.Core.createTask({ kind: 'issue', title: '센터 R2 ' + r.no, room: r.no, building: 'annex', toDept: 'FM', priority: '일반' }, { name: 'qa', uid: '', role: 'FO' }); window.__guardRole = g; }, pre || ''); };
        const { ctx, page } = await boot(b, auth, { old, pre: seed });
        await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
        const on = await page.evaluate(() => { const c = [...document.querySelectorAll('#view .chips [data-ccfloor]')].find(x => x.getAttribute('aria-pressed') === 'true'); return c ? c.dataset.ccfloor.split('|')[0] : ''; });
        let after = '';
        if (!pre && !auth.homeB) { await page.evaluate(() => { const c = [...document.querySelectorAll('#view .chips [data-ccfloor]')].find(x => x.dataset.ccfloor.startsWith('main|')); if (c) c.click(); }); await page.waitForTimeout(300); after = await page.evaluate(() => localStorage.getItem('opsFrameUi:ccB')); }
        await ctx.close(); return { on, after }; };
      const k = await pick({ dept: 'HK', head: true, allowed: ['HK'], homeB: 'main', name: '시험키핑장' });
      const f = await pick({ dept: 'FO', name: '시험프론트' }, 'main');
      const n = await pick({ dept: 'FO', name: '시험프론트' });
      rec(T + '㉔ R2: 담당 동 본관 키핑 부서장 = 본관으로 열림 · 지난번 본관 고른 기기 = 본관 · 기억 없으면 할 일 많은 동 · 동 칩을 누르면 이 기기에 기억', k.on === 'main' && f.on === 'main' && n.on === 'annex' && n.after === 'main', JSON.stringify({ k, f, n })); }
    // ㉔-2 2026-12-22 2차 리허설 R2: 고른 동이 없어 할 일 많은 동(신관)으로 열린 뒤, 본관 할 일이 더 많아져도(채팅 · 업무) 보던 동이 저절로 바뀌지 않음
    for (const old of [false, true]) { const mk = (page, bld, n, tag) => page.evaluate(async ([bld, n, tag]) => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), R = Object.keys((P.main || {}).rooms || {}).filter(k => k.startsWith(bld + '-')).map(k => ({ no: k.split('-')[1] })).slice(0, n); if (R.length < n) throw new Error(bld + ' 방 부족');
        for (const r of R) await OPS.Core.createTask({ kind: 'issue', title: '센터 R2b ' + tag + r.no, room: r.no, building: bld, toDept: 'FM', priority: '일반' }, { name: 'qa', uid: '', role: 'FO' }); }, [bld, n, tag]);
      const { ctx, page } = await boot(b, { dept: 'FO', name: '시험프론트' }, { old, pre: page => mk(page, 'annex', 3, 'a') }); await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      const onB = () => page.evaluate(() => { const c = [...document.querySelectorAll('#view .chips [data-ccfloor]')].find(x => x.getAttribute('aria-pressed') === 'true'); return c ? c.dataset.ccfloor.split('|')[0] : ''; });
      const b0 = await onB(); await mk(page, 'main', 8, 'm'); await page.waitForTimeout(900); const b1 = await onB();
      rec((old ? '기존 배치 ' : '새 배치 ') + '㉔-2 R2: 처음 연 동(할 일 많은 신관)은 본관 할 일이 늘어도 그대로 — 저절로 동이 바뀌지 않음', b0 === 'annex' && b1 === 'annex', JSON.stringify({ b0, b1 }));
      await ctx.close(); }
    // ㉕ R4: 하우스맨 「불출 대기 n」 칩 → 커맨드 센터 「오늘 업무」(할 단추가 있는 곳). 전에는 운영판 거르기(단추 없음)
    { const { ctx, page, log } = await boot(b, { dept: 'HK', allowed: ['HK'], name: '시험하우스맨', title: '하우스맨', homeB: 'main' });
      await page.evaluate(async () => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), r = Object.values((P.main || {}).rooms || {})[0];
        await OPS.Store.add('deliveries', { date: OPS.ymd(Date.now()), roomId: 'main-' + r.no, b: 'main', building: '본관', no: r.no, items: [{ k: 'water', n: 2 }], method: 'door', at: Date.now(), by: 'qa', role: 'FO', propertyId: OPS.CTX.propertyId }); });
      await page.waitForTimeout(500); await shut(page); await go(page, 'board'); await page.waitForTimeout(500); await shut(page);
      const chip = await page.evaluate(() => { const c = [...document.querySelectorAll('[data-gotab]')].find(e => /불출 대기/.test(e.textContent) && e.getBoundingClientRect().width > 0); if (!c) return null; const o = { tab: c.dataset.gotab, ct: c.dataset.ctabgo || '' }; c.click(); return o; });
      await page.waitForTimeout(700);
      const r4 = await page.evaluate(() => ({ tab: (document.querySelector('#tabs [aria-selected="true"]') || {}).dataset ? document.querySelector('#tabs [aria-selected="true"]').dataset.tab : '', ctab: (document.querySelector('[data-chtab][aria-selected="true"]') || {}).dataset ? document.querySelector('[data-chtab][aria-selected="true"]').dataset.chtab : '', btns: document.querySelectorAll('#chatTabP button').length }));
      rec('㉕ R4: 「불출 대기」 칩 → 커맨드 센터 「오늘 업무」 탭(단추 있음)', chip && chip.tab === 'center' && chip.ct === 'todo' && r4.ctab === 'todo' && r4.btns > 0, JSON.stringify({ chip, r4 }));
      rec('㉕ 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close(); }
  } finally { await b.close(); }
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
