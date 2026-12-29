/* 플랫폼 파일 읽는 법 더하기(2026-12-24, 11월 실제 파일 대조 — Ops 11기 A1~A5). 엔진(js/settle/recon.js)은 na/ 원본 사본이라 고치지 않고, 엔진이 읽는 정의표(CHANNEL_DEFS)에 여기서 더한다.
   새 정의는 모두 "받은 금액 그대로". 수수료는 부킹 · 익스피디아 둘만 실제 요율로 다시 계산한다(대표 결정 517 = 가, 2026-12-25 — 아래 RATES 한 곳). recon.js 바로 뒤에 불러온다(일일 · 월 정산이 같은 파일 — 원칙 4).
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

  // 링크페이(2026-12-27 대표 답 544 "링크페이는 스테이션에 따로 없긴해"): 플랫 자체예약 · 공홈 파일에 없다 → 스테이션과 다른 플랫폼으로 두고 파일과 비교하지 않는다([직접 확인함], settle/direct.js NOFILE).
  //   엔진 별명표(링크페이 → FLAT 자체예약)는 na/ 원본이라 그대로 두고, 이름이 같은 정의가 먼저 쓰이는 것을 이용한다. 머리 칸은 어떤 파일과도 맞지 않는 말
  D["링크페이"] = { signature: ["(링크페이는 파일 없음)"], resNoCols: [], nameCol: null, amountCol: "(없음)", checkinCol: "(없음)", cancelCol: null, isCancelled: () => false, defaultFeePct: 0 };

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
  const COL = { kind: ["유형", "종류", "type"], code: ["확인코드", "예약코드", "confirmationcode"], from: ["시작일", "체크인", "startdate"], to: ["종료일", "체크아웃", "enddate"], nights: ["숙박일수", "박수", "박", "nights"], guest: ["게스트", "guest"], amt: ["금액", "amount"], room: ["숙소", "listing"], cur: ["통화", "통화단위", "currency"] };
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
  // 「숙소」 이름에서 동을 가리는 낱말만 남긴다(무작위 시험 597 ②: 이 칸을 버려 「동 다름」을 못 찾았음). 본관 · 신관이 함께 적혀 있거나 없으면 모름 — 짐작하지 않음
  const bldWord = v => { const a = /신관|annex/i.test(v), m = /본관|메인\s*빌딩|main\s*building/i.test(v); return a === m ? "" : a ? "신관" : "본관"; };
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
      const e = { code, guest: norm(v("guest")), from: iso(v("from")), to: c.to < 0 ? "" : iso(v("to")), nights: v("nights"), room: bldWord(norm(v("room"))), cur: norm(v("cur")), amt: a, row: r + 1 }, k = code + "|" + e.from, o = code && by.get(k);
      if (o && typeof o.amt === "number" && typeof a === "number" && o.cur === e.cur) o.amt += a; else { rows.push(e); if (code) by.set(k, e); }
    }
    const ws = G.XLSX.utils.aoa_to_sheet([["확인 코드", "게스트", "시작일", "종료일", "숙박 일수", "순입금(예약별)", "통화", "숙소"]].concat(rows.map(e => [e.code || null, e.guest, e.from, e.to || null, full(e.nights) ? e.nights : null, full(e.amt) ? e.amt : null, e.cur || "KRW", e.room || null])));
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
    if (sciNo(e, bytes)) { out.alerts.push(SCI); return out; }
    readExtra(e); bookingRate(e);
    return out;
  };

  // 엑셀로 열었다 저장한 CSV는 긴 예약번호가 「2.02611E+13」처럼 바뀌어 서로 다른 예약이 같은 번호가 된다(2026-12-25 11월 실제 파일) → 한 줄이라도 있으면 그 파일은 맞추지 않는다. 모든 플랫폼 공통
  //   엑셀 파일(xlsx · xls)의 숫자 칸은 값이 온전하므로(보이는 글자만 줄어듦) 글자로 적힌 칸만 본다
  const SCI = "이 파일은 엑셀로 열었다 저장해 예약번호가 지워졌습니다 — 사이트에서 다시 받아 바로 올려 주세요";
  function sciNo(e, bytes) {
    const def = D[E.detectChannel(e.headers || [])] || D[e.channelType], bin = bytes[0] === 0x50 && bytes[1] === 0x4B || bytes[0] === 0xD0 && bytes[1] === 0xCF; if (!def || !e.idx) return false;
    const ws = e.wb.Sheets[e.wb.SheetNames[0]], cols = def.resNoCols.map(c => e.idx[c]).filter(c => c !== undefined);
    for (let r = e.headerRow + 1, z = G.XLSX.utils.decode_range(ws["!ref"]).e.r; r <= z; r++) for (const c of cols) { const x = ws[G.XLSX.utils.encode_cell({ r, c })]; if (x && /^\s*\d+(\.\d+)?E\+?\d+\s*$/i.test(String(x.t === "n" ? (bin ? "" : x.w) : x.v))) return true; }
    return false;
  }

  // ---- 실제 수수료 요율(대표 결정 517 = 가) — 요율이 바뀌면 여기 한 줄만 더한다 ----
  //   부킹: 파일의 「예약 날짜」로 정함(파일 「수수료율」 칸은 늘 18이라 쓰지 않음). 날짜를 못 읽으면 짐작하지 않고 예전처럼 파일 수수료 그대로
  //   익스피디아: 가르는 칸이 없음 → 예약표 금액과 맞는 요율(앞 것 먼저). 둘 다 아니면 앞 것 기준의 차이로 남긴다
  const BK = "부킹닷컴", EX = "익스피디아", WB = "웹베즈", RATES = { [BK]: [{ from: "", pct: 20.5 }, { from: "2026-11-01", pct: 19.69 }], [EX]: [18, 25] };
  const net = (raw, pct) => Math.round(raw * (1 - pct / 100)), has = v => v !== null && v !== undefined, txt = v => (has(v) ? String(v).trim() : "");
  const put = (r, pct) => { r.amount = net(r.rawAmount, pct); r.feePct = pct; r.feeDerived = "pct"; r.rate = pct; };
  // 엔진 줄에는 없는 두 칸(부킹 「예약 날짜」 · 익스 「총지불금」)을 붙인다. 엔진과 같은 순서로 세고, 번호가 하나라도 어긋나면 붙이지 않는다
  function readExtra(e) {
    const def = D[e.channelType]; if (e.channelType !== BK && e.channelType !== EX || !e.idx || !def.signature.every(s => e.idx[s] !== undefined)) return;
    const ws = e.wb.Sheets[e.wb.SheetNames[0]], col = names => { const n = names.find(x => e.idx[x] !== undefined); return n === undefined ? -1 : e.idx[n]; }, at = (r, c) => { const x = c < 0 ? null : ws[G.XLSX.utils.encode_cell({ r, c })]; return x ? x.v : null; };
    const no = def.resNoCols.map(c => col([c])), c1 = e.channelType === BK ? col(["예약 날짜", "예약일"]) : col(["총지불금", "총 지불금"]), got = [];
    for (let r = e.headerRow + 1, z = G.XLSX.utils.decode_range(ws["!ref"]).e.r; r <= z; r++) { const v = no.map(c => txt(at(r, c))).find(Boolean); if (v) got.push([v, at(r, c1)]); }
    if (got.length !== e.rows.length || got.some((g, i) => g[0] !== e.rows[i].resNoFull)) return;
    e.rows.forEach((x, i) => { const v = got[i][1]; if (e.channelType === EX) x.paid = E.parseAmount(v); else { const d = E.excelSerialToDate(v); x.booked = d ? d.toISOString().slice(0, 10) : ""; } });
  }
  function bookingRate(e) {
    if (e.channelType !== BK) return;
    (e.rows || []).forEach(r => { if (r.cancelled || !has(r.rawAmount)) return; if (r.booked) { put(r, RATES[BK].filter(x => x.from <= r.booked).pop().pct); r.feeDerived = "none"; } else r.noRate = true; });
  }
  // 익스: 예약번호마다 예약표 금액(칸 합)과 맞는 요율. 허용 폭은 엔진이 요율 계산에 이미 쓰는 것(pctRoundEps)뿐
  const isoD = d => (d && d.toISOString ? d.toISOString().slice(0, 10) : String(d || "").slice(0, 10)), nos = r => [...new Set([r.resNo, r.resNoFull].concat(r.altIds || []).filter(has).map(E.normKey).filter(Boolean))];
  let IDX = null; const index = () => { IDX = new Map(); (E.state().sheetCells || []).forEach(c => { const k = c.reservationNo ? E.normKey(c.reservationNo) : ""; if (k) (IDX.get(k) || IDX.set(k, []).get(k)).push(c); }); };   // 계산할 때마다 새로
  const cellsFor = rows => {
    if (!IDX) index(); const all = E.state().sheetCells || [], own = [...new Set([].concat(...[...new Set([].concat(...rows.map(nos)))].map(k => IDX.get(k) || [])))];
    if (!own.length) return { own, more: own };
    // 이어지는 칸(번호 없이 금액만) — 같은 방 · 그 숙박 기간 안
    const rm = new Set(own.map(c => E.normRoom(c.room))), a = rows.map(r => r.checkin).filter(Boolean).sort()[0], b = rows.map(r => r.checkout).filter(Boolean).sort().pop();
    return { own, more: own.concat(a && b ? all.filter(c => !c.reservationNo && Number(c.amount) && rm.has(E.normRoom(c.room)) && isoD(c.date) > a && isoD(c.date) < b) : []) };
  };
  const sum = (L, f) => L.reduce((s, x) => s + (Number(f(x)) || 0), 0), eps = (rows, n, tol) => Math.max(tol || 0, sum(rows, r => E.pctRoundEps(Object.assign({}, r, { feeDerived: "pct" })))) + Math.max(0, n - 1);
  const near = (cells, rows, f, tol) => cells.length > 0 && Math.abs(sum(cells, c => c.amount) - sum(rows, f)) <= eps(rows, cells.length, tol);
  // 같은 파일을 두 번 올리거나 기간이 겹친 줄(결정 601 ③ · 무작위 시험 5번): 엔진은 금액까지 같은 줄만 겹친 줄로 보는데 그 표시는 요율을 정한 뒤에 붙는다 → 요율은 먼저 나온 줄로만 정하고 다른 파일의 같은 줄은 그 값을 그대로 받는다(같은 값이라 엔진이 한 번만 셈)
  let TWIN = new Map();
  function twins() {
    const own = new Map(); TWIN = new Map();
    E.state().platformFilesData.forEach(e => { if (e.needsPassword || e.channelType !== EX && e.channelType !== BK && e.channelType !== WB) return; (e.rows || []).forEach(r => { const k = [e.channelType, E.normKey(r.resNoFull || r.resNo), r.checkin, r.checkout, r.rawAmount, !!r.cancelled, r.booked, r.paid].join("|"), o = own.get(k); if (!o) own.set(k, { id: e.id, r }); else if (o.id !== e.id) TWIN.set(r, o.r); }); });
  }
  function groups() {
    const by = new Map(); E.state().platformFilesData.forEach(e => { if (e.channelType !== EX && e.channelType !== BK && e.channelType !== WB || e.needsPassword) return; (e.rows || []).forEach(r => { if (r.cancelled || r.__dupOf || TWIN.has(r) || !has(r.rawAmount)) return; const k = e.channelType + "|" + E.normKey(r.resNo); (by.get(k) || by.set(k, { ch: e.channelType, rows: [] }).get(k)).rows.push(r); }); });
    return [...by.values()];
  }
  // 예약표에서 번호로 못 찾은 예약(메모 번호가 틀리거나 없음): 체크인 날 같은 플랫폼 칸 가운데 금액이 가장 가까운 것과의 차이(max 안에서만, 없으면 0). 번호가 다른 확정 예약의 것인 칸은 뺀다
  function lone(ch, r, max) {
    const own = new Set(); groups().forEach(g => g.ch === ch && g.rows.forEach(x => nos(x).forEach(k => own.add(k))));
    const L = (E.state().sheetCells || []).filter(c => r.checkin && isoD(c.date) === r.checkin && E.findChannelDef(c.channel) === ch && Number(c.amount) && !(c.reservationNo && own.has(E.normKey(c.reservationNo)))).map(c => Number(c.amount) - r.amount).filter(d => Math.abs(d) <= max).sort((a, b) => Math.abs(a) - Math.abs(b)); return L.length ? L[0] : 0;
  }
  function expediaRate(tol) {
    index(); twins();
    // 부킹은 요율이 정확해 엔진의 요율 허용 폭(0.02%)을 쓰지 않는다(feeDerived none = 0원). 1원은 직원이 끝수를 올렸는지 내렸는지뿐이라 예약표 쪽 끝수를 따르고, 그 수를 센다(rateSum ends)
    //   웹베즈(수수료를 다시 빼지 않는 파일)도 같은 1원 규칙(2026-12-25 11월 실제 자료)
    groups().filter(g => g.ch === WB || g.ch === BK && g.rows.every(r => has(r.rate))).forEach(({ ch, rows }) => { rows.forEach(r => { if (ch === WB) { if (r.amt0 === undefined) r.amt0 = r.amount; r.amount = r.amt0; } else r.amount = net(r.rawAmount, r.rate); r.snap = 0; }); const C = cellsFor(rows), p = sum(rows, r => r.amount), d = [C.own, C.more].map(L => (L.length ? sum(L, c => c.amount) - p : NaN)).find(v => v && Math.abs(v) < 1.0001); if (d) { rows[0].amount += d; rows[0].snap = d; } else if (!C.own.length) rows.forEach(r => { const v = lone(ch, r, 1.00005); if (v && Math.abs(v) < 1.0001) { r.amount += v; r.snap = v; } }); });
    groups().filter(g => g.ch === EX).forEach(({ rows }) => {
      const C = cellsFor(rows), at = p => r => net(r.rawAmount, p), P = RATES[EX];
      let pct = P.find(p => near(C.own, rows, at(p), tol) || near(C.more, rows, at(p), tol));
      if (pct === undefined && C.own.length > 1) pct = P.find(p => C.own.some(c => rows.some(r => near([c], [r], at(p), tol))));   // 두 방에 같은 번호 등 — 칸 하나와 줄 하나
      if (pct === undefined && !C.own.length) { const L = (E.state().sheetCells || []).filter(c => E.findChannelDef(c.channel) === EX && rows.some(r => r.checkin && isoD(c.date) === r.checkin)); pct = P.find(p => L.some(c => rows.some(r => near([c], [r], at(p), tol)))); }   // 예약표에 번호가 없거나 다름 — 체크인 날 같은 플랫폼 칸
      rows.forEach(r => { put(r, pct === undefined ? P[0] : pct); r.snap = 0; });
      if (pct !== undefined && C.own.length) { const p = sum(rows, r => r.amount), d = [C.own, C.more].map(L => sum(L, c => c.amount) - p).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (Math.abs(d) <= eps(rows, C.more.length, tol)) rows[0].snap = d; } else if (pct !== undefined) rows.forEach(r => { r.snap = lone(EX, r, eps([r], 1, tol)); });
    });
    TWIN.forEach((o, r) => { ["amount", "amt0", "feePct", "feeDerived", "rate", "snap"].forEach(k => { if (o[k] === undefined) delete r[k]; else r[k] = o[k]; }); });
  }
  // 요율로 정한 예약은 메모 「결제 − 계좌이체」보다 요율을 먼저 본다(Ops 11기 답 3): 일일 대조에 넘기는 메모 사본에서만 그 낱말을 못 읽게 한다. 예약표 칸(sheetCells)의 메모는 그대로라 아래 rateNote가 읽는다
  const PAY = /계좌이체|수수료 및 기타 비용|Expedia Group 수수료|총 지불금|Expedia Collect/g;
  function rateFirst(rows) {
    const ids = new Set(); groups().forEach(g => g.rows.forEach(r => { if (has(r.rate)) nos(r).forEach(n => ids.add(n)); }));
    return ids.size ? rows.map(x => (x.comment && ids.has(E.normKey(x.reservationNo)) ? Object.assign({}, x, { comment: String(x.comment).replace(PAY, m => m[0] + "\u2060" + m.slice(1)) }) : x)) : rows;
  }
  // 요율과 안 맞는 예약에 붙이는 말: 메모 금액 · 총지불금과는 맞는지(요율이 또 바뀐 것을 처음 알아채는 자리). 맞아도 정상으로 넘기지 않는다
  //   at = { rooms, ci, co }: 번호로 칸을 못 찾으면(오기입) 같은 방 · 숙박 기간 · 같은 플랫폼 칸으로
  function rateNote(ch, no, tol, at) {
    const K = E.findChannelDef(ch) || ch, k = E.normKey(no), g = k && K !== WB && groups().find(x => x.ch === K && x.rows.some(r => nos(r).includes(k))); if (!g) return "";
    const none = g.rows.some(r => r.noRate), C = cellsFor(g.rows), o = at || {}, rm = (o.rooms || []).map(x => E.normRoom(x));
    if (!C.own.length && rm.length && o.ci) C.own = C.more = (E.state().sheetCells || []).filter(c => { const d = isoD(c.date); return rm.includes(E.normRoom(c.room)) && (d === o.ci || d > o.ci && d < (o.co || o.ci)) && (E.findChannelDef(c.channel) || c.channel) === K; });
    const NO = "예약일 없음 — 요율 못 정함(파일 수수료로 계산)"; if (!C.own.length) return none ? NO : "";
    let cm = null; C.own.some(c => (cm = E.cmPayOf(c.rawComment, K))); const s = [sum(C.own, c => c.amount), sum(C.more, c => c.amount)], raw = sum(g.rows, r => r.rawAmount), n = cm && (cm.f !== null ? Math.round(raw) - cm.f : cm.n), ok = v => s.some(x => Math.abs(x - v) <= Math.max(1, tol || 0) + C.more.length - 1);
    // 요율을 못 정한 부킹 줄은 예전 그대로: 일일은 메모, 월은 파일 수수료 — 월 줄에 그 사정을 적는다(settle/daily.js가 「그 기준으로는 맞음」을 읽음)
    if (none) return NO + (cm ? " · 일일 정산은 메모 계좌이체(실제 수수료) 기준 — 그 기준으로" + (ok(n) ? "는 맞음" : "도 다름") : "");
    if (cm && ok(n)) return "요율 다름 · 메모 금액과는 맞음";
    return g.rows.every(r => has(r.paid)) && ok(sum(g.rows, r => r.paid)) ? "요율 다름 · 총지불금과는 맞음" : "";
  }
  // 저장 열쇠에 더하는 표시: 요율을 바꾸면 같은 파일을 다시 올려도 옛 판정을 「이미 저장됨」으로 두지 않고 새로 남긴다(부킹 · 익스 파일이 있을 때만)
  const sign = files => ((files || []).some(f => f.channel === BK || f.channel === EX) ? ["fee:" + JSON.stringify(RATES)] : []).concat((files || []).some(f => f.channel === WB) ? ["end:1"] : []);
  // 엔진 글의 "부킹닷컴은 예약건마다 실제 수수료율이 달라 …"는 이제 맞지 않는 말
  const tidy = t => String(t || "").replace(/ — 부킹닷컴은 예약건마다 실제 수수료율이 달라[^·/|]*?재확인 필요/g, "");
  // 요율 한 줄(「계산 기준」): 25%로 맞춘 예약은 늘 센다 — 파일에 가르는 칸이 없어 직원이 요율을 잘못 적어도 맞게 보이기 때문. keep(줄) = 그 화면 범위
  function rateSum(keep) {
    const o = { n25: 0, v25: 0, noRate: 0, ends: 0, endV: 0 }; groups().forEach(g => { const L = g.rows.filter(keep || (() => true)); if (!L.length) return; o.noRate += L.filter(r => r.noRate).length; { const d = sum(L, r => Math.abs(r.snap || 0)); if (d) { o.ends++; o.endV += d; } } if (g.ch === EX && L[0].rate !== RATES[EX][0]) { o.n25++; o.v25 += sum(L, r => r.amount); } }); return o;
  }
  // 끝수만 다르다고 본 예약의 크기(번호 → 원) — 차이 풀이(settle/cover.js)가 「설명 안 됨」 대신 「허용차 안 차이」로 적는다
  const snaps = () => { const m = new Map(); groups().forEach(g => { const d = Math.abs(sum(g.rows, r => r.snap || 0)); if (d) g.rows.forEach(r => nos(r).forEach(k => m.set(k, d))); }); return m; };
  //   ends = 끝수가 다른데 맞다고 본 예약(부킹 1원, 익스는 엔진의 요율 허용 폭) — 숨은 허용이 없게 늘 센다. endV = 크기의 합
  // 화면에 늘 보이는 한 줄: 25%는 파일에 적힌 값이 아니라 예약표에 맞춰 고른 추정(원칙 8). 없으면 빈칸
  const est25 = o => (o && o.n25 ? `익스피디아 ${o.n25}건은 수수료 ${RATES[EX][1]}%로 맞춘 추정입니다` : "");
  const rateText = o => { const b = RATES[BK], l = b[b.length - 1]; return `수수료 부킹 ${l.pct}%(${+l.from.slice(5, 7)}/${+l.from.slice(8)} 예약부터) · ${b[b.length - 2].pct}%(그 전), 익스피디아 ${RATES[EX].join("% · ")}%` + (o ? ` · 익스 ${RATES[EX][1]}% 예약 ${o.n25}건 ${Math.round(o.v25).toLocaleString("ko-KR")}원` + ` · 끝수만 달라 맞다고 본 예약 ${o.ends}건 합 ${Math.round(o.endV).toLocaleString("ko-KR")}원` + (o.noRate ? ` · 예약일 없는 부킹 ${o.noRate}줄은 파일 수수료로` : "") : ""); };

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
  // 익스 파일에는 번호가 둘(「예약 ID」 · 「확인 번호」)이고 예약표 메모에는 어느 쪽이든 적힌다 → 메모의 번호가 하나라도 파일의 한 예약과 같으면 그 예약 번호로 본다(여러 예약과 같으면 손대지 않음)
  function expediaCells(rows) {
    const s = E.state(), by = new Map(); s.platformFilesData.forEach(e => { if (e.channelType === EX) (e.rows || []).forEach(r => nos(r).forEach(k => { const a = by.get(k) || by.set(k, new Set()).get(k); a.add(String(r.resNo)); })); }); if (!by.size) return;
    const at = (d, r) => isoD(d) + "|" + r, R = new Map((rows || []).map(x => [at(x.date, x.room), x])), one = ks => { const o = new Set(); ks.forEach(k => (by.get(k) || []).forEach(n => o.add(n))); return o.size === 1 ? [...o][0] : ""; }; let n = 0;
    s.sheetCells.forEach(c => { if (E.findChannelDef(c.channel) !== EX) return; const k = c.reservationNo ? E.normKey(c.reservationNo) : "", no = k && by.has(k) ? one([k]) : one(String(c.rawComment || "").match(/\d{7,}/g) || []); if (!no || k === E.normKey(no)) return;
      c.reservationNo = no; n++; const x = R.get(at(c.date, c.room)); if (x) x.reservationNo = no; else if (rows) rows.push({ date: c.date, room: c.room, amount: c.amount, channel: c.channel, reservationNo: no, nonOta: c.nonOta, comment: c.rawComment }); });
    if (n) E.setInputs({});
  }
  const day0 = E.runDay, mon0 = E.runMonth;
  E.runDay = o => { const L = (o && o.sheetRows) || E.state().sheetRows; airCells(L); expediaCells(L); expediaRate(o && o.tolerance); if (G.SettleWings) G.SettleWings.before(E, o && o.tolerance); return day0(Object.assign({}, o, { sheetRows: rateFirst(L) })); };
  E.runMonth = (M, tol) => { airCells(null); expediaCells(null); expediaRate(tol); if (G.SettleWings) G.SettleWings.before(E, tol); return mon0(M, tol); };
  G.SettlePlatDefs = { isAirbnb, airbnb, RATES, rateNote, rateSum, snaps, est25, rateText, tidy, sign };
})(typeof window !== "undefined" ? window : globalThis);
