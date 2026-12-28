// 2026-12-18 대표 결정 289(Ops 정리 — 설계 docs/업무채팅-웹푸시-설계메모.md 7장): 미마감 띠 = 긴급(빨강) 먼저 · 폭에 안 들어가면 [+n](2026-12-23 재검수 N1에서 '최대 3개'를 바꿈) · 상태 숫자는 진행 막대
//   ① 퇴실 처리는 띠의 빨간 숫자가 아니라 진행 막대 "퇴실 처리 n/전체"(11시 지나 남으면 끝이 빨강 · "퇴실 시간 지남 n") · 누르면 남은 방만
//   ② PC에서 긴급은 모두 보임, 못 들어간 것만 [+n] · 누르면 모두 · [접기]
//   ③ 입실 준비 = 진행 막대 "입실 준비 n/전체", 긴급(15시 지남 등)일 때만 띠에도 · ④ 휴대폰 360: 옆 넘침 0 · 막대 44px
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 260)}`); };
const T = '2026-12-02';
const bar = page => page.evaluate(() => { const b = document.getElementById('openbar'); if (!b || b.hidden) return null;
  const vis = e => e.getBoundingClientRect().width > 0;
  return { hot: [...b.querySelectorAll('.obr .ob.hot:not(.obf)')].filter(vis).map(e => e.dataset.bfset || e.textContent.trim()), more: (b.querySelector('[data-obmore]') || {}).textContent || '',
    prog: [...b.querySelectorAll('.obpg')].map(e => ({ k: e.dataset.bfset, t: e.textContent.replace(/\s+/g, ' ').trim(), late: e.classList.contains('late'), h: Math.round(e.getBoundingClientRect().height) })),
    chips: [...b.querySelectorAll('.obr .ob')].map(e => e.dataset.bfset || '') }; });
(async () => {
  const b = await chromium.launch();
  // 긴급 여러 개 만들기: 손님 아직 있음(답할 것) · 긴급 업무 · 기한 지난 업무 · 15:30(입실 준비 15시 지남)
  const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T15:30:00+09:00' });
  // 어제 퇴실했는데 청소가 안 끝난 방 2개(어제 미완료 — 긴급) → 다시 불러옴
  await page.evaluate(() => { const Y = '2026-12-01', d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[Y], m = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}');
    Object.entries(d.rooms).filter(([i, s]) => /퇴실/.test(s.stay)).slice(0, 2).forEach(([id]) => { m[Y + '__' + id] = { date: Y, roomId: id, co: { at: Date.parse(Y + 'T10:00:00+09:00'), by: 'T', role: 'FO' } }; });
    localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(m)); });
  await page.reload(); await page.waitForTimeout(600);
  { const k = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); } }
  await page.evaluate(async T => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T], ids = Object.entries(d.rooms).filter(([i, s]) => s.stay === '퇴실·입실' || s.stay === '퇴실').map(([i]) => i);
    await OPS.Svc.stillIn(T, ids[0], null, { name: 'qa', uid: '', role: 'HK' });
    window.__guardRole = 'HK';
    const inn = Object.entries(d.rooms).filter(([i, s]) => s.stay === '입실' || s.stay === '퇴실·입실').map(([i]) => i);
    const mk = (id, o) => OPS.Core.createTask(Object.assign({ kind: 'repair', title: '시험 ' + id, room: id.split('-')[1], building: id.split('-')[0], roomId: id, toDept: 'FO', priority: '일반' }, o), { name: 'qa', uid: '', role: 'HK' });
    try { await mk(ids[1], { priority: '긴급' }); await mk(ids[2], { dueAt: Date.now() - 3600000 }); await mk(inn[0], { toDept: 'FM' }); } finally { window.__guardRole = ''; } }, T);
  await page.waitForTimeout(900);
  let B = await bar(page);
  const pre = B && B.prog.find(x => x.k === 'pre');
  rec('① 퇴실 처리 = 진행 막대 "퇴실 처리 n/전체" · 띠에 빨간 "퇴실 시간 지남" 칩 없음', !!pre && /퇴실 처리 \d+\/\d+/.test(pre.t) && !B.chips.includes('pre'), B ? JSON.stringify({ prog: B.prog.map(x => x.t), chips: B.chips }) : '띠 없음');
  rec('① 11시 지나 남은 퇴실 → 막대 끝 빨강 + "퇴실 시간 지남 n"', !!pre && (/퇴실 처리 (\d+)\/\1/.test(pre.t) ? !pre.late : pre.late && /퇴실 시간 지남 \d+/.test(pre.t)), pre && pre.t);
  // 2026-12-23 재검수 N1: 3개로 자르지 않고 띠 폭만큼 — 넓은 화면에서는 긴급(빨강)이 [+n] 뒤로 숨지 않는다. 못 들어간 상태 숫자만 [+n](PC · 휴대폰 여러 폭은 ui-slim)
  const red = () => page.evaluate(() => { const A = [...document.querySelectorAll('#openbar .obr .ob.hot:not(.more)')], m = document.querySelector('#openbar .ob.more'); return { all: A.length, off: A.filter(e => !e.getBoundingClientRect().width).length, chips: document.querySelectorAll('#openbar .obr .ob[hidden]:not(.more)').length, more: m && !m.hidden ? m.textContent.trim() : '' }; });
  const r1 = await red();
  rec('② PC: 긴급이 3개를 넘어도 모두 보임 · 숨은 것이 있으면 [+그 수]', r1.all > 3 && r1.off === 0 && r1.more === (r1.chips ? '+' + r1.chips : ''), JSON.stringify(r1));
  await page.setViewportSize({ width: 620, height: 900 });
  await page.waitForFunction(() => { const m = document.querySelector('#openbar .ob.more'); return m && !m.hidden; }, null, { timeout: 8000 }).catch(() => {});   // 띠는 창 폭이 바뀐 것을 다음 그리기 때 안다 — 느린 기기에서는 0.3초보다 늦다. 끝내 안 생기면 아래에서 실패
  if ((await red()).more) { await page.click('#openbar [data-obmore]'); await page.waitForTimeout(200); const r2 = await red(); rec('② [+n] 누르면 모두 · [접기]', r2.chips === 0 && r2.off === 0 && r2.more === '접기', JSON.stringify(r2));
    await page.click('#openbar [data-obmore]'); await page.waitForTimeout(200); const r3 = await red(); rec('② [접기] → 다시 [+n]', /^\+\d+$|^급/.test(r3.more), JSON.stringify(r3)); } else rec('② 좁히면(620) [+n]이 생김', false, JSON.stringify(await red()));
  await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
  const arr = B && B.prog.find(x => x.k === 'o-arrleft');
  rec('③ 입실 준비 = 진행 막대 "입실 준비 n/전체"(15:30 · 남으면 15시 지남)', !!arr && /입실 준비 \d+\/\d+/.test(arr.t), arr && arr.t);
  const before = await page.evaluate(() => document.querySelectorAll('.rt[data-room]').length);
  await page.click('#openbar .obpg[data-bfset="pre"]'); await page.waitForTimeout(500);
  const after = await page.evaluate(() => document.querySelectorAll('.rt[data-room]').length);
  const leftN = +((pre && pre.t.match(/(\d+)\/(\d+)/)) || [0, 0, 0]).slice(1).reduce((d, a) => a - d);
  rec('① 퇴실 막대를 누르면 현황판이 남은 퇴실 방만', after === leftN && after < before, `누르기 전 ${before}칸 → ${after}칸 · 남은 퇴실 ${leftN}`);
  rec('콘솔 오류 없음', !log.some(l => /pageerror/.test(l)), log.slice(0, 2).join(' | '));
  await ctx.close();
  // ④ 휴대폰(2026-12-18 Ops 지시): 옆으로 밀지 않고 보임 — 긴급 칩이 있으면 둘째 줄은 접고 [퇴실 n/전체 · 입실 n/전체 ▾]로 펼침, 띠 높이 60px 이하
  { const { ctx, page } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T15:30:00+09:00' });
    await page.evaluate(async T => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T], id = Object.entries(d.rooms).filter(([i, s]) => /퇴실/.test(s.stay)).map(([i]) => i)[0];
      await OPS.Svc.stillIn(T, id, null, { name: 'qa', uid: '', role: 'HK' }); }, T); await page.waitForTimeout(800);
    const m = () => page.evaluate(() => { const o = document.getElementById('openbar'), v = e => e && e.getClientRects().length && getComputedStyle(e).display !== 'none', t = document.querySelector('#openbar [data-obprog]');
      return { h: Math.round(o.getBoundingClientRect().height), over: document.documentElement.scrollWidth - innerWidth, tog: v(t) ? t.textContent.trim() : '', togH: v(t) ? Math.round(t.getBoundingClientRect().height) : 0,
        pg: [...o.querySelectorAll('.obpg')].filter(v).map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(r.height), in: r.left >= 0 && r.right <= innerWidth + 1 }; }) }; });
    const m1 = await m();
    const mo = await page.evaluate(() => { const e = document.querySelector('#openbar .ob.more'); return e && !e.hidden ? { t: e.textContent, hot: e.classList.contains('hot'), title: e.title } : null; });
    rec('④ 휴대폰(긴급 있음): 띠 60px 이하 · 진행 막대는 접힘 · 진행 숫자는 [퇴실 n/전체 …] 또는 [+n] 안', m1.h <= 60 && m1.over <= 0 && !m1.pg.length && (/퇴실 \d+\/\d+/.test(m1.tog) || (mo && /퇴실 \d+\/\d+/.test(mo.title))), JSON.stringify({ m1, mo }));
    await page.click(m1.tog ? '#openbar [data-obprog]' : '#openbar [data-obmore]'); await page.waitForTimeout(200); const m2 = await m();
    rec('④ 펼치면 막대가 옆으로 밀지 않고 모두 화면 안 · 44px · 짧은 이름("퇴실 32/114")', m2.pg.length >= 2 && m2.pg.every(x => x.in && x.h >= 44 && /^(퇴실( 처리)?|입실( 준비)?|재실 안내) \d+\/\d+/.test(x.t)) && m2.over <= 0, JSON.stringify(m2.pg));
    await ctx.close(); }
  { const { ctx, page } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T10:30:00+09:00' });
    const m3 = await page.evaluate(() => { const o = document.getElementById('openbar'); const v = e => e.getClientRects().length && getComputedStyle(e).display !== 'none';
      return o && !o.hidden ? { h: Math.round(o.getBoundingClientRect().height), hot: o.querySelectorAll('.ob.hot').length, chips: [...o.querySelectorAll('.obr .ob')].filter(v).length, pg: [...o.querySelectorAll('.obpg')].filter(v).map(e => Math.round(e.getBoundingClientRect().right) <= innerWidth + 1) } : null; });
    rec('④ 휴대폰(칩 없음): 막대 줄이 바로 보이고 화면 안', !m3 || m3.chips > 0 || (m3.pg.length > 0 && m3.pg.every(Boolean)), JSON.stringify(m3));
    await ctx.close(); }
  // ⑤ 2026-12-18 대표 결정 298 = 가: 「중요」 고정(채팅 OPS.ChatPins — 가짜) = 띠 맨 앞 긴급, 최근 고정 먼저, 기존 긴급과 합쳐 최대 3개 · 근무 동 다른 고정 숨김 · 누르면 open(id) · 내리면(목록에서 빠짐 + 알림) 띠에서 사라짐
  { const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T15:30:00+09:00' });
    await page.evaluate(() => { const now = Date.now();
      window.__pins = [{ id: 11, label: '1713 손님 불만', at: now - 60000, by: '부서장A' }, { id: 12, label: '1204 큰 하자 · 물 샘', at: now, by: '부서장B', title: '욕실 천장' }, { id: 13, label: '다른 동 고정', b: 'ZZ', at: now - 5000 }];
      window.__opened = []; OPS.ChatPins = { list: () => window.__pins.slice(), open: id => window.__opened.push(id) }; document.dispatchEvent(new Event('ops:chatpins')); });
    await page.waitForTimeout(300);
    const P = () => page.evaluate(() => { const o = document.getElementById('openbar'), v = e => e.getBoundingClientRect().width > 0;
      return o && !o.hidden ? { hot: [...o.querySelectorAll('.obr .ob.hot:not(.obf)')].filter(v).map(e => e.dataset.pinopen ? 'pin:' + e.dataset.pinopen : (e.dataset.bfset || 'x')), more: ((o.querySelector('[data-obmore]') || {}).textContent || '').trim(), t: (o.querySelector('[data-pinopen="12"]') || {}).title || '' } : null; });
    const p1 = await P();
    rec('⑤ 「중요」 고정 = 띠 맨 앞 긴급 · 최근 고정 먼저(12 → 13 → 11) · 다른 긴급도 뒤에 그대로 보임', p1 && p1.hot.slice(0, 3).join() === 'pin:12,pin:13,pin:11' && p1.hot.length > 3, JSON.stringify(p1));
    rec('⑤ 툴팁 = 내용 · 고정한 사람', p1 && /욕실 천장/.test(p1.t) && /부서장B 님이 고정/.test(p1.t), p1 && p1.t);
    const lk = await page.evaluate(() => { const o = document.getElementById('openbar'); return !!o.querySelector('[data-pinopen="13"]'); });
    rec('⑤ 다른 동(b) 고정: 근무 동 고정 안 된 프론트에게는 보임', lk || (p1 && p1.more), String(lk));
    await page.click('#openbar [data-pinopen="12"]'); await page.waitForTimeout(150);
    rec('⑤ 누르면 OPS.ChatPins.open(그 고정 id)', (await page.evaluate(() => window.__opened)).join() === '12', await page.evaluate(() => JSON.stringify(window.__opened)));
    await page.evaluate(() => { window.__pins = window.__pins.filter(x => x.id !== 12); document.dispatchEvent(new Event('ops:chatpins')); }); await page.waitForTimeout(200);
    const p2 = await P();
    rec('⑤ 끝난 고정(목록에서 빠짐 + ops:chatpins) → 띠에서 사라짐', p2 && !p2.hot.includes('pin:12') && p2.hot[0] === 'pin:13' && p2.hot[1] === 'pin:11', JSON.stringify(p2));
    await page.evaluate(() => { OPS.ChatPins = { list: () => { throw new Error('x'); } }; document.dispatchEvent(new Event('ops:chatpins')); }); await page.waitForTimeout(200);
    rec('⑤ 채팅 쪽 오류여도 띠는 그대로(고정만 빠짐) · 콘솔 오류 없음', !!(await P()) && !log.some(l => /pageerror/.test(l)), log.slice(0, 2).join(' | '));
    await ctx.close(); }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
