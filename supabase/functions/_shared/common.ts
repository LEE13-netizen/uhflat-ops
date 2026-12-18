// 서버 함수 공통: 응답, Supabase 클라이언트, PIN → 실제 비밀번호 변환, PIN 규칙, 감사 로그
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export const BRANCH = "SEOCHO";
export const EMAIL_DOMAIN = "staff.uhc.internal";
export const PEPPER_VERSION = 1;

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function anonClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// 요청을 보낸 사람(로그인 토큰) 확인
export async function caller(req: Request, admin: SupabaseClient) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

const peppers = new Map<number, string>();
async function pepper(admin: SupabaseClient, v: number): Promise<string> {
  if (peppers.has(v)) return peppers.get(v)!;
  const { data, error } = await admin.rpc("ops_pin_pepper", { p_version: v });
  if (error || !data) throw new Error("서버 비밀값을 읽지 못했습니다.");
  peppers.set(v, data as string);
  return data as string;
}

// 보안 점검 E2(2026-12-18): 요청 IP를 그대로 저장하지 않고 서버 비밀값(pepper)으로 감싼 짧은 표식만 쓴다(같은 IP인지 세는 용도).
//   IP 머리글 순서: cf-connecting-ip → x-real-ip → x-forwarded-for 첫 값. 머리글이 없으면 null(제한을 건너뜀).
//   한계: 앞단(Supabase 게이트웨이)이 이 머리글을 어떻게 채우는지 시험 배포에서 확인 전 — 공격자가 머리글을 바꿀 수 있으면 우회된다.
export function clientIp(req: Request): string | null {
  const h = (k: string) => (req.headers.get(k) || "").trim();
  const v = h("cf-connecting-ip") || h("x-real-ip") || h("x-forwarded-for").split(",")[0].trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(v) ? v : null;
}
export async function ipTag(admin: SupabaseClient, ip: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(await pepper(admin, PEPPER_VERSION)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("ip:" + ip)));
  return Array.from(sig.slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("");
}

// 실제 Supabase Auth 비밀번호 = base64(HMAC-SHA256(PEPPER, 사용자ID:PIN)). PIN 자체는 어디에도 저장하지 않는다.
export async function derivePassword(admin: SupabaseClient, userId: string, pin: string, v = PEPPER_VERSION): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(await pepper(admin, v)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(userId + ":" + pin));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

// 로그인 아이디: 보통 직원 이름(한글). 공백은 빼고, 영문은 소문자로 맞춘다. 같은 이름이 있으면 '홍길동2'처럼 구분
export const ID_RE = /^[가-힣a-z0-9._-]{2,20}$/;
export const normId = (v: unknown) => String(v ?? "").normalize("NFC").replace(/\s+/g, "").toLowerCase();

export const PIN_RE = /^\d{6}$/;
// 금지 PIN: 같은 숫자 6개, 오름·내림 연속
export function pinProblem(pin: string): string | null {
  if (!PIN_RE.test(pin)) return "PIN은 숫자 6자리입니다.";
  if (/^(\d)\1{5}$/.test(pin)) return "같은 숫자만 반복한 PIN은 쓸 수 없습니다.";
  const d = pin.split("").map(Number);
  const up = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
  const down = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
  if (up || down) return "연속된 숫자(123456 등)는 쓸 수 없습니다.";
  return null;
}
export function randomPin(): string {
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
    const p = String(n).padStart(6, "0");
    if (!pinProblem(p)) return p;
  }
}

export async function audit(admin: SupabaseClient, e: { actor_id?: string | null; action: string; target_type?: string; target_id?: string; before?: unknown; after?: unknown }) {
  await admin.from("audit_logs").insert({ branch_id: BRANCH, actor_id: e.actor_id ?? null, action: e.action, target_type: e.target_type ?? null, target_id: e.target_id ?? null, before: e.before ?? null, after: e.after ?? null });
}

// 잠금 단계: 누적 10회 → 15분, 15회 → 30분, 16회 이상 → 관리자 해제
export function lockFor(failed: number): { until: Date | null; admin: boolean } {
  if (failed >= 16) return { until: null, admin: true };
  if (failed === 15) return { until: new Date(Date.now() + 30 * 60000), admin: false };
  if (failed === 10) return { until: new Date(Date.now() + 15 * 60000), admin: false };
  return { until: null, admin: false };
}

// 0061 담당 동(대표 결정 200 · 259): 고를 수 있는 건물 id 목록.
//   service_role에는 ops_docs 표 SELECT 권한이 없다(설계상 함수로만, 0064와 같은 이유) → 표를 직접 읽으면 늘 빈 목록이 되어
//   가입 · 직원 창의 담당 동이 "다시 골라 주십시오"로 모두 거절됐다(2026-12-18 L2 점검 [높음]). 그래서 0064 gsheet_make_input(service_role 실행)의
//   prop.buildings(id · name만, 손님 정보 없음)를 읽는다. 새 DB 규칙 없음. 읽기 실패는 "틀린 동"과 구분해 Error로 돌려준다.
export async function buildingIds(admin: SupabaseClient): Promise<string[] | Error> {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 한국 날짜(어느 날짜든 prop은 같음)
  const { data, error } = await admin.rpc("gsheet_make_input", { p_date: today });
  if (error) { console.error("buildingIds", error.code, error.message); return new Error("담당 동 목록을 읽지 못했습니다. 잠시 뒤 다시 눌러 주십시오."); }
  const bs = (data?.prop?.buildings || []) as { id?: unknown }[];
  return bs.map(x => String(x?.id ?? "")).filter(Boolean);
}
