/* 로그인. 로그인 전에는 업무 화면 스크립트를 불러오지 않는다.
   1) 개인 계정: 아이디 + PIN 6자리 → 서버 함수 login(잠금 검사) → 세션
      첫 로그인(임시 PIN)이면 새 PIN을 정하기 전에는 다른 화면을 쓸 수 없다.
   2) 부서 공용 PIN(4자리): 병행 기간에만 — SYSTEM OWNER 설정의 스위치(서버 app_settings.legacy_dept_login)
   3) [2026-12-02] 가입 신청: 부서를 고른 뒤 이름 + PIN 6자리 → 승인 대기 → SYSTEM OWNER·부서장이 승인하면 로그인
   - 프로그램 관리자는 모든 부서, 나머지는 자기 부서로 고정
   - 화면 조작이 없으면 설정한 시간 뒤 자동 잠금 */
(function () {
  const CFG = window.OPS_CONFIG;
  const OPS = window.OPS = window.OPS || {};
  // [web] 2026-12-03 로그인은 이 창(탭)에만 둔다 — 주소를 다른 기기·새 창·카톡에서 열면 늘 로그인 화면부터.
  //   같은 창 새로고침은 유지. 예전 방식(기기에 영구 저장)으로 남은 로그인은 여기서 지운다
  const AUTH_KEY = "ops-auth-" + CFG.env, LAST_KEY = "ops-last-" + CFG.env, IDLE_KEY = "ops-idle-" + CFG.env;
  try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
  const TAB = (() => { try { sessionStorage.setItem("__ops", "1"); sessionStorage.removeItem("__ops"); return sessionStorage; } catch (e) {}
    const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; })();   // 저장 불가 브라우저는 메모리(새로고침하면 다시 로그인)
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY, storage: TAB } });
  OPS.SB = sb;
  // 첫 화면(로그인)은 기기 설정과 상관없이 늘 밝은(주간) 화면. 들어간 뒤에는 앱의 밝기 설정을 따른다
  document.documentElement.dataset.theme = "light";
  const FN = CFG.supabaseUrl + "/functions/v1/";
  const APP_SCRIPTS = window.OPS_APP_SCRIPTS || [];
  // 앱 부서: 프론트·키핑·시설 + SYSTEM OWNER(MG = 프로그램 관리자 전용). 각 부서의 부서장 = 부서 관리자(dept_admin)
  const DEPTS = ["FO", "HK", "FM", "MG"];   // [web] 매니지먼트(MN) 없앰. 전체 관리 = SYSTEM OWNER, 부서 관리 = 각 부서 부서장
  // 시험 환경은 화면 맨 위에 늘 경고 띠를 보인다(운영과 헷갈리지 않게)
  if (CFG.env !== "prod") {
    const strip = document.createElement("div");
    strip.className = "envstrip"; strip.textContent = "시험 환경 — 실제 운영 데이터가 아닙니다. 운영 주소: lee13-netizen.github.io/uhflat-ops";
    document.body.prepend(strip); document.body.classList.add("has-envstrip");
  }
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);

  async function callFn(name, body, token) {
    const h = { "Content-Type": "application/json", apikey: CFG.supabaseKey };
    if (token) h.Authorization = "Bearer " + token;
    let r;
    try { r = await fetch(FN + name, { method: "POST", headers: h, body: JSON.stringify(body || {}) }); }
    catch (e) { return { status: 0, data: { error: "인터넷 연결을 확인해 주십시오." } }; }
    let data = {}; try { data = await r.json(); } catch (e) {}
    return { status: r.status, data };
  }
  OPS.callFn = async (name, body) => { const { data: s } = await sb.auth.getSession(); return callFn(name, body, s && s.session && s.session.access_token); };

  // ---------- 세션 → OPS.Auth ----------
  async function personalProfile(user) {
    const F = "user_id, login_id, name, title, role, active, must_change_pin, dept_id, departments(code, name)";
    // 2026-12-03 0025 책임 매니저(lead). DB 규칙 0025 적용 전 DB(칸 없음)에서도 로그인은 되게 한 번 더 읽는다
    let { data, error } = await sb.from("profiles").select(F + ", lead").eq("user_id", user.id).maybeSingle();
    if (error) ({ data } = await sb.from("profiles").select(F).eq("user_id", user.id).maybeSingle());
    return data && data.active ? data : null;
  }
  async function setSession(user) {
    const prof = await personalProfile(user);
    if (prof) {
      const owner = prof.role === "super_admin";
      let dept = prof.departments && DEPTS.includes(prof.departments.code) ? prof.departments.code : "FO";
      if (dept === "MG" && !owner) dept = "MN";              // 관리자(MG) 화면은 프로그램 관리자만
      if (!DEPTS.includes(dept)) dept = "FO";   // 예전 매니지먼트(MN) 계정은 프론트로
      // [web] 부서장(dept_admin) = 자기 부서 직원·권한 관리. 다른 부서 화면은 SYSTEM OWNER만
      OPS.Auth = { kind: "personal", uid: user.id, login_id: prof.login_id, name: prof.name, title: prof.title, role: prof.role, dept, deptName: prof.departments ? prof.departments.name : dept, owner, head: !owner && prof.role === "dept_admin", lead: !owner && prof.role === "staff" && prof.lead === true, admin: owner || prof.role === "dept_admin", allowed: owner ? DEPTS.slice() : [dept], mustChangePin: prof.must_change_pin, lock };
      installUserApi(prof);
    } else {
      const m = user.app_metadata || {};
      if (!["FO", "HK", "FM", "MG"].includes(m.dept)) return false;   // 부서 계정도 개인 계정도 아님
      const owner = m.owner === true;
      const dept = m.dept === "MG" ? (owner ? "MG" : "FO") : m.dept;    // [web] 공용 '관리' 계정은 매니지먼트가 없어져 프론트로
      const acc = CFG.accounts.find(a => a.email === user.email) || {};
      OPS.Auth = { kind: "legacy", uid: user.id, dept, owner, admin: false, legacyOwner: owner, label: acc.label || dept, allowed: owner ? DEPTS.slice() : [dept], lock };
    }
    const A = OPS.Auth;
    try {
      const cur = (localStorage.getItem("opsFrameUi:role") || "").toUpperCase();
      if (!A.owner || !DEPTS.includes(cur)) localStorage.setItem("opsFrameUi:role", A.dept);
    } catch (e) {}
    const h = location.hash.slice(1).toUpperCase();
    if (!A.owner && h && h !== A.dept) history.replaceState(null, "", "#" + A.dept.toLowerCase());
    return true;
  }

  // 앱의 "로그인 사용자" 창구(원래 claude.ai용)를 직원 정보로 채운다 → 기록에 사용자 ID가 자동으로 남고 이름이 보인다
  function installUserApi(prof) {
    const cache = {};
    const api = {
      id: async () => prof.user_id,
      me: async () => ({ id: prof.user_id, name: prof.name }),
      profiles: async ids => {
        const need = (ids || []).filter(i => i && !(i in cache));
        if (need.length) {
          const { data } = await sb.from("profiles").select("user_id, name, title").in("user_id", need);
          need.forEach(i => { cache[i] = null; });
          (data || []).forEach(p => { cache[p.user_id] = { name: p.name + (p.title ? " " + p.title : "") }; });
        }
        const out = {}; (ids || []).forEach(i => { if (cache[i]) out[i] = cache[i]; }); return out;
      },
      can: async () => true,
      isOwner: async () => prof.role === "super_admin"     // 야간 검수 관리자용 바로가기 등
    };
    window.claude = { use: async k => (k === "user" ? api : null) };
  }

  // ---------- 앱 시작 ----------
  let started = false;
  function startApp() {
    if (started) return; started = true;
    try { TAB.setItem(LAST_KEY, String(Date.now())); } catch (e) {}   // 들어온 시각 = 마지막 사용(화면 파일을 불러오는 중 새로고침해도 로그인 유지)
    $("gate").hidden = true;
    document.body.classList.remove("gated");
    (function next(i) {
      if (i >= APP_SCRIPTS.length) { afterApp(); return; }
      const s = document.createElement("script");
      s.src = APP_SCRIPTS[i] + (window.OPS_V ? "?v=" + window.OPS_V : "");   // [web] 배포 버전마다 새 파일
      s.onload = () => next(i + 1);
      s.onerror = () => { alert("화면 파일을 불러오지 못했습니다: " + s.src); };
      document.body.appendChild(s);
    })(0);
  }
  function afterApp() {
    addHeader();
    startIdle();
    if (window.OPS_STAFF && (OPS.Auth.admin || OPS.Auth.legacyOwner)) window.OPS_STAFF.mount();
    if (window.OPS_FEEDBACK) window.OPS_FEEDBACK.mount();   // 의견 보내기(모든 계정)
    if (window.OPS_HEADER) setTimeout(() => window.OPS_HEADER.mount(), 0);
    if (window.OPS_PRESENCE) setTimeout(() => window.OPS_PRESENCE.mount(), 300);   // 지금 접속 중(옆 메뉴)
  }
  function addHeader() {
    const me = document.querySelector(".me");
    if (document.getElementById("loginWho")) return;
    if (!me) { setTimeout(addHeader, 300); return; }
    const A = OPS.Auth;
    const who = document.createElement("span");
    who.className = "badge"; who.id = "loginWho";
    who.textContent = A.kind === "personal"
      ? A.name + (A.title ? " " + A.title : "") + " · " + A.deptName + (A.owner ? " (관리자(OWNER))" : A.role === "dept_admin" ? " (부서장)" : A.lead ? " (책임자)" : "")
      : "부서 공용: " + A.label + (A.owner ? " (모든 부서)" : "");
    me.prepend(who);
    if (CFG.env !== "prod") { const e = document.createElement("span"); e.className = "badge envBadge"; e.textContent = CFG.name + " 환경"; me.prepend(e); }
    // 개인 계정은 작성자 이름을 계정 이름으로 고정
    const nm = $("myName");
    if (A.kind === "personal" && nm) { nm.value = A.name; nm.readOnly = true; nm.title = "로그인한 계정 이름"; nm.hidden = true; }
    if (A.kind === "personal") {
      const pb = document.createElement("button"); pb.type = "button"; pb.className = "tgl"; pb.textContent = "PIN 변경";
      pb.addEventListener("click", () => showChangePin(false)); me.appendChild(pb);
    }
    // 아티팩트 화면에 잠금 버튼이 있으면 그것을 쓴다(앱이 잠금 = 로그아웃으로 처리). 없을 때만 만든다
    const lb = $("lockBtn");
    if (lb) lb.title = "로그아웃하고 로그인 화면으로";
    else {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tgl"; b.id = "lockBtn"; b.textContent = "잠금"; b.title = "로그아웃하고 로그인 화면으로";
      b.addEventListener("click", lock);
      me.appendChild(b);
    }
  }

  // 잠금: 이 기기의 로그인 정보를 즉시 지운다(서버 응답을 기다리다 로그인이 남는 일이 없게)
  let locking = false;
  async function lock() {
    if (locking) return; locking = true;
    try { await Promise.race([sb.auth.signOut({ scope: "local" }), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
    try { TAB.removeItem(AUTH_KEY); TAB.removeItem(LAST_KEY); localStorage.removeItem(AUTH_KEY); localStorage.removeItem("opsFrameUi:role"); localStorage.removeItem("opsNA:v1"); } catch (e) {}   // 2026-12-06 야간 검수(na/) 출입 표도 지운다
    try { sessionStorage.removeItem("ops.view"); } catch (e) {}   // ERR-068: 잠그면 "보던 자리"도 지운다(다음 사람은 자기 부서 첫 화면부터)
    window.OPS_LEAVING = true;   // 잠금으로 나가는 중에는 "적던 글" 경고를 띄우지 않는다(로그인 정보를 이미 지웠다)
    location.replace(location.pathname + location.search);
  }

  // ---------- 미사용 자동 잠금 ----------
  async function startIdle() {
    let min = 30;
    if (OPS.Auth.kind === "personal") {
      try { const { data } = await sb.from("app_settings").select("idle_logout_min").maybeSingle(); if (data && data.idle_logout_min) min = data.idle_logout_min; } catch (e) {}
    }
    let last = Date.now();
    // [web] 2026-12-03 마지막 사용 시각을 이 창에 적어 둔다 → 브라우저가 탭을 복원해도 오래 안 썼으면 다시 로그인
    const mark = () => { try { TAB.setItem(LAST_KEY, String(last)); TAB.setItem(IDLE_KEY, String(min)); } catch (e) {} };
    mark();
    ["pointerdown", "keydown", "touchstart", "scroll"].forEach(ev => document.addEventListener(ev, () => { last = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", () => { if (document.hidden) mark(); });
    setInterval(() => { if (Date.now() - last > min * 60000) lock(); else mark(); }, 30000);
  }

  // ---------- 로그인 화면 ----------
  // 첫 화면: 부서 4칸(+ 오른쪽 위 관리자) → 고른 부서의 로그인 화면(이름 + PIN). 공용 PIN은 병행 기간에만
  const S = { mode: "pick", dept: null, id: "", pin: "", busy: false, pick: null, msg: "", err: false, legacy: null, su: null };
  // 공용 PIN 버튼은 서버 스위치를 따른다(로그인 전에 읽을 수 있는 값 하나). 서버에 아직 없으면 배포 설정값
  const legacyOn = () => S.legacy == null ? !!CFG.legacyDeptLogin : S.legacy;
  (async () => { try { if (typeof sb.rpc !== "function") return; const { data, error } = await sb.rpc("ops_login_cfg"); if (!error && data && typeof data.legacy === "boolean") { S.legacy = data.legacy; if (S.mode !== "pick" && !$("gate").hidden) renderGate(); } } catch (e) {} })();
  const SIGNUP_DEPTS = ["FO", "HK", "FM"];
  // 서버와 같은 PIN 규칙(먼저 알려 주려고). 최종 검사는 서버
  const pinBad = p => /^(\d)\1{5}$/.test(p) ? "같은 숫자만 반복한 PIN은 쓸 수 없습니다" : ("0123456789012345".includes(p) || "9876543210987654".includes(p)) ? "연속된 숫자(123456 등)는 쓸 수 없습니다" : "";
  const GATE_DEPTS = [
    { id: "FO", name: "프론트", en: "Front Office" },
    { id: "HK", name: "키핑", en: "Housekeeping" },
    { id: "FM", name: "시설", en: "Engineering" }
  ];   // [2026-12-02] SYSTEM OWNER는 부서 칸이 아니라 맨 아래 작은 링크(#gOwner)로
  const ADMIN = { id: "MG", name: "SYSTEM OWNER", en: "프로그램 관리자" };
  const gDept = id => GATE_DEPTS.find(d => d.id === id) || (id === "MG" ? ADMIN : { id, name: id, en: "" });
  // 부서 공용 계정(config.accounts): 매니지먼트 = 공용 '관리'(MG) 계정, 관리자 = 소유자 계정
  const LEGACY_ACC = { FO: "FO", HK: "HK", FM: "FM", MG: "OWNER" };
  const GICON = {
    FO: '<circle cx="9" cy="5" r="2.7"/><path d="M3.8 13.2c.3-3 2.4-4.9 5.2-4.9s4.9 1.9 5.2 4.9"/><path d="M15.8 13.2a2.7 2.7 0 0 1 5.4 0"/><path d="M18.5 9.4v1.1"/><path d="M1.8 13.2h20.4"/><path d="M3.3 13.2v7.8h17.4v-7.8"/>',
    HK: '<path d="M15.5 2.5 11 12"/><path d="M6.5 12h8.5l2 9h-12.5z"/><path d="M8.5 15.5v5.5M11.5 15.5v5.5M14.5 15.5v5.5"/><path d="M19.5 3.5v4M17.5 5.5h4"/>',
    FM: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    MG: '<path d="M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z"/><path d="m8.8 11.8 2.3 2.3 4.3-4.4"/>',
    MN: '<rect x="5" y="4" width="14" height="17.5" rx="2"/><path d="M9 4V2.8h6V4"/><path d="m8.5 10 1.6 1.6 2.9-3"/><path d="M14.5 10.5h2"/><path d="m8.5 15.5 1.6 1.6 2.9-3"/><path d="M14.5 16h2"/>'
  };
  const gIcon = (id, size) => `<svg class="di" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GICON[id] || ""}</svg>`;
  // 받침에 따라 을/를
  const eul = w => { const c = (w || "").charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? w + "을" : w + "를"; };
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const clockTxt = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${p(d.getHours())}:${p(d.getMinutes())} · ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
  setInterval(() => { const c = $("gClock"); if (c) c.textContent = clockTxt(); }, 15000);
  const canPin = () => S.mode === "personal" || (S.mode === "legacy" && !!S.pick) || (S.mode === "signup" && S.su && S.su.step > 0 && !S.su.done);
  const PIN_LEN = () => (S.mode === "legacy" ? 4 : 6);

  function dots() { return `<div class="gdots" id="gDots" tabindex="0" role="textbox" aria-label="PIN ${S.pin.length}자리 입력됨">${Array.from({ length: PIN_LEN() }, (_, i) => `<i class="${i < S.pin.length ? "on" : ""}"></i>`).join("")}</div>`; }
  function pad() { return `<div class="gpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join("")}<button type="button" data-k="C" class="sm">지움</button><button type="button" data-k="0">0</button><button type="button" data-k="B" class="sm" aria-label="한 자리 지우기">←</button></div>`; }
  function msg(d) { return `<div class="gmsg ${S.err ? "err" : ""}" role="status">${esc(S.msg || d)}</div>`; }
  const logo = () => `<div class="glogo">UHC<small>OPERATION SYSTEM · HOTEL INTEGRATED MANAGEMENT</small></div>${CFG.env !== "prod" ? `<div class="genv">${esc(CFG.name)} 환경</div>` : ""}`;
  /* 브랜드 첫 화면(2026-12-01). 공식 로고 파일이 저장소에 없어 글자 워드마크(임시)를 쓴다 — 로고를 다시 그리지 않는다.
     SYSTEM STATUS는 꾸밈 글자가 아니라 실제 서버 응답(/auth/v1/health)으로 정한다: 확인 중 → CONNECTED / OFFLINE */
  const SYS = { st: "checking", at: 0 };
  const SYS_TXT = { checking: "CHECKING", ok: "CONNECTED", down: "OFFLINE" };
  const SYS_KO = { checking: "서버 연결 확인 중", ok: "서버 연결됨", down: "서버 응답 없음 — 인터넷 연결을 확인해 주십시오" };
  function sysHtml() { return `<span class="gsys-d" aria-hidden="true"></span><b>${SYS_TXT[SYS.st]}</b><small>${esc(SYS_KO[SYS.st])}</small>`; }
  function paintSys() { document.querySelectorAll("[data-gsys]").forEach(e => { e.dataset.st = SYS.st; e.innerHTML = sysHtml(); }); }
  async function checkSys() {
    const ac = typeof AbortController === "function" ? new AbortController() : null, t = ac && setTimeout(() => ac.abort(), 6000);
    try { const r = await fetch(CFG.supabaseUrl + "/auth/v1/health", { headers: { apikey: CFG.supabaseKey }, cache: "no-store", signal: ac ? ac.signal : undefined }); SYS.st = r.ok ? "ok" : "down"; }
    catch (e) { SYS.st = "down"; }
    finally { if (t) clearTimeout(t); SYS.at = Date.now(); paintSys(); }
  }
  // 첫 화면이 떠 있는 동안만 30초마다 다시 확인(들어간 뒤에는 앱의 연결 표시가 맡는다)
  setInterval(() => { const g = $("gate"); if (g && !g.hidden && !g.classList.contains("over")) checkSys(); }, 30000);
  function brandPanel() {
    return `<aside class="gbrand" aria-label="UHC OPERATION SYSTEM">
      <div class="gb-id"><span class="gb-wm" title="임시 글자 워드마크 — 공식 로고 파일로 바꿀 자리">UHC</span><span class="gb-co">URBAN HOST COMPANY</span></div>
      <div class="gb-fac" aria-hidden="true"><i></i></div>
      <div class="gb-tt"><b>OPERATION SYSTEM</b><span>HOTEL INTEGRATED MANAGEMENT</span></div>
      <dl class="gb-sys">
        <div><dt>BRANCH</dt><dd>${esc(CFG.branch || "SEOCHO")}</dd></div>
        <div><dt>SYSTEM STATUS</dt><dd class="gsys" data-gsys data-st="${SYS.st}">${sysHtml()}</dd></div>
        <div><dt>MODE</dt><dd>INTEGRATED</dd></div>
        <div><dt>ENVIRONMENT</dt><dd>${CFG.env === "prod" ? "PRODUCTION" : "STAGING · 시험"}</dd></div>
      </dl>
    </aside>`;
  }
  // 왼쪽 브랜드 · 오른쪽 로그인(휴대폰은 위아래). 업무 화면에는 브랜드 그림을 쓰지 않는다
  function shell(inner, wide) {
    return `<div class="gsplit ${wide ? "" : "gs-pin"}">${brandPanel()}<div class="gmain"><div class="gbox ${wide ? "gwide" : ""}">
      <div class="ghead"><span class="gclock" id="gClock">${esc(clockTxt())}</span>${CFG.env !== "prod" ? `<span class="genv">${esc(CFG.name)} 환경</span>` : ""}</div>${inner}</div></div></div>`;
  }

  function deptHead(id) {
    const d = gDept(id);
    return `<div class="gdh lk-${d.id}"><span class="ic">${gIcon(d.id, 30)}</span><b>${esc(d.name)}</b><small>${esc(d.en)}</small></div>`;
  }
  function renderGate() {
    const g = $("gate");
    const foot = `<p class="gfoot">공용 기기는 사용 후 <b>잠금</b>을 눌러 주십시오.</p>`;
    if (S.mode === "pick") {
      g.classList.add("gsp");
      g.innerHTML = shell(`<p class="lkq">부서를 선택해 주십시오</p>${S.msg ? msg("") : ""}
        <div class="lkd">${GATE_DEPTS.map(d => `<button type="button" data-gdept="${d.id}" class="lk-${d.id}"><span class="ic">${gIcon(d.id, 48)}</span><b>${esc(d.name)}</b><small>${esc(d.en)}</small></button>`).join("")}</div>
        ${foot}<button type="button" class="gowner" id="gOwner" data-gdept="MG">${gIcon("MG", 14)}SYSTEM OWNER 로그인</button>`, true);
      if (!SYS.at) checkSys();
      return;
    }
    let body;
    if (S.mode === "personal") {
      body = `<button type="button" class="gback" id="gBack">← 부서 다시 고르기</button>${deptHead(S.dept)}
        <form class="gform" id="gIdForm" autocomplete="off">
          <label class="gid"><span>이름</span><input id="gId" value="${esc(S.id)}" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="예: 홍길동" aria-label="이름(아이디)"></label>
        </form>
        ${dots()}${msg("이름을 적고 PIN 6자리를 누르십시오")}${pad()}
        ${SIGNUP_DEPTS.includes(S.dept) ? `<button type="button" class="gsignup" id="gSignup">처음이신가요? <b>가입 신청</b></button>` : ""}
        ${legacyOn() && LEGACY_ACC[S.dept] ? `<button type="button" class="gback" id="gLegacy">${esc(S.dept === "MG" ? "SYSTEM OWNER 공용 PIN으로 들어가기" : "부서 공용 PIN으로 들어가기")} (병행 기간)</button>` : ""}`;
    } else if (S.mode === "signup") {
      const u = S.su;
      if (u.done) {
        body = `${deptHead(S.dept)}<div class="gdone" role="status"><b>가입 신청을 보냈습니다</b><span>${esc(gDept(S.dept).name)} · ${esc(u.name)}</span>
          <p>SYSTEM OWNER 또는 ${esc(gDept(S.dept).name)} 부서장이 <b>승인하면</b> 이 화면에서 이름과 방금 정한 PIN으로 들어오십시오. 승인 전에는 로그인되지 않습니다.</p></div>
          <button type="button" class="gback" id="gSuDone">로그인 화면으로</button>`;
      } else {
        const lab = u.step === 0 ? "이름을 적고 다음을 누르십시오" : u.step === 1 ? "사용할 PIN 6자리를 누르십시오" : "같은 PIN을 한 번 더 누르십시오";
        body = `<button type="button" class="gback" id="gSuBack">← 로그인으로</button>${deptHead(S.dept)}
          <div class="gsuh">가입 신청 <span>${u.step + 1} / 3</span></div>
          <form class="gform" id="gSuForm" autocomplete="off">
            <label class="gid"><span>이름</span><input id="gSuName" value="${esc(u.name)}" ${u.step ? "readonly" : ""} autocapitalize="none" spellcheck="false" maxlength="20" placeholder="실명 예: 홍길동" aria-label="이름(실명)"></label>
            ${u.step === 0 ? `<button type="submit" class="gnext">다음</button>` : ""}
          </form>
          ${u.step ? dots() + msg(lab) + pad() : msg(lab + ". 이 이름이 로그인 이름이 되고 업무 기록에 남습니다. 같은 이름이 있으면 '홍길동2'처럼")}`;
      }
    } else {
      body = `<button type="button" class="gback" id="gPersonal">← 개인 계정(이름 + PIN)으로</button>${deptHead(S.dept)}
        ${dots()}${msg((S.dept === "MG" ? "SYSTEM OWNER" : "부서") + " 공용 PIN 4자리를 누르십시오")}${pad()}`;
    }
    g.classList.add("gsp");
    g.innerHTML = shell(body + foot);
    if (!SYS.at) checkSys();
    // 이름이 비어 있으면 이름 칸, 아니면 PIN 칸(키보드 숫자 입력)에 커서
    if (S.mode === "signup" && S.su && !S.su.done) { const n = $("gSuName"), dd = $("gDots"); if (S.su.step === 0 && n) n.focus({ preventScroll: true }); else if (dd && !S.busy) dd.focus({ preventScroll: true }); return; }
    const idEl = $("gId"), dEl = $("gDots");
    if (idEl && !S.id) idEl.focus({ preventScroll: true }); else if (dEl && !S.busy) dEl.focus({ preventScroll: true });
  }

  // ---------- 가입 신청 ----------
  function suName() {
    setTimeout(() => {
      const el = $("gSuName"); if (!el) return;
      const nm = el.value.normalize("NFC").trim().replace(/\s+/g, " ");
      S.su.name = nm;
      if (!/^[가-힣a-z0-9._-]{2,20}$/.test(nm.replace(/\s+/g, "").toLowerCase())) { S.msg = "이름은 한글·영문 2~20자로 적어 주십시오(특수문자 없이)"; S.err = true; renderGate(); return; }
      S.su.step = 1; S.pin = ""; S.msg = ""; S.err = false; renderGate();
    }, 0);
  }
  async function suPin() {
    const u = S.su;
    if (u.step === 1) {
      const bad = pinBad(S.pin);
      if (bad) { S.pin = ""; S.msg = bad; S.err = true; renderGate(); return; }
      u.pin1 = S.pin; u.step = 2; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return;
    }
    if (S.pin !== u.pin1) { u.step = 1; u.pin1 = ""; S.pin = ""; S.msg = "두 번 누른 PIN이 다릅니다. 처음부터 다시 눌러 주십시오"; S.err = true; renderGate(); return; }
    S.busy = true; S.msg = "신청 보내는 중…"; S.err = false; renderGate();
    const r = await callFn("signup", { dept_code: S.dept, name: u.name, pin: S.pin });
    S.busy = false; S.pin = "";
    if (r.status !== 200) {
      const nameProblem = r.status === 409 || (r.data && /이름/.test(r.data.error || ""));
      S.msg = (r.data && r.data.error) || "신청하지 못했습니다"; S.err = true;
      if (nameProblem) { u.step = 0; u.pin1 = ""; } else { u.step = 1; u.pin1 = ""; }
      renderGate(); return;
    }
    u.done = true; u.pin1 = ""; S.msg = ""; S.err = false; S.id = r.data.login_id || u.name; renderGate();
  }

  async function tryLogin() {
    if (S.mode === "personal") {
      const id = ($("gId") ? $("gId").value : S.id).normalize("NFC").replace(/\s+/g, "").toLowerCase(); S.id = id;
      if (!/^[가-힣a-z0-9._-]{2,20}$/.test(id)) { S.pin = ""; S.msg = "이름(아이디)을 확인해 주십시오"; S.err = true; renderGate(); return; }
      S.busy = true; S.msg = "확인 중…"; S.err = false; renderGate();
      const r = await callFn("login", { login_id: id, pin: S.pin });
      S.busy = false; S.pin = "";
      if (r.status !== 200) { S.msg = (r.data && r.data.error || "로그인하지 못했습니다") + (r.data && r.data.remaining ? ` (잠금까지 ${r.data.remaining}회)` : ""); S.err = true; renderGate(); return; }
      const { data, error } = await sb.auth.setSession({ access_token: r.data.access_token, refresh_token: r.data.refresh_token });
      if (error || !data.user) { S.msg = "세션을 시작하지 못했습니다"; S.err = true; renderGate(); return; }
      if (!(await setSession(data.user))) { await sb.auth.signOut(); S.msg = "사용할 수 없는 계정입니다"; S.err = true; renderGate(); return; }
      // 고른 부서와 계정 소속이 다르면 들어가지 않는다(프로그램 관리자는 어느 부서로든 들어간다)
      const A = OPS.Auth;
      if (!A.owner && S.dept !== A.dept) {
        await sb.auth.signOut(); OPS.Auth = null;
        const own = gDept(A.dept).name;
        S.msg = S.dept === "MG" ? "SYSTEM OWNER는 프로그램 관리자 계정만 들어갈 수 있습니다" : `${own} 소속 계정입니다. ${eul(own)} 눌러 다시 로그인해 주십시오`;
        S.err = true; if (S.dept !== "MG") S.mode = "pick"; renderGate(); return;
      }
      if (A.owner) { try { localStorage.setItem("opsFrameUi:role", S.dept); } catch (e) {} }
      if (A.mustChangePin) { showChangePin(true); return; }
      startApp();
    } else {
      S.busy = true; S.msg = "확인 중…"; S.err = false; renderGate();
      const { data, error } = await sb.auth.signInWithPassword({ email: S.pick.email, password: "uhops-" + S.pin });
      S.busy = false; S.pin = "";
      if (error || !data.user) { S.msg = error && /fetch|network/i.test(error.message) ? "인터넷 연결을 확인해 주십시오" : "PIN이 맞지 않습니다"; S.err = true; renderGate(); return; }
      if (!(await setSession(data.user))) { await sb.auth.signOut(); S.msg = "사용할 수 없는 계정입니다"; S.err = true; renderGate(); return; }
      startApp();
    }
  }

  // ---------- PIN 변경 (첫 로그인 강제 / 직접) ----------
  const C = { step: 0, cur: "", a: "", b: "", forced: false, msg: "", err: false };
  function showChangePin(forced) {
    // 지금 PIN(첫 로그인이면 받은 임시 PIN) → 새 PIN → 새 PIN 확인
    Object.assign(C, { step: 0, cur: "", a: "", b: "", forced, msg: "", err: false });
    const g = $("gate"); g.hidden = false; g.classList.toggle("over", !forced);
    renderChange();
  }
  function renderChange() {
    const labels = [C.forced ? "받은 임시 PIN 6자리" : "지금 PIN 6자리", "새 PIN 6자리", "새 PIN 한 번 더"];
    const v = [C.cur, C.a, C.b][C.step];
    $("gate").classList.remove("gsp");   // PIN 변경은 짧은 확인 창이므로 브랜드 화면 없이
    $("gate").innerHTML = `<div class="gbox">${logo()}
      <div class="gdept">${C.forced ? "처음 로그인 — PIN을 바꿔 주십시오" : "PIN 변경"}</div>
      <div class="gmsg">${esc(labels[C.step])}</div>
      <div class="gdots">${Array.from({ length: 6 }, (_, i) => `<i class="${i < v.length ? "on" : ""}"></i>`).join("")}</div>
      <div class="gmsg ${C.err ? "err" : ""}" role="status">${esc(C.msg || "같은 숫자 반복(000000)·연속 숫자(123456)는 쓸 수 없습니다")}</div>
      ${pad()}
      ${C.forced ? `<button type="button" class="gback" id="cOut">로그아웃</button>` : `<button type="button" class="gback" id="cCancel">취소</button>`}
    </div>`;
  }
  async function changeKey(k) {
    const key = ["cur", "a", "b"][C.step];
    if (k === "C") C[key] = ""; else if (k === "B") C[key] = C[key].slice(0, -1); else if (C[key].length < 6) C[key] += k;
    C.msg = ""; C.err = false;
    if (C[key].length === 6) {
      if (C.step < 2) { C.step++; renderChange(); return; }
      if (C.a !== C.b) { Object.assign(C, { a: "", b: "", step: 1, msg: "두 번 입력한 PIN이 다릅니다", err: true }); renderChange(); return; }
      C.msg = "바꾸는 중…"; renderChange();
      const r = await OPS.callFn("change-pin", { current_pin: C.cur, new_pin: C.a });
      if (r.status !== 200) { Object.assign(C, { step: r.status === 401 ? 0 : 1, cur: r.status === 401 ? "" : C.cur, a: "", b: "", msg: r.data.error || "바꾸지 못했습니다", err: true }); renderChange(); return; }
      OPS.Auth.mustChangePin = false;
      if (C.forced) startApp(); else { $("gate").hidden = true; $("gate").classList.remove("over"); alert("PIN을 바꿨습니다."); }
      return;
    }
    renderChange();
  }

  // ---------- 입력 처리 ----------
  // 이름 입력 후 엔터 → PIN 칸으로. 한글 입력 중(조합 중) 엔터도 조합이 끝난 값을 읽도록 한 박자 늦춘다
  function toPin() {
    setTimeout(() => {
      const el = $("gId"); if (!el) return;
      S.id = el.value.trim();
      S.msg = S.id ? "PIN 6자리를 누르십시오" : "이름을 적어 주십시오"; S.err = !S.id;
      renderGate();
    }, 0);
  }
  document.addEventListener("submit", e => { if (e.target && e.target.id === "gIdForm") { e.preventDefault(); toPin(); } });
  function isChange() { return !!document.querySelector("#gate #cOut, #gate #cCancel"); }
  document.addEventListener("click", e => {
    const g = $("gate"); if (!g || g.hidden || S.busy) return;
    if (isChange()) {
      if (e.target.closest("#cOut")) { lock(); return; }
      if (e.target.closest("#cCancel")) { g.hidden = true; g.classList.remove("over"); return; }
      const k = e.target.closest("[data-k]"); if (k) changeKey(k.dataset.k);
      // 첫 로그인 강제 변경은 임시 PIN부터: step 0 으로 시작
      return;
    }
    const gd = e.target.closest("[data-gdept]");
    if (gd) { S.dept = gd.dataset.gdept; S.mode = "personal"; S.pick = null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gSignup")) { if ($("gId")) S.id = $("gId").value; S.mode = "signup"; S.su = { step: 0, name: S.id || "", pin1: "", done: false }; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gSuBack") || e.target.closest("#gSuDone")) { S.mode = "personal"; S.su = null; S.pin = ""; S.msg = e.target.closest("#gSuDone") ? "승인되면 이름과 PIN으로 들어오십시오" : ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gLegacy")) { S.mode = "legacy"; S.pick = CFG.accounts.find(x => x.id === LEGACY_ACC[S.dept]) || null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gPersonal")) { S.mode = "personal"; S.pick = null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gBack")) { S.mode = "pick"; S.pick = null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    const k = e.target.closest("[data-k]");
    if (k && canPin()) {
      if ($("gId")) S.id = $("gId").value;
      const v = k.dataset.k;
      if (v === "C") S.pin = ""; else if (v === "B") S.pin = S.pin.slice(0, -1); else if (S.pin.length < PIN_LEN()) S.pin += v;
      S.msg = ""; S.err = false; renderGate();
      if (S.pin.length === PIN_LEN()) { if (S.mode === "signup") suPin(); else tryLogin(); }
    }
  });
  document.addEventListener("submit", e => { if (e.target && e.target.id === "gSuForm") { e.preventDefault(); suName(); } });
  document.addEventListener("keydown", e => {
    const g = $("gate"); if (!g || g.hidden || S.busy) return;
    // 이름 칸: 엔터(또는 탭)를 누르면 PIN 칸으로 넘어간다. 그 밖의 입력은 그대로
    if (e.target && e.target.id === "gSuName") { if (e.key === "Enter") { e.preventDefault(); suName(); } return; }
    if (e.target && e.target.id === "gId") {
      if (e.key === "Enter") { e.preventDefault(); toPin(); }
      return;
    }
    if (isChange()) { if (/^\d$/.test(e.key)) changeKey(e.key); else if (e.key === "Backspace") changeKey("B"); return; }
    if (!canPin()) return;
    if (/^\d$/.test(e.key) && S.pin.length < PIN_LEN()) { if ($("gId")) S.id = $("gId").value; S.pin += e.key; renderGate(); if (S.pin.length === PIN_LEN()) { if (S.mode === "signup") suPin(); else tryLogin(); } }
    else if (e.key === "Backspace") { S.pin = S.pin.slice(0, -1); renderGate(); }
  });

  // 저장된 로그인이 있으면 바로 시작
  (async () => {
    try {
      const { data } = await sb.auth.getSession();
      const u = data && data.session && data.session.user;
      const t = +TAB.getItem(LAST_KEY) || 0, im = +TAB.getItem(IDLE_KEY) || 60;
      if (u && (!t || Date.now() - t > im * 60000)) { await lock(); return; }   // [web] 탭 복원 등으로 남은 오래된 로그인 → 로그인 화면
      if (u && await setSession(u)) {
        if (OPS.Auth.mustChangePin) { showChangePin(true); return; }
        startApp(); return;
      }
    } catch (e) {}
    renderGate();
  })();
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT" && started) { window.OPS_LEAVING = true; location.replace(location.pathname + location.search); } });
})();
