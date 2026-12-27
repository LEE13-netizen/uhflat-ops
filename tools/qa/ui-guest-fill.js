// 2026-12-27 지난 손님 채우기(대표 결정 129 = 가) — 보관함 「👤 손님」 안. 서버 함수는 시험 안에서 대신 답한다(서버 규칙은 tools/qa/sql/129-guest-fill-test.sql). 이름 · 번호는 모두 지어낸 값
//   ① OWNER · 프론트 부서장 개인 계정에만 ② 보내는 것 = 10/1 뒤(0108 서버면 1년) 입실 · 어제까지 퇴실만(묵는 손님 · 앞으로 올 손님 · 옛날 제외) ③ 이미 있는 방 · 입실일은 안 보냄
//   ④ 월 경계에서 나뉜 숙박은 한 줄 ⑤ 날짜 겹침 · 취소 줄과 같은 예약번호는 안 보내고 보임 ⑥ 끊기면 남은 것만 ⑦ 판 · 기간 저장 0 ⑧ 휴대폰 넘침 0 · 44px
//   그림: OUT=<폴더>를 주면 PC · 휴대폰 그림을 남긴다
const { open, chromium, go } = require('./ui-common.js'); const { S, OUT } = process.env;
let XLSX; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음'); process.exit(0); }
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const D0 = '2026-08-25', N = 150, C0 = 10, serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const cm = (nm, no, ph) => `부킹닷컴 - 시험\n${nm ? nm + '\n' : ''}예약 번호\n${no}${ph ? '\n' + ph : ''}`;
function book(cells) {
  const ws = {}, merges = [], set = (r, c, x) => { ws[XLSX.utils.encode_cell({ r, c })] = x; }, rooms = [...new Set(cells.map(c => c[0]))].sort();
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  rooms.forEach((no, i) => set(5 + i, 3, { t: 's', v: no }));
  cells.forEach(([no, d, n, t]) => { const r = 5 + rooms.indexOf(no), c = C0 + serial(d) - serial(D0), x = { t: 'n', v: 100000 }; if (t) x.c = [{ a: 'test', t }]; set(r, c, x); if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } }); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + rooms.length, c: C0 + N } }); ws['!merges'] = merges;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
const CELLS = [
  ['201', '2026-11-10', 3, cm('FAKE ALPHA', '4100000001', '010-0000-0001')], ['201', '2026-10-05', 2, cm('FAKE BRAVO', '4100000002')],
  ['202', '2026-10-30', 2, cm('FAKE CHARLIE', '4100000003')], ['202', '2026-11-01', 3, cm('FAKE CHARLIE', '4100000003')],   // 월 경계에서 나뉜 한 숙박
  ['203', '2026-11-20', 2, cm('FAKE DELTA', '4100000004')],        // 이미 있음
  ['204', '2026-11-15', 4, cm('FAKE ECHO', '4100000005')],         // 날짜가 겹치는 다른 줄이 있음
  ['205', '2026-11-07', 1, cm('FAKE FOX', '4100000006')],          // 같은 예약번호의 취소 줄이 있음
  ['206', '2026-11-08', 1, cm('', '4100000007')], ['206', '2026-11-12', 1, ''],   // 성함 못 읽음 · 아무것도 없음
  ['207', '2026-11-29', 5, cm('FAKE STAY', '4100000008')], ['208', '2026-12-05', 2, cm('FAKE FUTURE', '4100000009')], ['209', '2026-09-10', 2, cm('FAKE OLD', '4100000010')], ['210', '2026-11-30', 2, cm('FAKE TODAYOUT', '4100000011')],
  ['211', '2026-11-30', 1, cm('FAKE YESTER', '4100000012')]];
for (let i = 0; i < 240; i++) CELLS.push([String(301 + i % 40), new Date(Date.UTC(2026, 9, 2 + Math.floor(i / 40) * 7)).toISOString().slice(0, 10), 2, cm('FAKE MANY', String(4200000000 + i))]);
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', FILE = { name: '예약표_시험.xlsx', mimeType: MIME, buffer: book(CELLS) };
const HAVE = [{ room: 'main-203', ci: '2026-11-20', out: '2026-11-22', state: 'out', resKey: '4100000004', name: '사람이 고친 이름' }, { room: 'main-204', ci: '2026-11-14', out: '2026-11-19', state: 'out', resKey: 'X1' },
  { room: 'main-212', ci: '2026-12-20', out: '2026-12-22', state: 'gone', resKey: '4100000006' }];
const login = (page, o, fail, neu) => page.evaluate(([o, HAVE, fail, neu]) => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const W = window.__f = { db: HAVE.map(x => Object.assign({}, x)), puts: [], calls: [], fail };
  window.OPS.SB = { from: () => q, async rpc(fn, a) {
    W.calls.push(fn);
    if (fn === 'guest_recon') return { data: { full: true, rows: W.db.filter(r => r.ci >= a.p_from && r.ci <= a.p_to) }, error: null };
    if (fn === 'guest_put_many') { W.puts.push(a.p_rows.length); W.at = (W.at || []).concat(performance.now());
      if (W.fail && W.puts.length >= W.fail) return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
      a.p_rows.forEach(r => { W.sent = (W.sent || []).concat(r); if (!W.db.some(x => x.room === r.room && x.ci === r.ci)) W.db.push({ room: r.room, ci: r.ci, out: r.out, state: 'out', resKey: r.resNo || null, name: r.name }); });
      return { data: { ok: a.p_rows.length, changed: a.p_rows.length, skipped: 0 }, error: null }; }
    if (fn === 'guest_search') return { data: { rows: [Object.assign({ room: 'main-201', ci: '2026-12-01', out: '2026-12-03', nights: 2, name: '가짜', resLast4: '0001', platform: null, state: 'stay' }, neu ? { resNo: 'ZZ0001' } : {})], more: false, total: 1 }, error: null };
    if (fn === 'guest_heavy') return { data: [], error: null };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); window.OPS.Guest.clear();
}, [o, HAVE, fail || 0, !!neu]);
const toGuest = async page => { const c = () => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await c(); await go(page, 'rooms'); await c(); await page.locator('#view [data-ak="guest"]').click(); await page.waitForTimeout(400); };
const view = page => page.evaluate(() => { const T = e => e ? e.innerText.replace(/\s+/g, ' ').trim() : '', B = document.querySelector('.gfl'); return { btn: T(document.querySelector('[data-gfl="open"]')), put: T(document.querySelector('[data-gfl="put"]')), ok: T(document.querySelector('.gflok')), err: T(B && B.querySelector('.rhwarn')),
  rows: Object.fromEntries([...document.querySelectorAll('.gflt tbody tr:not(.gflwhy),.gflt tfoot tr')].map(r => [T(r.cells[0]), [...r.cells].slice(1).map(c => +c.innerText)])), why: [...document.querySelectorAll('.gflwhy')].map(T), hold: [...document.querySelectorAll('.gflh li')].map(x => x.textContent), txt: T(B),
  small: B ? [...B.querySelectorAll('button,.gflf,summary')].filter(x => x.getBoundingClientRect().height < 43.5).map(T) : [], over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
const put = async page => { await page.locator('[data-gfl="put"]').click(); await page.waitForFunction(() => { const c = document.querySelector('.gfl'); return c && (c.querySelector('.gflok') || c.querySelector('.rhwarn')) && !c.querySelector('progress'); }, null, { timeout: 40000 }); return view(page); };
const read = async page => { await page.locator('[data-gfl="open"]').click(); await page.setInputFiles('#gflFile', [FILE]); await page.waitForSelector('.gflt,.gfl .rhwarn', { timeout: 20000 }); return view(page); };
const HEAD = { uid: 'u-h', name: '가짜부서장', dept: 'FO', head: true };
(async () => {
  const b = await chromium.launch(), errs = [];
  const pc = async () => { const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    for (const [o, want] of [[{ uid: 'u1', name: '직원', dept: 'FO' }, false], [Object.assign({}, HEAD, { kind: 'shared' }), false], [{ uid: 'u3', name: '관리부서장', dept: 'MG', head: true }, false], [{ uid: 'u2', name: '대표', dept: 'MG', owner: true }, true], [HEAD, true]]) {
      await login(page, o); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); if (!(await page.locator('#view [data-ak]').count())) await go(page, 'rooms'); else await page.evaluate(() => document.querySelector('#view [data-ak="issue"]').click()); await page.waitForTimeout(250); const v = await page.evaluate(async () => { const g = document.querySelector('#view [data-ak="guest"]'); if (!g) return { btn: '' }; g.click(); return null; }) || (await page.waitForTimeout(300), await view(page));
      rec(`① ${o.name}${o.kind ? '(공용 PIN)' : ''} → 단추 ${want ? '있음' : '없음'}`, !!v.btn === want, v.btn); }
    const doc0 = await page.evaluate(() => ['roomDays', 'stayIndex', 'property', 'manualStays'].map(k => localStorage.getItem('opsFrame:v1:' + k)).join('|'));
    let v = await read(page); if (OUT) await page.screenshot({ path: OUT + '/pc-1-preview.png', fullPage: true });
    // 10월: 201 · 202 + 가짜 200 = 202 / 11월: 201 · 203(있음) · 204(겹침) · 205(취소) · 206 · 206(없음) · 211 + 가짜 40
    rec('② 미리보기 달마다: 10월 · 11월만(9월 · 12월 없음)', Object.keys(v.rows).join() === '11월,10월,합계', JSON.stringify(v.rows));
    rec('③④⑤ 11월 = 예약표 47 · 있음 1 · 새로 43 · 못 넣음 3 · 까닭 세 가지 · 연락처 1 · 성함 없이 번호만 1', JSON.stringify(v.rows['11월']) === '[47,1,43,3]' && v.why.length === 1 && /없음 1 · .*있음 1 · .*같음 1/.test(v.why[0]) && /연락처 1건 · 성함 없이 예약번호만 있는 손님 1건/.test(v.txt), JSON.stringify(v.rows['11월']) + v.why.join());
    rec('④ 10월 = 202(월 경계 숙박은 한 줄)', JSON.stringify(v.rows['10월']) === '[202,0,202,0]', JSON.stringify(v.rows['10월']));
    rec('⑤ 확인 필요 2건: 204 날짜 겹침 · 205 취소 줄(호수 · 날짜만, 성함 · 번호 없음)', v.hold.length === 2 && /204호.*겹치는/.test(v.hold.join('|')) && /205호.*취소/.test(v.hold.join('|')) && !/FAKE|41000/.test(v.txt), v.hold.join(' / '));
    rec('미리보기만으로는 서버에 저장 0', await page.evaluate(() => window.__f.puts.length === 0), '');
    v = await put(page); if (OUT) await page.screenshot({ path: OUT + '/pc-2-done.png', fullPage: true });
    const f = await page.evaluate(() => ({ at: window.__f.at, puts: window.__f.puts, sent: window.__f.sent, name: window.__f.db.find(r => r.room === 'main-203').name }));
    rec('넣기: 100건씩(100 · 100 · 45) · 결과 245건 · 달마다 예약표 n건 중 n건 · 못 넣은 까닭 남음', f.puts.join() === '100,100,45' && /245건/.test(v.ok) && v.rows['합계'].join() === '249,246,3' && /249건 중 246건/.test(v.ok) && v.why.length === 1 && !v.put, f.puts.join() + ' ' + v.ok + ' ' + JSON.stringify(v.rows['합계']));
    rec('묶음 사이 1초 쉼(그동안 직원 입실이 기다리지 않게)', f.at.length === 3 && f.at.every((x, i) => !i || x - f.at[i - 1] >= 990), f.at.map((x, i) => i ? Math.round(x - f.at[i - 1]) : 0).join());
    const bad = f.sent.filter(r => r.ci < '2026-10-01' || r.out >= '2026-12-02' || ['main-203', 'main-204', 'main-205', 'main-207', 'main-208', 'main-209', 'main-210'].includes(r.room)), w = f.sent.filter(r => r.room === 'main-202');
    rec('② 보낸 줄: 묵는 손님 · 오늘 퇴실 · 앞으로 · 9월 · 이미 있음 · 확인 필요 0 · 어제 퇴실은 있음', !bad.length && f.sent.some(r => r.room === 'main-211'), JSON.stringify(bad));
    rec('④ 월 경계 숙박 = 10/30~11/4 한 줄', w.length === 1 && w[0].ci === '2026-10-30' && w[0].out === '2026-11-04', JSON.stringify(w));
    rec('③ 이미 있는 줄의 사람이 고친 이름 그대로', f.name === '사람이 고친 이름', f.name);
    rec('⑦ 객실 상태 · 투숙 기간 · 객실 목록 · 직접 추가 문서는 그대로', doc0 === await page.evaluate(() => ['roomDays', 'stayIndex', 'property', 'manualStays'].map(k => localStorage.getItem('opsFrame:v1:' + k)).join('|')), '');
    await page.locator('[data-gfl="close"]').click(); await page.waitForTimeout(200); rec('닫으면 파일 내용 비움', !(await view(page)).txt, '');
    errs.push(...(log.errs || log.errors || [])); await ctx.close(); };
  const cut = async () => { const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' }); await login(page, HEAD, 2); await toGuest(page); await read(page); let v = await put(page);
    const p1 = await page.evaluate(() => window.__f.puts.join()), gap = await page.evaluate(() => window.__f.at.map((x, i, a) => i ? x - a[i - 1] : 0).slice(2)); rec('⑥ 끊긴 뒤 3초 쉬고 다시', gap.length === 4 && gap.every(x => x >= 2990), gap.map(Math.round).join()); if (OUT) await page.screenshot({ path: OUT + '/pc-3-cut.png' });
    rec('⑥ 서버가 늦어 끊김: 더 작게 나눠 다시(100 → 50 → 25 → 12 → 10) → 멈춤 안내 · 들어간 100건 · 남은 145건', p1 === '100,100,50,25,12,10' && /100건까지/.test(v.err) && /남은 손님만/.test(v.err) && /145건/.test(v.put), p1 + ' ' + v.err + ' ' + v.put);
    await page.evaluate(() => { window.__f.fail = 0; window.__f.puts = []; }); v = await put(page);
    const d = await page.evaluate(() => { const k = window.__f.sent.map(r => r.room + r.ci); return [k.length, new Set(k).size]; });
    rec('⑥ 다시 누르면 남은 145건만 · 겹침 0', /145건/.test(v.ok) && d[0] === 245 && d[1] === 245, v.ok + ' ' + d.join()); await ctx.close(); };
  const year = async () => { const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' }); await login(page, HEAD, 0, 1); await toGuest(page); const v = await read(page);
    rec('⑨ 서버가 예약번호 전체를 주면(0108) 1년: 9월 손님도 나옴', Object.keys(v.rows).join() === '11월,10월,9월,합계' && v.rows['9월'].join() === '1,0,1,0' && /12\/3 뒤에|2025\/12\/3 뒤에/.test(v.txt), JSON.stringify(v.rows) + v.txt.slice(0, 160)); await ctx.close(); };
  const phone = async () => { const { ctx, page } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T10:00:00+09:00' }); await login(page, HEAD); await toGuest(page); const v = await read(page);
    if (OUT) { await page.locator('.gfl').scrollIntoViewIfNeeded(); await page.locator('.gfl').screenshot({ path: OUT + '/phone-1-preview.png' }); }
    const small = v.small; if (OUT) { await put(page); await page.locator('.gfl').screenshot({ path: OUT + '/phone-2-done.png' }); }
    rec('⑧ 휴대폰: 넘침 0 · 누르는 곳 44px', v.over <= 0 && !small.length, v.over + ' ' + small.join()); await ctx.close(); };
  await Promise.all([pc(), cut(), year(), phone()]); rec('화면 오류 0', !errs.length, errs.join(' | ')); await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `실패 ${n}` : `모두 통과 ${R.length}`); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 멈춤 — ' + (e.stack || e)); process.exit(1); });
