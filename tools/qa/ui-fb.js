// 2026-12-02 사용자 제보: (1) TV 보기를 켠 채 다른 화면으로 가면 상단 메뉴가 통째로 사라짐 (2) 청소 요청을 눌러도 저장됐는지 알 수 없음
const { open, chromium, setTime, typeTime, openStayReq, ctRowsBy } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const toastOf = page => page.evaluate(() => { const t = document.getElementById('opsToast'); return t ? { on: /\bon\b/.test(t.className), cls: t.className, text: t.textContent } : { on: false, cls: '', text: '' }; });
(async () => {
  const b = await chromium.launch();
  { // (1) 관리자: 운영 상황판 TV 보기 → 청소·재실로 이동 → 머리·메뉴가 다시 보여야 한다
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T13:00:00+09:00' });
    await page.click('[data-ctl="tv"]'); await page.waitForTimeout(300);
    const hid = await page.evaluate(() => getComputedStyle(document.querySelector('header')).display);
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ tv: document.body.classList.contains('ctltv'), head: getComputedStyle(document.querySelector('header')).display, back: !!document.querySelector('.backbar, .viewsw') && getComputedStyle(document.querySelector('.backbar, .viewsw')).display !== 'none' }));   // 2026-12-18 308: 청소·재실은 돌아가기 줄 대신 운영판 보기 전환
    rec('TV 보기 켠 채 다른 화면 → 상단 메뉴 다시 보임', hid === 'none' && !s.tv && s.head !== 'none' && s.back, `TV 중 머리 ${hid} → 이동 후 TV ${s.tv} · 머리 ${s.head} · 돌아가기 줄 ${s.back}`);
    rec('오류 없음(관리자)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // (2) 프론트: 재실 청소 요청 저장 → 화면 아래 "저장됨" 확인 문구, 잘못 넣으면 빨간 안내
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    await page.click('#menuBtn:visible, #rail .rmenu:visible'); await page.waitForTimeout(300);
    await page.locator('[data-tab="svc"]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    // 2026-12-09 「재실 청소 요청」 목록을 없앰: 요청 전 재실 = 요약 [요청 없음]으로 거른 청소표 → 호수 → 방 창의 [청소 요청 입력하기]
    const id = ((await ctRowsBy(page, 'sNo'))[0] || {}).id;
    await openStayReq(page, id);
    await setTime(page, 'rf-' + id, '14:00'); await setTime(page, 'rt-' + id, '11:00');
    await page.locator(`[data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(300);
    const bad = await toastOf(page);
    rec('잘못된 시간 → 빨간 안내(화면 아래)', bad.on && /hot/.test(bad.cls) && /복귀 예정 시각/.test(bad.text), `${bad.cls} · "${bad.text.slice(0, 40)}"`);
    await setTime(page, 'rf-' + id, '11:00'); await setTime(page, 'rt-' + id, '13:00');
    await page.locator(`[data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(400);
    const ok = await toastOf(page);
    rec('요청 저장 → "저장됨 · 키핑 화면에 올라갔습니다"', ok.on && /\bok\b/.test(ok.cls) && /11:00~13:00/.test(ok.text) && /저장됨/.test(ok.text) && /키핑 화면/.test(ok.text), `"${ok.text.slice(0, 80)}"`);
    await page.evaluate(() => document.getElementById('dlg').close());
    // 퇴실 완료도 같은 확인 문구
    const co = page.locator('[data-svc="co"]').filter({ visible: true }).first();
    if (await co.count()) { await co.click(); await page.waitForTimeout(400); const t = await toastOf(page); rec('퇴실 완료 → 확인 문구', t.on && /퇴실 완료 — 저장됨/.test(t.text), `"${t.text.slice(0, 80)}"`); }
    // 시간 입력(2026-12-05): 브라우저 시간 칸 없음 · 숫자 칸 하나 + "시"·"분" 두 칸 · 빠른 시간대 단추 없음 · 숫자로 치면 바로 채워짐
    const id2 = ((await ctRowsBy(page, 'sNo')).find(x => x.id !== id) || {}).id;
    await openStayReq(page, id2);
    const tk = await page.evaluate(id => ({ native: [...document.querySelectorAll('#dlg input[type=time]')].length, sel: document.querySelectorAll(`#rf-${CSS.escape(id)} + .tpkw select`).length, txt: document.querySelectorAll(`#rf-${CSS.escape(id)} + .tpkw input.tpkt`).length, pre: document.querySelectorAll('[data-tpre], .tpre').length }), id2);
    await typeTime(page, 'rf-' + id2, '1400'); await typeTime(page, 'rt-' + id2, '16');
    const pv = await page.evaluate(id => [document.getElementById('rf-' + id).value, document.getElementById('rt-' + id).value, document.querySelector(`#rf-${CSS.escape(id)} + .tpkw .tpkh`).value], id2);
    rec('시간: 오전/오후 칸 없음 · 숫자 칸 + 시·분 두 칸 · 빠른 시간대 단추 없음 · "1400" · "16"을 치면 14:00 · 16:00', tk.native === 0 && tk.sel === 2 && tk.txt === 1 && tk.pre === 0 && pv[0] === '14:00' && pv[1] === '16:00' && pv[2] === '14', `시간 칸 ${tk.native} · 숫자 칸 ${tk.txt} · 고르기 ${tk.sel} · 빠른 ${tk.pre} · 값 ${pv.join('/')}`);
    // 청소 종류 바꾸기(요청 칸 안)
    const kb = page.locator(`.sedit [data-svc^="kind"][data-id="${id2}"]`).first();
    const kl = (await kb.innerText()).trim(); await kb.click(); await page.waitForTimeout(400);
    const kt = await toastOf(page), kl2 = (await page.locator(`.sedit [data-svc="kindfull"][data-id="${id2}"], .sedit [data-svc="kindlite"][data-id="${id2}"]`).first().innerText()).trim();
    rec('청소 종류 변경 버튼 + 확인 문구', /(재실청소|전체재실)로 변경/.test(kl) && kl !== kl2 && /청소 종류 → .*저장됨/.test(kt.text), `${kl} → ${kl2} · "${kt.text.slice(0, 60)}"`);
    await page.locator(`[data-svc="req"][data-id="${id2}"]`).click(); await page.waitForTimeout(400);
    const k2 = await page.evaluate(id => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')['2026-12-02__' + id]; return d && d.reply ? d.reply.window : ''; }, id2);
    rec('숫자로 친 시간대로 저장', k2 === '14:00~16:00', k2 || '없음');
    await page.evaluate(() => document.getElementById('dlg').close());
    // 공통 반응: 처리 대기에서 업무 보내기 → 화면 아래 알림
    await page.click('#menuBtn:visible, #rail .rmenu:visible'); await page.waitForTimeout(300);
    await page.locator('[data-tab="work"]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    if (await page.locator('#fRoom').count()) {
      await page.fill('#fRoom', '305'); await page.fill('#fTitle', '공통 반응 시험');
      if (await page.locator('select#fBld').count()) await page.selectOption('#fBld', '');   // 2026-12-04 ERR-028: 동 기본값이 보고 있는 동이 됐다 → 막히는 경우를 보려면 동을 비운다
      await page.evaluate(() => { const t = document.getElementById('opsToast'); if (t) { t.className = 'opstoast'; t.textContent = ''; } });
      await page.waitForTimeout(5200);   // 앞 알림이 사라진 뒤
      await page.locator('#newForm .btn.main', { hasText: '보내기' }).first().click(); await page.waitForTimeout(1100);
      const et = await toastOf(page);   // 동을 안 고름(본관·신관 모두 305) → 빨간 안내
      rec('업무 보내기 막힘 → 화면 아래 빨간 안내', et.on && /hot/.test(et.cls) && /동을 골라/.test(et.text), `${et.cls} · "${et.text.slice(0, 60)}"`);
      if (await page.locator('#fBld').count()) await page.selectOption('#fBld', { index: 1 });
      await page.locator('#newForm .btn.main', { hasText: '보내기' }).first().click(); await page.waitForTimeout(1500);
      const wt = await toastOf(page);
      rec('업무 보내기 → 화면 아래 반응', wt.on && /\bok\b/.test(wt.cls) && /보냈|등록/.test(wt.text) && !/재실 요청/.test(wt.text), `${wt.cls} · "${wt.text.slice(0, 60)}"`);
      // 업무 상태 바꾸기(공통 반응 · 상태 문구)
      await page.evaluate(async () => { window.__guardRole = 'HK'; try { await OPS.Core.createTask({ kind: 'issue', title: '상태 시험', room: '306', toDept: 'FO', priority: '일반' }, { name: 'qa', uid: '', role: 'HK' }); } finally { window.__guardRole = ''; } });
      await page.waitForTimeout(5200);
      const go = page.locator('.task', { hasText: '상태 시험' }).locator('[data-act]').first();
      if (await go.count()) { const lb = (await go.innerText()).trim(); await go.click(); await page.waitForTimeout(900); const mt = await toastOf(page); rec('업무 상태 바꾸기 → "→ 상태 — 저장됨"', mt.on && /상태 시험 → .*/.test(mt.text), `${lb} · "${mt.text.slice(0, 60)}"`); }
      else rec('업무 상태 바꾸기 → "→ 상태 — 저장됨"', false, '버튼 없음');
    } else rec('업무 보내기 → 화면 아래 반응', false, '등록 칸 없음');
    rec('오류 없음(프론트)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
