// 2026-12-23 대표 결정(원문 "둘다 블랙앤 그레이 느낌을 기본으로두고 주간 모두 변경할수있께" · 481 = 가 "481 가 그림대로") — 처음 화면 = 다크(블랙 · 그레이)
//   ① 고른 적 없는 기기 · 옛 값(auto) = 다크, [주간 모드]를 고른 기기(day) = 주간 그대로 — 업무 화면 · 정산 4화면 · 로그인 첫 화면
//   ② 화면을 열고 돌아다니기만 해서는 고른 값(opsFrameUi:theme)이 저장되지 않음(누르지 않았는데 주간으로 굳지 않음)
//   ③ 머리줄 단추 1번 = 주간, 다시 1번 = 다크, 새로고침해도 그대로
//   ④ 단순 화면(룸메이드 · 시설)에도 모드 단추: 누르면 바뀌고 저장됨 · 44px 이상 · 360 · 390 폭 한국어 · 영어 머리줄 넘침 0 · 위 머리줄은 그대로(이름을 가리지 않게 맨 아래에 둠)
//   ⑥ 다크에서 인쇄해도 주간과 같은 색
//   ⑤ 다크 바탕 · 카드 · 선 · 보조 글자 · 링크에 푸른 기 없음, 휴대폰 보조 글자는 더 밝은 값
const { open, chromium, S } = require('./ui-common.js'); const { devices } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 260)}`); };
const B = 'http://127.0.0.1:8765/', seed = JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8'));
const th = p => p.evaluate(() => document.documentElement.dataset.theme), saved = p => p.evaluate(() => localStorage.getItem('opsFrameUi:theme'));
(async () => {
  const b = await chromium.launch();
  for (const [v, want] of [[null, 'dark'], ['auto', 'dark'], ['night', 'dark'], ['day', 'light']]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await ctx.route(/fonts\.|supabase/, r => r.abort());
    await ctx.addInitScript(v => { try { if (v) localStorage.setItem('opsFrameUi:theme', v); } catch (e) {} }, v);
    const got = {}; for (const u of ['local.html#fo', 'gate.html', 'settle/index.html', 'settle/month.html', 'settle/db.html', 'settle/clean.html']) { const p = await ctx.newPage(); await p.goto(B + u); await p.waitForTimeout(400); got[u] = await th(p); await p.close(); }
    rec(`① 저장된 값 ${v || '없음'} → ${want === 'dark' ? '다크' : '주간'}(업무 · 로그인 · 정산 4화면)`, Object.values(got).every(x => x === want), JSON.stringify(got)); await ctx.close();
  }
  { const { ctx, page } = await open(b, { role: 'fo' });
    for (const t of ['center', 'board', 'svc', 'rooms', 'work']) { await page.evaluate(t => { const x = document.querySelector(`[data-tab="${t}"]`); if (x) x.click(); }, t); await page.waitForTimeout(250); }
    rec('② 누르지 않으면 고른 값이 저장되지 않음(다크 그대로)', (await saved(page)) === null && (await th(page)) === 'dark', `${await saved(page)} · ${await th(page)}`);
    const click = () => page.evaluate(() => document.getElementById('themeBtn').click());
    await click(); const a = [await th(page), await saved(page), await page.locator('#themeBtn').textContent()]; await page.reload(); await page.waitForTimeout(500); a.push(await th(page));
    await click(); a.push(await th(page), await saved(page));
    rec('③ 머리줄 단추: 다크 → 주간(새로고침 뒤 유지) → 다크', a[0] === 'light' && /day/.test(a[1]) && /주간/.test(a[2]) && a[3] === 'light' && a[4] === 'dark' && /night/.test(a[5]), a.join(' · '));
    const c = await page.evaluate(() => { const s = getComputedStyle(document.documentElement), P = v => { const x = document.createElement('i'); x.style.color = v; document.body.append(x); const m = getComputedStyle(x).color.match(/[\d.]+/g).map(Number); x.remove(); return m; };
      return ['--bg', '--card', '--line', '--hair', '--soft', '--muted', '--accent', '--accent-bg', '--brand', '--seg-on', '--rail', '--rail-mut'].map(k => [k, P('var(' + k + ')')]).concat([['grid', s.getPropertyValue('--bg-grid').trim()]]); });
    rec('⑤ 다크 바탕 · 카드 · 선 · 보조 글자 · 링크에 푸른 기 없음(파랑 − 빨강 6 이하) · 위쪽 빛 없음', c.every(([k, v]) => k === 'grid' ? v === 'none' : Math.abs(v[2] - v[0]) <= 6), c.map(x => x.join(' ')).join(' | '));
    await ctx.close(); }
  { // ⑥ 인쇄: 다크에서 인쇄해도 주간과 같은 색(흰 종이에 밝은 글자가 찍히지 않게)
    const look = async v => { const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, locale: 'ko-KR' }); await ctx.route(/fonts\.|supabase/, r => r.abort()); await ctx.addInitScript(v => localStorage.setItem('opsFrameUi:theme', v), v); const o = {};
      for (const u of ['settle/clean.html?grade=detail', 'settle/index.html?grade=detail', 'settle/month.html?grade=detail', 'local.html#fo']) { const p = await ctx.newPage(); await p.goto(B + u); await p.waitForTimeout(500); await p.emulateMedia({ media: 'print' }); await p.waitForTimeout(100);
        o[u] = await p.evaluate(() => ['--bg', '--card', '--ink', '--muted', '--line', '--accent', '--brand', '--on-brand'].map(k => { const x = document.createElement('i'); x.style.color = 'var(' + k + ')'; document.body.append(x); const c = getComputedStyle(x).color; x.remove(); return c; }).concat(getComputedStyle(document.body).color).join(' ')); await p.close(); }
      await ctx.close(); return o; };
    const n = await look('night'), d = await look('day'); rec('⑥ 다크에서 인쇄 = 주간과 같은 색(청소 · 일일 · 월 정산 · 업무 화면)', Object.keys(n).every(k => n[k] === d[k]), JSON.stringify(Object.keys(n).filter(k => n[k] !== d[k]))); }
  for (const role of ['hk', 'fm']) for (const w of [360, 390]) for (const lang of ['ko', 'en']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, l]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (l === 'en') localStorage.setItem('opsFrameUi:lang', 'en'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, lang]);
    const { page } = await open(b, { role, keep: ctx }); { const u = page.locator('#lock [data-unlock=' + role.toUpperCase() + ']:visible').first(); if (await u.count()) { await u.click(); await page.waitForTimeout(400); } }   // 영어 화면은 부서 이름이 달라 open()이 못 고름
    await page.evaluate(r => { OPS.Auth = { kind: 'personal', uid: 'u-x', name: '가메이드메이드', owner: false, head: false, lead: false, admin: false, dept: r.toUpperCase(), role: 'staff', allowed: [r.toUpperCase()], homeB: 'main', hbKnown: true, lock() {} }; }, role);
    await page.evaluate(r => { const x = document.querySelector('[data-tab="svc"]'); if (x) x.click(); }, role); await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const s = [...document.querySelectorAll('#fsView [data-duty="start"], #fsView .fsduty button')].find(x => x.offsetParent); if (s) s.click(); }); await page.waitForTimeout(700);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const g = () => page.evaluate(() => { const e = document.querySelector('#fsView [data-fstheme]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), n = document.querySelector('.fsbar'), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { w: Math.round(r.width), h: Math.round(r.height), svg: !!e.querySelector('svg'), right: Math.round(r.right), t: e.textContent.trim(), hit: !!at && e.contains(at), head: document.querySelectorAll('.fsh [data-fstheme]').length, ov: document.documentElement.scrollWidth - innerWidth }; });
    const m = await g(); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/fs-${role}-${w}-${lang}.png` });
    await page.evaluate(() => { const e = document.querySelector('#fsView [data-fstheme]'); if (e) e.click(); }); await page.waitForTimeout(250);
    rec(`④ ${role === 'hk' ? '룸메이드' : '시설'} ${w} ${lang}: 모드 단추 44 이상 · 넘침 0 · 누르면 주간 저장`, m && !(await page.evaluate(() => { const l = document.getElementById('lock'); return l && getComputedStyle(l).display !== 'none' && l.getBoundingClientRect().height > 0; })) && m.svg && m.hit && !m.head && m.t === (lang === 'en' ? 'Dark mode' : '다크 모드') && m.w >= 44 && m.h >= 44 && m.ov <= 0 && m.right <= w && (await th(page)) === 'light' && /day/.test(await saved(page)), JSON.stringify(m));
    await ctx.close();
  }
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
