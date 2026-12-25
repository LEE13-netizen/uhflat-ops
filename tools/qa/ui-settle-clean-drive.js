// 「청소 정산」 = 구글 청소표(자동, DB 규칙 0102) 기준 화면. 지어낸 자료만 쓴다
//   청소표가 기본 · OPS 완료 기록은 비교로만 · 「청소표 파일 없음」을 크게 · 정산 탭과 다른 칸 · 준비완료 0원(455) · 드라이브 확인 멈춤 · 규칙 적용 전 = 예전 화면 · 읽기 실패 = 예전 화면 + 알림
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
    return { n, v: T('avVerdict'), tiles: T('avTiles'), k: T('srcMainK'), src: T('srcLine'), msg: T('loadMsg'), day: T('dayTables'), cmp: T('opsCmp'), needs: T('needs'), body: document.body.innerText, big: [...document.querySelectorAll('.nofile')].map(x => x.textContent + '|' + getComputedStyle(x).fontSize),
      cnt: B && B.days[D] ? [B.days[D].main.counts.A['청소'], B.days[D].main.counts.D['재실'], B.days[D].annex.counts['Family Suite']['청소']] : null, amt: M && M.main.amount + M.annex.amount, days: M && M.main.days,
      vers: [...new Set(runs.map(r => r.engine_ver))], st: [...new Set(runs.map(r => r.status))], nruns: runs.length, bad: document.querySelectorAll('td.bad').length, chk: document.getElementById('chkCard').hidden, note: document.getElementById('opsNote').hidden, months: document.querySelectorAll('#monPick option').length };
  }, [edit, !!thisMonth]);
  const ok = await run('');
  rec('① 기본 = 구글 청소표: 날마다 다 차고 정상 완료(OPS 완료 기록은 1실뿐이어도)', ok.k === '구글 청소표(자동)' && new RegExp(`읽은 날 ${ok.n}일 / ${ok.n}일`).test(ok.src) && /정상 완료/.test(ok.v) && String(ok.cnt) === '10,1,8' && ok.days === ok.n, JSON.stringify([ok.k, ok.src, ok.v, ok.cnt, ok.needs]));
  rec('① 그날 자료 = 청소표 마지막 수정 시각 · OPS 완료 기록은 비교로만', /구글 청소표 · 마지막 수정 \d+\/\d+ 18:30/.test(ok.day) && /청소표 19건 · OPS 1건 · 신관 OPS 기록 없음 · 다른 칸 2개\(금액은 청소표 기준\)/.test(ok.cmp), ok.cmp + ' / ' + ok.day.slice(0, 160));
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
  rec('⑬ 완료 칸 글로 뺀 방(518): 확인 필요에 호수 · 글, 정산 탭과 다른 칸에 까닭, 다른 글은 호수 · 글로', /1201호[^]*완료 칸 「청소취소」/.test(r.needs) && /정산 탭 10 · 완료 칸 글 때문에 뺌 1실/.test(r.day) && /완료 대신 다른 글 2실[^호]*호수 보기1202호 확인 · 1203호 그 밖의 글/.test(r.day) && r.amt < ok.amt && !/정상 완료/.test(r.v), JSON.stringify([r.v, r.needs, r.day.slice(-900)]));
  r = await run("R.rows.forEach(x => { if (x.date === D && x.bld === 'main') x.payload.list[0][2] = '새종류'; });");
  rec('⑨ 모르는 종류가 와도 말없이 빼지 않고 확인 필요', /세지 못함/.test(r.needs) && !/정상 완료/.test(r.v), r.needs);
  rec('지난 달 고르기: 9월까지 거슬러 볼 수 있게 6달', r.months === 6, r.months);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); window.__cr = S.api.cleanRead; S.api.cleanRead = () => Promise.reject(new Error('읽기 실패')); });
  r = await run('');
  rec('⑧ 청소표 자료 읽기 실패: 알리고 예전 화면으로, 결과는 저장하지 않음', /구글 청소표 자료를 읽지 못해/.test(r.msg) && r.k === 'OPS 청소 완료 기록' && !r.nruns, r.msg);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.cleanRead = window.__cr; }); await run('cut(D);');
  for (const w of [375, 1440]) { await pg.setViewportSize({ width: w, height: 850 }); const z = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); rec(`${w}px: 가로로 밀리지 않음`, z[0] <= z[1], z.join('/')); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/drive-' + w + '.png', fullPage: true }); }
  rec('화면 오류 없음', !log.length, log.join(' | ') || '0');
  await b.close(); console.log(R.every(x => x) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
