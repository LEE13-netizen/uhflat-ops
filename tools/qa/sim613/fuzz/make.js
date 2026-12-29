// 「내일 청소표 만들기」: 무작위 자료 → 앱(web/ct-make.js build)의 결과를 적고 oracle_make.py가 결정 문서로 다시 계산
//   쓰는 법: node make.js <처음 씨앗> <끝 씨앗> <결과 파일>
const L = require('./lib.js'); L.app(); require(L.ROOT + '/web/ct-make.js');
const fs = require('fs'), CM = global.OPS.CtMake || global.OPS.CTMake || Object.values(global.OPS).find(v => v && v.build && v.inputFrom);
const [a, b, f] = [+process.argv[2] || 1, +process.argv[3] || 100, process.argv[4]], fd = fs.openSync(f, 'w'), KD = ['객실청소', '재실청소', '전체재실', '준비완료'];
for (let s = a; s <= b; s++) {
  const r = L.rng(s), T = L.add('2026-10-05', r.i(0, 90)), Y = L.add(T, -1), Y2 = L.add(T, -2), rooms = {}, prop = { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: {} }, refs = [], svc = [], ys = {}, y2s = {};
  const useOps = { main: r.pick([0, 0.2, 0.6, 1]), annex: r.pick([0, 0.2, 0.6, 1]) };
  ['main', 'annex'].forEach(bb => { for (let i = 0; i < 14; i++) {
    const id = bb + '-' + (201 + i + 100 * (i % 3)); if (prop.rooms[id]) continue;
    prop.rooms[id] = { b: bb, no: id.split('-')[1], dong: bb === 'main' ? 'A' : '', type: 'x' }; if (r.p(0.06)) prop.rooms[id].hid = true;
    const st = r.pick(['연박', '연박', '연박', '퇴실', '퇴실·입실', '입실', '공실']), day = r.i(1, 12);
    const x = rooms[id] = { stay: st, clean: st === '연박' ? (day % 3 === 2 ? '전체재실' : '재실청소') : /퇴실/.test(st) ? '객실청소' : '' }; if (st === '연박') x.day = day;
    if (r.p(0.85)) ys[id] = st === '입실' ? r.pick(['객실청소', '객실청소', '준비완료', '재실청소']) : r.pick(KD); if (r.p(0.85)) y2s[id] = r.pick(KD);
    const ref = { room_id: id }; if (r.p(0.7)) ref.u = r.i(1, 20); if (r.p(0.7)) ref.c = r.i(1, 3); if (r.p(0.6)) ref.full_ok = L.add(T, -r.i(0, 9)); if (r.p(0.15)) ref.fixed_memo = '★고정 메모 ' + i; refs.push(ref);
    for (let k = 1; k <= 6; k++) if (r.p(k === 1 ? useOps[bb] : 0.25)) svc.push({ id: L.add(T, -k) + '__' + id, done: { kind: k === 1 && ys[id] && r.p(0.8) ? (ys[id] === '준비완료' ? '객실청소' : ys[id]) : r.pick(KD.slice(0, 3)) } });
  } });
  const days = { [T]: { rooms }, [Y]: { cleanSheet: ys }, [Y2]: { cleanSheet: y2s } }, before = JSON.stringify([days, svc, prop, refs]);
  const o = CM.build(CM.inputFrom(T, days, svc, prop), refs), o2 = CM.build(CM.inputFrom(T, days, r.shuf(svc), prop), r.shuf(refs));
  const pick = z => ['main', 'annex'].map(k => z.rows[k].map(q => [q.id, q.kind, q.today || '', q.memo || '']));
  fs.writeSync(fd, JSON.stringify({ seed: s, T, rooms, ys, y2s, svc: svc.map(z => [z.id, z.done.kind]), refs, hid: Object.keys(prop.rooms).filter(k => prop.rooms[k].hid), app: pick(o), shuf: JSON.stringify(pick(o)) === JSON.stringify(pick(o2)), pure: before === JSON.stringify([days, svc, prop, refs]) || 'svc 순서만' }) + '\n');
}
console.log('쓴 수', b - a + 1);
