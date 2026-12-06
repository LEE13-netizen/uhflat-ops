/* 화면 시뮬레이션(대표 시나리오 · 같은 단추 두 번 · 시계 빨리 돌리기) — docs/운영-시뮬레이션-계획.md 의 실행 도구 ②
   로컬 시험판(ui-site.sh, 포트 8766, 가짜 자료, 서버 쓰기 규칙 검사기 guard-shim)을 Playwright로 연다. 시계는 page.clock으로 정한다.
   운영·시험 DB에 연결하지 않는다. 로컬 1인 모드라 기기 사이 실시간 · 로그인 · 읽기 권한은 볼 수 없다(→ staging/probe.js).
   실행: W=$(mktemp -d); bash tools/sim/ui-site.sh $W && S=$W node tools/sim/ui-sim.js [--dump month.json] [--out 결과.json]; kill $(cat $W/srv.pid)
   결과 줄: [PASS] / [FAIL] / [NOTE](측정 · 참고) / [ERROR](시험 자체가 못 돎) */
const { chromium } = require("playwright"); const fs = require("fs");
const S = process.env.S, URL = "http://127.0.0.1:8766/local.html";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const DUMP = arg("dump", ""), OUT = arg("out", ""), ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const seed = JSON.parse(fs.readFileSync(S + "/data/seed.json", "utf8"));
const D = "2026-12-02", NAME = { fo: "프론트", hk: "키핑", fm: "시설", mg: "관리자" };
const R = []; const rec = (id, res, note, extra) => { R.push(Object.assign({ id, res, note }, extra || {})); console.log(`[${res}] ${id} — ${note}`); };
let browser, ctx;
async function newCtx(mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 360, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" } : { viewport: { width: 1366, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  await c.addInitScript(s => { try { ["FO", "HK", "FM", "MG"].forEach(r => localStorage.setItem("opsFrameUi:guided:" + r, "1")); } catch (e) {} try { if (!localStorage.getItem("opsFrame:v1:property")) for (const k in s) localStorage.setItem("opsFrame:v1:" + k, JSON.stringify(s[k])); } catch (e) {} }, seed);
  return c;
}
async function open(c, role, time, extra) {
  const p = await c.newPage(); const log = [];
  p.on("pageerror", e => log.push("pageerror: " + e.message.slice(0, 160)));
  p.on("console", m => { if (m.type() === "error" && !/favicon|ERR_|net::/.test(m.text())) log.push("console: " + m.text().slice(0, 160)); });
  p.on("dialog", d => { log.push("dialog: " + d.message().slice(0, 120)); d.accept(); });
  await p.clock.install({ time: new Date(time) });
  if (extra && extra.before) await extra.before(p);
  const t0 = Date.now();
  await p.goto(URL + "#" + role); await p.waitForTimeout(500);
  const pick = p.locator("#lock button:visible", { hasText: NAME[role] }).first(); if (await pick.count()) { await pick.click(); await p.waitForTimeout(400); }
  p.loadMs = Date.now() - t0; p.log = log; return p;
}
const menu = async (p, tab) => { const m = p.locator("#menuBtn"); if (await m.isVisible()) { await m.click(); await p.waitForTimeout(350); } const t = p.locator(`[data-tab="${tab}"]`).filter({ visible: true }).first(); if (!(await t.count())) return false; await t.click({ timeout: 4000 }); await p.waitForTimeout(450); return true; };
const svcDoc = (p, id, date) => p.evaluate(k => (JSON.parse(localStorage.getItem("opsFrame:v1:roomSvc") || "{}"))[k] || null, (date || D) + "__" + id);
const openRoom = async (p, id) => { if (!(await p.locator(`[data-room="${id}"]`).filter({ visible: true }).count())) await menu(p, "board"); await p.locator(`[data-room="${id}"]`).first().click({ timeout: 5000 }); await p.waitForTimeout(350); };
const vis = (p, sel) => p.locator(sel).filter({ visible: true }).count();
const msgText = p => p.evaluate(() => [...document.querySelectorAll("#opsToast.on, #alert")].map(e => e.innerText).join(" | ").replace(/\s+/g, " ").slice(0, 200));
async function step(id, fn) { if (ONLY && !ONLY.test(id)) return; try { await fn(); } catch (e) { rec(id, "ERROR", e.message.split("\n")[0].slice(0, 160)); } }

(async () => {
  browser = await chromium.launch();
  ctx = await newCtx(false);
  // U1 정방향: 프론트 퇴실 완료 → 키핑 시작 · 청소 끝 · 점검 완료 → 프론트 현황판 입실 가능
  await step("U1 정방향(퇴실→청소→입실 가능)", async () => {
    let p = await open(ctx, "fo", D + "T09:30:00+09:00"); await openRoom(p, "main-206"); await p.locator('#dlg [data-svc="co"]').first().click(); await p.waitForTimeout(400);
    const a = await svcDoc(p, "main-206"); await p.close();
    p = await open(ctx, "hk", D + "T09:40:00+09:00"); await menu(p, "svc");
    const row = () => p.locator(".srow", { hasText: "본관 206" }).first();
    for (const k of ["ack", "start", "cleaned", "done"]) { const b = row().locator(`[data-svc="${k}"]`); if (await b.count()) { await b.first().click(); await p.waitForTimeout(300); } }
    const b = await svcDoc(p, "main-206"); await p.close();
    p = await open(ctx, "fo", D + "T10:30:00+09:00"); const tile = (await p.locator('[data-room="main-206"]').first().innerText()).replace(/\s+/g, " ");
    const ok = a && a.co && b && b.start && b.cleaned && b.done && /입실 가능/.test(tile);
    rec("U1 정방향(퇴실→청소→입실 가능)", ok ? "PASS" : "FAIL", `퇴실 ${!!(a && a.co)} · 시작 ${!!(b && b.start)} · 청소 끝 ${!!(b && b.cleaned)} · 점검 ${!!(b && b.done)} · 칸 "${tile.slice(0, 30)}" · 오류 ${p.log.filter(x => /pageerror/.test(x)).length}`);
    await p.close();
  });
  // U2 같은 단추 두 번(더블 클릭): 퇴실 완료
  await step("U2 퇴실 완료 단추 두 번", async () => {
    const p = await open(ctx, "fo", D + "T09:50:00+09:00"); await openRoom(p, "main-305");
    await p.locator('#dlg [data-svc="co"]').first().dblclick(); await p.waitForTimeout(600);
    const d = await svcDoc(p, "main-305"); const n = ((d && d.log) || []).filter(l => l.act === "퇴실 완료").length;
    rec("U2 퇴실 완료 단추 두 번", n === 1 ? "PASS" : "FAIL", `이력 '퇴실 완료' ${n}줄`); await p.close();
  });
  // U3 역방향: 퇴실 전 방에서 키핑 '퇴실 확인·청소 시작' — 확인 창이 뜨는가(레이트 방)
  await step("U3 레이트 방 키핑 퇴실 확인·청소 시작", async () => {
    let p = await open(ctx, "fo", D + "T08:40:00+09:00"); const lateId = "main-411";
    const lateRes = await p.evaluate(async id => { const S = window.OPS.Svc; const k = "2026-12-02__" + id; const cur = (JSON.parse(localStorage.getItem("opsFrame:v1:roomSvc") || "{}"))[k] || null; await S.late("2026-12-02", id, cur, { name: "시험", uid: "t", role: "FO" }, "14:00"); return true; }, lateId).catch(e => String(e));
    await p.close();
    p = await open(ctx, "hk", D + "T11:00:00+09:00"); await openRoom(p, lateId);
    const btn = p.locator('#dlg [data-svc="hkcostart"]'); const has = await btn.count();
    const n0 = p.log.length; if (has) { await btn.first().click(); await p.waitForTimeout(500); }
    const asked = p.log.slice(n0).some(x => /^dialog/.test(x)) || (await vis(p, "#dlg .confirm, .cfm"));
    const d = await svcDoc(p, lateId);
    rec("U3 레이트 방 키핑 퇴실 확인·청소 시작", !has ? "NOTE" : asked ? "PASS" : "FAIL", !has ? "객실 창에 단추 없음(화면 바뀜 — 시나리오 갱신 필요)" : `레이트 ${lateRes === true ? "14:00 저장" : lateRes} · 확인 창 ${asked ? "뜸" : "없음"} · 저장 결과 퇴실 ${!!(d && d.co)} 시작 ${!!(d && d.start)}`);
    await p.close();
  });
  // U4 저장 실패(네트워크): 저장 창구가 "Failed to fetch"로 실패할 때 안내 문구 · 다시 보내기
  await step("U4 저장 실패 안내(ERR-050)", async () => {
    const p = await open(ctx, "fo", D + "T10:00:00+09:00");
    await p.evaluate(() => { const S = window.OPS.Store; const fail = () => Promise.reject(new TypeError("Failed to fetch")); ["set", "update", "add"].forEach(k => { S["__" + k] = S[k]; S[k] = fail; }); ["merge", "mergeIf", "addOnce"].forEach(k => Object.defineProperty(S, k, { configurable: true, get: () => fail })); });
    await openRoom(p, "main-504");   // U3(main-411)이 이미 퇴실 처리한 방과 겹치지 않게
    // 안내 글은 몇 초 뒤 사라지므로, 누르기 전에 알림 칸(#opsToast · #alert)의 글이 바뀔 때마다 모아 둔다
    await p.evaluate(() => { window.__msgs = []; const grab = () => ["opsToast", "alert"].forEach(id => { const e = document.getElementById(id); const t = e && e.textContent.trim(); if (t && !window.__msgs.includes(t)) window.__msgs.push(t); }); new MutationObserver(grab).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); });
    const b = p.locator('#dlg [data-svc="co"]'); const hasCo = await b.count(); if (hasCo) { await b.first().click(); await p.waitForTimeout(1500); }
    if (!hasCo) { rec("U4 저장 실패 안내(ERR-050)", "ERROR", "퇴실 완료 단추가 없음(시험 자료 바뀜)"); await p.close(); return; }
    const t = (await p.evaluate(() => (window.__msgs || []).join(" | "))) + " " + p.log.filter(x => /dialog/.test(x)).join(" ");
    const eng = /Failed to fetch/.test(t), retry = /다시 보내|다시 시도|연결되면/.test(t);
    rec("U4 저장 실패 안내(ERR-050)", !eng && retry ? "PASS" : "FAIL", `보인 글: "${t.trim().slice(0, 120)}" · 영어 원문 ${eng ? "노출" : "없음"} · 다시 보내기 안내 ${retry ? "있음" : "없음"}`);
    await p.close();
  });
  // U5 권한(화면): 키핑 화면에 프론트 전용 단추가 보이는가
  await step("U5 키핑 화면의 프론트 전용 단추", async () => {
    const p = await open(ctx, "hk", D + "T10:10:00+09:00"); await menu(p, "svc");
    const sel = ["late", "ext", "prio", "vip", "kind", "pw", "foack"].map(k => `[data-svc="${k}"]`).join(",");
    const n1 = await vis(p, sel); await openRoom(p, "main-208"); const n2 = await vis(p, sel);
    rec("U5 키핑 화면의 프론트 전용 단추", n1 + n2 === 0 ? "PASS" : "FAIL", `청소 목록 ${n1}개 · 객실 창 ${n2}개 · 검사기 거절 ${(p.log.filter(x => /서버 규칙/.test(x))).length}건`); await p.close();
  });
  // U6~U8 시계 경계: 열어 둔 화면이 자정 · 08:00 · 월말을 넘길 때
  for (const [id, t0, mins, roles] of [["U6 자정 넘김(23:58→00:05)", D + "T23:58:00+09:00", 7, ["fo", "hk"]], ["U7 08:00 교대(07:58→08:05)", "2026-12-03T07:58:00+09:00", 7, ["fo", "hk", "fm"]], ["U8 월말(12/31 23:58→1/1 00:05)", "2026-12-31T23:58:00+09:00", 7, ["fo"]]]) {
    await step(id, async () => {
      const out = [];
      for (const role of roles) {
        const p = await open(ctx, role, t0); const tab0 = await p.evaluate(() => document.querySelector("[data-tab].on, [data-tab][aria-current]")?.dataset.tab || "");
        await p.clock.runFor(mins * 60000); await p.waitForTimeout(800);
        const view = (await p.evaluate(() => (document.getElementById("view") || document.body).innerText.length));
        const errs = p.log.filter(x => /pageerror|console/.test(x));
        out.push({ role, ok: view > 50 && !errs.length, view, errs: errs.slice(0, 2) }); await p.close();
      }
      rec(id, out.every(x => x.ok) ? "PASS" : "FAIL", out.map(x => `${x.role}: 화면 ${x.view}자 · 오류 ${x.errs.length}${x.errs.length ? "(" + x.errs.join(";") + ")" : ""}`).join(" / "));
    });
  }
  // U9 휴대폰 360px: 키핑 첫 화면 넘침
  await step("U9 휴대폰 360px 넘침", async () => {
    const c = await newCtx(true); const out = [];
    for (const role of ["fo", "hk", "fm"]) { const p = await open(c, role, D + "T10:00:00+09:00"); const w = await p.evaluate(() => document.documentElement.scrollWidth); out.push(role + " " + w + "px"); await p.close(); }
    await c.close(); rec("U9 휴대폰 360px 넘침", out.every(x => +x.split(" ")[1].replace("px", "") <= 362) ? "PASS" : "FAIL", out.join(" · "));
  });
  // U10 한 달치 기록을 넣은 뒤 화면 속도(month-sim --dump 결과의 업무 · 불출 · 분실물)
  await step("U10 한 달 누적 뒤 화면 속도", async () => {
    if (!DUMP || !fs.existsSync(DUMP)) { rec("U10 한 달 누적 뒤 화면 속도", "NOTE", "--dump 없음(month-sim.js --dump로 만든 파일을 주면 잰다)"); return; }
    const dump = JSON.parse(fs.readFileSync(DUMP, "utf8")); const cols = ["tasks", "taskEvents", "deliveries", "lostFound"];
    const kb = cols.reduce((a, k) => a + JSON.stringify(dump[k] || {}).length, 0) / 1024;
    const c = await newCtx(false); await c.addInitScript(([d, cols]) => { try { if (!sessionStorage.getItem("simDump")) { cols.forEach(k => localStorage.setItem("opsFrame:v1:" + k, JSON.stringify(d[k] || {}))); sessionStorage.setItem("simDump", "1"); } } catch (e) { window.__dumpErr = String(e); } }, [dump, cols]);
    const out = [];
    for (const role of ["fo", "fm"]) {
      const p = await open(c, role, "2027-02-16T10:00:00+09:00"); const err = await p.evaluate(() => window.__dumpErr || "");
      const t1 = Date.now(); await menu(p, "work"); const workMs = Date.now() - t1;
      out.push(`${role}: 첫 화면 ${p.loadMs}ms · 작업대 ${workMs}ms${err ? " · 넣기 오류 " + err.slice(0, 60) : ""}`); await p.close();
    }
    await c.close();
    rec("U10 한 달 누적 뒤 화면 속도", "NOTE", `넣은 자료 ${Math.round(kb)}KB(업무 ${Object.keys(dump.tasks || {}).length} · 업무 기록 ${Object.keys(dump.taskEvents || {}).length} · 불출 ${Object.keys(dump.deliveries || {}).length}) · ${out.join(" / ")} · 객실 기록(roomSvc ${Object.keys(dump.roomSvc || {}).length}건)은 로컬 저장소 한도 때문에 넣지 않음 → 시험 DB에서`);
  });
  // U11 기기 두 대(같은 브라우저 저장소): 로컬 모드에 실시간이 없다는 한계 확인
  await step("U11 두 기기 실시간(로컬 한계)", async () => {
    const hk = await open(ctx, "hk", D + "T11:30:00+09:00"); await menu(hk, "svc");
    const fo = await open(ctx, "fo", D + "T11:30:00+09:00"); await openRoom(fo, "main-418"); const b = fo.locator('#dlg [data-svc="co"]'); if (await b.count()) await b.first().click(); await fo.waitForTimeout(500);
    await hk.clock.runFor(20000); await hk.waitForTimeout(500);
    const seen = await hk.locator(".srow", { hasText: "본관 418" }).count();
    rec("U11 두 기기 실시간(로컬 한계)", "NOTE", `키핑 화면(새로 고침 없이) 418 줄 ${seen ? "보임" : "안 보임"} — 로컬 1인 모드는 기기 사이 실시간이 없어 이 값은 판정에 쓰지 않음(시험 DB에서 확인)`);
    await hk.close(); await fo.close();
  });
  // U12 · U13 운영 공백(2026-12-06 대표 답: 하우스맨 22:00 퇴근, 시설 19:00 퇴근). "기능 결함"과 "운영 공백(사람 없음)"을 나눠 적는다
  const viewOf = p => p.evaluate(() => (document.getElementById("view") || document.body).innerText.replace(/\s+/g, " "));
  const around = (t, k) => { const i = t.indexOf(k); return i < 0 ? "" : t.slice(Math.max(0, i - 40), i + 80); };
  await step("U12 22:00 뒤 불출 요청(하우스맨 없음)", async () => {
    let p = await open(ctx, "fo", D + "T22:30:00+09:00");
    const made = await p.evaluate(async () => { const d = await window.OPS.Desk.request({ roomId: "main-209", b: "main", building: "본관", no: "209", items: { big: 2 }, method: "hang" }, { name: "시험 프론트", uid: "t-fo", role: "FO" }); return d && d.id; }).catch(e => "오류 " + e.message);
    await p.close();
    p = await open(ctx, "fo", D + "T23:30:00+09:00"); await menu(p, "work"); const foT = await viewOf(p); await p.close();
    p = await open(ctx, "hk", "2026-12-03T07:30:00+09:00"); await menu(p, "work"); const hkEarly = await viewOf(p); await p.close();
    p = await open(ctx, "hk", "2026-12-03T08:05:00+09:00"); await menu(p, "work"); const hkT = await viewOf(p);
    const doc = await p.evaluate(id => (JSON.parse(localStorage.getItem("opsFrame:v1:deliveries") || "{}"))[id] || null, made); await p.close();
    const noOne = /받을 사람 없|근무자 없|퇴근|아침에 처리/.test(foT);
    rec("U12 22:00 뒤 불출 요청(하우스맨 없음)", "NOTE", `저장 ${doc ? "됨(받는 부서 = 키핑, 상태 " + (doc.go ? "가는 중" : "요청") + ")" : "안 됨 " + made} · 프론트 23:30 작업대: ${/209/.test(foT) ? "보임 \"" + around(foT, "209").slice(0, 70) + "\"" : "안 보임"} · '받을 사람 없음' 안내 ${noOne ? "있음" : "없음"} · 키핑 07:30: ${/209/.test(hkEarly) ? "보임" : "안 보임"} · 키핑 08:05: ${/209/.test(hkT) ? "보임 \"" + around(hkT, "209").slice(0, 70) + "\"" : "안 보임"} → 운영 공백: 22:00~08:00 받을 근무자 없음 / 기능: 근무자 없음 안내 ${noOne ? "있음" : "없음"}`, { gap: "운영 공백", func: noOne ? "안내 있음" : "근무자 없음 안내 없음(기능 검토 대상)" });
  });
  await step("U13 19:00 뒤 시설 긴급(시설 없음)", async () => {
    let p = await open(ctx, "fo", D + "T21:00:00+09:00");
    const made = await p.evaluate(async () => { const t = await window.OPS.Core.createTask({ kind: "repair", title: "시험 야간 누수", room: "1105", building: "annex", roomId: "annex-1105", toDept: "FM", priority: "긴급" }, { name: "시험 프론트", uid: "t-fo", role: "FO" }); return t && t.id; }).catch(e => "오류 " + e.message);
    await p.close();
    p = await open(ctx, "fo", D + "T21:10:00+09:00"); const foHome = await viewOf(p); await menu(p, "work"); const foWork = await viewOf(p); await p.close();
    p = await open(ctx, "fo", "2026-12-03T07:50:00+09:00"); await menu(p, "shift");
    const left = (await p.locator(".hvi").allInnerTexts().catch(() => [])).map(x => x.replace(/\s+/g, " ")); await p.close();
    p = await open(ctx, "fm", "2026-12-03T08:05:00+09:00"); const fmHome = await viewOf(p); await p.close();
    const inLeft = left.some(x => /1105|누수|시설/.test(x));
    rec("U13 19:00 뒤 시설 긴급(시설 없음)", "NOTE", `등록 ${/^s/.test(String(made)) || made ? "됨" : "안 됨"} · 프론트 21:10 첫 화면 ${/1105|누수|긴급/.test(foHome) ? "보임" : "안 보임"} · 작업대 ${/1105|누수/.test(foWork) ? "보임" : "안 보임"} · 프론트 07:50 마감 '남은 것'에 ${inLeft ? "있음" : "없음"}(남은 것 ${left.length}줄) · 시설 08:05 첫 화면 ${/1105|누수/.test(fmHome) ? "보임 \"" + around(fmHome, "1105").slice(0, 60) + "\"" : "안 보임"} → 운영 공백: 19:00~08:00 시설 근무자 없음 / 기능: 다음 날 인계(마감 남은 것) ${inLeft ? "남음" : "안 남음(기능 검토 대상)"}`, { gap: "운영 공백", func: inLeft ? "인계 남음" : "마감 남은 것에 안 나옴" });
  });
  await browser.close();
  const sum = { pass: R.filter(r => r.res === "PASS").length, fail: R.filter(r => r.res === "FAIL").length, note: R.filter(r => r.res === "NOTE").length, error: R.filter(r => r.res === "ERROR").length };
  console.log(`결과: PASS ${sum.pass} · FAIL ${sum.fail} · NOTE ${sum.note} · ERROR ${sum.error}`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ tool: "tools/sim/ui-sim.js", sum, results: R }, null, 1));
})();
