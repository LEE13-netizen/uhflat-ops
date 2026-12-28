// 떠 있는 단추가 누르는 단추 · 글자를 가리지 않는지(2026-12-23 전체 재검수 디자인 E2 · E3 · E6 · E7 · E8 · E9 · E12, 대표 결정 467 = 가)
//   직급 7 × 폭 6에서 보이는 화면을 모두 열고, 맨 위 · 가운데 · 맨 끝으로 밀어 가며 잰다.
//   ① 떠 있는 것(position:fixed, 화면 폭을 다 쓰지 않는 것)은 어느 자리에서도 단추 · 글자와 겹치지 않음
//   ② 화면 폭을 다 쓰는 아래 줄(단순 화면 단추 줄 · 홈 줄)은 맨 끝까지 내렸을 때 마지막 내용을 가리지 않음
//   ③ 가로로 넘치지 않음 · 머리줄 단추가 화면 밖으로 나가지 않음
//   환경 변수: FLOAT_SHOT = 그림을 둘 폴더(없으면 안 찍음) · FLOAT_ROLES = 쉼표로 고른 직급
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.FLOAT_SHOT || '', W = [360, 390, 768, 1280, 1440, 1920];
const ROLES = [
  ['maid', '룸메이드', 'hk', { dept: 'HK', role: 'staff', title: '룸메이드', homeB: 'main', hbKnown: true }],
  ['houseman', '하우스맨', 'hk', { dept: 'HK', role: 'staff', title: '하우스맨', homeB: 'main', hbKnown: true }],
  ['hkhead', '키핑 부서장', 'hk', { dept: 'HK', role: 'dept_admin', head: true, admin: true, homeB: 'main', hbKnown: true }],
  ['fm', '시설 직원', 'fm', { dept: 'FM', role: 'staff' }],
  ['fo', '프론트 직원', 'fo', { dept: 'FO', role: 'staff' }],
  ['mg', '관리', 'mg', { dept: 'MG', role: 'dept_admin', head: true, admin: true }],
  ['owner', 'OWNER', 'mg', { dept: 'MG', role: 'super_admin', owner: true, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }]
].filter(r => !process.env.FLOAT_ROLES || process.env.FLOAT_ROLES.split(',').includes(r[0]));

async function boot(b, hash, auth) {
  const { ctx, page, log } = await open(b, { role: hash, time: '2026-12-02T10:00:00+09:00' });
  await page.evaluate(auth => {
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', owner: false, head: false, lead: false, allowed: [auth.dept] }, auth);
    const rows = [
      { id: 12, at: '2026-12-02T00:10:00Z', uid: 'u-1', name: '시험프론트', dept: 'FO', kind: 'user', body: '1713 생수 3병 부탁해요', rooms: ['main-1713'], bld: 'main' },
      { id: 13, at: '2026-12-02T00:12:00Z', uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1203 청소 시작', rooms: ['main-1203'], bld: 'main' },
      { id: 14, at: '2026-12-02T00:20:00Z', uid: 'u-2', name: '시험메이드', dept: 'HK', kind: 'user', body: '1405 수건 확인했어요', rooms: ['annex-1405'], bld: 'annex', parse: { kind: 'chat', v: 1 } }   // 해석된 글이 있으면 칩 6개(하자 · 분실물 · 인수인계까지)
    ].map(r => Object.assign({ mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }, r));
    OPS.Notices = Object.assign({}, OPS.Notices, { state: () => ({ on: true }), list: () => [{ id: 1, unread: true, title: '시험 공지', scopeName: '전체' }] });   // 「공지」 탭까지 다섯 칸
    const data = t => t === 'chat_msgs' ? rows.slice().reverse() : t === 'chat_reads' ? [{ last_id: 0 }] : t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    OPS.SB = { from: q, rpc: async (fn, a) => fn === 'chat_read' ? { data: a.p_last, error: null } : fn === 'chat_need' || fn === 'chat_ref_status' ? { data: [], error: null } : { data: null, error: { code: 'x', message: 'no' } },
      channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} };
  }, auth);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/' + f });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  // 실제 로그인 화면의 머리줄(내 계정 · 연결 점 · 밝기 단추)과 같게, 공유 DB 안내 판은 시험판에만 있어 숨김
  await page.addStyleTag({ content: '#conn{display:none!important}' });
  await page.evaluate(() => { const w = document.createElement('span'); w.id = 'loginWho'; w.hidden = true; document.querySelector('.me').appendChild(w); });
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/header.js' }); await page.evaluate(() => window.OPS_HEADER.mount());
  // 단순 화면에 일감: 룸메이드 = 내 방 배정, 시설 = 수리 업무
  if (auth.role === 'staff' && auth.dept !== 'FO' && auth.title !== '하우스맨') await page.evaluate(async auth => {
    const D = '2026-12-02', w = { role: 'FO', name: '시험', uid: 'u-x', dept: 'FO' };
    if (auth.dept === 'HK') { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D].rooms, ids = Object.keys(d).filter(i => i.startsWith('main-') && d[i].stay), out = ids.filter(i => /퇴실/.test(d[i].stay)).slice(0, 4), st = ids.filter(i => !/퇴실/.test(d[i].stay)).slice(0, 3);
      for (const id of out.concat(st)) { const A = { role: 'HK', name: OPS.Auth.name, uid: 'u-me' }, cur = () => OPS.Store.get('roomSvc', D + '__' + id); window.__guardRole = 'FO'; if (out.includes(id)) await OPS.Svc.checkout(D, id, await cur(), w); await OPS.Svc.setAsg(D, id, await cur(), w, OPS.Auth.name, 'u-me'); window.__guardRole = 'HK'; await OPS.Svc.start(D, id, await cur(), A); if (out.indexOf(id) > 1) await OPS.Svc.cleaned(D, id, await cur(), A); } window.__guardRole = ''; }
    else { window.__guardRole = 'FO'; for (let i = 0; i < 6; i++) await OPS.Core.createTask({ kind: 'repair', title: '시험 수리 ' + i, room: '10' + (i + 1 + '').padStart(2, '0'), toDept: 'FM', priority: '보통' }, w); window.__guardRole = ''; }
  }, auth).catch(e => console.log('[NOTE] 일감 만들기: ' + String(e).slice(0, 200)));
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(400);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const x = [...document.querySelectorAll('button')].find(b => /근무 시작$/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); }); await page.waitForTimeout(400);
  return { ctx, page, log };
}
// 화면 안에서 재기: 떠 있는 것 ↔ 단추 · 글자
const measure = page => page.evaluate(async () => {
  const wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const d = document.getElementById('dlg'); if (d && d.open) d.close();
  const vis = e => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .05; };
  const all = [...document.body.querySelectorAll('*')].filter(e => !e.closest('.side,.scrim,.lock,dialog,.gate,svg,.opstoast,.undobar') && !e.closest('details:not([open])>:not(summary)'));
  const fx = all.filter(e => getComputedStyle(e).position === 'fixed' && vis(e) && e.getBoundingClientRect().width > 4 && !e.matches('.rail,.envstrip,.opstoast,.undobar') && getComputedStyle(e).pointerEvents !== 'none');
  const name = e => (e.id ? '#' + e.id : '.' + String(e.className).split(' ')[0]) + '「' + (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '」';
  // 내용: 단추류의 칸 + 글자의 실제 칸(잘린 부모 안으로 자름)
  const clip = (e, r) => { let a = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let p = e; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(c.overflowX + c.overflowY)) { const q = p.getBoundingClientRect(); a = { l: Math.max(a.l, q.left), t: Math.max(a.t, q.top), r: Math.min(a.r, q.right), b: Math.min(a.b, q.bottom) }; } } return a; };
  const main = all.filter(e => !fx.some(f => f.contains(e)) && !e.closest('header,.rail,.openbar,#openbar'));
  const items = []; main.forEach(e => { if (!e.offsetParent) return; const btn = e.matches('button,a[href],input,select,textarea,summary,[role=button]'); if (btn) items.push([e, () => [e.getBoundingClientRect()]]);
    else if (!e.closest('button,a[href]')) [...e.childNodes].forEach(n => { if (n.nodeType === 3 && n.nodeValue.trim()) { const g = document.createRange(); g.selectNodeContents(n); items.push([e, () => [...g.getClientRects()]]); } }); });
  // 2026-12-25: 재는 도중 쪽이 길어지면(늦게 그려진 줄 · 아래 줄 높이) 처음 잰 높이까지만 내려가 끝이 아닌데 끝으로 보던 것 → 자리마다 높이를 다시 재고, 맨 끝은 정말 끝에 닿을 때까지 내림
  const out = [], maxY = () => Math.max(0, document.documentElement.scrollHeight - innerHeight), seen = new Set();
  const spots = maxY() < 5 ? [0] : [0, .33, .3, .7, 1];
  for (const k of spots) {
    let y = maxY() * k; scrollTo(0, y); await wait();
    if (k === 1) for (let i = 0; i < 20 && Math.abs(maxY() - y) > 1; i++) { y = maxY(); scrollTo(0, y); await wait(); }
    const end = scrollY >= maxY() - 2;
    for (const f of fx) { if (!vis(f) || getComputedStyle(f).pointerEvents === 'none') continue; const a = f.getBoundingClientRect(), wide = a.width >= innerWidth * .95; if (wide && (!end || a.top < innerHeight / 2)) continue;
      for (const [e, rs] of items) for (const r0 of rs()) { const r = clip(e, r0); if (r.r - r.l < 2 || r.b - r.t < 2) continue; if (Math.min(r.r, a.right) - Math.max(r.l, a.left) > 2 && Math.min(r.b, a.bottom) - Math.max(r.t, a.top) > 2) { const k = name(f) + '×' + name(e); if (!seen.has(k)) { seen.add(k); out.push(k + '@' + Math.round(y)); } } } }
  }
  scrollTo(0, 0); await wait();
  const D = document.documentElement, hb = [...document.querySelectorAll('header button')].filter(e => e.offsetParent && vis(e)).filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > D.clientWidth + 1; }).map(name);
  const gray = [...document.querySelectorAll('#view button')].filter(e => e.offsetParent && /^(rgb\(239, 239, 239\)|buttonface)$/i.test(getComputedStyle(e).backgroundColor)).map(name);
  return { out, gray, vw: D.clientWidth, old: /1인 시험판/.test(document.body.innerText), bn: document.querySelectorAll('#fsView .fsrow').length, over: Math.max(D.scrollWidth, document.body.scrollWidth) - innerWidth, hb, iw: innerWidth };
});
const work = async (b, [key, nm, hash, auth]) => {
  const { ctx, page } = await boot(b, hash, auth), bad = [], over = [], tabsRow = []; let n = 0, foot = false, rows = 0; const gray = new Set();
  const simple = await page.evaluate(() => document.body.classList.contains('fsimple'));
  for (const w of W) {
    // 2026-12-28: 두 장면을 기다려도 폭 바뀜(resize)이 그보다 늦게 오는 때가 있었다(이름 단추를 옆 메뉴로 옮기는 placeMe가 아직 안 돎) → 신호를 실제로 받을 때까지 기다림. 끝내 안 오면 그대로 재서 실패한다
    await page.evaluate(w => { window.__rz = innerWidth === w ? Promise.resolve(1) : new Promise(r => addEventListener('resize', function f() { if (innerWidth === w) { removeEventListener('resize', f); r(1); } })); }, w);
    await page.setViewportSize({ width: w, height: w < 700 ? 780 : 900 });
    await page.evaluate(() => Promise.race([window.__rz, new Promise(r => setTimeout(r, 5000))]));
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // 2026-12-27: 느린 점검 컴퓨터에서 폭은 이미 360인데 화면이 폭 바뀜(resize)을 받기 전에 재서 「관리 360 +114」가 때때로 나던 것 → 두 장면 그려진 뒤 잼
    const tabs = simple ? ['단순 화면'] : await page.evaluate(() => [...new Set([...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab).concat([...document.querySelectorAll('.viewsw [data-tab]')].map(x => x.dataset.tab), 'ctl'))]);
    for (const t of tabs) {
      if (!simple) { const ok = await page.evaluate(t => { const d = document.getElementById('dlg'); if (d.open) d.close(); let x = document.querySelector(`#tabs [data-tab="${t}"]`) || document.querySelector(`#view [data-tab="${t}"]`); if (!x) { const o = document.querySelector('#tabs [data-tab="board"], #tabs [data-tab="svc"]'); if (o) o.click(); x = document.querySelector(`#view [data-tab="${t}"]`); } if (x) x.click(); return !!x; }, t); if (!ok) continue; }
      else await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.waitForTimeout(simple ? 350 : 60); n++;   // 단순 화면은 아래 줄 높이(--fsbar-h)를 다시 잰 뒤
      const m = await measure(page);
      if (m.out.length) bad.push(`${w} ${t}: ${m.out.slice(0, 4).join(' , ')}${m.out.length > 4 ? ' 외 ' + (m.out.length - 4) : ''}`);
      if (m.over > 1 || m.hb.length || m.iw > w) over.push(`${w} ${t}: +${m.over} 폭 ${m.iw} ${m.hb.join(' ')}`);
      foot = foot || m.old; rows = Math.max(rows, m.bn); m.gray.forEach(g => gray.add(g));
      if (SHOT && [390, 1440].includes(w)) for (const th of ['', 'dark']) { await page.evaluate(th => th ? document.documentElement.setAttribute('data-theme', th) : document.documentElement.removeAttribute('data-theme'), th); await page.screenshot({ path: `${SHOT}/${key}-${w}-${simple ? 'fs' : t}${th ? '-dark' : ''}.png` }); if (th) await page.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
      if (t === 'center') { // E12: 탭 줄 ↔ [자동 기록] · 거르기 칩 잘림
        const c = await page.evaluate(() => { const L = [...document.querySelectorAll('#chatTabs button')], au = document.getElementById('chatAutoBtn'); if (!L.length) return null; const box = document.getElementById('chatTabs').getBoundingClientRect(), a = au && au.offsetParent ? au.getBoundingClientRect() : null;
          const cut = L.filter(x => { const r = x.getBoundingClientRect(); return r.right > box.right + 1 || (a && r.right > a.left + 1 && r.left < a.right && r.top < a.bottom && r.bottom > a.top); }).map(x => x.textContent.trim());
          const ch = document.getElementById('chatChipRow') || document.querySelector('#chatPane .chchips'), cb = ch && ch.offsetParent ? ch.getBoundingClientRect() : null, chip = cb ? [...ch.querySelectorAll('button')].filter(x => x.offsetParent && (x.getBoundingClientRect().right > cb.right + 1 || x.getBoundingClientRect().left < cb.left - 1)).map(x => x.textContent.trim()) : [];
          return { cut, chip }; });
        if (c && (c.cut.length || c.chip.length)) tabsRow.push(`${w}: 탭 [${c.cut}] 칩 [${c.chip}]`);
      }
    }
  }
  rec(`${nm}: 떠 있는 것이 단추 · 글자를 가리지 않음(폭 ${W.length} · 화면 ${n})`, bad.length === 0, bad.slice(0, 12).join(' | ') || '0');
  rec(`${nm}: 가로 넘침 0 · 머리줄 단추 화면 안`, over.length === 0, over.slice(0, 8).join(' | ') || '0');
  rec(`${nm}: 옛 문구(1인 시험판) 없음 · 브라우저 기본 회색 단추 없음`, !foot && !gray.size, String(foot) + ' ' + [...gray].join(' , '));
  if (simple) rec(`${nm}: 시험 일감이 화면에 있음`, rows >= 4, rows + '줄');
  if (!simple) rec(`${nm}: 커맨드 센터 탭 · 거르기 칩이 잘리거나 덮이지 않음`, tabsRow.length === 0, tabsRow.join(' | ') || '0');
  await ctx.close();
};
(async () => {
  const b = await chromium.launch();
  try { await Promise.all(ROLES.map(r => work(b, r).catch(e => rec(r[1] + ': 시험 중단', false, String(e).slice(0, 300)))).concat((async () => {
    // E6: 정산 4화면 머리줄 — 왼쪽 메뉴 줄 · 화면 끝에 글이 붙지 않음(12px 이상)
    const c = await b.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), bad = [];
    await c.route(/^https:/, r => r.abort());
    for (const f of ['index.html', 'month.html', 'db.html', 'clean.html']) { await p.goto('http://127.0.0.1:8765/settle/' + f); await p.waitForSelector('body.sv7', { timeout: 8000 });
      for (const w of W) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(40);
        const m = await p.evaluate(() => { const L = parseFloat(getComputedStyle(document.body).paddingLeft) || 0, K = [...document.querySelector('header .top').children].filter(e => e.offsetParent && e.getBoundingClientRect().width).map(e => e.getBoundingClientRect()); return { l: Math.round(Math.min(...K.map(r => r.left)) - L), r: Math.round(document.documentElement.clientWidth - Math.max(...K.map(r => r.right))), over: document.documentElement.scrollWidth - innerWidth }; });
        if (m.l < 8 || m.r < 12 || m.over > 0) bad.push(`${f} ${w}: ${JSON.stringify(m)}`); if (SHOT && [390, 1280].includes(w)) await p.screenshot({ path: `${SHOT}/settle-${f}-${w}.png` }); } }
    rec('정산 4화면: 머리줄 좌우 여백 · 넘침 0', bad.length === 0, bad.join(' | ') || '0'); await c.close();
  })().catch(e => rec('정산 머리줄: 시험 중단', false, String(e).slice(0, 300))))); } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
