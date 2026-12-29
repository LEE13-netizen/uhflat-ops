// [web] 2026-12-27 택배 보관 장부(대표 결정 510 = 가 · 511 = 가, DB 규칙 0106 · 설계 docs/택배-보관장부-설계.md)
//   - 서버 함수(parcel_*)로만 읽고 쓴다. ops_docs · 이 기기 저장(localStorage) · 로그 · 감사 메모에 손님 값을 넣지 않는다
//   - 보이는 사람: 프론트 · 관리 · OWNER 개인 계정(공용 PIN · 키핑 · 시설은 부르지도 않는다). 서버가 한 번 더 막는다
//   - 서버에 함수가 없으면(0106 적용 전) 「택배」 칸 · 객실 창 · 검색에 아무것도 나오지 않는다(on = 목록을 한 번이라도 받은 뒤에만 켜짐)
//   - 사진은 누를 때만 받고, 부를 때마다 주소에 다른 값(?x=)을 붙인다 — 저장소 앞 캐시가 찾아간 뒤에도 사본을 주지 않게(12/27 시험 DB에서 확인)
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const TTL = 60e3, BUCKET = "parcel-photos";
  const P = { off: false, at: 0, busy: false, err: "", held: [], done: [], places: ["프론트"], late: 0, tick: 0,
    q: "", pick: null, cand: [], cq: "", who: null, place: "", id: "", saving: "", msg: "", mtone: "", undo: null, phone: "", find: "", ph: {}, act: new Set(), more: new Set(), linkId: "", bad: {}, gen: 0 };
  let H = null;   // app.js가 넘기는 도우미(그 화면의 함수를 그대로 씀)
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);
  const sb = () => (OPS.SB && typeof OPS.SB.rpc === "function" ? OPS.SB : null);
  const changed = () => { try { if (Parcel.onChange) Parcel.onChange(); } catch (e) {} };
  const uuid = () => (G.crypto && G.crypto.randomUUID ? G.crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ G.crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)));
  const digits = s => String(s || "").replace(/\D/g, "");
  const md = d => (d ? String(d).slice(5).replace("-", "/").replace(/^0/, "").replace("/0", "/") : "");
  const when = iso => { const t = new Date(iso), n = new Date(), hm = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
    return (t.toDateString() === n.toDateString() ? "오늘" : (t.getMonth() + 1) + "/" + t.getDate()) + " " + hm; };
  const room = id => (H && H.room ? H.room(id) : String(id || "").split("-").pop());   // "본관 1203"
  const me = () => (OPS.Auth && OPS.Auth.uid) || "";

  function why(e) {
    const c = e && e.code, m = (e && e.message) || "";
    if (c === "PGRST202" || c === "42883" || /Could not find the function/i.test(m)) return Object.assign(new Error("이 서버에는 아직 택배 기능이 없습니다."), { off: true });
    return Object.assign(new Error(/[가-힣]/.test(m) ? m : "저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."), { hint: e && e.hint, net: !/[가-힣]/.test(m) });
  }
  async function call(fn, args) {
    const c = sb(); if (!c) throw new Error("로그인이 필요합니다.");
    let r; try { r = await c.rpc(fn, args || {}); } catch (e) { throw why(e); }
    if (r.error) throw why(r.error);
    return r.data;
  }
  async function load(force) {
    if (!Parcel.can() || P.busy || (!force && Date.now() - P.at < TTL)) return;
    P.busy = true; const gen = P.gen;
    try { const d = await call("parcel_list"); if (gen !== P.gen) return;
      Object.assign(P, { held: d.held || [], done: d.done || [], places: d.places && d.places.length ? d.places : ["프론트"], late: d.late || 0, err: "", ok: true });
    } catch (e) { if (gen !== P.gen) return; if (e.off) P.off = true; else P.err = P.ok ? "택배 목록을 새로 받지 못했습니다. 아래는 마지막으로 받은 것입니다." : e.net ? "택배 목록을 불러오지 못했습니다." : e.message; }
    finally { if (gen === P.gen) { P.busy = false; P.at = Date.now(); changed(); } }
  }
  const put = r => { if (!r || !r.id) return; P.held = P.held.filter(x => x.id !== r.id); P.done = P.done.filter(x => x.id !== r.id); (r.st === "held" ? P.held : P.done)[r.st === "held" ? "push" : "unshift"](r); };
  const inRoom = () => { const d = $("dlg"); return d && d.open && $("pcRoom") ? $("pcRoom").dataset.id : ""; };
  const say = (t, tone) => { P.msg = t; P.mtone = tone || ""; P.mrid = inRoom(); P.ml = false; if (!tone || tone === "hot") P.undo = null; };
  const at = r => r.now || r.room || "";   // 지금 그 손님의 방
  const nm = r => (at(r) ? room(at(r)) + "호" : r.name || (r.phone ? "연락처 " + r.phone : "이름 없음"));

  // ---- 사진 ----
  async function upload(id, blob) {
    const name = await call("parcel_shot", { p_id: id });
    const { error } = await sb().storage.from(BUCKET).upload(name, blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error("사진을 올리지 못했습니다.");
    put(await call("parcel_shot_done", { p_id: id })); delete P.ph[id];
  }
  async function fetchPhoto(name) {
    const c = sb(), s = await c.auth.getSession(), tok = s && s.data && s.data.session && s.data.session.access_token, cfg = G.OPS_CONFIG || {};
    const r = await fetch(`${cfg.supabaseUrl}/storage/v1/object/authenticated/${BUCKET}/${name}?x=${uuid()}`, { headers: { apikey: cfg.supabaseKey, Authorization: "Bearer " + tok }, cache: "no-store" });
    if (!r.ok) throw new Error("사진을 불러오지 못했습니다. 이미 찾아갔거나 지워진 사진입니다.");
    return r.blob();
  }
  const dropPhoto = id => { const x = P.ph[id]; if (x && x.v) x.v.close(); if (x && x.url) URL.revokeObjectURL(x.url); delete P.ph[id]; };   // 지워질 사진은 크게 보기도 닫는다

  // ---- 받기: 한 칸(호수 · 이름 · 전화) ----
  // 친 글자가 호수면 그 방들, 아니면 손님 목록에서 찾기. 목록에 없어도 그대로 저장된다(511 = 가)
  function typed(v) {
    P.q = v; P.pick = null; P.who = null; P.cand = roomsOf(v).map(id => ({ room: id })); P.cq = ""; P.id = "";
    clearTimeout(P.tick); const q = v.trim(), d = digits(q), isNo = /^[\d\s-]+$/.test(q);
    if (P.cand.length === 1 && isNo && d.length >= 3) { const one = P.cand[0]; paint(); P.tick = setTimeout(() => { if (P.q === v && !P.pick) choose(one); }, 350); }   // 그 호수가 한 동에만 있으면 저절로 고름
    if ((isNo && d.length >= 4) || (!isNo && q.replace(/\s/g, "").length >= 2)) P.tick = setTimeout(() => search(q, v), 400);
    paint();
  }
  const roomsOf = v => { const q = String(v).trim().replace(/호$/, ""); return /^\d{3,4}$/.test(q) && H && H.roomsNo ? H.roomsNo(q) : []; };
  async function search(q, v) {
    P.cq = "busy"; paint();
    try { const L = await call("parcel_find", { p_q: q }); if (P.q !== v) return; P.cand = roomsOf(v).map(id => ({ room: id })).concat((L || []).map(g => ({ g }))); P.cq = "done"; }
    catch (e) { if (P.q !== v) return; P.cq = "err"; }
    if (P.cand.length === 1 && P.cand[0].room && !P.pick) return choose(P.cand[0]);
    paint();
  }
  async function choose(c) {
    P.id = ""; P.pick = c.g ? { gid: c.g.gid, room: c.g.room, name: c.g.name, ci: c.g.ci, out: c.g.out } : { room: c.room }; P.who = null; paint();
    if (c.g) return;
    const id = c.room; P.who = { busy: true }; paint();
    try { const r = await call("parcel_room", { p_room: id }); if (!P.pick || P.pick.room !== id) return; P.who = { L: r.who || [] }; if (r.place && P.places.includes(r.place) && !P.placeSet) P.place = r.place; }
    catch (e) { if (!P.pick || P.pick.room !== id) return; P.who = { err: e.message }; }
    paint();
  }
  const KN = { left: "오늘 퇴실한 손님", out: "오늘 나갈 손님", stay: "지금 손님", in: "오늘 들어올 손님", next: "다음에 들어올 손님" };
  const place = () => (P.places.includes(P.place) ? P.place : P.places[0]);
  // 저장할 것 만들기. 모자라면 무엇을 해야 하는지 알려 준다
  function payload() {
    const q = P.q.trim(), o = { id: P.id || (P.id = uuid()), place: place() };
    if (P.pick && P.pick.gid) return Object.assign(o, { gid: P.pick.gid });
    if (P.pick) { const L = (P.who && P.who.L) || []; if (P.who && P.who.busy) throw new Error("손님을 확인하는 중입니다. 잠시 뒤 다시 눌러 주세요.");
      if (L.length > 1 && !P.pick.k) throw new Error("어느 손님 택배인지 골라 주세요."); return Object.assign(o, { room: P.pick.room }, L.length > 1 ? { k: P.pick.k } : {}); }
    if (!q) throw new Error("호수나 이름을 적어 주세요.");
    const R = roomsOf(q); if (R.length) throw new Error(R.length > 1 ? "동을 골라 주세요." : "호수를 눌러 골라 주세요.");
    const only = /^[\d\s+()-]+$/.test(q); if (only && digits(q).length < 4) throw new Error("없는 호수입니다. 호수나 이름을 다시 확인해 주세요.");
    const ph = digits(P.phone); if (P.phone.trim() && ph.length < 4) throw new Error("연락처는 숫자 네 자리 이상 적어 주세요.");
    return Object.assign(o, only ? { phone: q } : { name: q }, !only && ph ? { phone: P.phone.trim() } : {});
  }
  async function save(file) {
    if (P.saving) return; let o, blob = null;
    try { o = payload(); } catch (e) { say(e.message, "hot"); return paint(); }
    P.saving = "save"; say("저장하는 중…", "go"); paint();
    try {
      if (file) { try { blob = await H.shrink(file); } catch (e) { P.saving = ""; say(e.message + " 다시 찍거나 [사진 없이 저장]을 눌러 주세요.", "hot"); return paint(); } }
      const r = await call("parcel_add", { p: o }); put(r);
      const t = nm(r); Object.assign(P, { q: "", phone: "", pick: null, who: null, cand: [], cq: "", id: "", placeSet: false });
      if (blob) { say(t + " 저장했습니다. 사진을 올리는 중…", "go"); paint(); try { await upload(r.id, blob); say(t + " 택배를 사진과 함께 저장했습니다.", "ok"); } catch (e) { P.bad[r.id] = blob; say(t + " 택배는 저장했지만 사진을 못 올렸습니다. 아래 [사진 다시 올리기]를 눌러 주세요.", "hot"); } }
      else say(t + " 택배를 저장했습니다.", "ok");
    } catch (e) { say(e.message, "hot"); if (e.hint === "who" && P.pick) choose({ room: P.pick.room }); }
    P.saving = ""; changed();
  }

  // ---- 목록의 단추 ----
  async function run(key, f) { if (P.act.has(key)) return; P.act.add(key); changed(); try { await f(); } catch (e) { say(e.message, "hot"); if (!e.net) P.at = 0; } if (key[0] !== "p") { P.ml = true; clearTimeout(P.mt); P.mt = setTimeout(() => { if (P.ml) { say(""); changed(); } }, 15e3); }   // 목록에서 누른 것은 목록 아래에 떠 있는 줄로 알린다(휴대폰에서 위쪽 받기 칸은 안 보임)
    P.act.delete(key); changed(); if (!P.at) load(true); }
  const END = { taken: "찾아감", returned: "반송", disposed: "폐기" };
  const end = (ids, st) => run("e" + ids[0], async () => { const L = P.held.filter(x => ids.includes(x.id)), t = L[0] ? nm(L[0]) : ""; ids.forEach(dropPhoto);
    const r = await call("parcel_end", { p_ids: ids, p_st: st }); (r.rows || []).forEach(put);
    if (r.n) { say(`${t} 택배 ${r.n}개 「${END[st]}」으로 적었습니다. 사진과 이름은 10분 뒤 지워집니다.`, "ok"); P.undo = (r.rows || []).filter(x => x.endUid === me()).map(x => x.id); }
    else { const x = (r.rows || [])[0] || {}; say(`이미 ${x.endBy || "다른 직원"}님이 「${END[x.st] || "처리"}」으로 적었습니다.`, "hot"); } });
  const undo = ids => run("u" + ids[0], async () => { let r; for (const id of ids) { r = await call("parcel_undo", { p_id: id }); put(r); } say(`${nm(r)} 택배를 다시 보관 중으로 돌렸습니다.${r.photo === "gone" ? " 지워진 사진은 돌아오지 않습니다." : ""}`, "ok"); P.undo = null; });
  const link = (id, p) => run("l" + id, async () => { const r = await call("parcel_link", { p_id: id, p }); put(r); P.linkId = ""; say(p.unlink ? "손님 연결을 풀었습니다." : `${nm(r)} 손님과 이었습니다.`, "ok"); });
  async function show(id) {
    if (P.ph[id]) { dropPhoto(id); return changed(); }
    const x = P.ph[id] = { busy: true }; zoom(id); changed();
    try { const b = await fetchPhoto(await call("parcel_photo", { p_id: id })); if (P.ph[id] === x) { x.busy = false; x.url = URL.createObjectURL(b); x.v.refresh(); } } catch (e) { if (P.ph[id] === x) { x.v.close(); P.ph[id] = { err: e.message }; } }
    changed();
  }
  // 전체 화면으로 확대해 보기 = 공통 사진 보기(web/photo-view.js, 대표 결정 605). 닫으면 줄 안의 사진은 그대로
  function zoom(id) { const x = P.ph[id], r = P.held.find(y => y.id === id); if (x) x.v = OPS.PhotoView.open({ title: r ? `<span data-noi18n>${esc(nm(r))}</span> <span>택배</span>` : "", src: () => (P.ph[id] === x && x.url) || "" }); }
  const reshoot = (id, blobOrFile, isBlob) => run("p" + id, async () => { const b = isBlob ? blobOrFile : await H.shrink(blobOrFile); P.bad[id] = b; await upload(id, b); delete P.bad[id]; dropPhoto(id); say("사진을 올렸습니다.", "ok"); });

  // ---- 그리기 ----
  const btn = (a, v, t, c, dis) => `<button type="button" class="btn ${c || ""}" data-pc="${a}" data-v="${esc(v)}"${dis ? " disabled" : ""}>${t}</button>`;
  function candHtml() {
    const p = P.pick, L = (P.who && P.who.L) || [], q = P.q.trim();
    if (p && p.gid) return `<div class="pcwho"><b data-noi18n>${esc(p.name)}</b> <span>${esc(room(p.room))}호 · ${md(p.ci)} ~ ${md(p.out)}</span><button type="button" class="lnk" data-pc="clear">다시 고르기</button></div>`;
    if (p) {
      const w = P.who || {}; let b = "";
      if (w.busy) b = `<span class="w">손님 확인 중…</span>`; else if (w.err) b = `<span class="w">${esc(w.err)}</span>`;
      else if (L.length > 1) b = `<p class="pcask">누구 택배인가요?</p><div class="pcc">${L.map(x => `<button type="button" class="pcb" data-pc="k" data-v="${esc(x.k)}" aria-pressed="${p.k === x.k}"><b data-noi18n>${esc(x.name || "이름 없음")}</b><span>${KN[x.k] || ""} · ${md(x.ci)} ~ ${md(x.out)}</span></button>`).join("")}</div>`;
      else if (L.length) b = `<div>${KN[L[0].k] || "손님"} <b data-noi18n>${esc(L[0].name || "이름 없음")}</b> <span>${md(L[0].ci)} ~ ${md(L[0].out)}</span></div><p class="w">송장 이름과 같은지 보세요.</p>`;
      else b = `<span class="w">지금 예약된 손님이 없습니다. 호수만 저장합니다.</span>`;
      return `<div class="pcwho"><div><b>${esc(room(p.room))}호</b> <button type="button" class="lnk" data-pc="clear">다시 고르기</button></div>${b}</div>`;
    }
    const rows = P.cand.map((c, i) => c.room ? `<button type="button" class="pcb" data-pc="cand" data-v="${i}"><b>${esc(room(c.room))}호</b></button>`
      : `<button type="button" class="pcb" data-pc="cand" data-v="${i}"><b data-noi18n>${esc(c.g.name || "이름 없음")}</b><span>${c.g.room ? esc(room(c.g.room)) + "호 · " : ""}${md(c.g.ci)} ~ ${md(c.g.out)}${c.g.phone4 ? ` · 전화 뒤 ${esc(c.g.phone4)}` : ""}</span></button>`).join("");
    const isRoom = roomsOf(q).length, only = /^[\d\s+()-]*$/.test(q), free = q && !isRoom && !only && q.replace(/\s/g, "").length >= 1;
    return `${rows ? `<div class="pcc">${rows}</div>` : ""}${P.cq === "busy" ? `<p class="w">손님 목록에서 찾는 중…</p>` : P.cq === "err" ? `<p class="w">손님 목록을 찾지 못했습니다. 적은 그대로 저장할 수 있습니다.</p>` : P.cq === "done" && !P.cand.length ? `<p class="w">손님 목록에 없습니다. 적은 그대로 저장하면 됩니다.</p>` : ""}
      ${free ? `<label class="f">연락처 (있으면)<input id="pcPhone" inputmode="tel" maxlength="20" autocomplete="off" data-noi18n value="${esc(P.phone)}" placeholder="나중에 방이 정해지면 저절로 이어집니다"></label>` : ""}`;
  }
  function msgHtml() { return P.msg ? `<p class="pcmsg ${P.mtone}" role="status">${esc(P.msg)}${P.undo && P.undo.length ? ` <button type="button" class="btn sm" data-pc="undoall">되돌리기</button>` : ""}</p>` : ""; }
  function paint() {   // 치는 동안에는 이 칸만 다시 그린다(커서를 지킴)
    const c = $("pcCand"); if (!c) return changed();
    const f = document.activeElement && document.activeElement.id === "pcPhone" ? document.activeElement : null, s = f ? [f.selectionStart, f.selectionEnd] : null;
    c.innerHTML = candHtml(); if (f && $("pcPhone")) { $("pcPhone").focus(); try { $("pcPhone").setSelectionRange(s[0], s[1]); } catch (e) {} }
    if ($("pcMsg")) $("pcMsg").innerHTML = msgHtml(); if ($("pcPl")) $("pcPl").innerHTML = placeHtml();
    document.querySelectorAll("#pcForm .pcsave .btn").forEach(b => { b.classList.toggle("dis", !!P.saving); });
  }
  const placeHtml = () => (P.places.length > 1 ? `<p class="pclb">보관 위치</p><div class="chips" role="group" aria-label="보관 위치">${P.places.map(x => `<button type="button" data-pc="place" data-v="${esc(x)}" aria-pressed="${place() === x}" data-noi18n>${esc(x)}</button>`).join("")}</div>` : `<p class="w">보관 위치 · <span data-noi18n>${esc(place())}</span></p>`);
  function form() {
    return `<form id="pcForm" class="pcform" autocomplete="off" onsubmit="return false"><h3>택배 받기</h3>
      <label class="f">호수 · 이름 · 전화 뒤 4자리<input id="pcQ" maxlength="60" autocomplete="off" data-noi18n value="${esc(P.q)}" placeholder="예: 1203 또는 홍길동"></label>
      <div id="pcCand">${candHtml()}</div><div id="pcPl">${placeHtml()}</div>
      <div class="pcsave"><label class="btn main${P.saving ? " dis" : ""}">송장 찍고 저장<input type="file" accept="image/*" capture="environment" data-pcfile="new"></label>${btn("save", "", "사진 없이 저장", P.saving ? "dis" : "")}</div>
      <div id="pcMsg" aria-live="polite">${P.ml ? "" : msgHtml()}</div><p class="w">손님이 찾아가면 사진과 이름은 10분 뒤 지워집니다.</p></form>`;
  }
  const TAG = { left: ["퇴실한 손님", "hot"], today: ["오늘 퇴실", "warn"], coming: ["입실 전", ""] };
  // 같은 방 · 같은 손님 것은 한 묶음([2개 찾아감])
  function groups(L) { const M = new Map(); L.forEach(r => { const k = at(r) ? at(r) + "|" + (r.guest || "") + "|" + (r.out || "") : r.id; if (!M.has(k)) M.set(k, []); M.get(k).push(r); }); return [...M.values()]; }
  function one(r, solo) {
    const p = P.ph[r.id], own = P.act.has("p" + r.id), lk = P.linkId === r.id, who = [r.name, r.phone].filter(Boolean).join(" · ");
    return `<div class="pcit"><p><span data-noi18n>${esc(r.place)}</span> · ${when(r.at)} 받음 · <span data-noi18n>${esc(r.by || "")}</span>${who && at(r) ? ` · <span data-noi18n>${esc(who)}</span>` : ""}</p>
      ${r.maybe ? `<p class="pcmaybe">${r.maybe.room ? esc(room(r.maybe.room)) + "호 " : ""}${md(r.maybe.ci)} 입실 예약과 이름이 같습니다 ${btn("maybe", r.id, "이 손님 맞음", "sm")}</p>` : ""}
      ${P.bad[r.id] ? `<p class="pcmsg hot">사진을 아직 못 올렸습니다 ${btn("again", r.id, "사진 다시 올리기", "sm", own)}</p>` : ""}
      ${p ? p.busy ? `<p class="w">사진 불러오는 중…</p>` : p.err ? `<p class="pcmsg hot">${esc(p.err)}</p>` : `<button type="button" class="phz1" data-pc="zoom" data-v="${esc(r.id)}" aria-label="사진 크게 보기"><img class="pcph" src="${p.url}" alt="송장 사진"></button>` : ""}
      <div class="pca">${r.photo === "ok" ? btn("show", r.id, p ? "송장 닫기" : "송장 보기", "sm") : r.photo === "gone" ? `<span class="w">사진 지워짐</span>` : `<span class="w">사진 없음</span>`}
        <button type="button" class="btn sm" data-pc="more" data-v="${esc(r.id)}" aria-expanded="${P.more.has(r.id)}">더 보기</button>${solo ? "" : btn("end", r.id, "이것만 찾아감", "sm", P.act.has("e" + r.id))}</div>
      ${P.more.has(r.id) ? `<div class="pcmore"><label class="btn sm">송장 ${r.photo === "ok" ? "다시 찍기" : "찍기"}<input type="file" accept="image/*" capture="environment" data-pcfile="${esc(r.id)}"></label>${btn("ret", r.id, "반송", "sm")}${btn("dis", r.id, "폐기", "sm")}${r.guest ? btn("lk", r.id, "다른 손님 것임", "sm") : ""}
        ${lk ? `<div class="pclk"><label class="f">누구 택배인가요? (이름 또는 연락처)<input id="pcLk" maxlength="60" autocomplete="off" data-noi18n value="${esc(r.name || r.phone || "")}"></label>${btn("unlink", r.id, "이 이름으로 바꾸기", "sm main")}</div>` : ""}</div>` : ""}</div>`;
  }
  function group(L, inRoom) {
    const r = L[0], t = TAG[r.guest], days = Math.floor((Date.now() - new Date(L[0].at)) / 864e5), ids = L.map(x => x.id).join(","), moved = r.now && r.room && r.now !== r.room;
    return `<div class="pcg ${t ? t[1] : ""}"><div class="pch"><div>${inRoom ? "" : at(r) ? `<button type="button" class="pcno" data-room="${esc(at(r))}">${esc(room(at(r)))}</button>` : `<b class="pcno" data-noi18n>${esc(r.name || r.phone || "이름 없음")}</b>`}
        ${L.length > 1 || inRoom ? `<b>${L.length}개</b>` : ""}${at(r) ? "" : `<span class="chip">방 정해지기 전</span>`}${t ? `<span class="chip ${t[1]}">${t[0]}</span>` : ""}${days >= 3 ? `<span class="chip warn">${days}일째</span>` : ""}</div>
        ${btn("end", ids, L.length > 1 ? L.length + "개 찾아감" : "찾아감", "main", P.act.has("e" + r.id))}</div>
      ${moved ? `<p class="w">받을 때 ${esc(room(r.room))}호 → 지금 ${esc(room(r.now))}호</p>` : ""}${r.guest === "left" ? `<p class="pcl">${md(r.out)} 퇴실 — 손님에게 연락해 주세요</p>` : ""}${L.map(x => one(x, L.length < 2)).join("")}</div>`;
  }
  const doneRow = r => `<div class="pcd"><div><b>${esc(at(r) ? room(at(r)) + "호" : "호수 없음")}</b> <span class="chip ${r.st === "taken" ? "ok" : "off"}">${END[r.st]}</span><p>${when(r.at)} 받음 → ${when(r.endAt)} · <span data-noi18n>${esc(r.endBy || "")}</span>${r.wipeAt ? ` · 사진 · 이름 ${Math.max(1, Math.ceil((new Date(r.wipeAt) - Date.now()) / 6e4))}분 뒤 지움` : ""}</p></div>${r.endUid === me() || (OPS.Auth && (OPS.Auth.owner || OPS.Auth.head)) ? btn("undo", r.id, "되돌리기", "sm", P.act.has("u" + r.id)) : ""}</div>`;

  const Parcel = OPS.Parcel = {
    onChange: null,
    can() { const A = OPS.Auth; return !P.off && !!sb() && !!A && A.kind === "personal" && (!!A.owner || A.dept === "FO" || A.dept === "MG"); },
    on() { return Parcel.can() && !!P.ok; },
    init(h) { H = h; }, load,
    clear() { P.gen++; Object.keys(P.ph).forEach(dropPhoto); Object.assign(P, { off: false, ok: false, at: 0, busy: false, err: "", held: [], done: [], late: 0, q: "", phone: "", pick: null, who: null, cand: [], cq: "", id: "", msg: "", undo: null, bad: {}, linkId: "", find: "" }); P.more.clear(); P.act.clear(); },
    count() { return P.held.length; },
    of(id) { return Parcel.on() ? P.held.filter(r => at(r) === id && r.guest !== "coming") : []; },
    // 객실 창에서 [택배 받기]: 택배 칸으로 가서 그 방을 골라 둔다
    start(id) { Object.assign(P, { q: H.no(id), phone: "", cand: [], cq: "", msg: "", undo: null }); choose({ room: id }); },
    view() {
      load(); const q = P.find.trim().replace(/호$/, ""), hit = r => !q || [at(r).split("-").pop(), room(at(r)), r.name, digits(r.phone), r.place].some(x => String(x || "").includes(q));
      const G0 = groups(P.held.filter(hit)), first = G0.filter(g => g[0].guest === "left" || g[0].guest === "today"), rest = G0.filter(g => !first.includes(g));
      return `<section class="card pccard" id="pcCard"><h2>택배 <span class="c">보관 중 ${P.held.length}</span></h2>${P.err ? `<p class="pcmsg hot">${esc(P.err)} ${btn("reload", "", "다시 불러오기", "sm")}</p>` : ""}${P.late ? `<p class="pcmsg hot">지워야 할 사진 · 이름 ${P.late}건이 1시간 넘게 밀렸습니다. 관리자가 서버를 확인해야 합니다.</p>` : ""}
        <div class="pc2">${form()}<div class="pclist">${P.held.length > 5 || q ? `<label class="f">찾기 (호수 · 이름)<input id="pcFind" type="search" data-noi18n value="${esc(P.find)}"></label>` : ""}
          ${first.length ? `<h3>먼저 볼 것 <span class="c">${first.reduce((n, g) => n + g.length, 0)}</span></h3>${first.map(g => group(g)).join("")}` : ""}
          ${rest.length && first.length ? `<h3>그 밖 <span class="c">${rest.reduce((n, g) => n + g.length, 0)}</span></h3>` : ""}${rest.map(g => group(g)).join("") || (first.length ? "" : `<div class="empty">${q ? "찾는 택배가 없습니다." : "보관 중인 택배가 없습니다."}</div>`)}
          ${P.done.length ? `<details class="rfold" data-pcfold${P.dopen ? " open" : ""}><summary>끝난 택배 <span class="sub">최근 7일 · ${P.done.length}</span></summary>${P.done.map(doneRow).join("")}</details>` : ""}<div id="pcMsgL" aria-live="polite">${P.ml && !inRoom() ? msgHtml() : ""}</div></div></div></section>`;
    },
    roomHtml(id) {
      if (!Parcel.can()) return ""; load(); if (!Parcel.on()) return "";
      const L = P.held.filter(r => at(r) === id);
      return `<div class="pcroom" id="pcRoom" data-id="${esc(id)}">${L.length ? `<h4>보관 중인 택배</h4>${groups(L).map(g => group(g, true)).join("")}` : ""}<div id="pcMsg2">${P.mrid === id ? msgHtml() : ""}</div><button type="button" class="btn sm" data-pc="recv" data-v="${esc(id)}">택배 받기</button></div>`;
    },
    // 퇴실 처리 경고(결정 420 창): 나가는 손님 것만
    warn(id, no) { const L = Parcel.of(id).filter(r => r.guest !== "left"); return L.length ? { k: "parcel", ko: `${no}호 손님의 택배 ${L.length}개를 보관 중입니다(${[...new Set(L.map(x => x.place))].join(" · ")}).`, en: `Room ${no}: ${L.length} parcel(s) still in storage.` } : null; }
  };

  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-pc]"); if (!b || b.disabled) return; const a = b.dataset.pc, v = b.dataset.v || "";
    if (a === "cand") choose(P.cand[+v]); else if (a === "clear") { P.phone = ""; typed(""); const i = $("pcQ"); if (i) { i.value = ""; i.focus(); } }
    else if (a === "k") { P.pick.k = v; P.id = ""; say(""); paint(); } else if (a === "place") { P.place = v; P.placeSet = true; P.id = ""; paint(); } else if (a === "save") save(null);
    else if (a === "end") end(v.split(","), "taken");
    else if (a === "ret" || a === "dis") end([v], a === "ret" ? "returned" : "disposed");
    else if (a === "undo") undo([v]); else if (a === "undoall") undo(P.undo.slice()); else if (a === "show") show(v); else if (a === "zoom") zoom(v);
    else if (a === "more") { P.more.has(v) ? P.more.delete(v) : P.more.add(v); if (!P.more.has(v)) P.linkId = ""; changed(); }
    else if (a === "maybe") { const r = P.held.find(x => x.id === v); if (r && r.maybe) link(v, { gid: r.maybe.gid }); }
    else if (a === "lk") { P.linkId = P.linkId === v ? "" : v; changed(); }
    else if (a === "unlink") { const t = ($("pcLk") || {}).value || ""; if (!t.trim()) { say("이름이나 연락처를 적어 주세요.", "hot"); P.ml = true; return changed(); } link(v, Object.assign({ unlink: true }, /^[\d\s+()-]+$/.test(t) ? { phone: t } : { name: t })); }
    else if (a === "again") reshoot(v, P.bad[v], true); else if (a === "reload") load(true); else if (a === "recv") { Parcel.start(v); if (H.goParcel) H.goParcel(); }
  });
  document.addEventListener("input", e => { const t = e.target; if (t.id === "pcQ") { if (P.msg && P.mtone !== "go") say(""); typed(t.value); } else if (t.id === "pcPhone") { P.phone = t.value; P.id = ""; } else if (t.id === "pcFind") { P.find = t.value; changed(); } });
  document.addEventListener("change", e => { const t = e.target; if (!t.dataset || !t.dataset.pcfile) return; const f = t.files && t.files[0]; t.value = ""; if (!f) return; if (t.dataset.pcfile === "new") save(f); else reshoot(t.dataset.pcfile, f); });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "pcQ") { e.preventDefault(); if (!P.pick && P.cand.length === 1) choose(P.cand[0]); } });
  // 받은 파일이 그림으로 안 열리면(깨짐) 빈칸 대신 글로 알린다
  document.addEventListener("error", e => { const t = e.target; if (!t || !t.classList || !t.classList.contains("pcph")) return; const id = Object.keys(P.ph).find(k => P.ph[k].url === t.src); if (id) { dropPhoto(id); P.ph[id] = { err: "사진을 열 수 없습니다. [더 보기] → [다시 찍기]로 새로 올려 주세요." }; changed(); } }, true);
  document.addEventListener("toggle", e => { if (e.target && e.target.matches && e.target.matches("[data-pcfold]")) P.dopen = e.target.open; }, true);
})(typeof window !== "undefined" ? window : globalThis);
