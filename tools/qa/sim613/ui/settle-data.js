// 정산 화면용 지어낸 자료: 예약표 연동 묶음(DB) + 플랫폼 · 윙스 파일(폴더). node settle-data.js 폴더 [씨앗] → 폴더/data.json · v1/ · v2/
//   v2 = 같은 자료에서 틀린 것이 없는 판(다시 올리기 뒤 옛 숫자가 남는지 볼 때)
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../../../..'), X = require(ROOT + '/web/vendor/xlsx-0.20.3.full.min.js');
const L = require(ROOT + '/tools/qa/settle-fuzz-lib.js')(ROOT, X);
module.exports = (dir, seed = 613) => {
  const PL = ['아고다', '야놀자', '여기어때', '부킹닷컴', '익스피디아', '에어비앤비'].filter(p => L.FMT[p]), opt = { M: '2026-12', n: 46, plats: PL, direct: 3, nonplat: 2 };
  const E = ['금액 다름', '금액 다름', '예약표에 없음', '파일에 없음', '취소인데 예약표에 남음', '번호 오기입', '두 자리 뒤바꿈', '메모 없음(색만)'].filter(k => L.ERR[k]);
  const c = L.gen(seed, { ...opt, errs: E }), ok = L.gen(seed, { ...opt, errs: [] });
  const parts = x => L.sheetOf(L.bookOf(x), x.months).parts, out = { salt: L.L.SALT, parts: parts(c), partsOk: parts(ok), errs: c.bk.filter(b => b.err.length).map(b => [b.ch, b.err.join(), b.ci]) };
  const WH = ['예약번호', '상태', '객실번호', '고객명', '입실일자', '퇴실일자', '객실타입', '고객수', '총금액', '거래처', '국적', '예약일자', 'OTA번호'];
  const save = (x, d) => { fs.mkdirSync(d, { recursive: true }); const F = x.files.length ? x.files : null; const by = {}; x.bk.forEach(b => (b.rows || []).forEach(t => (by[b.p] = by[b.p] || []).push(t)));
    for (const p in by) if (L.FMT[p]) { const T = L.tableOf(p, by[p]), aoa = Array.isArray(T) ? T : T.aoa; fs.writeFileSync(`${d}/${p}.xlsx`, L.mkFile(p, aoa, 'xlsx').bytes); }
    const W = []; x.bk.filter(b => b.cells.length && !b.gone).forEach((b, i) => b.cells.slice(0, 1).forEach(q => W.push(['W' + (700001 + i), i % 13 ? 'CO' : 'RR', (b.bld === 'annex' ? '3' : '') + (i % 9 ? q.room : q.room + 1), 'Fake Guest', b.ci, b.co, 'A', '2', 999999, b.ch, 'KOR', '2026-11-01', b.no])));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['시험(서초)'], ['시험(서초)'], WH].concat(W)), 'Sheet1'); fs.writeFileSync(d + '/윙스.xlsx', X.write(wb, { type: 'buffer', bookType: 'xlsx' })); };
  save(c, dir + '/v1'); save(ok, dir + '/v2'); fs.writeFileSync(dir + '/data.json', JSON.stringify(out)); return out;
};
// DB(본보기)에 넣기: service_role 함수 그대로
module.exports.put = async (q, D, ok) => { const S = 'SEOCHO'; await q("insert into private.settle_salt (branch_id, salt) values ($1,$2) on conflict (branch_id) do update set salt = excluded.salt", [S, D.salt]);
  for (const p of ok ? D.partsOk : D.parts) await q('select public.settle_sheet_put($1::jsonb)', [JSON.stringify({ branch: S, ym: p.ym, bld: p.bld, payload: p.payload, fp: require('crypto').createHash('sha256').update((ok ? 2 : 1) + p.ym + p.bld).digest('hex'), src_modified: '2026-12-31T07:20:00Z', cells: 100, nights: p.payload.nights.length })]);
  if (ok) return; const M = '2026-12', ds = Array.from({ length: 30 }, (_, i) => M + '-' + String(i + 1).padStart(2, '0'));
  await q('select public.settle_clean_list_put($1::jsonb)', [JSON.stringify({ branch: S, ym: M, days: ds, dup: [] })]);
  const tab = b => Object.fromEntries(ds.map((d, i) => [d, i % 7 === 3 ? undefined : b === 'main' ? { 'A|청소': i % 5 ? 10 : 9, 'D|재실': 1 } : { 'FS|청소': 8 }]).filter(x => x[1]));
  for (const d of ds) { const m = [], a = []; for (let k = 0; k < 10; k++) m.push([String(1201 + k), 'A', '청소', 1, '', 0, 1, 0, 13 + k]); m.push(['1301', 'D', '재실', 1, '', 0, 1, 0, 23], ['1302', 'D', '재실', 0, 'time', 0, 0, 0, 24]); for (let k = 0; k < 8; k++) a.push([String(101 + k), 'FS', '청소', 1, '', 0, 1, 0, 13 + k]);
    const P = (l, iss, t) => ({ v: 2, rows: l.length + iss.length, dcol: false, dsum: 0, dm: 0, list: l, iss, tab: t }); await q('select public.settle_clean_put($1::jsonb)', [JSON.stringify({ branch: S, rows: [['main', m, [['ready', '1401', 25]]], ['annex', a, []]].map(([b, l, i]) => ({ bld: b, date: d, mark: 'v|' + d, modified: d + 'T09:30:00Z', payload: P(l, i, tab(b)), rows: l.length + i.length, counted: l.filter(x => x[3]).length, skipped: 0, deliv: 0, checks: i.length })) })]); } };
if (require.main === module) { const o = module.exports(process.argv[2], +(process.argv[3] || 613)); console.log(o.parts.map(p => [p.ym, p.bld, p.payload.nights.length].join(' ')), o.errs, fs.readdirSync(process.argv[2] + '/v1')); }
