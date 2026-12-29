// 단추만으로는 드물게 눌리는 업무를 실제 저장 함수로 바로 부른다(그 직원 화면에서 할 수 있는 상태일 때만)
module.exports = async (P, w, O) => {
  const A = P.A, st = A.st, O0 = P.g.OPS, D = O0.Desk, u = P.user, R = w.rand, fo = u.dept === 'FO' || u.dept === 'MG', maid = u.dept === 'HK' && !u.head && !u.title, T = w.today(), act = A.actor();
  if (st.rdate !== T || st.svcDate !== T) return ''; const rooms = w.hotel.rooms.filter(r => !u.homeB || r.b === u.homeB), r = w.pick(rooms), id = r.b + '-' + r.no, rs = A.roomState(id, T), rows = A.svcRows(), x = rows.find(y => y.id === id), ph = A.roomPhase(id, rs, x), L = [];
  const add = (n, k, f) => L.push([n, k, f]), blank = { building: r.building || '', no: r.no, b: r.b, roomId: id };
  const find = p => { for (let i = 0; i < 8; i++) { const q = w.pick(rooms), i2 = q.b + '-' + q.no, s2 = A.roomState(i2, T), x2 = rows.find(y => y.id === i2); if (p(A.roomPhase(i2, s2, x2), x2, s2)) return i2; } return ''; };
  if (fo) {
    const ar = find(p => p === 'arrive'), inn = find(p => p === 'in'), due = find((p, y) => p === 'due' && y && !y.s.ext), co = find((p, y) => y && y.type === 'out' && y.s.co && !y.s.done), ex = find((p, y) => y && y.s.ext), nsd = find(p => p === 'noshow'), live = inn || find(p => p === 'stay'), dst = find(p => p === 'free');
    if (ar) add(8, '입실', () => A.ciDo(ar, true)), add(1.5, '노쇼', () => A.nsDo(ar, true)); if (inn) add(1, '입실 취소', () => A.ciDo(inn, false)); if (nsd) add(1, '노쇼 취소', () => A.nsDo(nsd, false));
    if (due) { add(6, '퇴실 완료', () => A.svcAct('co', due)); add(2.5, '연장', () => A.svcAct('ext', due)); add(1.5, '레이트', () => O0.Svc.late(T, due, st.svc[due] || null, act, w.pick(['12:00', '13:00', '14:30', '16:00']))); add(1, '우선', () => O0.Svc.prio(T, due, st.svc[due] || null, act, '14:00')); }
    if (co) add(1.2, '퇴실 취소', () => A.svcAct('unco', co)); if (ex) add(1.5, '연장 취소', () => A.svcAct('unext', ex));
    if (live && dst && live !== dst) add(2.5, '룸체인지', () => { const q = i => { const z = w.hotel.rooms.find(h => h.b + '-' + h.no === i); return { b: z.b, no: z.no, roomId: i, building: z.b === 'main' ? '본관' : '신관' }; }, W = ['retouch', 'fm', 'mind', 'up', 'noise', 'etc'], K = (P.A.RC_WHY || []).map(z => z.k); w.rcs = w.rcs || []; w.rcs.push({ from: live, to: dst, at: w.now, d: T }); return A.rcRegister(q(live), q(dst), w.pick(K.length ? K : W), '메모'); });
    if (x && x.type === 'stay') add(2, '재실 요청', () => O0.Svc.request(T, id, st.svc[id] || null, act, { from: '13:00', to: '15:00', noRet: false, kinds: [w.pick(['정비', '전체 정비', '수건 교체', '쓰레기 수거'])], items: '' })), add(1, '청소 X', () => A.svcAct('refuse', id));
    add(2.5, '불출 접수', () => D.request(Object.assign({ items: { [w.pick(D.ITEMS).id]: 1 + Math.floor(R() * 3) }, tasks: {}, via: 'form', urgent: R() < .1 }, blank), act));
    add(1.5, '시설 접수', () => O0.Core.createTask({ kind: 'repair', title: r.no + ' 시험 고장', detail: '', room: r.no, building: r.b, roomId: id, toDept: 'FM', priority: R() < .2 ? '긴급' : '보통', category: '기타' }, act));
  }
  const dv = (st.deliv || []).filter(D.isOpen), d = dv.length && w.pick(dv); if (d && (u.dept === 'HK' && !maid)) { add(2, '불출 출발', () => D.go(d, act)); add(4, '불출 완료', () => D.done(d, act, R() < .15 ? '일부만' : '')); add(.7, '불출 못 함', () => D.fail(d, act, '재고 없음')); }
  if (d && D.canCancel(d, { uid: u.uid, dept: u.dept, head: u.head, owner: u.owner })) add(.6, '불출 취소', () => D.cancel(d, act));
  if (u.dept === 'HK') { add(.15, '분실물', () => D.addLost(Object.assign({ item: '검정 충전기', place: '기타' }, blank), act)); const q = find((p, y) => y && y.type === 'out' && y.s.co && !y.s.done && !y.s.cleaned && (!maid || (A.asgOf ? A.asgOf(y.id) && String((A.asgOf(y.id).name || A.asgOf(y.id))) === u.name : 1))); if (q) add(5, '청소 끝 단추', () => A.svcAct(st.svc[q] && st.svc[q].start ? 'cleaned' : 'start', q)); if (!maid) { const c = find((p, y) => y && y.type === 'out' && y.s.cleaned && !y.s.done); if (c) add(4, '입실 가능 단추', () => A.svcAct('done', c)), add(.7, '다시 청소', () => A.reClean ? A.reAsk(c) : 0); } }
  if (fo) { const ls = (st.lost || []).filter(z => z.status === '보관'), l = ls.length && w.pick(ls); if (l) add(.7, '분실물 처리', () => R() < .5 ? D.seenLost(l, act) : D.setLost(l, w.pick(['고객 전달', '폐기']), act)); }
  if (!L.length || (L.length === 1 && L[0][1] === '분실물' && R() < .9)) return ''; let s = 0; L.forEach(z => { s += z[0]; }); let q = R() * s, c = L[0]; for (const z of L) { q -= z[0]; if (q <= 0) { c = z; break; } }
  w.stat[u.dept + ':바로 ' + c[1]] = (w.stat[u.dept + ':바로 ' + c[1]] || 0) + 1;
  const go = () => { try { const p = c[2](); if (p && p.catch) p.catch(e => { const m = e && e.message || String(e); if (e && (e.name === 'TypeError' || e.name === 'ReferenceError')) O.report('화면 오류', c[1] + ' ' + (e.stack || m).split('\n').slice(0, 3).join(' | '), ''); else w.stat['거절된 저장'] = (w.stat['거절된 저장'] || 0) + 1; }); } catch (e) { if (/TypeError|ReferenceError/.test(e && e.name)) O.report('화면 오류', c[1] + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | '), ''); } };
  go(); if (R() < .05) go();   // 연타
  return c[1] + ' ' + id + (/(입실|퇴실|연장|룸체인지|레이트|노쇼|우선|청소|가능)/.test(c[1]) ? ' ' + c[2].toString().slice(0, 0) : '');
};
