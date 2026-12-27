// 커맨드 센터 「금일 입실」 줄 — PC도 채팅 칸은 300~440px(2026-12-27 급한 고침: 단추 3개가 성함을 한 글자씩 세로로 밀어냄)
//   새 배치 · 기존 배치 × 창 1240 · 1366 · 1440 · 1536 · 1680 · 1920 × 한국어 · 영어 · 넓은 글꼴(DejaVu Sans): 성함 한 줄 · 줄 높이 · 단추 넘침 0. 휴대폰 390 · 360
const { boot, goTab } = require('./ui-slim.js'), { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 600)}`); };
const D = '2026-12-02', OUT = '2026-12-04';
const PREP = ([D, OUT]) => {   // 0107이 있는 서버 + 성함(지어낸 값)
  OPS.Auth.uid = 'u-me2'; const S = OPS.Store, r0 = OPS.SB.rpc, rd = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, ids = Object.keys(rd).filter(k => /입실/.test(rd[k].stay || '')).sort(), N = ['김가짜', '남궁가짜이름', 'Fakename Alexandria', '이가짜'];
  const y = '2026-12-01', rows = ids.map((room, i) => ({ room, ci: D, out: OUT, nights: 2, state: 'future', name: N[i % 4], platform: '아고다' }));
  OPS.SB.rpc = async (fn, a) => fn === 'guest_first_can' ? { data: true, error: null } : fn === 'guest_recon' ? { data: { rows, full: true, n: rows.length, lastSync: null }, error: null } : r0(fn, a);
  const free = Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:property')).main || {}).rooms || {}).filter(k => /^main-/.test(k) && !rd[k]).sort().slice(0, 3);
  const put = (room, pre) => { rows.push({ room, ci: D, out: OUT, nights: 2, state: 'future', name: '박가짜', platform: '' }); return S.set('manualStays', room + '__' + D, { roomId: room, b: 'main', no: room.split('-')[1], start: D, nights: 2, memo: '', at: Date.now(), pre }); };
  return (async () => { const g = window.__guardRole; window.__guardRole = 'MG'; try { if (free[0]) await put(free[0], { k: 'new', at: Date.now() }); if (free[1]) await put(free[1], { k: 'new', at: Date.now(), conf: 1 }); if (free[2]) await put(free[2], { k: 'new', at: Date.now(), other: ids[0] }); } finally { window.__guardRole = g; } return ids.length; })();
};
const LOOK = () => {
  const c = document.querySelector('.ccarr .arrcard'); if (!c) return null; const lines = e => { const r = document.createRange(); r.selectNodeContents(e); const t = new Set([...r.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top / 6))); return t.size; };
  if (!c.querySelector('.wkwl.t')) c.insertAdjacentHTML('beforeend', '<div class="wkwl t"><div><span><b>최가짜윙스</b><small>윙스 1204호 · 2박 · 아고다</small></span><button type="button" class="btn sm">이 손님 입실</button></div></div>');
  const L = [...c.querySelectorAll('.arr-r')].filter(e => e.offsetHeight), bad = [], out = { w: Math.round(c.clientWidth), n: L.length, mv: L.filter(e => e.querySelector('[data-wk="move"]')).length, tag: L.filter(e => e.querySelector('.arr-tag')).length, max: 0, maxTag: 0 };
  for (const e of L) { const no = e.querySelector('.arr-no').textContent, nm = e.querySelector('.arr-nm'), rd = e.querySelector('.arr-rd'), t = e.querySelector('.arr-tag'), h = e.offsetHeight; out[t ? 'maxTag' : 'max'] = Math.max(out[t ? 'maxTag' : 'max'], h);
    const ko = !/[A-Za-z]/.test(nm.textContent); if (lines(nm) > (ko ? 1 : 2) || (/^.가짜$/.test(nm.textContent) && lines(nm) > 1)) bad.push(no + ' 성함 ' + lines(nm) + '줄'); if (lines(rd) > 2) bad.push(no + ' 상태 ' + lines(rd) + '줄'); }
  const C = c.getBoundingClientRect(); for (const b of c.querySelectorAll('.arr-r .btn,.arr-r .arr-no,.wkwl .btn,.arrnew')) { if (!b.offsetHeight) continue; const q = b.getBoundingClientRect(); if (q.right > C.right + .5 || q.left < C.left - .5 || b.scrollWidth > b.clientWidth + 1 || lines(b) > (b.matches('.arr-no') ? 2 : 1)) bad.push('단추 「' + b.textContent.trim() + '」 넘침 · 두 줄'); }
  const ov = [...c.querySelectorAll('.arr-r')].filter(e => { const B = [...e.children].map(x => x.getBoundingClientRect()).filter(q => q.width && q.height); return B.some((p, i) => B.some((q, j) => j > i && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)); }).length; if (ov) bad.push('칸 겹침 ' + ov);
  if (lines(c.querySelector('.wkwl.t b')) > 1) bad.push('윙스 줄 성함'); if (c.scrollWidth > c.clientWidth + 1) bad.push('카드 옆 넘침'); return Object.assign(out, { bad: [...new Set(bad)].slice(0, 6), nbad: bad.length });
};
(async () => {
  const b = await chromium.launch(), J = []; for (const lay of ['new', 'old']) for (const v of ['ko', 'en', 'wide', 'enwide']) if (!process.env.ONE || process.env.ONE === lay + v) J.push([lay, v]);
  await Promise.all([1, 2, 3].map(async () => { while (J.length) { const [lay, v] = J.shift(), nm = (lay === 'new' ? '새 배치' : '기존 배치') + ' · ' + { ko: '한국어', en: '영어', wide: '넓은 글꼴', enwide: '영어 · 넓은 글꼴' }[v];
    const { ctx, page, log } = await boot(b, { w: 1440, h: 900, busy: false, old: lay === 'old' }); await page.evaluate(PREP, [D, OUT]);
    if (/wide/.test(v)) await page.addStyleTag({ content: '*{font-family:"DejaVu Sans"!important}' });
    if (/^en/.test(v)) await page.evaluate(() => { const e = document.querySelector('[data-lang="en"],#langBtn,.langbtn'); if (e) e.click(); }); await page.waitForTimeout(300);
    await goTab(page, 'center'); await page.evaluate(() => { const e = document.querySelector('[data-ccmode="both"]'); if (e) e.click(); }); await page.waitForTimeout(500);
    const tab = await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find(x => /금일 입실|Arrivals|arrivals|Today.*check-in/i.test(x.textContent) && x.closest('[role=tablist],.ctabs,.cctabs,.chtabs')) || document.querySelector('[data-cctab="arr"],[data-chtab="arr"]'); if (e) e.click(); return e && e.outerHTML.slice(0, 160); }); await page.waitForTimeout(900);
    for (const w of [1240, 1366, 1440, 1536, 1680, 1920].concat(lay === 'new' ? [390, 360] : [])) { await page.setViewportSize({ width: w, height: w < 600 ? 780 : 900 }); await page.waitForTimeout(500); if (w < 600) { await page.evaluate(() => { const e = document.querySelector('[data-ccmode="chat"]'); if (e) e.click(); }); await page.waitForTimeout(400); }
      const q = await page.evaluate(LOOK); rec(`${nm} · 창 ${w}: 성함 한 줄 · 줄 높이 · 단추 잘림 0`, q && q.mv > 0 && q.tag > 1 && !q.nbad && q.max <= (/^en/.test(v) ? 215 : 170) && q.maxTag <= (/^en/.test(v) ? 290 : 250), q ? JSON.stringify(q) : '카드 없음 ' + tab);
      if (process.env.SHOT && (w === 1440 || w === 1240)) await page.screenshot({ path: `${process.env.SHOT}/arr-${lay}-${v}-${w}.png` }); }
    const E = log.filter(x => /pageerror/.test(x)); rec(`${nm}: 화면 오류 없음`, !E.length, E.join(' | ')); await ctx.close(); } }));
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
