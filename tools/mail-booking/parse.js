/* 예약 알림 메일 → 예약 한 줄(메일 예약 자동 접수, 사본 시험용)
   - Google Apps Script(회사 계정)와 Node(시험: tools/qa/mail-booking-test.js) 양쪽에서 같은 코드로 돈다.
   - 입력: { from, subject, body(본문 글자), date(메일 받은 시각, Date) }
   - 출력: { ok, kind, platform, platformName, bookingNo, confNo, checkin, checkout, nights, building, roomType, roomRaw,
            guests, name, nationality, phone, sell(판매가), net(입금가), bookedAt, problems[] }
   - 읽기 규칙은 2026-12-05에 받은 플랫폼별 "새 예약 확정" 메일 견본 1건씩으로 만들었다. 취소·변경 메일 견본은 아직 없다
     → 취소·변경은 예약번호만 찾고 내용은 바꾸지 않는다(사람이 확인).
   - 손님 정보 원문은 저장소에 두지 않는다(시험은 가짜 자료). */
var MailBooking = (function () {
  var PLATFORMS = [
    { key: 'naver', name: '네이버', re: /@(?:[\w.-]+\.)?navercorp\.com|@(?:[\w.-]+\.)?naver\.com/i },
    { key: 'yeogi', name: '여기어때', re: /@(?:[\w.-]+\.)?(?:yeogi\.com|goodchoice\.kr)/i },
    { key: 'nol', name: 'NOL', re: /@(?:[\w.-]+\.)?(?:nol-universe\.com|yanolja\.com)/i },
    { key: 'airbnb', name: '에어비앤비', re: /@(?:[\w.-]+\.)?airbnb\.com/i },
    { key: 'agoda', name: '아고다', re: /@agoda\.com/i },
    { key: 'traveloka', name: '트래블로카', re: /@(?:[\w.-]+\.)?traveloka\.com/i },
    { key: 'dida', name: '디다(EBooking)', re: /@(?:[\w.-]+\.)?dida\.com/i },
    { key: 'webbeds', name: '웹베즈', re: /@(?:[\w.-]+\.)?(?:webbeds\.com|dotw\.com)/i },
    { key: 'trip', name: '트립닷컴', re: /@(?:[\w.-]+\.)?(?:trip\.com|ctrip\.com)/i },
    { key: 'station', name: 'STATION', re: /@(?:[\w.-]+\.)?urbanhost\.co\.kr/i }
  ];
  // 객실 타입 표준 이름. 메일마다 표기가 달라(Premiere/Premier, [New Wings]/신관 등) 이 목록의 이름으로 맞춘다. 목록에 없으면 메일 표기 그대로 + "확인할 것"
  var TYPES = ['Premier Family Suite', 'Family Twin', 'Deluxe Double', 'Deluxe Twin', 'Studio Double', 'Studio Twin', 'Superior Double', 'Superior Twin'];
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var NAT = { CN: '중국', KR: '대한민국', JP: '일본', TW: '대만', HK: '홍콩', US: '미국', SG: '싱가포르', TH: '태국', VN: '베트남', PH: '필리핀', ID: '인도네시아', MY: '말레이시아' };

  function pad(n) { n = +n; return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function dayN(iso) { return Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5); }
  function num(s) { if (s == null) return null; var t = String(s).replace(/[^0-9.\-]/g, ''); if (!t || t === '-' || t === '.') return null; var n = Math.round(parseFloat(t)); return isNaN(n) ? null : n; }
  function m1(s, re, i) { var m = re.exec(s || ''); return m ? (m[i || 1] || '').trim() : ''; }
  // 한국 시각(UTC+9) 기준 날짜·시각 글자
  function kst(d) { var t = new Date(d.getTime() + 9 * 3600e3); return { date: ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()), time: pad(t.getUTCHours()) + ':' + pad(t.getUTCMinutes()), y: t.getUTCFullYear(), m: t.getUTCMonth() + 1 }; }

  // "2026.12.05" · "2026-12-05" · "2026/12/08" · "2026년 12월 07일" · "2026년12월04일" · "March 20, 2027" · "Wed, 16 Dec 2026" · "Dec 5, 2026"
  function toDate(s) {
    s = String(s || '');
    var m = /(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/.exec(s);
    if (m) return ymd(m[1], m[2], m[3]);
    m = /\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
    if (m && MON[m[1].toLowerCase()]) return ymd(m[3], MON[m[1].toLowerCase()], m[2]);
    m = /\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(s);
    if (m && MON[m[2].toLowerCase()]) return ymd(m[3], MON[m[2].toLowerCase()], m[1]);
    return '';
  }
  // 해가 없는 "11월 9일": 메일 받은 날 기준으로 해를 정한다(받은 날보다 60일 넘게 앞이면 다음 해)
  function mdDate(s, ref) {
    var m = /(\d{1,2})월\s*(\d{1,2})일/.exec(s || ''); if (!m) return '';
    var k = kst(ref), iso = ymd(k.y, m[1], m[2]);
    if (dayN(iso) < dayN(k.date) - 60) iso = ymd(k.y + 1, m[1], m[2]);
    return iso;
  }
  // 라벨 다음 값: 같은 줄에 있으면 그 값, 없으면 다음 빈칸 아닌 줄
  function val(body, labelRe) {
    var m = labelRe.exec(body || ''); if (!m) return '';
    var lines = body.slice(m.index + m[0].length).split('\n');
    var first = lines[0].replace(/^[\s:：*]+/, '').trim();
    if (first) return first;
    for (var i = 1; i < lines.length && i < 8; i++) { var t = lines[i].replace(/^[\s:：*]+/, '').trim(); if (t) return t; }
    return '';
  }
  function nat(s) {
    s = String(s || '').trim(); if (!s) return '';
    if (/^[A-Z]{2}$/.test(s)) return NAT[s] || s;
    var M = [[/korea|대한민국|한국/i, '대한민국'], [/china|중국/i, '중국'], [/japan|일본/i, '일본'], [/taiwan|대만/i, '대만'], [/hong\s*kong|홍콩/i, '홍콩'], [/united states|usa|미국/i, '미국'], [/singapore|싱가포르/i, '싱가포르'], [/thailand|태국/i, '태국'], [/viet\s*nam|베트남/i, '베트남'], [/philippines|필리핀/i, '필리핀']];
    for (var i = 0; i < M.length; i++) if (M[i][0].test(s)) return M[i][1];
    return s;
  }
  function building(s) {
    s = String(s || '');
    if (/신관|new\s*wings?|附楼|annex/i.test(s)) return '신관';
    if (/본관|main\s*building|主楼/i.test(s)) return '본관';
    return '';
  }
  function roomType(raw) {
    var s = String(raw || '').replace(/premiere/ig, 'Premier');
    for (var i = 0; i < TYPES.length; i++) if (new RegExp(TYPES[i].replace(/ /g, '\\s*'), 'i').test(s)) return { type: TYPES[i], known: true };
    var c = s.replace(/\[[^\]]*\]/g, ' ').replace(/본관|신관|main\s*building|new\s*wings?/ig, ' ').replace(/[-–]?\s*room\s*only.*$/i, '').replace(/\|.*$/, '').replace(/\s+/g, ' ').trim();
    return { type: c, known: false };
  }

  // 전달(Fwd)된 메일이면 원래 보낸 사람·제목·날짜·본문을 꺼낸다(사본 시험 때 견본을 전달받아 쓰므로)
  function unwrap(msg) {
    var body = String(msg.body || '').replace(/\r\n?/g, '\n');
    var out = { from: msg.from || '', subject: String(msg.subject || '').replace(/^\s*(?:fwd?|전달)\s*:\s*/i, ''), date: msg.date instanceof Date ? msg.date : new Date(msg.date || Date.now()), body: body };
    var fw = /-{5,}\s*(?:Forwarded message|전달된 메일)\s*-{5,}\n([\s\S]*?)\n\n/.exec(body);
    if (fw) {
      var h = fw[1];
      var f = m1(h, /(?:보낸사람|From)\s*:\s*([^\n]+)/); if (f) out.from = f;
      var sj = m1(h, /(?:Subject|제목)\s*:\s*([\s\S]*?)\n(?:To|받는사람)\s*:/); if (sj) out.subject = sj.replace(/\s*\n\s*/g, ' ');
      var d = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일[^\n]*?(오전|오후)\s*(\d{1,2}):(\d{2})/.exec(h);
      if (d) { var hh = (+d[5]) % 12 + (d[4] === '오후' ? 12 : 0); out.date = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3], hh - 9, +d[6])); }
      out.body = body.slice(fw.index + fw[0].length);
    }
    out.body = out.body.replace(/\n--\s*\n[\s\S]*$/, '');   // 서명(회사 주소·전화) 제거
    return out;
  }

  function platformOf(from) { for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].re.test(from)) return PLATFORMS[i]; return null; }

  // 메일 종류: 신규 · 취소 · 변경 · 기타(예약 메일 아님 — 메시지·후기·광고 등)
  function kindOf(p, subject, body) {
    var s = subject || '';
    if (p.key === 'webbeds') { var head = body.slice(0, 400); if (/cancel/i.test(head)) return '취소'; if (/amend|modif/i.test(head)) return '변경'; if (/new booking/i.test(head)) return '신규'; return '기타'; }
    if (/취소|cancel/i.test(s)) return '취소';
    if (/변경|modif|amend|change/i.test(s)) return '변경';
    if (p.key === 'airbnb') return /예약 확정|reservation confirmed|booking confirmed/i.test(s) ? '신규' : '기타';
    if (/확정|confirm|new order|새로운 예약|accepted|예약 정보 안내/i.test(s)) return '신규';
    return '기타';
  }

  var P = {
    naver: function (b, r) {
      r.bookingNo = m1(b, /예약번호\s*(\d+)/);
      r.name = m1(b, /예약자명\s*([^\n]+?)\s*님?\s*$/m);
      var bt = /예약신청 일시\s*(\d{4})\.(\d{1,2})\.(\d{1,2})\.?\s*(\d{1,2}:\d{2})/.exec(b); if (bt) r.bookedAt = ymd(bt[1], bt[2], bt[3]) + ' ' + bt[4];
      r.roomRaw = val(b, /예약상품/);
      var d = /이용일시\s*(\d{4}\.\d{1,2}\.\d{1,2})[^~\n]*~\s*(\d{4}\.\d{1,2}\.\d{1,2})/.exec(b); if (d) { r.checkin = toDate(d[1]); r.checkout = toDate(d[2]); }
      r.statedNights = num(m1(b, /\((\d+)박/));
      r.sell = num(m1(b, /결제금액[^\n]*=\s*([\d,]+)\s*원/));
    },
    yeogi: function (b, r) {
      r.bookingNo = m1(b, /예약번호\s*:\s*(\S+)/);
      var bt = /결제일\s*:\s*(\d{4}-\d{2}-\d{2})[^\d\n]*(\d{1,2}:\d{2})/.exec(b); if (bt) r.bookedAt = bt[1] + ' ' + bt[2];
      var L = /(\d{4}-\d{2}-\d{2})\s*\([^)]*\)\s*[\d:]*\s+(\d{4}-\d{2}-\d{2})\s*\([^)]*\)\s*[\d:]*\s+(\d+)\s*박\s+(\S+)(?:\s+(0\d{8,12}))?/.exec(b);
      if (L) { r.checkin = L[1]; r.checkout = L[2]; r.statedNights = +L[3]; r.name = L[4]; r.phone = L[5] || ''; }
      r.roomRaw = val(b, /객실명/).replace(/\s*잔여\s*객실.*$/, '');
      var pr = /최종 판매가[^\n]*\n\s*([\d,]+)\s*원\s+([\d,]+)\s*원/.exec(b); if (pr) { r.sell = num(pr[1]); r.net = num(pr[2]); }
    },
    nol: function (b, r) {
      r.bookingNo = m1(b, /숙소 예약번호\s*(\d+)/);
      r.roomRaw = val(b, /객실정보/);
      var n = /예약자명\s*(.+?)\s+연락처\/이메일\s*([^\s\n]*)/.exec(b); if (n) { r.name = n[1].trim(); r.phone = /^\+?\d[\d\- ]{7,}$/.test(n[2]) ? n[2] : ''; }
      var d = /입실일시\s*(\d{4}\.\d{1,2}\.\d{1,2})[\s\S]*?퇴실일시\s*(\d{4}\.\d{1,2}\.\d{1,2})/.exec(b); if (d) { r.checkin = toDate(d[1]); r.checkout = toDate(d[2]); }
      var pr = /판매가\s*([\d,]+)\s*원\s*입금가\s*([\d,]+)\s*원/.exec(b); if (pr) { r.sell = num(pr[1]); r.net = num(pr[2]); }
    },
    airbnb: function (b, r, subj, ref) {
      r.bookingNo = m1(b, /예약 코드\s*\n\s*([A-Z0-9]{6,})/) || m1(b, /reservations\/details\/([A-Z0-9]{8,})/);
      r.name = m1(subj, /예약 확정\s*-\s*(.+?)\s*님이/);
      r.checkin = mdDate(val(b, /\n체크인\s*\n/), ref);
      r.checkout = mdDate(val(b, /\n체크아웃\s*\n/), ref);
      if (r.checkin && r.checkout && dayN(r.checkout) <= dayN(r.checkin)) { var y = +r.checkout.slice(0, 4) + 1; r.checkout = y + r.checkout.slice(4); }
      var ad = num(m1(b, /성인\s*(\d+)\s*명/)), ch = num(m1(b, /어린이\s*(\d+)\s*명/)), inf = num(m1(b, /유아\s*(\d+)\s*명/));
      if (ad != null) { r.guests = ad + (ch || 0) + (inf || 0); r.party = '성인 ' + ad + (ch ? ' · 어린이 ' + ch : '') + (inf ? ' · 유아 ' + inf : ''); }
      r.roomRaw = m1(b, /\[image:\s*([^\]]+)\]\s*\n<https:\/\/www\.airbnb[^>\n]*\/rooms\//);
      r.listingId = m1(b, /airbnb\.[a-z.]+\/rooms\/(\d+)/);
      r.sell = num(m1(b, /총 금액\s*\(KRW\)\s*\n?\s*₩\s*([\d,]+)/));
      r.net = num(m1(b, /호스트 수입\s*\n?\s*₩\s*([\d,]+)/));
    },
    agoda: function (b, r, subj) {
      r.bookingNo = m1(subj, /예약 ID\s*(\d+)/) || m1(b, /예약 번호\s*\n?\s*(\d{6,})/);
      var fn = m1(b, /고객 이름\s*([^\n]+)/), ln = m1(b, /고객 성\s*([^\n]+)/); r.name = (fn + ' ' + ln).trim();
      r.nationality = m1(b, /거주 국가\s*([^\n]+)/);
      r.checkin = toDate(m1(b, /체크인\s*(\d{4}년\s*\d{1,2}월\s*\d{1,2}일)/));
      r.checkout = toDate(m1(b, /체크아웃\s*(\d{4}년\s*\d{1,2}월\s*\d{1,2}일)/));
      var rm = /\n\s*((?:Main Building|New Wings?|본관|신관)[^\n]*?)\s+(\d+)\s+(\d+)\s+Adults?(?:\s+(\d+)\s+Child)?/i.exec(b);
      if (rm) { r.roomRaw = rm[1]; r.rooms = +rm[2]; r.guests = +rm[3] + (rm[4] ? +rm[4] : 0); }
      r.sell = num(m1(b, /Reference Sell Rate[^\n]*?KRW\s*([\d,.]+)/i));
      r.net = num(m1(b, /입금 금액[^\n]*\n\s*KRW\s*([\d,.]+)/));
      r.phone = m1(b, /전화 번호\s*:\s*([+\d][\d \-]{7,})/);
    },
    traveloka: function (b, r) {
      r.bookingNo = val(b, /\nBooking ID\s*\n/);
      r.name = (val(b, /Customer First Name/) + ' ' + val(b, /Customer Last Name/)).trim();
      r.checkin = toDate(val(b, /\nCheck-in\s*\n/));
      r.checkout = toDate(val(b, /\nCheck-out\s*\n/));
      var bt = val(b, /Booking time \(UTC\+9\)/); if (bt) { var t = m1(bt, /(\d{1,2}:\d{2})/); r.bookedAt = toDate(bt) + (t ? ' ' + t : ''); }
      r.roomRaw = m1(b, /\(\s*\d+\s*×\s*\)\s*([^\n]+)/);
      r.guests = num(m1(b, /(\d+)\s*Adult\(s\)/));
      r.net = num(m1(b, /Total you will receive\s*KRW\s*([\d,.]+)/));
    },
    dida: function (b, r) {
      r.bookingNo = m1(b, /\b(DEB\d{8,})\b/);
      r.confNo = m1(b, /Confirmation Number\s*(\d+)/);
      var bt = /Booking Date\s*(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(b); if (bt) r.bookedAt = ymd(bt[1], bt[2], bt[3]);
      r.roomRaw = val(b, /Room Type\s*\n/);
      var d = /(?:^|\n)\s*(?:([A-Z]{2})\s+)?(\d{4}\/\d{1,2}\/\d{1,2})\s*-\s*(\d{4}\/\d{1,2}\/\d{1,2})\s+(\d+)\s*晚/.exec(b);
      if (d) { r.nationality = d[1] || ''; r.checkin = toDate(d[2]); r.checkout = toDate(d[3]); r.statedNights = +d[4]; }
      var g = /\n\s*1\s+([A-Za-z][A-Za-z \-]*?)\s*\/\s*([A-Za-z][A-Za-z \-]*?)\s+(\d+)\s*成人/.exec(b); if (g) { r.name = (g[1] + ' ' + g[2]).trim(); r.guests = +g[3]; }
      r.net = num(m1(b, /Total Price\s*:\s*KRW\s*([\d,.]+)/));
    },
    webbeds: function (b, r) {
      r.bookingNo = m1(b, /Booking Reference No\s*(HTL-WBD-\d+)/);
      r.name = m1(b, /Passenger Name\s*(?:(?:Mr|Mrs|Ms|Miss|Mstr)\.?\s+)?([^\n]+)/);
      r.nationality = val(b, /Passenger Nationality/);
      r.checkin = toDate(m1(b, /Check-in\s+([^\n]+)/));
      r.checkout = toDate(m1(b, /Check-out\s+([^\n]+)/));
      r.roomRaw = val(b, /\nRoom Type\s*\n?/);
      r.guests = num(m1(val(b, /Room Occupancy/), /(\d+)\s*Adult/i));
      var re = /\n[A-Za-z]{3}, \d{1,2} [A-Za-z]{3} \d{4}\s+KRW\s*([\d,.]+)/g, m, sum = 0, n = 0;
      while ((m = re.exec(b))) { sum += num(m[1]) || 0; n++; }
      if (n) r.net = sum;
    },
    trip: function (b, r) {
      r.bookingNo = m1(b, /예약 번호\s*(\d{8,})/) || m1(b, /Reservation no\.\s*(\d{8,})/);
      r.confNo = m1(b, /숙소 확정 번호\s*(\d+)/) || m1(b, /Property confirmation no\.\s*(\d+)/);
      var g = /투숙객 이름\s*:\s*\n?\s*([^\n(]+?)\s*(?:\(([^)]+)\))?\s*\n/.exec(b); if (g) { r.name = g[1].replace(/\//g, ' ').replace(/\s+/g, ' ').trim(); r.nationality = g[2] || ''; }
      r.roomRaw = m1(b, /객실 유형\s*:\s*([^\n|]+)/);
      var d = /숙박 기간\s*:\s*(\d{4}년\s*\d{1,2}월\s*\d{1,2}일)\s*-\s*(\d{4}년\s*\d{1,2}월\s*\d{1,2}일)\s*\|\s*(\d+)\s*박/.exec(b);
      if (d) { r.checkin = toDate(d[1]); r.checkout = toDate(d[2]); r.statedNights = +d[3]; }
      r.guests = num(m1(b, /투숙객\(예상\)\s*:\s*성인\s*(\d+)\s*명/));
      r.net = num(m1(b, /지급액\s*KRW\s*([\d,.]+)/));
    },
    station: function (b, r) {
      r.bookingNo = val(b, /\n예약번호\s*\n/);
      r.name = val(b, /\n예약자명\s*\n/);
      r.phone = val(b, /예약자 전화번호/).replace(/\s*<.*$/, '');
      var bt = /예약신청 일시\s*\n\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(\d{1,2}:\d{2})/.exec(b); if (bt) r.bookedAt = ymd(bt[1], bt[2], bt[3]) + ' ' + bt[4];
      r.roomRaw = val(b, /\n예약상품\s*\n/);
      r.checkin = toDate(val(b, /\n체크인\s*\n/));
      r.checkout = toDate(val(b, /\n체크아웃\s*\n/));
      r.statedNights = num(val(b, /이용박수/));
      var ad = num(m1(b, /Adult\s*:\s*(\d+)/)), ch = num(m1(b, /Children\s*:\s*(\d+)/));
      if (ad != null) { r.guests = ad + (ch || 0); r.party = '성인 ' + ad + (ch ? ' · 어린이 ' + ch : ''); }
      r.sell = num(m1(b, /\n판매가\s*\n\s*([\d,]+)\s*원/));
    }
  };

  function parse(msg) {
    var m = unwrap(msg), p = platformOf(m.from);
    var r = { ok: false, kind: '기타', platform: p ? p.key : '', platformName: p ? p.name : '', bookingNo: '', confNo: '', checkin: '', checkout: '', nights: null,
      building: '', roomType: '', roomRaw: '', guests: null, party: '', name: '', nationality: '', phone: '', sell: null, net: null, bookedAt: '', problems: [], subject: m.subject, receivedAt: kst(m.date).date + ' ' + kst(m.date).time };
    if (!p) { r.problems.push('모르는 보낸 사람: ' + m.from); return r; }
    r.kind = kindOf(p, m.subject, m.body);
    if (r.kind === '기타') return r;
    try { P[p.key](m.body, r, m.subject, m.date); } catch (e) { r.problems.push('읽기 오류: ' + (e && e.message || e)); }
    if (!r.bookedAt) r.bookedAt = kst(m.date).date + ' ' + kst(m.date).time;   // 예약 시각이 메일에 없으면 메일 받은 시각
    r.building = building(r.roomRaw);
    if (r.roomRaw) { var t = roomType(r.roomRaw); r.roomType = t.type; if (!t.known) r.problems.push('객실 타입 목록에 없음: ' + r.roomRaw); }
    if (r.checkin && r.checkout) {
      r.nights = dayN(r.checkout) - dayN(r.checkin);
      if (r.nights <= 0) r.problems.push('체크아웃이 체크인보다 빠름');
      if (r.statedNights != null && r.statedNights !== r.nights) r.problems.push('메일의 박수(' + r.statedNights + ')와 날짜 계산(' + r.nights + ')이 다름');
    }
    delete r.statedNights;
    r.nationality = nat(r.nationality);
    if (!r.bookingNo) r.problems.push('예약번호를 못 읽음');
    if (r.kind === '신규') {
      if (!r.checkin || !r.checkout) r.problems.push('체크인·체크아웃을 못 읽음');
      if (!r.roomRaw) r.problems.push('객실을 못 읽음');
      if (!r.building) r.problems.push('본관·신관 구분 없음' + (r.platform === 'airbnb' ? '(에어비앤비 숙소 이름으로 확인)' : ''));
      if (r.sell == null && r.net == null) r.problems.push('금액을 못 읽음');
    }
    r.ok = !!r.bookingNo && (r.kind !== '신규' || (!!r.checkin && !!r.checkout && !!r.roomRaw));
    return r;
  }

  // 시트 한 줄로: 앞 16칸은 "26년도 UH FLAT DB" 서초 탭과 같은 순서(확인 뒤 그대로 붙여 넣을 수 있게)
  var HEAD = ['체크인', '체크아웃', '객실타입', '투숙 인원', '예약자 성함', '플랫폼', '예약날짜', '리드타임', '숙박일', '숙박비', 'ADR', '국적', '지역', '투숙/취소', '연락처', '투숙인 구성',
    '동', '예약번호', '입금가', '메일 종류', '확인할 것', '메일 받은 시각', '메일 ID'];
  function toRow(r, opt) {
    opt = opt || {};
    var bookedDate = (r.bookedAt || '').slice(0, 10);
    var lead = r.checkin && bookedDate ? dayN(r.checkin) - dayN(bookedDate) : '';
    var adr = r.sell != null && r.nights > 0 ? Math.round(r.sell / r.nights) : '';
    return [r.checkin, r.checkout, r.roomType, r.guests == null ? '' : r.guests, r.name, r.platformName, bookedDate, lead, r.nights == null ? '' : r.nights,
      r.sell == null ? '' : r.sell, adr, r.nationality, '', r.kind === '취소' ? '취소' : '투숙', opt.savePhone ? r.phone : '', r.party,
      r.building, r.bookingNo + (r.confNo ? ' (확정 ' + r.confNo + ')' : ''), r.net == null ? '' : r.net, r.kind, r.problems.join(' / '), r.receivedAt, opt.id || ''];
  }

  return { parse: parse, toRow: toRow, HEAD: HEAD, PLATFORMS: PLATFORMS, TYPES: TYPES, _t: { toDate: toDate, mdDate: mdDate, building: building, roomType: roomType, unwrap: unwrap } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MailBooking;
