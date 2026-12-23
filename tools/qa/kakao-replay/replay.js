// qa:skip 단톡 재생(364) — 가린 글(prep.js의 masked.jsonl)을 시험 DB에 실제 화면 경로로 보낸다(손으로 돌림 · 시험 DB만)
//   실제 앱(index.html, localhost → ?env=staging)에 가짜 계정으로 로그인(서약 포함) → OPS.ChatData.send(글)
//   = 화면과 같은 해석(js/chatparse.js) · chat_send(0074~0088) · 기록 만들기(불출 · 시설 업무 · 분실물 · 청소 요청) · 서버 AI(0075 chat_out → chat-ai)
//   직원N → 같은 부서 가짜 계정(qa364fo* · qa364hk*)에 고르게 나눔. 사진 · 동영상 글은 보내지 않고 셈만(사진 올리기는 이번 범위 밖).
//   준비: python3 -m http.server 8780 --bind 127.0.0.1 (저장소 뿌리) · 저장소 밖 PIN 파일(PINS) · supabase-js umd(SBJS)
//   실행: PINS=/밖/pins.json SBJS=/밖/supabase.js node tools/qa/kakao-replay/replay.js /밖/prep/masked.jsonl --day 2026-12-09 [--gap 300 | --scale 60] [--max 50]
//     --gap ms = 글 사이 고정 간격(기본 250) · --scale N = 원래 간격 ÷ N(몰리는 시간대 재기) · --day = 그날 글만(하루씩 돌리고 비용 확인)
//   쓰는 것: 결과 jsonl(글마다 해석 · 만든 기록 · 오류 · 응답 ms, 글 본문 없음) — 저장소 밖 --log(기본 masked.jsonl 옆 replay-<day>.jsonl)
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const args = process.argv.slice(2); const file = args[0];
const opt = {}; for (let i = 1; i < args.length; i += 2) opt[args[i].replace(/^--/, "")] = args[i + 1];
const ROOT = path.join(__dirname, "../../..");
if (path.resolve(file).startsWith(path.resolve(ROOT))) throw new Error("가린 글 파일은 저장소 밖");
const PINS = JSON.parse(fs.readFileSync(process.env.PINS, "utf8"));
const BASE = "http://127.0.0.1:8780/index.html";
const LOG = opt.log || path.join(path.dirname(file), "replay-" + (opt.day || "all") + ".jsonl");
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy;
const wait = ms => new Promise(r => setTimeout(r, ms));
let L = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
if (opt.day) L = L.filter(x => x.at.slice(0, 10) === opt.day);
if (opt.max) L = L.slice(0, +opt.max);
const accts = { FO: Object.keys(PINS).filter(k => /fo/.test(k)).sort(), HK: Object.keys(PINS).filter(k => /hk/.test(k)).sort() };
const who = {}; const cnt = { FO: 0, HK: 0 };
for (const x of L) if (!who[x.who]) { const d = accts[x.dept] && accts[x.dept].length ? x.dept : "FO"; who[x.who] = accts[d][cnt[d]++ % accts[d].length]; }

async function login(b, id) {
  const ctx = await b.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/, r => r.fulfill({ path: process.env.SBJS, contentType: "application/javascript" }));
  await ctx.route(u => { const s = String(u); return !s.startsWith("http://127.0.0.1") && !s.includes("vgdavojjtfchdlfzngtk.supabase.co") && !s.includes("cdn.jsdelivr.net"); }, r => r.abort());
  await ctx.addInitScript(() => { try { ["FO", "HK", "FM", "MG"].forEach(r => localStorage.setItem("opsFrameUi:guided:" + r, "1"));  localStorage.setItem('opsFrameUi:introOff', '1'); } catch (e) {} });
  const page = await ctx.newPage(); const log = [];
  page.on("pageerror", e => log.push(e.message.slice(0, 200)));
  page.on("dialog", d => d.accept());
  await page.goto(BASE + "?env=staging");
  await page.waitForSelector("[data-gdept]", { timeout: 20000 });
  await page.click(`[data-gdept="${/hk/.test(id) ? "HK" : "FO"}"]`);
  await page.fill("#gId", id); await page.locator("#gDots").focus(); await page.keyboard.type(PINS[id], { delay: 30 });
  const pl = await page.waitForSelector("text=동의하고 시작", { timeout: 20000 }).catch(() => null);
  if (pl) { const cb = page.locator("input[type=checkbox]:visible").first(); if (await cb.count()) await cb.check(); await page.click("text=동의하고 시작"); }
  await page.waitForFunction(() => window.OPS && OPS.Auth && OPS.ChatData && OPS.Store && OPS.Store.backend, null, { timeout: 30000 });
  await page.evaluate(async () => { await OPS.ChatData.loadRooms(); await OPS.ChatData.loadDict(); });
  return { page, log };
}
(async () => {
  const b = await chromium.launch({ proxy: PROXY ? { server: PROXY, bypass: "127.0.0.1,localhost" } : undefined, args: ["--ignore-certificate-errors"] });
  const P = {}; for (const id of new Set(Object.values(who))) { P[id] = await login(b, id); console.log("로그인", id); }
  const out = fs.createWriteStream(LOG, { flags: "a" });
  const S = { sent: 0, media: 0, err: 0, made: {}, joined: 0, ms: [] };
  let prevAt = null;
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    if (prevAt && opt.scale) await wait(Math.min(60000, (Date.parse(x.at) - Date.parse(prevAt)) / +opt.scale)); else await wait(+(opt.gap || 250));
    prevAt = x.at;
    if (x.media || !x.body) { S.media++; out.write(JSON.stringify({ i, at: x.at, media: x.media || "empty" }) + "\n"); continue; }
    const t0 = Date.now();
    const r = await P[who[x.who]].page.evaluate(async ([body, key]) => {
      try { const o = await OPS.ChatData.send(body, { key });
        const made = o.made ? (Array.isArray(o.made) ? o.made.map(m => m.col + (m.joined ? "+" : "")) : [o.made.col + (o.made.joined ? "+" : "") + (o.made.done ? "!" : "")]) : [];
        return { id: o.id, dup: o.dup, kind: o.parse && o.parse.kind, need: o.parse && o.parse.need || "", n: o.parse && o.parse.list ? o.parse.list.length : 1, made, clean: !!o.clean, err: o.err || "" };
      } catch (e) { return { fail: String(e.message || e).slice(0, 160) }; }
    }, [x.body, "r364-" + x.at.replace(/[^0-9A-Za-z]/g, "") + "-" + i]);
    const ms = Date.now() - t0; S.ms.push(ms);
    if (r.fail) S.err++; else { S.sent++; (r.made || []).forEach(m => { S.made[m] = (S.made[m] || 0) + 1; }); }
    out.write(JSON.stringify(Object.assign({ i, at: x.at, dept: x.dept, ms, rule0: x.rule }, r)) + "\n");
    if (i % 50 === 0) console.log(i, "/", L.length, JSON.stringify({ sent: S.sent, err: S.err, made: S.made }));
  }
  const s = S.ms.slice().sort((a, b) => a - b), q = p => s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null;
  console.log(JSON.stringify({ day: opt.day, n: L.length, sent: S.sent, media: S.media, err: S.err, made: S.made, ms50: q(0.5), ms90: q(0.9), ms99: q(0.99), max: s[s.length - 1] }));
  for (const k in P) { const lg = P[k].log; if (lg.length) console.log("pageerror", k, lg.slice(0, 5)); }
  out.end(); await b.close();
})();
