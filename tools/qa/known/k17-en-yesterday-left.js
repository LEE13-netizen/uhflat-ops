// 621 새 시험 자료(어제 청소를 못 끝낸 방)에서 드러남: 그 방이 있을 때만 나오는 안내가 영어 사전에 없음. ui-en-houseman은 그런 방이 없는 자료라 몰랐다
module.exports = { id: 'k17', title: '어제 못 끝낸 방이 있으면 영어 키핑 화면(청소표 · 처리 대기)에 한글 안내가 남음', from: '621', fixed: false, ui: true,
  async run(t) { const { page: p, ctx } = await t.ui.open(t.browser, { role: 'hk', mobile: true, time: t.D + 'T10:30:00+09:00', left: true });
    await p.evaluate(() => { localStorage.setItem('opsFrameUi:lang', 'en'); OPS.I18n.set('en'); }); await p.waitForTimeout(400); const got = {};
    for (const tab of ['svc', 'work']) { await t.ui.go(p, tab); await p.waitForTimeout(500);
      got[tab] = await p.evaluate(() => { const L = [], w = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const e = n.parentElement; if (e && e.getClientRects().length && !e.closest('[data-noi18n], details:not([open]) > :not(summary)') && /어제|미완료|받은 업무는/.test(n.nodeValue)) L.push(n.nodeValue.trim().replace(/\s+/g, ' ')); } return [...new Set(L)]; }); }
    const has = await p.evaluate(() => /12\/0?1|yesterday|어제/i.test(document.getElementById('view').innerText)); await ctx.close(); t.pre('어제 못 끝낸 방 안내가 화면에 있음', has || got.svc.length || got.work.length);
    const L = [...got.svc.map(x => '청소표: ' + x), ...got.work.map(x => '처리 대기: ' + x)]; return { ok: !L.length, got: L.slice(0, 6).join(' / ') || '한글 없음' }; } };
