// 이어 묵는 방(2026-12-29 대표 결정 594): 예약표 「퇴실·입실」인데 그날 청소표가 재실청소 · 전체재실이면 모든 화면에서 「투숙 중」
//   ① 배치도 · 숫자 · 객실 창 · 청소표 · 금일 입실이 같은 판정 ② 청소표가 객실청소 · 없음이면 예전 그대로 ③ 퇴실 완료 · 입실 · 연장을 누른 방과 순수 「퇴실」은 자동으로 바꾸지 않음
//   ④ 성함(어제 줄) · 성함이 다르면 경고 ⑤ [실제 퇴실] 1번 → 퇴실, 다시 [연박 맞음] ⑥ 룸메이드 「내 방」은 재실 카드 ⑦ 키핑은 확정 단추 없음
//   서버 함수는 화면 안 가짜(운영 · 시험 DB 연결 없음), 이름은 모두 지어낸 값. SS_SHOT = 그림을 둘 폴더
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 420)}`); };
const D = '2026-12-02', F = '10', id = n => 'main-' + F + n, SHOT = process.env.SS_SHOT || '', TI = '퇴실·입실';
const ROOMS = {
  '01': { stay: TI, ck: '재실청소', a: '가짜하나', b: '가짜 하나' }, '02': { stay: TI, ck: '전체재실', a: '가짜둘', b: '가짜둘' }, '03': { stay: TI, ck: '객실청소', a: '가짜셋', b: '가짜셋' },
  '04': { stay: TI, ck: '재실청소', a: '가짜넷', b: '가짜넷', svc: 'co' }, '05': { stay: TI, ck: '재실청소', a: '가짜다섯', b: '가짜다섯', svc: 'ci', co: 1 }, '06': { stay: '퇴실', ck: '재실청소', a: '가짜여섯' },
  '07': { stay: TI, ck: '', a: '가짜일곱', b: '가짜일곱' }, '08': { stay: TI, ck: '재실청소', a: '가짜여덟', b: '가짜여덟', svc: 'ext' }, '09': { stay: TI, ck: '재실청소', a: '가짜앞', b: '가짜뒤' }, '10': { stay: '연박', ck: '재실청소', a: '가짜열' } };
async function start(b, o = {}) {
  const x = await boot(b, Object.assign({ busy: false, time: D + 'T10:00:00+09:00' }, o)), page = x.page;
  await page.evaluate(async ([D, F, ROOMS, me]) => {
    const g = window.__guardRole; window.__guardRole = 'MG';
    const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D], by = { uid: 'u-f', name: '이프론', role: 'FO', at: Date.now() - 60000 };
    const add = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }, sp = {};
    day.cleanSheet = Object.assign({}, day.cleanSheet); day.assign = Object.assign({}, day.assign);
    for (const n in ROOMS) { const id = 'main-' + F + n, r = ROOMS[n]; P.rooms[id] = Object.assign({ b: 'main', no: F + n, type: '가짜 타입' }, P.rooms[id]);
      day.rooms[id] = { stay: r.stay, clean: r.stay === '연박' ? '재실청소' : '객실청소', flags: [], day: 1, sameDayIn: /입실$/.test(r.stay) }; if (r.ck) day.cleanSheet[id] = r.ck; else delete day.cleanSheet[id]; if (me) { day.assign[id] = me; if (n === '01' || n === '02') day.requests = Object.assign({}, day.requests, { [id]: { from: '11:00', to: '13:00' } }); }
      const L = sp[id] = []; if (/^퇴실/.test(r.stay)) L.push([add(D, -2), D]); if (/입실$/.test(r.stay)) L.push([D, add(D, 2)]); if (r.stay === '연박') L.push([add(D, -1), add(D, 2)]); }
    const row = (room, date) => { const r = ROOMS[room.slice(-2)]; if (!r || !room.startsWith('main-' + F)) return null; const z = (sp[room] || []).filter(z => z[0] <= date && z[1] >= date).pop(); return z ? { room, ci: z[0], out: z[1], name: z[0] === D ? r.b : r.a, resNo: 'ZZ0001', version: 1, checkedOut: false, state: 'stay' } : null; };
    const was = OPS.SB.rpc; OPS.SB.rpc = async (fn, a) => {
      if (fn === 'guest_board') { const rows = []; for (const n in ROOMS) { const r = ROOMS[n], room = 'main-' + F + n; if (/^퇴실/.test(r.stay)) { if (r.svc !== 'co' && !r.co) rows.push({ room, name: r.a, k: 'out' }); if (r.svc === 'ci') rows.push({ room, name: r.b, k: 'in' }); } else rows.push({ room, name: r.a, k: 'in' }); } return { data: { rows, stale: false }, error: null }; }
      if (fn === 'guest_get') return { data: { row: row(a.p_room, a.p_date), stale: false, coFail: 0 }, error: null };
      return was(fn, a); };
    if (OPS.Guest) OPS.Guest.clear();
    await OPS.Store.set('property', 'main', P); await OPS.Store.set('roomDays', D, day); await OPS.Store.set('stayIndex', 'main', { from: add(D, -30), to: add(D, 90), at: Date.now(), borders: true, rooms: sp });
    for (const n in ROOMS) { const r = ROOMS[n]; if (r.svc) await OPS.Store.set('roomSvc', D + '__main-' + F + n, Object.assign({ date: D, roomId: 'main-' + F + n, [r.svc]: by }, r.co ? { co: by } : {})); }
    window.__guardRole = g;
  }, [D, F, ROOMS, o.me || '']);
  await page.waitForTimeout(500);
  return x;
}
const until = async (page, get, good) => { let v; for (let i = 0; i < 60; i++) { v = await get(); if (good(v)) break; await page.clock.runFor(200); await page.waitForTimeout(50); } return v; };
const floor = async page => { await goTab(page, 'center'); await page.evaluate(() => { const e = document.querySelector('[data-ccmode="both"]'); if (e) e.click(); }); await page.waitForTimeout(300);
  await page.evaluate(k => { for (let i = 0; i < 2; i++) { const z = [...document.querySelectorAll('.hero [data-ccfloor]')].find(x => x.dataset.ccfloor === k); if (z) z.click(); } }, 'main|' + F); await page.waitForTimeout(400); await page.clock.runFor(4000); await page.waitForTimeout(300); };
const cell = (page, n) => page.evaluate(n => { const b = document.querySelector(`.hero button[data-hk="${n}"]`); return b ? b.innerText.replace(/\s+/g, ' ') : ''; }, n);
const tip = async (page, n) => { await page.evaluate(n => { const el = document.querySelector('.hero'), b = el.querySelector(`button[data-hk="${n}"]`); el.dispatchEvent(new PointerEvent('pointerleave')); b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); }, n); return page.evaluate(() => document.querySelector('.hrtip').innerText.replace(/\s+/g, ' ')); };
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (!d.open) return; return new Promise(z => { d.addEventListener('close', () => setTimeout(z, 0), { once: true }); d.close(); }); });
const read = page => page.evaluate(() => { const q = s => { const e = document.querySelector('#dlgBody ' + s); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }; return { box: q('.askbox'), chips: q('.rs'), g: q('#gBox') || q('#gStay'), ci: q('.cibox'), btn: [...document.querySelectorAll('#dlgBody [data-stayfix]')].map(e => e.textContent).join() }; });
const win = async (page, n) => { await shut(page); await page.evaluate(i => { const e = document.createElement('button'); e.dataset.room = i; document.getElementById('view').append(e); e.click(); e.remove(); }, id(n)); await until(page, () => read(page), t => (t.g && !t.g.includes('불러오는 중…'))); await page.waitForTimeout(150); return read(page); };
const kpi = page => page.evaluate(() => { const o = {}; document.querySelectorAll('.cckpi .kp').forEach(e => { const m = e.textContent.match(/^(퇴실|입실|재실)[^/]*\/(\d+)/); if (m) o[m[1]] = +m[2]; }); return o; });
(async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page, log } = await start(b); await floor(page);
      const C = {}; for (const n in ROOMS) C[n] = await cell(page, n);
      rec('① 배치도: 청소표가 재실청소 · 전체재실이면 「투숙 중」', ['01', '02', '09', '10'].every(n => /투숙 중/.test(C[n])), JSON.stringify(C));
      rec('② 청소표가 객실청소 · 청소표 값 없음 = 예전 그대로 퇴실', ['03', '07'].every(n => /퇴실|정비 전/.test(C[n]) && !/투숙/.test(C[n])), C['03'] + ' / ' + C['07']);
      rec('③ 퇴실 완료 · 입실을 누른 방 · 순수 퇴실은 자동으로 바꾸지 않음 · 연장한 방은 그대로 투숙 중', !/투숙/.test(C['04'] + C['05'] + C['06']) && /입실/.test(C['05']) && /투숙 중/.test(C['08']), [C['04'], C['05'], C['06'], C['08']].join(' / '));
      const t1 = await until(page, () => tip(page, '01'), t => /가짜하나/.test(t)), t2 = await tip(page, '02'); rec('④ 커서 카드 성함 = 어제부터 묵는 손님', /가짜하나/.test(t1) && /가짜둘/.test(t2) && !/성함 없음/.test(t1 + t2), t1 + ' / ' + t2);
      if (SHOT) await page.screenshot({ path: SHOT + '/pc.png' });
      const w1 = await win(page, '01'); if (SHOT) await page.locator('#dlg').screenshot({ path: SHOT + '/win-01.png' });
      rec('④-2 객실 창: 까닭 한 줄 + [실제 퇴실] · 오늘부터의 예약 · [입실] 칸 없음 · 성함 같으면 경고 없음', /예약표는 퇴실→입실, 청소표는 재실청소 — 같은 손님이 이어 묵는 방으로 봅니다/.test(w1.box) && w1.btn === '실제 퇴실' && /투숙 중 손님/.test(w1.g) && /가짜 하나/.test(w1.g) && !w1.ci && !/성함이 다릅니다/.test(w1.box), JSON.stringify(w1));
      const w9 = await win(page, '09'); const w9b = await until(page, () => read(page), t => /성함이 다릅니다/.test(t.box)); rec('④-3 어제 · 오늘 손님 성함이 다르면 경고(판정은 그대로)', /성함이 다릅니다/.test(w9b.box) && w9b.btn === '실제 퇴실', JSON.stringify(w9b));
      const w4 = await win(page, '04'), w5 = await win(page, '05'), w6 = await win(page, '06'), w3 = await win(page, '03');
      rec('③-2 기록이 있는 방 = 확인 글만 · 순수 퇴실 = [연박 맞음]만 · 객실청소 방 = 아무 글 없음', /이미 누른 기록/.test(w4.box) && !w4.btn && /이미 누른 기록/.test(w5.box) && !w5.btn && w6.btn === '연박 맞음' && !w3.box, JSON.stringify([w4.box, w5.box, w6.box, w3.box]));
      await shut(page); await goTab(page, 'svc'); await page.waitForTimeout(300);
      const rowOf = n => page.evaluate(i => { const e = document.querySelector(`#view tr[data-ctrow="${i}"]`) || [...document.querySelectorAll('#view tr[data-ctrow]')].find(z => z.innerHTML.includes(i)); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, id(n));
      const r1 = await rowOf('01'), r2 = await rowOf('02'), r3 = await rowOf('03'); rec('①-2 청소표: 재실 · 전체 종류 그대로 · "퇴실 전" 단계 아님 · 다름 표시 없음', /재실/.test(r1) && /전체/.test(r2) && !/퇴실|다름/.test(r1 + r2) && /퇴실/.test(r3), [r1, r2, r3].join(' / '));
      await floor(page); const k0 = await kpi(page);
      await win(page, '01'); await page.click('#dlgBody [data-stayfix="out"]'); const a1 = await until(page, () => read(page), t => t.btn === '연박 맞음으로 바꾸기'); await shut(page);
      await floor(page); const k1 = await kpi(page); rec('⑤ [실제 퇴실] 1번 → 퇴실→입실로 · 숫자(퇴실 · 입실)도 1씩 늘어남', /실제 퇴실로 확정/.test(a1.box) && /퇴실/.test(a1.chips) && k1['퇴실'] === k0['퇴실'] + 1 && k1['입실'] === k0['입실'] + 1, JSON.stringify([k0, k1, a1]));
      await goTab(page, 'svc'); await page.waitForTimeout(300); const r1b = await rowOf('01'); rec('⑤-2 청소표도 퇴실 청소로', /퇴실/.test(r1b) && !/다름/.test(r1b), r1b);
      await page.clock.runFor(1500); await win(page, '01'); await page.click('#dlgBody [data-stayfix="stay"]'); const a2 = await until(page, () => read(page), t => /이어 묵는 방/.test(t.box)); rec('⑤-3 [연박 맞음으로 바꾸기] → 다시 투숙 중 · 누가 언제', a2.btn === '실제 퇴실' && /확정/.test(a2.box), JSON.stringify(a2));
      await page.clock.runFor(1500); await win(page, '06'); await page.click('#dlgBody [data-stayfix="stay"]'); const a6 = await until(page, () => read(page), t => /이어 묵는 방/.test(t.box)); rec('⑤-4 순수 퇴실 방 [연박 맞음] → 투숙 중', a6.btn === '실제 퇴실', JSON.stringify(a6));
      rec('⑧ 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); }
    { const { ctx, page, log } = await start(b, { role: 'hk', auth: { dept: 'HK', role: 'staff', allowed: ['HK'], name: '시험메이드', bld: 'main' }, w: 390, h: 844, me: '시험메이드' });
      const cards = await until(page, () => page.evaluate(ids => ids.map(i => { const e = [...document.querySelectorAll('button')].find(z => z.offsetParent && [z.dataset.id, z.dataset.room, z.dataset.sprec].includes(i)); let c = e; const no = i.slice(-4); while (c && !(c.textContent.includes(no) && /청소|재실/.test(c.textContent))) c = c.parentElement; return c ? c.innerText.replace(/\s+/g, ' ') : ''; }), ['01', '02', '03'].map(id)), v => v[0] && v[2]);
      if (SHOT) await page.screenshot({ path: SHOT + '/maid.png', fullPage: true });
      rec('⑥ 룸메이드 「내 방」: 재실 카드로(퇴실 기다림 아님) · 객실청소 방은 퇴실 카드', /재실/.test(cards[0]) && /전체/.test(cards[1]) && !/퇴실/.test(cards[0] + cards[1]) && /퇴실/.test(cards[2]), JSON.stringify(cards));
      rec('⑧-2 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); }
    { const { ctx, page } = await start(b, { role: 'hk', auth: { dept: 'HK', role: 'head', head: true, allowed: ['HK'], bld: 'main' } }); const w = await win(page, '01');
      rec('⑦ 키핑 부서장 객실 창: 까닭은 보이고 확정 단추 · 성함은 없음', /이어 묵는 방으로 봅니다/.test(w.box) && !w.btn && /프론트가 확정/.test(w.box) && !/가짜/.test(w.g), JSON.stringify(w)); await ctx.close(); }
  } catch (e) { rec('시험이 끝까지 돌지 못함', false, e.stack); } finally { await b.close(); }
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL', R.length); process.exit(R.every(Boolean) ? 0 : 1);
})();
