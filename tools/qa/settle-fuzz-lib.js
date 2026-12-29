// 정산 무작위 시험의 자료 만들기 · 정답지(대표 결정 597) — 결과는 docs/정산-무작위시험-597.md, 돌리는 파일은 settle-fuzz.js
//   이름 · 번호 · 금액 · 호수는 모두 지어낸 값. 실제 자료 · DB · 구글을 쓰지 않는다.
//   ① world(): 화면 계산(settle/*.js · 엔진)을 한 번 띄워 두고 되풀이해 쓴다. 파일은 두 가지로 넣는다 —
//      빠른 길(계산 층): 표를 XLSX.read 자리에 바로 돌려준다(압축을 풀지 않을 뿐 그 뒤는 실제 읽기 길 그대로) / 진짜 길(파일 층): xlsx · csv로 만들어 읽는다
//   ② gen(seed): 정답을 먼저 정하고(예약마다 맞는 금액 · 틀리게 한 것) 거기서 예약표 칸과 플랫폼 파일 줄을 만든다. 정답지는 엔진을 부르지 않는다
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
module.exports = (ROOT, X) => {
  const L = require('./settle-case-lib.js')(ROOT, X), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const DAY = 864e5, ms = d => Date.parse(d + 'T00:00:00Z'), iso = t => new Date(t).toISOString().slice(0, 10), add = (d, n) => iso(ms(d) + n * DAY), diff = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
  const ymAdd = (m, n) => iso(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).slice(0, 7), mLen = m => diff(m + '-01', ymAdd(m, 1) + '-01');
  function rng(seed) { let a = seed >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)); r.pick = a => a[Math.floor(r() * a.length)]; r.p = x => r() < x; r.shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }; return r; }

  // ---- ① 빠른 세계 ----
  const REG = new Map(); let regSeq = 0;
  const idOf = b => (b && b.length === 12 && b[0] === 0x50 && b[1] === 0x4B && b[2] === 0xF1 && b[3] === 0xF2 ? b[4] * 16777216 + b[5] * 65536 + b[6] * 256 + b[7] : 0);
  const X2 = Object.assign({}, X, { read: (b, o) => { const id = idOf(b); if (!id) return X.read(b, o); const m = REG.get(id); if (o && o.bookSheets) return { SheetNames: m.names }; if (o && o.sheetRows) return m.wb || (m.wb = m.make()); return m.make(); },
    CFB: Object.assign({}, X.CFB, { read: (b, o) => { if (idOf(b)) throw 0; return X.CFB.read(b, o); } }) });
  const tag = (names, make) => { const id = ++regSeq, b = new Uint8Array(12); b.set([0x50, 0x4B, 0xF1, 0xF2, id >>> 24 & 255, id >>> 16 & 255, id >>> 8 & 255, id & 255]); REG.set(id, { names, make, wb: null }); return b; };
  const clearReg = () => REG.clear();
  function world() { const w = { XLSX: X2 }, c = vm.createContext({ XLSX: X2, console, window: w, TextEncoder, TextDecoder }); c.globalThis = c;
    ['js/settle/recon.js', 'js/settle/sdb.js'].concat(['plat-defs', 'sheet-sync', 'sheet-mode', 'bld', 'ledger', 'flat', 'direct', 'explain', 'issues', 'notes', 'judge', 'cover', 'infile', 'filepick', 'daily', 'month-calc', 'daystate', 'selfcheck', 'daymon', 'db-calc', 'db-recon', 'wings'].map(n => 'settle/' + n + '.js')).forEach(f => vm.runInContext(rd(f), c)); return w; }
  // 칸 이름(stCol_ · stCell_)은 한 번만 만들어 둔다 — 값은 같고 빠르기만
  let CG = null, MAC = null; const cg = () => { if (!CG) { CG = vm.createContext({ console }); vm.runInContext(rd('tools/gsheet-push/Settle.gs'), CG); vm.runInContext('(() => { const f = stCol_, a = [], b = new Map; stCol_ = c => a[c] || (a[c] = f(c)); stCell_ = (r, c) => { const k = r * 4096 + c; let v = b.get(k); if (!v) b.set(k, v = stCol_(c) + (r + 1)); return v; }; })()', CG); MAC = CG.stMac_(L.SALT); } return CG; };
  // 예약표(칸 목록) → 연동 묶음(실제 구글 스크립트 코드) · 예약표 파일(같은 칸)
  function sheetOf(book, months, hid) {
    const G = cg(), api = L.api(book), wb = G.stWb_(api), E = G.ST_(wb); E.loadSheet(null, '예약표');
    const s = E.state(); s.sheetTexts = G.stTexts_(E, wb, s); const E2 = Object.assign({}, E, { state: () => s });
    const o = { mac: MAC, months }; if (hid) o.hid = b => ({ rooms: (hid[b] || []).map(r => (b === 'annex' ? '3' : '') + r), n: (hid[b] || []).length, skip: '' });
    const parts = JSON.parse(JSON.stringify(G.stPayload_(E2, o).parts));
    return { ok: true, salt: L.SALT, parts, file: () => ({ name: '예약표.xlsx', bytes: tag(wb.SheetNames.slice(), () => G.stWb_(L.api(book))), sha256: 'sheet' }), api };
  }

  // ---- 플랫폼 파일 꼴 ---- cols(줄) = 칸 값. t = { no, no2, name, phone, amt(파일에 적힌 돈), ci, co, n, st: ok | cxl, bld, booked, paid }
  const T = (d, h) => d + ' ' + h, dot = d => `${+d.slice(2, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`;
  const FMT = {
    '아고다': { h: L.HEAD.concat(['RoomType']), f: t => [t.no, t.amt, t.name, t.amt, t.ci, t.co, t.st === 'cxl' ? '취소' : '확정', t.room] },
    '야놀자': { h: ['NOL 숙소 예약번호', '예약자', '객실타입', '입실일시', '퇴실일시', '입금가', '예약상태'], f: t => [t.no, t.name, t.room, T(t.ci, '15:00'), T(t.co, '11:00'), t.amt, t.st === 'cxl' ? '예약취소' : '예약완료'] },
    '여기어때': { h: ['통합예약번호', '파트너 예약번호', '예약자', '연락처', '객실타입', '입실 일시', '퇴실 일시', '입금 예정 금액', '취소 일시'], f: t => [t.no, null, t.name, t.phone, t.room, T(t.ci, '15:00'), T(t.co, '11:00'), t.amt, t.st === 'cxl' ? T(t.ci, '09:00') : '-'] },
    '네이버': { h: ['예약번호', '예약자', '상품', '이용기간', '실결제금액', '유입경로', '상태'], f: t => [t.no, t.name, t.room, `${dot(t.ci)}(월) ~ ${dot(t.co)}(화)`, t.amt, '검색', t.st === 'cxl' ? '취소' : '확정'] },
    '트립닷컴': { h: ['예약 번호', '호텔 예약 확정번호', '고객명', '객실타입', '체크인 날짜', '체크아웃 날짜', '입금가', '예약 상태'], f: t => [t.no, t.no2, t.name, t.room, t.ci, t.co, t.amt, t.st === 'cxl' ? '취소됨' : '확정됨'] },
    '트립토파즈': { h: ['TTP 예약번호', '예약번호', '투숙객명(KO)', '고객연락처', '객실타입', '체크인', '체크아웃', '입금가', '예약상태'], f: t => [t.no, t.no2, t.name, t.phone, t.room, t.ci, t.co, t.amt, t.st === 'cxl' ? '취소' : '확정'] },
    '부킹닷컴': { h: ['예약 번호', '예약자', '객실타입', '체크인', '체크아웃', '예약 날짜', '예약 상태', '요금', '수수료율', '수수료 금액'], f: t => [t.no, t.name, t.room, t.ci, t.co, T(t.booked, '10:20:30'), t.st === 'cxl' ? 'cancelled_by_guest' : 'ok', t.amt, 18, typeof t.amt === 'number' ? Math.round(t.amt * 0.18) : null] },
    '익스피디아': { h: ['예약 ID', '확인 번호', '투숙객', '객실', '예약 금액', '체크인', '체크아웃', '상태'], f: t => [t.no, t.no2, t.name, t.room, t.amt, t.ci, t.co, t.st === 'cxl' ? 'Cancelled' : 'Reserved'] },
    '디다트래블': { h: ['Booking ID', 'Confirmation Code', 'Guest Name', 'Room Name', 'Check In Date', 'Check Out Date', 'RoomNight', 'Total Price', 'Booking Status'], f: t => [t.no, t.no2, t.name, t.room, t.ci, t.co, t.n, t.amt, t.st === 'cxl' ? 'Cancelled' : 'Confirmed'] },
    '웹베즈': { h: ['REFER', 'GUEST', 'ROOM', 'ARRIVAL', 'DEPARTURE', 'WRBTR'], f: t => [t.no, t.name, t.room, t.ci, t.co, t.amt], noState: true },
    '웹베즈 예약 목록': { as: '웹베즈', h: ['Confirmation', 'Supplier Ref', 'Guest', 'Room', 'Check-In', 'Check-Out', 'Nights', 'Total', 'Status'], f: t => ['HTL-WBD-' + t.no, t.no2, t.name, t.room, t.ci, t.co, t.n, t.amt, t.st === 'cxl' ? 'Cancelled' : 'Confirmed'] },
    '트래블로카': { h: ['Itinerary ID', 'Guests', 'Room Type', 'Check In', 'Check Out', 'Net Fare', 'Status'], f: t => [t.no, t.name, t.room, t.ci, t.co, t.amt, t.st === 'cxl' ? 'Cancelled' : 'Confirmed'] },
    'FLAT 자체예약': { h: ['예약ID', '브랜드명', '브랜치명', '예약자 성', '예약자 이름', '휴대폰 번호', '객실타입', '체크인', '체크아웃', '총지불금액', '예약상태'], f: t => [t.no, 'UH', '서초점', t.name.slice(0, 1), t.name.slice(1), t.phone, t.room, t.ci, t.co, t.amt, t.st === 'cxl' ? '취소' : '확정'] },
    'FLAT 공홈': { as: 'FLAT 자체예약', h: ['예약번호', '투숙자명', '객실-상품', '체크인', '체크아웃', '판매가(KRW)', '상태'], f: t => [t.no, t.name, t.room, T(t.ci, '15:00'), T(t.co, '11:00'), t.amt, t.st === 'cxl' ? '취소' : '이용완료'] },
    '에어비앤비': { h: ['날짜', '유형', '확인 코드', '게스트', '시작일', '종료일', '숙박 일수', '숙소', '금액', '통화'], f: t => [t.ci, '예약', t.no, t.name, t.ci, t.co, t.n, t.room, t.amt, 'KRW'], noState: true }
  };
  const PLAT = Object.keys(FMT), asOf = p => FMT[p].as || p;
  // 메모에 적는 이름(사람이 쓰는 말) · 칸 색
  const WORD = { '부킹닷컴': ['부킹닷컴', '부킹'], '익스피디아': ['익스피디아', '익스'], '트립닷컴': ['트립닷컴', '씨트립'], '디다트래블': ['디다트래블', '다다트래블', '디다'], '웹베즈': ['웹베즈', '웹베드'], 'FLAT 자체예약': ['스테이션'] };
  const COLOR = { '네이버': '6AA84F', '에어비앤비': 'B6D7A8', '야놀자': 'FFFF00', '여기어때': 'EAD1DC', '아고다': 'EA9999', '익스피디아': 'F6B26B', '부킹닷컴': '6D9EEB', '트립닷컴': '45818E', 'FLAT 자체예약': '00FFFF', '링크페이': '00FFFF', '디다트래블': '8E7CC3', '트립토파즈': 'B45F06', '쿠팡': '980000', '현장결제': '999999', 'B2B': '9900FF', 'VIP': '00FF00' };
  const DIRECT = ['링크페이', '쿠팡', 'B2B'], NONPLAT = ['현장결제', 'VIP'];
  const LAST = 'KIM LEE PARK CHOI JUNG KANG CHO YOON JANG LIM HAN OH SEO SHIN KWON HWANG AHN SONG JEON HONG'.split(' '), SYL = 'min seo jun ha yun ji woo soo hyun young jin kyung tae sun mi rae bin chan dae eun'.split(' ');

  // 요율(대표 결정 517): 정답지가 따로 가진 값
  const rateBk = booked => (booked >= '2026-11-01' ? 19.69 : 20.5);

  // ---- ② 자료 만들기 ----
  // opt = { n 예약 수, plats 플랫폼 목록, errs 틀림 종류 목록, M 보는 달, direct 직접 확인 예약 수, kinds 숙박 꼴, near(뒤 4자리 같은 예약) }
  function gen(seed, opt) {
    const r = rng(seed), o = Object.assign({ n: r.int(3, 9) }, opt), M = o.M || r.pick(['2026-11', '2026-12', '2027-01']), prev = ymAdd(M, -1), next = ymAdd(M, 1), start = prev + '-01', days = mLen(prev) + mLen(M) + mLen(next);
    const c = { seed, M, months: [prev, M, next], start, days, bk: [], files: [], extra: [], hid: null, opt: o };
    const occ = {}, l4s = new Set();
    const free = (room, a, b) => (occ[room] = occ[room] || []).every(x => b <= x[0] || a >= x[1]), take = (room, a, b) => occ[room].push([a, b]);
    const roomFor = (bld, a, b, not) => { for (let i = 0; i < 200; i++) { const no = (bld === 'annex' ? r.int(3, 8) * 100 : r.int(5, 9) * 100) + r.int(1, o.rooms || 14), k = bld + no; if ((not || []).includes(no) || !free(k, a, b)) continue; take(k, a, b); return no; } throw Error('방 없음'); };
    c.roomFor = roomFor; c.r = r;
    // 예약번호: 플랫폼마다 실제 꼴(자릿수 · 앞자리)만 같게. 뒤 4자리는 서로 다르게(near면 일부러 같게)
    const num = (ch, tail0) => { for (let tries = 0; ; tries++) { const tail = tries < 20 ? tail0 : null; const t4 = tail || String(r.int(1000, 9999)); if (!tail && l4s.has(t4)) continue; const D = k => { let s = String(r.int(1, 9)); while (s.length < k) s += r.int(0, 9); return s; }; let s; const bd = add(start, -r.int(1, 20)), y = bd.slice(2, 4) + bd.slice(5, 7) + bd.slice(8);
      if (ch === '아고다') s = '18' + D(4) + t4; else if (ch === '야놀자') s = y + String(r.int(10, 23)) + String(r.int(10, 59)) + D(2) + t4; else if (ch === '여기어때') s = y + String(r.int(10, 23)) + D(4) + t4; else if (ch === '네이버') s = '11' + D(4) + t4; else if (ch === '트립닷컴') s = '15' + D(10) + t4; else if (ch === '트립토파즈') s = '1' + y + 'A' + D(2) + t4; else if (ch === '부킹닷컴') s = '4' + D(5) + t4; else if (ch === '익스피디아') s = '23' + D(4) + t4; else if (ch === '디다트래블') s = 'DEB' + D(9) + t4; else if (ch === '웹베즈') s = '9' + D(4) + t4; else if (ch === '트래블로카') s = '13' + D(4) + t4; else if (ch === 'FLAT 자체예약') s = String(r.int(3, 7)) + t4; else if (ch === '에어비앤비') s = 'HM' + r.pick(['QA', 'ZB', 'KT', 'WE']) + r.pick(['X', 'P', 'R']) + r.int(1, 9) + t4; else s = '77' + D(4) + t4;
      if (c.bk.some(b => b.no === s)) continue; l4s.add(t4); return s; } };
    c.num = num;
    const name = () => r.pick(LAST) + ' ' + (r.pick(SYL) + r.pick(SYL)).toUpperCase(), phone = () => '010-' + r.int(2000, 9999) + '-' + r.int(1000, 9999);
    const plats = o.plats || r.shuf(PLAT).filter((p, i, a) => a.findIndex(q => asOf(q) === asOf(p)) === i).slice(0, r.int(1, 3));
    c.plats = plats;
    const K = o.kinds || ['one', 'one', 'one', 'multi', 'cross', 'cross', 'rates', 'rooms', 'rooms2', 'move', 'parts', 'partsNoMemo', 'partsNoNo', 'cancel', 'rebook', 'refund', 'prev', 'jitter'];
    // 예약 하나: 정답(total) → 파일 줄(rows) → 예약표 칸(cells)
    const mk = (p, kind, fix) => {
      const ch = asOf(p), rate = ch === '부킹닷컴' || ch === '익스피디아', b = Object.assign({ id: c.bk.length, p, ch, kind, bld: r.p(0.5) ? 'main' : 'annex', name: name(), phone: phone(), err: [], word: r.pick(WORD[ch] || [ch]) }, fix || {});
      if (kind === 'refund' && rate) kind = b.kind = 'one';
      if (kind === 'partsNoMemo' && (!COLOR[ch] || ch === '야놀자' || ch === '여기어때')) kind = b.kind = 'parts';   // 색이 없거나 하드블럭 색(노랑 · 분홍)은 메모가 없으면 매출로 읽지 않는 것이 규칙(C13)
      if ((kind === 'rooms' || kind === 'rooms2') && ch === '에어비앤비') kind = b.kind = 'one';
      if ((kind === 'cancel' || kind === 'rebook') && FMT[p].noState) kind = b.kind = 'one';
      const mEnd = next + '-01';
      if (!b.ci) { if (kind === 'cross' || kind === 'rates') { b.n = r.int(2, 7); b.ci = add(mEnd, -r.int(1, b.n - 1)); } else if (kind === 'prev') { b.n = r.int(2, 6); b.ci = add(M + '-01', -r.int(1, b.n - 1)); } else { b.n = /^(multi|parts|move)/.test(kind) ? r.int(2, 5) : kind === 'one' || kind === 'jitter' ? r.pick([1, 1, 1, 2, 3]) : r.int(1, 3); b.ci = M + '-' + String(r.int(1, mLen(M) - b.n + 1 > 0 ? mLen(M) - b.n + 1 : 1)).padStart(2, '0'); if (add(b.ci, b.n) > mEnd) b.ci = add(mEnd, -b.n); } }
      b.co = add(b.ci, b.n); b.no = b.no || num(ch, b.tail); b.no2 = ch === '익스피디아' ? '88' + r.int(1e6, 9e6) : ch === '트립토파즈' ? 'TP' + r.int(1e6, 9e6) : ch === '트립닷컴' ? null : ch === '디다트래블' ? null : null;
      b.booked = add(b.ci, -r.int(1, 25)); if (rate) b.booked = r.p(0.5) ? '2026-10-' + r.int(10, 31) : '2026-11-0' + r.int(1, 9);
      const k = kind === 'rooms' || kind === 'rooms2' ? r.int(2, 3) : 1; b.k = k;
      const raw = (r.p(0.5) ? r.int(40, 260) * 1000 : r.int(40000, 260000)) * b.n * k; b.raw = raw;
      if (ch === '부킹닷컴') { b.pct = rateBk(b.booked); b.exact = raw * (1 - b.pct / 100); b.total = Math.round(b.exact); if (r.p(0.3)) b.total = r.p(0.5) ? Math.floor(b.exact) : Math.ceil(b.exact); }
      else if (ch === '익스피디아') { b.pct = r.p(0.6) ? 18 : 25; b.total = Math.round(raw * (1 - b.pct / 100)); } else b.total = raw;
      const row = (no, amt, st, x) => Object.assign({ no, no2: b.no2, name: b.name, phone: b.phone, amt, ci: b.ci, co: b.co, n: b.n, st: st || 'ok', booked: b.booked, room: r.p(0.5) ? (b.bld === 'annex' ? '[신관] ' : '[본관] ') + '디럭스' : '디럭스' }, x || {});
      b.rows = []; b.cells = [];
      const memo = no => `${b.word} - 시험\n\n예약 번호\n${no}\n${b.name}\n${b.phone}`; b.memo = memo;
      const cell = (room, d, n, amt, m) => b.cells.push({ bld: b.bld, room, d, n, amt, color: COLOR[ch] || null, memo: m === undefined ? memo(b.no) : m });
      if (kind === 'cancel') { b.rows.push(row(b.no, raw, 'cxl')); b.total = 0; b.gone = true; return b; }
      if (kind === 'rebook') { b.oldNo = num(ch); b.rows.push(row(b.oldNo, raw, 'cxl')); }
      if (kind === 'refund') { const back = r.int(5, 30) * 1000; b.rows.push(row(b.no, raw), row(b.no, -back)); b.total = raw - back; }
      else if (kind === 'rooms2') { const a = Math.floor(raw / k); for (let i = 0; i < k; i++) b.rows.push(row(b.no, i < k - 1 ? a : raw - a * (k - 1))); if (ch === '부킹닷컴') { b.exact = null; b.total = b.rows.reduce((s, x) => s + Math.round(x.amt * (1 - b.pct / 100)), 0); } else if (ch === '익스피디아') b.total = b.rows.reduce((s, x) => s + Math.round(x.amt * (1 - b.pct / 100)), 0); }
      else b.rows.push(row(b.no, raw));
      const P = b.total, out = add(b.ci, b.n);
      if (k > 1) { const a = Math.floor(P / k), used = []; for (let i = 0; i < k; i++) { const room = roomFor(b.bld, b.ci, out, used); used.push(room); cell(room, b.ci, b.n, i < k - 1 ? a : P - a * (k - 1)); } }
      else if (kind === 'move') { const n1 = r.int(1, b.n - 1), mid = add(b.ci, n1), r1 = roomFor(b.bld, b.ci, mid), r2 = roomFor(b.bld, mid, out, [r1]), pay = r.p(0.7) ? P : Math.round(P * n1 / b.n); cell(r1, b.ci, n1, pay); cell(r2, mid, b.n - n1, P - pay); }
      else if (/^parts/.test(kind)) { const n1 = r.int(1, b.n - 1), room = roomFor(b.bld, b.ci, out), a = Math.round(P * n1 / b.n); cell(room, b.ci, n1, a); cell(room, add(b.ci, n1), b.n - n1, P - a, kind === 'parts' ? undefined : kind === 'partsNoNo' ? `${b.word} - 시험` : null); if (kind === 'partsNoMemo') b.cells[1].color = COLOR[ch] || null; }
      else { const room = roomFor(b.bld, b.ci, out), seg = []; let d = b.ci; while (d < out) { const e = [ymAdd(d.slice(0, 7), 1) + '-01', out].sort()[0]; seg.push([d, diff(d, e)]); d = e; }
        if (seg.length < 2) { cell(room, b.ci, b.n, P); if (kind === 'rates') b.kind = 'one'; }
        else { let acc = 0, m; if (kind === 'rates') { const w = []; for (let i = 0; i < b.n; i++) w.push(r.int(8, 14)); const sw = w.reduce((a, x) => a + x, 0); b.night = []; let q = 0; w.forEach((x, i) => { const v = i === b.n - 1 ? P - q : Math.round(P * x / sw); q += v; b.night.push(v); }); m = memo(b.no) + '\n' + b.night.map((v, i) => add(b.ci, i) + '\t' + v.toLocaleString('en-US')).join('\n'); }
          seg.forEach(([d, n], i) => { const v = b.night ? b.night.slice(diff(b.ci, d), diff(b.ci, d) + n).reduce((a, x) => a + x, 0) : i === seg.length - 1 ? P - acc : Math.round(P * n / b.n); acc += v; cell(room, d, n, v, m); }); } }
      return b;
    };
    c.mk = mk;
    const put = b => { c.bk.push(b); return b; };
    // 플랫폼마다 그 달 첫날 · 끝날에 정상 예약 하나씩(파일이 그 달을 다 덮게 — 덮지 않는 자료는 noAnchor로 따로)
    if (!o.noAnchor) plats.forEach(p => { put(mk(p, 'one', { n: 1, ci: M + '-01', anchor: true })); put(mk(p, 'one', { n: 1, ci: add(next + '-01', -1), anchor: true })); });
    for (let i = 0; i < o.n; i++) { const p = r.pick(plats), last = c.bk[c.bk.length - 1]; put(mk(p, r.pick(K), o.near && last && !last.anchor && r.p(0.5) ? { tail: last.no.slice(-4) } : null)); }
    // 파일과 비교하지 않는 예약(직접 확인 · 현장결제 · VIP)
    const cis = [...new Set(c.bk.filter(b => b.rows.length && !b.gone && b.ci.slice(0, 7) === M).map(b => b.ci))].filter(d => add(d, 3) <= next + '-01');   // 파일 예약이 있는 날에만(그런 예약뿐인 날은 directAny로 따로 — 알려진 문제 F1이 다른 결과를 가리지 않게)
    const solo = (ch, kind) => { const n = r.pick([1, 1, 2, 3]), ci = o.directAny || !cis.length ? M + '-' + String(r.int(1, mLen(M) - 3)).padStart(2, '0') : r.pick(cis), bld = r.p(0.5) ? 'main' : 'annex', amt = r.int(40, 200) * 1000 * n, no = num(ch), room = roomFor(bld, ci, add(ci, n)); return { id: c.bk.length, ch, kind, bld, ci, co: add(ci, n), n, no, name: name(), err: [], rows: [], total: amt, word: ch, cells: [{ bld, room, d: ci, n, amt, color: COLOR[ch] || null, memo: `${ch} - 시험` + (kind === 'direct' ? `\n\n예약 번호\n${no}` : '') }] }; };
    for (let i = 0; i < (o.direct === undefined ? r.int(0, 2) : o.direct); i++) put(solo(r.pick(o.directCh || DIRECT.concat(plats.includes('에어비앤비') ? [] : ['에어비앤비'])), 'direct'));
    for (let i = 0; i < (o.nonplat === undefined ? r.int(0, 2) : o.nonplat); i++) put(solo(r.pick(NONPLAT), 'nonplat'));
    // 돈이 아닌 칸: 무료 숙박 · Miss · 빈 글자, 기타 결제
    c.months.forEach(m => ['main', 'annex'].forEach(b => { const d = m + '-' + String(r.int(2, 26)).padStart(2, '0'); c.extra.push({ bld: b, room: roomFor(b, d, add(d, 1)), d, n: 1, amt: '소유주', color: null, memo: null }); }));
    if (r.p(0.4)) { const d = M + '-' + r.int(10, 27); c.extra.push({ bld: 'main', room: roomFor('main', d, add(d, 1)), d, n: 1, amt: r.pick(['Miss', 'none', '객실보수', 'UHC', '배정불가']), color: null, memo: null }); }
    c.misc = { main: [], annex: [] }; if (r.p(0.4)) ['main', 'annex'].forEach(b => { if (r.p(0.6)) c.misc[b].push([M + '-' + r.int(10, 27), r.int(1, 30) * 1000]); });
    (o.errs || []).forEach(e => { if (typeof e === 'function') e(c); else ERR[e](c); });
    return c;
  }

  // ---- 틀린 곳 심기 ---- 각 함수는 예약을 골라(정상인 것) 한 곳을 틀리게 하고 b.err에 이름을 남긴다. 고를 예약이 없으면 새로 만든다
  const pickB = (c, ok, kind, plats) => { const L0 = c.bk.filter(b => b.rows.length && !b.gone && !b.err.length && !b.anchor && (!ok || ok(b))); if (L0.length) return c.r.pick(L0); for (let i = 0; i < 40; i++) { const b = c.mk(c.r.pick(plats || c.plats), kind || 'one'); if (!ok || ok(b)) { c.bk.push(b); return b; } } return null; };
  const mark = (b, e, x) => { if (b) { b.err.push(e); Object.assign(b, x || {}); } return b; };
  const setMemo = (b, f) => b.cells.forEach(x => { if (x.memo) x.memo = f(x.memo); });
  const allRates = b => b.ch === '부킹닷컴' || b.ch === '익스피디아';
  const ERR = {
    '금액 다름': c => { const b = pickB(c, b => b.cells.some(x => x.amt > 0)); if (!b) return; const x = c.r.pick(b.cells.filter(x => x.amt > 0)); let d = c.r.pick([10, 100, 1000, 9000, 10000, -10, -900, -1000, -10000, x.amt * 9, 27000, 40000]); if (b.ch === '익스피디아' && Math.abs(d) < 1000) d = 7000; if (x.amt + d < 0) d = 5000; x.amt += d; mark(b, '금액 다름', { d }); },
    '금액 1원 · 2원 다름': c => { const b = pickB(c, b => !allRates(b) && b.ch !== '웹베즈' && b.cells.length === 1 && b.rows.length === 1); if (!b) return; const d = c.r.pick([1, -1, 2, -2]); b.cells[0].amt += d; mark(b, '금액 1원 · 2원 다름', { d }); },
    '두 자리 뒤바꿈': c => { const b = pickB(c, b => b.cells.length === 1 && /^(\d)(?!\1)\d/.test(String(b.cells[0].amt)) && String(b.cells[0].amt)[1] !== '0'); if (!b) return; const s = String(b.cells[0].amt), v = +(s[1] + s[0] + s.slice(2)); const d = v - b.cells[0].amt; b.cells[0].amt = v; mark(b, '두 자리 뒤바꿈', { d }); },
    '부킹 18%로 적음': c => { const b = pickB(c, b => b.ch === '부킹닷컴' && b.cells.length === 1 && b.rows.length === 1, 'one', ['부킹닷컴']); if (!b) return; const v = Math.round(b.raw * 0.82), d = v - b.cells[0].amt; b.cells[0].amt = v; mark(b, '부킹 18%로 적음', { d }); },
    '부킹 옛 요율로 적음': c => { const b = pickB(c, b => b.ch === '부킹닷컴' && b.cells.length === 1 && b.rows.length === 1, 'one', ['부킹닷컴']); if (!b) return; const v = Math.round(b.raw * (1 - (b.pct === 20.5 ? 19.69 : 20.5) / 100)), d = v - b.cells[0].amt; b.cells[0].amt = v; mark(b, '부킹 옛 요율로 적음', { d }); },
    '수수료를 안 뺌': c => { const b = pickB(c, b => allRates(b) && b.cells.length === 1 && b.rows.length === 1, 'one', c.plats.filter(p => /부킹|익스/.test(p)).concat('부킹닷컴').slice(0, 1)); if (!b) return; const d = b.raw - b.cells[0].amt; b.cells[0].amt = b.raw; mark(b, '수수료를 안 뺌', { d }); },
    '예약표에 없음': c => { const b = pickB(c); if (!b) return; b.cells = []; mark(b, '예약표에 없음', { d: -b.total }); },
    '파일에 없음': c => { const b = pickB(c, b => b.kind !== 'prev'); if (!b) return; b.rows = []; mark(b, '파일에 없음', { d: b.total }); },
    '취소인데 예약표에 남음': c => { const b = pickB(c, b => b.kind !== 'refund' && b.kind !== 'rebook' && !FMT[b.p].noState && b.cells.length, 'one', c.plats.filter(p => !FMT[p].noState).concat('아고다').slice(0, 1)); if (!b) return; b.rows.forEach(x => { x.st = 'cxl'; }); mark(b, '취소인데 예약표에 남음', { d: b.total }); },
    '번호 오기입': c => { const b = pickB(c); if (!b) return; const no = c.num(b.ch); setMemo(b, m => m.replace(b.no, no)); mark(b, '번호 오기입', { d: 0, sheetNo: no, soft: true }); },
    '번호 한 자리 틀림': c => { const b = pickB(c, b => /\d{6}/.test(b.no)); if (!b) return; const i = b.no.search(/\d{4}$/) - 1 - c.r.int(0, 1), ch = b.no[i], no = /\d/.test(ch) ? b.no.slice(0, i) + (+ch + c.r.int(1, 9)) % 10 + b.no.slice(i + 1) : b.no.slice(0, -1) + (+b.no.slice(-1) + 1) % 10; setMemo(b, m => m.replace(b.no, no)); mark(b, '번호 한 자리 틀림', { d: 0, sheetNo: no, soft: true }); },
    '번호 없음': c => { const b = pickB(c); if (!b) return; setMemo(b, m => m.replace('예약 번호\n' + b.no + '\n', '')); mark(b, '번호 없음', { d: 0, soft: true }); },
    '메모 없음(색만)': c => { const b = pickB(c, b => b.cells.every(x => x.color) && b.ch !== '야놀자' && b.ch !== '여기어때', 'one'); if (!b) return; b.cells.forEach(x => { x.memo = null; }); mark(b, '메모 없음(색만)', { d: 0 }); },
    '색도 메모도 없음': c => { const b = pickB(c); if (!b) return; b.cells.forEach(x => { x.memo = null; x.color = null; }); mark(b, '색도 메모도 없음', { d: 0 }); },
    '플랫폼을 다르게 적음': c => { const b = pickB(c); if (!b) return; const w = c.r.pick(['아고다', '야놀자', '링크페이', '쿠팡', '현장결제', '네이버', '여기어때'].filter(x => x !== b.ch)); setMemo(b, m => m.replace(b.word + ' - ', w + ' - ')); b.cells.forEach(x => { x.color = COLOR[w]; }); mark(b, '플랫폼을 다르게 적음', { d: 0, wrongCh: w }); },
    '입실일 틀림': c => { const b = pickB(c, b => b.cells.length === 1 && b.kind !== 'prev'); if (!b) return; const x = b.cells[0], d = c.r.pick([1, -1, 1, 2]), nd = add(x.d, d); x.d = nd; if (nd < c.start) x.d = add(nd, 2); x.room = c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]); mark(b, '입실일 틀림', { d: 0, shift: d }); },
    '박수 틀림': c => { const b = pickB(c, b => b.cells.length === 1 && b.kind !== 'prev'); if (!b) return; const x = b.cells[0], n = x.n > 1 && c.r.p(0.5) ? x.n - 1 : x.n + 1; x.n = n; x.room = c.roomFor(b.bld, x.d, add(x.d, n), [x.room]); mark(b, '박수 틀림', { d: 0 }); },
    '같은 예약을 두 방에': c => { const b = pickB(c, b => b.cells.length === 1 && b.k === 1); if (!b) return; const x = b.cells[0]; b.cells.push(Object.assign({}, x, { room: c.roomFor(b.bld, x.d, add(x.d, x.n), [x.room]) })); mark(b, '같은 예약을 두 방에', { d: x.amt }); },
    '다른 날에 또 적음': c => { const b = pickB(c, b => b.cells.length === 1 && b.k === 1 && b.kind !== 'prev' && add(b.co, 5) < ymAdd(c.M, 1) + '-01'); if (!b) return; const x = b.cells[0], d = add(x.d, x.n + c.r.int(1, 4)), n = 1; b.cells.push(Object.assign({}, x, { d, n, room: c.roomFor(b.bld, d, add(d, n), [x.room]) })); mark(b, '다른 날에 또 적음', { d: x.amt }); },
    '달 나눈 금액 틀림': c => { const b = pickB(c, b => (b.kind === 'cross' || b.kind === 'rates') && b.cells.length === 2, 'cross'); if (!b) return; const d = Math.max(500, Math.round(b.total * 0.1)); b.cells[0].amt += d; b.cells[1].amt -= d; mark(b, '달 나눈 금액 틀림', { d: 0, monthOnly: true }); },
    '달을 나누지 않음': c => { const b = pickB(c, b => b.kind === 'cross' && b.cells.length === 2, 'cross'); if (!b) return; const a = b.cells[0]; a.amt += b.cells[1].amt; a.n = b.n; a.room = c.roomFor(b.bld, a.d, add(a.d, a.n), [a.room]); b.cells.length = 1; mark(b, '달을 나누지 않음', { d: 0, monthOnly: true }); },
    '두 예약 금액이 서로 바뀜': c => { const a = pickB(c, b => b.cells.length === 1); if (!a) return; a.err.push('x'); const b = pickB(c, b => b.cells.length === 1 && Math.abs(b.cells[0].amt - a.cells[0].amt) > 200); a.err.pop(); if (!b) return; const t = a.cells[0].amt; mark(a, '두 예약 금액이 서로 바뀜', { d: b.cells[0].amt - t }); mark(b, '두 예약 금액이 서로 바뀜', { d: t - b.cells[0].amt }); a.cells[0].amt = b.cells[0].amt; b.cells[0].amt = t; },
    '더하면 0이 되는 두 차이': c => { const a = pickB(c, b => b.cells.length === 1 && b.ch !== '익스피디아'); if (!a) return; a.err.push('x'); const b = pickB(c, b => b.cells.length === 1 && b.ch === a.ch); a.err.pop(); if (!b || b.cells[0].amt < 9000) return; const d = c.r.pick([3000, 5000, 8000]); a.cells[0].amt += d; b.cells[0].amt -= d; mark(a, '더하면 0이 되는 두 차이', { d }); mark(b, '더하면 0이 되는 두 차이', { d: -d }); },
    '금액을 글자로 적음': c => { const b = pickB(c, b => b.cells.length === 1); if (!b) return; const x = b.cells[0], v = x.amt; x.amt = c.r.pick([v.toLocaleString('en-US') + '원', '₩' + v.toLocaleString('en-US')]); mark(b, '금액을 글자로 적음', { d: -v }); },
    '다른 동에 적음': c => { const b = pickB(c, b => b.cells.length === 1); if (!b) return; b.rows.forEach(x => { x.room = (b.bld === 'annex' ? '[신관] ' : '[본관] ') + '디럭스'; }); const x = b.cells[0], o = b.bld === 'annex' ? 'main' : 'annex'; x.bld = o; x.room = c.roomFor(o, x.d, add(x.d, x.n)); mark(b, '다른 동에 적음', { d: 0 }); },
    '파일 금액 빈칸': c => { const b = pickB(c, b => b.rows.length === 1 && b.cells.length); if (!b) return; b.rows[0].amt = null; mark(b, '파일 금액 빈칸', { d: null }); },
    '파일 번호 빈칸': c => { const b = pickB(c, b => b.rows.length === 1 && b.ch !== '트립토파즈' && b.ch !== '익스피디아'); if (!b) return; b.rows[0].no = null; mark(b, '파일 번호 빈칸', { d: null }); },
    '파일 날짜 이상': c => { const b = pickB(c, b => b.rows.length === 1); if (!b) return; b.rows[0].badCi = c.r.pick([null, '미정', '11월5일']); mark(b, '파일 날짜 이상', { d: null }); },
    '파일 금액이 외화': c => { const b = pickB(c, b => b.rows.length === 1 && b.ch !== '에어비앤비'); if (!b) return; b.rows[0].amt = 'USD ' + (b.rows[0].amt / 1300).toFixed(2); mark(b, '파일 금액이 외화', { d: null }); },
    '파일 상태를 모름': c => { const p = c.plats.filter(p => !FMT[p].noState && p !== '여기어때'); if (!p.length) return; const b = pickB(c, b => p.includes(b.p) && b.rows.length === 1, 'one', p); if (!b) return; b.rows[0].stTxt = c.r.pick(['승인 대기', '보류', 'pending review', '']); mark(b, '파일 상태를 모름', { d: 0 }); },
    '확정과 취소가 함께': c => { const p = c.plats.filter(p => !FMT[p].noState); if (!p.length) return; const b = pickB(c, b => p.includes(b.p) && b.rows.length === 1, 'one', p); if (!b) return; b.rows.push(Object.assign({}, b.rows[0], { st: 'cxl' })); if (c.r.p(0.5)) b.rows.reverse(); mark(b, '확정과 취소가 함께', { d: 0 }); }
  };

  // ---- 파일 만들기 ---- mode: fast(표 그대로) | xlsx | csv
  const cellsTo = c => { const o = { main: [], annex: [] }; c.bk.forEach(b => b.cells.forEach(x => o[x.bld].push([x.room, x.d, x.n, x.amt, x.color, x.memo]))); c.extra.forEach(x => o[x.bld].push([x.room, x.d, x.n, x.amt, x.color, x.memo])); return o; };
  function tableOf(p, rows, r) { const F = FMT[p], list = rows.map(t => { const a = F.f(t); if (t.badCi !== undefined) { const k = F.h.findIndex(h => ({ '아고다': 'StayDateFrom', '야놀자': '입실일시', '여기어때': '입실 일시', '네이버': '이용기간', '트립닷컴': '체크인 날짜', '트립토파즈': '체크인', '부킹닷컴': '체크인', '익스피디아': '체크인', '디다트래블': 'Check In Date', '웹베즈': 'ARRIVAL', '웹베즈 예약 목록': 'Check-In', '트래블로카': 'Check In', 'FLAT 자체예약': '체크인', 'FLAT 공홈': '체크인', '에어비앤비': '시작일' })[p] === h); a[k] = t.badCi; } if (t.stTxt !== undefined) { const k = F.h.findIndex(h => /상태|Status/.test(h)); a[k] = t.stTxt || null; } if (t.no === null) a[0] = p === '에어비앤비' ? a[0] : null; if (t.no === null && p === '에어비앤비') a[2] = null; if (t.no === null && p === '웹베즈 예약 목록') a[1] = null; return a; }); return [F.h].concat(list); }
  const mkFile = (name, aoa, mode) => { if (mode === 'xlsx' || mode === 'csv') { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1'); const b = mode === 'csv' ? Buffer.from('\ufeff' + X.utils.sheet_to_csv(wb.Sheets.Sheet1)) : X.write(wb, { type: 'buffer', bookType: 'xlsx', compression: false }); return { name: name + '.' + mode, bytes: new Uint8Array(b), sha256: crypto.createHash('md5').update(b).digest('hex') }; }
    return { name: name + '.xlsx', bytes: tag(['Sheet1'], () => ({ SheetNames: ['Sheet1'], Sheets: { Sheet1: X.utils.aoa_to_sheet(aoa) } })), sha256: crypto.createHash('md5').update(JSON.stringify(aoa)).digest('hex') }; };
  // → 플랫폼마다 파일 하나(줄 순서는 섞음). filt(줄, 예약)로 일부만
  function filesOf(c, mode, filt, shuffleSeed) {
    const by = {}; c.bk.forEach(b => b.rows.forEach(t => { if (filt && !filt(t, b)) return; (by[b.p] = by[b.p] || []).push(t); })); const r = rng(shuffleSeed === undefined ? c.seed ^ 0x5bd1e995 : shuffleSeed);
    return r.shuf(Object.keys(by)).map(p => mkFile(asOf(p).replace(/ /g, ''), tableOf(p, r.shuf(by[p]), r), mode));
  }
  const bookOf = (c, sh) => { const o = cellsTo(c), r = sh === undefined ? null : rng(sh); return { main: r ? r.shuf(o.main) : o.main, annex: r ? r.shuf(o.annex) : o.annex, misc: c.misc, start: c.start, days: c.days }; };
  return { L, X2, rng, world, sheetOf, gen, ERR, FMT, PLAT, asOf, COLOR, DIRECT, NONPLAT, filesOf, mkFile, tableOf, bookOf, cellsTo, clearReg, add, diff, ymAdd, mLen, iso, tag, rateBk };
};
