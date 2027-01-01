// 2026-12-29 대표 지시 604 "메이드분들 실수로 체크하는경우 많은거같으니 상시 취소 가능하게" — 룸메이드 카드의 [취소](js/app.js fsBack · bkLine · bkBox, js/svc.js backOf · back)
//   ① 재실: 시작 → 완료 → [취소](청소 중, 시작 시각 그대로) → 적어 둔 린넨 그대로 [✔ 청소 완료] 1번 → 한 도장(두 번 세지 않음)  ② 퇴실: 시작 → 청소 완료 → 체크 끝 → [취소] 세 번 = 한 단계씩, 인스펙 답 · 린넨 그대로
//   ③ [손님 나감 ▶ 시작] 취소 = 퇴실 확인도 함께  ④ 다음 사람이 이어서 함(인스펙 · 입실 · 비번 업무) · 남이 누른 것 → 저장 안 함 + 까닭 + 요청 1번  ⑤ 두 기기: 옛 화면에서 눌러도 덮지 않음  ⑥ 오프라인: 그대로 · 실패 안내
//   ⑪ 손님 있음 · ⑫ 문제 알리기 · ⑬ 린넨 추가 기입도 카드에서 취소(내 것만)  ⑭ 부서장 표 · 객실 창도 같은 [취소]
//   ⑦ 잘못 눌림: 끌다가 · 같은 자리 1초 안 · 화면 읽기(자세히 0)는 통과  ⑧ 새로 고침 뒤에도 값 그대로  ⑨ 끝난 방: 맨 위 1실 + 접힌 칸  ⑩ 44px · 큰 단추와 떨어짐 · 넘침 0 · 영어  (취소 이력 이름 ↔ 채팅 자동 글 규칙 0075는 tools/qa/svc-stage-test.js ⑥)
// 못 보는 것: 실제 서버의 담당 검사(0101은 코드로만 확인) · 실제 휴대폰. 이름 · 항목은 지어낸 것
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02', SHOT = process.env.OUT || '', R = []; const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : n).replace(/\s+/g, ' ').slice(0, 320)}`); };
const errs = l => l.filter(x => /pageerror|^error/.test(x)), S1 = 'main-301', S2 = 'main-302', O1 = 'main-303', O2 = 'main-304', O3 = 'main-305', O4 = 'main-306';
const paint = async P => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await P.waitForTimeout(400); };
const login = async P => { await P.evaluate(() => {
  const q = { select() { return q; }, eq() { const p = Promise.resolve({ data: [{ user_id: 'u-m', name: '가메이드', active: true, role: 'staff', departments: { code: 'HK' } }, { user_id: 'u-h', name: '가부서장', active: true, role: 'dept_admin', home_b: 'main', departments: { code: 'HK' } }] }); return p; }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q }; window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: '가메이드', title: '룸메이드', lock() {} }; const n = document.getElementById('myName'); if (n) n.value = '가메이드'; }); await paint(P); };
const shut = async P => { await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await P.waitForTimeout(200); };
async function maid(b, o) {
  o = o || {}; const r = await open(b, Object.assign({ role: 'hk', mobile: true, realTap: true, time: D + 'T11:20:00+09:00' }, o)), P = r.page; await P.setViewportSize({ width: o.w || 390, height: 900 });
  await P.addInitScript(() => { window.claude = { use: async k => (k === 'user' ? { id: async () => 'u-m', me: async () => ({ name: '가메이드' }), isOwner: async () => false } : null) }; });   // 누른 사람 계정(실제 화면은 web/store-supabase.js가 준다)
  await P.evaluate(async ([D, S, O, en, cfg]) => { const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), p = (c, v) => localStorage.setItem(K + c, JSON.stringify(v)), rd = g('roomDays'), pr = g('property'), sv = {}, t = Date.now() - 36e5, f = { at: t, by: '가프론트', uid: 'u-f', role: 'FO' };
    const base = id => ({ date: D, roomId: id, propertyId: 'p1', updatedAt: t, asg: { to: 'u-m', name: '가메이드', at: t, by: '가부서장' }, hkAck: { at: t + 1, by: '가메이드', uid: 'u-m', role: 'HK' } });
    S.forEach(id => { rd[D].rooms[id] = { stay: '연박' }; sv[D + '__' + id] = Object.assign(base(id), { reply: Object.assign({ type: 'time', window: '11:00~13:00', kinds: ['정비'], items: '' }, f) }); });
    O.forEach((id, i) => { rd[D].rooms[id] = { stay: i === 3 ? '퇴실·입실' : '퇴실' };   /* O4 = 뒤에 입실 처리하는 방(613: 퇴실뿐인 방의 입실 기록은 예약이 빠진 것) */ sv[D + '__' + id] = Object.assign(base(id), i === 1 ? {} : { co: f }); });
    rd[D].cleanSheet = Object.assign({}, Object.fromEntries(S.map(id => [id, '재실청소'])), Object.fromEntries(O.map(id => [id, '객실청소']))); p('roomDays', rd); p('roomSvc', sv);
    if (cfg) { const H = window.OPS.HkInsp; let c = H.addItems({}, ['가짜 현관', '가짜 욕실', '가짜 비품'].join('\n').split('\n').map(x => ({ t: x, to: 'hk', when: 'all' }))).cfg; c = H.zoneFrom(c, c.items[0].id, '방'); const doc = H.forSave(c, null, { name: '가오너', uid: 'u-o' }, D); doc.on = true;
      const rooms = Object.fromEntries(S.concat(O).map(id => [id, { large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 }])); p('linenCfg', { [H.DOC]: doc, main: { sets: { 2: { large: 2, small: 2, bed: 1 } }, types: {}, short: {}, rsets: rooms } }); }
    localStorage.setItem('opsFrameUi:theme', 'day'); if (en) localStorage.setItem('opsFrameUi:lang', 'en'); }, [D, [S1, S2], [O1, O2, O3, O4], !!o.en, o.cfg !== false]);
  await boot(P); return r;
}
async function boot(P) { await P.reload(); await P.waitForTimeout(900); const k = P.locator('#lock button:visible', { hasText: /키핑|Housekeeping/ }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(400); } await login(P); await shut(P); await P.evaluate(() => { const n = document.querySelector('[data-fsasgok]'); if (n) n.click(); }); await P.waitForTimeout(600); }
const doc = (P, id) => P.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')) || {})[D + '__' + id] || {}, [D, id]);
const set = (P, id, f) => P.evaluate(async ([k, f]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const c = await window.OPS.Store.get('roomSvc', k), n = Object.assign({}, c, f); delete n.id; await window.OPS.Store.set('roomSvc', k, n); window.__guardRole = g || ''; }, [D + '__' + id, f]).then(() => P.waitForTimeout(400));
const card = (P, id) => P.evaluate(id => (((document.querySelector(`#fsView [data-fsrow="${id}"]`) || document.querySelector(`#fsView [data-fslast="${id}"]`)) || {}).innerText || '').replace(/\s+/g, ' '), id);
const wait1 = P => P.clock.fastForward(1200).then(() => P.waitForTimeout(80));   // 방금 누른 자리 막기(1초)를 지나서
const tap = async (P, sel) => { await wait1(P); await P.locator(sel).first().click(); await P.waitForTimeout(450); };
const back = (P, id) => tap(P, `[data-fsback="${id}"]`), toast = P => P.evaluate(() => ((document.getElementById('opsToast') || {}).textContent || '').trim());
const shot = async (P, n) => { if (SHOT) { await P.clock.fastForward(9000); await P.waitForTimeout(300); await P.evaluate(() => { const f = document.querySelector('.fslast, #fsView .fslist'); scrollTo(0, f.getBoundingClientRect().top + scrollY - 84); }); await P.screenshot({ path: `${SHOT}/fsundo-${n}.png` }); } };
const at = (h, m, x) => Object.assign({ at: Date.parse(`${D}T${h}:${m}:00+09:00`) }, x), ME = { by: '가메이드', uid: 'u-m', role: 'HK' }, HEAD = { by: '가부서장', uid: 'u-h', role: 'HK' };
// 635: 「끝난 방」은 누르지 않아도 펼쳐져 있다
const opened = async P => { const o = await P.evaluate(() => !!(document.querySelector('.fsfold') || {}).open); if (!o) rec('635 「끝난 방」이 처음부터 펼쳐져 있음', false); };
const N = x => (x.log || []).filter(l => /^청소 완료/.test(l.act)).length;

const jobs = {
  async stay(b) {
    const { page: P, log, ctx } = await maid(b); await shot(P, '1-before');
    await tap(P, `[data-fsrow="${S1}"] [data-svc="start"]`); await tap(P, '[data-lnpick="diff"]'); await tap(P, '[data-lnst="ln.large.1"]'); const s0 = await doc(P, S1);
    await tap(P, '[data-workend]'); let d = await doc(P, S1), c = await card(P, S1);
    rec('⑨ 재실 완료 → 목록 맨 위에 그 방 한 줄 + [취소](접힌 칸을 열지 않음) · 6초 띠는 없음', d.done && /301/.test(c) && /청소 완료/.test(c) && /되돌리기/.test(c) && await P.evaluate(() => { const u = document.getElementById('undoBar'); return !u || u.hidden; }), c);
    await shot(P, '2-done'); const ln0 = [d.done.large, d.done.small, d.done.pc, d.done.rc.large, d.done.lnc.m].join();
    await back(P, S1); let e = await doc(P, S1); c = await card(P, S1);
    rec('① [취소] 1번 → 청소 중(시작 시각 그대로) · 바로 [✔ 청소 완료] · 이력 "완료 취소"', !e.done && e.start.at === s0.start.at && e.log[0].act === '완료 취소' && /✔ 청소 완료/.test(c) && /시작/.test(c), c + ' / ' + await toast(P));
    await shot(P, '3-undone'); await boot(P); c = await card(P, S1); rec('⑧ 새로 고침 뒤에도 [✔ 청소 완료] · 적어 둔 린넨 그대로', /✔ 청소 완료/.test(c) && /바스 3/.test(c), c);
    await tap(P, `[data-fsagain="${S1}"]`); d = await doc(P, S1); rec('① 다시 1번에 완료 · 린넨 수 같음 · 도장 하나(완료 이력은 2줄, 취소 1줄)', d.done && [d.done.large, d.done.small, d.done.pc, d.done.rc.large, d.done.lnc.m].join() === ln0 && N(d) === 2, ln0);
    const sum = await P.evaluate(([D]) => window.OPS.HkLinen.snapFields(Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))).filter(x => x.date === D), null).hk.ln, [D]); rec('① 투입 합계 = 그 방 한 번만', sum.rooms === 1 && sum.large === 3, JSON.stringify(sum).slice(0, 80));
    await back(P, S1); await back(P, S1); d = await doc(P, S1); rec('① 두 번 취소 = 시작 전 · [▶ 시작]', !d.start && !d.done && d.log[0].act === '시작 취소' && /▶ 시작/.test(await card(P, S1)) && !/되돌리기/.test(await card(P, S1)), await card(P, S1));
    await tap(P, `[data-fsrow="${S1}"] [data-svc="start"]`); const v = await P.evaluate(() => [(document.querySelector('[data-lnst="ln.large.1"]') || {}).parentElement.innerText.replace(/\s+/g, ''), document.querySelector('.wkend').disabled].join()); rec('① 시작까지 취소한 방은 다시 시작하면 기록 창에 값이 채워짐(끝내기는 사람이)', /3/.test(v) && /false/.test(v), v);
    await shut(P); rec('재실 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async out(b) {
    const { page: P, log, ctx } = await maid(b); await tap(P, `[data-fsrow="${O1}"] [data-svc="start"]`); await tap(P, '[data-hkdirty]'); await tap(P, '[data-lnpick="std"]'); await tap(P, '[data-workend]');
    await tap(P, '[data-inspa^="bad."]'); const nt = P.locator('#dlg [data-inspnote]').first(); if (await nt.count()) await nt.fill('가짜 얼룩'); await tap(P, '[data-inspall]'); let d = await doc(P, O1), c = await card(P, O1), m0 = d.inspM;
    rec('② 퇴실: 체크 끝까지 → 카드에 "체크 끝 [취소]"', d.cleaned && d.cleaned.dirty && m0 && m0.bad.length === 1 && /체크 끝/.test(c) && /되돌리기/.test(c), c); await shot(P, '4-out');
    await back(P, O1); d = await doc(P, O1); c = await card(P, O1); rec('② 취소 1 = 체크만 뒤로(청소 끝 그대로)', d.cleaned && !d.inspM && /인스펙 ▶/.test(c) && /청소 완료/.test(c) && d.log[0].act === '인스펙 체크 취소', c);
    await tap(P, `[data-work="${O1}"]`); await tap(P, '[data-workend]'); d = await doc(P, O1); rec('② 인스펙 답 · 문제 글 그대로 다시 끝냄', d.inspM && JSON.stringify([d.inspM.bad, d.inspM.ok, d.inspM.all]) === JSON.stringify([m0.bad, m0.ok, m0.all]), JSON.stringify(d.inspM && d.inspM.bad));
    await back(P, O1); await back(P, O1); d = await doc(P, O1); c = await card(P, O1); rec('② 취소 2 = 청소 중 · 시작 그대로 · [✔ 청소 완료] 바로', !d.cleaned && d.start && d.log[0].act === '청소 끝 취소' && /✔ 청소 완료/.test(c), c);
    await tap(P, `[data-fsagain="${O1}"]`); d = await doc(P, O1); rec('② 다시 1번 = 청소 끝 · 더티룸 · 린넨 그대로 → 인스펙 단계', d.cleaned && d.cleaned.dirty === true && d.cleaned.large === 2 && await P.locator('#dlg .wkin').count() === 1, JSON.stringify(d.cleaned && d.cleaned.lnc)); await shut(P);
    // ③
    await tap(P, `[data-fsrow="${O2}"] [data-svc="hkcostart"]`); const w = P.locator('[data-warn="1"]'); if (await w.count()) await tap(P, '[data-warn="1"]'); await shut(P); d = await doc(P, O2); const had = d.co && d.start; await back(P, O2); d = await doc(P, O2); c = await card(P, O2);
    rec('③ [손님 나감 ▶ 시작] 취소 = 퇴실 확인 · 시작 둘 다 → 처음 카드', had && !d.co && !d.start && d.log[0].act === '손님 나감 · 시작 취소' && /손님 나감 ▶ 시작/.test(c) && /손님 있음/.test(c), c);
    rec('퇴실 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async next(b) {
    const { page: P, log, ctx } = await maid(b); const ST = at('10', '12', ME), CL = at('10', '41', ME), n0 = async id => (await doc(P, id)).log ? (await doc(P, id)).log.length : 0;
    await P.evaluate(() => { window.__sent = []; window.OPS.Chat = Object.assign(window.OPS.Chat || {}, { state: () => ({ on: true }), mount() {}, attach() {}, detach() {}, line() {} }); window.OPS.ChatData = { send: async (t, o) => { window.__sent.push([t, o]); return { id: 1 }; } }; });
    await set(P, O3, { start: ST, cleaned: CL, done: at('11', '02', HEAD) }); await opened(P); await back(P, O3);
    let t = await P.evaluate(() => document.querySelector('.fsbkq').innerText.replace(/\s+/g, ' ')), d = await doc(P, O3); await shot(P, '5-blocked');
    rec('④ 부서장이 인스펙을 마친 방: 저장 안 함 + 까닭 한 줄 + [부서장에게 요청]', d.done && /인스펙을 마쳤습니다 — 부서장에게 말해 주세요/.test(t) && /부서장에게 요청/.test(t), t);
    await tap(P, `[data-fsbkask="${O3}"]`); const sent = await P.evaluate(() => window.__sent); rec('④ 요청 1번 = 커맨드 센터 글 1개 · 그 동 부서장을 부름 · 대화로 고정(청소 요청으로 안 읽힘)', sent.length === 1 && /305호/.test(sent[0][0]) && /취소 부탁/.test(sent[0][0]) && sent[0][1].mentions.join() === 'u-h' && sent[0][1].parse.kind === 'chat' && /요청을 보냈습니다/.test(await P.evaluate(() => document.querySelector('.fsbkq').innerText)), JSON.stringify(sent));
    rec('④ 요청 뒤 요청 단추는 없음(두 번 안 보냄)', !await P.locator('[data-fsbkask]').count()); await tap(P, '[data-fsbkx]');
    await set(P, S2, { start: at('10', '12', { by: '나메이드', uid: 'u-x', role: 'HK' }) }); await back(P, S2); t = await card(P, S2); d = await doc(P, S2); rec('④ 남이 누른 시작: 바로 취소하지 않음(결정 35)', d.start && /다른 직원이 누른 것입니다/.test(t), t); await tap(P, '[data-fsbkx]');
    await set(P, S1, { start: ST, done: at('10', '50', Object.assign({ small: 0, large: 0, kind: '재실청소' }, ME)), vip: at('09', '00', HEAD), vipOk: at('11', '00', HEAD) }); await back(P, S1); t = await P.evaluate(() => (document.querySelector('.fsbkq') || {}).innerText || ''); d = await doc(P, S1); rec('④ VIP 인스펙까지 끝난 재실: 안 됨 + 까닭', d.done && d.vipOk && /VIP 인스펙을 마쳤습니다/.test(t), t); await tap(P, '[data-fsbkx]').catch(() => {});
    const co = at('10', '12', ME); await set(P, O4, { co, start: Object.assign({}, co, { at: co.at + 900 }), pwTask: 'pw__x' }); await back(P, O4); t = await card(P, O4); d = await doc(P, O4); rec('④ 비번 변경 업무가 이미 시설에 간 [손님 나감]: 프론트에 말함', d.co && d.start && /시설에 갔습니다 — 프론트에 말해 주세요/.test(t) && /프론트에 요청/.test(t), t); await tap(P, '[data-fsbkx]');
    await set(P, O4, { co, pwTask: null, start: ST, cleaned: CL, ci: at('11', '10', { by: '가프론트', uid: 'u-f', role: 'FO' }) }); await back(P, O4); rec('④ 프론트가 입실 처리한 방: 안 됨', (await doc(P, O4)).cleaned && /입실 처리했습니다/.test(await card(P, O4)), await card(P, O4)); await tap(P, '[data-fsbkx]');
    // ⑤ 두 기기: 이 화면은 "청소 끝"까지만 본 채, 서버에는 이미 부서장 인스펙이 있음
    await set(P, O4, { ci: null, start: ST, cleaned: CL }); await wait1(P); const k = D + '__' + O4;
    await P.evaluate(([k, X]) => { const S = window.OPS.Store.backend, mi = S.mergeIf; S.mergeIf = async function (c, i, p, x) { if (c === 'roomSvc' && i === k && !window.__raced) { window.__raced = 1; const g = window.__guardRole, a = Object.assign({}, await S.get(c, i), { insp: X, done: X }); delete a.id; window.__guardRole = 'MG'; await S.set(c, i, a); window.__guardRole = g || ''; } return mi.apply(S, arguments); }; }, [k, at('11', '15', HEAD)]);
    await back(P, O4); d = await doc(P, O4); t = await P.evaluate(() => document.getElementById('fsView').innerText.replace(/\s+/g, ' ')); rec('⑤ 그사이 부서장이 끝냄 → 덮지 않음 · 화면은 지금 상태와 까닭', d.done && d.cleaned && !(d.log || []).some(l => /취소$/.test(l.act)) && /인스펙을 마쳤습니다/.test(t), await toast(P));
    // ⑤ 응답만 잃음: 서버에는 취소됐는데 다시 누름 → 실패로 보이지 않음
    const same = await P.evaluate(async ([D, id, ST]) => { const S = window.OPS.Svc, key = D + '__' + id, a = { role: 'HK', uid: 'u-m', name: '가메이드' }, cur = { date: D, roomId: id, start: ST }; window.__guardRole = 'MG'; await window.OPS.Store.set('roomSvc', key, Object.assign({}, cur)); const x = { id, type: 'stay', s: cur }, b = S.backOf(x, a, false); await S.back(D, id, cur, a, b); try { const r = await S.back(D, id, cur, a, b); window.__guardRole = ''; return !r.start; } catch (e) { return String(e.message); } }, [D, S2, ST]); rec('⑤ 응답만 못 받고 다시 누름 = 성공으로', same === true, same);
    rec('이어서 한 뒤 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async guard(b) {
    const { page: P, log, ctx } = await maid(b, { cfg: false }); await wait1(P); const box = async s => { await P.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), s); await P.waitForTimeout(80); return P.locator(s).first().boundingBox(); };
    let q = await box(`[data-fsrow="${S1}"] .fsgo`); await P.mouse.move(q.x + 10, q.y + 10); await P.mouse.down(); await P.mouse.move(q.x + 60, q.y + 30, { steps: 4 }); await P.mouse.up(); await P.waitForTimeout(400); rec('⑦ 누른 채 끌다가 뗌 → 무시', !(await doc(P, S1)).start);
    await wait1(P); q = await box(`[data-fsrow="${S1}"] .fsgo`); const x = q.x + q.width / 2, y = q.y + q.height / 2; await P.mouse.click(x, y); await P.waitForTimeout(120); await P.mouse.click(x, y); await P.waitForTimeout(400); let d = await doc(P, S1); rec('⑦ 같은 자리 연타 → 시작만(완료로 넘어가지 않음)', d.start && !d.done, JSON.stringify((d.log || []).map(l => l.act)));
    // 완료하면 그 카드가 사라지고 같은 자리에 다음 방 단추가 올라온다
    await wait1(P); q = await box(`[data-fsrow="${S1}"] .fsgo`); const cx = q.x + q.width / 2, cy = q.y + q.height / 2, all0 = await P.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc').match(/"act":/g).length); await P.mouse.click(cx, cy); await P.waitForTimeout(500);
    await P.mouse.click(cx, cy); await P.waitForTimeout(400); const all1 = await P.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc').match(/"act":/g).length); d = await doc(P, S1); rec('⑦ 완료 뒤 같은 자리에 올라온 다른 방 단추: 1초 안에는 무시', d.done && all1 === all0 + 1, `${all0} → ${all1}`);
    await wait1(P); await P.evaluate(id => document.querySelector(`[data-fsrow="${id}"] [data-svc="start"]`).click(), S2); await P.waitForTimeout(400); rec('⑦ 화면 읽기 · 키보드 누름은 막지 않음', !!(await doc(P, S2)).start);
    rec('⑨ 기준표가 없는 때(기록 창 없음)도 [되돌리기]', /되돌리기/.test(await card(P, S2))); await back(P, S1); rec('① 기준표 없음: 취소 → [✔ 청소 완료]', !(await doc(P, S1)).done && /✔ 청소 완료/.test(await card(P, S1)), await card(P, S1));
    // ⑥ 오프라인
    await P.evaluate(() => { const S = window.OPS.Store.backend; S.__mi = S.mergeIf; S.mergeIf = async () => { throw new Error('TypeError: Failed to fetch'); }; }); await back(P, S1); rec('⑥ 오프라인: 기록 그대로 · 카드 그대로 · 실패 안내', !!(await doc(P, S1)).start && /되돌리기/.test(await card(P, S1)) && /끊겼습니다/.test(await toast(P)), await toast(P));
    await P.evaluate(() => { const S = window.OPS.Store.backend; S.mergeIf = S.__mi; }); await back(P, S1); rec('⑥ 연결되면 다시 1번', !(await doc(P, S1)).start);
    await set(P, O4, { co: null, ext: at('09', '30', { by: '가프론트', uid: 'u-f', role: 'FO' }), reply: { type: 'time', window: '11:00~13:00', kinds: ['정비'], items: '', at: Date.parse(D + 'T09:31:00+09:00'), by: '가프론트', role: 'FO' } }); await tap(P, `[data-fsrow="${O4}"] [data-svc="start"]`); await tap(P, `[data-fsrow="${O4}"] [data-svc="done"]`); await back(P, O4); d = await doc(P, O4); rec('⑥-2 [연장]한 방(602, 재실 줄)도 완료 → 취소 → 청소 중', d.ext && d.start && !d.done && d.log[0].act === '완료 취소', await card(P, O4));
    await P.evaluate(() => { window.OPS.Auth.uid = 'u-z'; window.OPS.Auth.name = '다메이드'; }); await set(P, S2, {}); rec('④ 담당이 아닌 방에는 [취소]가 없음', !await P.locator(`[data-fsback="${S2}"]`).count()); rec('막기 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async mine(b) {   // 5번: 내가 이 방에서 보낸 것(손님 있음 · 문제 알리기 · 린넨 추가)도 카드에서 취소
    const { page: P, log, ctx } = await maid(b, {}); let d, c;
    const un = async (id, k) => { await tap(P, `[data-fsun^="${k}|${id}|"]`); };
    await tap(P, `[data-fsrow="${O2}"] [data-svc="stillin"]`); c = await card(P, O2); rec('⑪ [손님 있음] 뒤 카드에 「손님 있음 알림 [취소]」', /손님 있음 알림/.test(c) && !!(await doc(P, O2)).stillIn, c); if (SHOT) await shot(P, '7-mine');
    await un(O2, 'still'); d = await doc(P, O2); c = await card(P, O2); rec('⑪ [취소] → 알림이 빠지고 단추가 처음대로 · 이력은 남음', !d.stillIn && d.log[0].act === '손님 있음 알림 취소' && d.log.some(z => z.act === '손님 아직 있음') && /손님 나감/.test(c) && !/손님 있음 알림/.test(c), d.log[0].act);
    await tap(P, `[data-fsrow="${O2}"] [data-svc="stillin"]`); await set(P, O2, { stillIn: at('09', '00', HEAD) }); rec('⑪ 남이 보낸 알림에는 [취소] 없음', !await P.locator(`[data-fsun^="still|${O2}"]`).count());
    // 문제 알리기
    const mk = f => P.evaluate(async ([id, f]) => { const t = await window.OPS.Core.createTask(Object.assign({ title: '301 물·배관', detail: '', room: '301', building: 'main', roomId: id, kind: 'repair', toDept: 'FM', category: '수도/배관', priority: '일반' }, f), { name: '가메이드', uid: 'u-m', role: 'HK' }); return t.id; }, [S1, f]).then(async v => { await P.waitForTimeout(400); return v; });
    const t1 = await mk({}); c = await card(P, S1); rec('⑫ 문제 알리기 뒤 카드에 그 업무 + [취소]', /물·배관/.test(c) && await P.locator(`[data-fsun="task|${S1}|${t1}"]`).count() === 1, c);
    await un(S1, 'task'); rec('⑫ [취소] → 시설 업무 「취소」 · 카드에서 빠짐', (await P.evaluate(id => window.OPS.Store.get('tasks', id), t1)).status === '취소' && !/물·배관/.test(await card(P, S1)));
    const t2 = await mk({}); await P.evaluate(async id => { const g = window.__guardRole; window.__guardRole = 'FM'; const t = await window.OPS.Store.get('tasks', id); await window.OPS.Core.move(Object.assign({ id }, t), '진행 중', { name: '가시설', uid: 'u-x', role: 'FM' }); window.__guardRole = g; }, t2); await P.waitForTimeout(400); c = await card(P, S1); rec('⑫ 시설이 이미 시작했으면 단추 없이 까닭만', /시설이 시작했습니다/.test(c) && !await P.locator(`[data-fsun="task|${S1}|${t2}"]`).count(), c);
    const t3 = await mk({ detail: '인스펙에서 알림' }); rec('⑫ 인스펙에서 만든 업무는 카드에 두지 않음(인스펙 창 · 결과에서 취소)', !await P.locator(`[data-fsun="task|${S1}|${t3}"]`).count());
    // 린넨 추가 기입: 내 줄만 빼고 남의 줄은 그대로 · 합계
    await set(P, S2, { start: at('10', '00', ME), done: Object.assign({ small: 2, large: 2 }, at('10', '40', ME)), lnAdd: [Object.assign({ large: 1 }, at('10', '50', HEAD))] });
    await P.evaluate(async ([D, id]) => { const k = D + '__' + id, s = await window.OPS.Store.get('roomSvc', k); await window.OPS.Svc.lnAdd(D, id, s, { name: '가메이드', uid: 'u-m', role: 'HK' }, { large: 3 }, Date.now()); }, [D, S2]); await P.waitForTimeout(400);
    await opened(P); const sum = () => P.evaluate(([D, id]) => window.OPS.HkLinen.addSum((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')) || {})[D + '__' + id]).large, [D, S2]), a0 = await sum(); if (SHOT) await shot(P, '8-mine-done');
    await un(S2, 'ln'); d = await doc(P, S2); rec('⑬ 끝난 방의 린넨 추가 기입 [취소] → 내 줄만 빠지고 합계도 줄어듦 · 완료는 그대로', a0 === 4 && await sum() === 1 && d.lnAdd.length === 1 && d.lnAdd[0].uid === HEAD.uid && !!d.done && /^린넨 추가 기입 취소 \(/.test(d.log[0].act), `${a0} → ${await sum()} · ${d.log[0].act}`);
    rec('⑪ 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async boss(b) {   // 6번: 부서장 표 · 객실 창도 같은 이름 [취소], 한 단계씩
    const { page: P, log, ctx } = await maid(b, { mobile: false, w: 1440 });
    await P.evaluate(() => Object.assign(window.OPS.Auth, { role: 'dept_admin', head: true, uid: 'u-h', name: '가부서장', title: '' })); const nm = await P.locator('#myName').count(); if (nm) await P.evaluate(() => { document.getElementById('myName').value = '가부서장'; });
    await set(P, S1, { start: at('10', '12', ME) }); await set(P, S2, { start: at('10', '12', ME), done: Object.assign({ small: 2, large: 2 }, at('10', '40', ME)) }); await set(P, O1, { start: at('10', '12', ME), cleaned: at('10', '40', ME) }); await paint(P);
    await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(700); 
    const h = async id => { await P.evaluate(id => { const e = document.querySelector(`#ctCard [data-svc="edit"][data-id="${id}"]`); if (e) e.click(); }, id); await P.waitForTimeout(350); return h0(id); }, h0 = id => P.evaluate(id => [...document.querySelectorAll('#view .hkbk')].filter(e => e.querySelector(`[data-id="${id}"], [data-fsback="${id}"]`)).map(e => e.innerText.replace(/\s+/g, ' ')).join('|'), id), H = { S1: await h(S1), S2: await h(S2), O1: await h(O1) };
    if (SHOT) { await h(S1); await P.evaluate(id => document.querySelector(`tr[data-ctrow="${id}"]`).scrollIntoView({ block: 'center' }), S1); await P.waitForTimeout(300); await P.screenshot({ path: `${SHOT}/fsundo-9-boss.png` }); }
    rec('⑭ 부서장 표: 시작 · 완료 · 청소 끝 모두 [⋯] 줄에 "시각 · 단계 [취소]"', /^10:12 시작 취소$/.test(H.S1) && /^10:40 청소 완료 취소$/.test(H.S2) && /^10:40 청소 완료 취소$/.test(H.O1), JSON.stringify(H)); rec('⑭ 예전 이름 [완료 취소]가 남지 않음', !await P.locator('#view button', { hasText: /^완료 취소$/ }).count());
    const cl = async (q, id) => { await h(id); await P.evaluate(q => document.querySelector('#view ' + q).click(), q); await P.waitForTimeout(600); };
    await cl(`[data-svc="undone"][data-id="${S2}"]`, S2); await cl(`[data-fsback="${O1}"]`, O1); await cl(`[data-fsback="${S1}"]`, S1); const x = await doc(P, S2), y = await doc(P, O1), z = await doc(P, S1);
    rec('⑭ 부서장은 메이드가 누른 것도 한 단계씩 취소', !x.done && !!x.start && !y.cleaned && !!y.start && !z.start && x.log[0].act === '완료 취소' && y.log[0].act === '청소 끝 취소' && z.log[0].act === '시작 취소', [x, y, z].map(q => q.log[0].act).join());
    await P.evaluate(i => { const e = document.createElement('button'); e.dataset.room = i; document.getElementById('view').append(e); e.click(); e.remove(); }, S2); await P.waitForTimeout(600); const w = await P.evaluate(() => (document.querySelector('#dlgBody .stepw') || {}).innerText || ''); rec('⑭ 객실 창에도 "10:12 시작 [취소]"', /10:12\s*시작\s*취소/.test(w), w);
    rec('⑭ 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async yday(b) {   // 635: 자정이 지난 뒤 · 어제 끝낸 방. 시계는 모두 정해 둔 시각
    const { page: P, log, ctx } = await maid(b, { time: D + 'T23:50:00+09:00' }), D2 = '2026-12-03', ST = at('10', '12', ME), DN = Object.assign({ small: 2, large: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1, kind: '재실청소', ln: 'std', rc: { small: 2, large: 2, mq: 1, pc: 2, dc: 1, m: 'std' }, lnc: { m: 'std', cnt: [], dev: [] } }, at('23', '40', ME)), today = id => D2 + '__' + id;
    await set(P, S1, { start: ST, done: DN }); await set(P, S2, { start: ST, done: DN }); await set(P, O1, { start: ST, cleaned: at('23', '30', ME) }); await set(P, O3, { start: ST, done: Object.assign({}, DN, HEAD) }); await set(P, O4, { start: ST });
    rec('⑮ 자정 전에는 「어제 끝낸 방」 없음(오늘 방은 오늘 목록에)', !await P.locator('[data-fsy="all"]').count() && await P.locator(`[data-fsback="${S1}"]`).count() > 0);
    await P.clock.fastForward(15 * 60e3); await P.waitForTimeout(900); if (!await P.evaluate(() => !!window.OPS.Auth)) { await login(P); await shut(P); }   /* 시험판은 저절로 새로 고쳐지면 가짜 로그인이 풀린다 */ await paint(P); let n = await P.locator('[data-fsy="all"]').innerText().catch(() => '');
    rec('⑮ 화면을 켠 채 자정이 지나면 「어제 끝낸 방」이 나옴', /어제 끝낸 방\s*\d/.test(n), n); await boot(P); n = await P.locator('[data-fsy="all"]').innerText().catch(() => ''); rec('⑮ 새로 고침 뒤에도 끝낸 3실(못 끝낸 방은 「어제 시작한 방」에)', /어제 끝낸 방\s*3/.test(n), n);
    if (SHOT) { await P.evaluate(() => document.querySelector('[data-fsy="all"]').scrollIntoView({ block: 'center' })); await P.screenshot({ path: `${SHOT}/fsundo-10-yday.png` }); }
    const all = async () => { await tap(P, '[data-fsy="all"]'); await P.waitForTimeout(500); }; await all(); const v = await P.evaluate(() => document.getElementById('fsView').innerText.replace(/\s+/g, ' ')); rec('⑮ 누르면 어제 내 방과 [되돌리기] · 오늘로 돌아가는 단추', /어제 방/.test(v) && /오늘 방/.test(v) && await P.locator(`[data-fsback="${S1}"]`).count() > 0, v.slice(0, 200));
    if (SHOT) { await P.evaluate(() => scrollTo(0, 0)); await P.screenshot({ path: `${SHOT}/fsundo-11-yopen.png` }); }
    await back(P, S1); let d = await doc(P, S1); rec('⑮ 어제 방 [되돌리기] → 어제 기록에서 완료만 빠짐(시작 그대로 · 이력은 남음) · 오늘 기록은 안 생김', !d.done && d.start.at === ST.at && d.log[0].act === '완료 취소' && !await P.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')) || {})[k], today(S1)), JSON.stringify(d.log[0]));
    await tap(P, `[data-fsagain="${S1}"]`); d = await doc(P, S1); rec('⑮ 다시 끝내면 어제 날짜에 남고 어제 화면 그대로', !!d.done && d.date === D && await P.locator(`[data-fsy="0"]`).count() === 1, d.date);
    // 오늘 손님이 들어왔거나 오늘 일이 시작된 방
    const tod = (id, f) => P.evaluate(async ([k, id, D2, f]) => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('roomSvc', k, Object.assign({ date: D2, roomId: id, propertyId: 'p1' }, f)); window.__guardRole = g || ''; }, [today(id), id, D2, f]);
    await tod(O1, { ci: { at: Date.now(), by: '가프론트', uid: 'u-f', role: 'FO' } }); await back(P, O1); let t = await P.evaluate(() => (document.querySelector('.fsbkq') || {}).innerText || ''); rec('⑮ 오늘 손님이 입실한 방은 되돌리지 않음 + 까닭', !!(await doc(P, O1)).cleaned && /입실 처리했습니다/.test(t), t); await tap(P, '[data-fsbkx]');
    await tod(S2, { start: Object.assign({}, ME, { at: Date.now() }) }); await back(P, S2); t = await P.evaluate(() => (document.querySelector('.fsbkq') || {}).innerText || ''); rec('⑮ 오늘 청소가 시작된 방은 되돌리지 않음 + 까닭', !!(await doc(P, S2)).done && /다음 일이 이미 시작/.test(t), t); await tap(P, '[data-fsbkx]');
    await back(P, O3); t = await P.evaluate(() => (document.querySelector('.fsbkq') || {}).innerText || ''); rec('⑮ 부서장이 끝낸 어제 방은 되돌리지 않음', !!(await doc(P, O3)).done && /인스펙을 마쳤습니다/.test(t), t);
    await tap(P, '[data-fsy="0"]'); rec('⑮ [오늘 방] → 오늘 목록', await P.locator('[data-fsy="all"]').count() === 1); rec('⑮ 화면 오류 0', !errs(log).length, errs(log).join(' / '));
    await P.clock.setFixedTime(new Date('2026-12-04T09:00:00+09:00')); await boot(P); rec('⑮ 이틀 전 방은 나오지 않음(결정 96 — 보기만)', !await P.locator('[data-fsy="all"]').count()); await ctx.close();
  },
  async slow(b) {   // 느린 망: 저장이 끝나기 전에 두 번 눌러도 한 단계만
    const { page: P, log, ctx } = await maid(b); await set(P, O1, { start: at('10', '12', ME), cleaned: at('10', '41', ME) });
    await P.evaluate(() => { const S = window.OPS.Store.backend, mi = S.mergeIf; window.__mi = 0; S.mergeIf = async function () { window.__mi++; await new Promise(r => { window.__go = r; }); return mi.apply(S, arguments); }; });
    await wait1(P); await P.locator(`[data-fsback="${O1}"]`).first().click(); await P.waitForTimeout(200); const dis = await P.locator(`[data-fsback="${O1}"]`).first().isDisabled(); await P.clock.fastForward(4000); await P.evaluate(id => { const x = document.querySelector(`[data-fsback="${id}"]`); x.disabled = false; x.click(); }, O1); await P.waitForTimeout(200);
    await P.evaluate(() => window.__go()); await P.waitForTimeout(500); const d = await doc(P, O1); rec('⑯ 느린 망에서 두 번 눌러도 저장 1번 · 한 단계만', dis && await P.evaluate(() => window.__mi) === 1 && !d.cleaned && !!d.start, JSON.stringify((d.log || []).map(l => l.act))); rec('⑯ 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close();
  },
  async look(b) {
    for (const [en, w] of [[false, 390], [false, 360], [true, 360]]) { const { page: P, log, ctx } = await maid(b, { en, w }); const ST = at('10', '12', ME), CL = at('10', '41', ME);
      await set(P, S1, { start: ST }); await set(P, S2, { start: ST, done: Object.assign({ small: 0, large: 0 }, CL) }); await set(P, O1, { start: ST, cleaned: CL }); await set(P, O3, { start: ST, cleaned: CL, done: at('11', '02', HEAD) }); await shot(P, `0-${en ? 'en' : 'ko'}${w}`); const lp = await P.evaluate(() => { const a = document.querySelector('.fslast .fsbx').getBoundingClientRect(), z = document.querySelector('#fsView .fsrow .fsgo').getBoundingClientRect(); return { right: Math.round(a.right), go: Math.round(z.left) }; }); rec(`⑩ ${en ? '영어' : '한국어'} ${w}px: 맨 위 한 줄의 [취소]는 첫 카드 큰 단추 바로 위에 오지 않음(왼쪽 열)`, lp.right <= lp.go, JSON.stringify(lp));
      await opened(P); await back(P, O3); await shot(P, `6-${en ? 'en' : 'ko'}${w}`);
      const g = await P.evaluate(() => { const B = [...document.querySelectorAll('#fsView .fsbx, #fsView .fsbkq button')].map(e => e.getBoundingClientRect()), o = []; document.querySelectorAll('#fsView .fsrow').forEach(r => { const a = r.querySelector('.fsbx'), z = r.querySelector('.fsgo'); if (a && z) { const p = a.getBoundingClientRect(), q = z.getBoundingClientRect(); o.push(Math.round(Math.max(q.left - p.right, p.top - q.bottom, q.top - p.bottom))); } });
        const h = [], t = document.createTreeWalker(document.getElementById('fsView'), 4); while (t.nextNode()) if (/[가-힣]/.test(t.currentNode.nodeValue) && !t.currentNode.parentElement.closest('[data-noi18n], [lang]')) h.push(t.currentNode.nodeValue.trim()); return { un: Math.min(...[...document.querySelectorAll('#fsView .fsbx.fsun')].map(e => e.getBoundingClientRect().height)), min: Math.min(...B.map(r => Math.min(r.height, r.width))), n: B.length, gap: Math.min(...o), over: document.documentElement.scrollWidth - innerWidth, ko: h }; });
      rec(`⑩ ${en ? '영어' : '한국어'} ${w}px: [되돌리기] 52px · [취소] 44px 이상 · 큰 단추와 8px 이상 · 넘침 0${en ? ' · 남은 한글 없음' : ''}`, g.n >= 4 && g.min >= 44 && g.un >= 52 && g.gap >= 8 && g.over <= 0 && (!en || !g.ko.length), JSON.stringify(g)); rec('⑩ 화면 오류 0', !errs(log).length, errs(log).join(' / ')); await ctx.close(); }
  }
};
(async () => {
  const b = await chromium.launch(), only = process.env.ONLY; await Promise.all(Object.entries(jobs).filter(([k]) => !only || only === k).map(([k, f]) => f(b).catch(e => rec(k + ' 중단', false, e.message)))); await b.close();
  const n = R.filter(x => !x).length; console.log(`== 카드 취소: ${R.length - n}/${R.length} 통과 ==`); process.exit(n ? 1 : 0);
})();
