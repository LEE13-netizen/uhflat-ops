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
    // 같은 이름이 여럿이면: 모두 function 선언일 때만 브라우저처럼 마지막 것(나중 <script>가 덮어씀)을 쓴다. 그 밖은 멈춘다
    if (map[n].length > 1 && !map[n].every(x => x.node.type === "FunctionDeclaration")) throw new Error("같은 이름의 최상위 선언이 여럿: " + n);
    const d = map[n][map[n].length - 1]; picked.set(d.at, d);
    walk.full(d.node, x => { if (x.type === "Identifier" && map[x.name] && !seen.has(x.name)) st.push(x.name); });
  }
  const miss = roots.filter(r => !map[r]); if (miss.length) throw new Error("뿌리 이름을 찾지 못함: " + miss.join(","));
  const list = [...picked.values()].sort((a, b) => a.at - b.at);
  const lineOf = off => src.slice(0, off).split("\n").length;
  return { text: list.map(d => d.text).join("\n\n"), from: lineOf(list[0].at), to: lineOf(list[list.length - 1].at), n: list.length };
}
// 단추 처리 안의 함수를 글자 그대로 꺼내기: na/의 `document.getElementById(id).addEventListener("click", <함수>)`에서 <함수>를 그대로 잘라
//   화면 이름(document · window · 알림 · 그리기 함수)을 같은 이름의 인수로 가려(shadow) 순수 함수로 만든다. 계산 글자는 바꾸지 않는다
// loc: 문자열이면 단추 id(click 처리), 객체면 { fn: 최상위 함수 이름, call: 그 안에서 부르는 함수 이름, arg: 몇 번째 인수 } 또는 { fn, assign: "reader.onload" }
function handler(loc, shadow, as) {
  if (typeof loc !== "string") return inner(loc, shadow, as);
  const req = n => require(process.env.ACORN_DIR ? path.join(process.env.ACORN_DIR, n) : n);
  const acorn = req("acorn");
  const src = NA.join("\n"), re = /<script>([\s\S]*?)<\/script>/g; let m, hit = null;
  while ((m = re.exec(src)) && !hit) {
    const code = m[1], base = m.index + "<script>".length;
    for (const n of acorn.parse(code, { ecmaVersion: 2022, sourceType: "script" }).body) {
      if (n.type !== "ExpressionStatement" || n.expression.type !== "CallExpression") continue;
      const c = n.expression, callee = code.slice(c.callee.start, c.callee.end);
      if (callee === 'document.getElementById("' + loc + '").addEventListener' && c.arguments[1]) { hit = { text: code.slice(c.arguments[1].start, c.arguments[1].end), at: base + c.arguments[1].start, end: base + c.arguments[1].end }; break; }
    }
  }
  if (!hit) throw new Error("단추 처리를 찾지 못함: " + loc);
  const lineOf = off => src.slice(0, off).split("\n").length;
  return { text: "function " + as + "(" + shadow.join(", ") + ") {\nreturn (" + hit.text + ")();\n}", from: lineOf(hit.at), to: lineOf(hit.end) };
}
// 최상위 함수 안의 콜백(함수 인수 · 대입)을 글자 그대로 잘라 같은 방식으로 감싼다
function inner(loc, shadow, as) {
  const req = n => require(process.env.ACORN_DIR ? path.join(process.env.ACORN_DIR, n) : n);
  const acorn = req("acorn"), walk = req("acorn-walk");
  const src = NA.join("\n"), re = /<script>([\s\S]*?)<\/script>/g; let m, hit = null;
  while ((m = re.exec(src)) && !hit) {
    const code = m[1], base = m.index + "<script>".length;
    for (const n of acorn.parse(code, { ecmaVersion: 2022, sourceType: "script" }).body) {
      if (n.type !== "FunctionDeclaration" || n.id.name !== loc.fn) continue;
      walk.simple(n, {
        CallExpression(c) { if (!hit && loc.call && c.callee.type === "Identifier" && c.callee.name === loc.call && c.arguments[loc.arg]) hit = { node: c.arguments[loc.arg] }; },
        AssignmentExpression(a) { if (!hit && loc.assign && code.slice(a.left.start, a.left.end) === loc.assign) hit = { node: a.right }; }
      });
      if (hit) { hit.text = code.slice(hit.node.start, hit.node.end); hit.at = base + hit.node.start; hit.end = base + hit.node.end; }
      break;
    }
  }
  if (!hit) throw new Error("함수 안의 콜백을 찾지 못함: " + JSON.stringify(loc));
  const lineOf = off => src.slice(0, off).split("\n").length;
  return { text: "function " + as + "(" + shadow.join(", ") + ") {\nreturn (" + hit.text + ");\n}", from: lineOf(hit.at), to: lineOf(hit.end) };
}
// 예약표 읽기(handleSheetFile 안 withOfficePassword 콜백): 화면 이름은 인수로 가림. 돌려주는 값 = function(bytes)
const SHEET_SHADOW = ["statusEl", "file", "diag", "updateReconSheetStatusNote", "ciAttachReport", "maybeEnableRun", "renderRevenue", "saveSheetCache", "tryWingsReconcile"];
// 플랫폼 파일 읽기(handlePlatformFiles 안 reader.onload): 돌려주는 값 = function(e)
const PLAT_SHADOW = ["file", "renderPlatformFileRow", "diag", "customAlert"];
const DAY_SHADOW = ["document", "window", "customAlert", "populateDateFilterOptions", "renderAgg", "applyFilters", "diag", "__srPlatSnap"];
const SP_ROOTS = ["excelSerialToDate", "normKey", "parseAmount", "extractChannelFromComment", "extractReservationNo", "isNonOtaCase", "extractGuestName",
  "pctRoundEps", "resNoOrderKey", "nightsBetween", "buildSheetBook", "mergeBooks", "buildSheetSpans", "buildSheetNights",
  "CHANNEL_DEFS", "detectChannel", "findHeaderRow", "parsePlatformFile", "cmPayOf", "mmStayOf", "cmCompare",
  "mmRun", "mmParseSettle", "MM_LABEL",
  // 일일 정산대조 실행(단추 처리)이 쓰는 것
  "findChannelDef", "platExportEdge", "isAfterExport", "normRoom", "monthKeyOf", "roomBld", "v3dAddDays", "RES_ERR_TYPES", "fmtWon0", "dupSplitOk", "dupSplitText",
  "sheetRows", "sheetCacheSchemaStale", "reconciled", "reconPlatformSource", "reconAutoRange",
  // 예약표 · 플랫폼 파일 읽기(③-2)가 쓰는 것
  "findMatrixSheet", "guessWorkbookKind", "WRONG_FILE_HINT", "readPlatformColors", "ciLocateMatrix", "looksLikeDateCell", "ciColLetter",
  "miscFeeRows", "occupancyRows", "sheetNights", "sheetBooks", "ciPreparePlatform", "isEncryptedOfficeFile", "fileIdSeq"];
const MODS = [
  { file: "js/settle/clean.js", name: "clean", expose: "CL", title: "청소 정산 계산(나이트 오딧 CL 모듈)",
    parts: () => [block("const CL = function() {", /^}\(\);$/)] },
  { file: "js/settle/sdb.js", name: "sdb", expose: "SDB", title: "투숙명단 DB 변환 계산(나이트 오딧 SDB 모듈)",
    parts: () => [block("const GUESTLIST_HEADER_ALIASES = {", /^};$/), block("const SDB = function() {", /^}\(\);$/)] },
  { file: "js/settle/recon.js", name: "recon", title: "예약표 · 플랫폼 파일 읽기 · 월 매출 정산 계산(나이트 오딧 일일 정산대조 · 월 매출 정산)",
    // 원본은 na/의 전역 변수(예약표 칸 · 플랫폼 파일 · 정산 파일)를 읽고 결과를 전역(mmResult)에 둔다. 계산은 그대로 두고, 바깥에서 넣고 꺼내는 창구만 덧붙인다
    expose: "{ " + SP_ROOTS.join(", ") + ",\n  setPlatformColors: v => { sheetPlatformColors = v; }, getPlatformColors: () => sheetPlatformColors,\n" +
      "  setInputs: o => { if ('sheetCells' in o) sheetCells = o.sheetCells; if ('sheetDates' in o) sheetDates = o.sheetDates; if ('sheetSpans' in o) sheetSpans = o.sheetSpans; if ('sheetBook' in o) sheetBook = o.sheetBook; if ('platformFilesData' in o) platformFilesData = o.platformFilesData; if ('mmSettleFiles' in o) mmSettleFiles = o.mmSettleFiles; __mmIdx = null; },\n" +
      "  runMonth: (M, tol) => { mmRun(M, tol); return mmResult; },\n" +
      "  runDay: o => __runDay(o, __runCompare),\n" +
      "  loadSheet: (bytes, name) => __loadSheet(bytes, name, __readSheet),\n" +
      "  addPlatform: (bytes, name) => __addPlatform(bytes, name, __readPlatform),\n" +
      "  clearPlatforms: () => { platformFilesData = []; },\n" +
      "  state: () => ({ sheetRows, sheetCells, sheetDates, sheetSpans, sheetBook, sheetBooks, sheetNights, occupancyRows, miscFeeRows, platformFilesData, sheetCacheSchemaStale }) }",
    note: "na/ 최상위 선언 중 아래 뿌리 이름이 쓰는 것을 모두 옮김(" + SP_ROOTS.length + "개 뿌리). 화면 값 하나를 읽는다: window.__seochoDual(본관·신관 두 시트를 함께 올렸는지, roomDisp 표시용).\n   원본이 전역에서 읽던 입력은 setInputs로, 월 매출 결과는 runMonth의 돌려준 값으로 주고받는다(계산 코드는 그대로)",
    parts: () => [decls(SP_ROOTS), handler("runCompare", DAY_SHADOW, "__runCompare"),
      handler({ fn: "handleSheetFile", call: "withOfficePassword", arg: 4 }, SHEET_SHADOW, "__readSheet"),
      handler({ fn: "handlePlatformFiles", assign: "reader.onload" }, PLAT_SHADOW, "__readPlatform")],
    // 일일 대조 실행 창구: 화면 대신 받는 가짜 화면(입력 칸 tolerance 값만 실제로 읽고, 나머지 그리기는 아무것도 안 함)
    tail: ["function __runDay(o, run) {",
      "  o = o || {};",
      "  if ('sheetRows' in o) sheetRows = o.sheetRows; if ('sheetCacheSchemaStale' in o) sheetCacheSchemaStale = !!o.sheetCacheSchemaStale;",
      "  const alerts = [], el = id => ({ id, value: id === 'tolerance' ? String(o.tolerance || 0) : '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } });",
      "  const els = {}, doc = { getElementById: id => els[id] || (els[id] = el(id)) };",
      "  const win = {};",
      "  run(doc, win, m => alerts.push(String(m)), () => {}, () => {}, () => {}, () => {}, () => null);",
      "  return { reconciled, reconPlatformSource, reconAutoRange, alerts, notice: els.compareNotice ? els.compareNotice.textContent : '' };",
      "}",
      "// 예약표 읽기 창구: 원본 콜백을 가짜 화면 함수와 함께 부른다(암호 파일은 부르기 전에 풀어서 넘긴다)",
      "function __loadSheet(bytes, name, mk) {",
      "  const st = { textContent: '' }, alerts = [];",
      "  const noop = () => {};",
      "  mk(st, { name: name || '' }, noop, noop, noop, noop, noop, noop, noop)(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));",
      "  return { status: st.textContent, rows: sheetRows.length, cells: sheetCells.length };",
      "}",
      "// 플랫폼 파일 창구: 원본 onload에 파일 내용을 그대로 넘긴다",
      "function __addPlatform(bytes, name, mk) {",
      "  const alerts = [];",
      "  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);",
      "  mk({ name: name || '' }, () => {}, () => {}, m => alerts.push(String(m)))({ target: { result: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) } });",
      "  const e = platformFilesData[platformFilesData.length - 1] || null;",
      "  return { alerts, entry: e && { channel: e.channelType || null, rows: (e.rows || []).length, needsPassword: !!e.needsPassword } };",
      "}"] }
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
    ...(m.tail || []),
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
