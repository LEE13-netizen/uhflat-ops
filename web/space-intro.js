/* 로그인 화면의 우주 공간(2026-12-23 대표 지시 — 시안 7, 원문 "너무 좋아 이거 ops 반영할수잇어 ?" · docs/로그인-우주인트로.md)
   - 별이 모여 3개 층 객실 도면이 되고 궤도가 그 둘레를 돈다. 도면 · 점은 장식이고 실제 객실 · 손님 값이 아니다.
   - 이 파일은 그림과 인트로만 맡는다. 로그인 · 가입 · PIN 동작은 web/auth.js가 그대로 하고, 여기서 오류가 나도 로그인은 막히지 않는다.
   - 인트로 6초는 로그인 화면이 새로 뜰 때마다(2026-12-23 대표 결정 491 = 나: 접속 · 로그아웃 뒤 · 로그인이 풀렸을 때). [건너뛰기] · 화면 누르기 · Esc로 바로 끝난다. 기기 "움직임 줄이기"면 멈춘 그림만.
     같은 로그인 화면 안(부서 ↔ PIN · 뒤로 · 언어 · PIN 틀림)에서는 다시 나오지 않는다 = 페이지를 연 뒤 한 번.
   - 알림을 눌러 들어온 접속(?push= · ?chat=)은 급한 일일 수 있어 건너뛴다(Ops 정리).
   - 입력이 90초 없거나 창이 가려지면 그리기를 멈춘다. 느린 PC에서는 해상도 · 별 수를 줄이고 그래도 느리면 멈춘 그림으로 둔다. */
(function () {
  "use strict";
  const OFF = "opsFrameUi:introOff", NAV = "ops.intro", D = 6000, END = 6, REST = 90000;
  const TAU = Math.PI * 2, BG = "#030406";
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, at = (t, a, b) => cl((t - a) / (b - a)), mix = (a, b, v) => a + (b - a) * v;
  const io = v => v * v * v * (v * (6 * v - 15) + 10), out = v => 1 - (1 - v) ** 3;
  const h = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };   // 늘 같은 배치(난수 아님)
  const wht = a => `rgba(236,240,246,${a})`;
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  // 알림으로 들어왔는지 = 이 페이지를 연 주소로 본다(web/push.js가 push= 를 먼저 지운다). 오래된 로그인이라 한 번 더 새로고침돼도 이 창에서 기억한다.
  // 쓰다가 로그아웃한 것(web/auth.js가 "out"을 남김)이면 주소에 chat= 이 남아 있어도 보통 접속으로 본다.
  let urgent = false;
  try {
    localStorage.removeItem("opsFrameUi:intro");   // 예전 "이 기기 처음 한 번" 값
    const n = performance.getEntriesByType("navigation")[0], u = (n && n.name) || location.href, v = sessionStorage.getItem(NAV);
    urgent = v !== "out" && (v === "go" || /[?&](push|chat)=/.test(u));
    if (urgent) sessionStorage.setItem(NAV, "go"); else sessionStorage.removeItem(NAV);
  } catch (e) {}

  // ---------- 그림 자료: 모든 점은 (x,y,z) 좌표를 갖고 카메라 하나로 원근을 준다 ----------
  let M = null;
  function model() {
    const stars = Array.from({ length: 1500 }, (_, i) => {   // 넷 중 셋은 은하 띠에 모아 깊이 방향을 만든다
      const a = h(i, 1) * TAU, r = 700 + h(i, 2) ** .7 * 3600, y = i % 4 < 3 ? (h(i, 3) + h(i, 4) + h(i, 5) - 1.5) * 470 : (h(i, 3) - .5) * 5200;
      const x = Math.cos(a) * r; return { x, y: y + x * .42, z: Math.sin(a) * r, m: .5 + h(i, 6) ** 3 * 2, k: h(i, 7) };
    });
    const FL = [-150, 0, 150], X = 360, Z = 150, C = ["61,220,132", "75,205,214", "75,205,214", "255,115,115", "240,180,76", "75,205,214", "61,220,132", "150,152,160"];
    const rooms = [], edge = [];
    FL.forEach((y, f) => {   // 한 층 = 9칸 두 줄
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
        const x0 = -X + i * 80 + 4, x1 = x0 + 72, z0 = s * 22, z1 = s * (Z - 5);
        rooms.push({ y, f, q: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], x: x1 - 14, z: z1 - s * 16, c: C[(i * 7 + f * 3 + (s > 0 ? 5 : 0)) % 8], lift: i === 4 });
      }
      for (let i = 0; i < 58; i++) {
        const p = i / 58 * (4 * X + 4 * Z); let x, z;
        if (p < 2 * X) { x = -X + p; z = -Z; } else if (p < 2 * X + 2 * Z) { x = X; z = -Z + p - 2 * X; }
        else if (p < 4 * X + 2 * Z) { x = X - (p - 2 * X - 2 * Z); z = Z; } else { x = -X; z = Z - (p - 4 * X - 2 * Z); }
        edge.push({ x, y, z, f });
      }
    });
    const fly = edge.concat(rooms.filter(r => !r.lift).map(r => ({ x: r.x, y: r.y, z: r.z, f: r.f, c: r.c })))
      .map((p, i) => Object.assign({}, p, { a: h(i, 11) * TAU, r: 1100 + h(i, 12) * 1900, h: (h(i, 13) - .5) * 1700, d: h(i, 14) * .7 + p.f * .12 }));
    const orbits = [{ r: 500, i: .16, n: .4, v: .55, p: .4 }, { r: 640, i: -.26, n: 1.9, v: -.34, p: 2.4 }, { r: 830, i: .1, n: 3.1, v: .2, p: 4.6 }];
    return { stars, rooms, fly, orbits, FL, X, Z };
  }
  const orb = (o, a) => [Math.cos(a) * o.r, Math.sin(a - o.n) * Math.sin(o.i) * o.r, Math.sin(a) * o.r];

  // ---------- 한 장 그리기: t = 인트로 시각(초, 6 = 다 모인 모양), idle = 그 뒤 흐른 시간, dive = 부서를 고른 정도(0~1) ----------
  function draw(cv, box, Q, t, idle, dive) {
    const W = box.W, H = box.H; if (!W || !H) return;
    const c = cv.getContext("2d"), k = Q.k, pw = Math.round(W * k), ph = Math.round(H * k);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = BG; c.fillRect(0, 0, W, H);
    const { stars, rooms, fly, orbits, FL, X, Z } = M, phone = box.phone;
    const go = io(at(t, 4.05, 5.15)), camAt = u => mix(4300, 1300, out(at(u, -.25, 3.1))) - dive * 240;
    const z0 = .7 * Math.min(W * 1.12, H * 1.12) / 760;
    const cx = mix(W / 2, box.x, go) + (phone ? 0 : dive * W * .045), cy = mix(H * .6, box.y, go) + dive * H * (phone ? 0 : .02);
    const zoom = mix(z0, box.z, go), F = 1300 * zoom, dist = camAt(t), vel = camAt(t - .045) - dist;
    const yaw = mix(-1.5, -.62, out(at(t, 0, 3.4))) - Math.sin(idle * .16) * .07, pit = mix(.16, .52, io(at(t, .3, 2.9)));
    const cY = Math.cos(yaw), sY = Math.sin(yaw), cP = Math.cos(pit), sP = Math.sin(pit);
    const P = (x, y, z, d) => { const a = x * cY + z * sY, b = -x * sY + z * cY, e = y * cP - b * sP, g = y * sP + b * cP + (d === undefined ? dist : d); return g < 40 ? null : [cx + a * F / g, cy + e * F / g, g]; };
    // 성운: 아주 옅은 빛 두 겹
    const neb = (x, y, r, s) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, s); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H); };
    neb(W * mix(.7, .62, go), H * .2, Math.max(W, H) * .62, "rgba(70,92,128,.20)"); neb(W * .12, H * .9, Math.max(W, H) * .5, "rgba(38,92,84,.15)");
    // 별: 가까울수록 크고 밝다. 카메라가 달릴 때는 뒤로 길게 흐른다
    for (let i = 0; i < stars.length; i += Q.step) {
      const s = stars[i], p = P(s.x, s.y, s.z); if (!p || p[0] < -30 || p[0] > W + 30 || p[1] < -30 || p[1] > H + 30) continue;
      const n = cl(1700 / p[2]), a = cl((.27 + n * .95) * (.45 + s.m * .4)) * (.86 + .14 * Math.sin(idle * 1.3 + s.k * 40)), r = Math.min(2.6, .42 + s.m * n * 1.15);
      const tint = s.k > .86 ? `rgba(255,226,190,${a})` : s.k < .2 ? `rgba(176,206,255,${a})` : wht(a);
      if (vel > 9) { const q = P(s.x, s.y, s.z, dist + vel * 1.5); if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.4) { c.strokeStyle = tint; c.lineWidth = r * 1.1; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(p[0], p[1]); c.stroke(); continue; } }
      c.fillStyle = tint; c.beginPath(); c.arc(p[0], p[1], r, 0, TAU); c.fill();
    }
    // 행성 가장자리: 화면 아래 큰 곡선이 공간의 크기를 알려 준다
    { const R = Math.max(W, H) * 1.5, px = mix(W * .62, W * .5, go), py = H + R - mix(H * .03, H * .13, out(at(t, .2, 3.4))) + dive * H * .08, g = c.createRadialGradient(px, py, R * .985, px, py, R * 1.055);
      g.addColorStop(0, "rgba(150,186,226,.34)"); g.addColorStop(.12, "rgba(96,134,180,.15)"); g.addColorStop(1, "rgba(60,90,130,0)"); c.fillStyle = g; c.beginPath(); c.arc(px, py, R * 1.06, 0, TAU); c.fill();
      c.fillStyle = "#040508"; c.beginPath(); c.arc(px, py, R, 0, TAU); c.fill();
      const l = c.createLinearGradient(0, 0, W, 0); l.addColorStop(0, "rgba(200,220,245,0)"); l.addColorStop(.42, "rgba(224,236,250,.6)"); l.addColorStop(1, "rgba(200,220,245,0)"); c.strokeStyle = l; c.lineWidth = 1.2; c.beginPath(); c.arc(px, py, R, -Math.PI * .8, -Math.PI * .2); c.stroke(); }
    if (phone && dive > .98) return;   // 휴대폰 PIN 화면: 키패드 뒤에는 별만
    if (phone) c.globalAlpha = 1 - dive;
    // 궤도는 뒤쪽 반 → 건물 → 앞쪽 반 순서로 그려 건물을 감싼다
    const half = front => orbits.forEach((o, j) => {
      const v = out(at(t, 1.1 + j * .22, 2.7 + j * .22)); if (!v) return;
      const N = 120; for (let i = 0; i < N * v; i++) { const a = o.p + i / N * TAU, p = P(...orb(o, a)), q = P(...orb(o, a + TAU / N)); if (!p || !q || (p[2] < dist) !== front) continue; c.strokeStyle = wht(cl(.1 + (dist + o.r - p[2]) / (2 * o.r) * .5) * (j === 2 ? .55 : .9)); c.lineWidth = front ? 1.25 : .8; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
      const s = o.p + (t + idle) * o.v, b = P(...orb(o, s)); if (v < 1 || !b || (b[2] < dist) !== front) return;
      for (let i = 1; i < 16; i++) { const a = P(...orb(o, s - Math.sign(o.v) * i * .022)); if (a) { c.fillStyle = wht(.5 * (1 - i / 16) ** 2); c.beginPath(); c.arc(a[0], a[1], 1.5 * dist / a[2], 0, TAU); c.fill(); } }
      c.fillStyle = "#fff"; c.beginPath(); c.arc(b[0], b[1], 2.7 * dist / b[2], 0, TAU); c.fill();
    });
    half(false);
    const poly = (q, y) => { c.beginPath(); q.forEach(([x, z], i) => { const p = P(x, y, z); if (p) c[i ? "lineTo" : "moveTo"](p[0], p[1]); }); c.closePath(); };
    for (let f = 2; f >= 0; f--) {
      const v = at(t, 2.05 + (2 - f) * .2, 2.75 + (2 - f) * .2), deep = [1, .72, .48][f]; if (!v) continue;
      poly([[-X, -Z], [X, -Z], [X, Z], [-X, Z]], FL[f]); c.fillStyle = `rgba(6,8,12,${.62 * v})`; c.fill(); c.strokeStyle = wht(.72 * v * deep); c.lineWidth = 1.1; c.stroke();
      c.strokeStyle = wht(.26 * v * deep); c.lineWidth = .8; for (const r of rooms) if (r.f === f) { poly(r.q, r.y); c.stroke(); }
    }
    // 모여드는 별: 외곽선 점과 객실 점이 제자리를 찾는다
    for (const p of fly) {
      const v = io(at(t, .25 + p.d, 1.75 + p.d)), a = p.a + (1 - v) * 2.6, q = P(mix(Math.cos(a) * p.r, p.x, v), mix(p.h, p.y, v), mix(Math.sin(a) * p.r, p.z, v)); if (!q) continue;
      const deep = mix(1, [1, .8, .6][p.f], v), near = cl(dist / q[2]);
      if (v < .998) { const w = io(at(t - .05, .25 + p.d, 1.75 + p.d)), b = p.a + (1 - w) * 2.6, u = P(mix(Math.cos(b) * p.r, p.x, w), mix(p.h, p.y, w), mix(Math.sin(b) * p.r, p.z, w)); if (u) { c.strokeStyle = p.c && v > .6 ? `rgba(${p.c},.7)` : wht(.5 * near); c.lineWidth = 1.2 * near; c.beginPath(); c.moveTo(u[0], u[1]); c.lineTo(q[0], q[1]); c.stroke(); } }
      if (p.c) { const lit = at(t, 1.9 + p.d * .6, 2.5 + p.d * .6); c.fillStyle = `rgba(${p.c},${mix(.5, .95, lit) * deep * (.82 + .18 * Math.sin(idle * 1.1 + p.a * 3))})`; c.beginPath(); c.arc(q[0], q[1], Math.max(1.1, 3.7 * zoom * dist / q[2]), 0, TAU); c.fill(); }
      else { c.fillStyle = wht(.95 * deep * (1 - .72 * at(t, 2.6, 3.2))); c.beginPath(); c.arc(q[0], q[1], 1.15 * near, 0, TAU); c.fill(); }
    }
    half(true); c.globalAlpha = 1;
  }

  // ---------- 화면에 붙이기 ----------
  let host = null, cv = null, gate = null, box = null, raf = 0, dead = false;
  let list = [], later = false, timer = 0, skip = null, want = 0, dive = 0, base = 0, last = 0, seen = 0, slow = 0, gap = 16, prev = 0, still = false;
  const Q = { k: 1, step: 1 };
  const supported = () => { if (dead) return false; try { return !!(Element.prototype.animate && document.createElement("canvas").getContext("2d")); } catch (e) { return false; } };
  function measure() {   // 건물 자리 = 왼쪽 판의 빈 칸(.gb-fac). 글자 배치가 바뀌면 그림도 따라간다
    const r = host.getBoundingClientRect(), f = gate.querySelector(".gb-fac"), b = f && f.getBoundingClientRect(), W = r.width, H = r.height, phone = W <= 860;
    const ok = b && b.width > 40 && b.height > 40;
    box = { W, H, phone, x: ok ? b.left - r.left + b.width / 2 : W / 2, y: ok ? b.top - r.top + b.height / 2 + gate.scrollTop : H * .3,
      z: ok ? Math.min(b.width * (phone ? .74 : .92) / 800, b.height * (phone ? 1.5 : 1.12) / 650, 1) : (box && box.phone === phone ? box.z : .3) };
  }
  const paint = (t, idle) => {
    const a = performance.now(); draw(cv, box, Q, t, idle, dive);
    slow = slow * .9 + (performance.now() - a) * .1;   // 그리기가 오래 걸리거나 화면 갱신이 초당 22번보다 느리면 단계로 줄인다
    if (slow > 18 || gap > 45) { slow = 8; gap = 20; if (Q.k > 1) Q.k = 1; else if (Q.step < 3) Q.step = 3; else still = true; }
  };
  function loop(n) {
    raf = 0; if (!host || !host.isConnected || gate.hidden) return;   // 다른 화면(서약 · 업무)으로 넘어가면 스스로 멈춘다
    if (prev && n - prev < 250) gap = gap * .94 + (n - prev) * .06; prev = n;
    try {
      if (list.length) { paint(+list[0].currentTime / 1000, 0); base = n; raf = requestAnimationFrame(loop); return; }
      const moving = Math.abs(want - dive) > .002;
      if (moving && !reduced.matches && !still) dive += (want - dive) * Math.min(1, Math.min(.05, (n - last) / 1000) * 4.2); else if (moving) dive = want;
      if (moving || n - last >= 32) { last = n; paint(END, reduced.matches || still ? 0 : (n - base) / 1000); }
      if (Math.abs(want - dive) > .002 || (!reduced.matches && !still && n - seen < REST)) raf = requestAnimationFrame(loop);
    } catch (e) { fail(); }
  }
  const wake = () => { seen = performance.now(); if (!raf && host && host.isConnected) { if (seen - last > 1000) { base += seen - last; last = seen; } raf = requestAnimationFrame(loop); } };
  function fail() { dead = true; finish(); if (host) host.remove(); }   // 그림이 안 되면 검은 바탕 + 로그인만
  function mount(g, form) {   // web/auth.js가 로그인 화면을 다시 그릴 때마다 부른다(캔버스 하나를 계속 쓴다)
    if (!supported()) return false;
    try {
      gate = g; if (list.length) finish();
      const first = !host; if (form) later = false;
      if (first) { M = M || model(); Q.k = Math.min(devicePixelRatio || 1, 2); host = document.createElement("div"); host.className = "gsky"; host.setAttribute("aria-hidden", "true"); cv = document.createElement("canvas"); host.appendChild(cv); }
      g.prepend(host); want = form ? 1 : 0;
      const keep = box; measure(); if (form && keep && box.phone) Object.assign(box, { x: keep.x, y: keep.y, z: keep.z });   // 휴대폰 PIN 화면에는 건물 칸이 없다 → 있던 자리에서 흐려진다
      if (first) { base = last = performance.now(); if (form) dive = 1; if (!form) intro(); if (!list.length) paint(END, 0); }
      wake(); return true;
    } catch (e) { fail(); return false; }
  }

  // ---------- 인트로(로그인 화면이 새로 뜰 때마다, 결정 491) ----------
  function track(el, keys) {
    if (!el) return; const f = keys.map(([t, p, e]) => Object.assign({}, p, { offset: t / D, easing: e || "linear" }));
    if (f[0].offset > 0) f.unshift(Object.assign({}, f[0], { offset: 0, easing: "linear" })); if (f[f.length - 1].offset < 1) f.push(Object.assign({}, f[f.length - 1], { offset: 1 }));
    list.push(el.animate(f, { duration: D, fill: "both" }));
  }
  function intro() {
    let off = null; try { off = localStorage.getItem(OFF); } catch (e) {}   // 자동 시험용 끄기(화면에는 없음)
    if (urgent) { urgent = false; try { sessionStorage.removeItem(NAV); } catch (e) {} return; }
    if (off || reduced.matches) return;
    if (document.hidden) { later = true; return; }   // 창이 가려진 동안 자동 잠금된 경우 → 화면을 다시 볼 때
    const q = s => gate.querySelector(s), lk = q(".gb-lk"), mn = q(".gmain"); if (!lk || !mn) return;
    try {
      const s = host.getBoundingClientRect(), b = lk.getBoundingClientRect(), S = Math.min(1.45, s.width * .84 / b.width), soft = "cubic-bezier(.2,.7,.2,1)";
      const mid = { transform: `translate(${s.left + s.width / 2 - (b.left + b.width / 2)}px,${s.top + Math.max(s.height * .16, b.height * S / 2 + 18) - (b.top + b.height / 2)}px) scale(${S})` };
      track(lk, [[4050, mid, "cubic-bezier(.65,0,.2,1)"], [5150, { transform: "none" }]]);
      track(q(".gb-wm"), [[2500, { opacity: 0 }, "ease-out"], [3000, { opacity: 1 }]]);
      track(q(".gb-os"), [[2800, { opacity: 0 }, "ease-out"], [3250, { opacity: 1 }]]);
      track(q(".gb-tt"), [[3050, { opacity: 0 }, "ease-out"], [3500, { opacity: 1 }]]);
      track(q(".gcon"), [[4700, { opacity: 0 }, "ease-out"], [5300, { opacity: 1 }]]);
      track(mn, [[4750, { opacity: 0, transform: "translateY(14px)" }, soft], [5400, { opacity: 1, transform: "none" }]]);
      mn.inert = true; gate.classList.add("gintro");
      skip = document.createElement("button"); skip.type = "button"; skip.className = "gskip"; skip.id = "gSkip"; skip.textContent = document.documentElement.lang === "en" ? "Skip" : "건너뛰기"; skip.addEventListener("click", finish); gate.appendChild(skip);
      list[0].onfinish = finish; timer = setTimeout(finish, D + 700);   // 끝났다는 신호가 없어도 로그인은 열린다
    } catch (e) { finish(); }
  }
  function finish() {
    clearTimeout(timer); const run = list; list = []; run.forEach(a => { try { a.onfinish = null; a.cancel(); } catch (e) {} });
    if (skip) { const f = document.activeElement === skip; skip.remove(); skip = null; if (f && gate) { const b = gate.querySelector("[data-gdept]"); if (b) { gate.querySelector(".gmain").inert = false; b.focus({ preventScroll: true }); } } }
    if (gate) { gate.classList.remove("gintro"); const m = gate.querySelector(".gmain"); if (m) m.inert = false; }
    if (host && !dead) { base = performance.now(); wake(); }
  }
  addEventListener("pointerdown", e => { if (list.length) { if (e.target !== skip) finish(); } else if (host) wake(); }, { passive: true, capture: true });
  addEventListener("keydown", e => { if (list.length && e.key !== "Tab" && e.key !== "Shift" && !(e.target === skip && (e.key === "Enter" || e.key === " "))) { if (e.key === "Enter" || e.key === " " || e.key === "Escape") e.preventDefault(); finish(); } else if (host) wake(); }, true);
  addEventListener("pointermove", () => { if (host && !raf) wake(); }, { passive: true });
  addEventListener("resize", () => { if (!host || !host.isConnected) return; if (list.length) finish(); try { const keep = box, form = want === 1; measure(); if (form && box.phone && keep) Object.assign(box, { x: box.W / 2, y: keep.y, z: keep.z }); last = 0; wake(); } catch (e) { fail(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (list.length) finish(); return; } if (!host) return; if (later) { later = false; if (host.isConnected && !gate.hidden && !want) try { measure(); intro(); } catch (e) { fail(); return; } } wake(); });

  window.OPS_SPACE = { supported, mount, finish, state: () => ({ on: !!(host && host.isConnected), intro: !!list.length, drawing: !!raf, still, step: Q.step, k: Q.k }) };
})();
