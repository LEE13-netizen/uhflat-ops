// qa:skip 전체 자동 점검 도구(시험 판정이 아님 — 찾은 것을 표로 남김). 사용: bash tools/qa/run-all.sh --sweep
// 2026-12-17 대표 지시(Ops 9기 전달, 원문 "진행해줘"): 사람이 버튼을 하나씩 눌러 보지 않아도 되게, 직급마다 갈 수 있는 화면을 열고
//   보이는 버튼 · 링크를 차례로 모두 눌러 본다. 가짜 자료(로컬 시험 서버 · seed)만 쓴다 — 운영 DB · 실제 손님 값 없음, DB 변경 없음.
// 잡는 것(종류 = type):
//   pageerror(처리 안 된 예외) · console(콘솔 오류) · http(실패한 요청 4xx/5xx · 끊김) · noop(눌러도 화면 · 창 · 저장 · 요청 변화 0)
//   overflow(칸 밖으로 넘친 글 · 화면 밖으로 나간 요소 · 가로 스크롤) · perm(직급별 기대표와 다르게 보이는 버튼)
// 밖으로 나가는 것(구글 · 인쇄 · 내려받기 · 새 창 · 복사 · 푸시 권한)은 가로채서 "불렸는지"만 센다(ext). 실제로 나가지 않는다.
// 환경 변수: S = run-all 작업 폴더(seed.json) · QA_PORT(기본 8765) · QA_BROWSER = chromium | webkit
//   SWEEP_ROLES = 쉼표로 고른 직급 key(기본 전부) · SWEEP_BUDGET = 직급당 초(기본 240) · SWEEP_OUT = 결과 폴더(기본 tools/qa/out)
//   SWEEP_STRICT=1 이면 찾은 것(perm · pageerror · http)이 있을 때 종료 코드 1(기본은 늘 0 — 첫 단계는 표만 만든다)
const pw = require('playwright');
const fs = require('fs'), path = require('path');
const { localLibs } = require('./ui-common.js');
// SWEEP_V3=1 이면 화면 · 창마다 v3(디자인 기준 v2) 빠짐도 본다(tools/qa/v3-rules.js) → out/v3-summary*.md
const V3 = process.env.SWEEP_V3 === '1' ? require('./v3-rules.js') : null;
const S = process.env.S, PORT = process.env.QA_PORT || '8765', BASE = `http://127.0.0.1:${PORT}/local.html`;
const BROWSER = (process.env.QA_BROWSER || 'chromium').toLowerCase();
// SWEEP_THEME = day(기본) | night — 머리줄 [주간 모드 | 다크 모드] 중 고른 상태로 돈다(opsFrameUi:theme, 이 기기 저장)
const THEME = process.env.SWEEP_THEME === 'night' ? 'night' : 'day';
const SFX = (BROWSER === 'chromium' ? '' : '-' + BROWSER) + (THEME === 'night' ? '-dark' : '');
const BUDGET = Number(process.env.SWEEP_BUDGET || 240) * 1000;
const OUT = process.env.SWEEP_OUT || path.join(__dirname, 'out');
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const TIME = '2026-12-02T10:00:00+09:00';
const PER_SIG = 3, PER_SCREEN = 45, PER_DIALOG = 14, MAX_DIALOGS = 20;

// ---------- 직급(가짜 계정) ----------
// 관리 부서: 지금 코드(web/auth.js)는 OWNER가 아닌 관리(MG) 계정을 프론트로 바꿔 넣는다 → 프론트 부서장과 같은 화면이라 따로 돌리지 않음(표에 적음)
const ROLES = [
  { key: 'fo_staff', name: '프론트 직원', hash: 'fo', auth: { dept: 'FO', role: 'staff' } },
  { key: 'fo_head', name: '프론트 부서장', hash: 'fo', auth: { dept: 'FO', role: 'dept_admin', head: true, admin: true } },
  { key: 'fo_lead', name: '책임 매니저(프론트)', hash: 'fo', auth: { dept: 'FO', role: 'staff', lead: true } },
  { key: 'hk_maid', name: '키핑 메이드', hash: 'hk', mobile: true, auth: { dept: 'HK', role: 'staff', title: '룸메이드', homeB: 'main', hbKnown: true } },
  { key: 'hk_houseman', name: '하우스맨', hash: 'hk', mobile: true, auth: { dept: 'HK', role: 'staff', title: '하우스맨', homeB: 'main', hbKnown: true } },
  { key: 'hk_head', name: '키핑 부서장', hash: 'hk', auth: { dept: 'HK', role: 'dept_admin', head: true, admin: true, homeB: 'main', hbKnown: true } },
  { key: 'fm', name: '시설 직원', hash: 'fm', mobile: true, auth: { dept: 'FM', role: 'staff' } },
  { key: 'owner', name: 'SYSTEM OWNER', hash: 'mg', auth: { dept: 'MG', role: 'super_admin', owner: true, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] } },
  { key: 'shared_fo', name: '공용 PIN(프론트)', hash: 'fo', auth: { kind: 'legacy', dept: 'FO', label: '프론트 공용' } }
];
// ---------- 직급별 기대표(대표 결정 근거가 CLAUDE.md에 있는 것만) ----------
//   see = 이 직급에게 보여야 하는지(true/false). 보이는데 false면 "권한 밖 노출", 안 보이는데 true면 "있어야 할 버튼 없음"
const HEADS = ['fo_head', 'hk_head', 'owner'];
const RULES = [
  { id: '#settleMonthLink', what: '월 정산(결정 76 · 82: OWNER · 책임 매니저 · 프론트/관리 부서장만)', see: r => ['owner', 'fo_head', 'fo_lead'].includes(r) },
  { id: '#settleDbLink', what: 'DB 명단(결정 76 · 82: 프론트 직원 개인 계정 · 키핑/시설 제외)', see: r => /^fo_|^owner$/.test(r), only: 'hide' },
  { id: '#settleLink', what: '일일 정산(결정 76 · 82: 키핑 · 시설 제외)', see: r => !/^hk_|^fm$/.test(r), only: 'hide' },
  { id: '#settleCleanLink', what: '청소 정산(결정 76 · 82: 키핑 · 시설 제외 — 키핑 부서장은 「청소 · 세탁 정산」 따로)', see: r => !/^hk_maid$|^hk_houseman$|^fm$/.test(r), only: 'hide' },
  { id: '#auditBtn', what: '감사 로그(결정 139: OWNER · 부서장만, 책임 매니저 · 일반 직원 · 공용 PIN 못 봄)', see: r => HEADS.includes(r), only: 'hide' },
  { tab: 'naudit', what: '월정산 · 특이사항 메뉴(결정 76: 월 정산 범위)', see: r => ['owner', 'fo_head', 'fo_lead'].includes(r), only: 'hide' }
];
// 누르지 않는 것: 화면을 잠그거나(로그인 끊김) 언어 · 글자 크기처럼 이후 모든 화면을 바꾸는 것은 따로 한 번만 누르고 되돌린다
const SKIP_IDS = new Set(['lockBtn', 'menuBtn', 'sideX', 'dlgX']);
const SKIP_TEXT = /로그아웃|Log ?out|잠그기|화면 잠금|계정 바꾸기/;
// 한 번 누르면 이후 모든 화면이 바뀌는 단추(언어 · 밝기 · 글자 크기): 누른 뒤 한 번 더 눌러 되돌린다(안 하면 다음 화면이 영어로 점검됨)
const TOGGLE_IDS = new Set(['langBtn', 'themeBtn', 'sizeBtn']);
const isToggle = c => TOGGLE_IDS.has(c.id) || /data-fslang|data-fssnd/.test(c.sel || '');


async function newPage(browser, role) {
  const ctx = await browser.newContext(role.mobile ? { ...pw.devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true });
  await ctx.addInitScript(t => { try { localStorage.setItem('opsFrameUi:theme', t); } catch (e) {} }, THEME);
  await ctx.addInitScript(([s, auth]) => {
    try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {}
    try { if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {}
    // 밖으로 나가는 것 가로채기(불렸는지만 셈)
    window.__ext = [];
    const ext = (k, v) => window.__ext.push(k + (v ? ':' + String(v).slice(0, 60) : ''));
    window.open = (u) => { ext('open', u); return null; };
    window.print = () => ext('print');
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => ext('clipboard', (t || '').length), readText: async () => '' }, configurable: true }); } catch (e) {}
    try { document.execCommand = (c) => { ext('execCommand', c); return true; }; } catch (e) {}
    try { if (window.Notification) window.Notification.requestPermission = async () => { ext('push'); return 'denied'; }; } catch (e) {}
    window.__sweepAuth = auth;
  }, [seed, Object.assign({ kind: 'personal', uid: 'u-sweep', name: '점검계정', owner: false, head: false, lead: false, admin: false, lock() { window.__locked = 1; } }, role.auth, { allowed: role.auth.allowed || [role.auth.dept] })]);
  await localLibs(ctx);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(TIME) });
  const ev = { errs: [], http: [], req: 0, ext: [] };
  page.on('console', m => { if (m.type() !== 'error') return; let t = m.text().slice(0, 220); if (/Failed to load resource/.test(t)) { const u = (m.location() || {}).url || ev.lastFail || ''; t += ' — ' + u.slice(0, 100); if (u && !u.startsWith('http://127.0.0.1')) t += ' (바깥 주소: 점검이 막은 것 — 실제 화면 문제인지 따로 확인)'; } ev.errs.push({ k: 'console', t }); });
  page.on('pageerror', e => ev.errs.push({ k: 'pageerror', t: (e.message || String(e)).slice(0, 220) }));
  page.on('dialog', d => { ev.ext.push('dialog:' + d.type()); d.accept().catch(() => {}); });
  page.on('download', d => { ev.ext.push('download:' + d.suggestedFilename()); d.cancel().catch(() => {}); });
  page.on('request', () => { ev.req++; });
  page.on('requestfailed', r => { ev.lastFail = r.url().slice(0, 100); const u = r.url(); if (u.startsWith('http://127.0.0.1')) ev.http.push({ u: u.replace(/^https?:\/\/[^/]+/, '').slice(0, 120), s: 'failed ' + ((r.failure() || {}).errorText || '') }); });
  page.on('response', r => { const u = r.url(); if (r.status() >= 400 && u.startsWith('http://127.0.0.1')) ev.http.push({ u: u.replace(/^https?:\/\/[^/]+/, '').slice(0, 120), s: r.status() }); });
  // 바깥 주소(구글 · 글꼴 · CDN 등)는 나가지 않고 기록만
  await page.route(u => !String(u).startsWith('http://127.0.0.1'), route => {
    // 엑셀 도구(xlsx · jszip)는 ui-common의 localLibs가 점검 폴더 사본으로 준다 — 그쪽으로 넘김
    if (/cdnjs\.cloudflare\.com\/ajax\/libs\/(xlsx|jszip)\//.test(route.request().url())) return route.fallback();
    ev.ext.push('net:' + route.request().url().replace(/^https?:\/\//, '').slice(0, 60)); return route.abort(); });
  return { ctx, page, ev };
}

async function login(page, role) {
  await page.goto(BASE + '#' + role.hash); await page.waitForTimeout(500);
  const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role.hash];
  const pick = page.locator('#lock button:visible', { hasText: NAME }).first();
  if (await pick.count()) { await pick.click().catch(() => {}); await page.waitForTimeout(300); }
  await page.evaluate(() => {
    const a = Object.assign({}, window.__sweepAuth); a.lock = () => { window.__locked = 1; };
    window.OPS.Auth = a;
    if (!window.OPS.SB) {
      const q = { select() { return q; }, eq() { return q; }, in() { return q; }, order() { return q; }, gte() { return q; }, lte() { return q; }, limit() { return q; },
        maybeSingle() { return Promise.resolve({ data: null, error: null }); }, single() { return Promise.resolve({ data: null, error: null }); }, then(f) { return Promise.resolve({ data: [], error: null }).then(f); } };
      window.OPS.SB = { from: () => q, rpc: async () => ({ data: null, error: { message: '점검: 서버 없음' } }) };
    }
    const n = document.getElementById('myName'); if (n && !n.value) n.value = a.name || '';
    // 2026-12-17 local.html에는 로그인 화면(web/auth.js)이 없다 — auth.js가 개인 계정에 만드는 머리줄 [PIN 변경]을 대역으로 두고(누르면 "불렸음"만 셈),
    //   직원 창 서버 함수(OPS.callFn)는 빈 답. 설정 [내 PIN 바꾸기] · [가입 승인] · [직원 목록]이 "반응 없음"으로 잘못 잡히지 않게(실제 동작은 가짜 로그인 서버로 확인함)
    if (!window.OPS.callFn) window.OPS.callFn = async () => ({ status: 200, data: { me: { user_id: a.uid, role: a.owner ? 'super_admin' : a.head ? 'dept_admin' : 'staff', dept_id: null, name: a.name }, staff: [], items: [], counts: {}, batches: [] } });
    if (a.kind === 'personal' && ![...document.querySelectorAll('button')].some(x => x.textContent.trim() === 'PIN 변경')) {
      const pb = document.createElement('button'); pb.type = 'button'; pb.textContent = 'PIN 변경'; pb.hidden = true; pb.dataset.sweepStub = '1';
      pb.addEventListener('click', () => (window.__ext || []).push('pin-dialog')); document.body.appendChild(pb);
    }
  });
  await page.addScriptTag({ url: BASE.replace(/local\.html$/, '') + 'web/staff.js' }).catch(() => {});   // 직원 창([data-staffopen]) — 업무 화면이 실제로 싣는 파일 그대로
  // 다시 그리기(로그인 정보가 들어간 뒤 화면을 새로 그림)
  await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }).catch(() => {});
  await page.waitForTimeout(500);
  // 메이드: 가짜 자료에 담당 방이 없으면 화면에 누를 것이 거의 없다 → 본관 퇴실 4 · 연박 2방을 이 점검 계정에 배정(키핑 부서장 이름으로, 가짜 자료)
  if (role.key === 'hk_maid') await page.evaluate(async D => {
    const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
    const ids = Object.keys(r).filter(k => k.startsWith('main-')).sort(), out = ids.filter(k => /퇴실/.test(r[k].stay)).slice(0, 4), st = ids.filter(k => r[k].stay === '연박').slice(0, 2);
    const g = window.__guardRole; window.__guardRole = 'HK';
    for (const id of out.concat(st)) { const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null; await window.OPS.Svc.setAsg(D, id, cur, { role: 'HK', name: '점검부서장', uid: 'u-hkh' }, '점검계정', 'u-sweep').catch(() => {}); }
    window.__guardRole = g || '';
  }, TIME.slice(0, 10)).catch(() => {});
  // 시설: 가짜 자료에 시설 업무가 없으면 첫 화면에 누를 것이 거의 없다 → 본관 수리 3건(일반 · 긴급 · 다른 동)을 프론트 이름으로 만든다(가짜 자료)
  if (role.key === 'fm') await page.evaluate(async () => {
    const g = window.__guardRole; window.__guardRole = 'FO';
    const by = { role: 'FO', name: '점검프론트', uid: 'u-fo' };
    for (const [no, b, pr] of [['1203', 'main', '일반'], ['1507', 'main', '긴급'], ['803', 'annex', '일반']])
      await window.OPS.Core.createTask({ kind: 'repair', toDept: 'FM', title: no + ' 점검 수리(가짜)', room: no, building: b, roomId: b + '-' + no, priority: pr }, by).catch(() => {});
    window.__guardRole = g || '';
  }).catch(() => {});
  // 휴대폰 단순 화면(메이드 · 시설): 근무 시작(담당 동)을 먼저 눌러야 방 목록 · 단계 단추가 나온다 — 받기 창이 뜨면 [확인했습니다]
  if (role.mobile) {
    await page.evaluate(b => { const x = document.querySelector('[data-duty="start"][data-dutyb="' + b + '"]') || document.querySelector('[data-duty="start"]'); if (x) x.click(); }, role.auth.homeB || 'main').catch(() => {});
    await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (!d) return; const ok = [...d.querySelectorAll('button')].find(b => /확인했습니다|Got it|시작|Start/.test(b.innerText)); if (ok) ok.click(); }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await closeAll(page);
}

const closeAll = page => page.evaluate(() => {
  document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
  document.querySelectorAll('.sp-panel.open, #auditPanel.open').forEach(p => p.classList.remove('open'));
  const sp = document.getElementById('staffPanel'); if (sp && !sp.hidden) { const x = sp.querySelector('[data-sp="close"]'); if (x) x.click(); else sp.hidden = true; }   // 직원 창(web/staff.js)은 dialog가 아님
  const side = document.querySelector('#side.open, aside.open'); if (side) side.classList.remove('open');
}).catch(() => {});

// 화면 상태 지문: 글 · 열린 창 · 저장소 · 주소 · 체크 상태
const sig = page => page.evaluate(() => {
  let ls = ''; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^opsFrame:v1:/.test(k)) ls += k + (localStorage.getItem(k) || '').length; } } catch (e) {}
  const chk = [...document.querySelectorAll('input, select, textarea')].map(e => (e.type === 'checkbox' || e.type === 'radio') ? (e.checked ? 1 : 0) : (e.value || '').length + ':' + (e.value || '').slice(0, 20)).join('|');
  const body = document.body.innerText || ''; let h = 0; for (let i = 0; i < body.length; i++) h = (h * 31 + body.charCodeAt(i)) | 0;
  const open = [...document.querySelectorAll('dialog[open], .open, .on, .active, .sel, .cur, .is-on, [aria-checked="true"], [aria-expanded="true"], [aria-pressed="true"], [aria-selected="true"], [aria-current]')].map(e => e.tagName + (e.id || '') + [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name + a.value).join('') + (e.innerText || '').slice(0, 12)).join('|');
  const sc = Math.round(window.scrollY) + ',' + [...document.querySelectorAll('#view, main, .scroll, dialog[open] .dlg')].map(e => Math.round(e.scrollTop)).join(',');
  return { t: body.length + ':' + h, sc, ls, chk, open, h: location.href, ext: (window.__ext || []).length };
}).catch(() => null);
const same = (a, b) => a && b && a.t === b.t && a.sc === b.sc && a.ls === b.ls && a.chk === b.chk && a.open === b.open && a.h === b.h && a.ext === b.ext;

// 지금 보이는 누를 것 목록(같은 모양은 PER_SIG개까지만 — 객실 판 같은 수백 칸을 줄임)
const listControls = (page, scope) => page.evaluate(([scope, PER_SIG]) => {
  const root = scope ? document.querySelector(scope) : document;
  if (!root) return [];
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden],[inert]'); };
  const els = [...root.querySelectorAll('button, a[href], [role=button], [role=tab], summary, input[type=checkbox], input[type=radio]')]
    .filter(e => vis(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true');
  const seen = {}, out = [];
  els.forEach((e, i) => {
    const txt = (e.innerText || e.getAttribute('aria-label') || e.title || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const dk = [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name).sort().join(',');
    const shape = e.tagName + '|' + (e.className || '').toString().split(/\s+/).filter(c => !/on|act|sel|cur/.test(c)).sort().join('.') + '|' + dk + '|' + (/\d{3,}/.test(txt) ? '#' : txt);
    seen[shape] = (seen[shape] || 0) + 1; if (seen[shape] > PER_SIG) return;
    const attrs = [...e.attributes].filter(a => a.name.startsWith('data-') || a.name === 'id' || a.name === 'name').map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
    const on = e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-current') || /(^|\s)(on|active|sel|cur|is-on)(\s|$)/.test((e.className || '').toString());
    out.push({ on, i, tag: e.tagName.toLowerCase(), id: e.id || '', txt, sel: attrs ? e.tagName.toLowerCase() + attrs : '', shape, ext: e.tagName === 'A' && /^https?:/.test(e.getAttribute('href') || '') && !(e.getAttribute('href') || '').includes('127.0.0.1') });
  });
  return out;
}, [scope || '', PER_SIG]).catch(() => []);

// 찾아서 누르기: 고유 선택자가 있으면 그것, 없으면 같은 글 · 같은 순서
async function clickCtl(page, c, scope) {
  return page.evaluate(([c, scope]) => {
    const root = scope ? document.querySelector(scope) : document; if (!root) return false;
    let e = null;
    if (c.sel) { const all = [...root.querySelectorAll(c.sel)]; e = all.find(x => (x.innerText || x.getAttribute('aria-label') || x.title || x.value || '').trim().replace(/\s+/g, ' ').slice(0, 40) === c.txt) || all[0]; }
    if (!e) e = [...root.querySelectorAll(c.tag)].find(x => (x.innerText || x.getAttribute('aria-label') || x.title || x.value || '').trim().replace(/\s+/g, ' ').slice(0, 40) === c.txt);
    if (!e) return false;
    if (e.tagName === 'A' && e.target === '_blank') { (window.__ext || []).push('newtab:' + (e.getAttribute('href') || '').slice(0, 60)); return 'ext'; }
    const tt = document.getElementById('opsToast'); if (tt) { tt.textContent = ''; tt.className = 'opstoast'; }
    // 브라우저 기본 확인(필수 칸 비움): 말풍선은 화면 글이 아니라 지문에 안 잡힘 → '반응 있음(필수 칸 안내)'으로 셈
    const f = e.form || e.closest('form');
    if (f && (e.type === 'submit' || (e.tagName === 'BUTTON' && !e.getAttribute('type'))) && !f.noValidate && !f.checkValidity()) { (window.__ext || []).push('validation'); e.click(); return 'ext'; }
    e.click(); return true;   // 화면 이동(scrollIntoView)은 하지 않음 — 스크롤도 '반응'으로 세기 때문
  }, [c, scope || '']).catch(() => false);
}

// 넘침 검사: 가로 스크롤 · 칸 밖 글 · 화면 밖 요소
const overflow = page => page.evaluate(() => {
  const out = [], W = innerWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push('가로 스크롤 ' + document.documentElement.scrollWidth + 'px > ' + W + 'px');
  const scroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX)) return true; } return false; };
  const lab = e => (e.id ? '#' + e.id + ' ' : '') + (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  let n = 0;
  for (const e of document.querySelectorAll('button, .chip, .tag, .badge, td, th, label, .kd, .pill, h1, h2, h3, h4, .rm, .room, li > b, .meta')) {
    if (n >= 8) break;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0) continue;
    const s = getComputedStyle(e); if (s.visibility === 'hidden') continue;
    if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && s.textOverflow !== 'ellipsis' && /(hidden|clip)/.test(s.overflowX) && !scroller(e)) { out.push('칸 밖 글: ' + lab(e)); n++; continue; }
    if (r.right > W + 2 && !scroller(e) && !e.closest('#side, aside, [aria-hidden="true"]')) { out.push('화면 밖: ' + lab(e) + ' (right ' + Math.round(r.right) + ')'); n++; }
  }
  return out;
}).catch(() => []);

async function sweepRole(browser, role) {
  const t0 = Date.now(), find = [], screens = [], v3 = [];
  const add = (type, screen, control, detail) => find.push({ type, screen, control, detail });
  const { ctx, page, ev } = await newPage(browser, role);
  await login(page, role);
  const left = () => BUDGET - (Date.now() - t0);
  const drain = () => { const e = ev.errs.splice(0), h = ev.http.splice(0), x = ev.ext.splice(0); return { e, h, x }; };
  const ensure = async () => {
    const ok = await page.evaluate(() => location.pathname.endsWith('/local.html') && !!(window.OPS && window.OPS.Auth) && !window.__locked).catch(() => false);
    if (!ok) { await login(page, role); return false; } return true;
  };
  // 갈 수 있는 화면 = 메뉴(data-tab). 단순 화면(룸메이드 · 시설 휴대폰 등)은 메뉴가 없어 첫 화면 하나
  const tabs = await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m && m.offsetParent) m.click(); return [...new Set([...document.querySelectorAll('#side [data-tab], aside [data-tab], nav [data-tab]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.dataset.tab))]; }).catch(() => []);
  await closeAll(page);
  const visibleNow = async () => page.evaluate(() => {
    const m = document.getElementById('menuBtn'); if (m && m.offsetParent) m.click();
    const ids = [...document.querySelectorAll('[id]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }).map(e => '#' + e.id);
    const acct = document.getElementById('whoBtn'); if (acct) acct.click();
    const ids2 = [...document.querySelectorAll('#acctDD [id], .acct [id]')].filter(e => e.getBoundingClientRect().width > 0).map(e => '#' + e.id);
    const tb = [...document.querySelectorAll('[data-tab]')].filter(e => e.getBoundingClientRect().width > 0).map(e => 'tab:' + e.dataset.tab);
    return [...new Set(ids.concat(ids2, tb))];
  }).catch(() => []);
  // ① 권한: 첫 화면 + 메뉴 + 계정 창에서 보이는 것을 기대표와 비교
  const seen = new Set(await visibleNow()); await closeAll(page);
  for (const r of RULES) {
    const has = r.id ? seen.has(r.id) : seen.has('tab:' + r.tab), want = r.see(role.key);
    if (has && !want) add('perm', '메뉴 · 계정 창', r.id || 'tab:' + r.tab, '권한 밖인데 보임 — ' + r.what);
    if (!has && want && r.only !== 'hide') add('perm', '메뉴 · 계정 창', r.id || 'tab:' + r.tab, '보여야 하는데 없음 — ' + r.what);
  }
  drain();
  const goTab = async tab => { await ensure(); await closeAll(page); if (!tab) return true; return page.evaluate(t => { const e = [...document.querySelectorAll('[data-tab="' + t + '"]')].find(x => x.closest('#side, aside, nav')) || document.querySelector('[data-tab="' + t + '"]'); if (!e) return false; e.click(); return true; }, tab).then(async ok => { await page.waitForTimeout(350); await closeAll(page); return ok; }).catch(() => false); };
  const dialogsDone = new Set();
  const onlyTabs = (process.env.SWEEP_TABS || '').split(',').filter(Boolean);
  const screenList = (tabs.length ? tabs : ['']).filter(t => !onlyTabs.length || onlyTabs.includes(t));
  for (const tab of screenList) {
    if (left() < 5000) { add('note', tab || '첫 화면', '', '시간 한도로 이 화면부터 건너뜀'); break; }
    const scName = tab || '첫 화면';
    if (!(await goTab(tab))) { add('noop', scName, 'tab:' + tab, '메뉴 항목을 찾지 못함'); continue; }
    drain();
    for (const o of await overflow(page)) add('overflow', scName, '', o);
    if (V3) v3.push(Object.assign({ screen: scName }, await V3.audit(page, null)));
    const ctls = (await listControls(page)).filter(c => !SKIP_IDS.has(c.id) && !SKIP_TEXT.test(c.txt) && !(c.sel || '').includes('data-tab'));
    let clicked = 0;
    screens.push({ screen: scName, controls: ctls.length });
    for (const c of ctls.slice(0, PER_SCREEN)) {
      if (left() < 4000) break;
      await goTab(tab); drain();
      const before = await sig(page);
      const r = await clickCtl(page, c, '');
      if (!r) continue;
      clicked++;
      await page.waitForTimeout(r === 'ext' ? 50 : 330);
      const after = await sig(page), d = drain();
      if (isToggle(c)) { await clickCtl(page, c, ''); await page.waitForTimeout(250); drain(); }
      if (process.env.SWEEP_DEBUG && c.txt.includes(process.env.SWEEP_DEBUG)) console.log('DEBUG', c, r, JSON.stringify(before).slice(0, 300), JSON.stringify(after).slice(0, 300));
      const ctlName = (c.id ? '#' + c.id + ' ' : '') + (c.txt || c.sel || c.tag);
      d.e.forEach(x => add(x.k, scName, ctlName, x.t));
      d.h.forEach(x => add('http', scName, ctlName, x.s + ' ' + x.u));
      const extN = d.x.filter(x => !/^net:/.test(x)).length;
      if (r !== 'ext' && !extN && !d.e.length && same(before, after) && c.tag !== 'input' && !c.on) add('noop', scName, ctlName, '눌러도 화면 · 창 · 저장 · 주소 변화 없음');
      // 창이 열렸으면: 처음 보는 창이면 넘침 검사 + 창 안 버튼을 한 번씩(다시 열어 가며)
      const dlg = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (!d) return null; const h = d.querySelector('h2,h3,.dh,header'); return (h ? h.innerText : d.innerText).trim().replace(/\s+/g, ' ').slice(0, 40); }).catch(() => null);
      if (dlg && !dialogsDone.has(dlg) && dialogsDone.size < MAX_DIALOGS && left() > 15000) {
        dialogsDone.add(dlg);
        const dn = scName + ' › ' + dlg;
        for (const o of await overflow(page)) add('overflow', dn, '', o);
        if (V3) v3.push(Object.assign({ screen: dn }, await V3.audit(page, 'dialog[open]')));
        const inner = (await listControls(page, 'dialog[open]')).filter(x => !SKIP_IDS.has(x.id) && !SKIP_TEXT.test(x.txt));
        const dsc = { screen: dn, controls: inner.length, clicked: 0 }; screens.push(dsc);   // 창 안에서 실제로 누른 수도 셈(표의 '누른 것'에 들어감)
        for (const ic of inner.slice(0, PER_DIALOG)) {
          if (left() < 8000) break;
          await goTab(tab); await clickCtl(page, c, ''); await page.waitForTimeout(300); drain();
          if (!(await page.evaluate(() => !!document.querySelector('dialog[open]')).catch(() => false))) break;
          const b2 = await sig(page), r2 = await clickCtl(page, ic, 'dialog[open]');
          if (!r2) continue;
          dsc.clicked++;
          await page.waitForTimeout(330);
          const a2 = await sig(page), d2 = drain(), nm = (ic.id ? '#' + ic.id + ' ' : '') + (ic.txt || ic.sel || ic.tag);
          d2.e.forEach(x => add(x.k, dn, nm, x.t)); d2.h.forEach(x => add('http', dn, nm, x.s + ' ' + x.u));
          if (r2 !== 'ext' && !d2.x.filter(x => !/^net:/.test(x)).length && !d2.e.length && same(b2, a2) && ic.tag !== 'input' && !ic.on) add('noop', dn, nm, '눌러도 화면 · 창 · 저장 · 주소 변화 없음');
        }
      }
    }
    const sc = screens.find(s => s.screen === scName); if (sc) sc.clicked = clicked;
  }
  await ctx.close();
  // 같은 것 묶기(같은 종류 · 화면 · 버튼 · 내용)
  const uniq = {}; find.forEach(f => { const k = [f.type, f.screen, f.control, f.detail].join('|'); uniq[k] = uniq[k] ? (uniq[k].n++, uniq[k]) : Object.assign({ n: 1 }, f); });
  return { role: role.key, name: role.name, browser: BROWSER, seconds: Math.round((Date.now() - t0) / 1000), screens, findings: Object.values(uniq), v3 };
}

// v3 빠짐: 직급 밖 화면(로그인 · 잠금 · 정산 4화면)도 한 번씩 본다 — 정산은 상세 등급(?grade=detail, 가짜 자료).
//   gate.html(회원가입 · 서버 로그인)은 바깥 주소(Supabase)를 막은 시험 서버에서 '불러오는 중'에 멈춰 빼고, 서약 · 회원가입은 ui-pledge 등 화면 시험 몫
async function v3Extra(browser, all) {
  const pages = [['로그인 · 잠금 화면(부서 고르기 · PIN)', 'local.html#fo'], ['정산 · DB 명단', 'settle/db.html?grade=detail'], ['정산 · 청소', 'settle/clean.html?grade=detail'], ['정산 · 일일', 'settle/index.html?grade=detail'], ['정산 · 월', 'settle/month.html?grade=detail']];
  const res = { role: 'pages', name: '직급 밖 화면', screens: [], findings: [], v3: [] };
  for (const [nm, u, kind] of pages) {
    for (const mobile of [false, true]) {
      const ctx = await browser.newContext(mobile ? { ...pw.devices['iPhone 13'], locale: 'ko-KR' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR' });
      await ctx.addInitScript(t => { try { localStorage.setItem('opsFrameUi:theme', t); } catch (e) {} }, THEME);
      await localLibs(ctx);
      const page = await ctx.newPage();
      await page.route(x => !String(x).startsWith('http://127.0.0.1'), r => /cdnjs\.cloudflare\.com\/ajax\/libs\/(xlsx|jszip)\//.test(r.request().url()) ? r.fallback() : r.abort());
      await page.goto(BASE.replace('local.html', '') + u).catch(() => {}); await page.waitForTimeout(1200);
      res.v3.push(Object.assign({ screen: nm + (mobile ? ' (휴대폰)' : ' (PC)') }, await V3.audit(page, null)));
      await ctx.close();
    }
  }
  all.push(res);
}
function v3Summary(all) {
  const cell = s => String(s || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 80);
  const rows = []; all.forEach(r => (r.v3 || []).forEach(x => rows.push(Object.assign({ who: r.name }, x))));
  const pct = x => x.cand ? Math.round(100 * (x.cand - x.bad) / x.cand) : 100;
  const tot = rows.reduce((a, x) => [a[0] + x.cand, a[1] + x.bad], [0, 0]);
  const byK = {}; rows.forEach(x => x.items.forEach(i => { byK[i.k] = (byK[i.k] || 0) + 1; }));
  let md = `# v3 적용 빠짐 표 (${BROWSER} · ${THEME === 'night' ? '다크 모드' : '주간 모드'})\n\n가짜 자료 · 로컬 시험 서버. 도구: tools/qa/sweep-buttons.js + tools/qa/v3-rules.js(규칙 설명은 그 파일 머리). 판정이 아니라 표.\n`;
  md += `적용률 = 규칙에 걸리지 않은 요소 ÷ 본 요소(글이 있거나 바탕 · 테두리 · 그림자가 있는 보이는 요소).\n\n**전체 ${tot[0] ? Math.round(100 * (tot[0] - tot[1]) / tot[0]) : 100}%** (본 요소 ${tot[0]} · 걸린 요소 ${tot[1]}) · 이유별 ${Object.keys(V3.KO).filter(k => byK[k]).map(k => V3.KO[k] + ' ' + byK[k]).join(' · ')}\n\n`;
  md += `## 화면별 적용률(낮은 순)\n\n| 직급 | 화면 · 창 | 적용률 | 본 요소 | 걸린 요소 | 많은 이유 |\n|---|---|---|---|---|---|\n`;
  rows.slice().sort((a, b) => pct(a) - pct(b)).forEach(x => { const c = {}; x.items.forEach(i => { c[i.k] = (c[i.k] || 0) + 1; }); md += `| ${cell(x.who)} | ${cell(x.screen)} | ${pct(x)}% | ${x.cand} | ${x.bad} | ${Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 3).map(k => V3.KO[k] + ' ' + c[k]).join(' · ')} |\n`; });
  md += `\n## 요소 목록(화면 · 이유 · 요소 모양별로 묶음, 많은 순 300줄)\n\n| 직급 | 화면 · 창 | 이유 | 요소 | 예시 글 | 개수 |\n|---|---|---|---|---|---|\n`;
  const list = []; rows.forEach(x => V3.group(x.items).forEach(g => list.push(Object.assign({ who: x.who, screen: x.screen }, g))));
  list.sort((a, b) => b.n - a.n).slice(0, 300).forEach(g => { md += `| ${cell(g.who)} | ${cell(g.screen)} | ${V3.KO[g.k]} — ${cell(g.d)} | \`${cell(g.el)}\` | ${cell(g.txt)} | ${g.n} |\n`; });
  fs.writeFileSync(path.join(OUT, `v3-summary${SFX}.md`), md);
  fs.writeFileSync(path.join(OUT, `v3${SFX}.json`), JSON.stringify(rows, null, 1));
  console.log(`[SWEEP] v3 표: ${path.join(OUT, `v3-summary${SFX}.md`)} — 전체 ${tot[0] ? Math.round(100 * (tot[0] - tot[1]) / tot[0]) : 100}%`);
}

const RANK = { pageerror: 0, http: 1, perm: 2, console: 3, noop: 4, overflow: 5, note: 6 };
const TYPE_KO = { pageerror: '처리 안 된 예외', console: '콘솔 오류', http: '실패한 요청', noop: '눌러도 반응 없음', overflow: '넘침', perm: '권한 기대와 다름', note: '알림' };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const pick = (process.env.SWEEP_ROLES || '').split(',').map(s => s.trim()).filter(Boolean);
  const roles = pick.length ? ROLES.filter(r => pick.includes(r.key)) : ROLES;
  const browser = await pw[BROWSER].launch();
  const all = [];
  for (const role of roles) {
    let res;
    try { res = await sweepRole(browser, role); }
    catch (e) { res = { role: role.key, name: role.name, browser: BROWSER, screens: [], findings: [{ type: 'pageerror', screen: '(점검 도구)', control: '', detail: '점검 중단: ' + String(e && e.message || e).slice(0, 200), n: 1 }] }; }
    fs.writeFileSync(path.join(OUT, `sweep-${role.key}${SFX}.json`), JSON.stringify(res, null, 1));
    const c = {}; res.findings.forEach(f => { c[f.type] = (c[f.type] || 0) + 1; });
    console.log(`[SWEEP] ${role.key} (${role.name}) — 화면 ${res.screens.length} · 누른 것 ${res.screens.reduce((s, x) => s + (x.clicked || 0), 0)} · ${res.seconds}s · ` + Object.keys(RANK).filter(k => c[k]).map(k => `${TYPE_KO[k]} ${c[k]}`).join(' · '));
    all.push(res);
  }
  if (V3 && process.env.SWEEP_V3_PAGES !== '0') await v3Extra(browser, all);   // CI는 직급 묶음이 셋이라 첫 묶음에서만
  await browser.close();
  if (V3) v3Summary(all);
  // 사람이 읽는 표
  const types = Object.keys(RANK).filter(k => k !== 'note');
  let md = `# 전체 자동 점검 결과 (${BROWSER} · ${THEME === 'night' ? '다크 모드' : '주간 모드'})\n\n가짜 자료 · 로컬 시험 서버. 시각 ${TIME}. 도구: tools/qa/sweep-buttons.js\n\n`;
  md += `| 직급 | 화면 | 누른 것 | ${types.map(t => TYPE_KO[t]).join(' | ')} |\n|${'---|'.repeat(types.length + 3)}\n`;
  for (const r of all) { const c = {}; r.findings.forEach(f => { c[f.type] = (c[f.type] || 0) + 1; }); md += `| ${r.name} | ${r.screens.length} | ${r.screens.reduce((s, x) => s + (x.clicked || 0), 0)} | ${types.map(t => c[t] || 0).join(' | ')} |\n`; }
  const top = [].concat(...all.map(r => r.findings.map(f => Object.assign({ who: r.name }, f)))).filter(f => f.type !== 'note').sort((a, b) => (RANK[a.type] - RANK[b.type]) || (b.n - a.n)).slice(0, 20);
  md += `\n## 먼저 볼 20개\n\n| # | 종류 | 직급 | 화면 | 버튼 | 내용 |\n|---|---|---|---|---|---|\n`;
  const cell = s => String(s || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 120);
  top.forEach((f, i) => { md += `| ${i + 1} | ${TYPE_KO[f.type]} | ${cell(f.who)} | ${cell(f.screen)} | ${cell(f.control)} | ${cell(f.detail)}${f.n > 1 ? ` (×${f.n})` : ''} |\n`; });
  md += `\n관리 부서: 지금 코드는 OWNER가 아닌 관리 계정을 프론트로 바꿔 넣어(web/auth.js) 프론트 부서장과 같은 화면이라 따로 돌리지 않음.\n`;
  fs.writeFileSync(path.join(OUT, `sweep-summary${SFX}.md`), md);
  console.log(`[SWEEP] 표: ${path.join(OUT, `sweep-summary${SFX}.md`)}`);
  const hard = all.some(r => r.findings.some(f => ['perm', 'pageerror', 'http'].includes(f.type)));
  process.exit(process.env.SWEEP_STRICT === '1' && hard ? 1 : 0);
})();
