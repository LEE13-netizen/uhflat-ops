// 서버 함수 push-send — 웹 푸시 보내기(DB 규칙 0035 · 설계 docs/업무채팅-웹푸시-설계메모.md 8장)
//   act "key"  (로그인한 직원) → 화면이 구독할 때 쓸 VAPID 공개 키. 키가 아직 없으면 여기서 만들어 Vault 'push_vapid'에 넣는다(키가 채팅 · 저장소에 안 나옴)
//   act "test" (로그인한 직원) → 그 직원의 켜진 기기 모두에 "알림 시험" 1건
//   act "send" (서버만 — service_role 키, 또는 채팅 DB 규칙 0075 트리거의 x-ops-secret 머리, Authorization 없음) → uids의 켜진 기기에 1건씩
//   기록: push_log(누구 · 기기 · 종류 · 제목 80자 · 결과 · 연 시각). 알림 본문 · 구독 주소 · 키는 기록(console)에 남기지 않는다.
//   비밀(선택): VAPID_PRIVATE_JWK(JSON) — 있으면 Vault보다 먼저. VAPID_SUBJECT — 없으면 운영 사이트 주소.
//   배포: verify_jwt 끔 — 함수가 직접 확인한다(send = service_role 키 또는 x-ops-secret, key · test = 로그인 토큰을 auth.getUser로 확인).
//     DB 트리거(pg_net)는 Authorization 머리 없이 x-ops-secret만 보내므로, verify_jwt를 켜면 게이트웨이가 401로 막는다(시험 DB 확인 12/18).
import { adminClient, json, cors, BRANCH } from "../_shared/common.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
await import("../_shared/webpush.js");
const WP = (globalThis as any).OPS.WebPush;

const SUBJECT = Deno.env.get("VAPID_SUBJECT") || "https://lee13-netizen.github.io/uhflat-ops/";
const KIND_RE = /^[a-z][a-z0-9_]{0,19}$/, REF_RE = /^[A-Za-z0-9_:.-]{1,60}$/, URL_RE = /^(\?[A-Za-z0-9_=&.-]{1,120})?$/;   // URL = 누르면 열 주소의 ?… 부분(# 은 부서 고르기에 쓰여 쓰지 않음 — sw.js)
const clip = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n);

// 비밀 비교: 길이가 같으면 끝까지 다 비교(앞 글자부터 맞는 만큼 빨리 끝나지 않게 — 시간으로 비밀을 짐작하지 못하게)
function sameStr(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (!y.length || x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
// 채팅 트리거(0075)가 부를 이 함수의 주소를 DB에 알림 — 사람이 주소를 넣지 않게. 서버 인스턴스마다 처음 1번, 이미 있으면 DB가 그대로 둠. 0075 전에는 함수가 없어 조용히 넘어감
let cfgDone = false;
async function cfgInit(admin: any) {
  if (cfgDone) return; cfgDone = true;
  try { await admin.rpc("chat_cfg_init", { p_url: Deno.env.get("SUPABASE_URL") }); } catch { /* 0075 전 */ }
}

let keyCache: { jwk: any; pub: string } | null = null;
async function vapid(admin: any) {
  if (keyCache) return keyCache;
  const env = Deno.env.get("VAPID_PRIVATE_JWK");
  if (env) { const jwk = JSON.parse(env); keyCache = { jwk, pub: WP.pubOfJwk(jwk) }; return keyCache; }
  let { data, error } = await admin.rpc("push_vapid_get");
  if (error) throw new Error("vault_read");
  if (!data) {
    const k = await WP.vapidKeys();
    const r = await admin.rpc("push_vapid_init", { p_secret: JSON.stringify({ jwk: k.jwk, pub: k.pub }) });
    if (r.error) throw new Error("vault_init");
    data = r.data;   // 동시에 만들었으면 먼저 들어간 키
  }
  const o = JSON.parse(data); keyCache = { jwk: o.jwk, pub: o.pub }; return keyCache;
}

async function deliver(admin: any, branch: string, uids: string[], msg: { kind: string; ref: string | null; title: string; body: string; url: string; tag: string; urgent: boolean }) {
  const { data: subs, error } = await admin.rpc("push_targets", { p_branch: branch, p_uids: uids });
  if (error) throw new Error("targets");
  const k = await vapid(admin);
  const out = { sent: 0, gone: 0, fail: 0, devices: (subs || []).length };
  await Promise.all((subs || []).map(async (s: any) => {
    const { data: lid } = await admin.rpc("push_log_start", { p_branch: branch, p_uid: s.uid, p_sub: s.id, p_kind: msg.kind, p_ref: msg.ref, p_title: msg.title });
    const r = await WP.send(s, { t: msg.title, b: msg.body, u: msg.url, g: msg.tag, l: lid }, { jwk: k.jwk, subject: SUBJECT, urgent: msg.urgent, topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32), ttl: msg.urgent ? 3600 : 6 * 3600 });
    await admin.rpc("push_log_done", { p_id: lid, p_status: r.status, p_http: r.http || null });
    (out as any)[r.status]++;
  }));
  console.log(`push-send ${msg.kind}: 기기 ${out.devices} · 보냄 ${out.sent} · 끔 ${out.gone} · 실패 ${out.fail}`);   // 숫자만
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다." });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(400, { error: "요청 형식이 맞지 않습니다." }); }
  const admin = adminClient();
  try {
    if (b.act === "send") {
      // 서버만: ① service_role 키 또는 ② DB 트리거(채팅 0075, pg_net)가 보내는 x-ops-secret — Vault 'chat_fn_secret'과 같은지 DB 함수 chat_fn_secret_ok가 판정(사람이 키를 옮기지 않음, 「업무 채팅 B」와 맞춘 약속)
      let ok = !!token && sameStr(token, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "");
      const sec = req.headers.get("x-ops-secret");
      if (!ok && sec && sec.length >= 16 && sec.length <= 200) { const r = await admin.rpc("chat_fn_secret_ok", { p: sec }); ok = !r.error && r.data === true; }
      if (!ok) return json(403, { error: "서버만 부를 수 있습니다." });
      await cfgInit(admin);   // 확인을 통과한 요청만 DB를 한 번 더 부름(익명 요청이 DB 호출을 늘리지 못하게)
      const uids = Array.isArray(b.uids) ? (b.uids as unknown[]).map(String).filter(x => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200) : [];
      const kind = String(b.kind || ""), ref = b.ref == null ? null : String(b.ref), url = String(b.url || "");
      if (!uids.length || !KIND_RE.test(kind) || (ref && !REF_RE.test(ref)) || !URL_RE.test(url)) return json(400, { error: "보낼 내용이 맞지 않습니다." });
      const out = await deliver(admin, String(b.branch || BRANCH), uids, { kind, ref, title: clip(b.title, 80), body: clip(b.body, 160), url, tag: clip(b.tag || kind + (ref ? "_" + ref : ""), 60), urgent: !!b.urgent });
      return json(200, out);
    }
    // 아래는 로그인한 직원
    if (!token) return json(401, { error: "로그인이 필요합니다." });
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: u, error: ue } = await user.auth.getUser(token);
    if (ue || !u?.user) return json(401, { error: "로그인이 필요합니다." });
    await cfgInit(admin);
    if (b.act === "key") return json(200, { pub: (await vapid(admin)).pub });
    if (b.act === "test") {
      const { data: pr } = await admin.from("profiles").select("branch_id").eq("user_id", u.user.id).eq("active", true).maybeSingle();
      if (!pr) return json(403, { error: "개인 계정으로 들어와 주십시오.", code: "perm" });
      const out = await deliver(admin, pr.branch_id, [u.user.id], { kind: "test", ref: null, title: "UHC OPS 알림 시험", body: "이 기기로 업무 알림이 옵니다. 누르면 OPS가 열립니다.", url: "", tag: "test", urgent: false });
      return json(200, out);
    }
    return json(400, { error: "알 수 없는 요청입니다." });
  } catch (e) {
    console.error("push-send: " + String((e as Error).message || e).slice(0, 30));
    return json(500, { error: "알림을 보내지 못했습니다. 잠시 뒤 다시 눌러 주세요." });
  }
});
