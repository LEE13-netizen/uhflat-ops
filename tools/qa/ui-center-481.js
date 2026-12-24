// 커맨드 센터 · 운영판 모양(2026-12-23 대표 결정 481 = 가): 할 일 없는 방은 회색, 손이 가야 할 방만 색, 꽉 찬 밝은 빨강 = 긴급뿐, 글자 대비 4.5, 칸 자리 · 크기 그대로
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch();
  for (const [mobile, w] of [[false, 1440], [true, 390]]) for (const day of [false, true]) {
    const { page, ctx } = await open(b, { role: 'fo', mobile, bmode: '' }); await page.setViewportSize({ width: w, height: 900 }); const tag = `${mobile ? '휴대폰' : 'PC'} · ${day ? '주간' : '다크'}`;
    await page.evaluate(d => { if ((document.documentElement.dataset.theme === 'light') !== d) document.getElementById('themeBtn').click(); }, day);
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(700);
    // 실제 칸 하나에 상태 이름을 바꿔 끼워 모든 조합을 잰다(자료에 없는 조합도 빠짐없이)
    if (mobile) { await page.evaluate(() => { const x = document.querySelector('.fpw.ops .fpfl .fph'); if (x) x.click(); }); await page.waitForTimeout(400); }
    const r = await page.evaluate(() => {
      const el = document.querySelector('.fpw.ops .fpc.ops'); if (!el) return null; const keep = el.className; el.style.transition = 'none';
      const V = c => { const m = c.match(/[\d.]+/g).map(Number); return /^color/.test(c) ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); };
      const L = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, K = (x, y) => (Math.max(L(x), L(y)) + .05) / (Math.min(L(x), L(y)) + .05);
      const chroma = c => Math.max(...c) - Math.min(...c), out = {}, low = [];
      for (const s of ['s-stay', 's-cin', 's-rdy', 's-vac', 's-none', 's-ooo', 's-out', 's-ing']) for (const x of ['', 'job', 'need', 'job need', 'job hot', 'hot']) {
        el.className = keep.replace(/\b(s-\w+|job|need|hot|hit|dim|chg|mine)\b/g, '').trim() + ' ' + s + ' ' + x; const g = V(getComputedStyle(el).backgroundColor), box = el.getBoundingClientRect(); out[s + ' ' + x] = { c: Math.round(chroma(g)), g: g.map(Math.round).join(), sh: getComputedStyle(el).boxShadow, wh: Math.round(box.width) + 'x' + Math.round(box.height) };
        el.querySelectorAll('.fpn,.fpw2,.fpw2 em,.fpnm').forEach(t => { const k = K(V(getComputedStyle(t).color), g); if (k < 4.5) low.push(`${s} ${x} ${t.className || t.tagName} ${k.toFixed(1)}`); });
      }
      el.className = keep; return { out, low };
    });
    if (!r) { rec(`${tag}: 배치도 칸이 있음`, false, ''); await ctx.close(); continue; }
    const o = r.out, calm = ['s-stay ', 's-cin ', 's-rdy ', 's-vac ', 's-none ', 's-ooo '], hot = Object.keys(o).filter(k => / hot$/.test(k));
    rec(`① ${tag}: 할 일 없는 방(투숙 중 · 입실 완료 · 입실 대기 · 공실) = 같은 회색 칸`, calm.every(k => o[k].c <= 6) && new Set(calm.map(k => o[k].g)).size === 1, calm.map(k => o[k].g).join(' | '));
    rec(`② ${tag}: 퇴실 · 정비 중 · 열린 업무 = 색이 찬 칸(퇴실 ≠ 정비 중 ≠ 투숙 중 업무)`, ['s-out ', 's-ing ', 's-stay job'].every(k => o[k].c >= 30) && new Set(['s-out ', 's-ing ', 's-stay job'].map(k => o[k].g)).size === 3, ['s-out ', 's-ing ', 's-stay job'].map(k => o[k].g).join(' | '));
    rec(`③ ${tag}: 긴급 = 상태와 상관없이 한 가지 꽉 찬 빨강, 다른 칸에는 없는 색`, new Set(hot.map(k => o[k].g)).size === 1 && !Object.keys(o).some(k => !/ hot$/.test(k) && o[k].g === o[hot[0]].g), o[hot[0]].g);
    rec(`④ ${tag}: 미확인 = 2px 테두리 · 손이 가야 할 방 = 아래쪽 두께, 할 일 없는 방은 없음`, /2px inset/.test(o['s-stay need'].sh) && /-3px 0px 0px inset/.test(o['s-out '].sh) && /-3px 0px 0px inset/.test(o['s-stay job'].sh) && !/-3px/.test(o['s-stay '].sh), o['s-stay need'].sh);
    { const nd = ['s-stay', 's-cin', 's-rdy', 's-vac', 's-none', 's-ooo'].map(s => o[s + ' need']);   // 재검수 ⑤ B2
      rec(`④-2 ${tag}: 미확인만 있는 방 = 면은 회색 그대로 + 주황 테두리(업무가 같이 있을 때만 면에 색)`, nd.every(x => x.g === o['s-stay '].g && /2px inset/.test(x.sh)) && o['s-cin job need'].g !== o['s-cin need'].g, nd.map(x => x.g).join(' | ')); }
    rec(`⑤ ${tag}: 칸 크기는 상태와 상관없이 같음 · 칸 글자 대비 4.5 이상(48가지)`, new Set(Object.values(o).map(x => x.wh)).size === 1 && !r.low.length, r.low.slice(0, 6).join(' / ') || o['s-stay '].wh);
    if (!mobile) { const wd = () => page.evaluate(() => [...document.querySelectorAll('#openbar .obr .ob')].map(e => { const h = e.hidden; e.hidden = false; const w = e.getBoundingClientRect().width; e.hidden = h; return w; })), sh = v => page.evaluate(v => { document.querySelector('link[href*="center-v8"]').disabled = v; }, v);
      const nw = await wd(); await sh(true); await page.waitForTimeout(150); const od = await wd(); await sh(false); rec(`⑥ ${tag}: 띠 칩이 새 모양에서 더 넓어지지 않음(넓어지면 [+n]으로 밀려 안 보임)`, nw.length > 0 && nw.every((x, i) => x <= od[i] + .6), nw.map((x, i) => Math.round(x) + '/' + Math.round(od[i])).join(' ')); }
    if (mobile) rec(`⑥ ${tag}: 상태 글자가 없는 칸 = 왼쪽 선 색으로 투숙 중 · 입실 완료 · 공실이 다름(결정 328)`, new Set(['s-stay ', 's-cin ', 's-vac '].map(k => o[k].sh)).size === 3 && ['s-stay ', 's-cin ', 's-vac '].every(k => / 5px 0px 0px 0px inset/.test(o[k].sh)), o['s-stay '].sh);
    await ctx.close();
  }
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
