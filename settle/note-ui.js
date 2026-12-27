/* 일일 정산 「이 날 특이사항」(대표 지시 537 · 결정 538 그림대로 · 539 = 가) — [+ 이 날 특이사항 적기] · [이상 없음 확인] · 상태 바꾸기.
   저장 = 지금 있는 특이사항 길(settle_issues, kind daily) 그대로. 예약표 · 정산 금액은 바꾸지 않는다. 손님 정보 = 객실 · 예약번호 뒤 4자리만.
   적던 칸은 날짜마다 따로 두고, 표가 다시 그려져도 지우지 않는다. */
(function (G) {
  "use strict";
  const N = G.SettleNotes, I = G.SettleIssues, D = G.document, esc = N.esc, won = n => Math.round(n).toLocaleString("ko-KR") + "원";
  const dAdd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const roomTxt = r => { const n = Number(r); return n >= 3000 ? "신관 " + (n - 3000) : String(r); };
  // 그날 예약(체크인 먼저, 그다음 그날 묵는 예약). parts = 예약표 장부. 방마다 한 줄
  function bookings(parts, d, bld) {
    const m = new Map();
    (parts || []).forEach(p => { if (bld && bld !== "all" && p.bld !== bld) return;
      (p.payload.nights || []).forEach(n => {
        const nd = String(n[0]).slice(0, 10), ad = String(n[6] || n[0]).slice(0, 10); if (ad !== d && !(ad < d)) return;
        const k = [n[1], ad, n[8] || ""].join("|"), e = m.get(k) || m.set(k, { no: n[1], ad, s: 0, n: 0, all: Number(n[7]) || 1, ch: "", l4: "", on: false }).get(k);
        e.s += Number(n[3]) || 0; e.n++; if (nd === d) e.on = true; const c = String(n[4] || "").trim(); if (c) e.ch = c;
        const t = n[8] && p.payload.r4 && p.payload.r4[n[8]]; if (t) e.l4 = I.last4(t);
      }); });
    return [...m.values()].filter(e => e.ad === d || e.on).map(e => ({ room: roomTxt(e.no), no: Number(e.no), ch: e.ch, l4: e.l4, ci: e.ad, co: dAdd(e.ad, e.all), nights: e.all, amt: Math.round(e.n < e.all ? e.s / e.n * e.all : e.s), stay: e.ad !== d }))
      .sort((a, b) => a.stay - b.stay || a.no - b.no);
  }
  const bTxt = b => [b.ch, b.l4 ? "…" + b.l4 : "", `${N.md(b.ci)}~${N.md(b.co)} ${b.nights}박`, won(b.amt)].filter(Boolean).join(" · ");
  const money = (v, nm) => { const t = String(v || "").replace(/[\s,원]/g, ""); if (!t) return null; if (!/^-?\d{1,9}$/.test(t)) throw new Error(`${nm}은 숫자로 적어 주세요(예: 90,000).`); return Number(t); };

  // o = { box, api(), me(), names(), rows(), bookings(d), first(d) 먼저 보일 예약 열쇠, push(row), redraw() }
  function mount(o) {
    const forms = {}, S = { busy: "", msg: null, off: false };
    o.box.innerHTML = '<div data-l></div><div data-f></div><div data-r></div>';
    const L = o.box.querySelector("[data-l]"), F = o.box.querySelector("[data-f]"), R = o.box.querySelector("[data-r]");
    let cur = { d: "", dates: [], ready: false, err: null };
    const real = () => o.rows().filter(x => x.kind === "daily" && cur.dates.includes(String(x.occurred_on)) && N.isReal(x));
    const offs = () => o.rows().filter(x => x.kind === "daily" && cur.dates.includes(String(x.occurred_on)) && N.isNote(x) && N.isOff(x));
    const saved = (row, got) => Object.assign({ status: "미처리" }, row, { id: got && got.id, version: 1, created_at: new Date().toISOString(), created_by: o.mode() === "server" ? (o.me() && o.me().uid) : "local" });

    function draw(c) {
      cur = c; const one = c.dates.length === 1, rows = real(), op = rows.filter(x => x.status !== "처리").length, T = one ? N.day(o.rows().filter(x => x.kind === "daily"), c.d) : null, open = one && forms[c.d];
      o.box.hidden = false;
      L.innerHTML = (c.err ? I.errLine(c.err) : "") + `<div class="nt-h"><h3>${one ? "이 날" : "이 기간"} 특이사항 ${rows.length}건${op ? ` · 미처리 ${op}건` : ""}</h3><span class="nt-sp"></span>${one && !open ? `<button type="button" class="btn" data-ntadd>+ 이 날 특이사항 적기</button>` : ""}</div>`
        + (S.msg ? `<p class="nt-msg ${S.msg[0]}" role="status">${esc(S.msg[1])}</p>` : "")
        + (!one ? '<p class="sub">날짜 하나를 고르면 적을 수 있습니다</p>' : !c.ready || c.err || rows.length || c.d > N.kst() ? "" : T.k === "none"
          ? `<div class="nt-none"><b>✓ 이상 없음</b><span class="sub">${esc(I.who(T.row, o.names(), o.me()))} · ${esc(I.when(T.row))}</span><button type="button" class="btn sm" data-ntno="1"${S.busy ? " disabled" : ""}>되돌리기</button></div>`
          : `<div class="nt-none"><button type="button" class="btn" data-ntno=""${S.busy ? " disabled" : ""}>이상 없음 확인</button><span class="sub">적을 일이 없던 날에 1번 누릅니다(본관 · 신관 함께)</span></div>`);
      Object.keys(forms).forEach(k => { if (forms[k].parentNode && k !== c.d) forms[k].remove(); }); if (open && forms[c.d].parentNode !== F) F.appendChild(forms[c.d]); else if (!one) F.textContent = "";
      const li = x => N.row(x, I.rowOpt(x, o.names(), o.me(), { date: !one, busy: S.busy }));
      R.innerHTML = rows.slice().sort((a, b) => (a.status === "처리") - (b.status === "처리") || (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : N.byAt(a, b))).map(li).join("") + N.offBox(offs(), li, S.off);
    }
    const again = () => draw(cur);

    function form(d) {
      const f = D.createElement("form"), v = { b: undefined, type: "", st: "미처리" }; f.className = "nt-f"; f.noValidate = true; f.setAttribute("aria-label", `${N.md(d)} 특이사항 적기`);
      const list = o.bookings(d), first = o.first ? o.first(d) : new Set(), key = b => I.key(b.ci, b.room, b.l4);
      const chip = (t, on, at) => `<button type="button" class="btn" ${at} aria-pressed="${!!on}">${esc(t)}</button>`;
      function pick(q) {
        const s = String(q || "").replace(/\s|호/g, "").toLowerCase(), hit = b => b.room.replace(/\s/g, "").includes(s) || b.l4.toLowerCase().includes(s) || String(b.ch).toLowerCase().includes(s);
        const all = s ? list.filter(hit) : list.filter(b => !b.stay).sort((a, b) => first.has(key(b)) - first.has(key(a))), sh = all.slice(0, 12);
        return `<div class="nt-ch">${sh.map(b => chip(`${b.room} ${b.ch || "플랫폼 없음"}${b.l4 ? " …" + b.l4 : ""}${b.stay ? " (묵는 중)" : ""}`, false, `data-b="${list.indexOf(b)}"`)).join("")}</div>`
          + (all.length > sh.length ? `<p class="lb" style="margin:8px 0 0">외 ${all.length - sh.length}건 — 호수를 적으면 좁혀집니다</p>` : !all.length ? `<p class="lb" style="margin:8px 0 0">${s ? "맞는 예약이 없습니다" : "이 날 체크인 예약이 없습니다 — 호수를 적으면 묵는 예약도 찾습니다"}</p>` : "");
      }
      function drawPick() {
        f.innerHTML = `<div><label class="lb" for="ntq">어느 예약인가요?</label><input id="ntq" autocomplete="off" placeholder="호수 또는 예약번호 뒤 4자리" style="margin-bottom:10px"><div data-pl>${pick("")}</div></div><div class="nt-act"><button type="button" class="btn" data-b="-1">예약 없이 적기</button><button type="button" class="btn" data-x>닫기</button></div>`;
        f.querySelector("#ntq").addEventListener("input", e => { f.querySelector("[data-pl]").innerHTML = pick(e.target.value); });
      }
      function drawForm() {
        const b = v.b, w = v.w || {};
        f.innerHTML = `<div><span class="lb">예약</span><div class="nt-pick">${b ? `<b>${esc(b.room)}</b><span>${esc(bTxt(b))}</span>` : "<b>예약 없음</b>"}<span class="nt-sp"></span><button type="button" class="btn sm" data-re>바꾸기</button></div></div>
          <div><span class="lb">유형</span><div class="nt-ch" data-ty>${N.TYPES.map(t => chip(t, v.type === t, `data-t="${esc(t)}"`)).join("")}</div></div>
          <div class="nt-two"><label><span class="lb">정정 전 금액(원)</span><input name="a" inputmode="numeric" value="${esc(w.a !== undefined ? w.a : b ? b.amt.toLocaleString("ko-KR") : "")}"></label><label><span class="lb">정정 후 금액(원)</span><input name="z" inputmode="numeric" value="${esc(w.z || "")}"></label></div>
          <label><span class="lb">내용</span><textarea name="t" maxlength="470">${esc(w.t || "")}</textarea></label>
          <div class="nt-two"><label><span class="lb">조치(선택)</span><input name="ac" maxlength="500" value="${esc(w.ac || "")}"></label><label><span class="lb">처리 예정일(선택)</span><input name="due" type="date" value="${esc(w.due || "")}"></label></div>
          <div class="nt-act"><span class="lb" style="margin:0">상태</span><div class="nt-ch" data-ss>${["미처리", "처리"].map(t => chip(t, v.st === t, `data-s="${t}"`)).join("")}</div></div>
          <p class="nt-msg err" data-e role="alert" hidden></p>
          <div class="nt-act"><button type="submit" class="btn main">특이사항 저장</button><button type="button" class="btn" data-x>닫기</button></div>
          <p class="lb" style="margin:0">손님 이름 · 전화번호는 적지 않습니다. 예약표와 정산 금액은 바뀌지 않습니다.</p>`;
      }
      const val = k => f.elements[k].value, keep = () => { if (f.elements.t) v.w = { a: val("a"), z: val("z"), t: val("t"), ac: val("ac"), due: val("due") }; };
      const press = (sel, at, x) => f.querySelectorAll(sel + " .btn").forEach(b => b.setAttribute("aria-pressed", String(b.dataset[at] === x)));
      f.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b || b.type === "submit" || f.dataset.busy) return;
        if (b.dataset.b !== undefined) { const was = v.b, nx = +b.dataset.b < 0 ? null : list[+b.dataset.b]; if (v.w && was !== undefined && was !== nx) delete v.w.a; v.b = nx; drawForm(); }   // 예약을 바꾸면 정정 전 금액도 그 예약 것으로
        else if (b.dataset.t) { v.type = b.dataset.t; press("[data-ty]", "t", v.type); }
        else if (b.dataset.s) { v.st = b.dataset.s; press("[data-ss]", "s", v.st); }
        else if (b.hasAttribute("data-re")) { keep(); drawPick(); }
        else if (b.hasAttribute("data-x")) { f.remove(); delete forms[d]; S.msg = null; again(); }
      });
      f.addEventListener("input", () => { const er = f.querySelector("[data-e]"); if (er) er.hidden = true; });   // 고치기 시작하면 앞 오류 글은 지움
      f.addEventListener("submit", async e => {
        e.preventDefault(); if (f.dataset.busy || !f.elements.t) return;
        const er = f.querySelector("[data-e]"), go = f.querySelector("[type=submit]"), bad = m => { er.hidden = false; er.textContent = "! " + m; go.disabled = false; go.textContent = "특이사항 저장"; delete f.dataset.busy; };
        let row; try {
          const c = N.build({ type: v.type, ch: v.b && v.b.ch, text: val("t"), due: val("due") });
          row = { occurred_on: d, kind: "daily", res_last4: (v.b && v.b.l4) || null, room: (v.b && I.roomKey(v.b.room)) || null, amount_before: money(val("a"), "정정 전 금액"), amount_after: money(val("z"), "정정 후 금액"), cause: c.cause, action: val("ac").trim() || null, evidence_note: c.evidence_note, status: v.st, run_id: null };
        } catch (x) { bad(x.message); return; }
        f.dataset.busy = "1"; er.hidden = true; go.disabled = true; go.textContent = "저장 중…";
        try { const got = await (await o.api()).putIssue(row); f.remove(); delete forms[d]; S.msg = ["ok", `✓ ${N.md(d)} 특이사항 저장됨 — 월 정산과 보관함 「특이사항」에도 보입니다`]; o.push(saved(row, got)); o.redraw(); }
        catch (x) { bad(x.message); }
      });
      drawPick(); return f;
    }
    o.box.addEventListener("click", async e => {
      const b = e.target.closest("[data-ntadd],[data-ntno],[data-ntst],[data-ntoff]"); if (!b || S.busy) return; S.msg = null;
      if (b.hasAttribute("data-ntadd")) { forms[cur.d] = form(cur.d); again(); const q = forms[cur.d].querySelector("input"); if (q && G.matchMedia && G.matchMedia("(min-width:900px)").matches) q.focus(); return; }
      S.busy = b.dataset.ntst || b.dataset.ntoff || "none"; again();
      try {
        const A = await o.api();
        if (b.dataset.ntoff) { const x = o.rows().find(r => r.id === b.dataset.ntoff), on = await N.flipOff(x, (i, n, p) => A.updateIssue(i, n, p), (o.me() && o.me().uid) || "local"); if (on) S.off = true; S.msg = ["ok", N.offMsg("", on)]; }
        else if (b.dataset.ntst) { const x = o.rows().find(r => r.id === b.dataset.ntst), to = await N.flip(x, (i, n, p) => A.updateIssue(i, n, p)); S.msg = ["ok", `✓ ${to}로 바꿨습니다`]; }
        else { const row = N.noneRow(cur.d, !!b.dataset.ntno); o.push(saved(row, await A.putIssue(row))); S.msg = ["ok", b.dataset.ntno ? "✓ 「이상 없음」을 되돌렸습니다" : `✓ ${N.md(cur.d)} 「이상 없음」으로 남겼습니다`]; }
      } catch (x) { S.msg = ["err", "! " + x.message]; }
      S.busy = ""; o.redraw();
    });
    o.box.addEventListener("toggle", e => { if (e.target.matches && e.target.matches(".nt-offs")) S.off = e.target.open; }, true);   // 다시 그려도 펼친 채로
    return { draw, clearMsg: () => { S.msg = null; } };
  }
  G.SettleNoteUi = { mount, bookings };
})(typeof window !== "undefined" ? window : globalThis);
