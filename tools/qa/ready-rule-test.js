// 613: 손님이 쓴 방은 그 뒤에 퇴실 청소를 끝낸 기록이 있어야 「입실 가능」 (js/svc.js owed · outDone · write의 was). 가짜 자료
//   ① 지난 손님 정비 판정(며칠 전 미완료 · 준비완료 · 청소표 완료 · 기록 없음 · 7일 · 덜 읽음)  ② 재실 완료는 퇴실 청소가 아님
//   ③ 저장: [퇴실 완료]는 옛 도장을 건드리지 않고 취소하면 그대로, 새 단계가 자리를 덮을 때만 was로  ④ 한 방 두 청소를 린넨 · CSV · 정산 비교가 둘로 셈
// 사용: node tools/qa/ready-rule-test.js <저장소 경로>
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const ctx = { console, Date, Math, JSON, setTimeout, clearTimeout, Intl, URL, Blob: function () {} }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/store.js', 'js/core.js', 'js/svc.js', 'js/settle/clean.js', 'js/settle/clean-tab.js', 'settle/clean-calc.js', 'web/csv-sets.js', 'web/hk-linen.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const OPS = ctx.OPS, Sv = OPS.Svc, St = OPS.Store, mem = {}; St.useBackend(St.makeLocalBackend({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } }));
let fails = 0; const rec = (id, ok, n) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${ok || n == null ? '' : ' — ' + (typeof n === 'string' ? n : JSON.stringify(n))}`); };
const T = '2026-12-10', add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), at = (n, h) => Date.parse(add(T, n) + 'T' + h + ':00+09:00'), s = (n, h, x) => Object.assign({ at: at(n, h) }, x || {});
// stay = { -1: '퇴실' } (없으면 공실) · svc = { -1: 기록 } · 그 밖은 owed 그대로
const run = o => Sv.owed(Object.assign({ T, id: 'main-1', add, stay: d => { const n = (Date.parse(d) - Date.parse(T)) / 864e5; return (o.no || []).includes(n) ? null : { stay: (o.st || {})[n] || '공실' }; }, svc: d => { const n = (Date.parse(d) - Date.parse(T)) / 864e5; return (o.un || []).includes(n) ? undefined : (o.sv || {})[n] || null; },
  sheet: d => (o.sh || []).includes((Date.parse(d) - Date.parse(T)) / 864e5), kind: d => (o.kd || {})[(Date.parse(d) - Date.parse(T)) / 864e5] || '', uses: () => !!o.use }, o.x || {}));
const is = (r, w) => w === null ? r === null : w === 'wait' ? !!(r && r.wait) : !!r && !r.wait && r.sure === w;
[['어제 퇴실 · 청소 중에 멈춤 → 정비 전', { st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00'), start: s(-1, '12:00') } } }, true],
  ['그제 퇴실 · 청소 끝(인스펙 전) → 정비 전', { st: { [-2]: '퇴실' }, sv: { [-2]: { co: s(-2, '11:00'), start: s(-2, '12:00'), cleaned: s(-2, '13:00') } } }, true],
  ['어제 퇴실 · 완료 → 끝', { st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00'), done: s(-1, '13:00', { kind: '객실청소' }) } } }, null],
  ['어제 퇴실 완료만 · 그 동이 완료를 누르는 날 → 정비 전', { use: 1, st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00') } } }, true],
  ['어제 퇴실 완료만 · 완료를 잘 안 누르는 날 → 정비 확인', { st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00') } } }, false],
  ['어제 퇴실 완료만 · 청소표에 완료 → 끝', { use: 1, sh: [-1], st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00') } } }, null],
  ['오늘 청소표가 준비완료 → 끝', { use: 1, kd: { 0: '준비완료' }, st: { [-1]: '퇴실' }, sv: { [-1]: { co: s(-1, '11:00') } } }, null],
  ['기록이 아예 없는 퇴실 방 · 완료를 안 쓰는 날 → 말하지 않음', { st: { [-1]: '퇴실' } }, null],
  ['기록 없는 퇴실 뒤, 더 앞에 멈춘 청소 → 정비 확인(그 사이 치웠을 수도)', { st: { [-1]: '퇴실', [-3]: '퇴실' }, sv: { [-3]: { co: s(-3, '11:00'), start: s(-3, '12:00') } } }, false],
  ['재실 완료 뒤 퇴실 → 완료로 치지 않음', { use: 1, st: { [-1]: '퇴실' }, sv: { [-1]: { done: s(-1, '10:00', { kind: '재실청소' }), co: s(-1, '11:00') } } }, true],
  ['오늘 입실한 손님이 룸체인지로 나감 → 정비 전', { sv: { 0: { ci: s(0, '15:00'), rmChg: s(0, '16:00', { live: true, to: 'main-2' }) } } }, true],
  ['장기 공실(8일 전 멈춘 청소) → 말하지 않음', { st: { [-8]: '퇴실' }, sv: { [-8]: { co: s(-8, '11:00'), start: s(-8, '12:00') } } }, null],
  ['자료가 시작되기 전 날에서 멈춤 → 말하지 않음', { no: [-1, -2, -3, -4, -5, -6, -7] }, null],
  // 613 ① 되짚기(2026-12-30): 준비완료 · 청소표 완료보다 그날 기록이 먼저 · 룸체인지로 비운 방의 정비
  ['준비완료인 날 기록을 아직 못 읽음 → 기다림', { un: [-2], kd: { [-2]: '준비완료' } }, 'wait'],
  ['청소표 완료인 날 기록을 아직 못 읽음 → 기다림', { un: [-2], sh: [-2] }, 'wait'],
  ['준비완료인 날 그 방을 썼고 예약이 빠짐 → 정비 확인', { kd: { [-2]: '준비완료' }, sv: { [-2]: { ci: s(-2, '15:00') } } }, false],
  ['준비완료인 날 쓰지 않음 → 끝', { kd: { [-2]: '준비완료' }, st: { [-3]: '퇴실' }, sv: { [-3]: { co: s(-3, '11:00'), start: s(-3, '12:00') } } }, null],
  ['어제 룸체인지로 비운 방을 치움(청소표 종류는 재실) → 끝', { use: 1, st: { [-1]: '연박' }, sv: { [-1]: { rmChg: s(-1, '10:00', { live: true }), done: s(-1, '13:00', { kind: '재실청소' }) } } }, null],
  ['어제 재실 청소 뒤 룸체인지로 비움(그 뒤 정비 없음) → 정비 전', { st: { [-1]: '연박' }, sv: { [-1]: { done: s(-1, '10:00', { kind: '재실청소' }), rmChg: s(-1, '13:00', { live: true }) } } }, true],
  ['어제 기록을 아직 못 읽음 → 기다림(초록 아님)', { un: [-1], st: { [-1]: '퇴실' } }, 'wait']
].forEach(([n, o, w]) => { const r = run(o); rec('① ' + n, is(r, w), r); });
const SD = { kind: '재실청소', at: 100 };
rec('② 재실 완료 도장: 퇴실 청소로 치지 않음 · 퇴실 처리 뒤에 끝낸 것은 인정(116)', !Sv.outDone({ done: SD }) && !Sv.outDone({ done: SD, co: { at: 200 } }) && Sv.outDone({ done: { kind: '재실청소', at: 300 }, co: { at: 200 } }) && Sv.outDone({ done: { kind: '객실청소', at: 1 } }));
rec('② 종류 없는 옛 도장: 퇴실 처리나 청소 끝이 있을 때만 인정', !Sv.outDone({ done: { at: 1 } }) && Sv.outDone({ done: { at: 1 }, cleaned: { at: 0 } }));
// 떠난 손님 뒤의 줄: 연장 · 옛 단계가 남지 않는다(갈래마다 같은 함수 outRec)
{ const M = { rooms: { r: { b: 'main', no: '1', id: 'r' } } }, row = (doc, st) => Sv.rows(M, () => Object.assign({ stay: '퇴실', clean: '' }, st), { r: doc }, null, T)[0].s, f = n => ({ at: n });
  [['퇴실 → 입실', { ext: f(1), co: f(2), ci: f(3) }, 0], ['퇴실 → 입실 → 퇴실', { ext: f(1), ci: f(2), co: f(3) }, 1], ['룸체인지로 비움', { ext: f(1), co: f(2), start: f(3), done: f(4), rmChg: { at: 5, live: true } }, 1]]
    .forEach(([n, d, co]) => { const x = row(d, { gone: Sv.goneOf('퇴실', d) }); rec('①-2 [연장]했던 방 · ' + n + ' → 연장 · 앞 단계 없이 ' + (co ? '퇴실 완료' : '퇴실 전') + '부터', !x.ext && !x.start && !x.done && !!x.co === !!co, x); });
  rec('①-2 비었는가: 입실한 손님이 있으면 아님, 룸체인지로 나갔으면 맞음', !Sv.goneOf('입실', { ci: f(2) }) && Sv.goneOf('입실', { ci: f(2), rmChg: { at: 3, live: true } }) && !Sv.goneOf('입실', { ci: f(4), rmChg: { at: 3, live: true } }) && !Sv.goneOf('퇴실', { co: f(1) })); }
(async () => {
  const D = OPS.ymd(Date.now()), R = 'main-206', K = Sv.sid(D, R), C = OPS.COL.roomSvc, HK = { role: 'HK', name: '가짜메이드', uid: 'u-h' }, HD = { role: 'HK', name: '가짜부서장', uid: 'u-d' }, FO = { role: 'FO', name: '가짜프론트', uid: 'u-f' }, get = () => St.get(C, K), nap = () => new Promise(r => setTimeout(r, 3));
  const o = (k, n) => ({ kind: k, rtype: 'A', ln: { mode: 'edit', large: n, small: n, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 } });
  await Sv.start(D, R, null, HK); await nap(); await Sv.done(D, R, await get(), HK, 0, 0, o('재실청소', 2)); const a = await get(); await nap();
  await Sv.checkout(D, R, a, FO, { no: '206', b: 'main' }); const b = await get();
  rec('③ [퇴실 완료]만으로는 재실 완료 도장이 그대로(옮기지 않음)', !!b.co && b.done && b.done.large === 2 && !b.was, b);
  rec('③ 화면 단계는 "퇴실 완료"부터', !Sv.outView(b).done && !Sv.outView(b).start && !!Sv.outView(b).co);
  await Sv.undoCheckout(D, R, b, FO); const c = await get(); rec('③ [퇴실 완료 취소] → 재실 완료로 그대로 돌아옴', !c.co && c.done && c.done.at === a.done.at, c); await nap();
  await Sv.checkout(D, R, c, FO, { no: '206', b: 'main' }); await nap(); await Sv.start(D, R, await get(), HD); const d = await get();
  rec('③ 퇴실 정비 [시작] → 옛 재실 기록은 was로, 새 시작이 남음', d.was && d.was.done.large === 2 && !d.done && d.start.uid === 'u-d' && !!d.co, d); await nap();
  let cf = ''; try { await Sv.start(D, R, b, HK); } catch (e) { cf = e.conflict ? 'conflict' : e.message; } rec('③ 옛 화면에서 또 [시작] → 거절(덮어쓰지 않음)', cf === 'conflict' && (await get()).start.uid === 'u-d', cf);
  await Sv.done(D, R, await get(), HD, 0, 0, o('객실청소', 5)); const e = Object.assign({}, await get(), { roomId: R, date: D });
  rec('③ 다 끝나면 입실 가능', Sv.isReady(Sv.outView(e)), e);
  const H = OPS.HkLinen, sn = H.snapFields([e], null).hk; rec('④ 하루 린넨 합 = 재실 2 + 퇴실 5(방 2건)', sn.ln.large === 7 && sn.ln.rooms === 2, sn.ln);
  const cr = OPS.CsvSets && OPS.CsvSets.cleanRows ? OPS.CsvSets.cleanRows({ [D]: [e] }, () => ({ bld: '본관', no: '206' })) : []; rec('④ 청소 CSV 두 줄(재실청소 · 객실청소)', cr.length === 2 && cr.map(x => x.kind).sort().join() === '객실청소,재실청소', cr.map(x => x.kind));
  const SC = ctx.SettleClean, bk = SC.emptyBook(); SC.fromOps(bk, D, [e], [], { rooms: { [R]: { b: 'main', no: '206', type: 'A' } } }, [{ id: D, cleanSheet: { [R]: '재실청소' } }], '2099-01-01'); const L = ((bk.days[D] || {}).main || {}).list || [];
  rec('④ 정산 OPS 비교: 두 건, 청소표와 「종류 다름」 없음', L.filter(x => x.status === 'count').length === 2 && !bk.days[D].main.issues.some(x => x.code === 'kinddiff'), { L, i: (bk.days[D].main || {}).issues });
  // ⑤ 같은 날 세 번: 재실(2) → 퇴실 정비(5) → 새 손님 입실 뒤 나감 → 또 정비(3) — 앞 기록 둘 다 남음
  await nap(); await Sv.checkin(D, R, await get(), FO); await nap(); const left0 = Sv.left; Sv.left = () => true; await Sv.checkout(D, R, await get(), FO, { no: '206', b: 'main' }); await nap(); await Sv.start(D, R, await get(), HD); await nap(); await Sv.done(D, R, await get(), HD, 0, 0, o('객실청소', 3)); Sv.left = left0;
  const g = Object.assign({}, await get(), { roomId: R, date: D }), W = Sv.wasDocs(g).map(x => x.done && x.done.large); rec('⑤ 하루 세 번 치운 방: 앞 기록을 덮어쓰지 않음(오래된 것부터 2 · 5 · 3)', W.join() === '2,5,3', { W, was: g.was });
  const b3 = SC.emptyBook(); SC.fromOps(b3, D, [g], [], { rooms: { [R]: { b: 'main', no: '206', type: 'A' } } }, [{ id: D, cleanSheet: { [R]: '재실청소' } }], '2099-01-01'); rec('⑤ 린넨 합 10 · CSV 3줄 · 정산 비교 3건', H.snapFields([g], null).hk.ln.large === 10 && OPS.CsvSets.cleanRows({ [D]: [g] }, () => ({ bld: '본관', no: '206' })).length === 3 && b3.days[D].main.list.filter(x => x.status === 'count').length === 3);
  console.log(fails ? `결과: 실패 ${fails}` : '결과: 통과'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('[FAIL]', e.stack); process.exit(1); });
