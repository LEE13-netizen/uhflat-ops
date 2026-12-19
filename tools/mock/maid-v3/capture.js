// 룸메이드 단순 화면 v3 시안 — "지금 화면" 캡처(2026-12-19, Ops 10기 지시 · 1단계 시안만). 화면 코드는 바꾸지 않는다.
//   tools/qa/ui-hk-day.js와 같은 흐름(가짜 자료 · 로컬 저장 · 서버 규칙 흉내)을 따라가며 단계마다 휴대폰 390px · 2배로 찍는다.
//   사용: run-all과 같은 로컬 시험판(8765, local.html)을 띄운 뒤  S=<시험 폴더> OUT=<그림 폴더> THEME=day|night LANG=ko|en node tools/mock/maid-v3/capture.js
//   run-all 목록에 넣지 않는다(시험이 아님). 실제 직원 이름 · 호수 배치 · 인스펙 항목 원문 · 손님 정보 없음 — 이름 · 항목은 지어낸 값.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const S = process.env.S, OUT = process.env.OUT || '.', THEME = process.env.THEME || 'day', LANG = process.env.LANG2 || 'ko';
const URL = 'http://127.0.0.1:8765/local.html', D = '2026-12-02';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const ROSTER = [['u-m', '가메이드', 'HK'], ['u-o', '나메이드', 'HK'], ['u-h', '다팀장', 'HK'], ['u-f', '마프론', 'FO']];
const V3 = require('../../qa/v3-rules.js'); const M = {};
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: devices['iPhone 13'].userAgent });
  await ctx.addInitScript(([s, th, lg]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', th); localStorage.setItem('opsFrameUi:lang', lg); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, THEME, LANG]);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  const P = await ctx.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); P.on('dialog', d => d.accept());
  await P.clock.install({ time: new Date(D + 'T10:00:00+09:00') });
  await P.goto(URL + '#hk'); await wait(700);
  const k = P.locator('#lock button:visible', { hasText: /키핑|Housekeeping/ }).first(); if (await k.count()) { await k.click(); await wait(500); }
  await P.addStyleTag({ content: '#conn{display:none!important}' });
  const TOASTOK = /09-|14-/;
  const meas = async name => { const scope = (await P.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open); })) ? '#dlg' : '#fsView';
    const a = await V3.audit(P, scope); const by = {}; a.items.forEach(i => { by[i.k] = (by[i.k] || 0) + 1; });
    const x = await P.evaluate(sc => { const root = document.querySelector(sc), H = innerHeight; const shown = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const lum = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * p[0] + .7152 * p[1] + .0722 * p[2]; };
      const bgOf = e => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255,255,255)'; };
      const ctr = e => { const a = lum(getComputedStyle(e).color), b = lum(bgOf(e)); if (a == null || b == null) return null; return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2); };
      const ctl = [...root.querySelectorAll('button, a[href], input:not([type=hidden]), select, summary')].filter(shown);
      const small = ctl.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44; }).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '(' + Math.round(e.getBoundingClientRect().height) + ')');
      const sizes = {}; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const low = [];
      while ((n = w.nextNode())) { const t = n.textContent.trim(); const el = n.parentElement; if (!t || !el || !shown(el)) continue; const fs = getComputedStyle(el).fontSize; sizes[fs] = (sizes[fs] || 0) + 1; const c = ctr(el); if (c != null && c < 4.5 && low.length < 8 && !low.some(l => l.startsWith(t.slice(0, 10)))) low.push(t.slice(0, 16) + ' ' + c); }
      const words = (root.innerText || '').replace(/\s+/g, '').length;
      return { ctl: ctl.length, small: small.slice(0, 8), smallN: small.length, fontKinds: Object.keys(sizes).length, fonts: Object.keys(sizes).sort((a, b) => parseFloat(b) - parseFloat(a)).join(' '), lowContrast: low, chars: words, hOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
    }, scope);
    M[name] = Object.assign({ scope, v3cand: a.cand, v3bad: a.bad, v3by: by }, x); };
  const shot = async (name, el) => { await P.evaluate(ok => { let s = document.getElementById('__noToast'); if (!ok) { if (!s) { s = document.createElement('style'); s.id = '__noToast'; s.textContent = '#opsToast{display:none!important}'; document.head.appendChild(s); } } else if (s) s.remove(); }, TOASTOK.test(name)); await meas(name); await wait(350); const f = `${OUT}/now-${name}-${THEME}${LANG === 'en' ? '-en' : ''}.png`; if (el) await P.locator(el).screenshot({ path: f }); else await P.screenshot({ path: f }); console.log('찍음', f); };
  const noDlg = async () => { await wait(300); await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await wait(150); };
  const paint = async () => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await wait(500); };
  const login = async o => { await P.evaluate(([o, R]) => {
    window.__roster = R.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() {} }, o);
    const n = document.getElementById('myName'); if (n) n.value = o.name; }, [o, ROSTER]); await paint(); };
  const info = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort() }; }, D);
  const [O1, O2, O3] = info.out, [S1, S2] = info.stay;
  // 가짜 인스펙 33항목 · 린넨 8품목(ui-hk-day.js와 같은 지어낸 값)
  const iids = await P.evaluate(async D => {
    const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(Array.from({ length: 33 }, (_, i) => `가짜 항목 ${String(i + 1).padStart(2, '0')}`).join('\n'))).cfg;
    [[0, '가짜 현관'], [3, '가짜 화장실'], [10, '가짜 조명'], [12, '가짜 침실'], [15, '가짜 부엌'], [18, '가짜 거실'], [21, '가짜 TV'], [24, '가짜 벽'], [27, '가짜 기타']].forEach(([i, z]) => { c = H.zoneFrom(c, c.items[i].id, z); });
    c.items.forEach((x, i) => { x.to = [4, 11, 19, 25].includes(i) ? 'fm' : i === 1 ? 'lost' : i === 30 ? 'note' : 'hk'; x.when = [1, 16, 17, 22, 26].includes(i) ? 'out' : i === 13 ? 'pre' : 'all'; });
    const doc = H.forSave(c, null, { on: true }, D); window.__guardRole = 'MG';
    await window.OPS.Store.set('linenCfg', H.DOC, doc);
    const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 }, 4: { large: 4, small: 4, bed: 2 } }, types, short: {} });
    window.__guardRole = ''; return doc.items.map(x => x.id); }, D);
  await P.evaluate(async ([D, O, SS]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
    const g = async id => (await St.get('roomSvc', D + '__' + id)) || null;
    for (const id of O) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); }
    window.__guardRole = 'FO'; await Sv.request(D, SS[0], await g(SS[0]), FO, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' });
    for (const id of [O[0], O[1], SS[0], SS[1]]) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', 'u-m'); }
    window.__guardRole = ''; }, [D, [O1, O2, O3], [S1, S2]]);
  await login({ uid: 'u-m', name: '가메이드', title: '룸메이드', homeB: 'main' }); await noDlg();
  await P.evaluate(() => scrollTo(0, 0));
  await shot('01-before-duty');
  await P.evaluate(() => { const e = document.querySelector('#fsView .fsduty [data-duty="start"]'); if (e) e.click(); }); await wait(800); await noDlg();
  await P.evaluate(() => scrollTo(0, 0)); await shot('02-mine');
  if (LANG === 'en') { await P.evaluate(id => document.querySelector(`[data-fsrow="${id}"] [data-svc="start"], [data-fsrow="${id}"] [data-work]`).click(), O1); await wait(700); await shot('04-work-linen-top'); fs.writeFileSync(`${OUT}/now-metrics-${THEME}-en.json`, JSON.stringify(M, null, 1)); await b.close(); return; }
  await P.locator('#fsView [data-fsall="2"]').first().click(); await wait(500);
  await P.evaluate(id => { const e = document.querySelector(`[data-fsrow="${id}"]`); if (e) e.scrollIntoView({ block: 'center' }); }, O3); await shot('03-takeover');
  await P.locator(`[data-fsrow="${O3}"] [data-svc="takeover"]`).click(); await wait(800); await noDlg();
  // 퇴실 방 O1 시작 → 청소 기록 창(린넨 단계)
  await P.locator(`[data-fsrow="${O1}"] [data-svc="start"], [data-fsrow="${O1}"] [data-work]`).first().click(); await wait(700);
  await shot('04-work-linen-top');
  for (const kk of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = P.locator(`#dlg [data-lnc="rc.${kk}.${kk === 'large' || kk === 'small' ? 2 : 1}"]`); if (await l.count()) await l.first().click(); }
  await P.locator('#dlg [data-lncsame="1"]').first().click(); await wait(150);
  const dirty = P.locator('#dlg [data-hkdirty]'); if (await dirty.count()) await dirty.first().click();
  await P.evaluate(() => { const d = document.getElementById('dlg'); [d, d.querySelector('.dlgb, #dlgBody')].forEach(x => { if (x) x.scrollTop = 99999; }); }); await shot('05-work-linen-filled');
  await P.locator('#dlg .wkend').click(); await wait(1000);
  await P.evaluate(() => { const d = document.getElementById('dlg'); [d, d.querySelector('#dlgBody')].forEach(x => { if (x) x.scrollTop = 0; }); }); await shot('06-work-insp-top');
  const openZ = async id => { for (let i = 0; i < 12 && !(await P.locator(`#dlg [data-inspa="ok.${id}"]`).count()); i++) { await P.evaluate(i => { const h = document.querySelectorAll('#dlg .ipzh')[i]; if (h && h.getAttribute('aria-expanded') !== 'true') h.click(); }, i); await wait(120); } };
  for (const i of [4, 1, 30]) { await openZ(iids[i]); await P.locator(`#dlg [data-inspa="bad.${iids[i]}"]`).click(); await wait(i === 4 ? 1200 : 300); }
  await P.evaluate(id => { const e = document.querySelector(`#dlg [data-inspa="bad.${id}"]`); if (e) e.scrollIntoView({ block: 'center' }); }, iids[4]); await shot('07-work-insp-problem');
  for (let i = 0; i < 12 && !(await P.locator(`#dlg [data-insplost="${iids[1]}"]`).count()); i++) { await P.evaluate(i => { const h = document.querySelectorAll('#dlg .ipzh')[i]; if (h && h.getAttribute('aria-expanded') !== 'true') h.click(); }, i); await wait(120); }
  await P.evaluate(id => { const e = document.querySelector(`#dlg [data-insplost="${id}"]`); if (e) e.scrollIntoView({ block: 'center' }); }, iids[1]); await shot('07b-work-insp-lost');
  await P.locator(`#dlg [data-insplost="${iids[1]}"]`).click(); await wait(800);
  await openZ(iids[30]); await P.fill(`#dlg [data-inspnote="${iids[30]}"]`, '가짜 특이 사항'); await wait(200);
  for (let i = 0; i < 80; i++) { const n = await P.evaluate(() => { const b = [...document.querySelectorAll('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])')].find(x => !x.closest('.ipr').classList.contains('bad')); if (b) { b.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 2; } return 0; }); if (!n) break; await wait(30); }
  await P.evaluate(() => { const d = document.getElementById('dlg'); [d, d.querySelector('#dlgBody')].forEach(x => { if (x) x.scrollTop = 99999; }); }); await shot('08-work-insp-end');
  await P.locator('#dlg .wkend').click(); await wait(1000); await noDlg();
  await P.evaluate(id => { const e = document.querySelector(`[data-fsrow="${id}"]`); if (e) e.scrollIntoView({ block: 'center' }); }, O1); await shot('09-inspwait-row');
  // 재실 방 S1 시작 → 청소 기록 창(재실)
  await P.locator(`[data-fsrow="${S1}"] [data-svc="start"], [data-fsrow="${S1}"] [data-work]`).first().click(); await wait(700);
  await shot('10-work-stay'); await noDlg();
  await P.locator('#fsView [data-fsopen="rep"]').click(); await wait(500); await shot('11-report');
  await noDlg(); await P.locator('#fsView [data-fsopen="help"]').click(); await wait(500); await shot('12-help'); await noDlg();
  await P.evaluate(() => scrollTo(0, document.body.scrollHeight)); await shot('13-bottom');
  await P.evaluate(() => scrollTo(0, 0)); await P.locator('#fsView [data-duty="end"]').first().click(); await wait(500); await shot('14-duty-end');
  fs.writeFileSync(`${OUT}/now-metrics-${THEME}${LANG === 'en' ? '-en' : ''}.json`, JSON.stringify(M, null, 1));
  console.log('화면 오류', errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.log('중단', e.message); process.exit(1); });
