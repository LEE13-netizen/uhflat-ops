/* 정산 1단계 「예약표 자체 점검」(대표 결정 374 · 375 · 376 = 가, 2026-12-20) — 플랫폼 파일 없이 예약표 연동 자료(0072 nights)만으로 본다.
   설계: docs/정산-예약표자체점검-설계메모.md. 화면 계산만(DB · 서버 · 정산 엔진 계산 기준 그대로). 그리기는 정산 공용 조각(audit-view.js).
   - ⑦ 이상 금액: 1박 금액이 CFG.cap 초과 또는 같은 객실 타입(그 달 · 그 동) 1박 평균의 CFG.mult배 초과.
       평균은 cap을 넘는 밤을 빼고 낸다(18억 같은 칸 하나가 평균을 끌어올려 다른 밤을 숨기지 않게). 객실 타입을 모르면 그 동 평균.
   - ② 같은 예약 두 방: 같은 예약(가짜 번호) · 같은 날짜 · 같은 1박 금액이 다른 방에 — 엔진(recon.js)의 "시트 중복 의심"과 같은 기준을 대조 없이.
   - ⑧ 정보 누락: 금액이 있는데 채널을 모르거나, OTA 칸인데 예약번호가 없는 예약.
   - 결정 376 = 가: 이상 금액은 월 합계에서 빼지 않는다. flagAmt(확인 필요 금액)를 따로 돌려주고 화면이 "포함"을 크게 보인다.
   - 2026-12-21 대표 결정(원문 "중복 금액도 넣기"): ② 같은 예약 두 방의 겹친 금액(두 번 센 쪽)도 flagAmt에 넣는다. ⑦과 같은 밤은 한 번만. flagBy = 동별 { amt, dup }.
   손님 이름 · 연락처 · 메모 원문은 이 자료에 없다(결정 91 · 272). 예약번호는 가짜 번호라 화면에 쓰지 않는다. */
(function (G) {
  "use strict";
  // 결정 375 = 가: 처음 기준 — 바꿀 곳은 여기 한 곳(원칙 4). 서버 설정(settle_config)으로 옮기려면 새 DB 규칙이 필요해 Ops에 따로 물음.
  const CFG = { cap: 5000000, mult: 5 };
  const NONPLAT = new Set(["VIP", "현장결제"]);
  const NAME = { amt: "⑦ 이상 금액", dup: "② 같은 예약 두 방", info: "⑧ 정보 누락" };
  const FIX = {
    amt: "예약표 그 칸 금액 확인(0 하나 더 · 합계를 1박 칸에 적음 등)",
    dup: "예약표에서 한 방만 남기기(같은 예약을 두 방에 적음)",
    info: "예약표 메모에 채널 · 예약번호 적기"
  };
  const bldOf = room => (Number(room) >= 3000 ? "annex" : "main");
  const roomNo = room => { const n = Number(room); return n >= 3000 ? String(n).slice(1) : String(room); };
  const roomTxt = room => (bldOf(room) === "annex" ? "신관 " : "본관 ") + roomNo(room);
  const typeOf = (rooms, room) => { const r = rooms && rooms[bldOf(room) + "-" + roomNo(room)]; return r && r.type ? String(r.type).split("\n")[0] : ""; };

  // parts: SettleSheet.fetch 결과 parts, ym "YYYY-MM", opt { from, to(날짜 범위, 없으면 달 전체), rooms(property.rooms, 없으면 타입 대신 동 평균), cfg }
  function check(parts, ym, opt) {
    const o = opt || {}, C = Object.assign({}, CFG, o.cfg || {}), rooms = o.rooms || null;
    const all = [];
    (parts || []).forEach(p => {
      if (p.ym !== ym) return;
      // 하늘색 = 스테이션 · 링크페이 둘 다(544): 메모에 플랫폼 이름이 없으면 색으로 「스테이션」이라 보지만 확실하지 않다 → 예약표에 이름을 적어 달라고 알림(짐작으로 바꾸지 않음)
      const noName = new Set((p.payload.cells || []).filter(c => !c[3]).map(c => c[1] + "|" + String(c[0]).slice(0, 10)));
      (p.payload.nights || []).forEach(n => {
        const d = String(n[0]); if (d.slice(0, 7) !== ym || n[2] !== "sold") return;
        const ch0 = String(n[4] || "").trim();
        all.push({ d, room: n[1], a: Number(n[3]) || 0, ch: /^(채널 ?미확인|\(채널 없음\))$/.test(ch0) ? "" : ch0, nonOta: !!n[5], ad: String(n[6] || d), tk: String(n[8] || ""), sky: (ch0 === "스테이션" || ch0 === "링크페이") && noName.has(n[1] + "|" + String(n[6] || d)) });
      });
    });
    const inRange = x => (!o.from || x.d >= o.from) && (!o.to || x.d <= o.to);
    // 타입 평균(그 달 전체 — 날짜 범위로 좁혀도 평균은 달 기준)
    const grp = {}, key = x => bldOf(x.room) + "|" + (typeOf(rooms, x.room) || "(타입 모름)");
    all.forEach(x => { if (x.a <= 0 || x.a > C.cap) return; const g = grp[key(x)] || (grp[key(x)] = { s: 0, n: 0 }); g.s += x.a; g.n++; });
    const avgOf = x => { const g = grp[key(x)]; return g && g.n ? g.s / g.n : 0; };
    const items = []; let flagAmt = 0;
    const flagBy = { main: { amt: 0, dup: 0 }, annex: { amt: 0, dup: 0 } }, amtNight = new Set();
    // ⑦ — 예약(가짜 번호, 없으면 방 + 입실일) 하나로 묶어 한 줄
    const amtG = new Map();
    all.filter(inRange).forEach(x => {
      const avg = avgOf(x), over = x.a > C.cap, many = avg > 0 && x.a > C.mult * avg;
      if (!over && !many) return;
      flagAmt += x.a; flagBy[bldOf(x.room)].amt += x.a; amtNight.add(x.room + "|" + x.d);
      const k = (x.tk || "r" + x.room + "|" + x.ad);
      const g = amtG.get(k) || { kind: "amt", room: x.room, d: x.d, n: 0, amt: 0, max: 0, avg, over: false, type: typeOf(rooms, x.room) };
      g.n++; g.amt += x.a; if (x.a > g.max) g.max = x.a; if (x.d < g.d) g.d = x.d; g.over = g.over || over; amtG.set(k, g);
    });
    amtG.forEach(g => items.push(Object.assign(g, { why: `1박 ${Math.round(g.max).toLocaleString("ko-KR")}원` + (g.over ? ` — 1박 ${(C.cap / 10000).toLocaleString("ko-KR")}만 원 초과` : "") + (g.avg > 0 ? ` · 같은 ${g.type ? "타입" : "동"} 평균의 ${Math.round(g.max / g.avg).toLocaleString("ko-KR")}배` : "") + (g.n > 1 ? ` · ${g.n}박` : "") })));
    // ② — 같은 예약 · 같은 날짜 · 같은 금액 · 다른 방
    const dupG = new Map();
    all.filter(x => x.tk && x.a > 0).forEach(x => { const k = x.tk + "|" + x.d + "|" + x.a, g = dupG.get(k) || { rooms: new Set(), x }; g.rooms.add(x.room); dupG.set(k, g); });
    const dupR = new Map();
    dupG.forEach(g => { if (g.rooms.size < 2 || !inRange(g.x)) return; const rs = [...g.rooms].sort(), k = g.x.tk + "|" + rs.join(","); const r = dupR.get(k) || { kind: "dup", room: rs[0], rooms: rs, d: g.x.d, n: 0, amt: 0 }; r.n++; r.amt += g.x.a * (rs.length - 1); if (g.x.d < r.d) r.d = g.x.d; dupR.set(k, r);
      rs.slice(1).forEach(rm => { if (amtNight.has(rm + "|" + g.x.d)) return; flagAmt += g.x.a; flagBy[bldOf(rm)].dup += g.x.a; }); });
    dupR.forEach(r => items.push(Object.assign(r, { why: `같은 예약이 ${r.rooms.map(roomTxt).join(" · ")}에 · 겹친 금액 ${Math.round(r.amt).toLocaleString("ko-KR")}원` + (r.n > 1 ? ` · ${r.n}박` : "") })));
    // ⑧ — 금액이 있는데 채널 모름, 또는 OTA인데 예약번호 없음(예약 하나 = 한 줄)
    const infoG = new Map();
    all.filter(inRange).forEach(x => {
      if (x.a <= 0) return;
      const noCh = !x.ch, noNo = !!x.ch && !x.tk && !x.nonOta && !NONPLAT.has(x.ch);   // 2026-12-21: 현장결제 · VIP는 원래 예약번호 · 정산 파일이 없음(엔진 MM_NON_PLATFORM과 같은 목록)
      if (!noCh && !noNo && !x.sky) return;
      const k = x.room + "|" + x.ad, g = infoG.get(k) || { kind: "info", room: x.room, d: x.d, n: 0, amt: 0, noCh, noNo, sky: x.sky, ch: x.ch };
      g.n++; g.amt += x.a; if (x.d < g.d) g.d = x.d; infoG.set(k, g);
    });
    infoG.forEach(g => items.push(Object.assign(g, { why: (g.noCh ? "채널을 알 수 없음" : g.sky ? "하늘색 칸 — 메모에 스테이션 / 링크페이를 적어 주세요" + (g.noNo ? "(예약번호도 없음)" : "") : `${g.ch} 예약번호 없음`) + ` · ${Math.round(g.amt).toLocaleString("ko-KR")}원` + (g.n > 1 ? ` · ${g.n}박` : "") })));
    // 같은 입력 = 같은 순서(원칙 6): 종류 → 날짜 → 방
    const ord = { amt: 0, dup: 1, info: 2 };
    items.sort((a, b) => ord[a.kind] - ord[b.kind] || (a.d < b.d ? -1 : a.d > b.d ? 1 : Number(a.room) - Number(b.room)));
    const count = { amt: 0, dup: 0, info: 0 }; items.forEach(x => { count[x.kind]++; });
    const nightsBy = { main: 0, annex: 0 }; all.filter(inRange).forEach(x => { nightsBy[bldOf(x.room)]++; });   // 결정 442: 동 화면의 "n박 검사"
    return { ym, items, count, flagAmt, flagBy, nights: all.filter(inRange).length, nightsBy, cfg: C, typed: !!rooms };
  }

  // 그리기: 카드 안쪽(판정 + 묶음 목록). A = SettleAudit
  function html(r, label) {
    const A = G.SettleAudit, n = r.items.length;
    const sub = `${label || r.ym} · 예약표 ${r.nights.toLocaleString("ko-KR")}박 검사 · 기준 1박 ${(r.cfg.cap / 10000).toLocaleString("ko-KR")}만 원 · 같은 ${r.typed ? "타입" : "동"} 평균 ${r.cfg.mult}배`;
    const v = n ? A.verdict(r.count.amt ? "bad" : "wait", `확인 필요 ${n}건` + (r.flagAmt ? ` · 확인 필요 금액 ${A.won(r.flagAmt)}원` : ""), sub)
      : A.verdict("ok", "예약표 자체 점검 통과", sub);
    if (!n) return v;
    const out = [];
    ["amt", "dup", "info"].forEach(k => {
      const L = r.items.filter(x => x.kind === k); if (!L.length) return;
      out.push(A.grp(NAME[k], L.length, null));
      L.forEach(x => out.push(`<li class="sc-row"><div class="av-row"><span class="c c1"><b>${A.esc(roomTxt(x.room))}</b></span><span class="c2">${A.esc(+x.d.slice(5, 7) + "/" + +x.d.slice(8))}</span><span class="c3"></span><span class="c why">${A.esc(x.why)}</span><span class="r"><span class="${k === "amt" ? "x" : "q"}">${A.won(x.amt)}원</span></span><span class="fix">고칠 곳: <b>${A.esc(FIX[k])}</b></span></div></li>`));
    });
    return v + `<ul class="probs" id="scList">${out.join("")}</ul>`;
  }

  // 월 합계 옆 "어디까지 검사받은 금액인지" 한 줄(설계 3장) — plat: 그 달 플랫폼 대조 결과 { done, problems } 또는 null, misc: 기타 결제 합계
  // plat = { problems, compared: 대조한 예약 수, lack: 자료가 없어 대조 못 한 예약 수 } — 대조 0건 · 자료 부족이면 「통과」라고 하지 않는다(재검수 ③)
  function coverage(r, plat, misc) {
    const A = G.SettleAudit, parts = [];
    parts.push(r.items.length ? `자체 점검 확인 필요 ${r.items.length}건` : "자체 점검 통과");
    parts.push(!plat ? "플랫폼 대조 전" : plat.problems ? `플랫폼 대조 불일치 ${plat.problems}건` : plat.compared === 0 ? "플랫폼 대조 못 함(대조한 예약 0건)" : plat.unread && plat.unread.length ? plat.unread.join(" · ") : plat.lack ? `플랫폼 대조 일부만(자료 부족 ${plat.lack}건)` : "플랫폼 대조까지 통과");
    if (misc) parts.push(`기타 결제 ${A.won(misc)}원 = 대조할 파일 없음`);
    return parts.join(" · ");
  }

  // "확인 필요 금액" 줄 — bld: "all" | "main" | "annex"
  function flagLine(r, bld, tail) {
    const A = G.SettleAudit, b = r.flagBy || { main: { amt: r.flagAmt, dup: 0 }, annex: { amt: 0, dup: 0 } };
    const L = bld && bld !== "all" ? [b[bld]] : [b.main, b.annex], amt = L.reduce((a, x) => a + x.amt, 0), dup = L.reduce((a, x) => a + x.dup, 0);
    if (!amt && !dup) return "";
    const why = [amt ? `⑦ 이상 금액 ${A.won(amt)}원` : "", dup ? `② 중복 예약 ${A.won(dup)}원` : ""].filter(Boolean).join(" · ");
    return `확인 필요 금액 ${A.won(amt + dup)}원 포함(${why}) — ${tail}`;
  }

  G.SettleSelfCheck = { CFG, check, html, coverage, roomTxt, flagLine };
})(typeof window !== "undefined" ? window : globalThis);
