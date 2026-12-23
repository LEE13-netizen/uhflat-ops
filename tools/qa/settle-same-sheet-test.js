// 재검수 ③ C8 · C12 · C13 · C14 — 「예약표」 금액은 플랫폼 파일을 올리기 전 · 뒤 원 단위로 같다(일일 · 월, 전체 · 본관 · 신관), 빠진 예약 · 나뉜 차이는 풀이가 있다. 지어낸 값만
//   쓰는 법: node settle-same-sheet-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, COL, memo, file } = L;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const r1 = [501, '2026-12-10', 1, 100000, AG, memo('1800000001')], p1 = ['1800000001', 100000, '2026-12-10', '2026-12-11'], d = '2026-12-10';
const sums = o => { const s = {}; Object.keys(o).forEach(k => Object.keys(o[k]).forEach(c => { const e = o[k][c]; if (e.sheet) s[k + '|' + c] = Math.round(e.sheet) + '/' + e.n_all; })); return JSON.stringify(Object.keys(s).sort().map(k => [k, s[k]])); };
const same = ({ w, s, r }) => ['all', 'main', 'annex'].every(b => sums(w.SettleLedger.sheetByCheckin(s.parts, r.range.from, r.range.to, c => w.OPS.Settle.recon.findChannelDef(c) || c, b)) === sums(b === 'all' ? r.byDate : r.byDateB[b]));
const rest = ({ w, r }, bld) => { const out = []; Object.keys(r.byDate).forEach(k => w.SettleLedger.rows({ x: (bld ? r.byDateB[bld] : r.byDate)[k] || {} }, ['x'], r.fileChs).forEach(a => { const P = w.SettleExplain.parts(a, r.problems.filter(p => p.date === k && p.chKey === a.ch && (!bld || p.bld === bld)).map(p => ['', (p.sheetAmount || 0) - (p.platformAmount || 0)]).concat(r.items.filter(x => x.d === k && x.ch === a.ch && (!bld || x.bld === bld)).map(x => [x.k, x.v]))); if (P && P.rest) out.push(k + a.ch + P.rest); })); return out; };

const B8 = { main: [r1, [502, d, 1, 88000, COL['에어비앤비'], '에어비앤비 - 시험\n\nHMABCD1234'], [503, d, 1, 77000, null, '현장결제 - 시험'], [504, d, 1, 66000, null, null]], annex: [[301, d, 1, 99000, AG, null]], misc: { main: [[d, 30000]] } };
{ const x = L.day(B8, [file('아고다.xlsx', [p1])]), { r, w } = x, a = r.byDate[d], tot = Object.values(a).reduce((n, e) => n + e.sheet, 0);
  ok(same(x) && tot === 394000, 'C8 일일: 파일을 올려도 예약표 금액 · 예약 수 그대로(전체 · 본관 · 신관) — ' + tot);
  ok(r.miss.length === 1 && r.miss[0].amt === 99000 && r.miss[0].bld === 'annex' && r.status === '확인 대기' && w.SettleLedger.rows({ x: a }, ['x'], r.fileChs).find(e => e.ch === '아고다').state === 'lack' && !rest(x).length, 'C8 번호 없는 아고다 99,000 = 「대조 못 함」(맞음 아님) · 차이 풀이 됨 · ' + r.status);
  const st = c => w.SettleLedger.rows({ x: a }, ['x'], r.fileChs).find(e => e.ch === c).state; ok(st('에어비앤비') === 'nofile' && st('현장결제') === 'nonplat' && st('기타 결제') === 'nonplat', 'C8 파일 없는 플랫폼 · 현장결제 · 기타 결제가 표에 남음');
  const U = w.SettleLedger.unsorted(x.s.parts, q => q === d, 'all', 'ci'), Ua = w.SettleLedger.unsorted(x.s.parts, q => q === d, 'annex', 'night'); ok(U.n === 1 && U.a === 66000 && !Ua.n && /66,000원/.test(w.SettleLedger.unsortedHtml(U)), 'C13 색 · 메모 없는 금액 = 합계에 넣지 않고 「구분 없는 금액 1칸 · 66,000원」');
  const D = w.SettleDayState.of({ d, r, bld: 'all', issues: [] }); ok(D.k === 'pre' && /대조 못 함 1건/.test(D.why.join()), 'C8 그날 완료 상태는 일치가 아님: ' + D.text + '(' + D.why.join() + ')'); }
{ const { m, w, s } = L.month(B8, [file('아고다.xlsx', [p1])]), SA = w.SettleSheet.amounts(s.parts, '2026-12', 'all');
  ok(SA.total === 394000 && m.miss.length === 1 && m.miss[0].amt === 99000 && m.items.reduce((a, x) => a + x.v, 0) === 99000 && m.verdict !== 'ok' && m.status === '확인 대기', 'C12 월: 번호 없는 99,000이 풀이 · 대조 못 함에 있음 · ' + m.status); }
[['월 경계', [[501, '2026-12-30', 2, 200000, AG, memo('1800000001')], [501, '2027-01-01', 1, 100000, AG, memo('1800000001')]], ['1800000001', 300000, '2026-12-30', '2027-01-02']],
  ['방 옮김', [r1, [502, '2026-12-11', 1, 100000, AG, memo('1800000001')]], ['1800000001', 200000, '2026-12-10', '2026-12-12']]].forEach(([n, main, p]) => {
  const x = L.day({ main }, [file('아고다.xlsx', [p])]); ok(x.r.status === '정상 완료' && x.r.items.length === 2 && x.r.items.reduce((a, i) => a + i.v, 0) === 0 && /합계는 맞음/.test(x.r.items[0].k) && !rest(x).length && same(x), 'C12 일일 ' + n + ': −/+100,000이 「나눠 적음(합계는 맞음)」으로 풀림, 설명 안 됨 0'); });
{ const f = [file('아고다.xlsx', [p1.concat('취소')])], x = L.day({ main: [r1] }, f), a = x.r.byDate[d]['아고다'], { m } = L.month({ main: [r1] }, f);
  ok(a.sheet === 100000 && a.platform === 0 && a.n_bad === 1 && m.totals.sheet === 100000 && m.totals.platform === 0 && !rest(x).length, 'C14 취소인데 매출 남음: 일일 · 월 모두 예약표 100,000 · 파일 0(차이 +100,000)'); }
{ const x = L.day({ main: [r1], annex: [[301, d, 1, 50000, AG, memo('1800000002')]] }, [file('아고다.xlsx', [p1, ['1800000002', 50000, d, '2026-12-11']])]), { m } = L.month({ main: [r1], annex: [[301, d, 1, 50000, AG, memo('1800000002')]] }, [file('아고다.xlsx', [p1, ['1800000002', 50000, d, '2026-12-11']])]);
  ok(x.r.status === '정상 완료' && !x.r.miss.length && !x.r.items.length && !rest(x, 'annex').length && m.status === '정상 완료' && !m.miss.length && !m.items.length, '정상 자료: 새 경고 0건 · 일일 · 월 「정상 완료」'); }
{ const x = L.day({ main: [r1] }, [file('아고다.xlsx', [p1, ['1800000077', 1, '2027-08-01', '2027-08-02']])]); ok(x.r.status === '정상 완료' && x.r.lines.out === 1, '다른 달 1줄이 섞인 정상 하루 파일 = 정상 완료 · ' + x.w.SettleJudge.text(x.r.lines)); }
{ // 달을 넘는 한 칸(2박 병합 12/31~1/1): 표는 밤으로 나누고 엔진은 시작 달에 다 넣음
  const { m } = L.month({ main: [[501, '2026-12-31', 2, 200000, AG, memo('1800000001')]] }, [file('아고다.xlsx', [['1800000001', 200000, '2026-12-31', '2027-01-02']])]); ok(m.items.some(i => /달을 넘는 칸/.test(i.k) && i.v === -100000), '월: 달을 넘는 병합 칸의 나눔 차이도 풀이됨 — ' + JSON.stringify(m.items)); }
{ const w = L.scr(), a = { ch: '아고다', state: 'ok', file: true, diff: 5000 }, b = Object.assign({}, a); w.SettleExplain.mark(a, []); w.SettleExplain.mark(b, [['x', 5000]]);
  ok(a.state === 'rest' && b.state === 'ok' && /설명 안 됨/.test(w.SettleLedger.html([Object.assign({ sheet: 1, platform: 1, n_all: 1 }, a)])), 'C12 풀이가 안 되는 차이가 남은 줄은 「맞음」이 아니라 「설명 안 됨」'); }
// 날짜 상태: 파일이 없는 플랫폼의 예약이 있는 날은 「일치」가 아니다
{ const D1 = '2026-12-10', D2 = '2026-12-11', D3 = '2026-12-12', b = { main: [[501, D1, 1, 100000, AG, memo('1800000001')], [502, D1, 1, 85000, null, memo('4123450001', '부킹닷컴')], [503, D2, 1, 50000, AG, memo('1800000002')], [504, D2, 1, 77000, null, '현장결제 - 시험'], [501, D3, 1, 88000, COL['에어비앤비'], '에어비앤비 - 시험\n\nHMABCD1234']], annex: [[302, D3, 1, 40000, AG, memo('1800000003')]] };
  const ag = L.file('아고다.xlsx', [['1800000001', 100000, D1, D2], ['1800000002', 50000, D2, D3], ['1800000003', 40000, D3, '2026-12-13']]), bk = L.file('부킹닷컴.xlsx', [{ raw: ['4123450001', 'X Y', D1, D2, 100000, '15%', 15000, 'ok'] }], ['예약 번호', '예약자', '체크인', '체크아웃', '요금', '수수료율', '수수료 금액', '예약 상태']);
  const one = L.day(b, [ag]), two = L.day(b, [ag, bk]), st = (x, d, B) => x.w.SettleDayState.of({ d, r: x.r, bld: B || 'all', issues: [] }), t = s => s.text + (s.why.length ? '(' + s.why.join(' / ') + ')' : '');
  ok(st(one, D1).k === 'pre' && /부킹닷컴 파일 없음/.test(t(st(one, D1))), '날짜 상태: 두 플랫폼 중 한 파일만 올린 날 = 대조 전 · ' + t(st(one, D1)));
  ok(st(two, D1).k === 'ok', '날짜 상태: 두 플랫폼 파일을 모두 올린 날 = 일치 · ' + t(st(two, D1)));
  ok(st(two, D3).k === 'pre' && /에어비앤비 파일 없음/.test(t(st(two, D3))) && st(two, D3, 'annex').k === 'ok', '날짜 상태: 에어비앤비 예약이 있는 날 = 대조 전, 그 예약이 없는 신관만 보면 일치');
  ok(st(two, D2).k === 'ok', '날짜 상태: 대조 파일이 원래 없는 현장결제만 더 있는 날 = 일치');
  ok(one.w.SettleDayState.of({ d: D1, r: null, bld: 'all', issues: [] }).k === 'pre' && st(two, '2026-12-20').k === 'pre', '날짜 상태: 파일을 하나도 올리지 않은 날 · 파일 기간 밖 = 대조 전'); }
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
