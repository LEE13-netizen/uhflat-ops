// 화면 위쪽 버전 번호 시험 (2026-12-09 대표 지시 "현재 버전 정보도 상단에 출력해서 몇버전인지 표기 … 열번이면 0.10 백번이면 1.00")
//   · 버전 = main에 합친 횟수 ÷ 100(배포 때 index.html의 OPS_REL에 찍힌다 — 계산 · 찍기 검사는 tools/qa/ops-v-check.sh)
//   · 머리줄에 작게 "v2.07" — 모든 부서 · PC와 휴대폰 · 키핑 단순 화면(머리줄 없음)은 이름 옆
//   · 누르면 한 줄: "v2.07 · 2026-12-09 10:12 배포 · 커밋 7자" (배포 시각 · 커밋은 OPS_V에서 읽는다)
//   · 배포본이 아니면(시험 페이지 · 표식 dev) "dev" — 숫자를 지어내지 않는다
//   · 휴대폰: 머리줄의 다른 것(로고 · 단추)을 밀지 않는다 · 옆으로 넘치지 않는다
// 이 시험이 보지 못하는 것: 실제 배포(GitHub Actions가 합친 횟수를 세는 것) · 실제 휴대폰
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const REL = '2.07', DEP = '20261209-1012-abcdef1';
const stamp = (ctx, rel, v) => ctx.addInitScript(a => { window.OPS_REL = a[0]; window.OPS_V = a[1]; }, [rel, v]);   // 배포 때 찍히는 두 값을 흉내(시험 페이지는 그 줄이 빠져 있다)
const chip = page => page.evaluate(() => { const v = document.getElementById('verBtn'), f = document.querySelector('.fsver'), e = v && v.getBoundingClientRect().width ? v : f; if (!e) return null; const r = e.getBoundingClientRect();
  return { where: e === v ? 'head' : 'simple', t: e.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0, fs: parseFloat(getComputedStyle(e).fontSize), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
const tap = async page => { await page.evaluate(() => { const v = document.getElementById('verBtn'); (v && v.getBoundingClientRect().width ? v : document.querySelector('.fsver')).click(); }); await page.waitForTimeout(250); return page.evaluate(() => (document.getElementById('opsToast') || {}).textContent || ''); };
const headBoxes = page => page.evaluate(() => [...document.querySelectorAll('.top > *')].filter(e => e.id !== 'verBtn').map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className, Math.round(r.left), Math.round(r.width)].join(':'); }).join(' | ') + ' nofit=' + document.querySelector('.top>.mark').classList.contains('nofit'));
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
    const t = await tap(page);
    rec('① 누르면 한 줄: 버전 · 배포 시각(한국 시각) · 커밋', t === 'v2.07 · 2026-12-09 10:12 배포 · abcdef1', t);
    const small = await page.evaluate(() => (document.querySelector('.mark small') || {}).textContent || '');
    rec('① 손으로 적던 옛 버전 글자(v0.23)는 화면 어디에도 없음 — 버전은 한 곳', !/v0\.\d\d/.test(small) && !(await page.evaluate(() => /v0\.23/.test(document.body.innerText))), small);
    const ver = await page.evaluate(() => window.OPS.VERSION);
    rec('① 프로그램 안의 버전 값(OPS.VERSION)도 같은 값 — 의견 보내기 · 내보내기 파일이 이 값을 쓴다', ver === 'v' + REL, ver);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ② 휴대폰 프론트: 보이고, 다른 것을 밀지 않고, 넘치지 않는다
  { const { ctx, page, log } = await openSt(b, { role: 'fo', mobile: true, rel: REL, v: DEP });
    const c = await chip(page), withChip = await headBoxes(page);
    await page.evaluate(() => { document.getElementById('verBtn').style.display = 'none'; }); await page.waitForTimeout(150);
    const without = await headBoxes(page);
    await page.evaluate(() => { document.getElementById('verBtn').style.display = ''; }); await page.waitForTimeout(100);
    rec('② 휴대폰(390px) 머리줄에도 "v2.07" · 화면 안 · 옆으로 넘치지 않음 · 글자 10px 이상', !!c && c.where === 'head' && c.t === 'v' + REL && c.inside && c.over <= 0 && c.fs >= 10, JSON.stringify(c));
    rec('② 휴대폰: 버전 번호가 머리줄의 다른 것(메뉴 · 부서 · 로고 · 시계 · 단추)을 밀지 않음(있을 때 = 없을 때)', withChip === without, withChip === without ? '자리 같음' : `있을 때 ${withChip} / 없을 때 ${without}`);
    const t = await tap(page);
    rec('② 휴대폰: 누르면 같은 한 줄', /^v2\.07 · 2026-12-09 10:12 배포 · abcdef1$/.test(t), t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ③ 키핑 · 시설 일반 직원(단순 화면 — 머리줄이 없다): 이름 옆에 보인다. 일반 직원 로그인은 ui-fieldsimple과 같은 방식으로 흉내 낸다
  for (const [role, name, dept] of [['hk', '키핑', 'HK'], ['fm', '시설', 'FM']]) { const { ctx, page, log } = await openSt(b, { role, mobile: true, rel: REL, v: DEP });
    await page.evaluate(async dept => {
      const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-t1', name: '시험직원', active: true, departments: { code: dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      window.OPS.SB = { from: () => q };
      window.OPS.Auth = { kind: 'personal', uid: 'u-t1', name: '시험직원', dept, role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [dept], lock() {} };
      const n = document.getElementById('myName'); if (n) n.value = '시험직원';
      const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || '';   // 다시 그리기
    }, dept); await page.waitForTimeout(600);
    const fs = await page.evaluate(() => document.body.classList.contains('fsimple'));
    const c = await chip(page), t = c ? await tap(page) : '';
    rec(`③ ${name} 일반 직원 휴대폰(단순 화면 · 머리줄 없음): 이름 옆에 "v2.07" · 화면 안 · 누르면 한 줄`, fs && !!c && c.where === 'simple' && c.t === 'v' + REL && c.inside && c.over <= 0 && c.h >= 24 && /^v2\.07 · 2026-12-09 10:12 배포 · abcdef1$/.test(t), `단순 화면 ${fs} · ` + JSON.stringify(c) + ' · ' + t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ④ 배포본이 아닐 때(표식 dev · 값 없음 · 틀린 값): 숫자를 지어내지 않고 "dev"
  for (const [label, rel, v] of [['표식 dev', 'dev', 'dev'], ['값 없음', undefined, undefined], ['틀린 값', '2.7', 'x']]) { const { ctx, page, log } = await openSt(b, { role: 'fo', rel, v });
    const c = await chip(page), t = await tap(page);
    rec(`④ 배포본이 아님(${label}): "dev"로 보이고 누르면 "개발용 화면" 안내`, !!c && c.t === 'dev' && /개발용 화면/.test(t), JSON.stringify(c && c.t) + ' · ' + t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  // ⑤ 영어 화면: 번호는 그대로, 누른 뒤 한 줄은 영어
  { const { ctx, page, log } = await openSt(b, { role: 'fo', rel: REL, v: DEP, lang: 'en' });
    const c = await chip(page), t = await tap(page);
    rec('⑤ 영어 화면: "v2.07" 그대로 · 누르면 영어 한 줄(한글 없음)', !!c && c.t === 'v' + REL && /^v2\.07 · deployed 2026-12-09 10:12 KST · abcdef1$/.test(t) && !/[가-힣]/.test(t), t);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.length ? errs.slice(0, 3).join(' / ') : '없음');
  const pass = R.filter(Boolean).length;
  console.log(`\n== 화면 위쪽 버전 번호: ${pass}/${R.length} 통과 ==`);
  await b.close(); process.exit(pass === R.length ? 0 : 1);
})();
