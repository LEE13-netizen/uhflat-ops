// 서버 함수 gsheet-resv 연습 실행 — 쓰던 예약표를 번호로 따르기(대표 결정 637). 진짜 Supabase · 구글에 연결하지 않음, 지어낸 자료만.
//   실행: deno run --allow-env --allow-read tools/qa/gsheet-resv-pin-smoke.ts   (run-all에는 넣지 않음 — Deno가 필요. 서버 함수를 고칠 때 손으로. 판단 자체는 sheet-pin-test.js가 늘 본다)
let fail = 0; const ok = (c: boolean, m: string, x?: unknown) => { console.log((c ? "[PASS] " : "[FAIL] ") + m + (c ? "" : " — " + JSON.stringify(x))); if (!c) fail++; };
let NOW = Date.parse("2027-01-05T12:00:00+09:00"); Date.now = () => NOW;
for (const [k, v] of Object.entries({ SUPABASE_URL: "https://vgdavojjtfchdlfzngtk.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "x", SUPABASE_ANON_KEY: "x", SYNC_CALL_SECRET: "s" })) Deno.env.set(k, v);
const state: any = { file_id: "A", file_modified: "old", hold_at: null }; let calls: any[] = [], stateFail = false, bookOff = true; const book: any = {};
const nos = Array.from({ length: 20 }, (_, i) => String(301 + i)), prop = { buildings: [{ id: "main", name: "본관" }, { id: "annex", name: "신관" }], rooms: Object.fromEntries(nos.flatMap(n => [["main-" + n, { b: "main", no: n }], ["annex-" + n, { b: "annex", no: n }]])) };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (i: any, n?: any) => {
  const r = new Request(i, n), u = new URL(r.url); if (u.pathname === "/rest/v1/sync_state") return stateFail ? J({ code: "57014", message: "x" }, 500) : J(state);
  const f = u.pathname.split("/").pop()!, b = await r.json(); calls.push({ f, b });
  if (f === "gsheet_resv_try_start") return J(true);
  if (bookOff && /^gsheet_book_/.test(f)) return J({ code: "PGRST202", message: "x" }, 404);
  if (f in book) return book[f] === "ERR" ? J({ code: "57014", message: "x" }, 500) : J(book[f]);
  if (f === "gsheet_resv_input") return J({ prop, days: { [b.p_today]: { rooms: Object.fromEntries(Object.keys(prop.rooms).map(k => [k, { stay: "연박" }])) } }, settings: {}, busy: [] });
  if (f === "gsheet_apply_resv") { state.file_id = b.p.file.id; state.file_modified = b.p.file.modified; return J({ hold: !!b.p.hold, n: b.p.n }); }
  return J(f === "guest_put_sync" ? { ok: b.p_rows.length } : null);
}) as typeof fetch;
let h: any; (Deno as any).serve = (x: any) => { h = x; return { finished: Promise.resolve(), shutdown() {} }; };
await import("../../supabase/functions/gsheet-resv/index.ts");
const post = async (b: unknown) => await (await h(new Request("http://x/", { method: "POST", headers: { "x-sync-secret": "s" }, body: JSON.stringify(b) }))).json();
const last = (f: string) => { const c = calls.filter(x => x.f === f).pop(); return c && c.b.p; };
const cell = (s: string, e: string, id: string) => ({ s, e, ch: "아고다", ext: false, txt: "", z: false, a: 1, cci: "", cco: "", ids: [id] });
const B = (L: string[]) => ({ rooms: Object.fromEntries(L.map((n, i) => [n, { dong: "A", label: "T", cells: { "2026-12-28": cell("2026-12-28", "2026-12-31", "b" + (10 + i)), "2027-01-01": cell("2027-01-01", "2027-01-10", "b" + (10 + i)) }, rows: {} }])) }), good = { main: B(nos), annex: B(nos) };
const f = (id: string, name: string, m = "2027-01-05T02:30:00.000Z") => ({ id, name, modifiedTime: m });
const go = async (files: any[], stays: any, more = {}) => { calls = []; state.hold_at = null; const a = await post({ step: "file", v: 2, files }); return { a, d: a.status === "need" ? await post({ step: "data", files, file: a.file, today: "2027-01-05", stays, hid: {}, ...more }) : null }; };
const HQ = f("H", "01. 2027 [가짜] 예약표"), OT = f("O", "02. 2026 [다른지점] 예약표", "2027-01-05T02:50:00.000Z");

let r = await go([OT, HQ, f("A", "새 이름 예약표 27")], good);
ok(r.a.status === "need" && r.a.file.id === "A" && r.a.use === "A" && !r.a.parts && r.d.status === "ok" && state.file_id === "A", "이름이 통째로 바뀌고 다른 파일이 더 있어도 쓰던 파일로 반영 · 번호를 스크립트에 알려 줌", r);
ok((await go([HQ, f("A", "새 이름 예약표 27")], good)).a.use === "A" && last("gsheet_resv_mark").status === "nochange", "변경 없음 답에도 번호가 들어감");
state.file_modified = "old"; r = await go([HQ, OT, f("C", "01. 2026 [가짜] 예약표")], good);
ok(r.a.code === "gone" && r.a.use === "A" && !last("gsheet_apply_resv") && /저절로 바꾸지 않았습니다/.test(last("gsheet_resv_mark").msg), "쓰던 파일이 안 보임: 이름이 맞는 다른 파일이 있어도 멈추고 까닭을 남김 · 번호는 알려 줘 스크립트가 직접 찾아보게", r);
stateFail = true; r = await go([f("C", "01. 2026 [가짜] 예약표")], good); ok(r.a.code === "db" && !last("gsheet_apply_resv"), "기억한 번호를 읽지 못하면 이름으로 고르지 않고 멈춤", r); stateFail = false;
state.file_id = null; const far = Array.from({ length: 20 }, (_, i) => String(901 + i)); r = await go([OT], { main: B(far), annex: B(far) });
ok(r.d.code === "other" && !last("gsheet_apply_resv") && !calls.some(c => c.f === "guest_put_sync") && state.file_id === null, "처음 읽는 파일이 다른 지점 예약표: 판 · 손님 줄 저장 0 · 번호도 기억하지 않음", r);
Deno.env.set("GDRIVE_RESV_FILE", "N"); state.file_id = "A"; r = await go([f("A", "01. 2026 [가짜] 예약표"), f("N", "새로 옮긴 예약표")], good); ok(r.a.file.id === "N" && r.d.status === "ok" && r.a.use === "N", "비상: 함수 비밀로 정한 번호가 먼저", r); Deno.env.delete("GDRIVE_RESV_FILE");
state.file_id = "A"; state.file_modified = "old"; r = await go([f("A", "01. 2026 [가짜] 예약표")], { main: B(nos) }); ok(r.d.code === "other" && /신관 탭/.test(r.d.msg) && !last("gsheet_apply_resv"), "한 동 탭만 읽힘: [확인하고 반영]으로 신관이 비워지지 않게 멈춤", r);
r = await go([f("A", "01. 2026 [가짜] 예약표")], good, { odd: 2 }); ok(r.d.status === "ok" && /읽지 못한 줄 2개/.test(JSON.stringify(last("gsheet_apply_resv").stayIndex.yr.warn)), "호수로 못 읽은 줄 수를 화면 알림으로", r);
NOW = Date.parse("2027-01-05T18:00:00+09:00"); state.file_modified = "2027-01-05T02:30:00.000Z"; state.file_id = "A"; r = await go([f("A", "01. 2026 [가짜] 예약표")], good); ok(last("gsheet_resv_mark").code === "oldyear" && /6시간째/.test(last("gsheet_resv_mark").msg), "낮에 6시간 조용하면 멈춤으로 알림", r);
// ---- C: 새 예약표로 바꾸기(DB 규칙 0124) ----
const MA = "2027-01-05T02:30:00.000Z", fA = f("A", "01. 2026 [가짜] 예약표", MA), fN = f("N", "01. 2027 [가짜] 예약표", "2027-01-05T08:50:00.000Z"), file = async (files: any[]) => { calls = []; state.hold_at = null; state.file_modified = MA; state.file_id = "A"; return await post({ step: "file", v: 2, files }); };
const cand = (o = {}) => ({ id: "N", name: "01. 2027 [가짜] 예약표", mod: fN.modifiedTime, mods: 9, first: "2027-01-05T04:00:00Z", last: "2027-01-05T08:50:00Z", ...o });
r = await file([fA, fN]); ok(r.status === "nochange" && !r.peek, "0124가 아직 없음(함수 없음): 지금처럼 마지막으로 반영한 예약표를 계속", r);
bookOff = false; book.gsheet_book_get = { id: null, auto: false }; book.gsheet_book_seen = { auto: false, cands: [cand()] };
r = await file([fA, fN, f("K", "01. 2026 [가짜] 예약표 - 복사본"), f("Z", "ㅁㅁㅁㅁㅁ"), f("T", "테트리스 실험 사본 (연동 안 됨)"), f("T2", "예약표 (연동 안 됨)")]); ok(r.peek && r.peek.id === "N" && last("gsheet_book_seen").files.map((x: any) => x.id).join() === "N" && last("gsheet_book_seen").base === MA, "조용한 지 6시간: 후보를 세고(복사본 · 뜻 없는 이름은 안 보냄) 살펴볼 파일을 스크립트에 알려 줌", [r, last("gsheet_book_seen")]);
book.gsheet_book_stay = Object.fromEntries(Object.keys(prop.rooms).map(k => [k, [["2026-12-28", "2027-01-11"]]])); const rooms = { main: Object.fromEntries(nos.map(x => [x, [["2026-12-28", "2026-12-31"], ["2027-01-01", "2027-01-10"]]])), annex: Object.fromEntries(nos.map(x => [x, [["2027-01-01", "2027-01-10"]]])) };
calls = []; r = await post({ step: "peek", id: "N", modified: fN.modifiedTime, rooms }); ok(r.status === "ok" && last("gsheet_book_peek").rooms === 100 && last("gsheet_book_peek").nights === 100 && !/30[0-9]/.test(JSON.stringify(last("gsheet_book_peek"))), "살펴본 결과는 숫자만 저장(방 · 날짜 없음)", last("gsheet_book_peek"));
const good2 = { peekAt: "2027-01-05T08:55:00Z", peekMod: fN.modifiedTime, rooms: 100, nights: 98 };
book.gsheet_book_seen = { cands: [cand(good2)] }; book.gsheet_book_auto = "would"; r = await file([fA, fN]); ok(r.status === "nochange" && last("gsheet_book_auto").from === "A" && last("gsheet_resv_mark").code === "oldyear", "꺼져 있으면(지켜보기) 바꾸지 않고 기록만 · 6시간 알림은 그대로", [r, last("gsheet_resv_mark")]);
book.gsheet_book_auto = "switch"; r = await file([fA, fN]); ok(r.status === "moved", "켜져 있고 확실하면 바꿈", r);
book.gsheet_book_get = { id: "N", auto: true }; r = await file([fA, fN]); ok(r.status === "need" && r.file.id === "N" && r.use === "N", "다음 실행: 새 예약표를 읽고 정산 · 연락처에도 그 번호", r);
book.gsheet_book_get = { id: null, auto: true }; r = await file([fN]); ok(r.code === "gone" && r.use === "A" && !last("gsheet_book_auto"), "쓰던 예약표가 사라짐: 켜져 있어도 저절로 바꾸지 않음", r);
book.gsheet_book_seen = { cands: [cand({ mods: 0 })] }; r = await file([fN]); ok(r.code === "gone" && r.peek && r.peek.id === "N", "사라졌을 때도 사람이 고를 수 있게 살펴볼 파일을 알려 줌", r);
book.gsheet_book_seen = "ERR"; r = await file([fA, fN]); ok(r.status === "nochange", "찾기가 잘못돼도 지금 연동은 그대로", r);
book.gsheet_book_get = "ERR"; r = await file([fA, fN]); ok(r.code === "db" && !last("gsheet_apply_resv"), "고른 번호를 읽지 못하면 옛 예약표로 되돌아가 읽지 않고 멈춤", r);
console.log(fail ? "번호로 따르기 연습: 실패 " + fail : "번호로 따르기 연습: 통과"); Deno.exit(fail ? 1 : 0);
