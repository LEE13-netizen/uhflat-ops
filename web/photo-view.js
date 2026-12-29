// [web] 2026-12-29 사진 크게 보기 한 곳(대표 결정 605 = 가 "넣어줘 가") — 이미 올라간 사진은 어디서 열든 이 보기 하나로 연다(원칙 4)
//   쓰는 곳: 커맨드 센터 사진(web/chat.js) · 고장 신고 · 완료 · 분실물 · 폐기 사진(js/app.js phView) · 택배 송장(web/parcel.js)
//   볼 권한과 받기는 부르는 쪽 그대로 — 여기는 넘겨받은 주소(blob)를 보여 주기만 한다. 서버를 부르지 않고, 주소를 지우지(revoke) 않는다
//   open({ n 장 수, i 처음 장, src(i) → 주소 | "" (받는 중) | "x"(못 받음), title(html), reload(i), bad(i) 그림으로 못 읽음, onclose })
//   확대: 두 손가락 · 휠 · [−][+] · 두 번 누르기(2.5배 ↔ 처음 크기) · + − 0 키. 1~5배, 끌어 옮기기는 확대했을 때만
//   닫기: [닫기] · Esc · 뒤로가기 · 처음 크기일 때 사진 밖 바탕 한 번. 확대 중에는 눌러도 닫히지 않는다
(function (G) {
  const OPS = G.OPS = G.OPS || {}, MAX = 5, DBL = 2.5;
  let d, stage, img, cur = null;                              // cur = 지금 열린 보기
  let s = 1, x = 0, y = 0, fw = 0, fh = 0, shown = "";       // 배율 · 자리 · 처음 크기 · 지금 보이는 주소
  const pts = new Map(); let moved = 0, tap = null, mute = 0;
  const q = k => d.querySelector(`[data-phz="${k}"]`);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function build() {
    d = document.createElement("dialog"); d.id = "phZoom"; d.setAttribute("aria-label", "사진 크게 보기"); d.tabIndex = -1;
    d.innerHTML = `<div class="phz-top"><div class="phz-t"></div><button type="button" data-phz="close">닫기</button></div>
      <div class="phz-stage"><img alt="사진" draggable="false" hidden><div class="phz-msg" role="status"><p></p><button type="button" data-phz="reload">다시</button></div></div>
      <div class="phz-bar"><div class="phz-nav"><button type="button" data-phz="prev" aria-label="앞 사진">‹</button><span class="num"></span><button type="button" data-phz="next" aria-label="다음 사진">›</button></div>
        <div class="phz-zm"><button type="button" data-phz="out" aria-label="축소">−</button><button type="button" data-phz="fit"></button><button type="button" data-phz="in" aria-label="확대">+</button></div></div>`;
    document.body.appendChild(d); stage = d.querySelector(".phz-stage"); img = d.querySelector("img");
    img.addEventListener("load", () => { if (cur && shown) { img.hidden = false; fit(); say(""); } });
    img.addEventListener("error", () => { if (!cur || !shown) return; shown = ""; if (cur.bad) cur.bad(cur.i); else cur.broken = true; refresh(); });
    d.addEventListener("click", click);
    d.addEventListener("close", () => { if (cur && !d.open) fin(); });   // 브라우저가 스스로 닫은 것(안드로이드 뒤로가기 · Esc)
    stage.addEventListener("pointerdown", down); stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    d.addEventListener("wheel", e => { e.preventDefault(); if (!ready()) return; const k = e.deltaMode === 1 ? 30 : 1; still(); zoomAt(s * Math.exp(clamp(-e.deltaY * k * (e.ctrlKey ? .01 : .002), -.5, .5)), ...at(e)); }, { passive: false });
    let g = 1;   // 맥 Safari 트랙패드 두 손가락(손가락이 화면에 닿은 것이 아님)
    d.addEventListener("gesturestart", e => { e.preventDefault(); g = s; });
    d.addEventListener("gesturechange", e => { e.preventDefault(); if (!pts.size && ready()) { still(); zoomAt(g * e.scale, ...at(e)); } });
  }

  // ---- 배율과 자리 ----
  const ready = () => !!cur && !!shown && !img.hidden && fw > 0;
  const at = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mid = () => [stage.clientWidth / 2, stage.clientHeight / 2];
  const still = () => img.classList.remove("an");
  function put() {
    const W = stage.clientWidth, H = stage.clientHeight, w = fw * s, h = fh * s;   // 사진이 칸보다 작으면 가운데, 크면 빈 곳이 생기지 않게 가장자리에서 멈춤
    x = w <= W ? (W - w) / 2 : clamp(x, W - w, 0); y = h <= H ? (H - h) / 2 : clamp(y, H - h, 0);
    img.style.transform = `translate(${x}px,${y}px) scale(${s})`; stage.classList.toggle("zoomed", s > 1); paintBar();
  }
  function fit(keep) {
    const k = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight, 1);
    fw = img.naturalWidth * k; fh = img.naturalHeight * k; img.style.width = fw + "px"; img.style.height = fh + "px"; if (!keep) s = 1; put();
  }
  function zoomAt(ns, cx, cy) { ns = clamp(ns, 1, MAX); if (ns < 1.01) ns = 1; x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; put(); }
  function zoomTo(ns, cx, cy) { if (!ready()) return; if (cx == null) [cx, cy] = mid(); img.classList.add("an"); zoomAt(ns, cx, cy); }

  // ---- 손가락 · 마우스 ----
  function down(e) {
    if (e.target.closest("button") || (e.pointerType === "mouse" && e.button)) return;
    if (!pts.size) moved = 0; pts.set(e.pointerId, at(e)); if (pts.size > 1) moved = 99; still();
    try { stage.setPointerCapture(e.pointerId); } catch (x) {}
  }
  function move(e) {
    if (!pts.has(e.pointerId)) return;
    const a = [...pts.values()].slice(0, 2), p = at(e), o = pts.get(e.pointerId); pts.set(e.pointerId, p); moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]);
    if (!ready()) return; const b = [...pts.values()].slice(0, 2);
    if (b.length === 1) { if (s > 1 && moved > 4) { x += p[0] - o[0]; y += p[1] - o[1]; put(); } return; }
    const D = L => Math.max(1, Math.hypot(L[0][0] - L[1][0], L[0][1] - L[1][1])), M = L => [(L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2], m0 = M(a), m1 = M(b);
    x += m1[0] - m0[0]; y += m1[1] - m0[1]; zoomAt(s * D(b) / D(a), m1[0], m1[1]);
  }
  function up(e) { pts.delete(e.pointerId); }
  function click(e) {
    const b = e.target.closest("[data-phz]"), k = b && b.dataset.phz;
    if (k === "close") return close();
    if (k === "prev" || k === "next") return step(k === "prev" ? -1 : 1);
    if (k === "in" || k === "out") return zoomTo(k === "in" ? s * 1.5 : s / 1.5);
    if (k === "fit") return zoomTo(1);
    if (k === "reload") { cur.broken = false; if (cur.reload) cur.reload(cur.i); return refresh(); }
    if (!e.target.closest(".phz-stage") || moved > 8) return;
    const [cx, cy] = at(e), on = ready() && cx >= x && cy >= y && cx <= x + fw * s && cy <= y + fh * s, t = performance.now();   // 누름(끌지 않음)
    if (s === 1 && !on) { mute = t + 350; return close(); }
    if (tap && t - tap[0] < 350 && Math.hypot(cx - tap[1], cy - tap[2]) < 40) { tap = null; return zoomTo(s > 1 ? 1 : DBL, cx, cy); }
    tap = [t, cx, cy];
  }
  // 바탕을 두 번 눌러 닫았을 때 두 번째 누름이 뒤 화면의 단추를 누르지 않게
  G.addEventListener("click", e => { if (e.isTrusted && !cur && performance.now() < mute) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  G.addEventListener("keydown", e => {
    if (!cur || e.ctrlKey || e.metaKey || e.altKey) return; const f = document.activeElement; if (f && f !== document.body && !d.contains(f)) return;   // 위에 다른 창이 떠 있으면 그 창의 것
    const A = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; let hit = true;
    if (e.key === "Escape") close(); else if (e.key === "+" || e.key === "=") zoomTo(s * 1.5); else if (e.key === "-" || e.key === "_") zoomTo(s / 1.5); else if (e.key === "0") zoomTo(1);
    else if (A && s > 1) { still(); x += A[0] * 80; y += A[1] * 80; put(); } else if (A && A[0]) step(-A[0]); else hit = !!A;
    if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }   // 뒤 화면(채팅 칸 닫기 등)이 같은 키를 받지 않게
  }, true);
  G.addEventListener("resize", () => { if (ready()) { still(); fit(true); } });

  // ---- 그리기 ----
  function paintBar() { const ok = ready(), p = Math.round(s * 100); q("fit").textContent = p + "%"; q("fit").setAttribute("aria-label", `처음 크기로(${p}%)`); q("fit").disabled = !ok || s === 1; q("out").disabled = !ok || s === 1; q("in").disabled = !ok || s >= MAX; }
  function say(t, again) { const m = d.querySelector(".phz-msg"); m.hidden = !t; m.firstChild.textContent = t; q("reload").hidden = !again; }
  function refresh() {   // 부르는 쪽이 사진을 다 받았거나 못 받았을 때. 이미 보이는 사진은 건드리지 않는다(확대한 채로)
    if (!cur || shown) return paintBarIf(); const u = cur.broken ? "x" : cur.src(cur.i);
    img.hidden = true; if (u && u !== "x") { shown = u; img.src = u; say("사진 불러오는 중…"); } else say(u === "x" ? "사진을 불러오지 못했습니다" : "사진 불러오는 중…", u === "x");
    paintBar();
  }
  const paintBarIf = () => { if (cur) paintBar(); };
  function turn() { shown = ""; cur.broken = false; still(); s = 1; tap = null; img.removeAttribute("src"); img.hidden = true; const nav = d.querySelector(".phz-nav"); nav.hidden = cur.n < 2; nav.querySelector(".num").textContent = `${cur.i + 1}/${cur.n}`; refresh(); }
  function step(k) { if (cur.n > 1) { cur.i = (cur.i + k + cur.n) % cur.n; turn(); } }

  // ---- 휴대폰 뒤로가기: 보기가 열려 있는 동안만 기록 한 칸. 이 파일이 먼저(capture) 받아 뒤 화면(js/app.js HIST · 채팅 칸)은 모른다 ----
  let mine = false, skip = 0, skipT = 0;
  const push = () => { try { const c = history.state || {}; history.pushState(Object.assign({}, c, c.i != null ? { i: c.i + 1 } : {}, { phz: 1 }), ""); mine = true; } catch (e) {} };
  const back = () => { skip = 1; clearTimeout(skipT); skipT = setTimeout(() => { skip = 0; }, 800); try { history.back(); } catch (e) { skip = 0; } };
  G.addEventListener("popstate", e => {
    if (skip) { skip = 0; clearTimeout(skipT); e.stopImmediatePropagation(); if (cur && !mine) push(); return; }   // 스스로 한 칸 물린 것(그 사이 다시 열었으면 새로 쌓음)
    if (mine) { mine = false; e.stopImmediatePropagation(); if (cur) close(); return; }
    if (e.state && e.state.phz) { e.stopImmediatePropagation(); back(); }   // 앞으로가기로 빈 칸에 선 것
  }, true);

  function open(o) {
    if (!d) build(); if (cur) close(); o.i = o.i || 0; o.n = o.n || 1; cur = o; pts.clear(); moved = 0;
    const t = d.querySelector(".phz-t"); t.innerHTML = o.title || ""; d.showModal(); d.focus({ preventScroll: true }); if (!skip && !mine) push(); turn();
    return { refresh: () => { if (cur === o) refresh(); }, close: () => { if (cur === o) close(); }, on: () => cur === o };
  }
  function fin() { const o = cur; cur = null; shown = ""; pts.clear(); img.removeAttribute("src"); img.hidden = true; if (mine) { mine = false; back(); } if (o && o.onclose) o.onclose(); }
  function close() { if (!cur) return; if (d.open) d.close(); fin(); }
  OPS.PhotoView = { open, close, refresh, on: () => !!cur };
})(typeof window !== "undefined" ? window : globalThis);
