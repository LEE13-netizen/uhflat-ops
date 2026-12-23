/* 올린 플랫폼 파일을 다 읽었는지(재검수 ③ C4, Ops 11기) — 엔진(js/settle/recon.js parsePlatformFile)은 예약번호가 빈 줄 · 둘째 시트를 말없이 건너뛰고, 날짜를 못 읽은 줄은 대조에서 빠진다.
   엔진은 고치지 않고, 엔진이 읽은 같은 시트를 줄마다 다시 보고 센다: 받은 줄 = 읽은 줄 + 못 읽은 줄.
   세지 않는 줄(경고가 너무 많지 않게): 빈 줄 · 합계 줄 · 안내 글 줄 · 다른 지점 줄. 손님 이름은 결과에 넣지 않는다(줄 번호와 이유만). */
(function (G) {
  "use strict";
  const full = v => v !== null && v !== undefined && String(v).trim() !== "" && String(v).trim() !== "-";
  const TOTAL = /^\s*(총\s*합\s*계|합\s*계|총\s*계|소\s*계|((sub|grand)[\s-]*)?total(?![a-z])|sum(?![a-z]))/i, DATE = /\d{1,4}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,4}/;
  // 상태 글자(C3): 엔진은 플랫폼마다 정해 둔 취소 낱말만 안다. 영어 Cancelled · Canceled는 어느 플랫폼이든 취소로 고치고, 아는 정상 낱말도 취소 낱말도 아니면 「모르는 상태」로 알린다(뜻을 짐작하지 않음)
  const CXL = /^\s*(cancell?ed|cancell?ation)\b/i, FINE = /확정|완료|정상|이용|투숙|체크\s*(인|아웃)|입실|퇴실|결제|사용|변경|노쇼|예약$|confirm|book|reserv|check(ed)?[\s_-]*(in|out)|complet|stay|paid|depart|arriv|succe|active|accept|charge|modif|amend|no[\s_-]*show|^\s*(ok|new)\s*$/i;
  const short = v => String(v).replace(/\s+/g, " ").trim().slice(0, 20);
  // E = OPS.Settle.recon, e = platformFilesData 항목 → { got, read, unread:[{ row, why }], other(다른 지점), sheets:[{ name, n }] }
  function check(E, e) {
    const out = { got: 0, read: 0, unread: [], other: 0, sheets: [], unk: [], noCol: "" };
    if (!e || e.needsPassword || !e.wb || !e.headers) return out;
    const X = G.XLSX, name = E.detectChannel(e.headers) || e.ciChannel, def = E.CHANNEL_DEFS[name]; if (!def) return out;
    const at = ws => { const rg = X.utils.decode_range(ws["!ref"] || "A1"); return { rg, v: (r, c) => { const x = c === undefined || c < 0 ? null : ws[X.utils.encode_cell({ r, c })]; return x ? x.v : null; } }; };
    const S = at(e.wb.Sheets[e.wb.SheetNames[0]]), idx = e.idx || {}, col = n => [].concat(n || []).map(k => idx[k]).filter(i => i !== undefined);
    const first = (r, cols) => { for (const c of cols) { const v = S.v(r, c); if (full(v)) return v; } return null; };
    const cR = col(def.resNoCols), cA = col(def.amountCol), cN = col(def.nameCol), cD = col(def.checkinCol), cX = col(def.cancelCol), cB = col(def.branchCol);
    const word = !!def.cancelCol && !/일시|날짜|date/i.test(def.cancelCol); let ri = -1; const ER = e.rows || [];   // ri = 엔진이 읽은 몇째 줄인지(엔진과 같은 조건으로 셈)
    if (word && !cX.length) out.noCol = def.cancelCol;
    for (let r = e.headerRow + 1; r <= S.rg.e.r; r++) {
      const vals = []; for (let c = S.rg.s.c; c <= S.rg.e.c; c++) { const v = S.v(r, c); if (full(v)) vals.push(v); }
      if (!vals.length) continue;
      const br = first(r, cB); if (br !== null && !def.branchMatch.test(String(br))) { out.other++; continue; }
      let no = first(r, cR); if (no !== null && def.resNoDigits) no = String(no).replace(/\D/g, "") || null;
      if ((v => v !== null && (!def.resNoDigits || /\d/.test(v)))(cR.reduce((a, c) => { if (a !== null) return a; const v = S.v(r, c); return v !== null && v !== undefined && String(v).trim() !== "" ? String(v) : null; }, null))) ri++; else no = null;
      const d = first(r, cD), a = first(r, cA), n = first(r, cN), cancelled = def.cancelCol && full(first(r, cX)) && (def.isCancelled(first(r, cX)) || word && CXL.test(String(first(r, cX))));
      if (cancelled && no !== null && ER[ri] && ER[ri].resNoFull === String(no).trim() && !ER[ri].cancelled) ER[ri].cancelled = true;
      if (no === null) {
        if (vals.some(v => typeof v === "string" && TOTAL.test(v)) && d === null) continue;                          // 합계 줄
        if (cancelled || !(d !== null && (a !== null || n !== null) || a !== null && n !== null)) continue;           // 안내 글 · 숫자만 있는 줄 · 취소 줄
        out.got++; out.unread.push({ row: r + 1, why: "예약번호가 비어 있음" }); continue;
      }
      if (vals.length === 1 || TOTAL.test(String(no)) && d === null) continue;                                          // 예약번호 칸에 적힌 안내 글 · 합계
      out.got++;
      const dt = def.checkinParser ? def.checkinParser(d) : E.excelSerialToDate(d), y = dt && dt.getUTCFullYear ? dt.getUTCFullYear() : 0;
      if (!cancelled && !(y >= 2015 && y <= 2100)) out.unread.push({ row: r + 1, why: d === null ? "체크인 날짜가 비어 있음" : `체크인 날짜 「${short(d)}」를 읽지 못함(2026-12-11 꼴로)` });
      else out.read++;
      const s = word ? first(r, cX) : null; if (s !== null && !cancelled && !FINE.test(String(s))) out.unk.push({ row: r + 1, t: short(s), d: y ? dt.toISOString().slice(0, 10) : "" });
    }
    // 둘째 시트부터: 엔진은 첫 시트만 읽는다 — 같은 플랫폼 머리가 있거나 날짜 + 금액이 있는 줄이 있으면 알린다
    e.wb.SheetNames.slice(1).forEach(sn => { const ws = e.wb.Sheets[sn]; if (!ws || !ws["!ref"]) return; const T = at(ws); let head = false, n = 0;
      for (let r = T.rg.s.r; r <= Math.min(T.rg.e.r, 20000); r++) { const v = []; for (let c = T.rg.s.c; c <= T.rg.e.c; c++) v.push(T.v(r, c)); const f = v.filter(full); if (!f.length) continue;
        if (E.detectChannel(v.map(x => typeof x === "string" ? x.replace(/^\uFEFF/, "").trim() : x))) { head = true; continue; }
        const date = f.some(x => x instanceof Date || typeof x === "string" && DATE.test(x)), money = f.some(x => typeof x === "number" && Math.abs(x) >= 1000 || typeof x === "string" && /^[₩\s]*-?\d{1,3}(,\d{3})+/.test(x));
        if (head ? f.length >= 3 && !f.some(x => typeof x === "string" && TOTAL.test(x)) : f.length >= 4 && date && money) n++; }
      if (n) { out.sheets.push({ name: short(sn), n }); out.got += n; } });
    out.k = out.unread.length + out.sheets.reduce((s, x) => s + x.n, 0);
    return out;
  }
  // 파일 줄 옆에 늘 보이는 한마디 + 펼치면 줄 번호 · 이유
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function html(I) {
    if (!I || I.k === undefined) return "";
    const t = ` · <span class="k">받은 줄 ${I.got} · 읽음 ${I.read} · 못 읽음 ${I.k}${I.other ? ` · 다른 지점 ${I.other}줄 뺌` : ""}</span>`;
    const L = I.unread.slice(0, 50).map(u => `<div class="lk-r"><b>${u.row}째 줄</b> ${esc(u.why)}</div>`).concat(I.unread.length > 50 ? [`<div class="lk-r">외 ${I.unread.length - 50}줄</div>`] : [], I.sheets.map(s => `<div class="lk-r"><b>시트 「${esc(s.name)}」</b> 예약처럼 보이는 ${s.n}줄 — 첫 시트만 읽습니다 → 이 시트를 따로 저장해 함께 올려 주세요</div>`));
    return t + (I.k ? `<details class="lk"><summary>못 읽은 줄 ${I.k} 보기 — 고친 뒤 다시 올려 주세요</summary>${L.join("")}</details>` : "") + stText(I).map(x => `<div class="lk fp-w">${esc(x)}</div>`).join("");
  }
  // 「모르는 상태 「대기」 2건(3 · 5째 줄)」
  function stText(I) { const m = {}; I.unk.forEach(u => { (m[u.t] = m[u.t] || []).push(u.row); });
    return Object.keys(m).map(t => `모르는 상태 「${t}」 ${m[t].length}건(${m[t].slice(0, 5).join(" · ")}째 줄) — 취소가 아닌 것으로 계산했습니다. 취소인지 플랫폼에서 확인해 주세요`).concat(I.noCol ? [`「${I.noCol}」 칸을 찾지 못해 취소를 가릴 수 없습니다 → 플랫폼에서 받은 원본 파일로 다시 올려 주세요`] : []); }
  const sum = files => files.reduce((a, f) => { if (f.inf && f.inf.k !== undefined) { a.got += f.inf.got; a.read += f.inf.read; a.unread += f.inf.k; a.unk += f.inf.unk.length; a.noCol += f.inf.noCol ? 1 : 0; f.inf.unk.forEach(u => { a.unkD[u.d] = (a.unkD[u.d] || 0) + 1; }); } return a; }, { got: 0, read: 0, unread: 0, unk: 0, noCol: 0, unkD: {} });
  // 정상 완료를 막는 까닭(못 읽은 줄 · 모르는 상태 · 상태 칸 없음)
  const why = c => [c && c.unread ? `플랫폼 파일에서 못 읽은 줄 ${c.unread}` : "", c && c.unk ? `모르는 상태 ${c.unk}건` : "", c && c.noCol ? "상태 칸을 못 찾은 파일 " + c.noCol + "개" : ""].filter(Boolean);
  const fix = c => (c.unread ? "플랫폼 파일의 못 읽은 줄 고쳐 다시 올리기" : c.noCol ? "상태 칸이 있는 원본 파일로 다시 올리기" : "모르는 상태 예약이 취소인지 확인하기");
  // 플랫폼 줄 꼬리표(Ops 11기): 어느 파일 때문에 막혔는지 그 플랫폼 줄에도 — 「못 읽은 줄 3 · 모르는 상태 1」
  function tag(list, files, key) { const m = {}; (files || []).forEach(f => { if (!f.inf || !f.channel) return; const x = m[key(f.channel)] = m[key(f.channel)] || { k: 0, u: 0, c: 0 }; x.k += f.inf.k; x.u += f.inf.unk.length; x.c += f.inf.noCol ? 1 : 0; });
    list.forEach(a => { const x = m[a.ch]; a.tag = x ? [x.k ? "못 읽은 줄 " + x.k : "", x.u ? "모르는 상태 " + x.u : "", x.c ? "상태 칸 없음" : ""].filter(Boolean).join(" · ") : ""; }); }
  G.SettleInfile = { check, html, sum, why, fix, tag };
})(typeof window !== "undefined" ? window : globalThis);
