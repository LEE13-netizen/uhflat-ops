// 시험 자료에 하루도 없던 네 가지 방(결정 621 — gen-stays.py · seed.py. 퇴실만 · 공실은 모든 화면 시험이 함께 쓰고, 어제 못 끝낸 방은 open({ left: true })일 때만): 퇴실만 · 공실 · 어제 못 끝낸 방(오늘 공실 / 오늘 입실). 가짜 자료, 시계 12/2 14:00
//   ① 배치도 상태(정비 필요 / 입실 가능)  ② 「청소 · 재실」 표에 있어야 할 방만 · 「오늘 입실 없음」  ③ 어제 못 끝낸 방의 [입실]은 한 번 묻고, 묻는 동안 저장하지 않음
const { open, chromium, go } = require('./ui-common.js'); const D = '2026-12-02', R = [];
const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : typeof n === 'string' ? n : JSON.stringify(n)).replace(/\s+/g, ' ').slice(0, 400)}`); };
const OUT = ['main-1511', 'annex-1409'], EMPTY = ['main-1513', 'annex-1410'], LEFT = ['main-1609', 'annex-1411'], IN = 'main-1610';
(async () => { const b = await chromium.launch(); const { page: P, log } = await open(b, { role: 'fo', time: D + 'T14:00:00+09:00', left: true });
  await go(P, 'board'); await P.waitForTimeout(700);
  const A = await P.evaluate(ids => Object.fromEntries(ids.map(i => { const e = document.querySelector(`.rt[data-room="${i}"]`); return [i, e ? (e.getAttribute('aria-label') || '') + ' | ' + e.innerText.replace(/\s+/g, ' ') : '(칸 없음)']; })), [...OUT, ...EMPTY, ...LEFT, IN]);
  const dirty = i => /정비 필요/.test(A[i]) && !/입실 가능/.test(A[i]);
  rec('① 퇴실만 있는 방 = 퇴실 · 정비 필요 · 들어올 예약 없음', OUT.every(i => /호, 퇴실 /.test(A[i]) && dirty(i) && /들어올 예약 없음/.test(A[i])), OUT.map(i => A[i]));
  rec('① 며칠 전에 비운 공실 = 입실 가능(할 일 없음)', EMPTY.every(i => /호, 공실 · 입실 가능/.test(A[i]) && !/정비 필요|미완료/.test(A[i])), EMPTY.map(i => A[i]));
  rec('① 어제 청소를 못 끝낸 공실 = 정비 필요 · 「어제 미완료」', LEFT.every(i => /호, 공실 /.test(A[i]) && dirty(i) && /어제 미완료/.test(A[i])), LEFT.map(i => A[i]));
  rec('① 어제 못 끝낸 방에 오늘 손님이 들어옴 = 입실 대기 · 정비 필요', /입실 대기/.test(A[IN]) && dirty(IN) && /어제 미완료/.test(A[IN]), A[IN]);
  await P.evaluate(i => document.querySelector(`.rt[data-room="${i}"]`).click(), IN); await P.waitForTimeout(500);
  const has = await P.evaluate(() => { const x = [...document.querySelectorAll('#dlg button')].find(x => x.innerText.trim() === '입실'); if (x) x.click(); return !!x; }); await P.waitForTimeout(500);
  const w = await P.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : ''; });
  const saved = await P.evaluate(k => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[k]) || {}).ci || null, D + '__' + IN);
  rec('③ 어제 못 끝낸 방의 [입실] = 먼저 묻고 아직 저장하지 않음', has && /청소 중|정비/.test(w) && !saved, w || '(묻지 않음)');
  await P.evaluate(() => { const w = document.getElementById('warnDlg'); if (w && w.open) w.querySelector('[data-warn="0"]').click(); const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await go(P, 'svc'); await P.waitForTimeout(700);
  const T = await P.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ctCard tbody[data-ctroom]')].map(e => [e.dataset.ctroom, e.innerText.replace(/\s+/g, ' ')])));
  rec('② 청소표: 퇴실만 있는 방이 있음 · 「오늘 입실 없음」', /퇴실 청소/.test(T['main-1511'] || '') && /오늘 입실 없음/.test(T['main-1511'] || ''), T['main-1511']);
  rec('② 청소표: 어제 못 끝낸 방이 오늘도 있음(언제 시작했는지 보임)', ['main-1609', IN].every(i => /청소 중/.test(T[i] || '') && /12\/1 퇴실/.test(T[i] || '')), [T['main-1609'], T[IN]]);
  rec('② 청소표: 치울 것이 없는 공실은 없음', Object.keys(T).length > 20 && !T['main-1513'], Object.keys(T).length + '줄');
  rec('화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' / ') || '0건');
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1); })();
