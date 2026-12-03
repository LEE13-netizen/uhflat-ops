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

// ---- 3) 2026-12-03 환불 대기 · 처리 예정일 · 아직 안 끝난 것 전체 · 직원이 직접 올리기 ----
(async () => {
  rec('유형: ⑪ 환불 대기 → "환불 대기" · ⑨는 그대로', NA.reType(NA.RE_TYPES[10]) === '환불 대기' && NA.reType(NA.RE_TYPES[8]) === '취소건이 매출로 남음' && NA.RE_TYPES.length === 11, NA.reType(NA.RE_TYPES[10]));
  const who = { uid: 'u-staff-1', name: '야간A' }, NOW = Date.UTC(2026, 11, 4, 16, 0);   // 12/5 01:00(한국)
  const ff = o => NA.fromForm('re', Object.assign({ date: '2026-12-04', room: '1203', type: NA.RE_TYPES[10], platform: '아고다', content: '무료 취소 · 환불 대기', amount: '180000', dir: '감소', status: '미해결' }, o), who, NOW);
  const r1 = ff({ due: '2026-12-18' });
  rec('직접 적기: 환불 대기 + 처리 예정일 저장', r1.type === '환불 대기' && r1.due === '2026-12-18' && r1.amt === 180000 && r1.dir === '-' && r1.s === 'open' && r1.uid === 'u-staff-1', JSON.stringify({ t: r1.type, due: r1.due }));
  const thr = f => { try { f(); return ''; } catch (e) { return e.message; } };
  rec('처리 예정일이 기록 날짜보다 앞서면 막음 · 모양이 틀리면 막음', /앞섭니다/.test(thr(() => ff({ due: '2026-12-01' }))) && /확인해/.test(thr(() => ff({ due: '12/18' }))) && ff({ due: '' }).due === '', '');
  // 아직 안 끝난 것 전체: 달과 상관없이, 보류 포함, 해결은 뺌
  const I = (id, date, s, amt, dir, o) => Object.assign({ id, src: 're', date, s, amt, dir, ch: '아고다', type: '환불 대기', room: '1', content: 'c' }, o);
  const all = [I('a', '2026-10-20', 'hold', 100000, '-'), I('b', '2026-11-28', 'open', 50000, '+', { ch: '부킹닷컴' }), I('c', '2026-12-04', 'open', 180000, '-', { due: '2026-12-18' }), I('d', '2026-11-10', 'chk', 70000, '', { due: '2026-11-30' }),
    I('e', '2026-11-05', 'done', 999999, '-'), { id: 'f', src: 'cp', date: '2026-12-01', s: 'chk', amt: 0, dir: '', type: '컴플레인 · 소음', cat: '컴플레인' }];
  const O = NA.openAll(all, Date.UTC(2026, 11, 9, 3, 0), '2026-12');   // 12/9 기준
  rec('모아보기: 해결 뺀 5건 · 보류 포함 · 예정일 지난 것 맨 위 → 오래된 것', O.n === 5 && O.L.map(x => x.id).join('') === 'dabfc' && O.hold === 1 && O.over === 1 && O.re === 4 && O.cp === 1, O.L.map(x => x.id + ':' + x.age).join(' '));
  rec('모아보기: 며칠째 · 넘어온 것 · 금액(+50,000 −280,000 · 방향 미기록 70,000 별도)', O.L.find(x => x.id === 'c').age === 5 && O.L.find(x => x.id === 'a').age === 50 && O.carried === 3 && O.net === -230000 && O.undir === 70000 && O.oldest === 50 && O.old30 === 1 && O.noDue === 2, JSON.stringify({ net: O.net, ud: O.undir, car: O.carried, nd: O.noDue }));
  rec('모아보기: 예정일까지 남은 날 · 채널별', O.L.find(x => x.id === 'c').left === 9 && O.L.find(x => x.id === 'c').over === false && O.byCh.map(g => g.k + g.n).join() === '아고다3,부킹닷컴1', O.byCh.map(g => g.k + g.n).join());
  const head = NA.openHeadline(O), txt = NA.openText(O);
  rec('한 줄: 5건 · −230,000원 · 예정일 지남 1건 · 넘어온 것 3건 · 50일째', /5건/.test(head) && /−230,000원/.test(head) && /방향 미기록 70,000원/.test(head) && /예정일 지남 1건/.test(head) && /넘어온 것 3건/.test(head) && /50일째/.test(head), head);
  rec('보고서 글: 줄마다 발생일·며칠째·예정일(지남)·상태 · 해결된 건 없음', txt.split('\n').filter(l => /^\d+\/\d+\t/.test(l)).length === 5 && /11\/30\(지남\)/.test(txt) && /12\/18/.test(txt) && /보류/.test(txt) && !/999,999/.test(txt), '');
  rec('안 끝난 것이 없으면 보고서에 넣지 않음', NA.openText(NA.openAll([I('e', '2026-11-05', 'done', 1, '-')], NOW, '2026-12')) === '' && /없음/.test(NA.openHeadline(NA.openAll([], NOW, '2026-12'))), '');
  // 가짜 저장소: addOnce(이미 있으면 false) · merge · mergeIf · get. hidden = 내게 안 보이는(남이 올린) 문서 → get은 null, merge는 권한 오류
  const mk = () => { const db = { naIssue: {}, naImport: {}, naErr: {} }, hidden = new Set(); return { db, hidden,
    addOnce: async (c, id, d) => { if (db[c][id]) return false; db[c][id] = JSON.parse(JSON.stringify(d)); return true; },
    get: async (c, id) => hidden.has(id) ? null : (db[c][id] ? Object.assign({ id }, db[c][id]) : null),
    merge: async (c, id, d) => { if (hidden.has(id)) throw new Error('row-level security'); const cur = db[c][id] || {}; db[c][id] = Object.assign({}, cur, JSON.parse(JSON.stringify(d)), { log: (d.log || []).concat(cur.log || []) }); },
    mergeIf: async (c, id, d, cond) => { const cur = db[c][id]; if (!cur || hidden.has(id) || (cur.uAt == null ? null : cur.uAt) !== cond.uAt) return false; db[c][id] = Object.assign({}, cur, JSON.parse(JSON.stringify(d)), { log: (d.log || []).concat(cur.log || []) }); return true; } }; };
  const F = (recs, at) => JSON.stringify({ kind: 'uhc-staff-export', v: 1, by: '야간A', device: 'devA', exportedAt: at, shiftDate: '2026-12-04', records: { reservationErrors: recs, nightComplaints: [] } });
  const S1 = mk(), recs = [R0({ localId: 'r1', date: '2026-12-04', amount: 180000, impactDir: '감소', type: '⑨ 취소건 누락(플랫폼 취소인데 시트에 매출로 남음)' }), R0({ localId: 'r2', date: '2026-12-04', amount: 30000 })];
  const own = { uid: 'u-staff-1' }, list = S => Object.entries(S.db.naIssue).filter(([, v]) => v.uid === own.uid).map(([id, v]) => Object.assign({ id }, v));
  let res = await NA.apply(S1, NA.plan(NA.parse(F(recs, NOW), 'a.json'), list(S1)), '야간A', own);
  const docs = Object.values(S1.db.naIssue), imp = Object.values(S1.db.naImport)[0];
  rec('직원이 직접 올림: 기록 2건에 올린 사람 계정 · 받은 파일 한 줄(직원 직접)', res.new === 2 && !res.dup && docs.length === 2 && docs.every(d => d.uid === 'u-staff-1' && d.dev === 'devA' && d.firstFile.file === 'a.json') && imp.uid === 'u-staff-1' && imp.self === true && imp.shift === '2026-12-04', JSON.stringify(res));
  res = await NA.apply(S1, NA.plan(NA.parse(F(recs, NOW), 'a.json'), list(S1)), '야간A', own);
  rec('같은 파일 다시: 새 줄 없음 · 다시 올림 1회', res.new === 0 && res.same === 2 && res.again === true && Object.keys(S1.db.naIssue).length === 2 && Object.values(S1.db.naImport)[0].again === 1, JSON.stringify(res));
  const recs2 = [Object.assign({}, recs[0], { status: '해결', updatedAt: 99 }), recs[1]];
  res = await NA.apply(S1, NA.plan(NA.parse(F(recs2, NOW + 1000), 'b.json'), list(S1)), '야간A', own);
  const d1 = S1.db.naIssue[NA.docId('devA', 'r1')];
  rec('나이트 오딧에서 고친 기록: 덮어쓰고 이력 · 올린 사람 그대로', res.upd === 1 && d1.s === 'done' && d1.uid === 'u-staff-1' && d1.log[0].act === '정정' && d1.lastFile.file === 'b.json', JSON.stringify(res));
  // 다른 사람이 먼저 올린 기록(내게 안 보임) → 겹쳐 저장하지 않고 센다 · 받은 파일 문서도 남의 것이면 오류 없이 끝남
  const S2 = mk(); await NA.apply(S2, NA.plan(NA.parse(F(recs, NOW), 'a.json'), []), '관리자');
  Object.keys(S2.db.naImport).forEach(k => S2.hidden.add(k));
  res = await NA.apply(S2, NA.plan(NA.parse(F(recs.concat([R0({ localId: 'r3', date: '2026-12-04', amount: 1 })]), NOW), 'a.json'), list(S2)), '야간B', { uid: 'u-staff-2' });
  rec('남이 먼저 올린 기록: 겹침 2건으로 세고 새 것 1건만 저장 · 남의 기록은 그대로', res.new === 1 && res.dup === 2 && !res.conflict && res.others === true && !S2.db.naIssue[NA.docId('devA', 'r1')].uid && S2.db.naIssue[NA.docId('devA', 'r3')].uid === 'u-staff-2' && !Object.values(S2.db.naImport)[0].uid, JSON.stringify(res));
  // 상태 · 처리 예정일(파일로 받은 기록에도)
  const x1 = Object.assign({ id: NA.docId('devA', 'r2') }, S1.db.naIssue[NA.docId('devA', 'r2')]);
  await NA.setDue(S1, x1, '2026-12-18', { name: '관리자' }, NOW + 5000);
  const d2 = S1.db.naIssue[x1.id];
  rec('처리 예정일: 그 칸과 이력만 바뀜(수정 시각은 그대로 → 파일 다시 받아도 안 지워짐)', d2.due === '2026-12-18' && d2.uAt === x1.uAt && d2.log[0].act === '예정일' && d2.uid === 'u-staff-1', JSON.stringify({ due: d2.due, uAt: d2.uAt }));
  res = await NA.apply(S1, NA.plan(NA.parse(F(recs2, NOW + 9000), 'c.json'), list(S1)), '야간A', own);
  rec('파일을 다시 올려도 처리 예정일이 남음', S1.db.naIssue[x1.id].due === '2026-12-18' && res.same === 2, JSON.stringify(res));
  await NA.setStatus(S1, Object.assign({ id: x1.id }, S1.db.naIssue[x1.id]), '해결', { name: '관리자' }, NOW + 6000);
  rec('상태 해결: 끝난 때(doneAt) 남음 · 모아보기에서 빠짐', S1.db.naIssue[x1.id].s === 'done' && S1.db.naIssue[x1.id].doneAt === NOW + 6000 && NA.openAll(list(S1), NOW, '2026-12').n === 0, '');
  // 야간 파트 함께 보기(0023): 동료·관리자가 올린 기록이 보이는 사람이 다시 올리거나 상태를 바꿔도 처음 올린 사람의 기록으로 남는다
  const S3 = mk(), allOf = S => Object.entries(S.db.naIssue).map(([id, v]) => Object.assign({ id }, v)), u2 = { uid: 'u-staff-2' };
  await NA.apply(S3, NA.plan(NA.parse(F(recs, NOW), 'a.json'), []), '야간A', own);
  res = await NA.apply(S3, NA.plan(NA.parse(F(recs, NOW), 'a.json'), allOf(S3)), '야간B', u2);
  const imp3 = Object.values(S3.db.naImport)[0];
  rec('야간 파트: 동료가 올린 파일을 다시 올림 → 겹침 없이 "이미 올린 기록" · 받은 파일 주인 그대로', res.new === 0 && res.same === 2 && !res.dup && !res.others && imp3.uid === 'u-staff-1' && imp3.again === 1 && imp3.lastAdmin === '야간B', JSON.stringify(res));
  res = await NA.apply(S3, NA.plan(NA.parse(F(recs2, NOW + 1000), 'b.json'), allOf(S3)), '야간B', u2);
  const d3 = S3.db.naIssue[NA.docId('devA', 'r1')];
  rec('야간 파트: 나이트 오딧에서 고친 내용을 동료가 올려도 반영 · 기록 주인은 처음 올린 사람 · 이력에 올린 사람', res.upd === 1 && d3.s === 'done' && d3.uid === 'u-staff-1' && d3.log[0].act === '정정' && d3.log[0].who === '야간B' && S3.db.naIssue[NA.docId('devA', 'r2')].uid === 'u-staff-1', JSON.stringify(res));
  const x3 = Object.assign({ id: NA.docId('devA', 'r2') }, S3.db.naIssue[NA.docId('devA', 'r2')]);
  await NA.setStatus(S3, x3, '해결', { name: '야간B', uid: 'u-staff-2' }, NOW + 7000); await NA.setDue(S3, x3, '2026-12-18', { name: '야간B', uid: 'u-staff-2' }, NOW + 7001);
  const d4 = S3.db.naIssue[x3.id];
  rec('야간 파트: 동료 기록의 상태 · 처리 예정일을 바꿔도 주인 그대로 · 이력에 바꾼 사람', d4.s === 'done' && d4.due === '2026-12-18' && d4.uid === 'u-staff-1' && d4.log[0].who === '야간B' && d4.log[1].who === '야간B', JSON.stringify({ s: d4.s, uid: d4.uid }));
  const S4 = mk(); await NA.apply(S4, NA.plan(NA.parse(F(recs, NOW), 'a.json'), []), '관리자');
  res = await NA.apply(S4, NA.plan(NA.parse(F(recs2, NOW + 1000), 'a.json'), allOf(S4)), '야간B', u2);
  rec('야간 파트: 관리자가 올린 기록을 고쳐 올려도 직원 것으로 바뀌지 않음(받은 파일 줄도)', res.upd === 1 && !S4.db.naIssue[NA.docId('devA', 'r1')].uid && S4.db.naIssue[NA.docId('devA', 'r1')].s === 'done' && Object.values(S4.db.naImport).every(i => !i.uid || i.uid === 'u-staff-2') && !Object.values(S4.db.naImport).find(i => i.file === 'a.json' && i.exportedAt === NOW).uid, JSON.stringify(res));
  // 기입 오류자는 따로(0024): 야간 기록 문서 · 이력에는 남기지 않고 naErr(같은 번호)에 저장. 볼 수 없는 기록은 비교하지 않는다
  const S5 = mk(), eRecs = [R0({ localId: 'e1', date: '2026-12-04', amount: 1000, errorBy: '홍길동' }), R0({ localId: 'e2', date: '2026-12-04', amount: 2000 })];
  const joined = (S, can) => NA.withErr(allOf(S), Object.entries(S.db.naErr).map(([id, v]) => Object.assign({ id }, v)), can);
  res = await NA.apply(S5, NA.plan(NA.parse(F(eRecs, NOW), 'e.json'), []), '야간A', own);
  const e1 = NA.docId('devA', 'e1'), e2 = NA.docId('devA', 'e2');
  rec('기입 오류자: 야간 기록 문서에는 없고 naErr에 주인 계정과 함께 저장(없는 기록은 문서를 만들지 않음)', res.new === 2 && !('errBy' in S5.db.naIssue[e1]) && !JSON.stringify(S5.db.naIssue).includes('홍길동') && S5.db.naErr[e1].errBy === '홍길동' && S5.db.naErr[e1].uid === 'u-staff-1' && !S5.db.naErr[e2], JSON.stringify(S5.db.naErr[e1] && { e: S5.db.naErr[e1].errBy, u: S5.db.naErr[e1].uid }));
  rec('붙여 보기: 볼 수 있는 기록에만 기입 오류자가 붙음(동료 화면 = 빈 값)', joined(S5).find(x => x.id === e1).errBy === '홍길동' && joined(S5, () => false).find(x => x.id === e1).errBy === '' && joined(S5).find(x => x.id === e2).errBy === '', '');
  res = await NA.apply(S5, NA.plan(NA.parse(F(eRecs, NOW), 'e.json'), joined(S5)), '야간A', own);
  rec('같은 파일 다시(본인): 바뀐 것 없음', res.same === 2 && res.upd === 0, JSON.stringify(res));
  const eRecs2 = [Object.assign({}, eRecs[0], { errorBy: '김철수', updatedAt: 50 }), eRecs[1]];
  res = await NA.apply(S5, NA.plan(NA.parse(F(eRecs2, NOW + 1), 'e2.json'), joined(S5, () => false), () => false), '야간B', u2);
  rec('동료가 다시 올림(기입 오류자를 못 보는 사람): 기입 오류자는 비교 · 저장하지 않음', res.upd === 0 && res.same === 2 && S5.db.naErr[e1].errBy === '홍길동', JSON.stringify(res));
  res = await NA.apply(S5, NA.plan(NA.parse(F(eRecs2, NOW + 1), 'e2.json'), joined(S5)), '관리자');
  rec('관리자가 올림: 기입 오류자만 바뀜 → naErr만 고침 · 야간 기록 이력에는 흔적 없음 · 주인 그대로', res.upd === 1 && S5.db.naErr[e1].errBy === '김철수' && S5.db.naErr[e1].uid === 'u-staff-1' && S5.db.naErr[e1].log[0].ch[0][1] === '홍길동' && !JSON.stringify(S5.db.naIssue).match(/홍길동|김철수|errBy/), JSON.stringify(res));
  const S6 = mk(), who6 = { uid: 'u-staff-1', name: '야간A' };
  const f6 = NA.fromForm('re', { date: '2026-12-04', room: '905', type: NA.RE_TYPES[10], platform: '아고다', content: '환불 대기 건', amount: '180000', dir: '감소', status: '미해결', errorBy: '홍길동', due: '2026-12-18' }, who6, NOW);
  const sv = await NA.saveDirect(S6, f6, who6, null, NOW);
  rec('직접 적기: 기입 오류자는 naErr에만 · 야간 기록에는 없음', sv.kind === 'new' && !('errBy' in S6.db.naIssue[sv.id]) && S6.db.naErr[sv.id].errBy === '홍길동' && S6.db.naErr[sv.id].uid === 'u-staff-1', '');
  const prev6 = joined(S6).find(x => x.id === sv.id);
  const f7 = NA.fromForm('re', { date: '2026-12-04', room: '905', type: NA.RE_TYPES[10], platform: '아고다', content: '환불 대기 건', amount: '180000', dir: '감소', status: '미해결', errorBy: '', due: '2026-12-18' }, who6, NOW + 10, prev6);
  const sv2 = await NA.saveDirect(S6, f7, who6, prev6, NOW + 10);
  rec('직접 적은 기록 고치기: 기입 오류자만 지움 → naErr만 바뀜 · 야간 기록 이력에 흔적 없음', sv2.kind === 'upd' && S6.db.naErr[sv.id].errBy === '' && S6.db.naIssue[sv.id].log.length === 1 && !JSON.stringify(S6.db.naIssue).match(/홍길동|errBy/), JSON.stringify({ k: sv2.kind, log: S6.db.naIssue[sv.id].log.length }));
  rec('잘못된 파일 안내에 새 이름("OPS로 자료 전달")', /OPS로 자료 전달/.test(thr(() => NA.parse('{"a":1}', 'x.json'))), '');
  console.log(fail ? `SOME FAIL (${fail})` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[ERROR] ' + (e.stack || e)); process.exit(1); });
