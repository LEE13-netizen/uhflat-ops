// 구글 청소표 자동 연동(DB 규칙 0041) — 서버 함수. 설계: docs/구글연동-0041-설계.md
//   부르는 곳: ① pg_cron 5분마다(pg_net, 머리글 x-sync-secret) ② 화면 [지금 반영](로그인 토큰, 부서장급 · 프론트, 1분에 1번)
//   하는 일: 서비스 계정(읽기만) → Drive에서 오늘 "MMDD 청소표" 찾기 → 바뀌었으면 Sheets에서 허용 칸만 읽기
//            → 파일 올리기와 같은 해석 코드(_shared/seocho-ct.js · rooms.js — js/의 글자 그대로 사본) → 직전 청소표와 방별 비교
//            → DB 함수 gsheet_apply_clean 한 번(저장 · 결정 33 되돌림 · 반영 기록 · 상태 · 0039 감사 동작자 "구글 연동")
//   비밀(Supabase 함수 비밀에만, 저장소 · 채팅 금지): GOOGLE_SA_JSON(서비스 계정 JSON) · GDRIVE_CLEAN_FOLDER(상위 폴더 ID) · SYNC_CALL_SECRET
//   시험 환경 이름 바꾸기: 시험 프로젝트 주소일 때만, 기본 켜짐(OPS_FAKE_NAMES = "0"이면 끔. clean-adapter fakeNamesOn).
//   호출 비밀: Vault 'gsheet_sync_secret'(예약 작업이 보내는 값과 같은 곳 — 한 곳 관리)과 DB 함수 gsheet_call_ok로 비교. 함수 비밀 SYNC_CALL_SECRET이 있으면 그것을 씀.
//   로그 · 오류 글에 시트 값(이름 · 메모 · 연락처)을 넣지 않는다 — 종류 코드 · 칸 위치 · 파일 이름만.
//   배포: verify_jwt 끔(pg_cron이 로그인 토큰 없이 부름). 대신 아래 둘 중 하나가 맞아야 실행한다.
import * as XLSX from "npm:xlsx@0.18.5";
import { adminClient, caller, json, cors } from "../_shared/common.ts";

(globalThis as any).XLSX = XLSX;
await import("../_shared/seocho-ct.js");
await import("../_shared/rooms.js");
await import("../_shared/clean-adapter.js");
await import("../_shared/clean-sync-core.js");
const OPS = (globalThis as any).OPS;
const AD = OPS.CleanAdapter, CORE = OPS.CleanSyncCore, CT = OPS.SeochoCT, ROOMS = OPS.Rooms;

const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly";

class SyncError extends Error { constructor(public code: string, msg: string) { super(msg); } }

// 문자열 같음(시간 차로 비밀을 알아내지 못하게)
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

// ---- 구글 접근 토큰(서비스 계정 JWT, RS256) ----
const b64u = (b: Uint8Array | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function googleToken(): Promise<string> {
  let sa: { client_email: string; private_key: string };
  try { sa = JSON.parse(Deno.env.get("GOOGLE_SA_JSON") || ""); } catch { throw new SyncError("nokey", "서비스 계정 열쇠가 설정되지 않았습니다"); }
  if (!sa.client_email || !sa.private_key) throw new SyncError("nokey", "서비스 계정 열쇠 모양이 올바르지 않습니다");
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64u(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + body + "." + b64u(sig) }),
  });
  if (!r.ok) throw new SyncError("auth", "구글 로그인 실패(" + r.status + ")");
  return (await r.json()).access_token;
}
async function gget(tok: string, url: string) {
  const r = await fetch(url, { headers: { Authorization: "Bearer " + tok } });
  if (r.status === 403 || r.status === 404) throw new SyncError("perm", "청소표를 읽을 권한이 없습니다(" + r.status + ") — 상위 폴더 공유 확인");
  if (r.status === 429) throw new SyncError("quota", "구글 사용 한도 초과(429)");
  if (!r.ok) throw new SyncError("google", "구글 응답 오류(" + r.status + ")");
  return await r.json();
}
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets/";
const batchGet = (tok: string, id: string, ranges: string[]) =>
  gget(tok, SHEETS + encodeURIComponent(id) + "/values:batchGet?" + new URLSearchParams([
    ...ranges.map(r => ["ranges", r]), ["valueRenderOption", "UNFORMATTED_VALUE"], ["dateTimeRenderOption", "SERIAL_NUMBER"], ["majorDimension", "ROWS"],
  ]).toString());

// 파일이 정해 둔 상위 폴더 아래(월 폴더 → 상위 폴더)인지
async function underRoot(tok: string, file: { parents?: string[] }, root: string) {
  for (const p of file.parents || []) {
    if (p === root) return true;
    const f = await gget(tok, DRIVE + "/" + encodeURIComponent(p) + "?fields=id,parents&supportsAllDrives=true");
    if ((f.parents || []).includes(root)) return true;
  }
  return false;
}

async function run(admin: any, why: string) {
  const t0 = Date.now();
  const root = Deno.env.get("GDRIVE_CLEAN_FOLDER") || "";
  if (!root) throw new SyncError("nofolder", "청소표 상위 폴더가 설정되지 않았습니다");
  const { data: st } = await admin.from("sync_state").select("file_id, file_modified, layout").eq("source", "clean").maybeSingle();
  const tok = await googleToken();
  // 1) 오늘 파일 찾기(이름 · 시각만)
  const list = await gget(tok, DRIVE + "?" + new URLSearchParams({
    q: CORE.driveQuery(t0), fields: "files(id,name,createdTime,modifiedTime,parents)", pageSize: "10",
    corpora: "allDrives", includeItemsFromAllDrives: "true", supportsAllDrives: "true",
  }).toString());
  const pick = CORE.pickFile(list.files, t0);
  if (!pick.ok && pick.code === "nofile") {   // 파일이 없을 때 상위 폴더도 안 보이면 = 공유 문제(파일 없음과 구분, 2026-12-08 시험 DB 첫 실행에서 나온 일)
    const r = await fetch(DRIVE + "/" + encodeURIComponent(root) + "?fields=id&supportsAllDrives=true", { headers: { Authorization: "Bearer " + tok } });
    if (r.status === 403 || r.status === 404) throw new SyncError("share", "청소표 상위 폴더를 볼 수 없습니다 — 서비스 계정에 폴더 공유(뷰어)가 됐는지 확인");
  }
  if (!pick.ok) throw new SyncError(pick.code, pick.msg);
  const f = pick.file;
  if (st && st.file_id === f.id && st.file_modified === f.modifiedTime) {   // 수정 시각이 같으면 시트를 읽지 않는다(성공으로 침 — 멈춤 경고 기준)
    await admin.rpc("gsheet_sync_mark", { p: { status: "nochange", why } });
    return { status: "nochange", why };
  }
  if (!(st && st.file_id === f.id) && !(await underRoot(tok, f, root))) throw new SyncError("folder", "청소표 폴더 밖의 파일입니다(" + f.name + ")");
  // 2) 머리글 모양 확인 → 3) 허용 칸만 읽기(메모 칸 포함 — 대표 결정 Q1 = 가, 판정만)
  const layout = (st && st.layout) || AD.LAYOUT;
  const hc = AD.checkHeader(layout, AD.headRowsOf(await batchGet(tok, f.id, AD.headerRanges(layout))));
  if (!hc.ok) throw new SyncError("header", "청소표 칸 위치가 바뀌었습니다: " + hc.why.slice(0, 3).join(" / "));
  const wb = AD.toWorkbook(await batchGet(tok, f.id, AD.dataRanges(layout, { memo: true })), XLSX, layout);
  const learned = CT.learnFromCleanSheet(wb);
  const dc = CORE.checkDate(learned, pick.date);
  if (!dc.ok) throw new SyncError(dc.code, dc.msg);
  // 4) 객실 id(동 이름 → 지점 객실 정보의 동 id) — 파일 올리기와 같은 bmapOf
  const { data: prop } = await admin.from("ops_docs").select("data").eq("col", "property").eq("id", "main").maybeSingle();
  const cf = ROOMS.cleanFrom(learned, ROOMS.bmapOf(prop && prop.data));
  const patch = AD.patchOf(cf);
  if (AD.fakeNamesOn({ SUPABASE_URL: Deno.env.get("SUPABASE_URL"), OPS_FAKE_NAMES: Deno.env.get("OPS_FAKE_NAMES") })) patch.assign = AD.fakeAssign(patch.assign);
  // 5) 직전 청소표와 비교 → DB 함수 한 번
  const { data: seen } = await admin.rpc("gsheet_seen_get", { p_date: pick.date });
  const d = CORE.diff(seen || null, patch);
  const p = CORE.applyPayload(d, { date: pick.date, fileId: f.id, fileName: f.name, modified: f.modifiedTime, ms: Date.now() - t0, why });
  const { data: res, error } = await admin.rpc("gsheet_apply_clean", { p });
  if (error) throw new SyncError("db", "저장 실패(" + (error.code || "") + ")");
  return Object.assign({ status: d.changed ? "ok" : "nochange", why }, res || {});
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다" });
  const admin = adminClient();
  // 누가 불렀나: ① 예약 작업(비밀 머리글) ② 로그인한 부서장급 · 프론트([지금 반영])
  const secret = Deno.env.get("SYNC_CALL_SECRET") || "", given = req.headers.get("x-sync-secret") || "";
  let why = "";
  if (given && (secret ? same(given, secret) : (await admin.rpc("gsheet_call_ok", { p_secret: given })).data === true)) why = "cron";
  else {
    const u = await caller(req, admin);
    if (!u) return json(401, { error: "로그인이 필요합니다" });
    const { data: may } = await admin.rpc("gsheet_may_trigger", { p_uid: u.id });
    if (!may) return json(403, { error: "청소표 반영은 키핑 부서장 · 책임 매니저 · 프론트 · OWNER만 누를 수 있습니다" });
    why = "button";
  }
  // 1분에 1번만(예약 작업과 단추가 겹쳐도) — DB가 판단
  const { data: go } = await admin.rpc("gsheet_try_start", { p_why: why });
  if (!go) return json(200, { status: "skip", why });
  try {
    return json(200, await run(admin, why));
  } catch (e) {
    const code = e instanceof SyncError ? e.code : "error";
    const msg = e instanceof SyncError ? e.message : "알 수 없는 오류";   // 다른 오류의 원문은 시트 값이 섞일 수 있어 내보내지 않는다
    if (!(e instanceof SyncError)) console.error("gsheet-sync: 알 수 없는 오류(종류: " + (e && (e as Error).name) + ")");
    await admin.rpc("gsheet_sync_mark", { p: { status: "fail", code, msg, why } });
    return json(200, { status: "fail", code, msg });
  }
});
