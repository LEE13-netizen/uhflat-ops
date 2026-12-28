// 커맨드 센터 「현황판 크게」(모든 층, PC) — 「같이」 새 배치와 같은 색 뜻 · 같은 상태 이름 · 같은 범례(2026-12-27 결정 567), 색 뜻은 2026-12-28 질문 585
//   칸 색 = 방 상태 하나: 꽉 찬 빨강 긴급 · 연한 빨강 퇴실 · 정비 전 · 노랑 정비 중 · 초록 입실 대기 · 흰(다크 회색) 투숙 중 · 더 옅은 회색 공실. 열린 업무 = 까만 숫자만, 미확인 테두리 없음 · 운영판과 [기존 배치]의 「같이」는 그대로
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
  const rgb = c => { const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); }, red = ([r, g, b]) => r - Math.max(g, b) > 60, L = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, K = (x, y) => (Math.max(L(x), L(y)) + .05) / (Math.min(L(x), L(y)) + .05);
  const C = [...document.querySelectorAll('.fpw.cc .fpc.ops')].map(e => { const s = getComputedStyle(e), q = x => (e.querySelector(x) || {}).textContent || '', bg = rgb(s.backgroundColor); return { id: e.dataset.room, st: q('.fpw2').trim(), stg: q('.fpstg').trim(), hot: e.classList.contains('hot'), bg: bg.join(), red: red(bg), k: (e.className.match(/\bs-(\w+)/) || [])[1], job: e.classList.contains('job'), num: q('.ccbdg'), low: ['.fpn', '.fpw2', '.fpw2 em', '.fpstg'].map(x => e.querySelector(x)).filter(x => x && x.getClientRects().length).map(x => K(rgb(getComputedStyle(x).color), bg)).filter(v => v < 4.5), need: e.classList.contains('need'), sh: s.boxShadow, hide: (n => { if (!n) return ''; const t = n.textContent, bad = []; for (const v of ['1', '12']) { n.textContent = v; const a = n.getBoundingClientRect(), r = e.getBoundingClientRect(); if (n.scrollWidth > n.clientWidth || a.right > r.right + 1 || a.bottom > r.bottom + 1 || a.top < r.top - 1 || parseFloat(getComputedStyle(n).fontSize) !== 12) bad.push(v + ' 크기'); for (const x of e.querySelectorAll('.fpn,.fpw2,.fpstg')) { const d = document.createRange(); d.selectNodeContents(x); for (const z of d.getClientRects()) if (a.left < z.right - 1 && a.right > z.left + 1 && a.bottom > z.top + 3 && a.top < z.bottom - 3) bad.push(v + ' ' + x.className); } } n.textContent = t; return bad.join(); })(e.querySelector('.ccbdg')) }; });
  return { C, lg: [...document.querySelectorAll('.fpw.cc .cclg li')].map(e => e.textContent.trim()), lgBg: Object.fromEntries([...document.querySelectorAll('.fpw.cc .cclg i')].map(e => [e.className.slice(2), rgb(getComputedStyle(e).backgroundColor).join()])), cq: !!document.querySelector('.fpw.cc.cq') };
});
(async () => {
  const b = await chromium.launch();
  try {
    for (const [w, th, who] of [[1440, 'dark', 'fo'], [1440, 'day', 'fo'], [1920, 'dark', 'fo'], [1440, 'dark', 'hk']]) {
      const { ctx, page, log } = await boot(b, Object.assign({ w, h: 900, busy: false, time: '2026-12-02T13:20:00+09:00' }, who === 'hk' ? { role: 'hk', auth: HK } : {})), tag = `${w} ${th === 'day' ? '주간' : '다크'} ${who === 'hk' ? '키핑 부서장' : '프론트'}`;
      if (th === 'day') await page.evaluate(() => { if (document.documentElement.dataset.theme !== 'light') document.getElementById('themeBtn').click(); });
      const ids = await seed(page); await page.waitForTimeout(500); await goTab(page, 'center');
      const [heroLg, heroBg] = await page.evaluate(() => { document.querySelector('[data-ccmode="both"]').click(); const rgb = c => { const k = document.createElement('canvas').getContext('2d'); k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3).join(); }, e = document.querySelector('.hero button.hr'), k = e.className, o = {};
        for (const x of ['hot', 'out', 'ing', 'rdy', 'stay', 'vac']) { e.className = k.replace(/\bv-\w+/, 'v-' + x); o[x] = rgb(getComputedStyle(e.querySelector('.hr-t')).fill); } e.className = k; return [[...document.querySelectorAll('.hero .hrfoot li')].map(e => e.textContent.trim()), o]; });
      await page.evaluate(() => document.querySelector('[data-ccmode="map"]').click()); await page.waitForTimeout(600);
      let C = [], v; const n = await page.locator('.ccbsw button').count(); for (let i = 0; i < Math.max(1, n); i++) { if (n) { await page.locator('.ccbsw button').nth(i).click(); await page.waitForTimeout(400); } v = await look(page); C = C.concat(v.C); }
      const at = id => C.find(c => c.id === id) || {}, B = Object.keys(ids).filter(k => at(ids[k].wait).id);
      const HB = heroBg.hot, G = ['out', 'ing', 'rdy', 'stay', 'vac'], one = k => [...new Set(C.filter(c => !c.hot && (k === 'vac' ? /^(vac|none|ooo)$/ : k === 'stay' ? /^(stay|cin)$/ : new RegExp('^' + k + '$')).test(c.k)).map(c => c.bg))];
      rec(`${tag}: 꽉 찬 진한 빨강 = 긴급뿐(긴급은 상태와 상관없이 모두 같은 색)`, B.length === (who === 'hk' ? 1 : 2) && C.filter(c => c.hot).length >= 2 * B.length && new Set(C.filter(c => c.hot).map(c => c.bg)).size === 1 && !C.some(c => !c.hot && c.bg === C.find(x => x.hot).bg), JSON.stringify([B, HB]));
      rec(`${tag}: 칸 색 = 방 상태 하나 — 정비 전 · 정비 중 · 입실 대기 · 투숙 중 · 공실이 저마다 한 색이고 서로 다름`, G.every(k => one(k).length === 1) && new Set(G.map(k => one(k)[0])).size === 5 && B.every(k => at(ids[k].before).bg === at(ids[k].wait).bg), JSON.stringify(G.map(k => [k, one(k)])));
      rec(`${tag}: 색 = 「같이」 · 범례와 같은 값`, G.every(k => one(k)[0] === heroBg[k] && one(k)[0] === v.lgBg[k]), JSON.stringify([heroBg, v.lgBg]));
      rec(`${tag}: 열린 업무 = 칸 색이 아니라 숫자로만`, B.every(k => at(ids[k].job).job && at(ids[k].job).num === '1' && at(ids[k].job).bg === one('stay')[0]), JSON.stringify(B.map(k => at(ids[k].job))));
      rec(`${tag}: 미확인 방에 테두리 없음(위 띠의 숫자로만) · 업무 숫자 12px, 두 자리도 안 잘리고 호수 · 상태 글자를 가리지 않음`, C.some(c => c.need) && C.every(c => !/2px inset/.test(c.sh) && !c.hide), JSON.stringify(C.filter(c => /2px inset/.test(c.sh) || c.hide).map(c => [c.id, c.hide, c.sh]).slice(0, 5)));
      rec(`${tag}: 글자 대비 4.5 · 모든 칸에 상태 글자(색만으로 구분하지 않음)`, C.every(c => !c.low.length && c.st), JSON.stringify(C.filter(c => c.low.length || !c.st).slice(0, 5)));
      rec(`${tag}: 상태 이름 = 「같이」와 같음`, B.every(k => /^퇴실/.test(at(ids[k].before).st) && /정비 전/.test(at(ids[k].wait).st) && /정비 중/.test(at(ids[k].ing).st) && /입실 대기/.test(at(ids[k].rdy).st)) && !C.some(c => /퇴실 완료|청소 중/.test(c.st)), JSON.stringify([...new Set(C.map(c => c.st))]));
      rec(`${tag}: 한 칸에 같은 뜻 이름 둘 없음`, !C.some(c => /퇴실 완료|청소 중|입실 가능/.test(c.stg)), JSON.stringify([...new Set(C.map(c => c.st + ' / ' + c.stg))]));
      if (who === 'hk') rec(`${tag}: 인스펙 대기는 그대로 보임`, /인스펙 대기/.test(at(ids[B[0]].insp).st + at(ids[B[0]].insp).stg), JSON.stringify(at(ids[B[0]].insp)));
      rec(`${tag}: 범례 8개 = 「같이」와 글자 · 순서까지 같음`, v.cq && v.lg.join('|') === '긴급|퇴실 · 정비 전|정비 중|입실 대기|투숙 중|공실|열린 업무|타 운영사' && v.lg.join() === heroLg.join(), JSON.stringify([v.lg, heroLg]));
      if (w === 1440 && th === 'dark' && who === 'fo') { await goTab(page, 'board'); await page.waitForTimeout(500); const r = await page.evaluate(() => [document.querySelectorAll('.fpw.ops .fpc.ops').length, document.querySelectorAll('.cq').length]); rec('운영판에는 이 모양이 섞이지 않음', r[0] > 20 && r[1] === 0, JSON.stringify(r)); }
      rec(`${tag}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close();
    }
    { const { ctx, page } = await boot(b, { old: true, busy: false }); await goTab(page, 'center'); await page.evaluate(() => document.querySelector('[data-ccmode="both"]').click()); await page.waitForTimeout(500); const r = await page.evaluate(() => [document.querySelectorAll('.fpc').length, document.querySelectorAll('.cq').length]); rec('[기존 배치] 「같이」는 그대로', r[0] > 5 && r[1] === 0, JSON.stringify(r)); await ctx.close(); }
  } finally { await b.close(); }
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
