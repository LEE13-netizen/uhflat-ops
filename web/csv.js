/* [web] 2026-12-08 자료 내보내기(CSV) 공통 함수 — 설계 docs/자료-내보내기-CSV-설계.md 2장
   대표 지시(CLAUDE.md #192 "csv 부분"): 자동으로 쌓이는 기록을 화면마다 CSV(엑셀에서 바로 열림)로 내려받기.
   한 곳에서만(원칙 4): 모든 화면의 [CSV 내려받기]가 이 함수를 부른다.
   - 모양: BOM(﻿ — 엑셀 한글) + 머리줄 + 모든 칸 큰따옴표("" 이스케이프) + \r\n. 예전 운영 기록 CSV와 같은 모양
   - 엑셀 수식 주입 막기: 글자 값이 = + - @ 탭 \r 로 시작하면 앞에 ' . 숫자 칸(num)은 숫자만(음수가 글자로 바뀌지 않게)
   - 허용 칸 목록(cols)만 내보낸다. 손님 정보 · 메모 본문 칸 이름이면 함수가 거절(0028 조건 3 — 개발 중 실수 막기)
   - 개인 계정만(설계 Q4 권장, 대표 답 전까지): 공용 PIN 계정은 거절 — 누가 내보냈는지 남기기 위해
   - 기간은 최대 1년(설계 Q3, Ops 2기 정리)
   - 감사 기록: OPS.Audit.note("export", …) 자리 — 0039 전에는 OPS.Audit이 없어 아무것도 안 함(서버 함수 이름은 0039 세션과 맞춤) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const BAN = /^(name|guest.*|res_?no|resno|phone\d*|tel|contact|memo|text|note|items|detail|why|other|pw.*|door.*|card.*)$/i;
  const RISK = /^[=+\-@\t\r]/;
  const MAX_DAYS = 366;
  const cell = (v, num) => {
    if (v == null || v === "") return "";
    if (num) { const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, "")); return Number.isFinite(n) ? String(n) : ""; }
    const s = String(v);
    return RISK.test(s) ? "'" + s : s;
  };
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  // cols: [{ k: "칸 열쇠(금지 목록 검사용)", h: "머리줄", v: row => 값(없으면 row[k]), num: true/false }]
  function build(cols, rows) {
    (cols || []).forEach(c => { if (BAN.test(String(c.k || ""))) throw new Error(`"${c.h || c.k}" 칸은 내보낼 수 없습니다(손님 정보 · 메모 본문)`); });
    const head = cols.map(c => q(c.h)).join(",");
    const body = (rows || []).map(r => cols.map(c => q(cell(typeof c.v === "function" ? c.v(r) : r[c.k], c.num))).join(","));
    return "﻿" + [head].concat(body).join("\r\n");
  }
  const days = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5) + 1;
  // 내보낼 수 있는 계정인가: 화면을 볼 수 있는 사람(호출하는 화면이 이미 거른다) + 개인 계정. 계정 없는 시험판은 허용
  function allowed() { const A = OPS.Auth; return !A || A.kind === "personal"; }
  // o = { kind, title, from, to, cols, rows } → 파일을 내려받게 하고 { n }을 돌려준다
  function download(o) {
    if (!allowed()) throw new Error("공용 계정으로는 내려받을 수 없습니다. 개인 계정으로 들어와 주십시오.");
    if (o.from && o.to && days(o.from, o.to) > MAX_DAYS) throw new Error("한 번에 최대 1년까지 내려받을 수 있습니다.");
    const csv = build(o.cols, o.rows), n = (o.rows || []).length;
    const stamp = new Date(), pad = x => String(x).padStart(2, "0");
    const at = `${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}`;
    const span = o.from && o.to ? (o.from === o.to ? o.from : `${o.from}~${o.to}`) : "";
    // 파일 이름은 영문 · 숫자만(자료 종류 kind): 한글 이름은 일부 브라우저에서 "download"(확장자 없음)로 바뀌어 엑셀로 안 열린다(2026-12-08 시험에서 확인). 한글 설명은 누른 뒤 한 줄에
    const name = o.file || `UHC_${String(o.kind || "data").replace(/[^A-Za-z0-9_-]+/g, "")}${span ? "_" + span : ""}_${at}.csv`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    try { if (OPS.Audit && OPS.Audit.note) OPS.Audit.note("export", { kind: o.kind, from: o.from || null, to: o.to || null, rows: n }); } catch (e) {}   // 0039 뒤 서버 감사 기록(자리)
    return { n, name };
  }
  // 화면마다 같은 모양의 내려받기 칸(2026-12-08 2단계): 기간 칩 4개 + [CSV 내려받기] 하나. key = 자료 이름(화면이 정함)
  const PERIODS = [["7", "7일"], ["30", "30일"], ["tm", "이번 달"], ["lm", "지난 달"]];
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function box(key, title, cur, busy) {
    if (!allowed()) return "";
    const p = cur || "7";
    return `<section class="card csvbox" data-csvbox="${esc(key)}"><h2>${esc(title)} <small class="sub">CSV 내려받기 · 엑셀에서 바로 열림</small></h2>
      <div class="chips" role="group" aria-label="기간">${PERIODS.map(([v, t]) => `<button type="button" data-csvp="${esc(key)}|${v}" aria-pressed="${v === p}">${t}</button>`).join("")}</div>
      <div class="acts"><button type="button" class="btn main" data-csvgo="${esc(key)}"${busy ? " disabled" : ""}>${busy ? "불러오는 중…" : "CSV 내려받기"}</button></div>
      <p class="sub hint">손님 정보 · 메모 · 요청 글은 들어가지 않습니다. 기간 안의 하루라도 기록을 받지 못하면 파일을 만들지 않습니다.</p></section>`;
  }
  const pad2 = x => String(x).padStart(2, "0"), ymdOf = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  const addDays = (d, n) => { const t = new Date(d + "T00:00:00"); t.setDate(t.getDate() + n); return ymdOf(t); };
  // 기간 → [시작, 끝]
  function range(p, today) {
    if (p === "tm") return [today.slice(0, 8) + "01", today];
    if (p === "lm") { const d = new Date(today.slice(0, 8) + "01T00:00:00"); d.setDate(0); const e = ymdOf(d); return [e.slice(0, 8) + "01", e]; }
    const n = p === "30" ? 30 : 7; return [addDays(today, -(n - 1)), today];
  }
  function dates(from, to) { const L = []; for (let d = from; d <= to; d = addDays(d, 1)) L.push(d); return L; }
  const periodName = p => (PERIODS.find(x => x[0] === p) || [])[1] || "";

  OPS.Csv = { build, download, cell, allowed, MAX_DAYS, PERIODS, box, range, dates, periodName };
})(typeof window !== "undefined" ? window : globalThis);
