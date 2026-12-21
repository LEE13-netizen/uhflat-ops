// 청소 · 재실 표 PC 다듬기 시험 (2026-12-19, 대표 질문 "이거는 왜 이렇게 됨? 깨진 거?" — Ops 11기 전달, 테스트 데이터 · 12/2)
//   ① 스크롤해도 미마감 띠 · 붙은 머리줄 뒤로 숨는 표 줄 0: 표 머리 줄이 띠 바로 아래에 붙음(PC 1280 · 1440 · 1750, 주간 · 다크, 머리줄 붙음 · 안 붙음)
//   ② 재실 줄 한 줄 높이: 요청 시각 · ✎ 메모가 한 줄(「오늘 청소표 메모 있음」은 2026-12-21 화면에서 뺌 — memoFlag 값은 그대로 넣어 둠)(60px 이하) → 1440×900에서 한 화면 12줄 이상
//   ③ 표가 상자 폭과 같고 남는 폭은 메모 칸이 가짐(연락처 · 발송확인 칸 뒤 칠해진 빈 칸 없음) · 화면 옆 넘침 0
//   ⑤ 퇴실 줄: 프론트 단추가 PC는 메모 칸 같은 줄(60px 이하 · 1440 12줄 이상), 휴대폰은 둘째 줄 · 단추는 한 벌
//   ④ 휴대폰 390 · 360: 지금 모양 그대로(옆으로 미는 상자 · 머리 줄 붙이기 없음) · 옆 넘침 0
// 요청 시각 · 메모 있음 표시는 지어낸 값이다(손님 정보 없음).
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
{ const d = seed.roomDays[D], ids = Object.keys(d.rooms).filter(k => d.rooms[k].stay === '연박');
  d.requests = Object.fromEntries(ids.map(i => [i, { from: '10:00', to: '18:00' }])); d.memoFlag = Object.fromEntries(ids.filter((_, i) => i % 2 === 0).map(i => [i, true])); }
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (w, h, theme, { stickHead = false } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, th]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', th); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, theme]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(`${D}T14:30:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(800);
    if (stickHead) { await p.addStyleTag({ content: 'html.hd-tall header,header{position:sticky!important;top:0}' }); await p.evaluate(() => { document.documentElement.classList.remove('hd-tall'); dispatchEvent(new Event('resize')); }); await p.waitForTimeout(300);
      await p.evaluate(() => document.documentElement.classList.remove('hd-tall')); }
    return { p, ctx };
  };
  // 첫 재실 줄로 스크롤한 뒤 잼: 붙어 있는 것(머리줄 · 띠)의 아래 끝, 표 머리 줄 위치, 그 아래 온전히 보이는 줄 수, 숨은 줄
  const measure = (p, kind) => p.evaluate(kind => {
    const t = document.querySelector('table.ct'); const first = t.querySelector(kind === 'stay' ? 'tr.ck-lite[data-ctrow],tr.ck-full[data-ctrow]' : 'tr[data-ctrow]');
    scrollTo(0, first.getBoundingClientRect().top + scrollY - 40);
    const hd = document.querySelector('header'), ob = document.getElementById('openbar');
    const hb = getComputedStyle(hd).position === 'sticky' ? hd.getBoundingClientRect().bottom : 0, obb = ob && !ob.hidden ? ob.getBoundingClientRect().bottom : 0, cover = Math.max(hb, obb);
    const th = t.querySelector('thead th').getBoundingClientRect(), stuck = Math.abs(th.top - cover) <= 1.5, edge = stuck ? th.bottom : cover;
    const rows = [...t.querySelectorAll('tr[data-ctrow]')], vis = rows.filter(r => { const x = r.getBoundingClientRect(); return x.top >= edge - 0.5 && x.bottom <= innerHeight + 0.5; });
    const stayH = [...t.querySelectorAll('tr.ck-lite[data-ctrow],tr.ck-full[data-ctrow]')].slice(0, 12).map(r => Math.round(r.getBoundingClientRect().height));
    const wrap = t.parentElement.getBoundingClientRect(), ths = [...t.querySelectorAll('thead th')].filter(e => e.getClientRects().length).map(e => ({ c: e.className, t: e.innerText.trim(), w: Math.round(e.getBoundingClientRect().width) }));
    const memo = ths.find(x => /ctmemoc/.test(x.c)), widest = ths.reduce((a, x) => x.w > a.w ? x : a, { w: 0 });
    const memoLines = [...t.querySelectorAll('tr.ck-lite[data-ctrow] td.ctmemoc')].slice(0, 8).map(td => { const tops = new Set([...td.querySelectorAll('.ctreq,.ctshm,.ctmemo')].map(e => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))); return tops.size; });
    return { cover: Math.round(cover), thTop: Math.round(th.top), stuck, vis: vis.length, stayH, tw: Math.round(t.getBoundingClientRect().width), ww: Math.round(wrap.width), memo: memo && memo.w, widest: widest.t, last: ths.length ? ths[ths.length - 1] : null, memoLines, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, thPos: getComputedStyle(t.querySelector('thead th')).position, wrapOv: getComputedStyle(t.parentElement).overflowX };
  }, kind);

  for (const [w, theme, stickHead] of [[1280, 'day', false], [1440, 'day', false], [1750, 'day', false], [1440, 'night', false], [1440, 'day', true], [1750, 'night', true]]) {
    const { p, ctx } = await open(w, 900, theme, { stickHead }); const m = await measure(p, 'stay'), L = `${w} ${theme === 'day' ? '주간' : '다크'} 머리줄 ${stickHead ? '붙음' : '안 붙음'}`;
    rec(`① ${L}: 표 머리 줄이 띠(머리줄) 바로 아래 — 띠 뒤로 숨는 줄 0`, m.stuck && m.cover > 0, `띠 아래 끝 ${m.cover} · 표 머리 ${m.thTop}`);
    rec(`② ${L}: 재실 줄 높이 60px 이하(시각 · 메모 있음 · ✎ 메모 한 줄)`, m.stayH.length && m.stayH.every(x => x <= 60) && m.memoLines.every(n => n === 1), `줄 높이 ${m.stayH.join(',')} · 메모 칸 줄 수 ${m.memoLines.join(',')}`);
    if (w === 1440) { rec(`② ${L}: 한 화면 재실 12줄 이상`, m.vis >= 12, `${m.vis}줄`); console.log(`[NOTE] ${L}: 한 화면 재실 ${m.vis}줄`); }
    rec(`③ ${L}: 표 = 상자 폭 · 가장 넓은 칸 = 메모 · 끝 칸(발송확인) 120px 이하 · 옆 넘침 0`, Math.abs(m.tw - m.ww) <= 1 && /메모|비고/.test(m.widest) && m.last && m.last.w <= 120 && m.over <= 0, JSON.stringify({ tw: m.tw, ww: m.ww, memo: m.memo, widest: m.widest, last: m.last, over: m.over }));
    await ctx.close();
  }
  // ⑤ 퇴실 줄(2026-12-19 대표 지시 "퇴실 줄 높이도 같이 고쳐줘"): 프론트 단추(당일 입실 · 레이트·연장·우선 · 비번 제공 …)가 PC는 메모 칸 같은 줄, 휴대폰은 둘째 줄 — 단추는 한 벌, 폭이 바뀌면 자리만 바뀜
  const foCount = p => p.evaluate(() => { const t = document.querySelector('table.ct'), out = [...t.querySelectorAll('tr[data-ctrow].ck-out')];
    const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const pw = [...t.querySelectorAll('[data-svc="pw"]')], ed = [...t.querySelectorAll('[data-svc="edit"]')];
    return { out: out.length, outH: out.slice(0, 12).map(r => Math.round(r.getBoundingClientRect().height)), pw: pw.length, pwVis: pw.filter(e => vis(e.closest('label') || e)).length, ed: ed.length, inl: t.querySelectorAll('td.ctmemoc>.ctfoi').length, sub: t.querySelectorAll('tr.ctfoa').length,
      small: [...t.querySelectorAll('td.ctmemoc>.ctfoi button, td.ctmemoc>.ctfoi .tg')].filter(vis).filter(e => e.getBoundingClientRect().height < 44).length }; });
  { const { p, ctx } = await open(1440, 900, 'day'); const m = await measure(p, 'out'), c = await foCount(p);
    rec('⑤ 1440 주간: 퇴실 줄 높이 60px 이하 · 프론트 단추는 메모 칸 같은 줄(둘째 줄 0) · 단추 44px', c.out > 3 && c.outH.every(x => x <= 60) && c.sub === 0 && c.inl === c.out && c.small === 0, JSON.stringify(c));
    rec('⑤ 1440 주간: 한 화면 퇴실 12줄 이상', m.vis >= 12, `${m.vis}줄`); console.log(`[NOTE] 1440 주간: 한 화면 퇴실 ${m.vis}줄`);
    rec('⑤ 단추는 한 벌(비번 제공 · 레이트·연장·우선 = 퇴실 방 수)', c.pw === c.out && c.pwVis === c.out && c.ed === c.out, JSON.stringify(c));
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(600); const c2 = await foCount(p);
    rec('⑤ 창을 휴대폰 폭으로 줄이면 단추가 둘째 줄로(한 벌 그대로)', c2.inl === 0 && c2.sub === c2.out && c2.pw === c2.out && c2.pwVis === c2.out, JSON.stringify(c2));
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(600); const c3 = await foCount(p);
    rec('⑤ 다시 PC 폭이면 같은 줄로', c3.sub === 0 && c3.inl === c3.out && c3.pw === c3.out, JSON.stringify(c3));
    await ctx.close(); }
  for (const [w, theme] of [[1280, 'night'], [1750, 'day']]) { const { p, ctx } = await open(w, 900, theme); await measure(p, 'out'); const c = await foCount(p);
    rec(`⑤ ${w} ${theme === 'day' ? '주간' : '다크'}: 퇴실 줄 높이 60px 이하 · 둘째 줄 0`, c.outH.every(x => x <= 60) && c.sub === 0 && c.small === 0, JSON.stringify(c.outH)); await ctx.close(); }
  for (const w of [390, 360]) {
    const { p, ctx } = await open(w, 844, 'day'); const m = await measure(p, 'stay');
    rec(`④ 휴대폰 ${w}: 표는 지금처럼 옆으로 미는 상자 안(머리 줄 붙이기 안 함) · 옆 넘침 0`, m.wrapOv === 'auto' && !m.stuck && m.over <= 0, `상자 ${m.wrapOv} · 붙음 ${m.stuck} · 넘침 ${m.over}`);
    await ctx.close();
  }
  rec('화면 오류 0', !errs.length, errs.slice(0, 3).join(' / '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
