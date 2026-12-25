// 2026-12-03 키핑은 청소 종류·VIP 지정 같은 "프론트가 정하는 것"을 바꾸지 않고, 현장에서 들은 손님 요청은 프론트에 전달한다(서버 규칙 0021)
// 1) 키핑 객실 상세: 청소 종류 바꾸기·VIP 지정 없음, "손님 요청 → 프론트에 전달" 있음
// 2) 전달 → 업무 보내기 칸이 고객 요청·받을 부서 프론트·객실 번호로 채워짐 → 보내면 프론트가 받는 업무 1건
// 3) 프론트는 같은 객실에서 청소 종류·VIP 지정 가능
// 4) 키핑 화면에 버튼이 억지로 생겨도(오래된 화면 등) 저장하지 않음
// 5) SYSTEM OWNER가 키핑 화면으로 볼 때도 같음
const { open, chromium, go, S } = require('./ui-common.js');
const fs = require('fs');
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', day = seed.roomDays[D].rooms;
const stay = Object.keys(day).filter(k => day[k].stay === '연박' && k.startsWith('main')).sort()[0];
const no = stay.split('-')[1];
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const col = (page, c) => page.evaluate(c => JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'), c);
const room = async (page, id) => {
  if (!(await page.locator(`.rt[data-room="${id}"]`).filter({ visible: true }).count())) await go(page, 'board');
  await page.locator(`.rt[data-room="${id}"]`).first().click(); await page.waitForTimeout(400);
};
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
  await room(page, stay);
  const hkPanel = await page.evaluate(() => ({ kind: document.querySelectorAll('#dlg [data-svc^="kind"]').length, vipset: document.querySelectorAll('#dlg [data-svc="vipset"], #dlg [data-svc="vipclr"], #dlg [data-vipopen]').length, toFo: document.querySelectorAll('#dlg #roomToFo').length }));
  rec('키핑 객실 상세: 청소 종류·VIP 지정 없음 · 프론트에 전달 있음', hkPanel.kind === 0 && hkPanel.vipset === 0 && hkPanel.toFo === 1, `${stay} 종류 버튼 ${hkPanel.kind} · VIP 지정 ${hkPanel.vipset} · 전달 ${hkPanel.toFo}`);
  await page.locator('#dlg #roomToFo').click(); await page.waitForTimeout(600);
  const form = await page.evaluate(() => ({ to: (document.getElementById('fTo') || {}).value, room: (document.getElementById('fRoom') || {}).value, kind: (document.querySelector('.sendt [aria-pressed="true"]') || {}).textContent || '' }));
  rec('전달: 고객 요청 · 받을 부서 프론트 · 객실 번호 채움', form.to === 'FO' && form.room === no && /고객 요청/.test(form.kind), `받을 부서 ${form.to} · 객실 ${form.room} · 종류 ${form.kind.trim()}`);
  const t0 = Object.keys(await col(page, 'tasks')).length;
  await page.fill('#fTitle', '손님 요청: 오늘 전체 청소 원함');
  await page.locator('#newForm .btn.main').first().click(); await page.waitForTimeout(800);
  const tasks = Object.values(await col(page, 'tasks')).filter(t => t.title === '손님 요청: 오늘 전체 청소 원함');
  const t = tasks[0] || {};
  rec('보내면 프론트가 받는 고객 요청 업무 1건', tasks.length === 1 && t.fromDept === 'HK' && t.toDept === 'FO' && t.kind === 'request' && String(t.room) === no, `${tasks.length}건 · ${t.fromDept}→${t.toDept} · ${t.kind} · ${t.room}호 (전체 ${Object.keys(await col(page, 'tasks')).length - t0}건 늘어남)`);
  // 4) 버튼을 억지로 만들어 눌러도 저장 안 함
  const before = JSON.stringify((await col(page, 'roomSvc'))[D + '__' + stay] || null);
  await page.evaluate(id => { const x = document.createElement('button'); x.dataset.svc = 'kindfull'; x.dataset.id = id; x.id = 'qaForce'; x.textContent = 'x'; document.body.appendChild(x); }, stay);
  await page.locator('#qaForce').click(); await page.waitForTimeout(500);
  const after = JSON.stringify((await col(page, 'roomSvc'))[D + '__' + stay] || null);
  const msg = await page.evaluate(() => (() => { /* 결정 520: 안내는 알림 풍선 한 곳에만 — 글이 있는지가 아니라 화면 안에서 가려지지 않고 보이는지를 본다 */ const out = []; const t = document.getElementById('opsToast'), a = document.getElementById('alert'); if (t && /\bon\b/.test(t.className)) { const r = t.getBoundingClientRect(), c = getComputedStyle(t), x = r.left + r.width / 2, y = r.top + r.height / 2, pe = t.style.pointerEvents; t.style.pointerEvents = 'auto'; const h = document.elementFromPoint(x, y); t.style.pointerEvents = pe; if (r.width > 40 && r.height > 14 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && c.visibility !== 'hidden' && +c.opacity > .5 && h && t.contains(h)) out.push(t.textContent); } if (a && a.offsetParent) { const r = a.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) out.push(a.textContent); } return out.join(' '); })().replace(/\s+/g, ' '));
  rec('키핑이 청소 종류 동작을 억지로 눌러도 저장 안 함 + 안내', before === after && /프론트가 정합니다/.test(msg), `기록 ${before === after ? '그대로' : '바뀜(오류)'} · "${msg.slice(0, 60)}"`);
  rec('키핑 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
  await ctx.close();
  // 5) SYSTEM OWNER가 키핑 화면으로 볼 때도 키핑과 같게(VIP 지정·청소 종류 없음). 운영에서 owner가 키핑 화면에서 VIP를 지정한 기록이 있었음
  const ow = await open(b, { role: 'hk', time: D + 'T10:05:00+09:00' });
  await go(ow.page, 'board');
  await ow.page.evaluate(() => { window.OPS.Auth = Object.assign({}, window.OPS.Auth || {}, { owner: true, dept: 'MG', allowed: ['FO', 'HK', 'FM', 'MG'] }); });
  await room(ow.page, stay);
  const own = await ow.page.evaluate(() => ({ kind: document.querySelectorAll('#dlg [data-svc^="kind"]').length, vipset: document.querySelectorAll('#dlg [data-svc="vipset"], #dlg [data-svc="vipclr"], #dlg [data-vipopen]').length, toFo: document.querySelectorAll('#dlg #roomToFo').length }));
  rec('SYSTEM OWNER가 키핑 화면으로 볼 때도 VIP 지정·청소 종류 없음', own.kind === 0 && own.vipset === 0 && own.toFo === 1, `종류 버튼 ${own.kind} · VIP 지정 ${own.vipset} · 전달 ${own.toFo}`);
  await ow.ctx.close();
  // 3) 프론트: 같은 객실에서 청소 종류·VIP 지정
  const fo = await open(b, { role: 'fo', time: D + 'T10:10:00+09:00' });
  await room(fo.page, stay);
  const foPanel = await fo.page.evaluate(() => ({ kind: document.querySelectorAll('#dlg [data-svc^="kind"]').length, vipset: document.querySelectorAll('#dlg [data-svc="vipset"],#dlg [data-vipopen]').length, toFo: document.querySelectorAll('#dlg #roomToFo').length }));
  rec('프론트 객실 상세: 청소 종류·VIP 지정 있음', foPanel.kind >= 1 && foPanel.vipset === 1 && foPanel.toFo === 0, `종류 버튼 ${foPanel.kind} · VIP 지정 ${foPanel.vipset} · 전달 ${foPanel.toFo}`);
  await fo.page.locator('#dlg [data-svc^="kind"]').first().click(); await fo.page.waitForTimeout(500);
  const d1 = (await col(fo.page, 'roomSvc'))[D + '__' + stay] || {};
  rec('프론트가 청소 종류 반영', !!d1.kindSet && /청소 종류/.test(((d1.log || [])[0] || {}).act || ''), `kindSet ${JSON.stringify(d1.kindSet && d1.kindSet.kind)} · 이력 "${((d1.log || [])[0] || {}).act}"`);
  rec('프론트 화면 오류 없음', !fo.log.some(x => /pageerror/.test(x)), fo.log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
  await fo.ctx.close();
  console.log(`pass ${R.filter(Boolean).length}/${R.length}`);
  await b.close();
})();
