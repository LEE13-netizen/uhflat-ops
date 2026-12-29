/* [web] 2026-12-28 「객실 구조」(운영판 세 번째 보기) — 판매 타입별 호수 목록 → 호수를 누르면 그 방 하나만 실제 도면 치수로 크게. 같은 타입이라도 다른 침대 · 가구 방향을 호수마다 저장한다.
   그림은 web/plan-real.js(방을 처음 열 때만 받음), 자료는 DB 모음 roomPlan(DB 규칙 0112):
     on             = 자료가 있다는 작은 표식 { v, at, n } — 이것만 먼저 읽어 메뉴를 보일지 정한다
     main           = 도면 자료(타입 · 라인 배치 · 판매 타입별 침대). 도면이라 공개 저장소에 넣지 않는다. 올리는 사람 = SYSTEM OWNER
     main-101 …     = 그 호수의 배치 { type, code, beds, m, at, by }. 고치는 사람 = SYSTEM OWNER · 키핑 부서장(린넨 기준표와 같은 사람), 보는 사람 = 같은 지점 직원 모두
   보이는 타입 이름은 예약표 글자에서만 만든다(2026-12-29 대표 지시 607, nameOf 한 곳) — 도면 자료의 이름 · 코드(sale.codes)는 침대 구성을 찾는 열쇠로만 쓰고 화면에 내지 않는다. 도면의 구조 글자(A · C 구조 같은 분양 이름)도 보이지 않는다(같은 날 대표 지시).
   판매 타입은 여기 적지 않고 객실 기준(property main)의 타입 이름에서 읽는다(원칙 4 — 한 곳 관리). 손님 정보 · 객실 상태 · 타 운영사 표시는 다루지 않는다.
   앱이 다시 그려도(1분 시계 · 다른 직원의 저장) 보던 방 · 고치던 가구가 남게, 자기 칸(.rphost) 안만 스스로 그린다. 화면을 떠나면 그래픽 메모리를 비운다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {}, $ = i => document.getElementById(i), COL = () => OPS.COL.roomPlan;
  const S = { on: null, asked: false, data: null, rows: new Map(), load: "", at: 0, b: "", no: "", last: {}, ed: { on: false }, saving: false, say: "", view: "axo" };
  let ctx = null, host = null, v = null, opening = null, sayT = 0, gone = false;   // gone = 그래픽이 멈춤 → 다음에 방을 열 때 새로 만든다
  try { if (localStorage.getItem("opsFrameUi:rpview") === "iso") S.view = "iso"; } catch (e) {}
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const I = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const small = () => innerWidth <= 720;
  const day = t => { const d = new Date(t); return isNaN(d) ? "" : d.getFullYear() + "." + (d.getMonth() + 1) + "." + d.getDate(); };

  /* ---------- 자료 ---------- */
  const dataOk = d => !!(d && d.types && d.wings && d.sale && Object.values(d.wings).every(w => w && w.rooms && Array.isArray(w.fl) && Object.values(w.rooms).every(r => d.types[r[0]])));
  const rowOk = (d, r) => !!(r && Array.isArray(r.beds) && Array.isArray(r.m) && r.beds.every(b => Array.isArray(b) && d.sale.kinds[b[0]] && isFinite(b[1]) && isFinite(b[2]) && "NESW".includes(b[3])) && r.m.every(a => Array.isArray(a) && [1, 2, 3, 4].every(i => isFinite(a[i]))));
  // 메뉴를 보일지: 표식 문서 하나만 한 번 읽는다(없으면 SYSTEM OWNER에게만 보임 — 올리는 화면)
  function probe(done) { if (S.asked || !OPS.Store || !OPS.Store.backend) return; S.asked = true; Promise.resolve(OPS.Store.get(COL(), "on")).then(x => { const was = S.on; S.on = !!x; if (S.on !== was) done && done(); }, () => { S.asked = false; }); }
  async function load(force) {
    if (S.load === "busy" || (S.data && !force && Date.now() - S.at < 60e3)) return; S.load = "busy"; if (!S.data) paint();
    try { const L = await OPS.Store.all(COL()), d = L.find(x => x.id === "main"), data = d && d.plan; S.at = Date.now();
      if (!dataOk(data)) { S.load = data ? "bad" : "none"; S.data = null; paint(); return; }
      const first = !S.data; S.data = data; S.on = true; S.rows = new Map(L.filter(x => /^(main|annex)-\d{3,4}$/.test(x.id) && rowOk(data, x)).map(x => [x.id, x])); S.load = "";
      if (first || !S.no) paint(); else { count(); if (v && !S.ed.on) v.redraw(); } }
    catch (e) { S.load = S.data ? "" : "err"; if (!S.data) paint(); }
  }
  const P = () => OPS.PlanReal, key = r => r.b + "-" + r.no;
  // 우리 객실: 객실 기준의 타입 이름을 판매 타입 코드로. 숨긴 행(창고 등) · 모르는 타입은 목록에서 뺀다
  const codeOf = r => { const s = S.data && S.data.sale[r.building], n = r.sheetType || r.type; if (!s || !n) return null; if (s.only[r.no]) return s.only[r.no]; const h = s.ops.find(o => String(n).includes(o[0])); return h ? h[1] : null; };
  // 예약표 타입 글 → 보이는 이름. 본관 "9A type. 이름 (2인실) [건물] Sample Suite" → "9A type · Sample Suite", 신관 "[건물] Sample Suite 2인" → "Sample Suite". 번역 · 새 이름 없음, 모르는 꼴은 글 그대로 한 줄
  function nameOf(raw) {
    const t = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim(), m = /^(.*?)\[[^\]]*\]\s*(.+)$/.exec(t); if (!m) return { n: t, k: "" };
    const k = /^(\d*[A-Z](?:-\d+)?)\s*type\b/i.exec(m[1].trim()), e = m[2].replace(/\s*\(?\d+\s*인실?\)?$/, "").trim(), bf = /\([^)]*barrier[^)]*\)/i.exec(t);
    if ((m[1].trim() && !k) || !/^[A-Z0-9]/i.test(e) || /[가-힣]/.test(e)) return { n: t, k: "" };
    return { n: (k ? k[1] + " type · " : "") + e + (bf && !/barrier/i.test(e) ? " " + bf[0] : ""), k: k ? k[1].toUpperCase() : "", bf: !!bf };
  }
  const nameAt = (b, no) => { const r = ctx.rooms().find(x => x.building === b && String(x.no) === no && !x.hid); return r ? nameOf(r.sheetType || r.type).n : ""; };
  const wingOf = (b, no) => Object.keys(S.data.wings).find(w => { const W = S.data.wings[w], f = +no.slice(0, -2); return W.b === b && W.rooms[no.slice(-2)] && f >= W.fl[0] && f <= W.fl[1]; });
  const blds = () => [...new Set(Object.values(S.data.wings).map(w => w.b))];
  function rooms(b) { const C = Object.keys(S.data.sale[b].codes), L = ctx.rooms().filter(r => r.building === b && !r.hid && wingOf(b, String(r.no))).map(r => ({ id: key(r), b: r.b, no: String(r.no), code: codeOf(r), t: nameOf(r.sheetType || r.type) })).filter(r => r.code), first = {};
    L.forEach(r => { r.name = r.t.n; r.ci = C.indexOf(r.code); first[r.name] = Math.min(first[r.name] == null ? 1e9 : first[r.name], r.ci); });
    // 순서 = 시트의 타입 글자(1A → 1B → 1B-1 …, Barrier Free는 맨 뒤). 글자가 없는 건물은 도면 자료의 순서
    const abc = L.some(r => r.t.k); return L.sort((x, y) => (abc ? !!x.t.bf - !!y.t.bf : 0) || (x.t.k < y.t.k ? -1 : x.t.k > y.t.k ? 1 : 0) || first[x.name] - first[y.name] || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0) || x.ci - y.ci || x.no - y.no); }
  const lost = b => ctx.rooms().filter(r => r.building === b && !r.hid && (!codeOf(r) || !wingOf(b, String(r.no)))).length;
  const typeOf = (b, no) => { const r = ctx.rooms().find(x => x.building === b && String(x.no) === no && !x.hid); return r ? codeOf(r) : null; };
  const over = (b, no) => { const r = ctx.rooms().find(x => x.building === b && String(x.no) === no); return (r && S.rows.get(key(r))) || null; };
  const bedsTxt = (b, c) => Object.entries(S.data.sale[b].codes[c][1]).map(([k, n]) => S.data.sale.kinds[k] + " " + n).join(" + ");

  /* ---------- 그리기 ---------- */
  function say(t, ms = 3500) { const e = host && host.querySelector(".rpsay"); if (!e) return; e.textContent = t; e.hidden = !t; clearTimeout(sayT); if (t && ms) sayT = setTimeout(() => { e.hidden = true; }, ms); }
  const lock = () => { if (S.ed.on && S.ed.dirty) { say("고치는 중입니다. 저장하거나 취소한 뒤 옮겨 주세요."); return true; } return false; };
  function paint() {
    if (!host || !ctx) return;
    if (!S.data) { kill(); const own = ctx.owner();
      host.innerHTML = `<section class="card rpempty">${S.load === "err" ? `<h2>객실 구조를 불러오지 못했습니다</h2><p>인터넷 연결을 확인한 뒤 다시 눌러 주세요.</p><button type="button" class="btn" data-rp="again">다시 불러오기</button>`
        : S.load === "none" || S.load === "bad" ? `<h2>${S.load === "bad" ? "도면 자료의 모양이 맞지 않습니다" : "아직 도면 자료가 없습니다"}</h2>${own ? `<p>도면 자료 파일(plan-real.json)을 올리면 모든 직원에게 「객실 구조」가 보입니다. 도면이라 저장소가 아니라 이 지점 DB에만 저장합니다.</p><label class="btn main rpup">자료 올리기<input type="file" id="rpFile" accept="application/json,.json"></label>` : `<p>SYSTEM OWNER가 자료를 올리면 여기에 보입니다.</p>`}`
        : `<p>불러오는 중</p>`}<p class="rpsay" role="status" hidden></p></section>`; return; }
    if (!blds().includes(S.b)) { const w = ctx.bld(); S.b = blds().includes(w) ? w : blds()[0]; }
    if (S.no && !rooms(S.b).some(r => r.no === S.no)) S.no = "";
    if (!host.querySelector(".rpwrap")) { kill(); host.innerHTML = `<div class="rpwrap">
      <div class="rphd"><button type="button" class="rpic rpr" data-rp="back" aria-label="호수 목록으로">${I('<path d="M15 5l-7 7 7 7"/>')}</button><h2 id="rpT"></h2>
        <div class="rpbar"><div class="chips rpl" id="rpB" role="group" aria-label="건물"></div>
        <form id="rpFind" role="search"><input id="rpQ" type="text" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="호수 찾기" aria-label="호수 찾기"><button type="submit" class="rpic" aria-label="찾기">${I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>')}</button></form>
        <div class="viewsw rpr" id="rpV" role="group" aria-label="보는 방식"><button type="button" data-rpview="axo" title="평면을 그대로 두고 높이만 세움 — 가구 배치가 가장 잘 보임" data-noi18n>Axonometric</button><button type="button" data-rpview="iso" title="세 방향을 같은 각도로 봄" data-noi18n>Isometric</button></div>
        <div class="rptool rpr" role="group" aria-label="화면"><button type="button" class="rpic" data-rp="turn" aria-label="90도 돌려 보기">${I('<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 3v4.5h-4.5"/>')}</button><button type="button" class="rpic rpz" data-rp="out" aria-label="축소">${I('<path d="M5 12h14"/>')}</button><button type="button" class="rpic rpz" data-rp="in" aria-label="확대">${I('<path d="M5 12h14M12 5v14"/>')}</button><button type="button" class="btn sm" data-rp="fit">맞춤</button></div></div></div>
      <div class="rplist rpl" id="rpList"></div>
      <div class="rpstage rpr"><div id="rpGl"></div><p class="rpmsg" id="rpMsg" hidden></p><section class="rpcard" id="rpCard" aria-live="polite" hidden></section></div>
      <p class="sub rpft" id="rpFt"></p><p class="rpsay" role="status" hidden></p></div>`; }
    host.firstChild.classList.toggle("room", !!S.no);
    if (S.no) { head(); openRoom(); top(); } else { list(); head(); }
  }
  function head() {
    host.firstChild.classList.toggle("room", !!S.no);
    $("rpT").innerHTML = S.no ? `${esc(S.no)}호 <small>${esc(wingOf(S.b, S.no))}</small>` : "객실 구조";
    $("rpB").innerHTML = blds().map(b => `<button type="button" data-rpb="${esc(b)}" aria-pressed="${b === S.b}">${esc(b)}</button>`).join("");
    host.querySelectorAll("[data-rpview]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.rpview === S.view))); count();
  }
  function count() { const e = $("rpFt"); if (!e || !S.data) return; const all = blds().flatMap(rooms), n = all.filter(r => S.rows.has(r.id)).length, no = lost(S.b);
    e.innerHTML = S.no ? `<span><i class="rptp"></i>바닥 토퍼</span> <span><i class="rptq"></i>자리 확인이 필요한 침대</span> <span>${esc(S.b)} 치수: ${esc(S.data.src[S.b])}. 소파 · 식탁 · TV와 가구 색은 예시입니다.</span>`
      : `<span>호수별 배치 저장 <b>${n}</b> / ${all.length}실</span> <span><i class="rpdot"></i>배치를 저장한 방</span>${no ? ` <span>타입을 알 수 없어 목록에 없는 방 ${no}실</span>` : ""}${ctx.owner() ? ` <label class="lnk rpup">도면 자료 바꾸기<input type="file" id="rpFile" accept="application/json,.json"></label>` : ""}`; }
  function list() {
    const by = new Map(); rooms(S.b).forEach(r => { const g = by.get(r.name) || by.set(r.name, new Map()).get(r.name), k = bedsTxt(S.b, r.code); g.has(k) ? g.get(k).push(r) : g.set(k, [r]); });   // 이름 → 침대 구성 → 호수
    const grid = L => `<div class="rpno">${L.map(r => `<button type="button" data-rpno="${esc(r.no)}" class="${S.rows.has(r.id) ? "ok " : ""}${S.last[S.b] === r.no ? "last" : ""}" aria-label="${esc(r.no)}호${S.rows.has(r.id) ? ", 배치 저장함" : ""}"><b>${esc(r.no)}</b></button>`).join("")}</div>`;
    $("rpList").innerHTML = [...by].map(([n, g]) => { const G1 = [...g], N = G1.reduce((a, x) => a + x[1].length, 0), one = G1.length === 1;
      return `<section class="card rpty"><h3><span data-noi18n>${esc(n)}</span>${one ? ` <small>${esc(G1[0][0])}</small>` : ""}<em>${N}실</em></h3>${G1.map(([bd, L]) => (one ? "" : `<h4>${esc(bd)}<em>${L.length}실</em></h4>`) + grid(L)).join("")}</section>`; }).join("") || `<p class="sub">이 건물에는 보여 줄 객실이 없습니다. 객실 기준(예약표 연동)의 타입을 확인해 주세요.</p>`;
  }
  const lib = () => P() ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "web/plan-real.js?v=" + (G.OPS_V || "dev"); s.onload = ok; s.onerror = () => { s.remove(); no(new Error("load")); }; document.head.append(s); });
  const dark = () => document.documentElement.dataset.theme === "dark", gnd = () => dark() ? 0x26272A : 0xE6E8EB;
  const pad = () => { const c = $("rpCard"), r = c && !c.hidden ? c.getBoundingClientRect() : { height: 170, width: 300 }; return small() ? { l: 12, r: 12, t: 14, b: Math.max(150, r.height + 18) } : { l: 340, r: 30, t: 24, b: 24 }; };
  // 휴대폰: 방 제목부터 [다음 호수]까지 한 화면에 들어오게 맨 위로 맞춘다(그림 위에서는 화면이 밀리지 않으므로)
  const top = () => { if (small() && host) requestAnimationFrame(() => host && S.no && host.scrollIntoView({ block: "start" })); };
  async function openRoom() {
    const no = S.no; S.last[S.b] = no; if (gone) kill(); const o = { wing: wingOf(S.b, no), fl: +no.slice(0, -2), room: no.slice(-2), solo: true, view: S.view, q: 0 };
    if (v) { const n = v.info(); if (n && n.no === no && n.b === S.b) { card(n); return; } v.set(o); return; } if (opening) return;
    const m = $("rpMsg"); m.textContent = "방을 준비하고 있습니다"; m.hidden = false;
    try { opening = true; await lib(); const el = $("rpGl"); if (!el || !S.no) { opening = null; if (m) m.hidden = true; return; }
      const x = await P().mount(el, { data: S.data, typeOf, nameOf: nameAt, over, state: o, pad, ground: gnd(), onPick: card, onEdit, onError: t => { gone = true; const e = $("rpMsg"); if (e) { e.textContent = t; e.hidden = false; } } }); opening = null;
      if (!el.isConnected || !host) { x.destroy(); return; }
      v = x; m.hidden = true; if (S.no && S.no !== no) openRoom(); else card(v.info()); }
    catch (e) { opening = null; const q = $("rpMsg"); if (q) q.textContent = /three|load/.test(e.message) ? "그림 도구를 받지 못했습니다. 인터넷 연결을 확인하고 목록에서 다시 눌러 주세요." : "이 기기에서는 입체 그림을 볼 수 없습니다."; }
  }
  function card(r) {
    const c = $("rpCard"); if (!c) return; c.hidden = !r || !S.no; if (c.hidden) return; if (S.ed.on) { editor(); return; }
    const own = r.saved != null, can = ctx.can();
    c.innerHTML = `<dl>${r.area ? `<dt class="rpf">전용 면적</dt><dd class="rpf">${esc(r.area)}㎡</dd>` : ""}<dt>판매 타입</dt><dd data-noi18n>${esc(nameAt(r.b, r.no))}</dd><dt>침대</dt><dd>${esc(r.beds)}</dd><dt>배치</dt><dd>${own ? `이 호수 배치${day(r.saved) ? `, ${day(r.saved)} 저장` : ""}` : "타입 표준 (이 호수는 확인 전)"}</dd></dl>
      ${r.stale ? `<p class="w">판매 타입이 바뀌어 예전에 저장한 배치를 쓰지 않습니다. 다시 확인해 주세요.</p>` : ""}${own && r.beds !== r.plan ? `<p class="w">판매 타입의 침대는 ${esc(r.plan)}입니다. 실제와 다른지 확인해 주세요.</p>` : ""}${r.unsure.length ? `<p class="w">${esc(r.unsure.join(", "))} 자리는 확인이 필요합니다. 점선으로 표시했습니다.</p>` : ""}${r.note ? `<p class="sub">${esc(r.note)}</p>` : ""}
      <div class="rpacts${can ? " can" : ""}">${can ? `<button type="button" class="btn main" data-rp="edit">침대 · 가구 고치기</button>` : ""}<div class="rptwo"><button type="button" class="btn" data-rp="prev">이전 호수</button><button type="button" class="btn" data-rp="next">다음 호수</button></div></div>`;
  }
  function editor() { $("rpCard").innerHTML = `<h3>배치 고치기</h3><p class="sub" id="rpTip"></p><p class="w" id="rpWarn" hidden></p><div class="rpacts"><div class="rptwo"><button type="button" class="btn" data-rp="rot">90° 돌리기</button><button type="button" class="btn" data-rp="del">빼기</button></div><button type="button" class="btn" data-rp="std">타입 표준으로 되돌리기</button><div class="rptwo"><button type="button" class="btn" data-rp="cancel">취소</button><button type="button" class="btn main" data-rp="save">저장</button></div></div>`; tips(); }
  function tips() { const q = n => host && host.querySelector(`[data-rp="${n}"]`); if (!q("save")) return; const E = S.ed; $("rpTip").textContent = E.sel ? `${E.sel}: 끌어서 옮기고, 방향은 [90° 돌리기]로 바꿉니다.` : "도면에서 침대나 가구를 누르세요."; q("rot").disabled = q("del").disabled = !E.sel;
    $("rpWarn").hidden = !E.bad.length; $("rpWarn").textContent = E.bad.length ? `${[...new Set(E.bad)].join(", ")}: 벽, 문, 다른 가구와 겹칩니다.` : ""; q("save").disabled = S.saving; q("save").textContent = S.saving ? "저장 중" : "저장"; }
  function onEdit(e) { const was = S.ed.on; S.ed = e; if (!v) return; if (e.on !== was) card(v.info()); else if (e.on) tips(); }
  async function save() {
    const o = v && v.layout(); if (!o || S.saving || !ctx.can()) return; const no = S.no; S.saving = true; tips();
    const { key: id, ...d } = o, prev = S.rows.get(id), doc = Object.assign(d, { at: new Date().toISOString(), by: ctx.me() });
    try { if (!(await ctx.saveIfSame(COL(), id, doc, { at: prev ? prev.at : undefined }))) { S.saving = false; tips(); say("다른 사람이 먼저 고쳤습니다. 취소를 누르면 새 배치가 보입니다.", 7000); S.at = 0; return; }
      S.rows.set(id, Object.assign({ id }, doc)); S.saving = false; v.edit(false); v.redraw(); say(`${no}호 배치를 저장했습니다.`); }
    catch (e) { S.saving = false; tips(); say(/42501|row-level|policy/i.test(String(e && (e.code || "") + (e.message || ""))) ? "저장 권한이 없습니다. SYSTEM OWNER 또는 키핑 부서장이 고칠 수 있습니다." : "저장하지 못했습니다. 고친 내용은 화면에 남아 있으니 잠시 뒤 다시 눌러 주세요.", 7000); }
  }
  async function upload(f) {
    if (!f || !ctx.owner()) return; let d = null; try { d = JSON.parse(await f.text()); } catch (e) {}
    if (!dataOk(d)) { say("도면 자료 파일이 아닙니다. plan-real.json을 골라 주세요.", 7000); return; }
    const at = new Date().toISOString();
    try { await OPS.Store.set(COL(), "main", { plan: d, at, by: ctx.me() }); await OPS.Store.set(COL(), "on", { v: 1, at, n: Object.keys(d.types).length }); S.on = true; kill(); S.data = null; S.load = ""; await load(true); ctx.moved(); say(`도면 자료를 저장했습니다. 구조 타입 ${Object.keys(d.types).length}종.`, 6000); }
    catch (e) { say("도면 자료를 저장하지 못했습니다. SYSTEM OWNER 계정인지, 인터넷이 연결됐는지 확인해 주세요.", 7000); }
  }
  const step = n => { const L = rooms(S.b), i = L.findIndex(r => r.no === S.no); go(L[(i + n + L.length) % L.length].no); };
  function go(no) { const from = S.no; S.no = no; head(); openRoom(); ctx.moved(); if (!from) top(); }
  function back() { if (lock()) return false; if (S.ed.on && v) v.edit(false); const no = S.no; S.no = ""; if (host && S.data) { const c = $("rpCard"); if (c) c.hidden = true; list(); head(); const e = host.querySelector(`[data-rpno="${no}"]`); if (e) { e.scrollIntoView({ block: "center" }); e.focus({ preventScroll: true }); } } return true; }
  function kill() { gone = false; if (v) { v.destroy(); v = null; } S.ed = { on: false }; S.saving = false; }

  document.addEventListener("click", e => {
    if (!host || !e.target.closest || !host.contains(e.target)) return; const t = e.target.closest("[data-rp],[data-rpno],[data-rpb],[data-rpview]"); if (!t || t.disabled) return; const D = t.dataset;
    if (D.rpno) { go(D.rpno); return; }
    if (D.rpb) { S.b = D.rpb; list(); head(); return; }
    if (D.rpview) { if (!v || lock()) return; S.view = D.rpview; try { localStorage.setItem("opsFrameUi:rpview", S.view); } catch (x) {} head(); v.set({ view: S.view }); return; }
    const k = D.rp; if (k === "again") { S.load = ""; load(true); return; } if (k === "back") { if (back()) ctx.moved(); return; } if (!v) return;
    ({ turn: () => lock() || v.turn(), in: () => v.zoom(1.5), out: () => v.zoom(1 / 1.5), fit: () => v.fit(), edit: () => ctx.can() && v.edit(true), prev: () => step(-1), next: () => step(1), rot: () => v.act.turn(), del: () => v.act.remove(), std: () => v.act.standard(), cancel: () => { v.edit(false); if (!S.at) load(true); }, save })[k]();
  });
  document.addEventListener("submit", e => { if (!host || e.target.id !== "rpFind") return; e.preventDefault(); if (lock()) return; const q = $("rpQ").value.trim(), L = [S.b, ...blds().filter(b => b !== S.b)], b = L.find(x => rooms(x).some(r => r.no === q));
    if (!b) { say(q ? `${q}호는 목록에 없습니다.` : "호수를 입력해 주세요."); return; } $("rpQ").value = ""; $("rpQ").blur(); if (b !== S.b) { S.b = b; say(`${b} ${q}호`); } go(q); });
  document.addEventListener("change", e => { if (host && e.target.id === "rpFile") { const f = e.target.files && e.target.files[0]; e.target.value = ""; upload(f); } });
  new MutationObserver(() => { if (v) { v.ground(gnd()); v.redraw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });

  OPS.RoomPlan = {
    probe, has: () => S.on === true,
    show(h, c) { ctx = c; const moved = host !== h; host = h; if (moved) { v = null; paint(); } else if (S.data && !S.no && !h.querySelector("#rpQ:focus")) { const k = rooms(S.b).map(r => r.id + r.code + r.name + S.rows.has(r.id)).join(); if (k !== S.k) { S.k = k; list(); count(); } } else if (v && S.no && !S.ed.on) { const k = S.no + nameAt(S.b, S.no); if (k !== S.k) { S.k = k; const i = v.info(); if (i && i.no === S.no) card(i); } } load(); },
    hide() { if (!host) return; kill(); host = null; },
    open(b, no) { S.b = b || S.b; S.no = String(no || ""); if (host && S.data) paint(); },
    busy: () => !!(S.ed.on && S.ed.dirty), sub: () => !!(host && S.no), subClose: () => back(), S
  };
})(typeof window !== "undefined" ? window : globalThis);
