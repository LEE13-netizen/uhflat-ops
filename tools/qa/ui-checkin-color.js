// 2026-12-19 대표 결정 357 = 가 · 358 = 가(조사 docs/입실색-룸체인지-357-조사.md): 판 칸 색 · 글자(블록 + 운영판 배치도)
//   ① 오늘 [입실] 전 = "입실 대기"(s-rdy) · 뒤 = "입실 완료"(s-cin) · 연박 = "투숙 중"(청록 s-stay) · 노쇼 · 입실 취소 · 퇴실 처리
//   ② 룸체인지 직후(예약표 반영 전): 옛 방 = 빨강 "정비 전 · 룸체인지"(입실 가능 점 없음) · 새 방 = "입실 완료/투숙 중 · 룸체인지" + "성함 반영 대기"(옛 성함 안 옮김, 결정 239)
//   ③ 예약표 반영 뒤: 옛 방은 키핑 업무가 끝날 때까지 "정비 전" · 새 방은 예약표 기준 · 업무를 끝내면 옛 방 덧씌움 없음
// 시험 이름은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const INs = ids.filter(k => rooms[k].stay === '입실'), STs = ids.filter(k => rooms[k].stay === '연박'), OIs = ids.filter(k => rooms[k].stay === '퇴실·입실'), OUTs = ids.filter(k => rooms[k].stay === '퇴실');
const FREEs = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort();
console.log('counts', JSON.stringify({ IN: INs.length, ST: STs.length, OI: OIs.length, OUT: OUTs.length, FREE: FREEs.length }));
const IN = INs[0], IN2 = INs[1], IN3 = INs[2], ST = STs[0], ST2 = STs[1], OI = OIs[0], FREE = FREEs[0], FREE2 = FREEs[1];
const FAKE = rows => { window.__rows = rows; window.__g = { calls: [] }; const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => { if (fn === 'guest_board') return { data: { rows: window.__rows, stale: false }, error: null }; if (fn === 'guest_get') return { data: { row: null }, error: null }; return { data: { rows: [] }, error: null }; } }; };
const ACT = { role: 'FO', name: '이프론', uid: 'u-f' };
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const svc = (p, fn, id, ...rest) => p.evaluate(async ([D, id, fn, A, rest]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc[fn](D, id, cur, A, ...rest); window.__guardRole = g; }, [D, id, fn, ACT, rest]);
const look = async (p, id) => { await kick(p);
  const g = await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const q = s => (e.querySelector(s) || {}).textContent || ''; return `${q('.bsw')}${q('.bst') ? '·' + q('.bst') : ''}${q('.bsg') ? ' [' + q('.bsg') + ']' : ''}${e.querySelector('.bsd.ok') ? ' ●초록점' : e.querySelector('.bsd.no') ? ' ●회색점' : ''}`; }, id);
  await p.evaluate(() => { const b = document.querySelector('[data-bmode="fp"]'); if (b) b.click(); }); await p.waitForTimeout(500);
  const f = await p.evaluate(id => { const e = document.querySelector(`.fpc[data-room="${id}"]`); if (!e) return null; const m = e.className.match(/\bs-(\w+)/); return `${m ? m[1] : '?'} "${(e.querySelector('.fpw2') || e.querySelector('.fpt') || {}).textContent || ''}" ${(e.querySelector('.fpnm') || {}).textContent ? '[' + e.querySelector('.fpnm').textContent + ']' : ''}`; }, id);
  await p.evaluate(() => { const b = document.querySelector('[data-bmode="grid"]'); if (b) b.click(); }); await p.waitForTimeout(400);
  return `블록: ${g} | 배치도: ${f}`; };
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const V = {}; const out = (k, id, v) => { V[k] = v; console.log(`${k} ${id}: ${v}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  const ROWS = [{ room: IN, name: '가짜오늘', k: 'in' }, { room: IN2, name: '가짜둘째', k: 'in' }, { room: IN3, name: '가짜셋째', k: 'in' }, { room: ST, name: '가짜연박', k: 'in' }, { room: ST2, name: '가짜연박둘', k: 'in' }, { room: OI, name: '가짜나감', k: 'out' }];
  await p.evaluate(FAKE, ROWS);
  await p.evaluate(() => { window.OPS.Auth = { kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-f', name: '이프론', dept: 'FO', lock() {} }; });
  await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
  console.log('## ① 오늘 입실');
  out('①-a [입실] 전', IN, await look(p, IN));
  await svc(p, 'checkin', IN); out('①-b [입실] 후', IN, await look(p, IN));
  console.log('## ② 연박'); out('②', ST, await look(p, ST));
  console.log('## ⑤ 노쇼 · 입실 취소 · 퇴실 · 연장');
  await svc(p, 'noshow', IN2); out('⑤-노쇼', IN2, await look(p, IN2));
  await svc(p, 'checkin', IN3); await svc(p, 'uncheckin', IN3); out('⑤-입실 취소', IN3, await look(p, IN3));
  out('⑤-퇴실·입실 퇴실 처리 전', OI, await look(p, OI));
  await svc(p, 'checkout', OI); out('⑤-퇴실 처리 후(정비 전)', OI, await look(p, OI));
  if (OUTs[0]) { await svc(p, 'ext', OUTs[0], true); out('⑤-연장(퇴실 방)', OUTs[0], await look(p, OUTs[0])); }
  console.log('## ③ 룸체인지 등록 직후(예약표 반영 전)');
  const rc = async (from, to) => { await p.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await p.waitForTimeout(600);
    await p.evaluate(([a, c]) => { const f = document.querySelector('details[data-fold="tools"]'); if (f) f.open = true; const set = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }; set('rcFromB', 'main'); set('rcFromNo', a); set('rcToB', 'main'); set('rcToNo', c); set('rcWhy', 'retouch'); /* 399: 사유 필수 — 판 덧씌우기는 키핑 업무가 생기는 리터치에서만 */ }, [from.split('-')[1], to.split('-')[1]]);
    await p.evaluate(() => { const x = document.querySelector('[data-rc="save"]'); if (x) x.click(); });
    await p.waitForTimeout(400); await p.evaluate(() => { const d = document.getElementById('warnDlg'); if (d && d.open && /타입/.test(d.innerText)) d.querySelector('[data-warn="1"]').click(); });   // 결정 600: 가짜 두 방은 타입이 없어 경고가 한 번 뜬다(경고 글은 ui-board-ci가 확인)
    await p.waitForFunction(() => ((document.getElementById('rcMsg') || {}).textContent || '').length > 5, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(600);
    const m = await p.evaluate(() => (document.getElementById('rcMsg') || {}).textContent); await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(600); return m; };
  console.log('rc-A 결과줄:', await rc(IN, FREE));   // 오늘 입실 · [입실] 끝난 손님
  out('③A 옛 방(오늘 입실 · [입실] 함)', IN, await look(p, IN)); out('③A 새 방(빈방)', FREE, await look(p, FREE));
  console.log('rc-B 결과줄:', await rc(ST2, FREE2));   // 연박 손님
  out('③B 옛 방(연박)', ST2, await look(p, ST2)); out('③B 새 방(빈방)', FREE2, await look(p, FREE2));
  if (process.env.SHOT) {   // 전후 그림(선택): SHOT=폴더 — 룸체인지 직후 운영판 배치도에서 옛 방 · 새 방이 있는 층
    { const later = p.locator('button:visible', { hasText: '나중에' }).first(); if (await later.count()) { await later.click(); await p.waitForTimeout(400); } }
    await p.evaluate(() => { const b = document.querySelector('[data-bmode="fp"]'); if (b) b.click(); }); await p.waitForTimeout(700);
    for (const [n, id] of [['floor10', IN], ['floor16', FREE], ['floor2', FREE2]]) { const r = await p.evaluate(id => { const e = document.querySelector(`.fpc[data-room="${id}"]`); if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { y: b.top, h: b.height }; }, id);
      if (r) await p.screenshot({ path: `${process.env.SHOT}/${n}.png`, clip: { x: 0, y: Math.max(0, r.y - 70), width: 1600, height: r.h + 140 } }); }
    const lg = await p.evaluate(() => { const e = document.querySelector('.fpsum'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
    if (lg) await p.screenshot({ path: `${process.env.SHOT}/legend.png`, clip: { x: lg.x, y: lg.y, width: lg.w, height: lg.h } });
    await p.evaluate(() => { const b = document.querySelector('[data-bmode="grid"]'); if (b) b.click(); }); await p.waitForTimeout(500);
  }
  console.log('## ④ 예약표 반영 뒤(옛 방 줄 → 새 방, guest_board도 새 방)');
  await p.evaluate(async ([D, moves]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const d = await window.OPS.Store.get('roomDays', D); const r = Object.assign({}, d.rooms); moves.forEach(([a, c]) => { r[c] = r[a]; delete r[a]; }); await window.OPS.Store.set('roomDays', D, Object.assign({}, d, { rooms: r })); window.__guardRole = g;
    window.__rows = window.__rows.map(x => { const m = moves.find(([a]) => a === x.room); return m ? Object.assign({}, x, { room: m[1] }) : x; }); }, [D, [[IN, FREE], [ST2, FREE2]]]);
  await p.evaluate(() => window.OPS.Guest && window.OPS.Guest.refresh && window.OPS.Guest.refresh()); await p.waitForTimeout(500);
  out('④A 옛 방', IN, await look(p, IN)); out('④A 새 방', FREE, await look(p, FREE));
  out('④B 옛 방', ST2, await look(p, ST2)); out('④B 새 방', FREE2, await look(p, FREE2));
  const has = (k, ...re) => re.every(r => r.test(V[k] || ''));
  rec('① [입실] 전 = 입실 대기(배치도 s-rdy)', has('①-a [입실] 전', /배치도: rdy "입실 대기"/));
  rec('① [입실] 뒤 = 입실 완료(초록 s-cin) + 성함', has('①-b [입실] 후', /블록: 입실 완료 \[가짜오늘\]/, /배치도: cin "입실 완료" \[가짜오늘\]/));
  rec('① 연박 = 투숙 중(청록 s-stay) 그대로', has('②', /블록: 투숙 중 \[가짜연박\]/, /배치도: stay "투숙 중"/));
  rec('① [입실] 취소 → 다시 입실 대기', has('⑤-입실 취소', /배치도: rdy/));
  rec('② 룸체인지 직후 옛 방(오늘 입실) = 빨강 "정비 전 · 룸체인지" · 입실 가능 점 없음', has('③A 옛 방(오늘 입실 · [입실] 함)', /블록: 정비 전·룸체인지 \|/, /배치도: out "정비 전룸체인지"/));
  rec('② 새 방 = 입실 완료 · 룸체인지 + "성함 반영 대기"(옛 성함 안 보임)', has('③A 새 방(빈방)', /입실 완료·룸체인지 \[성함 반영 대기\]/, /배치도: cin/) && !/가짜오늘/.test(V['③A 새 방(빈방)']));
  rec('② 연박 손님: 옛 방 정비 전 · 새 방 투숙 중 · 룸체인지 + 성함 반영 대기, 옛 방에 옛 성함 없음', has('③B 옛 방(연박)', /정비 전·룸체인지 \|/) && !/가짜연박둘/.test(V['③B 옛 방(연박)']) && has('③B 새 방(빈방)', /투숙 중·룸체인지 \[성함 반영 대기\]/, /배치도: stay/));
  rec('③ 예약표 반영 뒤: 옛 방은 업무가 열려 있는 동안 정비 전 · 새 방은 예약표 기준(덧씌움 없음)', has('④A 옛 방', /배치도: out "정비 전룸체인지"/) && has('④A 새 방', /배치도: cin "입실 완료"/) && !/룸체인지/.test(V['④A 새 방']) && has('④B 새 방', /배치도: stay "투숙 중"/));
  // 키핑이 룸체인지 업무를 끝내면 옛 방 덧씌움이 없어진다
  await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; const C = window.OPS.Core; for (const t of (await window.OPS.Store.all(window.OPS.COL.tasks))) if (/^룸체인지/.test(t.title || '')) await window.OPS.Store.update(window.OPS.COL.tasks, t.id, { status: '완료' }); window.__guardRole = g; }).catch(e => console.log('close fail', e.message));
  out('⑥ 업무 끝 뒤 옛 방', IN, await look(p, IN));
  rec('③ 룸체인지 업무를 끝내면 옛 방 "정비 전 · 룸체인지"가 사라짐', !/룸체인지/.test(V['⑥ 업무 끝 뒤 옛 방'] || 'x'), V['⑥ 업무 끝 뒤 옛 방']);
  // 운영판 칸 색
  await p.evaluate(() => { const b = document.querySelector('[data-bmode="fp"]'); if (b) b.click(); }); await p.waitForTimeout(500);
  const col = await p.evaluate(() => { const g = s => { const e = document.querySelector('.fpc.' + s + ':not(.job):not(.need):not(.hot)'); if (!e) return null; const c = getComputedStyle(e); return { bg: c.backgroundColor, sh: c.boxShadow }; }; const card = (() => { const i = document.createElement('i'); i.style.color = 'var(--card)'; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v; })(); return { rdy: g('s-rdy'), cin: g('s-cin'), card }; });
  // 2026-12-28 결정 586: 운영판도 커맨드 센터와 같은 색 — 입실 대기 = 초록 면, 입실 완료 = 투숙 중과 같은 흰(다크 회색) 칸, 상태는 글자로
  const grn = s => { const m = (s.match(/\d+/g) || []).slice(0, 3).map(Number); return m[1] > m[0] * 1.15; };
  rec('④ 운영판: 입실 대기 칸 = 초록 면 · 입실 완료 칸 = 초록 아님', col.rdy && col.cin && grn(col.rdy.bg) && !grn(col.cin.bg), JSON.stringify(col));
  const lg = await p.evaluate(() => [...document.querySelectorAll('.fpsum [data-fpk]')].map(b => b.dataset.fpk + ':' + b.innerText.replace(/\s+/g, ' ')).join(' | '));
  rec('④ 요약 칸에 "오늘 입실 완료"(cin) · "입실 대기"(rdy) 글자', /cin:[^|]*오늘 입실 완료/.test(lg) && /rdy:[^|]*입실 대기/.test(lg), lg);
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  await b.close();
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
