// 2026-12-19 자료 내보내기(CSV) 보강 — 점검 docs/린넨기록-CSV-점검-20261219.md 4장 C1 · C2 · C3(12/8 대표 지시 "모든 자동 자료 기록화는 csv로") — DB 변경 없음
//   ① 린넨 「객실별 투입 · 걷음」에 [＋ 린넨] 추가 기입 칸(횟수 · 8품목) · 추가 기입만 있는 방(청소 끝 전)도 한 줄
//   ② 린넨 · 세탁 「린넨실 수 기록」: 날짜 · 동 · 바스 · 페이스 · 센 사람 · 고친 횟수, 세탁 메모(dry)는 없음
//   ③ 보관함 「분실물 기록」: 물건 설명은 없음(결정 85) · 상태 · 처리일 · 처리한 사람
//   ④ 야간 기록 「컴플레인 · 예약 오류 기록」: 내 기록만 · 내용 · 조치 · 비고 · 처리자 · 기입 오류자 글은 없음
//   ⑤ 월정산 · 특이사항(관리자): 같은 칸, 모든 기록
//   공통: BOM · 기간 밖 줄 없음. 시험 자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const fs = require('fs');
const D = '2026-12-02', T0 = Date.UTC(2026, 11, 2, 1, 0);   // 10:00 KST
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const dl = async (page, sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(sel)]); return { name: d.suggestedFilename(), csv: fs.readFileSync(await d.path(), 'utf8') }; };
const tab = (page, id, ak) => page.evaluate(([id, ak]) => { const b = document.createElement('button'); b.dataset.tab = id; if (ak) b.dataset.ak = ak; document.body.appendChild(b); b.click(); b.remove(); }, [id, ak]);
const SECRET = /홍길동|010-1111|검정지갑|세탁메모|비밀내용|비밀조치|비밀비고|처리자갑|오류자을/;
const seed = page => page.evaluate(([D, T0]) => {
  const put = (c, id, doc) => { const k = 'opsFrame:v1:' + c, L = JSON.parse(localStorage.getItem(k) || '{}'); L[id] = Object.assign({ id }, doc); localStorage.setItem(k, JSON.stringify(L)); };
  const m = 60000;
  put('roomSvc', D + '__main-1001', { date: D, roomId: 'main-1001', start: { at: T0, by: '박하나' },
    done: { at: T0 + 60 * m, by: '박하나', role: 'HK', kind: '재실청소', rtype: 'D', large: 2, small: 2, ln: 'std', rc: { large: 2, small: 2, m: 'std' } },
    lnAdd: [{ at: T0 + 40 * m, by: '박하나', large: 1, pc: 2 }, { at: T0 + 30 * m, by: '박하나', small: 1 }] });
  put('roomSvc', D + '__main-1002', { date: D, roomId: 'main-1002', start: { at: T0, by: '박하나' }, lnAdd: [{ at: T0 + 20 * m, by: '박하나', dc: 1 }] });
  put('stock', D + '__main', { date: D, b: 'main', big: 120, small: 80, dry: '세탁메모 010-1111-2222', at: T0, by: '박하나', hist: [{ at: T0, big: 120, small: 80 }, { at: T0 - m, big: 100, small: 80 }] });
  put('stock', '2026-10-01__main', { date: '2026-10-01', b: 'main', big: 9, small: 9, at: Date.UTC(2026, 9, 1), by: '옛날' });
  put('lostFound', 'l1', { date: D, roomId: 'main-1003', b: 'main', building: '본관', no: '1003', item: '검정지갑 홍길동', place: '본관 프론트', photo: true, status: '고객 전달',
    at: T0, by: '박하나', role: 'HK', seen: { at: T0 + 5 * m, by: '이프론' }, log: [{ at: T0 + 90 * m, by: '이프론', to: '고객 전달' }] });
  put('lostFound', 'l0', { date: '2026-10-01', roomId: 'main-1003', b: 'main', building: '본관', no: '1003', item: '옛날', place: '기타', status: '보관', at: Date.UTC(2026, 9, 1), by: '옛날', log: [] });
  put('naIssue', 'n1', { src: 'cp', date: D, time: '23:10', room: '1005', cat: '컴플레인', typeRaw: '소음', type: '컴플레인 · 소음', sev: '주의', stRaw: '처리중', s: 'open', fu: '필요', fuDone: '',
    content: '비밀내용 010-1111-2222', action: '비밀조치', remark: '비밀비고', handler: '처리자갑', by: '김프론', uid: 'test:김프론', direct: true, dev: 'ops', cAt: T0 });
  put('naIssue', 'n2', { src: 're', date: D, room: '1006', typeRaw: '⑪ 환불 대기', type: '환불 대기', ch: '아고다', amt: 30000, dir: '-', stRaw: '미해결', s: 'open', due: '2026-12-09',
    content: '비밀내용', remark: '비밀비고', errBy: '오류자을', by: '김프론', uid: 'test:김프론', direct: true, dev: 'ops', cAt: T0 + 1 });
  put('naIssue', 'n3', { src: 'cp', date: D, room: '1007', cat: '시설', typeRaw: '수도/배관', type: '컴플레인 · 수도/배관', stRaw: '처리완료', s: 'done', content: '남의 기록', by: '다른사람', uid: 'test:다른사람', direct: true, dev: 'ops', cAt: T0 + 2 });
}, [D, T0]);
(async () => {
  const b = await chromium.launch();
  // ①② 키핑 · 린넨
  { const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
    await seed(page); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
    await go(page, 'desk'); await page.waitForTimeout(700);
    await page.click('#hkUse [data-hkcsvk="rc"]').catch(() => {}); await page.click('#hkUse [data-hkcsvp="7"]').catch(() => {}); await page.waitForTimeout(200);
    let r = await dl(page, '#hkUse [data-hkcsv="go"]');
    let L = r.csv.split('\r\n'), hd = L[0], a = L.find(l => l.includes('"1001"')) || '', c = L.find(l => l.includes('"1002"')) || '';
    const col = (h, line) => { const H = hd.replace(/^\ufeff/, '').split('","').map(x => x.replace(/"/g, '')); const V = line.split('","').map(x => x.replace(/"/g, '')); return V[H.indexOf(h)]; };
    rec('① 객실별 투입 · 걷음: 머리줄에 "추가 기입 횟수" · "추가 기입 바스 타월" · "추가 기입 이불 커버"', /"추가 기입 횟수"/.test(hd) && /"추가 기입 바스 타월"/.test(hd) && /"추가 기입 이불 커버"/.test(hd), hd.slice(-200));
    rec('① 1001: 추가 기입 2번 · 바스 1 · 페이스 1 · 베개 커버 2 · 린넨 기록 "기록"', col('추가 기입 횟수', a) === '2' && col('추가 기입 바스 타월', a) === '1' && col('추가 기입 페이스 타월', a) === '1' && col('추가 기입 베개 커버', a) === '2' && col('린넨 기록', a) === '기록', a);
    rec('① 1002(청소 끝 전, 추가 기입만)도 한 줄: "추가 기입만(청소 끝 전)" · 이불 커버 1', /추가 기입만/.test(col('린넨 기록', c) || '') && col('추가 기입 이불 커버', c) === '1', c);
    r = await dl(page, '[data-csvgo="stock"]');
    L = r.csv.split('\r\n'); const s1 = L.find(l => l.includes('"2026-12-02"')) || '';
    rec('② 린넨실 수: 파일 UHC_linen-room_ · 12/02 본관 바스 120 · 페이스 80 · 고친 횟수 1', /^UHC_linen-room_/.test(r.name) && r.csv.startsWith('\ufeff"날짜","동"') && /"120","80","10:00","박하나","1"/.test(s1), `${r.name} · ${s1}`);
    rec('② 기간 밖(10/01) 줄 없음 · 세탁 메모 없음', L.length === 2 && !SECRET.test(r.csv), `${L.length - 1}줄`);
    const E = errs(log); rec('①② 화면 오류 없음', !E.length, E.join(' | '));
    await page.context().close(); }
  // ③④ 프론트(야간 기록 · 분실물)
  { const { page, log } = await open(b, { role: 'fo', time: D + 'T23:30:00+09:00' });
    await seed(page); await page.evaluate(() => localStorage.setItem('opsFrameUi:staffTestUid', '김프론'));
    await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
    await tab(page, 'rooms', 'lost'); await page.waitForTimeout(700);
    let r = await dl(page, '[data-csvgo="lost"]');
    let L = r.csv.split('\r\n'); const l1 = L.find(l => l.includes('"1003"')) || '';
    rec('③ 분실물: 파일 UHC_lost_ · 1003 본관 프론트 · 고객 전달 · 사진 있음 · 받은 사람 · 처리일 · 처리한 사람', /^UHC_lost_/.test(r.name) && /"본관 프론트","고객 전달","있음"/.test(l1) && /"이프론","2026-12-02 10:05","2026-12-02","이프론"$/.test(l1), l1);
    rec('③ 물건 설명 없음(결정 85) · 기간 밖 줄 없음', !SECRET.test(r.csv) && !/"물건/.test(L[0]) && L.length === 2, L[0]);
    await go(page, 'nlog'); await page.waitForTimeout(900);
    r = await dl(page, '[data-csvgo="cp"]');
    L = r.csv.split('\r\n'); const c1 = L.find(l => l.includes('"1005"')) || '', c2 = L.find(l => l.includes('"1006"')) || '';
    rec('④ 야간 기록: 파일 UHC_night-issues_ · 1005 컴플레인 · 소음 · 주의 · 처리중 · 후속 필요', /^UHC_night-issues_/.test(r.name) && /"23:10","1005","컴플레인 · 시설","컴플레인","소음","주의"/.test(c1) && /"처리중","필요"/.test(c1), c1);
    rec('④ 1006 예약 오류 · 환불 대기 · 아고다 · 감소 · 30000 · 처리 예정일 12/09 · OPS에서 적음', /"예약 오류","","환불 대기","","아고다","감소","30000","미해결"/.test(c2) && /"2026-12-09","김프론","OPS에서 적음"$/.test(c2), c2);
    rec('④ 내 기록만(남의 1007 없음) · 내용 · 조치 · 비고 · 처리자 · 기입 오류자 글 없음', !L.some(l => l.includes('"1007"')) && !SECRET.test(r.csv), `${L.length - 1}줄`);
    const E = errs(log); rec('③④ 화면 오류 없음', !E.length, E.join(' | '));
    await page.context().close(); }
  // ⑤ 관리자 월정산 · 특이사항
  { const { page, log } = await open(b, { role: 'mg', time: D + 'T23:30:00+09:00' });
    await seed(page); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
    await tab(page, 'naudit'); await page.waitForTimeout(1200);
    const has = await page.locator('[data-csvgo="cp"]').count();
    if (!has) rec('⑤ 월정산 · 특이사항에 내려받기 칸', false, '칸 없음');
    else { const r = await dl(page, '[data-csvgo="cp"]'); const L = r.csv.split('\r\n');
      rec('⑤ 관리자: 모든 기록(1005 · 1006 · 1007) · 글 본문 없음', ['1005', '1006', '1007'].every(n => L.some(l => l.includes(`"${n}"`))) && !SECRET.test(r.csv), `${L.length - 1}줄`); }
    const E = errs(log); rec('⑤ 화면 오류 없음', !E.length, E.join(' | '));
    await page.context().close(); }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
