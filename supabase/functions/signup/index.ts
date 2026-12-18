// 가입 신청(로그인 전): 부서 + 이름 + PIN 6자리 → 승인 대기 계정(active = false, pending = true)
// 승인 전에는 로그인해도 업무 화면에 들어갈 수 없고(login 함수), 업무 데이터 접근도 막힌다(RLS: 활성 직원만).
// 누구나 부를 수 있는 함수이므로 대기 건수·빈도를 제한한다. PIN은 저장하지 않는다(login과 같은 방식으로 감싼 값만 Auth에).
import { adminClient, audit, BRANCH, buildingIds, clientIp, cors, derivePassword, ipTag, EMAIL_DOMAIN, ID_RE, json, normId, PEPPER_VERSION, pinProblem } from "../_shared/common.ts";

const SIGNUP_DEPTS = ["FO", "HK", "FM"];   // SYSTEM OWNER(MG)는 가입 신청 대상이 아니다
const MAX_PENDING = 30, MAX_RECENT = 6, RECENT_MIN = 10;
const MAX_PER_IP = 20, IP_HOURS = 1;   // 보안 점검 E2(2026-12-18): 같은 곳(IP 표식)에서 1시간 20건까지 — 값 20은 Ops 정리 값(대표 결정 아님). 3이면 오픈 날 호텔 와이파이 · 통신사 공유 IP(CGNAT)에서 정상 가입을 막음. 봇은 기존 10분 6건 · 대기 30건이 먼저 막고, 이 줄은 한 곳에서 계속 두드리는 것을 늦춤

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 허용" });
  let b: { dept_code?: string; name?: string; pin?: string; home_b?: string };
  try { b = await req.json(); } catch { return json(400, { error: "잘못된 요청" }); }
  const code = String(b.dept_code || "").toUpperCase();
  const name = String(b.name ?? "").normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 20);
  const loginId = normId(name), pin = String(b.pin || "");
  if (!SIGNUP_DEPTS.includes(code)) return json(400, { error: "부서를 다시 골라 주십시오." });
  if (!name || !ID_RE.test(loginId)) return json(400, { error: "이름은 한글·영문 2~20자로 적어 주십시오. 같은 이름이 있으면 '홍길동2'처럼 숫자를 붙여 주십시오." });
  const bad = pinProblem(pin); if (bad) return json(400, { error: bad });

  const admin = adminClient();
  // 0061 담당 동(대표 결정 200 ①: 가입 때 고름): 키핑만. 객실 마스터의 건물 id 중 하나(비면 null — 승인 때 부서장이 정함, 201)
  let homeB: string | null = null;
  if (code === "HK" && String(b.home_b ?? "").trim()) {
    const ids = await buildingIds(admin); if (ids instanceof Error) return json(503, { error: ids.message });   // 2026-12-18: 0064 함수로(표 직접 읽기는 service_role 권한 없음)
    homeB = String(b.home_b).trim(); if (!ids.includes(homeB)) return json(400, { error: "담당 동을 다시 골라 주십시오." });
  }
  // 남용 방지: 승인 대기 전체 30건, 최근 10분 6건까지
  const { count: pend } = await admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("branch_id", BRANCH).eq("pending", true);
  if ((pend || 0) >= MAX_PENDING) return json(429, { error: "승인 대기 중인 신청이 너무 많습니다. 관리자에게 먼저 승인을 요청해 주십시오." });
  const since = new Date(Date.now() - RECENT_MIN * 60000).toISOString();
  const { count: recent } = await admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("branch_id", BRANCH).eq("pending", true).gte("created_at", since);
  if ((recent || 0) >= MAX_RECENT) return json(429, { error: "잠시 뒤 다시 신청해 주십시오." });
  // 같은 곳(IP 표식)에서 최근 1시간 신청 수 — 기존 감사 기록(audit_logs signup_request의 after.ipt)으로 센다(새 표 · DB 변경 없음). 원래 IP는 저장하지 않음
  const ip = clientIp(req), ipt = ip ? await ipTag(admin, ip).catch(() => null) : null;
  if (ipt) {
    const { count: mine, error: me } = await admin.from("audit_logs").select("id", { count: "exact", head: true })
      .eq("branch_id", BRANCH).eq("action", "signup_request").gte("at", new Date(Date.now() - IP_HOURS * 3600e3).toISOString()).eq("after->>ipt", ipt);
    if (!me && (mine || 0) >= MAX_PER_IP) return json(429, { error: "같은 곳에서 가입 신청이 많습니다. 1시간 뒤 다시 하거나 관리자에게 요청해 주십시오." });
  }

  const { data: d } = await admin.from("departments").select("id, code, name").eq("branch_id", BRANCH).eq("code", code).maybeSingle();
  if (!d) return json(400, { error: "부서를 찾지 못했습니다." });
  const { data: same } = await admin.from("profiles").select("pending, active, delete_at").eq("branch_id", BRANCH).eq("login_id", loginId).maybeSingle();
  if (same?.delete_at) return json(409, { error: "같은 이름의 계정이 삭제 예정입니다. 본인이면 관리자에게 [삭제 되돌리기]를 요청하고, 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오." });   // 0039: 30일 삭제 예정
  if (same) return json(409, { error: same.pending ? "같은 이름으로 이미 가입 신청이 들어와 있습니다. 관리자 승인을 기다려 주십시오. 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오." : "같은 이름의 계정이 이미 있습니다. 본인이면 그 이름으로 로그인하고(PIN을 잊었으면 관리자에게 초기화 요청), 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오." });

  const email = crypto.randomUUID() + "@" + EMAIL_DOMAIN;
  const { data: cu, error: ce } = await admin.auth.admin.createUser({ email, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true, app_metadata: { branch: BRANCH, kind: "staff" } });
  if (ce || !cu.user) return json(500, { error: "신청을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주십시오." });
  const uid = cu.user.id;
  const up = await admin.auth.admin.updateUserById(uid, { password: await derivePassword(admin, uid, pin, PEPPER_VERSION) });
  const ins = up.error ? up : await admin.from("profiles").insert({ user_id: uid, branch_id: BRANCH, login_id: loginId, auth_email: email, name, title: "", dept_id: d.id, role: "staff", home_b: homeB, active: false, pending: true, must_change_pin: false, pepper_version: PEPPER_VERSION, created_by: uid });
  if (ins.error) {
    await admin.auth.admin.deleteUser(uid).catch(() => {});
    // 거의 동시에 같은 이름으로 신청한 경우(고유 색인)
    if (/duplicate|unique/i.test(String(ins.error.message || ""))) return json(409, { error: "같은 이름으로 방금 신청이 들어왔습니다. 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오." });
    return json(500, { error: "신청을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주십시오." });
  }
  await admin.from("auth_guard").insert({ user_id: uid });
  await audit(admin, { actor_id: uid, action: "signup_request", target_type: "profile", target_id: uid, after: { login_id: loginId, name, dept: d.code, home_b: homeB, ...(ipt ? { ipt } : {}) } });
  return json(200, { ok: true, login_id: loginId, dept: d.name });
});
