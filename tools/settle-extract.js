// 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장): na/index.html의 계산 덩어리를 "글자 하나 바꾸지 않고" js/settle/*.js로 떼어 낸다.
//   node tools/settle-extract.js          → js/settle/*.js를 다시 만든다
//   node tools/settle-extract.js --check  → js/settle/*.js 안의 계산 부분이 na/index.html과 글자까지 같은지만 본다(run-all이 씀)
// 원칙: 계산을 고치지 않는다. 바꿀 때(대표 결정 2-1의 기준 변경)는 엔진 판을 올리고 이 대조에서 빼는 이유를 문서에 적는다.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const NA = fs.readFileSync(path.join(ROOT, "na/index.html"), "utf8").split("\n");
// 덩어리 찾기: 시작 줄(정확히 같은 줄) ~ 그 뒤 처음 나오는 끝 줄
function block(start, endRe) {
  const a = NA.indexOf(start);
  if (a < 0) throw new Error("시작 줄을 찾지 못함: " + start);
  let b = a + 1; while (b < NA.length && !endRe.test(NA[b])) b++;
  if (b >= NA.length) throw new Error("끝 줄을 찾지 못함: " + start);
  return { text: NA.slice(a, b + 1).join("\n"), from: a + 1, to: b + 1 };
}
// 이름으로 고르기: 뿌리 이름에서 시작해 na/ 최상위 선언 중 쓰는 것을 모두 따라가 원래 순서대로 잘라 붙인다(acorn으로 구문 분석).
//   acorn은 저장소에 넣지 않는다 — 환경 변수 ACORN_DIR(run-all은 작업 폴더 node_modules) 또는 require("acorn")
function decls(roots) {
  const req = n => { try { return require(process.env.ACORN_DIR ? path.join(process.env.ACORN_DIR, n) : n); } catch (e) { throw new Error("acorn이 필요합니다(npm i acorn@8.12.1 acorn-walk@8.3.4): " + e.message); } };
  const acorn = req("acorn"), walk = req("acorn-walk");
  const src = NA.join("\n"), map = {};
  const re = /<script>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(src))) {
    const code = m[1], base = m.index + "<script>".length;
    const ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: "script" });
    for (const n of ast.body) {
      const names = n.type === "FunctionDeclaration" ? [n.id.name] : n.type === "VariableDeclaration" ? n.declarations.filter(d => d.id.type === "Identifier").map(d => d.id.name) : [];
      for (const nm of names) (map[nm] = map[nm] || []).push({ node: n, at: base + n.start, text: code.slice(n.start, n.end) });
    }
  }
  const seen = new Set(), picked = new Map(), st = roots.slice();
  while (st.length) {
    const n = st.pop(); if (seen.has(n) || !map[n]) continue; seen.add(n);
    if (map[n].length > 1) throw new Error("같은 이름의 최상위 선언이 여럿: " + n);
    const d = map[n][0]; picked.set(d.at, d);
    walk.full(d.node, x => { if (x.type === "Identifier" && map[x.name] && !seen.has(x.name)) st.push(x.name); });
  }
  const miss = roots.filter(r => !map[r]); if (miss.length) throw new Error("뿌리 이름을 찾지 못함: " + miss.join(","));
  const list = [...picked.values()].sort((a, b) => a.at - b.at);
  const lineOf = off => src.slice(0, off).split("\n").length;
  return { text: list.map(d => d.text).join("\n\n"), from: lineOf(list[0].at), to: lineOf(list[list.length - 1].at), n: list.length };
}
const SP_ROOTS = ["excelSerialToDate", "normKey", "parseAmount", "extractChannelFromComment", "extractReservationNo", "isNonOtaCase", "extractGuestName",
  "pctRoundEps", "resNoOrderKey", "nightsBetween", "buildSheetBook", "mergeBooks", "buildSheetSpans", "buildSheetNights",
  "CHANNEL_DEFS", "detectChannel", "findHeaderRow", "parsePlatformFile", "cmPayOf", "mmStayOf", "cmCompare",
  "mmRun", "mmParseSettle", "MM_LABEL"];
const MODS = [
  { file: "js/settle/clean.js", name: "clean", expose: "CL", title: "청소 정산 계산(나이트 오딧 CL 모듈)",
    parts: () => [block("const CL = function() {", /^}\(\);$/)] },
  { file: "js/settle/sdb.js", name: "sdb", expose: "SDB", title: "투숙명단 DB 변환 계산(나이트 오딧 SDB 모듈)",
    parts: () => [block("const GUESTLIST_HEADER_ALIASES = {", /^};$/), block("const SDB = function() {", /^}\(\);$/)] },
  { file: "js/settle/recon.js", name: "recon", title: "예약표 · 플랫폼 파일 읽기 · 월 매출 정산 계산(나이트 오딧 일일 정산대조 · 월 매출 정산)",
    // 원본은 na/의 전역 변수(예약표 칸 · 플랫폼 파일 · 정산 파일)를 읽고 결과를 전역(mmResult)에 둔다. 계산은 그대로 두고, 바깥에서 넣고 꺼내는 창구만 덧붙인다
    expose: "{ " + SP_ROOTS.join(", ") + ",\n  setPlatformColors: v => { sheetPlatformColors = v; }, getPlatformColors: () => sheetPlatformColors,\n" +
      "  setInputs: o => { if ('sheetCells' in o) sheetCells = o.sheetCells; if ('sheetDates' in o) sheetDates = o.sheetDates; if ('sheetSpans' in o) sheetSpans = o.sheetSpans; if ('sheetBook' in o) sheetBook = o.sheetBook; if ('platformFilesData' in o) platformFilesData = o.platformFilesData; if ('mmSettleFiles' in o) mmSettleFiles = o.mmSettleFiles; __mmIdx = null; },\n" +
      "  runMonth: (M, tol) => { mmRun(M, tol); return mmResult; } }",
    note: "na/ 최상위 선언 중 아래 뿌리 이름이 쓰는 것을 모두 옮김(" + SP_ROOTS.length + "개 뿌리). 화면 값 하나를 읽는다: window.__seochoDual(본관·신관 두 시트를 함께 올렸는지, roomDisp 표시용).\n   원본이 전역에서 읽던 입력은 setInputs로, 월 매출 결과는 runMonth의 돌려준 값으로 주고받는다(계산 코드는 그대로)",
    parts: () => [decls(SP_ROOTS)] }
];
const BEGIN = "/* ==== na/index.html에서 그대로 옮김(고치지 말 것 — tools/settle-extract.js --check가 대조) ==== */";
const END = "/* ==== 옮김 끝 ==== */";
function render(m, parts) {
  return [
    `/* ${m.title} — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.`,
    `   원본: na/index.html ${parts.map(p => p.from + "~" + p.to + "줄").join(", ")}(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.`,
    `   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.${m.name}${m.note ? "\n   " + m.note : ""} */`,
    `(function (G) {`,
    BEGIN,
    ...parts.map(p => p.text),
    END,
    `G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.${m.name} = ${m.expose};`,
    `})(typeof window !== "undefined" ? window : globalThis);`,
    ""
  ].join("\n");
}
const check = process.argv.includes("--check");
let bad = 0;
for (const m of MODS) {
  const parts = m.parts();
  const want = parts.map(p => p.text).join("\n");
  const fp = path.join(ROOT, m.file);
  if (!check) { fs.writeFileSync(fp, render(m, parts)); console.log("만듦 " + m.file); continue; }
  const cur = fs.existsSync(fp) ? fs.readFileSync(fp, "utf8") : "";
  const i = cur.indexOf(BEGIN), j = cur.indexOf(END);
  const got = i >= 0 && j > i ? cur.slice(i + BEGIN.length + 1, j - 1) : null;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`[${ok ? "PASS" : "FAIL"}] ${m.file} 계산 부분 = na/index.html ${parts.map(p => p.from + "~" + p.to + (p.n ? "(선언 " + p.n + "개)" : "")).join(", ")}줄과 글자까지 같음`);
}
if (check) process.exit(bad ? 1 : 0);
