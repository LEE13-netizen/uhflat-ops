// 2026-12-08 [더티룸] 표시(대표 결정 43 · 49 = 가 + "신관도 더티룸" → 본관 · 신관, docs/키핑정산-더티룸-설계.md 1-3) — DB 변경 없음
//   저장 = 완료 도장 done.dirty === true(정산 #167이 이 키를 읽음). 재실 방만. 더티룸일 때만 1번 더 누름, 다시 누르면 꺼짐
//   ① 전체 화면: 재실 줄에 [더티룸] · 퇴실 줄에는 없음
//   ② [더티룸] → 켜짐(aria-pressed) · 아직 저장 안 함 → [청소 완료] → done.dirty = true · 이력 "청소 완료 · 더티룸"
//   ③ 켰다가 다시 누르면 꺼짐 → 완료해도 dirty 칸 없음
//   ④ 완료된 줄에서 고치기(키핑 시험판 = 고칠 수 있음): 켜기 → done.dirty = true, 끄기 → 칸 없어짐, 완료 시각 · 린넨 도장은 그대로 · 이력 두 줄
//   ⑤ 룸메이드 단순 화면(휴대폰): 재실 카드에 [더티룸](44px 이상) → 켜고 [청소 완료] → dirty 저장 · 일반 직원은 완료된 방 표시를 못 고침(서버 아닌 화면 규칙)
//   ⑥ 신관 재실 방에도 [더티룸]
//   시험 자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); else if (fn === 'request') await S.request(D, id, cur, w, a[0]); else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
const btnOf = (page, id) => page.evaluate(id => { const b = document.querySelector(`[data-hkdirty="${id}"]`); return b ? { on: b.getAttribute('aria-pressed'), t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) } : null; }, id);
const REQ = { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' };
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), [S1, S2, S3, S4] = ms, O1 = info.out.find(x => x.startsWith('main-')), A1 = info.stay.find(x => x.startsWith('annex-'));
  rec('⓪ 시험 자료: 본관 재실 4 · 본관 퇴실 1 · 신관 재실 1', !!(S1 && S2 && S3 && S4 && O1 && A1), [S1, S2, S3, S4, O1, A1].join(','));
  await prep(page, [['FO', 'request', S1, REQ], ['FO', 'request', S2, REQ], ['FO', 'request', S3, REQ], ['FO', 'request', S4, REQ], ['FO', 'request', A1, REQ], ['FO', 'checkout', O1], ['HK', 'start', O1]]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'svc'); await page.waitForTimeout(700);

  // ①
  const b1 = await btnOf(page, S1), bo = await btnOf(page, O1);
  rec('① 재실 줄에 [더티룸](꺼짐) · 퇴실 줄에는 없음', b1 && b1.on === 'false' && b1.t === '더티룸' && !bo, JSON.stringify({ b1, bo }));

  // ②
  await page.locator(`[data-hkdirty="${S1}"]`).click(); await page.waitForTimeout(400);
  const b2 = await btnOf(page, S1); let d = await svcDoc(page, S1);
  rec('②-1 [더티룸] 1번 → 켜짐("✓ 더티룸") · 아직 저장 안 함(완료와 함께 저장)', b2 && b2.on === 'true' && /✓ 더티룸/.test(b2.t) && !(d && d.done), JSON.stringify(b2));
  await page.locator(`.srow [data-svc="done"][data-id="${S1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, S1);
  const lg = (d && d.log || []).map(x => x.what || x.t || x.text || JSON.stringify(x)).join(' | ');
  rec('②-2 [청소 완료] → done.dirty === true · 이력에 "청소 완료 · 더티룸"', d && d.done && d.done.dirty === true && /청소 완료 · 더티룸/.test(lg), `${JSON.stringify(d && d.done)} / ${lg.slice(0, 120)}`);

  // ③
  await page.locator(`[data-hkdirty="${S2}"]`).click(); await page.waitForTimeout(300);
  await page.locator(`[data-hkdirty="${S2}"]`).click(); await page.waitForTimeout(300);
  const b3 = await btnOf(page, S2);
  await page.locator(`.srow [data-svc="done"][data-id="${S2}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, S2);
  rec('③ 켰다가 다시 누르면 꺼짐 → 완료해도 dirty 칸 없음', b3 && b3.on === 'false' && d && d.done && !('dirty' in d.done), JSON.stringify(d && d.done).slice(0, 160));

  // ④ 완료된 줄에서 고치기
  const before = await svcDoc(page, S3);
  await page.locator(`.srow [data-svc="done"][data-id="${S3}"]`).click(); await page.waitForTimeout(600);
  const d0 = await svcDoc(page, S3);
  const openDone = () => page.evaluate(id => { const b = document.querySelector(`.donerow [data-hkdirty="${id}"]`); let e = b; while (e) { if (e.tagName === 'DETAILS') e.open = true; e = e.parentElement; } }, S3);   // 완료 목록은 접혀 있다
  await openDone(); await page.waitForTimeout(200);
  const fix = page.locator(`.donerow [data-hkdirty="${S3}"]`);
  const hasFix = await fix.count();
  if (hasFix) { await fix.click(); await page.waitForTimeout(600); }
  const d1 = await svcDoc(page, S3);
  rec('④-1 완료된 줄의 [더티룸] → done.dirty = true · 완료 시각 · 나머지 도장 칸 그대로', !before || !before.done ? (hasFix && d1.done.dirty === true && d1.done.at === d0.done.at && d1.done.kind === d0.done.kind) : false, `${hasFix} ${JSON.stringify(d1 && d1.done).slice(0, 160)}`);
  if (hasFix) { await openDone(); await page.waitForTimeout(200); await page.locator(`.donerow [data-hkdirty="${S3}"]`).click(); await page.waitForTimeout(600); }
  const d2 = await svcDoc(page, S3), lg2 = (d2 && d2.log || []).map(x => x.what || x.t || x.text || JSON.stringify(x)).join(' | ');
  rec('④-2 다시 누르면 취소 → dirty 칸 없어짐 · 이력 "더티룸 표시" · "더티룸 표시 취소"', d2 && d2.done && !('dirty' in d2.done) && /더티룸 표시 취소/.test(lg2) && /더티룸 표시(?! 취소)/.test(lg2), lg2.slice(0, 200));

  // ⑥ 신관
  const pa = await page.evaluate(() => { const s = document.getElementById('svcB') || document.querySelector('[data-svcb="annex"],[data-rb="annex"]'); return !!s; });
  const a1 = await page.evaluate(id => { window.__ob = window.OPS.HkLinen.dirtyBtn(id, false); return /data-hkdirty/.test(window.__ob); }, A1);
  rec('⑥ 신관 재실 방에도 같은 단추(동 구분 없음 — 재실이면 보임)', a1, `${pa}`);

  // ⑤ 룸메이드 단순 화면
  const m = await open(b, { role: 'hk', mobile: true, time: D + 'T13:00:00+09:00' });
  const p2 = m.page;
  await p2.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); });
  await p2.evaluate(() => {
    const roster = [{ user_id: 'u-c', name: '박하나', active: true, departments: { code: 'HK' } }];
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], uid: 'u-c', name: '박하나', title: '룸메이드', lock() {} };
    const n = document.getElementById('myName'); if (n) n.value = '박하나';
  });
  await prep(p2, [['FO', 'request', S4, REQ], ['HK', 'setAsg', S4, '박하나', 'u-c']]);   // 휴대폰은 새 브라우저 환경이라 요청부터 다시
  await p2.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; });
  await p2.waitForTimeout(600); await closeDlg(p2);
  const st0 = p2.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]');
  if (await st0.count()) { await st0.click(); await p2.waitForTimeout(800); await closeDlg(p2); }
  const fb = await p2.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`), b = r && r.querySelector('[data-hkdirty]'); return { fs: document.body.classList.contains('fsimple'), row: !!r, b: b ? Math.round(b.getBoundingClientRect().height) : 0, over: document.documentElement.scrollWidth - innerWidth }; }, S4);
  rec('⑤-1 단순 화면(휴대폰): 내 재실 카드에 [더티룸](44px 이상) · 가로 넘침 없음', fb.fs && fb.row && fb.b >= 44 && fb.over <= 1, JSON.stringify(fb));
  if (fb.row) {
    await p2.locator(`[data-fsrow="${S4}"] [data-hkdirty]`).click(); await p2.waitForTimeout(400);
    await p2.locator(`[data-fsrow="${S4}"] [data-svc="done"]`).click(); await p2.waitForTimeout(900); await closeDlg(p2);
  }
  d = await svcDoc(p2, S4);
  rec('⑤-2 [더티룸] → [청소 완료] → done.dirty === true(누름 +1은 더티룸일 때만)', d && d.done && d.done.dirty === true, JSON.stringify(d && d.done).slice(0, 160));
  await p2.evaluate(id => { const b = document.createElement('button'); b.dataset.hkdirty = id; document.body.appendChild(b); b.click(); }, S4); await p2.waitForTimeout(500);
  d = await svcDoc(p2, S4);
  rec('⑤-3 일반 직원은 완료한 방의 더티룸 표시를 못 고침(그대로 true)', d && d.done && d.done.dirty === true, JSON.stringify(d && d.done && d.done.dirty));

  const E = errs(log).concat(errs(m.log));
  rec('⑦ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
