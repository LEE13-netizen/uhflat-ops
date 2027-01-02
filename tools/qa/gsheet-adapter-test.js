// 구글 청소표 자동 연동(0041) 어댑터 시험 — docs/구글연동-0041-설계.md 4 · 5장
//   ① 파일 경로(통합 문서 전체 → learnFromCleanSheet)와 ② 연동 경로(허용 범위만 받은 Sheets API 응답 → 어댑터 → 같은 해석 코드)가 같은 결과인가
//   ② 받지 않는 칸(비번 · 연락처 · 연락수단 · 발송확인 · 6~11행)의 값이 연동 경로 어디에도 없는가
//   ③ 머리글 모양이 바뀌면 멈추는가 · 설정에 받으면 안 되는 칸이 있으면 멈추는가 · 시험 환경 이름 바꾸기
// 가짜 자료만 쓴다(실제 시트 값 없음). 실행: node gsheet-adapter-test.js <저장소 뿌리> (xlsx가 있는 폴더에서, run-all 4번)
const XLSX = require('xlsx'); global.XLSX = XLSX; global.window = global;
const ROOT = process.argv[2];
require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js');
const AD = require(ROOT + '/supabase/functions/_shared/clean-adapter.js');
const CT = global.OPS.SeochoCT;
let fail = 0;
const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };
const serial = d => (Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;

// ---- 가짜 청소표(실제 모양: 머리글 12행, Ops 확인 2026-12-08) ----
const SECRET = { pw: '7391#', phone: '010-5555-0199', msg: 'wa:guest55', sent: '보냄확인X', guide: '안내 담당 가짜이름', memoPhone: '010 7777 0123' };
function sheet(rowsTop, head, data) {
  const aoa = [];
  rowsTop.forEach((r, i) => { aoa[i] = r; });
  for (let i = 0; i < 12; i++) aoa[i] = aoa[i] || [];
  aoa[10] = [SECRET.guide];                                       // 11행 안내 글(사람 이름) — 받으면 안 됨
  aoa[11] = head; data.forEach(r => aoa.push(r));
  return XLSX.utils.aoa_to_sheet(aoa);
}
const top = [[], ['', serial('2026-12-08')], ['', '', 12, 30, 5], ['', '', '', '연락수단: 문자 · 왓츠앱 · 라인']];
const mainHead = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨 리모컨', '연락처', '연락수단', '발송확인'];
const P = SECRET;
const mainRows = [
  ['', '당일', 1, 1, 'A', 206, '1C', '객실청소', '', '완료', '김가짜', '', 'O', '', '', P.phone, '문자', P.sent],
  ['', '', 1, 1, 'A', 208, '1B-1', '재실청소', '11~13', '', '박가짜 / 최가짜', '', '', '', '', P.phone, P.msg, ''],
  ['', '', 1, 1, 'A', 209, '1B-1', '전체재실', '오후 2시 정비 부탁 (전체 12/1)', '', '', '', '', '', '', '', '', ''],
  ['', '', 1, 1, 'B', 211, '1B', '재실청소', '13:00 ★고정\n수건 4장', '', '이가짜', '', '', '', '', P.phone, '라인', ''],
  ['', '', 1, 1, 'B', 212, '1B', '재실청소', '※확인 11/24 1512호 13시', '', '', '', '', '', '', '', '', ''],
  ['', '', 1, 1, 'B', 214, '1B', '객실청소', '11~13', '완료', '김가짜', '확인', '', '', '', '', '', ''],
  ['', '', 1, 1, 'B', 215, '1B', '재실청소', '퇴실 완료 했음', '', '', '', '', '', '', '', '', ''],
  ['', '', 1, 1, 'B', 216, '1B', '재실청소', '15시 정비 손님폰 ' + P.memoPhone + ' 문자 주세요', '', '이가짜', '', '', '', '', '', '', '']];
const annexHead = ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '비고', '', '', '', '의자', '연락처', '연락수단', '발송확인'];
const annexRows = [
  ['', '당일', 1, 1002, P.pw, 'Studio Double', '객실청소', '', '', '정가짜', '', '', P.phone, '문자', P.sent],
  ['', '', 1, 1004, P.pw, 'Studio Double', '재실청소', '12~', '', '김가짜', '', '', '', '', ''],
  ['', '', 1, 1005, P.pw, 'Studio Twin', '전체재실', '15시~17시', '완료', '정가짜 / 김가짜', '', '', P.phone, P.msg, '']];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, sheet(top, mainHead, mainRows), '청소표(본관)');
XLSX.utils.book_append_sheet(wb, sheet(top, annexHead, annexRows), '청소표(신관)');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['정산 탭 — 받지 않음', P.phone]]), '정산');

// ---- Sheets API values:batchGet 흉내(UNFORMATTED_VALUE · ROWS): 범위 안 값만, 줄 끝 빈칸은 뺌 ----
function batchGet(ranges) {
  return { valueRanges: ranges.map(a1 => {
    const m = /^'((?:[^']|'')+)'!([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(a1); if (!m) throw new Error('범위 모양: ' + a1);
    const ws = wb.Sheets[m[1].replace(/''/g, "'")]; if (!ws) return { range: a1, majorDimension: 'ROWS' };
    const c0 = AD.colNum(m[2]), r0 = +m[3] - 1, c1 = AD.colNum(m[4]), r1 = +m[5] - 1, rows = [];
    for (let r = r0; r <= r1; r++) { const row = []; for (let c = c0; c <= c1; c++) { const x = ws[XLSX.utils.encode_cell({ r, c })]; row.push(x ? x.v : ''); } while (row.length && row[row.length - 1] === '') row.pop(); rows.push(row); }
    while (rows.length && !rows[rows.length - 1].length) rows.pop();
    return { range: a1, majorDimension: 'ROWS', values: rows };
  }) };
}

// 서버 함수 연습 실행(tools/qa/gsheet-fn-smoke.ts)용: 같은 가짜 청소표의 Sheets 응답을 파일로 내보냄(GSHEET_FIXTURE_OUT가 있을 때만)
if (process.env.GSHEET_FIXTURE_OUT) {
  const all = {}; [AD.headerRanges(), AD.dataRanges(null, { memo: true })].forEach(rs => { all[rs.join('|')] = batchGet(rs); });
  require('fs').writeFileSync(process.env.GSHEET_FIXTURE_OUT, JSON.stringify({ responses: all, secret: SECRET }));
}

// ---- 범위: 받으면 안 되는 열 · 줄이 없다 ----
const rMemo = AD.dataRanges(null, { memo: true }), rNo = AD.dataRanges(null, { memo: false });
console.log('범위(메모 받음):', rMemo.join(' '));
const hit = (rs, sh, L) => rs.some(a => { const p = /^'(.+)'!([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(a); return p && p[1] === sh && +p[3] > 12 && AD.colNum(p[2]) <= AD.colNum(L) && AD.colNum(L) <= AD.colNum(p[4]); });
ok(!['P', 'Q', 'R'].some(L => hit(rMemo, '청소표(본관)', L)) && !['E', 'M', 'N', 'O'].some(L => hit(rMemo, '청소표(신관)', L)), '자료 범위에 비번 · 연락처 · 연락수단 · 발송확인 열 없음');
ok(!hit(rNo, '청소표(본관)', 'I') && !hit(rNo, '청소표(신관)', 'H') && hit(rMemo, '청소표(본관)', 'I') && hit(rMemo, '청소표(신관)', 'H'), '메모 열(본관 I · 신관 H)은 메모 받기를 켰을 때만');
ok(rMemo.every(a => !/![A-Z]+(6|7|8|9|10|11):/.test(a)), '6~11행(안내 글)은 받지 않음');
ok(rMemo.every(a => /^'청소표\((본관|신관)\)'!/.test(a)), '청소표 두 탭만(정산 · 침구 · 청소리스트 탭 없음)');

// ---- 머리글 확인 ----
const head = AD.headRowsOf(batchGet(AD.headerRanges()));
ok(AD.checkHeader(null, head).ok, '머리글 모양 = 설정과 같음');
{ const nl = JSON.parse(JSON.stringify(head)); nl['청소표(본관)'][14] = '에어컨\n리모컨'; nl['청소표(본관)'][5] = ' 호수  '; ok(AD.checkHeader(null, nl).ok, '머리글 칸 안 줄바꿈 · 겹친 띄어쓰기는 같은 이름으로 봄(실제 청소표 O12 "에어컨⏎리모컨", 2026-12-09)'); const nb = JSON.parse(JSON.stringify(head)); nb['청소표(본관)'][2] = '청소 기준'; ok(!AD.checkHeader(null, nb).ok, '띄어쓰기가 달라진 이름(읽는 칸 C12)은 여전히 다름'); }
const moved = JSON.parse(JSON.stringify(head)); moved['청소표(본관)'].splice(8, 0, '새 칸');   // I열에 칸이 끼면 담당 자리에 다른 값이 옴
const ck = AD.checkHeader(null, moved);
ok(!ck.ok && ck.why.length > 0, '칸이 하나 끼면 멈춤: ' + (ck.why[0] || ''));
let threw = false; try { const L = JSON.parse(JSON.stringify(AD.LAYOUT)); L.sheets['청소표(본관)'].take.push('P'); AD.dataRanges(L, {}); } catch (e) { threw = /받으면 안 되는 칸/.test(e.message); }
ok(threw, '설정에 연락처 열을 넣으면 범위 만들기가 거절');
// (2026-12-11) 읽는 칸만 엄격히 — 실제 1210 · 1211 신관 모양: '의자' 열 삭제(연락처 L로 당겨짐) + '비고' 머리글 빈칸
{ const sh = JSON.parse(JSON.stringify(head)); const a = sh['청소표(신관)']; a.splice(11, 1); a[7] = '';
  ok(AD.checkHeader(null, sh).ok, '읽는 칸 오른쪽(의자 · 연락처 등) 열이 빠지거나 당겨져도, 메모(비고) 머리글이 빈칸이어도 계속 반영');
  const sh2 = JSON.parse(JSON.stringify(head)); sh2['청소표(신관)'].splice(8, 0, '연락처');
  ok(!AD.checkHeader(null, sh2).ok, '읽는 칸 안쪽(I)에 연락처 열이 끼면 여전히 멈춤(담당 자리에 연락처가 오는 일 막기)');
  const sh3 = JSON.parse(JSON.stringify(head)); sh3['청소표(본관)'].splice(12, 0, '새 칸'); sh3['청소표(신관)'].push('새 칸');
  ok(AD.checkHeader(null, sh3).ok, '읽는 칸 오른쪽에 새 열이 생겨도 반영(읽는 범위 밖)');
  const sh4 = JSON.parse(JSON.stringify(head)); sh4['청소표(신관)'][4] = '';
  ok(!AD.checkHeader(null, sh4).ok, '읽지 않지만 읽는 칸 사이에 있는 비번(E) 머리글이 바뀌면 멈춤'); }

// ---- 같은 결과: 파일 경로 vs 연동 경로 ----
const fileL = CT.learnFromCleanSheet(wb);
const bm = { main: 'main', annex: 'annex' };
const strip = L => { const o = JSON.parse(JSON.stringify(L)); delete o.contact; delete o.contactCols; Object.values(o.memo || {}).forEach(m => Object.keys(m).forEach(k => { m[k] = globalThis.OPS.Rooms.sheetMemo(m[k]); })); return o; };   // 메모 글(596)은 저장하는 모양(가린 뒤)으로 견줌
const wbM = AD.toWorkbook(batchGet(rMemo), XLSX), adL = CT.learnFromCleanSheet(wbM);
ok(JSON.stringify(strip(adL)) === JSON.stringify(strip(fileL)), '메모 받음: 해석 결과 전체가 파일 올리기와 같음(연락처 묶음 제외 — 원래 저장 안 함)');
const fC = global.OPS.Rooms.cleanFrom(fileL, bm), aC = global.OPS.Rooms.cleanFrom(adL, bm);
ok(JSON.stringify(fC) === JSON.stringify(aC), '메모 받음: cleanFrom(날짜 · 종류 · 담당 · 재실 요청 · 객실구분) 같음');
ok(Object.keys(aC.requests).length >= 4 && aC.assign['main-208'] === '박가짜 / 최가짜' && aC.date === '2026-12-08', '값 확인: 재실 요청 ' + Object.keys(aC.requests).length + '실 · 담당 · 날짜');
const wbN = AD.toWorkbook(batchGet(rNo), XLSX), noL = CT.learnFromCleanSheet(wbN), nC = global.OPS.Rooms.cleanFrom(noL, bm);
const pick = c => JSON.stringify({ date: c.date, kinds: c.kinds, assign: c.assign, master: c.master });
ok(pick(nC) === pick(fC), '메모 안 받음(Q1 = 나): 날짜 · 종류 · 담당 · 객실구분은 같음');
ok(Object.keys(nC.requests).length === 0, '메모 안 받음: 재실 요청 시간은 0실(설계 2장 — Q1이 필요한 이유)');

// ---- 받지 않은 값이 어디에도 없음 ----
const blob = JSON.stringify([wbM, adL, aC, wbN]);
const leaks = Object.entries(SECRET).filter(([, v]) => blob.includes(v)).map(([k]) => k);
ok(!leaks.length, '비번 · 연락처 · 메신저 · 발송확인 · 11행 이름 값이 연동 결과에 없음' + (leaks.length ? ' (새어 나옴: ' + leaks.join(',') + ')' : ''));

// ---- 메모 칸(대표 결정 Q1 = 가): 판정만 · 원문 저장 0 · 전화번호 꼴 가림 ----
ok(aC.requests['main-216'] && aC.requests['main-216'].from === '15:00', '메모 속 전화번호를 가려도 시간(15시)은 그대로 판정');
ok(!JSON.stringify([wbM, adL]).includes(P.memoPhone) && JSON.stringify(wbM).includes('(연락처)'), '메모 속 전화번호는 판정 전에 "(연락처)"로 가려짐(해석 코드에도 안 들어감)');
// 시트가 날짜 · 시각 값으로 바꿔 둔 메모("11-13" · "9-17" · "14:00")도 시간으로(2026-12-27 본1316 · 신1317: 끝낸 전체재실이 다음 날 또 전체재실)
{ const ser = (m, d) => Math.round((Date.UTC(2026, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
  const vals = [['11-13', ser(11, 13), '11:00~13:00'], ['9-17', ser(9, 17), '09:00~17:00'], ['14:00', 14 / 24, '14:00~16:00'], ['진짜 날짜 12-28', ser(12, 28), ''], ['진짜 날짜 1-3', ser(1, 3), ''], ['수 4', 4, '']];
  const row = v => ['', '', 1, 1, 'A', 0, '1B', '전체재실', v, '완료', '', '', '', '', '', '', '', ''];
  const mk = (tab, rows, at) => ({ range: "'" + tab + "'!" + at, values: rows }), rows = vals.map((x, i) => { const r = row(x[1]); r[5] = 301 + i; return r; });
  const L = CT.learnFromCleanSheet(AD.toWorkbook({ valueRanges: [mk('청소표(본관)', [head['청소표(본관)']], 'A12:R12'), mk('청소표(본관)', rows, 'A13:R24')] }, XLSX));
  vals.forEach((x, i) => { const q = L.requests.main[String(301 + i)], got = q ? q.from + '~' + q.to : ''; ok(got === x[2], '메모 "' + x[0] + '"를 시트가 숫자로 바꿔도 요청 시간 = ' + (x[2] || '없음') + (got === x[2] ? '' : ' (지금 ' + got + ')')); });
  const src = (f, re) => { const m = re.exec(require('fs').readFileSync(ROOT + '/' + f, 'utf8')); return m ? new Function('v', m[1]) : null; };
  const A = src('settle/clean-calc.js', /const memoMd = v => \{(.*)\};\n/), B = src('tools/gsheet-push/Settle.gs', /function csMd_\(v\) \{(.*)\}\n/); let bad = 0; for (let v = 45990; v < 46800; v++) if (A(v) !== AD.memoMd(v) || B(v) !== AD.memoMd(v)) bad++;
  ok(bad === 0 && AD.memoMd(ser(11, 15)) === '11-15', '날짜 → 시간 되돌리기: 정산 두 곳(파일 · 구글)과 같은 답'); }
// 결정 596(0118): 청소표에 있는 호수끼리 띄어 쓴 메모는 보일 글에서 가리지 않음 — 판정에 쓰는 값은 예전 규칙 그대로
{ const row = (no, m) => { const r = Array(18).fill(''); r[4] = 'A'; r[5] = no; r[6] = '1B'; r[7] = '재실청소'; r[8] = m; return r; }, mk = (rows, at) => ({ range: "'청소표(본관)'!" + at, values: rows });
  const wbR = AD.toWorkbook({ valueRanges: [mk([head['청소표(본관)']], 'A12:R12'), mk([row(301, '301 302 방 옮김'), row(302, '13-21 301'), row(303, '010 0000 0000\n수건 4장'), row(304, '1301 9999')], 'A13:R16')] }, XLSX), L = CT.learnFromCleanSheet(wbR), x = globalThis.OPS.Rooms.cleanFrom(L, bm).memoTxt;
  ok(x['main-301'] === '301 302 방 옮김' && x['main-302'] === '13-21 301' && x['main-303'] === '(연락처)\n수건 4장' && x['main-304'] === '(연락처)', '메모 글: 호수 둘 · 시간 + 호수는 그대로, 전화는 가림 ' + JSON.stringify(x));
  ok(!JSON.stringify([wbR, L]).includes('010 0000') && L.requests.main['302'] && L.requests.main['302'].from === '13:00', '전화는 해석 전에 가려짐 · 요청 시간은 예전 그대로'); }
// 642: 완료 칸이 「노쇼」뿐인 방만 noshow = 1(글은 저장하지 않음). 「완료(노쇼)」처럼 정비한 방 · 메모에만 적힌 노쇼는 아님
{ const row = (no, m, dn) => { const r = Array(18).fill(''); r[4] = 'A'; r[5] = no; r[6] = '1B'; r[7] = '객실청소'; r[8] = m; r[9] = dn; return r; };
  const w = AD.toWorkbook({ valueRanges: [{ range: "'청소표(본관)'!A12:R12", values: [head['청소표(본관)']] }, { range: "'청소표(본관)'!A13:R18", values: [row(301, '', '노쇼'), row(302, '', ' 노 쇼 확인'), row(303, '', '완료(노쇼)'), row(304, '노쇼', ''), row(305, '', 'No-show'), row(306, '', '완료'), row(307, '', '노쇼X'), row(308, '', '노쇼 아님'), row(309, '', '노쇼→입실'), row(310, '', '노쇼 취소'), row(311, '', '노쇼 후 입실'), row(312, '', '노쇼?')] }] }, XLSX);
  const x = AD.patchOf(globalThis.OPS.Rooms.cleanFrom(CT.learnFromCleanSheet(w), bm)).noshow;
  ok(Object.keys(x).sort().join() === 'main-301,main-302,main-305' && Object.values(x).every(v => v === 1), '완료 칸이 「노쇼」뿐일 때만 노쇼로 읽음(노쇼X · 아님 · →입실 · 취소 · ? 는 아님) ' + JSON.stringify(x)); }
const patch = AD.patchOf(aC), pj = JSON.stringify(Object.assign({}, patch, { memoTxt: {} }));
const memoBits = ['정비 부탁', '수건 4장', '고정', '퇴실 완료', '※확인', '문자 주세요', '(연락처)', '손님폰', '전체 12/1'];
ok(Object.keys(patch).sort().join() === 'assign,cleanSheet,cleanType,date,memoFlag,memoTxt,noshow,requests' && !memoBits.some(b => pj.includes(b)), '저장할 값(cleanSheet · assign · requests · cleanType · memoFlag)에 메모 글이 없음 — 시간대 · 1만');
ok(Object.keys(patch.memoFlag).length >= 1 && Object.values(patch.memoFlag).every(v => v === 1) && patch.memoFlag['main-216'] === 1 && Object.keys(patch.memoFlag).every(k => patch.cleanSheet[k]), '0060 메모 있음: 메모 칸에 글이 있는 방 = 1(글 없음), 청소 종류가 있는 방만: ' + Object.keys(patch.memoFlag).length + '실');
ok(patch.memoTxt['main-216'] && Object.keys(patch.memoTxt).sort().join() === Object.keys(patch.memoFlag).sort().join() && !JSON.stringify(patch.memoTxt).includes(P.memoPhone), '0118 메모 글(결정 596): 메모 있는 방마다, 전화번호는 가려짐');
ok(Object.keys(AD.patchOf(nC).memoTxt).length === 0 && Object.keys(AD.patchOf(nC).memoFlag).length === 0, '메모 칸을 받지 않으면(Q1 전) 메모 있음도 0실');
ok(patch.cleanType['main-206'] === '1C' && patch.cleanType['main-208'] === '1B-1' && patch.cleanType['annex-1002'] === 'Studio Double' && Object.keys(patch.cleanType).length === Object.keys(patch.cleanSheet).length, '0051 객실구분 = 시트 글자 그대로(1C · 1B-1 · Studio Double), 청소 종류가 있는 방마다: ' + JSON.stringify(patch.cleanType).slice(0, 120));
ok(Object.values(patch.requests).every(r => Object.keys(r).sort().join() === 'from,to'), '재실 요청은 from · to만 저장');
// 로그 · 오류 글에 칸 값이 없음: 어댑터가 내는 오류 · 머리글 안내 글에는 칸 위치와 머리글만
const msgs = []; try { AD.toWorkbook({ valueRanges: [{ range: '잘못된 범위', values: [[P.memoPhone]] }] }, XLSX); } catch (e) { msgs.push(e.message); }
const bad = JSON.parse(JSON.stringify(head)); bad['청소표(본관)'][3] = P.phone; msgs.push(AD.checkHeader(null, bad).why.join(' '));
ok(msgs.length === 2 && !msgs.some(m => m.includes(P.memoPhone)), '오류 글에 받은 칸 값이 없음(범위 오류)');
ok(/D12/.test(msgs[1]) && /값 숨김/.test(msgs[1]) && !msgs[1].includes(P.phone), '머리글 다름 안내: 칸 위치는 알리되 값처럼 보이는 글자(전화번호)는 숨김');

// ---- 시험 환경 이름 바꾸기(Q5 = 다) ----
const fa = AD.fakeAssign(aC.assign);
ok(!/가짜/.test(JSON.stringify(fa)) && fa['main-208'].split(' / ').length === 2 && fa['main-206'] === fa['main-214'], '시험 환경: 담당 이름 → 직원n(같은 사람 = 같은 번호, 여러 명은 사람마다)');
ok(JSON.stringify(AD.fakeAssign(aC.assign)) === JSON.stringify(fa), '시험 환경: 실행마다 같은 번호');

// 운영에서 켜지지 않음: 운영 주소면 비밀이 "1"이어도 끔, 주소가 없거나 다르면 끔, 시험 주소 + "1"일 때만 켬
const PROD = 'https://vtlzettgvppkjrvipvyj.supabase.co', STG = 'https://vgdavojjtfchdlfzngtk.supabase.co';
ok(!AD.fakeNamesOn({ SUPABASE_URL: PROD, OPS_FAKE_NAMES: '1' }) && !AD.fakeNamesOn({ SUPABASE_URL: PROD }), '운영 주소: 이름 바꾸기 꺼짐(비밀이 잘못 "1"이어도)');
ok(!AD.fakeNamesOn({}) && !AD.fakeNamesOn({ SUPABASE_URL: 'https://example.supabase.co', OPS_FAKE_NAMES: '1' }) && !AD.fakeNamesOn({ SUPABASE_URL: 'https://vgdavojjtfchdlfzngtk.supabase.co.evil.test', OPS_FAKE_NAMES: '1' }), '주소 없음 · 다른 주소 · 비슷한 주소: 꺼짐');
ok(AD.fakeNamesOn({ SUPABASE_URL: STG }) && AD.fakeNamesOn({ SUPABASE_URL: STG, OPS_FAKE_NAMES: '1' }) && !AD.fakeNamesOn({ SUPABASE_URL: STG, OPS_FAKE_NAMES: '0' }), '시험 주소: 기본 켜짐(비밀 "0"이면 끔)');
const cfg = require('fs').readFileSync(ROOT + '/web/config.js', 'utf8');
ok(cfg.includes('vtlzettgvppkjrvipvyj') && cfg.includes('vgdavojjtfchdlfzngtk'), '어댑터의 운영 · 시험 주소 = web/config.js와 같음');

console.log(fail ? '구글 청소표 어댑터: 실패 ' + fail : '구글 청소표 어댑터: 통과');
process.exit(fail ? 1 : 0);
