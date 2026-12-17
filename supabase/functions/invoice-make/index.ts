// 서버 함수 invoice-make — 인보이스를 구글 원본 양식 그대로 만들어 돌려준다(대표 결정 251~256 · 260 = 가, 2026-12-17)
//   부르는 곳: OPS 화면(web/invoice.js) — 로그인한 직원의 토큰으로.
//   하는 일: ① 권한 = 결정 254(프론트 · 관리 · OWNER 개인 계정, 공용 PIN 막음) — 손님 정보 서버 함수 guest_get을 그 직원 토큰으로 불러 서버(0028 규칙)가 판정
//            ② 회사 계정 스크립트(tools/gsheet-push/Invoice.gs 웹 앱)에 값을 보내 원본 사본을 채우고 PDF · Word를 받아 그대로 돌려줌
//   손님 값(이름 · 예약번호 · 금액 등)은 이 함수의 기록(console)에 남기지 않는다. 발행 사실은 화면이 audit_note로 남긴다(결정 253).
//   비밀: INVOICE_GAS_URL(웹 앱 주소) · SYNC_CALL_SECRET(스크립트 SYNC_SECRET과 같은 값, 청소표 연동과 공유). 없으면 503 "off" → 화면은 예비(화면 인쇄)로.
//   배포: verify_jwt 켬(로그인한 직원만). 묶음 없음(공통 파일 _shared/common.ts만).
import { cors, json } from "../_shared/common.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const KEYS = ["GUEST", "BOOKING", "ACCOUNT", "COMPANY", "ADDRESS", "EMAIL", "ROOMNO", "ARRIVAL", "DEPARTURE", "CONTACT", "RES_NAME", "ROOM_TYPE", "ROOMS", "TOTAL"];
const ROOM_RE = /^[A-Za-z0-9_-]{1,40}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/, ID_RE = /^[A-Za-z0-9_-]{10,100}$/;

export function cleanValues(v: unknown): Record<string, string> {
  const o: Record<string, string> = {}, src = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  for (const k of KEYS) o[k] = String(src[k] ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").slice(0, 400);
  return o;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다." });
  const gas = Deno.env.get("INVOICE_GAS_URL"), secret = Deno.env.get("SYNC_CALL_SECRET");
  if (!gas || !secret) return json(503, { error: "원본 양식 연결이 아직 설정되지 않았습니다.", code: "off" });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "로그인이 필요합니다." });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(400, { error: "요청 형식이 맞지 않습니다." }); }
  const room = String(b.room || ""), date = String(b.date || "");
  if (!ROOM_RE.test(room) || !DATE_RE.test(date)) return json(400, { error: "객실 · 날짜가 맞지 않습니다." });

  // ① 권한: 손님 정보를 볼 수 있는 직원만(서버 규칙 0028이 판정 · 조회 기록도 남김)
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: ge } = await user.rpc("guest_get", { p_room: room, p_date: date });
  if (ge) return json(403, { error: ge.message && /[가-힣]/.test(ge.message) ? ge.message : "인보이스를 만들 권한이 없습니다.", code: "perm" });

  // ② 스크립트(웹 앱)에 보냄 — 같은 인보이스의 다른 형식은 만든 파일을 다시 내보냄
  const fmt = b.fmt === "docx" ? "docx" : "pdf";
  const fileId = b.fileId == null ? "" : String(b.fileId);
  if (fileId && !ID_RE.test(fileId)) return json(400, { error: "파일 번호가 맞지 않습니다." });
  const payload = fileId ? { secret, act: "export", fileId, fmt } : { secret, act: "make", v: cleanValues(b.v), fmt };
  let o: Record<string, unknown>;
  try {
    const r = await fetch(gas, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow" });
    o = JSON.parse(await r.text());
  } catch {
    console.error("invoice-make: 스크립트 응답 없음");
    return json(502, { error: "구글 원본 양식 서버가 답하지 않았습니다. 잠시 뒤 다시 눌러 주세요.", code: "gas" });
  }
  if (!o || o.ok !== true) {
    const code = String((o && o.code) || "err").slice(0, 20);
    console.error("invoice-make: 스크립트 거절 " + code);   // 종류만(값 없음)
    const why: Record<string, string> = { setup: "원본 양식이 아직 준비되지 않았습니다(관리자: invSetup).", auth: "원본 양식 연결 비밀이 맞지 않습니다(관리자).", notmine: "이 파일은 OPS가 만든 인보이스가 아닙니다." };
    return json(502, { error: why[code] || "원본 양식으로 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.", code });
  }
  return json(200, { fileId: o.fileId, name: o.name, mime: o.mime, b64: o.b64 });
});
