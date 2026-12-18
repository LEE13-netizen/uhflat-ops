// 서버 함수 chat-ai — 업무 채팅 AI 보조 · 번역 · 하루 끝 정리(대표 결정 294 = 라, 2026-12-18)
//   설계: docs/업무채팅-웹푸시-설계메모.md 4-4 · 4-6장. 순수 부분(프롬프트 · 스키마 · 결과 검사) = _shared/chat-ai-core.js(node 시험 tools/qa/chat-ai-test.js)
//   act:
//     parse     { branch, msgId, text, bld? }  → { ok, src:"ai", kind(deliv · defect · lost · hand · none — js/chatparse.js와 같은 코드), room, rid, items, item, qty, how, urgent, lang, ko, en }
//     translate { branch, msgId, text, to }    → { ok, src:"ai", to, lang, text }
//     day       { branch, date, msgs:[{id, at, dept, text, made}] } 또는 0078 pg_cron { branch, day, shift, from, to }(서버가 그 사이 글을 읽고 chat_day에 upsert)
//               → { ok, src:"ai", summary, handover, missed, arch }  (할 일을 만들지 않음 — 부서장 [할 일로 보내기]용)
//   실패는 HTTP 200 + { ok:false, code } — 채팅은 AI와 상관없이 돈다(5초 넘음 = timeout, 키 없음 = off, 하루 상한 = limit, 인사 · 짧은 답 = skip).
//   AI가 확신하지 못하면 결과에 need:"check"(「확인 필요」).
//   부르는 사람: ① 0075 트리거(머리글 x-ops-secret = Vault chat_fn_secret — chat_fn_secret_ok로 확인, parse 결과를 그 글의 lang · tr · parse에 씀)
//                ② service_role 키 ③ 로그인한 개인 계정(profiles 활성, 같은 지점). 공용 PIN 계정은 막음.
//   키: 함수 비밀 ANTHROPIC_API_KEY(값을 읽어 기록 · 응답에 넣지 않음). 모델 · 상한 · 노력 = 함수 환경값 한 곳:
//     CHAT_AI_PER_MIN · CHAT_AI_PER_HOUR(사람당 분 · 시간 호출, 기본 20 · 200)
//     CHAT_AI_MODEL(기본 claude-sonnet-5-5 — 2026-12-18 대표 "소넷으로 설정하면 될까 ?", Ops 10기 전달) · CHAT_AI_DAILY(기본 2000) · CHAT_AI_EFFORT(기본 low, 하루 끝은 CHAT_AI_DAY_EFFORT 기본 medium)
//   기록: 호출마다 DB 규칙 0075 chat_ai_log(글 번호 · act · 모델 · 토큰 · 성공 · 실패 종류, 본문 없음). 하루 상한 = chat_ai_today.
//   배포: verify_jwt 끔(트리거는 Authorization 없이 x-ops-secret만 보냄 — 함수가 직접 확인). 묶음 = chat-ai/index.ts + _shared/common.ts · chat-ai-core.js · desk.js(저장소에 없음 — 묶음 도구가 js/desk.js에서 사전 부분만 잘라 만듦: node tools/deploy/chat-ai-bundle.js)
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";
import { adminClient, cors, json } from "../_shared/common.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

await import("../_shared/desk.js");
await import("../_shared/chat-ai-core.js");
try { await import("../_shared/chatparse.js"); } catch { /* 세션 B의 규칙 사본(PR #562)이 아직 없으면 OPS.Desk만으로 */ }
const OPS = (globalThis as any).OPS;
const CORE = OPS.ChatAiCore;
// 품목 사전 = 불출 화면과 같은 목록(OPS.Desk.ITEMS · TASKS, 설정 한 곳) + 품목 다른 말(js/chatparse.js DICT의 서버 사본 _shared/chatparse.js)
const DICT = { items: CORE.withAlias(OPS.Desk.ITEMS.concat(OPS.Desk.TASKS), OPS.ChatParse && OPS.ChatParse.DICT && OPS.ChatParse.DICT.items), methods: OPS.Desk.METHODS };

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

// 하루 상한: DB 규칙 0075 chat_ai_today(오늘 호출 수, service_role만)로 센다. 함수가 없거나 실패하면 이 인스턴스 메모리로(응답 lim:"mem" — 여러 인스턴스면 넘을 수 있음)
const mem = { day: "", n: 0 };
async function take(admin: any, branch: string): Promise<{ ok: boolean; mode: string }> {
  const lim = DAILY();
  if (lim === 0) return { ok: false, mode: "zero" };
  const { data, error } = await admin.rpc("chat_ai_today", { p_branch: branch });
  if (!error && data && typeof data === "object" && Number.isFinite(+data.n)) return { ok: +data.n < lim, mode: "db" };
  const d = kstDay();
  if (mem.day !== d) { mem.day = d; mem.n = 0; }
  if (mem.n >= lim) return { ok: false, mode: "mem" };
  mem.n++;
  return { ok: true, mode: "mem" };
}

// 사람이 더한 추가 사전(0078 public.chat_dict). 지점마다 5분 기억 — 못 읽으면 기본 사전만
const dictCache = new Map<string, { at: number; d: any }>();
async function dictFor(admin: any, branch: string) {
  const c = dictCache.get(branch);
  if (c && Date.now() - c.at < 300e3) return c.d;
  const { data, error } = await admin.from("chat_dict").select("phrase, kind, item").eq("branch_id", branch).is("removed_at", null).limit(500);
  const m = CORE.mergeExtra(DICT.items, error ? [] : data);
  const d = { items: m.items, methods: DICT.methods, hints: m.hints, chat: m.chat };
  dictCache.set(branch, { at: Date.now(), d });
  return d;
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

// 호출 기록(본문 없음): DB 규칙 0075 chat_ai_log(지점 · 글 번호 · act · 모델 · 토큰 · 성공 · 실패 종류). 못 남기면 함수 로그 한 줄
const ACT_LOG: Record<string, string> = { parse: "parse", translate: "tr", day: "day" };
async function logCall(admin: any, b: any, u: { tin: number; tout: number }, model: string, ok: boolean, code: string | null, who?: string | null) {
  const msg = /^[0-9]{1,18}$/.test(String(b.msgId || "")) ? Number(b.msgId) : null;
  const args: Record<string, unknown> = { p_branch: b.branch, p_msg: msg, p_act: ACT_LOG[b.act], p_model: model, p_in: u.tin, p_out: u.tout, p_ok: ok, p_code: code };
  const id = who || b.uid;
  let { error } = await admin.rpc("chat_ai_log", id ? Object.assign({ p_uid: id }, args) : args);
  if (error && id) ({ error } = await admin.rpc("chat_ai_log", args));   // p_uid 칸이 아직 없는 0075면 없이 다시
  if (error) console.log(JSON.stringify({ fn: "chat-ai", act: b.act, msg, tin: u.tin, tout: u.tout, model, ok, code, log: "fail" }));
}

// 트리거(0075 chat_out)로 불린 parse의 결과를 그 글에 쓴다: lang · tr은 늘, parse는 비어 있을 때만(규칙 결과 · 사람 고침 'edit'을 덮지 않음)
async function writeBack(admin: any, b: any, out: any) {
  if (!/^[0-9]{1,18}$/.test(String(b.msgId || ""))) return "noid";
  const id = Number(b.msgId);
  const tr = { ko: out.ko || "", en: out.en || "" };
  const { error: e1 } = await admin.from("chat_msgs").update({ lang: out.lang || null, tr }).eq("id", id).eq("branch_id", b.branch);
  const parse = { kind: out.kind, room: out.room || undefined, rid: out.rid || undefined, items: out.items, how: out.how || undefined, urgent: out.urgent || undefined, need: out.need || undefined };
  const { error: e2 } = await admin.from("chat_msgs").update({ parse, parse_src: "ai" }).eq("id", id).eq("branch_id", b.branch).is("parse", null);
  return e1 || e2 ? "dberr" : "ok";
}

// 같은 지점에서 같은 글자로 이미 번역된 글이 있으면 그 번역(tr)을 이 글에 복사한다(AI 호출 없음). 최근 90일 안에서 하나
async function reuseTr(admin: any, b: any) {
  if (!/^[0-9]{1,18}$/.test(String(b.msgId || ""))) return "noid";
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const { data } = await admin.from("chat_msgs").select("tr, lang").eq("branch_id", b.branch).eq("body", b.text).not("tr", "is", null)
    .gte("at", since).neq("id", Number(b.msgId)).order("id", { ascending: false }).limit(1).maybeSingle();
  if (!data || !data.tr) return "none";
  const { error } = await admin.from("chat_msgs").update({ tr: data.tr, lang: data.lang || null }).eq("id", Number(b.msgId)).eq("branch_id", b.branch).is("tr", null);
  return error ? "dberr" : "ok";
}

// 인사 번역만 저장(parse는 건드리지 않음, tr이 비어 있을 때만)
async function writeTr(admin: any, b: any, out: any) {
  if (!/^[0-9]{1,18}$/.test(String(b.msgId || ""))) return "noid";
  const { error } = await admin.from("chat_msgs").update({ lang: out.lang || null, tr: { ko: out.ko || "", en: out.en || "" } })
    .eq("id", Number(b.msgId)).eq("branch_id", b.branch).is("tr", null);
  return error ? "dberr" : "ok";
}

// 사람당 호출 제한: CHAT_AI_PER_MIN(기본 20) · CHAT_AI_PER_HOUR(기본 200). DB 함수 chat_ai_rate(p_uid)가 있으면 그것(0075 호출 기록 기준, 세션 B),
//   없으면 이 인스턴스 메모리(여러 인스턴스면 느슨함 — 한계)
const PER_MIN = () => Math.max(1, parseInt(env("CHAT_AI_PER_MIN", "20"), 10) || 20);
const PER_HOUR = () => Math.max(1, parseInt(env("CHAT_AI_PER_HOUR", "200"), 10) || 200);
const rmem = new Map<string, number[]>();
async function rateOk(admin: any, who: string): Promise<boolean> {
  const { data, error } = await admin.rpc("chat_ai_rate", { p_uid: who });
  if (!error && data && typeof data === "object" && Number.isFinite(+data.m)) return +data.m < PER_MIN() && +data.h < PER_HOUR();
  const now = Date.now(), list = (rmem.get(who) || []).filter(t => now - t < 3600e3);
  if (list.filter(t => now - t < 60e3).length >= PER_MIN() || list.length >= PER_HOUR()) { rmem.set(who, list); return false; }
  list.push(now); rmem.set(who, list);
  if (rmem.size > 5000) rmem.clear();
  return true;
}
async function msgUid(admin: any, b: any): Promise<string | null> {
  if (!/^[0-9]{1,18}$/.test(String(b.msgId || ""))) return null;
  const { data } = await admin.from("chat_msgs").select("uid").eq("id", Number(b.msgId)).eq("branch_id", b.branch).maybeSingle();
  return data && data.uid ? String(data.uid) : null;
}

// 하루 끝 정리 결과를 chat_day에 씀(0078 pg_cron 경로만). out = null이면 status fail("오늘 정리 못 함")
async function putDay(admin: any, b: any, out: any) {
  if (!b.shift) return;
  const row = out ? CORE.dayRow(out, b) : { branch_id: b.branch, day: b.date, shift: b.shift, status: "fail" };
  const { error } = await admin.from("chat_day").upsert(Object.assign(row, { at: new Date().toISOString() }), { onConflict: "branch_id,day,shift" });
  if (error) console.error("chat-ai: chat_day 쓰기 실패 " + (error.code || ""));
}

// 0075가 함수 주소를 알게 한다(처음 한 번, 이미 있으면 그대로)
let cfgDone = false;
async function cfgInit(admin: any) {
  if (cfgDone) return;
  const { error } = await admin.rpc("chat_cfg_init", { p_url: env("SUPABASE_URL") });
  if (!error) cfgDone = true;
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다." });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const secretHdr = req.headers.get("x-ops-secret") || "";
  if (!token && !secretHdr) return json(401, { error: "로그인이 필요합니다." });
  let raw: unknown;
  try { raw = await req.json(); } catch { return json(400, { error: "요청 형식이 맞지 않습니다." }); }
  const b = CORE.checkBody(raw);
  if (b.err) return json(400, { error: "요청 형식이 맞지 않습니다(" + b.err + ")." });

  // 부르는 사람: ① 0075 트리거(x-ops-secret = Vault chat_fn_secret, 결과를 글에 씀) ② service_role 키 ③ 로그인한 개인 계정
  const admin = adminClient();
  await cfgInit(admin);
  let user: any = null, viaTrigger = false, uid: string | null = null;
  if (secretHdr) {
    const { data: okSecret } = await admin.rpc("chat_fn_secret_ok", { p: secretHdr });
    if (okSecret !== true) return json(401, { error: "호출 비밀이 맞지 않습니다." });
    viaTrigger = true;
  } else if (!same(token, env("SUPABASE_SERVICE_ROLE_KEY"))) {
    const { data: ud, error: ue } = await admin.auth.getUser(token);
    if (ue || !ud.user) return json(401, { error: "로그인이 필요합니다." });
    const { data: pr } = await admin.from("profiles").select("branch_id, active, pending, delete_at").eq("user_id", ud.user.id).maybeSingle();
    // 승인된 활성 개인 계정만: 공용 PIN 계정은 profiles에 없음 · 가입만 하고 승인 전(pending) · 비활성 · 삭제 예정은 거절
    if (!pr || !pr.active || pr.pending || pr.delete_at) return json(403, { error: "승인된 개인 계정만 쓸 수 있습니다.", code: "perm" });
    uid = ud.user.id;
    if (b.act === "day") return json(403, { error: "하루 끝 정리는 서버만 부릅니다.", code: "perm" });   // 보안 점검 B1: 사람 토큰은 day 못 부름
    if (pr.branch_id !== b.branch) return json(403, { error: "다른 지점입니다.", code: "perm" });
    user = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  // 하루 끝(0078 pg_cron, 8초 안에 끝나지 않음)은 바로 202로 답하고 뒤에서 처리(결과는 chat_day에)
  const work = handle(b, admin, user, viaTrigger, t0, uid);
  if (b.act === "day" && b.shift && (viaTrigger || !user)) {
    const ER = (globalThis as any).EdgeRuntime;
    if (ER && ER.waitUntil) { ER.waitUntil(work.catch(() => putDay(admin, b, null))); return json(202, { ok: true, queued: true }); }
  }
  return await work;
});

async function handle(b: any, admin: any, user: any, viaTrigger: boolean, t0: number, uid: string | null): Promise<Response> {
  // 인사 · 짧은 답은 AI로 보내지 않는다(외국어여도). 트리거 경로의 외국어 인사는 같은 글자의 저장된 번역이 있으면 그것을 씀
  //   처음 보는 외국어 인사는 처음 한 번만 AI로 번역해 저장(대표 결정 300 = 가) — 해석(parse)은 쓰지 않음(인사는 「확인 필요」가 아님)
  let trOnly = false;
  const dict = await dictFor(admin, b.branch);
  if (b.act !== "day" && CORE.skipReason(b.text, b.rule, dict.chat) === "chat") {
    const foreign = viaTrigger && !/[가-힣]/.test(b.text) && /\p{L}/u.test(b.text);
    const reused = foreign ? await reuseTr(admin, b) : undefined;
    if (!foreign || reused === "ok" || reused === "noid") return json(200, Object.assign({ ok: false, code: "skip" }, reused ? { reused } : {}));
    trOnly = true;
  }

  const rawKey = env("ANTHROPIC_API_KEY"), key = rawKey.trim();   // 붙여 넣다 들어간 줄바꿈 · 빈칸 제거
  if (!key) { if (b.act === "day") await putDay(admin, b, null); return json(200, { ok: false, code: "off" }); }
  const lim = await take(admin, b.branch);
  if (!lim.ok) { await logCall(admin, b, { tin: 0, tout: 0 }, MODEL(), false, "limit"); if (b.act === "day") await putDay(admin, b, null); return json(200, { ok: false, code: "limit" }); }
  // 사람당 호출 제한(보안 점검, 2026-12-18 Ops 10기): 글쓴이(로그인 직원 · 트리거면 그 글의 uid) 기준 분당 · 시간당
  if (b.act !== "day") {
    const who = uid || (viaTrigger ? await msgUid(admin, b) : null);
    if (who && !(await rateOk(admin, who))) { await logCall(admin, b, { tin: 0, tout: 0 }, MODEL(), false, "rate_user", who); return json(200, { ok: false, code: "rate_user" }); }
    b.uid = who;
  }

  // 요청 만들기
  let r: any, idx: Record<string, string[]> = {};
  if (b.act === "parse") { idx = await rooms(admin, user); r = CORE.parseRequest(b.text, dict); }
  else if (b.act === "translate") r = CORE.translateRequest(b.text, b.to);
  else {
    idx = await rooms(admin, user);
    let msgs = b.msgs;
    if (!msgs) {   // 0078 pg_cron 모양: 그 근무 시간의 사람 글을 읽음(트리거 · service_role만)
      const { data: rows, error: re } = await admin.from("chat_msgs").select("id, at, dept, body, parse").eq("branch_id", b.branch).eq("kind", "user")
        .is("deleted_at", null).gte("at", b.from).lt("at", b.to).order("id").limit(600);
      if (re) { await putDay(admin, b, null); return json(200, { ok: false, code: "dberr" }); }
      msgs = CORE.rowsToMsgs(rows);
    }
    r = CORE.dayRequest(msgs, b.date);
    if (!r.n) {   // 인사뿐이거나 글 없음 — AI 부르지 않음
      if (b.shift) await putDay(admin, b, { summary: "", missed: [], handover: [] });
      return json(200, { ok: true, src: "ai", summary: "", handover: [], missed: [], arch: [], n: 0 });
    }
  }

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
    await logCall(admin, b, { tin: 0, tout: 0 }, model, false, code);
    if (day) await putDay(admin, b, null);
    // 키 거절이면 값은 빼고 모양만 서버 로그에(관리자가 비밀을 다시 넣을 때 참고, 응답에는 넣지 않음 — 보안 점검 H1): 키 종류 · 길이 · 앞뒤 빈칸
    if (code === "key") console.error("chat-ai: 키 모양 " + JSON.stringify({ kind: /^sk-ant-api/.test(key) ? "api" : /^sk-ant-oat/.test(key) ? "oauth" : /^sk-ant-admin/.test(key) ? "admin" : key.startsWith("sk-ant-") ? "other" : "bad", len: key.length, trimmed: rawKey !== key }));
    return json(200, { ok: false, code });
  }
  const u = CORE.usage(msg);
  const got = CORE.readJson(msg);
  await logCall(admin, b, u, model, !got.err, got.err || null);
  if (got.err) { if (day) await putDay(admin, b, null); return json(200, { ok: false, code: got.err }); }
  const out = b.act === "parse" ? CORE.normParse(got.val, b.text, { items: dict.items, methods: dict.methods, rooms: idx, bld: b.bld })
    : b.act === "translate" ? CORE.normTranslate(got.val, b.to)
    : CORE.normDay(got.val, r, idx);
  if (day) await putDay(admin, b, out);
  const wrote = viaTrigger && b.act === "parse" ? (trOnly ? await writeTr(admin, b, out) : await writeBack(admin, b, out)) : undefined;
  if (trOnly) return json(200, { ok: false, code: "skip", translated: true, lang: out.lang, ko: out.ko, en: out.en, model: msg.model || model, tok: u, wrote });
  return json(200, Object.assign(out, { msgId: b.msgId, model: msg.model || model, tok: u, ms: Date.now() - t0, lim: lim.mode }, wrote ? { wrote } : {}));
}
