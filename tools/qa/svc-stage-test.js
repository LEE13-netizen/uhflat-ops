// 2026-12-18 동시 사용 H2 회귀 시험(docs/동시사용-50명-점검.md): 청소 단계 도장(시작 · 청소 끝 · 완료 · 퇴실 · 입실)은 "아직 없을 때만" 저장(js/svc.js write · expect).
//   ① 두 사람이 같은 방 [청소 완료] → 늦은 사람은 CONFLICT, 앞 사람 린넨 수가 도장에 남음
//   ② 같은 계정이 같은 내용으로 다시 보냄(연결 끊김 뒤 다시 보내기 · 연타) → 실패 안내 없이 "이미 저장됨"
//   ③ 같은 계정이라도 내용이 다르면 CONFLICT  ④ 완료 취소(undoDone) 뒤에는 다시 완료 가능  ⑤ 퇴실 · 입실 · 시작 · 청소 끝도 같은 규칙
// 저장소는 이 기기 저장(js/store.js makeLocalBackend — 서버 ops_merge_if와 같은 비교 규칙). 가짜 자료.
// 사용: node tools/qa/svc-stage-test.js <저장소 경로>
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const ctx = { console, Date, Math, JSON, setTimeout, clearTimeout }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/store.js', 'js/core.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const OPS = ctx.OPS, St = OPS.Store, Sv = OPS.Svc;
const mem = {}; St.useBackend(St.makeLocalBackend({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } }));
const D = '2026-12-02', R = 'main-206', KEY = Sv.sid(D, R), COL = OPS.COL.roomSvc;
const FO = { role: 'FO', name: '가짜프론트', uid: 'u-fo' }, HM = { role: 'HK', name: '가짜하우스맨', uid: 'u-hm' }, HD = { role: 'HK', name: '가짜부서장', uid: 'u-hd' };
const ln = (large, small) => ({ ln: { mode: 'edit', large, small, mq: 0, tq: 0, ms: 0, ts: 0, pc: 1, dc: 1 } });
let fails = 0;
const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${note ? ' — ' + note : ''}`); };
const get = () => St.get(COL, KEY);
const tryIt = async f => { try { await f(); return 'ok'; } catch (e) { return e.conflict ? 'conflict' : 'err:' + (e.message || e); } };

(async () => {
  await Sv.checkout(D, R, null, FO, { no: '206', b: 'main' });
  let cur = await get();
  rec('⑤ 퇴실 두 번째(다른 사람) → CONFLICT', await tryIt(() => Sv.checkout(D, R, null, { role: 'FO', name: '가짜프론트2', uid: 'u-fo2' }, { no: '206', b: 'main' })) === 'conflict');
  await Sv.start(D, R, cur, HM); cur = await get();
  rec('⑤ 청소 시작 두 번째(다른 사람) → CONFLICT', await tryIt(() => Sv.start(D, R, null, HD)) === 'conflict');
  // ① 두 사람이 화면 사본(cur)이 같은 채 [청소 완료]
  const c0 = await get();
  const [a, b] = await Promise.all([tryIt(() => Sv.done(D, R, c0, HM, 0, 0, ln(2, 2))), tryIt(() => Sv.done(D, R, c0, HD, 0, 0, ln(4, 3)))]);
  cur = await get();
  rec('① 동시 [청소 완료] → 한 사람만 저장, 다른 사람은 CONFLICT', [a, b].sort().join(',') === 'conflict,ok', `하우스맨 ${a} · 부서장 ${b}`);
  rec('① 먼저 저장한 사람의 린넨 수가 도장에 그대로', cur.done && ((cur.done.uid === 'u-hm' && cur.done.large === 2) || (cur.done.uid === 'u-hd' && cur.done.large === 4)), cur.done ? `${cur.done.by} 바스${cur.done.large}` : '도장 없음');
  rec('① 이력 "청소 완료" 1줄', (cur.log || []).filter(x => /^청소 완료/.test(x.act)).length === 1);
  // ② 같은 사람 · 같은 내용 다시 보냄
  const who = cur.done.uid === 'u-hm' ? HM : HD, same = cur.done.uid === 'u-hm' ? ln(2, 2) : ln(4, 3);
  let r2 = null; const res = await tryIt(async () => { r2 = await Sv.done(D, R, c0, who, 0, 0, same); });
  rec('② 같은 계정 · 같은 내용 다시 보내기 → 실패 안내 없음(이미 저장)', res === 'ok' && r2 && r2.done && r2.done.uid === who.uid, res);
  rec('② 다시 보내도 이력은 늘지 않음', ((await get()).log || []).filter(x => /^청소 완료/.test(x.act)).length === 1);
  // ③ 같은 계정 · 다른 내용
  rec('③ 같은 계정이라도 린넨 수가 다르면 CONFLICT', await tryIt(() => Sv.done(D, R, c0, who, 0, 0, ln(9, 9))) === 'conflict');
  // ④ 완료 취소 뒤 다시 완료
  cur = await get(); await Sv.undoDone(D, R, cur, HD); cur = await get();
  rec('④ 완료 취소 뒤 다시 [청소 완료] 저장됨', await tryIt(() => Sv.done(D, R, cur, HD, 0, 0, ln(3, 3))) === 'ok' && (await get()).done.large === 3);
  // ⑤ 청소 끝 · 입실
  const R2 = 'main-207', K2 = Sv.sid(D, R2);
  await Sv.cleaned(D, R2, null, HM, ln(1, 1));
  rec('⑤ 청소 끝 두 번째(다른 사람) → CONFLICT', await tryIt(() => Sv.cleaned(D, R2, null, HD, ln(2, 2))) === 'conflict');
  await Sv.checkin(D, R2, await St.get(COL, K2), FO);
  rec('⑤ 입실 두 번째(다른 사람) → CONFLICT', await tryIt(() => Sv.checkin(D, R2, null, { role: 'FO', name: '가짜프론트2', uid: 'u-fo2' })) === 'conflict');
  rec('⑤ 입실 취소 뒤 다시 입실 저장됨', await tryIt(async () => { await Sv.uncheckin(D, R2, await St.get(COL, K2), FO); await Sv.checkin(D, R2, await St.get(COL, K2), FO); }) === 'ok');
  // ⑥ 2026-12-29 604 카드 [취소]: 한 단계씩 · 이력 이름이 채팅 자동 글 규칙(0075)에서 "↩ 취소"에만 맞는가("청소 시작 취소"라고 지으면 규칙 11에 먼저 걸려 "▶ 청소 시작"이 또 올라간다)
  const sql = fs.readFileSync(path.join(root, 'supabase/migrations/0075_work_chat_auto.sql'), 'utf8'), RU = [...sql.matchAll(/^\s*\((\d+), 'roomSvc', null, '([^']+)', '(\w+)'/gm)].map(m => [+m[1], new RegExp(m[2]), m[3]]).sort((a, c) => a[0] - c[0]);
  const T = Date.now(), me = { uid: 'u-m', by: '가짜메이드', role: 'HK' }, at = n => Object.assign({ at: T + n * 1000 }, me), P = { role: 'HK', name: '가짜메이드', uid: 'u-m' }, acts = [], R3 = 'main-208', K3 = Sv.sid(D, R3);
  const walk = async (type, s0) => { await St.set(COL, K3, Object.assign({ date: D, roomId: R3 }, s0)); for (let i = 0; i < 9; i++) { const s = await get3(), b = Sv.backOf({ id: R3, type, s }, P, false); if (!b) return; if (b.stop) { acts.push('막힘:' + b.stop); return; } await Sv.back(D, R3, s, P, b); acts.push((await get3()).log[0].act); } };
  const get3 = () => St.get(COL, K3);
  await walk('out', { co: at(-600), start: at(0), cleaned: at(10), inspM: at(20), insp: at(30), done: at(40) }); await walk('out', { co: at(0), start: at(1) }); await walk('stay', { start: at(0), done: at(9), ext: at(-9) });   // 마지막 = [연장]한 방(602, 재실 줄)
  rec('⑥ 한 단계씩: 퇴실 5단계 · 손님 나감+시작 한 번 · 재실 2단계', acts.join('|') === '완료 취소|인스펙 취소|인스펙 체크 취소|청소 끝 취소|시작 취소|손님 나감 · 시작 취소|완료 취소|시작 취소', acts.join('|'));
  const bad = acts.filter(l => (RU.find(r => r[1].test(l)) || [])[2] !== 'svc_cancel'); rec('⑥ 취소 이력은 모두 채팅 "↩ 취소" 글로만', RU.length >= 12 && !bad.length, bad.join());
  console.log('결과:', fails ? '실패 ' + fails : '통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('[FAIL] Error', e && e.stack || e); console.log('결과: 실패'); process.exit(1); });
