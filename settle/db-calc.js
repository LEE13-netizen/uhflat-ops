/* DB 변환 계산 묶음 — 정산 재설계 ⑧ (docs/정산엔진-재설계.md 4-10)
   - 읽기 · 변환은 엔진(js/settle/sdb.js = na/ "서초 DB 변환" SDB를 글자 그대로 옮긴 것)만 쓴다.
   - 결과(예약자 성함 · 연락처가 든 16열 행)는 **내려받기 파일 · 행 복사에만** 나간다(대표 결정 4 "연락처 칸 = 내려받기 파일에만").
     화면에는 건수 · 확인 필요(동 · 윙스 객실 · 체크인 · 예약번호 뒤 4자리 · 내용)만 보이고, 이 기기 · 서버에는 이름 · 연락처를 저장하지 않는다.
   - 안전장치(엔진 밖에서 한 번 더): 연락처 칸에 카드번호처럼 보이는 13자리 이상 숫자가 있으면 비우고 확인 필요로 돌린다(엔진도 카드번호 줄은 뺀다). */
(function (G) {
  "use strict";
  const ENGINE_VER = "sdb-20261206";
  const D = () => G.OPS.Settle.sdb;
  const BN = { main: "본관", annex: "신관" };
  const last4 = v => { const s = String(v || "").replace(/[^A-Za-z0-9]/g, ""); return s ? "…" + s.slice(-4) : ""; };
  const maskLong = s => String(s || "").replace(/\d[\d\- ]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 ? "…" + d.slice(-4) : m; });

  // 어떤 파일인지: 윙스 전체 고객 목록 / 예약표(본관 · 신관 연도 시트) / 모름
  function kindOf(bytes) {
    const X = G.XLSX;
    let names = [];
    try { names = X.read(bytes, { type: "array", bookSheets: true }).SheetNames; } catch (e) { return { kind: "bad" }; }
    const nm = D().pickSheet({ SheetNames: names }, "본관"), na = D().pickSheet({ SheetNames: names }, "신관");
    if (nm && na) return { kind: "sheet", nm, na };
    try { const w = D().readWings(X.read(bytes, { type: "array" })); if (!w.error) return { kind: "wings", w }; return { kind: "bad", msg: w.error }; } catch (e) { return { kind: "bad" }; }
  }
  function readSheet(bytes, k) {
    const wb = G.XLSX.read(bytes, { type: "array", sheets: [k.nm, k.na] });
    const m = { main: D().readMatrix(wb.Sheets[k.nm]), annex: D().readMatrix(wb.Sheets[k.na]) };
    if (m.main.error || m.annex.error) return { error: "예약표 형식 오류: " + (m.main.error || m.annex.error) };
    return { mats: m, label: `${k.nm} ${Object.keys(m.main.rooms).length}실 · ${k.na} ${Object.keys(m.annex.rooms).length}실` };
  }

  function convert(wings, mats, opts) {
    const r = D().convert(wings.rows, mats, opts);
    // 안전장치: 연락처 칸(15번째)에 13자리 이상 숫자 → 비우고 확인 필요
    let cardFix = 0;
    ["main", "annex"].forEach(b => r.res[b].forEach(x => {
      const c = String(x.row[14] == null ? "" : x.row[14]);
      if (/(?:\d[ -]?){13,}/.test(c)) { x.row[14] = ""; cardFix++; r.issues.push({ b, w: x.w || {}, text: "연락처 칸에 카드번호처럼 보이는 숫자가 있어 비웠습니다 — 예약표 메모 확인" }); }
    }));
    return { r, cardFix };
  }
  // 화면에 보일 것(이름 · 연락처 없음)
  function view(out) {
    const S = out.r.stats, g = (b, k) => S[b][k] || 0;
    const tiles = ["main", "annex"].map(b => ({ b, name: BN[b], rows: out.r.res[b].length, wings: g(b, "윙스"),
      phone: g(b, "연락처:휴대폰"), msg: g(b, "연락처:메신저"), room: g(b, "연락처:객실번호") + g(b, "연락처:객실번호(종류 불명 번호 있음)"),
      natSheet: g(b, "국적:예약표"), natDef: g(b, "국적:KOR 기본값"), natWarn: g(b, "국적:KOR 기본값인데 윙스는 외국"), cardLines: g(b, "카드번호 줄 제외") }));
    const issues = out.r.issues.map(i => ({ b: BN[i.b] || "", room: (i.w && i.w.wingsRoom) || "", ci: (i.w && i.w.ci) || "", res: last4(i.w && i.w.resNo), text: maskLong(i.text) }));
    return { tiles, issues, cardFix: out.cardFix };
  }
  // 내려받기 파일(na/ sdbXlsx와 같은 모양: 본관 · 신관 DB 시트 + 확인 필요)
  function xlsx(out) {
    const X = G.XLSX, E = D(), wb = X.utils.book_new();
    ["main", "annex"].forEach(b => {
      const aoa = [E.HEAD].concat(out.r.res[b].map(x => x.row)), ws = X.utils.aoa_to_sheet(aoa);
      for (let r = 1; r < aoa.length; r++) for (const c of [0, 1, 6]) { const a = X.utils.encode_cell({ r, c }); if (ws[a] && ws[a].t === "n") ws[a].z = "yyyy-mm-dd"; }
      ws["!cols"] = [12, 12, 8, 8, 22, 12, 12, 8, 6, 12, 12, 7, 7, 9, 26, 10].map(w => ({ wch: w }));
      X.utils.book_append_sheet(wb, ws, `서초(${BN[b]}) DB`);
    });
    const iss = [["동", "윙스 객실", "체크인", "체크아웃", "예약번호", "내용"]].concat(out.r.issues.map(i => [BN[i.b], i.w && i.w.wingsRoom, i.w && i.w.ci, i.w && i.w.co, i.w && i.w.resNo, i.text]));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(iss), "확인 필요");
    const first = out.r.res.main[0] || out.r.res.annex[0];
    return { bytes: X.write(wb, { type: "array", bookType: "xlsx" }), name: `서초_DB변환_${first ? E.isoOfSerial(first.row[0]) : ""}.xlsx` };
  }
  // 행 복사(na/ tsv와 같음: 머리글 없이 16열 탭 구분)
  function tsv(out, b) {
    const E = D(), iso = n => n === "" || n === null || n === undefined ? "" : E.isoOfSerial(n);
    return out.r.res[b].map(x => x.row.map((v, i) => i === 0 || i === 1 || i === 6 ? iso(v) : String(v === null || v === undefined ? "" : v).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  }
  G.SettleDb = { kindOf, readSheet, convert, view, xlsx, tsv, last4, maskLong, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
