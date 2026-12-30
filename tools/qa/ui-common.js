// qa:skip 공용 함수 모음(시험이 아님) — 다른 ui 시험이 require로 씀
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.env.S, URL = 'http://127.0.0.1:8765/local.html';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const localLibs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|jszip)@/, route => {
  const f = /\/xlsx@/.test(route.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js';
  return fs.existsSync(f) ? route.fulfill({ path: f, contentType: 'application/javascript' }) : route.continue();
});
async function open(browser, { role = 'fo', mobile = false, time = '2026-12-02T08:00:00+09:00', keep, bmode = 'grid', old = false, naOld = false, realTap = false, left = false } = {}) {   // left: 어제 청소를 못 끝낸 방이 있는 자료(seed-left.json, 621)
    // old: 커맨드 센터를 [기존 배치]로 고른 기기(2026-12-27 541 — 기본은 새 배치)
    // bmode: 2026-12-17 현황판 기본이 배치도로 바뀜 — 예전 시험들은 [블록] 보기로 고정, 배치도 시험은 bmode: '' (기본 그대로)
  const ctx = keep || await browser.newContext(mobile ? { ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  if (!keep) await ctx.addInitScript(([s, bm]) => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (bm && !localStorage.getItem('opsFrameUi:bmode')) localStorage.setItem('opsFrameUi:bmode', bm); } catch (e) {} try { if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [left ? JSON.parse(fs.readFileSync(S + '/data/seed-left.json', 'utf8')) : seed, bmode]);
  // 2026-12-29 604: 단순 화면은 방금 누른 자리를 1초 동안 막는다(연타 · 화면이 바뀐 자리). 시험은 사람보다 빨리 누르므로 여기서는 키보드 누름(detail 0)처럼 보내 그 막기를 지나간다 — 막기 자체는 ui-fsundo(realTap)가 본다
  if (!keep && !realTap) await ctx.addInitScript(() => addEventListener('click', e => { try { Object.defineProperty(e, 'detail', { value: 0 }); } catch (x) {} }, true));
  if (!keep && naOld) await ctx.addInitScript(() => { window.OPS_NA_OLD = true; });   // 2026-12-27 대표 지시 537: 화면에서 뺀 나이트 오딧 길(파일 올리기 · 마감 · 예약 오류 적기)의 코드는 남아 있어 켜고 점검
  // 엑셀 읽기 도구(xlsx·jszip)는 점검 폴더에 내려받아 둔 파일로 대신 준다 → 외부 주소(cdnjs)가 막힌 환경에서도 월 매출·엑셀 시험이 돈다. 운영 코드는 그대로
  if (!keep) await localLibs(ctx);
  if (!keep && old) await ctx.addInitScript(() => { try { if (localStorage.getItem('opsFrameUi:heroOld') === null) localStorage.setItem('opsFrameUi:heroOld', '1'); } catch (e) {} });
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
  if (tab === 'board' && !(await page.locator('#tabs [data-tab="board"], #view [data-tab="board"]').count())) { await page.evaluate(() => window.__qaBoard()); await page.waitForTimeout(450); return true; }   // 2026-12-28: 커맨드 센터가 있으면 메뉴에 배치도가 없다 → 서랍을 열지 않고 바로(guard-shim.js)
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
// 예약표 올리기(2026-12-28): 파일을 넣고 결과 글(#rMsg)이 나올 때까지 기다린다. "오늘 객실 상태가 크게 바뀝니다" 확인 창(ERR-029)은 언제 뜨든 같은 고리에서 보고 [올리기]를 누른다.
//   예전에는 시험마다 창을 2.5초만 기다린 뒤 포기해서, 느린 컴퓨터에서 창이 늦게 뜨면 누르지 못하고 "확인을 기다리는 중…"을 결과 글로 받을 수 있었다. 돌려주는 값 = 결과 글(시간 안에 안 끝나면 그때 글)
async function resvUpload(page, files, ms = 20000) {
  await page.setInputFiles('#rFile', files);   // 앱은 파일을 받는 즉시 #rMsg에 "읽는 중"을 적는다 → 그 뒤의 다른 글 = 이번 결과
  const t0 = Date.now(); let msg = '';
  while (Date.now() - t0 < ms) {
    const r = await page.evaluate(() => { const d = document.getElementById('dlg'), g = document.getElementById('rvGo'), m = document.getElementById('rMsg'); if (g && d && d.open) { g.click(); return { ask: 1 }; } return { t: m ? m.textContent : '' }; });
    if (!r.ask) { msg = r.t; if (msg && !/읽는 중|확인을 기다리는 중/.test(msg)) return msg; }
    await page.waitForTimeout(100);
  }
  return msg;
}
module.exports = { open, S, chromium, visibleControls, go, setTime, typeTime, localLibs, noteAllSent, openStayReq, ctRowsBy, resvUpload };
