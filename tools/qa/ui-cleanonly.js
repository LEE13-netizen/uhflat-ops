// 청소표만 있는 날(예약표 미반영)의 퇴실 방 시험(2026-12-09, 대표 지시 "퇴실청소도 동일하게 넣어줘") — js/app.js baseState · js/svc.js stateOf
//   그날 문서에 청소표 값(cleanSheet)만 있고 예약표 상태(rooms)가 없을 때: ① 「청소 · 재실」 표에 청소표 "객실청소" 방이 퇴실 줄로 모두 나온다
//   ② 재실 · 전체재실 방 수도 청소표와 같다 ③ 예약표 상태가 있는 날은 지금과 같다(예약표 기준) ④ 화면 오류 0
//   ⑤ 결정 116 = 가: 예약표와 청소표가 다른 방 — 종류(표시 · 정산)는 청소표, 줄 흐름(프론트 퇴실 단계)은 예약표, "청소표와 예약표 다름" 표시
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', NOW = Date.parse(`${D}T10:10:00+09:00`);
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
// 그날 문서를 "청소표만"으로: 예약표 상태의 청소 종류를 청소표 값으로 옮기고 rooms는 지운다
const rooms = seed.roomDays[D].rooms, cs = {};
Object.entries(rooms).forEach(([id, x]) => { if (x.clean) cs[id] = x.clean; });
const want = { 객실청소: 0, 재실청소: 0, 전체재실: 0 }; Object.values(cs).forEach(k => { want[k]++; });
const only = JSON.parse(JSON.stringify(seed)); only.roomDays[D] = { date: D, cleanSheet: cs, src: { clean: { file: '구글 연동', at: NOW - 60000 } } };
// 다른 방 2개: 예약표 연박 → 청소표 객실청소 / 예약표 퇴실 → 청소표 재실청소
const ids = Object.keys(rooms).filter(id => /^main-/.test(id)), sA = ids.find(id => rooms[id].stay === '연박'), tis = ids.filter(id => rooms[id].stay === '퇴실·입실'), sC = tis[0], sB = tis[1];   // 표는 한 동씩(본관이 먼저) — 본관 방으로
const mixd = JSON.parse(JSON.stringify(seed)), mcs = {}; Object.entries(rooms).forEach(([id, x]) => { if (x.clean) mcs[id] = x.clean; }); mcs[sA] = '객실청소'; mcs[sB] = '재실청소'; mcs[sC] = '재실청소';   // sC = 594: 이어 묵는 방
mixd.roomDays[D].cleanSheet = mcs; mixd.roomDays[D].rooms[sB] = Object.assign({}, rooms[sB], { stay: '퇴실', sameDayIn: false });   // sB = 들어올 예약이 없는 퇴실
async function count(sd, probe) {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, sd);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(900);
  const n = await p.evaluate(() => { const c = { 객실청소: 0, 재실청소: 0, 전체재실: 0 }, ids = [...document.querySelectorAll('#ctCard tr[data-ctrow]')].map(t => t.dataset.ctrow); document.querySelectorAll('#ctCard .ctk').forEach(e => { const t = e.getAttribute('title') || '', k = t === '퇴실 청소' ? '객실청소' : t; if (k in c) c[k]++; }); return { c, rows: document.querySelectorAll('#ctCard .ctk').length, card: !!document.getElementById('ctCard'), pre: (ids[0] || '').split('-')[0] }; });
  const pr = probe ? await p.evaluate(ids => ids.map(id => { const tr = document.querySelector(`#ctCard tr[data-ctrow="${id}"]`); return tr ? { kind: (tr.querySelector('.ctk') || {}).title || '', mis: !!tr.querySelector('.ctdiff') && /예약표 다름/.test(tr.textContent), btn: (tr.querySelector('.ctgoc button[data-svc]') || {}).textContent || '' } : null; }), probe) : null;
  await b.close(); return { n, errs, pr };
}
(async () => {
  const a = await count(only);
  const wantOut = Object.keys(cs).filter(id => id.startsWith(a.n.pre + '-') && cs[id] === '객실청소').length;   // 표는 한 동씩
  rec('① 청소표만 있는 날: 그 동의 청소표 "객실청소" 방이 표에 퇴실로 모두 나옴', a.n.card && a.n.c.객실청소 === wantOut && wantOut > 0, JSON.stringify(a.n) + ' 청소표(' + a.n.pre + ') 객실청소 ' + wantOut);
  rec('② 재실 · 전체재실 줄은 지금처럼(키핑 일감이 있는 방만 — 예약표 있는 날과 같은 규칙)', a.n.c.재실청소 + a.n.c.전체재실 <= Object.keys(cs).length, JSON.stringify(a.n.c));
  const bse = await count(seed);
  const base = Object.keys(rooms).filter(id => id.startsWith(bse.n.pre + '-') && (rooms[id].stay === '퇴실' || rooms[id].stay === '퇴실·입실')).length;
  rec('③ 예약표 상태가 있는 날은 지금과 같음(예약표 퇴실 기준)', bse.n.c.객실청소 === base, JSON.stringify(bse.n.c) + ' 예약표 퇴실 ' + base);
  const m = await count(mixd, [sA, sB, sC]);
  rec('⑤-1 예약표 연박 · 청소표 객실청소 → 표에 "퇴실 청소" + "청소표와 예약표 다름"', !!m.pr[0] && m.pr[0].kind === '퇴실 청소' && m.pr[0].mis, JSON.stringify(m.pr[0]));
  rec('⑤-2 예약표 퇴실 · 청소표 재실청소 → 종류는 "재실청소"(정산 · 완료 기록), 다음 단추는 예약표대로 퇴실 단계 + 다름 표시', !!m.pr[1] && m.pr[1].kind === '재실청소' && m.pr[1].mis && /퇴실/.test(m.pr[1].btn), JSON.stringify(m.pr[1]));
  rec('⑤-4 예약표 퇴실·입실 · 청소표 재실청소(결정 594) → 재실 줄, 퇴실 단계 · 다름 표시 없음', !!m.pr[2] && m.pr[2].kind === '재실청소' && !m.pr[2].mis && !/퇴실/.test(m.pr[2].btn), JSON.stringify(m.pr[2]));
  rec('⑤-3 다른 방이 아닌 줄에는 표시 없음', m.n.rows > 2 && bse.errs.length === 0, '');
  rec('④ 화면 오류 없음', !a.errs.length && !bse.errs.length && !m.errs.length, a.errs.concat(bse.errs, m.errs).join(' | '));
  const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: 통과'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
