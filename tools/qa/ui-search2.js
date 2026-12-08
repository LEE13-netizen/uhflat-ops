// 2026-12-08 업무 검색 보강(대표 결정 83): "호수 + 날짜 + 업무 종류"를 적으면 그 조건으로 거른 목록을 바로 연다 — 화면 시험
//   ① "11월 20일 ○○○호 분실물" → 맨 위에 걸러서 여는 줄 1개(제목 · 위치) → 누르면 재고·분실물의 분실물 목록이 호수 + 발견일로 걸러짐(누름 2번) · 한 줄 안내 · [날짜 풀기]
//   ② "11/20 ○○○ 수리" + Enter → 보관함 수리: 호수 + 하루만 보기 + 기간 전체 · 진행 중인 것 n건 안내 · 기간을 고르면 하루만 보기 풀림
//   ③ "어제 ○○○호 청소" → 청소·재실의 그날 화면 + 호수 검색 · 예약표 기록이 없는 날 → 안내만 하고 그대로
//   ④ 호수만 → 3가지 줄 · 호수 + 다른 낱말("수건") → 걸러서 여는 줄 없음(기존 찾기) · 호수 · 날짜가 없으면 전과 같음
//   ⑤ 적은 글자 · 호수 · 날짜는 저장소 어디에도 없음 · 찾는 동안 바깥 요청 0 ⑥ 키핑 화면 ⑦ 영문 ⑧ 휴대폰 390px
//   실제 서버 · 실제 계정 · 실기기로는 확인하지 않는다(로컬 저장소)
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.SHOT;
const T = '2026-12-02T10:00:00+09:00';
const openFind = async page => { await page.click('#findBtn'); await page.waitForTimeout(250); };
const type = async (page, q) => { await page.fill('#findQ', ''); await page.locator('#findQ').pressSequentially(q, { delay: 8 }); await page.waitForTimeout(150); };
const list = page => page.evaluate(() => [...document.querySelectorAll('#findList .findi')].map(b => ({ rec: b.dataset.findrec || '', id: b.dataset.find || '', t: b.querySelector('b').textContent, w: b.querySelector('small').textContent, h: Math.round(b.getBoundingClientRect().height) })));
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
  return { A: no(A), B: no(B) };
});

(async () => {
  const b = await chromium.launch();
  { // ================= 프론트 · 데스크톱 =================
    const { page, log } = await open(b, { role: 'fo', time: T });
    const net = []; page.on('request', r => net.push(r.url()));
    const { A, B } = await seed(page); await page.waitForTimeout(500);
    rec('시험 자료: 방 2개 · 분실물 3 · 수리 4', /^\d{3,4}$/.test(A || '') && /^\d{3,4}$/.test(B || '') && A !== B, `${A} · ${B}`);
    const before = await store(page); net.length = 0;

    // ---- ① 분실물
    await openFind(page); await type(page, `11월 20일 ${A}호 분실물`);
    let L = await list(page);
    rec('①-1 "11월 20일 ○○○호 분실물" → 맨 위 1줄이 걸러서 여는 줄: 제목 "○○○호 · 11월 20일 · 분실물" · 위치 "메뉴 › 재고·분실물 › 분실물 · 걸러서 열기"', L.length > 0 && L[0].rec === 'rec-lost' && L[0].t === `${A}호 · 11월 20일 · 분실물` && L[0].w === '메뉴 › 재고·분실물 › 분실물 · 걸러서 열기' && L.filter(x => x.rec).length === 1, JSON.stringify(L.slice(0, 2)));
    rec('①-2 그 아래에 기존 찾기 결과(분실물 화면)도 그대로 · 모두 6줄 이하 · 줄 높이 44px 이상', L.some(x => x.id === 'lost') && L.length <= 6 && L.every(x => x.h >= 44), L.map(x => x.rec || x.id).join(','));
    if (SHOT) await page.screenshot({ path: SHOT + '/search2-d1366.png' });
    await page.click('#findList [data-findrec="rec-lost"]'); await page.waitForTimeout(500);
    let g = await now(page);
    const lostNow = () => page.evaluate(() => { const c = [...document.querySelectorAll('#view section.card')].find(s => /^분실물/.test((s.querySelector('h2') || {}).textContent || '')); return c ? { q: c.querySelector('#lSearch').value, chip: (c.querySelector('.dayf') || {}).innerText || '', rows: [...c.querySelectorAll('.slist .srow')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 60)), empty: (c.querySelector('.empty') || {}).textContent || '' } : null; });
    let lc = await lostNow();
    rec('①-3 누르면(단추 1 + 줄 1 = 2번) 창이 닫히고 재고·분실물: 찾기 칸 = 호수 · "발견일: 11/20 하루만 보는 중 [날짜 풀기]" · 그 방 그날 1건만', !g.dlg && g.sel === 'desk' && !!lc && lc.q === A && /발견일:\s*11\/20\s*하루만 보는 중\s*날짜 풀기/.test(lc.chip.replace(/\s+/g, ' ')) && lc.rows.length === 1 && /시험 우산/.test(lc.rows[0]), JSON.stringify(lc));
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
    rec('②-3 아직 안 끝난 같은 조건의 수리 1건은 "진행 중인 것 1건은 작업대에 있습니다"로 알림(못 찾았다고 오해하지 않게)', /이 조건의 진행 중인 것 1건은 작업대에 있습니다/.test((a.chips[1] || '')), a.chips[1] || '');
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
    await closeDlg(page);

    // ---- ⑤ 남기지 않는 것
    const after = await store(page), typed = new RegExp(`11월 20일|11/20 ${A}|어제 ${A}|${A}호 수건|rec-(lost|repair|clean)`);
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
      rec('⑥-2 누르면 재고·분실물 · 발견일 표시 · 그 방 그날 것만 · 넘침 없음', !g.dlg && g.sel === 'desk' && /11\/20/.test(chip) && /시험 우산/.test(g.txt) && !/시험 충전기|시험 반지/.test(g.txt) && over2 <= 0, `${g.sel} · ${chip.replace(/\s+/g, ' ')} · 넘침 ${over2}`);
      await openFind(page); await type(page, `${A}호`);
      const L2 = await list(page);
      rec('⑥-3 걸러서 여는 줄은 그 사람에게 보이는 메뉴로만 간다', L2.filter(x => x.rec).length > 0 && (await page.evaluate(ts => [...document.querySelectorAll('#findList [data-findrec]')].every(x => ts.includes(window.OPS.Search.recById(x.dataset.findrec).to.tab)), tabs)), L2.map(x => x.rec || x.id).join(','));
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
    rec('화면 오류 없음(영문)', log.filter(x => /pageerror|error:/.test(x)).length === 0, log.filter(x => /pageerror|error:/.test(x)).slice(0, 3).join(' | ') || '0건');
    await page.context().close();
  }
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n결과: ${pass === R.length ? '통과' : '실패'} (${pass}/${R.length})`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
