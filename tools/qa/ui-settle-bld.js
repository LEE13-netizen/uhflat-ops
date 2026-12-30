// 2026-12-22 대표 결정 442 · 443 = 가 — 일일 · 월 정산 [전체 | 본관 | 신관] 칩(대표 원문 "그리고 정산 신관 본관 일정산 월정산 구별. 해야함")
//   ① 칩 3개 · 기본 전체 · 다시 열어도 고른 동 그대로(이 기기 기억)
//   ② 일일 파일 전(연동 자료): 본관 + 신관 = 전체(플랫폼별 금액표 합계)
//   ③ 일일 파일 뒤: 엔진 결과(전체)는 그대로, 동별 나눔 본관 + 신관 + 동 모름 = 전체(날짜 × 플랫폼, 예약표 · 플랫폼 파일 모두), 동 모름은 음수 없음
//   ④ 본관 화면: 판정 = 본관 불일치 수, 펼친 예약은 본관이거나 「동 모름」 묶음 안, 「동 모름」 줄 건수 = 동 없는 불일치 수
//   ⑤ 기타 결제(443): 동별 장부 칸에서 — 본관 + 신관 = 전체(가짜 예약표 두 동 각 30,000원)
//   ⑥ 휴대폰 폭(375) 가로로 밀리지 않음 · 칩 누르는 칸 44px 이상 · 화면 오류 없음
//   ⑦ 월: 칩은 맨 위 하나(예전 카드 단추 합침) · 「예약표 금액」 본관 + 신관 = 전체
//   ⑧ 월 파일 뒤: 플랫폼별 본관 + 신관 + 동 모름 = 전체 · 동 화면 판정 · 파일을 올려도 고른 동 그대로
//   가짜 자료만(settle-sync-fixture.py → settle-sync-test.js 묶음). 연동 자료는 이 기기 저장(opsSettleLocal:sheetSync).
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@/, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-bld'), OUT = path.join(W, 'ssfx-bld.json');
  const XM = path.join(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  try {
    cp.execSync(`python3 "${ROOT}/tools/qa/settle-sync-fixture.py" "${DIR}"`, { stdio: 'ignore' });
    cp.execSync(`node "${ROOT}/tools/qa/settle-sync-test.js" "${ROOT}" "${XM}" "${DIR}"`, { stdio: 'ignore', env: Object.assign({}, process.env, { PARTS_OUT: OUT }) });
  } catch (e) { console.log('[FAIL] 가짜 자료 · 묶음을 만들지 못함 — ' + String(e.message).slice(0, 120)); process.exit(1); }
  const D = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const months = {}; D.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 12 * 60000).toISOString(), fp: 'fp-' + p.ym + p.bld }); });
  const SYNC = JSON.stringify({ salt: D.salt, months });
  const files = names => names.map(n => [n, Array.from(fs.readFileSync(path.join(DIR, n)))]);
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await libs(c); await c.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, SYNC);
  const log = [];
  const go = async (page, q) => { const pg = await c.newPage(); pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); }); await pg.goto(BASE + 'settle/' + page + (q || '')); await pg.waitForTimeout(1200); return pg; };
  const pick = async (pg, k) => { await pg.click(`#bldBar button[data-b="${k}"]`); await pg.waitForTimeout(150); };
  const num = s => Number(String(s || '').replace(/[^0-9-]/g, '')) || 0;
  const tot = pg => pg.evaluate(() => { const t = document.querySelector('#probs > li.pl-t'); return t ? [...t.children].map(x => x.textContent.trim()) : []; });

  // ---- 일일: 파일 전 ----
  const pg = await go('index.html', '?grade=detail&d=2026-11-04');
  const chip = await pg.evaluate(() => [...document.querySelectorAll('#bldBar button[data-b]')].map(x => x.textContent + ':' + x.getAttribute('aria-pressed')).join(' '));
  rec('① 일일: 칩 [전체 | 본관 | 신관] · 기본 전체', chip === '전체:true 본관:false 신관:false', chip);
  // 파일 전: 날짜 하나씩 돌며 본관 + 신관 = 전체(예약표 칸)
  let pre = { n: 0, bad: 0 };
  for (const d of ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-09']) {
    await pg.fill('#dPick', d); await pg.dispatchEvent('#dPick', 'change'); await pg.waitForTimeout(150);
    const g = {}; for (const k of ['all', 'main', 'annex']) { await pick(pg, k); const t = await tot(pg); g[k] = t.length ? num(t[2]) : 0; }
    await pick(pg, 'all');
    if (g.all) { pre.n++; if (g.main + g.annex !== g.all) { pre.bad++; pre.last = d + ' ' + JSON.stringify(g); } }
  }
  rec('② 일일 파일 전: 본관 + 신관 = 전체(플랫폼별 금액표 예약표 합계, 날짜 4개)', pre.n > 0 && !pre.bad, JSON.stringify(pre));

  // ---- 일일: 파일 뒤 ----
  await pg.evaluate(async fs2 => { await window.__settleTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
  await pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
  const inv = await pg.evaluate(() => { const r = window.__settleRes; if (!r || !r.byDateB) return { err: 'byDateB 없음' };
    let bad = 0, neg = 0, n = 0; const S = { all: [0, 0], main: [0, 0], annex: [0, 0], none: [0, 0] };
    Object.entries(r.byDate).forEach(([d, o]) => Object.entries(o).forEach(([k, a]) => { n++; S.all[0] += a.sheet; S.all[1] += a.platform;
      const g = b => (r.byDateB[b][d] || {})[k] || { sheet: 0, platform: 0 };
      ['main', 'annex', 'none'].forEach(b => { S[b][0] += g(b).sheet; S[b][1] += g(b).platform; if (g(b).sheet < -0.5 || g(b).platform < -0.5) neg++; });
      ['sheet', 'platform'].forEach(f => { if (Math.abs(g('main')[f] + g('annex')[f] + g('none')[f] - a[f]) > 0.5) bad++; }); }));
    return { n, bad, neg, S, probs: r.problems.length, pm: r.problems.filter(p => p.bld === 'main').length, pa: r.problems.filter(p => p.bld === 'annex').length, pn: r.problems.filter(p => !p.bld).length }; });
  rec('③ 일일 파일 뒤: 본관 + 신관 + 동 모름 = 전체(날짜 × 플랫폼, 예약표 · 파일), 음수 없음', !inv.err && inv.n > 0 && !inv.bad && !inv.neg && inv.S.main[0] > 0 && inv.S.annex[0] > 0, JSON.stringify(inv.S) + ` · 칸 ${inv.n} · 어긋남 ${inv.bad} · 음수 ${inv.neg}`);
  await pg.click('#dAll').catch(() => {}); await pg.waitForTimeout(150);
  const vAll = await pg.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  await pick(pg, 'main');
  const v = await pg.evaluate(() => { const r = window.__settleRes; let wrong = 0, inNone = 0, seenNone = false, noneTxt = '';
    [...document.querySelectorAll('#probs > li')].forEach(e => { if (e.classList.contains('pl-none')) { seenNone = true; noneTxt = e.textContent.replace(/\s+/g, ' ').trim(); return; } if (e.dataset.i == null) return; const p = r.problems[+e.dataset.i]; if (!p) return; if (seenNone) { inNone++; if (p.bld) wrong++; } else if (p.bld !== 'main') wrong++; });
    return { verdict: document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim(), wrong, inNone, noneTxt, note: (document.querySelector('.sv7-bld-note') || {}).textContent || '' }; });
  rec('④ 일일 본관: 판정 = 본관 불일치 수 · "전체 판정은 [전체]에서" · 펼친 예약 = 본관 또는 「동 모름」 묶음', [...v.verdict.matchAll(/(?:불일치|예약표 고칠 것) (\d+)건/g)].reduce((n, x) => n + Number(x[1]), 0) === inv.pm && /본관 (불일치|금액은 맞음)/.test(v.verdict) && /전체 판정은 \[전체\]에서/.test(v.verdict) && !v.wrong && v.inNone === inv.pn && (inv.pn ? new RegExp('동 모름 ' + inv.pn + '건').test(v.noneTxt) : true) && /본관만 보는 중/.test(v.note),
    `${v.verdict.slice(0, 60)} | 동 모름 줄 "${v.noneTxt.slice(0, 30)}" · 묶음 안 ${v.inNone} · 잘못 ${v.wrong} (본관 ${inv.pm} · 신관 ${inv.pa} · 동 모름 ${inv.pn})`);
  await pick(pg, 'all');
  const vBack = await pg.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  rec('④ 일일 [전체]로 돌아오면 판정 그대로(엔진 결과)', vBack === vAll && /(불일치|예약표 고칠 것) \d+건/.test(vAll), vAll.slice(0, 60));
  // ⑤ 기타 결제 — 11/9 본관 30,000 · 신관 30,000(가짜 예약표)
  const mis = await pg.evaluate(() => { const S = JSON.parse(localStorage.getItem('opsSettleLocal:sheetSync')); const parts = []; Object.entries(S.months).forEach(([ym, L]) => L.forEach(p => parts.push({ ym, bld: p.bld, payload: p.payload })));
    const M = SettleBld.misc(parts); const sum = o => Object.values(o).reduce((a, x) => a + x, 0); return { all: sum(M.all), main: sum(M.main), annex: sum(M.annex), none: sum(M.none) }; });
  rec('⑤ 기타 결제: 동별 장부 칸 — 본관 + 신관 = 전체, 동 모름 0', mis.all > 0 && mis.main > 0 && mis.annex > 0 && mis.main + mis.annex === mis.all && !mis.none, JSON.stringify(mis));
  // ① 기억
  await pick(pg, 'annex');
  const pg2 = await go('index.html', '?grade=detail');
  const kept = await pg2.evaluate(() => (document.querySelector('#bldBar button[aria-pressed="true"]') || {}).textContent);
  rec('① 다시 열어도 고른 동 그대로(이 기기 기억)', kept === '신관', kept);
  await pg2.setViewportSize({ width: 375, height: 800 }); await pg2.waitForTimeout(300);
  const m = await pg2.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: Math.min(...[...document.querySelectorAll('#bldBar button')].map(x => x.getBoundingClientRect().height)) }));
  rec('⑥ 휴대폰 폭(375): 가로로 밀리지 않음 · 칩 높이 44px 이상', m.sw <= m.cw && m.h >= 44, JSON.stringify(m));
  await pg2.screenshot({ path: path.join(W, 'shots', 'settle-bld-daily-375.png'), fullPage: true }).catch(() => {});
  await pick(pg2, 'all');

  // ---- 월 정산(같은 칩) ----
  const mp = await go('month.html', '?grade=detail');
  await mp.selectOption('#amtMon', '2026-11'); await mp.waitForTimeout(200);
  const segs = await mp.evaluate(() => ({ chips: document.querySelectorAll('.seg[aria-label="동"]').length, inCard: document.querySelectorAll('#amtCard .seg').length }));
  rec('⑦ 월: 동 칩은 맨 위 하나(「예약표 금액」 카드의 예전 「합계 | 본관 | 신관」 단추 없음)', segs.chips === 1 && !segs.inCard, JSON.stringify(segs));
  const at = {}; for (const k of ['all', 'main', 'annex']) { await pick(mp, k); at[k] = num((await mp.evaluate(() => document.getElementById('amtTot').textContent)).split('·')[0]); }
  await pick(mp, 'all');
  rec('⑦ 월 「예약표 금액」: 본관 + 신관 = 전체(기타 결제 동별 포함)', at.all > 0 && at.main + at.annex === at.all, JSON.stringify(at));
  await mp.evaluate(async fs2 => { await window.__settleMonthTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
  await mp.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
  await mp.selectOption('#monSel', '2026-11').catch(() => {}); await mp.waitForTimeout(500);
  const mv = await mp.evaluate(() => { const r = window.__settleMonthRes; return r ? r : null; });
  const vA = await mp.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  await pick(mp, 'annex');
  const mvb = await mp.evaluate(() => { const r = window.__settleMonthRes; if (!r || !r.channelsB) return { err: 'channelsB 없음' };
    let bad = 0; const f = ['sheet_total', 'platform_total', 'n_all']; r.channels.forEach(c => f.forEach(k => { const s = ['main', 'annex', 'none'].reduce((a, b) => a + ((r.channelsB[b].find(x => x.channel === c.channel) || {})[k] || 0), 0); if (Math.abs(s - c[k]) > 0.5) bad++; }));
    let wrong = 0, seenNone = false; [...document.querySelectorAll('#probs > li')].forEach(e => { if (e.classList.contains('pl-none')) { seenNone = true; return; } if (e.dataset.i == null) return; const p = r.problems[+e.dataset.i]; if (!p) return; if (seenNone ? p.bld : p.bld !== 'annex') wrong++; });
    return { bad, wrong, pa: r.problems.filter(p => p.bld === 'annex').length, pn: r.problems.filter(p => !p.bld).length, n: r.problems.length, v: document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim(), plat: !!document.querySelector('#probs > li.pl-t') }; });
  rec('⑧ 월 파일 뒤: 플랫폼별 본관 + 신관 + 동 모름 = 전체 · 신관 화면 = 신관 확인할 예약 수 · 펼친 예약 = 신관 또는 「동 모름」', !mvb.err && !mvb.bad && !mvb.wrong && new RegExp('신관 확인할 예약 ' + (mvb.pa ? mvb.pa + '건' : '없음')).test(mvb.v) && /전체 판정은 \[전체\]에서/.test(mvb.v),
    `${(mvb.v || mvb.err || '').slice(0, 60)} · 어긋남 ${mvb.bad} · 잘못 ${mvb.wrong} (신관 ${mvb.pa} · 동 모름 ${mvb.pn} / ${mvb.n})`);
  const kept2 = await mp.evaluate(() => (document.querySelector('#bldBar button[aria-pressed="true"]') || {}).textContent);
  await pick(mp, 'all');
  const vB = await mp.evaluate(() => document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim());
  rec('⑧ 월: 파일을 올려도 고른 동 그대로 · [전체]로 돌아오면 판정 그대로(엔진 결과)', kept2 === '신관' && vA === vB && vA.length > 0, `${kept2} · ${vA.slice(0, 50)}`);
  void mv;
  const bad = log.filter(l => /pageerror|dialog/.test(l));
  rec('⑥ 화면 오류 · 확인창 없음', !bad.length, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
