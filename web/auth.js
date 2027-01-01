/* 로그인. 로그인 전에는 업무 화면 스크립트를 불러오지 않는다.
   1) 개인 계정: 아이디 + PIN 6자리 → 서버 함수 login(잠금 검사) → 세션
      첫 로그인(임시 PIN)이면 새 PIN을 정하기 전에는 다른 화면을 쓸 수 없다.
   2) 부서 공용 PIN(4자리): 병행 기간에만 — SYSTEM OWNER 설정의 스위치(서버 app_settings.legacy_dept_login)
   3) [2026-12-02] 가입 신청: 부서를 고른 뒤 이름 + PIN 6자리 → 승인 대기 → SYSTEM OWNER·부서장·책임자가 승인하면 로그인
   - 프로그램 관리자는 모든 부서, 나머지는 자기 부서로 고정
   - 화면 조작이 없으면 설정한 시간 뒤 자동 잠금 */
(function () {
  const CFG = window.OPS_CONFIG;
  if (!window.supabase || !CFG) { if (window.OPS_GATEFAIL) window.OPS_GATEFAIL(); return; }   // 2026-12-28 로그인 도구를 못 받음 → 멈춘 "불러오는 중…" 대신 안내 + [다시 불러오기](index.html)
  const OPS = window.OPS = window.OPS || {};
  // [web] 2026-12-03 로그인은 이 창(탭)에만 둔다 — 주소를 다른 기기·새 창·카톡에서 열면 늘 로그인 화면부터.
  //   같은 창 새로고침은 유지. 예전 방식(기기에 영구 저장)으로 남은 로그인은 여기서 지운다
  const AUTH_KEY = "ops-auth-" + CFG.env, LAST_KEY = "ops-last-" + CFG.env, IDLE_KEY = "ops-idle-" + CFG.env;
  try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
  const TAB = (() => { try { sessionStorage.setItem("__ops", "1"); sessionStorage.removeItem("__ops"); return sessionStorage; } catch (e) {}
    const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; })();   // 저장 불가 브라우저는 메모리(새로고침하면 다시 로그인)
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY, storage: TAB } });
  OPS.SB = sb;
  // 로그인 화면도 이 기기에서 고른 모드를 따른다(2026-12-17 대표 결정 — [주간 모드 | 다크 모드], 기기 설정 자동 아님. 2026-12-23 대표 결정: 처음 화면 = 다크, [주간 모드]를 고른 기기만 밝게)
  document.documentElement.dataset.theme = (() => { try { return localStorage.getItem("opsFrameUi:theme") === "day" ? "light" : "dark"; } catch (e) { return "dark"; } })();
  const FN = CFG.supabaseUrl + "/functions/v1/";
  const APP_SCRIPTS = window.OPS_APP_SCRIPTS || [];
  // 앱 부서: 프론트·키핑·시설 + SYSTEM OWNER(MG = 프로그램 관리자 전용). 각 부서의 부서장 = 부서 관리자(dept_admin)
  const DEPTS = ["FO", "HK", "FM", "MG"];   // [web] 매니지먼트(MN) 없앰. 전체 관리 = SYSTEM OWNER, 부서 관리 = 각 부서 부서장
  // 시험 환경은 화면 맨 위에 늘 경고 띠를 보인다(운영과 헷갈리지 않게)
  if (CFG.env !== "prod") {
    const strip = document.createElement("div");
    strip.className = "envstrip"; strip.textContent = CFG.preview ? "미리 보기 · 시험 DB — 직원 업무용 아님. 다음 정기 배포에 나갈 화면입니다" : "시험 환경 — 실제 운영 데이터가 아닙니다. 운영 주소: lee13-netizen.github.io/uhflat-ops";   // 결정 422 ④
    document.body.prepend(strip); document.body.classList.add("has-envstrip");
  }
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);

  // ---------- [web] 2026-12-07 로그인 화면 영문 전환(대표 결정 12-07 · Ops 전달) ----------
  // 이 기기에 저장한다 — 앱 안의 EN/한국어 단추와 같은 칸(opsFrameUi:lang)이라, 여기서 EN을 고르면 들어간 뒤 화면도 영문으로 시작한다.
  // 글자는 이 사전 한 곳에서만 바꾼다(한글이 원문 · 사전에 없으면 한글 그대로). 서버가 돌려주는 안내(잠금 · 승인 대기 등)도 아는 문장은 여기서 영어로 바꾼다 — 서버 함수는 그대로
  const LANG_KEY = "opsFrameUi:lang";
  const gEn = () => { try { return localStorage.getItem(LANG_KEY) === "en"; } catch (e) { return false; } };
  const GT = {
    "불러오는 중…": "Loading…", "부서를 선택해 주십시오": "Choose your department", "SYSTEM OWNER 로그인": "SYSTEM OWNER login", "프로그램 관리자": "Program administrator",
    "공용 기기는 사용 후 잠금을 눌러 주십시오.": "On a shared device, press Lock when you finish.",
    "← 부서 다시 고르기": "← Choose department again", "이름": "Name", "예: 홍길동": "e.g. your name", "이름(아이디)": "Name (login ID)", "이름(실명)": "Name (real name)", "실명 예: 홍길동": "Your real name",
    "이름을 적고 PIN 6자리를 누르십시오": "Type your name, then enter your 6-digit PIN", "PIN 6자리를 누르십시오": "Enter your 6-digit PIN", "이름을 적어 주십시오": "Please type your name",
    "담당 동": "Your building", "본관": "Main", "신관": "New wing", "담당 동을 골라 주십시오(이 동 방만 누를 수 있습니다)": "Choose your building (you can only work on rooms in it)",   // 2026-12-12 0061 가입 때 담당 동
    "처음이신가요?": "First time here?", "가입 신청": "Sign up", "부서 공용 PIN으로 들어가기": "Use the department shared PIN", "SYSTEM OWNER 공용 PIN으로 들어가기": "Use the SYSTEM OWNER shared PIN", "(병행 기간)": "(transition period)",
    "가입 신청을 보냈습니다": "Sign-up request sent", "로그인 화면으로": "Back to login", "← 로그인으로": "← Back to login", "← 이름 다시 적기": "← Edit name", "← PIN 처음부터 다시": "← Start PIN again", "다음": "Next",
    "이름을 적고 다음을 누르십시오": "Type your name and press Next", "사용할 PIN 6자리를 누르십시오": "Choose a 6-digit PIN", "같은 PIN을 한 번 더 누르십시오": "Enter the same PIN again",
    "이름을 적고 다음을 누르십시오. 이 이름이 로그인 이름이 되고 업무 기록에 남습니다. 같은 이름이 있으면 '홍길동2'처럼": "Type your name and press Next. This becomes your login name and appears in work records. If the name is taken, add a number (e.g. name2)",
    "← 개인 계정(이름 + PIN)으로": "← Use my own account (name + PIN)", "부서 공용 PIN 4자리를 누르십시오": "Enter the 4-digit department PIN", "SYSTEM OWNER 공용 PIN 4자리를 누르십시오": "Enter the 4-digit SYSTEM OWNER PIN",
    "지움": "Clear", "한 자리 지우기": "Delete one digit", "환경": "environment",
    "서버 연결 확인 중": "Checking server connection", "서버 연결됨": "Server connected", "서버 응답 없음 — 인터넷 연결을 확인해 주십시오": "No response from server — check your internet connection",
    "이름은 한글·영문 2~20자로 적어 주십시오(특수문자 없이)": "Name must be 2–20 letters (Korean or English, no symbols)", "두 번 누른 PIN이 다릅니다. 처음부터 다시 눌러 주십시오": "The two PINs do not match. Please start again",
    "신청 보내는 중…": "Sending request…", "신청하지 못했습니다": "Could not send the request", "승인되면 이름과 PIN으로 들어오십시오": "After approval, log in with your name and PIN",
    "이름(아이디)을 확인해 주십시오": "Please check your name (login ID)", "확인 중…": "Checking…", "로그인하지 못했습니다": "Could not log in", "세션을 시작하지 못했습니다": "Could not start the session",
    "사용할 수 없는 계정입니다": "This account cannot be used", "사용할 수 없는 계정입니다.": "This account cannot be used.", "SYSTEM OWNER는 프로그램 관리자 계정만 들어갈 수 있습니다": "Only the program administrator account can enter SYSTEM OWNER",
    "인터넷 연결을 확인해 주십시오": "Check your internet connection", "PIN이 맞지 않습니다": "Wrong PIN",
    "같은 숫자만 반복한 PIN은 쓸 수 없습니다": "A PIN of one repeated digit is not allowed", "연속된 숫자(123456 등)는 쓸 수 없습니다": "Sequential digits (such as 123456) are not allowed",
    "처음 로그인 — PIN을 바꿔 주십시오": "First login — please change your PIN", "PIN 변경": "Change PIN", "받은 임시 PIN 6자리": "The 6-digit temporary PIN you received", "지금 PIN 6자리": "Current 6-digit PIN", "새 PIN 6자리": "New 6-digit PIN", "새 PIN 한 번 더": "New PIN again",
    "같은 숫자 반복(000000)·연속 숫자(123456)는 쓸 수 없습니다": "Repeated digits (000000) and sequential digits (123456) are not allowed", "두 번 입력한 PIN이 다릅니다": "The two PINs do not match", "바꾸는 중…": "Changing…", "바꾸지 못했습니다": "Could not change the PIN",
    "로그아웃": "Log out", "취소": "Cancel", "PIN을 바꿨습니다.": "Your PIN has been changed.", "PIN은 새 것으로 바뀌었지만 마무리를 저장하지 못했습니다. 새 PIN으로 다시 로그인해 주십시오.": "Your PIN was changed, but the last step was not saved. Please log in again with the new PIN.",
    // 서버(로그인 · 가입 신청 · PIN 변경 함수)가 돌려주는 안내 — 문장이 바뀌면 한글 그대로 보인다
    "이름(아이디) 또는 PIN이 맞지 않습니다.": "Wrong name (login ID) or PIN.",
    "이름은 한글·영문 2~20자로 적어 주십시오. 같은 이름이 있으면 '홍길동2'처럼 숫자를 붙여 주십시오.": "Name must be 2–20 letters (Korean or English). If the name is taken, add a number (e.g. name2).",
    "같은 이름으로 방금 신청이 들어왔습니다. 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오.": "A request with the same name was just sent. If you are a different person, add a number (e.g. name2).",
    "같은 이름으로 이미 가입 신청이 들어와 있습니다. 관리자 승인을 기다려 주십시오. 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오.": "A sign-up request with this name already exists. Please wait for approval. If you are a different person, add a number (e.g. name2).",
    "같은 이름의 계정이 이미 있습니다. 본인이면 그 이름으로 로그인하고(PIN을 잊었으면 관리자에게 초기화 요청), 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오.": "An account with this name already exists. If it is yours, log in with it (ask a manager to reset a forgotten PIN). If you are a different person, add a number (e.g. name2).",
    "현재 PIN이 맞지 않습니다.": "Your current PIN is wrong.", "현재 PIN을 확인해 주십시오.": "Please check your current PIN.", "지금 PIN과 다른 PIN을 정해 주십시오.": "Choose a PIN different from your current one.",
    "PIN을 바꾸지 못했습니다.": "Could not change the PIN.", "계정이 잠겼습니다. 부서 관리자에게 잠금 해제를 요청하십시오.": "Your account is locked. Ask your department manager to unlock it.",
    "가입 승인 대기 중입니다. 관리자(SYSTEM OWNER 또는 부서장)가 승인하면 들어올 수 있습니다.": "Your sign-up is waiting for approval. You can log in after the SYSTEM OWNER or your department head approves it.",
    "신청을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주십시오.": "Could not save the request. Please try again shortly.", "잠시 뒤 다시 신청해 주십시오.": "Please try again shortly.",
    "승인 대기 중인 신청이 너무 많습니다. 관리자에게 먼저 승인을 요청해 주십시오.": "Too many requests are waiting for approval. Ask a manager to approve them first.",
    "부서를 찾지 못했습니다.": "Department not found.", "부서를 다시 골라 주십시오.": "Please choose the department again.", "로그인이 필요합니다.": "Please log in.", "잘못된 요청": "Invalid request"
  };
  Object.assign(GT, { "부서 선택 대기": "Waiting for department", "공용": "Shared", "확인 중": "Checking", "다시": "Retry", "대기": "Waiting",
    "접속 단계": "Connection steps", "연결": "Connect", "인증": "Authenticate", "업무 불러오기": "Load tasks", "서버 연결": "Server connected",
    "오늘 업무 · 객실 · 연동 상태": "Today's tasks · rooms · sync status", "기기 시각": "Device time" });   // 2026-12-18 결정 280 접속 기록 글자
  const GT_RX = [   // 숫자 · 이름이 들어가는 문장
    [/^계정이 잠겼습니다\. (\d+)분 뒤 다시 시도하거나 부서 관리자에게 요청하십시오\.$/, (m, n) => `Your account is locked. Try again in ${n} min, or ask your department manager.`],
    [/^같은 곳에서 로그인 실패가 많습니다\. (\d+)분 뒤 다시 하십시오\. 급하면 부서장에게 요청하십시오\.$/, (m, n) => `Too many failed logins from this network. Try again in ${n} min. If urgent, ask your department head.`],   // 2026-12-18 결정 302(DB 규칙 0080)
    [/^(.+) 소속 계정입니다\. .+ 눌러 다시 로그인해 주십시오$/, (m, d) => `This account belongs to ${gDeptEn(d)}. Choose ${gDeptEn(d)} and log in again`],
    [/^SYSTEM OWNER 또는 (.+) 부서장 · 책임자가 승인하면 이 화면에서 이름과 방금 정한 PIN으로 들어오십시오\. 승인 전에는 로그인되지 않습니다\.$/, (m, d) => `After the SYSTEM OWNER or the ${gDeptEn(d)} head or lead approves, log in here with your name and the PIN you just chose. You cannot log in before approval.`]
  ];
  function tr(v) {
    const t = String(v == null ? "" : v); if (!gEn() || !t) return t;
    if (GT[t]) return GT[t];
    if (/\.$/.test(t) && GT[t.slice(0, -1)]) return GT[t.slice(0, -1)];   // 서버 문장은 끝에 마침표가 붙는다(같은 숫자 반복 · 연속 숫자 · 인터넷 연결)
    const tail = / \(잠금까지 (\d+)회\)$/.exec(t);   // 로그인 실패 뒤에 붙는 남은 횟수
    if (tail) return tr(t.slice(0, tail.index)) + ` (${tail[1]} more ${tail[1] === "1" ? "try" : "tries"} before lock)`;
    for (const [rx, fn] of GT_RX) { const m = rx.exec(t); if (m) return fn(...m); }
    return t;
  }
  const gDeptEn = name => (GATE_DEPTS.find(d => d.name === name) || {}).en || name;
  if (gEn()) document.documentElement.lang = "en";
  const langBtn = () => `<button type="button" class="glang" id="gLang" aria-label="English / 한국어" aria-pressed="${gEn()}">${gEn() ? "한국어" : "EN"}</button>`;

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
    // 2026-12-12 0061 담당 동(home_b, 결정 200). 0061 적용 전 DB(칸 없음)에서도 로그인은 되게 한 칸씩 빼고 다시 읽는다
    let { data, error } = await sb.from("profiles").select(F + ", lead, home_b").eq("user_id", user.id).maybeSingle();
    if (error) ({ data, error } = await sb.from("profiles").select(F + ", lead").eq("user_id", user.id).maybeSingle());
    if (error) ({ data } = await sb.from("profiles").select(F).eq("user_id", user.id).maybeSingle());
    return data && data.active ? data : null;
  }
  async function setSession(user) {
    plWarm(user.id);
    const prof = await personalProfile(user);
    if (prof) {
      const owner = prof.role === "super_admin";
      let dept = prof.departments && DEPTS.includes(prof.departments.code) ? prof.departments.code : "FO";
      if (dept === "MG" && !owner) dept = "MN";              // 관리자(MG) 화면은 프로그램 관리자만
      if (!DEPTS.includes(dept)) dept = "FO";   // 예전 매니지먼트(MN) 계정은 프론트로
      // [web] 부서장(dept_admin) = 자기 부서 직원·권한 관리. 다른 부서 화면은 SYSTEM OWNER만
      OPS.Auth = { kind: "personal", uid: user.id, login_id: prof.login_id, name: prof.name, title: prof.title, role: prof.role, dept, deptName: prof.departments ? prof.departments.name : dept, owner, head: !owner && prof.role === "dept_admin", lead: !owner && prof.role === "staff" && prof.lead === true, admin: owner || prof.role === "dept_admin", allowed: owner ? DEPTS.slice() : [dept], mustChangePin: prof.must_change_pin, homeB: prof.home_b || "", hbKnown: "home_b" in prof, lock, changePin: () => showChangePin(false) };   // homeB = 0061 담당 동(키핑)
      if (window.OPS_VIEW) OPS.Auth = await OPS_VIEW.apply(OPS.Auth, sb);   // 636 직원 화면 보기: SYSTEM OWNER가 고른 직원 계정 값으로(보기만)
      const V = OPS.Auth.view && OPS.Auth; installUserApi(V ? { user_id: V.uid, name: V.name, title: V.title, role: V.role } : prof);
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
  const outMark = () => { if (started) try { sessionStorage.setItem("ops.intro", "out"); } catch (e) {} };   // 쓰다가 로그인 화면으로 돌아감 → 인트로(web/space-intro.js, 결정 491)
  function startApp() {
    if (started) return; started = true;
    try { TAB.setItem(LAST_KEY, String(Date.now())); } catch (e) {}   // 들어온 시각 = 마지막 사용(화면 파일을 불러오는 중 새로고침해도 로그인 유지)
    if (window.OPS_PRELOAD) window.OPS_PRELOAD();   // 2026-12-27 화면 파일을 한꺼번에 받아 둠(index.html, 이미 했으면 아무것도 안 함) — 실행은 아래에서 하나씩 순서대로
    bootCover();
    document.body.classList.remove("gated");   // 업무 화면은 로딩 판 밑에서 제 크기로 그린다(숨긴 채 그리면 판 · 표 치수가 0이 됨)
    (function next(i, again) {
      if (i >= APP_SCRIPTS.length) { afterApp(); return; }
      const s = document.createElement("script");
      s.src = APP_SCRIPTS[i] + (window.OPS_V ? "?v=" + window.OPS_V + (again ? "&r=1" : "") : "");   // [web] 배포 버전마다 새 파일
      s.onload = () => next(i + 1);
      s.onerror = () => { if (again) bootFail(); else { s.remove(); next(i, true); } };   // 2026-12-27 잠깐 끊긴 것이면 그 파일만 한 번 더(미리 받기가 실패한 것도 여기로 온다). 또 못 받으면 멈추고 [다시 불러오기] — 빠진 채 다음으로 가지 않음
      document.body.appendChild(s);
    })(0);
  }
  // ---------- 2026-12-21 새로고침 · 첫 접속 때 깨진 화면이 잠깐 보이던 것(Ops 11 전달 대표 지적) ----------
  //   원인(재현 그림으로 확인): 로그인 · 새로고침 직후 로딩 판을 바로 걷고 화면 파일 33개를 하나씩 받았다. 그동안 아직 앱이 손대지 않은
  //   HTML 뼈대(예전 머리줄 "1인 시험판" · "작성자 이름" 칸 · 빈 시계 "--:--:--" · "저장소 연결 중" · 빈 본문)가 그대로 보였고,
  //   이어서 자료가 오기 전 숫자 0인 첫 화면이 한 번 그려졌다가 바뀌었다.
  //   고침: 로딩 판(UHC · "업무 화면 불러오는 중")을 덮은 채 두고, 앱이 자료를 받아 첫 화면을 다 그렸다고 알리면(ops-ready) 걷는다.
  //   늦으면: 5초 뒤 판에 [다시 불러오기] 안내, 화면 파일을 다 받은 뒤 8초가 지나도 알림이 없으면 판을 걷는다(앱의 연결 안내가 이어 받음).
  //   기능 · 권한 · 누름 수는 그대로(판은 기다리는 동안에만 있다).
  const BOOT = { on: false, t5: 0, tMax: 0, failed: false };
  function bootCover() {
    const g = $("gate"); BOOT.on = true;
    g.classList.remove("over", "gsp", "gv3"); g.classList.add("gboot"); g.hidden = false;
    g.innerHTML = `<div class="gbox" role="status" aria-live="polite"><div class="glogo">UHC<small>OPERATION SYSTEM · HOTEL INTEGRATED MANAGEMENT</small></div><div class="gmsg">${gEn() ? "Loading…" : "업무 화면 불러오는 중…"}</div><div class="gslow" id="gSlow" hidden></div></div>`;
    BOOT.t5 = setTimeout(() => bootSlow(false), 5000);
    addEventListener("ops-ready", bootDone, { once: true });
  }
  function bootSlow(fail) {
    const w = $("gSlow"); if (!BOOT.on || !w) return;
    const en = gEn();
    w.innerHTML = `<p>${esc(fail ? (en ? "Some screen files could not be loaded. Check the internet connection." : "화면 파일 일부를 받지 못했습니다. 인터넷 연결을 확인해 주십시오.")
      : (en ? "This is taking longer than usual." : "평소보다 오래 걸립니다."))}</p><button type="button" class="gbtn" id="gReload">${en ? "Reload" : "다시 불러오기"}</button>`;
    w.hidden = false;
    $("gReload").addEventListener("click", () => { window.OPS_LEAVING = true; location.reload(); });
  }
  function bootFail() { BOOT.failed = true; clearTimeout(BOOT.t5); bootSlow(true); }
  function bootDone() {
    if (!BOOT.on || BOOT.failed) return;
    BOOT.on = false; clearTimeout(BOOT.t5); clearTimeout(BOOT.tMax);
    const g = $("gate"); if (!g.classList.contains("gboot")) return;   // 그사이 다른 화면(잠금 · PIN 바꾸기)이 판을 쓰고 있으면 건드리지 않음
    g.hidden = true; g.classList.remove("gboot"); g.innerHTML = "";
  }
  // ---------- [web] 2026-12-07 직원 보호 서약(대표 결정 12-07 · DB 규칙 0034) ----------
  //   (2026-12-28 대표 결정 580, 원문 "가입 시 1회만 표시 - 기존 가입자는 다음 로그인 때 1회만 표시 … 약관이 바뀌면 다시 동의받기") 계정마다 문구 판 하나에 1번만(공용 PIN 계정도 계정당 1번).
  //     12/17 결정("로그인할 때마다")을 바꿈. 근거 = 서버 기록 staff_pledges(계정 · 판 · 시각). 지금 판 이상에 동의한 줄이 있으면 띄우지 않고, 없으면 1번.
  //     동의가 확인된 계정 · 판은 이 기기에 적어 둔다(plKey) → 다음부터 서버에 묻지 않아 인터넷이 느려도 막히지 않는다. 판이 오르면 적어 둔 것이 낮아져 다시 묻는다.
  //     적어 둔 것이 없고 서버도 확인하지 못하면 [다시 확인](업무 화면으로 가지 않음).
  //   기록은 서버 표 staff_pledges에 추가만 된다(계정 · 시각 · 지점은 서버가 채움). 저장에 실패하면 넘어가지 않고 [다시 보내기].
  //   건너뛰는 길은 없다(2026-12-08): 0034가 운영 DB에 들어간 뒤 "표 없음이면 건너뜀"을 지웠고, 서약 문구 파일(web/pledge.js)이 없을 때도 막는다(원칙 5 — 실수는 구조로 막는다).
  //     · 동의 기록을 확인하지 못함(표 없음 포함 · 연결 끊김 · 401 · 403 · 5xx · 시간 초과) → [다시 확인]
  //     · 서약 문구 파일이 없음(index.html에서 줄이 빠짐 · 내려받기 실패 · 스크립트 오류) → "서약 화면을 불러오지 못했습니다" + [다시 확인](파일부터 다시 받는다)
  //   한계: 서버는 0028 손님 정보만 서약 여부(pledge_ok)로 막는다. 다른 업무는 서버에서 서약 여부를 보지 않는다(화면을 거치지 않는 고의 우회는 막지 못함)
  //   기기에 적는 것은 계정 번호와 판 번호뿐이다(이름 없음 · 권한 근거가 아님 — 손님 정보는 서버가 pledge_ok로 다시 본다)
  const PL = { on: false, checked: false, busy: false, err: false, chk: false, nf: false };   // chk = 확인 실패 화면 · nf = 서약 문구 파일이 없음
  const plKey = uid => "ops.pledge:" + uid;   // 이 창(sessionStorage)과 이 기기(localStorage)에 같은 이름으로
  const PL_WAIT = 8000;
  // 서약 문구 파일이 없을 때 쓰는 최소 안내(그 파일 없이도 막는 화면은 그려야 한다). 서약 본문은 여기에 두지 않는다(본문 · 판 번호는 web/pledge.js 한 곳)
  const PL_NF = {
    ko: { title: "직원 보호 서약", checking: "서약 화면을 다시 불러오는 중…", recheck: "다시 확인", outPlain: "로그아웃", checkFail: "서약 화면을 불러오지 못했습니다. 인터넷 연결을 확인하고 [다시 확인]을 눌러 주십시오. 불러오기 전에는 업무 화면으로 넘어가지 않습니다." },
    en: { title: "Staff pledge", checking: "Loading the pledge screen again…", recheck: "Check again", outPlain: "Log out", checkFail: "The pledge screen could not be loaded. Check the internet connection and press [Check again]. You cannot continue until it is loaded." }
  };
  const plLoad = () => new Promise(ok => {   // 서약 문구 파일을 다시 받는다(있으면 그대로)
    if (window.OPS_PLEDGE) { ok(true); return; }
    const s = document.createElement("script"); s.src = "web/pledge.js?v=" + encodeURIComponent(window.OPS_V || "") + "&r=" + Date.now();
    s.onload = () => ok(!!window.OPS_PLEDGE); s.onerror = () => ok(false); document.head.appendChild(s); setTimeout(() => ok(!!window.OPS_PLEDGE), PL_WAIT);
  });
  async function pledgeState() {   // "ok" 동의함 · "need" 동의 필요 · "fail" 확인하지 못함 · "nofile" 서약 문구 파일이 없음. 건너뜀("off")은 없다
    const P = window.OPS_PLEDGE; if (!P || !P.ver || !P.ko || !P.en) return "nofile"; if (!OPS.Auth || !OPS.Auth.uid) return "fail"; if (OPS.Auth.view) return "ok";   // 636: 대표가 이미 들어온 뒤에만 켜진다
   
    const uid = OPS.Auth.uid; if (plKnown(uid)) return "ok";
    const q = PLQ.uid === uid && PLQ.p && Date.now() - PLQ.at < PL_WAIT ? PLQ.p : plAsk(uid); PLQ.p = null;   // setSession이 계정 정보와 함께 미리 물어 둔 답이 있으면 그것을 쓴다
    return q;
  }
  const plKnown = uid => { const v = window.OPS_PLEDGE.ver; for (const st of [() => TAB, () => localStorage]) try { if (+st().getItem(plKey(uid)) >= v) return true; } catch (e) {} return false; };
  const plKeep = () => { if (OPS.Auth.view) return; for (const st of [() => TAB, () => localStorage]) try { st().setItem(plKey(OPS.Auth.uid), String(window.OPS_PLEDGE.ver)); } catch (e) {} };
  const PLQ = { uid: "", p: null, at: 0 };
  function plAsk(uid) {   // 서버에 "이 계정이 지금 판에 동의했나"를 묻는다. 잠깐 끊긴 것이면 한 번 더, 모두 합쳐 PL_WAIT까지만
    const one = async () => { try { const { data, error } = await sb.from("staff_pledges").select("version").eq("user_id", uid).gte("version", window.OPS_PLEDGE.ver).limit(1); return error || !Array.isArray(data) ? "fail" : data.length ? "ok" : "need"; } catch (e) { return "fail"; } };
    return Promise.race([one().then(r => r === "fail" ? new Promise(k => setTimeout(k, 400)).then(one) : r), new Promise(k => setTimeout(() => k("fail"), PL_WAIT))]);
  }
  const plWarm = uid => { const P = window.OPS_PLEDGE; PLQ.uid = uid; PLQ.at = Date.now(); PLQ.p = P && P.ver && !plKnown(uid) ? plAsk(uid) : null; };   // 계정 정보를 받는 동안 같이 물어 기다림을 늘리지 않는다
  const plDone = () => { plKeep(); PL.on = false; startApp(); };
  async function enter(again) {   // 업무 화면으로 가는 길은 "ok" 하나뿐
    if (again) await plLoad();     // [다시 확인]: 서약 문구 파일이 없었으면 그것부터 다시 받는다
    S.busy = true; let s; try { s = await pledgeState(); } finally { S.busy = false; }   // 묻는 동안 숫자판이 눌리지 않게
    if (s === "ok") { plDone(); return; }
    Object.assign(PL, { on: true, checked: false, busy: false, err: false, chk: s !== "need", nf: s === "nofile" }); const g = $("gate"); g.hidden = false; g.classList.remove("over"); renderPledge();
  }
  function renderPledge() {
    const P = window.OPS_PLEDGE, T = PL.nf || !P ? (gEn() ? PL_NF.en : PL_NF.ko) : (gEn() ? P.en : P.ko), A = OPS.Auth || {};
    const who = A.kind === "personal" ? (A.name || "") + (A.title ? " " + A.title : "") : (A.label || "");
    $("gate").classList.remove("gsp"); $("gate").classList.add("gv3");   // 2026-12-17 v3 모양(서약 · PIN 바꾸기 공통, 구역 11번)
    if (PL.chk) {   // 동의 기록을 확인하지 못함: 서약도 업무 화면도 보여 주지 않고 다시 확인만
      $("gate").innerHTML = `<div class="gbox gpl" id="gPledge">${langBtn()}
        <h1 class="gpl-t">${esc(T.title)}</h1>
        <div class="gmsg ${PL.busy ? "" : "err"}" role="status">${esc(PL.busy ? T.checking : T.checkFail)}</div>
        <button type="button" class="gpl-go" id="gPlRe" ${PL.busy ? "disabled" : ""}>${esc(T.recheck)}</button>
        <button type="button" class="gback" id="gPlOut" ${PL.busy ? "disabled" : ""}>${esc(T.outPlain)}</button>
      </div>`;
      return;
    }
    $("gate").innerHTML = `<div class="gbox gpl" id="gPledge">${langBtn()}
      <h1 class="gpl-t">${esc(T.title)}</h1>
      <p class="gpl-top">${esc(T.top)}</p>
      <ol class="gpl-l">${T.items.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
      <p class="gpl-n">${esc(T.note)}</p>
      <label class="gpl-c"><input type="checkbox" id="gPlChk" ${PL.checked ? "checked" : ""} ${PL.busy ? "disabled" : ""}><span>${esc(T.check)}</span></label>
      <div class="gmsg ${PL.err ? "err" : ""}" role="status">${esc(PL.busy ? T.saving : PL.err ? T.fail : PL.checked ? "" : T.hint)}</div>
      <button type="button" class="gpl-go" id="gPlGo" ${PL.checked && !PL.busy ? "" : "disabled"}>${esc(PL.err ? T.retry : T.go)}</button>
      <p class="gpl-v">${who ? esc(who) + " · " : ""}${esc(T.ver)} ${P.ver}</p>
      <button type="button" class="gback" id="gPlOut" ${PL.busy ? "disabled" : ""}>${esc(T.out)}</button>
    </div>`;
  }
  async function pledgeAgree() {
    if (!PL.checked || PL.busy) return;
    PL.busy = true; PL.err = false; renderPledge();
    let ok = false;
    try {
      const { error } = await sb.from("staff_pledges").insert({ version: window.OPS_PLEDGE.ver, lang: gEn() ? "en" : "ko" });
      ok = !error || error.code === "23505" || /duplicate key/i.test(error.message || "");   // 같은 계정 · 같은 판이 이미 있음(다른 창에서 먼저 동의) = 저장된 것
    } catch (e) { ok = false; }
    PL.busy = false;
    if (ok) { plDone(); return; }
    PL.err = true; renderPledge();
  }
  document.addEventListener("change", e => {   // 다시 그리지 않고 단추 · 안내만 바꾼다(체크 칸의 글쇠 초점 유지)
    if (!PL.on || !e.target || e.target.id !== "gPlChk") return;
    PL.checked = e.target.checked; $("gPlGo").disabled = !PL.checked || PL.busy;
    if (!PL.err) { const T = gEn() ? window.OPS_PLEDGE.en : window.OPS_PLEDGE.ko, m = document.querySelector("#gPledge .gmsg"); if (m) m.textContent = PL.checked ? "" : T.hint; }
  });
  document.addEventListener("click", e => {
    if (!PL.on) return;
    if (e.target.closest("#gPlGo")) { pledgeAgree(); return; }
    if (e.target.closest("#gPlRe")) { if (!PL.busy) { PL.busy = true; renderPledge(); enter(true); } return; }
    if (e.target.closest("#gPlOut")) { if (!PL.busy) lock(); return; }
  });

  function afterApp() {
    BOOT.tMax = setTimeout(bootDone, 8000);   // 앱이 다 됐다고 알리지 못해도(서버 응답 없음 등) 8초 뒤엔 판을 걷는다 — 앱 안 연결 안내가 이어 받는다
    // 실시간 연결이 끊겼다고 확인되면(망이 실시간을 막음 등 — 자료 받기가 연결 뒤라 자료가 늦게 옴) 8초를 기다리지 않고, 업무 화면이 그려지는 대로 판을 걷는다
    const downNow = () => { const c = OPS.Conn; if (!BOOT.on || !c || c.state !== "down") return; const v = $("view"); if (v && v.children.length) bootDone(); else setTimeout(downNow, 100); };
    addEventListener("ops-conn", downNow); downNow();
    addHeader(); if (window.OPS_VIEW) OPS_VIEW.mount();   // 636 직원 화면 보기(메뉴 서랍, SYSTEM OWNER만)
    startIdle();
    if (window.OPS_STAFF && (OPS.Auth.admin || OPS.Auth.lead || OPS.Auth.legacyOwner)) window.OPS_STAFF.mount();
    if (window.OPS_FEEDBACK) window.OPS_FEEDBACK.mount();   // 의견 보내기(모든 계정)
    if (window.OPS_PUSH) window.OPS_PUSH.mount();   // 잠금 화면 알림(웹 푸시 0035, 개인 계정)
    if (window.OPS_AUDITLOG) setTimeout(() => window.OPS_AUDITLOG.mount(), 600);   // 감사 로그(OWNER · 부서장 — 0052, 서버 0039가 있을 때만)
    if (window.OPS_HEADER) setTimeout(() => window.OPS_HEADER.mount(), 0);
    if (window.OPS_PRESENCE) setTimeout(() => window.OPS_PRESENCE.mount(), 300);   // 지금 접속 중(옆 메뉴)
    if (window.OPS_CHAT) setTimeout(() => window.OPS_CHAT.mount(), 400);
    if (window.OPS_SOS) setTimeout(() => window.OPS_SOS.mount(), 450);   // 2026-12-23 긴급 알림 띠(결정 485, DB 규칙 0103이 있을 때만)
    if (window.OPS_NOTICE) setTimeout(() => window.OPS_NOTICE.mount(), 500); if (window.OPS_PAPA) setTimeout(() => window.OPS_PAPA.mount(), 700);   // PAPA = 결정 545(DB 규칙 0109가 있을 때만)   // 2026-12-19 공지(DB 규칙 0087이 있을 때만 보임)   // 2026-12-18 업무 채팅(결정 289 ~ 294, DB 규칙 0074가 있을 때만 단추가 보임)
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

  // 기기 종류(0086 「로그인 기록」) — 서버 함수 login의 deviceOf(supabase/functions/_shared/common.ts)와 같은 규칙. User-Agent 원문은 보내지 않는다
  function devOf() {
    const u = String((navigator && navigator.userAgent) || "");
    if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return "태블릿 · iPad";
    if (/iPhone|iPod/.test(u)) return "휴대폰 · iPhone";
    if (/Android/.test(u)) return /Mobile/.test(u) ? "휴대폰 · Android" : "태블릿 · Android";
    if (/Macintosh|Mac OS X/.test(u)) return "PC · Mac";
    if (/Windows/.test(u)) return "PC · Windows";
    if (/Linux|CrOS/.test(u)) return "PC · 기타";
    return "기타";
  }
  // 잠금: 이 기기의 로그인 정보를 즉시 지운다(서버 응답을 기다리다 로그인이 남는 일이 없게)
  let locking = false;
  async function lock(auto) {   // auto = 미사용 자동 잠금
    if (locking) return; locking = true;
    if (window.OPS_VIEW && OPS_VIEW.on()) OPS_VIEW.end();   // 636: 보는 중을 끝내고 대표 계정으로 나간다(막기도 풀림)
    // 2026-12-23 이 기기 알림 끄기(web/push.js leave) — 안 되거나 느려도 로그아웃은 된다(1.5초까지만 기다림)
    const pushOff = window.OPS_PUSH && window.OPS_PUSH.leave ? Promise.race([window.OPS_PUSH.leave(auto === true), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : null;
    // 2026-12-19 결정 334 · DB 규칙 0086: 개인 계정 로그아웃을 「로그인 기록」에 한 줄(기기 종류만). 서버에 함수가 없거나 느리면 기다리지 않고 나간다(0.8초)
    if (OPS.Auth && OPS.Auth.kind === "personal") try { await Promise.race([sb.rpc("audit_logout", { p_dev: devOf() }), new Promise(r => setTimeout(r, 800))]); } catch (e) {}
    if (pushOff) await pushOff;
    try { await Promise.race([sb.auth.signOut({ scope: "local" }), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
    try { TAB.removeItem(AUTH_KEY); TAB.removeItem(LAST_KEY); localStorage.removeItem(AUTH_KEY); localStorage.removeItem("opsFrameUi:role"); localStorage.removeItem("opsNA:v1"); } catch (e) {}   // 2026-12-06 야간 검수(na/) 출입 표도 지운다
    try { sessionStorage.removeItem("ops.view"); sessionStorage.removeItem("ops.phDraft"); sessionStorage.removeItem("ops.phNoCap"); sessionStorage.removeItem("ops.ntcPop"); } catch (e) {}   // ERR-068: 잠그면 "보던 자리"도 지운다(다음 사람은 자기 부서 첫 화면부터)
    try { Object.keys(sessionStorage).filter(k => k.indexOf("ops.find:") === 0).forEach(k => sessionStorage.removeItem(k)); } catch (e) {}   // 2026-12-07 업무 검색 "최근에 찾은 것"도 지운다(js/app.js findForget과 같은 칸)
    outMark();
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
    setInterval(() => { if (Date.now() - last > min * 60000) lock(true); else mark(); }, 30000);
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
  const WD = ["일", "월", "화", "수", "목", "금", "토"], WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const clockTxt = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return gEn() ? `${p(d.getHours())}:${p(d.getMinutes())} · ${WD_EN[d.getDay()]}, ${MON_EN[d.getMonth()]} ${d.getDate()}` : `${p(d.getHours())}:${p(d.getMinutes())} · ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
  // 2026-12-17 로그인 v3(테크 + 아이폰): 시각만 크게 · 날짜는 작게 — 글자(textContent)는 그대로 "10:46 · 12월 17일 (목)"
  const clockHtml = () => { const t = clockTxt(), i = t.indexOf(" · "); return `<b>${esc(t.slice(0, i))}</b><i class="gsep"> · </i><span>${esc(t.slice(i + 3))}</span>`; };
  setInterval(() => { const c = $("gClock"); if (c) c.innerHTML = clockHtml(); }, 15000);
  const canPin = () => S.mode === "personal" || (S.mode === "legacy" && !!S.pick) || (S.mode === "signup" && S.su && S.su.step > 0 && !S.su.done);
  const PIN_LEN = () => (S.mode === "legacy" ? 4 : 6);

  function dots() { return `<div class="gdots" id="gDots" tabindex="0" role="textbox" aria-label="${gEn() ? `PIN: ${S.pin.length} digits entered` : `PIN ${S.pin.length}자리 입력됨`}">${Array.from({ length: PIN_LEN() }, (_, i) => `<i class="${i < S.pin.length ? "on" : ""}"></i>`).join("")}</div>`; }
  function pad() { return `<div class="gpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join("")}<button type="button" data-k="C" class="sm">${esc(tr("지움"))}</button><button type="button" data-k="0">0</button><button type="button" data-k="B" class="sm" aria-label="${esc(tr("한 자리 지우기"))}">←</button></div>`; }
  function msg(d) { return `<div class="gmsg ${S.err ? "err" : ""}" role="status">${esc(tr(S.msg || d))}</div>`; }
  const logo = () => `<div class="glogo">UHC<small>OPERATION SYSTEM · HOTEL INTEGRATED MANAGEMENT</small></div>${CFG.env !== "prod" ? `<div class="genv">${esc(CFG.name)} ${esc(tr("환경"))}</div>` : ""}`;
  /* 브랜드 첫 화면(2026-12-01). 공식 로고 파일이 저장소에 없어 글자 워드마크(임시)를 쓴다 — 로고를 다시 그리지 않는다.
     SYSTEM STATUS는 꾸밈 글자가 아니라 실제 서버 응답(/auth/v1/health)으로 정한다: 확인 중 → CONNECTED / OFFLINE */
  const SYS = { st: "checking", at: 0 };
  const SYS_TXT = { checking: "CHECKING", ok: "CONNECTED", down: "OFFLINE" };
  const SYS_KO = { checking: "서버 연결 확인 중", ok: "서버 연결됨", down: "서버 응답 없음 — 인터넷 연결을 확인해 주십시오" };
  function sysHtml() { return `<span class="gsys-d" aria-hidden="true"></span><b>${SYS_TXT[SYS.st]}</b><small>${esc(tr(SYS_KO[SYS.st]))}</small>`; }
  /* 2026-12-18 대표 결정 280 = A 운영 콘솔: 왼쪽 판 아래 = 접속 기록(고정폭) + 단계 01 연결 · 02 인증 · 03 업무 불러오기.
     줄마다 실제 상태만 적는다 — 로그인 전에 아는 값은 서버 응답(/auth/v1/health) · 응답 시간 · 지점 · 환경 · 버전 · 기기 시각뿐이고,
     예약표 · 청소표 연동 · 객실 자료는 로그인 뒤에만 읽으므로 "—"로 둔다. 기다리게 하는 연출 없음(줄은 일이 일어날 때 바뀜). 움직임 줄이기면 커서 깜빡임 끔(CSS) */
  const hms = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  function conState() {
    const sys = SYS.st, auth = S.mode === "pick" ? "pick" : S.busy ? "busy" : S.err ? "err" : "wait";
    return { s1: sys === "ok" ? "done" : sys === "down" ? "err" : "now", s2: sys === "ok" ? (auth === "err" ? "err" : "now") : "", s3: "" };
  }
  function conHtml() {
    const c = conState(), d = S.dept ? gDept(S.dept) : null, nm = d ? dBig(d) : "";
    const authTxt = S.mode === "pick" ? tr("부서 선택 대기")
      : S.mode === "signup" ? `${nm} · ${tr("가입 신청")} ${S.su && S.su.done ? "3/3" : ((S.su ? S.su.step : 0) + 1) + "/3"}`
      : S.mode === "legacy" ? `${nm} · ${tr("공용")} · PIN ${S.pin.length}/${PIN_LEN()}`
      : `${nm} · ${S.id || tr("이름")} · PIN ${S.pin.length}/${PIN_LEN()}`;
    const aSt = S.mode === "signup" && S.su && S.su.done ? `<b class="ok">SENT</b>` : S.busy ? `<b class="wa">${esc(tr("확인 중"))}</b>` : S.err ? `<b class="er">${esc(tr("다시"))}</b>` : `<b class="wa">${esc(tr("대기"))}<i class="gcur" aria-hidden="true"></i></b>`;
    const st = k => c[k] === "done" ? "done" : c[k] === "err" ? "err" : c[k] === "now" ? "now" : "";
    return `<ol class="gstep" aria-label="${esc(tr("접속 단계"))}"><li class="${st("s1")}">${c.s1 === "done" ? "✓ " : ""}01 ${esc(tr("연결"))}</li><li class="${st("s2")}">02 ${esc(tr("인증"))}</li><li>03 ${esc(tr("업무 불러오기"))}</li></ol>
      <div class="glog" role="log" aria-live="polite">
        <div><span class="t">${SYS.at ? hms(SYS.at) : "--:--:--"}</span><span class="c">SYS</span><span class="m">SYSTEM STATUS · ${esc(tr(SYS.st === "ok" ? "서버 연결" : SYS_KO[SYS.st]))}${SYS.ms != null && SYS.st === "ok" ? ` · ${SYS.ms}ms` : ""}</span><b class="gsys" data-gsys data-st="${SYS.st}">${SYS_TXT[SYS.st]}</b></div>
        <div><span class="t">${hms(CON.t0)}</span><span class="c">SITE</span><span class="m">BRANCH ${esc(CFG.branch || "SEOCHO")} · INTEGRATED · ${CFG.env === "prod" ? "PRODUCTION" : "STAGING"}</span><b class="ok">OK</b></div>
        <div class="${S.mode === "pick" ? "dim" : ""}"><span class="t">${CON.at ? hms(CON.at) : "--:--:--"}</span><span class="c">AUTH</span><span class="m">${esc(authTxt)}</span>${aSt}</div>
        <div class="dim"><span class="t">--:--:--</span><span class="c">LOAD</span><span class="m">${esc(tr("오늘 업무 · 객실 · 연동 상태"))}</span><b class="pe">—</b></div>
      </div>
      <div class="gcon-f"><span>${esc((window.OPS && OPS.VERSION) || "")}</span><span>${esc(tr("기기 시각"))} <span id="gConClk">${hms(Date.now())}</span></span></div>`;
  }
  const CON = { t0: Date.now(), at: 0 };
  function paintSys() { document.querySelectorAll("[data-gcon]").forEach(e => { e.innerHTML = conHtml(); }); document.querySelectorAll("[data-gsys]:not(.gsys)").forEach(e => { e.dataset.st = SYS.st; e.innerHTML = sysHtml(); }); }
  setInterval(() => { const c = $("gConClk"); if (c) c.textContent = hms(Date.now()); }, 1000);
  async function checkSys() {
    const ac = typeof AbortController === "function" ? new AbortController() : null, t = ac && setTimeout(() => ac.abort(), 6000), t0 = Date.now();
    try { const r = await fetch(CFG.supabaseUrl + "/auth/v1/health", { headers: { apikey: CFG.supabaseKey }, cache: "no-store", signal: ac ? ac.signal : undefined }); SYS.st = r.ok ? "ok" : "down"; SYS.ms = r.ok ? Date.now() - t0 : null; }
    catch (e) { SYS.st = "down"; SYS.ms = null; }
    finally { if (t) clearTimeout(t); SYS.at = Date.now(); paintSys(); }
  }
  // 첫 화면이 떠 있는 동안만 30초마다 다시 확인(들어간 뒤에는 앱의 연결 표시가 맡는다)
  setInterval(() => { const g = $("gate"); if (g && !g.hidden && !g.classList.contains("over")) checkSys(); }, 30000);
  // 2026-12-14 디자인 기준 v1 1장(적용 10번, Ops 7기): 로고 짝(UHC | OPERATION SYSTEM) 크게 → 아래 HOTEL INTEGRATED MANAGEMENT · 회사 이름. 글자는 그대로, 배치만
  // 2026-12-17 로그인 v3: 왼쪽 판에 층 3개짜리 도면 그림(장식 · 가짜 점, 실제 객실 · 손님 값 아님) — 현황판 배치도 시안 v3.1과 같은 모양 말
  function planArt() {
    const C = ["#3DDC84", "#38D4DC", "#38D4DC", "#FF6B6B", "#F0B44C", "#38D4DC", "#3DDC84", "#8E8E96"];
    const floor = f => { let r = "";
      for (let i = 0; i < 9; i++) for (const y of [0, 112]) { const x = i * 40, k = (i * 7 + f * 3 + (y ? 5 : 0)) % C.length;
        r += `<rect x="${x + 2}" y="${y + 2}" width="36" height="84" rx="3"/>` + (i === 4 ? "" : `<circle class="${(i + f + (y ? 1 : 0)) % 4 ? "" : "bl"}" style="--d:${((i * 3 + f * 5 + (y ? 2 : 0)) % 9) * .45}s" cx="${x + 31}" cy="${y + 10}" r="3.6" fill="${C[k]}"/>`); }
      return `<svg class="gpl-f gpl-f${f}" viewBox="-6 -6 372 210"><path class="gpl-o" d="M0 0H360V198H0Z"/><path class="gpl-c" d="M0 92H360M0 108H360"/><rect class="gpl-k" x="162" y="2" width="36" height="84" rx="3"/>${r}</svg>`; };
    return `<div class="gplan">${[0, 1, 2].map(floor).join("")}</div>`;
  }
  // 2026-12-23 대표 지시(시안 7): 로그인 화면 = 우주 공간 하나(web/space-intro.js). 캔버스를 못 쓰는 기기는 예전 도면 그림(planArt) · 예전 화면 그대로
  const space = () => !!(window.OPS_SPACE && window.OPS_SPACE.supported());
  function paintGate(g, html) {
    const on = space(); g.classList.add("gsp"); g.classList.remove("gv3"); g.classList.toggle("gspace", on);
    g.innerHTML = html; if (on) window.OPS_SPACE.mount(g, S.mode !== "pick");
  }
  function brandPanel() {
    return `<aside class="gbrand" aria-label="UHC OPERATION SYSTEM">
      <div class="gb-lk"><div class="gb-id"><span class="gb-wm" title="임시 글자 워드마크 — 공식 로고 파일로 바꿀 자리">UHC</span><b class="gb-os"><span>OPERATION</span> <span>SYSTEM</span></b></div>
      <div class="gb-tt"><span>HOTEL INTEGRATED MANAGEMENT</span><span class="gb-co">URBAN HOST COMPANY</span></div></div>
      <div class="gb-fac" aria-hidden="true">${space() ? "" : planArt() + "<i></i>"}</div>
      <div class="gcon" data-gcon>${conHtml()}</div>
    </aside>`;
  }
  // 왼쪽 브랜드 · 오른쪽 로그인(휴대폰은 위아래). 업무 화면에는 브랜드 그림을 쓰지 않는다
  function shell(inner, wide) {
    // 화면이 바뀔 때만 등장 움직임(gin) — 키패드를 누를 때마다 다시 그리므로 같은 화면에서는 움직이지 않는다
    const scr = [S.mode, S.dept, S.su && S.su.step, S.su && S.su.done].join("|"), gin = scr !== shell.last ? " gin" : ""; shell.last = scr;
    return `<div class="gsplit ${wide ? "" : "gs-pin"}">${brandPanel()}<div class="gmain"><div class="gbox ${wide ? "gwide" : ""}${gin}">
      <div class="ghead"><span class="gclock" id="gClock">${clockHtml()}</span>${CFG.env !== "prod" ? `<span class="genv">${esc(CFG.name)} ${esc(tr("환경"))}</span>` : ""}${langBtn()}</div>${inner}</div></div></div>`;
  }

  const dBig = d => gEn() && d.id !== "MG" && d.en ? d.en : d.name, dSmall = d => gEn() ? (d.id === "MG" ? tr(d.en) : d.name) : d.en;
  function deptHead(id) {
    const d = gDept(id);
    return `<div class="gdh lk-${d.id}"><span class="ic">${gIcon(d.id, 30)}</span><b>${esc(dBig(d))}</b><small>${esc(dSmall(d))}</small></div>`;
  }
  function renderGate() {
    const g = $("gate"); if (S.mode !== "pick") CON.at = Date.now();
    const foot = gEn() ? `<p class="gfoot">On a shared device, press <b>Lock</b> when you finish.</p>` : `<p class="gfoot">공용 기기는 사용 후 <b>잠금</b>을 눌러 주십시오.</p>`;
    if (S.mode === "pick") {
      paintGate(g, shell(`<p class="lkq">${esc(tr("부서를 선택해 주십시오"))}</p>${S.msg ? msg("") : ""}
        <div class="lkd">${GATE_DEPTS.map(d => `<button type="button" data-gdept="${d.id}" class="lk-${d.id}"><span class="ic">${gIcon(d.id, 48)}</span><b>${esc(dBig(d))}</b><small>${esc(dSmall(d))}</small></button>`).join("")}</div>
        ${foot}<button type="button" class="gowner" id="gOwner" data-gdept="MG">${gIcon("MG", 14)}${esc(tr("SYSTEM OWNER 로그인"))}</button>`, true));
      if (!SYS.at) checkSys();
      gHist(); return;
    }
    let body;
    if (S.mode === "personal") {
      body = `<button type="button" class="gback" id="gBack">${esc(tr("← 부서 다시 고르기"))}</button>${deptHead(S.dept)}
        <form class="gform" id="gIdForm" autocomplete="off">
          <label class="gid"><span>${esc(tr("이름"))}</span><input id="gId" value="${esc(S.id)}" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="${esc(tr("예: 홍길동"))}" aria-label="${esc(tr("이름(아이디)"))}"></label>
        </form>
        ${dots()}${msg("이름을 적고 PIN 6자리를 누르십시오")}${pad()}
        ${SIGNUP_DEPTS.includes(S.dept) ? `<button type="button" class="gsignup" id="gSignup">${esc(tr("처음이신가요?"))} <b>${esc(tr("가입 신청"))}</b></button>` : ""}
        ${legacyOn() && LEGACY_ACC[S.dept] ? `<button type="button" class="gback" id="gLegacy">${esc(tr(S.dept === "MG" ? "SYSTEM OWNER 공용 PIN으로 들어가기" : "부서 공용 PIN으로 들어가기"))} ${esc(tr("(병행 기간)"))}</button>` : ""}`;
    } else if (S.mode === "signup") {
      const u = S.su;
      if (u.done) {
        body = `${deptHead(S.dept)}<div class="gdone" role="status"><b>${esc(tr("가입 신청을 보냈습니다"))}</b><span>${esc(dBig(gDept(S.dept)))} · ${esc(u.name)}</span>
          ${gEn() ? `<p>${esc(tr(`SYSTEM OWNER 또는 ${gDept(S.dept).name} 부서장 · 책임자가 승인하면 이 화면에서 이름과 방금 정한 PIN으로 들어오십시오. 승인 전에는 로그인되지 않습니다.`))}</p>` : `<p>SYSTEM OWNER 또는 ${esc(gDept(S.dept).name)} 부서장 · 책임자가 <b>승인하면</b> 이 화면에서 이름과 방금 정한 PIN으로 들어오십시오. 승인 전에는 로그인되지 않습니다.</p>`}</div>
          <button type="button" class="gback" id="gSuDone">${esc(tr("로그인 화면으로"))}</button>`;
      } else {
        const lab = u.step === 0 ? "이름을 적고 다음을 누르십시오" : u.step === 1 ? "사용할 PIN 6자리를 누르십시오" : "같은 PIN을 한 번 더 누르십시오";
        body = `<button type="button" class="gback" id="gSuBack">${esc(tr(u.step === 0 ? "← 로그인으로" : u.step === 1 ? "← 이름 다시 적기" : "← PIN 처음부터 다시"))}</button>${deptHead(S.dept)}
          <div class="gsuh">${esc(tr("가입 신청"))} <span>${u.step + 1} / 3</span></div>
          <form class="gform" id="gSuForm" autocomplete="off">
            <label class="gid"><span>${esc(tr("이름"))}</span><input id="gSuName" value="${esc(u.name)}" ${u.step ? "readonly" : ""} autocapitalize="none" spellcheck="false" maxlength="20" placeholder="${esc(tr("실명 예: 홍길동"))}" aria-label="${esc(tr("이름(실명)"))}"></label>
            ${suBld() ? `<div class="gid gsub" role="group" aria-label="${esc(tr("담당 동"))}"><span>${esc(tr("담당 동"))}</span><div class="gsubs">${suBld().map(b => `<button type="button" class="gsubb" data-subld="${esc(b.id)}" aria-pressed="${u.b === b.id}" ${u.step ? "disabled" : ""}>${esc(tr(b.name))}</button>`).join("")}</div></div>` : ""}
            ${u.step === 0 ? `<button type="submit" class="gnext">${esc(tr("다음"))}</button>` : ""}
          </form>
          ${u.step ? dots() + msg(lab) + pad() : msg(lab + ". 이 이름이 로그인 이름이 되고 업무 기록에 남습니다. 같은 이름이 있으면 '홍길동2'처럼")}`;
      }
    } else {
      body = `<button type="button" class="gback" id="gPersonal">${esc(tr("← 개인 계정(이름 + PIN)으로"))}</button>${deptHead(S.dept)}
        ${dots()}${msg((S.dept === "MG" ? "SYSTEM OWNER" : "부서") + " 공용 PIN 4자리를 누르십시오")}${pad()}`;
    }
    paintGate(g, shell(body + foot));
    if (!SYS.at) checkSys();
    gHist();
    // 이름이 비어 있으면 이름 칸, 아니면 PIN 칸(키보드 숫자 입력)에 커서
    if (S.mode === "signup" && S.su && !S.su.done) { const n = $("gSuName"), dd = $("gDots"); if (S.su.step === 0 && n) n.focus({ preventScroll: true }); else if (dd && !S.busy) dd.focus({ preventScroll: true }); return; }
    const idEl = $("gId"), dEl = $("gDots");
    if (idEl && !S.id) idEl.focus({ preventScroll: true }); else if (dEl && !S.busy) dEl.focus({ preventScroll: true });
  }

  // ---------- 2026-12-21 휴대폰 뒤로가기(로그인 화면) ----------
  // 대표 지시(Ops 11기 "로그인창 뒤로가기 구현시켜줘"): 휴대폰 · 브라우저 뒤로가기 = 로그인 화면의 한 단계 전.
  //   부서 고르기 ← 이름 · PIN ← 가입 신청 1/3 ← 2/3 ← 3/3 · 공용 PIN. 부서 고르기에서는 브라우저 기본 동작(사이트를 떠남).
  //   기록은 "덫" 한 칸만 쌓는다({gate:1}). 뒤로가기로 그 칸이 빠지면 화면을 한 단계 물리고, 아직 첫 화면이 아니면 다시 한 칸 쌓는다.
  //   로그인에 성공하면 그 칸을 걷어 낸다(업무 화면에서 뒤로가기로 로그인 단계에 돌아오지 않게, 업무 화면 기록 js/app.js HIST와 섞이지 않게).
  //   기록에는 화면 이름도 PIN도 넣지 않는다({gate:1} 하나뿐).
  const GH = { on: (() => { try { return typeof history.pushState === "function"; } catch (e) { return false; } })(), pushed: false, skip: 0, skipT: 0, wait: null, off: false };
  try { const s0 = history.state; if (GH.on && s0 && s0.gate === 1) GH.pushed = true; } catch (e) {}   // 로그인 단계에서 새로고침: 그 칸 위에서 이어 간다
  const gateFree = () => !started && !PL.on && !isChange();
  function gHistDone() { GH.skip = 0; clearTimeout(GH.skipT); if (GH.wait) { const w = GH.wait; GH.wait = null; w(); } else gHist(); }   // 물리는 사이 화면이 또 바뀌었으면 맞춘다
  function gHistBack() {   // 화면 단추로 첫 화면에 돌아왔거나 로그인에 성공함 → 쌓아 둔 칸을 스스로 한 칸 물린다
    GH.skip++; GH.pushed = false; clearTimeout(GH.skipT);
    GH.skipT = setTimeout(gHistDone, 600);   // 물리기가 끝났다는 신호가 안 오면 풀어 준다
    try { history.back(); } catch (e) { gHistDone(); }
  }
  function gHist() {
    if (!GH.on || GH.off || GH.skip || !gateFree()) return;
    if (S.mode !== "pick") { if (!GH.pushed) { try { history.pushState({ gate: 1 }, ""); GH.pushed = true; } catch (e) {} } }
    else if (GH.pushed) gHistBack();
  }
  const gHistDrop = () => new Promise(res => { GH.off = true; if (!GH.on || !GH.pushed) { res(); return; } GH.wait = res; gHistBack(); });   // 로그인 성공: 이 뒤로는 칸을 쌓지 않는다
  function gateBack() {   // 한 단계 전(화면 단추 [←]와 휴대폰 뒤로가기가 같은 길)
    if (S.mode === "signup" && S.su && !S.su.done && S.su.step > 0) {   // 3/3 → 2/3 → 1/3: 이름 · 담당 동은 남기고 넣던 PIN은 비운다
      S.su.step--; S.su.pin1 = ""; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return;
    }
    if (S.mode === "signup") { const done = S.su && S.su.done; S.mode = "personal"; S.su = null; S.pin = ""; S.msg = done ? "승인되면 이름과 PIN으로 들어오십시오" : ""; S.err = false; renderGate(); return; }
    if (S.mode === "legacy") { S.mode = "personal"; S.pick = null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); return; }
    if (S.mode === "personal") { if ($("gId")) S.id = $("gId").value; S.mode = "pick"; S.pick = null; S.pin = ""; S.msg = ""; S.err = false; renderGate(); }
  }
  window.addEventListener("popstate", e => {
    if (!GH.on) return;
    if (GH.skip) { GH.skip--; if (!GH.skip) gHistDone(); return; }
    if (started || GH.off) return;
    const s = e.state;
    if (s && s.gate === 1) { GH.pushed = true; return; }   // 앞으로가기로 덫 칸에 다시 섬
    if (!GH.pushed) return;
    GH.pushed = false;
    if (!gateFree()) return;   // 서약 · PIN 바꾸기 화면은 로그인 단계로 돌아가지 않는다
    if (S.busy) { gHist(); return; }   // 확인 중에는 화면을 바꾸지 않고 칸만 다시 쌓는다
    gateBack();
  });
  // 잠금 뒤 브라우저가 예전 업무 화면을 메모리에서 되살리면(bfcache) 로그인 정보가 없을 때 바로 로그인 화면으로
  window.addEventListener("pageshow", e => {
    if (!e.persisted || !started) return;
    let has = false; try { has = !!TAB.getItem(AUTH_KEY); } catch (x) {}
    if (!has) { outMark(); window.OPS_LEAVING = true; location.replace(location.pathname + location.search); }
  });

  // ---------- 가입 신청 ----------
  // 2026-12-12 0061 담당 동(결정 200 ①: 키핑은 가입 때 동을 고름). 로그인 전이라 객실 마스터를 못 읽어 건물 이름은 설정(web/config.js buildings)에서
  const suBld = () => (S.dept === "HK" && Array.isArray(CFG.buildings) && CFG.buildings.length > 1 ? CFG.buildings : null);
  function suName() {
    setTimeout(() => {
      const el = $("gSuName"); if (!el) return;
      const nm = el.value.normalize("NFC").trim().replace(/\s+/g, " ");
      S.su.name = nm;
      if (suBld() && !S.su.b) { S.msg = "담당 동을 골라 주십시오(이 동 방만 누를 수 있습니다)"; S.err = true; renderGate(); return; }   // 0061 결정 200 ①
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
    const r = await callFn("signup", Object.assign({ dept_code: S.dept, name: u.name, pin: S.pin }, suBld() && u.b ? { home_b: u.b } : {}));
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
      await gHistDrop();   // 2026-12-21 로그인 단계 기록을 걷어 낸다 — 업무 화면에서 뒤로가기로 로그인 단계에 돌아오지 않게
      if (A.mustChangePin) { showChangePin(true); return; }
      enter();
    } else {
      S.busy = true; S.msg = "확인 중…"; S.err = false; renderGate();
      const { data, error } = await sb.auth.signInWithPassword({ email: S.pick.email, password: "uhops-" + S.pin });
      S.busy = false; S.pin = "";
      if (error || !data.user) { S.msg = error && /fetch|network/i.test(error.message) ? "인터넷 연결을 확인해 주십시오" : "PIN이 맞지 않습니다"; S.err = true; renderGate(); return; }
      if (!(await setSession(data.user))) { await sb.auth.signOut(); S.msg = "사용할 수 없는 계정입니다"; S.err = true; renderGate(); return; }
      await gHistDrop();
      enter();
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
    $("gate").classList.remove("gsp"); $("gate").classList.add("gv3");   // PIN 변경은 짧은 확인 창이므로 브랜드 화면 없이 · v3 모양
    $("gate").innerHTML = `<div class="gbox">${logo()}${langBtn()}
      <div class="gconl" aria-hidden="true"><span>AUTH</span>${esc(tr("PIN 변경"))} ${C.step + 1}/3<b>${esc(tr("대기"))}<i class="gcur"></i></b></div>
      <div class="gdept">${esc(tr(C.forced ? "처음 로그인 — PIN을 바꿔 주십시오" : "PIN 변경"))}</div>
      <div class="gmsg">${esc(tr(labels[C.step]))}</div>
      <div class="gdots">${Array.from({ length: 6 }, (_, i) => `<i class="${i < v.length ? "on" : ""}"></i>`).join("")}</div>
      <div class="gmsg ${C.err ? "err" : ""}" role="status">${esc(tr(C.msg || "같은 숫자 반복(000000)·연속 숫자(123456)는 쓸 수 없습니다"))}</div>
      ${pad()}
      ${C.forced ? `<button type="button" class="gback" id="cOut">${esc(tr("로그아웃"))}</button>` : `<button type="button" class="gback" id="cCancel">${esc(tr("취소"))}</button>`}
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
      if (C.forced) enter(); else { $("gate").hidden = true; $("gate").classList.remove("over"); alert(tr("PIN을 바꿨습니다.")); }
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
  // 2026-12-21 결정 417: PIN 숫자판(로그인 · 가입 · 잠금 뒤 로그인 · PIN 바꾸기)을 누르면 짧은 진동(안드로이드). js/app.js 길게 누르기 진동과 같은 방식.
  // 기기 · 브라우저가 막거나 진동이 없으면(아이폰 Safari) 조용히 넘어간다. 화면 움직임이 아니라서 "움직임 줄이기"와 상관없이 같다.
  const tick = () => { try { if (typeof navigator.vibrate === "function") navigator.vibrate(10); } catch (e) {} };
  document.addEventListener("click", e => {
    const g = $("gate"); if (!g || g.hidden || S.busy) return;
    if (e.target.closest(".gpad [data-k]") && g.contains(e.target)) tick();
    if (e.target.closest("#gLang")) {   // 2026-12-07 영문 전환: 이 기기에 저장하고 지금 화면을 다시 그린다(적던 이름은 그대로)
      try { localStorage.setItem(LANG_KEY, gEn() ? "ko" : "en"); } catch (er) {}
      document.documentElement.lang = gEn() ? "en" : "ko";
      if (PL.on) renderPledge(); else if (isChange()) renderChange(); else { if ($("gId")) S.id = $("gId").value; if ($("gSuName") && S.su) S.su.name = $("gSuName").value; renderGate(); }
      return;
    }
    if (PL.on) return;   // 서약 화면: 아래 로그인 단추 처리로 내려가지 않는다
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
    const sb0 = e.target.closest("[data-subld]"); if (sb0 && S.su && !S.su.step) { if ($("gSuName")) S.su.name = $("gSuName").value; S.su.b = sb0.dataset.subld; S.msg = ""; S.err = false; renderGate(); return; }
    if (e.target.closest("#gSuBack")) { if ($("gSuName") && S.su && !S.su.step) S.su.name = $("gSuName").value; gateBack(); return; }
    if (e.target.closest("#gSuDone")) { S.mode = "personal"; S.su = null; S.pin = ""; S.msg = e.target.closest("#gSuDone") ? "승인되면 이름과 PIN으로 들어오십시오" : ""; S.err = false; renderGate(); return; }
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
    const g = $("gate"); if (!g || g.hidden || S.busy || PL.on) return;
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
      if (u && (!t || Date.now() - t > im * 60000)) { await lock(true); return; }   // [web] 탭 복원 등으로 남은 오래된 로그인 → 로그인 화면
      if (u && await setSession(u)) {
        if (OPS.Auth.mustChangePin) { showChangePin(true); return; }
        await enter(); return;
      }
    } catch (e) {}
    renderGate();
    // 2026-12-27 로그인 화면이 다 뜬 뒤, 이름 · PIN을 누르는 동안 업무 화면 파일을 받아 둔다
    const pre = () => setTimeout(() => { if (window.OPS_PRELOAD) window.OPS_PRELOAD(); }, 300);
    if (document.readyState === "complete") pre(); else addEventListener("load", pre, { once: true });
  })();
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT" && started) { outMark(); window.OPS_LEAVING = true; location.replace(location.pathname + location.search); } });
})();
