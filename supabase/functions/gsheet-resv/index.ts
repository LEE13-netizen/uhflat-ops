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
const BRANCH = Deno.env.get("OPS_BRANCH") || "SEOCHO";

class SyncError extends Error { constructor(public code: string, msg: string) { super(msg); } }
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
function isProd() { try { return new URL(Deno.env.get("SUPABASE_URL") || "").hostname.split(".")[0] === PROD_REF; } catch { return false; } }

async function fileStep(admin: any, b: any, now: number) {
  const pick = CORE.pickFile(b.files, now);
  if (!pick.ok) throw new SyncError(pick.code, pick.msg);
  const { data: st } = await admin.from("sync_state").select("file_id, file_modified, hold_at").eq("source", "resv").maybeSingle();
  const stale = st && st.hold_at && Date.parse(st.hold_at) < now - 25 * 60e3;   // 큰 변화 대기가 오래되면 다시 읽어 새로 판단
  if (st && !stale && st.file_id === pick.file.id && st.file_modified === pick.file.modifiedTime) {
    await admin.rpc("gsheet_resv_mark", { p: { status: "nochange", why: "push" } });
    return { status: "nochange" };
  }
  return { status: "need", file: pick.file, extra: pick.extra || [] };
}

async function dataStep(admin: any, b: any, now: number) {
  const pick = CORE.pickFile(b.files, now);
  if (!pick.ok) throw new SyncError(pick.code, pick.msg);
  if (!b.file || b.file.id !== pick.file.id) throw new SyncError("shape", "보낸 파일이 고른 예약표와 다릅니다");
  const T0 = CORE.kstDate(now);
  if (b.today !== T0) throw new SyncError("shape", "스크립트의 오늘 날짜가 서버와 다릅니다");
  let stays, hid;
  const drop = { resNo: 0 };   // 388: 꼴이 틀려 비운 예약번호 수(값 없음)
  try { stays = CORE.clean(b.stays, drop); hid = CORE.cleanHid(b.hid); }
  catch (e) { throw new SyncError("shape", "보낸 예약표 결과의 모양이 올바르지 않습니다(" + String((e as Error).message).slice(0, 30) + ")"); }
  if (!stays.main && !stays.annex) throw new SyncError("head", "예약표에서 객실 줄을 찾지 못했습니다");
  if (drop.resNo) console.log("resv resNoDrop " + drop.resNo);   // 숫자만 — 값 · 객실은 남기지 않음
  // 같은 계산에 필요한 것: 객실 정보 · 지난 62일 ~ 내일 객실 상태(청소 기록 · 프론트 확정) · 설정(전체재실 주기) · 오늘 진행 기록
  // ops_docs는 service_role이 직접 읽지 못한다(설계상 함수로만 — 운영에서 403이라 빈 값으로 계산하던 것, 2026-12-13 확인) →
  //   계산에 필요한 칸만 DB 규칙 0065 함수 한 번으로. 못 읽으면 빈 값으로 계산하지 않고 실패로 멈춘다(멈춤 장치 · 객실 정보를 지키기 위해)
  const { data: inp, error: inErr } = await admin.rpc("gsheet_resv_input", { p_today: T0 });
  if (inErr || !inp) throw new SyncError("db", "OPS 자료 읽기 실패(" + ((inErr && inErr.code) || "") + ")");
  const S = inp.settings || {};
  OPS.CTX = Object.assign(OPS.CTX || {}, { stayCycle: +S.stayCycle || 3, forceDays: +S.forceDays || 7 });   // 화면 app.js와 같은 설정값
  const days = CORE.daysFromInput(inp.days);
  const busy = Array.isArray(inp.busy) ? inp.busy.map(String) : [];
  const res = CORE.compute({ stays, hid, nowMs: now, prop: inp.prop || null, days, busy, file: { id: pick.file.id, name: pick.file.name, modified: pick.file.modifiedTime }, ROOMS, CT });
  const p = Object.assign({}, res.apply, { ms: Date.now() - now, why: "push" });
  const { data: ar, error } = await admin.rpc("gsheet_apply_resv", { p });
  if (error) throw new SyncError("db", "저장 실패(" + (error.code || "") + ")");
  let g: any = null;
  // 238(DB 규칙 0068): 읽은 숙박 목록(p_seen)도 보내 예약표에서 사라진 줄을 '사라짐' 표시. 예약표가 크게 줄어 멈춘 때(결정 92 · ERR-029)는
  //   읽기가 잘못됐을 수 있으므로 보내지 않는다(넣기 · 합치기만).
  const seen = ar && ar.hold ? null : res.seen;
  if (res.guests.length || seen) {   // 예약자 정보(0028): 대기와 상관없이 넣는다(덮어쓰기 없이 합치기만 — 0028 guest_upsert)
    const rows = isProd() ? res.guests : CORE.fakeGuests(res.guests);
    const { data: gr, error: ge } = await admin.rpc("guest_put_sync", { p_rows: rows, p_branch: BRANCH, p_seen: seen });
    g = ge ? { error: ge.code || "db" } : gr;
  }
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
    return json(200, { status: "fail", code, msg });
  }
});
