// 성함이 다른 연박 = "확인 필요" · 현황판 칸 글자 정리 시험 (2026-12-04, 테스트 데이터 · 12/2)
// 운영에서 본 상황(한 객실의 앞 예약과 뒤 예약이 "연장"으로 이어져 있는데 예약자 성함·예약번호가 다름)을 가짜 예약표로 다시 만든다.
//   ① 확인 필요 → 정비 목록·키핑 할 일에 없음 → 프론트 "실제 퇴실 / 연박 맞음" 한 번 누름 → 예약표를 다시 올려도 유지 → 바꾸기 · 방치 알림(11시)
//   ② 칸 글자(2026-12-10 객실 판 ①): 손님 상태(투숙 중 · 퇴실 · 공실) + 꼬리표(오늘 입실 · 확인 필요) + 입실 가능 점, 요청 시간 · 청소 유형은 판에 없음, 읽어 주는 글은 전체 문장, 360px · 좁은 칸 넘침
// 시험 파일의 이름·예약번호는 모두 지어낸 값(KIM ALPHA … · 41000000NN)이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음'); process.exit(0); }
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', D1 = '2026-12-03', URL = 'http://127.0.0.1:8765/local.html';
// ---- 가짜 예약표(본관 시트 하나): 4행 날짜 · D열 호수 · 숙박 칸 = 금액 + 코멘트(채널 줄 · 이름 · 예약 번호 · 연장) · 여러 밤은 병합
const D0 = '2026-11-20', N = 30, C0 = 10;
const serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
function book(rooms, cells) {
  const ws = {}, merges = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' });
  for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  const row = {}; rooms.forEach((no, i) => { row[no] = 5 + i; set(5 + i, 3, { t: 's', v: no }); });
  cells.forEach(([no, d, n, cm]) => { const r = row[no], c = C0 + serial(d) - serial(D0); const x = { t: 'n', v: 100000 }; if (cm) x.c = [{ a: 'test', t: cm }]; set(r, c, x); if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } }); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + rooms.length, c: C0 + N } }); ws['!merges'] = merges;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
const cm = (nm, no, ext) => `부킹닷컴 - 시험\n${nm}\n예약 번호\n${no}${ext ? '\n연장' : ''}`;
const FILE = { name: '예약표_연박확인_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: book(['1215', '1216', '1217', '1218', '1219', '1220', '1221', '1222'], [
  ['1215', '2026-11-28', 4, cm('KIM ALPHA', '4100000001')], ['1215', D, 3, cm('LEE BRAVO', '4100000002', 1)],          // 연장 칸인데 성함·예약번호 다름 → 확인 필요
  ['1216', '2026-11-29', 3, cm('PARK CHARLIE', '4100000003')], ['1216', D, 2, cm('CHOI DELTA', '4100000004', 1)],     // 〃 (두 번째)
  ['1217', '2026-11-29', 3, cm('JUNG ECHO', '4100000005')], ['1217', D, 3, cm('JUNG ECHO', '4100000006', 1)],         // 진짜 연장(성함 같음) → 재실
  ['1218', '2026-12-01', 5, cm('KANG FOXTROT', '4100000007')],                                                         // 재실 1일째(일반 청소)
  ['1219', '2026-11-29', 3, cm('YOON GOLF', '4100000008')],                                                            // 퇴실
  ['1220', '2026-11-29', 3, cm('LIM HOTEL', '4100000009')], ['1220', D, 2, cm('HAN INDIA', '4100000010')],             // 퇴실→입실(이어지지 않은 두 칸)
  ['1221', D, 3, cm('SHIN JULIET', '4100000011')],                                                                     // 입실
  ['1222', '2026-11-30', 6, cm('OH KILO', '4100000012')],                                                              // 재실 2일째 = 전체 청소
]) };
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 240)}`); };
const until = async (page, read, ok, ms = 6000) => { const t0 = Date.now(); for (;;) { const v = await read(page); if (ok(v) || Date.now() - t0 > ms) return v; await page.waitForTimeout(60); } };
(async () => {
  const b = await chromium.launch();
  const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  await ctx.addInitScript(init, seed);
  const errs = []; let p;
  const open = async (role, hhmm, c = ctx) => {
    if (p) await p.close(); p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T${hhmm}:00+09:00`) });
    await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click();
    await p.waitForTimeout(600);
  };
  const tab = async t => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(450); };
  const doc = (date = D) => p.evaluate(d => (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'))[d] || {}, date);
  // 2026-12-10 객실 판 ①: t = 손님 상태 글자 + 꼬리표("투숙 중" · "퇴실" · "공실 오늘 입실" · "투숙 중 확인 필요"), dot = 공실 칸 입실 가능 점, k = 청소 유형(판에서는 없어야 함)
  const tile = no => p.evaluate(n => { const e = document.querySelector('.rt[data-room="main-' + n + '"]'); if (!e) return null; const ts = e.querySelector('.ts'), w = ts.querySelector('.bsw'), g = ts.querySelector('.bst'), d = ts.querySelector('.bsd'), kd = ts.querySelector('.kd');
    return { t: [w ? w.textContent : '', g ? g.textContent : ''].filter(Boolean).join(' '), k: kd ? kd.textContent : '', dot: d ? (d.classList.contains('ok') ? 'ok' : 'no') : '', a: e.getAttribute('aria-label'), c: e.className, mk: (e.querySelector('.smk') || {}).textContent || '' }; }, no);
  const tileIs = (no, want) => until(p, () => tile(no), v => v && v.t === want, 4000);
  const has = id => p.evaluate(x => !!document.querySelector('#view [data-id="main-' + x + '"]'), id);
  const bar = () => p.evaluate(() => { const e = document.getElementById('openbar'); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, ' ') : ''; });
  const next = () => p.evaluate(() => { const c = document.querySelector('.nextc'); return c ? { no: (c.querySelector('.nx-no') || {}).textContent || '', t: (c.querySelector('.nx-t p') || {}).textContent || '', why: (c.querySelector('.nx-t small') || {}).textContent || '', btns: [...c.querySelectorAll('.nx-a button')].map(e => e.textContent), q: [...c.querySelectorAll('.nq-g')].map(g => [...g.classList].find(x => x.startsWith('nq-') && x !== 'nq-g') + ':' + g.querySelector('.nq-h b').textContent + ':' + [...g.querySelectorAll('.nq-no')].map(e => e.textContent).join(',')) } : null; });
  const upload = async () => { await tab('svc'); await p.setInputFiles('#rFile', [FILE]); { const g = await p.waitForSelector('#rvGo', { timeout: 2500 }).catch(() => null); if (g) await g.click(); } /* 2026-12-07 ERR-029 확인 창이 뜨면 "올리기" */ await until(p, () => doc(), v => v.src && v.src.reservation && v.src.reservation.file === FILE.name && Date.now(), 8000); await p.waitForTimeout(900); };

  // ---------- A. 09:00 프론트: 예약표 올림 → 확인 필요 ----------
  await open('fo', '09:00'); await upload();
  let d = await doc();
  rec('A1 성함·예약번호가 다른 연장 칸 = 확인 필요로 저장(연박 확정 아님)', d.rooms['main-1215'].ask === 1 && d.rooms['main-1216'].ask === 1 && d.rooms['main-1215'].stay === '연박' && !d.rooms['main-1217'].ask && !d.rooms['main-1220'].ask, ['1215', '1216', '1217', '1220'].map(n => n + ':' + d.rooms['main-' + n].stay + (d.rooms['main-' + n].ask ? '?' : '')).join(' '));
  await tab('board');
  let t15 = await tile('1215');
  rec('A2 현황판 칸 "확인 필요" · 읽어 주는 글은 전체 문장', t15 && t15.t === '투숙 중 확인 필요' && /st-ask/.test(t15.c) && /연박인지 퇴실인지 확인 필요/.test(t15.a), JSON.stringify(t15));
  const W = {}; for (const n of ['1217', '1218', '1219', '1220', '1221', '1222']) W[n] = await tile(n);
  rec('B1 칸 글자 = 손님 상태(투숙 중 · 퇴실 · 공실) + 꼬리표 · 나가고 들어올 예약 없는 방은 빗금 · 청소 유형은 판에 없음(「청소 · 재실」 표로, 2026-12-10 객실 판 ①)', W['1217'].t === '투숙 중' && W['1218'].t === '투숙 중' && W['1219'].t === '퇴실' && /bs-vac/.test(W['1219'].c) && W['1220'].t === '퇴실' && !/bs-vac/.test(W['1220'].c) && W['1221'].t === '공실 입실 대기' && W['1222'].t === '투숙 중' && Object.values(W).every(x => !x.k), Object.keys(W).map(n => n + '[' + W[n].t + (W[n].k ? '|' + W[n].k : '') + ']').join(' '));
  rec('B2 읽어 주는 글(aria-label)은 손님 상태 문장 · 청소 유형 낱말 없음 · 당일 입실 기호 ⇄는 호수 옆 그대로', /투숙 중/.test(W['1218'].a) && /투숙 중/.test(W['1222'].a) && !/재실청소|전체재실|일반 청소|전체 청소/.test(W['1218'].a + W['1222'].a) && /퇴실/.test(W['1220'].a) && W['1220'].mk === '⇄' && W['1219'].mk === '↑' && W['1221'].mk === '↓', W['1218'].a + ' / ' + W['1222'].a + ' / ' + W['1220'].a + ' ' + W['1220'].mk);
  let nx = await next();
  rec('A3 프론트 다음 할 일 맨 위 = "본관 1215" + 실제 퇴실 / 연박 맞음', nx && /1215/.test(nx.no) && nx.btns[0] === '실제 퇴실' && nx.btns[1] === '연박 맞음' && nx.q.some(x => /^nq-chk:연박 확인 필요:.*1216/.test(x)), JSON.stringify(nx));
  rec('A4 프론트 미마감 띠 "연박 확인 필요 2"', /연박 확인 필요 2/.test(await bar()), await bar());
  await tab('svc');
  rec('A5 청소·재실(정비 요청 목록)에 확정 전 객실 없음 · 다른 재실은 있음', !(await has('1215')) && !(await has('1216')) && await has('1217') && await has('1220'), `1215 ${await has('1215')} · 1216 ${await has('1216')} · 1217 ${await has('1217')} · 1220 ${await has('1220')}`);
  const snapA = await p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('opsFrame:v1:')) o[k.slice(12)] = localStorage.getItem(k); } return o; });

  // ---------- 키핑: 할 일에 없음 · 확정 단추 없음 · 억지로 눌러도 저장 안 함 ----------
  await open('hk', '09:00');
  const hkNx = await next(); await tab('svc'); const hkHas = [await has('1215'), await has('1216'), await has('1219')];   // 1219 = 퇴실(키핑 목록에 보이는 방 · 비교용)
  rec('A6 키핑 할 일 · 청소 목록에 확정 전 객실 없음', hkHas[0] === false && hkHas[1] === false && hkHas[2] === true && !(hkNx && /1215|1216/.test(hkNx.no + hkNx.q.join())), `목록 1215 ${hkHas[0]} · 1216 ${hkHas[1]} · 1219(퇴실) ${hkHas[2]} · 다음 할 일 ${hkNx ? hkNx.no || '없음' : '-'}`);
  await tab('board'); await p.locator('.rt[data-room="main-1215"]').click(); await p.waitForTimeout(400);
  const hkBox = await p.evaluate(() => { const e = document.querySelector('#dlgBody .askbox'); return e ? { t: e.innerText.replace(/\s+/g, ' '), n: e.querySelectorAll('[data-stayfix]').length } : null; });
  rec('A7 키핑 객실 상세: "연박 확인 필요" 안내만(단추 없음 · 프론트가 확정)', hkBox && hkBox.n === 0 && /프론트가 확정/.test(hkBox.t), JSON.stringify(hkBox));
  await p.evaluate(() => { const x = document.createElement('button'); x.dataset.stayfix = 'out'; x.dataset.id = 'main-1215'; document.getElementById('view').appendChild(x); x.click(); }); await p.waitForTimeout(500);
  rec('A8 키핑이 억지로 눌러도 저장 안 함', !(await doc())['fix:main-1215'] && (await tile('1215')).t === '투숙 중 확인 필요', JSON.stringify((await doc())['fix:main-1215'] || null));
  rec('C1 키핑 미마감 띠: 11시 전에는 알림 없음', !/연박 확인/.test(await bar()), await bar() || '(없음)');
  await open('mg', '09:00');
  const ctl9 = await p.evaluate(() => [...document.querySelectorAll('.ctl-is')].map(e => e.className.replace('ctl-is ', '') + ':' + e.innerText.replace(/\s+/g, ' ')).join(' | '));
  rec('C2 관리자 운영 상황판 손볼 곳: 11시 전 = 주의(노랑) "연박 확인 필요" 객실마다 한 줄', /t1:[^|]*1215[^|]*연박 확인 필요/.test(ctl9) && /t1:[^|]*1216[^|]*연박 확인 필요/.test(ctl9), ctl9 || '(없음)');

  // ---------- C. 11:05 방치 알림 ----------
  await open('mg', '11:05');
  const ctl11 = await p.evaluate(() => [...document.querySelectorAll('.ctl-is')].map(e => e.className.replace('ctl-is ', '') + ':' + e.innerText.replace(/\s+/g, ' ')).join(' | '));
  rec('C3 11시가 지나면 관리자 손볼 곳 = 빨강 "연박 확인 안 됨 · 11시 지남"', /t2:[^|]*1215[^|]*연박 확인 안 됨 · 11시 지남/.test(ctl11) && /t2:[^|]*1216[^|]*연박 확인 안 됨 · 11시 지남/.test(ctl11), ctl11 || '(없음)');
  await p.locator('.ctl-is', { hasText: '1215' }).first().click(); await p.waitForTimeout(500);
  const mgBox = await p.evaluate(() => { const e = document.querySelector('#dlgBody .askbox'); return e ? [...e.querySelectorAll('[data-stayfix]')].map(x => x.textContent).join('/') : ''; });
  rec('C4 손볼 곳을 누르면 그 객실 확정 칸이 바로 열림(관리자도 확정 가능)', mgBox === '실제 퇴실/연박 맞음', mgBox || '(없음)');
  await open('hk', '11:05');
  rec('C5 11시가 지나면 키핑 띠에도 "연박 확인 대기(프론트) 2"', /연박 확인 대기\(프론트\) 2/.test(await bar()), await bar());
  await open('fo', '11:05');
  nx = await next();
  rec('C6 11시가 지나면 프론트 할 일 · 띠 문구가 "11시 지남"으로', /퇴실 시간\(11시\)이 지났습니다/.test(nx.why) && nx.q.some(x => /연박 확인 안 됨 · 11시 지남/.test(x)) && /연박 확인 안 됨 · 11시 지남 2/.test(await bar()), nx.why.slice(0, 60) + ' / ' + await bar());

  // ---------- D. 한 번 눌러 확정 ----------
  // 누름 1번. 같은 자리에 다음 객실(1216)의 같은 단추가 올라온다 → 연달아 두 번 누르면(더블 탭) 다음 객실까지 확정될 수 있다 → 확정 직후 잠깐은 무시해야 한다
  const dbl = await p.evaluate(() => new Promise(res => { const top = () => document.querySelector('.nextc .nx-a [data-stayfix="out"]'); top().click(); const t0 = performance.now();
    const tick = () => { const e = top(); if (e && e.dataset.id === 'main-1216') { e.click(); res('hit'); } else if (performance.now() - t0 > 700) res('late'); else setTimeout(tick, 15); }; setTimeout(tick, 15); }));
  t15 = await tileIs('1215', '퇴실'); d = await doc(); let f15 = d['fix:main-1215'];
  rec('D1 "실제 퇴실" 한 번 = 그날 퇴실→입실(칸 "퇴실" + 당일 입실 기호 ⇄) · 누가·언제 기록', t15.t === '퇴실' && t15.mk === '⇄' && /퇴실/.test(t15.a) && !/st-ask/.test(t15.c) && f15 && f15.v === 'out' && f15.at > 0 && f15.role === 'FO' && d.rooms['main-1215'].stay === '연박', JSON.stringify(f15) + ' / 칸 ' + t15.t);
  const toast = await p.evaluate(() => (document.getElementById('opsToast') || {}).textContent || '');
  rec('D2 확정 안내 문구(다음 행동: 퇴실 완료)', /1215호 실제 퇴실/.test(toast) && /퇴실 완료/.test(toast), toast);
  nx = await until(p, next, v => v && /1216/.test(v.no));
  rec('D3 확정하면 다음 객실(1216)이 맨 위로', /1216/.test(nx.no), nx.no);
  if (dbl === 'hit') rec('D3-1 연달아 두 번 눌러도 다음 객실(1216)이 잘못 확정되지 않음', !(await doc())['fix:main-1216'] && (await tile('1216')).t === '투숙 중 확인 필요', JSON.stringify((await doc())['fix:main-1216'] || null) + ' · 칸 ' + (await tile('1216')).t);
  else console.log('[NOTE] D3-1 건너뜀 — 화면이 느려 두 번째 누름을 0.7초 안에 넣지 못함');
  await p.waitForTimeout(1000);
  await tab('svc'); rec('D4 확정 뒤 정비 요청 목록에 올라옴(퇴실 청소)', await has('1215') && !(await has('1216')), `1215 ${await has('1215')} · 1216 ${await has('1216')}`);
  await tab('board'); await p.locator('.rt[data-room="main-1216"]').click(); await p.waitForTimeout(400);
  const foBox = await p.evaluate(() => { const e = document.querySelector('#dlgBody .askbox'); return e ? [...e.querySelectorAll('[data-stayfix]')].map(x => x.textContent).join('/') : ''; });
  await p.locator('#dlgBody .askbox [data-stayfix="stay"]').click();   // 객실 상세에서도 확정할 수 있다
  let t16 = await tileIs('1216', '투숙 중'); d = await doc();
  rec('D5 객실 상세의 "연박 맞음" = 재실로 확정(칸 "투숙 중", 꼬리표 없음)', foBox === '실제 퇴실/연박 맞음' && t16.t === '투숙 중' && !/st-ask/.test(t16.c) && d['fix:main-1216'].v === 'stay' && d['fix:main-1215'].v === 'out', foBox + ' → ' + t16.t + ' · 1215 확정 유지 ' + d['fix:main-1215'].v);
  await tab('svc'); rec('D6 연박 맞음 뒤 재실 줄로 올라옴 · 띠에서 사라짐', await has('1216') && !/연박 확인/.test(await bar()), `1216 ${await has('1216')} · 띠 ${await bar() || '(없음)'}`);
  await open('hk', '11:10'); await tab('svc');
  rec('D7 확정 뒤 키핑 청소 목록에 1215(퇴실 청소)가 보임 · 1216은 다른 재실처럼 요청이 오면 보임', await has('1215') && (await has('1216')) === (await has('1217')), `1215 ${await has('1215')} · 1216 ${await has('1216')} · 1217(요청 없는 재실) ${await has('1217')}`);

  // ---------- E. 예약표를 다시 올려도 유지 ----------
  await open('fo', '11:20'); await upload(); d = await doc(); const d1 = await doc(D1);
  await tab('board'); t15 = await tile('1215'); t16 = await tile('1216');
  rec('E1 다시 올려도 확정 유지: 1215 퇴실 · 1216 투숙 중 · 확정 기록 그대로', t15.t === '퇴실' && t16.t === '투숙 중' && d['fix:main-1215'].v === 'out' && d['fix:main-1215'].at === f15.at && d['fix:main-1216'].v === 'stay', `${t15.t} / ${t16.t} / ${JSON.stringify(d['fix:main-1215'])}`);
  rec('E2 다시 올리면 "실제 퇴실" 칸을 끊어 읽음: 그날 퇴실→입실 · 다음 날은 새 손님 1일째(전에는 앞 손님 기준 5일째)', d.rooms['main-1215'].stay === '퇴실·입실' && d.rooms['main-1215'].cut === 1 && d1.rooms['main-1215'].day === 1 && d.rooms['main-1216'].ask === 1, `오늘 ${d.rooms['main-1215'].stay} · 내일 ${d1.rooms['main-1215'].day}일째 · 1216 저장값 ask ${d.rooms['main-1216'].ask}`);
  nx = await next(); rec('E3 다시 올린 뒤에도 "연박 확인"이 다시 뜨지 않음(1215는 이제 퇴실 방이라 "퇴실 완료 전"으로 뜬다)', nx && !/확정/.test(nx.t) && /퇴실 완료 전/.test(nx.t) && /1215/.test(nx.no) && !nx.q.some(x => /nq-chk/.test(x)) && !/연박 확인/.test(await bar()), nx ? nx.no + ' · ' + nx.t + ' · ' + nx.q.join(' ') : '(없음)');

  // ---------- F. 잘못 눌렀을 때 바꾸기 ----------
  await p.locator('.rt[data-room="main-1215"]').click(); await p.waitForTimeout(400);
  const okBox = await p.evaluate(() => (document.querySelector('#dlgBody .askbox.ok') || {}).innerText || '');
  rec('F1 객실 상세에 누가·언제 확정했는지 + 바꾸기', /실제 퇴실로 확정/.test(okBox) && /\d{2}:\d{2}/.test(okBox) && /연박 맞음으로 바꾸기/.test(okBox), okBox);
  await p.locator('#dlgBody .askbox [data-stayfix="stay"]').click(); t15 = await tileIs('1215', '투숙 중');
  rec('F2 "연박 맞음으로 바꾸기" → 투숙 중', t15.t === '투숙 중' && (await doc())['fix:main-1215'].v === 'stay', t15.t);
  await p.locator('#dlgBody .askbox [data-stayfix="out"]').click(); t15 = await tileIs('1215', '퇴실');
  rec('F3 "실제 퇴실로 바꾸기" → 퇴실', t15.t === '퇴실' && (await doc())['fix:main-1215'].v === 'out', t15.t);
  await p.locator('#dlgBody [data-svc="co"][data-id="main-1215"]').first().click(); await p.waitForTimeout(600);
  const co = await p.evaluate(() => !!(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')['2026-12-02__main-1215'] || {}).co);
  await p.evaluate(() => { const e = document.querySelector('#dlgBody .askbox [data-stayfix="stay"]'); if (e) e.click(); }); await p.waitForTimeout(500);
  const al = await p.evaluate(() => (() => { /* 결정 520: 안내는 알림 풍선 한 곳에만 — 글이 있는지가 아니라 화면 안에서 가려지지 않고 보이는지를 본다 */ const out = []; const t = document.getElementById('opsToast'), a = document.getElementById('alert'); if (t && /\bon\b/.test(t.className)) { const r = t.getBoundingClientRect(), c = getComputedStyle(t), x = r.left + r.width / 2, y = r.top + r.height / 2, pe = t.style.pointerEvents; t.style.pointerEvents = 'auto'; const h = document.elementFromPoint(x, y); t.style.pointerEvents = pe; if (r.width > 40 && r.height > 14 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && c.visibility !== 'hidden' && +c.opacity > .5 && h && t.contains(h)) out.push(t.textContent); } if (a && a.offsetParent) { const r = a.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) out.push(a.textContent); } return out.join(' '); })());
  rec('F4 퇴실 완료를 누른 뒤에는 확정을 바꾸지 못함(이유 안내)', co && (await doc())['fix:main-1215'].v === 'out' && /바꿀 수 없습니다/.test(al), `퇴실 완료 ${co} · ${al.slice(0, 60)}`);

  // ---------- B. 칸 글자: 요청 시간은 판에 없음(「청소 · 재실」 표로) · 당일 입실 방 입실 가능 ----------
  await p.evaluate(([D]) => { const k = 'opsFrame:v1:roomSvc', o = JSON.parse(localStorage.getItem(k) || '{}'), at = Date.parse(D + 'T09:30:00+09:00'), by = r => ({ at, by: 'T', uid: 'u', role: r });
    o[D + '__main-1217'] = { date: D, roomId: 'main-1217', reply: Object.assign(by('FO'), { type: 'time', window: '10:00~18:00', from: '10:00', to: '18:00', kinds: ['정비'] }) };
    o[D + '__main-1222'] = { date: D, roomId: 'main-1222', reply: Object.assign(by('FO'), { type: 'time', window: '13:00~15:00', from: '13:00', to: '15:00', kinds: ['정비'] }) };
    o[D + '__main-1220'] = { date: D, roomId: 'main-1220', co: by('FO'), hkAck: by('HK'), start: by('HK'), cleaned: by('HK'), done: by('HK') };
    localStorage.setItem(k, JSON.stringify(o)); }, [D]);
  await open('fo', '11:30'); await tab('board');
  const w17 = await tile('1217'), w22 = await tile('1222'), w20 = await tile('1220');
  rec('B3 요청 시간 · 청소 유형은 판에 없음: 시간 요청이 있는 재실 방도 칸 글자 "투숙 중"만', w17.t === '투숙 중' && !w17.k && w22.t === '투숙 중' && !w22.k && !/10:00|13:00/.test(w17.a + w22.a), w17.t + '|' + w17.k + ' / ' + w22.t + '|' + w22.k);
  rec('B4 당일 입실 방: 퇴실 처리 · 청소 끝난 뒤 "공실 · 입실 대기"(2026-12-12 검수 ⑧ 이름) + 초록 점(입실 가능) · 읽어 주는 글에 "입실 가능"', w20.t === '공실 입실 대기' && w20.dot === 'ok' && /공실 · 입실 대기 · 입실 가능/.test(w20.a), w20.t + ' / ' + w20.dot + ' / ' + w20.a);

  // ---------- 360px 휴대폰 · 좁은 칸 넘침(확정 전 자료로) ----------
  const m = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  await m.addInitScript(init, snapA);
  await open('fo', '11:05', m);
  const fit = () => p.evaluate(() => { const bad = []; document.querySelectorAll('.rt[data-room]').forEach(e => { const s = e.querySelector('.ts'); if (s && (s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > e.getBoundingClientRect().right + 1)) bad.push(e.dataset.room + ':' + s.textContent); }); return { bad, page: document.documentElement.scrollWidth - innerWidth }; });
  const mNx = await p.evaluate(() => { const c = document.querySelector('.nextc'); if (!c) return null; const bs = [...c.querySelectorAll('.nx-a button')].map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, w: Math.round(r.width), h: Math.round(r.height), in: r.left >= 0 && r.right <= innerWidth + 1 }; }); return { no: c.querySelector('.nx-no').textContent, bs }; });
  rec('M1 360px: 첫 화면 맨 위 카드에 두 단추가 화면 안 · 누르기 충분한 크기(44px 이상)', mNx && /1215/.test(mNx.no) && mNx.bs.slice(0, 2).every(x => x.in && x.h >= 44 && x.w >= 100), JSON.stringify(mNx));
  let f = await fit();
  rec('M2 360px: 현황판 칸 글자가 칸을 넘지 않음 · 가로 스크롤 없음', !f.bad.length && f.page <= 1, JSON.stringify(f));
  await p.screenshot({ path: S + '/shots/stayfix-m-board.png' });
  // 이어서 할 일(접혀 있음) → 펼치면 줄마다 두 단추
  await p.locator('.nx-q summary').click(); await p.waitForTimeout(300);
  const two = await p.evaluate(() => { const e = document.querySelector('.nq-chk .nq-two'); if (!e) return null; const r = e.getBoundingClientRect(); return { in: r.right <= innerWidth + 1 && r.left >= 0, n: e.querySelectorAll('button').length, h: Math.round(e.querySelector('button').getBoundingClientRect().height) }; });
  rec('M3 360px: 이어서 할 일 줄의 "퇴실 · 연박" 두 단추가 화면 안', two && two.in && two.n === 2 && two.h >= 40, JSON.stringify(two));
  await p.locator('.nextc .nx-a [data-stayfix="stay"]').click(); await tileIs('1215', '투숙 중');
  rec('M4 360px: 한 번 눌러 확정(연박 맞음) → 투숙 중', (await tile('1215')).t === '투숙 중' && (await doc())['fix:main-1215'].v === 'stay', (await tile('1215')).t);

  // ---------- 객실 전체(시험 자료 230여 실)로: 블록 · 층 배치도 · 건물 배치도 칸 넘침(1366px · 360px) ----------
  const big = JSON.parse(JSON.stringify(seed)), day = big.roomDays[D].rooms;
  const stayIds = Object.keys(day).filter(k => day[k].stay === '연박').sort(), askIds = stayIds.filter((k, i) => i % 9 === 0).slice(0, 12);
  askIds.forEach(k => { day[k].ask = 1; });
  // 건물 배치도는 룸 믹스가 있어야 그린다 → 시험용 룸 믹스(객실 목록 그대로: 층 × 라인)를 만든다
  const PM = big.property.main;
  big.property.mix = { file: '시험 룸 믹스', at: Date.parse(D + 'T08:00:00+09:00'), buildings: PM.buildings.map(bb => { const rs = Object.values(PM.rooms).filter(r => r.b === bb.id), ln = no => +no.slice(-2), fl = no => no.slice(0, -2);
    const lines = [...new Set(rs.map(r => ln(r.no)))].sort((a, c) => a - c).map(n => ({ n, type: 'A', dir: '', wing: '' }));
    const floors = [...new Set(rs.map(r => fl(r.no)))].sort((a, c) => +c - +a).map(f => ({ f, rooms: rs.filter(r => fl(r.no) === f).map(r => ({ no: r.no, line: ln(r.no), code: 'UH', own: 'ours' })) }));
    return { name: bb.name, lines, floors, ops: { UH: { name: '우리' } }, facilities: [] }; }) };
  const measure = () => p.evaluate(() => { const out = { n: 0, bad: [], ask: [] }, vis = e => e.getBoundingClientRect().width > 0;
    document.querySelectorAll('.rt[data-room]').forEach(e => { const s = e.querySelector('.ts'); if (!s || !vis(e)) return; out.n++; if (/st-ask/.test(e.className)) out.ask.push(s.textContent); if (s.scrollWidth > s.clientWidth + 1) out.bad.push(e.dataset.room + ':' + s.textContent); });
    document.querySelectorAll('td.sk.ours').forEach(td => { const s = td.querySelector('small'); if (!s || !vis(td)) return; out.n++; if (/확인/.test(s.textContent)) out.ask.push(s.textContent); if (s.scrollWidth > td.clientWidth + 1) out.bad.push(td.dataset.room + ':' + s.textContent); });
    document.querySelectorAll('g.pr[data-room]').forEach(g => { const t = g.querySelector('text.sy'), r = g.querySelector('rect.bg'); if (!t || !r) return; out.n++; if (/확인/.test(t.textContent)) out.ask.push(t.textContent.trim()); if (t.getBBox().width > r.getBBox().width + 1) out.bad.push(g.dataset.room + ':' + t.textContent.trim()); });
    return Object.assign(out, { page: document.documentElement.scrollWidth - innerWidth }); });
  const add = (a, x) => { a.n += x.n; a.bad.push(...x.bad); a.ask.push(...x.ask); a.page = Math.max(a.page, x.page); return a; };
  const click = async sel => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, sel); await p.waitForTimeout(350); };
  // 블록(본관 · 신관) / 층 배치도(동마다 모든 층) / 건물 배치도(동마다)
  const sweep = async mode => { await click('[data-bmode="' + mode + '"]'); const tot = { n: 0, bad: [], ask: [], page: 0 };
    const bs = mode === 'grid' ? ['main', 'annex'].map(x => '[data-rb="' + x + '"]') : ['main', 'annex'].map(x => '[data-pb="' + x + '"]');
    for (const bsel of bs) { await click(bsel);
      if (mode === 'plan') { const fs2 = await p.evaluate(() => [...document.querySelectorAll('[data-pf]')].map(e => e.dataset.pf)); for (const f of fs2) { await click('[data-pf="' + f + '"]'); add(tot, await measure()); } }
      else add(tot, await measure()); }
    return tot; };
  for (const [nm, vp] of [['1366px', { viewport: { width: 1366, height: 900 } }], ['360px', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const c2 = await b.newContext(Object.assign({ timezoneId: 'Asia/Seoul', locale: 'ko-KR' }, vp)); await c2.addInitScript(init, big);
    await open('fo', '09:00', c2); await tab('board');
    const g = await sweep('grid'), pl = await sweep('plan'), sk = await sweep('stack');
    if (nm === '360px') await p.screenshot({ path: S + '/shots/stayfix-m-stack.png' });
    rec(`N1 ${nm} 블록: 칸 글자 넘침 없음 · "확인 필요" ${askIds.length}칸`, g.n > 200 && !g.bad.length && g.ask.length === askIds.length && g.ask.every(x => /확인 필요$/.test(x)) && (nm !== '360px' || g.page <= 1), `${g.n}칸 · 넘침 ${g.bad.length} ${g.bad.slice(0, 3).join(' ')} · 확인 필요 ${g.ask.length}`);
    rec(`N2 ${nm} 층 배치도 · 건물 배치도(좁은 칸): 넘침 없음 · 확정 전 객실은 "확인"`, pl.n > 200 && sk.n > 200 && !pl.bad.length && !sk.bad.length && pl.ask.length === askIds.length && sk.ask.length === askIds.length && pl.ask.concat(sk.ask).every(x => /확인$/.test(x)), `층 ${pl.n}칸 넘침 ${pl.bad.length} · 건물 ${sk.n}칸 넘침 ${sk.bad.length} · "확인" ${pl.ask.length}+${sk.ask.length}칸 ${pl.bad.concat(sk.bad).slice(0, 3).join(' ')}`);
    await p.close(); p = null; await c2.close();
  }
  rec('오류 없음', !errs.length, errs.slice(0, 3).join(' | ') || '없음');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
