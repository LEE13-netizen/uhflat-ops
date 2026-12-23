// qa:skip 50명 동시 사용 L2(시험 DB 필요 — 손으로 돌림). docs/동시사용-50명-점검.md 10장
//   실제 브라우저 8개가 가짜 계정(qa50-01~10)으로 시험 DB(?env=staging)에 실제 로그인(서약 포함)하고, 날짜 2027-06-01 방에서 앱의 저장 함수(OPS.Svc)를 동시에 부른다.
//   운영 DB · 구글 시트에는 붙지 않는다(바깥 주소는 시험 DB · supabase-js CDN만 열고 나머지는 막음).
//   준비(손으로): ① 가짜 계정을 signup 함수로 만들고 시험 DB SQL로 승인(부서 · 하우스맨 · 담당 동 · 청소표 이름) ② roomDays 2027-06-01(방 9개 + assign) ③ 저장소 밖 PIN 파일
//   실행: python3 -m http.server 8780 --bind 127.0.0.1 (저장소 뿌리) → QA50_PINS=/저장소밖/pins.json SBJS=/…/supabase-js/dist/umd/supabase.js node tools/qa/conc-l2.js
//   끝나면 SQL로 계정 · 2027-06-01 줄을 지운다(10장 정리 표).
// L2 공용: 실제 앱(index.html, localhost → 시험 DB)에 실제 로그인. PIN은 저장소 밖 파일(QA50_PINS)에서만
const { chromium } = require('playwright');
const fs = require('fs');
const PINS = JSON.parse(fs.readFileSync(process.env.QA50_PINS, 'utf8'));
const BASE = 'http://127.0.0.1:8780/index.html';
const SBJS = process.env.SBJS;
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy;
async function newBrowser() { return chromium.launch({ proxy: PROXY ? { server: PROXY, bypass: '127.0.0.1,localhost' } : undefined, args: ['--ignore-certificate-errors'] }); }
async function login(b, id, dept, { mobile = false, ctx: keep } = {}) {
  const ctx = keep || await b.newContext(Object.assign({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ignoreHTTPSErrors: true }, mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } }));
  if (!keep) {
    await ctx.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/, r => r.fulfill({ path: SBJS, contentType: 'application/javascript' }));
    await ctx.route(u => { const s = String(u); return !s.startsWith('http://127.0.0.1') && !s.includes('vgdavojjtfchdlfzngtk.supabase.co') && !s.includes('cdn.jsdelivr.net'); }, r => r.abort());
    await ctx.addInitScript(() => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1'));  localStorage.setItem('opsFrameUi:introOff', '1'); } catch (e) {} });
  }
  const page = await ctx.newPage();
  const log = [];
  page.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text().slice(0, 200)); });
  page.on('dialog', d => { log.push('dialog: ' + d.message().slice(0, 150)); d.accept(); });
  const t0 = Date.now();
  await page.goto(BASE + '?env=staging');
  await page.waitForSelector('[data-gdept]', { timeout: 20000 });
  await page.click(`[data-gdept="${dept}"]`);
  await page.fill('#gId', id);
  await page.locator('#gDots').focus();
  await page.keyboard.type(PINS[id], { delay: 30 });
  // 서약(로그인마다)
  const pl = await page.waitForSelector('text=동의하고 시작', { timeout: 20000 }).catch(() => null);
  if (pl) {
    const cb = page.locator('input[type=checkbox]:visible').first();
    if (await cb.count()) await cb.check();
    await page.click('text=동의하고 시작');
  }
  try { await page.waitForFunction(() => window.OPS && OPS.Auth && OPS.Store && OPS.Store.backend && OPS.CTX && OPS.CTX.propertyId, null, { timeout: 30000 }); }
  catch (e) { const st = await page.evaluate(() => ({ auth: !!(window.OPS && OPS.Auth), be: !!(window.OPS && OPS.Store && OPS.Store.backend), ctx: window.OPS && OPS.CTX && OPS.CTX.propertyId, gid: (document.getElementById('gId') || {}).value, act: document.activeElement && (document.activeElement.id || document.activeElement.tagName), gate: ((document.getElementById('gate') || {}).innerText || '').slice(-200), body: document.body.innerText.slice(0, 300) })).catch(x => ({ x: x.message })); await page.screenshot({ path: require('os').tmpdir() + '/conc-l2-fail-' + id + '.png' }).catch(() => {}); throw new Error('timeout 첫 화면: ' + JSON.stringify(st).replace(/\s+/g, ' ').slice(0, 400) + ' · log ' + log.join(' | ').slice(0, 300)); }
  await page.waitForTimeout(1500);
  return { ctx, page, log, id, ms: Date.now() - t0 };
}
const D = '2027-06-01';
const R = []; const rec = (id, ok, note) => { R.push({ id, ok: ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL', note }); console.log(`[${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note).replace(/\s+/g, ' ').slice(0, 500)}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const HELP = () => {
  window.__act = () => ({ role: OPS.Auth.dept, uid: OPS.Auth.uid, name: OPS.Auth.name });
  window.__sv = async (fn, id, args, curOverride) => {
    const D = '2027-06-01';
    let cur; if (curOverride === '__snap') cur = (window.__snap || {})[id]; else if (curOverride !== undefined) cur = curOverride; else { try { cur = await OPS.Store.get('roomSvc', D + '__' + id); } catch (e) { cur = (window.__snap || {})[id]; } }
    try { await OPS.Svc[fn](D, id, cur || null, window.__act(), ...(args || [])); return 'ok'; } catch (e) { return 'err: ' + (e.message || e); }
  };
};
const snap = (Ps, id) => Promise.all(Ps.map(P => P.page.evaluate(async id => { window.__snap = window.__snap || {}; window.__snap[id] = await OPS.Store.get('roomSvc', '2027-06-01__' + id); }, id)));
const sv = (P, fn, id, args, cur) => P.page.evaluate(([fn, id, args, cur]) => window.__sv(fn, id, args, cur === '__none' ? undefined : cur), [fn, id, args || [], cur === undefined ? '__none' : cur]);
(async () => {
  const b = await newBrowser();
  const plan = [['F1', 'qa50-01', 'FO'], ['F2', 'qa50-02', 'FO'], ['K4', 'qa50-04', 'HK'], ['K5', 'qa50-05', 'HK'], ['K6', 'qa50-06', 'HK'], ['K7', 'qa50-07', 'HK'], ['K8', 'qa50-08', 'HK'], ['K10', 'qa50-10', 'HK']];
  const t0 = Date.now();
  const got = await Promise.all(plan.map(([k, id, d], i) => wait(i * 150).then(() => login(b, id, d, { mobile: d === 'HK' })).then(x => [k, x]).catch(e => [k, { err: e.message }])));
  for (const g of got) if (g[1].err) { const p = plan.find(x => x[0] === g[0]); rec('L-a 로그인 실패 내용(' + g[0] + ')', false, g[1].err); try { g[1] = await login(b, p[1], p[2], { mobile: p[2] === 'HK' }); g[1].retried = true; } catch (e) { g[1] = { err: e.message }; } }
  const C = Object.fromEntries(got);
  const ms = got.filter(([, x]) => !x.err).map(([, x]) => x.ms).sort((a, z) => a - z);
  rec('L-a 8명 동시 로그인(서약 포함) → 첫 화면', got.every(([, x]) => !x.err) && ms[ms.length - 1] <= 30000, `성공 ${ms.length}/8 · p50 ${ms[Math.floor(ms.length / 2)]}ms · 최대 ${ms[ms.length - 1]}ms · 전체 ${Date.now() - t0}ms · 실패 ${got.filter(([, x]) => x.err).map(([k, x]) => k + ':' + x.err.slice(0, 80)).join(' | ') || '없음'}`);
  for (const k of Object.keys(C)) if (!C[k].err) await C[k].page.evaluate(HELP);
  const { F1, F2, K4, K5, K6, K7, K8, K10 } = C;
  // 서버 값 읽기는 F1 계정 세션으로(익명 클라이언트는 RLS로 못 읽음) — 앱 Store 캐시 말고 서버에 직접
  const sdoc = id => F1.page.evaluate(async k => { const c = OPS.SB; if (!c) return 'nosb'; const { data, error } = await c.from('ops_docs').select('data').eq('col', 'roomSvc').eq('id', k).maybeSingle(); return error ? 'err:' + error.message : data && data.data; }, D + '__' + id);
  const logN = (d, re) => ((d && d.log) || []).filter(x => re.test(x.act || '')).length;

  // 준비: 프론트가 퇴실 확정(1203 · 1310 · 1303 · 1313)
  for (const r of ['main-1203', 'main-1303', 'main-1313']) await sv(F1, 'checkout', r, [{ no: r.split('-')[1], b: 'main' }]);
  await wait(800);

  // C1 같은 방 [청소 시작] 동시 — 담당 메이드(K6) + 하우스맨(K5)
  { await snap([K6, K5], 'main-1203'); const [a, z] = await Promise.all([sv(K6, 'start', 'main-1203', [], '__snap'), sv(K5, 'start', 'main-1203', [], '__snap')]); await wait(600); const d = await sdoc('main-1203');
    rec('C1 [청소 시작] 동시 → 도장 1개, 진 사람은 충돌 안내', [a, z].filter(x => x === 'ok').length === 1 && logN(d, /청소 시작/) === 1, `메이드 ${a} · 하우스맨 ${z} · 서버 도장 ${d && d.start && d.start.by} · 이력 "청소 시작" ${logN(d, /청소 시작/)}줄`); }
  // C2 [청소 완료] 동시(린넨 수 다르게) — 하우스맨(K5) + 부서장(K4)
  { const L1 = { mode: 'edit', large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 }, L2 = { mode: 'edit', large: 4, small: 3, mq: 0, tq: 0, ms: 2, ts: 0, pc: 2, dc: 2 };
    await wait(800); await snap([K5, K4], 'main-1203'); const [a, z] = await Promise.all([sv(K5, 'done', 'main-1203', [2, 2, { kind: '객실청소', ln: L1 }], '__snap'), sv(K4, 'done', 'main-1203', [3, 4, { kind: '객실청소', ln: L2 }], '__snap')]); await wait(600); const d = await sdoc('main-1203');
    const lost = d && d.done ? (d.done.by === 'qa50-05' ? (d.done.large === 2 ? '' : 'large 불일치') : (d.done.large === 4 ? '' : 'large 불일치')) : '도장 없음';
    rec('C2 [청소 완료] 동시(린넨 다름) → 도장 1개 · 이긴 사람 린넨 그대로 · 진 사람 충돌 안내', [a, z].filter(x => x === 'ok').length === 1 && logN(d, /청소 완료/) === 1 && !lost, `하우스맨 ${a} · 부서장 ${z} · 도장 ${d && d.done && d.done.by} large ${d && d.done && d.done.large} · 이력 ${logN(d, /청소 완료/)}줄 ${lost}`); }
  // C3 [이 방 내가 할게요] 동시 — 메이드 K6 · K7, 배정 안 된 방 1208
  { await snap([K6, K7], 'main-1208'); const take = P => P.page.evaluate(async () => { const D = '2027-06-01', id = 'main-1208'; const cur = window.__snap[id]; const a = window.__act(); try { await OPS.Svc.setAsg(D, id, cur || null, a, a.name, a.uid, { asg: (cur && cur.asg) || null }); return 'ok'; } catch (e) { return 'err: ' + e.message; } });
    const [a, z] = await Promise.all([take(K6), take(K7)]); await wait(600); const d = await sdoc('main-1208');
    rec('C3 [할게요] 동시 → 담당 1명, 진 사람 충돌 안내', [a, z].filter(x => x === 'ok').length === 1 && d && d.asg && d.asg.to, `K6 ${a} · K7 ${z} · 서버 담당 ${d && d.asg && d.asg.name}`); }
  // C4 [퇴실] 동시 — 프론트 2명, 1310
  { const room = [{ no: '1310', b: 'main' }]; await snap([F1, F2], 'main-1310'); const [a, z] = await Promise.all([sv(F1, 'checkout', 'main-1310', room, '__snap'), sv(F2, 'checkout', 'main-1310', room, '__snap')]); await wait(600); const d = await sdoc('main-1310');
    rec('C4-a [퇴실] 동시(프론트 2명) → 1번만', logN(d, /퇴실/) === 1, `F1 ${a} · F2 ${z} · 도장 ${d && d.co && d.co.by} · 이력 ${((d && d.log) || []).map(x => x.by + ':' + x.act).join(' / ')}`); }
  // C4-b [퇴실 취소](F2) ↔ [청소 완료](하우스맨) 엇갈림 — 금지 상태 = 퇴실 없음 + 완료 있음
  { await sv(K5, 'start', 'main-1310'); await wait(500);
    await snap([F2, K5], 'main-1310'); const [a, z] = await Promise.all([sv(F2, 'undoCheckout', 'main-1310', [], '__snap'), sv(K5, 'done', 'main-1310', [2, 2, { kind: '객실청소', ln: { mode: 'std', large: 2, small: 2, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 } }], '__snap')]); await wait(600); const d = await sdoc('main-1310');
    rec('C4-b [퇴실 취소] ↔ [청소 완료] 엇갈림 → "퇴실 없음 + 완료 있음" 안 생김', !(d && !d.co && d.done), `취소 ${a} · 완료 ${z} · 서버 co ${!!(d && d.co)} done ${!!(d && d.done)}`); }
  // C4-c [입실] 동시 — 1311
  { await snap([F1, F2], 'main-1311'); const [a, z] = await Promise.all([sv(F1, 'checkin', 'main-1311', [], '__snap'), sv(F2, 'checkin', 'main-1311', [], '__snap')]); await wait(600); const d = await sdoc('main-1311');
    rec('C4-c [입실] 동시 → 1번만', logN(d, /^입실/) === 1, `F1 ${a} · F2 ${z} · 이력 ${logN(d, /^입실/)}줄`); }
  // C8 메모 동시(프론트 F1 · 부서장 K4) — merge: 나중 값만 남음(알림 여부 확인)
  { await snap([F1, K4], 'main-1209'); const [a, z] = await Promise.all([sv(F1, 'setMemo', 'main-1209', ['QA 프론트 메모'], '__snap'), wait(80).then(() => sv(K4, 'setMemo', 'main-1209', ['QA 부서장 메모'], '__snap'))]); await wait(800); const d = await sdoc('main-1209');
    const lost = [a, z].every(x => x === 'ok') ? '둘 다 "저장됨" — 한 사람 메모는 이력에만(본문 사라짐)' : '';
    rec('C8 메모 동시 저장 → 진 사람이 알 수 있음', !lost, `F1 ${a} · K4 ${z} · 남은 메모 "${d && d.memo && d.memo.text}" · 이력 "추가 내용" ${logN(d, /추가 내용/)}줄 ${lost}`); }
  // E4 · E5 권한 밖(서버 거절): 남의 방 시작 · 다른 동 방 가져오기
  { const a = await sv(K6, 'start', 'main-1213'); rec('E4 메이드가 남의 담당 방 [청소 시작] → 서버 거절(0053)', /다른 직원 담당|담당입니다/.test(a), a);
    const z = await K6.page.evaluate(async () => { const D = '2027-06-01', id = 'annex-1002'; const cur = await OPS.Store.get('roomSvc', D + '__' + id); const a = window.__act(); try { await OPS.Svc.setAsg(D, id, cur || null, a, a.name, a.uid, { asg: (cur && cur.asg) || null }); return 'ok'; } catch (e) { return 'err: ' + e.message; } });
    rec('E5 본관 메이드가 신관 방 [할게요] → 서버 거절(0061)', /^err/.test(z), z);
    const y = await sv(K8, 'start', 'annex-1002'); rec('E5-b 신관 메이드가 자기 신관 방 [청소 시작] → 저장', y === 'ok', y); }
  // D1 같은 단추 연타(같은 계정, 거의 동시 3번) — K10 1303
  { await snap([K10], 'main-1303'); const rs = await Promise.all([0, 40, 80].map(t => wait(t).then(() => sv(K10, 'start', 'main-1303', [], '__snap')))); await wait(600); const d = await sdoc('main-1303');
    rec('D1 [청소 시작] 연타 3번 → 기록 1개, 실패 안내 없음', logN(d, /청소 시작/) === 1 && rs.every(x => x === 'ok'), `결과 ${rs.join(' · ')} · 이력 ${logN(d, /청소 시작/)}줄`); }
  // D4 같은 계정 두 탭 — K10이 탭 하나 더 열어 같은 방 [청소 완료]
  { let T2 = null; try { T2 = await login(b, 'qa50-10', 'HK', { ctx: K10.ctx }); await T2.page.evaluate(HELP); } catch (e) { rec('D4 준비 두 번째 탭', false, e.message); }
    if (T2) { const snap0 = { kind: '객실청소', ln: { mode: 'std', large: 2, small: 2, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 } };
      await wait(600); await snap([K10, T2], 'main-1303'); const [a, z] = await Promise.all([sv(K10, 'done', 'main-1303', [2, 2, snap0], '__snap'), sv(T2, 'done', 'main-1303', [2, 2, snap0], '__snap')]); await wait(600); const d = await sdoc('main-1303');
      rec('D4 두 탭에서 같은 [청소 완료] → 기록 1개', logN(d, /청소 완료/) === 1, `탭1 ${a} · 탭2 ${z} · 이력 ${logN(d, /청소 완료/)}줄`); await T2.page.close(); } }
  // D5 망 끊김 → 실패 → 다시 보내기 2번 — K10 1313
  { await snap([K10], 'main-1313'); await K10.ctx.setOffline(true); const a = await sv(K10, 'start', 'main-1313'); await K10.ctx.setOffline(false); await wait(1500);
    const z1 = await sv(K10, 'start', 'main-1313'); const z2 = await sv(K10, 'start', 'main-1313'); await wait(600); const d = await sdoc('main-1313');
    rec('D5 끊긴 채 저장 → 실패 안내(한국어) → 다시 보내기 2번 → 기록 1개', /^err/.test(a) && logN(d, /청소 시작/) === 1, `끊김 ${a} · 다시1 ${z1} · 다시2 ${z2} · 이력 ${logN(d, /청소 시작/)}줄`); }
  // D5-b 응답만 잃음(서버는 저장, 화면은 실패) → 다시 보내기 — K10 1313 [청소 완료]
  { let n = 0; await K10.page.route('**/rest/v1/rpc/ops_merge_if', async r => { if (n++ === 0) { await r.fetch().catch(() => {}); return r.abort('connectionreset'); } return r.continue(); });
    const snap1 = { kind: '객실청소', ln: { mode: 'std', large: 2, small: 2, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0 } };
    const a = await sv(K10, 'done', 'main-1313', [2, 2, snap1]); await wait(800); const z = await sv(K10, 'done', 'main-1313', [2, 2, snap1]); await K10.page.unroute('**/rest/v1/rpc/ops_merge_if'); await wait(600); const d = await sdoc('main-1313');
    rec('D5-b 응답만 잃은 [청소 완료] → 다시 보내기 = 실패 안내 없이 1개', logN(d, /청소 완료/) === 1 && z === 'ok', `첫 ${a} · 다시 ${z} · 이력 ${logN(d, /청소 완료/)}줄`); }
  // RT 실시간 도착 시간 — F1이 1209 메모 저장, K4 · K6 · F2 화면 Store에 도착할 때까지
  { const watchers = [K4, K6, F2];
    for (const P of watchers) await P.page.evaluate(() => { window.__rt = {}; OPS.Store.watch('roomSvc', list => { const x = list.find(v => v.id === '2027-06-01__main-1209'); if (x && x.memo && x.memo.text && !window.__rt[x.memo.text]) window.__rt[x.memo.text] = Date.now(); }); });
    const lat = [];
    for (let i = 0; i < 5; i++) { const tx = 'QA 실시간 ' + i + '-' + Date.now() % 10000; const t = Date.now(); await sv(F1, 'setMemo', 'main-1209', [tx]); await wait(4000);
      for (const P of watchers) { const at = await P.page.evaluate(k => window.__rt[k] || 0, tx); lat.push(at ? at - t : -1); } }
    const okL = lat.filter(x => x >= 0).sort((a, z) => a - z), p95 = okL[Math.min(okL.length - 1, Math.floor(okL.length * 0.95))];
    rec('RT 실시간 알림(3화면 × 5번) → 빠짐 0 · p95 3초 이하', okL.length === lat.length && p95 <= 3000, `도착 ${okL.length}/${lat.length} · p50 ${okL[Math.floor(okL.length / 2)]}ms · p95 ${p95}ms · 값 ${lat.join(',')}`); }
  const errs = Object.entries(C).flatMap(([k, x]) => (x.log || []).filter(l => /pageerror/.test(l)).map(l => k + ' ' + l));
  rec('화면 오류(pageerror) 없음', !errs.length, errs.slice(0, 6).join(' | ') || '없음');
  const dlg = Object.entries(C).flatMap(([k, x]) => (x.log || []).filter(l => /dialog/.test(l)).map(l => k + ' ' + l));
  rec('뜬 창(dialog)', null, dlg.slice(0, 6).join(' | ') || '없음');
  fs.writeFileSync(require('os').tmpdir() + '/conc-l2-result.json', JSON.stringify(R, null, 1));
  await b.close();
  console.log(`\n${R.filter(x => x.ok === 'PASS').length} PASS · ${R.filter(x => x.ok === 'FAIL').length} FAIL · ${R.filter(x => x.ok === 'INFO').length} INFO`);
})().catch(e => { console.error(e); process.exit(1); });
