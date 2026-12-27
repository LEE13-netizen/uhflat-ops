/* 대조 방법이 없는 플랫폼 예약 = 사람이 직접 확인(2026-12-23 대표 결정 477 = 가) — 일일 · 월 정산이 같은 규칙을 쓴다(원칙 4).
   엔진에 플랫폼 파일 읽는 법이 없는 플랫폼(에어비앤비 · 쿠팡 · B2B 등)은 파일을 올려도 대조할 수 없다 → 예약마다 [직접 확인함] 1번으로 끝낸다. 확인 전에는 「확인 대기」.
   - 저장 = 지금 특이사항 길 그대로(settle_issues, kind daily · 발생일 = 체크인): 원인 「직접 확인: 에어비앤비」 + 그때 예약표 금액(amount_before). 새 저장 칸 없음.
   - 되돌리기 = 「직접 확인 취소: …」를 한 줄 더 남김(지우지 않음). 가장 늦은 줄이 지금 상태.
   - 확인한 뒤 예약표 금액이 바뀌면 다시 확인. [금액이 다름]으로 특이사항을 적어도 그 예약은 처리된 것. */
(function (G) {
  "use strict";
  const OK = "직접 확인: ", NO = "직접 확인 취소: ";
  const recon = () => G.OPS.Settle.recon, esc = s => G.SettleIssues.esc(s), won = n => Math.round(n).toLocaleString("ko-KR") + "원";
  let known = null, withFile = new Set();
  // 파일을 읽을 수 있지만 꼭 있어야 하는 것은 아닌 플랫폼(에어비앤비, 2026-12-24): 그 파일을 올렸으면 파일로 대조하고, 없으면 예전처럼 [직접 확인함]
  const OPTIONAL = new Set(["에어비앤비"]);
  const NOFILE = new Set(["링크페이"]);   // 어떤 플랫폼 파일에도 없음(544) — 늘 직접 확인
  const setFiles = chs => { withFile = new Set(chs || []); };
  function noMethod(ch, files) {   // files = 올린 파일의 플랫폼(안 주면 지금 계산에 쓴 파일)
    const L = G.SettleLedger; if (!ch || L.isNonPlat(ch) || L.isNoCh(ch) || ch === "채널 미확인") return false;
    if (NOFILE.has(ch)) return true;
    if (OPTIONAL.has(ch)) return !(files ? files.includes(ch) : withFile.has(ch));
    if (!known) { const D = recon().CHANNEL_DEFS; known = new Set(Object.keys(D).concat(Object.values(D).map(d => d.asChannel).filter(Boolean))); }
    return !known.has(ch);
  }
  const roomTxt = r => { const n = parseInt(String(r).replace(/[^0-9]/g, ""), 10); return n >= 3000 ? "신관 " + (n - 3000) : String(r); };
  // 예약표 장부 → 직접 확인할 예약 [{ d 체크인, ch, bld, room, l4, amt 예약 전체 금액 }]. want = { from, to }(체크인 날짜) | { ym }(그 달에 묵는 예약)
  function list(parts, want, chKey, files) {
    const g = new Map();
    (parts || []).forEach(p => (p.payload.nights || []).forEach(n => {
      if (n[2] !== "sold") return; const ch0 = String(n[4] || "").trim(), ch = ch0 ? (chKey ? chKey(ch0) : ch0) : ""; if (!noMethod(ch, files)) return;
      const d = String(n[0]).slice(0, 10), ad = String(n[6] || n[0]).slice(0, 10), k = (n[8] ? "t" + n[8] : "r" + n[1]) + "|" + ad, e = g.get(k) || g.set(k, { d: ad, ch, bld: p.bld, r: new Map(), days: [], tok: n[8] || "", l4: "" }).get(k);
      const c = e.r.get(n[1]) || e.r.set(n[1], { s: 0, n: 0, all: Number(n[7]) || 1 }).get(n[1]); c.s += Number(n[3]) || 0; c.n++; e.days.push(d);
      if (e.tok && p.payload.r4 && p.payload.r4[e.tok]) e.l4 = String(p.payload.r4[e.tok]).replace(/[^A-Za-z0-9]/g, "").slice(-4);
    }));
    return [...g.values()].filter(e => (want.ym ? e.days.some(d => d.slice(0, 7) === want.ym) : e.d >= want.from && e.d <= want.to)).map(e => {
      const rs = [...e.r.keys()].sort((a, b) => a - b);
      // 앞 달 자료를 읽지 않은 화면에서도 같은 금액: 읽은 밤이 모자라면 한 밤 금액 × 박수(칸 하나를 박수로 나눈 값이라 같음)
      const amt = Math.round([...e.r.values()].reduce((a, c) => a + (c.n < c.all ? c.s / c.n * c.all : c.s), 0));
      return { d: e.d, ch: e.ch, bld: e.bld, room: roomTxt(rs[0]) + (rs.length > 1 ? ` 외 ${rs.length - 1}실` : ""), l4: e.l4, amt };
    }).filter(b => b.amt).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.room < b.room ? -1 : 1));
  }
  const isDirect = x => String(x.cause || "").indexOf(OK) === 0 || String(x.cause || "").indexOf(NO) === 0;
  // (0원 예약은 확인할 금액이 없어 목록에 넣지 않는다 — 2026-12-24 Ops 11기)
  // 지금 상태: todo 확인 전 · 취소함 / changed 확인 뒤 예약표 금액이 바뀜 / ok 확인함(말로 적은 특이사항 포함)
  function judge(b, issues) {
    const I = G.SettleIssues, k = I.key(b.d, b.room, b.l4), L = (issues || []).map((x, i) => [x, i]).filter(([x]) => (x.kind === "daily" || x.kind === "month") && I.keyOf(x) === k && !(G.SettleNotes && G.SettleNotes.parse(x).type))   // [+ 이 날 특이사항 적기]로 적은 것은 「직접 확인」이 아니다(537)
      .sort((a, c) => (Date.parse(a[0].created_at || 0) - Date.parse(c[0].created_at || 0)) || a[1] - c[1]).map(a => a[0]), row = L[L.length - 1] || null;
    if (!row || String(row.cause).indexOf(NO) === 0) return { k: "todo", row };
    return { k: row.amount_before !== null && row.amount_before !== undefined && Number(row.amount_before) !== b.amt ? "changed" : "ok", row };
  }
  const state = (L, issues) => (L || []).map(b => Object.assign({}, b, { s: judge(b, issues) }));
  const open = L => L.filter(b => b.s.k !== "ok").length;
  // 저장 열쇠: 확인 상태가 다르면 다른 실행(같은 파일이어도)
  const sign = L => (L.length ? ["direct:" + L.map(b => [b.d, b.room, b.l4, b.amt, b.s.k, (b.s.row && b.s.row.id) || ""].join("/")).join(",")] : []);
  // 파일 없이 끝낼 수 있는 날(477 뒤 고침): 그날 체크인이 대조 방법 없는 플랫폼(+ 현장결제 · VIP · 기타 결제)뿐인 날 → { 날짜: [예약 + 상태] }.
  //   대조할 수 있는 플랫폼 · 채널 모름 · 구분 없는 금액이 하나라도 있으면 아님(파일이 있어야 끝남). 연동 자료가 없거나 오래됐으면(C16) 아님. 아직 오지 않은 날도 아님(예약이 더 들어올 수 있음)
  //   o = { sync, from, to, led: 그 기간 장부(sheetByCheckin), bld, chKey, issues, today }
  function solo(o) {
    const out = {}, L = G.SettleLedger, B = o.bld || "all", okM = {}; if (!o.sync || !o.sync.ok) return out;
    const today = o.today || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), fresh = m => (m in okM ? okM[m] : (okM[m] = !G.SettleSheet.fresh(o.sync, [m], B).cls));
    const un = new Set(L.unsorted(o.sync.parts, d => d >= o.from && d <= o.to, B, "ci").list.map(x => x.d));
    const days = Object.keys(o.led || {}).filter(d => { const c = Object.keys(o.led[d]); return d >= o.from && d <= o.to && d <= today && !un.has(d) && c.some(x => noMethod(x, [])) && c.every(x => noMethod(x, []) || L.isNonPlat(x)) && fresh(d.slice(0, 7)); });
    if (days.length) state(list(o.sync.parts, { from: o.from, to: o.to }, o.chKey, []), o.issues).filter(b => B === "all" || b.bld === B).forEach(b => { if (days.includes(b.d)) (out[b.d] = out[b.d] || []).push(b); });
    return out;
  }
  const flat = S => [].concat(...Object.keys(S).sort().map(d => S[d]));
  // 플랫폼 줄 상태(「파일 없음」이라고 하면 파일을 찾게 되므로 다르게 말함)
  function mark(rows, L) {
    rows.forEach(a => { const M = L ? L.filter(b => b.ch === a.ch) : []; if (!M.length && !noMethod(a.ch) || a.n_bad) return; const o = open(M); a.state = !L || !M.length ? "nomethod" : o ? "direct" : "directok"; a.dx = o || M.length; });
    return rows;
  }
  // 플랫폼 줄 아래 예약마다 한 줄. pre = 화면 안 자리 이름(같은 예약이 두 곳에 보여도 줄 번호가 겹치지 않게)
  function html(L, ch, pre, names, me) {
    const M = L.map((b, i) => [b, i]).filter(([b]) => b.ch === ch); if (!M.length) return "";
    const I = G.SettleIssues, who = x => (I.who ? I.who(x, names || {}, me) : "") + (I.when ? " · " + I.when(x) : "");
    return (M.some(([b]) => b.s.k !== "ok") ? `<li class="pl-xp"><span class="sub">${esc(ch)} 예약은 대조 방법이 없습니다 → ${esc(ch)} 정산 화면의 금액과 맞는지 보고 [직접 확인함]을 누르세요. 다르면 [금액이 다름]</span></li>` : "") + M.map(([b, i]) => {
      const id = pre + i, s = b.s, note = s.k === "ok" && !isDirect(s.row);
      const t = s.k === "changed" ? `<span class="x">확인한 뒤 예약표 금액이 바뀜(${won(s.row.amount_before)} → ${won(b.amt)}) — 다시 확인</span>` : s.k === "todo" ? (s.row ? `확인 취소함 · ${esc(who(s.row))}` : "아직 확인하지 않음") : `<span class="dx-ok">✓ ${note ? "특이사항 적음" : "직접 확인함"}</span> · ${esc(who(s.row))}`;
      return `<li data-i="${id}" class="pl-sub dx dx-${s.k}"><div class="av-row"><span class="c c1">└ ${esc(b.d.slice(5).replace("-", "/"))} · ${esc(b.room)}</span><span class="c c2">대조 방법 없음</span><span class="c c3">${b.l4 ? "…" + esc(b.l4) : "—"}</span><span class="c why">예약표 ${won(b.amt)} · ${t}</span></div>
        <div class="av-li-act">${s.k === "ok" ? (note ? "" : `<button type="button" class="btn" data-dx="no" data-n="${i}">확인 취소</button>`) : `<button type="button" class="btn main" data-dx="ok" data-n="${i}">직접 확인함</button>`}${s.k === "ok" && !note ? "" : `<button type="button" class="btn" data-dx="diff" data-n="${i}" data-issue="${id}">${note ? "특이사항 더 적기" : "금액이 다름"}</button>`}<span class="st" id="is${id}"></span></div></li>`; }).join("");
  }
  const rowOf = b => ({ occurred_on: b.d, kind: "daily", res_last4: b.l4 || null, room: G.SettleIssues.roomKey(b.room) || null, amount_before: b.amt, amount_after: null, action: null, run_id: null });
  // 누름 처리. L = 지금 보이는 목록, saved(저장된 줄) = 목록에 더하고 다시 판정 · 그리기. 처리했으면 true
  function click(e, L, me, saved) {
    const b = e.target.closest("button[data-dx]"); if (!b) return false; const x = L[+b.dataset.n], li = b.closest("li"); if (!x || b.disabled) return true;
    if (b.dataset.dx === "diff") { G.SettleDayView.openForm(li, b.dataset.issue, { cause: x.ch + " 금액 다름 — ", row: rowOf(x) }, me, saved, "이 예약은 처리된 것으로 봅니다"); return true; }
    const out = li.querySelector(".st"), all = li.querySelectorAll("button"); all.forEach(y => { y.disabled = true; }); out.className = "st saving"; out.textContent = "저장 중…";
    (async () => {
      try {
        const S = await G.SettleStore.ready(), row = Object.assign(rowOf(x), { cause: (b.dataset.dx === "ok" ? OK : NO) + x.ch }), got = await S.api.putIssue(row);
        saved(Object.assign({ id: got && got.id, created_at: new Date().toISOString(), created_by: S.mode === "server" ? (me && me.uid) : "local", status: "미처리" }, row));
      } catch (er) { all.forEach(y => { y.disabled = false; }); out.className = "st failed"; out.textContent = "! 저장하지 못했습니다 — " + ((er && er.message) || er) + " · 다시 눌러 주세요"; }
    })();
    return true;
  }
  G.SettleDirect = { setFiles, noMethod, list, state, solo, flat, open, sign, mark, html, click, isDirect };
})(typeof window !== "undefined" ? window : globalThis);
