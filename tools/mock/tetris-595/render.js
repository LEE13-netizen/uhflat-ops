// 룸체인지 방 찾기 · 연쇄 이동 그림(대표 결정 595). 진짜 앱(시험판) 객실 창에 가짜 호수 · 날짜만 얹어 찍는다 — 아직 앱 기능 아님
//   사용: S=<run-all 기록 폴더> OUT=<폴더> node render.js (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { S, OUT } = process.env, { open, chromium } = require(S + "/ui-common.js"), R = "main-201";
const CSS = `<style>
.tt{display:grid;gap:10px;margin:8px 0;padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.tt .tth{display:block;color:var(--ink);font-size:17px;font-weight:700;line-height:1.35}.tt p{margin:0;font-size:14px;line-height:1.5}.tt .q{color:var(--muted)}
.tt ol,.tt ul{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.tt li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 12px;align-items:center;min-height:52px;padding:8px 4px;border-bottom:1px solid var(--line)}
.tt li b{font-size:18px;font-variant-numeric:tabular-nums;white-space:nowrap}.tt li span{font-size:14px;color:var(--muted);line-height:1.4}
.tt li div span{display:block}.tt li div span .k{display:inline}.ttwrap~*{display:none!important}
.tt li input{width:20px;height:20px;margin:0;accent-color:var(--accent)}.tt li.on{background:var(--soft,rgba(255,255,255,.04))}
.tt .n{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;border:1px solid var(--line);font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.tt li.done{color:var(--muted)}.tt li.done .n{border-color:var(--ok-line);color:var(--ok)}.tt li.now .n{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.tt li.done b{font-weight:500}.tt .ck{display:flex;gap:10px;align-items:center;min-height:44px;font-size:14px;line-height:1.5}.tt .ck input{flex:none;width:20px;height:20px;margin:0;accent-color:var(--accent)}.tt li span.w,.tt li span .w{color:var(--warn);display:inline}.tt .no{width:92px!important;height:44px!important;font-size:16px;text-align:center}.tt .me{color:var(--ink);font-weight:700}.tt .w{color:var(--warn)}.tt .k{color:var(--ok)}
.tt .go{display:flex;gap:8px;flex-wrap:wrap}.tt .go .btn{min-height:44px}.tt .go .main{flex:1 1 220px}.tt li .btn{min-height:44px}
.tt svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
@media(max-width:720px){.tt{padding:12px 10px}.tt li{gap:2px 10px}.tt li .wide{grid-column:2/-1}}
</style>`, CK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const step = (i, cls, a, t, me, btn) => `<li class="${cls}"><span class="n">${cls === "done" ? CK : i}</span><div><b>${a}</b> <span class="${me ? "me" : ""}">${t}</span></div>${btn || "<i></i>"}</li>`;
const V = {
  "1-find": `<div class="tt"><label class="f">사유(꼭 고름)<select><option>시설 점검(하자) — 시설에 알림</option></select></label>
    <strong class="tth">201호에서 옮길 방</strong><p class="q">같은 타입 가운데 남은 5박(12/2~12/7)이 통째로 비고 청소가 끝난 방입니다.</p>
    <ul><li class="on"><input type="radio" checked aria-label="204호"><div><b>204호</b> <span>12/7까지 비어 있음</span></div><i></i></li>
    <li><input type="radio" aria-label="309호"><div><b>309호</b> <span>12/9까지 비어 있음</span></div><i></i></li>
    <li><input type="radio" aria-label="206호"><div><b>206호</b> <span>12/8까지 비어 있음</span> <span class="w">특이사항 — 예약표 확인</span></div><i></i></li>
    <li><input type="radio" aria-label="직접 적기"><div><b style="font-size:16px">다른 호수 직접 적기</b></div><input class="no" inputmode="numeric" placeholder="호수" aria-label="호수"></li></ul>
    <div class="go"><button class="btn main">204호로 룸체인지</button><button class="btn">취소</button></div></div>`,
  "2-plan": `<div class="tt"><strong class="tth">바로 들어갈 방이 없습니다. 예약 4건을 먼저 옮기면 207호에 들어갑니다.</strong>
    <p class="q">아직 입실하지 않은 예약만 옮깁니다. 특이사항이 표시된 칸과 예약은 쓰지 않습니다.</p>
    <ol>${step(1, "", "1507 → 1512", "1/2~1/5 · 3박", 0, '<button class="btn sm">못 옮김</button>')}${step(2, "", "1109 → 1507", "1/2~1/4 · 2박", 0, '<button class="btn sm">못 옮김</button>')}${step(3, "", "710 → 1109", "12/31~1/4 · 4박 · <span class=\"w\">2026 · 2027 두 파일</span>", 0, '<button class="btn sm">못 옮김</button>')}${step(4, "", "207 → 710", "12/30~1/3 · 4박 · <span class=\"w\">2026 · 2027 두 파일</span>", 0, '<button class="btn sm">못 옮김</button>')}${step(5, "", "201 → 207", "오늘~12/31 · 29박 · 이 손님", 1)}</ol>
    <p class="w">예약표 메모에 「고정」이나 층 요청이 있으면 [못 옮김]을 누르세요. 그 예약을 빼고 다시 찾습니다.</p>
    <div class="go"><button class="btn main">이 순서로 시작</button><button class="btn">다른 방법 보기(2)</button></div></div>`,
  "3-check": `<div class="tt"><strong class="tth">예약표에서 3번을 고쳐 주세요 <span class="q" style="font-weight:500">2/5 끝남</span></strong>
    <p class="q">고치면 보통 15분 안에 저절로 체크됩니다. 순서대로 하면 겹치지 않습니다.</p>
    <ol>${step(1, "done", "1507 → 1512", "1/2~1/5 · 10:42")}${step(2, "done", "1109 → 1507", "1/2~1/4 · 10:42")}${step(3, "now on", "710 → 1109", "12/31~1/4 · 4박 · <span class=\"w\">2026과 2027 파일을 둘 다 고치기</span>", 1)}${step(4, "", "207 → 710", "12/30~1/3 · 4박 · <span class=\"w\">두 파일</span>")}${step(5, "", "201 → 207", "오늘~12/31 · 29박 · 이 손님")}</ol>
    <label class="ck"><input type="checkbox"> <span><b>메모 확인</b> 옮기는 예약의 메모에 고정 · 고층 · 저층 · 객실 이동이 있는지 봤습니다.</span></label>
    <p class="w">윙스 객실 배정도 5건 바꿔 주세요. OPS는 윙스를 바꾸지 못합니다.</p>
    <div class="go"><button class="btn main">고칠 순서 복사</button><button class="btn">그만두기</button></div></div>`,
  "4-clean": `<div class="tt"><strong class="tth">305호를 먼저 청소하면 들어갈 수 있습니다.</strong><p class="q">같은 타입에서 청소가 끝난 방 가운데 5박이 비는 방이 없습니다.</p>
    <ul><li class="on"><input type="radio" checked aria-label="305호"><div><b>305호</b> <span>12/8까지 비어 있음 · <span class="k">인스펙 대기</span></span></div><i></i></li>
    <li><input type="radio" aria-label="411호"><div><b>411호</b> <span>12/7까지 비어 있음 · 청소 중</span></div><i></i></li></ul>
    <p>본관 키핑에 갈 알림: <b>「305호 먼저 청소해 주세요 — 룸체인지 대기」</b></p>
    <div class="go"><button class="btn main">키핑에 먼저 청소 요청</button><button class="btn">예약 옮겨서 찾기</button></div></div>`,
  "5-none": `<div class="tt"><strong class="tth">같은 타입 방이 모두 찼습니다(12/5).</strong><p class="q">예약을 옮겨도 자리가 나지 않습니다. 묵는 중간에 한 번 더 옮기면 됩니다.</p>
    <ul><li class="on"><input type="radio" checked aria-label="중간에 옮김"><div><b>204 → 309</b> <span>12/5에 한 번 더 옮김</span></div><i></i></li>
    <li><input type="radio" aria-label="하루 모자람"><div><b>315호</b> <span>4박까지 됨 · 하루 모자람</span></div><i></i></li></ul>
    <div class="go"><button class="btn main">204호로 먼저 옮기기</button><button class="btn">취소</button></div></div>` };
(async () => {
  const b = await chromium.launch(), bad = [];
  const run = async (tag, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: w < 500, hasTouch: w < 500 });
    const seed = JSON.parse(require("fs").readFileSync(S + "/data/seed.json", "utf8")); seed.stayIndex.main.rooms[R] = [["2026-11-30", "2026-12-07"]]; seed.roomDays["2026-12-02"].rooms[R] = { stay: "연박" };
    await ctx.addInitScript(([s]) => { ["FO", "HK", "FM", "MG"].forEach(r => localStorage.setItem("opsFrameUi:guided:" + r, "1")); localStorage.setItem("opsFrameUi:theme", "dark"); if (!localStorage.getItem("opsFrame:v1:property")) for (const c in s) localStorage.setItem("opsFrame:v1:" + c, JSON.stringify(s[c])); }, [seed]);
    const { page } = await open(b, { role: "fo", keep: ctx, time: "2026-12-02T10:50:00+09:00" });
    await page.evaluate(() => { const d = document.getElementById("dlg"); if (d.open) d.close(); const x = document.createElement("i"); x.dataset.room = "main-201"; document.getElementById("view").append(x); x.click(); });
    await page.waitForTimeout(600); await page.locator('[data-rcroom="open"]').click(); await page.waitForTimeout(300);
    for (const k in V) {
      await page.evaluate(h => { const o = document.querySelector("#dlg .rcbox, #dlg .ttwrap"); const x = document.createElement("div"); x.className = "ttwrap"; x.innerHTML = h; o.replaceWith(x); x.scrollIntoView({ block: "center" }); }, CSS + V[k]);
      await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/${k}-${tag}.png` });
      const m = await page.evaluate(() => { const t = document.querySelector(".tt"), d = document.getElementById("dlg"); return [t.scrollWidth - t.clientWidth, d.scrollWidth - d.clientWidth, Math.min(...[...t.querySelectorAll(".btn")].map(x => x.getBoundingClientRect().height))]; }); if (m[0] > 0 || m[1] > 0 || m[2] < 44) bad.push(k + tag + m);
    }
    await page.evaluate(h => { document.querySelector('#dlg .ttwrap').innerHTML = h; }, CSS + V["1-find"]);
    await page.evaluate(() => { OPS.Warn.ask({ room: "main-201", act: "roomchange", go: "룸체인지", ws: [{ k: "type", ko: "512호는 타입이 다릅니다: 가 타입(2인실) → 나 타입(4인실)" }], q: "사유는 「시설 점검(하자)」로 남습니다." }); });   // 결정 600 — 앱의 진짜 경고 창(결정 420)
    await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/6-warn-${tag}.png` }); await ctx.close();
  };
  await Promise.all([run("pc", 1440, 900), run("phone", 390, 844)]); await b.close(); console.log(bad.length ? "넘침 · 작은 단추: " + bad.join(" / ") : "넘침 0 · 단추 44px 이상");
})().catch(e => { console.error(e); process.exit(1); });
