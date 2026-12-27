// 특이사항 앞머리(유형 · 플랫폼) · 처리 예정일: 쓰고 다시 읽으면 같은 값, 사람이 앞머리를 지울 수 없음, 예전 글도 그대로(대표 지시 537). 지어낸 글
//   쓰는 법: node settle-notes-test.js <저장소>
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = process.argv[2] || path.resolve(__dirname, '../..');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const c = vm.createContext({}); c.window = c; vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/notes.js'), 'utf8'), c); const N = c.SettleNotes;
const err = f => { try { f(); return ''; } catch (e) { return e.message; } }, J = JSON.stringify;
ok(N.TYPES.every(type => ['아고다', 'FLAT 자체예약', '', 'B2B'].every(ch => { const o = { type, ch, text: '손님 취소, 환불 확인 전', due: '2026-11-20' }; return J(N.parse(N.build(o))) === J(o); })), `유형 ${N.TYPES.length} × 플랫폼: 쓰고 다시 읽으면 같은 값`);
ok(N.build({ type: '취소', text: 'x' }).evidence_note === null && N.parse(N.build({ type: '취소', text: 'x' })).due === '', '처리 예정일이 없으면 빈칸(null)');
ok(N.parse(N.build({ type: '취소', ch: '아고다', text: '[요율 변경|트립닷컴] 라고 메일이 옴' })).type === '취소', '내용에 대괄호를 적어도 고른 유형이 그대로');
ok(N.parse(N.build({ type: '취소', ch: '아[고]|다', text: 'x' })).type === '취소', '플랫폼 이름에 구분 글자가 있어도 깨지지 않음');
ok(J(N.parse({ cause: '직접 확인: 쿠팡' })) === J({ type: '', ch: '', text: '직접 확인: 쿠팡', due: '' }) && N.parse({ cause: '[메모] 예전 글' }).text === '[메모] 예전 글', '예전 글은 유형 없이 그대로');
ok(/유형/.test(err(() => N.build({ type: '없는 것', text: 'x' }))) && /내용/.test(err(() => N.build({ type: '취소', text: '  ' }))) && /예정일/.test(err(() => N.build({ type: '취소', text: 'x', due: '2026-02-30' }))), '유형 · 내용 없음 · 없는 날짜는 거절');
const r = N.room('환불 대기', '아고다'); ok(N.build({ type: '환불 대기', ch: '아고다', text: '가'.repeat(r) }).cause.length === 500 && /자까지/.test(err(() => N.build({ type: '환불 대기', ch: '아고다', text: '가'.repeat(r + 1) }))), '앞머리까지 500자, 넘으면 자르지 않고 알림');
ok(J(N.byType([N.build({ type: '취소', text: 'a' }), N.build({ type: '취소', ch: '아고다', text: 'b' }), { cause: '예전' }])) === J([['취소', 2], ['유형 없음', 1]]), '유형별 건수');
// 「잘못 적음」(결정 61 · 35): 지우지 않고 표시만 — 내용 · 예정일 · 상태는 그대로, 건수와 예약 짝에서 빠지고, 되돌리면 처음과 같다
const T0 = (async () => { vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/issues.js'), 'utf8'), c); const I = c.SettleIssues, x = Object.assign({ id: 'a', version: 1, occurred_on: '2026-12-28', kind: 'daily', room: '501', res_last4: '5678', status: '미처리', created_by: 'u1' }, N.build({ type: '환불 대기', ch: '아고다', text: '확인 전', due: '2026-12-30' })), x0 = J([x.cause, x.evidence_note, x.status]), k0 = I.keyOf(x), sent = [], up = async (i, v, p) => { sent.push(p); return { version: v + 1, updated_at: '2026-12-28T01:00:00Z' }; };
  const on = await N.flipOff(x, up, 'u2'); ok(on && N.isOff(x) && !N.isReal(x) && N.isNote(x) && N.loose(x) && N.day([x], '2026-12-28').k === 'todo' && I.keyOf(x) !== k0 && x.updated_by === 'u2' && x.version === 2 && J(Object.keys(sent[0])) === '["evidence_note"]', '잘못 적음: 건수 · 예약 짝에서 빠지고 다른 칸은 바꾸지 않음');
  const h = N.row(x, I.rowOpt(x, { u1: '직원A', u2: '직원B' }, { uid: 'u1' })); ok(/잘못 적음으로 바꿈: 직원B · 12\/28 10:00/.test(h) && /되돌리기/.test(h) && !/data-ntst/.test(h) && /처리 예정 12\/30/.test(h) && !/지남/.test(h), '누가 · 언제가 줄에 남고 [되돌리기]만', h);
  const no = await N.flipOff(x, up, 'u1'); ok(!no && J([x.cause, x.evidence_note, x.status]) === x0 && I.keyOf(x) === k0 && N.isReal(x), '되돌리면 처음과 같음'); const y = { id: 'b', cause: '예전 글', evidence_note: null, created_by: 'u1' }; await N.flipOff(y, up); ok(y.evidence_note === '잘못 적음', '예정일이 없는 줄'); await N.flipOff(y, up); ok(y.evidence_note === null, '〃 되돌리면 빈칸');
  ok(!N.isOff({ evidence_note: '잘못 적음이 아님' }) && N.canOff(x, { uid: 'u1' }) && !N.canOff(x, { uid: 'u3' }) && N.canOff(x, { uid: 'u3', head: true }) && N.canOff(x, { uid: 'u3', owner: true }) && !N.canOff(x, {}) && !N.canOff(x, null), '누를 수 있는 사람 = 적은 본인 · 부서장 · OWNER'); })();
// 시험판 저장: 상태 바꾸기는 읽은 판일 때만
(async () => { await T0; const mem = {}, w = vm.createContext({ console, URLSearchParams, localStorage: { getItem: k => mem[k] || null, setItem: (k, v) => { mem[k] = v; } }, location: { search: '?grade=detail', hostname: '127.0.0.1', pathname: '/settle/', hash: '' }, document: { createElement: () => ({}), head: { appendChild() {} } }, setTimeout }); w.window = w;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/settle-store.js'), 'utf8'), w); const S = await w.SettleStore.ready(), A = (S && S.api) || w.SettleStore.state.api;
  if (!A) { ok(false, '시험판 저장을 열지 못함'); } else { const p = await A.putIssue(Object.assign({ occurred_on: '2026-11-05', kind: 'daily', room: '504' }, N.build({ type: '환불 대기', ch: '아고다', text: '확인 전' }))), u = await A.updateIssue(p.id, 1, { status: '처리' });
    let m = ''; try { await A.updateIssue(p.id, 1, { status: '미처리' }); } catch (e) { m = e.message; } const x = (await A.listIssues('2026-11'))[0];
    ok(u.version === 2 && x.status === '처리' && N.parse(x).type === '환불 대기' && /먼저 고쳤습니다/.test(m), '상태 바꾸기: 판이 오르고, 옛 판으로는 덮어쓰지 않고 알림'); }
  console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0); })();
