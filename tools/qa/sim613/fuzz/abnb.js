// 에어비앤비 지급 파일 최소 재현: 예약 하나 · 바꾼 것 하나 → 일일 · 월 판정과 안내 글
const path = require('path'), ROOT = path.resolve(__dirname, '../../../..'), X = require(path.join(ROOT, 'web/vendor/xlsx-0.20.3.full.min.js'));
const F = require(path.join(ROOT, 'tools/qa/settle-fuzz-lib.js'))(ROOT, X), w = F.world();
let c, seed; for (seed = 1; seed < 400; seed++) { c = F.gen(seed, { plats: ['에어비앤비'], n: 2 }); if (c.bk.some(b => b.p === '에어비앤비' && b.rows.length)) break; }
const s = F.sheetOf(F.bookOf(c), c.months), rows = c.bk.filter(b => b.p === '에어비앤비').flatMap(b => b.rows);
const run = (n, f) => { const t = F.tableOf('에어비앤비', rows, F.rng(1)).map(x => x.slice()); f(t); const fs = [F.mkFile('에어비앤비', t, 'xlsx')]; const r = w.SettleDaily.run(fs, 0, s), l = w.SettleMonth.load(fs, s, null, 0), m = l.errors.length || l.ask ? null : w.SettleMonth.month(c.M, 0);
  console.log(`\n[${n}] 일일 ${r.status} · 월 ${m && m.status} · 오류 ${JSON.stringify([...(r.errors || []), ...l.errors])}`); console.log('  까닭', r.J && r.J.why, '|', m && m.J && m.J.why); const pr = (r.plat || r.platforms || []); console.log('  열쇠', Object.keys(r).join(','), '표', JSON.stringify(r.table || r.rows || pr).slice(0, 500)); };
console.log('씨앗', seed, c.M, JSON.stringify(rows));
run('그대로', () => {}); run('금액 머리글 정산금 + 10배', t => { const i = t[0].indexOf('금액'); t[0][i] = '정산금'; t[1][i] *= 10; }); run('번호 빈칸', t => { t[1][2] = null; }); run('번호 빈칸 + 10배', t => { t[1][2] = null; t[1][8] *= 10; }); run('번호 머리글', t => { t[0][2] = '관리키'; }); run('줄 하나 빠짐', t => { t.splice(1, 1); }); run('합계 줄', t => { t.push(['합계', null, null, null, null, null, null, null, 999, null]); });
