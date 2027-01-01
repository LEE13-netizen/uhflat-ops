// qa:skip 공용 — 가짜 구글(예약표 파일 · 탭 · 칸) + 가짜 OPS에서 보내기 스크립트(Code.gs · Settle.gs)를 그대로 돌린다. 지어낸 자료만. 쓰는 시험: gsheet-push-year-test.js · sheet-pin-test.js
//   환경변수 GS = 다른 Code.gs(옛 판과 견줄 때). world의 o.src · o.core = 일부러 고장 낸 코드, o.sv = 서버가 기억한 파일 번호, o.prop = OPS 객실
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.resolve(process.argv[2] || '.');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), SRC = (process.env.GS ? fs.readFileSync(process.env.GS, 'utf8') : rd('tools/gsheet-push/Code.gs')) + '\n' + rd('tools/gsheet-push/Settle.gs');
global.window = global; require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js'); require(ROOT + '/supabase/functions/_shared/resv-sync-core.js');
const CORE = OPS.ResvSyncCore, CT = OPS.SeochoCT, LG = vm.createContext({ console }); vm.runInContext(rd('settle/ledger.js'), LG);
const at = s => Date.parse(s + '+09:00'), add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), ser = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const colN = l => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, hex = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4), 16) / 255 });
// 파일 하나 = { id, name, m(수정 시각), from ~ to(날짜 줄), tabs: { '2026(본관)': { 호수: [[시작, 박수, 금액, 예약번호]] } }, misc: { 날짜: 금액 } }
const tab = (F, rooms) => { const cells = {}, merges = [], nD = (Date.parse(F.to) - Date.parse(F.from)) / 864e5 + 1, nos = Object.keys(rooms), put = (r, c, o) => { cells[r + '|' + c] = o; }, C = d => 11 + (Date.parse(d) - Date.parse(F.from)) / 864e5;
  ['동', '객실명', '', '호수'].forEach((v, c) => { if (v) put(3, c, { effectiveValue: { stringValue: v } }); });
  for (let i = 0; i < nD; i++) put(3, 11 + i, { effectiveValue: { numberValue: ser(F.from) + i }, userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy-mm-dd' } } });
  nos.forEach((no, i) => { const r = 5 + i; put(r, 0, { effectiveValue: { stringValue: 'A' } }); put(r, 1, { effectiveValue: { stringValue: 'T' } }); put(r, 3, { effectiveValue: { stringValue: no } });
    rooms[no].forEach(([d, n, amt, res]) => { put(r, C(d), { effectiveValue: { numberValue: amt }, note: '아고다 - 시험\n예약 번호\n' + res + '\n김가짜 010-1234-5678', userEnteredFormat: { backgroundColor: hex('EA9999') } }); if (n > 1) merges.push({ startRowIndex: r, endRowIndex: r + 1, startColumnIndex: C(d), endColumnIndex: C(d) + n }); }); });
  const ms = 5 + nos.length + 1; put(ms, 2, { effectiveValue: { stringValue: '매출 반영' } }); put(ms + 2, 2, { effectiveValue: { stringValue: '매출 미반영' } });
  Object.entries(F.misc || {}).forEach(([d, a]) => put(ms, C(d), { effectiveValue: { numberValue: a } }));
  return { cells, merges, rows: ms + 4, cols: 11 + nD }; };
// o.book = 서버 스위치(결정 624). 안 적으면 0 = 새해 예약표로 넘어가는 규칙(아래 시험 대부분), 2026 = 지금 쓰는 값
function world(files, now, o = {}) {
  const book = o.book || 0, props = { BOOK_YEAR: String(book), SYNC_SECRET: 's', SETTLE_TARGETS: 'staging', RESV_TARGETS: o.targets || 'staging' }, W = { props, ops: [], google: [], files, now: at(now), err: Object.assign({}, o.err), log: [] };
  const res = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b) });
  const env = { PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) }, ScriptApp: { getOAuthToken: () => 'g', getProjectTriggers: () => [] }, console: { log: m => W.log.push(String(m)), error: m => W.log.push('ERR ' + m) },
    Utilities: { sleep: () => {}, getUuid: () => 'aaaaaaaa-bbbb', DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, v) => [...require('crypto').createHash(a).update(String(v)).digest()] },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } },
    UrlFetchApp: { fetchAll: L => { W.all = (W.all || []).concat([L.map(r => /spreadsheets\/([^/?]+)/.exec(r.url)[1]).join('')]); if (o.allThrow) throw new Error('메모리'); return L.map(r => env.UrlFetchApp.fetch(r.url, r)); }, fetch(url, q) {
      const du = decodeURIComponent(url);
      if (/supabase/.test(url)) { const b = JSON.parse(q.payload); W.ops.push({ url, b, raw: q.payload });
        if (b.step === 'salt') return res(200, { status: 'ok', salt: 'ab'.repeat(32) });
        if (b.step === 'plan') return res(200, Object.assign({ status: 'plan' }, CORE.plan(W.now)));
        if (b.step === 'file') { const sv = o.sv || null, p = (o.core || CORE).pickFile(b.files, W.now, book, sv ? sv.file_id : ''), v2 = b.v === 2 && !(o.oldServer && o.oldServer.test(url)); const pe = sv && o.peek ? { peek: o.peek } : {}; return res(200, p.ok ? Object.assign({ status: 'need', file: p.file }, o.noBook ? {} : { book: p.hold || 0 }, sv ? { use: p.hold ? p.file.id : null } : {}, v2 && p.parts.length > 1 ? { parts: p.parts } : {}) : Object.assign({ status: 'fail', code: p.code }, sv && p.code === 'gone' ? { use: sv.file_id } : {}, pe)); }
        if (b.step === 'peek') { W.peeked = b; return res(200, { status: 'ok' }); }
        if (b.step === 'data' && o.sv) {   // 서버 dataStep 흉내: 우리 예약표인지 보고(o.prop) 반영한 파일 번호를 기억
          const c = o.core || CORE, no = o.prop ? c.notOurs(c.clean(b.stays), o.prop, null, o.sv.file_id === b.file.id) : ''; if (no) { W.refused = no; return res(200, { status: 'fail', code: 'other' }); }
          o.sv.file_id = b.file.id; W.applied = b; }
        return res(200, { status: b.step === 'fail' ? 'fail' : 'ok', code: b.code }); }
      W.google.push(du);
      // 번호로 직접 보기: 검색에 안 나오는 이름도 나옴 · trash = 휴지통 · W.driveErr = 구글이 잠깐 아픔 · 없는 파일 = 404
      const one = /drive\/v3\/files\/([^/?]+)\?/.exec(url); if (one) { if (W.driveErr) return res(W.driveErr, { error: { status: 'X' } }); const f = W.files.find(x => x.id === one[1]); return f ? res(200, { id: f.id, name: f.name, modifiedTime: f.m, trashed: !!f.trash }) : res(404, { error: { status: 'NOT_FOUND' } }); }
      if (/drive\/v3\/files\?/.test(url)) return res(200, { files: W.files.filter(f => !f.trash && /예약표/.test(f.name.normalize('NFC'))).map(f => ({ id: f.id, name: f.name, modifiedTime: f.m })).sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1)) });
      const F = W.files.find(f => f.id === /spreadsheets\/([^/?]+)/.exec(url)[1]), e = W.err[F.id]; if (e && e.length && /ranges=/.test(url)) { const c = e.shift(); if (c) return res(c, { error: { status: 'X' } }); }
      const T = n => tab(F, F.tabs[n]);
      if (!/ranges=/.test(url)) return res(200, { sheets: Object.keys(F.tabs).map(n => { const x = T(n); return { properties: { title: n, hidden: (F.hide || []).includes(n) || undefined, gridProperties: { rowCount: x.rows, columnCount: x.cols } } }; }) });
      const R = du.match(/ranges=[^&]+/g).map(x => { const m = /'([^']+)'!([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(x); return { n: m[1], c1: colN(m[2]), r1: +m[3] - 1, c2: colN(m[4]), r2: +m[5] - 1 }; });
      const grid = (x, g, f) => { const L = []; for (let r = g.r1; r <= Math.min(g.r2, x.rows - 1); r++) { const v = []; for (let c = g.c1; c <= Math.min(g.c2, x.cols - 1); c++) v.push(f(x.cells[r + '|' + c])); L.push(v); } return L; };
      if (/values:batchGet/.test(url)) return res(200, { valueRanges: R.map(g => ({ values: grid(T(g.n), g, c => c ? c.effectiveValue.numberValue ?? c.effectiveValue.stringValue : '') })) });
      return res(200, { sheets: [...new Set(R.map(g => g.n))].map(n => { const x = T(n); return { properties: { title: n }, merges: x.merges, data: R.filter(g => g.n === n).map(g => ({ startRow: g.r1, startColumn: g.c1, rowData: grid(x, g, c => c || {}).map(values => ({ values })) })) }; }) });
    } } };
  const N = Object.keys(env); return Object.assign(W, new Function(...N, (o.off ? SRC.replace('var PAIR_ON = true', 'var PAIR_ON = false') : (o.src || SRC)) + '\nreturn { syncSettleNow, settleDry, syncResv, resvStays_, yrPick_, settleRead_, cleanRank_, cleanPick_, tabKey_, stTab_, nmOf_, yrName_, resvWb_, resvOdd_ };')(...N.map(k => env[k])));
}
const by = o => k => o.b.step === k, puts = w => w.ops.filter(o => o.b.step === 'put').map(o => o.b.part), P = (w, ym, b) => (puts(w).find(p => p.ym === ym && p.bld === (b || 'main')) || {}).payload;
const NAME = y => '0' + 1 + '. ' + y + ' [가짜] 예약표', MO = '2027-01-02T00:00:00.000Z', MN = '2027-01-02T01:00:00.000Z';
// 앞 해 파일: 방 20개가 12/20 ~ 1/20을 1일에 나눠 적음 + 해를 넘지 않는 숙박. 새해 파일은 1/1부터 같은 내용
const nos = Array.from({ length: 20 }, (_, i) => String(501 + i)), rn = (i, k) => '18000' + String(10000 + i * 10 + k);
const OLD = () => Object.fromEntries(nos.map((no, i) => [no, [['2026-12-05', 3, 300000, rn(i, 1)], ['2026-12-28', 4, 400000, rn(i, 2)], ['2027-01-01', 5, 500000, rn(i, 2)], ['2027-01-10', 2, 200000, rn(i, 3)], ['2027-02-03', 1, 90000, rn(i, 4)]]]));
const NEW = () => Object.fromEntries(Object.entries(OLD()).map(([no, L]) => [no, L.filter(x => x[0] >= '2027-01-01')]));
const A = (o) => Object.assign({ id: 'A', name: NAME(2026), m: MO, from: '2026-01-01', to: '2027-12-31', tabs: { '2026(본관)': OLD(), '2026(신관)': OLD() }, misc: { '2026-12-09': 30000, '2027-01-09': 40000 } }, o);
const Bf = (o) => Object.assign({ id: 'B', name: NAME(2027), m: MN, from: '2027-01-01', to: '2027-12-31', tabs: { '2027(본관)': NEW(), '2027(신관)': NEW() }, misc: { '2027-01-09': 40000 } }, o);
const NOW = '2027-01-02T12:00:00', run = (F, now, o) => { const w = world(F, now || NOW, o); w.syncSettleNow(); return w; };
const nightSum = w => { const s = {}; let dup = 0, amt = 0; puts(w).forEach(p => p.payload.nights.forEach(n => { const k = n[1] + '|' + n[0]; if (s[k]) dup++; s[k] = 1; amt += n[3]; })); return { n: Object.keys(s).length, dup, amt: Math.round(amt) }; };
const norm = pl => JSON.stringify(Object.assign({}, pl, { spans: pl.spans.map(s => s.slice(0, 3)).sort(), nights: pl.nights.slice().map(String).sort(), cells: pl.cells.slice().map(String).sort(), book: pl.book && { R: pl.book.R, days: Object.entries(pl.book.days).sort(), months: pl.book.months, issues: pl.book.issues } }));

module.exports = { ROOT, rd, CORE, CT, LG, at, add, ser, tab, world, by, puts, P, NAME, MO, MN, nos, rn, OLD, NEW, A, Bf, NOW, run, nightSum, norm, SRC };
