// 정산 재설계 ⑥ 새 "청소 정산" 화면(settle/clean.html) — docs/정산엔진-재설계.md 4-8
//   같은 가짜 청소표 2일치(본관 · 신관 · 정산 탭)를 na/ 청소 정산(원본)과 새 화면에 올려
//   ① 일 정산 표(객실구분 × 청소 · 전체 · 재실 · 정비X · 정비 계, 배달) ② 요약(본관 · 신관 정비, 정산 탭과 다른 칸, 정비X, 배달, 확인 필요)
//   ③ 월 누적 표(날짜 × 줄, 청소표 합계 · 정산 탭 합계) ④ 열 복사 글 이 모두 같은지 본다. 그리고 금액(엔진 dayAmount · checkSettle),
//   직접 지정, 서버 기록(이 기기 저장 흉내) · 같은 파일 다시 올리기, 휴대폰 폭, 권한 없음 화면을 확인한다. 가짜 자료만 쓴다.
const path = require('path'), fs = require('fs');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx\//, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
// 가짜 청소표(na/ 화면 안의 XLSX로 만든다)
function makeBook(day) {
  const d = new Date(2026, 11, day), md = '12' + String(day).padStart(2, '0');
  const main = [['', '', d], [], ['호수', '객실구분', '청소', '메모', '완료', '배달'],
    ['1201', 'A', '객실청소', '', '완료', ''], ['1202', 'A', '객실청소', '', '완료', ''],
    ['1203', 'D', '재실청소', '14:00 요청', '완료', day === 5 ? 1 : ''], ['1204', 'D', '재실청소', '', '완료', ''],
    ['1205', 'B', '정비X', '노쇼', '', ''], ['1206', 'C', '전체재실', '11시 전체', '완료', ''], ['1207', 'B-1(4인실)', '객실청소', '', '완료', ''],
    ['1208', 'C', '재실청소', '청소 필요 없음', '', ''], ['1209', 'Z', '객실청소', '', '완료', ''], ['1206', 'C', '객실청소', '', '', '']];
  const annex = [['', d], [], ['호수', '객실구분', '청소', '메모', '완료'],
    ['205', 'FS(4인실)', '객실청소', '', '완료'], ['206', 'ST', '재실청소', '15:30', '완료'], ['207', 'SD', '객실청소', '노쇼', ''], ['208', 'Family Twin', '전체재실', '10시', '완료']];
  // 정산 탭: 날짜 줄(1~10일) + 줄 이름 "타입 (청소|전체|재실)" + 배달, 오른쪽 청구 블록
  const ds = Array.from({ length: 10 }, (_, i) => new Date(2026, 11, i + 1));
  const S = [['구분', ...ds]];
  const lines = [['A', '청소'], ['A', '전체'], ['A', '재실'], ['B-1', '청소'], ['B', '청소'], ['C', '청소'], ['C', '전체'], ['C', '재실'], ['D', '청소'], ['D', '재실']];
  const val = { 'A|청소': 2, 'B-1|청소': 1, 'C|전체': 1, 'D|재실': day === 5 ? 3 : 1 };   // 5일 D 재실은 정산 탭이 3(도구 2) → 다른 칸 1
  lines.forEach(([t, k]) => S.push([`${t} (${k})`, ...ds.map((x, i) => (i + 1 === 5 || i + 1 === 6) ? (val[t + '|' + k] || '') : '')]));
  const annexLines = [['Family Suite', '청소'], ['Family Twin', '전체'], ['Standard Twin', '재실'], ['Studio Double', '청소']];
  S.push([], ['신관', ...ds]);
  annexLines.forEach(([t, k]) => S.push([`${t} (${k})`, ...ds.map((x, i) => (i + 1 === 5 || i + 1 === 6) ? 1 : '')]));
  S.push(['배달(문앞)', ...ds.map(() => '')]);
  const blk = [['[본관 청소비]'], ['A (청소)', 4, 104000, 26000], ['D (재실)', 4, 28000, 7000], ['관리비', '', 7000000], ['금액', '', 7132000], ['합계']];
  return { name: md + ' 청소표.xlsx', main, annex, S, blk };
}
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'mg' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험', exp: Date.now() + 6 * 3600e3 })));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  const files = [];
  for (const day of [5, 6]) {
    const spec = makeBook(day);
    const bytes = await page.evaluate(sp => {
      const fix = a => a.map(r => r.map(v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) ? new Date(v) : v));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(fix(sp.main), { cellDates: true }), '청소표(본관)');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(fix(sp.annex), { cellDates: true }), '청소표(신관)');
      const ws = XLSX.utils.aoa_to_sheet(fix(sp.S), { cellDates: true });
      XLSX.utils.sheet_add_aoa(ws, sp.blk, { origin: 'N2' });
      XLSX.utils.book_append_sheet(wb, ws, '정산');
      return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true })));
    }, JSON.parse(JSON.stringify(spec)));
    const p = path.join(W, 'shots', spec.name); fs.writeFileSync(p, Buffer.from(bytes)); files.push(p);
  }
  // ---- 원본(na/) ----
  await page.evaluate(() => { const t = document.querySelector('[data-tab="clean"]'); if (t) t.click(); });
  // 올리기 = 화면이 쓰는 함수(window.clHandleFiles, 올리기 칸과 같은 읽기 코드)에 파일을 그대로 넘김
  await page.evaluate(fs2 => window.clHandleFiles(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))), files.map(p => [path.basename(p), Array.from(fs.readFileSync(p))]));
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => Object.keys((JSON.parse(localStorage.getItem('uhcSeochoClean.v1') || '{}').days) || {}).length >= 2)) break; }
  await page.evaluate(() => { if (typeof window.clRenderAll === 'function') window.clRenderAll(); });
  const grab = (dayTables, grid, sel) => page.evaluate(([dt, gr]) => ({
    cells: [...document.querySelectorAll(dt + ' table tbody tr')].map(tr => [...tr.querySelectorAll('td')].slice(0, 6).map(td => (td.childNodes[0] && td.childNodes[0].nodeType === 3 ? td.childNodes[0].textContent : (td.querySelector('b') || {}).textContent || '').trim()).join('|')),
    grid: [...document.querySelectorAll(gr + ' > div')].map(d => (d.querySelector('.n, b') || {}).textContent).filter(Boolean)
  }), [dayTables, grid]);
  const pick = async (selId, v) => { await page.selectOption(selId, v); await page.waitForTimeout(300); };
  const naDay = {}, naMon = {};
  for (const d of ['2026-12-05', '2026-12-06']) { await pick('#clDaySel', d); naDay[d] = await grab('#clDayTables', '#clDayGrid'); }
  naMon.cells = await page.evaluate(() => [...document.querySelectorAll('#clMonthTables table tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.firstChild && td.firstChild.nodeType === 3 ? td.firstChild.textContent.trim() : td.textContent.trim()).join('|')));
  const naStore = await page.evaluate(() => JSON.parse(localStorage.getItem('uhcSeochoClean.v1') || '{}'));
  rec('원본(na/) 청소 정산에 가짜 청소표 2일치를 올림', Object.keys(naStore.days || {}).length === 2 && naDay['2026-12-05'].cells.length > 5, Object.keys(naStore.days || {}).join(','));
  await pick('#clDaySel', '2026-12-05');
  await ctx.close();

  // ---- 새 화면 ----
  const c2 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  await libs(c2); await c2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  const pg = await c2.newPage(); const log2 = [];
  pg.on('pageerror', e => log2.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('dialog', d => { log2.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForTimeout(1000);
  const give = () => pg.evaluate(async fs2 => { await window.__settleCleanTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files.map(p => [path.basename(p), Array.from(fs.readFileSync(p))]));
  await give(); await pg.waitForTimeout(500);
  const up = await pg.textContent('#upMsg');
  rec('새 화면: 청소표 2개를 한 번에 올림(본관 · 신관 · 정산 탭)', /1205 청소표/.test(up) && /1206 청소표/.test(up) && /정산 탭/.test(up), up.replace(/\s+/g, ' ').slice(0, 160));
  const src = await pg.textContent('#srcLine');
  rec('새 화면: 어느 자료로 셌는지 표시(청소표 파일)', /자료: 청소표 파일 2일/.test(src), src.trim().slice(0, 80));
  const mine = {};
  for (const d of ['2026-12-05', '2026-12-06']) {
    await pg.selectOption('#daySel', d); await pg.waitForTimeout(200);
    mine[d] = await pg.evaluate(() => ({
      cells: [...document.querySelectorAll('#dayTables table tbody tr')].map(tr => [...tr.querySelectorAll('td')].slice(0, 6).map(td => (td.childNodes[0] && td.childNodes[0].nodeType === 3 ? td.childNodes[0].textContent : (td.querySelector('b') || {}).textContent || '').trim()).join('|')),
      grid: [...document.querySelectorAll('#dayGrid > div')].map(d => (d.querySelector('b') || {}).textContent)
    }));
  }
  // 객실구분 칸 이름(원본은 "<b>FS</b> (Family Suite)" 모양)만 다를 수 있어, 숫자 칸(2~6번째)으로 비교
  const nums = a => a.map(r => r.split('|').slice(1).join('|'));
  for (const d of ['2026-12-05', '2026-12-06']) {
    const A = nums(naDay[d].cells), B = nums(mine[d].cells.filter(r => !/^배달/.test(r))), Ad = A.filter((_, i) => !/배달/.test(naDay[d].cells[i]));
    rec(`일 정산 표(${d}): 객실구분별 청소 · 전체 · 재실 · 정비X · 정비 계가 원본과 같음`, JSON.stringify(Ad) === JSON.stringify(B) && B.length >= 10, `원본 ${Ad.length}줄 · 새 ${B.length}줄${JSON.stringify(Ad) === JSON.stringify(B) ? '' : ' · 원본 ' + JSON.stringify(Ad) + ' / 새 ' + JSON.stringify(B)}`);
    const g0 = naDay[d].grid.map(x => String(x).replace(/\s/g, '')), g1 = mine[d].grid.map(x => String(x).replace(/\s/g, ''));
    rec(`일 요약(${d}): 본관 · 신관 정비 · 정산 탭과 다른 칸 · 정비X · 배달 · 확인 필요가 원본과 같음`, JSON.stringify(g0) === JSON.stringify(g1), `원본 ${g0.join(' ')} / 새 ${g1.join(' ')}`);
  }
  const myMon = await pg.evaluate(() => [...document.querySelectorAll('#monTables table tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.firstChild && td.firstChild.nodeType === 3 ? td.firstChild.textContent.trim() : td.textContent.trim()).join('|')));
  const strip = a => a.map(r => r.split('|').slice(1).join('|'));
  rec('월 누적 표(2026-12): 날짜 × 줄 건수 · 청소표 합계 · 정산 탭 합계가 원본과 같음', JSON.stringify(strip(naMon.cells)) === JSON.stringify(strip(myMon)) && myMon.length > 10, `원본 ${naMon.cells.length}줄 · 새 ${myMon.length}줄`);
  // 금액: 엔진 공식으로 직접 계산한 값과 화면 값
  const money = await pg.evaluate(() => {
    const B = window.__settleCleanBook(), C = SettleClean, E = OPS.Settle.clean;
    const hand = (d, b) => { const c = C.dayCounts(B, d, b), P = C.prices(B); let s = 0; E.BLDG[b].types.forEach(t => { s += ((c[t].청소 || 0) + (c[t].전체 || 0)) * ((P[b][t] || {}).청소 || 0) + (c[t].재실 || 0) * ((P[b][t] || {}).재실 || 0); }); return s + (b === 'annex' ? C.delivery(B, d, b) * (P.annex.배달 || 0) : 0); };
    const M = C.month(B, '2026-12');
    const expMain = hand('2026-12-05', 'main') + hand('2026-12-06', 'main') + C.prices(B).main.관리비;
    return { ok: M.main.total === expMain && M.annex.total === hand('2026-12-05', 'annex') + hand('2026-12-06', 'annex') + C.prices(B).annex.관리비, main: M.main.total, exp: expMain, grid: document.getElementById('monGrid').textContent.slice(0, 120), chk: document.getElementById('chk').textContent.slice(0, 160) };
  });
  rec('월 청소비 = 날마다 (청소+전체)×청소 단가 + 재실×재실 단가 (+신관 배달) 합 + 관리비', money.ok, `본관 ${money.main} (손 계산 ${money.exp})`);
  rec('정산 탭 검산(엔진 checkSettle)이 보임', /시트 금액/.test(money.chk) && /다시 계산/.test(money.chk), money.chk.replace(/\s+/g, ' ').slice(0, 120));
  // 열 복사 = 엔진 pasteColumn
  await pg.selectOption('#daySel', '2026-12-05'); await pg.waitForTimeout(200);
  await pg.click('[data-copy="main"]'); await pg.waitForTimeout(200);
  const cp = await pg.evaluate(() => { const B = window.__settleCleanBook(); return { got: window.__lastCopy, exp: OPS.Settle.clean.pasteColumn('main', SettleClean.dayCounts(B, '2026-12-05', 'main'), 0) }; });
  rec('열 복사: 정산 탭에 붙일 글이 엔진 pasteColumn과 같음', cp.got === cp.exp && cp.got.split('\n').length === 16, JSON.stringify(cp.got).slice(0, 60));
  // 직접 지정(1204 D 재실 "시간 없음" 제외 → 인정) → D 재실 +1
  const before = await pg.evaluate(() => SettleClean.dayCounts(window.__settleCleanBook(), '2026-12-05', 'main').D.재실);
  await pg.click('#revWrap summary'); await pg.click('[data-ovr="2026-12-05|main|1204|count"]'); await pg.waitForTimeout(200);
  const after = await pg.evaluate(() => SettleClean.dayCounts(window.__settleCleanBook(), '2026-12-05', 'main').D.재실);
  rec('직접 지정: 기준 제외 행을 "인정"으로 바꾸면 건수에 들어감', after === before + 1, `${before} → ${after}`);
  // 서버 기록(이 기기 저장 흉내)
  const st = await pg.evaluate(() => { const d = JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}'); return { files: Object.keys(d.files || {}).length, runs: (d.runs || []).map(r => r.kind + ':' + r.period + ':' + r.status), results: (d.results || []).length, save: document.getElementById('save').textContent.trim() }; });
  rec('서버 기록: 파일 지문 2개 · 날짜별 실행 2개(본관 · 신관 요약), 원본 파일 · 메모 없음', st.files === 2 && st.runs.length === 2 && st.results === 4 && /저장됨/.test(st.save) && st.runs.every(r => /^clean:2026-12-0[56]:(확인 대기|불일치 있음)$/.test(r)), JSON.stringify(st));
  const memoLeak = await pg.evaluate(() => /14:00 요청|청소 필요 없음/.test(localStorage.getItem('opsSettleLocal:v1') + localStorage.getItem('opsSettleClean:v1')));
  rec('메모 원문은 이 기기 작업 자료 · 서버 기록 어디에도 남지 않음', !memoLeak, String(memoLeak));
  await give(); await pg.waitForTimeout(500);
  const st2 = await pg.evaluate(() => (JSON.parse(localStorage.getItem('opsSettleLocal:v1')).runs || []).length);
  rec('같은 파일 다시 올리기: 실행이 늘지 않음(멱등)', st2 === 2, String(st2));
  // 휴대폰 폭
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.btn, select')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(375): 쪽이 가로로 밀리지 않음(넓은 표는 표 안에서만 밀림) · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-clean-375.png'), fullPage: true }).catch(() => {});
  const p3 = await c2.newPage(); await p3.goto(BASE + 'settle/clean.html?grade=staff'); await p3.waitForTimeout(800);
  const blk = await p3.evaluate(() => { const e = document.getElementById('stBlock'); return e ? e.textContent : ''; });
  rec('프론트 일반 직원: 청소 정산은 권한 없음(주소로 들어와도)', /권한 없음/.test(blk), blk.slice(0, 50));
  // ---- 개인정보 칸(2026-12-07 Ops): 실제 청소표처럼 도어락 비밀번호 · 손님 연락처 칸과 메모 속 전화번호를 넣은 가짜 청소표 ----
  const SECRET = ['4821#', '7731*', '010-5555-1234', '01055551234', '010-7777-8888', '010-3333-4444', 'kakao_guest77'];
  const c3 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(c3); await c3.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  const p4 = await c3.newPage(); const clog = [];
  p4.on('console', m => clog.push(m.text())); p4.on('pageerror', e => clog.push('pageerror: ' + e.message));
  await p4.goto(BASE + 'settle/clean.html?grade=detail'); await p4.waitForTimeout(800);
  const pii = await p4.evaluate(async S => {
    const d = new Date(2026, 11, 7);
    const main = [['', '', d, '', '', '', '', '비번 공지', S[0]], [],
      ['구분', '호수', '객실구분', '청소', '메모', '완료', '담당', '확인', '비번', '연락처', '메신저'],
      ['당일', '1201', 'A', '객실청소', '', '완료', '가짜담당', '', S[0], S[2], S[6]],
      ['', '1203', 'D', '재실청소', '14:00 이불 추가 부탁 ' + S[4], '완료', '', '추가', S[1], S[3], ''],
      ['', '1204', 'C', '전화 ' + S[5], '', '', '', '', '', '', '']];
    const annex = [['', d], [], ['호수', '객실구분', '청소', '메모', '완료', '비번', '연락처'], ['205', 'FS', '객실청소', S[2] + ' 늦은 퇴실', '완료', S[1], S[3]]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(main, { cellDates: true }), '청소표(본관)');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(annex, { cellDates: true }), '청소표(신관)');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true });
    // 1) 버리기 단계만 따로: 엔진에 넘기는 통에 비밀 값이 남지 않음
    const wb2 = XLSX.read(bytes, { type: 'array', cellNF: true }); SettleClean.scrub(wb2);
    const left = JSON.stringify(wb2.SheetNames.map(n => wb2.Sheets[n]));
    // 2) 화면에 올리기
    await window.__settleCleanTake([new File([bytes], '1207 청소표.xlsx')]);
    document.querySelectorAll('details').forEach(x => { x.open = true; });
    await new Promise(r => setTimeout(r, 300));
    const c = document.querySelector('[data-copy="main"]'); if (c) c.click();
    await new Promise(r => setTimeout(r, 200));
    const stores = Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n');
    const hit = where => S.filter(x => where.includes(x) || where.includes(x.replace(/\D/g, '')) && x.replace(/\D/g, '').length >= 8);
    const B = window.__settleCleanBook();
    return { scrub: hit(left), store: hit(stores), screen: hit(document.body.innerText + document.body.innerHTML), copy: hit(String(window.__lastCopy || '')),
      kept: { days: Object.keys(B.days), d: B.days['2026-12-07'] && B.days['2026-12-07'].main ? B.days['2026-12-07'].main.list.map(x => x.room + ':' + x.kind + ':' + x.status).join(',') : '' } };
  }, SECRET);
  const conHit = SECRET.filter(x => clog.join('\n').includes(x));
  rec('개인정보 칸: 엔진에 넘기기 전에 비밀번호 · 연락처 · 메신저 칸을 버리고(필요한 칸만 이름으로 골라 남김) 메모 · 청소 칸 속 전화번호도 가림', pii.scrub.length === 0, pii.scrub.join(',') || '남은 값 없음');
  rec('개인정보 칸: 이 기기 저장 · 서버 기록(흉내)에 비밀번호 · 전화번호가 없음', pii.store.length === 0, pii.store.join(',') || '없음');
  rec('개인정보 칸: 화면 글자(판정 상세 · 확인 필요 펼친 상태)에 없음', pii.screen.length === 0, pii.screen.join(',') || '없음');
  rec('개인정보 칸: 열 복사(내보내기) 글 · console에 없음', pii.copy.length === 0 && conHit.length === 0, (pii.copy.concat(conHit)).join(',') || '없음');
  rec('개인정보 칸을 버려도 셈은 그대로(1201 객실청소 · 1203 재실 시간+추가 = 정비 인정)', /1201:청소:count/.test(pii.kept.d) && /1203:재실:count/.test(pii.kept.d), pii.kept.d);
  const bad = log2.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
