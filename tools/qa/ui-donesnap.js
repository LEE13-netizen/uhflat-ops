// 청소 정산 자동(2026-12-07 대표 결정): 청소 끝 · 완료를 누르는 순간의 청소 종류 · 객실구분이 그 완료 도장 안에 같이 남는지
//   업체는 남기지 않는다(2026-12-07 대표 답 "업체는 한 곳" — 정산 화면이 설정 한 곳에서 읽음). 도장에 vendor 칸이 없는지도 본다
//   1. 퇴실 객실: 청소 끝(cleaned) · 인스펙 완료(done) 도장에 종류 "객실청소" + 객실구분. 청소 끝 없이 바로 완료해도 done에 남음
//   2. 재실 객실: 완료(done) 도장에 그 순간 화면에 보이던 종류 — 재실청소 · 전체재실 · 프론트가 직접 바꾼 종류
//   3. 풀림: 완료 취소 · 재실 요청 다시 저장으로 done이 지워지면 두 값도 같이 사라짐. 다시 완료하면 그때 값으로 다시 남음
//   4. 누름 수 그대로: 한 번 누르면 저장 · 묻는 창 없음 · 입력 칸이 늘지 않음 · 서버 규칙 흉내(0018 · 0020 · 0021)에 걸리지 않음
//   5. 값 다듬기: 모르는 종류는 추측하지 않고 "" · 넘겨도 업체 칸은 만들지 않음
// 시험 자료의 객실구분은 지어낸 값이다(시험 자료의 객실 마스터에는 객실구분이 비어 있어 시험 안에서 채운다).
const { open, chromium, go, setTime, openStayReq, ctRowsBy } = require('./ui-common.js');
const DAY = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const WORD = { '객실청소': '퇴실 청소', '전체재실': '전체재실', '재실청소': '재실청소' };   // 화면 글자(저장 값 → 꼬리표)
const doc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [DAY, id]);
const chip = (p, id) => p.evaluate(i => { const b = document.querySelector('.srow [data-id="' + i + '"]'); const r = b && b.closest('.srow'); const k = r && r.querySelector('.sh .kd.out,.sh .kd.full,.sh .kd.lite'); return k ? k.textContent.trim() : ''; }, id);
const inputs = p => p.evaluate(() => document.querySelectorAll('#view input, #view select, #view textarea').length);
const dlgOpen = p => p.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open); });
// 이 기기 저장(시험용 1인 모드)은 화면마다 따로 기억해 둔다 → 다른 화면이 저장한 것을 다시 읽게 한다(실제 서버에서는 실시간으로 들어오는 것과 같은 길)
const sync = async p => { await p.evaluate(() => window.OPS.Store.backend._reload('roomSvc')); await p.waitForTimeout(400); };
const snap = s => s ? `${s.kind}/${s.rtype}${'vendor' in s ? '/vendor 있음' : ''}` : '(없음)';
const is = (s, kind, rtype) => !!s && s.kind === kind && s.rtype === rtype && !('vendor' in s);
// 한 번 누르고(사람이 누르는 것과 같은 한 번) 묻는 창 · 늘어난 입력 칸이 없는지 본다
async function press(p, log, sel) {
  const n0 = await inputs(p), d0 = log.filter(x => /^dialog/.test(x)).length;
  await p.locator(sel).first().click(); await p.waitForTimeout(700);
  return { more: (await inputs(p)) - n0, dialogs: log.filter(x => /^dialog/.test(x)).length - d0, dlg: await dlgOpen(p) };
}
const quiet = c => c.more <= 0 && c.dialogs === 0 && !c.dlg;

(async () => {
  const b = await chromium.launch();
  const { ctx, page: fo, log: foLog } = await open(b, { role: 'fo', time: DAY + 'T10:30:00+09:00' });
  await go(fo, 'svc'); await fo.waitForTimeout(500);
  // 방 고르기: 재실청소 2(L1 · L2) · 전체재실 1(F) · 퇴실 2(O1 · O2)
  // 2026-12-09 재실 줄 = 요약 [요청 없음]으로 거른 청소표(「재실 청소 요청」 목록 없앰) · 비판매 객실 제외
  const sNo = (await ctRowsBy(fo, 'sNo')).filter(x => !/ · /.test(x.lab));
  await fo.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await fo.waitForTimeout(200);
  const pick = await fo.evaluate(sNo => {
    const stay = cls => sNo.filter(x => new RegExp('\\b' + cls + '\\b').test(x.kd)).map(x => x.id);
    const out = [...document.querySelectorAll('#sv-out .srow, #ctCard tbody[data-ctroom]')].filter(r => r.querySelector('[data-svc="co"]')).map(r => r.querySelector('[data-svc="co"]').dataset.id);
    return { lite: stay('lite'), full: stay('full'), out };
  }, sNo);
  const [L1, L2] = pick.lite, F = pick.full[0], [O1, O2] = pick.out;
  rec('0-1 시험할 방: 재실청소 2 · 전체재실 1 · 퇴실 2', !!(L1 && L2 && F && O1 && O2), JSON.stringify({ L1, L2, F, O1, O2 }));
  if (!(L1 && L2 && F && O1 && O2)) { await b.close(); process.exit(1); }
  // 객실 마스터의 객실구분(지어낸 값)
  const TYPE = { [L1]: 'B-1', [L2]: 'C', [F]: 'A', [O1]: 'D', [O2]: 'FS' };
  await fo.evaluate(async T => { const g = window.__guardRole; window.__guardRole = 'MG'; const p = await window.OPS.Store.get('property', 'main'); Object.keys(T).forEach(id => { p.rooms[id].type = T[id]; }); await window.OPS.Store.set('property', 'main', p); window.__guardRole = g || ''; }, TYPE);
  await fo.waitForTimeout(500);
  // 프론트: 재실 요청(L1 · F) · L2는 전체재실로 직접 바꾼 뒤 요청 · 퇴실 완료(O1 · O2)
  const edit = async id => { await openStayReq(fo, id); };   // 방 창의 요청 칸(이미 열려 있으면 그대로)   // 입력 칸이 닫혀 있을 때만 연다(다시 누르면 닫힘)
  const req = async (id, a, z) => { await edit(id); await setTime(fo, 'rf-' + id, a); await setTime(fo, 'rt-' + id, z); await fo.locator(`.sedit [data-svc="req"][data-id="${id}"]`).click(); await fo.waitForTimeout(500); };
  await req(L1, '11:00', '15:00'); await req(F, '11:00', '14:00');
  await edit(L2);
  await fo.locator(`.sedit [data-svc="kindfull"][data-id="${L2}"]`).click(); await fo.waitForTimeout(500);
  await req(L2, '12:00', '16:00');
  await fo.evaluate(() => document.getElementById('dlg').close());
  for (const id of [O1, O2]) { await fo.locator(`#sv-out [data-svc="co"][data-id="${id}"], #ctCard [data-svc="co"][data-id="${id}"]`).first().click(); await fo.waitForTimeout(500); }
  const pre = { L1: await doc(fo, L1), L2: await doc(fo, L2), O1: await doc(fo, O1) };
  rec('0-2 준비: 요청 · 직접 바꿈 · 퇴실 완료가 저장됨(아직 완료 도장 없음)', !!(pre.L1 && pre.L1.reply && !pre.L1.done && pre.L2.kindSet && pre.L2.kindSet.kind === '전체재실' && pre.O1.co && !pre.O1.cleaned), `L2 직접 바꿈 ${pre.L2 && pre.L2.kindSet && pre.L2.kindSet.kind}`);

  // ---------- 키핑 ----------
  const { page: hk, log: hkLog } = await open(b, { role: 'hk', time: DAY + 'T10:40:00+09:00', keep: ctx });
  await go(hk, 'svc'); await hk.waitForTimeout(600);
  // 1. 퇴실 객실: 시작 → 청소 끝 → 인스펙 완료
  const k0 = await chip(hk, O1);
  await press(hk, hkLog, `.srow [data-svc="start"][data-id="${O1}"]`);
  const c1 = await press(hk, hkLog, `.srow [data-svc="cleaned"][data-id="${O1}"]`);
  let d = await doc(hk, O1);
  rec('1-1 퇴실: [청소 끝] 한 번 → cleaned 도장에 종류 "객실청소" · 객실구분(업체 칸은 없음)', is(d && d.cleaned, '객실청소', TYPE[O1]) && !d.done && k0 === WORD['객실청소'], `화면 꼬리표 "${k0}" · 저장 ${snap(d && d.cleaned)}`);
  rec('1-2 [청소 끝]: 묻는 창 없음 · 입력 칸 늘지 않음(누름 수 그대로)', quiet(c1), JSON.stringify(c1));
  await hk.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  const c2 = await press(hk, hkLog, `.srow [data-svc="done"][data-id="${O1}"]`);
  d = await doc(hk, O1);
  rec('1-3 퇴실: [인스펙 완료] 한 번 → done 도장에도 같은 값 · 수건 수(small · large)와 작성자 칸은 그대로', is(d && d.done, '객실청소', TYPE[O1]) && typeof d.done.small === 'number' && typeof d.done.large === 'number' && !!d.done.at && 'by' in d.done && is(d.cleaned, '객실청소', TYPE[O1]), `done ${snap(d && d.done)} · small ${d && d.done && d.done.small} · large ${d && d.done && d.done.large}`);
  rec('1-4 [인스펙 완료]: 묻는 창 없음 · 입력 칸 늘지 않음', quiet(c2), JSON.stringify(c2));
  await press(hk, hkLog, `.srow [data-svc="start"][data-id="${O2}"]`);
  await hk.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  await press(hk, hkLog, `.srow [data-svc="done"][data-id="${O2}"]`);
  d = await doc(hk, O2);
  rec('1-5 퇴실: 청소 끝 없이 바로 완료 → done 도장에 남음(cleaned는 없음)', is(d && d.done, '객실청소', TYPE[O2]) && !d.cleaned, `done ${snap(d && d.done)} · cleaned ${d && d.cleaned ? '있음' : '없음'}`);

  // 2. 재실 객실
  const kL1 = await chip(hk, L1), kF = await chip(hk, F), kL2 = await chip(hk, L2);
  const c3 = await press(hk, hkLog, `.srow [data-svc="done"][data-id="${L1}"]`);
  d = await doc(hk, L1);
  rec('2-1 재실청소: [청소 완료] 한 번 → done 도장에 "재실청소" · 객실구분', is(d && d.done, '재실청소', TYPE[L1]) && kL1 === '재실청소' && quiet(c3), `화면 "${kL1}" · 저장 ${snap(d && d.done)}`);
  await press(hk, hkLog, `.srow [data-svc="done"][data-id="${F}"]`);
  d = await doc(hk, F);
  rec('2-2 전체재실: done 도장에 "전체재실" · 객실구분', is(d && d.done, '전체재실', TYPE[F]) && kF === '전체재실', `화면 "${kF}" · 저장 ${snap(d && d.done)}`);
  await press(hk, hkLog, `.srow [data-svc="done"][data-id="${L2}"]`);
  d = await doc(hk, L2);
  rec('2-3 프론트가 전체재실로 직접 바꾼 방: 그 순간 화면 값("전체재실")이 남음(예약표 값 재실청소가 아님)', is(d && d.done, '전체재실', TYPE[L2]) && kL2 === '전체재실', `화면 "${kL2}" · 저장 ${snap(d && d.done)}`);

  // 3. 풀림
  await hk.evaluate(() => document.querySelectorAll('#sv-stay details').forEach(e => { e.open = true; })); await hk.waitForTimeout(200);   // 접혀 있는 "완료" 묶음을 편다(기존 화면 그대로)
  const c4 = await press(hk, hkLog, `.srow [data-svc="undone"][data-id="${L1}"]`);
  d = await doc(hk, L1);
  rec('3-1 완료 취소 → done이 지워지면서 종류 · 객실구분도 같이 사라짐(문서 어디에도 남지 않음)', !!d && !d.done && !('kind' in d) && !('rtype' in d) && !/"rtype"/.test(JSON.stringify(Object.assign({}, d, { log: [] }))), `done ${d && d.done ? '남음' : '없음'} · ${JSON.stringify(c4)}`);
  // 취소한 사이 프론트가 전체재실로 바꿈 → 다시 완료하면 바뀐 값으로
  await sync(fo);
  await edit(L1);
  await fo.locator(`.sedit [data-svc="kindfull"][data-id="${L1}"]`).click(); await fo.waitForTimeout(600);
  await sync(hk);
  const kL1b = await chip(hk, L1);
  await press(hk, hkLog, `.srow [data-svc="done"][data-id="${L1}"]`);
  d = await doc(hk, L1);
  rec('3-2 다시 완료 → 그때 화면 값으로 다시 남음(취소 전 재실청소 → 지금 전체재실)', is(d && d.done, '전체재실', TYPE[L1]) && kL1b === '전체재실', `화면 "${kL1b}" · 저장 ${snap(d && d.done)}`);
  // 완료한 방(F)에 프론트가 요청을 다시 저장 → 2026-12-30 결정 618 = 가: 끝난 기록을 지우지 않고 묻는다. [취소] = 그대로, [다시 청소 요청] = 완료가 풀리고(다시 할 일) 앞 완료의 두 값은 was에 남음
  await sync(fo);
  const doneF = snap((await doc(fo, F)).done), ask = v => fo.evaluate(v => { const x = document.querySelector(`#warnDlg[open] [data-warn="${v}"]`); if (x) x.click(); return !!x; }, v);
  await req(F, '13:00', '15:00'); const q1 = await ask('0'); await fo.waitForTimeout(300); d = await doc(fo, F);
  rec('3-3 완료한 재실에 요청을 다시 저장 → 묻고 [취소] = 완료 · 두 값 그대로', q1 && !!d.done && snap(d.done) === doneF, `물음 ${q1} · ${snap(d.done)}`);
  await req(F, '13:00', '15:00'); const q2 = await ask('1'); await fo.waitForTimeout(500); d = await doc(fo, F); await sync(hk);
  rec('3-3 [다시 청소 요청] → 완료가 풀리고 앞 완료의 두 값은 옮겨 남음', q2 && !d.done && !!(d.was && d.was.done) && snap(d.was.done) === doneF, `물음 ${q2} · ${snap(d.was && d.was.done)}`);
  d = await doc(hk, O1);
  rec('3-4 다른 방의 완료 기록은 그대로', is(d && d.done, '객실청소', TYPE[O1]) && is(d.cleaned, '객실청소', TYPE[O1]), snap(d && d.done));

  // 4. 서버 규칙 흉내 · 화면 오류
  const viol = (await fo.evaluate(() => (window.__guardViol || []).slice())).concat(await hk.evaluate(() => (window.__guardViol || []).slice()));
  rec('4-1 서버 규칙 흉내(0018 · 0020 · 0021)에 걸린 저장 없음', viol.length === 0, viol.join(' | ') || '없음');
  const errs = foLog.concat(hkLog).filter(x => /pageerror/.test(x));
  rec('4-2 화면 오류 없음', errs.length === 0, errs.join(' | ') || '없음');
  const lg = await doc(hk, O1);
  rec('4-3 이력(log) 줄 글은 그대로(종류 · 객실구분을 이력에 복사하지 않음)', !!lg && Array.isArray(lg.log) && lg.log.every(e => !('kind' in e) && !('rtype' in e)) && lg.log.some(e => /청소 완료/.test(e.act)) && lg.log.some(e => /청소 끝/.test(e.act)), lg && lg.log.map(e => e.act).join(' > '));

  // 5. 값 다듬기
  const u = await hk.evaluate(() => { const f = window.OPS.Svc.doneSnap; return { none: f(), odd: f({ kind: '대청소', rtype: 'B-1', vendor: 'x' }), long: f({ kind: '재실청소', rtype: 'A'.repeat(40), vendor: 'B'.repeat(40) }), kinds: window.OPS.Svc.DONE_KINDS.join(',') }; });
  rec('5-1 값이 없으면 둘 다 "" · 모르는 종류는 "" (추측하지 않음) · 길이 제한(20자) · 업체를 넘겨도 칸을 만들지 않음', JSON.stringify(u.none) === '{"kind":"","rtype":""}' && u.odd.kind === '' && u.odd.rtype === 'B-1' && !('vendor' in u.odd) && u.long.rtype.length === 20 && !('vendor' in u.long) && u.kinds === '객실청소,전체재실,재실청소', JSON.stringify(u.odd) + ' · ' + u.kinds);

  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(bad ? `SOME FAIL (${bad}/${R.length})` : `ALL PASS (${R.length})`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(2); });
