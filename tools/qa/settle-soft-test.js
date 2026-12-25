// 돈이 다른 예약(빨강)과 돈은 맞고 예약표 글자만 고칠 예약(주황)을 나누는지(2026-12-25 Ops 11기). 이름 · 번호 · 금액은 모두 지어낸 값
//   쓰는 법: node settle-soft-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo } = L;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const run = (main, rows) => { const s = L.sync({ main, start: '2026-10-25', days: 75 }, ['2026-10', '2026-11', '2026-12']), f = [L.file('아고다.xlsx', rows)], w = L.scr(), r = w.SettleDaily.run(f, 0, s), w2 = L.scr(), l = w2.SettleMonth.load(f, s); return { w, r, m: l.errors.length ? null : w2.SettleMonth.month('2026-11', 0) }; };
const show = P => P.map(p => `${p.soft ? '주황' : '빨강'} ${p.status} ${p.diff} 「${p.fix}」`).join(' | ') || '없음';
const all = (n, y, soft, re) => ok(y.r.problems.length && y.m.problems.length && y.r.status === '불일치 있음' && y.m.status === '불일치 있음' && y.r.problems.concat(y.m.problems).every(p => p.soft === soft && (!re || re.test(p.fix))), `${n}: 일일 ${show(y.r.problems)} / 월 ${show(y.m.problems)}`);
const A = ['1800005678', 50000, '2026-11-05', '2026-11-06'], G = [503, '2026-11-05', 1, 70000, AG, memo('1800009999')], H = ['1800009999', 70000, '2026-11-05', '2026-11-06'];

all('메모 번호가 틀림', run([[501, '2026-11-05', 1, 50000, AG, memo('1800001234') + '\nX Y'], G], [A, H]), true, /^메모 번호 …1234 → …5678$/);
{ const N = L.HEAD.map(h => ({ [L.HEAD[0]]: '1800005678', [L.HEAD[1]]: 50000, Customer_Name: 'Testname Kim', Total_inclusive_rate: 50000, StayDateFrom: '2026-11-05', StayDateTo: '2026-11-06', Status: '확정' })[h]); all('메모 번호가 틀림(이름은 같음)', run([[501, '2026-11-05', 1, 50000, AG, memo('1800001234') + '\nTestname Kim'], G], [{ raw: N }, H]), true, /^메모 번호 …1234 → …5678$/); }
all('메모에 번호가 없음', run([[501, '2026-11-05', 1, 50000, AG, '아고다 - 시험\nX Y'], G], [A, H]), true, /번호 …5678 적기|^$/);
all('메모 플랫폼이 틀림', run([[501, '2026-11-05', 1, 50000, null, memo('1800005678', '여기어때')], G], [A, H]), true, /^메모 플랫폼 여기어때 → 아고다$/);
all('박수가 다름(금액은 같음)', run([[501, '2026-11-05', 2, 50000, AG, memo('1800005678')], G], [A, H]), true, /확인: 예약표|^$/);
all('금액이 다름', run([[501, '2026-11-05', 1, 60000, AG, memo('1800005678')], G], [A, H]), false);
all('파일에만 있음', run([G], [A, H]), false);
all('예약표에만 있음', run([[501, '2026-11-05', 1, 50000, AG, memo('1800005678')], G], [H, ['1800009998', 70000, '2026-11-20', '2026-11-21', '취소']]), false);
{ const y = run([[501, '2026-11-05', 1, 50000, AG, memo('1800005678')], [502, '2026-11-05', 1, 50000, AG, memo('1800005678')], G], [A, H]); ok(y.r.problems.length && y.r.problems.every(p => !p.soft) && y.m.problems.every(p => !p.soft), '같은 예약을 두 방에 적어 금액이 두 번: 빨강 — ' + show(y.r.problems) + ' / ' + show(y.m.problems)); }
all('뒤 4자리가 같은 다른 번호', run([[501, '2026-11-05', 1, 50000, AG, memo('1800115678') + '\nX Y'], G], [A, H]), true, /…5678 → …00005678\(뒤 4자리는 같고 앞자리가 다름\)$/);
{ const J = L.scr().SettleJudge, l4 = x => l4.full(x).slice(-4); l4.full = x => String(x || ''); const f = (a, b) => (J.softDay({ status: '예약정보 오류', errKind: '예약번호 오기입', sheetResNo: a, resNo: b, sheetAmount: 1, platformAmount: 1 }, l4) || {}).fix; ok(f('1800110077', '1800220077') === '메모 번호 …110077 → …220077' && f('1801000077', '1802000077') === '메모 번호 …1000077 → …2000077' && f('11', '1800220077') === '메모 번호 …11 → …0077', '번호를 다 아는 때는 다른 자리가 보이게: ' + f('1800110077', '1800220077')); }
// 익스피디아 상태 글자 · 지난달부터 묵은 예약
{ const st = t => { const y = run([[501, '2026-11-05', 1, 50000, AG, memo('1800005678')], G], [A.concat(t), H]); return y.r.status + '/' + y.m.status; }; ok(['postStay', 'inHouse', 'preStay', 'Post Stay'].every(t => st(t) === '정상 완료/정상 완료') && /확인 대기/.test(st('somethingNew')), 'postStay · inHouse · preStay는 유효한 예약, 처음 보는 글자는 그대로 모르는 상태: ' + ['postStay', 'inHouse', 'preStay', 'somethingNew'].map(st).join(' ')); }
{ const y = run([[501, '2026-10-30', 2, 40000, AG, memo('1800005678')], [501, '2026-11-01', 2, 40000, AG, memo('1800005678')], G], [H]); ok(y.m.status === '확인 대기' && /10월 체크인 예약 1건/.test(y.m.J.why) && !/자료가 없어/.test(y.m.J.why) && y.m.J.wait.some(x => x.fix === '10월 플랫폼 파일을 함께 올리면 확인됨'), '지난달부터 묵은 예약의 까닭: ' + y.m.status + ' · ' + y.m.J.why); }
// 묵는 중 방을 옮기고 원래 방은 다른 손님에게 판 예약(다음 방은 0원, 같은 번호) — 합친 박수로
{ const mv = n => run([[501, '2026-11-15', 2, 50000, AG, memo('1800005678')], [501, '2026-11-17', 1, 70000, AG, memo('1800009999')], [502, '2026-11-17', n, 0, null, '방 이동 손님\n1800005678 / 2200334455']], [['1800005678', 50000, '2026-11-15', '2026-11-28'], ['1800009999', 70000, '2026-11-17', '2026-11-18']]), y = mv(11), z = mv(5); ok(y.r.status === '정상 완료' && y.m.status === '정상 완료' && z.r.problems.length === 1 && z.r.problems[0].soft, '방을 옮긴 예약: 2박 + 0원 11박 = 13박 맞음 / 2 + 5박은 그대로 다름: ' + show(y.r.problems) + ' / ' + show(y.m.problems) + ' / ' + show(z.r.problems)); }
// 두 달 합은 맞고 달마다 나눈 금액만 다름
{ const y = run([[501, '2026-11-29', 2, 150000, AG, memo('1800005678')], [501, '2026-12-01', 2, 50000, AG, memo('1800005678')], G], [['1800005678', 200000, '2026-11-29', '2026-12-03'], H]); ok(y.r.problems.length === 0 && y.m.problems.length === 1 && y.m.problems[0].soft && y.m.problems[0].fix === '달마다 나눈 금액만 확인', '두 달 합은 맞음 → 주황: ' + show(y.m.problems));
  const z = run([[501, '2026-11-29', 2, 150000, AG, memo('1800005678')], [501, '2026-12-01', 2, 60000, AG, memo('1800005678')], G], [['1800005678', 200000, '2026-11-29', '2026-12-03'], H]); ok(z.m.problems.length && z.m.problems.every(p => !p.soft), '두 달 합도 다름 → 빨강: ' + show(z.m.problems)); }
// 취소된 예약이 두 달 칸으로 남음 = 한 줄
{ const y = run([[501, '2026-11-29', 2, 100000, AG, memo('1800005678')], [501, '2026-12-01', 2, 90000, AG, memo('1800005678')], G], [['1800005678', 190000, '2026-11-29', '2026-12-03', '취소'], H]), P = y.r.problems; ok(P.length === 1 && !P[0].soft && P[0].sheetAmount === 190000 && /2칸 합: 11\/29 100,000원 \+ 12\/01 90,000원/.test(P[0].reason), '취소된 예약 두 칸 → 한 줄 · 빨강: ' + show(P) + ' ' + (P[0] || {}).reason);
  const R = y.w.SettleDaily.daysOf(y.r); ok(!R.some(s => s.rest.length), '한 줄로 합쳐도 「설명 안 됨」이 생기지 않음: ' + JSON.stringify(R.filter(s => s.rest.length).map(s => [s.d, s.rest]))); }
// 취소하고 다시 잡은 예약 — 한 칸에 취소된 번호가 남음
{ const F = [['1800006901', 190000, '2026-11-29', '2026-12-03', '취소'], ['1800002634', 190000, '2026-11-29', '2026-12-03'], H];
  [['둘째 칸', '1800002634', '1800006901', '12/1'], ['첫 칸', '1800006901', '1800002634', '11/29'], ['두 칸 모두', '1800006901', '1800006901', '11/29 · 12/1']].forEach(([n, a, b, at]) => { const y = run([[501, '2026-11-29', 2, 100000, AG, memo(a)], [501, '2026-12-01', 2, 90000, AG, memo(b)], G], F), w = `메모 번호 …6901 → …2634(${at} 칸)`;
    ok(y.r.problems.length === 1 && y.m.problems.length === 1 && [y.r.problems[0], y.m.problems[0]].every(p => p.soft && p.fix === w) && !y.w.SettleDaily.daysOf(y.r).some(s => s.rest.length), `취소 뒤 다시 잡음 · 옛 번호가 ${n}에: 일일 ${show(y.r.problems)} / 월 ${show(y.m.problems)}`); });
  const z = run([[501, '2026-11-29', 2, 100000, AG, memo('1800002634')], [501, '2026-12-01', 2, 80000, AG, memo('1800006901')], G], F); ok(z.r.problems.some(p => !p.soft) && z.m.problems.some(p => !p.soft), '합이 다르면 빨강: ' + show(z.r.problems) + ' / ' + show(z.m.problems)); }
// 날짜 상태 · 판정 말
{ const y = run([[501, '2026-11-05', 1, 50000, AG, memo('1800001234') + '\nX Y'], G], [A, H]), D = y.w.SettleDayState, s = D.of({ d: '2026-11-05', r: y.r, bld: 'all', issues: [], direct: [] }); ok(s.k === 'left' && s.soft && D.vkind(s) === 'wait' && D.sum([s]).kind === 'wait' && s.text === '금액은 맞음 · 고칠 것 1건' && y.w.SettleJudge.tally(y.r.problems).text === '금액은 맞음 · 예약표 고칠 것 1건', '표기만 남은 날: 막지만 주황 — ' + s.text);
  const z = run([[501, '2026-11-05', 1, 60000, AG, memo('1800005678')], G], [A, H]), t = D.of({ d: '2026-11-05', r: z.r, bld: 'all', issues: [], direct: [] }); ok(!t.soft && D.vkind(t) === 'bad', '돈이 다른 날은 빨강'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
