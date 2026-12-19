// 2026-12-08 업무 검색 보강(대표 결정 83): "호수 + 날짜 + 업무 종류"를 적으면 그 조건으로 거른 목록을 바로 연다 — 화면 시험
//   ① "11월 20일 ○○○호 분실물" → 맨 위에 걸러서 여는 줄 1개(제목 · 위치) → 누르면 보관함 「분실물」의 보관 중 목록이 호수 + 발견일로 걸러짐(누름 2번) · 한 줄 안내 · [날짜 풀기]
//   ② "11/20 ○○○ 수리" + Enter → 보관함 수리: 호수 + 하루만 보기 + 기간 전체 · 진행 중인 것 n건 안내 · 기간을 고르면 하루만 보기 풀림
//   ③ "어제 ○○○호 청소" → 청소·재실의 그날 화면 + 호수 검색 · 예약표 기록이 없는 날 → 안내만 하고 그대로
//   ④ 호수만 → 3가지 줄 · 호수 + 다른 낱말("수건") → 걸러서 여는 줄 없음(기존 찾기) · 호수 · 날짜가 없으면 전과 같음
//   ⑤ 적은 글자 · 호수 · 날짜는 저장소 어디에도 없음 · 찾는 동안 바깥 요청 0 ⑥ 키핑 화면 ⑦ 영문 ⑧ 휴대폰 390px
//   ⑨ 2026-12-09 "○○○호 기록" · "○○○ 히스토리" → 맨 위에 「객실 이력」 줄 → 누르면 그 방의 이력 창(업무 · 시설 · 청소 · 불출 · 분실물, 손님 칸 없음) · 호수만 적으면 3가지 뒤에 · 두 동에 같은 호수면 동마다 한 줄 · 없는 호수는 줄 없음
//   실제 서버 · 실제 계정 · 실기기로는 확인하지 않는다(로컬 저장소)
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.SHOT;
const T = '2026-12-02T10:00:00+09:00';
const openFind = async page => { await page.click('#findBtn'); await page.waitForTimeout(250); };
const type = async (page, q) => { await page.fill('#findQ', ''); await page.locator('#findQ').pressSequentially(q, { delay: 8 }); await page.waitForTimeout(150); };
const list = page => page.evaluate(() => [...document.querySelectorAll('#findList .findi')].map(b => ({ rec: b.dataset.findrec || '', room: b.dataset.findroom || '', id: b.dataset.find || '', t: b.querySelector('b').textContent, w: b.querySelector('small').textContent, h: Math.round(b.getBoundingClientRect().height) })));
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.waitForTimeout(150); };
const now = page => page.evaluate(() => ({ dlg: document.getElementById('dlg').open, sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab || '', toast: (document.getElementById('opsToast') || {}).textContent || '', txt: document.getElementById('view').innerText }));
const store = page => page.evaluate(() => { const dump = s => { const o = {}; for (let i = 0; i < s.length; i++) o[s.key(i)] = s.getItem(s.key(i)); return o; }; return { l: dump(localStorage), s: dump(sessionStorage) }; });
const FONT = u => /^https:\/\/fonts\.(gstatic|googleapis)\.com\//.test(u);
// 시험 자료: 방 A · B(본관), 분실물 3건(A 11/20 · A 11/21 · B 11/20), 끝난 수리 3건(A 11/20 · A 11/25 · B 11/20) + 아직 안 끝난 수리 1건(A 11/20)
const seed = page => page.evaluate(async () => {
  const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), M = Object.values(P)[0] || {}, ids = Object.keys(M.rooms || {}).filter(k => k.startsWith('main-')).sort();
  const nos = {}; Object.values(M.rooms).forEach(r => { nos[r.no] = (nos[r.no] || 0) + 1; });
  const [A, B] = ids.filter(k => nos[M.rooms[k].no] === 1 && /^\d{3,4}$/.test(M.rooms[k].no)).slice(0, 2);   // 두 동에 같은 번호가 없는 방
  const no = id => M.rooms[id].no, at = (d, h) => new Date(d + 'T' + h + ':00+09:00').getTime();
  const S = window.OPS.Store, C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' };
  window.__guardRole = 'MG';
  const lost = (id, date, item, status) => S.add('lostFound', { propertyId: window.OPS.CTX.propertyId, date, roomId: id, b: 'main', building: M.rooms[id].building || '', no: no(id), item, place: '본관 프론트', photo: false, status, at: at(date, '12:00'), by: '오본관', uid: 'u-h', role: 'HK', log: [] });
  await lost(A, '2026-11-20', '시험 우산', '보관'); await lost(A, '2026-11-21', '시험 충전기', '보관'); await lost(B, '2026-11-20', '시험 반지', '보관');
  window.__guardRole = 'FO';
  const mk = async (id, title, day, done) => { const t = await C.createTask({ kind: 'repair', title, category: '전기/조명', priority: '일반', toDept: 'FM', room: no(id), building: 'main', roomId: id }, fo);
    window.__guardRole = 'MG'; await S.update('tasks', t.id, Object.assign({ createdAt: at(day, '09:00'), updatedAt: at(day, '11:00') }, done ? { status: '완료', doneAt: at(day, '11:00') } : {})); window.__guardRole = 'FO'; return t.id; };
  await mk(A, '시험 수리 하나', '2026-11-20', true); await mk(A, '시험 수리 둘', '2026-11-25', true); await mk(B, '시험 수리 셋', '2026-11-20', true); await mk(A, '시험 수리 열림', '2026-11-20', false);
  window.__guardRole = '';
  const dup = Object.keys(nos).find(n => nos[n] === 2 && /^\d{3,4}$/.test(n)) || '', none = ['987', '986', '985', '9876'].find(n => !nos[n]) || '';
  return { A: no(A), B: no(B), aId: A, dup, none };
});

(async () => {
  const b = await chromium.launch();
  { // ================= 프론트 · 데스크톱 =================
    const { page, log } = await open(b, { role: 'fo', time: T });
    const net = []; page.on('request', r => net.push(r.url()));
    const { A, B, aId, dup, none } = await seed(page); await page.waitForTimeout(500);
    rec('시험 자료: 방 2개 · 분실물 3 · 수리 4', /^\d{3,4}$/.test(A || '') && /^\d{3,4}$/.test(B || '') && A !== B, `${A} · ${B}`);
    const before = await store(page); net.length = 0;

    // ---- ① 분실물
    await openFind(page); await type(page, `11월 20일 ${A}호 분실물`);
    let L = await list(page);
    rec('①-1 "11월 20일 ○○○호 분실물" → 맨 위 1줄이 걸러서 여는 줄: 제목 "○○○호 · 11월 20일 · 분실물" · 위치 "메뉴 › 보관함 › 분실물 · 걸러서 열기"', L.length > 0 && L[0].rec === 'rec-lost' && L[0].t === `${A}호 · 11월 20일 · 분실물` && L[0].w === '메뉴 › 보관함 › 분실물 · 걸러서 열기' && L.filter(x => x.rec).length === 1, JSON.stringify(L.slice(0, 2)));
    rec('①-2 그 아래에 기존 찾기 결과(분실물 화면)도 그대로 · 모두 6줄 이하 · 줄 높이 44px 이상', L.some(x => x.id === 'lost') && L.length <= 6 && L.every(x => x.h >= 44), L.map(x => x.rec || x.id).join(','));
    if (SHOT) await page.screenshot({ path: SHOT + '/search2-d1366.png' });
    await page.click('#findList [data-findrec="rec-lost"]'); await page.waitForTimeout(500);
    let g = await now(page);
    const lostNow = () => page.evaluate(() => { const c = [...document.querySelectorAll('#view section.card')].find(s => /^분실물/.test((s.querySelector('h2') || {}).textContent || '')); return c ? { q: c.querySelector('#lSearch').value, chip: (c.querySelector('.dayf') || {}).innerText || '', rows: [...c.querySelectorAll('.slist .srow')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 60)), empty: (c.querySelector('.empty') || {}).textContent || '' } : null; });
    let lc = await lostNow();
    rec('①-3 누르면(단추 1 + 줄 1 = 2번) 창이 닫히고 보관함 「분실물」: 찾기 칸 = 호수 · "발견일: 11/20 하루만 보는 중 [날짜 풀기]" · 그 방 그날 1건만', !g.dlg && g.sel === 'rooms' && !!lc && lc.q === A && /발견일:\s*11\/20\s*하루만 보는 중\s*날짜 풀기/.test(lc.chip.replace(/\s+/g, ' ')) && lc.rows.length === 1 && /시험 우산/.test(lc.rows[0]), JSON.stringify(lc));
    rec('①-4 누른 뒤 한 줄: "✓ ○○○호 · 11/20 조건으로 걸러서 열었습니다"', g.toast === `✓ ${A}호 · 11/20 조건으로 걸러서 열었습니다`, g.toast);
    await page.click('[data-ld]'); await page.waitForTimeout(350); lc = await lostNow();
    rec('①-5 [날짜 풀기] → 표시가 사라지고 그 방 분실물 2건(다른 방 것은 없음)', !!lc && !lc.chip && lc.rows.length === 2 && lc.rows.every(r => /시험 (우산|충전기)/.test(r)), JSON.stringify(lc));
    await openFind(page); await type(page, `11월 22일 ${A}호 분실물`); await page.click('#findList [data-findrec="rec-lost"]'); await page.waitForTimeout(450); lc = await lostNow();
    rec('①-6 그날 기록이 없으면 "찾는 분실물이 없습니다." + 날짜 표시(무엇으로 걸렀는지 보임)', !!lc && lc.rows.length === 0 && lc.empty === '찾는 분실물이 없습니다.' && /11\/22/.test(lc.chip), JSON.stringify(lc));

    // ---- ② 시설 수리(보관함) · Enter
    await openFind(page); await type(page, `11/20 ${A} 수리`);
    L = await list(page);
    rec('②-1 "11/20 ○○○ 수리"("호" 없이 · 빗금 날짜) → 맨 위 "○○○호 · 11월 20일 · 시설 수리 기록" · 위치 "메뉴 › 보관함 › 수리 · 걸러서 열기"', L.length > 0 && L[0].rec === 'rec-repair' && L[0].t === `${A}호 · 11월 20일 · 시설 수리 기록` && L[0].w === '메뉴 › 보관함 › 수리 · 걸러서 열기', JSON.stringify(L[0]));
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    g = await now(page);
    const arch = () => page.evaluate(() => ({ kind: (document.querySelector('[data-ak][aria-pressed="true"]') || { dataset: {} }).dataset.ak, ap: (document.querySelector('.card [data-ap][aria-pressed="true"]') || { dataset: {} }).dataset.ap, q: (document.getElementById('aq') || {}).value, chips: [...document.querySelectorAll('.dayf')].map(x => x.innerText.replace(/\s+/g, ' ').trim()), rows: [...document.querySelectorAll('.alist .arow')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 50)) }));
    let a = await arch();
    rec('②-2 Enter = 첫 줄 → 보관함 수리: 찾기 칸 = 호수 · 기간 "전체" · "날짜: 11/20 하루만 보는 중" · 그 방 그날 끝난 수리 1건만', !g.dlg && g.sel === 'rooms' && a.kind === 'repair' && a.q === A && a.ap === 'all' && /^날짜: 11\/20 하루만 보는 중 날짜 풀기$/.test(a.chips[0] || '') && a.rows.length === 1 && /시험 수리 하나/.test(a.rows[0]), JSON.stringify(a));
    rec('②-3 아직 안 끝난 같은 조건의 수리 1건은 "진행 중인 것 1건은 처리 대기에 있습니다"로 알림(못 찾았다고 오해하지 않게)', /이 조건의 진행 중인 것 1건은 처리 대기에 있습니다/.test((a.chips[1] || '')), a.chips[1] || '');
    await page.click('.card [data-ap="30"]'); await page.waitForTimeout(350); a = await arch();
    rec('②-4 기간(30일)을 고르면 하루만 보기는 풀림 → 그 방의 끝난 수리 2건', a.ap === '30' && !a.chips.some(c => /^날짜:/.test(c)) && a.rows.length === 2, JSON.stringify(a));

    // ---- ③ 청소
    await openFind(page); await type(page, `어제 ${A}호 청소`);
    L = await list(page);
    rec('③-1 "어제 ○○○호 청소" → 맨 위 "○○○호 · 12월 1일 · 청소 기록" · 위치 "메뉴 › 청소·재실 · 걸러서 열기"', L.length > 0 && L[0].rec === 'rec-clean' && L[0].t === `${A}호 · 12월 1일 · 청소 기록` && L[0].w === '메뉴 › 청소·재실 · 걸러서 열기', JSON.stringify(L[0]));
    await page.click('#findList [data-findrec="rec-clean"]'); await page.waitForTimeout(600);
    g = await now(page);
    const svc = await page.evaluate(() => ({ date: (document.querySelector('[data-rdate][aria-pressed="true"]') || { dataset: {} }).dataset.rdate, q: (document.getElementById('svq') || {}).value }));
    rec('③-2 누르면 청소·재실의 그날(12/01) 화면 + 호수 검색 칸 = 호수', !g.dlg && g.sel === 'svc' && svc.date === '2026-12-01' && svc.q === A, JSON.stringify(svc) + ' · ' + g.toast);
    await openFind(page); await type(page, `11월 20일 ${A}호 청소`); await page.click('#findList [data-findrec="rec-clean"]'); await page.waitForTimeout(450);
    g = await now(page);
    rec('③-3 예약표 기록이 없는 날 → "11/20 청소 기록이 OPS에 없습니다(예약표를 올리기 전 날짜)." 안내만 · 창 그대로 · 화면 그대로', g.dlg && g.sel === 'svc' && g.toast === '11/20 청소 기록이 OPS에 없습니다(예약표를 올리기 전 날짜).', g.toast);

    // ---- ④ 줄이 생기는 조건
    await type(page, `${A}호`); L = await list(page);
    rec('④-1 호수만 적으면 3가지 줄(분실물 · 시설 수리 기록 · 청소 기록)', L.filter(x => x.rec).map(x => x.rec).join() === 'rec-lost,rec-repair,rec-clean' && L[0].t === `${A}호 · 분실물`, L.map(x => x.rec || x.id).join(','));
    await type(page, `${A}호 수건`); L = await list(page);
    rec('④-2 호수 + 다른 낱말("수건") → 걸러서 여는 줄 없음 · 기존 찾기(불출)가 그대로 첫 줄', L.filter(x => x.rec).length === 0 && L[0] && L[0].id === 'deliv', L.map(x => x.rec || x.id).join(','));
    await type(page, '분실물'); L = await list(page);
    const same = await page.evaluate(() => window.OPS.Search.find('분실물').map(e => e.id).join(','));
    rec('④-3 호수 · 날짜가 없으면 전과 같음(걸러서 여는 줄 0 · 기존 결과 그대로)', L.filter(x => x.rec).length === 0 && L.map(x => x.id).join(',') === same, L.map(x => x.id).join(','));
    await type(page, '오늘 퇴실'); L = await list(page);
    rec('④-4 "오늘 퇴실"은 전과 같이 현황판 거르기가 첫 줄("오늘"은 날짜로 치지 않음)', L.filter(x => x.rec).length === 0 && L[0] && L[0].id === 'out', L.map(x => x.rec || x.id).join(','));
    await type(page, `12월 30일 ${A}호 분실물`); L = await list(page);
    rec('④-5 아직 오지 않은 날(12월 30일)은 지난해로 읽고 해를 적어 보여 줌', L[0] && L[0].rec === 'rec-lost' && L[0].t === `${A}호 · 2025년 12월 30일 · 분실물`, JSON.stringify(L[0]));
    const note = await page.evaluate(() => (document.querySelector('.findnote') || {}).textContent || '');
    rec('④-6 창 아래 안내: 호수 · 날짜를 같이 적으면 걸러서 연다는 예시 1줄 + "적은 글자는 저장하지 않습니다."', /호수 · 날짜를 같이 적으면 그 조건으로 걸러서 엽니다/.test(note) && /적은 글자는 저장하지 않습니다\./.test(note), note);

    // ---- ⑨ 호수 + 기록 → 객실 이력
    await type(page, `${A}호 기록`); L = await list(page);
    rec('⑨-1 "○○○호 기록" → 맨 위 1줄 "본관 ○○○호 · 객실 이력" · 위치 글자 "… 바로 열기" · 3가지 줄 · "현황판에서 객실 누르기" 안내 줄은 없음 · 44px 이상', L.length > 0 && L[0].room === aId && L[0].t === `본관 ${A}호 · 객실 이력` && /바로 열기$/.test(L[0].w) && L.filter(x => x.rec).length === 0 && !L.some(x => x.id === 'roomhist') && L.every(x => x.h >= 44), L.map(x => x.room || x.rec || x.id).join(',') + ' · ' + JSON.stringify(L[0]));
    if (SHOT) await page.screenshot({ path: SHOT + '/search2-hist-d1366.png' });
    await type(page, `${A} 히스토리`); const Lh = await list(page);
    await page.click('#findList [data-findroom]'); await page.waitForTimeout(700);
    const hd = () => page.evaluate(() => { const B = document.getElementById('dlgBody'), x = document.getElementById('rhBox'); return { open: document.getElementById('dlg').open, h3: ((B.querySelector('h3') || {}).innerText || '').replace(/\s+/g, ' ').trim(), box: !!x, ro: x && x.dataset.ro, op: x && x.dataset.op, chips: x ? [...x.querySelectorAll('[data-rhf]')].map(c => c.innerText.replace(/\s+/g, ' ').trim()) : [], rows: x ? [...x.querySelectorAll('.rhist li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()) : [], guest: !!B.querySelector('#gBox'), notes: !!B.querySelector('.notes'), find: !!document.getElementById('findQ'), sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab || '' }; });
    let h = await hd();
    rec('⑨-2 "○○○ 히스토리"("호" 없이)도 같은 줄 → 누르면(단추 1 + 줄 1 = 2번) 찾기 창 자리에 그 방의 이력 창: 제목에 동 · 호수 · 「객실 이력」 · 손님 칸 · 비고 없음 · 메뉴는 그대로', Lh[0] && Lh[0].room === aId && h.open && h.box && /본관/.test(h.h3) && h.h3.includes(A + '호') && !h.guest && !h.notes && !h.find && h.sel === 'svc', JSON.stringify({ h3: h.h3, box: h.box, guest: h.guest, notes: h.notes, sel: h.sel }));
    rec('⑨-3 그 방 것만 한 줄기에: 시설 3(끝난 수리 2 + 아직 안 끝난 1 "열림") · 분실물 2 · 다른 방 것(반지 · 수리 셋)은 없음', h.chips.includes('시설 3') && h.chips.includes('분실물 2') && h.rows.some(r => /시험 수리 열림/.test(r) && /열림/.test(r)) && h.rows.some(r => /시험 우산/.test(r)) && !h.rows.some(r => /시험 반지|시험 수리 셋/.test(r)), h.chips.join(',') + ' · ' + h.rows.length + '줄');
    await page.locator('#rhBox .rhl', { hasText: '시험 수리 하나' }).click(); await page.waitForTimeout(500);
    const td = await page.evaluate(() => ({ open: document.getElementById('dlg').open, t: document.getElementById('dlgBody').innerText.replace(/\s+/g, ' ').slice(0, 200), rh: !!document.getElementById('rhBox') }));
    rec('⑨-4 이력 줄(끝난 수리)을 누르면 그 업무 창이 열린다', td.open && /시험 수리 하나/.test(td.t) && !td.rh, td.t.slice(0, 60));
    await closeDlg(page); await openFind(page);
    await type(page, `${A}호`); L = await list(page);
    rec('⑨-5 호수만 적으면 전처럼 3가지가 먼저, 「객실 이력」 줄은 그 아래(첫 줄 = Enter 동작은 그대로)', L.slice(0, 3).map(x => x.rec).join() === 'rec-lost,rec-repair,rec-clean' && L[3] && L[3].room === aId, L.map(x => x.room || x.rec || x.id).join(','));
    await type(page, `${A}호 수리 기록`); L = await list(page);
    rec('⑨-6 "○○○호 수리 기록" → 수리 기록(걸러서 열기)이 먼저, 「객실 이력」이 그다음', L[0] && L[0].rec === 'rec-repair' && L[1] && L[1].room === aId, L.map(x => x.room || x.rec || x.id).join(','));
    await type(page, `11월 20일 ${A}호 기록`); L = await list(page);
    rec('⑨-7 날짜를 같이 적으면 「객실 이력」 줄은 없고(날짜 거르기가 없다) 그날의 3가지 줄', !L.some(x => x.room) && L.filter(x => x.rec).length === 3 && /11월 20일/.test(L[0].t), L.map(x => x.room || x.rec || x.id).join(','));
    if (none) { await type(page, `${none}호 기록`); L = await list(page);
      const nr = await page.evaluate(() => (document.querySelector('#findList .findh') || {}).textContent || '');
      rec('⑨-8 없는 호수 + 기록 → 「객실 이력」 바로 열기 줄 없음 · "○○○호 · 없는 호수입니다" 한 줄(아래 기존 찾기 결과는 그대로)', !L.some(x => x.room) && nr === `${none}호 · 없는 호수입니다` && L.length > 0, nr + ' · ' + L.map(x => x.room || x.rec || x.id).join(',')); }
    else rec('⑨-8 없는 호수(시험 자료에서 못 고름)', false, '');
    if (dup) { await type(page, `${dup} 기록`); L = await list(page); const two = L.filter(x => x.room);
      rec('⑨-9 두 동에 같은 호수 → 동마다 한 줄(본관 · 신관)', two.length === 2 && two.some(x => /^본관 /.test(x.t)) && two.some(x => /^신관 /.test(x.t)) && two.every(x => x.t.includes(dup + '호 · 객실 이력')), two.map(x => x.t).join(' | ')); }
    else rec('⑨-9 두 동에 같은 호수(시험 자료에 없음 — 건너뜀)', true, '없음');
    await type(page, '호수 히스토리'); L = await list(page);
    rec('⑨-10 호수 없이 "호수 히스토리" → 첫 줄 「객실 이력」 안내("메뉴 › 배치도 › 객실 누르기 › 객실 이력") · 바로 열기 줄 없음', L[0] && L[0].id === 'roomhist' && L[0].w === '메뉴 › 배치도 › 객실 누르기 › 객실 이력' && !L.some(x => x.room), L.map(x => x.room || x.rec || x.id).join(',') + ' · ' + (L[0] || {}).w);
    await closeDlg(page);

    // ---- ⑤ 남기지 않는 것
    const after = await store(page), typed = new RegExp(`11월 20일|11/20 ${A}|어제 ${A}|${A}호 수건|${A}호 기록|${A} 히스토리|호수 히스토리|rec-(lost|repair|clean)`);
    const hit = Object.entries(after.s).concat(Object.entries(after.l).filter(([k]) => !/^opsFrame:v1:(lostFound|tasks|taskEvents)$/.test(k))).filter(([k, v]) => typed.test(k) || typed.test(String(v))).map(([k]) => k);
    const fk = Object.keys(after.s).filter(k => k.indexOf('ops.find:') === 0);
    rec('⑤-1 적은 글자 · 걸러서 연 줄은 저장소(localStorage · sessionStorage) 어디에도 없음 · "최근에 찾은 것"에도 남지 않음', hit.length === 0 && fk.every(k => !/rec-/.test(after.s[k])), hit.join(',') || `최근 칸 ${fk.length}개`);
    const out = net.filter(u => !FONT(u) && !/^http:\/\/127\.0\.0\.1/.test(u));
    rec('⑤-2 찾고 여는 동안 서버 · 바깥 요청 0(글꼴 조각 제외)', out.length === 0, out.slice(0, 3).join(' ') || '0건');
    rec('화면 오류 없음(프론트)', log.filter(x => /pageerror|error:/.test(x)).length === 0, log.filter(x => /pageerror|error:/.test(x)).slice(0, 3).join(' | ') || '0건');
    await page.context().close();
  }
  { // ================= 키핑 · 휴대폰 390px =================
    const { page, log } = await open(b, { role: 'hk', mobile: true, time: T });
    const { A } = await seed(page); await page.waitForTimeout(400);
    const has = await page.locator('#findBtn').isVisible().catch(() => false);
    if (!has) rec('⑥ 키핑 화면에 찾기 단추가 있음', false, '단추 없음');
    else {
      await openFind(page); await type(page, `11월 20일 ${A}호 분실물`);
      const L = await list(page);
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab));
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      rec('⑥-1 키핑(휴대폰 390px): 걸러서 여는 줄이 맨 위 · 줄 높이 44px 이상 · 가로 넘침 없음', L[0] && L[0].rec === 'rec-lost' && L.every(x => x.h >= 44) && over <= 0, `${JSON.stringify(L[0])} · 넘침 ${over}`);
      if (SHOT) await page.screenshot({ path: SHOT + '/search2-m390.png' });
      await page.click('#findList [data-findrec="rec-lost"]'); await page.waitForTimeout(500);
      const g = await now(page), chip = await page.evaluate(() => (document.querySelector('.dayf') || {}).innerText || '');
      const over2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      rec('⑥-2 누르면 보관함 「분실물」 · 발견일 표시 · 그 방 그날 것만 · 넘침 없음', !g.dlg && g.sel === 'rooms' && /11\/20/.test(chip) && /시험 우산/.test(g.txt) && !/시험 충전기|시험 반지/.test(g.txt) && over2 <= 0, `${g.sel} · ${chip.replace(/\s+/g, ' ')} · 넘침 ${over2}`);
      await openFind(page); await type(page, `${A}호`);
      const L2 = await list(page);
      rec('⑥-3 걸러서 여는 줄은 그 사람에게 보이는 메뉴로만 간다', L2.filter(x => x.rec).length > 0 && (await page.evaluate(ts => [...document.querySelectorAll('#findList [data-findrec]')].every(x => ts.includes(window.OPS.Search.recById(x.dataset.findrec).to.tab)), tabs)), L2.map(x => x.rec || x.id).join(','));
      await type(page, `${A}호 기록`);
      const L3 = await list(page);
      if (SHOT) await page.screenshot({ path: SHOT + '/search2-hist-m390.png' });
      await page.click('#findList [data-findroom]'); await page.waitForTimeout(700);
      const hm = await page.evaluate(() => { const x = document.getElementById('rhBox'), d = document.getElementById('dlg').getBoundingClientRect(); return { open: document.getElementById('dlg').open, box: !!x, guest: !!document.querySelector('#dlgBody #gBox'), rows: x ? x.querySelectorAll('.rhist li').length : 0, small: x ? [...x.querySelectorAll('button')].filter(b => b.getBoundingClientRect().height < 44).length : -1, over: document.documentElement.scrollWidth - innerWidth, inside: d.left >= 0 && d.right <= innerWidth + 1 }; });
      if (SHOT) await page.screenshot({ path: SHOT + '/search2-hist-m390-open.png' });
      rec('⑨-11 키핑(휴대폰 390px): "○○○호 기록" 줄 44px 이상 → 누르면 그 방의 이력 창 · 손님 칸 없음 · 단추 44px 이상 · 가로 넘침 없음', L3[0] && !!L3[0].room && L3[0].h >= 44 && hm.open && hm.box && !hm.guest && hm.rows > 0 && hm.small === 0 && hm.over <= 0 && hm.inside, JSON.stringify(hm));
      await closeDlg(page);
    }
    rec('화면 오류 없음(키핑)', log.filter(x => /pageerror|error:/.test(x)).length === 0, log.filter(x => /pageerror|error:/.test(x)).slice(0, 3).join(' | ') || '0건');
    await page.context().close();
  }
  { // ================= 영문 =================
    const { page, log } = await open(b, { role: 'fo', time: T });
    const { A } = await seed(page);
    await page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await page.reload(); await page.waitForTimeout(900);
    const pick = page.locator('#lock button:visible').first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    await openFind(page); await type(page, `11월 20일 ${A}호 분실물`);
    const L = await list(page), note = await page.evaluate(() => (document.querySelector('.findnote') || {}).textContent || '');
    rec('⑦-1 영문: 제목 "Room ○○○ · 2026-11-20 · Lost items" · 위치 끝 "· open filtered" · 안내에 한글 없음', L[0] && L[0].rec === 'rec-lost' && L[0].t === `Room ${A} · 2026-11-20 · Lost items` && / · open filtered$/.test(L[0].w) && !/[가-힣]/.test(L[0].w + note), JSON.stringify(L[0]) + ' · ' + note);
    await page.click('#findList [data-findrec="rec-lost"]'); await page.waitForTimeout(500);
    const g = await now(page), chip = await page.evaluate(() => (document.querySelector('.dayf') || {}).innerText || '');
    rec('⑦-2 영문: 한 줄 "✓ Room ○○○ · 11/20 — filtered list opened" · 표시 "Found on: 11/20 — this day only Clear date"(한글 없음)', g.toast === `✓ Room ${A} · 11/20 — filtered list opened` && /Found on:\s*11\/20\s*— this day only\s*Clear date/.test(chip.replace(/\s+/g, ' ')) && !/[가-힣]/.test(chip), g.toast + ' · ' + chip.replace(/\s+/g, ' '));
    await openFind(page); await type(page, `room ${A} history`);
    const Le = await list(page);
    rec('⑦-3 영문: "room ○○○ history" → 맨 위 "Main Room ○○○ · Room history" · 위치 글자에 한글 없음', Le[0] && !!Le[0].room && Le[0].t === `Main Room ${A} · Room history` && !/[가-힣]/.test(Le[0].w), JSON.stringify(Le[0]));
    await page.click('#findList [data-findroom]'); await page.waitForTimeout(700);
    const he = await page.evaluate(() => { const c = document.getElementById('dlgBody').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { box: !!document.getElementById('rhBox'), ko: (c.textContent.match(/[가-힣]+/g) || []).slice(0, 5).join(',') }; });
    rec('⑦-4 영문: 이력 창에 한글이 남지 않음(사람이 쓴 글 · 이름 제외)', he.box && !he.ko, he.ko || '없음');
    await closeDlg(page);
    rec('화면 오류 없음(영문)', log.filter(x => /pageerror|error:/.test(x)).length === 0, log.filter(x => /pageerror|error:/.test(x)).slice(0, 3).join(' | ') || '0건');
    await page.context().close();
  }
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n결과: ${pass === R.length ? '통과' : '실패'} (${pass}/${R.length})`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
