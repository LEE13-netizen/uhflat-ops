// 2026-12-25 대표 결정 520 = 가: 겹친 숫자는 한 곳만 빨강 · 뺀 설명문이 되돌아오지 않음 · 남겨야 할 주의 글은 그대로 · 알림 풍선이 [보내기] · 목록을 가리지 않음
//   환경 변수: SHOT = 그림을 둘 폴더(없으면 안 찍음)
const { boot, goTab } = require('./ui-slim.js'); const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const D = '2026-12-02', GONE = /이 화면: 업무를 받고|프론트로 온 업무와|아직 시작하지 않은 것입니다|객실과 내용만 적고|P1 = 긴급|진행 중인 것이 없습니다|긴급 먼저, 오래된 것 먼저|남은 것 \d+건/;
const task = (page, o) => page.evaluate(async o => { const g = window.__guardRole; window.__guardRole = 'HK'; await OPS.Core.createTask(Object.assign({ kind: 'etc', title: '시험 업무', room: '1011', building: '본관', toDept: 'FO', priority: '일반' }, o), { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); window.__guardRole = g; }, o);
// 색: 배경 또는 글자가 빨강 계열인지
const look = page => page.evaluate(() => {
  const red = e => { if (!e) return null; const c = getComputedStyle(e), f = s => { const m = s.match(/[\d.]+/g).map(Number); return (m.length < 4 || m[3] > .3) && m[0] > 150 && m[0] - m[1] > 60 && m[0] - m[2] > 50; }; return f(c.backgroundColor) || f(c.color); };
  const q = s => [...document.querySelectorAll(s)].find(e => e.offsetParent), num = k => q(`#chatTabs [data-chtab="${k}"] b`), al = document.getElementById('alert'), fold = q('#openbar [data-obfold="in"]'), kp = n => [...document.querySelectorAll('.cckpi .kp')].find(e => e.querySelector('.kn') && e.querySelector('.kn').textContent === n);
  return { alert: al && al.style.display !== 'none' ? al.textContent : '', alRed: red(al), menu: red(q('#rail .rs .tbadge')), menuN: (q('#rail .rs .tbadge') || {}).textContent, todo: red(num('todo')), todoN: (num('todo') || {}).textContent, alertN: num('alert') ? num('alert').textContent : '', ntc: red(num('ntc')),
    fold: fold ? fold.textContent.replace(/\s+/g, ' ').trim() : '', foldRed: red(fold && (fold.querySelector('b') || fold)), note: [...document.querySelectorAll('#openbar .ob.hot')].some(e => /재실 안내 안 보냄 ?\d+/.test(e.textContent)), kpNote: kp('재실 안내') && kp('재실 안내').classList.contains('late'), kpOut: kp('퇴실 처리') && kp('퇴실 처리').classList.contains('late'), hint: (q('.chhint') || {}).textContent || '' }; });
const over = page => page.evaluate(() => { const t = document.getElementById('opsToast'); if (!t || !/\bon\b/.test(t.className)) return null; const a = t.getBoundingClientRect();
  const hit = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).filter(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }).length;
  return { y: Math.round(a.top), in: a.top >= 0 && a.left >= 0 && a.right <= innerWidth, send: hit('.chsend,.chin,#newForm button[type=submit]'), list: hit('#chatList .chmsg,.lanes .task,.lanes .srow,#ctCard tbody tr'), alert: hit('#alert') }; });
(async () => {
  const b = await chromium.launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const { ctx, page, log } = await boot(b, { w, h, time: D + 'T12:30:00+09:00' }); await goTab(page, 'center');
      const o = await over(page); if (o) rec(`${w} 알림 풍선: 화면 안 · [보내기] · 채팅 목록 · 긴급 줄을 가리지 않음`, o.in && !o.send && !o.list && !o.alert, JSON.stringify(o)); else rec(`${w} 알림 풍선이 보임`, false, '없음');
      const a = await look(page);
      rec(`${w} 긴급 업무 1건 = 긴급 줄만 빨강(탭 「오늘 업무 1」 · 메뉴는 회색, 「다른 부서」는 숫자 없음)`, /긴급 1건/.test(a.alert) && a.alRed && a.todoN === '1' && !a.todo && (w < 600 || (a.menuN === '1' && !a.menu)) && a.fold && !/\d/.test(a.fold), JSON.stringify(a));
      rec(`${w} 「알림」 탭 합계 숫자 없음 · 공지는 띠에 있어 회색 · 주의 글 남음`, a.alertN === '' && a.ntc === false && /손님 연락처 · 카드 정보는 올리지 마세요/.test(a.hint), JSON.stringify([a.alertN, a.ntc, a.hint]));
      if (w > 600) rec('재실 안내 안 보냄 = 띠에서 빨강 · 숫자 칸은 진행만 / 퇴실 시간 지남 = 이 화면 띠에 없어 숫자 칸이 빨강', a.note && a.kpNote === false && a.kpOut === true, JSON.stringify([a.note, a.kpNote, a.kpOut]));
      await task(page, {}); await page.waitForTimeout(500); const c = await look(page);
      rec(`${w} 긴급 아닌 업무가 오면(긴급 줄에 없음) 탭 숫자 2 · 「다른 부서 2」가 다시 빨강`, c.todoN === '2' && c.todo === true && /다른 부서 2/.test(c.fold), JSON.stringify([c.todoN, c.todo, c.fold]));
      await goTab(page, 'work'); const t = await page.evaluate(() => document.getElementById('view').innerText);
      rec(`${w} 처리 대기: 뺀 설명문 0 · 「지금 할 일 ▶」 · [시작] · 이름은 그대로`, !GONE.test(t) && /지금 할 일 ▶/.test(t) && ['내가 처리할 것', '새로 옴', '진행 중', '완료 확인 대기', '다른 부서에 맡기기', '시작', '보관함'].every(x => t.includes(x)), (GONE.exec(t) || [''])[0]);
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${w}-work.png` });
      await goTab(page, 'svc'); const c2 = await page.evaluate(() => { const T = document.querySelector('#ctCard table.ct'), r = [...T.querySelectorAll('tr[data-ctrow]')].filter(e => /퇴실 청소/.test(e.textContent)); return { head: [...T.querySelectorAll('th')].slice(0, 5).map(e => e.textContent.trim()).join(), n: r.length, day: r.filter(e => e.querySelector('.ctday').textContent.trim()).length, inn: r.filter(e => /당일 입실/.test(e.closest('tbody').textContent)).length, no: r.filter(e => /오늘 입실 없음/.test(e.textContent)).length, pre: r.filter(e => /퇴실 전/.test(e.textContent)).length }; });
      rec(`${w} 청소표: 구글 청소표와 같게 「당일」 칸 · 글자 그대로(335 = 가) · 「퇴실 전」은 남음 · 「당일 입실」은 없애고 입실이 없는 방에만 「오늘 입실 없음」(603)`, /^당일,/.test(c2.head) && c2.n > 5 && c2.day === c2.n && c2.inn === 0 && c2.no < c2.n && c2.pre > 0, JSON.stringify(c2));
      const er = log.filter(x => /pageerror/.test(x)); rec(`${w} 화면 오류 0`, !er.length, er[0]); await ctx.close();
    }
    { // 키핑이 "못 함"으로 돌려보낸 불출: 위 설명문을 뺀 대신 그 줄에
      const { ctx, page } = await boot(b, { w: 1440, h: 900, busy: false });
      await page.evaluate(async () => { const W = window, K = OPS.Desk, fo = { role: 'FO', name: '시험직원', uid: 'u-me' }, hk = { role: 'HK', name: '시험메이드', uid: 'u-2' }; W.__guardRole = 'FO';
        const d = await K.request({ roomId: 'main-1203', b: 'main', building: '본관', no: '1203', items: { [K.ITEMS[0].id]: 2 }, method: 'hang' }, fo); W.__guardRole = 'HK'; await K.fail(d, hk, '재고 없음'); W.__guardRole = ''; });
      await page.waitForTimeout(400); await goTab(page, 'work'); const t = await page.evaluate(() => (document.querySelector('.lanes') || {}).innerText || '');
      rec('못 한 불출 줄에 「손님께 다시 안내」 · 이유', /재고 없음 — 손님께 다시 안내/.test(t), t.slice(0, 200)); await ctx.close();
    }
  } catch (e) { rec('시험이 끝까지 돎', false, e.stack || e); }
  await b.close(); console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
