// 월정산 · 나이트 오딧 특이사항(2026-12-01): 관리자만 · 파일 올리기 미리 보기 · 같은 기록 한 번만 · 정정 = 덮어쓰기 + 이력
//   · 가리기(카드·전화·메신저·투숙객 이름·예약번호) · 한 줄 결론 · 처리할 것 순서 · 받은 파일 달력(이상 없음/안 받음) · 보고서 복사 · 엑셀 · 휴대폰
const { open, chromium } = require('./ui-common.js');
const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const F = n => ({ name: n, mimeType: 'application/json', buffer: fs.readFileSync(process.env.S + '/na/' + n) });   // 한글 파일 이름은 버퍼로 넘긴다(경로로 넘기면 시험 도구가 빠뜨림)
const F1 = 'UHC_직원기록_야간A_20261130-0610.json', F2 = 'UHC_직원기록_야간A_20261201-0612.json', F0 = 'UHC_직원기록_야간B_20261128-0605.json';
const issues = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:naIssue') || '{}'));
const imps = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:naImport') || '{}'));
const go = page => page.evaluate(() => { const b = document.querySelector('[data-tab="naudit"]'); if (b) b.click(); return !!b; });
const prevN = page => page.evaluate(() => [...document.querySelectorAll('.na-prev tbody tr')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()));
async function upload(page, files) { await page.setInputFiles('#naFile', files.map(F)); await page.waitForTimeout(400); }
(async () => {
  const b = await chromium.launch();
  { // 관리자 아닌 부서에는 메뉴가 없다(주소로 들어와도 현황판)
    const { ctx, page } = await open(b, { naOld: true, role: 'fo', time: '2026-12-01T09:00:00+09:00' });
    const has = await page.evaluate(() => !!document.querySelector('[data-tab="naudit"]'));
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:tab', '"naudit"'); }); await page.reload(); await page.waitForTimeout(700);
    const k = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); }
    const onNa = await page.evaluate(() => !!document.querySelector('.na-bar'));
    rec('프론트: 「특이사항」 메뉴는 있으나(537) 월 매출 · 예전 기록은 안 보임', has && !onNa, `메뉴 ${has} · 화면 ${onNa}`);
    await ctx.close();
  }
  const { ctx, page, log } = await open(b, { naOld: true, role: 'mg', time: '2026-12-01T09:00:00+09:00' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  rec('관리자: 특이사항 메뉴', await go(page), '');
  await page.waitForTimeout(500);
  // 1) 미리 보기: 새 기록 · 이상 없음(0건) · 잘못된 파일
  await upload(page, [F1, F0, 'not-na.json']);
  const pv = await prevN(page);
  rec('미리 보기: 새 6 · 0건 파일 = 이상 없음 · 다른 파일은 거절', pv.length === 3 && /11\/29 밤 6 0 0/.test(pv[0]) && /이상 없음/.test(pv[1]) && /관리자에게 보내기/.test(pv[2]), pv.join(' | ').slice(0, 220));
  await page.click('[data-na="apply"]'); await page.waitForTimeout(800);
  let I = await issues(page), M = await imps(page);
  const txt = JSON.stringify(I);
  rec('저장: 기록 6건 · 받은 파일 2건(누가·언제·기기·몇 건)', Object.keys(I).length === 6 && Object.keys(M).length === 2 && Object.values(M).every(m => m.by && m.dev && m.at && m.n && m.admin), `기록 ${Object.keys(I).length} · 파일 ${Object.keys(M).length}`);
  const leaks = ['0000-1111-2222-3333', '010-0000-0000', 'Zzfake', 'Qqtest', '9000000001', 'Zzwechat'].filter(s => txt.includes(s));
  rec('가리기: 카드·전화·투숙객 이름·예약번호·메신저 아이디 저장 안 됨', !leaks.length && /\*{6}0001/.test(txt) && /Z\*{5}/.test(txt), leaks.length ? '남음: ' + leaks.join(', ') : '모두 가림');
  // 2) 같은 파일 다시 → 새 줄 없음
  await upload(page, [F1]);
  const pv2 = await prevN(page);
  await page.click('[data-na="apply"]'); await page.waitForTimeout(700);
  I = await issues(page); M = await imps(page);
  rec('같은 파일 다시 올림: 새 0 · 같은 6 · 받은 파일 줄 그대로(다시 올림 1회)', /6 0 0$/.test(pv2[0] || '') === false && /0 0 6$/.test(pv2[0] || '') && Object.keys(I).length === 6 && Object.keys(M).length === 2 && Object.values(M).some(m => m.again === 1), pv2.join(' | '));
  // 3) 정정본(다음 날 파일: a2 해결로 · 감소 · 정정 전/후 금액, a6 새 기록)
  await upload(page, [F2]);
  const pv3 = await prevN(page);
  await page.click('[data-na="apply"]'); await page.waitForTimeout(800);
  I = await issues(page);
  const a2 = Object.entries(I).find(([k]) => /_a2$/.test(k)); const a2v = a2 && a2[1];
  const lg = a2v && (a2v.log || [])[0];
  rec('정정본: 새 1 · 바뀜 1 → 덮어쓰고 이력(무엇이 바뀌었는지) 남김', /1 1 5$/.test(pv3[0] || '') && a2v && a2v.s === 'done' && a2v.dir === '-' && a2v.before === 900000 && a2v.after === 480000 && lg && lg.act === '정정' && lg.ch.some(c => c[0] === 'stRaw' && c[1] === '미해결' && c[2] === '해결') && (a2v.log || []).length === 2,
    `${pv3.join(' | ')} · 이력 ${a2v ? (a2v.log || []).map(l => l.act).join('→') : '-'}`);
  // 4) 한 줄 결론 · 숫자 4칸 · 기준 줄
  const v = await page.evaluate(() => ({ h: document.querySelector('.na-verdict').textContent, k: [...document.querySelectorAll('.na-kpi b')].map(x => x.textContent), basis: document.querySelector('.na-basis').textContent }));
  rec('한 줄 결론(보고서 첫 문장) · 증감 있는 것과 방향 미기록 따로', v.h === '11월 특이사항 7건 · 금액 영향 −70,000원(방향 미기록 1,892,000원 별도) · 미처리 4건', v.h);
  rec('숫자 4칸: 총 건수 · 금액 영향 · 미처리 · 가장 많은 유형', v.k.join('|') === '7|−70,000|4|판매금액·입금가 혼동', v.k.join(' | '));
  rec('"○까지 받은 자료 기준" 한 줄', /12\/01 06:12에 보낸 파일까지 받은 자료 기준\(11\/30 밤 근무까지\)/.test(v.basis), v.basis);
  // 5) 처리할 것 순서: 미해결 → 금액 큰 것 → 오래된 것
  const todo = await page.evaluate(() => [...document.querySelectorAll('.na-todo .na-tt')].map(x => x.textContent));
  rec('처리할 것: 미해결 먼저 → 금액 큰 것', /1311호/.test(todo[0] || '') && /412호/.test(todo[1] || '') && /1608호/.test(todo[2] || '') && todo.length === 4, todo.join(' / ').slice(0, 160));
  // 6) 받은 파일 달력: 27 이상 없음 · 28 안 받음 · 29·30 받음 · 첫 파일 이전은 표시 안 함
  const cal = await page.evaluate(() => [...document.querySelectorAll('.na-d')].map(d => d.className.replace('na-d na-', '')));
  rec('받은 파일 달력: 이상 없음과 안 받음 구분', cal[26] === 'none' && cal[27] === 'miss' && cal[28] === 'got' && cal[29] === 'got' && cal[0] === 'pre', `26~30일: ${cal.slice(25).join(',')} · 1일: ${cal[0]}`);
  // 7) 상세: 누르면 메모 · 받은 파일 · 이력, 기입 오류자는 기본 숨김
  await page.click('.na-rb[data-naopen$="_a2"]'); await page.waitForTimeout(300);
  const det = await page.evaluate(() => (document.querySelector('.na-det') || {}).innerText || '');
  await page.click('[data-na="errby"]'); await page.waitForTimeout(300);
  const det2 = await page.evaluate(() => (document.querySelector('.na-det') || {}).innerText || '');
  rec('상세: 정정 전→후 · 받은 파일 · 이력 · 기입 오류자 기본 숨김', /900,000 → 480,000/.test(det) && /UHC_직원기록_야간A_20261201/.test(det) && /정정/.test(det) && !/홍길순/.test(det) && /홍길순/.test(det2), det.replace(/\s+/g, ' ').slice(0, 160));
  // 8) 상태 색: 신호등 단계 색을 쓰지 않음 + 기호
  const col = await page.evaluate(() => { const cs = ['--cs-pre-b', '--cs-wait-b', '--cs-ing-b', '--cs-chk-b', '--cs-ok-b'].map(n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    const st = [...document.querySelectorAll('.na-st')].map(e => getComputedStyle(e).backgroundColor); return { clash: st.filter(c => cs.includes(c)).length, sym: [...document.querySelectorAll('.na-st i')].every(i => /[●◐✓Ⅱ]/.test(i.textContent)) }; });
  rec('상태: 신호등 색과 겹치지 않음 · 기호로도 구분', col.clash === 0 && col.sym, JSON.stringify(col));
  // 9) 보고서 복사 · 엑셀
  await page.click('[data-na="copy"]'); await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  rec('보고서 복사: 요약 문장 + 표', /^\[나이트 오딧 특이사항 · 2026-11\] 11월 특이사항 7건/.test(clip) && /■ 유형별\n유형\t건수/.test(clip) && /■ 처리할 것/.test(clip), clip.split('\n')[0]);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.click('[data-na="xlsx"]')]);
  // 시험용 크롬은 한글 내려받기 이름을 "download"로 바꾼다(실제 브라우저는 그대로) → 이름 대신 내용(엑셀 zip · 시트 이름)을 본다
  let xl = null; if (dl) { const p = await dl.path(); const buf = p ? fs.readFileSync(p) : Buffer.alloc(0); xl = { pk: buf.slice(0, 2).toString() === 'PK', size: buf.length, sheets: ['요약', '상세', '받은 파일'].every(n => buf.includes(Buffer.from(n))) || buf.includes(Buffer.from('xl/worksheets/sheet3.xml')) }; }
  rec('엑셀 내려받기(요약·상세·받은 파일 시트)', !!xl && xl.pk && xl.size > 3000 && xl.sheets, xl ? JSON.stringify(xl) : '내려받기 없음(엑셀 도구를 못 불러옴?)');
  rec('오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
  await ctx.close();
  { // 10) 휴대폰: 결론 → 미처리 → 숫자 → 요약 순 · 상세는 카드 · 가로 넘침 없음
    const { ctx, page } = await open(b, { naOld: true, role: 'mg', mobile: true, time: '2026-12-01T09:00:00+09:00' });
    await go(page); await page.waitForTimeout(400);
    for (const f of [F1, F2]) { await upload(page, [f]); await page.click('[data-na="apply"]'); await page.waitForTimeout(700); }
    const m = await page.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; const rb = document.querySelector('.na-rb');
      return { over: document.documentElement.scrollWidth > innerWidth + 1, order: y('.na-o1') < y('.na-o2') && y('.na-o2') < y('.na-o3') && y('.na-o3') < y('.na-o4') && y('.na-o4') < y('.na-o5'), card: rb ? getComputedStyle(rb).gridTemplateAreas.includes('c6') : false,
        clip: [...document.querySelectorAll('.na-wrap .card')].some(c => c.scrollWidth > c.clientWidth + 2) }; });
    rec('휴대폰: 결론 → 처리할 것 → 숫자 → 요약 → 상세(카드) · 넘침 없음', !m.over && m.order && m.card && !m.clip, JSON.stringify(m));
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
