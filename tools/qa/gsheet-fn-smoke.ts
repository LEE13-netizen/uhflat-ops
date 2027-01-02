// 0041 서버 함수(supabase/functions/gsheet-sync/index.ts) 연습 실행 — 보내기 방식(설계 14장).
//   Apps Script(tools/gsheet-push/Code.gs)가 하는 일(plan → file → data)을 이 파일이 흉내 내 처음부터 끝까지 돌린다.
//   진짜 Supabase에 연결하지 않는다(바깥 요청은 이 파일이 가로챔). 구글은 부르지 않는다(서버가 구글을 부르면 실패로 잡음).
//   준비: node tools/qa/gsheet-adapter-test.js <저장소> 를 GSHEET_FIXTURE_OUT=<파일> 과 함께 돌려 가짜 청소표 응답 파일을 만든다.
//   실행: GSHEET_FIXTURE=<그 파일> deno run --allow-env --allow-read --allow-net=registry.npmjs.org tools/qa/gsheet-fn-smoke.ts
//   (run-all에는 넣지 않음 — Deno가 필요. PR · 서버 함수를 고칠 때 손으로 돌린다)
const fx = JSON.parse(await Deno.readTextFile(Deno.env.get("GSHEET_FIXTURE")!));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };

const PROD = "https://vtlzettgvppkjrvipvyj.supabase.co", STG = "https://vgdavojjtfchdlfzngtk.supabase.co";
const env: Record<string, string> = {
  SUPABASE_URL: PROD, SUPABASE_SERVICE_ROLE_KEY: "test-service", SUPABASE_ANON_KEY: "test-anon",
  GDRIVE_CLEAN_FOLDER: "ROOT", SYNC_CALL_SECRET: "push-secret", OPS_FAKE_NAMES: "1",
};
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

// ---- 바깥 요청 가로채기(Supabase만) ----
const KST = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const today = KST(Date.now()), mmdd = today.slice(5, 7) + today.slice(8, 10);
const state: any = { file_id: null, file_modified: null, layout: null };
// 0056 내일 청소표 흉내: 요청 줄 · 예약표 연동 상태 · 내일 객실 상태 · 객실 정보 · 방별 기준 숫자
const MKS: any = { row: null, resv: {}, rooms: {}, prop: null, refs: [] };
let seen: any = null, tryOk = true;
const calls: { rpc: string; body: any }[] = [];
let googleCalled = false, opsDocsReads = 0, inputFail = false;
const DAY = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// 0064 gsheet_make_input 흉내(실제 SQL은 tools/qa/sql/0064-make-input-test.sql)
function makeInput(date: string) {
  const sheetOf = (d: string) => ({ cleanSheet: MKS.yDate === d ? (MKS.ySheet || {}) : {}, cleanType: {} });
  const svc: Record<string, string> = {};
  (MKS.svc || []).forEach((x: any) => { const k = x.data && x.data.done && x.data.done.kind; if (k && x.id >= DAY(date, -14) && x.id < date) svc[x.id] = k; });
  return { date, rooms: MKS.rooms, y: sheetOf(DAY(date, -1)), y2: sheetOf(DAY(date, -2)), svc, prop: MKS.prop || { buildings: [], rooms: {} } };
}
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init), u = new URL(req.url);
  if (u.hostname === "registry.npmjs.org") return realFetch(input, init);
  if (/googleapis\.com$/.test(u.hostname)) { googleCalled = true; return J({ error: {} }, 500); }
  if (u.hostname.endsWith(".supabase.co")) {
    if (u.pathname === "/auth/v1/user") return /^Bearer staff-token$/.test(req.headers.get("authorization") || "") ? J({ id: "u1", aud: "authenticated" }) : J({ message: "invalid" }, 401);   // 로그인한 직원 흉내
    if (u.pathname === "/rest/v1/sync_state") return J(u.searchParams.get("source") === "eq.resv" ? MKS.resv : state);
    // 운영과 같게: service_role은 ops_docs 표를 직접 읽지 못한다(0064 배경 — 12/13 01:00 norooms). 만들기 자료는 gsheet_make_input 함수로만
    if (u.pathname === "/rest/v1/ops_docs") { opsDocsReads++; return J({ code: "42501", message: "permission denied for table ops_docs" }, 403); }
    if (u.pathname === "/rest/v1/clean_make") return J(MKS.row);
    if (u.pathname === "/rest/v1/clean_room_ref") return J(MKS.refs);
    const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname);
    if (m) {
      const body = await req.json(); calls.push({ rpc: m[1], body });
      if (m[1] === "clean_alt_input" && altMode) return altMode === "hang" ? await new Promise<Response>(() => {}) : altMode === "err" ? J({ code: "XX000", message: "가짜 오류" }, 500) : J({ names: [{ b: "main", n: "아르번" }], accts: [{ name: "아르빈", clean: "", b: "main" }], alts: [] });
      if (m[1] === "clean_alt_fill" && altMode) return J({ auto: 1, ask: 0 });
      if (m[1] === "gsheet_try_start") return J(tryOk);
      if (m[1] === "gsheet_call_ok") return J(body.p_secret === "vault-secret-0123456789");   // Vault 비교 흉내(실제 비교는 0041 SQL 시험)
      if (m[1] === "gsheet_seen_get") return J(seen);
      if (m[1] === "gsheet_make_input") return inputFail ? J({ code: "42501", message: "permission denied" }, 403) : J(makeInput(body.p_date));
      if (m[1] === "gsheet_sync_mark" || m[1] === "gsheet_make_mark") return J(null);
      if (m[1] === "gsheet_ref_put") return J(Object.keys(body.p.rooms || {}).length);
      if (m[1] === "gsheet_apply_clean") { seen = body.p.seen; state.file_id = body.p.file.id; state.file_modified = body.p.file.modified; return J({ changed: body.p.changes.length, reverted: 0 }); }
    }
    return J({ message: "흉내 없음 " + u.pathname }, 404);
  }
  throw new Error("가로채지 않은 바깥 요청: " + u.hostname);
}) as typeof fetch;

let altMode = "";   // 0122 이름 맞추기 흉내: "" = 0122 없는 DB(404)
let handler: (r: Request) => Promise<Response> = null as any;
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown() {} }; };
await import("../../supabase/functions/gsheet-sync/index.ts");
const post = async (body: unknown, h: Record<string, string> = { "x-sync-secret": "push-secret" }) => {
  const r = await handler(new Request("http://x/", { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) }));
  return Object.assign({ _status: r.status }, await r.json());
};
const last = (n: string) => calls.filter(c => c.rpc === n).pop();
const count = (n: string) => calls.filter(c => c.rpc === n).length;

// ---- 스크립트 흉내 ----
let modified = "2026-12-08T01:00:00Z", headerBreak = false, sheetDate = today;
let chain = ["M12", "Y2026", "ROOT"];
const serial = (iso: string) => (Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5;
const files = () => [{ id: "FILE1", name: mmdd + " 청소표", createdTime: new Date(Date.now() - 3600e3).toISOString(), modifiedTime: modified, parents: [chain[0]] }];
function valuesFor(ranges: { head: string[]; data: string[] }) {
  const pick = (rs: string[]) => JSON.parse(JSON.stringify((fx.responses[rs.join("|")] || { valueRanges: [] }).valueRanges));
  const vr = pick(ranges.head).concat(pick(ranges.data));
  for (const v of vr) {
    if (/!A1:F5$/.test(v.range) && v.values && v.values[1]) v.values[1][1] = serial(sheetDate);
    if (headerBreak && /!A12:R12$/.test(v.range)) v.values[0].splice(8, 0, "새 칸");
  }
  return vr.map((v: any) => ({ values: v.values || [] }));   // 스크립트는 값만 보낸다(범위 글자는 서버 것)
}
async function script(tamper?: (vals: any[]) => any[]) {
  const plan = await post({ step: "plan" });
  const fl = files(), chains = { FILE1: chain };
  const r = await post({ step: "file", files: fl, chains });
  if (r.status !== "need") return { plan, file: r } as any;
  let vals = valuesFor(r.ranges);
  if (tamper) vals = tamper(vals);
  const d = await post({ step: "data", files: fl, chains, values: vals });
  return { plan, file: r, data: d } as any;
}

// 1) 처음 반영
let s = await script();
const ap = last("gsheet_apply_clean")?.body.p;
ok(s.plan.status === "plan" && s.plan.q.includes(mmdd + " 청소표") && /parents/.test(s.plan.fields), "plan: 오늘 파일 검색식(이름) · 받을 칸(id · 이름 · 시각 · 상위 폴더)");
const all = [...s.file.ranges.head, ...s.file.ranges.data];
ok(s.file.status === "need" && all.every((a: string) => /^'청소표\((본관|신관)\)'!/.test(a)) && !all.some((a: string) => /!(P|Q|R)13|!E13|!M13|!N13|!O13|!A(6|7|8|9|10|11):/.test(a)), "file: 바뀐 파일 → 읽을 칸 = 두 탭 · 허용 열만(비번 · 연락처 · 6~11행 없음)");
ok(s.data?.status === "ok" && !!ap && ap.date === today && ap.why === "push", "data: 해석 · 저장 1번(why = push) — " + JSON.stringify(s.data));
ok(ap && ap.set.assign["main-208"] === "박가짜 / 최가짜" && ap.set.requests["main-208"].from === "11:00", "운영 주소: 실제 담당 이름 그대로(이름 바꾸기 꺼짐)");
const pj = JSON.stringify({ ...ap, set: { ...ap.set, memoTxt: {} } }), mt = ap.set.memoTxt || {};
ok(!Object.values(fx.secret).some((v: any) => pj.includes(String(v))) && !/정비 부탁|수건 4장|퇴실 완료|문자 주세요|\(연락처\)/.test(pj), "DB에 넘긴 값: 비번 · 연락처 없음 · 메모 글은 memoTxt에만");
ok(Object.keys(mt).length > 0 && !Object.values(fx.secret).some((v: any) => JSON.stringify(mt).includes(String(v))), "메모 글(0118 · 결정 596): " + Object.keys(mt).length + "실, 비번 · 연락처 칸 값 없음");
ok(!googleCalled, "서버는 구글을 부르지 않음(보내기 방식)");
ok(count("clean_alt_input") === 1 && count("clean_alt_fill") === 0, "0122(632) 없는 DB: 이름 맞추기를 한 번 물어보고 넘어감 · 반영은 성공");
for (const [md, w] of [["on", "켜짐"], ["err", "읽기 오류"], ["hang", "답 없음"]]) {
  altMode = md; seen = null; modified = new Date(Date.parse(modified) + 1000).toISOString(); const n0 = count("gsheet_apply_clean"), f0 = count("clean_alt_fill"), t0 = Date.now(), r = await script();
  const order = calls.map(c => c.rpc); ok(r.data?.status === "ok" && count("gsheet_apply_clean") === n0 + 1 && count("clean_alt_fill") - f0 === (md === "on" ? 1 : 0) && order.lastIndexOf("gsheet_apply_clean") < order.lastIndexOf("clean_alt_input") && Date.now() - t0 < 6000, `이름 맞추기 ${w}: 청소표 반영은 먼저 끝나고 결과도 같음(${Date.now() - t0}ms)`);
}
altMode = "";

// 2) 같은 수정 시각 → 시트 안 읽음
let nApply = count("gsheet_apply_clean"); s = await script();
ok(s.file.status === "nochange" && !s.data && count("gsheet_apply_clean") === nApply && last("gsheet_sync_mark")?.body.p.status === "nochange", "수정 시각 같음 → 읽을 칸을 주지 않고 \"변경 없음\"(성공으로 표시)");

// 2-1) 전체재실 마침(ok)은 그날 09:00(한국)부터만 올림 — 새벽에 읽은 어제 표 복사본의 완료 표시가 오늘 완료로 굳지 않게(2026-12-23)
{
  const real = Date.now, at = (h: string) => Date.parse(today + "T" + h + ":00+09:00");
  const oks = () => Object.values(last("gsheet_ref_put")!.body.p.rooms).filter((v: any) => v.ok).length, us = () => Object.values(last("gsheet_ref_put")!.body.p.rooms).filter((v: any) => typeof v.u === "number").length;
  const keep = [state.file_id, state.file_modified], keepSeen = seen, R: number[][] = [];
  for (const h of ["00:16", "08:59", "09:00"]) { Date.now = () => at(h); state.file_modified = null; const n = count("gsheet_ref_put"); s = await script(); R.push([oks(), us(), count("gsheet_ref_put") - n]); }
  Date.now = real; [state.file_id, state.file_modified] = keep; seen = keepSeen;
  ok(R.every(x => x[2] === 1) && R[0][0] === 0 && R[1][0] === 0 && R[2][0] > 0 && R[0][1] > 0 && R[0][1] === R[2][1], "00:16 · 08:59 읽기 = 마침 0건(기준 숫자는 그대로), 09:00 읽기 = 마침 " + R[2][0] + "건");
}

// 3) 부르는 사람 확인
const heads: Record<string, string>[] = [{}, { "x-sync-secret": "wrong" }, { "x-sync-secret": "push-secre" }, { "x-sync-secret": "push-secret-x" }, { "x-sync-secret": "" }, { Authorization: "Bearer tok-fo" }];
const bad = []; for (const h of heads) bad.push(await post({ step: "plan" }, h));
ok(bad.every(x => x._status === 401), "비밀 없음 · 틀림 · 앞부분만 · 더 붙임 · 빈 값 · 로그인 토큰만 → 401([지금 반영] 경로 없음)");
Deno.env.delete("SYNC_CALL_SECRET");
const v1 = await post({ step: "plan" }, { "x-sync-secret": "vault-secret-0123456789" }), v2 = await post({ step: "plan" });
ok(v1._status === 200 && v2._status === 401, "함수 비밀 없음: Vault 값과 같으면 통과, 다르면 401");
Deno.env.set("SYNC_CALL_SECRET", "push-secret");

// 4) 머리글 칸이 끼면 멈춤(값 숨김)
modified = "2026-12-08T02:00:00Z"; headerBreak = true; s = await script(); headerBreak = false;
const mk = last("gsheet_sync_mark")?.body.p;
ok(s.data?.status === "fail" && s.data.code === "header" && mk?.code === "header" && !JSON.stringify(mk).includes(fx.secret.phone), "칸이 끼면 저장 없이 멈춤 · 실패 표시(값 없음): " + s.data?.msg);

// 5) 날짜 칸 안 바꾼 파일
sheetDate = KST(Date.now() - 864e5); s = await script(); sheetDate = today;
ok(s.data?.status === "fail" && s.data.code === "datediff", "파일 이름 날짜 ≠ 시트 날짜 칸 → 저장 안 함");
// 5-1) 결정 236 = 다: 날짜 칸만 틀리고 내용이 오늘 예약표와 맞으면 반영(경고는 함수 기록), 많이 다르면 멈춤 "copied"
{
  const kinds = (ap && ap.set.cleanSheet) || {};
  const okRooms: any = {}, badRooms: any = {};
  Object.entries(kinds).forEach(([id, k]: [string, any]) => { okRooms[id] = { clean: k }; badRooms[id] = { clean: k === "객실청소" ? "재실청소" : "객실청소" }; });
  const keep = { rooms: MKS.rooms, resv: MKS.resv };
  MKS.resv = { last_ok_at: new Date(Date.now() - 300e3).toISOString(), hold_at: null };
  MKS.rooms = okRooms; nApply = count("gsheet_apply_clean"); modified = "2026-12-08T01:10:00Z"; sheetDate = KST(Date.now() - 864e5); s = await script();
  ok(Object.keys(okRooms).length > 0 && /^(ok|nochange)$/.test(s.data?.status) && count("gsheet_apply_clean") === nApply + 1, "날짜 칸만 틀림 + 내용이 오늘 예약표와 맞음 → 반영(" + s.data?.status + ")");
  MKS.rooms = badRooms; modified = "2026-12-08T01:20:00Z"; s = await script();
  ok(s.data?.status === "fail" && s.data.code === "copied" && /오늘 예약과 다릅니다/.test(s.data.msg) && count("gsheet_apply_clean") === nApply + 1, "날짜 칸 틀림 + 내용이 많이 다름 → 멈춤: " + s.data?.msg);
  MKS.rooms = okRooms; MKS.resv = { last_ok_at: new Date(Date.now() - 300e3).toISOString(), hold_at: new Date().toISOString() }; modified = "2026-12-08T01:30:00Z"; s = await script();
  ok(s.data?.status === "fail" && s.data.code === "datediff", "예약표 보류 중(결정 92) → 내용 확인 없이 지금처럼 멈춤");
  inputFail = true; MKS.resv = { last_ok_at: new Date().toISOString(), hold_at: null }; modified = "2026-12-08T01:40:00Z"; s = await script(); inputFail = false;
  ok(s.data?.status === "fail" && s.data.code === "datediff", "예약표 자료 읽기 실패 → 멈춤");
  sheetDate = today; MKS.rooms = keep.rooms; MKS.resv = keep.resv;
}

// 6) 스크립트가 허용 밖 값을 붙여 보내도 잘림
nApply = count("gsheet_apply_clean"); modified = "2026-12-08T02:30:00Z";
s = await script(vals => vals.map((v: any) => ({ range: "'청소표(본관)'!P13:R700", values: (v.values || []).map((r: any[]) => [...r, ...Array(20).fill(fx.secret.phone)]) })));
const apT = last("gsheet_apply_clean")?.body.p;
ok(/^(ok|nochange)$/.test(s.data?.status) && count("gsheet_apply_clean") === nApply + 1 && !JSON.stringify(apT).includes(fx.secret.phone), "허용 밖 칸 이름 · 넘치는 칸 값(연락처) → 범위는 서버 것, 값은 요청한 칸 수까지만 → 저장 값에 없음");
modified = "2026-12-08T02:40:00Z";
s = await script(vals => vals.slice(1));
ok(s.data?.status === "fail" && s.data.code === "shape", "보낸 칸 수가 요청과 다르면 거절");

// 7) 폴더 확인: 3단계 위까지(맨 위 폴더를 설정 값으로 써도 됨), 밖이면 거절
modified = "2026-12-08T02:50:00Z"; chain = ["M12", "Y2026", "TOP"]; Deno.env.set("GDRIVE_CLEAN_FOLDER", "TOP"); s = await script();
ok(/^(ok|nochange)$/.test(s.data?.status), "설정 값 = 맨 위 폴더(3단계 위) → 통과");
modified = "2026-12-08T03:00:00Z"; chain = ["M12", "Y2026", "OTHER"]; s = await script();
ok(s.file.status === "fail" && s.file.code === "folder", "다른 폴더의 같은 이름 파일 → 거절");
chain = ["M12", "Y2026", "ROOT"]; Deno.env.set("GDRIVE_CLEAN_FOLDER", "ROOT");

// 8) 시험 프로젝트 → 이름 바꾸기
Deno.env.set("SUPABASE_URL", STG); modified = "2026-12-08T03:10:00Z"; seen = null; s = await script();
const ap2 = last("gsheet_apply_clean")?.body.p;
ok(s.data?.status === "ok" && ap2 && Object.values(ap2.set.assign).every((v: any) => /^직원\d+( \/ 직원\d+)*$/.test(v)) && !JSON.stringify(ap2).includes("가짜"), "시험 프로젝트: 담당 이름 → 직원n");
Deno.env.set("SUPABASE_URL", PROD);

// 9) 파일 없음 · 스크립트 쪽 구글 오류
let r = await post({ step: "file", files: [], chains: {} });
ok(r.status === "fail" && r.code === "nofile" && /스크립트 계정/.test(r.msg), "파일 0개 → \"파일 없음 — 스크립트 계정 권한도 확인\"");
r = await post({ step: "fail", code: "gperm" });
ok(r.code === "gperm" && /폴더 권한/.test(last("gsheet_sync_mark")?.body.p.msg), "스크립트 구글 403 → 정해 둔 안내 글로 실패 기록");
r = await post({ step: "fail", code: "bad " + fx.secret.phone, msg: fx.secret.phone });
ok(r.code === "script" && !JSON.stringify(last("gsheet_sync_mark")?.body).includes(fx.secret.phone), "목록 밖 종류 · 스크립트가 보낸 글은 쓰지 않음(값이 섞일 수 있음)");

// 10) 1분 1번 · 이상한 요청
{ // 637: 같은 이름의 청소표가 둘 — [청소표 만들기]가 만든 것이 가장 최근에 고친 것일 때만 그것으로, 아니면 정하지 않고 멈춤
  const f0: any = files()[0], tw: any = Object.assign({}, f0, { id: "TWIN", modifiedTime: new Date(Date.parse(f0.modifiedTime) + 60e3).toISOString() }), ch = { [f0.id]: chain, TWIN: chain }, keep = MKS.row;
  MKS.row = null; let q = await post({ step: "file", files: [f0, tw], chains: ch }); ok(q.status === "fail" && q.code === "dup", "같은 이름 청소표 둘 · 버튼 기록 없음 → 멈춤(dup): " + JSON.stringify(q).slice(0, 120));
  MKS.row = { status: "made", msg: JSON.stringify({ f: "TWIN" }) }; q = await post({ step: "file", files: [f0, tw], chains: ch }); ok(q.status === "need" && q.fileId === "TWIN", "버튼이 만든 파일이 가장 최근에 고친 것 → 그 파일로");
  MKS.row = { status: "made", msg: JSON.stringify({ f: f0.id }) }; q = await post({ step: "file", files: [f0, tw], chains: ch }); ok(q.status === "fail" && q.code === "dup", "버튼 파일보다 다른 쪽을 더 최근에 고침 → 정하지 않고 멈춤");
  q = await post({ step: "file", files: [f0, tw], chains: { [f0.id]: chain, TWIN: ["ELSE"] } }); ok(q.status !== "fail" && (q.fileId === f0.id || q.status === "nochange"), "폴더 밖의 같은 이름 파일은 세지 않음");
  MKS.row = keep; }
tryOk = false; r = await post({ step: "file", files: files(), chains: { FILE1: chain } }); tryOk = true;
ok(r.status === "skip", "1분 안에 다시 오면 건너뜀(DB가 판단)");
r = await post("{not json"); const r2 = await post({ step: "x" }); const r3 = await post({ step: "data", values: "x".repeat(2_100_000) });
ok(r._status === 400 && r2._status === 400 && r3._status === 413, "JSON 아님 · 모르는 단계 → 400, 2MB 넘음 → 413");

// 10-1) D2: 줄이 사라진 청소표는 저장하지 않고 멈춤 → 채워지면 저절로 풀림(가짜 청소표는 방이 적어 예약표 쪽 방 수를 크게 둔다)
{
  const keep = MKS.rooms, keepSeen = seen, kinds = Object.keys(seen || {}).filter(id => seen[id].k), big: any = {};
  for (let i = 0; i < 30; i++) { big["main-" + (301 + i)] = { clean: "재실청소" }; big["annex-" + (301 + i)] = { clean: "재실청소" }; }
  const blank = (vals: any[]) => vals.map((v: any, i: number) => i < 4 ? v : { values: [] });
  MKS.rooms = big; seen = null; nApply = count("gsheet_apply_clean"); const nRef = count("gsheet_ref_put"); modified = "2026-12-08T03:20:00Z"; s = await script(blank);
  const m1 = last("gsheet_sync_mark")?.body.p;
  ok(kinds.length > 0 && s.data?.status === "fail" && s.data.code === "shrunk" && m1.status === "fail" && m1.code === "shrunk" && count("gsheet_apply_clean") === nApply && count("gsheet_ref_put") === nRef, "빈 청소표 → 저장 0 · 멈춤 기록: " + s.data?.msg);
  Object.assign(state, { last_code: m1.code, last_msg: m1.msg }); s = await script(blank);
  ok(s.file.status === "need" && s.data?.code === "shrunk", "멈춘 동안에도 다음 확인 때 시트를 다시 읽음(수정 시각이 같아도)");
  MKS.rooms = keep; seen = keepSeen; s = await script();
  ok(/^(ok|nochange)$/.test(s.data?.status) && count("gsheet_apply_clean") === nApply + 1, "시트가 채워짐 → 저절로 반영");
  Object.assign(state, { last_code: null, last_msg: null });
}

const outs = calls.filter(c => c.rpc === "gsheet_sync_mark").map(c => JSON.stringify(c.body));
ok(outs.every(o => !Object.values(fx.secret).some((v: any) => o.includes(String(v))) && !/정비 부탁|수건 4장|문자 주세요|박가짜|김가짜/.test(o)), "모든 실패 · 변경 없음 기록에 비번 · 연락처 · 메모 · 이름 0");

// 11) 걸린 시간(변경 없음 경로, 서버 쪽만 — 실제 Supabase · 스크립트 왕복 시간은 빠짐)
const t: number[] = []; for (let i = 0; i < 20; i++) { const a = performance.now(); await post({ step: "plan" }); await post({ step: "file", files: files(), chains: { FILE1: chain } }); t.push(performance.now() - a); }
console.log("[참고] 변경 없음 경로(plan + file) 서버 처리 평균 " + (t.reduce((a, b) => a + b, 0) / t.length).toFixed(1) + "ms(흉내 DB)");

// 11-1) 청소표 반영 경로의 객실 정보(동 id)도 gsheet_make_input(0064)로 — ops_docs 직접 읽기 0(2026-12-14 숨은 403)
{
  ok(opsDocsReads === 0, "청소표 반영(file · data) 경로: ops_docs 직접 읽기 0(운영 403과 같은 흉내) — " + opsDocsReads);
  const keepProp = MKS.prop; MKS.prop = { buildings: [{ id: "B1", name: "본관" }, { id: "B2", name: "신관" }], rooms: {} };
  seen = null; modified = "2026-12-08T04:10:00Z"; const nIn = count("gsheet_make_input"); s = await script();
  const apB = last("gsheet_apply_clean")?.body.p, ids = Object.keys((apB && apB.set.cleanSheet) || {});
  ok(/^(ok|nochange)$/.test(s.data?.status) && ids.length > 0 && ids.every((id: string) => /^B[12]-/.test(id)) && count("gsheet_make_input") === nIn + 1 && opsDocsReads === 0,
    "객실 정보의 동 id(B1 · B2)를 gsheet_make_input에서 받아 방 id를 만듦 · 한 번만 부름 · ops_docs 0");
  MKS.prop = keepProp; seen = null;
}

// 12) 0056 내일 청소표 자동 생성(설계 docs/내일청소표-자동생성-설계.md)
{
  ok(!!last("gsheet_ref_put") && /^\d{4}-\d{2}-\d{2}$/.test(last("gsheet_ref_put")!.body.p.date) && Object.values(last("gsheet_ref_put")!.body.p.rooms).some((v: any) => typeof v.u === "number") && !JSON.stringify(last("gsheet_ref_put")!.body).includes(fx.secret.phone), "청소표 반영 때 방별 청소기준 · UH기준 숫자만 저장(gsheet_ref_put, 값 없음)");
  Deno.env.delete("GDRIVE_CLEAN_TEMPLATE"); MKS.row = { status: "wait", auto: false };
  let p = await post({ step: "plan" }); ok(p.make === null, "양식 파일 설정이 없으면 만들기 꺼짐(plan.make = null)");
  Deno.env.set("GDRIVE_CLEAN_TEMPLATE", "TPL");
  const tgt = KST(Date.now() - 7 * 3600e3 + 864e5), nm = tgt.slice(5, 7) + tgt.slice(8, 10) + " 청소표";
  p = await post({ step: "plan" }); ok(p.make && p.make.date === tgt && p.make.name === nm && p.make.why === "req" && p.make.q.includes("name = '" + nm + "'"), "버튼 요청(wait) → plan에 만들 날짜 · 이름 · 검색식: " + JSON.stringify(p.make));
  MKS.resv = { last_ok_at: new Date(Date.now() - 50 * 60e3).toISOString(), fail_streak: 0 };
  let r = await post({ step: "make", date: tgt, files: [], chains: {} });
  ok(r.status === "retry" && last("gsheet_make_mark")!.body.p.code === "stale", "예약표 마지막 성공 50분 전 → 만들지 않고 retry(다음 실행에 다시)");
  MKS.resv = { last_ok_at: new Date(Date.now() - 420 * 60e3).toISOString(), last_try_at: new Date(Date.now() - 4 * 60e3).toISOString(), last_code: "oldyear", last_msg: "쓰던 예약표가 7시간째 바뀌지 않았습니다", fail_streak: 30 };
  { const k = MKS.rooms; MKS.rooms = {}; const q = await post({ step: "make", date: tgt, files: [], chains: {} }); ok(q.code === "norooms", "637: 예약표가 오래 그대로라는 알림만으로는 막지 않음(다음 확인으로 넘어감): " + q.code); MKS.rooms = k; }
  MKS.resv = { last_ok_at: new Date(Date.now() - 5 * 60e3).toISOString(), fail_streak: 0 };
  MKS.rooms = { "B1-1201": { stay: "퇴실", clean: "객실청소" }, "B1-1105": { stay: "연박", clean: "재실청소" }, "B2-201": { stay: "연박", clean: "전체재실" }, "B1-900": { stay: "공실", clean: "" } };
  MKS.prop = { buildings: [{ id: "B1", name: "본관" }, { id: "B2", name: "신관" }], rooms: { "B1-1201": { b: "B1", no: "1201", dong: "A", type: "디럭스" }, "B1-1105": { b: "B1", no: "1105", dong: "A", type: "스탠다드" }, "B2-201": { b: "B2", no: "201", type: "원룸" } } };
  MKS.refs = [{ room_id: "B1-1201", c: 3, u: 12, fixed_memo: null }, { room_id: "B1-1105", c: 1, u: 11, fixed_memo: "고정: 수건 2" }];
  const fileT = { id: "NEW", name: nm, createdTime: new Date().toISOString(), modifiedTime: new Date().toISOString(), parents: ["M12"] };
  r = await post({ step: "make", date: tgt, files: [fileT], chains: { NEW: chain } });
  ok(r.status === "held" && last("gsheet_make_mark")!.body.p.code === "exists", "그날 파일이 이미 청소표 폴더에 있음 → 만들지 않음(held · 덮어쓰지 않음)");
  r = await post({ step: "make", date: tgt, files: [Object.assign({}, fileT, { id: "ELSE" })], chains: { ELSE: ["X", "Y", "OTHER"] } });
  ok(r.status === "go" && r.template === "TPL" && r.name === nm && r.main === 2 && r.annex === 1 && r.writes.length === 3 && r.writes[0].range === "'청소표(본관)'!B13:I14" && r.writes[0].values[0][0] === "당일" && r.writes[0].values[0][6] === "객실청소" && r.writes[0].values[1][6] === "재실청소" && r.writes[0].values[1][7] === "고정: 수건 2", "다른 폴더의 같은 이름은 무시 · 확인 통과 → 양식 · 이름 · 쓸 칸(본관 2줄: 188 객실청소(당일) → 재실, 고정 메모) · 신관 1줄");
  ok(!JSON.stringify(r).match(/비번|연락처|010-/) && /예약표 .* 기준/.test(r.note), "돌려준 것에 비번 · 연락처 없음 · 맨 위 안내(예약표 기준 시각)");
  // 복사 원본 = 전날 실제 청소표(청소표 폴더 안, 이름 하나일 때만). 다른 폴더의 같은 이름 · 두 개면 양식 파일
  { const yN = (() => { const d = new Date(Date.parse(tgt + "T00:00:00Z") - 864e5).toISOString().slice(0, 10); return d.slice(5, 7) + d.slice(8, 10) + " 청소표"; })();
    const yF = { id: "YDAY", name: yN, createdTime: new Date().toISOString(), modifiedTime: new Date().toISOString(), parents: ["M12"] };
    let q = await post({ step: "make", date: tgt, files: [], yfiles: [yF], chains: { YDAY: chain } });
    ok(q.status === "go" && q.template === "YDAY" && q.fromYesterday === true, "복사 원본 = 청소표 폴더 안 전날 청소표(" + yN + ")");
    q = await post({ step: "make", date: tgt, files: [], yfiles: [Object.assign({}, yF, { id: "OUT" })], chains: { OUT: ["X", "Y", "OTHER"] } });
    ok(q.status === "go" && q.template === "TPL" && q.fromYesterday === false, "다른 폴더의 같은 이름은 원본으로 쓰지 않음 → 양식 파일");
    // 2026-12-12 대표 결정: 시험 설정이 켜져 있으면 전날 실제 청소표가 있는 폴더에 「01:00 기준 청소표 자동제작 test.ver」, 못 찾으면 시험 폴더
    Deno.env.set("GDRIVE_CLEAN_MAKE_FOLDER", "TESTF");
    q = await post({ step: "make", date: tgt, files: [fileT], yfiles: [yF], chains: { YDAY: chain, NEW: chain } });
    ok(q.status === "go" && q.test === true && q.folder === "M12" && q.name === "01:00 기준 청소표 자동제작 test.ver" && !/^\d{4} 청소표$/.test(q.name) && q.template === "YDAY",
      "실제 폴더(전날 청소표 폴더)에 test.ver 이름으로 — 그날 손으로 만든 파일이 있어도 만듦(187 예외), 실제 이름 꼴 아님: " + q.folder + " · " + q.name);
    q = await post({ step: "make", date: tgt, files: [], yfiles: [Object.assign({}, yF, { id: "OUT" })], chains: { OUT: ["X", "Y", "OTHER"] } });
    ok(q.status === "go" && q.folder === "TESTF" && /^자동 생성 시험 /.test(q.name), "전날 실제 청소표를 못 찾으면 지금처럼 시험 폴더 · 시험 이름");
    const old1 = Object.assign({}, yF, { id: "OLD", createdTime: "2025-12-11T09:00:00Z", parents: ["M12OLD"] });
    q = await post({ step: "make", date: tgt, files: [], yfiles: [old1, yF], chains: { YDAY: chain, OLD: ["M12OLD", "Y2025", chain[2]] } });
    ok(q.status === "go" && q.template === "YDAY" && q.folder === "M12", "지난해 같은 이름(1년 전 만든 파일)은 빼고 올해 전날 파일 하나로 봄 → 실제 폴더: " + q.folder);
    Deno.env.delete("GDRIVE_CLEAN_MAKE_FOLDER"); }
  // 결정 177: 전날 청소표 전체재실 + OPS 완료 기록 없음 → 1105(재실청소)가 전체재실로 넘어감
  const yD = new Date(Date.parse(tgt + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
  MKS.yDate = yD; MKS.ySheet = { "B1-1105": "전체재실" }; MKS.svc = [];
  r = await post({ step: "make", date: tgt, files: [], chains: {} });
  ok(r.status === "go" && r.carried === 1 && r.carrySrc === "sheet" && r.writes[0].values.some((v: any[]) => v[4] === 1105 && v[6] === "전체재실"), "177: 전날 청소표 전체재실 · OPS 완료 기록 없음 → 오늘 전체재실로 넘김(carried 1, 출처 sheet)");
  MKS.refs = MKS.refs.map((x: any) => x.room_id === "B1-1105" ? Object.assign({}, x, { full_ok: yD }) : x);
  r = await post({ step: "make", date: tgt, files: [], chains: {} });
  ok(r.status === "go" && r.carried === 0, "177 = 다: 전날 청소표 전체재실이라도 완료 칸이 찍혔으면(full_ok = 전날) 넘기지 않음");
  MKS.refs = MKS.refs.map((x: any) => Object.assign({}, x, { full_ok: null }));
  MKS.svc = [{ id: yD + "__B1-1105", data: { done: { kind: "전체재실" } } }];
  r = await post({ step: "make", date: tgt, files: [], chains: {} });
  ok(r.status === "go" && r.carried === 0 && r.carrySrc === "ops", "177: 전날 OPS 완료 기록(전체재실 완료) 있음 → 넘기지 않음(출처 ops)");
  MKS.yDate = null; MKS.svc = [];
  // 0064: 만들기 단계는 ops_docs 표를 직접 읽지 않고 gsheet_make_input 한 번만 부른다 · 그 함수가 실패하면 norooms가 아니라 retry(db)
  { const before = opsDocsReads, nIn = count("gsheet_make_input");
    r = await post({ step: "make", date: tgt, files: [], chains: {} });
    ok(r.status === "go" && opsDocsReads === before && count("gsheet_make_input") === nIn + 1 && last("gsheet_make_input")!.body.p_date === tgt, "0064: 만들기 = gsheet_make_input 한 번 · ops_docs 직접 읽기 0(운영 403과 같은 흉내에서도 go)");
    inputFail = true; r = await post({ step: "make", date: tgt, files: [], chains: {} }); inputFail = false;
    ok(r.status === "retry" && last("gsheet_make_mark")!.body.p.code === "db" && last("gsheet_make_mark")!.body.p.status === "retry", "0064: 함수 실패 → retry(db), held · norooms로 멈추지 않음"); }
  Deno.env.set("GDRIVE_CLEAN_MAKE_FOLDER", "TESTF"); r = await post({ step: "make", date: tgt, files: [], chains: {} }); Deno.env.delete("GDRIVE_CLEAN_MAKE_FOLDER");
  ok(r.status === "go" && r.test === true && r.folder === "TESTF" && !/^\d{4} 청소표$/.test(r.name), "시험 폴더 설정 → 그 폴더 · \"MMDD 청소표\" 꼴이 아닌 이름(청소표 연동이 읽지 않게): " + r.name);
  Deno.env.set("GDRIVE_CLEAN_MAKE_FOLDER", "TESTF"); r = await post({ step: "make", date: tgt, files: [fileT], chains: { NEW: chain } }); Deno.env.delete("GDRIVE_CLEAN_MAKE_FOLDER");
  ok(r.status === "go" && r.test === true, "187: 시험 폴더(그림자 실행)는 손으로 만든 그날 파일이 있어도 만든다(실제 폴더는 held)");
  MKS.resv = Object.assign({}, MKS.resv, { hold_at: new Date().toISOString() }); r = await post({ step: "make", date: tgt, files: [], chains: {} }); MKS.resv.hold_at = null;
  ok(r.status === "held" && last("gsheet_make_mark")!.body.p.code === "hold", "예약표 큰 변화 확인 대기(결정 92) → held");
  r = await post({ step: "made", date: tgt, name: nm, main: 2, annex: 1 });
  const mm = last("gsheet_make_mark")!.body.p; ok(r.status === "ok" && mm.status === "made" && mm.file === nm && mm.main === 2, "made → 만든 파일 이름 · 줄 수 기록");
  r = await post({ step: "makefail", date: tgt, code: "gperm" }); ok(last("gsheet_make_mark")!.body.p.status === "retry" && last("gsheet_make_mark")!.body.p.code === "gperm", "makefail(구글 권한) → retry · 종류만");
  r = await post({ step: "made", date: "2000-01-01", name: "x" }); ok(r._status === 400, "다른 날짜의 made → 거절");
  MKS.row = { status: "made", auto: false }; p = await post({ step: "plan" }); ok(p.make === null, "이미 만든 날짜 → plan.make 없음(한 날짜 한 번)");
  Deno.env.delete("GDRIVE_CLEAN_TEMPLATE");
  // 13) [청소표 만들기] 버튼(2026-12-24 대표 지시): 비밀 CLEAN_MAKE_BUTTON = "on"일 때만. 새벽 자동(257 = 가로 멈춤)은 켜지지 않음
  { const yN = (() => { const d = new Date(Date.parse(tgt + "T00:00:00Z") - 864e5).toISOString().slice(0, 10); return d.slice(5, 7) + d.slice(8, 10) + " 청소표"; })();
    const now = () => new Date().toISOString(), yF = { id: "YDAY", name: yN, createdTime: now(), modifiedTime: now(), parents: ["M12"] };
    const args = (x: any = {}) => Object.assign({ step: "make", date: tgt, files: [], yfiles: [yF], chains: { YDAY: chain, NEW: chain }, yid: "YDAY", ydone: { main: [], annex: [] } }, x);
    MKS.row = { status: "wait", auto: false, req_at: now() };
    let q = await post({ step: "makeq" }); ok(q.status === "ok" && q.want === "" && q.off === true, "버튼 꺼짐(비밀 없음): 요청이 있어도 만들지 않음");
    q = await post(args()); ok(q.status === "none", "버튼 꺼짐: make도 거절");
    Deno.env.set("CLEAN_MAKE_BUTTON", "on");
    q = await post({ step: "makeq" }); ok(q.want === "req" && q.real === true && q.date === tgt && !("q" in q), "버튼 켬 + 요청 → makeq = req · 만들 날짜");
    const keep = MKS.row; MKS.row = null; q = await post({ step: "makeq" }); ok(q.want === "" && !q.done && !q.off, "버튼 켬 + 요청 없음 → 새벽이라도 자동으로 만들지 않음(257)"); MKS.row = { status: "made", auto: false }; q = await post({ step: "makeq" }); ok(q.want === "" && q.done === tgt, "이미 만든 날짜 → done(그날은 다시 묻지 않게)"); MKS.row = keep;
    MKS.resv = { last_ok_at: new Date(Date.now() - 5 * 60e3).toISOString(), fail_streak: 0 };
    q = await post(args()); ok(q.status === "go" && q.real === true && q.name === nm && q.template === "YDAY" && q.folder === "M12" && q.date === tgt && q.serial > 46000 && q.main === 2 && q.annex === 1, "버튼: 실제 이름 「" + q.name + "」 · 바탕 = 전날 청소표 · 전날 폴더");
    q = await post(args({ files: [fileT] })); ok(q.status === "held" && q.code === "exists" && last("gsheet_make_mark")!.body.p.code === "exists", "그날 파일이 이미 있음 → 만들지 않음(덮어쓰지 않음)");
    q = await post(args({ files: [Object.assign({}, fileT, { createdTime: new Date(Date.now() - 365 * 864e5).toISOString() })] })); ok(q.status === "go", "지난해 같은 이름은 막지 않음");
    Deno.env.set("GDRIVE_CLEAN_TEMPLATE", "TPL"); q = await post(args({ yfiles: [] })); ok(q.status === "held" && q.code === "noy", "전날 청소표가 없으면 양식 파일로 대신하지 않고 멈춤(비번 · 정산 탭이 없음)");
    q = await post(args({ yfiles: [yF, Object.assign({}, yF, { id: "YDAY2" })], chains: { YDAY: chain, YDAY2: chain } })); ok(q.status === "held" && q.code === "noy", "전날 청소표가 두 개면 멈춤"); Deno.env.delete("GDRIVE_CLEAN_TEMPLATE");
    // 전날 표 완료 칸: 전날 객실청소 · 오늘 입실만인 방은 전날 완료가 있을 때만 준비완료(198)
    { const k1 = MKS.rooms, k2 = MKS.ySheet; MKS.yDate = yD; MKS.rooms = Object.assign({}, k1, { "B1-1201": { stay: "입실", clean: "" } }); MKS.ySheet = { "B1-1201": "객실청소" }; const kinds = (z: any) => (z.writes || []).filter((w: any) => /본관/.test(w.range)).flatMap((w: any) => w.values.map((v: any[]) => v[4] + v[6])).join();
      const a1 = await post(args({ ydone: { main: ["1201"], annex: [] } })), a2 = await post(args({ ydone: { main: ["1105"], annex: [] } })), a3 = await post(args({ ydone: { main: ["1105"], annex: [] }, yid: "OTHER" }));
      ok(/1201준비완료/.test(kinds(a1)) && /1201객실청소/.test(kinds(a2)), "전날 표 완료 호수로 준비완료를 가림: " + kinds(a1) + " / " + kinds(a2) + " / " + kinds(a3)); MKS.rooms = k1; MKS.ySheet = k2; MKS.yDate = null; }
    MKS.resv = { last_ok_at: new Date(Date.now() - 50 * 60e3).toISOString(), fail_streak: 0 };
    q = await post(args()); ok(q.status === "retry" && q.code === "stale", "예약표가 오래됨 → 다음 실행에 다시");
    MKS.row = { status: "retry", auto: false, req_at: new Date(Date.now() - 61 * 60e3).toISOString() }; q = await post(args()); ok(q.status === "held" && q.code === "stale", "누른 지 1시간이 지나도 오래됨 → 멈추고 사람이 다시");
    const nMark = count("gsheet_make_mark"); MKS.row = null; q = await post(args({ try: true })); ok(q.status === "retry" && count("gsheet_make_mark") === nMark, "연습(try): 상태를 남기지 않음");
    MKS.resv = { last_ok_at: now(), fail_streak: 0 }; q = await post(args({ try: true, files: [fileT] })); ok(q.status === "go" && q.trial === true && count("gsheet_make_mark") === nMark, "연습: 그날 파일이 있어도 줄 목록을 줌(시험 폴더에만 씀)");
    MKS.row = keep; const fid = "a".repeat(44);
    await post({ step: "made", date: tgt, name: nm, main: 2, annex: 1, fid, chk: { p: ["307"], o: ["<b>"] } }); ok(last("gsheet_make_mark")!.body.p.msg === JSON.stringify({ f: fid, p: "307" }) && last("gsheet_make_mark")!.body.p.status === "made", "made: 파일 id · 호수만 저장(호수 꼴 아닌 것은 버림)");
    q = await post({ step: "makefail", date: tgt, code: "google", n: 1 }); ok(q.held === false && last("gsheet_make_mark")!.body.p.status === "retry", "makefail 첫 번째 → 한 번 더");
    q = await post({ step: "makefail", date: tgt, code: "google", n: 2 }); ok(q.held === true && last("gsheet_make_mark")!.body.p.status === "held", "makefail 두 번째 → 멈춤(held)");
    q = await post({ step: "makefail", date: tgt, code: "exists", n: 1 }); ok(q.held === true && last("gsheet_make_mark")!.body.p.code === "exists", "makefail exists → 바로 멈춤");
    // 화면이 묻는 스위치(2026-12-25): 로그인한 직원만 · 켜짐 여부만 · DB 안 부름. 비밀 머리글 없이 다른 단계는 전부 거절
    const nC = calls.length, me = { authorization: "Bearer staff-token" };
    q = await post({ step: "switch" }, me); ok(q._status === 200 && q.on === true && Object.keys(q).sort().join() === "_status,on,status", "switch: 켜짐만 돌려줌 " + JSON.stringify(q));
    q = await post({ step: "switch" }, {}); ok(q._status === 401 && q.on === undefined, "switch: 로그인 없으면 401"); q = await post({ step: "switch" }, { authorization: "Bearer x" }); ok(q._status === 401, "switch: 틀린 토큰 401");
    for (const s of ["plan", "makeq", "make", "made", "makefail", "file", "data", "fail"]) { q = await post({ step: s, date: tgt }, me); ok(q._status === 401 && Object.keys(q).length === 2, "로그인한 직원이라도 비밀 없이 " + s + " → 401"); }
    ok(calls.length === nC, "switch · 거절은 DB 함수를 부르지 않음");
    Deno.env.delete("CLEAN_MAKE_BUTTON"); q = await post({ step: "switch" }, me); ok(q.on === false, "비밀 없음 → on: false"); Deno.env.set("CLEAN_MAKE_BUTTON", "off"); q = await post({ step: "switch" }, me); ok(q.on === false, "비밀 = off → on: false"); Deno.env.delete("CLEAN_MAKE_BUTTON"); }
}

// 14) 매일 밤 OPS 완료 → 그날 청소표 완료 칸(대표 결정 506 = 가): 스위치 CLEAN_LEDGER 기본 꺼짐 · 자료 = 동별 호수와 종류뿐 · 결과는 서버 기록에 건수 · 호수만
{ const kd = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), nm = kd.slice(5, 7) + kd.slice(8, 10) + " 청소표", iso = new Date().toISOString();
  const lf = { id: "LED1", name: nm, createdTime: iso, modifiedTime: iso, parents: ["M12"] }, args = (x: any = {}) => Object.assign({ step: "ledger", date: kd, files: [lf], chains: { LED1: ["M12", "ROOT"] } }, x);
  const rpc0 = calls.length; let q = await post({ step: "ledger", date: kd }); ok(q.mode === "off" && calls.length === rpc0, "506: 비밀 없음 → 꺼짐(DB도 안 부름)");
  q = await post(args()); ok(q.mode === "off" && !q.done && !q.fileId, "506: 꺼져 있으면 파일을 보내도 자료를 주지 않음");
  const kS = MKS.svc, kP = MKS.prop, rec = (id: string, kind?: string) => ({ id, data: { done: kind ? { kind, by: "가짜이름" } : { by: "가짜이름" } } });
  MKS.prop = { buildings: [{ id: "B1", name: "본관" }, { id: "B2", name: "신관" }], rooms: { "B1-1203": { b: "B1", no: "1203" }, "B2-307": { b: "B2", no: 307 }, "B2-308": { b: "B2", no: 308 } } };
  MKS.svc = [rec(kd + "__B1-1203", "재실청소"), rec(kd + "__B2-307", "객실청소"), rec(kd + "__B2-308"), rec(DAY(kd, -1) + "__B2-308", "전체재실")];
  Deno.env.set("CLEAN_LEDGER", "dry"); q = await post(args()); const flat = JSON.stringify(q);
  ok(q.status === "go" && q.mode === "dry" && q.fileId === "LED1" && JSON.stringify(q.done) === '{"main":{"1203":"재실청소"},"annex":{"307":"객실청소"}}' && !/가짜이름/.test(flat), "506: dry → 그날 완료를 동 · 호수 · 종류로만(종류 없는 완료 · 전날 완료는 뺌, 누른 사람 이름 없음): " + flat.slice(0, 160));
  q = await post(args({ date: "2026-01-02" })); ok(q._status === 400, "506: 오늘 · 어제가 아닌 날짜 → 거절");
  q = await post(args({ chains: { LED1: ["ELSE"] } })); ok(q.status === "held" && q.code === "nofile", "506: 정해 둔 폴더 밖 파일 → 멈춤");
  inputFail = true; q = await post(args()); inputFail = false; ok(q.status === "retry" && q.code === "db", "506: 자료를 못 읽음 → 다시");
  Deno.env.delete("CLEAN_LEDGER"); q = await post(args({ try: true })); ok(q.status === "go" && q.mode === "try", "506: 복사본 연습은 스위치와 상관없이 자료만");
  MKS.svc = kS; MKS.prop = kP;
  const L0 = console.log, out: string[] = []; console.log = (x: any) => { out.push(String(x)); }; q = await post({ step: "ledgered", date: kd, mode: "on", when: "pm", code: "ok", rows: 5, wrote: ["m1203", "가짜이름"], text: ["n307"], memo: "가짜 글" }); console.log = L0;
  ok(q.status === "ok" && out.some(x => /"wrote":1/.test(x) && /m1203/.test(x)) && !/가짜/.test(out.join()), "506: 결과 기록 = 건수 · 호수만, 다른 글자는 버림");
  const r401 = await post(args(), { "x-sync-secret": "wrong" }); ok(r401._status === 401 && Object.keys(r401).length === 2, "506: 비밀이 틀리면 401"); }

console.log(fail ? "0041 서버 함수 연습 실행: 실패 " + fail : "0041 서버 함수 연습 실행: 통과");
Deno.exit(fail ? 1 : 0);
