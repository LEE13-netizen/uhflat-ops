// 「청소 정산」 = 구글 청소표(자동, DB 규칙 0102) 기준 화면. 지어낸 자료만 쓴다
//   청소표가 기본 · OPS 완료 기록은 비교로만 · 「청소표 파일 없음」을 크게 · 정산 탭과 다른 칸 · 준비완료 0원(455) · 드라이브 확인 멈춤 · 규칙 적용 전 = 예전 화면 · 읽기 실패 = 예전 화면 + 알림
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note).slice(0, 700)}`); };
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 560, height: 900 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  const pg = await ctx.newPage(), log = []; pg.on('pageerror', e => log.push(e.message));
  await pg.goto(BASE + 'settle/clean.html?grade=detail'); await pg.waitForFunction(() => window.__settleCleanLoad);
  // 지난달: 날마다 본관 12실(객실청소 10 · 재실 인정 1 · 재실 제외 1) + 준비완료 1, 신관 8실. OPS 완료 기록은 10일에 본관 1실만
  const run = (edit, thisMonth) => pg.evaluate(async ([src, thisMonth]) => {
    localStorage.clear();localStorage.setItem('opsFrameUi:theme','day');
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

  const T=async()=>console.log((await pg.evaluate(()=>document.querySelector('#dayCard').innerText)).replace(/\n+/g,' / ').slice(0,1500));
  await run("R.rows.forEach(r=>{if(r.payload.tab)delete r.payload.tab[D]});");await pg.evaluate(()=>document.documentElement.dataset.theme='light');await pg.waitForTimeout(400);await T();await (await pg.$('#dayCard')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/day1.png'});

  await pg.evaluate(()=>[...document.querySelectorAll('#dayCard button')].find(x=>/배달 없음/.test(x.textContent)).click());await pg.waitForTimeout(400);await (await pg.$('#dayCard')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/day2.png'});
  await run("R.rows.forEach(r=>{if(r.payload.tab&&r.bld==='main')r.payload.tab[D]={'A|청소':9,'D|재실':1}});");await pg.evaluate(()=>document.documentElement.dataset.theme='light');await pg.waitForTimeout(400);
  await pg.evaluate(()=>[...document.querySelectorAll('#dayCard button')].find(x=>/본관 .*건 복사/.test(x.textContent)).click());await pg.waitForTimeout(500);await T();await (await pg.$('#dayCard')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/day3.png'});
  await b.close()})();