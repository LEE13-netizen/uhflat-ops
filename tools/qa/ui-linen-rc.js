// 2026-12-08 키핑 린넨 · 세탁 고도화 A단계 — 걷음(회수) 자동 기록 · 하루 마감 칸 · 린넨 사용량(OCC) (docs/키핑-린넨세탁-고도화-설계.md 3 · 5 · 12장, web/hk-linen.js)
//   DB 변경 없음. 걷음은 청소 끝 · 완료 도장 안의 rc 칸(기존 투입 칸 옆)
//   (2026-12-09 대표 지시로 바뀜) 걷음은 룸메이드가 센 값을 직접 넣는다. 기본값(인실 기본 + 이번 숙박 불출)은 세기 창의 참고 "기본 n"과 ±2 비교에만 쓴다
//   ① 재실 일반 청소: 센 걷음 = 기본과 같음 → rc std
//   ② 퇴실 청소: 참고 기본 = 인실 기본 + 이번 숙박 중 완료된 불출 수건(숙박 전 · 취소 불출은 빼고) · 청소 끝 → 입실 가능 때 그대로 따라감
//   ③ 걷음을 기본과 다르게 셈 → rc = edit
//   ④ 인실 모르는 방도 센 값이 남음(참고 기본 없음)
//   ⑤ 순수 계산: 하루 마감 칸(snapFields) · 사용량 표(usage)의 튀는 날 · 비교할 날 부족 · 예전 마감 기록 = 자료 없음
//   ⑥ 재고 화면 「린넨 사용량」 카드: 키핑에게 보임 · 프론트 일반에게 안 보임
//   시험 자료 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const lnOf = (page, id) => page.evaluate(id => { const b = document.querySelector(`.srow [data-svc][data-id="${id}"]`), r = b && b.closest('.srow'), l = r && r.querySelector('.lnl'); return l ? l.textContent.replace(/\s+/g, ' ').trim() : null; }, id);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  const room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, room(id)); else if (fn === 'request') await S.request(D, id, cur, w, a[0]); else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const RD = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'), r = (RD[D] || {}).rooms || {}, y = (RD['2026-12-01'] || {}).rooms || {};
    return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && y[k] && /입실/.test(y[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), [S1, S2, U1] = ms, O1 = info.out.find(x => x.startsWith('main-'));
  rec('⓪ 시험 자료: 본관 재실 3(한 방은 타입 빈 방) · 어제 입실한 본관 퇴실 1', !!(S1 && S2 && O1 && U1), [S1, S2, O1, U1].join(','));
  // 8품목 키로 비교(2026-12-13 대표 지시 — 바스 large · 페이스 small · 침구 6품목)
  const R8 = (o, m) => JSON.stringify(Object.assign({ large: 0, small: 0, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 }, o, { m }));
  // 기준표: 본관 = "시험 더블 (2인실)" → 타입별 8품목(바스 2 · 페이스 2 · 퀸 커버 1, 나머지 0). U1 = 타입 빈 방(인실 모르는 방)
  await page.evaluate(U1 => { const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)), R = P.main.rooms;
    Object.keys(R).forEach(id => { if (!R[id].type) R[id].sheetType = id === U1 ? '' : R[id].b === 'main' ? '시험 더블 (2인실)' : '시험 신관 타입'; }); localStorage.setItem(k, JSON.stringify(P));
    localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify({ main: { id: 'main', sets: { 2: { large: 2, small: 2 } }, tsets: { '시험 더블 (2인실)': { large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 } }, types: { '시험 더블 (2인실)': 2 } } })); }, U1);
  // 불출: O1에 어제 밤 큰1 작1(포함) · 그제(숙박 전) 큰5(제외) · 오늘 취소 큰7(제외)
  const at = s => new Date(s).getTime();
  await page.evaluate(([O1, a1, a0, a2]) => { const k = 'opsFrame:v1:deliveries', L = JSON.parse(localStorage.getItem(k) || '{}');
    L.t1 = { id: 't1', roomId: O1, b: 'main', no: O1.split('-')[1], items: { big: 1, small: 1 }, at: a1, date: '2026-12-01', done: { at: a1 + 600000, by: '오본관', role: 'HK' } };
    L.t0 = { id: 't0', roomId: O1, b: 'main', no: O1.split('-')[1], items: { big: 5 }, at: a0, date: '2026-11-30', done: { at: a0 + 600000, by: '오본관', role: 'HK' } };
    L.t2 = { id: 't2', roomId: O1, b: 'main', no: O1.split('-')[1], items: { big: 7 }, at: a2, date: '2026-12-02', cancel: { at: a2 }, done: { at: a2 + 600000 } };
    localStorage.setItem(k, JSON.stringify(L)); }, [O1, at('2026-12-01T21:00:00+09:00'), at('2026-11-30T21:00:00+09:00'), at('2026-12-02T09:00:00+09:00')]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await prep(page, [['FO', 'request', S1, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }], ['FO', 'request', S2, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }],
    ['FO', 'request', U1, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }], ['FO', 'checkout', O1], ['HK', 'start', O1]]);
  await go(page, 'svc'); await page.waitForTimeout(700);

  const tap = sel => page.locator('#dlg ' + sel).click();
  const refs = () => page.evaluate(() => [...document.querySelectorAll('#dlg .lndef p > b[data-noi18n]')].map(x => x.textContent).join('/'));   // 이 방 기본 / (다르면) 걷은 것 기본
  // ① 재실 일반 청소
  let l = await lnOf(page, S1);
  rec('①-1 재실 줄: 미리 채운 걷음 없음 · "린넨: [완료]를 누르고 [이상 없음] 1번"', l && /린넨: \[완료\]를 누르고/.test(l) && !/걷음 큰수건/.test(l), l);
  await page.locator(`.srow [data-svc="done"][data-id="${S1}"]`).click(); await page.waitForTimeout(400);
  let rf = await refs();
  await tap('[data-lnpick="std"]'); await tap('[data-lncok]'); await page.waitForTimeout(600);
  let d = await svcDoc(page, S1);
  rec('①-2 이 방 기본 바스 2 · 페이스 2 → [이상 없음] → rc = 큰2 작2 침구0 · std · 투입 ln std', rf === '바스 2 · 페이스 2' && d && d.done && JSON.stringify(d.done.rc) === R8({ large: 2, small: 2 }, 'std') && d.done.ln === 'std', `${rf} / ${JSON.stringify(d && d.done)}`);

  // ② 퇴실 청소 + 불출
  l = await lnOf(page, O1);
  rec('②-1 퇴실 줄: "린넨: [청소 끝]을 누르고 …" · 참고 투입 기본(큰2 작2 침구1)', l && /린넨: \[청소 끝\]을 누르고/.test(l) && /기본 바스 2 · 페이스 2 · 퀸 커버 1/.test(l), l);
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O1}"]`).click(); await page.waitForTimeout(400);
  rf = await refs();
  rec('②-2 기록 창: 기본 2 · 2 · 1 + 걷은 것 = 기본 + 이번 숙박 불출(큰1 작1) = 3 · 3 · 1이 글로 보임(숙박 전 · 취소 불출은 빠짐)', rf === '바스 2 · 페이스 2 · 퀸 커버 1/바스 3 · 페이스 3 · 퀸 커버 1', rf);
  await tap('[data-lnc="rc.large.3"]'); await tap('[data-lnc="rc.small.3"]'); await tap('[data-lnc="rc.mq.1"]');
  await tap('[data-lnc="ln.large.2"]'); await tap('[data-lnc="ln.small.2"]'); await tap('[data-lnc="ln.mq.1"]'); await tap('[data-lncok]'); await page.waitForTimeout(600);
  d = await svcDoc(page, O1);
  rec('②-3 청소 끝 → rc 큰3 작3 침구1 · std(참고 기본과 같음) · 투입 2 · 2 · 1 std · lnc std([이상 없음] 1번)', d && d.cleaned && JSON.stringify(d.cleaned.rc) === R8({ large: 3, small: 3, mq: 1 }, 'std') && d.cleaned.ln === 'std' && d.cleaned.lnc.m === 'std' && !d.cleaned.lnc.cnt.length, JSON.stringify(d && d.cleaned));
  const rd = page.locator(`.srow [data-svc="done"][data-id="${O1}"]`);
  if (await rd.count()) { await rd.click(); await page.waitForTimeout(600); }
  d = await svcDoc(page, O1);
  rec('②-4 입실 가능 → 완료 도장에 같은 걷음이 따라감(다시 세지 않음)', d && d.done && JSON.stringify(d.done.rc) === R8({ large: 3, small: 3, mq: 1 }, 'std'), JSON.stringify(d && d.done && d.done.rc));

  // ③ 걷음을 기본과 다르게
  await page.locator(`.srow [data-svc="done"][data-id="${S2}"]`).click(); await page.waitForTimeout(400);
  await tap('[data-lnpick="diff"]'); await tap('[data-lnst="ln.large.-1"]'); await tap('[data-lncok]'); await page.waitForTimeout(600);
  d = await svcDoc(page, S2); l = await page.evaluate(id => { const x = [...document.querySelectorAll('.srow')].find(r => r.querySelector(`[data-id="${id}"]`)); return x ? x.textContent.replace(/\s+/g, ' ') : ''; }, S2);
  rec('③ 걷음 큰수건 1(기본 2) → rc = 큰1 · edit · 투입도 같이 1 · 2 edit · 1개 차이는 "크게 다름" 아님', d && d.done && JSON.stringify(d.done.rc) === R8({ large: 1, small: 2 }, 'edit') && d.done.ln === 'edit' && d.done.large === 1 && d.done.lnc.dev.length === 0, `${JSON.stringify(d && d.done)}`);

  // ④ 인실 모르는 방
  await page.locator(`.srow [data-svc="done"][data-id="${U1}"]`).click(); await page.waitForTimeout(400);
  rf = await refs();
  const bedU = await page.locator('#dlg [data-lnc="ln.mq.0"]').count() ? 1 : 0;   // 이 방의 청소 종류(전체재실이면 침구도 셈) — 기본 없는 방 = 침구 6품목을 모두 셈
  await tap('[data-lnc="ln.large.1"]'); await tap('[data-lnc="ln.small.1"]'); if (bedU) for (const k of ['mq.1', 'tq.0', 'ms.0', 'ts.0', 'pc.0', 'dc.0']) await tap(`[data-lnc="ln.${k}"]`); await tap('[data-lncok]'); await page.waitForTimeout(600);
  const okU = await page.evaluate(() => { const b = document.querySelector('#dlg [data-lncok]'); return b ? b.textContent.trim() + (b.disabled ? '(막힘)' : '') : '창 없음'; });
  if (await page.evaluate(() => document.getElementById('dlg').open)) { const b = page.locator('#dlg [data-lncok]'); if (await b.count() && await b.isEnabled()) { await b.click(); await page.waitForTimeout(600); } }
  d = await svcDoc(page, U1);
  rec('④ 인실 모르는 방: 참고 기본 없음 · 센 값이 남음(rc 1 · 1 · std, 투입 = 회수)', rf === '' && d && d.done && JSON.stringify(d.done.rc) === R8({ large: 1, small: 1, mq: bedU }, 'std') && d.done.large === 1 && d.done.mq === bedU, `${rf} / ${okU} / ${JSON.stringify(d && d.done)}`);

  // ⑤ 순수 계산
  const calc = await page.evaluate(() => {
    const H = window.OPS.HkLinen, st = (ln, rc) => ({ done: Object.assign({ large: ln[0], small: ln[1], bed: ln[2], ln: 'std' }, rc ? { rc: { large: rc[0], small: rc[1], bed: rc[2], m: 'edit' } } : {}) });
    const f = H.snapFields([st([2, 2, 1], [3, 3, 1]), st([2, 2, 0]), { done: { small: 0, large: 0 } }, { co: {} }], { occ: 40, sale: 50 }).hk;
    const day = i => { const t = new Date(Date.UTC(2026, 10, 1 + i)); return t.toISOString().slice(0, 10); };
    const snaps = [{ date: day(0), kind: 'auto' }].concat(Array.from({ length: 12 }, (_, i) => ({ date: day(i + 1), kind: 'auto', hk: { occ: 40, sale: 50, ln: { large: 40, small: 40, bed: 10, rooms: 40, edit: 0 }, rc: { large: 40, small: 40, bed: 10, rooms: 40, edit: 0 }, none: 0 } })));
    snaps.push({ date: day(13), kind: 'auto', hk: { occ: 40, sale: 50, ln: { large: 80, small: 80, bed: 10, rooms: 40, edit: 0 }, rc: null, none: 3 } }, { date: day(14), kind: 'manual', hk: { occ: 1, sale: 1, ln: { large: 999, small: 0, bed: 0, rooms: 1 } } });
    const U = H.usage(snaps, 30), card = H.usageCard(snaps);
    return { f, top: U[0], few: U.filter(r => r.few).length, none: U.filter(r => r.none).length, manual: U.some(r => r.date === day(14)), n: U.length, card: /튀는 날 <b>1<\/b>일/.test(card) && /자료 없음/.test(card) };
  });
  rec('⑤-1 하루 마감 칸: 투입 합 · 걷음 합 · 미입력(린넨 표시 없는 도장) · 점유/판매', JSON.stringify(calc.f.ln, ['large', 'small', 'bed', 'rooms', 'edit']) === JSON.stringify({ large: 4, small: 4, bed: 1, rooms: 2, edit: 0 }) && calc.f.rc.large === 3 && calc.f.rc.rooms === 1 && calc.f.rc.edit === 1 && calc.f.none === 1 && calc.f.occ === 40 && calc.f.sale === 50, JSON.stringify(calc.f));
  rec('⑤-2 사용량: 점유 객실당 4(=160÷40) · 보통 2 → "많음" · 앞쪽 7일 미만은 "비교할 날 부족" · 예전 기록 = 자료 없음 · 수동 기록은 안 셈', calc.top.perOcc === 4 && calc.top.spike === 'hi' && calc.top.base === 2 && calc.few === 7 && calc.none === 1 && !calc.manual && calc.n === 14 && calc.card, JSON.stringify(calc).slice(0, 300));

  // ⑤-3 (2026-12-22) 기본대로 남은 자동값을 센 값과 구분해 하루 마감에 남긴다
  const au = await page.evaluate(() => { const H = window.OPS.HkLinen, f = (id, c, l, r) => ({ roomId: id, done: Object.assign({ large: l, small: 2, ln: 'std', rc: { large: r, small: 2, m: 'std' } }, c ? { lnc: c } : {}) });
    return H.snapFields([f('main-1', { m: 'std', dev: [], cnt: [] }, 2, 3), f('main-2', { m: 'diff', dev: [], cnt: ['ln.large'] }, 4, 2), f('main-3', { m: 'same', dev: [] }, 2, 2), f('main-4', null, 2, 2)], null).hk.bb.main; });
  rec('⑤-3 하루 마감 동별 칸: 투입 바스 10장 중 기본대로 2 · 회수 바스 9장 중 5 · 린넨 기록 방 4 중 기본대로 1(직접 센 옛 기록 · 표시 없는 기록은 자동값으로 안 셈)', au.ln.large === 10 && au.dl.large === 2 && au.rc.large === 9 && au.dr.large === 5 && au.n.all === 4 && au.n.std === 1, JSON.stringify(au));

  // ⑥ 사용량 카드 보는 사람
  await go(page, 'desk'); await page.waitForTimeout(500);
  const hkSee = await page.locator('#hkUse').count();
  const fo = await open(b, { role: 'fo', time: D + 'T13:00:00+09:00' });
  await go(fo.page, 'desk'); await fo.page.waitForTimeout(500);
  const foSee = await fo.page.locator('#hkUse').count();
  rec('⑥ 재고 화면 「린넨 사용량」: 키핑에게 보임 · 프론트 일반에게 안 보임', hkSee === 1 && foSee === 0, `키핑 ${hkSee} · 프론트 ${foSee}`);

  const E = errs(log).concat(errs(fo.log));
  rec('⑦ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
