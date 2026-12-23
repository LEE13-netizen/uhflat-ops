// 2026-12-23 재검수 A12 · A22(내일 청소표 만들기) — 가짜 자료만
//   ① 본관만 OPS 완료 · 신관 1건: 신관의 입실만 방이 객실청소로 바뀌지 않고 「준비완료」 + ※확인에 그 방 ② 신관 어제 표를 머리글부터 붙이면 완료 칸대로(빈 방 = 객실청소) · ※확인 사라짐
//   ③ 새벽 01:00에 만들면 안내가 "어제(12/2(수)) 파일"(밤 23:30은 ui-ct-make ②가 봄)
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02', T = '2026-12-03';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch(), { page, log } = await open(b, { role: 'fo', time: T + 'T01:00:00+09:00', bmode: '' });
  const S = await page.evaluate(([D, T]) => {
    const g = k => JSON.parse(localStorage.getItem('opsFrame:v1:' + k) || '{}'), w = (k, v) => localStorage.setItem('opsFrame:v1:' + k, JSON.stringify(v));
    const m = g('property').main, of = b => Object.keys(m.rooms).filter(id => m.rooms[id].b === b).slice(0, 4), M = of('main'), A = of('annex'), rooms = {}, sheet = {}, days = g('roomDays'), sv = {};
    M.concat(A).forEach(id => { rooms[id] = { stay: '입실', clean: '' }; sheet[id] = '객실청소'; });
    days[T] = { id: T, rooms }; days[D] = Object.assign({}, days[D] || {}, { cleanSheet: sheet }); w('roomDays', days);
    M.slice(0, 3).concat(A[0]).forEach(id => { sv[D + '__' + id] = { id: D + '__' + id, date: D, roomId: id, done: { at: 1, by: '가짜', role: 'HK', kind: '객실청소' } }; }); w('roomSvc', sv);
    return { M: M.map(id => m.rooms[id].no), A: A.map(id => m.rooms[id].no) };
  }, [D, T]);
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => { window.OPS.Auth = { kind: 'personal', uid: 'u-x', name: '가짜', role: 'staff', dept: 'FO', allowed: ['FO'], owner: false, head: false, lead: false, admin: false }; });
  await go(page, 'svc'); await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await page.click('[data-ctm="open"]'); await page.waitForTimeout(1200);
  const view = () => page.evaluate(() => { const c = document.getElementById('ctmCard'), k = {}; c.querySelectorAll('.ctm-tbl').forEach((t, i) => t.querySelectorAll('tbody tr').forEach(r => { k[(i ? 'A' : 'M') + r.cells[0].textContent] = r.cells[i ? 2 : 3].textContent.trim(); }));
    return { k, chk: [...c.querySelectorAll('.ctm-chk li')].map(x => x.textContent).find(x => /「준비완료」로 넣은/.test(x)) || '', no: [...c.querySelectorAll('.ctm-chk li')].map(x => x.textContent).find(x => /「객실청소」로 넣은/.test(x)) || '', t: c.textContent }; });
  const v = await view(), kA = S.A.map(n => v.k['A' + n]), kM = S.M.map(n => v.k['M' + n]);
  rec('① 본관 3/4 · 신관 1/4 기록: 본관 못 마친 방만 객실청소, 신관은 모두 준비완료 + ※확인에 기록 없는 3실', /퇴실 청소|객실청소/.test(kM[3]) && kM.slice(0, 3).concat(kA).every(x => /준비완료/.test(x)) && S.A.slice(1).every(n => v.chk.includes(n)) && !v.chk.includes(S.M[3] + ' ·'), JSON.stringify({ kM, kA, chk: v.chk }));
  rec('⑤ 절반 이상인 본관에서 기록이 없어 객실청소로 넣은 1실도 ※확인에(본관 표를 붙이지 않았을 때)', v.no.includes(S.M[3]) && !S.M.slice(0, 3).concat(S.A).some(n => v.no.replace(S.M[3], '').includes(n)), v.no);
  rec('③ 새벽 01:00 = "어제(12/2(수)) 파일"', /먼저 어제\(12\/2\(수\)\) 파일을 복사해/.test(v.t), '');
  const head = ['당일', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'].join('\t');
  const txt = [head].concat(S.A.map((no, i) => ['', '', no, '9' + i + '11', '', '객실청소', '', i === 3 ? '' : '완료', '', '', '', '', ''].join('\t'))).join('\n');
  await page.evaluate(txt => { const el = document.querySelector('[data-ctm-paste="annex"]'), dt = new DataTransfer(); dt.setData('text/plain', txt); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, txt); await page.waitForTimeout(500);
  const v2 = await view(), k2 = S.A.map(n => v2.k['A' + n]);
  rec('② 신관 어제 표를 붙이면 완료 칸대로: 빈 1실만 객실청소 · 나머지 준비완료 · ※확인 사라짐 · 본관 그대로', k2.slice(0, 3).every(x => /준비완료/.test(x)) && /퇴실 청소|객실청소/.test(k2[3]) && !v2.chk && S.M.every((n, i) => v2.k['M' + n] === kM[i]), JSON.stringify({ k2, chk: v2.chk }));
  rec('④ 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join());
  await b.close(); const ok = R.length === 5 && R.every(Boolean); console.log(ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
