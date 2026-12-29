/* 정산 날짜별 완료 상태(2026-12-22 대표 지시 D, Ops 11기 전달) — 일일 · 월 정산이 같은 함수 · 같은 말을 쓴다(원칙 4 · 6).
   날짜마다 하나: 일치 / 특이사항 정리됨 / 확인 남음 n건 / 대조 전 / 예약 없음(그날 체크인 예약 0건 — 일치로 세지 않음).
   - 자료 = 그 자리에서 올린 플랫폼 파일의 일일 대조 결과(SettleDaily.run)뿐. 서버에는 날짜별 결과가 없다(settle_runs = 기간 끝날 · 채널 합계만)
     → 파일을 올리지 않은 날 · 파일이 없는 플랫폼의 예약이 있는 날은 「대조 전」. 대조하지 않은 것을 일치로 보이지 않는다.
   - 확인 남음 = 특이사항을 적지 않은 불일치 + 「설명 안 됨」 금액이 남은 플랫폼(SettleExplain.parts의 rest, 1곳 = 1건). 정리됨은 금액이 맞다는 뜻이 아니다.
   - 계산하지 않는다: 엔진 결과를 날짜로 거르고 세기만 한다. */
(function (G) {
  "use strict";
  const NAME = { ok: "일치", done: "특이사항 정리됨", left: "확인 남음", pre: "대조 전", none: "예약 없음" };
  const md = d => +String(d).slice(5, 7) + "/" + +String(d).slice(8, 10);
  const toks = r => String(r || "").split(/\s*[·,]\s*/).map(x => x.replace(/[^0-9]/g, "")).filter(Boolean);
  // 적은 특이사항 ↔ 예약: 같은 날짜 · 예약번호 뒤 4자리 · 방이 겹침(월은 여러 방을 한 줄로 적음). 번호가 없으면 날짜 · 방 글자가 똑같을 때만
  function hit(p, x) {
    if (G.SettleNotes && G.SettleNotes.loose(x)) return false;   // 「이상 없음」 · 예약을 고르지 않고 적은 것은 불일치 한 건을 정리한 것이 아니다(537 · 539)
    if (G.SettleDirect && G.SettleDirect.isDirect(x) && p.ch && !G.SettleDirect.noMethod(p.ch)) return false;   // 파일 없이 「직접 확인함」 한 기록이 파일로 찾은 차이를 정리한 것으로 만들지 않는다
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
  const probOf = p => ({ none: /^(플랫폼미확인|플랫폼 누락|수동 확인 필요)$/.test(p.status || ""), date: p.date, room: p.roomText || "", l4: G.SettleIssues.last4(p.resNo), bld: p.bld || "", ch: p.chKey || p.channel || "", soft: !!p.soft, v: (p.sheetAmount || 0) - (p.platformAmount || 0) });

  // 그 날짜를 대조했나: 파일이 있고, 파일 기간 안이고, 연동 자료 밖 달이 아님
  const covered = (r, d) => !!(r && !r.outRange && !r.noPlatform && r.range && d >= r.range.from && d <= r.range.to && !(r.outRows && r.outRows.miss.includes(d.slice(0, 7))));
  // 월 대조에서만 나온 예약(일일 대조에 이미 있는 예약은 뺌 — 한 번만 셈)
  function only(extra, r, d, bld) {
    const B = bld && bld !== "all" ? bld : null, inB = p => !B || p.bld === B || !p.bld, all = covered(r, d) ? r.problems.filter(p => p.date === d).map(probOf).filter(inB) : [];
    return (extra || []).filter(p => p.date === d && inB(p) && !all.some(q => (p.l4 ? q.l4 === p.l4 : !q.l4) && (toks(p.room).some(t => toks(q.room).includes(t)) || toks(p.room).join() === toks(q.room).join())));
  }

  // o = { d, r: 일일 대조 결과 | null, bld: all | main | annex, issues: 적은 특이사항, extra: 월 대조에서만 나온 예약 [{date, room, l4, bld, i}],
  //       led: 그날 예약표 장부(SettleLedger.sheetByCheckin의 그 날짜 칸, 연동 자료일 때만) }
  function of(o) {
    const L = G.SettleLedger, X = G.SettleExplain, r = o.r, d = o.d, B = o.bld && o.bld !== "all" ? o.bld : null, inB = p => !B || p.bld === B || !p.bld;   // 동 모름은 어느 동에서나(결정 442)
    const cover = covered(r, d);
    const all = cover ? r.problems.filter(p => p.date === d).map(probOf).filter(inB) : [];
    const extra = only(o.extra, r, d, o.bld);
    // 파일을 올리지 않은 플랫폼의 「파일에 없음」은 고칠 것이 아니라 파일을 기다리는 것
    const noF = p => cover && p.none && p.ch && !L.isNonPlat(p.ch) && !(r.fileChs || []).includes(p.ch), rest = [], miss = [];
    const leftD = unnoted(all, o.issues).filter(p => !noF(p)), leftM = unnoted(extra, o.issues).filter(p => !noF(p)); all.concat(extra).filter(noF).forEach(p => miss.push(`${L.label(p.ch)} 파일 없음`));
    let n = 0, sheet = 0, np = 0, pv = 0;   // n = 맞은 플랫폼 예약, np = 대조 파일이 원래 없는 예약
    if (cover) {
      const files = new Set(r.fileChs || []);
      (B && r.byDateB ? [[r.byDateB[B][d], p => p.bld === B], [r.byDateB.none[d], p => !p.bld]] : [[r.byDate[d], () => true]]).forEach(([row, mine]) => Object.keys(row || {}).forEach(ch => {
        const e = row[ch]; sheet += e.sheet || 0; if (L.isNonPlat(ch)) { np += e.n_all || 0; return; }   // 현장결제 · VIP · 기타 결제 = 대조할 파일이 원래 없음
        if (o.direct && G.SettleDirect && G.SettleDirect.noMethod(ch, r.fileChs || []) && !e.n_bad) return;   // 대조 방법이 없는 플랫폼 = 직접 확인(결정 477, 아래에서 셈)
        if ((L.isNoCh(ch) || ch === "채널 미확인") && e.n_zero && e.n_zero >= Math.max(e.n_skip || 0, (e.n_all || 0) - (e.n_ok || 0) - (e.n_bad || 0))) return;   // 0원이고 메모뿐인 칸(점검 등)은 대조할 것이 없음(F9)
        n += e.n_ok || 0; if (e.n_prev) { np += e.n_prev; pv += e.n_prev; }   // 지난달부터 묵은 예약 = 그날 체크인이 아님 → 월 정산에서 확인, 이 날은 막지 않음
        const file = files.has(ch) || !!e.platform;
        if (e.n_skip > 0) { miss.push(L.isNoCh(ch) || ch === "채널 미확인" ? `채널 모름 ${e.n_skip}건` : e.n_edge && e.n_edge >= e.n_skip ? `예약 ${e.n_edge}건 대조 못 함(${e.edgeM} 예약표 자료 없음)` : e.n_nop && e.n_nop >= e.n_skip ? `1일 예약 ${e.n_nop}건 대조 못 함(앞 달 예약표 자료 없음)` : file ? `${L.label(ch)} 파일 기간 밖 ${e.n_skip}건` : `${L.label(ch)} 파일 없음`); return; }   // 대조 안 한 예약의 금액이 섞여 있어 나머지를 말할 수 없음
        if (!file && e.n_all > 0 && !e.n_ok && !e.n_bad) { miss.push(L.isNoCh(ch) || ch === "채널 미확인" ? `채널 모름 ${e.n_all}건` : `${L.label(ch)} 파일 없음`); return; }   // 장부에는 예약이 있는데 파일이 없어 대조하지 않음(C8 뒤로 n_skip에 안 잡힘) — 「일치」가 아니다
        if (e.n_miss) miss.push(`${L.label(ch)} 예약표에 있는데 대조 못 함 ${e.n_miss}건`);
        const P = X.parts({ file, diff: file ? e.sheet - e.platform : null }, all.filter(p => p.ch === ch && mine(p)).map(p => ["", p.v]).concat((r.items || []).filter(x => x.d === d && x.ch === ch && mine(x)).map(x => ["", x.v])));
        if (P && P.rest) rest.push({ ch, v: P.rest });
      }));
      // 예약표 장부에는 있는데 대조 결과에 없는 예약 · 금액이 있으면 다 대조한 날이 아니다
      const lk = Object.keys(o.led || {}).filter(ch => ch !== "기타 결제"), lost = Math.round(lk.reduce((a, ch) => a + (o.led[ch].sheet || 0), 0) - sheet), ln = lk.filter(ch => !L.isNonPlat(ch) && !(o.direct && G.SettleDirect && G.SettleDirect.noMethod(ch, r.fileChs || []))).reduce((a, ch) => a + (o.led[ch].n_all || 0), 0);
      //   링크페이 · 쿠팡 · B2B(직접 확인할 예약)만 있는 날은 여기서 「대조 안 됨」으로 세지 않는다 — 아래 직접 확인 수로 센다(결정 601 ③)
      if (lost >= 1) miss.push(`예약표에 대조 안 된 금액 ${lost.toLocaleString("ko-KR")}원`); else if (ln && !n && !all.length && !miss.length && !np) miss.push(`예약표 예약 ${ln}건 대조 안 됨`);
      const nl = r.lines && r.lines.days[d]; if (nl) miss.push(`플랫폼 파일 ${nl}줄 대조 못 함(예약표 기간 밖)`);   // 재검수 ③
      if (r.lines && r.lines.unread) miss.push(`플랫폼 파일에 못 읽은 줄 ${r.lines.unread} — 어느 날 예약인지 모름`);   // 재검수 ③ C4: 고치기 전에는 어느 날도 「일치」라고 할 수 없음
      ((r.lines && r.lines.noBld) || []).forEach(x => { if (parseInt(x.split(" ")[1], 10) === +d.slice(5, 7) && (!B || x.indexOf(B === "annex" ? "신관" : "본관") === 0)) miss.push(x + " 예약표 자료 없음"); });   // 재검수 ③ C16
      if (r.lines && r.lines.noCol) miss.push("상태 칸을 못 찾은 플랫폼 파일 있음 — 취소를 가릴 수 없음");   // 재검수 ③ C3
      { const x = r.lines && r.lines.fxD ? (r.lines.fxD[d] || 0) : 0; if (x) miss.push(`원화가 아닌 금액 ${x}줄`); }   // C21
      { const x = r.lines && r.lines.negD ? (r.lines.negD[d] || 0) : 0; if (x) miss.push(`금액 글자를 확실히 읽지 못한 ${x}줄`); }   // N5
      { const U = (r.uns || []).filter(x => x.d === d && (!B || (Number(x.room) >= 3000 ? "annex" : "main") === B)), T = U.filter(x => x.txt), N = U.filter(x => !x.txt); if (T.length) miss.push(`글자로 적힌 금액 ${T.length}칸`); if (N.length) miss.push(`구분 없는 금액 ${N.length}칸 ${Math.round(N.reduce((a, x) => a + x.a, 0)).toLocaleString("ko-KR")}원`); }   // N3: 색도 메모도 없어 합계에 못 넣은 칸
      { const u = r.lines && r.lines.unkD ? (r.lines.unkD[d] || 0) : 0; if (u) miss.push(`모르는 상태 예약 ${u}건 — 취소인지 확인`); }
      if (o.led) np += o.led["기타 결제"] ? 1 : 0;
    }
    // 결정 477: 직접 확인할 예약 — 남았으면 「확인 남음」, 다 했으면 「정리됨」
    //   파일이 없거나 기간 밖이어도 그날이 대조 방법 없는 예약뿐이면(o.solo, settle/direct.js) 직접 확인으로 끝난다 — 올린 파일에 어느 날인지 모르는 줄이 있으면 아님
    const LN = (!cover && r && r.lines) || {}, hold = !!(LN.unread || LN.noCol || (LN.days || {})[d] || (LN.fxD || {})[d] || (LN.negD || {})[d] || (LN.unkD || {})[d]), so = !cover && o.solo && o.solo.length ? o.solo : null;
    if (so && hold) miss.push("올린 플랫폼 파일에 읽지 못했거나 대조하지 못한 줄이 있어 아직 끝나지 않습니다");
    const dx = so && !hold ? so : cover && o.direct ? o.direct.filter(b => b.d === d && inB(b)) : [], dxOpen = dx.filter(b => b.s.k !== "ok");
    const bad = all.length + extra.length, left = leftD.length + leftM.length + rest.length + dxOpen.length, why = [];
    [...new Set(dx.map(b => b.ch))].forEach(c => { const a = dx.filter(b => b.ch === c), k = a.filter(b => b.s.k !== "ok").length; why.push(k ? `${c} 직접 확인 ${k}건 남음` : `${c} 직접 확인함 ${a.length}건`); });
    if (bad) { const w = bad - leftD.length - leftM.length; if (w) why.push(`불일치 ${bad}건 중 특이사항 적음 ${w}건`); };
    rest.forEach(x => why.push(`${L.label(x.ch)} 설명 안 됨 ${X.sign(x.v)}`));
    [...new Set(miss)].forEach(t => why.push(t)); if (pv) why.push(`${d.slice(8) === "01" ? "지난달" : "앞날"}부터 묵은 예약 ${pv}건 — ${d.slice(8) === "01" ? "" : "체크인한 날과 "}월 정산에서 확인`);
    const k = left ? "left" : (!cover && !(so && !hold)) || miss.length ? "pre" : bad || dx.length ? "done" : n ? "ok" : "none";
    if (k === "pre" && !why.length) why.push(r && r.outRange ? r.outRange.text : r && r.outRows && r.outRows.miss.includes(d.slice(0, 7)) ? "그 달 예약표 자료가 없어 대조하지 않았습니다" : r ? "올린 플랫폼 파일 기간 밖입니다" : "그날 플랫폼 파일을 올리면 대조합니다");
    if (k === "none") why.push(pv && pv === np ? "그날 새로 체크인한 예약이 없습니다" : np ? "그날 체크인은 대조할 플랫폼 파일이 원래 없는 결제뿐입니다" : "그날 체크인하는 예약이 없습니다");
    // 2026-12-24(Ops 11기): 고칠 예약이 있는 날과 구분 — 대조 방법이 없는 예약만 남은 날 = 「직접 확인 n건」, 파일이 없어서 못 본 날 = 「대조 전(파일 없음)」
    const dxo = k === "left" && left === dxOpen.length, nof = k === "pre" && miss.length && miss.every(t => / 파일 없음$/.test(t));
    const soft = k === "left" && !rest.length && !dxOpen.length && leftD.concat(leftM).every(p => p.soft);   // 남은 것이 모두 돈은 맞는 예약
    return { d, k, dxo, nof, soft, n: left, text: soft ? `금액은 맞음 · 고칠 것 ${left}건` : dxo ? `직접 확인 ${left}건` : nof ? "대조 전(파일 없음)" : (k === "none" && np ? "대조할 예약 없음" : NAME[k]) + (k === "left" ? ` ${left}건` : ""), why, miss, rest, daily: leftD.length + rest.length + dxOpen.length, month: leftM, cover };
  }
  // 여러 날 한 줄: "31일 중 일치 20 · 정리됨 6 · 확인 남음 2 · 대조 전 3" + 다음에 볼 날(확인 남은 첫 날)
  function sum(list) {
    const c = { ok: 0, done: 0, left: 0, pre: 0, none: 0 }, dx = list.filter(s => s.dxo).length, nf = list.filter(s => s.nof).length; list.forEach(s => { c[s.k]++; });
    const S = { ok: "일치", done: "정리됨", left: "확인 남음", pre: "대조 전", none: "예약 없음" };
    return { c, text: `${list.length}일 중 ` + (["ok", "done", "left", "pre", "none"].map(k => (k === "left" ? [c.left - dx ? `고칠 날 ${c.left - dx}` : "", dx ? `직접 확인 ${dx}` : ""].filter(Boolean).join(" · ") : k === "pre" ? [nf ? `파일 기다림 ${nf}` : "", c.pre - nf ? `대조 전 ${c.pre - nf}` : ""].filter(Boolean).join(" · ") : c[k] ? `${S[k]} ${c[k]}` : "")).filter(Boolean).join(" · ") || "없음"), kind: list.some(s => s.k === "left" && !s.soft) ? "bad" : c.left || c.pre || !list.length ? "wait" : "ok",
      next: list.find(s => s.k === "left" && !s.dxo) || list.find(s => s.k === "left") || null, miss: [...new Set([].concat(...list.map(s => s.miss)).filter(t => / 파일 없음$/.test(t)))] };
  }
  const vkind = s => (s.k === "left" && !s.soft ? "bad" : s.k === "left" ? "wait" : s.k === "pre" ? "wait" : "ok");
  G.SettleDayState = { of, only, sum, vkind, md, NAME };
})(typeof window !== "undefined" ? window : globalThis);
