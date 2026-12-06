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
const MODS = [
  { file: "js/settle/clean.js", name: "clean", expose: "CL", title: "청소 정산 계산(나이트 오딧 CL 모듈)",
    parts: () => [block("const CL = function() {", /^}\(\);$/)] },
  { file: "js/settle/sdb.js", name: "sdb", expose: "SDB", title: "투숙명단 DB 변환 계산(나이트 오딧 SDB 모듈)",
    parts: () => [block("const GUESTLIST_HEADER_ALIASES = {", /^};$/), block("const SDB = function() {", /^}\(\);$/)] }
];
const BEGIN = "/* ==== na/index.html에서 그대로 옮김(고치지 말 것 — tools/settle-extract.js --check가 대조) ==== */";
const END = "/* ==== 옮김 끝 ==== */";
function render(m, parts) {
  return [
    `/* ${m.title} — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.`,
    `   원본: na/index.html ${parts.map(p => p.from + "~" + p.to + "줄").join(", ")}(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.`,
    `   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.${m.name} */`,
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
  console.log(`[${ok ? "PASS" : "FAIL"}] ${m.file} 계산 부분 = na/index.html ${parts.map(p => p.from + "~" + p.to).join(", ")}줄과 글자까지 같음`);
}
if (check) process.exit(bad ? 1 : 0);
