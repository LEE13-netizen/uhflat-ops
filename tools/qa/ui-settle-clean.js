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
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@/, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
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
  await libs(c2); await c2.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  const pg = await c2.newPage(); const log2 = [];
  pg.on('pageerror', e => log2.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('dialog', d => { log2.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForTimeout(1000);
  const give = () => pg.evaluate(async fs2 => { await window.__settleCleanTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files.map(p => [path.basename(p), Array.from(fs.readFileSync(p))]));
  await give(); await pg.waitForTimeout(500);
  // 기본 화면은 OPS 자동(이 시험판 기기엔 OPS 기록이 없음). 청소표 파일 숫자로 보기로 바꿔 na/ 원본과 대조
  const src0 = await pg.textContent('#srcLine');
  rec('기본 화면 = OPS 청소 완료 기록(자동)', /OPS 청소 완료 기록\(자동\)/.test(src0), src0.trim().slice(0, 60));
  await pg.evaluate(() => window.__settleCleanView('file')); await pg.waitForTimeout(300);
  const up = await pg.textContent('#upMsg');
  rec('새 화면: 청소표 2개를 한 번에 올림(본관 · 신관 · 정산 탭)', /1205 청소표/.test(up) && /1206 청소표/.test(up) && /정산 탭/.test(up), up.replace(/\s+/g, ' ').slice(0, 160));
  const src = await pg.textContent('#srcLine');
  rec('새 화면: 어느 자료로 셌는지 표시(청소표 파일)', /자료: 청소표 파일\(대조 보기\) 2일/.test(src), src.trim().slice(0, 80));
  const mine = {};
  for (const d of ['2026-12-05', '2026-12-06']) {
    await pg.selectOption('#daySel', d); await pg.waitForTimeout(200);
    mine[d] = await pg.evaluate(() => ({
      cells: [...document.querySelectorAll('#dayTables table tbody tr:not(.why)')].map(tr => [...tr.querySelectorAll('td')].slice(0, 6).map(td => (td.childNodes[0] && td.childNodes[0].nodeType === 3 ? td.childNodes[0].textContent : (td.querySelector('b') || {}).textContent || '').trim()).join('|')),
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
  // ---- 2026-12-09 건수표 · 청소비(정산 탭 모양, docs/청소정산표-시트모양-설계.md · 결정 99 · 100 · 101 = 가) ----
  await pg.selectOption('#monSel', '2026-12'); await pg.waitForTimeout(200);
  const sh = await pg.evaluate(() => {
    const box = b => document.querySelector(`[data-shbox="${b}"]`), B = window.__settleCleanBook(), C = SettleClean, M = C.month(B, '2026-12');
    const lab = b => [...box(b).querySelectorAll('tbody tr')].map(tr => tr.querySelector('td').childNodes[0].textContent.trim());
    const hd = [...box('main').querySelectorAll('thead th')].map(th => th.textContent.trim()), fc = [...box('main').querySelectorAll('tfoot td')].map(td => td.textContent.trim()), foot = [fc[0], fc[hd.indexOf('5')], fc[hd.indexOf('6')]];
    const dm = b => [...box(b).querySelectorAll('td.bad')].filter(td => /◆/.test(getComputedStyle(td, '::after').content)).length, bad = b => box(b).querySelectorAll('td.bad').length;
    const k = n => Math.round(n / 1000).toLocaleString('ko-KR');
    return { main: lab('main'), annex: lab('annex'), vis: [!box('main').hidden, !box('annex').hidden], foot, footExp: ['일 금액(천 원)', k(C.dayAmount(B, '2026-12-05', 'main')), k(C.dayAmount(B, '2026-12-06', 'main'))],
      dm: [dm('main'), dm('annex')], bad: [bad('main'), bad('annex')], diffTxt: document.getElementById('shDiff').textContent, title: (box('annex').querySelector('td.bad') || {}).title || '',
      cost: [...document.querySelectorAll('#shCost tr')].map(tr => [...tr.children].map(td => td.textContent.trim()).join('|')).join(' / '), err: !!document.querySelector('#shCost .err'), total: Math.round(M.main.total).toLocaleString('ko-KR'), amount: Math.round(M.main.amount).toLocaleString('ko-KR') };
  });
  rec('건수표: 줄 이름 = 정산 탭 이름 칸 그대로("A (청소)" … "D (재실)" · 신관 "Family Suite (청소)" … "Studio Double (재실)"), 본관만 보임',
    sh.main[0] === 'A (청소)' && sh.main[14] === 'D (재실)' && sh.annex[0] === 'Family Suite (청소)' && sh.annex[11] === 'Studio Double (재실)' && sh.vis[0] && !sh.vis[1], `${sh.main.slice(0, 3).join(' · ')} … ${sh.annex[11]} · 보임 ${sh.vis}`);
  rec('건수표: 맨 아래 "일 금액(천 원)" = 엔진 dayAmount(5일 · 6일)', JSON.stringify(sh.foot.slice(0, 3)) === JSON.stringify(sh.footExp), sh.foot.slice(0, 3).join(' · ') + ' / ' + sh.footExp.join(' · '));
  rec('◆ 정산 탭과 다른 칸: 칸마다 ◆ 하나 · 칸에 "정산 탭 n / OPS m" · 위 한 줄에 개수(신관 노쇼 SD 청소 = 2칸)', sh.dm[0] === sh.bad[0] && sh.dm[1] === sh.bad[1] && sh.bad[1] >= 2 && /정산 탭 \d+ \/ OPS \d+/.test(sh.title) && new RegExp('다른 칸 ' + (sh.bad[0] + sh.bad[1]) + '개').test(sh.diffTxt), `◆ ${sh.dm} · ${sh.title} · ${sh.diffTxt.slice(0, 30)}`);
  rec('청소비: 정산 탭 [청소비] 줄 순서(구분 · 건수 · 금액 · 단가 → 관리비 · 금액 · 합계), 금액 = 엔진 월 금액 · 합계 = 엔진 월 청소비', /^구분\|건수\|금액\|단가 \/ A \(청소\)\|/.test(sh.cost) && /관리비\|\|/.test(sh.cost) && sh.cost.includes('금액||' + sh.amount + '|') && sh.cost.includes('합계(관리비 포함)||' + sh.total + '|') && !sh.err, sh.cost.slice(0, 90));
  await pg.click('[data-shb="annex"]'); await pg.waitForTimeout(200);
  const sh2 = await pg.evaluate(() => ({ vis: [!document.querySelector('[data-shbox="main"]').hidden, !document.querySelector('[data-shbox="annex"]').hidden], cost: document.getElementById('shCost').textContent, pr: document.querySelector('[data-shb="annex"]').getAttribute('aria-pressed') }));
  rec('[신관] 누르면 신관 건수표 · 신관 청소비(눌린 단추 표시)', !sh2.vis[0] && sh2.vis[1] && /신관/.test(sh2.cost) && sh2.pr === 'true', JSON.stringify(sh2.vis));
  await pg.click('[data-shb="main"]'); await pg.click('[data-shday="2026-12-05"]'); await pg.waitForTimeout(300);
  rec('건수표 날짜(5일) 누르면 「그날 상세」가 그 날짜로', await pg.inputValue('#daySel') === '2026-12-05', await pg.inputValue('#daySel'));
  // CSV 2개
  const dls = []; pg.on('download', d => dls.push(d));
  await pg.click('#shCsv'); await pg.waitForTimeout(800);
  const csvs = []; for (const d of dls) { try { csvs.push(fs.readFileSync(await d.path(), 'utf8')); } catch (e) {} }
  rec('[CSV] 2개: 건수표(동 · 객실구분(종류) · 날짜 · 계) · 청소비(구분 · 건수 · 금액 · 단가 · 합계) — 호수 · 이름 없음', csvs.length === 2 && /객실구분\(종류\)/.test(csvs[0]) && /"계"/.test(csvs[0]) && /A \(청소\)/.test(csvs[0]) && /합계/.test(csvs[1]) && /단가/.test(csvs[1]) && !/1201|1203/.test(csvs.join('')), `${csvs.length}개 · ${dls.map(d => d.suggestedFilename()).join(', ')}`);
  // 인쇄: 두 동 모두 · 자료 · 시각 줄 · 날짜 단추 없음
  await pg.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; window.__prCls = document.body.classList.contains('prsheet'); }; });
  await pg.click('#shPrint'); await pg.waitForTimeout(300);
  const pr = await pg.evaluate(() => { const e = document.getElementById('printSheet'); return { n: window.__printed, cls: window.__prCls, h: [...e.querySelectorAll('h2')].map(x => x.textContent), src: /자료: 청소표 파일/.test(e.textContent), btn: e.querySelectorAll('button').length, pb: e.querySelectorAll('.pb').length, sum: /합계\(관리비 포함\)/.test(e.textContent) }; });
  rec('[인쇄]: 본관 · 신관 한 장씩(쪽 나눔) · 자료 · 인쇄 시각 줄 · 청소비 합계 · 누르는 단추 없음', pr.n === 1 && pr.cls && pr.h.length === 2 && /본관/.test(pr.h[0]) && /신관/.test(pr.h[1]) && pr.src && pr.btn === 0 && pr.pb === 1 && pr.sum, JSON.stringify(pr));
  // 휴대폰: 날짜 하나씩 세로표 + ◀ ▶
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  const phv = await pg.evaluate(() => ({ grid: getComputedStyle(document.getElementById('monTables')).display, phone: getComputedStyle(document.getElementById('shPhone')).display, txt: document.getElementById('shPhone').textContent.replace(/\s+/g, ' ') }));
  await pg.click('[data-mday="1"]'); await pg.waitForTimeout(200);
  const ph2 = await pg.evaluate(() => document.querySelector('#shPhone .phnav b').textContent);
  rec('휴대폰: 가로 31칸 표 대신 날짜 하나씩(객실구분 · 건수 · 금액 · 이날 합계) · ▶로 다음 날', phv.grid === 'none' && phv.phone === 'block' && /2026-12-05/.test(phv.txt) && /A \(청소\)/.test(phv.txt) && /이날 합계/.test(phv.txt) && /2026-12-06/.test(ph2), `${phv.txt.slice(0, 60)} → ${ph2}`);
  await pg.setViewportSize({ width: 1280, height: 900 }); await pg.waitForTimeout(200);
  // 휴대폰 폭
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.btn, select')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(375): 쪽이 가로로 밀리지 않음(넓은 표는 표 안에서만 밀림) · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-clean-375.png'), fullPage: true }).catch(() => {});
  const p3 = await c2.newPage(); await p3.goto(BASE + 'settle/clean.html?grade=staff'); await p3.waitForTimeout(800);
  const blk = await p3.evaluate(() => { const e = document.getElementById('stBlock'); return e ? e.textContent : ''; });
  rec('프론트 일반 직원: 청소 정산 열림(2026-12-08 결정 82 = 가 · DB 규칙 0043 — 프론트 전원)', !blk, blk.slice(0, 50) || '막힘 없음');
  const pN = await c2.newPage(); await pN.goto(BASE + 'settle/clean.html?grade=none'); await pN.waitForTimeout(800);
  const blk4 = await pN.evaluate(() => (document.getElementById('stBlock') || {}).textContent || '');
  rec('권한 없는 계정(키핑 · 시설): 청소 정산 권한 없음', /권한 없음/.test(blk4), blk4.slice(0, 40));
  // ---- 개인정보 칸(2026-12-07 Ops): 실제 청소표처럼 도어락 비밀번호 · 손님 연락처 칸과 메모 속 전화번호를 넣은 가짜 청소표 ----
  const SECRET = ['4821#', '7731*', '010-5555-1234', '01055551234', '010-7777-8888', '010-3333-4444', 'kakao_guest77'];
  const c3 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(c3); await c3.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  const p4 = await c3.newPage(); const clog = [];
  p4.on('console', m => clog.push(m.text())); p4.on('pageerror', e => clog.push('pageerror: ' + e.message));
  await p4.goto(BASE + 'settle/clean.html?grade=detail'); await pN.waitForTimeout(800);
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
    const B = window.__settleCleanFile();
    return { scrub: hit(left), store: hit(stores), screen: hit(document.body.innerText + document.body.innerHTML), copy: hit(String(window.__lastCopy || '')),
      kept: { days: Object.keys(B.days), d: B.days['2026-12-07'] && B.days['2026-12-07'].main ? B.days['2026-12-07'].main.list.map(x => x.room + ':' + x.kind + ':' + x.status).join(',') : '' } };
  }, SECRET);
  const conHit = SECRET.filter(x => clog.join('\n').includes(x));
  rec('개인정보 칸: 엔진에 넘기기 전에 비밀번호 · 연락처 · 메신저 칸을 버리고(필요한 칸만 이름으로 골라 남김) 메모 · 청소 칸 속 전화번호도 가림', pii.scrub.length === 0, pii.scrub.join(',') || '남은 값 없음');
  rec('개인정보 칸: 이 기기 저장 · 서버 기록(흉내)에 비밀번호 · 전화번호가 없음', pii.store.length === 0, pii.store.join(',') || '없음');
  rec('개인정보 칸: 화면 글자(판정 상세 · 확인 필요 펼친 상태)에 없음', pii.screen.length === 0, pii.screen.join(',') || '없음');
  rec('개인정보 칸: 열 복사(내보내기) 글 · console에 없음', pii.copy.length === 0 && conHit.length === 0, (pii.copy.concat(conHit)).join(',') || '없음');
  rec('개인정보 칸을 버려도 셈은 그대로(1201 객실청소 · 1203 재실 시간+추가 = 정비 인정)', /1201:청소:count/.test(pii.kept.d) && /1203:재실:count/.test(pii.kept.d), pii.kept.d);
  // ---- OPS 자동(기본): 가짜 OPS 완료 기록(개인정보 없음)으로 자동 계산 = 손 계산 · 단가 바뀐 날 경계 · 기록 없는 날 = 확인 필요 ----
  const c5 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(c5); await c5.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  const p5 = await c5.newPage(); const log5 = []; p5.on('pageerror', e => log5.push(e.message));
  await p5.goto(BASE + 'settle/clean.html?grade=detail'); await p5.waitForTimeout(600);
  const ym = await p5.evaluate(() => { const t = new Date(Date.now() + 9 * 3600e3); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() - 1); return t.toISOString().slice(0, 7); });   // 지난달(모든 날이 지난 날)
  const d1 = ym + '-10', d2 = ym + '-11', d3 = ym + '-12';
  await p5.evaluate(([d1, d2]) => {
    const st = (kind, rtype) => ({ at: 1, by: '시험', uid: 'u1', role: 'HK', kind, rtype });
    const svc = {}, put = (d, id, o) => { svc[d + '__' + id] = Object.assign({ date: d, roomId: id }, o); };
    put(d1, 'main-1201', { done: st('객실청소', 'A') });
    put(d1, 'main-1202', { cleaned: Object.assign(st('객실청소', 'A(4인실)'), { dirty: true }) });   // 퇴실: done 없이 cleaned만 → 인정 · 2026-12-14 결정 231 퇴실 더티룸(청소 끝 도장) → 객실청소 1 + 배달 1
    put(d1, 'main-1203', { done: Object.assign(st('재실청소', 'D'), { dirty: true }) });   // 예전 재실 더티룸 기록(결정 231 전) → 재실 청소 1 + 배달 1 = D 재실 2회 — 지난 기록도 그대로 셈
    put(d1, 'main-1204', { reply: { type: 'refuse' } });                      // 청소 X → 정비X
    put(d1, 'main-1205', { done: { at: 1, by: '시험', uid: 'u1', role: 'HK' } }); // 종류 칸 없음(기록 형식 전) → 확인 필요
    put(d1, 'main-1206', { done: st('', 'C') });                              // 종류 "" → 확인 필요
    put(d1, 'main-1207', { co: { at: 1 } });                                  // 퇴실만, 완료 없음 → 확인 필요
    put(d1, 'main-1208', { done: st('', 'A') });
    put(d1, 'main-1209', { done: Object.assign(st('', 'A'), { dirty: true }) });   // 준비완료 + 더티룸 표시 → 빼지 않고 확인 필요(nokind)                              // 결정 455 = 가: 그날 청소표 종류 준비완료 → 정비X "준비완료 · 청구 없음"(확인 필요 아님, 0원)
    put(d1, 'annex-101', { done: Object.assign(st('전체재실', 'FS(4인실)'), { dirty: true }) });   // 신관 더티룸 → 신관 배달 1(신관 배달 정산이 꺼져 있으면 확인 필요)
    put(d2, 'main-1201', { done: st('객실청소', 'A') });
    const dels = { x1: { date: d1, roomId: 'main-1203', b: 'main', done: { at: 1 } }, x2: { date: d1, roomId: 'main-1201', b: 'main', cancel: { at: 1 } }, x3: { date: d1, roomId: 'annex-101', b: 'annex', done: { at: 1 } } };
    const rooms = {}; ['1201', '1202', '1203', '1204', '1205', '1206', '1207', '1208', '1209'].forEach(n => { rooms['main-' + n] = { b: 'main', no: n, type: '' }; }); rooms['annex-101'] = { b: 'annex', no: '101', type: 'FS' };
    localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(svc));
    localStorage.setItem('opsFrame:v1:deliveries', JSON.stringify(dels));
    localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify({ [d1]: { cleanSheet: { 'main-1208': '준비완료', 'main-1209': '준비완료', 'main-1206': '객실청소', 'main-1201': '객실청소', 'main-1202': '객실청소', 'main-1203': '재실청소', 'main-1204': '재실청소', 'main-1205': '객실청소', 'main-1207': '객실청소', 'annex-101': '전체재실' } }, [d2]: { cleanSheet: { 'main-1201': '객실청소', 'annex-101': '재실청소' } } }));   // 청소표 연동 종류(1206은 준비완료 아님 → 그대로 확인 필요)
    localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms } }));
    // 단가 · 업체 = 정산 기준값 한 곳(서버 settle_config, 시험판은 이 기기 opsSettleLocal:v1:cfg)
    localStorage.setItem('opsSettleLocal:v1:cfg', JSON.stringify({ clean_vendor: '가짜업체', clean_prices: { hist: [{ from: d2, prices: { main: { A: { 청소: 30000, 재실: 15000 } } }, by: '시험', at: 1 }], delivOn: { main: true, annex: false } } }));
  }, [d1, d2]);
  await p5.evaluate(m => window.__settleCleanLoad(m), ym); await p5.waitForTimeout(500);
  const auto = await p5.evaluate(([d1, d2, d3]) => {
    const B = window.__settleCleanOps(), C = SettleClean, D = OPS.Settle.clean.DEFAULT_PRICES;
    const m1 = C.dayCounts(B, d1, 'main'), a1 = C.dayCounts(B, d1, 'annex'), m2 = C.dayCounts(B, d2, 'main');
    return { mA: m1.A.청소, mD: m1.D.재실, aFS: a1['Family Suite'].전체, m2A: m2.A.청소,
      amt1: C.dayAmount(B, d1, 'main'), hand1: 2 * D.main.A.청소 + 3 * D.main.D.재실,     // A 청소 2 + D 재실 3(재실 청소 1 + 더티룸 배달 2(재실 1203 · 퇴실 1202) = D 재실 단가, 불출 완료는 안 셈) — d1은 새 단가 전(기본 단가)
      amt2: C.dayAmount(B, d2, 'main'), hand2: 30000,                                     // d2부터 새 판(A 청소 30,000)
      amtA: C.dayAmount(B, d1, 'annex'), handA: D.annex['Family Suite'].청소,              // 신관 배달은 기본 꺼짐
      need: C.needs(B, d1).map(x => x.code).sort().join(','), x: B.days[d1].main.list.filter(x => x.status === 'skip').length, ready: B.days[d1].main.list.filter(x => x.ready).map(x => x.room + ':' + x.reason).join(','), tile: document.getElementById('dayGrid') ? document.getElementById('dayGrid').textContent : '',
      d3: !B.days[d3], src: document.getElementById('srcLine').textContent, vendor: document.getElementById('vendor').textContent };
  }, [d1, d2, d3]);
  rec('OPS 자동: 완료 기록으로 건수(퇴실 cleaned만 있어도 인정, 퇴실 더티룸(청소 끝 도장) = 객실청소 1 + 배달 1 · 예전 재실 더티룸 = D 재실 2회, 불출 완료는 안 셈)', auto.mA === 2 && auto.mD === 3 && auto.aFS === 1 && auto.m2A === 1, JSON.stringify({ A: auto.mA, D: auto.mD, FS: auto.aFS, d2A: auto.m2A }));
  rec('OPS 자동: 금액 = 손 계산(그날 단가 × 건수)', auto.amt1 === auto.hand1 && auto.amtA === auto.handA, `${auto.amt1} = ${auto.hand1} · 신관 ${auto.amtA} = ${auto.handA}`);
  rec('단가 바뀐 날 경계: 새 판 적용 시작일부터만 새 단가', auto.amt2 === auto.hand2 && auto.amt1 !== auto.amt2 * 2, `${d1} ${auto.amt1} · ${d2} ${auto.amt2}`);
  rec('추측 안 함: 종류 없는 완료 · 종류 "" · 완료 없는 퇴실 · 신관 더티룸(신관 배달 정산 꺼짐) = 확인 필요, 청소 X = 정비X', auto.need === 'annexdirty,nokind,nokind,nokind,open' && auto.x === 2, `${auto.need} · 정비X ${auto.x}`);
  rec('결정 455: 준비완료 방 완료 = 확인 필요 아님 · 정비X "준비완료 · 청구 없음" · 금액 0(위 손 계산 그대로) · 더티룸 표시가 있으면 확인 필요로 남김(1209)', auto.ready === '1208:준비완료 · 청구 없음' && auto.x === 2 && auto.amt1 === auto.hand1, `${auto.ready} · 정비X ${auto.x}`);
  const dv = await p5.evaluate(d1 => { const B = window.__settleCleanOps(), C = SettleClean, D = OPS.Settle.clean.DEFAULT_PRICES; const auto = C.delivery(B, d1, 'main'), annOff = C.delivery(B, d1, 'annex'), amtOff = C.dayAmount(B, d1, 'annex');
    B.delivOn.annex = true; const annOn = C.delivery(B, d1, 'annex'), amtOn = C.dayAmount(B, d1, 'annex'), want = D.annex['Family Suite'].청소 + D.annex.배달; B.delivOn.annex = false;
    B.delivery[d1] = { main: 3 }; const man = C.delivery(B, d1, 'main'); delete B.delivery[d1]; return { auto, annOff, amtOff, annOn, amtOn, want, man }; }, d1);
  const dflt = await p5.evaluate(() => { const C = SettleClean, d = C.DELIV_DEFAULT(), b = C.emptyBook(); return { on: d.annex === true && d.main === true, file: C.delivOn(b, 'annex'), stored: (window.__settleCleanOps().delivOn || {}).annex }; });
  rec('신관 배달 정산 기본값 = 켜짐(OPS 자동, 저장된 값이 없을 때, 대표 결정 73) · 저장된 "꺼짐"은 그대로 · 청소표 파일 대조는 na/ 기본값(꺼짐)', dflt.on === true && dflt.file === false && dflt.stored === false, JSON.stringify(dflt));
  rec('더티룸: 본관 배달 = 표시 2(재실 1203 예전 기록 + 퇴실 1202 청소 끝 도장, 불출 완료 2건과 무관) · 신관 = 표시 1 → 신관 배달 정산 꺼짐이면 0(확인 필요) · 켜면 배달 1(신관 배달 단가) · "실제" 직접 입력 3이 우선', dv.auto === 2 && dv.annOff === 0 && dv.annOn === 1 && dv.amtOn === dv.want && dv.amtOn > dv.amtOff && dv.man === 3, JSON.stringify(dv));
  rec('기록 없는 날 = 숫자 없음 + 확인 필요 표시, 업체 이름은 설정 한 곳에서', auto.d3 && /기록 없는 날 \d+일 = 확인 필요/.test(auto.src) && /가짜업체/.test(auto.vendor), auto.src.replace(/\s+/g, ' ').slice(0, 90));
  await p5.selectOption('#daySel', d3); await p5.waitForTimeout(200);
  const d3t = await p5.textContent('#dayTables');
  rec('기록 없는 날 화면: "OPS 청소 완료 기록이 없습니다 — 확인 필요"', /기록이 없습니다 — 확인 필요/.test(d3t), d3t.trim().slice(0, 60));
  const st3 = await p5.textContent('#steps');
  await p5.selectOption('#daySel', d1); await p5.waitForTimeout(200);
  const st1 = await p5.textContent('#steps');
  rec('다음 할 일 줄: ① 날짜 → ② 확인 필요(그날 건수 · 기록 없는 날 안내) → ③ 복사', /① 날짜 고르기/.test(st1) && /확인 필요 5건 보기/.test(st1) && /③ 「그날 상세」에서 복사/.test(st1) && /기록 없는 날 — 청소표로 확인/.test(st3), st1.replace(/\s+/g, ' ').slice(0, 90));
  // 새 단가 저장 = 새 판 덧붙임(지난 판 유지)
  await p5.selectOption('#daySel', d2); await p5.waitForTimeout(200);
  await p5.click('#priceWrap > summary'); await p5.waitForTimeout(200);   // 결정 436: 단가 · 관리비 · 업체는 접혀 있음 — 직원처럼 한 번 눌러 펼친 뒤 고친다
  await p5.fill('#priceFrom', d3); await p5.fill('[data-price="main|A|청소"]', '31000'); await p5.click('#priceSave'); await p5.waitForTimeout(600);
  const ph = await p5.evaluate(([d2, d3]) => { const doc = JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg')).clean_prices; return { n: doc.hist.length, froms: doc.hist.map(h => h.from).sort().join(','), a: doc.hist.find(h => h.from === d3).prices.main.A.청소, deliv: JSON.stringify(doc.delivOn), prop: Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:property'))).join(',') }; }, [d2, d3]);
  rec('새 단가 저장: 정산 기준값(clean_prices)에 적용 시작일부터의 새 판으로 덧붙임(지난 판 · 배달 켜짐 그대로, 객실 설정 문서에는 안 씀)', ph.n === 2 && ph.froms === [d2, d3].join(',') && ph.a === 31000 && ph.deliv === '{"main":true,"annex":false}' && ph.prop === 'main', JSON.stringify(ph));
  await p5.fill('#vendorIn', ''); await p5.click('#vendorSave'); await p5.waitForTimeout(300);
  const vEmpty = await p5.textContent('#priceMsg');
  await p5.fill('#vendorIn', '가짜업체2'); await p5.click('#vendorSave'); await p5.waitForTimeout(600);
  const vAfter = await p5.evaluate(() => ({ cfg: JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg')).clean_vendor, head: document.getElementById('vendor').textContent }));
  rec('업체 이름: 빈칸은 저장 안 함(안내) · 저장하면 정산 기준값(clean_vendor)과 제목에 반영', /업체 이름을 적어 주세요/.test(vEmpty) && vAfter.cfg === '가짜업체2' && /가짜업체2/.test(vAfter.head), `${vEmpty.trim()} · ${JSON.stringify(vAfter)}`);
  const runs5 = await p5.evaluate(() => (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).filter(r => r.kind === 'clean').map(r => r.period + ':' + r.status));
  rec('OPS 자동 기록 저장: 지난 날 요약만(건수 · 금액), 같은 결과는 다시 저장 안 함', runs5.length >= 2 && runs5.some(r => /-10:확인 대기/.test(r)), runs5.join(' '));
  const mt = await p5.evaluate(() => {
    const labels = { main: ['A', 'B-1(4인실)', 'b', 'C ', 'D(2인실)', 'E', ''], annex: ['FS(4인실)', 'Family Twin', 'st', 'Studio Double', 'SD', 'XX'] }, out = [];
    ['main', 'annex'].forEach(b => {
      const aoa = [['', new Date(2026, 0, 1)], [], ['호수', '객실구분', '청소', '메모', '완료']].concat(labels[b].map((t, i) => [String(1100 + i), t, '객실청소', '', '완료']));
      const r = OPS.Settle.clean.parseCleanSheet(OPS.Settle.cleanTab.names(XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }), b, XLSX), b);
      labels[b].forEach((t, i) => { const row = r.list.find(x => x.room === String(1100 + i)); out.push([b, t, row ? row.type : null, SettleClean.mapType(b, t)]); });
    });
    return out;
  });
  rec('객실구분 맞추기 = 엔진 청소표 읽기와 같은 규칙(13가지 표기)', mt.every(x => (x[2] || null) === (x[3] || null)) && mt.find(x => x[1] === 'Studio Double')[3] === 'Studio Double', mt.filter(x => (x[2] || null) !== (x[3] || null)).map(x => x.join(':')).join(' ') || mt.map(x => x[3] || '-').join(','));
  // 옮기기(#121 → #127): 기준값이 비어 있고 예전 자리(property "cleanPrices")에 값이 있으면 읽어 보여 주고, [옮기기] 1번으로 기준값에 넣는다. 예전 값은 지우지 않는다(가짜 단가 · 가짜 업체)
  await p5.evaluate(d2 => {
    localStorage.removeItem('opsSettleLocal:v1:cfg');
    const pr = JSON.parse(localStorage.getItem('opsFrame:v1:property'));
    pr.cleanPrices = { vendor: '예전업체', delivOn: { main: true, annex: false }, hist: [{ from: d2, prices: { main: { A: { 청소: 32000, 재실: 16000 } } }, by: '시험', at: 1 }] };
    localStorage.setItem('opsFrame:v1:property', JSON.stringify(pr));
  }, d2);
  await p5.evaluate(m => window.__settleCleanLoad(m), ym); await p5.waitForTimeout(500);
  const lg1 = await p5.evaluate(d2 => ({ box: !document.getElementById('legacyBox').hidden, head: document.getElementById('vendor').textContent, amt: SettleClean.dayAmount(window.__settleCleanOps(), d2, 'main') }), d2);
  await p5.click('#legacyMove'); await p5.waitForTimeout(600);
  const lg2 = await p5.evaluate(() => { const c = JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg') || '{}'), pr = JSON.parse(localStorage.getItem('opsFrame:v1:property')); return { vendor: c.clean_vendor, n: c.clean_prices && c.clean_prices.hist.length, kept: !!(pr.cleanPrices && pr.cleanPrices.vendor === '예전업체' && pr.cleanPrices.hist.length === 1), box: !document.getElementById('legacyBox').hidden, msg: document.getElementById('priceMsg').textContent }; });
  rec('옮기기: 기준값이 비면 예전 자리 단가 · 업체를 읽어 보여 줌(단가 0이 아님) → [옮기기] 1번 → 기준값에 들어가고 예전 값은 그대로', lg1.box && /예전업체/.test(lg1.head) && lg1.amt === 32000 && lg2.vendor === '예전업체' && lg2.n === 1 && lg2.kept && !lg2.box && /옮겼습니다/.test(lg2.msg), JSON.stringify({ lg1, lg2 }).slice(0, 160));
  rec('OPS 자동 화면 오류 없음', log5.length === 0, log5.slice(0, 2).join(' | ') || '0');
  const bad = log2.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
