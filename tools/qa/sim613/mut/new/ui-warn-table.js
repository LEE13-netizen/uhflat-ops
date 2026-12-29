// 새 시험 초안(결정 613 ⑦): 상태 × 동작 경고 표(420). 기대값은 docs/중요동작-상태경고-420.md의 뜻을 손으로 적음(앱 판정으로 만들지 않음). 가짜 자료 · 가짜 서버.
//   사용: S=<site.sh로 띄운 작업폴더> node ui-warn-table.js   (포트는 그 폴더의 ui-common.js에서 읽음, run-all에 넣을 때는 다른 ui-*처럼 8765)
const { chromium } = require('playwright'), fs = require('fs'), S = process.env.S, port = (/127\.0\.0\.1:(\d+)/.exec(fs.readFileSync(S + '/ui-common.js', 'utf8')) || [0, 8765])[1];
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8')), D = '2026-12-02', rooms = seed.roomDays[D].rooms, pick = (s, n) => Object.keys(rooms).filter(k => /^main-/.test(k) && rooms[k].stay === s).sort()[n || 0];
const OUT = pick('퇴실·입실', 1); rooms[OUT] = Object.assign({}, rooms[OUT], { stay: '퇴실' });   // 공용 가짜 자료에는 「퇴실만」 하는 방이 0실이라 하나 만든다
let bad = 0; const rec = (id, g, x) => { const ok = JSON.stringify(g) === JSON.stringify(x); if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — 나온 것 ${JSON.stringify(g)}${ok ? '' : ' · 맞는 것 ' + JSON.stringify(x)}`); };
(async () => {
  const b = await chromium.launch(), lang = '', ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), errs = [];
  await ctx.addInitScript(([s, lang]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); if (lang) localStorage.setItem('opsFrameUi:lang', lang); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, lang]);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(D + 'T15:00:00+09:00') }); await p.goto(`http://127.0.0.1:${port}/local.html#fo`); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(800);
  const T = Date.parse(D + 'T14:00:00+09:00'), m = { at: T, by: '이프론' };
  // 방마다 그날 객실 기록(patch)을 직접 넣고 동작마다 어떤 경고가 나오는지. room = 예약표 상태에서 고른 방
  const run = async (id, patch, acts) => { await p.evaluate(async ([D, id, patch]) => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('roomSvc', D + '__' + id, Object.assign({ date: D, roomId: id, log: [], updatedAt: Date.now() }, patch)); window.__guardRole = g; }, [D, id, patch]); await p.waitForTimeout(500);
    return p.evaluate(([id, acts]) => acts.map(a => window.OPS.Warn.room(id, a).map(w => w.k).sort().join('+')), [id, acts]); };
  const A = ['oooset', 'excl', 'rcto', 'ci', 'start'], OI = pick('퇴실·입실'), IN = pick('입실'), ST = pick('연박');
  rec('퇴실 처리 전(손님 있음): 판매 중지 · 운영 제외 · 룸체인지 새 방 = 「아직 퇴실 전」', await run(OUT, {}, A), ['guestin', 'guestin', 'guestin+notready', 'notready', 'noco']);
  rec('퇴실 처리 뒤 · 청소 전: 손님 경고 없음', await run(OUT, { co: m }, A), ['', '', 'notready', 'notready', '']);
  rec('청소 중', await run(OUT, { co: m, start: m }, A), ['', '', 'cleaning', 'cleaning', '']); rec('인스펙 대기', await run(OUT, { co: m, start: m, cleaned: m }, A), ['', '', 'inspwait', 'inspwait', '']);
  rec('입실 가능(정비 끝)', await run(OUT, { co: m, start: m, cleaned: m, done: m }, A), ['', '', '', '', '']);
  rec('퇴실·입실 방, 청소 전: 오늘 들어올 손님이 있음', (await run(OI, { co: m }, ['oooset', 'ci'])), ['guestin', 'notready']); rec('오늘 입실만 있는 방: 정상 입실은 경고 없음, 판매 중지는 경고', await run(IN, {}, ['ci', 'oooset']), ['', 'guestin']); rec('투숙 중인 방: 판매 중지 · 룸체인지 새 방 경고', await run(ST, {}, ['oooset', 'rcto']), ['guestin', 'guestin']);
  const txt = (id, a) => p.evaluate(([id, a]) => window.OPS.Warn.room(id, a).map(w => w.ko + ' / ' + w.en).join(' | '), [id, a]);
  await run(OUT, {}, []); rec('「아직 퇴실 전」 글', /아직 퇴실 전입니다\(손님 있음\).*has not checked out yet/.test(await txt(OUT, 'oooset')), true); await run(OUT, { stillIn: m }, []); rec('키핑이 「손님 아직 있음」을 알린 방은 청소 시작 경고에 그 말이 붙음', /키핑이 '손님 아직 있음'을 알림/.test(await txt(OUT, 'start')), true); await run(OUT, {}, []); rec('알리지 않은 방에는 안 붙음', /알림/.test(await txt(OUT, 'start')), false);
  rec('화면 오류 없음', errs, []); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('[ERROR] ' + e.message); process.exit(1); });
