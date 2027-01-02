// 구글 청소표 자동 연동(DB 규칙 0041) — 서버 함수. 설계: docs/구글연동-0041-설계.md (14장 = 지금 방식)
//   (2026-12-09 방식 변경, 대표 결정 — Ops 질문 97 "나") 서버가 구글에서 끌어오지 않는다. 회사 계정(청소표 폴더 읽기 권한)에서 도는
//   Apps Script(tools/gsheet-push/Code.gs)가 5분마다 보낸다(push). 서버는 받은 것을 다시 검사하고, 판단 · 저장은 그대로 한다.
//   단계(본문 JSON step):
//     plan → 오늘 파일 검색식(이름 · 시각만)
//     file → 스크립트가 찾은 파일 목록 + 상위 폴더 사슬 → 오늘 파일 고르기 · 폴더 확인 · 수정 시각 같으면 "변경 없음"으로 끝 / 아니면 읽을 칸 목록(허용 칸만)
//     data → 그 칸의 값 → 범위 글자를 서버 것으로 바꾸고 크기를 잘라(fitRanges) → 파일 올리기와 같은 해석 → 방별 비교 → gsheet_apply_clean 한 번
//     fail → 스크립트 쪽 구글 오류 종류(고정 목록)만 기록
//   부르는 곳: 스크립트만(머리글 x-sync-secret). 화면 [지금 반영]은 없앰(서버가 구글을 부를 수 없음, 설계 14-3).
//   비밀(Supabase 함수 비밀에만, 저장소 · 채팅 금지): SYNC_CALL_SECRET(스크립트 [설정 시작]이 만든 값) · GDRIVE_CLEAN_FOLDER(청소표 폴더 ID, 3단계 위까지 확인).
//     SYNC_CALL_SECRET이 없으면 Vault 'gsheet_sync_secret'과 DB 함수 gsheet_call_ok로 비교(옛 배치와 맞춤).
//   시험 환경 이름 바꾸기: 시험 프로젝트 주소일 때만, 기본 켜짐(OPS_FAKE_NAMES = "0"이면 끔. clean-adapter fakeNamesOn).
//   로그 · 오류 글에 시트 값(이름 · 메모 · 연락처)을 넣지 않는다 — 종류 코드 · 칸 위치 · 파일 이름만.
//   배포: verify_jwt 끔(스크립트는 Supabase 로그인 토큰이 없음). 대신 비밀 머리글이 맞아야 실행한다.
//   (2026-12-09 대표 지시 "나중에 소유주 공유 요청확인으로도 돌릴 수 있지?") 끌어오기(pull, 서비스 계정) 경로도 남긴다.
//     함수 비밀 SYNC_MODE = "pull"일 때만 pull(예약 작업 · [지금 반영] · GOOGLE_SA_JSON), 그 밖에는 push(기본). 전환 절차: 설계 14-8.
import * as XLSX from "npm:xlsx@0.18.5";
import { adminClient, caller, json, cors } from "../_shared/common.ts";

(globalThis as any).XLSX = XLSX;
await import("../_shared/settle-clean.js");   // 청소 정산 판정(결정 180: 전날 전체재실을 실제로 했나 — 정산과 같은 한 곳)
await import("../_shared/seocho-ct.js");
await import("../_shared/rooms.js");
await import("../_shared/clean-adapter.js");
await import("../_shared/clean-sync-core.js");
await import("../_shared/clean-make-core.js");
await import("../_shared/name-near.js");   // 0122(632): 담당 이름의 한 글자 다른 표기
const OPS = (globalThis as any).OPS;
const AD = OPS.CleanAdapter, CORE = OPS.CleanSyncCore, CT = OPS.SeochoCT, ROOMS = OPS.Rooms, MK = OPS.CleanMakeCore;

const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly";

class SyncError extends Error { constructor(public code: string, msg: string) { super(msg); } }

// 문자열 같음(시간 차로 비밀을 알아내지 못하게)
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

// ======== 끌어오기(pull) — SYNC_MODE = "pull"일 때만 ========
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

async function runPull(admin: any, why: string) {
  const t0 = Date.now();
  const root = Deno.env.get("GDRIVE_CLEAN_FOLDER") || "";
  if (!root) throw new SyncError("nofolder", "청소표 상위 폴더가 설정되지 않았습니다");
  const { data: st } = await admin.from("sync_state").select("file_id, file_modified, layout, last_code, last_msg").eq("source", "clean").maybeSingle();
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
  // 4) · 5) 객실 id → 확인 → 비교 → 저장
  return (await saveClean(admin, st, learned, pick, t0, why)).out;
}

// ======== 내일 청소표 자동 생성(DB 규칙 0056, 설계 docs/내일청소표-자동생성-설계.md) ========
// 방별 청소기준 · UH기준(청소표 C · D열)을 저장 — 새 청소표 줄 순서 · 칸에 쓴다. 숫자만(손님 정보 없음). 실패해도 청소표 반영은 그대로
async function refPut(admin: any, learned: any, prop: any, date: string, nowMs: number) {
  try {
    const doneOk = CORE.doneOk(nowMs, date);   // 09:00 전에 읽은 표의 완료 표시는 올리지 않음(어제 표 복사본일 수 있음) — 기준 숫자는 그대로 올림
    const bm = ROOMS.bmapOf(prop), rooms: Record<string, { c?: number; u?: number; ok?: boolean }> = {};
    ["main", "annex"].forEach(src => Object.entries((learned.master || {})[src] || {}).forEach(([no, m]: [string, any]) => {
      const ok = doneOk && MK.fullOk(learned, src, no);   // 결정 177 = 다 · 180 = 가: 전체재실 + 완료 칸 + 정산에서 전체재실 인정(메모 '청소 안 함'이면 아님)
      if (m && (typeof m.c === "number" || typeof m.u === "number" || ok)) rooms[ROOMS.roomId(bm[src], no)] = Object.assign({ c: m.c, u: m.u }, ok ? { ok: true } : {});
    }));
    if (Object.keys(rooms).length) await admin.rpc("gsheet_ref_put", { p: { date, rooms } });
  } catch (_e) { console.error("gsheet-sync: 청소표 기준 숫자 저장 실패"); }
}
// plan에 붙는 "만들 것": 버튼 요청(wait · retry) 또는 01~07시 자동. 파일이 이미 있는지는 스크립트가 이름으로 찾아 make 단계에서 보낸다
//   [청소표 만들기] 버튼(2026-12-24 대표 지시 "청소표 제작 너무 어려운데"): 함수 비밀 CLEAN_MAKE_BUTTON = "on"일 때만 실제 폴더에 「MMDD 청소표」를 만든다(real).
//   새벽 자동 생성(결정 257 = 가로 멈춤)은 GDRIVE_CLEAN_TEMPLATE이 있어야 돌고, 버튼 스위치로는 켜지지 않는다.
async function makePlan(admin: any, t0: number) {
  const tpl = !!Deno.env.get("GDRIVE_CLEAN_TEMPLATE"), btn = Deno.env.get("CLEAN_MAKE_BUTTON") === "on";
  if (!tpl && !btn) return null;   // 둘 다 없으면 이 기능은 꺼짐
  const date = MK.targetDate(t0);
  const { data: req } = await admin.from("clean_make").select("status, auto, req_at").eq("branch_id", "SEOCHO").eq("date", date).maybeSingle();
  const due = MK.due(t0, req || null, false);
  if (!due || (due.why === "auto" && !tpl)) return null;
  return { date, name: MK.fileNameOf(date), why: due.why, real: btn && due.why === "req", reqAt: Date.parse((req && req.req_at) || "") || 0,
    q: "name = '" + MK.fileNameOf(date) + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false" };
}
// 완료 칸 목록이 서버가 고른 그 전날 파일에서 읽은 것인지
const yFromIs = (b: any, id: any) => !!b.yid && String(b.yid) === String(id);
// make: 만들기 전 확인 → 통과하면 양식 · 쓸 칸. 못 하면 상태 기록(retry = 다음 실행에 다시 · held = 사람 확인)
async function makeStep(admin: any, b: any, t0: number) {
  // try = 대표가 스크립트에서 누르는 연습(makeTry): 시험 폴더에만 만들고 DB에는 아무것도 남기지 않는다
  const trial = b.try === true;
  const mk = trial ? { date: MK.targetDate(t0), name: MK.fileNameOf(MK.targetDate(t0)), why: "req", real: true } : await makePlan(admin, t0);
  if (!mk || b.date !== mk.date) return { status: "none" };
  const real = !!mk.real;
  const mark = (p: any) => trial ? null : admin.rpc("gsheet_make_mark", { p });
  const root = Deno.env.get("GDRIVE_CLEAN_FOLDER") || "", test = Deno.env.get("GDRIVE_CLEAN_MAKE_FOLDER") || "";
  const auto = mk.why === "auto";
  const files = cleanFiles(b.files).filter((f: any) => real ? CORE.cleanRank(f.name, mk.date) >= 0 : String(f.name || "").trim() === mk.name);   // 637: 「0102청소표」처럼 조금 다르게 적은 표도 "이미 있음"(두 장 만들지 않게)
  // 실제로 만들 때: 지난해 같은 날짜의 「MMDD 청소표」(같은 맨 위 폴더 아래 연도 폴더)는 "이미 있음"으로 보지 않는다
  const inRoot = files.filter((f: any) => !real || !(Date.parse(f.createdTime || "") < t0 - 60 * 864e5)).filter((f: any) => CORE.rootOk(f, (b.chains && Array.isArray(b.chains[f.id]) ? b.chains[f.id] : []).map(String), root));
  // 복사 원본 = 전날 실제 청소표(2026-12-11, 결정 188 배경 — 조건부 서식 · 머리 칸을 그대로 쓰기 위해). 청소표 폴더 안의 것만. 없으면 양식 파일
  const yName = MK.fileNameOf(MK.addDays(mk.date, -1));
  // 지난해 같은 날짜의 「MMDD 청소표」(같은 맨 위 폴더 아래 연도 폴더)는 빼고 최근 4일 안에 만든 것만(청소표 연동 pickFile의 MAX_AGE와 같은 뜻, 2026-12-12 — 2025년 「1212 청소표」가 함께 잡혀 두 개로 보이던 것)
  //   637: 이름이 조금 다른 표(「0101청소표」)도 바탕으로. 더 정확한 이름이 있으면 그것만 · 만든 지 20일 안
  const yAll = cleanFiles(b.yfiles).filter((f: any) => Date.parse(f.createdTime || "") >= t0 - CORE.MAX_AGE_MS && CORE.rootOk(f, (b.chains && Array.isArray(b.chains[f.id]) ? b.chains[f.id] : []).map(String), root)), yp = CORE.cleanPick(yAll, MK.addDays(mk.date, -1));
  const yIn = yp.file ? [yp.file] : yAll.filter((f: any) => CORE.cleanRank(f.name, MK.addDays(mk.date, -1)) >= 0);
  const from = yIn.length === 1 ? yIn[0].id : Deno.env.get("GDRIVE_CLEAN_TEMPLATE");
  if (real && yIn.length !== 1) {   // 버튼은 전날 청소표가 바탕이어야 한다(비번 · 고정 메모 · 정산 · 린넨 탭이 거기 있음) — 양식 파일로 대신하지 않음
    const msg = (yIn.length ? "「" + yName + "」가 두 개 이상입니다" : "바탕이 될 「" + yName + "」를 찾지 못했습니다") + " — 구글 드라이브에서 확인하고 다시 누르세요";
    await mark({ date: mk.date, status: "held", auto, code: "noy", msg });
    return { status: "held", code: "noy", msg };
  }
  const { data: resv0 } = await admin.from("sync_state").select("last_ok_at, last_try_at, last_code, fail_streak, hold_at").eq("source", "resv").maybeSingle();
  const resv = MK.resvOf(resv0);   // 637: 「오래 그대로」 알림은 만들기를 막지 않음
  // ops_docs는 service_role이 직접 읽지 못한다(설계상 함수로만) — 만들기에 필요한 칸만 DB 규칙 0064 함수 한 번으로(12/13 01:00 norooms 원인)
  const { data: inp, error: inErr } = await admin.rpc("gsheet_make_input", { p_date: mk.date });
  if (inErr || !inp) {
    await mark({ date: mk.date, status: "retry", auto, code: "db", msg: "OPS 자료 읽기 실패 — 다음 실행에 다시" });
    return { status: "retry", code: "db" };
  }
  const rooms = inp.rooms || {};
  const ck = MK.check({ nowMs: t0, resv: resv || {}, rooms, exists: real ? !trial && inRoot.length > 0 : !test && inRoot.length > 0 });   // 187 = 가: 손으로 만든 파일이 있으면 만들지 않음 — 시험 폴더(그림자 실행)는 예외로 늘 만든다
  if (!ck.ok) {
    //   버튼은 1시간까지만 — 예약표 연동이 계속 멈춰 있으면 held로 두고 사람이 다시 누르게(밤새 5분마다 구글을 읽지 않게)
    const late = real && !trial && (mk as any).reqAt && t0 - (mk as any).reqAt > 3600e3;
    const st = ck.code === "stale" && !late ? "retry" : "held";
    await mark({ date: mk.date, status: st, auto, code: ck.code, msg: ck.msg });
    return { status: st, code: ck.code, msg: ck.msg };
  }
  const { data: refs } = await admin.from("clean_room_ref").select("room_id, c, u, fixed_memo, full_ok").eq("branch_id", "SEOCHO");
  const P = JSON.parse(JSON.stringify(inp.prop || {})), memos: Record<string, string> = {};
  P.rooms = P.rooms || {};
  (refs || []).forEach((r: any) => { if (P.rooms[r.room_id]) { P.rooms[r.room_id].c = r.c ?? undefined; P.rooms[r.room_id].u = r.u ?? undefined; } if (r.fixed_memo) memos[r.room_id] = r.fixed_memo; });
  // 결정 177 = 다: 전날 전체재실 + 완료 확인 없음 → 넘김(출처: ① 전날 OPS 청소 완료 기록 ② 없으면 전날 청소표 완료 칸)
  const y = MK.addDays(mk.date, -1);
  const yd = { data: inp.y || {} }, svc: Record<string, string> = inp.svc || {};
  const yDone: Record<string, string> = {};
  Object.entries(svc).forEach(([id, k]) => { if (k && id.startsWith(y + "__")) yDone[id.slice(y.length + 2)] = String(k); });
  const yOk: Record<string, number> = {};
  (refs || []).forEach((r: any) => { if (r.full_ok && String(r.full_ok).slice(0, 10) >= y) yOk[r.room_id] = 1; });
  // 결정 199 = 나: 마지막 실제 전체재실 날짜(① OPS 완료 기록 최근 14일 ② 청소표 완료 칸 full_ok — 늦은 쪽)
  const lastFull: Record<string, string> = {};
  const keep = (id: string, d: string) => { if (d && (!lastFull[id] || d > lastFull[id])) lastFull[id] = d; };
  (refs || []).forEach((r: any) => { if (r.full_ok) keep(r.room_id, String(r.full_ok).slice(0, 10)); });
  Object.entries(svc).forEach(([id, k]) => { const i = id.indexOf("__"); if (k === "전체재실" && i > 0) keep(id.slice(i + 2), id.slice(0, i)); });
  // 객실구분 = 가장 최근 청소표 글자(결정 115). 전날 문서에 없으면(연동 멈춤 등) 이틀 전까지 본다
  const y2 = { data: inp.y2 || {} };
  const af = MK.anchorFull(rooms, mk.date, lastFull, (yd && yd.data && yd.data.cleanSheet) || {}, (y2 && y2.data && y2.data.cleanSheet) || {}, MK.dailyOf(P.rooms));
  const cf = MK.carryFull(af.rooms, (yd && yd.data && yd.data.cleanSheet) || {}, yDone, yOk);
  // 결정 198 = 가: 오늘 입실만 · 어제 객실청소 마친 방 = 준비완료
  //   버튼: 스크립트가 전날 청소표의 완료 칸이 찍힌 호수만 보내 준다(ydone — 화면에 붙여 넣던 것과 같은 뜻, 재검수 A12)
  //   642: 노쇼 방 = 완료 칸에 「노쇼」(DB 규칙 0127이 ns · yns를 준다. 없으면 예전 그대로)
  const ySh = real ? MK.doneOf(b.ydone, P, yFromIs(b, from)) : undefined, ns = MK.noShows(inp.ns, mk.date, svc, ySh);
  const rr = MK.readyRooms(cf.rooms, (yd && yd.data && yd.data.cleanSheet) || {}, yDone, ySh, Object.assign({}, MK.sheetNs(yd.data.noshow, y2.data.cleanSheet), MK.noShows(inp.yns, y, svc).hit));
  const labels = Object.assign({}, (y2 && y2.data && y2.data.cleanType) || {}, (yd && yd.data && yd.data.cleanType) || {});
  const rows = MK.rowsOf(rr.rooms, P, { memos, labels, ns: ns.hit });
  const at = resv && resv.last_ok_at ? new Date(Date.parse(resv.last_ok_at) + 9 * 3600e3).toISOString().slice(5, 16).replace("-", "/").replace("T", " ") : "";
  // 대표 결정 2026-12-12(원문 "실제 폴더안에 구현해주는데 01:00 기준 청소표 자동제작 test.ver  라고 만들어줘", 질문 220 자리):
  //   만드는 곳 = 전날 실제 청소표가 있는 폴더(실제 청소표 폴더 안), 이름 = 「01:00 기준 청소표 자동제작 test.ver」(「MMDD 청소표」 꼴이 아니라 연동이 읽지 않음 · 실제 파일과 따로).
  //   전날 실제 파일을 못 찾으면 지금처럼 시험 폴더. 실제 「MMDD 청소표」는 만들지도 덮어쓰지도 않는다(스크립트도 그 이름이면 쓰지 않음).
  const out = { status: "go", date: mk.date, serial: MK.serialOf(mk.date), writes: MK.writePlan(rows), main: rows.main.length, annex: rows.annex.length,
    carried: cf.carried.length, ready: rr.ready.length, noshow: MK.nsMarks(rows), resv_at: resv && resv.last_ok_at };
  if (real) return Object.assign(out, { real: true, trial, name: mk.name, template: from, folder: String((yIn[0].parents || [])[0] || "") });
  const realDir = yIn.length === 1 && Array.isArray(yIn[0].parents) && yIn[0].parents.length ? String(yIn[0].parents[0]) : "";
  return { status: "go", date: mk.date, auto, template: from, fromYesterday: yIn.length === 1, test: !!test, folder: test ? (realDir || test) : "",
    name: test ? (realDir ? "01:00 기준 청소표 자동제작 test.ver" : "자동 생성 시험 " + mk.date) : mk.name,   // 「MMDD 청소표」 꼴이 아니게(청소표 연동이 읽지 않게)
    serial: MK.serialOf(mk.date), writes: MK.writePlan(rows), main: rows.main.length, annex: rows.annex.length, carried: cf.carried.length, carrySrc: cf.src, anchored: af.anchored.length, cycled: af.changed.length, ready: rr.ready.length, resv_at: resv && resv.last_ok_at,
    note: "OPS 자동 생성 · 예약표 " + at + " 기준 · " + (auto ? "자동(새벽 1시)" : "요청") };
}

// ======== 보내기(push, 기본) ========
const MAX_BODY = 2_000_000;   // 청소표 허용 칸은 수십 KB — 넘으면 거절
const FIELDS = "files(id,name,createdTime,modifiedTime,parents)";

// 받은 파일 목록 정리(필요한 칸만, 글자 길이 제한)
function cleanFiles(files: any): any[] {
  return (Array.isArray(files) ? files : []).slice(0, 10).map((f: any) => ({
    id: String(f && f.id || "").slice(0, 100), name: String(f && f.name || "").slice(0, 100),
    createdTime: String(f && f.createdTime || ""), modifiedTime: String(f && f.modifiedTime || ""),
    parents: (Array.isArray(f && f.parents) ? f.parents : []).slice(0, 5).map((x: any) => String(x).slice(0, 100)),
  })).filter((f: any) => f.id);
}

// 오늘 파일 고르기 + 폴더 확인(file · data 단계 공통)
//   637: 같은 이름이 둘이면 [청소표 만들기] 버튼이 만든 파일 번호를 보고 한 번 더(둘일 때만 DB를 읽음). 폴더 밖 파일은 고르기 전에 뺀다 — 다른 곳의 「0102 …」가 함께 잡혀 멈추지 않게
async function chooseFile(admin: any, b: any, root: string, t0: number) {
  const all = cleanFiles(b.files), inRoot = all.filter((f: any) => CORE.rootOk(f, (b.chains && Array.isArray(b.chains[f.id]) ? b.chains[f.id] : []).map(String), root)), files = inRoot.length ? inRoot : all;
  let pick = CORE.pickFile(files, t0);
  if (!pick.ok && pick.code === "dup") {
    const { data: m } = await admin.from("clean_make").select("status, msg").eq("branch_id", "SEOCHO").eq("date", pick.date).maybeSingle();
    let id = ""; try { id = m && m.status === "made" ? String(JSON.parse(m.msg || "{}").f || "") : ""; } catch { /* 옛 글 */ }
    if (id) pick = CORE.pickFile(files, t0, { [pick.date]: id });
    if (pick.ok) console.log(JSON.stringify({ guard: "twin", n: pick.twin }));   // 숫자만
  }
  if (!pick.ok) {
    if (pick.code === "nofile" && !files.length) throw new SyncError("nofile", pick.msg + " — 스크립트 계정이 청소표 폴더를 볼 수 있는지도 확인");
    throw new SyncError(pick.code, pick.msg);
  }
  const chain = (b.chains && Array.isArray(b.chains[pick.file.id]) ? b.chains[pick.file.id] : []).map((x: any) => String(x));
  if (!CORE.rootOk(pick.file, chain, root)) throw new SyncError("folder", "청소표 폴더 밖의 파일입니다(" + pick.file.name + ")");
  return pick;
}

// 대표 결정 236 = 다(2026-12-14): 날짜 칸 ≠ 파일 이름 날짜일 때 내용(오늘 예약표 퇴실 · 재실 방)으로 확인 — 판단은 clean-sync-core judgeDateDiff.
//   맞으면 반영(경고는 함수 기록에만 — 화면 노란 줄은 DB 규칙 뒤), 많이 다르면 멈춤 "청소표 내용이 오늘 예약과 다릅니다". 값(방 이름 · 손님)은 기록하지 않고 숫자만.
// 만들기 · 반영 경로가 함께 쓰는 OPS 자료(DB 규칙 0064 gsheet_make_input) — 실패하면 null
async function opsInput(admin: any, date: string) {
  try {
    const { data, error } = await admin.rpc("gsheet_make_input", { p_date: date });
    return error ? null : (data || null);
  } catch (_e) { return null; }
}
async function dateGuard(admin: any, learned: any, cf: any, date: string, inp: any) {
  const dc = CORE.checkDate(learned, date);
  if (dc.ok) return null;
  if (dc.code !== "datediff") throw new SyncError(dc.code, dc.msg);
  let m = null, rs = null;
  try {
    if (inp) m = CORE.contentMatch(cf.kinds, inp.rooms);
    const { data: r } = await admin.from("sync_state").select("last_ok_at, last_try_at, last_code, hold_at").eq("source", "resv").maybeSingle();
    rs = MK.resvOf(r) || null;
  } catch (_e) { m = null; }
  const j = CORE.judgeDateDiff(dc, m, rs, Date.now());
  console.log(JSON.stringify({ guard: "datediff", ok: j.ok, code: j.ok ? j.warn : j.code, n: m && m.n, same: m && m.same, sheet: m && m.sheet, resv: m && m.resv }));
  if (!j.ok) throw new SyncError(j.code, j.msg);
  return j;   // { ok, warn: "datewarn", pct, msg } — 반영 뒤 화면 노란 줄(DB 규칙 0069)
}
// 결정 237 = 가(DB 규칙 0069): 반영 성공(gsheet_apply_clean)은 경고 칸을 비우므로, 날짜 칸이 틀린 채 반영했으면 그 뒤에 경고를 다시 남긴다.
//   0069가 없는 DB(운영 적용 전)는 'warn'을 거절한다 → 무시하고 지금처럼(서버 기록에만) 간다.
async function markWarn(admin: any, dw: any, why: string) {
  if (!dw || !dw.warn) return {};
  try { await admin.rpc("gsheet_sync_mark", { p: { status: "warn", code: dw.warn, msg: String(dw.msg || "").slice(0, 300), why } }); } catch (_e) { /* 0069 전 */ }
  return { warn: dw.warn };
}

// 해석한 청소표를 저장하는 한 곳 — 보내기(run) · 끌어오기(runPull)가 함께 쓴다(원칙 4)
async function saveClean(admin: any, st: any, learned: any, pick: any, t0: number, why: string) {
  // 4) 객실 id(동 이름 → 지점 객실 정보의 동 id) — 파일 올리기와 같은 bmapOf
  //   ops_docs 표는 service_role이 직접 읽지 못한다(운영 403) — 객실 정보(동 id)는 DB 규칙 0064 함수의 prop.buildings로(2026-12-14, 236 배포 뒤 확인한 숨은 403).
  //   읽기 실패면 지금처럼 기본 동 id(main · annex)로 간다(bmapOf(null)).
  const f = pick.file, inp = await opsInput(admin, pick.date), prop = inp && inp.prop ? inp.prop : null, bm = ROOMS.bmapOf(prop);
  const cf = ROOMS.cleanFrom(learned, bm);
  const dw = await dateGuard(admin, learned, cf, pick.date, inp);
  const { data: seen, error: seenErr } = await admin.rpc("gsheet_seen_get", { p_date: pick.date });
  if (seenErr) throw new SyncError("db", "직전 청소표 읽기 실패(" + (seenErr.code || "") + ")");   // 못 읽은 것을 "첫 읽기"로 보지 않는다
  // D2(2026-12-23): 줄이 비었거나 크게 줄면 저장하지 않는다(숫자만 기록)
  const g = CORE.rowGuard({ prev: seen || null, kinds: cf.kinds, resvRooms: inp && inp.rooms, bm, date: pick.date, last: st, nowMs: t0 });
  if (!g.ok) throw new SyncError(g.code, g.msg);
  if (g.accepted) console.log(JSON.stringify({ guard: "shrunk", accepted: true, date: pick.date }));
  const patch = AD.patchOf(cf); if (!CORE.doneOk(t0, pick.date)) patch.noshow = {};   // 642: 09:00 전에 읽은 「노쇼」는 어제 표 복사본일 수 있음(완료 표시와 같은 기준)
  if (AD.fakeNamesOn({ SUPABASE_URL: Deno.env.get("SUPABASE_URL"), OPS_FAKE_NAMES: Deno.env.get("OPS_FAKE_NAMES") })) patch.assign = AD.fakeAssign(patch.assign);
  // 5) 직전 청소표와 비교 → DB 함수 한 번
  const d = CORE.diff(seen || null, patch);
  const p = CORE.applyPayload(d, { date: pick.date, fileId: f.id, fileName: f.name, modified: f.modifiedTime, ms: Date.now() - t0, why });
  const { data: res, error } = await admin.rpc("gsheet_apply_clean", { p });
  if (error) throw new SyncError("db", "저장 실패(" + (error.code || "") + ")");
  // 0122(632 · 633): 반영이 끝난 뒤 이름 맞추기 — 실패 · 늦음(3초) · 0122 없는 DB여도 반영 결과는 그대로. 기록은 숫자만
  const nm = await OPS.NameNear.fill(admin, pick.date); if (nm !== "same") console.log(JSON.stringify({ names: nm }));
  return { prop, out: Object.assign({ status: d.changed ? "ok" : "nochange", why }, res || {}, await markWarn(admin, dw, why)) };
}

async function run(admin: any, b: any, t0: number) {
  const root = Deno.env.get("GDRIVE_CLEAN_FOLDER") || "";
  if (!root) throw new SyncError("nofolder", "청소표 폴더가 설정되지 않았습니다");
  const { data: st } = await admin.from("sync_state").select("file_id, file_modified, layout, last_code, last_msg").eq("source", "clean").maybeSingle();
  const layout = (st && st.layout) || AD.LAYOUT;
  const pick = await chooseFile(admin, b, root, t0);
  const f = pick.file;
  const head = AD.headerRanges(layout), data = AD.dataRanges(layout, { memo: true });   // 허용 칸만(4장) — 스크립트에는 칸 목록이 없다
  if (b.step === "file") {
    if (st && st.file_id === f.id && st.file_modified === f.modifiedTime) {   // 수정 시각이 같으면 시트를 읽지 않는다(성공으로 침 — 멈춤 경고 기준)
      await admin.rpc("gsheet_sync_mark", { p: { status: "nochange", why: "push" } });
      return { status: "nochange" };
    }
    return { status: "need", fileId: f.id, ranges: { head, data } };
  }
  // data 단계: 범위 글자 · 크기를 서버 기준으로 맞춘다(스크립트가 다른 칸을 보내도 허용 칸 자리에만 놓이고 잘림)
  const vr = CORE.fitRanges(head.concat(data), b.values);
  if (!vr) throw new SyncError("shape", "보낸 칸 수가 요청과 다릅니다 — 스크립트가 저장소 것과 같은지 확인");
  const hc = AD.checkHeader(layout, AD.headRowsOf({ valueRanges: vr.slice(0, head.length) }));
  if (!hc.ok) throw new SyncError("header", "청소표 칸 위치가 바뀌었습니다: " + hc.why.slice(0, 3).join(" / "));
  const wb = AD.toWorkbook({ valueRanges: vr.slice(head.length) }, XLSX, layout);
  const learned = CT.learnFromCleanSheet(wb);
  // 4) · 5) 객실 id → 확인 → 비교 → 저장
  const r = await saveClean(admin, st, learned, pick, t0, "push");
  await refPut(admin, learned, r.prop, pick.date, t0);
  return r.out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다" });
  const admin = adminClient();
  if (Deno.env.get("SYNC_MODE") === "pull") return await servePull(req, admin);
  // 부르는 사람 = 스크립트(비밀 머리글)만
  const secret = Deno.env.get("SYNC_CALL_SECRET") || "", given = req.headers.get("x-sync-secret") || "";
  // 화면은 한 가지만 묻는다: [청소표 만들기] 단추가 켜져 있나(2026-12-25 Ops — 스위치를 이 비밀 하나로, 켜고 끌 때 화면 배포가 필요 없게).
  //   비밀 머리글이 없으면 이것뿐이고 로그인해야 한다. 돌려주는 값은 켜짐 여부뿐, DB는 읽지도 쓰지도 않음
  if (!given && +(req.headers.get("content-length") || 0) <= 200) {
    let ask: any = null; try { ask = JSON.parse((await req.text()).slice(0, 200)); } catch { /* 아래 401 */ }
    if (ask && ask.step === "switch" && await caller(req, admin)) return json(200, { status: "ok", on: Deno.env.get("CLEAN_MAKE_BUTTON") === "on" });
  }
  const okCaller = given && (secret ? same(given, secret) : (await admin.rpc("gsheet_call_ok", { p_secret: given })).data === true);
  if (!okCaller) return json(401, { error: "호출 비밀이 맞지 않습니다" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { error: "보낸 내용이 너무 큽니다" });
  let b: any;
  try { b = JSON.parse(raw || "{}"); } catch { return json(400, { error: "JSON이 아닙니다" }); }
  const t0 = Date.now();
  if (b.step === "plan") return json(200, { status: "plan", q: CORE.driveQuery(t0), fields: FIELDS, make: await makePlan(admin, t0).catch(() => null) });
  if (b.step === "make") { try { return json(200, await makeStep(admin, b, t0)); } catch (_e) { console.error("gsheet-sync: 만들기 확인 실패"); return json(200, { status: "fail" }); } }
  if (b.step === "makeq") {   // 짧게 묻는다: 만들 것이 있나(구글 · 예약표를 읽기 전). off = 꺼짐(1시간 뒤 다시 묻게) · done = 이 날짜는 이미 만듦(그날은 묻지 않게)
    if (!Deno.env.get("GDRIVE_CLEAN_TEMPLATE") && Deno.env.get("CLEAN_MAKE_BUTTON") !== "on") return json(200, { status: "ok", want: "", off: true });
    const mk = await makePlan(admin, t0).catch(() => null);
    if (mk) return json(200, { status: "ok", want: mk.why, real: !!mk.real, date: mk.date });
    const d = MK.targetDate(t0), { data: r } = await admin.from("clean_make").select("status").eq("branch_id", "SEOCHO").eq("date", d).maybeSingle();
    return json(200, { status: "ok", want: "", done: r && r.status === "made" ? d : undefined });
  }
  if (b.step === "made" || b.step === "makefail") {   // 스크립트가 만든 결과 · 구글 오류 종류만(고정 목록)
    const d = String(b.date || "");
    if (d !== MK.targetDate(t0) && d !== MK.targetDate(t0 - 15 * 60e3)) return json(400, { error: "날짜가 다릅니다" });   // 07:00 직전에 만들고 직후에 알린 경우까지
    const p = b.step === "made"
      ? { date: d, status: "made", file: String(b.name || "").slice(0, 100), main: +b.main || 0, annex: +b.annex || 0, resv_at: b.resv_at || null, msg: MK.madeMsg(b.fid, b.chk) || null }
      : Object.assign({ date: d }, MK.failOf(b.code, b.n));
    await admin.rpc("gsheet_make_mark", { p });
    return json(200, { status: "ok", held: (p as any).status === "held" });
  }
  if (b.step === "ledger") {   // 506: OPS 완료를 그날 청소표 완료 칸에. 스위치 CLEAN_LEDGER(기본 꺼짐) — 꺼져 있으면 자료를 주지 않음. try = 복사본 연습(스위치와 상관없이 자료만, 쓰는 곳은 스크립트가 만든 복사본)
    const mode = b.try === true ? "try" : CORE.ledgerMode(Deno.env.get("CLEAN_LEDGER"));
    if (mode === "off" || !b.files) return json(200, { status: "ok", mode });
    const d = String(b.date || "");
    if (!CORE.ledgerDateOk(d, t0)) return json(400, { error: "오늘 · 어제 청소표만 됩니다" });
    const f = CORE.ledgerFile(cleanFiles(b.files), b.chains, Deno.env.get("GDRIVE_CLEAN_FOLDER") || "", d);
    if (!f.ok) return json(200, { status: "held", mode, code: f.code });
    const { data: inp, error } = await admin.rpc("gsheet_make_input", { p_date: CORE.addDays(d, 1) });   // 그 함수의 완료 기록은 p_date 전날까지
    if (error || !inp) return json(200, { status: "retry", mode, code: "db" });
    return json(200, { status: "go", mode, date: d, fileId: f.id, done: CORE.ledgerDone(inp, d) });
  }
  if (b.step === "ledgered") { console.log(JSON.stringify(CORE.ledgerNote(b))); return json(200, { status: "ok" }); }   // 결과 = 건수 · 호수만 서버 기록에(DB 저장 없음)
  if (b.step === "fail") {   // 스크립트 쪽 구글 오류: 고정 목록의 종류만 받는다(스크립트가 보낸 글은 쓰지 않음)
    const code = Object.prototype.hasOwnProperty.call(CORE.PUSH_FAIL, b.code) ? b.code : "script";
    await admin.rpc("gsheet_sync_mark", { p: { status: "fail", code, msg: CORE.PUSH_FAIL[code], why: "push" } });
    return json(200, { status: "fail", code });
  }
  if (b.step !== "file" && b.step !== "data") return json(400, { error: "step = plan · file · data · fail · makeq · make · made · makefail · ledger · ledgered" });
  if (b.step === "file") {   // 1분에 1번만 — DB가 판단(트리거가 겹쳐 돌아도)
    const { data: go } = await admin.rpc("gsheet_try_start", { p_why: "push" });
    if (!go) return json(200, { status: "skip" });
  }
  try {
    return json(200, await run(admin, b, t0));
  } catch (e) {
    const code = e instanceof SyncError ? e.code : "error";
    const msg = e instanceof SyncError ? e.message : "알 수 없는 오류";   // 다른 오류의 원문은 시트 값이 섞일 수 있어 내보내지 않는다
    if (!(e instanceof SyncError)) console.error("gsheet-sync: 알 수 없는 오류(종류: " + (e && (e as Error).name) + ")");
    await admin.rpc("gsheet_sync_mark", { p: { status: "fail", code, msg, why: "push" } });
    return json(200, { status: "fail", code, msg });
  }
});

// 끌어오기 방식의 처리(옛 판 그대로: ① 예약 작업 = 비밀 머리글 ② 로그인한 부서장급 · 프론트 [지금 반영])
async function servePull(req: Request, admin: any): Promise<Response> {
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
    return json(200, await runPull(admin, why));
  } catch (e) {
    const code = e instanceof SyncError ? e.code : "error";
    const msg = e instanceof SyncError ? e.message : "알 수 없는 오류";   // 다른 오류의 원문은 시트 값이 섞일 수 있어 내보내지 않는다
    if (!(e instanceof SyncError)) console.error("gsheet-sync: 알 수 없는 오류(종류: " + (e && (e as Error).name) + ")");
    await admin.rpc("gsheet_sync_mark", { p: { status: "fail", code, msg, why } });
    return json(200, { status: "fail", code, msg });
  }
}
