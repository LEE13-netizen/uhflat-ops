// 구글 예약표 자동 연동(DB 규칙 0045) — 서버 함수. 설계: docs/구글연동-예약표-설계.md 10 · 11장
//   회사 계정 Apps Script(tools/gsheet-push/Code.gs syncResv)가 10분마다 보낸다. 메모는 스크립트 안에서 해석하고(대표 결정 91 = 나)
//   여기에는 칸 구조 · 판정 값 · 예약자 정보 결과만 온다. 서버는 받은 것을 검사(resv-sync-core clean)하고 파일 올리기와 같은 계산 → 저장.
//   단계(본문 JSON step): plan → 읽을 것 / file → 파일 고르기 · 수정 시각 같으면 "변경 없음" / data → 계산 · 저장 / fail → 스크립트 쪽 오류 종류만
//   청소표 연동(gsheet-sync)과 따로 둔다 — 예약표가 느리거나 멈춰도 청소표 연동은 그대로(대표 지시 "운영 청소표 연동을 깨지 않게").
//   부르는 곳: 스크립트만(머리글 x-sync-secret = 함수 비밀 SYNC_CALL_SECRET, 청소표와 같은 값).
//   예약자 정보: 운영 DB에서만 실제 값. 시험 DB · 그 밖의 곳은 가짜 값(손님n · TEST… · 0100000…)으로만 넣는다.
//   로그 · 오류 글에 시트 값(이름 · 예약번호 · 연락처)을 넣지 않는다 — 종류 코드만.
//   배포: verify_jwt 끔(스크립트는 Supabase 로그인 토큰이 없음). 묶음: node tools/deploy/gsheet-resv-bundle.js
import { adminClient, json, cors } from "../_shared/common.ts";

await import("../_shared/seocho-ct.js");
await import("../_shared/rooms.js");
await import("../_shared/resv-sync-core.js");
const OPS = (globalThis as any).OPS;
const CORE = OPS.ResvSyncCore, CT = OPS.SeochoCT, ROOMS = OPS.Rooms;
const PROD_REF = "vtlzettgvppkjrvipvyj";
const MAX_BODY = 12_000_000;   // 칸 구조(메모 없음) — 실측 뒤 조정
const GUEST_WAIT = 15_000;     // 손님 줄 저장을 기다리는 시간(한 번, 두 번까지) — 스크립트가 기다리는 60초 안
const BRANCH = Deno.env.get("OPS_BRANCH") || "SEOCHO";

class SyncError extends Error { constructor(public code: string, msg: string) { super(msg); } }
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
function isProd() { try { return new URL(Deno.env.get("SUPABASE_URL") || "").hostname.split(".")[0] === PROD_REF; } catch { return false; } }

// 쓰는 예약표의 번호(637): ① 함수 비밀 GDRIVE_RESV_FILE(쓰던 파일을 잃어 사람이 정할 때만) ② 마지막으로 반영한 파일. 못 읽으면 이름으로 고르지 않고 멈춘다
//   「확인 대기」로 멈춘 파일의 번호도 file_id에 남지만, 번호가 있는 동안에는 같은 파일만 읽으므로 처음 켤 때 말고는 다른 파일이 들어오지 않는다
async function stateOf(admin: any) {
  const { data: st, error } = await admin.from("sync_state").select("file_id, file_modified, hold_at").eq("source", "resv").maybeSingle();
  if (error) throw new SyncError("db", "OPS 자료 읽기 실패(" + (error.code || "") + ")");
  // 0124: 프론트가 고른(또는 저절로 바꾼) 파일이 먼저. 규칙이 아직 없으면(함수 없음) 마지막으로 반영한 파일 — 다른 오류면 옛 파일로 되돌아가 읽지 않게 멈춘다
  const { data: bk, error: be } = await admin.rpc("gsheet_book_get");
  if (be && be.code !== "PGRST202") throw new SyncError("db", "OPS 자료 읽기 실패(" + (be.code || "") + ")");
  const env = Deno.env.get("GDRIVE_RESV_FILE") || "";
  return { st, pin: env || (bk && bk.id) || (st && st.file_id) || "", book: !be && !env };   // book = 새 예약표 찾기를 하는가
}
// 새 예약표로 옮겼는지 지켜보기(637 C). 쓰던 파일이 1시간 넘게 조용하거나 사라졌을 때만 세고, 읽어 볼 파일은 한 번에 하나. 여기서 무엇이 잘못돼도 지금 연동은 그대로 간다
//   → { peek } 살펴볼 파일 · { moved } 저절로 바꿈
async function watchBook(admin: any, files: any, pin: string, base: string, gone: boolean, now: number) {
  try {
    if (!gone && CORE.quietH(base, now) < CORE.BOOK.WATCH_H) return {};
    const L = (Array.isArray(files) ? files : []).filter((f: any) => f && f.id && String(f.id) !== pin && f.modifiedTime && /예약표/.test(CORE.nm(f.name)) && !CORE.COPY_RE.test(f.name)).slice(0, 20)
      .map((f: any) => ({ id: String(f.id).slice(0, 100), name: CORE.nm(f.name).slice(0, 100), mod: String(f.modifiedTime).slice(0, 40) }));
    if (!L.length) return {};
    const { data, error } = await admin.rpc("gsheet_book_seen", { p: { base, files: L } });
    if (error || !data) return {};
    const quiet = CORE.isQuiet(base, now);
    if (!gone && !quiet) return {};
    const sure = gone ? null : CORE.sureOf(data.cands, now);   // 사라진 때는 저절로 바꾸지 않는다 — 사람이 고른다
    if (sure) {
      const { data: did } = await admin.rpc("gsheet_book_auto", { p: { id: sure.id, from: pin, info: { rooms: sure.rooms, nights: sure.nights, mods: sure.mods } } });
      console.log(JSON.stringify({ book: did || "", rooms: sure.rooms, nights: sure.nights, mods: sure.mods }));   // 숫자만
      if (did === "switch") return { moved: true };
    }
    const p = CORE.peekOf(data.cands, now, gone);
    return p ? { peek: { id: p.id, modifiedTime: p.mod } } : {};
  } catch (_e) { return {}; }
}
async function peekStep(admin: any, b: any, now: number) {
  const id = String(b.id || "").slice(0, 100), mod = String(b.modified || "").slice(0, 40), put = (x: any) => admin.rpc("gsheet_book_peek", { p: Object.assign({ id, mod }, x) });
  if (!id) return { status: "fail", code: "shape" };
  if (b.fail) { await put({ fail: String(b.fail).replace(/[^a-z]/g, "").slice(0, 20) || "err" }); return { status: "ok" }; }
  const T0 = CORE.kstDate(now), { data: inp, error } = await admin.rpc("gsheet_resv_input", { p_today: T0 }), sx = await admin.rpc("gsheet_book_stay");
  if (error || sx.error || !inp) return { status: "fail", code: "db" };
  const m = CORE.matchBook(b.rooms, inp.prop, sx.data, ROOMS.bmapOf(inp.prop || null), now);
  await put(m || { fail: "shape" });
  return { status: "ok", say: m ? "호수 " + m.rooms + "% · 밤 " + m.nights + "%" : "모양 다름" };
}
// 스크립트(정산 · 청소표 연락처)가 따라 읽을 파일 번호. null = 번호 없이 예전 이름 규칙으로
const useOf = (pick: any) => pick.hold ? pick.file.id : null;

async function fileStep(admin: any, b: any, now: number) {
  const { st, pin, book } = await stateOf(admin);
  const pick = CORE.pickFile(b.files, now, undefined, pin);
  if (!pick.ok) throw pick.code === "gone" ? Object.assign(new SyncError(pick.code, pick.msg), { use: pin }, book ? await watchBook(admin, b.files, pin, "", true, now) : {}) : new SyncError(pick.code, pick.msg);   // gone: 번호를 알려 줘 스크립트가 다음 실행에서 번호로 직접 찾아보게
  const stale = st && st.hold_at && Date.parse(st.hold_at) < now - 25 * 60e3;   // 큰 변화 대기가 오래되면 다시 읽어 새로 판단
  const two = b.v === 2 && pick.parts.length > 1, tag = two ? pick.tag2 : pick.tag;   // v 2 = 두 해 파일을 함께 읽는 스크립트(없으면 지금처럼 파일 하나)
  // 손님 줄만 못 넣은 때의 표식은 끝에 "|g"(D5): 아래 비교에 맞지 않아 파일이 그대로여도 다시 읽는다
  // 멈춤(hold)으로 저장한 표식은 끝에 "|h": 프론트가 [확인하고 반영]을 누른 뒤(hold_at 비움)에는 파일이 그대로여도 한 번 더 읽어 손님 줄까지 넣는다
  if (st && !stale && st.file_id === pick.file.id && (st.file_modified === tag || (st.file_modified === tag + "|h" && st.hold_at))) {
    const w: any = book && pick.pinned ? await watchBook(admin, b.files, pin, pick.file.modifiedTime, false, now) : {};
    if (w.moved) return { status: "moved" };   // 번호를 바꿨다 — 다음 실행이 새 파일을 읽는다(「변경 없음」이 아니라서 스크립트가 바로 다시 묻는다)
    const old = CORE.staleMsg(pick, now, two);   // 해 넘김: 앞 해 파일이 오래 안 바뀜 — "변경 없음(성공)"으로 두면 아무도 모른다
    await admin.rpc("gsheet_resv_mark", { p: old ? { status: "fail", code: "oldyear", msg: old, why: "push" } : { status: "nochange", why: "push" } });
    return Object.assign({ status: "nochange", book: pick.hold || 0, use: useOf(pick) }, w.peek ? { peek: w.peek } : {});   // book = 스크립트(정산 · 청소표 연락처)가 따를 스위치(결정 624)
  }
  return Object.assign({ status: "need", file: pick.file, book: pick.hold || 0, use: useOf(pick) }, two ? { parts: pick.parts } : {});
}

async function dataStep(admin: any, b: any, now: number) {
  const { pin } = await stateOf(admin), pick = CORE.pickFile(b.files, now, undefined, pin);
  if (!pick.ok) throw new SyncError(pick.code, pick.msg);
  if (!b.file || b.file.id !== pick.file.id) throw new SyncError("shape", "보낸 파일이 고른 예약표와 다릅니다");
  const T0 = CORE.kstDate(now);
  if (b.today !== T0) throw new SyncError("shape", "스크립트의 오늘 날짜가 서버와 다릅니다");
  let stays: any, hid: any, two = false;
  const warn: string[] = pick.warn.slice(), hasNew = pick.parts.length > 1, year = +T0.slice(0, 4);
  const drop = { resNo: 0 };   // 388: 꼴이 틀려 비운 예약번호 수(값 없음)
  try {
    if (b.v === 2 && hasNew) {   // 두 해: parts = [{ id, stays, hid } | { id, fail }] — 앞 해 파일을 못 읽었으면 저장하지 않고, 새해 파일만 못 읽었으면 앞 해 파일로 계속
      const of = (role: string) => { const f = pick.parts.find((x: any) => x.role === role).file; return { f, p: (Array.isArray(b.parts) ? b.parts : []).find((x: any) => x && x.id === f.id) }; };
      const o = of("old"), n = of("new"), ny = +n.f.name.match(/\d{4}/)[0];
      if (!o.p || o.p.fail) throw new SyncError(o.p && o.p.fail === "gperm" ? "gperm" : "gapi", (ny - 1) + "년 예약표를 읽지 못해 이번에는 반영하지 않았습니다");
      stays = CORE.clean(o.p.stays, drop); hid = CORE.cleanHid(o.p.hid); two = true;
      let neu: any = null, nh: any = null;
      if (n.p && !n.p.fail) { try { neu = CORE.clean(n.p.stays, drop); nh = CORE.cleanHid(n.p.hid); } catch (_e) { neu = null; } }
      if (neu && (neu.main || neu.annex)) {
        const m = CORE.mergeYears({ old: stays, neu, oldHid: hid, newHid: nh, newYear: ny, oldMod: o.f.modifiedTime, newMod: n.f.modifiedTime, nowMs: now, CT });
        stays = m.stays; hid = m.hid; warn.push(...m.warn);
      } else warn.push(ny + "년 예약표를 읽지 못해(탭 이름 · 날짜 줄 · 호수 칸 확인) " + (ny - 1) + "년 예약표로 반영합니다");
    } else {
      // 두 파일을 읽는 사이 서버가 "한 해만"으로 바뀌었으면(배포 직후 한 번) 고른 파일 것만 쓴다
      const src = b.stays ? b : (Array.isArray(b.parts) ? b.parts : []).find((x: any) => x && x.id === pick.file.id && !x.fail) || b;
      stays = CORE.clean(src.stays, drop); hid = CORE.cleanHid(src.hid);
      if (hasNew && year > pick.py) warn.push(year + "년 예약표가 생겼지만 스크립트가 아직 함께 읽지 못해 " + pick.py + "년 예약표로 반영합니다");
    }
  }
  catch (e) { if (e instanceof SyncError) throw e; throw new SyncError("shape", "보낸 예약표 결과의 모양이 올바르지 않습니다(" + String((e as Error).message).slice(0, 30) + ")"); }
  if (!stays.main && !stays.annex) throw new SyncError("head", "예약표에서 객실 줄을 찾지 못했습니다");
  if (CORE.noPast(stays, now)) throw new SyncError("nopast", "지난해 12월 예약을 읽지 못해 이어 묵는 손님을 확인할 수 없습니다 — " + (year - 1) + "년 예약표가 있는지 확인해 주세요");
  if (drop.resNo) console.log("resv resNoDrop " + drop.resNo);   // 숫자만 — 값 · 객실은 남기지 않음
  // 같은 계산에 필요한 것: 객실 정보 · 지난 62일 ~ 내일 객실 상태(청소 기록 · 프론트 확정) · 설정(전체재실 주기) · 오늘 진행 기록
  // ops_docs는 service_role이 직접 읽지 못한다(설계상 함수로만 — 운영에서 403이라 빈 값으로 계산하던 것, 2026-12-13 확인) →
  //   계산에 필요한 칸만 DB 규칙 0065 함수 한 번으로. 못 읽으면 빈 값으로 계산하지 않고 실패로 멈춘다(멈춤 장치 · 객실 정보를 지키기 위해)
  const { data: inp, error: inErr } = await admin.rpc("gsheet_resv_input", { p_today: T0 });
  if (inErr || !inp) throw new SyncError("db", "OPS 자료 읽기 실패(" + ((inErr && inErr.code) || "") + ")");
  const other = CORE.notOurs(stays, inp.prop, ROOMS.bmapOf(inp.prop || null), !!pick.pinned);   // 637: 다른 지점 · 다른 표면 반영하지 않음
  if (other) throw new SyncError("other", other);
  const odd = Number.isInteger(b.odd) && b.odd > 0 && b.odd < 1000 ? b.odd : 0;   // 호수로 읽지 못한 줄 수(스크립트가 셈)
  if (odd) warn.push("예약표 호수 칸에서 읽지 못한 줄 " + odd + "개 — 그 방은 빠져 있습니다. 호수는 숫자로 적어 주세요");
  const S = inp.settings || {};
  OPS.CTX = Object.assign(OPS.CTX || {}, { stayCycle: +S.stayCycle || 3, forceDays: +S.forceDays || 7 });   // 화면 app.js와 같은 설정값
  const days = CORE.daysFromInput(inp.days);
  const busy = Array.isArray(inp.busy) ? inp.busy.map(String) : [];
  let yRooms: any = null;   // 오늘 판이 아직 없으면(멈춤이 자정을 넘김) 어제 판으로 비교 — 같은 함수(0065)에 어제 날짜
  if (!(days[T0] && days[T0].rooms)) {
    const Y = CORE.addDays(T0, -1), { data: yi, error: ye } = await admin.rpc("gsheet_resv_input", { p_today: Y });
    if (ye) throw new SyncError("db", "OPS 자료 읽기 실패(" + (ye.code || "") + ")");
    const yd = CORE.daysFromInput(yi && yi.days)[Y]; yRooms = (yd && yd.rooms && Object.keys(yd.rooms).length) ? yd.rooms : null;
  }
  let held: any = null;   // D4: 비교할 판이 오늘 · 어제 모두 없는데 아직 멈춰 있으면 계속 멈춘다(앞 숫자를 그대로 보임)
  if (!(days[T0] && days[T0].rooms) && !yRooms) {
    const { data: hs, error: he } = await admin.from("sync_state").select("hold_at, hold_diff").eq("source", "resv").maybeSingle();
    if (he) throw new SyncError("db", "OPS 자료 읽기 실패(" + (he.code || "") + ")");
    if (hs && hs.hold_at) held = { diff: hs.hold_diff || null };
  }
  const yr = year > pick.py || warn.length || pick.hold ? Object.assign({ src: pick.py, two, warn: warn.slice(0, 6) }, pick.hold ? { hold: 1 } : {}) : null;
  const res = CORE.compute({ stays, hid, nowMs: now, prop: inp.prop || null, days, busy, yRooms, held, yr, file: { id: pick.file.id, name: pick.file.name, modified: b.v === 2 && hasNew ? pick.tag2 : pick.tag }, ROOMS, CT });
  const p = Object.assign({}, res.apply, { ms: Date.now() - now, why: "push" });
  let g: any = null, gFail = "";
  // 238(DB 규칙 0068): 읽은 숙박 목록(p_seen)도 보내 예약표에서 사라진 줄을 '사라짐' 표시. 예약표가 크게 줄어 멈춘 때(결정 92 · ERR-029)는
  //   읽기가 잘못됐을 수 있으므로 보내지 않는다(넣기 · 합치기만).
  const seen = p.hold ? null : res.seen;
  // D5: 손님 줄을 판보다 먼저 넣는다 — 못 넣었다는 표식("|g")을 판 저장 한 번에 함께 남기려고. 뒤에 따로 적으면 DB가 끊긴 때 그 기록도 빠지고, 판을 두 번 저장하게 된다.
  //   같은 줄을 다시 넣어도 바뀐 것이 없으면 저장 · 감사 기록이 생기지 않는다(guest_upsert)
  if (hasNew && p.hold) g = { skip: "hold" };   // 두 해 파일이 있을 때 멈췄으면 손님 줄도 넣지 않는다(틀린 입실일 1/1 줄이 생기지 않게)
  else if (res.guests.length || seen) {   // 예약자 정보(0028): 대기와 상관없이 넣는다(덮어쓰기 없이 합치기만 — 0028 guest_upsert)
    const args = { p_rows: isProd() ? res.guests : CORE.fakeGuests(res.guests), p_branch: BRANCH, p_seen: seen };
    const put = () => admin.rpc("guest_put_sync", args).abortSignal(AbortSignal.timeout(GUEST_WAIT));   // 손님 쪽이 늦어도 판 저장은 한다
    let q = await put();
    if (q.error) { await new Promise(r => setTimeout(r, 1500)); q = await put(); }
    if (q.error) gFail = String(q.error.code || q.status || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 8) || "db";
    else g = q.data;
  }
  if (gFail || p.hold) p.file = Object.assign({}, p.file, { modified: p.file.modified + (gFail ? "|g" : "|h") });
  const { data: ar, error } = await admin.rpc("gsheet_apply_resv", { p });
  if (error) throw new SyncError("db", "저장 실패(" + (error.code || "") + ")");
  if (gFail) throw new SyncError("guest", "객실 상태는 " + (p.hold ? "확인 대기 중이고" : "반영했지만") + " 예약자 정보를 넣지 못했습니다(" + gFail + ") — 다음 자동 읽기에서 다시 넣습니다");
  return { status: ar && ar.hold ? "hold" : "ok", n: res.apply.n, hold: !!(ar && ar.hold), propSkip: !!(ar && ar.propSkip), added: res.added, guests: g, resNoDrop: drop.resNo };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다" });
  const admin = adminClient();
  const secret = Deno.env.get("SYNC_CALL_SECRET") || "", given = req.headers.get("x-sync-secret") || "";
  if (!secret || !given || !same(given, secret)) return json(401, { error: "호출 비밀이 맞지 않습니다" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) {
    await admin.rpc("gsheet_resv_mark", { p: { status: "fail", code: "big", msg: CORE.PUSH_FAIL.big, why: "push" } });
    return json(413, { error: "보낸 내용이 너무 큽니다" });
  }
  let b: any;
  try { b = JSON.parse(raw || "{}"); } catch { return json(400, { error: "JSON이 아닙니다" }); }
  const now = Date.now();
  if (b.step === "plan") return json(200, Object.assign({ status: "plan" }, CORE.plan(now)));
  if (b.step === "fail") {
    const code = Object.prototype.hasOwnProperty.call(CORE.PUSH_FAIL, b.code) ? b.code : "script";
    const http = Number.isInteger(b.http) && b.http >= 100 && b.http <= 599 ? b.http : null;   // 2026-12-22: 구글 응답 상태 번호만(값 없음)
    await admin.rpc("gsheet_resv_mark", { p: { status: "fail", code, msg: CORE.PUSH_FAIL[code] + (http ? " (구글 응답 " + http + ")" : ""), why: "push" } });
    return json(200, { status: "fail", code });
  }
  if (b.step === "peek") { try { return json(200, await peekStep(admin, b, now)); } catch { return json(200, { status: "fail", code: "error" }); } }
  if (b.step !== "file" && b.step !== "data") return json(400, { error: "step = plan · file · data · fail" });
  if (b.step === "file") {
    // 2026-12-22(Ops 11기): 연결 실패(게이트웨이 522 등)를 "겹침 skip"과 구분 — 1번 다시, 그래도 실패면 code db + 실패 기록
    let st = await admin.rpc("gsheet_resv_try_start");
    if (st.error) { await new Promise(r => setTimeout(r, 1500)); st = await admin.rpc("gsheet_resv_try_start"); }
    if (st.error) {
      const msg = "OPS 연결 실패(" + String(st.error.code || (st.error as any).status || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 8) + ")";
      try { await admin.rpc("gsheet_resv_mark", { p: { status: "fail", code: "db", msg, why: "push" } }); } catch { /* 기록도 실패하면 응답만 */ }
      return json(200, { status: "fail", code: "db", msg });
    }
    if (!st.data) return json(200, { status: "skip" });
  }
  try {
    return json(200, b.step === "file" ? await fileStep(admin, b, now) : await dataStep(admin, b, now));
  } catch (e) {
    const code = e instanceof SyncError ? e.code : "error";
    const msg = e instanceof SyncError ? e.message : "알 수 없는 오류";   // 다른 오류의 원문은 값이 섞일 수 있어 내보내지 않는다
    if (!(e instanceof SyncError)) console.error("gsheet-resv: 알 수 없는 오류(종류: " + (e && (e as Error).name) + ")");
    await admin.rpc("gsheet_resv_mark", { p: { status: "fail", code, msg, why: "push" } });
    return json(200, Object.assign({ status: "fail", code, msg }, (e as any) && (e as any).use ? { use: (e as any).use } : {}, e && (e as any).peek ? { peek: (e as any).peek } : {}));
  }
});
