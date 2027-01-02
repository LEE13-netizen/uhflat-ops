// 정산 연동(결정 270 · 272~276, DB 규칙 0072) — 서버 함수. 설계: docs/정산-예약표연동-270-설계.md 3장 · 3A
//   회사 계정 Apps Script(tools/gsheet-push/Code.gs syncSettle)가 하루 6번(08 · 11 · 14 · 17 · 20 · 23시, 결정 495 = 가), 예약표가 바뀌었을 때만 부른다. 지난 달은 settleYear가 한 번 채운다.
//   예약표 메모는 스크립트 안에서만 읽고(결정 91), 여기에는 정산 값 · 가짜 예약번호 · 뒤섞은 낱말만 온다(272 = 가). 서버는 모양을 검사하고
//   (settle-sync-core checkPart — 글자 칸에 전화 · 긴 번호가 있으면 거절) 장부 줄에 바뀐 시각을 붙여 settle_sheet_month에 넣는다.
//   단계(본문 JSON step): salt → 뒤섞기 열쇠(지점마다 하나, DB에만 있음) / put → 달 × 동 묶음 하나 저장 / fail → 스크립트 쪽 오류 종류만
//     청소 정산(DB 규칙 0102): clean-list → 그 달 드라이브 파일 날짜 목록을 받고 서버가 가진 원본 수정 시각(known)을 돌려줌 /
//       clean-put → 하루(두 동) 판정 결과 저장(clean-settle-core checkDay — 정해 둔 코드 · 숫자만). 폴더 확인 = 함수 비밀 GDRIVE_CLEAN_FOLDER(청소표 연동과 같은 값)
//   부르는 곳: 스크립트만(머리글 x-sync-secret = 함수 비밀 SYNC_CALL_SECRET, 청소표 · 예약표 연동과 같은 값).
//   로그 · 오류 글에 시트 값을 넣지 않는다 — 종류 코드만. 배포: verify_jwt 끔. 묶음: node tools/deploy/gsheet-settle-bundle.js
import { adminClient, json, cors } from "../_shared/common.ts";

await import("../_shared/settle-sync-core.js");
const CORE = (globalThis as any).OPS.SettleSyncCore;
await import("../_shared/clean-settle-core.js");
const CLEAN = (globalThis as any).OPS.CleanSettleCore;
const MAX_BODY = CORE.MAX_PART + 200_000;
const BRANCH = Deno.env.get("OPS_BRANCH") || "SEOCHO";
const FAIL: Record<string, string> = {
  gapi: "구글 시트 읽기 실패", gperm: "구글 권한 없음", nofile: "예약표 파일을 찾지 못함", head: "예약표에서 날짜 · 객실 칸을 찾지 못함",
  engine: "구글 안 정산 계산 오류", big: "보낼 묶음이 너무 큼", script: "스크립트 오류",
  budget: "구글 하루 실행 한도에 가까워 이번 시각은 건너뜀",
  year: "그 해 예약표(본관 · 신관 탭)를 찾지 못해 그 해 달은 보내지 않음", tab: "본관 · 신관 탭 중 하나가 없거나 숨겨져, 안 보이는 동은 앞의 자료 그대로",
  tabs: "예약표에 같은 동의 탭이 둘 이상 보여 보내지 않음 — 쓰지 않는 탭을 숨겨 주세요",
};

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
async function sha(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}
// at = 어느 묶음인지(달 · 동) — 그 묶음에도 실패를 남겨 화면이 "신관 12월"처럼 보인다(DB 규칙 0121. 규칙 전 서버는 더한 칸을 보지 않음)
async function fail(admin: any, code: string, msg?: string, at?: { ym: string; bld: string }) {
  await admin.rpc("settle_sheet_fail", { p: { code, msg: msg || FAIL[code] || "", ...(at ? { branch: BRANCH, ym: at.ym, bld: at.bld } : {}) } });
}
const nameOf = (x: { ym: string; bld: string }) => (x.bld === "main" ? "본관" : "신관") + " " + Number(x.ym.slice(5, 7)) + "월";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다" });
  const admin = adminClient();
  const secret = Deno.env.get("SYNC_CALL_SECRET") || "", given = req.headers.get("x-sync-secret") || "";
  if (!secret || !given || !same(given, secret)) return json(401, { error: "호출 비밀이 맞지 않습니다" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) { await fail(admin, "big"); return json(413, { error: "보낸 내용이 너무 큽니다" }); }
  let b: any;
  try { b = JSON.parse(raw || "{}"); } catch { return json(400, { error: "JSON이 아닙니다" }); }
  if (b.step === "salt") {
    const { data, error } = await admin.rpc("settle_sheet_salt_srv", { p_branch: BRANCH });
    if (error || !data) return json(200, { status: "fail", code: "db" });
    return json(200, { status: "ok", salt: data });
  }
  if (b.step === "fail") {
    const code = Object.prototype.hasOwnProperty.call(FAIL, b.code) ? b.code : "script";
    await fail(admin, code);
    return json(200, { status: "fail", code });
  }
  if (b.step === "clean-list" || b.step === "clean-put") {   // 예약표 정산 연동 상태(sync_state 'settle')와 섞지 않는다 — 실패는 날짜 줄 · 스크립트 기록에만
    try {
      if (b.step === "clean-list") {
        const L = CLEAN.checkList(b, Date.now());
        const { data, error } = await admin.rpc("settle_clean_list_put", { p: { branch: BRANCH, ...L } });
        return json(200, error ? { status: "fail", code: "db" } : { status: "ok", known: data || {} });
      }
      const rows = CLEAN.checkDay(b, Date.now(), Deno.env.get("GDRIVE_CLEAN_FOLDER") || "");
      const { data, error } = await admin.rpc("settle_clean_put", { p: { branch: BRANCH, rows } });
      return json(200, error ? { status: "fail", code: "db" } : { status: "ok", result: data });
    } catch (e) { return json(200, { status: "fail", code: (e as any).code || "shape", msg: String((e as Error).message).slice(0, 40) }); }
  }
  if (b.step !== "put") return json(400, { error: "step = salt · put · fail · clean-list · clean-put" });
  const now = Date.now();
  let part: any;
  try { part = CORE.checkPart(b.part, now); }
  catch (e) {
    const msg = "보낸 정산 줄 모양이 올바르지 않습니다(" + String((e as Error).message).slice(0, 30) + ")";
    await fail(admin, "shape", msg, { ym: String(b.part && b.part.ym || ""), bld: String(b.part && b.part.bld || "") });
    return json(200, { status: "fail", code: "shape", msg });
  }
  const at = { ym: part.ym, bld: part.bld }, rpc = (n: string, a: any) => admin.rpc(n, a);
  const P = part.payload, fp = await sha(JSON.stringify(P));
  const readOld = () => admin.rpc("settle_sheet_srv", { p_branch: BRANCH, p_ym: part.ym, p_bld: part.bld });
  let { data: old, error: oe } = await readOld();
  if (oe && oe.code === "57014") ({ data: old, error: oe } = await readOld());   // 작은 읽기라 서버가 잠깐 느린 때면 한 번 더
  if (oe) { await fail(admin, "db", nameOf(at) + " 이전 장부 읽기 실패(" + (oe.code || "") + ")", at); return json(200, { status: "fail", code: "db" }); }
  // 2026-12-23: 칸 0 · 크게 줄어든 묶음은 저장하지 않고 옛 자료 유지(해가 바뀌어 새 예약표가 비었을 때 12월이 덮이는 것 막기)
  const g = CORE.guardPart(part, old);
  if (g.code === "skip") return json(200, { status: "skip", ym: part.ym, bld: part.bld });
  if (g.code) {
    const msg = part.ym + " " + (part.bld === "main" ? "본관" : "신관") + (g.code === "empty" ? " 칸 0 — 옛 자료 유지" : " 장부 " + g.was + " → " + g.now + "줄(절반 미만) — 옛 자료 유지, 예약표 확인");
    await fail(admin, g.code, msg, at);
    return json(200, { status: "hold", code: g.code, ym: part.ym, bld: part.bld, msg });
  }
  // 저장(대표 결정 626 = 가): 바뀐 조각만 나눠 맡긴 뒤 한 번에 바꿈. 중간에 실패하면 옛 자료 그대로. 규칙 0121 전 서버면 통째로(settle-sync-core savePart)
  const head = { branch: BRANCH, ...at, fp, src_modified: String(b.src_modified || "").slice(0, 40), cells: P.cells.length, nights: P.nights.length };
  if (old && old.fp === fp) {   // 같은 묶음 — 장부 시각을 다시 붙이지 않고 "받음"만 남김
    const r = await CORE.savePart(rpc, head, null, null);
    if (!r.error) return json(200, { status: "nochange", ...at });
    if (r.error.code !== "stale") { await fail(admin, "db", nameOf(at) + " 저장 실패(" + (r.error.code || "") + ")", at); return json(200, { status: "fail", code: "db" }); }
  }
  P.ledger = CORE.stampLedger(P.ledger, old && old.ledger, new Date(now).toISOString());
  const { data: put, error, sent } = await CORE.savePart(rpc, head, P, old && old.parts);
  if (error) { await fail(admin, "db", nameOf(at) + " 저장 실패(" + (error.code || "") + ")", at); return json(200, { status: "fail", code: "db" }); }
  return json(200, { status: put && put.changed ? "ok" : "nochange", ym: part.ym, bld: part.bld, ledger: P.ledger.length, sent, kb: Math.round(raw.length / 1024) });
});
