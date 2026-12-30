// 결정 270 화면 연결(settle/index.html 일일 · settle/month.html 월) — 예약표 파일 없이 연동 자료(0072 settle_sheet_read)로 정산
//   ① 연동 자료가 있으면: 반영 시각 줄 · "플랫폼 파일만 올리기" · 플랫폼 파일만 올려도 결과가 나오고, 예약표 + 플랫폼 파일(지금 방식)과 큰 숫자 · 판정 · 불일치 수가 같음
//   ② 화면 어디에도 가짜 예약번호 · 대신 메모 기호가 보이지 않음(뒤 4자리만)
//   ③ 월 정산 맨 위 「예약표 금액」: 월 합계 · 본관 · 신관이 계산 묶음(sheet-mode amounts)과 같음, 휴대폰 폭(375)에서 날짜 세로표 · 가로로 밀리지 않음
//   ④ 연동 자료가 없으면 지금처럼 예약표 파일을 함께 올리라는 안내
//   가짜 자료만(tools/qa/settle-sync-fixture.py → settle-sync-test.js가 묶음을 만듦). 로그인 없는 시험 주소라 연동 자료는 이 기기 저장(opsSettleLocal:sheetSync)으로 넣는다.
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@/, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
(async () => {
  // 0) 가짜 자료 + 묶음
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-ui'), OUT = path.join(W, 'ssfx-ui.json');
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
  const mk = async (page, q, withSync, vw) => {
    const c = await b.newContext({ viewport: vw || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await libs(c); await c.route(/fonts\.(googleapis|gstatic)\.com|web\/vendor\/supabase-js/, r => r.abort());
    if (withSync) await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, typeof withSync === 'string' ? withSync : SYNC);
    const pg = await c.newPage(), log = [];
    pg.on('console', m => log.push(m.text())); pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
    pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
    await pg.goto(BASE + 'settle/' + page + (q || '')); await pg.waitForTimeout(1200);
    return { c, pg, log };
  };
  const big = pg => pg.evaluate(() => { ['#dAll', '#probs [data-tga][aria-expanded=false]'].forEach(q => { const b = document.querySelector(q); if (b && !b.hidden) b.click(); }); }).then(() => pg.evaluate(() => ({   // PR 2: 처음엔 하루 · 접힘 → 기간 전체 · 모두 펼치기
    s: document.getElementById('tSheet').textContent, p: document.getElementById('tPlat').textContent, d: document.getElementById('tDiff').textContent, v: document.getElementById('verdict').textContent.trim().slice(0, 30), n: document.querySelectorAll('#probs > li:not(.av-grp):not(.pl-xp)').length, per: (document.getElementById('asOf') || {}).textContent || '' })));
  const fakeShown = pg => pg.evaluate(F => { document.querySelectorAll('details').forEach(x => { x.open = true; }); const t = document.body.innerText; return F.filter(f => t.includes(f)).concat(/[!#$%&()*+:;<=>?@]{12,}/.test(t) ? ['기호 줄'] : []); }, D.fake);

  // ---- 일일 정산 ----
  { const A = await mk('index.html', '?grade=detail', false);
    const t0 = await A.pg.evaluate(() => ({ line: document.getElementById('syncLine').textContent, steps: document.getElementById('steps').textContent.replace(/\s+/g, ' ') }));
    rec('일일(연동 자료 없음): "예약표 파일을 함께 올려 주세요" 안내 · 다음 할 일 = 예약표 + 플랫폼 파일', /예약표 파일을 플랫폼 파일과 함께/.test(t0.line) && /예약표 \+ 플랫폼 파일을 한 번에/.test(t0.steps), t0.line.slice(0, 70));
    await A.pg.evaluate(async fs2 => { await window.__settleTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files([D.sheet].concat(D.plats)));
    await A.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
    const want = await big(A.pg);
    const B = await mk('index.html', '?grade=detail', true);
    const t1 = await B.pg.evaluate(() => ({ line: document.getElementById('syncLine').textContent, steps: document.getElementById('steps').textContent.replace(/\s+/g, ' ') }));
    rec('일일(연동 자료 있음): 반영 시각 줄 · 다음 할 일 = 플랫폼 정산 파일만', /✓ 예약표 반영 \d\d:\d\d \(12분 전\)/.test(t1.line) && /플랫폼 정산 파일 올리기/.test(t1.steps) && !/예약표 \+ 플랫폼/.test(t1.steps), t1.line.slice(0, 60) + ' | ' + t1.steps.slice(0, 60));
    const r0 = await B.pg.evaluate(() => (window.__sheetReads || []).splice(0));
    await B.pg.evaluate(async fs2 => { await window.__settleTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
    await B.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
    const got = await big(B.pg);
    const r1 = await B.pg.evaluate(() => window.__sheetReads || []);
    rec('일일(592): 열 때는 금액 쪽만, 메모는 플랫폼 파일을 올린 뒤에 한 번만 받음', r0.length > 0 && r0.every(x => /:base$/.test(x)) && r1.some(x => /memo$/.test(x)) && new Set(r1).size === r1.length, r0.join(' ') + ' → ' + r1.join(' '));
    rec('일일: 플랫폼 파일만 올려도 결과 — 예약표 + 플랫폼 파일 방식과 큰 숫자 · 판정 · 불일치 수가 같음', want.n > 0 && got.s === want.s && got.p === want.p && got.d === want.d && got.v === want.v && got.n === want.n && /^예약표 .*기준/.test(got.per) && /올린 예약표 파일 기준/.test(want.per),
      `${got.s} / ${got.p} / ${got.d} · ${got.n}건 (파일 방식 ${want.s} / ${want.p} / ${want.d} · ${want.n}건)`);
    // 592(타워 조건): 메모를 못 받으면 대조하지 않고 「확인 못 함」 · 여는 사이 금액 쪽이 바뀌었으면 섞지 않고 그 달을 통째로 다시 받아 처음부터 새 자료로 연 것과 같은 결과
    for (const [pgn, nm] of [['index.html', '일일'], ['month.html', '월']]) {
      const take = pg => pg.evaluate(async fs2 => { await (window.__settleTake || window.__settleMonthTake)(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
      const X = await mk(pgn, '?grade=detail', true);
      await X.pg.evaluate(async () => { const S = await SettleStore.ready(), f = S.api.sheetRead; S.api.sheetRead = async (ym, w) => { if ((w || []).includes('memo')) throw new Error('시험: 끊김'); return f(ym, w); }; });
      await take(X.pg); await X.pg.waitForTimeout(1500);
      const x = await X.pg.evaluate(() => ({ e: document.getElementById('errs').textContent, v: document.getElementById('verdict').textContent, b: document.body.innerText }));
      rec(nm + '(592): 메모를 못 받으면 「확인 못 함」, 판정 · 「정상 완료」 없음', /확인 못 함 — 예약표 메모 자료를 받지 못해/.test(x.e) && (!x.v.trim() || /대조 전/.test(x.v)) && !/✓ 정상 완료|✓ 일치/.test(x.b), x.e.slice(0, 60) + ' | ' + x.v.slice(0, 40));
      await X.c.close();
      if (pgn !== 'index.html') continue;
      const m3 = JSON.parse(JSON.stringify(months)); Object.values(m3).forEach(rs => rs.forEach(r => { r.fp += '-old'; r.payload.cells = r.payload.cells.slice(1); }));
      const Y = await mk(pgn, '?grade=detail', JSON.stringify({ salt: D.salt, months: m3 }));   // 옛 금액으로 열어 둔 화면
      await Y.pg.evaluate(v => { localStorage.setItem('opsSettleLocal:sheetSync', v); }, SYNC);   // 그 사이 새 자료가 들어옴
      await take(Y.pg); await Y.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
      const y = await big(Y.pg);
      rec(nm + '(592): 여는 사이 금액이 바뀌면 통째로 다시 받아 새 자료 결과와 같음', y.s === got.s && y.p === got.p && y.d === got.d && y.v === got.v && y.n === got.n, `${y.s} · ${y.n}건 (새로 연 것 ${got.s} · ${got.n}건)`);
      await Y.c.close();
    }
    // 2026-12-22 독립 검수 ①(2차): 연동 자료에 마지막 달이 없으면 그 달 체크인 줄만 「범위 밖 n건」 — 판정 줄 · 알림에 한 줄, 나머지는 대조(모두 밖인 경우는 settle-sync-test)
    { const ks = Object.keys(months).sort(), m2 = {}; ks.slice(0, -1).forEach(k => { m2[k] = months[k]; });   // 마지막 달을 뺀 연동 자료(화면이 읽는 달 안)
      const C = await mk('index.html', '?grade=detail', JSON.stringify({ salt: D.salt, months: m2 }));
      await C.pg.evaluate(async fs2 => { await window.__settleTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
      await C.pg.waitForTimeout(1500);
      const o = await C.pg.evaluate(() => ({ v: document.getElementById('verdict').textContent.replace(/\s+/g, ' ').trim(), n: document.getElementById('notes').textContent.replace(/\s+/g, ' '), err: document.getElementById('errs').textContent }));
      const L = /범위 밖 \d+건\(체크인 .+\)은 대조하지 않았습니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다/;
      rec('일일: 연동 자료 밖 달 줄 → 판정 줄 · 알림에 「범위 밖 n건 … 그 달 예약표 파일」, 나머지는 대조(정상 완료로 숨지 않음)', L.test(o.v) && L.test(o.n) && /…[0-9A-Za-z]{1,4} \d\d\/\d\d/.test(o.n) && !o.err.trim(), o.v.slice(0, 120) + ' | ' + o.err.slice(0, 80));
      await C.c.close(); }
    const fk = await fakeShown(B.pg);
    rec('일일: 화면에 가짜 예약번호 · 대신 메모 기호 없음', !fk.length, fk.join(',') || '없음');
    // 2026-12-19 결정 371(검수 형식): 종류별 수 한 줄 → 불일치 목록이 종류별 묶음(머리 = 이름 · n건)
    const kinds = await B.pg.evaluate(() => [...document.querySelectorAll('#probs > li.av-grp')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' / '));
    rec('일일: 예외만 — 종류별 묶음(이름 · 건수)', /\d+건/.test(kinds), kinds.slice(0, 80));
    // 2026-12-21 대표 지시: 플랫폼별 금액표 — 플랫폼 줄(예약표 · 파일 · 차이 · 상태) 아래로 그 플랫폼 불일치 예약
    const pl = await B.pg.evaluate(() => { const li = [...document.querySelectorAll('#probs > li')]; let cur = null, wrong = 0, subs = 0;
      li.forEach(e => { if (e.classList.contains('pl-r') && !e.classList.contains('pl-t')) cur = e.dataset.ch; else if (e.dataset.i != null) { subs++; const p = window.__settleRes && window.__settleRes.problems[+e.dataset.i]; if (p && (p.chKey || p.channel) !== cur) wrong++; } });
      return { rows: document.querySelectorAll('#probs > li.pl-r:not(.pl-t)').length, subs, wrong, tot: !!document.querySelector('#probs > li.pl-t #tSheet') }; });
    rec('일일: 플랫폼별 금액표 — 플랫폼 줄 · 합계 줄 · 불일치 예약은 자기 플랫폼 줄 바로 아래', pl.rows > 0 && pl.subs > 0 && !pl.wrong && pl.tot, JSON.stringify(pl));
    const xp = await B.pg.evaluate(() => { const num = t => { const m = String(t).match(/([+−-]?)([\d,]+)원/); return m ? (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2].replace(/,/g, '') : 0; };
      const out = []; document.querySelectorAll('#probs > li.pl-r:not(.pl-t)').forEach(r => { const d = r.querySelector('.pd .x'); if (!d) return; const n = r.nextElementSibling;
        const ok = !!n && n.classList.contains('pl-xp'); const segs = ok ? n.querySelector('span').textContent.split('=')[1].split(' + ') : [];
        out.push({ ch: r.dataset.ch, diff: num(d.textContent), first: ok, sum: segs.reduce((s, x) => s + num(x), 0) }); }); return out; });
    rec('일일 C: 차이 있는 플랫폼 줄 바로 아래 차이 풀이 한 줄 · 이유별 합(+ 설명 안 됨) = 그 줄 차이', xp.length > 0 && xp.every(x => x.first && x.sum === x.diff), JSON.stringify(xp).slice(0, 300));
    const po = await B.pg.evaluate(() => { const L = window.SettleLedger, li = [...document.querySelectorAll('#probs > li.pl-r:not(.pl-t)')], ch = li.map(e => e.dataset.ch);
      const plat = ch.filter(c => !L.isNonPlat(c) && !L.isNoCh(c) && c !== '채널 미확인'), want = plat.slice().sort((a, b) => L.orderOf(a) - L.orderOf(b) || (a < b ? -1 : 1));
      return { ch, same: JSON.stringify(plat) === JSON.stringify(want), sw: li.filter(e => e.querySelector('.pl-sw')).length, n: li.length }; });
    rec('일일 B: 플랫폼 줄 = 예약표 플랫폼 순서(금액 순 아님) · 줄마다 색 칸', po.n > 0 && po.same && po.sw === po.n, JSON.stringify(po));
    // 2026-12-22 특이사항 되읽기(일일, 파일 올리기 전): 그날 적은 특이사항이 표 아래 「이 날 적은 특이사항」에
    { const C = await mk('index.html', '?grade=detail&d=2026-11-03', true);
      await C.pg.evaluate(() => { const k = 'opsSettleLocal:v1', d = JSON.parse(localStorage.getItem(k) || '{"files":{},"runs":[],"results":[],"issues":[]}'); d.issues = (d.issues || []).concat([{ id: 'iD1', kind: 'daily', occurred_on: '2026-11-03', period: '2026-11', room: '101', res_last4: '0001', cause: '야간 정리 시험 특이사항', created_at: new Date().toISOString(), created_by: 'local', status: '미처리', version: 1 }]); localStorage.setItem(k, JSON.stringify(d)); });
      await C.pg.reload(); await C.pg.waitForTimeout(1500);
      const ib = await C.pg.evaluate(() => document.getElementById('issBox').hidden ? '' : document.getElementById('issBox').textContent.replace(/\s+/g, ' '));
      rec('특이사항 되읽기(일일): 파일을 올리기 전에도 그날 「이 날 특이사항 1건 · 미처리 1건」 · 내용 · 객실 · 뒤 4자리', /이 날 특이사항 1건 · 미처리 1건/.test(ib) && /야간 정리 시험 특이사항/.test(ib) && /101/.test(ib) && /…0001/.test(ib), ib.slice(0, 200));
      B.log.push(...C.log.filter(l => /pageerror|dialog/.test(l))); await C.c.close(); }
    // #774 검토: 두 줄 양식을 열고 하나만 저장해도 다른 줄에 적던 글 · 펼친 근거가 남음 / 읽기 실패 = 1번만(자동 반복 없음) + [다시 불러오기]
    { const two = await B.pg.evaluate(async () => {
        const bs = [...document.querySelectorAll('#probs button[data-issue]')]; if (bs.length < 2) return { skip: bs.length };
        bs[0].click(); bs[1].click();
        const li1 = bs[1].closest('li'); li1.querySelector('form textarea').value = '두 번째 줄 적던 글'; const d = li1.querySelector('details'); if (d) d.open = true;
        const i1 = li1.dataset.i;
        bs[0].closest('li').querySelector('form textarea').value = '첫 줄 저장';
        bs[0].closest('li').querySelector('form button[type=submit]').click();
        await new Promise(r => setTimeout(r, 600));
        const li = document.querySelector(`#probs li[data-i="${i1}"]`);
        return { txt: li && li.querySelector('form textarea') ? li.querySelector('form textarea').value : '', open: !!(li && li.querySelector('details') && li.querySelector('details').open), saved: !!document.querySelector('#probs .is-line') };
      });
      rec('일일 #774: 한 줄 저장 뒤에도 다른 줄에 열어 둔 양식 · 적던 글 · 펼친 근거가 남음', two.txt === '두 번째 줄 적던 글' && two.open && two.saved, JSON.stringify(two)); }
    { const fl = await B.pg.evaluate(async () => { const S = await SettleStore.ready(); let n = 0; S.api.listIssues = async () => { n++; throw new Error('망 끊김(시험)'); };
        const p = document.getElementById('dPick'); p.value = '2025-06-10'; p.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 1500));
        const n1 = n, box = document.getElementById('issBox'), err = !box.hidden && /불러오지 못했습니다/.test(box.textContent), btn = box.querySelector('[data-iss-retry]');
        if (btn) btn.click(); await new Promise(r => setTimeout(r, 600));
        return { n1, err, btn: !!btn, n2: n }; });
      rec('일일 #774: 특이사항 읽기 실패 = 1번만(자동 반복 없음) · 오류 줄 + [다시 불러오기] → 누르면 1번 더', fl.n1 === 1 && fl.err && fl.btn && fl.n2 === 2, JSON.stringify(fl)); }
    const bad = A.log.concat(B.log).filter(l => /pageerror|dialog/.test(l));
    rec('일일: 화면 오류 · 확인창 없음', !bad.length, bad.slice(0, 3).join(' | ') || '0');
    await A.c.close(); await B.c.close(); }

  // ---- 월 정산 ----
  { const B = await mk('month.html', '?grade=detail', true);
    const M = '2026-11', T = D.totals[M];
    await B.pg.selectOption('#amtMon', M); await B.pg.waitForTimeout(200);
    const wn = n => Math.round(n).toLocaleString('ko-KR') + '원';
    const amt = {}; for (const k of ['all', 'main', 'annex']) { await B.pg.click(`.seg button[data-b="${k}"]`); await B.pg.waitForTimeout(100); amt[k] = await B.pg.evaluate(() => { const n = s => +(String(s).replace('−', '-').match(/-?[\d,]+/) || ['0'])[0].replace(/,/g, ''), rows = [...document.querySelectorAll('#amtD tbody tr[data-row]')].reduce((a, r) => a + n(r.children[1].textContent), 0), dm = document.getElementById('dmLine').textContent; return { tot: n(document.getElementById('amtTot').textContent.replace('월 합계', '')), rows, foot: n(document.querySelector('#amtD tfoot td').textContent), night: n((/이 달 밤\) ([\d,]+)원/.exec(dm) || [])[1]) }; }); }
    await B.pg.click('.seg button[data-b="all"]'); await B.pg.waitForTimeout(100);   // 결정 442: 파일을 올려도 고른 동이 그대로라 큰 숫자 비교는 [전체]로
    const vis = await B.pg.evaluate(() => !document.getElementById('amtCard').hidden);
    rec('월: 맨 위 「예약표 금액」 — 월 합계 = 날짜 줄 합 = 맨 아래 합계(결정 496), 하루씩 나눈 합계 = 계산 묶음(본관 · 신관도)', vis && ['all', 'main', 'annex'].every((k, i) => amt[k].tot === amt[k].rows && amt[k].tot === amt[k].foot && amt[k].night === Math.round(T[i])) && amt.all.tot === amt.main.tot + amt.annex.tot, `${JSON.stringify(amt)} (기대 ${T.map(wn).join(' / ')})`);
    // 2026-12-21 대표 지시("세로 표로 진행"): 일자별 = 날짜 줄(30일) + 월 합계 줄, 날짜를 누르면 그날 일일 정산 · 플랫폼별 월 합계 표
    const head = await B.pg.evaluate(() => ({ rows: document.querySelectorAll('#amtD tbody tr').length, foot: document.querySelector('#amtD tfoot').textContent.slice(0, 20), link: (document.querySelector('#amtD tbody a') || {}).getAttribute ? document.querySelector('#amtD tbody a').getAttribute('href') : '', pl: document.querySelectorAll('#probs > li.pl-r:not(.pl-t)').length }));
    rec('월: 「예약표 금액 · 일자별」 = 날짜 세로 줄(30일) · 월 합계 줄 · 날짜 → 일일 정산 · 아래 플랫폼별 월 합계 표', head.rows === 30 && /월 합계/.test(head.foot) && /index\.html\?d=2026-11-01/.test(head.link) && head.pl > 0, JSON.stringify(head));
    const dm = await B.pg.evaluate(() => { const e = document.getElementById('dmLine'); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ') : ''; });
    rec('월 462 · 496: 「월 합계(금액이 적힌 날짜) − 하루씩 나눈 합계」 한 줄 · 달을 걸친 밤으로 풀이', /월 합계\(금액이 적힌 날짜, 일일 정산과 같음\) [\d,]+원 − 하루씩 나눈 합계\(이 달 밤\) [\d,]+원 = /.test(dm) && /다음 달로 넘어간 밤 \d+건/.test(dm) && !/설명 안 됨/.test(dm), dm.slice(0, 200));
    const A = await mk('month.html', '?grade=detail', false);
    await A.pg.evaluate(async fs2 => { await window.__settleMonthTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files([D.sheet].concat(D.plats)));
    await A.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
    await A.pg.selectOption('#monSel', M).catch(() => {}); await A.pg.waitForTimeout(500);
    const want = await big(A.pg);
    await B.pg.evaluate(async fs2 => { await window.__settleMonthTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
    await B.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
    await B.pg.selectOption('#monSel', M).catch(() => {}); await B.pg.waitForTimeout(500);
    const got = await big(B.pg);
    rec('월: 플랫폼 파일만 올려도 결과 — 예약표 + 플랫폼 파일 방식과 큰 숫자 · 판정 · 확인할 예약 수가 같음(' + M + ')', got.s === want.s && got.p === want.p && got.d === want.d && got.v === want.v && got.n === want.n && /^예약표 .*기준/.test(got.per),
      `${got.s} / ${got.p} / ${got.d} · ${got.n}건 (파일 방식 ${want.s} / ${want.p} / ${want.d} · ${want.n}건)`);
    const xm = await B.pg.evaluate(() => { const num = t => { const m = String(t).match(/([+−-]?)([\d,]+)원/); return m ? (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2].replace(/,/g, '') : 0; };
      const out = []; document.querySelectorAll('#probs > li.pl-r:not(.pl-t)').forEach(r => { const d = r.querySelector('.pd .x'); if (!d) return; const n = r.nextElementSibling, ok = !!n && n.classList.contains('pl-xp');
        out.push({ ch: r.dataset.ch, diff: num(d.textContent), first: ok, sum: ok ? n.querySelector('span').textContent.split('=')[1].split(' + ').reduce((s, x) => s + num(x), 0) : null, txt: ok ? n.querySelector('span').textContent.slice(0, 90) : '' }); }); return out; });
    rec('월 C: 차이 있는 플랫폼 줄 아래 차이 풀이 · 합 = 그 줄 차이', xm.every(x => x.first && x.sum === x.diff), JSON.stringify(xm).slice(0, 400));
    const fk = await fakeShown(B.pg);
    rec('월: 화면에 가짜 예약번호 · 대신 메모 기호 없음', !fk.length, fk.join(',') || '없음');
    // 2026-12-22 특이사항 되읽기(월): 월에서 적은 것 + 일일에서 적은 것(다시 입력 없음)이 「날짜별 특이사항」 · 일자별 표 · 그 줄 아래에
    if (got.n > 0) {
      await B.pg.evaluate(() => { const b = document.querySelector('#probs [data-tga][aria-expanded=false]'); if (b) b.click(); });   // PR 2: 플랫폼 줄은 처음에 접혀 있음
      await B.pg.click('#probs button[data-issue]'); await B.pg.fill('#probs form textarea', '월 정산 시험 특이사항'); await B.pg.click('#probs form button[type=submit]'); await B.pg.waitForTimeout(400);
      await B.pg.evaluate(M => { const k = 'opsSettleLocal:v1', d = JSON.parse(localStorage.getItem(k)); d.issues.push({ id: 'iDaily', kind: 'daily', occurred_on: M + '-03', period: M, room: '101', res_last4: '0001', cause: '일일 시험 특이사항', created_at: new Date().toISOString(), created_by: 'local', status: '미처리', version: 1 }); localStorage.setItem(k, JSON.stringify(d)); }, M);
      await B.pg.reload(); await B.pg.waitForTimeout(1200); await B.pg.selectOption('#amtMon', M); await B.pg.waitForTimeout(600);
      const im = await B.pg.evaluate(() => ({ box: document.getElementById('issMon').hidden ? '' : document.getElementById('issMon').textContent.replace(/\s+/g, ' '), n: [...document.querySelectorAll('#amtD .is-n')].map(a => a.textContent) }));
      rec('특이사항 되읽기(월): 다시 열어도 「○월 특이사항 2건 · 미처리 2건」 = 월에서 적은 것(월 정산에서 적음) + 일일에서 적은 것 · 일자별 표 그 날짜에 「특이 n」', /월 특이사항 2건 · 미처리 2건/.test(im.box) && /월 정산 시험 특이사항/.test(im.box) && /일일 시험 특이사항/.test(im.box) && /월 정산에서 적음/.test(im.box) && im.n.length >= 1, JSON.stringify(im).slice(0, 300));
      await B.pg.evaluate(async fs2 => { await window.__settleMonthTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files(D.plats));
      await B.pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {}); await B.pg.selectOption('#monSel', M).catch(() => {}); await B.pg.waitForTimeout(500);
      const il = await B.pg.evaluate(() => { const li = [...document.querySelectorAll('#probs li.pl-sub')].find(x => x.querySelector('.is-line')); return li ? { t: li.querySelector('.is-line').textContent.replace(/\s+/g, ' '), b: li.querySelector('button[data-issue]').textContent } : null; });
      rec('특이사항 되읽기(월): 파일을 다시 올리면 그 예약 줄 아래 「적음」 · [특이사항 더 적기]', !!il && /월 정산 시험 특이사항/.test(il.t) && /더 적기/.test(il.b), JSON.stringify(il));
      // #774 검토: 두 줄 양식을 열고 하나만 저장해도 다른 줄에 적던 글 · 펼친 근거가 남음 / 읽기 실패 = 1번만(자동 반복 없음) + [다시 불러오기]
    { const two = await B.pg.evaluate(async () => {
        const bs = [...document.querySelectorAll('#probs button[data-issue]')]; if (bs.length < 2) return { skip: bs.length };
        bs[0].click(); bs[1].click();
        const li1 = bs[1].closest('li'); li1.querySelector('form textarea').value = '두 번째 줄 적던 글'; const d = li1.querySelector('details'); if (d) d.open = true;
        const i1 = li1.dataset.i;
        bs[0].closest('li').querySelector('form textarea').value = '첫 줄 저장';
        bs[0].closest('li').querySelector('form button[type=submit]').click();
        await new Promise(r => setTimeout(r, 600));
        const li = document.querySelector(`#probs li[data-i="${i1}"]`);
        return { txt: li && li.querySelector('form textarea') ? li.querySelector('form textarea').value : '', open: !!(li && li.querySelector('details') && li.querySelector('details').open), saved: !!document.querySelector('#probs .is-line') };
      });
      rec('월 #774: 한 줄 저장 뒤에도 다른 줄에 열어 둔 양식 · 적던 글 · 펼친 근거가 남음', two.txt === '두 번째 줄 적던 글' && two.open && two.saved, JSON.stringify(two)); }
      { const fl = await B.pg.evaluate(async () => { const S = await SettleStore.ready(); let n = 0; S.api.listIssues = async () => { n++; throw new Error('망 끊김(시험)'); };
          const sel = document.getElementById('amtMon'), other = [...sel.options].map(o => o.value).find(v => v !== sel.value && v !== '2026-11'); if (!other) return { skip: true };
          sel.value = other; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 1500));
          const n1 = n, box = document.getElementById('issMon'), err = !box.hidden && /불러오지 못했습니다/.test(box.textContent), btn = box.querySelector('[data-iss-retry]');
          if (btn) btn.click(); await new Promise(r => setTimeout(r, 600));
          sel.value = '2026-11'; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 300));
          return { n1, err, btn: !!btn, n2: n }; });
        rec('월 #774: 특이사항 읽기 실패 = 1번만(자동 반복 없음) · 오류 줄 + [다시 불러오기] → 누르면 1번 더', fl.n1 === 1 && fl.err && fl.btn && fl.n2 === 2, JSON.stringify(fl)); }
    } else rec('특이사항 되읽기(월)(확인할 예약이 없어 건너뜀)', false, '가짜 자료에 확인할 예약 1건 이상이 있어야 함');
    await B.pg.setViewportSize({ width: 375, height: 800 }); await B.pg.waitForTimeout(300);
    const m = await B.pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, pf: getComputedStyle(document.querySelector('#amtD td.pf')).display, rows: document.querySelectorAll('#amtD tbody tr').length }));
    rec('월 휴대폰 폭(375): 「예약표 금액」 날짜 세로표 · 가로로 밀리지 않음', m.sw <= m.cw && m.pf === 'none' && m.rows > 0, JSON.stringify(m));
    await B.pg.screenshot({ path: path.join(W, 'shots', 'settle-sync-month-375.png'), fullPage: true }).catch(() => {});
    const bad = A.log.concat(B.log).filter(l => /pageerror|dialog/.test(l));
    rec('월: 화면 오류 · 확인창 없음', !bad.length, bad.slice(0, 3).join(' | ') || '0');
    await A.c.close(); await B.c.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
