// 정산 계산 시험(2026-12-02 정산 감사 뒤): 월 매출(js/sales.js)과 나이트 오딧 가져오기(js/naudit.js)
//   가상 시트를 코드로 만들어 넣는다(운영 자료 없음). 실행: node settle-test.js <저장소 경로>  (xlsx 0.18.5가 이 폴더 node_modules에 있어야 함)
const X = require('xlsx'), ROOT = process.argv[2];
globalThis.window = undefined;
require(ROOT + '/js/sales.js'); require(ROOT + '/js/naudit.js');
const SL = globalThis.OPS.Sales, NA = globalThis.OPS.NA;
let fail = 0; const rec = (name, ok, note) => { if (!ok) fail++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${note ? ' — ' + note : ''}`); };
const serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const AG = 'EA9999', BK = '6D9EEB', ST = '00FFFF';
// 시트 만들기: 날짜 줄 = 4행(0부터 3), 호수 열 = E(4), 날짜 열 = L(11)부터 10/1~12/31
function sheet(opts) {
  const ws = {}, merges = [], C0 = 11, D0 = serial('2026-10-01'), N = 92;
  const put = (r, c, cell) => { ws[X.utils.encode_cell({ r, c })] = cell; };
  const col = iso => C0 + serial(iso) - D0, L = c => X.utils.encode_col(c);
  put(3, 4, { t: 's', v: '호수' });
  for (let i = 0; i < N; i++) put(3, C0 + i, opts.textDates && i % 2 ? { t: 's', v: 'x' } : { t: 'n', v: D0 + i });
  const rooms = ['201', '202', '203', '204', '205', '206', '207', '208'];      // 6~13행
  rooms.forEach((no, i) => put(5 + i, 4, { t: 's', v: no }));
  put(13, 4, { t: 's', v: 'B101' });                                           // 14행: 호수 형식이 다른 줄
  put(15, 9, { t: 's', v: '매출 반영\n카드 : 합산 기입 O' }); put(18, 9, { t: 's', v: '매출 미반영' });   // 기타 결제 16~18행
  const amt = (r, iso, v, hex, cm, w) => { const c = col(iso); put(r, c, Object.assign({ t: typeof v === 'number' ? 'n' : 's', v }, hex ? { s: { patternType: 'solid', fgColor: { rgb: 'FF' + hex } } } : {}, cm ? { c: [{ t: cm }] } : {})); if (w > 1) merges.push({ s: { r, c }, e: { r, c: c + w - 1 } }); };
  // 범례 칸(색표) + 수식
  [['아고다', AG], ['부킹닷컴', BK], ['스테이션', ST]].forEach(([n, h], i) => put(29 + i, 10, { t: 's', v: n, s: { patternType: 'solid', fgColor: { rgb: 'FF' + h } } }));
  const c1 = col('2026-11-01'), c2 = col('2026-11-30');
  for (let c = c1; c <= c2; c++) put(29, c, { t: 'n', v: 0, f: `sumBGColoredCells(${L(c)}8:${L(c)}18,$K$30)` });   // 일별 줄: 8~18행(객실 6·7행을 빼먹음)
  put(22, c1 + 3, { t: 'n', v: 0, f: `sumBGCOLORedCells($${L(c1)}$${opts.monthFrom || 6}:$${L(c2)}$18,$K$30)` });     // 월 집계표: 6~18행(정상) 또는 opts.monthFrom
  if (opts.book !== false) {
    put(23, c1 + 5, { t: 'n', v: 1000, f: `sum($${L(c1)}$6:$${L(c2)}$18)` });
    put(24, c1 + 5, { t: 'n', v: 238, f: `counta($E$6:$E$13)*30-SUMPRODUCT(COUNTIF($${L(c1)}$6:$${L(c2)}$13,{"객실보수","VIP"}))` });
    put(25, c1 + 5, { t: 'n', v: 230, f: `counta($E$6:$E$13)*30-SUMPRODUCT(COUNTIF($${L(c1)}$6:$${L(c2)}$13,{"객실보수","VIP","none","miss"}))` });
    put(26, c1 + 5, { t: 'n', v: 60, f: `counta($E$6:$E$7)*30-SUMPRODUCT(COUNTIF($${L(c1)}$6:$${L(c2)}$7,{"객실보수","VIP","none","miss"}))` });   // 객실 타입별 작은 표(무시돼야 함)
  }
  amt(5, '2026-11-03', 100000, AG, '아고다 - 가상', 1);                  // 201: 1박
  amt(6, '2026-11-05', 300000, AG, '아고다 - 가상', 3); amt(6, '2026-11-08', 0, AG, '아고다 - 가상 연장 0원', 2);   // 202: 3박 + 0원 2박
  amt(7, '2026-11-10', 150000, BK, '부킹 - 가상', 1); amt(7, '2026-11-11', -50000, BK, '부킹 - 부분 환불', 1);       // 203: 환불(음수)
  amt(8, '2026-11-12', '150,000', AG, '아고다 - 글자 금액', 1);           // 204: 글자로 적힌 금액
  amt(8, '2026-11-13', 'none', null, null, 1);                            // 204: 상태 표기(알리지 않음)
  amt(13, '2026-11-14', 500000, AG, '아고다 - 호수 B101', 1);             // 호수 형식이 다른 줄
  amt(9, '2026-11-15', 160000, AG, '아고다 - 세로 병합', 1); merges.push({ s: { r: 9, c: col('2026-11-15') }, e: { r: 10, c: col('2026-11-15') } });   // 205·206 세로 병합
  amt(11, '2026-11-29', 400000, AG, '아고다 - 월 경계', 4);               // 207: 11/29~12/2 한 칸
  amt(15, '2026-11-20', 20000, '3D85C6', '카드키 분실', 1);               // 기타 결제
  amt(16, '2026-11-20', '30,000원', '3D85C6', '레이트 체크아웃', 1);      // 기타 결제 줄의 글자 금액
  amt(18, '2026-11-22', 999999, '3D85C6', '선결제', 1);                   // 매출 미반영
  ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 40, c: C0 + N } }); ws['!merges'] = merges;
  return ws;
}
const run = (names, opts) => { const wb = { SheetNames: names, Sheets: {} }; names.forEach(n => { wb.Sheets[n] = sheet(opts || {}); }); return SL.fromWorkbook(wb, X); };
const docOf = (r, ym) => { const d = { ym }; r.blds.forEach(b => { if ((r.months[ym] || {})[b]) d[b] = Object.assign({}, r.months[ym][b], { info: r.info[b] }); }); return d; };

// ---- 1) 월 매출 ----
let r = run(['2026(본관)']), B = r.months['2026-11'].main, S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
const ag = B.rooms['아고다'], bk = B.rooms['부킹닷컴'];
rec('금액: 아고다 960,000(글자 금액·호수 없는 줄 제외) · 부킹 100,000(환불 −50,000 반영)', ag[0] === 960000 && bk[0] === 100000, `${ag[0]} / ${bk[0]}`);
rec('판매 박: 0원 연박 칸 포함(아고다 1+3+2+1+4 = 11) · 음수 칸은 박에 안 넣음(부킹 1)', ag[2] === 11 && bk[2] === 1 && B.zero.n === 1 && B.zero.w === 2 && B.neg.n === 1 && B.neg.amt === -50000, `아고다 ${ag[2]}박 · 부킹 ${bk[2]}박 · 0원 ${B.zero.w}박`);
rec('칸 수는 금액 칸만(0원 칸 제외)', ag[1] === 4 && bk[1] === 2, `${ag[1]} / ${bk[1]}`);
rec('글자로 적힌 금액 2칸 180,000원을 알림(상태 표기 none은 알리지 않음)', B.flags.txt.n === 2 && B.flags.txt.amt === 180000 && S.notes.some(n => n.lv === 'hot' && /글자로 적힌 금액 2칸 180,000원/.test(n.t) && /204호 11\/12/.test(n.t)), JSON.stringify(B.flags.txt).slice(0, 120));
rec('호수가 없는 줄의 금액 1칸 500,000원을 알림', B.flags.noRoom.n === 1 && B.flags.noRoom.amt === 500000 && S.notes.some(n => n.lv === 'hot' && /호수가 없는 줄의 금액 1칸 500,000원/.test(n.t) && /14행\("B101"\)/.test(n.t)), JSON.stringify(B.flags.noRoom).slice(0, 120));
rec('세로 병합 1칸을 알림', B.flags.vmerge.n === 1 && S.notes.some(n => /세로로 합친 칸 1칸 160,000원/.test(n.t) && /205호 11\/15\(2줄\)/.test(n.t)), JSON.stringify(B.flags.vmerge).slice(0, 100));
rec('월 경계 한 칸은 시작 달에 전액 + 알림(지금 기준 그대로)', B.flags.cross.n === 1 && !(r.months['2026-12'] || {}).main, JSON.stringify(B.flags.cross.ex));
rec('기타 결제 20,000(글자 금액·매출 미반영 제외)', B.misc.total === 20000 && B.misc.n === 1, String(B.misc.total));
rec('합계 수식: 월 집계표(6~18행)는 정상 → "고칠 것" 없음, 일별 줄(8~18행)은 참고로만', B.fx.m === '6~18' && B.fx.d === '8~18' && B.flags.outF.n === 0 && B.flags.outD.n === 2 && !S.notes.some(n => n.lv === 'hot' && /플랫폼별 수식/.test(n.t)) && S.notes.some(n => n.lv === 'info' && /일별 색 합계 줄\(8~18행\)은 객실 2칸 400,000원/.test(n.t) && /월 집계표 수식\(6~18행\)은 정상/.test(n.t)), JSON.stringify(B.fx) + ' outF ' + B.flags.outF.n + ' outD ' + B.flags.outD.n);
rec('예약표 집계표 값: 판매완료 230 · 판매가능 238(가장 넓은 범위의 수식, 타입별 작은 표는 무시)', B.book && B.book.sold === 230 && B.book.avail === 238 && B.book.rev === 1000 && !B.book.warn, JSON.stringify(B.book));
rec('예약표 기준 지표: OCC = 230/238 · ADR = 총 매출 ÷ 판매완료 · RevPAR = 총 매출 ÷ 판매가능', S.book && S.book.sold === 230 && Math.abs(S.book.occ - 230 / 238) < 1e-9 && Math.abs(S.book.adr - S.total / 230) < 1e-9 && Math.abs(S.book.revpar - S.total / 238) < 1e-9, S.book ? `ADR ${Math.round(S.book.adr)} RevPAR ${Math.round(S.book.revpar)}` : '없음');
rec('달성매출 수식 값(1,000)과 칸 합계가 다르면 알림', S.notes.some(n => n.lv === 'warn' && /달성매출 수식 값 1,000원과 칸 합계 1,080,000원이 다릅니다/.test(n.t)), (S.notes.find(n => /달성매출/.test(n.t)) || {}).t || '없음');
rec('음수 칸 안내', S.notes.some(n => n.lv === 'info' && /음수 금액 1칸 −50,000원/.test(n.t)), '');
rec('보고서 문구에 예약표 기준 한 줄', /판매완료 230박 · 판매가능 238박 · OCC 96\.6%/.test(SL.reportText(S)), '');
// 2026-12-03: 본관 · 신관 따로(각 시트의 월 집계표와 같은 식) + 플랫폼 색 = 예약표 칸 색
{
  const r2 = run(['2026(본관)', '2026(신관)']), S2 = SL.month(docOf(r2, '2026-11'), '2026-11', '2026-12-10');
  const km = SL.bldKpi(S2, 'main'), ka = SL.bldKpi(S2, 'annex'), tm = S2.byB.main.rooms + S2.byB.main.misc;
  rec('동별 지표: 동마다 달성매출 ÷ 그 동 판매완료(합계와 따로)', km.sold === 230 && km.avail === 238 && km.total === tm && Math.abs(km.adr - tm / 230) < 1e-9 && Math.abs(km.revpar - tm / 238) < 1e-9 && ka.sold === 230 && S2.book.sold === 460 && Math.abs(km.total + ka.total - S2.total) < 1e-6, `본관 ADR ${Math.round(km.adr)} 합계 판매완료 ${S2.book.sold}`);
  rec('보고서 문구: 총 매출 줄에 동별 금액 + 동별 지표 줄', /총 매출\t[\d,]+\t[\d,]+\t[\d,]+/.test(SL.reportText(S2)) && /본관: 총 매출 [\d,]+원 · 판매완료 230박/.test(SL.reportText(S2)) && /신관: 총 매출/.test(SL.reportText(S2)), '');
  const S1 = SL.month(docOf(run(['2026(본관)'], { book: false }), '2026-11'), '2026-11', '2026-12-10');
  rec('월 집계표 값이 없는 동: 달성매출만, 나머지는 0(화면에서 "—")', SL.bldKpi(S1, 'main').sold === 0 && SL.bldKpi(S1, 'main').total === S1.total && SL.bldKpi(S1, 'annex').total === 0, JSON.stringify(SL.bldKpi(S1, 'main')));
  rec('플랫폼 색 = 예약표 칸 색(아고다 EA9999 · 부킹닷컴 6D9EEB · 스테이션 00FFFF), 색표에 없으면 빈 값', SL.colorOf('아고다') === '#EA9999' && SL.colorOf('부킹닷컴') === '#6D9EEB' && SL.colorOf('스테이션') === '#00FFFF' && SL.colorOf('미확인') === '' && SL.slotOf('미확인') === 0 && SL.slotOf('아고다') === 1 && SL.MISC_HEX === '#3D85C6', SL.colorOf('아고다'));
  // 2026-12-03: 마감은 동별로 따로
  const sm = SL.snapOf(S2, 'main'), sa = SL.snapOf(S2, 'annex'), both = SL.snapOf(S2);
  rec('동별 스냅샷: 그 동 금액만 · 두 동을 더하면 전체와 같음', sm.bld === 'main' && sm.blds.join() === 'main' && sm.rows.every(r => !r.annex) && sa.rows.every(r => !r.main) && Math.abs(sm.total + sa.total - both.total) < 0.01 && sm.book.sold === 230 && !/"flags"|"ex"|"room"|"notes"/.test(JSON.stringify(sm)), `본관 ${sm.total} 신관 ${sa.total}`);
  rec('동별 차이: 같은 동끼리 같으면 차이 없음 · 본관만 바뀌면 본관에만 차이', SL.diff(sm, SL.snapOf(S2, 'main')).same && (() => { const d3 = docOf(r2, '2026-11'); d3.main = JSON.parse(JSON.stringify(d3.main)); d3.main.rooms['아고다'][0] += 7000; const S3 = SL.month(d3, '2026-11', '2026-12-10'); return SL.diff(sm, SL.snapOf(S3, 'main')).d === 7000 && SL.diff(sa, SL.snapOf(S3, 'annex')).same; })(), '');
  rec('예전(두 동 함께) 스냅샷에서 한 동만 꺼내기: 금액은 그 동 것, 판매완료는 나눌 수 없어 없음', (() => { const p = SL.snapB(both, 'main'); return p.bld === 'main' && Math.abs(p.total - sm.total) < 0.01 && p.book === null && p.joint === true && SL.diff(p, sm).same && SL.snapB(sm, 'annex') === null; })(), '');
  rec('보고서 문구: 마감 기준 줄을 넘기면 요약 문장 바로 아래에, 안 넘기면 예전과 같음', SL.reportText(S2, '정산 마감: 시험').split('\n')[1] === '정산 마감: 시험' && SL.reportText(S2, '정산 마감: 시험').split('\n')[2] === '' && SL.reportText(S2).split('\n')[1] === '', '');
  rec('마감 기록 번호: 달 + 동 + 차수(예전 방식은 달 + 차수)', SL.closeId('2026-11', 1, 'annex') === '2026-11_annex_c1' && SL.closeId('2026-11', 0) === '2026-11_c0', SL.closeId('2026-11', 1, 'annex'));
  rec('색 위 글자: 밝은 색(노랑·연분홍)은 어두운 글자, 짙은 색(B2B 보라)은 흰 글자', SL.lightBg('#FFFF00') && SL.lightBg('#EAD1DC') && !SL.lightBg('#9900FF'), '');
}
// 월 집계표 수식이 객실 줄을 빼먹은 달 → 고칠 것
r = run(['2026(본관)'], { monthFrom: 8 }); B = r.months['2026-11'].main; S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
rec('월 집계표 수식이 8행부터면 "고칠 것": 2칸 400,000원 빠짐', B.fx.m === '8~18' && B.flags.outF.n === 2 && B.flags.outF.amt === 400000 && S.notes.some(n => n.lv === 'hot' && /월 집계표의 플랫폼별 수식\(8~18행\)/.test(n.t) && /2칸 400,000원/.test(n.t)), JSON.stringify(B.flags.outF));
// 집계표 값이 없는 시트 → 금액 칸 기준
r = run(['2026(본관)'], { book: false }); S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
rec('월 집계표 값이 없으면 예약표 기준 지표 없음(금액 칸 기준 12박으로 대신)', S.book === null && S.nights === 12 && S.zeroW === 2 && /판매 12박 · 1박 평균/.test(SL.reportText(S)), `book ${JSON.stringify(S.book)} nights ${S.nights}`);
// 날짜 줄에 글자 날짜
r = run(['2026(본관)'], { textDates: true }); S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
rec('날짜 줄에 날짜가 아닌 칸: 못 읽은 금액을 알림', r.info.main.badCols && r.info.main.badCols.cells > 0 && S.notes.some(n => n.lv === 'hot' && /날짜 줄에 날짜가 아닌 칸/.test(n.t)), JSON.stringify(r.info.main.badCols));
// 연도 시트 2개
r = run(['2026(본관)', '2027(본관)']); S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
rec('연도 시트가 둘이면 최근 해만 읽고 알림', r.sheets.join() === '2027(본관)' && r.info.main.otherYears && r.info.main.otherYears.skipped.join() === '2026' && S.notes.some(n => n.lv === 'warn' && /가장 최근 해\(2027\)만 읽었습니다/.test(n.t)), JSON.stringify(r.info.main.otherYears));
// 예전에 저장된 달(새 칸이 없는 문서)도 그대로 읽힌다
const old = { ym: '2026-09', main: { rooms: { '아고다': [1000, 1, 1] }, misc: { total: 0, n: 0, cats: {} }, miscPlat: {}, flags: { outF: { n: 3, amt: 500 }, unk: { n: 0, amt: 0, ex: [] }, mism: { n: 0, amt: 0, ex: [] }, cross: { n: 0, amt: 0, ex: [] }, byText: { n: 0, amt: 0, ex: [] } }, info: { fx: '20~154', rooms: '6~142' } } };
let So = null, err = ''; try { So = SL.month(old, '2026-09', '2026-12-10'); } catch (e) { err = e.message; }
rec('예전에 저장된 달: 오류 없이 읽고 예전 알림 문구 유지', !!So && So.total === 1000 && So.book === null && So.notes.some(n => /시트 하단 합계 수식\(20~154행\)/.test(n.t)), err);

// ---- 1-1) 정산 마감: 스냅샷과 차이 ----
r = run(['2026(본관)']); S = SL.month(docOf(r, '2026-11'), '2026-11', '2026-12-10');
const snap0 = SL.snapOf(S), txt0 = JSON.stringify(snap0);
rec('마감 스냅샷: 합계만 보관(플랫폼별 금액 · 기타 결제 · 판매완료) — 호수·특이사항·코멘트 없음', snap0.total === S.total && snap0.rows.some(x => x.k === '아고다' && x.main === 960000) && snap0.misc === 20000 && snap0.book.sold === 230 && !/"flags"|"ex"|"room"|"notes"/.test(txt0), txt0.slice(0, 140));
rec('같은 숫자면 차이 없음', SL.diff(snap0, SL.snapOf(S)).same === true, '');
const d2 = docOf(r, '2026-11'); d2.main = JSON.parse(JSON.stringify(d2.main)); d2.main.rooms['아고다'][0] += 12345; d2.main.rooms['야놀자'] = [50000, 1, 1]; d2.main.misc.total -= 20000; d2.main.misc.cats = {};
const df = SL.diff(snap0, SL.snapOf(SL.month(d2, '2026-11', '2026-12-10')));
rec('바뀐 숫자의 차이: 총 +42,345 · 야놀자 +50,000(새 항목) · 기타 결제 −20,000 · 아고다 +12,345(큰 것부터)', df.same === false && df.d === 42345 && df.rows.map(x => x.k + ':' + x.d).join() === '야놀자:50000,기타 결제:-20000,아고다:12345', JSON.stringify(df.rows));
rec('1원 미만 차이는 같은 것으로 봄', (() => { const d3 = docOf(r, '2026-11'); d3.main = JSON.parse(JSON.stringify(d3.main)); d3.main.rooms['아고다'][0] += 0.4; return SL.diff(snap0, SL.snapOf(SL.month(d3, '2026-11', '2026-12-10'))).same; })(), '');
rec('마감 문서 번호: 달 + 차수', SL.closeId('2026-11', 0) === '2026-11_c0' && SL.closeId('2026-11', 2) === '2026-11_c2', '');

// ---- 2) 나이트 오딧 파일 가져오기 ----
const file = recs => JSON.stringify({ kind: 'uhc-staff-export', by: '가상', device: 'devA', exportedAt: Date.UTC(2026, 11, 2, 21, 0), records: { reservationErrors: recs, nightComplaints: [] } });
const R0 = o => Object.assign({ localId: 'L' + Math.random().toString(36).slice(2, 8), date: '2026-12-02', type: '⑦ 이상값/오타', platform: '아고다', room: '1203', content: '가상', status: '미해결', createdAt: 1, updatedAt: 2 }, o);
const p = NA.parse(file([R0({ localId: 'a1', amount: '1,120,000원' }), R0({ localId: 'a2', amount: '약 5만원' }), R0({ localId: 'a3', amountBefore: 300000, amountAfter: 250000, impactDir: '증가' }),
  R0({ localId: 'a4', amountBefore: 300000, amountAfter: 250000 }), R0({ localId: 'a5', amount: 100000, impactDir: '감소' }), R0({ localId: '', amount: 9 }), R0({ localId: 'a7', date: '' })]), 'f.json');
const by = id => p.rows.find(x => x.lid === id);
rec('가져오기: 건너뛴 줄 2 · 금액 못 읽음 1 · 증감 모순 1을 센다', p.meta.skipped === 2 && p.meta.badAmt === 1 && p.meta.dirConflict === 1, JSON.stringify({ s: p.meta.skipped, b: p.meta.badAmt, d: p.meta.dirConflict }));
rec('금액 "약 5만원": 0원 + 확인할 점 표시', by('a2').amt === 0 && /금액을 읽지 못함/.test((by('a2').warn || []).join()), JSON.stringify(by('a2').warn));
rec('증감 모순(전 300,000 → 후 250,000인데 "증가"): 전·후 기준 감소로 세고 표시', by('a3').dir === '-' && by('a3').amt === 50000 && /증감이 정정 전·후/.test((by('a3').warn || []).join()), by('a3').dir + ' ' + JSON.stringify(by('a3').warn));
rec('정상 기록에는 확인할 점 없음', !by('a1').warn && !by('a4').warn && !by('a5').warn && by('a1').amt === 1120000 && by('a4').dir === '-' && by('a5').dir === '-', '');
console.log(fail ? `SOME FAIL (${fail})` : 'ALL PASS');
process.exit(fail ? 1 : 0);
