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
  const h = y.w.SettleLedger.html([a], () => '', {}); ok(/다른 칸 몫 \+200,000원/.test(h) && /0원/.test(h), '③ 「나눠 적음」 금액이 줄에 보임', h.slice(0, 200)); }

// ① 지난달부터 묵은 예약: 지난달 예약표가 없으면 「10월 파일에서 찾기」(대조 못 함), 불일치 수에 넣지 않고 정상 완료도 아님
{ const cells = [[501, '2026-10-29', 3, 300000, AG, memo('1800000005')], [501, '2026-11-01', 2, 200000, AG, memo('1800000005')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')], [503, '2026-11-01', 1, 70000, AG, memo('1800000006')]], f = [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000007', 50000, '2026-10-31', '2026-11-01', '취소']])];
  const y = run(cells.slice(0, 3), f); ok(!y.r.problems.length && y.r.status === '확인 대기' && !y.m.problems.length && y.m.lacks.some(x => x.kind === 'prev' && /10월에 체크인한/.test(x.why)) && y.m.status === '확인 대기', '① 10월 예약표 없음: 불일치 0 · 「10월에 체크인한 … 파일을 함께 올리면」 · 확인 대기(정상 완료 아님)', { r: [y.r.status, y.r.problems], m: [y.m.status, y.m.problems, y.m.lacks] });
  const z = run(cells, f, ['2026-10', '2026-11', '2026-12']); ok(z.m.problems.length === 1 && /503/.test(z.m.problems[0].rooms) && !z.m.lacks.some(x => /503/.test(x.rooms)) && z.r.problems.length === 1, '① 10월 예약표가 있으면: 10/31에 비어 있던 방의 11/1 예약은 진짜 불일치로 남음', { m: [z.m.problems, z.m.lacks], r: z.r.problems });
  const q = run([[502, '2026-11-05', 1, 90000, AG, memo('1800000002')], [503, '2026-11-04', 1, 70000, AG, memo('1800000006')], [504, '2026-11-02', 1, 60000, AG, memo('1800000003')]], [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000003', 60000, '2026-11-02', '2026-11-03']])]); ok(q.r.problems.length === 1 && q.m.problems.length === 1, '① 달 중간 예약이 파일에 없으면 그대로 불일치', q.m.problems);
  const t = run(cells.slice(1, 3), [file('아고다.xlsx', [['1800000002', 90000, '2026-11-05', '2026-11-06'], ['1800000008', 50000, '2026-10-05', '2026-10-06']])]); ok(!t.r.problems.length && t.r.nop && t.r.nop.n === 1 && t.r.nop.d === '2026-11-01' && t.r.status !== '정상 완료' && !t.m.problems.length && t.m.status !== '정상 완료', '① 10월 예약표가 없으면 1일 예약은 「확인 못 함」(불일치도 정상 완료도 아님)', { r: [t.r.status, t.r.nop, t.r.problems], m: t.m.problems }); }

// 1일 거짓 불일치(실제 자료 2차): 파일에 10월 체크인 줄이 섞여 있어도, 10월 묶음에 전날 같은 방 · 같은 플랫폼 칸이 있으면 「지난달부터 묵은 예약」
{ const MS = ['2026-10', '2026-11', '2026-12'], f = [file('아고다.xlsx', [['1800000002', 90000, '2026-11-01', '2026-11-02'], ['1800000008', 50000, '2026-10-05', '2026-10-06'], ['1800000003', 60000, '2026-11-05', '2026-11-06']])], base = [[502, '2026-11-01', 1, 90000, AG, memo('1800000002')], [504, '2026-11-05', 1, 60000, AG, memo('1800000003')], [505, '2026-10-05', 1, 50000, AG, memo('1800000008')]];
  const old = [[501, '2026-10-28', 4, 300000, AG, memo('1800000005')], [501, '2026-11-01', 2, 200000, AG, memo('1800000005')]];
  const y = run(base.concat(old), f, MS, '2026-10-01'), a = day(y, '2026-11-01', '아고다'), s = y.w.SettleDayState.of({ d: '2026-11-01', r: y.r, bld: 'all', issues: [], direct: [] });
  ok(!y.r.problems.filter(p => p.date === '2026-11-01').length && a.n_prev === 1 && Math.round(a.diff) === 0 && Math.round(a.lackS) === 200000 && s.k === 'ok' && /지난달부터 묵은 예약 1건/.test(s.why.join()), '1일: 지난달부터 묵은 예약은 불일치도 막는 것도 아님(파일에 10월 줄이 있어도) · 까닭은 보임', { p: y.r.problems, a, s });
  ok(!y.m.problems.some(p => /501/.test(p.rooms)) && y.m.lacks.some(x => x.kind === 'prev' && /501/.test(x.rooms)), '월: 같은 예약은 「지난달 파일에서 찾기」, 금액 차이에 안 들어감', { p: y.m.problems, l: y.m.lacks });
  const z = run(base.concat([[503, '2026-10-30', 2, 100000, AG, memo('1800000011')], [503, '2026-11-01', 1, 70000, AG, memo('1800000012')]]), f, MS, '2026-10-01'); ok(z.r.problems.some(p => /503/.test(p.room) && p.date === '2026-11-01') && z.m.problems.some(p => /503/.test(p.rooms)), '전날 묵은 손님이 다른 예약번호면 그대로 불일치', { r: z.r.problems, m: z.m.lacks }); }

// 번호 없는 칸(「수동 확인 필요」)도 같은 규칙 · 지난달 예약표를 따로 받은 것(prev)도 봄
{ const f = [file('아고다.xlsx', [['1800000002', 90000, '2026-11-01', '2026-11-02'], ['1800000008', 50000, '2026-10-31', '2026-11-01'], ['1800000003', 60000, '2026-11-05', '2026-11-06']])], no = '아고다 - 시험', cells = [[502, '2026-11-01', 1, 90000, AG, memo('1800000002')], [504, '2026-11-05', 1, 60000, AG, memo('1800000003')], [505, '2026-10-31', 1, 50000, AG, memo('1800000008')], [501, '2026-10-28', 4, 300000, AG, no], [501, '2026-11-01', 2, 200000, AG, no], [503, '2026-11-02', 1, 70000, AG, no]];
  const y = run(cells, f, ['2026-10', '2026-11', '2026-12'], '2026-10-01'), a = day(y, '2026-11-01', '아고다'), S = y.w.SettleSheet;
  ok(!y.m.problems.some(p => /501/.test(p.rooms)) && y.m.lacks.some(x => x.kind === 'prev' && /501/.test(x.rooms)) && y.m.problems.some(p => /503/.test(p.rooms)) && a.n_prev === 1 && !y.r.miss.some(m => m.d === '2026-11-01') && y.r.miss.some(m => m.d === '2026-11-02') && !Math.round(a.diff), '번호 없는 칸: 지난달부터 묵은 것은 빠지고, 달 중간 것은 그대로 확인', { p: y.m.problems, l: y.m.lacks, a, ms: y.r.miss });
  const s = L.sync({ main: cells, start: '2026-10-01', days: 75 }, ['2026-10', '2026-11', '2026-12']), w = L.scr(); w.SettleDaily.run(f, 0, s);
  const c = w.SettleDaily.fileMonths(); ok(c['2026-11'] === 2 && c['2026-10'] === 1, '파일의 달 세기', c);
  const n = S.need({ '2026-10': 31, '2026-11': 1800 }, ['2026-11', '2026-12', '2027-01']), m = S.need({ '2026-09': 500, '2026-10': 480 }, ['2026-11', '2026-12']); ok(n.join() === '2026-10' && m.join() === '2026-08,2026-09,2026-10', '더 받을 달 = 파일의 주된 달과 앞뒤 한 달(섞인 10월 줄 몇 개로 9월까지 넓히지 않음)', { n, m }); }

// 같은 예약을 두 방에 적었고 메모의 플랫폼이 서로 다름: 다른 방 금액을 두 번 빼지 않는다(실제 자료 −292,326원)
{ const M1 = memo('1800000001'), M2 = memo('1800000001', '에어비앤비'), y = run([[501, '2026-11-05', 2, 100001, AG, M1], [502, '2026-11-05', 2, 100001, L.COL['에어비앤비'], M2], [504, '2026-11-20', 1, 50000, AG, memo('1800000009')]], [file('아고다.xlsx', [['1800000001', 100000, '2026-11-05', '2026-11-07'], ['1800000009', 50000, '2026-11-20', '2026-11-21']])]);
  const a = day(y, '2026-11-05', '아고다'), x = y.r.items.filter(i => i.k === '칸 색이 다른 예약'), X = y.w.SettleDayMon.diffs({ day: y.r, mon: y.m, ym: '2026-11', bld: 'all', chKey: c => c, files: ['아고다'], dayDiff: a.diff, monDiff: y.m.totals.diff });
  ok(Math.round(a.diff) === 1 && a.state !== 'rest' && x.length === 2 && x.every(i => Math.abs(i.v) === 100001) && !X.rest, '두 방 · 메모 플랫폼이 다름: 아고다 차이 1원 · 옮긴 금액은 그 방 것만 · 설명 안 됨 0', { a, x, X }); }

// 돈은 맞고 예약번호만 틀림: 같은 날 두 방 칸에 같은 번호 · 파일에는 다른 번호 두 건
{ const go = (a, b, n) => run([[504, '2026-11-20', 1, 50000, AG, memo('1800000009')], [501, '2026-11-09', n || 1, 100000, AG, memo('1800000001')], [502, '2026-11-09', n || 1, 100000, AG, memo('1800000001')]], [file('아고다.xlsx', [['1800000009', 50000, '2026-11-20', '2026-11-21'], ['1800000001', a, '2026-11-09', '2026-11-10'], ['1800000077', b, '2026-11-09', '2026-11-10']])]);
  const y = go(100000, 100000), p = y.r.problems, q = y.m.problems, a = day(y, '2026-11-09', '아고다'), X = y.w.SettleDayMon.diffs({ day: y.r, mon: y.m, ym: '2026-11', bld: 'all', chKey: c => c, files: ['아고다'], dayDiff: a.diff, monDiff: y.m.totals.diff });
  ok(p.length === 1 && p[0].status === '예약번호 고치기' && p[0].roomText === '501 · 502' && /…0001 · …0077/.test(p[0].reason) && a.state !== 'rest' && y.r.status === '불일치 있음', '일일: 세 줄 대신 「예약번호 고치기」 1건 · 두 방 · 파일의 두 번호', { p, a });
  ok(q.length === 1 && q[0].status === 'NUM' && Math.round(q[0].diff) === 0 && /501.*502/.test(q[0].why) && /…0001 · …0077/.test(q[0].why) && y.m.status === '불일치 있음' && !X.rest && !X.basV, '월: 「예약번호 고치기」 1건 · 설명 안 됨 0', { q, X });
  const z = go(100000, 90000), k = go(100000, 100000, 2); ok(!z.r.problems.some(x => x.status === '예약번호 고치기') && !z.m.problems.some(x => x.status === 'NUM') && !k.r.problems.some(x => x.status === '예약번호 고치기') && !k.m.problems.some(x => x.status === 'NUM'), '금액이나 박수가 다르면 그대로 불일치로 둠', { z: z.m.problems, k: k.m.problems }); }

// 두 차이 풀이: 일자별 표(예약 전체) − 플랫폼 표(이 달 밤) = 달을 넘기는 예약, 나머지 0
{ const y = run([[501, '2026-11-29', 4, 400000, AG, memo('1800000001')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')], [503, '2026-11-06', 1, 80000, AG, memo('1800000003')]], [file('아고다.xlsx', [['1800000001', 360000, '2026-11-29', '2026-12-03'], ['1800000002', 100000, '2026-11-05', '2026-11-06'], ['1800000003', 80000, '2026-11-06', '2026-11-07']])]);
  const dd = y.r.problems.reduce((s, p) => s + p.sheetAmount - p.platformAmount, 0), X = y.w.SettleDayMon.diffs({ day: y.r, mon: y.m, ym: '2026-11', bld: 'all', chKey: c => c, files: ['아고다'], dayDiff: dd, monDiff: y.m.totals.diff });
  ok(X.gap === dd - y.m.totals.diff && X.gap && X.crossN === 1 && X.crossV === X.gap && !X.basN && !X.rest && /달을 넘기는 예약 1건/.test(y.w.SettleDayMon.diffLine(X)) && !/설명 안 됨/.test(y.w.SettleDayMon.diffLine(X)), '일자별 차이 − 플랫폼 표 차이 = 달을 넘기는 예약 1건 · 설명 안 됨 0', { dd, t: y.m.totals, X, p: y.m.problems }); }

// ④ 총액은 맞고 달 나눔만 1~2원: 확인에서 빠지고 수가 남음 / 3원 이상 · 총액이 다르면 그대로
{ const t = d => run([[501, '2026-11-29', 2, 200000 + d, AG, memo('1800000001')], [501, '2026-12-01', 2, 200000 - d, AG, memo('1800000001')], [502, '2026-11-05', 1, 90000, AG, memo('1800000002')]], [file('아고다.xlsx', [['1800000001', 400000, '2026-11-29', '2026-12-03'], ['1800000002', 90000, '2026-11-05', '2026-11-06']])]).m, a = t(2), b = t(50);
  ok(a.rounds.length === 1 && a.rounds[0].v === 2 && !a.problems.length && a.status === '정상 완료', '④ 2원 = 반올림으로 접힘 · 정상 완료 · 1건으로 셈', a);
  ok(!b.rounds.length && b.problems.length === 1, '④ 50원은 그대로 확인', b.problems); }

// ⑤ 1박으로 나눈 소수점(총액 ÷ 3박 · 7박)이 달을 넘는 예약 여러 건: 모이면 1~2원이 되어도 「설명 안 됨」 0 · 줄은 「맞음」 — 전체 · 동별 · 일자별 · 두 차이 풀이 모두(11월 실제 자료)
{ const g = (rm, k, n, n1, T, ci, co) => { const C = [], R = []; for (let i = 0; i < k; i++) { const no = '18000' + String(rm + i).padStart(5, '0'); C.push([rm + i, ci, n1, T / n * n1, AG, memo(no)], [rm + i, '2026-12-01', n - n1, T / n * (n - n1), AG, memo(no)]); R.push([no, T, ci, co]); } return [C, R]; };
  const [a, ra] = g(501, 5, 3, 2, 100000, '2026-11-29', '2026-12-02'), [b, rb] = g(301, 6, 7, 3, 200000, '2026-11-28', '2026-12-05'), [c, rc] = g(521, 3, 7, 5, 100000, '2026-11-26', '2026-12-03');
  const chk = (nm, extra, rows, want) => { const s = L.sync({ main: a.concat(c, [[541, '2026-11-05', 1, 90000, AG, memo('1800000002')]], extra), annex: b, start: '2026-10-25', days: 75 }, ['2026-11', '2026-12']), f = [file('아고다.xlsx', ra.concat(rb, rc, [['1800000002', 90000, '2026-11-05', '2026-11-06']], rows))];
    const w = L.scr(), r = w.SettleDaily.run(f, 0, s), w2 = L.scr(); w2.SettleMonth.load(f, s); const m = w2.SettleMonth.month('2026-11', 0), E = w2.SettleExplain;
    ['all', 'main', 'annex'].forEach(B => { const inB = x => B === 'all' || x.bld === B, sheet = w2.SettleSheet.amounts(s.parts, '2026-11', B).rows.reduce((t, x) => t + x.total, 0), plat = (B === 'all' ? m.channels : m.channelsB[B]).reduce((t, x) => t + x.platform_total, 0);
      const why = m.problems.filter(inB).map(p => [p.label, p.sheet - p.plat]).concat(m.items.filter(inB).map(x => [x.k, x.v])), row = { file: true, state: 'ok', sheet, platform: plat, diff: sheet - plat }; E.mark(row, why); const P = E.parts(row, why);
      ok(row.state === 'ok' && P && P.diff === want[B] && P.rest === 0 && P.list.reduce((t, x) => t + Math.round(x.v), 0) === P.diff && !/설명 안 됨/.test(E.line(row, why)) && /소수점/.test(E.line(row, why)) === (want[B] % 1000 !== 0), `⑤ ${nm} · ${B}: 차이 ${want[B]}원 = 까닭 합, 설명 안 됨 0`, { row, P });
      let dd = 0; const bad = Object.keys(r.byDate).filter(d => d < '2026-12').filter(d => { const x = w.SettleLedger.rows(B === 'all' ? r.byDate : r.byDateB[B] || {}, [d], r.fileChs).find(x => x.ch === '아고다'); if (!x) return false; const y = r.problems.filter(p => p.date === d && inB(p)).map(p => ['다름', p.sheetAmount - p.platformAmount]).concat(r.items.filter(x => x.d === d && x.ch === '아고다' && inB(x)).map(x => [x.k, x.v])); w.SettleExplain.mark(x, y); const Q = w.SettleExplain.parts(x, y); dd += x.diff; return x.state === 'rest' || (Q && Q.rest); });
      const X = w2.SettleDayMon.diffs({ day: r, mon: m, ym: '2026-11', bld: B, chKey: c => c, files: ['아고다'], dayDiff: dd, monDiff: row.diff }); ok(!bad.length && !X.rest && X.crossV + X.basV + X.frac === X.gap && !/설명 안 됨/.test(w2.SettleDayMon.diffLine(X)), `⑤ ${nm} · ${B}: 일자별 · 두 차이 풀이도 설명 안 됨 0`, { bad, X });
      const A = w2.SettleSheet.amounts(s.parts, '2026-11', B), Y = w2.SettleDayMon.explain(s.parts, '2026-11', B, A.total, c => c); ok(!Y.rest, `⑤ ${nm} · ${B}: 일일 합 ↔ 월 합 풀이`, Y); }); return m; };
  const m = chk('모두 맞음', [], [], { all: -1, main: -3, annex: 2 }); ok(!m.problems.length && m.status === '정상 완료', '⑤ 불일치 0 · 정상 완료', m.status);
  chk('진짜 차이 5,000원과 함께', [[542, '2026-11-10', 1, 95000, AG, memo('1800000003')]], [['1800000003', 90000, '2026-11-10', '2026-11-11']], { all: 4999, main: 4997, annex: 2 });
  // 까닭 없는 차이는 소수점 까닭이 덮지 않는다
  const E = L.scr().SettleExplain, P = E.parts({ file: true, diff: 2.3 }, [['허용차 안 차이', 1]]); ok(P.rest === 1 && P.list.length === 1, '⑤ 정말 모르는 1원은 그대로 「설명 안 됨」', P); }

// ⑥ 두 동에 걸친 예약(2026-12-25, 11월 실제 자료 — 본관 +n · 신관 −n이 「설명 안 됨」으로 남음): 전체 · 본관 · 신관 모두 월 표 · 날짜 표 · 두 차이 풀이의 남는 금액 0, 일일과 월이 같은 동
{ const no = '1800000101', M = memo(no), F = rows => file('아고다.xlsx', rows.map(r => ({ raw: [r[0], r[1], 'X Y', r[1], r[2], r[3], '확정', r[4] || ''] })), L.HEAD.concat('RoomType'));
  const go = (nm, main, annex, rows, home) => { const s = L.sync({ main: [[540, '2026-11-05', 1, 90000, AG, memo('1800000002')]].concat(main), annex, start: '2026-10-25', days: 75 }, ['2026-11', '2026-12']), f = [F([['1800000002', 90000, '2026-11-05', '2026-11-06']].concat(rows))];
    const w = L.scr(), r = w.SettleDaily.run(f, 0, s), w2 = L.scr(); w2.SettleMonth.load(f, s); const m = w2.SettleMonth.month('2026-11', 0), adj = k => w.SettleFlat.isLack(k) || w.SettleFlat.isAdj(k), left = (d, y) => Math.round(d - y.filter(x => !adj(x[0])).reduce((t, x) => t + x[1], 0)), bad = [];
    ['all', 'main', 'annex'].forEach(B => { const inB = x => B === 'all' || x.bld === B, tot = (a, k) => a.filter(x => (x.ch || x.channel) === '아고다').reduce((t, x) => t + x[k], 0), sheet = tot(w2.SettleSheet.amounts(s.parts, '2026-11', B).rows, 'total'), plat = tot(B === 'all' ? m.channels : m.channelsB[B], 'platform_total');
      const why = m.problems.filter(inB).map(p => ['다름', p.sheet - p.plat]).concat(m.items.filter(inB).map(x => [x.k, x.v])), row = { file: true, state: 'ok', sheet, platform: plat, diff: sheet - plat }; w2.SettleExplain.mark(row, why); if (left(row.diff, why)) bad.push([B, '월', left(row.diff, why)]);
      let dd = 0; Object.keys(r.byDate).filter(d => d >= '2026-11' && d < '2026-12').forEach(d => { const x = w.SettleLedger.rows(B === 'all' ? r.byDate : r.byDateB[B] || {}, [d], r.fileChs).find(x => x.ch === '아고다'); if (!x) return; const y = r.problems.filter(p => p.date === d && inB(p)).map(p => ['다름', (p.sheetAmount || 0) - (p.platformAmount || 0)]).concat(r.items.filter(x => x.d === d && x.ch === '아고다' && inB(x)).map(x => [x.k, x.v])); w.SettleExplain.mark(x, y); dd += x.diff; if (left(x.diff, y)) bad.push([B, d, left(x.diff, y)]); });
      const X = w2.SettleDayMon.diffs({ day: r, mon: m, ym: '2026-11', bld: B, chKey: c => c, files: ['아고다'], dayDiff: dd, monDiff: row.diff }); if (X.rest) bad.push([B, '두 차이', X.rest]); });
    ok(!bad.length, '⑥ ' + nm + ': 남는 금액 0', bad); if (home) ok(r.problems.length && m.problems.length && r.problems.concat(m.problems).every(p => p.bld === home), '⑥ ' + nm + ': 일일 · 월 모두 ' + home, [r.problems.map(p => p.bld), m.problems.map(p => p.bld)]); };
  const D = (d, n) => [no, n, '2026-11-' + d[0], d[1]], ten = ['10', '2026-11-12'], long = ['10', '2026-11-14'], cross = ['29', '2026-12-03'], a = (rm, d, n, x) => [rm, '2026-' + d, n, x, AG, M];
  go('같은 날 두 동 방, 맞음', [a(501, '11-10', 2, 100000)], [a(301, '11-10', 2, 150000)], [D(ten, 250000)]);
  go('같은 날 두 동 방, 다름', [a(501, '11-10', 2, 100000)], [a(301, '11-10', 2, 150000)], [D(ten, 240000)], 'main');
  go('본관 → 신관 옮김, 다름', [a(501, '11-10', 2, 100000)], [a(301, '11-12', 2, 150000)], [D(long, 240000)], 'main');
  go('신관 → 본관 옮김, 다름', [a(501, '11-12', 2, 100000)], [a(301, '11-10', 2, 150000)], [D(long, 240000)], 'annex');
  go('달을 넘기며 동 옮김, 맞음', [a(501, '11-29', 2, 200000)], [a(301, '12-01', 2, 200000)], [D(cross, 400000)]);
  go('달을 넘기며 동 옮김, 다름', [a(501, '11-29', 2, 200000)], [a(301, '12-01', 2, 200000)], [D(cross, 380000)], 'main');
  go('파일 상품명은 신관 · 방은 본관, 다름', [a(501, '11-10', 2, 110000)], [], [D(ten, 100000).concat('신관 디럭스')], 'main');
  go('예약표에 없음 · 상품명 신관', [], [], [D(cross, 400000).concat('신관 디럭스')], 'annex');
  go('예약표에 없음 · 동 모름', [], [], [D(ten, 100000)], '');
  go('번호 하나로 적은 두 예약', [a(501, '11-10', 2, 100000)], [a(301, '11-10', 2, 150000)], [D(ten, 100000), ['1800000199', 150000, '2026-11-10', '2026-11-12']], 'main'); }

// 칸 색이 다른 예약(실제로는 아고다로 맞춰짐) 1건 + 파일에 없는 예약 1건: 서로 지우지 않는다
{ const y = run([[501, '2026-11-05', 1, 100000, L.COL['에어비앤비'], memo('1800000001')], [502, '2026-11-05', 1, 100000, AG, memo('1800000004')], [503, '2026-11-02', 1, 90000, AG, memo('1800000002')], [504, '2026-11-08', 1, 80000, AG, memo('1800000003')]],
    [file('아고다.xlsx', [['1800000001', 100000, '2026-11-05', '2026-11-06'], ['1800000002', 90000, '2026-11-02', '2026-11-03'], ['1800000003', 80000, '2026-11-08', '2026-11-09']])]);
  // 묶음의 칸 플랫폼이 색 기준으로 온 꼴로 바꿔 다시
  const s = L.sync({ main: [[501, '2026-11-05', 1, 100000, AG, memo('1800000001')], [502, '2026-11-05', 1, 100000, AG, memo('1800000004')], [503, '2026-11-02', 1, 90000, AG, memo('1800000002')], [504, '2026-11-08', 1, 80000, AG, memo('1800000003')]], start: '2026-10-25', days: 75 }, ['2026-11', '2026-12']);
  s.parts.forEach(p => p.payload.nights.forEach(n => { if (String(n[1]) === '501') n[4] = '현장결제'; }));
  const f = [file('아고다.xlsx', [['1800000001', 100000, '2026-11-05', '2026-11-06'], ['1800000002', 90000, '2026-11-02', '2026-11-03'], ['1800000003', 80000, '2026-11-08', '2026-11-09']])], w = L.scr(), r = w.SettleDaily.run(f, 0, s), z = { w, r }, a = day(z, '2026-11-05', '아고다'), b = day(z, '2026-11-05', '현장결제');
  ok(a && b && Math.round(a.diff) === 100000 && w.SettleFlat.cmp(a) === 200000 && a.platform === 100000 && b.sheet === 100000 && !Math.round(b.lackS), '칸 색이 다른 예약: 아고다 차이 = 파일에 없는 100,000 그대로(상쇄 없음) · 현장결제 줄은 「대조 못 함」 0', { a, b, p: r.problems.length });
  const w2 = L.scr(), l = w2.SettleMonth.load(f, s), m = w2.SettleMonth.month('2026-11', 0), it = m.items.filter(x => x.k === '칸 색이 다른 예약'); ok(m.totals.diff === 100000 && it.length === 2 && it.reduce((t, x) => t + x.v, 0) === 0, '월: 엔진 차이 100,000 · 칸 색이 다른 예약은 두 줄에서 더하면 0', { t: m.totals, it }); }

// 결정 497: 숨긴 줄 방은 밤 줄에서 빠지고, 확인 못 한 묶음(skip)은 그대로
{ const S = L.scr().SettleSheet, P = h => [{ ym: '2026-11', bld: 'main', payload: { hid: h, nights: [['2026-11-01', 1018, 'sold', 5], ['2026-11-01', 501, 'sold', 7]] } }], n = h => S.visible(P(h))[0].payload.nights.length;
  ok(n({ rooms: ['1018'], n: 1, skip: '' }) === 1 && n({ rooms: [], n: 9, skip: 'many' }) === 2 && n(undefined) === 2, '숨긴 줄 빼기'); }

// 기준 시각
{ const S = L.scr().SettleSheet, at = Date.parse('2026-12-24T08:18:00+09:00'), a = S.stamp(at, Date.parse('2026-12-24T10:00:00+09:00')), b = S.stamp(at, Date.parse('2026-12-24T20:30:00+09:00')), c = S.stamp(at, Date.parse('2026-12-24T23:30:00+09:00'));
  ok(a.at === '12/24 08:18' && !a.old && a.next === '11:00쯤' && b.old && b.next === '23:00쯤' && c.next === '내일 08:00쯤', '기준 시각 · 3시간 넘음 · 다음 받기', [a, b, c]);
  const H = /SETTLE_HOURS = (\[[\d, ]+\])/.exec(require('fs').readFileSync(ROOT + '/tools/gsheet-push/Code.gs', 'utf8')); ok(JSON.stringify(S.HOURS) === JSON.stringify(JSON.parse(H[1])), '화면의 다음 받기 시각 = 구글 스크립트의 시각', H[1]); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
