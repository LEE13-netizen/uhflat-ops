// 정산 연동(결정 270 · 272 = 가) — 예약표 파일 대신 "구글 안에서 만든 정산 줄"로 돌려도 대조 결과가 같은지
//   A) 지금처럼 예약표 파일 + 플랫폼 파일 → 정산 엔진(js/settle/recon.js) 일일 대조(runDay) · 월 대조(runMonth)
//   B) 같은 예약표를 시트 API 응답 모양으로 → Settle.gs(stWb_ → ST_ → stPayload_)가 보낼 묶음(JSON)
//   C) 그 묶음 + 같은 플랫폼 파일 → settle/sheet-sync.js(SettleSync.apply)로 엔진 입력을 만들고 같은 대조
//   → A와 C의 판정 · 금액 · 날짜 · 방 · 예약번호 뒤 4자리가 같아야 한다. 묶음에는 메모 원문 · 이름 · 전화 · 예약번호 전체가 없어야 한다.
//   가짜 자료만(tools/qa/settle-sync-fixture.py). 쓰는 법: node settle-sync-test.js <저장소> <xlsx 모듈> <가짜 자료 폴더>
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), DIR = process.argv[4];
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const REC = fs.readFileSync(path.join(ROOT, 'js/settle/recon.js'), 'utf8'), SGS = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Settle.gs'), 'utf8'), SYNC = fs.readFileSync(path.join(ROOT, 'settle/sheet-sync.js'), 'utf8');
const SHEET = '예약표_연동시험.xlsx', PLATS = ['아고다.xlsx', '부킹닷컴.xlsx', '여기어때.xlsx', 'FLAT.xlsx', '익스피디아.xlsx'];
const bytes = n => new Uint8Array(fs.readFileSync(path.join(DIR, n)));
const SALT = crypto.createHash('sha256').update('시험 열쇠').digest('hex');
const mac = s => [...crypto.createHmac('sha256', SALT).update(String(s), 'utf8').digest()];
const MONTHS = ['2026-10', '2026-11', '2026-12'];

// 0) 같은 뒤섞기: 화면 쪽 HMAC(순수 JS) = Node crypto, 구글 쪽 규칙(MM_RATE_LINE) = 엔진
const ctxS = vm.createContext({ console }); vm.runInContext(SYNC, ctxS); const S0 = ctxS.SettleSync;
const probe = ['R|1800000101', 'N|홍길동', 'W|gildong', 'P|12345678', 'x'.repeat(200) + '한글'];
ok(probe.every(p => JSON.stringify(S0.hmacFn(SALT)(p)) === JSON.stringify(mac(p))), '화면 HMAC-SHA256(순수 JS) = Node crypto(한글 · 긴 값 포함)');
const cg = vm.createContext({ console }); vm.runInContext(SGS, cg);
const rateSrc = (REC.match(/const MM_RATE_LINE = (\/.*\/gm);/) || [])[1];
ok(rateSrc && String(cg.ST_RATE_LINE) === rateSrc, 'Settle.gs 요금 줄 규칙 = 엔진 MM_RATE_LINE');
ok(probe.every(p => cg.stTk_(mac, 'K', p) === S0.tk(S0.hmacFn(SALT), 'K', p)), '구글 쪽 뒤섞은 값 = 화면 쪽 뒤섞은 값');

// A) 파일
const ca = vm.createContext({ XLSX: X, console, window: {} }); ca.globalThis = ca; vm.runInContext(REC, ca);
const EA = ca.window.OPS.Settle.recon; EA.loadSheet(bytes(SHEET), SHEET);
PLATS.forEach(n => EA.addPlatform(bytes(n), n));
ok(EA.state().platformFilesData.every(e => e.channelType && e.rows.length), '가짜 플랫폼 파일 5개 읽힘: ' + EA.state().platformFilesData.map(e => e.channelType + ' ' + e.rows.length).join(' · '));
const dayA = EA.runDay({ tolerance: 0 }), monA = MONTHS.slice(1).map(m => EA.runMonth(m, 0));

// B) 구글 경로 → 보낼 묶음
const wb = X.read(fs.readFileSync(path.join(DIR, SHEET)), { type: 'buffer', cellStyles: true, cellNF: true });
const col = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255 });
const api = { sheets: wb.SheetNames.map(n => { const ws = wb.Sheets[n], g = X.utils.decode_range(ws['!ref'] || 'A1'), rowData = [];
  for (let r = 0; r <= g.e.r; r++) { const values = []; for (let c = 0; c <= g.e.c; c++) { const x = ws[X.utils.encode_cell({ r, c })], o = {};
    if (x) { if (x.t === 'n') o.effectiveValue = { numberValue: x.v }; else if (x.t === 's') o.effectiveValue = { stringValue: x.v };
      if (x.c && x.c[0]) o.note = x.c[0].t; if (x.f) o.userEnteredValue = { formulaValue: '=' + x.f };
      const uf = {}; if (x.s && x.s.patternType === 'solid' && x.s.fgColor && x.s.fgColor.rgb) uf.backgroundColor = col(String(x.s.fgColor.rgb).slice(-6));
      if (x.z && x.z !== 'General') uf.numberFormat = { pattern: x.z }; if (Object.keys(uf).length) o.userEnteredFormat = uf; }
    values.push(o); } rowData.push({ values }); }
  return { properties: { title: n }, merges: (ws['!merges'] || []).map(m => ({ startRowIndex: m.s.r, endRowIndex: m.e.r + 1, startColumnIndex: m.s.c, endColumnIndex: m.e.c + 1 })), data: [{ startRow: 0, startColumn: 0, rowData }] }; }) };
const EB = cg.ST_(cg.stWb_(api)); EB.loadSheet(null, '예약표');
const out = cg.stPayload_(EB, { mac, months: MONTHS });
const parts = JSON.parse(JSON.stringify(out.parts));
const txt = JSON.stringify(parts);
ok(parts.length >= 4 && parts.every(p => p.payload.v === 1), '묶음 ' + parts.length + '개(달 × 동) · 칸 ' + parts.reduce((s, p) => s + p.cells, 0) + ' · 밤 ' + parts.reduce((s, p) => s + p.nights, 0) + ' · 크기 ' + Math.round(txt.length / 1024) + 'KB');
const SECRET = ['이영희', '박지성', 'KIM MINSU', 'MINSU', 'GILDONG', 'gildong', 'minsu', '1234-5678', '12345678', '98765432', '55556666', '5555-6666', '1800000101', '1800000199', '4123450001', '99000002', '2611301530', '시험\n', '예약 번호', '예약자'];
const leaked = SECRET.filter(s => txt.includes(JSON.stringify(s).slice(1, -1)));
ok(!leaked.length, '묶음에 메모 원문 · 이름 · 전화 · 예약번호 전체 없음' + (leaked.length ? ' — 나옴: ' + leaked.join(', ') : ''));
ok(parts.every(p => p.payload.ledger.every(l => /^[0-9A-Z]{0,4}$/.test(l.r4))), '장부 줄은 예약번호 뒤 4자리만(r4)');

// C) 묶음 + 플랫폼 파일 → 같은 엔진
const cc = vm.createContext({ XLSX: X, console, window: {} }); cc.globalThis = cc; vm.runInContext(REC, cc); vm.runInContext(SYNC, cc);
const EC = cc.window.OPS.Settle.recon; PLATS.forEach(n => EC.addPlatform(bytes(n), n));
const b = cc.window.SettleSync.apply(EC, parts.map(p => ({ bld: p.bld, ym: p.ym, payload: p.payload })), SALT, cc.window);
console.log('       대신 메모 ' + b.stats.memos + '개 · 플랫폼 번호로 바뀐 예약번호 ' + b.stats.matchedRes + ' · 가짜 그대로 ' + b.stats.fakeRes + ' · 비켜 둔 것 ' + b.stats.shifted);
ok(JSON.stringify(EC.state().sheetDates) === JSON.stringify(EA.state().sheetDates) && JSON.stringify(EC.state().sheetSpans) === JSON.stringify(EA.state().sheetSpans), '날짜 목록 · 합친 칸 A = C');
ok(JSON.stringify(EC.state().sheetBook) === JSON.stringify(EA.state().sheetBook), '월 집계표(sheetBook) A = C');
const dayC = EC.runDay(Object.assign({ tolerance: 0 }, b.runDayOpts)), monC = MONTHS.slice(1).map(m => EC.runMonth(m, 0));
const l4 = v => { const k = String(v || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase(); return k ? k.slice(-4) : ''; };
const disp = v => { const s = b.disp(v); return /^…/.test(String(s)) ? String(s).slice(1) : l4(s); };
const fd = x => x && typeof x.toISOString === 'function' ? x.toISOString().slice(0, 10) : String(x || '');
const pr = (r, D) => [r.status, r.errKind || '', fd(r.date), r.room, r.channel, r.sheetAmount, r.platformAmount, r.diff, D(r.resNo), D(r.sheetResNo), r.note || ''].join(' | ');
const ra = dayA.reconciled.map(r => pr(r, l4)), rc = dayC.reconciled.map(r => pr(r, disp));
ok(ra.length > 10 && ra.length === rc.length, '일일 대조 줄 수 A ' + ra.length + ' = C ' + rc.length);
const dd = ra.map((x, i) => x === rc[i] ? null : '  A ' + x + '\n  C ' + rc[i]).filter(Boolean);
ok(!dd.length, '일일 대조: 판정 · 날짜 · 방 · 금액 · 예약번호 뒤 4자리 · 비고가 줄마다 같음' + (dd.length ? ' — 다른 줄 ' + dd.length + '\n' + dd.join('\n') : ''));
const sp = dayA.reconciled.filter(r => r.secondPass).length;
ok(sp >= 3, '2차 대조(메모 안 전화 · 이름 · 번호 찾기)가 실제로 돈 줄 ' + sp + '개(A)');
const ba = dayA.reconciled.filter((r, i) => !dayC.reconciled[i] || r.basis !== dayC.reconciled[i].basis).length;
const cl = dayC.reconciled.map(r => b.clean(r.basis) + ' ' + b.clean(r.note));
ok(cl.every(x => !/[!#$%&()*+:;<=>?@]{12,}/.test(x)) && !Object.keys(parts.reduce((o, p) => Object.assign(o, p.payload.r4), {})).some(t => cl.some(x => x.includes(t) && /^\d{6,}$/.test(t) && !EA.state().platformFilesData.some(e => e.rows.some(r => String(r.resNo) === t)))), '화면 글 정리(clean): 대신 메모 기호 · 가짜 예약번호가 남지 않음');
ok(cl.some(x => x.includes('…0199')) && cl.some(x => x.includes('"예약표 메모"')), '화면 글 정리: 틀린 시트 번호는 "…0199"처럼 뒤 4자리, 메모 첫 줄 인용은 "예약표 메모"');
if (process.env.SHOW_BASIS) dayA.reconciled.forEach((r, i) => { if (dayC.reconciled[i] && r.basis !== dayC.reconciled[i].basis) console.log('   A: ' + r.basis + '\n   C: ' + dayC.reconciled[i].basis); });
console.log('       근거 글(basis)이 다른 줄 ' + ba + '개 — 메모 첫 줄 인용만 다름(원문을 보내지 않으므로, 설계 7장)');
const mp = (m, D) => [m.verdict, JSON.stringify(m.T && { s: m.T.sheetCmp, p: m.T.platC, d: m.T.diff, a: m.T.sheetAllM })].concat(m.rows.map(r => [r.status, r.ch, D(r.resNo), (r.rooms || []).join('·'), r.checkin, r.checkout, r.S_M, r.C_M, r.diff, (r.secondPass && r.secondPass.kind) || ''].join(' | ')));
MONTHS.slice(1).forEach((M, i) => {
  const a = mp(monA[i], l4), c = mp(monC[i], disp), dm = a.map((x, j) => x === c[j] ? null : '  A ' + x + '\n  C ' + c[j]).filter(Boolean);
  ok(a.length > 2 && a.length === c.length && !dm.length, '월 대조 ' + M + ': 판정 · 합계 · 줄 ' + (a.length - 2) + '개가 같음' + (dm.length ? ' — 다른 줄\n' + dm.join('\n') : ''));
});
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
