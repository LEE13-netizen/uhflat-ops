// 0041 서버 함수 연습 실행 — 끌어오기(pull) 방식(SYNC_MODE = "pull", 설계 14-8 전환용으로 남긴 경로). 보내기(기본)는 gsheet-fn-smoke.ts.
//   구글 · Supabase를 흉내 낸 응답으로 처음부터 끝까지 한 번 돌린다.
//   진짜 구글 · Supabase에 연결하지 않는다(모든 바깥 요청을 이 파일이 가로챔). 열쇠는 실행할 때 새로 만든 시험용 열쇠.
//   준비: node tools/qa/gsheet-adapter-test.js <저장소> 를 GSHEET_FIXTURE_OUT=<파일> 과 함께 돌려 가짜 청소표 응답 파일을 만든다.
//   실행: GSHEET_FIXTURE=<그 파일> deno run --allow-env --allow-read --allow-net=registry.npmjs.org tools/qa/gsheet-fn-smoke.ts
//   (run-all에는 넣지 않음 — Deno가 필요. PR · 서버 함수를 고칠 때 손으로 돌린다)
const fx = JSON.parse(await Deno.readTextFile(Deno.env.get("GSHEET_FIXTURE")!));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };

// 시험용 열쇠(실행마다 새로 — 저장소에 두지 않음)
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pk = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey))));
const PROD = "https://vtlzettgvppkjrvipvyj.supabase.co", STG = "https://vgdavojjtfchdlfzngtk.supabase.co";
const env: Record<string, string> = {
  SUPABASE_URL: PROD, SUPABASE_SERVICE_ROLE_KEY: "test-service", SUPABASE_ANON_KEY: "test-anon",
  GOOGLE_SA_JSON: JSON.stringify({ client_email: "reader@test.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\n" + pk + "\n-----END PRIVATE KEY-----\n" }),
  GDRIVE_CLEAN_FOLDER: "ROOT", SYNC_CALL_SECRET: "cron-secret", OPS_FAKE_NAMES: "1", SYNC_MODE: "pull",
};
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

// ---- 바깥 요청 가로채기 ----
const KST = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const today = KST(Date.now()), mmdd = today.slice(5, 7) + today.slice(8, 10);
const state: any = { file_id: null, file_modified: null, layout: null };
let seen: any = null, modified = "2026-12-08T01:00:00Z", headerBreak = false, sheetDate = today;
const calls: { rpc: string; body: any }[] = [], ranges: string[][] = [];
let jwt = "", drive403 = false, noFiles = false, rootHidden = false;
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const serial = (iso: string) => (Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init), u = new URL(req.url);
  if (u.hostname === "registry.npmjs.org") return realFetch(input, init);
  if (u.hostname === "oauth2.googleapis.com") { jwt = new URLSearchParams(await req.text()).get("assertion") || ""; return J({ access_token: "gtok" }); }
  if (u.hostname === "www.googleapis.com" && u.pathname === "/drive/v3/files") {
    if (drive403) return J({ error: { message: "secret detail " + fx.secret.phone } }, 403);
    if (noFiles) return J({ files: [] });
    return J({ files: [{ id: "FILE1", name: mmdd + " 청소표", createdTime: new Date(Date.now() - 3600e3).toISOString(), modifiedTime: modified, parents: ["M12"] }] });
  }
  if (u.hostname === "www.googleapis.com" && u.pathname === "/drive/v3/files/M12") return J({ id: "M12", parents: ["ROOT"] });
  if (u.hostname === "www.googleapis.com" && u.pathname === "/drive/v3/files/ROOT") return rootHidden ? J({ error: {} }, 404) : J({ id: "ROOT" });
  if (u.hostname === "sheets.googleapis.com") {
    const rs = u.searchParams.getAll("ranges"); ranges.push(rs);
    const resp = JSON.parse(JSON.stringify(fx.responses[rs.join("|")] || { valueRanges: [] }));
    for (const v of resp.valueRanges) {                                   // 날짜 칸을 오늘로(가짜 청소표는 고정 날짜)
      if (/!A1:F5$/.test(v.range) && v.values && v.values[1]) v.values[1][1] = serial(sheetDate);
      if (headerBreak && /!A12:R12$/.test(v.range)) v.values[0].splice(8, 0, "새 칸");
    }
    return J(resp);
  }
  if (u.hostname.endsWith(".supabase.co")) {
    if (u.pathname === "/auth/v1/user") {                                 // 로그인 토큰 → 계정(흉내)
      const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (t === "tok-fo") return J({ id: "u-fo", aud: "authenticated", role: "authenticated" });
      if (t === "tok-hk") return J({ id: "u-hk", aud: "authenticated", role: "authenticated" });
      return J({ message: "bad jwt" }, 401);
    }
    if (u.pathname === "/rest/v1/sync_state") return J(state);
    if (u.pathname === "/rest/v1/ops_docs") return J({ data: { buildings: [] } });
    const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname);
    if (m) {
      const body = await req.json(); calls.push({ rpc: m[1], body });
      if (m[1] === "gsheet_try_start") return J(true);
      if (m[1] === "gsheet_call_ok") return J(body.p_secret === "vault-secret-0123456789");   // Vault 비교 흉내(실제 비교는 0041 SQL 시험)
      if (m[1] === "gsheet_may_trigger") return J(body.p_uid === "u-fo");   // 프론트 = 허용, 키핑 일반 = 거절(실제 판정은 0041 SQL 시험)
      if (m[1] === "gsheet_seen_get") return J(seen);
      if (m[1] === "gsheet_sync_mark") return J(null);
      if (m[1] === "gsheet_apply_clean") { seen = body.p.seen; state.file_id = body.p.file.id; state.file_modified = body.p.file.modified; return J({ changed: body.p.changes.length, reverted: 0 }); }
    }
    return J({ message: "흉내 없음 " + u.pathname }, 404);
  }
  throw new Error("가로채지 않은 바깥 요청: " + u.hostname);
}) as typeof fetch;

// Deno.serve를 가로채 처리 함수를 받는다
let handler: (r: Request) => Promise<Response> = null as any;
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown() {} }; };
await import("../../supabase/functions/gsheet-sync/index.ts");
const call = async (h: Record<string, string> = { "x-sync-secret": "cron-secret" }) => (await handler(new Request("http://x/", { method: "POST", headers: h }))).json();
const last = (n: string) => calls.filter(c => c.rpc === n).pop();

// 1) 예약 작업 → 처음 반영
let r = await call();
const ap = last("gsheet_apply_clean")?.body.p;
ok(r.status === "ok" && !!ap && ap.date === today, "예약 작업(비밀 머리글): 오늘 파일 찾고 읽고 저장 1번 — " + JSON.stringify(r));
const hdr = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
ok(hdr.scope === "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly" && jwt.split(".").length === 3, "구글 로그인: 읽기 전용 두 범위만 · 서명된 JWT");
const all = ranges.flat();
ok(all.every(a => /^'청소표\((본관|신관)\)'!/.test(a)) && !all.some(a => /!(P|Q|R)13|!E13|!M13|!N13|!O13|!A(6|7|8|9|10|11):/.test(a)), "Sheets 요청 범위: 두 탭 · 허용 열만(비번 · 연락처 · 6~11행 없음)");
ok(ap && ap.set.assign["main-208"] === "박가짜 / 최가짜" && ap.set.requests["main-208"].from === "11:00", "운영 주소: 비밀 OPS_FAKE_NAMES가 \"1\"이어도 실제 담당 이름 그대로(이름 바꾸기 꺼짐)");
const pj = JSON.stringify(ap);
ok(!Object.values(fx.secret).some((v: any) => pj.includes(String(v))) && !/정비 부탁|수건 4장|퇴실 완료|문자 주세요|\(연락처\)/.test(pj), "DB에 넘긴 값: 비번 · 연락처 · 메모 글 없음(시간대만)");
ok(ap.revert.length === 0, "그 날짜 첫 반영: 되돌림 없음");

// 2) 같은 수정 시각 → 시트 안 읽음
const n0 = ranges.length; r = await call();
ok(r.status === "nochange" && ranges.length === n0 && last("gsheet_sync_mark")?.body.p.status === "nochange", "파일 수정 시각 같음 → 시트를 읽지 않고 \"변경 없음\"(성공으로 표시)");

// 3) 부르는 사람 확인
r = await call({});
ok(r.error === "로그인이 필요합니다", "비밀도 로그인도 없으면 401");
r = await call({ "x-sync-secret": "wrong" });
ok(r.error === "로그인이 필요합니다", "틀린 비밀 → 401");
r = await call({ "x-sync-secret": "cron-secre" }); const r2 = await call({ "x-sync-secret": "cron-secret-x" }); const r3 = await call({ "x-sync-secret": "" });
ok([r, r2, r3].every(x => x.error === "로그인이 필요합니다"), "비밀 앞부분만 · 뒤에 더 붙임 · 빈 값 → 401(길이까지 비교하는 일정 시간 비교)");

// 3-1) 함수 비밀이 없으면 Vault 값으로 확인(시험 DB 실제 배치)
Deno.env.delete("SYNC_CALL_SECRET");
r = await call({ "x-sync-secret": "vault-secret-0123456789" }); const rv = await call({ "x-sync-secret": "cron-secret" });
ok(r.status !== undefined && r.why === "cron" && rv.error === "로그인이 필요합니다" && last("gsheet_call_ok")?.body.p_secret === "cron-secret", "함수 비밀 없음: Vault 비밀과 같으면 실행, 다르면 401(DB 함수로 비교)");
Deno.env.set("SYNC_CALL_SECRET", "cron-secret");

// 4) 시트 고침 + 머리글 칸이 끼면 멈춤(값 숨김)
modified = "2026-12-08T02:00:00Z"; headerBreak = true; r = await call();
const mk = last("gsheet_sync_mark")?.body.p;
ok(r.status === "fail" && r.code === "header" && mk?.code === "header" && !JSON.stringify(mk).includes(fx.secret.phone), "칸이 끼면 저장 없이 멈춤 · 실패 표시(값 없음): " + r.msg);
headerBreak = false;

// 5) 날짜 칸을 안 바꾼 파일 → 저장 안 함
sheetDate = KST(Date.now() - 864e5); r = await call();
ok(r.status === "fail" && r.code === "datediff", "파일 이름 날짜 ≠ 시트 날짜 칸 → 저장 안 함");
sheetDate = today;

// 6) 시험 프로젝트 + 비밀 → 이름 바꾸기
Deno.env.set("SUPABASE_URL", STG); modified = "2026-12-08T03:00:00Z"; seen = null; r = await call();
const ap2 = last("gsheet_apply_clean")?.body.p;
ok(r.status === "ok" && ap2 && Object.values(ap2.set.assign).every((v: any) => /^직원\d+( \/ 직원\d+)*$/.test(v)) && !JSON.stringify(ap2).includes("가짜"), "시험 프로젝트 + 비밀 \"1\": 담당 이름 → 직원n(사람 이름이 시험 DB로 가지 않음)");

// 7) 로그인 경로([지금 반영]): 권한 함수가 통과시킬 때만 실행
const nApply = calls.filter(c => c.rpc === "gsheet_apply_clean").length, nTry = calls.filter(c => c.rpc === "gsheet_try_start").length;
let res = await handler(new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer tok-hk" } }));
let b = await res.json();
ok(res.status === 403 && /키핑 부서장/.test(b.error) && calls.filter(c => c.rpc === "gsheet_try_start").length === nTry, "로그인 경로 · 권한 없음(키핑 일반): 403, 실행 시작도 안 함");
res = await handler(new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer tok-bad" } }));
ok(res.status === 401, "로그인 경로 · 틀린 토큰: 401");
modified = "2026-12-08T04:00:00Z";
res = await handler(new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer tok-fo" } }));
b = await res.json();
ok(res.status === 200 && b.why === "button" && calls.filter(c => c.rpc === "gsheet_apply_clean").length === nApply + 1, "로그인 경로 · 권한 있음(프론트): [지금 반영] 실행");
ok(last("gsheet_apply_clean")?.body.p.why === "button", "반영 기록에 누가 불렀는지(button) 남김");

// 8) 실패 응답에 시트 내용 0 — 구글 오류 글(흉내에 전화번호를 넣어 둠)도 그대로 내보내지 않음
drive403 = true; b = await call(); drive403 = false;
const failMark = last("gsheet_sync_mark")?.body.p;
ok(b.status === "fail" && b.code === "perm" && !JSON.stringify(b).includes(fx.secret.phone) && !JSON.stringify(failMark).includes(fx.secret.phone), "구글 403: 실패 응답 · 실패 기록에 구글 오류 원문(값) 없음");
const outs = calls.filter(c => c.rpc === "gsheet_sync_mark").map(c => JSON.stringify(c.body));
ok(outs.every(o => !Object.values(fx.secret).some((v: any) => o.includes(String(v))) && !/정비 부탁|수건 4장|문자 주세요|박가짜|김가짜/.test(o)), "모든 실패 · 변경 없음 기록에 비번 · 연락처 · 메모 · 이름 0");

// 9) 파일 없음 vs 공유 안 됨 구분
noFiles = true; b = await call(); const b1 = b; rootHidden = true; b = await call(); noFiles = false; rootHidden = false;
ok(b1.code === "nofile" && b.code === "share" && /공유/.test(b.msg), "파일이 없을 때: 상위 폴더가 보이면 \"파일 없음\", 안 보이면 \"공유 확인\"으로 구분");

console.log(fail ? "0041 서버 함수 연습 실행: 실패 " + fail : "0041 서버 함수 연습 실행: 통과");
Deno.exit(fail ? 1 : 0);
