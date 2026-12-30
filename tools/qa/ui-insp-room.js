// 2026-12-21 시험 운영 리허설 R5(기록 누락, docs/시험운영-따라가기-결과-20261221.md 7-3):
//   하우스맨 · 키핑 부서장이 객실 창(또는 다른 목록)의 [인스펙 완료 → 입실 가능]을 눌러도 「인스펙 대기」 카드의 [체크 보기 · 인스펙 ▶]와 같은 길을 가야 한다
//   = 룸메이드 체크 목록 창 → [✔ 인스펙 완료 · 입실 가능] → 인스펙 기록(insp) + 입실 가능(done). 예전에는 done만 저장되고 insp가 없었다(결정 217 · 223)
//   ① 객실 창 경로 ② 청소 표 · 목록의 같은 단추(창 밖) 경로 ③ 룸메이드 체크가 없는 퇴실 방은 예전 그대로(바로 입실 가능)
//   시험 자료 · 항목은 지어낸 값("가짜 …"). 로컬 저장 + 서버 규칙 흉내(guard-shim)
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const CFG = { id: 'insp', on: true, since: D, days: 7, v: 1, zones: [{ id: 'za', name: '가짜 구역' }], items: [{ id: 'ia', z: 'za', t: '가짜 항목 하나', to: 'hk' }, { id: 'ib', z: 'za', t: '가짜 항목 둘', to: 'note' }] };

(async () => {
  const b = await chromium.launch();
  const { page: P, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await P.evaluate(c => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); L.insp = c; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(L)); localStorage.removeItem('opsFrameUi:fieldSimpleTest'); }, CFG);
  const mo = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')); }, D);
  const [O1, O2, O3] = mo;
  rec('⓪ 시험 자료: 본관 퇴실 3', !!(O1 && O2 && O3), mo.slice(0, 3).join(','));
  // 룸메이드가 청소하며 체크(inspM)까지 = 「인스펙 대기」 (O1 · O2). O3은 청소 끝만(체크 없음)
  await P.evaluate(async ([D, L, L3]) => {
    const S = window.OPS.Svc, St = window.OPS.Store, room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
    const fo = { role: 'FO', name: '이프론', uid: 'u-f' }, hk = { role: 'HK', name: '오메이드', uid: 'u-m' };
    const run = async (who, id, fn) => { window.__guardRole = who.role; const cur = (await St.get('roomSvc', D + '__' + id)) || null; await fn(cur, who); };
    for (const id of L.concat([L3])) {
      await run(fo, id, (c, w) => S.checkout(D, id, c, w, room(id)));
      await run(hk, id, (c, w) => S.start(D, id, c, w));
      await run(hk, id, (c, w) => S.cleaned(D, id, c, w, null));
      if (id !== L3) await run(hk, id, (c, w) => S.inspM(D, id, c, w, { kind: 'out', v: 1, t0: Date.now() - 600000, ok: ['ia'], bad: [{ i: 'ib', to: 'note', note: '가짜 메모' }] }));
    }
    window.__guardRole = '';
  }, [D, [O1, O2], O3]);
  await P.reload(); await P.waitForTimeout(900);
  const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); }
  await closeDlg(P);
  await P.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능] 경고를 지나게
  await P.evaluate(() => { const x = document.querySelector('[data-workb="main"], [data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await P.waitForTimeout(600); await closeDlg(P);
  await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(800);
  rec('⓪-2 「인스펙 대기 2실」 카드가 보임(하우스맨 · 부서장 전체 화면)', /인스펙 대기 2 ?실/.test(await P.evaluate(() => ((document.getElementById('inspWait') || {}).innerText || '').replace(/\s+/g, ' '))), '');

  // ① 객실 창의 [인스펙 완료 → 입실 가능]
  await P.evaluate(id => { window.__openRoom = id; }, O1);
  const opened = await P.evaluate(id => { const e = document.querySelector(`[data-room="${id}"]`); if (e) { e.click(); return true; } return false; }, O1);
  await P.waitForTimeout(500);
  const rd = await P.evaluate(() => { const d = document.getElementById('dlg'), b = d.querySelector('[data-svc="done"]'); return { open: d.open, btn: b ? b.textContent.trim() : '' }; });
  rec('①-1 객실 창이 열리고 [인스펙 완료 → 입실 가능]이 있음', opened && rd.open && /인스펙 완료 → 입실 가능/.test(rd.btn), JSON.stringify(rd));
  await P.locator('#dlg [data-svc="done"]').first().click(); await P.waitForTimeout(600);
  let fd = await P.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, h: (d.querySelector('h3') || {}).textContent || '', ok: !!d.querySelector('[data-inspfinok]'), t: d.innerText.replace(/\s+/g, ' ') }; });
  let d1 = await svcDoc(P, O1);
  rec('①-2 누르면 바로 저장하지 않고 룸메이드 체크 목록 창(「인스펙 — 룸메이드 체크」 · [✔ 인스펙 완료 · 입실 가능])', fd.open && /인스펙 — 룸메이드 체크/.test(fd.h) && fd.ok && d1 && !d1.done && !d1.insp, `${fd.h} · done=${!!(d1 && d1.done)}`);
  await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(1000);
  d1 = await svcDoc(P, O1);
  rec('①-3 [✔ 인스펙 완료 · 입실 가능] → 인스펙 기록(insp = 룸메이드 체크 2항목 · 문제 1) + 입실 가능(done) 둘 다', d1 && d1.insp && d1.insp.n === 2 && d1.insp.bad.length === 1 && d1.done && d1.log.some(l => /인스펙 완료\(룸메이드 체크 확인\)/.test(l.act)), d1 && d1.log.slice(0, 3).map(l => l.act).join(' / '));
  rec('①-4 누른 사람 = 하우스맨 · 부서장 쪽(룸메이드 아님)', d1 && d1.insp && d1.insp.uid !== 'u-m' && d1.done && d1.done.uid !== 'u-m', d1 && d1.insp && d1.insp.by);

  // ② 창 밖(청소 표 · 이어서 할 청소)의 같은 단추
  await closeDlg(P); await P.waitForTimeout(200);
  const outBtn = await P.evaluate(id => { const e = [...document.querySelectorAll(`[data-svc="done"][data-id="${id}"]`)].find(x => !x.closest('#dlg') && x.getBoundingClientRect().width > 0); if (e) { e.click(); return e.textContent.trim(); } return ''; }, O2);
  await P.waitForTimeout(600);
  fd = await P.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, h: (d.querySelector('h3') || {}).textContent || '' }; });
  let d2 = await svcDoc(P, O2);
  rec('②-1 목록의 같은 단추도 체크 목록 창으로(바로 입실 가능 저장 안 함)', !!outBtn && fd.open && /인스펙 — 룸메이드 체크/.test(fd.h) && d2 && !d2.done, `${outBtn} · ${fd.h}`);
  await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(1000);
  d2 = await svcDoc(P, O2);
  rec('②-2 → insp + done', d2 && d2.insp && d2.done, d2 && d2.log.slice(0, 2).map(l => l.act).join(' / '));

  // ③ 룸메이드 체크가 없는 방은 예전 그대로
  await closeDlg(P);
  await P.evaluate(id => { const e = document.querySelector(`[data-room="${id}"]`); if (e) e.click(); }, O3); await P.waitForTimeout(500);
  await P.locator('#dlg [data-svc="done"]').first().click(); await P.waitForTimeout(900);
  const d3 = await svcDoc(P, O3);
  rec('③ 체크 없는 퇴실 방: 객실 창 [인스펙 완료 → 입실 가능] = 예전 그대로 입실 가능 저장', d3 && d3.done && !d3.insp, d3 && d3.log[0].act);
  rec('화면 오류 0', !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `ui-insp-room: 실패 ${f}/${R.length}` : `ui-insp-room: 통과 ${R.length}/${R.length}`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
