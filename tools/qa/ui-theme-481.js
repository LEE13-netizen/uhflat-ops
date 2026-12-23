// 2026-12-23 대표 결정(원문 "둘다 블랙앤 그레이 느낌을 기본으로두고 주간 모두 변경할수있께" · 481 = 가 "481 가 그림대로") — 처음 화면 = 다크(블랙 · 그레이)
//   ① 고른 적 없는 기기 · 옛 값(auto) = 다크, [주간 모드]를 고른 기기(day) = 주간 그대로 — 업무 화면 · 정산 4화면 · 로그인 첫 화면
//   ② 화면을 열고 돌아다니기만 해서는 고른 값(opsFrameUi:theme)이 저장되지 않음(누르지 않았는데 주간으로 굳지 않음)
//   ③ 머리줄 단추 1번 = 주간, 다시 1번 = 다크, 새로고침해도 그대로
//   ④ 단순 화면(룸메이드 · 시설)에도 모드 단추: 누르면 바뀌고 저장됨 · 44px 이상 · 360 · 390 폭 한국어 · 영어 머리줄 넘침 0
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
  for (const role of ['hk', 'fm']) for (const w of [360, 390]) for (const lang of ['ko', 'en']) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, l]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (l === 'en') localStorage.setItem('opsFrameUi:lang', 'en'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, lang]);
    const { page } = await open(b, { role, keep: ctx }); 
    await page.evaluate(r => { OPS.Auth = { kind: 'personal', uid: 'u-x', name: '가메이드메이드', owner: false, head: false, lead: false, admin: false, dept: r.toUpperCase(), role: 'staff', allowed: [r.toUpperCase()], homeB: 'main', hbKnown: true, lock() {} }; }, role);
    await page.evaluate(r => { const x = document.querySelector('[data-tab="svc"]'); if (x) x.click(); }, role); await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const s = [...document.querySelectorAll('#fsView [data-duty="start"], #fsView .fsduty button')].find(x => x.offsetParent); if (s) s.click(); }); await page.waitForTimeout(700);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const g = () => page.evaluate(() => { const e = document.querySelector('#fsView [data-fstheme]'); if (!e) return null; const h = e.closest('.fsh').getBoundingClientRect(), r = e.getBoundingClientRect(), bs = [...e.closest('.fsh').querySelectorAll('button')].map(x => x.getBoundingClientRect()); return { w: r.width, h: r.height, svg: !!e.querySelector('svg'), right: Math.max(...bs.map(x => x.right)), n: bs.length, hh: h.height, ov: document.documentElement.scrollWidth - innerWidth, end: !!document.querySelector('.fsh .end'), me: (document.querySelector('.fsh .fsme') || {}).scrollWidth - (document.querySelector('.fsh .fsme') || {}).clientWidth }; });
    const m = await g(); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/fs-${role}-${w}-${lang}.png` });
    await page.evaluate(() => { const e = document.querySelector('#fsView [data-fstheme]'); if (e) e.click(); }); await page.waitForTimeout(250);
    rec(`④ ${role === 'hk' ? '룸메이드' : '시설'} ${w} ${lang}: 모드 단추 44 이상 · 넘침 0 · 누르면 주간 저장`, m && m.svg && m.w >= 44 && m.h >= 44 && m.ov <= 0 && m.right <= w && (await th(page)) === 'light' && /day/.test(await saved(page)), JSON.stringify(m));
    await ctx.close();
  }
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
