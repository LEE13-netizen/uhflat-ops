// 한 글에 요청 여러 개(2026-12-19 대표 결정 350 = 가, DB 규칙 0088) — js/chatparse.js parseMany · web/chat-data.js · web/chat.js
//   ① 보내기 전 미리보기 = "이 글에서 3건: 1203 불출 · 1507 불출 · 1810 시설"
//   ② 보내면 해석 kind multi(조각 글 없음) · 건마다 기록(불출 2 · 시설 업무 1) · chat_link 3번(p_idx 0 · 1 · 2)
//   ③ 결과 줄 = 건마다 상태 · 한 건 [취소] → 그 기록만 「취소」, 다른 건 그대로
//   ④ 한 건 글은 지금과 같음(p_idx 없이 연결)
//   ④-2 결정 387 = 가(2026-12-21): 한 건 글 결과 줄에도 [취소] — 글 쓴 본인 · 접수/진행 중만 → 그 불출 「취소」 · 남의 한 건 글(일반 직원)은 단추 없음
//   ⑤ 같은 방 · 같은 품목 · 같은 수 열린 불출이 있으면 연결(결정 354) · 수가 다르거나 "더"면 새로(472)
//   ⑥ 남이 먼저 올린 불출에 연결된 건의 [취소]: 프론트는 확인 창에 올린 사람을 보고 취소(결정 489 = 가), 키핑 일반 직원은 취소하지 않음 · 이름 = 기록의 by
//   ⑪ 대표 결정 618 = 가(2026-12-30): 못 알아본 글의 호수가 두 동에 다 있으면 [시설로] · [분실물로] 뒤 [본관 | 신관]을 먼저 고른다 — 고르기 전에는 아무것도 저장하지 않음 · 한 동에만 있는 호수는 지금처럼 1번
//   서버는 화면 안 가짜(0088 규칙 요약) — 실제 권한 · 거절은 tools/qa/sql/0088-work-chat-multi-local-test.sql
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
        if (fn === 'chat_parse_edit') { const r = window.__rows.find(x => x.id === args.p_id); r.parse = JSON.parse(JSON.stringify(args.p_parse)); if (window.__cap) (r.parse.list || [r.parse]).forEach(q => (q.items || []).forEach(x => { x.qty = Math.min(x.qty, window.__cap); })); return { data: r.parse, error: null }; }   // 서버처럼 저장한 해석을 돌려줌. __cap = 99 → 0097 전 서버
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
  await page.evaluate(async () => { await window.OPS_CHAT.mount(); OPS.Chat.all(true); });   /* 588: 모든 글을 「자세히」로 — 평소 모양은 ui-chat-quiet */
  await page.waitForTimeout(500);
  return { ctx, page, log };
}
async function withLinks(page) {
  await page.evaluate(() => {
    window.__links = [];
    const r0 = OPS.SB.rpc.bind(OPS.SB), f0 = OPS.SB.from.bind(OPS.SB);
    const st = (col, id) => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:' + col) || '{}')[id] || {};
      return col === 'deliveries' ? (d.cancel ? 'cancel' : d.done ? 'done' : d.go ? 'doing' : 'open') : col === 'tasks' ? (d.status === '취소' ? 'cancel' : /완료/.test(d.status || '') ? 'done' : 'open') : (d.seen ? 'done' : 'open'); };
    OPS.SB.rpc = async (fn, args) => {
      if (fn === 'chat_link' && args.p_idx != null) { window.__calls.push([fn, JSON.parse(JSON.stringify(args))]); window.__links.push({ msg_id: args.p_id, idx: args.p_idx, col: args.p_col, ref: args.p_ref }); return { data: { id: args.p_id, idx: args.p_idx, already: false }, error: null }; }
      if (fn === 'chat_ref_status') { const a = await r0(fn, args); return { data: (a.data || []).concat(window.__links.filter(l => args.p_ids.includes(l.msg_id)).map(l => ({ id: l.msg_id, idx: l.idx, col: l.col, ref: l.ref, state: st(l.col, l.ref), gone: false }))), error: null }; }
      return r0(fn, args);
    };
    OPS.SB.from = tbl => {
      if (tbl !== 'chat_links') return f0(tbl);
      const f = []; const api = { select() { return api; }, eq(c, v) { f.push(r => r[c] === v); return api; }, maybeSingle() { return Promise.resolve({ data: window.__links.find(r => f.every(g => g(r))) || null, error: null }); } };
      return api;
    };
  });
}
(async () => {
  const b = await chromium.launch();
  try {
    const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' });
    await withLinks(page); await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
    const rid = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return K.filter(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1])).slice(0, 3); });
    const [a, c, d] = rid.map(r => r.split('-')[1]);
    const text = `${a} 생수 2병, ${c} 수건 3장, ${d} 에어컨 안 돼요`;
    await page.fill('#chatIn', ''); await page.type('#chatIn', text); await page.waitForTimeout(250);
    const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
    rec('① 미리보기 = 이 글에서 3건 · 호수 · 종류', pv.includes(`이 글에서 3건: ${a} 불출 · ${c} 불출 · ${d} 시설`), pv);
    await page.click('#chatSend'); await page.waitForTimeout(1500);
    const s = await page.evaluate(([rid]) => ({ send: window.__calls.filter(x => x[0] === 'chat_send').slice(-1)[0][1], links: window.__calls.filter(x => x[0] === 'chat_link').map(x => x[1]),
      deliv: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(x => rid.slice(0, 2).includes(x.roomId)).length,
      task: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(x => x.roomId === rid[2]).length }), [rid]);
    const p = s.send.p_parse;
    rec('② 해석 multi 3건(조각 글 안 보냄) · 불출 2 · 시설 업무 1 · 연결 3번(p_idx 0 · 1 · 2)', p && p.kind === 'multi' && p.list.length === 3 && !JSON.stringify(p).includes('frag') && !JSON.stringify(p).includes('에어컨')
      && s.deliv === 2 && s.task === 1 && s.links.map(l => l.p_idx + ':' + l.p_col).join() === '0:deliveries,1:deliveries,2:tasks', JSON.stringify({ kinds: p && p.list.map(x => x.kind), deliv: s.deliv, task: s.task, links: s.links.map(l => l.p_idx + ':' + l.p_col) }));
    await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500);
    const r1 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chmulti')]; const x = L[L.length - 1]; return x ? { t: x.textContent, li: x.querySelectorAll('li').length, cx: x.querySelectorAll('[data-chcx]').length } : null; });
    rec('③ 결과 줄 = 이 글에서 3건 · 건마다 접수 · 건마다 [취소]', r1 && /이 글에서 3건/.test(r1.t) && r1.li === 3 && (r1.t.match(/접수/g) || []).length === 3 && r1.cx === 3, JSON.stringify(r1));
    // 2026-12-23 재검수 A15: 「진행 중」 = 글 수가 아니라 업무 수(한 글 3건 = 3). 커맨드 센터 칸(embed)에 붙였을 때만 숫자가 있음
    { const k = await page.evaluate(() => { const h = document.createElement('div'); h.style.width = '700px'; document.body.appendChild(h); OPS.Chat.attach(h); const t = OPS.Chat.kpi("all"); OPS.Chat.detach(); h.remove(); if (OPS.Chat.open) OPS.Chat.open(); return t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); }); await page.waitForTimeout(300);
      rec('③ 「진행 중」 숫자 = 업무 3건(글 1개)', /진행 중 3 /.test(k), k); }
    await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chmulti')]; L[L.length - 1].querySelectorAll('[data-chcx]')[1].click(); }); await page.waitForTimeout(800);
    const r2 = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chmulti')]; const x = L[L.length - 1]; return [...x.querySelectorAll('li')].map(l => (l.querySelector('b') || {}).textContent); });
    rec('③ 둘째 건 [취소] → 그 기록만 취소 · 나머지 접수 그대로', r2.join() === '접수,취소,접수', JSON.stringify(r2));
    // ④ 한 건 글은 지금과 같음
    await page.fill('#chatIn', ''); await page.type('#chatIn', `${a} 생수 1병`); await page.click('#chatSend'); await page.waitForTimeout(900);
    const one = await page.evaluate(() => ({ send: window.__calls.filter(x => x[0] === 'chat_send').slice(-1)[0][1].p_parse, link: window.__calls.filter(x => x[0] === 'chat_link').slice(-1)[0][1] }));
    rec('④ 한 건 글 = 지금 모양(kind deliv · p_idx 없음)', one.send.kind === 'deliv' && one.link.p_idx === undefined && one.link.p_col === 'deliveries', JSON.stringify(one));
    // ④-2 결정 387 = 가: 한 건 글 결과 줄 [취소] — ⑤가 쓰는 위 불출은 그대로 두고 다른 방(시설 업무만 있는 방)에 새 한 건
    { const dn = rid[2].split('-')[1];
      const send1 = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(900);
        await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500);
        return page.evaluate(() => window.__calls.filter(x => x[0] === 'chat_link').slice(-1)[0][1]); };
      const res = id => page.evaluate(id => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`); const r = m && m.querySelector('.chres'); return r ? { t: r.textContent, cx: !!r.querySelector(`[data-chcx="${id}"]`) } : null; }, id);
      const l1 = await send1(`${dn} 생수 1병`), b1 = await res(l1.p_id);
      rec('④-2 한 건 글 결과 줄 = 접수 · [취소] 있음(결정 387)', b1 && /접수/.test(b1.t) && b1.cx, JSON.stringify(b1));
      await page.click(`#chatPane .chmsg[data-cid="${l1.p_id}"] [data-chcx="${l1.p_id}"]`); await page.waitForTimeout(800);
      const b2 = await page.evaluate(([id, ref]) => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`); return { cancel: !!(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')[ref] || {}).cancel, t: (m.querySelector('.chres') || {}).textContent || '', cx: !!m.querySelector('[data-chcx]'), msg: document.getElementById('chatPane').textContent }; }, [l1.p_id, l1.p_ref]);
      rec('④-2 [취소] 1번 → 그 불출 「취소」 · 결과 줄 취소 · 단추 사라짐 · 안내 한 줄', b2.cancel && /취소/.test(b2.t) && !b2.cx && /건 취소 — 처리 대기 · 현황판에서도 빠집니다/.test(b2.msg), JSON.stringify({ cancel: b2.cancel, t: b2.t, cx: b2.cx }));
      // 남의 한 건 글(일반 직원 = 부서장 아님): 같은 화면에서 계정만 다른 사람으로 보면 접수여도 [취소] 없음
      const l2 = await send1(`${dn} 수건 1장`);
      await page.evaluate(() => { window.__uid0 = OPS.Auth.uid; OPS.Auth.uid = 'u-other2'; }); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500);
      const b3 = await res(l2.p_id); await page.evaluate(() => { OPS.Auth.dept = 'HK'; }); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500); const b3h = await res(l2.p_id);
      await page.evaluate(() => { OPS.Auth.uid = window.__uid0; OPS.Auth.dept = 'FO'; }); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400);
      rec('④-2 남의 불출 글 = 프론트는 [취소] 있음(결정 489 = 가) · 키핑 일반 직원은 없음(387)', b3 && /접수/.test(b3.t) && b3.cx && b3h && /접수/.test(b3h.t) && !b3h.cx, JSON.stringify([b3, b3h])); }
    // ④-3 재검수 A5: 여러 건 글에서 두 동 같은 호수인 건 → 그 건만 [본관 | 신관] → 고른 동 불출 · 그 건에 연결
    { const n2 = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); const k = K.filter(k => /^main-/.test(k) && K.includes('annex-' + k.split('-')[1]))[2]; return k && k.split('-')[1]; });
      await page.fill('#chatIn', ''); await page.type('#chatIn', `${c} 옷걸이 2개, ${n2} 다리미 1개`); await page.click('#chatSend'); await page.waitForTimeout(1300);
      const bt = page.locator('#chatPane .chmulti [data-chbld$="|1|annex"]').last(), has = await bt.count(); if (has) { await bt.click(); await page.waitForTimeout(1000); }
      const x = await page.evaluate(n => ({ d: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(v => v.no === n).map(v => v.roomId), l: window.__calls.filter(q => q[0] === 'chat_link').slice(-1)[0][1] }), n2);
      rec('④-3 여러 건 글의 두 동 같은 호수 건 → [신관] 1번 → 신관 불출 · 그 건(p_idx 1)에 연결', has === 1 && x.d.join() === 'annex-' + n2 && x.l.p_idx === 1, JSON.stringify(x)); }
    // ④-4 재검수 A18: 기록 저장 실패 = 그 글(그 건) 결과 줄에 까닭 + 단추, 다른 안내가 떠도 남음 → 다시 누르면 기록 1개
    { const d3 = rid[2].split('-')[1], n = col => page.evaluate(c => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).length, col);
      const breakIt = (o, f, msg) => page.evaluate(([o, f, msg]) => { const T = o === 'rpc' ? OPS.SB : OPS[o], g = T[o === 'rpc' ? 'rpc' : f], k = o === 'rpc' ? 'rpc' : f; T[k] = async (...a) => { if (o === 'rpc' && a[0] !== f) return g.apply(T, a); T[k] = g; if (o === 'rpc') return { data: null, error: { code: 'XX000', message: 'net' } }; throw new Error(msg); }; }, [o, f, msg]);
      const put = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(1200); return page.evaluate(() => window.__rows[window.__rows.length - 1].id); };
      const line = id => page.evaluate(id => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`), r = m && m.querySelector('.chres'); return r ? { t: r.textContent, need: !!m.querySelector('.chneed'), b: [...r.querySelectorAll('button')].map(x => x.textContent) } : null; }, id);
      const hit = async (id, sel) => { await page.click(`#chatPane .chmsg[data-cid="${id}"] ${sel}`); await page.waitForTimeout(900); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400); };
      let n0 = await n('deliveries'); await breakIt('Desk', 'request', '불출 요청은 프론트만 보낼 수 있습니다.');
      const i1 = await put(`${d3} 다리미 1개`); await page.evaluate(id => { window.__need = [{ id, why: 'unlinked', rooms: [], kind: 'deliv' }]; }, i1); await put('네 확인했습니다'); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400);
      const x1 = await line(i1), m1 = await n('deliveries'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/chat-fail.png' });
      await hit(i1, '[data-chfix$="|make"]'); const y1 = await line(i1);
      rec('④-4 한 건 저장 실패 = 결과 줄에 "기록 안 됨 — 까닭 [다시 만들기]"(다음 글을 보내도 남음 · 확인 필요 줄 겹침 없음) → 1번에 기록', x1 && /기록 안 됨 — 불출 요청은 프론트만 보낼 수 있습니다/.test(x1.t) && x1.b.join() === '다시 만들기' && !x1.need && m1 === n0 && y1 && /접수/.test(y1.t) && !/안 됨/.test(y1.t) && (await n('deliveries')) === n0 + 1, JSON.stringify({ x1, y1 }));
      await page.evaluate(() => { window.__need = []; });
      n0 = await n('deliveries'); await breakIt('Desk', 'request', '저장 자리가 없습니다'); const i2 = await put(`${c} 각티슈 1개, ${d3} 세제 2개`), x2 = await line(i2), m2 = await n('deliveries');
      await hit(i2, '[data-chmk]'); const y2 = await line(i2);
      rec('④-4 여러 건 = 실패한 그 건에만 까닭 · 나머지는 만들어짐 → [다시 만들기] 뒤 둘 다 접수', x2 && (x2.t.match(/기록 안 됨/g) || []).length === 1 && /저장 자리가 없습니다/.test(x2.t) && m2 === n0 + 1 && y2 && (y2.t.match(/접수/g) || []).length === 2 && (await n('deliveries')) === n0 + 2, JSON.stringify({ x2, y2 }));
      n0 = await n('lostFound'); await breakIt('rpc', 'chat_link'); const i3 = await put(`${d3} 분실물 우산 발견`), x3 = await line(i3), m3 = await n('lostFound');
      await hit(i3, '[data-chfix$="|make"]'); const y3 = await line(i3);
      rec('④-4 기록은 됐는데 연결만 실패 → [다시 만들기]는 그 기록에 연결만(분실물 두 번 안 생김)', x3 && /연결하지 못했습니다/.test(x3.t) && m3 === n0 + 1 && (await n('lostFound')) === n0 + 1 && y3 && !/안 됨/.test(y3.t), JSON.stringify({ x3, y3, n0, m3 }));
      await breakIt('Svc', 'request', '저장하지 못했습니다'); const i4 = await put(`${c} 재실 11~15`), x4 = await line(i4);
      const btn4 = x4 && x4.b.length; if (btn4) await hit(i4, '[data-chcput]'); const y4 = await line(i4);
      rec('④-4 청소 요청 저장 실패 = "청소표에 못 넣음 — 까닭 [다시 넣기]" → 1번에 넣음', x4 && /청소표에 못 넣음 — 저장하지 못했습니다/.test(x4.t) && x4.b.join() === '다시 넣기' && y4 && /청소표에 넣음/.test(y4.t), JSON.stringify({ x4, y4 })); }
    // ④-5 재검수 N6(2026-12-23): 일부만 기록된 글 = 「이 부분은 기록 안 됨: 슬리퍼」 + [불출로 · 시설로 · 그냥 대화] · 통째로 못 알아본 글도 AI를 기다리지 않고 바로
    { const n1 = rid[2].split('-')[1], docs = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')));
      const put = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.waitForTimeout(200); const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent); await page.click('#chatSend'); await page.waitForTimeout(1200); return { pv, id: await page.evaluate(() => window.__rows[window.__rows.length - 1].id) }; };
      const line = id => page.evaluate(id => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`); return { t: m.textContent, b: [...m.querySelectorAll('[data-chleft]')].map(x => x.textContent).join(), p: window.__rows.find(r => r.id === id).parse }; }, id);
      const hit = async (id, k) => { await page.click(`#chatPane .chmsg[data-cid="${id}"] [data-chleft$="|${k}"]`); await page.waitForTimeout(900); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500); };
      const c0 = (await docs()).length, m1 = await put(`${n1} 수건 두 장이랑 슬리퍼 부탁드려요`), l1 = await line(m1.id), c1 = (await docs()).length;
      if (process.env.SHOT) await page.locator(`#chatPane .chmsg[data-cid="${m1.id}"]`).screenshot({ path: process.env.SHOT + '/chat-left.png' });
      await hit(m1.id, 'deliv'); const l2 = await line(m1.id), D2 = await docs();
      rec('④-5 "수건 두 장이랑 슬리퍼" = 수건 불출 + 「이 부분은 기록 안 됨: 슬리퍼」 → [불출로] 1번에 슬리퍼 불출(그 건에 연결)', /이 부분은 기록 안 됨: 슬리퍼/.test(m1.pv) && /이 부분은 기록 안 됨: 슬리퍼/.test(l1.t) && l1.b === '불출로,시설로,그냥 대화' && c1 === c0 + 1 && D2.length === c0 + 2 && D2.some(d => d.other === '슬리퍼') && !/기록 안 됨/.test(l2.t) && !('left' in l1.p.list[1]) && !('frag' in l1.p.list[1]), JSON.stringify({ m1, l1, l2: l2.t, c0, c1, n: D2.length }));
      const m3 = await put(`${n1} 세제 하나 주시고 우산 빌려달래요`); await hit(m3.id, 'none'); const l3 = await line(m3.id);
      rec('④-5 [그냥 대화] = 기록 없이 둠(다른 건은 그대로)', !/기록 안 됨/.test(l3.t) && /기록 없이 둠/.test(l3.t) && /세제/.test(l3.t) && !l3.b, l3.t);
      const m4 = await put(`${n1} 우산 빌려달래요`), l4 = await line(m4.id), c4 = (await docs()).length; await hit(m4.id, 'deliv'); const D5 = await docs(), l5 = await line(m4.id);
      rec('④-5 통째로 못 알아본 글 = 서버로는 해석 없이(AI 몫) · 화면은 바로 확인 필요 → [불출로]', l4.p == null && /확인 필요 · 이 부분은 기록 안 됨: 우산 빌려달래요/.test(l4.t) && D5.length === c4 + 1 && D5.some(d => d.other === '우산 빌려달래요') && !/기록 안 됨/.test(l5.t), JSON.stringify({ l4, l5: l5.t }));
      await page.evaluate(id => { const r = window.__rows.find(x => x.id === id); r.parse = null; r.parse_src = null; r.ref_id = null; r.ref_col = null; r.uid = 'other-user'; }, m4.id); }
    // ④-6 AI 답이 3분 넘게 없는 글(호수 있음)은 규칙이 이름을 못 짚어도 「확인 필요」에 남음 · "입실 완료"처럼 알리는 글 · 방금 쓴 글은 아님
    { const x = await page.evaluate(async no => { const mk = (id, body, min) => { const r = { id, at: new Date(Date.now() - min * 60e3).toISOString(), uid: 'u-x', name: '다른직원', dept: 'HK', kind: 'user', body, rooms: ['main-' + no], bld: 'main', parse: null, parse_src: null, ref_id: null, photos: [], mention_uids: [], mention_depts: [] }; window.__rows.push(r); window.__ch.h.INSERT({ new: Object.assign({}, r) }); };
        const m0 = Math.max(...window.__rows.map(r => +r.id)); mk(m0 + 1, no + ' 어쩌고저쩌고', 5); mk(m0 + 2, no + ' 입실 완료했습니다', 5); mk(m0 + 3, no + ' 어쩌고저쩌고', 0); await OPS.Chat.refresh(); await new Promise(r => setTimeout(r, 600));
        return [1, 2, 3].map(i => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${m0 + i}"]`), n = m && m.querySelector('.chneed'); return m ? (n ? n.textContent : '') : '없음'; }); }, rid[2].split('-')[1]);
      rec('④-6 AI가 멈춰도 「확인 필요」에 남음(3분 뒤) · 알리는 글 · 방금 쓴 글은 아님', /아직 해석하지 못함/.test(x[0]) && x[1] === '' && x[2] === '', JSON.stringify(x)); }
    // ④-7 재검수 D1: 글에 쓴 동에 없는 호수 = 기록 0 + "신관에 ○호가 없습니다" · AI 결과를 채우는 길(fillRid)도 · 긴급은 결과 줄에 표시
    { const x = await page.evaluate(async () => { const D = OPS.ChatData, R0 = D.rooms, no = R0.filter(r => /^main-/.test(r)).map(r => r.split('-')[1]).find(n => !R0.includes('annex-' + n)) || null; const n = no || '1206'; if (!no) D.rooms = R0.filter(r => r !== 'annex-' + n).concat(['main-' + n]);
        const f = D.fillRid({ kind: 'defect', room: n }, '신관 ' + n + ' aircon broken'), g = D.fillRid({ kind: 'defect', room: n }, n + ' aircon broken'), h = D.fillRid({ kind: 'defect', room: n, rid: 'main-' + n }, '신관 ' + n + ' aircon broken'); window.__R0 = R0; return { n, f: f.rid || '', g: g.rid || '', h: h.rid || '' }; });
      const cnt = () => page.evaluate(() => ['deliveries', 'tasks', 'lostFound'].map(c => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).length).join()), c0 = await cnt();
      await page.fill('#chatIn', ''); await page.type('#chatIn', `신관 ${x.n} 수건 2장`); await page.waitForTimeout(200); const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent); await page.click('#chatSend'); await page.waitForTimeout(1000);
      const t = await page.evaluate(() => { const r = window.__rows[window.__rows.length - 1], m = document.querySelector(`#chatPane .chmsg[data-cid="${r.id}"]`); return m.textContent; }), c1 = await cnt(); await page.evaluate(() => { OPS.ChatData.rooms = window.__R0; });
      rec('④-7 D1 "신관 ' + x.n + '"(본관에만 있음) = 기록 0 · 없는 호수라고 보임 · AI 결과도 다른 동으로 안 채움', c0 === c1 && new RegExp('신관에 ' + x.n + '호가 없습니다').test(pv) && new RegExp('신관에 ' + x.n + '호가 없습니다').test(t) && x.f === '' && x.h === '' && x.g === 'main-' + x.n, JSON.stringify({ x, pv, t, c0, c1 })); }
    // ④-8 앞 방의 동을 물려받았는데 그 동에 없는 호수(Ops 2026-12-23) = 그 건만 확인 필요 + [본관 ○호로] 1번 → 그때 기록
    { const x = await page.evaluate(() => { const D = OPS.ChatData, R0 = D.rooms.slice(); window.__R0 = D.rooms; const both = R0.filter(r => /^main-/.test(r)).map(r => r.split('-')[1]).filter(n => R0.includes('annex-' + n)); let a = both[0], n = both[1];
        if (!a || !n) { const M = R0.filter(r => /^main-/.test(r)).map(r => r.split('-')[1]); a = M[0]; n = M[1]; D.rooms = R0.concat(['annex-' + a]); } D.rooms = D.rooms.filter(r => r !== 'annex-' + n); return { a, n }; });
      const cnt = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(d => d.roomId)), c0 = await cnt();
      await page.fill('#chatIn', ''); await page.type('#chatIn', `신관 ${x.a} 베개 1개, ${x.n} 베개 3개`); await page.click('#chatSend'); await page.waitForTimeout(1200);
      const c1 = await cnt(), id = await page.evaluate(() => window.__rows[window.__rows.length - 1].id), sel = `#chatPane .chmsg[data-cid="${id}"]`, t1 = await page.evaluate(s => document.querySelector(s).textContent, sel), btn = page.locator(`${sel} [data-chbld]`), nb = await btn.count(), bt = nb ? await btn.first().textContent() : '';
      if (nb) await btn.first().click(); await page.waitForTimeout(1200); const c2 = await cnt(), t2 = await page.evaluate(s => document.querySelector(s).textContent, sel); await page.evaluate(() => { OPS.ChatData.rooms = window.__R0; });
      rec('④-8 물려받은 동에 없는 호수 = 그 건만 멈춤 + [본관 ○호로] 1번이면 그 방에 기록', c1.length === c0.length + 1 && c1.filter(r => r === 'main-' + x.n).length === c0.filter(r => r === 'main-' + x.n).length && new RegExp('신관에 ' + x.n + '호가 없습니다').test(t1) && nb === 1 && bt === '본관 ' + x.n + '호로' && c2.length === c1.length + 1 && c2.filter(r => r === 'main-' + x.n).length === c1.filter(r => r === 'main-' + x.n).length + 1, JSON.stringify({ x, t1, nb, bt, t2, n: [c0.length, c1.length, c2.length] })); }
    // ④-9 "○호 베개 취소요"(Ops 2026-12-23) = 새 기록 없음 + [불출 취소] 1번 → 그 방 열린 불출이 하나일 때만 취소, 둘이면 하지 않고 까닭을 알림
    { const rm = await page.evaluate(() => { const L = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(d => d.roomId); return OPS.ChatData.rooms.filter(r => /^main-/.test(r) && !L.includes(r)).slice(-1)[0]; }), no = rm.split('-')[1];
      const st = () => page.evaluate(r => { const L = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => d.roomId === r); return [L.length, L.filter(d => d.cancel).length]; }, rm);
      const say = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(1000); return page.evaluate(() => window.__rows[window.__rows.length - 1].id); };
      const press = async id => { const b = page.locator(`#chatPane .chmsg[data-cid="${id}"] [data-chcxl]`), n = await b.count(); if (n) { await b.first().click(); await page.waitForTimeout(900); } return { n, msg: await page.evaluate(() => document.getElementById('chatPane').textContent) }; };
      await say(`본관 ${no} 베개 1개`); await say(`본관 ${no} 베개 3개`); const a0 = await st(), i1 = await say(`본관 ${no} 베개 취소요`), a1 = await st(), p1 = await press(i1), a2 = await st();
      await page.evaluate(async r => { const d = (await OPS.Store.all('deliveries')).find(x => x.roomId === r && (x.items || {}).pillow === 3); await OPS.Desk.cancel(d, { name: '시험프론트', uid: 'u-fo', role: 'FO' }); }, rm);
      const i2 = await say(`본관 ${no} 베개 1개 취소해 주세요`), p2 = await press(i2), a3 = await st();
      rec('④-9 "베개 취소요" = 새 기록 없음 · 열린 불출이 둘이면 안내만 · 하나면 [불출 취소]로 취소', a0.join() === '2,0' && a1.join() === '2,0' && p1.n === 1 && a2.join() === '2,0' && /열린 불출이 2건/.test(p1.msg) && p2.n === 1 && a3.join() === '2,2' && /불출을 취소했습니다/.test(p2.msg), JSON.stringify({ a0, a1, a2, a3, n: [p1.n, p2.n], m: (p2.msg.match(/.{0,30}취소.{0,30}/) || [''])[0] })); }
    // ④-10 [불출 취소] 막는 장치(재검수 ① X1~X5): 물건이 여럿 · 그사이 완료 · 다른 사람이 올림 = 취소하지 않고 까닭 · "취소하고 … 주세요" = 두 건 다 보임 · 없으면 [그냥 대화]로 정리
    { const free = await page.evaluate(() => { const L = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(d => d.roomId); return OPS.ChatData.rooms.filter(r => /^main-/.test(r) && !L.includes(r)).slice(-5); }), n = r => r.split('-')[1];
      const mk = (r, items, uid, by) => page.evaluate(([r, items, uid, by]) => OPS.Desk.request({ roomId: r, b: 'main', building: '본관', no: r.split('-')[1], items, method: 'hang' }, { name: by, uid, role: 'FO' }).then(x => x.id), [r, items, uid, by]);
      const doc = id => page.evaluate(id => JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')[id], id), uid = await page.evaluate(() => window.__rows[window.__rows.length - 1].uid);
      const say = async t => { await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(1000); return page.evaluate(() => window.__rows[window.__rows.length - 1].id); };
      const tap = async (id, sel) => { const b = page.locator(`#chatPane .chmsg[data-cid="${id}"] ${sel}`), c = await b.count(); if (c) { await b.first().click(); await page.waitForTimeout(900); } return { c, all: await page.evaluate(() => document.getElementById('chatPane').textContent) }; };
      const x1 = await mk(free[0], { water: 2, big: 3 }, uid, '시험프론트'), r1 = await tap(await say(`본관 ${n(free[0])} 생수 취소요`), '[data-chcxl]'), d1 = await doc(x1);
      rec('④-10 X1 물건이 여럿인 불출 = 취소하지 않고 "바스 타월 3도 같이" 안내', r1.c === 1 && !d1.cancel && /바스 타월 3도 같이 있는 불출/.test(r1.all), JSON.stringify({ c: r1.c, cancel: d1.cancel }));
      const x3 = await mk(free[1], { water: 1 }, 'u-other', '다른직원'); await page.evaluate(() => { window.__c0 = window.confirm; window.__ask = []; window.confirm = t => { window.__ask.push(t); return true; }; });
      const r3 = await tap(await say(`본관 ${n(free[1])} 생수 취소요`), '[data-chcxl]'), d3 = await doc(x3), q3 = await page.evaluate(() => { window.confirm = window.__c0; return window.__ask.join(); });
      const can = await page.evaluate(() => { const o = { uid: 'u-other' }, C = a => OPS.Desk.canCancel(o, a); return [C({ uid: 'x', dept: 'FO' }), C({ uid: 'x', dept: 'HK' }), C({ uid: 'x', dept: 'FM' }), C({ uid: 'u-other', dept: 'HK' }), C({ uid: 'x', dept: 'HK', head: true }), C({ uid: 'x', dept: 'HK', owner: true }), OPS.Desk.canCancel({ uid: 'x', done: {} }, { uid: 'x', dept: 'FO' }), OPS.Desk.canCancel({}, { uid: '', dept: 'HK' })].map(x => x ? 1 : 0).join(''); });
      rec('④-10 X3 · 결정 489 = 가: 프론트는 남의 불출도 취소(확인 창에 올린 사람 · 시각) · 키핑 · 시설 일반 직원은 자기 것만 · 끝난 불출은 안 됨', r3.c === 1 && !!d3.cancel && /다른직원님이 \d\d:\d\d에 올린 불출/.test(q3) && can === '10011100', JSON.stringify({ c: r3.c, cancel: !!d3.cancel, q3, can }));
      const x2 = await mk(free[2], { water: 1 }, uid, '시험프론트'); await page.evaluate(id => { const c0 = window.confirm; window.__undo2 = () => { window.confirm = c0; }; window.confirm = () => { OPS.Store.update('deliveries', id, { done: { at: Date.now(), by: '키핑직원', uid: 'u-hk' } }); return true; }; }, x2);   // 창이 떠 있는 사이 키핑이 완료
      const r2 = await tap(await say(`본관 ${n(free[2])} 생수 취소요`), '[data-chcxl]'), d2 = await doc(x2); await page.evaluate(() => window.__undo2());
      rec('④-10 X2 확인 창이 뜬 사이 완료됨 = 취소가 남지 않고 "이미 키핑직원님이 완료했습니다"', r2.c === 1 && !!d2.done && !d2.cancel && /이미 키핑직원님이 완료했습니다/.test(r2.all), JSON.stringify({ c: r2.c, d2: [!!d2.done, !!d2.cancel] }));
      const i4 = await say(`본관 ${n(free[3])} 생수 취소하고 수건 2장 주세요`), t4 = await page.evaluate(id => document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`).textContent, i4), b4 = await page.locator(`#chatPane .chmsg[data-cid="${i4}"] [data-chcxl]`).count(), k4 = await page.evaluate(r => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries'))).filter(d => d.roomId === r).map(d => JSON.stringify(d.items)).join(), free[3]);
      rec('④-10 X4 "생수 취소하고 수건 2장 주세요" = 수건 불출 + 생수 취소 줄', k4 === '{"big":2}' && b4 === 1 && /생수 취소/.test(t4), JSON.stringify({ k4, b4, t4: t4.slice(0, 200) }));
      const i5 = await say(`본관 ${n(free[4])} 베개 취소요`), r5 = await tap(i5, '[data-chcxl]'), t5 = await page.evaluate(id => document.querySelector(`#chatPane .chmsg[data-cid="${id}"] .chneed`).textContent, i5), z5 = await tap(i5, '[data-chleft$="|none"]'), g5 = await page.locator(`#chatPane .chmsg[data-cid="${i5}"] .chneed`).count();
      rec('④-10 X5 취소할 불출이 없으면 알리고 [그냥 대화]로 치움 · 문구에 동 이름이 섞이지 않음', /취소할 열린 불출이 없습니다/.test(r5.all) && z5.c === 1 && g5 === 0 && /기록 안 됨: 베개 취소요/.test(t5), JSON.stringify({ t5, z: z5.c, g5 }));
      // ④-11 취소할 수 없는 직원(키핑 일반)에게는 [불출 취소]가 처음부터 없음 · 자기가 올린 불출이면 보임
      const y = await page.evaluate(() => { const L = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(d => !d.cancel && !d.done).map(d => d.roomId); return OPS.ChatData.rooms.filter(r => /^main-/.test(r) && !L.includes(r)).slice(0, 2); });
      await mk(y[0], { water: 1 }, 'u-other', '다른직원'); await mk(y[1], { water: 1 }, uid, '시험프론트');
      await page.evaluate(() => { const a = OPS.Auth; window.__a0 = { dept: a.dept, head: a.head, owner: a.owner }; Object.assign(a, { dept: 'HK', head: false, owner: false }); });
      const see = async r => { const id = await say(`본관 ${n(r)} 생수 취소요`); await page.waitForTimeout(400); return page.evaluate(id => { const e = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`); return { b: e.querySelectorAll('[data-chcxl]').length, z: e.querySelectorAll('[data-chleft$="|none"]').length, t: /올린 분이나 프론트 · 부서장이 합니다/.test(e.textContent) }; }, id); };
      const y0 = await see(y[0]), y1 = await see(y[1]); await page.evaluate(() => Object.assign(OPS.Auth, window.__a0));
      rec('④-11 키핑 일반 직원: 남의 불출 = [불출 취소] 없음 + 누가 하는지 한 줄 + [그냥 대화] · 자기 불출 = [불출 취소] 보임', y0.b === 0 && y0.z === 1 && y0.t && y1.b === 1 && !y1.t, JSON.stringify({ y0, y1 })); }
    // ⑤ 결정 354 + 472 = 가(2026-12-23): 같은 방 · 같은 물건 · 같은 수(또는 수를 안 씀) = 연결, 수가 다르거나 "더" = 새 불출. 결과 줄에 어느 쪽인지 + 키핑 줄에 "같은 방 열린 불출 있음"
    { const n = () => page.evaluate(rid => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).filter(x => x.roomId === rid).length, rid[0]);
      const put = async t => { const n0 = await n(); await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.click('#chatSend'); await page.waitForTimeout(900);
        const txt = await page.evaluate(() => document.getElementById('chatPane').textContent); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400);
        return { add: (await n()) - n0, txt, res: await page.evaluate(() => { const m = document.querySelector(`#chatPane .chmsg[data-cid="${window.__rows[window.__rows.length - 1].id}"] .chres`); return m ? m.textContent : ''; }) }; };
      const o1 = await put(`${a} 다리미 1개`), o2 = await put(`${a} 다리미 1개`), o3 = await put(`${a} 다리미 부탁해요`), o4 = await put(`${a} 다리미 2개`), o5 = await put(`${a} 다리미 2개 더`), o6 = await put(`${a} 다리미 1개 수건 3장`);
      const join = x => x.add === 0 && /이미 있는 불출에 연결/.test(x.res) && /이미 시험프론트님이 올린 불출에 연결함/.test(x.txt), fresh = x => x.add === 1 && /새 불출/.test(x.res);
      rec('⑤ 같은 수 · 수를 안 씀 = 연결 · 수가 다름 · "더" · 다른 품목 섞임 = 새 불출(결과 줄에 어느 쪽인지)', fresh(o1) && join(o2) && join(o3) && fresh(o4) && fresh(o5) && fresh(o6), JSON.stringify([o1, o2, o3, o4, o5, o6].map(x => [x.add, x.res])));
      const k = await page.evaluate(rid => { const L = Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(([id, x]) => Object.assign({ id }, x)).filter(x => x.roomId === rid && (x.items || {}).iron).sort((p, q) => p.at - q.at); return L.map(d => OPS.Desk.sameOpen(L, d).map(x => OPS.Desk.line(x)).join('/')); }, rid[0]);
      rec('⑤ 키핑이 볼 겹침 = 먼저 온 열린 불출만(첫 불출은 없음)', k.length === 4 && k[0] === '' && k[1] === '스팀다리미 1' && k[2] === '스팀다리미 1/스팀다리미 2', JSON.stringify(k)); }
    { const { ctx: c2, page: p2 } = await open(b, { role: 'hk' });   // 키핑 화면의 불출 줄
      await p2.evaluate(async () => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}).filter(k => /^main-/.test(k)), who = { name: '프론트직원', uid: 'u-f', role: 'FO' };
        const mk = (r, items) => OPS.Desk.request({ roomId: r, b: 'main', building: '본관', no: r.split('-')[1], items }, who); await mk(K[0], { water: 2 }); await new Promise(r => setTimeout(r, 20)); await mk(K[0], { water: 5 }); await mk(K[0], { iron: 1 }); });
      await p2.waitForTimeout(500); await shut(p2); await go(p2, 'work'); await p2.waitForTimeout(900); await shut(p2);
      const w = await p2.evaluate(() => [...document.querySelectorAll('.srow')].filter(x => /생수|다리미/.test(x.textContent)).map(x => (x.textContent.match(/생수 \d|스팀다리미 \d/) || [''])[0] + (/같은 방 열린 불출 있음\(생수 2\)/.test(x.textContent) ? ' ⚠생수 2' : /같은 방/.test(x.textContent) ? ' ?' : '')));
      if (process.env.SHOT) { await p2.locator('.srow', { hasText: '같은 방 열린 불출' }).first().screenshot({ path: process.env.SHOT + '/deliv-dup.png' }).catch(() => {}); }
      rec('⑤ 키핑 불출 줄 = 나중 불출에만 "같은 방 열린 불출 있음(생수 2)"', w.length >= 3 && w.includes('생수 2') && w.includes('생수 5 ⚠생수 2') && w.includes('스팀다리미 1'), JSON.stringify(w)); await c2.close(); }
    // ⑥ 남이 먼저 올린 불출에 연결된 건의 [취소]: 키핑 일반 직원 = 취소하지 않음(Ops 11 #633 검토 1) · 프론트 = 올린 사람을 보고 취소(결정 489 = 가) · 이름은 실제 기록 칸 by
    { const c = rid[1], cn = c.split('-')[1];
      const other = await page.evaluate(c => OPS.Desk.request({ roomId: c, b: 'main', building: '본관', no: c.split('-')[1], items: { pillow: 1 }, method: 'hang' }, { name: '다른직원', uid: 'u-other', role: 'HK' }).then(x => x.id), c);
      await page.fill('#chatIn', ''); await page.type('#chatIn', `${a} 옷걸이 1개, ${cn} 베개 1개`); await page.click('#chatSend'); await page.waitForTimeout(1200);
      const msg = await page.evaluate(() => document.getElementById('chatPane').textContent);
      await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500);
      const clk = () => page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chmulti')]; const b = L[L.length - 1].querySelectorAll('li')[1].querySelector('[data-chcx]'); if (b) b.click(); });
      const seen = () => page.evaluate(id => ({ cancel: !!(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')[id] || {}).cancel, msg: document.getElementById('chatPane').textContent }), other);
      await page.evaluate(() => { window.__c0 = window.confirm; window.__ask = []; window.confirm = t => { window.__ask.push(t); return true; }; OPS.Auth.dept = 'HK'; }); await clk(); await page.waitForTimeout(700); const after = await seen();   // 글 쓴 본인이지만 키핑 일반 직원
      await page.evaluate(() => { OPS.Auth.dept = 'FO'; }); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400); await clk(); await page.waitForTimeout(700); const afterF = await seen(), askF = await page.evaluate(() => { window.confirm = window.__c0; return window.__ask.pop() || ''; });
      rec('⑥ 남이 먼저 올린 불출에 연결 → 이름 "다른직원님이" · 키핑 일반 직원의 [취소]는 그 불출을 취소하지 않음 + 안내 · 프론트는 올린 사람을 보고 취소', /이미 다른직원님이 올린 불출에 연결함/.test(msg) && !after.cancel && afterF.cancel && /다른직원님이 \d\d:\d\d에 올린 불출/.test(askF) && /다른직원님이 먼저 올린 불출에 연결된 것이라/.test(after.msg), JSON.stringify({ cancel: after.cancel, m1: (msg.match(/✓ 이미[^—]*/) || [''])[0], m2: (after.msg.match(/이 건은[^—]*/) || [''])[0] })); }
    // ⑦ 큰 수(2026-12-22 "생수 100병 → 1병"): 미리보기 · 결과 줄에 실제로 읽은 수, 불출 0, [이대로 …] 단추 없음
    { const n = rid[0].split('-')[1], cnt = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).length), c0 = await cnt();
      await page.fill('#chatIn', ''); await page.type('#chatIn', `${n}호 생수 100병이요`); await page.waitForTimeout(250);
      const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
      await page.click('#chatSend'); await page.waitForTimeout(900);
      await page.evaluate(n => { const r = window.__rows[window.__rows.length - 1]; r.rooms = ['main-' + n]; window.__need = [{ id: r.id, why: 'check', rooms: r.rooms, kind: 'deliv' }]; }, n);
      await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(700);
      const x = await page.evaluate(() => { const id = window.__rows[window.__rows.length - 1].id, m = document.querySelector(`#chatPane .chmsg[data-cid="${id}"]`); return { res: (m.querySelector('.chres') || {}).textContent || '', make: !!m.querySelector('[data-chfix$="|make"]') }; });
      const W = /생수 100병 — 99를 넘어 확인 필요 — 보낸 뒤 단추 1번이면 그 수로 기록/, W2 = /생수 100병 맞나요\? 생수 100병 불출/;
      rec('⑦ "생수 100병" = 미리보기 · 결과 줄에 100병 · 불출 안 만들어짐 · [이대로] 없음', W.test(pv) && W2.test(x.res) && !x.make && (await cnt()) === c0, JSON.stringify({ pv, x, c0 }));
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/chat-qty100.png' });
      // 결정 465: 0097 전 서버(99로 줄여 돌려줌) = 기록 0 · 알림 · 해석 원래대로 → 0097 서버 = 1번에 100 그대로
      const ok = async cap => { await page.evaluate(c => { window.__cap = c; }, cap); await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane [data-chqok]')]; L[L.length - 1].click(); }); await page.waitForTimeout(900);
        return page.evaluate(() => { const r = window.__rows[window.__rows.length - 1], d = (JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}'))[r.ref_id] || null, m = document.querySelector(`#chatPane .chmsg[data-cid="${r.id}"]`);
          return { parse: r.parse, d, res: (m.querySelector('.chres') || {}).textContent || '', msg: document.getElementById('chatPane').textContent.match(/서버가 아직[^다]*다/) }; }); };
      const o1 = await ok(99), n1 = await cnt();
      rec('⑦ [생수 100병 불출] · 0097 전 서버 = 기록 0 · 99로 저장 안 함 · 알림', n1 === c0 && !o1.d && o1.parse.need === 'check' && !o1.parse.items.length && !!o1.msg, JSON.stringify(o1));
      const o2 = await ok(0), n2 = await cnt();
      const see = await page.evaluate(d => ({ line: OPS.Desk.line(d), csv: OPS.CsvSets && OPS.CsvSets.delivRows ? OPS.CsvSets.delivRows([d], d.date, d.date)[0].i_water : null }), o2.d);
      rec('⑦ [생수 100병 불출] 1번 = 불출 100 그대로 · 결과 줄 접수 · 키핑 한 줄 "생수 100" · CSV 100', n2 === c0 + 1 && o2.d.items.water === 100 && /생수 100 · 새 불출 · 접수/.test(o2.res) && /생수 100/.test(see.line) && see.csv === 100, JSON.stringify({ o2, see }));
      const big = await page.evaluate(async rid => { try { await OPS.Desk.request({ roomId: rid, b: 'main', no: '1', items: { water: 1000 } }, { name: 'q', uid: 'u', role: 'FO' }); return ''; } catch (e) { return e.message; } }, rid[0]);
      rec('⑦ 불출 저장은 1,000을 줄이지 않고 거절', /999까지/.test(big), big);
      await page.fill('#chatIn', ''); await page.type('#chatIn', `${n} 휴지 1,000개`); await page.click('#chatSend'); await page.waitForTimeout(900); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400);
      const k = await page.evaluate(() => { const r = window.__rows[window.__rows.length - 1], m = document.querySelector(`#chatPane .chmsg[data-cid="${r.id}"]`); return { t: m.querySelector('.chres').textContent, b: !!m.querySelector('[data-chqok]') }; });
      rec('⑦ 1,000 이상 = 단추 없이 확인 필요만', /롤휴지 1,000개 — 99를 넘어 확인 필요/.test(k.t) && !k.b, JSON.stringify(k));
      await page.fill('#chatIn', ''); await page.type('#chatIn', `${n} 옷걸이 120개, ${rid[1].split('-')[1]} 이불 3개`); await page.click('#chatSend'); await page.waitForTimeout(900); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(400);
      const o3 = await page.evaluate(async () => { const L = [...document.querySelectorAll('#chatPane [data-chqok]')], t = L.length && L[L.length - 1].textContent; if (t) L[L.length - 1].click(); await new Promise(r => setTimeout(r, 900)); return { t, q: Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(x => x.items.hanger).filter(x => x === 120) }; });
      rec('⑦ 여러 건 글의 그 건도 단추 1번에 120', /옷걸이 120개 불출/.test(o3.t) && o3.q.length === 1, JSON.stringify(o3));
      await page.evaluate(() => { window.__need = []; }); }
    // ⑧ 쉼표 없이 방이 둘(2026-12-22 — 1204 수건이 1203으로 가던 오류): 방마다 제 물건 · 호수가 나란하면 기록 0 + 두 호수 · 안내
    { const [n1, n2] = rid.map(x => x.split('-')[1]), D = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:deliveries') || '{}')).map(([id, x]) => ({ id, r: x.roomId, i: x.items })));
      const send = async t => { const b0 = (await D()).map(x => x.id); await page.fill('#chatIn', ''); await page.type('#chatIn', t); await page.waitForTimeout(250); const pv = await page.evaluate(() => document.getElementById('chatPrev').textContent);
        await page.click('#chatSend'); await page.waitForTimeout(1200); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500);
        return { pv, made: (await D()).filter(x => !b0.includes(x.id)), res: await page.evaluate(() => { const L = [...document.querySelectorAll('#chatPane .chmulti')]; return (L[L.length - 1] || {}).textContent || ''; }) }; };
      const x = await send(`${n1} 휴지 2개 ${n2} 세제 3개`), of = r => x.made.filter(y => y.r === r).map(y => JSON.stringify(y.i)).join();
      rec('⑧ 쉼표 없는 두 방 = 방마다 제 물건', x.made.length === 2 && of(rid[0]) === '{"roll":2}' && of(rid[1]) === '{"detergent":3}', JSON.stringify(x));
      const y = await send(`${n1} ${n2} 이불 2개`), W = /방마다 따로 적어 다시 보내 주세요/;
      rec('⑧ 호수가 나란한 글 = 불출 0 · 두 호수 모두 + 안내(미리보기 · 결과 줄)', !y.made.length && [y.pv, y.res].every(t => t.includes(n1) && t.includes(n2) && W.test(t)), JSON.stringify(y));
      const y2 = await send(`${n1}, ${n2} 담요 2개`);
      rec('⑧ 쉼표로 나란한 호수도 같음(불출 0 · 두 호수)', !y2.made.length && y2.res.includes(n1) && y2.res.includes(n2) && W.test(y2.res), JSON.stringify(y2));
      const y3 = await send(`${n1},${n2} 옷걸이 7개씩`);
      rec('⑧ "씩" = 방마다 바로 불출(쉼표 붙임)', y3.made.length === 2 && y3.made.every(m => JSON.stringify(m.i) === '{"hanger":7}'), JSON.stringify(y3));
      const y4 = await send(`${n1} 12/31 재실 청소, ${n2} 세제 7개`);
      rec('⑧ 다른 날짜 청소 = 오늘 것만 안내 · 나머지 건은 만듦', y4.made.length === 1 && /오늘 것만 청소표에 넣습니다/.test(y4.res), JSON.stringify(y4));
      // ⑨ 한 방 글에 하자 + 물건 = 시설 업무 1 + 불출 1, 한 마디에 섞였으면 물건은 결과 줄에 "기록 안 만듦"
      const T = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(x => x.kind === 'repair').length), t0 = await T();
      const z = await send(`${n1} 따뜻한 물이 안 나와요 토퍼 1개도 주세요`), t1 = await T();
      rec('⑨ 하자 + 물건 한 글 = 시설 업무 1 · 불출 1(예전에는 물건이 표시 없이 빠짐)', t1 === t0 + 1 && z.made.length === 1 && JSON.stringify(z.made[0].i) === '{"topper":1}' && z.made[0].r === rid[0], JSON.stringify({ z, t0, t1 }));
      const z2 = await send(`${n2} 베개 3개 에어컨 고장`), t2 = await T();
      rec('⑨ 한 마디에 섞인 물건 = 시설 업무는 만들고 물건은 "기록 안 만듦 — 이 건만 따로"', t2 === t1 + 1 && !z2.made.length && /베개 3 · 기록 안 만듦 — 이 건만 따로 적어 다시 보내 주세요/.test(z2.res), JSON.stringify({ z2, t1, t2 }));
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/chat-room2.png' }); }
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/chat-multi.png' });
    rec('오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
    // ⑪ 618: 두 동에 다 있는 호수
    { const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' }); await shut(page); await go(page, 'center'); await page.waitForTimeout(500); await shut(page);
      const no = await page.evaluate(() => { const K = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {}).rooms || {}); return (K.find(k => /^main-/.test(k) && K.includes('annex-' + k.split('-')[1])) || '').split('-')[1]; });
      const put = (body, rooms) => page.evaluate(([body, rooms]) => { const id = Math.max(...window.__rows.map(r => r.id)) + 1; const x = { id, at: new Date().toISOString(), uid: 'u-me', name: '시험프론트', dept: 'FO', kind: 'user', body, rooms, bld: 'common', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: { kind: 'none' }, photos: [], deleted_at: null, ref_col: null, ref_id: null };
        window.__rows.push(x); window.__ch.h.INSERT({ new: x }); window.__need = (window.__need || []).concat({ id, why: 'unknown', rooms }); return OPS.Chat.refresh().then(() => id); }, [body, rooms]);
      const docs = c => page.evaluate(c => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')), c), edits = () => page.evaluate(() => window.__calls.filter(c => c[0] === 'chat_parse_edit').length);
      const press = async v => { const q = page.locator(`#chatFeed [data-chfix="${v}"]`).filter({ visible: true }).first(), n = await q.count(); if (n) { await q.click(); await page.waitForTimeout(700); } return n; };
      const id = await put(no + ' 이거 좀 봐주세요', ['annex-' + no, 'main-' + no]); await page.waitForTimeout(300); const t0 = (await docs('tasks')).length, e0 = await edits();
      await press(id + '|defect'); const ask = await page.evaluate(id => (document.querySelector(`#chatFeed .chmsg[data-cid="${id}"]`) || {}).textContent || '', id);
      rec('⑪ 두 동에 다 있는 호수: [시설로] → "어느 동?" [본관] [신관] · 아직 업무 0 · 서버 저장 0', !!no && /어느 동/.test(ask) && ask.includes('본관 ' + no) && ask.includes('신관 ' + no) && (await docs('tasks')).length === t0 && (await edits()) === e0, JSON.stringify({ no, ask: ask.slice(-90) }));
      await press(id + '|back'); const bk = await page.locator(`#chatFeed [data-chfix="${id}|defect"]`).filter({ visible: true }).count();
      await press(id + '|defect'); const n1 = await press(id + '|defect|main'); await page.waitForTimeout(500); const T = (await docs('tasks')).slice(t0);
      rec('⑪ [취소]로 돌아가고, [본관]을 고르면 본관 시설 업무 1건', bk === 1 && n1 === 1 && T.length === 1 && T[0].roomId === 'main-' + no && T[0].toDept === 'FM', JSON.stringify(T.map(t => [t.roomId, t.toDept])));
      const l0 = (await docs('lostFound')).length, id2 = await put(no + ' 뭐가 있어요', ['annex-' + no, 'main-' + no]); await page.waitForTimeout(300); await press(id2 + '|lost'); await press(id2 + '|lost|annex'); const Lf = (await docs('lostFound')).slice(l0);
      rec('⑪ [분실물로] → [신관]: 신관 분실물 1건', Lf.length === 1 && Lf[0].roomId === 'annex-' + no, JSON.stringify(Lf.map(x => x.roomId)));
      const one = await page.evaluate(() => { const K = Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms); return K.find(k => /^main-/.test(k) && !K.includes('annex-' + k.split('-')[1])); });
      const id3 = await put(one.split('-')[1] + ' 이상해요', [one]); await page.waitForTimeout(300); const t2 = (await docs('tasks')).length; await press(id3 + '|defect'); await page.waitForTimeout(300);
      rec('⑪ 한 동에만 있는 호수는 묻지 않고 1번', (await docs('tasks')).slice(t2).map(t => t.roomId).join() === one, one);
      rec('⑪ 화면 오류 0', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 1).join()); await ctx.close(); }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
