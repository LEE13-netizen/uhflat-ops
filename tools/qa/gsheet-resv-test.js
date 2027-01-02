// 예약표 연동(0045) 스크립트 해석 시험 — 대표 결정 91 = 나(메모는 구글 안 스크립트가 해석, 원문은 OPS로 안 보냄)
//   ① 파일 경로(SheetJS 통합 문서 → js/seocho-ct.js readStays)와 ② 연동 경로(Sheets API 응답 모양 → Code.gs resvParse_)가 같은 결과인가
//   ② 보내는 결과(JSON)에 메모 원문(카드 · 이메일 · 생년월일 등)이 없는가 · 예약자 정보는 [오늘, 오늘+7일]에 걸친 칸에만 붙는가
//   ③ 월 경계 빨간 테두리(bf/bl) · 숨긴 행 · 필터 표시를 파일 경로와 같은 뜻으로 읽는가
// 가짜 자료만. 실행: node gsheet-resv-test.js <저장소 뿌리> (xlsx가 있는 폴더에서, run-all 4-00)
const XLSX = require('xlsx'); global.XLSX = XLSX; global.window = global;
const fs = require('fs'), ROOT = process.argv[2];
require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js');
const CT = global.OPS.SeochoCT;
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };
const serial = d => (Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;
const addD = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// ---- Code.gs 불러오기(구글 · OPS 없이 해석 함수만) ----
const src = fs.readFileSync(ROOT + '/tools/gsheet-push/Code.gs', 'utf8');
const stub = { getProperty: () => null, setProperty: () => {} };
const GS = new Function('PropertiesService', 'CacheService', 'LockService', 'Utilities', 'ScriptApp', 'console', 'UrlFetchApp',
  src.replace(/^var XLSX = /m, 'var XLSX_GS = ').replace(/XLSX\.utils/g, 'XLSX_GS.utils') + '\nreturn { resvParse_: resvParse_, resvWb_: resvWb_, resvOver_: resvOver_, msgOk_: msgOk_ };')(
  { getScriptProperties: () => stub }, {}, {}, {}, {}, { log() {} }, {});

// ---- 가짜 예약표: 4행 = 날짜, 3행 = 동 · 호수 · 객실명, A~K 머리 칸, L부터 날짜(11/1 ~ 12/31) ----
const T = '2026-12-09', D0 = '2026-11-01', ND = 61, C0 = 11;
const SECRET = ['4111 1111 1111 1111', 'fake.guest@example.com', '1990-01-02', '카드 만료 12/29'];
const memo = (o) => [o.ch || '아고다', '투숙객 이름: ' + o.name, '예약번호: ' + o.res, '휴대폰 ' + o.ph, ...SECRET].join('\n');
function build(title, rooms) {
  const ws = {}, merges = [], put = (r, c, v, cm) => { const a = XLSX.utils.encode_cell({ r, c }); ws[a] = typeof v === 'number' ? { t: 'n', v } : { t: 's', v }; if (cm) ws[a].c = [{ a: 'x', t: cm }]; };
  put(2, 0, '동'); put(2, 1, '호수'); put(2, 2, '객실명'); put(2, 3, '비밀번호');
  for (let k = 0; k < ND; k++) put(3, C0 + k, serial(addD(D0, k)));
  rooms.forEach((rm, i) => {
    const r = 4 + i; put(r, 0, rm.dong); put(r, 1, String(rm.no)); put(r, 2, rm.type); put(r, 3, '7391#');
    (rm.stays || []).forEach(s => {
      const c = C0 + Math.round((Date.parse(s.s) - Date.parse(D0)) / 864e5), n = s.n;
      put(r, c, s.txt || s.amt || 100000, s.txt ? undefined : memo(s));
      if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } });
    });
  });
  merges.push({ s: { r: 4, c: 2 }, e: { r: 5, c: 2 } });   // 객실명 세로 합침(타입)
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 4 + rooms.length, c: C0 + ND - 1 } }); ws['!merges'] = merges;
  return ws;
}
const main = [
  { dong: 'A', no: 201, type: '1B', stays: [{ s: '2026-12-05', n: 7, name: '김가짜', res: 'AG1001', ph: '010-1111-2222' }] },               // 오늘 묵음
  { dong: 'A', no: 202, stays: [{ s: '2026-11-25', n: 6, name: 'Fake Lee', res: 'BK2002', ph: '010-3333-4444', ch: '부킹' }, { s: '2026-12-01', n: 10, name: 'Fake Lee', res: 'BK2002', ph: '010-3333-4444', ch: '부킹' }] },   // 월 나뉜 연박
  { dong: 'A', no: 203, stays: [{ s: '2026-12-14', n: 2, name: '박가짜', res: 'YN3003', ph: '010-5555-6666', ch: '야놀자' }] },              // 7일 안
  { dong: 'B', no: 204, stays: [{ s: '2026-12-25', n: 2, name: '최가짜', res: 'TR4004', ph: '010-7777-8888', ch: '트립' }] },               // 7일 밖 → 예약자 정보 없음
  { dong: 'B', no: 205, stays: [{ s: '2026-12-08', n: 3, txt: 'UHC' }] },
  { dong: 'B', no: 206, stays: [{ s: '2026-11-03', n: 4, name: '정가짜', res: 'AG5005', ph: '010-9999-0000' }] }];
const annex = [{ dong: '', no: 1002, type: 'Studio', stays: [{ s: '2026-12-09', n: 1, name: 'Fake Kim', res: 'AB6006', ph: '010-1212-3434', ch: '에어비앤비' }] }];
const wb = { SheetNames: ['2026(본관)', '2026(신관)'], Sheets: { '2026(본관)': build('2026(본관)', main), '2026(신관)': build('2026(신관)', annex) } };

// ---- SheetJS 칸 → Sheets API 응답 모양(머리 칸 A~K · 날짜 칸 두 덩어리로 나눔 = 실제로 범위 두 개를 묶어 받는 모양) ----
function api(opt) {
  opt = opt || {};
  return { sheets: wb.SheetNames.map(t => {
    const ws = wb.Sheets[t], R = XLSX.utils.decode_range(ws['!ref']);
    const blk = (c1, c2) => {
      const rowData = [];
      for (let r = 0; r <= R.e.r; r++) {
        const values = [];
        for (let c = c1; c <= c2; c++) {
          const x = ws[XLSX.utils.encode_cell({ r, c })], v = {};
          if (x) { v.effectiveValue = x.t === 'n' ? { numberValue: x.v } : { stringValue: x.v }; if (x.c) v.note = x.c.map(k => k.t).join('\n'); }
          const bd = (opt.borders || {})[t + '|' + r + '|' + c]; if (bd) v.userEnteredFormat = { borders: bd };
          values.push(v);
        }
        rowData.push({ values });
      }
      return { startRow: 0, startColumn: c1, rowData, rowMetadata: rowData.map((_, r) => ((opt.hidden || {})[t] || []).includes(r) ? { hiddenByUser: true } : {}) };
    };
    return { properties: { title: t }, merges: ws['!merges'].map(m => ({ startRowIndex: m.s.r, endRowIndex: m.e.r + 1, startColumnIndex: m.s.c, endColumnIndex: m.e.c + 1 })),
      basicFilter: (opt.filter || {})[t], data: [blk(0, 10), blk(11, R.e.c)] };
  }) };
}
const strip = st => JSON.parse(JSON.stringify(st, (k, v) => (k === 'g' || k === 'bf' || k === 'bl' || k === 'borders') ? undefined : v));

// ① 같은 결과
const fileStays = CT.readStays(wb), out = GS.resvParse_(api(), T, 7, false);
ok(JSON.stringify(strip(out.stays)) === JSON.stringify(strip(fileStays)), '같은 결과: 연동 경로(API 응답 → 스크립트 사본) = 파일 경로(readStays) — 객실 · 칸 · 채널 · 지문 · 날짜 · 줄 번호');
ok(Object.keys(fileStays.main.rooms).length === 6 && fileStays.main.rooms['202'].cells['2026-12-01'].ch === '부킹', '가짜 예약표가 실제로 읽힘(객실 6 · 채널)');

// ② 예약자 정보 범위 · 메모 원문 없음
const gOf = (b, no) => Object.values(out.stays[b].rooms[no].cells).filter(c => c.g).map(c => { const g = Object.assign({}, c.g); delete g.msg; return g; });   // 0062 msg는 아래에서 따로
const want = (b, no) => { const R = fileStays[b].rooms[no]; return Object.values(R.cells).filter(c => !c.txt && c._cm).filter(c => { const ci = CT.stayStart(R, c), co = addD(CT.stayEnd(R, c), 1); return !(co < T || ci > addD(T, 7)); }).map(c => CT.guestOf(c._cm)); };
ok(['201', '202', '203', '204', '205', '206'].every(no => JSON.stringify(gOf('main', no)) === JSON.stringify(want('main', no))) && JSON.stringify(gOf('annex', '1002')) === JSON.stringify(want('annex', '1002')), '예약자 정보: 파일 올리기 guestOf와 같은 값 · 같은 칸');
ok(Object.values(out.stays.main.rooms).concat(Object.values(out.stays.annex.rooms)).every(R => Object.values(R.cells).filter(c => c.g).every(c => 'msg' in c.g && (c.g.msg === null || GS.msgOk_(c.g.msg.id, c.g.msg.kind)))), '0062: 연동 예약자 정보에 msg 칸이 늘 있음(없음 = null, 있으면 규칙에 맞는 아이디만)');
ok(gOf('main', '204').length === 0 && gOf('main', '206').length === 0 && gOf('main', '205').length === 0 && gOf('main', '201')[0].phones[0] === '01011112222' && gOf('main', '202').length === 2, '예약자 정보는 [오늘, +7일]에 걸친 예약 칸만(먼 예약 · 지난 예약 · 표기 칸 없음, 월 나뉜 연박은 두 칸 모두)');
const sent = JSON.stringify(out);
ok(SECRET.every(x => !sent.includes(x)) && !/투숙객 이름|예약번호:|휴대폰 /.test(sent) && !sent.includes('7391#'), '보내는 결과에 메모 원문 없음(카드 · 이메일 · 생년월일 · 메모 글) · 비밀번호 칸 값 없음');

// ③ 월 경계 테두리 · 숨긴 행 · 필터
const red = { style: 'SOLID', colorStyle: { rgbColor: { red: 1 } } }, blk = { style: 'SOLID', color: {} };
const ci = C0 + 30, last = C0 + 29;   // 12/1 칸 · 11/30 칸
const o2 = GS.resvParse_(api({ borders: { ['2026(본관)|5|' + last]: { top: red, bottom: red }, ['2026(본관)|5|' + ci]: { top: red, bottom: blk } }, hidden: { '2026(본관)': [9] }, filter: { '2026(신관)': { filterSpecs: [{ columnIndex: 2 }] } } }), T, 7, true);
const c30 = o2.stays.main.rooms['202'].cells['2026-11-25'], c01 = o2.stays.main.rooms['202'].cells['2026-12-01'];
ok(c30.bl === 'R' && c01.bf === 'r' && o2.stays.main.borders === true && o2.stays.annex.borders !== true, '월 경계 테두리: 말일 칸 뒤 = R(위아래 빨강) · 1일 칸 앞 = r(한쪽) — readMonthBorders와 같은 표시');
ok(JSON.stringify(o2.hid['2026(본관)']) === '{"rows":[10],"filter":false}' && o2.hid['2026(신관)'].filter === true, '숨긴 행: 1부터 센 줄 번호(파일 경로 hiddenSheets와 같음) · 필터 켜짐 표시');
const o3 = GS.resvParse_(api(), T, 7, false);
ok(o3.stays.main.borders === undefined && c30 && o3.stays.main.rooms['202'].cells['2026-11-25'].bl === undefined, '테두리를 받지 않은 실행은 bf/bl을 비워 둠(알 수 없음 = 파일 경로에서 못 읽은 것과 같음)');

// ④ 서버 계산(resv-sync-core): 스크립트 결과 → JSON(보내기) → 검사 → 파일 올리기와 같은 계산
const CORE = require(ROOT + '/supabase/functions/_shared/resv-sync-core.js'), RM = global.OPS.Rooms;
const NOW = Date.parse(T + 'T03:00:00Z');   // 서울 12시
const prop = { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: { 'main-201': { b: 'main', no: '201' } } };
const wire = JSON.parse(JSON.stringify(GS.resvParse_(api(), T, 7, false)));
if (process.env.GSHEET_RESV_FIXTURE_OUT) fs.writeFileSync(process.env.GSHEET_RESV_FIXTURE_OUT, JSON.stringify({ T, wire }));   // 서버 함수 연습 실행(gsheet-resv-fn-smoke.ts)용 가짜 응답
const cs = CORE.clean(wire.stays), ch = CORE.cleanHid(wire.hid);
const res = CORE.compute({ stays: cs, hid: ch, nowMs: NOW, prop, days: {}, busy: [], file: { id: 'F', name: '01. 2026 가짜 예약표' }, ROOMS: RM, CT });
const fb = CT.readStays(wb); RM.hiddenFrom(ch, fb);   // 파일 경로(예약표만 올린 경우)
const bmF = RM.bmapOf(prop), lm0 = { main: {}, annex: {} };
ok(JSON.stringify(res.apply.days[T]) === JSON.stringify(RM.dayFrom(fb, T, lm0, bmF, {}, {})) && JSON.stringify(res.apply.days[addD(T, 1)]) === JSON.stringify(RM.dayFrom(fb, addD(T, 1), lm0, bmF, {}, {})), '서버 계산: 오늘 · 내일 객실 상태 = 파일 올리기 dayFrom');
ok(JSON.stringify(res.apply.stayIndex.rooms) === JSON.stringify(RM.spansFrom(fb, bmF, addD(T, -30), addD(T, 90))), '서버 계산: 투숙 기간 = 파일 올리기 spansFrom');
const noMsg = rows => rows.map(r => { const o = Object.assign({}, r); delete o.msg; return o; });   // 0062: 연동 경로만 msg 칸(없음 = null)을 보냄
ok(JSON.stringify(noMsg(res.guests)) === JSON.stringify(RM.guestRows(fb, bmF, T, addD(T, 7))) && res.guests.length === 4 && res.guests.every(g => 'msg' in g) && RM.guestRows(fb, bmF, T, addD(T, 7)).every(g => !('msg' in g)), '서버 계산: 예약자 정보 = 파일 올리기 guestRows(메모 원문 대신 스크립트 결과로) · 메신저 칸(msg)은 연동 경로에만');
// ---- 0062 메신저 아이디(결정 211 · 210) ----
{ const ids = [['fakeline01', '라인', true], ['wa.fake_2', '왓츠앱', true], ['ab', '라인', true], ['a12345678', '카톡', false], ['x1234567', '위챗', true], ['9fake', '라인', true], ['fake id', '라인', true], ['477', '위챗', true], ['안내 완료', '카톡', false], ['fakeid', '텔레그램', false], ['fakeid', '', false], ['f'.repeat(31), '라인', false]];
  const same = ids.every(([v, k, want]) => GS.msgOk_(v, k) === want && CORE.msgOk({ id: v, kind: k }) === want);
  ok(same, '메신저 아이디 규칙: Code.gs msgOk_ = 서버 msgOk(숫자 8자리 이어지면 거절 = 전화 · 카드 꼴, 종류 넷 — 전체 표는 tables/msgid-table) — ' + ids.map(x => x[0].slice(0, 10) + ':' + GS.msgOk_(x[0], x[1])).join(' '));
  const W = (msg) => ({ main: { rooms: { '701': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-13', ch: '아고다', g: Object.assign({ name: '가짜', resNo: 'AG10001', phones: [] }, msg === undefined ? {} : { msg }) } } } } } });
  const c1 = CORE.clean(W({ id: 'fakeline01', kind: '라인' })).main.rooms['701'].cells['2026-12-12'].g.msg, c2 = CORE.clean(W({ id: 'a12345678', kind: '라인' })).main.rooms['701'].cells['2026-12-12'].g.msg,
        c3 = CORE.clean(W(null)).main.rooms['701'].cells['2026-12-12'].g.msg, c4 = CORE.clean(W(undefined)).main.rooms['701'].cells['2026-12-12'].g;
  ok(c1 && c1.id === 'fakeline01' && c1.kind === '라인' && c2 === null && c3 === null && !('msg' in c4), '서버 검사: 맞는 아이디는 그대로 · 전화 꼴(숫자 8자리)은 버림(null, 결과 전체는 받음) · null은 null · 안 보내면 칸 없음');
  let thrown = null; try { CORE.clean(W({ id: 'fakeline01', kind: '라인', memo: 'x' })); } catch (e) { thrown = e; }
  ok(!thrown && CORE.clean(W({ id: 'fakeline01', kind: '라인', memo: 'x' })).main.rooms['701'].cells['2026-12-12'].g.msg === null, '서버 검사: 아이디 · 종류 말고 다른 칸이 붙으면 버림(메모 글이 섞여 오지 않게)');
  const g1 = RM.guestRows(CORE.clean(W({ id: 'fakeline01', kind: '라인' })), null, '2026-12-11', '2026-12-14'), g0 = RM.guestRows(CORE.clean(W(null)), null, '2026-12-11', '2026-12-14');
  ok(g1[0].msg && g1[0].msg.id === 'fakeline01' && g0[0].msg === null && 'msg' in g0[0], '손님 줄: 아이디가 있으면 msg { id, kind }, 예약표에서 사라지면 msg = null(서버가 그 칸을 비움)');
  const fk2 = CORE.fakeGuests(g1.concat(g0));
  ok(fk2[0].msg && /^testid\d{4}$/.test(fk2[0].msg.id) && fk2[0].msg.kind === '라인' && fk2[1].msg === null && !JSON.stringify(fk2).includes('fakeline01'), '시험 환경: 메신저 아이디도 가짜 값(종류만 그대로) · null은 null');
  const mi = CT.msgOf('아고다 - 시험\n라인 ID: fakeline01\n010-1234-5678', '701'); ok(mi && mi.id === 'fakeline01' && mi.kind === '라인', 'Code.gs: 메모에서 고른 아이디 · 종류(msgOf)'); }
// 638: 예약표 → 스크립트 → 보낼 값까지 한 번에(대표 예시 「위챗 477」). 메모 원문은 여전히 안 나감
{ const keep = JSON.stringify(wb.Sheets[wb.SheetNames[0]]), ws = wb.Sheets[wb.SheetNames[0]], a = Object.keys(ws).find(k => ws[k] && ws[k].c && /휴대폰/.test(ws[k].c[0].t)); let hit = 0;
  Object.keys(ws).forEach(k => { if (ws[k] && ws[k].c) ws[k].c[0].t = '위챗 477\n비밀글 가나다\n아고다 - 직원갑\n투숙객 이름: 가짜 손님'; });
  const r = JSON.parse(JSON.stringify(GS.resvParse_(api(), T, 7, false))); Object.values(r.stays).forEach(S => Object.values(S.rooms).forEach(R => Object.values(R.cells).forEach(c => { if (c.g && c.g.msg && c.g.msg.id === '477' && c.g.msg.kind === '위챗') hit++; })));
  ok(a && hit > 0 && !/비밀글/.test(JSON.stringify(r)), '638: 메모 「위챗 477」 → 보내는 값 { 477, 위챗 } ' + hit + '칸 · 메모 글은 안 나감'); wb.Sheets[wb.SheetNames[0]] = JSON.parse(keep); }
{ const S = { main: { rooms: { '701': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-12', ch: '아고다', g: { name: '가짜', resNo: 'AG10001', phones: ['+442079460958'] } } } } } } };
  const gr = RM.guestRows(S, null, '2026-12-11', '2026-12-14');
  ok(gr.length === 1 && gr[0].platform === '아고다' && gr[0].phones[0] === '+442079460958', '손님 줄에 플랫폼(예약표 채널) · 해외 번호가 들어감(2026-12-12, 0050 칸): ' + JSON.stringify(gr.map(x => x.platform))); }
{ const S = { main: { rooms: { '701': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-13', ch: '아고다', g: { name: '가짜', resNo: 'AG10001', phones: [] } } } },
    '702': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-12', ch: '부킹' } } }, '703': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-12', txt: '공사' } } },
    '704': { cells: { '2026-12-01': { s: '2026-12-01', e: '2026-12-05', ch: '부킹' } } } } } };
  const sk = RM.stayKeys(S, null, '2026-12-11', '2026-12-14').map(k => k.join('|')).sort();
  ok(JSON.stringify(sk) === JSON.stringify(['main-701|2026-12-12', 'main-702|2026-12-12']), '238 stayKeys: 손님 정보 없는 숙박 칸도 넣고(702), 글 칸(공사) · 범위 밖은 뺌 — ' + sk.join(','));
  ok(JSON.stringify(res.seen.keys.map(k => k.join('|')).sort()) === JSON.stringify(RM.stayKeys(fb, bmF, T, addD(T, 7)).map(k => k.join('|')).sort()) && res.seen.from === T && res.seen.to === addD(T, 7)
     && res.guests.every(g => res.seen.keys.some(k => k[0] === g.room && k[1] === g.ci)), '238 서버 계산: p_seen = 파일 경로 stayKeys(같은 방 번호 · 범위), 손님 줄 전부 포함'); }
ok(Object.keys(res.apply.property.rooms).length === 7 && res.added === 6 && res.apply.property.src.reservation.file === '구글 연동' && res.apply.hold === false, '객실 목록: 기존 + 예약표 호수(줄이지 않음) · 첫 반영은 대기 없음');
const fk = CORE.fakeGuests(res.guests);
ok(fk.every(r => !/가짜|Fake/.test(r.name || '') && (!r.resNo || /^TEST/.test(r.resNo)) && (r.phones || []).every(n => /^0100000/.test(n))), '시험 환경: 예약자 정보는 가짜 값으로만');
// ④-2 대표 결정 475 = 가(2026-12-23): 예약표 Miss = 그날 밤 빈방. 오늘 T = 12/9, 어젯밤 = 12/8
{
  const M = require(ROOT + '/js/clean-make-core.js'), mk = x => Object.assign({ name: '가짜', ph: '010-1111-2222' }, x);
  const G1 = mk({ s: '2026-12-05', n: 3, res: '700100201' });   // 12/8 퇴실
  const rm = [
    { dong: 'A', no: 313, stays: [G1, { s: '2026-12-08', n: 1, txt: 'Miss' }, mk({ s: '2026-12-09', n: 2, res: '700100202', ch: '부킹' })] },                                    // ① 퇴실 다음 밤 Miss, 오늘 입실
    { dong: 'A', no: 311, stays: [G1, { s: '2026-12-08', n: 1, txt: 'miss' }, mk({ s: '2026-12-09', n: 2, res: '700100203', ch: '연장 아고다' })] },                          // ② 바로 뒤 "연장" 칸
    { dong: 'A', no: 312, stays: [mk({ s: '2026-12-04', n: 3, res: '700100204' }), { s: '2026-12-07', n: 2, txt: 'Miss' }, mk({ s: '2026-12-09', n: 1, res: '700100205' })] },   // ③ 이틀(한 칸으로 합침)
    { dong: 'A', no: 314, stays: [mk({ s: '2026-12-04', n: 3, res: '700100206' }), { s: '2026-12-07', n: 1, txt: 'Miss' }, { s: '2026-12-08', n: 1, txt: 'Miss' }, mk({ s: '2026-12-09', n: 1, res: '700100207' })] },   // ③ 이틀(칸 둘)
    { dong: 'A', no: 315, stays: [mk({ s: '2026-12-05', n: 3, res: '700100208' }), { s: '2026-12-08', n: 1, txt: 'Miss' }, mk({ s: '2026-12-09', n: 2, res: '700100208' })] },   // ④ 앞뒤 같은 예약번호
    { dong: 'A', no: 316, stays: [mk({ s: '2026-12-06', n: 3, res: '700100209' }), { s: '2026-12-09', n: 1, txt: 'Miss' }] },                                                       // ⑤ 오늘 퇴실 · 오늘 밤 Miss
    { dong: 'A', no: 317, stays: [G1, { s: '2026-12-08', n: 2, txt: 'Miss' }] },                                                                                                  // ⑤ 어젯밤 · 오늘 밤 Miss
    { dong: 'A', no: 318, stays: [{ s: '2026-12-08', n: 3, txt: 'UHC' }] }, { dong: 'A', no: 319, stays: [{ s: '2026-12-08', n: 3, txt: 'VIP' }] },                                  // ⑥ 다른 표기
    { dong: 'A', no: 320, stays: [mk({ s: '2026-11-28', n: 2, res: '700100210' }), { s: '2026-11-30', n: 1, txt: 'Miss' }, mk({ s: '2026-12-01', n: 12, res: '700100211' })] }];     // 월말 밤 Miss + 1일 시작(월 나뉨으로 이어 붙이던 꼴)
  const keepS = wb.Sheets['2026(본관)']; wb.Sheets['2026(본관)'] = build('2026(본관)', rm);
  const wire2 = JSON.parse(JSON.stringify(GS.resvParse_(api(), T, 7, false))), pr = { buildings: prop.buildings, rooms: {} };
  const run = stays => CORE.compute({ stays, hid: {}, nowMs: NOW, prop: pr, days: {}, busy: [], file: {}, ROOMS: RM, CT });
  const r = run(CORE.clean(wire2.stays)), D = r.apply.days[T], D1 = r.apply.days[addD(T, 1)], st = n => D['main-' + n].stay + '/' + D['main-' + n].clean, g = n => r.guests.filter(x => x.room === 'main-' + n).map(x => x.ci + '~' + x.out).join();
  const key = n => r.seen.keys.filter(k => k[0] === 'main-' + n).map(k => k[1]).join(), sp = n => JSON.stringify(r.apply.stayIndex.rooms['main-' + n]);
  ok(st(313) === '입실/' && !D['main-313'].flags.length && g(313) === '2026-12-09~2026-12-11' && sp(313) === '[["2026-12-05","2026-12-08"],["2026-12-09","2026-12-11"]]', '475 ① 퇴실 다음 밤 Miss → 오늘 입실만(퇴실·입실 아님) · 투숙 기간에 Miss 밤 없음 — ' + st(313) + ' ' + sp(313));
  const rr = M.readyRooms(D, { 'main-313': '객실청소', 'main-314': '준비완료' }, {}).rooms;
  ok(rr['main-313'].clean === '준비완료' && rr['main-314'].clean === '준비완료' && !rr['main-312'].clean, '475 ① 어제 객실청소 · 준비완료였으면 청소표 「준비완료」, ③ 어제 표에 없던 방은 넣지 않음');
  ok(st(311) === '입실/' && g(311) === '2026-12-09~2026-12-11' && key(311) === '2026-12-09' && D['main-311'].day === undefined, '475 ② Miss 뒤 "연장" 칸 → 오늘 입실, 연박 아님 · 손님 입실일이 하루 당겨지지 않음 — ' + g(311));
  ok(st(312) === '입실/' && st(314) === '입실/' && g(312) === '2026-12-09~2026-12-10' && g(314) === '2026-12-09~2026-12-10', '475 ③ 이틀 이어진 Miss(합친 칸 · 따로 적은 칸) → 오늘 입실만');
  ok(D['main-315'].flags.some(f => /Miss/.test(f)) && D['main-315'].stay !== '입실', '475 ④ 앞뒤가 같은 예약번호 = 묵는 중간 → 빈방으로 지우지 않고 "실제 투숙 · 빈방 확인" 표시 — ' + D['main-315'].flags.join(' / '));
  ok(st(316) === '퇴실/객실청소' && st(317) === '공실/' && D1['main-316'].stay === '공실' && D1['main-317'].stay === '공실', '475 ⑤ 오늘 밤 Miss = 공실(오늘 퇴실 방은 퇴실) · 다음 날도 퇴실 청소가 또 생기지 않음');
  ok(st(318) === '연박/전체재실' && D['main-319'].stay === '연박' && /VIP/.test(D['main-319'].flags.join()), '475 ⑥ UHC(매일 전체재실) · VIP 표기는 그대로');
  ok(D['main-320'].stay === '연박' && D['main-320'].day === 8 && g(320) === '2026-12-01~2026-12-13', '475 월말 밤 Miss 뒤 1일 시작 예약 → 입실일 12/1 그대로(월 나뉨으로 이어 붙이지 않음)');
  const bare = CORE.clean(wire2.stays), RM0 = Object.assign({}, RM, { dropMiss() {} }), o0 = CORE.compute({ stays: bare, hid: {}, nowMs: NOW, prop: pr, days: {}, busy: [], file: {}, ROOMS: RM0, CT }).apply.days[T];
  ok(o0['main-313'].stay === '퇴실·입실' && o0['main-311'].stay === '연박', '475 고치기 전에는 313 = 퇴실·입실 · 311 = 연박이었음(이 시험이 그 차이를 봄)');
  const f2 = CT.readStays(wb), n1 = RM.dropMiss(f2), s1 = JSON.stringify(f2), n2 = RM.dropMiss(f2);
  ok(n1.main.drop === 8 && n1.main.keep === 1 && n2.main.drop === 0 && JSON.stringify(f2) === s1 && JSON.stringify(RM.dayFrom(f2, T, lm0, bmF, {}, {})) === JSON.stringify(D), '475 파일 올리기(readStays → dropMiss) = 연동 서버 결과 · 두 번 불러도 같음 — 지움 ' + n1.main.drop + ' · 남김 ' + n1.main.keep);
  ok(/await need\("jszip"\); hidden = [^\n]*\n\s*this\.dropMiss\(stays\)/.test(fs.readFileSync(ROOT + '/js/rooms.js', 'utf8')), '475 파일 읽기(readFile)가 dropMiss를 부름');
  const y = { main: { rooms: { '1': { cells: { '2026-12-31': { s: '2026-12-31', e: '2026-12-31', txt: 'Miss' }, '2027-01-01': { s: '2027-01-01', e: '2027-01-03', txt: '', ch: '' } } }, '2': { cells: { '2026-12-31': { s: '2026-12-31', e: '2026-12-31', txt: 'Miss Kim' }, a: { s: '2027-01-01', e: '2027-01-01', txt: 'Missing' } } } } } };
  RM.dropMiss(y); ok(Object.keys(y.main.rooms['1'].cells).join() === '2027-01-01' && CT.stayStart(y.main.rooms['1'], y.main.rooms['1'].cells['2027-01-01']) === '2027-01-01' && Object.keys(y.main.rooms['2'].cells).length === 2, '475 해를 넘는 밤(12/31 Miss)도 같음 · "Miss Kim" · "Missing"은 지우지 않음');
  wb.Sheets['2026(본관)'] = keepS;
}
// 큰 변화(ERR-029): 지금 재실 10실인데 새 결과에 없으면 대기
const cur = {}; for (let i = 0; i < 10; i++) cur['main-9' + String(i).padStart(2, '0')] = { stay: '연박' };
const r2 = CORE.compute({ stays: CORE.clean(wire.stays), hid: ch, nowMs: NOW, prop, days: { [T]: { rooms: cur } }, busy: [], file: {}, ROOMS: RM, CT });
ok(r2.apply.hold === true && r2.apply.diff.before.stay === 10 && typeof r2.apply.diff.lost === 'number' && !JSON.stringify(r2.apply.diff).includes('main-'), '큰 변화: 대기(hold) · 숫자만(객실 id 없음)');
// 검사: 메모가 섞일 수 있는 모양은 거절
const bad = (f, m) => { let e = null; try { f(); } catch (x) { e = x; } ok(e && e.code === 'shape', m); };
const w2 = JSON.parse(JSON.stringify(wire)); w2.stays.main.rooms['201'].cells['2026-12-05'].memo = '투숙객 이름: 김가짜';
bad(() => CORE.clean(w2.stays), '검사: 모르는 칸(memo 등)이 있으면 거절');
const w3 = JSON.parse(JSON.stringify(wire)); w3.stays.main.rooms['201'].cells['2026-12-05'].ch = 'x'.repeat(200);
bad(() => CORE.clean(w3.stays), '검사: 긴 글(메모 원문일 수 있음)은 거절');
{ let e3 = null; try { CORE.clean(w3.stays); } catch (x) { e3 = x; } ok(e3 && /칸 값 모양 ch 길이$/.test(e3.message) && !/xxx/.test(e3.message), '거절 글: 어느 칸(ch) · 길이/형식만 — 값은 넣지 않음'); }
const w4 = JSON.parse(JSON.stringify(wire)); w4.stays.main.rooms['201'].cells['2026-12-05'].g.phones = ['4111111111111111'];
bad(() => CORE.clean(w4.stays), '검사: 연락처 모양이 아니면 거절(카드 번호 등)');
{ const w5 = JSON.parse(JSON.stringify(wire)); w5.stays.main.rooms['201'].cells['2026-12-05'].g.phones = ['01012345678', '+442079460958'];
  ok(CORE.clean(w5.stays).main.rooms['201'].cells['2026-12-05'].g.phones.join('|') === '01012345678|+442079460958', '검사(2026-12-12): 국내 휴대폰 + "+국가번호" 해외 번호는 받음(DB 칸 0028과 같은 꼴)');
  const w6 = JSON.parse(JSON.stringify(wire)); w6.stays.main.rooms['201'].cells['2026-12-05'].g.phones = ['+4111111111111111'];
  bad(() => CORE.clean(w6.stays), '검사: + 를 붙인 카드번호 꼴 · 15자리 넘음은 거절');
  const w7 = JSON.parse(JSON.stringify(wire)); w7.stays.main.rooms['201'].cells['2026-12-05'].g.phones = ['442079460958'];
  bad(() => CORE.clean(w7.stays), '검사: + 없는 해외 숫자는 거절(스크립트가 + 를 붙여 보냄)'); }
// 파일 고르기
const pf = CORE.pickFile([{ id: 'a', name: '01. 2026 [가짜] 예약표' }, { id: 'b', name: '01. 2026 [가짜] 예약표 사본' }, { id: 'c', name: '01. 2025 [가짜] 예약표' }], NOW);
ok(pf.ok && pf.file.id === 'a' && CORE.pickFile([{ id: 'a', name: '01. 2026 가 예약표' }, { id: 'd', name: '02. 2026 나 예약표' }], NOW).code === 'dup' && CORE.pickFile([], NOW).code === 'nofile', '파일 고르기: 올해 · 사본 제외 · 둘이면 멈춤');

// ⑤ 카드번호 꼴(대표 질문 "카드번호 안 가져오지?"): 메모에 카드번호 · 유효기간 · CVC가 섞여도 예약번호 · 연락처로 나오지 않음, 휴대폰은 그대로
const cardMemos = ['예약번호: 4111-1111-1111-1111\n휴대폰 010-1234-5678\n유효기간 12/29 CVC 123', 'booking number\t4111111111111111\nCVC: 737', '예약번호\n5500 0000 0000 0004\n연락처 010 9876 5432', '카드 1234 010 1234 5678', 'Amex 3782 822463 10005\n예약번호: AG12345'];
const cg = cardMemos.map(m => CT.guestOf(m));
ok(cg.every(g => !/4111|5500|3782|737|12\/29/.test(JSON.stringify(g))) && cg[0].phones[0] === '01012345678' && cg[2].phones[0] === '01098765432' && cg[3].phones.length === 0 && cg[4].resNo === 'AG12345' && cg[0].resNo === '' && cg[1].resNo === '',
  '카드번호 꼴 · 유효기간 · CVC는 예약번호 · 연락처에 안 나옴 · 휴대폰과 일반 예약번호는 그대로: ' + JSON.stringify(cg));
ok(CT.guestOf('예약번호: 72012345678901\n010-1111-2222').resNo === '72012345678901', '13~14자리 일반 예약번호(Luhn 아님)는 그대로');
// 2026-12-16(diagMemos "#4 #4 #4 #4" 꼴): 4자리씩 띄어 쓴 카드번호 꼴이 예약번호 모양(여기어때 · 야놀자 날짜형)과 겹쳐도 연락처 · 청소표 연락처 칸에 안 나옴. 가짜 숫자
{ const fakes = ['2612 152345 67890', '2612 1534 5678 9012', '2612-1534-5678-9012'];
  const cs = fakes.map(f => CT.contactOf('연락처: ' + f)), gs = fakes.map(f => CT.guestOf('연락처: ' + f + '\n예약 번호\n123456789'));
  ok(cs.every(c => !c.phones.length && !c.cell) && gs.every(g => !g.phones.length && g.resNo === '123456789'), '4자리씩 띄어 쓴 카드번호 꼴은 예약번호 모양과 겹쳐도 연락처 · 청소표 연락처 칸에 안 나옴: ' + JSON.stringify(cs.map(c => c.cell)));
  ok(CT.contactOf('예약번호: 2612152345678901 연락처 010-1234-5678').phones[0] === '010-1234-5678', '띄어 쓰지 않은 날짜형 예약번호 옆 휴대폰은 그대로'); }
// 388(2026-12-21): 예약번호 꼴이 틀려도 결과 전체는 받고 그 칸 예약번호만 비움 · 버린 건수만 셈
{ const bads = ['AB_12345', 'AB/12345', 'AB.12345', '예약123456', 'AB1', 'AB 12345', 'x'.repeat(41)];
  bads.forEach(v => { const w = JSON.parse(JSON.stringify(wire)), cc = w.stays.main.rooms['201'].cells['2026-12-05']; cc.g.resNo = v;
    const keep = JSON.stringify(cc.g.phones), nm = cc.g.name, d = { resNo: 0 }; let e = null, out = null;
    try { out = CORE.clean(w.stays, d); } catch (x) { e = x; }
    const g = out && out.main.rooms['201'].cells['2026-12-05'].g;
    ok(!e && g && g.resNo === '' && g.name === (nm || '') && JSON.stringify(g.phones) === keep && d.resNo === 1 && Object.keys(out.main.rooms).length === Object.keys(wire.stays.main.rooms).length,
      '388 서버 검사: 꼴이 틀린 예약번호(길이 ' + v.length + ')는 그 칸만 비우고 결과 전체 · 이름 · 연락처 · 다른 방은 그대로, 버린 건수 1'); });
  const w = JSON.parse(JSON.stringify(wire)), d = { resNo: 0 }, out = CORE.clean(w.stays, d);
  ok(d.resNo === 0 && JSON.stringify(out) === JSON.stringify(CORE.clean(wire.stays)), '388: 맞는 예약번호만 있으면 버린 건수 0 · 결과는 전과 같음(drop 없이 불러도 같음)');
  const w2 = JSON.parse(JSON.stringify(wire)); w2.stays.main.rooms['201'].cells['2026-12-05'].g.resNo = 'AB_12345';
  ok(CORE.clean(w2.stays).main.rooms['201'].cells['2026-12-05'].g.resNo === '', '388: drop 없이 불러도 거절하지 않고 비움'); }
const w5 = JSON.parse(JSON.stringify(wire)), c5 = w5.stays.main.rooms['201'].cells['2026-12-05']; c5.g.resNo = '4111111111111111';
ok(CORE.clean(w5.stays).main.rooms['201'].cells['2026-12-05'].g.resNo === '' && CORE.cardLike('4111 1111 1111 1111') && !CORE.cardLike('01012345678'), '서버 검사: 예약번호가 카드번호 꼴이면 버림(결과 전체는 받음)');
const cardWb = { SheetNames: ['2026(본관)'], Sheets: { '2026(본관)': build('2026(본관)', [{ dong: 'A', no: 301, stays: [{ s: '2026-12-08', n: 3, name: '김가짜', res: '4111-1111-1111-1111', ph: '010-2222-3333' }] }]) } };
const wbSave = { SheetNames: wb.SheetNames, Sheets: wb.Sheets }; wb.SheetNames = cardWb.SheetNames; wb.Sheets = cardWb.Sheets;
const o5 = JSON.stringify(GS.resvParse_(api(), T, 7, false));
wb.SheetNames = wbSave.SheetNames; wb.Sheets = wbSave.Sheets;
ok(!/4111/.test(o5) && /01022223333/.test(o5), '스크립트 결과(보내는 것)에 카드번호 없음 · 휴대폰은 있음');

// ⑥ 플랫폼별 예약번호 모양(대표 지적 "플랫폼별 예약번호 구조가 있어"): 모양에 맞으면 카드 거르기 예외 → "Luhn 우연 일치로 빠짐" 한계가 그 플랫폼에서는 없어짐
const luhn = d => { let t = 0; for (let i = d.length - 1, k = 0; i >= 0; i--, k++) { let n = +d[i]; if (k % 2) { n *= 2; if (n > 9) n -= 9; } t += n; } return t % 10 === 0; };
const NOWT = Date.parse('2026-12-09T03:00:00Z');
const yan = [], yeo = [];
for (let i = 0; i < 1000; i++) { yan.push('2612091530' + String(i).padStart(6, '0')); yeo.push('26120915' + String(i).padStart(5, '0')); }
const keptY = yan.filter(n => CT.guestOf('예약번호: ' + n).resNo === n), lY = yan.filter(luhn);
const keptE = yeo.filter(n => CT.guestOf('예약번호: ' + n).resNo === n), lE = yeo.filter(luhn);
ok(keptY.length === 1000 && lY.length > 50 && keptE.length === 1000 && lE.length > 50, `야놀자 꼴 1000개 중 Luhn 일치 ${lY.length}개 · 여기어때 꼴 1000개 중 ${lE.length}개 — 모두 예약번호로 남음(한계 없어짐)`);
ok(['4111111111111111', '5500000000000004', '378282246310005', '6011111111111117', '4111 1111 1111 1111', '3530111333300000'].every(n => !CT.resNoKnown(n, NOWT) && CT.guestOf('예약번호: ' + n).resNo === ''), '카드번호(비자 · 마스터 · 아멕스 · 디스커버 · JCB 시험 번호)는 어떤 모양에도 안 맞고 버려짐');
ok(CT.resNoKnown('2612091530123456', NOWT) === '야놀자' && CT.resNoKnown('2912091530123456', NOWT) === '' && CT.resNoKnown('2613091530123456', NOWT) === '' && CT.resNoKnown('7261209A12345', NOWT) === '트립토파즈' && CT.resNoKnown('12345', NOWT) === 'FLAT 자체예약', '모양 판정: 날짜는 올해 −3 ~ +1년 · 맞는 월일만(29년 · 13월 → 아님)');
const lu = (pre, len, k) => { const o = []; for (let i = 0; i < 20000 && o.length < k; i++) { const n = pre + String(i).padStart(len - pre.length, '0'); if (luhn(n)) o.push(n); } return o; };
const keep16 = lu('1', 16, 50), keepD = lu('2025120', 14, 50).concat(lu('202612091', 16, 50)), keep7 = lu('7', 14, 20), drop9 = lu('99', 14, 20), drop2 = lu('2300', 16, 20);
ok(keep16.every(n => CT.guestOf('예약번호: ' + n).resNo === n) && keepD.every(n => CT.guestOf('예약번호: ' + n).resNo === n), '"1" 시작 16자리(트립닷컴 · 웹베즈) · 20YYMMDD 시작 14~16자리(네이버 · 트래블로카 · 야놀자 주문번호)는 Luhn에 맞아도 남음');
ok(keep7.every(n => CT.guestOf('예약번호: ' + n).resNo === n) && drop9.every(n => CT.guestOf('예약번호: ' + n).resNo === '') && drop2.every(n => CT.guestOf('예약번호: ' + n).resNo === ''), '모양 모름: 카드사 번호대(3 · 4 · 5 · 6 · 9 · 2221~2720)로 시작하고 Luhn이면 버림, 그 밖(예: 7 시작)은 남음 — 익스피디아 등 모양 모르는 플랫폼의 남은 한계');
ok(CT.resNoKnown('DEB123456789012345') && CT.resNoKnown('HMABC12345') && CT.resNoKnown('ABCDEF123456789') && CT.resNoKnown('A1B2C3D4E5F6G7H8J'), '글자 섞인 모양(디다 DEB · 에어비앤비 HM · 웹베즈 · 여기어때 17자) 인정');
const w6 = JSON.parse(JSON.stringify(wire)); w6.stays.main.rooms['201'].cells['2026-12-05'].g.resNo = lY[0];
ok(CORE.clean(w6.stays).main.rooms['201'].cells['2026-12-05'].g.resNo === lY[0], '서버 검사도 같은 모양 판정(Luhn에 맞는 야놀자 번호를 버리지 않음)');
// 정산 엔진(js/settle/recon.js resNoOrderKey)과 같은 식인지 — 정산 쪽 식이 바뀌면 여기서 알림
const recon = fs.readFileSync(ROOT + '/js/settle/recon.js', 'utf8');
ok(['/^(\\d\\d)(\\d\\d)(\\d\\d)(\\d\\d)(\\d\\d)\\d{6}$/', '/^(\\d\\d)(\\d\\d)(\\d\\d)(\\d\\d)\\d{2}/', '/^\\d(\\d\\d)(\\d\\d)(\\d\\d)[A-Z]\\d{4,}$/', '/^\\d{3,6}$/'].every(r => recon.includes(r)), '예약번호 모양 식 = 정산 엔진(recon.js resNoOrderKey)과 같은 글자');
// 객실명 길이(2026-12-09 시험 DB "칸 값 모양 label 길이" · 2026-12-18 한도 40 → 120: "… [Main Buildi" 잘림)
// ① 40자 넘는 실제 모양(가짜 값)은 자르지 않고 그대로 · ② 120자 넘으면 스크립트가 120자로 잘라 보내 서버 검사를 통과, 나머지 결과는 그대로
{ const ws = wb.Sheets['2026(신관)'], a = XLSX.utils.encode_cell({ r: 4, c: 2 }), old = ws[a].v, long = 'Deluxe Twin Room with City View (2인실) [Main Building]';
  ws[a].v = long; const lw0 = GS.resvParse_(api(), T, 7, false), c0 = CORE.clean(JSON.parse(JSON.stringify(lw0.stays)));
  ok(c0.annex.rooms['1002'].label === long && lw0.cut === 0 && lw0.lmax === long.length, '객실명 ' + long.length + '자(40 넘음): 자르지 않고 그대로 · 서버 검사 통과 · 가장 긴 길이 ' + lw0.lmax);
  ws[a].v = '가짜 긴 객실명 '.repeat(15);
  const lw = JSON.parse(JSON.stringify(GS.resvParse_(api(), T, 7, false))); ws[a].v = old;
  let e7 = null, c7 = null; try { c7 = CORE.clean(lw.stays); } catch (x) { e7 = x; }
  ok(!e7 && c7.annex.rooms['1002'].label.length === 120 && lw.cut === 1 && c7.annex.rooms['1002'].cells['2026-12-09'].g.resNo === 'AB6006', '객실명 120자 넘음: 스크립트가 120자로 잘라 보냄 → 서버 검사 통과(예약자 정보 그대로)');
  let e8 = null; const w8 = JSON.parse(JSON.stringify(lw.stays)); w8.annex.rooms['1002'].label = 'x'.repeat(121); try { CORE.clean(w8); } catch (x) { e8 = x; }
  ok(e8 && /label 길이/.test(e8.message), '서버: 121자 객실명은 거절(스크립트와 같은 한도 120)');
  ok(GS.resvOver_(lw.stays) === '', '서버 제한 넘는 칸 세기: 정상 결과는 빈 글');
  lw.stays.main.rooms['201'].dong = 'x'.repeat(11); lw.stays.main.rooms['205'].cells['2026-12-08'].txt = 'y'.repeat(21);
  const ov = GS.resvOver_(lw.stays); ok(ov === 'dong 1 · txt 1' && !/xx|yy/.test(ov), '서버 제한 넘는 칸 세기: 칸 이름 · 개수만(값 없음) — ' + ov); }
// ---- contactOf(2026-12-11 결정 189 · Ops): 청소표 연락처 칸용 — 해외 번호 · 수단 낱말, 카드 · 예약번호 · 날짜는 번호로 보지 않음(가짜 값) ----
{ const C = CT.contactOf;
  let r = C('아고다\n예약번호: 1234567890\n휴대폰 010-1234-5678\n카드 4111 1111 1111 1111');
  ok(r.phones.join('|') === '010-1234-5678' && r.dom === 1 && r.intl === 0 && r.via === '', 'contactOf: 국내 번호 · 예약번호(10자리)와 카드는 번호 아님 · 수단 낱말 없으면 비움: ' + JSON.stringify(r));
  r = C('Booking.com\nPhone: +44 20 7946 0958\nWhatsApp +86 138 0013 8000\nEmail: guest@example.com');
  ok(r.phones.join('|') === '+442079460958|+8613800138000' && r.intl === 2 && r.via === '왓츠앱' && r.emails === 1, 'contactOf: + 해외 번호 두 개(주 · 보조) · 수단 = 왓츠앱(이메일보다 먼저): ' + JSON.stringify(r));
  r = C('연락처 0081 90 1234 5678\n라인으로 연락 부탁');
  ok(r.phones.join('|') === '+819012345678' && r.via === '라인', 'contactOf: 00 국제 번호 → + · 라인: ' + JSON.stringify(r));
  r = C('Tel +82 10 9876 5432');
  ok(r.phones.join('|') === '010-9876-5432' && r.dom === 1, 'contactOf: +82 10… → 국내 010: ' + JSON.stringify(r));
  r = C('Contact number 6591234567\n온라인 결제 완료\n2026121112345678');
  ok(r.phones.join('|') === '6591234567' && r.via === '', 'contactOf: 이름표 줄의 숫자만 · "온라인"은 라인 아님 · 날짜로 시작하는 긴 숫자는 번호 아님: ' + JSON.stringify(r));
  r = C('WeChat ID: fake_guest01\nemail: a@b.co');
  ok(r.phones.length === 0 && r.ids === 1 && r.emails === 1 && r.via === '위챗', 'contactOf: 메신저 아이디 · 이메일은 세기만(칸에 안 씀): ' + JSON.stringify(r));
  r = C('주문번호 2026120912345678\n전화 2026120912345');
  ok(r.phones.length === 0, 'contactOf: 이름표 줄이라도 20YYMMDD 꼴(주문번호)은 번호 아님: ' + JSON.stringify(r));
  ok(CT.guestOf('Phone: +44 20 7946 0958').phones.length === 0, 'guestOf(서버로 가는 값)는 그대로 국내 휴대폰만');
  // 결정 191(2026-12-12): 연락처 칸 = 번호 · 메신저 아이디(번호 먼저, 최대 2) → 없으면 이메일 → 없으면 kind none(부르는 쪽이 손님 있는 방만 "연락처 없음")
  r = C('휴대폰 010-1234-5678\nLINE ID: fake_line01');
  ok(r.cell === '010-1234-5678 / fake_line01' && r.cellVia === '라인' && r.kind === 'phone', '191: 번호 + 메신저 아이디 둘 다(번호 먼저) · 수단 = 라인: ' + JSON.stringify([r.cell, r.cellVia]));
  r = C('010-1234-5678 / 010-9999-0000\nWeChat: fake_wx');
  ok(r.cell === '010-1234-5678 / 010-9999-0000' && r.cellVia === '위챗', '191: 번호가 둘이면 2칸이 차서 아이디는 넣지 않음(최대 2)');
  r = C('WhatsApp ID fake_wa_01\nEmail: fake@example.com');
  ok(r.cell === 'fake_wa_01' && r.kind === 'id' && r.cellVia === '왓츠앱', '191: 번호 없으면 메신저 아이디 · 이메일보다 먼저: ' + JSON.stringify([r.cell, r.cellVia]));
  r = C('Booking.com\nEmail: fake@example.com');
  ok(r.cell === 'fake@example.com' && r.kind === 'mail' && r.cellVia === '이메일', '191: 번호 · 아이디 없으면 이메일 1개, 수단 = 이메일');
  r = C('아고다\n요청 없음'); ok(r.cell === '' && r.kind === 'none', '191: 아무것도 없으면 kind none(연락처 없음은 부르는 쪽이)');
  // 결정 210(2026-12-12): 한국 휴대폰이 있으면 먼저, 없으면(해외 번호 · 아이디만) 메신저 아이디 먼저
  r = C('WhatsApp: +44 20 7946 0958\nWhatsApp ID: fake_wa_02');
  ok(r.cell === 'fake_wa_02 / +442079460958' && r.kind === 'phone' && r.cellVia === '왓츠앱', '210: 한국 휴대폰 없음 → 메신저 아이디 먼저, 해외 번호 둘째: ' + JSON.stringify([r.cell, r.cellVia]));
  r = C('+44 20 7946 0958\n휴대폰 010-1234-5678\nLINE ID: fake_line02');
  ok(r.cell === '010-1234-5678 / fake_line02', '210: 한국 휴대폰이 있으면 그 번호 먼저(메모 순서와 상관없이), 다음 아이디: ' + JSON.stringify(r.cell));
  r = C('+44 20 7946 0958\n+86 138 0013 8000');
  ok(r.cell === '+442079460958 / +8613800138000', '210: 아이디 없으면 해외 번호 그대로(최대 2)');
  // 2026-12-12 실제 청소표 대조: 메신저 낱말 · 아이디가 없으면 한국 휴대폰 = 문자, 해외 번호 = 왓츠앱
  r = C('휴대폰 010-1234-5678'); ok(r.cellVia === '문자', '수단 낱말 없음 + 한국 휴대폰 → 문자: ' + r.cellVia);
  r = C('+44 20 7946 0958'); ok(r.cellVia === '왓츠앱', '수단 낱말 없음 + 해외 번호 → 왓츠앱: ' + r.cellVia);
  r = C('카톡 010-1234-5678'); ok(r.cellVia === '카톡', '메모에 메신저 낱말이 있으면 그것(카톡) 그대로: ' + r.cellVia);
  r = C('Email: fake@example.com'); ok(r.cellVia === '이메일', '이메일만 → 이메일 그대로');
  ok(C('라인으로 연락 부탁').idList.length === 0 && C('LINE ID: ID').idList.length === 0, '191: "라인으로" · 아이디 자리에 ID 글자만 있는 것은 아이디로 보지 않음'); }
// 2026-12-16 diagMemos 못 찾음 81건(직원이 손으로 적은 메모): 「플랫폼 - 직원」 줄 뒤 이름 · 플랫폼 모양 예약번호. 이름 · 숫자는 가짜, 모양만 로그를 따름
{ const G = m => CT.guestOf(m);
  const cases = [
    ['12/16 체크인함\n카톡: 가나다\n2026 123456 123456\n익스피디아 - 직원갑\nFAKEFIRST FAKELAST\nmore', 'FAKEFIRST FAKELAST', ''],
    ['12/16 체크인함\n1234-123456-12345\n010-1234-5678\n트립 - 직원갑\nDOE/JOHN, DOE/JANE MARY\nabc1234567.89', 'DOE/JOHN', ''],
    ['트립 - 직원갑\n1234567890123456\n12/16\n추가 1박2\n위챗: abcdef(123\n요청 사항\nLI/WEI', 'LI/WEI', '1234567890123456'],
    ['연박1\n01012345678\n4111 1111 1111 1111\n12/16\n야놀자 - 직원갑\n2612161234567890\n홍길동', '홍길동', '2612161234567890'],
    ['트래블로카 - 직원갑\n1234567890123456\n12/16\n숙박 예약\nAB CDEF GHI JKLMNO (12345678)', 'AB CDEF GHI JKLMNO', '1234567890123456'],
    ['익스피디아 - 직원갑\n수건 추가\n조식 포함', '', ''],
    ['익스피디아 - 직원갑\nCity: Seoul\nRoom type: Deluxe', '', ''],
  ];
  const got = cases.map(c => { const g = G(c[0]); return [g.name, g.resNo]; });
  ok(cases.every((c, i) => got[i][0] === c[1] && got[i][1] === c[2]), '손 메모: 「플랫폼 - 직원」 뒤 이름(영문 · 트립 성/이름 · 한글 이름) · 플랫폼 모양 예약번호만, 일반 낱말 · 이름표 줄은 이름 아님: ' + JSON.stringify(got));
  ok(!/4111/.test(JSON.stringify(cases.map(c => G(c[0])))), '손 메모 안 카드번호 꼴은 어디에도 안 나옴'); }
// 2026-12-29 대표 결정 591 = 가: 이름을 못 읽던 메모 모양 넓힘(이름 · 번호는 모두 지어낸 값, 모양만). 애매하면 잡지 않음
{ const N = m => CT.guestOf(m).name, run = (T, L) => { const bad = L.map(([m, w]) => [m, w, N(m)]).filter(x => x[1] !== x[2]); ok(!bad.length, T + ' ' + L.length + '가지' + (bad.length ? ': ' + JSON.stringify(bad) : '')); };
  const B = '부킹 - 직원갑\n', A = '에어비앤비 - 직원갑\n';
  run('591 머리줄 아래 이름', [
    [B + '홍 길동\n010-1234-5678', '홍 길동'], [B + '1234567890\n이 가상', '이 가상'], [B + '남궁 가상', '남궁 가상'], [B + '홍길동님', '홍길동'], [B + '홍길동 님', '홍길동'], [B + '남궁가상님', '남궁가상'],
    [B + 'José García', 'José García'], [B + 'NGUYỄN VĂN GIẢ', 'NGUYỄN VĂN GIẢ'], [B + 'Øystein Đorđe', 'Øystein Đorđe'], [B + 'FAKER, JOHN', 'FAKER, JOHN'], [B + 'Mr. Faker', 'Mr. Faker'], [B + 'Faker John (2 guests)', 'Faker John'], [B + '홍길동 외 1명', '홍길동'], [B + '홍길동 010-1234-5678', '홍길동'], [B + 'FAKER JOHN +44 20 7946 0958', 'FAKER JOHN'],
    [A + 'HMABCD1234\nMinji', 'Minji'], [A + 'Minji\n010-1234-5678', 'Minji'], [A + '王小假', '王小假'], [A + '山田 花子', ''], [A + '山田花子様', '山田花子'], [A + 'タナカ ハナコ', 'タナカ ハナコ'], [A + 'Иван Фальшов', 'Иван Фальшов'],
    ['부킹-직원갑\nFAKER JOHN', 'FAKER JOHN'], ['부킹닷컴 - 직원갑\nFAKER JOHN', 'FAKER JOHN'], ['Booking.com - 직원갑\n홍 길동', '홍 길동'], ['airbnb - 직원갑\nMinji', 'Minji'], ['부킹\nFaker John\n010-1234-5678', 'Faker John'], ['부킹 직원갑\nFAKER JOHN', 'FAKER JOHN'], ['부킹\n홍길동님', '홍길동'],
    [B + '\u202a홍길동\u202c', '홍길동'], [B + '홍길동'.normalize('NFD'), '홍길동'] ]);
  run('591 이름표', [
    ['성명 : 홍길동', '홍길동'], ['성명\n홍 길동', '홍 길동'], ['영문이름: FAKER JOHN', 'FAKER JOHN'], ['고객 이름: 홍길동', '홍길동'], ['투숙자 이름: 홍길동님', '홍길동'], ['예약자명 홍길동', '홍길동'], ['예약자명 - 홍길동', '홍길동'], ['Guest: Minji', 'Minji'], ['Booked by\nFaker John', 'Faker John'], ['Booker name: José García', 'José García'], ['Lead guest\tFaker John', 'Faker John'], ['Name: Minji', 'Minji'], ['First name: John\nLast name: Faker', 'John Faker'], ['姓名：王小假', '王小假'], ['お名前: 山田はなこ', '山田はなこ'], ['투숙객\n홍길동', '홍길동'] ]);
  run('591 이름이 아닌 것은 잡지 않음', [
    [B + '직원갑\n수건추가', ''], [B + '수건 추가\n조식 포함', ''], [B + '이 고객 늦게', ''], [B + '이 고객', ''], [B + '전 객실', ''], [B + '한 달간', ''], [B + '늦은입실', ''], [B + '고층요청', ''], [B + '고객님', ''], [B + '직원님', ''], [B + '대한민국', ''], [B + '홍콩', ''], [B + '베트남', ''], [B + '스탠다드', ''], [B + '카톡 010-1234-5678', ''], [B + '본인 010-1234-5678', ''], [B + '연락처 010-1234-5678', ''],
    [B + 'High floor please', ''], [B + 'Late check in', ''], [B + 'Twin beds', ''], [B + 'United States', ''], [B + 'South Korea', ''], [B + 'Hong Kong', ''], [B + 'Deluxe Twin', ''], [B + 'Non smoking', ''], [B + 'Breakfast, Dinner', ''], [B + 'Towel', ''], [B + 'Minji', ''],
    [A + 'Breakfast', ''], [A + 'Superhost', ''], [A + '需要毛巾', ''], [A + '高楼层', ''], [A + '早餐', ''], [A + '中国', ''], [A + '生日', ''], [A + 'タオル', ''], [A + '早めの到着', ''],
    ['부킹\n직원갑\n010-1234-5678', ''], ['부킹\n홍길동', ''], ['부킹 직원갑\n직원갑\n수건', ''], ['부킹\nhigh floor', ''], ['Guest: 2 adults', ''], ['투숙객\n성인 2명', ''], ['투숙객\n국적', ''], ['Name: Deluxe Twin', ''], ['게스트: 외국인', ''], ['홍길동\n010-1234-5678', ''], ['Faker John\nno header', ''] ]);
  // 예전에 찾던 이름은 그대로(「님」만 뗌)
  run('591 예전 결과 그대로', [['예약자명: 홍 길동', '홍 길동'], ['투숙객 이름\nSMITH JOHN', 'SMITH JOHN'], ['guest name: KIM IN SU', 'KIM IN SU'], ['트립 - 직원갑\nPRICE/JOHN', 'PRICE/JOHN'], [B + 'NO JI HYE', 'NO JI HYE'], [B + '홍길동', '홍길동'], ['예약자명: 홍길동님', '홍길동'], ['성함: 고객님', '고객님']]); }
// 2026-12-29 대표 지적("성함 오류" · "커스토머 퍼스트네임 라스트네임 다 적혀있는데"): 호텔 이름이 손님으로 읽히던 것 · First/Last 이름표 꼴(모두 지어낸 이름)
{ const N = m => CT.guestOf(m).name, H = ['UH FLAT THE SEOCHO', 'H FLAT THE SEOCHO', 'UH Flat The Seocho', 'UHFLAT THE SEOCHO', 'U.H. Flat', '유에이치 플랫 더 서초'];
  const F = { '두 줄': 'Customer First Name\nGildong\nCustomer Last Name\nFaker', '콜론': 'Customer First Name: Gildong\nCustomer Last Name: Faker', '빈칸': 'Customer First Name Gildong\nCustomer Last Name Faker', '탭': 'Customer First Name\tGildong\nCustomer Last Name\tFaker',
    '한 줄': 'Customer First Name Gildong Customer Last Name Faker', '한 줄 탭': 'Customer First Name\tGildong\tCustomer Last Name\tFaker', '이름표 둘 뒤 값 둘': 'Customer First Name\nCustomer Last Name\nGildong\nFaker', '표': 'Customer First Name\tCustomer Last Name\nGildong\tFaker',
    'Lead guest': "Lead Guest's First Name: Gildong\nLead guest last name: Faker", '성 먼저': 'Traveler Last Name\nFaker\nTraveler First Name\nGildong', '앞말 없음': 'First name: Gildong\nLast name: Faker', '큰 글자': 'CUSTOMER FIRST NAME : Gildong\nCUSTOMER LAST NAME : Faker' };
  const P = [(h, x) => '익스 - 직원갑\n' + h + '\n12345678901234\n' + x, (h, x) => '익스 - 직원갑\n12345678901234\n' + x + '\n' + h, (h, x) => 'Guest\n' + h + '\n' + x, (h, x) => h + '\n' + x, (h, x) => '익스 - 직원갑\n박가짜\n' + x, (h, x) => 'Booking ID\t12345678901234\n' + x + '\nCountry of Residence\nJapan'];
  Object.keys(F).forEach(k => { const bad = H.flatMap(h => P.map(p => p(h, F[k]))).filter(m => N(m) !== 'Gildong Faker'); ok(!bad.length, 'First/Last 이름표(' + k + ') 36가지: ' + JSON.stringify(bad.slice(0, 2).map(m => [m, N(m)]))); });
  const hs = H.flatMap(h => ['Guest\n' + h, 'Guest name: ' + h, '익스 - 직원갑\n' + h + '\n12345678901234', '예약자명\t' + h, 'Customer First Name\t' + h + '\nCustomer Last Name\t', 'Customer First Name\tUH FLAT\nCustomer Last Name\tTHE SEOCHO']).filter(m => N(m)); ok(!hs.length, '우리 호텔 이름은 손님 이름이 아님(후보가 없으면 빈칸): ' + JSON.stringify(hs));
  const bad = [['익스 - 직원갑\nH FLAT THE SEOCHO\nFaker John\n12345678901234', 'Faker John'], ['Guest\nUH FLAT THE SEOCHO\n예약자명: 홍길동', '홍길동'], ['Customer First Name\nCustomer Last Name\nCountry of Residence\nJapan', ''], ['Customer First Name: Gildong\nCustomer Last Name:', 'Gildong'],
    ['예약자명: 서초희', '서초희'], ['Guest name: Elizabeth Flatley', 'Elizabeth Flatley'], ['Guest name: Joseph Flat', 'Joseph Flat'], ['Customer First Name: José\nCustomer Last Name: D’Árbol', 'José D’Árbol']].filter(([m, w]) => N(m) !== w); ok(!bad.length, '호텔 줄 다음 후보 · 빈 이름표 · 비슷한 사람 이름: ' + JSON.stringify(bad));
  ok(CT.guestOf('익스 - 직원갑\nH FLAT THE SEOCHO\n12345678901234').resNo === '12345678901234', '호텔 이름을 빼도 예약번호는 그대로'); }
// 2026-12-29(diagNames 못 찾음 25건 중 약 20건): 부킹 이름 줄에 붙은 회원 등급 Genius만 떼고 읽음(모두 지어낸 이름)
{ const N = m => CT.guestOf(m).name, B = '부킹 - 직원갑\n', G = ['Genius', 'GENIUS', 'Genius Level 1', 'Genius level 2', 'Genius 3', '(Genius)', '(Genius Level 3)', '- Genius'], C = [];
  for (const x of ['Faker John', 'JOHN FAKER', 'John Van Faker', 'José García', '홍길동', '홍 길동', '길동 홍']) for (const g of G) C.push([B + x + ' ' + g, x], [B + x + ' ' + g + '\n1234567890\n010-1234-5678', x], ['Guest name: ' + x + ' ' + g, x], ['예약자명\t' + x + ' ' + g, x]);
  C.push([B + 'Genius Faker John', 'Faker John'], [B + 'Genius\nFaker John', 'Faker John'], ['Customer First Name: John\nCustomer Last Name: Faker Genius', 'John Faker'], [B + 'Eugenius Faker', 'Eugenius Faker'], [B + 'Faker Eugenius', 'Faker Eugenius']);
  for (const x of ['Genius', 'Genius Level 2', 'Genius discount', 'Discount rate Genius', 'Mobile Rate Genius', 'Special offer Genius', '조식 포함 Genius', 'High floor Genius', 'United States Genius', 'John Genius', '길동 홍', 'UH FLAT THE SEOCHO Genius']) C.push([B + x, '']);
  C.push(['Guest name: Genius', ''], ['Guest\nGenius Level 2', '']);
  const bad = C.filter(([m, w]) => N(m) !== w).map(([m, w]) => [m, w, N(m)]); ok(!bad.length, 'Genius 등급은 떼고 이름만 · 등급뿐 · 할인 글은 이름 아님 ' + C.length + '가지: ' + JSON.stringify(bad.slice(0, 3)));
  const g = CT.guestOf(B + 'Faker John Genius\n1234567890\n010-1234-5678'); ok(g.resNo === '1234567890' && g.phones.join() === '01012345678', 'Genius 줄이 있어도 예약번호 · 연락처는 그대로'); }
// 2026-12-22 대표 결정 432 = 가: 익스피디아 · 부킹닷컴 · 트립닷컴 꼴 — 「플랫폼 - 직원」 줄에 그 플랫폼이 있을 때만(가짜 번호)
{ const G = m => CT.guestOf(m).resNo;
  const cs = [['익스 - 김직원\nJOHN SMITH\n7234567890123', '7234567890123'], ['익스 - 김직원\nJOHN SMITH\n#1234567890', '1234567890'], ['트립 - 김직원\nSMITH/JOHN\n1128123456789012345', '1128123456789012345'],
    ['부킹 - 김직원\nJOHN SMITH\n123456789', '123456789'], ['Itinerary #: 7234567890123', '7234567890123'], ['Confirmation number: 98765432', '98765432']];
  const no = [['익스 - 김직원\nJOHN SMITH\n01012345678', '전화'], ['익스 - 김직원\nJOHN SMITH\n4111111111111111', '카드'], ['아고다 - 김직원\nJOHN SMITH\n7234567890123', '다른 플랫폼 꼴']];
  ok(cs.every(c => G(c[0]) === c[1]), '432: 익스 8~14자리 · 부킹 8~10자리 · 트립 10~19자리 · Itinerary/Confirmation 이름표 → 예약번호: ' + JSON.stringify(cs.map(c => G(c[0]))));
  ok(no.every(c => G(c[0]) === ''), '432: 전화 · 카드번호 꼴 · 그 플랫폼이 아닌 메모는 받지 않음: ' + JSON.stringify(no.map(c => G(c[0]))));
  CT.otaOn(0); const off = G(cs[0][0]); CT.otaOn(1);
  ok(off === '' && G(cs[0][0]) === cs[0][1], '432: 진단용 끄기(otaOn) — 끄면 고치기 전과 같음'); }
// 2026-12-22 대표 "전부 읽게 해줘"(432 넓힘): 머리줄 없는 메모 · 이름표 줄 · 플랫폼 낱말 같은 줄 · 모든 플랫폼(가짜 번호)
{ const G = m => CT.guestOf(m).resNo;
  const cs = [['부킹닷컴\nJOHN SMITH\n1234567890', '1234567890'], ['Booking number: 4012345678', '4012345678'], ['Trip.com 1128123456789012', '1128123456789012'],
    ['트립\n1128123456789012', '1128123456789012'], ['야놀자 주문번호 1234567890123', '1234567890123'], ['에어비앤비\nHMABC12345', 'HMABC12345'], ['스테이션 12345', '12345'], ['Order ID: 7654321', '7654321']];
  const no = [['010-1234-5678\n부킹', '전화'], ['부킹\n20261222', '날짜'], ['부킹\n4111111111111111', '카드'], ['아고다 부킹\n1234567890', '플랫폼 두 종류 · 이름표 없음'], ['에어비앤비\nJOHN2024', '꼴 아님'], ['스테이션 1234', '서버가 안 받는 4자리']];
  ok(cs.every(c => G(c[0]) === c[1]), '432 넓힘: 머리줄 없이도 부킹 · 트립 · 야놀자 · 에어비앤비 · 스테이션 · 이름표 줄 → 예약번호: ' + JSON.stringify(cs.map(c => G(c[0]))));
  ok(no.every(c => G(c[0]) === ''), '432 넓힘: 전화 · 날짜 · 카드 · 플랫폼 두 종류(이름표 없음) · 꼴 아님 · 4자리는 받지 않음: ' + JSON.stringify(no.map(c => G(c[0]))));
  CT.otaOn(0); const off = [cs[0], cs[2], cs[3]].map(c => G(c[0])); CT.otaOn(1);
  ok(off.every(v => v === ''), '432 넓힘: 진단용 끄기(otaOn) — 끄면 고치기 전과 같음 ' + JSON.stringify(off)); }
// 독립 검수(12/22, Ops 11기 전달): 해외 전화 · 금액 줄을 예약번호로 받지 않음(전화가 예약번호 1년 규칙을 타지 않게). 가짜 번호
{ const G = m => CT.guestOf(m).resNo;
  const no = [['트립\n8613812345678', '트립 13자리 중국 휴대폰'], ['익스피디아\n447912345678', '익스 12자리 영국 휴대폰'], ['아고다\n6591234567', '아고다 10자리 싱가포르'],
    ['아고다\n1-415-555-0123', '하이픈 든 북미 번호'], ['아고다\nPhone:\n4155550123\n12345678', '전화 줄이 예약번호 줄보다 위 → 전화 아님 쪽'], ['스테이션\n150000', '스테이션 금액만 적은 줄'],
    ['스테이션 금액 150000', '금액 낱말 줄'], ['부킹 150,000', '콤마 금액'], ['스테이션 - 직원\n150000', '플랫폼 줄 바로 아래 금액 150000'], ['스테이션 - 직원\n85000', '플랫폼 줄 바로 아래 금액 85000'], ['부킹\n+66 81 234 5678\n66812345678', '연락처로 읽힌 숫자와 같음'], ['Booking number: 66812345678\nTel +66812345678', '이름표 있어도 연락처와 같음']];
  ok(no.every(c => G(c[0]) === '' || (c[1].startsWith('전화 줄이') && G(c[0]) === '12345678')), '해외 전화 · 금액 줄 → 예약번호 아님: ' + JSON.stringify(no.map(c => [c[1], G(c[0])])));
  const yes = [['아고다\nPhone: +1 415 555 0123\n1234567890', '1234567890'], ['Booking number: 6591234567', '6591234567'], ['트립\n1128123456789012', '1128123456789012']];
  ok(yes.every(c => G(c[0]) === c[1]), '전화 거르기 뒤에도 진짜 예약번호는 읽음(이름표 있는 번호는 국가번호 꼴이어도): ' + JSON.stringify(yes.map(c => G(c[0])))); }
console.log(fail ? '예약표 스크립트 해석 시험: 실패 ' + fail : '예약표 스크립트 해석 시험: 통과');
process.exit(fail ? 1 : 0);
