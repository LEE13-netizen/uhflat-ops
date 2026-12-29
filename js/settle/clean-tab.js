/* 청소 정산 엔진 앞뒤에 붙이는 규칙 두 가지: ① 「정산」 탭에서 읽을 표 고르기(pick) ② 완료 칸 「누락 · 청소취소 …」(omit, 아래). ① — 엔진(js/settle/clean.js parseSettleSheet)에 넘기기 전에 부른다.
   왜(2026-12-25): 엔진은 날짜 줄 아래에 같은 이름의 줄이 있으면 모두 더한다. 실제 탭(10 · 11 · 12월)에는 같은 날짜 표가 두 벌 있다 —
     위 = 청소 · 전체 · 재실을 나눈 표, 아래 = 전체를 청소에 합친 청구용 표. 둘을 더해 건수 · 배달이 두 배가 됐다.
   규칙: 줄 이름에 청소 · 전체 · 재실이 다 있는 표(나눈 표)만 읽는다. 자리(위 · 아래)로 고르지 않는다.
     그 날짜에 나눈 표가 없거나(합친 표만) 둘 이상이면 더하지도 고르지도 않고 odd에 날짜를 남긴다 → 화면 「탭 모양 확인」.
   엔진은 na/ 원본 그대로라 고치지 않는다. 파일 올리기(settle/clean-calc.js)와 구글 스크립트(Settle.gs 사본)가 이 파일 하나를 쓴다. */
(function (G) {
  "use strict";
  const KINDS = ["청소", "전체", "재실"], LAB_C = 5;   // 엔진이 줄 이름을 찾는 칸(0~5)
  // ws → { ws: 읽을 줄만 이름이 남은 사본, odd: { main: ["YYYY-MM-DD"], annex: [] } }
  function pick(ws, CL, XLSX) {
    const odd = { main: [], annex: [] }; if (!ws || !ws["!ref"]) return { ws, odd };
    const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => ws[U.encode_cell({ r, c })], p2 = n => String(n).padStart(2, "0");
    const dateOf = x => {   // 엔진 cellDate와 같은 기준
      if (!x) return ""; let y, m, d;
      if (x.v instanceof Date) { const t = new Date(x.v.getFullYear(), x.v.getMonth(), x.v.getDate() + (x.v.getHours() >= 12 ? 1 : 0)); y = t.getFullYear(); m = t.getMonth() + 1; d = t.getDate(); }
      else if (x.t === "n" && x.z && /[ymd]/i.test(x.z) && !/^[hms:\s\[\]]+$/i.test(x.z) && x.v > 2e4 && x.v < 8e4) { const o = XLSX.SSF.parse_date_code(x.v); if (!o) return ""; y = o.y; m = o.m; d = o.d; } else return "";
      return y + "-" + p2(m) + "-" + p2(d);
    };
    const bldOf = t => ["main", "annex"].find(b => CL.BLDG[b].types.includes(t)) || null, secs = []; let sec = null;
    for (let r = 0; r <= R.e.r; r++) {
      const cols = {}; for (let c = 0; c <= R.e.c; c++) { const d = dateOf(at(r, c)); if (d) cols[c] = d; }
      if (Object.keys(cols).length >= 5) { secs.push(sec = { cols, labs: [], T: {} }); continue; }
      if (!sec) continue;
      let cur = null;
      for (let c = 0; c <= LAB_C; c++) {
        const x = at(r, c), s = x && x.t === "s" ? String(x.v).trim() : ""; if (!s) continue;
        const m = s.match(/^(.+?)\s*\((청소|전체|재실)\)$/); if (m && bldOf(m[1].trim())) cur = { b: bldOf(m[1].trim()), key: m[1].trim() + "|" + m[2], kind: m[2] };
        sec.labs.push({ r, c });
      }
      if (cur) { const t = sec.T[cur.b] = sec.T[cur.b] || { rows: [], kinds: new Set(), keys: new Set(), twice: false }; if (t.keys.has(cur.key)) t.twice = true; t.keys.add(cur.key); t.kinds.add(cur.kind); sec.last = cur.b; }
      if (sec.last && sec.T[sec.last]) sec.T[sec.last].rows.push(r);   // 배달 · 나이트 줄은 바로 앞 구분 줄의 동
    }
    const out = Object.assign({}, ws), drop = (r, c) => { delete out[U.encode_cell({ r, c })]; };
    ["main", "annex"].forEach(b => {
      const mine = secs.filter(s => s.T[b]), full = mine.filter(s => KINDS.every(k => s.T[b].kinds.has(k))), has = (s, d) => Object.values(s.cols).includes(d);
      const days = [...new Set(mine.flatMap(s => Object.values(s.cols)))].sort();
      const badDay = new Set(days.filter(d => { const f = full.filter(s => has(s, d)); return f.length !== 1 || f[0].T[b].twice; })); odd[b] = [...badDay];
      mine.forEach(s => {
        const rows = new Set(s.T[b].rows);
        if (!full.includes(s)) { s.labs.forEach(x => { if (rows.has(x.r)) drop(x.r, x.c); }); return; }
        Object.keys(s.cols).forEach(c => { if (badDay.has(s.cols[c])) rows.forEach(r => drop(r, +c)); });
      });
    });
    return { ws: out, odd };
  }
  // 완료 칸 글(대표 결정 515 = 가 「누락」 · 518 = 나 「청소취소 · 청소 X · 입실금지 · 객실차감 · 미퇴실」): 건수 · 금액에서 빼고 「확인 필요」로. 엔진이 센 방만 바꾼다(이미 뺀 방은 그대로)
  //   그 말로 시작하면(띄어쓰기 · 뒤에 붙은 글 상관없음) 해당, "완료"가 함께 있으면 아님. 뒤에 「배달」이 붙었으면(예: 청소취소 배달만) 청소만 빼고 배달은 세지도 지어내지도 않고 따로 묻는다(dlv)
  //   밖으로 나가는 것은 정해 둔 코드뿐 — 완료 칸 글 그대로는 보내지 않는다
  const TAIL = " — 청구에서 뺌. 실제로 정비했으면 판정 상세에서 인정";
  const OMITS = [["omit", "누락", /^누락/], ["canc", "청소취소", /^청소취소/], ["clnx", "청소 X", /^청소[xX×✕╳]/], ["noin", "입실금지", /^입실금지/], ["cut", "객실차감", /^객실차감/], ["stay", "미퇴실", /^미퇴실/], ["dlv", "청소취소 배달만", null]]
    .map(([code, word, re]) => ({ code, word, re, why: `완료 칸 「${word}」`, text: code === "dlv" ? "완료 칸이 청소는 안 하고 배달만 — 청소는 청구에서 뺌. 배달 1회로 셀지 확인해 「실제」 칸에 넣기" : `완료 칸이 「${word}」${TAIL}` }));
  const flat = v => String(v === null || v === undefined ? "" : v).replace(/\s+/g, "");
  const omitOf = v => { const t = flat(v); if (/완료/.test(t)) return null; const o = OMITS.find(x => x.re && x.re.test(t)); return o && /배달/.test(t) ? OMITS.find(x => x.code === "dlv") : o || null; };
  // 완료 대신 적힌 글(세는 것은 그대로, 화면에 보이기만): 0 = 빈칸, 아는 말은 번호, 모르는 글은 9(글자는 보내지 않음)
  const MARKS = { 2: "확인", 3: "후배정", 4: "프론트완", 5: "연박", 6: "정상", 9: "그 밖의 글" };
  const markOf = v => { const t = flat(v); if (!t) return 0; const k = Object.keys(MARKS).find(n => n !== "9" && t === MARKS[n]); return k ? +k : 9; };
  function omit(ws, d, XLSX) {
    if (!d || !d.list || !ws || !ws["!ref"]) return d;
    const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => { const x = ws[U.encode_cell({ r, c })]; return x ? x.v : ""; }; let k = -1;
    for (let r = 0; r <= Math.min(R.e.r, 40) && k < 0; r++) { const h = {}; for (let c = 0; c <= Math.min(R.e.c, 40); c++) h[String(at(r, c) || "").trim()] = c; if ("호수" in h && "객실구분" in h && "청소" in h) k = h["청소"]; }
    if (k < 0) return d;
    d.list.forEach(x => {
      const v = at(x.row - 1, k + 2), o = omitOf(v); if (!x.done) x.mark = markOf(v);
      if (x.status !== "count" || !o) return;
      x.status = "skip"; x.reason = o.why; x.review = false; d.counts[x.type][x.kind]--; d.skipped[x.type][x.kind]++;
      d.issues.push({ code: o.code, room: x.room, row: x.row, type: x.type, kind: x.kind, text: o.text });
    });
    return d;
  }
  // 신관 객실구분을 약자(SD) 대신 이름 그대로 「Studio Double」로 적은 방(무작위 시험 597 ③): 엔진은 앞 두 글자만 보아 St → ST(Standard Twin)로 센다 → 읽기 전에 약자로. 다른 이름은 엔진이 맞게 읽는다
  const sdName = v => (typeof v === "string" ? v.replace(/^\s*studio\s*double/i, "SD") : v);
  function names(ws, b, XLSX) {
    if (b !== "annex" || !ws || !ws["!ref"]) return ws; const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => ws[U.encode_cell({ r, c })]; let col = -1, head = -1;
    for (let r = 0; r <= Math.min(R.e.r, 40) && col < 0; r++) for (let c = 0; c <= Math.min(R.e.c, 40); c++) if (at(r, c) && String(at(r, c).v).trim() === "객실구분") { col = c; head = r; break; }
    for (let r = head + 1; col >= 0 && r <= R.e.r; r++) { const x = at(r, col); if (x) x.v = sdName(x.v); }
    return ws;
  }
  G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.cleanTab = { pick, omit, names, sdName, OMITS, MARKS };
})(typeof window !== "undefined" ? window : globalThis);
