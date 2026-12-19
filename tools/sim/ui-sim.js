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
      out.push(`${role}: 첫 화면 ${p.loadMs}ms · 처리 대기 ${workMs}ms${err ? " · 넣기 오류 " + err.slice(0, 60) : ""}`); await p.close();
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
  // U12~U15 프론트가 직접 해결하는 시간(대표 답 2026-12-06): 하우스맨 11:00~22:00 · 시설 11:00~19:00 밖의 불출 · 하자. 발견만 기록(고치지 않음)
  //   ① 프론트가 OPS에 직접 완료를 기록할 수 있는가(화면 단추 · 서버 규칙) ② 몇 번 누르는가 ③ 아침에 키핑 · 시설이 보는가 ④ 못 고친 하자가 아침까지 남는가
  const viewOf = p => p.evaluate(() => (document.getElementById("view") || document.body).innerText.replace(/\s+/g, " "));
  const FOA = { name: "시험 프론트", uid: "t-fo", role: "FO" };
  const delivCase = (ID, P) => step(ID, async () => {
    let p = await open(ctx, "fo", P.create);
    const id = await p.evaluate(async ([a, no]) => (await window.OPS.Desk.request({ roomId: "main-" + no, b: "main", building: "본관", no, items: { big: 2 }, method: "hang" }, a)).id, [FOA, P.no]);
    await p.close(); p = await open(ctx, "fo", P.create2);
    // 접힌 칸(details) 안에 있어도 센다(펼치면 보이는 단추)
    let btn = 0, cancelBtn = 0; for (const tab of ["work", "desk"]) { if (await menu(p, tab)) { btn += await p.locator(`[data-desk="done"][data-id="${id}"], [data-desk="go"][data-id="${id}"]`).count(); cancelBtn += await p.locator(`[data-desk="cancel"][data-id="${id}"]`).count(); } }
    const srv = await p.evaluate(async ([id, a]) => { try { const d = (JSON.parse(localStorage.getItem("opsFrame:v1:deliveries") || "{}"))[id]; await window.OPS.Desk.done(Object.assign({ id }, d), a); return "저장됨"; } catch (e) { return "거절: " + e.message; } }, [id, FOA]);
    await p.close();
    p = await open(ctx, "hk", P.arrive); await menu(p, "work"); const hkW = await viewOf(p); await menu(p, "desk"); const hkD = await viewOf(p);
    const doc = await p.evaluate(id => (JSON.parse(localStorage.getItem("opsFrame:v1:deliveries") || "{}"))[id] || null, id); await p.close();
    const seen = new RegExp(P.no).test(hkW + hkD);
    rec(ID, btn ? "PASS" : "FAIL", `① 화면: 프론트에 이 불출의 '가는 중'·'완료' 단추 ${btn}개(취소 단추 ${cancelBtn}개) · 서버 규칙(시험판 검사기, deliveries 쓰기 규칙 없음): 프론트 완료 ${srv} ② 누름 수: 화면 단추가 없어 기록할 길 없음${btn ? "" : "(취소로 지우면 '완료'가 아닌 '취소'로 남음)"} ③ 키핑 출근(${P.arriveTxt}) 처리 대기·재고 화면에 ${P.no} ${seen ? "보임" : "안 보임"} · 기록 처리자 ${doc && doc.done ? doc.done.role + "/" + doc.done.by : "없음"}`, { kind: btn ? "" : "기능 결함 후보(기록 구멍)" });
  });
  const defectCase = (ID, P) => step(ID, async () => {
    let p = await open(ctx, "fo", P.dCreate); let taps = 0; const tap = async l => { taps++; await l.click({ timeout: 4000 }); await p.waitForTimeout(250); };
    await menu(p, "work"); taps += 2;
    const has = async s0 => (await p.locator(s0).filter({ visible: true }).count()) > 0;
    let made = "";
    if (await has("#fTitle")) {
      if (await has("#fBld")) { await p.selectOption("#fBld", "main"); taps++; }   // 지금 보는 동(본관). 다른 동을 고르면 그 동 화면에서만 보임
      await p.fill("#fRoom", "1105"); taps++;
      await p.fill("#fTitle", P.title); taps++;
      if (await has("#fTo")) { await p.selectOption("#fTo", "FO"); taps++; }
      await tap(p.locator('#newForm button[type=submit]'));
      made = (await p.locator("#fMsg").innerText().catch(() => "")).trim(); await p.waitForTimeout(600);
    }
    const task = () => p.locator(".task[data-open]", { hasText: P.title }).filter({ visible: true }).first();
    const steps = []; let reopened = false;
    if (!(await task().count())) {   // 등록 직후 목록에 없으면: 화면을 다시 열고(사람이 메뉴를 다시 누르는 것과 같음) 찾는다
      reopened = true; await p.close(); p = await open(ctx, "fo", P.dCreate2); await menu(p, "work"); taps += 2;
    }
    for (let k = 0; k < 3; k++) { const b = task().locator("[data-act]").first(); if (!(await b.count())) break; steps.push(await b.innerText()); await tap(b); await p.waitForTimeout(400); }
    const st1 = await p.evaluate(title => { const m = JSON.parse(localStorage.getItem("opsFrame:v1:tasks") || "{}"); const t = Object.values(m).find(x => x.title === title); return t ? t.status + "/" + t.toDept : "없음"; }, P.title);
    // 못 고친 하자(부품 필요): 시설로 긴급
    await p.evaluate(async ([a, ti, no]) => window.OPS.Core.createTask({ kind: "repair", title: ti, room: no, building: "annex", roomId: "annex-" + no, toDept: "FM", priority: "긴급" }, a), [FOA, P.hardTitle, P.hardNo]);
    await p.close();
    p = await open(ctx, "fo", P.handover); await menu(p, "shift"); const left = (await p.locator(".hvi").allInnerTexts().catch(() => [])).join(" | ").replace(/\s+/g, " "); await p.close();
    p = await open(ctx, "fm", P.arrive); const fmHome = await viewOf(p); await menu(p, "work"); const fmWork = await viewOf(p); await p.close();
    p = await open(ctx, "hk", P.arrive); await menu(p, "work"); const hkWork = await viewOf(p); await p.close();
    const done = /^완료\//.test(st1);
    rec(ID, done ? "PASS" : "FAIL", `① 화면: 받을 부서를 '프론트'로 적어 등록 "${made.slice(0, 30)}" → ${reopened ? "등록 직후 목록에 안 보여 다시 엶 → " : ""}단추 ${steps.join(" → ") || "없음"} → 상태 ${st1} ② 누름 ${taps}번(메뉴 2 · 동 · 호수 · 제목 · 받을 부서 · 등록 · 처리 단추, 글자 입력 포함) ③ 출근(${P.arriveTxt}): 시설 처리 대기에 프론트 처리분 ${new RegExp(P.title).test(fmWork + fmHome) ? "보임" : "안 보임"} · 키핑 처리 대기 ${new RegExp(P.title).test(hkWork) ? "보임" : "안 보임"} ④ 부품 필요(시설로 긴급): 시설 ${P.arriveTxt} ${new RegExp(P.hardTitle).test(fmHome + fmWork) ? "보임" : "안 보임"} · 프론트 ${P.handoverTxt} 마감 '남은 것' ${new RegExp(P.hardTitle + "|" + P.hardNo).test(left) ? "있음" : "없음"}`, { kind: done ? "" : "기능 결함 후보" });
  });
  // 밤(22:00~다음 날 11:00 불출, 19:00~다음 날 11:00 하자)과 아침(08:00~11:00)을 같은 네 가지로 본다. 하우스맨 · 시설 출근 11:00(대표 답 12/6)
  await delivCase("U12 밤 불출 — 프론트 직접 완료", { create: D + "T22:30:00+09:00", create2: D + "T22:31:00+09:00", no: "209", arrive: "2026-12-03T11:05:00+09:00", arriveTxt: "다음 날 11:05" });
  await defectCase("U13 밤 하자 — 프론트 직접 처리 · 못 고친 것은 시설로", { dCreate: D + "T21:00:00+09:00", dCreate2: D + "T21:02:00+09:00", title: "시험 밤 하자 샤워기 헤드", hardTitle: "시험 밤 하자 부품 필요", hardNo: "1106", handover: "2026-12-03T07:50:00+09:00", handoverTxt: "07:50", arrive: "2026-12-03T11:05:00+09:00", arriveTxt: "다음 날 11:05" });
  await delivCase("U14 아침(08~11) 불출 — 프론트 직접 완료", { create: "2026-12-03T09:00:00+09:00", create2: "2026-12-03T09:01:00+09:00", no: "210", arrive: "2026-12-03T11:05:00+09:00", arriveTxt: "11:05" });
  await defectCase("U15 아침(08~11) 하자 — 프론트 직접 처리 · 못 고친 것은 시설로", { dCreate: "2026-12-03T09:10:00+09:00", dCreate2: "2026-12-03T09:12:00+09:00", title: "시험 아침 하자 전등", hardTitle: "시험 아침 하자 부품 필요", hardNo: "1107", handover: "2026-12-04T07:50:00+09:00", handoverTxt: "다음 날 07:50", arrive: "2026-12-03T11:05:00+09:00", arriveTxt: "11:05" });
  await browser.close();
  const sum = { pass: R.filter(r => r.res === "PASS").length, fail: R.filter(r => r.res === "FAIL").length, note: R.filter(r => r.res === "NOTE").length, error: R.filter(r => r.res === "ERROR").length };
  console.log(`결과: PASS ${sum.pass} · FAIL ${sum.fail} · NOTE ${sum.note} · ERROR ${sum.error}`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ tool: "tools/sim/ui-sim.js", sum, results: R }, null, 1));
})();
