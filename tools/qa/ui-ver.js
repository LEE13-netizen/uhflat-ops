// 화면 위쪽 버전 번호 시험 (2026-12-09 대표 지시 "현재 버전 정보도 상단에 출력해서 몇버전인지 표기 … 열번이면 0.10 백번이면 1.00")
//   · 버전 = main에 합친 횟수 ÷ 100(배포 때 index.html의 OPS_REL에 찍힌다 — 계산 · 찍기 검사는 tools/qa/ops-v-check.sh)
//   · 머리줄에 작게 "v2.07" — 모든 부서. PC = 로고 옆 단추 · 휴대폰 = 오른쪽 위 구석 글자(누르는 것이 아님 — 머리줄에 44px 단추 자리가 없다) · 키핑 · 시설 단순 화면(머리줄 없음)도 오른쪽 위 구석 글자
//   · 누르면 한 줄: "v2.07 · 2026-12-09 10:12 배포 · 커밋 7자" (배포 시각 · 커밋은 OPS_V에서 읽는다). 누르는 곳: PC 머리줄 단추 · 메뉴 맨 아래 "버전 v2.07"(44px, 휴대폰 포함) · 단순 화면 맨 아래 "버전 v2.07"(44px)
//   · 배포본이 아니면(시험 페이지 · 표식 dev) "dev" — 숫자를 지어내지 않는다
//   · 휴대폰: 머리줄의 다른 것(로고 · 단추)을 밀지 않는다 · 옆으로 넘치지 않는다
// 이 시험이 보지 못하는 것: 실제 배포(GitHub Actions가 합친 횟수를 세는 것) · 실제 휴대폰
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const REL = '2.07', DEP = '20261209-1012-abcdef1';
const stamp = (ctx, rel, v) => ctx.addInitScript(a => { window.OPS_REL = a[0]; window.OPS_V = a[1]; }, [rel, v]);   // 배포 때 찍히는 두 값을 흉내(시험 페이지는 그 줄이 빠져 있다)
const chip = page => page.evaluate(() => { const vis = e => e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden';
  const v = document.getElementById('verBtn'), l = document.getElementById('verLbl'), f = document.querySelector('.fsverl'), e = vis(v) ? v : vis(l) ? l : vis(f) ? f : null; if (!e) return null; const r = e.getBoundingClientRect();
  return { where: e === v ? 'head' : e === l ? 'label' : 'simple', tag: e.tagName, t: e.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight, fs: parseFloat(getComputedStyle(e).fontSize), pe: getComputedStyle(e).pointerEvents, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
const toastOf = page => page.evaluate(() => (document.getElementById('opsToast') || {}).textContent || '');
const tap = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(250); return toastOf(page); };
const headBoxes = page => page.evaluate(() => [...document.querySelectorAll('.top > *')].filter(e => e.id !== 'verBtn' && e.id !== 'verLbl').map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className, Math.round(r.left), Math.round(r.width)].join(':'); }).join(' | ') + ' nofit=' + document.querySelector('.top>.mark').classList.contains('nofit'));
// 시험 페이지를 연 뒤 배포 값을 찍고 다시 불러온다(자료 · 부서 고르기는 ui-common open 그대로)
const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' };
async function openSt(b, { role, mobile, rel, v, lang }) {
  const o = await open(b, { role, mobile });
  if (rel !== undefined) await stamp(o.ctx, rel, v);
  if (lang) await o.page.evaluate(l => { try { localStorage.setItem('opsFrameUi:lang', l); } catch (e) {} }, lang);
  await o.page.reload(); await o.page.waitForTimeout(700);
  const pick = o.page.locator('#lock button:visible', { hasText: NAME[role] }).first();
  if (await pick.count()) { await pick.click(); await o.page.waitForTimeout(500); }
  return o;
}

(async () => {
  const b = await chromium.launch(); const errs = [];
  // ① 배포본(값이 찍힌 상태) — PC 프론트
  { const { ctx, page, log } = await openSt(b, { role: 'fo', rel: REL, v: DEP });
    const c = await chip(page);
    rec('① PC 머리줄에 버전 번호 "v2.07"(합친 횟수 207 ÷ 100)', !!c && c.where === 'head' && c.t === 'v' + REL && c.inside && c.over <= 0, JSON.stringify(c));
    const t = await tap(page, '#verBtn');
    rec('① 누르면 한 줄: 버전 · 배포 시각(한국 시각) · 커밋', t === 'v2.07 · 2026-12-09 10:12 배포 · abcdef1', t);
    const small = await page.evaluate(() => (document.querySelector('.mark small') || {}).textContent || '');
    rec('① 손으로 적던 옛 버전 글자(v0.23)는 화면 어디에도 없음 — 버전은 한 곳', !/v0\.\d\d/.test(small) && !(await page.evaluate(() => /v0\.23/.test(document.body.innerText))), small);
    const ver = await page.evaluate(() => window.OPS.VERSION);
    rec('① 프로그램 안의 버전 값(OPS.VERSION)도 같은 값 — 의견 보내기 · 내보내기 파일이 이 값을 쓴다', ver === 'v' + REL, ver);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ② 휴대폰 프론트: 머리줄 구석에 글자로 보이고(단추 아님), 다른 것을 밀지 않고, 넘치지 않는다. 누르는 곳은 메뉴 맨 아래(44px)
  { const { ctx, page, log } = await openSt(b, { role: 'fo', mobile: true, rel: REL, v: DEP });
    const c = await chip(page), withChip = await headBoxes(page);
    await page.evaluate(() => { document.getElementById('verLbl').style.display = 'none'; }); await page.waitForTimeout(150);
    const without = await headBoxes(page);
    await page.evaluate(() => { document.getElementById('verLbl').style.display = ''; }); await page.waitForTimeout(100);
    rec('② 휴대폰(390px) 머리줄에도 "v2.07" · 화면 안 · 옆으로 넘치지 않음 · 글자 10px 이상', !!c && c.where === 'label' && c.t === 'v' + REL && c.inside && c.over <= 0 && c.fs >= 10, JSON.stringify(c));
    rec('② 휴대폰: 버전 번호가 머리줄의 다른 것(메뉴 · 부서 · 로고 · 시계 · 단추)을 밀지 않음(있을 때 = 없을 때)', withChip === without, withChip === without ? '자리 같음' : `있을 때 ${withChip} / 없을 때 ${without}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('header .top > button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); }).map(e => e.id || e.className));
    rec('② 휴대폰: 머리줄에 44px보다 작은 단추를 만들지 않음(구석 글자는 누르는 것이 아님)', !!c && c.tag !== 'BUTTON' && c.pe === 'none' && small.length === 0, `글자 칸 ${c && c.tag} · 누름 ${c && c.pe} · 작은 단추 ${small.join(',') || '없음'}`);
    await page.locator('#menuBtn').click(); await page.waitForTimeout(450);
    const sv = await page.evaluate(() => { const e = document.getElementById('sideVer'), r = e.getBoundingClientRect(); return { t: e.textContent, h: Math.round(r.height), w: Math.round(r.width), vis: r.width > 0 && !e.hidden }; });
    await page.locator('#sideVer').scrollIntoViewIfNeeded(); const t = await tap(page, '#sideVer');
    rec('② 휴대폰: 메뉴 맨 아래 "버전 v2.07"(44px 이상)을 누르면 같은 한 줄', sv.vis && sv.t === '버전 v' + REL && sv.h >= 44 && /^v2\.07 · 2026-12-09 10:12 배포 · abcdef1$/.test(t), JSON.stringify(sv) + ' · ' + t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ③ 키핑 · 시설 일반 직원(단순 화면 — 머리줄이 없다): 맨 위 구석에 글자로 보이고, 누르는 곳은 맨 아래. 일반 직원 로그인은 ui-fieldsimple과 같은 방식으로 흉내 낸다
  for (const [role, name, dept] of [['hk', '키핑', 'HK'], ['fm', '시설', 'FM']]) { const { ctx, page, log } = await openSt(b, { role, mobile: true, rel: REL, v: DEP });
    await page.evaluate(async dept => {
      const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-t1', name: '시험직원', active: true, departments: { code: dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      window.OPS.SB = { from: () => q };
      window.OPS.Auth = { kind: 'personal', uid: 'u-t1', name: '시험직원', dept, role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [dept], lock() {} };
      const n = document.getElementById('myName'); if (n) n.value = '시험직원';
      const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || '';   // 다시 그리기
    }, dept); await page.waitForTimeout(600);
    const fs = await page.evaluate(() => document.body.classList.contains('fsimple'));
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); scrollTo(0, 0); }); await page.waitForTimeout(150);   // 첫 화면의 [근무 시작] 창은 닫고 본다(창이 떠 있는 동안에는 뒤 화면을 누를 수 없다)
    const c = await chip(page), rel = await page.evaluate(() => { const h = document.querySelector('.fsh').getBoundingClientRect(), l = document.querySelector('.fsverl').getBoundingClientRect(), hit = [...document.querySelectorAll('.fsh > *:not(.fsverl)')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top; }).length; return { dy: Math.round(l.top - h.top), dr: Math.round(h.right - l.right), hit }; });   // 시험 페이지는 위에 '이 기기에만 저장' 안내가 있어 화면 좌표가 아니라 단순 화면 머리(.fsh) 기준으로 본다
    const small = await page.evaluate(() => [...document.querySelectorAll('#fsView button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); }).map(e => e.className || e.textContent.trim().slice(0, 8)));
    rec(`③ ${name} 일반 직원 휴대폰(단순 화면 · 머리줄 없음): 단순 화면 머리 오른쪽 위 구석에 "예약표 … · v2.07"(글자 — 단추 아님 · 예약표 시각은 지시 543) · 다른 것과 겹치지 않음 · 넘치지 않음 · 44px보다 작은 단추 없음`, fs && !!c && c.where === 'simple' && /^예약표 \S.* · v2\.07$/.test(c.t) && c.tag !== 'BUTTON' && c.pe === 'none' && c.inside && rel.dy === 0 && rel.dr === 0 && rel.hit === 0 && c.over <= 0 && c.fs >= 10 && small.length === 0, `단순 화면 ${fs} · ` + JSON.stringify(c) + ` · 머리 기준 위 ${rel.dy} · 오른쪽 ${rel.dr} · 겹친 것 ${rel.hit} · 작은 단추 ${small.join(',') || '없음'}`);
    const bv = await page.evaluate(() => { const e = document.querySelector('#fsView .fsver'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { t: e.textContent, w: Math.round(r.width), h: Math.round(r.height) }; });
    const t = bv ? await tap(page, '#fsView .fsver') : '';
    rec(`③ ${name} 단순 화면 맨 아래 "버전 v2.07"(44px 이상)을 누르면 한 줄`, !!bv && bv.t === '버전 v' + REL && bv.h >= 44 && bv.w >= 44 && /^v2\.07 · 2026-12-09 10:12 배포 · abcdef1$/.test(t), JSON.stringify(bv) + ' · ' + t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ④ 배포본이 아닐 때(표식 dev · 값 없음 · 틀린 값): 숫자를 지어내지 않고 "dev"
  for (const [label, rel, v] of [['표식 dev', 'dev', 'dev'], ['값 없음', undefined, undefined], ['틀린 값', '2.7', 'x']]) { const { ctx, page, log } = await openSt(b, { role: 'fo', rel, v });
    const c = await chip(page), t = await tap(page, '#verBtn');
    rec(`④ 배포본이 아님(${label}): "dev"로 보이고 누르면 "개발용 화면" 안내`, !!c && c.t === 'dev' && /개발용 화면/.test(t), JSON.stringify(c && c.t) + ' · ' + t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ⑤ 영어 화면: 번호는 그대로, 누른 뒤 한 줄은 영어
  { const { ctx, page, log } = await openSt(b, { role: 'fo', rel: REL, v: DEP, lang: 'en' });
    const c = await chip(page), t = await tap(page, '#verBtn'), svt = await page.evaluate(() => document.getElementById('sideVer').textContent);
    rec('⑤ 영어 화면: "v2.07" 그대로 · 누르면 영어 한 줄(한글 없음) · 메뉴 맨 아래 "Version v2.07"', !!c && c.t === 'v' + REL && /^v2\.07 · deployed 2026-12-09 10:12 KST · abcdef1$/.test(t) && !/[가-힣]/.test(t) && svt === 'Version v' + REL, t + ' · ' + svt);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ⑥ (2026-12-21 결정 422 ③) 배포 판마다 바뀐 것: release.json(배포 때 찍힘)을 읽어 버전 한 줄 아래 최대 3줄 + "외 n건"
  const PRS = [1, 2, 3, 4, 5].map(n => ({ n: 700 + n, t: '가짜 PR 제목 ' + n }));
  for (const [label, j, want, lang] of [
    ['정기 배포', { kind: 'scheduled', prs: PRS }, t => /^v2\.07 · 2026-12-09 10:12 배포 · abcdef1\n바뀐 것:\n· #701 가짜 PR 제목 1\n· #702 가짜 PR 제목 2\n· #703 가짜 PR 제목 3\n외 2건$/.test(t)],
    ['미리 보기', { preview: true, prs: PRS.slice(0, 2) }, t => /\n다음 배포에 들어갈 것:\n· #701 가짜 PR 제목 1\n· #702 가짜 PR 제목 2$/.test(t)],
    ['되돌림', { kind: 'rollback', prs: [] }, t => /\n앞 판으로 되돌린 판$/.test(t)],
    ['영어', { kind: 'scheduled', prs: PRS }, t => /\nChanged:\n· #701 [\s\S]*\n\+2 more$/.test(t) && !/바뀐 것|외/.test(t), 'en'],
    ['release.json 없음(옛 배포)', null, t => t === 'v2.07 · 2026-12-09 10:12 배포 · abcdef1']]) {
    const { ctx, page, log } = await openSt(b, { role: 'fo', rel: REL, v: DEP, lang });
    await page.route(/\/release\.json/, r => j ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }) : r.fulfill({ status: 404, body: '' }));
    await page.locator('#verBtn').first().click(); await page.waitForTimeout(700);
    const t = await page.evaluate(() => { const e = document.getElementById('opsToast'); return e ? e.innerText : ''; }), cls = await page.evaluate(() => (document.getElementById('opsToast') || {}).className || '');
    rec(`⑥ ${label}: 「버전」을 누르면 바뀐 것(최대 3줄)`, want(t) && (j && j.prs && j.prs.length || (j && j.kind === 'rollback') ? /verlog/.test(cls) : true), JSON.stringify(t) + ' · ' + cls);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.length ? errs.slice(0, 3).join(' / ') : '없음');
  const pass = R.filter(Boolean).length;
  console.log(`\n== 화면 위쪽 버전 번호: ${pass}/${R.length} 통과 ==`);
  await b.close(); process.exit(pass === R.length ? 0 : 1);
})();
