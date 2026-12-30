// 2026-12-04 ERR-067 (대표가 운영에서 발견) — 키핑이 재실 청소를 완료하면 "입실 가능으로 바꿨습니다. 프론트에 바로 알림이 갑니다"가 뜨던 것
//   재실: "청소 완료"만(입실 가능 · 프론트 알림 문구 없음) · 현황판 칸 색은 파랑(sok)으로 입실 가능(초록 ok)과 구분
//   퇴실: 지금 그대로(인스펙 완료 → 입실 가능 · 프론트 알림 · 초록)
const { open, chromium, go, setTime, openStayReq, ctRowsBy } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const DAY = '2026-12-02';
const svcDoc = (page, id) => page.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || null, DAY + '__' + id);
const rowOf = (page, id) => page.locator('.srow, #ctCard tbody[data-ctroom]', { has: page.locator(`[data-id="${id}"]`) }).first();
const errs = log => log.filter(x => /^(error|pageerror)/.test(x));
const one = s => String(s || '').replace(/\s+/g, ' ').trim();
// 현황판 칸(2026-12-10 객실 판 ①): 손님 상태(bs-in 투숙 중 · bs-out 퇴실 · bs-free 공실) · 공실의 입실 가능 점 · 청소 띠 없음
const cell = (page, id) => page.evaluate(k => {
  const e = document.querySelector(`.rt[data-room="${k}"]`); if (!e) return null;
  const d = e.querySelector('.bsd');
  return { bs: (e.className.match(/\bbs-(in|out|free)\b/) || [])[1] || '', w: (e.querySelector('.bsw') || {}).textContent || '', dot: d ? (d.classList.contains('ok') ? 'ok' : 'no') : '', band: !!e.querySelector('.cband'), say: e.getAttribute('aria-label') || e.title || '' };
}, id);
(async () => {
  const b = await chromium.launch();

  // ---------- 프론트: 퇴실 객실 1개 퇴실 완료 + 재실 객실 1개 청소 요청 ----------
  const { ctx, page, log } = await open(b, { role: 'fo', time: DAY + 'T08:30:00+09:00' });
  await go(page, 'svc'); await page.waitForTimeout(500);
  const X = await page.evaluate(() => (document.querySelector('.srow [data-svc="co"], #ctCard [data-svc="co"]') || { dataset: {} }).dataset.id || '');
  await rowOf(page, X).locator('[data-svc="co"]').click(); await page.waitForTimeout(500);
  const W = ((await ctRowsBy(page, 'sNo')).find(x => !/ · /.test(x.lab)) || {}).id || '';   // 비판매(운영 제외 · 창고) 객실은 빼고   // 2026-12-09 요청 입력 전 재실 = 요약 [요청 없음] 숫자로 거른 청소표 줄
  await openStayReq(page, W);
  await setTime(page, 'rf-' + W, '10:00'); await setTime(page, 'rt-' + W, '12:00');
  await page.locator(`.sedit [data-svc="req"][data-id="${W}"]`).click(); await page.waitForTimeout(500);
  const foErr = errs(log);
  await page.close();

  // ---------- 키핑 ----------
  const hk = await open(b, { role: 'hk', time: DAY + 'T10:00:00+09:00', keep: ctx });
  const p = hk.page; await go(p, 'svc'); await p.waitForTimeout(600);
  // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  const finish = async id => { for (const a of ['ack', 'start', 'cleaned', 'done']) { if (a === 'done') await p.clock.fastForward(4 * 60e3); const bt = rowOf(p, id).locator(`[data-svc="${a}"]`); if (await bt.count()) { await bt.first().click(); await p.waitForTimeout(600); } } };
  const chipOf = id => rowOf(p, id).evaluate(r => { const c = r.querySelector('.chip.cs'); return c ? { t: c.textContent.trim(), k: (c.className.match(/\bcs-([a-z]+)/) || [])[1] || '' } : null; });

  // 재실: 완료 단추 이름부터
  const btnW = one(await rowOf(p, W).locator('[data-svc="done"]').first().innerText().catch(() => ''));
  rec('재실 줄의 완료 단추 = "청소 완료"("입실 가능" 없음)', btnW === '청소 완료', `"${btnW}"`);
  await finish(W);
  const dw = await svcDoc(p, W), barW = one(await p.locator('#undoBar').innerText().catch(() => '')), toastW = one(await p.locator('#opsToast').innerText().catch(() => ''));
  rec('재실 청소 완료: 저장됨 · 안내 = "청소 완료로 바꿨습니다"', !!(dw && dw.done) && /청소 완료로 바꿨습니다/.test(barW), `완료 ${!!(dw && dw.done)} · "${barW}"`);
  rec('재실 청소 완료: 안내 · 저장 확인 글에 "입실 가능" · "프론트" 알림 문구 없음', !!barW && !/입실 가능|프론트/.test(barW) && !/입실 가능|프론트/.test(toastW), `안내 "${barW}" · 저장 확인 "${toastW}"`);
  const cw = await chipOf(W);
  rec('재실 줄 상태 = "청소 완료" · 파랑(sok)', !!cw && cw.t === '청소 완료' && cw.k === 'sok', JSON.stringify(cw));

  // 퇴실: 지금 그대로
  await p.evaluate(() => { const u = document.getElementById('undoBar'); if (u) u.hidden = true; });
  const btnX = one(await rowOf(p, X).locator('[data-svc="done"]').first().innerText().catch(() => ''));
  await finish(X);
  const dx = await svcDoc(p, X), barX = one(await p.locator('#undoBar').innerText().catch(() => '')), toastX = one(await p.locator('#opsToast').innerText().catch(() => ''));
  rec('퇴실 흐름 그대로: 단추 "인스펙 완료 → 입실 가능" · 안내 "입실 가능으로 … 프론트에 바로 알림"', /인스펙 완료 → 입실 가능/.test(btnX) && !!(dx && dx.done) && /입실 가능으로 바꿨습니다/.test(barX) && /프론트에 바로 알림/.test(barX), `단추 "${btnX}" · "${barX}"`);
  rec('퇴실 흐름 그대로: 저장 확인 글에 "프론트에 입실 가능으로 알렸습니다"', /프론트에 입실 가능으로 알렸습니다/.test(toastX), `"${toastX}"`);
  const cx = await chipOf(X);
  rec('퇴실 줄 상태 = "입실 가능" · 초록(ok)', !!cx && cx.t === '입실 가능' && cx.k === 'ok', JSON.stringify(cx));

  // 현황판(키핑): 색 구분
  await go(p, 'board'); await p.waitForTimeout(600);
  const kw = await cell(p, W), kx = await cell(p, X);
  rec('현황판(키핑): 재실 청소 완료 칸 = "투숙 중"(청소 띠 · 입실 가능 표시 없음)', !!kw && kw.bs === 'in' && kw.w === '투숙 중' && !kw.band && !kw.dot && !/입실 가능/.test(kw.say), JSON.stringify(kw));
  rec('현황판(키핑): 퇴실 처리 · 인스펙 끝난 객실 칸 = "공실" + 입실 가능 점(초록)', !!kx && kx.bs === 'free' && kx.dot === 'ok' && !kx.band && /입실 가능/.test(kx.say), JSON.stringify(kx));
  rec('현황판: 두 칸이 다른 상태로 보임(투숙 중 · 공실) — 청소 단계는 「청소표」에서(373)', !!kw && !!kx && kw.bs !== kx.bs, `재실 ${kw && kw.bs} · 퇴실 ${kx && kx.bs}`);
  const lg = await p.evaluate(() => { const d = document.querySelector('details.lgd'); if (d) d.open = true; return d ? d.innerText.replace(/\s+/g, ' ') : ''; });
  rec('현황판 "상태·표시 설명" = 손님 상태 셋 + 입실 가능 점 + 청소는 「청소표」에서(373)', /투숙 중/.test(lg) && /공실/.test(lg) && /입실 가능/.test(lg) && /「청소표」에서/.test(lg), lg.slice(lg.indexOf('칸 ='), lg.indexOf('칸 =') + 90));

  // 재실 완료 취소 → 다시 할 일로
  // 메뉴는 화면이 밀리면 닫힌다 → 설명을 접고 칸을 먼저 보이게 한 뒤 연다
  const openMenu = async id => { await p.evaluate(() => { const d = document.querySelector('details.lgd'); if (d) d.open = false; }); const c = p.locator(`.rt[data-room="${id}"]`).first(); await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await c.click({ button: 'right' }); await p.waitForTimeout(300); };
  await openMenu(W);
  const menu = one(await p.locator('.cmenu').innerText().catch(() => ''));
  rec('재실 완료 칸의 단계 메뉴: 지금 "청소 완료" · "취소"만("입실 가능" 없음)', /지금\s*✓?\s*청소 완료/.test(menu) && /취소 — 청소 완료/.test(menu) && !/입실 가능/.test(menu), `"${menu}"`);
  await p.locator('.cmenu [data-cm="undone"]').click(); await p.waitForTimeout(600);
  const kw2 = await cell(p, W), dw2 = await svcDoc(p, W);
  rec('완료 취소 → 기록은 완료 아님으로 돌아오고 칸은 그대로 "투숙 중"', !(dw2 && dw2.done) && !!kw2 && kw2.bs === 'in', JSON.stringify(kw2));
  await openMenu(W);
  await p.locator('.cmenu [data-cm="done"]').click(); await p.waitForTimeout(600);
  const barW2 = one(await p.locator('#undoBar').innerText().catch(() => ''));
  rec('현황판 단계 메뉴로 재실 완료해도 같은 문구', /청소 완료로 바꿨습니다/.test(barW2) && !/입실 가능|프론트/.test(barW2), `"${barW2}"`);
  const hkErr = errs(hk.log);
  await p.close();

  // ---------- 프론트: 알림은 퇴실 객실만 ----------
  const fo = await open(b, { role: 'fo', time: DAY + 'T10:10:00+09:00', keep: ctx });
  await go(fo.page, 'svc'); await fo.page.waitForTimeout(600);
  const ackX = await fo.page.locator(`[data-svc="foack"][data-id="${X}"]`).count(), ackW = await fo.page.locator(`[data-svc="foack"][data-id="${W}"]`).count();
  rec('프론트: "입실 가능 확인"은 퇴실 객실에만 · 재실 객실에는 없음', ackX > 0 && ackW === 0, `퇴실 ${ackX} · 재실 ${ackW}`);
  await go(fo.page, 'board'); await fo.page.waitForTimeout(600);
  const fw = await cell(fo.page, W), fx = await cell(fo.page, X);
  rec('현황판(프론트)도 같음: 재실 = 투숙 중 · 퇴실 = 공실 + 입실 가능 점', !!fw && fw.bs === 'in' && !!fx && fx.bs === 'free' && fx.dot === 'ok', `재실 ${fw && fw.bs} · 퇴실 ${fx && fx.bs}/${fx && fx.dot}`);
  const foErr2 = errs(fo.log);
  await fo.page.close();

  // ---------- 관리: 운영 상황판 ----------
  const mg = await open(b, { role: 'mg', time: DAY + 'T10:15:00+09:00', keep: ctx });
  await go(mg.page, 'ctl'); await mg.page.waitForTimeout(700);
  const ctl = await mg.page.evaluate(([w, x]) => { const c = id => { const e = document.querySelector(`.cw[data-room="${id}"]`); return e ? { cls: e.className, say: e.getAttribute('aria-label') || '' } : null; };
    return { w: c(w), x: c(x), txt: (document.getElementById('view').innerText || '').replace(/\s+/g, ' ') }; }, [W, X]);
  rec('운영 상황판: 재실 완료 칸 = cw-sok("재실 청소 완료") · 퇴실 칸 = cw-ok("입실 가능")', !!ctl.w && /\bcw-sok\b/.test(ctl.w.cls) && /재실 청소 완료/.test(ctl.w.say) && !!ctl.x && /\bcw-ok\b/.test(ctl.x.cls) && /입실 가능/.test(ctl.x.say), JSON.stringify([ctl.w, ctl.x]));
  rec('운영 상황판 범례: "입실 가능"과 "재실 청소 완료"가 따로', /재실 청소 완료/.test(ctl.txt) && !/입실 가능·청소 완료/.test(ctl.txt), ctl.txt.match(/인스펙 대기 입실 가능[^공]{0,30}/) ? ctl.txt.match(/인스펙 대기 입실 가능[^공]{0,30}/)[0] : '범례 글 못 찾음');
  rec('화면 오류 없음(프론트 · 키핑 · 관리)', !foErr.length && !hkErr.length && !foErr2.length && !errs(mg.log).length, [...foErr, ...hkErr, ...foErr2, ...errs(mg.log)].slice(0, 3).join(' | ') || '없음');
  await ctx.close();

  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`\n== ERR-067 재실 청소 완료: ${R.length - bad}/${R.length} 통과 ==`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
