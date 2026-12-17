// 2026-12-08 자료 내보내기(CSV) 2단계 — 청소 완료 · 불출 · 업무 이력 · 인수인계(설계 docs/자료-내보내기-CSV-설계.md 3장 4~7번, web/csv-sets.js) — DB 변경 없음
//   화면마다 같은 칸(기간 칩 4 + [CSV 내려받기] 하나). 파일마다: BOM · 머리줄 · 기간 안 줄만 · 빼는 칸(메모 · 요청 글 · 기타 글 · 상세 · 인수인계 메모)은 없음
//   ① 청소 · 재실 → 청소 완료 기록(시각 · 단계별 분 · 담당 · 더티룸)
//   ② 재고 · 분실물 → 불출 기록(품목 칸마다 수량 · 상태 · 처리 분)
//   ③ 이력 → 업무 이력(제목은 남김, 상세는 뺌)
//   ④ 인수인계 기록 → 인수인계(넘긴 일 수 · 메모 있음만 · 받은 사람/시각)
//   ⑤ 휴대폰 단순 화면(룸메이드)에는 내려받기 칸이 없음
//   시험 자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const fs = require('fs');
const D = '2026-12-02', T0 = Date.UTC(2026, 11, 2, 1, 0);   // 10:00 KST
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const dl = async (page, key) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(`[data-csvgo="${key}"]`)]); return { name: d.suggestedFilename(), csv: fs.readFileSync(await d.path(), 'utf8') }; };
const tab = (page, id) => page.evaluate(id => { const b = document.createElement('button'); b.dataset.tab = id; document.body.appendChild(b); b.click(); b.remove(); }, id);
const SECRET = /홍길동|010-1111|비밀메모|침대 옆|상세내용|인수메모|이유글/;
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await page.evaluate(([D, T0]) => {
    const put = (c, id, doc) => { const k = 'opsFrame:v1:' + c, L = JSON.parse(localStorage.getItem(k) || '{}'); L[id] = Object.assign({ id }, doc); localStorage.setItem(k, JSON.stringify(L)); };
    const m = 60000;
    put('roomSvc', D + '__main-1001', { date: D, roomId: 'main-1001', memo: { text: '비밀메모 010-1111-2222' }, asg: { name: '박하나', at: T0 },
      co: { at: T0, by: '이프론' }, start: { at: T0 + 10 * m, by: '박하나' }, cleaned: { at: T0 + 45 * m, by: '박하나', kind: '객실청소', rtype: 'F' },
      done: { at: T0 + 60 * m, by: '오본관', kind: '객실청소', rtype: 'F', dirty: true } });
    put('roomSvc', D + '__main-1002', { date: D, roomId: 'main-1002', reply: { type: 'time', window: '11~13', items: '침대 옆' }, done: { at: T0 + 30 * m, by: '박하나', kind: '재실청소', rtype: 'D' } });
    put('deliveries', 'd1', { date: D, roomId: 'main-1003', b: 'main', building: '본관', no: '1003', items: { big: 2, water: 4 }, tasks: { trash: true }, other: '손님 홍길동 010-1111-2222', method: 'hang', urgent: true, at: T0, by: '이프론', done: { at: T0 + 20 * m, by: '박하나', role: 'HK' } });
    put('deliveries', 'd0', { date: '2026-10-01', roomId: 'main-1003', b: 'main', building: '본관', no: '1003', items: { big: 9 }, at: Date.UTC(2026, 9, 1), by: '옛날' });
    put('tasks', 't1', { kind: 'repair', title: '샤워기 물샘', detail: '상세내용 010-1111-2222', room: '1003', building: 'main', fromDept: 'HK', toDept: 'FM', status: '완료', priority: '일반', createdAt: T0, doneAt: T0 + 90 * m, createdBy: '박하나', date: D });
    put('handovers', 'h1', { dept: 'HK', date: D, at: T0, by: '박하나', uid: 'u-c', role: 'HK', memo: '인수메모 010-1111-2222', why: '이유글', leftTotal: 3, b: 'main' });
  }, [D, T0]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);

  // ① 청소 완료
  await go(page, 'svc'); await page.waitForTimeout(700);
  const bx = await page.evaluate(() => { const c = document.querySelector('[data-csvbox="clean"]'); return c ? [...c.querySelectorAll('button')].map(x => x.textContent.trim()) : null; });
  rec('① 청소 · 재실 화면 맨 아래 "청소 완료 기록" 칸: 기간 4 · [CSV 내려받기] 하나', bx && bx.join(',') === '7일,30일,이번 달,지난 달,CSV 내려받기', JSON.stringify(bx));
  let r = await dl(page, 'clean');
  let L = r.csv.split('\r\n'), a = L.find(l => l.includes('"1001"')) || '';
  rec('① 파일: UHC_clean_기간 · 1001 = 퇴실 10:00 · 시작 10:10 · 끝 10:45 · 완료 11:00 · 담당 · 단계별 10/35/15분 · 더티룸', /^UHC_clean_2026-11-26~2026-12-02_/.test(r.name) && /"F","10:00","10:10","10:45","11:00","박하나","오본관","10","35","15","더티룸"/.test(a), `${r.name} · ${a}`);
  rec('① 추가 내용 · 재실 요청 글은 없음 · 1002(재실)도 한 줄', !SECRET.test(r.csv) && L.some(l => l.includes('"1002"')), '');

  // ② 불출
  await go(page, 'desk'); await page.waitForTimeout(600);
  r = await dl(page, 'deliv');
  L = r.csv.split('\r\n');
  const hd = L[0], d1 = L.find(l => l.includes('"1003"')) || '';
  rec('② 불출 파일: 품목 칸(바스 타월 · 생수, 2026-12-17 이름 하나) · 할 일 칸 · 1003 = 바스 타월 2 · 생수 4 · 쓰레기 수거 예 · 급함 · 처리 20분', /"바스 타월","페이스 타월"/.test(hd) && /"쓰레기 수거"/.test(hd) && /"2",""/.test(d1) && /"4"/.test(d1) && /"예"/.test(d1) && /"급함"/.test(d1) && /"박하나","20"$/.test(d1), `${hd.slice(0, 80)} … / ${d1}`);
  rec('② 기간 밖(10/01) 줄 없음 · 기타 글(손님 이름 · 연락처) 없음', L.length === 2 && !SECRET.test(r.csv), `${L.length - 1}줄`);

  // ③ 업무 이력(이력 화면)
  await tab(page, 'log'); await page.waitForTimeout(600);
  r = await dl(page, 'task');
  L = r.csv.split('\r\n'); const t1 = L.find(l => l.includes('샤워기')) || '';
  rec('③ 업무 이력: 제목 남김 · 키핑 → 시설 · 완료 · 처리 90분, 상세는 없음', /"샤워기 물샘"/.test(t1) && /"90"$/.test(t1) && !SECRET.test(r.csv), t1);

  // ④ 인수인계
  await go(page, 'shift'); await page.waitForTimeout(600);
  r = await dl(page, 'hv');
  L = r.csv.split('\r\n'); const h1 = L.find(l => l.includes('"2026-12-02"')) || '';
  rec('④ 인수인계: 넘긴 일 3 · 메모 있음 "예" · 메모 · 이유 본문은 없음', /"3","예"/.test(h1) && !SECRET.test(r.csv), h1);
  const tt = await page.evaluate(() => (document.querySelector('#opsToast') || {}).textContent || '');
  rec('④ 누른 뒤 한 줄', /인수인계 7일 · 1줄을 CSV로 저장했습니다/.test(tt), tt);

  // ⑤ 휴대폰 단순 화면(룸메이드)
  const m = await open(b, { role: 'hk', mobile: true, time: D + 'T13:00:00+09:00' });
  await m.page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); });
  await m.page.reload(); await m.page.waitForTimeout(900); await closeDlg(m.page);
  const fsb = await m.page.evaluate(() => ({ fs: document.body.classList.contains('fsimple'), box: document.querySelectorAll('[data-csvbox]').length }));
  rec('⑤ 룸메이드 단순 화면: 내려받기 칸 없음', fsb.fs && fsb.box === 0, JSON.stringify(fsb));

  const E = errs(log).concat(errs(m.log));
  rec('⑥ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
