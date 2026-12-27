/* [web] 커맨드 센터 새 배치(정면 도면 + 입체) — 2026-12-24 대표 원문 "저 3 d 느낌만 구현되면 정면이 나음 …" · "메인에 살리는거 빠르게 진행하자"(Ops 11기 전달).
   켜고 끄는 값 = 아래 MODE 하나(PC · 휴대폰 따로): "off" 아무도 못 켬(지금 화면 그대로) · "owner" SYSTEM OWNER가 자기 기기에서 [새 배치]를 눌러 켬 · "all" 모두 처음부터 새 배치, [기존 배치] 단추로 바꿔 봄(2026-12-27 대표 지시 541). 문제가 생기면 이 줄만 "owner"로 되돌리면 전과 같다.
   그림만 맡는다: 칸의 글 · 상태 · 성함 규칙 · 누르면 여는 것은 js/app.js fpCell이 만든 단추 그대로(여기서는 단추 안에 면만 그려 넣음). 저장 · 권한 · DB 없음.
   좌표는 web/plan-seocho.js PlanGeo 그대로. 바깥벽 선(OUT)만 여기 있다. 도면이 없는 동은 null을 돌려주고 app.js가 지금 화면을 그린다. */
(function (G0) {
  const OPS = G0.OPS = G0.OPS || {};
  const MODE = { pc: "all", phone: "all" }, MIN_W = 1100, CELL = 36;   // CELL = 신관 가장 좁은 방의 가장 작은 폭(px, 본관은 46.6 그대로) — 창 1100px 「같이」에서도 신관 한 층이 한 화면에(대표 조건 "신관만 짤리는거 교정되면", 상태 글자는 두 줄로 접음). 더 좁아지면 줄이지 않고 옆으로 밀어 본다(처음 자리 = 급한 방, 안내 한 줄)
  const OUT = {
    "본관": [{ wing: "A동", p: [[273, 486], [383, 486], [383, 366], [491, 366], [491, 321], [655, 321], [655, 286], [802, 286], [802, 408], [828, 408], [828, 236], [1095, 236], [1095, 369], [1107, 369], [1107, 538], [1067, 538], [1067, 680], [273, 680]] }, { wing: "B동", p: [[28, 13], [182, 13], [182, 648], [28, 648]] }],
    "신관": [{ wing: "", p: [[13, 8], [1459, 8], [1459, 399], [13, 399]] }]
  };
  const OUT_ROOM = "line";   // 퇴실(정비 전) 방: "line" = 회색 방 + 붉은 한 줄(2026-12-24 결정 494 = 가) · "face" = 빨강 면(전 방식)
  // 높이 = 손이 갈수록 높게(긴급이 가장 높음). 색 뜻은 web/center-hero.css
  const LV = c => /\bother\b/.test(c) ? "oth" : /\bhot\b/.test(c) ? "hot" : OUT_ROOM === "face" && /\bs-out\b/.test(c) ? "out" : /\bjob\b/.test(c) ? "job" : /\bs-(vac|none|ooo)\b/.test(c) ? "vac" : "stay";
  const H = { hot: 104, job: 72, out: 60, stay: 46, vac: 14 };
  const n1 = v => v.toFixed(1), path = (pts, close) => "M" + pts.map(p => n1(p[0]) + " " + n1(p[1])).join("L") + (close === false ? "" : "Z");

  // 정면 + 약한 원근. 동마다 자기 가운데에서 본다(본관 B동이 기울지 않게)
  function proj(g, outs, W, Hh, pad, minW) {
    const low = Hh < 480; if (W < 900) pad = [pad[0], 10, pad[2], 10]; if (low) pad = [18, pad[1], 16, pad[3]];
    const el = 57 * Math.PI / 180, sE = Math.sin(el), cE = Math.cos(el), D = 2600, cy = g.h / 2, mid = o => { const X = o.p.map(q => q[0]); return (Math.min(...X) + Math.max(...X)) / 2; };
    const main = outs.find(o => o.wing !== "B동") || outs[0], side = outs.find(o => o.wing === "B동"), cxOf = x => side && x < 215 ? mid(side) : mid(main);
    const raw = (x, y, z) => { const c = cxOf(x), d = D / (D - (y - cy) * cE - z * sE); return [c + (x - c) * d, ((y - cy) * sE * ky - z * cE) * d]; };
    let ky = 1; const all = outs.flatMap(o => o.p).flatMap(([x, y]) => [raw(x, y, -30), raw(x, y, 60)]), X = all.map(p => p[0]), Y = all.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X); let y0 = Math.min(...Y), y1 = Math.max(...Y);
    const S = Math.max(Math.min((W - pad[1] - pad[3]) / (x1 - x0), (Hh - pad[0] - pad[2]) / (y1 - y0)), (side ? 46.6 : CELL) / minW);
    // 가로로 긴 동(신관)은 위아래가 많이 남는다 → 남는 만큼(최대 2.1배) 방을 앞뒤로 깊게 그려 글자 자리를 넓힌다. 가로 자리 · 순서는 그대로
    const free = (Hh - pad[0] - pad[2]) / (S * (y1 - y0)); if (free > 1.05) { ky = Math.min(2.1, free * .96); const Y2 = outs.flatMap(o => o.p).flatMap(([x, y]) => [raw(x, y, -30)[1], raw(x, y, 60)[1]]); y0 = Math.min(...Y2); y1 = Math.max(...Y2); }
    const w = Math.max(W, Math.ceil(S * (x1 - x0) + pad[1] + pad[3])), h = Math.max(Hh, Math.ceil(S * (y1 - y0) + pad[0] + pad[2]));
    const ox = pad[3] + (w - pad[1] - pad[3]) / 2 - S * (x0 + x1) / 2, oy = pad[0] + (h - pad[0] - pad[2]) / 2 - S * (y0 + y1) / 2;
    return { w, h, S, two: !!side, cxOf, P: (x, y, z) => { const p = raw(x, y, z || 0); return [ox + p[0] * S, oy + p[1] * S]; } };
  }
  function box(V, x, y, w, h, z0, z1) {   // 보이는 면만: 가운데를 보는 옆면 · 앞면 · 윗면
    const P = V.P, s = x + w / 2 < V.cxOf(x) ? x + w : x;
    return { side: [P(s, y, z0), P(s, y + h, z0), P(s, y + h, z1), P(s, y, z1)], front: [P(x, y + h, z0), P(x + w, y + h, z0), P(x + w, y + h, z1), P(x, y + h, z1)], top: [P(x, y, z1), P(x + w, y, z1), P(x + w, y + h, z1), P(x, y + h, z1)] };
  }
  const faces = (b, c) => `<path class="${c}s" d="${path(b.side)}"/><path class="${c}f" d="${path(b.front)}"/><path class="${c}t" d="${path(b.top)}"/><path class="hr-e" d="${path([b.top[3], b.top[2]], false)}"/>`;

  function base(V, g, outs, keys) {   // keys = 우리 방만(그림자)
      // 바뀌지 않는 그림: 바닥 · 벽 · 계단 · 방 그림자
    const T = 11, WH = 34, back = [], front = []; let s = "";
    outs.forEach((o, i) => {
      const ed = o.p.map((p, j) => [p, o.p[(j + 1) % o.p.length]]), nx = e => Math.sign(e[1][1] - e[0][1]), ny = e => -Math.sign(e[1][0] - e[0][0]);
      s += `<path class="hr-sh" d="${path(o.p.map(([x, y]) => V.P(x, y + 40, -60)))}" filter="url(#hrB2)"/>`;
      ed.filter(e => ny(e) > 0).forEach(e => { s += `<path class="hr-wf" d="${path([V.P(...e[0], -30), V.P(...e[1], -30), V.P(...e[1], 0), V.P(...e[0], 0)])}"/>`; });
      const fl = path(o.p.map(p => V.P(...p, 0)));
      s += `<path class="hr-fl" d="${fl}"/><clipPath id="hrC${i}"><path d="${fl}"/></clipPath><g clip-path="url(#hrC${i})"><g filter="url(#hrB1)">${ed.filter(e => ny(e) <= 0).map(([a, b]) => `<path class="hr-is" d="${path([V.P(a[0], a[1] + 8), V.P(b[0], b[1] + 8)], false)}" stroke-width="${n1(30 * V.S)}"/>`).join("")}${keys.map(k => g.rooms[k]).map(r => `<path class="hr-sh" d="${path([V.P(r.x + 2, r.y + 14), V.P(r.x + r.w - 2, r.y + 14), V.P(r.x + r.w - 2, r.y + r.h), V.P(r.x + 2, r.y + r.h)])}"/>`).join("")}</g></g>`;
      ed.forEach(e => { const [a, b] = e, x = Math.min(a[0], b[0]) - (nx(e) > 0 ? T : 0), y = Math.min(a[1], b[1]) - (ny(e) > 0 ? T : 0), w = Math.abs(a[0] - b[0]) || T, h = Math.abs(a[1] - b[1]) || T; (ny(e) > 0 ? front : back).push([y + h, faces(box(V, x, y, w, h, 0, WH), "hr-w")]); });
    });
    const cat = L => L.sort((a, b) => a[0] - b[0]).map(x => x[1]).join("");
    s += cat(back);
    (g.features || []).filter(f => f.type === "core" && outs.some(o => f.x >= Math.min(...o.p.map(p => p[0])) && f.x <= Math.max(...o.p.map(p => p[0])))).forEach(f => {
      const short = f.w < 125 && f.h < 100, c = V.P(f.x + f.w / 2, f.y + f.h * (short ? .16 : .5), 0);
      s += `<path class="hr-co" d="${path([V.P(f.x + 4, f.y + 4), V.P(f.x + f.w - 4, f.y + 4), V.P(f.x + f.w - 4, f.y + f.h - 8), V.P(f.x + 4, f.y + f.h - 8)])}"/><text x="${n1(c[0])}" y="${n1(c[1] + 4)}" text-anchor="middle">${f.label.replace("·", " · ")}</text>`; });
    return { back: s, front: cat(front) };
  }
  const DEFS = `<defs><linearGradient id="hrLt" x1="0" y1="0" x2=".55" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient><linearGradient id="hrFr" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient><filter id="hrB1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter><filter id="hrB2" x="-90%" y="-30%" width="280%" height="170%"><feGaussianBlur stdDeviation="20"/></filter></defs>`;

  // 칸 하나 = app.js가 준 단추(fpCell) + 안에 그린 면. 단추 상자가 옆방과 조금 겹쳐도 누르는 곳은 그린 면만(css pointer-events)
  function cell(V, r, html) {
    const cls = (html.match(/class="([^"]*)"/) || ["", ""])[1], lv = LV(cls), x = r.x + 4, y = r.y + 4, w = r.w - 8, h = r.h - 17;
    const z = lv === "oth" ? 0 : H[lv], b = box(V, x, y, w, h, 0, z), all = b.top.concat(b.front, b.side), X = all.map(p => p[0]), Y = all.map(p => p[1]), l = Math.min(...X), t = Math.min(...Y), W = Math.max(...X) - l, Hh = Math.max(...Y) - t;
    const mv = o => { const q = {}; for (const k in o) q[k] = o[k].map(p => [p[0] - l, p[1] - t]); return q; }, m = mv(b), c = V.P(x + w / 2, y + h / 2, z), tw = m.top[1][0] - m.top[0][0], th = m.top[3][1] - m.top[0][1];
    const lo = !V.two && th < 46, lb = !V.two && th < 60, mb = th < 60 ? 4 : 8, mark = [V.P(x + 8, y + h - mb, z), V.P(x + w - 8, y + h - mb, z)].map(p => [p[0] - l, p[1] - t]), ed = tw < 66 ? 1 : 4, inn = [V.P(x + ed, y + ed, z), V.P(x + w - ed, y + ed, z), V.P(x + w - ed, y + h - ed, z), V.P(x + ed, y + h - ed, z)].map(p => [p[0] - l, p[1] - t]);
    const svg = `<svg class="hrs" viewBox="0 0 ${n1(W)} ${n1(Hh)}" width="${n1(W)}" height="${n1(Hh)}" aria-hidden="true">${lv === "oth" ? `<path class="hr-o" d="${path(m.top)}"/>` : `<path class="hr-s" d="${path(m.side)}"/><path class="hr-f" d="${path(m.front)}"/><path d="${path(m.front)}" fill="url(#hrFr)"/><path class="hr-t" d="${path(m.top)}"/><path d="${path(m.top)}" fill="url(#hrLt)"/><path class="hr-e" d="${path([m.top[3], m.top[2]], false)}"/><path class="hr-m" d="${path(mark, false)}"/><path class="hr-n" d="${path(inn)}"/>`}</svg>`;
    let bdg = "", ppb = ""; const body = html.replace(/<b class="ccbdg[^>]*>.*?<\/b>/, s => { bdg = s; return ""; }).replace(/<span class="ppb"[^>]*>[\s\S]*?<\/span>/, s => { const X = m.front.map(p => p[0]), Y = m.front.map(p => p[1]); ppb = (tw < 72 ? s.replace(/<i>[\s\S]*?<\/i>/, "") : s).trim().replace("<span ", `<span style="right:auto;bottom:auto;transform:translate(-50%,-100%);left:${n1((Math.min(...X) + Math.max(...X)) / 2)}px;top:${n1(Math.max(...Y) - 1)}px" `); return ""; });   // PAPA 표시(545)는 앞면 아래. 좁은 방은 「P」만(시각은 객실 창 · PAPA 탭)
    // 상태 글자는 자르지 않는다: 칸 크기에 맞는 첫 방법을 고른다 — 한 줄 → 띄어쓰기에서 두 줄 → 호수를 줄이고 두 줄 → 한 줄로 줄임(최소 10px). 폭은 한글 .9 · 그 밖 .55로 어림
    const wd = t => [...t].reduce((a, c) => a + (/[가-힣]/.test(c) ? .9 : c === " " ? .25 : .55), 0), N = tw < 38 ? 12 : tw < 42 ? 12.5 : lo ? 13 : tw < 50 ? 13.5 : tw < 66 ? 15 : 17, n2 = Math.min(N, 14), big = f => Math.min(12, (tw - 5) / f), ok = (n, f, k) => f >= 10 && n * 1.1 + f * (lb ? 1.08 : 1.15) * k <= th - (lb && k > 1 ? 4 : 1);
    const pick = st => { const ws = st.split(" "), one = Math.max(1, wd(st)), two = Math.max(1, ws.length > 1 ? Math.min(...ws.slice(1).map((_, i) => Math.max(wd(ws.slice(0, i + 1).join(" ")), wd(ws.slice(i + 1).join(" "))))) : one);
      const q = [[N, big(one), 1, 11.95], [N, big(two), 2, 11.95], [N, big(one), 1, 11], [N, big(two), 2, 10.5], [n2, big(two), 2, 10.5], [n2, Math.min(big(two), 10.5), 2, 10], [n2, big(one), 1, 10]].find(([n, f, k, m]) => f >= m && ok(n, f, k)); return q && q.concat(one); };
    // 그래도 안 들어가는 낮은 칸(신관 16~18호 · 좁은 창)만: "입실 · 정비 전" → "정비 전"(할 일이 남은 뒤쪽 말). 전체 글은 카드 · 읽어 주는 글에 그대로
    const st = ((html.match(/<span class="fpw2">([^<]*)/) || ["", ""])[1]).trim(), tail = st.split(" · ").pop(), full = pick(st), use = full || (tail !== st && pick(tail)) || [Math.min(13, N), 10, ok(13, 10, 2) ? 2 : 1, 0, wd(st)], short = !full && tail !== st;
    const [fn, fs, lines, , one] = use, tight = lines === 1 && one * fs > tw - 5;   // tight = 아주 짧은 방의 긴 글자: 글자 사이를 조금 좁힘
    const Lh = fn * 1.1 + fs * (lb ? 1.08 : 1.15) * lines, up = lb ? Math.max(0, Math.min((th - Lh) / 2 - 2, (Lh - th) / 2 + 7)) : 0;   // 낮은 칸(창 높이가 낮을 때 16 · 17 · 18호): 상태 글자가 아래 색 줄과 겹치지 않게 그만큼 위로
    if (bdg) {   // 업무 수: 오른쪽 위. 호수와 옆으로 겹치는 폭이면(숫자가 넓은 글꼴에서 가렸음 — 숫자 한 자 .7로 어림) 호수 위로 올린다
      const top = m.top[1][1], bx = m.top[1][0] - (lb ? 0 : tw < 90 ? 6 : 11), by = top + (lb ? -10 : tw < 66 ? -5 : tw < 90 ? 1 : 12), no = (html.match(/<span class="fpn">([^<]*)/) || ["", ""])[1].trim().length;
      const hit = bx - 17 < c[0] - l + no * .35 * fn; bdg = bdg.replace("<b ", `<b style="left:${n1(bx)}px;top:${n1(hit ? Math.max(top - 12, Math.min(by, c[1] - t - up - Lh / 2 - 12)) : by)}px" `); }
    return body.replace(/^<(\w+) ([^>]*)>([\s\S]*)<\/\1>$/, (_, tag, at, inner) => `<${tag} ${at.replace(/class="/, `data-hk="1" class="hr v-${lv} l${lines}${tw < 66 ? " nar" : ""}${tight ? " tight" : ""}${lb ? " lo" : ""} `).replace(/style="[^"]*"/, `style="left:${n1(l)}px;top:${n1(t)}px;width:${n1(W)}px;height:${n1(Hh)}px"`)}>${svg}<span class="hrl" style="left:${n1(c[0] - l)}px;top:${n1(c[1] - t - up)}px;width:${n1(tw - 1)}px;--fs:${n1(fs)}px;--fn:${n1(fn)}px">${short ? inner.replace(st, tail) : tight ? inner.replace(" · ", "·") : inner}</span>${bdg}${ppb}</${tag}>`);
  }

  // 방에 마우스를 올리거나 키보드로 고르면 뜨는 작은 카드(결정 493 = 가: 성함은 칸이 아니라 여기). 내용은 app.js가 준다(볼 사람 규칙 그대로)
  function tip(el) {
    if (el._tip) return; const c = document.createElement("div"); c.className = "hrtip"; c.hidden = true; c.setAttribute("role", "tooltip"); el.append(c); el._tip = c; let now = null;
    const hide = () => { c.hidden = true; now = null; }, show = b => { const h = el._D && el._D.card(b.dataset.hk); if (!h) return hide(); now = b; c.innerHTML = h; c.hidden = false;
      const s = el.getBoundingClientRect(), t = b.querySelector(".hr-t").getBoundingClientRect(), w = c.offsetWidth, hh = c.offsetHeight, up = t.top - s.top - hh - 8, x = Math.max(0, Math.min(t.left + t.width / 2 - s.left - w / 2, s.width - w));
      c.style.left = Math.round(x) + "px"; c.style.top = Math.round(t.top - hh - 8 > 0 ? up : b.getBoundingClientRect().bottom - s.top + 8) + "px"; };
    const at = e => e.target.closest && e.target.closest("button.hr");
    el.addEventListener("pointerover", e => { if (e.pointerType === "touch") return; const b = at(e); if (b !== now) b ? show(b) : hide(); });
    el.addEventListener("pointerleave", hide); el.addEventListener("focusin", e => { const b = at(e); if (b && b.matches(":focus-visible")) show(b); }); el.addEventListener("focusout", hide);
    el.addEventListener("keydown", e => { if (e.key === "Escape" && !c.hidden) { e.stopPropagation(); hide(); } }); el.children[1].addEventListener("scroll", hide, { passive: true });
    el._re = () => { if (!now) return; const k = now.dataset.hk, b = el.querySelector(`button[data-hk="${k}"]`); b ? show(b) : hide(); };
  }

  // ---------- 휴대폰(HANDOFF ③) ----------
  //   복도를 세로로 돌린 두 줄(결정 262) + 오른쪽 층 단추. 자리는 PlanGrid 그대로(D.wg = 이 층의 건물 묶음). 누르면 app.js 아래 카드(fpSheet)에 성함(493).
  //   칸 높이는 글에 맞춰 늘어난다(긴 상태도 자르지 않음). 높이 차이(입체)는 css 그림자라 누르는 칸은 늘 윗면 전체(44px 이상)
  function phCell(k, html, pos) {
    const at = n => (html.match(new RegExp("^<\\w+ [^>]*?\\b" + n + '="([^"]*)"')) || ["", ""])[1], cls = at("class"), lv = LV(cls), g = c => (html.match(new RegExp('<(\\w+) class="' + c + '[^>]*>[\\s\\S]*?</\\1>')) || [""])[0], no = g("fpn");
    if (lv === "oth") return `<div class="hp v-oth" data-hk="${k}" style="${pos}" aria-hidden="true">${no}</div>`;
    const keep = cls.split(" ").filter(c => /^(s-\w+|need|mine|chg)$/.test(c)).join(" ");
    return `<button type="button" class="hp v-${lv} ${keep}" data-hk="${k}" style="${pos}" data-fps="${at("data-room")}" aria-haspopup="dialog" aria-label="${at("aria-label")}">${no}${g("fpw2")}${g("ccbdg")}${g("ppb")}</button>`;
  }
  function phWing(w, cell) {
    const T = Object.entries(w.rooms), at = (c, r, n, h) => `grid-row:${c}/span ${n || 1};grid-column:${r}/span ${h || 1}`, cap = w.name ? `<p class="hpcap">${w.name}</p>` : "";
    if (w.cols === 1) {   // 세로로 선 작은 동(본관 B동): 계단 앞 · 뒤로 두 칸씩
      const L = T.sort((a, b) => a[1][1] - b[1][1]), cr = ((w.core || [])[0] || [])[1] || 99, core = (w.core || []).map(c => `<div class="hpco" style="grid-column:1/-1">${c[4]}</div>`).join("");
      return `${cap}<div class="hpwall"><div class="hpg two">${L.filter(x => x[1][1] < cr).map(x => cell(x[0], "")).join("")}${core}${L.filter(x => x[1][1] > cr).map(x => cell(x[0], "")).join("")}</div></div>`;
    }
    const half = T.some(x => (x[1][2] || 1) > 1);   // 반 칸 단위로 적은 동(신관)
    return `${cap}<div class="hpwall"><div class="hpg" style="grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr);grid-template-rows:repeat(${w.cols},minmax(${half ? 28 : 58}px,auto))">${T.map(([k, [c, r, n]]) => cell(k, at(c, r, n))).join("")}${(w.core || []).map(([c, r, n, h, t]) => `<div class="hpco" style="${at(c, r, n, h)}">${t}</div>`).join("")}${w.cor ? `<div class="hpcor" style="${at(w.cor[0], w.cor[1], w.cor[2])}"><span>복도</span></div>` : ""}</div></div>`;
  }
  function phone(view, D) {
    if (!D.wg.length || !D.keys.length) return false;
    const one = view.firstElementChild; if (!(one && one.classList.contains("ph") && view.children.length === 1)) view.innerHTML = `<section class="hero ph cc" aria-label="건물 배치도"><div class="hrhead"></div><div class="hpb"><div class="hpp"></div><div class="hpf"></div></div><div class="hrfoot"></div><div class="hrline"></div></section>`;
    const el = view.firstElementChild, pl = el.querySelector(".hpp"), put = (q, v) => { const e = el.querySelector(q); if (e._h !== v) e.innerHTML = e._h = v; };
    el._D = D; put(".hrhead", D.head); put(".hpf", D.floors); put(".hrfoot", D.foot); if (D.line) D.line(el.querySelector(".hrline"));
    const key = [D.bn, D.f, D.keys.join(), D.lang].join("|"); el._n = 0;
    if (el._key !== key) { el._sig = {}; const cell = (k, pos) => { const h = el._sig[k] = D.cell(k); el._n++; return phCell(k, h, pos); }; pl.innerHTML = D.wg.map(w => phWing(w, cell)).join(""); el._key = key; return true; }
    D.keys.forEach(k => { const h = D.cell(k); if (el._sig[k] === h) return; el._sig[k] = h; el._n++; const o = pl.querySelector(`[data-hk="${k}"]`); if (!o) return;
      const foc = o === document.activeElement, w = document.createElement("div"); w.innerHTML = phCell(k, h, o.getAttribute("style") || ""); const n = w.firstElementChild; o.replaceWith(n); if (foc) n.focus({ preventScroll: true }); });
    return true;
  }

  // 옆으로 밀 수 있다는 안내: 실제로 넘칠 때만, 한 번 밀면 사라짐
  function more(el, scr) {
    let m = el._more; if (!m) { m = el._more = document.createElement("p"); m.className = "hrmore"; el.append(m); scr.addEventListener("scroll", () => { if (Date.now() - el._mt > 400) m.hidden = true; }, { passive: true }); }
    el._mt = Date.now(); m.hidden = scr.scrollWidth <= scr.clientWidth + 4; m.textContent = "← 옆으로 밀면 나머지 방 →"; m.style.top = scr.offsetTop + 4 + "px";
  }

  // D = { bn, f, wings:[이름], lang, head(HTML), foot(HTML), cell(k) → 단추 HTML, card(k) → 올리면 뜨는 카드 HTML }. 바뀐 칸만 갈아 끼운다(층 · 창 크기 · 언어가 바뀔 때만 전체)
  function paint(view, D) {
    if (D.phone) return phone(view, D);
    const g = OPS.PlanGeo && OPS.PlanGeo[D.bn], outs = (OUT[D.bn] || []).filter(o => !o.wing || D.wings.includes(o.wing)); if (!g || !outs.length || !D.keys.length) return false;
    const had = view.firstElementChild && view.firstElementChild.classList.contains("hero") && !view.firstElementChild.classList.contains("ph") && view.children.length === 1 ? view.firstElementChild : null;
    if (!had) view.innerHTML = `<section class="hero fpw cc" aria-label="건물 배치도"><div class="hrhead"></div><div class="hrscr"></div><div class="hrfoot"></div><div class="hrline"></div></section>`;
    const el = view.firstElementChild, hd = el.children[0], scr = el.children[1], ft = el.children[2]; el._D = D; tip(el);
    if (el._head !== D.head) { hd.innerHTML = el._head = D.head; }
    if (el._foot !== D.foot) { ft.innerHTML = el._foot = D.foot; }
    if (D.line) D.line(el.children[3]);   // 채팅 한 줄(web/chat.js)
    const room = Math.max(outs.length > 1 ? 400 : 260, Math.round(innerHeight - (scr.getBoundingClientRect().top + scrollY) - ft.offsetHeight - el.children[3].offsetHeight - 14)), W = Math.max(320, scr.clientWidth), key = [D.bn, D.f, D.keys.join(), D.ours.join(), D.lang, W, room].join("|");
    const keys = D.keys.slice().sort((a, b) => { const p = g.rooms[a], q = g.rooms[b], c = k => Math.abs(k.x + k.w / 2 - g.w / 2) / 1e4; return p.y + p.h - c(p) - (q.y + q.h - c(q)); });   // 뒤 → 앞
    if (el._key !== key) {
      const V = el._V = proj(g, outs, W, room, [34, 26, 20, 26], Math.min(...keys.map(k => g.rooms[k].w))), B = base(V, g, outs, D.ours), at = `viewBox="0 0 ${V.w} ${V.h}" width="${V.w}" height="${V.h}" aria-hidden="true"`;
      const same = el._bf === D.bn + D.f, sx = scr.scrollLeft;
      scr.style.height = room + "px"; el._sig = {}; el._key = key; el._bf = D.bn + D.f;
      scr.innerHTML = `<div class="hrst" style="width:${V.w}px;height:${V.h}px"><svg class="hrbg" ${at}>${DEFS}${B.back}</svg>${keys.map(k => { const h = D.cell(k); el._sig[k] = h; return cell(V, g.rooms[k], h).replace('data-hk="1"', `data-hk="${k}"`); }).join("")}<svg class="hrfg" ${at}>${B.front}</svg></div>`;
      if (same) scr.scrollLeft = sx; else {   // 한 화면에 안 들어오는 좁은 창: 처음 자리 = 가장 급한 방(긴급 → 열린 업무 → 정비 전)
        const c = q => el._sig[q].match(/class="([^"]*)"/)[1], rk = q => /\bhot\b/.test(c(q)) ? 3 : /\bjob\b/.test(c(q)) ? 2 : /\bs-out\b/.test(c(q)) ? 1 : 0, top = D.ours.slice().sort((a, b) => rk(b) - rk(a) || g.rooms[a].x - g.rooms[b].x)[0], q = top && g.rooms[top];
        scr.scrollLeft = q && rk(top) ? Math.max(0, V.P(q.x + q.w / 2, q.y, 0)[0] - W / 2) : 0; }
      more(el, scr); el._n = keys.length; el._re(); return true;
    }
    el._n = 0;
    keys.forEach(k => { const h = D.cell(k); if (el._sig[k] === h) return; el._sig[k] = h; el._n++;
      const o = scr.querySelector(`[data-hk="${k}"]`); if (!o) return; const foc = o === document.activeElement, w = document.createElement("div");
      w.innerHTML = cell(el._V, g.rooms[k], h).replace('data-hk="1"', `data-hk="${k}"`); const n = w.firstElementChild; o.replaceWith(n); if (foc) n.focus({ preventScroll: true }); });
    el._re();
    return true;
  }
  // PC 「현황판 크게」: "all" = 모든 층을 높은 층부터 쭉(기존 판을 그대로 씀, 566) · "one" = 「같이」와 같은 한 층. 휴대폰은 늘 새 배치
  OPS.Hero = { MODE, MAP: "all", OUT_ROOM, MIN_W, paint };
})(typeof window !== "undefined" ? window : globalThis);
