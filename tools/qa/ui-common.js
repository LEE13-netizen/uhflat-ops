// qa:skip 공용 함수 모음(시험이 아님) — 다른 ui 시험이 require로 씀
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.env.S, URL = 'http://127.0.0.1:8765/local.html';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const localLibs = ctx => ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/(xlsx|jszip)\//, route => {
  const f = /\/xlsx\//.test(route.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js';
  return fs.existsSync(f) ? route.fulfill({ path: f, contentType: 'application/javascript' }) : route.continue();
});
async function open(browser, { role = 'fo', mobile = false, time = '2026-12-02T08:00:00+09:00', keep } = {}) {
  const ctx = keep || await browser.newContext(mobile ? { ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  if (!keep) await ctx.addInitScript(s => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); } catch (e) {} try { if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, seed);
  // 엑셀 읽기 도구(xlsx·jszip)는 점검 폴더에 내려받아 둔 파일로 대신 준다 → 외부 주소(cdnjs)가 막힌 환경에서도 월 매출·엑셀 시험이 돈다. 운영 코드는 그대로
  if (!keep) await localLibs(ctx);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(time) });
  const log = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('dialog', d => { log.push('dialog: ' + d.message().slice(0, 120)); d.accept(); });
  await page.goto(URL + '#' + role);
  await page.waitForTimeout(600);
  const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role];
  const pick = page.locator('#lock button:visible', { hasText: NAME }).first();
  if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
  return { ctx, page, log };
}
async function visibleControls(page) {
  return page.evaluate(() => [...document.querySelectorAll('button, a, [role=tab], select, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; }).map(e => (e.id ? '#' + e.id + ' ' : '') + (e.dataset.tab ? '[tab=' + e.dataset.tab + '] ' : '') + (e.textContent || e.placeholder || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 28)));
}
async function go(page, tab) {   // 사람처럼: 메뉴 → 항목 (두 번 누름)
  if (!(await page.locator('#side.open, .side.open, aside.open').count())) { const m = page.locator('#menuBtn'); if (await m.isVisible()) { await m.click(); await page.waitForTimeout(450); } }
  const t = page.locator('[data-tab="' + tab + '"]').filter({ visible: true }).first();
  if (!(await t.count())) return false;
  await t.click({ timeout: 4000 }).catch(async () => { await page.evaluate(x => document.querySelector('[data-tab="' + x + '"]').click(), tab); });
  await page.waitForTimeout(450); return true;
}
// 시간 고르기(2026-12-02~): 브라우저 시간 칸 대신 "시"·"분" 두 칸(2026-12-05부터 그 앞에 숫자 칸 — typeTime). wrap = .tpkw 묶음 또는 원래 입력칸 id
async function setTime(page, wrap, v) {
  const w = typeof wrap === 'string' ? page.locator('#' + wrap + ' + .tpkw') : wrap;
  const [h, m] = v.split(':'); await w.locator('.tpkh').selectOption(h); await w.locator('.tpkm').selectOption(m);
}
// 숫자로 바로 치기(2026-12-05~): 시간 칸 앞의 숫자 칸에 "1430"처럼 친다. id = 원래 입력칸 id(숫자 칸은 id + "-t"). blur = 칸을 떠남(다 쳤다)
async function typeTime(page, id, text, blur = true) {
  const t = page.locator('[id="' + id + '-t"]');
  await t.click(); await t.fill(''); await t.pressSequentially(text, { delay: 15 });
  if (blur) { await t.evaluate(e => e.blur()); await page.waitForTimeout(120); }
}
// 2026-12-07 재실 안내 발송: "오늘 재실 방에 안내를 모두 보낸 상태"로 만든다(프론트가 방마다 [안내 보냄]을 누른 것과 같은 저장).
//   근무 끝 · 남은 일 시험처럼 "프론트의 남은 내 일이 0"이어야 하는 시험이 먼저 부른다. 저장 뒤 화면을 다시 불러온다.
async function noteAllSent(page, D = '2026-12-02') {
  const n = await page.evaluate(async D => { const S = window.OPS.Svc, St = window.OPS.Store, d = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, w = { role: 'FO', name: '김야간', uid: 'u-n' };
    const g = window.__guardRole; window.__guardRole = 'FO'; let n = 0;
    for (const id of Object.keys(d)) { const stay = d[id].stay || ''; if (!stay || /퇴실/.test(stay)) continue; const cur = (await St.get('roomSvc', D + '__' + id)) || null; if (cur && cur.sent) continue; await S.send(D, id, cur, w, '문자'); n++; }
    window.__guardRole = g; return n; }, D);
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  return n;
}
module.exports = { open, S, chromium, visibleControls, go, setTime, typeTime, localLibs, noteAllSent };
