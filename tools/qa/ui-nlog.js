// 야간 기록(2026-12-02): 직원이 OPS에서 예약 오류·시설·컴플레인을 직접 적는다 → 관리자 "월정산·특이사항"에 바로 보인다
//   · 프론트·관리자만 메뉴 · 검증(금액·증감 모순·미래 날짜) · 가리기 · 고치기(이력) · 상태 바꾸기 · 야간 마감(이상 없음) · 관리자 달력 · 휴대폰
const { open, chromium, go, setTime } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const issues = page => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:naIssue') || '{}')).map(([id, v]) => Object.assign({ id }, v)));
const imps = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:naImport') || '{}')));
const fid = (page, k) => page.evaluate(k2 => { const f = document.getElementById('nlForm'); return f ? 'nl' + k2 + '_' + f.dataset.tg : ''; }, k);
async function fill(page, vals) { for (const [k, v] of Object.entries(vals)) { const id = await fid(page, k); const el = page.locator('#' + id); const tag = await el.evaluate(e => e.tagName); if (tag === 'SELECT') await el.selectOption(v); else await el.fill(v); } }
const msg = page => page.evaluate(() => (document.querySelector('.na-msg') || {}).innerText || '');
(async () => {
  const b = await chromium.launch();
  { // 키핑·시설에는 메뉴가 없다
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-03T01:20:00+09:00' });
    rec('키핑: 야간 기록 메뉴 없음', !(await page.evaluate(() => !!document.querySelector('[data-tab="nlog"]'))), '');
    await ctx.close();
  }
  // 프론트 야간 근무: 12/3 01:20 = 12/2 밤 근무
  const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-03T01:20:00+09:00' });
  rec('프론트: 야간 기록 메뉴', await go(page, 'nlog'), '');
  const head = await page.evaluate(() => (document.querySelector('.nl-head') || {}).innerText || '');
  rec('근무일: 12/3 01:20 → 12/2 밤 · 아직 마감 안 함', /12\/2\(수\) 밤/.test(head) && /아직 마감 안 함/.test(head), head.replace(/\s+/g, ' ').slice(0, 80));
  const d0 = await page.inputValue('#' + await fid(page, 'Date'));
  rec('날짜 기본값 = 근무일', d0 === '2026-12-02', d0);
  // 1) 검증: 금액을 못 읽으면 막는다
  await fill(page, { Room: '1015', Type: '⑦ 이상값/오타', Ch: '아고다', Content: '금액 오타 확인 010-1234-5678 예약번호: 1234567890', Amt: '약 5만원' });
  await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(300);
  let m = await msg(page);
  rec('금액 "약 5만원" → 막고 안내(0원으로 저장 안 함)', /숫자로 적어/.test(m) && !(await issues(page)).length, m.slice(0, 60));
  const kept = await page.inputValue('#' + await fid(page, 'Content'));
  rec('막힌 뒤에도 적던 내용은 그대로', /금액 오타 확인/.test(kept), kept.slice(0, 30));
  // 2) 증감 모순
  await fill(page, { Amt: '', Before: '300000', After: '250,000', Dir: '증가' });
  await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(300);
  m = await msg(page);
  rec('정정 전 300,000 → 후 250,000인데 "증가" → 막음', /증감이 금액과 맞지/.test(m) && !(await issues(page)).length, m.slice(0, 70));
  // 3) 저장
  await fill(page, { Dir: '' });
  await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(400);
  let I = await issues(page);
  const x = I[0] || {};
  rec('저장: 1건 · 영향 금액 50,000 · 감소 · 직접 기록 표시', I.length === 1 && x.amt === 50000 && x.dir === '-' && x.dev === 'ops' && x.direct === true && !!x.uid && x.s === 'open' && x.type === '금액·글자 오타' && x.ch === '아고다', `amt ${x.amt} dir ${x.dir} dev ${x.dev} s ${x.s}`);
  rec('가리기: 전화·예약번호 저장 안 됨', !/010-1234-5678|1234567890/.test(JSON.stringify(I)) && /\*{6}7890/.test(x.content || ''), (x.content || '').slice(0, 60));
  const empty = await page.inputValue('#' + await fid(page, 'Content'));
  rec('저장한 뒤 입력 칸 비움', empty === '', JSON.stringify(empty));
  // 4) 시설·컴플레인
  await page.click('[data-nl="kind-cp"]'); await page.waitForTimeout(200);
  await setTime(page, await fid(page, 'Time'), '23:40');   // 시각은 "시"·"분" 두 칸으로 고른다
  await fill(page, { Room: '1203', Cat: '시설', Type: '수도/배관', Sev: '주의', Content: '온수가 미지근하다는 전화', Action: '시설팀 호출', St: '처리완료', Fu: '필요' });
  await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(400);
  I = await issues(page);
  const c = I.find(i => i.src === 'cp') || {};
  rec('시설·컴플레인 저장: 후속 조치 필요 → 확인 필요로 남음', I.length === 2 && c.type === '컴플레인 · 수도/배관' && c.cat === '시설' && c.sev === '주의' && c.s === 'chk' && c.time === '23:40' && !!c.handler, `type ${c.type} s ${c.s}`);
  // 5) 목록 · 고치기 · 상태
  const rows = await page.evaluate(() => document.querySelectorAll('.nl-row').length);
  rec('내가 적은 기록 2건', rows === 2, String(rows));
  await page.evaluate(id => { const b2 = document.querySelector(`[data-nl="open"][data-id="${id}"]`); if (b2 && b2.getAttribute('aria-expanded') !== 'true') b2.click(); }, x.id); await page.waitForTimeout(200);
  await page.click(`[data-nl="edit"][data-id="${x.id}"]`); await page.waitForTimeout(300);
  const pre = { c: await page.inputValue('#' + await fid(page, 'Content')), b: await page.inputValue('#' + await fid(page, 'Before')), t: await page.inputValue('#' + await fid(page, 'Type')) };
  rec('고치기: 적었던 값이 칸에 들어옴', /금액 오타 확인/.test(pre.c) && pre.b === '300000' && pre.t === '⑦ 이상값/오타', JSON.stringify(pre).slice(0, 90));
  await fill(page, { After: '240000' });
  await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(400);
  I = await issues(page); const x2 = I.find(i => i.id === x.id);
  rec('고친 뒤: 금액 60,000 · 이력에 전/후 · 건수 그대로', I.length === 2 && x2.amt === 60000 && x2.log.length === 2 && x2.log[0].act === '수정' && JSON.stringify(x2.log[0].ch).includes('50000') && x2.cAt === x.cAt, `amt ${x2.amt} log ${x2.log.map(l => l.act).join('>')}`);
  await page.evaluate(id => { const b2 = document.querySelector(`[data-nl="open"][data-id="${id}"]`); if (b2 && b2.getAttribute('aria-expanded') !== 'true') b2.click(); }, x.id); await page.waitForTimeout(200);
  await page.click(`[data-nl="st"][data-v="해결"][data-id="${x.id}"]`); await page.waitForTimeout(300);
  I = await issues(page);
  rec('상태 바꾸기: 해결 · 이력 남음', I.find(i => i.id === x.id).s === 'done' && I.find(i => i.id === x.id).log[0].act === '상태', I.find(i => i.id === x.id).stRaw);
  // 6) 야간 마감
  await page.click('[data-nl="close"]'); await page.waitForTimeout(400);
  let M = await imps(page);
  rec('야간 마감: 12/2 밤 · 2건 · 직접 기록', M.length === 1 && M[0].shift === '2026-12-02' && M[0].total === 2 && M[0].noIssue === false && M[0].direct === true, JSON.stringify(M[0] || {}).slice(0, 110));
  const head2 = await page.evaluate(() => (document.querySelector('.nl-head') || {}).innerText || '');
  rec('마감 뒤 화면: ✓ 마감함', /마감함/.test(head2), head2.replace(/\s+/g, ' ').slice(0, 70));
  await page.click('[data-nl="close"]'); await page.waitForTimeout(300);
  M = await imps(page);
  rec('마감 다시 눌러도 한 줄', M.length === 1, String(M.length));
  rec('오류 없음(프론트)', !log.filter(l => !/favicon|net::ERR/.test(l)).length, log.slice(0, 3).join(' | '));
  await page.close();
  // 7) 관리자: 바로 보인다(같은 브라우저 저장소)
  const A = await open(b, { role: 'mg', time: '2026-12-03T09:00:00+09:00', keep: ctx });
  await go(A.page, 'naudit'); await A.page.waitForTimeout(600);
  await A.page.evaluate(() => { const n = document.querySelector('[data-na="nextm"]'); const cur = (document.querySelector('.na-seg b') || {}).innerText || ''; if (!/12월/.test(cur) && n) n.click(); }); await A.page.waitForTimeout(400);
  const verdict = await A.page.evaluate(() => (document.querySelector('.na-verdict') || {}).innerText || '');
  rec('관리자 화면: 12월 특이사항 2건 · 금액 영향 −60,000원', /12월 특이사항 2건/.test(verdict) && /60,000/.test(verdict), verdict.slice(0, 80));
  const day2 = await A.page.evaluate(() => { const d = [...document.querySelectorAll('.na-cal .na-d')].find(e => e.title === '2026-12-02'); return d ? d.className + ' ' + d.innerText.replace(/\s+/g, ' ') : ''; });
  rec('받은 날 달력: 12/2 = 받음 2건', /na-got/.test(day2) && /2건/.test(day2), day2);
  await A.page.evaluate(id => { const b2 = document.querySelector(`.na-o5 [data-naopen="${id}"]`); if (b2) b2.click(); }, c.id); await A.page.waitForTimeout(300);
  const det = await A.page.evaluate(() => (document.querySelector('.na-det') || {}).innerText || '');
  rec('상세: "OPS 야간 기록에서 직접 적음" · 상태 바꾸기 버튼', /직접 적음/.test(det) && /상태 바꾸기/.test(det), det.replace(/\s+/g, ' ').slice(0, 90));
  await A.page.click(`[data-nast="처리중"][data-id="${c.id}"]`); await A.page.waitForTimeout(300);
  I = await issues(A.page);
  rec('관리자가 상태 바꿈: 처리중 → 미해결로 집계', I.find(i => i.id === c.id).s === 'open' && I.find(i => i.id === c.id).uid === c.uid, I.find(i => i.id === c.id).stRaw);
  rec('오류 없음(관리자)', !A.log.filter(l => !/favicon|net::ERR/.test(l)).length, A.log.slice(0, 3).join(' | '));
  await ctx.close();
  // 8) 기록 없는 밤 → 이상 없음으로 마감 · 휴대폰
  const P = await open(b, { role: 'fo', mobile: true, time: '2026-12-04T05:30:00+09:00' });
  await go(P.page, 'nlog');
  const btn = await P.page.evaluate(() => (document.querySelector('[data-nl="close"]') || {}).innerText || '');
  await P.page.click('[data-nl="close"]'); await P.page.waitForTimeout(400);
  const M2 = await imps(P.page);
  rec('기록 없는 밤: "이상 없음으로 마감" → 0건 · 이상 없음', /이상 없음으로 마감/.test(btn) && M2.length === 1 && M2[0].noIssue === true && M2[0].shift === '2026-12-03', btn + ' · ' + JSON.stringify(M2[0] || {}).slice(0, 60));
  const over = await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  rec('휴대폰: 가로 넘침 없음', over <= 1, '넘침 ' + over + 'px');
  rec('오류 없음(휴대폰)', !P.log.filter(l => !/favicon|net::ERR/.test(l)).length, P.log.slice(0, 3).join(' | '));
  await P.ctx.close();
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + e.message); process.exit(1); });
