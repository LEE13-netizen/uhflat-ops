// 0051 청소표 객실구분 표시 시험(2026-12-09, 대표 결정 115 = 가 · 지적 "1ct 타입 들어가 있는게 실 청소표엔 없거든") — js/app.js sheetTypeOf · ctTypeShort
//   그날 문서에 cleanType(청소표 객실구분, 시트 글자 그대로)이 있으면 「청소 · 재실」 표 타입 칸에 그 글자 그대로(줄이지 않음),
//   2026-12-11 대표 지적("청소표 1Ct정리 왜 안되었는지 ? 현재 청소표랑 맞춰서 타입 넣어야함"): 그날 객실구분이 없으면 ① 전날 청소표 객실구분 ② 예약표 긴 이름을 청소표 꼴로 줄임
//   ("1C type… (2인실)" → "C(2인실)", OPS.SeochoCT.typeLabel — 내일 청소표 자동 생성과 같은 함수). "1C t" 같은 잘린 글자가 나오지 않는다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', NOW = Date.parse(`${D}T10:10:00+09:00`);
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, out = Object.keys(rooms).filter(id => /^main-/.test(id) && (rooms[id].stay === '퇴실' || rooms[id].stay === '퇴실·입실'));   // 표는 한 동씩 — 본관 방으로
const A = out[0], B = out[1], C = out[2], D0 = '2026-12-01';
const sd = JSON.parse(JSON.stringify(seed));
sd.property.main.rooms[A].type = '1C type. FLAT STUDIO+ (2인실)\n[Main Building] Standard Double'; sd.property.main.rooms[B].type = '1C type. FLAT STUDIO+ (2인실)\n[Main Building] Standard Double';
sd.property.main.rooms[C].type = '1C type. FLAT STUDIO+ (2인실)\n[Main Building] Standard Double';
sd.roomDays[D].cleanSheet = { [A]: '객실청소', [B]: '객실청소', [C]: '객실청소' }; sd.roomDays[D].cleanType = { [A]: '1C' };
sd.roomDays[D0] = Object.assign({ date: D0, rooms: {} }, sd.roomDays[D0] || {}, { cleanType: Object.assign({}, (sd.roomDays[D0] || {}).cleanType || {}, { [C]: 'B-1(4인실)' }) });   // 전날 청소표 객실구분(객실 정보와 달라도 청소표가 맞음)
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, sd);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(900);
  const ty = id => p.evaluate(id => { const tr = document.querySelector(`#ctCard tr[data-ctrow="${id}"]`); const td = tr && [...tr.querySelectorAll('td.ctm')].find(x => x.querySelector('.ctty'));   /* 2026-12-19 결정 335: 앞에 당일 · 동 칸 */ return td ? td.textContent.replace(/\s+/g, ' ').trim() : null; }, id);
  const a = await ty(A), bb = await ty(B), cc = await ty(C);
  rec('① 청소표 객실구분이 있는 방: 타입 칸 = 시트 글자 그대로("1C")', a === '1C', a);
  rec('② 그날 · 전날 객실구분 없는 방: 예약표 긴 이름을 청소표 꼴로 줄임("C(2인실)", 잘린 "1C t" 아님)', bb === 'C(2인실)', bb);
  rec('③ 그날 객실구분 없고 전날 청소표에 있는 방: 전날 글자 그대로("B-1(4인실)")', cc === 'B-1(4인실)', cc);
  rec('④ 화면 오류 없음', errs.length === 0, errs.join(' | '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: 통과'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
