/* 청소 「정산」 탭에서 읽을 표 고르기 — 엔진(js/settle/clean.js parseSettleSheet)에 넘기기 전에 부른다.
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
  G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.cleanTab = { pick };
})(typeof window !== "undefined" ? window : globalThis);
