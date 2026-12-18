// 2026-12-07 ERR-037 근무 끝(인수인계) "남은 것"은 내 몫만 센다(3단계 안전 P1).
//   2026-12-07 인수인계 정리: 근무 마감 폼 → 인수인계 기록 화면의 [근무 끝] 단추 → 인수인계 창(#hvForm). 기록 형식 rule 3(받는 사람 toAt · 동 b)
//   · 내 몫 = 우리 부서로 온 업무 가운데 지금 할 것(접수 · 진행 중) + 불출 + 객실(키핑 = 청소 · 점검, 프론트 = 퇴실 시각이 지난 퇴실 처리)
//   · 따로 보는 것 = 상대 확인 기다림 · 보류 · 다른 부서 몫 · 다른 동 · 아직 퇴실 시각 전 — 이유를 묻지 않는다
//   · 이유 필수는 내 몫이 있을 때만 · 기록의 "남김 n건"은 내 몫 수 · 따로 보는 것도 기록에 함께 남는다(rule 2)
//   시험 자료는 지어낸 값(seed) · 로그인 없는 시험판은 부서장처럼 보이므로 staffTest=1 로 일반 직원을 흉내 낸다
const { open, go, chromium, noteAllSent } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const view = page => page.evaluate(() => { const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; const sec = [...document.querySelectorAll('section.card')].find(s => /^지금 남은 것/.test(T(s.querySelector('h2'))));
  const L = c => sec ? [...sec.querySelectorAll('.hvi' + c)].map(b => T(b.querySelector('b')) + '=' + T(b.querySelector('.c'))) : [];
  return { h2: T(sec && sec.querySelector('h2')), hint: T(sec && sec.querySelector('.sub.hint')), mine: L(':not(.oth)'), other: L('.oth'), oh: T(sec && sec.querySelector('.hvoh')), why: !!document.getElementById('hvWhy'), btn: T(document.querySelector('#hvForm button[type=submit]')) }; });
const n = (L, re) => { const x = L.find(t => re.test(t)); return x ? +x.split('=').pop() : 0; };
const hvs = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:handovers') || '{}')).sort((a, b) => a.at - b.at));
const ids = page => page.evaluate(D => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms; const out = b => Object.keys(d).filter(i => i.startsWith(b + '-') && /퇴실/.test(d[i].stay || '')); return { m: out('main'), a: out('annex') }; }, D);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  for (const [dept, fn, id, ...a] of steps) { window.__guardRole = dept; const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); else if (fn === 'asg') await S.setAsg(D, id, cur, w, a[0], a[1]); else await S[fn](D, id, cur, w, ...a); }
  window.__guardRole = '';
}, [D, steps]);
const openSend = async page => { if (!(await page.locator('#dlg[open] #hvForm').count())) { await page.locator('[data-hvsend]').first().click(); await page.waitForTimeout(400); } };
const closeSend = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
// 화면(지금 남은 것 카드)을 읽고, [근무 끝]을 눌러 인수인계 창의 이유 칸 · 단추 글을 읽은 뒤 창을 닫는다
const shift = async page => { await go(page, 'shift'); await page.waitForTimeout(400); const v = await view(page); await openSend(page);
  const d = await page.evaluate(() => { const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; return { why: !!document.getElementById('hvWhy'), btn: T(document.querySelector('#hvForm button[type=submit]')), to: T(document.querySelector('#dlg .hvto')) }; });
  await closeSend(page); return Object.assign(v, d); };
const submit = async page => { await openSend(page); await page.evaluate(() => { const w = document.getElementById('hvWhy'); if (w) w.removeAttribute('required'); }); await page.click('#hvForm button[type=submit]'); await page.waitForTimeout(500); };
(async () => {
  const b = await chromium.launch();
  { // ① 프론트 21:50 — 키핑 몫(퇴실 완료 뒤 청소 중)은 내 몫이 아니다
    const { ctx, page, log } = await open(b, { role: 'fo', time: `${D}T21:50:00+09:00` });
    await noteAllSent(page);   // 2026-12-07 재실 안내는 모두 보낸 날(안 보낸 방은 야간 근무 시작 전까지 프론트 몫 — ui-staynote가 봄)
    const I = await ids(page); const co = I.m.slice(0, 3);
    await prep(page, co.map(id => ['FO', 'checkout', id]));
    await page.reload(); await page.waitForTimeout(700);
    const v = await shift(page), pre = I.m.length + I.a.length - 3;
    rec('프론트 21:50: 내 몫 = 퇴실 시각이 지난 퇴실 처리만(' + pre + ') · "입실 가능 아님"은 내 몫에 없음', n(v.mine, /퇴실 시각이 지났는데/) === pre && !v.mine.some(t => /입실 가능 아님/.test(t)) && v.h2 === '지금 남은 것 ' + pre, v.h2 + ' | ' + v.mine.join(' · '));
    const arrN = n(v.other, /^입실 처리 안 된 방/);   // 2026-12-18 결정 284: 18시 뒤 오늘 입실인데 [입실] 안 된 방도 "따로 보는 것"(이유 묻지 않음)
    rec('프론트 21:50: 키핑 몫 3은 "따로 보는 것"에', n(v.other, /^키핑 몫 · 퇴실 완료 후 아직 입실 가능 아님/) === 3 && new RegExp('따로 보는 것 ' + (3 + arrN) + '\\b').test(v.oh), v.oh + ' | ' + v.other.join(' · '));
    rec('프론트 21:50(결정 284): 입실 처리 안 된 방은 "따로 보는 것"(내 몫 아님)', arrN > 0 && !v.mine.some(t => /입실 처리 안 된 방/.test(t)), 'arrN=' + arrN);
    rec('안내 글: "프론트가 …"(조사) · 누른 화면 연결 그대로', /^프론트가 지금까지 할 수 있었는데/.test(v.hint), v.hint.slice(0, 50));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(프론트 21:50)', false, log.join(' | '));
    await ctx.close();
  }
  { // ② 프론트 07:50(야간 마감) — 아직 11시 전인 퇴실은 내 몫이 아니다 → 이유 없이 마감
    const { ctx, page, log } = await open(b, { role: 'fo', time: `${D}T07:50:00+09:00` });
    await noteAllSent(page);   // 2026-12-07 재실 안내를 모두 보낸 야간(안 보낸 방이 있으면 그것이 내 몫 — ui-staynote가 봄)
    const I = await ids(page), v = await shift(page), all = I.m.length + I.a.length;
    rec('프론트 07:50: 남은 것 0 · 퇴실 시각 전 ' + all + '실은 "따로 보는 것"', v.h2 === '지금 남은 것 0' && n(v.other, /^아직 퇴실 시각 전인 퇴실 객실/) === all, v.h2 + ' | ' + v.other.join(' · '));
    rec('내 몫이 0이면 이유 칸이 없고 단추는 "인수인계 남기기"(근무 시작 전) · 받는 사람 = 프론트 · 본관·신관 전체 · 다음 근무', !v.why && v.btn === '인수인계 남기기' && /프론트 · 본관·신관 전체 · 다음 근무\(\d\d:\d\d부터\)/.test(v.to), v.btn + ' | ' + v.to);
    await submit(page); const H = await hvs(page), h = H[H.length - 1] || {};
    rec('이유 없이 인수인계됨: 기록 남긴 일 0 · 따로 ' + all + ' · rule 3', H.length === 1 && h.leftTotal === 0 && h.rule === 3 && (h.other || []).reduce((a, x) => a + x.n, 0) === all && !(h.left || []).length, JSON.stringify({ leftTotal: h.leftTotal, other: h.other, rule: h.rule }).slice(0, 160));
    await go(page, 'shift'); const row = await page.evaluate(() => (document.querySelector('.hvr') || {}).textContent || '');
    rec('인수인계 기록 줄: "남긴 일 없음 · 따로 ' + all + '건"', new RegExp('남긴 일 없음 · 따로 ' + all + '건').test(row.replace(/\s+/g, ' ')), row.replace(/\s+/g, ' ').slice(0, 110));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(프론트 07:50)', false, log.join(' | '));
    await ctx.close();
  }
  { // ③ 시설 — 접수 · 진행 중만 내 몫, 완료 보고(상대 확인 기다림) · 보류는 따로. 이유는 내 몫에만
    const { ctx, page, log } = await open(b, { role: 'fm', time: `${D}T16:30:00+09:00` });
    await page.evaluate(async () => { const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, fm = { role: 'FM', name: '최시설', uid: 'u-m' };
      window.__guardRole = 'FO'; const T = [];
      for (const t of ['전등 1', '전등 2', '전등 3', '전등 4']) T.push(await C.createTask({ kind: 'repair', title: t, category: '전기/조명', priority: '일반', toDept: 'FM' }, fo));
      window.__guardRole = 'FM'; const cur = async x => (await window.OPS.Store.get('tasks', x.id || x));
      await C.move(await cur(T[1]), '진행 중', fm); await C.move(await cur(T[2]), '보류', fm);
      await C.move(await cur(T[3]), '진행 중', fm); await C.move(await cur(T[3]), '완료 대기', fm);
      window.__guardRole = ''; });
    await page.reload(); await page.waitForTimeout(700);
    const v = await shift(page);
    rec('시설: 내 몫 = 접수 1 + 진행 중 1 = 2', v.h2 === '지금 남은 것 2' && n(v.mine, /^우리 부서로 온 열린 업무/) === 2, v.h2 + ' | ' + v.mine.join(' · '));
    rec('시설: 상대 확인 기다림 1 · 조치 불가 1은 따로(2026-12-08 시설 업무의 「보류」 → 「조치 불가」, 대표 결정 79)', n(v.other, /^상대 확인 기다림/) === 1 && n(v.other, /^조치 불가/) === 1 && n(v.other, /^보류/) === 0 && /따로 보는 것 2/.test(v.oh), v.other.join(' · '));
    rec('안내 글 조사: "시설이"("시설가" 아님)', /^시설이 /.test(v.hint) && !/시설가/.test(v.hint), v.hint.slice(0, 30));
    rec('내 몫이 있으면 이유 칸(필수) · 단추 "인수인계 남기기"', v.why && v.btn === '인수인계 남기기', v.btn);
    await submit(page); rec('내 몫이 있는데 이유가 없으면 인수인계 안 됨', (await hvs(page)).length === 0, String((await hvs(page)).length));
    await openSend(page); await page.fill('#hvWhy', '부품 기다림'); await submit(page); const H = await hvs(page), h = H[0] || {};
    rec('이유 적으면 인수인계: 남긴 일 2 · 따로 2(상대 확인 기다림 1 · 보류 1)', H.length === 1 && h.leftTotal === 2 && (h.other || []).length === 2 && h.why === '부품 기다림', JSON.stringify({ leftTotal: h.leftTotal, left: h.left, other: h.other }).slice(0, 200));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(시설)', false, log.join(' | '));
    await ctx.close();
  }
  { // ④ 프론트 일반 직원 — 2026-12-07 프론트는 동을 나누지 않는다: 본관 · 신관 업무가 모두 내 몫(보는 동을 좁혀도 같다)
    const { ctx, page, log } = await open(b, { role: 'fo', time: `${D}T07:50:00+09:00` });
    const I = await ids(page);
    await page.evaluate(async ([m, a]) => { const C = window.OPS.Core, hk = { role: 'HK', name: '오본관', uid: 'u-t1' }; window.__guardRole = 'HK';
      await C.createTask({ kind: 'request', title: '본관 수건 문의', room: m.split('-')[1], building: 'main', roomId: m, toDept: 'FO', priority: '일반' }, hk);
      await C.createTask({ kind: 'request', title: '신관 택시 요청', room: a.split('-')[1], building: 'annex', roomId: a, toDept: 'FO', priority: '일반' }, hk);
      window.__guardRole = ''; localStorage.setItem('opsFrameUi:staffTest', '1'); sessionStorage.setItem('ops.workB:FO', 'main'); }, [I.m[0], I.a[0]]);
    await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const v = await shift(page);
    rec('프론트 일반 직원: 두 동 업무 2건이 모두 내 몫 · "다른 동" 줄 없음 · 안내에 동 기준 없음', n(v.mine, /^우리 부서로 온 열린 업무/) === 2 && !v.other.some(t => /^다른 동/.test(t)) && !/기준\)/.test(v.hint), v.mine.join(' · ') + ' || ' + v.other.join(' · ') + ' || ' + v.hint.slice(0, 60));
    rec('퇴실 시각 전 객실: 두 동 합쳐 ' + (I.m.length + I.a.length) + '실이 한 줄(따로 보는 것)', n(v.other, /^아직 퇴실 시각 전인 퇴실 객실/) === I.m.length + I.a.length, v.other.join(' · '));
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(300);
    await page.evaluate(() => { const c = document.querySelector('[data-rb="main"]'); if (c) c.click(); }); await page.waitForTimeout(300);
    const v2 = await shift(page);
    rec('프론트가 본관으로 좁혀 봐도 마감의 내 몫은 그대로 두 동 2건', n(v2.mine, /^우리 부서로 온 열린 업무/) === 2 && !v2.other.some(t => /^다른 동/.test(t)), v2.mine.join(' · ') + ' || ' + v2.other.join(' · '));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(프론트 일반 직원)', false, log.join(' | '));
    await ctx.close();
  }
  { // ⑤ 키핑 일반 직원 — 내 담당 방을 다 끝냈으면 남의 방이 남아도 이유 없이 마감
    const { ctx, page, log } = await open(b, { role: 'hk', time: `${D}T16:30:00+09:00` });
    const I = await ids(page), mine = I.m.slice(0, 2), oth = I.m.slice(2, 5), ann = I.a.slice(0, 1);
    await prep(page, [...mine, ...oth, ...ann].map(id => ['FO', 'checkout', id]).concat(mine.map(id => ['HK', 'asg', id, '박하나']), oth.slice(0, 2).map(id => ['HK', 'asg', id, '최두리'])));
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:staffTest', '1'); localStorage.setItem('opsFrameUi:hkMe', '박하나'); sessionStorage.setItem('ops.workB:HK', 'main'); });
    await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    let v = await shift(page);
    rec('키핑 일반 직원: 내 몫 = 내 담당 방 2 · 안내 "(내 담당 방 기준)"', v.h2 === '지금 남은 것 2' && n(v.mine, /^퇴실 완료 후 아직 입실 가능 아님/) === 2 && /\(내 담당 방 기준\)/.test(v.hint), v.h2 + ' | ' + v.hint.slice(0, 70));
    rec('같은 동 남의 방 · 담당 없는 방 3 · 다른 동 1은 따로', n(v.other, /^다른 직원 방 · 담당 없는 방/) === 3 && n(v.other, /^다른 동 객실/) === 1, v.other.join(' · '));
    // 내 방 2실을 끝낸다(청소 끝 → 입실 가능은 부서장 흉내)
    await page.evaluate(async ([D, mine]) => { const S = window.OPS.Svc, w = { role: 'HK', name: '박하나', uid: '' }; window.__guardRole = 'HK';
      for (const id of mine) { const k = D + '__' + id; for (const fn of ['start', 'clean', 'done']) { const cur = await window.OPS.Store.get('roomSvc', k); if (typeof S[fn] === 'function') await S[fn](D, id, cur, w); } }
      window.__guardRole = ''; }, [D, mine]);
    await page.reload(); await page.waitForTimeout(800); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    v = await shift(page);
    rec('내 방을 다 끝내면: 남은 것 0 · 이유 칸 없음(남의 방 3 · 다른 동 1은 그대로 따로)', v.h2 === '지금 남은 것 0' && !v.why && n(v.other, /^다른 직원 방 · 담당 없는 방/) === 3, v.h2 + ' | ' + v.other.join(' · '));
    await submit(page); const H = await hvs(page), h = H[H.length - 1] || {};
    rec('이유 없이 인수인계됨: 남긴 일 0 · basis "내 담당 방"', H.length === 1 && h.leftTotal === 0 && h.basis === '내 담당 방', JSON.stringify({ leftTotal: h.leftTotal, basis: h.basis, other: h.other }).slice(0, 160));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(키핑 일반 직원)', false, log.join(' | '));
    await ctx.close();
  }
  { // ⑥ 관리 화면처럼 보는 계정(시험판 기본) — 동 · 담당과 상관없이 전체가 내 몫 / 키핑 부서장(2026-12-07 한 동만) — 고른 동만 내 몫
    const { ctx, page, log } = await open(b, { role: 'hk', time: `${D}T16:30:00+09:00` });
    const I = await ids(page), co = [...I.m.slice(0, 2), ...I.a.slice(0, 1)];
    await prep(page, co.map(id => ['FO', 'checkout', id]).concat([['HK', 'asg', co[0], '박하나']]));
    await page.reload(); await page.waitForTimeout(700);
    const v = await shift(page);
    rec('키핑 부서장: 퇴실 완료 뒤 입실 가능 아님 3(두 동 · 남의 담당 포함) 모두 내 몫 · 이유 필수', n(v.mine, /^퇴실 완료 후 아직 입실 가능 아님/) === 3 && v.why && !v.other.some(t => /다른 직원 방|다른 동/.test(t)), v.mine.join(' · ') + ' || ' + v.other.join(' · '));
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:staffTest', '1'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); sessionStorage.setItem('ops.workB:HK', 'main'); });
    await page.reload(); await page.waitForTimeout(800);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const vh = await shift(page);
    rec('키핑 부서장(본관 근무): 본관 2실만 내 몫(남의 담당 포함) · 신관 1실은 "다른 동 객실"로 따로 · 안내 "(본관 기준)"', n(vh.mine, /^퇴실 완료 후 아직 입실 가능 아님/) === 2 && n(vh.other, /^다른 동 객실/) === 1 && /\(본관 기준\)/.test(vh.hint), vh.mine.join(' · ') + ' || ' + vh.other.join(' · ') + ' || ' + vh.hint.slice(0, 50));
    if (log.some(x => /pageerror/.test(x))) rec('오류 없음(키핑 부서장)', false, log.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(`\n근무 끝 내 몫(ERR-037): ${R.filter(Boolean).length}/${R.length} 통과`);
  if (R.some(x => !x)) process.exitCode = 1;
})();
