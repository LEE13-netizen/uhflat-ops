/* 「오늘 불출 가능」 남은 수 계산 초안(질문 558) — 그림과 검산용. 앱은 아직 이 파일을 쓰지 않는다.
   남은 수를 저장하지 않고 늘 다시 센다: 마지막으로 적은 창고 수 − 그 뒤 창고를 나갔거나 나갈 불출 + 그 뒤 회수
   c = { n, at } 창고에 있던 수 · 적은 시각 / D = 불출(deliveries) / R = 회수 기록 [{ item, qty, at }] / item = 품목 */
(function (G) {
  function remain(c, D, R, item) {
    if (!c) return null;                                   // 한 번도 안 적음 → 숫자를 지어내지 않는다
    let n = c.n, wait = 0;
    (D || []).forEach(d => {
      const q = (d.items || {})[item] || 0; if (!q) return;
      const end = d.cancel || d.fail, took = d.go || d.done, out = took ? took.at : null;
      if (end) { if (took && out <= c.at && end.at > c.at) n += q; return; }   // 적기 전에 들고 나갔다가 못 드리고 돌아온 것
      if (out == null) { n -= q; wait += q; }              // 접수만 된 것 = 창고에 있지만 이미 약속함
      else if (out > c.at) n -= q;                         // 적은 뒤에 나감. 적기 전에 나간 것은 적은 수에 이미 빠져 있음
    });
    (R || []).forEach(r => { if (r.item === item && r.at > c.at) n += r.qty; });
    return { n, wait, shelf: n + wait };                   // shelf = 지금 창고에 있어야 할 수 → 다음 날 아침 처음 값
  }
  // 오늘 퇴실 뒤 회수 예정: 나간 불출 중 아직 회수 안 했고, 그 방 손님이 오늘 나가는 것 + 키핑이 직접 더한 것(OPS로 안 나간 물건)
  //   outs = { 객실 id: 퇴실 예정 시각 글 } · R의 dlv = 회수한 불출 번호 · extra = [{ item, qty, back(회수함) }]
  function due(D, R, outs, extra, item) {
    const got = new Set((R || []).map(r => r.dlv)), rooms = (D || []).filter(d => d.done && !d.cancel && !d.fail && (d.items || {})[item] && !got.has(d.id) && outs[d.roomId]).map(d => ({ room: d.roomId, qty: d.items[item], at: outs[d.roomId] }));
    const add = (extra || []).filter(x => x.item === item && !x.back).reduce((n, x) => n + x.qty, 0);
    return { n: rooms.reduce((n, r) => n + r.qty, 0) + add, rooms, add };
  }
  G.Avail558 = { remain, due }; if (typeof module !== "undefined") module.exports = G.Avail558;
})(typeof window !== "undefined" ? window : globalThis);
