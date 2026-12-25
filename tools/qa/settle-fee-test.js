// 실제 수수료 요율(대표 결정 517 = 가, 2026-12-25) — 부킹은 「예약 날짜」로 19.69% · 20.5%, 익스피디아는 18% · 25% 중 예약표와 맞는 쪽. 이름 · 번호 · 금액은 모두 지어낸 값
//   쓰는 법: node settle-fee-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo } = L, crypto = require('crypto');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const xls = (name, rows) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'S'); const b = X.write(wb, { type: 'buffer', bookType: 'xlsx' }); return { name, bytes: new Uint8Array(b), sha256: crypto.createHash('sha256').update(b).digest('hex') }; };
const HB = ['예약 번호', '예약자', '체크인', '체크아웃', '예약 날짜', '예약 상태', '요금', '수수료율', '수수료 금액'], HE = ['예약 ID', '확인 번호', '투숙객', '예약 금액', '체크인', '체크아웃', '상태'];
const bk = rows => xls('부킹.xlsx', [HB].concat(rows.map(([no, raw, ci, co, on, st]) => [no, 'T G', ci, co, on, st || 'ok', raw, 18, Math.round(raw * 0.18)])));
const ex = (rows, paid) => xls('익스.xlsx', [paid ? HE.concat([null, '총지불금']) : HE].concat(rows.map(([no, raw, ci, co, p, st]) => [no, 'C' + no, 'T G', raw, ci, co, st || '예약됨'].concat(paid ? [null, p === undefined ? null : p] : []))));
const run = (main, files, M) => { const s = L.sync({ main, start: '2026-10-25', days: 75 }, ['2026-10', '2026-11', '2026-12']), w = L.scr(), r = w.SettleDaily.run(files, 0, s), rows = w.OPS.Settle.recon.state().platformFilesData.map(e => e.rows), w2 = L.scr(), l = w2.SettleMonth.load(files, s); return { w, r, rows, m: l.errors.length ? null : w2.SettleMonth.month(M || '2026-11', 0) }; };
const say = y => `일일 ${y.r.status} · 월 ${y.m && y.m.status}` + (y.r.problems.length ? ' · ' + y.r.problems.map(p => p.diff + ' ' + p.reason).join(' | ') : '') + (y.m && y.m.problems.length ? ' / ' + y.m.problems.map(p => p.diff + ' ' + p.why).join(' | ') : '');
const good = (n, y) => ok(y.r.status === '정상 완료' && y.m && y.m.status === '정상 완료' && y.r.channels.every(c => Math.abs(c.diff) <= 1), n + ': ' + say(y));
const bad = (n, y, d, re) => ok(y.r.status === '불일치 있음' && y.m.status === '불일치 있음' && y.r.problems.length === 1 && y.m.problems.length === 1 && y.r.problems[0].diff === d && y.m.problems[0].diff === d && (!re || re.test(y.r.problems[0].reason) && re.test(y.m.problems[0].why)), n + ': ' + say(y));
const B = '부킹닷컴', E = '익스피디아', pay = (g, f) => `부킹닷컴 - 시험\n4100000001\nBooking.com을 통한 결제 ₩${g}\n계좌이체 ₩${f}`;

// 부킹
good('부킹 예약일 10/31 = 20.5% · 11/1 = 19.69%', run([[501, '2026-11-03', 1, 79500, null, memo('4100000001', B)], [502, '2026-11-03', 1, 80310, null, memo('4100000002', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-10-31 23:59:00'], ['4100000002', 100000, '2026-11-03', '2026-11-04', '2026-11-01 00:00:10']])]));
bad('부킹 파일 수수료율 칸(18%)대로 적으면 다름', run([[501, '2026-11-03', 1, 82000, null, memo('4100000001', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-11-02']])]), 1690);
good('부킹 메모에 다른 계좌이체 금액이 있어도 요율과 맞으면 정상(일일 = 월)', run([[501, '2026-11-03', 1, 80310, null, pay(100000, 18000)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-11-02']])]));
bad('부킹 요율과 다르고 메모와 맞으면 정상으로 넘기지 않음', run([[501, '2026-11-03', 1, 78000, null, pay(100000, 22000)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-11-02']])]), -2310, /^요율 다름 · 메모 금액과는 맞음/);
{ const y = run([[501, '2026-11-03', 1, 78000, null, memo('4100000001', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-11-02']])]); ok(!/실제 수수료율이 달라/.test(say(y)), '이제 맞지 않는 말("예약건마다 실제 수수료율이 달라")을 보이지 않음'); }
{ const y = run([[501, '2026-11-03', 1, 82000, null, memo('4100000001', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', null]])]); good('부킹 예약일이 빈 줄은 예전처럼 파일 수수료', y); ok(y.r.rates.noRate === 1 && y.m.rates.noRate === 1 && /예약일 없는 부킹 1줄은 파일 수수료로/.test(y.w.SettlePlatDefs.rateText(y.r.rates)), '예약일 없는 줄 수를 보임'); }
bad('부킹 예약일 없고 금액도 다르면 까닭을 밝힘', run([[501, '2026-11-03', 1, 80000, null, memo('4100000001', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '']])]), -2000, /예약일 없음 — 요율 못 정함/);
good('부킹 달 걸친 예약(두 칸)', run([[501, '2026-11-29', 2, 80310, null, memo('4100000001', B)], [501, '2026-12-01', 2, 80310, null, memo('4100000001', B)]], [bk([['4100000001', 200000, '2026-11-29', '2026-12-03', '2026-11-05']])]));
{ const y = run([[501, '2026-11-03', 1, 80310, null, memo('4100000001', B)]], [bk([['4100000001', 100000, '2026-11-03', '2026-11-04', '2026-11-02'], ['4100000009', 100000, '2026-11-03', '2026-11-04', '2026-11-02', 'cancelled_by_guest']])]); good('부킹 취소 줄이 섞여도 요율이 밀리지 않음', y); ok(y.rows[0][1].cancelled && y.rows[0][1].amount === 82000, '취소 줄은 그대로'); }

// 익스피디아
{ const y = run([[501, '2026-11-05', 1, 82000, null, memo('9900001', E)], [502, '2026-11-05', 1, 75000, null, memo('9900002', E)]], [ex([['9900001', 100000, '2026-11-05', '2026-11-06'], ['9900002', 100000, '2026-11-05', '2026-11-06']])]);
  good('익스 18% · 25%', y); ok([y.r, y.m].every(x => x.rates.n25 === 1 && x.rates.v25 === 75000) && y.r.files[0].total === 157000, '25% 예약은 늘 따로 셈 · 파일 합계도 같은 요율: ' + y.w.SettlePlatDefs.rateText(y.r.rates)); }
bad('익스 둘 다 아니면 18% 기준 차이', run([[501, '2026-11-05', 1, 70000, null, memo('9900001', E)]], [ex([['9900001', 100000, '2026-11-05', '2026-11-06']])]), -12000);
bad('익스 총지불금과만 맞으면 확인에 남김', run([[501, '2026-11-05', 1, 70000, null, memo('9900001', E)]], [ex([['9900001', 100000, '2026-11-05', '2026-11-06', 70000]], true)]), -12000, /^요율 다름 · 총지불금과는 맞음/);
good('익스 요율이 총지불금보다 먼저', run([[501, '2026-11-05', 1, 75000, null, memo('9900001', E)]], [ex([['9900001', 100000, '2026-11-05', '2026-11-06', 82000]], true)]));
good('익스 25% 달 걸친 예약(두 칸)', run([[501, '2026-11-29', 2, 75000, null, memo('9900001', E)], [501, '2026-12-01', 2, 75000, null, memo('9900001', E)]], [ex([['9900001', 200000, '2026-11-29', '2026-12-03']])]));
good('익스 25% 번호 하나에 방 둘', run([[501, '2026-11-05', 1, 75000, null, memo('9900001', E)], [502, '2026-11-05', 1, 75000, null, memo('9900001', E)]], [ex([['9900001', 200000, '2026-11-05', '2026-11-06']])]));
{ const y = run([[501, '2026-11-05', 1, 75000, null, memo('9900001', E)]], [ex([['9900001', 100000, '2026-11-05', '2026-11-06']])]), d = y.w.SettleDaily.run([ex([['9900001', 100000, '2026-11-05', '2026-11-06']])], 0, L.sync({ main: [[501, '2026-11-05', 1, 82000, null, memo('9900001', E)]], start: '2026-10-25', days: 75 }, ['2026-11'])); ok(d.status === '정상 완료' && d.rates.n25 === 0, '예약표를 고친 뒤 다시 대조하면 요율도 다시 정함: ' + d.status); }

// 다른 플랫폼 · 파일 방식
{ const y = run([[501, '2026-11-03', 1, 50000, AG, memo('1800000001')]], [L.file('아고다.xlsx', [['1800000001', 50000, '2026-11-03', '2026-11-04']])]); good('아고다는 그대로', y); ok(y.rows[0][0].rate === undefined && y.r.rates.n25 === 0, '다른 플랫폼 줄에는 요율을 붙이지 않음'); }
{ const w = L.scr(), F = ex([['9900001', 100000, '2026-11-05', '2026-11-06']]), A = w.OPS.Settle.recon; A.addPlatform(F.bytes, F.name); A.setInputs({ sheetCells: [] }); A.runMonth('2026-11', 0); ok(A.state().platformFilesData[0].rows[0].amount === 82000, '예약표 칸이 없으면 18% 기준'); }
{ const S = L.scr().SettlePlatDefs.sign; ok(S([{ channel: '부킹닷컴' }]).length === 1 && S([{ channel: '아고다' }]).length === 0, '부킹 · 익스 파일만 저장 열쇠에 요율을 더함(요율이 바뀌면 새로 저장)'); }
// 끝수: 부킹은 1원까지만, 익스는 엔진 규칙대로 — 맞다고 본 건수와 합을 늘 보임
{ const F = bk([['4100000001', 100005, '2026-11-03', '2026-11-04', '2026-11-02']]), y = run([[501, '2026-11-03', 1, 80315, null, memo('4100000001', B)]], [F]); good('부킹 1원 끝수', y); ok([y.r, y.m].every(x => x.rates.ends === 1 && x.rates.endV === 1), '부킹 끝수 1건 1원을 셈: ' + y.w.SettlePlatDefs.rateText(y.r.rates));
  const z = run([[501, '2026-11-03', 1, 803098, null, memo('4100000001', B)]], [bk([['4100000001', 1000000, '2026-11-03', '2026-11-04', '2026-11-02']])]); bad('부킹 2원은 다름', z, -2); ok(z.r.rates.ends === 0, '다른 예약은 끝수로 세지 않음');
  const x = run([[501, '2026-11-05', 1, 819970, null, memo('9900001', E)]], [ex([['9900001', 1000000, '2026-11-05', '2026-11-06']])]); ok(x.r.status === '정상 완료' && x.r.rates.ends === 1 && x.r.rates.endV === 30 && x.m.rates.endV === 30, '익스 끝수 30원은 지금 규칙대로 맞음 · 건수와 합을 보임: ' + say(x)); }
// 메모 번호가 없거나 틀린 부킹도 1원 끝수는 같은 규칙(금액 차이로 나오지 않음)
[['번호 없음', '부킹닷컴 - 시험\nTestname Kim'], ['번호 틀림', memo('4100000077', B) + '\nTestname Kim']].forEach(([n, m]) => { const F = [xls('부킹.xlsx', [HB, ['4100000001', 'Testname Kim', '2026-11-03', '2026-11-04', '2026-11-02', 'ok', 100005, 18, 18001], ['4100000002', 'T G', '2026-11-05', '2026-11-06', '2026-11-02', 'ok', 100000, 18, 18000]])], y = run([[501, '2026-11-03', 1, 80315, null, m], [502, '2026-11-05', 1, 80310, null, memo('4100000002', B)]], F); ok(y.r.problems.concat(y.m.problems).every(p => !p.diff && !/요율 다름/.test(p.reason || p.why)) && y.r.rates.ends === 1, '부킹 1원 · ' + n + ': ' + say(y).slice(0, 200)); });
// 웹베즈도 1원 끝수는 같은 규칙(메모 번호가 있을 때 · 없을 때), 2원은 그대로 다름
{ const WZ = ['Confirmation', 'Supplier Ref', 'Guest', 'Check-In', 'Check-Out', 'Total', 'Status'], go = (a, m) => run([[501, '2026-11-03', 1, a, null, m]], [xls('웹베즈.xlsx', [WZ, ['HTL-WBD-10020030', 'R1', 'Testname Kim', '2026-11-03', '2026-11-04', 90000, 'Confirmed']])]), wm = memo('HTL-WBD-10020030', '웹베즈'), a = go(89999, wm), b2 = go(89998, wm), n = go(90001, '웹베즈 - 시험\nTestname Kim'), f = go(90000.4, wm), f2 = go(89999.6, '웹베즈 - 시험\nTestname Kim'); ok(!f.r.problems.length && !f.m.problems.length && f2.r.problems.concat(f2.m.problems).every(p => p.soft), '웹베즈 0.4원(예약표에 소수): ' + say(f).slice(0, 90) + ' · ' + say(f2).slice(0, 90)); ok(!a.r.problems.length && !a.m.problems.length && a.r.rates.ends === 1 && b2.r.problems.some(p => p.diff === -2) && n.r.problems.concat(n.m.problems).every(p => !p.diff), '웹베즈 1원: ' + say(a).slice(0, 80) + ' · 2원: ' + say(b2).slice(0, 90)); }
// 익스 번호: 「확인 번호」가 적혔거나 메모에 다른 번호가 먼저 있어도 같은 예약
{ const F = [xls('익스.xlsx', [HE, ['9900001', '26200001', 'T G', 100000, '2026-11-05', '2026-11-06', '예약됨'], ['9900002', '26200002', 'T G', 100000, '2026-11-05', '2026-11-06', '예약됨']])], b2 = [502, '2026-11-05', 1, 75000, null, memo('9900002', E)];
  good('익스 메모에 확인 번호만', run([[501, '2026-11-05', 1, 82000, null, memo('26200001', E)], b2], F));
  good('익스 메모에 다른 번호와 확인 번호', run([[501, '2026-11-05', 1, 82000, null, memo('77700123\n26200001', E)], b2], F));
  { const y = run([[501, '2026-11-05', 1, 82000, null, memo('77700123', E)], b2], F); ok(y.r.status !== '정상 완료' && y.m.status !== '정상 완료', '익스 어느 번호와도 다르면 그대로 확인: ' + say(y).slice(0, 80)); }
  { const y = run([[501, '2026-11-05', 1, 60000, null, memo('26200001', E)], b2], F); bad('익스 확인 번호로 맞춰도 금액이 다르면 다름', y, -22000); } }
// 엑셀로 열었다 저장해 예약번호가 「2.02611E+13」으로 바뀐 CSV
{ const H = ['Itinerary ID', 'Check In', 'Check Out', 'Guests', 'Status', 'Net Fare'], N = ['20261100000001', '20261100000002'], R = f => N.map((n, i) => [f(n, i), '2026-11-03', '2026-11-04', 'T G', 'CONFIRMED', 50000 + i]);
  const csv = rows => { const b = Buffer.from([H].concat(rows).map(r => r.join(',')).join('\n')); return { name: 't.csv', bytes: new Uint8Array(b), sha256: crypto.createHash('sha256').update(b).digest('hex') }; };
  const M = [[501, '2026-11-03', 1, 50000, null, memo(N[0], '트래블로카')], [502, '2026-11-03', 1, 50001, null, memo(N[1], '트래블로카')], [503, '2026-11-03', 1, 50000, AG, memo('1800000001')]], AGF = L.file('아고다.xlsx', [['1800000001', 50000, '2026-11-03', '2026-11-04']]), SC = /엑셀로 열었다 저장해 예약번호가 지워졌습니다 — 사이트에서 다시 받아 바로 올려 주세요/;
  const y = run(M, [csv(R((n, i) => (i ? n : '2.02611E+13'))), AGF]); ok(y.r.files[0].kind === 'bad' && SC.test(y.r.files[0].msg) && y.r.status !== '정상 완료' && y.m.status !== '정상 완료' && !y.r.problems.length && y.rows.length === 1, '한 줄이라도 예약번호가 지워진 파일은 맞추지 않고 다시 받게 함(다른 파일은 계속): ' + y.r.files[0].msg);
  const z = run(M, [csv(R(() => '2.02611E+13'))]); ok(SC.test(z.r.errors[0]) && !z.m, '그 파일뿐이면 멈춤');
  good('번호가 온전한 CSV는 그대로', run(M, [csv(R(n => n)), AGF])); good('번호가 숫자 칸인 엑셀 파일은 그대로(보이는 글자만 E+)', run(M, [xls('t.xlsx', [H].concat(R(Number))), AGF]));
  const b = L.scr().OPS.Settle.recon, bb = Buffer.from('\uFEFF' + [HB, ['4.1E+9', 'T', '2026-11-03', '2026-11-04', '2026-11-02', 'ok', 100000, 18, 18000]].map(r => r.join(',')).join('\n')); ok(b.addPlatform(new Uint8Array(bb), 'b.csv').alerts.some(a => SC.test(a)), '다른 플랫폼(부킹)도 같음'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
