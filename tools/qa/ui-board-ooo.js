// 재검수 ⑤(2026-12-23) B1: 판매 중지 방은 배치도에서 팔 수 있는 방처럼 보이면 안 된다 — 칸 글자 「판매 중지」 · 초록 테두리 없음 · 공실/입실 대기로 세지 않음(운영판 PC · 휴대폰 펼친 층 — 커맨드 센터는 ui-center ㉕)
//   B5: 붙은 단추(배치도 · 청소표 · 운영 요약 / 전체 · 본관 · 신관)의 고른 칸 = 테두리 3:1 이상
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 320)}`); };
const seen = page => page.evaluate(() => [...document.querySelectorAll('.fpw.ops .fpc.ops[data-room],.fpw.ops .fpc.ops[data-fps]')].map(e => { const s = getComputedStyle(e); return { id: e.dataset.room || e.dataset.fps, k: (e.className.match(/\bs-(\w+)/) || [])[1], cls: e.className, t: e.innerText.replace(/\s+/g, ' ').trim(), say: e.getAttribute('aria-label'), sh: s.boxShadow, over: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; }));
const cnt = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fpsum [data-fpk]')].map(b => [b.dataset.fpk, +b.querySelector('b').textContent])));
const setOoo = (page, ids, on) => page.evaluate(async ([ids, on]) => { const g = window.__guardRole; window.__guardRole = 'MG'; for (const id of ids) await window.OPS.Store.set('ooo', id, { on, roomId: id, why: '시험 수리', at: Date.now(), by: '시험', role: 'MG' }); window.__guardRole = g; }, [ids, on]);
const tab = async (page, t) => { await page.evaluate(t => { const b = document.querySelector(`[data-tab="${t}"]`); if (b) b.click(); }, t); await page.waitForTimeout(700); };
(async () => {
  const b = await chromium.launch(); let pick = null;
  for (const mobile of [false, true]) {
    const tag = mobile ? '휴대폰' : 'PC', { page, ctx } = await open(b, { role: 'fo', mobile, bmode: '' }); if (!mobile) await page.setViewportSize({ width: 1440, height: 900 }); await tab(page, 'board');
    const openFl = async id => { if (!mobile) return; const f = id.split('-').pop().slice(0, -2), bd = id.slice(0, id.lastIndexOf('-')); await page.evaluate(k => { const e = [...document.querySelectorAll('[data-fpo]')].find(x => x.dataset.fpo === k); if (e && e.getAttribute('aria-expanded') !== 'true') e.click(); }, bd + '|' + f); await page.waitForTimeout(400); };
    if (!pick) { const L = await seen(page), one = k => L.find(x => x.k === k && !/\b(job|need|hot)\b/.test(x.cls)) || L.find(x => x.k === k); pick = { rdy: one('rdy'), rdy2: L.filter(x => x.k === 'rdy' && x !== one('rdy'))[0], stay: one('stay'), out: one('out') }; }
    const P = Object.entries(pick).filter(x => x[1]).map(([k, x]) => [k, x.id]), before = await cnt(page); if (!mobile) rec('자료에 입실 대기 둘 · 투숙 중 · 퇴실 방이 있음', P.length === 4, P.map(x => x[0]).join());
    const top0 = await page.evaluate(() => { const e = document.querySelector('.fptop') || document.querySelector('.fpline'); return e.getBoundingClientRect().height; });
    await setOoo(page, P.map(x => x[1]), true); await page.waitForTimeout(900); const after = await cnt(page);
    for (const [k, id] of P) { await openFl(id); const c = (await seen(page)).find(x => x.id === id), free = /^rdy/.test(k);
      rec(`B1 ${tag} 운영판 · ${k} 방을 판매 중지 → ${free ? '글자 「판매 중지」 · 회색(입실 대기 · 공실 아님)' : '상태는 그대로 + 「판매 중지」'}`, c && /판매 중지/.test(c.say) && !c.over && (free ? c.k === 'ooo' && /판매 중지/.test(c.t) && !/공실|입실 대기/.test(c.t + c.say) : c.k === k && /판매 중지/.test(c.t)), JSON.stringify(c && { k: c.k, t: c.t, say: c.say, over: c.over })); }
    const n = await page.evaluate(() => { const e = document.querySelector('.fpoooN'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
    rec(`B1 ${tag}: 위 숫자 — 입실 대기에서 두 실 빠지고(공실로 옮겨 세지도 않음) 「판매 중지 2실」로 따로`, after.rdy === before.rdy - 2 && after.vac === before.vac && after.stay === before.stay && /판매 중지 2 ?실/.test(n), JSON.stringify({ before, after, n }));
    const top1 = await page.evaluate(() => { const e = document.querySelector('.fptop') || document.querySelector('.fpline'); return e.getBoundingClientRect().height; });
    rec(`B1 ${tag}: 「판매 중지 n실」이 줄을 늘리지 않음`, top1 <= top0 + 1, `${top0} → ${top1}`);
    await setOoo(page, P.map(x => x[1]), false); await page.waitForTimeout(700); await tab(page, 'board'); const back = await cnt(page);
    rec(`B1 ${tag}: 판매 중지를 풀면 원래 숫자로 · 「판매 중지 n실」 사라짐`, JSON.stringify(back) === JSON.stringify(before) && !(await page.locator('.fpoooN').count()), JSON.stringify(back));
    if (!mobile) for (const day of [false, true]) { await page.evaluate(d => { if ((document.documentElement.dataset.theme === 'light') !== d) document.getElementById('themeBtn').click(); }, day); await page.waitForTimeout(500);
      const v = await page.evaluate(() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), px = (...cs) => { cv.fillStyle = '#000'; cv.fillRect(0, 0, 1, 1); cs.forEach(c => { cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); }); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const L = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, K = (x, y) => (Math.max(L(x), L(y)) + .05) / (Math.min(L(x), L(y)) + .05);
        return ['.viewsw', '.seg2'].map(s => { const e = [...document.querySelectorAll(s + ' button[aria-pressed=true]')].find(x => x.offsetParent); if (!e) return [s, null]; const m = getComputedStyle(e).boxShadow.match(/(rgba?\([^)]*\)|color\([^)]*\)) 0px 0px 0px 1px inset/); const bgs = []; for (let p = e.parentElement; p; p = p.parentElement) bgs.unshift(getComputedStyle(p).backgroundColor); return [s, m ? +K(px(m[1]), px(...bgs)).toFixed(2) : 0]; }); });
      const got = v.filter(x => x[1] != null); rec(`B5 ${day ? '주간' : '다크'}: 붙은 단추 고른 칸 테두리 3:1 이상`, got.length && got.every(x => x[1] >= 3), JSON.stringify(v)); }
    await ctx.close();
  }
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
