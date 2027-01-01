// 2026-12-23 재검수 A13 · A14 · A15 · A19 · A23(결정 467): 숫자와 말이 서로 맞는지(프론트)
//   ① A14 받은 업무가 없어도 마감 지난 재실 안내가 남았으면 "처리할 것이 없습니다" 대신 그것이 「지금 할 일」(누르면 안 보낸 방 표)
//   ② A15 진행 막대 「입실 준비 n/전체」의 전체 = 오늘 입실 객실 모두(빈 방 입실 포함) · 누르면 나오는 방 수 = 남은 수
//   ③ A19 정비 전 방에 [입실] → 판 "입실 · 정비 전", 정비가 끝나면 "입실 완료"
//   ④ A13 인수인계 「다른 부서로 보낸 일」에 열린 불출도 셈 · 긴급 불출은 호수까지 ⑤ A23 재실 안내는 "n실" 한 줄(할 일 1건) · 호수는 펼치면 · 기록에는 호수 그대로
const { open, chromium, go } = require('./ui-common.js'); const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const D = '2026-12-02', seed = JSON.parse(fs.readFileSync(process.env.S + '/data/seed.json', 'utf8')), rooms = seed.roomDays[D].rooms;
const IN = Object.keys(rooms).filter(k => /입실/.test(rooms[k].stay)), X = IN.find(k => /^main-/.test(k) && rooms[k].stay === '퇴실·입실');
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch(), { page: p, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' }); await shut(p);
  await go(p, 'work'); await p.waitForTimeout(400); await shut(p);
  const n1 = await p.evaluate(() => { const e = document.querySelector('.nowl-n'), k = e && e.querySelector('[data-notego]'); return { t: e ? e.innerText : '', go: !!k, band: (document.getElementById('openbar') || {}).innerText || '' }; });
  const m1 = /재실 안내 안 보냄 (\d+)/.exec(n1.t), m2 = /재실 안내 안 보냄\s*(\d+)/.exec(n1.band);
  rec('① A14 지금 할 일 = 재실 안내 안 보냄 n(띠와 같은 수) · "처리할 것이 없습니다" 없음', m1 && m2 && m1[1] === m2[1] && n1.go && !/처리할 것이 없습니다/.test(n1.t), n1.t);
  const q = await p.evaluate(() => { const e = document.querySelector('.obpg[data-bfset="o-arrleft"]'); return e ? e.innerText : ''; }), m = /(\d+)\/(\d+)/.exec(q) || [];
  rec('② A15 「입실 준비」 전체 = 오늘 입실 객실 ' + IN.length + '실', +m[2] === IN.length, q);
  await p.evaluate(() => { const e = document.querySelector('.obpg[data-bfset="o-arrleft"]'); if (e) e.click(); }); await p.waitForTimeout(600);
  const shown = await p.evaluate(() => new Set([...document.querySelectorAll('.rt[data-room]')].filter(e => e.getBoundingClientRect().height && !e.classList.contains('dim')).map(e => e.dataset.room)).size);
  rec('② 누르면 남은 방만(남은 수와 같음)', shown === m[2] - m[1], `${shown} · ${m[2] - m[1]}`);
  // ③
  const svc = (fn, ...a) => p.evaluate(async ([D, X, fn, a]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const c = await OPS.Store.get('roomSvc', D + '__' + X); await OPS.Svc[fn](D, X, c || null, { role: 'FO', name: '김프론', uid: 'u-f' }, ...a); window.__guardRole = g; }, [D, X, fn, a]);
  await svc('checkout'); await svc('checkin'); await p.waitForTimeout(400); await p.evaluate(() => { const e = document.querySelector('[data-bf=""]') || document.querySelector('[data-bfx]'); if (e) e.click(); }); await go(p, 'board'); await p.waitForTimeout(500);
  const word = () => p.evaluate(X => { const e = document.querySelector(`.rt[data-room="${X}"] .bsw`); return e ? e.textContent : ''; }, X);
  const w1 = await word(); await svc('done'); await p.waitForTimeout(600); const w2 = await word();
  rec('③ A19 정비 전 입실 = "입실 · 정비 전" → 정비 끝 = "입실 완료"', w1 === '입실 · 정비 전' && w2 === '입실 완료', `${w1} → ${w2}`);
  // ④ ⑤
  await p.evaluate(async X => { const g = window.__guardRole; window.__guardRole = 'FO'; const D0 = OPS.Desk, w = { role: 'FO', name: '김프론', uid: 'u-f' }, r = { b: X.split('-')[0], building: '본관', no: X.split('-')[1] };
    await D0.request(Object.assign({ roomId: X, items: { [D0.ITEMS[0].id]: 2 }, method: 'hang' }, r), w); await D0.request(Object.assign({ roomId: X, items: { [D0.ITEMS[1].id]: 1 }, method: 'hang', urgent: true }, r), w); window.__guardRole = g; }, X); await p.waitForTimeout(500);
  await go(p, 'shift'); await p.waitForTimeout(400); await shut(p); await p.evaluate(() => document.querySelector('#hvEnd [data-hvsend]').click()); await p.waitForTimeout(400); await p.evaluate(() => { document.querySelector('#dlg .hvlf').open = true; });   // 628: 무엇이 남았는지는 펼쳐 본다
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/hv.png' });
  const d = await p.evaluate(() => ({ sent: (document.querySelector('#dlg .hvsent') || {}).innerText || '', li: [...document.querySelectorAll('#dlg .hvul li')].map(e => e.innerText.replace(/\s+/g, ' ')), tot: +(document.querySelector('#dlg .hvh4 .c') || {}).textContent, h: Math.max(0, ...[...document.querySelectorAll('#dlg .hvul li')].map(e => e.getBoundingClientRect().height)) }));
  rec('④ A13 보낸 일 = 불출 2건 · 긴급 불출 호수', /아직 안 끝남 2/.test(d.sent) && d.sent.includes(X.split('-')[1] + ' 불출 긴급'), d.sent);
  const li = d.li.find(t => /재실 안내/.test(t)) || '';
  rec('⑤ A23 재실 안내 = "n실" 한 줄(호수 접힘) · 남은 내 일 수에는 1건', /^재실 안내 안 보낸 방 \d+실 호수 보기$/.test(li) && d.tot < 100 && d.h <= 100, `${li} · 합계 ${d.tot} · 높이 ${Math.round(d.h)}`);
  await p.fill('#hvWhy', '다음 근무에서 이어서'); await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(700);
  const h = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:handovers') || '{}')).pop()), it = ((h && h.left) || []).find(x => /재실 안내/.test(x.label)) || {};
  rec('⑤ 인수인계 기록에는 방 수 · 호수가 모두 남음(결정 15)', it.n > 1 && it.nos.length === it.n && h.leftTotal === d.tot, `${it.n} · 호수 ${(it.nos || []).length} · 남긴 일 ${h && h.leftTotal}`);
  const er = log.filter(x => /pageerror/.test(x)); rec('화면 오류 0', !er.length, er[0]);
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
