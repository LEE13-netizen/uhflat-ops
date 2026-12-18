// 2026-12-08 키핑 린넨 — 재고 화면 오늘 칸 "걷음" 합계 · 키핑 "다음 할 일"의 "린넨 사용량이 튄 날" 묶음(설계 docs/키핑-린넨세탁-고도화-설계.md 5-3 · 6-2) — DB 변경 없음
//   ① 튄 날이 있으면: 키핑(부서장 · 시험판 키핑) "다음 할 일"에 "린넨 사용량이 튄 날 n일" — 청소 할 일 뒤(맨 마지막 묶음) · [보기] = 재고 화면
//   ② 튄 날이 0일이면 묶음 · 줄 자체가 없음(빈 줄 금지)
//   ③ 키핑 일반 직원(계정 있음 · 부서장/책임 아님)에게는 안 보임 · 프론트에게도 안 보임
//   ④ 재고 화면 「린넨 기준표」 오늘 칸: 투입 옆에 걷음 합계 · 실 수 · 걷음 미입력
//   하루 마감 기록 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const day = i => { const t = new Date(Date.UTC(2026, 10, 10 + i)); return t.toISOString().slice(0, 10); };   // 11-10 ~
// 보통 날 12일(점유 객실당 2) + 마지막 날(12-01) 4 → 튐 1일. spike=false면 마지막 날도 보통
const snaps = spike => { const o = {}; for (let i = 0; i < 22; i++) { const big = spike && i === 21; const ln = big ? 80 : 40; o['snap__' + day(i)] = { id: 'snap__' + day(i), v: 1, kind: 'auto', date: day(i), at: Date.UTC(2026, 10, 11 + i), hk: { v: 1, occ: 40, sale: 50, ln: { large: ln, small: ln, bed: 10, rooms: 40, edit: 0 }, rc: { large: ln, small: ln, bed: 10, rooms: 40, edit: 0 }, none: 0 } }; } return o; };
// 2026-12-17 가짜 하루 마감 기록은 다시 열 때 앱보다 먼저 넣는다(addInitScript, 부를 때마다 한 번만). 떠 있는 화면에 직접 넣으면 그 화면의
//   "어제 마감 기록 자동 저장"(js/app.js snapTick)이 늦게 돌 때 이 기기 저장소의 메모리 사본(js/store.js cache)을 통째로 다시 써 넣은 자료를 지움(#514와 같은 원인)
const seedInit = (p, k, v) => { const t = 's' + Math.random().toString(36).slice(2); return p.addInitScript(([k, v, t]) => { if (sessionStorage.getItem('__seed_' + t)) return; sessionStorage.setItem('__seed_' + t, '1'); localStorage.setItem(k, v); }, [k, JSON.stringify(v), t]); };
const seedSnaps = (page, spike) => page.evaluate(s => { localStorage.setItem('opsFrame:v1:daySnap', JSON.stringify(s)); }, snaps(spike));
const nextTxt = page => page.evaluate(() => { const c = document.querySelector('.nextc'); if (!c) return null; c.querySelectorAll('details').forEach(d => { d.open = true; }); return c.innerText.replace(/\s+/g, ' ').trim(); });
(async () => {
  const b = await chromium.launch();
  // ① 키핑(시험판, 계정 없음 = 부서장 권한) + 튄 날 1일
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  // 첫 화면에서 앱이 "어제(12-01) 마감 기록"을 저절로 저장한다(snapTick). 휴대폰 저장 방식은 저장 때 앱 메모리의 모음 전체를 다시 쓰므로,
  //   그 저장이 아래 시험 기록 넣기보다 늦게 끝나면 넣은 22일치가 지워진다(바쁜 전체 실행에서만 실패하던 원인). 자동 저장이 끝난 뒤에 넣는다
  await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('opsFrame:v1:daySnap') || '{}')['snap__2026-12-01'], null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(200);
  await seedSnaps(page, true); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  // 청소 할 일 하나(재실 요청) — "튄 날"이 그 뒤에 오는지 보려고
  const S1 = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => k.startsWith('main-') && r[k].stay === '연박').sort()[0]; }, D);
  await page.evaluate(async ([D, id]) => { window.__guardRole = 'FO'; await window.OPS.Svc.request(D, id, null, { role: 'FO', name: '이프론', uid: 'u-f' }, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }); window.__guardRole = ''; }, [D, S1]);
  await page.waitForTimeout(700);
  let t = await nextTxt(page);
  const order = t ? [t.indexOf('이어서 할'), t.indexOf('린넨 사용량이 튄 날')] : [];
  rec('① 키핑: "다음 할 일"에 "린넨 사용량이 튄 날 1일" · 청소 할 일(맨 앞) 뒤', t && /린넨 사용량이 튄 날/.test(t) && /1일/.test(t) && t.indexOf('재실 청소') >= 0 && t.indexOf('재실 청소') < order[1], (t || '없음').slice(-200));
  const go1 = await page.evaluate(() => { const bt = [...document.querySelectorAll('.nextc [data-tab="desk"]')]; return bt.length; });
  rec('① [보기] = 재고 화면으로 가는 단추', go1 >= 1, go1);
  // ④ 재고 화면 오늘 칸 — 오늘 청소 기록 2건(걷음 있음 1 · 걷음 없음 1)을 넣는다
  await page.evaluate(D => { const k = 'opsFrame:v1:roomSvc', L = JSON.parse(localStorage.getItem(k) || '{}');
    L[D + '__main-1002'] = { id: D + '__main-1002', date: D, roomId: 'main-1002', done: { at: 1, by: 'x', role: 'HK', large: 2, small: 2, bed: 0, ln: 'std', rc: { large: 3, small: 2, bed: 0, m: 'edit' } } };
    L[D + '__main-1004'] = { id: D + '__main-1004', date: D, roomId: 'main-1004', done: { at: 1, by: 'x', role: 'HK', large: 2, small: 2, bed: 1, ln: 'std' } };
    localStorage.setItem(k, JSON.stringify(L)); }, D);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'desk'); await page.waitForTimeout(600);
  const tot = await page.evaluate(() => { const e = document.querySelector('#stockCard .lntot'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
  rec('④ 재고 화면 오늘 칸(예전 3품목 도장): 투입 옆에 "걷음 바스 3 · 페이스 2 · 1실 (고침 1실) · 걷음 미입력 1실" · 예전 침구 세트는 따로 이름', /걷음 바스 3 · 페이스 2 · 1실 \(고침 1실\) · 걷음 미입력 1실/.test(tot) && /침구 세트\(예전\) 1/.test(tot), tot);
  // ② 튄 날 0일 → 줄 없음
  await seedSnaps(page, false); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'svc').catch(() => {}); await page.waitForTimeout(300);
  const home = await page.evaluate(() => { const h = document.querySelector('[data-tab].on, [data-tab][aria-current]'); return h ? h.dataset.tab : ''; });
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  t = await nextTxt(page);
  rec('② 튄 날 0일 → "린넨 사용량이 튄 날" 묶음 · 줄 자체가 없음', !/린넨 사용량이 튄 날/.test(t || ''), (t || '다음 할 일 없음').slice(-120) + ' / ' + home);

  // ③ 키핑 일반 계정(부서장 · 책임 아님) · 프론트 → 안 보임
  await seedSnaps(page, true);
  await page.evaluate(() => { window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], uid: 'u-x', name: '키핑일반', title: '하우스맨', lock() {} }; });
  await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; });
  await page.waitForTimeout(700);
  t = await nextTxt(page);
  const st = await page.evaluate(() => (JSON.parse(localStorage.getItem('opsFrame:v1:daySnap') || '{}')['snap__2026-12-01'] || {}).hk.ln.large);
  rec('③ 키핑 일반 계정: 튄 날이 있어도 묶음이 안 보임', !/린넨 사용량이 튄 날/.test(t || ''), `${(t || '다음 할 일 없음').slice(-100)} / 시험 자료 ${st}`);
  const fo = await open(b, { role: 'fo', time: D + 'T13:00:00+09:00' });
  await seedInit(fo.page, 'opsFrame:v1:daySnap', snaps(true)); await fo.page.reload(); await fo.page.waitForTimeout(900); await closeDlg(fo.page);
  t = await nextTxt(fo.page);
  rec('③ 프론트: 안 보임', !/린넨 사용량이 튄 날/.test(t || ''), (t || '없음').slice(-100));

  const E = errs(log).concat(errs(fo.log));
  rec('⑤ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
