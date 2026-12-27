/* 「오늘 불출 가능」(질문 558) 그림 — 실제 앱을 가짜 자료로 띄운 뒤 새 칸만 덧그린다. 앱 코드는 바꾸지 않음. 숫자는 calc.js로 센다 */
(function () {
  const A = window.Avail558, NOW = Date.now(), H = 3600e3;
  const css = document.createElement("style"); css.textContent = `
  .av558{padding:14px 16px;margin:0 0 14px}.av558 h2{display:flex;align-items:baseline;gap:8px;margin:0 0 2px;flex-wrap:wrap}.av558 h2 small{font-size:13px;font-weight:400;color:var(--muted)}
  .av558 p.sub{margin:0 0 8px;font-size:13px}
  .av558 .r{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line);flex-wrap:wrap}
  .av558 .r>b{font-size:17px;min-width:88px}.av558 .r>span{font-size:13px;color:var(--muted);flex:1 1 130px}
  .av558 .st{display:flex;align-items:center;gap:0;border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .av558 .st button{width:48px;height:46px;border:0;background:var(--fill);color:var(--ink);font-size:22px}.av558 .st i{font:600 21px var(--font-num);width:52px;text-align:center;font-style:normal;color:var(--ink)}
  .av558 .go{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}.av558 .go .btn.main{min-height:48px;font-size:16px;flex:0 1 auto;padding:0 22px}
  .av558 .one{display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap;font-size:15px}.av558 .one b{font-size:17px}.av558 .one .lnk{margin-left:auto}
  .av558 h3{margin:14px 0 2px;font-size:15px}.av558 .btn{min-height:44px}.av558 .r .no{font:600 19px var(--font-num);min-width:58px}
  @media(max-width:500px){.av558 .r>span:not(.st){flex:1 1 200px}.av558 .r .btn.main{min-width:120px}.av558 .go .btn.main{flex:1 1 100%}.av558 .r .btn.main{flex:1}}
  .qcell.avq{flex-wrap:wrap}.qcell.avq em{flex:1 0 100%;order:9;font-style:normal;font-size:12.5px;line-height:1.3;color:var(--muted);margin-top:-2px}.qcell.avq em b{color:var(--ink)}
  .qcell.avq.z{border-color:var(--warn)}.qcell.avq.z em,.qcell.avq.z em b{color:var(--warn)}
  .avl{margin:0 0 10px;padding:10px 12px;border-radius:10px;background:var(--fill);font-size:14.5px;line-height:1.45}.avl.w{background:var(--warn-bg)}.avl.w b{color:var(--warn)}
  .avt{white-space:nowrap}.avt.w{color:var(--warn);font-weight:600;white-space:normal}`;
  document.head.appendChild(css);
  const D = (items, o) => Object.assign({ items, at: NOW - H }, o), at = NOW - 2 * H;
  const card = h => { const c = document.createElement("section"); c.className = "card av558"; c.innerHTML = h; const a = document.querySelector(".blk-now,.nowline,[data-nowline]") || [...document.querySelectorAll("p,div,section")].filter(e => /^\s*지금 할 일 ▶/.test(e.textContent) && e.offsetHeight > 0 && e.offsetHeight < 130).pop(); a.after(c); return [c, a]; };
  const step = (n, no) => `<span class="st" style="flex:none"><button type="button" aria-label="하나 빼기">−</button><i>${n}</i><button type="button" aria-label="하나 더하기">＋</button></span>`;
  window.Mock558 = {
    morning() {
      const yd = { n: 6, at: NOW - 24 * H }, dl = [D({ topper: 1 }, { done: { at: NOW - 12 * H }, at: NOW - 13 * H }), D({ topper: 1 }, { at: NOW - 0.5 * H }), D({ iron: 1 }, { at: NOW - 14 * H, done: { at: NOW - 13.5 * H } })];
      const t = A.remain(yd, dl, [], "topper"), i = A.remain({ n: 3, at: yd.at }, dl, [], "iron");
      const [, a] = card(`<h2>오늘 불출 가능 <small>본관</small></h2><p class="sub">지금 창고에 있는 수입니다. 어젯밤 남은 수로 채워 두었으니 다를 때만 고치세요.</p>
        <div class="r"><b>토퍼</b>${step(t.shelf)}<span>새벽 접수 ${t.wait}건을 빼고 오늘 <b style="color:var(--ink)">${t.n}개</b> 더 나갈 수 있음</span></div>
        <div class="r"><b>스팀다리미</b>${step(i.shelf)}<span>오늘 <b style="color:var(--ink)">${i.n}개</b> 나갈 수 있음</span></div>
        <div class="go"><button class="btn main">이대로 맞음</button><button class="lnk">품목 고르기</button></div>`);
      const s = [...a.querySelectorAll("*")].concat(a).filter(e => /처리할 것이 없습니다/.test(e.textContent) && !e.children.length).pop(); if (s) s.innerHTML = "<b>오늘 불출 가능</b> 적기";
    },
    back() {
      const c = { n: 5, at }, t = A.remain(c, [D({ topper: 1 }), D({ topper: 1 })], [], "topper"), i = A.remain({ n: 2, at }, [], [], "iron");
      const [, a] = card(`<h2>오늘 불출 가능 <small>본관 · 07:10 시험키핑장</small></h2><div class="one"><span>토퍼 <b>${t.n}</b></span><span>스팀다리미 <b>${i.n}</b></span><button class="lnk">고치기</button></div>
        <h3>회수 확인 2</h3><p class="sub">손님이 나간 방입니다. 창고에 돌아오면 누르세요. 바로 다시 나갈 수 있는 수가 됩니다.</p>
        <div class="r"><b class="no">${this.rooms[0]}</b><span style="font-size:15px;color:var(--ink)">토퍼 1 <small style="color:var(--muted)">12/1 전달 · 07:40 퇴실</small></span><button class="btn main">회수함</button><button class="lnk">못 받음</button></div>
        <div class="r"><b class="no">${this.rooms[1]}</b><span style="font-size:15px;color:var(--ink)">토퍼 1 <small style="color:var(--muted)">11/30 전달 · 룸체인지 → ${this.rooms[2]}호</small></span><button class="btn main">회수함</button><button class="lnk">새 방으로 가져감</button></div>`);
      const s = [...a.querySelectorAll("*")].concat(a).filter(e => /처리할 것이 없습니다/.test(e.textContent) && !e.children.length).pop(); if (s) s.innerHTML = "<b>회수 확인 2</b>";
    },
    form(k) {   // k: ok · zero · none(오늘 확인 전)
      const dl = k === "zero" ? [D({ topper: 2 }), D({ topper: 1 })] : [D({ topper: 1 })];
      const t = A.remain({ n: k === "zero" ? 3 : 5, at }, dl, [], "topper").n, i = A.remain({ n: 2, at }, [], [], "iron").n;
      const put = (id, h, z) => { const c = document.getElementById("di-" + id).closest(".qcell"); c.classList.add("avq"); if (z) c.classList.add("z"); c.insertAdjacentHTML("beforeend", `<em>${h}</em>`); };
      if (k === "none") { put("topper", `오늘 확인 전 · 어젯밤 ${t}개`); put("iron", `오늘 확인 전 · 어젯밤 ${i}개`); }
      else { put("topper", `오늘 <b>${t}개</b> 남음`, !t); put("iron", `오늘 <b>${i}개</b> 남음`); }
      const L = k === "zero" ? `<div class="avl w"><b>토퍼는 오늘 남은 수가 없습니다.</b> 키핑에 확인하세요. 그래도 보낼 수는 있습니다.</div>` : k === "none" ? `<div class="avl">키핑이 아직 오늘 수를 적지 않았습니다.</div>` : `<div class="avl">토퍼 1개를 보내면 오늘 <b>${t - 1}개</b> 남습니다.</div>`;
      document.querySelector("#dForm .qgrid").insertAdjacentHTML("afterend", L);
    },
    chat(k) {
      const t = A.remain({ n: k === "zero" ? 3 : 5, at }, k === "zero" ? [D({ topper: 3 }), D({ topper: 1 })] : [D({ topper: 1 }), D({ topper: 1 })], [], "topper").n;
      const r = [...document.querySelectorAll(".chres")].filter(e => /토퍼/.test(e.textContent) && e.offsetHeight > 0).pop(), b = r.querySelector("button");
      const h = t >= 0 ? `<span class="avt"> · 본관 토퍼 오늘 <b>${t}개</b> 남음 </span>` : `<span class="avt w"> · 오늘 남은 수가 없습니다(${-t}개 넘음). 키핑에 확인하세요 </span>`;
      b ? b.insertAdjacentHTML("beforebegin", h) : r.insertAdjacentHTML("beforeend", h);
    }
  };
})();
