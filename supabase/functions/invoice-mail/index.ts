// 서버 함수 invoice-mail — 인보이스 PDF를 숙소 Gmail에서 바로 보낸다(대표 결정 625 = 가, 2027-01-01)
//   부르는 곳: OPS 화면(web/invoice.js) — 로그인한 직원의 토큰으로. act: status(연결이 켜져 있는지) · send(1통)
//   하는 일: ① 권한 = 결정 254(프론트 · 관리 · OWNER 개인 계정, 공용 PIN 막음) — guest_get을 그 직원 토큰으로 불러 서버(0028 규칙)가 판정
//            ② 제목 · 본문 · 보내는 이름 · 답장 주소는 여기서 정한 문구와 설정(settings/main.invoice)으로만 만든다(화면이 글을 보내지 못함)
//            ③ 구글 스크립트(tools/invoice-mail/Mail.gs, 연동과 다른 프로젝트)에 넘김 — 같은 요청 번호면 한 통만
//   받는 주소 · PDF는 저장하지 않고 기록(console)에도 남기지 않는다. 감사 기록 = 객실 · 통화 · 금액 · 결과(send · send-unknown)만.
//   비밀: INVOICE_MAIL_URL(웹 앱 주소) · INVOICE_MAIL_SECRET(운영 = 스크립트 속성 MAIL_SECRET, 시험 DB = MAIL_SECRET_TEST — 시험 비밀로는 본인 주소로만 나감). 없으면 "off" → 화면은 Gmail 새 메일 열기로.
//   배포: verify_jwt 켬(로그인한 직원만).
import { cors, json } from "../_shared/common.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ROOM_RE = /^[A-Za-z0-9_-]{1,40}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/, ID_RE = /^[A-Za-z0-9-]{16,64}$/, CUR_RE = /^[A-Z]{3}$/;
const ADDR_RE = /^[^\s@,;:<>()"\[\]\\]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/, FILE_RE = /^Invoice_[A-Za-z0-9_-]{1,60}\.pdf$/, PDF_RE = /^JVBERi0[A-Za-z0-9+/]+={0,2}$/;
const PDF_MAX = 2100000;   // base64 글자 수(약 1.5MB)

// 메일 글 — 화면 web/invoice.js의 MAILT와 같은 글(시험 tools/qa/invoice-mail-test.js가 맞춰 봄)
const MAILT: Record<string, { s: (h: string, d: string) => string; b: (h: string, d: string) => string }> = {
  en: { s: (h, d) => `Invoice - ${h}${d ? ` (${d})` : ""}`, b: (h, d) => `Dear Guest,\n\nPlease find attached the invoice for your stay${d ? ` (${d})` : ""} at ${h}.\nIf anything needs to be corrected, please reply to this email.\n\nBest regards,\n${h}` },
  ko: { s: (h, d) => `인보이스 - ${h}${d ? ` (${d})` : ""}`, b: (h, d) => `안녕하세요, ${h}입니다.\n\n숙박${d ? `(${d})` : ""} 인보이스를 첨부해 드립니다.\n고칠 내용이 있으면 이 메일로 답장해 주세요.\n\n감사합니다.\n${h}` },
};
const ymd = (s: string) => s.replace(/-/g, "/");
// 보내지 않은 것이 확실한 답
const WHY: Record<string, string> = {
  addr: "받는 주소를 메일 서버가 받지 않았습니다. 주소를 확인하세요.",
  day: "오늘 보낼 수 있는 수를 다 썼습니다.", quota: "구글이 정한 오늘 보낼 수 있는 수를 다 썼습니다.",
  rate: "짧은 시간에 많이 보냈습니다. 10분 뒤에 다시 보내세요.", busy: "다른 메일을 보내는 중입니다. 잠시 뒤 다시 누르세요.",
  testonly: "시험 환경에서는 정해 둔 본인 주소로만 보낼 수 있습니다.",
  auth: "메일 연결 비밀이 맞지 않습니다(관리자).", form: "메일로 보낼 값이 맞지 않습니다.",
};

async function short(s: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...h].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다.", code: "form" });
  const url = Deno.env.get("INVOICE_MAIL_URL"), secret = Deno.env.get("INVOICE_MAIL_SECRET");
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "로그인이 필요합니다.", code: "perm" });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(400, { error: "요청 형식이 맞지 않습니다.", code: "form" }); }
  if (b.act === "status") return json(200, { on: !!(url && secret) });
  if (!url || !secret) return json(503, { error: "메일 바로 보내기가 아직 연결되지 않았습니다.", code: "off" });
  if (b.act !== "send") return json(400, { error: "요청 형식이 맞지 않습니다.", code: "form" });

  const g = (k: string) => String(b[k] ?? "");
  const room = g("room"), date = g("date"), id = g("id"), to = g("to").trim(), cur = g("cur"), ci = g("ci"), co = g("co"), file = g("file"), pdf = g("pdf"), n = Number(b.n);
  if (!ADDR_RE.test(to) || to.length > 120) return json(400, { error: "받는 주소 모양이 맞지 않습니다(한 명만).", code: "addr" });
  if (pdf.length > PDF_MAX) return json(413, { error: "PDF가 너무 큽니다. 로고 그림을 줄이거나 Gmail로 직접 보내세요.", code: "big" });
  if (!ROOM_RE.test(room) || !DATE_RE.test(date) || !ID_RE.test(id) || !CUR_RE.test(cur) || !FILE_RE.test(file) || !PDF_RE.test(pdf) || !Number.isFinite(n) || n < 0 ||
    (ci && !DATE_RE.test(ci)) || (co && !DATE_RE.test(co))) return json(400, { error: WHY.form, code: "form" });

  // ① 권한: 손님 정보를 볼 수 있는 직원만(서버 규칙 0028이 판정)
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: ge } = await user.rpc("guest_get", { p_room: room, p_date: date });
  if (ge) return json(403, { error: ge.message && /[가-힣]/.test(ge.message) ? ge.message : "인보이스를 보낼 권한이 없습니다.", code: "perm" });
  const { data: me } = await user.auth.getUser(token);
  if (!me || !me.user) return json(401, { error: "로그인이 필요합니다.", code: "perm" });

  // ② 숙소 이름 · 답장 주소 = 설정 한 곳
  const { data: st } = await user.from("ops_docs").select("data").eq("col", "settings").eq("id", "main").maybeSingle();
  const inv = ((st && (st.data as Record<string, unknown>).invoice) || {}) as Record<string, unknown>;
  const hotel = String(inv.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 100), reply = String(inv.email || "").trim();
  if (!hotel) return json(400, { error: "발행처 정보(숙소 이름)가 없습니다.", code: "form" });
  const t = MAILT[b.lang === "ko" ? "ko" : "en"], d = ci && co ? `${ymd(ci)} ~ ${ymd(co)}` : "";

  // 감사 기록은 결과가 나온 뒤 서버가 남긴다(화면을 닫아도 남게). 기록이 실패해도 보낸 사실은 바꾸지 않는다
  const note = async (fmt: string) => {
    try { const { error } = await user.rpc("audit_note", { p_act: "invoice", p: { kind: "invoice", room, target: cur, n, fmt } }); if (error) console.error("invoice-mail: 감사 기록 실패"); } catch { console.error("invoice-mail: 감사 기록 실패"); }
  };
  const payload = { secret, id, by: await short(me.user.id), to, subject: t.s(hotel, d).slice(0, 200), body: t.b(hotel, d), from: hotel, reply: ADDR_RE.test(reply) && reply.length <= 120 ? reply : "", file, pdf };
  // ③ 답이 없거나 읽지 못하면 갔는지 모른다 → 안 갔다고 하지 않는다
  let o: Record<string, unknown> | null = null;
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow", signal: AbortSignal.timeout(70000) });
    o = JSON.parse(await r.text());
  } catch { console.error("invoice-mail: 스크립트 답을 읽지 못함"); }
  if (o && o.ok === true) { if (!o.dup || b.again === true) await note("send"); return json(200, { ok: true, dup: !!o.dup, at: o.at }); }
  const code = String((o && o.code) || "").slice(0, 20);
  if (WHY[code]) { console.error("invoice-mail: 거절 " + code); return json(502, { error: WHY[code], code }); }
  await note("send-unknown");
  return json(502, { error: "메일이 갔는지 확인하지 못했습니다.", code: code === "stuck" ? "stuck" : "unknown" });
});
