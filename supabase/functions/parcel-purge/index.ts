// 서버 함수 parcel-purge — 택배 송장 사진을 실제로 지운다(DB 규칙 0106 · 설계 docs/택배-보관장부-설계.md 3장, 대표 승인 2026-12-25 "510 승인")
//   부르는 곳: DB 예약 작업 private.parcel_tick(1분마다, 지울 것이 있을 때만) — x-ops-secret 머리로 확인(0075 chat_fn_secret_ok). 화면은 부르지 않는다.
//   지우는 것은 DB가 준 이름뿐이고, "지움" 표시는 DB가 파일이 없어진 것을 직접 본 뒤에 한다. 실패하면 다음 1분에 다시.
//   기록(console)에는 건수만. 배포: verify_jwt 끔(DB는 로그인 토큰 없이 부름 — 함수가 직접 확인).
import { adminClient, json } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST만 받습니다." });
  const admin = adminClient();
  const { data: ok } = await admin.rpc("chat_fn_secret_ok", { p: req.headers.get("x-ops-secret") || "" });
  if (ok !== true) return json(401, { error: "권한이 없습니다." });
  const take = await admin.rpc("parcel_purge_take");
  if (take.error) { console.log("parcel-purge: 목록 실패"); return json(500, { error: "take" }); }
  const names: string[] = take.data || [];
  let fail = false;
  if (names.length) { const r = await admin.storage.from("parcel-photos").remove(names); fail = !!r.error; }
  const done = await admin.rpc("parcel_purge_done");
  console.log(`parcel-purge: 지울 것 ${names.length} · 지움 표시 ${done.data ?? 0}${fail || done.error ? " · 실패(다시 함)" : ""}`);
  return json(fail || done.error ? 500 : 200, { n: names.length, done: done.data ?? 0 });
});
