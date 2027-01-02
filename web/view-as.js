/* [web] 2027-01-01 대표 지시 636 「직원 화면 보기」(원문 · 결정은 CLAUDE.md, 조사 docs/직원화면-보기-636.md)
   SYSTEM OWNER가 책임자 · 부서장 · 하우스맨 · 룸메이드 화면을 그대로 본다. 보기만 — 눌러도 저장되지 않는다.
   - 고르면 이 탭에만 적고(sessionStorage ops.as) 새로 연다. web/auth.js가 계정을 만든 직후 apply()가 OPS.Auth를 그 직원 값으로 바꾼다
     → 화면의 권한 판정은 모두 OPS.Auth를 보므로 단추마다 고치지 않는다. 서버에서 읽은 역할이 super_admin일 때만(아니면 지우고 끝)
   - 저장 막기는 한 곳: 서버로 나가는 요청(fetch). 읽기로 확인한 것(READ)만 지나가고 나머지는 모두 막는다 → 새 저장 기능도 저절로 막힘.
     새 "읽기" 함수를 만들면 READ에 더한다(빠지면 보는 중에만 빈 칸 — tools/qa/view-as-test.js가 알려 줌)
   - 이 기기 설정(localStorage)은 보는 동안 메모리에만. 서버 권한은 OWNER 그대로라 여기서 권한이 늘어나는 일은 없다 */
(function (G) {
  const KEY = "ops.as", CFG = G.OPS_CONFIG || {}, MSG = "보는 중이라 저장되지 않았습니다";
  const READ = new Set(("ops_login_cfg audit_list audit_logins audit_mine chat_need chat_ref_status chat_dict_preview chat_sos_list clean_sheet_done noshow_resold door_pw_can door_pw_list"
    + " guest_board guest_contacts guest_first_can guest_get guest_heavy guest_list guest_log_list guest_note_board guest_recon guest_search linen_loss_list notice_list notice_reads_of"
    + " minor_form minor_get papa_can papa_get papa_list papa_pick_list parcel_find parcel_list parcel_photo parcel_room push_coverage push_my_subs resv_book settle_clean_read settle_sheet_checks settle_sheet_fails settle_sheet_parts settle_sheet_read"
    + " stock_chat_status stock_moves_list").split(" "));
  const QUIET = /\/rpc\/(chat_read|audit_note|push_\w+|clean_make_seen)\b|functions\/v1\/(push-send|chat-ai)\b/;   // 사람이 누른 것이 아니라 화면이 저절로 보내는 것 — 막되 안내는 안 띄움
  // 요청 하나를 지나가게 할까(시험이 그대로 부름). m = GET · POST …, u = 주소, body = 보낸 글
  function pass(m, u, body) {
    m = String(m || "GET").toUpperCase(); const p = String(u).replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0];
    if (/^\/auth\/v1\//.test(p)) return m === "GET" || /^\/auth\/v1\/(token|logout)$/.test(p);   // 로그인 유지 · 나가기(PIN · 계정 바꾸기는 막음)
    if (/^\/functions\/v1\//.test(p)) { if (p !== "/functions/v1/staff-admin" || m !== "POST") return false; try { return JSON.parse(body).action === "list"; } catch (e) { return false; } }
    if (m === "GET" || m === "HEAD") return true;
    const r = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(p); return m === "POST" && !!r && READ.has(r[1]);
  }

  const SS = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} } };
  let pick = null; try { pick = JSON.parse(SS.get(KEY) || "null"); } catch (e) {}
  if (pick && !SS.get("ops-auth-" + CFG.env)) { SS.set(KEY, null); pick = null; }   // 로그인이 풀렸으면 보는 중도 끝
  let on = !!(pick && pick.k), label = "", real = null, lastTap = 0;
  const $ = id => document.getElementById(id), esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- 막기(보는 중일 때만 끼운다) ----------
  const F0 = G.fetch, P = G.Storage && Storage.prototype, S0 = P && { g: P.getItem, s: P.setItem, r: P.removeItem }, C0 = G.HTMLAnchorElement && HTMLAnchorElement.prototype.click;
  const M = new Map(); let LS = null; try { LS = G.localStorage; } catch (e) {}
  function guardOn() {
    G.fetch = async function (i, o) {
      const req = typeof i === "object" && i && "url" in i, u = req ? i.url : String(i), m = (o && o.method) || (req && i.method) || "GET";
      if (!on || !CFG.supabaseUrl || !new URL(u, location.href).href.startsWith(CFG.supabaseUrl)) return F0.apply(G, arguments);
      if (pass(m, u, o && o.body)) return F0.apply(G, arguments);
      if (!QUIET.test(u)) hit();
      return new Response(JSON.stringify({ code: "42501", message: MSG, error: MSG }), { status: 403, headers: { "Content-Type": "application/json" } });
    };
    if (P) {
      P.getItem = function (k) { return on && this === LS && M.has(String(k)) ? M.get(String(k)) : S0.g.call(this, k); };
      P.setItem = function (k, v) { if (on && this === LS) M.set(String(k), String(v)); else S0.s.call(this, k, v); };
      P.removeItem = function (k) { if (on && this === LS) M.set(String(k), null); else S0.r.call(this, k); };
    }
    if (C0) HTMLAnchorElement.prototype.click = function () { if (on && this.hasAttribute("download")) { hit("보는 중에는 파일을 내려받지 않습니다"); return; } return C0.call(this); };   // CSV · 엑셀(내려받은 기록을 남길 수 없으므로)
    const noFile = e => { if (!on) return; const t = e.target, f = t && t.matches && t.matches('input[type="file"]'); if (!f && !(e.type === "drop" && e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files"))) return; e.preventDefault(); e.stopImmediatePropagation(); if (f) try { t.value = ""; } catch (x) {} hit("보는 중에는 파일을 올리지 않습니다"); };   // 사진 · 엑셀 · 예약표
    ["click", "change", "input", "drop"].forEach(t => G.addEventListener(t, noFile, true));
    ["pointerdown", "keydown"].forEach(t => document.addEventListener(t, e => { if (e.isTrusted !== false) lastTap = Date.now(); }, true));
    document.addEventListener("click", e => { const a = on && e.target.closest && e.target.closest("a[download]"); if (a) { e.preventDefault(); e.stopPropagation(); hit("보는 중에는 파일을 내려받지 않습니다"); } }, true);
  }
  if (on) guardOn();
  function end() { on = false; SS.set(KEY, null); if (real && G.OPS) G.OPS.Auth = real; }   // 로그아웃 · 자동 잠금(web/auth.js lock)이 부름 — 그 뒤는 평소 로그아웃 그대로

  // ---------- 누구 화면 ----------
  const B = { main: "본관", annex: "신관" }, DN = { FO: "프론트", HK: "키핑", FM: "시설" }, ROLE = { lead: "책임자", head: "부서장", hm: "하우스맨", mg: "매니저" };
  const TT = { FO: { lead: "총괄매니저", head: "총괄 팀장", mg: "매니저" }, FM: { lead: "시설 매니저", head: "시설 팀장", mg: "시설 매니저" }, HK: { lead: "하우스맨", hm: "하우스맨" } };
  const NOBODY = "00000000-0000-0000-0000-000000000000", isMaid = t => (G.OPS && G.OPS.isMaidTitle ? G.OPS.isMaidTitle(t) : /^룸메이드( 간편)?$/.test(String(t || "").trim()));
  // OWNER 계정 A → 보려는 직원 계정(못 만들면 null = 대표 화면). 등급은 사람이 아니라 직급으로(그 직함인 직원이 없어도 봄)
  async function build(k, A, sb) {
    const base = { kind: "personal", owner: false, head: false, lead: false, admin: false, role: "staff", mustChangePin: false, hbKnown: true, homeB: "", view: true, lock: A.lock, changePin: () => hit(), login_id: "" };
    const t = String(k).split("|"), d = t[0];
    if (d === "M") {
      const { data: p } = await sb.from("profiles").select("user_id, name, title, home_b, role, active, departments(code)").eq("user_id", t[1]).maybeSingle();
      if (!p || !p.active || p.role !== "staff" || !p.departments || p.departments.code !== "HK" || !isMaid(p.title)) return null;
      return [Object.assign(base, { uid: p.user_id, name: p.name, title: p.title, dept: "HK", deptName: DN.HK, allowed: ["HK"], homeB: p.home_b || "" }), `${String(p.title).trim()} · ${p.name}`];
    }
    const g = t[1], b = t[2] || ""; if (!DN[d] || !ROLE[g] || (d === "HK") !== !!B[b] || !(TT[d][g] || g === "head")) return null;
    const n = `${DN[d]}${b ? " " + B[b] : ""} ${ROLE[g]}`;
    return [Object.assign(base, { uid: NOBODY, name: n, title: TT[d][g] || B[b] + " 하우스키핑 팀장", dept: d, deptName: DN[d], allowed: [d], homeB: b }, g === "head" ? { head: true, admin: true, role: "dept_admin" } : g === "lead" ? { lead: true } : {}), n];
  }
  // web/auth.js setSession · settle/settle-store.js가 계정을 만든 직후 부른다. 돌려주는 값 = 이 화면이 쓸 계정
  async function apply(A, sb) {
    if (!on) return A;
    let r = null; try { r = A && A.owner && A.kind === "personal" ? await build(pick.k, A, sb) : null; } catch (e) {}
    if (!r) { on = false; SS.set(KEY, null); return A; }
    real = A; label = r[1]; if (document.body) bar(); else document.addEventListener("DOMContentLoaded", bar);
    return r[0];
  }
  function go(k) {
    const back = pick && pick.back || { h: location.hash, v: SS.get("ops.view") };
    SS.set(KEY, JSON.stringify({ k, back })); SS.set("ops.view", null);
    const d = k.split("|")[0]; history.replaceState(null, "", location.pathname + location.search + "#" + (d === "M" ? "hk" : d.toLowerCase())); location.reload();
  }
  function exit() {
    const b = (pick && pick.back) || {}; end(); SS.set("ops.view", b.v || null); G.OPS_LEAVING = true;
    if (/\/(settle|na)\//.test(location.pathname)) { location.replace("../" + (b.h || "")); return; }
    history.replaceState(null, "", location.pathname + location.search + (b.h || "")); location.reload();
  }

  // ---------- 늘 보이는 띠 ----------
  const CSS = `#vwbar{position:fixed;top:0;left:0;right:0;z-index:960;display:flex;align-items:center;gap:8px 12px;padding:6px 16px;height:58px;box-sizing:border-box;background:#1D1D1F;color:#fff;border-bottom:3px solid #E0A93B;font:500 14px var(--font-ui,inherit)}
.has-envstrip #vwbar{top:32px}#vwbar.hit{background:#4A3300}#vwbar .eye{width:22px;height:22px;flex:none}
#vwbar button,.vwin button{min-height:44px;padding:0 14px;border-radius:10px;border:0;background:#fff;color:#1D1D1F;font:700 14px var(--font-ui,inherit);cursor:pointer;white-space:nowrap}
#vwbar .who{flex:1 1 0;min-width:0;text-align:left;padding:0 4px;background:none;color:#fff;line-height:1.3}#vwbar .who b{display:block;font-size:16px;overflow:hidden;text-overflow:ellipsis}#vwbar small{display:block;font-size:13px;font-weight:500;color:#D9D9DC;overflow:hidden;text-overflow:ellipsis}#vwbar.hit small{color:#FFD98A;font-weight:700}
#vwbar button:focus-visible,.vwin button:focus-visible{outline:3px solid #E0A93B;outline-offset:2px}
body.vw{padding-top:58px!important;--vwt:58px}body.vw.has-envstrip{padding-top:90px!important;--vwt:90px}
body.vw header,html.hd-tall body.vw .openbar,body.vw .fsh,body.vw #sosbar{top:var(--vwt)}body.vw .openbar{top:calc(var(--hh,0px) + var(--vwt))}
body.vw .side.side{top:var(--vwt)}body.vw.hasrail .rail:not([hidden]),body.vw .sv7-rail{top:var(--vwt)}
.vwin{display:flex;align-items:center;gap:8px;margin:-18px -18px 14px;padding:6px 64px 6px 14px;background:#1D1D1F;color:#fff;border-bottom:3px solid #E0A93B;font:600 13px var(--font-ui,inherit)}.vwin span{flex:1;min-width:0}
.vwp{margin:4px 0 14px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink)}.vwp h4{margin:0;font-size:15px}.vwp p{margin:2px 0 8px;font-size:13px;color:var(--muted)}
.vwr{display:flex;align-items:center;gap:6px;padding:5px 0;border-top:1px solid var(--hair,var(--line))}.vwr>span{flex:0 0 44px;font-size:13px;font-weight:700;line-height:1.3;word-break:keep-all}.vwr>div{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.vwp button{min-height:44px;padding:0 8px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:600 14px var(--font-ui,inherit);cursor:pointer}
.vwp .vwm{width:100%;display:flex;align-items:center;gap:8px;margin-top:6px;text-align:left}.vwm b{overflow-wrap:anywhere}.vwm em{font-style:normal;font-size:12px;border:1px solid var(--line);border-radius:6px;padding:1px 6px;white-space:nowrap}.vwm i{margin-left:auto;font-style:normal;color:var(--muted);font-weight:500;font-size:13px;white-space:nowrap}
#vwpop{position:fixed;z-index:959;top:var(--vwt);left:0;width:min(340px,100vw);max-height:calc(100dvh - var(--vwt));overflow-y:auto;box-sizing:border-box;padding:10px;background:var(--bg);border:1px solid var(--line);box-shadow:0 12px 32px rgb(0 0 0/.3)}#vwpop .vwp{margin:0}
@media(max-width:600px){#vwbar{padding:6px 10px;gap:6px}#vwbar .eye{display:none}#vwbar .who b{font-size:15px}#vwbar small{font-size:12px}#vwbar .back{padding:0 10px}}`;
  const css = () => { if (!$("vwcss")) { const s = document.createElement("style"); s.id = "vwcss"; s.textContent = CSS; document.head.appendChild(s); } };
  const OFF = "눌러도 저장되지 않습니다"; let note = OFF, nt = 0;
  function bar() {
    css(); document.body.classList.add("vw"); let b = $("vwbar");
    if (!b) { b = document.createElement("div"); b.id = "vwbar"; b.setAttribute("role", "status"); b.dataset.noi18n = ""; document.body.prepend(b); watchDlg(); }
    b.classList.toggle("hit", note !== OFF);
    b.innerHTML = `<svg class="eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><button type="button" class="who" data-vwo="1" aria-expanded="${!!$("vwpop")}" aria-label="보는 중 ${esc(label)}. 다른 화면 고르기"><b>보는 중 · ${esc(label)} ▾</b><small>${esc(note)}</small></button><button type="button" class="back" data-vwx="1">원래 화면으로</button>`;
    dlgRow();
  }
  function hit(t) {   // 방금 누른 것이 막혔을 때만(화면이 저절로 보낸 것은 조용히)
    if (!on || (!t && Date.now() - lastTap > 4000)) return; note = t || "방금 누른 것은 저장되지 않았습니다"; if ($("vwbar")) bar(); clearTimeout(nt); nt = setTimeout(() => { note = OFF; if (on && $("vwbar")) bar(); }, 8000);
  }
  // 창(dialog)이 열리면 위 띠는 눌리지 않는다 → 창 맨 위에도 한 줄
  function dlgRow() {
    document.querySelectorAll("dialog[open]").forEach(d => { const h = d.querySelector(".dlg") || d; let x = d.querySelector(".vwin"); if (!x) { x = document.createElement("div"); x.className = "vwin"; x.dataset.noi18n = ""; h.prepend(x); } const t = note === OFF ? "보는 중 · 저장되지 않습니다" : note; if (x.dataset.t !== t) { x.dataset.t = t; x.innerHTML = `<span>${esc(t)}</span><button type="button" data-vwx="1">원래 화면으로</button>`; } });
  }
  function watchDlg() { new MutationObserver(L => { if (on && L.some(m => m.target.closest && m.target.closest("dialog") || [...m.addedNodes].some(n => n.nodeName === "DIALOG"))) dlgRow(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] }); }

  // ---------- 고르는 곳(메뉴 서랍의 부서 아래 · 보는 중이면 띠를 눌러서) ----------
  const Q = { open: false, L: null, err: "" };
  async function people() {
    const O = G.OPS; Q.err = "";
    try {
      const { data, error } = await O.SB.from("profiles").select("user_id, name, title, clean_name, home_b, role, active, departments(code)").eq("active", true); if (error) throw error;
      const n = u => (O.asgCount ? O.asgCount({ uid: u.user_id, name: u.name, clean: u.clean_name || "" }) : 0);
      Q.L = (data || []).filter(u => u.active && u.role === "staff" && u.departments && u.departments.code === "HK" && isMaid(u.title)).map(u => ({ id: u.user_id, name: u.name, ez: !/^룸메이드$/.test(String(u.title).trim()), b: B[u.home_b] || "담당 동 없음", n: n(u) })).sort((a, b) => !!b.n - !!a.n || a.b.localeCompare(b.b) || a.name.localeCompare(b.name));
    } catch (e) { Q.L = null; Q.err = "직원 목록을 읽지 못했습니다. 다시 눌러 주세요."; }
  }
  function html() {
    const ch = (k, t) => `<button type="button" data-vw="${esc(k)}">${esc(t)}</button>`, row = (h, d, b, gs) => `<div class="vwr" role="group" aria-label="${h}"><span>${h}</span><div>${gs.map(g => ch([d, g].concat(b || []).join("|"), ROLE[g])).join("")}</div></div>`;
    return `<section class="vwp" data-noi18n=""><h4>직원 화면 보기</h4><p>보기만 합니다. 눌러도 저장되지 않습니다.</p>${row("프론트", "FO", "", ["lead", "head", "mg"])}${row("키핑 본관", "HK", "main", ["lead", "head", "hm"])}${row("키핑 신관", "HK", "annex", ["lead", "head", "hm"])}${row("시설", "FM", "", ["lead", "head", "mg"])}
      <div class="vwr" style="display:block"><button type="button" class="vwm" data-vwl="1" aria-expanded="${Q.open}"><b>룸메이드</b><i>${Q.open ? "접기" : "직원 고르기"}</i></button>${!Q.open ? "" : Q.err ? `<p role="alert">${esc(Q.err)}</p>` : !Q.L ? "<p>불러오는 중…</p>" : !Q.L.length ? "<p>룸메이드 계정이 없습니다.</p>"
      : Q.L.map(u => `<button type="button" class="vwm" data-vw="M|${esc(u.id)}"><b>${esc(u.name)}</b>${u.ez ? "<em>간편</em>" : ""}<i>${esc(u.b)} · ${u.n ? "오늘 " + u.n + "실" : "오늘 배정 없음"}</i></button>`).join("")}</div></section>`;
  }
  function draw() { const p = $("vwpop"), m = $("vwmenu"); if (p) p.innerHTML = html(); if (m) m.innerHTML = html(); }
  function mount() {   // 앱이 다 뜬 뒤(web/auth.js afterApp). 대표 화면일 때만 서랍에 넣는다
    const A = G.OPS && G.OPS.Auth, r = $("roles"); if (on || !A || !A.owner || A.kind !== "personal" || !r || $("vwmenu")) return;
    css(); const s = document.createElement("div"); s.id = "vwmenu"; r.after(s); draw();
  }
  document.addEventListener("click", async e => {
    const t = e.target.closest && e.target.closest("[data-vw],[data-vwl],[data-vwx],[data-vwo]"), p = $("vwpop");
    if (!t) { if (p && !p.contains(e.target)) { p.remove(); bar(); } return; }
    e.preventDefault(); e.stopPropagation();
    if (t.dataset.vwx) exit(); else if (t.dataset.vw) go(t.dataset.vw);
    else if (t.dataset.vwo) { if (p) p.remove(); else { const x = document.createElement("div"); x.id = "vwpop"; document.body.appendChild(x); draw(); } bar(); }
    else { Q.open = !Q.open; draw(); if (Q.open) { Q.L = null; draw(); await people(); draw(); } }
  }, true);
  document.addEventListener("keydown", e => { const p = $("vwpop"); if (e.key === "Escape" && p) { p.remove(); bar(); } });

  G.OPS_VIEW = { on: () => on, apply, end, exit, mount, hit, real: () => real, h: () => (on && $("vwbar") ? 58 : 0), _pass: pass, _read: READ, _build: build };
})(typeof window !== "undefined" ? window : globalThis);
