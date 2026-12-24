// 플랫한 정산 표(2026-12-24 대표 지시, PR 2) — 처음엔 플랫폼 줄만 · 눌러 펼침 · 「대조 못 함」 따로 · 금액 다름 먼저 · 하루만 · CSV = 화면 표
//   가짜 자료만(tools/qa/settle-sync-fixture.py). 로그인 없는 시험 주소라 연동 자료는 이 기기 저장으로 넣는다.
const path = require('path'), fs = require('fs'), cp = require('child_process'); const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-flat'), OUT = path.join(W, 'ssfx-flat.json'), XM = path.join(W, 'node_modules', 'xlsx');
  cp.execSync(`python3 "${ROOT}/tools/qa/settle-sync-fixture.py" "${DIR}"`, { stdio: 'ignore' });
  cp.execSync(`node "${ROOT}/tools/qa/settle-sync-test.js" "${ROOT}" "${XM}" "${DIR}"`, { stdio: 'ignore', env: Object.assign({}, process.env, { PARTS_OUT: OUT }) });
  const D = JSON.parse(fs.readFileSync(OUT, 'utf8')), months = {}; D.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, fp: p.fp || 'x', synced_at: '2026-12-08T02:48:00Z', payload: p.payload }); });
  const load = names => names.map(n => [path.basename(n), [...fs.readFileSync(path.join(DIR, n))]]);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), log = [];
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort()); await c.clock.setFixedTime(new Date('2026-12-08T03:00:00Z'));
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: D.salt, months }));
  const open = async (u, fn, names) => { const pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200))); await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900);
    await pg.evaluate(() => { const o = OPS.Csv.download; OPS.Csv.download = x => { window.__csv = Object.assign({}, x, { text: OPS.Csv.build(x.cols, x.rows) }); return { n: x.rows.length }; }; });
    await pg.evaluate(async ([fn, F]) => { await window[fn](F.map(([n, a]) => new File([new Uint8Array(a)], n))); }, [fn, load(names)]); await pg.waitForTimeout(700); return pg; };
  const look = pg => pg.evaluate(() => { const n = s => { const m = String(s || '').replace('−', '-').match(/[+-]?[\d,]+/); return m ? +m[0].replace(/[,+]/g, '') : 0; }, t = (r, q) => n((r.querySelector(q) || {}).textContent);
    const rows = [...document.querySelectorAll('#probs > li.pl-r')].map(r => ({ ch: r.dataset.ch || '합계', s: t(r, '.ps'), l: t(r, '.pl'), m: n((r.querySelector('.pm') || { firstChild: null }).firstChild ? r.querySelector('.pm').firstChild.textContent : ''), j: -n((r.querySelector('.pm .pl-lp') || {}).textContent), p: t(r, '.pp'), d: t(r, '.pd'), top: r.getBoundingClientRect().top + scrollY }));
    return { rows, vis: [...document.querySelectorAll('#probs > li[data-of]')].filter(x => !x.hidden).length, sub: document.querySelectorAll('#probs > li[data-of]').length, big: n((document.querySelector('#tDiff') || {}).textContent), ok: [...document.querySelectorAll('#files li')].filter(x => x.offsetParent).length, sum: document.querySelector('#filesSum').textContent, h: document.querySelector('#verdict .av-verdict').offsetHeight }; });
  for (const [id, u, fn] of [['일일', 'index.html?grade=detail', '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']]) {
    const miss = D.plats.slice(0, 2), pg = await open(u, fn, miss); if (id === '월') { await pg.selectOption('#monSel', '2026-11').catch(() => {}); await pg.waitForTimeout(500); }
    if (id === '일일') { const one = await pg.evaluate(() => [document.querySelector('#dPick').value, document.querySelector('#verdict .vb').textContent]); rec('일일: 처음 열면 하루만(확인 남은 첫 날)', !!one[0] && /확인 남음/.test(one[1]), one.join(' | ')); await pg.click('[data-xpbad]'); rec('일일: [확인할 예약 펼치기 ▶] 1번이면 그날 예약 줄이 보임', (await look(pg)).vis > 0, ''); await pg.click('#dAll'); await pg.waitForTimeout(150); await pg.click('#probs [data-tga]'); if ((await look(pg)).vis) await pg.click('#probs [data-tga]'); }
    const a = await look(pg), T = a.rows[a.rows.length - 1], L = a.rows.slice(0, -1), S = k => L.reduce((s, x) => s + x[k], 0);
    rec(id + ': 접힌 표 = 플랫폼 줄만, 예약 줄은 숨어 있음', a.sub > 0 && !a.vis, `예약 줄 ${a.sub} · 보임 ${a.vis}`);
    { const q = await pg.evaluate(id => { const n = [...document.querySelectorAll('#probs > li[data-i]')].filter(x => !x.classList.contains('dx')).length, r = id === '월' ? window.__settleMonthRes : window.__settleRes, v = document.querySelector('#verdict').textContent; return { n, p: r.problems.length, v: +((/(?:불일치|확인할 예약) (\d+)건/.exec(v) || [0, 0])[1]), as: document.querySelector('#asOf').innerText }; }, id);
      rec(id + ': 판정 줄의 불일치 수 = 계산 결과 = 펼친 목록의 예약 수', q.n > 0 && q.n === q.p && q.v === q.p, JSON.stringify(q)); rec(id + ': 맨 위에 예약표 기준 시각', /예약표 12\/8 11:48 기준/.test(q.as) && /아직 안 들어옴/.test(q.as) && /다음 받기 23:00/.test(q.as), q.as); }
    rec(id + ': 줄마다 예약표 = 대조 못 함 + 대조한 예약표, 차이 = 대조한 예약표 − 파일(파일 없는 플랫폼은 못 함에만)', a.rows.every(x => Math.abs(x.s - x.l - x.j - x.m) <= 1 && Math.abs(x.d - (x.m - x.p)) <= 1) && L.some(x => x.l > 0 && !x.m), JSON.stringify(a.rows.map(x => [x.ch, x.s, x.l, x.m, x.p, x.d])).slice(0, 400));
    rec(id + ': 합계 줄 = 줄 합, 맨 위 큰 숫자 = 차이 합(대조한 것끼리)', ['s', 'l', 'm', 'p', 'd'].every(k => Math.abs(S(k) - T[k]) <= 2) && a.big === T.d, `${a.big} / ${T.d}`);
    rec(id + ': 파일은 한 줄로 접힘 · 판정 상자 낮음', /2개 읽음/.test(a.sum) && a.ok === 0 && a.h < 130, `${a.sum} · ${a.h}px`);
    await pg.click('#probs button[data-tg="아고다"]'); const o1 = await pg.evaluate(() => { const v = [...document.querySelectorAll('#probs > li[data-of="아고다"]')], g = v.filter(x => x.classList.contains('pl-g')).map(x => x.textContent); return { v: v.length > 0 && v.every(x => !x.hidden), oth: [...document.querySelectorAll('#probs > li[data-of]:not([data-of="아고다"])')].every(x => x.hidden), g }; });
    const at = o1.g.findIndex(x => /금액이 다름/.test(x)); rec(id + ': 줄을 누르면 그 플랫폼 예약만 펼침 · 「금액이 다름」 먼저 · 표기만 고칠 것은 따로', o1.v && o1.oth && at === 0 && o1.g.length > 1, o1.g.join(' / '));
    await pg.click('#bldBar button[data-b="main"]'); await pg.waitForTimeout(150); await pg.click('#bldBar button[data-b="all"]'); await pg.waitForTimeout(150);
    rec(id + ': 다시 그려도 펼친 줄은 그대로', await pg.evaluate(() => [...document.querySelectorAll('#probs > li[data-of="아고다"]')].every(x => !x.hidden)), '');
    await pg.click('#csvTab'); const cs = await pg.evaluate(() => ({ k: window.__csv.kind, r: window.__csv.rows.map(x => [x.ch, x.s, x.l, x.d]), h: window.__csv.text.split('\r\n')[0] }));
    rec(id + ': [표 CSV] = 화면 표 그대로(줄 수 · 금액), 손님 정보 칸 없음', cs.r.length === a.rows.length && cs.r.every((x, i) => Math.abs((x[1] || 0) - a.rows[i].s) <= 1 && Math.abs((x[3] || 0) - a.rows[i].d) <= 1) && !/예약번호|성함|객실/.test(cs.h), cs.k + ' ' + cs.h);
    if (id === '월') { const dt = await pg.evaluate(() => { document.querySelector('#csvDay').click(); const f = document.querySelector('#amtD tfoot tr'); return { n: window.__csv.rows.length, cols: window.__csv.cols.map(x => x.h), rows: document.querySelectorAll('#amtD tbody tr[data-row]').length, h: document.querySelector('#amtD thead').textContent, f: f.textContent }; });
      rec('월: 일자별 표도 한 줄씩(대조한 예약표 · 플랫폼 파일 · 차이 · 대조 못 함 · 상태), [일자별 CSV] = 30일 + 합계', dt.rows === 30 && dt.n === 31 && /대조한 예약표플랫폼 파일차이대조 못 함/.test(dt.h) && dt.cols.includes('차이'), JSON.stringify(dt).slice(0, 260)); }
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200); const m = await pg.evaluate(() => ({ ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.pl-tg,[data-tga],#csvTab,#filesSum button')].map(x => x.getBoundingClientRect().height)), foot: document.querySelector('#probs .pl-t .pc').getBoundingClientRect().width }));
    rec(id + ' 휴대폰(390): 가로 밀림 없음 · 단추 44px · 합계 이름이 보임', m.ok && m.tap >= 44 && m.foot > 30, JSON.stringify(m)); await pg.screenshot({ path: path.join(W, 'shots', `settle-flat-${id === '월' ? 'month' : 'day'}-390.png`), fullPage: true }).catch(() => {}); await pg.close();
  }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0'); await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
