// 정산 화면 시험용 작은 틀(재검수 ③) — 지어낸 예약표 칸 + 플랫폼 파일 줄 → 실제 연동 코드(Settle.gs)로 묶음을 만들고 화면 계산(settle/*.js)을 돌린다. 손님 정보 · 실제 금액 없음
//   book: { main: [[방, 'YYYY-MM-DD', 박, 금액, 색, 메모]…], annex: [...], misc: { main: [[날짜, 금액]], annex } }, start(첫 날짜) · days
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
module.exports = (ROOT, X) => {
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), SALT = crypto.createHash('sha256').update('시험 열쇠').digest('hex');
  const AG = 'EA9999', COL = { '아고다': AG, '에어비앤비': 'B6D7A8' }, memo = (no, ch) => `${ch || '아고다'} - 시험\n\n예약 번호\n${no}`;
  const serial = d => Date.parse(d + 'T00:00:00Z') / 864e5 + 25569, days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const rgb = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255 });
  function api(book) {
    const start = book.start || '2026-11-16', N = book.days || 80, C0 = 10;
    const tab = (name, rooms, cells, misc) => { const rows = [], at = (r, c) => { while (rows.length <= r) rows.push({ values: [] }); const v = rows[r].values; while (v.length <= c) v.push({}); return v[c]; }, merges = [];
      at(3, 3).effectiveValue = { stringValue: '호수' }; at(3, 1).effectiveValue = { stringValue: '객실명' };
      for (let i = 0; i < N; i++) Object.assign(at(3, C0 + i), { effectiveValue: { numberValue: serial(start) + i }, userEnteredFormat: { numberFormat: { pattern: 'm/d' } } });
      rooms.forEach((no, i) => { at(5 + i, 3).effectiveValue = { numberValue: no }; });
      cells.forEach(([no, d, n, a, color, m]) => { const r = 5 + rooms.indexOf(no), c = C0 + days(start, d), x = at(r, c); if (a !== null) x.effectiveValue = typeof a === "string" ? { stringValue: a } : { numberValue: a }; if (color) x.userEnteredFormat = { backgroundColor: rgb(color) }; if (m) x.note = m; if (n > 1) { at(r, c + n - 1); merges.push({ startRowIndex: r, endRowIndex: r + 1, startColumnIndex: c, endColumnIndex: c + n }); } });
      const ms = 5 + rooms.length + 1; at(ms, 1).effectiveValue = { stringValue: '[기타 결제 내역]' }; at(ms, 2).effectiveValue = { stringValue: '매출 반영' }; (misc || []).forEach(([d, a]) => { const x = at(ms, C0 + days(start, d)); x.effectiveValue = { numberValue: a }; x.note = '시험 결제'; }); at(ms + 3, 2).effectiveValue = { stringValue: '매출 미반영' };
      const w = Math.max(...rows.map(r => r.values.length)); rows.forEach((r, i) => at(i, w - 1)); return { properties: { title: name }, merges, data: [{ startRow: 0, startColumn: 0, rowData: rows }] }; };
    const rs = (a, base) => [...new Set(base.concat(a.map(x => x[0])))].sort((x, y) => x - y), mi = book.misc || {}, y = start.slice(0, 4);
    return { sheets: [tab(y + '(본관)', rs(book.main || [], [501, 502, 503, 504]), book.main || [], mi.main), tab(y + '(신관)', rs(book.annex || [], [301, 302]), book.annex || [], mi.annex)] };
  }
  function sync(book, months) { const cg = vm.createContext({ console }); vm.runInContext(rd('tools/gsheet-push/Settle.gs'), cg); const E = cg.ST_(cg.stWb_(api(book))); E.loadSheet(null, '예약표');
    const o = { ok: true, salt: SALT, parts: JSON.parse(JSON.stringify(cg.stPayload_(E, { mac: cg.stMac_(SALT), months: months || ['2026-11', '2026-12', '2027-01'] }).parts)) };
    // 신관을 적지 않은 시험 자료 = 신관에 무료 숙박 0원 1밤만 있음(칸이 하나도 없으면 「신관 자료 없음」으로 정상 완료가 막히므로). 칸 0을 시험하려면 annex: []
    if (!book.annex) o.parts.forEach(p => { if (p.bld === 'annex' && !p.payload.nights.length && o.parts.some(q => q.ym === p.ym && q.bld === 'main' && q.payload.nights.length)) p.payload.nights.push([p.ym + '-28', 3301, 'comp', 0, '', 0, p.ym + '-28', 1, '']); });
    return o; }
  const HEAD = ['BookingIDExternal_reference_ID', 'ReferenceSellInclusive', 'Customer_Name', 'Total_inclusive_rate', 'StayDateFrom', 'StayDateTo', 'Status'];
  // 줄 = [번호, 금액, 체크인, 체크아웃, 상태] · 여러 시트면 { sheets: [[머리 + 줄]…] }
  function file(name, rows, head, more) { const wb = X.utils.book_new(), sh = (h, r) => X.utils.aoa_to_sheet([h].concat(r)); X.utils.book_append_sheet(wb, sh(head || HEAD, rows.map(r => (r.raw ? r.raw : [r[0], r[1], 'X Y', r[1], r[2], r[3], r[4] || '확정']))), 'Sheet1'); (more || []).forEach((m, i) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(m), 'Sheet' + (i + 2)));
    const b = new Uint8Array(X.write(wb, { type: 'buffer', bookType: 'xlsx' })); return { name, bytes: b, sha256: crypto.createHash('sha256').update(b).digest('hex') }; }
  function scr() { const w = { XLSX: X }, c = vm.createContext({ XLSX: X, console, window: w, TextEncoder, TextDecoder }); c.globalThis = c;
    ['js/settle/recon.js', 'js/settle/sdb.js'].concat(['plat-defs', 'sheet-sync', 'sheet-mode', 'bld', 'ledger', 'flat', 'direct', 'explain', 'issues', 'judge', 'cover', 'infile', 'filepick', 'daily', 'month-calc', 'daystate', 'selfcheck', 'daymon', 'db-calc', 'db-recon', 'wings'].map(n => 'settle/' + n + '.js')).forEach(f => { if (fs.existsSync(path.join(ROOT, f))) vm.runInContext(rd(f), c); }); return w; }
  const day = (book, files) => { const w = scr(), s = sync(book); return { w, s, r: w.SettleDaily.run(files, 0, s) }; };
  const month = (book, files, M) => { const w = scr(), s = sync(book), l = w.SettleMonth.load(files, s); return { w, s, l, m: l.errors.length ? null : w.SettleMonth.month(M || '2026-12', 0) }; };
  return { AG, COL, HEAD, memo, api, sync, file, scr, day, month, SALT };
};
