(() => {
const q = new URLSearchParams(location.search), V = q.get("v") || "a", B = q.get("b") || "main", CH = q.has("chat"), CARD = q.has("card"), PH = q.has("phone");
// o 퇴실(처리 전) p 퇴실 완료·정비 전 c 청소 중 i 인스펙 대기 r 입실 대기 n 입실 완료 s 투숙 v 공실 x 타 운영사 (앞 시안과 같은 가짜 장면)
const PLAN = { main: { "01": "s", "02": "p", "03": "s", "04": "s", "05": "r", "06": "c", "07": "s", "08": "s", "09": "o", "10": "s", "11": "x", "12": "s", "13": "x", "14": "n", "15": "s", "16": "x", "17": "i", "18": "s" },
  annex: { "01": "s", "02": "s", "03": "p", "04": "s", "05": "s", "06": "r", "07": "s", "08": "o", "09": "s", "10": "c", "11": "s", "12": "v", "13": "x", "14": "s", "15": "s", "16": "s", "17": "x", "18": "x", "19": "n", "20": "s", "21": "p", "22": "s", "23": "s", "24": "s" } }[B];
const F = B === "main" ? 7 : 12, BN = B === "main" ? "본관" : "신관", G = OPS.PlanGeo[BN];
const JOB = B === "main" ? { "04": "hot", "10": 1, "01": "need" } : { "04": "hot", "16": 1 };
if (q.has("am")) for (const k of (B === "main" ? ["01", "03", "05", "06", "08", "12", "15", "17"] : ["02", "05", "06", "10", "14", "19", "22", "24"])) PLAN[k] = "o";   // 아침 08시 장면(절반이 퇴실)
const kind = k => JOB[k] === "hot" ? "hot" : { o: "out", p: "out", c: "ing", i: "ing", r: "rdy", n: "stay", s: "stay", v: "vac", x: "oth" }[PLAN[k]];
// 면: 윗면(빛 받는 쪽 → 그늘) · 앞면 · 옆면 · 글자. 색은 긴급 · 퇴실에만 꽉 차고, 정비 중 · 입실 대기는 앞 모서리 한 줄
const C = { hot: ["#FF8078", "#FF5F55", "#B23A33", "#8E2A25", "#1C0503"], out: ["#A34742", "#8B3935", "#5C2421", "#481B19", "#FFECEA"], job: ["#8E9097", "#7D7F86", "#4E5056", "#3C3E43", "#08080A"], stay: ["#47484D", "#3B3C41", "#26272A", "#1C1D1F", "#E6E6E9"] };
C.ing = C.rdy = C.stay; C.vac = ["#29292C", "#242427", "#1A1A1C", "#151517", "#C4C5CA"];
const EDGE = { ing: "#E3AE52", rdy: "#55C98A" }, H = { hot: 58, out: 40, job: 40, vac: 9 };
if (q.has("line")) { C.out = C.stay; EDGE.out = "#F0726A"; H.out = 30; }   // 퇴실 = 회색 칸 + 붉은 한 줄(대안)
const look = k => { const t = kind(k); return t === "stay" && JOB[k] ? "job" : t; };
const ic = { cal: '<path d="M3 5h10v8H3zM3 7.5h10M5.5 3v3M10.5 3v3"/>', bed: '<path d="M2 12V5M2 9.5h12V12M14 9.5V8a1.5 1.5 0 0 0-1.5-1.5H6v3"/>', msg: '<path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/>', clk: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>', wr: '<path d="M10.5 2.8a3 3 0 0 0-3.3 4L3 11l2 2 4.200-4.200a3 3 0 0 0 4-3.300L11.300 7.300 9 7z"/>', out: '<path d="M7 3H3v10h4M7 8h6.500M11 5.500 13.500 8 11 10.500"/>', tgt: '<circle cx="8" cy="8" r="5.500"/><circle cx="8" cy="8" r="2"/>', grid: '<path d="M2.500 3h11v10h-11zM7 3v10M7 8h6.500"/>', box: '<path d="M2.500 3h11v3h-11zM3.500 6v7h9V6M6.500 8.500h3"/>', list: '<path d="M3 4.500h10M3 8h10M3 11.500h10"/>', send: '<path d="M3 8h9.500M9 4.500 12.500 8 9 11.500"/>', srch: '<circle cx="7" cy="7" r="4"/><path d="m10 10 3 3"/>', up: '<path d="m4 10 4-4 4 4"/>', x: '<path d="m10 4-4 4 4 4"/>', go: '<path d="m6 4 4 4-4 4"/>' };
const I = n => `<svg class="ic" viewBox="0 0 16 16">${ic[n]}</svg>`;

/* ---------- 모형 그리기 ---------- */
const OUT = B === "main" ? [[[273, 486], [383, 486], [383, 366], [491, 366], [491, 321], [655, 321], [655, 286], [802, 286], [802, 408], [828, 408], [828, 236], [1095, 236], [1095, 369], [1107, 369], [1107, 538], [1067, 538], [1067, 680], [273, 680]], [[28, 13], [182, 13], [182, 648], [28, 648]]] : [[[13, 8], [1459, 8], [1459, 399], [13, 399]]];
function plan(W, Hh, pad) {
  const A = V === "a", yaw = A ? (B === "main" ? -24 : -17) * Math.PI / 180 : 0, el = A ? 47 * Math.PI / 180 : 66 * Math.PI / 180, D = A ? 3400 : 1e6;
  const cx = G.w / 2, cy = G.h / 2, cY = Math.cos(yaw), sY = Math.sin(yaw), sE = Math.sin(el), cE = Math.cos(el);
  const raw = (x, y, z) => { const a = x - cx, b = y - cy, X = a * cY - b * sY, Y = a * sY + b * cY, d = D / (D - Y * cE - z * sE); return [X * d, (Y * sE - z * cE) * d, Y * cE + z * sE]; };
  const all = OUT.flat().flatMap(([x, y]) => [raw(x, y, -26), raw(x, y, 60)]), mm = i => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))], [x0, x1] = mm(0), [y0, y1] = mm(1);
  const bw = W - pad[1] - pad[3], bh = Hh - pad[0] - pad[2], S = Math.min(bw / (x1 - x0), bh / (y1 - y0)), ox = pad[3] + bw / 2 - S * (x0 + x1) / 2, oy = pad[0] + bh / 2 - S * (y0 + y1) / 2;
  const P = (x, y, z = 0) => { const p = raw(x, y, z); return [ox + p[0] * S, oy + p[1] * S]; }, dep = (x, y) => raw(x, y, 0)[2];
  const pg = (pts, a) => `<path d="M${pts.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L")}Z" ${a}/>`;
  const rx = (x, y, w, h, z) => [P(x, y, z), P(x + w, y, z), P(x + w, y + h, z), P(x, y + h, z)];
  const sideL = yaw < 0;   // 보이는 옆면: 동쪽 끝(yaw<0이면 오른쪽 위로 기울어 서쪽 면이 보임)
  const vis = nx => nx * sY > 1e-6;   // 바깥쪽 법선 x가 카메라를 보는가
  const box = (x, y, w, h, z0, z1, c, id, ex = "") => { let s = ""; for (const [n, X] of [[-1, x], [1, x + w]]) if (vis(n)) s += pg([P(X, y, z0), P(X, y + h, z0), P(X, y + h, z1), P(X, y, z1)], `fill="${c[3]}"`);
    s += pg([P(x, y + h, z0), P(x + w, y + h, z0), P(x + w, y + h, z1), P(x, y + h, z1)], `fill="${c[2]}"`); const t = rx(x, y, w, h, z1);
    return s + pg(t, `fill="url(#g-${id})" stroke="#fff" stroke-opacity=".10" stroke-width=".8" stroke-linejoin="round"`) + `<path d="M${t[3].join(" ")}L${t[2].join(" ")}" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>` + ex; };
  let s = `<defs>${Object.entries(C).map(([k, c]) => `<linearGradient id="g-${k}" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join("")}<filter id="bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${22 * Math.min(1, S * 1.4)}"/></filter><filter id="gl" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="16"/></filter><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D1D20"/><stop offset="1" stop-color="#161618"/></linearGradient><pattern id="ht" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="#3A3A3E" stroke-width="1"/></pattern></defs>`;
  // 바닥 그림자 → 판 → 낮은 바깥 턱(뒤) → 코어 · 방(먼 것부터) → 바깥 턱(앞)
  const cen = o => [o.reduce((a, p) => a + p[0], 0) / o.length, o.reduce((a, p) => a + p[1], 0) / o.length];
  const T = 9, WH = 17, back = [], front = []; let base = "";
  for (const o of OUT) { base += pg(o.map(([x, y]) => P(x, y + 34, -60)), `fill="#000" opacity=".75" filter="url(#bl)"`);
    const n = o.length, ed = o.map((p, i) => [p, o[(i + 1) % n]]);
    ed.forEach(([a, b]) => { const nx = Math.sign(b[1] - a[1]), ny = -Math.sign(b[0] - a[0]); if (ny > 0 || (nx && vis(nx))) base += pg([P(...a, -22), P(...b, -22), P(...b, 0), P(...a, 0)], `fill="${ny > 0 ? "#1E1E21" : "#151517"}"`); });
    base += pg(o.map(p => P(...p, 0)), `fill="url(#fl)"`);
    ed.forEach(([a, b]) => { const nx = Math.sign(b[1] - a[1]), ny = -Math.sign(b[0] - a[0]), x = Math.min(a[0], b[0]) - (nx > 0 ? T : 0), y = Math.min(a[1], b[1]) - (ny > 0 ? T : 0), w = Math.abs(a[0] - b[0]) || T, h = Math.abs(a[1] - b[1]) || T;
      (ny > 0 || (nx && vis(nx)) ? front : back).push([dep(x + w / 2, y + h / 2), box(x, y, w, h, 0, WH, ["#5A5B61", "#4D4E54", "#303136", "#232427"], "wall")]); }); }
  C.wall = 0; delete C.wall;
  s += base.replace(/$/, ""); s = s.replace("</defs>", `<linearGradient id="g-wall"><stop stop-color="#55565C"/><stop offset="1" stop-color="#47484D"/></linearGradient><linearGradient id="g-core"><stop stop-color="#1F1F22"/><stop offset="1" stop-color="#1A1A1D"/></linearGradient></defs>`);
  back.sort((a, b) => a[0] - b[0]).forEach(x => s += x[1]);
  const items = [], over = [], at = {}, g = 3;
  const txt = (x, y, z, str, size, fill, w = 600) => { const c = P(x, y, z), a = P(x + 10, y, z), b = P(x, y + 10, z), k = 1 / (10 * S), v = A ? 1.24 : 1.09; return `<text transform="matrix(${((a[0] - c[0]) * k).toFixed(3)} ${((a[1] - c[1]) * k).toFixed(3)} ${((b[0] - c[0]) * k * v).toFixed(3)} ${((b[1] - c[1]) * k * v).toFixed(3)} ${c[0].toFixed(1)} ${c[1].toFixed(1)})" text-anchor="middle" dy=".36em" font-size="${size}" font-weight="${w}" fill="${fill}" letter-spacing="-.01em">${str}</text>`; };
  G.features.filter(f => f.type === "core").forEach(f => { items.push([dep(f.x + f.w / 2, f.y + f.h / 2), box(f.x + g, f.y + g, f.w - 2 * g, f.h - 2 * g, 0, 6, ["", "", "#17171A", "#131315"], "core") + txt(f.x + f.w / 2, f.y + f.h / 2, 6, f.label.replace("·", " · "), 12, "#8A8B92", 400)]); });
  for (const k in G.rooms) { const r = G.rooms[k], t = look(k), no = F + k, mx = r.x + r.w / 2, my = r.y + r.h / 2, d = dep(mx, my);
    if (t === "oth") { items.push([d, pg(rx(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 1), `fill="none" stroke="#3E3E43" stroke-width="1" stroke-dasharray="3 4"`) + txt(mx, my, 1, no, 13, "#8C8D94", 400)]); continue; }
    const z = H[t] || 30, x = r.x + g, y = r.y + g, w = r.w - 2 * g, h = r.h - 2 * g, e = EDGE[t]; let ex = "";
    if (t === "hot") s += pg(rx(x - 6, y - 6, w + 12, h + 12, 0), `fill="#FF5A50" opacity=".55" filter="url(#gl)"`);
    if (e) { const a = P(x + 9, y + h - 9, z), b = P(x + w - 9, y + h - 9, z); ex = `<path d="M${a.join(" ")}L${b.join(" ")}" stroke="${e}" stroke-width="${A ? 4 : 5}" stroke-linecap="round"/>`; }
    if (JOB[k] === "need") ex += pg(rx(x + 3, y + 3, w - 6, h - 6, z), `fill="none" stroke="#E3AE52" stroke-width="2"`);
    items.push([d, box(x, y, w, h, 0, z, C[t], t, ex) + txt(mx, my, z, no, A ? 19 : 16, C[t][4], t === "vac" ? 500 : 600)]);
    at[k] = P(mx, my, z); at[k].top = P(mx, y, z); at[k].r = P(x + w, my, z); }
  items.sort((a, b) => a[0] - b[0]).forEach(x => s += x[1]); front.sort((a, b) => a[0] - b[0]).forEach(x => s += x[1]);
  // 떠 있는 핀: 긴급(이유까지) · 새 글이 온 방 · 업무 건수
  const pin = (k, h, w, body) => { const [x, y] = at[k].top; return `<path d="M${x} ${y + 12}V${y - h}" stroke="#fff" stroke-opacity=".7"/><circle cx="${x}" cy="${y + 12}" r="2.500" fill="#fff"/><g transform="translate(${x - w / 2} ${y - h - 26})">${body(w)}</g>`; };
  const hk = "04"; if (!CARD) s += pin(hk, A ? 26 : 16, B === "main" ? 158 : 128, w => `<rect width="${w}" height="28" rx="8" fill="#F1F1F2"/><rect x="10" y="10" width="8" height="8" rx="2" fill="#D0342C"/><text x="25" y="18.500" font-size="12.500" font-weight="600" fill="#141416">${B === "main" ? "에어컨 누수" : "히터 고장"}<tspan font-weight="400" fill="#55565C">  ${B === "main" ? "9분 · 글 2" : "6분 전"}</tspan></text>`);
  for (const k in JOB) if (k !== hk) { const r = G.rooms[k], z = H[look(k)] || 30, p = P(r.x + r.w - 14, r.y + 14, z); s += `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="#F1F1F2"/><text x="${p[0]}" y="${p[1] + 4}" text-anchor="middle" font-size="11.500" font-weight="700" fill="#141416">1</text>`; }
  if (B === "main" && PLAN["17"]) { const r = G.rooms["17"], p = P(r.x + r.w - 16, r.y + 16, 30); s += `<g transform="translate(${p[0] - 10} ${p[1] - 9})"><path d="M0 0h20v14h-11l-4 4v-4h-5z" fill="#E3AE52"/><path d="M5 5h10M5 8.500h6" stroke="#241700" stroke-width="1.400"/></g>`; }
  return { svg: `<svg class="plan" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}">${s}</svg>`, at };
}
/* 층 더미: 할 일 있는 층만 밝고 숫자, 급한 층은 빨강 */
function stack(sc = 1) {
  const fl = B === "main" ? [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] : [18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2], n = B === "main" ? { 7: [3, 1], 3: [1] } : { 12: [2, 1], 4: [1] }, st = 11;
  return `<svg width="${150 * sc}" height="${(fl.length * st + 24) * sc}" viewBox="0 0 150 ${fl.length * st + 24}">${fl.slice().reverse().map((f, j) => { const i = fl.length - 1 - j, y = i * st + 6, on = f === F, u = n[f]; const x = on ? 34 : 28, c = on ? "#F1F1F2" : u ? "#8E9097" : "#2B2B2F", sd = on ? "#A5A6AC" : u ? "#55575D" : "#1C1C1F";
    return `<path d="M${x} ${y + 9}l16-9h44l-16 9z" fill="${c}"/><path d="M${x} ${y + 9}h44v4h-44z" fill="${sd}"/><path d="M${x + 44} ${y + 9}l16-9v4l-16 9z" fill="${sd}" opacity=".7"/>${on || u || f === fl[0] || f === 2 ? `<text x="20" y="${y + 11}" text-anchor="end" font-size="11" fill="${on || u ? "#F1F1F2" : "#85868D"}" font-weight="${on ? 700 : 400}">${f}</text>` : ""}${u ? `<text x="${x + 68}" y="${y + 11}" font-size="11.500" fill="#F1F1F2" font-weight="600">${u[1] ? `<tspan fill="#FF6B62">■</tspan> ` : ""}${u[0]}</text>` : ""}`; }).join("")}</svg>`;
}
const LEG = [["#FF6B62", "긴급"], [q.has("line") ? "E#F0726A" : "#8B3935", "퇴실 · 정비 전"], ["E#E3AE52", "정비 중"], ["E#55C98A", "입실 대기"], ["#8E9097", "열린 업무"], ["N", "미확인"], ["D", "타 운영사"]];
const leg = LEG.map(([c, t]) => `<span><i style="${c[0] === "E" ? `background:#3B3C41;border-bottom:3px solid ${c.slice(1)}` : c === "N" ? "background:#3B3C41;border:1.5px solid #E3AE52" : c === "D" ? "border:1px dashed #6A6B72" : "background:" + c}"></i>${t}</span>`).join("");
const other = B === "main" ? "<b>신관 1204</b> 히터 고장 · 6분" : "<b>본관 704</b> 에어컨 누수 · 9분";
if (PH) { phone(); return; }
const SW = 1256 - (CH ? 336 : 0), SH = 788 - (CH ? 0 : 58);
const pl = plan(SW, SH, V === "a" ? [B === "main" ? 34 : 70, 34, B === "main" ? 44 : 110, B === "main" ? 90 : CH ? 34 : 118] : [B === "main" ? 84 : 110, B === "main" && !CH ? 90 : 34, B === "main" ? 52 : 236, B === "main" ? (CH ? 116 : 170) : 34]);
document.body.innerHTML = `<div class="app"><nav><div class="logo">UHC<small>OPERATION</small></div>
<h6>업무</h6><a class="on">${I("tgt")}커맨드 센터</a><a>${I("list")}처리 대기<i>1</i></a><a>${I("msg")}템플릿</a><h6>현황</h6><a>${I("grid")}운영판</a><h6>기록</h6><a>${I("box")}보관함</a><a>${I("list")}전체 메뉴</a><h6>찾기</h6><a>${I("srch")}무엇을 찾나요?</a>
<div class="who"><b>13:20</b><span>12/2 (수)<br>프론트 · 시험직원</span></div></nav>
<main><div class="kpi"><div><p>${I("out")}퇴실 처리</p><b>82<small>/96</small></b><a><em class="lt">기한 지남 · 남은 14실</em>›</a></div><div><p>${I("bed")}입실 준비</p><b>80<small>/117</small></b><a><em>하자 있는 입실 방 1</em>›</a></div><div><p>${I("msg")}재실 안내</p><b>109<small>/138</small></b><a><em class="lt">기한 지남 · 안 보낸 방 29</em>›</a></div><div><p>${I("clk")}20분 넘은 업무</p><b>0</b><a><em>다른 부서에서 온 것 1</em>›</a></div><div><p>${I("wr")}열린 하자</p><b>6</b><a><em>미확인 객실 4</em>›</a></div></div>
<div class="row">${CH ? `<aside class="chat"><header><span class="on">업무 대화</span><span>금일 입실 82</span><span>알림 91</span>${I("x")}</header><div class="msgs">
${[["프론트 · 시험프론트", "13:02", "<b>1201</b> 생수 2병 부탁해요", "키핑 불출 · 접수"], ["프론트 · 시험프론트", "13:08", "<b>709</b> 손님 레이트 문의, 14시까지 가능할까요"], ["프론트 · 시험직원", "13:11", "<b>704</b> 에어컨에서 물이 떨어져요", "시설 긴급 · 진행 중", 1], ["시설 · 시험시설", "13:14", "<b>704</b> 지금 올라갑니다"], ["키핑 · 시험하우스맨", "13:17", "<b>717</b> 뭔가 이상해요", 0, 0, 1]].map(m => `<div class="msg${m[4] ? " u" : ""}"><p><span>${m[0]}</span><span>${m[1]}</span></p><div>${m[2]}</div>${m[3] ? `<u>→ ${m[3]}</u>` : ""}${m[5] ? `<div class="q">확인 필요 <span>시설로</span><span>분실물로</span><span>그냥 대화</span></div>` : ""}</div>`).join("")}</div><div class="bt"><div class="inp">글 쓰기 · @이름으로 부르기${I("send")}</div><small>손님 연락처 · 카드 정보는 올리지 마세요.</small></div></aside>` : ""}
<section class="stage">${pl.svg}<div class="ttl"><h1><b>${BN}</b> ${F}층</h1><div class="bs"><span class="${B === "main" ? "on" : ""}">본관 4</span><span class="${B === "annex" ? "on" : ""}">신관 3</span></div></div><div class="else">${other} ›</div><div class="floors">${stack()}</div><div class="leg">${leg}</div>
${CARD ? `<div class="card" id="cd"><h3>704 <span>투숙 중 · 한여섯</span></h3><dl><dt>투숙</dt><dd>11/30 ~ 12/5 · 3일째</dd><dt>청소</dt><dd>재실 · 요청 14:00</dd></dl><div class="job"><b>긴급</b> 에어컨 누수 · 시설 진행 중<br>13:14 “지금 올라갑니다”</div><div class="go"><span>객실 창 열기</span><span>채팅에서 답하기</span></div></div>` : ""}</section></div>
${CH ? "" : `<div class="dock"><span class="op">${I("up")}업무 대화 <span class="n">새 글 3</span></span><span class="last"><em>확인 필요</em> &nbsp;<b>717</b> 뭔가 이상해요 · 시험하우스맨 13:17</span><span class="inp">바로 글 쓰기 · @이름${I("send")}</span></div>`}</main></div>`;
if (q.has("am")) { document.body.innerHTML = document.body.innerHTML.replace("13:20", "08:40").replace("82<small>", "3<small>").replace('<em class="lt">기한 지남 · 남은 14실', "<em>11:00까지 · 남은 93실").replace("80<small>", "19<small>").replace("109<small>", "12<small>").replace("안 보낸 방 29", "안 보낸 방 126").replaceAll("13:17", "08:37"); }
if (CARD) { const c = document.getElementById("cd"), p = pl.at["04"]; const l = p[0] - 390; c.style.left = l + "px"; c.style.top = p[1] - 190 + "px"; document.querySelector("svg.plan").insertAdjacentHTML("beforeend", `<path d="M${l + 240} ${p[1] - 60}H${p[0] - 60}L${p[0] - 24} ${p[1] - 14}" fill="none" stroke="#F1F1F2" stroke-width="1.2"/><circle cx="${p[0] - 24}" cy="${p[1] - 14}" r="3" fill="#F1F1F2"/>`); }

/* ---------- 휴대폰: 복도를 세로로(결정 262와 같은 순서), 같은 회색 덩어리 ---------- */
function phone() {
  const L = ["01", "02", "03", "04", "05", "06", "07"], R = ["14", "13", "12", "11", "10", "09", "08"], rh = 51, x0 = 18, w = 122, x1 = 176, y0 = 48;
  const cell = (k, x, y, w, h = rh - 8) => { const t = look(k), no = F + k; if (t === "oth") return `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h + 2}" rx="5" fill="none" stroke="#3E3E43" stroke-dasharray="3 4"/><text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="14" fill="#8C8D94">${no}</text>`;
    const z = t === "hot" ? 9 : t === "vac" ? 2 : 6, c = C[t]; return `${t === "hot" ? `<rect x="${x - 3}" y="${y}" width="${w + 6}" height="${h + 8}" rx="9" fill="#FF5A50" opacity=".5" filter="url(#gp)"/>` : ""}<rect x="${x}" y="${y + 6 - z + z}" width="${w}" height="${h}" rx="5" fill="${EDGE[t] || c[2]}"/><rect x="${x}" y="${y + 6 - z}" width="${w}" height="${h}" rx="5" fill="url(#p-${t})" stroke="#fff" stroke-opacity=".12"/>${JOB[k] === "need" ? `<rect x="${x + 2}" y="${y + 8 - z}" width="${w - 4}" height="${h - 4}" rx="4" fill="none" stroke="#E3AE52" stroke-width="2"/>` : ""}${k === "17" ? `<path transform="translate(${x + w - 20} ${y + 1})" d="M0 0h16v11h-9l-3 3v-3h-4z" fill="#E3AE52"/>` : ""}${t === "hot" ? `<text x="${x + w - 10}" y="${y + 11 - z + h / 2}" text-anchor="end" font-size="12" font-weight="600" fill="#1C0503">에어컨 누수</text>` : ""}<text x="${t === "hot" ? x + 27 : x + w / 2}" y="${y + 12 - z + h / 2}" text-anchor="middle" font-size="17" font-weight="600" fill="${c[4]}">${no}</text>${JOB[k] && JOB[k] !== "hot" ? `<circle cx="${x + w - 13}" cy="${y + 19 - z}" r="9" fill="#F1F1F2"/><text x="${x + w - 13}" y="${y + 23.500 - z}" text-anchor="middle" font-size="12" font-weight="700" fill="#141416">1</text>` : ""}`; };
  let s = `<defs><filter id="gp" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>${Object.entries(C).map(([k, c]) => `<linearGradient id="p-${k}" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join("")}</defs>`;
  const hA = 7 * rh + 16; s += `<rect x="${x0 - 8}" y="${y0 - 8}" width="296" height="${hA + 6}" rx="10" fill="#0A0A0B"/><rect x="${x0 - 8}" y="${y0 - 12}" width="296" height="${hA + 4}" rx="10" fill="#161618" stroke="#4D4E54" stroke-width="2"/><text x="${x0 - 6}" y="${y0 - 22}" font-size="12.500" fill="#A3A4AA">A동</text>`;
  L.forEach((k, i) => { s += cell(k, x0, y0 + i * rh, w); }); R.forEach((k, i) => { s += cell(k, x1 - 0, y0 + i * rh, w - 10 + 0); });
  s += `<text x="158" y="${y0 + 176}" font-size="11.500" fill="#85868D" text-anchor="middle" writing-mode="tb">복도</text>`;
  const yb = y0 + hA + 34; s += `<rect x="${x0 - 8}" y="${yb - 8}" width="296" height="64" rx="10" fill="#161618" stroke="#4D4E54" stroke-width="2"/><text x="${x0 - 6}" y="${yb - 16}" font-size="12.500" fill="#A3A4AA">B동</text>`;
  ["15", "16", "17", "18"].forEach((k, i) => { s += cell(k, x0 + i * 71, yb, 65); });
  document.body.innerHTML = `<div class="ph"><div class="hd"><h1><b>본관</b> 7층</h1><p><span class="on">본관 4</span><span>신관 3</span></p></div><div class="k3"><div class="lt">퇴실 처리<b>82<small>/96</small></b></div><div>입실 준비<b>80<small>/117</small></b></div><div class="lt">재실 안내<b>109<small>/138</small></b></div></div><div class="al">${other}${I("go")}</div><div class="body"><svg class="plan" width="390" height="560" viewBox="0 0 390 560">${s}<g transform="translate(316 ${y0 - 10})">${[16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map((f, i) => { const u = { 7: 3, 3: 1 }[f], on = f === 7; return `<rect x="22" y="${i * 26 + 2}" width="32" height="12" rx="3" fill="${on ? "#F1F1F2" : u ? "#8E9097" : "#2B2B2F"}"/><text x="16" y="${i * 26 + 13}" text-anchor="end" font-size="12" fill="${on || u ? "#F1F1F2" : "#85868D"}" font-weight="${on ? 700 : 400}">${f}</text>${u ? `<text x="38" y="${i * 26 + 12.500}" text-anchor="middle" font-size="11" font-weight="700" fill="#0A0A0B">${u}</text>` : ""}`; }).join("")}</g></svg></div><div class="dk"><p>${I("msg")}<b>새 글 3</b><em>확인 필요</em><span><b>717</b> 뭔가 이상해요 13:17</span></p><div class="inp">바로 글 쓰기 · @이름${I("send")}</div></div></div>`;
}
})();
