// 서버 함수 chat-ai — 업무 채팅 AI 보조 · 번역 · 하루 끝 정리(대표 결정 294 = 라, 2026-12-18)
//   설계: docs/업무채팅-웹푸시-설계메모.md 4-4 · 4-6장. 순수 부분(프롬프트 · 스키마 · 결과 검사) = _shared/chat-ai-core.js(node 시험 tools/qa/chat-ai-test.js)
//   act:
//     parse     { branch, msgId, text, bld? }  → { ok, src:"ai", kind(deliv · defect · lost · hand · none — js/chatparse.js와 같은 코드), room, rid, items, item, qty, how, urgent, lang, ko, en }
//     translate { branch, msgId, text, to }    → { ok, src:"ai", to, lang, text }
//     day       { branch, date, msgs:[{id, at, dept, text, made}] } → { ok, src:"ai", summary, handover, missed, arch }  (할 일을 만들지 않음 — 부서장 [할 일로 보내기]용)
//   실패는 HTTP 200 + { ok:false, code } — 채팅은 AI와 상관없이 돈다(5초 넘음 = timeout, 키 없음 = off, 하루 상한 = limit).
//   부르는 사람: ① 로그인한 개인 계정(profiles에 있는 활성 계정, 같은 지점) ② service_role(0074 트리거 · 하루 끝 pg_cron). 공용 PIN 계정은 막음.
//   키: 함수 비밀 ANTHROPIC_API_KEY(값을 읽어 기록 · 응답에 넣지 않음). 모델 · 상한 · 노력 = 함수 환경값 한 곳:
//     CHAT_AI_MODEL(기본 claude-sonnet-5-5 — 2026-12-18 대표 "소넷으로 설정하면 될까 ?", Ops 10기 전달) · CHAT_AI_DAILY(기본 2000) · CHAT_AI_EFFORT(기본 low, 하루 끝은 CHAT_AI_DAY_EFFORT 기본 medium)
//   기록: 호출마다 글 id · act · 토큰 수만(본문 · 번역 · 손님 정보 없음). 개인 계정 = audit_note, service_role = 함수 로그 한 줄.
//   배포: verify_jwt 켬. 묶음 = chat-ai/index.ts + _shared/common.ts · chat-ai-core.js · desk.js(저장소에 없음 — 묶음 도구가 js/desk.js에서 사전 부분만 잘라 만듦: node tools/deploy/chat-ai-bundle.js)
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";
import { adminClient, cors, json } from "../_shared/common.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

await import("../_shared/desk.js");
await import("../_shared/chat-ai-core.js");
try { await import("../_shared/chatdict.js"); } catch { /* 세션 B의 사전 사본이 아직 없으면 OPS.Desk만으로 */ }
const OPS = (globalThis as any).OPS;
const CORE = OPS.ChatAiCore;
// 품목 사전 = 불출 화면과 같은 목록(OPS.Desk.ITEMS · TASKS, 설정 한 곳) + 품목 다른 말(js/chatparse.js 사전의 서버 사본 _shared/chatdict.js)
const DICT = { items: CORE.withAlias(OPS.Desk.ITEMS.concat(OPS.Desk.TASKS), OPS.ChatDict && OPS.ChatDict.items), methods: OPS.Desk.METHODS };

const env = (k: string, d = "") => Deno.env.get(k) || d;
const MODEL = () => env("CHAT_AI_MODEL", "claude-sonnet-5-5");
const DAILY = () => Math.max(0, parseInt(env("CHAT_AI_DAILY", "2000"), 10) || 0);
const EFFORT = (day: boolean) => {
  const v = day ? env("CHAT_AI_DAY_EFFORT", "medium") : env("CHAT_AI_EFFORT", "low");
  return ["low", "medium", "high", "xhigh", "max"].includes(v) ? v : (day ? "medium" : "low");
};
const LIVE_MS = 5000, DAY_MS = 120000;

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// 하루 상한: DB 함수 chat_ai_take(0074, B)가 있으면 그것으로, 없으면 이 함수 인스턴스 안에서만 셈(여러 인스턴스면 상한보다 더 갈 수 있음 — 응답 lim:"mem")
const mem = { day: "", n: 0 };
async function take(admin: any, branch: string): Promise<{ ok: boolean; mode: string }> {
  const lim = DAILY();
  if (lim === 0) return { ok: false, mode: "zero" };
  const { data, error } = await admin.rpc("chat_ai_take", { p_branch: branch, p_limit: lim });
  if (!error && data && typeof data === "object") return { ok: !!data.ok, mode: "db" };
  const d = kstDay();
  if (mem.day !== d) { mem.day = d; mem.n = 0; }
  if (mem.n >= lim) return { ok: false, mode: "mem" };
  mem.n++;
  return { ok: true, mode: "mem" };
}

// 객실 목록(호수 → 객실 id). 10분 기억
let roomCache: { at: number; idx: Record<string, string[]> } | null = null;
async function rooms(admin: any, user: any): Promise<Record<string, string[]>> {
  if (roomCache && Date.now() - roomCache.at < 600e3) return roomCache.idx;
  let rs: unknown = null;
  if (user) {   // 개인 계정: 화면과 같은 읽기 권한으로
    const { data } = await user.from("ops_docs").select("data").eq("col", "property").eq("id", "main").maybeSingle();
    rs = data && data.data && data.data.rooms;
  }
  if (!rs) {    // service_role은 ops_docs를 직접 못 읽는다(설계상 함수로만) → DB 규칙 0064 함수의 객실 정보(prop.rooms)
    const { data } = await admin.rpc("gsheet_make_input", { p_date: kstDay() });
    rs = data && data.prop && data.prop.rooms;
  }
  const idx = CORE.roomIndex(rs || {});
  if (Object.keys(idx).length) roomCache = { at: Date.now(), idx };
  return idx;
}

async function note(user: any, b: any, u: { tin: number; tout: number }, model: string, ok: boolean) {
  const target = /^[A-Za-z0-9:_-]{1,60}$/.test(b.msgId || "") && !/[0-9]{7,}/.test(b.msgId) ? b.msgId : undefined;
  const p: Record<string, unknown> = { kind: "chat-ai:" + b.act + (ok ? "" : ":fail"), n: u.tin, rows: u.tout, fmt: model };
  if (target) p.target = target;
  if (user) { const { error } = await user.rpc("audit_note", { p_act: "chat-ai", p }); if (!error) return; }
  console.log(JSON.stringify({ fn: "chat-ai", act: b.act, msg: target || "", tin: u.tin, tout: u.tout, model, ok }));
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다." });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "로그인이 필요합니다." });
  let raw: unknown;
  try { raw = await req.json(); } catch { return json(400, { error: "요청 형식이 맞지 않습니다." }); }
  const b = CORE.checkBody(raw);
  if (b.err) return json(400, { error: "요청 형식이 맞지 않습니다(" + b.err + ")." });

  // 부르는 사람
  const admin = adminClient();
  let user: any = null;
  if (!same(token, env("SUPABASE_SERVICE_ROLE_KEY"))) {
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud.user) return json(401, { error: "로그인이 필요합니다." });
    const { data: pr } = await admin.from("profiles").select("branch_id, active").eq("user_id", ud.user.id).maybeSingle();
    if (!pr || !pr.active) return json(403, { error: "개인 계정만 쓸 수 있습니다.", code: "perm" });   // 공용 PIN 계정은 profiles에 없음
    if (pr.branch_id !== b.branch) return json(403, { error: "다른 지점입니다.", code: "perm" });
    user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  const rawKey = env("ANTHROPIC_API_KEY"), key = rawKey.trim();   // 붙여 넣다 들어간 줄바꿈 · 빈칸 제거
  if (!key) return json(200, { ok: false, code: "off" });
  const lim = await take(admin, b.branch);
  if (!lim.ok) return json(200, { ok: false, code: "limit" });

  // 요청 만들기
  let r: any, idx: Record<string, string[]> = {};
  if (b.act === "parse") { idx = await rooms(admin, user); r = CORE.parseRequest(b.text, DICT); }
  else if (b.act === "translate") r = CORE.translateRequest(b.text, b.to);
  else { idx = await rooms(admin, user); r = CORE.dayRequest(b.msgs, b.date); if (!r.n) return json(400, { error: "정리할 글이 없습니다." }); }

  const day = b.act === "day", model = MODEL();
  const left = day ? DAY_MS : LIVE_MS - (Date.now() - t0);
  if (left < 500) return json(200, { ok: false, code: "timeout" });
  const client = new Anthropic({ apiKey: key, maxRetries: day ? 1 : 0, timeout: left });
  let msg: any;
  try {
    msg = await client.beta.messages.create({
      model, max_tokens: r.maxTokens,
      system: r.system,
      messages: [{ role: "user", content: r.user }],
      output_config: { effort: EFFORT(day) as any, format: { type: "json_schema", schema: r.schema } },
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    } as any, { signal: AbortSignal.timeout(left) });
  } catch (e) {
    const code = e instanceof Anthropic.APIConnectionTimeoutError || (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError" ? "timeout"
      : e instanceof Anthropic.AuthenticationError ? "key"
      : e instanceof Anthropic.RateLimitError ? "rate"
      : e instanceof Anthropic.APIError ? "api" + ((e as any).status || "") : "err";
    console.error("chat-ai: 호출 실패 " + code);   // 종류만(글 없음)
    await note(user, b, { tin: 0, tout: 0 }, model, false);
    // 키 거절이면 값은 빼고 모양만 알려 준다(관리자가 비밀을 다시 넣을 때 참고): 키 종류(api · oauth 로그인 토큰 · admin) · 길이 · 앞뒤 빈칸이 있었는지
    return json(200, code === "key" ? { ok: false, code, keyShape: /^sk-ant-api/.test(key) ? "api" : /^sk-ant-oat/.test(key) ? "oauth" : /^sk-ant-admin/.test(key) ? "admin" : key.startsWith("sk-ant-") ? "other" : "bad", keyLen: key.length, keyTrimmed: rawKey !== key } : { ok: false, code });
  }
  const u = CORE.usage(msg);
  const got = CORE.readJson(msg);
  await note(user, b, u, model, !got.err);
  if (got.err) return json(200, { ok: false, code: got.err });
  const out = b.act === "parse" ? CORE.normParse(got.val, b.text, { items: DICT.items, methods: DICT.methods, rooms: idx, bld: b.bld })
    : b.act === "translate" ? CORE.normTranslate(got.val, b.to)
    : CORE.normDay(got.val, r, idx);
  return json(200, Object.assign(out, { msgId: b.msgId, model: msg.model || model, tok: u, ms: Date.now() - t0, lim: lim.mode }));
});
