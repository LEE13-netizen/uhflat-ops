// 서버 함수 chat-ai — 업무 채팅 AI 보조 · 번역 · 하루 끝 정리(대표 결정 294 = 라, 2026-12-18)
//   설계: docs/업무채팅-웹푸시-설계메모.md 4-4 · 4-6장. 순수 부분(프롬프트 · 스키마 · 결과 검사) = _shared/chat-ai-core.js(node 시험 tools/qa/chat-ai-test.js)
//   act:
//     parse     { branch, msgId, text, bld? }  → { ok, src:"ai", kind(deliv · defect · lost · hand · clean · stock · chat · none — js/chatparse.js와 같은 코드, clean이면 from · to · kinds · only), room, rid, items, item, qty, how, urgent, lang, ko, en }
//     translate { branch, msgId, text, to }    → { ok, src:"ai", to, lang, text }
//               { branch, to:"en", items:[{msgId, text}] } (576: 영어 화면에 보이는 글, 최대 10개) → { ok, src:"ai", list:[{msgId, en}] } — 저장된 본문과 같은 글만, 결과는 그 글의 tr.en에 씀(비어 있을 때만)
//     day       { branch, date, msgs:[{id, at, dept, text, made}] } 또는 0078 pg_cron { branch, day, shift, from, to }(서버가 그 사이 글을 읽고 chat_day에 upsert)
//               → { ok, src:"ai", summary, handover, missed, arch }  (할 일을 만들지 않음 — 부서장 [할 일로 보내기]용)
//   실패는 HTTP 200 + { ok:false, code } — 채팅은 AI와 상관없이 돈다(5초 넘음 = timeout, 키 없음 = off, 하루 상한 = limit, 사람당 = rate_user, 인사 · 짧은 답 = skip).
//   AI가 확신하지 못하면 결과에 need:"check"(「확인 필요」).
//   부르는 사람: ① 0075 트리거(머리글 x-ops-secret = Vault chat_fn_secret — chat_fn_secret_ok로 확인, parse 결과를 그 글의 lang · tr · parse에 씀)
//                ② service_role 키 ③ 로그인한 개인 계정(profiles 활성, 같은 지점). 공용 PIN 계정은 막음.
//   키: 함수 비밀 ANTHROPIC_API_KEY(값을 읽어 기록 · 응답에 넣지 않음). 모델 · 상한 · 노력 = 함수 환경값 한 곳:
//     CHAT_AI_BG_MS(트리거 호출 예산, 기본 15000) · CHAT_AI_THINK(on이면 Sonnet 5.5도 생각 켬, 기본 off)
//     CHAT_AI_MODEL(기본 claude-sonnet-5-5 — 2026-12-18 대표 "소넷으로 설정하면 될까 ?", Ops 10기 전달) · CHAT_AI_EFFORT(기본 low, 하루 끝은 CHAT_AI_DAY_EFFORT 기본 medium)
//   호출 수 · 기록: DB 규칙 0075 chat_ai_take(하루 지점 상한 · 사람당 1분 · 1시간, chat_cfg 한 곳 — 원자적) → chat_ai_done(모델 · 토큰 · 성공 · 실패 종류, 본문 없음).
//     take를 못 부르면 AI를 부르지 않음(code nolimit).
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
const EFFORT = (day: boolean) => {
  const v = day ? env("CHAT_AI_DAY_EFFORT", "medium") : env("CHAT_AI_EFFORT", "low");
  return ["low", "medium", "high", "xhigh", "max"].includes(v) ? v : (day ? "medium" : "low");
};
// 시간 예산: 직원 화면이 기다리는 호출 5초(설계 4-6) · 트리거 호출(0075 chat_out, 화면이 기다리지 않음)은 뒤에서 처리해 15초 · 하루 끝 120초
const LIVE_MS = 5000, BG_MS = Math.max(5000, parseInt(env("CHAT_AI_BG_MS", "15000"), 10) || 15000), DAY_MS = 120000;
// Sonnet 5.5는 생각을 끌 수 있다(thinking between_tools, effort high 이하) — 실시간 해석 · 번역의 응답 시간을 줄임. 다른 모델은 보내지 않음(400)
const noThink = (model: string, day: boolean) => !day && /^claude-sonnet-5-5/.test(model) && env("CHAT_AI_THINK", "off") !== "on";

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// 호출 수 확인 · 기록(보안 점검 B2): DB 규칙 0075 chat_ai_take가 지점 잠금 안에서 하루 지점 상한(ai_day) · 사람당 1분 · 1시간(chat_cfg 한 곳)을
//   세고 통과하면 "진행 중" 줄 번호를 준다 → AI 호출 → chat_ai_done으로 그 줄을 채움. take를 못 부르면 AI를 부르지 않는다(메모리 대체 없음)
const ACT_LOG: Record<string, string> = { parse: "parse", translate: "tr", day: "day" };
async function take(admin: any, b: any, who: string | null): Promise<{ ok: boolean; code: string | null; id: number | null }> {
  const msg = /^[0-9]{1,18}$/.test(String(b.msgId || "")) ? Number(b.msgId) : null;
  const { data, error } = await admin.rpc("chat_ai_take", { p_branch: b.branch, p_uid: who, p_act: ACT_LOG[b.act], p_msg: msg });
  if (error || !data || typeof data !== "object") return { ok: false, code: "nolimit", id: null };
  return { ok: data.ok === true, code: data.ok === true ? null : String(data.code || "limit"), id: data.id ?? null };
}
async function done(admin: any, id: number | null, u: { tin: number; tout: number }, model: string, ok: boolean, code: string | null) {
  if (id == null) return;
  const { error } = await admin.rpc("chat_ai_done", { p_id: id, p_model: model, p_in: u.tin, p_out: u.tout, p_ok: ok, p_code: code });
  if (error) console.error("chat-ai: 기록 채우기 실패 " + (error.code || ""));
}

// 사람이 더한 추가 사전(0078 public.chat_dict). 지점마다 5분 기억 — 못 읽으면 기본 사전만
const dictCache = new Map<string, { at: number; d: any }>();
async function dictFor(admin: any, branch: string) {
  const c = dictCache.get(branch);
  if (c && Date.now() - c.at < 300e3) return c.d;
  const { data, error } = await admin.from("chat_dict").select("phrase, kind, item").eq("branch_id", branch).is("removed_at", null).order("id").limit(500);   // 순서 고정 = 프롬프트 글자가 같아 캐시가 맞음(결정 361)
  const m = CORE.mergeExtra(DICT.items, error ? [] : data);
  // 재고 품목 = 켜진 줄 전부(0092 stock_items, 결정 389 · 505) — 표가 없으면(0092 전) 기본 18품목만
  const { data: si } = await admin.from("stock_items").select("id, name").eq("branch_id", branch).eq("on_", true).order("sort").order("id").limit(80);
  const d = { items: m.items, methods: DICT.methods, hints: m.hints, chat: m.chat, stock: si || [] };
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

// 트리거(0075 chat_out)로 불린 parse의 결과를 그 글에 쓴다: lang · tr은 늘, parse는 비어 있을 때만(규칙 결과 · 사람 고침 'edit'을 덮지 않음)
async function writeBack(admin: any, b: any, out: any) {
  if (!/^[0-9]{1,18}$/.test(String(b.msgId || ""))) return "noid";
  const id = Number(b.msgId);
  const tr = { ko: out.ko || "", en: out.en || "" };
  const { error: e1 } = await admin.from("chat_msgs").update({ lang: out.lang || null, tr }).eq("id", id).eq("branch_id", b.branch);
  const one = (o: any) => o.kind === "stock" ? { kind: "stock", ask: o.ask || undefined, b: o.b || undefined, lines: o.lines, urgent: o.urgent || undefined, need: o.need || undefined } : ({ kind: o.kind, room: o.room || undefined, rid: o.rid || undefined, items: o.items, how: o.how || undefined, urgent: o.urgent || undefined, need: o.need || undefined,
    ...(o.kind === "clean" ? { from: o.from || undefined, to: o.to || undefined, kinds: o.kinds, only: o.only || undefined } : {}) });   // 청소 요청 칸(0082)
  const parse = out.kind === "multi" ? { kind: "multi", urgent: out.urgent || undefined, list: (out.list || []).map(one) } : one(out);   // 한 글 여러 건(350, 0088)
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

// AI 한 번 부르기(하나 · 여러 글 · 하루 끝이 같이 씀) → { msg } 또는 { code }(실패 종류만, 글 없음)
async function callAI(r: any, model: string, key: string, left: number, day: boolean): Promise<{ msg?: any; code?: string }> {
  const client = new Anthropic({ apiKey: key, maxRetries: day ? 1 : 0, timeout: left });
  try {
    const msg = await client.beta.messages.create({
      model, max_tokens: r.maxTokens,
      system: CORE.systemParam(r),
      messages: [{ role: "user", content: r.user }],
      output_config: { effort: EFFORT(day) as any, format: { type: "json_schema", schema: r.schema } },
      ...(noThink(model, day) ? { thinking: { type: "between_tools" } } : {}),
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    } as any, { signal: AbortSignal.timeout(left) });
    return { msg };
  } catch (e) {
    const code = e instanceof Anthropic.APIConnectionTimeoutError || e instanceof Anthropic.APIUserAbortError || (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError" ? "timeout"
      : e instanceof Anthropic.AuthenticationError ? "key"
      : e instanceof Anthropic.RateLimitError ? "rate"
      : e instanceof Anthropic.APIError ? "api" + ((e as any).status || "") : "err";
    console.error("chat-ai: 호출 실패 " + code);   // 종류만(글 없음)
    return { code };
  }
}

// 여러 글 영어로(대표 지시 576): 저장된 글을 서버가 직접 읽어 부른 쪽이 보낸 본문과 같은 글만 다룬다(아무 글이나 번역으로 덮어쓰지 못하게).
//   이미 번역이 있으면 그것 · 같은 지점의 같은 글이 이미 번역돼 있으면 복사(AI 안 부름) · 나머지만 AI 한 번. tr.en이 비어 있을 때만 쓴다(다른 칸은 그대로)
async function saveEn(admin: any, branch: string, r: any, en: string) {
  const q = admin.from("chat_msgs").update({ tr: { ko: (r.tr && r.tr.ko) || "", en }, lang: r.lang || "ko" }).eq("id", r.id).eq("branch_id", branch).is("deleted_at", null);   // 글 본문은 지울 때만 바뀐다(deleted_at)
  const { error } = r.tr ? await q.or("tr.is.null,tr->>en.is.null,tr->>en.eq.") : await q.is("tr", null);
  if (error) console.error("chat-ai: 번역 저장 실패 " + (error.code || ""));
  return !error;
}
async function trList(b: any, admin: any, t0: number, uid: string | null): Promise<Response> {
  const sel = "id, body, tr, lang, kind, deleted_at";
  const { data: rows, error } = await admin.from("chat_msgs").select(sel).eq("branch_id", b.branch).in("id", b.items.map((x: any) => Number(x.msgId)));
  if (error) return json(200, { ok: false, code: "dberr" });
  const { have, todo } = CORE.splitItems(b.items, rows);
  let left = todo;
  const short = left.filter((r: any) => r.body.length <= 120 && !/["\\]/.test(r.body)).map((r: any) => r.body);   // 주소에 싣는 값이라 짧은 글만
  if (short.length) {   // 같은 글이 이미 번역돼 있으면(최근 90일) 그 번역
    const since = new Date(Date.now() - 90 * 864e5).toISOString();
    const { data: old } = await admin.from("chat_msgs").select("body, tr").eq("branch_id", b.branch).in("body", short).not("tr->>en", "is", null).neq("tr->>en", "").is("deleted_at", null).gte("at", since).order("id", { ascending: false }).limit(50);
    const same = new Map((old || []).map((r: any) => [r.body, CORE.trEn(r)]));
    await Promise.all(left.map(async (r: any) => { const en = same.get(r.body); if (en) { have[r.id] = en; await saveEn(admin, b.branch, r, en as string); } }));
    left = left.filter((r: any) => !have[r.id]);
  }
  const reply = (x: any = {}) => json(200, Object.assign({ ok: true, src: "ai", to: "en", list: Object.keys(have).map(id => ({ msgId: id, en: have[id] })), ms: Date.now() - t0 }, x));
  if (!left.length) return reply({ ai: 0 });
  // AI를 못 부르거나 실패해도 이미 있는 번역은 돌려준다. 남은 글은 code "wait" = 나중에 다시
  const wait = (code: string) => Object.keys(have).length ? json(200, { ok: true, src: "ai", to: "en", code, list: Object.keys(have).map(id => ({ msgId: id, en: have[id] } as any)).concat(left.map((r: any) => ({ msgId: String(r.id), code: "wait" }))) }) : json(200, { ok: false, code });
  const key = env("ANTHROPIC_API_KEY").trim(); if (!key) return wait("off");
  const lim = await take(admin, b, uid); if (!lim.ok) return wait(lim.code || "limit");
  const model = MODEL(), g = await callAI(CORE.translateListRequest(left), model, key, Math.max(1000, BG_MS - (Date.now() - t0)), false);
  if (g.code) { await done(admin, lim.id, { tin: 0, tout: 0 }, model, false, g.code); return wait(g.code); }
  const u = CORE.usage(g.msg), j = CORE.readJson(g.msg);
  console.log("chat-ai: 토큰 " + JSON.stringify({ act: "tr", n: left.length, in: u.tin, out: u.tout }));   // 숫자만
  await done(admin, lim.id, u, model, !j.err, j.err || null);
  if (j.err) return wait(j.err);
  const got = CORE.normTranslateList(j.val, left);
  await Promise.all(left.map(async (r: any) => { if (got[r.id]) { have[r.id] = got[r.id]; await saveEn(admin, b.branch, r, got[r.id]); } }));
  return reply({ ai: left.length, tok: u });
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

  // 하루 끝(0078 pg_cron) · 트리거 parse(0075 chat_out, pg_net 8초)는 바로 202로 답하고 뒤에서 처리(결과는 chat_day · chat_msgs에)
  const work = handle(b, admin, user, viaTrigger, t0, uid);
  if ((b.act === "day" && b.shift && (viaTrigger || !user)) || (viaTrigger && b.act === "parse")) {
    const ER = (globalThis as any).EdgeRuntime;
    if (ER && ER.waitUntil) {
      // 뒤에서 처리하는 길은 응답을 아무도 읽지 않는다 → 결과 코드 · 예외 종류만 함수 기록에 남김(글 · 키 없음, 2026-12-19 운영 첫 글이 기록 없이 끝난 일)
      ER.waitUntil(work.then(r => r.clone().json().then((j: any) => { if (j && j.ok === false) console.log("chat-ai: 끝 " + JSON.stringify({ act: b.act, code: j.code || "?" })); }, () => {}))
        .catch((e: any) => { console.error("chat-ai: 처리 실패 " + String((e && e.name) || "err").slice(0, 30)); return b.act === "day" ? putDay(admin, b, null) : undefined; }));
      return json(202, { ok: true, queued: true });
    }
  }
  return await work;
});

async function handle(b: any, admin: any, user: any, viaTrigger: boolean, t0: number, uid: string | null): Promise<Response> {
  // 인사 · 짧은 답은 AI로 보내지 않는다(외국어여도). 트리거 경로의 외국어 인사는 같은 글자의 저장된 번역이 있으면 그것을 씀
  //   처음 보는 외국어 인사는 처음 한 번만 AI로 번역해 저장(대표 결정 300 = 가) — 해석(parse)은 쓰지 않음(인사는 「확인 필요」가 아님)
  if (b.items) return await trList(b, admin, t0, uid);   // 여러 글 영어로(576)
  let trOnly = false;
  const dict = await dictFor(admin, b.branch);
  if (b.act !== "day" && CORE.skipReason(b.text, b.rule, dict.chat) === "chat") {
    const foreign = viaTrigger && !/[가-힣]/.test(b.text) && /\p{L}/u.test(b.text);
    const reused = foreign ? await reuseTr(admin, b) : undefined;
    if (!foreign || reused === "ok" || reused === "noid") return json(200, Object.assign({ ok: false, code: "skip" }, reused ? { reused } : {}));
    trOnly = true;
  }

  const rawKey = env("ANTHROPIC_API_KEY"), key = rawKey.trim();   // 붙여 넣다 들어간 줄바꿈 · 빈칸 제거
  if (!key) { console.error("chat-ai: 키 없음(off) — 함수 비밀 ANTHROPIC_API_KEY가 비어 있음"); if (b.act === "day") await putDay(admin, b, null); return json(200, { ok: false, code: "off" }); }
  // 객실 목록은 호출 수 확인과 나란히 읽는다(처음 뜰 때 5초 예산을 아끼려고)
  const roomsP = b.act === "translate" ? Promise.resolve({}) : rooms(admin, user);
  // 호출 수 확인(하루 지점 상한 · 사람당 분/시간): 글쓴이 = 로그인 직원, 트리거면 그 글의 uid, day는 없음
  const who = b.act === "day" ? null : (uid || (viaTrigger ? await msgUid(admin, b) : null));
  const lim = await take(admin, b, who);
  if (!lim.ok) { if (b.act === "day") await putDay(admin, b, null); return json(200, { ok: false, code: lim.code }); }
  // 요청 만들기
  let r: any, idx: Record<string, string[]> = {};
  if (b.act === "parse") { idx = await roomsP; r = CORE.parseRequest(b.text, dict); }
  else if (b.act === "translate") r = CORE.translateRequest(b.text, b.to);
  else {
    idx = await roomsP;
    let msgs = b.msgs;
    if (!msgs) {   // 0078 pg_cron 모양: 그 근무 시간의 사람 글을 읽음(트리거 · service_role만)
      const { data: rows, error: re } = await admin.from("chat_msgs").select("id, at, dept, body, parse").eq("branch_id", b.branch).eq("kind", "user")
        .is("deleted_at", null).gte("at", b.from).lt("at", b.to).order("id").limit(600);
      if (re) { await done(admin, lim.id, { tin: 0, tout: 0 }, MODEL(), false, "dberr"); await putDay(admin, b, null); return json(200, { ok: false, code: "dberr" }); }
      msgs = CORE.rowsToMsgs(rows);
    }
    r = CORE.dayRequest(msgs, b.date);
    if (!r.n) {   // 인사뿐이거나 글 없음 — AI 부르지 않음(받아 둔 호출 줄은 "안 부름"으로 닫음)
      await done(admin, lim.id, { tin: 0, tout: 0 }, MODEL(), true, "empty");
      if (b.shift) await putDay(admin, b, { summary: "", missed: [], handover: [] });
      return json(200, { ok: true, src: "ai", summary: "", handover: [], missed: [], arch: [], n: 0 });
    }
  }

  const day = b.act === "day", model = MODEL();
  const left = day ? DAY_MS : (viaTrigger ? BG_MS : LIVE_MS) - (Date.now() - t0);
  if (left < 500) { await done(admin, lim.id, { tin: 0, tout: 0 }, model, false, "timeout"); return json(200, { ok: false, code: "timeout" }); }   // 받아 둔 호출 줄을 닫음
  const { msg, code } = await callAI(r, model, key, left, day);
  if (code) {
    await done(admin, lim.id, { tin: 0, tout: 0 }, model, false, code);
    if (day) await putDay(admin, b, null);
    // 키 거절이면 값은 빼고 모양만 서버 로그에(관리자가 비밀을 다시 넣을 때 참고, 응답에는 넣지 않음 — 보안 점검 H1): 키 종류 · 길이 · 앞뒤 빈칸
    if (code === "key") console.error("chat-ai: 키 모양 " + JSON.stringify({ kind: /^sk-ant-api/.test(key) ? "api" : /^sk-ant-oat/.test(key) ? "oauth" : /^sk-ant-admin/.test(key) ? "admin" : key.startsWith("sk-ant-") ? "other" : "bad", len: key.length, trimmed: rawKey !== key }));
    return json(200, { ok: false, code });
  }
  const u = CORE.usage(msg);
  console.log("chat-ai: 토큰 " + JSON.stringify({ act: b.act, in: u.tin, out: u.tout, cr: u.cr, cw: u.cw }));   // 숫자만(글 · 키 없음) — 캐시 읽기 · 쓰기는 chat_ai_calls에 칸이 없어 함수 기록으로 봄
  const got = CORE.readJson(msg);
  await done(admin, lim.id, u, model, !got.err, got.err || null);
  if (got.err) { if (day) await putDay(admin, b, null); return json(200, { ok: false, code: got.err }); }
  const kst = new Date(Date.now() + 9 * 3600e3).toISOString();   // 오늘 · 지금(한국) — 다른 날짜 · 늦은 청소 요청을 오늘로 넣지 않게
  const out = b.act === "parse" ? CORE.normParse(got.val, b.text, { items: dict.items, methods: dict.methods, rooms: idx, bld: b.bld, stock: dict.stock, today: kst.slice(0, 10), now: kst.slice(11, 16) })
    : b.act === "translate" ? CORE.normTranslate(got.val, b.to)
    : CORE.normDay(got.val, r, idx);
  if (day) await putDay(admin, b, out);
  const wrote = viaTrigger && b.act === "parse" ? (trOnly ? await writeTr(admin, b, out) : await writeBack(admin, b, out)) : undefined;
  if (trOnly) return json(200, { ok: false, code: "skip", translated: true, lang: out.lang, ko: out.ko, en: out.en, model: msg.model || model, tok: u, wrote });
  return json(200, Object.assign(out, { msgId: b.msgId, model: msg.model || model, tok: u, ms: Date.now() - t0 }, wrote ? { wrote } : {}));
}
