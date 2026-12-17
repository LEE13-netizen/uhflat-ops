// 3단계-1 하루 마감 스냅샷: 자정 지나 자동 1건(여러 번 켜도 1건) · 저장 항목 · 미처리 추이·전일 대비 · 데이터 부족 · 수동 마감 · 통계 표
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const snaps = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:daySnap') || '{}'));
const enter = async page => { const k = page.locator('#lock button:visible').first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); } };
(async () => {
  const b = await chromium.launch();
  { // 예약표가 없는 날의 다음 날: 저장 안 함 → 데이터 부족
    const { ctx, page } = await open(b, { role: 'mg', time: '2026-11-20T09:00:00+09:00' });
    await page.waitForTimeout(800);
    const n = Object.keys(await snaps(page)).length;
    const txt = await page.evaluate(() => { const m = [...document.querySelectorAll('.ctl-m')].find(x => /미처리 추이/.test(x.textContent)); return m ? m.textContent : ''; });
    rec('자료 없는 날은 저장 안 함 · 상황판 "데이터 부족"', n === 0 && /데이터 부족/.test(txt), `기록 ${n} · ${txt.replace(/\s+/g, ' ').slice(0, 60)}`);
    await ctx.close();
  }
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const seed = JSON.parse(require('fs').readFileSync(process.env.S + '/data/seed.json', 'utf8'));
  await ctx.addInitScript(s => { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const page = await ctx.newPage(); await page.clock.install({ time: new Date('2026-12-02T08:00:00+09:00') });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  // 12/1에 일을 조금 해 둔다(퇴실 → 청소 → 점검)
  await page.goto('http://127.0.0.1:8765/local.html#mg'); await page.waitForTimeout(700); await enter(page); await page.waitForTimeout(2500);
  await page.evaluate(async () => {
    const T = '2026-12-01', d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; if (!d) return;
    const ids = Object.entries(d.rooms).filter(([i, s]) => /^퇴실/.test(s.stay)).map(([i]) => i).slice(0, 6), A = r => ({ name: 'qa', uid: '', role: r });
    const g = id => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id] || null;
    for (const id of ids) { await OPS.Svc.checkout(T, id, g(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] }); await OPS.Svc.start(T, id, g(id), A('HK')); await OPS.Svc.cleaned(T, id, g(id), A('HK')); await OPS.Svc.done(T, id, g(id), A('HK'), 0, 0); }
  });
  await page.waitForTimeout(300);
  const s1 = await snaps(page);
  // 같은 날 두 번 더 켜도 1건
  await page.reload(); await page.waitForTimeout(800); await enter(page); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(800); await enter(page); await page.waitForTimeout(2500);
  const s2 = await snaps(page), d1 = s2['snap__2026-12-01'];
  const keys = d1 ? ['out', 'ready', 't100', 'stages', 'depts', 'duty'].filter(k => k in d1) : [];
  rec('자정 지나 어제(12/1) 기록 자동 1건 · 다시 켜도 1건', Object.keys(s2).filter(k => k.startsWith('snap__')).length === 1 && d1 && d1.kind === 'auto', `기록 ${Object.keys(s2).join(', ')}`);
  rec('저장 항목: 퇴실·입실 가능 · 단계별 소요 · 부서별 열린/완료/지연 · 근무 인원', keys.length === 6 && d1.stages.clean && 'n' in d1.stages.clean && ['FO', 'HK', 'FM'].every(d => 'open' in d1.depts[d] && 'late' in d1.depts[d] && 'done' in d1.depts[d]), d1 ? `퇴실 ${d1.out} · 입실 가능 ${d1.ready} · 청소 ${JSON.stringify(d1.stages.clean)} · 부서 ${JSON.stringify(d1.depts.FM)}` : '없음');
  const t1 = await page.evaluate(() => { const m = [...document.querySelectorAll('.ctl-m')].find(x => /미처리 추이/.test(x.textContent)); return m ? m.textContent.replace(/\s+/g, ' ') : ''; });
  rec('기록 1일 → 추이는 2일부터(확정 표시 안 함)', /추이는 2일부터/.test(t1), t1.slice(0, 80));
  // 다음 날 → 12/2 기록이 하나 더 → 전일 대비
  await page.evaluate(async () => { await OPS.Core.createTask({ kind: 'repair', title: '스냅샷 시험 업무', room: '', toDept: 'FM', priority: '일반' }, { name: 'qa', uid: '', role: 'FO' }); });
  await page.clock.setSystemTime(new Date('2026-12-03T00:20:00+09:00')); await page.reload(); await page.waitForTimeout(900); await enter(page); await page.waitForTimeout(2500);   // 객실 자료가 온 뒤 1.5초에 저장
  const s3 = await snaps(page);
  const t2 = await page.evaluate(() => { const m = [...document.querySelectorAll('.ctl-m')].find(x => /미처리 추이/.test(x.textContent)); return m ? m.textContent.replace(/\s+/g, ' ') : ''; });
  rec('다음 날 기록 추가 → 상황판 "어제 마감 N · ±" 전일 대비', !!s3['snap__2026-12-02'] && /어제 마감 \d+ · [+-]?\d+/.test(t2), t2.slice(0, 90));
  // 수동 마감(관리자): 자동 기록을 대신하지 않음
  await page.evaluate(() => document.querySelector('[data-tab="dash"]').click()); await page.waitForTimeout(500);
  const rows0 = await page.locator('.snapt tbody tr').count();
  await page.click('[data-snap="now"]'); await page.waitForTimeout(500);
  const s4 = await snaps(page), man = Object.values(s4).filter(x => x.kind === 'manual').length;
  const rows1 = await page.locator('.snapt tbody tr').count();
  rec('통계 "하루 마감 기록" 표 · 수동 마감은 따로(표 행 수 그대로)', rows0 === 2 && man === 1 && rows1 === 2, `표 ${rows0}→${rows1}행 · 수동 ${man}`);
  rec('오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
  await ctx.close(); await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
