// 0041 보내기 스크립트(tools/gsheet-push/Code.gs) 시험 — 구글 · OPS를 흉내 내 Apps Script 없이 Node에서 돌린다.
//   확인: 비밀 머리글 · 단계 순서(plan → file → data) · 서버가 준 칸만 읽음 · 구글 오류는 종류만 보냄 · 두 곳 보내기 때 시트 한 번 읽기 · 폴더 사슬 기억.
//   사용: node tools/qa/gsheet-push-test.js <저장소>
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/appsscript.json'), 'utf8'));
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };

// 시각 고정(2026-12-11): 스크립트는 시각에 따라 동작이 바뀐다(175 — 22시 뒤 · 새벽 · 정시). 기본을 낮(서울 2026-12-09 10:00)으로 고정해
//   run-all을 언제 돌려도 같은 결과가 나게 한다(전에는 실제 시각으로 돌아 22시 뒤 실패). 시각별 동작은 아래 시험이 w.now로 따로 본다.
const NOW0 = Date.parse('2026-12-09T10:00:00+09:00');
function world(opt) {
  opt = opt || {};
  const props = {}, cache = {}, log = [], triggers = [];
  const W = {
    props, cache, log, triggers, ops: [], google: [], now: NOW0,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { sleep: ms => { W.slept = (W.slept || 0) + ms; }, getUuid: () => require('crypto').randomUUID(), formatDate: (d, tz, f) => (f === 'HHmm' ? '0130' : '2026-12-09'), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, v, c) => [...require('crypto').createHash(a).update(String(v), c).digest()].map(x => x > 127 ? x - 256 : x) },
    ScriptApp: {
      getOAuthToken: () => 'gtok',
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: fn => ({ timeBased: () => ({ everyMinutes: n => ({ create: () => triggers.push({ fn, n, getHandlerFunction: () => fn }) }), everyHours: n => ({ create: () => triggers.push({ fn, n: n * 60, getHandlerFunction: () => fn }) }) }) }),
    },
    console: { log: m => log.push(String(m)), error: m => log.push('ERR ' + m) },
    // 시각 흉내(2026-12-10 A · 172 시험): W.now를 넣으면 스크립트의 Date.now · new Date()가 그 시각
    Date: (() => { class FD extends Date { constructor(...a) { super(...(a.length ? a : [W.now != null ? W.now : Date.now()])); } static now() { return W.now != null ? W.now : Date.now(); } } return FD; })(),
    UrlFetchApp: {
      fetchAll(reqs) { W.fetchAll = (W.fetchAll || 0) + 1; return reqs.map(r => W.UrlFetchApp.fetch(r.url, r)); },
      fetch(url, o) {
        o = o || {};
        const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
        if (opt.cf) {   // compareFormats: 시험 파일 T1 · 실제 R1(본관만 자료)
          const du = decodeURIComponent(url);
          if (/drive\/v3\/files\?/.test(url) && du.includes('자동 생성 시험')) return res(200, { files: [{ id: 'T1', name: '자동 생성 시험 2026-12-12 (색)' }] });
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'R1', name: '1212 청소표' }] });
          const id = (/spreadsheets\/([^/?]+)\?/.exec(url) || [])[1];
          return res(200, { sheets: [{ data: [{ rowData: du.includes('본관') ? opt.cf[id] : [] }] }] });
        }
        if (opt.cc) {   // compareContacts: 시험 파일 T1(본관만 자료) · 실제 R1
          const du = decodeURIComponent(url);
          if (/drive\/v3\/files\?/.test(url) && du.includes('자동 생성 시험')) { (W.q = W.q || []).push(du); return res(200, { files: opt.ccFiles || [{ id: 'T1', name: '자동 생성 시험 2026-12-12 (연락처 시험)' }] }); }
          if (/drive\/v3\/files\?/.test(url)) { (W.q = W.q || []).push(du); return res(200, { files: opt.ccReal || [{ id: 'R1', name: '1212 청소표' }] }); }
          const id = (/spreadsheets\/([^/]+)\//.exec(url) || [])[1], sh = opt.cc[id], main = du.includes('본관');
          if (/A12:T12/.test(du)) return res(200, { values: [opt.ccHead] });
          if (/!F13:F300/.test(du)) return res(200, { values: main ? sh.no : [] });
          if (/!D13:D300/.test(du)) return res(200, { values: [] });
          if (/!P13:Q300/.test(du)) return res(200, { values: main ? sh.ct : [] });
        }
        if (opt.cp) {   // testCopy(2026-12-11 설계 5-1): 실제 청소표 → 시험 폴더 복사 → 13행 아래 지우기
          const du = decodeURIComponent(url); (W.cp = W.cp || []).push({ url: du, method: o.method || 'get', body: o.payload });
          if (/drive\/v3\/files\?/.test(url) && du.includes('자동 생성 시험')) return res(200, { files: [{ id: 'T1', name: '자동 생성 시험 2026-12-09 (색 포함)', parents: ['TF'] }] });
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'X0', name: '1209 청소표 사본', parents: ['P'] }, { id: 'R1', name: '1209 청소표', parents: ['P'] }] });
          if (/drive\/v3\/files\/[^/?]+\?fields=parents/.test(url)) return res(200, { parents: ['TOP'] });
          if (/values:batchUpdate/.test(url)) { W.bu = JSON.parse(o.payload); return res(200, {}); }
          if (/spreadsheets\/C1\?fields=/.test(url)) return res(200, { sheets: [{ properties: { sheetId: 11, title: '청소표(본관)' } }, { properties: { sheetId: 22, title: '청소표(신관)' } }] });
          if (/spreadsheets\/C1:batchUpdate/.test(url)) { W.paint = JSON.parse(o.payload); return res(200, {}); }
          if (/\/copy\?/.test(url)) return opt.cp === 'deny' ? res(404, { error: { errors: [{ reason: 'notFound' }] } }) : res(200, { id: 'C1' });
          if (/values:batchClear/.test(url)) return res(200, {});
          if (/values:batchGet/.test(url)) return res(200, { valueRanges: [{ values: opt.cp === 'left' ? [['010-0000-0000']] : [] }] });
          if (o.method === 'patch') return res(200, {});
        }
        if (/gsheet-settle/.test(url)) {   // 정산 연동(결정 270)
          const b = JSON.parse(o.payload); W.ops.push({ url, b, secret: o.headers['x-sync-secret'], method: o.method, raw: o.payload });
          if (b.step === 'salt') return res(200, { status: 'ok', salt: 'ab'.repeat(32) });
          if (b.step === 'put') return res(200, { status: 'ok', ym: b.part.ym, bld: b.part.bld });
          if (b.step === 'fail') return res(200, { status: 'fail', code: b.code });
        }
        if (opt.yr) {   // 해 바뀜 시험(2026-12-23): 여러 예약표 파일 · 해마다 탭. opt.yr = { files, tabs: { 파일: [{ title, hidden }] }, data: { 탭: { start, n, book: [[줄, 날짜, 금액, 합친 칸 수]] } } }
          const Y = opt.yr, du = decodeURIComponent(url), ser = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
          const grid = t => { const D = Y.data[t.trim()] || {}, n = D.n || 0, s0 = D.start ? ser(D.start) : 0, cells = {};
            cells['3|3'] = { effectiveValue: { stringValue: '호수' } };
            for (let c = 0; c < n; c++) cells['3|' + (11 + c)] = { effectiveValue: { numberValue: s0 + c }, userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy-mm-dd' } } };
            const base = /신관/.test(t) ? 100 : 500; for (let r = 5; r <= 7; r++) cells[r + '|3'] = { effectiveValue: { stringValue: String(base + r - 4) } };
            const merges = []; (D.book || []).forEach(([r, d, a, span], i) => { const c = 11 + ser(d) - s0; cells[r + '|' + c] = { effectiveValue: { numberValue: a }, note: '아고다 - 시험\n예약 번호\n18000002' + String(10 + i) + '\n가짜손님', userEnteredFormat: { backgroundColor: { red: 234 / 255, green: 153 / 255, blue: 153 / 255 } } }; if (span > 1) merges.push({ startRowIndex: r, endRowIndex: r + 1, startColumnIndex: c, endColumnIndex: c + span }); });
            return { cells, merges, cols: 11 + n }; };
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: Y.files });
          const id = (/spreadsheets\/([^/?]+)/.exec(url) || [])[1]; W.yrRead = W.yrRead || [];
          if (/\?fields=/.test(url) && !/ranges=/.test(url)) return res(200, { sheets: (Y.tabs[id] || []).map(t => ({ properties: { title: t.title, hidden: !!t.hidden, gridProperties: { rowCount: 10, columnCount: grid(t.title).cols } } })) });
          const want = [...new Set((du.match(/ranges=[^&]+/g) || []).map(x => x.slice(7).replace(/^'|'!.*$/g, '').replace(/''/g, "'")))];
          if (/values:batchGet/.test(url)) return res(200, { valueRanges: want.map(t => { const G = grid(t), vals = []; for (let r = 0; r < 6; r++) { const row = []; for (let c = 0; c < G.cols; c++) { const x = G.cells[r + '|' + c]; row.push(x ? (x.effectiveValue.numberValue !== undefined ? x.effectiveValue.numberValue : x.effectiveValue.stringValue) : ''); } vals.push(row); } return { values: vals }; }) });
          W.yrRead.push(id + ':' + want.join(','));
          return res(200, { sheets: want.map(t => { const G = grid(t), rowData = []; for (let r = 0; r < 10; r++) { const values = []; for (let c = 0; c < G.cols; c++) values.push(G.cells[r + '|' + c] || {}); rowData.push({ values }); } return { properties: { title: t }, merges: G.merges, data: [{ startRow: 0, startColumn: 0, rowData }] }; }) });
        }
        if (opt.st) {   // 가짜 예약표(정산): 4행 = 날짜(L열부터 2026-11-01 ~ 12-31, 날짜 서식), D열 호수 501 · 502 · 503, 12/3 501호 = 아고다 칸(메모에 가짜 이름 · 전화 · 번호)
          const ser = d => Math.round((Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5), s0 = ser('2026-11-01T00:00:00Z');
          const cellOf = (r, c) => {
            if (r === 3 && c === 3) return { effectiveValue: { stringValue: '호수' } };
            if (r === 3 && c >= 11 && c < 72) return { effectiveValue: { numberValue: s0 + c - 11 }, userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy-mm-dd' } } };
            if (r >= 5 && r <= 7 && c === 3) return { effectiveValue: { stringValue: String(496 + r) } };
            if (r === 5 && c === 11 + 32) return { effectiveValue: { numberValue: 120000 }, note: '아고다 - 시험\n예약 번호\n1800000101\n김가짜 010-1234-5678', userEnteredFormat: { backgroundColor: { red: 234 / 255, green: 153 / 255, blue: 153 / 255 } } };
            return null;
          };
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'ST', name: '01. 2026 [가짜] 예약표', modifiedTime: W.stMod || 'm1' }] });
          if (/spreadsheets\/ST\?fields=/.test(url)) return res(200, { sheets: [{ properties: { title: '2026(본관)', gridProperties: { rowCount: 10, columnCount: 72 } } }] });
          if (/spreadsheets\/ST\/values:batchGet/.test(url)) { const vals = []; for (let r = 0; r < 6; r++) { const row = []; for (let c = 0; c < 72; c++) { const x = cellOf(r, c); row.push(x && x.effectiveValue ? (x.effectiveValue.numberValue !== undefined ? x.effectiveValue.numberValue : x.effectiveValue.stringValue) : ''); } vals.push(row); } return res(200, { valueRanges: [{ values: vals }] }); }
          if (/spreadsheets\/ST\?ranges=/.test(url)) {
            W.stRanges = decodeURIComponent(url).match(/ranges=[^&]+/g).map(x => x.slice(7)); W.stFields = decodeURIComponent(url);
            const rowData = []; for (let r = 0; r < 10; r++) { const values = []; for (let c = 0; c < 72; c++) values.push(cellOf(r, c) || {}); rowData.push({ values }); }
            return res(200, { sheets: [{ properties: { title: '2026(본관)' }, merges: [], data: [{ startRow: 0, startColumn: 0, rowData }] }] });
          }
        }
        if (/supabase\.co/.test(url) && !/gsheet-resv/.test(url)) {
          const b = JSON.parse(o.payload); W.ops.push({ url, b, secret: o.headers['x-sync-secret'], method: o.method });
          if (opt.ops401) return res(401, { error: 'x' });
          if (b.step === 'plan') return res(200, { status: 'plan', q: "name = '1209 청소표'", fields: 'files(id,name,createdTime,modifiedTime,parents)' });
          if (b.step === 'file') return res(200, opt.nochange || (opt.seenMod && W.seen === W.fileMod) ? { status: 'nochange' } : { status: 'need', fileId: 'F1', ranges: { head: ["'청소표(본관)'!A12:R12"], data: ["'청소표(본관)'!A1:F5", "'청소표(본관)'!C13:L700"] } });
          if (b.step === 'data') { W.seen = W.fileMod; return res(200, { status: 'ok' }); }
          if (b.step === 'fail') return res(200, { status: 'fail', code: b.code });
          if (b.step === 'make') return res(200, opt.mk ? opt.mk(b) : { status: 'none' });
          if (b.step === 'made' || b.step === 'makefail') return res(200, { status: 'ok' });
        }
        if (/gsheet-resv/.test(url)) {
          const b = JSON.parse(o.payload); W.ops.push({ url, b, secret: o.headers['x-sync-secret'], method: o.method, raw: o.payload });
          if (b.step === 'plan') return res(200, Object.assign({ status: 'plan', q: "name contains '예약표'", fields: 'files(id,name,modifiedTime)', head: ['동', '호수', '객실명'], win: [-45, 91], gDays: 7, borders: true, mask: 'sheets(x)', today: '2026-12-09' }, opt.split ? { vmask: 'sheets(v)', bmask: 'sheets(b)' } : {}));
          if (b.step === 'file') return res(200, opt.rvNochange ? { status: 'nochange' } : { status: 'need', file: { id: 'RS', name: '01. 2026 [가짜] 예약표', modifiedTime: 'm1' } });
          if (b.step === 'data') return res(200, { status: 'ok', n: 1 });
          if (b.step === 'fail') return res(200, { status: 'fail', code: b.code });
        }
        W.google.push({ url, auth: (o.headers || {}).Authorization, method: o.method || 'get' });
        if (opt.tc) {   // 시험 파일(자동 생성 시험 …) — testContacts(결정 189 = 가)
          const du = decodeURIComponent(url);
          if (/drive\/v3\/files\?/.test(url) && du.includes('자동 생성 시험')) return res(200, { files: [{ id: 'T1', name: opt.tcName || '자동 생성 시험 2026-12-09 (색 포함)', modifiedTime: 'm' }] });
          if (/spreadsheets\/T1\/values\//.test(url) && /A12:T12/.test(du)) return res(200, { values: [du.includes('본관') ? ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨 리모컨', '연락처', '연락수단', '발송확인'] : ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인']] });
          if (/spreadsheets\/T1\/values\//.test(url) && /F13:F300/.test(du)) return res(200, { values: [['201'], ['999']] });
          if (opt.tcKind && /spreadsheets\/T1\/values\//.test(url) && /!H13:H300/.test(du)) return res(200, { values: [[opt.tcKind], ['재실청소']] });
          if (/spreadsheets\/T1\/values\//.test(url)) return res(200, { values: [] });
          if (/spreadsheets\/T1\/values:batchUpdate/.test(url)) { W.bu = JSON.parse(o.payload); return res(200, {}); }
        }
        if (opt.rv) {   // 가짜 예약표: 3행 = 동 · 호수 · 객실명 · 비밀번호, 4행 = 날짜(L열부터 2026-11-01 ~ 12-31), 5행 = 201호
          const ser = d => Math.round((Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5), s0 = ser('2026-11-01T00:00:00Z');
          const cell = (r, c) => { if (r === 2) return ['동', '호수', '객실명', '비밀번호'][c]; if (r === 3 && c >= 11 && c < 72) return s0 + c - 11; if (r === 4) { if (c < 4) return ['A', '201', '1B', '7391#'][c]; if (c === 11 + 37) return 100000; } return undefined; };
          const grid = { rowCount: 6, columnCount: 72 + (opt.rvShift || 0) };
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'RS', name: '01. 2026 [가짜] 예약표', modifiedTime: 'm1' }] });
          if (/spreadsheets\/RS\?fields=/.test(url)) return res(200, { sheets: [{ properties: { title: '2026(본관)', gridProperties: grid } }].concat(opt.rvLegend ? [{ properties: { title: '플랫폼 색상', gridProperties: { rowCount: 5, columnCount: 3 } } }] : []) });
          if (opt.rvLegend && /spreadsheets\/RS\?ranges=/.test(url) && decodeURIComponent(url).includes('플랫폼 색상')) return res(200, { sheets: [{ data: [{ rowData: [{ values: [{ effectiveValue: { stringValue: '아고다' }, userEnteredFormat: { backgroundColor: { red: 1, green: 0.6, blue: 0 } } }, { effectiveValue: { stringValue: '흰 칸' } }] }] }] }] });
          const ab = a => { const m = /^([A-Z]+)(\d+)$/.exec(a); let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return [n - 1, +m[2] - 1]; };
          const rng = r => { const m = /!([A-Z]+\d+):([A-Z]+\d+)$/.exec(r); const [c1, r1] = ab(m[1]), [c2, r2] = ab(m[2]); return { c1, r1, c2, r2 }; };
          const shift = c => c - (opt.rvMove || 0);
          if (/values:batchGet/.test(url)) { const rs = decodeURIComponent(url).match(/ranges=[^&]+/g).map(x => x.slice(7)); return res(200, { valueRanges: rs.map(r => { const g = rng(r), values = []; for (let y = g.r1; y <= g.r2; y++) { const row = []; for (let x = g.c1; x <= g.c2; x++) { const v = cell(y, shift(x)); row.push(v === undefined ? '' : v); } values.push(row); } return { values }; }) }); }
          if (opt.rvFail && opt.rvFail.length && /spreadsheets\/RS\?ranges=/.test(url)) return res(opt.rvFail.shift(), { error: { status: 'UNAVAILABLE' } });   // 2026-12-22 읽기 실패 흉내(앞에서부터 하나씩)
          if (/spreadsheets\/RS\?ranges=/.test(url)) {
            const rs = decodeURIComponent(url).match(/ranges=[^&]+/g).map(x => x.slice(7));
            return res(200, { sheets: [{ properties: { title: '2026(본관)' }, merges: [{ startRowIndex: 4, endRowIndex: 5, startColumnIndex: 48, endColumnIndex: 51 }], data: rs.map(r => { const g = rng(r), rowData = [];
              for (let y = g.r1; y <= g.r2; y++) { const values = []; for (let x = g.c1; x <= g.c2; x++) { const v = cell(y, shift(x)), o = {}; if (v !== undefined) o.effectiveValue = typeof v === 'number' ? { numberValue: v } : { stringValue: v }; if (y === 4 && shift(x) === 48 && /backgroundColor/.test(decodeURIComponent(url))) { o.userEnteredFormat = { backgroundColor: { red: 1, green: 0.6, blue: 0 } }; o.effectiveFormat = { backgroundColor: { red: 1, green: 0.6, blue: 0 } }; } if (y === 4 && shift(x) === 48) o.note = opt.rvNote || '아고다\n투숙객 이름: 김가짜\n예약번호: AG10001\n휴대폰 010-1234-5678\n카드 4111 1111 1111 1111'; values.push(o); } rowData.push({ values, }); }
              return { startRow: g.r1, startColumn: g.c1, rowData, rowMetadata: rowData.map(() => ({})) }; }) }] });
          }
        }
        if (opt.resv) {
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'RS', name: '01. 2026 [가짜] 예약표' }, { id: 'X', name: '01. 2026 [가짜] 예약표 사본' }] });
          if (/spreadsheets\/RS\?fields=/.test(url)) return res(200, { sheets: [{ properties: { title: '2026(본관)', gridProperties: { rowCount: 10, columnCount: 40 } } }, { properties: { title: '숨김', hidden: true, gridProperties: { rowCount: 1, columnCount: 1 } } }] });
          if (/values:batchGet/.test(url)) return res(200, { valueRanges: [{ values: [[], [], [null, 46364, 46365, 46366]] }] });
          if (/spreadsheets\/RS\?/.test(url)) return res(200, { sheets: [{ merges: [{}], data: [{ rowData: [{ values: [{ effectiveValue: { stringValue: '김가짜' }, note: '010-1234-5678 예약번호 12345678' }] }] }] }] });
        }
        if (opt.g403 && /drive\/v3\/files\?/.test(url)) return res(403, { error: { message: '010-1234-5678', errors: [{ reason: 'accessNotConfigured', message: '010-1234-5678' }] } });
        if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'F1', name: opt.fileName || '1209 청소표', modifiedTime: W.fileMod || 'm0', parents: ['M12'] }] });
        const m = /drive\/v3\/files\/([^?]+)\?/.exec(url);
        if (m) return res(200, { parents: { M12: ['Y26'], Y26: ['TOP'], TOP: ['DRV'] }[m[1]] || [] });
        if (/sheets\.googleapis\.com/.test(url)) return res(200, { valueRanges: [{ range: 'x', values: [['머리']] }, { range: 'y', values: [[1]] }, { range: 'z' }] });
        return res(404, {});
      },
    },
  };
  const names = ['PropertiesService', 'CacheService', 'LockService', 'Utilities', 'ScriptApp', 'console', 'UrlFetchApp', 'Date'];
  const api = new Function(...names, (opt.st ? fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Settle.gs'), 'utf8') + '\n' : '') + src + '\nreturn { settleOn, settleOff, settleUseProd, settleStagingOff, syncSettle, syncSettleNow, settleDry, setup, sync, useProd, stagingOff, status, newSecret, measureResv, measureResv2, resvOn, resvOff, syncResv, resvUseProd, resvStagingOff, testContacts, testCopy, compareContacts, compareFormats, sortByVia_, syncNow, makeNowStaging, diagMemos, memoShape_, memoKeep_, memoMask_ };')(...names.map(n => W[n]));
  return Object.assign(W, api);
}

ok(JSON.stringify(man.oauthScopes.slice().sort()) === JSON.stringify(['https://www.googleapis.com/auth/documents', 'https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/script.scriptapp', 'https://www.googleapis.com/auth/spreadsheets']), '구글 권한 5개만(드라이브 · 시트 읽기 · 쓰기(2026-12-11 대표 "그럼 더 큰 권한으로 가자" · 결정 189), 문서 채우기(인보이스, 2026-12-17 결정 260 = 가), 보내기, 실행 예약)');
ok(man.webapp && man.webapp.executeAs === 'USER_DEPLOYING' && man.webapp.access === 'ANYONE_ANONYMOUS', '웹 앱(인보이스): 회사 계정으로 실행 · 로그인 없이 부름(본문 비밀로 막음 — Invoice.gs doPost)');
// 넓은 권한 대신 코드에서 막는다(2026-12-11 Ops 5기): 구글에 쓰는 호출(post · patch · put · delete)은 testContacts · testCopy 안에만 있어야 한다.
//   그 밖의 post는 OPS 서버로 보내는 post_ 하나뿐. 새 쓰기 함수(01:00 만들기 단계 등)를 넣으면 이 목록을 함께 고치며 검토한다.
{ const L = src.split('\n'), bad = [];
  let fn = '';
  const WR = ['fillContacts_', 'copyClear_', 'paintRows_', 'makeTick_', 'makeNowStaging', 'post_', 'postRaw_'];   // 구글 쓰기가 허락된 함수(2026-12-12: 01:00 만들기 단계 makeTick_ · 공용 copyClear_ · fillContacts_)
  L.forEach((l, i) => { const m = /^function ([A-Za-z0-9_]+)/.exec(l); if (m) fn = m[1];
    if (/method:\s*'(post|patch|put|delete)'/.test(l) && !WR.includes(fn)) bad.push(fn + ':' + (i + 1)); });
  ok(!bad.length, '구글 쓰기 호출은 ' + WR.join(' · ') + '에만: ' + (bad.join(', ') || '없음'));
  const part = (a, b) => src.slice(src.indexOf('function ' + a + '('), src.indexOf(b));
  const tc = part('testContacts', 'function fillContacts_('), fc = part('fillContacts_', '// ---- 시험: 01:00'), cc = part('copyClear_', '// ---- 줄 색 다시 칠하기'), pr = part('paintRows_', '// ---- 01:00 내일 청소표'), mk = part('makeTick_', '// ---- 시험 DB에서 만들기 한 번'), ms = part('makeNowStaging', '// ---- 서버 덜 부르기');
  ok(/indexOf\(MAKE_TEST_PREFIX\) === 0/.test(tc) && /\^\\d\{4\} 청소표\$/.test(tc) && /fillContacts_\(f\.id, /.test(tc) && /encodeURIComponent\(fileId\)/.test(fc) && !/encodeURIComponent\((?!fileId|r\))[^)]*\)\s*\+\s*'\/values:batchUpdate/.test(fc), 'testContacts: 쓰는 파일 = 이름이 "자동 생성 시험 "으로 시작 · "MMDD 청소표" 꼴 아님인 파일만(fillContacts_는 받은 파일에만)');
  const enc = (cc.match(/encodeURIComponent\(([^)]*)\)/g) || []).map(x => x.slice(19, -1)), srcUse = cc.match(/encodeURIComponent\(srcId\)[^;]*/g) || [];
  ok(enc.every(x => x === 'id' || x === 'srcId' || x === 'r') && srcUse.length === 1 && /\/copy\?/.test(srcUse[0]), 'copyClear_: 원본(srcId)은 복사 원본으로만, 지우기 · 휴지통은 방금 만든 복사본(id)만: ' + enc.join(','));
  ok((pr.match(/encodeURIComponent\(([^)]*)\)/g) || []).every(x => x === 'encodeURIComponent(fileId)' || /sheetId,title/.test(x)) && /paintRows_\(c\.id, /.test(mk), 'paintRows_: 받은 파일(makeTick_이 방금 만든 복사본 c.id)에만 색을 칠함');
  ok(/if \(!r\.test \|\| !r\.folder/.test(mk) && /copyClear_\(r\.template, r\.folder,/.test(mk) && (mk.match(/encodeURIComponent\(([^)]*)\)/g) || []).every(x => x === 'encodeURIComponent(c.id)') && /fillContacts_\(c\.id, /.test(mk), 'makeTick_: 시험 폴더(서버가 준 것)에만 만들고, 값 · 연락처는 방금 만든 복사본(c.id)에만 — 실제 폴더 만들기는 꺼 둠(결정 185)');
  ok(!/OPS_URLS\.prod|RESV_URLS|resvStays_|fillContacts_|MAKE_DONE|targets/.test(ms) && /OPS_URLS\.staging/.test(ms) && /yfiles: \[\]/.test(ms) && (ms.match(/encodeURIComponent\(([^)]*)\)/g) || []).every(x => x === 'encodeURIComponent(c.id)'), 'makeNowStaging(0064 시험): 코드에 운영 주소 · 예약표 서버 · MAKE_DONE 없음, 전날 파일 목록 안 보냄, 값은 방금 만든 복사본에만'); }
ok(!/supabase\.co\/(rest|auth)|service_role|SYNC_SECRET\s*=\s*['"][0-9a-f]{16}/i.test(src), '스크립트에 비밀 · DB 직접 주소 없음(서버 함수 주소만)');

let w = world();
w.setup();
ok(/^[0-9a-f]{64}$/.test(w.props.SYNC_SECRET) && w.props.OPS_TARGETS === 'staging' && w.triggers.length === 1 && w.triggers[0].n === 5 && w.log.includes(w.props.SYNC_SECRET), 'setup: 비밀 64자 생성 · 보낼 곳 = 시험 · 5분 트리거 1개 · 비밀을 실행 기록에 1번 보여 줌');
const s0 = w.props.SYNC_SECRET; w.setup();
ok(w.props.SYNC_SECRET === s0 && w.triggers.length === 1, 'setup 다시: 비밀 그대로 · 트리거 겹치지 않음');

w.sync();
const steps = w.ops.map(o => o.b.step).join(',');
ok(steps === 'plan,file,data' && w.ops.every(o => o.secret === s0 && o.method === 'post' && /vgdavojjtfchdlfzngtk/.test(o.url)), '바뀐 파일: plan → file → data 순서 · 비밀 머리글 · 시험 주소로만');
const sheet = w.google.find(g => /sheets/.test(g.url));
const asked = sheet && decodeURIComponent(sheet.url).match(/ranges=[^&]+/g).map(x => x.slice(7));
ok(asked && asked.join('|') === "'청소표(본관)'!A12:R12|'청소표(본관)'!A1:F5|'청소표(본관)'!C13:L700" && /UNFORMATTED_VALUE/.test(sheet.url), '시트는 서버가 준 칸만(머리글 + 자료 순서) 읽음');
const dataB = w.ops.find(o => o.b.step === 'data').b;
ok(dataB.values.length === 3 && dataB.values.every(v => !('range' in v)) && JSON.stringify(dataB.chains.F1) === '["M12","Y26","TOP","DRV"]', 'data: 값만 보냄(범위 글자는 서버 것) · 상위 폴더 사슬 3단계 + 그 위 1개');
ok(w.google.every(g => g.auth === 'Bearer gtok'), '구글 호출은 스크립트 계정 토큰으로');
const nFolder = w.google.filter(g => /files\/[^?]+\?/.test(g.url)).length; w.ops.length = 0; w.google.length = 0; w.props.CLEAN_SLOT = ''; w.props.CLEAN_QUIET = 'null'; w.sync();
ok(nFolder === 3 && w.google.length > 0 && w.google.filter(g => /files\/[^?]+\?/.test(g.url)).length === 0, '폴더 사슬은 기억해 두고 다음 실행 때 다시 묻지 않음');

w = world({ nochange: true }); w.setup(); w.sync();
ok(w.ops.map(o => o.b.step).join(',') === 'plan,file' && !w.google.some(g => /sheets/.test(g.url)), '변경 없음: 시트를 읽지 않음(구글 1번 + OPS 2번)');

w = world({ g403: true }); w.setup(); w.sync();
const f = w.ops.find(o => o.b.step === 'fail');
ok(f && f.b.code === 'gperm' && Object.keys(f.b).join(',') === 'step,code' && !JSON.stringify(w.ops).includes('010-1234'), '구글 403: 종류(gperm)만 보냄 — 구글 오류 글은 보내지 않음');
// setup이 로그에 찍는 무작위 비밀(64자리 16진수)에 '010'이 섞이는 때가 있어 빼고 본다 — 2026-12-12 가끔 실패(약 40번에 1번) 원인
ok(/파일 찾기 403 accessNotConfigured/.test(w.props.LAST) && !/010/.test((w.props.LAST + ' ' + w.log.join(' ')).replace(/\b[0-9a-f]{64}\b/g, '')), '구글 403: 스크립트 기록(status)에 단계 · 번호 · 이유 낱말만(구글 오류 글 · 값 없음)');

w = world(); w.setup(); w.useProd(); w.sync();
const urls = w.ops.filter(o => o.b.step === 'data').map(o => o.url);
ok(urls.length === 2 && /vgdav/.test(urls[0]) && /vtlze/.test(urls[1]) && w.google.filter(g => /sheets/.test(g.url)).length === 1, 'useProd: 시험 + 운영 두 곳 · 시트는 한 번만 읽음');
w.stagingOff(); ok(w.props.OPS_TARGETS === 'prod', 'stagingOff: 운영만');

w = world({ ops401: true }); w.setup(); let thrown = false; try { w.sync(); } catch (e) { thrown = true; }
ok(thrown && w.log.some(l => /SYNC_CALL_SECRET/.test(l)) && /오류/.test(w.props.LAST || '') && JSON.parse(w.props.RUN_MS).length === 1, 'OPS 401: 비밀 확인 안내 · 마지막 결과 · 실행 시간 기록 · 실행 실패로 끝남(구글 실패 메일 = 예비 알림)');
// ---- 정산 연동(결정 270 · 272 · 274) ----
{ const ws = world({ st: true }); ws.props.SYNC_SECRET = 's3cret';
  ws.settleOn(); ok(ws.triggers.some(t => t.fn === 'syncSettle' && t.n === 60) && ws.props.SETTLE_TARGETS === 'staging' && /하루 2번\(08시 · 23시\)/.test(ws.log.join('\n')), 'settleOn: 1시간마다 깨어나는 syncSettle(일은 08 · 23시만) · 처음엔 시험 DB만');
  // 하루 2번 08 · 23시(2026-12-18 대표 결정, 274 = 가 "07~23시 1시간마다"를 바꿈)
  ws.now = Date.parse('2026-12-09T06:30:00+09:00'); ws.syncSettle(); ws.now = Date.parse('2026-12-09T10:00:00+09:00'); ws.syncSettle(); ws.now = Date.parse('2026-12-09T22:50:00+09:00'); ws.syncSettle();
  ok(ws.ops.length === 0 && ws.google.length === 0, 'syncSettle: 08시 · 23시가 아니면(06:30 · 10:00 · 22:50) 아무것도 하지 않음 — 구글도 안 읽음');
  ws.now = Date.parse('2026-12-09T08:10:00+09:00'); ws.syncSettle();
  const puts = ws.ops.filter(o => o.b.step === 'put'), raw = ws.ops.map(o => o.raw || '').join('\n');
  ok(ws.ops[0] && ws.ops[0].b.step === 'salt' && ws.ops.every(o => o.secret === 's3cret' && /vgdavojjtfchdlfzngtk/.test(o.url)) && puts.length >= 1 && puts.every(o => ['2026-11', '2026-12', '2027-01'].includes(o.b.part.ym) && o.b.src_modified === 'm1'), 'syncSettle: 열쇠 받기 → 지난달 · 이번 달 · 다음 달 묶음을 시험 DB에 보냄(비밀 머리글): ' + puts.map(o => o.b.part.ym + ' ' + o.b.part.bld + ' 칸 ' + o.b.part.cells).join(', '));
  ok(puts.some(o => o.b.part.cells >= 1 && Object.keys(o.b.part.payload.memo).length === 1) && !/김가짜|010-1234|1234-5678|12345678|1800000101|예약 번호/.test(raw), 'syncSettle: 보낸 묶음에 메모 원문 · 이름 · 전화 · 예약번호 전체 없음(결정 91 · 272 = 가)');
  ok(ws.stRanges && ws.stRanges.some(r => /2026\(본관\)'!A1:K10$/.test(r)) && ws.stRanges.some(r => /2026\(본관\)'!L1:/.test(r)) && /userEnteredValue\.formulaValue/.test(ws.stFields) && /backgroundColor/.test(ws.stFields) && /note/.test(ws.stFields), 'syncSettle: 읽기 = A~K + 날짜 칸(값 · 수식 · 메모 · 칸 색 · 서식)');
  const g1 = ws.google.length, n1 = ws.ops.length; ws.now = Date.parse('2026-12-09T08:40:00+09:00'); ws.stMod = 'm1b'; ws.syncSettle(); ok(ws.ops.length === n1 && ws.google.length === g1, 'syncSettle: 같은 시각 칸(08시)에는 1번만 — 두 번째는 구글도 안 읽음');
  ws.stMod = 'm1'; ws.now = Date.parse('2026-12-09T23:05:00+09:00'); ws.syncSettle(); ok(ws.ops.length === n1 && /변경 없음/.test(ws.props.SETTLE_LAST), 'syncSettle(23시): 예약표 수정 시각이 그대로면 서버를 부르지 않음');
  ws.stMod = 'm2'; ws.now = Date.parse('2026-12-10T08:05:00+09:00'); ws.syncSettle(); ok(ws.ops.length > n1, 'syncSettle: 예약표가 바뀌면 다음 칸(다음 날 08시)에 다시 보냄');
  const n2 = ws.ops.length; ws.now = Date.parse('2026-12-10T13:00:00+09:00'); ws.syncSettleNow(); ok(ws.ops.length > n2, 'syncSettleNow: 시각 · 바뀜과 상관없이 지금 한 번 보냄');
  // 바뀐 묶음만 보내기(2026-12-18): 예약표 수정 시각이 바뀌어도 묶음 내용이 같으면 그 묶음은 안 보냄 · 날이 바뀌면 모두 다시
  { const np = ws.ops.filter(o => o.b.step === 'put').length; ws.stMod = 'm3'; ws.now = Date.parse('2026-12-10T23:01:00+09:00'); ws.syncSettle(); const np2 = ws.ops.filter(o => o.b.step === 'put').length;
    ok(np2 === np && /같은 묶음 \d+개 안 보냄/.test(ws.props.SETTLE_LAST) && /:same/.test(ws.props.SETTLE_LAST), 'syncSettle: 수정 시각만 바뀌고 묶음이 같으면 put 0번(같은 묶음 안 보냄)');
    ws.now = Date.parse('2026-12-11T08:02:00+09:00'); ws.stMod = 'm4'; ws.syncSettle(); const np3 = ws.ops.filter(o => o.b.step === 'put').length;
    ok(np3 > np2 && JSON.parse(ws.props.SETTLE_SENT).d === '2026-12-11', '다음 날 첫 실행은 같은 묶음도 모두 다시 보냄(서버가 비었을 때 대비)');
    // 하루 예산: 오늘 청소표 + 예약표 + 정산 실행이 80분 이상이면 건너뜀(서버 · 구글 안 부름)
    ws.props.USE_DAY = JSON.stringify({ d: '2026-12-11', clean: 12 * 60000, resv: 68 * 60000, settle: 60000 }); const n4 = ws.ops.length, g4 = ws.google.length;
    ws.stMod = 'm5'; ws.now = Date.parse('2026-12-11T23:03:00+09:00'); ws.syncSettle();
    ok(ws.ops.length === n4 && ws.google.length === g4 && /건너뜀 — 오늘 실행 81분/.test(ws.props.SETTLE_LAST), '하루 예산: 오늘 실행 81분(80분 이상)이면 23시 정산 건너뜀 · 기록에 남김'); }
  const wd = world({ st: true }); wd.settleDry(); ok(wd.ops.length === 0 && wd.log.some(l => /묶음 \d+ms/.test(l)) && wd.log.some(l => /항목 KB: 칸 \d+ · 밤 \d+ .*메모 \d+\(한 메모 낱말 \d+ · 낱말 번호 \d+\) · 낱말 사전 \d+\(\d+개\)/.test(l)) && !/김가짜|010-1234|1800000101/.test(wd.log.join('\n')), 'settleDry: 서버로 보내지 않고 걸린 시간 · 크기 · 항목별 KB만 기록(값 없음)'); }
// ---- 해 바뀜(2026-12-23 Ops 11기): 해마다 예약표 파일 · 탭을 따로 고르고, 빈 해 · 칸 0 · 신관 탭만은 보내지 않음(11 · 12월이 빈 자료로 덮이지 않게) ----
{ const F26 = { id: 'A26', name: '01. 2026 서초 예약표', modifiedTime: 'a1' }, F27 = { id: 'B27', name: '02. 2027 서초 예약표', modifiedTime: 'b1' };
  const T26 = [{ title: '2026(본관)' }, { title: '2026(신관)' }], T27 = [{ title: '2027(본관)' }, { title: '2027(신관)' }];
  const D26 = { start: '2026-10-15', n: 78, book: [[5, '2026-11-20', 90000, 2], [6, '2026-12-10', 120000, 3], [5, '2026-12-30', 200000, 2]] }, D26a = { start: '2026-10-15', n: 78, book: [[6, '2026-12-05', 80000, 1]] };
  const D27 = { start: '2027-01-01', n: 59, book: [[5, '2027-01-01', 210000, 2], [7, '2027-01-15', 70000, 1]] }, D27a = { start: '2027-01-01', n: 59, book: [] };
  const run = (yr, day) => { const w = world({ yr, st: true }); w.props.SYNC_SECRET = 's'; w.props.SETTLE_TARGETS = 'staging'; w.now = Date.parse(day + 'T13:00:00+09:00'); w.syncSettleNow();
    const puts = w.ops.filter(o => o.b.step === 'put').map(o => o.b.part), fails = w.ops.filter(o => o.b.step === 'fail').map(o => o.b.code);
    return { w, puts, fails, has: (ym, b) => puts.find(p => p.ym === ym && p.bld === b), sig: puts.map(p => p.ym.slice(2) + p.bld[0] + p.cells).sort().join(' ') }; };
  // 2027 파일이 아직 없음(지금): 11 · 12월은 2026 파일, 2027-01은 보내지 않음
  let R = run({ files: [F26], tabs: { A26: T26 }, data: { '2026(본관)': D26, '2026(신관)': D26a } }, '2026-12-28');
  ok(R.has('2026-11', 'main') && R.has('2026-12', 'main') && R.has('2026-12', 'annex') && !R.puts.some(p => p.ym === '2027-01') && R.fails.includes('year') && /2027년 보내지 않음/.test(R.w.props.SETTLE_LAST), '해 바뀜: 2027 파일이 없으면 11 · 12월만 보내고 2027-01은 보내지 않음(실패 기록 year) — ' + R.sig);
  const base = R.sig;
  // 새 2027 파일(가장 최근 수정)이 비어 있음: 11 · 12월은 그대로 2026 파일에서(전에는 새 파일만 골라 칸 0으로 덮음)
  R = run({ files: [F27, F26], tabs: { A26: T26, B27: T27 }, data: { '2026(본관)': D26, '2026(신관)': D26a } }, '2026-12-28');
  ok(R.sig === base && R.w.yrRead.some(x => /^A26:2026/.test(x)) && R.puts.every(p => p.cells > 0), '해 바뀜: 새 2027 파일이 비어 있어도 11 · 12월은 2026 파일에서 같은 묶음 · 칸 0 묶음 안 보냄 — ' + R.sig);
  // 새 2027 파일에 1월만: 12/28에 01월은 2027 파일, 11 · 12월은 2026 파일 / 1/2에 12월은 2026 파일, 1 · 2월은 2027 파일
  const yrJan = { files: [F27, F26], tabs: { A26: T26, B27: T27 }, data: { '2026(본관)': D26, '2026(신관)': D26a, '2027(본관)': D27, '2027(신관)': D27a } };
  R = run(yrJan, '2026-12-28');
  ok(base.split(' ').every(x => R.sig.split(' ').includes(x)), '해 바뀜: 2027 파일에 1월만 있어도 11 · 12월은 2026 파일에서 같은 칸 수 — ' + R.sig);
  ok(R.has('2027-01', 'main') && R.has('2027-01', 'main').cells === 2 && R.w.yrRead.some(x => /^B27:2027/.test(x)) && R.w.yrRead.some(x => /^A26:2026/.test(x)), '해 바뀜: 2027-01은 2027 파일에서(칸 ' + (R.has('2027-01', 'main') || {}).cells + ')');
  const R2 = run(yrJan, '2027-01-02');
  ok(R2.has('2026-12', 'main') && R2.has('2026-12', 'main').cells === R.has('2026-12', 'main').cells && R2.has('2027-01', 'main') && !R2.puts.some(p => p.ym === '2027-02' && !p.cells), '해 바뀜(1/2): 12월은 2026 파일에서 그대로 · 1월은 2027 파일 · 칸 0인 2월은 안 보냄 — ' + R2.sig);
  // 연말연시 투숙: 12/30 ~ 1/2(2026 탭 12/30 · 31 + 2027 탭 1/1 · 2) — 12월 밤 2 · 1월 밤 2가 각 달에
  const n12 = (R2.has('2026-12', 'main').payload.nights || []).filter(n => n[0] >= '2026-12-30').length, n01 = (R2.has('2027-01', 'main').payload.nights || []).filter(n => n[0] <= '2027-01-02').length;
  ok(n12 === 2 && n01 === 2, '해 바뀜: 연말연시에 걸친 투숙은 12월 밤 ' + n12 + ' · 1월 밤 ' + n01 + '으로 각 달에(빠지거나 두 번 세지 않음)');
  // 한 파일에 2026 · 2027 탭이 같이: 해마다 따로 읽음(같은 파일 두 번, 탭만 다름)
  R = run({ files: [F26], tabs: { A26: T26.concat(T27) }, data: { '2026(본관)': D26, '2026(신관)': D26a, '2027(본관)': D27, '2027(신관)': D27a } }, '2026-12-28');
  ok(R.has('2026-12', 'main') && R.has('2027-01', 'main') && R.w.yrRead.filter(x => /^A26:/.test(x)).length === 2 && R.w.yrRead.every(x => !/2026.*2027|2027.*2026/.test(x)), '해 바뀜: 한 파일에 두 해 탭 — 해마다 그 해 탭만 따로 읽어 둘 다 보냄');
  // 본관 탭 숨김: 그 해는 보내지 않음(신관 방이 본관 묶음으로 들어가지 않게) / 탭 이름 바뀜: 그 해 탭 없음 → 보내지 않음
  R = run({ files: [F26], tabs: { A26: [{ title: '2026(본관)', hidden: true }, { title: '2026(신관)' }] }, data: { '2026(본관)': D26, '2026(신관)': D26a } }, '2026-12-28');
  ok(!R.puts.length && R.fails.includes('head') && /본관\) 탭 숨김/.test(R.w.props.SETTLE_LAST), '해 바뀜: 본관 탭이 숨겨지면 그 해는 아무것도 보내지 않음(옛 자료 유지)');
  R = run({ files: [F26], tabs: { A26: [{ title: '2026 (본관)' }, { title: '2026 (신관)' }] }, data: { '2026 (본관)': D26, '2026 (신관)': D26a } }, '2026-12-28');
  ok(!R.puts.length && R.fails.includes('nofile'), '해 바뀜: 탭 이름이 바뀌면(2026 (본관)) 그 해 탭을 못 찾아 보내지 않음');
  R = run({ files: [F26], tabs: { A26: [{ title: '2026(본관)' }, { title: '2026(신관)', hidden: true }] }, data: { '2026(본관)': D26, '2026(신관)': D26a } }, '2026-12-28');
  ok(R.has('2026-12', 'main') && !R.has('2026-12', 'annex'), '해 바뀜: 신관 탭만 숨기면 본관 묶음만 보내고 신관은 옛 자료 유지');
}
w.status(); ok(/평균 \d+ms/.test(w.log[w.log.length - 1]), 'status: 최근 실행 평균 시간 보여 줌(트리거 한도 확인용)');

w = world({ resv: true }); w.measureResv();
const ml = w.log.join('\n');
ok(/2026\(본관\) 10줄×40칸/.test(ml) && /메모 1 · 합친 칸 1/.test(ml) && !/김가짜|010-1234|12345678/.test(ml) && w.ops.length === 0, 'measureResv: 탭 · 줄 · 칸 · 메모 수 · 합친 칸 수만 기록(이름 · 메모 글 · 번호 없음) · OPS로 보내지 않음 · 사본 파일 무시');
w = world({ resv: true }); w.measureResv2();
const m2 = w.log.join('\n'), m2u = w.google.map(g => decodeURIComponent(g.url));
ok(/③ 두 탭 머리 줄 묶어 1번 \d+ms/.test(m2) && /⑥ 두 탭 −45~\+60일 묶어 1번 \(범위 2개\)/.test(m2) && /⑧/.test(m2) && !/김가짜|010-1234|12345678/.test(m2) && w.ops.length === 0 && m2u.some(u => (u.match(/ranges=/g) || []).length === 2 && /fields=sheets/.test(u)), 'measureResv2: 호출 시간 · 묶어 읽기(범위 여러 개를 1번에) · 다시 읽기 시간만 기록(값 · 메모 글 없음) · OPS로 보내지 않음');

// ---- 예약표 10분 실행(syncResv) ----
w = world({ rv: true }); w.setup(); w.resvOn();
ok(w.triggers.length === 2 && w.triggers.some(t => t.fn === 'syncResv' && t.n === 5) && w.triggers.some(t => t.fn === 'sync' && t.n === 5), 'resvOn: 예약표 5분 확인 트리거 추가(청소표 트리거와 따로) · 청소표 5분 트리거 그대로');
w.syncResv();
const rvSteps = w.ops.filter(o => /gsheet-resv/.test(o.url)).map(o => o.b.step).join(','), rvData = w.ops.find(o => o.b.step === 'data');
const rvSheet = w.google.filter(g => /spreadsheets\/RS\?ranges=/.test(g.url)), rvRanges = rvSheet.length ? decodeURIComponent(rvSheet[0].url).match(/ranges=[^&]+/g).map(x => x.slice(7)) : [];
ok(rvSteps === 'plan,file,data' && rvData && /vgdavojjtfchdlfzngtk.*gsheet-resv/.test(rvData.url) && rvData.secret === w.props.SYNC_SECRET, '예약표: plan → file → data · 예약표 함수(gsheet-resv)로 · 같은 비밀');
ok(rvSheet.length === 1 && rvRanges.length === 4 && !rvRanges.some(r => /!D1:D/.test(r)) && rvRanges.some(r => /!A1:A6$/.test(r)) && rvRanges.some(r => /!B1:B6$/.test(r)), '예약표: 시트 읽기 1번(머리 칸 동 · 호수 · 객실명 + 날짜 칸) · 비밀번호 칸(D)은 읽지 않음');
const rvB = JSON.parse(rvData.raw);
ok(rvB.today === '2026-12-09' && rvB.stays.main.rooms['201'] && rvB.stays.main.rooms['201'].cells['2026-12-08'] && rvB.stays.main.rooms['201'].cells['2026-12-08'].g.phones[0] === '01012345678', '예약표: 해석 결과(칸 · 예약자 정보)를 보냄');
ok(!/투숙객 이름|4111 1111|7391#|010-1234-5678|AG10001\\n/.test(rvData.raw) && !/note/.test(rvData.raw), '예약표: 메모 원문 · 카드 번호 · 비밀번호 칸 값은 보내지 않음');
const nHead = w.google.filter(g => /values:batchGet/.test(g.url)).length; w.ops.length = 0; w.google.length = 0; w.syncResv();
ok(!w.google.some(g => /sheets\.googleapis/.test(g.url)) && !w.ops.some(o => o.b.step === 'data') && /읽기 대기/.test(w.props.RESV_LAST), '읽은 지 10분 안에 또 바뀜: 시트를 열지 않고 다음 확인으로 미룸(대표 결정 07:30)');
w.props.RESV_READ_AT = String(w.now - 11 * 60e3); w.ops.length = 0; w.google.length = 0; w.syncResv();
ok(nHead === 1 && w.google.filter(g => /values:batchGet/.test(g.url)).length === 0 && w.google.filter(g => /spreadsheets\/RS\?ranges=/.test(g.url)).length === 1, '예약표: 머리 위치는 기억 — 두 번째 실행은 머리 줄을 다시 읽지 않음(시트 읽기 1번)');
w.status(); ok(w.log.some(l => /예약표\(staging\): 최근 \d+번 평균/.test(l)), 'status: 예약표 실행 시간 따로 보여 줌');
// 2026-12-22(Ops 11기 — 12/22 21:44 뒤 30분 멈춤): 읽기 실패 = 읽은 시각 되돌림(연속 2번까지) · 5xx · 429는 1번 더 · 실패 보낼 때 상태 번호
{ let v = world({ rv: true, rvFail: [503] }); v.setup(); v.syncResv();
  ok(v.ops.some(o => o.b.step === 'data') && v.slept === 2000 && v.props.RESV_FAILN === '0' && /다시 읽기/.test(v.props.RESV_LAST), '예약표 읽기 503 한 번 → 2초 쉬고 1번 더 읽어 보냄(data)');
  v = world({ rv: true, rvFail: [429, 429] }); v.setup(); v.syncResv();
  const f1 = v.ops.find(o => o.b.step === 'fail');
  ok(v.slept === 5000 && f1 && f1.b.code === 'gapi' && f1.b.http === 429 && v.props.RESV_READ_AT === '0' && v.props.RESV_FAILN === '1', '429 두 번 → 5초 쉬고 다시 · 실패 보냄(gapi · http 429) · 읽은 시각 되돌림(다음 5분에 다시 읽음)');
  v.now += 5 * 60e3; v.ops.length = 0; v.opt = null; v.syncResv();
  ok(v.ops.some(o => o.b.step === 'data') && v.props.RESV_FAILN === '0', '되돌린 뒤 다음 실행(5분 뒤)에서 바로 다시 읽어 성공 · 연속 실패 수 0');
  v = world({ rv: true, rvFail: [500, 500, 500, 500, 500, 500] }); v.setup();
  for (let i = 0; i < 3; i++) { v.syncResv(); v.now += 5 * 60e3; v.props.RESV_RUN = '0'; }
  ok(v.props.RESV_FAILN === '3' && v.props.RESV_READ_AT !== '0' && /연속 3 — 지금 간격/.test(v.props.RESV_LAST), '연속 실패 3번째부터는 되돌리지 않고 지금 간격을 기다림(하루 한도 보호)');
}
w = world({ rv: true, rvNochange: true }); w.setup(); w.syncResv();
ok(!w.google.some(g => /sheets\.googleapis/.test(g.url)) && w.ops.map(o => o.b.step).join(',') === 'plan,file', '예약표 변경 없음: 시트를 열지 않음(드라이브 1번 + OPS 2번)');
// 머리 위치가 바뀌면(칸이 하나 밀림) 기억을 지우고 멈춤 → 다음 실행이 다시 찾아 성공
w = world({ rv: true }); w.setup(); w.syncResv(); w.ops.length = 0;
const W2 = world({ rv: true, rvMove: 1 }); Object.assign(W2.props, w.props); W2.props.RESV_READ_AT = '0'; W2.syncResv();
const f2 = W2.ops.find(o => o.b.step === 'fail');
ok(f2 && f2.b.code === 'head' && W2.props.RESV_HEAD === 'null', '머리 위치가 바뀜: 보내지 않고 head 실패 · 기억 지움');
W2.ops.length = 0; W2.props.RESV_READ_AT = '0'; W2.syncResv();
ok(W2.ops.some(o => o.b.step === 'data'), '다음 실행: 머리를 다시 찾아 정상 반영');
// 앞 실행이 도는 중이면 건너뜀(청소표 잠금과 따로)
w = world({ rv: true }); w.setup(); w.props.RESV_RUN = String(w.now); w.syncResv();
ok(w.ops.length === 0, '예약표 앞 실행이 도는 중이면 건너뜀(청소표 잠금은 쓰지 않음)');
w = world({ rv: true }); w.setup(); w.useProd(); w.resvOn(); w.syncResv();
ok(w.props.OPS_TARGETS === 'staging,prod' && w.ops.filter(o => /gsheet-resv/.test(o.url)).every(o => /vgdavojjtfchdlfzngtk/.test(o.url)), '청소표가 운영이어도 예약표는 시험 DB만(RESV_TARGETS 따로)');
w.resvUseProd(); w.ops.length = 0; w.props.RESV_RUN = '0'; w.props.RESV_READ_AT = '0'; w.syncResv();
ok(w.ops.filter(o => o.b.step === 'data').map(o => o.url).join() === 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-resv,https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-resv' && w.google.filter(g => /spreadsheets\/RS\?ranges=/.test(g.url)).length === 2, 'resvUseProd: 시험 + 운영 — 시트는 실행마다 1번만 읽음');
// 2026-12-09 시험 실행 32.7MB: 새 서버(vmask · bmask)면 값 · 메모와 월 경계 열 테두리를 따로 같이(fetchAll) 받는다
w = world({ rv: true, split: true }); w.setup(); w.syncResv();
const spl = w.google.filter(g => /spreadsheets\/RS\?ranges=/.test(g.url)).map(g => decodeURIComponent(g.url));
const brs = spl[1] ? spl[1].match(/ranges=[^&]+/g).map(x => x.slice(7)) : [];
ok(w.fetchAll === 1 && spl.length === 2 && /fields=sheets\(v\)/.test(spl[0]) && /fields=sheets\(b\)/.test(spl[1]) && brs.join(' ') === "'2026(본관)'!L1:L6 '2026(본관)'!AO1:AP6 '2026(본관)'!BT1:BT6" && w.ops.some(o => o.b.step === 'data'),
  '예약표: 값 · 메모(vmask)와 월 경계 열(11/1 · 11/30~12/1 · 12/31)의 테두리(bmask)를 같이 받음 · 정상 반영');
ok(spl.length === 2 && !/fields=sheets\(x\)/.test(spl.join(' ')), '예약표: 새 서버면 테두리 포함 전체 필드(mask)는 쓰지 않음');
// 하루 실행 시간: 청소표 · 예약표 따로 쌓고, 어림 합계가 75분 넘으면 예약표 간격 15분 · 85분 넘으면 20분
w.status(); ok(w.log.some(l => /오늘\(서울\) 실행 시간: 청소표 \d+분 · 예약표 \d+분 · 정산 \d+분 · 합계 \d+분/.test(l)) && typeof JSON.parse(w.props.USE_DAY).resv === 'number', 'status: 오늘 실행 시간(청소표 · 예약표 따로) · 지금 간격');
const kd = new Date(w.now + 9 * 3600e3), mins = Math.max(60, kd.getUTCHours() * 60 + kd.getUTCMinutes()), day = kd.toISOString().slice(0, 10);
const gapAt = totalMin => { w.props.USE_DAY = JSON.stringify({ d: day, clean: totalMin * 6e4 * mins / 1440, resv: 0 }); w.log.length = 0; w.status(); const m = w.log.join('\n').match(/간격 지금 (\d+)분/); return m && +m[1]; };
ok(gapAt(50) === 5 && gapAt(74) === 10 && gapAt(80) === 15 && gapAt(88) === 20, '예약표 읽기 간격(결정 175): 하루 합계 어림 50분 → 5분 · 74분 → 10분 · 80분 → 15분 · 88분 → 20분');
w.resvOff(); ok(w.triggers.length === 1 && w.triggers[0].fn === 'sync', 'resvOff: 예약표만 끔');
// ---- 2026-12-10 서버 덜 부르기(A) · 새벽 1번(대표 결정 172) ----
{
  const K = iso => Date.parse(iso + '+09:00'), steps = w => w.ops.map(o => o.b.step).join(','), clr = w => { w.ops.length = 0; w.google.length = 0; };
  let v = world({ seenMod: true }); v.setup(); v.stagingOff(); v.now = K('2026-12-09T08:00:00'); v.fileMod = 'm1';
  v.sync(); ok(steps(v) === 'plan,file,data', 'A: 처음 · 바뀐 파일 → 평소처럼 plan → file → data');
  clr(v); v.now += 5 * 60e3; v.sync();
  ok(steps(v) === '' && v.google.length === 0 && /이번 시간 확인함/.test(v.props.LAST), '175: 낮 같은 시간 안 두 번째 실행 → 구글 · 서버 모두 부르지 않음(정시마다 1번)');
  clr(v); v.now = K('2026-12-09T11:00:30'); v.sync();
  ok(steps(v) === 'file', '175: 11시 첫 실행 → 파일 그대로라도 서버에 1번 알림(마지막 성공 갱신 — 화면 멈춤 75분 안) · 검색식(plan)은 하루 1번만');
  clr(v); v.now = K('2026-12-09T11:20:00'); v.fileMod = 'm2'; v.sync(); ok(steps(v) === '', '175: 11:20에 시트를 고쳐도 다음 정시까지 기다림');
  clr(v); v.now = K('2026-12-09T12:00:10'); v.sync(); ok(steps(v) === 'file,data', '175: 12시 첫 실행에 고친 것을 반영');
  clr(v); v.now = K('2026-12-09T22:10:00'); v.fileMod = 'm9'; v.sync(); ok(steps(v) === '' && v.google.length === 0 && /22시 뒤 확인 안 함/.test(v.props.LAST), '175(대표 답 "22시"): 22시 뒤에는 시트가 바뀌어도 구글 · 서버 모두 부르지 않음');
  clr(v); v.now = K('2026-12-09T21:00:10'); v.sync(); ok(steps(v) === 'file,data', '175: 21시 정시 확인은 함(07~22시)');
  v.props.CLEAN_SLOT = ''; clr(v); v.now += 60e3; v.sync(); ok(steps(v) === '' && v.google.length === 1 && /서버 안 부름/.test(v.props.LAST), 'A: (같은 시간에 다시 돌아도) 파일 그대로 · 8분 안 → 드라이브 1번만, 서버 안 부름');
  clr(v); v.now = K('2026-12-10T10:00:00'); v.sync(); ok(steps(v).startsWith('plan,'), 'A: 서울 날짜가 바뀌면 검색식(plan)을 다시 물음');
  v = world(); v.setup(); v.now = K('2026-12-09T08:00:00'); v.useProd(); v.sync(); clr(v); v.now += 60e3; v.sync();
  ok(steps(v) === '', 'A: 두 곳(시험 · 운영) 모두 성공했을 때만 쉼');
  v = world({ ops401: true }); v.setup(); v.now = K('2026-12-09T08:00:00'); try { v.sync(); } catch (e) {} clr(v); v.now += 5 * 60e3; try { v.sync(); } catch (e) {}
  ok(steps(v) === '' && /실패 뒤 15분/.test(v.props.LAST), '175: 낮에 실패하면 15분 기다렸다 다시(5분마다 실패를 되풀이하지 않음)');
  clr(v); v.now += 11 * 60e3; try { v.sync(); } catch (e) {}
  ok(steps(v) === 'plan' && (v.props.CLEAN_QUIET || 'null') === 'null' && v.props.CLEAN_PLAN === 'null', 'A: 실패하면 기억하지 않음 — 다시 돌 때 처음부터(검색식도 다시)');
  // 172: 새벽 오늘 파일 반영 1번 → 07:00까지 아무것도 부르지 않음
  v = world({ seenMod: true, fileName: '1210 청소표' }); v.setup(); v.stagingOff(); v.fileMod = 'n1'; v.now = K('2026-12-10T00:05:00');
  v.sync(); ok(steps(v) === 'plan,file,data' && v.props.CLEAN_NIGHT === '2026-12-10', '172: 00:05 오늘 청소표(1210) 처음 반영 → 새벽 반영 표시');
  clr(v); v.now = K('2026-12-10T03:00:00'); v.fileMod = 'n2'; v.sync();
  ok(steps(v) === 'make' && v.google.length === 1 && v.props.MAKE_DONE === '2026-12-10' && /07:00부터/.test(v.props.LAST), '172 · 0056: 03:00 청소표는 부르지 않음 — 01:00 만들기 확인만 그 날짜 1번(드라이브 1 · 서버 make 1, 차례 아님 → 다시 묻지 않음)');
  clr(v); v.now = K('2026-12-10T03:05:00'); v.sync();
  ok(steps(v) === '' && v.google.length === 0, '172: 그다음 실행은 구글 · 서버 모두 부르지 않음');
  clr(v); v.now = K('2026-12-10T07:00:30'); v.sync(); ok(steps(v) === 'file,data', '172: 07:00 첫 실행에 새벽 사이 고친 것을 반영');
  clr(v); v.now = K('2026-12-10T07:06:00'); v.fileMod = 'n3'; v.sync(); ok(steps(v) === '', '175: 07:06은 같은 시간 — 다음 정시까지');
  clr(v); v.now = K('2026-12-10T08:00:20'); v.sync(); ok(steps(v) === 'file,data', '175: 08시 첫 실행에 반영(07:00 뒤 정시마다)');
  v = world({ seenMod: true, fileName: '1209 청소표' }); v.setup(); v.stagingOff(); v.fileMod = 'y1'; v.now = K('2026-12-10T00:30:00');
  v.sync(); clr(v); v.now = K('2026-12-10T00:50:00'); v.sync();
  ok(!v.props.CLEAN_NIGHT && steps(v) === 'file', '172: 새벽에 어제 파일(1209)만 있으면 새벽 1번 규칙 아님 — A대로(약 10분마다 알림)');
  v = world({ seenMod: true, fileName: '1210 청소표' }); v.setup(); v.stagingOff(); v.fileMod = 'z1'; v.now = K('2026-12-10T08:00:00'); v.sync();
  ok(!v.props.CLEAN_NIGHT, '172: 07:00 뒤 반영은 새벽 표시 안 함');
  // 예약표 A
  v = world({ rv: true, rvNochange: true }); v.setup(); v.now = K('2026-12-09T10:00:00'); v.syncResv(); clr(v); v.now += 5 * 60e3; v.syncResv();
  ok(v.ops.length === 0 && v.google.length === 1 && /서버 안 부름/.test(v.props.RESV_LAST), '예약표 A: 변경 없음 다음 5분 → 드라이브 1번만, 서버 안 부름');
  clr(v); v.now += 5 * 60e3; v.syncResv(); ok(v.ops.map(o => o.b.step).join(',') === 'file', '예약표 A: 약 10분마다 1번 알림 · 검색식은 하루 1번');
}
// ---- testContacts(2026-12-11 결정 189 = 가): 예약표 메모의 연락처를 시험 청소표에만, 구글 안에서 ----
{ const t = world({ rv: true, tc: true }); t.setup(); t.ops.length = 0; t.testContacts();
  const w0 = t.bu && t.bu.data && t.bu.data[0];
  ok(!!w0 && w0.range === "'청소표(본관)'!P13:Q14" && w0.values[0][0] === '010-1234-5678' && w0.values[0][1] === '문자' && w0.values[1][0] === '', '시험 파일 본관: 그날 묵는 손님 번호를 연락처(P)에, 연락수단(Q)은 메신저 낱말이 없으면 문자(한국 휴대폰), 번호 없는 방은 빈칸: ' + JSON.stringify(t.bu && t.bu.data.map(d => d.range)));
  ok(!t.ops.some(x => /\d{3}-?\d{4}-?\d{4}/.test(x.raw || JSON.stringify(x.b))) && !t.log.join(' ').includes('1234-5678'), 'OPS 서버로 번호가 나가지 않음 · 로그에 번호 없음: ' + t.log.slice(-1)[0]);
  // 2026-12-12 실제 청소표 대조: 당일(객실청소 · 준비완료) 줄은 연락처 · 연락수단 비움
  for (const kd of ['객실청소', '준비완료']) { const t3 = world({ rv: true, tc: true, tcKind: kd }); t3.setup(); t3.testContacts();
    const w3 = t3.bu && t3.bu.data && t3.bu.data[0];
    ok(!!w3 && w3.values[0][0] === '' && w3.values[0][1] === '', '당일 ' + kd + ' 줄: 손님 번호가 있어도 연락처 · 연락수단 비움: ' + JSON.stringify(w3 && w3.values[0].map(v => v ? '값' : ''))); }
  const t2 = world({ rv: true, tc: true, tcName: '1209 청소표' }); t2.setup(); t2.testContacts();
  ok(/번호 1\(국내 1 · 해외 0 · 두 개 0\) · 아이디 0 · 메일 0 · 연락처 없음 0 · 공실 빈칸 1/.test(t.log.slice(-1)[0]), '로그는 건수만(번호 · 아이디 · 메일 · 연락처 없음 · 공실, 결정 191): ' + t.log.slice(-1)[0]);
  ok(!t2.bu, '이름이 "자동 생성 시험 "으로 시작하지 않으면 쓰지 않음(실제 청소표 보호)'); }
// 청소표 · 예약표 연동(5분 실행)은 구글에 읽기만 한다 — 넓은 drive 권한이어도 쓰기 호출 0
{ const a = world(); a.setup(); a.useProd(); a.sync(); const b = world({ rv: true }); b.setup(); b.resvUseProd(); b.syncResv();
  const w = a.google.concat(b.google).filter(g => g.method !== 'get');
  ok(a.google.length > 0 && b.google.length > 0 && !w.length, '연동(sync · syncResv)은 구글 읽기만(쓰기 호출 ' + w.length + ')'); }
// ---- testCopy(2026-12-11 설계 5-1): 실제 청소표 복사가 되는지 대표가 1번 확인(권한 = drive, 대표 결정 변경) ----
{ const t = world({ cp: 'ok' }); t.setup(); t.ops.length = 0; t.testCopy();
  const cpy = t.cp.find(x => /\/copy\?/.test(x.url)), body = cpy && JSON.parse(cpy.body);
  ok(cpy && /files\/R1\/copy/.test(cpy.url) && body.parents[0] === 'TF' && /^자동 생성 시험 복사 확인 /.test(body.name) && !/\d{4}-\d{2}-\d{2}/.test(body.name) && !/^\d{4} 청소표$/.test(body.name), '복사 시험: 실제 청소표(사본 아님) → 시험 폴더, 이름은 날짜 꼴 · "MMDD 청소표" 꼴 아님');
  ok(t.cp.some(x => /C1\/values:batchClear/.test(x.url) && /A13:Z300/.test(x.body) && /A11:Z11/.test(x.body)) && !t.cp.some(x => /R1/.test(x.url) && x.method !== 'get' && !/\/copy\?/.test(x.url)) && t.ops.length === 0, '복사 시험: 복사본만 13행 아래 · 11행 지움 · 원본은 고치지 않음 · OPS 서버 안 부름');
  ok(/남은 칸 0 — 01:00 자동 생성 가능/.test(t.log.slice(-1)[0]), '복사 시험: 성공 줄 ' + t.log.slice(-1)[0]);
  const d = world({ cp: 'deny' }); d.setup(); d.testCopy(); ok(/복사 실패 404 notFound/.test(d.log.slice(-1)[0]), '복사 시험: 복사가 안 되면 응답 번호 · 이유만 남김');
  const l = world({ cp: 'left' }); l.setup(); l.testCopy(); ok(/남은 칸 1 → 복사본 휴지통 200/.test(l.log.slice(-1)[0]) && l.cp.some(x => x.method === 'patch' && /C1/.test(x.url)) && !l.log.join(' ').includes('010-0000'), '복사 시험: 지운 뒤 값이 남으면 복사본을 휴지통으로 · 로그에 값 없음'); }
// ---- 01:00 내일 청소표 자동 생성(0056 makeTick_, 결정 185 그림자 · 186 · 187 · 189) ----
{ const K = s => Date.parse(s + '+09:00'), go = b => ({ status: 'go', date: b.date, test: true, folder: 'TF', template: 'Y1', name: '자동 생성 시험 ' + b.date, serial: 46368, main: 2, annex: 1, carried: 1,
    writes: [{ range: "'청소표(본관)'!B13:I14", values: [['당일', 1, 2, 'A', 208, 'B(2인실)', '객실청소', ''], ['', 3, 4, 'A', 209, 'B(2인실)', '재실청소', '']] }, { range: "'청소표(신관)'!B13:D13", values: [['당일', 1, 307]] }, { range: "'청소표(신관)'!F13:H13", values: [['FS 4인', '객실청소', '']] }] });
  let m = world({ cp: 'ok', mk: go }); m.setup(); m.stagingOff(); m.now = K('2026-12-12T01:02:00'); m.sync();
  const mkB = m.ops.find(o => o.b.step === 'make'), made = m.ops.find(o => o.b.step === 'made');
  const cpy = (m.cp || []).find(x => /\/copy\?/.test(x.url)), cb = cpy && JSON.parse(cpy.body);
  ok(mkB && mkB.b.date === '2026-12-12' && /files\/Y1\/copy/.test(cpy.url) && cb.parents[0] === 'TF' && cb.name === '자동 생성 시험 2026-12-12', '01:02 만들기: 서버 make(대상 12/12) → 서버가 준 원본(전날 청소표)을 시험 폴더로 복사, 이름 "자동 생성 시험 날짜"');
  const bu = m.bu && m.bu.data.map(d => d.range).join(' ');
  ok(m.cp.some(x => /C1\/values:batchClear/.test(x.url)) && /'청소표\(본관\)'!B13:I14/.test(bu) && /'청소표\(본관\)'!C2/.test(bu) && /'청소표\(신관\)'!B2/.test(bu) && m.bu.data[3].values[0][0] === 46368, '복사본 13행 아래 지움 → 서버가 준 칸 · 날짜(본관 C2 · 신관 B2) 쓰기: ' + bu);
  ok(made && made.b.main === 2 && made.b.annex === 1 && m.props.MAKE_DONE === '2026-12-12' && /만들기: 만듦/.test(m.props.LAST) && !JSON.stringify(m.ops).match(/010-|연락처 /), 'made(줄 수) 보냄 · 그 날짜 끝 표시 · 서버로 연락처 없음');
  ok(!m.cp.some(x => x.method !== 'get' && !/supabase\.co/.test(x.url) && !/(\/copy\?|C1\/values|C1:batchUpdate|files\/C1\?)/.test(x.url)), '구글에 쓰는 곳 = 복사 요청 · 방금 만든 복사본(C1)뿐: ' + m.cp.filter(x => x.method !== 'get').map(x => x.url.replace(/https:\/\/[^/]+/, '').slice(0, 60)).join(' | '));
  { const P = m.paint && m.paint.requests, uc = P && P.filter(q => q.updateCells), bg = (q, r, L) => q.updateCells.rows[r].values[L.charCodeAt(0) - 66].userEnteredFormat.backgroundColor;
    const mainU = uc && uc.find(q => q.updateCells.range.sheetId === 11), annU = uc && uc.find(q => q.updateCells.range.sheetId === 22);
    ok(P && P[0].repeatCell && P[0].repeatCell.range.endRowIndex === 300 && mainU && bg(mainU, 0, 'H').red === 207 / 255 && bg(mainU, 0, 'H').green === 226 / 255 && bg(mainU, 0, 'R') === null && bg(mainU, 1, 'H').red === 247 / 255 && bg(mainU, 1, 'H').green === 202 / 255 && bg(mainU, 1, 'R').red === 247 / 255 && bg(mainU, 0, 'C').red === 1 && bg(mainU, 0, 'J') === null && annU && bg(annU, 0, 'G').red === 207 / 255,
      '줄 색 다시 칠하기: 13~300행 색 지움 → 청소 칸 종류별(객실 연파랑 · 재실 주황) · 발송확인 재실 · 전체만 주황 · C:G 흰 · 완료 칸 색 없음(전날 줄 색이 남지 않음)'); }
  const n0 = m.ops.length; m.now = K('2026-12-12T01:07:00'); m.sync(); ok(!m.ops.slice(n0).some(o => o.b.step === 'make'), '같은 날짜는 다시 만들지 않음');
  const r1 = world({ cp: 'ok', mk: b => Object.assign(go(b), { test: false, folder: '', name: '1212 청소표' }) }); r1.setup(); r1.stagingOff(); r1.now = K('2026-12-12T01:02:00'); r1.sync();
  ok(!(r1.cp || []).some(x => /\/copy\?/.test(x.url)) && r1.ops.some(o => o.b.step === 'makefail') && /실제 폴더는 아직 꺼짐/.test(r1.props.LAST), '서버가 실제 폴더로 만들라고 해도 이 판에서는 만들지 않음(185 = 가 그림자만)');
  const r2 = world({ cp: 'deny', mk: go }); r2.setup(); r2.stagingOff(); r2.now = K('2026-12-12T01:02:00'); r2.sync();
  ok(r2.ops.some(o => o.b.step === 'makefail' && o.b.code === 'gperm') && !r2.ops.some(o => o.b.step === 'made') && r2.props.MAKE_DONE !== '2026-12-12', '복사 권한 오류 → makefail(gperm) · 다음 실행에 다시');
  const r3 = world({ cp: 'ok', mk: go }); r3.setup(); r3.stagingOff(); r3.now = K('2026-12-12T00:40:00'); r3.sync(); ok(!r3.ops.some(o => o.b.step === 'make'), '01:00 전에는 만들기 확인 안 함');
  const r4 = world({ cp: 'ok', mk: go }); r4.setup(); r4.now = K('2026-12-12T01:02:00'); r4.sync(); ok(!r4.ops.some(o => o.b.step === 'make'), '운영으로 보내지 않는 판(시험 DB만)은 만들기 안 함'); }
// ---- makeNowStaging(DB 규칙 0064 시험 DB 실경로 확인, 2026-12-13 Ops 5기): staging만 · 시험 폴더만 · MAKE_DONE 영향 0 · 시간 제한 없음 ----
{ const K = s => Date.parse(s + '+09:00'), PROD = /vtlzettgvppkjrvipvyj/;
  const go = b => ({ status: 'go', date: b.date, test: true, folder: 'TF', template: 'TPL', name: '자동 생성 시험 ' + b.date, serial: 46369, main: 2, annex: 1, carried: 0, ready: 0,
    writes: [{ range: "'청소표(본관)'!B13:I13", values: [['당일', 1, 2, 'A', 208, 'B(2인실)', '객실청소', '']] }] });
  const s = world({ cp: 'ok', mk: go }); s.setup(); s.useProd(); s.props.MAKE_DONE = '2026-12-01'; s.now = K('2026-12-13T14:10:00'); s.makeNowStaging();
  const mk = s.ops.find(o => o.b.step === 'make'), made = s.ops.find(o => o.b.step === 'made'), cpy = (s.cp || []).find(x => /\/copy\?/.test(x.url)), cb = cpy && JSON.parse(cpy.body);
  ok(mk && mk.b.date === '2026-12-14' && mk.b.files.length === 0 && mk.b.yfiles.length === 0 && s.ops.length && s.ops.every(o => /vgdavojjtfchdlfzngtk/.test(o.url) && !PROD.test(o.url) && !/gsheet-resv/.test(o.url)), '0064 시험: 낮 14시에도 실행(시간 제한 없음) · 서버는 시험 DB만(운영 · 예약표 서버 안 부름) · 그날 · 전날 파일 목록 안 보냄');
  ok(cpy && /files\/TPL\/copy/.test(cpy.url) && cb.parents[0] === 'TF' && cb.name === '자동 생성 시험 2026-12-14' && made && made.b.main === 2 && s.props.MAKE_DONE === '2026-12-01' && /시험 DB 만들기: 「자동 생성 시험 2026-12-14」/.test(s.log.slice(-1)[0]), '0064 시험: 시험 폴더에 「자동 생성 시험 날짜」만 → made 보냄 · MAKE_DONE 그대로(01:00 makeTick_ 영향 0)');
  ok(!s.cp.some(x => x.method !== 'get' && !/supabase\.co/.test(x.url) && !/(\/copy\?|C1\/values)/.test(x.url)) && !s.google.some(g => /RS|예약표/.test(decodeURIComponent(g.url))), '0064 시험: 구글에 쓰는 곳 = 복사 요청 · 방금 만든 복사본(C1)뿐 · 예약표 안 읽음(연락처 넣기 없음)');
  [b => Object.assign(go(b), { test: false, folder: '', name: '1214 청소표' }), b => Object.assign(go(b), { folder: 'M12', name: '01:00 기준 청소표 자동제작 test.ver' }), b => Object.assign(go(b), { name: '1214 청소표' })].forEach((f, i) => {
    const x = world({ cp: 'ok', mk: f }); x.setup(); x.now = K('2026-12-13T14:10:00'); x.makeNowStaging();
    ok(!(x.cp || []).some(q => /\/copy\?/.test(q.url)) && x.ops.some(o => o.b.step === 'makefail') && !x.ops.some(o => PROD.test(o.url)), '0064 시험: 서버가 실제 폴더 · 「MMDD 청소표」 · test.ver 이름을 주면 만들지 않음(' + (i + 1) + ')'); });
  const n = world({ cp: 'ok', mk: () => ({ status: 'retry', code: 'stale' }) }); n.setup(); n.now = K('2026-12-13T14:10:00'); n.makeNowStaging();
  ok(!(n.cp || []).some(q => /\/copy\?/.test(q.url)) && /retry\(stale\)/.test(n.log.slice(-1)[0]), '0064 시험: 서버가 만들 차례 아님(retry 등) → 아무것도 안 만들고 이유 한 줄'); }
// ---- compareContacts(2026-12-12): 시험 파일 ↔ 실제 청소표 연락처 — 읽기만 · 건수만 ----
{ const H = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨 리모컨', '연락처', '연락수단', '발송확인'];
  const w = world({ cc: { T1: { no: [['201'], ['202'], ['203'], ['204']], ct: [['010-1234-5678', '왓츠앱'], ['+44 20 7946 0958', ''], [''], ['010-1111-2222']] },
                          R1: { no: [['201'], ['202'], ['203'], ['204']], ct: [['010-1234-5678 / 010-9999-0000', '왓츠앱'], ['', ''], ['010-3333-4444'], ['010-5555-6666']] } }, ccHead: H });
  w.setup(); w.compareContacts(); const L = w.log.slice(-1)[0] || '';
  ok(/같은 방 4 · 주 번호 같음 1 · 순서만 다름\(다른 칸에 있음\) 0 · 다름 1 · 실제에만 번호 1 · 시험에만 번호 1 · 둘 다 없음 0 · 연락수단 둘 다 있음 1\(같음 1\)/.test(L) && !/1234|7946|3333/.test(w.log.join(' ')) && !w.google.some(g => g.method !== 'get'), 'compareContacts: 호수로 맞춰 건수만(번호 없음) · 구글에 쓰기 없음: ' + L); }
// ---- 대조 함수가 「01:00 기준 청소표 자동제작 test.ver」(결정 220)도 찾음 — 날짜는 만든 시각에서(01:02 KST 만든 파일 = 그날 청소표), 지난해 같은 이름 실제 파일은 뺌 ----
{ const H = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨 리모컨', '연락처', '연락수단', '발송확인'];
  const w = world({ cc: { T1: { no: [['201']], ct: [['010-1234-5678', '왓츠앱']] }, R1: { no: [['201']], ct: [['010-1234-5678', '왓츠앱']] } }, ccHead: H,
    ccFiles: [{ id: 'OLD', name: '자동 생성 시험 2026-12-12', createdTime: '2026-12-11T16:01:00Z' }, { id: 'T1', name: '01:00 기준 청소표 자동제작 test.ver', createdTime: '2026-12-13T16:02:00Z' }],
    ccReal: [{ id: 'R0', name: '1214 청소표', createdTime: '2025-12-13T15:00:00Z' }, { id: 'R1', name: '1214 청소표', createdTime: '2026-12-13T15:30:00Z' }] });
  w.setup(); w.compareContacts(); const L = w.log.slice(-1)[0] || '';
  ok(/^대조\(2026-12-14\): 같은 방 1 · 주 번호 같음 1/.test(L) && w.q.some(q => q.includes("name contains 'test.ver'")) && w.q.some(q => q.includes("name = '1214 청소표'")) && !w.google.some(g => g.method !== 'get'),
    'compareContacts: 가장 최근 test.ver(만든 시각 12/14 01:02 KST) ↔ 실제 「1214 청소표」(지난해 같은 이름 뺌) · 읽기만: ' + L); }
// ---- 2026-12-14: 사람이 이름을 바꾼 test.ver(「01:00 기준 청소표 test.ver」)도 찾음 — 그날 대조가 이름이 바뀐 test.ver 대신 더 오래된 시험 DB 파일(연락처 없음)을 읽었다 ----
{ const H = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨 리모컨', '연락처', '연락수단', '발송확인'];
  const w = world({ cc: { T1: { no: [['201']], ct: [['010-1234-5678', '왓츠앱']] }, R1: { no: [['201']], ct: [['010-1234-5678', '왓츠앱']] } }, ccHead: H,
    ccFiles: [{ id: 'OLD', name: '자동 생성 시험 2026-12-14', createdTime: '2026-12-13T00:10:00Z' }, { id: 'T1', name: '01:00 기준 청소표 test.ver', createdTime: '2026-12-13T16:00:57Z' }],
    ccReal: [{ id: 'R1', name: '1214 청소표', createdTime: '2026-12-13T15:30:00Z' }] });
  w.setup(); w.compareContacts(); const L = w.log.slice(-1)[0] || '', pick = w.log.find(x => /자동 생성 파일 =/.test(x)) || '';
  ok(/^대조\(2026-12-14\): 같은 방 1 · 주 번호 같음 1/.test(L) && /「01:00 기준 청소표 test\.ver」/.test(pick) && !w.google.some(g => g.method !== 'get'),
    'compareContacts: 이름이 바뀐 「01:00 기준 청소표 test.ver」를 고르고(시험 DB 파일 아님) 어느 파일인지 한 줄로: ' + pick + ' / ' + L); }
// ---- compareFormats(2026-12-12): 보이는 색을 호수가 같은 줄끼리 칸별로 — 읽기만 · 건수만 ----
{ const Y = { red: 1, green: 1 }, O = { red: 0.969, green: 0.792, blue: 0.675 }, row = (no, h) => ({ values: [{}, {}, {}, {}, { formattedValue: no }, {}, { effectiveFormat: { backgroundColor: h } }] });
  const w = world({ cf: { T1: [row('201', Y), row('202', O)], R1: [row('201', Y), row('202', Y), row('203', O)] } }); w.setup(); w.compareFormats(); const L = w.log.slice(-1)[0] || '';
  ok(/청소표\(본관\) 같은 호수 2 · 색 다른 줄 1\(H 1\)/.test(L) && !w.google.some(g => g.method !== 'get'), 'compareFormats: 같은 호수끼리 칸별 색 다른 줄 수만 · 구글 쓰기 없음: ' + L); }
// ---- 결정 192 = 가(2026-12-12): 본관 재실 · 전체 묶음 안 = 연락수단 순(라인 → 문자 → 왓츠앱 → 위챗 → 카톡 → 이메일 → 없음), 같으면 원래 순서 ----
{ const w = world(); const cell = cm => ({ '2026-12-11': { s: '2026-12-11', e: '2026-12-12', _cm: cm } });
  const S = { rooms: { '701': { cells: cell('카톡: fakekk') }, '702': { cells: cell('LINE ID: fakeline') }, '703': { cells: cell('') }, '704': { cells: cell('휴대폰 010-1234-5678\n문자 주세요') }, '705': { cells: cell('WhatsApp +44 20 7946 0958') }, '706': { cells: cell('email: f@example.com') }, '801': { cells: cell('LINE ID: fakeline2') }, '901': { cells: cell('카톡: x1') }, '902': { cells: cell('LINE ID: fakel3') } } };
  const R = (no, kind) => ['', 1, 2, 'A', no, 'B(2인실)', kind, ''];
  const rows = [R(801, '객실청소'), R(701, '재실청소'), R(703, '재실청소'), R(706, '재실청소'), R(705, '재실청소'), R(704, '재실청소'), R(702, '재실청소'), R(901, '전체재실'), R(902, '전체재실')];
  const out = w.sortByVia_(rows, S, '2026-12-12').map(v => v[4] + ':' + v[6].slice(0, 2)).join(' ');
  ok(out === '801:객실 702:재실 704:재실 705:재실 701:재실 706:재실 703:재실 902:전체 901:전체', '192: 본관 재실 · 전체 묶음 안만 연락수단 순(라인 · 문자 · 왓츠앱 · 카톡 · 이메일 · 없음), 객실청소 묶음 그대로: ' + out); }
// ---- 2026-12-12 대표 "09:00~11시 사이로": 09~11시는 5분마다(바뀐 것만 읽음), 그 밖 낮은 정시마다(175), 22시 뒤 쉼 · syncNow ----
{ const K = s => Date.parse(s + '+09:00'), st = w => w.ops.map(o => o.b.step).join(','), clr = w => { w.ops.length = 0; w.google.length = 0; };
  const v = world({ seenMod: true, fileName: '1212 청소표' }); v.setup(); v.stagingOff(); v.props.MAKE_DONE = '2026-12-12'; v.fileMod = 'a1'; v.now = K('2026-12-12T08:01:00'); v.sync();
  clr(v); v.now = K('2026-12-12T08:59:00'); v.fileMod = 'a2'; v.sync(); ok(st(v) === '', '08:59: 08시에 이미 확인 → 다음 정시까지(구글 · 서버 안 부름)');
  clr(v); v.now = K('2026-12-12T09:05:00'); v.sync(); ok(st(v) === 'file,data', '09:05: 5분 구간 — 바뀐 배정 바로 반영');
  clr(v); v.now = K('2026-12-12T09:10:00'); v.sync(); ok(!/data/.test(st(v)), '09:10: 파일 그대로면 시트를 읽지 않음(A)');
  clr(v); v.now = K('2026-12-12T10:55:00'); v.fileMod = 'a3'; v.sync(); ok(st(v) === 'file,data', '10:55: 5분 구간 — 반영');
  clr(v); v.now = K('2026-12-12T11:01:00'); v.fileMod = 'a4'; v.sync(); ok(st(v) === 'file,data', '11:01: 정시 첫 확인');
  clr(v); v.now = K('2026-12-12T11:05:00'); v.fileMod = 'a5'; v.sync(); ok(st(v) === '', '11:05: 5분 구간 끝 — 다음 정시까지');
  clr(v); v.now = K('2026-12-12T11:06:00'); v.syncNow(); ok(st(v) === 'file,data' && /지금 반영/.test(v.log.join(' ')), 'syncNow: 정시 기다림 · 변경 없음 기억을 지우고 바로 반영');
  clr(v); v.now = K('2026-12-12T22:05:00'); v.fileMod = 'a6'; v.sync(); ok(st(v) === '' && v.google.length === 0, '22:05: 쉼(175)'); }
// ---- 2026-12-14: 칠하는 색은 모두 0~255 정수 /255 — 소수로 적으면 시트가 버림해 실제 청소표 색과 1 차이 남(12/14 색 대조 대부분의 원인) ----
{ const m = src.match(/var rgb_ = [^\n]+\n(var PAINT = \{[\s\S]*?\n\};)/), P = m ? new Function('var rgb_ = function (r, g, b) { return { red: r / 255, green: g / 255, blue: b / 255 }; };\n' + m[1] + '\nreturn PAINT;')() : null;
  const cols = P ? [].concat(...['kind', 'cond', 'via'].map(k => Object.values(P[k])), [P.sent, P.white]) : [];
  const exact = c => ['red', 'green', 'blue'].every(k => { const v = Math.round((c[k] || 0) * 255); return Math.abs((c[k] || 0) * 255 - v) < 1e-9; });
  ok(P && cols.length >= 13 && cols.every(exact) && Math.round(P.kind['객실청소'].green * 255) === 226 && Math.round(P.sent.green * 255) === 202 && Math.round(P.via['왓츠앱'].red * 255) === 147,
    '칠하는 색 ' + cols.length + '개 모두 0~255 정수 값(객실청소 초록 226 · 발송확인 초록 202 · 왓츠앱 빨강 147 — 실제 청소표와 같음)'); }
// ---- 메모 모양 진단(2026-12-14 Ops 6기 (다)): 읽기만 · 구글 쓰기 0 · 값은 가림 ----
{ const t = world({}); const FAKE = ['김가짜', '홍길동', 'Gildong', 'HONG', '010', '1234', '5678', 'AG10001', '4111', 'x@y.com'];
  ok(t.memoMask_('김가짜 Hong 010-1234-5678') === '가3 a4 #3-#4-#4', '값 가리기: 한글 → 가 · 영문 → a · 숫자 → #, 길이만 남김');
  const memos = [];
  for (let i = 0; i < 6; i++) memos.push({ cm: '익스피디아\n성명 : 홍길동' + i + '\nItinerary : ' + (7000 + i) + '\n전화 010-1234-567' + i, room: '본관' + (500 + i) });
  memos.push({ cm: '김가짜\nx@y.com', room: '본관999' });
  const keep = t.memoKeep_(memos);
  ok(keep['성명'] === 6 && keep['익스피디아'] === 6 && keep['itinerary'] === 6 && !keep['김가짜'] && !Object.keys(keep).some(k => /\d|@/.test(k)), '되풀이 머리글(5개 이상 메모 · 3개 이상 방)만 남기고, 한 번 나온 낱말 · 숫자 · @ 든 것은 뺌');
  const sh = memos.map(m => t.memoShape_(m.cm, keep)).join(' | ');
  ok(/「성명」: 가3#/.test(sh) && /「익스피디아」/.test(sh) && /「itinerary」: #4/.test(sh) && FAKE.every(f => !sh.includes(f)), '모양: 남긴 머리글 + 가린 값만, 가짜 이름 · 번호 · 이메일 원문 없음: ' + sh.slice(0, 80));
  const ln = t.memoShape_('a\nb\nc\nd\ne\nf\ng\nh\ni\nj', {}); ok(/…\+2$/.test(ln), '모양은 최대 8줄(나머지는 …+n)'); }
{ const t = world({ rv: true, rvNote: '익스피디아\n성명 : 홍길동\n휴대폰 010-1234-5678\n카드 4111 1111 1111 1111' }); t.setup(); t.props.SYNC_SECRET = t.props.SYNC_SECRET || 'x'; t.now = Date.parse('2026-12-09T03:00:00Z');
  const g0 = t.google.length, l0 = t.log.length; t.diagMemos('2026-12-09');   // 로그는 진단 줄만(setup이 찍는 무작위 비밀값에 010 · 1234가 우연히 섞여 가끔 실패하던 것, 2026-12-16)
  const lg = t.log.slice(l0).join('\n'), wr = t.google.slice(g0).filter(g => g.method !== 'get');
  ok(/메모 진단 2026-12-09: 묵는 칸 1 · 이름 찾음 0 · 못 찾음 1/.test(lg) && /못 찾음 모양 1\) 1건 · 플랫폼 .* · 번호 찾음 1 — /.test(lg), '진단: 그 날 묵는 칸을 세고 이름 못 찾은 메모를 모양으로 묶음');
  ok(['홍길동', '010', '1234', '5678', '4111'].every(f => !lg.includes(f)) && !wr.length && !(t.cp || []).some(x => x.method !== 'get'), '진단: 로그에 값 없음 · 구글 쓰기 0');
  const t2 = world({ rv: true }); t2.setup(); t2.diagMemos('2026-12-09'); ok(/이름 찾음 1 · 못 찾음 0/.test(t2.log.join('\n')) && !t2.log.join('\n').includes('김가짜'), '진단: 이름 찾은 메모는 모양을 남기지 않음'); }
console.log(fail ? '보내기 스크립트 시험: 실패 ' + fail : '보내기 스크립트 시험: 통과');
process.exit(fail ? 1 : 0);
