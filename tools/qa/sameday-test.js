// 당일 입실 판정 시험(2026-12-02): 예약표 경로(OPS.Rooms.dayFrom) → 청소 목록(OPS.Svc.rows)
// 청소표 today="당일"은 '오늘 퇴실' 표시라 당일 입실 판단에 쓰면 안 된다(들어올 손님 없는 퇴실 방까지 당일 입실로 잡힘).
// seed.py는 올바른 값을 직접 넣어 이 경로를 안 거치므로 따로 시험한다.
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = process.argv[2];
const ctx = { console, Date, Math, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/seocho-ct.js', 'js/rooms.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const OPS = ctx.OPS;
const T = '2026-12-03';
const room = cells => ({ dong: '', label: '', cells });
const stays = { main: { rooms: {
  '301': room({ '2026-11-28': { s: '2026-11-28', e: '2026-12-02' } }),                                        // 오늘 퇴실, 들어올 손님 없음
  '302': room({ '2026-11-28': { s: '2026-11-28', e: '2026-12-02' }, '2026-12-03': { s: '2026-12-03', e: '2026-12-05' } }), // 오늘 퇴실 + 오늘 입실
  '303': room({ '2026-11-30': { s: '2026-11-30', e: '2026-12-06' } }),                                        // 재실
  '304': room({ '2026-12-03': { s: '2026-12-03', e: '2026-12-04' } }),                                        // 빈 방에 입실
} }, annex: { rooms: {} } };
const day = OPS.Rooms.dayFrom(stays, T);
const pick = id => { const k = Object.keys(day).find(x => x.endsWith('-' + id)); return day[k]; };
const res = {};
for (const id of ['301', '302', '303', '304']) { const d = pick(id) || {}; res[id] = { stay: d.stay, sameDayIn: !!d.sameDayIn }; }
// 이미 잘못 저장된 문서(운영 DB처럼 퇴실 방도 sameDayIn=true)를 svc가 어떻게 읽는지
const M = { rooms: {} }; Object.keys(day).forEach(id => { M.rooms[id] = { b: 'main', no: id.split('-')[1] }; });
const stored = {}; Object.keys(day).forEach(id => { stored[id] = Object.assign({}, day[id]); if (day[id].stay === '퇴실') stored[id].sameDayIn = true; });
const svcRows = OPS.Svc.rows(M, id => stored[id], {});
const svcOut = {}; svcRows.filter(r => r.type === 'out').forEach(r => { svcOut[r.id.split('-')[1]] = r.sameDayIn; });
const expect = { '301': false, '302': true };
const okDay = res['301'].stay === '퇴실' && res['302'].stay === '퇴실·입실' && res['301'].sameDayIn === false && res['302'].sameDayIn === true;
const okSvc = svcOut['301'] === false && svcOut['302'] === true;
console.log(JSON.stringify({ dayFrom: res, svcFromStoredWrongDoc: svcOut }));
console.log(`[${okDay ? 'PASS' : 'FAIL'}] 예약표 → 당일 입실 판정(퇴실만인 301은 false, 퇴실·입실 302는 true)`);
console.log(`[${okSvc ? 'PASS' : 'FAIL'}] 이미 잘못 저장된 sameDayIn=true 퇴실 방도 화면 목록에서 false`);
process.exit(okDay && okSvc ? 0 : 1);
