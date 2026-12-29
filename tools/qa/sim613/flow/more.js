// 넓힌 판정: 숫자 = 줄 수, 룸메이드 화면에 내 방이 빠짐없이, 시설 화면에 열린 일이 빠짐없이, 전날(들)에서 넘어온 미정비 방, 근무 시간, 룸체인지
const { addDays } = require('./world.js');
module.exports = (w, O) => {
  const S = w.srv, dirty = new Map(); w.dirty = dirty;   // 방 → { d: 나간 날, at }
  S.hooks.push((ev, u) => { const a = ev.before || {}, b = ev.after || {};
    if (ev.c === 'roomSvc' && b.done && !a.done && b.co) { const k = `입실가능|${u ? u.dept + (u.head ? '장' : u.title ? '하우스맨' : '') : '연동'}|청소끝 ${!!a.cleaned}|시작 ${!!a.start}|인스펙기록 ${!!(b.insp || b.inspM || a.insp || a.inspM)}`; w.mine.set(k, (w.mine.get(k) || 0) + 1); }
    if (ev.c === 'roomSvc' && ev.before && Array.isArray(a.log) && a.log.length) { const L = new Set((b.log || []).map(z => z.at + z.act)); const gone = a.log.slice(0, 19 - Math.max(0, (b.log || []).length - a.log.length)).filter(z => !L.has(z.at + z.act)); if (gone.length && (b.log || []).length < 20) O.report('이력 줄이 사라짐', String((b.log[0] || {}).act).slice(0, 20), ev.id + ' ' + JSON.stringify(gone[0])); }
    if (ev.c === 'deliveries' && [b.done, b.fail, b.cancel].filter(Boolean).length > 1) O.report('불출이 두 가지로 끝남', Object.keys(b).filter(k => ['done', 'fail', 'cancel'].includes(k) && b[k]).join('+'), ev.id);
    if (ev.c === 'tasks' && ev.before && ['완료', '취소'].includes(a.status) && b.status !== a.status) { const k = `끝난 업무 다시 열림|${u ? u.dept : ''}|${a.status}→${b.status}`; w.mine.set(k, (w.mine.get(k) || 0) + 1); }
    if (ev.c === 'dutyEvents' && u && b.uid && b.uid !== u.uid) O.report('남의 근무 기록', b.type, ev.id); });
  const svc = (d, id) => S.col('roomSvc').get(d + '__' + id) || {};
  O.dayEnd = (d) => { w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no, s = svc(d, id); if (s.co && !s.done) { if (!dirty.has(id)) dirty.set(id, { d, at: s.co.at, st: s.cleaned ? '인스펙 대기' : s.start ? '청소 중' : '청소 전' }); } }); };
  const clean = (id, o, T) => { for (let d = o.d; d <= T; d = addDays(d, 1)) { const s = svc(d, id); if (s.done && s.done.at > o.at) return true; } return false; };
  O.more = async (V, T, day) => {
    const nos = b => new Set([...b].map(e => e.getAttribute('data-ctrow')));
    for (const v of V) { const P = v.P, A = P.A, D = P.document, st = v.st; if ((D.getElementById('dlg') || {}).open) continue; try { A.renderNow ? A.renderNow() : A.render(); } catch (e) { O.report('화면 오류', '그리기 ' + e.message, P.user.name); continue; } const view = D.getElementById('view'); if (!view) continue;
      // 청소표: 켜진 칩의 숫자 = 줄 수
      const c = D.getElementById('ctCard'); if (c) { const on = c.querySelector('[data-ctf][aria-pressed="true"]'), R = nos(c.querySelectorAll('tr[data-ctrow]')); w.stat['점검:청소표'] = (w.stat['점검:청소표'] || 0) + 1;
        if (on && !st.bulk) { const k = on.getAttribute('data-ctf'), n = +((on.querySelector('b') || {}).textContent || 'x'); let rn = R.size; if (st.ctMemo) rn = -1; if (rn >= 0 && n === n && n !== rn) O.report('숫자 ≠ 줄 수', `청소표 칩 ${k}`, `${P.user.name} 칩 ${n} · 줄 ${rn}`); }
        const mineF = !!D.querySelector('[data-hkmine="1"][aria-pressed="true"]');
        if (!on && !st.bulk && !mineF && !st.asgWho) v.rows.forEach(x => { if (x.type === 'out' && !R.has(x.id) && (!st.svcB || x.r.b === st.svcB) && !(P.user.homeB && x.r.b !== P.user.homeB)) O.report('청소표에 퇴실 방이 없음', `${P.user.dept} 단계 ${v.o[x.id].stg}`, x.id); }); }
      // 룸메이드: 담당이 나인 방
      if (P.user.dept === 'HK' && !P.user.head && !P.user.title && D.getElementById('fsView') && A.st.svcDate === T && !st.fsY) { const t = D.getElementById('fsView'), have = new Set([...t.querySelectorAll('[data-fsrow]')].map(e => e.getAttribute('data-fsrow'))); w.stat['점검:메이드'] = (w.stat['점검:메이드'] || 0) + 1;
        const duty = A.dutyMe && 1; if (!/배정 대기|불러오는/.test(t.textContent) || 1) w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no; if (r.b !== P.user.homeB) return; const s = svc(T, id), a = s.asg ? s.asg.to || s.asg.name : (day.assign || {})[id], x = v.rows.get(id); if (!x || a !== P.user.name) return; const need = x.type === 'out' ? !!s.co && !s.done && !s.cleaned : v.o[id].todo; if (need && !have.has(id)) O.report('룸메이드 화면에 내 방이 없음', `${x.type} 기록 ${Object.keys(s).filter(k => ['co', 'start', 'cleaned', 'stillIn', 'reply', 'asg'].includes(k)).sort()} 판매중지 ${!!A.oooOf(id)}`, `${id} ${P.user.name} · ${t.textContent.replace(/\s+/g, ' ').slice(0, 160)}`); }); }
      // 시설 단순 화면: 시설로 온 열린 일
      if (P.user.dept === 'FM' && !P.user.head && D.getElementById('fsView')) { const h = D.getElementById('fsView').innerHTML; w.stat['점검:시설'] = (w.stat['점검:시설'] || 0) + 1; S.list('tasks').forEach(t => { if (t.toDept === 'FM' && ['접수', '진행 중', '보류', '신규'].includes(t.status) && !h.includes(t.id)) O.report('시설 화면에 열린 일이 없음', `${t.status} ${t.kind}`, `${t.id} ${t.title}`); }); }
      // 처리 대기: 우리 부서로 온 열린 업무 · 불출
      if (st.tab === 'work' && !D.getElementById('fsView')) { const h = view.innerHTML; w.stat['점검:처리대기'] = (w.stat['점검:처리대기'] || 0) + 1; const cap = !!view.querySelector('[data-laneall][aria-expanded="false"]'), M = P.user.homeB, rb = st.rb && st.rb !== 'all' ? st.rb : '', want = st.filter === 'open' ? ['접수', '진행 중', '신규'] : st.filter === 'hold' ? ['보류'] : [];
        S.list('tasks').forEach(t => { if (t.toDept === P.user.dept && want.includes(t.status) && !cap && !(rb && t.roomId && !String(t.roomId).startsWith(rb)) && !(st.hf && st.hf !== 'all') && !h.includes(t.id)) O.report('처리 대기에 열린 일이 없음', `${P.user.dept} ${t.status} ${t.kind} 하루넘김 ${t.createdAt < Date.parse(T + 'T00:00:00+09:00')} 다른동 ${!!(M && t.roomId && !String(t.roomId).startsWith(M))}`, `${t.id} ${t.title} 거르기 ${JSON.stringify([st.filter, st.hf, st.rb, t.roomId, t.building, t.createdAt])} ${(view.textContent || '').replace(/\s+/g, ' ').slice(0, +(process.env.VL || 0))}`); });
        const dv = S.list('deliveries').filter(d => ['접수', '전달 중', '가는 중', '요청'].includes(d.status)); if (P.user.dept === 'HK') dv.forEach(d => { if (!h.includes(d.id) && !(rb && d.roomId && !String(d.roomId).startsWith(rb)) && !(M && d.roomId && !String(d.roomId).startsWith(M)) && !(st.hf && st.hf !== 'all') && st.filter === 'open' && !cap) O.report('처리 대기에 열린 불출이 없음', `${d.status}`, `${d.id} ${d.room}`); }); }
      // 근무 구간
      try { const L = A.dutySpans ? A.dutySpans() : []; (Array.isArray(L) ? L : []).forEach(z => { const a = z.from || z.start || z.at, b = z.to || z.end; if (a !== undefined && a !== a || (b && b < a)) O.report('근무 시간 거꾸로', '', JSON.stringify(z).slice(0, 200)); }); } catch (e) { O.report('근무 구간 오류', e.message, P.user.name); } }
    // 오늘 [입실]했는데 예약표에서 그 방 예약이 빠짐(당일 방 이동 · 취소) → 쓴 방인데 빈방 · 입실 가능?
    { const v0 = V[0]; w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no, s = svc(T, id), z = v0.o[id], sh = ((day.rooms || {})[id] || {}).stay || ''; if (s.ci && !s.done && z.ph === 'free' && !v0.rows.get(id)) { const b = v0.P.A.boardSt(id, v0.P.A.roomState(id, T), undefined); O.report('손님이 들어갔던 방이 목록에 없음', `예약표 ${sh || '-'} · 판 ${b ? b.w + ' 입실가능점 ' + b.ready : '-'} · 룸체인지 기록 ${!!s.rmChg}`, id); } }); }
    // 전날(들) 넘어온 미정비 방
    const v = V.find(x => x.P.user.dept === 'FO') || V[0], A = v.P.A;
    dirty.forEach((o, id) => { if (clean(id, o, T)) { dirty.delete(id); return; } const z = v.o[id], x = v.rows.get(id), today = svc(T, id); if (['in', 'stay', 'ask'].includes(z.ph) && !today.ci) { dirty.delete(id); return; } const age = Math.round((Date.parse(T) - Date.parse(o.d)) / 864e5);
      let bs = null; try { bs = A.boardSt(id, A.roomState(id, T), x); } catch (e) {} const prev = A.prevOpen().some(p => p.id === id); let ws = []; try { ws = A.roomWarn(id, 'ci'); } catch (e) {}
      const listed = prev || (x && (x.type === 'out' || A.Svc.hkTodo(x))); w.stat['넘어온 미정비:' + (age > 1 ? '이틀+' : '하루')] = (w.stat['넘어온 미정비:' + (age > 1 ? '이틀+' : '하루')] || 0) + 1;
      if (!listed) O.report('넘어온 미정비 방이 어느 목록에도 없음', `${age > 1 ? '이틀 이상' : '하루'} · 판 ${bs ? bs.w + (bs.tag ? '/' + bs.tag : '') + ' 입실가능점 ' + bs.ready : '-'}`, `${id} 나간 날 ${o.d} ${o.st} 오늘 예약표 ${((day.rooms || {})[id] || {}).stay || '-'} 청소표 ${(day.cleanSheet || {})[id] || '-'}`);
      if (z.ph === 'arrive' && bs && bs.ready === true) O.report('안 치운 방이 오늘 입실 · 입실 가능으로 보임', `${age > 1 ? '이틀 이상' : '하루'} · 어제 미완료 칩 ${prev} · 입실 경고 ${ws.map(q => q.k).join(',') || '없음'}`, `${id} 나간 날 ${o.d} ${o.st} 청소표 ${(day.cleanSheet || {})[id] || '-'}`); });
  };
};
