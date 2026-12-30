// 621 새 시험 자료에서 드러남: 키핑 「다음 할 일」에 할 일이 넷을 넘을 때만 나오는 단추. 휴대폰 누르는 칸 44px(대표 결정 261) — web/web.css .nq-more.lnk가 40px
module.exports = { id: 'k18', title: '휴대폰 키핑 화면 「남은 n건 보기」 단추 높이가 40px(기준 44px)', from: '621', fixed: false, ui: true,
  async run(t) { const { page: p, ctx } = await t.ui.open(t.browser, { role: 'hk', mobile: true, time: t.D + 'T10:30:00+09:00', left: true });
    await p.evaluate(async D => { const g = window.__guardRole; window.__guardRole = 'MG'; const R = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, L = Object.keys(R).filter(k => /^main-/.test(k) && /^퇴실/.test(R[k].stay)).slice(0, 6), at = Date.parse(D + 'T10:00:00+09:00');
      for (const id of L) await OPS.Store.set('roomSvc', D + '__' + id, { date: D, roomId: id, propertyId: 'main', updatedAt: at, log: [], co: { uid: '', by: '시험직원', role: 'FO', at } }); window.__guardRole = g || ''; }, t.D); await p.waitForTimeout(400);
    for (const tab of ['work', 'svc']) { await t.ui.go(p, tab); await p.waitForTimeout(500); if (await p.locator('.nq-more.lnk').filter({ visible: true }).count()) break; }
    const h = await p.evaluate(() => [...document.querySelectorAll('.nq-more.lnk')].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().height))); await ctx.close();
    t.pre('「남은 n건 보기」 단추가 보임', h.length > 0); return { ok: h.every(x => x >= 44), got: h.join(' · ') + 'px' }; } };
