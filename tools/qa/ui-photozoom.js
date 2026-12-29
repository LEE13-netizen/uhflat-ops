// 2026-12-29 공통 사진 보기 · 확대 축소(대표 결정 605 = 가, web/photo-view.js) — 사진은 화면 안에서 만든 가짜 그림
//   ① 업무 창 · 분실물 · 보관함 목록 · 커맨드 센터(채팅) 사진이 모두 같은 보기(#phZoom)로 열림 · 다시 받지 않음
//   ② 두 손가락 · 휠 · 두 번 누르기 · [−][+] · 키 · 1~5배 · 끌어 옮겨도 화면 밖으로 사라지지 않음 ③ 닫기: 확대 중에는 눌러도 안 닫힘 · 바탕 · [닫기] · Esc · 뒤로가기
//   ④ 닫은 뒤: 화면 배율 1 · 스크롤 자리 · 뒤 창 · 글 안 사진 그대로 ⑤ 44px · 넘침 0 · 대비 · 영어 · 글자 크게 (실제 아이폰 · Safari는 여기서 확인하지 못함)
const { open, chromium, go } = require('./ui-common.js'); const S = process.env.S;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const NOW = new Date('2026-12-02T08:00:00+09:00').getTime(), DAY = 864e5, near = (a, b, e) => Math.abs(a - b) <= (e || 2);
const seed = page => page.evaluate(([NOW, DAY]) => {
  const put = (c, o) => { const k = 'opsFrame:v1:' + c, cur = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify(Object.assign(cur, o))); };
  put('tasks', { tz000001: { propertyId: 'p1', kind: 'repair', title: '세면대 물샘', detail: '', category: '수전', room: '1001', building: 'annex', roomId: 'annex-1001', fromDept: 'FO', toDept: 'FM', priority: '일반', by: '이가짜', uid: 'u-f', role: 'FO', status: '완료', createdAt: NOW - DAY, updatedAt: NOW - DAY + 36e5, doneAt: NOW - DAY + 36e5 } });
  put('taskEvents', { ez01: { propertyId: 'p1', taskId: 'tz000001', at: NOW - DAY + 35e5, action: '완료 사진', to: '1', note: '사진 1장', by: '최가짜', uid: 'u-m', role: 'FM' } });
  put('lostFound', { lzoom00001: { propertyId: 'p1', date: '2026-12-01', roomId: 'annex-1001', b: 'annex', building: '신관', no: '1001', place: '신관 프론트', status: '보관', at: NOW - DAY, by: '박가짜', uid: 'u-c', role: 'HK', log: [], item: '파란 우산', photo: true, photoAt: NOW - DAY + 6e4, photoBy: '박가짜', photoUid: 'u-c', photoRole: 'HK' } });
}, [NOW, DAY]);
const login = page => page.evaluate(async NOW => {
  const c = document.createElement('canvas'); c.width = 960; c.height = 1280; const x = c.getContext('2d'); x.fillStyle = '#d8cfc2'; x.fillRect(0, 0, 960, 1280);   // 세면대 아래를 흉내 낸 그림
  x.fillStyle = '#f7f7f5'; x.fillRect(120, 160, 720, 300); x.fillStyle = '#9aa3aa'; x.fillRect(440, 460, 80, 420); x.fillRect(440, 820, 300, 70); x.fillStyle = '#3f7fbf'; x.beginPath(); x.ellipse(480, 1010, 210, 46, 0, 0, 7); x.fill();
  x.fillStyle = '#222'; x.font = '24px sans-serif'; x.fillText('가짜 사진 · 부품 번호 AB-1234', 560, 800);
  const B = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85)), F = window.__st = { dl: 0, fail: 0 };
  const rows = [{ id: 21, at: new Date(NOW - 36e5).toISOString(), uid: 'u-hk', name: '박가짜', dept: 'HK', kind: 'user', body: '1001 세면대 아래 물이 고여요', rooms: ['annex-1001'], bld: 'annex', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: ['SEOCHO/c/21-1.jpg', 'SEOCHO/c/21-2.jpg', 'SEOCHO/c/21-3.jpg'], deleted_at: null }];
  const from = t => { const f = [], q = { then: (a, b) => Promise.resolve({ data: t === 'chat_msgs' ? rows.filter(r => f.every(g => g(r))) : [], error: null }).then(a, b), maybeSingle: async () => ({ data: null, error: null }), gt: (c, v) => (f.push(r => r[c] > v), q), lt: (c, v) => (f.push(r => r[c] < v), q) }; ['select', 'eq', 'order', 'in', 'limit', 'is', 'gte', 'lte', 'neq'].forEach(k => { q[k] = () => q; }); return q; };
  OPS.SB = { from, rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'no' } }), channel() { const c = { on() { return c; }, subscribe(f) { setTimeout(() => f && f('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {},
    storage: { from: () => ({ async download() { F.dl++; await new Promise(r => setTimeout(r, F.ms || 30)); if (F.fail) { F.fail--; return { data: null, error: { message: 'x' } }; } return { data: B, error: null }; }, async list() { return { data: [], error: null }; }, async remove() { return { data: [], error: null }; } }) } };
  OPS.Auth = { kind: 'personal', uid: 'u-f', name: '이가짜', dept: 'FO', role: 'staff', owner: false, head: true, lead: false, admin: false, homeB: '', allowed: ['FO'], lock() {} };
  const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || '';
}, NOW);
const V = page => page.evaluate(() => { const d = document.getElementById('phZoom'); if (!d || !d.open) return { on: false }; const i = d.querySelector('img'), r = i.getBoundingClientRect(), st = d.querySelector('.phz-stage').getBoundingClientRect();
  return { on: true, img: !i.hidden && i.complete && i.naturalWidth > 0, src: i.src, w: r.width, x: r.left, y: r.top, r: r.right, b: r.bottom, sx: st.left, sy: st.top, sr: st.right, sb: st.bottom, pct: parseInt(d.querySelector('[data-phz=fit]').textContent, 10), num: d.querySelector('.phz-nav').hidden ? '' : d.querySelector('.num').textContent, t: d.querySelector('.phz-t').textContent.replace(/\s+/g, ' ').trim(), msg: d.querySelector('.phz-msg').hidden ? '' : d.querySelector('.phz-msg').innerText.replace(/\s+/g, ' ') }; });
const W = (page, ms) => page.waitForTimeout(ms || 260);
const hit = (page, k) => page.locator(`#phZoom [data-phz="${k}"]`).click();
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open); });
const noDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await W(page); };
const seen = v => v.r - v.sx > 40 && v.sr - v.x > 40 && v.b - v.sy > 40 && v.sb - v.y > 40;                      // 사진이 칸 안에 남아 있음
const filled = v => (v.w <= v.sr - v.sx + 1 || (v.x <= v.sx + 1 && v.r >= v.sr - 1));                                // 크게 했을 때 옆에 빈 곳이 없음

(async () => {
  const b = await chromium.launch(), errs = [];
  const boot = async (o) => { const { ctx, page, log } = await open(b, Object.assign({ role: 'fo' }, o)); page.setDefaultTimeout(6000); if (o.w) await page.setViewportSize({ width: o.w, height: o.h }); await seed(page); await page.reload(); await W(page, 700); await login(page);
    await page.addScriptTag({ url: new URL(page.url()).origin + '/web/chat.js' }); await page.evaluate(() => OPS_CHAT.mount()); await W(page, 500); await noDlg(page);
    if (o.dark != null) await page.evaluate(d => { document.documentElement.dataset.theme = d ? 'dark' : 'light'; }, o.dark); return { ctx, page, log, end: async () => { errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); } }; };
  const size = (page, nm) => page.evaluate(() => { const d = document.getElementById('phZoom'), L = [...d.querySelectorAll('button')].filter(x => x.offsetParent !== null || x.getClientRects().length).map(x => { const r = x.getBoundingClientRect(); return { t: x.dataset.phz, w: r.width, h: r.height, in: r.left >= 0 && r.right <= innerWidth + .5 && r.top >= 0 && r.bottom <= innerHeight + .5 }; }); return { bad: L.filter(x => x.w < 44 || x.h < 44 || !x.in), n: L.length, over: document.documentElement.scrollWidth - innerWidth }; })
    .then(m => rec(`⑤ ${nm} 단추 44px 이상 · 모두 화면 안 · 넘침 0`, m.n >= 4 && !m.bad.length && m.over <= 0, JSON.stringify(m)));

  // ================= PC 1440 =================
  { const { page, end } = await boot({ w: 1440, h: 900, dark: false });
    await go(page, 'rooms'); await noDlg(page); await page.locator('#view [data-ak="photo"]').click(); await W(page);
    await page.locator('#view button[data-phview="t:tz000001-1"]').click(); await W(page, 400); let v = await V(page);
    rec('① 보관함 목록 [사진 보기] → 바로 같은 보기 · 호수 · 제목 · 뒤에 다른 창을 띄우지 않음', v.on && v.img && /1001 세면대 물샘/.test(v.t) && !v.num && !(await dlg(page)), JSON.stringify(v));
    if (S) await page.screenshot({ path: `${S}/shots/photozoom-pc-1.png` });
    const w0 = v.w, cx = v.x + v.w * .7, cy = v.sy + 200, rel = v => [(cx - v.x) / v.w, (cy - v.y) / (v.b - v.y)], p0 = rel(v);
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, -300); await W(page); v = await V(page); const p1 = rel(v);
    rec('② 휠 = 커서 자리를 중심으로 커짐', v.w > w0 * 1.3 && near(p0[1], p1[1], .02), `${w0} → ${v.w} · ${p0} → ${p1}`);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400); await W(page); v = await V(page); rec('② 5배에서 멈춤 · [+] 꺼짐', v.pct === 500 && await page.locator('#phZoom [data-phz="in"]').isDisabled(), v.pct);
    if (S) await page.screenshot({ path: `${S}/shots/photozoom-pc-2.png` });
    for (const [dx, dy] of [[900, 600], [-900, -600], [-900, -600], [-900, -600], [900, 600]]) { await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(700 + dx * .6, 450 + dy * .6, { steps: 4 }); await page.mouse.up(); } v = await V(page);
    rec('② 끌어 옮겨도 사진이 칸을 벗어나지 않음 · 끈 뒤에도 열려 있음', v.on && seen(v) && filled(v), JSON.stringify(v));
    await page.mouse.click(700, 450); await W(page, 500); v = await V(page); rec('③ 확대 중에는 눌러도 닫히지 않음', v.on && v.pct === 500, v.pct);
    await hit(page, 'fit'); await W(page); v = await V(page); rec('② [%] = 처음 크기 · [−] 꺼짐', v.pct === 100 && near(v.w, w0) && await page.locator('#phZoom [data-phz="out"]').isDisabled(), v.pct);
    await page.mouse.dblclick(cx, cy); await W(page); v = await V(page); const d1 = v.pct; await page.mouse.dblclick(cx, cy); await W(page); v = await V(page); rec('② 두 번 누르기 = 2.5배 ↔ 처음 크기', d1 === 250 && v.pct === 100 && v.on, `${d1} → ${v.pct}`);
    await hit(page, 'in'); await W(page); const b1 = (await V(page)).pct; await hit(page, 'in'); await hit(page, 'out'); await W(page); const b2 = (await V(page)).pct;
    await page.keyboard.press('+'); await W(page); const k1 = (await V(page)).pct, yA = (await V(page)).y; await page.keyboard.press('ArrowDown'); await W(page); const yB = (await V(page)).y; await page.keyboard.press('-'); await page.keyboard.press('0'); await W(page); const k0 = (await V(page)).pct;
    rec('② [+] [−] · + − 0 키 · 화살표로 옮기기', b1 === 150 && b2 === 150 && k1 === 225 && yB < yA && k0 === 100, JSON.stringify({ b1, b2, k1, yA, yB, k0 }));
    await size(page, 'PC 1440');
    await page.mouse.click(20, 450); await W(page, 500); rec('③ 처음 크기에서 사진 밖 바탕 한 번 = 닫힘', !(await V(page)).on, '');
    const st0 = await page.evaluate(() => document.querySelector('#view [data-ak="photo"]').getAttribute('aria-pressed')); rec('④ 닫은 뒤 보던 목록 그대로', st0 === 'true' && !(await dlg(page)), st0);

    // 업무 창: 사진이 그 자리에 남고, 다시 누르면 받지 않고 열림 · Esc는 사진만 닫음
    await page.locator('#view .arow', { hasText: '세면대 물샘' }).locator('.at').click(); await W(page, 500); const dl0 = await page.evaluate(() => __st.dl);
    await page.locator('#dlg [data-phview]').click(); await W(page, 400); v = await V(page); await page.keyboard.press('Escape'); await W(page, 400);
    const inl = await page.evaluate(() => { const i = document.querySelector('#dlg .phimg img'); return i ? i.naturalWidth : 0; });
    rec('① 업무 창 [완료 사진 보기] → 같은 보기 · Esc = 사진만 닫힘(업무 창 그대로) · 그 자리에 사진이 남음', v.on && v.img && !(await V(page)).on && await dlg(page) && inl === 960, `그림 ${inl}`);
    await page.locator('#dlg [data-phzoom]').click(); await W(page, 400); v = await V(page); const dl1 = await page.evaluate(() => __st.dl); rec('① 남은 사진을 누르면 다시 받지 않고 열림', v.on && v.img && dl1 - dl0 === 1, `받기 ${dl1 - dl0}번`);
    await page.goBack(); await W(page, 500); rec('③ 뒤로가기 = 사진만 닫힘(업무 창 그대로)', !(await V(page)).on && await dlg(page), '');
    await page.goBack(); await W(page, 500); rec('③ 한 번 더 뒤로가기 = 업무 창이 닫힘(기록이 꼬이지 않음)', !(await dlg(page)) && await page.locator('#view [data-ak="photo"]').count() === 1, '');
    // 열고 닫기를 되풀이해도 뒤로가기 칸이 쌓이지 않음
    const h0 = await page.evaluate(() => history.length); for (let i = 0; i < 3; i++) { await page.locator('#view button[data-phview="t:tz000001-1"]').click(); await W(page, 300); await hit(page, 'close'); await W(page, 300); }
    const h1 = await page.evaluate(() => [history.length, !!(history.state || {}).phz]); rec('③ 3번 열고 닫아도 기록이 쌓이지 않음', h1[0] - h0 <= 1 && !h1[1], `${h0} → ${h1}`);
    await page.goForward().catch(() => {}); await W(page, 500); rec('③ 앞으로가기로 빈 칸에 서지 않음', !(await V(page)).on && !(await page.evaluate(() => (history.state || {}).phz)), '');
    // 받기 실패 · 받는 중 닫기
    await page.evaluate(() => { __st.fail = 1; }); await page.locator('#view button[data-phview="l:lzoom00001"]').click(); await W(page, 400); const tt = await page.locator('#opsToast').innerText().catch(() => ''); rec('① 못 받으면 보기를 닫고 까닭을 알림', !(await V(page)).on && /불러오지 못했습니다/.test(tt), tt);
    await page.evaluate(() => { __st.ms = 700; }); await page.locator('#view button[data-phview="l:lzoom00001"]').click(); await W(page, 200); const ld = await V(page); await hit(page, 'close'); await W(page, 900); rec('① 받는 중 = "불러오는 중", 그 사이 닫으면 나중에 저절로 뜨지 않음', /불러오는 중/.test(ld.msg) && !(await V(page)).on, ld.msg); await page.evaluate(() => { __st.ms = 0; });
    await page.locator('#view button[data-phview="l:lzoom00001"]').click(); await W(page, 400); v = await V(page); rec('① 분실물 사진도 같은 보기', v.on && v.img && /분실물 파란 우산/.test(v.t), v.t); await hit(page, 'close'); await W(page);
    await end(); }

  // ================= 휴대폰 390 · 360: 커맨드 센터 채팅 사진 =================
  for (const [w, h, dark] of [[390, 780, true], [360, 640, false]]) { const nm = `휴대폰 ${w}${dark ? ' 다크' : ''}`, { ctx, page, end } = await boot({ mobile: true, w, h, dark });
    await go(page, 'center').catch(() => {}); await noDlg(page); const th = page.locator('[data-chph]').first(); await th.waitFor({ timeout: 5000 }).catch(() => {}); await th.scrollIntoViewIfNeeded(); await W(page, 500);
    const y0 = await page.evaluate(() => [scrollY, (document.getElementById('chatFeed') || {}).scrollTop]), dl0 = await page.evaluate(() => __st.dl), src0 = await page.locator('[data-chph] img').first().getAttribute('src');
    if (S && dark) await page.screenshot({ path: `${S}/shots/photozoom-m-0.png` });
    await th.tap(); await W(page, 400); let v = await V(page); rec(`① ${nm} 채팅 사진 → 같은 보기 · 1/3 · 글 안 사진을 그대로 씀(다시 안 받음)`, v.on && v.img && v.num === '1/3' && v.src === src0 && await page.evaluate(() => __st.dl) === dl0, JSON.stringify(v)); await size(page, nm);
    if (S && dark) await page.screenshot({ path: `${S}/shots/photozoom-m-1.png` });
    const cdp = await ctx.newCDPSession(page), T = (type, L) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: L.map(([x, y], id) => ({ x, y, id })) });
    const cx = w / 2, cy = Math.round((v.sy + v.sb) / 2), pinch = async (a, z) => { await T('touchStart', [[cx - a, cy], [cx + a, cy]]); for (let i = 1; i <= 8; i++) { const k = a + (z - a) * i / 8; await T('touchMove', [[cx - k, cy], [cx + k, cy]]); } await T('touchEnd', []); await W(page); };
    await pinch(30, 90); v = await V(page); rec(`② ${nm} 두 손가락 벌리기 = 약 3배(손가락 사이가 중심)`, v.on && near(v.pct, 300, 12) && near((v.x + v.r) / 2, cx, 6), v.pct);
    if (S && dark) await page.screenshot({ path: `${S}/shots/photozoom-m-2.png` });
    const x1 = v.x; await T('touchStart', [[cx, cy]]); for (let i = 1; i <= 6; i++) await T('touchMove', [[cx - i * 12, cy]]); await T('touchEnd', []); await W(page); v = await V(page); rec(`② ${nm} 한 손가락으로 옮김`, near(x1 - v.x, 72, 8), `${x1} → ${v.x}`);
    for (let n = 0; n < 6; n++) { await T('touchStart', [[20, cy]]); await T('touchMove', [[w - 20, cy + 150]]); await T('touchEnd', []); } v = await V(page); rec(`② ${nm} 끝까지 밀어도 화면 밖으로 사라지지 않음`, v.on && seen(v) && filled(v), JSON.stringify(v));
    await page.touchscreen.tap(cx, cy); await W(page, 500); rec(`③ ${nm} 확대 중에는 눌러도 닫히지 않음`, (await V(page)).on, '');
    await pinch(90, 20); v = await V(page); rec(`② ${nm} 오므리면 처음 크기(더 작아지지 않음)`, v.pct === 100, v.pct);
    await page.touchscreen.tap(cx, cy); await page.touchscreen.tap(cx, cy); await W(page, 400); const dt = (await V(page)).pct; await page.touchscreen.tap(cx, cy); await page.touchscreen.tap(cx, cy); await W(page, 400); rec(`② ${nm} 두 번 누르기 = 2.5배 ↔ 처음 크기`, dt === 250 && (await V(page)).pct === 100, dt);
    await hit(page, 'in'); await hit(page, 'next'); await W(page, 400); v = await V(page); rec(`① ${nm} › = 다음 사진 · 처음 크기로`, v.num === '2/3' && v.img && v.pct === 100, JSON.stringify([v.num, v.pct])); await hit(page, 'prev'); await W(page);
    await page.goBack(); await W(page, 500); const a = await page.evaluate(() => ({ y: [scrollY, (document.getElementById('chatFeed') || {}).scrollTop], vv: visualViewport.scale, imgs: [...document.querySelectorAll('[data-chph] img')].map(i => i.complete && i.naturalWidth > 0), chat: !!document.querySelector('#chatFeed') && document.querySelector('#chatFeed').getClientRects().length > 0 }));
    rec(`③④ ${nm} 뒤로가기로 닫힘 · 채팅은 그대로 · 화면 배율 1 · 스크롤 자리 그대로 · 글 안 사진 3장 보임`, !(await V(page)).on && a.chat && a.vv === 1 && near(a.y[0], y0[0]) && near(a.y[1] || 0, y0[1] || 0) && a.imgs.length === 3 && a.imgs.every(Boolean), JSON.stringify({ y0, a }));
    if (!dark) { await page.evaluate(() => OPS.I18n.set('en')); await th.tap(); await W(page, 400);
      const en = await page.evaluate(() => { const d = document.getElementById('phZoom'), c = d.cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const L = [...d.querySelectorAll('[aria-label]'), d].map(x => x.getAttribute('aria-label')); return { ko: (c.textContent + L.join(' ')).match(/[가-힣]+/g) || [], L }; }); rec('⑤ 영어 화면에 한글 없음 · Zoom in · Zoom out', !en.ko.length && en.L.includes('Zoom in') && en.L.includes('Zoom out'), JSON.stringify(en));
      const ct = await page.evaluate(() => { const lum = c => { const f = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, r = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }; return [...document.querySelectorAll('#phZoom button, #phZoom .num')].map(e => { const s = getComputedStyle(e), bg = /rgba\(0, 0, 0, 0\)/.test(s.backgroundColor) ? getComputedStyle(document.getElementById('phZoom')).backgroundColor : s.backgroundColor; return +r(s.color, bg).toFixed(1); }); }); rec('⑤ 글자 대비 4.5 이상', ct.every(x => x >= 4.5), ct.join(' ')); await hit(page, 'close'); await W(page);
      await page.evaluate(() => { document.documentElement.dataset.size = 'lg'; }); await W(page); await th.tap(); await W(page, 400); await size(page, '글자 크게 360'); await pinch(30, 60); v = await V(page); rec('⑤ 글자 크게: 두 손가락 확대가 손가락 자리와 맞음', near(v.pct, 200, 10) && near((v.x + v.r) / 2, cx, 6), v.pct); }
    await end(); }
  rec('콘솔 오류 없음', !errs.length, errs.join(' | ') || '없음');
  await b.close(); console.log(`\n${R.filter(Boolean).length}/${R.length} PASS`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험이 멈춤 — ' + (e.stack || e)); process.exit(1); });
