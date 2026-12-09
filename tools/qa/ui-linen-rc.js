// 2026-12-08 키핑 린넨 · 세탁 고도화 A단계 — 걷음(회수) 자동 기록 · 하루 마감 칸 · 린넨 사용량(OCC) (docs/키핑-린넨세탁-고도화-설계.md 3 · 5 · 12장, web/hk-linen.js)
//   DB 변경 없음. 걷음은 청소 끝 · 완료 도장 안의 rc 칸(기존 투입 칸 옆)
//   ① 재실 일반 청소: 걷음 = 넣은 수와 같음 → 완료 1번에 rc(std) 기록(추가 누름 0)
//   ② 퇴실 청소: 걷음 = 인실 기본 + 이번 숙박 중 완료된 불출 수건(숙박 전 · 취소 불출은 빼고) · 줄에 "불출 n장 포함" · 청소 끝 → 입실 가능 때 그대로 따라감
//   ③ [수량 고치기]에서 걷음만 고침 → rc = edit, 투입은 std 그대로
//   ④ 인실 모르는 방 = 투입처럼 걷음도 기록 안 함(미입력)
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
  // 기준표: 본관 = "시험 더블 (2인실)" → 2인실(큰 2 · 작 2 · 침구 1). U1 = 타입 빈 방(인실 모르는 방)
  await page.evaluate(U1 => { const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)), R = P.main.rooms;
    Object.keys(R).forEach(id => { if (!R[id].type) R[id].sheetType = id === U1 ? '' : R[id].b === 'main' ? '시험 더블 (2인실)' : '시험 신관 타입'; }); localStorage.setItem(k, JSON.stringify(P));
    localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify({ main: { id: 'main', sets: { 2: { large: 2, small: 2, bed: 1 } }, types: { '시험 더블 (2인실)': 2 } } })); }, U1);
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

  // ① 재실 일반 청소
  let l = await lnOf(page, S1);
  rec('①-1 재실 줄: 넣음 옆에 "걷음 큰수건 2 · 작은수건 2 · 침구 0"(일반 청소 = 수건만, 넣은 수와 같음)', l && /걷음 큰수건 2 · 작은수건 2 · 침구 0/.test(l) && !/포함/.test(l), l);
  await page.locator(`.srow [data-svc="done"][data-id="${S1}"]`).click(); await page.waitForTimeout(600);
  let d = await svcDoc(page, S1);
  rec('①-2 완료 1번 → 도장에 rc = 큰2 작2 침구0 · std(추가 누름 0) · 투입 ln도 그대로', d && d.done && JSON.stringify(d.done.rc) === JSON.stringify({ large: 2, small: 2, bed: 0, m: 'std' }) && d.done.ln === 'std', JSON.stringify(d && d.done));

  // ② 퇴실 청소 + 불출
  l = await lnOf(page, O1);
  rec('②-1 퇴실 줄: 걷음 = 인실 기본(큰2 작2 침구1) + 이번 숙박 불출(큰1 작1) = 큰3 작3 침구1 · "불출 2장 포함" · 숙박 전 · 취소 불출은 빠짐', l && /걷음 큰수건 3 · 작은수건 3 · 침구 1/.test(l) && /불출 2장 포함/.test(l), l);
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, O1);
  rec('②-2 청소 끝 → 청소 끝 도장에 rc 큰3 작3 침구1 · std', d && d.cleaned && JSON.stringify(d.cleaned.rc) === JSON.stringify({ large: 3, small: 3, bed: 1, m: 'std' }), JSON.stringify(d && d.cleaned && d.cleaned.rc));
  const rd = page.locator(`.srow [data-svc="done"][data-id="${O1}"]`);
  if (await rd.count()) { await rd.click(); await page.waitForTimeout(600); }
  d = await svcDoc(page, O1);
  rec('②-3 입실 가능 → 완료 도장에 같은 걷음이 따라감(다시 입력 없음)', d && d.done && JSON.stringify(d.done.rc) === JSON.stringify({ large: 3, small: 3, bed: 1, m: 'std' }), JSON.stringify(d && d.done && d.done.rc));

  // ③ 걷음만 고치기
  await page.locator(`.srow [data-lnedit="${S2}"]`).click(); await page.waitForTimeout(400);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#dlgBody [data-lnpm]')].map(x => x.dataset.lnpm + x.dataset.d));
  rec('③-1 [수량 고치기] 창에 걷음 줄(큰수건 · 작은수건 · 침구 세트 ±)이 같이 있음', ['rlarge-1', 'rlarge1', 'rsmall-1', 'rbed1'].every(k => rows.includes(k)) && /걷음/.test(await page.locator('#dlgBody').textContent()), rows.join(','));
  await page.locator('#dlgBody [data-lnpm="rlarge"][data-d="-1"]').click(); await page.locator('#dlgBody [data-lnok]').click(); await page.waitForTimeout(400);
  l = await lnOf(page, S2);
  await page.locator(`.srow [data-svc="done"][data-id="${S2}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, S2);
  rec('③-2 걷음 큰수건 −1 → [이대로] → 완료: rc = 큰1 · edit, 투입은 std 그대로 · 줄에 "(고침)"', d && d.done && JSON.stringify(d.done.rc) === JSON.stringify({ large: 1, small: 2, bed: 0, m: 'edit' }) && d.done.ln === 'std' && /걷음 큰수건 1 · 작은수건 2 · 침구 0 \(고침\)/.test(l || ''), `${l} / ${JSON.stringify(d && d.done && d.done.rc)}`);

  // ④ 인실 모르는 방
  await page.locator(`.srow [data-svc="done"][data-id="${U1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, U1);
  rec('④ 인실 모르는 방: 완료는 저장되고 투입 · 걷음 모두 기록 안 함(미입력)', d && d.done && d.done.rc === undefined && d.done.ln === undefined, JSON.stringify(d && d.done));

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
  rec('⑤-1 하루 마감 칸: 투입 합 · 걷음 합 · 미입력(린넨 표시 없는 도장) · 점유/판매', JSON.stringify(calc.f.ln) === JSON.stringify({ large: 4, small: 4, bed: 1, rooms: 2, edit: 0 }) && calc.f.rc.large === 3 && calc.f.rc.rooms === 1 && calc.f.rc.edit === 1 && calc.f.none === 1 && calc.f.occ === 40 && calc.f.sale === 50, JSON.stringify(calc.f));
  rec('⑤-2 사용량: 점유 객실당 4(=160÷40) · 보통 2 → "많음" · 앞쪽 7일 미만은 "비교할 날 부족" · 예전 기록 = 자료 없음 · 수동 기록은 안 셈', calc.top.perOcc === 4 && calc.top.spike === 'hi' && calc.top.base === 2 && calc.few === 7 && calc.none === 1 && !calc.manual && calc.n === 14 && calc.card, JSON.stringify(calc).slice(0, 300));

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
