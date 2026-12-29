// 어제(그제) 퇴실했고 정비를 끝내지 못한 방에 오늘 새 손님이 들어올 때: 판은 「입실 가능」, [입실]은 경고 없이 저장
const mk = (id, Y, nm) => ({ id, title: nm + ' 퇴실한 방 정비를 못 끝냈는데 판은 「입실 가능」이고 오늘 [입실]을 눌러도 경고가 없음', from: '613-① s2', fixed: false, ui: true,
  async run(t) { const s = await t.screen(t, { role: 'fo', time: t.D + 'T13:30:00+09:00' }, async ([D, Y]) => { const K = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), T = K[D], id = Object.keys(T.rooms).find(k => k.startsWith('main') && T.rooms[k].stay === '입실'), doc = d => K[d] ? JSON.parse(JSON.stringify(K[d])) : { date: d, rooms: {}, propertyId: T.propertyId }, y = doc(Y);
      y.rooms[id] = { stay: '퇴실', clean: '객실청소', flags: [] }; await OPS.Store.set('roomDays', Y, y); if (Y !== '2026-12-01') { const z = doc('2026-12-01'); z.rooms[id] = { stay: '공실', clean: '', flags: [] }; await OPS.Store.set('roomDays', '2026-12-01', z); }
      if (T.cleanSheet) { delete T.cleanSheet[id]; await OPS.Store.set('roomDays', D, T); } const at = Date.parse(Y + 'T15:00:00+09:00'), by = { uid: 'u-f', name: '이프론', role: 'FO', at };
      await OPS.Store.set('roomSvc', Y + '__' + id, { date: Y, roomId: id, propertyId: T.propertyId, co: by, start: Object.assign({}, by, { role: 'HK' }), updatedAt: at, log: [] }); return id; }, [t.D, Y]);
    await s.page.reload(); await s.page.waitForTimeout(1200); await s.page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const y = await s.rec(Y); t.pre('그날 청소 중 기록(완료 없음)', !!y.start && !y.done); const cell = await s.cell(); await s.openRoom(); t.pre('[입실] 단추', await s.dlgBtn('입실')); const w = await s.warn(false); await s.ctx.close(); return { ok: /정비|청소/.test(w), got: `판: ${cell} · 경고: ${w || '없이 저장'}` }; } });
module.exports = mk('k02', '2026-12-01', '어제'); module.exports.mk = mk;
