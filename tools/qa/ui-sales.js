// 월정산 ① 월 매출(2026-12-02): 예약표 올리기 → 플랫폼 + 기타 결제 · 특이사항 · 관리자만 · 객실 현황 안 바뀜 · 보고서 복사 · 휴대폰
// 시험 파일: sales-fixture.py(가짜 자료). 기대값은 그 파일을 만들 때 정한 금액
const { open, chromium } = require('./ui-common.js');
const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const FX = { name: '예약표_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fs.readFileSync(process.env.S + '/sales/예약표_시험.xlsx') };
const go = page => page.evaluate(() => { const b = document.querySelector('[data-tab="naudit"]'); if (b) b.click(); return !!b; });
const ls = (page, c) => page.evaluate(c => JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'), c);
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T09:00:00+09:00' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  rec('관리자: 월정산 메뉴', await go(page), '');
  await page.waitForTimeout(500);
  // 처음: 매출 없음 안내 · 11월(10일까지는 지난달)
  const empty = await page.evaluate(() => (document.querySelector('.sl-empty') || {}).textContent || '');
  rec('예약표 전: 11월 매출 없음 안내', /11월 매출이 없습니다/.test(empty) && /객실 현황을 바꾸지 않습니다/.test(empty), empty.slice(0, 60));
  const daysBefore = JSON.stringify(await ls(page, 'roomDays')), propBefore = JSON.stringify(await ls(page, 'property'));
  await page.setInputFiles('#slFile', [FX]);
  await page.waitForFunction(() => document.querySelector('.sl-t'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  { const o = await page.evaluate(() => { const d = document.getElementById('slFileD'); return d ? { open: d.open, t: d.querySelector('summary').textContent } : null; });
    rec('연동 자료가 없는 달: 올린 파일 숫자는 접혀 있고 언제 올린 것인지 보임(결정 319)', !!o && !o.open && /11월 매출 12\/2 09:00에 올린 파일 기준/.test(o.t), JSON.stringify(o)); }
  await page.click('#slFileD > summary'); await page.waitForTimeout(200);
  const v = await page.evaluate(() => ({
    verdict: ((document.querySelector('.sl-hv') || {}).textContent || '') + ' / ' + ((document.querySelector('.sl-hx') || {}).textContent || ''),
    kpi: [...document.querySelectorAll('.sl-hs dd:first-of-type')].map(x => x.textContent), seg: [...document.querySelectorAll('.sl-bar2.tall .sl-seg')].map(x => x.dataset.ch + ':' + x.textContent), segBg: [...document.querySelectorAll('.sl-bar2.tall .sl-seg')].map(x => x.dataset.ch + '=' + getComputedStyle(x).backgroundColor.replace(/\s/g, '')).join(' '),
    swBg: [...document.querySelectorAll('.sl-legend li')].map(li => li.textContent + '=' + getComputedStyle(li.querySelector('.sl-sw')).backgroundColor.replace(/\s/g, '')).join(' '), segInk: [...document.querySelectorAll('.sl-bar2.tall .sl-seg b')].map(b => getComputedStyle(b).color.replace(/\s/g, '')).join(' '),
    bld: [...document.querySelectorAll('.sl-bldt tr')].map(tr => [...tr.cells].map(td => (td.childNodes[0] || {}).textContent.trim()).join('|')), bldH: ([...document.querySelectorAll('.sl-card h2')].map(h => h.textContent).find(t => /^본관 · 신관/.test(t)) || ''),
    miscB: [...document.querySelectorAll('.sl-mb')].map(x => x.textContent).join(' / '), cardOrder: [...document.querySelectorAll('.sl-card h2')].map(h => h.textContent.split(' ')[0]).join(','), legend: [...document.querySelectorAll('.sl-legend li')].map(x => x.textContent).join(','),
    rows: [...document.querySelectorAll('.sl-t tbody tr')].map(tr => [...tr.cells].slice(0, 4).map(td => td.textContent.trim().replace(/%.*/, '%')).join('|')),
    foot: [...document.querySelectorAll('.sl-t tfoot tr')].map(tr => [...tr.cells].map(td => td.textContent.trim()).join('|')),
    notes: [...document.querySelectorAll('.sl-notes li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
    misc: [...document.querySelectorAll('.sl-card h2')].map(h => h.textContent).find(t => /^기타 결제/.test(t)) + ' | ' + ((document.querySelector('.sl-mlist') || {}).textContent || ''),
    msg: (document.querySelector('.na-msg') || {}).textContent || '',
    basis: (document.querySelector('.sl-basis') || {}).textContent || '',
    order: [...document.querySelectorAll('.sl-sec')].map(h => h.textContent.slice(0, 12))
  }));
  rec('한눈 숫자: 총 매출 억·만 단위 + 정확한 원', v.verdict === '235만원 / 2,347,390원', v.verdict);
  rec('객실 매출 · 기타 결제 · 확인할 것', v.kpi.join('|') === '229만원|6만원|5건', v.kpi.join('|'));
  const book = await page.evaluate(() => (document.querySelector('.sl-book') || {}).innerText || '');
  rec('판매·단가 한 줄: 월 집계표 값이 없는 시트 → 금액 칸 기준(0원 연박 칸 포함)이라고 밝힘', /판매 \d+박/.test(book) && /1박 평균 [\d,]+원/.test(book) && /금액 칸 기준/.test(book), book.replace(/\s+/g, ' ').slice(0, 90));
  rec('플랫폼 비중 막대: 예약표 색표 순서(고정), 넓은 칸만 비중 글자 · 범례', v.seg.join(' ') === '아고다:41% 부킹닷컴:20% 트립닷컴: 익스피디아:26% 디다트래블: 그 밖:' && v.legend === '아고다,부킹닷컴,트립닷컴,익스피디아,디다트래블,그 밖', v.seg.join(' ') + ' / ' + v.legend);
  // 2026-12-03: 플랫폼 색 = 예약표 칸 색 그대로
  rec('플랫폼 색 = 예약표 칸 색(아고다 EA9999 · 부킹닷컴 6D9EEB · 트립닷컴 45818E · 익스피디아 F6B26B · 디다트래블 8E7CC3)', /아고다=rgb\(234,153,153\)/.test(v.segBg) && /부킹닷컴=rgb\(109,158,235\)/.test(v.segBg) && /트립닷컴=rgb\(69,129,142\)/.test(v.segBg) && /익스피디아=rgb\(246,178,107\)/.test(v.segBg) && /디다트래블=rgb\(142,124,195\)/.test(v.segBg), v.segBg);
  rec('범례 색 점도 같은 색 · 밝은 색 위 비중 글자는 어두운 글자', /아고다=rgb\(234,153,153\)/.test(v.swBg) && /부킹닷컴=rgb\(109,158,235\)/.test(v.swBg) && v.segInk.split(' ').every(c => c === 'rgb(11,11,11)'), v.swBg.slice(0, 80) + ' / ' + v.segInk);
  // 2026-12-03: 본관 · 신관 따로(예약표 각 시트의 월 집계표 순서)
  rec('본관 · 신관 표: 달성매출은 동별 금액, 월 집계표 값이 없는 시트는 "—"', /12\/2 09:00에 올린 파일 기준/.test(v.bldH) && !/같은 값/.test(v.bldH) && v.bld[0] === '항목|본관|신관|합계' && v.bld[1] === '달성매출|400,000|1,947,390|2,347,390' && v.bld[2] === '판매가능 객실|—|—|—' && v.bld[5] === 'ADR|—|—|—' && v.bld.length === 7, v.bld.join(' / '));
  rec('기타 결제 항목마다 본관 · 신관 금액', /본관 — · 신관 [\d,]+/.test(v.miscB), v.miscB);
  rec('카드 순서: 정산 마감 → (접힌 올린 파일 숫자) 본관 · 신관 → 특이사항 → 플랫폼 비중 → 기타 결제', /^정산,본관,특이사항,플랫폼,기타/.test(v.cardOrder), v.cardOrder);
  rec('플랫폼 표: 본관·신관·합계, 큰 것부터(취소 수수료 = 아고다)', v.rows[0] === '아고다|—|937,390|937,390' && v.rows[2] === '부킹닷컴|250,000|200,000|450,000' && v.rows.some(r => /^미확인\|/.test(r)), v.rows.join(' / '));
  rec('합계 줄: 객실 · 기타 결제 · 총 매출(동별)', v.foot.join(' / ') === '객실 매출|400,000|1,887,390|2,287,390| / 기타 결제|0|60,000|60,000| / 총 매출|400,000|1,947,390|2,347,390|', v.foot.join(' / '));
  rec('기타 결제 항목 막대(코멘트로 항목 분류)', /^기타 결제 2건 · 60,000원/.test(v.misc) && /카드키 분실/.test(v.misc) && /레이트 체크아웃/.test(v.misc), v.misc.replace(/\s+/g, ' ').slice(0, 80));
  // 2026-12-02: 합계 수식 알림을 월 집계표(고칠 것)와 일별 줄(확인·참고)로 나눔. 시험 예약표에는 일별 줄 수식만 있다
  const want = [/고칠 것.*플랫폼을 알 수 없는 칸 1칸 50,000원.*307호 11\/14/, /확인.*일별 색 합계 줄\(8~13행\).*객실 행\(6~13행\).*1칸 70,000원.*월 집계표 수식은 찾지 못했습니다/, /확인.*색과 코멘트 채널이 다른 칸.*305호 11\/10/, /확인.*다음 달까지 이어진.*308호 11\/30~12\/1/, /확인.*코멘트로 플랫폼을 정한 칸.*306호/, /참고.*아고다 · 취소 수수료 487,390원/];
  rec('특이사항: 고칠 것 → 확인 → 참고 순서, 호수·날짜·금액', want.every((re, i) => re.test(v.notes[i] || '')) && v.notes.length === 6, v.notes.map(n => n.slice(0, 40)).join(' / '));
  rec('① 정산 마감이 ② 시설·컴플레인 기록보다 위', v.order.length === 2 && /^① 11월 정산 마감/.test(v.order[0]) && /^② 시설·컴플레인 기록/.test(v.order[1]), v.order.join(' | '));
  rec('기준 줄: 파일 · 올린 시각 · 기준 설명', /예약표_시험\.xlsx/.test(v.basis) && /칸 색/.test(v.basis), v.basis.slice(0, 90));
  const daysAfter = JSON.stringify(await ls(page, 'roomDays')), propAfter = JSON.stringify(await ls(page, 'property'));
  rec('월정산에서 올린 예약표는 객실 현황을 바꾸지 않음', daysBefore === daysAfter && propBefore === propAfter && /객실 현황은 바꾸지 않았습니다/.test(v.msg), v.msg.slice(0, 80));
  const sm = await ls(page, 'salesMonth');
  const txt = JSON.stringify(sm);
  rec('저장: 달별(10·11월) 합계만 · 예약번호·코멘트 원문 없음', Object.keys(sm).sort().join(',') === '2026-10,2026-11' && !/1800000001|시험\\n|예약 번호/.test(txt) && sm['2026-11'].annex && sm['2026-11'].main, Object.keys(sm).join(','));
  // 같은 파일 다시 → 같은 숫자(중복 없음)
  await page.setInputFiles('#slFile', [FX]); await page.waitForTimeout(1500);
  const again = await page.evaluate(() => document.querySelector('.sl-hv').textContent + ' / ' + document.querySelector('.sl-hx').textContent);
  rec('같은 예약표 다시 올림: 숫자 그대로(두 번 더하지 않음)', again === v.verdict, again);
  // ---- 정산 마감(2026-12-03): 차수별 숫자 보관 · 마감 뒤 바뀐 것 · 올리기 이력 ----
  const closes = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:salesClose') || '{}')).map(([id, c]) => Object.assign({ id }, c)).sort((a, b2) => a.n - b2.n));
  const stateTxt = () => page.evaluate(() => ((document.querySelector('.sl-state') || {}).innerText || '').replace(/\s+/g, ' '));
  const lg = await page.evaluate(() => ({ n: (JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth'))['2026-11'].log || []).length, t: ((document.querySelector('.sl-log summary') || {}).innerText || '') }));
  rec('올리기 이력: 숫자가 바뀐 올리기만 남김(처음 1건, 같은 파일 다시 올림은 안 남김)', lg.n === 1 && /바뀐 이력 1건/.test(lg.t), JSON.stringify(lg));
  // 2026-12-03: 본관 · 신관 따로 마감(차수도 동마다 따로). 시험 예약표: 본관 400,000 · 신관 1,947,390
  const cb = bld => page.evaluate(bld => ((document.querySelector('.sl-cb[data-b="' + bld + '"]') || {}).innerText || '').replace(/\s+/g, ' '), bld);
  const btns = () => page.evaluate(() => [...document.querySelectorAll('[data-na="close"]')].map(x => x.dataset.b + ':' + x.textContent.trim()).join(' | '));
  rec('마감 전 상태: 마감 안 한 동이 있음(본관 · 신관 모두 아직 마감 안 함) · 동별 버튼 2개', /마감 안 한 동이 있음/.test(await stateTxt()) && /본관 아직 마감 안 함 · 신관 아직 마감 안 함/.test(await stateTxt()) && (await btns()) === 'main:11월 본관 0차 마감하기 | annex:11월 신관 0차 마감하기', (await stateTxt()) + ' / ' + await btns());
  await page.fill('#slMemo_annex', '12/2 예약표 기준'); await page.click('[data-na="close"][data-b="annex"]'); await page.waitForTimeout(500);
  let C = await closes();
  rec('신관 0차 마감: 신관 숫자만 보관(총 매출 · 플랫폼별 · 누가 · 언제) — 본관 금액은 들어가지 않음', C.length === 1 && C[0].id === '2026-11_annex_c0' && C[0].bld === 'annex' && C[0].n === 0 && Math.round(C[0].snap.total) === 1947390 && C[0].snap.rows.length >= 3 && C[0].snap.rows.every(r => !r.main) && !!C[0].by && !!C[0].at && C[0].note === '12/2 예약표 기준', JSON.stringify(C[0] || {}).slice(0, 130));
  rec('신관만 마감한 상태: 본관은 아직 마감 안 함 · 신관 0차 마감 완료 · 버튼은 본관만', /마감 안 한 동이 있음/.test(await stateTxt()) && /본관 아직 마감 안 함 · 신관 0차 마감 완료/.test(await stateTxt()) && /아직 마감 안 함/.test(await cb('main')) && /0차 마감 완료/.test(await cb('annex')) && (await btns()) === 'main:11월 본관 0차 마감하기', (await stateTxt()).slice(0, 90));
  await page.click('[data-na="close"][data-b="main"]'); await page.waitForTimeout(500);
  C = await closes();
  rec('본관 0차 마감: 차수는 동마다 따로 센다(본관도 0차) · 본관 400,000', C.length === 2 && C.some(c => c.id === '2026-11_main_c0' && c.n === 0 && Math.round(c.snap.total) === 400000 && c.snap.rows.every(r => !r.annex)), C.map(c => c.id).join(','));
  rec('두 동 모두 마감: "본관 0차 마감 완료 · 신관 0차 마감 완료 · 바뀐 것 없음" · 다음 차수 버튼 없음', /본관 0차 마감 완료 · 신관 0차 마감 완료/.test(await stateTxt()) && /바뀐 것 없음/.test(await stateTxt()) && !(await page.locator('[data-na="close"]').count()), await stateTxt());
  const orig = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth'))['2026-11'].annex);
  await page.evaluate(async () => { const an = JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth'))['2026-11'].annex; an.rooms['아고다'][0] += 10000; await OPS.Store.merge('salesMonth', '2026-11', { annex: an }); }); await page.waitForTimeout(500);
  const dt = await page.evaluate(() => ((document.querySelector('.sl-cb[data-b="annex"] .sl-dt') || {}).innerText || '').replace(/\s+/g, ' '));
  rec('신관 예약표만 바뀌면: 신관만 "0차 마감 뒤 숫자가 바뀜(+10,000원)" + 차이표 · 본관은 마감 완료 그대로', /마감 뒤 숫자가 바뀐 동이 있음/.test(await stateTxt()) && /본관 0차 마감 완료 · 신관 0차 마감 뒤 숫자가 바뀜\(총 매출 \+10,000원/.test(await stateTxt()) && /아고다 937,390 947,390 \+10,000/.test(dt) && /신관 총 매출 1,947,390 1,957,390 \+10,000/.test(dt) && /0차 마감 완료/.test(await cb('main')) && (await btns()) === 'annex:11월 신관 1차 마감하기', (await stateTxt()).slice(0, 80) + ' | ' + dt.slice(0, 90));
  await page.click('[data-na="close"][data-b="annex"]'); await page.waitForTimeout(400);
  rec('숫자가 바뀐 뒤 1차 마감은 이유(메모) 없이는 안 됨', (await closes()).length === 2, String((await closes()).length));
  await page.fill('#slMemo_annex', '아고다 1건 금액 정정'); await page.click('[data-na="close"][data-b="annex"]'); await page.waitForTimeout(500);
  C = await closes();
  const hist = await page.evaluate(() => document.querySelector('.sl-cb[data-b="annex"] table').innerText.replace(/\s+/g, ' '));
  const c1 = C.find(c => c.id === '2026-11_annex_c1'), c0 = C.find(c => c.id === '2026-11_annex_c0');
  rec('신관 1차 마감: 신관 차수 기록 2줄 · 직전 차수 대비 +10,000 · 메모 · 0차 숫자는 그대로 · 본관은 0차 그대로', C.length === 3 && !!c1 && Math.round(c1.snap.total) === 1957390 && Math.round(c0.snap.total) === 1947390 && /1차 .*1,957,390 \+10,000 아고다 1건 금액 정정/.test(hist) && /본관 0차 마감 완료 · 신관 1차 마감 완료/.test(await stateTxt()), hist.slice(0, 150));
  await page.click('[data-na="unclose"][data-b="annex"]'); await page.waitForTimeout(400);
  C = await closes();
  rec('신관 마지막 마감 취소(SYSTEM OWNER): 신관 1차만 지워지고 신관 0차 · 본관 0차는 남음', C.length === 2 && C.map(c => c.id).sort().join() === '2026-11_annex_c0,2026-11_main_c0' && /신관 0차 마감 뒤 숫자가 바뀜/.test(await stateTxt()), await stateTxt());
  // 예전 방식(두 동 함께 마감) 기록이 있어도 동별 차수로 읽는다
  await page.evaluate(async o => { await OPS.Store.merge('salesMonth', '2026-11', { annex: o }); await OPS.Store.remove('salesClose', '2026-11_annex_c0'); await OPS.Store.remove('salesClose', '2026-11_main_c0');
    await OPS.Store.addOnce('salesClose', '2026-11_c0', { ym: '2026-11', n: 0, at: Date.now(), by: '예전', uid: 'x', note: '', snap: { ym: '2026-11', blds: ['main', 'annex'], total: 2347390, rooms: 2287390, misc: 60000, rows: [{ k: '아고다', main: 0, annex: 937390 }, { k: '부킹닷컴', main: 250000, annex: 200000 }], miscB: { main: 0, annex: 60000 }, book: null, files: {} } }); }, orig); await page.waitForTimeout(500);
  rec('예전 방식(두 동 함께) 마감 기록: 두 동 모두 0차로 읽고 "두 동 함께" 표시 · 그 동 숫자만 꺼내 비교', /두 동 함께/.test(await cb('main')) && /두 동 함께/.test(await cb('annex')) && /0차 마감 뒤 숫자가 바뀜/.test(await cb('main')) && /1차 마감하기/.test(await btns()), (await cb('main')).slice(0, 110));
  await page.evaluate(async () => { await OPS.Store.remove('salesClose', '2026-11_c0'); }); await page.waitForTimeout(400);   // 뒤 시험을 위해 되돌림
  // 지난달·다음 달
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(300);
  const oct = await page.evaluate(() => ((document.querySelector('.sl-hx') || {}).textContent || '') + ' · ' + ((document.querySelector('.sl-prog, .sl-delta') || {}).textContent || '없음'));
  rec('10월로 넘기면 10월 숫자(지난달 자료 없으면 증감 없음)', oct === '150,000원 · 없음', oct);
  await page.click('[data-na="nextm"]'); await page.click('[data-na="nextm"]'); await page.waitForTimeout(300);
  const dec = await page.evaluate(() => ({ e: (document.querySelector('.sl-empty') || {}).textContent || '', n: [...document.querySelectorAll('.sl-notes li')].map(x => x.textContent) }));
  rec('12월(진행 중·금액 없음): 안내', /12월 매출이 없습니다/.test(dec.e), dec.e.slice(0, 30));
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(300);
  // 보고서 복사: 월 매출 + 특이사항. 2026-12-03: 몇 차 마감 기준인지 동별로 한 줄(요약 문장 바로 아래)
  const copy = async () => { await page.click('[data-na="copy"]'); await page.waitForTimeout(300); return (await page.evaluate(() => navigator.clipboard.readText())).split('\n'); };
  await page.click('[data-na="close"][data-b="main"]'); await page.waitForTimeout(500);
  let cl = await copy();
  rec('보고서 복사 — 마감 기준 줄: 본관만 마감 → "본관 0차 마감 기준 · 신관 마감 전" + 지금 예약표 기준이라고 밝힘', /^정산 마감: 본관 0차 마감 기준\(12\/2 \d\d:\d\d 마감\) · 신관 마감 전 — 아래 숫자는 지금 올린 예약표 기준$/.test(cl[1]) && /^숫자 기준: 12\/2 09:00에 올린 파일 기준/.test(cl[2]) && cl[3] === '', cl[1]);
  await page.click('[data-na="close"][data-b="annex"]'); await page.waitForTimeout(500);
  cl = await copy();
  rec('보고서 복사 — 두 동 모두 마감: "본관 0차 마감 기준 · 신관 0차 마감 기준"(덧붙임 없음)', /^정산 마감: 본관 0차 마감 기준\([^)]*\) · 신관 0차 마감 기준\([^)]*\)$/.test(cl[1]), cl[1]);
  const keep = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth'))['2026-11'].annex);
  await page.evaluate(async () => { const an = JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth'))['2026-11'].annex; an.rooms['아고다'][0] += 10000; await OPS.Store.merge('salesMonth', '2026-11', { annex: an }); }); await page.waitForTimeout(400);
  cl = await copy();
  rec('보고서 복사 — 마감 뒤 신관만 바뀜: "신관 0차 마감 뒤 바뀜(총 매출 +10,000원 · 다음 차수 마감 전)"', /본관 0차 마감 기준\([^)]*\) · 신관 0차 마감 뒤 바뀜\(총 매출 \+10,000원 · 다음 차수 마감 전\) — 아래 숫자는 지금 올린 예약표 기준$/.test(cl[1]), cl[1]);
  await page.evaluate(async o => { await OPS.Store.merge('salesMonth', '2026-11', { annex: o }); await OPS.Store.remove('salesClose', '2026-11_annex_c0'); await OPS.Store.remove('salesClose', '2026-11_main_c0'); }, keep); await page.waitForTimeout(400);   // 되돌림
  await page.click('[data-na="copy"]'); await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  rec('보고서 복사: 월 매출 표 + 기타 결제 + 특이사항 · 마감 전이면 "본관 마감 전 · 신관 마감 전"', /^\[월 매출 · 2026-11\] 11월 총 매출 2,347,390원/.test(clip) && /^정산 마감: 본관 마감 전 · 신관 마감 전 — 아래 숫자는 지금 올린 예약표 기준$/.test(clip.split('\n')[1]) && /아고다\t0\t937,390\t937,390/.test(clip) && /■ 특이사항/.test(clip), clip.split('\n').slice(0, 2).join(' / '));
  // 엑셀: 첫 시트 "월 매출"
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.click('[data-na="xlsx"]')]);
  let sheets = '';
  if (dl) { const p = await dl.path(); sheets = await page.evaluate(async b64 => { const wb = XLSX.read(b64, { type: 'base64' }); return wb.SheetNames.join(','); }, fs.readFileSync(p).toString('base64')); }
  rec('엑셀: 월 매출 시트 맨 앞', /^월 매출,특이사항 요약/.test(sheets), sheets);
  // 휴대폰: 가로 넘침 없음
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  rec('휴대폰(390px): 화면 가로 넘침 없음(표는 칸 안에서 밀기)', ov <= 1, 'overflow ' + ov);
  rec('화면 오류 없음', !log.some(l => /pageerror/.test(l)), log.filter(l => /pageerror/.test(l)).join(' / ').slice(0, 160));
  await ctx.close();
  // 프론트: 같은 예약표를 놓아도 월 매출은 저장 안 함(관리자만)
  { const { ctx: c2, page: p2 } = await open(b, { role: 'fo', time: '2026-12-02T09:00:00+09:00' });
    const has = await go(p2); await p2.waitForTimeout(400); const seen = await p2.evaluate(() => ({ nt: !!document.querySelector('.nt-arch'), mg: !!document.querySelector('.na-bar, .sl-sec, #slFile') }));
    rec('프론트: 「특이사항」은 정산에서 적은 것만 — 월 매출 · 정산 마감 · 예약표 올리기 없음(537)', has && seen.nt && !seen.mg, JSON.stringify(seen)); await c2.close(); }
  // 로그인 계정 기준(2026-12-02 운영 발견): SYSTEM OWNER가 프론트 화면에서 예약표를 올려도 월 매출 저장 · 프론트 계정은 저장 안 함
  const seed = JSON.parse(fs.readFileSync(process.env.S + '/data/seed.json', 'utf8'));
  for (const who of [{ dept: 'MG', owner: true, want: true, label: 'SYSTEM OWNER(프론트 화면)' }, { dept: 'FO', owner: false, want: false, label: '프론트 계정' }]) {
    const c3 = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await require('./ui-common.js').localLibs(c3);
    await c3.addInitScript(([s, w]) => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {}
      window.OPS = { Auth: { kind: 'personal', uid: 'u1', name: '시험', dept: w.dept, owner: w.owner, admin: w.owner, allowed: w.owner ? ['FO', 'HK', 'FM', 'MG'] : [w.dept], lock() {} } }; }, [seed, who]);
    const p3 = await c3.newPage(); const e3 = []; p3.on('pageerror', e => e3.push(e.message));
    await p3.goto('http://127.0.0.1:8765/local.html#fo'); await p3.waitForTimeout(1200);
    await p3.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p3.waitForTimeout(600);
    await p3.setInputFiles('#rFile', [FX]); { const g = await p3.waitForSelector('#rvGo', { timeout: 2500 }).catch(() => null); if (g) await g.click(); } /* 2026-12-07 ERR-029 확인 창이 뜨면 "올리기" */ await p3.waitForTimeout(3000);
    const sm3 = await p3.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth') || '{}')));
    rec(`${who.label}가 프론트 화면에서 예약표 반영: 월 매출 ${who.want ? '저장' : '저장 안 함'}`, (sm3.length > 0) === who.want && !e3.length, sm3.join(',') || '없음');
    await c3.close();
  }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.error(e); process.exit(1); });
