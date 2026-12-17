// 2026-12-08 자료 내보내기(CSV) — 공통 함수 web/csv.js + 린넨 2종(설계 docs/자료-내보내기-CSV-설계.md 2 · 3장 1 · 2번) — DB 변경 없음
//   ① 공통 함수: BOM · 모든 칸 따옴표 · 엑셀 수식 막기(= + - @ 앞에 ') · 숫자 칸은 숫자 그대로(음수 보호) · 손님 정보 · 메모 칸 이름은 거절
//   ② 「린넨 사용량」 카드: 자료 · 기간 칩 → [CSV 내려받기] 1번 → 날짜별 사용량 파일(BOM · 머리줄 · 날짜 줄 · 튐)
//   ③ 객실별 투입 · 걷음 파일: 방 · 날짜마다 한 줄, 걷음 · 더티룸 · 누른 사람 · 추가 내용(메모)과 재실 요청 글은 들어가지 않음
//   ④ 기간 안 하루라도 청소 기록을 못 받으면 파일을 만들지 않고 알림
//   ⑤ 공용 PIN 계정: CSV 칸이 안 보이고 함수도 거절(설계 Q4 권장)
//   하루 마감 기록 · 청소 기록 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const fs = require('fs');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const day = i => { const t = new Date(Date.UTC(2026, 10, 10 + i)); return t.toISOString().slice(0, 10); };
const snaps = () => { const o = {}; for (let i = 0; i < 22; i++) { const ln = i === 21 ? 80 : 40; o['snap__' + day(i)] = { id: 'snap__' + day(i), v: 1, kind: 'auto', date: day(i), at: Date.UTC(2026, 10, 11 + i), hk: { v: 1, occ: 40, sale: 50, ln: { large: ln, small: ln, bed: 10, rooms: 40, edit: 0 }, rc: { large: ln, small: ln, bed: 10, rooms: 40, edit: 0 }, none: 0 } }; } return o; };
const dl = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), click()]); return { name: d.suggestedFilename(), csv: fs.readFileSync(await d.path(), 'utf8') }; };
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  // 2026-12-17 가짜 자료는 다시 열 때 앱보다 먼저 넣는다(addInitScript, 한 번만). 이미 떠 있던 화면에 넣으면 그 화면의 "어제 마감 기록 자동 저장"
  //   (js/app.js snapTick)이 부하로 늦게 돌 때 이 기기 저장소의 메모리 사본(js/store.js cache)을 통째로 다시 써 넣은 자료를 지운다 — 시험의 넣는 방식 문제, 서버(addOnce)와 무관
  await page.addInitScript(([s, D]) => {
    if (sessionStorage.getItem('__lcsvSeed')) return; sessionStorage.setItem('__lcsvSeed', '1');
    localStorage.setItem('opsFrame:v1:daySnap', JSON.stringify(s));
    const k = 'opsFrame:v1:roomSvc', L = JSON.parse(localStorage.getItem(k) || '{}');
    L[D + '__main-1002'] = { id: D + '__main-1002', date: D, roomId: 'main-1002', memo: { text: '손님 홍길동 010-1111-2222' }, reply: { type: 'time', window: '11~13', items: '침대 옆 =SUM(A1)' },
      done: { at: Date.UTC(2026, 11, 2, 3, 5), by: '오본관', role: 'HK', kind: '재실청소', rtype: 'D', large: 2, small: 2, bed: 0, ln: 'std', rc: { large: 2, small: 2, bed: 0, m: 'std' }, dirty: true } };
    L['2026-12-01__main-1004'] = { id: '2026-12-01__main-1004', date: '2026-12-01', roomId: 'main-1004',
      done: { at: Date.UTC(2026, 10, 30, 6, 0), by: '박하나', role: 'HK', kind: '객실청소', rtype: 'F', large: 4, small: 4, bed: 2, ln: 'edit' } };
    localStorage.setItem(k, JSON.stringify(L)); }, [snaps(), D]);
  await page.reload(); await page.waitForFunction(() => !!(window.OPS && window.OPS.Csv && window.OPS.Store), null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(900); await closeDlg(page);

  // ① 공통 함수
  const f = await page.evaluate(() => { const C = window.OPS.Csv; let ban = '';
    try { C.build([{ k: 'phone1', h: '연락처' }], [{}]); } catch (e) { ban = e.message; }
    const csv = C.build([{ k: 'a', h: '글' }, { k: 'n', h: '수', num: true }], [{ a: '=SUM(A1)', n: -3 }, { a: '+82', n: '1,200' }, { a: '@x', n: 'abc' }, { a: '그냥 "따옴표"', n: 0 }]);
    return { csv, ban }; });
  rec('①-1 BOM · 모든 칸 따옴표 · \\r\\n', f.csv.startsWith('\ufeff"글","수"\r\n'), JSON.stringify(f.csv.slice(0, 30)));
  rec('①-2 수식 막기: =SUM · +82 · @x 앞에 \' · 따옴표는 ""', f.csv.includes(`"'=SUM(A1)"`) && f.csv.includes(`"'+82"`) && f.csv.includes(`"'@x"`) && f.csv.includes('"그냥 ""따옴표"""'), f.csv.replace(/\r\n/g, ' | '));
  rec('①-3 숫자 칸: 음수 -3 · 1,200 → 1200 그대로(글자로 안 바뀜), 숫자 아니면 빈칸', f.csv.includes('"-3"') && !f.csv.includes(`"'-3"`) && f.csv.includes('"1200"') && f.csv.includes('"\'@x",""'), '');
  rec('①-4 손님 정보 칸 이름(phone1)은 함수가 거절', /내보낼 수 없습니다/.test(f.ban), f.ban);

  // ② 사용량 CSV
  // 2026-12-17 고정 쉼 → 조건 기다리기(한도 10초, Ops 9기): 부하로 화면이 늦어도 같은 것을 본다(기준은 그대로 — 기다린 뒤 아래 판정이 같은 조건을 다시 봄)
  await go(page, 'desk'); await page.waitForFunction(() => !!document.querySelector('#hkUse .hkcsv [data-hkcsv="go"]'), null, { timeout: 10000 }).catch(() => {});
  const box = await page.evaluate(() => { const c = document.querySelector('#hkUse .hkcsv'); return c ? [...c.querySelectorAll('button')].map(x => x.textContent.trim()) : null; });
  rec('② 「린넨 사용량」 카드에 자료 2 · 기간 4 · [CSV 내려받기] 하나', box && box.filter(t => t === 'CSV 내려받기').length === 1 && box.includes('날짜별 사용량') && box.includes('객실별 투입 · 걷음') && box.includes('지난 달'), JSON.stringify(box));
  await page.click('[data-hkcsvk="use"]'); await page.waitForTimeout(200); await page.click('[data-hkcsvp="30"]'); await page.waitForTimeout(200);
  let r = await dl(page, () => page.click('[data-hkcsv="go"]'));
  const lines = r.csv.split('\r\n'), last = lines.find(l => l.startsWith('"2026-12-01"')) || '';
  rec('② 사용량 파일: 이름 UHC_linen-use_기간_시각.csv(영문 — 한글 이름은 브라우저가 "download"로 바꿈) · 머리줄 · 12/01 줄(점유 40 · 투입 160 · 점유 객실당 4 · 많음)', /^UHC_linen-use_2026-11-03~2026-12-02_\d{8}-\d{4}\.csv$/.test(r.name) && /^\ufeff"날짜","점유 객실"/.test(r.csv) && /"40","50","160","160","40","0","4","4","2","많음"/.test(last), `${r.name} · ${last}`);
  const tt = await page.evaluate(() => (document.querySelector('#opsToast') || {}).textContent || '');
  rec('② 누른 뒤 한 줄: 무엇을 몇 줄 저장했는지', /린넨 사용량 30일 · \d+줄을 CSV로 저장했습니다/.test(tt), tt);

  // ③ 객실별 투입 · 걷음
  await page.click('[data-hkcsvk="rc"]'); await page.waitForTimeout(200); await page.click('[data-hkcsvp="7"]'); await page.waitForTimeout(200);
  r = await dl(page, () => page.click('[data-hkcsv="go"]'));
  const L2 = r.csv.split('\r\n'), a = L2.find(l => l.includes('"1002"')) || '', c = L2.find(l => l.includes('"1004"')) || '';
  rec('③ 투입 · 걷음 파일(2026-12-13 8품목 칸 + 침구류 합): 방마다 한 줄(날짜순) · 1002 = 기록 · 투입/걷음 2 2 0 · 더티룸 · 누른 사람', L2.length === 3 && L2[1].startsWith('"2026-12-01"') && /"1002","재실청소","D","기록","2","2","0","0","0","0","0","0","0","","2","2","0","0","0","0","0","0","0","","더티룸","\d\d:\d\d","오본관"/.test(a), a);
  rec('③ 1004(예전 침구 세트 2 → 침구류 합 2) = 걷음 미입력 · 투입 고침 · 걷음 칸 비어 있음', /"1004","객실청소","F","걷음 미입력","4","4","0","0","0","0","0","0","2","고침","","","","","","","","","","",""/.test(c), c);
  rec('③ 손님 이름 · 연락처 · 추가 내용 · 재실 요청 글은 파일에 없음', !/홍길동|010-1111|SUM|침대 옆/.test(r.csv), '');

  // ④ 하루라도 못 받으면 파일 없음
  const inj = await page.evaluate(() => { const B = window.OPS.Store.backend, l = B && B.listWhere;   // OPS.Store.listWhere는 읽기 전용(getter) — 그 아래 저장소를 흉내
    if (!l) return false; B.listWhere = (c, k, v) => (c === 'roomSvc' && v === '2026-11-30' ? Promise.reject(new Error('연결 끊김(시험)')) : l.call(B, c, k, v)); return true; });
  let got = false; page.once('download', () => { got = true; });
  await page.click('[data-hkcsv="go"]');
  // 앱은 기간의 날짜를 하루씩 불러온 뒤 알림을 띄움(js/app.js loadDayStrict) → 알림에 날짜가 나오거나 파일이 생길 때까지(한도 10초)
  await page.waitForFunction(() => /11-30/.test([document.querySelector('#opsToast'), document.querySelector('#flash, .flash')].map(e => e ? e.textContent : '').join(' ')), null, { timeout: 10000 }).catch(() => {});
  const fl = await page.evaluate(() => [document.querySelector('#opsToast'), document.querySelector('#flash, .flash')].map(e => e ? e.textContent : '').join(' '));
  rec('④ 11/30 청소 기록을 못 받음 → 파일 안 만듦 · 그 날짜를 알림', inj && !got && /11-30|2026-11-30/.test(fl), fl.slice(0, 160));

  // ⑤ 공용 계정
  await page.evaluate(() => { window.OPS.Auth = { kind: 'legacy', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], uid: 'u-p', name: '', lock() {} }; });
  await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; });
  await page.waitForFunction(() => !document.querySelector('#hkUse .hkcsv'), null, { timeout: 10000 }).catch(() => {});   // 다시 그린 화면에서 CSV 칸이 사라질 때까지(한도 10초)
  const pin = await page.evaluate(() => { let m = ''; try { window.OPS.Csv.download({ kind: 'x', cols: [], rows: [] }); } catch (e) { m = e.message; } return { box: !!document.querySelector('#hkUse .hkcsv'), m }; });
  rec('⑤ 공용 PIN 계정: CSV 칸 없음 · 함수도 거절', !pin.box && /공용 계정/.test(pin.m), JSON.stringify(pin));

  const E = errs(log).filter(x => !/연결 끊김\(시험\)/.test(x));
  rec('⑥ 화면 오류 없음', !E.length, E.join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
