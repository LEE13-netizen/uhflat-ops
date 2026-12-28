// 2026-12-09 인스펙 PR ③ — 부서장이 먼저 보는 것(대표 결정 142 = 가: 7일 · 키핑 부서장 · 책임 매니저 · OWNER, docs/객실점검-인스펙션-설계메모.md 3-6 · 3-7 · 4-4)
//   ① 청소 · 재실 화면 「오늘 인스펙」: 끝 n실 · 문제 n건(시설 · 키핑 · 분실물) · 너무 빠른 인스펙 n실
//   ② [방별로 보기]: 너무 빠른 것 → 문제 있는 것 순 · [보기] = 인스펙 결과 창
//   ③ 「인스펙 안 된 방 n실」: 최근 7일 기록이 없는 방 · 동 칩 · 방 상태 꼬리표
//   ④ [인스펙 ▶] = 청소 없이 인스펙만: 오늘 청소 기록 문서에 insp 칸만(완료 도장 없음) → 목록으로 돌아옴 · "남은 인스펙 안 된 방 n실"
//   ⑤ 인스펙만 하면서 [X] = 시설 업무 생성 · 마지막 방까지 끝내면 "모든 방을 인스펙 · 청소했습니다"(2026-12-19 청소 완료도 셈)
//   ⑥ 인스펙만 한 방은 청소 숫자에 들어가지 않음 · 객실 기록에 "인스펙 · 청소 없이 인스펙만" 한 줄
//   ⑦ 켠 지 7일이 안 됐으면 알리지 않고 "n일 남음" · 다른 날짜를 보면 그날 인스펙만(안 된 방 알림 없음)
//   ⑧ 룸메이드 단순 화면 · 프론트 화면에는 카드가 없음 · 관리자 화면에는 있음
//   ⑨ CSV: 인스펙 기록(메모 글 없음 · 문제 항목 글 · 걸린 시간 · 너무 빠름)
//   ⑩ 영문 화면에 한글이 남지 않음 · 휴대폰 가로 넘침 없음 · 단추 44px
//   시험 자료 · 항목은 지어낸 값("가짜 …"). 로컬 저장 + 서버 규칙 흉내(guard-shim) — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const fs = require('fs');
const D = '2026-12-02', PAST = '2026-11-29';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 340)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const tap = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(300); };
const svcDoc = (page, id, date) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [date || D, id]);
const CFG = since => ({ on: true, since, days: 7, v: 1, seq: 5, guide: '', zones: [{ id: 'za', name: '가짜 구역 가' }, { id: 'zb', name: '가짜 구역 나' }],
  items: [{ id: 'a1', z: 'za', t: '가짜 전등 켜짐', to: 'fm', cat: '전기/조명', when: 'all' }, { id: 'a2', z: 'za', t: '가짜 수건 채움', to: 'hk', when: 'all' }, { id: 'a3', z: 'za', t: '가짜 바닥 먼지', to: 'hk', when: 'out' },
    { id: 'b1', z: 'zb', t: '가짜 침대 밑 확인', to: 'hk', when: 'all' }, { id: 'b2', z: 'zb', t: '가짜 창문 닫힘', to: 'hk', when: 'all' }] });
// 인스펙 도장(지어낸 값). bad = [[항목 id, 가는 곳, 메모]]
const stamp = (at, kind, ms, bad, who) => ({ at, by: who || '오본관', uid: 'u-t1', role: 'HK', v: 1, kind, t0: at - ms, n: kind === 'stay' ? 4 : 5,
  ok: (kind === 'stay' ? ['a1', 'a2', 'b1', 'b2'] : ['a1', 'a2', 'a3', 'b1', 'b2']).filter(k => !(bad || []).some(b => b[0] === k)), bad: (bad || []).map(b => Object.assign({ i: b[0], to: b[1] }, b[2] ? { note: b[2] } : {})) });
const card = page => page.evaluate(() => { const c = document.getElementById('inspBoss'); if (!c) return null;
  return { h: c.querySelector('h2').textContent.replace(/\s+/g, ' ').trim(), sum: (c.querySelector('.ipbs') || {}).textContent || '', warn: [...c.querySelectorAll('.lnwarn')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '), need: (c.querySelector('[data-ipbover]') || {}).textContent || '',
    ok: (c.querySelector('.okline') || {}).textContent || '', hint: [...c.querySelectorAll('.hint')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '), open: !!c.querySelector('.ipbl'),
    rows: [...c.querySelectorAll('.ipbl .srow')].map(r => ({ t: r.textContent.replace(/\s+/g, ' ').trim(), fast: !!r.querySelector('.chip.wait'), view: (r.querySelector('[data-inspview]') || { dataset: {} }).dataset.inspview || '' })), h44: [...c.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
const over = page => page.evaluate(() => { const d = document.getElementById('dlg');
  return { open: d.open, h: (d.querySelector('h3') || {}).textContent.replace(/\s+/g, ' ').trim(), chips: [...d.querySelectorAll('[data-ipob]')].map(x => ({ id: x.dataset.ipob, t: x.textContent.replace(/\s+/g, ' ').trim(), on: x.getAttribute('aria-pressed') === 'true' })),
    rows: [...d.querySelectorAll('.ipol .srow')].map(r => ({ id: (r.querySelector('[data-insponly]') || { dataset: {} }).dataset.insponly || '', t: r.textContent.replace(/\s+/g, ' ').trim(), chips: [...r.querySelectorAll('.chip')].map(x => x.textContent.trim()) })), ok: (d.querySelector('.okline') || {}).textContent || '',
    h44: [...d.querySelectorAll('button:not(.x)')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
const hangul = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return ['(없음)']; const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n], option').forEach(x => x.remove()); return (c.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 6); }, sel);
// 인스펙 창에서 남은 항목을 모두 [O]로 누른다(구역마다)
const sumJs = () => { const t = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''); return t(document.querySelector('.svsum')) + ' || ' + [...document.querySelectorAll('.ctchips button, .ctsum button')].map(t).join(','); };
const allOk = async page => { for (let g = 0; g < 12; g++) { const b = page.locator('#dlg .ipzb .ipr:not(.ok):not(.bad) .ipo').first(); if (await b.count()) { await b.click(); await page.waitForTimeout(140); continue; } const z = page.locator('#dlg .ipz:not(.fin):not(.open) .ipzh').first(); if (await z.count()) { await z.click(); await page.waitForTimeout(160); continue; } break; } };

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, ids = Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main.rooms);
    return { ids, free: ids.filter(k => !r[k]), arr: ids.filter(k => r[k] && r[k].stay === '입실'), stay: ids.filter(k => r[k] && r[k].stay === '연박'), out: ids.filter(k => r[k] && /퇴실/.test(r[k].stay || '')) }; }, D);
  const mf = info.free.filter(x => x.startsWith('main-')), ma = info.arr.filter(x => x.startsWith('main-')), aa = info.arr.filter(x => !x.startsWith('main-')), ms = info.stay.filter(x => x.startsWith('main-')), mo = info.out.filter(x => x.startsWith('main-'));
  // 빈 방(오늘 예약 없음)은 모두 지난 인스펙 없음 — 그 가운데 판매하는 방만 목록에 나와야 한다(창고 · 타 운영사 같은 비판매 방은 세지 않음). X1 = 목록에 나온 빈 방(아래 ③에서 정함)
  let X1 = ''; const X2 = ma[0], Y1 = aa[0], [T1, T2] = mo, T3 = ms[0], no = id => id.split('-')[1];
  rec('⓪ 시험 자료: 본관 빈 방 1개 이상 · 본관 오늘 입실 1 · 신관 오늘 입실 1 · 본관 퇴실 2 · 본관 재실 1', !!(mf.length && X2 && Y1 && T1 && T2 && T3), [mf.join('+'), X2, Y1, T1, T2, T3].join(','));
  const at0 = new Date(D + 'T11:00:00+09:00').getTime(), atP = new Date(PAST + 'T11:00:00+09:00').getTime();
  // 지난 기록: 세 방(X1 · X2 · Y1)만 빼고 모든 방이 3일 전에 인스펙됨. 오늘: T1 = 문제 2건(시설 1 · 키핑 1, 메모 있음) · T2 = 너무 빠름(5항목 1초) · T3 = 재실 문제 없음
  await page.evaluate(([D, PAST, cfg, ids, skip, today, pastStamp]) => {
    const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L));
    const S = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}');
    ids.filter(id => !skip.includes(id)).forEach(id => { S[PAST + '__' + id] = { date: PAST, roomId: id, propertyId: 'main', updatedAt: pastStamp.at, insp: pastStamp }; });
    today.forEach(([id, st, extra]) => { S[D + '__' + id] = Object.assign({ date: D, roomId: id, propertyId: 'main', updatedAt: st.at, insp: st }, extra || {}); });
    localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(S));
  }, [D, PAST, CFG('2026-11-20'), info.ids, [...mf, X2, Y1], [
    [T1, stamp(at0, 'out', 240000, [['a1', 'fm'], ['a2', 'hk', '가짜 메모 글']])], [T2, stamp(at0 + 60000, 'out', 1000, [], '박하나')], [T3, stamp(at0 + 120000, 'stay', 90000, [])]], stamp(atP, 'only', 200000, [])]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);

  // ① 「오늘 인스펙」
  await go(page, 'svc'); await page.waitForTimeout(900);
  let c = await card(page);
  rec('①-1 키핑(부서장급) 청소 · 재실 화면에 「오늘 인스펙 3」', c && /오늘 인스펙 3/.test(c.h), c && c.h);
  rec('①-2 한 줄 요약: 끝 3실 · 문제 2건(시설 1 · 키핑 1)', c && /끝 3실 · 문제 2건\(시설 1 · 키핑 1\)/.test(T(c.sum)), c && T(c.sum));
  rec('①-3 "너무 빠른 인스펙 1실" 경고(막지 않고 보이기만)', c && /너무 빠른 인스펙 1실/.test(c.warn), c && c.warn);
  const sumBefore = await page.evaluate(sumJs);

  // ② 방별로 보기
  await tap(page, '[data-ipbopen]'); c = await card(page);
  rec('②-1 [방별로 보기] = 3줄 · 너무 빠른 방이 맨 위(꼬리표 「너무 빠름」) · 그다음 문제 있는 방', c && c.rows.length === 3 && c.rows[0].fast && c.rows[0].t.includes(no(T2)) && c.rows[1].t.includes(no(T1)) && /문제 2건/.test(c.rows[1].t), c && c.rows.map(r => r.t).join(' / '));
  rec('②-2 줄에 종류 · 한 사람 · 시각 · 걸린 시간', c && /퇴실 청소/.test(c.rows[1].t) && /오본관/.test(c.rows[1].t) && /11:00/.test(c.rows[1].t) && /4분/.test(c.rows[1].t) && /1초/.test(c.rows[0].t) && /재실 청소/.test(c.rows[2].t), c && c.rows[1].t);
  await page.locator(`#inspBoss [data-inspview="${T1}|${D}"]`).click(); await page.waitForTimeout(350);
  const rv = await page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, h: (d.querySelector('h3') || {}).textContent || '', t: d.textContent.replace(/\s+/g, ' ') }; });
  rec('②-3 [보기] = 인스펙 결과 창(문제 항목 글)', rv.open && /인스펙 결과/.test(rv.h) && /가짜 전등 켜짐/.test(rv.t) && /가짜 수건 채움/.test(rv.t), rv.h);
  await closeDlg(page); await page.waitForTimeout(200);
  await tap(page, '[data-ipbopen]'); c = await card(page);
  rec('②-4 [접기]로 다시 접힘', c && !c.open, '');

  // ③ 인스펙 안 된 방
  rec('③-1 「인스펙 안 된 방 3실 보기」(최근 7일 기록 없는 방)', c && /인스펙 안 된 방 3실 보기/.test(T(c.need)) && /최근 7일/.test(c.hint), c && (T(c.need) + ' · ' + c.hint));
  await tap(page, '[data-ipbover]'); let o = await over(page);
  rec('③-2 목록 창 「인스펙 안 된 방 3」 · 동 칩(본관 2 · 신관 1)', o.open && /인스펙 안 된 방 3/.test(o.h) && o.chips.length === 2 && /본관 2/.test(o.chips[0].t) && /신관 1/.test(o.chips[1].t) && o.chips[0].on, o.h + ' · ' + o.chips.map(x => x.t).join(','));
  const shown = mf.filter(id => o.rows.some(r => r.id === id)); X1 = shown[0] || '';
  rec('③-3 본관 2줄(빈 방 · 오늘 입실 방) · 방 상태 꼬리표(공실 / 입실) · [인스펙 ▶]', o.rows.length === 2 && !!X1 && o.rows.map(r => r.id).sort().join() === [X1, X2].sort().join() && o.rows.find(r => r.id === X1).chips.includes('공실') && o.rows.find(r => r.id === X2).chips.includes('입실') && o.rows.every(r => /인스펙 ▶/.test(r.t)), o.rows.map(r => r.t).join(' / '));
  rec('③-4 비판매 방(창고 · 타 운영사 등)은 세지 않음', shown.length === 1 && mf.length >= 1, `지난 인스펙 없는 빈 방 ${mf.length}개 가운데 목록에 ${shown.length}개`);

  { // 2026-12-24 한 동만 맡는 키핑(결정 200): 수 · 목록 모두 그 동만, 동 칩 없음
    const paint = async v => { await page.evaluate(async v => { if (v) { sessionStorage.setItem('ops.workB:HK', v); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } else { sessionStorage.removeItem('ops.workB:HK'); localStorage.removeItem('opsFrameUi:staffTestHead'); } const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }, v); await page.waitForTimeout(600); };
    const was = await page.evaluate(() => [Object.entries(localStorage).filter(([k]) => k.startsWith('opsFrameUi:')), Object.entries(sessionStorage)]);
    await closeDlg(page); await paint('annex'); const c1 = await card(page); await tap(page, '[data-ipbover]'); const o1 = await over(page);
    rec('③-5 신관 근무 키핑: 「인스펙 안 된 방 1실」 · 신관 방만 · 동 칩 없음', c1 && /인스펙 안 된 방 1실/.test(T(c1.need)) && o1.rows.length === 1 && o1.rows[0].id === Y1 && !o1.chips.length, (c1 && T(c1.need)) + ' / ' + o1.rows.map(r => r.id).join() + ' / 칩 ' + o1.chips.length);
    await closeDlg(page); await page.evaluate(([l, ss]) => { Object.keys(localStorage).filter(k => k.startsWith('opsFrameUi:')).forEach(k => localStorage.removeItem(k)); l.forEach(([k, v]) => localStorage.setItem(k, v)); sessionStorage.clear(); ss.forEach(([k, v]) => sessionStorage.setItem(k, v)); }, was); await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'svc'); await page.waitForTimeout(900); await tap(page, '[data-ipbover]'); }

  // ④ 청소 없이 인스펙만
  await page.locator(`#dlg [data-insponly="${X1}"]`).click(); await page.waitForTimeout(350);
  let dl = await page.evaluate(() => { const d = document.getElementById('dlg'), e = d.querySelector('.ipend, .ipallb'); return { h: (d.querySelector('h3') || {}).textContent.replace(/\s+/g, ' ').trim(), cnt: (d.querySelector('.ipc') || {}).textContent.trim(), end: e ? e.textContent.trim() : '', dis: e ? e.disabled : null, ttl: (d.querySelector('.fsttl') || {}).textContent || '' }; });
  rec('④-1 [인스펙 ▶] = 인스펙 창(5항목 — 퇴실만 항목 포함) · 처음엔 [전체 이상 없음](결정 577), 다 누르면 [✔ 인스펙 끝]', /인스펙/.test(dl.h) && /0 \/ 5/.test(dl.cnt) && dl.end === '전체 이상 없음' && dl.dis === false && dl.ttl.includes(no(X1)), JSON.stringify(dl));
  await allOk(page);
  await tap(page, '#dlg [data-inspend]'); await page.waitForTimeout(500);
  let doc = await svcDoc(page, X1), tt = await toastT(page);
  rec('④-2 저장: 오늘 청소 기록 문서에 insp 칸만(종류 only · 완료 · 청소 끝 · 시작 도장 없음)', doc && doc.insp && doc.insp.kind === 'only' && doc.insp.ok.length === 5 && !doc.done && !doc.cleaned && !doc.start && !doc.co, doc && JSON.stringify({ k: doc.insp.kind, ok: doc.insp.ok.length, keys: Object.keys(doc) }));
  rec('④-3 한 줄 안내: "인스펙 끝 · 문제 없음 · 남은 인스펙 안 된 방 2실"', tt.includes(no(X1)) && /인스펙 끝 · 문제 없음 · 남은 인스펙 안 된 방 2실/.test(tt), tt);
  o = await over(page); c = await card(page);
  rec('④-4 목록으로 돌아옴(「인스펙 안 된 방 2」 · 방금 한 방은 빠짐) · 카드도 2실 · 「오늘 인스펙 4」', o.open && /인스펙 안 된 방 2/.test(o.h) && !o.rows.some(r => r.id === X1) && c && /2실/.test(T(c.need)) && /오늘 인스펙 4/.test(c.h), o.h + ' · ' + (c && c.h));

  // ⑤ 인스펙만 하면서 [X] → 시설 업무 · 마지막 방
  await page.locator(`#dlg [data-insponly="${X2}"]`).click(); await page.waitForTimeout(350);
  await page.locator('#dlg [data-inspa="bad.a1"]').click(); await page.waitForTimeout(700);
  await allOk(page);
  await tap(page, '#dlg [data-inspend]'); await page.waitForTimeout(500);
  doc = await svcDoc(page, X2); tt = await toastT(page);
  const tk = await page.evaluate(id => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => t.roomId === id && /가짜 전등/.test(t.title)).map(t => ({ to: t.toDept, kind: t.kind, st: t.status })), X2);
  rec('⑤-1 인스펙만 하면서 [X] = 시설 수리 업무 1건 + 결과에 문제 1건', tk.length === 1 && tk[0].to === 'FM' && tk[0].kind === 'repair' && doc && doc.insp.kind === 'only' && doc.insp.bad.length === 1 && doc.insp.bad[0].to === 'fm' && !!doc.insp.bad[0].ref, JSON.stringify(tk));
  rec('⑤-2 안내: "문제 1건(시설 1) · 남은 인스펙 안 된 방 1실"', /문제 1건\(시설 1\) · 남은 인스펙 안 된 방 1실/.test(tt), tt);
  o = await over(page);
  rec('⑤-3 본관이 비면 남은 동(신관)으로 넘어감 · 동 칩 없음(한 동만 남음)', o.rows.length === 1 && o.rows[0].id === Y1 && o.chips.length === 0, o.rows.map(r => r.t).join(' / '));
  await page.locator(`#dlg [data-insponly="${Y1}"]`).click(); await page.waitForTimeout(350);
  await allOk(page); await tap(page, '#dlg [data-inspend]'); await page.waitForTimeout(500);
  tt = await toastT(page); o = await over(page); c = await card(page);
  rec('⑤-4 마지막 방: "인스펙 안 된 방이 없습니다" · 목록 · 카드에 "모든 방을 인스펙 · 청소했습니다"', /인스펙 안 된 방이 없습니다/.test(tt) && /모든 방을 인스펙 · 청소했습니다/.test(o.ok) && c && /모든 방을 인스펙 · 청소했습니다/.test(c.ok) && !c.need, tt + ' · ' + (c && c.ok));
  await closeDlg(page); await page.waitForTimeout(300);

  // ⑥ 청소 숫자 · 객실 기록
  const sumAfter = await page.evaluate(sumJs);
  rec('⑥-1 인스펙만 한 방은 청소 · 재실 숫자에 들어가지 않음(요약이 전과 같음)', sumBefore === sumAfter && sumBefore.length > 10, sumAfter.slice(0, 120));
  const hist = await page.evaluate(async ([id, D]) => { const st = await window.OPS.Store.get('roomSvc', D + '__' + id); return !!st; }, [X2, D]);
  await go(page, 'board'); await page.waitForTimeout(800);
  await page.evaluate(id => { const c = document.querySelector('[data-room="' + id + '"]'); if (c) c.click(); }, X2); await page.waitForTimeout(1200);
  await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(900); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300);   /* 2026-12-27: 처음 보기 = 이번 투숙 → 예전 목록으로 */   // 379: 객실 이력은 접힘 → 펼침
  const hx = await page.evaluate(() => { const li = [...document.querySelectorAll('#rhBox .rhist li')].find(x => /청소 없이 인스펙만/.test(x.textContent)); return li ? li.textContent.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑥-2 객실 기록에 "인스펙 · 청소 없이 인스펙만 · 문제 1건(시설 1)" 한 줄', hist && /^인스펙 청소 없이 인스펙만/.test(hx) && /문제 1건\(시설 1\)/.test(hx) && /보기/.test(hx), hx.slice(0, 260) || '(객실 기록에 줄 없음)');
  await closeDlg(page);

  // ⑦ 켠 지 7일 전 · 지난 날짜
  await page.evaluate(cfg => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L)); }, CFG('2026-11-30'));
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'svc'); await page.waitForTimeout(800);
  c = await card(page);
  rec('⑦-1 켠 지 7일이 안 됐으면 알리지 않고 "7일 뒤부터 알립니다(5일 남음)"', c && !c.need && !c.ok && /7일 뒤부터 알립니다\(5일 남음\)/.test(c.hint), c && c.hint);
  await page.evaluate(cfg => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L)); }, CFG('2026-11-20'));
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'svc'); await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelectorAll('details.hfold').forEach(d => { d.open = true; }); }); await page.waitForTimeout(150);
  await page.locator('[data-rdate="2026-12-03"]').first().click(); await page.waitForTimeout(700);
  c = await card(page);
  rec('⑦-2 다른 날짜(내일)를 보면: 「12/03 인스펙 0」 · 안 된 방 알림 없음', c && /12\/03 인스펙 0/.test(c.h) && !c.need && !c.ok, c && (c.h + ' · ' + T(c.sum)));
  await page.evaluate(() => { document.querySelectorAll('details.hfold').forEach(d => { d.open = true; }); }); await page.waitForTimeout(150);
  await page.locator('[data-rdate="' + D + '"]').first().click(); await page.waitForTimeout(700);

  // ⑨ CSV
  const box = page.locator('[data-csvbox="insp"]');
  rec('⑨-1 「인스펙 기록」 CSV 칸이 있음', (await box.count()) === 1, '');
  const [dn] = await Promise.all([page.waitForEvent('download'), page.click('[data-csvgo="insp"]')]);
  const csv = fs.readFileSync(await dn.path(), 'utf8').replace(/^\uFEFF/, ''), lines = csv.split(/\r?\n/).filter(Boolean).map(l => l.replace(/"/g, '')), head = lines[0];
  const rowOf = n => lines.find(l => l.startsWith(D + ',') && l.split(',')[2] === n) || '';
  rec('⑨-2 CSV 머리줄: 날짜 · 동 · 호수 · 종류 · 끝낸 시각 · 한 사람 · 항목 수 · 문제 수 · … · 걸린 시간(초) · 너무 빠름', /^날짜,동,호수,종류,끝낸 시각,한 사람,항목 수,문제 수,시설,키핑,분실물,특이 사항,문제 항목,취소한 문제,걸린 시간\(초\),너무 빠름$/.test(head), head);
  rec('⑨-3 줄: 문제 방 = 문제 2 · 시설 1 · 키핑 1 · 문제 항목 글 · 240초 / 빠른 방 = "예" / 인스펙만 = "인스펙만"', /퇴실 청소,11:00,오본관,5,2,1,1,0,0,가짜 전등 켜짐 \/ 가짜 수건 채움,0,240,$/.test(rowOf(no(T1))) && /,1,예$/.test(rowOf(no(T2))) && /인스펙만/.test(rowOf(no(X2))), rowOf(no(T1)) + ' || ' + rowOf(no(T2)));
  rec('⑨-4 CSV에 메모 글이 없음 · 파일 이름 UHC_insp_…csv', !/가짜 메모 글/.test(csv) && /^UHC_insp_.*\.csv$/.test(dn.suggestedFilename()), dn.suggestedFilename());

  // ⑩ 영문 화면
  await page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'svc'); await page.waitForTimeout(900);
  await tap(page, '[data-ipbopen]');
  const hg = await hangul(page, '#inspBoss');
  rec('⑩-1 영문 화면: 「오늘 인스펙」 카드에 한글이 남지 않음(방 이름 · 사람 이름 제외)', hg.length === 0, hg.join(' | '));
  await page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'ko'));
  rec('⑩-2 화면 오류 없음(부서장 화면)', errs(log).length === 0, errs(log).slice(0, 3).join(' | '));

  // ⑧ 다른 화면
  const fs1 = await open(b, { role: 'hk', time: D + 'T13:30:00+09:00', keep: page.context() });
  await fs1.page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }); await fs1.page.reload(); await fs1.page.waitForTimeout(900);
  rec('⑧-1 룸메이드 단순 화면에는 「오늘 인스펙」 카드 · CSV 칸이 없음', (await fs1.page.locator('#inspBoss').count()) === 0 && (await fs1.page.locator('[data-csvbox="insp"]').count()) === 0, '');
  await fs1.page.evaluate(() => { localStorage.removeItem('opsFrameUi:fieldSimpleTest'); }); await fs1.page.close();
  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00' });
  await fo.page.evaluate(([cfg]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L)); }, [CFG('2026-11-20')]);
  await fo.page.reload(); await fo.page.waitForTimeout(900); await closeDlg(fo.page); await go(fo.page, 'svc'); await fo.page.waitForTimeout(700);
  rec('⑧-2 프론트 화면에는 카드가 없음', (await fo.page.locator('#inspBoss').count()) === 0 && (await fo.page.locator('.card').count()) > 0, '');
  await fo.ctx.close();
  const mg = await open(b, { role: 'mg', time: D + 'T13:30:00+09:00' });
  await mg.page.evaluate(([cfg]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L)); }, [CFG('2026-11-20')]);
  await mg.page.reload(); await mg.page.waitForTimeout(900); await closeDlg(mg.page); await go(mg.page, 'svc'); await mg.page.waitForTimeout(700);
  rec('⑧-3 관리자 화면에는 카드가 있음', (await mg.page.locator('#inspBoss').count()) === 1, '');
  await mg.ctx.close();

  // ⑩ 휴대폰
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' }), P = mb.page;
  await P.evaluate(([D, cfg, T1, st]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = cfg; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L));
    const S = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); S[D + '__' + T1] = { date: D, roomId: T1, propertyId: 'main', updatedAt: st.at, insp: st }; localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(S)); }, [D, CFG('2026-11-20'), T1, stamp(at0, 'out', 240000, [['a1', 'fm']])]);
  await P.reload(); await P.waitForTimeout(900); await closeDlg(P); await go(P, 'svc'); await P.waitForTimeout(1000);
  await P.locator('#inspBoss').scrollIntoViewIfNeeded().catch(() => {});
  let mc = await card(P);
  rec('⑩-3 휴대폰: 카드 단추 44px 이상 · 가로 넘침 없음', mc && mc.h44.length > 0 && Math.min(...mc.h44) >= 44 && !(await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), mc && `가장 낮은 단추 ${Math.min(...mc.h44)}px · ${T(mc.need)}`);
  await tap(P, '[data-ipbover]'); const mo2 = await over(P);
  rec('⑩-4 휴대폰: 「인스펙 안 된 방」 창 단추 44px 이상 · 창이 화면을 넘지 않음', mo2.open && mo2.rows.length > 0 && Math.min(...mo2.h44) >= 44 && (await P.evaluate(() => { const r = document.getElementById('dlg').getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; })), `${mo2.h} · 가장 낮은 단추 ${Math.min(...mo2.h44)}px`);
  rec('⑩-5 화면 오류 없음(휴대폰)', errs(mb.log).length === 0, errs(mb.log).slice(0, 3).join(' | '));
  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`\n결과: ${bad ? '실패 ' + bad + '개' : '통과'} (${R.length}개 확인)`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
