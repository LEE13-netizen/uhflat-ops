// 2026-12-28 대표 결정 577 "계획대로 수정": 인스펙 [전체 이상 없음 / All good] · [나머지 이상 없음 / Rest is good]
//   ① 36항목이 모두 펼쳐져 보이고 처음엔 모두 빈칸. 단추는 목록 맨 아래 하나(청소 끝 전에는 안내만 — 인스펙 대기 = 청소 끝 뒤의 체크)
//   ② 전체 O: 1번 → 36항목 O 저장(inspM · all 36 · 누가 · 언제) → 새로고침 · 다시 열어도 같은 값
//   ③ 일부 X(시설 · 키핑 메모 · 분실물 · 글): 할 일이 남은 줄이 있으면 저장하지 않고 그 줄로, 다 하면 X는 그대로 · 안 누른 것만 O
//   ④ 저장 실패: 안 누른 항목은 빈칸, X · 누른 O · 메모는 그대로(다시 열어도) → 다시 누르면 저장
//   ⑤ 두 번 누름 = 저장 1번  ⑥ 하나씩 누르기 = 예전 끝 단추 · all 칸 없음  ⑦ 하우스맨 · 부서장이 「인스펙 대기」에서 끝내기
//   ⑧ 부서장 화면: 이름 · 시각 · "한 번에 확인 n개", 너무 빠름 없음 · 옛 기록 그대로 읽힘 · 「인스펙 안 된 방」도 같은 규칙
//   ⑨ 영어 화면 한글 0 · 360/390 넘침 0 · 44px · 누를 때 스크롤 자리 유지 · 그리는 시간
//   항목 · 이름은 지어낸 값. 로컬 저장 + 서버 규칙 흉내 — 실제 서버 · 계정은 보지 않는다
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const ZN = ['가짜 현관', '가짜 욕실', '가짜 세탁', '가짜 조명', '가짜 침실', '가짜 부엌', '가짜 거실', '가짜 TV', '가짜 벽', '가짜 기타'];
const items = [...Array(36)].map((_, i) => ({ id: 'i' + (i + 1), z: 'z' + (Math.min(9, Math.floor(i * 10 / 36)) + 1), t: `가짜 항목 ${i + 1} 확인하기`, sub: i % 5 ? '' : '가짜 설명(손으로 만져 보기)', en: `Fake item ${i + 1}`, to: i < 26 ? 'fm' : i < 34 ? 'hk' : i === 34 ? 'lost' : 'note', cat: i < 26 ? '기타' : '', when: 'all' }));
const CFG = { id: 'insp', on: true, since: '2026-11-01', days: 7, v: 3, seq: 60, zones: ZN.map((name, i) => ({ id: 'z' + (i + 1), name })), items };
const FM = 'i2', HK = 'i28', LOST = 'i35', NOTE = 'i36';
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const shot = (p, n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);
const view = p => p.evaluate(() => { const d = document.getElementById('dlg'), q = s => [...d.querySelectorAll(s)], a = d.querySelector('.ipallb'), e = d.querySelector('.wkend, .ipend'), rows = q('.ipr'), rb = rows.length && rows[rows.length - 1].getBoundingClientRect(), ab = a && a.getBoundingClientRect();
  return { open: d.open, n: rows.length, vis: rows.filter(r => r.getBoundingClientRect().height > 0).length, zones: q('.ipzh').length, zbtn: q('button.ipzh,[data-inspz]').length, ok: q('.ipr.ok').length, bad: q('.ipr.bad').length, all: a ? a.textContent.trim() : '', allDis: a ? a.disabled : null, sub: ((d.querySelector('.ipall .sub') || {}).textContent || '').trim(),
    end: e ? e.textContent.trim() : '', endDis: e ? e.disabled : null, after: !!(ab && rb && ab.top >= rb.bottom), pos: a ? getComputedStyle(a.parentElement).position : '', hint: !!d.querySelector('.ipalls'), why: ((d.querySelector('.wkwhy,.ipwhy') || {}).textContent || '').trim() }; });

(async () => {
  const b = await chromium.launch();
  const A = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' }); const P = A.page; P.setDefaultTimeout(6000); await P.setViewportSize({ width: 390, height: 780 });
  const tap = async (s, w = 200) => { await P.locator(s).first().click(); await P.waitForTimeout(w); };
  const outs = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).slice(0, 5); }, D);
  rec('⓪ 시험 자료: 36항목 · 10구역 · 본관 퇴실 5', outs.length === 5 && items.length === 36, outs.join(','));
  // 청소 끝까지 마친 방(인스펙 단계)으로 준비 — 첫 방만 시작 상태
  await P.evaluate(async ([D, L, c]) => { const S = OPS.Svc, St = OPS.Store, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, hk = { role: 'HK', name: '오메이드', uid: 'u-m' };
    const lc = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); lc.insp = c; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(lc)); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1');
    const run = async (w, id, fn) => { window.__guardRole = w.role; await fn((await St.get('roomSvc', D + '__' + id)) || null, w); };
    for (const id of L) { await run(fo, id, (x, w) => S.checkout(D, id, x, w, { no: id.split('-')[1], b: 'main' })); await run(hk, id, (x, w) => S.start(D, id, x, w)); if (id !== L[0]) await run(hk, id, (x, w) => S.cleaned(D, id, x, w, null)); }
    window.__guardRole = ''; }, [D, outs, CFG]);
  const enter = async () => { await P.reload(); await P.waitForTimeout(800); const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(400); } await closeDlg(P);
    const all = P.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await P.waitForTimeout(300); } };
  const openR = async id => { await P.locator(`[data-work="${id}"]`).first().click(); await P.waitForTimeout(250); };
  await enter();
  const [O0, O1, O2, O3, O4] = outs;

  // ① 청소 단계 → 인스펙 단계
  await openR(O0); let v = await view(P);
  rec('①-1 청소 단계: 36항목 모두 펼침(접는 구역 단추 0) · 모두 빈칸 · [전체 이상 없음] 없음 · 안내 한 줄 · 끝 단추 = 청소 완료', v.vis === 36 && v.zones === 10 && v.zbtn === 0 && !v.ok && !v.bad && !v.all && v.hint && /청소 완료/.test(v.end), JSON.stringify(v));
  await closeDlg(P); await P.waitForTimeout(150);
  await openR(O1); v = await view(P); await shot(P, '1-first');
  rec('①-2 인스펙 단계: 모두 빈칸 · [전체 이상 없음]이 마지막 항목 아래(떠 있지 않음) · 꺼진 끝 단추는 없음(다음 단추 하나) · 남은 36', v.vis === 36 && !v.ok && !v.bad && v.all === '전체 이상 없음' && v.after && v.pos === 'static' && !v.end && /36/.test(v.why) && /36개를 O로 저장.*인스펙 대기/.test(v.sub), JSON.stringify(v));
  rec('①-3 창을 열면 단추가 화면 밖(항목을 지나야 나옴)', await P.evaluate(() => document.querySelector('.ipallb').getBoundingClientRect().top > innerHeight), '');

  // ⑨ 크기 · 그리는 시간 · 스크롤 자리
  for (const w of [390, 360]) { await P.setViewportSize({ width: w, height: 740 }); await P.waitForTimeout(120);
    const z = await P.evaluate(() => { const d = document.getElementById('dlg'), h = [...d.querySelectorAll('.ipb button,.ipallb')].map(x => x.getBoundingClientRect()); return { min: Math.round(Math.min(...h.map(r => r.height))), over: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, out: h.filter(r => r.right > innerWidth).length }; });
    rec(`⑨-1 폭 ${w}: 단추 44px 이상 · 가로 넘침 0`, z.min >= 44 && !z.over && !z.out, JSON.stringify(z)); }
  await P.setViewportSize({ width: 390, height: 780 });
  const cdp = await P.context().newCDPSession(P); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });   // 느린 휴대폰 흉내(시간은 참고값, 판정은 자리)
  const sc = await P.evaluate(async () => { const d = document.getElementById('dlg'), b = document.getElementById('dlgBody'), S = d.scrollHeight > d.clientHeight + 5 ? d : b, get = id => d.querySelector(`[data-iprow="${id}"]`);
    get('i20').scrollIntoView({ block: 'center' }); const t0 = get('i20').getBoundingClientRect().top, s0 = S.scrollTop; const T = [];
    for (const id of ['i20', 'i21', 'i22', 'i23', 'i24', 'i25']) { const a = performance.now(); d.querySelector(`[data-inspa="ok.${id}"]`).click(); d.offsetHeight; T.push(performance.now() - a); }
    return { s0, s1: S.scrollTop, t0, t1: get('i20').getBoundingClientRect().top, max: Math.max(...T) }; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  rec('⑨-2 O를 여러 번 눌러도 보던 자리 그대로(움직임 1px 이하)', sc.s0 > 300 && Math.abs(sc.t0 - sc.t1) <= 1, `${JSON.stringify(sc)} (max = CPU 4배 느리게, 1번 누를 때 ms)`);
  v = await view(P); rec('①-4 O만 6개 눌렀을 때 = [전체 이상 없음] 그대로 · 30개', v.ok === 6 && v.all === '전체 이상 없음' && /30/.test(v.sub), v.sub);

  // ② 전체 O(6개는 직접 누름) + ⑤ 두 번 누름
  await P.evaluate(() => { const o = OPS.Svc.inspM; window.__n = 0; OPS.Svc.inspM = async (...a) => { window.__n++; await new Promise(r => setTimeout(r, 60)); return o(...a); }; });
  await P.evaluate(() => { const x = document.querySelector('.ipallb'); x.click(); x.click(); const y = document.querySelector('.ipallb'); if (y) y.click(); }); await P.waitForTimeout(700);
  let d = await svcDoc(P, O1);
  rec('② 1번 → 36항목 O 저장 · 한 번에 30 · 점검자 · 시각 · 「인스펙 대기」(입실 가능 아님)', d.inspM && d.inspM.ok.length === 36 && !d.inspM.bad.length && d.inspM.all === 30 && d.inspM.by !== undefined && d.inspM.at > 0 && !d.insp && !d.done && !(await view(P)).open, JSON.stringify({ all: d.inspM && d.inspM.all, by: d.inspM && d.inspM.by, at: d.inspM && d.inspM.at }));
  rec('⑤ 연달아 3번 눌러도 저장 1번', (await P.evaluate(() => window.__n)) === 1, '');
  const before = JSON.stringify(d.inspM);
  await enter(); d = await svcDoc(P, O1);
  rec('②-2 새로고침 뒤 다시 읽어도 같은 값 · 줄 = 인스펙 대기', JSON.stringify(d.inspM) === before && /인스펙 대기/.test(await P.locator(`[data-fsrow="${O1}"]`).innerText()), '');
  await openR(O2); let taps = 0; await tap('.ipallb', 600); taps++; d = await svcDoc(P, O2);
  rec('②-3 이상 없는 방 누름 수: 36번 + 끝 1번 → 1번 · all 36', taps === 1 && d.inspM.ok.length === 36 && d.inspM.all === 36, `${taps}번`);

  // ③ 일부 X
  await openR(O3); await tap(`[data-inspa="ok.i1"]`); await tap(`[data-inspa="bad.${FM}"]`, 400); await tap(`[data-inspa="bad.${HK}"]`); await P.fill(`[data-inspnote="${HK}"]`, '가짜 수건 1장 모자람');
  v = await view(P); await P.evaluate(() => document.querySelector('.ipallb').scrollIntoView({ block: 'center' })); await shot(P, '2-two-x');
  rec('③-1 X 2개 → 단추 이름 [나머지 이상 없음] · 33개', v.bad === 2 && v.all === '나머지 이상 없음' && /33/.test(v.sub), JSON.stringify(v));
  await tap(`[data-inspa="bad.${LOST}"]`); await tap(`[data-inspa="bad.${NOTE}"]`);
  await tap('.ipallb', 500);
  const at = () => P.evaluate(() => { const e = document.querySelector('.wkflash'); return e ? e.dataset.iprow : ''; });
  v = await view(P); d = await svcDoc(P, O3);
  rec('③-2 분실물 [등록] 전 → 저장하지 않고 그 줄로 노랗게 · 안 누른 항목은 빈칸 그대로', !d.inspM && (await at()) === LOST && v.ok === 1 && v.bad === 4 && v.open, `${await at()} · O ${v.ok} · X ${v.bad}`);
  await tap(`[data-insplost="${LOST}"]`, 500); await tap('.ipallb', 500);
  rec('③-3 글이 빈 특이 사항 → 그 줄로 · 저장 안 됨', !(await svcDoc(P, O3)).inspM && (await at()) === NOTE, await at());
  await P.fill(`[data-inspnote="${NOTE}"]`, '가짜 특이 사항');
  // ④ 저장 실패
  await P.evaluate(() => { window.__o = OPS.Svc.inspM; OPS.Svc.inspM = async () => { throw new Error('시험: 저장 안 됨'); }; });
  await tap('.ipallb', 400); v = await view(P);
  rec('④-1 저장 실패 → 창 그대로 · X 4 · O 1 · 나머지 빈칸 · 단추 다시 켜짐', v.open && v.bad === 4 && v.ok === 1 && v.all === '나머지 이상 없음' && v.allDis === false && !(await svcDoc(P, O3)).inspM, JSON.stringify(v));
  await P.evaluate(() => { OPS.Svc.inspM = window.__o; }); await closeDlg(P); await enter(); await openR(O3); v = await view(P);
  const notes = await P.evaluate(([a, b]) => [a, b].map(k => document.querySelector(`[data-inspnote="${k}"]`).value), [HK, NOTE]);
  rec('④-2 새로고침 · 다시 열기: X 4 · O 1 · 메모 그대로, 안 누른 31개는 빈칸', v.bad === 4 && v.ok === 1 && notes[0] === '가짜 수건 1장 모자람' && notes[1] === '가짜 특이 사항', JSON.stringify([v.ok, v.bad, notes]));
  await tap('.ipallb', 700); d = await svcDoc(P, O3); const bd = k => d.inspM && d.inspM.bad.find(x => x.i === k) || {};
  rec('③-4 다시 누르면 저장: X 4개 유지(시설 업무 · 메모 · 분실물 · 글) · O 32 · 한 번에 31', d.inspM && d.inspM.ok.length === 32 && d.inspM.bad.length === 4 && d.inspM.all === 31 && bd(FM).ref && bd(LOST).ref && bd(HK).note && bd(NOTE).note, JSON.stringify(d.inspM && { ok: d.inspM.ok.length, bad: d.inspM.bad, all: d.inspM.all }));
  const nT = await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => /가짜 항목 2 /.test(t.title)).length);
  rec('③-5 시설 업무는 1건만', nT === 1, nT);

  // ⑥ 하나씩
  await openR(O4); await P.evaluate(async () => { for (let i = 1; i <= 36; i++) document.querySelector(`[data-inspa="ok.i${i}"]`).click(); }); await P.waitForTimeout(200); v = await view(P);
  rec('⑥-1 모두 하나씩 누르면 새 단추는 없고 예전 끝 단추 [✔ 체크 끝 · 인스펙 대기] 켜짐', !v.all && /체크 끝 · 인스펙 대기/.test(v.end) && v.endDis === false, JSON.stringify(v));
  await tap('[data-workend]', 700); d = await svcDoc(P, O4);
  rec('⑥-2 저장 모양 예전 그대로(all 칸 없음)', d.inspM && d.inspM.ok.length === 36 && !('all' in d.inspM), Object.keys(d.inspM || {}).join(','));

  // ⑧ 부서장 전체 화면(오래된 기록 하나 섞음: all 칸 없음 · 너무 빠름)
  await P.evaluate(([D, id, O2]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')), k = D + '__' + id, at = L[k].inspM.at; L[k].inspM.t0 = at - 5000; localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(L)); localStorage.removeItem('opsFrameUi:fieldSimpleTest'); }, [D, O4, O2]);
  await P.setViewportSize({ width: 390, height: 780 }); await enter();
  await P.evaluate(() => { const x = document.querySelector('[data-workb="main"], [data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await P.waitForTimeout(400); await closeDlg(P);
  await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(600);
  const rowT = id => P.evaluate(id => { const x = document.querySelector(`[data-inspfin="${id}"]`); return x ? x.closest('.srow').innerText.replace(/\s+/g, ' ') : ''; }, id);
  const r2 = await rowT(O2), r4 = await rowT(O4);
  rec('⑧-1 「인스펙 대기」 줄: 시각 · "한 번에 확인 36개" · 너무 빠름 없음 / 하나씩 누른 빠른 기록은 「너무 빠름」 그대로', /14:0\d/.test(r2) && /한 번에 확인 36개/.test(r2) && !/너무 빠름/.test(r2) && /너무 빠름/.test(r4) && !/한 번에/.test(r4), `${r2} // ${r4}`);
  await P.locator(`[data-inspfin="${O3}"]`).first().click(); await P.waitForTimeout(300); await shot(P, '3-result');
  let t = await P.evaluate(() => document.getElementById('dlg').innerText.replace(/\s+/g, ' '));
  rec('⑧-2 체크 보기: 시각 · 항목 36개 · 문제 4건 · 한 번에 확인 31개', /14:0\d/.test(t) && /항목 36개/.test(t) && /문제 4건/.test(t) && /한 번에 확인 31개/.test(t), t.slice(0, 200));
  await closeDlg(P);
  // ⑦ 하우스맨 · 부서장은 단순 화면(청소 기록 창)이 없다 → 「인스펙 대기」에서 룸메이드 체크를 보고 끝낸다(권한 · 처리 뜻은 그대로)
  for (const [who, id, n, o] of [['하우스맨', O1, 30, { title: '하우스맨' }], ['부서장', O2, 36, { head: true, title: '부서장', role: 'dept_admin' }]]) {
    await P.evaluate(o => { OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-h', name: '가짜확인', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', lock() {} }, o); }, o);
    await P.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
    await P.locator(`[data-inspfin="${id}"]`).first().click(); await P.waitForTimeout(300); await tap('[data-inspfinok]', 1200); d = await svcDoc(P, id);
    rec(`⑦ ${who}: [인스펙 완료 · 입실 가능] → 최종 기록에도 "한 번에 ${n}" · 입실 가능`, d.insp && d.insp.all === n && d.insp.ok.length === 36 && !!d.done, JSON.stringify(d.insp && { all: d.insp.all, done: !!d.done }));
    await P.evaluate(() => { delete OPS.Auth; }); await closeDlg(P); }
  if (await P.locator('[data-ipbopen]').count()) { await tap('[data-ipbopen]', 300); await tap(`[data-inspview="${O2}|${D}"]`, 300); t = await P.evaluate(() => document.getElementById('dlg').innerText.replace(/\s+/g, ' ')); } else t = '(카드 없음)';
  rec('⑧-4 「인스펙 결과」: 확인한 사람 · 시각 + 룸메이드 체크 · 이름 · 시각', /인스펙 결과/.test(t) && /한 번에 확인 36개/.test(t) && /룸메이드 체크 · .*14:0\d/.test(t), t.slice(0, 220));
  await closeDlg(P);
  // 청소 없이 인스펙만
  const ov = await P.locator('[data-ipbover]').count();
  if (ov) { await tap('[data-ipbover]', 400); const id = await P.evaluate(() => document.querySelector('[data-insponly]').dataset.insponly); await tap(`[data-insponly="${id}"]`, 400); v = await view(P);
    await tap(`[data-inspa="bad.${HK}"]`); const v2 = await view(P); await tap('.ipallb', 800); d = await svcDoc(P, id);
    rec('⑧-5 「인스펙 안 된 방」 창: 같은 규칙(전체 → X → 나머지) · 인스펙만 저장(완료 도장 없음) · 목록으로 돌아옴', v.all === '전체 이상 없음' && !v.end && v2.all === '나머지 이상 없음' && d && d.insp && d.insp.kind === 'only' && d.insp.all === 35 && d.insp.bad.length === 1 && !d.done && (await P.locator('[data-insponly]').count()) > 0, JSON.stringify(d && d.insp && { k: d.insp.kind, all: d.insp.all })); }
  else rec('⑧-5 「인스펙 안 된 방」 단추가 보임', false, await P.evaluate(() => (document.getElementById('inspBoss') || {}).innerText || '카드 없음'));
  await closeDlg(P);

  // ⑨ 영어
  await P.evaluate(([D, id]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')), x = L[D + '__' + id]; delete x.inspM; localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(L)); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, [D, O4]);
  await enter(); await P.evaluate(() => { document.documentElement.lang = 'en'; if (OPS.I18n && OPS.I18n.set) OPS.I18n.set('en'); }); await P.waitForTimeout(300);
  const ko = () => P.evaluate(() => { const k = document.getElementById('dlg').cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | '); });
  await openR(O0); const k0 = await ko(); await closeDlg(P); await P.waitForTimeout(150);
  await openR(O4); v = await view(P); const k1 = await ko(); await tap(`[data-inspa="bad.${HK}"]`); const v3 = await view(P), k2 = await ko(); await P.evaluate(() => document.querySelector('.ipallb').scrollIntoView({ block: 'center' })); await shot(P, '4-english');
  rec('⑨-3 영어: [All good] → X → [Rest is good] · 한글 0(항목 · 구역 이름 제외)', v.all === 'All good' && v3.all === 'Rest is good' && !k0 && !k1 && !k2, `${v.all} / ${v3.all} / ${v3.sub} / 한글 "${k0}${k1}${k2}"`);
  rec('화면 오류 0 · 서버 규칙 흉내 거절 0', !errs(A.log).length && !(await P.evaluate(() => (window.__guardViol || []).length)), errs(A.log).slice(0, 2).join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n인스펙 한 번에 확인 시험: ${R.length}항목 중 통과 ${R.length - f} · 실패 ${f}`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
