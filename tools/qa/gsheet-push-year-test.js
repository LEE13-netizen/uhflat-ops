// 보내기 스크립트(Code.gs) 해 넘김 시험(재검수 467 B, 2026-12-23) — 가짜 구글 · 가짜 OPS, 지어낸 자료만. 실행: node gsheet-push-year-test.js <저장소>
//   막을 것: ① 새해 파일이 비어도 12월 정산 · 예약을 덮지 않음 ② 두 파일에 같은 밤이 있어도 한 번만 ③ 못 읽으면 알리거나 앞 해 파일로 ④ 연도 계산
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.resolve(process.argv[2] || '.');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), SRC = (process.env.GS ? fs.readFileSync(process.env.GS, 'utf8') : rd('tools/gsheet-push/Code.gs')) + '\n' + rd('tools/gsheet-push/Settle.gs');
global.window = global; require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js'); require(ROOT + '/supabase/functions/_shared/resv-sync-core.js');
const CORE = OPS.ResvSyncCore, CT = OPS.SeochoCT, LG = vm.createContext({ console }); vm.runInContext(rd('settle/ledger.js'), LG);
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };
const t = (n, f) => { try { f(); } catch (e) { ok(false, n + ' — 오류 ' + (e && e.stack || JSON.stringify(e)).slice(0, 400)); } };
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
        if (b.step === 'file') { const p = CORE.pickFile(b.files, W.now, book), v2 = b.v === 2 && !(o.oldServer && o.oldServer.test(url)); return res(200, p.ok ? Object.assign({ status: 'need', file: p.file }, o.noBook ? {} : { book: p.hold || 0 }, v2 && p.parts.length > 1 ? { parts: p.parts } : {}) : { status: 'fail', code: p.code }); }
        return res(200, { status: b.step === 'fail' ? 'fail' : 'ok', code: b.code }); }
      W.google.push(du);
      if (/drive\/v3\/files\?/.test(url)) return res(200, { files: W.files.map(f => ({ id: f.id, name: f.name, modifiedTime: f.m })).sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1)) });
      const F = W.files.find(f => f.id === /spreadsheets\/([^/?]+)/.exec(url)[1]), e = W.err[F.id]; if (e && e.length && /ranges=/.test(url)) { const c = e.shift(); if (c) return res(c, { error: { status: 'X' } }); }
      const T = n => tab(F, F.tabs[n]);
      if (!/ranges=/.test(url)) return res(200, { sheets: Object.keys(F.tabs).map(n => { const x = T(n); return { properties: { title: n, gridProperties: { rowCount: x.rows, columnCount: x.cols } } }; }) });
      const R = du.match(/ranges=[^&]+/g).map(x => { const m = /'([^']+)'!([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(x); return { n: m[1], c1: colN(m[2]), r1: +m[3] - 1, c2: colN(m[4]), r2: +m[5] - 1 }; });
      const grid = (x, g, f) => { const L = []; for (let r = g.r1; r <= Math.min(g.r2, x.rows - 1); r++) { const v = []; for (let c = g.c1; c <= Math.min(g.c2, x.cols - 1); c++) v.push(f(x.cells[r + '|' + c])); L.push(v); } return L; };
      if (/values:batchGet/.test(url)) return res(200, { valueRanges: R.map(g => ({ values: grid(T(g.n), g, c => c ? c.effectiveValue.numberValue ?? c.effectiveValue.stringValue : '') })) });
      return res(200, { sheets: [...new Set(R.map(g => g.n))].map(n => { const x = T(n); return { properties: { title: n }, merges: x.merges, data: R.filter(g => g.n === n).map(g => ({ startRow: g.r1, startColumn: g.c1, rowData: grid(x, g, c => c || {}).map(values => ({ values })) })) }; }) });
    } } };
  const N = Object.keys(env); return Object.assign(W, new Function(...N, (o.off ? SRC.replace('var PAIR_ON = true', 'var PAIR_ON = false') : SRC) + '\nreturn { syncSettleNow, settleDry, syncResv, resvStays_, yrPick_, settleRead_ };')(...N.map(k => env[k])));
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

t('정산', () => {
  const base = run([A()]), S0 = nightSum(base);
  ok(puts(base).length === 6 && P(base, '2026-12').cells.length === 40 && S0.dup === 0, '정산 1/2 · 새해 파일 없음: 앞 해 파일로 12 · 1 · 2월 × 두 동 6묶음');
  let w = run([A(), Bf({ tabs: { '2027(본관)': Object.fromEntries(nos.map(n => [n, []])), '2027(신관)': {} }, misc: {} })]);
  ok(puts(w).length === 6 && puts(w).every(p => norm(p.payload) === norm(P(base, p.ym, p.bld))), '정산 · 비어 있는 새해 파일이 더 최근에 바뀜: 12월 · 1월이 빈 값으로 덮이지 않음(앞 해 파일과 똑같은 6묶음)');
  w = run([A(), Bf()]);
  ok(puts(w).length === 6 && puts(w).every(p => norm(p.payload) === norm(P(base, p.ym, p.bld))) && /1월 본관 새해\(140\/140박\)/.test(w.props.SETTLE_LAST), '정산 · 새해 파일이 같은 내용으로 다 참: 1 · 2월은 새해 파일에서 · 묶음은 한 파일일 때와 똑같음(기타 결제 · 장부 · 밤 수)');
  ok(w.ops.filter(o => o.b.step === 'put').every(o => o.b.src_modified === (o.b.part.ym === '2026-12' ? MO : MN)), '정산 · 묶음마다 원본 파일의 수정 시각');
  ok(!/김가짜|010-1234/.test(w.ops.map(o => o.raw).join()), '정산 · 두 파일이어도 메모 원문 · 이름 · 전화 없음');
  const part = NEW(); nos.slice(10).forEach(n => { part[n] = []; });
  w = run([A(), Bf({ tabs: { '2027(본관)': part, '2027(신관)': NEW() } })]);
  ok(norm(P(w, '2027-01')) === norm(P(base, '2027-01')) && /1월 본관 앞 해\(70\/140박\)/.test(w.props.SETTLE_LAST) && /1월 신관 새해/.test(w.props.SETTLE_LAST), '정산 · 새해 파일 본관이 절반만 참: 본관 1월은 앞 해 파일, 신관은 새해 파일');
  w = run([A({ m: '2026-12-31T00:00:00.000Z' }), Bf({ tabs: { '2027(본관)': part, '2027(신관)': NEW() } })]);
  ok(/1월 본관 새해/.test(w.props.SETTLE_LAST), '정산 · 앞 해 파일이 24시간 넘게 멈춤: 절반만 차도 새해 파일로 넘어감');
  // 한 칸이 1/1을 넘어 합쳐짐
  const O2 = OLD(); O2['501'] = [['2026-12-30', 4, 800000, '1800099999']];
  const N2 = NEW(); N2['501'] = [['2027-01-01', 2, 400000, '1800099999']];
  w = run([A({ tabs: { '2026(본관)': O2 } }), Bf({ tabs: { '2027(본관)': N2 } })]);
  const n501 = puts(w).flatMap(p => p.payload.nights.filter(n => n[1] === 501)), c501 = puts(w).flatMap(p => p.payload.cells.filter(n => n[1] === 501));
  ok(n501.length === 4 && n501.reduce((s, n) => s + n[3], 0) === 800000 && n501.every(n => n[6] === '2026-12-30') && c501.length === 1, '정산 · 앞 해 파일에서 한 칸이 12/30~1/2로 합쳐져 있고 새해 파일에 1/1~1/2가 또 있음: 4박 80만 원 한 번만 · 체크인 12/30');
  const L = LG.SettleLedger.sheetByCheckin(puts(w), '2026-12-30', '2027-01-01', null, 'main');
  ok(L['2026-12-30']['아고다'].sheet === 800000 && L['2026-12-30']['아고다'].n_all === 1 && L['2027-01-01']['아고다'].n_all === 19, '정산 화면(일일 표): 12/30 체크인 1건 80만 원 · 1/1에 같은 예약이 또 나오지 않음');
  N2['501'] = [['2027-01-01', 5, 900000, '1800099999']]; w = run([A({ tabs: { '2026(본관)': O2 } }), Bf({ tabs: { '2027(본관)': N2 } })]);
  ok(nightSum(w).dup === 0 && /두 파일에서 다름 1건/.test(w.props.SETTLE_LAST), '정산 · 넘는 칸의 길이가 두 파일에서 다르면 같은 밤을 두 번 세지 않고 기록에 남김');
  // 읽기 실패
  w = run([A(), Bf()], NOW, { err: { B: [500, 500] } });
  ok(puts(w).length === 2 && puts(w).every(p => p.ym === '2026-12') && w.props.SETTLE_DONE === '' && w.ops.some(o => o.b.step === 'fail' && o.b.code === 'gapi'), '정산 · 새해 파일을 잠깐 못 읽음: 12월만 보내고 1 · 2월은 옛 자료 그대로 · 실패 알림 · 다음 칸에 다시');
  w = run([A(), Bf({ tabs: { '예약': {} } })]); ok(puts(w).length === 6 && norm(P(w, '2027-01')) === norm(P(base, '2027-01')), '정산 · 새해 파일 탭 이름이 다름: 앞 해 파일로 보냄');
  w = run([A(), Bf()], NOW, { err: { A: [500, 500] } }); ok(puts(w).length === 0 && w.ops.some(o => o.b.step === 'fail'), '정산 · 앞 해 파일을 못 읽음: 새해 파일만으로 보내지 않음');
  // 두 파일 동시에 읽기(2026-12-24): 결과는 차례로 읽을 때와 똑같고, 안 되면 차례로
  const seq = run([A(), Bf()], NOW, { off: true }), par = run([A(), Bf()]), J = w => puts(w).map(p => JSON.stringify(p)).join();
  ok(par.all.join() === 'AB,AB' && !seq.all && J(par) === J(seq) && J(seq).length > 1000, '정산 · 두 파일 동시에: 머리 줄 · 본문을 한 번씩 함께 부름 · 보낸 묶음이 차례로 읽을 때와 글자까지 같음');
  for (const [n, o] of [['새해 파일 500 한 번', { err: { B: [500] } }], ['앞 해 파일 본문 500 한 번', { err: { A: [0, 500] } }], ['함께 부르기 자체가 오류', { allThrow: true }]]) { w = run([A(), Bf()], NOW, o); ok(J(w) === J(seq) && w.ops.every(x => x.b.step !== 'fail'), '정산 · 동시에 읽기 실패(' + n + '): 차례로 다시 읽어 같은 결과'); }
  w = run([A()]); ok(!w.all, '정산 · 파일이 하나면 함께 부르기를 쓰지 않음');
  w = run([Bf()]); ok(puts(w).length === 0 && w.ops.some(o => o.b.code === 'nofile'), '정산 · 1월에 앞 해 파일이 안 보임: 보내지 않고 알림');
  w = run([A({ tabs: { '2026(본관)': { 501: [['2026-12-05', 1, 1000, '1800011111']] } } })]); ok(puts(w).length === 1 && /칸 0 묶음 2개/.test(w.props.SETTLE_LAST), '정산 · 칸이 0인 달은 보내지 않음(옛 자료를 빈 값으로 덮지 않음)');
  w = run([A(), Bf({ tabs: { '2026(본관)': OLD(), '2027(본관)': NEW(), '2027(신관)': NEW() }, from: '2026-01-01' })]); ok(puts(w).every(p => norm(p.payload) === norm(P(base, p.ym, p.bld))), '정산 · 새해 파일에 앞 해 탭이 남아 있어도 새해 탭만 읽음');
  w = world([A(), Bf()], NOW); w.settleDry(); ok(w.ops.length === 0 && w.log.some(l => /두 해 파일/.test(l)), 'settleDry: 보내지 않고 어느 파일을 썼는지 보여 줌');
});
t('해 고르기', () => {
  const w = world([], NOW), f = [Bf(), A()], k = (d, F) => { const p = w.yrPick_(F || f, d, '03-31'); return p ? (p.old || {}).id + '+' + (p.neu || {}).id : 'null'; };
  ok(k('2026-12-19') === 'A+undefined' && k('2026-12-20') === 'A+B' && k('2027-01-01') === 'A+B' && k('2027-03-31') === 'A+B' && k('2027-04-01') === 'B+undefined' && k('2027-04-01', [A()]) === 'A+undefined' && k('2027-01-05', [A(), Bf({ name: '02. 2027 하나 예약표' }), Bf({ name: '03. 2027 둘 예약표' })]) === 'A+undefined', '12/19까지 한 파일 · 12/20 ~ 3/31 두 파일 · 4/1부터 새해 파일(없으면 앞 해) · 새해 파일이 둘이면 앞 해로');
});
t('예약표', () => {
  const data = w => w.ops.filter(o => o.b.step === 'data'), go = (w, now) => { if (now) w.now = at(now); w.props.RESV_RUN = '0'; w.ops.length = 0; w.google.length = 0; w.syncResv(); };
  const merge = b => { const q = Object.fromEntries(b.parts.map(p => [p.id, p])); return CORE.mergeYears({ old: CORE.clean(q.A.stays, {}), neu: CORE.clean(q.B.stays, {}), oldHid: CORE.cleanHid(q.A.hid), newHid: CORE.cleanHid(q.B.hid), newYear: 2027, oldMod: MO, newMod: MN, nowMs: at(NOW), CT }); };
  let w = world([A(), Bf()], NOW); go(w); let b = data(w)[0].b;
  ok(b.v === 2 && b.parts.map(p => p.id).join() === 'A,B' && !b.stays && Object.keys(b.parts[1].stays.main.rooms['501'].cells).every(d => d >= '2027-01-01'), '예약표 · 두 해: 파일마다 따로 읽어 v 2로 보냄(새해 파일은 1/1부터)');
  const m = merge(b), R = m.stays.main.rooms['501'];
  ok(m.own.main['2027-01'] === 'new' && CT.stayStart(R, R.cells['2027-01-01']) === '2026-12-28' && !m.warn.length, '예약표 · 서버가 합치면 해를 넘긴 손님 입실일 12/28 그대로');
  ok(!/예약 번호|아고다 - 시험|"note"|010-1234-5678/.test(data(w)[0].raw), '예약표 · 메모 원문은 보내지 않음');
  go(w, '2027-01-02T12:20:00'); ok(data(w).length === 1 && !w.google.some(u => /values:batchGet/.test(u)), '예약표 · 머리 위치를 두 파일 모두 기억(다시 읽지 않음)');
  go(w, '2027-01-02T12:23:00'); ok(data(w).length === 0 && !w.google.length, '예약표 · 읽은 뒤 다음 때까지 구글을 부르지 않음'); w.props.RESV_ONE = '1000'; w.props.RESV_DUE = '0'; go(w, '2027-01-02T12:40:00'); ok(data(w).length === 1 && +w.props.RESV_DUE - at('2027-01-02T12:35:00') >= 10 * 60e3, '예약표 · 두 파일을 읽는 동안은 읽기 간격 10분 이상(하루 한도)', w.props.RESV_DUE);
  w = world([A(), Bf()], NOW, { oldServer: /./ }); go(w); b = data(w)[0].b; ok(!b.v && b.stays && b.file.id === 'A', '예약표 · 서버가 옛 판이면 지금처럼 파일 하나만 보냄');
  w = world([A(), Bf()], NOW, { targets: 'staging,prod', oldServer: /vtlze/ }); go(w); ok(data(w).length === 2 && data(w)[0].b.v === 2 && !data(w)[1].b.v && data(w)[1].b.stays, '예약표 · 시험은 새 판 · 운영은 옛 판: 각각 맞는 모양으로');
  w = world([A()], NOW); go(w); ok(data(w).length === 1 && !data(w)[0].b.v, '예약표 · 새해 파일이 없으면 지금과 같은 모양');
  w = world([A(), Bf({ tabs: { '예약': {} } })], NOW); go(w); const n1 = data(w).length; go(w, '2027-01-02T12:05:00'); const n2 = data(w).length; go(w, '2027-01-02T12:10:00');
  ok(n1 === 0 && n2 === 0 && data(w).length === 1 && data(w)[0].b.parts[1].fail === 'head' && data(w)[0].b.parts[0].stays, '예약표 · 새해 파일을 못 읽음: 2번은 다시 읽어 보고, 계속이면 실패라고 알리고 앞 해 파일을 보냄');
  w = world([A(), Bf()], NOW, { err: { A: [0].concat(Array(8).fill(500)) } }); go(w); ok(!data(w).length && w.ops.some(o => o.b.step === 'fail'), '예약표 · 앞 해 파일을 못 읽음: 새해 파일만으로 보내지 않고 실패 알림');
  { const D = w => data(w).map(o => o.raw).join(), s = world([A(), Bf()], NOW, { off: true }), p = world([A(), Bf()], NOW), e = world([A(), Bf()], NOW, { err: { B: [0, 500] } }), x = world([A(), Bf()], NOW, { allThrow: true }); [s, p, e].forEach(w => go(w));
    ok(D(s).length > 1000 && D(p) === D(s) && D(e) === D(s) && p.all.some(k => /A.*B/.test(k)) && !(s.all || []).some(k => /A.*B/.test(k)) && /두 파일 동시에/.test(p.props.RESV_LAST) && !/두 파일 동시에/.test(e.props.RESV_LAST), '예약표 · 두 파일 동시에: 보낸 내용이 차례로 읽을 때와 글자까지 같음 · 한쪽 실패면 차례로 다시 읽어 같은 결과'); }
  // 연락처 넣기 쪽 예약표 읽기
  w = world([A(), Bf({ tabs: { '2027(본관)': Object.fromEntries(nos.map(n => [n, []])) } })], NOW); let st = w.resvStays_('2027-01-02', 's'); ok(!!st.main.rooms['501'].cells['2027-01-01'], '청소표 연락처 · 빈 새해 파일이면 앞 해 파일에서');
  w = world([A({ tabs: { '2026(본관)': OLD() } }), Bf({ tabs: { '2027(본관)': Object.assign(NEW(), { 999: [['2027-01-02', 1, 1, '1800012345']] }) } })], NOW); st = w.resvStays_('2027-01-02', 's'); ok(!!st.main.rooms['999'], '청소표 연락처 · 새해 파일이 다 찼으면 새해 파일에서');
});
t('한 해만(624)', () => {
  const H = { book: 2026 }, go = w => { w.props.RESV_RUN = '0'; w.props.RESV_DUE = '0'; w.props.RESV_QUIET = 'null'; w.ops.length = 0; w.google.length = 0; w.syncResv(); }, askB = w => w.google.filter(u => /spreadsheets\/B/.test(u)).length, J = w => puts(w).map(p => JSON.stringify(p)).join();
  const N9 = NEW(); N9['999'] = [['2027-01-02', 1, 77000, '1800077777']]; const O9 = OLD(); nos.forEach((n, i) => O9[n].push(['2027-04-10', 2, 120000, rn(i, 6)])); const A9 = o => A(Object.assign({ tabs: { '2026(본관)': O9, '2026(신관)': O9 } }, o)), F = [A9(), Bf({ tabs: { '2027(본관)': N9, '2027(신관)': N9 } })];
  for (const d of ['2026-12-31T20:00:00', '2027-01-01T00:10:00', NOW, '2027-02-20T12:00:00', '2027-03-05T12:00:00', '2027-04-02T12:00:00']) {
    const w = run(F, d, H), one = run([A9()], d, H); ok(J(w).length > 500 && J(w) === J(one) && !askB(w), '정산 ' + d.slice(5, 16) + ': 다 찬 새해 파일이 있어도 읽지 않고, 앞 해 파일 하나일 때와 글자까지 같은 묶음'); }
  let w = world(F, NOW, H); go(w); const b = w.ops.filter(o => o.b.step === 'data')[0].b; ok(!b.v && !b.parts && b.stays && b.file.id === 'A' && !askB(w), '예약표: 서버가 한 해만 답하면 앞 해 파일 하나만 읽어 보냄(지금 붙여 둔 스크립트의 길과 같음)');
  w = world(F, NOW, H); let st = w.resvStays_('2027-01-02', 's'); ok(!!st.main.rooms['501'].cells['2027-01-01'] && !st.main.rooms['999'] && !askB(w), '청소표 연락처: 새해 파일이 다 차 있어도 앞 해 파일에서');
  w = world([A(), Bf()], '2027-03-05T12:00:00', H); const y = w.settleRead_(null, ['2027-01']); ok(!y.fail && y.file.id === 'A', '정산 지난 달 채우기: 2027년 1월도 앞 해 파일에서');
  // 스위치는 서버 한 곳: 답을 받아 따른다
  w = world(F, NOW, H); delete w.props.BOOK_YEAR; ok(w.yrPick_(F, '2027-01-02', '03-31').neu === null, '서버 답을 아직 못 받았으면 앞 해 파일만');
  w = world(F, NOW, { book: 2026, noBook: true }); go(w); ok(w.props.BOOK_YEAR === '2026', '옛 서버(답에 스위치가 없음)면 그대로 둠');
  w = world(F, NOW); w.props.BOOK_YEAR = '2026'; go(w); ok(w.props.BOOK_YEAR === '0' && w.ops.some(o => o.b.v === 2 && o.b.parts) && w.yrPick_([Bf(), A()], '2027-01-02', '03-31').neu.id === 'B', '서버 스위치를 끄면 다음 실행부터 두 해 규칙으로(다시 붙여 넣지 않음)'); st = w.resvStays_('2027-01-02', 's'); ok(!!st.main.rooms['999'], '끄면 청소표 연락처도 새해 파일에서');
  w = world(F, NOW, { targets: 'staging,prod' }); w.props.BOOK_YEAR = '2026'; go(w); ok(w.props.BOOK_YEAR === '0', '보낼 곳이 둘이면 운영 서버의 답을 따름');
});
console.log(fail ? '보내기 스크립트 해 넘김 시험: 실패 ' + fail : '보내기 스크립트 해 넘김 시험: 통과'); process.exit(fail ? 1 : 0);
