// 키핑 [아직 손님 있음 → 프론트에 알림] → 프론트 풍선 + 소리(2026-12-29 대표 결정, 원문 "소리와 풍선 넣기")
//   가짜 서버 · 세 화면은 ui-doneflow.js 것을 그대로 씀(시험 DB · 운영 DB에 붙지 않음)
const A = require('./ui-doneflow.js'), { client, tab, shut, wait, rec, R, HK, FO, FM, db, D } = A, SEC = 1500;
(async () => {
  const b = await A.chromium.launch();
  const day = db.get('roomDays|' + D), M = db.get('property|main').rooms;
  const outs = Object.keys(day.rooms).filter(id => /^퇴실/.test(day.rooms[id].stay) && M[id] && M[id].b === 'main' && !(day.cleanSheet && /재실/.test(day.cleanSheet[id] || '')) && !db.has('roomSvc|' + D + '__' + id));
  rec('⓪ 시험할 퇴실 방', outs.length >= 5, outs.length);
  const sid = id => D + '__' + id, still = (p, id, w) => p.evaluate(async ([d, id, k, w]) => { await OPS.Svc.stillIn(d, id, (await OPS.Store.get('roomSvc', k)) || {}, w); }, [D, id, sid(id), w || HK]);
  await db.set('roomSvc|' + sid(outs[0]), { date: D, roomId: outs[0], stillIn: { at: Date.parse(D + 'T03:00:00Z'), by: '시험키핑장', uid: 'u-hk', role: 'HK' }, log: [] });
  const [fo, hk, fm] = await Promise.all([client(b, { dept: 'FO', uid: 'u-fo', name: '시험프론트' }), client(b, { dept: 'HK', uid: 'u-hk', name: '시험키핑장', head: true, homeB: 'main' }), client(b, { dept: 'FM', uid: 'u-fm', name: '시험시설', head: true })]);
  const see = p => p.evaluate(() => { const T = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''); return { toast: T(document.querySelector('#opsToast.on')), n: OPS.Snd.last ? OPS.Snd.last.at : 0, bar: T(document.querySelector('#openbar')), view: T(document.querySelector('#view')) }; });
  const no = id => M[id].no, RE = id => new RegExp('본관 ' + no(id) + '호 손님 아직 있음 — 키핑이 기다립니다 → 레이트 · 연장 · 퇴실 완료로 답해 주세요');
  let f = await see(fo); rec('① 열 때 이미 있던 것: 소리 · 풍선 없음, 「답할 것 1」은 보임', !f.n && !/아직 있음/.test(f.toast) && /답할 것 1/.test(f.bar), [f.n, f.toast, f.bar]);
  // ② 키핑이 실제 단추를 누름
  await tab(hk, 'svc'); const mo = hk.locator(`#view [data-svc="edit"][data-id="${outs[1]}"]`).first(); if (await mo.count()) { await mo.click(); await wait(200); }   // 603: [⋯] 안
  const B = hk.locator(`#view [data-svc="stillin"][data-id="${outs[1]}"]`).first(); const real = await B.count(); if (real) await B.click(); await wait(SEC + 500);
  f = await see(fo); let h = await see(hk), m = await see(fm);
  rec('② 단추 1번 → 프론트 커맨드 센터에 풍선 · 소리 · 「답할 것 2」', real && RE(outs[1]).test(f.toast) && f.n > 0 && /답할 것 2/.test(f.bar), [real, f.toast, f.n, f.bar]);
  rec('②-2 누른 키핑 · 시설에는 안 뜸', !/기다립니다/.test(h.toast + m.toast) && !m.n, [h.toast, m.toast, m.n]);
  // ③ 처리 대기 화면: 풍선 · 목록이 새로고침 없이
  await tab(fo, 'work'); let n0 = (await see(fo)).n; await still(hk, outs[2]); await wait(SEC); f = await see(fo);
  rec('③ 처리 대기에서도 풍선 · 소리 · 「답할 것 3」', RE(outs[2]).test(f.toast) && f.n > n0 && /답할 것 3/.test(f.bar), [f.toast, f.bar]);
  // ④ 답하면 더 안 울리고 숫자가 내려감 · 메모만 바뀌어도 안 울림
  n0 = f.n; await fo.evaluate(async ([d, id, k, w]) => OPS.Svc.late(d, id, await OPS.Store.get('roomSvc', k), w, '13:00'), [D, outs[2], sid(outs[2]), FO]).catch(e => rec('④ 레이트 저장', false, e.message)); await wait(SEC); f = await see(fo);
  rec('④ 레이트로 답함 → 「답할 것 2」 · 소리 없음', f.n === n0 && /답할 것 2/.test(f.bar), [f.n - n0, f.bar]);
  await fo.clock.runFor(1000); await hk.clock.runFor(1000); await still(hk, outs[2]); await wait(SEC); f = await see(fo); rec('④-2 레이트 뒤에도 아직 있으면 다시 누름 → 다시 울림', RE(outs[2]).test(f.toast) && f.n > n0, [f.toast]);
  // ⑤ 다른 날짜를 보는 중
  await fo.evaluate(d => { const S = document.createElement('button'); S.dataset.rdate = d; document.getElementById('view').appendChild(S); S.click(); S.remove(); }, '2026-12-01'); await wait(800); n0 = (await see(fo)).n; await still(hk, outs[3]); await wait(SEC); f = await see(fo);
  rec('⑤ 다른 날짜를 보는 중에도 풍선 · 소리', RE(outs[3]).test(f.toast) && f.n > n0, [f.toast, f.n - n0]);
  // ⑥ 재실 「못 들어감」은 프론트에 물은 것이 아님
  n0 = f.n; await hk.evaluate(async ([d, id, w]) => OPS.Svc.noEntry(d, id, {}, w, Object.keys(OPS.Svc.NOENT)[0]), [D, outs[4], HK]); await wait(SEC); rec('⑥ 「못 들어감」은 울리지 않음', (await see(fo)).n === n0);
  await fo.evaluate(() => OPS.I18n.set('en')); await still(hk, outs[4]); await wait(SEC); f = await see(fo); rec('⑦ 영어', /guest still inside — Housekeeping is waiting/.test(f.toast), f.toast);
  rec('⑧ 화면 오류 없음', ![fo, hk, fm].some(p => p.log.length), [fo.log, hk.log, fm.log]);
  await b.close(); console.log(`결과: ${R.filter(Boolean).length}/${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
