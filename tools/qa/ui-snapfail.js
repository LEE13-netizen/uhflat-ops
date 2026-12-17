// 2026-12-03 ERR-009 하루 마감 기록: 청소 기록을 못 불러오면 빈 마감 기록을 저장하지 않는다
// 1) 불러오기 실패(오류) → 어제 기록 저장 안 함 + 관리자 통계에 "저장 보류" 이유
// 2) 응답 없음(15초 넘음) → 저장 안 함
// 3) 실패 중 "지금 마감 기록(수동)" → 저장 안 함 + 이유 안내
// 4) 다시 불러와지면 10분 뒤 정상 기록 저장(입실 가능 수가 실제와 같음) · 보류 안내 사라짐
// 5) 저장된 정상 기록은 그 뒤 실패가 나도 그대로(덮어쓰지 않음)
// 실패는 시험 안에서만 만든다: 이 기기 저장소(localStorage)의 청소 기록 불러오기를 qaSnapFail 표시에 따라 실패시킨다(운영 DB와 무관)
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const Y = '2026-12-01';
const snaps = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:daySnap') || '{}'));
const enter = async page => { const k = page.locator('#lock button:visible').first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); } };
const setFail = (page, m) => page.evaluate(m => m ? localStorage.setItem('qaSnapFail', m) : localStorage.removeItem('qaSnapFail'), m);
const card = page => page.evaluate(() => { const c = document.querySelector('.snapc'); return c ? c.textContent.replace(/\s+/g, ' ') : ''; });
const toDash = async page => { await page.evaluate(() => { const t = document.querySelector('[data-tab="dash"]'); if (t) t.click(); }); await page.waitForTimeout(500); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const seed = JSON.parse(require('fs').readFileSync(process.env.S + '/data/seed.json', 'utf8'));
  await ctx.addInitScript(s => { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  // 청소 기록(roomSvc) 불러오기 실패 흉내: error = 바로 오류, hang = 응답 없음. 구독(watchWhere)·한 번 받기(listWhere) 둘 다
  await ctx.addInitScript(() => {
    const mode = () => { try { return localStorage.getItem('qaSnapFail') || ''; } catch (e) { return ''; } };
    const wrap = o => {
      const ww = o.watchWhere;
      o.watchWhere = function (c, f, v, fn, onErr) { const m = mode(); if (c === 'roomSvc' && m) { if (m === 'error') setTimeout(() => onErr && onErr(new Error('QA 불러오기 실패')), 50); return () => {}; } return ww.call(this, c, f, v, fn, onErr); };
      const d = Object.getOwnPropertyDescriptor(o, 'listWhere');
      if (d && d.get) Object.defineProperty(o, 'listWhere', { configurable: true, get() { const g = d.get.call(o); if (!g) return g; return (c, f, v) => { const m = mode(); if (c === 'roomSvc' && m) return m === 'error' ? Promise.reject(new Error('QA 불러오기 실패')) : new Promise(() => {}); return g(c, f, v); }; } });
    };
    let S; const O = window.OPS = window.OPS || {};
    Object.defineProperty(O, 'Store', { configurable: true, enumerable: true, get() { return S; }, set(v) { S = v; try { wrap(v); } catch (e) {} } });
  });
  const page = await ctx.newPage(); await page.clock.install({ time: new Date(Y + 'T10:00:00+09:00') });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  // 12/1 낮: 퇴실 6실을 입실 가능까지(그 전날 11/30은 예약표가 없어 마감 기록 대상 아님)
  await page.goto('http://127.0.0.1:8765/local.html#mg'); await page.waitForTimeout(700); await enter(page); await page.waitForTimeout(2500);
  const made = await page.evaluate(async T => {
    const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; if (!d) return 0;
    const ids = Object.entries(d.rooms).filter(([i, s]) => /^퇴실/.test(s.stay)).map(([i]) => i).slice(0, 6), A = r => ({ name: 'qa', uid: '', role: r });
    const g = id => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id] || null;
    for (const id of ids) { await OPS.Svc.checkout(T, id, g(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] }); await OPS.Svc.start(T, id, g(id), A('HK')); await OPS.Svc.cleaned(T, id, g(id), A('HK')); await OPS.Svc.done(T, id, g(id), A('HK'), 0, 0); }
    return ids.length;
  }, Y);
  const s0 = await snaps(page);
  // 1) 자정 지나 켰는데 청소 기록 불러오기 실패
  await setFail(page, 'error');
  await page.clock.setSystemTime(new Date('2026-12-02T00:30:00+09:00')); await page.reload(); await page.waitForTimeout(900); await enter(page); await page.waitForTimeout(3000);
  const s1 = await snaps(page), e1 = s1['snap__' + Y];
  rec('불러오기 실패 → 어제 마감 기록 저장 안 함', made === 6 && !Object.keys(s0).length && !e1, e1 ? `저장됨(오류): 퇴실 ${e1.out} · 입실 가능 ${e1.ready}` : `저장 안 함 (준비: 12/1 입실 가능 ${made}실)`);
  await toDash(page);
  const c1 = await card(page);
  rec('관리자 통계에 저장 보류 이유', /저장 보류/.test(c1) && /청소 기록을 불러오지 못했습니다/.test(c1), c1.match(/[^.]*저장 보류[^.]*\./) ? c1.match(/[^.]*저장 보류[^.]*\./)[0].trim().slice(0, 90) : c1.slice(0, 90));
  // 2) 응답 없음: 15초가 지나도 빈 기록을 남기지 않음
  await setFail(page, 'hang');
  await page.reload(); await page.waitForTimeout(900); await enter(page); await page.waitForTimeout(1500);
  await page.clock.fastForward(16000); await page.waitForTimeout(800);
  const e2 = (await snaps(page))['snap__' + Y];
  rec('응답 없음(15초 넘음) → 저장 안 함', !e2, e2 ? `저장됨(오류): 입실 가능 ${e2.ready}` : '저장 안 함');
  // 3) 실패 중 수동 마감
  await setFail(page, 'error');
  await page.reload(); await page.waitForTimeout(900); await enter(page); await page.waitForTimeout(2000); await toDash(page);
  const m0 = Object.values(await snaps(page)).filter(x => x.kind === 'manual').length;
  await page.click('[data-snap="now"]'); await page.waitForTimeout(800);
  const m1 = Object.values(await snaps(page)).filter(x => x.kind === 'manual').length;
  const msg = await page.evaluate(() => ['alert', 'opsToast'].map(i => (document.getElementById(i) || {}).textContent || '').join(' ').replace(/\s+/g, ' ').trim());   // 누른 직후 안내는 아래 알림(토스트)에도 뜬다
  rec('실패 중 수동 마감 → 저장 안 함 + 이유', m1 === m0 && /저장하지 않았습니다/.test(msg) && /불러오지 못했습니다/.test(msg), `수동 ${m0}→${m1} · "${msg.slice(0, 70)}"`);
  // 4) 다시 불러와지면 10분 뒤 정상 기록
  await setFail(page, '');
  await page.clock.fastForward(10 * 60000 + 1000); await page.waitForTimeout(1500);
  const e4 = (await snaps(page))['snap__' + Y];
  await toDash(page); const c4 = await card(page);
  rec('복구 후 10분 뒤 정상 기록 저장(입실 가능 6) · 보류 안내 사라짐', !!e4 && e4.kind === 'auto' && e4.ready === 6 && !/저장 보류/.test(c4), e4 ? `퇴실 ${e4.out} · 입실 가능 ${e4.ready} · 안내 ${/저장 보류/.test(c4) ? '남음' : '없음'}` : '저장 안 됨');
  // 5) 저장된 정상 기록은 그 뒤 실패가 나도 그대로
  await setFail(page, 'error');
  await page.reload(); await page.waitForTimeout(900); await enter(page); await page.waitForTimeout(2500); await page.clock.fastForward(10 * 60000 + 1000); await page.waitForTimeout(1000);
  const e5 = (await snaps(page))['snap__' + Y];
  rec('정상 기록은 그 뒤 실패에도 그대로', !!e4 && !!e5 && e5.at === e4.at && e5.ready === 6, e5 ? `입실 가능 ${e5.ready} · 저장 시각 ${e5.at === (e4 || {}).at ? '같음' : '바뀜'}` : '없음');
  rec('오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
  await ctx.close(); await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
