// 2026-12-25 객실별 예외(linenCfg/main rsets): 같은 타입이어도 침대 구성이 다른 방 — 기본 수량은 방 → 타입 → 인실 순서
//   ① 방 넣기(호수) → 다른 칸만 적기 → 저장 · 없는 호수 거절 ② 청소 줄 기본이 그 방만 다름(빈칸 = 타입 표 값) ③ 타입 · 인실 저장이 예외를 지우지 않음
//   ④ 인실을 안 정한 타입의 방도 예외가 있으면 기본을 앎 ⑤ 빼기 → 타입 표로 ⑥ 휴대폰 넘침 · 44px ⑦ 프론트는 보기만
//   시험 자료 · 수량은 지어낸 값(시험판 객실)
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02', R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const cfg = p => p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}').main || null);
const toastT = async p => String(await p.locator('#opsToast.on').textContent().catch(() => '')).replace(/\s+/g, ' ').trim();
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const TY = '시험 더블', TS = { large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 };
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const [S1, S2, S3] = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort(); }, D);
  const no = id => id.split('-')[1];
  await page.evaluate(async ([S1, S2, S3, TY, TS, D]) => {
    const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)); [S1, S2].forEach(id => { P.main.rooms[id].type = ''; P.main.rooms[id].sheetType = TY; }); P.main.rooms[S3].type = ''; P.main.rooms[S3].sheetType = '시험 미정'; localStorage.setItem(k, JSON.stringify(P));
    window.__guardRole = 'HK'; await window.OPS.Store.set('linenCfg', 'main', { sets: {}, types: { [TY]: 2 }, tsets: { [TY]: TS }, short: {} });
    window.__guardRole = 'FO'; for (const id of [S1, S2, S3]) await window.OPS.Svc.request(D, id, (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'FO', name: '이프론', uid: 'u-f' }, { from: '11:00', to: '13:00', kinds: ['전체 정비'], memo: '' });
    window.__guardRole = '';
  }, [S1, S2, S3, TY, TS, D]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  const desk = async p => { await go(p, 'desk'); await p.waitForTimeout(500); await p.evaluate(() => { const c = document.getElementById('lnCard'); for (let d = c && c.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; }); await p.waitForTimeout(200); };
  const line = async id => { await go(page, 'svc'); await page.waitForTimeout(600); return page.evaluate(id => { const x = document.querySelector(`.srow [data-svc][data-id="${id}"]`), l = x && x.closest('.srow').querySelector('.lnl'); return l ? l.textContent.replace(/\s+/g, ' ') : ''; }, id); };
  const add = async v => { await page.fill('#lnRsNo', v); await page.click('#lnRoomAdd button'); await page.waitForTimeout(400); };
  const cell = (id, k) => page.locator(`#lnRoomForm input[data-lnrs="${id}"][data-k="${k}"]`);

  await desk(page);
  await add('99999'); let tt = await toastT(page);
  rec('①-1 없는 호수는 줄을 만들지 않고 알림', /99999호는 객실 목록에 없습니다/.test(tt) && !(await page.locator('#lnRoomForm').count()), tt);
  await add(no(S1)); tt = await toastT(page);
  const ph = await cell(S1, 'pc').getAttribute('placeholder'), v0 = await cell(S1, 'pc').inputValue();
  rec('①-2 [방 넣기] → 그 방 줄(빈칸 · 흐린 글자 = 타입 표 값) · 다음 할 일 한 줄 · 아직 저장 전', ph === '2' && v0 === '' && /타입 표와 다른 칸만/.test(tt) && !((await cfg(page)).rsets || {})[S1] && /아직 저장 전/.test(await page.locator('#lnRoomForm').textContent()), tt);
  await cell(S1, 'mq').fill('0'); await cell(S1, 'ms').fill('2');
  await page.click('#lnRoomForm button[type=submit]'); await page.waitForTimeout(500); let c = await cfg(page); tt = await toastT(page);
  rec('①-3 저장 → 적은 칸만 · 타입 표 · 인실 그대로', JSON.stringify(c.rsets) === JSON.stringify({ [S1]: { mq: 0, ms: 2 } }) && JSON.stringify(c.tsets[TY]) === JSON.stringify(TS) && c.types[TY] === 2 && /객실별 예외를 저장했습니다\(1실\)/.test(tt), JSON.stringify(c.rsets) + ' ' + tt);

  await page.fill(`#lnTSetForm input[data-lnts="${TY}"][data-k="large"]`, '3'); await page.click('#lnTSetForm button[type=submit]'); await page.waitForTimeout(500);
  await page.click('#lnTypeForm button[type=submit]'); await page.waitForTimeout(500);
  await page.fill('#lns-2-large', '2'); await page.click('#lnSetForm button[type=submit]'); await page.waitForTimeout(500); c = await cfg(page);
  rec('③ 타입별 수량 · 타입별 인실 · 인실별 수량을 저장해도 객실별 예외가 그대로', JSON.stringify(c.rsets) === JSON.stringify({ [S1]: { mq: 0, ms: 2 } }) && c.tsets[TY].large === 3 && c.sets[2].large === 2, JSON.stringify(c.rsets));

  const l1 = await line(S1), l2 = await line(S2);
  rec('② 예외 방만 다름: 싱글 커버 2 · 퀸 커버 없음 · 빈칸은 타입 표(바뀐 바스 3) / 같은 타입 다른 방은 타입 표', /기본 바스 3 · 페이스 2 · 싱글 커버 2 · 베개 커버 2 · 이불 커버 1/.test(l1) && /기본 바스 3 · 페이스 2 · 퀸 커버 1 · 베개 커버 2 · 이불 커버 1/.test(l2), l1 + ' / ' + l2);

  const l3a = await line(S3); await desk(page);
  const miss = () => page.evaluate(() => (document.body.textContent.match(/인실 모르는 방 (\d+)실/) || [])[1] || '0'); const m0 = +(await miss());
  await add(no(S3)); const V = { large: 1, small: 1, mq: 1, tq: 1, ms: 0, ts: 0, pc: 1, dc: 1 }; for (const k in V) await cell(S3, k).fill(String(V[k]));
  await page.click('#lnRoomForm button[type=submit]'); await page.waitForTimeout(500); const m1 = +(await miss()), l3 = await line(S3);
  rec('④ 타입 인실을 안 정한 방: 예외 전 기본 없음 → 넣은 뒤 기본을 앎 · "인실 모르는 방" 1실 줄어듦', !/기본 바스/.test(l3a) && /기본 바스 1 · 페이스 1 · 퀸 커버 1/.test(l3) && m0 - m1 === 1, `${m0} → ${m1} · ${l3}`);

  await desk(page); await page.click(`[data-lnrsdel="${S1}"]`); await page.waitForTimeout(500); tt = await toastT(page); c = await cfg(page); const l4 = await line(S1);
  rec('⑤ [빼기] → 그 방만 지워지고 타입 표로 돌아감', !(S1 in c.rsets) && c.rsets[S3] && /예외를 뺐습니다/.test(tt) && /퀸 커버 1/.test(l4), tt + ' ' + l4);

  const data = await page.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property'].forEach(x => { o['opsFrame:v1:' + x] = localStorage.getItem('opsFrame:v1:' + x) || '{}'; }); return o; });
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' });
  await mb.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); }, data); await mb.page.reload(); await mb.page.waitForTimeout(900); await closeDlg(mb.page); await desk(mb.page);
  const M = await mb.page.evaluate(() => { const q = [...document.querySelectorAll('#lnRoomAdd input,#lnRoomAdd select,#lnRoomAdd button,#lnRoomForm input,#lnRoomForm button')]; return { n: q.length, min: Math.min(...q.map(x => Math.round(x.getBoundingClientRect().height))), over: document.documentElement.scrollWidth - innerWidth }; });
  rec('⑥ 휴대폰: 누르는 칸 44px 이상 · 가로 넘침 없음(표는 표 안에서만 밀림)', M.n >= 11 && M.min >= 44 && M.over <= 1, JSON.stringify(M));
  if (process.env.SHOT) { await mb.page.locator('#lnRoomAdd').scrollIntoViewIfNeeded(); await mb.page.screenshot({ path: process.env.SHOT }); }
  const eHk = errs(log), fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00', keep: ctx }); await fo.page.waitForTimeout(500); await closeDlg(fo.page); await desk(fo.page);
  const F = await fo.page.evaluate(() => { const f = document.getElementById('lnRoomForm'); return { t: f ? f.textContent.replace(/\s+/g, ' ') : '', n: document.querySelectorAll('#lnRoomForm input,#lnRoomForm button,#lnRoomAdd').length }; });
  rec('⑦ 프론트는 예외를 보기만(입력 · 단추 0)', F.t.includes(no(S3)) && F.n === 0, JSON.stringify(F).slice(0, 200));
  const E = eHk.concat(errs(mb.log), errs(fo.log)); rec('화면 오류 없음', !E.length, E.slice(0, 3).join(' / ') || '0건');
  await b.close(); const f = R.filter(x => !x).length; console.log(`\n객실별 예외 시험: ${R.length}항목 · 실패 ${f}`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
