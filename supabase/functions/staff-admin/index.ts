// 직원·권한 관리. 모든 권한 검사는 여기(서버)에서 한다.
// 프로그램 관리자(super_admin): 모든 부서·직원, 부서 관리자 지정, 부서 이동, 설정
// 부서 관리자(dept_admin): 자기 부서의 일반 직원만(추가·정보 수정·PIN 초기화·잠금 해제·비활성화·삭제)
// 책임자(staff + lead, 2027-01-01 대표 지시): 자기 부서 가입 신청 보기 · 승인 · 거절만(키핑은 자기 동). 다른 계정 관리는 못 함
// [2026-12-03 0025] 직급 3등급: 매니저(staff) · 책임 매니저(staff + lead) · 부서장(dept_admin). 세 등급 모두 자기 부서만.
//   책임 매니저 지정·해제(set_lead) = 부서장(자기 부서 매니저) · SYSTEM OWNER(전체). 부서장 지정·부서 이동 때는 책임 매니저 표시를 끈다
import { adminClient, audit, BRANCH, buildingIds, caller, cors, derivePassword, EMAIL_DOMAIN, ID_RE, json, normId, PEPPER_VERSION, randomPin } from "../_shared/common.ts";
await import("../_shared/name-near.js");
// 0122(632): 계정 이름 · 청소표 이름이 새로 생기거나 바뀌면 오늘 청소표의 한 글자 다른 표기를 다시 맞춰 본다. 실패해도 승인 · 수정은 그대로
// deno-lint-ignore no-explicit-any
const nameFill = (admin: unknown) => (globalThis as any).OPS.NameNear.fill(admin, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), 2000);

type Prof = { user_id: string; login_id: string; name: string; title: string; clean_name?: string | null; home_b?: string | null; easy_ui?: boolean; dept_id: string; role: string; active: boolean; pending: boolean; must_change_pin: boolean; branch_id: string; lead?: boolean; delete_at?: string | null };
const PUBLIC = "user_id, login_id, name, title, clean_name, home_b, easy_ui, dept_id, role, active, pending, must_change_pin, branch_id, created_at, deactivated_at, approved_at, lead, delete_at";   // delete_at: 0039 삭제 예정
const DELETE_DAYS = 30;   // [2026-12-08 대표 결정 67 = 가] 직원 삭제 = 비활성 + 30일 뒤 실제 삭제(DB 예약 작업 private.staff_purge). 그 사이 되돌리기
const ID_MSG = "아이디는 이름(한글)·영문·숫자로 2~20자입니다. 같은 이름이 있으면 '홍길동2'처럼 붙여 주십시오.";
const ID_DUP = "같은 아이디가 이미 있습니다. 같은 이름이면 아이디를 '홍길동2'처럼 따로 적어 주십시오.";
const SAVE_FAIL = "저장하지 못했습니다. 잠시 뒤 다시 눌러 주십시오.";
// 그 계정의 로그인된 기기 끊기(DB 규칙 0101 staff_sessions_end, service_role만). 못 끊으면 숨기지 않고 화면 · 기록에 남긴다
const CUT_FAIL = "로그인 끊기 실패 — 이미 로그인된 기기가 남아 있을 수 있습니다. SYSTEM OWNER에게 알려 주십시오.";
async function cutSessions(admin: ReturnType<typeof adminClient>, uid: string): Promise<{ sessions: number | "fail"; warn?: { warn: string } }> {
  const { data, error } = await admin.rpc("staff_sessions_end", { p_uid: uid });
  if (error || typeof data !== "number") { console.error("staff_sessions_end", error?.code); return { sessions: "fail", warn: { warn: CUT_FAIL } }; }
  return { sessions: data };
}
const clean = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
// 0061 담당 동(대표 결정 200): 건물 id(객실 마스터 property/main의 buildings) 하나 또는 빈 값(= 지움, 201). 그 밖 = 오류
async function homeB(admin: ReturnType<typeof adminClient>, v: unknown): Promise<string | null | Error> {
  const s = String(v ?? "").trim(); if (!s) return null;
  const ids = await buildingIds(admin); if (ids instanceof Error) return ids;   // 2026-12-18: 표 직접 읽기(service_role 권한 없음) 대신 0064 함수
  return ids.includes(s) ? s : new Error("담당 동을 다시 골라 주십시오.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 허용" });
  const admin = adminClient();
  const user = await caller(req, admin);
  if (!user) return json(401, { error: "로그인이 필요합니다." });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(400, { error: "잘못된 요청" }); }
  const action = String(b.action || "");

  const dept = async (code: string) => (await admin.from("departments").select("id, code, name").eq("branch_id", BRANCH).eq("code", code).maybeSingle()).data;

  // 최초 1회: 부서 공용 '프로그램 관리자' 계정으로 개인 프로그램 관리자 계정을 만든다
  if (action === "bootstrap") {
    if (user.app_metadata?.owner !== true) return json(403, { error: "프로그램 관리자 공용 계정으로만 할 수 있습니다." });
    const { count } = await admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("branch_id", BRANCH).eq("role", "super_admin");
    if (count) return json(409, { error: "프로그램 관리자가 이미 있습니다." });
    return await createStaff(b, "MG", "super_admin", user.id);
  }

  const { data: me } = await admin.from("profiles").select(PUBLIC).eq("user_id", user.id).maybeSingle() as { data: Prof | null };
  if (!me || !me.active) return json(403, { error: "권한이 없습니다." });
  const isSuper = me.role === "super_admin", isDeptAdmin = me.role === "dept_admin";
  const isLead = me.role === "staff" && me.lead === true;
  if (!isSuper && !isDeptAdmin && !(isLead && ["list", "approve", "reject"].includes(action))) return json(403, { error: isLead ? "책임자는 가입 승인 · 거절만 할 수 있습니다. 부서장이나 SYSTEM OWNER에게 요청해 주십시오." : "관리자만 할 수 있습니다." });
  // OTP 필수 설정이 켜져 있으면 2단계 인증을 마친 세션만
  const { data: set } = await admin.from("app_settings").select("*").eq("branch_id", BRANCH).single();
  if (set?.otp_required) {
    const aal = JSON.parse(atob((req.headers.get("Authorization") || "").split(".")[1] || "e30=")).aal;
    if (aal !== "aal2") return json(403, { error: "2단계 인증이 필요합니다." });
  }

  // 0061 키핑 부서장은 동마다 한 명 상주(대표 2026-12-12 06:21 UTC "각각 신관 본관. 각동마다 상주", 결정 200 "부서장도 동일"):
  //   담당 동이 정해진 키핑 부서장 = 자기 동 직원 + 담당 동 없는 직원만 관리하고, 담당 동은 자기 동으로만 정한다.
  //   담당 동이 빈 키핑 부서장은 지금처럼 부서 전체(201 = 가와 같은 방식, 화면이 "OWNER에게 요청" 안내). 부서장 본인의 동은 OWNER만 정한다(target: 부서장은 staff만)
  const myCode = isSuper ? "" : (await admin.from("departments").select("code").eq("id", me.dept_id).single()).data?.code || "";
  const hkHeadB = (isDeptAdmin || isLead) && myCode === "HK" && me.home_b ? me.home_b : null;
  const OTHER_B = "다른 동 직원입니다. 그 동 키핑 부서장이나 SYSTEM OWNER에게 요청해 주십시오.";

  // 대상 직원 + 범위 검사
  async function target(id: unknown): Promise<Prof | Response> {
    const { data: t } = await admin.from("profiles").select(PUBLIC).eq("user_id", String(id || "")).eq("branch_id", BRANCH).maybeSingle() as { data: Prof | null };
    if (!t) return json(404, { error: "직원을 찾지 못했습니다." });
    if (t.role === "super_admin" && t.user_id !== me!.user_id) return json(403, { error: "프로그램 관리자 계정은 바꿀 수 없습니다." });
    if (!isSuper && (t.dept_id !== me!.dept_id || t.role !== "staff")) return json(403, { error: "자기 부서의 일반 직원만 관리할 수 있습니다." });
    if (hkHeadB && t.home_b && t.home_b !== hkHeadB) return json(403, { error: OTHER_B });   // 0061
    if (isLead && !t.pending) return json(403, { error: "책임자는 승인을 기다리는 가입 신청만 처리할 수 있습니다." });   // 이미 쓰는 계정은 손대지 못함
    return t;
  }

  if (action === "list") {
    let q = admin.from("profiles").select(PUBLIC).eq("branch_id", BRANCH).order("created_at");
    if (!isSuper) q = q.eq("dept_id", me.dept_id);
    if (hkHeadB) q = q.or(`home_b.eq.${hkHeadB},home_b.is.null,user_id.eq.${me.user_id}`);   // 0061: 자기 동 + 담당 동 없음 + 본인(home_b 형식은 DB 검사로 [a-z0-9_]만)
    if (isLead) q = q.eq("pending", true);   // 책임자에게는 가입 신청만(직원 목록 · 잠금 상태는 보내지 않음)
    const { data: list, error: le } = await q;
    if (le) return json(500, { error: "직원 목록을 읽지 못했습니다. 잠시 뒤 다시 열어 주십시오." });
    const ids = (list || []).map((x: { user_id: string }) => x.user_id);
    const { data: guards } = ids.length ? await admin.from("auth_guard").select("user_id, failed_count, locked_until, admin_lock, last_login_at").in("user_id", ids) : { data: [] };
    const gm = new Map((guards || []).map((g: { user_id: string }) => [g.user_id, g]));
    return json(200, { me: { user_id: me.user_id, role: me.role, dept_id: me.dept_id }, staff: (list || []).map((x: { user_id: string }) => ({ ...x, guard: gm.get(x.user_id) || null })), settings: isSuper ? set : undefined });
  }

  if (action === "create") {
    const code = isSuper ? clean(b.dept_code, 8) : (await admin.from("departments").select("code").eq("id", me.dept_id).single()).data?.code;
    const role = isSuper && b.role === "dept_admin" ? "dept_admin" : "staff";
    if (hkHeadB) {   // 0061: 키핑 부서장이 추가한 직원은 자기 동(다른 동을 보내면 거절)
      if (String(b.home_b ?? "").trim() && String(b.home_b).trim() !== hkHeadB) return json(403, { error: OTHER_B });
      b.home_b = hkHeadB;
    }
    return await createStaff(b, String(code || ""), role, me.user_id);
  }

  if (action === "update") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    const patch: Record<string, unknown> = {};
    if (b.name !== undefined) { const n = clean(b.name, 40); if (!n) return json(400, { error: "이름을 적어 주십시오." }); patch.name = n; }
    if (b.title !== undefined) patch.title = clean(b.title, 30);
    // 0053 청소표 이름(대표 결정 147): 청소표에 적히는 이름, 20자. 빈칸 = 지움(계정 이름으로 맞춤)
    if (b.clean_name !== undefined) patch.clean_name = clean(b.clean_name, 20) || null;
    // 0061 담당 동(결정 200): 키핑 직원만. 빈 값 = 지움(201 — 그동안 두 동 저장 가능, 화면이 안내)
    if (b.home_b !== undefined) {
      const hb = await homeB(admin, b.home_b); if (hb instanceof Error) return json(400, { error: hb.message });
      if (hkHeadB && hb !== hkHeadB) return json(403, { error: "담당 동은 내 동으로만 정할 수 있습니다. 다른 동으로 옮기려면 SYSTEM OWNER에게 요청해 주십시오." });   // 0061
      patch.home_b = hb;
    }
    // 0123 쉬운 화면(결정 634): 키핑 일반 메이드 계정만. 켜려면 담당 동이 있어야 한다(쉬운 화면에는 동을 고르는 칸이 없음). 본인은 못 바꿈(target = 부서장은 일반 직원만, 일반 직원 · 책임자는 이 동작 자체가 거절)
    if (b.easy_ui !== undefined) {
      const on = b.easy_ui === true, hb = patch.home_b !== undefined ? patch.home_b : t.home_b, ti = String(patch.title ?? t.title ?? "").trim();
      const code = (await admin.from("departments").select("code").eq("id", t.dept_id).single()).data?.code;
      if (on && (code !== "HK" || t.role !== "staff" || t.lead === true || ti === "하우스맨")) return json(400, { error: "「메이드 쉬운 화면」은 키핑 일반 메이드 계정만 켤 수 있습니다." });
      if (on && !hb) return json(400, { error: "담당 동을 먼저 정해 주십시오. 「메이드 쉬운 화면」에는 동을 고르는 칸이 없습니다." });
      patch.easy_ui = on;
    }
    if (b.login_id !== undefined) {
      const id = normId(b.login_id);
      if (id !== t.login_id) {
        if (!ID_RE.test(id)) return json(400, { error: ID_MSG });
        const { count } = await admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("branch_id", BRANCH).eq("login_id", id);
        if (count) return json(409, { error: ID_DUP });
        patch.login_id = id;
      }
    }
    if (!Object.keys(patch).length) return json(400, { error: "바꿀 내용이 없습니다." });
    patch.updated_at = new Date().toISOString();
    const up = await admin.from("profiles").update(patch).eq("user_id", t.user_id);
    if (up.error) return up.error.code === "23505" ? json(409, { error: ID_DUP }) : json(500, { error: SAVE_FAIL });
    await audit(admin, { actor_id: me.user_id, action: "staff_update", target_type: "profile", target_id: t.user_id, before: { name: t.name, title: t.title, login_id: t.login_id, clean_name: t.clean_name ?? null, home_b: t.home_b ?? null, easy_ui: t.easy_ui === true }, after: patch });
    if (b.name !== undefined || b.clean_name !== undefined || b.home_b !== undefined) await nameFill(admin);
    return json(200, { ok: true });
  }

  if (action === "reset_pin") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    const pin = randomPin();
    const { error } = await admin.auth.admin.updateUserById(t.user_id, { password: await derivePassword(admin, t.user_id, pin, PEPPER_VERSION) });
    if (error) return json(500, { error: "PIN을 초기화하지 못했습니다." });
    // 비밀번호(PIN)는 위에서 이미 바뀌었다 → 아래 저장이 실패해도 기록은 남기고, 한 번 더 누르게 안내한다
    const up = await admin.from("profiles").update({ must_change_pin: true, pepper_version: PEPPER_VERSION, updated_at: new Date().toISOString() }).eq("user_id", t.user_id);
    const gu = await admin.from("auth_guard").upsert({ user_id: t.user_id, failed_count: 0, locked_until: null, admin_lock: false });
    const cut = await cutSessions(admin, t.user_id);
    await audit(admin, { actor_id: me.user_id, action: "pin_reset", target_type: "profile", target_id: t.user_id, after: { sessions: cut.sessions } });
    if (up.error || gu.error) return json(500, { error: "PIN 초기화를 끝까지 저장하지 못했습니다. [PIN 초기화]를 한 번 더 눌러 주십시오." });
    return json(200, { ok: true, temp_pin: pin, ...cut.warn });
  }

  if (action === "unlock") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    const gu = await admin.from("auth_guard").upsert({ user_id: t.user_id, failed_count: 0, locked_until: null, admin_lock: false });
    if (gu.error) return json(500, { error: "잠금을 풀지 못했습니다. 잠시 뒤 다시 눌러 주십시오." });
    await audit(admin, { actor_id: me.user_id, action: "unlock", target_type: "profile", target_id: t.user_id });
    return json(200, { ok: true });
  }

  // [2026-12-02] 가입 신청 승인 · 거절. 부서장은 자기 부서 신청만(target 검사), 부서 바꾸기·부서장 지정은 SYSTEM OWNER만
  if (action === "approve") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (!t.pending) return json(400, { error: "승인 대기 중인 신청이 아닙니다." });
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { active: true, pending: false, approved_at: now, approved_by: me.user_id, updated_at: now };
    if (b.title !== undefined) patch.title = clean(b.title, 30);
    if (isLead) {   // 책임자는 일반 직함만 준다. 청소표 이름(574)은 승인과 함께 저장(승인 뒤에는 그 계정을 고칠 수 없으므로)
      if (/팀장|총괄|관리자|부서장|책임/.test(String(patch.title || ""))) return json(403, { error: "이 직함은 부서장이나 SYSTEM OWNER만 줄 수 있습니다." });
      if (myCode === "HK" && b.clean_name !== undefined) patch.clean_name = clean(b.clean_name, 20) || null;
    }
    if (isSuper && b.dept_code) { const d = await dept(clean(b.dept_code, 8)); if (!d || d.code === "MG") return json(400, { error: "부서를 다시 골라 주십시오." }); patch.dept_id = d.id; }
    if (isSuper && b.role === "dept_admin") patch.role = "dept_admin";
    if (hkHeadB && !t.home_b) patch.home_b = hkHeadB;   // 0061: 담당 동 없이 신청한 키핑 직원은 승인한 부서장의 동으로(누름 0, 원칙 1)
    const up = await admin.from("profiles").update(patch).eq("user_id", t.user_id).eq("pending", true);
    if (up.error) return json(500, { error: "승인하지 못했습니다." });
    await admin.from("auth_guard").upsert({ user_id: t.user_id, failed_count: 0, locked_until: null, admin_lock: false });
    await audit(admin, { actor_id: me.user_id, action: "signup_approve", target_type: "profile", target_id: t.user_id, before: { dept_id: t.dept_id }, after: patch });
    await nameFill(admin);
    return json(200, { ok: true });
  }
  if (action === "reject") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (!t.pending) return json(400, { error: "승인 대기 중인 신청만 거절할 수 있습니다. 쓰던 직원은 비활성화·삭제를 쓰십시오." });
    const d = (await admin.from("departments").select("code").eq("id", t.dept_id).maybeSingle()).data;
    const del = await admin.from("profiles").delete().eq("user_id", t.user_id).eq("pending", true);
    if (del.error) return json(500, { error: "거절하지 못했습니다." });
    await admin.auth.admin.deleteUser(t.user_id).catch(() => {});
    await audit(admin, { actor_id: me.user_id, action: "signup_reject", target_type: "profile", target_id: t.user_id, before: { login_id: t.login_id, name: t.name, dept: d?.code } });
    return json(200, { ok: true });
  }

  if (action === "set_active") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (t.pending) return json(400, { error: "가입 신청은 '승인' 또는 '거절'로 처리해 주십시오." });
    if (t.user_id === me.user_id) return json(400, { error: "본인 계정은 비활성화할 수 없습니다." });
    const active = b.active === true;
    // 다시 쓰게 하면 삭제 예정도 함께 풀린다(삭제 되돌리기와 같은 결과)
    const up = await admin.from("profiles").update({ active, deactivated_at: active ? null : new Date().toISOString(), deactivated_by: active ? null : me.user_id, updated_at: new Date().toISOString(), ...(active ? { delete_at: null, delete_by: null } : {}) }).eq("user_id", t.user_id);
    if (up.error) return json(500, { error: active ? "다시 쓰게 바꾸지 못했습니다. 잠시 뒤 다시 눌러 주십시오." : "비활성화하지 못했습니다. 이 직원은 아직 로그인할 수 있습니다. 다시 눌러 주십시오." });
    if (active && t.delete_at) await audit(admin, { actor_id: me.user_id, action: "staff_delete_cancelled", target_type: "profile", target_id: t.user_id, before: { delete_at: t.delete_at }, after: null });
    // 비활성화 시 이미 로그인된 기기도 끊는다
    const cut = active ? null : await cutSessions(admin, t.user_id);
    await audit(admin, { actor_id: me.user_id, action: active ? "staff_activate" : "staff_deactivate", target_type: "profile", target_id: t.user_id, before: { active: t.active }, after: { active, ...(cut ? { sessions: cut.sessions } : {}) } });
    return json(200, { ok: true, ...cut?.warn });
  }

  // 직원 삭제(0039, 결정 67 = 가): 바로 지우지 않고 비활성 + 30일 뒤 삭제 예정. 로그인된 기기는 끊는다.
  //   30일 안에는 "삭제 되돌리기"(undelete)로 다시 쓸 수 있다. 30일이 지나면 DB 예약 작업(private.staff_purge, 매일 04:30)이
  //   계정(로그인)과 직원 정보를 지우고 audit_logs에 staff_delete를 남긴다. 업무 기록과 작성자 이름은 그대로 남는다.
  if (action === "delete") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (t.user_id === me.user_id) return json(400, { error: "본인 계정은 삭제할 수 없습니다." });
    if (t.role === "super_admin") return json(403, { error: "프로그램 관리자 계정은 삭제할 수 없습니다." });
    if (t.pending) return json(400, { error: "가입 신청은 '거절'로 처리해 주십시오." });
    if (t.delete_at) return json(400, { error: "이미 삭제 예정인 직원입니다." });
    const now = new Date(), at = new Date(now.getTime() + DELETE_DAYS * 86400000).toISOString();
    const up = await admin.from("profiles").update({ active: false, deactivated_at: now.toISOString(), deactivated_by: me.user_id, delete_at: at, delete_by: me.user_id, updated_at: now.toISOString() }).eq("user_id", t.user_id);
    if (up.error) return json(500, { error: "삭제 예정으로 바꾸지 못했습니다." });
    const cut = await cutSessions(admin, t.user_id);
    const d = (await admin.from("departments").select("code").eq("id", t.dept_id).maybeSingle()).data;
    await audit(admin, { actor_id: me.user_id, action: "staff_delete_scheduled", target_type: "profile", target_id: t.user_id, before: { login_id: t.login_id, name: t.name, title: t.title, dept: d?.code, role: t.role, active: t.active }, after: { delete_at: at, sessions: cut.sessions } });
    return json(200, { ok: true, delete_at: at, ...cut.warn });
  }
  // 삭제 되돌리기: 삭제 예정(30일 안)인 직원을 다시 쓰게 한다. 권한은 삭제와 같다(OWNER · 그 부서 부서장)
  if (action === "undelete") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (!t.delete_at) return json(400, { error: "삭제 예정인 직원이 아닙니다." });
    const up = await admin.from("profiles").update({ active: true, deactivated_at: null, deactivated_by: null, delete_at: null, delete_by: null, updated_at: new Date().toISOString() }).eq("user_id", t.user_id).not("delete_at", "is", null);
    if (up.error) return json(500, { error: "되돌리지 못했습니다." });
    await audit(admin, { actor_id: me.user_id, action: "staff_delete_cancelled", target_type: "profile", target_id: t.user_id, before: { delete_at: t.delete_at }, after: { active: true } });
    return json(200, { ok: true });
  }

  if (action === "move_dept" || action === "set_role") {
    if (!isSuper) return json(403, { error: "프로그램 관리자만 할 수 있습니다." });
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (t.user_id === me.user_id) return json(400, { error: "본인 권한·부서는 여기서 바꿀 수 없습니다." });
    let patch: Record<string, unknown>;
    if (action === "move_dept") { const d = await dept(clean(b.dept_code, 8)); if (!d) return json(400, { error: "부서를 찾지 못했습니다." }); patch = { dept_id: d.id }; }
    else { if (!["staff", "dept_admin"].includes(String(b.role))) return json(400, { error: "권한 값이 올바르지 않습니다." }); patch = { role: b.role }; }
    if (t.lead) patch.lead = false;   // 0025: 부서장이 되거나 다른 부서로 가면 책임 매니저 표시를 끈다(새 부서에서 다시 지정)
    const up = await admin.from("profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", t.user_id);
    if (up.error) return json(500, { error: SAVE_FAIL });
    await audit(admin, { actor_id: me.user_id, action: action === "move_dept" ? "staff_move_dept" : "staff_set_role", target_type: "profile", target_id: t.user_id, before: action === "move_dept" ? { dept_id: t.dept_id } : { role: t.role }, after: patch });
    return json(200, { ok: true });
  }

  // [2026-12-03 0025] 책임 매니저 지정·해제: 부서장 = 자기 부서 매니저(target 검사), SYSTEM OWNER = 전체
  if (action === "set_lead") {
    const t = await target(b.user_id); if (t instanceof Response) return t;
    if (t.role !== "staff") return json(400, { error: "매니저(일반 직원)만 책임 매니저로 지정할 수 있습니다." });
    if (t.pending) return json(400, { error: "가입 승인 뒤에 지정해 주십시오." });
    const lead = b.lead === true;
    if (!!t.lead === lead) return json(200, { ok: true });
    const up = await admin.from("profiles").update({ lead, updated_at: new Date().toISOString() }).eq("user_id", t.user_id);
    if (up.error) return json(500, { error: "저장하지 못했습니다." });
    await audit(admin, { actor_id: me.user_id, action: "staff_set_lead", target_type: "profile", target_id: t.user_id, before: { lead: !!t.lead }, after: { lead } });
    return json(200, { ok: true });
  }

  if (action === "settings") {
    if (!isSuper) return json(403, { error: "프로그램 관리자만 할 수 있습니다." });
    const patch: Record<string, unknown> = {};
    if (b.idle_logout_min !== undefined) { const m = Math.round(Number(b.idle_logout_min)); if (!(m >= 1 && m <= 1440)) return json(400, { error: "자동 로그아웃은 1~1440분입니다." }); patch.idle_logout_min = m; }
    if (b.otp_required !== undefined) patch.otp_required = b.otp_required === true;
    if (b.legacy_dept_login !== undefined) patch.legacy_dept_login = b.legacy_dept_login === true;
    if (!Object.keys(patch).length) return json(400, { error: "바꿀 내용이 없습니다." });
    const up = await admin.from("app_settings").update({ ...patch, updated_at: new Date().toISOString(), updated_by: me.user_id }).eq("branch_id", BRANCH);
    if (up.error) return json(500, { error: SAVE_FAIL });
    await audit(admin, { actor_id: me.user_id, action: "settings_update", target_type: "app_settings", target_id: BRANCH, before: set, after: patch });
    return json(200, { ok: true });
  }

  return json(400, { error: "알 수 없는 요청입니다." });

  // 직원 만들기: Auth 계정(내부 이메일) + 임시 PIN + 프로필. 프로필 저장이 실패하면 Auth 계정을 지워 반쪽 계정을 남기지 않는다
  async function createStaff(b: Record<string, unknown>, deptCode: string, role: string, actorId: string): Promise<Response> {
    const name = clean(b.name, 40), title = clean(b.title, 30);
    // 아이디를 따로 적지 않으면 이름이 아이디
    const loginId = normId(clean(b.login_id, 40) || name);
    if (!name) return json(400, { error: "이름을 적어 주십시오." });
    if (!title) return json(400, { error: "직급을 골라 주십시오." });
    if (!ID_RE.test(loginId)) return json(400, { error: ID_MSG });
    const hb = deptCode === "HK" ? await homeB(admin, b.home_b) : null; if (hb instanceof Error) return json(400, { error: hb.message });   // 0061
    const d = await dept(deptCode); if (!d) return json(400, { error: "부서를 찾지 못했습니다." });
    const { count } = await admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("branch_id", BRANCH).eq("login_id", loginId);
    if (count) return json(409, { error: ID_DUP });
    const email = crypto.randomUUID() + "@" + EMAIL_DOMAIN;
    const { data: cu, error: ce } = await admin.auth.admin.createUser({ email, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true, app_metadata: { branch: BRANCH, kind: "staff" } });
    if (ce || !cu.user) return json(500, { error: "계정을 만들지 못했습니다." });
    const uid = cu.user.id, pin = randomPin();
    const up = await admin.auth.admin.updateUserById(uid, { password: await derivePassword(admin, uid, pin, PEPPER_VERSION) });
    const ins = up.error ? up : await admin.from("profiles").insert({ user_id: uid, branch_id: BRANCH, login_id: loginId, auth_email: email, name, title, dept_id: d.id, role, home_b: hb, must_change_pin: true, pepper_version: PEPPER_VERSION, created_by: actorId });
    if (ins.error) { await admin.auth.admin.deleteUser(uid).catch(() => {}); return json(500, { error: "직원 정보를 저장하지 못했습니다." }); }
    await admin.from("auth_guard").insert({ user_id: uid });
    await audit(admin, { actor_id: actorId, action: role === "super_admin" ? "bootstrap_super_admin" : "staff_create", target_type: "profile", target_id: uid, after: { login_id: loginId, name, title, dept: d.code, role, home_b: hb } });
    return json(200, { ok: true, user_id: uid, login_id: loginId, temp_pin: pin });
  }
});
