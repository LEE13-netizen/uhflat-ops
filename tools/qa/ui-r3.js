// 3차 요청 반영(2026-11-29): 알림 줄 겹침 · 입·퇴실 색 구분 · 화면 유지 · 로그인 근무 시작 · 다른 부서 업무 강한 표시 · 룸체인지·템플릿 · 쉬운 화면
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
(async () => {
  const b = await chromium.launch();
  { // 1·2) 알림 줄이 머리를 덮지 않는가(PC) · 휴대폰에서 한 줄 · 퇴·입 두 색 띠
    const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T13:30:00+09:00' });
    await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const h = document.querySelector('header').getBoundingClientRect(), o = document.getElementById('openbar'); const r = o && !o.hidden ? o.getBoundingClientRect() : null; return { hb: Math.round(h.bottom), ot: r ? Math.round(r.top) : null }; });
    rec('PC 알림 줄이 머리 아래(겹침 없음)', m.ot !== null && m.ot >= m.hb - 1, `머리 아래 ${m.hb}px · 알림 줄 위 ${m.ot}px`);
    // 2026-12-10 객실 판 ①(대표 지시 2026-12-09 14:20 UTC): 칸 왼쪽 띠 = 손님 상태 색(투숙 중 · 퇴실 · 공실). 청소 단계 띠 · 단계 색은 판에서 뺐다
    // 2026-12-17 [블록] v3(#488, Ops 9기 지시): 왼쪽 띠 대신 칸 면 색 + 오른쪽 위 상태 점 — 띠 · 면 · 점 중 어디로든 세 상태가 서로 달라야 함
    const sg = await page.evaluate(() => { const c = k => { const t = document.querySelector('.rt.bs-' + k); if (!t) return ''; const c = getComputedStyle(t), d = getComputedStyle(t, '::before'); return [c.backgroundImage, c.backgroundColor, d.content !== 'none' ? d.backgroundColor : ''].join('|'); }; return { in: c('in'), out: c('out'), free: c('free'), band: document.querySelectorAll('.rt .cband').length }; });
    rec('현황판 칸 띠 = 손님 상태 색(투숙 중 · 퇴실 · 공실이 서로 다름) · 청소 단계 띠 없음', !!sg.in && !!sg.out && sg.in !== sg.out && sg.out !== sg.free && sg.band === 0, `투숙 ${sg.in.slice(-60)} · 퇴실 ${sg.out.slice(-60)} · 띠 ${sg.band}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T13:30:00+09:00' });
    await page.evaluate(() => scrollTo(0, 1200)); await page.waitForTimeout(300);
    const h = await page.evaluate(() => { const o = document.getElementById('openbar'); return o && !o.hidden ? Math.round(o.getBoundingClientRect().height) : 0; });
    rec('휴대폰 알림 줄 한 줄(높이 60px 이하)', h > 0 && h <= 60, `높이 ${h}px`);
    const rows = await page.locator('#view .srow.ty-out .sn').count();
    rec('청소·재실 줄 퇴실 색 표', rows > 0, `퇴실 줄 ${rows}`);
    await ctx.close();
  }
  { // 3) 화면 유지: 키핑이 "청소 시작"을 눌러 줄이 다른 묶음으로 가도 다음 줄은 제자리 + 어디로 갔는지 알림
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-02T10:30:00+09:00' });
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(500);
    await page.evaluate(() => scrollTo(0, 1800)); await page.waitForTimeout(200);
    const btn = page.locator('#view .srow button.btn.main').filter({ visible: true });
    let t = null; for (let i = 0; i < await btn.count(); i++) { const bb = await btn.nth(i).boundingBox(); if (bb && bb.y > 150 && bb.y < 700) { t = btn.nth(i); break; } }
    if (!t) rec('화면 유지(누른 뒤 다음 줄 제자리)', false, '누를 버튼 없음');
    else {
      const nx = await t.evaluate(e => { const n = e.closest('.srow').nextElementSibling; return n && n.querySelector('.sn') ? n.querySelector('.sn').textContent : null; });
      const top = r => page.evaluate(x => { const el = [...document.querySelectorAll('.srow .sn')].find(s => s.textContent === x); return el ? Math.round(el.closest('.srow').getBoundingClientRect().top) : null; }, r);
      const a = await top(nx); await t.click(); await page.waitForTimeout(600); const c = await top(nx);
      const toast = await page.evaluate(() => { const x = document.getElementById('opsToast'); return x && /on/.test(x.className) ? x.textContent : ''; });
      rec('화면 유지(누른 뒤 다음 줄 제자리)', nx && a !== null && Math.abs(a - c) <= 2, `${nx}: ${a}px → ${c}px · 알림 "${toast}"`);
    }
    await ctx.close();
  }
  { // 4·5) 로그인 근무 시작 창 + 다른 부서 업무 강한 표시
    const { ctx, page } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T09:00:00+09:00' });
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:HK', '김민지'); }); await page.reload(); await page.waitForTimeout(900);
    const k = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(800); }
    const asked = await page.evaluate(() => document.getElementById('dlg').open && /근무 시작/.test(document.getElementById('dlgBody').textContent));
    const noPick = await page.evaluate(() => !document.querySelector('#dlg #dutyName') && /김민지\s*님/.test(document.getElementById('dlgBody').textContent));
    if (asked) { await page.locator('#dlg [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(500); }
    const closed = !(await page.evaluate(() => document.getElementById('dlg').open)), bar = await page.locator('.dutycell[data-ds="off"]').count();
    await page.reload(); await page.waitForTimeout(900); if (await k.count()) { await k.click(); await page.waitForTimeout(600); }
    const again = await page.evaluate(() => document.getElementById('dlg').open);
    rec('로그인 바로 근무 시작 창(이름 고르기 없이 로그인 이름 · 근무마다 한 번)', asked && noPick && closed && bar === 0 && !again, `창 ${asked} · 이름 고르기 없음 ${noPick} · 시작 후 닫힘 ${closed} · 근무 시작 줄 ${bar} · 다시 들어와도 안 뜸 ${!again}`);
    await page.evaluate(async () => { window.__guardRole = 'FO'; try { await OPS.Core.createTask({ kind: 'request', title: '수건 2장 추가', room: '305', building: 'main', roomId: 'main-305', toDept: 'HK', priority: '일반' }, { name: '프론트A', uid: '', role: 'FO' }); } finally { window.__guardRole = ''; } });
    await page.waitForTimeout(500);
    const toast = await page.evaluate(() => { const t = document.getElementById('opsToast'); return t && /on hot/.test(t.className) ? t.textContent : ''; });
    await page.locator('[data-obfold="in"]').click(); await page.waitForTimeout(200);   // 결정 473: 카드 대신 띠 칩 「다른 부서 n ▾」 → 누르면 펼침
    const inbar = await page.locator('.inbar .inb').count();
    await page.locator('.inbar .inb').first().click(); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    const after = await page.locator('.inbar').count();
    rec('다른 부서 업무: 빨간 알림 + 맨 위 줄(확인하면 사라짐)', /프론트에서 새 업무/.test(toast) && inbar === 1 && after === 0, `알림 "${toast}" · 줄 ${inbar} → 연 뒤 ${after}`);
    await ctx.close();
  }
  { // 6) 룸체인지 등록 → 키핑·시설 업무 + 요약 복사, 템플릿 미리 보기
    const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(() => document.querySelector('[data-tab="work"]').click()); await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelectorAll('details.fold').forEach(d => { if (d.querySelector('#rcFromNo')) d.open = true; })); await page.waitForTimeout(200);   // 2026-12-02 프론트 도구는 접힌 칸
    // 2026-12-07 프론트는 "전체"로 시작 → 동 칸이 비어 있다. 두 동에 다 있는 호수(305)는 동을 골라야 하고, 한 동에만 있는 호수(411)는 고르지 않아도 된다
    const rcBlank = await page.evaluate(() => [document.querySelector('#rcFromB').value, document.querySelector('#rcToB').value].join('|'));
    await page.fill('#rcFromNo', '305'); await page.fill('#rcToNo', '411'); await page.click('[data-rc="save"]'); await page.waitForTimeout(300);
    rec('룸체인지: 전체 보기에서 동 칸 비움 · 두 동에 다 있는 호수는 동을 골라야 등록', rcBlank === '|' && /305호는 .*모두 있습니다/.test(await page.locator('#rcMsg').textContent()), `동 칸 "${rcBlank}" · ${await page.locator('#rcMsg').textContent()}`);
    await page.selectOption('#rcFromB', { label: '본관' }); await page.selectOption('#rcWhy', 'facility'); await page.fill('#rcMemo', '에어컨 소음');
    const pv = await page.locator('[data-tplx="0"]').textContent();
    await page.click('[data-rc="save"]'); await page.waitForTimeout(400);
    const rcWarn = await page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : ''; });   // 2026-12-21 결정 420 · 424: 새 방이 정비 전 · 손님 있음이면 경고 창 → [그래도 등록]
    if (rcWarn) { await page.click('#warnDlg [data-warn="1"]'); }
    await page.waitForTimeout(700);
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    const ts = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => /룸체인지/.test(t.title + t.detail)).map(t => t.toDept));
    const pv2 = await page.locator('[data-tplx="0"]').textContent();
    rec('룸체인지(399 시설 점검): 시설 업무만 · 키핑 업무 없음 + 요약 복사', !ts.includes('HK') && ts.includes('FM') && /\[룸체인지\].*305호 → .*411호/.test(clip), `업무 ${ts.join(',')} · 복사 "${clip.slice(0, 50)}"`);
    rec('템플릿 미리 보기(다시 그린 뒤에도)', /305호에서 411호/.test(pv) && /305호에서 411호/.test(pv2), pv2.slice(0, 50));
    await page.fill('#rcToNo', '9999'); await page.click('[data-rc="save"]'); await page.waitForTimeout(300);
    rec('룸체인지: 없는 호수 막기', /객실 목록에 없습니다/.test(await page.locator('#rcMsg').textContent()), await page.locator('#rcMsg').textContent());
    await ctx.close();
  }
  { // 7) 쉬운 화면: 모양만 바뀌고 할 일 버튼은 같다
    const cnt = async sm => { const { ctx, page } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T11:00:00+09:00' }); await page.evaluate(v => localStorage.setItem('opsFrameUi:simpleUi', v), sm); await page.reload(); await page.waitForTimeout(800); const k = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(600); }
      const r = await page.evaluate(() => ({ on: document.body.classList.contains('simple'), main: [...document.querySelectorAll('#view .srow:not(.donerow) .btn.main')].length, hint: [...document.querySelectorAll('.hint')].filter(e => e.offsetParent).length, fs: parseFloat(getComputedStyle(document.querySelector('#view .btn.main') || document.body).fontSize) }));
      await ctx.close(); return r; };
    const n = await cnt(''), s = await cnt('1');
    rec('쉬운 화면: 같은 할 일 버튼 · 설명 숨김 · 큰 글자', s.on && !n.on && s.main === n.main && s.hint === 0 && s.fs > n.fs, `버튼 ${n.main}/${s.main} · 설명 ${n.hint}→${s.hint} · 글자 ${n.fs}→${s.fs}px`);
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
