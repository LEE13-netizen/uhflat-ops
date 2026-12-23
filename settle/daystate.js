/* 정산 날짜별 완료 상태(2026-12-22 대표 지시 D, Ops 11기 전달) — 일일 · 월 정산이 같은 함수 · 같은 말을 쓴다(원칙 4 · 6).
   날짜마다 하나: 일치 / 특이사항 정리됨 / 확인 남음 n건 / 대조 전.
   - 자료 = 그 자리에서 올린 플랫폼 파일의 일일 대조 결과(SettleDaily.run)뿐. 서버에는 날짜별 결과가 없다(settle_runs = 기간 끝날 · 채널 합계만)
     → 파일을 올리지 않은 날 · 파일이 없는 플랫폼의 예약이 있는 날은 「대조 전」. 대조하지 않은 것을 일치로 보이지 않는다.
   - 확인 남음 = 특이사항을 적지 않은 불일치 + 「설명 안 됨」 금액이 남은 플랫폼(SettleExplain.parts의 rest, 1곳 = 1건). 정리됨은 금액이 맞다는 뜻이 아니다.
   - 계산하지 않는다: 엔진 결과를 날짜로 거르고 세기만 한다. */
(function (G) {
  "use strict";
  const NAME = { ok: "일치", done: "특이사항 정리됨", left: "확인 남음", pre: "대조 전" };
  const md = d => +String(d).slice(5, 7) + "/" + +String(d).slice(8, 10);
  const toks = r => String(r || "").split(/\s*[·,]\s*/).map(x => x.replace(/[^0-9]/g, "")).filter(Boolean);
  // 적은 특이사항 ↔ 예약: 같은 날짜 · 예약번호 뒤 4자리 · 방이 겹침(월은 여러 방을 한 줄로 적음). 번호가 없으면 날짜 · 방 글자가 똑같을 때만
  function hit(p, x) {
    if (String(x.occurred_on || "") !== p.date || String(x.res_last4 || "") !== p.l4) return false;
    if (!p.l4) return G.SettleIssues.roomKey(x.room) === G.SettleIssues.roomKey(p.room);
    const a = toks(p.room), b = toks(x.room);
    return !a.length || !b.length || a.some(t => b.includes(t));
  }
  // 적지 않은 예약만. 번호 없는 줄은 특이사항 하나가 예약 하나만 덮는다(서로 다른 예약을 한 번에 지우지 않게)
  function unnoted(list, issues) {
    const used = new Set();
    return list.filter(p => { const i = (issues || []).findIndex((x, k) => !used.has(k) && hit(p, x)); if (i < 0) return true; if (!p.l4) used.add(i); return false; });
  }
  const probOf = p => ({ date: p.date, room: p.roomText || "", l4: G.SettleIssues.last4(p.resNo), bld: p.bld || "", ch: p.chKey || p.channel || "", v: (p.sheetAmount || 0) - (p.platformAmount || 0) });

  // o = { d, r: 일일 대조 결과 | null, bld: all | main | annex, issues: 적은 특이사항, extra: 월 대조에서만 나온 예약 [{date, room, l4, bld, i}] }
  function of(o) {
    const L = G.SettleLedger, X = G.SettleExplain, r = o.r, d = o.d, B = o.bld && o.bld !== "all" ? o.bld : null, inB = p => !B || p.bld === B || !p.bld;   // 동 모름은 어느 동에서나(결정 442)
    const ex0 = (o.extra || []).filter(p => p.date === d && inB(p));
    const cover = !!(r && !r.outRange && !r.noPlatform && r.range && d >= r.range.from && d <= r.range.to && !(r.outRows && r.outRows.miss.includes(d.slice(0, 7))));
    const all = cover ? r.problems.filter(p => p.date === d).map(probOf).filter(inB) : [];
    const extra = ex0.filter(p => !all.some(q => (p.l4 ? q.l4 === p.l4 : !q.l4) && (toks(p.room).some(t => toks(q.room).includes(t)) || toks(p.room).join() === toks(q.room).join())));   // 일일 대조에 이미 있는 예약은 한 번만
    const leftD = unnoted(all, o.issues), leftM = unnoted(extra, o.issues), rest = [], miss = [];
    let n = 0;
    if (cover) {
      const files = new Set(r.fileChs || []);
      (B && r.byDateB ? [[r.byDateB[B][d], p => p.bld === B], [r.byDateB.none[d], p => !p.bld]] : [[r.byDate[d], () => true]]).forEach(([row, mine]) => Object.keys(row || {}).forEach(ch => {
        const e = row[ch]; if (L.isNonPlat(ch)) return;   // 현장결제 · VIP · 기타 결제 = 대조할 파일이 원래 없음
        n += e.n_ok || 0;
        const file = files.has(ch) || !!e.platform;
        if (e.n_skip > 0) { miss.push(L.isNoCh(ch) || ch === "채널 미확인" ? `채널 모름 ${e.n_skip}건` : file ? `${ch} 파일 기간 밖 ${e.n_skip}건` : `${ch} 파일 없음`); return; }   // 대조 안 한 예약의 금액이 섞여 있어 나머지를 말할 수 없음
        const P = X.parts({ file, diff: file ? e.sheet - e.platform : null }, all.filter(p => p.ch === ch && mine(p)).map(p => ["", p.v]));
        if (P && P.rest) rest.push({ ch, v: P.rest });
      }));
    }
    const bad = all.length + extra.length, left = leftD.length + leftM.length + rest.length, why = [];
    if (bad) why.push(`불일치 ${bad}건 중 특이사항 적음 ${bad - leftD.length - leftM.length}건`);
    rest.forEach(x => why.push(`${x.ch} 설명 안 됨 ${X.sign(x.v)}`));
    [...new Set(miss)].forEach(t => why.push(t));
    let k = left ? "left" : !cover || miss.length || !(n + bad) ? "pre" : bad ? "done" : "ok";
    if (k === "pre" && !why.length) why.push(r && r.outRange ? r.outRange.text : cover ? "대조할 플랫폼 예약이 없습니다" : r ? "올린 플랫폼 파일 기간 밖입니다" : "그날 플랫폼 파일을 올리면 대조합니다");
    return { d, k, n: left, text: NAME[k] + (k === "left" ? ` ${left}건` : ""), why, miss, rest, daily: leftD.length + rest.length, month: leftM };
  }
  // 여러 날 한 줄: "31일 중 일치 20 · 정리됨 6 · 확인 남음 2 · 대조 전 3" + 다음에 볼 날(확인 남은 첫 날)
  function sum(list) {
    const c = { ok: 0, done: 0, left: 0, pre: 0 }; list.forEach(s => { c[s.k]++; });
    const S = { ok: "일치", done: "정리됨", left: "확인 남음", pre: "대조 전" };
    return { c, text: `${list.length}일 중 ` + (["ok", "done", "left", "pre"].filter(k => c[k]).map(k => `${S[k]} ${c[k]}`).join(" · ") || "없음"), kind: c.left ? "bad" : c.pre || !list.length ? "wait" : "ok",
      next: list.find(s => s.k === "left") || null, miss: [...new Set([].concat(...list.map(s => s.miss)).filter(t => / 파일 없음$/.test(t)))] };
  }
  const vkind = s => (s.k === "left" ? "bad" : s.k === "pre" ? "wait" : "ok");
  G.SettleDayState = { of, sum, vkind, md, NAME };
})(typeof window !== "undefined" ? window : globalThis);
