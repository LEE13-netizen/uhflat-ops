// qa:skip 그림 만들기: S=<run-all 점검 폴더> node tools/mock/daily-avail-558/render.js (시험 서버 127.0.0.1:8765가 떠 있어야 함). 가짜 자료만
const fs = require("fs"), path = require("path"), QA = path.join(__dirname, "../../qa"), Module = require("module");
const src = fs.readFileSync(QA + "/ui-chatmulti.js", "utf8"), m = new Module(QA + "/_b.js"); m.filename = QA + "/_b.js"; m.paths = module.paths;
m._compile(src.replace("2026-12-01T23:50", "2026-12-01T20:50").replace("2026-12-02T00:10", "2026-12-01T21:10").replace("2026-12-02T00:12", "2026-12-01T21:12").replace("2026-12-02T00:20", "2026-12-01T21:20").slice(0, src.indexOf("(async () => {\n  const b = await chromium.launch()")) + "\nmodule.exports={boot,withLinks,shut,go,chromium};", m.filename);
const { boot, withLinks, shut, go, chromium } = m.exports;
const HK = { dept: "HK", name: "시험키핑장", head: true, homeB: "main" }, FO = { dept: "FO", name: "시험프론트" };
const SC = [["1-morning", "① 키핑이 아침에 적는 곳 (처리 대기)", HK, "work", "morning"], ["2-form", "② 프론트가 불출 올릴 때", FO, "work", "form", "ok"], ["3-chat", "③ 채팅 결과 줄", FO, "center", "chat", "ok"],
  ["4-zero-form", "④ 0개일 때 (불출 칸)", FO, "work", "form", "zero"], ["4-zero-chat", "④ 0개일 때 (채팅)", FO, "center", "chat", "zero"], ["5-back", "⑤ 회수 확인", HK, "work", "back"], ["6-before-count", "⑥ 키핑이 아직 안 적은 날", FO, "work", "form", "none"]];
const HIDE = "#toast,.toast,.toasts,footer{visibility:hidden!important}.cred,.connect,#connBox{display:none!important}";
(async () => {
  const b = await chromium.launch(); let bad = 0; const jobs = [];
  for (const s of SC) for (const pc of [0, 1]) if (!process.argv[2] || s[0].includes(process.argv[2])) jobs.push([s, pc]);
  const one = async ([[id, title, who, tab, fn, k], pc]) => {
    const { page, ctx } = await boot(b, who, { mobile: !pc }); const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.setViewportSize(pc ? { width: 1440, height: 900 } : { width: 390, height: 844 }); await withLinks(page); await shut(page); await go(page, tab); await page.waitForTimeout(400); await shut(page);
    const hide = () => page.evaluate(h => { if (!document.getElementById("hd558")) { const st = document.createElement("style"); st.id = "hd558"; st.textContent = h; document.head.appendChild(st); }
      const x = [...document.querySelectorAll("button")].find(e => e.textContent.trim() === "다시 연결"); if (x) { const c = x.closest("section,.card,.warnbox") || x.parentElement; c.style.display = "none"; } }, HIDE); await hide();
    const rooms = await page.evaluate(() => { const K = Object.keys(JSON.parse(localStorage.getItem("opsFrame:v1:property")).main.rooms); return K.filter(q => /^main-/.test(q) && !K.includes("annex-" + q.split("-")[1])).map(q => q.split("-")[1]).slice(4, 7); });
    if (fn === "form") {
      await page.locator("button:visible", { hasText: /^불출$/ }).last().click(); await page.waitForTimeout(400); await hide();
      await page.evaluate(([no]) => { document.getElementById("dqB").value = "main"; document.getElementById("dqNo").value = no; document.getElementById("di-topper").value = "1"; }, rooms);
    }
    if (fn === "chat") { await page.fill("#chatIn", `${rooms[0]} 토퍼 1개 부탁드려요`); await page.click("#chatSend"); await page.waitForTimeout(1200); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500); await hide(); }
    const aim = () => page.evaluate(fn => { const e = fn === "form" ? document.getElementById("dForm") : null; if (e) window.scrollTo(0, scrollY + document.getElementById("di-topper").closest(".qcell").getBoundingClientRect().top - (innerWidth < 500 ? 330 : 420)); [...document.querySelectorAll("div,span,p,b")].filter(x => x.offsetHeight && /^\s*✓? ?'?보내기'? 등록되었습니다/.test(x.textContent)).forEach(x => { x.style.visibility = "hidden"; [...x.querySelectorAll("*")].forEach(y => { y.style.visibility = "hidden"; }); });
      const L = document.querySelector("#chatPane .chlist, #chatList, .chlog"); if (fn === "chat") { const r = [...document.querySelectorAll(".chres")].pop(); if (r) r.scrollIntoView({ block: "center" }); } }, fn);
    await aim(); await page.waitForTimeout(150); const A = await page.screenshot();
    for (const f of ["calc.js", "mock.js"]) await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, f), "utf8") });
    await page.evaluate(([fn, k, r]) => { window.Mock558.rooms = r; window.Mock558[fn](k); }, [fn, k, rooms]); await aim(); await page.waitForTimeout(150);
    const chk = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: innerWidth < 500 ? [...document.querySelectorAll(".av558 button")].filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent) : [], cut: [...document.querySelectorAll(".av558 *,.avq *,.avl,.avt")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent.slice(0, 20)) }));
    const B = await page.screenshot(); if (errs.length || chk.over > 0 || chk.small.length || chk.cut.length) bad++; console.log(id, pc ? "pc" : "phone", JSON.stringify(chk), errs.join("|"));
    const c = await b.newPage({ deviceScaleFactor: pc ? 1 : 2, viewport: pc ? { width: 2960, height: 1020 } : { width: 840, height: 950 } }), w = pc ? 1440 : 390, u = x => "data:image/png;base64," + x.toString("base64");
    await c.setContent(`<body style="margin:0;background:#2b2c2f;color:#fff;font-family:'Noto Sans CJK KR','Pretendard',sans-serif"><h1 style="font-size:${pc ? 32 : 20}px;margin:14px 20px 8px">${title}</h1><div style="display:flex;gap:20px;padding:0 20px">${[["지금", A], ["새것", B]].map(([n, i]) => `<div><p style="margin:0 0 6px;font-size:${pc ? 22 : 16}px">${n}</p><img width="${w}" src="${u(i)}" style="display:block"></div>`).join("")}</div></body>`);
    await c.waitForTimeout(150); await c.screenshot({ path: path.join(__dirname, (pc ? "pc-" : "phone-") + id + ".png") }); await c.close(); await ctx.close();
  };
  for (let i = 0; i < jobs.length; i += 7) await Promise.all(jobs.slice(i, i + 7).map(j => one(j).catch(e => { bad++; console.log("오류", j[0][0], j[1], e.message.slice(0, 300)); })));
  await b.close(); process.exit(bad ? 1 : 0);
})();
