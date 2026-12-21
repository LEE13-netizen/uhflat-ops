// 룸메이드 단순 화면 v7 맞춤 시안 — 그림 찍기(2026-12-21, Ops 11기 지시 · 1단계 시안만). 화면 코드(js · web)는 바꾸지 않는다.
//   실제 화면(local.html, run-all과 같은 시험판 · 가짜 자료)을 룸메이드 개인 계정으로 그린 뒤
//     "지금" = 그대로 / "새" = 시안 CSS(tools/mock/maid-v7/maid-v7.css)를 위에 한 장 덧씌움 — 기능 · 단추 · 순서 · 글자는 같은 화면 그대로.
//   사용: run-all 5단계와 같은 시험판을 8765에 띄운 뒤  S=<시험 폴더> OUT=<그림 폴더> node tools/mock/maid-v7/capture.js
//   run-all 목록에 넣지 않는다(시험이 아님). 이름 · 호수 · 메모는 지어낸 값, 손님 정보 없음.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const S = process.env.S, OUT = process.env.OUT || '.';
const URL = 'http://127.0.0.1:8765/local.html', D = '2026-12-02';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const CSS = fs.readFileSync(path.join(__dirname, 'maid-v7.css'), 'utf8');
const ROSTER = [['u-m', '가메이드', 'HK'], ['u-o', '나메이드', 'HK'], ['u-h', '다팀장', 'HK'], ['u-f', '마프론', 'FO']];
const wait = ms => new Promise(r => setTimeout(r, ms));
const M = {};
async function run(b, { dev, theme, lang }) {
  const ctx = await b.newContext(dev === 'pc' ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
    : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', userAgent: devices['iPhone 13'].userAgent });
  await ctx.addInitScript(([s, th, lg]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', th); localStorage.setItem('opsFrameUi:lang', lg); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, theme, lang]);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  const P = await ctx.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); P.on('dialog', d => d.accept());
  await P.clock.install({ time: new Date(D + 'T10:20:00+09:00') });
  await P.goto(URL + '#hk'); await wait(700);
  const k = P.locator('#lock button:visible', { hasText: /키핑|Housekeeping/ }).first(); if (await k.count()) { await k.click(); await wait(500); }
  await P.addStyleTag({ content: '#conn{display:none!important}#opsToast{display:none!important}#undoBar{display:none!important}' });
  const paint = async () => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await wait(500); };
  const login = async o => { await P.evaluate(([o, R]) => {
    window.__roster = R.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() {} }, o);
    const n = document.getElementById('myName'); if (n) n.value = o.name; }, [o, ROSTER]); await paint(); };
  const info = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
    const pick = (b, f) => Object.keys(r).filter(k => k.startsWith(b + '-') && f(r[k])).sort();
    return { out: pick('main', x => /퇴실/.test(x.stay || '')), stay: pick('main', x => x.stay === '연박'), annex: pick('annex', x => /퇴실|연박/.test(x.stay || '')) }; }, D);
  const [O1, O2, O3, O4] = info.out, [S1, S2, S3] = info.stay;
  // 가짜 인스펙 33항목 · 린넨 기준(maid-v3 시안과 같은 지어낸 값) → 시작한 방은 [청소 기록 ▶] · 청소 끝 방은 [인스펙 ▶](운영과 같은 갈래)
  await P.evaluate(async D => { const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(Array.from({ length: 33 }, (_, i) => `가짜 항목 ${String(i + 1).padStart(2, '0')}`).join('\n'))).cfg;
    window.__guardRole = 'MG'; await window.OPS.Store.set('linenCfg', H.DOC, H.forSave(c, null, { on: true }, D));
    const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 }, 4: { large: 4, small: 4, bed: 2 } }, types, short: {} }); window.__guardRole = ''; }, D);
  // 준비: 프론트 퇴실 · 재실 요청 → 부서장 배정(본관 6실 + 다른 동 2실 — 「다른 동에 내 담당 방」 띠 재현) → 메이드 진행
  await P.evaluate(async ([D, O, SS, AX]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
    const g = async id => (await St.get('roomSvc', D + '__' + id)) || null;
    for (const id of O.slice(0, 3)) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); }
    window.__guardRole = 'FO'; await Sv.request(D, SS[0], await g(SS[0]), FO, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' });
    for (const id of [O[0], O[1], O[2], SS[0], SS[1]]) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', 'u-m'); }
    { const M_ = { role: 'HK', name: '가메이드', uid: 'u-m' }; window.__guardRole = 'HK'; await Sv.start(D, O[1], await g(O[1]), M_); await Sv.cleaned(D, O[1], await g(O[1]), M_, {}); }
    for (const id of AX.slice(0, 2)) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', ''); }   // 다른 동(신관) 청소표 담당 이름만 같음 — 계정 id 없이
    window.__guardRole = ''; }, [D, [O1, O2, O3, O4], [S1, S2, S3], info.annex]);
  await login({ uid: 'u-m', name: '가메이드', title: '룸메이드', homeB: 'main' });
  await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await P.evaluate(() => { const e = document.querySelector('#fsView .fsduty [data-duty="start"], #fsView [data-duty="start"]'); if (e) e.click(); }); await wait(800);
  await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await wait(200);
  // 진행: O1 시작(청소 기록 ▶) · S2 끝 → 끝난 방 1, 그 뒤 새 배정 O4(「새로 배정됨」)
  await P.locator(`[data-fsrow="${O1}"] [data-svc="start"]`).first().click().catch(() => {}); await wait(700);
  await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await wait(200);
  await P.evaluate(async ([D, id, O4]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, HK = { role: 'HK', name: '다팀장', uid: 'u-h' }, FO = { role: 'FO', name: '마프론', uid: 'u-f' };
    const g = async i => (await St.get('roomSvc', D + '__' + i)) || null;
    window.__guardRole = 'FO'; await Sv.checkout(D, O4, await g(O4), FO, { no: O4.split('-')[1], b: 'main' });
    window.__guardRole = 'HK'; await Sv.setAsg(D, O4, await g(O4), HK, '가메이드', 'u-m'); window.__guardRole = ''; }, [D, S2, O4]);
  await paint(); await P.evaluate(() => scrollTo(0, 0));
  const tag = `${dev}-${theme}${lang === 'en' ? '-en' : ''}`;
  const measure = async () => P.evaluate(() => {
    const root = document.getElementById('fsView'); if (!root) return null;
    const shown = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const lum = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * p[0] + .7152 * p[1] + .0722 * p[2]; };
    const rgb = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const bgOf = e => { const st = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c[3] > 0) { st.push(c); if (c[3] >= 1) break; } } let b = [255, 255, 255]; if (st.length && st[st.length - 1][3] >= 1) b = st.pop().slice(0, 3); for (let i = st.length - 1; i >= 0; i--) { const a = st[i][3]; b = b.map((v, j) => st[i][j] * a + v * (1 - a)); } return `rgb(${b.map(Math.round).join(',')})`; };
    const ctl = [...root.querySelectorAll('button, a[href], summary')].filter(shown);
    const small = ctl.filter(e => e.getBoundingClientRect().height < 44).map(e => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '(' + Math.round(e.getBoundingClientRect().height) + ')');
    const low = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, minC = 99;
    while ((n = w.nextNode())) { const t = n.textContent.trim(), el = n.parentElement; if (!t || !el || !shown(el)) continue; const a = lum(getComputedStyle(el).color), bb = lum(bgOf(el)); if (a == null || bb == null) continue; const c = (Math.max(a, bb) + .05) / (Math.min(a, bb) + .05); minC = Math.min(minC, c); if (c < 4.5 && low.length < 6) low.push(t.slice(0, 14) + ' ' + c.toFixed(2)); }
    const over = [...root.querySelectorAll('*')].filter(e => shown(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.children.length === 0).map(e => e.textContent.trim().slice(0, 12)).slice(0, 5);
    return { ctl: ctl.length, small, minContrast: +minC.toFixed(2), low, hOverflow: document.documentElement.scrollWidth > innerWidth + 1, textOverflow: over, text: (() => { const c = root.cloneNode(true); c.querySelectorAll('.fsstep').forEach(e => e.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); })() };
  });
  const full = {};
  M[tag + '-now'] = await measure(); await P.screenshot(Object.assign({ path: `${OUT}/now-${tag}.png` }, full));
  await P.addStyleTag({ content: CSS });
  // 단계 점(시안): 2단계에서는 fsRow가 ctDots(OUT_STEPS · outCur)와 같은 값을 그린다. 여기서는 같은 규칙으로 흉내 — 퇴실 방만(재실은 단계 없음)
  await P.evaluate(D => { const S = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'), R = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
    const STEPS = [['pre', '퇴실 전'], ['wait', '퇴실 완료'], ['ing', '청소 중'], ['chk', '인스펙 대기'], ['ok', '입실 가능']], cur = s => s.done ? 'ok' : s.cleaned ? 'chk' : s.start ? 'ing' : s.co ? 'wait' : 'pre';
    const en = /한국어/.test((document.querySelector('[data-fslang]') || {}).textContent || '');
    const EN = { '퇴실 전': 'Not out', '퇴실 완료': 'Checked out', '청소 중': 'Cleaning', '인스펙 대기': 'Inspection', '입실 가능': 'Ready' };
    document.querySelectorAll('#fsView .fsrow[data-fsrow]').forEach(row => { const id = row.dataset.fsrow; if (!/퇴실/.test((R[id] || {}).stay || '')) return;
      const s = S[D + '__' + id] || {}, ci = STEPS.findIndex(z => z[0] === cur(s)), lab = en ? EN[STEPS[ci][1]] : STEPS[ci][1];
      const d = document.createElement('div'); d.className = 'fsstep'; d.innerHTML = `<span class="ctdots" role="img" aria-label="진행 ${ci + 1}/5 ${lab}">${STEPS.map((z, i) => `<i class="${i < ci ? 'past' : i === ci ? 'now cs-' + z[0] : ''}"></i>`).join('')}</span><b>${lab}</b><span>${ci + 1}/5</span>`;
      row.querySelector('.fsi').appendChild(d); }); }, D);
  await wait(400);
  M[tag + '-new'] = await measure(); await P.screenshot(Object.assign({ path: `${OUT}/new-${tag}.png` }, full));
  M[tag + '-same'] = M[tag + '-now'] && M[tag + '-new'] ? M[tag + '-now'].text === M[tag + '-new'].text && M[tag + '-now'].ctl === M[tag + '-new'].ctl : null;
  console.log(tag, '찍음 · 오류', errs.length, errs.slice(0, 2).join(' | '), '· away', info.annex.slice(0, 2).join(','));
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  for (const dev of ['phone', 'pc']) for (const theme of ['day', 'night']) await run(b, { dev, theme, lang: 'ko' });
  await run(b, { dev: 'phone', theme: 'day', lang: 'en' });
  for (const k in M) if (M[k] && M[k].text) M[k].text = M[k].text.slice(0, 400);
  fs.writeFileSync(`${OUT}/metrics.json`, JSON.stringify(M, null, 1));
  await b.close();
})().catch(e => { console.log('중단', e.message); process.exit(1); });
