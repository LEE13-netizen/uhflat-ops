// qa:skip 공용 함수 모음(시험이 아님) — 다른 ui 시험이 require로 씀
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.env.S, URL = 'http://127.0.0.1:'+(process.env.PT||'8765')+'/local.html';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const localLibs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|jszip)@/, route => {
  const f = /\/xlsx@/.test(route.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js';
  return fs.existsSync(f) ? route.fulfill({ path: f, contentType: 'application/javascript' }) : route.continue();
});
async function open(browser, { role = 'fo', mobile = false, time = '2026-12-02T08:00:00+09:00', keep, bmode = 'grid' } = {}) {   // bmode: 2026-12-17 현황판 기본이 배치도로 바뀜 — 예전 시험들은 [블록] 보기로 고정, 배치도 시험은 bmode: '' (기본 그대로)
  const ctx = keep || await browser.newContext(mobile ? { ...devices['iPhone 13'], viewport:{width:390,height:844}, deviceScaleFactor:2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor:2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  if (!keep) await ctx.addInitScript(([s, bm]) => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (bm && !localStorage.getItem('opsFrameUi:bmode')) localStorage.setItem('opsFrameUi:bmode', bm); } catch (e) {} try { if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, bmode]);
  // 엑셀 읽기 도구(xlsx·jszip)는 점검 폴더에 내려받아 둔 파일로 대신 준다 → 외부 주소(cdnjs)가 막힌 환경에서도 월 매출·엑셀 시험이 돈다. 운영 코드는 그대로
  if (!process.env.NEW) await ctx.addInitScript(() => { try { localStorage.setItem("opsFrameUi:heroOld", "1"); } catch (e) {} });
  if (!keep) await localLibs(ctx);
  const page = await ctx.newPage();
  { const sh = page.screenshot.bind(page); page.screenshot = async o => { await page.evaluate(() => { const en = (localStorage.getItem('opsFrameUi:lang') || '').includes('en'); const c = document.querySelector('.rsv[data-k="chk"]'); if (c) { c.dataset.k = 'ok'; const r = c.querySelector('.rst'); if (r) r.innerHTML = en ? '10m<span class="rsx"> ago</span>' : '10분<span class="rsx"> 전</span>'; } const f = document.querySelector('.fsresv'); if (f) { if (f.dataset.k === 'chk') { f.dataset.k = 'ok'; f.textContent = en ? 'Bookings 10m ago' : '예약표 10분 전'; } const p = f.parentElement; [...p.childNodes].forEach(n => { if (n !== f) n.textContent = ''; }); } }).catch(() => {}); return sh(o); }; }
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
  if (!(await page.locator('#side.open, .side.open, aside.open').count())) { const m = page.locator('#menuBtn, #rail .rmenu').filter({ visible: true }).first(); if (await m.count()) { await m.click(); await page.waitForTimeout(450); }   /* 2026-12-19 결정 367: PC(1100px 이상)는 왼쪽 메뉴 줄 [전체 메뉴] = 같은 서랍 */ }
  const t = page.locator('[data-tab="' + tab + '"]').filter({ visible: true }).first();
  if (!(await t.count())) {   // 2026-12-18 결정 311: 설정은 메뉴가 아니라 「내 계정 → 설정」 단추(.wgo)로 — 접힌 계정 묶음 안이라 보이지 않을 수 있어 바로 누름
    if (tab !== 'settings') return false;
    const ok = await page.evaluate(() => { const e = document.querySelector('.wgo[data-tab="settings"]'); if (e) e.click(); return !!e; });
    if (ok) await page.waitForTimeout(450); return ok;
  }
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
// 2026-12-09 「재실 청소 요청」 목록을 없앤 뒤(대표 지시): 재실 요청 입력 칸은 방 창 안에 있다.
//   사람처럼: 청소 · 재실 → (표에 그 방이 없으면 요약의 [재실] 숫자를 눌러 재실 방으로 거름) → 표의 호수 → 방 창의 [청소 요청 입력하기 / 요청 고치기]
async function openStayReq(page, id) {
  if (await page.locator(`#dlg[open] [id="rf-${id}"]`).count()) return true;
  const W = () => page.waitForTimeout(300);
  await page.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open && !d.querySelector(`[data-stepreq="${CSS.escape(id)}"]`)) d.close(); if (!document.getElementById('ctCard')) { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); } }, id); await W();
  await page.evaluate(id => { const c = document.querySelector(`[data-svcb="${CSS.escape(id.split('-')[0])}"]`); if (c && c.getAttribute('aria-pressed') !== 'true') c.click(); }, id); await W();
  if (!(await page.evaluate(id => !!(document.getElementById('dlg').open || document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"]`)), id))) { await page.evaluate(() => { const g = document.querySelector('[data-svgo="stay"]'); if (g) g.click(); }); await W(); }
  await page.evaluate(id => { const d = document.getElementById('dlg'); if (d.open) return; const r = document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctroom`); if (r) r.click(); }, id); await W();
  await page.evaluate(id => { const b = document.querySelector(`#dlg[open] [data-stepreq="${CSS.escape(id)}"]`); if (b) b.click(); }, id); await page.waitForTimeout(400);
  return !!(await page.locator(`#dlg[open] [id="rf-${id}"]`).count());
}
// 요약 숫자(data-svgo: stay · sNo · sReq · sX · sDone · sRule · force · ack)로 청소표를 거른 뒤 보이는 줄의 방 id · 줄 글자 (자동 요청이면 끝에 "자동: 출처") · lab(호수 읽기 이름 — 비판매 객실은 " · 사유"가 붙음)
async function ctRowsBy(page, key) {
  await page.evaluate(k => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const g = document.querySelector(`[data-svgo="${k}"]`); if (g && !g.disabled) g.click(); }, key); await page.waitForTimeout(400);
  return page.evaluate(k => { const on = (document.querySelector('#ctCard [data-ctf][aria-pressed="true"]') || {}).dataset; if (!on || on.ctf !== k) return [];
    return [...document.querySelectorAll('#ctCard tr[data-ctrow]')].map(r => { const id = r.dataset.ctrow, sub = document.querySelector(`#ctCard tr[data-ctsub="${CSS.escape(id)}"]`);
      const rb = r.querySelector('.ctroom'); return { id, lab: rb ? rb.getAttribute('aria-label') || '' : '', no: ((rb || {}).textContent || '').replace(/\D/g, ''), t: (r.textContent + ' ' + (sub ? sub.textContent : '') + ' ' + ((r.querySelector('.ctreq[data-auto]') || {}).title || '')).replace(/\s+/g, ' ').trim(), kd: [...r.querySelectorAll('.kd')].map(e => e.className).join(' ') }; }); }, key);
}
module.exports = { seed, open, S, chromium, visibleControls, go, setTime, typeTime, localLibs, noteAllSent, openStayReq, ctRowsBy };
