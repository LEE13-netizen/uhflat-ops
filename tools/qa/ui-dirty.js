// 2026-12-08 [더티룸] 표시(대표 결정 43 · 49 = 가 + "신관도 더티룸" → 본관 · 신관, docs/키핑정산-더티룸-설계.md 1-3) — DB 변경 없음
// 2026-12-14 대표 결정 231(①가 · ②가 · ③가): 재실(연박) [더티룸]은 없애고, 퇴실 정비에서 메이드가 [청소 완료](청소 끝) 때 체크한다
//   저장 = 청소 끝 도장 cleaned.dirty === true(정산 settle/clean-calc.js가 done.dirty · cleaned.dirty 둘 다 읽음). 더티룸일 때만 1번 더 누름, 다시 누르면 꺼짐
//   ① 전체 화면: 청소 중인 퇴실 줄에 [더티룸] · 재실 줄 · 아직 시작 안 한 퇴실 줄에는 없음
//   ② [더티룸] → 켜짐(aria-pressed) · 아직 저장 안 함 → [청소 끝 → 인스펙 대기] → cleaned.dirty = true · 이력 "청소 끝·인스펙 대기 · 더티룸"
//   ③ 켰다가 다시 누르면 꺼짐 → 청소 끝 해도 dirty 칸 없음
//   ④ 청소 끝 뒤에 고치기(키핑 시험판 = 고칠 수 있음): 켜기 → cleaned.dirty = true, 끄기 → 칸 없어짐, 청소 끝 시각 그대로 · 이력 두 줄
//   ⑤ 룸메이드 단순 화면(휴대폰): 청소 중 퇴실 카드에 [더티룸](44px 이상) → 켜고 [✔ 끝] → cleaned.dirty 저장 · 일반 직원은 끝낸 방 표시를 못 고침 · 재실 카드에는 없음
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
const logOf = d => (d && d.log || []).map(x => x.what || x.t || x.text || JSON.stringify(x)).join(' | ');
const REQ = { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' };
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
  const mo = info.out.filter(x => x.startsWith('main-')), [O1, O2, O3, O4] = mo.concat(info.out.filter(x => !x.startsWith('main-'))), S1 = info.stay.find(x => x.startsWith('main-'));
  rec('⓪ 시험 자료: 퇴실 4 · 재실 1', !!(O1 && O2 && O3 && O4 && S1), [O1, O2, O3, O4, S1].join(','));
  await prep(page, [['FO', 'request', S1, REQ], ['FO', 'checkout', O1], ['HK', 'start', O1], ['FO', 'checkout', O2], ['HK', 'start', O2], ['FO', 'checkout', O3], ['HK', 'start', O3], ['FO', 'checkout', O4]]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'svc'); await page.waitForTimeout(700);

  // ①
  const b1 = await btnOf(page, O1), bs = await btnOf(page, S1), b4 = await btnOf(page, O4);
  rec('① 청소 중인 퇴실 줄에 [더티룸](꺼짐) · 재실 줄 · 시작 전 퇴실 줄에는 없음(결정 231 ①)', b1 && b1.on === 'false' && b1.t === '더티룸' && !bs && !b4, JSON.stringify({ b1, bs, b4 }));

  // ②
  await page.locator(`[data-hkdirty="${O1}"]`).click(); await page.waitForTimeout(400);
  const b2 = await btnOf(page, O1); let d = await svcDoc(page, O1);
  rec('②-1 [더티룸] 1번 → 켜짐("✓ 더티룸") · 아직 저장 안 함(청소 끝과 함께 저장)', b2 && b2.on === 'true' && /✓ 더티룸/.test(b2.t) && !(d && d.cleaned), JSON.stringify(b2));
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O1}"]`).click(); await page.waitForTimeout(600); await closeDlg(page);
  d = await svcDoc(page, O1);
  rec('②-2 [청소 끝 → 인스펙 대기] → cleaned.dirty === true · 이력 "청소 끝·인스펙 대기 · 더티룸" · 완료 도장은 아직 없음', d && d.cleaned && d.cleaned.dirty === true && !d.done && /청소 끝·인스펙 대기 · 더티룸/.test(logOf(d)), `${JSON.stringify(d && d.cleaned)} / ${logOf(d).slice(0, 120)}`);

  // ③
  await page.locator(`[data-hkdirty="${O2}"]`).click(); await page.waitForTimeout(300);
  await page.locator(`[data-hkdirty="${O2}"]`).click(); await page.waitForTimeout(300);
  const b3 = await btnOf(page, O2);
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O2}"]`).click(); await page.waitForTimeout(600); await closeDlg(page);
  d = await svcDoc(page, O2);
  rec('③ 켰다가 다시 누르면 꺼짐 → 청소 끝 해도 dirty 칸 없음', b3 && b3.on === 'false' && d && d.cleaned && !('dirty' in d.cleaned), JSON.stringify(d && d.cleaned).slice(0, 160));

  // ④ 청소 끝 뒤에 고치기
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O3}"]`).click(); await page.waitForTimeout(600); await closeDlg(page);
  const d0 = await svcDoc(page, O3);
  const fix = page.locator(`.srow [data-hkdirty="${O3}"]`);
  const hasFix = await fix.count();
  if (hasFix) { await fix.first().click(); await page.waitForTimeout(600); }
  const d1 = await svcDoc(page, O3);
  rec('④-1 청소 끝 뒤 줄의 [더티룸] → cleaned.dirty = true · 청소 끝 시각 · 나머지 칸 그대로', hasFix && d1.cleaned.dirty === true && d1.cleaned.at === d0.cleaned.at && d1.cleaned.kind === d0.cleaned.kind, `${hasFix} ${JSON.stringify(d1 && d1.cleaned).slice(0, 160)}`);
  if (hasFix) { await page.locator(`.srow [data-hkdirty="${O3}"]`).first().click(); await page.waitForTimeout(600); }
  const d2 = await svcDoc(page, O3), lg2 = logOf(d2);
  rec('④-2 다시 누르면 취소 → dirty 칸 없어짐 · 이력 "더티룸 표시" · "더티룸 표시 취소"', d2 && d2.cleaned && !('dirty' in d2.cleaned) && /더티룸 표시 취소/.test(lg2) && /더티룸 표시(?! 취소)/.test(lg2), lg2.slice(0, 200));
  // ④-3 순수 계산: 예전 재실 기록(done.dirty)도 더티룸으로 읽음
  const legacy = await page.evaluate(() => { const H = window.OPS.HkLinen; return H.isDirty({ done: { dirty: true } }) && H.isDirty({ cleaned: { dirty: true } }) && !H.isDirty({ cleaned: {} }); });
  rec('④-3 더티룸 판정 = 완료 도장(예전 재실 기록) 또는 청소 끝 도장', legacy, '');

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
  await prep(p2, [['FO', 'request', S1, REQ], ['HK', 'setAsg', S1, '박하나', 'u-c'], ['FO', 'checkout', O4], ['HK', 'setAsg', O4, '박하나', 'u-c'], ['HK', 'start', O4]]);   // 휴대폰은 새 브라우저 환경이라 처음부터
  await p2.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; });
  await p2.waitForTimeout(600); await closeDlg(p2);
  const st0 = p2.locator('#fsView .fsduty [data-duty="start"]');
  if (await st0.count()) { await st0.first().click(); await p2.waitForTimeout(800); await closeDlg(p2); }
  const fb = await p2.evaluate(([o, s]) => { const r = document.querySelector(`[data-fsrow="${o}"]`), b = r && r.querySelector('[data-hkdirty]'), rs = document.querySelector(`[data-fsrow="${s}"]`); return { fs: document.body.classList.contains('fsimple'), row: !!r, b: b ? Math.round(b.getBoundingClientRect().height) : 0, stay: !!rs, stayBtn: !!(rs && rs.querySelector('[data-hkdirty]')), over: document.documentElement.scrollWidth - innerWidth }; }, [O4, S1]);
  rec('⑤-1 단순 화면(휴대폰): 청소 중 퇴실 카드에 [더티룸](44px 이상) · 재실 카드에는 없음 · 가로 넘침 없음', fb.fs && fb.row && fb.b >= 44 && !fb.stayBtn && fb.over <= 1, JSON.stringify(fb));
  if (fb.row) {
    await p2.locator(`[data-fsrow="${O4}"] [data-hkdirty]`).click(); await p2.waitForTimeout(400);
    await p2.locator(`[data-fsrow="${O4}"] [data-svc="cleaned"]`).click(); await p2.waitForTimeout(900); await closeDlg(p2);
  }
  d = await svcDoc(p2, O4);
  rec('⑤-2 [더티룸] → [✔ 끝] → cleaned.dirty === true(누름 +1은 더티룸일 때만)', d && d.cleaned && d.cleaned.dirty === true, JSON.stringify(d && d.cleaned).slice(0, 160));
  await p2.evaluate(id => { const b = document.createElement('button'); b.dataset.hkdirty = id; document.body.appendChild(b); b.click(); }, O4); await p2.waitForTimeout(500);
  d = await svcDoc(p2, O4);
  rec('⑤-3 일반 직원은 청소 끝낸 방의 더티룸 표시를 못 고침(그대로 true)', d && d.cleaned && d.cleaned.dirty === true, JSON.stringify(d && d.cleaned && d.cleaned.dirty));

  const E = errs(log).concat(errs(m.log));
  rec('⑥ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
