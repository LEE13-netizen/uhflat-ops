// 결정 374 · 375 · 376 = 가 — 정산 1단계 「예약표 자체 점검」(settle/selfcheck.js · 일일 · 월 정산)
//   ① 정상 가짜 자료: ⑦ 이상 금액 0건
//   ② 1박 18억 칸 1개 · 같은 예약 두 방 · 채널 없는 금액 칸을 넣으면 ⑦ · ② · ⑧로 잡히고 고칠 곳이 보임
//   ③ 월 정산 「예약표 금액」: 월 합계는 그대로 더하고(376 = 가) 옆에 "확인 필요 금액 … 포함" · "검사 범위" 한 줄
//   ④ 일일 정산: 파일 없이 어제 · 오늘 자체 점검, 18억 칸이 ⑦로 잡힘 ⑤ 휴대폰(390) 넘침 0 ⑥ 화면 오류 0
//   가짜 자료만(settle-sync-fixture.py → settle-sync-test.js 묶음). 로그인 없는 시험 주소라 연동 자료는 이 기기 저장(opsSettleLocal:sheetSync).
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-sc'), OUT = path.join(W, 'ssfx-sc.json');
  const XM = path.join(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  try {
    cp.execSync(`python3 "${ROOT}/tools/qa/settle-sync-fixture.py" "${DIR}"`, { stdio: 'ignore' });
    cp.execSync(`node "${ROOT}/tools/qa/settle-sync-test.js" "${ROOT}" "${XM}" "${DIR}"`, { stdio: 'ignore', env: Object.assign({}, process.env, { PARTS_OUT: OUT }) });
  } catch (e) { console.log('[FAIL] 가짜 자료 · 묶음을 만들지 못함 — ' + String(e.message).slice(0, 120)); process.exit(1); }
  const D = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const clone = o => JSON.parse(JSON.stringify(o));
  const kst = n => new Date(Date.now() + 9 * 3600e3 + (n || 0) * 864e5).toISOString().slice(0, 10);
  const pack = parts => { const months = {}; parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 12 * 60000).toISOString(), fp: 'fp-' + p.ym + p.bld }); }); return JSON.stringify({ salt: D.salt, months }); };

  // 가짜 자료 달 하나(신관이 있는 달) 고르고 오류 3개 넣기
  const months = [...new Set(D.parts.map(p => p.ym))].sort();
  const YM = months.find(m => D.parts.some(p => p.ym === m && p.bld === 'annex' && (p.payload.nights || []).some(n => n[2] === 'sold' && n[8]))) || months[0];
  const bad = clone(D.parts);
  const ann = bad.find(p => p.ym === YM && p.bld === 'annex') || bad.find(p => p.ym === YM);
  const src = ann.payload.nights.find(n => n[2] === 'sold' && n[8] && Number(n[3]) > 0);
  const d0 = YM + '-28';
  ann.payload.nights.push([d0, 31801, 'sold', 1800000000, src[4], 0, d0, 1, 'qaBig18']);                   // ⑦ 1박 18억(신관 1801)
  ann.payload.nights.push([src[0], Number(src[1]) + 1, 'sold', src[3], src[4], src[5], src[6], src[7], src[8]]);  // ② 같은 예약 · 같은 날 · 같은 금액 · 옆 방
  ann.payload.nights.push([YM + '-27', 31799, 'sold', 120000, '', 0, YM + '-27', 1, '']);                   // ⑧ 채널 없는 금액 칸
  // 일일용: 오늘 날짜 신관 18억(그 달 묶음이 없으면 새로)
  const T = kst(0), TY = T.slice(0, 7);
  let tp = bad.find(p => p.ym === TY && p.bld === 'annex'); if (!tp) { tp = { ym: TY, bld: 'annex', payload: { v: 1, cells: [], nights: [], spans: [], memo: {}, r4: {}, ledger: [], checks: [] } }; bad.push(tp); }
  tp.payload.nights.push([T, 31801, 'sold', 1800000000, src[4], 0, T, 1, 'qaBigToday']);

  const b = await chromium.launch();
  const mk = async (page, sync, vw) => {
    const c = await b.newContext({ viewport: vw || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
    await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, sync);
    const pg = await c.newPage(), log = [];
    pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
    await pg.goto(BASE + 'settle/' + page + '?grade=detail'); await pg.waitForTimeout(1500);
    return { c, pg, log };
  };
  const pickMon = async pg => { await pg.selectOption('#amtMon', YM).catch(() => {}); await pg.waitForTimeout(300); };
  const read = pg => pg.evaluate(() => ({
    shown: !document.getElementById('scCard').hidden,
    v: (document.querySelector('#scBody .av-verdict') || {}).textContent || '',
    grp: [...document.querySelectorAll('#scList > li.av-grp')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    rows: [...document.querySelectorAll('#scList > li.sc-row')].map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    tot: (document.getElementById('amtTot') || {}).textContent || '', flag: document.getElementById('amtFlag') ? (document.getElementById('amtFlag').hidden ? '' : document.getElementById('amtFlag').textContent) : '',
    cov: (document.getElementById('amtCov') || {}).textContent || '', scFlag: (document.getElementById('scFlag') || {}).textContent || '',
    ov: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  const num = s => { const m = /월 합계 ([\d,]+)원/.exec(s); return m ? +m[1].replace(/,/g, '') : NaN; };

  // ① 정상 자료(월)
  const A = await mk('month.html', pack(D.parts)); await pickMon(A.pg); const a = await read(A.pg);
  rec('월(정상 자료): 자체 점검 카드가 보이고 ⑦ 이상 금액 0건', a.shown && !a.grp.some(g => /⑦/.test(g)) && !/⑦/.test(a.flag), `${a.v.slice(0, 50)} · 묶음 ${a.grp.join(' / ') || '없음'}`);
  rec('월(정상 자료): 월 합계 옆 "검사 범위" 한 줄(자체 점검 · 플랫폼 대조 전)', /검사 범위: /.test(a.cov) && /플랫폼 대조 전/.test(a.cov), a.cov.slice(0, 80));
  // ② · ③ 오류 넣은 자료(월)
  const B = await mk('month.html', pack(bad)); await pickMon(B.pg); const r = await read(B.pg);
  rec('월: 1박 18억 칸이 ⑦ 이상 금액으로 잡힘(신관 1801 · 고칠 곳)', r.grp.some(g => /⑦ 이상 금액/.test(g)) && r.rows.some(x => /신관 1801/.test(x) && /1,800,000,000/.test(x) && /고칠 곳/.test(x)), r.rows.filter(x => /1801/.test(x)).join(' | ').slice(0, 120));
  rec('월: 같은 예약 두 방이 ② · 채널 없는 칸이 ⑧로 잡힘', r.grp.some(g => /② 같은 예약 두 방/.test(g)) && r.grp.some(g => /⑧ 정보 누락/.test(g)), r.grp.join(' / '));
  const plus = 1800000000 + Number(src[3]) + 120000;
  rec('월: 월 합계에는 그대로 더함(376 = 가) — 정상 합계 + 넣은 금액', num(r.tot) === num(a.tot) + plus, `${num(a.tot)} → ${num(r.tot)} (넣은 ${plus})`);
  // 2026-12-21 대표 결정 "중복 금액도 넣기": 확인 필요 금액 = ⑦ 18억 + ② 두 번 센 금액(옆 방 1박)
  const pf = t => { const m = /확인 필요 금액 ([\d,]+)원 포함\(([^)]*)\)/.exec(t || ''); if (!m) return null; const g = re => { const x = re.exec(m[2]); return x ? +x[1].replace(/,/g, '') : 0; }; return { tot: +m[1].replace(/,/g, ''), amt: g(/⑦ 이상 금액 ([\d,]+)원/), dup: g(/② 중복 예약 ([\d,]+)원/) }; };
  const f0 = pf(a.flag) || { dup: 0 }, f1 = pf(r.flag), f2 = pf(r.scFlag);
  rec('월: 월 합계 옆 "확인 필요 금액 … 포함(⑦ 18억 · ② 중복 예약 = 정상 자료 중복 + 넣은 옆 방 1박)" · 검사 범위에 "확인 필요"', !!f1 && f1.amt === 1800000000 && f1.dup === f0.dup + Number(src[3]) && f1.tot === f1.amt + f1.dup && !!f2 && f2.tot === f1.tot && /확인 필요 \d+건/.test(r.cov), r.flag.slice(0, 90) + ' | 정상 중복 ' + f0.dup);
  // ⑧은 채널 없음 · OTA 예약번호 없음만(2026-12-21 고침 — 판정 줄의 return이 주석에 들어가 금액 있는 예약이 모두 ⑧로 잡히던 것)
  const n8 = g => { const x = (g.find(t => /⑧/.test(t)) || '').match(/(\d+)\s*$/) || (g.find(t => /⑧/.test(t)) || '').match(/(\d+)/g); return x ? +[].concat(x).pop() : 0; };
  rec('월: ⑧ 정보 누락 = 정상 자료 건수 + 넣은 채널 없는 칸 1건(금액 있는 예약 전부가 아님)', n8(r.grp) === n8(a.grp) + 1, `정상 ${n8(a.grp)} → 오류 넣은 자료 ${n8(r.grp)}`);
  const fake = await B.pg.evaluate(() => /qaBig|tk-|fake/i.test(document.getElementById('scCard').textContent));
  rec('월: 자체 점검에 가짜 예약번호가 보이지 않음', !fake, fake ? '보임' : '없음');
  // ④ 일일
  const C = await mk('index.html', pack(bad)); const c = await read(C.pg);
  rec('일일: 파일 없이 어제 · 오늘 자체 점검 — 오늘 18억 칸이 ⑦로 잡히고 "확인 필요 금액 … 포함"', c.shown && c.grp.some(g => /⑦/.test(g)) && /확인 필요 금액 [\d,]+원 포함\(⑦ 이상 금액 1,800,000,000원/.test(c.scFlag), c.v.slice(0, 60) + ' | ' + c.scFlag.slice(0, 50));
  // ⑤ 휴대폰
  const P = await mk('month.html', pack(bad), { width: 390, height: 844 }); await pickMon(P.pg); const p = await read(P.pg);
  const cut = await P.pg.evaluate(() => [...document.querySelectorAll('#scCard *')].filter(e => { const r = e.getBoundingClientRect(), c = document.getElementById('scCard').getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1); }).length);
  rec('휴대폰(390): 자체 점검 카드 · 화면 가로 넘침 0', !p.ov && !cut, `화면 넘침 ${p.ov} · 카드 밖 ${cut}`);
  const logs = A.log.concat(B.log, C.log, P.log);
  rec('화면 오류 · 경고 창 0', !logs.length, logs.slice(0, 2).join(' | ') || '없음');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
