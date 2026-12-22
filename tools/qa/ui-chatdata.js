// 업무 채팅 데이터 층(web/chat-data.js) — 브라우저 없이 가짜 서버로 시험한다(DB 규칙 0074 ~ 0078 · js/chatparse.js)
//   ① 보내기: 규칙 해석을 실어 보냄 · 규칙이 못 잡은 글은 해석 없이(서버가 AI 판단) · 대화(chat) · 호수 없음(need)은 실음
//   ② 해석 → 기록 만들기: 불출 = OPS.Desk.request(품목 · 할 일 나눔 · 방법) · 하자 = OPS.Core.createTask(onceId chat-글) · 분실물 = OPS.Desk.addLost → chat_link
//   ③ 이미 연결된 글은 다시 안 만듦 · 공용 계정은 만들지 않음 · 권한 거절은 한국어 이유 그대로
//   ④ 0074 없음 = on false
//   ⑤ 이미 한 불출(결정 331 = 가): 기록 만들기 → 바로 완료(글 쓴 사람) → 그다음 연결(완료가 먼저) · 되돌리기 = 그 기록 「취소」
const fs = require('fs'), path = require('path');
const ROOT = process.env.S && fs.existsSync(path.join(process.env.S, 'site/js')) ? path.resolve(fs.realpathSync(path.join(process.env.S, 'site/js')), '..') : path.resolve(__dirname, '..', '..');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
globalThis.OPS = {};
require(path.join(ROOT, 'js/chatparse.js'));
require(path.join(ROOT, 'web/chat-data.js'));
const OPS = globalThis.OPS, D = OPS.ChatData;
const calls = [], rows = new Map(); let nid = 100, denyDeliv = false, noTable = false;
OPS.Desk = { ITEMS: [{ id: 'water' }, { id: 'big' }], TASKS: [{ id: 'swap' }],
  async request(input, actor) { calls.push(['request', input, actor]); if (denyDeliv) throw new Error('불출 요청은 프론트만 보낼 수 있습니다'); return { id: 'dl' + (++nid) }; },
  async done(d, actor) { calls.push(['done', d.id, actor]); return true; },
  async cancel(d, actor) { calls.push(['cancel', d.id, actor]); return true; },
  async addLost(input, actor) { calls.push(['addLost', input, actor]); return { id: 'lf' + (++nid) }; } };
OPS.Store = { async get(col, id) { return { id, roomId: 'main-1713' }; } };
OPS.Core = { async createTask(input, actor) { calls.push(['createTask', input, actor]); return { id: 'tk' + (++nid) }; } };
OPS.Auth = { kind: 'personal', uid: 'u-me', name: '시험프론트', dept: 'FO', homeB: '' };
const q = tbl => { const st = { f: [] }; const api = { select() { return api; }, order() { return api; }, limit() { return api; }, lt() { return api; }, gt() { return api; }, gte() { return api; }, is() { return api; },
  eq(c, v) { st.f.push([c, v]); return api; },
  maybeSingle: async () => { if (tbl === 'chat_msgs') { const id = (st.f.find(x => x[0] === 'id') || [])[1]; return { data: rows.get(id) || null }; } if (tbl === 'ops_docs') return { data: { data: { rooms: { 'main-1713': {}, 'main-1207': {}, 'annex-1405': {} } } } }; return { data: null }; },
  then(res) { if (noTable && tbl === 'chat_msgs') return Promise.resolve({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_msgs'" } }).then(res); return Promise.resolve({ data: tbl === 'chat_dict' ? [{ phrase: '마실 거', kind: 'deliv', item: 'water' }] : [], error: null }).then(res); } }; return api; };
OPS.SB = { from: q, async rpc(fn, a) { calls.push([fn, JSON.parse(JSON.stringify(a))]);
  if (fn === 'chat_send') { const id = ++nid; rows.set(id, { id, body: a.p_body, ref_id: null }); return { data: { id, dup: false }, error: null }; }
  if (fn === 'chat_link') { const r = rows.get(a.p_id); r.ref_id = a.p_ref; r.ref_col = a.p_col; return { data: { id: a.p_id }, error: null }; }
  return { data: null, error: null }; } };
(async () => {
  await D.loadRooms(); await D.loadDict();
  const last = fn => calls.filter(c => c[0] === fn).pop();
  // ①
  let r = await D.send('1713 생수 3병 수건 교체 문고리');
  const s1 = last('chat_send')[1];
  rec('① 불출 글: 해석 실음(품목 · 방법)', s1.p_parse && s1.p_parse.kind === 'deliv' && s1.p_parse.rid === 'main-1713' && s1.p_parse.how === 'hang', JSON.stringify(s1.p_parse));
  const rq = last('request');
  rec('② 불출 기록: 품목 · 할 일 나눔 · 방법 · 보낸 사람 → chat_link', rq && rq[1].items.water === 3 && rq[1].tasks.swap === true && rq[1].method === 'hang' && rq[1].no === '1713' && rq[2].uid === 'u-me'
      && r.made && r.made.col === 'deliveries' && last('chat_link')[1].p_ref === r.made.id, JSON.stringify(rq && rq[1]));
  await D.send('1203 그거 좀'); const s2 = last('chat_send')[1];
  await D.send('감사합니다'); const s3 = last('chat_send')[1];
  await D.send('생수 2병 부탁'); const s4 = last('chat_send')[1];
  await D.send('1713 마실 거 좀'); const s5 = last('chat_send')[1];
  rec('① 못 잡은 글 = 해석 없음(서버가 AI 판단) · 대화 · 호수 없음 실음 · 추가 사전 씀', s2.p_parse === null && s3.p_parse.kind === 'chat' && s4.p_parse.need === 'room' && s5.p_parse.kind === 'deliv', [JSON.stringify(s2.p_parse), s3.p_parse.kind, s4.p_parse.need, s5.p_parse.kind].join(' / '));
  r = await D.send('1405 세면대 물 안 내려가요 긴급'); const ct = last('createTask');
  rec('② 하자 → 시설 업무(onceId · 긴급 · 동) → 연결', ct && ct[1].toDept === 'FM' && ct[1].onceId === 'chat-' + r.id && ct[1].priority === '긴급' && ct[1].building === 'annex' && r.made.col === 'tasks', JSON.stringify(ct && ct[1]));
  r = await D.send('1207 충전기 두고 감'); const al = last('addLost');
  rec('② 분실물 → 분실물 기록 → 연결', al && al[1].roomId === 'main-1207' && r.made.col === 'lostFound', JSON.stringify(al && al[1]));
  // ③
  const n0 = calls.filter(c => c[0] === 'createTask').length;
  const again = await D.make(r.id, '1207 충전기 두고 감', { kind: 'lost', rid: 'main-1207' });
  rec('③ 이미 연결된 글은 다시 안 만듦', again.already === true && calls.filter(c => c[0] === 'addLost').length === 1 && calls.filter(c => c[0] === 'createTask').length === n0, JSON.stringify(again));
  denyDeliv = true; r = await D.send('1713 생수 1병'); denyDeliv = false;
  rec('③ 권한 거절 = 한국어 이유 그대로 · 글은 보내짐', r.id && !r.made && r.err === '불출 요청은 프론트만 보낼 수 있습니다', r.err);
  OPS.Auth = { kind: 'legacy', uid: 'u-pin', dept: 'FO' };
  let err = ''; try { await D.make(999, 'x', { kind: 'deliv', rid: 'main-1713', items: [] }); } catch (e) { err = e.message; }
  rec('③ 공용 계정은 기록을 만들지 않음', /개인 계정/.test(err), err);
  // ⑤ 이미 한 불출(331)
  { denyDeliv = false; OPS.Auth = { kind: 'personal', uid: 'u-me', name: '시험프론트', dept: 'FO', homeB: '' }; const i0 = calls.length;
    const r5 = await D.send('1713 생수 3병 넣어 뒀어요');
    const seq = calls.slice(i0).map(c => c[0]).filter(x => ['request', 'done', 'chat_link'].includes(x)).join('>');
    const dn = calls.slice(i0).find(c => c[0] === 'done');
    rec('⑤ 이미 한 불출: request > done > chat_link · 완료 = 글 쓴 사람 · made.done', seq === 'request>done>chat_link' && dn && dn[2].uid === 'u-me' && r5.made && r5.made.done === true && r5.parse.done === true, seq + ' ' + JSON.stringify(r5.made));
    const i1 = calls.length; const r6 = await D.send('1713 생수 3병 부탁해요');
    rec('⑤ 요청 말투는 완료 안 함', r6.made && !r6.made.done && !calls.slice(i1).some(c => c[0] === 'done'), JSON.stringify(r6.made));
    await D.undoDoneDeliv(r5.id); const cn = calls.filter(c => c[0] === 'cancel').pop();
    rec('⑤ 되돌리기 = 그 불출 기록 「취소」(글 쓴 사람)', cn && cn[1] === r5.made.id && cn[2].uid === 'u-me', JSON.stringify(cn)); }
  // ⑥ 2026-12-22 리허설 B4: 확인 필요(need)인 한 건 글은 기록을 바로 만들지 않음(결정 411 "수건 셋" = 바스 3 + 「확인 필요」) — 여러 건 글과 같은 규칙
  { const i0 = calls.length; const r7 = await D.send('본관 1713 수건 셋'); const s7 = last('chat_send')[1];
    rec('⑥ B4 "1713 수건 셋" = 해석 실음(바스 3 · need check) · 불출 기록 0 · 연결 0', s7.p_parse && s7.p_parse.kind === 'deliv' && s7.p_parse.need === 'check' && !calls.slice(i0).some(c => c[0] === 'request' || c[0] === 'chat_link') && !r7.made, JSON.stringify({ p: s7.p_parse, made: r7.made }));
    const i1 = calls.length; const r8 = await D.send('본관 1713 수건 2셋');
    rec('⑥ B4 "1713 수건 2셋"(확인 필요 아님) = 지금처럼 바로 불출(바스 2 + 페이스 2)', r8.made && r8.made.col === 'deliveries' && calls.slice(i1).some(c => c[0] === 'request'), JSON.stringify(r8.made)); }
  // ⑦ 2026-12-22 큰 수("생수 100병 → 1병"으로 기록되던 것): 불출 0 · 서버로 틀린 수(1 · 99)를 안 보냄 · 실제 수는 화면이 다시 읽음 · 사람이 눌러도 줄여 만들지 않음
  { const i0 = calls.length, body = '1713호 생수 100병이요', r9 = await D.send(body), s9 = last('chat_send')[1].p_parse, w = D.badQty(s9, body);
    let e9 = ''; try { await D.make(r9.id, body, s9); } catch (e) { e9 = e.message; }
    let ea = ''; try { await D.make(r9.id, 'x', { kind: 'deliv', rid: 'main-1713', room: '1713', items: [{ id: 'water', qty: 1000 }] }); } catch (e) { ea = e.message; }
    rec('⑦ "생수 100병" = need check · 품목 비움 · 불출 0 · 실제 수 100 · 눌러도 안 만듦(규칙 · AI)', s9.need === 'check' && !s9.items.length && !('qx' in s9) && !r9.made && w && w[0].n === 100 && /99까지/.test(e9) && /99까지/.test(ea) && !calls.slice(i0).some(c => c[0] === 'request'), JSON.stringify({ s9, w, e9 }));
    const i1 = calls.length, b2 = '1713 생수 100병, 1207 생수 2병', r10 = await D.send(b2), s10 = last('chat_send')[1].p_parse, rq2 = calls.slice(i1).filter(c => c[0] === 'request');
    rec('⑦ 여러 건: 큰 수인 건만 안 만들고 나머지는 만듦', s10.list[0].need === 'check' && !s10.list[0].items.length && rq2.length === 1 && rq2[0][1].no === '1207' && rq2[0][1].items.water === 2 && D.badQty(s10.list[0], b2, 0)[0].n === 100 && !D.badQty(s10.list[1], b2, 1), JSON.stringify(s10.list)); }
  // ④
  noTable = true; let on = null; try { await D.latest(); } catch (e) { on = D.on; }
  rec('④ 0074 없음 = on false', on === false, String(on));
  const f = R.filter(x => !x).length;
  console.log(f ? `ui-chatdata: ${f}개 실패` : `ui-chatdata: ALL PASS (${R.length})`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
