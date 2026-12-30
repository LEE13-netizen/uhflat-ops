// VIP 객실(인스펙 필요) 시험 — 테스트 데이터, 12/2
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', day = seed.roomDays[D].rooms;
const turn = Object.keys(day).filter(k => day[k].stay === '퇴실·입실' && k.startsWith('main')).sort()[0];
const empty = Object.keys(day).find(k => day[k].stay === '입실') || Object.keys(day).find(k => day[k].stay === '공실');
const R = []; const rec = (id, ok, note) => { R.push({ id, ok }); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const errs = [], dlg = []; let p;
  const open = async (role, time) => { if (p) await p.close(); p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { dlg.push(d.message()); d.accept(); });
    await p.clock.install({ time: new Date(`${D}T${time || '09:00'}:00+09:00`) }); await p.goto('http://127.0.0.1:8765/local.html#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑', fm: '시설' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600); };
  const room = async id => {   // 객실 칸은 현황판에 있다(키핑·시설은 첫 화면이 다르므로 현황판으로 먼저)
    if (!(await p.locator(`.rt[data-room="${id}"]`).filter({ visible: true }).count())) { await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(350); await p.locator('[data-tab="board"]').filter({ visible: true }).first().click(); await p.waitForTimeout(500); }
    // 2026-12-03 부서 화면은 한 동만 보인다 → 그 객실의 동 단추를 먼저 누른다(직원이 하는 그대로)
    await p.evaluate(b => { const e = document.querySelector(`[data-rb="${b}"]`); if (e && e.getAttribute('aria-pressed') !== 'true') e.click(); }, id.split('-')[0]); await p.waitForTimeout(300);
    await p.locator(`.rt[data-room="${id}"]`).first().click(); await p.waitForTimeout(400); };
  const closeD = async () => { const x = p.locator('#dlgX'); if (await x.isVisible()) await x.click(); await p.waitForTimeout(200); };
  const doc = (id, d) => p.evaluate(([k]) => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[k] || null, [`${d || D}__${id}`]);
  const tap = async sel => { const l = p.locator(sel).first(); await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await l.click(); await p.waitForTimeout(350); };
  // 1) 프론트: VIP 지정(퇴실일까지)
  await open('fo', '08:30'); await room(turn);
  await tap('#dlg [data-vipopen]');   // 2026-12-20 객실 창 정리: VIP 지정 칸은 [VIP 지정]을 눌러 펼침
  await p.fill('#dlg .vipnote', 'VIP 회원 · 웰컴 과일'); await p.selectOption('#dlg .vipscope', 'stay'); await tap('#dlg [data-svc="vipset"]');
  const d1 = await doc(turn); const nextDays = await p.evaluate(([id, D]) => { const m = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); return Object.keys(m).filter(k => k.endsWith('__' + id) && k > D + '__' && m[k].vip).map(k => k.slice(0, 10)); }, [turn, D]);
  rec('프론트 VIP 지정(퇴실일까지)', d1 && d1.vip && d1.vip.note === 'VIP 회원 · 웰컴 과일', `${turn} 메모 "${d1 && d1.vip && d1.vip.note}" · 지정된 날 ${[D].concat(nextDays).join(', ')}`);
  await closeD(); await room(empty); await tap('#dlg [data-vipopen]'); await tap('#dlg [data-svc="vipset"]'); await closeD();
  rec('빈 방 입실 VIP 지정', !!((await doc(empty)) || {}).vip, `${empty}(${day[empty].stay})`);
  // 2) 퇴실 완료 → 청소 → 인스펙 완료 (프론트·키핑)
  await room(turn); await tap('#dlg [data-svc="co"]'); await closeD();
  await open('hk', '11:00'); await room(turn);
  // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  for (const a of ['start', 'cleaned', 'done']) { if (a === 'done') await p.clock.fastForward(4 * 60e3); const bt = p.locator(`#dlg [data-svc="${a}"]`); if (await bt.count()) { await tap(`#dlg [data-svc="${a}"]`); if (!(await p.locator('#dlg[open]').count())) await room(turn); } }
  await closeD();
  const toast = await p.locator('#undoBar').innerText().catch(() => '');
  rec('인스펙 완료 알림 문구(VIP)', /VIP 인스펙 후 입실 가능/.test(toast) && !/입실 가능으로 바꿨습니다/.test(toast), toast.replace(/\s+/g, ' ').slice(0, 80));
  // 2026-12-10 객실 판 ①: 칸은 손님 상태 + 공실의 입실 가능 점(꽉 찬 초록 = 입실 가능 · 빈 동그라미 = 아직)
  const tileOf = id => p.evaluate(i => { const e = document.querySelector(`.rt[data-room="${i}"]`); if (!e) return null; const d = e.querySelector('.bsd'); return { t: e.innerText.replace(/\s+/g, ' '), dot: d ? (d.classList.contains('ok') ? 'ok' : 'no') : '', say: e.getAttribute('aria-label') || '' }; }, id);
  const tile = await tileOf(turn);
  rec('인스펙이 끝나도 VIP는 입실 가능 아님(공실 칸 점 = 아직)', !!tile && /VIP/.test(tile.t) && tile.dot === 'no' && !/입실 가능/.test(tile.say), `현황판 칸 "${tile && tile.t.slice(0, 50)}" 점 ${tile && tile.dot}`);
  const hbar = (await p.locator('#openbar').innerText()).replace(/\s+/g, ' ');
  rec('키핑 미마감에 VIP 인스펙 대기', /VIP 인스펙 대기 2/.test(hbar), hbar.slice(0, 90));
  await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(350); await p.locator('[data-tab="svc"]').filter({ visible: true }).first().click(); await p.waitForTimeout(500);
  const sec = (await p.locator('.vipsec').innerText()).replace(/\s+/g, ' ');
  rec('VIP 인스펙 칸', /VIP 인스펙 남음 2 \/ 2/.test(sec) && (sec.match(/VIP 인스펙 완료/g) || []).length >= 2, sec.slice(0, 160));
  await p.screenshot({ path: S + '/shots/vip-hk.png' });
  // 3) 프론트 쪽 보이는 것
  await open('fo', '11:10');
  const fbar = (await p.locator('#openbar').innerText()).replace(/\s+/g, ' ');
  const ft = await tileOf(turn);
  rec('프론트: VIP 준비 안 됨 · 현황판 칸도 입실 가능 아님', /VIP 준비 안 됨 2/.test(fbar) && !!ft && ft.dot === 'no' && !/입실 가능/.test(ft.say), `알림 "${fbar.slice(0, 60)}" · ${turn} 점 ${ft && ft.dot}`);
  // 4) 부서장 VIP 인스펙
  await open('hk', '11:20'); await room(turn); await tap('#dlg [data-svc="vipok"]'); await closeD();
  const d2 = await doc(turn); const tile2 = await tileOf(turn);
  rec('VIP 인스펙 완료 → 입실 가능(공실 칸 점 = 초록)', d2.vipOk && !!tile2 && tile2.dot === 'ok' && /입실 가능/.test(tile2.say), `칸 "${tile2 && tile2.t.slice(0, 50)}" 점 ${tile2 && tile2.dot} · 기록 ${d2.log[0].act}`);
  await open('fo', '11:25');
  const fbar2 = (await p.locator('#openbar').innerText().catch(() => '')).replace(/\s+/g, ' ');
  await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(350); await p.locator('[data-tab="svc"]').filter({ visible: true }).first().click(); await p.waitForTimeout(500);
  const foRow = (await p.locator(`#sv-out .srow, #ctCard tbody[data-ctroom="${turn}"]`, { hasText: turn.split('-')[1] }).first().innerText()).replace(/\s+/g, ' ');
  // 603: 줄의 단추 글자는 「확인」, 이름표가 「○○호 입실 가능 확인」 — 그 방 줄에 실제로 보이는 단추로 본다
  const ackBtn = await p.locator(`[data-svc="foack"][data-id="${turn}"]`).filter({ visible: true }).evaluateAll(a => a.map(b => (b.getAttribute('aria-label') || '') + ' ' + b.innerText));
  rec('프론트에 입실 가능 알림', /입실 가능/.test(foRow) && ackBtn.some(t => /입실 가능 확인/.test(t)) && /VIP 준비 안 됨 1/.test(fbar2), `줄 "${foRow.slice(0, 70)}" · 알림 "${fbar2.slice(0, 50)}"`);
  // 5) 내일 미리 지정 가능, 내일 인스펙은 막힘
  await p.locator('[data-rdate="2026-12-03"]').first().click(); await p.waitForTimeout(300);
  // 12/3 당일 입실 객실(합성 예약 패턴에는 퇴·입이 없을 수 있어 입실 → 아무 본관 객실 순으로)
  const R3 = seed.roomDays['2026-12-03'].rooms, k3 = Object.keys(R3).filter(k => k.startsWith('main') && k !== turn).sort();   // 앞에서 VIP로 지정한 방은 뺀다
  const tmr = k3.find(k => R3[k].stay === '퇴실·입실') || k3.find(k => /입실/.test(R3[k].stay || '')) || k3[0];
  await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(350); await p.locator('[data-tab="board"]').filter({ visible: true }).first().click(); await p.waitForTimeout(400);
  await room(tmr); await tap('#dlg [data-vipopen]'); await tap('#dlg [data-svc="vipset"]');
  const t1 = await doc(tmr, '2026-12-03'); const vb = p.locator('#dlg [data-svc="vipok"]'); let blocked = true;
  if (await vb.count()) { await tap('#dlg [data-svc="vipok"]'); blocked = !((await doc(tmr, '2026-12-03')) || {}).vipOk; }
  rec('내일 VIP 미리 지정 / 내일 인스펙은 막힘', !!(t1 && t1.vip) && blocked, `${tmr} 12/3 지정 ${!!(t1 && t1.vip)} · 인스펙 ${blocked ? '막힘' : '됨(오류)'}`);
  await closeD();
  // 6) 해제
  await p.locator('[data-rdate="2026-12-02"]').first().click(); await p.waitForTimeout(300);
  await room(empty); await tap('#dlg [data-svc="vipclr"]'); const d3 = await doc(empty);
  rec('VIP 해제', d3 && d3.vip === null, `${empty} vip=${JSON.stringify(d3 && d3.vip)} (확인창 ${dlg.some(m => /VIP 지정을 해제/.test(m)) ? '뜸' : '없음'})`);
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' / ') || '0건');
  console.log(`pass ${R.filter(r => r.ok).length}/${R.length}`);
  await b.close();
})();
