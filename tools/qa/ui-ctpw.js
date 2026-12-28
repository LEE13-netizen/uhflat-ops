// 2026-12-28 대표 결정 587: 신관 「청소 · 재실」 표에서 호수 바로 옆에 비번 칸 — 가짜 자료 · 가짜 비번만, 서버 함수는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음)
//   ① PC 칸 순서 = 당일 · 호수 · 비번 · 객실구분 · 청소 · 비고(구글 신관 청소표) · 앞자리 0 · * # - 그대로 · 없는 방 = "없음" · 누르면 그 방 창(고치기)
//   ② 본관 표 = 비번 칸 없음 ③ 휴대폰 360 · 390: 호수 바로 아래, 밀지 않고 보임 · 화면 넘침 0 · 누르는 칸 44 · 긴 비번(16자)도 칸 밖으로 안 나감
//   ④ 못 읽음 = "—" + [비번 다시 읽기] → 누르면 번호가 나옴 · 읽은 뒤 끊기면 번호는 남고 "새로 읽지 못함"
//   ⑤ 볼 수 없는 계정(룸메이드) · 본관 담당 키핑 부서장 · 공용 PIN · 함수 없는 서버 = 칸 · 번호가 DOM 어디에도 없음(신관 담당 부서장은 보임)
//   ⑥ 권한을 묻다 끊기면 10초 뒤 다시 물어 칸이 나옴 ⑦ 기기 저장 · 콘솔 · 감사 기록 · 주소 · 인쇄에 번호 없음 ⑧ 대비 4.5(주간 · 다크) ⑨ 다른 사람이 고친 번호가 1분 남짓 뒤 표에 따라옴
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S, SHOT = process.env.SHOT;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const A = Object.keys(seed.property.main.rooms).filter(k => /^annex-/.test(k)).sort();
const PW = i => ['0071*', '#9172', '00-73', '0074', '0075#'][i % 5], NONE = 7, LONG = 3;   // 가짜
const LEAK = /0071\*|#9172|00-73|0075#|0123456789\*#-012/;
const pws = () => { const m = {}; A.forEach((id, i) => { if (i % NONE !== 1) m[id] = PW(i); }); return m; };
const FAKE = ([mode, can, cur]) => {
  const G = window.__dp = { calls: [], notes: [], mode, pw: cur, can };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push(fn); if (/audit|note/.test(fn)) G.notes.push(JSON.stringify(a || {}));
    if (/^door_pw_/.test(fn) && G.mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
    if (fn === 'door_pw_can') return G.mode === 'cutcan' ? { data: null, error: { message: 'Failed to fetch' } } : { data: G.can, error: null };
    if (fn === 'door_pw_list') return G.mode === 'cut' ? { data: null, error: { message: 'Failed to fetch' } } : G.can.view ? { data: Object.entries(G.pw).map(([room, pw]) => ({ room, pw, at: '2026-12-02T01:00:00Z', by: '시험' })), error: null } : { data: null, error: { code: '42501', message: '도어락 비번을 볼 권한이 없습니다' } };
    return { data: { rows: [] }, error: null };
  } };
  window.OPS.DoorPw.clear();
};
(async () => {
  const b = await chromium.launch(); const errs = [], logs = [];
  const start = async (role, w, mode, can, who, { b: bd = '신관', theme = 'day' } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(([s, theme]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', theme); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, theme]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => logs.push(m.text())); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T10:10:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑', mg: '관리자', fm: '시설' }[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE, [mode, can, pws()]);
    await p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); }, who);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
    if (bd) await p.evaluate(n => { const x = [...document.querySelectorAll('[data-svcb]')].find(e => e.textContent.trim().startsWith(n)); if (x) x.click(); }, bd);
    await p.waitForTimeout(900);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(200);   // 근무 시작 창
    return { ctx, p };
  };
  const FO = { uid: 'u-f', name: '가짜프론트', dept: 'FO' }, OK = { view: true, edit: true, b: null };
  const tbl = p => p.evaluate(() => { const t = document.querySelector('table.ct'); if (!t) return null; const vis = e => e.getClientRects().length > 0;
    return { th: [...t.querySelectorAll('thead th')].filter(vis).map(e => e.textContent.trim()), rows: [...t.querySelectorAll('tr[data-ctrow]')].map(r => { const e = [...r.querySelectorAll('.ctpw')], x = e.find(vis), q = x && x.getBoundingClientRect(), o = r.querySelector('.ctroom').getBoundingClientRect(), bt = x && x.closest('button').getBoundingClientRect(), cell = x && x.closest('td').getBoundingClientRect();
      return { id: r.dataset.ctrow, n: e.length, t: x ? x.textContent : null, l: q && q.left, r: q && q.right, top: q && q.top, ot: o.top, or: o.right, bh: bt && bt.height, bw: bt && bt.width, out: q ? Math.max(0, q.right - cell.right) : 0 }; }),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, slide: !!document.querySelector('.ctslide') }; });
  const want = (r, i = A.indexOf(r.id)) => i % NONE === 1 ? '없음' : PW(i);
  const leak = p => p.evaluate(re => { const x = new RegExp(re); return x.test(document.documentElement.outerHTML) || [...document.querySelectorAll('input')].some(e => x.test(e.value)); }, LEAK.source);
  // ① PC
  for (const w of [1280, 1440]) { const { ctx, p } = await start('fo', w, 'ok', OK, FO); const t = await tbl(p);
    rec(`① PC ${w}: 칸 순서 당일 · 호수 · 비번 · 객실구분 · 청소 · 비고`, t && t.th.slice(0, 6).join(' ') === '당일 호수 비번 객실구분 청소 비고', t && t.th.join(' '));
    rec(`① PC ${w}: 방마다 자기 비번 그대로(0 · * # -) · 없는 방 = 없음 · 한 번만 그림 · 화면 넘침 0`, t && t.rows.length > 5 && t.rows.every(r => r.t === want(r) && r.n === 1 && r.bh >= 43.5) && t.rows.some(r => r.t === '없음') && t.ov <= 0, JSON.stringify([t.rows.length, t.ov, t.slide, t.rows.slice(0, 3)]));
    if (SHOT) await p.screenshot({ path: `${SHOT}/after-pc${w}.png` });
    if (w === 1440) {
      const r = t.rows.find(r => r.t !== '없음'); await p.click(`tr[data-ctrow="${r.id}"] .ctpwb`); await p.waitForTimeout(700);
      const d = await p.evaluate(() => { const e = document.querySelector('#dlg[open] #dpBox'); return e ? { t: e.innerText, ed: !!e.querySelector('[data-dp="edit"]') } : null; });
      rec('① 비번을 누르면 그 방 창 · [고치기]', d && d.t.includes(r.t) && d.ed, JSON.stringify(d)); await p.evaluate(() => document.getElementById('dlg').close());
      // ⑨
      await p.evaluate(id => { window.__dp.pw[id] = '0099'; }, r.id); await p.clock.runFor(100000); await p.waitForTimeout(600);
      const t9 = await tbl(p); rec('⑨ 다른 사람이 고친 번호가 표에 따라옴', t9.rows.find(x => x.id === r.id).t === '0099', JSON.stringify(t9.rows.find(x => x.id === r.id)));
      await p.evaluate(([id, pw]) => { window.__dp.pw[id] = pw; }, [r.id, r.t]);
      // ④-2 읽은 뒤 끊김
      await p.evaluate(() => { window.__dp.mode = 'cut'; }); await p.clock.runFor(100000); await p.waitForTimeout(600);
      const e4 = await p.evaluate(() => (document.querySelector('.ctpwerr') || {}).innerText || ''), t4 = await tbl(p);
      rec('④ 읽은 뒤 끊김: 번호는 남고 "새로 읽지 못했습니다 · ○시에 읽은 것"', /새로 읽지 못했습니다/.test(e4) && /12\/2 10:1\d/.test(e4) && t4.rows.some(x => x.t !== '없음' && x.t !== '—'), e4);
      await p.emulateMedia({ media: 'print' }); const pr = await p.evaluate(() => [...document.querySelectorAll('.ctpw,.ctpwc')].filter(e => e.getClientRects().length).length); await p.emulateMedia({ media: 'screen' });
      rec('⑦ 인쇄에는 비번 칸 없음', pr === 0, pr);
      const keep = await p.evaluate(() => { let s = location.href; for (const st of [localStorage, sessionStorage]) for (let i = 0; i < st.length; i++) s += st.getItem(st.key(i)); return s + window.__dp.notes.join(''); });
      rec('⑦ 기기 저장 · 주소 · 감사 기록에 번호 없음', !LEAK.test(keep), ''); }
    await ctx.close(); }
  // ② 본관
  { const { ctx, p } = await start('fo', 1280, 'ok', OK, FO, { b: '본관' }); const t = await tbl(p);
    rec('② 본관 표 = 비번 칸 없음', t && t.rows.length > 5 && !t.th.includes('비번') && t.rows.every(r => !r.n), t && t.th.join(' ')); await ctx.close(); }
  // ③ 휴대폰
  for (const w of [360, 390]) { const { ctx, p } = await start('fo', w, 'ok', OK, FO); let t = await tbl(p);
    rec(`③ 휴대폰 ${w}: 호수 바로 아래에 보임(밀지 않음) · 칸 안 · 넘침 0 · 44px`, t && t.rows.length > 5 && t.rows.every(r => r.t === want(r) && r.n === 1 && r.top >= r.ot && r.r <= w && r.l >= 0 && r.out < 0.6 && r.bh >= 43.5 && Math.abs(r.l - t.rows[0].l) < 1) && /호수 · 비번/.test(t.th[0]) && t.ov <= 0, JSON.stringify([t.ov, t.th[0], t.rows.slice(0, 2)]));
    rec(`③ 휴대폰 ${w}: 글자가 줄마다 왼쪽 같은 자리에서 시작`, t.rows.every(r => r.l < 45), t.rows[0].l);
    if (SHOT) { await p.evaluate(() => { document.querySelector('table.ct').scrollIntoView(); scrollBy(0, -140); }); await p.waitForTimeout(300); await p.screenshot({ path: `${SHOT}/after-m${w}.png` }); }
    await p.evaluate(id => { window.__dp.pw[id] = '0123456789*#-012'; window.OPS.DoorPw.retry(); }, t.rows[LONG].id); await p.waitForTimeout(700); t = await tbl(p);
    rec(`③ 휴대폰 ${w}: 가장 긴 비번(16자)도 칸 안 · 넘침 0`, t.rows[LONG].t === '0123456789*#-012' && t.rows[LONG].out < 0.6 && t.ov <= 0, JSON.stringify([t.ov, t.rows[LONG]]));
    await ctx.close(); }
  // ④ 처음부터 못 읽음
  { const { ctx, p } = await start('fo', 390, 'cut', OK, FO); let t = await tbl(p); const e = await p.evaluate(() => (document.querySelector('.ctpwerr') || {}).innerText || '');
    rec('④ 못 읽음 = 모든 방 "—"(없음과 다름) · [비번 다시 읽기]', t.rows.every(r => r.t === '—') && /비번을 읽지 못했습니다/.test(e) && t.ov <= 0, e);
    await p.evaluate(() => { window.__dp.mode = 'ok'; }); await p.click('[data-dp="retry"]'); await p.waitForTimeout(700); t = await tbl(p);
    rec('④ [비번 다시 읽기] → 번호가 나오고 안내는 사라짐', t.rows.every(r => r.t === want(r)) && !(await p.$('.ctpwerr')), ''); await ctx.close(); }
  // ⑤ 못 보는 계정
  const HEAD = { uid: 'u-h', name: '가짜부장', dept: 'HK', title: '하우스키핑 팀장', head: true, role: 'dept_admin', admin: true };
  for (const [nm, role, w, mode, can, who, see] of [
    ['룸메이드 휴대폰', 'hk', 390, 'ok', { view: false, edit: false, b: null }, { uid: 'u-m', name: '가짜메이드', dept: 'HK' }, false], ['룸메이드 PC', 'hk', 1280, 'ok', { view: false, edit: false, b: null }, { uid: 'u-m', name: '가짜메이드', dept: 'HK' }, false],
    ['본관 담당 키핑 부서장', 'hk', 1280, 'ok', { view: true, edit: true, b: 'main' }, { ...HEAD, homeB: 'main' }, false], ['신관 담당 키핑 부서장', 'hk', 1280, 'ok', { view: true, edit: true, b: 'annex' }, { ...HEAD, homeB: 'annex' }, true],
    ['공용 PIN', 'fo', 1280, 'ok', OK, { kind: 'dept', uid: 'u-d', name: '프론트', dept: 'FO' }, false], ['함수 없는 서버', 'fo', 1280, 'nofn', OK, FO, false]]) {
    const { ctx, p } = await start(role, w, mode, can, who); const l = await leak(p), n = await p.evaluate(() => document.querySelectorAll('.ctpw,.ctpwc,.ctpwerr').length), t = await tbl(p);
    rec(`⑤ ${nm}: ${see ? '비번 칸 보임' : '칸 · 번호가 DOM에 없음'}`, see ? l && t && t.th.includes('비번') : !l && !n, JSON.stringify([l, n, t && t.th.length])); await ctx.close(); }
  // ⑥
  { const { ctx, p } = await start('fo', 1280, 'cutcan', OK, FO); const n0 = await p.evaluate(() => document.querySelectorAll('.ctpwc').length), c0 = await p.evaluate(() => window.__dp.calls.filter(x => x === 'door_pw_can').length);
    await p.evaluate(() => { window.__dp.mode = 'ok'; }); await p.clock.runFor(12000); await p.waitForTimeout(800); const t = await tbl(p);
    rec('⑥ 권한을 묻다 끊김 → 10초 뒤 다시 물어 칸이 나옴(그동안 몰아서 묻지 않음)', !n0 && c0 <= 2 && t.th.includes('비번') && t.rows.every(r => r.t === want(r)), JSON.stringify([n0, c0, t.th])); await ctx.close(); }
  // ⑧ 대비
  for (const theme of ['day', 'dark']) { const { ctx, p } = await start('fo', 1280, 'ok', OK, FO, { theme });
    const c = await p.evaluate(() => { const L = s => { const v = s.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      return [...document.querySelectorAll('.ctpw')].map(e => { let q = e; while (q && /^rgba\(.*, 0\)$|transparent/.test(getComputedStyle(q).backgroundColor)) q = q.parentElement; const a = L(getComputedStyle(e).color), b = L(getComputedStyle(q || document.body).backgroundColor); return [(Math.max(a, b) + .05) / (Math.min(a, b) + .05), e.closest('tr').className, getComputedStyle(e).color, q && q.tagName + getComputedStyle(q).backgroundColor]; }).sort((a, b) => a[0] - b[0])[0]; });
    if (SHOT && theme === 'dark') await p.screenshot({ path: `${SHOT}/after-dark.png` });
    rec(`⑧ 대비 4.5 이상(${theme})`, c[0] >= 4.5, JSON.stringify(c)); await ctx.close(); }
  rec('⑦ 콘솔에 번호 없음 · 화면 오류 0', !logs.some(x => LEAK.test(x)) && !errs.length, errs.join(' | '));
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
