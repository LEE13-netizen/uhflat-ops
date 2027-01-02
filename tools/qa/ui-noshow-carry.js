// 2026-12-23 재검수 A27(결정 467) + Ops 11기: 2박 이상 손님을 [노쇼] 처리하면 다음 날에도 노쇼로 이어 봄 · 띠와 막대의 입실 준비 수 같음
//   ① 입실일 [노쇼] 기록이 있는 연박 방(어제 · 이틀 전 입실) = 판 "노쇼 · 예약표 확인" ② 재실 수 · 재실 안내 대상 · 청소 목록에서 빠지고, 오늘 밤 공실로도 세지 않음(287)
//   ③ 객실 창 "예약표에서도 정리해 주세요" + [노쇼 취소] → 그 입실일 기록이 풀리고 판이 다시 "투숙 중" ④ 노쇼 기록이 없는 연박 · 늦게 온 손님([입실] 있음)은 그대로
//   ⑤ 12시 뒤 띠 「입실 준비 안 됨」 = 막대 「입실 준비」의 남은 수
const { open, chromium, go } = require('./ui-common.js'); const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 420)}`); };
const D = '2026-12-02', D1 = '2026-12-01', D2 = '2026-11-30', seed = JSON.parse(fs.readFileSync(process.env.S + '/data/seed.json', 'utf8')), rooms = seed.roomDays[D].rooms;
const ST = Object.keys(rooms).filter(k => /^main-/.test(k) && rooms[k].stay === '연박' && !rooms[k].ask).sort(), [A, B, C, E] = ST;
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch();
  const { page: p, log } = await open(b, { role: 'fo', time: D + 'T12:30:00+09:00' });
  const tile = id => p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); return e ? e.innerText.replace(/\s+/g, ' ') : null; }, id);
  const nums = () => p.evaluate(() => { const t = s => { const e = document.querySelector(s); return e ? (e.innerText.match(/\d+/g) || []).map(Number) : null; };
    return { stay: t('[data-bf="c-stay"]'), free: t('[data-bf="c-free"]'), note: (/재실 안내 안 보냄\s*(\d+)/.exec(document.getElementById('openbar').innerText) || [])[1] }; });
  await shut(p); await go(p, 'board'); await p.waitForTimeout(500); await shut(p); const n0 = await nums();
  await p.evaluate(([D1, D2, A, B, C]) => { const K = 'opsFrame:v1:', g = k => JSON.parse(localStorage.getItem(K + k) || '{}'), w = (k, v) => localStorage.setItem(K + k, JSON.stringify(v));
    const dy = g('roomDays'), base = d => dy[d] = Object.assign({ rooms: {} }, dy[d]); [D1, D2].forEach(base);
    [D1, D2].forEach(d => { dy[d].rooms = Object.assign({}, dy[d].rooms); });
    dy[D1].rooms[A] = { stay: '입실' }; dy[D1].rooms[B] = { stay: '연박', day: 1 }; dy[D2].rooms[B] = { stay: '입실' }; dy[D1].rooms[C] = { stay: '입실' }; w('roomDays', dy);
    const sv = g('roomSvc'), ns = { at: 1, by: '시험', role: 'FO' };
    sv[D1 + '__' + A] = { date: D1, roomId: A, ns }; sv[D2 + '__' + B] = { date: D2, roomId: B, ns }; sv[D1 + '__' + C] = { date: D1, roomId: C, ns, ci: { at: 2, by: '시험', role: 'FO' } }; w('roomSvc', sv); }, [D1, D2, A, B, C]);
  await p.reload(); await p.waitForTimeout(900); const pk = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pk.count()) { await pk.click(); await p.waitForTimeout(500); }
  await shut(p); await go(p, 'board'); await p.waitForTimeout(900); await shut(p);
  const t = {}; for (const [k, id] of [['A', A], ['B', B], ['C', C], ['E', E]]) t[k] = await tile(id);
  rec('① 어제 · 이틀 전 입실일에 [노쇼]한 방 = 판 "노쇼 · 예약표 확인"', /노쇼/.test(t.A) && /예약표 확인/.test(t.A) && /노쇼/.test(t.B), JSON.stringify(t));
  rec('④ 노쇼 없는 연박 · 늦게 와서 [입실]한 방은 "투숙 중" 그대로', /투숙/.test(t.C) && !/노쇼/.test(t.C) && /투숙/.test(t.E), JSON.stringify(t));
  const n1 = await nums();
  const row = await p.evaluate(() => OPS.CTX && 1);
  rec('② 재실 −2 · 재실 안내 안 보냄 −2 · 공실 수 그대로', n0.stay && n1.stay && n1.stay[0] === n0.stay[0] - 2 && +n1.note === +n0.note - 2 && JSON.stringify(n1.free) === JSON.stringify(n0.free) && row, JSON.stringify({ n0, n1 }));
  await p.evaluate(id => document.querySelector(`.rt[data-room="${id}"]`).click(), B); await p.waitForTimeout(500);
  const full = await p.evaluate(() => document.getElementById('dlg').innerText);
  const box = await p.evaluate(() => { const e = document.querySelector('#dlg .cibox'); return e ? e.innerText.replace(/\s+/g, ' ') + ' || ' + document.querySelector('#dlg .rs').innerText.replace(/\s+/g, ' ') : ''; });
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/nscarry.png' });
  await p.click('#dlg .cibox [data-nsdo="0"]'); await p.waitForTimeout(900); await shut(p); await p.waitForTimeout(300);
  const doc = await p.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[k] || {}).ns || null, D2 + '__' + B), tB = await tile(B);
  rec('③ 객실 창 "예약표에서도 정리해 주세요" + [노쇼 취소] → 이틀 전 기록이 풀리고 판 "투숙 중"', /예약표에서도 정리해 주세요/.test(box) && !/재실청소|재실 /.test(box.split(' || ')[1]) && /노쇼 처리한 방이라/.test(full) && !doc && /투숙/.test(tB) && !/노쇼/.test(tB), JSON.stringify({ box, doc, tB }));
  const q = await p.evaluate(() => { const o = document.getElementById('openbar'), e = o.querySelector('.obpg[data-bfset="o-arrleft"]'), z = [...o.querySelectorAll('.ob')].find(x => /입실 준비 안 됨/.test(x.innerText)); return { bar: e && e.innerText.match(/(\d+)\/(\d+)/).slice(1).map(Number), z: z && +z.querySelector('b').innerText }; });
  rec('⑤ 12:30 띠 「입실 준비 안 됨」 = 막대 남은 수', q.bar && q.z === q.bar[1] - q.bar[0], JSON.stringify(q));
  // ⑦ 노쇼 손님의 퇴실 예정일 = 판 "공실"(2027-01-02 대표 지시 642 — 정비가 없음), 객실 창에 한 줄. 노쇼가 아닌 퇴실 방에는 없음
  const O = Object.keys(rooms).filter(k => /^main-/.test(k) && rooms[k].stay === '퇴실·입실' && !rooms[k].ask).sort();
  await p.evaluate(([D, D1, O]) => { const K = 'opsFrame:v1:', g = k => JSON.parse(localStorage.getItem(K + k) || '{}'), w = (k, v) => localStorage.setItem(K + k, JSON.stringify(v));
    const dy = g('roomDays'); O.forEach((id, i) => { dy[D1].rooms[id] = { stay: '입실' }; if (i < 2) dy[D].rooms[id] = { stay: '퇴실', clean: '객실청소' }; }); w('roomDays', dy);
    const sv = g('roomSvc'); [O[0], O[2]].forEach(id => { sv[D1 + '__' + id] = { date: D1, roomId: id, ns: { at: 1, by: '시험', role: 'FO' } }; }); w('roomSvc', sv); }, [D, D1, O.slice(0, 3)]);
  await p.reload(); await p.waitForTimeout(900); { const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(500); } }
  await shut(p); await go(p, 'board'); await p.waitForTimeout(900); await shut(p);
  const dl = async id => { await p.evaluate(id => document.querySelector(`.rt[data-room="${id}"]`).click(), id); await p.waitForTimeout(500); const x = await p.evaluate(() => document.getElementById('dlg').innerText); await shut(p); return x; };
  const tO = await tile(O[0]), o0 = await dl(O[0]), o1 = await dl(O[1]), o2 = await dl(O[2]);
  rec('⑦ 퇴실 예정일(642): 판 "공실" · 객실 창 「노쇼 · 정비 없음」 · 다른 퇴실 방에는 없음 · 오늘 입실이 있으면 그것도', /공실/.test(tO) && /노쇼 · 정비 없음/.test(o0) && /정비 필요/.test(o0) && !/노쇼/.test(o1) && /노쇼 · 정비 없음/.test(o2) && /손님이 오면 \[입실\]/.test(o2) && /오늘 들어올 손님/.test(o2) && !/나가는 손님/.test(o2), tO + ' / ' + o2.slice(0, 200));
  rec('⑥ 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join());
  await b.close(); const ok = R.length === 7 && R.every(Boolean); console.log(ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
