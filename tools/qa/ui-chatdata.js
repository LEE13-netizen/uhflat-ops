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
{ const m = require('fs').readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'), i = m.indexOf('const CARD_RE'), j = m.indexOf('const clean ='); if (i < 0 || j < i) throw new Error('core.js 가림 코드를 못 찾음'); new Function('OPS', m.slice(i, j))(globalThis.OPS); }   // 실제 비번 · 카드 가림(OPS.mask) 그대로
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
  { const p = async t => { await D.send(t); return last('chat_send')[1].p_parse; }, z = [await p('4층 복도에 사람이 쓰러졌어요'), await p('1713 연기 나요'), await p('1405 누수 심해요 긴급'), await p('1713 생수 1병이랑 1207 손님이 다쳤어요')];
    rec('① 사람 안전 종류(sos) 실음 — 호수 없는 글 · 한 건 · 여러 건, 시설 긴급은 없음(0103)', z[0] && z[0].sos === 'person' && z[1].sos === 'fire' && !(z[2] || {}).sos && z[3] && z[3].sos === 'person' && z[3].kind === 'multi', JSON.stringify(z)); }
  r = await D.send('1405 세면대 물 안 내려가요 긴급'); const ct = last('createTask');
  rec('② 하자 → 시설 업무(onceId · 긴급 · 동) → 연결', ct && ct[1].toDept === 'FM' && ct[1].onceId === 'chat-' + r.id && ct[1].priority === '긴급' && ct[1].building === 'annex' && r.made.col === 'tasks', JSON.stringify(ct && ct[1]));
  { const L = '1405 세면대 아래 배관에서 물이 조금씩 새서 바닥이 젖어 있습니다. 손님이 저녁 7시 이후에 방문해 달라고 하셨습니다 긴급'; await D.send(L); const t1 = last('createTask')[1].title;
    await D.send(L + ' ' + '가'.repeat(120)); const t2 = last('createTask')[1].title;
    const T = ['1405 물이 새요 비번: 123456 ' + '나'.repeat(150), '가'.repeat(111) + ' 비번 123456'].map(D.workTitle);
    rec('② 시설 업무 글 = 120자까지(뒤에 붙은 방문 시각도 감) · 넘치면 … · 비번은 자르기 전에 가림(570)', t1 === L && t2.length === 120 && t2.endsWith('…') && T.every(t => t.length <= 120 && !/1234?/.test(t)), JSON.stringify([t1.length, t2.length, T[1].slice(-12)])); }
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
  // ⑧ 청소 요청 저장(2026-12-23 재검수 A4 · A5 · A11): 시각 하나 = 복귀 모름 · "전까지" = 정비 시간대 시작부터 · 시각 없는 요청은 넣어 둔 시간을 덮지 않음 · 지난 시간은 저장 0 · 동 고르기
  { const svc = {}, days = {}, W = [], K = h => Date.parse('2026-12-02T' + h + ':00+09:00'), DAY = '2026-12-02', id = 'main-1207'; let doc = null;
    const g0 = OPS.Store.get; OPS.ymd = () => DAY; OPS.CTX = { stayWin: '10:00~16:00' };
    OPS.Store.get = async (c, k) => c === 'roomSvc' ? (svc[k] || null) : c === 'roomDays' ? (days[k] || null) : g0(c, k);
    OPS.Svc = { sid: (d, r) => d + '__' + r, reqPick: (s, q, at) => { const r = s && s.reply; return !r ? 'sheet' : !q || !(at > 0) ? 'ops' : at > (r.at || 0) ? 'sheet' : 'ops'; },
      async request(d, r, cur, me, o) { const to = o.noRet ? '20:00' : o.to; doc = svc[d + '__' + r] = { reply: Object.assign({ type: 'time', window: o.from + '~' + to, from: o.from, to, kinds: o.kinds, items: o.memo, cm: o.cm, at: K('09:00') }, o.noRet ? { noRet: true } : {}) }; W.push(doc.reply.window); return doc; },
      async replyRefuse(d, r, cur, me, items, cm) { doc = svc[d + '__' + r] = { reply: { type: 'refuse', items, cm } }; W.push('X' + items); return doc; } };
    const say = async (t, h, clear) => { if (clear) { delete svc[DAY + '__' + id]; delete days[DAY]; } D.now = () => K(h || '09:30'); W.length = 0; const r = await D.send(t); return { r, w: W.join(), p: last('chat_send')[1].p_parse }; };
    const a1 = await say('1207 14:00 재실정비', '', true), a2 = await say('1207 청소 15시 전까지', '', true), a3 = await say('1207 재실정비', '', true);
    rec('⑧ A4 "14:00 재실정비" = 14:00~20:00(복귀 모름) · "15시 전까지" = 10:00~15:00 · 시각 없음 = 기본', a1.w === '14:00~20:00' && doc && a2.w === '10:00~15:00' && a3.w === '10:00~16:00' && a3.r.clean.dflt, [a1.w, a2.w, a3.w].join(' / '));
    const b1 = await say('1207 재실 11~13', '', true), b2 = await say('1207 쓰레기 수거 재실정비'); days[DAY] = { requests: { [id]: { from: '12:00', to: '14:00' } }, requestsAt: { [id]: K('09:10') } }; const b3 = await say('1207 재실정비');
    rec('⑧ A4 시각 없는 요청은 넣어 둔 시간 그대로(OPS 11~13 · 더 나중에 바뀐 청소표 12~14)', b1.w === '11:00~13:00' && b2.w === '11:00~13:00' && b2.r.clean.kept && b3.w === '12:00~14:00', [b1.w, b2.w, b3.w].join(' / '));
    { const f1 = await say('1207 재실 11~13', '', true); doc.reply.items = '생수 2 놓기'; const f2 = await say('1207 쓰레기 수거 청소 14~16'), r2 = doc.reply, f3 = await say('1207 청소 안하셔도 돼요'), f4 = await say('1207 재실 11~13');
      rec('⑧ 새 청소 요청 = 먼저 넣은 종류 · 메모에 더함(시간은 새 값) · "안 함" 뒤에는 새로', !f1.r.clean.add && f2.w === '14:00~16:00' && r2.kinds.includes('정비') && r2.kinds.includes('쓰레기 수거') && r2.items === '생수 2 놓기' && f2.r.clean.add && f3.w === 'X' && f4.w === '11:00~13:00' && !doc.reply.items && !f4.r.clean.add, JSON.stringify([r2, doc.reply]));
      const g1 = await say('1207 청소 말고 수건만 2장', '', true), id1 = g1.r.id; await D.applyClean(id1, { kind: 'clean', room: '1207', rid: id, only: 'towel', kinds: [] });
      rec('⑧ "수건만 2장" 장수가 청소표 글에 남음(나중에 누른 [청소표에 넣기]도 · 서버 해석에는 안 보냄)', g1.w.startsWith('X수건만 2장') && W[W.length - 1] === 'X수건만 2장' && !('tq' in g1.p), JSON.stringify([W, g1.p])); }
    { const h1 = await say('1207 청소는 필요없고 쓰레기만 수거', '', true), h2 = await say('1207 수건만 주시고 쓰레기 수거', '', true), h3 = await say('1207 청소 언제 되나요', '', true);
      rec('⑧ N1 "청소는 필요없고 쓰레기만" = 청소 X + 쓰레기 수거 · 수건만 + 쓰레기 · 묻는 글은 저장 0', h1.w === 'X쓰레기 수거' && h1.p.only === 'none' && h1.p.kinds.join() === '쓰레기 수거' && h2.w === 'X수건만 + 쓰레기 수거' && !h3.w && h3.p.kind === 'chat', JSON.stringify([h1.w, h2.w, h3.w])); }
    { // 618: 이미 끝난 방 — 끝난 기록을 지우지 않고 「확인 필요」. 읽은 직후 끝난 방(저장 함수가 거절)도 같은 말
      const pz = { kind: 'clean', room: '1207', rid: id, from: '11:00', to: '13:00', kinds: ['정비'] }, key = DAY + '__' + id, tryIt = async () => { try { await D.applyClean(1, pz); return '저장됨'; } catch (e) { return e.message; } }; D.now = () => K('09:30');
      svc[key] = { done: { at: K('09:00'), by: '가메이' } }; const n0 = W.length, e1 = await tryIt(), e1b = W.length === n0 && !!svc[key].done; delete svc[key]; const rq = OPS.Svc.request; OPS.Svc.request = async () => { const e = new Error('1207호는 이미 청소가 끝났습니다.'); e.finished = { at: 1 }; throw e; }; const e2 = await tryIt(); OPS.Svc.request = async () => { throw new Error('다른 까닭'); }; const e3 = await tryIt(); OPS.Svc.request = rq;
      rec('⑧ 618 이미 끝난 방의 청소 요청 = 「확인 필요」 · 기록 그대로 · 다른 오류 글은 그대로', /^이미 끝난 방 — 확인 필요/.test(e1) && e1b && e1 === e2 && e3 === '다른 까닭', JSON.stringify([e1, e2, e3])); }
    const c1 = await say('1207 오후에 청소'), c2 = await say('1207 재실 11~13', '22:40'), n0 = W.length; let ce = ''; try { await D.applyClean(1, { kind: 'clean', room: '1207', rid: id, from: '11:00', to: '13:00', kinds: ['정비'] }); } catch (e) { ce = e.message; }
    rec('⑧ A4 못 읽은 시각 · A11 22:40의 "11~13" = 저장 0 · 서버에 need check(까닭 칸은 안 보냄) · AI · 늦게 누른 것도 저장 안 함', !c1.w && c1.p.need === 'check' && !c2.w && c2.p.need === 'check' && !('why' in c2.p) && /지난 시간/.test(ce) && W.length === n0 && D.cleanWhy(c2.p, '1207 재실 11~13', K('22:40')) === 'past', JSON.stringify({ c1: c1.w, c2: c2.w, ce }));
    const d1 = await say('1207 청소 안하셔도 돼요', '', true), i0 = calls.length, d2 = await say('1713 생수 필요없대요');
    rec('⑧ A3 "청소 안하셔도 돼요" = 청소 X · "생수 필요없대요" = 불출 0', d1.w === 'X' && !calls.slice(i0).some(c => c[0] === 'request') && d2.p.kind === 'chat', JSON.stringify({ d1: d1.w, d2: d2.p.kind }));
    const R0 = D.rooms; D.rooms = R0.concat(['annex-1207']); const e1 = await say('1207 재실 11~13', '', true), q = await D.pickBld(5, e1.p, 'annex'), ed = last('chat_parse_edit')[1].p_parse;
    await D.pickBld(5, { kind: 'multi', list: [{ kind: 'deliv', room: '1713', rid: 'main-1713', items: [] , frag: '비밀' }, { kind: 'clean', room: '1207', need: 'bld', kinds: [] }] }, 'annex', 1); const em = last('chat_parse_edit')[1].p_parse; D.rooms = R0;
    rec('⑧ A5 두 동 같은 호수 청소: 고르기 전 저장 0(need bld) · 동을 고르면 rid 채움 · 여러 건 글은 그 건만(조각 글 안 보냄)', !e1.w && e1.p.need === 'bld' && q.rid === 'annex-1207' && ed.rid === 'annex-1207' && !ed.need && em.list[1].rid === 'annex-1207' && !em.list[1].need && !JSON.stringify(em).includes('비밀'), JSON.stringify({ e1: e1.p, ed, em }));
    OPS.Store.get = g0; D.now = () => Date.now(); }
  // ④
  noTable = true; let on = null; try { await D.latest(); } catch (e) { on = D.on; }
  rec('④ 0074 없음 = on false', on === false, String(on));
  const f = R.filter(x => !x).length;
  console.log(f ? `ui-chatdata: ${f}개 실패` : `ui-chatdata: ALL PASS (${R.length})`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
