// 2026-12-18 대표 결정 197 = 가 · 194 = 가(DB 규칙 0060) 화면 시험 — 「청소 · 재실」 표
//   ① 재실 요청 시간: OPS 값(roomSvc reply.at)과 청소표 값(roomDays.requests · requestsAt) 중 더 나중에 바뀐 쪽, 청소표가 나중이면 "청소표(나중에 바뀜)"
//   ② requestsAt 없는 옛 자료 · 청소표에서 지운 경우는 OPS 값 그대로(Ops 10기 확인) ③ 「오늘 청소표 메모 있음」 표시는 화면에서 뺌(2026-12-21 대표 지시, 서버 값 memoFlag는 그대로)
//   가짜 값만. 저장은 바꾸지 않는지(보여 줄 때만)도 본다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const base = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', NOW = Date.parse(`${D}T12:00:00+09:00`), H = 3600e3;
const rooms = base.roomDays[D].rooms, stays = Object.keys(rooms).filter(k => rooms[k].stay === '연박' && k.startsWith('main')).sort();
const OUT = Object.keys(rooms).filter(k => k.startsWith('main') && /퇴실/.test(rooms[k].stay || '')).sort()[0];
const [A, B, C, E] = stays;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const seed = JSON.parse(JSON.stringify(base));
const opsReply = (id, at) => ({ date: D, roomId: id, propertyId: 'main', reply: { type: 'time', window: '10:00~12:00', from: '10:00', to: '12:00', kinds: ['정비'], items: '', at, by: '프론트' }, updatedAt: at, log: [] });
seed.roomDays[D].cleanSheet = Object.assign({}, seed.roomDays[D].cleanSheet || {}, { [A]: '재실청소', [B]: '재실청소', [C]: '재실청소', [E]: '재실청소' });
seed.roomDays[D].requests = { [A]: { from: '13:00', to: '15:00' }, [B]: { from: '14:00', to: '16:00' }, [C]: { from: '15:00', to: '17:00' } };   // E = 청소표에서 지움
seed.roomDays[D].requestsAt = { [A]: NOW - 1 * H, [B]: NOW - 3 * H, [E]: NOW - 1 * H };   // C = 0060 전 자료(시각 없음)
seed.roomDays[D].memoFlag = { [A]: 1, [OUT]: 1 };   // 서버 값은 그대로 있어도 화면에는 안 보여야 함
seed.roomSvc = Object.assign({}, seed.roomSvc || {}, { [`${D}__${A}`]: opsReply(A, NOW - 2 * H), [`${D}__${B}`]: opsReply(B, NOW - 2 * H), [`${D}__${C}`]: opsReply(C, NOW - 2 * H), [`${D}__${E}`]: opsReply(E, NOW - 2 * H) });
seed.settings = { main: { stayPolicy: 'request', stayWin: '10:00~16:00' } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { localStorage.clear(); try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date(NOW) });
  const open = async role => { await p.goto('http://127.0.0.1:8765/local.html#' + role); await p.waitForTimeout(500); const k = p.locator('#lock button:visible', { hasText: role === 'fo' ? '프론트' : '키핑' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(400); await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(350); await p.locator('[data-tab="svc"]').filter({ visible: true }).first().click(); await p.waitForTimeout(600); };
  const rowOf = id => p.evaluate(id => { const tr = document.querySelector(`#ctCard tr[data-ctrow="${id}"]`); if (!tr) return null; const q = tr.querySelector('.ctreq'); let t = tr.textContent; const sub = tr.nextElementSibling; if (sub && sub.classList.contains('ctsub')) t += ' ' + sub.textContent; return { req: q ? q.textContent.trim() : '', auto: q ? q.dataset.auto || '' : '', text: t.replace(/\s+/g, ' ') }; }, id);
  await open('fo');
  const a = await rowOf(A), bb = await rowOf(B), c = await rowOf(C), e = await rowOf(E), o = await rowOf(OUT);
  rec('① 청소표 시간이 OPS 저장보다 나중 → 청소표 시간(13:00~15:00) · 표시 "청소표(나중에 바뀜)"', a && /13:00~15:00/.test(a.req) && a.auto === 'sheetNewer', JSON.stringify(a && { req: a.req, auto: a.auto }));
  rec('② OPS가 더 나중 → OPS 시간(10:00~12:00) 그대로 · 자동 표시 없음', bb && /10:00~12:00/.test(bb.req) && !bb.auto, JSON.stringify(bb && { req: bb.req, auto: bb.auto }));
  rec('③ 청소표 쪽 시각 없음(0060 전 자료) → OPS 그대로(적용한 날 뒤집히지 않음)', c && /10:00~12:00/.test(c.req) && !c.auto, JSON.stringify(c && { req: c.req, auto: c.auto }));
  rec('④ 청소표에서 시간을 지움(시각만 나중) + OPS 값 → OPS 그대로', e && /10:00~12:00/.test(e.req) && !e.auto, JSON.stringify(e && { req: e.req, auto: e.auto }));
  rec('⑤ 메모 있음 표시 없음(2026-12-21 대표 지시): memoFlag가 있는 재실 · 퇴실 방에도 「오늘 청소표 메모 있음」이 안 보임', a && o && !/메모 있음/.test(a.text) && !/메모 있음/.test(o.text) && !(await p.locator('#ctCard .ctshm').count()), `A ${/메모 있음/.test(a && a.text)} · 퇴실 ${/메모 있음/.test(o && o.text)}`);
  const hOf = id => p.evaluate(id => { const tr = document.querySelector(`#ctCard tr[data-ctrow="${id}"]`); return tr ? Math.round(tr.getBoundingClientRect().height) : -1; }, id);
  const hA = await hOf(A), hC = await hOf(C);
  rec('⑤-2 배열: 메모 있음 값이 있는 줄(A)과 없는 줄(C)의 높이가 같음(PC)', hA > 0 && Math.abs(hA - hC) <= 1, `A ${hA}px · C ${hC}px`);
  const stored = await p.evaluate(k => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); const v = d[k] || (d.docs || {})[k]; return v && v.reply ? v.reply.window : null; }, `${D}__${A}`);
  rec('⑥ 저장은 그대로(보여 줄 때만 고름): A 방 저장된 OPS 요청 = 10:00~12:00', stored === '10:00~12:00', stored);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
  const hAm = await hOf(A), hCm = await hOf(C);
  rec('⑦-2 배열: 휴대폰에서도 A · C 줄 높이 같음', hAm > 0 && Math.abs(hAm - hCm) <= 1, `A ${hAm}px · C ${hCm}px`);
  const am = await rowOf(A), wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  rec('⑦ 휴대폰 폭: 메모 있음 표시 없음 · 옆으로 넘치지 않음', am && !/메모 있음/.test(am.text) && wide <= 1, `메모 표시 ${/메모 있음/.test(am && am.text)} · 넘침 ${wide}px`);
  await p.setViewportSize({ width: 1366, height: 900 });
  await open('hk');
  const hk = (await p.locator('details.secd[data-sec="hk-s-todo"] .srow').allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
  const ha = hk.find(t => t.includes(' ' + A.split('-')[1])) || '', hb = hk.find(t => t.includes(' ' + B.split('-')[1])) || '';
  rec('⑧ 키핑 할 재실 청소도 같은 기준: A = 청소표 시간(13:00~15:00) · B = OPS 시간(10:00~12:00)', /13:00~15:00/.test(ha) && /10:00~12:00/.test(hb), `A "${ha.slice(0, 60)}" · B "${hb.slice(0, 60)}"`);
  rec('⑨ 화면 오류 없음', errs.length === 0, errs.join(' | '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: 통과'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
