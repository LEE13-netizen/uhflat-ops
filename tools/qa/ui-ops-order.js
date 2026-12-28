// 운영판 순서(2026-12-28 대표 지시): 커맨드 센터가 있으면 「운영판」 = 청소표 → 운영 요약. 배치도는 커맨드 센터에 있으므로 메뉴 · 전환 줄에서만 뺀다
//   ① 왼쪽 메뉴 [운영판] 1번 = 청소표 · 전환 줄 [청소표 | 운영 요약] · 서랍 메뉴에 배치도 없음
//   ② 숫자 칸으로 들어가는 배치도(거르기)는 그대로 열리고, 그동안만 전환 줄 끝에 「배치도」 · 새로고침 · 뒤로가기도 맞음
//   ③ 커맨드 센터가 없으면(0074 전 · 채팅 꺼짐) 전처럼 배치도가 첫 보기 — 도중에 꺼져도 길이 다시 생김
//   ④ 부서마다(프론트 · 키핑 · 시설 · 관리) 메뉴에 배치도 없음 · 휴대폰 가로 넘침 0 · 화면 오류 0
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const chat = (page, on) => page.evaluate(on => { OPS.Chat = on ? Object.assign(OPS.Chat || {}, { state: () => ({ on: true }) }) : null; dispatchEvent(new Event('ops-chat-on')); }, on);
async function boot(b, role, auth, mobile) {
  const { ctx, page, log } = await open(b, { role, mobile });
  await page.evaluate(auth => { OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', deptName: '', homeB: '', allowed: [auth.dept || 'FO'] }, auth); }, auth); await chat(page, true); await page.waitForTimeout(700);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return { ctx, page, log };
}
const sw = page => page.evaluate(() => [...document.querySelectorAll('#view .viewsw[aria-label="운영판 보기"] button')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join('|'));
const tab = async (page, t) => { await page.evaluate(t => document.querySelector(`#view [data-tab="${t}"], #tabs [data-tab="${t}"]`).click(), t); await page.waitForTimeout(450); };
const menu = page => page.evaluate(() => [...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab).join());
const errs = log => log.filter(x => /pageerror/.test(x));
(async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page, log } = await boot(b, 'fo', { dept: 'FO', head: true });
      const t = await page.evaluate(() => { const e = [...document.querySelectorAll('#rail .rm')].find(x => x.textContent.includes('운영판')); e.click(); return e.dataset.tab; }); await page.waitForTimeout(500);   // 아래 ①② = 실제 누름(뒤로가기 기록은 사람이 누른 것만 남음 — ui-back)
      rec('① [운영판] 1번 = 청소표', t === 'svc' && await sw(page) === '청소표*|운영 요약', t + ' · ' + await sw(page));
      const m = await menu(page), cur = await page.evaluate(() => (document.querySelector('#rail .rm[aria-current=true]') || {}).textContent); rec('① 메뉴에 배치도 없음 · 청소표 있음 · 왼쪽 메뉴는 운영판이 켜짐', !/board/.test(m) && /svc/.test(m) && /운영판/.test(cur), m + ' · ' + cur);
      await page.click('#view .viewsw [data-tab="ctl"]'); await page.waitForTimeout(450); rec('① 두 번째 = 운영 요약', await sw(page) === '청소표|운영 요약*', await sw(page));
      const G = page.locator('.ctl [data-gotab="board"]:not([disabled])').filter({ visible: true }).first(), g = await G.count() === 1; if (g) await G.click(); await page.waitForTimeout(500);
      const rooms = await page.evaluate(() => document.querySelectorAll('#view .bfline, #view .bsec, #view .fpc, #view [data-room]').length), cur2 = await page.evaluate(() => (document.querySelector('#rail .rm[aria-current=true]') || {}).textContent);
      rec('② 숫자 칸 → 배치도(거르기) 그대로 · 지금 자리 표시', g && await sw(page) === '청소표|운영 요약|배치도*' && rooms > 0 && /운영판/.test(cur2), await sw(page) + ' · 배치도 칸 ' + rooms);
      await page.goBack(); await page.waitForTimeout(500); rec('② 뒤로가기 = 운영 요약 · 배치도 칸은 사라짐', await sw(page) === '청소표|운영 요약*', await sw(page));
      await tab(page, 'svc'); await chat(page, false); await page.waitForTimeout(500);
      rec('③ 커맨드 센터가 꺼지면 배치도가 다시 맨 앞', await sw(page) === '배치도|청소표*|운영 요약' && /board/.test(await menu(page)), await sw(page));
      await tab(page, 'board'); rec('③ 예비 배치도가 열림', await sw(page) === '배치도*|청소표|운영 요약', await sw(page));
      rec('화면 오류 없음', !errs(log).length, errs(log).slice(0, 2).join(' / ') || '0건'); await ctx.close(); }
    for (const [nm, role, auth] of [['키핑 부서장', 'hk', { dept: 'HK', head: true, homeB: 'main' }], ['시설', 'fm', { dept: 'FM', head: true }], ['관리', 'mg', { dept: 'MG', owner: true, allowed: ['FO', 'HK', 'FM', 'MG'] }]]) { const { ctx, page, log } = await boot(b, role, auth); const m = await menu(page);
      rec(`④ ${nm}: 메뉴에 배치도 없음 · 청소표 있음`, !/board/.test(m) && /svc/.test(m) && !errs(log).length, m); await ctx.close(); }
    { const { ctx, page, log } = await boot(b, 'fo', { dept: 'FO', head: true }, true); await tab(page, 'svc'); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      rec('④ 휴대폰: 청소표 먼저 · 가로 넘침 0', o <= 0 && /^청소표\*/.test(await sw(page)) && !errs(log).length, o + 'px · ' + await sw(page)); await ctx.close(); }
  } catch (e) { console.log('[ERROR] ' + (e.stack || e.message).slice(0, 600)); R.push(false); }
  await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
})();
