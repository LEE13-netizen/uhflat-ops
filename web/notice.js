/* [web] 2026-12-19 공지(대표 결정 345 = 가 · 346 = 가 · 348 = 나, DB 규칙 0087)
   - 들어가는 곳: 커맨드 센터 제목 줄 [공지 n](내가 아직 확인 안 한 것) · 메인 알림 띠(부서장 · OWNER가 올린 것만, 「중요」와 한 묶음 최대 3개)
   - 칸: [전체 공지 | 우리 부서 | 다른 부서](다른 부서는 보기만) · [지난 공지](내린 것 · 기간 끝난 것)
   - 쓰기: 부서 공지 = 그 부서 개인 계정 · 전체 공지 · 기간 공지 = 부서장 · OWNER(서버 private.notice_can이 다시 막음). 공용 PIN은 읽기 · [확인했습니다]만
   - [확인했습니다] 1번 = 서버에 계정 · 시각 한 줄(감사 기록). 읽음 n / 전체 m은 쓴 사람 · 그 부서 부서장 · OWNER에게만(서버가 줌)
   - 손님 정보: 시스템이 넣지 않음. 입력 칸 안내 한 줄
   - 0087 전(함수 없음)이면 아무것도 보이지 않는다 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const sb = () => OPS.SB;
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SC = { ALL: "전체", FO: "프론트", HK: "키핑", FM: "시설", MG: "관리" };
  const missing = e => e && (e.code === "PGRST202" || e.code === "42883" || /Could not find the function|does not exist/.test(e.message || ""));
  const kmsg = (e, d) => { const m = e && e.message; return m && /[가-힣]/.test(m) ? m : d; };
  const md = s => { const a = String(s || "").split("-"); return a.length === 3 ? (+a[1]) + "/" + (+a[2]) : ""; };
  const hm = t => { const d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const S = { on: false, me: null, items: [], past: null, tab: "", edit: null, msg: "", busy: false, ch: null, names: {}, pre: null, ver: null, bad: false };   // pre = 채팅 글에서 [공지로 올리기] {msg, title, body}

  const forMe = n => n.scope === "ALL" || (S.me && n.scope === S.me.code);
  const unread = () => S.items.filter(n => n.live && forMe(n) && !n.mine);
  async function load() {
    if (!sb()) return;
    const { data, error } = await sb().rpc("notice_list", { p_all: false });
    if (error) { if (missing(error)) { S.on = false; return; } throw error; }
    S.on = true; S.me = data && data.me || null; S.items = (data && data.items) || [];
    if (OPS.Auth && OPS.Auth.view) { const A = OPS.Auth; S.me = Object.assign({}, S.me, { code: A.dept, uid: A.uid, lead: A.head, owner: false }); S.items.forEach(n => { n.can_edit = n.scope === A.dept && (A.head || n.by_uid === A.uid); }); }   // 636: 서버는 대표 기준으로 준다
    try { G.dispatchEvent(new CustomEvent("ops:chatpins")); } catch (e) {}   // 띠 다시(「중요」와 한 묶음)
    try { G.dispatchEvent(new CustomEvent("ops:notices")); } catch (e) {}   // 커맨드 센터 [공지 n] 다시
    paint();
  }
  // 띠: 부서장 · OWNER가 올린 것 · 걸려 있는 것 · 내가 받는 것 · 아직 확인 안 한 것
  function band() {
    if (!S.on) return [];
    return unread().filter(n => n.lead).map(n => ({ id: "n:" + n.id, notice: true, label: String(n.title), at: Date.parse(n.at) || 0,
      title: (SC[n.scope] || "") + " 공지 — " + (n.by || "") + ". 누르면 공지를 열고 [확인했습니다]를 누를 수 있습니다." }));
  }
  function btn() {
    if (!S.on) return "";
    const n = unread().length;
    return `<button type="button" class="btn sm ntcbtn" data-ntcopen="1" aria-label="공지${n ? ` · 확인 안 한 공지 ${n}개` : ""}">공지${n ? ` <em class="ntcn">${n}</em>` : ""}</button>`;
  }

  // ---- 창 ----
  function dlg() {
    let d = document.getElementById("ntcDlg");
    if (!d) { d = document.createElement("dialog"); d.id = "ntcDlg"; d.className = "ntcdlg"; d.setAttribute("aria-label", "공지"); document.body.appendChild(d); }
    return d;
  }
  // [web] 2026-12-23 재검수 A8: 쓰던 공지를 지킨다 — 다시 그려도(남의 공지 · 저장 실패 · 칸 바꾸기) 같은 입력 칸을 그대로 옮겨 붙이고, 닫았다 열어도 쓰던 글이 남는다. [닫기]를 누르면 버린다
  const fEl = () => document.getElementById("ntcForm");
  const dirty = () => { const f = fEl(); return !!(S.edit && f && [...f.querySelectorAll("#ntcTitle,#ntcBody")].some(i => i.value !== i.defaultValue && i.value.trim())); };
  const dropOk = () => !dirty() || G.confirm("쓰던 공지가 있습니다. 지우고 새로 열까요?");
  const setEdit = (v, pre) => { S.edit = v; S.pre = pre || null; S.bad = false; const n = v && v !== "new" ? S.items.find(x => x.id === v) : null; S.ver = n ? n.edited || n.at || null : null; const f = fEl(); if (f) f.remove(); };
  function open(id) {
    if (!S.on) return;
    const d = dlg(); if (!dirty()) { S.msg = ""; setEdit(null); }
    if (id != null) { const n = S.items.find(x => String(x.id) === String(id)); S.tab = n ? (n.scope === "ALL" ? "all" : forMe(n) ? "mine" : "other") : S.tab; S.focus = +id; }
    if (!S.tab) S.tab = unread().some(n => n.scope !== "ALL") ? "mine" : "all";
    paint(); if (!d.open) d.showModal();
    if (S.focus) { const el = d.querySelector(`[data-ntc="${S.focus}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); S.focus = null; }
  }
  const scopesICanWrite = () => {
    const m = S.me; if (!m || !m.personal) return [];
    if (m.owner) return ["ALL", "FO", "HK", "FM", "MG"];
    return m.lead ? ["ALL", m.code] : [m.code];
  };
  function card(n) {
    const per = n.from ? `<span class="chip">${esc(md(n.from))} ~ ${esc(md(n.to))}</span>` : "";
    const ack = !n.live || n.off ? "" : n.mine ? `<span class="okline">✓ 확인함</span>` : forMe(n) ? `<button type="button" class="btn main sm" data-ntcack="${n.id}">확인했습니다</button>` : "";
    const ed = n.can_edit ? `<button type="button" class="btn sm" data-ntcedit="${n.id}">고치기</button> <button type="button" class="btn sm" data-ntcoff="${n.id}">내리기</button>` : "";
    const rd = n.reads != null ? `<button type="button" class="lnk" data-ntcreads="${n.id}">읽음 ${n.reads} / ${n.total}</button>` : "";
    const who = S.names[n.id];
    return `<article class="ntc${n.off || !n.live ? " past" : ""}" data-ntc="${n.id}"><div class="ntch"><span class="chip k">${esc(SC[n.scope] || n.scope)}</span>${per}<b data-noi18n>${esc(n.title)}</b></div>
      ${n.body ? `<p class="ntcb" data-noi18n>${esc(n.body)}</p>` : ""}
      <p class="sub"><span data-noi18n>${esc(n.by || "")}</span> · ${esc(hm(n.at))}${n.edited ? " · 고침" : ""}${n.off ? " · 내림" : !n.live ? " · 기간 끝남" : ""}${rd ? " · " + rd : ""}</p>
      ${who ? `<p class="sub ntcw" data-noi18n>확인: ${who.length ? who.map(w => esc(w.name || "이름 없음") + (w.personal ? "" : "(공용 계정)") + " " + esc(hm(w.at))).join(" · ") : "아직 없음"}</p>` : ""}
      ${ack || ed ? `<div class="acts">${ack}${ed}</div>` : ""}</article>`;
  }
  function form() {
    const sc = scopesICanWrite(); if (!sc.length) return "";
    const e = S.edit && S.edit !== "new" ? S.items.find(x => x.id === S.edit) : null;
    const P = !e && S.pre;
    const v = e || { scope: !P && S.tab === "all" && sc.includes("ALL") ? "ALL" : (S.me && sc.includes(S.me.code) ? S.me.code : sc[0]), title: P ? P.title : "", body: P ? P.body : "", from: null, to: null };
    const opts = (e && !sc.includes(e.scope) ? [e.scope] : []).concat(sc);
    const canPer = !!(S.me && (S.me.lead || S.me.owner));
    return `<form id="ntcForm" class="ntcf"><h3>${e ? "공지 고치기" : P ? "채팅 글을 공지로 올리기" : "새 공지"}</h3>${P ? `<p class="sub">채팅 글과 이어집니다. 제목 · 내용은 고쳐도 됩니다.</p>` : ""}
      <label class="f">받는 곳<select id="ntcScope">${opts.map(s => `<option value="${s}" ${s === v.scope ? "selected" : ""}>${esc(SC[s])}${s === "ALL" ? "(모든 부서)" : " 부서"}</option>`).join("")}</select></label>
      <label class="f">제목<input id="ntcTitle" maxlength="80" required value="${esc(v.title)}" placeholder="예: 12/20 1층 로비 공사"></label>
      <label class="f">내용<textarea id="ntcBody" maxlength="2000" rows="4" placeholder="오래 둘 안내를 적습니다">${esc(v.body)}</textarea></label>
      ${canPer ? `<label class="chk"><input type="checkbox" id="ntcPer" ${v.from ? "checked" : ""}> 기간 공지(끝날 다음 날 저절로 내려감)</label>
      <div class="ntcper" ${v.from ? "" : "hidden"}><label class="f">시작일<input type="date" id="ntcFrom" value="${esc(v.from || today())}"></label><label class="f">끝날<input type="date" id="ntcTo" value="${esc(v.to || today())}"></label></div>` : ""}
      <p class="sub hint">손님 이름 · 연락처 · 카드 정보는 적지 마세요. 근무 교대로 넘길 일은 [근무 끝] 인수인계에 — 공지는 오래 둘 내용입니다.</p>
      <div class="acts"><button type="submit" class="btn main">${S.bad ? "다시 보내기" : e ? "고친 내용 올리기" : "공지 올리기"}</button><button type="button" class="btn" data-ntccancel="1">닫기</button></div></form>`;
  }
  function paint() {
    const d = document.getElementById("ntcDlg"); if (!d) return;
    const L = S.tab === "past" ? (S.past || []) : S.items.filter(n => S.tab === "all" ? n.scope === "ALL" : S.tab === "mine" ? (S.me && n.scope === S.me.code) : n.scope !== "ALL" && !(S.me && n.scope === S.me.code));
    const cnt = k => S.items.filter(n => k === "all" ? n.scope === "ALL" : k === "mine" ? (S.me && n.scope === S.me.code) : n.scope !== "ALL" && !(S.me && n.scope === S.me.code)).length;
    const mineName = S.me ? (SC[S.me.code] || "우리") + " 부서" : "우리 부서";
    const tabs = [["all", "전체 공지"], ["mine", mineName], ["other", "다른 부서"], ["past", "지난 공지"]];
    const canWrite = scopesICanWrite().length > 0;
    const old = S.edit ? fEl() : null, ae = document.activeElement, foc = old && ae && old.contains(ae) ? ae : null, sel = foc && /^(TEXTAREA|INPUT)$/.test(foc.tagName) && foc.type !== "date" && foc.type !== "checkbox" ? [foc.selectionStart, foc.selectionEnd] : null;
    d.innerHTML = `<div class="ntcw0"><div class="ntctop"><h2>공지</h2><button type="button" class="x" data-ntcx="1" aria-label="닫기">×</button></div>
      <div class="chips" role="group" aria-label="공지 칸">${tabs.map(([k, t]) => `<button type="button" data-ntctab="${k}" aria-pressed="${S.tab === k}">${esc(t)}${k !== "past" ? ` ${cnt(k)}` : ""}</button>`).join("")}</div>
      <div class="msg" role="status"${S.msg ? "" : " hidden"}>${esc(S.msg)}</div>
      ${S.edit ? form() : canWrite && S.tab !== "past" ? `<p><button type="button" class="btn sm" data-ntcnew="1">+ 새 공지</button>${S.tab === "other" ? ` <span class="sub">다른 부서 공지는 보기만 합니다.</span>` : ""}</p>` : S.me && !S.me.personal ? `<p class="sub">공용 계정은 공지를 읽고 [확인했습니다]만 누릅니다(누가 확인했는지는 계정 이름으로만 남습니다).</p>` : ""}
      ${S.tab === "past" && S.past == null ? `<p class="sub">불러오는 중…</p>` : L.length ? L.map(card).join("") : `<div class="empty">${S.tab === "past" ? "지난 공지가 없습니다." : "걸려 있는 공지가 없습니다."}</div>`}</div>`;
    const nw = old && fEl(); if (nw) { old.querySelector("[type=submit]").textContent = nw.querySelector("[type=submit]").textContent; nw.replaceWith(old); if (foc) { try { foc.focus({ preventScroll: true }); if (sel) foc.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  }
  const rpc = async (fn, args, d) => { const { data, error } = await sb().rpc(fn, args); if (error) { const x = new Error(kmsg(error, d)); x.raw = (error.code || "") + " " + (error.message || ""); throw x; } return data; };
  async function act(fn) { if (S.busy) return; S.busy = true; try { await fn(); } catch (e) { S.msg = e.message || "처리하지 못했습니다."; } finally { S.busy = false; } await load().catch(() => {}); paint(); }

  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-ntcopen],[data-ntcx],[data-ntctab],[data-ntcnew],[data-ntccancel],[data-ntcack],[data-ntcedit],[data-ntcoff],[data-ntcreads]"); if (!t) return;
    const ds = t.dataset;
    if (ds.ntcopen) { open(ds.ntcopen === "1" ? undefined : ds.ntcopen); return; }   // 결정 367 = 가: 커맨드 센터 공지 탭 줄 = 그 공지로
    if (ds.ntcx) { const d = document.getElementById("ntcDlg"); if (d) d.close(); return; }
    if (ds.ntctab) { S.tab = ds.ntctab; if (!dirty()) { setEdit(null); S.msg = ""; } if (S.tab === "past") { S.past = null; rpc("notice_list", { p_all: true }, "지난 공지를 불러오지 못했습니다.").then(r => { S.past = (r && r.items || []).filter(n => n.off || !n.live); paint(); }, er => { S.msg = er.message; S.past = []; paint(); }); } paint(); return; }
    if (ds.ntcnew) { setEdit("new"); S.msg = ""; paint(); const i = document.getElementById("ntcTitle"); if (i) i.focus(); return; }
    if (ds.ntccancel) { setEdit(null); S.msg = ""; paint(); return; }
    if (ds.ntcedit) { if (!dropOk()) return; setEdit(+ds.ntcedit); S.msg = ""; paint(); return; }
    if (ds.ntcack) { const id = +ds.ntcack; act(async () => { await rpc("notice_ack", { p_id: id }, "확인을 남기지 못했습니다."); S.msg = "✓ 확인했습니다 — 공지를 쓴 사람 · 부서장이 확인한 것을 봅니다"; }); return; }
    if (ds.ntcoff) { const id = +ds.ntcoff, n = S.items.find(x => x.id === id); if (!G.confirm(`「${n ? n.title : "이 공지"}」를 내립니다. 내린 공지는 「지난 공지」에 남습니다.`)) return; act(async () => { await rpc("notice_off", { p_id: id }, "내리지 못했습니다."); S.msg = "✓ 공지를 내렸습니다 — 「지난 공지」에 남습니다"; }); return; }
    if (ds.ntcreads) { const id = +ds.ntcreads; rpc("notice_reads_of", { p_id: id }, "확인한 사람을 불러오지 못했습니다.").then(r => { S.names[id] = r || []; paint(); }, er => { S.msg = er.message; paint(); }); return; }
  });
  document.addEventListener("change", e => { if (e.target && e.target.id === "ntcPer") { const p = document.querySelector("#ntcDlg .ntcper"); if (p) p.hidden = !e.target.checked; } });
  document.addEventListener("submit", e => {
    if (!e.target || e.target.id !== "ntcForm") return; e.preventDefault();
    const v = id => (document.getElementById(id) || {}).value || "";
    const per = document.getElementById("ntcPer"), withP = !!(per && per.checked);
    const sc = v("ntcScope"), id = S.edit && S.edit !== "new" ? S.edit : null;
    const args = { p_id: id, p_scope: sc, p_title: v("ntcTitle"), p_body: v("ntcBody"), p_from: withP ? v("ntcFrom") : null, p_to: withP ? v("ntcTo") : null, p_msg: !id && S.pre ? S.pre.msg : null };
    if (!args.p_title.trim()) { S.msg = "제목을 적어 주세요."; paint(); return; }
    // 판 확인(결정 355, DB 규칙 0089): 고칠 때 이 화면이 읽은 판(고친 시각, 없으면 쓴 시각)을 함께 보냄 → 그 사이 남이 고쳤으면 서버가 거절("그 사이 ○○님이 고쳤습니다 …") · 목록은 새 내용으로 다시 읽음
    const cur = id ? S.items.find(x => x.id === id) : null; if (cur) args.p_ver = S.ver || cur.edited || cur.at || null;   // 판 = 고치기를 연 때의 것(쓰는 동안 목록이 다시 읽혀도 그대로)
    act(async () => { try { await put(); } catch (er) {
        const conf = /^40001/.test(er.raw || ""); S.bad = true; S.msg = conf ? er.message + " 쓰던 글은 그대로 있습니다. 아래 목록의 새 내용을 본 뒤 [다시 보내기]를 누르면 내 글로 바뀝니다." : "저장 안 됨 · 쓰던 글은 그대로 있습니다. [다시 보내기]를 누르세요. (" + (er.message || "연결 확인") + ")";
        await load().catch(() => {}); if (conf) { const n = S.items.find(x => x.id === id); if (n) S.ver = n.edited || n.at || null; } } });
    async function put() {
      try { await rpc("notice_put", args, "공지를 올리지 못했습니다."); }
      // 0089 전 서버(p_ver 인자 없음): 판 없이 다시(지금처럼)
      catch (er) { if (!("p_ver" in args) || !/Could not find the function|PGRST202/.test(er && er.raw || "")) throw er; delete args.p_ver; await rpc("notice_put", args, "공지를 올리지 못했습니다."); }
      setEdit(null); S.tab = sc === "ALL" ? "all" : (S.me && sc === S.me.code ? "mine" : "other");
      S.msg = `✓ ${id ? "고친 공지를 올렸습니다" : "공지를 올렸습니다"} — 받는 곳: ${SC[sc]}${sc === "ALL" ? "(모든 부서)" : " 부서"}. 받은 사람이 [확인했습니다]를 누르면 읽음 수가 올라갑니다`; }
  });

  // ---- 2026-12-28 결정 580: 로그인 뒤 공지 팝업(동의서와 따로). 아직 확인하지 않은 내 몫 공지를 창 하나로 → [확인했습니다] 1번 = 보인 공지마다 notice_ack(계정 · 시각) → 다른 기기에서도 다시 안 뜸
  //   처음 불러온 것만(근무 중 새로 온 공지는 지금처럼 띠 · 탭). 내가 쓴 공지는 뺀다. [나중에]로 닫으면 이 로그인에서는 다시 띄우지 않고 다음 로그인 때 다시 뜬다(web/auth.js lock이 ops.ntcPop을 지움).
  //   고친 공지: 서버가 확인 기록을 그대로 두므로(0087 notice_put) 이미 확인한 사람에게 다시 뜨지 않는다.
  //   겹치지 않게: 로그인 판(동의서 · PIN 바꾸기 · 잠금 · 로딩) · 다른 창 · 글 쓰는 중 · 열린 긴급이 있으면 기다린다. 보이는 동안 긴급이 오면 닫았다가 끝난 뒤 다시 보인다(긴급 띠를 가리지 않게)
  const POP = { ids: null, t: 0, busy: false, err: false };
  const pEn = () => document.documentElement.lang === "en";
  const popEl = () => document.getElementById("ntcPop");
  const popL = () => unread().filter(n => POP.ids && POP.ids.has(n.id));
  const later = v => { try { if (v) sessionStorage.setItem("ops.ntcPop", v); return sessionStorage.getItem("ops.ntcPop") || ""; } catch (e) { return ""; } };
  const uidMe = () => (OPS.Auth && OPS.Auth.uid) || "";
  const popSos = () => document.body.classList.contains("sos-on") || !!document.getElementById("sospick");
  const seen = x => !!(x && x.getClientRects().length);
  function popFree() {
    const g = document.getElementById("gate"), k = document.getElementById("lock"), a = document.activeElement;
    return !document.hidden && !seen(g) && !seen(k) && !popSos() && !document.querySelector("dialog[open]") && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function popDraw() {
    const d = popEl(), L = popL(); if (!d) return;
    const e = pEn(), W = (k, x) => e ? x : k, sc = { ALL: "All staff", FO: "Front", HK: "Housekeeping", FM: "Engineering", MG: "Management" };
    d.innerHTML = `<div class="ntcp0" data-noi18n><h2 id="ntcPopT" tabindex="-1">${W("공지", "Notices")} ${L.length}</h2><div class="ntcpl" tabindex="0" role="group" aria-labelledby="ntcPopT">${L.map(n => `<article class="ntc"><div class="ntch"><span class="chip k">${esc(e ? sc[n.scope] || n.scope : SC[n.scope] || n.scope)}</span>${n.from ? `<span class="chip">${esc(md(n.from))} ~ ${esc(md(n.to))}</span>` : ""}<b>${esc(n.title)}</b></div>${n.body ? `<p class="ntcb">${esc(n.body)}</p>` : ""}<p class="sub">${esc(n.by || "")} · ${esc(hm(n.at))}</p></article>`).join("")}</div>
      ${POP.err ? `<p class="ntcpe" role="alert">${W("확인을 저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.", "Not saved. Check the internet and tap again.")}</p>` : ""}
      <div class="ntcpa"><button type="button" class="btn main" data-ntcpok="1"${POP.busy ? " disabled" : ""}>${POP.busy ? W("저장 중…", "Saving…") : W("확인했습니다", "I have read this")}</button><button type="button" class="btn" data-ntcplater="1"${POP.busy ? " disabled" : ""}>${W("나중에", "Later")}</button></div></div>`;
  }
  function popTick() {
    clearTimeout(POP.t); if (!POP.ids) return;
    const d = popEl(), on = !!(d && d.open);
    if (!POP.busy && !popL().length) { if (on) d.close(); POP.ids = null; return; }   // 모두 확인했거나 그사이 내려감
    if (on && popSos()) d.close();
    else if (!on && popFree()) {
      const x = d || document.body.appendChild(Object.assign(document.createElement("dialog"), { id: "ntcPop", className: "ntcdlg ntcpop" }));
      if (!d) { x.setAttribute("aria-labelledby", "ntcPopT"); x.addEventListener("close", () => { if (!popSos()) try { G.dispatchEvent(new Event("ops:ntcpop")); } catch (er) {} }); x.addEventListener("cancel", ev => { ev.preventDefault(); if (!POP.busy) popLater(); }); }
      popDraw(); x.showModal(); const h = document.getElementById("ntcPopT"); if (h) h.focus();
    }
    POP.t = setTimeout(popTick, 400);
  }
  function popLater() { const d = popEl(); POP.ids = null; clearTimeout(POP.t); later(uidMe()); if (d && d.open) d.close(); }
  async function popOk() {
    if (POP.busy) return; POP.busy = true; POP.err = false; const L = popL(); popDraw();
    const r = await Promise.all(L.map(n => rpc("notice_ack", { p_id: n.id }, "").then(() => { n.mine = true; return true; }, () => false)));
    POP.busy = false; POP.err = r.includes(false); if (POP.err) popDraw();
    popTick(); load().catch(() => {});   // 띠 · 탭 숫자
  }
  function popStart() {
    if (POP.ids || later() === uidMe() || (OPS.Auth && OPS.Auth.view)) return;
    const ids = unread().filter(n => n.by_uid !== uidMe()).map(n => n.id); if (!ids.length) return;
    POP.ids = new Set(ids); popTick();
  }
  document.addEventListener("click", e => { const t = e.target.closest && e.target.closest("[data-ntcpok],[data-ntcplater]"); if (!t) return; if (t.dataset.ntcpok) popOk(); else popLater(); });

  function mount() {
    if (!sb() || !OPS.Auth) return;
    load().then(() => {
      if (S.on && !S.ch) popStart();
      if (!S.on || S.ch) return;
      try { S.ch = OPS.rtChannel(sb(), "notices", c => c.on("postgres_changes", { event: "*", schema: "public", table: "notices" }, () => load().catch(() => {})), why => why === "sub" ? null : load(), { ok: 300e3 }); } catch (e) {}
    }).catch(() => {});
  }
  // 채팅 글 → 공지(결정 345 "「중요」 고정을 공지로 넓힘" — 직원 눈에는 「공지」 하나): 받는 곳 기본 = 내 부서, 제목 = 글 앞부분, 내용 = 글 전체
  function compose(m) {
    if (!S.on || !m) return false;
    const body = String(m.body || "").trim(), t = body.replace(/\s+/g, " ").slice(0, 80);
    if (!dropOk()) { const d0 = dlg(); if (!d0.open) d0.showModal(); return true; }
    setEdit("new", { msg: +m.id, title: t, body }); S.tab = "mine"; S.msg = "";
    const d = dlg(); paint(); if (!d.open) d.showModal(); return true;
  }
  const canWrite = () => S.on && scopesICanWrite().length > 0;
  const ofMsg = id => S.items.find(n => n.msg === +id && n.live) || null;   // 이 채팅 글로 만든 걸린 공지
  const list = () => { const U = new Set(unread().map(n => n.id)); return S.items.filter(n => n.live && forMe(n)).map(n => ({ id: n.id, title: n.title, scopeName: SC[n.scope] || "", by: n.by || "", unread: U.has(n.id) })); };   // 결정 367 = 가: 커맨드 센터 공지 탭(읽기만)
  OPS.Notices = { band, btn, open, load, compose, canWrite, ofMsg, list, state: () => ({ on: S.on, n: S.items.length, unread: unread().length, me: S.me }) };
  G.OPS_NOTICE = { mount };
})(typeof window !== "undefined" ? window : globalThis);
