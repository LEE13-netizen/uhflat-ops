// qa:skip 그림 만들기: S=<run-all 점검 폴더> node tools/mock/daily-avail-558/render.js [장면] (시험 서버 127.0.0.1:8765 = 새 배치 #934 브랜치). 가짜 자료만
const fs = require("fs"), path = require("path"), QA = process.env.QA558 || path.join(__dirname, "../../qa"), Module = require("module");
const src = fs.readFileSync(QA + "/ui-chatmulti.js", "utf8").replace("'어제 글'", "'1203 정비 끝났어요'").replace("rooms: [], bld: 'annex'", "rooms: ['main-1203'], bld: 'main'").replace("1713 생수 3병 부탁해요 키핑", "감사합니다").replace("1405 수건 확인했어요", "네 확인했습니다")
  .replace("2026-12-01T23:50", "2026-12-01T21:50").replace("2026-12-02T00:10", "2026-12-01T22:10").replace("2026-12-02T00:12", "2026-12-01T22:12").replace("2026-12-02T00:20", "2026-12-01T22:20");
const m = new Module(QA + "/_b.js"); m.filename = QA + "/_b.js"; m.paths = module.paths;
m._compile(src.slice(0, src.indexOf("(async () => {\n  const b = await chromium.launch()")) + "\nmodule.exports={boot,withLinks,shut,go,chromium,ROWS};", m.filename);
const { boot, withLinks, shut, go, chromium, ROWS } = m.exports;
ROWS.splice(1, 0, { id: 111, at: "2026-12-01T22:25:00Z", uid: "u-fo1", name: "시험프론트", dept: "FO", kind: "user", body: "안녕하세요 오늘도 잘 부탁드립니다", rooms: [], bld: "common", mention_uids: [], mention_depts: [] });
ROWS.forEach(x => { if (x.kind === "user") x.parse = { kind: "chat" }; });
const HK = { dept: "HK", name: "시험키핑장", head: true, homeB: "main" }, HM = { dept: "HK", name: "시험하우스맨", title: "하우스맨", homeB: "annex" }, FO = { dept: "FO", name: "시험프론트" };
const N = ["지금", null];
// [파일, 제목, 계정, 화면, [[이름, 함수, 인자]…], 폭(0 휴대폰 · 1 PC · 없으면 둘 다)]
const SC = [["0-place", "어느 화면에서 볼까 — A 글 쓰는 칸 바로 위 / B 채팅 위 탭", FO, "center", [N, ["A 글 쓰는 칸 바로 위 한 줄(권장)", "placeA"], ["B 위 탭 「오늘 가능」", "placeB"]]],
  ["0-place-open", "눌렀을 때", FO, "center", [["A 한 줄을 누르면", "placeA", 1], ["B 탭을 누르면", "placeB", 1]]],
  ["1-morning", "① 키핑 부서장이 아침에 (처리 대기)", HK, "work", [N, ["새것", "morning"]]],
  ["1-houseman", "① 하우스맨 휴대폰 첫 화면", HM, "center", [N, ["새것 — 안 적은 아침에만 한 줄", "house"], ["[적기]를 누르면", "house", 1]], 0],
  ["2-notify", "② [오늘 수량 알리기]를 누르면 프론트 채팅에 글 1개", FO, "center", [N, ["새것", "notify"]]],
  ["3-form", "③ 프론트가 불출 올릴 때", FO, "work", [N, ["새것", "form", "ok"]]], ["3-chat", "③ 채팅으로 올릴 때", FO, "center", [N, ["새것", "chat", "ok"]]],
  ["4-zero-form", "④ 0개일 때 (불출 칸)", FO, "work", [N, ["새것", "form", "zero"]]], ["4-zero-chat", "④ 0개일 때 (채팅)", FO, "center", [N, ["새것", "chat", "zero"]]],
  ["5-back", "⑤ 회수 확인", HK, "work", [N, ["새것", "back"]]], ["6-before-count", "⑥ 키핑이 아직 안 적은 날", FO, "work", [N, ["새것", "form", "none"]]]];
const POST = "프론트에 알립니다 · 본관 오늘 가능(07:40)\n토퍼 세트 4 · 이불 2 · 베개 6 · 발매트 5 · 발향기 1\n퇴실 뒤 회수 예정: 토퍼 +2 · 이불 +1 · 베개 +2";
(async () => {
  const b = await chromium.launch(); let bad = 0; const jobs = [];
  for (const s of SC) for (const pc of [0, 1]) if ((s[5] == null || s[5] === pc) && (!process.argv[2] || s[0].includes(process.argv[2]))) jobs.push([s, pc]);
  const shot = async ([id, , who, tab, cols], pc, [, fn, arg]) => {
    const { page, ctx } = await boot(b, who, { mobile: !pc }), errs = []; page.on("pageerror", e => errs.push(e.message)); const form = cols.some(c => c[1] === "form"), chat = cols.some(c => c[1] === "chat");
    await page.setViewportSize(pc ? { width: 1440, height: 900 } : { width: 390, height: 844 }); await withLinks(page);
    await shut(page); await go(page, tab); await page.waitForTimeout(400); await shut(page);
    if (id === "2-notify" && fn) await page.evaluate(t => { window.__rows.push({ id: 300, at: "2026-12-01T22:40:00Z", uid: "u-hkh", name: "시험키핑장", dept: "HK", kind: "user", body: t, rooms: [], bld: "main", mention_uids: [], mention_depts: ["FO"], lang: null, tr: null, parse: { kind: "chat" }, photos: [], deleted_at: null }); const r = window.__rows[window.__rows.length - 1]; window.__ch.h.INSERT({ eventType: "INSERT", new: Object.assign({}, r) }); }, POST); await page.waitForTimeout(400);
    const hide = () => page.evaluate(() => { const x = [...document.querySelectorAll("button")].find(e => e.textContent.trim() === "다시 연결"); if (x) (x.closest("section,.card,.warnbox") || x.parentElement).style.display = "none";
      if (!document.getElementById("hd558")) document.head.insertAdjacentHTML("beforeend", '<style id="hd558">footer{visibility:hidden!important}</style>');
      [...document.querySelectorAll("div,span,p,b")].filter(x => x.offsetHeight && /^\s*✓? ?'?보내기'? 등록되었습니다/.test(x.textContent)).forEach(x => { x.style.visibility = "hidden"; [...x.querySelectorAll("*")].forEach(y => { y.style.visibility = "hidden"; }); }); }); await hide();
    const [rooms, annex] = await page.evaluate(() => { const K = Object.keys(JSON.parse(localStorage.getItem("opsFrame:v1:property")).main.rooms), f = (a, b) => K.filter(q => q.startsWith(a) && !K.includes(b + q.split("-")[1])); return [f("main-", "annex-").slice(4, 8), f("annex-", "main-").slice(3, 5)]; });
    if (form) { await page.locator("button:visible", { hasText: /^불출$/ }).last().click(); await page.waitForTimeout(400); await hide(); await page.evaluate(no => { document.getElementById("dqB").value = "main"; document.getElementById("dqNo").value = no; document.getElementById("di-topper").value = "1"; }, rooms[3].split("-")[1]); }
    if (chat) { await page.fill("#chatIn", `${rooms[3].split("-")[1]} 토퍼 1개 부탁드려요`); await page.click("#chatSend"); await page.waitForTimeout(1200); await page.evaluate(() => OPS.Chat.refresh()); await page.waitForTimeout(500); await hide(); }
    const feed = () => page.evaluate(() => { const f = document.getElementById("chatFeed"); return f ? { h: f.clientHeight, y: document.querySelector("#chatPane .chin") ? Math.round(document.querySelector("#chatPane .chin").getBoundingClientRect().bottom) : 0 } : null; });
    const aim = () => page.evaluate(([form, last]) => { if (form) window.scrollTo(0, scrollY + document.getElementById("di-topper").closest(".qcell").getBoundingClientRect().top - (innerWidth < 500 ? 330 : 420)); const f = document.getElementById("chatFeed"); if (f) f.scrollTop = f.scrollHeight; const L = [...document.querySelectorAll("#chatFeed .chmsg")].pop(); if (L && innerWidth < 500 && last) L.scrollIntoView({ block: "center" }); }, [form, chat || id === "2-notify"]);
    const h0 = await feed(); await aim(); let chk = {};
    if (fn) { for (const f of ["calc.js", "mock.js"]) await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, f), "utf8") });
      await page.evaluate(([fn, arg, r, a, b]) => { Object.assign(window.Mock558, { rooms: r, annex: a, b }); window.Mock558[fn](arg); }, [fn, arg, rooms, annex, who.homeB]); await aim();
      chk = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: innerWidth < 500 ? [...document.querySelectorAll(".av558 button,.avl1,.hm558 button")].filter(e => e.offsetHeight < 44).map(e => e.textContent) : [], cut: [...document.querySelectorAll(".av558 *,.avq *,.avn,.avl1,.avp *,#chatTabs")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent.slice(0, 24)) })); }
    await page.waitForTimeout(150); const h1 = await feed(), img = await page.screenshot(); await ctx.close();
    if (errs.length || chk.over > 0 || (chk.small || []).length || (chk.cut || []).length) bad++; if (fn) console.log(id, pc ? "pc" : "phone", fn, arg || "", JSON.stringify(chk), "대화 칸 높이", h0 && h0.h, "→", h1 && h1.h, errs.join("|"));
    return img;
  };
  const one = async ([s, pc]) => {
    const [id, title, , , cols] = s, im = await Promise.all(cols.map(c => shot(s, pc, c))), w = pc ? 1440 : 390, n = cols.length;
    const c = await b.newPage({ deviceScaleFactor: pc ? 1 : 2, viewport: { width: 40 + n * w + (n - 1) * 20, height: pc ? 1020 : 950 } }), u = x => "data:image/png;base64," + x.toString("base64");
    await c.setContent(`<body style="margin:0;background:#3a3b40;color:#fff;font-family:'Noto Sans CJK KR',sans-serif"><h1 style="font-size:${pc ? 32 : 20}px;margin:14px 20px 8px">${title}</h1><div style="display:flex;gap:20px;padding:0 20px">${cols.map((x, i) => `<div><p style="margin:0 0 6px;font-size:${pc ? 22 : 16}px">${x[0]}</p><img width="${w}" src="${u(im[i])}" style="display:block"></div>`).join("")}</div></body>`);
    await c.waitForTimeout(150); await c.screenshot({ path: path.join(__dirname, (pc ? "pc-" : "phone-") + id + ".png") }); await c.close();
  };
  let i = 0; await Promise.all([1, 2, 3, 4].map(async () => { while (i < jobs.length) { const j = jobs[i++]; await one(j).catch(e => { bad++; console.log("오류", j[0][0], j[1], e.message.slice(0, 300)); }); } }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
