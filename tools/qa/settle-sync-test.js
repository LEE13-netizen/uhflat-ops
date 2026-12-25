// 정산 연동(결정 270 · 272 = 가) — 예약표 파일 대신 "구글 안에서 만든 정산 줄"로 돌려도 대조 결과가 같은지
//   A) 지금처럼 예약표 파일 + 플랫폼 파일 → 정산 엔진(js/settle/recon.js) 일일 대조(runDay) · 월 대조(runMonth)
//   B) 같은 예약표를 시트 API 응답 모양으로 → Settle.gs(stWb_ → ST_ → stPayload_)가 보낼 묶음(JSON)
//   C) 그 묶음 + 같은 플랫폼 파일 → settle/sheet-sync.js(SettleSync.apply)로 엔진 입력을 만들고 같은 대조
//   → A와 C의 판정 · 금액 · 날짜 · 방 · 예약번호 뒤 4자리가 같아야 한다. 묶음에는 메모 원문 · 이름 · 전화 · 예약번호 전체가 없어야 한다.
//   가짜 자료만(tools/qa/settle-sync-fixture.py). 쓰는 법: node settle-sync-test.js <저장소> <xlsx 모듈> <가짜 자료 폴더>
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), DIR = process.argv[4];
let fail = 0; const ok = (c, m, x) => { if (!c) fail++; console.log((c ? "[PASS] " : "[FAIL] ") + m + (c || !x ? "" : " — " + x)); };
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
const gmac = cg.stMac_(SALT);
ok(probe.concat(['', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), '가'.repeat(40)]).every(p => JSON.stringify(gmac(p)) === JSON.stringify(mac(p))), '구글 쪽 HMAC(stMac_, 열쇠 블록 미리 계산 · 캐시) = Node crypto(경계 길이 55 · 56 · 64바이트 포함)');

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
const t0 = Date.now(), out = cg.stPayload_(EB, { mac: cg.stMac_(SALT), months: MONTHS }); console.log('       묶음 만들기 ' + (Date.now() - t0) + 'ms(구글 쪽 HMAC)');
const parts = JSON.parse(JSON.stringify(out.parts));
const txt = JSON.stringify(parts);
ok(parts.length >= 4 && parts.every(p => p.payload.v === 2 && typeof p.payload.tk === 'string'), '묶음 ' + parts.length + '개(달 × 동) · 칸 ' + parts.reduce((s, p) => s + p.cells, 0) + ' · 밤 ' + parts.reduce((s, p) => s + p.nights, 0) + ' · 크기 ' + Math.round(txt.length / 1024) + 'KB');
// v2 낱말 사전(2026-12-20): 같은 입력을 사전 없이(v1) 만든 묶음과 낱말 모음이 메모마다 똑같아야 한다 · 크기는 줄어야 한다
{ const realPack = cg.stPack_; cg.stPack_ = m => ({ tk: '', memo: m });
  const E1 = cg.ST_(cg.stWb_(api)); E1.loadSheet(null, '예약표');
  const v1 = JSON.parse(JSON.stringify(cg.stPayload_(E1, { mac: cg.stMac_(SALT), months: MONTHS }).parts)); cg.stPack_ = realPack;
  const ctxU = vm.createContext({ console }); vm.runInContext(SYNC, ctxU); const U = ctxU.SettleSync.unpack;
  const set = t => { const a = []; for (let i = 0; i + 9 <= t.length; i += 9) a.push(t.slice(i, i + 9)); return a.sort().join(''); };
  let memos = 0, diff = 0, dictN = 0, shared = 0; const s1 = JSON.stringify(v1.map(p => p.payload)).length, s2 = JSON.stringify(parts.map(p => p.payload)).length;
  parts.forEach((p, i) => { const q = v1[i]; dictN += p.payload.tk.length / 9; Object.keys(q.payload.memo).forEach(g => { memos++; const M = p.payload.memo[g]; if (!M || set(U(M, p.payload.tk)) !== set(q.payload.memo[g].t)) diff++; if (M && M.x) shared++; }); });
  ok(memos > 0 && !diff && shared > 0, 'v2 낱말 사전 → 메모 ' + memos + '개 모두 v1과 같은 낱말 모음(사전 낱말 ' + dictN + '개, 번호를 쓰는 메모 ' + shared + '개)' + (diff ? ' — 다름 ' + diff : ''));
  // 옛 Settle.gs(v1)가 보내는 묶음 = 위 v1(사전 없음, v: 1)도 새 서버 검사가 그대로 받고, 화면도 같은 엔진 입력을 만든다(대표가 다시 붙여 넣기 전까지 v1이 계속 옴)
  const old1 = v1.map(p => { const q = JSON.parse(JSON.stringify(p)); q.payload.v = 1; delete q.payload.tk; return q; });
  const csV = vm.createContext({ console }); vm.runInContext(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/settle-sync-core.js'), 'utf8'), csV);
  let v1ok = 0; old1.forEach(p => { try { csV.OPS.SettleSyncCore.checkPart(JSON.parse(JSON.stringify(p)), Date.UTC(2026, 11, 17, 3)); v1ok++; } catch (e) { console.log('       v1 거절: ' + p.ym + ' ' + p.bld + ' ' + e.message); } });
  const bOld = ctxU.SettleSync.build(old1.map(p => ({ bld: p.bld, ym: p.ym, payload: p.payload })), SALT, []), bNew = ctxU.SettleSync.build(parts.map(p => ({ bld: p.bld, ym: p.ym, payload: p.payload })), SALT, []);
  const cellTxt = b => JSON.stringify(b.inputs.sheetCells.map(c => c.rawComment));
  ok(v1ok === old1.length && cellTxt(bOld) === cellTxt(bNew) && JSON.stringify(bOld.stats) === JSON.stringify(bNew.stats), '옛 판(v1) 묶음 ' + old1.length + '개: 새 서버 검사 통과 · 화면이 만드는 대신 메모가 v2와 똑같음');
  ok(s2 < s1, '묶음 크기 v1 ' + Math.round(s1 / 1024) + 'KB → v2 ' + Math.round(s2 / 1024) + 'KB(가짜 자료라 실제 줄어드는 비율과 다름)');
  [0, 1, 31, 32, 33, 1023, 1024, 32767, 32768, 99999, 262143, 1000000].forEach(n => { const e = cg.stVarint_(n); let v = 0; for (const c of e) { const k = ctxU.SettleSync ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c) : 0; v = v * 32 + (k & 31); } if (v !== n) diff++; });
  ok(!diff, '번호 글자(5비트씩) 0 · 31 · 32 · 1023 · 1024 · 32767 · 32768 · 262143 · 1000000 되돌림'); }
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
// 서버 검사(supabase/functions/_shared/settle-sync-core.js): 구글이 만든 묶음은 통과, 글자 칸에 전화 · 긴 번호 · 모르는 칸이 끼면 거절
const cs = vm.createContext({ console }); vm.runInContext(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/settle-sync-core.js'), 'utf8'), cs);
const CORE = cs.OPS.SettleSyncCore, NOW = Date.UTC(2026, 11, 17, 3);
let pass = 0; parts.forEach(p => { try { CORE.checkPart(JSON.parse(JSON.stringify(p)), NOW); pass++; } catch (e) { console.log('       거절: ' + p.ym + ' ' + p.bld + ' ' + e.message); } });
ok(pass === parts.length, '서버 검사: 구글이 만든 묶음 ' + parts.length + '개 모두 통과');
const pm = parts.find(p => Object.keys(p.payload.memo).length), bad = [];
const tryBad = (why, f) => { const q = JSON.parse(JSON.stringify(pm)); f(q.payload); try { CORE.checkPart(q, NOW); } catch (e) { return; } bad.push(why); };
tryBad('메모에 원문 칸', P => { P.memo[Object.keys(P.memo)[0]].raw = '홍길동'; });
tryBad('결제 줄에 글', P => { P.memo[Object.keys(P.memo)[0]].pay = '홍길동 010-1234-5678'; });
tryBad('채널에 전화', P => { P.cells[0][3] = '아고다 010-1234-5678'; });
tryBad('낱말이 원문', P => { P.memo[Object.keys(P.memo)[0]].t = 'N홍길동홍길동홍길'; });
tryBad('모르는 칸', P => { P.guests = []; });
tryBad('사전에 원문', P => { P.tk = 'N홍길동홍길동홍길' + P.tk; });
tryBad('사전 길이', P => { P.tk += 'Nabc'; });
tryBad('번호가 사전 밖', P => { const g = Object.keys(P.memo)[0]; P.memo[g].x = '_' .repeat(4) + 'A'; });
tryBad('번호 글자 끝이 이어짐', P => { const g = Object.keys(P.memo)[0]; P.memo[g].x = 'g'; });
tryBad('v1에 사전', P => { P.v = 1; Object.values(P.memo).forEach(M => delete M.x); });
tryBad('범위 밖 달', P => {}); const far = JSON.parse(JSON.stringify(pm)); far.ym = '2025-01'; try { CORE.checkPart(far, NOW); bad.push('범위 밖 달(실제)'); } catch (e) {}
bad.splice(bad.indexOf('범위 밖 달'), 1);
tryBad('숨긴 줄에 글', P => { P.hid = { rooms: ['홍길동'], n: 1, skip: '' }; });
tryBad('숨긴 줄 skip인데 방', P => { P.hid = { rooms: ['501'], n: 1, skip: 'many' }; });
{ const at = ym => { const q = JSON.parse(JSON.stringify(parts.find(p => p.bld === 'annex' || p.bld === 'main'))); q.ym = ym; q.payload.cells = []; try { CORE.checkPart(q, NOW); return true; } catch (e) { return false; } };
  ok(at('2025-12') && !at('2025-11') && at('2027-02') && !at('2027-03'), '서버가 받는 달 = 지난 12달 ~ 다음 2달(자동 삭제 1년과 같은 기간)'); }
{ const H = (rows, o) => { o = o || {}; const g = rows.map(([rm]) => ({ values: [{}, { effectiveValue: { numberValue: rm } }] })), d = { startRow: 6, startColumn: 0, rowData: g }, m = rows.map(([, h]) => (h ? { hiddenByUser: true } : {}));
    if (!o.noMeta) d.rowMetadata = m; const day = { startRow: 4, startColumn: 11, rowData: [{ values: [46000, 46001, 46002].map(v => ({ effectiveValue: { numberValue: v } })) }] }, hd = { startRow: 4, startColumn: 1, rowData: [{ values: [{ effectiveValue: { stringValue: '호수' } }] }] };
    return JSON.stringify(cg.stHidden_({ sheets: [Object.assign({ properties: { title: '2026(' + (o.b || '본관') + ')' }, data: [hd, d, day] }, o.f ? { basicFilter: { filterSpecs: [{}] } } : {})] }, o.b === '신관' ? 'annex' : 'main')); };
  const R = n => Array.from({ length: 10 }, (_, i) => [501 + i, i < n]);
  ok(H(R(1)) === '{"rooms":["501"],"n":1,"skip":""}' && H(R(2), { b: '신관' }) === '{"rooms":["3501","3502"],"n":2,"skip":""}' && H(R(0)) === '{"rooms":[],"n":0,"skip":""}' && H(R(3)) === '{"rooms":[],"n":3,"skip":"many"}' && H(R(1), { f: 1 }) === '{"rooms":[],"n":1,"skip":"filter"}' && H(R(0), { noMeta: 1 }) === '{"rooms":[],"n":0,"skip":"unread"}', '숨긴 객실 줄: 방 번호(신관 앞 3) · 20% 넘음 · 걸러 보기 · 읽지 못함', [H(R(1)), H(R(2), { b: '신관' }), H(R(3)), H(R(1), { f: 1 }), H(R(0), { noMeta: 1 })].join(' ')); }
ok(!bad.length, '서버 검사: 원문 칸 · 결제 줄 글 · 채널 전화 · 원문 낱말 · 모르는 칸 · 범위 밖 달 · 사전 원문 · 사전 길이 · 사전 밖 번호 · 끊긴 번호 · v1 사전 모두 거절' + (bad.length ? ' — 통과해 버림: ' + bad.join(', ') : ''));
const L0 = [{ id: 'A', r4: '0001', rooms: [501], in: '2026-11-01', last: '2026-11-01', n: 1, amt: 1, ch: 'x', k: 'sold' }, { id: 'B', r4: '0002', rooms: [502], in: '2026-11-02', last: '2026-11-02', n: 1, amt: 2, ch: 'x', k: 'sold' }];
const s1 = CORE.stampLedger(L0, null, 'T1'), s2 = CORE.stampLedger([L0[0], Object.assign({}, L0[1], { amt: 3 })].concat([{ id: 'C', r4: '', rooms: [503], in: '2026-11-03', last: '2026-11-03', n: 1, amt: 4, ch: 'x', k: 'sold' }]), s1, 'T2');
const s3 = CORE.stampLedger([L0[0]], s2, 'T3');
ok(s1.every(l => l.t === 'T1') && s2.find(l => l.id === 'A').t === 'T1' && s2.find(l => l.id === 'B').t === 'T2' && s2.find(l => l.id === 'C').t === 'T2' && s3.find(l => l.id === 'B').gone && s3.find(l => l.id === 'B').t === 'T3' && CORE.stampLedger([L0[0]], s3, 'T4').find(l => l.id === 'B').t === 'T3', '장부 바뀐 시각: 같은 줄 = 이전 시각 · 바뀐 줄 · 새 줄 = 지금 · 사라진 줄 = gone(처음 사라진 시각 유지)');
// D) 화면 계산 묶음(settle/daily.js · month-calc.js · sheet-mode.js): 파일 방식 vs 연동 자료 방식이 같은 결과, 화면에 가짜 번호가 보이지 않음
const LGR = fs.readFileSync(path.join(ROOT, 'settle/ledger.js'), 'utf8') + ';' + fs.readFileSync(path.join(ROOT, 'settle/flat.js'), 'utf8'), DLY = fs.readFileSync(path.join(ROOT, 'settle/daily.js'), 'utf8'), MON = fs.readFileSync(path.join(ROOT, 'settle/month-calc.js'), 'utf8'), SMD = fs.readFileSync(path.join(ROOT, 'settle/sheet-mode.js'), 'utf8');
const scr = () => { const w = { XLSX: X }; const c = vm.createContext({ XLSX: X, console, window: w, TextEncoder }); c.globalThis = c; [REC, fs.readFileSync(path.join(ROOT, 'settle/plat-defs.js'), 'utf8'), SYNC, SMD, fs.readFileSync(path.join(ROOT, 'settle/bld.js'), 'utf8'), LGR, fs.readFileSync(path.join(ROOT, 'settle/judge.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'settle/infile.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'settle/filepick.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'settle/cover.js'), 'utf8'), DLY, MON].forEach(t => vm.runInContext(t, c)); return w; };   // 화면처럼 ledger.js도(일일 「예약표」 금액 = 장부)
const files = names => names.map(n => ({ name: n, bytes: bytes(n), sha256: n }));
const sync = { parts: parts.map(p => ({ ym: p.ym, bld: p.bld, payload: p.payload })), salt: SALT };
const wF = scr(), dF = wF.SettleDaily.run(files([SHEET].concat(PLATS)), 0);
const wS = scr(), dS = wS.SettleDaily.run(files(PLATS), 0, sync);
const sumP = r => JSON.stringify({ st: r.status, t: r.totals, n: r.problems.length, ch: r.channels.map(c => [c.channel, c.sheet_total, c.platform_total, c.n_all, c.n_ok, c.n_mismatch, c.n_missing]) });
ok(dF.source === 'file' && dS.source === 'sync' && !dS.errors.length && sumP(dF) === sumP(dS), '일일 정산 화면 계산: 파일 방식 = 연동 방식(판정 · 합계 · 채널별 · 불일치 ' + dS.problems.length + '건)' + (sumP(dF) === sumP(dS) ? '' : '\n  F ' + sumP(dF) + '\n  S ' + sumP(dS)));
// ④ · #16(2026-12-22 독립 검수): 엔진이 합계 확인으로 「일치」로 바꾼 줄(합산 확인됨 · 월경계 분할 입력 확인됨)의 남은 분할 · 다객실 · 중복 기입 비고는 불일치로 세지 않음, 다른 비고는 그대로
{ const w4 = scr(), E4 = w4.OPS.Settle.recon, rd = E4.runDay; let n0 = 0;
  E4.runDay = o => { const d = rd(o), base = d.reconciled.find(r => r.fromSheet && r.status === '일치' && r.room != null);
    if (base) { const mk = (note, basis, room) => Object.assign({}, base, { room, note, basis, resNo: 'X' + room });
      d.reconciled.push(mk('월경계 분할 — 확인 필요', '월경계 분할 입력 확인됨(11-30 1원 + 12-01 1원 = 합계 2원) — 시험', 9101),
        mk('월경계 분할 의심(합계 불일치) — 확인 필요', '같은 예약 2개 셀 합산 확인됨(9102호 1원 + 9103호 1원 = 2원) — 시험', 9102),
        mk('월경계 분할 — 확인 필요 / 채널 오기입 의심 — 확인 필요', '같은 예약 2개 셀 합산 확인됨(…) — 시험', 9104),
        mk('월경계 분할 의심(합계 불일치) — 확인 필요', '월경계 분할로 추정되나 합계가 다름 — 시험', 9105),
        mk('시트 중복 의심 — 같은 예약번호·같은 금액(100,000원)이 같은 날짜에 서로 다른 방 2곳(502호·503호)에 입력됨 — 시험', '연결객실 2실 합산 확인됨(502호 100,000원 + 503호 100,000원 = 200,000원) — 시험', 9106),
        Object.assign(mk('시트 중복 의심 — 같은 예약번호·같은 금액이 서로 다른 방 2곳(504호·505호)에 입력됨 — 시험', '같은 예약번호가 2칸에 각각 전액 — 시험', 9107), { status: '값불일치' })); n0 = 6; }
    return d; };
  const d4 = w4.SettleDaily.run(files(PLATS), 0, sync), has = rm => d4.problems.some(p => p.room === String(rm));
  ok(n0 && !has(9101) && !has(9102) && !has(9106) && has(9104) && has(9105) && has(9107) && d4.problems.length === dS.problems.length + 3,
    '합계 확인된 「일치」 줄의 분할 · 다객실 비고 = 정상(9101 · 9102), 다른 비고가 같이 있으면 · 합계 확인 근거가 없으면 불일치(9104 · 9105), 연결객실 합산 확인된 「시트 중복 의심」 = 정상(9106) · 값불일치 중복은 불일치(9107): 불일치 ' + dS.problems.length + ' → ' + d4.problems.length); }
// ① 연동 자료 밖(2026-12-22 독립 검수, Ops 11기 · 검수 2차): 체크인 날짜 기준. 플랫폼 줄이 모두 밖 → 「범위 밖」(판정 안 함), 일부만 밖 → 그 줄만 「범위 밖 n건」 · 나머지는 대조
{ const ms = [...new Set(sync.parts.map(p => p.payload.ym || p.ym))].sort(), rg = dS.range, inRg = [...new Set([rg.from.slice(0, 7), rg.to.slice(0, 7)])];
  const only = keep => ({ parts: sync.parts.filter(p => keep.includes(p.payload.ym || p.ym)), salt: SALT });
  const noneIn = ms.filter(m => !inRg.includes(m)), oneIn = ms.filter(m => m !== inRg[inRg.length - 1]);
  const rA = noneIn.length ? wS.SettleDaily.run(files(PLATS), 0, only(noneIn)) : null, rB = wS.SettleDaily.run(files(PLATS), 0, only(oneIn));
  ok(!dS.outRange && !dS.outRows && dS.status !== '범위 밖', '연동 자료가 파일 달을 모두 가짐 → 지금처럼 판정(' + dS.status + ') · 범위 밖 줄 없음');
  ok(!rA || (rA.status === '범위 밖' && !rA.problems.length && /연동 자료\(.+\) 밖입니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다$|대조할 칸이 없습니다 → /.test(rA.outRange.text)), '플랫폼 줄이 모두 연동 달 밖 → 「범위 밖」: ' + (rA ? rA.outRange.text : '(모두 밖 경우 없음)'));
  ok(rB.status !== '범위 밖' && !rB.outRange && rB.outRows && rB.outRows.n > 0 && rB.outRows.list.every(o => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && o.date.slice(0, 7) === inRg[inRg.length - 1] && /^[0-9A-Za-z]{0,4}$/.test(o.r4)) && /^범위 밖 \d+건\(체크인 .+\)은 대조하지 않았습니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다$/.test(rB.outRows.text),
    '일부만 밖 → 그 줄만 「범위 밖 n건」(끝 4자리 · 체크인), 나머지는 대조(' + rB.status + '): ' + (rB.outRows ? rB.outRows.text : '-'));
  // 재현: 장기 투숙(체크인은 연동 달 안, 체크아웃은 밖) · 체크인 경계(연동 첫 달 전날)
  const ymd = v => String(v).slice(0, 10), addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);   // 엔진 플랫폼 줄 checkin · checkout = 'YYYY-MM-DD'
  const tweak = f => { const w = scr(), RE = w.OPS.Settle.recon, a0 = RE.addPlatform; RE.addPlatform = (b, n) => { const r = a0(b, n); const e = RE.state().platformFilesData.slice(-1)[0]; if (e && e.rows) f(e); return r; }; return w; };
  let longIn = '';
  const wL = tweak(e => { if (longIn) return; const x = e.rows.find(r => !r.cancelled && r.checkin && ymd(r.checkin).slice(0, 7) === ms[ms.length - 1]); if (x) { longIn = ymd(x.checkin); x.checkout = addD(ymd(x.checkin), 62); } });
  const rL = wL.SettleDaily.run(files(PLATS), 0, sync);
  ok(longIn && !rL.outRange && !rL.outRows && rL.status === dS.status, '장기 투숙(체크인 ' + longIn + ' · 체크아웃이 연동 달 밖) 1건이 그날 대조를 막지 않음(' + rL.status + ')');
  const first = ms[0], prev = (() => { const t = new Date(Date.parse(first + '-01T00:00:00Z') - 864e5); return t.toISOString().slice(0, 10); })();
  let moved = 0; const wP = tweak(e => { if (moved) return; const x = e.rows.find(r => !r.cancelled && r.checkin); if (x) { x.checkin = prev; moved = 1; } });
  const rP = wP.SettleDaily.run(files(PLATS), 0, sync);
  ok(moved && rP.status !== '범위 밖' && rP.outRows && rP.outRows.n === 1 && rP.outRows.list[0].date === prev, '체크인 경계(' + prev + ', 연동 첫 달 전날) 1건 → 그 줄만 「범위 밖 1건」, 나머지는 대조(' + rP.status + ')');
  // 칸 없는 연동 묶음 + 플랫폼 파일 → 「정상 완료」가 아니라 대조하지 않음
  const emp = { parts: sync.parts.map(p => ({ ym: p.ym, bld: p.bld, payload: Object.assign({}, p.payload, { cells: [], nights: [], misc: [] }) })), salt: SALT };
  let rE = null; try { rE = wS.SettleDaily.run(files(PLATS), 0, emp); } catch (e) { rE = { err: String(e.message || e) }; }
  ok(rE && (rE.status === '범위 밖' && /대조할 칸이 없습니다/.test(rE.outRange.text) || (rE.errors || []).length) && rE.status !== '정상 완료', '칸 없는 연동 묶음 + 플랫폼 파일 → 「정상 완료」 아님: ' + (rE && (rE.outRange ? rE.outRange.text : (rE.errors || [rE.err]).join(' '))));
  const fF = wF.SettleDaily.run(files([SHEET].concat(PLATS)), 0, only(noneIn.length ? noneIn : oneIn));
  ok(fF.source === 'file' && !fF.outRange && !fF.outRows, '예약표 파일을 함께 올리면 연동 달과 상관없이 지금처럼 대조'); }
// ③(2026-12-22 독립 검수 · Ops 11기 = 가): 부킹 · 익스를 메모 「결제 − 계좌이체」로 맞춘 「일치」 줄이 있는 날 · 플랫폼은 일일 표 차이도 0(플랫폼 금액 = 메모 지불금 __netSB)
//   재현: 가짜 부킹 줄의 파일 정산액만 525,000(파일 수수료 12.5%)으로 — 메모 지불금 510,000 = 시트 510,000(「✓ 맞음」), 예전엔 표 차이 −15,000이 함께 보였음
{ const w3 = scr(), EW3 = w3.OPS.Settle.recon, rd0 = EW3.runDay, ap0 = EW3.addPlatform; let cap = null;
  EW3.addPlatform = (b, n) => { const r = ap0(b, n), e = EW3.state().platformFilesData.slice(-1)[0]; if (e && e.channelType === '부킹닷컴') e.rows.forEach(x => { if (String(x.resNo) === '4123450001') x.amount = 525000; }); return r; };
  EW3.runDay = o => (cap = rd0(o)); const d3 = w3.SettleDaily.run(files(PLATS), 0, sync);
  const dk = r => (r.date && typeof r.date.toISOString === 'function' ? r.date.toISOString() : String(r.date)).slice(0, 10);
  const cmOk = cap.reconciled.filter(r => /^\[코멘트 기준\]/.test(r.basis || '') && r.status === '일치' && r.platformAmount != null);
  const days = cmOk.map(r => { const ch = String(EW3.findChannelDef(r.channel) || r.channel), e = (d3.byDate[dk(r)] || {})[ch]; return { d: dk(r), ch, e }; });
  const bk = days.find(x => x.ch === '부킹닷컴');
  ok(bk && days.every(x => x.e && !x.e.n_bad && Math.abs(x.e.sheet - x.e.platform) < 1), '메모 계좌이체 기준 「일치」(부킹 · 익스) → 일일 표 차이 0(파일 수수료가 달라도): ' + days.map(x => x.ch + ' ' + x.d + ' 차이 ' + (x.e ? x.e.sheet - x.e.platform : '?')).join(' · '));
  w3.SettleMonth.load(files(PLATS), sync); const mo = w3.SettleMonth.month('2026-11', 0), bp = mo.problems.filter(p => p.ch === '부킹닷컴' && p.status === 'AMT');
  ok(bp.length && bp.some(p => /일일 정산은 메모 계좌이체\(실제 수수료\) 기준 — 그 기준으로는 맞음/.test(p.why)) && mo.problems.filter(p => p.ch !== '부킹닷컴' && p.ch !== '익스피디아').every(p => !/메모 계좌이체/.test(p.why)),
    '월 정산 부킹 금액 차이 줄(파일 수수료 기준 그대로)에 "일일은 메모 계좌이체 기준 — 그 기준으로는 맞음" 한 줄: ' + bp.map(p => p.diff + ' / ' + String(p.why).slice(-40)).join(' | ')); }
  // 검수 재검토: 연동 방식에서 시트 줄의 예약번호를 못 찾는 경우(번호 오기입 · 뒤섞인 값) — 같은 방 · 숙박 기간 · 플랫폼 시트 줄로 찾아 같은 한 줄이 붙어야 함
  { const w4 = scr(), E4 = w4.OPS.Settle.recon, ap = E4.addPlatform;
    E4.addPlatform = (b, n) => { const r = ap(b, n), e = E4.state().platformFilesData.slice(-1)[0]; if (e && e.channelType === '부킹닷컴') e.rows.forEach(x => { if (String(x.resNo) === '4123450001') x.amount = 525000; }); return r; };
    w4.SettleMonth.load(files(PLATS), sync); const st4 = E4.state(); const cl4 = st4.sheetCells || []; let n4 = 0; cl4.forEach(g => { if (E4.findChannelDef(g.channel) === '부킹닷컴' && String(g.room).includes('504')) { g.reservationNo = 'ZZ999'; n4++; } });
    const m4 = w4.SettleMonth.month('2026-11', 0); const b4 = m4.problems.filter(p => p.ch === '부킹닷컴' && p.status === 'AMT');
    ok(!b4.length || b4.some(p => /일일 정산은 메모 계좌이체\(실제 수수료\) 기준/.test(p.why)), '연동 방식(시트 줄 없음 · 칸만) — 예약번호로 · 번호를 못 찾으면 방 · 숙박 기간으로 부킹 금액 차이 줄에 메모 기준 한 줄(바꾼 칸 ' + n4 + '): ' + b4.map(p => p.rooms + ' ' + p.diff + ' ' + /메모 계좌이체/.test(p.why)).join(' | ') + (b4.length ? '' : '(AMT 줄 없음)')); }
  { const w6 = scr(), E6 = w6.OPS.Settle.recon, ap = E6.addPlatform;   // 파일 방식도 같은 한 줄
    E6.addPlatform = (b, n) => { const r = ap(b, n), e = E6.state().platformFilesData.slice(-1)[0]; if (e && e.channelType === '부킹닷컴') e.rows.forEach(x => { if (String(x.resNo) === '4123450001') x.amount = 525000; }); return r; };
    w6.SettleMonth.load(files([SHEET].concat(PLATS))); const b6 = w6.SettleMonth.month('2026-11', 0).problems.filter(p => p.ch === '부킹닷컴' && p.status === 'AMT');
    ok(b6.length && b6.some(p => /그 기준으로는 맞음/.test(p.why)), '파일 방식도 부킹 금액 차이 줄에 메모 기준 한 줄: ' + b6.map(p => p.rooms + ' ' + p.diff).join(' | ')); }
// ② 이중 계산 막기(2026-12-22 독립 검수, Ops 11기): 일일 「예약표」 금액(날짜 × 플랫폼 합) = 같은 날 예약표 장부(SettleLedger.sheetByCheckin) 합 — 기타 결제 빼고
{ vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/ledger.js'), 'utf8'), vm.createContext({ window: wS, console }));
  const LG = wS.SettleLedger, EW = wS.OPS.Settle.recon, kOf = c => String(EW.findChannelDef(c) || c);
  const ledDiff = r => { const rg = r.range || {}, led = LG.sheetByCheckin(sync.parts, rg.from, rg.to, kOf), bad = [];
    const sum = o => Object.entries(o || {}).filter(([k]) => k !== '기타 결제').reduce((a, [, e]) => a + (e.sheet || 0), 0);
    new Set(Object.keys(r.byDate).concat(Object.keys(led))).forEach(dk => { if (rg.from && (dk < rg.from || dk > rg.to)) return; const a = sum(r.byDate[dk]), b = sum(led[dk]); if (Math.abs(a - b) >= 1) bad.push(dk + ' 일일 ' + a + ' ≠ 장부 ' + b); });
    return bad; };
  const b0 = ledDiff(dS);
  ok(!b0.length, '일일 예약표 금액(날짜별) = 예약표 장부 합(기타 결제 뺌)' + (b0.length ? ' — ' + b0.slice(0, 4).join(' / ') : ''));
  { const rg = dS.range || {}, led = LG.sheetByCheckin(sync.parts, rg.from, rg.to, kOf), bad = [];   // 날짜 × 플랫폼(채널 미확인 · 기타 결제 뺌)
    new Set(Object.keys(dS.byDate).concat(Object.keys(led))).forEach(dk => { if (rg.from && (dk < rg.from || dk > rg.to)) return;
      //   장부가 채널을 못 읽은 칸(「채널 미확인」)은 엔진이 메모 · 플랫폼 파일로 채널을 정해 그 채널 줄에 들어감 → 그날 채널마다 일일 ≥ 장부, 넘는 몫의 합 ≤ 장부 「채널 미확인」
      const unk = ((led[dk] || {})['채널 미확인'] || {}).sheet || 0; let over = 0;
      new Set(Object.keys(dS.byDate[dk] || {}).concat(Object.keys(led[dk] || {}))).forEach(k => { if (LG.isNonPlat(k) || k === '채널 미확인') return; const a = ((dS.byDate[dk] || {})[k] || {}).sheet || 0, b = ((led[dk] || {})[k] || {}).sheet || 0; if (a < b) bad.push(dk + ' ' + k + ' 일일 ' + a + ' < 장부 ' + b); else over += a - b; });
      if (over > unk) bad.push(dk + ' 장부보다 많은 몫 ' + over + ' > 채널 미확인 ' + unk); });
    ok(!bad.length, '일일 예약표 금액(날짜 × 플랫폼) = 예약표 장부(장부가 채널 못 읽은 칸만 엔진 채널로 옮김)' + (bad.length ? ' — ' + bad.length + '곳: ' + bad.slice(0, 5).join(' / ') : '')); }
  // 엔진이 「예약번호 오기입」 줄(fromSheet: false · 이미 있는 두 칸 금액 · room "504·505" 꼴)을 덧붙인 경우를 흉내 → 합계 그대로 · 호수 글자 칸마다
  const wE = scr(), RE = wE.OPS.Settle.recon, run0 = RE.runDay;
  RE.runDay = o => { const d = run0(o); const c = d.reconciled.find(r => r.fromSheet && r.status === '일치' && Number(r.sheetAmount) > 0 && r.room != null);
    if (c) d.reconciled.push({ status: '예약정보 오류', errKind: '예약번호 오기입', date: c.date, room: c.room + '·' + (Number(c.room) + 1), channel: c.channel, sheetAmount: Number(c.sheetAmount) * 2, platformAmount: Number(c.sheetAmount),
      diff: Number(c.sheetAmount), resNo: '9900000001', note: '예약번호 오기입 — 확인 필요', basis: '[예약번호 오기입] 이 아고다 예약(9900000001, -, 1원)은 시트에 번호가 없음 — 시험', fromSheet: false, secondPass: true }); return d; };
  const dE = wE.SettleDaily.run(files(PLATS), 0, sync), pe = dE.problems.find(p => /오기입/.test(p.reason));
  ok(pe && dE.totals.sheet === dS.totals.sheet && JSON.stringify(dE.byDate) !== '' && !ledDiff(dE).length && / · /.test(pe.roomText) && !/\d{5,}/.test(pe.roomText.replace(/\D+/g, ' ').split(' ').find(x => x.length >= 5) || ''),
    '엔진 덧붙임 「예약번호 오기입」 줄: 불일치 목록에는 남고(호수 ' + (pe && pe.roomText) + ') 예약표 합계 · 날짜별 금액은 그대로(이중 계산 없음, ' + dS.totals.sheet + ' → ' + dE.totals.sheet + ')'); }
// 형제 칸 이중 계산(2026-12-22 독립 검수, Ops 11기 — Ops 선택 "이중이 확실한 몫만 빼기"): 2차 대조 줄(fromSheet: false)의 금액 중 "찾은 칸 금액"을 넘는 몫 가운데,
//   원래 줄이 남아 있는 같은 예약 칸 몫만 뺀다. 재현(11/10 꼴): 아고다 형제 501 · 502 같은 메모 각 100,000(플랫폼 200,000, 502 원래 줄 남음) + 아고다 511 70,000(2차, 형제 없음)
//   + 여기어때 510 60,000(이름 2차) + 연박 이어지는 날짜 칸(다음 날 칸 원래 줄 없음) 50,000 × 2 → 아고다 +270,000 · 여기어때 +60,000 · 야놀자 +100,000(예전 날짜 상한 방식은 511 · 510을 0으로 자름)
{ const w5 = scr(); w5.SettleCover = null;   // 엔진 합계로 표를 만드는 길(예약표 파일 방식과 같음)
  const E5 = w5.OPS.Settle.recon, rd = E5.runDay; let dk5 = '';
  const iso = x => (x && x.toISOString ? x.toISOString() : String(x)).slice(0, 10);
  E5.runDay = o => { const d = rd(o), c = d.reconciled.find(r => r.fromSheet && r.date && r.room != null); if (!c) return d;
    dk5 = iso(c.date); const D = new Date(dk5 + 'T00:00:00Z'), D1 = new Date(D.getTime() + 864e5), cells = E5.state().sheetCells;
    const cell = (room, dt, amount, rawComment, reservationNo) => cells.push({ room, date: dt, amount, rawComment, reservationNo, channel: '' });
    cell(1991, D, 100000, '아고다 시험메모 형제', 'AGX1'); cell(1992, D, 100000, '아고다 시험메모 형제', 'AGX1');
    cell(1993, D, 70000, '아고다 시험메모 단독', 'AGX2'); cell(1994, D, 60000, '여기어때 시험메모', 'YGX1');
    cell(1995, D, 50000, '야놀자 시험메모 연박', 'YNX1'); cell(1995, D1, 50000, '야놀자 시험메모 연박', 'YNX1');
    const row = (room, channel, sheetAmount, fromSheet, status) => d.reconciled.push({ status, date: D, room, channel, sheetAmount, platformAmount: status === '일치' ? sheetAmount : null, diff: status === '일치' ? 0 : null, note: '', basis: '시험', fromSheet, secondPass: !fromSheet, resNo: '' });
    row(1992, '아고다', 100000, true, '플랫폼미확인');   // 형제 칸 원래 줄(엔진이 지우지 않음)
    row(1991, '아고다', 200000, false, '일치'); row(1993, '아고다', 70000, false, '일치'); row(1994, '여기어때', 60000, false, '일치'); row(1995, '야놀자', 100000, false, '일치');
    return d; };
  const d5 = w5.SettleDaily.run(files(PLATS), 0, sync), kd = k => String(E5.findChannelDef(k) || k), at = (r, k) => (((r.byDate[dk5] || {})[kd(k)]) || {}).sheet || 0;
  const w6 = scr(); w6.SettleCover = null; const dS0 = w6.SettleDaily.run(files(PLATS), 0, sync), dl = k => at(d5, k) - at(dS0, k), tot = r => Object.values(r.byDate[dk5] || {}).reduce((a, e) => a + (e.sheet || 0), 0);
  ok(dk5 && dl('아고다') === 270000 && dl('여기어때') === 60000 && dl('야놀자') === 100000 && tot(d5) - tot(dS0) === 430000 && d5.totals.sheet - dS.totals.sheet === 430000,
    '2차 대조 줄: 원래 줄이 남은 형제 몫만 뺌 — ' + dk5 + ' 아고다 +' + dl('아고다') + '(270000) · 여기어때 +' + dl('여기어때') + '(60000) · 연박 이어짐 야놀자 +' + dl('야놀자') + '(100000) · 그날 +' + (tot(d5) - tot(dS)) + ' · 합계 +' + (d5.totals.sheet - dS.totals.sheet)); }
const fakeAll = Object.keys(parts.reduce((o, p) => Object.assign(o, p.payload.r4), {})).filter(t => !EA.state().platformFilesData.some(e => e.rows.some(r => String(r.resNo) === t)));
const showsFake = list => list.some(p => fakeAll.some(t => t.length >= 6 && (String(p.resNo).includes(t) || String(p.reason || p.why || '').includes(t))));
ok(!showsFake(dS.problems) && dS.problems.every(p => !/[!#$%&()*+:;<=>?@]{12,}/.test(p.reason)), '일일 정산 화면: 불일치 줄에 가짜 예약번호 · 대신 메모 기호가 보이지 않음');
const e1 = wS.SettleDaily.run(files(PLATS), 0, null), e2 = wS.SettleDaily.run([], 0, sync);
ok(/예약표 파일이 없습니다/.test(e1.errors.join()) && /플랫폼 파일이 없습니다/.test(e2.errors.join()), '연동 자료 없음 → "예약표 파일이 없습니다" · 연동 자료만 있고 플랫폼 파일 없음 → "플랫폼 파일이 없습니다"');
const mF = scr(), LF = mF.SettleMonth.load(files([SHEET].concat(PLATS))), mS = scr(), LS = mS.SettleMonth.load(files(PLATS), sync);
ok(LF.source === 'file' && LS.source === 'sync' && !LS.errors.length && JSON.stringify(LF.months) === JSON.stringify(LS.months), '월 정산 읽기: 파일 방식 · 연동 방식 같은 달 목록 ' + LS.months.join(','));
MONTHS.slice(1).forEach(M => {
  const a = mF.SettleMonth.month(M, 0), c = mS.SettleMonth.month(M, 0), sm = r => JSON.stringify({ v: r.verdict, t: r.totals, ch: r.channels, n: r.problems.length, k: r.problems.map(p => p.label + p.ch + p.rooms + p.sheet + p.plat).sort() });
  ok(sm(a) === sm(c) && !showsFake(c.problems), '월 정산 화면 ' + M + ': 파일 = 연동(판정 · 합계 · 채널 · 예외 ' + c.problems.length + '건), 가짜 번호 안 보임' + (sm(a) === sm(c) ? '' : '\n  F ' + sm(a) + '\n  S ' + sm(c)));
});
// 「예약표 금액」 표: 밤 단위 원장(유상) 합 + 기타 결제 = 표 합계, 동 나눠 보기 합 = 합계
vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/bld.js'), 'utf8'), vm.createContext({ window: wS, console }));   // 결정 443: 기타 결제 동별(화면처럼 bld.js가 있을 때)
const SH = wS.SettleSheet;
{ const mn = SH.amounts(sync.parts, '2026-11', 'main').misc.total, an = SH.amounts(sync.parts, '2026-11', 'annex').misc.total, al = SH.amounts(sync.parts, '2026-11', 'all').misc.total;
  ok(mn > 0 && an > 0 && mn + an === al, '기타 결제 동별(결정 443): 2026-11 본관 ' + mn + ' + 신관 ' + an + ' = 전체 ' + al + '(장부 칸에서, 예전엔 본관에 두 동이 합쳐짐)'); }
MONTHS.slice(1).forEach(M => {
  const all = SH.amounts(sync.parts, M, 'all'), mn = SH.amounts(sync.parts, M, 'main'), an = SH.amounts(sync.parts, M, 'annex');
  const ns = EA.state().sheetNights.filter(n => String(n.d).slice(0, 7) === M && n.k === 'sold'), want = ns.reduce((s, n) => s + n.a, 0) + (EA.state().miscFeeRows || []).filter(r => fd(r.date).slice(0, 7) === M).reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const dsum = Object.values(all.dayTotal).reduce((s, v) => s + v, 0), rsum = all.rows.reduce((s, r) => s + r.total, 0) + all.misc.total;
  ok(Math.abs(all.total - want) < 1 && Math.abs(dsum - all.total) < 1 && Math.abs(rsum - all.total) < 1 && Math.abs(mn.total + an.total - all.total) < 1 && all.nights === ns.length && all.days.length >= 28,
    '「예약표 금액」 ' + M + ': 합계 ' + Math.round(all.total) + ' = 파일 원장(유상 ' + ns.length + '박 + 기타 결제) · 일 합계 · 플랫폼 합 · 본관 + 신관이 모두 같음');
});
// 화면 시험(tools/qa/ui-settle-sync.js)이 같은 묶음을 쓰게 파일로(가짜 자료만)
if (process.env.PARTS_OUT) fs.writeFileSync(process.env.PARTS_OUT, JSON.stringify({ salt: SALT, parts: sync.parts, fake: fakeAll.filter(t => t.length >= 6), plats: PLATS, sheet: SHEET,
  totals: Object.fromEntries(MONTHS.slice(1).map(M => [M, ['all', 'main', 'annex'].map(k => Math.round(SH.amounts(sync.parts, M, k).total))])) }));
ok(SH.ago(Date.UTC(2026, 11, 18, 5, 2), Date.UTC(2026, 11, 18, 5, 14)) === '예약표 반영 14:02 (12분 전)' && SH.ymAdd('2026-01', -1) === '2025-12', '반영 시각 글 · 달 계산');
// E) 전화 끝 8자리 낱말(P)을 "숫자 덩어리 끝"에서만 만들기(2026-12-18 Ops 9기 — 묶음 크기 줄이기). 엔진 2차 대조는 메모 숫자를 모두 이어 붙인 글에
//    플랫폼 전화 끝 8자리가 있나를 본다(recon.js phoneHit). 전화번호는 숫자 덩어리 끝에서 끝나므로 전화가 있는 메모는 줄여도 그대로 찾아야 한다.
{ const Pset = t => { const o = new Set; for (let i = 0; i + 9 <= t.length; i += 9) if (t[i] === 'P') o.add(t.slice(i, i + 9)); return o; };
  const oldP = text => { const o = new Set, dg = String(text).replace(/\D/g, ''); for (let i = 0; i + 8 <= dg.length; i++) o.add(cg.stTk_(gmac, 'P', dg.slice(i, i + 8))); return o; };
  const PH = ['010-1234-5678', '01098765432', '+82 10 5555 6666', '+82-10-2222-3333', '010.4444.7777', '(010) 8888 9999', '+1 415 555 0101', '+86 138 0013 8000', '+81 90-1234-5678', '010 1111 2222'];
  const RATE = '2026-11-20\t100,000\n2026-11-21\t100,000\n2026-11-22\t120,000\n총 요금 KRW 320,000\n수수료 및 기타 비용 48,000\n예약 번호 1800000103';
  const memos = []; PH.forEach((ph, i) => { memos.push('아고다 - 시험\n' + RATE + '\n시험 ' + ph); memos.push('여기어때 - 시험\n연락처 ' + ph + ' 2명 23:00 체크인'); memos.push(ph + '/120000 ' + RATE); memos.push('부킹닷컴 - 시험\n' + ph + '(카톡) 예약번호 ' + (4123450000 + i)); });
  let miss = [], nOld = 0, nNew = 0;
  memos.forEach(m => { const nw = Pset(cg.stMemoToks_(gmac, m)), od = oldP(m); nOld += od.size; nNew += nw.size;
    PH.filter(ph => m.includes(ph)).forEach(ph => { const tail = ph.replace(/\D/g, '').slice(-8); if (!nw.has(cg.stTk_(gmac, 'P', tail))) miss.push(ph + ' @ ' + m.slice(0, 20)); });
    nw.forEach(t => { if (!od.has(t)) miss.push('새 낱말이 옛 낱말에 없음'); }); });
  ok(!miss.length, '전화 끝 8자리: 전화 꼴 ' + PH.length + '종 × 메모 ' + memos.length + '개 모두 찾음(줄인 낱말 ⊂ 옛 낱말)' + (miss.length ? ' — 못 찾음 ' + miss.slice(0, 5).join(' / ') : ''));
  ok(nNew * 3 < nOld, '전화 낱말 수 옛 ' + nOld + ' → 새 ' + nNew + '(' + Math.round(100 - nNew * 100 / nOld) + '% 줄어듦)');
  const fxOld = parts.reduce((s, p) => s + Object.values(p.payload.memo).reduce((a, M) => a + M.t.length, 0), 0);
  console.log('       가짜 자료 메모 낱말 ' + Math.round(fxOld / 1024 * 10) / 10 + 'KB(줄인 뒤), 위 일일 · 월 대조 A = C는 줄인 낱말로 돈 결과');
}
// 462(2026-12-22 대표 결정 = 가): 월 「일일 합계 − 월 합계」 = 달 경계 넘는 밤으로 원 단위까지(나머지는 설명 안 됨)
{ const w = {}; const c = vm.createContext({ window: w, console }); c.globalThis = c;
  ['settle/sheet-mode.js', 'settle/bld.js', 'settle/ledger.js', 'settle/daymon.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c));
  const out = [];
  [...new Set(parts.map(p => p.ym))].sort().forEach(ym => ['all', 'main', 'annex'].forEach(b => {
    const SA = w.SettleSheet.amounts(parts, ym, b), X = w.SettleDayMon.explain(parts, ym, b, SA.total, x => x);
    out.push({ ym, b, d: X.diff, o: X.outA, i: X.inA, r: X.rest, ok: X.day - X.month === X.diff && X.diff === X.outA - X.inA + X.rest });
  }));
  ok(out.length && out.every(x => x.ok), '462 일일 합 − 월 합 = 다음 달로 넘어간 밤 − 앞 달 체크인 밤 + 설명 안 됨(달 · 동마다) — ' + out.map(x => `${x.ym}/${x.b} ${x.d}=${x.o}-${x.i}+${x.r}`).join(' · '));
  const all = out.filter(x => x.b === 'all');
  ok(all.some(x => x.o || x.i), '462 가짜 자료에 달을 걸친 예약이 있어 풀이가 실제로 돎');
  const X0 = w.SettleDayMon.explain(parts, all[0].ym, 'all', w.SettleSheet.amounts(parts, all[0].ym, 'all').total + 1234, x => x);
  ok(X0.rest === all[0].r - 1234 && /설명 안 됨/.test(w.SettleDayMon.line(X0)), '462 맞지 않는 나머지는 「설명 안 됨」으로 보임');
}
// C(2026-12-22 대표 지시): 차이 풀이 — 이유별 합 + 설명 안 됨 = 그 줄 차이(숨기지 않음)
{ const w = {}; vm.runInContext(fs.readFileSync(path.join(ROOT, 'settle/explain.js'), 'utf8'), vm.createContext({ window: w, console }));
  const X = w.SettleExplain, a = { file: true, diff: 34000 };
  const P = X.parts(a, [['금액 다름', 20000], ['금액 다름', 4000], ['플랫폼에만 있음', -10000], ['금액 같음 · 비고 확인', 0]]);
  ok(P && P.list.length === 3 && P.list[0].n === 2 && P.list[0].v === 24000 && P.rest === 20000 && P.list.reduce((s, e) => s + e.v, 0) + P.rest === a.diff, 'C 이유별 합(24,000 − 10,000) + 설명 안 됨 20,000 = 차이 34,000');
  ok(!X.parts({ file: true, diff: 0 }, []) && !X.parts({ file: false, diff: 5 }, []) && !X.parts({ file: true, diff: null }, []), 'C 차이 0 · 파일 없음 · 차이 모름이면 줄 없음');
  ok(/설명 안 됨 \+10,000원/.test(X.line({ file: true, diff: 10000 }, [])) && !/설명 안 됨/.test(X.line({ file: true, diff: 10000 }, [['금액 다름', 10000]])), 'C 설명 못 한 차이는 「설명 안 됨」으로 보임 · 다 설명되면 안 보임');
}
// B(2026-12-22 대표 지시): 플랫폼 색 · 순서 = 엔진 기본 표(예약표 「플랫폼 색상」과 같은 값)와 같고, 금액이 아니라 그 순서로 고정
{ const w = {}; vm.runInContext(LGR, vm.createContext({ window: w, console }));
  const LG = w.SettleLedger, src = fs.readFileSync(path.join(ROOT, 'js/settle/recon.js'), 'utf8');
  const eng = [...src.match(/const PLATFORM_COLORS_DEFAULT = \{([\s\S]*?)\};/)[1].matchAll(/"?([^":\n]+)"?: "(#[0-9A-F]{6})"/g)].map(m => [m[1].trim(), m[2]]);
  ok(eng.length > 10 && JSON.stringify(eng) === JSON.stringify(LG.PLAT_COLORS), 'B 화면 플랫폼 색 표 = 엔진 PLATFORM_COLORS_DEFAULT(값 · 순서 같음, ' + eng.length + '개)');
  const by = { d: { '부킹닷컴': { sheet: 900000, n_all: 3 }, '네이버': { sheet: 10000, n_all: 1 }, '아고다': { sheet: 500000, n_all: 2 }, '채널 미확인': { sheet: 9e6, n_all: 1 }, '기타 결제': { sheet: 1, n_all: 1 } } };
  const ord = LG.rows(by, ['d'], null).map(a => a.ch);
  ok(JSON.stringify(ord) === JSON.stringify(['네이버', '아고다', '부킹닷컴', '채널 미확인', '기타 결제']), 'B 플랫폼 줄 순서 = 예약표 순서(금액 순 아님) · 채널 모름 · 대조 파일 없음은 뒤 — ' + ord.join(','));
  const h = LG.html(LG.rows(by, ['d'], null));
  ok(/data-ch="아고다" style="--pl-c:#EA9999"/.test(h) && /class="pl-sw" style="background:#EA9999"/.test(h) && /data-ch="기타 결제" style="--pl-c:#4A86E8"/.test(h), 'B 플랫폼 줄에 색 칸(아고다 #EA9999 · 기타 결제 = 기타비용 색)');
  ok(LG.useSheetColors({ '아고다': '#112233', '네이버': 'ABCDEF' }) && LG.rows(by, ['d'], null)[0].ch === '아고다' && LG.colorOf('네이버') === '#ABCDEF' && LG.colorOf('부킹닷컴') === '#6D9EEB', 'B 연동에 시트 색이 오면 그 순서 · 값이 먼저(없는 플랫폼은 기본 값)');
}
// 해 바뀜 막기(2026-12-23 Ops 11기): 서버가 칸 0 · 크게 줄어든 묶음을 저장하지 않음(옛 자료 유지)
{ const G = CORE.guardPart, L = n => Array.from({ length: n }, (_, i) => ({ id: 'r' + i })), pt = (cells, led) => ({ payload: { cells: Array(cells).fill(0), ledger: led } });
  ok(G(pt(0, []), { ledger: L(30) }).code === 'empty' && G(pt(0, []), null).code === 'skip' && G(pt(0, []), { ledger: L(3).map(x => Object.assign(x, { gone: true })) }).code === 'skip', '해 바뀜: 칸 0 묶음 — 저장된 장부가 있으면 empty(보류), 없거나 다 사라진 줄이면 skip');
  ok(G(pt(5, L(9)), { ledger: L(30) }).code === 'shrink' && G(pt(5, L(15)), { ledger: L(30) }).code === '' && G(pt(5, L(1)), { ledger: L(19) }).code === '', '해 바뀜: 장부 20줄 이상에서 절반 미만이면 shrink(보류) · 절반 이상 · 20줄 미만은 저장');
  const idx = fs.readFileSync(path.join(ROOT, 'supabase/functions/gsheet-settle/index.ts'), 'utf8');
  ok(idx.indexOf('CORE.guardPart(part, old)') > 0 && idx.indexOf('CORE.guardPart(part, old)') < idx.indexOf('stampLedger(') && /status: "hold"/.test(idx), '해 바뀜: 서버 함수가 저장(settle_sheet_put) 전에 guardPart를 봄');
}
// D(2026-12-22 대표 지시): 날짜별 완료 상태 — 일치 / 특이사항 정리됨 / 확인 남음 / 대조 전(settle/daystate.js, 일일 · 월 같은 함수)
{ const w = scr(), c = vm.createContext({ window: w, console }); c.globalThis = c;
  ['settle/bld.js', 'settle/ledger.js', 'settle/explain.js', 'settle/issues.js', 'settle/daystate.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c));
  const DS = w.SettleDayState, r = w.SettleDaily.run(files(PLATS), 0, sync), of = (d, o) => DS.of(Object.assign({ d, r, bld: 'all', issues: [] }, o || {}));
  const note = p => ({ occurred_on: p.date, room: w.SettleIssues.roomKey(p.roomText) || null, res_last4: w.SettleIssues.last4(p.resNo) || null, kind: 'daily' });
  const days = []; for (let i = 1; i <= 30; i++) days.push('2026-11-' + String(i).padStart(2, '0'));
  const all = days.map(d => of(d));
  ok(days.every((d, i) => (r.problems.some(p => p.date === d) ? all[i].k === 'left' : all[i].k !== 'left' || all[i].rest.length)) && all.some(s => s.k === 'ok'), 'D 불일치가 있는 날은 모두 「확인 남음」, 맞은 날은 「일치」 — ' + DS.sum(all).text);
  ok(days.map(d => DS.of({ d, r: null, bld: 'all', issues: [] })).every(s => s.k === 'pre') && of('2026-11-01').k === 'pre' && of('2026-11-02').k === 'pre', 'D 파일을 올리지 않으면 모두 「대조 전」 · 파일 기간 밖 날도 「대조 전」');
  // 예약 0건인 날 = 「예약 없음」(일치로 세지 않음). 예약표 장부에는 있는데 대조에서 빠진 금액이 있으면 「대조 전」
  const n1 = of('2026-11-11'), n9 = of('2026-11-15', { led: { '익스피디아': { sheet: 410000, n_all: 1 } } }), n8 = of('2026-11-15', { led: { '익스피디아': { sheet: 500000, n_all: 2 } } }), n7 = of('2026-11-11', { led: { '아고다': { sheet: 0, n_all: 1 } } });
  ok(n1.k === 'none' && n1.text === '예약 없음' && n9.k === 'ok' && n8.k === 'pre' && /대조 안 된 금액 90,000원/.test(n8.why.join()) && n7.k === 'pre' && !/일치/.test(DS.sum([n1, n1]).text), 'D 예약 없는 날은 「예약 없음」 · 예약표 장부보다 적게 대조했으면 「대조 전」(' + n8.why.join() + ')');
  const two = days.find(d => r.problems.filter(p => p.date === d).length >= 2), ps = r.problems.filter(p => p.date === two);
  ok(of(two, { issues: [note(ps[0])] }).k === 'left' && of(two, { issues: [note(ps[0])] }).n === ps.length - 1 && of(two, { issues: ps.map(note) }).k === 'done', 'D 하나만 적으면 확인 남음 ' + (ps.length - 1) + '건, 모두 적으면 「특이사항 정리됨」');
  // 파일 하나를 빼면 그 플랫폼 예약이 있는 날은 일치 · 정리됨이 되지 않는다
  const r2 = w.SettleDaily.run(files(PLATS.filter(n => n !== '익스피디아.xlsx')), 0, sync), s2 = DS.of({ d: '2026-11-15', r: r2, bld: 'all', issues: [] });
  ok(of('2026-11-15').k === 'ok' && s2.k === 'pre' && /익스피디아 파일 없음/.test(s2.why.join()), 'D 익스피디아 파일을 빼면 11/15 일치 → 대조 전(' + s2.why.join() + ')');
  // 설명 안 됨이 남으면 특이사항을 적었어도 확인 남음
  const r3 = Object.assign({}, r, { byDate: JSON.parse(JSON.stringify(r.byDate)) }), ch = Object.keys(r3.byDate['2026-11-15']).find(k => r3.byDate['2026-11-15'][k].platform); r3.byDate['2026-11-15'][ch].platform -= 7000;
  const s3 = DS.of({ d: '2026-11-15', r: r3, bld: 'all', issues: [] }); ok(s3.k === 'left' && s3.n === 1 && /설명 안 됨 \+7,000원/.test(s3.why.join()), 'D 「설명 안 됨」이 남은 날 = 확인 남음 1건(' + s3.why.join() + ')');
  // 동: 본관 · 신관 불일치는 그 동에만, 동 모름은 두 동 모두
  const bOk = days.every(d => ['main', 'annex'].every(b => { const n = r.problems.filter(p => p.date === d && (p.bld === b || !p.bld)).length, s = of(d, { bld: b }); return n ? s.k === 'left' && s.n >= n : s.k !== 'left' || s.rest.length; }));
  ok(bOk, 'D 동 화면: 그 동 + 동 모름 불일치만 셈');
  // 월 대조에서만 나온 예약: 그 날짜에 더하고, 일일에 이미 있으면 한 번만
  const p0 = ps[0], ex = [{ i: 0, date: two, room: p0.roomText, l4: w.SettleIssues.last4(p0.resNo), bld: p0.bld }, { i: 1, date: '2026-11-15', room: '999', l4: '0001', bld: 'main' }];
  ok(of(two, { extra: ex }).n === ps.length && of('2026-11-15', { extra: ex }).k === 'left' && of('2026-11-15', { extra: ex }).month[0].i === 1 && of('2026-11-15', { extra: ex, issues: [{ occurred_on: '2026-11-15', room: '998 · 999', res_last4: '0001' }] }).k === 'done', 'D 월 대조에서만 나온 예약도 셈(일일에 있는 예약은 한 번만) · 적으면 정리됨');
  // 번호 · 방이 없는 줄: 특이사항 하나가 하나만 덮음
  const blank = [2, 3].map(i => ({ i, date: '2026-11-15', room: '', l4: '', bld: '' })), nb = [{ occurred_on: '2026-11-15', room: null, res_last4: null }];
  ok(of('2026-11-15', { extra: blank, issues: nb }).n === 1 && of('2026-11-15', { extra: blank, issues: nb.concat(nb.map(x => Object.assign({}, x))) }).k === 'done', 'D 번호 · 방 없는 예약 둘은 특이사항 둘이 있어야 정리됨');
  const T = DS.sum([{ k: 'ok', miss: [] }, { k: 'left', d: 'x', miss: [] }, { k: 'pre', miss: [] }]); ok(T.text === '3일 중 일치 1 · 고칠 날 1 · 대조 전 1' && T.kind === 'bad' && T.next.d === 'x' && DS.sum([{ k: 'ok', miss: [] }, { k: 'pre', miss: [] }]).kind === 'wait', 'D 월 한 줄 · 대조 전이 하나라도 있으면 끝난 것으로 보이지 않음');
}
// 재검수 ③(Ops 11기): 묶음은 있는데 칸이 0인 달 — 대조하지 않은 것을 「정상 완료」 · 「통과」로 보이지 않는다
{ const w = scr(), RE = w.OPS.Settle.recon; ['settle/daystate.js', 'settle/selfcheck.js'].forEach(f => { if (!w[f.includes('day') ? 'SettleDayState' : 'SettleSelfCheck']) { const g = vm.createContext({ console, window: w }); vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), g); } });
  const empty = (ms, keepDates) => ({ salt: SALT, parts: sync.parts.map(p => (ms.includes(p.payload.ym || p.ym) ? { ym: p.ym, bld: p.bld, payload: Object.assign({}, p.payload, { cells: [], nights: [], spans: [], book: null, dates: keepDates ? p.payload.dates : [] }) } : p)) });
  const N = '2026-11', a0 = RE.addPlatform; let only = null;
  RE.addPlatform = (b, n) => { const r = a0(b, n), e = RE.state().platformFilesData.slice(-1)[0]; if (only && e && e.rows) { e.rows = e.rows.filter(x => String(x.checkin).slice(0, 7) === only); } return r; };
  // 1) 그 달 줄뿐인 파일 + 그 달 칸 0(다른 달은 있음) → 판정하지 않음
  only = N; const has = PLATS.filter(n => n !== '익스피디아.xlsx');
  const r1 = w.SettleDaily.run(files(has), 0, empty(['2026-10', N])), r1b = w.SettleDaily.run(files(has), 0, empty(['2026-10', N], true)); only = null;
  ok([r1, r1b].every(r => !r.errors.length && r.status !== '정상 완료' && !r.problems.length), '③ 칸 0 묶음의 달 파일만 올리면 「정상 완료」도 거짓 불일치도 아님(' + r1.status + ' · ' + r1b.status + '): ' + (r1.outRange ? r1.outRange.text : '대조 ' + r1.nCompared + '건'));
  // 2) 일부 달만: 그 달 줄은 「대조 못 함」으로 세고 시트미기재로 만들지 않음, 나머지는 대조
  const r2 = w.SettleDaily.run(files(PLATS), 0, empty([N], true)), L = r2.lines, DS = w.SettleDayState;
  ok(L.n === L.ok + L.no && L.ok > 0 && L.no > 0 && r2.outRows.n === L.no && !r2.problems.some(p => p.status === '시트미기재' && p.date.slice(0, 7) === N), '③ 한 달만 칸 0 → 올린 ' + L.n + '줄 중 ' + L.ok + '줄 대조 · ' + L.no + '줄 못 함(' + r2.status + ', 불일치 ' + r2.problems.length + ')');
  const s2 = DS.of({ d: '2026-11-15', r: r2, bld: 'all', issues: [] }); ok(s2.k === 'pre' && /예약표 자료가 없어/.test(s2.why.join()), '③ 그 달 날짜는 「대조 전」: ' + s2.why.join());
  // 3) 모두 있으면 전부 대조 · 판정 그대로
  const r3 = w.SettleDaily.run(files(PLATS), 0, sync); ok(r3.lines.no === 0 && r3.lines.n === r3.lines.ok && r3.status === dS.status && r3.problems.length === dS.problems.length && r3.nCompared > 0, '③ 칸이 모두 있으면 ' + r3.lines.n + '줄 모두 대조 · 판정 그대로');
  // 4) 예약표 파일 방식: 예약표 기간 밖 파일 줄도 셈 · 그 날짜는 「예약 없음」이 아니라 「대조 전」
  let mv = 0; const wT = scr(), ET = wT.OPS.Settle.recon, t0 = ET.addPlatform; ET.addPlatform = (b, n) => { const r = t0(b, n), e = ET.state().platformFilesData.slice(-1)[0]; if (!mv && e && e.rows) { const x = e.rows.find(q => !q.cancelled && q.checkin); if (x) { x.checkin = '2027-02-10'; x.checkout = '2027-02-11'; mv = 1; } } return r; };
  const r4 = wT.SettleDaily.run(files([SHEET].concat(PLATS)), 0, null), s4 = DS.of({ d: '2027-02-10', r: r4, bld: 'all', issues: [] });
  ok(mv && r4.lines.out === 1 && r4.lines.no === 0 && r4.lines.days['2027-02-10'] === 1 && s4.k === 'pre', '③ 예약표 파일 기간 밖 1줄 → ' + r4.lines.out + '줄 범위 밖 · 그날 「' + s4.text + '」');
  // 4-2) 다른 달(연동이 다루지 않는 달) 줄만 섞이고 나머지가 모두 맞으면 「정상 완료」 그대로, 줄 수는 밝힘. 취소 줄은 원래 안 셈
  { const w2 = scr(), E2 = w2.OPS.Settle.recon, z0 = E2.addPlatform, good = new Set(); let odd = 0;
    r3.byDate && Object.entries(r3.byDate).forEach(([d, o]) => { if (!r3.problems.some(p => p.date === d) && (o['아고다'] || {}).n_ok) good.add(d); });
    E2.addPlatform = (b, n) => { const r = z0(b, n), e = E2.state().platformFilesData.slice(-1)[0]; if (e && e.rows) { const g = e.rows.filter(x => good.has(String(x.checkin).slice(0, 10))); if (g.length) { odd = 1; e.rows = g.concat(Object.assign({}, g[0], { resNo: '1899999999', resNoFull: '1899999999', checkin: '2027-08-01', checkout: '2027-08-02' })); } } return r; };
    const rr = w2.SettleDaily.run(files(['아고다.xlsx']), 0, sync);
    ok(odd && rr.lines.out === 1 && rr.lines.no === 0 && (rr.problems.length ? rr.status === '불일치 있음' : rr.status === '정상 완료') && /1줄은 범위 밖/.test(w2.SettleJudge.text(rr.lines)), '정상 파일에 다른 달 1줄이 섞여도 ' + rr.status + ' · ' + w2.SettleJudge.text(rr.lines) + ' · 불일치 ' + rr.problems.length); }
  // 5) 취소 줄뿐인 파일(대조할 예약 0건) → 확인 대기
  const wC = scr(), EC = wC.OPS.Settle.recon, c0 = EC.addPlatform; EC.addPlatform = (b, n) => { const r = c0(b, n), e = EC.state().platformFilesData.slice(-1)[0]; if (e && e.rows) e.rows = e.rows.slice(0, 0); return r; };
  const r5 = wC.SettleDaily.run(files(['아고다.xlsx']), 0, sync); ok(r5.status !== '정상 완료', '③ 대조한 예약 0건 → 「정상 완료」 아님(' + (r5.outRange ? '범위 밖' : r5.status) + ')');
  // 6) 월 정산: 칸 0인 달 · 예약 0건인 달 = 확인 대기, 플랫폼에만 있음으로 만들지 않음, 「통과」 글 없음
  w.SettleMonth.load(files(PLATS), empty([N], true)); const m = w.SettleMonth.month(N, 0); w.SettleMonth.load(files(PLATS), sync); const m0 = w.SettleMonth.month('2026-10', 0), mF = w.SettleMonth.month(N, 0);
  const cov = x => w.SettleSelfCheck.coverage({ items: [] }, { problems: x.problems.length, compared: x.nCmp, lack: x.lack.reduce((a, g) => a + g.n, 0) }, 0);
  ok(m.verdict !== 'ok' && m.status !== '정상 완료' && !m.problems.some(p => p.status === 'SHEET_MISS') && m.lack.some(g => g.kind === 'sheet') && !/통과$/.test(cov(m)), '③ 월: 칸 0인 달 → ' + m.status + ' · 자료 부족 ' + m.lack.reduce((a, g) => a + g.n, 0) + '건');
  // C15: 카드 합계 = 플랫폼 표 합계(대조 못 한 예약이 있어도), 못 한 예약은 하나씩 있고 이유가 있음, 그 플랫폼 줄은 「맞음」이 아님 · 일부만 대조 = 확인 대기(공통 판정)
  ok(r2.status === '확인 대기' && r2.nCompared > 0, 'C2 일부만 대조(불일치 0)도 「정상 완료」가 아니라 ' + r2.status);
  w.SettleMonth.load(files(PLATS), sync); const mD = w.SettleMonth.month('2026-12', 0), tot = (x, k) => x.channels.reduce((a, c) => a + c[k], 0);
  ok([m, mD].every(x => Math.abs(tot(x, 'sheet_total') - x.totals.sheet) < 1 && Math.abs(tot(x, 'platform_total') - x.totals.platform) < 1), 'C15 월 카드 금액 = 플랫폼 표 합계(자료 부족이 있는 달): ' + [m, mD].map(x => Math.round(x.totals.platform)).join(' · '));
  ok([m, mD].every(x => x.lacks.length === x.lack.reduce((a, g) => a + g.n, 0) && x.lacks.length && x.lacks.every(l => l.why && l.ch) && tot(x, 'n_lack') === x.lacks.length) && m.lack.filter(g => g.kind === 'sheet').every(g => g.amt > 0), 'C15 대조 못 한 예약 줄 = 묶음 수(' + m.lacks.length + ' · ' + mD.lacks.length + '), 이유 · 금액 있음');
  // 디자인 검수 ⑤: 예약표 파일 방식에서 파일 없는 플랫폼의 표 「예약표」 금액이 0원이 아님(연동 방식과 같음). 안내 금액은 엔진 기준(달을 넘는 병합 칸은 시작 달에 전부)이라 부킹은 표보다 100,000 큼
  { const wB = scr(); wB.SettleMonth.load(files([SHEET, '아고다.xlsx']), null); const mB = wB.SettleMonth.month(N, 0), SB = wB.SettleSheet.amounts(mB.book, N, 'all'), SS = wB.SettleSheet.amounts(sync.parts, N, 'all'), pick = (A, c) => (A.rows.find(x => x.ch === c) || {}).total;
    const nf = mB.lack.filter(g => g.kind === 'nofile' && g.amt > 0); ok(nf.length && nf.every(g => pick(SB, g.ch) > 0 && Math.abs(pick(SB, g.ch) - pick(SS, g.ch)) < 1) && Math.abs(SB.total - SS.total) < 1, '월(예약표 파일 방식): 파일 없는 플랫폼도 표에 예약표 금액이 있음 · 연동 방식과 월 합계 같음 — ' + nf.map(g => g.ch + ' 안내 ' + g.amt + ' / 표 ' + pick(SB, g.ch)).join(' · ')); }
  const LR = w.SettleLedger.rows({ x: { '아고다': { sheet: 1, platform: 1, n_all: 2, n_ok: 1, n_bad: 0, n_lack: 1 }, '야놀자': { sheet: 1, platform: 1, n_all: 1, n_ok: 1, n_bad: 0 } } }, ['x'], ['아고다', '야놀자']);
  ok(LR.find(x => x.ch === '아고다').state === 'lack' && LR.find(x => x.ch === '야놀자').state === 'ok' && !/맞음/.test(w.SettleLedger.html([LR.find(x => x.ch === '아고다')])), 'C15 대조 못 한 예약이 있는 플랫폼은 「맞음」이 아니라 「대조 못 함 n건」');
  const J = w.SettleJudge; ok(J.status({ n: 3, ok: 3, no: 0, problems: 0, compared: 3 }) === '정상 완료' && J.status({ n: 3, ok: 2, no: 1, problems: 0, compared: 2 }) === '확인 대기' && J.status({ n: 0, ok: 0, no: 0, problems: 0, compared: 0 }) === '확인 대기' && J.status({ n: 3, ok: 2, no: 1, problems: 1, compared: 2 }) === '불일치 있음', '공통 판정(settle/judge.js): 다 읽고 다 대조했을 때만 「정상 완료」');
  ok(m0.nCmp === 0 && m0.status === '확인 대기' && m0.verdict !== 'ok' && /대조 못 함/.test(cov(m0)), '③ 월: 대조한 예약 0건 → 확인 대기 · ' + cov(m0));
  ok(!mF.blank && mF.nCmp === mF.nRows && mF.problems.length > 0 && /불일치/.test(cov(mF)) && /통과$/.test(w.SettleSelfCheck.coverage({ items: [] }, { problems: 0, compared: 3, lack: 0 }, 0)), '③ 월: 칸이 있는 달은 판정 그대로(확인할 예약 ' + mF.problems.length + '건)');
}
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
