// 서버 함수 gsheet-resv 연습 실행 — 해 넘김(재검수 467). 진짜 Supabase · 구글에 연결하지 않음, 지어낸 자료만.
//   실행: deno run --allow-env --allow-read tools/qa/gsheet-resv-year-smoke.ts   (run-all에는 넣지 않음 — Deno가 필요. 서버 함수를 고칠 때 손으로)
let fail = 0; const ok = (c: boolean, m: string) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };
let NOW = 0; const kst = (s: string) => Date.parse(s + "+09:00"); Date.now = () => NOW;
for (const [k, v] of Object.entries({ SUPABASE_URL: "https://vgdavojjtfchdlfzngtk.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "x", SUPABASE_ANON_KEY: "x", SYNC_CALL_SECRET: "s" })) Deno.env.set(k, v);
const add = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const state: any = { file_id: null, file_modified: null, hold_at: null, hold_diff: null }; let gFail = 0, applyFail = 0; let calls: any[] = [], boards: any = {};
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (i: any, n?: any) => {
  const r = new Request(i, n), u = new URL(r.url); if (u.pathname === "/rest/v1/sync_state") return J(state);
  const f = u.pathname.split("/").pop()!, b = await r.json(); calls.push({ f, b });
  if (f === "gsheet_resv_try_start") return J(true);
  if (f === "gsheet_resv_input") return J({ prop: { buildings: [], rooms: {} }, days: boards[b.p_today] ? { [b.p_today]: { rooms: boards[b.p_today] } } : {}, settings: {}, busy: [] });
  if (f === "gsheet_apply_resv") { if (applyFail) { applyFail--; return J({ code: "57014", message: "x" }, 500); } state.file_id = b.p.file.id; state.file_modified = b.p.file.modified; state.hold_at = b.p.hold ? (state.hold_at || new Date(NOW).toISOString()) : null; state.hold_diff = b.p.hold ? b.p.diff : null; if (!b.p.hold) Object.assign(boards, b.p.days); return J(b.p.hold ? { hold: true } : { n: b.p.n }); }
  if (f === "guest_put_sync" && gFail) { gFail--; return J({ code: "57014", message: "x" }, 500); }
  if (f === "guest_put_sync") return J({ ok: b.p_rows.length });
  return J(null);
}) as typeof fetch;
let h: any; (Deno as any).serve = (x: any) => { h = x; return { finished: Promise.resolve(), shutdown() {} }; };
await import("../../supabase/functions/gsheet-resv/index.ts");
const post = async (b: unknown) => await (await h(new Request("http://x/", { method: "POST", headers: { "x-sync-secret": "s" }, body: JSON.stringify(b) }))).json();
const last = (f: string) => { const c = calls.filter(x => x.f === f).pop(); return c && c.b; };
const cell = (s: string, e: string, id: string) => ({ s, e, ch: "아고다", ext: false, txt: "", z: false, a: 1, cci: "", cco: "", ids: [id], g: { name: "가" + id, resNo: "TT00" + id.slice(1), phones: [] } });
// 20방: 12/28 ~ 1/10 묵음(월 경계에서 칸이 나뉨)
const mk = (y: number, parts: [string, string][], n = 20) => ({ main: { rooms: Object.fromEntries(Array.from({ length: n }, (_, i) => [String(301 + i), { dong: "A", label: "T", cells: Object.fromEntries(parts.map(([s, e]) => [s, cell(s, e, "b" + (10 + i))])), rows: { [y + "(본관)"]: i + 4 } }])) } });
const DEC: [string, string] = ["2026-12-28", "2026-12-31"], JAN: [string, string] = ["2027-01-01", "2027-01-10"], HID = (y: number) => ({ [y + "(본관)"]: { rows: [], filter: false } });
const A = (m = "2026-12-31T14:00:00.000Z") => ({ id: "A", name: "01. 2026 [가짜] 예약표", modifiedTime: m }), B = (m = "2026-12-31T14:30:00.000Z") => ({ id: "B", name: "01. 2027 [가짜] 예약표", modifiedTime: m });
const go = async (at: string, files: any[], data: any) => { NOW = kst(at); calls = []; state.hold_at = null; const v = data.v ? { v: 2 } : {}; const f = await post({ step: "file", files, ...v }); return { f, d: f.status === "need" ? await post({ step: "data", files, file: f.file, today: new Date(NOW + 9 * 3600e3).toISOString().slice(0, 10), ...data }) : null }; };
const reset = (T: string, stay = "연박") => { Object.assign(state, { file_id: null, file_modified: null }); boards = { [T]: Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["main-" + (301 + i), { stay }])) }; };
const keep = (w: string) => { const s = last("guest_put_sync"); ok(!!s && s.p_seen.keys.length === 20 && s.p_seen.keys.every((k: any) => k[1] === "2026-12-28") && s.p_rows.every((r: any) => r.ci === "2026-12-28" && r.out === "2027-01-11"), w + ": 손님 20줄 입실일 12/28 · 퇴실일 그대로 · 읽은 목록에 모두 있음(사라짐 0)"); };

// 1) 지금 스크립트(파일 하나): 1/1에 새해 파일 없음 / 비어 있는 새해 파일이 생김
reset("2027-01-01"); let r = await go("2027-01-01T00:01:00", [A()], { stays: mk(2026, [DEC, JAN]), hid: HID(2026) });
ok(r.f.status === "need" && r.f.file.id === "A" && r.d.status === "ok" && last("gsheet_apply_resv").p.stayIndex.yr.src === 2026, "지금 스크립트 · 1/1 00:01 · 새해 파일 없음: 멈추지 않고 2026 파일로 반영"); keep("새해 파일 없음");
reset("2027-01-02"); r = await go("2027-01-02T09:00:00", [B(), A()], { stays: mk(2026, [DEC, JAN]), hid: HID(2026) });
ok(r.f.file.id === "A" && !r.f.parts && r.d.status === "ok" && /아직 함께 읽지 못해/.test(last("gsheet_apply_resv").p.stayIndex.yr.warn[0]), "지금 스크립트 · 새해 파일이 생김: 2026 파일 그대로 + 화면 알림"); keep("새해 파일 생김");
NOW = kst("2027-01-02T12:00:00"); calls = []; ok((await post({ step: "file", files: [B(), A()] })).status === "nochange" && last("gsheet_resv_mark").p.code === "oldyear", "2026 파일이 6시간 넘게 그대로 + 새해 파일 있음: 성공으로 두지 않고 알림(oldyear)");
reset("2027-01-02"); r = await go("2027-01-02T09:00:00", [B()], { stays: mk(2027, [JAN]), hid: HID(2027) });
ok(r.d.status === "fail" && r.d.code === "nopast" && !last("gsheet_apply_resv") && !last("guest_put_sync"), "앞 해 파일이 없어 12월 칸이 하나도 없음: 저장 0 · 손님 줄 0 · 이유 기록");
// 2) 새 스크립트(v 2)
const parts = (a: any, b: any) => ({ v: 2, parts: [Object.assign({ id: "A" }, a), Object.assign({ id: "B" }, b)] });
reset("2027-01-01"); r = await go("2027-01-01T09:00:00", [B(), A()], parts({ stays: mk(2026, [["2026-12-28", "2027-01-10"]]), hid: HID(2026) }, { stays: mk(2027, [JAN]), hid: HID(2027) }));
ok(r.f.parts.map((x: any) => x.file.id).join() === "A,B" && r.d.status === "ok" && JSON.stringify(last("gsheet_apply_resv").p.stayIndex.rooms["main-301"]) === '[["2026-12-28","2027-01-11"]]', "두 파일 · 같은 밤이 겹침: 한 숙박"); keep("두 파일");
ok((await go("2027-01-01T09:05:00", [B(), A()], { v: 2 })).f.status === "nochange" && last("gsheet_resv_mark").p.status === "nochange", "두 파일 모두 그대로면 변경 없음");
for (const [nm, b, w] of [["빈 새해 파일", { stays: { main: { rooms: {} } }, hid: {} }, 0], ["새해 파일 읽기 실패", { fail: "head" }, 1], ["새해 파일 모양이 다름", { stays: { main: { rooms: { "ABC": {} } } }, hid: {} }, 1]] as any) {
  reset("2027-01-02"); r = await go("2027-01-02T09:00:00", [B(), A()], parts({ stays: mk(2026, [DEC, JAN]), hid: HID(2026) }, b));
  ok(r.d.status === "ok" && last("gsheet_apply_resv").p.stayIndex.yr.warn.length === w, nm + ": 2026 파일로 반영 · 알림 " + w); keep(nm); }
reset("2027-01-02"); r = await go("2027-01-02T09:00:00", [B(), A()], parts({ fail: "google" }, { stays: mk(2027, [JAN]), hid: HID(2027) }));
ok(r.d.status === "fail" && !last("gsheet_apply_resv") && !last("guest_put_sync"), "1월에 2026 파일을 못 읽음: 새해 파일만으로 저장하지 않음");
// 3) 크게 줄어 멈춤 → 자정을 넘김
reset("2027-01-03"); r = await go("2027-01-03T23:50:00", [B("2027-01-03T14:00:00Z"), A()], parts({ stays: mk(2026, [DEC, JAN], 4), hid: HID(2026) }, { fail: "head" }));
ok(r.d.status === "hold" && !last("guest_put_sync"), "크게 줄면 멈춤 · 손님 줄도 넣지 않음");
r = await go("2027-01-04T00:10:00", [B("2027-01-03T14:00:00Z"), A()], parts({ stays: mk(2026, [DEC, JAN], 4), hid: HID(2026) }, { fail: "head" }));
state.file_modified = null; r = await go("2027-01-04T00:20:00", [B("2027-01-03T14:00:00Z"), A()], parts({ stays: mk(2026, [DEC, JAN], 4), hid: HID(2026) }, { fail: "head" }));
ok(r.d.status === "hold" && last("gsheet_apply_resv").p.diff.before.stay === 20, "멈춤이 자정을 넘겨 오늘 판이 없어도 어제 판과 비교해 계속 멈춤");
// [확인하고 반영] 전: 같은 파일은 다시 읽지 않음 → 누른 뒤(멈춘 판이 저장되고 hold_at 비움): 파일이 그대로여도 한 번 더 읽어 손님 줄까지
NOW = kst("2027-01-04T00:25:00"); const again = async () => (await post({ step: "file", v: 2, files: [B("2027-01-03T14:00:00Z"), A()] })).status;
const before = await again(); Object.assign(boards, last("gsheet_apply_resv").p.days); state.hold_at = null; const after = await again();
r = await go("2027-01-04T00:30:00", [B("2027-01-03T14:00:00Z"), A()], parts({ stays: mk(2026, [DEC, JAN], 4), hid: HID(2026) }, { fail: "head" }));
ok(before === "nochange" && after === "need" && r.d.status === "ok" && last("guest_put_sync").p_rows.length === 4 && await again() === "nochange", "[확인하고 반영] 뒤: 파일이 그대로여도 다음 실행에서 손님 줄까지 넣고, 그다음은 변경 없음");
// 4) 평소(6월)는 그대로
Object.assign(state, { file_id: null, file_modified: null }); boards = {}; r = await go("2026-06-10T09:00:00", [A("2026-06-10T00:00:00Z")], { stays: mk(2026, [["2026-06-08", "2026-06-12"]]), hid: HID(2026) });
ok(r.d.status === "ok" && !("yr" in last("gsheet_apply_resv").p.stayIndex) && last("gsheet_apply_resv").p.file.modified === "2026-06-10T00:00:00Z", "6월: 예전과 같은 저장(해 넘김 표시 없음)");
// 5) D5(재검수 ④): 손님 줄만 저장 실패
{ const M = "2026-06-11T00:00:00Z", D = { stays: mk(2026, [["2026-06-08", "2026-06-14"]]), hid: HID(2026) }, cnt = (f: string) => calls.filter(x => x.f === f).length, marks = () => calls.filter(x => x.f === "gsheet_resv_mark").map(x => x.b.p);
  const start = () => { Object.assign(state, { file_id: null, file_modified: null, hold_at: null }); boards = {}; };
  start(); gFail = 1; r = await go("2026-06-11T10:00:00", [A(M)], D);
  ok(r.d.status === "ok" && cnt("guest_put_sync") === 2 && cnt("gsheet_apply_resv") === 1 && !marks().length && state.file_modified === M, "D5 손님 저장이 한 번 실패: 그 자리에서 다시 넣고 성공 · 판 저장 1번");
  start(); gFail = 2; r = await go("2026-06-11T10:00:00", [A(M)], D);
  ok(r.d.status === "fail" && r.d.code === "guest" && cnt("guest_put_sync") === 2 && cnt("gsheet_apply_resv") === 1 && Object.keys(boards["2026-06-11"]).length === 20 && marks().length === 1 && marks()[0].code === "guest" && !/가b|TT00|손님\d/.test(JSON.stringify(marks())), "D5 두 번 다 실패: 판은 1번 저장 · 실패로 기록(값 없음)");
  gFail = 2; r = await go("2026-06-11T10:20:00", [A(M)], D);
  ok(r.f.status === "need" && r.d.code === "guest" && last("gsheet_apply_resv").p.n === 0, "D5 파일이 그대로여도 다시 읽음 · 또 실패해도 바뀐 방 0");
  r = await go("2026-06-11T10:40:00", [A(M)], D);
  ok(r.f.status === "need" && r.d.status === "ok" && last("guest_put_sync").p_rows.length === 20 && cnt("gsheet_apply_resv") === 1 && last("gsheet_apply_resv").p.n === 0 && !last("gsheet_apply_resv").p.changes.length, "D5 살아난 뒤: 손님 20줄을 넣음 · 판 저장 1번 · 바뀐 방 0(같은 변화를 두 번 적지 않음)");
  ok((await go("2026-06-11T10:45:00", [A(M)], D)).f.status === "nochange", "D5 그다음은 변경 없음");
  start(); applyFail = 1; r = await go("2026-06-11T10:00:00", [A(M)], D); const n1 = (await go("2026-06-11T10:20:00", [A(M)], D)).d;
  ok(r.d.code === "db" && n1.status === "ok" && Object.keys(boards["2026-06-11"]).length === 20, "판 저장만 실패: 실패로 기록 · 다음에 둘 다 다시");
  // 멈춤 중 손님 실패(파일 하나 = 멈춰도 손님 줄은 넣음) → 다시 읽어 넣고, 멈춤은 그대로
  start(); boards["2026-06-11"] = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["main-" + (301 + i), { stay: "연박" }])); const few = { stays: mk(2026, [["2026-06-08", "2026-06-14"]], 4), hid: HID(2026) };
  gFail = 2; r = await go("2026-06-11T11:00:00", [A(M)], few); const h1 = !!state.hold_at, m1 = marks()[0].msg; NOW = kst("2026-06-11T11:05:00"); const f2 = await post({ step: "file", files: [A(M)] }); const d2 = await post({ step: "data", files: [A(M)], file: f2.file, today: "2026-06-11", ...few });
  ok(r.d.code === "guest" && /확인 대기/.test(m1) && h1 && f2.status === "need" && d2.status === "hold" && last("guest_put_sync").p_seen === null && !!state.hold_at && state.file_modified === M + "|h", "D5 멈춤과 겹침: 손님만 다시 넣고 멈춤은 그대로(사라짐 표시 안 함)");
}
// 6) D4: 멈춤이 며칠 이어져 비교할 판이 없음
{ const M = "2026-06-11T00:00:00Z", few = { stays: mk(2026, [["2026-06-08", "2026-06-20"]], 4), hid: HID(2026) }, H = { before: { stay: 20 }, after: { stay: 4 }, lost: 0 };
  const run = async (at: string) => { NOW = kst(at); calls = []; const f = await post({ step: "file", files: [A(M)] }); return { f, d: f.status === "need" ? await post({ step: "data", files: [A(M)], file: f.file, today: at.slice(0, 10), ...few }) : null }; };
  Object.assign(state, { file_id: "A", file_modified: M + "|h", hold_at: new Date(kst("2026-06-11T09:00:00")).toISOString(), hold_diff: H }); boards = {};
  let x = await run("2026-06-14T00:05:00"); const p = last("gsheet_apply_resv").p;
  ok(x.d.status === "hold" && p.hold && p.diff.before.stay === 20 && !Object.keys(boards).length && !!state.hold_at && last("guest_put_sync").p_seen === null, "D4 사흘째 0시(비교할 판 없음): 확인 없이 반영하지 않고 계속 멈춤 · 화면 숫자 유지");
  x = await run("2026-06-15T00:05:00"); ok(x.d.status === "hold" && last("gsheet_apply_resv").p.at === NOW, "D4 다음 날에도 멈춤 · 대기 내용은 새로 읽은 것([확인하고 반영] 30분 안에 듦)");
  Object.assign(boards, last("gsheet_apply_resv").p.days); state.hold_at = null; state.hold_diff = null;   // [확인하고 반영](gsheet_resv_confirm이 하는 일)
  x = await run("2026-06-15T00:10:00"); ok(x.d.status === "ok" && !state.hold_at && (await run("2026-06-15T00:15:00")).f.status === "nochange", "D4 [확인하고 반영] 뒤: 풀리고 손님 줄까지 넣음 · 그다음 변경 없음");
  Object.assign(state, { file_id: null, file_modified: null }); boards = {}; ok((await run("2026-06-16T09:00:00")).d.status === "ok", "멈춘 적이 없으면 비교할 판이 없어도 지금처럼 반영(첫 연동)");
}
console.log(fail ? "해 넘김 서버 함수 연습: 실패 " + fail : "해 넘김 서버 함수 연습: 통과"); Deno.exit(fail ? 1 : 0);
