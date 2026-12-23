// 서버 함수 staff-admin · login · change-pin 연습 실행(2026-12-23) — 저장이 안 됐는데 「됨」으로 답하지 않는지, 잠긴 계정 · 실패 세기가 맞는지.
//   진짜 Supabase에 연결하지 않는다(바깥 요청은 이 파일이 가로챔). 가짜 계정만.
//   실행: deno run --allow-env --allow-read --allow-net=registry.npmjs.org tools/qa/staff-fn-smoke.ts   (run-all에는 넣지 않음 — Deno가 필요. 서버 함수를 고칠 때 손으로 돌린다)
let fail = 0; const ok = (c: boolean, m: string) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };
for (const [k, v] of Object.entries({ SUPABASE_URL: "https://vgdavojjtfchdlfzngtk.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "test-service", SUPABASE_ANON_KEY: "test-anon" })) Deno.env.set(k, v);
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const own = { user_id: "00000000-0000-0000-0000-0000000000a1", login_id: "own", name: "가짜오너", title: "", dept_id: "d1", role: "super_admin", active: true, pending: false, branch_id: "SEOCHO", auth_email: "a@x", pepper_version: 1 };
const stf = { ...own, user_id: "00000000-0000-0000-0000-0000000000b2", login_id: "stf", name: "가짜직원", role: "staff", auth_email: "b@x" };
let sess: number | null = 2, broken = "", guard: any = null, hasFn = true, pinOk = true, me = own; const log: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const r = new Request(input, init), u = new URL(r.url), body = r.method === "GET" || r.method === "HEAD" ? null : await r.json().catch(() => null), t = u.pathname.replace("/rest/v1/", "");
  if (u.pathname === "/auth/v1/user") return J({ id: me.user_id, app_metadata: {} });
  if (u.pathname === "/auth/v1/token") { log.push("pin"); return pinOk ? J({ access_token: "a.b.c", refresh_token: "r", expires_in: 3600, token_type: "bearer", user: { id: stf.user_id } }) : J({ error: "invalid_grant", error_description: "x" }, 400); }
  if (u.pathname.startsWith("/auth/v1/admin/users/")) { log.push("auth:" + r.method); return J({ id: stf.user_id }); }
  if (t === "rpc/ops_pin_pepper") return J("pepper");
  if (t === "rpc/staff_sessions_end") { log.push("cut:" + body.p_uid); return sess === null ? J({ code: "PGRST202", message: "none" }, 404) : J(sess); }
  if (t === "rpc/login_ip_count" || t === "rpc/login_ip_fail_add") return J(0);
  if (t === "rpc/login_fail_add") { log.push("fail_add"); if (!hasFn) return J({ code: "PGRST202", message: "none" }, 404); guard = { ...(guard || {}), failed_count: ((guard || {}).failed_count || 0) + 1 }; const n = guard.failed_count, lk = n >= 10 && (n - 10) % 5 === 0; return J({ failed: n, until: lk ? "2099-01-01T00:00:00Z" : null, locked: lk }); }
  if (r.method === "GET") {
    if (t === "profiles") { const id = (u.searchParams.get("user_id") || "").slice(3), lid = (u.searchParams.get("login_id") || "").slice(3); if (broken === "list" && !id && !lid) return J({ message: "x" }, 500); const L = [own, stf].filter(p => (!id || p.user_id === id) && (!lid || p.login_id === lid)); return J((r.headers.get("accept") || "").includes("vnd.pgrst.object") ? L[0] : L); }
    if (t === "auth_guard") return J(guard ? ((r.headers.get("accept") || "").includes("vnd.pgrst.object") ? guard : [guard]) : []);
    if (t === "app_settings") return J({ otp_required: false }); if (t === "departments") return J({ id: "d2", code: "HK", name: "키핑" });
  }
  if (r.method === "HEAD") return new Response(null, { headers: { "content-range": "*/0" } });
  log.push(r.method + ":" + t + (t === "audit_logs" ? ":" + body.action + ":" + JSON.stringify(body.after) : ""));
  if (broken === t) return J({ code: "XX000", message: "가짜 오류" }, 500); if (broken === "dup" && t === "profiles") return J({ code: "23505", message: "dup" }, 409);
  if (t === "auth_guard" && r.method === "POST") guard = { ...(guard || {}), ...(Array.isArray(body) ? body[0] : body) };
  return new Response(null, { status: 201 });
}) as typeof fetch;
const hs: Record<string, (r: Request) => Promise<Response>> = {}; let cur = "";
(Deno as any).serve = (h: any) => { hs[cur] = h; return {}; };
for (const n of ["staff-admin", "login", "change-pin"]) { cur = n; await import(`../../supabase/functions/${n}/index.ts`); }
const call = async (n: string, b: unknown) => { log.length = 0; const r = await hs[n](new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer a.e30.c", "x-real-ip": "203.0.113.1" }, body: JSON.stringify(b) })); return { s: r.status, ...(await r.json()) }; };
const has = (x: string) => log.some(l => l.includes(x)), U = stf.user_id;
for (const [name, b, act, tbl] of [["이름 고치기", { action: "update", user_id: U, name: "새이름" }, "staff_update", "profiles"], ["비활성화", { action: "set_active", user_id: U, active: false }, "staff_deactivate", "profiles"], ["다시 쓰기", { action: "set_active", user_id: U, active: true }, "staff_activate", "profiles"],
  ["부서 이동", { action: "move_dept", user_id: U, dept_code: "HK" }, "staff_move_dept", "profiles"], ["부서장 지정", { action: "set_role", user_id: U, role: "dept_admin" }, "staff_set_role", "profiles"], ["설정", { action: "settings", idle_logout_min: 30 }, "settings_update", "app_settings"], ["잠금 해제", { action: "unlock", user_id: U }, "unlock", "auth_guard"]] as any[]) {
  broken = ""; const a = await call("staff-admin", b); const okA = a.s === 200 && has(act); broken = tbl; const z = await call("staff-admin", b);
  ok(okA && z.s === 500 && /[가-힣]/.test(z.error) && !has("audit_logs"), `${name}: 저장되면 됨 + 기록 / 저장 오류면 500 + 한국어 안내, 기록 없음 — ${z.error}`);
}
broken = "profiles"; let r = await call("staff-admin", { action: "reset_pin", user_id: U }); ok(r.s === 500 && !r.temp_pin && has("auth:PUT") && has("pin_reset"), "PIN 초기화 마무리 오류 → 한 번 더 누르라는 안내(비밀번호가 바뀐 사실은 기록)");
broken = ""; r = await call("staff-admin", { action: "reset_pin", user_id: U }); ok(r.s === 200 && /^\d{6}$/.test(r.temp_pin), "PIN 초기화 정상");
for (const [name, b] of [["비활성화", { action: "set_active", user_id: U, active: false }], ["삭제", { action: "delete", user_id: U }], ["PIN 초기화", { action: "reset_pin", user_id: U }]] as any[]) {
  sess = 2; const a = await call("staff-admin", b), okA = a.s === 200 && !a.warn && log.includes("cut:" + U) && has('"sessions":2'); sess = null; const z = await call("staff-admin", b);
  ok(okA && z.s === 200 && /로그인 끊기 실패/.test(z.warn || "") && has('"sessions":"fail"') && (b.action !== "reset_pin" || /^\d{6}$/.test(z.temp_pin)), `${name}: 그 계정의 로그인을 끊고 수를 기록 / 못 끊으면 알림 + 기록 — ${z.warn}`);
}
sess = 2; r = await call("staff-admin", { action: "set_active", user_id: U, active: true }); ok(r.s === 200 && !has("cut:"), "다시 쓰기는 끊지 않음");
broken = "dup"; r = await call("staff-admin", { action: "update", user_id: U, login_id: "다른이름" }); ok(r.s === 409 && /같은 아이디/.test(r.error), "같은 아이디가 동시에 생김 → 같은 아이디 안내");
broken = "list"; r = await call("staff-admin", { action: "list" }); ok(r.s === 500 && !r.staff, "목록 읽기 오류 → 빈 목록이 아니라 오류"); broken = "";
me = stf; const L = { login_id: "stf", pin: "482915" }, C = { current_pin: "482915", new_pin: "739164" };
guard = { user_id: U, failed_count: 10, locked_until: new Date(Date.now() + 9 * 60000).toISOString(), admin_lock: false }; const l1 = await call("login", L), p1 = await call("change-pin", C);
ok(l1.s === 423 && p1.s === 423 && l1.error === p1.error && !has("pin"), "잠긴 계정: 로그인 · PIN 바꾸기 모두 같은 문구로 거절, PIN을 견주지 않음 — " + p1.error);
guard = { user_id: U, failed_count: 0, locked_until: null, admin_lock: true }; r = await call("change-pin", C); ok(r.s === 423 && /관리자에게/.test(r.error), "관리자 잠금도 거절");
guard = { user_id: U, failed_count: 10, locked_until: "2020-01-01T00:00:00Z", admin_lock: false }; r = await call("change-pin", C); ok(r.s === 200, "잠금 시간이 지났으면 PIN 바꾸기 됨");
pinOk = false; guard = { user_id: U, failed_count: 8, locked_until: null, admin_lock: false }; r = await call("login", L); ok(r.s === 401 && r.remaining === 1 && has("fail_add") && !has("POST:auth_guard") && has("login_fail"), "로그인 틀림: DB 함수로 세고 남은 횟수 1");
r = await call("login", L); ok(r.s === 401 && has("login_locked"), "10번째 = 잠금 기록"); guard = { user_id: U, failed_count: 1, locked_until: null, admin_lock: false }; r = await call("change-pin", C); ok(r.s === 401 && guard.failed_count === 2, "PIN 바꾸기 틀림도 같은 함수로 셈");
hasFn = false; guard = { user_id: U, failed_count: 9, locked_until: null, admin_lock: false }; r = await call("login", L); ok(r.s === 401 && guard.failed_count === 10 && Date.parse(guard.locked_until) > Date.now() && has("login_locked"), "0100 적용 전 DB: 예전 방식으로 세고 잠금도 그대로");
console.log(fail ? `실패 ${fail}` : "통과"); Deno.exit(fail ? 1 : 0);
