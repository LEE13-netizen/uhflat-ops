// PAPA 밴 예약 연동(결정 545 · 548 · 551, DB 규칙 0109) — 서버 함수. 설계: docs/PAPA-연동-545-설계메모.md 4 · 5장
//   회사 계정 Apps Script(tools/gsheet-push/Code.gs papaTick_)만 부른다: 머리글 x-sync-secret = 함수 비밀 SYNC_CALL_SECRET(청소표 · 예약표 연동과 같은 값)
//   단계(본문 JSON step): put → { modified, head, rows } 서초 줄 전부(칸 순서 = papa-core HEAD) / same → 시트가 그대로(확인 시각만) / fail → { code } 스크립트 쪽 오류 종류
//   시트의 머리글이 하나라도 다르면 저장하지 않고 멈춤(header). 로그 · 오류 글에 시트 값을 넣지 않는다. 배포: verify_jwt 끔
import { adminClient, json, cors } from "../_shared/common.ts";
await import("../_shared/papa-core.js");
const CORE = (globalThis as any).OPS.PapaCore;
const BRANCH = Deno.env.get("OPS_BRANCH") || "SEOCHO", MAX_BODY = 1_500_000;

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다" });
  const secret = Deno.env.get("SYNC_CALL_SECRET") || "", given = req.headers.get("x-sync-secret") || "";
  if (!secret || !given || !same(given, secret)) return json(401, { error: "호출 비밀이 맞지 않습니다" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { error: "보낸 내용이 너무 큽니다" });
  let b: any;
  try { b = JSON.parse(raw || "{}"); } catch { return json(400, { error: "JSON이 아닙니다" }); }
  const admin = adminClient();
  const put = async (p: Record<string, unknown>) => { const { data, error } = await admin.rpc("papa_put", { p: { branch: BRANCH, ...p } }); return error ? null : data; };
  const stop = async (code: string) => { await put({ code }); return json(200, { status: "fail", code }); };
  if (b.step === "same") { const d = await put({ same: true }); return json(200, d ? { status: "nochange" } : { status: "fail", code: "db" }); }
  if (b.step === "fail") return await stop(CORE.CODES.includes(b.code) ? b.code : "script");
  if (b.step !== "put") return json(400, { error: "step = put · same · fail" });
  if (!CORE.headOk(b.head)) return await stop("header");
  if (!Array.isArray(b.rows) || b.rows.length > 3000 || !b.rows.every((r: unknown) => Array.isArray(r) && r.length <= CORE.HEAD.length)) return await stop("script");
  const rows = CORE.parse(b.rows, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));
  const mod = Number.isFinite(Date.parse(b.modified)) ? new Date(b.modified).toISOString() : null;
  const d = await put({ rows, modified: mod });
  if (!d) return json(200, { status: "fail", code: "db" });
  return json(200, { status: "ok", ...d });   // 건수만
});
