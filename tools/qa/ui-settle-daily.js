// 정산 재설계 ⑤ 새 "일일 정산" 화면(settle/) — docs/정산엔진-재설계.md 4-4
//   1) na/ 화면 원본 "대조 실행"(가짜 예약표 + 가짜 아고다 파일)의 채널별 집계 · 불일치 줄과
//      새 화면에 같은 두 파일을 한 번에 올린 결과(큰 숫자 셋 · 불일치 건수)가 같은지
//   2) 저장: 지문 · 실행 · 요약이 남고, 같은 파일을 다시 올리면 새로 저장하지 않음(멱등)
//   3) 특이사항: 예약번호는 뒤 4자리만, 글에 긴 숫자를 넣으면 한국어로 거절
//   4) 휴대폰 폭에서 가로로 밀리지 않음, 예약표가 없으면 안내, 권한 없는 등급은 막힘
//   가짜 자료만 쓴다. 로그인 없는 시험 주소라 저장은 이 기기 저장(서버 규칙 흉내)으로 확인한다(서버 규칙 자체는 tools/qa/sql/0033-settle-grade-test.sql).
const path = require('path'), fs = require('fs');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@/, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
(async () => {
  const sheet = path.join(W, 'sales', '예약표_시험.xlsx');
  if (!fs.existsSync(sheet)) { console.log('[FAIL] 가짜 예약표 없음 — ' + sheet); process.exit(1); }
  const b = await chromium.launch();
  // ---- 1) 원본(na/)에서 기대값 ----
  const { ctx, page } = await open(b, { role: 'mg' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험', exp: Date.now() + 6 * 3600e3 })));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  const agoda = await page.evaluate(() => {
    const aoa = [['BookingIDExternal_reference_ID', 'ReferenceSellInclusive', 'Customer_Name', 'Total_inclusive_rate', 'StayDateFrom', 'StayDateTo', 'Status'],
      ['1800000001', 290000, 'K*', 290000, '2026-11-05', '2026-11-06', '확정']];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
  });
  const agPath = path.join(W, 'sales', '아고다_일일시험.xlsx'); fs.writeFileSync(agPath, Buffer.from(agoda));
  const give = (fn, p) => page.evaluate(([fn, name, bytes]) => { const f = new File([new Uint8Array(bytes)], name); window[fn](fn === 'handlePlatformFiles' ? [f] : f); }, [fn, path.basename(p), Array.from(fs.readFileSync(p))]);
  await give('handleSheetFile', sheet);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => Array.isArray(sheetCells) && sheetCells.length > 0)) break; }
  await give('handlePlatformFiles', agPath);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => platformFilesData.length && Array.isArray(platformFilesData[0].rows))) break; }
  const want = await page.evaluate(() => {
    document.getElementById('tolerance').value = '0'; document.getElementById('runCompare').click();
    const agg = buildChannelDateAgg(); let s = 0, p = 0; Object.keys(agg).forEach(k => { s += agg[k].sheetSum; p += agg[k].platformSum; });
    const from = document.getElementById('reconDateFrom').value, to = document.getElementById('reconDateTo').value;
    const inR = r => { const k = fmtDate(r.date); return k && (!from || k >= from) && (!to || k <= to); };
    const bad = reconciled.filter(r => inR(r) && (r.note || !['일치', '취소건', '플랫폼미확인'].includes(r.status))).length;
    return { s, p, bad, from, to, n: reconciled.length };
  });
  rec('원본(na/) 대조 결과 준비', want.n > 0 && !!want.to, JSON.stringify(want));
  await ctx.close();

  // ---- 2) 새 화면 ----
  const c2 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(c2); await c2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
  const pg = await c2.newPage(); const log = [];
  pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
  await pg.goto(BASE + 'settle/'); await pg.waitForTimeout(1200);
  const stepTxt = () => pg.evaluate(() => { const e = document.getElementById('steps'); return { t: e ? e.textContent.replace(/\s+/g, ' ').trim() : '', now: e && e.querySelector('.now') ? e.querySelector('.now').textContent.trim() : '' }; });
  const step0 = await stepTxt();
  const files = [sheet, agPath].map(p => [path.basename(p), Array.from(fs.readFileSync(p))]);
  const put = async list => { await pg.evaluate(async fs2 => { await window.__settleTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, list); for (const q of ['#dAll:not([hidden])', '#probs [data-tga][aria-expanded=false]']) await pg.evaluate(s => { const b = document.querySelector(s); if (b) b.click(); }, q); };   // PR 2: 처음엔 하루 · 접힘 → 기간 전체 · 모두 펼치기
  await put(files);
  await pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
  const got = await pg.evaluate(() => ({
    sheet: document.getElementById('tSheet').textContent, plat: document.getElementById('tPlat').textContent, diff: document.getElementById('tDiff').textContent,
    verdict: document.getElementById('verdict').textContent.trim(), probs: document.querySelectorAll('#probs > li:not(.av-grp):not(.pl-xp)').length,
    period: document.getElementById('period').textContent, save: document.getElementById('save').textContent.trim(),
    files: [...document.querySelectorAll('#files li')].map(l => l.textContent.trim())
  }));
  const wn = n => Math.round(n).toLocaleString('ko-KR') + '원';
  { const s1 = await stepTxt(), btn = await pg.evaluate(() => [...document.querySelectorAll('#probs button')].map(x => x.textContent.trim()));
    const after = got.probs ? /고칠 예약 \d+건 확인/.test(s1.t) && /\[특이사항 남기기\]/.test(s1.now) && btn.includes('특이사항 남기기') : /정상 완료/.test(s1.t) && /할 일 없음/.test(s1.t);
    rec('다음 할 일 줄(일일): 처음 = ① 파일 올리기(지금) → 결과 뒤 = 불일치면 ③ 줄마다 [특이사항 남기기](화면에 있는 단추만) · 정상이면 할 일 없음', /^다음 할 일: ① 예약표 \+ 플랫폼 파일을 한 번에 올리기/.test(step0.t) && /① 예약표/.test(step0.now) && after && !/마감|잠금|내려받기/.test(s1.t), `${step0.t.slice(0, 60)} | ${s1.t.slice(0, 80)} | now: ${s1.now}`); }
  rec('새 화면: 두 파일을 한 번에 올리면 예약표 · 플랫폼으로 알아봄', got.files.length === 2 && /예약표/.test(got.files[0]) && /아고다 1건/.test(got.files[1]), got.files.join(' | '));
  rec('새 화면: 큰 숫자(예약표 · 플랫폼 합계)가 원본 채널별 집계와 같음', got.sheet === wn(want.s) && got.plat === wn(want.p), `${got.sheet} / ${got.plat} (원본 ${wn(want.s)} / ${wn(want.p)})`);
  rec('새 화면: 불일치 건수가 원본(기간 안 불일치 · 확인 필요 줄)과 같음', got.probs === want.bad && (want.bad ? /(불일치|예약표 고칠 것) \d+건/.test(got.verdict) : /정상 완료/.test(got.verdict)), `${got.probs}건 · ${got.verdict}`);
  rec('새 화면: 기간은 파일에서(입력 칸 0)', got.period.includes(want.from) && got.period.includes(want.to), got.period);
  { const dc = await pg.evaluate(async () => { const q = () => [...document.querySelectorAll('#dBad .chip')], b = q(); if (!b.length) return null; const i = b.length > 1 ? 1 : 0, want = b[i].dataset.d; b[i].click(); await new Promise(r => setTimeout(r, 300)); return { want, cur: q().filter(x => x.getAttribute('aria-current') === 'date').map(x => x.dataset.d), day: (document.querySelector('.card input[type=date]') || {}).value }; });
    rec('「확인 남은 날」: 지금 보는 날 하나만 표시(2026-12-23 결정 481 묶음)', !!dc && dc.cur.length === 1 && dc.cur[0] === dc.want, JSON.stringify(dc)); }
  rec('저장: 지문 · 실행 · 채널 요약이 남음', /결과 저장됨/.test(got.save), got.save);
  const store = await pg.evaluate(() => JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}'));
  rec('저장 내용: 원본 파일 없음(지문 · 이름 · 행 수 · 합계만), 실행 1개', Object.keys(store.files || {}).length === 2 && store.runs.length === 1 && !JSON.stringify(store).includes('1800000001') && Object.values(store.files).every(f => !('bytes' in f)),
    `파일 ${Object.keys(store.files || {}).length} · 실행 ${(store.runs || []).length} · 요약 ${(store.results || []).length}`);
  await put(files); await pg.waitForTimeout(800);
  const again = await pg.evaluate(() => ({ save: document.getElementById('save').textContent.trim(), runs: JSON.parse(localStorage.getItem('opsSettleLocal:v1')).runs.length, seen: [...document.querySelectorAll('#files li')].filter(l => /전에 올린 파일과 같음/.test(l.textContent)).length }));
  rec('같은 파일 다시 올리기: 새 실행을 만들지 않고 "이미 저장된 정산" 안내', /이미 저장된/.test(again.save) && again.runs === 1 && again.seen === 2, JSON.stringify(again));

  // 특이사항
  if (got.probs > 0) {
    await pg.click('#probs button[data-issue="0"]');
    await pg.fill('#c0', '플랫폼 금액 다름 예약 1800000001 확인');
    await pg.click('#probs form button[type=submit]'); await pg.waitForTimeout(300);
    const rej = await pg.textContent('#is0');
    rec('특이사항: 글에 예약번호 전체(긴 숫자)를 넣으면 한국어로 거절', /긴 숫자/.test(rej), rej);
    await pg.fill('#c0', '플랫폼 금액이 예약표보다 1만원 적음');
    await pg.click('#probs form button[type=submit]'); await pg.waitForTimeout(300);
    const ok = await pg.evaluate(() => ({ t: document.getElementById('is0').textContent, it: (JSON.parse(localStorage.getItem('opsSettleLocal:v1')).issues || [])[0] }));
    rec('특이사항: 저장됨, 예약번호는 뒤 4자리 · 객실 · 금액 자동', /저장됨/.test(ok.t) && ok.it && /^[A-Za-z0-9]{1,4}$/.test(ok.it.res_last4 || '') && ok.it.kind === 'daily' && !!ok.it.occurred_on, JSON.stringify(ok.it || {}).slice(0, 220));
    // 2026-12-22 특이사항 되읽기: 다시 열고 같은 파일을 올리면 그 줄 아래에 「적음」 · 원인 · 단추 = 더 적기
    await pg.reload(); await pg.waitForTimeout(1000); await put(files);
    await pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(600);
    const rr = await pg.evaluate(() => { const li = document.querySelector('#probs li.pl-sub'); return { line: li && li.querySelector('.is-line') ? li.querySelector('.is-line').textContent.replace(/\s+/g, ' ') : '', btn: li && li.querySelector('button[data-issue]') ? li.querySelector('button[data-issue]').textContent : '' }; });
    rec('특이사항 되읽기(일일): 다시 열어도 그 줄 아래 「적음」 · 원인 · [특이사항 더 적기]', /적음/.test(rr.line) && /1만원 적음/.test(rr.line) && /이 기기/.test(rr.line) && /더 적기/.test(rr.btn), JSON.stringify(rr));
  } else rec('특이사항(불일치 줄이 없어 건너뜀)', false, '가짜 자료에 불일치 1건이 있어야 함');

  // 예약표 없이
  await put([files[1]]); await pg.waitForTimeout(500);
  const noSheet = await pg.textContent('#errs');
  rec('예약표 없이 올리면: 계산하지 않고 안내', /예약표 파일이 없습니다/.test(noSheet), noSheet.trim().slice(0, 80));

  // 휴대폰 폭
  await pg.setViewportSize({ width: 375, height: 800 }); await put(files); await pg.waitForTimeout(800);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.btn')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(375): 가로로 밀리지 않음 · 단추 높이 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-daily-375.png'), fullPage: true }).catch(() => {});

  // 권한 없는 등급(시험판 흉내) → 막힘
  const p3 = await c2.newPage(); await p3.goto(BASE + 'settle/?grade=none'); await p3.waitForTimeout(800);
  const blk = await p3.evaluate(() => { const e = document.getElementById('stBlock'); return e ? e.textContent : ''; });
  rec('권한 없는 계정: 화면을 막고 OPS로 안내', /프론트 · 관리자만/.test(blk), blk.slice(0, 60));

  const bad = log.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
