// 지켜야 할 것. 어기면 w.found에 남긴다(sig = 같은 문제를 묶는 이름).
const { addDays, same, copy } = require('./world.js');
module.exports = w => {
  const S = w.srv, id2 = s => String(s).replace(/(main|annex)-\d+/g, 'R').replace(/\d+/g, '#'); w.mine = new Map(); const seen = new Map();
  const O = { report(k, sig, d) { const key = k + sig, n = seen.get(key) || 0; seen.set(key, n + 1); if (n < 3) { const m = /(main|annex)-\d+/.exec(String(d)); if (m) d = d + '\n        ' + w.tr.filter(x => x.includes(m[0])).slice(-9).join('\n        '); } if (n < 3) w.found.push({ k, sig, d, at: w.now, n: w.cur && w.cur.n, tr: w.tr.slice(-40) }); } };
  const hist = new Map(), META = ['log', 'updatedAt', 'date', 'roomId', 'propertyId', 'id'];
  const strip = d => { const o = Object.assign({}, d || {}); META.forEach(k => delete o[k]); Object.keys(o).forEach(k => { if (o[k] == null || o[k] === false) delete o[k]; }); return o; };
  // ① 기록이 사라지지 않는가: 어떤 동작이 어떤 칸을 바꿨는지 모두 센다(mine) + 되돌린 뒤 전과 같은가
  S.hooks.push((ev, u) => { if (ev.c !== 'roomSvc' && ev.c !== 'tasks' && ev.c !== 'deliveries' && ev.c !== 'lostFound') return;
    const a = strip(ev.before), b = strip(ev.after), act = ev.c === 'roomSvc' ? id2(((ev.after || {}).log || [{}])[0].act || '?').replace(/\(.*$/, '').replace(/ [\/—·].*$/, '').slice(0, 22) : ev.c;
    const ch = Object.keys(Object.assign({}, a, b)).filter(k => !same(a[k], b[k])).map(k => (a[k] == null ? '+' : b[k] == null ? '-' : '~') + k).sort().join(' '); const k = `${ev.c}|${u ? u.dept : '연동'}|${act}|${ch}`; w.mine.set(k, (w.mine.get(k) || 0) + 1);
    if (ev.c === 'roomSvc') ['co', 'ci', 'start', 'cleaned', 'done'].forEach(k => { if (a[k] && b[k] && a[k].uid && b[k].at !== a[k].at) O.report('먼저 찍은 단계 도장이 덮어써짐', k + (a[k].uid === b[k].uid ? ' 같은 사람' : ' 다른 사람') + ' · ' + act, ev.id); });
    if (ev.c === 'roomSvc' && /^퇴실 완료 취소/.test(((ev.after || {}).log || [{}])[0].act || '')) { const df = Object.keys(a).filter(k => a[k] && !same(a[k], b[k]) && !['co', 'foAck', 'hkAck', 'stayDone'].includes(k)); if (df.length) O.report('되돌리니 다른 기록까지 바뀜', df.sort().join(' '), ev.id); }
    if (ev.c === 'roomSvc') { const H = hist.get(ev.id) || []; H.push({ act: ((ev.after || {}).log || [{}])[0].act, before: a, after: b }); if (H.length > 12) H.shift(); hist.set(ev.id, H); const cur = H[H.length - 1], prev = H[H.length - 2];
      if (prev && /취소$|되돌림$|^되돌리기/.test(cur.act || '') && !/취소$|되돌/.test(prev.act || '')) { const df = Object.keys(Object.assign({}, prev.before, cur.after)).filter(k => !same(prev.before[k], cur.after[k])); if (df.length) { const kk = `되돌림차이|${id2(prev.act).replace(/\(.*$/, '').slice(0, 20)} → ${id2(cur.act).slice(0, 20)}|${df.sort().join(' ')}`; w.mine.set(kk, (w.mine.get(kk) || 0) + 1); } } } });
  O.html = P => { const v = P.document.getElementById('view'), t = (v ? v.textContent : '') + ' ' + ((P.document.getElementById('dlg') || {}).open ? P.document.getElementById('dlgBody').textContent : '') + ' ' + (P.document.getElementById('openbar') || { textContent: '' }).textContent; const m = /.{0,30}(NaN|Invalid Date|undefined|\[object Object\]|null호|\bInfinity\b).{0,30}/.exec(t.replace(/\s+/g, ' ')); if (m) O.report('이상한 글자', id2(m[0]), P.user.name + ' ' + P.A.st.tab + ' ' + m[0]); };
  O.synced = () => {}; O.dayEnd = () => {};
  O.check = async () => {
    for (let i = 0; i < 3; i++) { let more = 0; for (const P of w.pages) if (!P.frozen && (P.k.q.length || P.k.dirty())) { more = 1; P.k.sync(); P.k.deliver(); await P.tick(2); await w.flush(); } if (!more) break; }
    for (const P of w.pages) if (!P.frozen) { try { const z = P.A.nsCarryLoad(true); if (z && z.catch) z.catch(() => {}); } catch (e) {} for (let i = 0; i < 3; i++) { await w.flush(); P.k.deliver(); } }   // 노쇼 이어 보기는 10분마다 다시 읽음(정한 한계) → 지금 읽게 함
    w.now += 400; const T = w.today(), day = S.col('roomDays').get(T) || {}, V = [];
    for (const P of w.pages) { if (P.frozen) continue; const A = P.A, st = A.st; if (st.rdate !== T || st.svcDate !== T) continue; if (P.errors.length) P.errors.splice(0).forEach(e => O.report('화면 오류', (e.stack || String(e)).split('\n').slice(0, 4).map(x => x.trim()).join(' | '), '점검 중'));
      const rows = new Map(A.svcRows().map(x => [x.id, x])), o = {}; w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no, rs = A.roomState(id, T), x = rows.get(id); let bs = null; try { bs = A.boardSt(id, rs, x); } catch (e) { O.report('판 오류', e.message, id); }
        o[id] = { rdy: bs ? bs.ready : null, ns0: rs ? !!rs.nsc : false, stay: rs ? rs.stay : '', ph: A.roomPhase(id, rs, x), bw: bs ? bs.w + '/' + bs.tag : '', type: x ? x.type : '', st: x ? A.OPSs(x) : '', stg: x ? (A.cleanStage(x) || {}).t : '', todo: x ? !!A.Svc.hkTodo(x) : false }; }); V.push({ P, o, rows, st }); }
    if (!V.length) return;
    // ② 같은 방이 직원마다 다르게 보이는가
    const B = V[0]; V.slice(1).forEach(v => Object.keys(B.o).forEach(id => { ['stay', 'ph', 'bw', 'type', 'st', 'stg', 'todo'].forEach(k => { if (B.o[id][k] !== v.o[id][k]) O.report('직원마다 다름', `${k} ${B.P.user.dept}=${B.o[id][k]} ${v.P.user.dept}=${v.o[id][k]}`, `${id} ${B.P.user.name}/${v.P.user.name}`); }); }));
    // ③ 손님 · 청소 판정을 서버 기록으로 따로 계산해 맞춰 본다
    Object.keys(B.o).forEach(id => { const s = S.col('roomSvc').get(T + '__' + id) || {}, r = (day.rooms || {})[id] || {}, ck = (day.cleanSheet || {})[id], v = B.o[id], fix = day['fix:' + id];
      const guestIn = s.ci ? !0 : /^퇴실/.test(r.stay) ? !s.co : r.stay === '연박'; const shown = ['due', 'in', 'stay', 'ask'].includes(v.ph);
      const d = JSON.stringify({ id, sheet: r.stay, ck, ph: v.ph, bw: v.bw, svc: Object.keys(strip(s)), log: (s.log || []).slice(0, 5).map(l => l.act) });
      if (guestIn && !shown && s.ci && ['공실', '퇴실', undefined, ''].includes(r.stay)) O.report('입실한 방인데 예약표에서 예약이 빠져 빈방', `예약표 ${r.stay || '-'} · 완료 ${!!s.done && (s.done.at < s.ci.at ? '입실 전 것' : '입실 뒤')} → ${v.ph} · 단계 ${v.stg || v.st || '-'}`, d); else if (guestIn && !shown && !(v.ph === 'noshow')) O.report('손님 있는데 빈방', `예약표 ${r.stay} · 청소표 ${ck || '-'} · 기록 ${Object.keys(strip(s)).filter(k => ['co', 'ci', 'ns', 'ext', 'rmChg'].includes(k)).sort()} · 확정 ${(fix || {}).v || '-'} → ${v.ph}`, d);
      if (!guestIn && shown) O.report('빈방인데 손님 있음', `예약표 ${r.stay} · 청소표 ${ck || '-'} · 기록 ${Object.keys(strip(s)).filter(k => ['co', 'ci', 'ns', 'ext', 'rmChg'].includes(k)).sort()} · 확정 ${(fix || {}).v || '-'} → ${v.ph}`, d);
      // 나간 방인데 정비가 안 끝났으면 목록에 있어야 한다
      if (s.co && !s.done && !s.ext && !v.type) O.report('청소할 방이 목록에 없음', `예약표 ${r.stay || '-'} · 화면 ${v.ph} · 단계 ${s.cleaned ? '인스펙 전' : s.start ? '청소 중' : '청소 전'}`, d);
      if (s.done && v.type === 'out' && /재실/.test(s.done.kind || '') && ck !== '재실청소' && ck !== '전체재실') O.report('재실 청소 완료가 입실 가능으로 읽힘', `${s.co ? '퇴실 처리 뒤' : '퇴실 처리 전'} · 청소표 ${ck || '-'} · 단계 ${v.st}`, d);
      else if (s.done && !s.co && v.type === 'out') { const LG = (s.log || []).map(l => l.act), c = LG.some(x => /퇴실 완료 취소/.test(x)) ? '퇴실 완료를 취소한 뒤 청소 단계가 남음' : (s.cleaned || s.start) && LG.some(x => /청소 시작|퇴실 확인/.test(x)) ? '퇴실 처리 전에 시작(경고 지나감)' : !s.start && !s.cleaned ? '시작 기록 없이 완료만' : '그 밖'; O.report('퇴실 처리 없이 입실 가능', c + ' · 예약표 ' + r.stay, d); }
      // ④ 단계 글 · 입실 가능 점 · 할 일을 결정 문서(217 · 223 · 554 · 602 · VIP)대로 따로 계산해 맞춰 본다(앱 함수를 쓰지 않음)
      const K = Object.keys(strip(s)).filter(k => ['co', 'ci', 'ns', 'ext', 'start', 'cleaned', 'done', 'vip', 'vipOk', 'reply', 'late', 'stillIn'].includes(k)).sort().join();
      if (v.type === 'out') { const vw = s.vip && !s.vipOk, want = s.done ? (vw ? 'VIP 인스펙 대기' : '입실 가능') : s.cleaned ? '인스펙 대기' : s.start ? '청소 중' : s.co ? '퇴실 완료·청소 대기' : null;
        if (want && v.st !== want) O.report('단계 글이 기록과 다름', `있어야 할 말 ${want} · 화면 ${v.st} · 기록 ${K}`, d);
        if (s.co && !s.done && !v.todo) O.report('정비할 퇴실 방이 할 일에 없음', K, d); if (s.done && v.todo) O.report('끝난 방이 할 일에 남음', K, d);
        if (v.rdy === true && (!s.done || vw)) O.report('정비 · 인스펙 전인데 입실 가능 점', `기록 ${K}`, d); if (s.co && s.done && !vw && !s.ci && v.rdy === false && !/룸체인지|판매 중지|쓰지|긴급/.test(v.bw)) O.report('끝난 방에 입실 가능 점이 없음', `${v.bw} · 기록 ${K}`, d); }
      if (v.type === 'stay' && !s.done && s.reply && s.reply.type === 'time' && !(s.stillIn && s.stillIn.why === 'refuse' && s.stillIn.at >= s.reply.at) && !v.todo) O.report('요청 받은 재실 방이 할 일에 없음', K, d);
      const yS = S.col('roomSvc').get(addDays(T, -1) + '__' + id) || {}; if (v.type === 'stay' && (s.ns && !s.ci || yS.ns && !yS.ci && !s.ci && r.stay === '연박' && r.day === 1)) O.report('노쇼 방이 재실 목록에 있음', K + (s.ns ? '' : ' 어제 노쇼'), d); if (r.stay === '연박' && yS.ns) w.stat['어제 노쇼 · 연박:' + (v.type || '줄 없음') + ' day' + r.day] = (w.stat['어제 노쇼 · 연박:' + (v.type || '줄 없음') + ' day' + r.day] || 0) + 1; if (s.vip && !s.vipOk && s.done && s.co) w.stat['VIP 대기 점검'] = (w.stat['VIP 대기 점검'] || 0) + 1; });
    w.V = V; if (O.more) await O.more(V, T, day);
  };
  return O;
};
