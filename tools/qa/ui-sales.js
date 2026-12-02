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
  const v = await page.evaluate(() => ({
    verdict: ((document.querySelector('.sl-hv') || {}).textContent || '') + ' / ' + ((document.querySelector('.sl-hx') || {}).textContent || ''),
    kpi: [...document.querySelectorAll('.sl-hs dd:first-of-type')].map(x => x.textContent), seg: [...document.querySelectorAll('.sl-bar2.tall .sl-seg')].map(x => x.className.match(/sl-c\d/)[0] + ':' + x.textContent), legend: [...document.querySelectorAll('.sl-legend li')].map(x => x.textContent).join(','),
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
  rec('플랫폼 비중 막대: 플랫폼마다 고정 색(색 순서), 넓은 칸만 비중 글자 · 범례', v.seg.join(' ') === 'sl-c1:20% sl-c2:26% sl-c3: sl-c7: sl-c8:41% sl-c0:' && v.legend === '부킹닷컴,익스피디아,트립닷컴,디다트래블,아고다,그 밖', v.seg.join(' ') + ' / ' + v.legend);
  rec('플랫폼 표: 본관·신관·합계, 큰 것부터(취소 수수료 = 아고다)', v.rows[0] === '아고다|—|937,390|937,390' && v.rows[2] === '부킹닷컴|250,000|200,000|450,000' && v.rows.some(r => /^미확인\|/.test(r)), v.rows.join(' / '));
  rec('합계 줄: 객실 · 기타 결제 · 총 매출(동별)', v.foot.join(' / ') === '객실 매출|400,000|1,887,390|2,287,390| / 기타 결제|0|60,000|60,000| / 총 매출|400,000|1,947,390|2,347,390|', v.foot.join(' / '));
  rec('기타 결제 항목 막대(코멘트로 항목 분류)', /^기타 결제 2건 · 60,000원/.test(v.misc) && /카드키 분실/.test(v.misc) && /레이트 체크아웃/.test(v.misc), v.misc.replace(/\s+/g, ' ').slice(0, 80));
  // 2026-12-02: 합계 수식 알림을 월 집계표(고칠 것)와 일별 줄(확인·참고)로 나눔. 시험 예약표에는 일별 줄 수식만 있다
  const want = [/고칠 것.*플랫폼을 알 수 없는 칸 1칸 50,000원.*307호 11\/14/, /확인.*일별 색 합계 줄\(8~13행\).*객실 행\(6~13행\).*1칸 70,000원.*월 집계표 수식은 찾지 못했습니다/, /확인.*색과 코멘트 채널이 다른 칸.*305호 11\/10/, /확인.*다음 달까지 이어진.*308호 11\/30~12\/1/, /확인.*코멘트로 플랫폼을 정한 칸.*306호/, /참고.*아고다 · 취소 수수료 487,390원/];
  rec('특이사항: 고칠 것 → 확인 → 참고 순서, 호수·날짜·금액', want.every((re, i) => re.test(v.notes[i] || '')) && v.notes.length === 6, v.notes.map(n => n.slice(0, 40)).join(' / '));
  rec('① 월 매출이 ② 나이트 오딧 특이사항보다 위', v.order.length === 2 && /^① 11월 매출/.test(v.order[0]) && /^② 나이트/.test(v.order[1]), v.order.join(' | '));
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
  // 지난달·다음 달
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(300);
  const oct = await page.evaluate(() => ((document.querySelector('.sl-hx') || {}).textContent || '') + ' · ' + ((document.querySelector('.sl-prog, .sl-delta') || {}).textContent || '없음'));
  rec('10월로 넘기면 10월 숫자(지난달 자료 없으면 증감 없음)', oct === '150,000원 · 없음', oct);
  await page.click('[data-na="nextm"]'); await page.click('[data-na="nextm"]'); await page.waitForTimeout(300);
  const dec = await page.evaluate(() => ({ e: (document.querySelector('.sl-empty') || {}).textContent || '', n: [...document.querySelectorAll('.sl-notes li')].map(x => x.textContent) }));
  rec('12월(진행 중·금액 없음): 안내', /12월 매출이 없습니다/.test(dec.e), dec.e.slice(0, 30));
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(300);
  // 보고서 복사: 월 매출 + 특이사항
  await page.click('[data-na="copy"]'); await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  rec('보고서 복사: 월 매출 표 + 기타 결제 + 특이사항', /^\[월 매출 · 2026-11\] 11월 총 매출 2,347,390원/.test(clip) && /아고다\t0\t937,390\t937,390/.test(clip) && /■ 특이사항/.test(clip), clip.split('\n')[0]);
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
    const has = await p2.evaluate(() => !!document.querySelector('[data-tab="naudit"]'));
    rec('프론트: 월정산 메뉴 없음', !has, ''); await c2.close(); }
  // 로그인 계정 기준(2026-12-02 운영 발견): SYSTEM OWNER가 프론트 화면에서 예약표를 올려도 월 매출 저장 · 프론트 계정은 저장 안 함
  const seed = JSON.parse(fs.readFileSync(process.env.S + '/data/seed.json', 'utf8'));
  for (const who of [{ dept: 'MG', owner: true, want: true, label: 'SYSTEM OWNER(프론트 화면)' }, { dept: 'FO', owner: false, want: false, label: '프론트 계정' }]) {
    const c3 = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await require('./ui-common.js').localLibs(c3);
    await c3.addInitScript(([s, w]) => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {}
      window.OPS = { Auth: { kind: 'personal', uid: 'u1', name: '시험', dept: w.dept, owner: w.owner, admin: w.owner, allowed: w.owner ? ['FO', 'HK', 'FM', 'MG'] : [w.dept], lock() {} } }; }, [seed, who]);
    const p3 = await c3.newPage(); const e3 = []; p3.on('pageerror', e => e3.push(e.message));
    await p3.goto('http://127.0.0.1:8765/local.html#fo'); await p3.waitForTimeout(1200);
    await p3.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p3.waitForTimeout(600);
    await p3.setInputFiles('#rFile', [FX]); await p3.waitForTimeout(3000);
    const sm3 = await p3.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:salesMonth') || '{}')));
    rec(`${who.label}가 프론트 화면에서 예약표 반영: 월 매출 ${who.want ? '저장' : '저장 안 함'}`, (sm3.length > 0) === who.want && !e3.length, sm3.join(',') || '없음');
    await c3.close();
  }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.error(e); process.exit(1); });
