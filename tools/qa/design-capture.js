// 직급별 화면 측정(디자인 기준 검토, 2026-12-06). design-capture.sh가 띄운 로컬 시험판(8766, 가짜 자료)에서 잰다.
// 직급: 프론트 일반·부서장, 키핑 룸메이드·부서장, 시설 일반·팀장, 관리자(OWNER), 야간 검수 na/(직원용·관리자용)
// 크기: 휴대폰 390×844, PC 1440×900
// 재는 것: 첫 화면→"지금 할 일" 단추까지 누름 수·스크롤(화면 수), 첫 화면(보이는 영역) 글자·단추 수, 쪽 길이(화면 수),
//          쓰인 글자 크기 종류, 글자색 종류, 44px 미만 누르는 곳, 잘린 글자, 가로 넘침, 4px 격자 밖 간격 비율
// 캡처는 S/shots에만 둔다(공개 저장소라 이미지는 커밋하지 않음). run-all 목록에는 넣지 않았다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const BASE = 'http://127.0.0.1:8766/';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
// 평범한 오전 10시: 퇴실 20실 처리, 6실 청소 시작, 3실 입실 가능(ui-persona.js와 같은 상태)
const D = '2026-12-02', day = seed.roomDays[D].rooms, at = t => Date.parse(`${D}T${t}:00+09:00`), by = (t, role) => ({ at: at(t), by: 'T', uid: 'u', role });
const turn = Object.keys(day).filter(k => day[k].stay === '퇴실·입실').sort((a, b) => (a < 'main' ? 1 : 0) - (b < 'main' ? 1 : 0) || a.localeCompare(b));   // 본관 먼저
seed.roomSvc = {}; turn.slice(0, 20).forEach((id, i) => { seed.roomSvc[`${D}__${id}`] = Object.assign({ date: D, roomId: id, co: by('09:30', 'FO'), hkAck: by('09:35', 'HK') }, i < 6 ? { start: by('09:50', 'HK') } : {}, i < 3 ? { cleaned: by('10:10', 'HK'), done: by('10:20', 'HK') } : {}); });
// 키핑 담당: 본관 퇴실·입실 10실 + 재실 4실을 "시험직원"에게(청소표 담당 칸과 같은 자리). 룸메이드가 "내 방"으로 바로 보게
seed.roomDays[D].assign = Object.assign({}, seed.roomDays[D].assign || {});
turn.filter(k => k.startsWith('main-')).slice(2, 12).concat(Object.keys(day).filter(k => k.startsWith('main-') && day[k].stay === '연박').slice(0, 4)).forEach(k => { seed.roomDays[D].assign[k] = '시험직원'; });
const ALL = ['FO', 'HK', 'FM', 'MG'];
const P = [
  { k: '프론트 일반', role: 'fo', a: { dept: 'FO', allowed: ['FO'] }, target: '.nextc .btn.main, .nextc button.main' },
  { k: '프론트 부서장', role: 'fo', a: { dept: 'FO', head: true, allowed: ['FO'] }, target: '.nextc .btn.main, .nextc button.main' },
  { k: '키핑 룸메이드', role: 'hk', a: { dept: 'HK', allowed: ['HK'] }, target: '#view button[data-svc]:not([data-svc=edit]):not([data-svc=close])' },
  { k: '키핑 부서장', role: 'hk', a: { dept: 'HK', head: true, allowed: ['HK'] }, target: '#view button[data-svc]:not([data-svc=edit]):not([data-svc=close])' },
  { k: '시설 일반', role: 'fm', a: { dept: 'FM', allowed: ['FM'] }, target: '#view [data-act]' },
  { k: '시설 팀장', role: 'fm', a: { dept: 'FM', head: true, allowed: ['FM'] }, target: '#view [data-act]' },
  { k: '관리자·OWNER', role: 'mg', a: { dept: 'MG', owner: true, admin: true, allowed: ALL }, target: null },
];
const DEV = { '폰': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, 'PC': { viewport: { width: 1440, height: 900 } } };

// 보이는 화면 측정(쪽 전체 + 첫 화면 영역)
const measure = page => page.evaluate(() => {
  const H = innerHeight, W = innerWidth;
  const shown = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0; };
  const inFold = e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < H; };
  const root = document.querySelector('dialog[open]') || document.body;
  const ctrls = [...root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=tab], [data-tab]')].filter(shown);
  const fold = ctrls.filter(inFold);
  const small = ctrls.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; });
  const sizes = {}, colors = {}, weights = {}; let foldChars = 0;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || !shown(el)) continue;
    const cs = getComputedStyle(el), fs = cs.fontSize; sizes[fs] = (sizes[fs] || 0) + t.length; colors[cs.color] = (colors[cs.color] || 0) + 1; weights[cs.fontWeight] = (weights[cs.fontWeight] || 0) + 1;
    if (inFold(el)) foldChars += t.length;
  }
  // 잘린 글자: 말줄임(ellipsis) 또는 overflow 숨김으로 내용이 칸보다 넓은 것
  const clipped = [...root.querySelectorAll('*')].filter(e => { if (!shown(e) || !e.textContent.trim() || e.children.length > 3) return false; const cs = getComputedStyle(e); return (cs.textOverflow === 'ellipsis' || cs.overflowX === 'hidden' || cs.overflow === 'hidden') && e.scrollWidth > e.clientWidth + 1; });
  // 가로로 밀리는 띠(내용이 칸보다 넓어 옆으로 넘겨야 하는 줄)와 글자가 두 줄 이상으로 접힌 단추
  const strips = [...root.querySelectorAll('*')].filter(e => { if (!shown(e)) return false; const cs = getComputedStyle(e); return /auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 4; });
  const wrapped = ctrls.filter(e => { if (e.tagName === 'INPUT' || e.tagName === 'SELECT') return false; const cs = getComputedStyle(e); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4; const inner = e.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth); return e.textContent.trim().length > 1 && inner > lh * 1.8; });
  // 간격: 보이는 요소의 padding·margin·gap 중 0이 아닌 값이 4의 배수인가
  let sp = 0, off = 0; const offV = {};
  [...root.querySelectorAll('*')].filter(shown).slice(0, 4000).forEach(e => { const cs = getComputedStyle(e); ['paddingTop', 'paddingLeft', 'marginTop', 'marginBottom', 'rowGap', 'columnGap'].forEach(p => { const v = parseFloat(cs[p]); if (v > 0 && isFinite(v)) { sp++; if (Math.abs(v / 4 - Math.round(v / 4)) > 0.01) { off++; offV[v] = (offV[v] || 0) + 1; } } }); });
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  return {
    screens: +(document.documentElement.scrollHeight / H).toFixed(1), hOverflow: document.documentElement.scrollWidth > W + 1,
    foldCtrls: fold.length, ctrls: ctrls.length, foldChars, small: small.length, smallEx: small.slice(0, 5).map(e => (e.textContent || e.getAttribute('aria-label') || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '(' + Math.round(e.getBoundingClientRect().height) + ')'),
    fontKinds: Object.keys(sizes).length, fonts: top(sizes).map(([k, v]) => k + '×' + v).slice(0, 12), colorKinds: Object.keys(colors).length, weightKinds: Object.keys(weights).length,
    clipped: clipped.length, clippedEx: clipped.slice(0, 5).map(e => (e.className || e.tagName).toString().slice(0, 18) + ':' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 16)),
    strips: strips.length, stripsEx: strips.slice(0, 4).map(e => (e.className || e.id || e.tagName).toString().slice(0, 20)), wrapped: wrapped.length, wrappedEx: wrapped.slice(0, 5).map(e => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 16)),
    spacing: sp, offGrid: sp ? +(off / sp * 100).toFixed(0) : 0, offTop: top(offV).slice(0, 6).map(([k, v]) => k + 'px×' + v),
  };
});
const yOf = (page, sel) => page.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !x.disabled; }); if (!e) return null; const r = e.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height), t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20) }; }, sel);

async function ops(b, p, dev) {
  const ctx = await b.newContext(Object.assign({ locale: 'ko-KR', timezoneId: 'Asia/Seoul' }, DEV[dev]));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  // 로컬 시험판에만 있는 "공유 DB에 연결되지 않았습니다" 안내(#conn)는 운영에 없으므로 숨기고 잰다(ui-persona.js와 같음)
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#conn{display:none!important}'; document.head.appendChild(st); }));
  await ctx.addInitScript(s => { if (sessionStorage.getItem('__dc')) return; sessionStorage.setItem('__dc', '1'); localStorage.clear(); for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 120)));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(`${D}T10:00:00+09:00`) });
  await page.goto(BASE + 'local.html#' + p.role); await page.waitForTimeout(700);
  const nm = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[p.role];
  const kb = page.locator('#lock button:visible', { hasText: nm }).first(); if (await kb.count()) { await kb.click(); await page.waitForTimeout(500); }
  const guide0 = await page.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open && /처음 쓰는 분/.test(d.innerText)); });   // 처음 접속한 날만 뜨는 안내 창
  // 시설 업무 3건(긴급 1) — 시설 처리 대기가 비지 않게
  await page.evaluate(async () => { window.__guardRole = 'FO'; const u = { name: '시험프론트', uid: 'u-fo', role: 'FO' };
    try { for (const [t, r, pr] of [['욕실 배수 막힘', 'main-1201', '긴급'], ['에어컨 소음', 'main-1305', '일반'], ['도어 경첩 소리', 'annex-702', '일반']]) await OPS.Core.createTask({ kind: 'repair', title: t, room: r.split('-')[1], building: r.split('-')[0], roomId: r, toDept: 'FM', priority: pr }, u); } finally { window.__guardRole = ''; } });
  await page.evaluate(a => { window.OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', role: 'staff', owner: false, head: false, lead: false, admin: false }, a); }, p.a);
  // 첫 접속 안내 창이 뜨는지(처음 쓰는 분) — 신입은 여기서 1번 더 누른다
  await page.reload(); await page.waitForTimeout(800);
  if (await kb.count() && await kb.isVisible().catch(() => false)) { await kb.click(); await page.waitForTimeout(400); }
  await page.evaluate(a => { window.OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', role: 'staff', owner: false, head: false, lead: false, admin: false }, a); const t = [...document.querySelectorAll('[data-tab]')].find(x => x.offsetParent && x.getAttribute('aria-selected') === 'true'); if (t) t.click(); }, p.a);
  await page.waitForTimeout(700);
  const r = { who: p.k, dev, guide: guide0, clicks: 0, steps: [] };
  const guide = await page.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open && /처음 쓰는 분/.test(d.innerText)); });
  if (guide) { await page.evaluate(() => { const d = document.getElementById('dlg'); const ok = [...d.querySelectorAll('button')].find(x => /알겠습니다/.test(x.textContent)) || d.querySelector('.x'); ok.click(); }); await page.waitForTimeout(500); }
  r.home = await page.evaluate(() => (document.querySelector('[data-tab][aria-selected=true]') || {}).dataset?.tab || '');
  r.first = await measure(page);
  // 근무 시작(창 또는 머리 띠): 이 직원이 할 일을 보기 전에 누르는 것
  const duty = await yOf(page, '[data-duty=start]');
  if (duty) { r.dutyScroll = +Math.max(0, (duty.y + duty.h - DEV[dev].viewport.height) / DEV[dev].viewport.height).toFixed(1); r.steps.push(`근무 시작(y=${duty.y}${r.dutyScroll ? ', 스크롤 ' + r.dutyScroll : ''})`); r.clicks++; await page.evaluate(() => [...document.querySelectorAll('[data-duty=start]')].find(x => x.offsetParent).click()); await page.waitForTimeout(700);
    const wb = await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) { const b = d.querySelector('[data-workb]') || d.querySelector('[data-dutyask=later]'); if (b) { b.click(); return b.textContent.trim().slice(0, 12); } } return null; });
    if (wb) { r.clicks++; r.steps.push(`창: ${wb}`); await page.waitForTimeout(500); } }
  r.after = await measure(page);
  r.diag = await page.evaluate(() => ({ acts: document.querySelectorAll('#view [data-act]').length, svc: document.querySelectorAll('#view [data-svc]').length, keys: Object.keys(localStorage).filter(k => /task/i.test(k)).join(','), nx: (document.querySelector('.nextc') || {}).innerText?.slice(0, 160) || '' }));
  const nx = await yOf(page, '.nextc .btn.main, .nextc button.main');
  if (nx) { r.next = nx.t; r.nextScroll = +Math.max(0, (nx.y + nx.h - DEV[dev].viewport.height) / DEV[dev].viewport.height).toFixed(1); }
  if (p.target) {
    const t = await yOf(page, p.target);
    if (t) { r.target = t.t; r.targetY = t.y; r.scroll = +Math.max(0, (t.y + t.h - DEV[dev].viewport.height) / DEV[dev].viewport.height).toFixed(1); }
    else r.target = null;
  } else {   // 관리자: 운영 요약까지
    const t = await yOf(page, '#view button, #view a'); const s = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '운영 요약'); return b ? Math.round(b.getBoundingClientRect().top + scrollY) : null; });
    r.target = s != null ? '운영 요약' : null; r.targetY = s; r.scroll = s != null ? +Math.max(0, (s + 44 - DEV[dev].viewport.height) / DEV[dev].viewport.height).toFixed(1) : null;
    if (s != null) { await page.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '운영 요약').click()); await page.waitForTimeout(800); r.ctl = await measure(page); }
  }
  await page.screenshot({ fullPage: true, path: `${S}/shots/dc-${p.k.replace(/[^\w가-힣]/g, '')}-${dev}.png` });
  r.errs = errs.slice(0, 3); await ctx.close(); return r;
}

async function na(b, edition, dev) {
  const ctx = await b.newContext(Object.assign({ locale: 'ko-KR', timezoneId: 'Asia/Seoul' }, DEV[dev]));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await ctx.addInitScript(e => { localStorage.setItem('opsNA:v1', JSON.stringify({ edition: e, name: '시험직원', exp: Date.now() + 36e5 })); }, edition);
  const page = await ctx.newPage(); await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  const r = { who: '야간 검수 ' + (edition === 'full' ? '관리자용' : '직원용'), dev, clicks: 0, steps: [] };
  r.first = await measure(page);
  // 지금 할 일 = 일일 정산대조 열기(직원용·관리자용 모두 있는 메뉴)
  const vis = await page.evaluate(() => { const e = document.getElementById('sideBtnRecon'); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= 0 && r.left < innerWidth; });
  if (vis === false) { const m = await page.evaluate(() => { const c = [...document.querySelectorAll('button, [role=button]')].find(x => x.offsetParent && /메뉴|☰|≡/.test((x.textContent || '') + (x.getAttribute('aria-label') || ''))); if (c) { c.click(); return c.textContent.trim().slice(0, 8) || c.getAttribute('aria-label'); } return null; }); if (m) { r.clicks++; r.steps.push('메뉴 ' + m); await page.waitForTimeout(500); } }
  const ok = await page.evaluate(() => { const e = document.getElementById('sideBtnRecon'); if (!e) return false; e.click(); return true; });
  if (ok) { r.clicks++; r.steps.push('일일 정산대조'); await page.waitForTimeout(1500); r.target = '일일 정산대조'; r.after = await measure(page);
    const top = await page.evaluate(() => { const v = document.getElementById('viewRecon'); return v ? Math.round(v.getBoundingClientRect().top + scrollY) : null; }); if (top != null) r.scroll = +Math.max(0, top / DEV[dev].viewport.height).toFixed(1); } else r.target = null;
  await page.screenshot({ path: `${S}/shots/dc-na-${edition}-${dev}.png` });
  await ctx.close(); return r;
}

(async () => {
  const b = await chromium.launch(); const out = [];
  for (const dev of ['폰', 'PC']) {
    for (const p of P) out.push(await ops(b, p, dev));
    for (const e of ['staff', 'full']) out.push(await na(b, e, dev));
  }
  await b.close();
  fs.writeFileSync(S + '/design-capture.json', JSON.stringify(out, null, 1));
  console.log('직급 | 기기 | 첫 화면 | 안내창 | 누름(근무 시작 포함) | 다음 할 일 카드 단추(스크롤) | 목록 할 일 단추 | 스크롤(화면) | 쪽 길이 | 첫 화면 단추·글자 | 글자 크기 종류 | 글자색 종류 | 44px 미만 | 잘림/가로 띠/두 줄 단추 | 가로 넘침 | 4px 격자 밖 간격%');
  for (const r of out) { const m = r.after || r.first; console.log([r.who, r.dev, r.home || '-', r.guide ? '뜸' : '-', r.clicks + (r.steps.length ? ' (' + r.steps.join(' → ') + ')' : ''), r.next ? r.next + '(' + r.nextScroll + ')' : '-', r.target || '없음', r.scroll ?? '-', m.screens, m.foldCtrls + '·' + m.foldChars, m.fontKinds, m.colorKinds, m.small, m.clipped + '/' + m.strips + '/' + m.wrapped, m.hOverflow ? '있음' : '-', m.offGrid].join(' | ')); }
})();
