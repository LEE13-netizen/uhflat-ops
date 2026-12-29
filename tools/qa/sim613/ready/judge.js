// 내 판정: 서버 기록만으로 "손님이 쓴 뒤 퇴실 청소가 끝났나"를 따로 계산해 화면과 맞춰 본다(고치기 전 · 뒤 코드에 똑같이 씀)
const { addDays } = require('./world.js');
module.exports = (w, O) => { const S = w.srv, SK = /재실/; O.dayEnd = () => {}; O.report0 = O.report; O.report = (k, s, d) => { if (k.startsWith('R:')) w.stat['z' + k + ' ' + s] = (w.stat['z' + k + ' ' + s] || 0) + 1; if (/^R:|화면 오류|판 오류|잡히지/.test(k)) O.report0(k, s, d); };
  const st1 = (k, n = 1) => { w.stat['z' + k] = (w.stat['z' + k] || 0) + n; };
  O.more = async (V, T, day) => { const docs = new Map(); S.list('roomSvc').forEach(x => { if (!docs.has(x.roomId)) docs.set(x.roomId, []); docs.get(x.roomId).push(x); });
    for (const v of V) { const A = v.P.A; if (v.P.user.dept !== 'FO') continue; const prev = new Set(A.prevOpen().map(p => p.id));
      w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no, z = v.o[id], x = v.rows.get(id); if (!['free', 'arrive'].includes(z.ph)) return; let use = 0, cl = 0, un = '', path = '';
        (docs.get(id) || []).sort((a, b) => a.date < b.date ? -1 : 1).forEach(s => { const W = s.was || {}, D = [s.done, W.done].filter(Boolean).filter(q => !(q.kind ? SK.test(q.kind) : !(s.cleaned || s.co)) || [s.co, W.co, s.rmChg && s.rmChg.live ? s.rmChg : null].some(c => c && c.at <= q.at)), dm = Math.max(0, ...D.map(q => q.at)), today = s.date === T;
          const cis = [s.ci].filter(Boolean).map(q => q.at), rm = s.rmChg && s.rmChg.live ? [s.rmChg.at] : [], cos = [s.co, W.co].filter(Boolean).map(q => q.at).filter(a => !D.some(q => q.at < a && !cis.some(c => c > q.at && c < a))); const u = Math.max(0, ...cis, ...rm, ...cos); if (u > use) { use = u; path = (today ? '오늘' : (Date.parse(T) - Date.parse(s.date)) / 864e5 > 1 ? '이틀+' : '어제') + (rm.includes(u) ? ' 룸체인지' : cis.includes(u) ? ' 입실 뒤 예약 빠짐' : ' 퇴실'); } if (dm > cl) cl = dm; });
        // 연박으로 어젯밤 묵었는데 기록이 없는 것은 세지 않는다(기록이 없는 방)
        const rs = A.roomState(id, T), b = A.boardSt(id, rs, x); if (!b) return; const dirty = use > cl, green = b.ready === true, warn = A.roomWarn(id, 'ci').some(q => ['notready', 'cleaning', 'inspwait', 'vipwait', 'norec'].includes(q.k)), listed = !!x || prev.has(id), flag = !!b.owed || b.p === 'rcout' || !!b.rc;
        st1(dirty ? '더러운 방 봄' : '깨끗한 방 봄');
        if (/^(이틀)/.test(path) && Date.parse(T) - (use + 9 * 36e5) > 6.9 * 864e5) return;
        if ([0, 1, 2, 3, 4, 5, 6].some(i => { const d = addDays(T, -i); return ((((S.col('roomDays').get(d) || {}).cleanSheet) || {})[id]) === '준비완료' && Date.parse(d + 'T15:00:00Z') > use; })) return;   // 청소표에 사람이 준비완료로 적은 방
        if (dirty && green) O.report('R:① 안 치운 방이 초록', path + ' · ' + z.ph, id + ' ' + JSON.stringify((docs.get(id) || []).slice(-3).map(s => [s.date, Object.keys(s).filter(k => ['co', 'ci', 'start', 'cleaned', 'done', 'was', 'rmChg', 'ext', 'ns'].includes(k) && s[k])])) + rs.stay + ' T' + T + JSON.stringify([1,2,3,4].map(i => { const d = addDays(T, -i), z = A.roomState(id, d); return [d, z && z.stay, (((S.col('roomDays').get(d)||{}).cleanSheet)||{})[id], !!z]; })) + JSON.stringify((docs.get(id)||[]).slice(-2).map(s=>[s.ci,s.rmChg])));
        if (dirty && z.ph === 'arrive' && !warn && b.p !== 'rcout') O.report('R:② [입실] 경고 없음', path, id);
        if (dirty && !listed && !flag) O.report('R:③ 어디에도 안 보임', path + ' · ' + z.ph, id);
        if (!dirty && x && x.type === 'out' && x.carry && !x.s.done) O.report('R:④ 깨끗한데 정비 전', x.carry.why + ' ' + x.carry.d + (x.s.co ? '' : ' 퇴실 전'), id + ' ' + JSON.stringify((docs.get(id) || []).slice(-3)).slice(0, 900));
        if (!dirty && b.owed) O.report('R:⑤ 깨끗한데 정비 확인', b.owed.why, id + ' ' + JSON.stringify((docs.get(id) || []).slice(-3).map(s => [s.date, Object.keys(s)])));
        if (!dirty && b.ready === false && !x) O.report('R:⑥ 이유 없는 회색', b.w + b.tag + ((S.col('roomSvc').get(T+'__'+id)||{vip:0}).vip ? ' VIP':''), id + JSON.stringify([rs, (docs.get(id)||[]).slice(-2)]).slice(0,1200));
      }); }
    // 오늘 퇴실 처리한 방이 확인 필요 · 연박으로 바뀌며 목록에서 빠짐
    const v = V[0]; w.hotel.rooms.forEach(r => { const id = r.b + '-' + r.no, s = S.col('roomSvc').get(T + '__' + id) || {}, x = v.rows.get(id); if (s.co && !s.done && !s.ext && !s.ns && !(x && x.type === 'out')) O.report('R:⑦ 퇴실 처리한 방이 정비 목록에서 빠짐', '예약표 ' + ((day.rooms || {})[id] || {}).stay + ' · ' + v.o[id].ph, id); });
  }; };
