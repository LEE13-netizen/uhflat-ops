// 0045 서버 함수(supabase/functions/gsheet-resv/index.ts) 연습 실행 — 스크립트(syncResv)가 하는 일(plan → file → data)을 흉내 낸다.
//   진짜 Supabase · 구글에 연결하지 않는다(바깥 요청은 이 파일이 가로챔). 가짜 자료만.
//   준비: GSHEET_RESV_FIXTURE_OUT=<파일> node tools/qa/gsheet-resv-test.js <저장소>   (xlsx가 있는 폴더에서)
//   실행: GSHEET_RESV_FIXTURE=<그 파일> deno run --allow-env --allow-read tools/qa/gsheet-resv-fn-smoke.ts
//   (run-all에는 넣지 않음 — Deno가 필요. 서버 함수를 고칠 때 손으로 돌린다)
const fx = JSON.parse(await Deno.readTextFile(Deno.env.get("GSHEET_RESV_FIXTURE")!));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };
const NOW = Date.parse(fx.T + "T03:00:00Z"); Date.now = () => NOW;   // 가짜 예약표의 "오늘"(서울 12시)
const STG = "https://vgdavojjtfchdlfzngtk.supabase.co", PROD = "https://vtlzettgvppkjrvipvyj.supabase.co";
const env: Record<string, string> = { SUPABASE_URL: STG, SUPABASE_SERVICE_ROLE_KEY: "test-service", SUPABASE_ANON_KEY: "test-anon", SYNC_CALL_SECRET: "push-secret" };
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

const state: any = { file_id: null, file_modified: null, hold_at: null };
const calls: { rpc: string; body: any; url: string }[] = [], reads: string[] = [];
let tryOk = true, curRooms: any = null, other = false;
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init), u = new URL(req.url);
  if (!u.hostname.endsWith(".supabase.co")) { other = true; throw new Error("바깥 요청: " + u.hostname); }
  if (u.pathname === "/rest/v1/sync_state") return J(state);
  if (u.pathname === "/rest/v1/ops_docs") {
    const col = u.searchParams.get("col") || ""; reads.push(col + " " + (u.searchParams.get("select") || ""));
    if (col === "eq.property") return J({ data: { buildings: [{ id: "main", name: "본관" }, { id: "annex", name: "신관" }], rooms: { "main-201": { b: "main", no: "201" } } } });
    if (col === "eq.roomDays") return J(curRooms ? [{ id: fx.T, data: { rooms: curRooms } }] : []);
    if (col === "eq.settings") return J({ data: { stayCycle: 3 } });
    if (col === "eq.roomSvc") return J([]);
    return J([]);
  }
  const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname);
  if (m) {
    const body = await req.json(); calls.push({ rpc: m[1], body, url: u.origin });
    if (m[1] === "gsheet_resv_try_start") return J(tryOk);
    if (m[1] === "gsheet_resv_mark") return J(null);
    if (m[1] === "gsheet_apply_resv") { state.file_id = body.p.file.id; state.file_modified = body.p.file.modified; return J(body.p.hold ? { hold: true } : { n: body.p.n, propSkip: false }); }
    if (m[1] === "guest_put_sync") return J({ ok: body.p_rows.length, changed: body.p_rows.length, skipped: 0 });
  }
  return J({ message: "흉내 없음 " + u.pathname }, 404);
}) as typeof fetch;

let handler: (r: Request) => Promise<Response> = null as any;
(Deno as any).serve = (h: any) => { handler = h; return { finished: Promise.resolve(), shutdown() {} }; };
await import("../../supabase/functions/gsheet-resv/index.ts");
const post = async (body: unknown, h: Record<string, string> = { "x-sync-secret": "push-secret" }) => {
  const r = await handler(new Request("http://x/", { method: "POST", headers: h, body: JSON.stringify(body) }));
  return Object.assign({ _status: r.status }, await r.json());
};
const last = (n: string) => calls.filter(c => c.rpc === n).pop();
const files = [{ id: "RS", name: "01. " + fx.T.slice(0, 4) + " [가짜] 예약표", modifiedTime: "m1" }, { id: "X", name: "01. " + fx.T.slice(0, 4) + " [가짜] 예약표 사본", modifiedTime: "m0" }];

ok((await post({ step: "plan" }, {}))._status === 401 && (await post({ step: "plan" }, { "x-sync-secret": "nope" }))._status === 401, "비밀 머리글이 없거나 틀리면 401");
const pl = await post({ step: "plan" });
ok(pl.status === "plan" && pl.head.join() === "동,호수,객실명" && pl.win[0] === -45 && pl.win[1] === 91 && /userEnteredFormat/.test(pl.mask) && !/비밀/.test(JSON.stringify(pl)), "plan: 머리 칸 이름(비밀번호 칸 없음) · 날짜 범위 · 받을 필드");
const f1 = await post({ step: "file", files });
ok(f1.status === "need" && f1.file.id === "RS", "file: 올해 예약표(사본 제외) → 읽을 것");
const d1 = await post({ step: "data", files, file: f1.file, today: fx.T, stays: fx.wire.stays, hid: fx.wire.hid });
const ap = last("gsheet_apply_resv")!.body.p, gs = last("guest_put_sync")!.body;
ok(d1.status === "ok" && Object.keys(ap.days).join() === [fx.T, new Date(NOW + 9 * 3600e3 + 864e5).toISOString().slice(0, 10)].join() && ap.stayIndex.rooms["main-201"] && ap.property.rooms["main-205"], "data: 오늘 · 내일 객실 상태 · 투숙 기간 · 객실 목록을 DB 함수 한 번으로");
ok(gs.p_branch === "SEOCHO" && gs.p_rows.length === 4 && gs.p_rows.every((r: any) => (!r.name || /^손님\d+$/.test(r.name)) && (r.phones || []).every((n: string) => /^0100000/.test(n))), "시험 DB: 예약자 정보는 가짜 값으로만(손님n · 0100000…)");
const sent = JSON.stringify(calls);
ok(!/가짜|Fake|01011112222|AG1001|4111 1111/.test(sent.replace(/\[가짜\] 예약표/g, "")), "DB로 보내는 것에 실제(가짜 자료의) 이름 · 번호 · 예약번호 · 메모 글 없음(시험 DB)");
ok(!other, "구글 · 다른 곳은 부르지 않음");
state.hold_at = null;
ok((await post({ step: "file", files })).status === "nochange" && last("gsheet_resv_mark")!.body.p.status === "nochange", "같은 수정 시각: 변경 없음(성공으로 표시)");
tryOk = false; ok((await post({ step: "file", files })).status === "skip", "겹친 실행: 건너뜀"); tryOk = true;
// 큰 변화 → 대기
curRooms = {}; for (let i = 0; i < 10; i++) curRooms["main-9" + String(i).padStart(2, "0")] = { stay: "연박" };
const d2 = await post({ step: "data", files, file: f1.file, today: fx.T, stays: fx.wire.stays, hid: fx.wire.hid });
ok(d2.status === "hold" && last("gsheet_apply_resv")!.body.p.hold === true && last("gsheet_apply_resv")!.body.p.diff.before.stay === 10, "오늘 재실이 크게 줄면: 대기(hold) — 프론트 [확인하고 반영]");
curRooms = null;
// 모양 검사 · 날짜 · 파일
const bad = JSON.parse(JSON.stringify(fx.wire.stays)); bad.main.rooms["201"].cells[Object.keys(bad.main.rooms["201"].cells)[0]].memo = "투숙객 이름: 김가짜";
const d3 = await post({ step: "data", files, file: f1.file, today: fx.T, stays: bad, hid: fx.wire.hid });
ok(d3.status === "fail" && d3.code === "shape" && last("gsheet_resv_mark")!.body.p.code === "shape" && !JSON.stringify(last("gsheet_resv_mark")!.body).includes("김가짜"), "모르는 칸(메모 등)이 오면 실패 · 기록에 값 없음");
ok((await post({ step: "data", files, file: f1.file, today: "2020-01-01", stays: fx.wire.stays, hid: fx.wire.hid })).code === "shape", "스크립트 날짜가 서버와 다르면 실패");
ok((await post({ step: "data", files, file: { id: "X" }, today: fx.T, stays: fx.wire.stays, hid: fx.wire.hid })).code === "shape", "고른 예약표와 다른 파일이면 실패");
ok((await post({ step: "fail", code: "gperm" })).code === "gperm" && (await post({ step: "fail", code: "<script>" })).code === "script", "fail: 정한 종류만(모르는 글은 script)");
// 운영 주소에서는 실제 값
Deno.env.set("SUPABASE_URL", PROD);
await post({ step: "data", files, file: f1.file, today: fx.T, stays: fx.wire.stays, hid: fx.wire.hid });
ok(last("guest_put_sync")!.body.p_rows.some((r: any) => r.phones && r.phones[0] === "01011112222") && last("guest_put_sync")!.url === PROD, "운영 DB에서만 실제 예약자 정보");
console.log(fail ? "예약표 서버 함수 연습 실행: 실패 " + fail : "예약표 서버 함수 연습 실행: 통과");
Deno.exit(fail ? 1 : 0);
