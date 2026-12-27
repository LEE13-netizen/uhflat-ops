// 2026-12-18 결정 61(모든 버튼 되돌리기 — 추가만 되는 기록은 "취소 기록" + 화면 원래대로)
//   0039 audit_undo가 추가만 되는 모음(duty · handovers · handoffs · taskEvents · daySnap)을 되돌리면 "<id>__cancel"(cancelOf) 문서가 생긴다.
//   ① 근무 시작 → 취소 기록 → 화면이 다시 "근무 시작 전" ② 인수인계 · 전달 · 업무 이력 · 하루 기록도 취소된 줄을 읽지 않음(OPS.liveDocs)
//   ③ 취소 기록이 없을 때는 목록 그대로. 가짜 이름만
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
  await page.evaluate(() => { localStorage.setItem('opsFrameUi:dutyMe:FO', '가프론트'); });
  await page.reload(); await page.waitForTimeout(900);
  const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); }
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const state = () => page.evaluate(() => ({ bar: !!document.querySelector('.dutycell[data-ds="off"]'), txt: (document.querySelector('.dutycell[data-ds="off"]') || {}).innerText || '' }));
  const s0 = await state();
  rec('준비: 근무 시작 전 줄이 보임', s0.bar, JSON.stringify(s0));
  // ① 근무 시작(화면 단추)
  await page.evaluate(() => { const e = document.querySelector('.dutycell [data-duty="start"]'); if (e) e.click(); }); await page.waitForTimeout(800);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const s1 = await state();
  const startId = await page.evaluate(D => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}'); return Object.keys(o).find(k => o[k].type === 'start' && o[k].name === '가프론트' && o[k].date === D) || ''; }, D);
  rec('① [근무 시작] → 근무 중(근무 시작 전 줄 사라짐) · 기록 1개', !s1.bar && !!startId, `${JSON.stringify(s1)} · id ${startId}`);
  // 서버 audit_undo(C-record)가 만드는 문서와 같은 모양
  await page.evaluate(([id, D]) => { const g = window.__guardRole; window.__guardRole = 'MG'; return window.OPS.Store.set('duty', id + '__cancel', { cancelOf: id, cancelAudit: 1, at: Date.now(), date: D, dept: 'FO', propertyId: 'p1' }).finally(() => { window.__guardRole = g; }); }, [startId, D]);
  await page.waitForTimeout(900);
  const s2 = await state();
  rec('① 근무 시작을 되돌림(취소 기록) → 화면이 다시 "근무 시작 전"', s2.bar && /근무 전/.test(s2.txt), JSON.stringify(s2));
  // ② 다른 모음: 순수 함수
  const lv = await page.evaluate(() => { const f = window.OPS.liveDocs;
    const hv = f([{ id: 'h1', memo: 'a' }, { id: 'h2' }, { id: 'h1__cancel', cancelOf: 'h1' }]).map(x => x.id).join(',');
    const ev = f([{ id: 'e1', taskId: 't', action: '완료 보고' }, { id: 'e1__cancel', cancelOf: 'e1', taskId: 't' }]).length;
    const none = f([{ id: 'x1' }, { id: 'x2' }]).length, empty = f(null).length;
    return { hv, ev, none, empty }; });
  rec('② 인수인계 · 업무 이력: 취소된 줄과 취소 기록 둘 다 빠짐', lv.hv === 'h2' && lv.ev === 0, JSON.stringify(lv));
  rec('③ 취소 기록이 없으면 그대로 · 빈 값도 안전', lv.none === 2 && lv.empty === 0, JSON.stringify(lv));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', !bad.length, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const n = R.filter(x => !x).length; console.log(`\n${R.length - n}/${R.length} 통과`); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
