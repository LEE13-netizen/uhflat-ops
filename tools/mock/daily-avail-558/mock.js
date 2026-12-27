/* 「오늘 가능」(질문 558) 그림 2판 — 실제 앱을 가짜 자료로 띄운 뒤 새 칸만 덧그린다. 앱 코드는 바꾸지 않음. 숫자는 모두 calc.js로 센다 */
(function () {
  const A = window.Avail558, NOW = Date.now(), H = 3600e3, IT = [["topper", "토퍼 세트", "토퍼"], ["blanket", "이불", "이불"], ["pillow", "베개", "베개"], ["mat", "발매트", "발매트"], ["scent", "발향기", "발향기"]];
  const css = document.createElement("style"); css.textContent = `
  .avl1{display:flex;align-items:center;gap:7px;width:100%;box-sizing:border-box;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:400 13px/1.2 var(--font-ui);padding:0 12px;height:34px;text-align:left;white-space:nowrap;overflow:hidden}
  .avl1 em{font-style:normal;color:var(--muted);font-size:12px}.avl1 b{font-weight:600}.avl1 .z,.avl1 .z b{color:var(--hot)}.avl1 .ch{margin-left:auto;color:var(--muted)}.avl1 .dg{font-weight:600}
  body:not(.ph558) .avl1{font-size:12px;gap:5px;padding:0 9px}body:not(.ph558) .avl1 .ch{display:none}
  body.ph558 .avl1{height:44px;font-size:14px;gap:9px}
  .avp{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;box-shadow:var(--shadow-float);color:var(--ink);font-size:14px}
  .avp.tab{border:0;box-shadow:none;border-radius:0;padding:12px 14px;background:none}
  .avp table{width:100%;border-collapse:collapse}.avp th{font-weight:400;font-size:12px;color:var(--muted);text-align:right;padding:2px 4px}.avp th:first-child,.avp td:first-child{text-align:left}.avp td{padding:7px 4px;border-top:1px solid var(--line);text-align:right}.avp td b{font:600 17px var(--font-num)}.avp td.z b{color:var(--hot)}.avp td i{font-style:normal;color:var(--muted);font-size:13px}
  .avp h4{margin:10px 0 4px;font-size:13px}.avp p{margin:0;font-size:13px;line-height:1.55;color:var(--muted)}.avp p b{color:var(--ink)}
  .av558{padding:14px 16px;margin:0 0 14px}.av558 h2{display:flex;align-items:baseline;gap:8px;margin:0 0 2px;flex-wrap:wrap}.av558 h2 small{font-size:13px;font-weight:400;color:var(--muted)}.av558 p.sub{margin:0 0 6px;font-size:13px}
  .av558 .r{display:grid;grid-template-columns:86px 148px minmax(0,1fr);align-items:center;gap:10px;padding:5px 0;border-top:1px solid var(--line)}.av558 .r>b{font-size:16px}.av558 .r>span:last-child{font-size:13px;color:var(--muted);line-height:1.35}.av558 .r>span:last-child b{color:var(--ink)}
  .av558 .st{display:flex;align-items:center;border:1px solid var(--line);border-radius:12px;overflow:hidden}.av558 .st button{width:48px;height:44px;border:0;background:var(--fill);color:var(--ink);font-size:22px}.av558 .st i{font:600 20px var(--font-num);width:52px;text-align:center;font-style:normal;color:var(--ink)}
  .av558 .go{display:flex;gap:8px 16px;align-items:center;margin-top:10px;flex-wrap:wrap}.av558 .go .btn.main{min-height:48px;font-size:16px;padding:0 22px}.av558 .btn,.av558 .lnk{min-height:44px}
  .av558 .one{display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap;font-size:15px}.av558 .one b{font-size:17px}.av558 .one .z b{color:var(--hot)}
  .av558 h3{margin:12px 0 2px;font-size:15px}.av558 .b{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--line);flex-wrap:wrap}.av558 .b .no{font:600 18px var(--font-num);min-width:52px}.av558 .b>span{flex:1 1 200px;font-size:15px}.av558 .b small{color:var(--muted)}
  @media(max-width:500px){.av558 .go .btn.main{flex:1 1 100%}.av558 .r{grid-template-columns:70px 148px minmax(0,1fr);gap:8px}.av558 .r>b{font-size:15px}.av558 .r>span:last-child{font-size:12px}.av558 .b .btn.main{flex:1;min-width:120px}}
  .hm558{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:14px;padding:4px 6px 4px 14px;margin:0 0 8px;font-size:15px;background:var(--card)}.hm558 .btn{margin-left:auto;min-height:44px}
  .qcell.avq{flex-wrap:wrap}.qcell.avq em{flex:1 0 100%;order:9;font-style:normal;font-size:12.5px;line-height:1.3;color:var(--muted);margin-top:-2px}.qcell.avq em b{color:var(--ink)}.qcell.avq.z{border-color:var(--hot)}.qcell.avq.z em b{color:var(--hot)}
  .avn{margin:0 0 10px;padding:10px 12px;border-radius:10px;background:var(--fill);font-size:14.5px;line-height:1.45}.avn.w{background:var(--warn-bg)}.avn.w b{color:var(--warn)}
  .avt.w{color:var(--warn);font-weight:600}`;
  document.head.appendChild(css); if (innerWidth < 500) document.body.classList.add("ph558");
  const M = window.Mock558 = {
    // 한 벌의 가짜 자료: 아침에 적은 수(c) · 불출(D) · 오늘 퇴실 방(outs) · 직접 더한 회수 예정(extra)
    data(k) {
      const [r1, r2, r3] = M.rooms, [a1] = M.annex, at = NOW - H, ago = NOW - 40 * H, dn = (room, items) => ({ id: room + JSON.stringify(items), roomId: room, items, at: ago, done: { at: ago } }), nw = (room, items) => ({ id: "n" + room, roomId: room, items, at: NOW - H / 2 });
      const main = { c: { topper: k === "zero" ? 1 : 4, blanket: 2, pillow: 6, mat: 5, scent: 1 }, D: [dn(r1, { topper: 1, blanket: 1, pillow: 2 }), dn(r2, { topper: 1 }), dn(r3, { topper: 1 }), nw("9", { topper: 1 })], outs: { [r1]: "11:00", [r2]: "11:00" }, extra: k === "zero" ? [] : [] };
      const annex = { c: { topper: 0, blanket: 4, pillow: 3, mat: 2, scent: 2 }, D: [dn(a1, { topper: 1 })], outs: { [a1]: "12:00 레이트" }, extra: [] };
      const mk = x => Object.fromEntries(IT.map(([id]) => [id, { now: A.remain({ n: x.c[id], at }, x.D, [], id).n, due: A.due(x.D, [], x.outs, x.extra, id) }]));
      return { main: mk(main), annex: mk(annex), src: { main, annex }, at };
    },
    line(k) {   // 글 쓰는 칸 위 한 줄
      const d = M.data(k), ph = innerWidth < 500, b = document.createElement("button"); b.type = "button"; b.className = "avl1"; b.setAttribute("aria-expanded", "false");
      const one = (x, sh) => { const n = Math.max(0, x.now); return `<span class="${n ? "" : "z"}">${sh} <b>${n}</b></span>`; };
      if (!ph) b.innerHTML = `<em>오늘 가능</em><span class="dg">본관</span>${IT.map(([id, , sh]) => one(d.main[id], sh)).join("")}${(z => z.length ? `<span class="dg" style="margin-left:auto;padding-left:5px;border-left:1px solid var(--line)">신관</span>${z.length > 1 ? `<span class="z">없음 <b>${z.length}</b></span>` : one({ now: 0 }, z[0][2])}` : "")(IT.filter(([id]) => d.annex[id].now <= 0))}<span class="ch">▾</span>`;
      else { const low = [["신관", d.annex], ["본관", d.main]].map(([n, x]) => { const L = IT.filter(([id]) => x[id].now <= 1); return L.length ? `<span class="dg">${n}</span>${L.map(([id, , sh]) => one(x[id], sh)).join("")}` : ""; }).join(""); b.innerHTML = `<em>오늘 가능</em>${low}<span class="ch">▾</span>`; }
      const row = document.querySelector("#chatPane .chin"); row.insertAdjacentElement("beforebegin", b); return b;
    },
    panel(k, tab) {
      const d = M.data(k), dn = r => r.split("-")[1], c = x => { const n = Math.max(0, x.now); return `<td class="${n ? "" : "z"}"><b>${n}</b></td><td><i>${x.due.n ? "+" + x.due.n : ""}</i></td>`; };
      const dueTxt = (n, x) => { const by = {}; IT.forEach(([id, , sh]) => x[id].due.rooms.forEach(r => { (by[r.room] = by[r.room] || { at: r.at, t: [] }).t.push(sh + " " + r.qty); })); return Object.entries(by).map(([r, v]) => `<b>${n} ${dn(r)}</b> ${v.t.join(" · ")} · ${v.at} 퇴실`).join("<br>"); };
      const p = document.createElement("div"); p.className = "avp" + (tab ? " tab" : "");
      p.innerHTML = `<table><tr><th></th><th>본관</th><th>퇴실 뒤</th><th>신관</th><th>퇴실 뒤</th></tr>${IT.map(([id, nm]) => `<tr><td>${nm}</td>${c(d.main[id])}${c(d.annex[id])}</tr>`).join("")}</table><h4>오늘 퇴실 뒤 회수 예정</h4><p>${dueTxt("본관", d.main)}<br>${dueTxt("신관", d.annex)}</p><p style="margin-top:6px;font-size:12px">07:40 키핑이 적음 · 불출을 올리면 바로 줄어듭니다. 예약표에만 적힌 요청은 빠져 있습니다.</p>`;
      return p;
    },
    placeA(open) {
      const b = M.line(); if (!open) return; b.setAttribute("aria-expanded", "true"); b.querySelector(".ch").textContent = "▴";
      const p = M.panel(), R = b.getBoundingClientRect(); document.body.appendChild(p); Object.assign(p.style, { position: "absolute", left: R.left + 6 + scrollX + "px", width: R.width - 12 + "px", boxSizing: "border-box", zIndex: 99 }); p.style.top = R.top + scrollY - p.offsetHeight - 4 + "px";
    },
    placeB(open) {
      const T = document.getElementById("chatTabs"), t = [...T.children].find(e => /오늘 업무/.test(e.textContent)), n = t.cloneNode(false); n.removeAttribute("aria-selected"); n.setAttribute("aria-selected", "false"); n.innerHTML = `오늘 가능 <b class="num hot">1</b>`; t.before(n);
      if (!open) return; [...T.children].forEach(e => e.setAttribute("aria-selected", "false")); n.setAttribute("aria-selected", "true");
      const f = document.getElementById("chatFeed"), R = f.parentElement; const top = document.getElementById("chatTabRow").getBoundingClientRect().bottom, bot = document.querySelector("#chatPane .chhint").getBoundingClientRect().bottom, L = document.getElementById("chatPane").getBoundingClientRect(), d = document.createElement("div");
      Object.assign(d.style, { position: "absolute", left: L.left + 1 + scrollX + "px", top: top + scrollY + "px", width: L.width - 2 + "px", height: bot - top + "px", background: "var(--card)", zIndex: 50, overflow: "auto" }); d.appendChild(M.panel(null, true)); document.body.appendChild(d);
    },
    card(h) { const c = document.createElement("section"); c.className = "card av558"; c.innerHTML = h; const a = [...document.querySelectorAll("p,div,section")].filter(e => /^\s*지금 할 일 ▶/.test(e.textContent) && e.offsetHeight > 0 && e.offsetHeight < 130).pop(); a.after(c); return a; },
    todo(a, t) { const s = [...a.querySelectorAll("*")].concat(a).filter(e => /처리할 것이 없습니다/.test(e.textContent) && !e.children.length).pop(); if (s) s.innerHTML = t; },
    rows() {
      const d = M.data(), dn = r => r.split("-")[1], bn = M.b === "annex" ? "annex" : "main", X = d[bn], S = d.src[bn], st = n => `<span class="st"><button type="button" aria-label="하나 빼기">−</button><i>${n}</i><button type="button" aria-label="하나 더하기">＋</button></span>`;
      return IT.map(([id, nm]) => { const u = X[id].due, w = A.remain({ n: S.c[id], at: d.at }, S.D, [], id).wait; return `<div class="r"><b>${nm}</b>${st(S.c[id])}<span>${w ? `접수 ${w} 빼고 <b>${X[id].now}</b><br>` : ""}${u.n ? `퇴실 뒤 +${u.n} · ${u.rooms.map(r => dn(r.room)).join(" · ")}` : ""}</span></div>`; }).join("");
    },
    morning() {
      const a = M.card(`<h2>오늘 가능 <small>본관</small></h2><p class="sub">지금 창고에 있는 수. 어젯밤 수로 채워 두었으니 다를 때만 고치세요.</p>${M.rows()}<div class="go"><button class="btn main">오늘 수량 알리기</button><button class="lnk">퇴실 뒤 돌아올 것 더하기</button><button class="lnk">품목 고르기</button></div>`);
      M.todo(a, "<b>오늘 가능</b> 적기");
    },
    house(open) {
      const seg = document.querySelector(".ccseg") || [...document.querySelectorAll("button")].find(e => /^대화$/.test(e.textContent.trim())).parentElement, h = seg.closest(".cchead,.cctop") || seg.parentElement;
      if (!open) { h.insertAdjacentHTML("beforebegin", `<div class="hm558"><span><b>오늘 가능</b> 아직 안 적음</span><button class="btn main">적기</button></div>`); return; }
      const d = document.createElement("div"); Object.assign(d.style, { position: "fixed", inset: 0, background: "rgb(0 0 0/.6)", zIndex: 200, display: "flex", alignItems: "flex-end" });
      d.innerHTML = `<section class="card av558" style="width:100%;margin:0;border-radius:20px 20px 0 0;box-sizing:border-box"><h2>오늘 가능 <small>신관</small><button class="lnk" style="margin-left:auto">닫기</button></h2><p class="sub">지금 창고에 있는 수. 어젯밤 수로 채워 두었으니 다를 때만 고치세요.</p>${M.rows()}<div class="go"><button class="btn main">오늘 수량 알리기</button><button class="lnk">퇴실 뒤 돌아올 것 더하기</button></div></section>`; document.body.appendChild(d);
    },
    back() {
      const d = M.data(), dn = r => r.split("-")[1], [r1, r2, r3] = M.rooms;
      const a = M.card(`<h2>오늘 가능 <small>본관 · 07:40 시험키핑장</small></h2><div class="one">${IT.map(([id, , sh]) => `<span class="${d.main[id].now ? "" : "z"}">${sh} <b>${d.main[id].now}</b></span>`).join("")}<button class="lnk">고치기</button></div>
        <h3>회수 확인 2</h3><p class="sub">손님이 나간 방입니다. 창고에 돌아오면 누르세요. 누르면 지금 가능한 수로 옮겨 갑니다.</p>
        <div class="b"><b class="no">${dn(r1)}</b><span>토퍼 1 · 이불 1 · 베개 2 <small>07:50 퇴실</small></span><button class="btn main">회수함</button><button class="lnk">일부만 · 못 받음</button></div>
        <div class="b"><b class="no">${dn(r3)}</b><span>토퍼 1 <small>룸체인지 → ${dn(r2)}호</small></span><button class="btn main">회수함</button><button class="lnk">새 방으로 가져감</button></div>`);
      M.todo(a, "<b>회수 확인 2</b>");
    },
    form(k) {
      const d = M.data(k === "zero" ? "zero" : null).main, g = document.querySelector("#dForm .qgrid");
      ["mat", "scent"].forEach(id => { const c = document.getElementById("di-iron").closest(".qcell").cloneNode(true); c.querySelector("span").textContent = IT.find(x => x[0] === id)[1]; c.querySelector("input").id = "di-" + id; g.appendChild(c); });
      IT.forEach(([id]) => { const c = document.getElementById("di-" + id).closest(".qcell"), n = d[id].now, u = d[id].due.n; c.classList.add("avq"); if (k !== "none" && !n) c.classList.add("z"); c.insertAdjacentHTML("beforeend", k === "none" ? `<em>확인 전 · 어젯밤 ${n}</em>` : `<em>오늘 <b>${n}</b>${u ? ` · 퇴실 뒤 +${u}` : ""}</em>`); });
      const u = d.topper.due, dn = r => r.split("-")[1];
      g.insertAdjacentHTML("afterend", k === "zero" ? `<div class="avn w"><b>토퍼는 지금 남은 수가 없습니다.</b> 오늘 ${u.rooms.map(r => dn(r.room) + "호").join(" · ")} 퇴실 뒤 ${u.n}개가 돌아올 예정입니다. 키핑에 확인하세요. 그래도 보낼 수는 있습니다.</div>` : k === "none" ? `<div class="avn">키핑이 아직 오늘 수를 적지 않았습니다.</div>` : `<div class="avn">토퍼 1개를 보내면 오늘 <b>${d.topper.now - 1}개</b> 남습니다.</div>`);
    },
    chat(k) {
      const d = M.data(k === "zero" ? "zero" : null).main.topper, n = d.now - 1;   // 방금 올린 이 글의 불출까지
      const r = [...document.querySelectorAll(".chres")].filter(e => /토퍼/.test(e.textContent) && e.offsetHeight > 0).pop(), b = r.querySelector("button");
      b.insertAdjacentHTML("beforebegin", n >= 0 ? `<span class="avt"> · 오늘 <b>${n}개</b> 남음 </span>` : `<span class="avt w"> · 지금 남은 수가 없습니다(${-n}개 넘음), 퇴실 뒤 +${d.due.n}. 키핑에 확인하세요 </span>`);
      const D0 = M.data; M.data = z => { const x = D0(k === "zero" ? "zero" : z); x.main.topper.now -= 1; return x; }; M.line(); M.data = D0;
    },
    notify() { M.line(); }
  };
})();
