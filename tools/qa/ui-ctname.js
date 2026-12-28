// 2026-12-28 대표 지시 "배정 3글자 이름 한줄로 떠야함": 담당 이름이 나오는 곳마다 글자 상자를 재서 실제 줄 수로 본다 — 지어낸 이름, 로컬 저장만
//   화면: 「청소 · 재실」 표(프론트 · 신관 비번 칸 있음 · 부서장 · 하우스맨) · 배정 화면(사람 단추 · 방 칸) · 메이드 단순 화면 · 객실 창 × 폭 360 · 390 · 768 · 1024 · 1366 · 1440 · 1920 × 보통 / 글자 크게 / 넓은 글꼴 / DejaVu(GitHub 컴퓨터 글꼴)
//   ① 한글 3글자(사이 띄어 쓴 것 포함) = 언제나 한 줄 ② 4글자 · 영어 = 낱말 중간에서 꺾이지 않음 ③ 이름이 잘리거나 …가 되지 않음 ④ 화면 넘침 0 · 이름이 옆 칸을 덮지 않음
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S, SHOT = process.env.SHOT, ALL = process.env.NAME_ALL === '1';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 420)}`); };
const N = ['가나다', '라 마바', '사아자차', 'Khulan Bat', 'Bilguun Erdenebat', '가나다 / 카타파'], P1 = ['가나다', '라 마바', '카타파', '사아자차', 'Khulan Bat', 'Bilguun Erdenebat'];
const ROST = P1.map((n, i) => ({ user_id: 'u-' + i, name: n, active: true, departments: { code: 'HK' }, clean_name: '' })).concat([{ user_id: 'u-h', name: '팀장님', active: true, departments: { code: 'HK' }, clean_name: '' }]);
const pwOf = Object.fromEntries(Object.keys(seed.property.main.rooms).filter(k => /^annex-/.test(k)).map((k, i) => [k, ['0071*', '91720#', '00-73'][i % 3]]));
seed.roomDays = JSON.parse(JSON.stringify(seed.roomDays)); Object.values(seed.roomDays).forEach(d => { d.assign = {}; Object.keys(d.rooms || {}).forEach((k, i) => { d.assign[k] = N[i % N.length]; }); });
const BOOT = ([o, roster, pw, can]) => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async fn => fn === 'door_pw_can' ? { data: can } : fn === 'door_pw_list' ? { data: Object.entries(pw).map(([room, p]) => ({ room, pw: p })) } : { data: { rows: [] } } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], hbKnown: true, lock() {} }, o); if (window.OPS.DoorPw) window.OPS.DoorPw.clear();
  const n = document.getElementById('myName'); if (n) n.value = o.name;
};
// 보이는 글자마다: 이름 글자들이 몇 줄에 놓였나 · 낱말 중간에서 꺾였나 · 가려졌나
const MEAS = P1 => { const out = [], root = document.querySelector('dialog[open]') || document.body, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode, el = t.parentElement; if (!el || !el.getClientRects().length || el.closest('option,script,style')) continue;
    for (const nm of P1) { let i = -1; while ((i = t.data.indexOf(nm, i + 1)) >= 0) {
      const ys = [...nm].map((c, k) => { const r = document.createRange(); r.setStart(t, i + k); r.setEnd(t, i + k + 1); const b = r.getClientRects(); return c === ' ' || !b.length ? null : b[b.length - 1]; });
      const v = ys.filter(Boolean); if (!v.length) continue; const lines = new Set(v.map(b => Math.round(b.top / 4))).size;
      let mid = false; for (let k = 1; k < nm.length; k++) if (ys[k] && ys[k - 1] && Math.abs(ys[k].top - ys[k - 1].top) > 4) mid = true;
      let cut = false; for (let e = el; e && e !== root; e = e.parentElement) { const s = getComputedStyle(e); if (!/hidden|clip/.test(s.overflowX + s.overflowY) || e.matches('.xscroll')) continue; const b = e.getBoundingClientRect(); if (v.some(x => x.right > b.right + 1.5 || x.bottom > b.bottom + 2)) cut = true; }
      const td = el.closest('td'), over = td && v.some(x => x.right > td.getBoundingClientRect().right + 1.5);
      out.push({ nm, lines, mid, cut, over: !!over, at: (el.closest('.ctwho,.asgpp,.asgtile,.fsrow,.steph,.ctcell,.rtile,.asgc') || el).className || el.tagName, w: Math.round((td || el).getBoundingClientRect().width) }); } } }
  return { out, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; };
(async () => {
  const b = await chromium.launch(); const errs = [], T = {};
  const W = [360, 390, 768, 1024, 1366, 1440, 1920], MODE = [['보통', '', ''], ['글자 크게', 'lg', ''], ['넓은 글꼴', '', '*{letter-spacing:.07em!important}'], ['DejaVu', '', '*{font-family:"DejaVu Sans"!important}'], ['DejaVu 크게', 'lg', '*{font-family:"DejaVu Sans"!important}']];
  const who = { fo: { uid: 'u-f', name: '김프론', dept: 'FO', h: 'fo' }, boss: { uid: 'u-h', name: '팀장님', dept: 'HK', h: 'hk', head: true, role: 'dept_admin', admin: true, title: '하우스키핑 팀장', homeB: 'annex' }, hm: { uid: 'u-2', name: '카타파', dept: 'HK', h: 'hk', title: '하우스맨', homeB: 'annex' }, maid: { uid: 'u-0', name: '가나다', dept: 'HK', h: 'hk', title: '룸메이드', homeB: 'annex' } };
  const can = { fo: { view: true, edit: true, b: null }, boss: { view: true, edit: true, b: 'annex' }, hm: { view: true, edit: true, b: 'annex' }, maid: { view: false, edit: false, b: null } };
  for (const [mn, size, css] of MODE) for (const w of W) for (const k of Object.keys(who)) {
    if (!ALL && k !== 'fo' && k !== 'boss' && ![390, 1366].includes(w)) continue;   // 하우스맨 · 메이드는 대표 폭만(시험 시간) — NAME_ALL=1이면 모두
    if (!ALL && /넓은|DejaVu/.test(mn) && ![360, 1024, 1366].includes(w)) continue;
    const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(([s, size]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'day'); if (size) localStorage.setItem('opsFrameUi:size', size); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, size]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T10:10:00+09:00`) }); await p.goto(URL + '#' + who[k].h); await p.waitForTimeout(400);
    if (size) await p.evaluate(s => { document.documentElement.dataset.size = s; }, size); if (css) await p.addStyleTag({ content: css });
    const bt = p.locator('#lock button:visible', { hasText: k === 'fo' ? '프론트' : '키핑' }).first(); if (await bt.count()) await bt.click(); await p.waitForTimeout(400);
    await p.evaluate(BOOT, [who[k], ROST, pwOf, can[k]]);
    const no = () => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.backend.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(400); await no();
    if (k !== 'fo') { await p.evaluate(() => { const x = document.querySelector('[data-duty="start"][data-dutyb="annex"]') || document.querySelector('[data-duty="start"]'); if (x) x.click(); }); await p.waitForTimeout(500); await no(); }
    if (k !== 'maid') { await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(400);
      await p.evaluate(() => { const x = [...document.querySelectorAll('[data-svcb]')].find(e => /^신관/.test(e.textContent.trim())); if (x) x.click(); }); await p.waitForTimeout(500);
      if (k === 'hm') { await p.evaluate(() => { const x = [...document.querySelectorAll('.minebar button')].find(e => /전체/.test(e.textContent)); if (x) x.click(); }); await p.waitForTimeout(300); } }
    await no();
    const take = async v => { const m = await p.evaluate(MEAS, P1); (T[v] = T[v] || []).push(...m.out.map(x => ({ ...x, w0: w, mn }))); (T['넘침 ' + v] = T['넘침 ' + v] || []).push({ ov: m.ov, w0: w, mn }); if (SHOT && mn === '보통' && [390, 1366].includes(w)) { await p.evaluate(() => { const c = document.querySelector('dialog[open]') ? null : document.querySelector('.asgb,.ctcard'); if (c) { c.scrollIntoView(); scrollBy(0, -60); } }); await p.waitForTimeout(200); await p.screenshot({ path: `${SHOT}/${v.replace(/[^가-힣]/g, '')}-${w}.png` }); } };
    await take(k === 'fo' ? '청소표(프론트)' : k === 'boss' ? '청소표(부서장)' : k === 'hm' ? '청소표(하우스맨)' : '메이드 화면');
    if (k === 'fo') { await p.evaluate(() => { const x = document.querySelector('.ctroom'); if (x) x.click(); }); await p.waitForTimeout(500); await take('객실 창'); await no(); }
    if (k === 'boss') { await p.evaluate(() => { const x = document.querySelector('[data-asgopen]'); if (x) x.click(); }); await p.waitForTimeout(500); await take('배정 화면'); }
    await ctx.close();
  }
  const HG = new Set(['가나다', '라 마바', '카타파']), wh = L => [...new Set(L.map(x => `${x.w0}${x.mn === '보통' ? '' : ' ' + x.mn}:${x.nm}@${String(x.at).slice(0, 24)}(${x.w}px ${x.lines}줄)`))].slice(0, 8).join(' · ');
  for (const v of Object.keys(T).filter(x => !/^넘침/.test(x))) { const L = T[v];
    const a = L.filter(x => HG.has(x.nm) && x.lines > 1), m = L.filter(x => x.mid), c = L.filter(x => x.cut || x.over), o = T['넘침 ' + v].filter(x => x.ov > 0);
    rec(`① ${v}: 한글 3글자 한 줄`, L.some(x => HG.has(x.nm)) && !a.length, a.length ? `${a.length}/${L.length} ` + wh(a) : `잰 이름 ${L.length}`);
    rec(`② ${v}: 낱말 중간에서 꺾이지 않음`, !m.length, wh(m)); rec(`③ ${v}: 이름이 잘리지 않음`, !c.length, wh(c)); rec(`④ ${v}: 화면 넘침 0`, !o.length, o.map(x => x.w0 + x.mn + ':' + x.ov).join(' ')); }
  if (process.env.NAME_TABLE) { const vs = Object.keys(T).filter(x => !/^넘침/.test(x)); console.log('표 ' + ['폭', ...vs].join(' | ')); for (const [mn] of MODE) for (const w of W) console.log('표 ' + [w + ' ' + mn, ...vs.map(v => { const L = T[v].filter(x => x.w0 === w && x.mn === mn); if (!L.length) return '-'; const f = g => Math.max(0, ...L.filter(g).map(x => x.lines)); return `${f(x => HG.has(x.nm))}/${f(x => x.nm === '사아자차')}/${f(x => /[A-Z]/.test(x.nm))}${L.some(x => x.mid || x.cut || x.over) ? '!' : ''}`; })].join(' | ')); }
  rec('화면 오류 0', !errs.length, errs.join(' | '));
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
