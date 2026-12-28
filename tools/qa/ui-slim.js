// 첫 화면에 객실이 보이는지 · 겹치던 칸을 뺀 뒤에도 급한 것이 숨지 않는지(2026-12-23 대표 결정 473 = 가 "시험 운영 전에는 빼기만")
//   환경 변수: SLIM_SHOT = 그림을 둘 폴더(없으면 안 찍음)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.SLIM_SHOT || '', D = '2026-12-02';
const FO = { dept: 'FO', role: 'staff', allowed: ['FO'] };
async function boot(b, { role = 'fo', auth = FO, w = 1440, h = 900, busy = true, time = D + 'T10:00:00+09:00', old = false } = {}) {
  const { ctx, page, log } = await open(b, { role, time, bmode: '', old });
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(auth => {
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', owner: false, head: false, lead: false }, auth);
    const msg = (id, m, x) => Object.assign({ id, at: '2026-12-02T00:' + m + ':00Z', uid: 'u-1', name: '시험프론트', dept: 'FO', kind: 'user', body: '', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }, x);
    const rows = [msg(12, '10', { body: '1713 생수 3병 부탁해요', rooms: ['main-1713'], ref_col: 'deliveries', ref_id: 'x1' }), msg(13, '12', { uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1203 청소 시작', rooms: ['main-1203'] }), msg(14, '20', { body: '1405 뭔가 이상해요', rooms: ['annex-1405'], bld: 'annex' })];
    window.__notices = [{ id: 1, unread: true, title: '시험 공지 — 로비 공사', scopeName: '전체' }];
    OPS.Notices = Object.assign({}, OPS.Notices, { state: () => ({ on: true }), list: () => window.__notices, btn: () => '<button type="button" class="btn sm ntcbtn" data-ntcopen="1">공지 <em class="ntcn">1</em></button>', band: () => window.__notices.map(n => ({ id: 'n:' + n.id, notice: true, label: n.title, at: 1, title: n.title })) });
    const data = t => t === 'chat_msgs' ? rows.slice().reverse() : t === 'chat_reads' ? [{ last_id: 0 }] : t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    OPS.SB = { from: q, rpc: async (fn, a) => fn === 'chat_read' ? { data: a.p_last, error: null } : fn === 'chat_need' ? { data: [{ id: 14, why: 'unread' }], error: null } : fn === 'chat_ref_status' ? { data: [{ id: 12, col: 'deliveries', ref: 'x1', state: 'open' }], error: null } : { data: null, error: { code: 'x', message: 'no' } },
      channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} };
  }, auth);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/' + f });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  await page.addStyleTag({ content: '#conn{display:none!important}' });
  await page.evaluate(() => { const w = document.createElement('span'); w.id = 'loginWho'; w.hidden = true; document.querySelector('.me').appendChild(w); });
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/header.js' }); await page.evaluate(() => window.OPS_HEADER.mount());
  if (busy) await page.evaluate(async D => {   // 새 분실물 3 · 다른 부서에서 온 업무 1(긴급)
    const hk = { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }; window.__guardRole = 'HK';
    for (let i = 0; i < 3; i++) await OPS.Desk.addLost({ date: D, b: 'main', building: '본관', no: '120' + (i + 1), roomId: 'main-120' + (i + 1), item: '가짜 물건 ' + (i + 1), place: '린넨실' }, hk);
    await OPS.Core.createTask({ kind: 'etc', title: '시험 확인 부탁', room: '1010', building: '본관', toDept: 'FO', priority: '긴급' }, hk); window.__guardRole = '';
  }, D).catch(e => console.log('[NOTE] 자료 만들기: ' + String(e).slice(0, 200)));
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(500);
  return { ctx, page, log };
}
const goTab = async (page, t) => { await page.evaluate(t => { const d = document.getElementById('dlg'); if (d.open) d.close(); const q = t => document.querySelector(`#tabs [data-tab="${t}"]`) || document.querySelector(`#view [data-tab="${t}"]`); if (t === 'board') window.__qaBoard(); else { let x = q(t); if (!x) { (q('board') || q('svc')).click(); x = q(t); } x.click(); } scrollTo(0, 0); }, t); await page.waitForTimeout(500); };
// 첫 화면(밀지 않고)에 온전히 보이는 객실 칸 · 줄 수와 첫 객실의 자리
const rooms = page => page.evaluate(() => { const c = [...document.querySelectorAll('#view .fpc:not(.other),#view .ctwrap tbody tr[data-ctrow],#view .fpfl>.fph,.hero button.hr,.hero button.hp')].filter(e => e.offsetParent); let n = 0, y = 1e9;
  c.forEach(e => { const r = e.getBoundingClientRect(), b = e.closest('.opsscroll,.ctwrap,.hrscr,.fpw,#view').getBoundingClientRect(); if (r.width < 2) return; y = Math.min(y, r.top); if (r.top >= 0 && r.bottom <= innerHeight + .5 && r.left >= b.left - 1 && r.right <= b.right + 1) n++; });
  return { n, y: Math.round(y), over: document.documentElement.scrollWidth - innerWidth }; });
module.exports = { boot, goTab, rooms };
if (require.main !== module) return;
(async () => {
  const b = await chromium.launch();
  try {
    for (const old of [false, true]) for (const [w, h] of [[1440, 900], [390, 780]]) for (const busy of [true, false]) {   // old = [기존 배치]를 고른 기기(541)
      const { ctx, page, log } = await boot(b, { w, h, busy, old });
      for (const [t, nm] of [['center', '커맨드 센터'], ['board', '배치도'], ['svc', '청소표']]) {
        await goTab(page, t); const m = await rooms(page);
        rec(`${old ? '기존 배치 · ' : ''}프론트 ${w}×${h} ${nm} · 새 분실물 ${busy ? '3 · 다른 부서 1' : '0'}: 첫 화면에 객실이 보임`, (w < 600 && t === 'center' ? true : m.n > 0) && m.over <= 1, JSON.stringify(m));
        if (SHOT) await page.screenshot({ path: `${SHOT}/${w}-${t}-${busy ? 'busy' : 'calm'}${old ? '-old' : ''}.png` });
      }
      rec(`${old ? '기존 배치 · ' : ''}프론트 ${w} 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '0');
      await ctx.close();
    }
    for (const [w, h] of [[1440, 900], [390, 780]]) {   // 띠 칩에서 뺀 「필요 시간당 · 최근 1시간」 = 칩을 누르면 첫 화면 안에 글자로
      const { ctx, page } = await boot(b, { w, h, time: D + 'T12:30:00+09:00' }); await goTab(page, 'board');
      if (await page.locator('[data-obmore][aria-expanded="false"]:not([hidden])').count()) await page.click('[data-obmore]');
      await page.click('#openbar .ob[data-bfset="o-arrnot"]'); await page.waitForTimeout(500);
      const m = await page.evaluate(() => { const e = document.querySelector('.bfline .bfpace'); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, y: Math.round(r.top), in: r.width > 0 && r.top > 0 && r.bottom <= innerHeight && r.right <= innerWidth }; });
      rec(`${w}: 「입실 준비 안 됨」 칩 1번 → 필요 · 실제 속도가 첫 화면에 보임`, !!m && m.in && /필요 시간당 \d+실 · 최근 1시간 \d+실/.test(m.t), JSON.stringify(m));
      if (SHOT) await page.screenshot({ path: `${SHOT}/${w}-pace.png` });
      await ctx.close(); }
    for (const [role, dept, nm] of [['fo', 'FO', '프론트'], ['hk', 'HK', '키핑 부서장'], ['fm', 'FM', '시설 부서장']]) {   // 청소표 화면임을 알리는 글 = 맨 위 눌린 보기(제목 글을 뺀 대신)
      const { ctx, page } = await boot(b, { role, auth: { dept, role: 'staff', head: dept !== 'FO', allowed: [dept], homeB: 'main', hbKnown: true }, w: 390, h: 780, busy: false }); await goTab(page, 'svc');
      const t = await page.evaluate(() => [...document.querySelectorAll('#view .viewsw [aria-pressed="true"],#view h2')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }).map(x => x.textContent.trim()).filter(x => x === '청소표'));
      rec(`${nm} 휴대폰: 지금 화면이 「청소표」임이 첫 화면에 보임`, t.length >= 1, JSON.stringify(t)); await ctx.close(); }
    // 재검수 N1 · N2 · N4 · N5: 급한 것 5종(퇴실 시간 지남 · 재실 안내 · 입실 준비 · 답할 것 · 어제 미완료) + 분실물 10 + 공지 + 다른 부서가 겹쳐도 빨강이 숨지 않음
    for (const [w, h] of [[1440, 900], [1280, 800], [768, 1024], [390, 780], [360, 740]]) {
      const { ctx, page, log } = await boot(b, { w, h, time: D + 'T12:30:00+09:00' });
      await page.evaluate(async D => { const Y = '2026-12-01', R = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), m = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'), hk = { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }; window.__guardRole = 'HK';
        for (let i = 3; i < 10; i++) await OPS.Desk.addLost({ date: D, b: 'main', building: '본관', no: '12' + (10 + i), roomId: 'main-12' + (10 + i), item: '가짜 물건 ' + i, place: '린넨실' }, hk);
        await OPS.Svc.stillIn(D, Object.entries(R[D].rooms).find(([, s]) => /퇴실/.test(s.stay))[0], null, hk);
        for (const [id] of Object.entries(R[Y].rooms).filter(([, s]) => /퇴실/.test(s.stay)).slice(0, 2)) { window.__guardRole = 'FO'; await OPS.Svc.checkout(Y, id, null, { name: '시험직원', uid: 'u-me', role: 'FO' }); } window.__guardRole = ''; }, D).catch(e => console.log('[NOTE] ' + String(e).slice(0, 160)));
      await page.waitForTimeout(500);
      const see = () => page.evaluate(() => { const o = document.getElementById('openbar'), bx = o.querySelector('.obr').getBoundingClientRect(), A = [...o.querySelectorAll('.obr .ob')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
        const T = e => e.textContent.replace(/\s+/g, ' ').trim(), red = e => e.classList.contains('hot'), full = e => { const r = e.getBoundingClientRect(); return r.left >= bx.left - 1 && r.right <= Math.min(bx.right, innerWidth) + 1 && r.top >= 0 && r.bottom <= innerHeight; };
        const all = [...o.querySelectorAll('.obr .ob:not(.more)')], mo = o.querySelector('.ob.more');
        return { on: A.map(T), cut: A.filter(e => !full(e)).map(T), red: all.filter(red).length, redOn: A.filter(e => red(e) && !e.matches('.more')).length, more: mo && A.includes(mo) ? T(mo) : '', moreRed: !!mo && red(mo), firstRed: !!A[0] && red(A[0]), n: all.filter(e => e.hidden).length, h: Math.round(o.getBoundingClientRect().height) }; });
      for (const t of ['center', 'board', 'svc']) { await goTab(page, t); const m = await see();
        rec(`${w} ${t}: 급한 것 ${m.red}종 + 분실물 10 + 공지 — 빨강 먼저 · 잘린 칩 0 · ${w > 600 ? '빨강 모두 보임' : '숨은 빨강이 있으면 [+n]이 빨강'}`, m.red >= 5 && m.firstRed && !m.cut.length && (w > 600 ? m.redOn === m.red : m.redOn >= 1 && (m.redOn === m.red || m.moreRed)) && (m.n ? (m.red === m.redOn ? m.more === '+' + m.n : new RegExp(`^급 ${m.red - m.redOn} · \\+${m.n}$`).test(m.more)) : !m.more), JSON.stringify(m));
        if (SHOT) await page.screenshot({ path: `${SHOT}/n1-${w}-${t}.png` });
        if (m.n && t === 'board') { await page.click('[data-obmore]'); await page.waitForTimeout(150); const o = await see(); rec(`${w} [+n] 한 번 = 전부`, o.n === 0 && !o.cut.length && /접기/.test(o.more), JSON.stringify(o)); await page.click('[data-obmore]'); await page.waitForTimeout(150); } }
      if (w === 1440) for (const old of [false, true]) for (const th of ['light', 'dark']) { await goTab(page, 'center'); await page.evaluate(old => { const e = document.querySelector('[data-herob]'); if (/새 배치/.test(e.textContent) !== old) e.click(); }, old); await page.waitForTimeout(300); // 배지 · 고른 층 칩 글자 대비
        const c = await page.evaluate(th => { document.documentElement.style.colorScheme = th; const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), px = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }, L = c => px(c).slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
          const mk = (host, cls, tag) => { const e = document.createElement(tag); e.className = cls; e.textContent = '2'; host.appendChild(e); return e; }, rail = document.getElementById('rail') || document.body, chip = document.querySelector('.ccfl button[aria-pressed="true"],.hrfl button[aria-pressed="true"]');
          const E = { rail: mk(rail, 'tbadge', 'span'), chat: mk(document.body, 'chbadge', 'em'), chip: chip && mk(chip, chip.closest('.hrfl') ? 'num' : 'ccjn', 'em') }, out = {};
          for (const k in E) { const e = E[k]; if (!e) continue; let g = e; while (g && px(getComputedStyle(g).backgroundColor)[3] === 0) g = g.parentElement; const x = L(getComputedStyle(e).color), y = L(getComputedStyle(g).backgroundColor); out[k] = +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2); e.remove(); } document.documentElement.style.colorScheme = ''; return out; }, th);
        rec(`${old ? '기존 배치 · ' : ''}${th} 배지(왼쪽 메뉴 · 채팅) · 고른 층 칩 숫자 대비 4.5 이상`, Object.keys(c).length === 3 && Object.values(c).every(v => v >= 4.5), JSON.stringify(c)); }
      rec(`${w} 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join('|') || '0'); await ctx.close(); }
    // 재검수 P1~P4: 휴대폰 × 시각 — 급한 칩은 보이거나, 숨으면 급한 수가 적힘 · 띠 46px
    const hkB = { dept: 'HK', role: 'staff', head: true, allowed: ['HK'], homeB: 'main', hbKnown: true };
    for (const w of [390, 360]) for (const [role, auth, tm] of [['fo', FO, '09:30'], ['fo', FO, '14:20'], ['fo', FO, '15:40'], ['hk', hkB, '09:30'], ['hk', hkB, '14:20']]) { const { ctx, page } = await boot(b, { role, auth, w, h: 780, time: `${D}T${tm}:00+09:00` });
      if (role === 'hk') { await page.evaluate(async D => { const R = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, id = Object.entries(R).find(([i, s]) => /퇴실/.test(s.stay) && i.startsWith('main'))[0]; window.__guardRole = 'FO'; await OPS.Svc.checkout(D, id, null, { name: '시험직원', uid: 'u-me', role: 'FO' }); window.__guardRole = ''; }, D).catch(e => console.log('[NOTE] ' + String(e).slice(0, 120))); await page.waitForTimeout(400); }
      const bad = []; let last = ''; for (const t of ['center', 'board', 'svc']) { await goTab(page, t); const m = await page.evaluate(() => { const o = document.getElementById('openbar'), bx = o.querySelector('.obr').getBoundingClientRect(), all = [...o.querySelectorAll('.obr .ob:not(.more)')], T = e => e.innerText.replace(/\s+/g, ' ').trim(), full = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right <= bx.right + 1 && e.scrollWidth <= e.clientWidth + 1; }, mo = o.querySelector('.ob.more'), on = all.filter(e => e.getBoundingClientRect().width > 0), red = e => e.classList.contains('hot');
          return { on: on.map(T), cut: on.filter(e => !full(e)).map(T), hid: all.filter(e => e.hidden).length, hidRed: all.filter(e => e.hidden && red(e)).length, more: mo.hidden ? '' : T(mo), moreIn: mo.hidden || full(mo), h: Math.round(o.getBoundingClientRect().height), names: all.map(e => e.textContent.replace(/\s+/g, ' ').trim()), inRed: all.some(e => e.dataset.obfold === 'in' && red(e)), reds: all.filter(red).length }; });
        last = JSON.stringify(m); const okMore = !m.hid ? !m.more : m.hidRed ? new RegExp(`^급 ${m.hidRed} · \\+${m.hid}$`).test(m.more) : m.more === '+' + m.hid;
        const ntc = m.names.findIndex(x => /^공지/.test(x)), todo = m.names.findIndex(x => /담당 없음/.test(x));
        if (!okMore || m.cut.length || !m.moreIn || m.h > 46 || (role === 'fo' && !m.on.some(x => /다른 부서/.test(x))) || (role === 'fo' && !m.inRed) || m.on.some(x => /15시 지남/.test(x)) || (todo >= 0 && ntc >= 0 && todo > ntc)) bad.push(t + last); }
      rec(`${w} ${role} ${tm}: 급한 칩이 보이거나 [급 n · +m] · 다른 부서(답할 것) 보임 · 할 일이 공지보다 앞 · 띠 46px`, !bad.length, bad.join(' | ') || last);
      if (role === 'fo' && tm === '14:20') {   // 휴대폰마다 글꼴 폭이 다르다: 글자 사이를 좁은 것 ~ 넓은 것(약 +20%)으로 바꿔 가며, 글꼴이 늦게 온 것처럼(loadingdone) 다시 맞춰도 [+n]이 화면 안 · 잘린 칩 0. GitHub 점검에서 [+n]이 1~2px 밖으로 나간 것이 여기서 잡힌다
        await goTab(page, 'center'); const W = await page.evaluate(async () => { const y = document.createElement('style'), out = []; document.head.append(y); for (let k = -5; k <= 40; k++) { y.textContent = `#openbar .ob{letter-spacing:${k / 20}px}`; document.fonts.dispatchEvent(new Event('loadingdone')); await new Promise(r => requestAnimationFrame(r));
          const o = document.getElementById('openbar'), R = o.querySelector('.obr').getBoundingClientRect(), A = [...o.querySelectorAll('.obr .ob')].filter(e => e.getBoundingClientRect().width > 0), all = [...o.querySelectorAll('.obr .ob:not(.more)')], hr = all.filter(e => e.hidden && e.classList.contains('hot')).length, mo = o.querySelector('.ob.more'), n = all.filter(e => e.hidden).length;
          const over = A.filter(e => { const r = e.getBoundingClientRect(); return r.right > R.right + .6 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.innerText); if (over.length || !A[0].classList.contains('hot') || (n && (mo.hidden || !mo.textContent.endsWith(String(n)) || (hr && !new RegExp(`^급 ${hr} `).test(mo.textContent)))) || o.getBoundingClientRect().height > 46) out.push([k / 20, over, A.map(e => e.innerText)]); } y.remove(); return out; });
        rec(`${w} 글꼴 폭 46가지(글자 사이 -0.25~2px): 급한 칩 온전히 보임 · [급 n · +m] 화면 안 · 띠 46px`, !W.length, JSON.stringify(W.slice(0, 3))); }
      await ctx.close(); }
    // 재검수 N3 · N6 · N7 · N8: 좁은 폭
    for (const [w, h] of [[1280, 800], [1024, 768], [768, 1024]]) { const { ctx, page, log } = await boot(b, { w, h, time: D + 'T12:30:00+09:00', old: true }), bad = [];
      await goTab(page, 'center'); for (const nm of ['본관', '신관', '본관']) { await page.locator('.ccmh .chips button', { hasText: nm }).click(); await page.waitForTimeout(350); const m = await rooms(page), c = await page.evaluate(() => { const V = document.getElementById('view'), T = V.querySelector('.cctopb').getBoundingClientRect(), v = V.getBoundingClientRect(), on = V.querySelector('.ccfl [aria-pressed="true"]').dataset.ccfloor, f = [...V.querySelectorAll('.ccflr')].find(e => e.getBoundingClientRect().bottom > T.bottom + 4); return { top: T.top >= v.top - 1, same: !!f && f.id === 'ccf-' + on.replace('|', '-') }; }); if (!m.n || !c.top || !c.same) bad.push(nm + JSON.stringify([m, c])); }
      rec(`${w} 커맨드 센터 [같이]: 본관 · 신관 어느 쪽이든 처음에 객실이 보임 · 켜진 층 칩 = 보이는 층`, !bad.length, bad.join(' | ') || '0');
      await page.locator('[data-ccmode="map"]').click(); await page.waitForTimeout(400); const mp = await rooms(page); rec(`${w} 커맨드 센터 [현황판 크게]: 첫 화면에 객실`, mp.n > 0 && mp.over <= 1, JSON.stringify(mp));
      await goTab(page, 'board'); const bd = await rooms(page); rec(`${w} 배치도(전체): 첫 화면에 객실`, bd.n > 0 && bd.over <= 1, JSON.stringify(bd));
      // 재검수 C4(표가 밀리는지는 기기 글꼴 폭에 따라 다름 — 좁힌 뒤 남은 넘침 need(px)를 재서 맞는지만 봄): 실제 단추 모양(번호 · [문자] · 출처, 보낸 기록, 안 보내도 되는 이유)으로 찬 줄 — 표도 화면도 카드 밖으로 안 나감
      await goTab(page, 'svc'); const tb = []; for (const no of ['010-0000-0000', '+1 (000) 000-0000', '+1 (000) 000-0000 +0000000000000']) tb.push(await page.evaluate(no => { const W = document.querySelector('.ctwrap'), g = `<span class="gph"><a class="gtel" href="#">${no}</a><a class="btn sm" href="#">문자</a><span class="w" style="display:inline">예약표</span></span>`;
        const L = [...W.querySelectorAll('tr.ck-lite[data-ctrow],tr.ck-full[data-ctrow]')]; L.forEach((r, i) => { r.querySelector('.ctph').innerHTML = `<span class="notect">${g}</span>`; r.querySelector('.ctvia').textContent = '왓츠앱'; r.querySelector('.ctsent').innerHTML = i % 2 ? '<span class="noteoff">고정 규칙 · 오늘 청소 없음</span><button type="button" class="lnk">보냄</button>' : '<span class="notes1">✓ 왓츠앱 12:30</span><button type="button" class="lnk notex">취소</button>'; });
        dispatchEvent(new Event('resize')); const V = document.getElementById('view'), c = W.closest('.card').getBoundingClientRect(), t = W.querySelector('table').getBoundingClientRect(), scr = /auto|scroll/.test(getComputedStyle(W).overflowX), tight = W.classList.contains('cttight'); W.classList.remove('ctslide'); const need = +(W.querySelector('table').getBoundingClientRect().right - W.getBoundingClientRect().right).toFixed(1); W.classList.toggle('ctslide', scr && innerWidth >= 1024); return { tight, need, n: L.length, page: document.documentElement.scrollWidth - innerWidth, view: V.scrollWidth - V.clientWidth, card: Math.round(W.getBoundingClientRect().right - c.right), out: scr ? 0 : Math.round(t.right - c.right), scr }; }, no));
      rec(`${w} 청소표: 연락처 · 발송확인이 다 차도 화면은 안 밀리고 표는 카드 안(좁힌 뒤에도 넘칠 때만 표가 밀림)`, tb.every(m => m.n > 5 && m.page <= 0 && m.view <= 0 && m.card <= 0 && m.out <= 0) && (w < 1024 || tb.every(m => (m.scr ? m.need > 0 && m.tight : m.need <= 2))), JSON.stringify(tb));
      rec(`${w} 좁은 폭 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join('|') || '0'); await ctx.close(); }
    for (const w of [390, 360]) { const { ctx, page } = await boot(b, { w, h: 760, time: D + 'T12:30:00+09:00' }); await goTab(page, 'center');
      const i = await page.evaluate(() => { const e = document.getElementById('chatIn'), c = document.createElement('canvas').getContext('2d'), g = getComputedStyle(e); c.font = g.font; return { h: e.clientHeight, sh: e.scrollHeight, t: Math.round(c.measureText(e.placeholder).width), w: Math.round(e.clientWidth - parseFloat(g.paddingLeft) - parseFloat(g.paddingRight)) }; });
      rec(`${w} 채팅 입력 안내 글이 한 줄에 다 보임`, i.sh <= i.h && i.t <= i.w, JSON.stringify(i));
      await goTab(page, 'board'); await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(300);
      const o = await page.evaluate(() => { const a = document.getElementById('openbar').getBoundingClientRect(), t = document.getElementById('fpTop').getBoundingClientRect(); const pin = [...document.querySelectorAll('header,#openbar,#view *')].filter(e => ['sticky', 'fixed'].includes(getComputedStyle(e).position)).map(e => e.getBoundingClientRect()).filter(r => r.height > 0 && r.width > innerWidth / 2 && r.top < 130 && r.bottom > 0).reduce((m, r) => Math.max(m, r.bottom), 0);
        return { band: [Math.round(a.top), Math.round(a.bottom)], sum: Math.round(t.bottom), pin: Math.round(pin) }; });
      rec(`${w} 배치도를 내리면 미마감 띠만 붙음(상태 숫자는 같이 올라감) · 붙는 높이 120px 이하`, o.band[0] >= -1 && o.band[1] > 40 && o.sum <= o.band[0] + 1 && o.pin >= o.band[1] - 1 && o.pin <= 120, JSON.stringify(o)); await ctx.close(); }
    { // 급한 것이 숨지 않음(12:10 — 퇴실 시간 지남) · 옮긴 칸이 모두 있음
      const { ctx, page } = await boot(b, { time: D + 'T12:10:00+09:00' });
      const look = () => page.evaluate(() => { const v = e => !!e && !!e.offsetParent, T = q => [...document.querySelectorAll(q)].filter(v).map(e => e.textContent.replace(/\s+/g, ' ').trim());
        return { hot: T('#openbar .ob.hot'), fold: T('#openbar .obf'), bars: T('#openbar .obpg').length, kpi: T('.cckpi .kp,.cckpi .chst'), chips: T('#chatChips button'), card: T('#view .inbar,#view .lostbar,.ccbar .lostbar').length, home: T('.backbar .home').length + (document.getElementById('homeFab') && document.getElementById('homeFab').getBoundingClientRect().height > 0 ? 1 : 0) + T('#rail .rm[data-tab="center"]').length }; });
      await goTab(page, 'center'); const c = await look();
      rec('커맨드 센터 숫자 칸 5 · 진행 중 / 확인 필요는 거르기 칩', c.kpi.length === 5 && ['퇴실 처리', '입실 준비', '재실 안내', '20분 넘은 업무', '열린 하자'].every(n => c.kpi.some(k => k.startsWith(n))) && c.chips.includes('진행 중 1') && c.chips.includes('확인 필요 1'), JSON.stringify({ kpi: c.kpi, chips: c.chips }));
      await page.click('#chatChips [data-chneed]'); await page.waitForTimeout(200);
      rec('[확인 필요] 칩 = 그 글만', (await page.locator('#chatFeed .chmsg').count()) === 1, '');
      await page.click('#chatTabs [data-chtab="ntc"]'); await page.waitForTimeout(200);
      rec('공지 탭에서 [공지 쓰기 · 지난 공지]로 공지 창에 감', (await page.locator('#chatTabP .chntcw [data-ntcopen]').count()) === 1 && (await page.locator('#ccBar .ntcbtn').count()) === 0, '');
      await goTab(page, 'board'); const o = await look();
      rec('배치도: 진행 막대 없음 · 기한 지난 것은 빨간 칩(최대 3 + n)', o.bars === 0 && [/^퇴실 시간 지남 \d/, /^재실 안내 안 보냄 \d/, /^입실 준비 안 됨 \d/].some(r => o.hot.some(t => r.test(t))), JSON.stringify(o.hot));
      if (await page.locator('[data-obmore][aria-expanded="false"]:not([hidden])').count()) await page.click('[data-obmore]'); const o2 = await look();
      rec('배치도: [+n]까지 펴면 기한 지난 셋이 모두 있음', [/^퇴실 시간 지남 \d/, /^재실 안내 안 보냄 \d/, /^입실 준비 안 됨 \d/].every(r => o2.hot.some(t => r.test(t))), JSON.stringify(o2.hot));
      rec('배치도: 다른 부서 · 새 분실물 = 칩 2개, 카드 0 · 커맨드 센터로 가는 단추 하나(왼쪽 메뉴)', o.fold.length === 2 && /^다른 부서/.test(o.fold[0]) && /^새 분실물 3/.test(o.fold[1]) && o.card === 0 && o.home === 1, JSON.stringify({ f: o.fold, home: o.home }));
      await page.click('[data-obfold="lost"]'); await page.waitForTimeout(200); await page.click('#obPanel [data-lostseen]'); await page.waitForTimeout(500);
      rec('[새 분실물] → [받았음] 2번 누름 → 2건 남고 펼친 채', /^새 분실물 2/.test((await look()).fold[1]) && (await page.locator('#obPanel [data-lostseen]').count()) === 2, '');
      await page.click('#catBtn'); await page.waitForTimeout(250); const cats = await page.locator('.cats .cat').filter({ visible: true }).count();
      rec('배치도: [분류로 거르기] = 전과 같은 7칸 · 상태 숫자 6 · 예전 보기 3 · 타입 보기 그대로', cats === 7 && (await page.locator('.fpsum button').count()) === 6 && (await page.locator('.fpold [data-bmode]').filter({ visible: true }).count()) === 3 && (await page.locator('[data-fptype]').count()) === 1, 'cats ' + cats);
      await goTab(page, 'svc'); await page.click('[data-notefold]'); await page.waitForTimeout(250);
      rec('청소표: [수단 ▾] = 재실 안내 상자(수단 5) · [내일 청소표 만들기] · 다른 동 안 보낸 방 그대로', (await page.locator('#sv-note [data-notevia]').count()) === 5 && (await page.locator('.opsline [data-ctm="open"]').filter({ visible: true }).count()) === 1 && (await page.locator('#ctCard [data-svcb]').count()) >= 1, '');
      for (const t of ['tpl', 'desk', 'rooms']) { await goTab(page, t); const x = await look(); if (x.fold.length || x.card) rec(t + ' 화면에는 따라오지 않음', false, JSON.stringify(x)); }
      rec('템플릿 · 재고 · 보관함: 두 칩 · 카드 없음, 긴급 업무 줄은 그대로', /긴급 1건/.test(await page.evaluate(() => document.getElementById('alert').innerText)) && (await look()).fold.length === 0, '');
      const hm = []; for (const w of [390, 800, 1200, 1440, 1920]) { await page.setViewportSize({ width: w, height: 900 }); for (const t of ['board', 'svc', 'rooms']) { await goTab(page, t); const n = (await look()).home; if (n !== 1) hm.push(`${w} ${t}: ${n}`); } }
      rec('커맨드 센터로 가는 단추는 폭 5 × 화면 3에서 늘 하나', hm.length === 0, hm.join(' | ') || '0');
      await ctx.close(); }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
