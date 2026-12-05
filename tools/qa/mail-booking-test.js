// 메일 예약 자동 접수(tools/mail-booking/parse.js): 플랫폼 10곳 "새 예약 확정" 메일을 한 줄로 읽는가
// 견본: 2026-12-05 회사 메일함에서 전달받은 실제 메일의 줄 구조를 그대로 두고 이름·연락처·번호·금액은 모두 가짜로 바꿨다(공개 저장소).
// 사용: node tools/qa/mail-booking-test.js <저장소 경로>
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..');
const MB = require(ROOT + '/tools/mail-booking/parse.js');
let fail = 0;
const rec = (name, ok, detail) => { console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${ok ? '' : ' — ' + detail}`); if (!ok) fail++; };
const SIG = '\n\n--\n\nUH FLAT THE SEOCHO\n\n본관 : 가짜 주소\n010-0000-0000\n';
const fwd = (from, date, subject, body) => `---------- Forwarded message ---------\n보낸사람: ${from}\nDate: ${date}\nSubject: ${subject}\nTo: <hotel@example.com>\n\n${body}${SIG}`;
const RECV = new Date('2026-12-04T23:45:00Z');

const CASES = [
  { key: 'naver', subject: 'Fwd: [네이버 예약] UH 플랫 더 서초 새로운 예약이 확정 되었습니다.',
    body: fwd('네이버 예약 <naverbooking_noreply@navercorp.com>', '2026년 11월 7일 (토) 오후 10:06', '[네이버 예약] UH 플랫 더 서초 새로운 예약이 확정 되었습니다.',
      `[image: NAVER 예약] <https://example.com/>\nUH 플랫 더 서초\n새로운 예약이 확정 되었습니다.\n예약내역을 확인해 보세요.\n예약자명 홍*동님\n예약신청 일시 2026.11.07. 22:06:07\n예약내역\n예약번호 1400000001 [image: 네이버 페이]\n예약상품 [본관] Deluxe Double\n이용일시 2026.11.08.(일)~2026.11.09.(월) (1박 2일)\n결제상태 결제완료\n결제수단 네이버페이 머니\n결제금액 [본관] Deluxe Double(1) 200,000원 = 200,000원\n매장방문결제\n요청사항 -`),
    want: { kind: '신규', bookingNo: '1400000001', checkin: '2026-11-08', checkout: '2026-11-09', nights: 1, building: '본관', roomType: 'Deluxe Double', name: '홍*동', sell: 200000, bookedAt: '2026-11-07 22:06' } },
  { key: 'yeogi', subject: 'Fwd: [여기어때] 예약 확정 안내(2026.12.11, 26120500000001YE1)',
    body: fwd('여기어때 <noreply@yeogi.com>', '2026년 12월 5일 (토) 오전 6:08', '[여기어때] 예약 확정 안내(2026.12.11, 26120500000001YE1)',
      `[image: 여기어때 로고]\n예약 확정\n제휴점명 : UH 플랫 더 서초 + 반짝특가\n예약번호 : 26120500000001YE1\n결제일 : 2026-12-05 (토) 06:08:40\n예약 내역\n체크인 체크아웃 투숙기간 고객명 연락처 외부연동시스템\n2026-12-11 (금) 15:00 2026-12-13 (일) 11:00 2박 김가짜 050000000000 sanha\n\n   - 취소수수료 부과방식: 전체 예약 금액 부과 방식\n\n객실 정보\n객실명\n[본관] Family Twin 잔여 객실 12개\n객실 추가 정보 - 추가 옵션 -\n결제 내역\n최종 판매가 정산 예정가 할인 쿠폰 포인트 예상 매출가\n500,000원 420,000원 100,000원 0원 0P 500,000원\n\n   - 박당 정산 예정가: 2026-12-11 200,000원 | 2026-12-12 220,000원`),
    want: { kind: '신규', bookingNo: '26120500000001YE1', checkin: '2026-12-11', checkout: '2026-12-13', nights: 2, building: '본관', roomType: 'Family Twin', name: '김가짜', phone: '050000000000', sell: 500000, net: 420000, bookedAt: '2026-12-05 06:08' } },
  { key: 'nol', subject: 'Fwd: 2026-12-05 NOL 호텔 예약 정보 안내',
    body: fwd('NOL <no_reply@nol-universe.com>', '2026년 12월 5일 (토) 오전 12:29', '2026-12-05 NOL 호텔 예약 정보 안내',
      `일반예약 | 예약 내역 본 바우처를 인쇄하여 보관하시기 바랍니다.\n숙소명 UH 플랫 더 서초\n숙소 예약번호 2612050000000001\n객실정보 신관 Premier Family Suite\n요금제명 신관 Premier Family Suite\n요금제 ID 1000000\n예약자명 이가짜 연락처/이메일 01000000000\n입실일시 2026.12.05(토) 15:00 퇴실일시 2026.12.06(일) 11:00\n판매가 250,000원 입금가 210,000원\n쿠폰금액 - 쿠폰명 -\n\n투숙일별 정보\n투숙일 판매가 입금가\n2026.12.05 (토) 250,000원 210,000원`),
    want: { kind: '신규', bookingNo: '2612050000000001', checkin: '2026-12-05', checkout: '2026-12-06', nights: 1, building: '신관', roomType: 'Premier Family Suite', name: '이가짜', sell: 250000, net: 210000, bookedAt: '2026-12-05 00:29' } },
  { key: 'airbnb', subject: 'Fwd: 예약 확정 - 가짜 박 님이 11월 9일에 체크인할 예정입니다',
    body: fwd('에어비앤비 <automated@airbnb.com>', '2026년 11월 9일 (월) 오후 12:55', '예약 확정 - 가짜 박 님이 11월 9일에 체크인할 예정입니다',
      `[image: Airbnb]\n<https://www.airbnb.co.kr/?src_section=BOOKING_EMAIL_HEADER>\n새로운 예약이 확정되었습니다! 가짜 님이 11월 9일에 체크인할 예정입니다\n\n가짜 박\n<https://www.airbnb.co.kr/hosting/reservations/details/HMAAAA0000?isPending=true>\n[image: *남부터미널역 도보 3분 | Deluxe Double |Cozy Stay for 2 #23]\n<https://www.airbnb.co.kr/rooms/900000000000000001?src_section=BOOKING_EMAIL_HERO_IMAGE>\n*남부터미널역 도보 3분 | Deluxe Double |Cozy Stay for 2 #23\n\n집 전체\n\n체크인\n\n11월 9일 (월)\n\n오후 3:00\n\n체크아웃\n\n11월 10일 (화)\n\n오전 11:00\n게스트\n\n성인 2명\n동반 게스트 세부정보\n예약 코드\n\nHMAAAA0000\n일정표 보기\n게스트가 결제한 금액\n\n₩150,000 x 1 박\n\n₩150,000\n총 금액(KRW)\n₩150,000\n호스트 수령 대금\n\n호스트 서비스 수수료(15.5%)\n\n-₩23,250\n호스트 수입\n₩126,750\n예약 취소\n\n현재 숙소에 일반 환불 정책을 적용하고 계십니다.`),
    want: { kind: '신규', bookingNo: 'HMAAAA0000', checkin: '2026-11-09', checkout: '2026-11-10', nights: 1, building: '', roomType: 'Deluxe Double', name: '가짜 박', guests: 2, sell: 150000, net: 126750 } },
  { key: 'agoda', subject: 'Fwd: 아고다 예약 ID 1800000001 - 확정 호텔지역:South Korea / Language_English',
    body: fwd('agoda.com <no-reply@agoda.com>', '2026년 12월 5일 (토) 오전 8:00', '아고다 예약 ID 1800000001 - 확정 호텔지역:South Korea / Language_English',
      `[image: agoda]\n*Booking ID*\n예약 번호\n1800000001\n*Customer First Name * 고객 이름 Gildong\n*Customer Last Name * 고객 성 Hong\n*Country of Residence * 거주 국가 South Korea\n*Check-in* 체크인 2026년 12월 07일\n*Check-out* 체크아웃 2026년 12월 08일\n*Room Type *\n객실 종류 *No. of Rooms*\n객실 수 *Occupancy*\n인원 수 *No. of Extra Bed*\n간이 침대 수:\nMain Building Deluxe Double 1 2 Adults 0\n요금제명: Room Only (Room Only)\n*Cancellation Policy* 취소 정책\n체크인 날짜 전 3일 이내 예약 취소 시 총 숙박 요금이 취소 요금으로 부과됩니다.\n*Reference sell rate (incl. taxes & fees)*\nReference Sell Rate (세금 및 봉사료 포함) KRW 140,000.00\n*Net rate (incl. taxes & fees)*\n입금 금액(세금 및 봉사료 포함)\n\nKRW 105,000.00\n*Customer Notes* 고객 관련 정보\n고객 정보 - 이름: Gildong Hong, 전화 번호: 82 01000000000`),
    want: { kind: '신규', bookingNo: '1800000001', checkin: '2026-12-07', checkout: '2026-12-08', nights: 1, building: '본관', roomType: 'Deluxe Double', name: 'Gildong Hong', guests: 2, nationality: '대한민국', sell: 140000, net: 105000 } },
  { key: 'traveloka', subject: 'Fwd: CONFIRMED - Traveloka Itinerary ID 20260000000001 (UH FLAT THE SEOCHO, South Korea)',
    body: fwd('hotel@traveloka.com <hotel@traveloka.com>', '2026년 12월 5일 (토) 오전 7:18', 'CONFIRMED - Traveloka Itinerary ID 20260000000001 (UH FLAT THE\nSEOCHO, South Korea)',
      `[image: Traveloka TERA]\n\nNew Booking\n[image: Prepaid] Prepaid\n------------------------------\n\nUH FLAT THE SEOCHO (20000000)\n\nCity: Seoul\n\nBooking ID\n\n20260000000001\n------------------------------\n\nCustomer First Name\n\nJane\n\nCustomer Last Name\n\nDoe\n\nGuest Email\n\nx@hotel.example.com\n\nCheck-in\n\nMarch 20, 2027\n\nCheck-out\n\nMarch 23, 2027\n------------------------------\n\nBooking time (UTC+9)\n\nDecember 05, 2026 07:16:43\n\nRoom Information\n\n(1 × ) [Main Building] Family Twin - Room Only\n\n   -\n\n   4 Adult(s)\n\nCancellation policy (based on your hotel check-in time)\n\nTotal you will receive\n\nKRW 700000\n`),
    want: { kind: '신규', bookingNo: '20260000000001', checkin: '2027-03-20', checkout: '2027-03-23', nights: 3, building: '본관', roomType: 'Family Twin', name: 'Jane Doe', guests: 4, net: 700000, bookedAt: '2026-12-05 07:16' } },
  { key: 'dida', subject: 'Fwd: [New Order] - EBooking - DEB260000000000001 - UH FLAT THE SEOCHO',
    body: fwd('[Noreply]-[Dida Extranet] <noreply@mail.dida.com>', '2026년 12월 4일 (금) 오후 10:06', '[New Order] - EBooking - DEB260000000000001 - UH FLAT THE SEOCHO',
      `[image: EBooking]\n\nDEB260000000000001\n\n新订 New\n\n预订日期/Booking Date 2026/12/04 09:06:16\n\n酒店预订确认单\nHotel Booking Confirmation\n\n房型/床型 Room Type\n\n[附楼] 开放式大床房 [NEW WINGS] Studio Double ([New WIngs] Studio Double) - 1 大床/1\nQueen\n\n入离店日期 Travel Dates\n\n房间数 Room\n\n餐食类型 Meal plan\nCN 2026/12/08-2026/12/11 3晚/Nights 1间/Room 不含餐/Room Only\n\n房间号 Room #\n\n入住人(名/姓) Guests (First Name/Last Name)\n\n人数 Number\n\n小孩年龄 Children Age\n\n金额 Price\n1 WEI / ZHANG 2 成人\n2 adults 无\nnone KRW 300,000.00\n总价/Total Price: KRW 300,000.00\n\n确认号 Confirmation Number\n\n20000001`),
    want: { kind: '신규', bookingNo: 'DEB260000000000001', checkin: '2026-12-08', checkout: '2026-12-11', nights: 3, building: '신관', roomType: 'Studio Double', name: 'WEI ZHANG', guests: 2, nationality: '중국', net: 300000, bookedAt: '2026-12-04' } },
  { key: 'webbeds', subject: 'Fwd: Booking Update for UH Flat The Seocho via Channel Manager: HTL-WBD-1100000001',
    body: fwd('<noreply-bookings@webbeds.com>', '2026년 12월 5일 (토) 오전 6:26', 'Booking Update for UH Flat The Seocho via Channel Manager:\nHTL-WBD-1100000001',
      `New Booking Confirmed via Channel Manager\n\nYOUR EMAIL COPY\n\nDear Reservations team,\n\nVOUCHER DETAILS\nBooking Reference No HTL-WBD-1100000001\nPrinted On Fri, 04 Dec 2026 21:25:54 GMT\nBooking Status Confirmed\n------------------------------\nPASSENGER DETAILS\nPassenger Name Mr. John Smith\nPassenger Nationality\nSOUTH KOREA\nCheck-in Wed, 16 Dec 2026\nCheck-out Sat, 19 Dec 2026\nRoom Type\nNew Wings Studio Double\nRoom Occupancy\n1 Adult\n------------------------------\nDAILY RATES\n------------------------------\nWed, 16 Dec 2026 KRW 100,000.00\nDiscount 57.00% Room Only\n------------------------------\nThu, 17 Dec 2026 KRW 100,000.00\nDiscount 57.00% Room Only\n------------------------------\nFri, 18 Dec 2026 KRW 150,000.00\n------------------------------\nInformation in regards to any cancellations or amendments to this booking\nwill be sent to your Channel Manager and re-confirmed by e-mail.`),
    want: { kind: '신규', bookingNo: 'HTL-WBD-1100000001', checkin: '2026-12-16', checkout: '2026-12-19', nights: 3, building: '신관', roomType: 'Studio Double', name: 'John Smith', guests: 1, nationality: '대한민국', net: 350000 } },
  { key: 'trip', subject: 'Fwd: [안내]예약이 확정되었습니다#1100000000000001#//Booking no. #1100000000000001# accepted#20000002#',
    body: fwd('<noreply_htl@trip.com>', '2026년 12월 5일 (토) 오전 8:13', '[안내]예약이 확정되었습니다#1100000000000001#//Booking no. #1100000000000001#\naccepted#20000002#',
      `예약 확정됨\n투숙객의 예약을 수락하셨습니다.\n예약 번호1100000000000001 숙소 확정 번호 20000002\n처리 방식 시스템\nUH 플랫 더 서초\n\n투숙객 이름:\nKIM/GAJJA(대한민국)\n객실 유형:[New Wings] Premiere Family Suite Room Only | 1 객실얼랏먼트\n침대 유형:1개 퀸 침대와(과)1개 싱글 침대\n숙박 기간:2026년 12월 5일 - 2026년 12월 6일 | 1박\n투숙객(예상):성인 2명\n\n결제 정보\n원래 객실 요금 (세금 및 기타 요금 포함) 300000.00\n지급액 KRW200000.00\n취소정책\n예약 확정 후 : 환불 불가`),
    want: { kind: '신규', bookingNo: '1100000000000001', checkin: '2026-12-05', checkout: '2026-12-06', nights: 1, building: '신관', roomType: 'Premier Family Suite', name: 'KIM GAJJA', guests: 2, nationality: '대한민국', net: 200000 } },
  { key: 'station', subject: 'Fwd: [STATION] UH FLAT THE SEOCHO 새로운 예약이 확정되었습니다.',
    body: fwd('STATION by UHC <service.uhc@urbanhost.co.kr>', '2026년 12월 4일 (금) 오후 10:53', '[STATION] UH FLAT THE SEOCHO 새로운 예약이 확정되었습니다.',
      `UH FLAT THE SEOCHO\n새로운 예약이 확정 되었습니다.\n예약내역을 확인해 보세요.\n예약자명\n최가짜\nSTATION tier\nTHE BASIC\n예약자 전화번호\n+82 01000000000 <+82%2010-0000-0000>\n예약신청 일시\n2026년12월04일 22:53:01\n예약 내역\n숙소명\nUH FLAT THE SEOCHO\n예약번호\n10001\n예약상품\n[신관] Premier Family Suite - ROOM ONLY\n투숙자 명\n최가짜\n체크인\n2026-12-05 15:00\n체크아웃\n2026-12-07 11:00\n이용박수\n2\n숙박인원\nAdult : 4\nChildren : 0\n결제 내역\n상품 금액\n380,000원\n판매가\n340,000원`),
    want: { kind: '신규', bookingNo: '10001', checkin: '2026-12-05', checkout: '2026-12-07', nights: 2, building: '신관', roomType: 'Premier Family Suite', name: '최가짜', guests: 4, sell: 340000, bookedAt: '2026-12-04 22:53' } }
];

for (const c of CASES) {
  const r = MB.parse({ from: 'hotel@example.com', subject: c.subject, body: c.body, date: RECV });
  const bad = Object.entries(c.want).filter(([k, v]) => r[k] !== v).map(([k, v]) => `${k}: 기대 ${JSON.stringify(v)} · 읽음 ${JSON.stringify(r[k])}`);
  rec(`${c.key} 새 예약 읽기`, r.platform === c.key && r.ok && !bad.length, (r.platform !== c.key ? `플랫폼 ${r.platform} ` : '') + bad.join(' / ') + (r.ok ? '' : ' / ok=false ' + r.problems.join(',')));
  const row = MB.toRow(r, { id: 'm' });
  rec(`${c.key} 시트 줄 ${MB.HEAD.length}칸 · 연락처는 기본으로 안 넣음`, row.length === MB.HEAD.length && row[14] === '', `칸 ${row.length} · 연락처 ${row[14]}`);
}
// 문제가 있는 줄은 "확인할 것"에 적힌다: 에어비앤비는 동이 메일에 없다
const ab = MB.parse({ from: 'x', subject: CASES[3].subject, body: CASES[3].body, date: RECV });
rec('에어비앤비: 본관·신관 구분 없음을 "확인할 것"에 적음', ab.problems.some(p => /본관·신관/.test(p)), ab.problems.join(','));
// 취소 메일(견본 없음): 종류는 취소, 예약번호만 읽고 줄 값은 바꾸지 않는다(Code.gs에서 처리)
const cx = MB.parse({ from: '', subject: '[여기어때] 예약 취소 안내(2026.12.11, 26120500000001YE1)', body: fwd('여기어때 <noreply@yeogi.com>', '2026년 12월 6일 (일) 오전 9:00', '[여기어때] 예약 취소 안내', '예약 취소\n예약번호 : 26120500000001YE1\n'), date: RECV });
rec('취소 메일: 종류 취소 · 예약번호 읽음', cx.kind === '취소' && cx.bookingNo === '26120500000001YE1' && cx.ok, JSON.stringify({ k: cx.kind, n: cx.bookingNo, p: cx.problems }));
// 예약 메일이 아닌 것(에어비앤비 메시지 · 광고)은 기타 → 시트에 넣지 않음
const msg = MB.parse({ from: 'Airbnb <automated@airbnb.com>', subject: '가짜 님이 메시지를 보냈습니다', body: '안녕하세요', date: RECV });
rec('에어비앤비 메시지 메일은 기타(넣지 않음)', msg.kind === '기타' && !msg.ok, msg.kind);
const ad = MB.parse({ from: 'Agoda <no-reply@sg.newsletter.agoda-emails.com>', subject: '특가 확정!', body: '광고', date: RECV });
rec('아고다 광고 메일(다른 주소)은 모르는 보낸 사람', !ad.platform && !ad.ok, ad.platform);
// 해 없는 날짜: 12월에 받은 메일의 "1월 3일"은 다음 해
rec('해 없는 날짜는 메일 받은 날 기준 다음 해로', MB._t.mdDate('1월 3일 (일)', new Date('2026-12-20T03:00:00Z')) === '2027-01-03', MB._t.mdDate('1월 3일', new Date('2026-12-20T03:00:00Z')));

// ---- Code.gs(Apps Script) 흉내: Gmail·시트를 가짜로 두고 5분 실행을 두 번 돌린다 ----
{
  const vm = require('vm'), fs = require('fs');
  const sheets = {};
  const mkSheet = name => { const rows = []; const rng = (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[r - 1 + i] || [])[c - 1 + j] ?? ''))),
      getValue: () => ((rows[r - 1] || [])[c - 1] ?? ''),
      setValue: v => { (rows[r - 1] = rows[r - 1] || [])[c - 1] = v; },
      setValues: vs => vs.forEach((row, i) => row.forEach((v, j) => { (rows[r - 1 + i] = rows[r - 1 + i] || [])[c - 1 + j] = v; })),
      setBackground: col => { for (let i = 0; i < nr; i++) (sh.bg[r + i] = col); }, setFontWeight: () => {} });
    const sh = { rows, bg: {}, appendRow: a => rows.push(a.slice()), getLastRow: () => rows.length, getRange: rng, setFrozenRows: () => {}, deleteRows: (a, n) => rows.splice(a - 1, n) };
    return sh; };
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mkSheet(n)) };
  let inbox = [];
  const msgOf = (c, id) => ({ getId: () => id, getFrom: () => 'hotel@example.com', getSubject: () => c.subject, getPlainBody: () => c.body, getDate: () => RECV });
  const ctx = { console, JSON, Date, Math, String, Object, Array, RegExp, Error,
    SpreadsheetApp: { openById: () => ss }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger: () => {}, newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => {} }) }) }) },
    GmailApp: { getUserLabelByName: () => null, createLabel: () => ({}), search: () => inbox.map(ms => ({ getMessages: () => ms, addLabel: () => {} })) },
    Logger: { log: () => {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) } };
  const props = {}, queries = []; const _s = ctx.GmailApp.search; ctx.GmailApp.search = (q, a, b) => { queries.push(q); return _s(q, a, b); };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(ROOT + '/tools/mail-booking/parse.js', 'utf8').replace(/^var MailBooking/m, 'MailBooking'), ctx);
  vm.runInContext(fs.readFileSync(ROOT + '/tools/mail-booking/Code.gs', 'utf8'), ctx);
  vm.runInContext("CONFIG.SHEET_ID = 'copy-sheet'", ctx);
  inbox = CASES.map((c, i) => [msgOf(c, 'm' + i)]);
  inbox.push([{ getId: () => 'chat', getFrom: () => 'Airbnb <automated@airbnb.com>', getSubject: () => '메시지', getPlainBody: () => '안녕', getDate: () => RECV }]);
  ctx.setup();
  const T = sheets['메일접수'], L = sheets['메일기록'];
  rec('1회 실행: 새 예약 10건이 10줄 · 메시지 메일은 넣지 않음', T.rows.length === 11 && L.rows.length === 12, `접수 ${T.rows.length - 1}줄 · 기록 ${L.rows.length - 1}건`);
  rec('확인할 것이 있는 줄(에어비앤비 동 없음)만 노란색', Object.keys(T.bg).length === 1 && T.rows[+Object.keys(T.bg)[0] - 1][5] === '에어비앤비', JSON.stringify(T.bg));
  // 2회 실행: 같은 메일 + 같은 예약을 다시 보낸 메일 + 여기어때 취소 메일
  inbox.push([msgOf(CASES[1], 'resend')]);
  inbox.push([{ getId: () => 'cx', getFrom: () => '여기어때 <noreply@yeogi.com>', getSubject: () => '[여기어때] 예약 취소 안내', getPlainBody: () => '예약 취소\n예약번호 : 26120500000001YE1\n', getDate: () => RECV }]);
  ctx.checkMail();
  rec('처음은 최근 3일, 그다음은 지난 실행 30분 전 이후만 검색', /newer_than:3d$/.test(queries[0]) && /after:\d{10}$/.test(queries[1]) && +queries[1].match(/after:(\d+)/)[1] <= Math.floor(Date.now() / 1000) - 29 * 60, queries.join(' | '));
  const yRow = T.rows.findIndex(r => String(r[17]).startsWith('26120500000001YE1')) + 1;
  rec('2회 실행: 처리한 메일·같은 예약번호는 줄을 다시 만들지 않음', T.rows.length === 11, `접수 ${T.rows.length - 1}줄`);
  rec('취소 메일: 원래 줄을 "취소"로 · 빨간색 · 확인할 것에 적음(날짜·객실은 그대로)', yRow > 1 && T.rows[yRow - 1][13] === '취소' && T.bg[yRow] === '#f8d0d0' && /취소 메일 받음/.test(T.rows[yRow - 1][20]) && T.rows[yRow - 1][0] === '2026-12-11', JSON.stringify(T.rows[yRow - 1]));
  rec('메일 본문은 시트에 남지 않음', !JSON.stringify(sheets).includes('반짝특가'), '본문 글자가 시트에 있음');
}
console.log(fail ? `메일 예약 읽기: 실패 ${fail}` : '메일 예약 읽기: 모두 통과');
process.exit(fail ? 1 : 0);
