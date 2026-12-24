// 재검수 ③ C4 — 올린 플랫폼 파일의 받은 줄 = 읽은 줄 + 못 읽은 줄. 못 읽은 줄이 있으면 「정상 완료」가 아니다. 정상 파일(플랫폼 12종, 합계 · 안내 · 빈 줄 · 취소 포함)에서는 경고 0건. 지어낸 값만
//   쓰는 법: node settle-infile-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo, file, HEAD } = L;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const w = L.scr(), E = w.OPS.Settle.recon, d1 = '2026-12-10', d2 = '2026-12-11';
const chk = f => { E.clearPlatforms(); const a = E.addPlatform(f.bytes, f.name), e = E.state().platformFilesData.slice(-1)[0]; return { ch: a.entry && a.entry.channel, rows: e.rows, I: w.SettleInfile.check(E, e) }; };
// 플랫폼마다: 머리, 예약 줄, 취소 줄, 합계 · 안내 줄(그 플랫폼 칸 모양에 맞춘 것). 앞에 제목 줄이 있는 모양(top)도
const P = [
  ['아고다', HEAD, ['1800000001', 100000, 'X Y', 100000, d1, d2, '확정'], ['1800000002', 0, 'X Y', 0, d1, d2, '취소'], ['합계', '', '', 100000, '', '', '']],
  ['여기어때', ['파트너 예약번호', '통합예약번호', '입금 예정 금액', '예약자', '입실 일시', '취소 일시', '연락처'], ['Y1', '2612101001AB', 88000, '가나다', d1 + ' 15:00', '-', ''], ['Y2', '2612101002AB', 0, '가나다', d1 + ' 15:00', '2026-12-09 10:00', ''], ['', '', 88000, '합계', '', '', '']],
  ['FLAT 자체예약', ['예약ID', '브랜드명', '브랜치명', '총지불금액', '체크인', '예약상태', '휴대폰 번호'], ['12345', 'FLAT', 'SEOCHO', 70000, d1, '확정', ''], ['12346', 'FLAT', 'SEOCHO', 0, d1, '취소', ''], ['12347', 'FLAT', '다른지점', 50000, d1, '확정', '']],
  ['트립닷컴', ['예약 번호', '호텔 예약 확정번호', '고객명', '입금가', '체크인 날짜', '체크아웃 날짜', '예약 상태'], ['1128137744900001', 'H1', 'X Y', 100000, '2026년 12월 10일', '2026년 12월 11일', '확정'], ['1128137744900002', 'H2', 'X Y', 0, '2026년 12월 10일', '2026년 12월 11일', '취소됨'], ['총계', '', '', 100000, '', '', '']],
  ['트립토파즈', ['TTP 예약번호', '예약번호', '투숙객명(KO)', '입금가', '체크인', '체크아웃', '예약상태', '고객연락처'], ['T-1', 'R-1', '가나다', 100000, d1, d2, '확정', ''], ['T-2', 'R-2', '가나다', 0, d1, d2, '취소', ''], ['', '', '', 100000, '', '', '', '']],
  ['익스피디아', ['예약 ID', '확인 번호', '투숙객', '예약 금액', '체크인', '체크아웃', '상태'], ['99000001', 'C1', 'X Y', 500000, '10 Dec 2026', '11 Dec 2026', 'booked'], ['99000002', 'C2', 'X Y', 0, '10-Dec-2026', '11-Dec-2026', 'Cancelled'], ['Total', '', '', 500000, '', '', '']],
  ['네이버', ['예약번호', '예약자', '실결제금액', '유입경로', '이용기간', '상태'], ['1234510001', '가나다', 100000, '검색', '26. 12. 10.(목)~26. 12. 11.(금)', '확정'], ['1234510002', '가나다', 0, '검색', '26. 12. 10.(목)~26. 12. 11.(금)', '취소'], ['', '', 100000, '', '', '']],
  ['야놀자', ['NOL 숙소 예약번호', '예약자', '입금가', '입실일시', '퇴실일시', '예약상태'], ['261110093012001', '가나다', 100000, d1 + ' 15:00', d2 + ' 11:00', '예약완료'], ['261110093012002', '가나다', 0, d1 + ' 15:00', d2 + ' 11:00', '예약취소'], ['', '합 계', 100000, '', '', '']],
  ['부킹닷컴', ['예약 번호', '예약자', '체크인', '체크아웃', '요금', '수수료율', '수수료 금액', '예약 상태'], ['4123410001', 'X Y', d1, d2, '100000 KRW', '15%', '15000 KRW', 'ok'], ['4123410002', 'X Y', d1, d2, '0 KRW', '15%', '0 KRW', 'cancelled_by_guest'], null],
  ['디다트래블', ['Booking ID', 'Confirmation Code', 'Guest Name', 'Total Price', 'Check In Date', 'Check Out Date', 'RoomNight', 'Booking Status'], ['DHB1', 'CC1', 'X Y', 100000, d1, d2, 1, 'Confirmed'], ['DHB2', 'CC2', 'X Y', 0, d1, d2, 1, 'Cancelled'], ['Total', '', '', 100000, '', '', 1, '']],
  ['웹베즈', ['REFER', 'GUEST', 'WRBTR', 'ARRIVAL', 'DEPARTURE'], ['900001', 'X Y', 100000, d1, d2], null, ['Total', '', 100000, '', '']],
  ['FLAT 자체예약', ['예약번호', '투숙자명', '객실-상품', '판매가(KRW)', '체크인', '체크아웃', '상태'], ['F1', '가나다', '객실', 100000, d1 + ' 15:00', d2 + ' 11:00', '확정'], ['F2', '가나다', '객실', 0, d1 + ' 15:00', d2 + ' 11:00', '취소'], ['', '', '', 100000, '', '', '']]];
P.forEach(([ch, head, good, cancel, tot], i) => { const pad = a => a.concat(Array(Math.max(0, head.length - a.length)).fill(''));
  const body = [good, cancel, pad([]), tot, pad(['※ 이 파일은 정산 참고용입니다'])].filter(Boolean).map(raw => ({ raw }));
  const r = chk(file(ch + '.xlsx', body, head)), ws = X.utils.aoa_to_sheet([['정산 내역서'], ['기간', '2026-12-01 ~ 2026-12-31'], [], head].concat(body.map(b => b.raw))), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, '내역'); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['안내'], ['문의는 고객센터로'], ['작성일', '2026-12-31']]), '안내');
  const r2 = chk({ name: 'x.xlsx', bytes: new Uint8Array(X.write(wb, { type: 'buffer', bookType: 'xlsx' })) }), n = cancel ? 2 : 1;
  ok(r.ch === ch && r.I.k === 0 && r.I.got === n && r.I.read === n && r2.ch === ch && r2.I.k === 0 && r2.I.got === n, `정상 ${ch}${i === 11 ? '(공홈)' : ''}: 받은 줄 ${r.I.got} = 읽음 ${r.I.read} · 못 읽음 ${r.I.k}(제목 줄 · 안내 시트가 있는 모양 ${r2.I.got}/${r2.I.k})${r.I.other ? ' · 다른 지점 ' + r.I.other : ''}`); });
// 날짜가 엑셀 날짜 칸(숫자)인 모양
{ const n = Date.parse(d1) / 864e5 + 25569; const r = chk(file('a.xlsx', [{ raw: ['1800000001', 1, 'X Y', 1, n, n + 1, '확정'] }])); ok(r.I.k === 0 && r.I.read === 1, '날짜가 엑셀 숫자 칸이어도 읽음'); }
// 재현: 55,000원 줄이 사라지던 네 경우 → 못 읽은 줄 + 정상 완료 아님
const r1 = [501, d1, 1, 100000, AG, memo('1800000001')], g = ['1800000001', 100000, d1, d2], book = { main: [r1] };
[['예약번호 빈 줄', [g, ['', 55000, d1, d2]], null, /3째 줄 예약번호가 비어 있음/], ['날짜 12/11/2026', [g, ['1800000009', 55000, '12/11/2026', '12/12/2026']], null, /3째 줄 체크인 날짜 「12\/11\/2026」/], ['날짜 26.12.11', [g, ['1800000009', 55000, '26.12.11', '26.12.12']], null, /「26\.12\.11」/], ['둘째 시트', [g], [[HEAD, ['1800000009', 55000, 'X Y', 55000, d1, d2, '확정']]], /시트 「Sheet2」.*1줄/]].forEach(([n, rows, more, re]) => {
  const f = [file('아고다.xlsx', rows, null, more)], { r, w: W } = L.day(book, f), { m } = L.month(book, f), I = r.files[0].inf, h = W.SettleInfile.html(I).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ok(I.got === 2 && I.read === 1 && I.k === 1 && re.test(h) && r.status === '확인 대기' && m.status === '확인 대기' && m.verdict !== 'ok' && /못 읽은 줄 1/.test(W.SettleJudge.text(r.lines)) && !/X Y/.test(h), `C4 ${n}: 받은 2 · 읽음 1 · 못 읽음 1, 일일 · 월 ${r.status} · ${m.status}`); });
{ const f = [file('아고다.xlsx', [g])], { r, w: W } = L.day(book, f), { m } = L.month(book, f); ok(r.status === '정상 완료' && m.status === '정상 완료' && W.SettleJudge.text(r.lines) === '받은 줄 1 · 읽은 줄 1 · 못 읽은 줄 0 · 올린 1줄(취소 제외) 중 1줄 대조', '정상 하루 파일 = 정상 완료 · ' + W.SettleJudge.text(r.lines)); }
{ const f = [file('아고다.xlsx', [g, ['1800000001', -30000, d1, d2]])], { r } = L.day({ main: [[501, d1, 1, 70000, AG, memo('1800000001')]] }, f); ok(r.status === '정상 완료' && r.files[0].inf.k === 0, '부분 환불(같은 번호 −30,000 줄)은 그대로 정상'); }
// C19~C23: 대조 방법 없는 플랫폼 · 금액 칸 없음 · 외화 · 취소 금액 · 0줄 파일
{ const B = { main: [r1, [502, d1, 1, 88000, L.COL['에어비앤비'], '에어비앤비 - 시험\n\nHMABCD1234']] }, G1 = file('아고다.xlsx', [g]), AB = ['날짜', '유형', '확인 코드', '시작일', '숙박일수', '게스트', '숙소', '통화', '금액'], ab = file('airbnb.xlsx', [{ raw: ['12/11/2026', '예약', 'HMABCD1234', '12/10/2026', 1, 'X Y', '숙소', 'KRW', 88000] }], AB);
  const csv = { name: 'airbnb.csv', sha256: 'c', bytes: new Uint8Array(Buffer.from(AB.join(',') + '\n12/11/2026,예약,HMABCD1234,12/10/2026,1,X Y,숙소,KRW,88000\n')) }, both = f => { const a = L.day(B, f), b = L.month(B, f); return { w: a.w, r: a.r, m: b.m, l: b.l }; };
  // 2026-12-24: 지급 내역(유형 · 확인 코드 · 시작일 · 금액)은 읽는다. 그 칸이 없는 다른 에어비앤비 파일은 예전처럼 그 파일만 뺀다
  [['xlsx', ab], ['csv(글자표 표시 없음)', csv]].forEach(([n, x]) => { const y = both([G1, x]); ok(!y.r.errors.length && y.r.byDate[d1]['에어비앤비'].platform === 88000 && y.r.files[1].channel === '에어비앤비' && y.r.status === '정상 완료' && y.m.status === '정상 완료', `C19 에어비앤비 지급 내역 ${n}: 파일로 대조 = ${y.r.status}`); });
  const o1 = file('airbnb2.xlsx', [{ raw: ['HMABCD1234', '확정', 'X Y', '숙소'] }], ['확인 코드', '상태', '게스트', '숙소']);
  { const y = both([G1, o1]); ok(!y.r.errors.length && !y.l.errors.length && y.r.byDate[d1]['아고다'].platform === 100000 && y.r.files[1].kind === 'nomethod' && /계산에서 뺍니다/.test(y.l.files[1].msg) && y.w.SettleDayState.of({ d: d1, r: y.r, bld: 'all', issues: [] }).k === 'pre', 'C19 에어비앤비 다른 파일: 그 파일만 빼고 아고다는 계산 · 그날은 대조 전'); }
  { const y = both([o1]); ok(/에어비앤비는 대조 방법이 없습니다/.test(y.r.errors[0]) && /에어비앤비는 대조 방법이 없습니다/.test(y.l.errors[0]), 'C19 에어비앤비 다른 파일만 올림: 이유를 말함'); }
  { const y = both([file('a.xlsx', [g], HEAD.map(h => (h === 'Total_inclusive_rate' ? 'Total_rate_new' : h)))]); ok(/금액 칸\(Total_inclusive_rate\)을 찾지 못했습니다/.test(y.r.errors[0]) && /금액 칸/.test(y.l.errors[0]), 'C20 금액 칸 이름이 바뀜: 계산하지 않고 알림'); }
  { const y = both([file('a.xlsx', [{ raw: ['1800000001', '', 'X Y', 'USD 75.50', d1, d2, '확정'] }])]), h = y.w.SettleInfile.html(y.r.files[0].inf); ok(y.r.status !== '정상 완료' && y.m.status !== '정상 완료' && /2째 줄 「USD 75\.50」/.test(h) && y.r.lines.fx === 1, 'C21 외화 금액: 줄 번호 · 원래 글자를 알림 · 정상 완료 아님'); }
  { const b75 = { main: [[501, d1, 1, 76, AG, memo('1800000001')]] }, f = [file('a.xlsx', [{ raw: ['1800000001', '', 'X Y', 'US$ 75.50', d1, d2, '확정'] }])], a = L.day(b75, f); ok(a.r.status !== '정상 완료' && a.w.SettleDayState.of({ d: d1, r: a.r, bld: 'all', issues: [] }).k !== 'ok', 'C21 숫자가 우연히 맞아도 외화면 정상 완료 · 일치 아님(' + a.r.status + ')'); }
  { const y = both([file('b.xlsx', [g, ['1800000009', 100000, d1, d2, '취소']])]), h = y.w.SettleInfile.html(y.r.files[0].inf); ok(y.r.status === '정상 완료' && y.m.status === '정상 완료' && /취소 예약 1건에 금액 100,000원/.test(h) && y.r.files[0].inf.fee.sum === 100000, 'C21 취소 예약에 남은 금액: 알리기만 하고 판정은 그대로'); }
  { const y = both([G1, L.file('b.xlsx', [], ['예약번호', '예약자', '실결제금액', '유입경로', '이용기간', '상태'])]); ok(y.r.status === '정상 완료' && /예약이 0줄인 파일/.test(y.w.SettleInfile.html(y.r.files[1].inf)), 'C23 머리만 있는 파일: 안내 한 줄'); }
  { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([]), 'S'); const y = both([G1, { name: '빈.xlsx', sha256: 'n', bytes: new Uint8Array(X.write(wb, { type: 'buffer', bookType: 'xlsx' })) }]); ok(!y.r.errors.length && !y.l.errors.length && /내용이 없는 파일입니다/.test(y.r.files[1].msg) && /내용이 없는 파일입니다/.test(y.l.files[1].msg) && y.r.byDate[d1]['아고다'].platform === 100000 && y.r.status === '확인 대기' && y.m.status === '확인 대기' && /못 읽은 파일 1개\(빈\.xlsx\)/.test(y.r.J.why) && /못 읽은 파일 1개/.test(y.m.J.why), 'C23 빈 파일(A7): 그 파일만 빼고 계속 대조 · 이름을 말함 · 정상 완료 아님'); }
}
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
