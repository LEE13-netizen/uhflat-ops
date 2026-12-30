// 정산 결함 공용(613-④ repro.js의 짧은 재현을 옮김). 지어낸 값
const path = require('path'); let c;
module.exports = t => c || (c = (() => { const X = require(t.ROOT + '/web/vendor/xlsx-0.20.3.full.min.js'), F = require(path.join(t.ROOT, 'tools/qa/settle-fuzz-lib.js'))(t.ROOT, X), L = F.L, w = F.world(), MO = ['2026-11', '2026-12', '2027-01'];
  const own = (m, i) => [301, m, 1, '소유주', null, null], book = main => ({ main, annex: ['2026-11-20', '2026-12-20', '2027-01-20'].map(own), misc: {}, start: '2026-11-01', days: 92 });
  const run = (main, rows) => { F.clearReg(); const s = F.sheetOf(book(main), MO), f = [L.file('아고다.xlsx', rows)], r = w.SettleDaily.run(f, 0, s); w.SettleMonth.load(f, s, null, 0); return { r, m: w.SettleMonth.month('2026-12', 0) }; };
  return { w, L, A: 'EA9999', memo: L.memo, run, F }; })());
