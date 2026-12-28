// 커맨드 센터(2026-12-18 · 결정 295 · 306 · 323 · 324): 채팅 서버(0074)가 있으면 메뉴 맨 위 「커맨드 센터」 · 프론트 첫 화면 · 기록 흐름(로그형 꼬리표) + 배치도
//   ① 0074 전: 메뉴에 커맨드 센터 없음 · 첫 화면 그대로
//   ② 0074 있으면: 메뉴 맨 위 커맨드 센터 · 프론트 첫 화면 = 커맨드 센터 · 「같이」 = 기록 왼쪽 · 배치도 오른쪽(306)
//   ③ 기록 흐름: 해석된 글 꼬리표(불출) · 사람 글만(자동 글은 「자동 기록」 칸, 결정 363) · 쓰던 글이 화면을 다시 그려도 그대로
//   ④ 배치도(결정 349 = 나): 흐린 칸 없음 · 할 일 있는 방 = 운영판 테두리 규칙(315) + 숫자 · 테두리 뜻 한 줄 · 누르면 객실 창 · [현황판 크게] = 모든 층, 할 일 있는 층이 맨 위(324)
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
const { open, chromium, go } = require('./gcommon.js');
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
  opt = opt || {};
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : auth.dept === 'FM' ? 'fm' : 'fo', mobile: !!opt.mobile, time: opt.time||'2026-12-02T10:30:00+09:00', bmode:'plan' });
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
        if (fn==='guest_recon') return {data:{rows:opt.guests||[],full:true,n:(opt.guests||[]).length,lastSync:new Date().toISOString()},error:null}; if (fn==='guest_board') return {data:{rows:opt.board||[]},error:null}; if (fn==='audit_note') return {data:1,error:null};
 if (fn === 'chat_sos_list') return { data: [], error: null }; if (fn === 'chat_read') return { data: args.p_last, error: null };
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
  }, [auth, opt.rows||ROWS, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8772/web/chat.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8772/web/sos.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8772/web/ops-board.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat-en.js', 'web/sos.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8772/' + f });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  }
  await page.evaluate(() => { window.OPS_CHAT.mount(); window.OPS_SOS && window.OPS_SOS.mount(); });
  await page.waitForTimeout(500);
  return { ctx, page, log };
}


module.exports={boot,shut,go,open,chromium};