/* 플랫폼 파일 읽는 법 더하기(2026-12-24, 11월 실제 파일 대조 — Ops 11기 A1~A5). 엔진(js/settle/recon.js)은 na/ 원본 사본이라 고치지 않고, 엔진이 읽는 정의표(CHANNEL_DEFS)에 여기서 더한다.
   계산 기준(수수료 · 비교 금액)은 바꾸지 않는다: 새 정의는 모두 "받은 금액 그대로". recon.js 바로 뒤에 불러온다(일일 · 월 정산이 같은 파일 — 원칙 4).
   - 웹베즈: 옛 모양(REFER · WRBTR · ARRIVAL)은 그대로 두고 예약 목록 모양을 더함. 번호 = "HTL-WBD-숫자"의 숫자.
   - 트래블로카: Net Fare = 예약표 금액(수수료를 다시 빼지 않음).
   - 에어비앤비: 지급 내역에서 「예약」 줄의 첫 「금액」(순입금)만. 한 예약이 여러 줄로 나뉘어 들어오면 더해 한 줄로.
   - 네이버: 이용기간의 끝 날짜 = 체크아웃. - FLAT 공홈: 체크인 자정(24:00) = 앞날 — 엑셀이 날짜 숫자로 바꾼 칸도. */
(function (G) {
  "use strict";
  const E = G.OPS.Settle.recon, D = E.CHANNEL_DEFS, DAY = 864e5, cancel = v => /cancel|취소/i.test(String(v == null ? "" : v));
  D["웹베즈 예약 목록"] = { signature: ["Confirmation", "Supplier Ref", "Check-In", "Check-Out", "Total"], asChannel: "웹베즈", resNoCols: ["Confirmation"], altResNoCols: ["Supplier Ref"], altIdCols: ["Supplier Ref"], resNoDigits: true,
    nameCol: "Guest", amountCol: "Total", checkinCol: "Check-In", checkoutCol: ["Check-Out"], nightsCol: ["Nights"], cancelCol: "Status", isCancelled: cancel, defaultFeePct: 0 };
  D["트래블로카"] = { signature: ["Itinerary ID", "Net Fare"], resNoCols: ["Itinerary ID"], nameCol: "Guests", amountCol: "Net Fare", checkinCol: "Check In", checkoutCol: ["Check Out"], cancelCol: "Status", isCancelled: cancel, defaultFeePct: 0 };
  D["에어비앤비"] = { signature: ["확인 코드", "순입금(예약별)"], resNoCols: ["확인 코드"], nameCol: "게스트", amountCol: "순입금(예약별)", checkinCol: "시작일", checkoutCol: ["종료일"], nightsCol: ["숙박 일수"], cancelCol: null, paidOnly: true, isCancelled: () => false, defaultFeePct: 0 };   // paidOnly = 실제로 들어온 돈만 적힌 파일이라 취소를 가릴 상태 칸이 필요 없음

  // 네이버 「26. 11. 3.(화) ~ 26. 11. 5.(목)」 — 끝 날짜에 연도가 없으면 시작 연도(시작보다 앞이면 다음 해)
  D["네이버"].checkoutParser = raw => {
    const t = String(raw == null ? "" : raw), i = t.search(/[~～∼]/); if (i < 0) return null;
    const m = /(?:(\d{2,4})\s*[.\-/]\s*)?(\d{1,2})\s*[.\-/]\s*(\d{1,2})/.exec(t.slice(i + 1)), a = D["네이버"].checkinParser(t); if (!m || !a) return null;
    const mk = y => new Date(Date.UTC(y, +m[2] - 1, +m[3])); if (m[1]) return mk(+m[1] < 100 ? 2000 + +m[1] : +m[1]);
    const d = mk(a.getUTCFullYear()); return d < a ? mk(a.getUTCFullYear() + 1) : d;
  };

  // FLAT 공홈: 글자 「2026-11-30 00:00」뿐 아니라 CSV를 열 때 날짜 숫자로 바뀐 자정(소수부 0)도 앞날. 소수부는 계산 오차만큼만 봐준다
  const flat = D["FLAT 공홈"], flat0 = flat.checkinParser;
  flat.checkinParser = raw => { if (typeof raw !== "number" || !isFinite(raw)) return flat0(raw); const n = Math.round(raw), mid = Math.abs(raw - n) < 1e-5; return E.excelSerialToDate(mid ? n - 1 : raw); };

  // ---- 에어비앤비 지급 내역 → 예약 한 건에 한 줄 ----
  const norm = v => String(v == null ? "" : v).replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim(), low = v => norm(v).toLowerCase().replace(/\s/g, "");
  const COL = { kind: ["유형", "종류", "type"], code: ["확인코드", "예약코드", "confirmationcode"], from: ["시작일", "체크인", "startdate"], to: ["종료일", "체크아웃", "enddate"], nights: ["숙박일수", "박수", "박", "nights"], guest: ["게스트", "guest"], amt: ["금액", "amount"], cur: ["통화", "통화단위", "currency"] };
  const full = v => norm(v) !== "";
  // 표(칸 배열) — CSV는 글자 그대로(날짜를 엑셀이 멋대로 바꾸지 않게), 엑셀은 화면에 보이는 값이 아니라 원래 값
  function table(bytes) {
    const bin = bytes[0] === 0x50 && bytes[1] === 0x4B || bytes[0] === 0xD0 && bytes[1] === 0xCF; let wb = null;
    try {
      if (bin) wb = G.XLSX.read(bytes, { type: "array" });
      else { let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { t = new TextDecoder("euc-kr").decode(bytes); } wb = G.XLSX.read(t, { type: "string", raw: true }); }
    } catch (e) { return null; }
    const ws = wb.Sheets[wb.SheetNames[0]]; return ws && ws["!ref"] ? G.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, blankrows: true, defval: null }) : null;
  }
  const headOf = T => { for (let r = 0; r < Math.min(T.length, 12); r++) { const h = Array.from(T[r] || [], low), at = {}; Object.keys(COL).forEach(k => { at[k] = h.findIndex(x => COL[k].includes(x)); });   // findIndex = 「금액」이 두 번이면 앞 것
    if (at.kind >= 0 && at.code >= 0 && at.from >= 0 && at.amt >= 0) return { r, at }; } return null; };
  const isAirbnb = bytes => { const T = table(bytes); return !!(T && headOf(T)); };
  const iso = v => { if (typeof v === "string") { const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v); if (m) v = `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; } const d = E.excelSerialToDate(v); return d ? d.toISOString().slice(0, 10) : norm(v); };
  // → { bytes(엔진에 넣을 표), src: 새 표 줄 → 원래 줄 번호, got: 예약 줄 수, odd: [{ row, why }] 예약도 지급도 아닌 줄(조정 등) }
  function airbnb(bytes) {
    const T = table(bytes), H = T && headOf(T); if (!H) return null;
    const c = H.at, rows = [], by = new Map(), odd = []; let got = 0;
    for (let r = H.r + 1; r < T.length; r++) {
      const x = T[r] || [], v = k => (c[k] < 0 ? null : x[c[k]]), kind = norm(v("kind")); if (!x.some(full)) continue;
      if (/payout|지급|송금|입금/i.test(kind) && !/예약|조정|환불/.test(kind)) continue;                       // 여러 예약을 묶어 보낸 돈 — 예약 줄과 두 번 세지 않음
      if (!/^(예약|숙박|reservation|booking)$/i.test(kind)) { odd.push({ row: r + 1, why: `모르는 종류 「${kind.slice(0, 20) || "빈칸"}」 — 예약 금액에 넣지 않았습니다. 그 예약의 금액이 맞는지 확인해 주세요` }); continue; }
      got++;
      const code = norm(v("code")).toUpperCase(), a = typeof v("amt") === "number" ? v("amt") : /^-?[\d,]+(\.\d+)?$/.test(norm(v("amt"))) ? Number(norm(v("amt")).replace(/,/g, "")) : v("amt");
      const e = { code, guest: norm(v("guest")), from: iso(v("from")), to: c.to < 0 ? "" : iso(v("to")), nights: v("nights"), cur: norm(v("cur")), amt: a, row: r + 1 }, k = code + "|" + e.from, o = code && by.get(k);
      if (o && typeof o.amt === "number" && typeof a === "number" && o.cur === e.cur) o.amt += a; else { rows.push(e); if (code) by.set(k, e); }
    }
    const ws = G.XLSX.utils.aoa_to_sheet([["확인 코드", "게스트", "시작일", "종료일", "숙박 일수", "순입금(예약별)", "통화"]].concat(rows.map(e => [e.code || null, e.guest, e.from, e.to || null, full(e.nights) ? e.nights : null, full(e.amt) ? e.amt : null, e.cur || "KRW"])));
    const wb = G.XLSX.utils.book_new(); G.XLSX.utils.book_append_sheet(wb, ws, "예약");
    return { bytes: new Uint8Array(G.XLSX.write(wb, { type: "array", bookType: "xlsx" })), src: [H.r + 1].concat(rows.map(e => e.row)), got, merged: got - rows.length, odd };
  }

  const add0 = E.addPlatform, last = () => E.state().platformFilesData.slice(-1)[0] || null;
  E.addPlatform = (bytes, name) => {
    let air = null; try { air = airbnb(bytes); } catch (e) { air = null; }
    const n = E.state().platformFilesData.length, out = add0(air ? air.bytes : bytes, name), e = last();
    if (E.state().platformFilesData.length === n || !e) return out;
    if (air) { e.srcRow = air.src; e.air = { got: air.got, merged: air.merged, odd: air.odd }; }
    // FLAT 공홈: 시각 없이 날짜만 적힌 칸은 자정이 아니다 → 글자로 돌려 앞날로 옮기지 않는다
    if (e.idx && flat.signature.every(s => e.idx[s] !== undefined)) {
      const ws = e.wb.Sheets[e.wb.SheetNames[0]]; let k = 0;
      for (let r = e.headerRow + 1, z = G.XLSX.utils.decode_range(ws["!ref"]).e.r; r <= z; r++) { const x = ws[G.XLSX.utils.encode_cell({ r, c: e.idx["체크인"] })]; if (x && x.t === "n" && Number.isInteger(x.v) && x.w && /[-\/.년]/.test(x.w) && !/:/.test(x.w)) { x.t = "s"; x.v = E.excelSerialToDate(x.v).toISOString().slice(0, 10); k++; } }
      if (k) E.parsePlatformFile(e);
    }
    // 웹베즈: 플랫폼 번호(HTL-WBD-…)가 Confirmation이 아니라 Supplier Ref에 있는 파일이면 그 칸을 번호로
    const W = D["웹베즈 예약 목록"];
    if (e.idx && W.signature.every(s => e.idx[s] !== undefined)) {
      const ws = e.wb.Sheets[e.wb.SheetNames[0]], hit = col => { let k = 0; for (let r = e.headerRow + 1; r <= e.headerRow + 60; r++) { const x = ws[G.XLSX.utils.encode_cell({ r, c: e.idx[col] })]; if (x && /WBD/i.test(String(x.v))) k++; } return k; };
      const sup = hit("Supplier Ref") > hit("Confirmation"), was = W.resNoCols[0];
      W.resNoCols = [sup ? "Supplier Ref" : "Confirmation"]; W.altResNoCols = W.altIdCols = [sup ? "Confirmation" : "Supplier Ref"];
      if (W.resNoCols[0] !== was) { E.parsePlatformFile(e); out.entry.rows = e.rows.length; }
    }
    return out;
  };
  // 엔진의 예약번호 찾기는 에어비앤비 코드(HM…)를 모른다 → 메모에 올린 파일의 코드가 실제로 적혀 있으면 그 번호로(없는 번호를 지어내지 않음). 예약표 파일 · 연동 자료 모두
  function airCells(rows) {
    const s = E.state(), codes = new Set(); s.platformFilesData.forEach(e => { if (e.channelType === "에어비앤비") (e.rows || []).forEach(r => codes.add(String(r.resNoFull).toUpperCase())); });
    if (!codes.size) return; let k = 0;
    const at = (d, r) => (d && d.getTime ? d.getTime() : d) + "|" + r, R = new Map((rows || []).map(x => [at(x.date, x.room), x]));
    s.sheetCells.forEach(c => {
      if (c.channel !== "에어비앤비" || !c.rawComment) return; const no = (String(c.rawComment).toUpperCase().match(/HM[0-9A-Z]{6,14}/g) || []).find(x => codes.has(x)); if (!no || c.reservationNo === no) return;
      c.reservationNo = no; k++; const x = R.get(at(c.date, c.room));
      if (x) x.reservationNo = no; else if (rows) rows.push({ date: c.date, room: c.room, amount: c.amount, channel: c.channel, reservationNo: no, nonOta: c.nonOta, comment: c.rawComment });
    });
    if (k) E.setInputs({});   // 월 대조의 칸 목차를 다시 만들게
  }
  const day0 = E.runDay, mon0 = E.runMonth;
  E.runDay = o => { airCells((o && o.sheetRows) || E.state().sheetRows); return day0(o); };
  E.runMonth = (M, tol) => { airCells(null); return mon0(M, tol); };
  G.SettlePlatDefs = { isAirbnb, airbnb };
})(typeof window !== "undefined" ? window : globalThis);
