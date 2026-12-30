// 「청소 정산」 이 기기에서 바꾼 값 (2026-12-23 재검수 C18 — [인정 · 제외] · 배달 직접 입력이 표시 없이 복사 · 인쇄 · CSV · 서버 기록에 섞이던 것)
//   화면은 "이 기기에서 바꾼 값 n건 · 원래 계산 → 지금"을 밝히고 정상 완료를 막음, 서버 기록은 원래 계산만. 저장된 값은 단추를 눌러야만 되돌림. 가짜 자료만 쓴다
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const { chromium } = require('playwright'), fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message)); await pg.addInitScript(() => { window.print = () => {}; });
  const open = async () => { await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForFunction(() => window.__settleCleanLoad); };
  await open();
  const { ym, D } = await pg.evaluate(() => {
    localStorage.clear(); const t = new Date(Date.now() + 9 * 3600e3); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() - 1); const ym = t.toISOString().slice(0, 7), n = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), svc = {}, days = {}, rooms = {};
    for (let i = 1; i <= n; i++) { const d = ym + '-' + String(i).padStart(2, '0'), S = {}; [['main-1201', 'A'], ['main-1202', 'A'], ['annex-101', 'FS']].forEach(([id, type]) => { const [bb, no] = id.split('-'); rooms[id] = { b: bb, no, type }; S[id] = '객실청소'; svc[d + '__' + id] = { date: d, roomId: id, done: { at: 1, by: '시험', uid: 'u', role: 'HK', kind: '객실청소', rtype: type } }; }); days[d] = { cleanSheet: S, requests: {} }; }
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v)); set('opsFrame:v1:roomSvc', svc); set('opsFrame:v1:roomDays', days); set('opsFrame:v1:property', { main: { rooms } });
    set('opsSettleLocal:v1:cfg', { clean_prices: { hist: [{ from: ym.slice(0, 5) + '01-01', prices: OPS.Settle.clean.DEFAULT_PRICES }] } }); return { ym, D: ym + '-10' }; });
  const load = async () => { await open(); await pg.evaluate(ym => window.__settleCleanLoad(ym), ym); await pg.selectOption('#daySel', D); await pg.waitForTimeout(150); };
  const see = () => pg.evaluate(([D, ym]) => { const T = id => { const x = document.getElementById(id); return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; }, L = JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}'), rs = (L.runs || []).filter(r => r.period === D);
    return { v: T('avVerdict'), box: document.getElementById('locBox') && !document.getElementById('locBox').hidden ? T('locBox') : '', day: T('locDay'), st: rs.map(r => r.status), amt: rs.map(r => (L.results || []).filter(x => x.run_id === r.id).reduce((a, x) => a + x.sheet_total, 0)), all: (L.runs || []).length, now: SettleClean.dayAmount(window.__settleCleanOps(), D, 'main'), ls: localStorage.getItem('opsSettleCleanOps:v1') }; }, [D, ym]);
  await load(); const o = await see();
  rec('① 바꾼 값 없음: 안내 없음 · 정상 완료 · 저장도', /정상 완료/.test(o.v) && !o.box && !o.day && o.st.join() === '정상 완료', JSON.stringify(o));
  await pg.click('#revWrap summary'); await pg.click(`[data-ovr="${D}|main|1201|skip"]`); await pg.click(`[data-ovr="${D}|main|1202|count"]`);
  await pg.fill('[data-dv="main"]', '3'); await pg.dispatchEvent('[data-dv="main"]', 'change'); await pg.waitForTimeout(150);
  let v = await see();
  rec('② 제외 1 · 배달 3: "바꾼 값 2건 · 원래 계산 → 지금"을 판정 · 위 상자 · 그날에, 정상 완료 아님(결과가 같은 [인정]은 세지 않음)', /바꾼 값 2건/.test(v.v) && !/정상 완료/.test(v.v) && /바꾼 값 2건 · 원래 계산 [\d,]+원 → 지금 [\d,]+원/.test(v.box) && /1201호 제외/.test(v.box) && /배달 0 → 3회/.test(v.box) && /바꾼 값 2건/.test(v.day) && v.now !== o.now, JSON.stringify(v));
  await pg.click('[data-copy="main"]'); await pg.waitForTimeout(100); const c1 = await pg.evaluate(() => document.querySelector('[data-cpmsg="main"]').textContent); await pg.click('[data-copy="annex"]'); await pg.waitForTimeout(100); const c2 = await pg.evaluate(() => document.querySelector('[data-cpmsg="annex"]').textContent);
  await pg.click('#shPrint'); const pr = await pg.evaluate(() => [...document.querySelectorAll('#printSheet > div')].map(x => x.querySelector('p').textContent));
  await pg.evaluate(() => document.body.classList.remove('prsheet')); const dl = []; pg.on('download', d => dl.push(d)); await pg.click('#shCsv'); await pg.waitForTimeout(600); const csv = []; for (const d of dl) csv.push(fs.readFileSync(await d.path(), 'utf8')); const msg = await pg.textContent('#shMsg');
  rec('③ 열 복사 · 인쇄 · CSV 2개에도 밝힘 — 바꾼 동(본관)만', /바꾼 값 2건 포함/.test(c1) && !/바꾼 값/.test(c2) && /바꾼 값 2건 · 원래 계산/.test(pr[0]) && !/바꾼 값/.test(pr[1]) && csv.length === 2 && csv.every(x => (x.match(/이 기기에서 바꾼 값 2건/g) || []).length === 1) && /바꾼 값 2건/.test(msg), JSON.stringify({ c1, c2, pr, n: csv.length, msg }));
  await load(); v = await see(); const raw = await pg.evaluate(D => { const B = window.__settleCleanOps(), R = Object.assign({}, B, { ovr: {}, delivery: {} }); return Math.round(SettleClean.dayAmount(R, D, 'main') + SettleClean.dayAmount(R, D, 'annex')); }, D);   // 시험판 저장소는 같은 순간에 만든 실행의 번호가 겹칠 수 있어, 새로 남은 기록 하나만 원래 계산과 견준다
  v.nowAll = await pg.evaluate(D => { const B = window.__settleCleanOps(); return SettleClean.dayAmount(B, D, 'main') + SettleClean.dayAmount(B, D, 'annex'); }, D);
  rec('④ 다시 열면: 바꾼 값은 남아 있고, 서버 기록 금액은 원래 계산 그대로 · 그날만 「확인 대기」로 새로 남음', /바꾼 값 2건/.test(v.box) && v.amt.length === 2 && v.amt[1] === raw && raw !== v.nowAll && v.st.join() === '정상 완료,확인 대기' && v.all === o.all + 1, JSON.stringify(v));
  const before = v.ls; await pg.click('#locReset'); await pg.waitForTimeout(100); v = await see(); const back = await pg.locator('#locBack').count();
  rec('⑤ [원래 계산으로] 1번 = 모두 되돌림 · 정상 완료 · [다시 적용] 있음(결과가 같은 [인정]은 그대로)', v.now === o.now && /정상 완료/.test(v.v) && back === 1 && /1202/.test(v.ls) && !/1201/.test(v.ls), JSON.stringify(v));
  await pg.click('#locBack'); await pg.waitForTimeout(100); v = await see(); const same = await pg.evaluate(a => { const n = x => JSON.stringify([Object.entries(x.ovr).sort(), Object.entries(x.delivery)]); return n(JSON.parse(a)) === n(JSON.parse(localStorage.getItem('opsSettleCleanOps:v1'))); }, before);
  rec('⑤ [다시 적용] = 바꾼 값이 그대로 돌아옴', same && /바꾼 값 2건/.test(v.box), v.ls);
  await pg.setViewportSize({ width: 375, height: 800 }); const w = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  rec('휴대폰 폭 넘침 없음 · 화면 오류 없음', w[0] <= w[1] && !log.length, w.join('/') + ' ' + log.join('|'));
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
