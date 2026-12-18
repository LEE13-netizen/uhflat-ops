// 2026-12-18 대표 화면(Mac Safari, 창 약 1840px · 운영 주소) 지적(Ops 10기 전달, 원문 "운형판 호수 카드한칸에 안들어오는거랑 / 색상 짤리는거 확인 좀"):
//   ① 운영판(배치도) 칸 안에 호수 글자가 다 들어가지 않음 → 글자 크기를 칸 너비에서 정함(web/ops-board.css, cqw)
//   ② 객실 창 [청소 요청 입력하기]의 검정 바탕이 글자 폭만큼 안 늘어남 → 원인: web/ui-v2.css의 ①②③ 번호 원(.stepn, 22px)이 청소 단계 단추 묶음 div.stepn에도 걸림 → span.stepn만
//   ③ 객실 창을 내리면 닫기(×)가 창 위 · 오른쪽에서 잘림(붙는 자리 top 값이 예전 스크롤 구조 기준) · 초점 테두리가 원 바깥 → web/ui-a.css
//   ④ [이 객실로 보내기] · [안내 보내기]가 안내 줄을 사이에 두고 갈라짐 → 단추 한 줄 + 안내 줄 아래(js/app.js)
//   Chromium · WebKit 둘 다(QA_BROWSER=webkit — GitHub 전체 자동 점검 webkit 줄에도 넣음). 가짜 자료
const { chromium, open, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const fit = () => {   // 운영판 칸마다 호수 글자 상자가 칸 상자 안에 있는지
  const o = { n: 0, bad: 0, ex: [] };
  document.querySelectorAll('.fpw.ops .fpc .fpn').forEach(s => {
    const c = s.closest('.fpc'), C = c.getBoundingClientRect(), r = s.getBoundingClientRect(); if (!C.width) return; o.n++;
    if (r.left < C.left - 0.5 || r.right > C.right + 0.5 || r.top < C.top - 0.5 || r.bottom > C.bottom + 0.5) { o.bad++; if (o.ex.length < 4) o.ex.push(s.textContent + ' 칸 ' + C.width.toFixed(1) + ' 글자 ' + r.width.toFixed(1)); }
  });
  return o;
};
async function stayDlg(page) {   // 프론트: 청소 · 재실 → [재실] 거르기 → 첫 줄 호수 = 요청 전 재실 방 창
  await go(page, 'svc'); await page.waitForTimeout(400);
  await page.evaluate(() => { const g = document.querySelector('[data-svgo="stay"]'); if (g) g.click(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { const r = document.querySelector('#ctCard tr[data-ctrow] .ctroom'); if (r) r.click(); }); await page.waitForTimeout(600);
  return !!(await page.locator('#dlg[open]').count());
}
(async () => {
  const b = await chromium.launch();
  // ① 운영판: PC 1280 · 1440 · 1840 · 아주 좁은 판(판 최소 너비를 풀어 칸이 28px까지 좁아짐 — 고치기 전에는 여기서 12px 호수가 넘쳤음) · 휴대폰(층 펼침)
  for (const [mobile, w, squeeze] of [[false, 1280, 0], [false, 1440, 0], [false, 1840, 0], [false, 1100, 1], [true, 0, 0]]) {
    const tag = mobile ? '휴대폰' : 'PC ' + w + (squeeze ? ' · 판 최소 너비 없음' : '');
    const { ctx, page, log } = await open(b, { role: 'fo', mobile, bmode: '' });
    if (!mobile) await page.setViewportSize({ width: w, height: 900 });
    await go(page, 'board'); await page.waitForTimeout(500);
    if (squeeze) { await page.addStyleTag({ content: '.fpw.ops .opsgrid{min-width:0!important}' }); await page.waitForTimeout(200); }
    if (mobile) { const fh = page.locator('.fph').first(); if (await fh.count()) { await fh.click(); await page.waitForTimeout(300); } }
    const m = await page.evaluate(fit);
    rec(tag + ' 운영판 호수 글자가 칸 안에(넘침 0)', m.n > 0 && m.bad === 0, JSON.stringify(m));
    rec(tag + ' 오류 없음', !log.filter(x => !/cdnjs|jsdelivr|Failed to load resource|ERR_TUNNEL|net::/.test(x)).length, log.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // ②~④ 객실 창(재실 · 요청 전): PC 1840 · 휴대폰
  for (const mobile of [false, true]) {
    const tag = mobile ? '휴대폰' : 'PC 1840';
    const { ctx, page, log } = await open(b, { role: 'fo', mobile });
    if (!mobile) await page.setViewportSize({ width: 1840, height: 1000 });
    if (!(await stayDlg(page))) { rec(tag + ' 재실 방 창 열림', false, '창 없음'); await ctx.close(); continue; }
    const q = await page.evaluate(() => {
      const d = document.querySelector('#dlg[open]'), n = d.querySelector('[data-stepreq]');
      if (!n) return { none: 1 };
      const r = n.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(n); const tr = t.getBoundingClientRect();
      const a = d.querySelector('#roomNew'), p = d.querySelector('#roomTpl'), note = d.querySelector('.acts > .resvonly');
      const ar = a && a.getBoundingClientRect(), pr = p && p.getBoundingClientRect(), nr = note && note.getBoundingClientRect();
      return { w: +r.width.toFixed(1), text: +tr.width.toFixed(1), inside: tr.left >= r.left - 0.5 && tr.right <= r.right + 0.5, sw: n.scrollWidth, cw: n.clientWidth,
        row: a && p ? Math.abs(ar.top - pr.top) < 2 : null, noteBelow: note && a ? nr.top >= ar.bottom - 1 : null };
    });
    rec(tag + ' [청소 요청 입력하기] 바탕이 글자 전체를 덮음', !q.none && q.inside && q.sw <= q.cw + 1 && q.w >= q.text, JSON.stringify(q));
    if (q.row !== null) rec(tag + ' [이 객실로 보내기] · [안내 보내기] 한 줄', q.row, JSON.stringify(q));
    if (q.noteBelow !== null) rec(tag + ' 안내 줄은 단추 아래', q.noteBelow, JSON.stringify(q));
    for (const sc of [0, 400]) {   // 창을 내려도 제목 줄 · 닫기(×)가 창 안에
      await page.evaluate(v => { document.getElementById('dlg').scrollTop = v; }, sc); await page.waitForTimeout(200);
      const x = await page.evaluate(() => { const d = document.getElementById('dlg'), D = d.getBoundingClientRect(), X = document.getElementById('dlgX').getBoundingClientRect(), H = d.querySelector('.dlg h3').getBoundingClientRect(), bw = parseFloat(getComputedStyle(d).borderTopWidth) || 0;
        return { st: d.scrollTop, xTop: +(X.top - D.top - bw).toFixed(1), xRight: +(D.right - bw - X.right).toFixed(1), hTop: +(H.top - D.top - bw).toFixed(1) }; });
      rec(tag + ` 창 ${sc ? '내림' : '처음'}: 닫기(×) · 제목 줄이 창 안`, x.xTop >= 0 && x.xRight >= 0 && x.hTop >= -0.5, JSON.stringify(x));
    }
    await page.focus('#dlgX'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(150);
    const ring = await page.evaluate(() => { const e = document.activeElement, cs = getComputedStyle(e); return { id: e.id, off: parseFloat(cs.outlineOffset), w: parseFloat(cs.outlineWidth) }; });
    rec(tag + ' 닫기(×) 초점 테두리가 원 안쪽(창 끝에서 안 잘림)', ring.id !== 'dlgX' || ring.off + ring.w <= 0.5, JSON.stringify(ring));
    rec(tag + ' 객실 창 오류 없음', !log.filter(x => !/cdnjs|jsdelivr|Failed to load resource|ERR_TUNNEL|net::/.test(x)).length, log.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // ⑤ ①②③ 번호 원(span.stepn)은 그대로 22px — 프론트 작업대
  { const { ctx, page } = await open(b, { role: 'fo' }); await go(page, 'work'); await page.waitForTimeout(400);
    const s = await page.evaluate(() => { const e = document.querySelector('span.stepn'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
    rec('작업대 ① ② ③ 번호 원은 그대로(22px)', !s || (s.w === 22 && s.h === 22), JSON.stringify(s)); await ctx.close(); }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
