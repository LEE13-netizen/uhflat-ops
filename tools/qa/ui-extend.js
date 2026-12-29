// [연장]한 방(2026-12-29 대표 지시 602): 누르면 투숙 중(연박)이 되어 「청소 · 재실」 표 재실 줄 · 룸메이드 할 일 · 객실 창에 재실 정비로 나온다. 예전에는 "오늘 청소 없음"으로 목록에서 사라졌다
//   ① 예약표(퇴실 / 퇴실·입실) × 청소표(객실청소 · 재실 · 전체 · 없음) × 누름 · 취소 ② 오늘 들어올 예약이 있으면 한 번 묻는다 ③ [청소 X]여도 표에 남음 ④ 룸메이드 카드 → 시작 ④-3 단추 목록 = 보통 재실 방 + [연장 취소](표 · 객실 창 · 메이드 · 부서장, 요청 없음 / 있음 / 시작 뒤) ⑤ 완료한 뒤 [연장 취소]는 막음 ⑥ 퇴실 완료 기록이 먼저 ⑦ 숫자
//   서버 함수는 화면 안 가짜(운영 · 시험 DB 연결 없음), 이름은 모두 지어낸 값. SS_SHOT = 그림을 둘 폴더
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 420)}`); };
const D = '2026-12-02', F = '10', id = n => 'main-' + F + n, SHOT = process.env.SS_SHOT || '', TI = '퇴실·입실';
const ROOMS = {
  '01': { stay: '퇴실', ck: '객실청소', a: '가짜하나' }, '02': { stay: '퇴실', ck: '재실청소', a: '가짜둘' }, '03': { stay: '퇴실', ck: '전체재실', a: '가짜셋' }, '04': { stay: '퇴실', ck: '', a: '가짜넷' },
  '05': { stay: TI, ck: '객실청소', a: '가짜다섯', b: '가짜새손님' }, '06': { stay: TI, ck: '재실청소', a: '가짜여섯', b: '가짜여섯', svc: 'ext' }, '07': { stay: TI, ck: '전체재실', a: '가짜일곱', b: '가짜일곱', svc: 'ext' }, '08': { stay: TI, ck: '', a: '가짜여덟', b: '가짜여덟둘' },
  '09': { stay: '퇴실', ck: '객실청소', a: '가짜아홉', svc: 'ext', co: 1 }, '10': { stay: '연박', ck: '재실청소', a: '가짜열' } };
async function start(b, o = {}) {
  const x = await boot(b, Object.assign({ busy: false, time: D + 'T10:00:00+09:00' }, o)), page = x.page;
  await page.evaluate(async ([D, F, ROOMS, me]) => {
    const g = window.__guardRole; window.__guardRole = 'MG';
    const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D], by = { uid: 'u-f', name: '이프론', role: 'FO', at: Date.now() - 60000 };
    const add = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }, sp = {};
    day.cleanSheet = Object.assign({}, day.cleanSheet); day.assign = Object.assign({}, day.assign);
    for (const n in ROOMS) { const id = 'main-' + F + n, r = ROOMS[n]; P.rooms[id] = Object.assign({ b: 'main', no: F + n, type: '가짜 타입' }, P.rooms[id]);
      day.rooms[id] = { stay: r.stay, clean: r.stay === '연박' ? '재실청소' : '객실청소', flags: [], day: 1, sameDayIn: /입실$/.test(r.stay) }; if (r.ck) day.cleanSheet[id] = r.ck; else delete day.cleanSheet[id]; if (me) { day.assign[id] = me; if (['06', '07', '10'].includes(n)) day.requests = Object.assign({}, day.requests, { [id]: { from: '11:00', to: '13:00' } }); }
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
const rowOf = (page, n) => page.evaluate(i => { const e = document.querySelector(`#view tr[data-ctrow="${i}"]`); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, id(n));
const svcGo = async page => { await shut(page); await goTab(page, 'svc'); await page.waitForTimeout(250); };
const act = (page, a, n) => page.evaluate(([a, i]) => { const e = document.querySelector(`#view [data-svc="${a}"][data-id="${i}"]`) || document.querySelector(`#dlgBody [data-svc="${a}"][data-id="${i}"]`); if (!e) return false; e.click(); return true; }, [a, id(n)]);
// 한 방에 붙은 단추 · 칸 목록(이름 · 동작, 호수는 지움) — 보통 재실 방(1010)과 견준다
const keys = (page, sel, n) => page.evaluate(([sel, i, no]) => { const E = [...document.querySelectorAll(sel)].flatMap(r => [...r.querySelectorAll('button, input, select, a')]); return [...new Set(E.filter(e => e.offsetParent).map(e => [e.dataset.svc || Object.keys(e.dataset).filter(k => !/^(id|room|k|sv|rl|pw)$/.test(k)).sort().join('+') || e.id || e.className, e.textContent, e.placeholder || ''].join('|').split(i).join('#').split(no).join('#').replace(/\d{1,2}:\d\d/g, 't').replace(/\s+/g, ' ').trim()))].sort(); }, [sel, id(n), F + n]);
// 다른 것은 [연장 취소]와, 예약이 둘인 방의 [오늘 들어올 손님 보기](gside)뿐
const same = (e, o) => { const x = e.filter(k => !o.includes(k)), m = o.filter(k => !e.includes(k)); return { ok: !m.length && x.every(k => /^(unext|edit|gside)\|/.test(k)), extra: x, miss: m, n: o.length }; };
// [⋯]를 열어 그 안의 [연장 취소] 단추 이름을 읽고 닫는다
const more = async (page, n) => { await act(page, 'edit', n); await page.waitForTimeout(120); const t = await page.evaluate(i => { const e = document.querySelector(`#view tr.ctmedr [data-svc="unext"][data-id="${i}"]`); return e ? e.textContent.trim() : ''; }, id(n)); await act(page, 'close', n); await page.waitForTimeout(120); return t; };
const CT = n => `#view tbody[data-ctroom="${id(n)}"]`;
const doc = (page, n) => page.evaluate(k => OPS.Store.get('roomSvc', k), D + '__' + id(n));
const warnTxt = page => page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].find(x => x.id !== 'dlg'); return d ? d.innerText.replace(/\s+/g, ' ') : ''; });
const press = async (page, n) => { await act(page, 'edit', n); await page.waitForTimeout(150); const t = await page.evaluate(i => { const e = document.querySelector(`#view [data-svc="ext"][data-id="${i}"]`); return e ? e.textContent.trim() : ''; }, id(n)); await act(page, 'ext', n); await page.waitForTimeout(250); return { t, w: await warnTxt(page) }; };
(async () => {
  const b = await chromium.launch();
  try {
    { const { ctx, page, log } = await start(b); await svcGo(page);
      if (SHOT) await page.locator('#ctCard').screenshot({ path: SHOT + '/ct-before.png' });
      const B0 = {}; for (const n in ROOMS) B0[n] = await rowOf(page, n);
      const k0 = await (async () => { await floor(page); return kpi(page); })(); await svcGo(page);
      const P = {}; for (const n of ['01', '02', '03', '04']) P[n] = await press(page, n);
      rec('① 순수 퇴실 방: 단추 이름은 "연장", 묻지 않고 바로', Object.values(P).every(p => p.t === '연장' && !p.w), JSON.stringify(P));
      const ts = await page.evaluate(() => document.body.innerText.includes('재실로 옮겼습니다 — 정비 요청이 있으면 [요청 입력]')); rec('①-3 누른 뒤 한 줄: 다음 할 일', ts, ts);
      const p5 = await press(page, '05'); rec('② 오늘 들어올 예약이 있는 방은 한 번 묻는다', /오늘 들어올 예약이 있습니다 — 새 손님 방을 먼저 정해 주세요/.test(p5.w) && !((await doc(page, '05')) || {}).ext, p5.w);
      await page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].find(x => x.id !== 'dlg'); [...d.querySelectorAll('button')].find(x => /그래도/.test(x.textContent)).click(); }); await page.waitForTimeout(300);
      const p8 = await press(page, '08'); await page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].find(x => x.id !== 'dlg'); if (d) [...d.querySelectorAll('button')].find(x => /취소|닫기/.test(x.textContent)).click(); }); await page.waitForTimeout(200);
      rec('②-2 묻는 창에서 [취소]하면 그대로 퇴실', /들어올 예약/.test(p8.w) && !((await doc(page, '08')) || {}).ext && /퇴실/.test(await rowOf(page, '08')), p8.w);
      await svcGo(page); const A = {}; for (const n in ROOMS) A[n] = await rowOf(page, n);
      const X = {}; for (const n of ['01', '02', '03', '04', '05', '06', '07', '09']) X[n] = await more(page, n);   // 603: [연장 취소]는 [⋯] 안
      const kind = { '01': /재실/, '02': /재실/, '03': /전체/, '04': /재실/, '05': /재실/, '06': /재실/, '07': /전체/ };
      rec('① 연장한 방은 사라지지 않고 재실 줄로 · 종류 = 청소표(없거나 객실청소면 재실) · 「연장」 꼬리표 · [연장 취소]', Object.keys(kind).every(n => kind[n].test(A[n]) && /연장/.test(A[n]) && X[n] === '연장 취소' && !/퇴실|당일|다름/.test(A[n])), JSON.stringify(A));
      rec('①-2 요청 입력 전이어도 표에 남고 다음 할 일 = [요청 입력](보통 재실 방과 같음)', /요청 입력/.test(A['01']) && !/퇴실 전|기다림/.test(A['01']), A['01']);
      rec('⑥ 퇴실 완료 기록이 있는 방은 그 기록이 먼저(퇴실 청소 줄, 사라지지 않음)', /퇴실 완료/.test(A['09']) && /청소 시작/.test(A['09']) && !/연장 취소/.test(X['09']), A['09']);
      if (SHOT) await page.locator('#ctCard').screenshot({ path: SHOT + '/ct-after.png' });
      const lg = (await doc(page, '01')).log[0].act; rec('기록 글은 "연장("으로 시작(채팅 자동 글 규칙 0075)', /^연장\(/.test(lg) && !/청소 없음/.test(lg), lg);
      await floor(page); const k1 = await kpi(page), C = {}; for (const n of ['01', '03', '05', '06', '08', '09']) C[n] = await cell(page, n);
      rec('⑦ 배치도 「투숙 중」 · 숫자: 퇴실 5실 줄고 입실 1실 줄고 재실 5실 늘어남', ['01', '03', '05', '06'].every(n => /투숙 중/.test(C[n])) && !/투숙/.test(C['08'] + C['09']) && k1['퇴실'] === k0['퇴실'] - 5 && k1['입실'] === k0['입실'] - 1 && k1['재실'] >= k0['재실'] + 5, JSON.stringify([k0, k1, C]));
      const t5 = await until(page, () => tip(page, '05'), t => /가짜다섯/.test(t)); rec('⑦-2 커서 카드 성함 = 지금 묵는 손님', /가짜다섯/.test(t5) && !/새손님/.test(t5), t5);
      const w1 = await win(page, '01'), w5 = await win(page, '05'); const steps = await page.evaluate(() => document.querySelector('#dlgBody .stepw').innerText.replace(/\s+/g, ' ')); if (SHOT) await page.locator('#dlg').screenshot({ path: SHOT + '/win-05.png' });
      rec('⑦-3 객실 창: 투숙 중 — 연장한 방 · 재실 단계 · 묵는 손님 · 들어올 예약 경고는 그 방만', /투숙 중 — 연장한 방/.test(w1.box) && !/들어올 예약/.test(w1.box) && /들어올 예약이 있던 방/.test(w5.box) && /투숙 중 손님/.test(w5.g) && /가짜다섯/.test(w5.g) && /재실/.test(steps) && !w5.ci, JSON.stringify([w1.box, w5, steps]));
      await svcGo(page); await page.evaluate(async ([D, i]) => { const s = await OPS.Store.get('roomSvc', D + '__' + i); await OPS.Svc.replyRefuse(D, i, s, { name: '이프론', uid: 'u-f', role: 'FO' }, ''); }, [D, id('02')]); await page.waitForTimeout(400);
      // ④-3 보통 재실 방(1010)과 견줌 — 요청 없음 → 요청 있음. 1003 = 레이트 · 우선을 넣어 둔 뒤 연장한 방
      const Q = {}; const put = (n, f, o) => page.evaluate(async ([D, i, f, o]) => { await OPS.Svc[f](D, i, await OPS.Store.get('roomSvc', D + '__' + i), { name: '이프론', uid: 'u-f', role: 'FO' }, o); }, [D, id(n), f, o]);
      Q.none = same(await keys(page, CT('01'), '01'), await keys(page, CT('10'), '10')); await win(page, '10'); const o0 = await keys(page, '#dlgBody', '10'); await win(page, '01'); Q.winNone = same(await keys(page, '#dlgBody', '01'), o0); await shut(page);
      await put('03', 'late', '14:00'); await put('03', 'prio', '15:30'); for (const n of ['01', '03', '10']) await put(n, 'request', { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }); await page.waitForTimeout(400); const r3 = await rowOf(page, '03'), r10 = await rowOf(page, '10');
      Q.req = same(await keys(page, CT('01'), '01'), await keys(page, CT('10'), '10')); await win(page, '10'); const o1 = await keys(page, '#dlgBody', '10'); await win(page, '01'); Q.winReq = same(await keys(page, '#dlgBody', '01'), o1); await svcGo(page);
      rec('④-3 프론트: 표 · 객실 창의 단추 목록 = 보통 재실 방 + [연장 취소](요청 없음 · 있음)', Object.values(Q).every(q => q.ok && q.n > 3) && Object.values(Q).every(q => q.extra.length === 1), JSON.stringify(Q));
      rec('④-4 연장 전에 넣은 레이트 · 우선은 재실 줄에 남지 않음 · 요청 시간 · [청소 시작]은 그대로', /11:00~13:00/.test(r3) && /청소 시작/.test(r3) && !/14:00|15:30|레이트|우선/.test(r3) && /청소 시작/.test(r10), r3);
      const r2 = await rowOf(page, '02'); rec('③ 손님이 청소를 원하지 않아 [청소 X]여도 표에 남음', /청소 X/.test(r2) && /연장/.test(r2), r2);
      for (const n of ['01', '05']) { await act(page, 'edit', n); await page.waitForTimeout(120); await act(page, 'unext', n); await page.waitForTimeout(300); } const u1 = await rowOf(page, '01'), u5 = await rowOf(page, '05');
      rec('① [연장 취소] 1번 → 원래 퇴실 줄 그대로', [['01', u1], ['05', u5]].every(([n, t]) => /퇴실/.test(t) && !/연장 취소/.test(t) && t === B0[n]), [B0['01'], u1, B0['05'], u5].join(' / '));
      await page.evaluate(async ([D, i]) => { const g = window.__guardRole; window.__guardRole = 'HK'; const s = await OPS.Store.get('roomSvc', D + '__' + i); await OPS.Svc.done(D, i, s, { name: '시험메이드', uid: 'u-h', role: 'HK' }, 0, 0, { kind: '전체재실', rtype: '' }); window.__guardRole = g; }, [D, id('03')]); await page.waitForTimeout(400);
      const w3 = await win(page, '03'); await act(page, 'unext', '03'); await page.waitForTimeout(300); const d3 = await doc(page, '03'); rec('⑤ 재실 청소를 완료한 뒤 [연장 취소]는 막음(입실 가능으로 읽히지 않게)', !!d3.ext && !!d3.done, JSON.stringify(w3.box));
      // 604: 메이드가 카드의 [취소]로 완료를 되돌리면(같은 저장 함수) 프론트의 [연장 취소]가 풀린다
      const bk = await page.evaluate(async ([D, i]) => { const g = window.__guardRole; window.__guardRole = 'HK'; try { const s = await OPS.Store.get('roomSvc', D + '__' + i), me = { name: '시험메이드', uid: 'u-h', role: 'HK' }, b = OPS.Svc.backOf({ id: i, type: 'stay', s }, me, false); if (!b || b.stop) return 'stop ' + JSON.stringify(b); await OPS.Svc.back(D, i, s, me, b); return ''; } catch (e) { return e.message; } finally { window.__guardRole = g; } }, [D, id('03')]); await page.waitForTimeout(400);
      const d4 = await doc(page, '03'); await act(page, 'unext', '03'); await page.waitForTimeout(300); const d5 = await doc(page, '03'); rec('⑤-2 메이드가 완료를 [취소]하면 프론트의 [연장 취소]가 됨', !bk && !!d4.ext && !d4.done && !d5.ext && !d5.done, bk || JSON.stringify([!!d4.ext, !!d4.done, !!d5.ext]));
      rec('⑧ 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); }
    { const { ctx, page, log } = await start(b, { role: 'hk', auth: { dept: 'HK', role: 'staff', allowed: ['HK'], name: '시험메이드', bld: 'main' }, w: 390, h: 844, me: '시험메이드' });
      const card = n => page.evaluate(i => { const e = document.querySelector(`.fslist [data-fsrow="${i}"]`); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, id(n));
      const c7 = await until(page, () => card('07'), t => t), c6 = await card('06'), c5 = await card('05'); if (SHOT) await page.screenshot({ path: SHOT + '/maid.png', fullPage: true });
      rec('④ 룸메이드 할 일: 연장한 방 = 재실 카드 · [▶ 시작] · 「연장」 / 연장 안 한 방은 퇴실 카드', /전체/.test(c7) && /재실/.test(c6) && /시작/.test(c6) && /연장/.test(c6) && !/기다림|퇴실/.test(c6 + c7) && /퇴실/.test(c5), JSON.stringify([c5, c6, c7]));
      const MC = n => `#fsView [data-fsrow="${id(n)}"]`, m0 = same(await keys(page, MC('06'), '06'), await keys(page, MC('10'), '10'));
      await page.evaluate(i => document.querySelector(`.fslist [data-fsrow="${i}"] [data-svc="start"]`).click(), id('10')); await page.waitForTimeout(400); await shut(page);
      await page.evaluate(i => document.querySelector(`.fslist [data-fsrow="${i}"] [data-svc="start"]`).click(), id('06')); await page.waitForTimeout(400); const d6 = await doc(page, '06'); rec('④-2 메이드가 [▶ 시작]을 누를 수 있음', !!d6.start && !!d6.ext, JSON.stringify(d6.start));
      await shut(page); await page.waitForTimeout(200); const m1 = same(await keys(page, MC('06'), '06'), await keys(page, MC('10'), '10')); rec('④-5 메이드 카드 단추 목록 = 보통 재실 방(시작 전 · 뒤)', [m0, m1].every(q => q.ok && q.n > 1 && !q.extra.length), JSON.stringify([m0, m1]));
      rec('⑧-2 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close(); }
    { const { ctx, page, log } = await start(b, { role: 'hk', auth: { dept: 'HK', role: 'head', head: true, allowed: ['HK'], bld: 'main' }, me: '시험메이드' }); await svcGo(page);
      const h0 = same(await keys(page, CT('06'), '06'), await keys(page, CT('10'), '10')); await win(page, '10'); const o = await keys(page, '#dlgBody', '10'); await win(page, '06'); const h1 = same(await keys(page, '#dlgBody', '06'), o);
      rec('④-6 키핑 부서장: 표 · 객실 창(담당 · 린넨 · 시작) = 보통 재실 방, [연장 취소]는 없음', [h0, h1].every(q => q.ok && q.n > 2 && !q.extra.some(k => /^unext/.test(k))), JSON.stringify([h0, h1])); await ctx.close(); }
  } catch (e) { rec('시험이 끝까지 돌지 못함', false, e.stack); } finally { await b.close(); }
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL', R.length); process.exit(R.every(Boolean) ? 0 : 1);
})();
