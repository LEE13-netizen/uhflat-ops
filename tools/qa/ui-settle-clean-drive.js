// 「청소 정산」 = 구글 청소표(자동, DB 규칙 0102) 기준 화면. 지어낸 자료만 쓴다
//   청소표가 기본 · OPS 완료 기록은 비교로만 · 「청소표 파일 없음」을 크게 · 정산 탭과 다른 칸 · 준비완료 0원(455) · 드라이브 확인 멈춤 · 규칙 적용 전 = 예전 화면 · 읽기 실패 = 예전 화면 + 알림
require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   // 621: 시험 자료가 2026년 11 · 12월이라 해가 바뀌면 실패하던 것(1월 1일 00:10으로 돌려 찾음)
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note).slice(0, 700)}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForFunction(() => window.__settleCleanLoad);
  // 지난달: 날마다 본관 12실(객실청소 10 · 재실 인정 1 · 재실 제외 1) + 준비완료 1, 신관 8실. OPS 완료 기록은 10일에 본관 1실만
  const run = (edit, thisMonth) => pg.evaluate(async ([src, thisMonth]) => {
    localStorage.clear();
    const t = new Date(Date.now() + 9 * 3600e3), today = t.toISOString().slice(0, 10); if (!thisMonth) { t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() - 1); }
    const ym = t.toISOString().slice(0, 7), n = thisMonth ? +today.slice(8) : new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), rows = [], ds = [];
    for (let i = 1; i <= n; i++) {
      const d = ym + '-' + String(i).padStart(2, '0'), M = [], A = []; ds.push(d);
      for (let k = 0; k < 10; k++) M.push([String(1201 + k), 'A', '청소', 1, '', 0, 1, 0, 13 + k]);
      M.push(['1301', 'D', '재실', 1, '', 0, 1, 0, 23], ['1302', 'D', '재실', 0, 'time', 0, 0, 0, 24]);
      for (let k = 0; k < 8; k++) A.push([String(101 + k), 'FS', '청소', 1, '', 0, 1, 0, 13 + k]);
      const P = (list, iss, tab) => ({ v: 2, rows: list.length + iss.length, dcol: false, dsum: 0, dm: 0, list, iss, tab });
      rows.push({ date: d, bld: 'main', payload: P(M, [['ready', '1401', 25]], { [d]: { 'A|청소': 10, 'D|재실': 1 } }), src_modified: d + 'T09:30:00Z', code: null }, { date: d, bld: 'annex', payload: P(A, [], { [d]: { 'FS|청소': 8 } }), src_modified: d + 'T09:30:00Z', code: null });
    }
    rows.forEach(r => { r.payload.tab = Object.fromEntries(ds.map(d => [d, r.bld === 'main' ? { 'A|청소': 10, 'D|재실': 1 } : { 'FS|청소': 8 }])); });
    const D = ds[Math.min(9, n - 1)], svc = { [D + '__main-1201']: { date: D, roomId: 'main-1201', done: { at: 1, by: '시험', uid: 'u', role: 'HK', kind: '객실청소', rtype: 'A' } } };
    let R = { list: { days: ds.slice(), dup: [], checked_at: new Date().toISOString() }, rows };
    const cut = d => { R.rows = R.rows.filter(r => r.date !== d); R.list.days = R.list.days.filter(x => x !== d); };
    R = new Function('R', 'D', 'cut', 'svc', src + '; return R;')(R, D, cut, svc);
    localStorage.setItem('opsSettleLocal:v1:cfg', JSON.stringify({ clean_prices: { hist: [{ from: ym.slice(0, 5) + '01-01', prices: OPS.Settle.clean.DEFAULT_PRICES }] } }));
    localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(svc)); localStorage.setItem('opsFrame:v1:property', JSON.stringify({ main: { rooms: { 'main-1201': { b: 'main', no: '1201', type: 'A' } } } }));
    if (R) localStorage.setItem('opsSettleLocal:cleanDrive', JSON.stringify({ [ym]: R }));
    await window.__settleCleanLoad(ym);
    const sel = document.getElementById('daySel'); sel.value = D; sel.dispatchEvent(new Event('change'));
    const T = id => ((document.getElementById(id) || {}).textContent || '').replace(/\s+/g, ' ').trim(), B = window.__settleCleanSheet(), M = B && SettleClean.month(B, ym);
    const runs = (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}')).runs || [];
    return { n, v: T('avVerdict'), dv: T('dayVerdict'), rd: T('dayRead'), tiles: T('avTiles'), k: T('srcMainK'), src: T('srcLine'), msg: T('loadMsg'), day: T('dayTables'), cmp: T('opsCmp'), needs: T('needs'), body: document.body.innerText, big: [...document.querySelectorAll('.nofile')].map(x => x.textContent + '|' + getComputedStyle(x).fontSize),
      cnt: B && B.days[D] ? [B.days[D].main.counts.A['청소'], B.days[D].main.counts.D['재실'], B.days[D].annex.counts['Family Suite']['청소']] : null, amt: M && M.main.amount + M.annex.amount, days: M && M.main.days,
      vers: [...new Set(runs.map(r => r.engine_ver))], st: [...new Set(runs.map(r => r.status))], nruns: runs.length, bad: document.querySelectorAll('td.bad').length, chk: document.getElementById('chkCard').hidden, note: document.getElementById('opsNote').hidden, months: document.querySelectorAll('#monPick option').length };
  }, [edit, !!thisMonth]);
  const ok = await run('');
  rec('① 기본 = 구글 청소표: 날마다 다 차고 정상 완료(OPS 완료 기록은 1실뿐이어도)', ok.k === '구글 청소표(자동)' && new RegExp(`읽은 날 ${ok.n}일 / ${ok.n}일`).test(ok.src) && /정상 완료/.test(ok.v) && String(ok.cnt) === '10,1,8' && ok.days === ok.n, JSON.stringify([ok.k, ok.src, ok.v, ok.cnt, ok.needs]));
  rec('① 그날 자료 = 청소표 마지막 수정 시각 · OPS 완료 기록은 비교로만', /이날 청소표 수정 \d+\/\d+ 18:30/.test(ok.rd) && /정산 탭과 모두 같음/.test(ok.dv) && /청소표 19건 · OPS 1건 · 신관 OPS 기록 없음 · 다른 칸 2개\(금액은 청소표 기준\)/.test(ok.cmp), ok.cmp + ' / ' + ok.day.slice(0, 160));
  rec('① 준비완료는 정비X 「청구 없음」이고 확인 필요가 아님 · 저장 판 = +sheet', !/1401/.test(ok.needs) && ok.vers.length === 1 && /\+sheet$/.test(ok.vers[0]) && String(ok.st) === '정상 완료' && ok.nruns === ok.n, JSON.stringify([ok.vers, ok.st, ok.nruns]));
  rec('① 시트 금액 검산 카드 · OPS 안내 줄은 숨김', ok.chk && ok.note, [ok.chk, ok.note]);
  let r = await run('cut(D);');
  rec('② 청소표 파일 없는 날: 크게 · 맨 위에도 날짜 · 그날 금액 없음 · 정상 완료 아님', r.big.length === 2 && r.big.every(x => /^청소표 파일 없음\|20px$/.test(x)) && /청소표 파일 없음 1일: \d+\/10/.test(r.src) && !/정상 완료/.test(r.v) && r.days === r.n - 1 && r.amt < ok.amt, JSON.stringify([r.big, r.src, r.v]));
  r = await run("R.rows.forEach(x => { if (x.bld === 'main') x.payload.tab[D] = { 'A|청소': 9, 'D|재실': 1 }; });");
  rec('③ 정산 탭과 다른 칸을 화면에 표시(금액은 방별로 센 값 그대로)', /다른 칸 1개/.test(r.v) && r.bad >= 1 && r.amt === ok.amt, JSON.stringify([r.v, r.bad]));
  r = await run("R.rows = R.rows.filter(x => x.date !== D);");
  rec('④ 파일은 있는데 아직 안 읽은 날은 「파일 없음」과 다르게', r.big.length === 2 && r.big.every(x => /아직 읽지 않음/.test(x)) && !/청소표 파일 없음/.test(r.src), JSON.stringify(r.big));
  r = await run("R.list.dup = [D]; R.rows.forEach(x => { if (x.date === D && x.bld === 'annex') x.code = 'shrink'; });");
  rec('⑤ 같은 이름 2개 · 갑자기 줄어든 표: 옛 자료로 보이되 확인 필요', /같은 이름의 청소표 파일이 2개/.test(r.needs) && /절반 아래로 줄어/.test(r.needs) && r.amt === ok.amt && !/정상 완료/.test(r.v), r.needs);
  r = await run("R.list.checked_at = new Date(Date.now() - 40 * 3600e3).toISOString();", true);
  rec('⑥ 이번 달 드라이브 확인이 36시간 넘게 없으면 멈춤 표시', /드라이브 확인이 멈춤/.test(r.src), r.src);
  r = await run('return null;');
  rec('⑦ 규칙 적용 전(자료 없음): 예전 OPS 완료 기록 화면 그대로', r.k === 'OPS 청소 완료 기록' && /OPS 청소 완료 기록\(자동\)/.test(r.src) && !r.cmp && r.cnt === null && !r.note, JSON.stringify([r.k, r.src]));
  r = await run("R.rows.forEach(x => { if (x.bld === 'main') x.payload.tab[D] = { 'A|청소': 10, 'D|재실': 5 }; else x.payload.tab[D] = { 'FS|청소': 8, '배달': 2, extra: 1 }; });");
  rec('⑩ 배달 = 정산 탭(본관 D 재실에 합친 4 · 신관 2) · 출처를 밝힘 · 「안 들어간 줄」 알림', /정산 탭에서 계산한 배달\(추정\) 4회 = 정산 탭 D 재실 5 − 방별 1/.test(r.day) && !/다른 칸도 다름/.test(r.day) && /정산 탭 배달 줄 2회/.test(r.day) && /계산에 안 들어간 줄/.test(r.needs) && r.amt > ok.amt && r.bad === 0, JSON.stringify([r.needs, r.amt - ok.amt, r.bad]));
  r = await run("R.rows.forEach(x => { if (x.bld === 'main') x.payload.tab[D] = { 'A|청소': 9, 'D|재실': 5 }; });");
  rec('⑩ 같은 날 다른 구분도 다르면 추정 옆에 알림', /\(추정\) 4회[^·]*· 이 날은 다른 칸도 다름/.test(r.day), r.bad);
  r = await run("R.rows.forEach(x => { if (x.bld === 'main') x.payload.tab[D] = { 'A|청소': 10 }; });");
  rec('⑩ 정산 탭 D 재실이 방별보다 적은 날: 배달 0으로 덮지 않고 ◆ 다름', /◆ 다름 — 배달을 셀 수 없음\(정산 탭 D 재실 0 · 방별 1\)/.test(r.day) && /배달 수 다름/.test(r.needs) && r.bad >= 1 && !/정상 완료/.test(r.v), r.needs);
  r = await run("R.rows.forEach(x => { delete x.payload.tab[D]; });");
  rec('⑩ 정산 탭도 더티룸 표시도 없는 날: 0으로 정하지 않고 「배달 안 적힘」', (r.needs.match(/배달 안 적힘/g) || []).length >= 2 && !/정상 완료/.test(r.v), r.needs);
  r = await run("R.rows.forEach(x => { x.payload.v = 1; x.payload.tab[D] = x.bld === 'main' ? { 'A|청소': 20, 'D|재실': 9 } : { 'FS|청소': 16, '배달': 4 }; });");
  rec('⑪ 옛 판 자료(탭 두 배일 수 있음): 배달 「다시 읽는 중」 · ◆ 없음 · 정상 완료 아님', /다시 읽는 중/.test(r.day) && /배달 다시 읽는 중/.test(r.needs) && !r.bad && !/◆|\(추정\)/.test(r.day) && !/정상 완료/.test(r.v), JSON.stringify([r.v, r.bad, r.needs, r.day.slice(0, 300)]));
  r = await run("R.rows.forEach(x => { x.payload.tab = {}; x.payload.odd = [D]; });");
  rec('⑪ 어느 표인지 모르는 탭: 「탭 모양 확인」으로 남김', /탭 모양 확인/.test(r.needs) && !r.bad && !/정상 완료/.test(r.v), r.needs);
  rec('⑫ 다 적힌 날: 「완료 안 적힘」 · 「완료인데 뺀 방」 줄 없음', !/완료 안 적힘|완료인데 뺀 방/.test(ok.day), '');
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') { const L = x.payload.list; L[0][6] = 0; L[1][6] = 0; L[11][4] = 'neg'; L[11][6] = 1; } });");
  rec('⑫ 완료 글자 없이 센 방 · 완료인데 뺀 방을 호수 · 까닭과 함께 보임 — 금액 · 판정은 그대로', /완료 안 적힘 2실[^호]*호수 보기1201호 · 1202호/.test(r.day) && /완료인데 뺀 방 1실[^호]*호수 보기1302호 청소 안 함 표현/.test(r.day) && r.amt === ok.amt && r.v === ok.v && r.needs === ok.needs, JSON.stringify([r.v, r.needs, r.day.slice(-900)]));
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') { const L = x.payload.list; L[0][3] = 0; L[0][4] = 'canc'; L[0][6] = 9; x.payload.iss.push(['canc', '1201', 13]); L[1][6] = 2; L[2][6] = 9; } });");
  rec('⑬ 완료 칸 글로 뺀 방(518): 확인 필요에 호수 · 글, 정산 탭과 다른 칸에 까닭, 다른 글은 호수 · 글로', /1201호[^]*완료 칸 「청소취소」/.test(r.needs) && /A 청소: 여기 9 · 정산 탭 10 · 완료 칸 글로 뺀 방 1실\(1201호\)/.test(r.day) && /완료 대신 다른 글 2실[^호]*호수 보기1202호 확인 · 1203호 그 밖의 글/.test(r.day) && r.amt < ok.amt && !/정상 완료/.test(r.v), JSON.stringify([r.v, r.needs, r.day.slice(-900)]));
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') x.payload.list[0][2] = '새종류'; });");
  rec('⑨ 모르는 종류가 와도 말없이 빼지 않고 확인 필요', /세지 못함/.test(r.needs) && !/정상 완료/.test(r.v), r.needs);
  // ⑰ 대표 결정 525("확인 전엔 빼기"): 완료 칸이 빈칸인 재실은 빼고 확인 필요 + [인정] 1번
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') x.payload.list[10][6] = 0; });");
  rec('⑰ 완료 빈칸인 재실: 금액에서 빠지고 확인 필요에 호수 · 구분 · 다른 칸 옆에도', r.amt < ok.amt && /본관 완료 칸 빈칸 1실/.test(r.needs) && /완료 칸에 「완료」를 적으세요/.test(r.needs) && /1301호 D 재실 인정/.test(r.needs) && /\[인정\]은 이 기기에서만/.test(r.needs) && /정산 탭 1 · 완료 안 적혀 뺀 방 1실\(1301호\)/.test(r.day) && !/정상 완료/.test(r.v), JSON.stringify([r.v, r.needs]));
  if (process.env.SHOT) await (await pg.$('#dayCard')).screenshot({ path: process.env.SHOT + '/blank-pc.png' });
  await pg.click('#needs [data-ovr]'); await pg.waitForTimeout(150); const z17 = await pg.evaluate(() => ({ needs: document.getElementById('needs').textContent, v: document.getElementById('avVerdict').textContent, open: document.getElementById('revWrap').open, vers: [...new Set(((JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}')).runs || []).map(x => x.engine_ver))].join() }));
  rec('⑰ [인정] 1번: 목록에서 빠지고 「이 기기에서 바꾼 값」으로 밝힘 · 저장 실행 판 이름이 새것', !/완료 칸 빈칸/.test(z17.needs) && /바꾼 값 1건/.test(z17.v) && !z17.open && /blank-20261226\+sheet/.test(z17.vers), JSON.stringify(z17)); await pg.evaluate(() => { window.__settleCleanBook().ovr = {}; }); await run('');
  // ⑭ 복사(2026-12-26 · 대표 결정 533: 「그날 상세」 한 곳): 누름 1번 · 날짜 옮기기 · 여러 날 = 열 · 빈 날은 막음 · 복사한 뒤 바뀜 · 배달 확인 전
  const DC = () => pg.evaluate(() => { const t = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim(); return { day: document.getElementById('daySel').value, opt: document.getElementById('daySel').selectedOptions[0].dataset.mk, sel: document.getElementById('daySel').selectedOptions[0].textContent, v: t('dayVerdict'), main: (document.querySelector('.dyb') || {}).innerText.replace(/\s+/g, ' ').trim(), annex: (document.querySelectorAll('.dyb')[1] || {}).innerText.replace(/\s+/g, ' ').trim(), msg: t('dcMsg'), list: t('dcList'), sum: t('dcSum'), copy: window.__lastCopy, h: [...document.querySelectorAll('#dayCard .bh button, #dayCard .dask button, #dayCard .dask input, .dnav button, .dnav select, #dcMany[open] button, #dcMany[open] select, #dcMany[open] input')].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().height)) }; });
  const goTo = async d => { await pg.selectOption('#daySel', d); await pg.waitForTimeout(100); }, open = () => pg.evaluate(() => { document.getElementById('dcMany').open = true; });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const ODD = "R.rows.forEach(x => { if (x.bld === 'main' && +x.date.slice(8) % 2) x.payload.list = x.payload.list.slice(1); });"; await run(ODD);
  const last = await pg.evaluate(() => [...document.getElementById('daySel').options].pop().value), md = d => +d.slice(5, 7) + '/' + +d.slice(8), back = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };
  await goTo(last); let q = await DC(); rec('⑭ 위쪽 「날짜별 복사」 카드 없음 · 「그날 상세」가 판정 바로 아래 · 단추와 칸 44px · 여러 날은 접힘', !(await pg.$('#dcCard')) && await pg.evaluate(() => document.getElementById('avRes').nextElementSibling.id === 'dayCard' && !document.getElementById('dcMany').open) && Math.min(...q.h) >= 44 && /^본관 ?1[01] ?건/.test(q.main), JSON.stringify([q.main.slice(0, 60), q.h]));
  await pg.click('#dayPrev'); const p1 = await DC(); await pg.click('#dayNext'); const p2 = await DC(); rec('⑭ ‹ › 로 하루씩', p1.day === back(last, 1) && p2.day === last, [p1.day, p2.day]);
  await pg.evaluate(() => { window.__notes0 = ((JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}')).notes || []).length; });
  await pg.click('[data-copy="main"]'); await pg.waitForTimeout(200); q = await DC();
  const one = await pg.evaluate(async d => ({ exp: OPS.Settle.clean.pasteColumn('main', SettleClean.dayCounts(window.__settleCleanBook(), d, 'main'), 0), clip: await navigator.clipboard.readText(), ls: localStorage.getItem('settleCleanCopied:v1'), notes: JSON.parse(localStorage.getItem('opsSettleLocal:v1')).notes.slice(window.__notes0) }), last);
  rec('⑭ 누름 1번 = 엔진 pasteColumn 글 그대로 · 붙일 칸 안내 · 기록은 날짜 · 동 · 시각 · 짧은 지문만', q.copy === one.exp && one.clip === one.exp && one.exp.split('\n').length === 16 && q.main.includes(`✓ 본관 ${md(last)} 복사함 — 정산 탭 ${md(last)} 열 「A(청소)」 칸에 붙여 넣으세요`) && /본관만 복사함/.test(q.opt) && Object.keys(JSON.parse(one.ls)).join() === last + '|main' && Object.keys(Object.values(JSON.parse(one.ls))[0]).join() === 'at,h' && one.notes.length === 1 && one.notes[0].p.kind === 'clean-day', JSON.stringify([q.main, one.ls, one.notes]));
  await pg.click('[data-copy="annex"]'); await pg.waitForTimeout(150); q = await DC(); rec('⑭ 신관 = 13줄 · 첫 칸 이름 · 날짜 목록에 「복사함」 · 본관 안내도 남음', q.copy.split('\n').length === 13 && /「Family Suite\(청소\)」/.test(q.annex) && / · 복사함$/.test(q.opt) && /✓ 본관/.test(q.main), q.annex.slice(0, 120));
  await pg.evaluate(ym => window.__settleCleanLoad(ym), last.slice(0, 7)); await goTo(back(last, 1)); await goTo(last); q = await DC(); rec('⑭ 다시 열어도 「복사함」 + 시각', /✓ 본관 .*복사함 \d+\/\d+ \d\d:\d\d/.test(q.main), q.main.slice(0, 90));
  await goTo(back(last, 1)); const lb = await pg.evaluate(d => document.querySelector(`#daySel option[value="${d}"]`).textContent, last); await goTo(last); q = await DC(); rec('⑭ 날짜 칸은 날짜만(휴대폰에서 안 잘림) · 복사 표시는 목록을 펼쳤을 때', /^\d+\/\d+ \(.\)$/.test(q.sel) && / · 복사함$/.test(lb), [q.sel, lb]);
  await pg.fill('[data-dv="main"]', '3'); await pg.dispatchEvent('[data-dv="main"]', 'change'); await pg.waitForTimeout(150); q = await DC(); rec('⑭ 숫자가 바뀌면 「복사한 뒤 바뀜」(바뀐 동만) · 날짜 목록과 여러 날 줄에도', /복사한 뒤 바뀜/.test(q.main) && !/바뀜/.test(q.annex) && /복사한 뒤 바뀜/.test(q.opt) && q.sum.includes(`복사한 뒤 바뀐 날 1일(${md(last)})`), JSON.stringify([q.main.slice(0, 90), q.opt, q.sum]));
  await pg.fill('[data-dv="main"]', ''); await pg.dispatchEvent('[data-dv="main"]', 'change'); await run(ODD); await open();
  await pg.selectOption('#dcFrom', back(last, 2)); await pg.selectOption('#dcTo', last); await pg.click('[data-dmulti="main"]'); await pg.waitForTimeout(150); await pg.click('#dcMany [data-askyes]'); await pg.waitForTimeout(150); q = await DC();
  const ex = await pg.evaluate(ds => ds.map(d => OPS.Settle.clean.pasteColumn('main', SettleClean.dayCounts(window.__settleCleanBook(), d, 'main'), 0).split('\n')), [2, 1, 0].map(n => back(last, n)));
  rec('⑭ 여러 날 = 날짜 순 열 3칸 × 16줄, 칸마다 하루 복사와 같음', q.copy === ex[0].map((_, i) => ex.map(c => c[i]).join('\t')).join('\n') && new Set(ex.map(String)).size > 1 && q.msg.includes(`${md(back(last, 2))}~${md(last)} 복사함`), JSON.stringify([q.copy.slice(0, 40), q.msg]));
  await pg.selectOption('#dcFrom', last); await pg.selectOption('#dcTo', back(last, 2)); rec('⑭ 첫 날짜가 더 뒤면 복사 단추 꺼짐', await pg.isDisabled('[data-dmulti="main"]'), '');
  await pg.selectOption('#dcFrom', back(last, 2)); await pg.selectOption('#dcTo', last); await run('cut(R.list.days[R.list.days.length - 2]);'); await pg.evaluate(() => { window.__lastCopy = ''; }); await pg.click('[data-dmulti="main"]'); await pg.waitForTimeout(100); q = await DC();
  rec('⑭ 여러 날에 자료 없는 날이 끼면 복사하지 않고 그 날짜를 알림(0으로 안 채움) · 누르면 그날로', q.list.includes(`본관 복사할 수 없는 날${md(back(last, 1))} 청소표 파일 없음`) && !q.copy && q.msg.includes(md(back(last, 1)) + ' 자료 없음'), JSON.stringify([q.list, q.msg]));
  await pg.click(`[data-goday="${back(last, 1)}"]`); await pg.waitForTimeout(100); q = await DC(); rec('⑭ 자료 없는 날: 복사 단추 없음 · 판정에 「자료 없음」', q.day === back(last, 1) && !(await pg.$('[data-copy]')) && /본관 · 신관 자료 없음/.test(q.v), q.v);
  await run("R.rows.forEach(x => { x.payload.v = 1; });"); q = await DC(); rec('⑭ 배달을 다시 읽는 중인 날은 「배달 확인 전」 — 복사 막음', /본관 배달 확인 전/.test(q.main) && await pg.isDisabled('[data-copy="main"]'), q.main.slice(0, 60));
  // ⑮ 되먹임 막기: 정산 탭이 빈 날은 배달을 넣어야(없으면 0) 복사가 켜진다
  await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad);
  const E14 = "const E14 = R.list.days.slice(-14); R.rows.forEach(x => { if (x.bld === 'main') E14.forEach(d => delete x.payload.tab[d]); });"; await run(E14); await goTo(last); q = await DC();
  const ask = await pg.evaluate(() => ({ off: document.querySelector('[data-copy="main"]').disabled, ph: document.querySelector('[data-ask="main"] input').placeholder, val: document.querySelector('[data-ask="main"] input').value, on: document.querySelector('[data-ask="main"]').classList.contains('on'), n: document.querySelectorAll('[data-dv="main"]').length, an: !document.querySelector('[data-ask="annex"]') && !document.querySelector('[data-copy="annex"]').disabled }));
  rec('⑮ 막힌 까닭과 할 일이 단추 바로 아래: 빈칸은 「?」(0으로 보이지 않음) · 배달 칸은 하나 · 신관은 그대로', ask.off && ask.ph === '?' && ask.val === '' && ask.on && ask.n === 1 && ask.an && /배달 횟수를 넣으면 복사가 켜집니다\. 없던 날은 0/.test(q.main) && /배달 없음\(0\)/.test(q.main) && /본관 배달 횟수 넣기/.test(q.v), JSON.stringify([ask, q.v]));
  await pg.click('[data-dv0="main"]'); await pg.waitForTimeout(100); let z15 = await pg.evaluate(() => [document.querySelector('[data-copy="main"]').disabled, document.activeElement.dataset.copy, document.querySelector('[data-ask="main"] input').value].join()); q = await DC();
  rec('⑮ [배달 없음(0)] 1번 = 바로 켜짐 · 판정도 「복사할 수 있음」', z15 === 'false,main,0' && /복사할 수 있음 — 본관 정산 탭이 아직 빈칸/.test(q.v), z15 + ' ' + q.v);
  await pg.click('[data-copy="main"]'); await pg.waitForTimeout(150); q = await DC(); rec('⑮ 복사하면 판정이 다음 할 일(붙이기)로', /복사함 — 정산 탭에 붙이면/.test(q.v), q.v);
  await goTo(back(last, 1)); await pg.evaluate(() => scrollTo(0, 0)); await pg.click('[data-dv="main"]'); await pg.keyboard.type('2'); const live = await pg.isDisabled('[data-copy="main"]'); await pg.click('[data-copy="main"]'); await pg.waitForTimeout(200); q = await DC(); rec('⑮ 넣는 즉시 켜지고, 바로 [복사]를 눌러도 빗나가지 않음(위에 알림 줄이 생겨도)', !live && q.copy.split('\n')[14] === '3', JSON.stringify(q.main.slice(0, 90)));
  await pg.evaluate(ym => { window.__settleCleanBook().delivery = {}; localStorage.removeItem('opsSettleCleanOps:v1'); }); await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad); await run(E14); await open();
  const st = await pg.evaluate(() => ({ an: document.querySelectorAll('[data-dcdv="annex"]').length, inp: document.querySelectorAll('[data-dcdv="main"]').length, from: document.getElementById('dcFrom').value, to: document.getElementById('dcTo').value })); q = await DC();
  rec('⑮ 여러 날: 본관 14일 빈칸이면 그 14일이 골라지고 배달 칸 14개', st.an === 0 && st.inp === 14 && st.from === back(last, 13) && st.to === last && Math.min(...q.h) >= 44, JSON.stringify([st, q.h]));
  await pg.evaluate(() => { window.__lastCopy = ''; }); await pg.click('[data-dmulti="main"]'); await pg.waitForTimeout(100); q = await DC(); rec('⑮ 배달 안 적힌 날이 섞이면 복사하지 않고 날짜를 알림', !q.copy && q.msg.includes(md(last)) && /배달 안 적힘 — 아래 칸에 배달 횟수를 넣으세요\(없으면 0\)/.test(q.msg), q.msg);
  await pg.click('[data-dcdv="main"]'); for (let i = 0; i < 14; i++) { await pg.keyboard.type(i === 12 ? '3' : '0'); await pg.keyboard.press('Enter'); }
  await pg.click('[data-dmulti="main"]'); await pg.waitForTimeout(200); q = await DC(); const L15 = q.copy.split('\n').map(x => x.split('\t'));
  rec('⑮ 14번 넣고(Enter로 다음 칸) 한 번에 복사: 14열 × 16줄 · 배달 3은 그날 D 재실에 더해짐', L15.length === 16 && L15.every(x => x.length === 14) && L15[14][12] === '4' && L15[14][13] === '1' && /복사함/.test(q.msg), JSON.stringify([L15[14], q.msg]));
  // 붙인 탭을 OPS가 다시 읽어도 같은 배달 · 같은 건수(되먹임 없음)
  const lp = await pg.evaluate(async ([txt, ym]) => { const k = 'opsSettleLocal:cleanDrive', S = JSON.parse(localStorage.getItem(k)), R = S[ym], T = OPS.Settle.clean.BLDG.main.types, K = ['청소', '전체', '재실'], ds = R.list.days.slice(-14), col = {}; txt.split('\n').forEach((l, i) => l.split('\t').forEach((v, c) => { if (v && i < 15) (col[ds[c]] = col[ds[c]] || {})[T[Math.floor(i / 3)] + '|' + K[i % 3]] = +v; }));
    const B0 = window.__settleCleanBook(), c0 = ds.map(d => SettleClean.copyCount(B0, d, 'main')); Object.keys(B0.delivery).forEach(d => delete B0.delivery[d]);
    R.rows.forEach(x => { if (x.bld === 'main') Object.assign(x.payload.tab, col); }); localStorage.setItem(k, JSON.stringify(S)); await window.__settleCleanLoad(ym); const B = window.__settleCleanBook(); return { c0: c0.join(), c1: ds.map(d => SettleClean.copyCount(B, d, 'main')).join(), dv: ds.map(d => SettleClean.delivery(B, d, 'main')).join(), st: ds.map(d => SettleClean.tabState(B, d, 'main').k).join() }; }, [q.copy, last.slice(0, 7)]);
  rec('⑮ 붙인 정산 탭을 다시 읽으면 배달 · 건수가 그대로(직접 입력 없이도) · 「같음」', lp.c0 === lp.c1 && lp.dv === '0,0,0,0,0,0,0,0,0,0,0,0,3,0' && /^same(,same)*$/.test(lp.st), JSON.stringify(lp));
  await run("R.rows.forEach(x => { if (x.bld === 'annex') delete x.payload.tab[R.list.days[R.list.days.length - 1]]; });"); await goTo(last); rec('⑮ 신관도 정산 탭이 빈 날은 배달을 넣어야 복사', await pg.isDisabled('[data-copy="annex"]') && !(await pg.isDisabled('[data-copy="main"]')), '');
  await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad);
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') { x.payload.list = x.payload.list.concat(x.payload.list.slice(0, 10).map(y => [String(+y[0] + 200)].concat(y.slice(1)))); x.payload.list.forEach(y => { y[6] = 0; }); } });");
  rec('⑰ 완료를 통째로 안 적은 날: 방마다 단추 대신 한 줄, 그 재실은 빠짐', /완료 안 적은 표/.test(r.needs) && /는 완료를 적지 않은 표 — 재실 · 전체 1실 뺌/.test(r.needs) && !/인정/.test(r.needs) && r.cnt[1] === 0, JSON.stringify([r.needs, r.cnt])); await run('');
  // ⑱ 525 뒤: 빈칸을 세던 때 이미 복사한 날은 「복사한 뒤 바뀜」, [인정]하면 다시 「복사함」
  await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad); await run(''); await goTo(last); await pg.click('[data-copy="main"]'); await pg.waitForTimeout(150); const a18 = await DC(), k18 = await pg.evaluate(() => localStorage.getItem('settleCleanCopied:v1'));
  await run(`R.rows.forEach(x => { if (x.date === '${last}' && x.bld === 'main') x.payload.list[10][6] = 0; });`); await pg.evaluate(k => localStorage.setItem('settleCleanCopied:v1', k), k18); await goTo(last); const b18 = await DC();
  const n18 = await pg.evaluate(d => SettleClean.copyText(window.__settleCleanBook(), 'main', d, d).text.split('\n')[14], last);
  await pg.click('#needs [data-ovr]'); await pg.waitForTimeout(150); const c18 = await DC();
  rec('⑱ 이미 복사한 날이 525로 바뀌면 「복사한 뒤 바뀜」 · 복사 글에서 그 방이 빠짐 · [인정]하면 되돌아옴 · 판정 「아직 확인할 방 1실」', !/바뀜/.test(a18.main) && /복사한 뒤 바뀜/.test(b18.main) && !/바뀜/.test(b18.annex) && n18 === '' && !/바뀜/.test(c18.main) && /정산 탭과 1칸 다름 · 아직 확인할 방 1실/.test(b18.v), JSON.stringify([a18.main.slice(0, 80), b18.main.slice(0, 80), b18.v, n18, c18.main.slice(0, 80)]));
  await pg.evaluate(() => { window.__settleCleanBook().ovr = {}; }); await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad); await run('');
  // ⑲ 정산 탭 최종 숫자는 협의로 정해짐(2026-12-28): 이미 적힌 날은 한 번 묻고, 다음 할 일은 빈 날만, 다른 칸은 빨강이 아님, 협의용 표
  { const D2 = back(last, 1), ed = `R.rows.forEach(x => { if (x.bld === 'main') { x.payload.tab['${D2}']['A|청소'] = 12; x.payload.tab['${back(last, 2)}']['A|청소'] = 9; } }); R.rows.forEach(x => { if (x.date === '${D2}' && x.bld === 'main') { x.payload.list[0][3] = 0; x.payload.list[0][4] = 'time'; } });`;
    await run(ed); await goTo(D2); await pg.evaluate(() => { window.__lastCopy = ''; }); await pg.click('[data-copy="main"]'); await pg.waitForTimeout(150);
    let a = await pg.evaluate(() => ({ t: (document.getElementById('cpAsk') || {}).textContent || '', c: window.__lastCopy, f: document.activeElement.hasAttribute('data-askno'), h: Math.min(...[...document.querySelectorAll('#cpAsk .btn')].map(x => x.offsetHeight)), n: document.querySelectorAll('#cpAsk').length })); rec('⑲ 정산 탭에 다른 숫자가 이미 있는 날: 바로 복사하지 않고 한 번 물음', /이미 적힌 숫자가 있습니다 — 붙이면 1칸이 바뀝니다/.test(a.t) && !a.c && a.f && a.h >= 44 && a.n === 1, JSON.stringify(a));
    await pg.click('[data-askno]'); await pg.waitForTimeout(80); a = await pg.evaluate(() => [!!document.getElementById('cpAsk'), window.__lastCopy, document.activeElement.dataset.copy].join()); rec('⑲ [그대로 두기] = 복사 안 함', a === 'false,,main', a);
    await pg.click('[data-copy="main"]'); await pg.click('[data-askyes]'); await pg.waitForTimeout(200); q = await DC(); rec('⑲ [그래도 복사] = 예전과 같은 복사 글', q.copy.split('\n').length === 16 && /복사함/.test(q.main) && !(await pg.$('#cpAsk')), q.main.slice(0, 90));
    await goTo(last); await pg.evaluate(() => { window.__lastCopy = ''; }); await pg.click('[data-copy="main"]'); await pg.waitForTimeout(150); q = await DC(); rec('⑲ 탭과 같은 날은 묻지 않음', !!q.copy && !(await pg.$('#cpAsk')), '');
    await pg.evaluate(() => { document.getElementById('dcMany').open = true; window.__lastCopy = ''; }); await pg.selectOption('#dcFrom', back(last, 2)); await pg.selectOption('#dcTo', last); await pg.click('[data-dmulti="main"]'); await pg.waitForTimeout(150); a = await pg.evaluate(() => [document.querySelector('#dcMany #cpAsk').textContent, window.__lastCopy]); rec('⑲ 여러 날도 한 번 — 다른 날짜를 알림', /이미 적힌 숫자와 다른 날 2일/.test(a[0]) && a[0].includes(md(D2)) && !a[1], a[0]);
    await pg.click('#dcMany [data-askyes]'); await pg.waitForTimeout(200); q = await DC(); rec('⑲ 여러 날 [그래도 복사]', /복사함/.test(q.msg) && q.copy.split('\t').length > 16, q.msg);
    await goTo(D2); const c = await pg.evaluate(() => { const g = e => getComputedStyle(e).color, td = document.querySelector('#dayTables td.bad'), p = document.createElement('p'); p.style.color = 'var(--c-danger)'; document.body.append(p); const red = g(p); p.remove(); return { red, td: g(td), why: g(document.querySelector('tr.why td')), kind: document.querySelector('#dayVerdict .av-verdict').className, top: document.querySelector('#avVerdict .av-verdict').className, v: document.getElementById('dayVerdict').textContent, tv: document.getElementById('avVerdict').textContent, st: document.getElementById('steps').textContent }; });
    rec('⑲ 탭과 다른 칸은 빨강이 아니고 「협의로」라고 밝힘 · 「맞음」 없음', c.td !== c.red && c.why !== c.red && /wait/.test(c.kind) && /wait/.test(c.top) && /협의로 정해집니다/.test(c.v) && /협의로 달라질 수 있음/.test(c.tv) && !/맞음/.test(c.v), JSON.stringify(c));
    rec('⑲ 다음 할 일 ③: 빈 날이 없으면 복사하라고 하지 않음', /③ 정산 탭이 빈 날 없음 ✓/.test(c.st), c.st);
    const ng = await pg.evaluate(() => { document.getElementById('ngWrap').open = true; return { s: document.getElementById('ngSum').textContent, r: [...document.querySelectorAll('#ngBody tbody tr')].map(t => [...t.cells].map(x => x.textContent.trim()).join('|')), h: Math.min(...[...document.querySelectorAll('#ngCsv,#ngPrint')].map(x => x.offsetHeight)), w: document.documentElement.scrollWidth <= innerWidth }; });
    rec('⑲ 협의용 표: 날짜 · 종류 · 탭 · OPS · 차이 · 까닭 · 호수, 어느 쪽이 맞다고 적지 않음', /본관 2 · 신관 0/.test(ng.s) && ng.r.length === 2 && new RegExp('^' + md(back(last, 2)) + '\\|.*청소\\|9\\|10\\|-1\\|OPS가 센 방이 더 많음\\|1201 ').test(ng.r[0]) && new RegExp('^' + md(D2) + '\\|.*청소\\|12\\|9\\|\\+3\\|완료인데 요청 시간이 없어 뺀 방\\|1201$').test(ng.r[1]) && !/맞|틀/.test(ng.r.join()) && ng.h >= 44 && ng.w, JSON.stringify(ng));
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#ngCsv')]), tx = require('fs').readFileSync(await dl.path(), 'utf8'); rec('⑲ 협의용 표 CSV = 화면과 같은 줄(금액 · 이름 없음)', /동,날짜,종류,정산 탭,OPS/.test(tx.replace(/"/g, '')) && tx.trim().split(/\r?\n/).filter(x => /본관/.test(x) && /1201/.test(x)).length === 2 && !/원|시험/.test(tx), tx.slice(0, 200));
    const pr = await pg.evaluate(() => { window.print = () => { window.__pr = document.body.classList.contains('prsheet') + '|' + document.getElementById('printSheet').textContent; }; document.getElementById('ngPrint').click(); return window.__pr; }); rec('⑲ 협의용 표 인쇄: 다른 칸이 있는 동만 한 장', /^true\|청소 정산 협의용 표/.test(pr) && /본관 2칸/.test(pr) && !/신관/.test(pr), pr.slice(0, 120));
    await run(`R.rows.forEach(x => { delete x.payload.tab['${last}']; });`); const s3 = await pg.textContent('#steps'); rec('⑲ 다음 할 일 ③: 정산 탭이 빈 날만 가리킴(누르면 그날)', /③ 정산 탭이 빈 날 1일 복사하기/.test(s3) && !!(await pg.$(`#steps [data-goday="${last}"]`)), s3); }
  await pg.evaluate(() => localStorage.removeItem('settleCleanCopied:v1')); await pg.reload(); await pg.waitForFunction(() => window.__settleCleanLoad); await run('');
  // ⑯ 배달 정산 켜기 · 끄기(2026-12-26 대표 "신관 배달 정산끄기 눌러도 무반응"): 결과는 누른 자리에, 단가 판은 그대로
  const cfg = () => pg.evaluate(() => JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg'))), setCfg = f => pg.evaluate(src => { const c = JSON.parse(localStorage.getItem('opsSettleLocal:v1:cfg')); new Function('c', src)(c); localStorage.setItem('opsSettleLocal:v1:cfg', JSON.stringify(c)); }, f);
  const dv = async b => { await pg.click(`[data-dvon^="${b}:"]`); await pg.waitForFunction(b => { const x = document.querySelector(`[data-dvmsg="${b}"]`); return x && !/저장 중/.test(x.textContent); }, b); return pg.evaluate(b => ({ m: document.querySelector(`[data-dvmsg="${b}"]`).textContent, near: !!document.querySelector(`[data-dvmsg="${b}"]`).closest('td').querySelector('[data-dvon]'), btn: document.querySelector(`[data-dvon^="${b}:"]`).textContent, off: document.querySelector(`[data-dvon^="${b}:"]`).disabled, needs: document.getElementById('needs').textContent }), b); };
  await run("R.rows.forEach(x => { delete x.payload.tab[D]; });"); await setCfg("const h = c.clean_prices.hist[0]; c.clean_prices.hist = ['2025-01-01', '2025-06-01', h.from].map((from, i) => { const p = JSON.parse(JSON.stringify(h.prices)); p.main.A['청소'] = 100 + i; return { from, prices: p, by: '시험', at: i }; }); c.clean_vendor = '가짜업체';"); await pg.evaluate(() => window.__settleCleanLoad());
  const c0 = await cfg(), n0 = await pg.textContent('#needs'); let t = await dv('annex'); const c1 = await cfg();
  rec('⑯ 신관 끄기: 꺼짐이 저장되고 누른 자리에 「✓ 껐습니다 — 모든 날짜에 적용」 · 단추는 「켜기」로', c1.clean_prices.delivOn.annex === false && c1.clean_prices.delivOn.main === true && /^✓ 신관 배달 정산을 껐습니다 — 모든 날짜에 적용$/.test(t.m) && t.near && /켜기\(모든 날짜\)/.test(t.btn) && !t.off, JSON.stringify([c1.clean_prices.delivOn, t.m, t.btn]));
  rec('⑯ 단가 3판 · 업체 이름은 저장 앞뒤가 똑같음', JSON.stringify(c1.clean_prices.hist) === JSON.stringify(c0.clean_prices.hist) && c1.clean_vendor === '가짜업체' && c1.clean_prices.hist.length === 3, '판 ' + c1.clean_prices.hist.length);
  const pc = await pg.evaluate(() => { const B = window.__settleCleanBook(), d = document.getElementById('daySel').value; return OPS.Settle.clean.pasteColumn('annex', SettleClean.dayCounts(B, d, 'annex'), SettleClean.delivery(B, d, 'annex')).split('\n'); });
  rec('⑯ 끈 뒤 신관 「배달 안 적힘」이 사라지고(본관은 남음) 복사의 배달 줄은 빈칸', (n0.match(/배달 안 적힘/g) || []).length > (t.needs.match(/배달 안 적힘/g) || []).length && /배달 안 적힘/.test(t.needs) && pc.length === 13 && pc[12] === '', JSON.stringify([n0.length, t.needs]));
  const cp6 = await pg.evaluate(() => { const d = document.getElementById('daySel').value, q = b => document.querySelector(`[data-copy="${b}"][data-day="${d}"]`), i = b => !!document.querySelector(`[data-ask="${b}"]`); return { an: !!q('annex') && !q('annex').disabled, anIn: i('annex'), mn: !!q('main') && !q('main').disabled, mnIn: i('main') }; });
  rec('⑯ 신관 배달을 끄면 복사도 바로 켜지고 배달 칸이 없음(본관은 배달을 넣어야)', cp6.an && !cp6.anIn && !cp6.mn && cp6.mnIn, JSON.stringify(cp6));
  t = await dv('annex'); let c2 = await cfg(); rec('⑯ 다시 켜기 · 본관도 켜고 끔', c2.clean_prices.delivOn.annex === true && /켰습니다/.test(t.m) && /끄기/.test(t.btn), t.m); await dv('main'); c2 = await cfg(); const m0 = c2.clean_prices.delivOn.main; await dv('main'); c2 = await cfg(); rec('⑯ 본관', m0 === false && c2.clean_prices.delivOn.main === true && JSON.stringify(c2.clean_prices.hist) === JSON.stringify(c0.clean_prices.hist), '');
  await setCfg("c.clean_prices.hist.push({ from: '2026-02-01', prices: c.clean_prices.hist[0].prices, by: '다른 사람', at: 9 });"); await dv('annex'); c2 = await cfg(); rec('⑯ 화면을 연 뒤 다른 사람이 넣은 단가 판도 남음', c2.clean_prices.hist.length === 4, '판 ' + c2.clean_prices.hist.length);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); window.__cc = S.api.cleanCfg; S.api.cleanCfg = () => Promise.resolve({ prices: null, vendor: '' }); }); t = await dv('annex'); const c3 = await cfg();
  rec('⑯ 저장된 단가가 비어 보이면 덮어쓰지 않고 누른 자리에 실패를 알림', JSON.stringify(c3) === JSON.stringify(c2) && /^! 저장하지 못했습니다 — 저장된 단가를 읽지 못했습니다/.test(t.m) && !t.off, t.m);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.cleanCfg = () => Promise.reject(new Error('연결 끊김')); }); t = await dv('annex'); rec('⑯ 단가 읽기가 실패해도 그대로', JSON.stringify(await cfg()) === JSON.stringify(c2) && /! 저장하지 못했습니다 — 연결 끊김/.test(t.m), t.m);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.cleanCfg = window.__cc; }); await pg.evaluate(() => window.__settleCleanLoad());
  await pg.evaluate(() => { document.querySelectorAll('details').forEach(x => { x.open = true; }); }); await pg.fill('#priceFrom', '2026-03-01'); await pg.click('#priceSave'); await pg.waitForTimeout(400); c2 = await cfg(); rec('⑯ 새 단가 저장도 지난 판을 모두 남기고, 끈 배달 설정을 지킴', c2.clean_prices.hist.length === 5 && c2.clean_prices.hist.map(h => h.from).join() === c2.clean_prices.hist.map(h => h.from).sort().join() && c2.clean_prices.delivOn.annex === false, JSON.stringify([c2.clean_prices.hist.map(h => h.from), c2.clean_prices.delivOn]));
  await pg.goto(BASE + 'settle/clean.html?grade=result'); await pg.waitForFunction(() => window.__settleCleanLoad); await run(''); rec('⑯ 단가를 고칠 수 없는 사람에게는 켜기 · 끄기 단추가 없음', !(await pg.$('[data-dvon]')) && await pg.isHidden('#priceAct'), ''); await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForFunction(() => window.__settleCleanLoad); await run('');
  rec('지난 달 고르기: 9월까지 거슬러 볼 수 있게 6달', r.months === 6, r.months);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); window.__cr = S.api.cleanRead; S.api.cleanRead = () => Promise.reject(new Error('읽기 실패')); });
  r = await run('');
  rec('⑧ 청소표 자료 읽기 실패: 알리고 예전 화면으로, 결과는 저장하지 않음', /구글 청소표 자료를 읽지 못해/.test(r.msg) && r.k === 'OPS 청소 완료 기록' && !r.nruns, r.msg);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.cleanRead = window.__cr; }); await run('cut(D);');
  for (const w of [375, 1440]) { await pg.setViewportSize({ width: w, height: 850 }); const z = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); rec(`${w}px: 가로로 밀리지 않음`, z[0] <= z[1], z.join('/')); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/drive-' + w + '.png', fullPage: true }); }
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
