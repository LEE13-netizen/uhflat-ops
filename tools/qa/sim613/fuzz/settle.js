// 청소 정산: 무작위 한 달 청소표 → 앱(파일 올리기 읽기 + 하루 · 달 합계)을 적고 oracle_settle.py가 다시 셈한다
//   쓰는 법: node settle.js <처음 씨앗> <끝 씨앗> <결과 파일>
const L = require('./lib.js'); L.app(); const C = global.SettleClean, X = global.XLSX, fs = require('fs');
const [a, b, f] = [+process.argv[2] || 1, +process.argv[3] || 50, process.argv[4]], fd = fs.openSync(f, 'w');
const MT = ['A(2인실)', 'B-1(3인실)', 'B(2인실)', 'C(2인실)', 'D(4인실)'], AT = ['SD 2인', 'ST 2인', 'FT 4인', 'FS 4인'], KD = ['객실청소', '재실청소', '전체재실', '준비완료'];
const MEMO = ['', '', '11~13', '14시', '15:00', '오후 2시', '청소 X', '수건만 교체', '11~13 청소 안 함', '노쇼', '생수 2병'], DONE = ['완료', '완료', '완료', '', '누락', '청소취소', '청소 X', '입실금지', '객실차감', '미퇴실', '확인', '정상'];
const HM = ['', '당일', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '메모', '완료', '담당', '확인'], HA = ['', '당일', 'UH기준', '호수', '비번', '객실구분', '청소', '비고', '완료', '담당', '확인'];
const sheet = (rows, d) => { const ws = X.utils.aoa_to_sheet(rows); ws.B2 = { t: 'n', v: L.ser(d), z: 'yyyy-mm-dd' }; return ws; };
for (let s = a; s <= b; s++) {
  const r = L.rng(s * 7 + 3), ym = r.pick(['2026-09', '2026-10', '2026-11']), n = r.i(2, 5), d0 = r.i(1, 20), book = C.emptyBook(); book.delivOn = { main: true, annex: true };
  const PR = { main: {}, annex: {} }; ['A', 'B-1', 'B', 'C', 'D'].forEach(t => { PR.main[t] = { 청소: r.i(10, 40) * 1000, 재실: r.i(5, 20) * 500 }; }); ['Studio Double', 'Standard Twin', 'Family Twin', 'Family Suite'].forEach(t => { PR.annex[t] = { 청소: r.i(10, 40) * 1000, 재실: r.i(5, 20) * 500 }; }); PR.annex.배달 = 7000; PR.main.관리비 = r.i(0, 9) * 1e6; PR.annex.관리비 = r.i(0, 9) * 1e6;
  book.priceHist = [{ from: '2026-01-01', prices: PR }]; const truth = [];
  for (let i = 0; i < n; i++) {
    const d = ym + '-' + String(d0 + i).padStart(2, '0'), M = [[], ['', ''], [], [], [], [], [], [], [], [], [], HM], A = [[], ['', ''], [], [], [], [], [], [], [], [], [], HA], T = [];
    for (let k = 0; k < r.i(1, 25); k++) { const t = r.pick(MT), kd = r.pick(KD), m = r.pick(MEMO), dn = r.pick(DONE); M.push(['', '', 1, k + 1, 'A', 1201 + k, t, kd, m, dn, '직원', '']); T.push(['main', 1201 + k, t, kd, m, dn]); }
    for (let k = 0; k < r.i(1, 25); k++) { const t = r.pick(AT), kd = r.pick(KD), m = r.pick(MEMO), dn = r.pick(DONE); A.push(['', '', k + 1, 301 + k, '0000', t, kd, m, dn, '직원', '']); T.push(['annex', 301 + k, t, kd, m, dn]); }
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, sheet(M, d), '청소표(본관)'); X.utils.book_append_sheet(wb, sheet(A, d), '청소표(신관)');
    const nm = d.slice(5, 7) + d.slice(8) + ' 청소표.xlsx', rd = () => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellNF: true }); C.readFile(book, rd(), nm); if (r.p(0.2)) C.readFile(book, rd(), nm); truth.push([d, T]);
    if (r.p(0.3)) { (book.delivery[d] = book.delivery[d] || {}).annex = r.i(0, 4); } if (r.p(0.3)) { (book.delivery[d] = book.delivery[d] || {}).main = r.i(0, 4); }
  }
  const q = C.month(book, ym); fs.writeSync(fd, JSON.stringify({ seed: s, PR, truth, deliv: book.delivery, days: truth.map(([d]) => ['main', 'annex'].map(z => [C.dayCounts(book, d, z), C.dayAmount(book, d, z), ((book.days[d][z] || {}).list || []).map(x => [x.room, x.status, x.reason])])), month: { main: [q.main.count, q.main.amount, q.main.total], annex: [q.annex.count, q.annex.amount, q.annex.total] } }) + '\n');
}
console.log('쓴 수', b - a + 1);
