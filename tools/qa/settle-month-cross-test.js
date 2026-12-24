// 달을 넘기는 예약(2026-12-24, 실제 11월 자료에서 나온 거짓 경고 — Ops 11기). 이름 · 번호 · 금액은 모두 지어낸 값
//   쓰는 법: node settle-month-cross-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo, file } = L;
let fail = 0; const ok = (c, m, n) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || n === undefined ? '' : ' — ' + JSON.stringify(n).slice(0, 700))); };
const run = (cells, files, MS, start) => { const s = L.sync({ main: cells, start: start || '2026-10-25', days: 75 }, MS || ['2026-11', '2026-12']), w = L.scr(), r = w.SettleDaily.run(files, 0, s), w2 = L.scr(), l = w2.SettleMonth.load(files, s), m = l.errors.length ? null : w2.SettleMonth.month('2026-11', 0); return { w, r, m }; };
// 표 줄(화면과 같은 길): 그 날의 플랫폼 줄에 풀이를 붙인 뒤
const day = ({ w, r }, d, ch) => { const a = w.SettleLedger.rows(r.byDate, [d], r.fileChs).find(x => x.ch === ch); if (!a) return null; w.SettleExplain.mark(a, r.problems.filter(p => p.date === d && p.chKey === ch).map(p => ['x', (p.sheetAmount || 0) - (p.platformAmount || 0)]).concat(r.items.filter(x => x.d === d && x.ch === ch).map(x => [x.k, x.v]))); return a; };

// ② 두 달 칸으로 나눠 적은 예약 + 파일에 같은 번호의 취소된 옛 줄
{ const y = run([[501, '2026-11-29', 2, 200000, AG, memo('1800000001')], [501, '2026-12-01', 2, 200000, AG, memo('1800000001')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')]],
    [file('아고다.xlsx', [['1800000001', 400000, '2026-11-28', '2026-12-02', '취소'], ['1800000001', 400000, '2026-11-29', '2026-12-03'], ['1800000002', 90000, '2026-11-05', '2026-11-06']])]);
  ok(!y.r.problems.length, '② 나눠 적은 칸 합 = 살아 있는 파일 줄 → 일일 불일치 0(「값 불일치 · 취소건」 아님)', y.r.problems);
  const z = run([[501, '2026-11-29', 2, 200000, AG, memo('1800000001')], [501, '2026-12-01', 2, 190000, AG, memo('1800000001')]], [file('아고다.xlsx', [['1800000001', 400000, '2026-11-28', '2026-12-02', '취소'], ['1800000001', 400000, '2026-11-29', '2026-12-03']])]);
  ok(z.r.problems.length > 0 && z.r.status === '불일치 있음', '② 합이 다르면 그대로 불일치', z.r.status); 
  const q = run([[501, '2026-11-10', 1, 100000, AG, memo('1800000009')]], [file('아고다.xlsx', [['1800000009', 100000, '2026-11-10', '2026-11-11', '취소']])]); ok(q.r.problems.length === 1, '② 정말 취소된 예약은 그대로 「취소건」', q.r.problems); }

// ③ 모두 맞은 날의 표 차이 = 0 (금액은 체크인 날에 모아 견줌), 장부 합계는 그대로
{ const y = run([[501, '2026-11-29', 2, 200000, AG, memo('1800000001')], [501, '2026-12-01', 2, 200000, AG, memo('1800000001')], [502, '2026-11-29', 1, 90000, AG, memo('1800000002')]],
    [file('아고다.xlsx', [['1800000001', 400000, '2026-11-29', '2026-12-03'], ['1800000002', 90000, '2026-11-29', '2026-11-30']])]);
  const a = day(y, '2026-11-29', '아고다'), F = y.w.SettleFlat; ok(!y.r.problems.length && a.sheet === 290000 && a.platform === 490000 && Math.round(a.diff) === 0 && F.cmp(a) === 490000 && a.state === 'ok', '③ 모두 맞은 날: 예약표 칸 290,000 그대로 · 대조한 예약표 490,000 · 차이 0 · 맞음', a);
  const h = y.w.SettleLedger.html([a], () => '', {}); ok(/나눠 적음 \+200,000원/.test(h) && /0원/.test(h), '③ 「나눠 적음」 금액이 줄에 보임', h.slice(0, 200)); }

// ① 지난달부터 묵은 예약: 지난달 예약표가 없으면 「10월 파일에서 찾기」(대조 못 함), 불일치 수에 넣지 않고 정상 완료도 아님
{ const cells = [[501, '2026-10-29', 3, 300000, AG, memo('1800000005')], [501, '2026-11-01', 2, 200000, AG, memo('1800000005')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')], [503, '2026-11-01', 1, 70000, AG, memo('1800000006')]], f = [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000007', 50000, '2026-10-31', '2026-11-01', '취소']])];
  const y = run(cells.slice(0, 3), f); ok(!y.r.problems.length && y.r.status === '확인 대기' && !y.m.problems.length && y.m.lacks.some(x => x.kind === 'prev' && /10월에 체크인한/.test(x.why)) && y.m.status === '확인 대기', '① 10월 예약표 없음: 불일치 0 · 「10월에 체크인한 … 파일을 함께 올리면」 · 확인 대기(정상 완료 아님)', { r: [y.r.status, y.r.problems], m: [y.m.status, y.m.problems, y.m.lacks] });
  const z = run(cells, f, ['2026-10', '2026-11', '2026-12']); ok(z.m.problems.length === 1 && /503/.test(z.m.problems[0].rooms) && !z.m.lacks.some(x => /503/.test(x.rooms)) && z.r.problems.length === 1, '① 10월 예약표가 있으면: 10/31에 비어 있던 방의 11/1 예약은 진짜 불일치로 남음', { m: [z.m.problems, z.m.lacks], r: z.r.problems });
  const q = run([[502, '2026-11-05', 1, 90000, AG, memo('1800000002')], [503, '2026-11-04', 1, 70000, AG, memo('1800000006')], [504, '2026-11-02', 1, 60000, AG, memo('1800000003')]], [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000003', 60000, '2026-11-02', '2026-11-03']])]); ok(q.r.problems.length === 1 && q.m.problems.length === 1, '① 달 중간 예약이 파일에 없으면 그대로 불일치', q.m.problems);
  const t = run(cells.slice(1, 3), [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000008', 50000, '2026-10-05', '2026-10-06']])]); ok(t.m.problems.length >= 1, '① 파일이 10월 초부터 들어 있으면 짐작하지 않고 불일치로 둠', t.m); }

// ④ 총액은 맞고 달 나눔만 1~2원: 확인에서 빠지고 수가 남음 / 3원 이상 · 총액이 다르면 그대로
{ const t = d => run([[501, '2026-11-29', 2, 200000 + d, AG, memo('1800000001')], [501, '2026-12-01', 2, 200000 - d, AG, memo('1800000001')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')]], [file('아고다.xlsx', [['1800000001', 400000, '2026-11-29', '2026-12-03'], ['1800000002', 90000, '2026-11-05', '2026-11-06']])]).m, a = t(2), b = t(50);
  ok(a.rounds.length === 1 && a.rounds[0].v === 2 && !a.problems.length && a.status === '정상 완료', '④ 2원 = 반올림으로 접힘 · 정상 완료 · 1건으로 셈', a);
  ok(!b.rounds.length && b.problems.length === 1, '④ 50원은 그대로 확인', b.problems); }

// 기준 시각
{ const S = L.scr().SettleSheet, at = Date.parse('2026-12-24T08:18:00+09:00'), a = S.stamp(at, Date.parse('2026-12-24T10:00:00+09:00')), b = S.stamp(at, Date.parse('2026-12-24T20:30:00+09:00')), c = S.stamp(at, Date.parse('2026-12-24T23:30:00+09:00'));
  ok(a.at === '12/24 08:18' && !a.old && a.next === '23:00쯤' && b.old && b.next === '23:00쯤' && c.next === '내일 08:00쯤', '기준 시각 · 3시간 넘음 · 다음 받기', [a, b, c]);
  const H = /SETTLE_HOURS = (\[[\d, ]+\])/.exec(require('fs').readFileSync(ROOT + '/tools/gsheet-push/Code.gs', 'utf8')); ok(JSON.stringify(S.HOURS) === JSON.stringify(JSON.parse(H[1])), '화면의 다음 받기 시각 = 구글 스크립트의 시각', H[1]); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
