// 「청소 정산」 빠진 방 찾기 (2026-12-22 재검수 C5 — 청소표에 있는데 OPS 완료 기록이 없는 방이 있어도 「정상 완료 · 확인 필요 0건」이던 것)
//   지난달 한 달을 모두 맞는 가짜 자료로 채운 뒤 하루씩만 바꿔 본다: 정상 = 새 경고 0 · 정상 완료 / 완료 없음 / 종류 다름 / 동 기록 없음 / 거의 없음 한 줄 / 청소표 못 읽음 / 오늘은 진행 중 한 줄
//   금액 · 건수는 바뀌지 않아야 한다. 가짜 자료만 쓴다
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/', fs = require('fs'), W = process.env.S || '.';
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|node-forge)@/, r => { const f = W + (/xlsx/.test(r.request().url()) ? '/node_modules/xlsx/dist/xlsx.full.min.js' : '/node_modules/node-forge/dist/forge.min.js'); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForFunction(() => window.__settleCleanLoad);
  // 하루 = 본관 퇴실 12 · 요청 있는 재실 1 · 요청 없는 재실 2 · 준비완료 1 / 신관 퇴실 11 · 전체재실(요청) 1
  const run = async (edit, thisMonth) => pg.evaluate(async ([src, thisMonth]) => {
    localStorage.clear();
    const t = new Date(Date.now() + 9 * 3600e3), today = t.toISOString().slice(0, 10); if (!thisMonth) { t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() - 1); }
    const ym = t.toISOString().slice(0, 7), n = thisMonth ? +today.slice(8) : new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), svc = {}, days = {}, rooms = {};
    const st = (kind, rtype) => ({ at: 1, by: '시험', uid: 'u', role: 'HK', kind, rtype });
    for (let i = 1; i <= n; i++) {
      const d = ym + '-' + String(i).padStart(2, '0'), S = {}, Q = {};
      const put = (id, kind, type, done, q) => { const [bb, no] = id.split('-'); rooms[id] = { b: bb, no, type }; S[id] = kind; if (q) Q[id] = { from: '14:00', to: '' }; if (done) svc[d + '__' + id] = { date: d, roomId: id, done: st(kind === '준비완료' ? '' : kind, type) }; };
      for (let k = 1; k <= 12; k++) put('main-' + (1200 + k), '객실청소', 'A', true);
      put('main-1301', '재실청소', 'D', true, true); put('main-1302', '재실청소', 'D', false); put('main-1303', '전체재실', 'D', false); put('main-1304', '준비완료', 'A', true);
      for (let k = 1; k <= 11; k++) put('annex-' + (100 + k), '객실청소', 'FS', true); put('annex-201', '전체재실', 'FS', true, true);
      days[d] = { cleanSheet: S, requests: Q };
    }
    const D = ym + '-10', kill = (d, f) => Object.keys(svc).filter(k => k.startsWith(d) && f(svc[k].roomId)).forEach(k => delete svc[k]);
    localStorage.setItem('opsSettleLocal:v1:cfg', JSON.stringify({ clean_prices: { hist: [{ from: ym.slice(0, 5) + '01-01', prices: OPS.Settle.clean.DEFAULT_PRICES }] } }));
    new Function('svc', 'days', 'D', 'kill', 'today', 'st', src)(svc, days, D, kill, today, st);
    localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(svc)); localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify(days)); localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms } }));
    await window.__settleCleanLoad(ym);
    const sel = document.getElementById('daySel'), day = thisMonth ? today : D; sel.value = day; sel.dispatchEvent(new Event('change'));
    const T = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(), B = window.__settleCleanOps(), M = SettleClean.month(B, ym);
    const last = {}; ((JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}')).runs || []).forEach(r => { last[r.period] = r.status; });
    return { v: T('avVerdict'), tiles: T('avTiles'), needs: T('needs'), li: document.querySelectorAll('#needs li').length, src: T('srcLine'), msg: T('loadMsg'), day: T('dayTables'), steps: T('steps'), amt: M.main.amount + M.annex.amount, one: (M.main.amount + M.annex.amount) / n, saved: last[D], savedAll: Object.values(last), today, n };
  }, [edit, !!thisMonth]);

  const ok = await run(''); 
  rec('① 정상 자료(요청 없는 재실 · 준비완료 섞임): 새 경고 없음 · 정상 완료 · 저장도 정상 완료', /정상 완료/.test(ok.v) && !ok.li && ok.savedAll.length === ok.n && ok.savedAll.every(s => s === '정상 완료') && /재실 요청 시간 없음 2실/.test(ok.day), JSON.stringify({ v: ok.v, li: ok.li, s: ok.saved }));
  let r = await run("kill(D, id => ['main-1203', 'main-1205', 'main-1301'].includes(id));");
  rec('② 완료 없는 방 3실: 「확인 필요 3건」 · 한 줄에 호수 · 저장 확인 대기', /확인 필요 3건/.test(r.v) && !/정상 완료/.test(r.v) && r.li === 1 && /본관 청소표에 있는데 완료 없음 3실/.test(r.needs) && /1203호 퇴실 · 1205호 퇴실 · 1301호 재실/.test(r.needs) && r.saved === '확인 대기' && /확인 필요 3건/.test(r.steps), JSON.stringify({ v: r.v, n: r.needs, s: r.saved }));
  r = await run("svc[D + '__main-1201'].done.kind = '전체재실'; delete days[D].cleanSheet['annex-101'];");
  rec('③ 종류 다름 · 청소표에 없는 방: 동별 한 줄씩, 금액은 그대로', /확인 필요 2건/.test(r.v) && /1201호 OPS 전체 \/ 청소표 퇴실/.test(r.needs) && /101호 OPS 퇴실 \/ 청소표 없음/.test(r.needs) && r.amt === ok.amt, JSON.stringify({ v: r.v, n: r.needs }));
  r = await run("kill(D, id => id.startsWith('annex'));");
  rec('④ 신관 기록만 하나도 없는 날: 기록 있는 날에서 빠짐 · 신관 1일 · 저장 확인 대기', /기록 없는 날 신관 1일/.test(r.v) && new RegExp((r.n - 1) + ' / ' + r.n).test(r.tiles) && /신관 1일/.test(r.src) && /0\/12실/.test(r.needs) && /청소표에는 12실/.test(r.day) && r.saved === '확인 대기', JSON.stringify({ v: r.v, n: r.needs, s: r.saved }));
  r = await run("kill(D, () => true);");
  rec('④ 두 동 다 없는 날: 「기록 없는 날 1일」 · 그날 확인 필요가 「없음」이 아님', /기록 없는 날 1일/.test(r.v) && r.li === 2, JSON.stringify({ v: r.v, n: r.needs }));
  r = await run("kill(D, id => !['main-1201', 'annex-101'].includes(id)); for (let k = 2; k <= 9; k++) svc[D + '__main-120' + k] = { date: D, roomId: 'main-120' + k, co: { at: 1 } };");
  rec('⑤ 거의 없는 날(프론트 퇴실만 눌림): 방마다 대신 동별 한 줄 "거의 없음(1/13실) — 청소표로 정산하세요"', r.li === 2 && /거의 없음\(1\/13실\) — 청소표로 정산하세요/.test(r.needs) && /거의 없음\(1\/12실\)/.test(r.needs) && r.saved === '확인 대기', JSON.stringify({ v: r.v, n: r.needs }));
  r = await run("delete days[D];");
  rec('⑥ 청소표 자료가 없는 날: 동별로 맞춰 보지 못했다고 밝힘(정상 완료 아님, 준비완료 1실은 가려낼 수 없어 예전처럼 확인 필요)', r.li === 3 && (r.needs.match(/맞춰 보지 못함/g) || []).length === 2 && !/정상 완료/.test(r.v) && /맞춰 보지 못함/.test(r.needs), JSON.stringify({ v: r.v, n: r.needs }));
  r = await run("svc[D + '__x'] = { date: D, roomId: 'zz-1', done: st('객실청소', 'A') };");
  rec('⑦ 동을 모르는 기록: 말없이 빼지 않고 건수로', /동을 모르는 기록 1건/.test(r.v) && !/정상 완료/.test(r.v), r.v);
  r = await run("kill(today, id => id !== 'main-1201' && id !== 'annex-101');", true);
  rec('⑧ 오늘은 진행 중 한 줄(동별)', r.li === 2 && /오늘은 아직 진행 중 — 완료 1\/13실/.test(r.needs), r.needs);
  // 재검수 C17: 단가 판이 없는 날짜 = 기본값으로 센다고 밝히고 정상 완료 아님
  const H = "const c = JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg'));", P1 = "OPS.Settle.clean.DEFAULT_PRICES";
  const extra = () => pg.evaluate(() => ({ gap: (document.getElementById('priceGapMsg') || {}).textContent || '', ps: document.getElementById('priceSrc').textContent, sh: document.getElementById('shDiff').textContent, deliv: [...document.querySelectorAll('#dayGrid .av-tile')].map(x => x.textContent).find(x => /배달/.test(x)) }));
  r = await run(H + `c.clean_prices.hist = [{ from: D.slice(0, 8) + '15', prices: ${P1} }]; localStorage.setItem('opsSettleLocal:v1:cfg', JSON.stringify(c));`); let x = await extra();
  rec('⑩ (C17) 첫 판이 15일부터: 앞 14일 = "단가 판 없는 날 14일(기본값으로 계산)" · 그날 안내 · 첫 판 날짜 · 업체 인쇄 앞 경고 · 그 14일만 확인 대기로 저장, 금액은 그대로', /단가 판 없는 날 14일\(기본값으로 계산\)/.test(r.v) && !/정상 완료/.test(r.v) && /단가 판이 없어 기본값으로 계산했습니다/.test(x.gap) && /첫 판은 .{8}15부터/.test(x.ps) && /단가 판 없는 날 14일/.test(x.sh) && r.saved === '확인 대기' && r.savedAll.filter(s => s === '확인 대기').length === 14 && r.savedAll.filter(s => s === '정상 완료').length === r.n - 14 && r.amt === ok.amt, JSON.stringify({ v: r.v, x, s: r.saved }));
  r = await run("localStorage.removeItem('opsSettleLocal:v1:cfg');"); x = await extra();
  rec('⑩ 저장한 판이 하나도 없음: 한 달 모두 기본값이라고 밝힘', new RegExp('단가 판 없는 날 ' + r.n + '일').test(r.v) && /아직 저장한 판이 없습니다/.test(x.ps) && !r.savedAll.includes('정상 완료'), r.v);
  // 재검수 C23: 배달 타일 설명 = 실제 기준
  r = await run("svc[D + '__main-1201'].done.dirty = true;"); x = await extra(); const d1 = x.deliv;
  await pg.evaluate(() => { const i = document.querySelector('[data-dv="main"]'); i.value = '3'; i.dispatchEvent(new Event('change', { bubbles: true })); }); x = await extra();
  rec('⑪ (C23) 배달 타일: "불출 1건 = 1회"가 아니라 더티룸 표시 · 직접 입력', /1회더티룸 표시$/.test(d1) && /3회직접 입력 \+ 더티룸 표시$/.test(x.deliv) && !/불출/.test(d1 + x.deliv), d1 + ' / ' + x.deliv);
  await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad);
  // 청소표 읽기 실패
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.opsDays = () => Promise.reject(new Error('읽기 실패')); });
  r = await run('');
  rec('⑨ 청소표 읽기가 실패하면 그렇게 보이고 정상 완료가 아님', /청소표 자료를 읽지 못해/.test(r.msg) && !/정상 완료/.test(r.v) && /청소표와 맞춰 보지 못함/.test(r.v) && !/자료가 OPS에 없어/.test(r.needs) && !r.savedAll.length, JSON.stringify({ v: r.v, m: r.msg, s: r.savedAll.length }));
  await pg.setViewportSize({ width: 375, height: 800 }); const w = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  rec('휴대폰 폭: 가로로 밀리지 않음', w[0] <= w[1], w.join('/'));
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
