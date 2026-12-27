// 야간 기록(2026-12-02): 직원이 OPS에서 예약 오류·시설·컴플레인을 직접 적는다 → 관리자 "특이사항"에 바로 보인다
//   · 프론트·관리자만 메뉴 · 검증(금액·증감 모순·미래 날짜) · 가리기 · 고치기(이력) · 상태 바꾸기 · 야간 마감(이상 없음) · 관리자 달력 · 휴대폰
const { open, chromium, go, setTime } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const issues = page => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:naIssue') || '{}')).map(([id, v]) => Object.assign({ id }, v)));
const imps = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:naImport') || '{}')));
const fid = (page, k) => page.evaluate(k2 => { const f = document.getElementById('nlForm'); return f ? 'nl' + k2 + '_' + f.dataset.tg : ''; }, k);
async function fill(page, vals) { for (const [k, v] of Object.entries(vals)) { const id = await fid(page, k); const el = page.locator('#' + id); const tag = await el.evaluate(e => e.tagName); if (tag === 'SELECT') await el.selectOption(v); else await el.fill(v); } }
const msg = page => page.evaluate(() => (document.querySelector('.na-msg') || {}).innerText || '');
// 고정 시간 대신 "될 때까지" 기다린다(최대 ms). 끝까지 안 되면 마지막 값을 그대로 돌려준다 → 통과·실패는 아래 rec가 가린다(느린 기기에서 거짓 실패를 줄임)
async function until(page, read, ok, ms = 6000) { const t0 = Date.now(); for (;;) { const v = await read(page); if (ok(v) || Date.now() - t0 > ms) return v; await page.waitForTimeout(50); } }
// 시계를 옮긴 뒤 다시 열기(2026-12-19 #661 점검 조각 4/5 "page.reload: net::ERR_ABORTED"): 옮긴 시각이 다른 날이면 앱이 1초마다 날짜를 보고
//   3분 넘게 손대지 않은 화면을 스스로 다시 연다(app.js tickClock — 아래 11번이 확인하는 동작). 시계를 옮긴 직후 시험도 pg.reload()를 부르면 두 새로고침이 겹쳐 중단된다.
//   → 먼저 빈 쪽(about:blank)으로 떠나 옛 화면을 닫고, 시계를 옮긴 뒤 같은 주소를 연다 — 새로고침은 하나뿐이고 옛 화면이 새 날짜를 보는 틈이 없다.
//   (앱의 자동 다시 열기를 기다리는 방식은 옛 화면이 새 날짜로 1초가량 살아 있어 뒤 저장이 흔들렸다 — 6번 중 3번 실패, main은 3번 모두 통과). 확인 내용은 그대로
async function reloadAt(page, t) {
  const url = page.url();
  await page.goto('about:blank');
  await page.clock.setFixedTime(new Date(t));
  await page.goto(url);
}
// 새로 고친 뒤 화면이 다 뜰 때까지: 저장소 연결 → 첫 그리기가 끝나면 바닥 안내 글(#foot)이 채워진다
const ready = page => until(page, p => p.evaluate(() => ((document.getElementById('foot') || {}).textContent || '').trim()), Boolean, 8000);
const nlReady = page => until(page, p => p.evaluate(() => !!document.querySelector('.nl-head') && !!document.getElementById('nlForm')), Boolean);   // 야간 기록 화면이 그려질 때까지
const rowsN = page => page.evaluate(() => document.querySelectorAll('.nl-row').length);
(async () => {
  const b = await chromium.launch();
  { // 키핑·시설에는 메뉴가 없다
    const { ctx, page } = await open(b, { naOld: true, role: 'hk', time: '2026-12-03T01:20:00+09:00' });
    rec('키핑: 야간 기록 메뉴 없음', !(await page.evaluate(() => !!document.querySelector('[data-tab="nlog"]'))), '');
    await ctx.close();
  }
  // 프론트 야간 근무: 12/3 01:20 = 12/2 밤 근무
  const { ctx, page, log } = await open(b, { naOld: true, role: 'fo', time: '2026-12-03T01:20:00+09:00' });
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
  const A = await open(b, { naOld: true, role: 'mg', time: '2026-12-03T09:00:00+09:00', keep: ctx });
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
  const P = await open(b, { naOld: true, role: 'fo', mobile: true, time: '2026-12-04T05:30:00+09:00' });
  await go(P.page, 'nlog');
  const btn = await P.page.evaluate(() => (document.querySelector('[data-nl="close"]') || {}).innerText || '');
  await P.page.click('[data-nl="close"]'); await P.page.waitForTimeout(400);
  const M2 = await imps(P.page);
  rec('기록 없는 밤: "이상 없음으로 마감" → 0건 · 이상 없음', /이상 없음으로 마감/.test(btn) && M2.length === 1 && M2[0].noIssue === true && M2[0].shift === '2026-12-03', btn + ' · ' + JSON.stringify(M2[0] || {}).slice(0, 60));
  const over = await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  rec('휴대폰: 가로 넘침 없음', over <= 1, '넘침 ' + over + 'px');
  rec('오류 없음(휴대폰)', !P.log.filter(l => !/favicon|net::ERR/.test(l)).length, P.log.slice(0, 3).join(' | '));
  await P.ctx.close();
  // 9) 2026-12-03 나이트 오딧 파일을 직원이 직접 올린다 · 환불 대기 + 처리 예정일 · 관리자 "아직 안 끝난 특이사항 전체"
  {
    const fs = require('fs');
    const F = n => ({ name: n, mimeType: 'application/json', buffer: fs.readFileSync(process.env.S + '/na/' + n) });
    const F2 = 'UHC_직원기록_야간A_20261201-0612.json';
    const U = await open(b, { naOld: true, role: 'fo', time: '2026-12-01T06:20:00+09:00' });
    const pg = U.page; await go(pg, 'nlog'); await pg.waitForTimeout(400);
    const upTxt = await pg.evaluate(() => (document.querySelector('.nl-up') || {}).innerText || '');
    rec('야간 기록 화면: 나이트 오딧 파일 올리기 · "OPS로 자료 전달" 안내', /나이트 오딧 파일 올리기/.test(upTxt) && /OPS로 자료 전달/.test(upTxt) && /관리자에게 따로 보내지 않아도/.test(upTxt), upTxt.replace(/\s+/g, ' ').slice(0, 90));
    await pg.setInputFiles('#nlFile', [F(F2)]);
    let m2 = await until(pg, msg, t => /새 기록 7건/.test(t)), I2 = await issues(pg), M3 = await imps(pg);
    const uid = (I2[0] || {}).uid;
    rec('파일 올림: 기록 7건 · 올린 사람 계정 · 받은 파일 한 줄(직원 직접)', /파일 1개\(11\/30 밤\)/.test(m2) && /새 기록 7건/.test(m2) && I2.length === 7 && !!uid && I2.every(i => i.uid === uid && i.dev !== 'ops') && M3.length === 1 && M3[0].self === true && M3[0].uid === uid && M3[0].shift === '2026-11-30', m2.slice(0, 100));
    rec('가리기: 파일의 카드·전화·이름·예약번호 저장 안 됨', !['0000-1111-2222-3333', '010-0000-0000', 'Zzfake', '9000000001', 'Zzwechat'].some(t => JSON.stringify(I2).includes(t)), '');
    const hd = await pg.evaluate(() => (document.querySelector('.nl-head') || {}).innerText || '');
    rec('올린 밤은 마감한 것으로 남음', /마감함/.test(hd) && /나이트 오딧 파일 올림/.test(hd), hd.replace(/\s+/g, ' ').slice(0, 90));
    rec('목록: 올린 기록 7건이 내 기록으로 보임', (await until(pg, rowsN, n => n === 7)) === 7, '');
    await pg.setInputFiles('#nlFile', [F(F2)]);
    m2 = await until(pg, msg, t => /새 기록 0건/.test(t)); I2 = await issues(pg); M3 = await imps(pg);
    rec('같은 파일 다시: 새 0 · 이미 올린 7 · 줄 안 늘어남', /새 기록 0건/.test(m2) && /이미 올린 기록 7건/.test(m2) && I2.length === 7 && M3.length === 1 && M3[0].again === 1, m2.slice(0, 90));
    await pg.setInputFiles('#nlFile', [F('not-na.json')]);
    m2 = await until(pg, msg, t => /올리지 못한 파일/.test(t));
    rec('다른 파일: 거절하고 이유를 알려 줌 · 저장 없음', /올리지 못한 파일/.test(m2) && /OPS로 자료 전달/.test(m2) && (await issues(pg)).length === 7, m2.slice(0, 90));
    // 올린 기록: 내용 고치기는 없고(나이트 오딧에서 고쳐 다시 올림), 상태·처리 예정일은 여기서
    const a1 = I2.find(i => /_a1$/.test(i.id));
    await pg.click(`[data-nl="open"][data-id="${a1.id}"]`); await pg.waitForTimeout(200);
    const dt = await pg.evaluate(() => ({ edit: !!document.querySelector('.nl-row.on [data-nl="edit"]'), due: !!document.querySelector('.nl-row.on [data-nadue]'), t: (document.querySelector('.nl-row.on .na-det') || {}).innerText || '' }));
    rec('올린 기록 상세: 내용 고치기 없음 · 상태 바꾸기 · 처리 예정일', !dt.edit && dt.due && /상태 바꾸기/.test(dt.t) && /나이트 오딧 파일로 올림/.test(dt.t), dt.t.replace(/\s+/g, ' ').slice(0, 80));
    await pg.fill(`[data-nadue="${a1.id}"]`, '2026-12-18'); await pg.dispatchEvent(`[data-nadue="${a1.id}"]`, 'change'); await pg.waitForTimeout(400);
    I2 = await issues(pg);
    rec('처리 예정일 12/18 저장(이력 남음 · 수정 시각 그대로)', I2.find(i => i.id === a1.id).due === '2026-12-18' && I2.find(i => i.id === a1.id).log[0].act === '예정일' && I2.find(i => i.id === a1.id).uAt === a1.uAt, '');
    // 환불 대기를 직접 적는다(12/4 취소 → 12/18 환불 예정)
    await reloadAt(pg, '2026-12-05T01:10:00+09:00'); await ready(pg);
    const k = pg.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await pg.waitForTimeout(500); }
    await go(pg, 'nlog'); await nlReady(pg); await pg.waitForTimeout(400);
    await fill(pg, { Room: '905', Type: '⑪ 환불 대기(취소됐고 환불·정산 전)', Ch: '아고다', Content: '12/4 무료 취소 · 환불은 12/18 예정', Amt: '180000', Dir: '감소', Due: '2026-12-18' });
    await pg.click('#nlForm button[type=submit]'); await pg.waitForTimeout(500);
    I2 = await issues(pg);
    const rf = I2.find(i => i.type === '환불 대기') || {};
    rec('환불 대기 저장: 유형 · 금액 −180,000 · 처리 예정일 12/18 · 미해결', rf.due === '2026-12-18' && rf.amt === 180000 && rf.dir === '-' && rf.s === 'open' && rf.date === '2026-12-04' && rf.dev === 'ops', JSON.stringify({ due: rf.due, amt: rf.amt, d: rf.date }) + ' ' + (await msg(pg)).slice(0, 60));
    rec('오류 없음(직원 올리기)', !U.log.filter(l => !/favicon|net::ERR/.test(l)).length, U.log.slice(0, 3).join(' | '));
    await pg.close();
    // 관리자: 12/20 — 예정일(12/18)이 지남 · 11월에 생긴 건도 12월 화면 맨 위에 그대로
    const A2 = await open(b, { naOld: true, role: 'mg', time: '2026-12-20T10:00:00+09:00', keep: U.ctx });
    await U.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await go(A2.page, 'naudit');
    const ac = await until(A2.page, pg2 => pg2.evaluate(() => ({ ym: (document.querySelector('.na-seg b') || {}).innerText, h: (document.querySelector('.na-allv') || {}).innerText || '', rows: [...document.querySelectorAll('.na-all .na-arow')].map(r => r.innerText.replace(/\s+/g, ' ')), chips: (document.querySelector('.na-chips') || {}).innerText || '',
      note: [...document.querySelectorAll('.sl-notes li')].map(l => l.innerText).join(' | '), firstOver: (document.querySelector('.na-all .na-arow') || {}).className || '' })), v => v.rows.length === 6);
    // 안 끝난 것: a1(미해결·예정 12/18) a3(확인필요) a5(보류) a6(확인필요) c1(보고필요) + 환불 대기 = 6건, 예정일 지남 2건(a1 · 환불 대기)
    rec('관리자 12월 화면: 아직 안 끝난 특이사항 전체 6건 · 예정일 지남 2건 · 넘어온 것 5건', /2026년 12월/.test(ac.ym) && /6건/.test(ac.h) && /예정일 지남 2건/.test(ac.h) && /넘어온 것 5건/.test(ac.h) && ac.rows.length === 6, ac.h);
    rec('순서: 예정일 지난 것이 맨 위 · 보류도 들어 있음 · 며칠째 표시', /over/.test(ac.firstOver) && /지남/.test(ac.rows[0]) && ac.rows.some(r => /보류/.test(r)) && /\d+일째/.test(ac.rows[0]) && /보류 1건/.test(ac.chips), ac.rows[0].slice(0, 90));
    await A2.page.click(`.na-all [data-naopen="o:${a1.id}"]`); await A2.page.waitForTimeout(300);
    const ad = await A2.page.evaluate(() => (document.querySelector('.na-all .na-det') || {}).innerText || '');
    rec('파일로 받은 기록도 관리자가 여기서 상태를 바꿀 수 있음 · "직원이 OPS에 직접 올림" 표시', /상태 바꾸기/.test(ad) && /직원이 OPS에 직접 올림/.test(ad) && /처리 예정일/.test(ad), ad.replace(/\s+/g, ' ').slice(0, 80));
    await A2.page.click(`.na-all [data-nast="해결"][data-id="${a1.id}"]`); await A2.page.waitForTimeout(400);
    I2 = await issues(A2.page);
    const ac2 = await A2.page.evaluate(() => ({ h: (document.querySelector('.na-allv') || {}).innerText || '', n: document.querySelectorAll('.na-all .na-arow').length }));
    rec('해결로 바꾸면 모아보기에서 빠짐(5건 · 예정일 지남 1건) · 끝난 때 남음', I2.find(i => i.id === a1.id).s === 'done' && !!I2.find(i => i.id === a1.id).doneAt && ac2.n === 5 && /5건/.test(ac2.h) && /예정일 지남 1건/.test(ac2.h), ac2.h);
    await A2.page.click('[data-na="copy"]'); await A2.page.waitForTimeout(300);
    const clip2 = await A2.page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    rec('보고서 복사: 아직 안 끝난 특이사항 전체(다른 달에서 넘어온 것 포함)', /\[아직 안 끝난 특이사항 전체 · 12\/20 기준\] 아직 안 끝난 특이사항 5건/.test(clip2) && /12\/18\(지남\)/.test(clip2) && /발생일\t며칠째/.test(clip2) && /11\/30/.test(clip2), (clip2.split('\n').find(l => /아직 안 끝난/.test(l)) || '').slice(0, 120));
    const [dl2] = await Promise.all([A2.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), A2.page.click('[data-na="xlsx"]')]);
    let xs = null; if (dl2) { const p2 = await dl2.path(); const X2 = require('xlsx'); const wb2 = X2.read(fs.readFileSync(p2)); const sh = wb2.Sheets['미결 전체']; xs = { names: wb2.SheetNames.join(','), rows: sh ? X2.utils.sheet_to_json(sh, { header: 1 }).length : 0, a1: sh && sh.A1 ? sh.A1.v : '' }; }
    rec('엑셀: "미결 전체" 시트(머리 4줄 + 5건)', !!xs && /미결 전체/.test(xs.names) && xs.rows === 9 && /5건/.test(xs.a1), xs ? JSON.stringify(xs).slice(0, 150) : '내려받기 없음');
    rec('오류 없음(관리자 모아보기)', !A2.log.filter(l => !/favicon|net::ERR/.test(l)).length, A2.log.slice(0, 3).join(' | '));
    await A2.page.close();
    // 휴대폰 너비
    const A3 = await open(b, { naOld: true, role: 'mg', time: '2026-12-20T10:00:00+09:00', keep: U.ctx });
    await A3.page.setViewportSize({ width: 390, height: 800 }); await go(A3.page, 'naudit'); await A3.page.waitForTimeout(600);
    const mo = await A3.page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, clip: (c => c ? c.scrollWidth - c.clientWidth : -1)(document.querySelector('.na-all')) }));
    await go(A3.page, 'nlog'); await A3.page.waitForTimeout(400);
    const mo2 = await A3.page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, up: !!document.querySelector('.nl-up #nlFile') }));
    rec('휴대폰: 모아보기 · 야간 기록 파일 올리기 가로 넘침 없음', mo.over <= 1 && mo.clip <= 2 && mo.clip >= 0 && mo2.over <= 1 && mo2.up, JSON.stringify({ mo, mo2 }));
    await U.ctx.close();
  }
  // 10) 2026-12-03 야간 파트 함께 보기: 설정 "본관·신관 모두 보는 직원"에 켜진 프론트 직원끼리 야간 기록을 함께 보고 처리(DB 규칙 0023 · 화면은 같은 조건으로 걸러 봄)
  {
    const fs = require('fs');
    const F2 = { name: 'UHC_직원기록_야간A_20261201-0612.json', mimeType: 'application/json', buffer: fs.readFileSync(process.env.S + '/na/UHC_직원기록_야간A_20261201-0612.json') };
    const as = async (page, name, time) => {   // 그 직원으로 다시 들어온다(로그인 없는 시험 모드: 계정 대신 이름표)
      await page.evaluate(n => localStorage.setItem('opsFrameUi:staffTestUid', n), name);
      if (time) await reloadAt(page, time); else await page.reload();
      await ready(page);
      const k = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); }
      await go(page, 'nlog'); await nlReady(page); await page.waitForTimeout(500);
    };
    const view = page => page.evaluate(() => ({ h: ((document.querySelector('.nl-row') || document.querySelector('.empty') || document.body).closest('section').querySelector('h2') || {}).innerText || '', rows: document.querySelectorAll('.nl-row').length, by: document.querySelectorAll('.nl-row .nl-by').length, foot: ([...((document.querySelector('.nl-row') || document.querySelector('.empty') || document.body).closest('section') || document).querySelectorAll(':scope > p.sub')].pop() || {}).innerText || '', head: (document.querySelector('.nl-head') || {}).innerText || '' }));
    const U = await open(b, { naOld: true, role: 'fo', time: '2026-12-04T23:30:00+09:00' });
    const pg = U.page;
    await pg.evaluate(async () => { window.__guardRole = 'MG'; try { for (const [name, dept] of [['김야간', 'FO'], ['박야간', 'FO'], ['최주간', 'FO'], ['이키핑', 'HK']]) await OPS.Store.add(OPS.COL.staff, { name, dept, active: true, propertyId: 'p1', createdAt: Date.now() }); } finally { window.__guardRole = ''; } });
    // 관리자: 설정 카드에서 김야간 · 박야간을 켠다(안내 문구 확인)
    const mg = await open(b, { naOld: true, role: 'mg', time: '2026-12-04T23:30:00+09:00', keep: U.ctx });
    await go(mg.page, 'settings'); await mg.page.waitForTimeout(400);
    const note = await mg.page.evaluate(() => (document.querySelector('.bothc .bothn') || {}).innerText || '');
    await mg.page.locator('[data-bothb="test:김야간"]').check(); await mg.page.waitForTimeout(600);
    await mg.page.locator('[data-bothb="test:박야간"]').check(); await mg.page.waitForTimeout(600);
    const saved = await mg.page.evaluate(() => ((JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main || {}).bothB || []).join(','));
    rec('설정 카드: "프론트 직원을 켜면 야간 파트" 안내 · 김야간 · 박야간 켬', /야간 파트/.test(note) && /야간 기록/.test(note) && /금액/.test(note) && saved === 'test:김야간,test:박야간', note.replace(/\s+/g, ' ').slice(0, 70) + ' · ' + saved);
    // 김야간(12/4 밤): 나이트 오딧 파일을 올리고, 환불 대기 1건을 직접 적는다(기입 오류자 포함)
    await as(pg, '김야간');
    let v = await view(pg);
    rec('야간 파트 직원 화면: 제목 "야간 파트 기록" · 함께 본다는 안내', /야간 파트 기록/.test(v.h) && /동료가 적거나 올린 기록/.test(v.foot) && /야간 파트가 적거나 올린/.test(v.head), v.h.replace(/\s+/g, ' ') + ' · ' + v.foot.slice(0, 50));
    await pg.setInputFiles('#nlFile', [F2]); await pg.waitForTimeout(900);
    await fill(pg, { Room: '905', Type: '⑪ 환불 대기(취소됐고 환불·정산 전)', Ch: '아고다', Content: '12/4 무료 취소 · 환불은 12/18 예정', Amt: '180000', Dir: '감소', Due: '2026-12-18', ErrBy: '홍길동' });
    await pg.click('#nlForm button[type=submit]'); await pg.waitForTimeout(500);
    let I = await issues(pg), M = await imps(pg);
    const rf = I.find(i => i.type === '환불 대기') || {};
    rec('김야간이 올리고 적은 기록 8건 모두 김야간 계정', I.length === 8 && I.every(i => i.uid === 'test:김야간') && M.length === 1 && M[0].uid === 'test:김야간', I.length + '건 · ' + [...new Set(I.map(i => i.uid))].join(','));
    // 기입 오류자(0024): 야간 기록 문서에는 없고 따로(naErr) 저장 · 적은 본인은 본다
    const errDocs = page => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:naErr') || '{}')).map(([id, v]) => Object.assign({ id }, v)));
    let E = await errDocs(pg);
    const eRf = E.find(e => e.id === rf.id) || {};
    rec('기입 오류자는 따로 저장: 야간 기록 문서 · 이력에는 없음 · naErr에 주인 계정과 함께', !JSON.stringify(I).includes('홍길동') && I.every(i => !('errBy' in i)) && eRf.errBy === '홍길동' && eRf.uid === 'test:김야간' && E.every(e => e.uid === 'test:김야간'), `naErr ${E.length}건`);
    if (!(await pg.locator('.nl-row.on [data-nl="edit"]').count())) { await pg.click(`[data-nl="open"][data-id="${rf.id}"]`); await pg.waitForTimeout(250); }   // 저장 직후에는 그 줄이 이미 펼쳐져 있다
    const own = await pg.evaluate(() => ((document.querySelector('.nl-row.on .na-det') || {}).innerText || '').replace(/\s+/g, ' '));
    await pg.click(`.nl-row.on [data-nl="edit"]`); await pg.waitForTimeout(300);
    const ownEd = await pg.inputValue('#' + await fid(pg, 'ErrBy'));
    await pg.click('[data-nl="cancel"]'); await pg.waitForTimeout(200);
    rec('적은 본인: 상세와 고치기 칸에 기입 오류자가 보임("관리자와 나만 봄")', /기입 오류자 홍길동/.test(own) && /관리자와 나만 봄/.test(own) && ownEd === '홍길동', own.slice(0, 80));
    // 박야간(12/18 밤 — 환불이 처리된 날): 앞 근무자가 남긴 건이 보이고, 끝낼 수 있다
    await as(pg, '박야간', '2026-12-18T23:10:00+09:00');
    v = await view(pg);
    const exp = I.filter(i => i.date >= '2026-11-18' || i.s !== 'done').length;   // 30일이 지난 끝난 건은 "더 보기"에 접힌다(안 끝난 건은 계속 보임)
    rec('동료(박야간) 화면: 김야간의 기록이 보임(안 끝난 건 전부) · 줄마다 적은 사람 이름표', exp >= 7 && v.rows === exp && v.by === exp && /아직 안 끝난 것/.test(v.h) && I.filter(i => i.s !== 'done').length === Number((v.h.match(/아직 안 끝난 것 (\d+)건/) || [])[1]), `줄 ${v.rows}/${I.length} · 이름표 ${v.by} · ${v.h.replace(/\s+/g, ' ').slice(0, 60)}`);
    await pg.click(`[data-nl="open"][data-id="${rf.id}"]`); await pg.waitForTimeout(250);
    let dt = await pg.evaluate(() => ({ edit: !!document.querySelector('.nl-row.on [data-nl="edit"]'), due: !!document.querySelector('.nl-row.on [data-nadue]'), st: document.querySelectorAll('.nl-row.on [data-nl="st"]').length, t: ((document.querySelector('.nl-row.on .na-det') || {}).innerText || '').replace(/\s+/g, ' ') }));
    const leak = await pg.evaluate(() => document.body.innerHTML.includes('홍길동') || document.body.innerHTML.includes('기입 오류자</dt>'));
    rec('동료 기록 상세: 적은 사람은 보이고 기입 오류자는 안 보임(화면 어디에도 없음) · 상태 · 처리 예정일은 바꿀 수 있고 내용 고치기는 없음', !dt.edit && dt.due && dt.st === 4 && /적은 사람/.test(dt.t) && /야간 파트 동료/.test(dt.t) && !/기입 오류자/.test(dt.t) && !leak && /내용은 적은 사람이 고칩니다/.test(dt.t), dt.t.slice(0, 110));
    // 프론트 부서장(관리자급)은 본다
    await pg.evaluate(() => localStorage.setItem('opsFrameUi:staffTestHead', '1')); await as(pg, '박야간');
    await pg.click(`[data-nl="open"][data-id="${rf.id}"]`); await pg.waitForTimeout(250);
    const hd2 = await pg.evaluate(() => ((document.querySelector('.nl-row.on .na-det') || {}).innerText || '').replace(/\s+/g, ' '));
    rec('프론트 부서장(관리자급): 동료 기록의 기입 오류자가 보임', /기입 오류자 홍길동/.test(hd2), hd2.slice(0, 80));
    // 2026-12-03 0025: 프론트 책임 매니저도 본다(서버 private.na_err_ok와 같은 조건)
    await pg.evaluate(() => { localStorage.removeItem('opsFrameUi:staffTestHead'); localStorage.setItem('opsFrameUi:staffTestLead', '1'); }); await as(pg, '박야간');
    await pg.click(`[data-nl="open"][data-id="${rf.id}"]`); await pg.waitForTimeout(250);
    const ld2 = await pg.evaluate(() => ((document.querySelector('.nl-row.on .na-det') || {}).innerText || '').replace(/\s+/g, ' '));
    rec('프론트 책임 매니저: 동료 기록의 기입 오류자가 보임', /기입 오류자 홍길동/.test(ld2), ld2.slice(0, 80));
    await pg.evaluate(() => localStorage.removeItem('opsFrameUi:staffTestLead'));
    await pg.evaluate(() => localStorage.removeItem('opsFrameUi:staffTestHead')); await as(pg, '박야간');
    await pg.click(`[data-nl="open"][data-id="${rf.id}"]`); await pg.waitForTimeout(250);
    await pg.click(`.nl-row.on [data-nl="st"][data-v="해결"]`); await pg.waitForTimeout(500);
    I = await issues(pg);
    const r2 = I.find(i => i.id === rf.id) || {};
    rec('동료가 "해결"로 바꿈: 끝난 때 남음 · 기록 주인은 김야간 그대로 · 이력에 상태 변경', r2.s === 'done' && !!r2.doneAt && r2.uid === 'test:김야간' && r2.log[0].act === '상태', JSON.stringify({ s: r2.s, uid: r2.uid, act: r2.log && r2.log[0].act }));
    const a1 = I.find(i => /_a1$/.test(i.id));
    await pg.click(`[data-nl="open"][data-id="${a1.id}"]`); await pg.waitForTimeout(250);
    await pg.fill(`[data-nadue="${a1.id}"]`, '2026-12-24'); await pg.dispatchEvent(`[data-nadue="${a1.id}"]`, 'change'); await pg.waitForTimeout(400);
    I = await issues(pg);
    rec('동료가 처리 예정일을 적음: 저장 · 주인 그대로', I.find(i => i.id === a1.id).due === '2026-12-24' && I.find(i => i.id === a1.id).uid === 'test:김야간', '');
    await pg.setInputFiles('#nlFile', [F2]); await pg.waitForTimeout(900);
    const m3 = await msg(pg); I = await issues(pg); M = await imps(pg);
    const E2 = await errDocs(pg);
    rec('동료가 상태 · 예정일 · 파일을 건드려도 기입 오류자 문서는 그대로(주인 · 값)', JSON.stringify(E2.map(e => [e.id, e.uid, e.errBy]).sort()) === JSON.stringify(E.map(e => [e.id, e.uid, e.errBy]).sort()) && !JSON.stringify(I).includes('홍길동'), `naErr ${E2.length}건`);
    rec('동료가 같은 파일을 다시 올림: 겹침 없이 "이미 올린 기록 7건" · 주인 · 받은 파일 줄 그대로', /이미 올린 기록 7건/.test(m3) && !/다른 사람이 먼저/.test(m3) && I.length === 8 && I.every(i => i.uid === 'test:김야간') && M.length === 1 && M[0].uid === 'test:김야간' && M[0].again === 1, m3.slice(0, 90));
    await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(300);
    const mo = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    rec('휴대폰 너비: 야간 파트 목록 가로 넘침 없음', mo <= 1, '넘침 ' + mo);
    await pg.setViewportSize({ width: 1366, height: 900 });
    // 최주간(켜지 않은 프론트 직원): 전처럼 자기 기록만
    await as(pg, '최주간');
    v = await view(pg);
    rec('켜지 않은 프론트 직원: 남의 기록 0건 · 제목 "내가 적거나 올린 기록"', v.rows === 0 && /내가 적거나 올린 기록/.test(v.h) && !/야간 파트/.test(v.h + v.foot), v.h.replace(/\s+/g, ' ') + ' · 줄 ' + v.rows);
    // 박야간을 끄면 바로 자기 것만
    await go(mg.page, 'settings'); await mg.page.waitForTimeout(400);   // 시험 시계는 탭이 함께 쓴다 → 날짜가 바뀌어 첫 화면으로 돌아가 있으므로 설정을 다시 연다
    await mg.page.locator('[data-bothb="test:박야간"]').uncheck(); await mg.page.waitForTimeout(600);
    await as(pg, '박야간');
    v = await view(pg);
    rec('끄면 다시 자기 기록만(박야간 0건)', v.rows === 0 && /내가 적거나 올린 기록/.test(v.h), '줄 ' + v.rows);
    // 관리자 화면에는 그대로 전체
    await go(mg.page, 'naudit');
    // 고정 600ms 대기 대신: 「아직 안 끝난 특이사항」 칸이 그려지고 해결한 건이 빠질 때까지(최대 8초) 기다린다 — 느린 CI에서 흔들리던 자리(2026-12-18 #564 조각 4/5)
    await mg.page.waitForFunction(() => { const t = (document.querySelector('.na-all') || {}).innerText || ''; return /건/.test(t) && !/환불 대기/.test(t); }, null, { timeout: 8000 }).catch(() => {});
    const adm = await mg.page.evaluate(() => (document.querySelector('.na-all') || {}).innerText || '');
    // 관리자 화면: 기입 오류자 보기를 켜면 보인다(해결한 환불 대기 건 = 12월 목록)
    await mg.page.evaluate(id => { const b = document.querySelector('[data-naopen="' + id + '"], [data-na="open"][data-id="' + id + '"]'); if (b) b.click(); }, rf.id); await mg.page.waitForTimeout(300);
    const eb = mg.page.locator('[data-na="errby"]').first(); if (await eb.count()) { await eb.click(); await mg.page.waitForTimeout(300); }
    const admHtml = await mg.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    rec('관리자 화면: 기입 오류자 보기를 켜면 그 기록의 기입 오류자가 보임', /기입 오류자/.test(admHtml) && /홍길동/.test(admHtml), (admHtml.match(/기입 오류자.{0,30}/) || [''])[0]);
    rec('관리자 "아직 안 끝난 특이사항"에는 전체가 그대로(해결한 환불 대기는 빠짐)', /건/.test(adm) && !/환불 대기/.test(adm), adm.replace(/\s+/g, ' ').slice(0, 80));
    const errs = U.log.concat(mg.log).filter(l => !/favicon|net::ERR/.test(l));
    rec('오류 없음(야간 파트 함께 보기)', !errs.length, errs.slice(0, 3).join(' | '));
    await U.ctx.close();
  }
  // 11) 2026-12-03 자정이 지나면 화면이 스스로 다시 열린다(3분 넘게 손대지 않았을 때 · 보던 탭에서 바로 시작)
  //     야간 기록 · 월정산 탭은 첫 그리기에서 저장소를 부르는데 그때는 저장소 연결 전이라, 시작이 통째로 멈췄다("연결하는 중…"에서 멈춤 · 저장 안 됨).
  //     연결된 뒤에 받도록 고침(app.js nlSub · naSub). 전체 시험에서 가끔 나던 "Store.addOnce is not a function" 6건 실패의 원인이기도 하다
  for (const [role, tab, sel, name] of [['fo', 'nlog', '.nl-head', '야간 기록'], ['mg', 'naudit', '.na-seg', '특이사항']]) {
    const U = await open(b, { naOld: true, role, time: '2026-12-04T23:58:00+09:00' }); const pg = U.page;
    const shown = p => p.evaluate(q => !!document.querySelector(q), sel);
    await go(pg, tab); await until(pg, shown, Boolean);
    await pg.evaluate(() => document.activeElement && document.activeElement.blur());
    const nav = pg.waitForEvent('load', { timeout: 10000 }).then(() => true).catch(() => false);
    await pg.clock.fastForward('00:06:00');   // 자정이 지나고 6분 동안 아무도 만지지 않음
    const reloaded = await nav; await ready(pg); await until(pg, shown, Boolean);
    const s = await pg.evaluate(q => ({ store: !!OPS.Store.backend, view: !!document.querySelector(q), day: (document.getElementById('clockD') || {}).innerText || '', wait: /연결하는 중/.test(document.body.innerText) }), sel);
    rec(`자정 뒤 스스로 다시 열림: ${name} 화면이 그대로 뜸(저장소 연결됨 · "연결하는 중"에 멈추지 않음)`, reloaded && s.store && s.view && !s.wait && /12\/5/.test(s.day), JSON.stringify(s));
    if (tab === 'nlog') {
      let I = [];
      if (s.view) {   // 화면이 안 떴으면 적을 칸이 없다 → 아래 줄이 실패로 남는다(시험은 멈추지 않음)
        await fill(pg, { Room: '702', Type: '⑦ 이상값/오타', Ch: '아고다', Content: '자정 넘어 적은 기록', Amt: '10000', Dir: '감소' });
        await pg.click('#nlForm button[type=submit]');
        I = await until(pg, issues, l => l.length === 1);
      }
      rec('다시 열린 뒤에도 기록이 저장됨(근무일 12/4 밤)', I.length === 1 && I[0].date === '2026-12-04' && I[0].amt === 10000, `${I.length}건 · ` + (await msg(pg)).slice(0, 60));
    }
    const errs = U.log.filter(l => !/favicon|net::ERR/.test(l));
    rec(`오류 없음(자정 뒤 다시 열림 · ${name})`, !errs.length, errs.slice(0, 3).join(' | '));
    await U.ctx.close();
  }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + e.message); process.exit(1); });
