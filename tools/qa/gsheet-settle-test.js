// 정산 연동(결정 270) — 구글 안 경로(tools/gsheet-push/Settle.gs)가 파일 올리기와 같은 엔진 입력을 만드는지
//   같은 가짜 예약표(tools/qa/sales-fixture.py — 칸 색 · 코멘트 · 병합 · 하단 수식 · 기타 결제 줄)를
//   A) 지금처럼 파일(SheetJS)로 정산 엔진(js/settle/recon.js)에 읽힘  B) 시트 API 응답 모양으로 바꿔 Settle.gs(stWb_ → ST_)로 읽힘
//   → 엔진 입력 8가지(sheetRows · sheetCells · sheetSpans · sheetBook · sheetBooks · occupancyRows · miscFeeRows · sheetDates)가 글자까지 같아야 한다.
//   B는 브라우저 · 구글 전역(window · document · XLSX) 없이 돈다(구글 스크립트와 같은 조건). 가짜 자료만.
//   쓰는 법: node gsheet-settle-test.js <저장소> <xlsx 모듈 경로> <가짜 예약표 xlsx>
const fs = require('fs'), vm = require('vm'), path = require('path'), cp = require('child_process');
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), FX = process.argv[4];
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const REC = fs.readFileSync(path.join(ROOT, 'js/settle/recon.js'), 'utf8'), SGS = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Settle.gs'), 'utf8');
const chk = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/deploy/gsheet-settle-build.js'), ROOT, '--check'], { encoding: 'utf8' });
ok(chk.status === 0, 'Settle.gs 정산 엔진 사본 = js/settle/recon.js(빌드 --check)');
const bytes = fs.readFileSync(FX);
// A: 파일 경로(지금 화면과 같음)
const ca = vm.createContext({ XLSX: X, console, window: {} }); ca.globalThis = ca; vm.runInContext(REC, ca);
const A = ca.window.OPS.Settle.recon, la = A.loadSheet(new Uint8Array(bytes), '예약표_시험.xlsx'), sa = A.state();
// 파일 → 시트 API 응답 모양(값 · 메모 · 수식 · 채우기 색 · 숫자 서식 · 합친 칸)
const wb = X.read(bytes, { type: 'buffer', cellStyles: true, cellNF: true });
const col = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255 });
const toApi = names => ({ sheets: names.map(n => { const ws = wb.Sheets[n], g = X.utils.decode_range(ws['!ref'] || 'A1'), half = Math.floor(g.e.c / 2), data = [];
  [[0, half], [half + 1, g.e.c]].forEach(([c1, c2]) => { const rowData = [];   // 한 탭을 두 범위로 나눠 받는 것까지 흉내(구글: A~K + 날짜 칸)
    for (let r = 0; r <= g.e.r; r++) { const values = []; for (let c = c1; c <= c2; c++) { const x = ws[X.utils.encode_cell({ r, c })], o = {};
      if (x) { if (x.t === 'n') o.effectiveValue = { numberValue: x.v }; else if (x.t === 's') o.effectiveValue = { stringValue: x.v }; else if (x.t === 'b') o.effectiveValue = { boolValue: x.v };
        if (x.c && x.c[0]) o.note = x.c[0].t; if (x.f) o.userEnteredValue = { formulaValue: '=' + x.f };
        const uf = {}; if (x.s && x.s.patternType === 'solid' && x.s.fgColor && x.s.fgColor.rgb) uf.backgroundColor = col(String(x.s.fgColor.rgb).slice(-6));
        if (x.z && x.z !== 'General') uf.numberFormat = { pattern: x.z }; if (Object.keys(uf).length) o.userEnteredFormat = uf; }
      values.push(o); } rowData.push({ values }); }
    data.push({ startRow: 0, startColumn: c1, rowData }); });
  return { properties: { title: n }, merges: (ws['!merges'] || []).map(m => ({ startRowIndex: m.s.r, endRowIndex: m.e.r + 1, startColumnIndex: m.s.c, endColumnIndex: m.e.c + 1 })), data }; }) });
// B: 구글 경로 — 전역은 console뿐
const cb = vm.createContext({ console }); vm.runInContext(SGS, cb);
const api = toApi(wb.SheetNames);
const wbB = cb.stWb_(api), B = cb.ST_(wbB), lb = B.loadSheet(null, '예약표'), sb = B.state();
ok(la.cells > 0 && la.rows > 0, 'A(파일) 읽힘: 칸 ' + la.cells + ' · 대조 대상 ' + la.rows);
ok(lb.cells === la.cells && lb.rows === la.rows && lb.status === la.status, 'B(구글 경로) 읽힘 — 상태 글 · 칸 수 · 대조 대상 수가 A와 같음');
const J = o => JSON.stringify(o);
['sheetRows', 'sheetCells', 'sheetSpans', 'sheetBook', 'sheetBooks', 'occupancyRows', 'miscFeeRows', 'sheetDates'].forEach(k => ok(J(sa[k]) === J(sb[k]) && J(sa[k]) !== undefined, '엔진 입력 ' + k + ' A = B(' + (J(sa[k]) || '').length + '자)'));
// 엔진 한 벌이 다른 벌과 섞이지 않음(두 번째 wb에 칸이 없으면 0)
const B2 = cb.ST_({ SheetNames: ['2026(본관)'], Sheets: { '2026(본관)': { '!ref': 'A1:A1', '!merges': [] } } }); B2.loadSheet(null, 'x');
ok(B2.state().sheetCells.length === 0 && B.state().sheetCells.length === sa.sheetCells.length, 'ST_는 부를 때마다 새 엔진(앞 실행 값이 섞이지 않음)');
// 「플랫폼 색상」 탭: 색 칸 → 엔진 색표
const apiC = toApi(wb.SheetNames); const lg = (n, h) => ({ values: [{ effectiveValue: { stringValue: n } }, { effectiveValue: { stringValue: n }, userEnteredFormat: { backgroundColor: col(h) } }] });   // 왼쪽 = 이름, 오른쪽 = 색 칸(엔진 readPlatformColors 모양, 3개 이상)
apiC.sheets.push({ properties: { title: '플랫폼 색상' }, data: [{ rowData: [lg('아고다', 'EA9999'), lg('부킹닷컴', '6D9EEB'), lg('스테이션', '00FFFF')] }] });
const B3 = cb.ST_(cb.stWb_(apiC)); B3.loadSheet(null, 'x'); const pc = B3.getPlatformColors() || {};
ok(Object.keys(pc).length >= 1 && /^#EA9999$/i.test(pc['아고다']) && /^#6D9EEB$/i.test(pc['부킹닷컴']), '「플랫폼 색상」 탭 색 칸이 엔진 색표로 읽힘(시트 API 색 0~1 → RRGGBB)');
// 흰색 채우기 = 색 없음, 같은 탭을 두 범위로 받아도 한 시트
const w4 = cb.stWb_({ sheets: [{ properties: { title: 'T' }, data: [{ startRow: 0, startColumn: 0, rowData: [{ values: [{ effectiveValue: { numberValue: 1 }, userEnteredFormat: { backgroundColor: { red: 1, green: 1, blue: 1 } } }] }] }] },
  { properties: { title: 'T' }, data: [{ startRow: 2, startColumn: 3, rowData: [{ values: [{ effectiveValue: { stringValue: 'x' } }] }] }] }] });
ok(w4.SheetNames.length === 1 && !w4.Sheets.T.A1.s && w4.Sheets.T.D3.v === 'x' && w4.Sheets.T['!ref'] === 'A1:D3', '흰색 = 색 없음 · 같은 탭 두 범위 = 한 시트(!ref 넓힘)');
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
