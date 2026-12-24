// 커맨드 센터 새 배치(정면 도면 + 입체, 2026-12-24 대표 지시) — 꺼 두면 지금 화면과 같고, OWNER만 켤 수 있고, 켜도 방 · 글자 · 단추가 빠지지 않는지
//   HERO_SHOT = 그림을 둘 폴더(없으면 안 찍음)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 400)}`); };
const SHOT = process.env.HERO_SHOT || '', D = '2026-12-02';
async function boot(b, { owner = true, w = 1440, h = 900, time = '10:00', bld = '', mobile = false, day = false } = {}) {
  const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T' + time + ':00+09:00', bmode: '', mobile }); if (!mobile) await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { const k = 'opsFrame:v1:property', d = JSON.parse(localStorage.getItem(k)), R = d.main.rooms, add = (b, f, L) => L.forEach(n => { const no = f + String(n).padStart(2, '0'); R[b + '-' + no] = R[b + '-' + no] || { b, no, dong: '', building: b === 'main' ? '본관' : '신관', type: '' }; }); add('annex', '12', Array.from({ length: 24 }, (_, i) => i + 1).filter(n => ![13, 17, 18].includes(n))); add('main', '7', [12, 14, 15, 17, 18]); localStorage.setItem(k, JSON.stringify(d)); }); await page.reload(); await page.waitForTimeout(700);   // 한 층이 거의 찬 모양(신관 21실 + 타 운영사 3)
  await page.evaluate(([owner, bld]) => {
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', head: false, lead: false, dept: 'FO', role: 'staff', allowed: ['FO'], owner }); localStorage.setItem('opsFrameUi:ccmode', 'map'); if (bld) localStorage.setItem('opsFrameUi:ccB', bld);
    const msg = (id, m, x) => Object.assign({ id, at: '2026-12-02T00:' + m + ':00Z', uid: 'u-1', name: '시험프론트', dept: 'FO', kind: 'user', body: '', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }, x);
    const rows = [msg(12, '10', { body: '1713 생수 3병 부탁해요', rooms: ['main-1713'] }), msg(14, '20', { body: '1405 뭔가 이상해요', rooms: ['annex-1405'], bld: 'annex' })];
    const data = t => t === 'chat_msgs' ? rows.slice().reverse() : t === 'chat_reads' ? [{ last_id: 0 }] : t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    OPS.SB = { from: q, rpc: async (fn, a) => fn === 'chat_read' ? { data: a.p_last, error: null } : { data: null, error: { code: 'x', message: 'no' } }, channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} };
  }, [owner, bld]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) { for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/' + f }); for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f }); }
  await page.addStyleTag({ content: '#conn{display:none!important}' });
  await page.evaluate(() => { const w = document.createElement('span'); w.id = 'loginWho'; w.hidden = true; document.querySelector('.me').appendChild(w); });
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/header.js' }); await page.evaluate(() => window.OPS_HEADER.mount());
  if (day) await page.evaluate(() => { if (document.documentElement.dataset.theme !== 'light') document.getElementById('themeBtn').click(); });
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(500); await shut(page);
  await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(400); await shut(page);
  await page.evaluate(() => { const x = document.querySelector('[data-ccmode="map"]'); if (x) x.click(); scrollTo(0, 0); }); await page.waitForTimeout(400);
  return { ctx, page, log };
}
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const task = (page, L) => page.evaluate(async L => { const hk = { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }; window.__guardRole = 'HK'; for (const [room, building, priority] of L) await OPS.Core.createTask({ kind: 'etc', title: '시험 업무', room, building, toDept: 'FM', priority }, hk); window.__guardRole = ''; }, L).then(() => page.waitForTimeout(700));
const on = async page => { await page.locator('[data-herob]').click(); await page.waitForTimeout(500); };
const floor = async (page, k) => { await page.evaluate(k => document.querySelector(`.hero [data-ccfloor="${k}"]`).click(), k); await page.waitForTimeout(400); };
const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}.png` }); };
// 지금 층의 모양 재기: 방 · 글자 · 겹침 · 대비 · 누르는 칸
const look = page => page.evaluate(() => {
  const V = c => { const m = c.match(/[\d.]+/g).map(Number); return /^color/.test(c) ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); }, L = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, K = (x, y) => (Math.max(L(x), L(y)) + .05) / (Math.min(L(x), L(y)) + .05);
  const cells = [...document.querySelectorAll('.hero button.hr')], bad = [], low = [], tap = [], cut = [], small = [];
  cells.forEach(e => { const no = e.querySelector('.fpn').textContent, t = e.querySelector('.hr-t'), q = t.getBoundingClientRect(), f = e.querySelector('.hr-f').getBoundingClientRect();
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.querySelector('.hrl').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || hit.closest('[data-room]') !== e) bad.push(no + '→' + (hit ? hit.className.baseVal || hit.className : '없음'));
    if (q.width < 44 || q.height + f.height < 44) tap.push(no + ' ' + Math.round(q.width) + 'x' + Math.round(q.height + f.height));
    const g = V(getComputedStyle(t).fill), g2 = [g.map(v => v + (255 - v) * .12), g.map(v => v * .86)];
    e.querySelectorAll('.fpn,.fpw2,.fpnm').forEach(x => { if (!x.offsetParent) return; const s = getComputedStyle(x), k = Math.min(...g2.map(y => K(V(s.color), y))); if (k < 4.5) low.push(no + ' ' + x.className + ' ' + k.toFixed(1)); if (parseFloat(s.fontSize) < 12) small.push(no); if (!x.classList.contains('fpnm') && x.scrollWidth > x.clientWidth + 1) cut.push(no + ' ' + x.textContent); });
    if (r.top < q.top - 1 || r.bottom > q.bottom + 1) cut.push(no + ' 위아래'); });
  return { n: cells.length, bad, low, tap, cut, small, over: document.documentElement.scrollWidth - innerWidth, vover: Math.round(document.querySelector('.hrfoot').getBoundingClientRect().bottom - innerHeight) };
});
(async () => {
  const b = await chromium.launch();
  { // ① OWNER가 아니면 단추가 없고 지금 화면 그대로
    const { page, ctx } = await boot(b, { owner: false }); const r = await page.evaluate(() => { localStorage.setItem('opsFrameUi:hero', '1'); const t = document.querySelector('[data-ccmode="map"]'); t.click(); return { btn: !!document.querySelector('[data-herob]'), hero: !!document.querySelector('.hero'), body: document.body.classList.contains('heroon'), old: document.querySelectorAll('#view .fpgeo').length, bg: getComputedStyle(document.body).getPropertyValue('--bg') }; });
    rec('① OWNER가 아닌 계정: [새 배치] 없음 · 기기에 켠 값이 있어도 지금 화면 그대로', !r.btn && !r.hero && !r.body && r.old > 5, JSON.stringify(r));
    const off = await page.evaluate(() => { OPS.Auth.owner = true; OPS.Hero.MODE = 'off'; document.querySelector('[data-ccmode="map"]').click(); const a = document.getElementById('ccWrap').innerHTML; const h = OPS.Hero; OPS.Hero = undefined; document.querySelector('[data-ccmode="map"]').click(); const z = document.getElementById('ccWrap').innerHTML; OPS.Hero = h; return { same: a === z, btn: /herob/.test(a) }; });
    rec('② MODE "off": OWNER도 못 켬 · 화면이 새 파일이 없을 때와 글자 하나까지 같음', off.same && !off.btn, JSON.stringify(off)); await ctx.close(); }
  { // ③ 켜고 끄기 · 바뀐 칸만 다시 그림
    const { page, ctx, log } = await boot(b, {}); const before = await page.evaluate(() => document.getElementById('view').innerHTML.length); await shot(page, 'before'); await on(page);
    await task(page, [['704', 'main', '긴급'], ['706', 'main', '보통'], ['1204', 'annex', '긴급']]); await floor(page, 'main|7'); const r = await look(page); await shot(page, 'main');
    rec('③ 본관 7층: 우리 방이 모두 있음 · 번호를 누르면 그 방 · 글자 잘림 없음 · 12px 이상 · 대비 4.5 · 옆 넘침 0 · 한 화면', r.n >= 15 && !r.bad.length && !r.cut.length && !r.small.length && !r.low.length && r.over <= 0 && r.vover <= 0, JSON.stringify(r)); const bgc = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); rec('③-2 다크 바탕 = 검정과 회색의 중간', bgc === 'rgb(23, 24, 26)', bgc); rec('④ 누르는 칸 44px 이상', !r.tap.length, r.tap.join(' / '));
    const k = await page.evaluate(() => { const t = no => { const e = [...document.querySelectorAll('.hero .hr')].find(x => x.querySelector('.fpn').textContent === no), a = e.querySelector('.hr-f').getBoundingClientRect(); return { h: a.height, c: e.className }; }; return { hot: t('704'), job: t('706'), chip: document.querySelectorAll('.hrhead em.hot').length }; });
    rec('⑤ 긴급 방이 가장 높음 · 긴급 있는 동 · 층 단추에 표시(다른 동도)', /v-hot/.test(k.hot.c) && /v-job/.test(k.job.c) && k.hot.h > k.job.h && k.chip >= 3, JSON.stringify(k));
    await page.evaluate(() => { document.querySelectorAll('.hero .hr,.hero .hrbg').forEach(e => { e.__keep = 1; }); const e = document.querySelector('.hero button.hr'); e.focus(); window.__f = e.dataset.hk; });
    await task(page, [['712', 'main', '보통']]); const d = await page.evaluate(() => ({ fresh: [...document.querySelectorAll('.hero .hr')].filter(e => !e.__keep).map(e => e.querySelector('.fpn').textContent), bg: !!document.querySelector('.hrbg').__keep, foc: document.activeElement && document.activeElement.dataset.hk === window.__f }));
    rec('⑥ 방 하나가 바뀌면 그 칸만 다시 그림(벽 · 바닥 · 다른 방은 그대로) · 키보드 위치 유지', d.fresh.join() === '712' && d.bg && d.foc, JSON.stringify(d));
    await page.evaluate(() => [...document.querySelectorAll('.hero .hr')].find(e => e.querySelector('.fpn').textContent === '704').querySelector('.hr-t').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await page.waitForTimeout(400);
    rec('⑦ 방을 누르면 지금과 같은 객실 창', await page.evaluate(() => document.getElementById('dlg').open && /704/.test(document.getElementById('dlg').innerText)), ''); await shut(page);
    const keep = await page.evaluate(() => { document.querySelector('[data-ccmode="map"]').click(); return document.querySelector('.hrhead h2').innerText.replace(/\s+/g, ' '); }); rec('⑧ 다시 그려도 보던 층 그대로', /본관 7/.test(keep), keep);
    const must = await page.evaluate(() => ['#openbar', '[data-ccmode="chat"]', '[data-ccmode="both"]', '[data-ccfull]', '.cckpi .kp', '#themeBtn'].filter(q => !document.querySelector(q))); rec('⑨ 띠 · 보기 전환 · 전체 화면 · 숫자 칸 · 모드 단추가 그대로 있음', !must.length, must.join());
    await page.keyboard.press('F1'); await page.waitForTimeout(500); const f1 = await look(page); await shot(page, 'full'); rec('⑩ F1 전체 화면에서도 도면이 새 크기로 · 넘침 0', f1.n === r.n && !f1.bad.length && f1.over <= 0 && await page.evaluate(() => document.body.classList.contains('cc-full')), JSON.stringify(f1)); await page.keyboard.press('F1'); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('[data-ccmode="both"]').click()); await page.waitForTimeout(500); const bo = await look(page); await shot(page, 'both'); rec('⑪ 「같이」: 채팅 옆 도면 · 채팅 입력 칸이 보임', bo.n === r.n && !bo.bad.length && !bo.cut.length && bo.over <= 0 && await page.evaluate(() => { const t = document.querySelector('#ccChat textarea'); return !!t && t.getBoundingClientRect().bottom <= innerHeight; }), JSON.stringify(bo));
    await page.evaluate(() => document.querySelector('[data-ccmode="map"]').click()); await page.locator('[data-herob]').click(); await page.waitForTimeout(400); const z = await page.evaluate(() => ({ h: !!document.querySelector('.hero'), b: document.body.classList.contains('heroon'), n: document.querySelectorAll('#view .fpgeo').length })); rec('⑫ 끄면 지금 화면으로 돌아옴', !z.h && !z.b && z.n > 5, JSON.stringify(z) + ' ' + before);
    const err = log.filter(x => /pageerror|error:/.test(x) && !/net::|Failed to load/.test(x)); rec('⑬ 화면 오류 없음', !err.length, err.join(' | ')); await ctx.close(); }
  for (const [w, h, bld, day] of [[1280, 800, 'annex', false], [1920, 1080, 'annex', false], [1440, 900, 'annex', true], [1280, 800, 'main', true], [1920, 1080, 'main', false]]) { // ⑭ 폭 · 신관 24칸 · 주간 · 퇴실 많은 아침 · 긴급 3건
    const { page, ctx } = await boot(b, { w, h, bld, time: '08:40', day }); await on(page); const an = bld === 'annex'; await task(page, an ? [['1204', 'annex', '긴급'], ['1205', 'annex', '긴급'], ['1221', 'annex', '긴급'], ['1216', 'annex', '보통']] : [['702', 'main', '긴급'], ['704', 'main', '긴급'], ['709', 'main', '긴급']]); await floor(page, an ? 'annex|12' : 'main|7'); const r = await look(page); await shot(page, `${bld}-${w}${day ? '-day' : ''}`);
    rec(`⑭ ${an ? '신관 12층' : '본관 7층'} · ${w}${day ? ' · 주간' : ''} · 아침 · 긴급 3건: 번호 누르기 · 잘림 · 글자 · 대비 · 넘침 · 누르는 칸`, r.n >= (an ? 21 : 15) && !r.bad.length && !r.cut.length && !r.small.length && !r.low.length && !r.tap.length && r.over <= 0 && r.vover <= 0, JSON.stringify(r)); await ctx.close(); }
  { const { page, ctx } = await boot(b, { mobile: true }); const r = await page.evaluate(() => ({ b: !!document.querySelector('[data-herob]'), h: document.body.classList.contains('heroon') })); rec('⑮ 휴대폰은 지금 화면 그대로(새 배치는 다음 PR)', !r.b && !r.h, JSON.stringify(r)); await ctx.close(); }
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
