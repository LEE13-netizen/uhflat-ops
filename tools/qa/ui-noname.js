// 성함이 빈 방(2026-12-29 대표 결정 591 = 가): 손님이 있는데 성함이 없으면 "성함 없음 — 예약표 메모 확인". 받는 중 · 오류 · 막 바뀐 방에는 그 말을 하지 않는다
//   ① PC 커서 카드 · 휴대폰 아래 카드 · 객실 창: 퇴실 · 퇴실·입실 · 투숙 중 · [연장]한 방에 서버 성함이 나옴 ② 성함이 없으면 그 글 ③ 공실 · 퇴실 처리 뒤 · 입실 전 · 겹침 · 룸체인지 · 못 보는 계정은 예전 그대로
//   ④ 늦게 도착 · 끊김 · 막 [입실] ⑤ 영어 ⑥ 객실 창 나가는/들어올 손님 단추
//   서버 함수는 화면 안 가짜(시험 DB · 운영 DB 연결 없음), 이름은 모두 지어낸 값. NN_SHOT = 그림을 둘 폴더
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const D = '2026-12-02', NO = '성함 없음 — 예약표 메모 확인', WAIT = '성함 불러오는 중…', SHOT = process.env.NN_SHOT || '';
const F = '10', id = n => 'main-' + F + n;
// 본관 10층 방에 상태를 정해 둔다(가짜). nm = 서버가 주는 성함(null = 줄은 있는데 이름 없음, undefined = 줄 없음)
const ROOMS = {
  '01': { stay: '퇴실', k: 'out', nm: '가짜퇴실' }, '02': { stay: '퇴실', k: 'out', nm: null }, '03': { stay: '퇴실·입실', k: 'out', nm: '가짜나감', nm2: '가짜들어옴' }, '04': { stay: '퇴실·입실', k: 'out', nm2: '가짜들어옴둘' },
  '05': { stay: '연박', k: 'in', nm: 'FAKE, ALEXANDRA' }, '06': { stay: '연박', k: 'in', nm: null }, '07': { stay: '퇴실', k: 'out', nm: '가짜연장', svc: 'ext' }, '08': { stay: '입실', nm: null },
  '09': { stay: '퇴실', k: 'out', nm: null, svc: 'co' }, '10': { stay: '연박', k: 'in', nm: '가짜겹침', dup: true }, '11': { stay: '입실', k: 'in', nm: null, svc: 'ci' }, '12': null };
async function start(b, o = {}) {
  const x = await boot(b, Object.assign({ busy: false, time: D + 'T10:00:00+09:00' }, o)), page = x.page;
  await page.evaluate(async ([D, F, ROOMS, mode]) => {
    const g = window.__guardRole; window.__guardRole = 'MG';
    const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D], by = { uid: 'u-f', name: '이프론', role: 'FO', at: Date.now() - 60000 };
    for (const n in ROOMS) { const id = 'main-' + F + n, r = ROOMS[n]; P.rooms[id] = Object.assign({ b: 'main', no: F + n, type: '가짜 타입' }, P.rooms[id]); if (r) day.rooms[id] = Object.assign({}, day.rooms[id], { stay: r.stay, clean: r.stay === '연박' ? '재실청소' : '객실청소', ask: false }); else delete day.rooms[id]; }
    const add = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }, sp = {};
    for (const n in ROOMS) { const r = ROOMS[n]; if (!r) continue; const L = sp['main-' + F + n] = []; if (/^퇴실/.test(r.stay)) L.push([add(D, -2), D]); if (/입실$/.test(r.stay)) L.push([D, add(D, 2)]); if (r.stay === '연박') L.push([add(D, -1), add(D, 2)]); }
    const G = window.__g = { mode: mode || 'ok', calls: 0, hold: [], add };
    const row = (room, date) => { const r = ROOMS[room.slice(-2)]; if (!r || !room.startsWith('main-' + F)) return null; const L = (sp[room] || []).filter(z => z[0] <= date && z[1] >= date).reverse(); for (const z of L) { const inn = z[0] === D, nm = inn && /^퇴실/.test(r.stay) ? r.nm2 : r.nm; if (nm === undefined) continue; return { room, ci: z[0], out: z[1], name: nm, resNo: 'ZZ0001', version: 1, checkedOut: false, state: 'stay' }; } return null; };
    const board = () => { const rows = []; for (const n in ROOMS) { const r = ROOMS[n]; if (r && r.k && r.nm && r.svc !== 'co') rows.push(Object.assign({ room: 'main-' + F + n, name: r.nm, k: r.k }, r.dup ? { dup: true } : {})); } if (G.extra) rows.push(...G.extra); return { data: { rows, stale: false }, error: null }; };
    const was = OPS.SB.rpc; OPS.SB.rpc = async (fn, a) => {
      if (fn === 'guest_board') { G.calls++; if (G.mode === 'hold') return new Promise(z => G.hold.push(() => z(board()))); if (G.mode === 'net') throw new Error('Failed to fetch'); if (G.mode === 'deny') return { data: null, error: { code: '42501', message: '예약자 정보를 볼 권한이 없습니다.' } }; return board(); }
      if (fn === 'guest_get') return { data: { row: row(a.p_room, a.p_date), stale: false, coFail: 0 }, error: null };
      return was(fn, a); };
    OPS.Guest.clear();
    await OPS.Store.set('property', 'main', P); await OPS.Store.set('roomDays', D, day); await OPS.Store.set('stayIndex', 'main', { from: add(D, -30), to: add(D, 90), at: Date.now(), borders: true, rooms: sp });
    for (const n in ROOMS) { const r = ROOMS[n]; if (r && r.svc) await OPS.Store.set('roomSvc', D + '__main-' + F + n, { date: D, roomId: 'main-' + F + n, [r.svc]: by }); }
    window.__guardRole = g;
  }, [D, F, ROOMS, o.mode]);
  await page.waitForTimeout(500); await goTab(page, o.tab || 'center'); if (o.tab) return x;
  await page.evaluate(m => { const e = document.querySelector(`[data-ccmode="${m}"]`); if (e) e.click(); }, (o.w || 1440) < 600 ? 'map' : 'both'); await page.waitForTimeout(300);
  await page.evaluate(k => { const q = [...document.querySelectorAll('.hero [data-ccfloor]')]; (q.find(x => x.dataset.ccfloor === k) || q[0]).click(); const z = [...document.querySelectorAll('.hero [data-ccfloor]')].find(x => x.dataset.ccfloor === k); if (z) z.click(); }, 'main|' + F);
  await page.waitForTimeout(400); await page.clock.runFor(4000); await page.waitForTimeout(300);
  return x;
}
const tip = async (page, n) => { await page.evaluate(n => { const el = document.querySelector('.hero'), b = el.querySelector(`button[data-hk="${n}"]`); el.dispatchEvent(new PointerEvent('pointerleave')); b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); }, n); return page.evaluate(() => { const t = document.querySelector('.hrtip'); return { nm: (t.querySelector('.nm') || {}).textContent || '', nn: (t.querySelector('.nn') || {}).textContent || '', all: t.innerText.replace(/\s+/g, ' ') }; }); };
const sheet = async (page, n) => { await page.evaluate(i => document.querySelector(`[data-fps="${i}"]`).click(), id(n)); await page.waitForTimeout(150); return page.evaluate(() => { const L = [...document.querySelectorAll('#fpSheet .fpshr')].map(e => [e.children[0].textContent, e.children[1].textContent, e.children[1].className]), g = L.find(x => x[0] === '성함' || x[0] === 'Name') || ['', '', '']; return { v: g[1], note: g[2] === 'nn', over: document.documentElement.scrollWidth - innerWidth }; }); };
const win = async (page, n) => { await shut(page); await page.evaluate(i => { const s = document.querySelector('#fpSheet [data-fpx]'); if (s) s.click(); const e = document.createElement('button'); e.dataset.room = i; document.getElementById('view').append(e); e.click(); e.remove(); }, id(n)); return until(page, () => gbox(page), t => t && !t.includes('불러오는 중…')); };
const gbox = page => page.evaluate(() => { const e = document.getElementById('gBox') || document.getElementById('gStay'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
const side = async (page, s) => { await page.evaluate(s => document.querySelector(`#dlg [data-gside="${s}"]`).click(), s); return until(page, () => gbox(page), t => t && !t.includes('불러오는 중…') && (s === 'in') === t.includes('나가는 손님 보기')); };
// 창의 close 이벤트가 다 끝난 뒤에 돌아온다(다음 창을 연 뒤에 오면 그 창의 방을 잊는다)
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (!d.open) return; return new Promise(z => { d.addEventListener('close', () => setTimeout(z, 0), { once: true }); d.close(); }); });
// 바라는 모습이 될 때까지 다시 본다(가짜 시계 0.2초 + 실제 0.05초씩, 최대 60번) — 느린 기계에서도 같은 뜻으로 검사. 끝까지 안 되면 마지막 값을 그대로 돌려줘 실패가 난다
const until = async (page, get, good) => { let v; for (let i = 0; i < 60; i++) { v = await get(); if (good(v)) break; await page.clock.runFor(200); await page.waitForTimeout(50); } return v; };
const WANT = { '01': '가짜퇴실', '02': NO, '03': '가짜나감', '04': NO, '05': 'FAKE, ALEXANDRA', '06': NO, '07': '가짜연장', '08': '', '09': '', '10': '예약표 확인', '11': NO };
const NAME = { '01': '퇴실', '02': '퇴실(이름 없음)', '03': '퇴실·입실', '04': '퇴실·입실(나가는 손님 줄 없음)', '05': '투숙 중', '06': '투숙 중(이름 없음)', '07': '[연장]한 퇴실 방', '08': '입실 전', '09': '퇴실 처리 뒤', '10': '손님 줄 겹침', '11': '오늘 입실 완료(이름 없음)' };
const T = {
  async pc(b) { const { ctx, page, log } = await start(b);
    for (const n in WANT) await until(page, () => tip(page, n), t => t.nn !== WAIT);   // 방금 바뀐 방은 카드를 처음 열 때 1~2초 다시 읽는다(④)
    for (const n in WANT) { const t = await tip(page, n), w = WANT[n]; rec(`① PC 커서 카드 · ${NAME[n]} → ${w || '성함 줄 없음'}`, w === NO ? t.nn === NO && !t.nm : t.nm === w && !t.nn, JSON.stringify(t)); }
    const cell = await page.evaluate(() => [...document.querySelectorAll('.hero button.hr')].map(e => e.innerText).join(' ')); rec('①-2 칸 안에는 성함도 안내 글도 없음(493)', !/가짜|성함|FAKE/.test(cell), cell.slice(0, 80));
    if (SHOT) for (const n of ['01', '02']) { await tip(page, n); await page.locator('.hero').screenshot({ path: `${SHOT}/pc-${n}.png` }); }
    const W = { '01': /예약자 가짜퇴실/, '02': new RegExp('예약자 ' + NO), '05': /예약자 FAKE, ALEXANDRA/, '06': new RegExp('예약자 ' + NO), '07': /예약자 가짜연장/, '08': /예약자 —/, '11': new RegExp('예약자 ' + NO) };
    for (const n in W) { const t = await win(page, n); rec(`② 객실 창 · ${NAME[n]}`, W[n].test(t) && (n === '08' ? !t.includes(NO) : true), t); if (SHOT && n === '02') await page.locator('#gBox').screenshot({ path: `${SHOT}/win-02.png` }); await shut(page); }
    const a = await win(page, '03'); await side(page, 'in'); const c = await gbox(page); await side(page, 'out'); await page.waitForTimeout(400); const d = await gbox(page);
    rec('③ 객실 창 [들어올 손님 보기] · [나가는 손님 보기]: 두 손님 성함이 각각', /가짜나감/.test(a) && /가짜들어옴/.test(c) && !/가짜나감/.test(c) && /가짜나감/.test(d), [a, c].join(' / ')); await shut(page);
    const e = await win(page, '04'); await side(page, 'in'); const f = await gbox(page);
    rec('③-2 나가는 손님 줄이 없는 방: 안내 글 · 들어올 손님은 이름 그대로', e.includes(NO) && !/가짜들어옴둘/.test(e) && /가짜들어옴둘/.test(f) && !f.includes(NO), [e, f].join(' / ')); await shut(page);
    // 막 [입실]한 방(다른 직원이 다른 기기에서 눌러도): 배치도가 저절로 바뀌고, 다시 읽기 전에 "없음"이라고 한 번도 말하지 않으며, 연 카드에 성함이 저절로 나옴
    //   카드에 나온 글을 빠짐없이 적어 순서로 본다(느린 기계에서 어느 순간을 보느냐에 기대지 않게 — 2026-12-29 main 점검 실패)
    await tip(page, '08'); await page.evaluate(() => { const e = document.querySelector('.hrtip'), f = () => { const t = e.innerText.replace(/\s+/g, ' '); if (window.__seen[window.__seen.length - 1] !== t) window.__seen.push(t); }; window.__seen = []; f(); new MutationObserver(f).observe(e, { childList: true, subtree: true, characterData: true }); });
    await page.evaluate(async ([D, r]) => { window.__g.extra = [{ room: r, name: '가짜방금', k: 'in' }]; const g = window.__guardRole; window.__guardRole = 'FO'; await OPS.Store.set('roomSvc', D + '__' + r, { date: D, roomId: r, ci: { uid: 'u-f', name: '이프론', role: 'FO', at: Date.now() } }); window.__guardRole = g; }, [D, id('08')]);
    let seen = []; for (let i = 0; i < 60; i++) { await page.clock.runFor(200); await page.waitForTimeout(50); seen = await page.evaluate(() => window.__seen); if (/가짜방금/.test(seen[seen.length - 1])) break; }
    rec('④ 막 [입실]한 방: 배치도가 저절로 "입실 완료"로 · "성함 없음"이 한 번도 안 나옴 · 연 카드에 성함이 저절로', /입실 대기/.test(seen[0]) && /입실 완료.*가짜방금/.test(seen[seen.length - 1]) && !seen.some(x => x.includes(NO)), JSON.stringify(seen));
    // 끊김: 보이던 성함은 그대로, 없는 방에는 오류 글
    await page.evaluate(() => { window.__g.mode = 'net'; }); await page.clock.runFor(62000); await page.evaluate(() => OPS.Guest.onChange()); 
    const n2 = await until(page, () => tip(page, '02'), t => /불러오지 못했습니다/.test(t.nn)), n1 = await tip(page, '01'); rec('④-2 잠깐 끊김: 보이던 성함은 그대로 · 이름 없는 방은 "없음"이 아니라 못 불러왔다는 글', n1.nm === '가짜퇴실' && /불러오지 못했습니다/.test(n2.nn), JSON.stringify([n1, n2]));
    await page.evaluate(() => { window.__g.mode = 'ok'; }); await page.clock.runFor(65000); const n3 = await until(page, () => tip(page, '02'), t => t.nn === NO); rec('④-3 다시 이어지면 저절로 다시 읽음', n3.nn === NO, JSON.stringify(n3));
    await page.evaluate(() => { window.__g.mode = 'deny'; }); await page.clock.runFor(62000); await page.evaluate(() => OPS.Guest.onChange()); const n4 = await until(page, () => tip(page, '01'), t => /권한/.test(t.nn)); rec('④-4 볼 권한이 없어지면 보이던 성함도 바로 지움', !n4.nm && !/가짜/.test(n4.all) && /권한/.test(n4.nn), JSON.stringify(n4));
    rec('⑦ PC 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); },
  async live(b) { const { ctx, page } = await start(b); await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));   // 시계를 세워 두고 3초만 — 1분마다 도는 다시 그리기에 기대지 않게
    await page.evaluate(async ([D, a, c]) => { const g = window.__guardRole, by = { uid: 'u-x', name: '다른직원', role: 'FO', at: Date.now() }; window.__guardRole = 'FO'; await OPS.Store.set('roomSvc', D + '__' + a, { date: D, roomId: a, co: by }); await OPS.Store.set('roomSvc', D + '__' + c, { date: D, roomId: c, ci: by }); window.__guardRole = g; }, [D, id('01'), id('08')]);
    let v = []; for (let i = 0; i < 10; i++) { await page.clock.runFor(300); await page.waitForTimeout(200); v = await page.evaluate(() => ['01', '08'].map(n => document.querySelector(`.hero button[data-hk="${n}"]`).innerText.replace(/\s+/g, ' '))); if (/정비 전/.test(v[0]) && /입실 완료/.test(v[1])) break; }
    rec('④-6 다른 직원의 퇴실 처리 · [입실]이 커맨드 센터 배치도에 바로(3초 안) 보임 — 전에는 최대 1분', /정비 전/.test(v[0]) && /입실 완료/.test(v[1]), v.join(' / ')); await ctx.close(); },
  async phone(b) { const { ctx, page, log } = await start(b, { w: 390, h: 780 });
    for (const n in WANT) await until(page, () => sheet(page, n), t => t.v !== WAIT);
    for (const n in WANT) { const t = await sheet(page, n), w = WANT[n]; rec(`① 휴대폰 아래 카드 · ${NAME[n]} → ${w || '성함 줄 없음'}`, t.v === w && t.note === (w === NO) && t.over <= 0, JSON.stringify(t)); if (SHOT && (n === '01' || n === '02')) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOT}/phone-${n}.png` }); } }
    rec('⑦ 휴대폰 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); },
  async slow(b) { for (const [w, h] of [[1440, 900], [390, 780]]) { const { ctx, page } = await start(b, { w, h, mode: 'hold' }), see = n => w < 600 ? sheet(page, n) : tip(page, n).then(t => ({ v: t.nm || t.nn }));
      const a = await see('02'), c = await see('01'); await page.evaluate(() => { window.__g.mode = 'ok'; window.__g.hold.splice(0).forEach(f => f()); }); 
      const z = await until(page, () => page.evaluate(() => { const e = document.querySelector('#fpSheet') || document.querySelector('.hrtip'); return e.innerText.replace(/\s+/g, ' '); }), t => /가짜퇴실/.test(t)); rec(`④-5 ${w}: 성함이 아직 안 온 동안 "불러오는 중" · 오면 연 카드에 저절로`, a.v === WAIT && c.v === WAIT && /가짜퇴실/.test(z), JSON.stringify([a, c, z])); await ctx.close(); } },
  async who(b) { { const { ctx, page } = await start(b, { auth: { kind: 'shared', dept: 'FO', role: 'staff', allowed: ['FO'] }, tab: 'board' }), w = await win(page, '02'), c = await page.evaluate(() => window.__g.calls); rec('③-3 공용 계정 객실 창: 날짜만, 안내 글 없음 · 서버에 묻지도 않음', /투숙 날짜/.test(w) && !w.includes('성함') && c === 0, JSON.stringify([w, c])); await ctx.close(); }
    for (const [nm, role, auth] of [['키핑 부서장', 'hk', { dept: 'HK', head: true, bld: 'main', allowed: ['HK'] }]]) { const { ctx, page } = await start(b, { role, auth }); const has = await page.locator('.hero button.hr').count(); const L = []; if (has) for (const n of ['01', '02', '06']) L.push(await tip(page, n)); const c = await page.evaluate(() => window.__g.calls);
      rec(`③-3 ${nm}: 성함도 안내 글도 없음 · 서버에 묻지도 않음`, has && L.every(t => !t.nm && !t.nn) && c === 0, JSON.stringify([has, L, c])); await ctx.close(); } },
  async en(b) { const { ctx, page } = await start(b); await page.evaluate(() => OPS.I18n.set('en')); const e = await until(page, async () => { await tip(page, '02'); await page.waitForTimeout(30); return page.evaluate(() => (document.querySelector('.hrtip .nn') || {}).textContent || ''); }, x => /^No name/.test(x)), g = await tip(page, '01'), w = await win(page, '02');
    rec('⑤ 영어 화면: 안내 글은 영어 · 성함은 원문', /^No name — check the note/.test(e) && g.nm === '가짜퇴실' && /No name — check the note/.test(w), JSON.stringify([e, g.nm, w.slice(0, 160)])); await ctx.close(); },
  async rc(b) { const { ctx, page } = await start(b); await page.evaluate(async ([D, r]) => { const g = window.__guardRole; window.__guardRole = 'FO'; await OPS.Store.set('roomSvc', D + '__' + r, { date: D, roomId: r, rmChg: { to: 'main-1012', why: 'guest', live: true, uid: 'u-f', name: '이프론', role: 'FO', at: Date.now() } }); window.__guardRole = g; }, [D, id('06')]); await page.waitForTimeout(300); 
    const t = await until(page, () => tip(page, '06'), x => /룸체인지/.test(x.all)), w = await win(page, '06'); rec('③-4 룸체인지로 비운 방: 안내 글 없음(예전 그대로)', /룸체인지/.test(t.all) && !t.nn && !w.includes(NO), JSON.stringify([t, w])); await ctx.close(); }
};
(async () => { const b = await chromium.launch(); const only = (process.env.ONLY || '').split(',').filter(Boolean);
  try { await Promise.all(Object.keys(T).filter(k => !only.length || only.includes(k)).map(k => T[k](b).catch(e => rec(k + ' 시험이 끝까지 돌지 못함', false, e.stack)))); } finally { await b.close(); }
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL', R.length); process.exit(R.every(Boolean) ? 0 : 1); })();
