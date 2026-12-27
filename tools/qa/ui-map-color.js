// 커맨드 센터 「현황판 크게」(모든 층, PC) — 「같이」 새 배치와 같은 색 뜻 · 같은 상태 이름 · 같은 범례(2026-12-27 대표 결정 567 = 그림대로, 494와 같은 뜻)
//   꽉 찬 빨강은 긴급만 · 퇴실 · 정비 전 · 정비 중 = 회색 칸 + 아래 한 줄 · 운영판과 [기존 배치]의 「같이」는 그대로
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 900)}`); };
const HK = { dept: 'HK', role: 'staff', head: true, allowed: ['HK'], homeB: 'main', hbKnown: true };
const seed = page => page.evaluate(async () => {   // 두 동에 처리 전 · 정비 전 · 정비 중 · 입실 대기 · 긴급 · 열린 업무를 만든다
  const D = '2026-12-02', RM = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms), DY = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, A = d => ({ name: '시험', uid: 'u-9', role: d, dept: d });
  const cur = id => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[D + '__' + id] || null, S = OPS.Svc, out = {};
  for (const b of ['main', 'annex']) {
    const L = RM.filter(r => r.b === b).map(r => r.no).sort((x, y) => +y - +x), O = L.filter(n => (DY[b + '-' + n] || {}).stay === '퇴실·입실' && !cur(b + '-' + n)), P = L.filter(n => /연박/.test((DY[b + '-' + n] || {}).stay)), id = i => b + '-' + O[i];
    for (const i of [1, 2, 3, 4, 5]) { window.__guardRole = 'FO'; await S.checkout(D, id(i), cur(id(i)), A('FO')); window.__guardRole = 'HK'; if (i > 1) await S.start(D, id(i), cur(id(i)), A('HK')); if (i > 2 && i < 5) await S.cleaned(D, id(i), cur(id(i)), A('HK'), {}); if (i === 3) await S.done(D, id(i), cur(id(i)), A('HK'), {}); }
    window.__guardRole = 'HK'; for (const [no, p] of [[P[2], '긴급'], [P[5], '보통'], [O[5], '긴급']]) await OPS.Core.createTask({ kind: 'etc', title: '시험 업무 ' + no, room: no, building: b, toDept: 'FM', priority: p }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' });
    out[b] = { before: id(0), wait: id(1), ing: id(2), rdy: id(3), insp: id(4), hotIng: id(5), hot: b + '-' + P[2], job: b + '-' + P[5] };
  } window.__guardRole = ''; return out;
});
const look = page => page.evaluate(() => {
  document.querySelectorAll('.fpc').forEach(e => e.getAnimations().forEach(a => { try { a.finish(); } catch (x) { a.cancel(); } }));   // 방금 바뀐 방의 테두리 움직임(몇 초)이 끝난 모습을 잰다
  const rgb = c => { const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); }, red = ([r, g, b]) => r - Math.max(g, b) > 60;
  const C = [...document.querySelectorAll('.fpw.cc .fpc.ops')].map(e => { const s = getComputedStyle(e), q = x => (e.querySelector(x) || {}).textContent || '', bg = rgb(s.backgroundColor); return { id: e.dataset.room, st: q('.fpw2').trim(), stg: q('.fpstg').trim(), hot: e.classList.contains('hot'), bg: bg.join(), red: red(bg), lip: / -[35]px 0/.test(s.boxShadow) }; });
  return { C, lg: [...document.querySelectorAll('.fpw.cc .cclg li')].map(e => e.textContent.trim()), cq: !!document.querySelector('.fpw.cc.cq') };
});
(async () => {
  const b = await chromium.launch();
  try {
    for (const [w, th, who] of [[1440, 'dark', 'fo'], [1440, 'day', 'fo'], [1920, 'dark', 'fo'], [1440, 'dark', 'hk']]) {
      const { ctx, page, log } = await boot(b, Object.assign({ w, h: 900, busy: false, time: '2026-12-02T13:20:00+09:00' }, who === 'hk' ? { role: 'hk', auth: HK } : {})), tag = `${w} ${th === 'day' ? '주간' : '다크'} ${who === 'hk' ? '키핑 부서장' : '프론트'}`;
      if (th === 'day') await page.evaluate(() => { if (document.documentElement.dataset.theme !== 'light') document.getElementById('themeBtn').click(); });
      const ids = await seed(page); await page.waitForTimeout(500); await goTab(page, 'center');
      const heroLg = await page.evaluate(() => { document.querySelector('[data-ccmode="both"]').click(); return [...document.querySelectorAll('.hero .hrfoot li')].map(e => e.textContent.trim()); });
      await page.evaluate(() => document.querySelector('[data-ccmode="map"]').click()); await page.waitForTimeout(600);
      let C = [], v; const n = await page.locator('.ccbsw button').count(); for (let i = 0; i < Math.max(1, n); i++) { if (n) { await page.locator('.ccbsw button').nth(i).click(); await page.waitForTimeout(400); } v = await look(page); C = C.concat(v.C); }
      const at = id => C.find(c => c.id === id) || {}, B = Object.keys(ids).filter(k => at(ids[k].wait).id);
      rec(`${tag}: 꽉 찬 빨강 = 긴급뿐(긴급은 모두 빨강)`, B.length === (who === 'hk' ? 1 : 2) && C.filter(c => c.hot).length >= 2 * B.length && C.every(c => c.red === c.hot), JSON.stringify([B, C.filter(c => c.red !== c.hot).slice(0, 4)]));
      const G = B.flatMap(k => [ids[k].before, ids[k].wait, ids[k].ing, ids[k].rdy]).map(at);
      rec(`${tag}: 퇴실 · 정비 전 · 정비 중 · 입실 대기 = 같은 회색 칸 + 아래 한 줄`, new Set(G.map(c => c.bg)).size === 1 && G.every(c => c.lip), JSON.stringify(G));
      rec(`${tag}: 상태 이름 = 「같이」와 같음`, B.every(k => /^퇴실/.test(at(ids[k].before).st) && /정비 전/.test(at(ids[k].wait).st) && /정비 중/.test(at(ids[k].ing).st) && /입실 대기/.test(at(ids[k].rdy).st)) && !C.some(c => /퇴실 완료|청소 중/.test(c.st)), JSON.stringify([...new Set(C.map(c => c.st))]));
      rec(`${tag}: 한 칸에 같은 뜻 이름 둘 없음`, !C.some(c => /퇴실 완료|청소 중|입실 가능/.test(c.stg)), JSON.stringify([...new Set(C.map(c => c.st + ' / ' + c.stg))]));
      if (who === 'hk') rec(`${tag}: 인스펙 대기는 그대로 보임`, /인스펙 대기/.test(at(ids[B[0]].insp).st + at(ids[B[0]].insp).stg), JSON.stringify(at(ids[B[0]].insp)));
      rec(`${tag}: 범례 7개 = 「같이」와 글자까지 같음`, v.cq && v.lg.length === 7 && v.lg.join() === heroLg.join(), JSON.stringify([v.lg, heroLg]));
      if (w === 1440 && th === 'dark' && who === 'fo') { await goTab(page, 'board'); await page.waitForTimeout(500); const r = await page.evaluate(() => [document.querySelectorAll('.fpw.ops .fpc.ops').length, document.querySelectorAll('.cq').length]); rec('운영판에는 이 모양이 섞이지 않음', r[0] > 20 && r[1] === 0, JSON.stringify(r)); }
      rec(`${tag}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close();
    }
    { const { ctx, page } = await boot(b, { old: true, busy: false }); await goTab(page, 'center'); await page.evaluate(() => document.querySelector('[data-ccmode="both"]').click()); await page.waitForTimeout(500); const r = await page.evaluate(() => [document.querySelectorAll('.fpc').length, document.querySelectorAll('.cq').length]); rec('[기존 배치] 「같이」는 그대로', r[0] > 5 && r[1] === 0, JSON.stringify(r)); await ctx.close(); }
  } finally { await b.close(); }
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
