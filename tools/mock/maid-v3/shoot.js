// 룸메이드 v3 시안 그림 찍기 + "지금 | 새" 나란히 묶기(2026-12-19). 화면 코드는 바꾸지 않는다.
//   사용: 저장소 맨 위에서  python3 -m http.server 8770 --bind 127.0.0.1  을 띄운 뒤
//         NOW=<capture.js가 찍은 폴더> OUT=tools/mock/maid-v3 node tools/mock/maid-v3/shoot.js
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = 'http://127.0.0.1:8770/tools/mock/maid-v3/mock.html', NOW = process.env.NOW, OUT = process.env.OUT || 'tools/mock/maid-v3', TMP = process.env.TMP || OUT;
// [그림 이름, 지금 그림, 새 시안 화면, 설명]
const PAIRS = [
  ['01-before-duty', 'now-01-before-duty', '01', '근무 시작 전'],
  ['02-mine', 'now-02-mine', '02', '내 방 목록'],
  ['03-takeover', 'now-03-takeover', '03', '[전체 방 보기] · [이 방 내가 할게요]'],
  ['04-linen', 'now-04-work-linen-top', '04', '[청소 기록] 창 — 수건 · 린넨 세기'],
  ['05-linen-done', 'now-05-work-linen-filled', '05', '[회수와 같음] · [더티룸] · [청소 완료]'],
  ['06-insp', 'now-07b-work-insp-lost', '06', '인스펙 — 문제 X · 분실물 [등록]'],
  ['07-insp-end', 'now-08-work-insp-end', '08', '인스펙 끝 → [체크 끝 · 인스펙 대기]'],
  ['08-stay', 'now-10-work-stay', '10', '재실 방 [청소 기록](수건만)'],
  ['09-inspwait', 'now-09-inspwait-row', '09', '청소 완료 뒤 「인스펙 대기」'],
  ['10-report', 'now-11-report', '11', '[문제 알리기](분실물 발견 포함)'],
  ['11-help', 'now-12-help', '12', '[도움](린넨 · 비품 부족)'],
  ['12-bottom', 'now-13-bottom', '14', '아래쪽 · 되돌리기 줄'],
];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const shot = async (s, t, extra, f) => { await p.goto(`${BASE}?s=${s}&t=${t}${extra || ''}`); await p.waitForTimeout(250); await p.screenshot({ path: f }); };
  const NEW = {};
  for (const [, , s] of PAIRS) for (const t of ['day', 'night']) { const f = path.join(TMP, `new-${s}-${t}.png`); await shot(s, t, '', f); NEW[s + t] = f; }
  await shot('02', 'day', '&l=en', path.join(TMP, 'new-02-day-en.png')); await shot('01', 'day', '&l=en', path.join(TMP, 'new-01-day-en.png'));
  await shot('02', 'day', '&p=1', path.join(TMP, 'new-02-day-prop.png'));
  // 측정: 새 시안의 44px · 대비 · 넘침(시안 HTML 기준)
  const M = {};
  for (const [, , s] of PAIRS) for (const t of ['day', 'night']) { await p.goto(`${BASE}?s=${s}&t=${t}`); await p.waitForTimeout(150);
    M[s + '-' + t] = await p.evaluate(() => { const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const lum = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (v.length > 3 && v[3] < 1) return null; return .2126 * f(v[0]) + .7152 * f(v[1]) + .0722 * f(v[2]); function f(x) { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); } };
      const bgOf = e => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; const m = String(c).match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (v.length < 4 || v[3] > .9) return c; } } return getComputedStyle(document.body).backgroundColor; };
      const small = [...document.querySelectorAll('button')].filter(shown).filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 12));
      const low = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.textContent.trim(), el = n.parentElement; if (!t || !el || !shown(el) || el.closest('.scrim') ) continue; if (el.closest('.sheet') == null && document.querySelector('.scrim')) continue; const a = lum(getComputedStyle(el).color), c = lum(bgOf(el)); if (a == null || c == null) continue; const r = (Math.max(a, c) + .05) / (Math.min(a, c) + .05); if (r < 4.5 && low.length < 6) low.push(t.slice(0, 14) + ' ' + r.toFixed(2)); }
      return { small, low, ovf: document.documentElement.scrollWidth > innerWidth + 1 }; }); }
  fs.writeFileSync(path.join(TMP, 'new-metrics.json'), JSON.stringify(M, null, 1));
  // 나란히 묶기: 왼쪽 지금 · 오른쪽 새(같은 크기 390×844)
  const cp = await (await b.newContext({ viewport: { width: 860, height: 960 }, deviceScaleFactor: 1 })).newPage();
  const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const pair = async (L, R, title, f, lab = ['지금', '새 시안 v3']) => { await cp.setContent(`<html><body style="margin:0;background:#E9E9E6;font-family:-apple-system,'Noto Sans KR',sans-serif;color:#1D1D1F">
    <div style="padding:14px 20px 10px;font-size:20px;font-weight:700">${title}</div><div style="display:flex;gap:40px;padding:0 20px">
    ${[[L, lab[0]], [R, lab[1]]].map(([x, t], i) => `<div><div style="font-size:15px;font-weight:700;margin:0 0 8px;color:${i ? '#1D1D1F' : '#62626A'}">${t}</div><img src="${img(x)}" style="width:390px;height:844px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.18);display:block"></div>`).join('')}</div></body></html>`);
    await cp.screenshot({ path: f, fullPage: true }); console.log('묶음', f); };
  for (const [name, now, s, desc] of PAIRS) for (const t of ['day', 'night']) await pair(path.join(NOW, `${now}-${t}.png`), NEW[s + t], `${name.slice(0, 2)}. ${desc} · ${t === 'day' ? '주간 모드' : '다크 모드'}`, path.join(OUT, `${name}-${t}.png`));
  await pair(path.join(NOW, 'now-02-mine-day-en.png'), path.join(TMP, 'new-02-day-en.png'), '13. 영어 화면 — 내 방 목록 · 주간 모드', path.join(OUT, '13-english-day.png'));
  await pair(path.join(TMP, 'new-02-day.png'), path.join(TMP, 'new-02-day-prop.png'), '14. 제안(대표 결정 전 적용 안 함) — 왼쪽 기본 시안 · 오른쪽 제안 P1 · P2', path.join(OUT, '14-proposal-day.png'), ['기본 시안(제안 없음)', '제안 P1 · P2 넣은 판']);
  await b.close();
})().catch(e => { console.log('중단', e.message); process.exit(1); });
