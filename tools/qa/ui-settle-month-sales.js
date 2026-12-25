// 결정 319(2026-12-18 대표, 가): 「월 정산」 맨 위 월 매출 — 총 매출 · 목표매출 · OCC · ADR · RevPAR(동 · 달), 시트와 차이, 숨긴 줄(497), 못 읽은 칸, 주소의 달(?m=), 볼 사람. 지어낸 값만
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note === undefined ? '' : note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(path.resolve(W, 'node_modules', 'xlsx'))), { AG, memo } = L, NOW = Date.parse('2026-12-24T00:00:00Z');
  const T = L.sync({ start: '2026-11-01', days: 60, main: [[501, '2026-12-03', 3, 100000, AG, memo('1800000001')], [502, '2026-12-05', 1, 50000.4, AG, memo('1800000005')], [502, '2026-11-05', 1, 70000, AG, memo('1800000002')]], annex: [[301, '2026-12-04', 1, 90000, '6D9EEB', memo('4123450001', '부킹닷컴')], [302, '2026-11-04', 1, 60000, AG, memo('1800000004')]], misc: { main: [['2026-12-05', 30000]], annex: [['2026-12-06', 5000]] } }, ['2026-11', '2026-12']);
  // 시트 월 집계표 칸(가짜): 달성매출 = 칸 합 + 기타 결제, 목표 200,000, 가능 120 · 완료 100. 2026-08 = 옛 달(주소로만 열림)
  const pack = fix => { const m = {}; JSON.parse(JSON.stringify(T.parts)).forEach(p => { const P = p.payload, sum = P.cells.reduce((a, c) => a + c[2], 0) + Object.values(P.book.days).reduce((a, d) => a + (d.misc || 0), 0); P.book.months[p.ym] = { rev: sum, avail: 120, sold: 100, target: 200000 }; P.hid = { rooms: [], n: 0, skip: '' };
      if (fix) fix(p.ym, p.bld, P); if (P.drop) return; (m[p.ym] = m[p.ym] || []).push({ bld: p.bld, payload: P, synced_at: new Date(NOW - 6e5).toISOString(), fp: p.ym + p.bld }); });
    m['2026-08'] = JSON.parse(JSON.stringify(m['2026-11'] || []).replace(/2026-11/g, '2026-08')); return JSON.stringify({ salt: T.salt, months: m }); };
  const b = await chromium.launch(), log = [];
  const open = async (js, u, vp) => { const c = await b.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
    await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, js); await c.clock.setFixedTime(new Date(NOW)); const pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200))); await pg.goto(BASE + 'settle/' + (u || 'month.html?grade=detail')); await pg.waitForTimeout(900); return pg; };
  const look = pg => pg.evaluate(() => ({ on: !!document.querySelector('#msCard') && !document.querySelector('#msCard').hidden, h: document.querySelector('#msH').textContent, t: [...document.querySelectorAll('.ms-t')].map(x => [...x.children].map(c => c.textContent).join('|')), n: [...document.querySelectorAll('.ms-n')].map(x => x.textContent), tot: document.querySelector('#amtTot').textContent, pl: (document.querySelector('#probs .pl-t') || { textContent: '' }).textContent.replace(/\s+/g, ' ') }));
  const shot = (pg, n) => pg.screenshot({ path: path.join(process.env.SHOT || path.join(W, 'shots'), n + '.png') }).catch(() => {});
  let pg = await open(pack()), v = await look(pg); await shot(pg, 'month-sales-pc');
  rec('12월 전체: 총 매출 275,000원(소수는 합계에서 한 번만 반올림) · 시트와 차이 0원', v.on && v.h === '12월 매출' && v.t[0] === '총 매출|275,000원|✓ 시트와 차이 0원', v.h + ' ' + v.t[0]);
  rec('목표매출 · 달성률 · OCC · ADR · RevPAR = 시트 칸 값과 같은 식', v.t[1] === '목표매출|400,000원|달성률 68.8%' && v.t[2] === 'OCC|83.3%|판매완료 200 ÷ 판매가능 240' && v.t[3] === 'ADR|1,375원|총 매출 ÷ 판매완료' && v.t[4] === 'RevPAR|1,146원|총 매출 ÷ 판매가능', v.t.join(' / '));
  rec('같은 화면의 일자별 월 합계와 같은 값', /월 합계 275,000원/.test(v.tot), v.tot);
  const y = await pg.evaluate(() => ({ ms: document.querySelector('#msCard').getBoundingClientRect().top, up: document.querySelector('#upCard').getBoundingClientRect().top, sel: document.querySelectorAll('#amtMon').length, in: !!document.querySelector('#msCard #amtMon'), ov: document.documentElement.scrollWidth - innerWidth }));
  rec('맨 위(파일 올리기보다 위) · 달 고르기는 한 곳 · 가로 넘침 없음', y.ms < y.up && y.ms < 420 && y.sel === 1 && y.in && y.ov <= 0, JSON.stringify(y));
  await pg.click('#bldBar button[data-b="main"]'); await pg.waitForTimeout(250); v = await look(pg);
  rec('[본관]: 그 동 값만', v.h === '12월 매출 · 본관' && /^총 매출\|180,000원/.test(v.t[0]) && /^목표매출\|200,000원\|달성률 90\.0%/.test(v.t[1]) && /판매완료 100 ÷ 판매가능 120/.test(v.t[2]) && !v.n.some(x => /신관/.test(x)), v.t.join(' / '));
  await pg.click('#bldBar button[data-b="annex"]'); await pg.waitForTimeout(250); v = await look(pg); rec('[신관]: 그 동 값만', /^총 매출\|95,000원/.test(v.t[0]), v.t[0]);
  await pg.click('#bldBar button[data-b="all"]'); await pg.selectOption('#amtMon', '2026-11'); await pg.waitForTimeout(250); v = await look(pg); rec('달을 바꾸면 따라 바뀜(11월)', v.h === '11월 매출' && /^총 매출\|130,000원/.test(v.t[0]) && !v.n.some(x => /아직 끝나지/.test(x)), v.t[0]);
  // 접힌 한 줄: 비중 · 지난달 대비(기존 기능 보존)
  const mo = pg => pg.evaluate(() => { const d = document.querySelector('#msMore'); return { open: d.open, s: d.querySelector('summary').textContent, h: d.querySelector('summary').getBoundingClientRect().height, d: d.querySelector('.ms-n').textContent, r: [...d.querySelectorAll('tbody tr')].map(t => [...t.cells].map(c => c.textContent.trim()).join('|')) }; });
  let m = await mo(pg); rec('비중 · 지난달 대비는 처음에 접혀 있음 · 지난달(10월) 자료가 없으면 「지난달 자료 없음」', !m.open && m.s === '플랫폼별 비중 · 지난달 대비 보기' && m.h >= 44 && /지난달 자료 없음/.test(m.d), JSON.stringify(m));
  await pg.click('#msMore summary'); await pg.selectOption('#amtMon', '2026-12'); await pg.waitForTimeout(300); m = await mo(pg); rec('펼친 채로 달을 바꿔도 그대로 · 비중(기타 결제 제외) · 진행 중인 달은 비교 안 함', m.open && m.r.join() === '아고다|150,000원|62.5%,부킹닷컴|90,000원|37.5%' && /아직 끝나지 않은 달/.test(m.d), JSON.stringify(m)); await shot(pg, 'month-sales-more');
  // 펼치자마자(펼침 알림이 오기 전에) 다시 그려도 그대로 — 닫을 때도 같음(GitHub 점검에서 때때로 닫히던 것)
  const quick = await pg.evaluate(() => { const sel = document.querySelector('#amtMon'), go = v => { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, tog = () => document.querySelector('#msMore summary').click(), on = () => document.querySelector('#msMore').open;
    const a = on(); tog(); go('2026-11'); const b1 = on(); tog(); go('2026-12'); const c = on(); return [a, b1, c].join(); });
  rec('누르자마자 달을 바꿔도 펼침 · 접힘이 그대로', quick === 'true,false,true', quick);
  await pg.click('#bldBar button[data-b="main"]'); await pg.waitForTimeout(250); m = await mo(pg); rec('[본관] 비중은 본관만', m.r.join() === '아고다|150,000원|100.0%', m.r.join()); await pg.context().close();
  { const js = JSON.parse(pack()); js.months['2026-10'] = JSON.parse(JSON.stringify(js.months['2026-11']).replace(/2026-11/g, '2026-10')); js.months['2026-10'].forEach(x => { x.payload.nights.forEach(n => { n[3] = n[3] / 2; }); }); js.months['2026-09'] = JSON.parse(JSON.stringify(js.months['2026-10']).replace(/2026-10/g, '2026-09'));
    pg = await open(JSON.stringify(js)); await pg.selectOption('#amtMon', '2026-11'); await pg.waitForTimeout(300); m = await mo(pg); rec('끝난 달: 지난달보다 몇 %(11월 130,000 ↔ 10월 65,000)', /지난달 대비 ▲ 100\.0% 늘었습니다 \(10월 65,000원\)/.test(m.d), m.d);
    await pg.selectOption('#amtMon', '2026-10'); await pg.waitForTimeout(500); m = await mo(pg); const opts = await pg.evaluate(() => [...document.querySelectorAll('#amtMon option')].map(x => x.value).join()); rec('고를 수 있는 첫 달도 지난달을 한 번 더 읽어 비교(달 목록은 그대로)', /0\.0% 늘었습니다 \(9월 65,000원\)/.test(m.d) && !/2026-09/.test(opts), m.d + ' ' + opts); await pg.context().close(); }
  // 숨긴 줄(497)
  pg = await open(pack((ym, bl, P) => { if (ym === '2026-12' && bl === 'main') P.hid = { rooms: ['501'], n: 1, skip: '' }; })); v = await look(pg); await shot(pg, 'month-sales-hid');
  rec('숨긴 줄: 매출에서 빠지고 「시트 − 숨긴 줄」 한 줄 + ADR 안내', /^총 매출\|175,000원\|✓ 시트 − 숨긴 줄과 차이 0원/.test(v.t[0]) && v.n.some(x => /본관 숨긴 객실 줄 제외 1실\(501호\) 100,000원 · 시트 280,000/.test(x) || /본관 숨긴 객실 줄 제외 1실\(501호\) 100,000원/.test(x)) && v.n.some(x => /숨긴 줄 3박이 들어 있어 ADR이 조금 낮게/.test(x)) && /월 합계 175,000원/.test(v.tot), v.t[0] + ' ' + v.n.join(' / ')); await pg.context().close();
  pg = await open(pack((ym, bl, P) => { if (bl === 'main') delete P.hid; })); v = await look(pg); rec('숨긴 줄 자료가 없으면 빼지 않고 「확인 전」 · ADR 안내 없음', /275,000원/.test(v.t[0]) && v.n.some(x => /본관 숨긴 객실 줄 확인 전/.test(x)) && !v.n.some(x => /ADR이 조금/.test(x)), v.n.join(' / ')); await pg.context().close();
  // 시트와 다름 · 못 읽은 칸 · 한 동 없음
  pg = await open(pack((ym, bl, P) => { if (ym === '2026-12' && bl === 'annex') P.book.months[ym].rev += 7; })); v = await look(pg); rec('시트 달성매출과 7원 다르면 다르다고 밝히고 까닭(보정하지 않음)', /^총 매출\|275,000원\|시트와 다름/.test(v.t[0]) && v.n.some(x => /신관 시트 달성매출 .*\+7원 다릅니다/.test(x)), v.t[0] + ' ' + v.n[0]);
  await pg.click('#bldBar button[data-b="main"]'); await pg.waitForTimeout(250); v = await look(pg); rec('본관만 보면 신관 까닭은 안 보임 · 차이 0원', /차이 0원/.test(v.t[0]) && !v.n.some(x => /신관/.test(x)), v.t[0]); await pg.context().close();
  pg = await open(pack((ym, bl, P) => { if (ym === '2026-12' && bl === 'annex') P.book.months = {}; })); v = await look(pg); rec('한 동의 시트 칸을 못 읽으면 숫자를 지어내지 않고 「시트에서 확인」', /275,000원\|시트 달성매출 칸을 읽지 못함/.test(v.t[0]) && [1, 2, 3, 4].every(i => /\|시트에서 확인\|/.test(v.t[i])), v.t.join(' / ')); await pg.context().close();
  pg = await open(pack((ym, bl, P) => { if (ym === '2026-12' && bl === 'annex') P.drop = 1; })); v = await look(pg); rec('신관 자료가 없으면 「본관만 더한 값」', v.n.some(x => /본관만 더한 값입니다/.test(x)), v.n.join(' / ')); await pg.context().close();
  // 주소의 달
  pg = await open(pack(), 'month.html?grade=detail&m=2026-08'); v = await look(pg); rec('보관함 링크 ?m=2026-08: 옛 달이 바로 열림', v.h === '8월 매출' && /130,000원/.test(v.t[0]) && (await pg.inputValue('#amtMon')) === '2026-08', v.h); await pg.context().close();
  pg = await open(pack(), 'month.html?grade=detail&m=2026-03'); v = await look(pg); rec('자료가 없는 달이면 그렇다고 밝힘', v.n.some(x => /3월은 예약표 연동 자료가 없어 다른 달을 보입니다/.test(x)), v.h + ' ' + v.n[0]); await pg.context().close();
  // 볼 사람 · 연동 없음 · 휴대폰
  pg = await open(pack(), 'month.html?grade=staff'); rec('프론트 일반 직원: 권한 없음(월 매출 안 보임)', await pg.evaluate(() => /권한 없음/.test(document.body.innerText) && document.querySelectorAll('.ms-t').length === 0)); await pg.context().close();
  pg = await open('null'); rec('연동 자료가 없으면 칸이 없음', await pg.evaluate(() => document.querySelector('#msCard').hidden)); await pg.context().close();
  pg = await open(pack(), '', { width: 390, height: 844 }); await shot(pg, 'month-sales-phone'); const ph = await pg.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth, big: [...document.querySelectorAll('.ms-t')].every(x => x.scrollWidth <= x.clientWidth + 1), sel: document.querySelector('#amtMon').getBoundingClientRect().height })); rec('휴대폰 390: 넘침 없음 · 달 고르기 44px', ph.ov <= 0 && ph.big && ph.sel >= 44, JSON.stringify(ph)); await pg.context().close();
  // 23시 연동이 빠진 날(#884): 맨 위 기준 시각 줄(까닭 · 다음 받기 = 하루 6번 시각표)과 월 매출 칸이 겹치거나 잘리지 않음 — PC · 휴대폰
  const late = pack().replace(/"synced_at":"[^"]+"/g, '"synced_at":"2026-12-23T11:19:00.000Z"');
  for (const [k, vp] of [['pc', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) { pg = await open(late, '', vp); await shot(pg, 'month-sales-missed-' + k);
    const q = await pg.evaluate(() => { const a = document.querySelector('#asOf'), m = document.querySelector('#msCard'), A = a.getBoundingClientRect(), M = m.getBoundingClientRect(); return { t: a.textContent, on: !a.hidden && A.height > 0, gap: Math.round(M.top - A.bottom), cut: a.scrollWidth - a.clientWidth, ov: document.documentElement.scrollWidth - innerWidth, tot: document.querySelector('.ms-t b').textContent }; });
    rec('연동이 빠진 날 ' + k + ': 까닭 + 「다음 받기 11:00쯤」이 보이고 월 매출 칸과 안 겹침', q.on && /어제 23시에 새 자료가 안 들어옴/.test(q.t) && /다음 받기 11:00쯤/.test(q.t) && q.gap >= 0 && q.cut <= 1 && q.ov <= 0 && q.tot === '275,000원', JSON.stringify(q)); await pg.context().close(); }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
