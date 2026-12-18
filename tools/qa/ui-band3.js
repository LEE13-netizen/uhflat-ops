// 2026-12-18 대표 결정 289(Ops 정리 — 설계 docs/업무채팅-웹푸시-설계메모.md 7장): 미마감 띠 = 긴급(빨강) 최대 3개 + [+n] 펼치기 · 상태 숫자는 진행 막대
//   ① 퇴실 처리는 띠의 빨간 숫자가 아니라 진행 막대 "퇴실 처리 n/전체"(11시 지나 남으면 끝이 빨강 · "퇴실 시간 지남 n") · 누르면 남은 방만
//   ② 긴급이 3개를 넘으면 3개 + [+n], 누르면 모두 · [접기]
//   ③ 입실 준비 = 진행 막대 "입실 준비 n/전체", 긴급(15시 지남 등)일 때만 띠에도 · ④ 휴대폰 360: 옆 넘침 0 · 막대 44px
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 260)}`); };
const T = '2026-12-02';
const bar = page => page.evaluate(() => { const b = document.getElementById('openbar'); if (!b || b.hidden) return null;
  const vis = e => e.getBoundingClientRect().width > 0;
  return { hot: [...b.querySelectorAll('.obr .ob.hot')].filter(vis).map(e => e.dataset.bfset || e.textContent.trim()), more: (b.querySelector('[data-obmore]') || {}).textContent || '',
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
  const all = B ? B.hot.length + (+(B.more.trim().match(/^\+(\d+)$/) || [0, 0])[1]) : 0;   // 숨긴 긴급은 화면에 그리지 않으므로 [+n]의 n을 더함
  rec('② 긴급이 3개를 넘으면 처음에 3개 + [+n]', B && all > 3 && B.hot.length === 3 && /^\+\d+$/.test(B.more.trim()), B && `보임 ${B.hot.length} · 전체 ${all} · ${B.more} · ${B.hot.join(',')}`);
  if (/^\+/.test((B && B.more.trim()) || '')) {
    await page.click('#openbar [data-obmore]'); await page.waitForTimeout(200); const B2 = await bar(page);
    rec('② [+n] 누르면 긴급 모두 · [접기]', B2.hot.length === all && /접기/.test(B2.more), `${B2.hot.length}/${all} · ${B2.more}`);
    await page.click('#openbar [data-obmore]'); await page.waitForTimeout(200); const B3 = await bar(page);
    rec('② [접기] → 다시 3개', B3.hot.length === 3, String(B3.hot.length));
  } else rec('② (+n 없음 — 긴급 3개 이하)', true, '');
  const arr = B && B.prog.find(x => x.k === 'o-arrnot');
  rec('③ 입실 준비 = 진행 막대 "입실 준비 n/전체"(15:30 · 남으면 15시 지남)', !!arr && /입실 준비 \d+\/\d+/.test(arr.t), arr && arr.t);
  const before = await page.evaluate(() => document.querySelectorAll('.rt[data-room]').length);
  await page.click('#openbar .obpg[data-bfset="pre"]'); await page.waitForTimeout(500);
  const after = await page.evaluate(() => document.querySelectorAll('.rt[data-room]').length);
  const leftN = +((pre && pre.t.match(/(\d+)\/(\d+)/)) || [0, 0, 0]).slice(1).reduce((d, a) => a - d);
  rec('① 퇴실 막대를 누르면 현황판이 남은 퇴실 방만', after === leftN && after < before, `누르기 전 ${before}칸 → ${after}칸 · 남은 퇴실 ${leftN}`);
  rec('콘솔 오류 없음', !log.some(l => /pageerror/.test(l)), log.slice(0, 2).join(' | '));
  await ctx.close();
  // ④ 휴대폰
  { const { ctx, page } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T11:30:00+09:00' });
    const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: [...document.querySelectorAll('#openbar .obpg')].map(e => Math.round(e.getBoundingClientRect().height)) }));
    rec('④ 휴대폰: 옆 넘침 0 · 진행 막대 44px 이상', m.over <= 0 && m.h.length > 0 && m.h.every(h => h >= 44), JSON.stringify(m));
    await ctx.close(); }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
