// 「청소 · 재실」 한 화면 = 청소표 표 하나 (2026-12-21 대표 지시 — CLAUDE.md "「청소 · 재실」 한 화면 = 청소표 표 하나", 가짜 자료 12/2)
//   ① 키핑 부서장 · 하우스맨 · 프론트 · 시설: 표(#ctCard)만, 아래 「퇴실 청소 · 재실 청소」 목록(#sv-out · #sv-stay) 없음
//   ② 「진행」 칸: 퇴실 전 → 퇴실 완료 → 청소 중 → 인스펙 대기 → 입실 가능 + 5단계 점(지금 단계 번호가 맞음)
//   ③ 호수 찾기가 표 카드 맨 위 · 늘 보임(하우스맨 「내 방」 접기와 상관없이) · 앞자리 일치로 걸러짐
//   ④ 옮긴 키핑 단추가 표 줄에: [확인](새 줄) · 퇴실 전 [아직 손님 있음 → 프론트에 알림] · 청소 중 [더티룸] · [＋ 린넨] · 끝난 줄 [완료 취소] — 누르면 같은 기록(확인 · 손님 있음)
//   ⑤ 하우스맨 표 = 「내 방」 거르기(안내 한 줄) · [전체]를 누르면 동 전체
//   ⑥ 휴대폰 390 · PC 1440 가로 넘침 0 · 화면 오류 0
// 이름 · 값은 모두 지어낸 것이다.
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const SEED = [['main-202', ['co']], ['main-204', ['co', 'start']], ['main-206', ['co', 'start', 'cleaned']], ['main-303', ['co', 'start', 'cleaned', 'done']]];
const seed = page => page.evaluate(([D, SEED]) => { const a = { at: Date.parse(D + 'T09:00:00+09:00'), by: '가짜' }, o = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}');
  SEED.forEach(([id, ks]) => { const v = { date: D, roomId: id }; ks.forEach(k => { v[k] = a; }); o[D + '__' + id] = v; }); localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(o)); }, [D, SEED]);
const AU = { hkhead: { dept: 'HK', head: true, role: 'dept_admin', admin: true, title: '부서장', allowed: ['HK'] }, hkman: { dept: 'HK', allowed: ['HK'], title: '하우스맨' }, fo: { dept: 'FO', allowed: ['FO'], homeB: '' }, fm: { dept: 'FM', head: true, role: 'dept_admin', allowed: ['FM'], homeB: '' } };
const look = p => p.evaluate(() => { const c = document.getElementById('ctCard'), q = document.getElementById('svq');
  const rows = c ? [...c.querySelectorAll('tbody[data-ctroom]')].map(g => { const r = g.querySelector('tr[data-ctrow]'); return { id: g.dataset.ctroom, no: (r.querySelector('.ctroom') || {}).textContent || '', st: ((r.querySelector('.ctst') || {}).textContent || '').replace(/^\S/, ''), dots: (r.querySelector('.ctdots') || { getAttribute: () => '' }).getAttribute('aria-label') || '', btn: [...g.querySelectorAll('button')].map(b => b.textContent.trim()) }; }) : [];
  return { ct: !!c, old: document.querySelectorAll('#sv-out, #sv-stay').length, qIn: !!(c && q && c.contains(q)), qVis: !!(q && q.getClientRects().length), qTop: !!(c && q && q.getBoundingClientRect().top < (c.querySelector('table, .ctb, .empty') || c).getBoundingClientRect().top), th: c ? [...c.querySelectorAll('thead th')].map(e => e.textContent).join('|') : '', mine: ((c && c.querySelector('.ctmine')) || {}).textContent || '', rows,
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
(async () => {
  const b = await chromium.launch(), errs = [];
  const run = async (who, role, w) => {
    const { ctx, page, log } = await open(b, { role, time: D + 'T11:30:00+09:00', bmode: '' });
    await page.setViewportSize({ width: w, height: w < 600 ? 844 : 900 });
    await page.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'main'));
    await seed(page); await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-x', name: '가짜', role: 'staff', owner: false, head: false, lead: false, admin: false, homeB: 'main' }, o); }, AU[who]);
    await go(page, 'svc'); await page.waitForTimeout(900);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200);   // 「근무 시작」 창(이 시험과 상관없음)
    return { ctx, page, log };
  };
  // ---- 키핑 부서장 PC ----
  { const { ctx, page, log } = await run('hkhead', 'hk', 1440); let v = await look(page);
    rec('① 키핑 부서장: 표만 · 아래 목록 없음', v.ct && v.old === 0, `표 ${v.ct} · 옛 목록 ${v.old}`);
    rec('② 「진행」 칸 머리', /\|진행\|/.test(v.th), v.th);
    const by = id => v.rows.find(r => r.id === id) || {};
    const exp = [['main-305', '퇴실 전', 1], ['main-202', '퇴실 완료', 2], ['main-204', '청소 중', 3], ['main-206', '인스펙 대기', 4], ['main-303', '입실 가능', 5]];
    rec('② 단계 글자 · 점 번호 = 기록(퇴실 전 1 · 퇴실 완료 2 · 청소 중 3 · 인스펙 대기 4 · 입실 가능 5)', exp.every(([id, t, n]) => by(id).st === t && by(id).dots.startsWith(`진행 ${n}/5`)), JSON.stringify(exp.map(([id]) => [by(id).st, by(id).dots])));
    rec('③ 호수 찾기 = 표 카드 맨 위 · 보임', v.qIn && v.qVis && v.qTop, JSON.stringify([v.qIn, v.qVis, v.qTop]));
    const has = (id, t) => (by(id).btn || []).some(x => x.includes(t));
    const more = async id => { await page.evaluate(id => document.querySelector(`#ctCard [data-svc="edit"][data-id="${id}"]`).click(), id); await page.waitForTimeout(300); const x = (await look(page)).rows.find(r => r.id === id); by(id).btn = x.btn; };   // 603: 가끔 쓰는 단추는 [⋯]가 여는 줄에
    for (const id of ['main-204', 'main-303', 'main-305']) await more(id);
    rec('④ 옮긴 단추: 퇴실 전 [아직 손님 있음] · [확인] · 청소 중 [더티룸] · [＋ 린넨] · 입실 가능 [취소](604 이름)', has('main-305', '아직 손님 있음') && has('main-202', '확인') && has('main-204', '더티룸') && has('main-204', '린넨') && has('main-303', '취소'), JSON.stringify(['main-305', 'main-202', 'main-204', 'main-303'].map(id => by(id).btn)));
    await page.evaluate(() => document.querySelector('#ctCard [data-svc="ack"][data-id="main-202"]').click()); await page.waitForTimeout(600);
    v = await look(page);
    rec('④ [확인]을 누르면 그 줄의 [확인]이 사라짐(키핑 확인 기록)', !(by('main-202').btn || []).includes('확인'), JSON.stringify(by('main-202').btn));
    await page.evaluate(() => document.querySelector('#ctCard [data-svc="stillin"][data-id="main-305"]').click()); await page.waitForTimeout(600);
    v = await look(page);
    const still = await page.evaluate(() => /프론트 답 기다리는 중/.test(document.querySelector('#ctCard tbody[data-ctroom="main-305"]').textContent));
    rec('④ [아직 손님 있음]을 누르면 "프론트 답 기다리는 중"', still, '');
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    await page.fill('#svq', '20'); await page.waitForTimeout(500); v = await look(page);
    rec('③ 「20」 → 20으로 시작하는 방만', v.rows.length > 0 && v.rows.every(r => r.no.startsWith('20')) && v.qVis, v.rows.map(r => r.no).join(','));
    rec('⑥ PC 1440 넘침 0 · 오류 0', v.over <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${v.over} · ${log.filter(l => /pageerror/.test(l)).join(' ')}`);
    await ctx.close(); }
  // ---- 키핑 부서장 휴대폰 ----
  { const { ctx, page, log } = await run('hkhead', 'hk', 390); const v = await look(page);
    rec('⑥ 휴대폰 390: 표만 · 호수 찾기 보임 · 넘침 0 · 오류 0', v.ct && v.old === 0 && v.qVis && v.over <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${v.over}`);
    await ctx.close(); }
  // ---- 하우스맨: 「내 방」 ----
  { const { ctx, page, log } = await run('hkman', 'hk', 1440); let v = await look(page);
    rec('⑤ 하우스맨: 표 = 「내 방」(안내 한 줄) · 호수 찾기 보임 · 아래 목록 없음', v.ct && /「내 방」만 보는 중/.test(v.mine) && v.qVis && v.old === 0, `${v.mine} · ${v.rows.length}줄`);
    await page.evaluate(() => document.querySelector('[data-hkmine="0"]').click()); await page.waitForTimeout(600); v = await look(page);
    rec('⑤ [전체]를 누르면 동 전체 줄 · 안내 없음', v.rows.length > 5 && !v.mine, `${v.rows.length}줄`);
    await ctx.close(); }
  // ---- 프론트 · 시설 ----
  for (const [who, role] of [['fo', 'fo'], ['fm', 'fm']]) { const { ctx, page, log } = await run(who, role, 1440); const v = await look(page);
    const r = v.rows.find(x => x.id === 'main-202') || {};
    rec(`① ${who}: 같은 표 · 「진행」 · 호수 찾기 맨 위 · 아래 목록 없음 · 202 = 퇴실 완료`, v.ct && v.old === 0 && /\|진행\|/.test(v.th) && v.qTop && r.st === '퇴실 완료' && v.over <= 0, `${r.st} · 넘침 ${v.over}`);
    await ctx.close(); }
  await b.close();
  const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})();
