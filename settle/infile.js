/* 올린 플랫폼 파일을 다 읽었는지(재검수 ③ C4, Ops 11기) — 엔진(js/settle/recon.js parsePlatformFile)은 예약번호가 빈 줄 · 둘째 시트를 말없이 건너뛰고, 날짜를 못 읽은 줄은 대조에서 빠진다.
   엔진은 고치지 않고, 엔진이 읽은 같은 시트를 줄마다 다시 보고 센다: 받은 줄 = 읽은 줄 + 못 읽은 줄.
   세지 않는 줄(경고가 너무 많지 않게): 빈 줄 · 합계 줄 · 안내 글 줄 · 다른 지점 줄. 손님 이름은 결과에 넣지 않는다(줄 번호와 이유만). */
(function (G) {
  "use strict";
  const full = v => v !== null && v !== undefined && String(v).trim() !== "" && String(v).trim() !== "-";
  const TOTAL = /^\s*(총\s*합\s*계|합\s*계|총\s*계|소\s*계|((sub|grand)[\s-]*)?total(?![a-z])|sum(?![a-z]))/i, DATE = /\d{1,4}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,4}/;
  // 상태 글자(C3): 엔진은 플랫폼마다 정해 둔 취소 낱말만 안다. 영어 Cancelled · Canceled는 어느 플랫폼이든 취소로 고치고, 아는 정상 낱말도 취소 낱말도 아니면 「모르는 상태」로 알린다(뜻을 짐작하지 않음)
  // N1 · F4(재검수 ③ 2차): 정상으로 보는 것은 글자 전체가 아는 정상 말일 때만(빈칸 · 밑줄 · 붙임표 · 대소문자는 무시, 「확정 / 결제완료」는 나눠서 모두 맞아야 함). 모르는 말은 짐작하지 않고 한 번 묻는다([취소 아님] 1번)
  const GOOD = new RegExp("^(" + ["(예약)?확정(완료|됨)?", "(확정|변경)된예약|확인함", "(예약|결제|입금|정산|이용|사용|투숙|숙박|체크인|체크아웃|입실|퇴실|방문|판매|구매|승인|변경|수정)완료(됨)?", "(예약|변경|수정|완료)됨", "예약|예약확인(됨|완료)?|확정예약|(이용|투숙|방문|숙박|입실|체크인)예정|변경|지급완료|신규(예약)?|정상(예약)?|완료|승인|체크인|체크아웃|입실|퇴실|투숙|노쇼|(투숙|이용|숙박)중",
    "(booking|reservation)?(confirmed|completed?|accepted|approved|modified|amended|changed)", "confirmed(booking|reservation)|(pre|post|in)stay", "ok|new|active|booked|reserved|guaranteed|(fully)?paid|charged|stayed|staying|inhouse|departed|arrived|success(ful)?|reconciled|settled|payathotel|hotelcollect|prepaid|check(ed)?(in|out)|noshow"].join("|") + ")$");
  const FREE = /^(무료취소(가능)?|freecancell?ation|instant|카드|현금|계좌이체)$/;   // 「확정 (무료취소)」 · 「Confirmed (Instant)」 · 「결제완료 (카드)」의 덧붙는 말(이것만 있으면 정상이 아님) — 엔진은 「취소」 글자만 보고 취소로 읽는다
  const EMPTY = "(빈칸)", MIX = "확정 줄과 취소 줄이 함께 ";
  const fine = s => { const P = String(s).toLowerCase().split(/[\/·,|+&()[\]]|\s[-–]\s/).map(x => x.replace(/[\s_\-.]/g, "")).filter(Boolean); return P.some(x => GOOD.test(x)) && P.every(x => GOOD.test(x) || FREE.test(x)); };
  // 엔진은 금액 글자에서 숫자만 읽는다(N5 · F5): (30,000) · △30,000 · 30,000- · 30,000 환불 · 30,000 CR → 모두 +30,000. 쉼표 · 원 · ₩ · KRW · 빈칸을 뺀 나머지가 (앞 부호 하나 +) 숫자만이 아니면 「확인할 줄」로
  const oddAmt = x => typeof x === "string" && /\d/.test(x) && !/^[+-]?\d+(\.\d+)?$/.test(x.replace(/KRW|won|[,\s원₩￦\\]/gi, ""));
  const CXL = /^\s*(cancell?ed|cancell?ation)\b/i;
  const whole = v => String(v).replace(/\s+/g, " ").trim(), short = v => whole(v).slice(0, 20);
  // 상태 글자는 전체로 구별하고 화면에서만 줄인다. 앞 20자가 같은 다른 글자가 있으면 뒤쪽도, 그래도 같으면 전체를 보인다(재검수 ③: 앞 20자만 기억하면 「… - confirmed」의 답이 「… - annulled」에 쓰임)
  const lab = (t, all) => { if (t.length <= 20 || t.indexOf(MIX) === 0) return t; const L = [...new Set(all)].filter(x => x !== t && x.length > 20 && x.indexOf(MIX) !== 0), a = x => x.slice(0, 20) + "…", b = x => x.slice(0, 10) + "…" + x.slice(-20); return !L.some(x => a(x) === a(t)) ? a(t) : t.length > 32 && !L.some(x => b(x) === b(t)) ? b(t) : t; };
  const words = I => I.unk.map(u => u.t).concat(I.dec.map(x => x.t));
  // 엔진에 넣기 전에(재검수 ③ C19 · C23): 대조 방법이 없는 플랫폼(에어비앤비) = 그 파일만 뺌, 내용이 없는 파일 = 읽지 못함
  const AIR = h => h.includes("확인 코드") && (h.includes("게스트") || h.includes("숙소")) || h.includes("Confirmation code") && (h.includes("Guest") || h.includes("Listing"));
  function pre(bytes) {
    let wb = null; try { wb = G.XLSX.read(bytes, { type: "array", sheetRows: 12 }); } catch (e) { return null; }
    const ws = wb.Sheets[wb.SheetNames[0]]; if (!ws || !ws["!ref"]) return { kind: "bad", msg: "내용이 없는 파일입니다 — 플랫폼에서 기간을 골라 다시 받아 주세요" };
    let rows = G.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
    try { if (bytes[0] !== 0x50 && bytes[0] !== 0xD0) rows = rows.concat(new TextDecoder("utf-8").decode(bytes.slice(0, 4000)).split(/\r?\n/).slice(0, 5).map(l => l.split(",").map(x => x.replace(/^"|"$/g, "")))); } catch (e) {}   // 한글 CSV는 글자표 표시가 없을 수 있음
    if (G.SettlePlatDefs && G.SettlePlatDefs.isAirbnb(bytes)) return null;   // 지급 내역(유형 · 확인 코드 · 시작일 · 금액)은 읽을 수 있음(2026-12-24)
    return rows.some(r => AIR(Array.from(r || [], x => String(x == null ? "" : x).replace(/^\uFEFF/, "").trim()))) ? { kind: "nomethod", channel: "에어비앤비", msg: "에어비앤비 지급 내역(유형 · 확인 코드 · 시작일 · 금액 칸)이 아니라 이 파일만 계산에서 뺍니다 → 지급 내역 CSV를 올리거나 표에서 [직접 확인함]으로 끝냅니다" } : null;
  }
  const FXT = /\$|€|£|¥|￥|\b(USD|EUR|JPY|CNY|RMB|GBP|HKD|TWD|SGD|THB|AUD|CAD|VND|PHP|MYR|IDR)\b/i;   // 원화가 아닌 돈 글자(C21) — 엔진은 숫자만 읽어 「USD 75.50」을 75.5원으로 계산한다
  // E = OPS.Settle.recon, e = platformFilesData 항목 → { got, read, unread:[{ row, why }], other(다른 지점), sheets:[{ name, n }] }
  function check(E, e, say) {   // say = 사람이 정한 상태 글자 { "아고다|승인 대기": { v: "ok" | "cxl", who, at } } — 이번에 올린 파일에만
    const out = { got: 0, read: 0, unread: [], other: 0, sheets: [], st: {}, unk: [], noCol: "", noAmt: "", fx: [], neg: [], fee: { n: 0, sum: 0, rows: [] }, dec: [], ch: e && e.channelType || "" };
    if (!e || e.needsPassword || !e.wb || !e.headers) return out;
    const X = G.XLSX, name = E.detectChannel(e.headers) || e.ciChannel, def = E.CHANNEL_DEFS[name]; if (!def) return out;
    const rn = r => (e.srcRow && e.srcRow[r]) || r + 1;   // 에어비앤비는 표를 다시 짜서 넣으므로 원래 줄 번호로(plat-defs.js)
    const at = ws => { const rg = X.utils.decode_range(ws["!ref"] || "A1"); return { rg, v: (r, c) => { const x = c === undefined || c < 0 ? null : ws[X.utils.encode_cell({ r, c })]; return x ? x.v : null; } }; };
    const S = at(e.wb.Sheets[e.wb.SheetNames[0]]), idx = e.idx || {}, col = n => [].concat(n || []).map(k => idx[k]).filter(i => i !== undefined);
    const first = (r, cols) => { for (const c of cols) { const v = S.v(r, c); if (full(v)) return v; } return null; };
    const cR = col(def.resNoCols), cA = col(def.amountCol), cN = col(def.nameCol), cD = col(def.checkinCol), cX = col(def.cancelCol), cB = col(def.branchCol);
    const word = !!def.cancelCol && !/일시|날짜|date/i.test(def.cancelCol); let ri = -1; const ER = (e.rows || []).slice(), SAME = new Map();   // ri = 엔진이 읽은 몇째 줄인지(엔진과 같은 조건으로 셈)
    if (def.cancelCol && !cX.length) out.noCol = def.cancelCol;   // 여기어때 「취소 일시」도(N4)
    if (!def.cancelCol && !def.paidOnly) out.noState = true;   // 웹베즈: 양식에 상태 칸이 없음(막지 않고 알림)
    if (!cA.length) out.noAmt = [].concat(def.amountCol).join(" · ");
    const cF = (e.headers || []).findIndex(h => /^(통화|통화\s*코드|currency(\s*code)?)$/i.test(String(h || "").trim()));
    // 그 플랫폼의 날짜 읽기로(네이버 「26. 12. 15.(화) ~ …」) — 못 읽으면 어느 날의 일인지 몰라 그 날짜가 「일치」로 보였다(결정 601 ③, 9번)
    const dayOf = d => { const x = def.checkinParser ? def.checkinParser(d) : E.excelSerialToDate(d); return x && x.toISOString && !isNaN(x) ? x.toISOString().slice(0, 10) : ""; };
    for (let r = e.headerRow + 1; r <= S.rg.e.r; r++) {
      const vals = []; for (let c = S.rg.s.c; c <= S.rg.e.c; c++) { const v = S.v(r, c); if (full(v)) vals.push(v); }
      if (!vals.length) continue;
      const br = first(r, cB); if (br !== null && !def.branchMatch.test(String(br))) { out.other++; continue; }
      let no = first(r, cR); if (no !== null && def.resNoDigits) no = String(no).replace(/\D/g, "") || null;
      if ((v => v !== null && (!def.resNoDigits || /\d/.test(v)))(cR.reduce((a, c) => { if (a !== null) return a; const v = S.v(r, c); return v !== null && v !== undefined && String(v).trim() !== "" ? String(v) : null; }, null))) ri++; else no = null;
      const d = first(r, cD), a = first(r, cA), n = first(r, cN);
      let cancelled = def.cancelCol && full(first(r, cX)) && (def.isCancelled(first(r, cX)) || word && CXL.test(String(first(r, cX)))), sx = word && cX.length ? (v => (v === null ? EMPTY : v))(first(r, cX)) : null, W = sx !== null && !cancelled && (sx === EMPTY || !fine(sx)) ? (say || {})[out.ch + "|" + whole(sx)] : null;
      if (cancelled && sx !== null && fine(sx)) { cancelled = false; if (ER[ri] && no !== null) ER[ri].cancelled = false; }   // 「확정 (무료취소)」
      if (W && W.v === "ok" && no !== null && ER[ri] && ER[ri].resNoFull === String(no).trim()) ER[ri].cancelled = false;   // G1: 엔진이 빈칸을 취소로 본 줄(디다트래블)도 [취소 아님]이면 되돌림
      if (W) { const x = out.dec.find(y => y.t === whole(sx)); if (x) x.n++; else out.dec.push(Object.assign({ t: whole(sx), n: 1 }, W)); if (W.v === "cxl") cancelled = true; }
      if (cancelled && no !== null && ER[ri] && ER[ri].resNoFull === String(no).trim() && !ER[ri].cancelled) ER[ri].cancelled = true;
      if (no === null) {
        if (vals.some(v => typeof v === "string" && TOTAL.test(v)) && d === null) continue;                          // 합계 줄
        if (cancelled || !(d !== null && (a !== null || n !== null) || a !== null && n !== null)) continue;           // 안내 글 · 숫자만 있는 줄 · 취소 줄
        out.got++; out.unread.push({ row: rn(r), why: "예약번호가 비어 있음" }); continue;
      }
      { const cur = cF >= 0 ? S.v(r, cF) : null; if (typeof a === "string" && FXT.test(a) || full(cur) && !/KRW|원|₩/i.test(String(cur))) out.fx.push({ row: rn(r), t: short(typeof a === "string" && FXT.test(a) ? a : a + " " + cur), d: dayOf(d) }); }
      [a].concat([].concat(def.feeAmountCol || []).map(k => (idx[k] === undefined ? null : S.v(r, idx[k])))).forEach(x => { if (oddAmt(x) && !FXT.test(x) && !cancelled) out.neg.push({ row: rn(r), t: short(x), d: dayOf(d) }); });
      if (no !== null) { const k = E.normKey(no), g = SAME.get(k) || SAME.set(k, []).get(k); g.push({ r: rn(r), c: !!cancelled, er: ER[ri] && ER[ri].resNoFull === String(no).trim() ? ER[ri] : null, d: dayOf(d), no: String(no) }); }
      { const m = cancelled ? E.parseAmount(a) : 0; if (m > 0) { out.fee.n++; out.fee.sum += m; out.fee.rows.push(rn(r)); } }
      if (vals.length === 1 || TOTAL.test(String(no)) && d === null) continue;                                          // 예약번호 칸에 적힌 안내 글 · 합계
      out.got++;
      const dt = def.checkinParser ? def.checkinParser(d) : E.excelSerialToDate(d), y = dt && dt.getUTCFullYear ? dt.getUTCFullYear() : 0;
      if (!cancelled && !(y >= 2015 && y <= 2100)) out.unread.push({ row: rn(r), why: d === null ? "체크인 날짜가 비어 있음" : `체크인 날짜 「${short(d)}」를 읽지 못함(2026-12-11 꼴로)` });
      else out.read++;
      if (sx !== null) out.st[whole(sx).slice(0, 40)] = (out.st[whole(sx).slice(0, 40)] || 0) + 1;
      const s = sx; if (s !== null && !W && !cancelled && (s === EMPTY || !fine(s))) out.unk.push({ row: rn(r), t: whole(s), d: y ? dt.toISOString().slice(0, 10) : "" });
    }
    // F3: 한 파일에 같은 번호가 확정 줄과 취소 줄로 함께 있으면 엔진은 줄 순서에 따라 다르게 본다 → 사람이 정한다(취소 아님 = 취소 줄을 빼고 계산, 취소 = 모두 취소)
    SAME.forEach(g => { if (!g.some(x => x.c) || g.every(x => x.c)) return; const t = MIX + "…" + g[0].no.replace(/[^0-9A-Za-z]/g, "").slice(-4), w = (say || {})[out.ch + "|" + t];
      if (!w) { const a = g.find(x => x.c); out.unk.push({ row: a.r, t, d: g.find(x => !x.c).d }); return; }
      out.dec.push(Object.assign({ t, n: 1 }, w)); if (w.v === "cxl") g.forEach(x => { if (x.er) x.er.cancelled = true; }); else if (G.SettleFilePick) G.SettleFilePick.cut(e, new Set(g.filter(x => x.c && x.er).map(x => x.er))); });
    // F8: 첫 시트 오른쪽에 빈 칸을 띄우고 둘째 표가 있으면 엔진이 보지 않는다
    { const H = e.headers || [], gap = H.findIndex((h, i) => i > 0 && !full(h) && H.slice(i + 1).some(full) && H.slice(0, i).some(full)), id = gap < 0 ? -1 : H.findIndex((h, i) => i > gap && /예약\s*(번호|ID)|booking\s*(id|no|number)|reservation\s*(id|no|number)/i.test(String(h || "")) && !cR.includes(i));
      if (id >= 0) { let n = 0; for (let r = e.headerRow + 1; r <= S.rg.e.r; r++) if (full(S.v(r, S.rg.s.c + id))) n++; if (n) { out.sheets.push({ name: "오른쪽 둘째 표", n, side: true }); out.got += n; } } }
    // 둘째 시트부터: 엔진은 첫 시트만 읽는다 — 같은 플랫폼 머리가 있거나 날짜 + 금액이 있는 줄이 있으면 알린다
    e.wb.SheetNames.slice(1).forEach(sn => { const ws = e.wb.Sheets[sn]; if (!ws || !ws["!ref"]) return; const T = at(ws); let head = false, n = 0;
      for (let r = T.rg.s.r; r <= Math.min(T.rg.e.r, 20000); r++) { const v = []; for (let c = T.rg.s.c; c <= T.rg.e.c; c++) v.push(T.v(r, c)); const f = v.filter(full); if (!f.length) continue;
        if (E.detectChannel(v.map(x => typeof x === "string" ? x.replace(/^\uFEFF/, "").trim() : x))) { head = true; continue; }
        // 날짜가 엑셀 숫자인 줄(N6): 날짜 꼴로 보이는 숫자 칸이거나, 1~60일 차이 나는 날짜 숫자 둘(체크인 · 체크아웃)
        const ser = f.filter(x => typeof x === "number" && x >= 42005 && x < 73415), fmt = () => { for (let c = T.rg.s.c; c <= T.rg.e.c; c++) { const x = ws[X.utils.encode_cell({ r, c })]; if (x && x.t === "n" && x.v >= 42005 && x.v < 73415 && x.w && x.w !== String(x.v) && DATE.test(x.w)) return true; } return false; };
        const date = f.some(x => x instanceof Date || typeof x === "string" && DATE.test(x)) || ser.some((x, i) => i && Math.floor(x) - Math.floor(ser[i - 1]) >= 1 && Math.floor(x) - Math.floor(ser[i - 1]) <= 60) || fmt(), money = f.some(x => typeof x === "number" && Math.abs(x) >= 1000 || typeof x === "string" && /^[₩\s]*-?\d{1,3}(,\d{3})+/.test(x));
        if (head ? f.length >= 3 && !f.some(x => typeof x === "string" && TOTAL.test(x)) : f.length >= 4 && date && money) n++; }
      if (n) { out.sheets.push({ name: short(sn), n }); out.got += n; } });
    if (e.air) { out.merged = e.air.merged; e.air.odd.forEach(x => { out.got++; out.unread.push(x); }); out.noBld = (e.rows || []).filter(r => !r.cancelled && !r.bld).length; }   // 에어비앤비: 예약도 지급도 아닌 돈 줄(조정 등)은 말없이 빼지 않는다
    out.k = out.unread.length + out.sheets.reduce((s, x) => s + x.n, 0);
    return out;
  }
  // 파일 줄 옆에 늘 보이는 한마디 + 펼치면 줄 번호 · 이유
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function html(I) {
    if (!I || I.k === undefined) return "";
    const t = ` · <span class="k">받은 줄 ${I.got} · 읽음 ${I.read} · 못 읽음 ${I.k}${I.other ? ` · 다른 지점 ${I.other}줄 뺌` : ""}</span>`;
    const L = I.unread.slice(0, 50).map(u => `<div class="lk-r"><b>${u.row}째 줄</b> ${esc(u.why)}</div>`).concat(I.unread.length > 50 ? [`<div class="lk-r">외 ${I.unread.length - 50}줄</div>`] : [], I.sheets.map(s => s.side ? `<div class="lk-r"><b>오른쪽 둘째 표</b> 예약처럼 보이는 ${s.n}줄 — 왼쪽 표만 읽습니다 → 이 표를 따로 저장해 함께 올려 주세요</div>` : `<div class="lk-r"><b>시트 「${esc(s.name)}」</b> 예약처럼 보이는 ${s.n}줄 — 첫 시트만 읽습니다 → 이 시트를 따로 저장해 함께 올려 주세요</div>`));
    return t + (I.k ? `<details class="lk"><summary>못 읽은 줄 ${I.k} 보기 — 고친 뒤 다시 올려 주세요</summary>${L.join("")}</details>` : "") + stText(I).map(x => `<div class="lk fp-w">${esc(x)}</div>`).join("") + [...new Set(I.unk.map(u => u.t))].map(x => `<div class="lk fp-s"><b>「${esc(lab(x, words(I)))}」은</b><button type="button" class="btn" data-say="ok" data-st="${esc(I.ch + "|" + x)}" data-n="${I.unk.filter(u => u.t === x).length}">취소 아님</button><button type="button" class="btn" data-say="cxl" data-st="${esc(I.ch + "|" + x)}" data-n="${I.unk.filter(u => u.t === x).length}">취소</button><span class="k">${KEEP(x) ? "이 기기에서는 다음 파일에도 같은 답을 씁니다" : "이번에 올린 파일에만 씁니다"}</span></div>`).join("")
      + (I.fx.length ? `<div class="lk fp-w">원화가 아닌 금액 ${I.fx.length}줄 — ${esc(I.fx.slice(0, 5).map(x => `${x.row}째 줄 「${x.t}」`).join(" · "))}${I.fx.length > 5 ? " 외" : ""}. 숫자를 그대로 원으로 계산했습니다 → 원화 금액으로 바꿔 다시 올려 주세요</div>` : "")
      + (I.noState ? `<div class="lk k">${esc(I.ch)} 파일에는 상태 칸이 없어 취소된 예약을 가릴 수 없습니다 — 취소가 있었는지는 플랫폼에서 확인해 주세요</div>` : "")
      + (I.noBld ? `<div class="lk k">${esc(I.ch)} ${I.noBld}건은 파일의 숙소 이름에 본관 · 신관이 없어 동을 확인하지 못했습니다(금액은 대조함) — 예약표에 적힌 동이 맞는지 봐 주세요</div>` : "")   // 자동의 한계를 숨기지 않는다(결정 601 ②)
      + (I.neg.length ? `<div class="lk fp-w">금액 글자를 확실히 읽지 못한 ${I.neg.length}줄 — ${esc(I.neg.slice(0, 5).map(x => `${x.row}째 줄 「${x.t}」`).join(" · "))}${I.neg.length > 5 ? " 외" : ""}. 숫자만 읽어 더하는 금액으로 계산했습니다 → 환불이면 「-30,000」, 아니면 「30,000」 꼴로 바꿔 다시 올려 주세요</div>` : "")
      + (I.fee.n ? `<div class="lk k">취소 예약 ${I.fee.n}건에 금액 ${Math.round(I.fee.sum).toLocaleString("ko-KR")}원이 적혀 있습니다(${esc(I.fee.rows.slice(0, 5).join(" · "))}${I.fee.n > 5 ? " …" : ""}째 줄) — 계산에는 넣지 않았습니다. 받은 위약금이면 예약표에 적혀 있는지 확인해 주세요</div>` : "")
      + (!I.got ? `<div class="lk ${I.other ? "fp-w" : "k"}">${I.other ? `우리 지점 예약이 0줄입니다(다른 지점 ${I.other}줄) — 지점을 서초로 골라 다시 받아 주세요. 정말` : "예약이 0줄인 파일입니다 —"} 그 기간에 예약이 없었으면 그대로 두고, 있었으면 기간을 다시 골라 받아 주세요</div>` : "")
      + I.dec.map(x => `<div class="lk fp-s"><span>${esc(decText(x, words(I)))}</span><button type="button" class="btn" data-say="" data-st="${esc(I.ch + "|" + x.t)}">다시 정하기</button></div>`).join("");
  }
  // 누른 답 기억(Ops 11기): 이 기기에만, 플랫폼 + 글자별. 빈칸 · 확정/취소 두 줄은 예약마다 달라 기억하지 않는다. [다시 정하기]를 누르면 지워진다
  const MEM = "opsSettleSay:v2", KEEP = t => t !== EMPTY && t.indexOf(MIX) !== 0 && t.length <= 200;   // v1(앞 20자 열쇠)은 읽지 않음 — 다시 묻는다
  const recall = () => { try { const o = JSON.parse(G.localStorage.getItem(MEM) || "{}"), r = {}; Object.keys(o).slice(0, 200).forEach(k => { if (o[k] && (o[k].v === "ok" || o[k].v === "cxl")) r[k] = { v: o[k].v, who: String(o[k].who || "").slice(0, 20), at: String(o[k].at || "").slice(0, 16), mem: true }; }); return r; } catch (e) { return {}; } };
  const remember = (k, x) => { if (!KEEP(k.slice(k.indexOf("|") + 1))) return; try { const o = JSON.parse(G.localStorage.getItem(MEM) || "{}"); if (x) o[k] = { v: x.v, who: x.who, at: x.at }; else delete o[k]; G.localStorage.setItem(MEM, JSON.stringify(o)); } catch (e) {} };
  // 이번 계산에 실제로 쓴 답만(저장 열쇠용 — 기억만 하고 안 쓴 답 때문에 다른 실행이 되지 않게)
  const used = files => { const o = {}; (files || []).forEach(f => ((f.inf && f.inf.dec) || []).forEach(x => { o[f.inf.ch + "|" + x.t] = { v: x.v }; })); return o; };
  const decText = (x, all) => `「${lab(x.t, all || [])}」 ${x.n}건을 ${x.v === "cxl" ? "취소로" : "취소 아님으로"} 봄 · ${x.who || "직원"} · ${x.at}${x.mem ? " · 이 기기에 기억해 둔 답" : KEEP(x.t) ? " · 이 기기에 기억함" : "(이번에 올린 파일에만)"}`;
  // 결과 아래 한 줄 · 저장 열쇠(정한 것이 다르면 다른 실행)
  const notes = files => [].concat(...(files || []).map(f => ((f.inf && f.inf.dec) || []).map(x => f.channel + " " + decText(x, words(f.inf)))));
  //   긴 글자는 앞 20자 + 짧은 지문으로 — 저장 기록에 파일 글 전체를 보내지 않는다
  const fp = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  const cut20 = k => { const i = k.indexOf("|"), t = k.slice(i + 1); return k.slice(0, i + 1) + (t.length > 20 && t.indexOf(MIX) !== 0 ? t.slice(0, 20) + "#" + fp(t) : t); };
  const sign = say => { const k = Object.keys(say || {}).sort(); return k.length ? ["say:" + k.map(x => cut20(x) + "=" + say[x].v).join(",")] : []; };
  // 판정 바로 아래 한 줄: 이 기기에 기억해 둔 답을 이번 계산에 썼다는 표시(누르면 파일 줄로)
  const memHtml = files => { const n = (files || []).reduce((a, f) => a + ((f.inf && f.inf.dec) || []).filter(x => x.mem).length, 0); return n ? `<div class="note"><a href="#files">기억해 둔 답 ${n}건 사용</a> — 파일 줄에서 보고 [다시 정하기]로 바꿀 수 있습니다</div>` : ""; };
  // [취소 아님] · [취소] · [다시 정하기] — 감사 기록(audit_note, 0039)에 남긴 뒤에만 적용한다. done(오류 글 | null)
  async function click(e, S, say, done) {
    const b = e.target.closest("button[data-say]"); if (!b) return; const k = b.dataset.st, v = b.dataset.say, i = k.indexOf("|");
    try { await S.api.note("settle_status", { kind: k.slice(0, i), target: short(k.slice(i + 1)).replace(/\d{2,}/g, "#"), fmt: v || "undo", n: +b.dataset.n || 0 }); } catch (er) { done("기록하지 못해 적용하지 않았습니다 — 다시 눌러 주세요"); return; }
    if (v) say[k] = { v, who: (S.me && S.me.name) || "", at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(5, 16).replace("-", "/").replace("T", " ") }; else delete say[k];
    remember(k, say[k]);
    done(null);
  }
  // 「모르는 상태 「대기」 2건(3 · 5째 줄)」
  function stText(I) { const m = {}; I.unk.forEach(u => { (m[u.t] = m[u.t] || []).push(u.row); });
    return Object.keys(m).map(t => t.indexOf(MIX) === 0 ? `같은 예약(${t.slice(MIX.length)})이 확정 줄과 취소 줄로 함께 있습니다(${m[t].join(" · ")}째 줄) — 예약이 살아 있으면 [취소 아님], 취소됐으면 [취소]를 골라 주세요` : t === EMPTY ? `${m[t].length === I.got - I.unread.length ? "상태 칸이 모든 줄에서 비어 있습니다" : "상태가 빈칸인 예약"} ${m[t].length}건(${m[t].slice(0, 5).join(" · ")}${m[t].length > 5 ? " …" : ""}째 줄) — 취소를 가릴 수 없습니다. 플랫폼에서 확인한 뒤 골라 주세요` : `모르는 상태 「${lab(t, words(I))}」 ${m[t].length}건(${m[t].slice(0, 5).join(" · ")}째 줄) — 취소가 아닌 것으로 계산했습니다. 취소인지 플랫폼에서 확인한 뒤 골라 주세요`).concat(I.noCol ? [`「${I.noCol}」 칸을 찾지 못해 취소를 가릴 수 없습니다 → 플랫폼에서 받은 원본 파일로 다시 올려 주세요`] : []); }
  const sum = files => files.reduce((a, f) => { if (f.inf && f.inf.k !== undefined) { a.got += f.inf.got; a.read += f.inf.read; a.unread += f.inf.k; a.unk += f.inf.unk.length; a.fx += f.inf.fx.length; f.inf.fx.forEach(u => { a.fxD[u.d] = (a.fxD[u.d] || 0) + 1; }); a.noCol += f.inf.noCol ? 1 : 0; a.neg += f.inf.neg.length; f.inf.neg.forEach(u => { a.negD[u.d] = (a.negD[u.d] || 0) + 1; }); f.inf.unk.forEach(u => { a.unkD[u.d] = (a.unkD[u.d] || 0) + 1; }); } return a; }, { got: 0, read: 0, unread: 0, unk: 0, fx: 0, noCol: 0, neg: 0, unkD: {}, fxD: {}, negD: {} });
  // 정상 완료를 막는 까닭(못 읽은 줄 · 모르는 상태 · 상태 칸 없음)
  const why = c => [c && c.badF && c.badF.length ? `못 읽은 파일 ${c.badF.length}개(${c.badF.join(" · ")})` : "", c && c.unread ? `플랫폼 파일에서 못 읽은 줄 ${c.unread}` : "", c && c.unk ? `모르는 상태 ${c.unk}건` : "", c && c.fx ? `원화가 아닌 금액 ${c.fx}줄` : "", c && c.neg ? `금액 글자를 확실히 읽지 못한 ${c.neg}줄` : "", c && c.noCol ? "상태 칸을 못 찾은 파일 " + c.noCol + "개" : "", c && c.noBld && c.noBld.length ? c.noBld.join(" · ") + " 예약표 자료 없음" : ""].filter(Boolean);
  const fix = c => (c.badF && c.badF.length ? "못 읽은 파일을 플랫폼에서 받은 원본으로 다시 올리기" : c.unread ? "플랫폼 파일의 못 읽은 줄 고쳐 다시 올리기" : c.noCol ? "상태 칸이 있는 원본 파일로 다시 올리기" : c.neg && !c.unk ? "금액을 숫자 꼴(환불은 -30,000)로 바꿔 파일 다시 올리기" : c.fx && !c.unk ? "원화 금액으로 바꾼 플랫폼 파일로 다시 올리기" : !c.unk && c.noBld && c.noBld.length ? "그 달 예약표 파일을 함께 올리기" : "모르는 상태 예약이 취소인지 확인하기");
  // 플랫폼 줄 꼬리표(Ops 11기): 어느 파일 때문에 막혔는지 그 플랫폼 줄에도 — 「못 읽은 줄 3 · 모르는 상태 1」
  function tag(list, files, key) { const m = {}; (files || []).forEach(f => { if (!f.inf || !f.channel) return; const x = m[key(f.channel)] = m[key(f.channel)] || { k: 0, u: 0, c: 0, f: 0, g: 0 }; x.k += f.inf.k; x.u += f.inf.unk.length; x.c += f.inf.noCol ? 1 : 0; x.f += f.inf.fx.length; x.g += f.inf.neg.length; });
    list.forEach(a => { const x = m[a.ch]; a.tag = x ? [x.k ? "못 읽은 줄 " + x.k : "", x.u ? "모르는 상태 " + x.u : "", x.c ? "상태 칸 없음" : "", x.f ? "원화 아님 " + x.f : "", x.g ? "금액 글자 " + x.g : ""].filter(Boolean).join(" · ") : ""; }); }
  // 날짜 상태(settle/daystate.js)의 까닭 중 위 why()가 이미 말한 것 — 판정 까닭에 두 번 적지 않게
  // 예외: 「예약 n건 대조 못 함(○월 예약표 자료 없음)」은 날짜 상태만 아는 까닭이라 버리면 「정상 완료」가 되어 버린다(settle-edge-test · settle-month-cross-test)
  const dup = t => !/건 대조 못 함\(/.test(t) && /못 읽은 줄|못 읽은 파일|상태 칸을 못|원화가 아닌|모르는 상태|예약표 자료 없음|예약표 기간 밖|있는데 대조 못 함|금액 글자/.test(t);
  const zero = L => { const o = L.reduce((a, f) => a + (f.inf.other || 0), 0), n = L.map(f => f.channel).join(" · "); return o ? `올린 ${n} 파일에 우리 지점 예약이 0줄입니다(다른 지점 ${o}줄) — 플랫폼에서 지점을 서초로 골라 다시 받아 주세요` : `올린 ${n} 파일에 예약이 0줄입니다 — 머리 줄만 있습니다. 플랫폼에서 기간을 다시 골라 받아 주세요(그 기간에 예약이 정말 없었으면 다른 플랫폼 파일과 함께 올리면 됩니다)`; };
  // A7(2026-12-24): 못 읽은 파일만 빼고 나머지는 계속 대조한다. 뺀 파일은 이름을 크게 보이고, 하나라도 있으면 정상 완료가 아니다. 하나도 못 읽었으면 예전처럼 멈춤
  const badOf = files => (files || []).filter(f => f.kind === "bad" || f.kind === "locked");
  const badLines = files => badOf(files).map(f => f.name + ": " + (f.msg || "읽지 못했습니다") + " → 이 파일만 빼고 계산했습니다");
  G.SettleInfile = { badOf, badLines, memHtml, recall, used, zero, dup, pre, check, html, sum, why, fix, tag, notes, sign, click };
})(typeof window !== "undefined" ? window : globalThis);
