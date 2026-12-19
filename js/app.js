/* 화면: 역할 전환, 업무 목록, 등록, 상세, 이력, 이후 단계 자리 */
{
  const OPS = window.OPS, Core = OPS.Core, Store = OPS.Store, COL = OPS.COL;
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mem = {
    get(k, d) { try { const v = localStorage.getItem("opsFrameUi:" + k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("opsFrameUi:" + k, v); } catch (e) {} }
  };

  // [web] 2026-12-02 메뉴 = 역할 하나씩, 묶음(grp)으로: 지금 할 일 · 기록 · 찾기·분석 · 설정
  //   운영 요약(옛 운영 상황판)은 메뉴가 아니라 현황판 안의 보기 전환(관리자·부서장). 이력은 업무 카드·감사 로그로(메뉴에서 뺌)
  // 2026-12-18 메뉴 3개(대표 지시 "커맨드센터 > 운영판 > 보관함 이게 메인", 결정 307~320 = 가): 묶음 머리 = 커맨드 센터 · 운영판 · 보관함.
  //   view id · 주소 · 권한은 그대로(메뉴 자리만 옮김). 설정은 메뉴에서 빼고 「내 계정 → 설정」으로만(311), acct = 서랍에 그리지 않음
  const TABS = [
    { id: "center", name: "커맨드 센터", grp: "커맨드 센터", chat: true },   // 2026-12-18 업무 채팅(결정 289 ~ 306 · 323 · 324): 기록 흐름 + 배치도. 서버 채팅(DB 규칙 0074)이 있을 때만
    { id: "work", name: "처리 대기", grp: "커맨드 센터" },          // 부서 사이 업무 요청(이슈·고객 요청·수리·불출)의 처리 현황
    { id: "tpl", name: "템플릿", grp: "커맨드 센터", roles: ["FO", "MG", "MN"] },   // [web] 2026-12-03 고객 응대 템플릿(프론트 전용. 키핑·시설 화면에는 없음)
    { id: "board", name: "배치도", grp: "운영판" },
    { id: "svc", name: "청소·재실", grp: "운영판" },   // 308 = 가: 운영판 안 세 번째 보기(키핑은 첫 보기)
    { id: "rooms", name: "보관함", grp: "보관함" },           // 끝난 기록을 찾고 증빙하는 곳(묶음 「보관함」의 본체)
    { id: "desk", name: "린넨 · 세탁", grp: "보관함" },   // [web] 2026-12-17 대표 결정(업무 흐름 명확화 3번): 옛 「재고·분실물」 — 분실물은 보관함으로
    { id: "shift", name: "인수인계 기록", grp: "보관함" },
    { id: "nlog", name: "야간 기록", grp: "보관함", roles: ["FO", "MG", "MN"] },   // [web] 2026-12-02 예약 오류·시설·컴플레인을 직원이 직접 적는다(나이트 오딧 파일 전달 대신)
    { id: "dash", name: "통계", mg: true, grp: "보관함" },
    { id: "naudit", name: "월정산·특이사항", mg: true, grp: "보관함" },   // [web] 2026-12-01 관리자만(DB도 관리자만)
    { id: "settings", name: "설정", grp: "설정", acct: true },
    { id: "check", name: "체크리스트", later: "4단계" },
    { id: "ctl", name: "운영 요약", hidden: true },   // HOTEL OPERATION CONTROL CENTER — 현황판의 보기 전환으로 연다
    { id: "log", name: "이력", hidden: true }
  ];
  const canCtl = () => !OPS.Auth || OPS.isMgr(st.role) || st.role === "FO" || !!(OPS.Auth.owner || OPS.Auth.head);   // 운영 요약 보기 전환이 보이는 사람 — 2026-12-08 대표 지시 "프론트도 일반매니저도 운영판 화면 볼 수있게": 프론트 부서 전원(키핑 · 시설 일반은 그대로)
  const LATER = {
    shift: ["근무 교대 열기·마감", "마감 때 미완료 업무와 미체크 항목 자동 수집", "다음 근무자 확인 기록", "마감 후 잠금(월 마감 구조 변형)"],
    check: ["부서별 당일 체크 틀", "근무자별 체크 실행", "미체크 항목을 '체크 미완료' 업무로 승격"]
  };

  const st = {
    role: (location.hash.slice(1).toUpperCase() || mem.get("role", "FO")),
    tab: "board", bf: "", me: null, names: {},
    filter: "open",
    tasks: [], events: [],
    formTo: null, formPri: "일반", formKind: "issue",
    openId: null,
    master: null, days: {}, settings: null, staff: [], setMsg: "",
    svc: {}, svcDate: null, svcUnsub: null, svcEdit: null,
    stayIdx: null, lgOpen: false, gEdit: null,
    deliv: [], stock: {}, lost: [], dMsg: "", dForce: null, lMsg: "", sMsg: "", lq: "", ld: "", dDone: false, keep: null, manual: [], forceAdd: null, addPrefill: null, addMsg: "",
    bMode: "fp", pb: null, pFloor: {}, zoom: null, drag: null,
    notes: {}, openRoomId: null, backRoom: null, noteEdit: null, prefill: null, bNeed: false, crules: null, cruleEdit: null, fmEdit: null, excl: null,
    rdate: OPS.ymd(Date.now()), rq: "", rb: "all", rOnly: true, rHide: true, rMsg: "",
    hf: "all", sendType: "", sendPicked: false, ns: new Map(), svcB: "", today: OPS.ymd(Date.now()), delivAll: [], stockAll: [], handoffs: [], handovers: [],          // [web] 작업대: 종류 거르기, 보내기 종류
    ak: "issue", ap: "30", apd: "all", as: "all", ac: "", aq: "", ad: "", aMore: false, agp: "future", gq: "", gx: "", gpg: 0, gf: "", gt: "", gMsg: "", acd: "", acf: "all", chaMsg: ""   // [web] 보관함: 종류·기간·상태·분류·찾기 · ad = 하루만 보기(2026-12-08 검색 "호수 + 날짜 + 종류"가 넣는다. ld = 분실물 발견일)
  };
  // [web] 웹 로그인: 허용된 부서만(프로그램 관리자 = 모든 부서)
  const canRole = id => !OPS.Auth || OPS.Auth.allowed.includes(id);
  OPS.headOf = r => !!(OPS.Auth && OPS.Auth.head && OPS.Auth.dept === r);   // [web] 부서장(자기 부서 업무 전부 처리)
  if (!OPS.DEPTS.some(d => d.id === st.role) || !canRole(st.role)) st.role = OPS.Auth ? OPS.Auth.dept : "FO";
  st.locked = mem.get("locked", "") === "1";
  // v0.21 첫 화면: 브라우저를 새로 열 때마다 부서 고르기 화면부터(같은 창의 새로 고침·자정 전환은 유지)
  try { if (!sessionStorage.getItem("opsEntered")) st.locked = true; } catch (e) {}
  if (OPS.Auth) st.locked = false;   // [web] PIN 로그인이 입구
  // 부서 아이콘(v0.21). 영문 약자 대신 그림: 프론트=데스크에 선 사람, 키핑=빗자루, 시설=렌치, 관리자=방패
  const ICON_PATH = {
    FO: '<circle cx="9" cy="5" r="2.7"/><path d="M3.8 13.2c.3-3 2.4-4.9 5.2-4.9s4.9 1.9 5.2 4.9"/><path d="M15.8 13.2a2.7 2.7 0 0 1 5.4 0"/><path d="M18.5 9.4v1.1"/><path d="M1.8 13.2h20.4"/><path d="M3.3 13.2v7.8h17.4v-7.8"/>',
    HK: '<path d="M15.5 2.5 11 12"/><path d="M6.5 12h8.5l2 9h-12.5z"/><path d="M8.5 15.5v5.5M11.5 15.5v5.5M14.5 15.5v5.5"/><path d="M19.5 3.5v4M17.5 5.5h4"/>',
    FM: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    MG: '<path d="M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z"/><path d="m8.8 11.8 2.3 2.3 4.3-4.4"/>',
    MN: '<rect x="5" y="4" width="14" height="17.5" rx="2"/><path d="M9 4V2.8h6V4"/><path d="m8.5 10 1.6 1.6 2.9-3"/><path d="M14.5 10.5h2"/><path d="m8.5 15.5 1.6 1.6 2.9-3"/><path d="M14.5 16h2"/>'
  };
  const icon = (id, size) => `<svg class="di" viewBox="0 0 24 24" width="${size || 22}" height="${size || 22}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATH[id] || ""}</svg>`;
  const STAFF_DEPTS = () => OPS.DEPTS.filter(d => d.id !== "MG");
  // 관리자(프로그램 전체 관리)는 이 시스템 소유자만. 계정 정보를 못 받는 환경(이 기기 전용 시험)에서는 막지 않는다
  const adminOk = () => OPS.Auth ? !!OPS.Auth.owner : (!!st.uReady && (!UAPI || st.owner === true));   // [web] 프로그램 관리자 계정만
  // [web] 2026-12-02 월 매출 저장 권한 = 로그인한 계정 기준(SYSTEM OWNER가 프론트 화면을 보고 있어도 저장). DB 규칙 0016(na_ok)과 같은 기준
  const salesOk = () => !!OPS.Sales && (OPS.isMgr(st.role) || !!(OPS.Auth && (OPS.Auth.owner || OPS.isMgr(OPS.Auth.dept))));
  // 현황판(객실 판)이 모든 부서의 첫 화면. 통계는 관리자만
  // v0.23: 통계는 관리자(소유자)와 매니지먼트
  // [web] 부서별 첫 화면: 키핑 → 청소·재실(내 방), 시설 → 작업대, 프론트·관리자 → 현황판
  const HOME = { HK: "svc", FM: "work", MG: "ctl", MN: "ctl" }, homeTab = r => chatOn() && ["FO", "HK", "FM"].includes(r) ? "center" : HOME[r] || "board";   // 295 = 가: 프론트 · 키핑(부서장 · 하우스맨) · 시설 첫 화면 = 커맨드 센터(채팅이 있을 때), 관리 · OWNER = 운영 요약(320)
  const chatOn = () => !!(OPS.Chat && OPS.Chat.state && OPS.Chat.state().on);   // 업무 채팅 서버(0074)에 붙었을 때만 커맨드 센터 메뉴
  const tabOk = t => (!t.mg || OPS.isMgr(st.role)) && (!t.roles || t.roles.includes(st.role)) && (!t.chat || chatOn());   // [web] roles = 그 부서 화면에서만 보이는 메뉴
  const fitTab = () => { if (TABS.some(t => t.id === st.tab && !tabOk(t))) st.tab = "board"; st.bf = ""; };
  // [web] 2026-12-05 ERR-068: 사람이 새로고침해도(휴대폰에서 실수로 당겨 새로고침 포함) 보던 메뉴 · 날짜 · 동으로 돌아온다.
  //   이 창(브라우저 탭)에만 기억한다 — 새로 열면 지금처럼 부서 첫 화면. 부서가 다르면 쓰지 않고, 날짜는 같은 날에 저장한 것만 되살린다(자정이 지나면 오늘).
  const VIEW_KEY = "ops.view";
  const viewLoad = () => { try { const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || "null"); return v && v.r === st.role ? v : null; } catch (e) { return null; } };
  const viewSave = () => { try { if (!st.locked) sessionStorage.setItem(VIEW_KEY, JSON.stringify({ r: st.role, t: st.tab, d: st.rdate, td: st.today, rb: st.rb, sb: st.svcB || "", pb: st.pb || "" })); } catch (e) {} };
  {
    const t0 = mem.get("tab", ""), v0 = viewLoad(), has = t => !!t && TABS.some(x => x.id === t);
    st.tab = has(t0) ? t0 : v0 && has(v0.t) ? v0.t : homeTab(st.role); mem.set("tab", "");
    if (v0) {
      if (v0.td === st.today && /^\d{4}-\d{2}-\d{2}$/.test(v0.d || "")) st.rdate = v0.d;
      // 동: 현황판(rb) · 청소·재실(svcB) · 배치도(pb). 없는 동 · 볼 수 없는 동은 그릴 때 바로잡는다(rbFix · 각 화면의 기본값)
      const str = x => typeof x === "string" && x ? x : "";
      if (str(v0.rb)) st.rb = v0.rb; if (str(v0.sb)) st.svcB = v0.sb; if (str(v0.pb)) st.pb = v0.pb;
    }
  }
  fitTab();
  st.bMode = ["plan", "stack", "grid"].includes(mem.get("bmode", "fp")) ? mem.get("bmode", "fp") : "fp";   // 2026-12-17 결정 265: 배치도가 기본, [블록]은 보기 전환에   // [web] stack = 건물 배치도

  // 작성자 = 로그인한 사람(claude.ai 계정) + 지금 부서. 저장은 계정 id만, 이름은 화면에 그릴 때마다 계정에서 읽는다.
  // 로그인 정보를 못 받으면(공개 링크로 들어온 사람 등) 이름 칸에 적은 이름을 쓴다.
  const actor = () => ({ role: st.role, uid: st.me ? st.me.id : "", name: $("myName").value.trim() || (st.me ? "" : OPS.deptName(st.role) + " 근무자") });   // v0.21: 주간·야간 파트 구분 없앰(새 기록에 파트를 남기지 않음)
  let UAPI = null, nameT = null; const nameQ = new Set();
  let uClick = { at: 0, label: "", where: "" }, lastToast = { at: 0, tone: "" }, saveFail = null, stick = null;   // saveFail · stick: 2026-12-07 ERR-050 저장 실패 알림("공통 반응" 참고)
  const eWhy = e => (e && (e.why || e.message)) || String(e);   // ERR-050: "…하지 못했습니다: " 뒤에 붙일 이유(한국어). 영어 원문은 저장 창구에서 이미 바뀌어 온다(js/store.js OPS.saveErr)   // [web] 2026-12-02 모든 업무 공통 반응(아래 "공통 반응")
  function nameOf(uid, fallback) {
    if (uid && UAPI) {
      if (Object.prototype.hasOwnProperty.call(st.names, uid)) return st.names[uid] || fallback || "(이름 없음)";
      nameQ.add(uid);
      if (!nameT) nameT = setTimeout(async () => {
        const ids = Array.from(nameQ); nameQ.clear();
        try { const ps = await UAPI.profiles(ids); ids.forEach(i => { st.names[i] = (ps && ps[i] && ps[i].name) || ""; }); }
        catch (e) { ids.forEach(i => { st.names[i] = ""; }); }
        nameT = null; render(); if ($("dlg").open && st.openId) openTask(st.openId, true); else if ($("dlg").open && st.openRoomId) openRoom(st.openRoomId, true);
      }, 60);
    }
    return fallback || "";
  }
  // "누가 · 부서 · 언제" 한 줄. o: {uid, by, role, at}
  const whoLine = (o, opts) => {
    if (!o) return "";
    const nm = nameOf(o.uid, o.by && o.by !== "(이름 없음)" ? o.by : "") || "(이름 없음)";
    const parts = [nm, OPS.deptName(o.role || "")];
    if (o.at && !(opts && opts.noTime)) parts.push((opts && opts.short) ? hm(o.at).split(" ")[1] : hm(o.at));
    return parts.filter(Boolean).join(" · ");
  };

  const ago = ms => {
    const m = Math.floor((Date.now() - ms) / 60000);
    if (m < 1) return "방금";
    if (m < 60) return m + "분 전";
    if (m < 60 * 24) return Math.floor(m / 60) + "시간 전";
    const d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate();
  };
  const hm = ms => { const d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const mdTxt = ymd => { const a = String(ymd || "").split("-"); return a.length === 3 ? (a[0] !== OPS.ymd(Date.now()).slice(0, 4) ? a[0] + "/" : "") + (+a[1]) + "/" + (+a[2]) : ""; };   // "2026-10-07" → "10/7"(올해가 아니면 "2025/12/30") — 하루만 보기 표시(분실물 · 보관함 · 검색)

  // ---------- 머리 ----------
  function renderNames() {
    const dl = $("nameList");
    if (!dl) return;
    dl.innerHTML = st.staff.filter(x => x.active && x.dept === st.role).map(x => `<option value="${esc(x.name)}">`).join("");
  }
  // 야간 모드: 자동이면 야간 파트 시간(설정의 야간 시작~주간 시작)에 어둡게. 주간/야간으로 고정할 수도 있다.
  // 2026-12-17 대표 결정(원문 "자동변경말고 다크모드로 주간모드 이렇게 두자"): 시간 · 기기 설정으로 자동 바꾸지 않음. [주간 모드] ↔ [다크 모드] 둘만, 기본 주간.
  //   이 기기에만 저장(opsFrameUi:theme = day | night). 예전에 저장된 auto는 주간으로 본다
  const THEME_NEXT = { auto: "night", day: "night", night: "day" };
  const SUN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
  const MOON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`;
  function applyLang() {
    const en = mem.get("lang", "ko") === "en", b = $("langBtn");
    if (b) { b.textContent = en ? "한국어" : "EN"; b.setAttribute("aria-pressed", String(en)); }
    placeFind();   // 2026-12-07 업무 검색: 머리 단추 글자도 언어에 맞춘다
  }
  function applyTheme() {
    const mode = mem.get("theme", "day") === "night" ? "night" : "day";
    const dark = mode === "night";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    mem.set("themeNow", dark ? "dark" : "light");   // [web] 2026-12-14 정산 화면(settle/theme.js)이 같은 밝기를 따르게 — 자동일 때 지금 정해진 값
    const b = $("themeBtn");
    if (b) {
      b.innerHTML = (dark ? MOON : SUN) + `<span>${dark ? "다크 모드" : "주간 모드"}</span>`;
      b.setAttribute("aria-pressed", String(dark));
      b.setAttribute("aria-label", "화면 모드, 지금 " + (dark ? "다크 모드" : "주간 모드") + ". 누르면 " + (dark ? "주간 모드" : "다크 모드") + "로 바뀜");
    }
    const big = mem.get("size", "") === "lg";
    document.documentElement.dataset.size = big ? "lg" : "";
    if ($("sizeBtn")) { $("sizeBtn").setAttribute("aria-pressed", String(big)); $("sizeBtn").textContent = big ? "가-" : "가+"; $("sizeBtn").title = big ? "글자 보통" : "글자 크게"; }
  }

  function renderHead() {
    applyTheme();
    renderNames();
    const mk = document.querySelector(".mark small");
    if (mk) mk.textContent = (OPS.CTX.propertyName ? OPS.CTX.propertyName + " · " : "") + "통합 업무 시스템" + (OPS.Auth ? " · 웹" : " · 1인 시험판");
    // [web] 2026-12-14 UHC 디자인 기준 v1(결정 244~246) 1번: 로고 짝 옆에 지점 이름(다지점 — 값은 객실 설정의 지점 이름 · 없으면 OPS_CONFIG.branch 한 곳에서, 화면에 박지 않음)
    const site = OPS.CTX.propertyName || (window.OPS_CONFIG && window.OPS_CONFIG.branch) || "", mkb = document.querySelector(".top .mark");
    if (mkb) { let t = mkb.querySelector(".site"); if (!t && site) { t = document.createElement("span"); t.className = "site"; mkb.appendChild(t); } if (t) { t.textContent = site; t.hidden = !site; } }
    // 2026-12-09 대표 지시: 화면 위쪽에 버전 번호(main에 합친 횟수 ÷ 100, 예: v2.07). 모든 직원에게 작게. 누르면 언제 배포한 판인지 한 줄.
    //   PC = 머리줄 로고 옆 단추(#verBtn). 휴대폰 = 머리줄 오른쪽 위 구석에 글자만(#verLbl — 머리줄이 꽉 차 44px 단추 자리가 없다), 누르는 곳은 메뉴 맨 아래(#sideVer, 44px).
    const vb = $("verBtn"); if (vb) { vb.textContent = OPS.VERSION; vb.setAttribute("aria-label", "버전 " + OPS.VERSION); vb.hidden = false; }
    const vl = $("verLbl"); if (vl) { vl.textContent = OPS.VERSION; vl.hidden = false; }
    const sv = $("sideVer"); if (sv) { sv.textContent = (mem.get("lang", "ko") === "en" ? "Version " : "버전 ") + OPS.VERSION; sv.hidden = false; }
    $("roles").innerHTML = STAFF_DEPTS().filter(d => canRole(d.id)).map(d => {
      const n = st.tasks.filter(t => Core.needsAck(t, d.id)).length + (d.id === "HK" && st.master ? svcRows().filter(OPS.Svc.hkNeedsAck).length : 0) + (d.id === "FO" && st.master ? svcRows().filter(foSvcNeed).length : 0);
      return `<button type="button" data-role="${d.id}" aria-pressed="${d.id === st.role}" aria-label="${esc(d.en + " " + d.name)}${n ? ", 확인 필요 " + n + "건" : ""}"><span class="rc">${icon(d.id)}</span><span class="rl"><span class="re">${esc(d.en)}</span><span class="rk">${esc(d.name)}</span></span>${n ? `<span class="n">${n}</span>` : ""}</button>`;
    }).join("");
    const me = OPS.DEPTS.find(d => d.id === st.role) || {};
    const wb = $("whoBtn"); if (wb) { wb.dataset.who = st.role; wb.innerHTML = `<span class="rc">${icon(me.id)}</span><span class="rk2">${esc(me.name || "")}${st.me && !OPS.Auth ? " · " + esc(nameOf(st.me.id, $("myName").value.trim()) || "로그인") : ""}</span>`; }
    const ab = $("adminBtn"); if (ab) { ab.hidden = !adminOk(); ab.setAttribute("aria-pressed", String(st.role === "MG")); }
    // 탭 숫자: 키핑은 아직 출발 안 한 불출, 프론트는 키핑이 "못 함"으로 돌려보낸 오늘 요청
    // [web] 작업대 숫자 = 확인 안 한 업무 + (키핑) 아직 출발 안 한 불출 + (프론트) 키핑이 "못 함"으로 돌려보낸 오늘 불출
    const badge = id => (id === "work" ? hubCount(st.role) : id === "settings" ? ((window.OPS_STAFF && OPS_STAFF.pendingN) || 0) : 0);   // [web] 설정 = 가입 승인 대기
    // 메뉴 버튼 숫자 = 지금 부서가 볼 것(작업대 + 청소·재실 확인)
    const myN = (st.role === "HK" && st.master ? svcRows().filter(OPS.Svc.hkNeedsAck).length : 0) + (st.role === "FO" && st.master ? svcRows().filter(foSvcNeed).length : 0) + TABS.reduce((a, t) => a + badge(t.id), 0);
    const mb = $("menuBadge"); if (mb) { mb.hidden = !myN; mb.textContent = myN; }
    // 쓰는 메뉴와 아직 준비 중인 메뉴(교대·체크리스트)를 나눠 그린다
    const tabBtn = t => { const n = badge(t.id); return `<button type="button" role="tab" data-tab="${t.id}" aria-selected="${t.id === st.tab}">${t.id === "center" ? CC_ICO(18) : ""}${esc(t.id === "work" && !n ? t.name + " 없음" : t.name)}${n ? `<span class="tbadge">${n}</span>` : ""}${t.later ? `<span class="later">${esc(t.later)}</span>` : ""}</button>`; };
    const acctOk = !!document.querySelector('.wgo[data-tab="settings"]');   // 웹 로그인 머리줄(web/header.js)의 「내 계정 → 설정」이 있을 때만 메뉴에서 뺀다(로그인 없는 1인 시험판은 메뉴에 남김)
    const shown = TABS.filter(t => !t.hidden && !(t.acct && acctOk) && tabOk(t));
    let g0 = ""; const curTab = st.tab === "ctl" ? "board" : st.tab;
    $("tabs").innerHTML = shown.filter(t => !t.later).map(t => { const h = t.grp && t.grp !== g0 ? `<p class="tgrp">${esc(t.grp)}</p>` : ""; g0 = t.grp || g0; return h + tabBtn(t).replace(`aria-selected="${t.id === st.tab}"`, `aria-selected="${t.id === curTab}"`); }).join("");
    { const sg = document.querySelector(".wgo[data-tab=\"settings\"]"), n = badge("settings"); if (sg) { let e = sg.querySelector(".tbadge"); if (n && !e) { e = document.createElement("span"); e.className = "tbadge"; sg.appendChild(e); } if (e) { e.textContent = n || ""; e.hidden = !n; } } }   // 설정이 메뉴에서 빠져도(311) 가입 승인 대기 숫자는 내 계정 → 설정 단추에
    if ($("laterTabs")) $("laterTabs").innerHTML = shown.filter(t => t.later).map(tabBtn).join("");
    // [web] 2026-12-07 인수인계 정리: 근무 중이면 메뉴 맨 위에 [근무 끝] — 어느 화면에서든 메뉴 → 근무 끝 → 인수인계 창(화면 이동 없음). 단순 화면 · 관리는 제외
    let sd = $("sideDuty");
    if (!sd && $("sideMe")) { sd = document.createElement("div"); sd.id = "sideDuty"; sd.className = "sideduty"; $("sideMe").parentNode.insertBefore(sd, $("sideMe").nextSibling); }
    if (sd) { let on = null; try { on = !st.locked && st.store && !OPS.isMgr(st.role) && !fieldSimple() ? myDuty() : null; } catch (e) {}
      sd.innerHTML = on ? `<button type="button" class="btn" data-duty="end">⏻ 근무 끝 <small>${esc(on.name)} · ${esc(hm(on.start).split(" ")[1])}부터</small></button>` : ""; sd.hidden = !on; }
  }

  // ---------- 업무 한 줄 ----------
  function taskRow(t, role, o) {
    let acts = Core.actions(t, role);
    if (o && o.sent && acts[0] && acts[0].to === "취소") acts = [];   // [web] 보낸 것: 취소는 카드를 열어서만
    const late = Core.isOverdue(t);
    const go = acts[0] ? `<button type="button" class="btn ${acts[0].to === "진행 중" || acts[0].to === "완료" || acts[0].to === "완료 대기" ? "main" : ""} go" data-act="${esc(acts[0].to)}" data-id="${esc(t.id)}">${esc(fmWord(t, acts[0].label))}</button>` : "";
    const need = Core.needsAck(t, role);
    return `<div class="task ${t.priority === "긴급" && Core.isOpen(t) ? "hot" : ""} ${need ? "need" : ""}" tabindex="0" data-open="${esc(t.id)}">
      <span class="room ${t.room ? "" : "none"}">${t.room ? (bTag(t) ? `<small>${esc(bTag(t))}</small>` : "") + esc(t.room) : "위치<br>없음"}</span>
      <span class="t">${need ? `<span class="unread">확인 필요</span> ` : ""}<span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${Core.isOpen(t) ? carryChip(t.createdAt) : ""}${esc(t.title)}</span>
      ${go}
      <span class="meta">${esc(OPS.kindName(t.kind))} · ${route(t)} · ${fmPlanSt(t) || `<span class="st">${esc(t.status)}</span>`}${foChip(t)}${t.status === "보류" ? holdMeta(t) : ""} · ${esc(nameOf(t.createdUid, t.createdBy !== "(이름 없음)" ? t.createdBy : "") || "(이름 없음)")} ${esc(ago(t.createdAt))}${late ? ` · <span class="late">기한 초과</span>` : ""}${readChip(t, st.events, role) ? " · " + readChip(t, st.events, role) : ""}</span>
    </div>`;
  }
  // [web] 2026-12-07 프론트 처리 완료(0032 화면 쪽 · ERR-087~089): 하우스맨 · 시설이 없는 시간에 프론트가 직접 끝낸 다른 부서 일.
  //   표시는 이력(업무) · 완료 기록(불출)의 부서 = 프론트에서 읽는다 — 새 칸 없음, DB 변경 없음. 이름은 「프론트 처리」 하나만 쓴다.
  const FO_DAY = 864e5;
  const foChip = t => (Core.foDone(t, st.events) ? ` <span class="chip k fochip">프론트 처리</span>` : "");
  const foDChip = d => (d && d.done && d.done.role === "FO" && !d.cancel ? `<span class="chip k fochip">프론트 처리</span>` : "");
  // 우리 부서가 없는 사이 프론트가 대신 끝낸 일(최근 24시간): 받은 부서 = r인 업무 + (키핑이면) 불출. 그날 날짜가 지난 불출도 보이게 전체 목록(delivAll)에서 찾는다
  function foDoneFor(r) {
    if (r !== "HK" && r !== "FM") return { T: [], D: [], n: 0 };
    const since = Date.now() - FO_DAY;
    const T = st.tasks.filter(t => t.toDept === r && (t.updatedAt || 0) >= since).map(t => ({ t, e: Core.foDone(t, st.events) })).filter(x => x.e && x.e.at >= since).sort((a, b) => b.e.at - a.e.at);
    const D = r === "HK" ? (st.delivAll || st.deliv || []).filter(d => d.done && d.done.role === "FO" && !d.cancel && d.done.at >= since).sort((a, b) => b.done.at - a.done.at) : [];
    return { T, D, n: T.length + D.length };
  }
  const foLine = (no, b, what, x, open) => `<div class="forow"${open ? ` tabindex="0" data-open="${esc(open)}"` : ""}><b class="sn" data-noi18n>${b && multiB() ? esc(b) + " " : ""}${esc(no || "—")}</b><span class="fow" data-noi18n>${esc(what)}</span><span class="w">프론트 처리 ${esc(rdTime(x.at))} · <span data-noi18n>${esc(nameOf(x.uid, x.by) || x.by || "")}</span></span></div>`;
  const foRows = (F, link) => F.T.map(x => foLine(x.t.room, bTag(x.t), x.t.title, x.e, link ? x.t.id : "")).concat(F.D.map(d => foLine(d.no, d.building, OPS.Desk.line(d), d.done))).join("");
  const FO_HINT = "우리 부서가 없는 시간에 프론트가 직접 끝낸 일입니다(최근 24시간). 다시 할 필요는 없고, 보고 알아 두면 됩니다.";
  function foCard(r) {
    const F = foDoneFor(r); if (!F.n) return "";
    return `<details class="card focard"><summary><h2>프론트가 대신 처리한 일 <span class="c">${F.n}</span></h2></summary><p class="sub hint">${FO_HINT}</p><div class="folist">${foRows(F, true)}</div></details>`;
  }
  // [프론트가 처리 완료]: 업무 창에서 1번. 시작 전이면 시작 → 끝을 이어서 저장한다(서버는 접수 → 완료를 바로 받지 않음)
  async function foFinish(id, btn) {
    const t = st.tasks.find(x => x.id === id); if (!t) return;
    if (btn) btn.disabled = true;
    try {
      const ph = st.openId === id && $("dlg").open ? st.fsPhoto : null;   // [web] 2026-12-09 완료 사진(결정 106)
      const n = await Core.foFinish(t, actor()), dn = OPS.deptName(t.toDept);
      const okMsg = `✓ ${t.room ? t.room + "호 " : ""}${t.title} — 프론트 처리로 ${n.status === "완료" ? "완료했습니다" : `완료 보고했습니다. ${OPS.deptName(t.fromDept)} 확인을 기다립니다`}. ${dn} 화면에 「프론트 처리」로 보입니다.`;
      toast(okMsg, "ok");
      if (ph) { const r = await phAttachW("t", id, ph, (t.room ? t.room + " " : "") + t.title); phClear(); if (st.openId === id && $("dlg").open) openTask(id, true); toast(okMsg + phSaid(r), r === false ? "" : "ok"); }
      await oooOffer(t, n.status);
    } catch (e) { flash(e.message); }
    finally { if (btn && btn.isConnected) btn.disabled = false; }
  }
  // [web] 읽음 표시 칩: 받은 부서(완료 보고면 요청 부서)가 읽었는가. 그 부서 화면에는 안 보인다(대신 깜빡임)
  const rdTime = at => { const h = hm(at); return OPS.ymd(at) === OPS.ymd(Date.now()) ? h.split(" ")[1] : h; };
  function readChip(t, events, role) {
    const r = Core.readState(t, events);
    if (!r || r.dept === (role || st.role)) return "";
    const dn = esc(OPS.deptName(r.dept));
    if (!r.at) return `<span class="rdy-r no" title="${dn}에서 아직 열어 보지 않았습니다">${dn} 읽지 않음</span>`;
    const nm = r.by ? nameOf(r.uid, r.by) : "";
    return `<span class="rdy-r yes" title="${dn}에서 읽음">${dn} 읽음 ${esc(rdTime(r.at))}${nm ? " " + esc(nm) : ""}</span>`;
  }
  const multiB = () => !!(st.master && st.master.buildings && st.master.buildings.length > 1);
  const bTag = t => (multiB() && t.building ? ((st.master.buildings.find(b => b.id === t.building) || {}).name || "") : "");
  // [web] 2026-12-03 업무의 동: 객실로 찾고, 못 찾으면 적힌 동. 위치를 모르면 "" → 본관·신관 어느 쪽을 골라도 보인다(놓치지 않게)
  const taskB = t => { const M = boardM(), id = t.roomId && M.rooms[t.roomId] ? t.roomId : OPS.Rooms.resolve(t, M); return id ? M.rooms[id].b : (t.building || ""); };
  const inBT = (t, b) => b === "all" || !multiB() || !taskB(t) || taskB(t) === b;
  const inBD = (d, b) => b === "all" || !multiB() || !d.b || d.b === b;
  // [web] 2026-12-03 동 선택 하나로: 부서 화면(프론트·키핑·시설)은 본관/신관 중 하나만(전체 없음) — 본관을 누르면 현황판·청소·재실·배치도·작업대·다음 할 일이 모두 본관만.
  //       두 동을 한 번에 보는 것은 운영 요약(자기 선택 st.ctlRb, 처음은 전체)과 관리자 화면뿐. 고른 동은 이 기기·부서별로 기억
  // [web] 2026-12-07 프론트는 근무 동을 나누지 않는다(대표 12-07 · Ops 전달) → 관리 화면처럼 "전체"를 볼 수 있고 처음 값이 전체다
  const rbAllOk = () => OPS.isMgr(st.role) || st.role === "FO" || hkAll();   // 하우스맨(두 동의 불출을 함께 맡음)도 같다
  // [web] 2026-12-03 근무 건물 고정: 본관/신관이 섞이면 헷갈려서, 부서장급(관리자·SYSTEM OWNER·부서장)이 아닌 직원은 근무 시작 때 고른 건물만 본다(화면에서 못 바꿈).
  //       고른 건물은 이 로그인(탭)에 기억 → 다시 로그인하면 건물만 다시 고른다. 시험: mem staffTest=1 이면 로그인 없이도 일반 직원처럼
  // [web] 2026-12-03 야간매니저처럼 두 건물을 함께 맡는 직원은 부서장·SYSTEM OWNER가 설정에서 사람별로 "본관·신관 모두"를 켠다(settings main.bothB = 계정 id 목록)
  const bothKey = () => OPS.Auth ? (OPS.Auth.kind === "personal" ? OPS.Auth.uid || "" : "") : (mem.get("staffTestUid", "") ? "test:" + mem.get("staffTestUid", "") : "");
  // [web] 2026-12-06 대표 결정: 시설은 일반 직원도 본관·신관 전체를 본다(한 명이 두 동을 함께 맡는 날이 있음) → 시설 화면은 누구나 "본관·신관 모두 보는 직원"과 같게 다룬다.
  //       근무 시작 때 동을 묻지 않고, 업무 목록 · 긴급 · 새 업무 알림 · 인수 확인이 두 동 전체 기준이다. 키핑은 그대로 근무 동 고정
  // [web] 2026-12-07 대표 결정(Ops 전달): 프론트도 근무 동을 나누지 않는다("우린 둘 다 왔다갔다") — 직급과 상관없이 근무 시작 때 동을 묻지 않고 두 동 전체를 본다.
  //       키핑은 반대로 본관 · 신관 가운데 하나를 골라야만 목록이 나온다(룸메이드 · 책임 매니저 · 부서장 모두). 하우스맨(직함)만 두 동 전체.
  //       allB = 근무 동을 나누지 않는 사람(시설 · 프론트 · 키핑 하우스맨). inBoth = 설정의 지정 목록(bothB) — 이제 프론트 야간 파트 표시(nlTeam)로만 쓴다
  const FS_FULL_TITLES = ["하우스맨"];   // 하우스맨 = 단순 화면이 아니라 전체 화면(남의 방 판정 없음 — 서버 0053 · 0059와 같음)
  // [web] 2026-12-12 대표 결정 200 = 가(02:32:53 UTC "200 가  키핑관련부서느 전체 한동만 관리"): 하우스맨의 "두 동 전체" 예외를 없앤다 — 키핑은 모두 한 동(근무 동)만
  const hkAll = () => false;
  const allB = () => st.role === "FM" || st.role === "FO" || hkAll();
  const inBoth = () => { const k = bothKey(), L = (st.settings && st.settings.bothB) || []; return !!k && L.includes(k); };
  const bothOk = () => allB();
  // [web] 2026-12-06 대표 지시: 프론트 일반 직원도 본관/신관 화면을 바꿔 볼 수 있다(키핑 · 시설은 지금처럼 근무 동 고정).
  //       bScoped = 근무 동이 있는 일반 직원(프론트 포함): 근무 시작 때 동을 고르고, 인수 확인 · 새 업무 알림 · 긴급 알림은 근무 동 기준 — 지금 그대로
  //       bLocked = 그 가운데 화면까지 근무 동에 고정되는 직원(키핑 · 시설): 동 고르기 단추가 없고, 불출 · 분실물의 동 칸도 근무 동으로 고정
  const bScoped = () => multiB() && !OPS.isMgr(st.role) && !bothOk() && (OPS.Auth ? !(OPS.Auth.owner || (OPS.Auth.head && st.role !== "HK")) : (mem.get("staffTest", "") === "1" || (st.role === "HK" && mem.get("staffTestHead", "") === "1")));   // 2026-12-07 키핑은 부서장도 한 동만
  const bLocked = () => bScoped() && st.role !== "FO";
  // [web] 2026-12-07 키핑(하우스맨 제외)은 본관 · 신관 가운데 하나를 고르기 전에는 목록을 보이지 않는다(대표 12-07 · Ops 전달 — "둘 중 하나만 골라야지만 출력")
  const bNeedPick = () => st.role === "HK" && bScoped() && !workB();
  const tabMem = { get(k) { try { return sessionStorage.getItem("ops." + k) || ""; } catch (e) { return ""; } }, set(k, v) { try { v ? sessionStorage.setItem("ops." + k, v) : sessionStorage.removeItem("ops." + k); } catch (e) {} } };
  const bOk = id => !!(st.master && st.master.buildings && st.master.buildings.some(b => b.id === id));
  const bName = id => ((st.master && st.master.buildings || []).find(b => b.id === id) || {}).name || "";
  // [web] 2026-12-12 0061 담당 동(결정 200): 키핑 개인 계정에 담당 동이 정해져 있으면 그 동이 늘 근무 동(고르기 없음 · 부서장 · OWNER만 바꿈)
  const homeB = () => (st.role === "HK" && OPS.Auth && OPS.Auth.kind === "personal" && !OPS.Auth.owner && bOk(OPS.Auth.homeB) ? OPS.Auth.homeB : "");
  // 담당 동이 빈 키핑 개인 계정(결정 201 = 가: 막지 않고 안내만). 0061 적용 전 DB(칸 없음 → homeB 빈 값)도 같은 안내가 나오지 않게 서버가 칸을 돌려준 때만
  const hbAsk = () => st.role === "HK" && multiB() && OPS.Auth && OPS.Auth.kind === "personal" && !OPS.Auth.owner && OPS.Auth.homeB === "" && OPS.Auth.hbKnown === true;
  // 안내 문장: 부서장의 담당 동은 OWNER만 정한다(staff-admin — 부서장은 자기 계정을 못 고침), 그 밖은 그 동 키핑 부서장이 정한다
  const hbAskMsg = () => `<p class="lnwarn fshb0" role="status">담당 동이 정해지지 않았습니다 — ${OPS.Auth && OPS.Auth.head ? "SYSTEM OWNER" : "키핑 부서장"}에게 담당 동을 정해 달라고 요청해 주세요.</p>`;
  OPS.buildingList = () => ((st.master && st.master.buildings) || []).map(b => ({ id: b.id, name: b.name }));   // 직원 창(web/staff.js) 담당 동 고르기용
  function workB() {   // 이 로그인의 근무 건물: 담당 동(키핑) → 이번에 고른 것 → 근무 시작 기록의 건물 → (키핑, 결정 283) 오늘 내 방이 있는 동 하나
    const h = homeB(); if (h) return h;
    const s = tabMem.get("workB:" + st.role); if (bOk(s)) return s;
    const d = myDuty(); if (d && bOk(d.b)) return d.b;
    return hkAutoB();
  }
  const scopeB = () => workB() || st.rb;   // 근무 동이 있는 직원의 "내 동"(알림 · 인수 확인 기준). 화면이 고정된 직원은 보는 동과 같다
  // 프론트 일반 직원이 근무 동이 아닌 동을 보고 있을 때: 동 고르기 옆에 알리고, 한 번에 돌아가는 단추
  const bAwayNote = () => { const w = bScoped() && !bLocked() ? workB() : ""; return w && bOk(st.rb) && st.rb !== w ? `<span class="bwork away" role="status"><b>${esc(bName(st.rb))}</b> 보는 중 · 근무 동은 ${esc(bName(w))}<button type="button" class="lnk" data-rb="${esc(w)}" data-rbback="1">${esc(bName(w))}으로</button></span>` : ""; };
  function setWorkB(id) { if (!bOk(id)) return; tabMem.set("workB:" + st.role, id); setRb(id, false); }
  OPS.chatWorkB = () => workB() || "";
  // 업무 채팅 서버에 붙으면(web/chat.js가 알림): 메뉴에 커맨드 센터, 아직 첫 화면 그대로면 커맨드 센터로(295 = 가). 다른 화면으로 옮긴 뒤면 그대로 둠
  let navved = false; document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-tab],[data-gotab]")) navved = true; }, true);
  addEventListener("ops-chat-on", () => { if (!navved && !st.locked && st.tab === (HOME[st.role] || "board") && homeTab(st.role) === "center") st.tab = "center"; render(); });
  // [web] 2026-12-19 대표 지시(원문 "메인 화면을 커맨드센터로 두고 홈으로 돌아가기를 모든 화면에 반영해서 돌아갈수있께 둬야할듯 … 아이콘도 좀 넣어줘 커맨드센터용으로")
  //   홈 = 커맨드 센터(채팅 서버 0074가 있을 때) · 단순 화면(룸메이드 · 시설)은 자기 첫 목록 · 0074 전에는 지금처럼 운영판
  //   들어가는 곳: 모든 화면 위 돌아가기 줄 · 머리줄 UHC 로고 · 휴대폰 왼쪽 아래 둥근 단추 · 띄운 창 머리(×옆). 누름 1번
  const CC_ICO = (w) => `<svg class="ccico" viewBox="0 0 24 24" width="${w || 20}" height="${w || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(OPS.Icons && OPS.Icons.svg("center") || "").replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`;
  const ccHome = () => chatOn() && !fieldSimple() && TABS.some(t => t.id === "center" && tabOk(t));
  const homeName = () => ccHome() ? "커맨드 센터" : fieldSimple() ? "내 목록" : "운영판";
  const homeTo = () => homeName() + (ccHome() ? "로" : "으로");
  const atHome = () => fieldSimple() ? !(fsAllOn() || fsAllMOn()) : st.tab === (ccHome() ? "center" : "board");
  function homeGo() {
    const d = $("dlg"); if (d && d.open) d.close();
    if (document.body.classList.contains("drawer")) drawer(false);
    if (fieldSimple()) { tabMem.set("fsAll", ""); tabMem.set("fsAllM", ""); }
    else { st.tab = ccHome() ? "center" : "board"; st.bf = ""; }
    render(); toTop();
  }
  OPS.homeGo = homeGo;
  // 휴대폰 왼쪽 아래(엄지 자리) 둥근 홈 단추 · 띄운 창 머리 홈 단추 — 화면을 그릴 때마다 맞춤
  function homePaint() {
    const f = $("homeFab"); if (!f) return;
    const nm = homeName(); f.hidden = !!st.locked || !ccHome() || atHome();   // 채팅 서버(0074) 전 · 단순 화면(이미 [← 뒤로] · 아래 단추 줄)은 지금 그대로 — 같은 뜻 단추를 두지 않음(원칙 6)   // 단순 화면은 이미 [← 뒤로] · 맨 아래 단추 줄이 있어 같은 뜻 단추를 두지 않음(원칙 6) f.setAttribute("aria-label", homeTo()); f.title = nm;
    f.innerHTML = (ccHome() ? CC_ICO(24) : `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/></svg>`) + `<span>홈</span>`;
    document.body.classList.toggle("hasfab", !f.hidden);
  }
  function dlgHome() {
    const b = $("dlgBody"), x = b && b.querySelector(":scope > .x"); if (!x || !ccHome() || b.querySelector(":scope > .dlghome")) return;
    const h = document.createElement("button"); h.type = "button"; h.className = "dlghome"; h.dataset.home = "1";
    h.setAttribute("aria-label", "창 닫고 " + homeTo()); h.title = homeName();
    h.innerHTML = ccHome() ? CC_ICO(20) : `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/></svg>`;
    x.after(h);
  }
  if (typeof MutationObserver !== "undefined") document.addEventListener("DOMContentLoaded", () => { const b = $("dlgBody"); if (b) new MutationObserver(dlgHome).observe(b, { childList: true }); });
  { const b = document.getElementById("dlgBody"); if (b && typeof MutationObserver !== "undefined") new MutationObserver(dlgHome).observe(b, { childList: true }); }
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches("div[data-home]")) { e.preventDefault(); homeGo(); } });   // 로고(글자 상자)도 키보드로
  OPS.centerGo = () => { if (!TABS.some(t => t.id === "center" && tabOk(t)) || fieldSimple()) return false; st.tab = "center"; st.bf = ""; render(); toTop(); return true; };   // 업무 채팅 해석(web/chat-data.js): 두 동 같은 호수는 근무 동 → 소속 동 → 못 정하면 need bld
  // [web] 2026-12-04 ERR-028: 불출 · 분실물 · 업무 보내기의 동 기본값. 근무 건물이 고정된 직원 = 근무 동, 그 밖 = 지금 보고 있는 동(전체를 보는 중이면 빈칸).
  //       fixB: 한 동만 보는 직원의 근무 동(있으면 동 칸을 숨기고 그 동으로 고정)
  const fixB = () => bLocked() ? workB() : "";
  const defB = () => !multiB() ? "" : fixB() || (bOk(st.rb) ? st.rb : "");
  // 건물 고르기 칩 자리: 고정된 직원에게는 근무 건물 표시만
  const bPick = mk => !multiB() ? "" : !bLocked() ? mk() + bAwayNote() : workB()
    ? `<span class="bwork" title="근무 건물은 부서장만 바꿀 수 있습니다. 바꾸려면 근무 끝 뒤 다시 근무 시작">${esc(bName(st.rb) || "건물")} 근무</span>`
    : `<span class="bwork pre" title="근무 시작 때 건물을 고르면 그 건물 화면만 보입니다">${esc(bName(st.rb) || "건물")} · 근무 건물 고르기 전</span>`;
  const rbList = (M, all) => (all || rbAllOk() ? [{ id: "all", name: "전체" }] : []).concat(M.buildings);
  function rbFix() {
    const M = st.master; if (!M || !M.buildings || M.buildings.length < 2) return;
    const ok = id => M.buildings.some(b => b.id === id);
    if (bLocked()) { const w = workB(); if (w) { if (st.rb !== w || st.svcB !== w || st.pb !== w) setRb(w, false); return; } }
    if (!rbAllOk() && (st.rb === "all" || !ok(st.rb))) {
      const m = mem.get("rb:" + st.role, "");
      // 키핑은 처음에 청소표 내 담당 방이 많은 동으로(이름을 골랐을 때)
      const mine = ok(m) ? "" : mineB();
      const w = bScoped() ? workB() : "";   // 프론트 일반 직원: 처음은 근무 동(보는 동은 그 뒤 직접 바꾼다)
      setRb(ok(w) ? w : ok(m) ? m : ok(mine) ? mine : ok(st.svcB) ? st.svcB : M.buildings[0].id, false);
    }
    else if (st.rb !== "all" && !ok(st.rb)) st.rb = "all";
  }
  function setRb(id, save) { st.rb = id; if (id !== "all") { st.svcB = id; st.pb = id; if (!rbAllOk() && save !== false) mem.set("rb:" + st.role, id); } }   // save: 직접 누른 것만 기억
  // [web] 2026-12-18 대표 결정 283(원문 "애초에 룸메이드는 신관 >본관 이동 계획이 없어 계속 한동 고정이라 옮겨질 이유가 없다는거지"):
  //   키핑은 한 동 고정 — 근무 동을 고르는 화면을 두지 않는다. 담당 동(0061)이 있으면 그 동, 담당 동이 빈 계정(결정 201 · 259의 임시)은
  //   오늘 청소표 내 방이 한 동에만 있으면 그 동. 내 방이 없거나 두 동에 섞였을 때만 "" → 그때만 지금처럼 고른다
  function mineBs() { const M = st.master; if (st.role !== "HK" || !M || !M.rooms) return []; try { const me = myName(), c = new Set(); if (!me) return []; Object.keys(M.rooms).forEach(id => { if (isMine(id, me) && bOk(M.rooms[id].b)) c.add(M.rooms[id].b); }); return [...c]; } catch (e) { return []; } }
  let hkAbMemo = { at: 0, k: "", v: "" };   // workB()가 한 번 그릴 때 여러 번 불리므로 0.3초 동안 같은 답을 쓴다(방 전체를 매번 세지 않게)
  function hkAutoB() { if (st.role !== "HK" || !multiB() || allB()) return ""; const h = homeB(); if (h) return h;
    const k = st.rdate + "|" + myName(), now = Date.now(); if (hkAbMemo.k === k && now - hkAbMemo.at < 300) return hkAbMemo.v;
    const s = mineBs(), v = s.length === 1 ? s[0] : ""; hkAbMemo = { at: now, k, v }; return v; }
  function mineB() {   // 키핑: 청소표 내 담당 방이 많은 동
    const M = st.master; if (st.role !== "HK" || !M || !M.rooms) return "";
    try { const me = myName(), c = {}; if (!me) return ""; Object.keys(M.rooms).forEach(id => { if (isMine(id, me)) c[M.rooms[id].b] = (c[M.rooms[id].b] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || ""; } catch (e) { return ""; }
  }
  const curRb = () => st.tab === "ctl" ? (bLocked() && workB() ? workB() : st.ctlRb || "all") : st.rb;   // 2026-12-07 근무 동이 고정된 사람(키핑 부서장 포함)은 운영 요약도 그 동만
  // [web] 2026-12-03 보낸 부서 → 받는 부서: 글자 대신 부서 색 + 그림(부서 고르기·현황판과 같은 색). 색의 뜻은 "누가 맡았나" 하나뿐
  const deptTag = d => `<span class="dct rtd dc-${esc(d || "")}">${icon(d, 13)}${esc(OPS.deptName(d))}</span>`;
  const route = t => `<span class="route">${deptTag(t.fromDept)} → ${deptTag(t.toDept)}</span>`;
  const listHtml = (arr, role, empty) => arr.length ? `<div class="list">${Core.sort(arr).map(t => taskRow(t, role)).join("")}</div>` : `<div class="empty">${esc(empty)}</div>`;

  // ---------- [web] 날짜 경계: 자정으로 자르지 않는다 ----------
  // 24시간 운영이라 시계로 선을 긋지 않는다. 근무를 넘겨받는 순간("인수 확인")이 경계다.
  // 누르기 전까지는 앞 근무의 일. 아무도 안 눌렀을 때만 근무 시작 시각(주간·야간 시작)을 기준으로 "넘어온 것"을 보여 준다.
  const COL_HO = "handoffs";
  function dayFilter() {
    const t = st.today = OPS.ymd(Date.now());
    st.deliv = (st.delivAll || []).filter(d => d.date === t || OPS.Desk.isOpen(d));
    const o = {}; (st.stockAll || []).filter(x => x.date === t).forEach(x => { o[x.b] = x; }); st.stock = o;
  }
  const hm2m = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ""); return m ? +m[1] * 60 + +m[2] : null; };
  // 그 시각(HH:MM)이 now 이전에 마지막으로 지나간 순간
  function lastClock(hhmm, now) {
    const mm = hm2m(hhmm); if (mm == null) return 0;
    const d = new Date(now); d.setHours(Math.floor(mm / 60), mm % 60, 0, 0);
    if (d.getTime() > now) d.setDate(d.getDate() - 1);
    return d.getTime();
  }
  // 지금 근무가 시작된 순간(주간 시작·야간 시작 중 더 최근)
  const shiftStart = (now = Date.now()) => Math.max(lastClock(OPS.CTX.dayStart, now), lastClock(OPS.CTX.nightStart, now));
  // 며칠째: 주간 시작 시각을 몇 번 넘겼는가 + 1 (자정이 아니라 근무일 기준)
  const carryDays = (at, now = Date.now()) => at ? Math.max(1, Math.round((lastClock(OPS.CTX.dayStart, now) - lastClock(OPS.CTX.dayStart, at)) / 864e5) + 1) : 1;
  const carryChip = at => { const n = carryDays(at); return n >= 2 ? `<span class="carry ${n >= 3 ? "old" : ""}" title="근무일 기준 ${n}일째 열려 있습니다">${n}일째</span>` : ""; };
  // 우리 부서가 이번 근무에서 인수 확인을 했는가
  // [web] 2026-12-04 인수 확인 본관/신관 따로(대표 승인): 본관 업무 = 본관 근무자, 신관 업무 = 신관 근무자, 위치 없는 업무 = 부서 공통(그 근무에 먼저 확인한 기록에 들어감).
  //       야간 파트(본관·신관 모두 보는 직원)는 한 번에 두 동을 확인하되 기록은 동별로 하나씩. 부서장은 고른 동을 대신 확인할 수 있다.
  //       예전 기록(동 없음 b 없음) = 부서 전체 확인으로 본다. 기록 형식은 칸(b · proxy)만 더함 — DB 변경 없음
  const hoFor = (dept, since, b) => (st.handoffs || []).filter(h => h.dept === dept && h.at >= since && (!h.b || h.b === b)).sort((a, b2) => b2.at - a.at)[0] || null;
  const hoAny = (dept, since) => (st.handoffs || []).some(h => h.dept === dept && h.at >= since);
  // 이 사람이 인수 확인할 동: 동이 하나면 [""](부서 전체) · 야간 파트 = 모든 동 · 근무 건물 고정 직원 = 근무 건물 · 부서장 = 지금 고른 동
  const hoScope = () => !multiB() ? [""] : bothOk() ? st.master.buildings.map(b => b.id) : [bScoped() ? scopeB() : st.rb].filter(bOk);
  // 넘어온 것(이번 근무 시작 전에 생겨 아직 안 끝난 것) 가운데 아직 인수 확인 안 된 동의 것 + (그 근무에 아무도 확인 안 했으면) 위치 없는 공통 업무
  function carryOf(r, S0, P0) {
    const old = x => (x.createdAt || x.at || 0) < S0;
    if (!multiB()) return hoAny(r, S0) ? { T: [], D: [], need: [] } : { T: P0.todoT.filter(old), D: P0.todoD.filter(old), need: [""] };
    const need = hoScope().filter(b => !hoFor(r, S0, b)), any = hoAny(r, S0);
    const inNeed = b => b ? need.includes(b) : need.length > 0 && !any;
    return { T: P0.todoT.filter(t => old(t) && inNeed(taskB(t))), D: P0.todoD.filter(d => old(d) && inNeed(d.b || "")), need };
  }
  const hoBName = b => b ? bName(b) : multiB() ? "부서 전체" : "";
  // ---------- [web] 작업대: 모든 업무를 처리하는 한 곳 ----------
  // 업무(tasks)와 불출(deliveries)을 같은 목록으로 본다. 저장 형식은 그대로 두고 화면에서만 맞춘다(DB 변경 없음).
  // 끝난 카드는 보관함으로 간다(보관함은 보기·찾기 전용).
  const SEND_TYPES = [
    { id: "issue", name: "이슈" }, { id: "request", name: "고객 요청" }, { id: "repair", name: "수리" },
    { id: "deliv", name: "불출" }, { id: "clean", name: "청소" }, { id: "inspect", name: "점검" }, { id: "pwchange", name: "비번 변경" }
  ];
  // 제목에 들어간 단어로 보낼 곳을 추천한다(돈이 들지 않음). 고르는 것은 보내는 사람
  const SEND_HINTS = [
    ["deliv", /수건|타월|생수|물\s*\d|휴지|티슈|베개|이불|토퍼|세제|쓰레기\s*봉투|옷걸이|다리미|어메니티|칫솔|슬리퍼/],
    ["repair", /고장|안\s*됨|안\s*돼|안돼|안됨|누수|새요|막힘|막혔|교체\s*필요|전등|조명|형광등|에어컨|냉방|난방|보일러|온수|tv|티비|리모컨|도어락|배터리|변기|배수|샤워기|콘센트|차단기|와이파이|wifi/i],
    ["pwchange", /비번\s*변경|비밀번호\s*변경|도어락\s*비번/],
    ["request", /요청|부탁|원하|체크아웃\s*연장|레이트|얼리|모닝콜|택시|짐\s*보관/],
    ["issue", /불만|컴플레인|항의|소음|냄새|벌레|머리카락|청결|불친절|환불/]
  ];
  const hintType = txt => { const t = String(txt || ""); const h = SEND_HINTS.find(([, re]) => re.test(t)); return h ? h[0] : ""; };
  const canDeliv = () => st.role === "FO" || OPS.isMgr(st.role);
  const sendTypes = () => SEND_TYPES.filter(x => x.id !== "deliv" || canDeliv());
  const curSend = () => { const t = st.sendType || (canDeliv() ? "issue" : st.role === "HK" ? "repair" : "issue"); return sendTypes().some(x => x.id === t) ? t : "issue"; };
  const hubKind = t => (t.kind === "issue" || t.kind === "request" || t.kind === "repair" ? t.kind : "etc");
  const HUB_FILTERS = [["all", "전체"], ["issue", "이슈"], ["request", "고객 요청"], ["repair", "수리"], ["deliv", "불출"], ["etc", "기타"]];
  // 우리 부서 몫
  function hubParts(r) {
    const D = OPS.Desk, mgr = OPS.isMgr(r);
    const todoT = st.tasks.filter(t => mgr ? Core.isOpen(t) && t.status !== "완료 대기" : t.toDept === r && t.status !== "완료 대기" && filterGroup(t));
    const confirmT = st.tasks.filter(t => mgr ? t.status === "완료 대기" : t.fromDept === r && t.toDept !== r && t.status === "완료 대기");
    const sentT = mgr ? [] : st.tasks.filter(t => t.fromDept === r && t.toDept !== r && Core.isOpen(t) && t.status !== "완료 대기");
    const openD = D.sortOpen(st.deliv.filter(D.isOpen));
    const failD = st.deliv.filter(d => d.fail && !d.cancel);
    const todoD = r === "HK" || mgr ? openD : r === "FO" ? failD : [];
    const sentD = r === "FO" ? openD : [];
    return { todoT, confirmT, sentT, todoD, sentD };
  }
  // [web] 보내기 종류 바꾸기: 적던 객실 번호와 내용은 새 칸으로 옮긴다
  function switchSend(type, picked) {
    const room = ($("fRoom") || $("dqNo") || {}).value || "", bld = ($("fBld") || $("dqB") || {}).value || "";
    const title = ($("fTitle") || {}).value || "";
    st.sendType = type; st.sendPicked = !!picked; st.formTo = null; st.fMsg = ""; st.dMsg = "";
    st.sendRoom = room ? { b: bld, no: room } : null;
    render();
    if ($("fRoom")) { $("fRoom").value = room; if ($("fBld") && bld) $("fBld").value = bld; }
    if ($("fTitle")) { $("fTitle").value = title; if (title) sendHint(title); }
    if ($("dOther") && title && !$("dOther").value) $("dOther").value = title.slice(0, 80);
  }
  // 내용에 맞는 종류를 추천만 한다(누르면 바뀜). 직접 고른 뒤에는 조용히 있는다
  function sendHint(txt) {
    const el = $("sendHint"); if (!el) return;
    const h = hintType(txt), cur = curSend();
    if (!h || h === cur || st.sendPicked || !sendTypes().some(x => x.id === h)) { el.innerHTML = ""; return; }
    el.innerHTML = `추천: <button type="button" class="btn sm" data-send="${h}">${esc((SEND_TYPES.find(x => x.id === h) || {}).name)}(으)로 보내기</button>`;
  }
  // [web] 2026-12-02 같은 저장을 한 번에 하나만(전수 검사 ERR-005: 저장이 0.4초만 걸려도 두 번 누르면 같은 업무·인수 확인·마감이 2건).
  //       진행 중인 동안 같은 키로 다시 부르면 아무것도 하지 않는다. 인수 확인·근무 마감은 "추가만" 기록이라 중복을 지울 수 없어서 특히 막는다
  const busyNow = new Set();
  async function oneAtATime(key, fn) {
    if (busyNow.has(key)) return;
    busyNow.add(key);
    try { return await fn(); } finally { busyNow.delete(key); }
  }
  // [web] 인수 확인: 넘어온 것을 이 부서가 넘겨받았다는 기록(누가·언제·몇 건). 넘어온 업무는 함께 확인 처리한다
  function handoff() { return oneAtATime("handoff", handoffNow); }
  async function handoffNow() {
    const r = st.role, a = actor(), S0 = shiftStart(), C = carryOf(r, S0, hubParts(r));
    const ts = C.T, ds = C.D, hv = hvPending(r).map(h => h.id);   // [web] 2026-12-07 인수인계 정리: 받는 메모(인수인계 id)를 같은 기록에 남긴다 = "메모 읽음"
    if (!C.need.length && !hv.length) { if ($("dlg").open && $("dlgBody").querySelector("[data-handoff]")) $("dlg").close(); render(); return; }
    // 동별로 한 건씩. 위치 없는 공통 업무는 첫 기록에 함께(공통 표시 c). 넘어온 것이 없는 동은 기록하지 않는다(그 동 근무자 화면에도 카드가 없으므로)
    const it = (t, x) => t === "task" ? { t, id: x.id, days: carryDays(x.createdAt) } : { t, id: x.id, days: carryDays(x.at) };
    const bOfT = t => multiB() ? taskB(t) : "", bOfD = d => multiB() ? d.b || "" : "";
    let recs = C.need.map(b => ({ b, items: ts.filter(t => bOfT(t) === b).map(t => it("task", t)).concat(ds.filter(d => bOfD(d) === b).map(d => it("deliv", d))) }));
    const common = multiB() ? ts.filter(t => !bOfT(t)).map(t => Object.assign(it("task", t), { c: 1 })).concat(ds.filter(d => !bOfD(d)).map(d => Object.assign(it("deliv", d), { c: 1 }))) : [];
    if (common.length) { const k = recs.find(x => x.items.length) || recs[0]; k.items = k.items.concat(common); }
    if (multiB()) recs = recs.filter(x => x.items.length);
    if (!recs.length && hv.length) recs = [{ b: multiB() && !bothOk() ? hoScope()[0] || "" : "", items: [] }];   // 넘겨받은 일은 없고 메모만 받는 경우
    // 부서장 · SYSTEM OWNER가 자기 근무 건물이 아닌 동을 확인하면 "대신 확인"으로 남긴다(야간 파트·근무 건물 고정 직원은 자기 몫)
    const proxy = b => multiB() && !bScoped() && !bothOk() && workB() !== b;
    try {
      let first = true;
      for (const x of recs) {
        await Store.add(COL_HO, Object.assign({ dept: r, at: Date.now(), shiftStart: S0, by: a.name || "", uid: a.uid || "", role: r, propertyId: OPS.CTX.propertyId, items: x.items },
          x.b ? { b: x.b } : {}, x.b && proxy(x.b) ? { proxy: true } : {}, first && hv.length ? { hv } : {}));
        first = false;
      }
      for (const t of ts) { if (Core.needsAck(t, r)) { try { await Core.ack(t, a); } catch (e) {} } }
      const where = recs.map(x => hoBName(x.b)).filter(Boolean).join("·");
      const n = ts.length + ds.length;
      if ($("dlg").open && $("dlgBody").querySelector("[data-handoff]")) $("dlg").close();   // 창을 먼저 닫아야 아래 안내(토스트)가 창과 함께 사라지지 않는다
      flash(`${OPS.deptName(r)}${where ? " " + where : ""} 인수인계를 받았습니다${hv.length ? ` · 메모 ${hv.length}건` : ""}${n ? ` · 넘겨받은 일 ${n}건 → 할 일 목록에 있습니다` : ""}.`);
    } catch (e) { flash("인수인계 받기 실패: " + eWhy(e)); }
    if ($("dlg").open && $("dlgBody").querySelector("[data-handoff]")) $("dlg").close();
    render();
  }
  function hubCount(r) {
    const P = hubParts(r);
    return st.tasks.filter(t => Core.needsAck(t, r)).length + (r === "HK" ? P.todoD.filter(d => !d.go).length : r === "FO" ? P.todoD.length : 0);
  }
  // [web] 2026-12-19 대표 결정 332(원문 "처리 대기로 하자"): 「작업대」 → 「처리 대기」, 제목에 남은 개수(메뉴 숫자와 같은 hubCount) — 0이면 "처리 대기 없음"
  const workTitle = () => { const n = hubCount(st.role); return n ? `처리 대기 <span class="c">${n}</span>` : "처리 대기 없음"; };
  function hubView() {
    const r = st.role, mgr = OPS.isMgr(r), P0 = hubParts(r), f = st.hf;
    // [web] 2026-12-03 본관·신관을 고르면 그 동 업무만(현황판·다음 할 일과 같은 선택). "넘어온 것"(인수 확인)은 동과 상관없이 전부 — 인수 확인은 부서 전체 기록이라서
    const rb = multiB() ? st.rb : "all", P = { todoT: P0.todoT.filter(t => inBT(t, rb)), confirmT: P0.confirmT.filter(t => inBT(t, rb)), sentT: P0.sentT.filter(t => inBT(t, rb)), todoD: P0.todoD.filter(d => inBD(d, rb)), sentD: P0.sentD.filter(d => inBD(d, rb)) };
    const okT = t => f === "all" || hubKind(t) === f, okD = () => f === "all" || f === "deliv";
    // 업무와 불출을 한 줄로 섞는다: 긴급 먼저, 그다음 오래된 것 먼저
    // [web] 2026-12-03 중요한 순: 긴급 → 주의·기한 초과 → 일반, 같으면 오래된 것 먼저
    const merge = (ts, ds, sentList) => ts.filter(okT).map(t => ({ hot: t.priority === "긴급" ? 0 : t.priority === "주의" || Core.isOverdue(t) ? 1 : 2, at: t.createdAt, t, h: taskRow(t, r, { sent: sentList }) }))
      .concat(okD() ? ds.map(d => ({ hot: d.urgent ? 0 : 2, at: d.at, d, h: `<div class="hubd">${delivRow(d)}</div>` })) : [])
      .sort((a, b) => a.hot - b.hot || a.at - b.at);
    // [web] 2026-12-03 카드가 많으면 중요한 순으로 앞 6장만, 나머지는 "남은 N건 보기"로 펼친다(그 자리에서 바로 처리)
    const CAP = 6, box = (arr, empty, key) => !arr.length ? `<div class="empty">${esc(empty)}</div>`
      : `<div class="list">${(key && arr.length > CAP + 1 && !(st.laneAll || {})[key] ? arr.slice(0, CAP) : arr).map(x => x.h).join("")}</div>${key && arr.length > CAP + 1 ? `<button type="button" class="btn lane-more" data-laneall="${esc(key)}" aria-expanded="${!!(st.laneAll || {})[key]}">${(st.laneAll || {})[key] ? "접기(중요한 6건만)" : `남은 ${arr.length - CAP}건 보기`}</button>` : ""}`;
    // [web] 넘어온 것: 이번 근무 시작 전에 생겨 아직 안 끝난 것. 인수 확인 전에는 위에 따로 모으고 아래 목록에서는 뺀다(한 건은 한 곳에)
    // [web] 2026-12-04 동별 인수 확인: 내 몫의 동(hoScope)에서 아직 확인 안 된 것만 위에 모은다
    const S0 = shiftStart(), C = mgr ? { T: [], D: [], need: [] } : carryOf(r, S0, P0);
    const hos = mgr ? [] : hoScope().map(b => hoFor(r, S0, b)).filter((h, i, A) => h && A.indexOf(h) === i);
    const carT = C.T, carD = C.D;
    const needN = C.need.filter(b => carT.some(t => (multiB() ? taskB(t) : "") === b) || carD.some(d => (multiB() ? d.b || "" : "") === b));
    const hoWhere = (needN.length ? needN : C.need).map(hoBName).filter(Boolean).join("·");
    const carried = merge(carT, carD);
    const todo = merge(P.todoT.filter(t => !carT.includes(t)), P.todoD.filter(d => !carD.includes(d))), conf = merge(P.confirmT, []), sent = merge(P.sentT, P.sentD, true);
    const longT = mgr ? Core.sort(st.tasks.filter(t => Core.isOpen(t) && carryDays(t.createdAt) >= 3)) : [];
    const cnt = k => (k === "all" ? P.todoT.length + P.todoD.length : k === "deliv" ? P.todoD.length : P.todoT.filter(t => hubKind(t) === k).length);
    const bN = id => P0.todoT.filter(t => !carT.includes(t) && t.status !== "보류" && inBT(t, id)).length + P0.todoD.filter(d => !carD.includes(d) && inBD(d, id)).length;
    const bChips = bPick(() => `<div class="chips hubb" role="group" aria-label="동 고르기">${rbList(st.master).map(bb => `<button type="button" data-rb="${esc(bb.id)}" aria-pressed="${bb.id === rb}">${esc(bb.name)}${bN(bb.id) ? ` <b>${bN(bb.id)}</b>` : ""}</button>`).join("")}</div>`);
    const chips = `<div class="chips hubf">${HUB_FILTERS.filter(([k]) => k !== "deliv" || r === "HK" || r === "FO" || mgr).map(([k, n]) => `<button type="button" data-hf="${k}" aria-pressed="${f === k}">${esc(n)}${cnt(k) ? ` <b>${cnt(k)}</b>` : ""}</button>`).join("")}</div>`;
    const stChips = `<div class="chips" id="chips">${[["open", "처리할 것"], ["hold", holdName(mgr)], ["done", "최근 24시간 완료"]].map(([k, n]) => `<button type="button" data-filter="${k}" aria-pressed="${st.filter === k}">${n}</button>`).join("")}</div>`;
    const todoTitle = mgr ? "열린 업무 전체" : "내가 처리할 것";   // [web] 2026-12-17 흐름 명확화 8(대표 "10건 모두 진행"): 부서마다 다르던 이름("우리 부서가 할 것" · "받은 것")을 하나로 + ① ② ③
    const todoSub = mgr ? "모든 부서의 열린 업무와 진행 중 불출입니다." : r === "FO" ? "프론트로 온 업무와, 키핑이 \"못 함\"으로 돌려보낸 불출입니다. 손님께 다시 안내하십시오." : r === "HK" ? "키핑으로 온 업무와 불출입니다. 깜빡이는 줄은 아직 확인 안 한 것입니다." : OPS.deptName(r) + "로 온 업무입니다.";
    // [web] 2026-12-07 인수인계 정리: "교대 전달" · "넘어온 것" · "인수 확인"을 「인수인계」 카드 하나로(받을 메모 + 넘겨받은 일 + [확인했습니다])
    const carHint = `${esc(hm(S0))} 근무 시작 전에 생겨 아직 안 끝난 일입니다${multiB() ? ` — <b>${esc(hoWhere || "")}</b> 몫${carT.some(t => !taskB(t)) || carD.some(d => !d.b) ? "과 위치 없는 공통 업무(먼저 받은 쪽 기록에 들어감)" : ""}` : ""}.${multiB() && C.need.some(b => workB() !== b) && !bLocked() && !bothOk() ? " 부서장이 누르면 \"대신 확인\"으로 남습니다." : ""}`;
    const carryCard = mgr ? "" : hvInCard(r, carried.length, carried.length ? box(carried, "") : "", carHint);
    const hoLine = hos.map(ho => `<p class="sub hol">${multiB() ? esc(hoBName(ho.b)) + " " : ""}인수인계 받음 ${esc(hm(ho.at))} · ${esc(nameOf(ho.uid, ho.by) || ho.by || "")}${ho.proxy ? " (대신 확인)" : ""} · 넘겨받은 일 ${ho.items ? ho.items.length : 0}건</p>`).join("");
    const longCard = longT.length ? `<section class="card carryc"><h2>오래 넘어간 것 <span class="c">${longT.length}</span></h2><p class="sub hint">근무일 기준 3일 넘게 열린 업무입니다(SYSTEM OWNER에게 보임). 보류 이유를 적거나, 담당을 바꾸거나, 취소할지 정해 주십시오.</p>${listHtml(longT, r, "")}</section>` : "";
    // [web] 2026-12-02 작업대 = 부서 사이 업무 요청의 처리 현황. 상태 순서로 세 줄(새로 옴 → 진행 중 → 완료 확인 대기)
    const isNew = x => x.status ? OPS.GROUP[x.status] === "대기" : !x.go;   // 업무: 접수·배정 / 불출: 아직 출발 전
    const newT = P.todoT.filter(t => !carT.includes(t) && isNew(t)), runT = P.todoT.filter(t => !carT.includes(t) && !isNew(t) && t.status !== "보류");
    const newD = P.todoD.filter(d => !carD.includes(d) && isNew(d)), runD = P.todoD.filter(d => !carD.includes(d) && !isNew(d));
    const lNew = merge(newT, newD), lRun = merge(runT, runD);
    // [web] 2026-12-14 UHC 기준 v1 적용 4: 빈 줄에 is-empty → 가로 요약 카드(CSS :has 대신 class — 구형 Safari)
    const lane = (cls, title, n, sub, arr, empty) => `<section class="card lane ${cls}${arr.length ? "" : " is-empty"}"><h2>${title} <span class="c">${n}</span></h2>${sub ? `<p class="sub hint">${sub}</p>` : ""}${box(arr, empty, cls)}</section>`;
    const headOk = mgr || OPS.headOf(r);
    const lanes = st.filter === "open"
      ? lane("l-new", "새로 옴", lNew.length, mgr ? "아직 아무도 맡지 않은 것(접수·배정)과 출발 전 불출입니다." : "아직 시작하지 않은 것입니다. 맡으면 \"시작\"을 눌러 진행 중으로 옮기십시오.", lNew, "새로 온 것이 없습니다.")
        + lane("l-run", "진행 중", lRun.length, "누가 맡아 처리하고 있는 것입니다. 기한이 지나면 빨갛게 표시됩니다.", lRun, "진행 중인 것이 없습니다.")
        + lane("l-conf", "완료 확인 대기", conf.length, "다른 부서가 끝냈다고 보고했습니다. 확인하면 완료되어 보관함으로 갑니다.", conf, "확인할 것이 없습니다.")
      : (() => { const alt = merge(st.tasks.filter(t => (mgr || t.toDept === r) && filterGroup(t) && inBT(t, rb)), []); return `<section class="card"><h2>${st.filter === "hold" ? holdName(mgr) : "최근 24시간 완료"} <span class="c">${alt.length}</span></h2>${box(alt, "해당하는 것이 없습니다.")}</section>`; })();
    // [web] 2026-12-17 흐름 명확화 1: 맨 위 "이 화면: … — 지금 할 일 ▶ (가장 급한 1건)". 가장 급한 1건 = 지금 목록 정렬(긴급 → 주의 · 기한 초과 → 오래된 순)의 첫 줄 — 새 계산 · 새 저장 없음
    const nowAll = carried.concat(lNew, lRun).sort((a, b) => a.hot - b.hot || a.at - b.at), n0 = nowAll[0];
    const nowWhat = n0 && n0.t ? `<button type="button" class="lnk" data-open="${esc(n0.t.id)}">${esc((n0.t.room ? n0.t.room + "호 " : "") + (n0.t.title || ""))}${n0.t.priority === "긴급" ? " (긴급)" : ""}</button> <span>열기</span>`
      : n0 && n0.d ? `<span>불출 ${esc(n0.d.room ? n0.d.room + "호" : "")} — 아래 목록 맨 위</span>`
      : conf.length ? `<span>완료 확인 대기 ${conf.length}건 확인 — 아래 「완료 확인 대기」</span>` : `<span>처리할 것이 없습니다</span>`;
    const nowCnt = nowAll.length ? ` <small>· 남은 것 ${nowAll.length}건${nowAll.some(x => x.hot === 0) ? ` (긴급 ${nowAll.filter(x => x.hot === 0).length}${nowAll.some(x => x.hot === 1) ? ` · 주의 ${nowAll.filter(x => x.hot === 1).length}` : ""})` : ""}</small>` : "";
    const nowLine = st.filter === "open" && !fmBandOn() ? `<div class="nowl" role="status"><span class="nowl-w">이 화면: 업무를 받고 · 처리하고 · 다른 부서에 맡기는 곳</span><span class="nowl-n"><b>지금 할 일 ▶</b> ${nowWhat}${nowCnt}</span></div>` : "";
    // [web] 2026-12-17 흐름 명확화 9: 걸러 보기 3줄 → 1줄(처리할 것 · 보류 · 완료) + [더 거르기](동 · 종류). 종류를 골라 두었으면 펼쳐 둔다
    const hfName = (HUB_FILTERS.find(([k]) => k === f) || [])[1] || "";
    const moreF = `<details class="hubmore"${f !== "all" || st.hubMore ? " open" : ""}><summary>더 거르기${f !== "all" ? ` · ${esc(hfName)}` : ""}</summary>${bChips ? `<div class="hubfr"><span class="hubfl">동</span>${bChips}</div>` : ""}<div class="hubfr"><span class="hubfl">종류</span>${chips}</div></details>`;
    const holdN = st.tasks.filter(t => t.status === "보류" && (mgr || t.toDept === r)).length;
    const stChips2 = `<div class="chips" id="chips">${[["open", "처리할 것"], ["hold", holdName(mgr) + (holdN ? " " + holdN : "")], ["done", "최근 24시간 완료"]].map(([k, n]) => `<button type="button" data-filter="${k}" aria-pressed="${st.filter === k}">${n}</button>`).join("")}</div>`;
    return `${headOk ? mgrTable() : ""}<div class="cols hub"><div>
      ${carryCard}${mgr ? "" : foCard(r)}${longCard}
      ${nowLine}
      <div class="lanebar"><div><span class="stepn" aria-hidden="true">①</span><b>${esc(todoTitle)}</b> <span class="sub" style="margin:0">${esc(todoSub)} 긴급 먼저, 오래된 것 먼저.</span>${hoLine}</div>${stChips2}${moreF}</div>
      ${st.filter === "open" ? `<div class="lanes">${lanes}</div>` : lanes}
      ${mineHtml(st.hf === "deliv" ? { col: "deliveries" } : {}, st.hf === "deliv" ? "불출 — 최근 내 기록" : "최근 내 기록")}
    </div><div>
      ${sendCard().replace("<h2>보내기</h2>", `<h2><span class="stepn" aria-hidden="true">②</span>다른 부서에 맡기기</h2>`)}
      ${mgr ? "" : `<details class="card fold" data-fold="sent" ${foldOpen("sent", sent.length > 0) ? "open" : ""}><summary><span class="stepn" aria-hidden="true">③</span><b>다른 부서에 맡긴 것</b> <span class="c">${sent.length}</span></summary><p class="sub hint">다른 부서에서 처리 중입니다. 끝나면 보관함으로 갑니다.</p>${box(sent, "다른 부서로 보낸 진행 중인 것이 없습니다.")}</details>`}
      ${tplCard() ? `<details class="card fold" data-fold="tools" ${foldOpen("tools", false) ? "open" : ""}><summary><b>프론트 도구</b> <span class="sub" style="margin:0">룸체인지 · 손님 안내 문구</span></summary>${tplCard()}</details>` : ""}
      <p class="sub" style="margin:4px 2px">끝난 업무·불출은 <button type="button" class="lnk" data-tab="rooms">보관함</button>에서 찾습니다.</p>
    </div></div>`;
  }
  // [web] 2026-12-02 설정 탭 "내 화면": 숨겨 둔 원래 버튼·칸을 대신 누른다(동작은 그대로)
  document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest("[data-sndtest]")) { const ok = Snd.play("test"); toast(ok ? `🔔 이 소리가 납니다. ${SND_NOTE}` : "소리를 내지 못했습니다. 휴대폰 소리 크기와 무음 모드를 확인해 주세요.", ok ? "" : "hot"); return; }
    const b = e.target.closest && e.target.closest("[data-proxy]"); if (!b) return;
    if (b.dataset.proxy === "pin") { const p = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === "PIN 변경"); if (p) p.click(); return; }
    const o = $(b.dataset.proxy); if (o) { o.click(); setTimeout(render, 30); }
  });
  document.addEventListener("change", e => {
    const sn = e.target.closest && e.target.closest("[data-snd]"); if (sn) { sndSet(sn.checked); return; }   // 2026-12-07 알림 소리 켬 · 끔
    const c = e.target.closest && e.target.closest("[data-pref]"); if (!c) return;
    const o = $(c.dataset.pref); if (o) { o.checked = c.checked; o.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  addEventListener("ops-pending", () => soon());
  async function rcGuestMove(from, to) {
    // [web] 2026-12-14 대표 결정 239 = 나(최신 예약표만, 예외 없음): 손님 정보(성함 · 예약번호 · 연락처)는 OPS에서 옮기지 않는다 —
    //   예약표에서 객실을 바꾸면 10분 안에 새 방으로 나온다. guest_move(0054) 함수 · OPS.Guest.move 코드는 지우지 않고 부르지만 않는다.
    const T = OPS.ymd(Date.now()), S = OPS.Svc, a = actor(), parts = [RC_RESV_NOTE];
    const ci = (st.svc[from.roomId] || {}).ci;   // 그날 [입실] 기록도 새 방으로(옛 방은 공실)
    if (ci && st.rdate === T) {
      try { st.svc[to.roomId] = await S.checkin(T, to.roomId, st.svc[to.roomId] || null, a); st.svc[from.roomId] = await S.uncheckin(T, from.roomId, st.svc[from.roomId] || null, a); parts.push("[입실]도 새 방으로"); }
      catch (e) { parts.push("[입실]은 옮기지 못함: " + ((e && e.message) || e)); }
    }
    return parts.join(" · ");
  }
  // 접는 칸(다른 부서에 맡긴 것·프론트 도구): 펼친 상태를 기억해 다시 그려도 유지(룸체인지 등록 뒤 결과가 가려지지 않게)
  const foldOpen = (k, def) => { const v = (st.fold || {})[k]; return v == null ? def : v; };
  document.addEventListener("toggle", e => { const d = e.target; if (d && d.matches && d.matches("details[data-fold]")) { st.fold = st.fold || {}; st.fold[d.dataset.fold] = d.open; } }, true);
  // ---------- [web] 2026-11-29 룸체인지 · 프론트 안내 템플릿(전체 자동 복사) ----------
  // 룸체인지 등록 = 키핑(이전 객실 정비·새 객실 확인) 업무 + (시설 하자면) 시설 수리 업무 + 요약 글을 클립보드로.
  // 템플릿은 고객 안내 문구. 손님 이름·연락처는 저장하지 않는다(복사할 때만 화면에서 채움).
  // [web] 2026-12-14 대표 결정 239: 객실 변경 · 새 예약은 예약표가 원본(OPS에서 손님 정보를 옮기거나 넣지 않음)
  const RC_RESV_NOTE = "손님 정보(성함 · 예약번호 · 연락처)의 객실 변경은 예약표에서 → 10분 안에 OPS에 반영";
  const ADD_RESV_NOTE = "새 예약 · 워크인 · 연장은 예약표에 적으면 → 10분 안에 OPS에 나옵니다";
  const RC_WHY = ["시설 하자", "소음", "고객 요청", "업그레이드", "청소 상태", "기타"];
  const TPL_DEFAULT = [
    { t: "룸체인지 안내", x: "안녕하세요, {호텔}입니다. {사유} 관련하여 객실을 {기존}호에서 {새}호로 변경해 드렸습니다. 짐 이동이 필요하시면 프론트로 연락 주십시오. 불편을 드려 죄송합니다." },
    { t: "Room change (EN)", x: "Hello, this is {호텔}. We have moved you from room {기존} to room {새}. If you need help moving your luggage, please contact the front desk. We apologize for the inconvenience." },
    { t: "레이트 체크아웃", x: "{기존}호 레이트 체크아웃은 {시간}까지 가능합니다. 시간 변경이 필요하시면 프론트로 말씀해 주십시오." },
    { t: "객실 정비 시간", x: "{기존}호 객실 정비는 {시간}에 진행 예정입니다. 원치 않으시면 프론트로 알려 주십시오." },
    { t: "분실물 안내", x: "{기존}호에서 습득한 물품을 보관 중입니다. 수령 방법은 프론트로 문의해 주십시오." }
  ];
  const tplList = () => (st.settings && Array.isArray(st.settings.tpl) && st.settings.tpl.length ? st.settings.tpl : TPL_DEFAULT);
  const tplFill = (x, v) => String(x).replace(/\{(호텔|기존|새|시간|사유|이름)\}/g, (m, k) => (v[k] || "").trim() || m);
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    try { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; }
  }
  function tplVals() { const g = id => ($(id) || {}).value || ""; return { 호텔: OPS.CTX.propertyName || "UH FLAT", 기존: g("rcFromNo"), 새: g("rcToNo"), 시간: g("rcTime"), 사유: g("rcWhy") === "기타" ? g("rcMemo") : g("rcWhy"), 이름: g("rcName") }; }
  function tplCard() {
    if (!(st.role === "FO" || OPS.isMgr(st.role))) return "";
    const M = boardM(); if (M === DEMO) return "";
    const edit = st.tplEdit && (OPS.isMgr(st.role) || (OPS.headOf && OPS.headOf(st.role)));
    return `<section class="card tplc" id="tplCard"><h2>룸체인지 · 안내 템플릿</h2>
      <p class="sub hint">칸을 채우면 아래 안내 문구에 바로 들어갑니다. "전체 복사"는 문구 전부를, "룸체인지 등록"은 업무 등록 후 요약을 복사합니다.</p>
      <p class="resvonly" role="note">${esc(RC_RESV_NOTE)}</p>
      <form class="new" data-keep id="rcForm" onsubmit="return false">
        <div class="row2"><fieldset class="rcf"><legend>기존 객실</legend>${roomPick("rcFrom", M)}</fieldset><fieldset class="rcf"><legend>새 객실</legend>${roomPick("rcTo", M)}</fieldset></div>
        <div class="row2"><label class="f">사유<select id="rcWhy">${RC_WHY.map(w => `<option>${esc(w)}</option>`).join("")}</select></label><label class="f">시간(안내용)<input id="rcTime" placeholder="예: 14:00" maxlength="12"></label></div>
        <label class="f">메모(하자 내용 등)<input id="rcMemo" maxlength="80" placeholder="예: 에어컨 소음"></label>
        <label class="f">손님 호칭(복사할 때만, 저장 안 함)<input id="rcName" maxlength="20" autocomplete="off" placeholder="예: 고객님"></label>
        <div class="acts"><button type="button" class="btn main" data-rc="save">룸체인지 등록 + 요약 복사</button><button type="button" class="btn" data-rc="copyall">안내 문구 전체 복사</button></div>
        <div class="msg" id="rcMsg">${esc(st.rcMsg || "")}</div>
      </form>
      <div class="tpll">${tplList().map((x, i) => `<div class="tpli"><div class="sh"><b>${esc(x.t)}</b><button type="button" class="btn sm" data-tplcopy="${i}">복사</button></div><p class="tplx" data-tplx="${i}">${esc(x.x)}</p></div>`).join("")}</div>
      ${OPS.isMgr(st.role) || (OPS.headOf && OPS.headOf(st.role)) ? (edit ? `<label class="f">템플릿 고치기(한 줄에 하나: 제목 | 문구. 쓸 수 있는 칸: {호텔} {기존} {새} {시간} {사유} {이름})<textarea id="tplEditBox" style="height:180px">${esc(tplList().map(x => x.t + " | " + x.x).join("\n"))}</textarea></label><div class="acts"><button type="button" class="btn main" data-rc="tplsave">템플릿 저장</button><button type="button" class="btn" data-rc="tplcancel">취소</button><button type="button" class="lnk" data-rc="tpldef">기본 문구로</button></div>` : `<button type="button" class="lnk" data-rc="tpledit">템플릿 고치기(부서장·관리자)</button>`) : ""}
    </section>`;
  }
  function tplPaint() {   // 입력할 때마다 문구 미리 보기(다시 그리지 않고 글자만)
    const v = tplVals();
    document.querySelectorAll("[data-tplx]").forEach(el => { const x = tplList()[+el.dataset.tplx]; if (x) el.textContent = tplFill(x.x, v); });
  }
  document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#rcForm")) tplPaint(); });
  document.addEventListener("change", e => { if (e.target.closest && e.target.closest("#rcForm")) tplPaint(); });
  document.addEventListener("change", e => { if (e.target.id === "acdIn" && e.target.value) { const t = OPS.ymd(Date.now()); st.acd = e.target.value > t ? t : e.target.value; st.chaMsg = ""; render(); } });   // 보관함 「업무 대화」 날짜 고르기
  document.addEventListener("click", async e => {
    const c = e.target.closest("[data-tplcopy]");
    if (c) { const x = tplList()[+c.dataset.tplcopy]; if (x && await copyText(tplFill(x.x, tplVals()))) toast(x.t + " 복사됨"); else flash("복사하지 못했습니다. 글자를 길게 눌러 복사해 주십시오."); return; }
    const b = e.target.closest("[data-rc]"); if (!b) return;
    const a = b.dataset.rc, msg = t => { st.rcMsg = t; const m = $("rcMsg"); if (m) m.textContent = t; };   // [web] 2026-12-12 결과 한 줄을 상태에 둠 — [입실] 옮기기 저장 뒤 화면이 다시 그려져도 남게(#338 ⑥)
    if (a === "copyall") { const v = tplVals(), txt = tplList().map(x => "■ " + x.t + "\n" + tplFill(x.x, v)).join("\n\n"); if (await copyText(txt)) toast("안내 문구 " + tplList().length + "개 전체 복사됨"); else msg("복사하지 못했습니다."); return; }
    if (a === "tpledit") { st.tplEdit = true; render(); return; }
    if (a === "tplcancel") { st.tplEdit = false; render(); return; }
    if (a === "tpldef" || a === "tplsave") {
      let list = TPL_DEFAULT;
      if (a === "tplsave") list = ($("tplEditBox").value || "").split("\n").map(l => { const i = l.indexOf("|"); return i > 0 ? { t: OPS.mask(l.slice(0, i).trim()).slice(0, 30), x: OPS.mask(l.slice(i + 1).trim()).slice(0, 400) } : null; }).filter(x => x && x.t && x.x).slice(0, 20);
      if (!list.length) { flash("제목 | 문구 형식으로 한 줄 이상 적어 주십시오."); return; }
      try { await saveSetPatch({ tpl: a === "tpldef" ? [] : list }); /* 0025: 템플릿 칸만(프론트 부서장) */ st.tplEdit = false; toast("템플릿 저장됨"); render(); } catch (err) { flash("저장 실패: " + eWhy(err)); }
      return;
    }
    if (a === "save") {
      let from, to;
      try { from = readRoom("rcFrom"); to = readRoom("rcTo"); } catch (err) { msg(err.message); return; }
      if (from.roomId === to.roomId) { msg("기존 객실과 새 객실이 같습니다."); return; }
      const why = $("rcWhy").value, memo = ($("rcMemo").value || "").trim(), ac = actor(), L = r => (multiB() ? r.building + " " : "") + r.no;
      b.disabled = true;
      try {
        await Core.createTask({ kind: "clean", title: `룸체인지 ${L(from)}→${L(to)}: ${from.no} 정비 · ${to.no} 입실 상태 확인`, detail: `사유: ${why}${memo ? " / " + memo : ""}`, room: from.no, building: from.b, roomId: from.roomId, toRoom: to.no, toBuilding: to.b, toRoomId: to.roomId, toDept: "HK", priority: "주의" }, ac);   // [web] 2026-12-03 새 객실 칸(템플릿 자동 날짜: 룸체인지 직후 기존 객실 기간 제안)
        if (why === "시설 하자") await Core.createTask({ kind: "repair", title: `${from.no} 수리(룸체인지로 비움)${memo ? ": " + memo : ""}`, detail: `손님은 ${L(to)}호로 이동`, room: from.no, building: from.b, roomId: from.roomId, toDept: "FM", priority: "주의" }, ac);
        const sum = `[룸체인지] ${hm(Date.now())} ${L(from)}호 → ${L(to)}호 / 사유: ${why}${memo ? " (" + memo + ")" : ""} / 키핑: ${from.no} 정비·${to.no} 확인${why === "시설 하자" ? " / 시설: " + from.no + " 수리" : ""} / 등록: ${ac.name}`;
        // [web] 2026-12-11 객실 변경 [옮기기](설계 3-4 · DB 규칙 0054 · 결정 158 = 가): 손님 정보(성함 · 예약번호 · 연락처)와 [입실]도 새 방으로.
        //   서버가 빈방만 허용(새 방에 겹치는 예약이 있으면 거절) · 예약표는 옛 방이어도 OPS에서 옮긴 것이 우선(객실 창에 "예약표와 다름")
        const gl = await rcGuestMove(from, to);
        const ok = await copyText(sum);
        toast(ok ? "룸체인지 등록 · 요약 복사됨" : "룸체인지 등록됨(복사는 안 됨)"); msg(sum + (gl ? " / " + gl : ""));
      } catch (err) { msg(err.message || String(err)); }
      finally { b.disabled = false; }
    }
  });
  // ---------- [web] 2026-12-03 고객 응대 템플릿(노션 대체 1차 · docs/노션-대체-설계.md 2장) ----------
  // 프론트 전용: 메뉴는 프론트·관리 화면에만(키핑·시설 화면에는 없음. SYSTEM OWNER가 키핑 화면으로 볼 때도 숨김)
  // 고치기 = 프론트 부서장 + SYSTEM OWNER · 지우기 = SYSTEM OWNER. 빈칸에 입력한 값은 저장하지 않는다(화면 칸에만, 창을 닫으면 지움)
  // 객실·체크인·체크아웃은 객실 화면 "투숙 기간"과 같은 값(roomSpans)으로 자동 채움. 연장·룸체인지·예약표 지연이면 경고
  const TP = OPS.Tpl;
  const TP_ROLES = ["FO", "MG", "MN"];
  const tpSee = () => !!TP && TP_ROLES.includes(st.role);
  const tpAcct = () => !OPS.Auth || !!OPS.Auth.owner || TP_ROLES.includes(OPS.Auth.dept);   // 서버 읽기 규칙과 같은 기준(로그인 계정)
  const tpEdit = () => OPS.Auth ? !!(OPS.Auth.owner || (OPS.Auth.head && OPS.Auth.dept === "FO")) : OPS.isMgr(st.role);   // 로컬 시험: 관리자 화면 = SYSTEM OWNER
  const tpDel = () => OPS.Auth ? !!OPS.Auth.owner : OPS.isMgr(st.role);
  st.tp = { list: [], vars: [], ready: false, q: "", cat: "", room: null, on: false, sheet: null, err: "" };
  function tpWatch() {
    if (st.tp.on || !TP || !tpAcct()) return;
    if (!Store.backend) return;   // 저장소 연결 전(자정 뒤 스스로 다시 열려 이 탭에서 바로 시작할 때 · 2026-12-03 야간 기록과 같은 꼴): 여기서 받기를 걸면 시작이 통째로 멈춘다 → 연결된 뒤 다시 그릴 때 건다
    st.tp.on = true;
    const fail = e => { st.tp.err = (e && e.message) || String(e); if (st.tab === "tpl") soon(); };
    Store.watch(TP.COL.tpl, list => { st.tp.list = list; st.tp.ready = true; st.tp.err = ""; if (st.tab === "tpl") soon(); }, fail);
    Store.watch(TP.COL.tplVar, list => { st.tp.vars = list; if (st.tab === "tpl") soon(); if (st.tp.sheet) tpPaint(); }, fail);
  }
  const tpVars = () => { const o = {}; (st.tp.vars || []).forEach(v => { if (v && v.key) o[v.key] = v; }); return o; };
  const tpAllText = t => { const B = (t && t.body) || {}; return ["all", "main", "annex"].map(b => TP.LANGS.map(([l]) => (B[b] || {})[l] || "").join("\n")).join("\n"); };
  const tpUnconf = t => { const vm = tpVars(); return TP.varsIn(tpAllText(t)).filter(k => !vm[k] || !vm[k].confirmed); };
  const tpBKey = bId => { const M = boardM(), b = (M.buildings || []).find(x => x.id === bId); return bId === "annex" || /신관/.test((b && b.name) || "") ? "annex" : "main"; };
  const tpBId = key => { const M = boardM(), bs = M.buildings || []; const b = bs.find(x => tpBKey(x.id) === key); return b ? b.id : (bs[0] || {}).id; };
  const tpRoomLabel = id => { const r = boardM().rooms[id]; return r ? (multiB() ? r.building + " " : "") + r.no : ""; };
  function tplView() {
    if (!tpSee()) return `<section class="card"><p class="sub">템플릿은 프론트·관리 화면에서 씁니다.</p></section>`;
    tpWatch();
    const ed = tpEdit(), all = st.tp.list.filter(t => ed || !t.hidden), q = st.tp.q, cat = st.tp.cat;
    const pins = TP.pinned(all);
    const shown = all.filter(t => TP.match(t, q) && (!cat || t.cat === cat)).sort((a, b) => (TP.CATS.indexOf(a.cat) - TP.CATS.indexOf(b.cat)) || String(a.title).localeCompare(String(b.title), "ko"));
    const langTag = t => { const bs = TP.hasBld(t) ? TP.bldsOf(t) : ["all"]; const ls = new Set(); bs.forEach(b => TP.langsOf(t, b).forEach(l => ls.add(l))); return TP.LANGS.filter(([l]) => ls.has(l)).map(([, n]) => n).join("·"); };
    const item = t => { const uc = tpUnconf(t).length; return `<button type="button" class="tpi" data-tp="${esc(t.id)}"><b>${esc(t.title || "(제목 없음)")}</b><small>${esc(t.cat || "")} · ${esc(langTag(t) || "본문 없음")}${TP.hasBld(t) ? " · 본관/신관" : ""}${t.hidden ? ` · <i class="tpb off">내림</i>` : ""}${ed && !t.reviewed ? ` · <i class="tpb">검토 전</i>` : ""}${uc ? ` · <i class="tpb">확인 필요 ${uc}</i>` : ""}</small></button>`; };
    const room = st.tp.room && boardM().rooms[st.tp.room] ? st.tp.room : null;
    const vars = st.tp.vars || [], vUn = vars.filter(v => !v.confirmed).length;
    const tools = ed ? `<div class="acts tptools"><button type="button" class="btn sm" data-tpa="new">새 템플릿</button><button type="button" class="btn sm" data-tpa="vars">공통 값 ${vars.length}${vUn ? ` · 확인 필요 ${vUn}` : ""}</button>${tpDel() ? `<button type="button" class="btn sm" data-tpa="import">가져오기</button>` : ""}${!st.tp.list.some(t => t.src === "settings.tpl") ? `<button type="button" class="btn sm" data-tpa="move">기존 안내 문구 옮기기</button>` : ""}</div>` : "";
    return `<section class="card tpl-top">
      ${room ? `<div class="tproom" role="status"><b>${esc(tpRoomLabel(room))}호</b>에 보낼 안내 · 템플릿을 고르면 객실·날짜가 채워집니다 <button type="button" class="lnk" data-tpa="unroom">객실 빼기</button></div>` : ""}
      <label class="f tpq">찾기<input id="tpq" type="search" placeholder="예: 와이파이, 주차, late" value="${esc(q)}" autocomplete="off"></label>
      ${st.tp.err ? `<p class="sub warnt">템플릿을 불러오지 못했습니다: ${esc(st.tp.err)}</p>` : ""}
      ${!q && !cat && pins.length ? `<h3 class="tph">자주 쓰는 템플릿</h3><div class="tpl-list pins">${pins.map(item).join("")}</div>` : ""}
      <div class="chips tpcats" role="group" aria-label="분류"><button type="button" data-tpcat="" aria-pressed="${!cat}">전체</button>${TP.CATS.map(c => `<button type="button" data-tpcat="${esc(c)}" aria-pressed="${cat === c}">${esc(c)}</button>`).join("")}</div>
      ${shown.length ? `<div class="tpl-list">${shown.map(item).join("")}</div>` : `<p class="sub">${!st.tp.ready && !st.tp.err ? "불러오는 중…" : all.length ? "맞는 템플릿이 없습니다." : `아직 템플릿이 없습니다.${ed ? " \"새 템플릿\"이나 \"가져오기\"로 넣습니다." : " 프론트 부서장이 넣으면 여기에 보입니다."}`}</p>`}
      ${tools}
    </section>`;
  }
  // ----- 보내기 창: 건물 → 언어 → 빈칸 → 미리 보기 → 복사 -----
  function tpOpen(id) {
    const t = st.tp.list.find(x => x.id === id); if (!t) return;
    st.openId = null; st.openRoomId = null;
    const room = st.tp.room && boardM().rooms[st.tp.room] ? st.tp.room : null;
    const bKeys = TP.hasBld(t) ? TP.bldsOf(t) : ["all"];
    const want = room ? tpBKey(boardM().rooms[room].b) : (multiB() && workB() ? tpBKey(workB()) : "main");
    const b = TP.hasBld(t) ? (bKeys.includes(want) ? want : bKeys[0] || "main") : "all";
    const langs = TP.langsOf(t, b);
    st.tp.sheet = { id, b, lang: langs.includes("ko") ? "ko" : (langs[0] || "ko"), room, auto: null, cand: 0, okDates: false };
    const text = tpAllText(t), slots = TP.slotsIn(text);
    const needRoom = slots.some(k => k === "객실" || k === "체크인" || k === "체크아웃");
    const M = boardM(), r0 = room ? M.rooms[room] : null;
    const other = slots.filter(k => !["객실", "체크인", "체크아웃", "호텔"].includes(k));
    const LBL = { 예약자명: "예약자명", 도어락: "도어락 번호", 기존: "기존 객실", 새: "새 객실", 시간: "시간", 사유: "사유", 이름: "손님 호칭" };
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>
      <div class="tpsheet" id="tpSheet" data-tpl="${esc(id)}">
      <h3>${esc(t.title || "")} <span class="meta" style="font-weight:400">${esc(t.cat || "")}</span></h3>
      <div id="tpChips"></div>
      <form id="tpForm" onsubmit="return false" autocomplete="off">
        ${needRoom ? `<fieldset class="tpf"><legend>객실 · 숙박 기간 <span class="sub" style="font-weight:400">자동</span></legend>
          ${roomPick("tpR", M, r0 ? { b: r0.b, no: r0.no } : null)}
          <div id="tpCand"></div>
          ${slots.includes("체크인") || slots.includes("체크아웃") ? `<div class="row2">${slots.includes("체크인") ? `<label class="f">체크인<input type="date" id="tpIn" data-slot="체크인"></label>` : ""}${slots.includes("체크아웃") ? `<label class="f">체크아웃<input type="date" id="tpOut" data-slot="체크아웃"></label>` : ""}</div>` : ""}
          <div id="tpAutoNote" class="tpnote" role="status"></div>
        </fieldset>` : ""}
        ${other.length ? `<fieldset class="tpf"><legend>직접 입력 <span class="sub" style="font-weight:400">저장하지 않음</span></legend>${other.map(k => `<label class="f">${esc(LBL[k] || k)}<input id="tpS_${esc(k)}" data-slot="${esc(k)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${k === "도어락" ? `inputmode="numeric" data-lpignore="true" data-1p-ignore` : ""} maxlength="${k === "도어락" ? 16 : 40}"></label>`).join("")}</fieldset>` : ""}
      </form>
      <h4>미리 보기</h4>
      <div class="tppv" id="tpPv" aria-live="polite"></div>
      <div class="acts"><button type="button" class="btn main" id="tpCopy" disabled>복사</button>${tpEdit() ? `<button type="button" class="btn" data-tpa="edit" data-id="${esc(id)}">고치기</button>` : ""}</div>
      <p class="sub" id="tpWhy" role="status"></p>
      </div>`;
    if (!$("dlg").open) $("dlg").showModal();
    tpPaint(true);
    if (needRoom && r0) tpAuto();
  }
  // 자동 채우기: 고른 객실의 숙박 기간 + 주의 상황(연장 · 룸체인지 · 예약표 지연 · 기간 없음)
  async function tpAuto() {
    const S = st.tp.sheet; if (!S) return;
    let rid = null; try { rid = readRoom("tpR").roomId; } catch (e) { rid = null; }
    S.room = rid; S.okDates = false; S.cand = 0;
    if (!rid) { S.auto = null; if ($("tpIn")) $("tpIn").value = ""; if ($("tpOut")) $("tpOut").value = ""; tpPaint(true); return; }
    const today = OPS.ymd(Date.now()), notes = [];
    let spans = roomSpans(rid), hard = false, moved = false;
    // 룸체인지: 오늘 등록된 룸체인지에 이 객실이 들어 있으면(새 객실이면 기존 객실의 기간을 제안)
    const rc = st.tasks.filter(t => /^룸체인지 /.test(t.title || "") && t.date === today && (t.roomId === rid || t.toRoomId === rid));
    if (rc.length) {
      const x = rc[0]; hard = true;
      if (x.toRoomId === rid && x.roomId) { const from = roomSpans(x.roomId); if (from.length) { spans = from; moved = true; } notes.push(`오늘 룸체인지로 ${tpRoomLabel(x.roomId)}호에서 옮겨 온 객실입니다. 기존 객실의 숙박 기간을 넣었습니다. 날짜를 확인해 주십시오.`); }
      else notes.push(`오늘 룸체인지가 등록된 객실입니다${x.toRoomId ? `(→ ${tpRoomLabel(x.toRoomId)}호)` : ""}. 손님이 옮겼다면 새 객실로 다시 고르고, 날짜를 확인해 주십시오.`);
    }
    const pk = TP.pickStay(spans, today);
    if (moved) { const O = ["cur", "out", "arr", "next"]; pk.cands.sort((a, b) => O.indexOf(a.kind) - O.indexOf(b.kind)); pk.def = pk.cands[0] || null; }   // 옮겨 온 손님 = 기존 객실에 지금 묵는(또는 오늘 나가는) 손님. 기존 객실에 오늘 새로 오는 손님이 아님
    const at = st.master && st.master.src && st.master.src.reservation && st.master.src.reservation.at;
    if (at && Date.now() - at >= 6 * 3600e3) { hard = true; notes.push(`예약표가 ${Math.floor((Date.now() - at) / 3600e3)}시간 전 것입니다(${hm(at)}). 연장·조기 퇴실·객실 이동이 빠졌을 수 있으니 날짜를 확인해 주십시오.`); }
    let ext = false;
    try { const sv = await Store.get(COL.roomSvc, today + "__" + rid); ext = !!(sv && sv.ext); } catch (e) {}
    if (st.tp.sheet !== S || S.room !== rid) return;   // 그사이 다른 객실을 골랐거나 창을 닫음
    if (ext) notes.push("오늘 연장 처리된 객실입니다. 퇴실일은 예약표에 아직 없을 수 있어 비워 두었습니다. 직접 입력해 주십시오.");
    if (!pk.def) notes.push("예약표에 이 객실의 숙박 기간이 없습니다(워크인 등). 날짜를 직접 입력해 주십시오.");
    S.auto = { cands: pk.cands, notes, hard, ext, src: pk.def ? (pk.def.src === "manual" ? "직접 추가 예약" : at ? `예약표 ${hm(at)} 기준` : "예약표 기준") : "" };
    tpSetDates();
  }
  function tpSetDates() {
    const S = st.tp.sheet; if (!S || !S.auto) return;
    const c = S.auto.cands[S.cand] || null;
    if ($("tpIn")) $("tpIn").value = c ? c.start : "";
    if ($("tpOut")) $("tpOut").value = c && !S.auto.ext ? c.co : "";
    tpPaint(true);
  }
  function tpVals() {
    const S = st.tp.sheet, v = { 호텔: OPS.CTX.propertyName || "UH FLAT" }, M = boardM();
    if (S && S.room && M.rooms[S.room]) v.객실 = M.rooms[S.room].no;
    document.querySelectorAll("#tpForm [data-slot]").forEach(i => { v[i.dataset.slot] = i.value; });
    return v;
  }
  function tpPaint(full) {   // full = 객실·후보가 바뀜(안내 칸·후보 칩도 다시 그림). 글자 입력 때는 미리 보기·복사 버튼만
    const S = st.tp.sheet, box = $("tpSheet"); if (!S || !box) return;
    const t = st.tp.list.find(x => x.id === S.id); if (!t) return;
    const bKeys = TP.hasBld(t) ? TP.bldsOf(t) : [], langs = TP.langsOf(t, S.b);
    if (!langs.includes(S.lang) && langs.length) S.lang = langs.includes("ko") ? "ko" : langs[0];
    $("tpChips").innerHTML = (bKeys.length ? `<div class="chips" role="group" aria-label="건물">${TP.BLDS.map(([k, n]) => `<button type="button" data-tpb="${k}" aria-pressed="${S.b === k}" ${bKeys.includes(k) ? "" : "disabled"}>${n}</button>`).join("")}</div>` : "")
      + `<div class="chips" role="group" aria-label="언어">${TP.LANGS.map(([k, n]) => langs.includes(k) ? `<button type="button" data-tpl-lang="${k}" aria-pressed="${S.lang === k}">${n}</button>` : `<button type="button" disabled title="번역 없음">${n} <small>번역 없음</small></button>`).join("")}</div>`;
    const A = S.auto;
    if (full && $("tpCand")) $("tpCand").innerHTML = A && A.cands.length > 1 ? `<div class="chips" role="group" aria-label="숙박 고르기">${A.cands.map((c, i) => `<button type="button" data-tpcand="${i}" aria-pressed="${S.cand === i}">${esc(TP.KIND_NAME[c.kind] || "")} ${esc(c.start.slice(5).replace("-", "/"))}~${esc(c.co.slice(5).replace("-", "/"))}</button>`).join("")}</div>` : "";
    if (full && $("tpAutoNote")) $("tpAutoNote").innerHTML = !S.room ? `<span class="sub">객실을 고르면 숙박 기간이 자동으로 들어갑니다.</span>` : A ? `${A.src ? `<span class="sub">자동: ${esc(A.src)}</span>` : ""}${A.notes.map(n => `<p class="warnt">${esc(n)}</p>`).join("")}${A.hard ? `<label class="tpok"><input type="checkbox" id="tpOk" ${S.okDates ? "checked" : ""}> 날짜 확인함</label>` : ""}` : `<span class="sub">불러오는 중…</span>`;
    const r = TP.fill(TP.bodyOf(t, S.b, S.lang), tpVals(), tpVars(), S.lang);
    $("tpPv").innerHTML = r.parts.map(p => p.miss ? `<mark class="tpm miss">${esc(p.t)}</mark>` : p.slot && ["객실", "체크인", "체크아웃"].includes(p.slot) ? `<mark class="tpm auto">${esc(p.t)}</mark>` : p.slot ? `<mark class="tpm in">${esc(p.t)}</mark>` : p.var ? `<mark class="tpm ${p.unconf ? "unconf" : "var"}">${esc(p.t)}</mark>` : esc(p.t)).join("") || `<span class="sub">이 언어 본문이 없습니다.</span>`;
    const why = r.missSlots.slice();
    if (r.missVars.length) why.push("공통 값 " + r.missVars.join("·") + "(관리 화면에 없음)");
    const needOk = A && A.hard && !S.okDates && r.parts.some(p => p.slot === "체크인" || p.slot === "체크아웃");
    if (needOk) why.push("\"날짜 확인함\"");
    const blank = !r.text.trim();
    $("tpCopy").disabled = blank || why.length > 0;
    $("tpWhy").innerHTML = blank ? "" : why.length ? `<span class="warnt">${esc(uniqJoin(why))}을(를) 채워 주십시오. 다 채우면 복사할 수 있습니다.</span>` : r.unconfVars.length ? `<span class="warnt">확인 필요 공통 값: ${esc(r.unconfVars.join(", "))} — 내용이 맞는지 보고 보내 주십시오.</span>` : "";
  }
  const uniqJoin = a => Array.from(new Set(a)).join(", ");
  async function tpCopy() {
    const S = st.tp.sheet; if (!S || $("tpCopy").disabled) return;
    const t = st.tp.list.find(x => x.id === S.id); if (!t) return;
    const r = TP.fill(TP.bodyOf(t, S.b, S.lang), tpVals(), tpVars(), S.lang);
    if (r.missSlots.length || r.missVars.length || /\{[^{}\n]{1,12}\}/.test(r.text)) { tpPaint(); return; }
    if (await copyText(r.text)) toast("복사됨 — 붙여 넣은 뒤 호수·날짜를 한 번 더 확인해 주십시오");
    else flash("복사하지 못했습니다. 미리 보기 글자를 길게 눌러 복사해 주십시오.");
  }
  // 창을 닫으면 입력값을 지운다(화면에서도 없앰)
  // (닫힘 알림은 늦게 온다: 그사이 다시 열었으면 지우지 않음)
  $("dlg").addEventListener("close", () => { if (st.work && $("dlg").open) return; workKeep(); st.lnCnt = null; st.lgD = null; });   // [web] 2026-12-12 청소 기록 창이 닫힌 뒤 바로 다시 열렸으면(청소 완료 → 인스펙 단계) 늦게 온 닫힘 신호로 지우지 않는다   // [web] 2026-12-09 린넨 세기 창을 닫으면(×) 센 값은 버린다 — 청소 끝 · 완료도 저장되지 않음
  $("dlg").addEventListener("close", () => { if (!$("dlg").open) st.inspOv = null; if (st.insp && !$("dlg").open) { st.insp = null; phClear("ip"); soon(); } });   // [web] 2026-12-09 인스펙 창: 닫아도 누른 답은 이 기기에 남는다("이어 하기")
  $("dlg").addEventListener("close", () => { if ($("dlg").open) return; if (st.tp.sheet || $("tpSheet") || $("tpEditF") || $("tpVarF") || $("tpImpF")) { st.tp.sheet = null; st.tp.nz = null; st.tp.imp = null; $("dlgBody").innerHTML = ""; } });
  document.addEventListener("input", e => {
    if (e.target.id === "tpq") { st.tp.q = e.target.value; render(); return; }
    if (e.target.id === "tpOk" && st.tp.sheet) { st.tp.sheet.okDates = e.target.checked; tpPaint(); return; }
    if (e.target.closest && e.target.closest("#tpForm")) { if (e.target.id === "tpRNo") { clearTimeout(st.tp.rt); st.tp.rt = setTimeout(tpAuto, 250); } tpPaint(); }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "tpRB") { tpAuto(); return; }
    if (e.target.id === "tpOk" && st.tp.sheet) { st.tp.sheet.okDates = e.target.checked; tpPaint(); return; }
    if (e.target.closest && e.target.closest("#tpForm")) tpPaint();
  });
  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest("[data-tp],[data-tpcat],[data-tpb],[data-tpl-lang],[data-tpcand],[data-tpa],#tpCopy,#roomTpl"); if (!el) return;
    const S = st.tp.sheet;
    if (el.id === "roomTpl") { st.tp.room = st.openRoomId; st.openRoomId = null; $("dlg").close(); st.tab = "tpl"; st.tp.q = ""; st.tp.cat = ""; render(); return; }
    if (el.id === "tpCopy") { tpCopy(); return; }
    if (el.dataset.tp != null) { tpOpen(el.dataset.tp); return; }
    if (el.dataset.tpcat != null) { st.tp.cat = el.dataset.tpcat; render(); return; }
    if (el.dataset.tpb && S) { S.b = el.dataset.tpb; tpPaint(); return; }
    if (el.dataset.tplLang && S) { S.lang = el.dataset.tplLang; tpPaint(); return; }
    if (el.dataset.tpcand != null && S) { S.cand = +el.dataset.tpcand; S.okDates = false; tpSetDates(); return; }
    const a = el.dataset.tpa; if (!a) return;
    if (a === "unroom") { st.tp.room = null; render(); return; }
    if (a === "new") { tpEditForm(null); return; }
    if (a === "edit") { tpEditForm(el.dataset.id); return; }
    if (a === "vars") { tpVarForm(); return; }
    if (a === "import") { tpImpForm(); return; }
    if (a === "move") { tpMoveOld(); return; }
    tpEditAct(a, el);
  });
  // ----- 고치기(프론트 부서장 + SYSTEM OWNER): 템플릿 1개 = 문서 1개, 내가 본 값이 그대로일 때만 저장(mergeIf) -----
  const tpNewId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const tpWho = () => { const a = actor(), A = OPS.Auth; return { by: (A && A.kind === "personal" && A.name) || a.name || OPS.deptName(st.role), uid: (A && A.uid) || a.uid || "" }; };   // 개인 계정이면 그 사람 이름
  function tpDraftRead() {
    const d = st.tp.draft; if (!d || !$("tpEditF")) return d;
    d.title = $("teTitle").value; d.cat = $("teCat").value; d.tags = $("teTags").value; d.pin = $("tePin").value; d.hidden = $("teHide").checked; d.reviewed = $("teRev").checked;
    const body = {}; document.querySelectorAll("#tpEditF [data-teb]").forEach(x => { (body[x.dataset.teb] = body[x.dataset.teb] || {})[x.dataset.tel] = x.value; }); d.body = body;
    return d;
  }
  function tpEditForm(id, keep) {
    if (!tpEdit()) { flash("템플릿은 프론트 부서장과 SYSTEM OWNER만 고칠 수 있습니다."); return; }
    const t = id ? st.tp.list.find(x => x.id === id) : null; if (id && !t) return;
    st.tp.sheet = null; st.openId = null; st.openRoomId = null;
    if (!keep) st.tp.draft = t ? { id, at: t.at == null ? null : t.at, title: t.title, cat: t.cat, tags: (t.tags || []).join(", "), pin: t.pin || "", hidden: !!t.hidden, reviewed: !!t.reviewed, body: JSON.parse(JSON.stringify(t.body || {})), split: TP.hasBld(t), warnOk: false }
      : { id: null, at: null, title: "", cat: st.tp.cat || TP.CATS[2], tags: "", pin: "", hidden: false, reviewed: true, body: {}, split: false, warnOk: false };
    const d = st.tp.draft, bs = d.split ? TP.BLDS : [["all", "공통"]];
    const ta = (b, l) => { const B = d.body || {}, src = d.split ? (B[b] || (b === "main" ? B.all : null) || {}) : (B.all || B.main || {}); return src[l] || ""; };
    const hist = (t && t.edits) || [];
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>
      <h3>${t ? "템플릿 고치기" : "새 템플릿"}</h3>
      <form id="tpEditF" class="new" onsubmit="return false">
        <label class="f">제목(상황이 드러나게)<input id="teTitle" maxlength="60" value="${esc(d.title)}" placeholder="예: 체크인 전날 안내(1차)"></label>
        <div class="row2"><label class="f">분류<select id="teCat">${TP.CATS.map(c => `<option ${c === d.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
          <label class="f">자주 쓰는 순서(1~10)<select id="tePin"><option value="">고정 안 함</option>${Array.from({ length: TP.PIN_MAX }, (_, i) => `<option value="${i + 1}" ${+d.pin === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label></div>
        <label class="f">찾기 낱말(쉼표로)<input id="teTags" maxlength="200" value="${esc(d.tags)}" placeholder="예: 와이파이, wifi"></label>
        <label class="tpok"><input type="checkbox" id="teSplit" ${d.split ? "checked" : ""}> 본관·신관 본문이 다름</label>
        <p class="sub">빈칸: ${TP.AUTO.filter(k => k !== "호텔").map(k => `{${k}}`).join(" ")}(자동) · ${TP.MANUAL.map(k => `{${k}}`).join(" ")}(직접 입력, 저장 안 함) · 공통 값: {{이름}}${(st.tp.vars || []).length ? " — " + st.tp.vars.slice(0, 8).map(v => "{{" + esc(v.key) + "}}").join(" ") : ""}. 손님 이름·도어락 번호·계좌는 본문에 직접 적지 마십시오.</p>
        ${bs.map(([b, bn]) => `<fieldset class="tpf"><legend>${esc(bn)}</legend>${TP.LANGS.map(([l, ln]) => `<label class="f">${ln}<textarea data-teb="${b}" data-tel="${l}" rows="${l === "ko" ? 5 : 3}" maxlength="3000" placeholder="${l === "ko" ? "" : "없으면 비워 둠(번역 없음으로 표시)"}">${esc(ta(b, l))}</textarea></label>`).join("")}</fieldset>`).join("")}
        <div class="row2"><label class="tpok"><input type="checkbox" id="teHide" ${d.hidden ? "checked" : ""}> 내림(직원에게 안 보임)</label><label class="tpok"><input type="checkbox" id="teRev" ${d.reviewed ? "checked" : ""}> 검토됨</label></div>
        <div id="teWarn"></div>
        <div class="acts"><button type="button" class="btn main" data-tpa="esave">저장</button>${t && tpDel() ? `<button type="button" class="btn" data-tpa="edel">지우기</button>` : ""}</div>
        <div class="msg" id="teMsg"></div>
      </form>
      ${hist.length ? `<h4>고친 이력 <span class="sub" style="font-weight:400">최근 ${hist.length}건 · 되돌리기는 칸에 넣기만(저장해야 바뀜)</span></h4><ol class="tl">${hist.map((h, i) => `<li>${esc(h.title || "")} <span class="w" style="display:inline">${h.at ? esc(hm(h.at)) : ""} ${esc(h.by || "")}</span> <button type="button" class="lnk" data-tpa="ehist" data-i="${i}">이 내용으로 되돌리기</button></li>`).join("")}</ol>` : ""}`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  async function tpSave() {
    const d = tpDraftRead(), t0 = d.id ? st.tp.list.find(x => x.id === d.id) : null, msg = s => { if ($("teMsg")) $("teMsg").textContent = s; };
    const raw = { title: d.title, cat: d.cat, tags: d.tags, pin: d.pin, hidden: d.hidden, reviewed: d.reviewed, body: d.split ? { main: d.body.main || {}, annex: d.body.annex || {} } : { all: d.body.all || {} } };
    const doc = TP.cleanTpl(raw);
    if (!doc.title) { msg("제목을 적어 주십시오."); return; }
    if (!Object.keys(doc.body).length) { msg("본문을 한 언어 이상 적어 주십시오."); return; }
    if (doc.pin && TP.pinned(st.tp.list.filter(x => x.id !== d.id)).length >= TP.PIN_MAX && !(t0 && t0.pin)) { msg(`자주 쓰는 템플릿은 ${TP.PIN_MAX}개까지입니다. 다른 템플릿의 고정을 먼저 빼 주십시오.`); return; }
    const W = TP.lint(doc).concat(OPS.mask ? [].concat(...Object.values(doc.body).map(g => Object.values(g))).filter(s => OPS.mask(s) !== s).map(() => "카드번호·비밀번호처럼 보이는 글이 있음") : []);
    if (W.length && !d.warnOk) { d.warnOk = true; $("teWarn").innerHTML = `<div class="tpnote"><p class="warnt">확인할 것 ${W.length}건 — 실제 손님 값이 남아 있지 않은지 보고, 맞으면 저장을 한 번 더 누르십시오.</p><ul>${Array.from(new Set(W)).map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>`; return; }
    const who = tpWho(), now = Date.now();
    try {
      if (!t0) {
        const id = tpNewId("t"), data = Object.assign(doc, { edits: [], by: who.by, uid: who.uid, at: now, createdAt: now });
        if (Store.addOnce) await Store.addOnce(TP.COL.tpl, id, data); else await Store.set(TP.COL.tpl, id, data);
      } else {
        const patch = Object.assign(doc, { edits: TP.addHist(t0.edits, { at: t0.at || 0, by: t0.by || "", title: t0.title || "", cat: t0.cat || "", body: t0.body || {} }), by: who.by, uid: who.uid, at: now });
        const ok = Store.mergeIf ? await Store.mergeIf(TP.COL.tpl, d.id, patch, { at: d.at }) : (await Store.update(TP.COL.tpl, d.id, patch), true);
        if (!ok) { msg("다른 사람이 먼저 고쳤습니다. 창을 닫고 다시 열어 그 내용을 보고 고쳐 주십시오(내 글은 아직 칸에 남아 있습니다)."); return; }
      }
      st.tp.draft = null; $("dlg").close(); toast("템플릿 저장됨"); render();
    } catch (err) { msg("저장하지 못했습니다: " + eWhy(err)); }
  }
  // ----- 공통 값(운영시간·연락처·주소·링크 등): 한 곳에서 고치면 모든 템플릿에 반영 -----
  function tpVarForm(editKey) {
    if (!tpEdit()) return;
    st.tp.sheet = null; st.openId = null; st.openRoomId = null;
    const vars = (st.tp.vars || []).slice().sort((a, b) => String(a.key).localeCompare(String(b.key), "ko"));
    const uses = k => st.tp.list.filter(t => TP.varsIn(tpAllText(t)).includes(k)).length;
    const v = editKey === "" ? { key: "", label: "", value: "", confirmed: false } : vars.find(x => x.key === editKey);
    const multi = v && v.value && typeof v.value === "object";
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>공통 값</h3>
      <p class="sub">템플릿 본문에 {{이름}}으로 넣으면 여기 값이 들어갑니다. 한 곳에서 고치면 모든 템플릿에 바로 반영됩니다. "확인 필요"인 값은 직원 화면에 노란 표시가 붙습니다.</p>
      ${v ? `<form id="tpVarF" class="new" onsubmit="return false" data-key="${esc(v.key)}" data-at="${v.at == null ? "" : esc(v.at)}">
        <label class="f">이름(본문의 {{ }} 안)<input id="tvKey" maxlength="30" value="${esc(v.key)}" ${editKey ? "readonly" : ""} placeholder="예: 신관 프런트 운영시간"></label>
        <label class="tpok"><input type="checkbox" id="tvMulti" ${multi ? "checked" : ""}> 언어마다 다름</label>
        <div id="tvVals">${tpVarInputs(v, multi)}</div>
        <label class="tpok"><input type="checkbox" id="tvOk" ${v.confirmed ? "checked" : ""}> 확인됨(맞는 값임을 확인)</label>
        <div class="acts"><button type="button" class="btn main" data-tpa="vsave">저장</button>${editKey && tpDel() ? `<button type="button" class="btn" data-tpa="vdel">지우기</button>` : ""}<button type="button" class="btn" data-tpa="vlist">목록</button></div>
        <div class="msg" id="tvMsg"></div></form>`
      : `<div class="acts"><button type="button" class="btn main" data-tpa="vnew">새 공통 값</button></div>
        ${vars.length ? `<div class="tpl-list">${vars.map(x => `<button type="button" class="tpi" data-tpa="vedit" data-key="${esc(x.key)}"><b>{{${esc(x.key)}}}</b><small>${esc(TP.varVal(x, "ko")).slice(0, 60) || "(비어 있음)"} · ${x.confirmed ? "확인됨" : `<i class="tpb">확인 필요</i>`} · 템플릿 ${uses(x.key)}개</small></button>`).join("")}</div>` : `<p class="sub">아직 공통 값이 없습니다.</p>`}`}`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  const tpVarInputs = (v, multi) => multi ? TP.LANGS.map(([l, n]) => `<label class="f">${n}<input data-tvl="${l}" maxlength="500" value="${esc((v.value && typeof v.value === "object" ? v.value[l] : l === "ko" ? v.value : "") || "")}"></label>`).join("")
    : `<label class="f">값<input data-tvl="" maxlength="500" value="${esc(typeof v.value === "object" ? (v.value || {}).ko || "" : v.value || "")}"></label>`;
  async function tpVarSave() {
    const f = $("tpVarF"), msg = s => { $("tvMsg").textContent = s; }, edit = !!f.dataset.key;
    const multi = $("tvMulti").checked, value = multi ? [...f.querySelectorAll("[data-tvl]")].reduce((o, i) => (o[i.dataset.tvl] = i.value, o), {}) : (f.querySelector("[data-tvl]") || {}).value || "";
    const doc = TP.cleanVar({ key: $("tvKey").value, value, confirmed: $("tvOk").checked });
    if (!doc.key || /[{}]/.test(doc.key)) { msg("이름을 적어 주십시오({ } 없이)."); return; }
    if (!edit && (st.tp.vars || []).some(x => x.key === doc.key)) { msg("같은 이름이 이미 있습니다."); return; }
    const old = edit ? (st.tp.vars || []).find(x => x.key === doc.key) : null, who = tpWho(), now = Date.now();
    try {
      if (!old) { if (!(Store.addOnce ? await Store.addOnce(TP.COL.tplVar, "v_" + doc.key, Object.assign(doc, { edits: [], by: who.by, uid: who.uid, at: now })) : (await Store.set(TP.COL.tplVar, "v_" + doc.key, Object.assign(doc, { edits: [], by: who.by, uid: who.uid, at: now })), true))) { msg("같은 이름이 이미 있습니다."); return; } }
      else {
        const patch = Object.assign(doc, { edits: TP.addHist(old.edits, { at: old.at || 0, by: old.by || "", value: old.value, confirmed: !!old.confirmed }), by: who.by, uid: who.uid, at: now });
        if (!(await Store.mergeIf(TP.COL.tplVar, old.id, patch, { at: old.at == null ? null : old.at }))) { msg("다른 사람이 먼저 고쳤습니다. 목록으로 돌아가 다시 열어 주십시오."); return; }
      }
      toast("공통 값 저장됨"); tpVarForm();
    } catch (err) { msg("저장하지 못했습니다: " + eWhy(err)); }
  }
  // ----- 가져오기(SYSTEM OWNER 전용): 노션 내보내기 zip(2026-12-09 대표 결정 114 = 가) 또는 노션에서 바꾼 결과 파일(JSON) 1개 → 미리 보기 → 넣기. 같은 것을 두 번 넣어도 중복 안 됨 -----
  //   zip은 이 기기 안에서만 푼다(원문은 서버·저장소로 가지 않음). 저장되는 것은 고른 템플릿 문서뿐(검토 전). 설계: docs/템플릿-노션zip-가져오기.md
  function tpImpForm() {
    if (!tpDel()) return;
    st.tp.sheet = null; st.tp.imp = null; st.tp.nz = null;
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>템플릿 가져오기</h3>
      <form id="tpImpF" onsubmit="return false"><p class="sub">노션에서 내보낸 <b>.md 파일</b>(템플릿 페이지 내보내기) 또는 <b>zip</b>(형식 "Markdown & CSV", 하위 페이지 포함)을 그대로 고르면 됩니다. 이 기기 안에서만 읽고, 고른 페이지만 템플릿으로 넣습니다. 바꾼 결과 파일(JSON: { "tpl": [...], "tplVar": [...] })도 됩니다. 넣은 템플릿은 "검토 전"으로 표시되고, 프론트 부서장이 보고 "검토됨"으로 바꿉니다. 원문·파일은 저장소에 올리지 마십시오. 큰 zip은 PC에서 권장.</p>
      <label class="f">파일<input type="file" id="tpImpFile" accept=".zip,.md,.json,application/zip,application/x-zip-compressed,text/markdown,application/json"></label><div id="tpImpOut"></div></form>`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  // 노션 zip: JSZip(예약표 읽기와 같은 도구, OPS.Rooms.need)으로 .md · .csv만 읽음. 사진 등 다른 파일은 읽지 않고 개수만
  async function tpNzRead(file) {
    const msg = h => { if ($("tpImpOut")) $("tpImpOut").innerHTML = h; };
    msg(`<p class="sub">zip을 이 기기 안에서 푸는 중…</p>`);
    if (file.size > 300 * 1048576) { msg(`<p class="warnt">zip이 너무 큽니다(${Math.round(file.size / 1048576)}MB). 노션에서 템플릿 페이지만 골라 다시 내보내 주십시오.</p>`); return; }
    try { await OPS.Rooms.need("jszip"); } catch (e) { msg(`<p class="warnt">zip 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주십시오.</p>`); return; }
    const Z = window.JSZip, dec = b => new TextDecoder("utf-8").decode(b instanceof Uint8Array ? b : new Uint8Array(b));   // 파일 이름은 UTF-8(한글 이름)
    const files = []; let other = 0;
    const walk = async (zip, depth) => {
      for (const f of Object.values(zip.files)) {
        if (f.dir || /(^|\/)__MACOSX\//.test(f.name)) continue;
        if (/\.zip$/i.test(f.name) && depth < 2) { await walk(await Z.loadAsync(await f.async("uint8array"), { decodeFileName: dec }), depth + 1); continue; }   // 노션은 큰 내보내기를 zip 안 zip으로 줌
        if (/\.(md|csv)$/i.test(f.name) && files.length < 3000) files.push({ path: f.name, text: (await f.async("string")).slice(0, 200000) });
        else other++;
      }
    };
    try { await walk(await Z.loadAsync(await file.arrayBuffer(), { decodeFileName: dec }), 0); }
    catch (e) { msg(`<p class="warnt">zip을 열지 못했습니다. 노션 내보내기(Markdown & CSV) zip인지 확인해 주십시오.</p>`); return; }
    if (!$("tpImpF")) return;   // 그 사이 창을 닫음
    if (!files.length) { msg(`<p class="warnt">zip 안에 노션 페이지(.md · .csv)가 없습니다. 내보내기 형식을 "Markdown & CSV"로 골라 주십시오.</p>`); return; }
    const r = TP.fromNotion(files, st.tp.list.map(t => t.id));
    st.tp.imp = null; st.tp.nz = Object.assign(r, { other, ack: false }); tpNzPaint();
  }
  // [2026-12-19 Ops 10기 전달] 노션 .md 한 파일: zip과 같은 계산(TP.fromNotion)에 파일 하나로 넘긴다. 이 기기 안에서만 읽음
  function tpMdRead(file) {
    const msg = h => { if ($("tpImpOut")) $("tpImpOut").innerHTML = h; };
    if (file.size > 5 * 1048576) { msg(`<p class="warnt">파일이 너무 큽니다(${Math.round(file.size / 1048576)}MB). 템플릿 페이지만 내보내 주십시오.</p>`); return; }
    const rd = new FileReader();
    rd.onload = () => {
      if (!$("tpImpF")) return;
      const r = TP.fromNotion([{ path: file.name || "templates.md", text: String(rd.result || "") }], st.tp.list.map(t => t.id));
      if (!r.items.length) { msg(`<p class="warnt">템플릿을 찾지 못했습니다. 노션 템플릿 페이지를 Markdown으로 내보낸 .md 파일인지 확인해 주십시오.</p>`); return; }
      st.tp.imp = null; st.tp.nz = Object.assign(r, { other: 0, ack: false }); tpNzPaint();
    };
    rd.readAsText(file);
  }
  const nzLang = x => (x.blds && x.blds.length ? "본관·신관 " : "") + x.langs.map(l => (TP.LANGS.find(z => z[0] === l) || [, l])[1]).join("·");
  function tpNzPaint() {
    const N = st.tp.nz, out = $("tpImpOut"); if (!N || !out) return;
    const box = out.querySelector(".nzl"), top = box ? box.scrollTop : 0;
    const L = N.items, sel = L.filter(x => x.on && !x.exists), fl = sel.filter(x => x.flags.length), nf = fl.reduce((a, x) => a + x.flags.length, 0);
    const row = (x, i) => `<div class="nzr${x.on && !x.exists ? "" : " off"}"><label class="nzh"><input type="checkbox" data-nzon="${i}" ${x.on && !x.exists ? "checked" : ""} ${x.exists ? "disabled" : ""}><b>${esc(x.title)}</b></label>
      <div class="nzm"><select data-nzcat="${i}" aria-label="분류" ${x.exists ? "disabled" : ""}>${TP.CATS.map(c => `<option${c === x.cat ? " selected" : ""}>${esc(c)}</option>`).join("")}</select><small>${x.chars.toLocaleString()}자 · ${esc(nzLang(x) || "-")}${x.split ? "(언어 구분 있음)" : ""}${x.catHow === "기본" ? " · 분류 추측 못 함" : ""}${x.path ? " · " + esc(x.path) : ""}</small>${x.exists ? ` <i class="tpb off">이미 있음(건너뜀)</i>` : ""}</div>
      ${x.flags.length || x.masked || x.long || x.pre || x.bldAuto ? `<div class="nzf">${x.bldAuto ? `<i class="tpb">확인 필요: 본관 · 신관 자동 판정(같은 제목 첫째 = 본관 · 둘째 = 신관)</i>` : ""}${x.flags.map((f, k) => `<span class="nzb"><i class="tpb">확인 필요: ${esc(f.label)}</i> <code>${esc(f.m)}</code> <button type="button" class="btn sm" data-tpa="nzrep" data-i="${i}" data-k="${k}">${esc(f.rep)}로 바꾸기</button></span>`).join("")}${x.masked ? `<i class="tpb">카드번호·비밀번호 형태는 [가림]으로 바꿈</i>` : ""}${x.long ? `<i class="tpb">3000자 넘음 — 뒤는 잘림(매뉴얼일 수 있음)</i>` : ""}${x.pre ? `<i class="tpb">언어 제목 앞 글을 첫 언어에 붙임</i>` : ""}</div>` : ""}</div>`;
    out.innerHTML = `<p><b>노션 페이지 ${L.length}개</b> · 넣을 것 <b id="nzSel">${sel.length}</b>개 · 이미 있음 ${L.filter(x => x.exists).length}개(건너뜀)${N.skipped.length ? ` · 하위 페이지 목록뿐인 페이지 ${N.skipped.length}개 뺌` : ""}${N.other ? ` · 사진 등 다른 파일 ${N.other}개 읽지 않음` : ""}</p>
      <p class="sub">${nf ? `<b class="warnt">확인 필요 ${nf}건</b>(템플릿 ${fl.length}개) — 전화번호·이메일·계좌·이름처럼 보이는 글입니다. 손님·직원 개인 값이면 [바꾸기]로 자리표시를 넣거나 그 페이지를 빼 주십시오. ` : "확인 필요 없음. "}분류는 노션 표의 분류 칸 → 제목 낱말 순으로 추측했습니다. 틀리면 바꿔 주십시오.</p>
      <div class="nzl">${L.map(row).join("")}</div>
      ${nf ? `<label class="chk nzack"><input type="checkbox" id="nzAck" ${N.ack ? "checked" : ""}> 확인 필요 ${nf}건을 보았습니다. 넣은 뒤 "검토 전" 상태에서 고치겠습니다.</label>` : ""}
      <div class="acts"><button type="button" class="btn main" data-tpa="nzput" ${sel.length && (!nf || N.ack) ? "" : "disabled"}>넣기 (${sel.length}개)</button></div><div class="msg" id="tpImpMsg"></div>`;
    const nb = out.querySelector(".nzl"); if (nb) nb.scrollTop = top;
  }
  async function tpNzPut() {
    const N = st.tp.nz; if (!N || !tpDel()) return;
    const sel = N.items.filter(x => x.on && !x.exists), nf = sel.reduce((a, x) => a + x.flags.length, 0);
    if (!sel.length || (nf && !N.ack)) return;
    const who = tpWho(), now = Date.now(); let nt = 0, sk = 0;
    try {
      for (const x of sel) {
        const d = TP.cleanTpl({ title: x.title, cat: x.cat, body: x.body });
        if (!d.title || !Object.keys(d.body).length) { sk++; continue; }
        if (await Store.addOnce(TP.COL.tpl, x.id, Object.assign(d, { reviewed: false, src: "notion-zip", edits: [], by: who.by, uid: who.uid, at: now, createdAt: now }))) nt++; else sk++;
      }
      st.tp.nz = null; $("tpImpOut").innerHTML = `<p class="okline">넣었습니다: 템플릿 ${nt}개 (이미 있던 것 ${sk}개 건너뜀) · 모두 "검토 전"${nf ? ` · 확인 필요가 남은 템플릿 ${sel.filter(x => x.flags.length).length}개는 목록에서 열어 고쳐 주십시오` : ""}</p>`; render();
    } catch (err) { $("tpImpMsg").textContent = `중간에 멈췄습니다(템플릿 ${nt}개까지 넣음): ${eWhy(err)}. 다시 넣으면 넣은 것은 건너뜁니다.`; }
  }
  function tpImpRead(file) {
    if (/\.zip$/i.test(file.name || "") || /zip/.test(file.type || "")) { tpNzRead(file); return; }
    if (/\.(md|markdown)$/i.test(file.name || "") || /markdown/.test(file.type || "")) { tpMdRead(file); return; }   // [2026-12-19] 노션 템플릿 페이지 .md 한 파일
    st.tp.nz = null;
    const rd = new FileReader();
    rd.onload = () => {
      let J; try { J = JSON.parse(rd.result); } catch (e) { $("tpImpOut").innerHTML = `<p class="warnt">JSON 파일이 아닙니다.</p>`; return; }
      const T = (Array.isArray(J.tpl) ? J.tpl : []).map((x, i) => { const d = TP.cleanTpl(x); return { id: "n_" + String(x.id || d.title || i).replace(/[^\w가-힣-]/g, "").slice(0, 40), d, warn: TP.lint(d) }; }).filter(x => x.d.title && Object.keys(x.d.body).length);
      const V = (Array.isArray(J.tplVar) ? J.tplVar : []).map(x => TP.cleanVar(x)).filter(v => v.key && !/[{}]/.test(v.key));
      st.tp.imp = { T, V };
      const cnt = {}; T.forEach(x => Object.entries(x.d.body).forEach(([b, g]) => Object.keys(g).forEach(l => { const k = (b === "all" ? "" : b === "main" ? "본관 " : "신관 ") + (TP.LANGS.find(z => z[0] === l) || [, l])[1]; cnt[k] = (cnt[k] || 0) + 1; })));
      const W = T.filter(x => x.warn.length);
      $("tpImpOut").innerHTML = `<p><b>템플릿 ${T.length}개</b> (${Object.entries(cnt).map(([k, n]) => esc(k) + " " + n).join(" · ") || "-"}) · <b>공통 값 ${V.length}개</b> (확인 필요 ${V.filter(v => !v.confirmed).length}) · 이미 있는 것 ${T.filter(x => st.tp.list.some(t => t.id === x.id)).length}개는 건너뜀</p>
        ${W.length ? `<div class="tpnote"><p class="warnt">경고 ${W.reduce((a, x) => a + x.warn.length, 0)}건 — 넣은 뒤 하나씩 확인해 주십시오.</p><ul>${W.slice(0, 30).map(x => `<li><b>${esc(x.d.title)}</b>: ${esc(x.warn.join(" / "))}</li>`).join("")}</ul></div>` : `<p class="sub">경고 없음</p>`}
        <div class="acts"><button type="button" class="btn main" data-tpa="iput" ${T.length || V.length ? "" : "disabled"}>넣기</button></div><div class="msg" id="tpImpMsg"></div>`;
    };
    rd.readAsText(file);
  }
  async function tpImpPut() {
    const I = st.tp.imp; if (!I || !tpDel()) return;
    const who = tpWho(), now = Date.now(); let nt = 0, nv = 0;
    try {
      for (const v of I.V) if (await Store.addOnce(TP.COL.tplVar, "v_" + v.key, Object.assign({}, v, { edits: [], by: who.by, uid: who.uid, at: now }))) nv++;
      for (const x of I.T) if (await Store.addOnce(TP.COL.tpl, x.id, Object.assign({}, x.d, { reviewed: false, src: "import", edits: [], by: who.by, uid: who.uid, at: now, createdAt: now }))) nt++;
      st.tp.imp = null; $("tpImpOut").innerHTML = `<p class="okline">넣었습니다: 템플릿 ${nt}개 · 공통 값 ${nv}개 (이미 있던 것은 건너뜀)</p>`; render();
    } catch (err) { $("tpImpMsg").textContent = `중간에 멈췄습니다(템플릿 ${nt}개 · 공통 값 ${nv}개까지 넣음): ${err.message || err}. 다시 넣으면 넣은 것은 건너뜁니다.`; }
  }
  // ----- 기존 "룸체인지 · 안내 템플릿" 문구를 새 템플릿(문의 답변)으로 옮김. 기존 카드는 확인 뒤 정리(설계 2-9) -----
  async function tpMoveOld() {
    if (!tpEdit()) return;
    const L = tplList(), who = tpWho(), now = Date.now(); let n = 0;
    if (!confirm(`처리 대기 "프론트 도구"의 안내 문구 ${L.length}개를 새 템플릿(분류: 문의 답변)으로 옮길까요? 기존 문구는 그대로 두고, 확인이 끝나면 정리합니다.`)) return;
    try {
      for (let i = 0; i < L.length; i++) {
        const x = L[i], lang = /[가-힣]/.test(x.x) ? "ko" : "en";
        const d = TP.cleanTpl({ title: x.t, cat: "문의 답변", body: { all: { [lang]: x.x } }, reviewed: false });
        if (await Store.addOnce(TP.COL.tpl, "o_" + i, Object.assign(d, { src: "settings.tpl", edits: [], by: who.by, uid: who.uid, at: now, createdAt: now }))) n++;
      }
      toast(`안내 문구 ${n}개를 옮겼습니다(검토 전)`); render();
    } catch (err) { flash("옮기지 못했습니다: " + eWhy(err)); }
  }
  async function tpEditAct(a, el) {
    if (a === "esave") { tpSave(); return; }
    if (a === "ehist") { const d = tpDraftRead(), t = st.tp.list.find(x => x.id === d.id), h = t && (t.edits || [])[+el.dataset.i]; if (!h) return; d.title = h.title || d.title; d.cat = h.cat || d.cat; d.body = JSON.parse(JSON.stringify(h.body || {})); d.split = TP.hasBld(h); d.warnOk = false; tpEditForm(d.id, true); return; }
    if (a === "edel") { const d = st.tp.draft; if (!d || !d.id || !tpDel() || !confirm("이 템플릿을 지울까요? 되돌릴 수 없습니다. 안 쓰게 하려면 \"내림\"을 권합니다.")) return; try { await Store.remove(TP.COL.tpl, d.id); st.tp.draft = null; $("dlg").close(); toast("지웠습니다"); render(); } catch (err) { flash("지우지 못했습니다: " + eWhy(err)); } return; }
    if (a === "vnew") { tpVarForm(""); return; }
    if (a === "vedit") { tpVarForm(el.dataset.key); return; }
    if (a === "vlist") { tpVarForm(); return; }
    if (a === "vsave") { tpVarSave(); return; }
    if (a === "vdel") { const k = $("tpVarF").dataset.key, v = (st.tp.vars || []).find(x => x.key === k); if (!v || !tpDel() || !confirm(`공통 값 {{${k}}}을 지울까요? 쓰고 있는 템플릿에서는 빈칸으로 남아 복사가 막힙니다.`)) return; try { await Store.remove(TP.COL.tplVar, v.id); tpVarForm(); } catch (err) { flash(err.message || String(err)); } return; }
    if (a === "iput") { tpImpPut(); return; }
    if (a === "nzput") { tpNzPut(); return; }
    if (a === "nzrep") { const N = st.tp.nz, x = N && N.items[+el.dataset.i], f = x && x.flags[+el.dataset.k]; if (!f) return; x.body = TP.replaceIn(x.body, f.m, f.rep); const t = Object.values(x.body.all || {}).join("\n"); x.flags = TP.scanPrivate(t); x.chars = [...t].length; tpNzPaint(); return; }
  }
  document.addEventListener("change", e => {
    if (e.target.id === "teSplit" && st.tp.draft) { const d = tpDraftRead(); d.split = e.target.checked; if (d.split && d.body.all) { d.body.main = d.body.all; } else if (!d.split && (d.body.main || d.body.annex)) { d.body.all = d.body.main || d.body.annex; } d.warnOk = false; tpEditForm(d.id, true); return; }
    if (e.target.id === "tvMulti") { const f = $("tpVarF"), cur = [...f.querySelectorAll("[data-tvl]")].reduce((o, i) => (o[i.dataset.tvl || "ko"] = i.value, o), {}); $("tvVals").innerHTML = tpVarInputs({ value: e.target.checked ? cur : cur.ko || "" }, e.target.checked); return; }
    if (e.target.id === "tpImpFile" && e.target.files.length) { tpImpRead(e.target.files[0]); e.target.value = ""; return; }
    if (st.tp.nz && e.target.dataset && e.target.dataset.nzon != null) { const x = st.tp.nz.items[+e.target.dataset.nzon]; if (x) x.on = e.target.checked; tpNzPaint(); return; }
    if (st.tp.nz && e.target.dataset && e.target.dataset.nzcat != null) { const x = st.tp.nz.items[+e.target.dataset.nzcat]; if (x) x.cat = e.target.value; return; }
    if (st.tp.nz && e.target.id === "nzAck") { st.tp.nz.ack = e.target.checked; tpNzPaint(); return; }
  });
  document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#tpEditF") && st.tp.draft) st.tp.draft.warnOk = false; });
  function mgrTable() {
    const open = st.tasks.filter(t => Core.isOpen(t));
    const depts = OPS.DEPTS.filter(d => d.id !== "MG");
    const cnt = (d, fn) => open.filter(t => t.toDept === d && fn(t)).length;
    const rows = depts.map(d => `<tr><td>${esc(d.name)}</td>
      <td class="num">${cnt(d.id, t => OPS.GROUP[t.status] === "대기")}</td>
      <td class="num">${cnt(d.id, t => OPS.GROUP[t.status] === "진행")}</td>
      <td class="num">${cnt(d.id, t => t.status === "보류")}</td>
      <td class="num">${cnt(d.id, t => t.priority === "긴급")}</td>
      <td class="num">${cnt(d.id, t => Core.isOverdue(t))}</td></tr>`).join("");
    return `<section class="card mgrt"><h2>부서별 업무 현황</h2><p class="sub">지금 열린 업무를 받는 부서 기준으로 셉니다. 객실 정비는 청소·재실에서 봅니다.</p>
      <div class="scroll"><table><thead><tr><th>부서</th><th class="num">대기</th><th class="num">진행</th><th class="num">보류</th><th class="num">긴급</th><th class="num">기한 초과</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }
  // 보내기: 종류를 고르면 그 종류에 필요한 칸만 펼친다
  function sendCard() {
    const t = curSend();
    const tabs = `<div class="chips sendt" role="group" aria-label="보낼 종류">${sendTypes().map(x => `<button type="button" data-send="${x.id}" aria-pressed="${x.id === t}">${esc(x.name)}</button>`).join("")}</div>`;
    if (t === "deliv") {
      const M = boardM();
      if (!M || M === DEMO) return `<section class="card send"><h2>보내기</h2>${tabs}<p class="sub">객실이 등록되어야 불출을 보낼 수 있습니다.</p></section>`;
      return `<section class="card send"><h2>보내기</h2>${tabs}${delivForm(M)}</section>`;
    }
    st.formKind = t;
    return `<section class="card send"><h2>보내기</h2>${tabs}${formHtml({ hub: true })}</section>`;
  }
  // ---------- [web] 보관함: 끝난 카드가 종류별로 모이는 곳(보기·찾기 전용) ----------
  // 이슈 보관함이 중심. 같은 객실·같은 분류가 기간 안에 2번 넘게 나오면 "반복 객실"로 올린다.
  const ARCH_KINDS = [["issue", "이슈"], ["request", "고객 요청"], ["repair", "수리"], ["etc", "기타 업무"], ["deliv", "불출"], ["lost", "분실물"], ["hand", "인수인계·마감"], ["ooo", "판매 중지"], ["photo", "📷 사진"]];
  const ARCH_PH_DEPTS = [["all", "모든 부서"], ["FO", "프론트"], ["HK", "키핑"], ["FM", "시설"]];   // 「📷 사진」 종류에서만: 그 업무를 맡은 부서 · 분실물은 사진을 올린 사람의 부서
  const ARCH_PERIODS = [["7", "7일"], ["30", "30일"], ["90", "90일"], ["all", "전체"]];
  // [web] 2026-12-09 손님 장부(DB 규칙 0050, 대표 결정 127 = 가: 보관함 안 "손님", 새 메뉴 없음). 프론트 · 관리 · OWNER 개인 계정에만 종류 단추가 보인다(서버도 막음)
  const archKinds = () => (chatOn() ? [["chat", "💬 업무 대화"]] : []).concat(ARCH_KINDS, OPS.Guest && OPS.Guest.can() ? [["guest", "👤 손님"]] : []);   // 업무 대화 = 업무 채팅(0074)이 붙었을 때만, 맨 앞(2026-12-19 Ops: 보관함 「업무 대화」 날짜별 + CSV)
  // 2026-12-12 DB 규칙 0058(대표 결정 183 = 가): 기간 최대 1년 · 100줄씩 쪽 넘기기. 대표 지시(12/11 09:14 UTC) "윙스 전체 고객목록 참고해서 … 우리형식에 맞게" → 표 모양
  const G_PERIODS = [["now", "오늘"], ["future", "앞으로 31일"], ["past", "지난 31일"], ["fyear", "앞으로 1년"], ["year", "지난 1년"]];
  const G_STATE = { future: ["예정", ""], stay: ["투숙 중", "ok"], out: ["퇴실", ""], noshow: ["노쇼", "off"], gone: ["취소 — 확인 필요", "off"] };
  const G_PAGE = 100;
  const dAdd = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dDiff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  const gRoom = id => ((boardM() || {}).rooms || {})[id] || ((st.master || {}).rooms || {})[id];
  const gRoomTxt = id => { const r = gRoom(id); return r ? (multiB() && r.b ? bName(r.b) + " " : "") + r.no + "호" : id; };
  const gType = id => { const r = gRoom(id), raw = String((r && r.type) || "").trim(); if (!raw) return ""; const v = ctTypeLabel({ r }); return v || (raw.length > 12 ? raw.slice(0, 12) + "…" : raw); };   // 객실 타입 짧게(청소 표와 같은 함수)
  // 기간: 칩 5개 + 직접 고른 날짜(st.gf · st.gt, 1년까지)
  const gRange = today => {
    if (st.agp === "custom" && /^\d{4}-\d{2}-\d{2}$/.test(st.gf || "") && /^\d{4}-\d{2}-\d{2}$/.test(st.gt || "")) return [st.gf, st.gt];
    const per = G_PERIODS.some(x => x[0] === st.agp) ? st.agp : "future";
    return per === "now" ? [today, today] : per === "past" ? [dAdd(today, -31), today] : per === "fyear" ? [today, dAdd(today, 365)] : per === "year" ? [dAdd(today, -365), today] : [today, dAdd(today, 31)];
  };
  function guestArch(chipRow) {
    const G = OPS.Guest, today = OPS.ymd(Date.now()), per = st.agp === "custom" ? "custom" : G_PERIODS.some(x => x[0] === st.agp) ? st.agp : "future";
    const [from, to] = gRange(today), off = Math.max(0, +st.gpg || 0);
    const q = String(st.gq || "").trim(), roomQ = /^\d{1,3}$/.test(q) ? q : "";   // 숫자 1~3자리 = 호수, 그 밖 = 이름 · 예약번호 · 연락처 찾기(서버)
    // 호수가 객실 하나와 딱 맞으면 서버에 그 객실만 묻는다(쪽이 넘어가도 빠짐 없음). 여러 동에 같은 호수면 받은 목록 안에서 거름
    const RM = (boardM() || {}).rooms || (st.master || {}).rooms || {}, hit = roomQ ? Object.keys(RM).filter(id => String(RM[id].no) === roomQ) : [];
    const R = G.find(roomQ ? "" : q, from, to, off, hit.length === 1 ? hit[0] : "");
    const own = OPS.Auth && OPS.Auth.owner, H = own ? G.heavy() : null;
    const heavyLine = H && H.rows && H.rows.length ? `<p class="rhwarn" role="status">오늘 손님 찾기가 100번을 넘은 계정: ${H.rows.map(h => `<b data-noi18n>${esc(h.who || "이름 없음")}</b> ${h.n}번`).join(" · ")} — 업무 밖 조회인지 확인해 주십시오.</p>` : "";
    let body;
    if (!R) body = `<p class="sub">불러오는 중…</p>`;
    else if (R.err) body = `<p class="rhwarn" role="alert">${esc(R.err)}</p>`;
    else {
      const L = R.rows.filter(x => !roomQ || gRoomTxt(x.room).replace(/호$/, "").endsWith(roomQ));
      const rowsH = L.map(x => {
        const k = x.room + "|" + x.ci, open = st.gx === k, s = G_STATE[x.state] || [x.state, ""];
        let det = "";
        if (open) {
          const D = G.peek(x.room, x.ci), g = D && D.row;
          det = `<tr class="gdr"><td colspan="9"><div class="gdet">${!D ? `<p class="sub">불러오는 중…</p>` : D.err ? `<p class="rhwarn">${esc(D.err)}</p>` : !g ? `<p class="sub">이 예약의 정보가 지워졌거나 바뀌었습니다.</p>` : `
            <p>예약번호 <b data-noi18n>${esc(g.resNo || "-")}</b></p>
            <p>연락처 ${g.phone1 ? [g.phone1, g.phone2].filter(Boolean).map(n => `<a href="${esc(G.tel(n))}" data-noi18n>${esc(G.show(n))}</a>`).join(" · ") : g.phoneGone ? "연락처 지움(퇴실 3개월)" : "없음"}</p>
            <p class="sub">출처: ${x.sheetPos ? `예약표 · <span data-noi18n>${esc(x.sheetPos)}</span>` : "예약표 또는 직접 입력"}${x.state === "gone" ? " · 예약표에서 사라진 예약입니다. 취소인지 예약표 · 플랫폼에서 확인해 주십시오." : ""}</p>
            <p><button type="button" class="lnk" data-room="${esc(x.room)}">객실 열기</button></p>`}</div></td></tr>`;
        }
        const ty = gType(x.room);
        return `<tr class="grow" tabindex="0" data-gx="${esc(k)}" aria-expanded="${open}"><td class="gd">${esc(mdTxt(x.ci))}</td><td class="gd gd2">${esc(mdTxt(x.out))}</td><td class="gn">${x.nights}박</td><td class="gr">${esc(gRoomTxt(x.room))}</td><td class="gty${ty ? "" : " gnil"}">${ty ? `<span data-noi18n>${esc(ty)}</span>` : "—"}</td><td class="gnm"><span data-noi18n>${esc(x.name || "이름 없음")}</span></td><td class="grs">${x.resLast4 ? `…<span data-noi18n>${esc(x.resLast4)}</span>` : "—"}</td><td class="gpf">${x.platform ? `<span data-noi18n>${esc(x.platform)}</span>` : "—"}</td><td class="gst"><span class="chip ${s[1]}">${esc(s[0])}</span></td></tr>${det}`;
      }).join("");
      const tot = R.total != null ? R.total : null, a1 = L.length ? off + 1 : 0, a2 = off + R.rows.length;
      const pager = (off > 0 || R.more) ? `<div class="gpager" role="group" aria-label="쪽 넘기기"><button type="button" class="btn sm" data-gpg="${Math.max(0, off - G_PAGE)}" ${off > 0 ? "" : "disabled"}>‹ 앞 ${G_PAGE}건</button><button type="button" class="btn sm" data-gpg="${off + G_PAGE}" ${R.more ? "" : "disabled"}>다음 ${G_PAGE}건 ›</button></div>` : "";
      const cnt = `<p class="gcnt" role="status">${tot != null ? `전체 <b>${tot}</b>건` : ""}${R.rows.length ? `${tot != null ? " · " : ""}${a1}~${a2}번째` : ""}${roomQ && hit.length !== 1 ? ` · 이 쪽에서 ${esc(roomQ)}호만` : ""}</p>`;
      body = L.length ? `${cnt}<div class="gtw"><table class="gt"><thead><tr><th>입실</th><th>퇴실</th><th>박</th><th>객실</th><th>타입</th><th>이름</th><th>예약번호</th><th>플랫폼</th><th>상태</th></tr></thead><tbody>${rowsH}</tbody></table></div>${pager}`
        : `${off > 0 ? cnt + pager : ""}<div class="empty">${q ? "찾는 손님이 없습니다." : "이 기간에 예약이 없습니다."}</div>`;
    }
    const days = dDiff(from, to);
    return `<div class="abar">${chipRow(archKinds(), "guest", "data-ak")}</div>
      <section class="card gbook"><h2>손님 장부</h2>
        <p class="sub hint">지난 투숙 · 투숙 중 · 앞으로 올 예약을 1년까지 찾습니다. 줄을 누르면 예약번호 전체 · 연락처가 보입니다. 이 화면을 연 기록이 남고, 내려받기는 없습니다.</p>
        ${heavyLine}
        <div class="abar">${chipRow(G_PERIODS, per, "data-agp")}</div>
        <form class="abar gdates" id="gDates"><label>시작 <input id="gf" type="date" value="${esc(from)}"></label><label>끝 <input id="gt" type="date" value="${esc(to)}"></label><button type="submit">이 기간</button><span class="sub">${esc(mdTxt(from))} ~ ${esc(mdTxt(to))} · ${days + 1}일</span></form>
        <form class="abar" id="gFind"><input id="gq" type="search" placeholder="이름 · 예약번호 · 전화 · 호수" value="${esc(st.gq)}" aria-label="이름 · 예약번호 · 전화 · 호수 찾기" autocomplete="off"><button type="submit">찾기</button>${q ? `<button type="button" class="lnk" data-gq="">찾기 풀기</button>` : ""}</form>
        <p class="sub">이름은 2글자, 번호는 4자리부터 찾습니다. 호수는 3자리까지 넣습니다. 예약번호는 뒤 4자리만 보이고, 줄을 누르면 전체가 보입니다. 이름 · 예약번호는 퇴실 1년, 연락처는 퇴실 3개월 뒤 자동으로 지워집니다.</p>
        <div id="gMsg" class="msg" role="status">${esc(st.gMsg || "")}</div>
        ${body}
      </section>`;
  }
  const durTxt = ms => { const m = Math.max(0, Math.round(ms / 60000)); if (m < 60) return m + "분"; const h = Math.floor(m / 60); if (h < 48) return h + "시간" + (m % 60 ? " " + (m % 60) + "분" : ""); return Math.round(h / 24) + "일"; };
  const roomTxt = t => (bTag(t) ? bTag(t) + " " : "") + (t.room || "위치 없음");
  // [web] 2026-12-19 보관함 「업무 대화」(설계 메모 9장 · Ops 10기: 날짜별 + CSV) — 채팅은 저장 단추 없이 늘 저장, 여기서 날짜를 골라 그날 전체 대화를 다시 본다
  //   읽기 = OPS.ChatData.day(한국 0~24시, 서버 RLS 같은 지점 · 1년 보관). 거르기: 전체 · 사람 글 · 자동 글 · 업무로 정리된 글 + 위 「호수 또는 내용」
  //   CSV = 개인 계정만(결정 86) · 글 본문은 넣지 않음(공통 CSV 규칙 "메모 · 요청 글은 들어가지 않습니다" — 본문을 넣을지는 Ops에 물음)
  const CHA_F = [["all", "전체"], ["user", "사람 글"], ["auto", "자동 글"], ["ref", "업무로 정리된 글"]];
  const CHA_K = { deliv: "불출", defect: "시설", lost: "분실물", hand: "인수인계", ask: "질문", clean: "청소 요청" };
  const CHA_COL = { deliveries: "불출", tasks: "시설 업무", lostFound: "분실물" };
  const chaAddDay = (d, n) => { const t = new Date(d + "T12:00:00"); t.setDate(t.getDate() + n); return OPS.ymd(t.getTime()); };
  let chaDay = { ymd: "", rows: null, err: "", busy: false };
  function chaLoad(ymd) {
    if (chaDay.busy && chaDay.ymd === ymd) return;
    chaDay = { ymd, rows: null, err: "", busy: true };
    OPS.ChatData.day(ymd).then(r => { if (chaDay.ymd === ymd) chaDay = { ymd, rows: r || [], err: "", busy: false }; },
      e => { if (chaDay.ymd === ymd) chaDay = { ymd, rows: null, err: "그날 대화를 불러오지 못했습니다. 잠시 뒤 [다시 불러오기]를 눌러 주십시오.", busy: false }; })
      .then(() => { if (st.tab === "rooms" && st.ak === "chat") render(); });
  }
  const chaHm = at => { const d = new Date(at); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const chaKind = m => m.kind === "auto" ? "자동 글" : "사람 글";
  const chaRooms = m => (m.rooms || []).map(r => (multiB() ? ({ main: "본관", annex: "신관" }[String(r).split("-")[0]] || "") + " " : "") + String(r).split("-").pop()).join(" ");
  const chaWhat = m => { const k = m.parse && CHA_K[m.parse.kind]; return k || ""; };
  function chaRows() {
    const today = OPS.ymd(Date.now()), day = st.acd && st.acd <= today ? st.acd : today, f = CHA_F.some(x => x[0] === st.acf) ? st.acf : "all";
    const q = String(st.aq || "").replace(/호$/, "").trim();
    const L = (chaDay.ymd === day && chaDay.rows || []).filter(m => (f === "all" || (f === "user" ? m.kind === "user" : f === "auto" ? m.kind === "auto" : !!m.ref_id))
      && (!q || (m.rooms || []).some(r => String(r).endsWith(q)) || String(m.deleted_at ? "" : m.body || "").includes(q) || String(m.name || "").includes(q)));
    return { day, f, q, L };
  }
  function chatArch(chipRow) {
    const today = OPS.ymd(Date.now()), { day, f, q, L } = chaRows(), oldest = chaAddDay(today, -365);
    if (chaDay.ymd !== day) chaLoad(day);
    const loaded = chaDay.ymd === day && chaDay.rows, all = loaded ? chaDay.rows : [];
    const nU = all.filter(m => m.kind === "user").length, nA = all.length - nU, nR = all.filter(m => m.ref_id).length;
    const rowH = m => {
      const what = chaWhat(m), ph = Array.isArray(m.photos) ? m.photos.length : 0, gone = !!m.deleted_at;
      return `<div class="arow chrow" tabindex="0" data-chago="${m.id}"><span class="ad">${esc(chaHm(m.at))}</span><span class="ar" data-noi18n>${esc(chaRooms(m) || "-")}</span>`
        + `<span class="at">${m.kind === "auto" ? `<span class="chip k">자동</span> ` : ""}${gone ? `<span class="sub">(지운 글)</span>` : `<span data-noi18n>${esc(m.body || "")}</span>`}${ph ? ` <span class="sub">📷 ${ph}</span>` : ""}</span>`
        + `<span class="am">${m.kind === "user" ? `<span data-noi18n>${esc(m.name || "")}</span>${m.dept ? " · " + esc(OPS.deptName(m.dept)) : ""}` : ""}${what ? ` · <span class="chip">${esc(what)}</span>` : ""}${m.ref_id ? ` · <span class="chip ok">${esc(CHA_COL[m.ref_col] || "기록")} 연결</span>` : ""}</span></div>`;
    };
    const body = chaDay.ymd === day && chaDay.err ? `<p class="rhwarn" role="alert">${esc(chaDay.err)} <button type="button" class="btn sm" data-acdre="1">다시 불러오기</button></p>`
      : !loaded ? `<p class="sub" role="status">그날 대화를 불러오는 중…</p>`
      : L.length ? `<div class="alist">${L.map(rowH).join("")}</div>` : `<div class="empty">${q || f !== "all" ? "찾는 글이 없습니다." : "이날 대화가 없습니다."}</div>`;
    const csv = OPS.Csv && OPS.Csv.allowed() && loaded && L.length ? `<button type="button" class="btn sm" data-chacsv="1">이 날 CSV 내려받기</button>` : "";
    return `<div class="abar">${chipRow(archKinds(), "chat", "data-ak")}</div>
      <section class="card chaarch"><h2>업무 대화 <span class="c">${loaded ? all.length : ""}</span></h2>
        <p class="sub hint">커맨드 센터 채팅이 날짜별로 그대로 남습니다(1년 뒤 자동 삭제). 줄을 누르면 커맨드 센터의 그 글로 갑니다.</p>
        <div class="abar chaday" role="group" aria-label="날짜">
          <button type="button" class="btn sm" data-acd="${chaAddDay(day, -1)}" ${chaAddDay(day, -1) < oldest ? "disabled" : ""} aria-label="전날">‹ 전날</button>
          <input id="acdIn" type="date" value="${esc(day)}" min="${esc(oldest)}" max="${esc(today)}" aria-label="날짜 고르기">
          <button type="button" class="btn sm" data-acd="${chaAddDay(day, 1)}" ${day >= today ? "disabled" : ""} aria-label="다음 날">다음 날 ›</button>
          ${day !== today ? `<button type="button" class="lnk" data-acd="${today}">오늘</button>` : ""}
          ${csv}
        </div>
        <div class="abar">${chipRow(CHA_F.map(([v, n]) => [v, n + (loaded ? " " + (v === "all" ? all.length : v === "user" ? nU : v === "auto" ? nA : nR) : "")]), f, "data-acf")}<input id="aq" type="search" placeholder="호수 · 내용 · 쓴 사람" value="${esc(st.aq)}" aria-label="호수 · 내용 · 쓴 사람 찾기"></div>
        <div id="chaMsg" class="msg" role="status">${esc(st.chaMsg || "")}</div>
        ${body}
      </section>`;
  }
  function chaCsv() {
    const { day, L } = chaRows();
    const cols = [{ k: "day", h: "날짜" }, { k: "at", h: "시각" }, { k: "by", h: "쓴 사람" }, { k: "dept", h: "부서" }, { k: "sort", h: "종류" }, { k: "rooms", h: "호수" },
      { k: "what", h: "업무 종류" }, { k: "ref", h: "연결 기록" }, { k: "ph", h: "사진 수", num: true }, { k: "gone", h: "지운 글" }];
    const rows = L.map(m => ({ day, at: chaHm(m.at), by: m.kind === "user" ? m.name || "" : "", dept: m.dept ? OPS.deptName(m.dept) : "", sort: chaKind(m), rooms: chaRooms(m),
      what: chaWhat(m), ref: m.ref_id ? CHA_COL[m.ref_col] || "기록" : "", ph: Array.isArray(m.photos) ? m.photos.length : 0, gone: m.deleted_at ? "예" : "" }));
    try { const r = OPS.Csv.download({ kind: "chat", title: "업무 대화", from: day, to: day, cols, rows }); st.chaMsg = `✓ ${mdTxt(day)} 업무 대화 ${r.n}줄 내려받음(글 본문은 넣지 않음)`; }
    catch (e) { st.chaMsg = e && e.message || "내려받지 못했습니다."; }
    render();
  }
  // [web] 2026-12-02 보관함 = 끝난(완료·취소) 기록을 찾고 증빙하는 곳. 진행 중인 것은 작업대, 분석(반복 객실·처리 시간)은 통계
  function archView() {
    const k = st.ak, now = Date.now(), since = st.ap === "all" ? 0 : now - (+st.ap) * 864e5;
    const q = String(st.aq || "").replace(/호$/, "").trim();
    const chipRow = (arr, cur, attr) => `<div class="chips">${arr.map(([v, n]) => `<button type="button" ${attr}="${v}" aria-pressed="${cur === v}">${esc(n)}</button>`).join("")}</div>`;
    if (k === "guest") { if (OPS.Guest && OPS.Guest.can()) return guestArch(chipRow); st.ak = "issue"; return archView(); }
    if (k === "chat") { if (chatOn() && OPS.ChatData) return chatArch(chipRow); st.ak = "issue"; return archView(); }   // 손님 장부(볼 수 없는 계정이면 이슈로)
    const has = (...xs) => !q || xs.some(x => String(x || "").includes(q));
    const day = (...ts) => !st.ad || ts.some(t => t && OPS.ymd(t) === st.ad);   // 하루만 보기(검색이 넣는다): 그날 생겼거나 그날 끝난 기록
    const row = (at, room, title, meta, open) => `<div class="arow" ${open ? `tabindex="0" ${open}` : ""}><span class="ad">${esc(hm(at))}</span><span class="ar">${esc(room || "-")}</span><span class="at">${title}</span><span class="am">${meta}</span></div>`;
    let rows = [], kn = (ARCH_KINDS.find(x => x[0] === k) || [])[1] || "", note = "";
    if (["issue", "request", "repair", "etc"].includes(k)) {
      const L = st.tasks.filter(t => hubKind(t) === k && !Core.isOpen(t)).map(t => ({ t, end: t.doneAt || t.updatedAt || t.createdAt }))
        .filter(x => x.end >= since && day(x.end, x.t.createdAt) && (!st.ac || x.t.category === st.ac) && has(x.t.room, x.t.title, x.t.detail)).sort((a, b) => b.end - a.end);
      rows = L.map(({ t, end }) => row(end, roomTxt(t), `${t.priority === "긴급" ? `<span class="pri 긴급">긴급</span>` : ""}${esc(t.title)}${t.category ? ` <span class="chip k">${esc(t.category)}</span>` : ""}`,
        `${route(t)} · <span class="chip ${t.status === "취소" ? "off" : "ok"}">${esc(t.status)}</span>${t.doneAt ? ` · ${esc(durTxt(t.doneAt - t.createdAt))} 걸림` : ""}`, `data-open="${esc(t.id)}"`));
      note = "줄을 누르면 그 업무의 처리 기록 전체(누가·언제·무엇을)가 열립니다.";
    } else if (k === "deliv") {
      const D = OPS.Desk;
      const L = (st.delivAll || []).filter(d => !D.isOpen(d) && d.at >= since && day(d.at) && has(d.no, D.line(d))).sort((a, b) => b.at - a.at);
      const sum = { big: 0, small: 0 }; L.filter(d => !d.cancel).forEach(d => { sum.big += (d.items || {}).big || 0; sum.small += (d.items || {}).small || 0; });
      rows = L.map(d => { const stt = D.status(d), end = d.done || d.fail || d.cancel;
        return row(d.at, (multiB() ? (d.building || "") + " " : "") + d.no, `${d.urgent ? `<span class="pri 긴급">긴급</span>` : ""}${esc(D.line(d))}`,
          `<span class="chip ${D_CLS[stt] || ""}">${esc(stt)}</span>${end && end.at ? ` · ${esc(durTxt(end.at - d.at))}` : ""}${d.fail ? ` · ${esc(d.fail.why || "")}` : ""}${d.done && d.done.note ? ` · ${esc(d.done.note)}` : ""}`); });
      note = `이 기간 수건: 바스 타월 ${sum.big}장 · 페이스 타월 ${sum.small}장.`;
    } else if (k === "lost") {
      const L = (st.lost || []).filter(x => x.status !== "보관" && (x.updatedAt || x.at) >= since && (!st.ad || x.date === st.ad || day(x.updatedAt, x.at)) && has(x.no, x.item, x.place)).sort((a, b) => (b.updatedAt || b.at) - (a.updatedAt || a.at));
      rows = L.map(x => { const l = (x.log || [])[0]; return row(x.updatedAt || x.at, (x.building ? x.building + " " : "") + x.no, esc(x.item), `${esc(x.date ? x.date.slice(5).replace("-", "/") : "")} 발견 · ${esc(x.place)} · <span class="chip ${x.status === "폐기" ? "off" : "ok"}">${esc(x.status)}</span>${l ? ` · ${esc(whoLine(l))}` : ""}`); });
      note = "";   // 안내는 카드 위 한 줄(보관 중인 것은 바로 위 「분실물」 칸)
    } else if (k === "hand") {
      const hv = (st.handovers || []).filter(h => h.at >= since && day(h.at) && (OPS.isMgr(st.role) || h.dept === st.role) && has(h.memo, h.why, h.by)).map(h => ({ at: h.at, h: row(h.at, OPS.deptName(h.dept), `인수인계 보냄${h.leftTotal ? ` · 남긴 일 ${h.leftTotal}건` : ""}`, `${esc(whoLine(h))}${h.memo ? ` · 메모: <span data-noi18n>${esc(h.memo)}</span>` : ""}${h.why ? ` · 이유: ${esc(h.why)}` : ""}`) }));
      const ho = (st.handoffs || []).filter(h => h.at >= since && day(h.at) && (OPS.isMgr(st.role) || h.dept === st.role) && has(h.by)).map(h => ({ at: h.at, h: row(h.at, OPS.deptName(h.dept), `${multiB() ? esc(hoBName(h.b)) + " " : ""}인수인계 받음${h.proxy ? " (대신 확인)" : ""}${Array.isArray(h.hv) && h.hv.length ? ` · 메모 ${h.hv.length}건` : ""} · 넘겨받은 일 ${(h.items || []).length}건`, esc(whoLine(h))) }));
      rows = hv.concat(ho).sort((a, b) => b.at - a.at).map(x => x.h);
      note = "인수인계를 보낸 기록(근무 끝)과 받은 기록(근무 시작)입니다. 고치거나 지울 수 없습니다.";
    } else if (k === "ooo") {
      const M = boardM(), L = [];
      Object.entries(st.ooo || {}).forEach(([id, d]) => (d.log || []).forEach(l => { if (l.at >= since && day(l.at)) L.push({ id, l, no: ((M.rooms || {})[id] || {}).no || id }); }));
      rows = L.filter(x => has(x.no, x.l.why)).sort((a, b) => b.l.at - a.l.at).map(x => row(x.l.at, x.no, esc(x.l.act || ""), `${esc(whoLine(x.l))}${x.l.why ? ` · 사유: ${esc(x.l.why)}` : ""}`, `data-room="${esc(x.id)}"`));
      note = "판매 중지 지정·해제 기록입니다. 줄을 누르면 그 객실이 열립니다.";
    } else if (k === "photo") {
      // [web] 2026-12-09 사진 보관함(대표 결정 107 — 따로 메뉴 없이 보관함의 종류 하나): 지금 볼 수 있는 사진(1년 안 · 지우지 않은 것)이 붙은 기록. 진행 중인 업무도 나온다
      //   사진은 누를 때만 받아온다(작은 그림을 미리 깔지 않는다). 고장 신고 사진은 볼 권한이 없으면 "사진 있음"만(결정 113)
      const P = [], tOf = {}, fmap = phMap(), dmap = phDoneMap(); st.tasks.forEach(t => { tOf[t.id] = t; });
      Object.keys(fmap).forEach(id => { const e = fmap[id], t = tOf[id]; if (t && !e.del && !phOld(e)) P.push({ at: e.at, t, e, what: "고장 신고", key: id, can: phCan(e) }); });
      Object.keys(dmap).forEach(id => { const t = tOf[id]; if (t) dmap[id].forEach(x => { if (!x.del && !phOld(x.e)) P.push({ at: x.e.at, t, e: x.e, what: "완료 사진", key: "t:" + id + "-" + x.n, can: true }); }); });
      (st.lost || []).forEach(x => { if (x.photo && x.photoAt && !phOld({ at: x.photoAt })) P.push({ at: x.photoAt, l: x, e: { at: x.photoAt, by: x.photoBy, uid: x.photoUid, role: x.photoRole }, what: "분실물", key: "l:" + x.id, can: true }); });
      const pd = ARCH_PH_DEPTS.some(x => x[0] === st.apd) ? st.apd : "all";
      const L = P.filter(p => p.at >= since && day(p.at) && (pd === "all" || (p.t ? p.t.toDept : p.e.role) === pd) && (p.t ? has(p.t.room, p.t.title) : has(p.l.no, p.l.item))).sort((a, b) => b.at - a.at);
      rows = L.map(p => row(p.at, p.t ? roomTxt(p.t) : (p.l.building ? p.l.building + " " : "") + p.l.no,
        `<span class="chip k">${p.what}</span> <span data-noi18n>${esc(p.t ? p.t.title : p.l.item)}</span>`,
        `${p.t ? `${esc(OPS.deptName(p.t.toDept))} · <span class="chip ${Core.isOpen(p.t) ? "" : p.t.status === "취소" ? "off" : "ok"}">${esc(p.t.status)}</span>` : `<span class="chip">${esc(p.l.status)}</span>`} · ${esc(whoLine(p.e, { noTime: true }))} ${p.can ? `<button type="button" class="lnk aph" data-phview="${esc(p.key)}">📷 사진 보기</button>` : `<span class="aph" title="사진은 올린 사람 · 시설 · 부서장급만 볼 수 있습니다">📷 사진 있음</span>`}`,
        p.t ? `data-open="${esc(p.t.id)}"` : p.l.roomId ? `data-room="${esc(p.l.roomId)}"` : ""));
      note = "줄을 누르면 그 업무(분실물은 그 객실)가 열립니다.";
    }
    const shownN = rows.length, more = !st.aMore && shownN > 100;
    // 호수 · 날짜로 거른 때: 아직 끝나지 않은 같은 종류 업무가 있으면 몇 건인지 알려 준다(보관함은 끝난 것만 — 못 찾았다고 오해하지 않게)
    const openN = (q || st.ad) && ["issue", "request", "repair", "etc"].includes(k) ? st.tasks.filter(t => hubKind(t) === k && Core.isOpen(t) && day(t.createdAt) && (!q || String(t.room || "").includes(q))).length : 0;
    const lostTop = k === "lost" && boardM() !== DEMO ? lostCardHtml(boardM()) : "";
    return `<div class="abar">${chipRow(archKinds(), k, "data-ak")}</div>${lostTop}
      <section class="card"><h2>${k === "lost" ? "끝난 분실물" : esc(kn) + " 보관함"} <span class="c">${shownN}</span></h2>
        <p class="sub hint">${k === "photo" ? "사진이 붙은 기록이 모입니다(진행 중인 업무 포함). 사진은 1년 뒤 자동으로 지워집니다." : k === "lost" ? "고객 전달 · 폐기로 끝난 분실물입니다. 보관 중인 것은 바로 위 「분실물」 칸에 있습니다." : `끝난 기록만 모입니다. <b>진행 중인 것은 <button type="button" class="lnk" data-tab="work">처리 대기</button></b>에 있습니다.`} ${esc(note)}${OPS.isMgr(st.role) ? ` 반복 객실·처리 시간 분석은 <button type="button" class="lnk" data-tab="dash">통계</button>.` : ""}</p>
        <div class="abar">${chipRow(ARCH_PERIODS, st.ap, "data-ap")}<input id="aq" type="search" placeholder="호수 또는 내용" value="${esc(st.aq)}" aria-label="호수 또는 내용 찾기"></div>
        ${k === "photo" ? `<div class="abar" role="group" aria-label="부서로 거르기">${chipRow(ARCH_PH_DEPTS, ARCH_PH_DEPTS.some(x => x[0] === st.apd) ? st.apd : "all", "data-apd")}</div>` : ""}
        ${st.ac ? `<p class="sub">분류: <b>${esc(st.ac)}</b> <button type="button" class="lnk" data-ac="">분류 풀기</button></p>` : ""}
        ${st.ad ? `<p class="sub dayf">날짜: <b data-noi18n>${esc(mdTxt(st.ad))}</b> 하루만 보는 중 <button type="button" class="lnk" data-ad="">날짜 풀기</button></p>` : ""}
        ${openN ? `<p class="sub dayf">이 조건의 진행 중인 것 <b>${openN}</b>건은 <button type="button" class="lnk" data-tab="work">처리 대기</button>에 있습니다.</p>` : ""}
        ${shownN ? `<div class="alist">${(more ? rows.slice(0, 100) : rows).join("")}</div>${more ? `<p><button type="button" class="lnk" data-amore="1">${shownN - 100}건 더 보기</button></p>` : ""}` : `<div class="empty">${q || st.ad ? "찾는 기록이 없습니다." : k === "photo" ? "이 기간에 사진이 붙은 기록이 없습니다." : "이 기간에 끝난 기록이 없습니다."}</div>`}
      </section>`;
  }
  // [web] 2026-12-02 보관함에서 옮겨 온 분석: 종류별 처리 시간 · 이슈 분류(반복 객실은 통계의 "반복 발생" 카드)
  function archStats() {
    const now = Date.now(), since = st.ap === "all" ? 0 : now - (+st.ap) * 864e5;
    const all = st.tasks.filter(t => (t.createdAt || 0) >= since);
    const kinds = ARCH_KINDS.filter(([k0]) => ["issue", "request", "repair", "etc"].includes(k0)).map(([k0, n]) => {
      const L = all.filter(t => hubKind(t) === k0), done = L.filter(t => t.status === "완료" && t.doneAt);
      return `<tr><td>${esc(n)}</td><td class="num">${L.length}</td><td class="num">${L.filter(t => Core.isOpen(t)).length}</td><td class="num">${done.length}</td><td class="num">${done.length ? esc(durTxt(done.reduce((a, t) => a + (t.doneAt - t.createdAt), 0) / done.length)) : "-"}</td></tr>`;
    }).join("");
    const cats = {}; all.filter(t => hubKind(t) === "issue").forEach(t => { const c = t.category || "분류 없음"; cats[c] = (cats[c] || 0) + 1; });
    const catList = Object.entries(cats).sort((a, b) => b[1] - a[1]), maxC = Math.max(1, ...catList.map(x => x[1]));
    return `<section class="card"><h2>업무 처리 분석 <span class="c">${esc((ARCH_PERIODS.find(x => x[0] === st.ap) || [])[1] || "")}</span></h2>
      <div class="abar">${`<div class="chips">${ARCH_PERIODS.map(([v, n]) => `<button type="button" data-ap="${v}" aria-pressed="${st.ap === v}">${esc(n)}</button>`).join("")}</div>`}</div>
      <div class="scroll"><table><thead><tr><th>종류</th><th class="num">전체</th><th class="num">진행 중</th><th class="num">완료</th><th class="num">평균 처리</th></tr></thead><tbody>${kinds}</tbody></table></div>
      ${catList.length ? `<h4>이슈 분류</h4><div class="acat">${catList.map(([c, n]) => `<div class="hb"><span>${esc(c)}</span><i style="width:${Math.round(n / maxC * 100)}%"></i><b>${n}</b></div>`).join("")}</div>` : ""}
    </section>`;
  }
  // ---------- 할 일 ----------
  function filterGroup(t) {
    if (st.filter === "open") return Core.isOpen(t) && t.status !== "보류";
    if (st.filter === "hold") return t.status === "보류";
    if (st.filter === "done") return !Core.isOpen(t) && t.updatedAt > Date.now() - 864e5;
    return true;
  }

  function workView() {
    if (OPS.isMgr(st.role)) return managerView();
    const r = st.role;
    const inbox = st.tasks.filter(t => t.toDept === r && t.status !== "완료 대기" && filterGroup(t));
    const confirm = st.tasks.filter(t => t.fromDept === r && t.toDept !== r && t.status === "완료 대기");
    const sent = st.tasks.filter(t => t.fromDept === r && t.toDept !== r && Core.isOpen(t) && t.status !== "완료 대기");
    const chips = [["open", "처리할 것"], ["hold", holdName(false)], ["done", "최근 24시간 완료"]];
    return `<div class="cols"><div>
      ${confirm.length ? `<section class="card"><h2>확인할 것 <span class="c">${confirm.length}</span></h2><p class="sub hint">다른 부서가 처리를 마쳤습니다. 확인하면 완료됩니다.</p>${listHtml(confirm, r, "")}</section>` : ""}
      <section class="card"><h2>받은 업무 <span class="c">${inbox.length}</span></h2>
        <p class="sub hint">${esc(OPS.deptName(r))}로 온 업무. 긴급 먼저, 오래된 것 먼저.</p>
        <div class="chips" id="chips">${chips.map(([k, n]) => `<button type="button" data-filter="${k}" aria-pressed="${st.filter === k}">${n}</button>`).join("")}</div>
        ${listHtml(inbox, r, st.filter === "open" ? "처리할 업무가 없습니다." : "해당하는 업무가 없습니다.")}
      </section></div><div>
      ${formHtml()}
      <section class="card"><h2>보낸 업무 <span class="c">${sent.length}</span></h2><p class="sub hint">다른 부서에서 처리 중인 업무.</p>${listHtml(sent, r, "다른 부서로 보낸 진행 중 업무가 없습니다.")}</section>
    </div></div>`;
  }

  function managerView() {
    const open = st.tasks.filter(t => Core.isOpen(t));
    const depts = OPS.DEPTS.filter(d => d.id !== "MG");
    const cnt = (d, f) => open.filter(t => t.toDept === d && f(t)).length;
    const rows = depts.map(d => `<tr><td>${esc(d.name)}</td>
      <td class="num">${cnt(d.id, t => OPS.GROUP[t.status] === "대기")}</td>
      <td class="num">${cnt(d.id, t => OPS.GROUP[t.status] === "진행")}</td>
      <td class="num">${cnt(d.id, t => t.status === "보류")}</td>
      <td class="num">${cnt(d.id, t => t.priority === "긴급")}</td>
      <td class="num">${cnt(d.id, t => Core.isOverdue(t))}</td></tr>`).join("");
    return `<div class="cols"><div>
      <section class="card"><h2>부서별 미처리</h2><p class="sub">열린 업무를 받는 부서 기준으로 셉니다.</p>
        <div class="scroll"><table><thead><tr><th>부서</th><th class="num">대기</th><th class="num">진행</th><th class="num">보류</th><th class="num">긴급</th><th class="num">기한 초과</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <section class="card"><h2>열린 업무 전체 <span class="c">${open.length}</span></h2>${listHtml(open, st.role, "열린 업무가 없습니다.")}</section>
    </div><div>${formHtml()}</div></div>`;
  }

  // [web] 2026-11-30(3단계-7) P1~P4는 결정 대기 — 단계는 그대로 두고 대응표만 표시
  const PMAP = `<p class="pmap">P1 = 긴급 · P2 = 주의 · P3 = 일반 <span>(P4는 결정 전)</span></p>`;
  function formHtml(o) {
    o = o || {};
    const kind = st.formKind;
    const to = st.formTo || OPS.defaultTo(kind);
    const kindSel = `<label class="f" ${o.hub ? "hidden" : ""}>종류<select id="fKind">${OPS.KINDS.filter(k => k.id !== "check").map(k => `<option value="${k.id}" ${k.id === kind ? "selected" : ""}>${esc(k.name)}</option>`).join("")}</select></label>`;
    const toSel = `<label class="f">${o.hub ? "받을 부서" : "보낼 부서"}<select id="fTo">${OPS.DEPTS.map(d => `<option value="${d.id}" ${d.id === to ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>`;
    // [web] 2026-12-04 ERR-028: 동 기본값 = 근무 동(한 동만 보는 직원은 동 칸 없이 그 동으로 고정) · 그 밖에는 지금 보고 있는 동
    const fx = multiB() ? fixB() : "", db = defB();
    const roomIn = `<label class="f">${fx ? `<span>객실·위치 <span class="bfix">${esc(bName(fx))}</span></span>` : "객실·위치"}<span class="pair">${!multiB() ? "" : fx ? `<input type="hidden" id="fBld" value="${esc(fx)}">` : `<select id="fBld" aria-label="동"><option value="">동</option>${st.master.buildings.map(b => `<option value="${esc(b.id)}" ${b.id === db ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>`}<input id="fRoom" placeholder="예: 1203, 로비" maxlength="20" list="roomList"></span></label>`;
    const catSel = `<label class="f" ${kind === "issue" ? "" : "hidden"}>분류<select id="fCat"><option value="">선택 안 함</option>${OPS.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join("")}</select></label>`;
    const title = `<label class="f">${o.hub ? "내용" : "제목"}<input id="fTitle" required maxlength="120" placeholder="예: 샤워기 누수, 에어컨 안 됨"></label>`;
    const pri = `<div class="seg" id="fPri" role="group" aria-label="우선순위">${OPS.PRIORITY.map(p => `<button type="button" class="${p}" data-pri="${p}" aria-pressed="${p === st.formPri}">${p}</button>`).join("")}</div>`.replace(/<\/div>$/, `</div>${PMAP}`);
    const detail = `<details><summary class="sub" style="cursor:pointer;margin:0">상세 내용</summary><label class="f" style="margin-top:8px">내용<textarea id="fDetail" maxlength="2000" placeholder="카드번호·객실 비밀번호는 자동으로 가려집니다."></textarea></label></details>`;
    // [web] 작업대 보내기: 객실 → 내용(→ 추천) → 우선순위 → 받을 부서·분류 순서. 기존 업무 등록 칸은 예전 순서 그대로
    const body = o.hub
      ? `<div class="row2">${roomIn}${toSel}</div>${title}<div class="sendhint" id="sendHint" aria-live="polite"></div>${pri}<div class="row2">${catSel}${kindSel}</div>${detail}`
      : `<div class="row2">${kindSel}${toSel}</div><div class="row2">${roomIn}${catSel}</div>${title}${pri}${detail}`;
    return `${o.hub ? "" : `<section class="card"><h2>업무 등록</h2>`}<p class="sub">${o.hub ? "객실과 내용만 적고 보내도 됩니다. 받을 부서는 종류에 따라 자동으로 정해집니다." : "제목만 적고 등록해도 됩니다. 나머지는 종류에 따라 자동으로 채워집니다."}</p>
    <form class="new" id="newForm" autocomplete="off">
      ${body}
      <button class="btn main" type="submit">${o.hub ? "보내기" : "등록"}</button>
      <div class="msg ${st.fErr ? "err" : ""}" id="fMsg" aria-live="polite">${esc(st.fMsg || "")}</div>
      <datalist id="roomList">${roomOptions()}</datalist>
    </form>${o.hub ? "" : "</section>"}`;
  }

  function roomOptions() {
    if (!st.master || !st.master.rooms) return "";
    const b = $("fBld") ? $("fBld").value : "";
    const seen = new Set();
    return Object.entries(st.master.rooms).filter(([id, r]) => !exclOf(id) && (!b || r.b === b)).map(([, r]) => r.no).filter(n => !seen.has(n) && seen.add(n)).sort((a, c) => +a - +c).map(n => `<option value="${esc(n)}">`).join("");
  }

  // ---------- 객실 현황 ----------
  const STAY_CLS = { "퇴실": "out", "퇴실·입실": "out", "입실": "in", "연박": "stay", "공실": "free" };
  function dayDoc(date) { return st.days[date] || null; }
  function baseState(id, date) {
    const d = dayDoc(date);
    if (!d) return null;
    const r = (d.rooms || {})[id] || null;
    const ck = (d.cleanSheet || {})[id];
    if (!r && !ck) return null;
    // [web] 2026-12-09 대표 지시(Ops 전달) "퇴실청소도 동일하게 넣어줘": 예약표 상태가 없는 방(오늘 예약표 미반영)은 청소표 "객실청소"를 퇴실로 본다
    //   → 청소표의 퇴실 방이 「청소 · 재실」 표 · 키핑 목록에서 빠지지 않는다. 예약표 상태가 있으면 지금처럼 예약표 기준(어긋날 때 어느 쪽인지는 대표 질문 116)
    return withFix(Object.assign({ stay: !r && ck === "객실청소" ? "퇴실" : "", clean: "", flags: [] }, r || {}, ck ? { clean: ck, cleanFromSheet: true, sheetOverRes: !!r } : {}), d[fixKey(id)]);   // sheetOverRes = 예약표 상태도 있는데 청소표 종류로 덮음(다름 판정용, 결정 116)
  }
  // [web] 2026-12-04 성함이 다른 연박(앞뒤 예약이 다른데 예약표는 이어짐) = "확인 필요"(ask). 연박으로 확정하지 않는다.
  //   프론트·관리자가 "실제 퇴실 / 연박 맞음"을 누르면 그날 문서(roomDays)에 "fix:<객실>" 칸으로 남는다 { v: "out"|"stay", at, by, uid }
  //   · 객실마다 칸이 따로라 두 사람이 다른 방을 동시에 확정해도 서로 덮지 않는다(서버는 바꾼 칸만 합친다)
  //   · 예약표를 다시 올려도 그날 문서의 다른 칸은 그대로 둔다 → 확정 유지. "실제 퇴실"은 다음 올리기부터 그 칸을 끊어 읽는다(stayBreaks → 숙박 일수·청소 주기도 새 손님 기준)
  //   · 저장은 서버 규칙(ops_guard: roomDays = 프론트·SYSTEM OWNER)이 이미 막고 있어 새 DB 규칙이 없다
  const ASK_RE = /앞뒤 예약 성함이 다름/;   // 표시(ask)가 없던 때 올린 예약표는 경고 문구로 알아본다
  const fixKey = id => "fix:" + id;
  function withFix(b, f) {
    const ask = b.stay === "연박" && !!(b.ask || (b.flags || []).some(x => ASK_RE.test(x)));
    if (!f || (f.v !== "out" && f.v !== "stay")) return ask ? Object.assign({}, b, { ask: true }) : b;
    if (!ask && !b.cut) return b;   // 예약표가 바뀌어 더는 해당 없는 확정은 쓰지 않는다
    const flags = (b.flags || []).filter(x => !ASK_RE.test(x));
    if (f.v === "out" && ask) { const o = Object.assign({}, b, { stay: "퇴실·입실", clean: "객실청소", sameDayIn: true, cleanFromSheet: false, ask: false, fix: f, flags }); delete o.day; return o; }
    // 끊어 읽은 뒤(예약표를 다시 올린 뒤) "연박 맞음"으로 바꾼 경우: 화면은 바로 재실로, 전체 청소 주기는 다음에 예약표를 올릴 때 다시 계산된다
    if (f.v === "stay" && b.cut && b.stay === "퇴실·입실") return Object.assign({}, b, { stay: "연박", clean: "재실청소", sameDayIn: false, cleanFromSheet: false, ask: false, fix: f, flags });
    return Object.assign({}, b, { ask: false, fix: f, flags });
  }
  // 예약표를 올릴 때 끊어 읽을 칸: 지금까지 "실제 퇴실"로 확정한 { 객실: [날짜…] }
  function stayBreaks() {
    const o = {};
    Object.keys(st.days || {}).forEach(d => { const doc = st.days[d] || {}; Object.keys(doc).forEach(k => { if (k.slice(0, 4) === "fix:" && doc[k] && doc[k].v === "out") (o[k.slice(4)] = o[k.slice(4)] || []).push(d); }); });
    return o;
  }
  const canStayFix = () => st.role === "FO" || OPS.isMgr(st.role);
  let stayFixLast = { at: 0, id: "" };
  async function stayFixAct(id, v) {
    const M = boardM(), r = M.rooms[id], T = st.rdate, d = dayDoc(T);
    if (!r || !d || M === DEMO || (v !== "out" && v !== "stay")) return;
    // 다음 할 일 맨 위는 확정하면 같은 자리에 다음 객실의 같은 단추가 올라온다 → 연달아 두 번 누르면(더블 탭) 다음 객실까지 확정된다 → 확정 직후 0.9초 동안 "다른 객실" 누름은 무시
    if (Date.now() - stayFixLast.at < 900 && stayFixLast.id !== id) return;
    if (!canStayFix()) { flash("연박인지 퇴실인지는 프론트가 확정합니다."); return; }
    if (pastBlock()) return;   // [web] 2026-12-09 결정 96
    const cur = baseState(id, T);
    if (!cur || !(cur.ask || cur.fix)) { flash(`${r.no}호는 확정할 것이 없습니다(예약표가 바뀌었을 수 있습니다).`); return; }
    if (cur.fix && cur.fix.v === v) return;
    // 확정을 바꾸는데 이미 그 방의 퇴실 완료·청소 기록이 있으면 기록이 엇갈린다(예: 재실 청소 완료가 "입실 가능"으로 읽힘) → 막고 이유를 알린다
    const sv = st.svc[id] || {};
    if (cur.fix && (sv.co || sv.start || sv.cleaned || sv.done)) { flash(`${r.no}호는 이미 퇴실 완료·청소 기록이 있어 확정을 바꿀 수 없습니다. 청소 단계를 먼저 되돌린 뒤 바꿔 주십시오(키핑·관리자).`); return; }
    const a = actor(), f = { v, at: Date.now(), by: a.name || "", uid: a.uid || "", role: a.role };
    stayFixLast = { at: Date.now(), id };
    try {
      if (Store.merge) await Store.merge(COL.roomDays, T, { [fixKey(id)]: f }); else await Store.update(COL.roomDays, T, { [fixKey(id)]: f });
      if (st.days[T]) st.days[T] = Object.assign({}, st.days[T], { [fixKey(id)]: f });
      toast(`${r.no}호 ${v === "out" ? "실제 퇴실(오늘 퇴실→입실)" : "연박 맞음(재실)"}으로 확정했습니다${v === "out" ? " · 손님이 나가면 퇴실 완료를 눌러 주십시오" : ""}`, "ok");
    } catch (e) { flash("확정을 저장하지 못했습니다: " + eWhy(e)); }
    render(); if (st.openRoomId === id && $("dlg").open) openRoom(id, true);
  }
  const fixWho = f => f ? `${hm(f.at).split(" ")[1]} ${nameOf(f.uid, f.by) || f.by || OPS.deptName(f.role) || ""}`.trim() : "";
  // 객실 상세의 확정 칸: 확정 전 = 두 단추(프론트·관리자) / 확정 후 = 누가·언제 + 바꾸기
  function stayFixBox(id, s) {
    if (!s || !(s.ask || s.fix)) return "";
    if (s.ask) return `<div class="askbox"><b>연박 확인 필요</b><span class="sub" style="margin:0">예약표는 이어져 있지만 앞뒤 예약의 성함이 다릅니다. 확정하기 전에는 키핑 정비 목록에 올라가지 않습니다.</span>
      ${canStayFix() ? `<div class="acts" style="margin:6px 0 0"><button type="button" class="btn main" data-stayfix="out" data-id="${esc(id)}">실제 퇴실</button><button type="button" class="btn main" data-stayfix="stay" data-id="${esc(id)}">연박 맞음</button></div>
      <span class="sub" style="margin:0">실제 퇴실 = 오늘 퇴실하고 새 손님이 입실 · 연박 맞음 = 같은 손님이 계속 묵음(예약자만 다름)</span>` : `<span class="sub" style="margin:0">프론트가 확정합니다.</span>`}</div>`;
    const out = s.fix.v === "out";
    return `<div class="askbox ok"><b>${out ? "실제 퇴실로 확정" : "연박 맞음으로 확정"}</b><span class="sub" style="margin:0">${esc(fixWho(s.fix))} · 예약표를 다시 올려도 유지됩니다</span>
      ${canStayFix() ? `<button type="button" class="lnk" data-stayfix="${out ? "stay" : "out"}" data-id="${esc(id)}">${out ? "연박 맞음으로 바꾸기" : "실제 퇴실로 바꾸기"}</button>` : ""}</div>`;
  }
  // 예약표 상태 위에 직접 추가한 예약을 덧입힌다
  function roomState(id, date) {
    const mine = st.manual.filter(m => m.roomId === id);
    return OPS.Stays.overlay(baseState(id, date), mine, date);
  }
  const manualOn = date => st.manual.some(m => { const t = OPS.Stays.dayN(date), s = OPS.Stays.dayN(m.start); return t >= s && t <= s + (m.nights | 0); });
  function urgencyKey(list) {
    const now = Date.now();
    return [list.some(t => t.priority === "긴급") ? 0 : 1, list.some(t => Core.isOverdue(t, now)) ? 0 : 1, Math.min(...list.map(t => t.createdAt))];
  }
  function cmpKey(a, b) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }

  function roomsView() {
    const M = st.master;
    const open = st.tasks.filter(t => Core.isOpen(t) && !(st.rHide && OPS.ROUTINE.has(t.kind)));
    const byRoom = new Map(), loose = new Map();
    open.forEach(t => {
      const id = M ? OPS.Rooms.resolve(t, M) : null;
      if (id) { if (!byRoom.has(id)) byRoom.set(id, []); byRoom.get(id).push(t); }
      else { const k = (t.room || "").trim() || "위치 없음"; if (!loose.has(k)) loose.set(k, []); loose.get(k).push(t); }
    });
    const q = st.rq.replace(/호$/, "").trim();
    const dates = Object.keys(st.days).sort();
    const dateChips = weekChips();
    const d = dayDoc(st.rdate);
    let ids = M ? Object.keys(M.rooms) : [];
    if (st.rb !== "all") ids = ids.filter(id => M.rooms[id].b === st.rb);
    if (q) ids = ids.filter(id => M.rooms[id].no.startsWith(q));
    else if (st.rOnly) ids = ids.filter(id => byRoom.has(id));
    ids.sort((a, b) => {
      const ta = byRoom.get(a), tb = byRoom.get(b);
      if (ta && !tb) return -1; if (tb && !ta) return 1;
      if (ta && tb) { const c = cmpKey(urgencyKey(ta), urgencyKey(tb)); if (c) return c; }
      const ra = M.rooms[a], rb = M.rooms[b];
      return ra.b === rb.b ? +ra.no - +rb.no : (ra.b === "main" ? -1 : 1);
    });
    const total = {};
    if (M && d) Object.keys(M.rooms).filter(id => st.rb === "all" || M.rooms[id].b === st.rb).forEach(id => { const s = roomState(id, st.rdate); const k = s && s.stay || "미확인"; total[k] = (total[k] || 0) + 1; });
    const sum = M && d ? OPS.STAY.filter(k => total[k]).map(k => `<span class="sum ${STAY_CLS[k]}">${esc(stayName(k))} <b>${total[k]}</b></span>`).join("") : "";
    const card = id => {
      const r = M.rooms[id], s = roomState(id, st.rdate), ts = Core.sort(byRoom.get(id) || []);
      const hot = ts.some(t => t.priority === "긴급");
      return `<div class="isu-c ${hot ? "hot" : ""}">
        <div class="isu-h"><span class="isu-n">${multiB() ? `<small>${esc(r.building)}</small>` : ""}${esc(r.no)}</span><span class="isu-t">${esc(r.type || "")}${r.dong ? " · " + esc(r.dong) + "동" : ""}</span></div>
        <div class="isu-s">${s && s.stay ? (s.ask ? `<span class="chip warn">확인 필요</span>` : `<span class="chip ${STAY_CLS[s.stay] || ""}">${esc(stayName(s.stay))}</span>`) : `<span class="chip">상태 없음</span>`}${s && s.clean ? `${kindChip(s.clean)}${s.cleanFromSheet || !KIND_CLS[s.clean] ? "" : `<span class="w" style="display:inline">예상</span>`}` : ""}${s && s.flags && s.flags.length ? `<span class="chip warn" title="${esc(s.flags.join(" / "))}">확인 ${s.flags.length}</span>` : ""}</div>
        ${ts.length ? `<ul class="rtasks">${ts.slice(0, 3).map(t => `<li><a href="#${esc(st.role.toLowerCase())}" data-open="${esc(t.id)}"><span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${esc(t.title)}</a><span class="w">${esc(OPS.deptName(t.toDept))} · ${esc(t.status)}${Core.isOverdue(t) ? " · 기한 초과" : ""}</span></li>`).join("")}${ts.length > 3 ? `<li class="w">외 ${ts.length - 3}건</li>` : ""}</ul>` : `<div class="w">열린 업무 없음</div>`}
      </div>`;
    };
    const looseCard = ([k, ts]) => `<div class="isu-c loose ${ts.some(t => t.priority === "긴급") ? "hot" : ""}"><div class="isu-h"><span class="isu-n sm">${esc(k)}</span><span class="isu-t">${M ? "공용 구역·객실 미확인" : ""}</span></div><ul class="rtasks">${Core.sort(ts).map(t => `<li><a href="#${esc(st.role.toLowerCase())}" data-open="${esc(t.id)}"><span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${esc(t.title)}</a><span class="w">${esc(OPS.deptName(t.toDept))} · ${esc(t.status)}</span></li>`).join("")}</ul></div>`;
    const looseArr = Array.from(loose.entries()).filter(([k]) => !q || k.startsWith(q)).sort((a, b) => cmpKey(urgencyKey(a[1]), urgencyKey(b[1])));
    const src = d && d.src ? [d.src.reservation ? `예약표 ${hm(d.src.reservation.at)}` : "", d.src.clean ? `청소표 ${hm(d.src.clean.at)}` : ""].filter(Boolean).join(" · ") : "";
    return `<section class="card">
      <h2>객실 현황</h2>
      <p class="sub">열린 업무를 객실별로 묶었습니다. 긴급·기한 초과·오래된 순. 보기 전용이며 처리는 각 부서 화면에서 합니다.</p>
      <div class="rbar">
        <input id="rq" type="search" inputmode="numeric" placeholder="호수 검색" value="${esc(st.rq)}" aria-label="호수 검색">
        <div class="chips dates">${dateChips.map(x => `<button type="button" data-rdate="${esc(x)}" aria-pressed="${x === st.rdate}">${esc(x.slice(5).replace("-", "/"))}${x === OPS.ymd(Date.now()) ? " 오늘" : ""}</button>`).join("")}</div>
        ${bPick(() => `<div class="chips">${rbList(M).map(b => `<button type="button" data-rb="${esc(b.id)}" aria-pressed="${b.id === st.rb}">${esc(b.name)}</button>`).join("")}</div>`)}
      </div>
      <div class="rbar">
        <label class="tg"><input type="checkbox" id="rOnly" ${st.rOnly ? "checked" : ""}> 업무 있는 객실만</label>
        <label class="tg"><input type="checkbox" id="rHide" ${st.rHide ? "checked" : ""}> 청소·점검 업무 숨김</label>
        ${sum ? `<span class="sums">${sum}</span>` : ""}
      </div>
      ${src ? `<p class="sub">${esc(st.rdate)} 상태 출처: ${esc(src)}. 청소 유형 옆 "예상"은 예약표로 계산한 값이고, 청소표를 올리면 실제 값으로 바뀝니다.</p>` : M ? `<p class="sub">${esc(st.rdate)} 상태가 없습니다. 그날 기준 예약표나 청소표를 올려 주십시오.</p>` : ""}
      ${!M ? `<div class="empty">아직 객실 목록이 없습니다. 관리자 역할의 설정 탭에서 예약표를 올리거나 객실을 직접 등록하면 만들어집니다. 그 전에는 업무를 적힌 객실 표기대로 묶습니다.</div>` : ""}
      <div class="rgrid">${looseArr.map(looseCard).join("")}${M ? ids.map(card).join("") : ""}</div>
      ${M && !ids.length && !looseArr.length ? `<div class="empty">${q ? "해당 호수가 없습니다." : "열린 업무가 있는 객실이 없습니다."}</div>` : ""}
    </section>
`;
  }

  // 암호 입력 창(브라우저 기본 prompt는 막혀 있어 직접 만든다)
  function askPassword(name) {
    return new Promise(res => {
      const dlg = $("dlg");
      st.openId = null;
      $("dlgBody").innerHTML = `<h3>암호가 걸린 파일</h3><p class="meta">${esc(name)}</p><form id="pwForm" class="cmt"><input id="pwIn" type="password" autocomplete="off" placeholder="파일 암호" aria-label="파일 암호"><button class="btn main" type="submit">열기</button></form><button type="button" class="btn" id="pwCancel">취소</button>`;
      const done = v => { dlg.close(); res(v); };
      $("pwForm").addEventListener("submit", e => { e.preventDefault(); e.stopPropagation(); done($("pwIn").value); });
      $("pwCancel").addEventListener("click", () => done(""));
      // [web] 2026-12-02 Esc·바깥 닫기로 창이 닫혀도 "취소"로 끝낸다(ERR-008: 예전에는 올리기가 "읽는 중…"에서 멈추고 월 매출 올리기도 새로고침 전까지 막혔다)
      dlg.addEventListener("close", () => res(""), { once: true });
      if (!dlg.open) dlg.showModal();
      $("pwIn").focus();
    });
  }

  // [web] 2026-12-07 ERR-029 예약표 올리기 확인 창: 오늘 재실 · 퇴실이 크게 줄거나, 진행 기록이 있는 객실이 빠지면 숫자를 보여 주고 한 번 묻는다.
  //   평소(조금 바뀜)에는 묻지 않는다 → 누르는 횟수 그대로. 취소(Esc · 바깥 닫기 포함)하면 아무것도 저장하지 않는다. 세는 것은 OPS.Rooms.dayDiff 한 곳
  function askResvChange(df, name) {
    return new Promise(res => {
      const dlg = $("dlg"), M = boardM(), row = (t, k) => `<div class="${df.after[k] < df.before[k] ? "dn" : ""}"><span>${t}</span><b>${df.before[k]} → ${df.after[k]}</b></div>`;
      const lost = df.lost.map(id => { const r = M.rooms[id]; return r ? (multiB() ? r.building + " " : "") + r.no : id; });
      st.openId = null;
      $("dlgBody").innerHTML = `<h3>오늘 객실 상태가 크게 바뀝니다</h3><p class="meta">${esc(name)}</p>
        <div class="rvd">${row("재실", "stay")}${row("퇴실", "out")}${row("입실", "inn")}</div>
        ${lost.length ? `<p class="rvl"><b>오늘 진행 기록이 있는데 빠지는 객실 ${lost.length}</b><span>${esc(lost.slice(0, 12).join(" · "))}${lost.length > 12 ? " …" : ""}</span></p>` : ""}
        <p class="sub">다른 날짜나 다른 지점의 파일이 아닌지 확인해 주십시오. 취소하면 아무것도 바뀌지 않습니다.</p>
        <div class="rva"><button type="button" class="btn" id="rvNo">취소</button><button type="button" class="btn main" id="rvGo">올리기</button></div>`;
      let done = false; const end = v => { if (done) return; done = true; if (dlg.open) dlg.close(); res(v); };
      $("rvGo").addEventListener("click", () => end(true));
      $("rvNo").addEventListener("click", () => end(false));
      dlg.addEventListener("close", () => end(false), { once: true });
      if (!dlg.open) dlg.showModal();
      $("rvNo").focus();
    });
  }
  // [web] 2026-12-04 그날 객실 상태 문서는 "바꾼 칸만" 저장한다. 전에는 내 화면의 사본을 통째로 덮어써서,
  //       다른 기기가 방금 저장한 칸(연박 확정 fix:* · 청소표 담당 · 재실 요청 시간)이 내 화면에 오기 전이면 그 칸이 사라졌다.
  //       서버(ops_merge)는 맨 위 칸 단위로 합친다 → 여기서 넘기지 않은 칸은 서버 값 그대로. 합치기가 없는 저장소는 전처럼 통째 저장.
  // [2026-12-18 50명 동시 사용 점검 H3] 설정 · 기준 문서는 통째로 덮어쓰지 않는다.
  //   mergeDoc = 내 화면 사본(prev)과 다른 맨 위 칸만 서버에서 합침(ops_merge) — 다른 사람이 그사이 고친 다른 칸은 그대로 남는다. 사라진 칸은 null로.
  //   saveIfSame = "내가 본 판(expect)이 그대로일 때만" 저장(ops_merge_if) — 아니면 false(화면이 "다른 사람이 먼저 고쳤습니다"를 알림).
  //   합치기 함수가 없는 저장소(시험판 등)는 예전처럼 통째 저장. DB 변경 없음
  const sameJ = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  async function mergeDoc(c, id, prev, next) {
    const doc = Object.assign({}, next); delete doc.id;
    if (!Store.merge) { await Store.set(c, id, doc); return; }
    const old = prev || {}, p = {};
    Object.keys(doc).forEach(k => { if (!sameJ(old[k], doc[k])) p[k] = doc[k]; });
    Object.keys(old).forEach(k => { if (k !== "id" && !(k in doc) && old[k] != null) p[k] = null; });
    if (Object.keys(p).length) await Store.merge(c, id, p);
  }
  async function saveIfSame(c, id, doc, expect) {
    const d = Object.assign({}, doc); delete d.id;
    if (!Store.mergeIf) { await Store.set(c, id, d); return true; }
    try { return await Store.mergeIf(c, id, d, expect); }
    catch (e) { if (!/PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")))) throw e; await Store.set(c, id, d); return true; }
  }
  // [2026-12-18 H3 후속, 연동 4 확인] 객실 기준(property main)은 예약표 연동 서버가 최대 10분마다 통째로 바꾼다.
  //   화면 사본(st.master)이 마지막 연동보다 오래되면, 내가 고친 칸(rooms · layouts)이 연동이 바꾼 타입 · 숨긴 행 · 새 방을 옛 값으로 되돌린다.
  //   saveMaster = 저장 직전 서버 값을 다시 읽고, 내가 실제로 바꾼 것(prev → next 차이)만 그 위에 얹어 바꾼 칸만 합친다.
  //   객체 칸(rooms · layouts 등)은 한 단계 안(방 하나 · 동 하나)까지 비교한다 — 내가 안 건드린 방은 서버 값 그대로.
  function rebaseOn(fresh, prev, next) {
    const out = Object.assign({}, fresh || {}), P = prev || {}, isObj = v => v && typeof v === "object" && !Array.isArray(v);
    delete out.id;
    new Set(Object.keys(P).concat(Object.keys(next || {}))).forEach(k => {
      if (k === "id" || sameJ(P[k], next[k])) return;   // 내가 안 바꾼 칸 = 서버 값
      if (!(k in next)) { delete out[k]; return; }
      if (isObj(P[k]) && isObj(next[k]) && isObj(out[k])) {
        const o = Object.assign({}, out[k]);
        new Set(Object.keys(P[k]).concat(Object.keys(next[k]))).forEach(j => { if (sameJ(P[k][j], next[k][j])) return; if (!(j in next[k])) delete o[j]; else o[j] = next[k][j]; });
        out[k] = o;
      } else out[k] = next[k];
    });
    return out;
  }
  OPS.rebaseOn = rebaseOn;   // 시험용(순수 함수)
  async function saveMaster(prev, next) {
    let fresh = null;
    try { fresh = await Store.get(COL.property, "main"); } catch (e) { fresh = null; }
    const doc = fresh ? rebaseOn(fresh, prev, next) : Object.assign({}, next);
    delete doc.id;
    await mergeDoc(COL.property, "main", fresh || prev, doc);
    return doc;
  }
  const FIRST_MSG = "다른 사람이 먼저 고쳤습니다. 화면에 새 값이 들어오면 확인하고 다시 저장해 주십시오(내가 고친 값은 저장되지 않았습니다).";
  async function saveDay(T, prev, patch) {
    if (Store.merge) await Store.merge(COL.roomDays, T, patch);
    else { const doc = Object.assign({}, prev, patch); delete doc.id; await Store.set(COL.roomDays, T, doc); }
    const doc = Object.assign({}, st.days[T] || prev, patch); delete doc.id;   // 저장하는 사이 들어온 다른 칸(실시간)은 그대로 둔다
    return doc;
  }
  async function importFiles(files, onlyResv) {
    const say = t => { st.rMsg = t; const m = $("rMsg"); if (m) m.textContent = t; };
    const msgs = [];
    let resv = null; const cleans = [];
    for (const f of files) {
      say(f.name + " 읽는 중… 큰 예약표는 수십 초 걸릴 수 있습니다.");
      await new Promise(r => setTimeout(r, 30));
      try {
        const r = await OPS.Rooms.readFile(f, askPassword, { styles: salesOk() });
        if (r.kind === "reservation") resv = r;
        else if (onlyResv) msgs.push(`${f.name}: 청소표로 보입니다. 여기에는 예약표를 올려 주십시오.`);
        else cleans.push(r);
      } catch (e) { msgs.push(e.message || String(e)); }
    }
    const now = Date.now();
    try {
      // 청소표의 객실구분을 먼저 모은다
      const bm = OPS.Rooms.bmapOf(st.master);
      const cl = cleans.map(c => Object.assign({ fileName: c.fileName }, OPS.Rooms.cleanFrom(c.learned, bm)));
      const lm = { main: {}, annex: {} };
      cl.forEach(c => ["main", "annex"].forEach(b => Object.assign(lm[b], (c.master || {})[b] || {})));
      let M = st.master ? JSON.parse(JSON.stringify(st.master)) : null;
      const M0 = M ? JSON.parse(JSON.stringify(M)) : null;   // H3: 저장 때 이것과 다른 칸만 보낸다
      if (resv) {   // [web] 2026-12-07 ERR-029 저장하기 전에 오늘 상태가 얼마나 바뀌는지 본다
        const T0 = OPS.ymd(now), cur0 = (st.days[T0] || {}).rooms;
        if (cur0) {
          const busy = st.rdate === T0 ? Object.keys(st.svc || {}).filter(id => { const v = st.svc[id]; return v && (v.co || v.start || v.cleaned || v.done); }) : [];
          const df = OPS.Rooms.dayDiff(cur0, OPS.Rooms.dayFrom(resv.stays, T0, lm, bm, cleanHistory(cl, bm), stayBreaks()), busy);
          if (df.big || df.lost.length) {
            say("확인을 기다리는 중…");
            if (!(await askResvChange(df, resv.fileName))) { msgs.push(`예약표 ${resv.fileName}: 올리기를 취소했습니다. 바뀐 것은 없습니다.`); resv = null; }
          }
        }
      }
      if (resv) {
        const before = new Set(Object.keys((M && M.rooms) || {}));
        const m = OPS.Rooms.masterFrom(resv.stays, lm, M);
        const addedN = Object.keys(m.rooms).filter(id => !before.has(id)).length;
        M = Object.assign({}, M || {}, m, { src: Object.assign({}, (M && M.src) || {}, { reservation: { file: resv.fileName, at: now } }), updatedAt: now });
        const today = OPS.ymd(now);
        const brk = stayBreaks();   // [web] 2026-12-04 "실제 퇴실"로 확정한 칸은 끊어 읽는다(다시 올려도 확정 유지)
        for (let i = 0; i < 2; i++) {   // 당일 기준 + 내일(예정)
          const T = OPS.Rooms.addDays(today, i);
          const prev = st.days[T] || {};
          st.days[T] = await saveDay(T, prev, { date: T, rooms: OPS.Rooms.dayFrom(resv.stays, T, lm, bm, cleanHistory(cl, bm), brk), src: Object.assign({}, prev.src || {}, { reservation: { file: resv.fileName, at: now } }) });
        }
        // 객실별 투숙 기간(지난 30일 ~ 앞으로 90일). 방을 눌렀을 때 "며칠~며칠" 표시용
        const sFrom = OPS.Rooms.addDays(today, -30), sTo = OPS.Rooms.addDays(today, 90);
        await Store.set(COL.stayIndex, "main", { from: sFrom, to: sTo, at: now, file: resv.fileName, borders: !!resv.borders, rooms: OPS.Rooms.spansFrom(resv.stays, bm, sFrom, sTo) });
        // 직접 추가한 예약 중 예약표에 들어온 것은 지운다(중복 방지)
        const rc = OPS.Stays.reconcile(st.manual, (rid, d) => baseState(rid, d), today, OPS.Rooms.addDays(today, 1));
        for (const x of rc.drop) { try { await Store.remove(COL.manualStays, x.m.id); } catch (e) {} }
        const dropIds = new Set(rc.drop.map(x => x.m.id)); st.manual = st.manual.filter(m => !dropIds.has(m.id));
        const diffs = rc.drop.filter(x => x.diff).map(x => `${x.m.no}호 ${x.m.nights}박→${x.diff}박`);
        const rcMsg = rc.drop.length ? ` 직접 추가 예약 ${rc.drop.length}건은 예약표에 들어와 정리했습니다${diffs.length ? `(박수 다름, 예약표 기준: ${diffs.join(", ")})` : ""}.` : "";
        const keepMsg = rc.keep.length ? ` 예약표에 없는 직접 추가 예약 ${rc.keep.length}건(${rc.keep.map(m => m.no + "호").join(", ")})은 그대로 둡니다.` : "";
        const td = st.days[today].rooms || {}, inH = Object.values(td).filter(x => x.stay === "연박" || x.stay === "퇴실" || x.stay === "퇴실·입실").length;
        msgs.push(`예약표 ${resv.fileName}: 오늘 기준 반영(내일은 예정). 어젯밤 투숙 ${inH}실 전부 포함(입실일과 무관).${rcMsg}${keepMsg} 객실 목록은 기존 ${before.size}실 유지${addedN ? `, 예약표에만 있던 ${addedN}실 추가` : ""}${resv.borders ? "" : " (월 경계 표시를 읽지 못해 월말·월초 연박 판정이 덜 정확할 수 있음)"}`);
      } else if (M && cl.length) {
        const inv = {}; Object.keys(bm).forEach(k => { inv[bm[k]] = k; });
        Object.keys(M.rooms).forEach(id => { const r = M.rooms[id]; const x = (lm[inv[r.b] || r.b] || {})[r.no]; if (x && x.label) r.type = x.label; });
      }
      for (const c of cl) {
        if (!c.date) { msgs.push(`${c.fileName}: 청소표 날짜를 찾지 못했습니다.`); continue; }
        const prev = st.days[c.date] || {};
        const na = Object.keys(c.assign || {}).length, nq = Object.keys(c.requests || {}).length;
        // [web] 2026-12-18 0060(결정 197): 파일로 올려도 요청 시간이 바뀐(지워진) 방은 그 시각을 requestsAt에 남긴다(연동과 같은 뜻) · 메모 있음(194)은 파일 값 그대로
        const rqAt = Object.assign({}, prev.requestsAt || {}), pq = prev.requests || {}, nq0 = c.requests || {}, qk = r => r ? r.from + "~" + r.to : "";
        new Set(Object.keys(pq).concat(Object.keys(nq0))).forEach(id => { if (qk(pq[id]) !== qk(nq0[id])) rqAt[id] = now; });
        st.days[c.date] = await saveDay(c.date, prev, Object.assign({ date: c.date, cleanSheet: c.kinds, src: Object.assign({}, prev.src || {}, { clean: { file: c.fileName, at: now } }) }, na ? { assign: c.assign } : {}, { requests: nq0, requestsAt: rqAt, memoFlag: c.memoFlag || {} }, Object.keys(c.types || {}).length ? { cleanType: c.types } : {}));   // [web] 담당 · 재실 요청 시간(청소표) · 객실구분(0051, 결정 115)
        let rsMsg = "";
        if (na) { const rs = await asgSheetReset(c.date, c.assign); if (rs.n || rs.keep.length) rsMsg = ` · OPS에서 바꾼 담당 ${rs.n}실을 청소표대로 되돌림${rs.keep.length ? `(이미 시작한 ${rs.keep.length}실은 그대로)` : ""}`; }
        msgs.push(`청소표 ${c.fileName}: ${c.date} ${Object.keys(c.kinds).length}실 청소 유형${na ? ` · 담당 ${na}실(${new Set(Object.values(c.assign).flatMap(splitNames)).size}명)` : " · 담당 칸 비어 있음"}${nq ? ` · 재실 요청 시간 ${nq}실` : ""}${rsMsg}`);
        if (!st.days[st.rdate]) st.rdate = c.date;
      }
      if ((resv || cleans.length) && OPS.Guest && OPS.Guest.can()) {   // [web] 2026-12-08 0028 예약자 정보: 서버 함수로만(이 기기 · 객실 문서 · 로그에 안 남김)
        const T0 = OPS.ymd(now), gFrom = T0, gTo = OPS.Rooms.addDays(T0, 7);   // 지금 묵는 손님 + 7일 안에 올 손님만
        try {
          const parts = [];
          if (resv) { const r = await OPS.Guest.putMany(OPS.Rooms.guestRows(resv.stays, bm, gFrom, gTo), "resv"); parts.push(`예약표 ${r.ok}건`); }
          const sp = resv ? OPS.Rooms.spansFrom(resv.stays, bm, OPS.Rooms.addDays(T0, -30), gTo) : (st.stayIdx && st.stayIdx.rooms) || {};
          const cr = [].concat(...cleans.map(c => OPS.Rooms.guestFromClean(c.learned, bm, sp)));
          if (cr.length) { const r = await OPS.Guest.putMany(cr, "clean"); parts.push(`청소표 연락처 ${r.ok}건`); }
          if (parts.length) msgs.push(`예약자 정보 ${parts.join(" · ")} 저장(프론트 · 관리만 봄)`);
        } catch (e) { if (!e.off) msgs.push("예약자 정보 저장 안 됨: " + (e.message || "다시 올려 주십시오")); }
      }
      if (resv && resv.wb && salesOk()) {   // [web] 2026-12-02 월정산: 같은 예약표로 월 매출(플랫폼 + 기타 결제)
        const noHid = {}; ["main", "annex"].forEach(b => { const h = resv.hidden && resv.hidden[b]; noHid[b] = !resv.hidden ? "unread" : h && h.skip ? h.skip : ""; });   // [web] 2026-12-04 믿을 수 없는 숨김은 매출에서도 빼지 않는다(객실 목록과 같은 판단)
        try { const sv = await slSave(OPS.Sales.fromWorkbook(resv.wb, window.XLSX, { noHid }), resv.fileName); if (sv.n) msgs.push(`월 매출 ${sv.n}개월 갱신(월정산·특이사항 화면)${slHidText(sv.hid)}${slChgText(sv.chg)}`); }
        catch (e) { msgs.push("월 매출 계산 실패: " + eWhy(e)); }
      }
      if (M && (resv || cl.length)) { M = await saveMaster(M0, M); st.master = M; computeNS(); }   // H3: 서버 값 위에 바꾼 칸만
      if (resv && M) {   // [web] 2026-12-04 숨긴 행: 무엇을 판매 객실에서 뺐는지, 현장 화면에서도 빠지는 호수는 어디인지 알린다(못 읽었으면 그렇다고)
        const H = resv.hidden, BN = OPS.Rooms.BNAME;
        if (!H) msgs.push("예약표의 숨긴 행 표시를 읽지 못해 전에 반영된 상태를 그대로 둡니다.");
        else ["main", "annex"].forEach(src => { const h = H[src]; if (!h) return;
          if (h.skip) { msgs.push(`${BN[src]} 시트는 ${h.skip === "filter" ? "걸러 보기(필터)가 켜진 채 저장되어" : `객실 줄이 ${h.nos.length}개나 숨겨져 있어`} 숨긴 행을 반영하지 않았습니다(전 상태 유지). ${h.skip === "filter" ? "필터를 끄고" : "숨긴 행을 확인한 뒤"} 저장한 파일을 다시 올려 주십시오.`); return; }
          if (!h.nos.length) return;
          const idle = h.nos.filter(no => hidIdle(OPS.Rooms.roomId(bm[src], no)) && !exclOf(OPS.Rooms.roomId(bm[src], no)));
          msgs.push(`${BN[src]} 숨긴 행 ${h.nos.length}실(${h.nos.join("·")}호)은 판매 객실 수 · 매출에서 뺍니다${idle.length ? ` · 투숙이 없는 ${idle.join("·")}호는 운영판 · 청소 목록에서도 뺍니다(투숙이 생기면 다시 나옵니다)` : ""}`); });
        // [web] 2026-12-04 운영 제외 객실에 투숙이 적혀 있으면 알린다(자동으로 되살리지 않는다 — 등록한 사람이 판단)
        const td = (st.days[OPS.ymd(now)] || {}).rooms || {}, exIn = Object.keys(st.excl || {}).filter(id => M.rooms[id] && td[id] && td[id].stay && td[id].stay !== "공실");
        if (exIn.length) msgs.push(`! 운영 제외로 등록한 ${exIn.map(id => (multiB() ? (M.rooms[id].building || "") + " " : "") + M.rooms[id].no + "호").join(" · ")}에 오늘 투숙이 적혀 있습니다. 화면에는 나오지 않습니다. 다시 운영하는 객실이면 SYSTEM OWNER가 설정의 "운영 제외 객실"에서 해제해 주십시오.`);
      }
    } catch (e) { msgs.push("저장 실패: " + eWhy(e)); }
    say(msgs.join(" / ") || "읽은 파일이 없습니다.");
    if (!$("rMsg")) st.dropMsg = { text: st.rMsg, at: Date.now() };
    render();
  }

  // ---------- 끌어다 놓기(v0.17) ----------
  // 화면 어디에 놓아도 예약표가 반영된다. 올릴 수 있는 사람은 버튼과 같다(프론트·관리자). 설정 화면에서는 청소표도 받는다.
  const canDrop = () => st.role === "FO" || OPS.isMgr(st.role);
  // 2026-12-08 대표 결정 37: 청소표는 키핑 부서장이 올린다(DB 규칙 0040 뒤). 그 전까지 프론트가 대신 올린다 → 프론트 · 관리자 화면에서 청소표도 받는다(서버 규칙 0032가 이미 허용)
  const cleanOk = () => st.role === "FO" || OPS.isMgr(st.role);
  const XL = /\.(xlsx|xlsm)$/i;
  let dragDepth = 0;
  const hasFiles = e => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files"));
  function dropShow(on) {
    const d = $("dropzone"); if (!d) return;
    if (st.locked) on = false;
    if (!on) { d.hidden = true; return; }
    const ok = canDrop();
    d.className = "dropzone " + (ok ? "ok" : "no");
    d.innerHTML = ok
      ? `<div><b>여기에 놓으면 예약표·청소표가 반영됩니다</b><span>.xlsx · 여러 개 가능 · 오늘 기준(내일은 예정)으로 계산 · ${st.store === "db" ? "모든 기기에 바로 공유됩니다" : "지금은 공유 DB에 연결되지 않아 이 기기에만 저장됩니다"}</span></div>`
      : `<div><b>예약표는 프론트·관리자만 올릴 수 있습니다</b><span>지금 부서: ${esc(OPS.deptName(st.role))}. 놓아도 반영되지 않습니다.</span></div>`;
    d.hidden = false;
  }
  window.addEventListener("dragenter", e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; dropShow(true); });
  window.addEventListener("dragover", e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = canDrop() ? "copy" : "none"; });
  window.addEventListener("dragleave", e => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropShow(false); });
  window.addEventListener("drop", e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; dropShow(false);   // 브라우저가 파일을 새 창으로 여는 것을 막는다
    if (st.locked) return;
    if (!canDrop()) { st.dropMsg = { text: "예약표는 프론트·관리자 부서에서만 올릴 수 있습니다. 메뉴에서 부서를 바꾼 뒤 다시 놓아 주십시오.", at: Date.now(), err: true }; render(); return; }
    const files = Array.from(e.dataTransfer.files || []);
    const xl = files.filter(f => XL.test(f.name)), other = files.filter(f => !XL.test(f.name));
    if (!xl.length) { st.dropMsg = { text: `엑셀 파일(.xlsx)이 아닙니다: ${other.map(f => f.name).join(", ")}`, at: Date.now(), err: true }; render(); return; }
    if (other.length) st.dropSkip = other.map(f => f.name).join(", ");
    if (st.tab === "naudit" && OPS.isMgr(st.role)) { slRead(xl); return; }   // [web] 월정산 화면: 월 매출만 반영
    importFiles(xl, !cleanOk()).then(() => {
      if (st.dropSkip) { const t = ` / 엑셀이 아니라 건너뜀: ${st.dropSkip}`; st.dropSkip = ""; if (st.dropMsg) st.dropMsg.text += t; else { st.rMsg += t; const m = $("rMsg"); if (m) m.textContent = st.rMsg; } render(); }
    });
  });
  function dropMsgHtml() {
    const m = st.dropMsg; if (!m) return "";
    return `<div class="dropmsg ${m.err ? "err" : ""}" role="status"><span>${m.err ? "" : "파일 반영 결과 · " + esc(hm(m.at).split(" ")[1]) + " · "}${esc(m.text)}</span><button type="button" class="x" id="dropMsgX" aria-label="닫기">×</button></div>`;
  }

  // 날짜 칩: 오늘(당일 기준) + 내일(예정) + 지금 고른 날짜
  function weekChips() {
    const t = OPS.ymd(Date.now());
    const list = [t, OPS.Rooms.addDays(t, 1)];
    if (!list.includes(st.rdate)) list.unshift(st.rdate);
    return list;
  }

  // ---------- 객실판(메인) ----------
  // 객실 목록이 아직 없을 때 보여 주는 예시 객실(저장하지 않음)
  const DEMO = (() => {
    const rooms = {};
    ["3", "4", "5"].forEach(f => { for (let i = 1; i <= 18; i++) { const no = f + String(i).padStart(2, "0"); rooms["demo-" + no] = { b: "demo", building: "예시동", no, dong: i <= 14 ? "A" : "B", type: "" }; } });
    return { buildings: [{ id: "demo", name: "예시동" }], rooms, demo: true };
  })();
  // [web] 2026-12-04 숨긴 행 규칙(대표 결정): 예약표에서 숨긴 행의 호수(rooms[id].hid)는
  //   - 투숙이 있으면 현장 화면(현황판 · 청소 목록 · 재실 요청 · 7일 점검)에 그대로 보인다(구분만 "비판매" — 판매 객실 수 · 오늘 밤 공실 · 점유율에서는 뺀다)
  //   - 투숙이 없으면 현장 화면에서 뺀다. 객실 목록(저장된 자료)은 그대로 두고 화면에서만 거른다 → 기록은 남고, 다시 투숙이 생기면 저절로 돌아온다
  //   - 타입이 창고 · 판매불가인 호수는 전처럼 "비판매" 줄에 둔다(여기서 빼지 않는다)
  // 남는 조건(hidLive): 보는 날짜에 투숙 중 · 어제 나갔거나 앞으로 투숙 예정(예약표 반영 기간 안) · 그날 청소 기록이 있음 · 열린 업무가 있음
  function hidLive(id) {
    const s = roomState(id, st.rdate); if (s && s.stay && s.stay !== "공실") return true;
    const t = OPS.Stays.dayN(st.rdate); if (roomSpans(id).some(x => OPS.Stays.dayN(x.co) >= t - 1)) return true;
    if (st.svc && st.svc[id]) return true;
    return st.tasks.some(k => Core.isOpen(k) && OPS.Rooms.resolve(k, st.master) === id);
  }
  // [web] 2026-12-04 운영 제외 객실(대표 결정 · 축소안): 우리가 운영하지 않게 된 호수를 SYSTEM OWNER가 설정에 등록한다(settings/main의 excl 칸).
  //   - 객실 목록(저장된 자료) · 지난 기록 · 매출은 건드리지 않는다. 화면에 보여 줄 때와 객실 수를 셀 때만 뺀다 → 해제하면 바로 돌아온다
  //   - 숨긴 행 규칙과 달리 투숙이 적혀 있어도 뺀다(예약표의 숨김이 풀려도 흔들리지 않게). 그 대신 올리기 결과에 "운영 제외인데 투숙이 적혀 있음"을 알린다
  const exclOf = id => (st.excl && st.excl[id]) || null;
  const exclOk = () => OPS.Auth ? !!OPS.Auth.owner : OPS.isMgr(st.role);   // 서버 규칙과 같은 기준: 설정의 이 칸은 SYSTEM OWNER만 저장
  let bmMemo = null;
  const boardM = () => {
    const M = st.master;
    if (!(M && M.rooms && Object.keys(M.rooms).length)) return DEMO;
    if (bmMemo && bmMemo.M === M && bmMemo.rd === st.rdate && bmMemo.day === st.days[st.rdate] && bmMemo.idx === st.stayIdx && bmMemo.man === st.manual && bmMemo.svc === st.svc && bmMemo.tasks === st.tasks && bmMemo.nt === st.tasks.length && bmMemo.ex === st.excl) return bmMemo.out;
    const drop = new Set(Object.keys(M.rooms).filter(id => exclOf(id) || (M.rooms[id].hid && !NS_TYPE.test(String(M.rooms[id].type || "")) && !hidLive(id))));
    const out = drop.size ? Object.assign({}, M, { rooms: Object.fromEntries(Object.entries(M.rooms).filter(([id]) => !drop.has(id))) }) : M;
    bmMemo = { M, rd: st.rdate, day: st.days[st.rdate], idx: st.stayIdx, man: st.manual, svc: st.svc, tasks: st.tasks, nt: st.tasks.length, ex: st.excl, out };
    return out;
  };
  const hidIdle = id => !!(st.master && st.master.rooms && st.master.rooms[id] && !boardM().rooms[id]);   // 숨긴 행 + 투숙 없음 → 현장 화면에서 뺀 호수
  const STAY_SHORT = { "퇴실": "퇴실", "퇴실·입실": "퇴실→입실", "입실": "입실", "연박": "재실", "공실": "공실" };   // [web] 2026-12-03 "퇴·입"은 "퇴실이냐 입실이냐"로 읽혀 순서가 보이게 화살표로(저장 값 "퇴실·입실"은 그대로)
  // [web] 단어 통일(화면 표기만, 저장 값은 그대로): 연박 → 재실. 청소 유형은 2026-12-05부터 청소표 단어 그대로(객실청소 · 전체재실 · 재실청소) — 아래 KIND_CLS
  // [web] 2026-12-03 층·건물 배치도는 칸이 좁아(46~57px) "퇴실→입실"이 넘쳐 옆 방과 겹친다 → 그 두 그림만 짧게(화살표로 순서는 유지)
  const STAY_NAME = { "연박": "재실", "퇴실·입실": "퇴실→입실" };
  const stayName = v => STAY_NAME[v] || v || "";
  // [web] 2026-12-04 칸 글자 정리(화면 표기만, 저장 값 그대로): 칸 한 줄 = 상태 한 단어 + 시간.
  //   · 성함이 다른 연박(확정 전) = "확인 필요" · 당일 입실 방은 진행형: "오늘 입실"(기호 ⇄는 호수 옆에 이미 있음) → 입실 가능 뒤 "입실 대기"
  //   · 청소 유형은 청소가 남은 방에 색 꼬리표(2026-12-05 청소표 단어 · 색) · 청소 단계는 아래 띠 그대로 · 읽어 주는 글(aria-label)은 전체 문장 유지
  // [web] 2026-12-04 그날 밤 공실 = 원래 빈 방(공실) + 그날 나가고 들어올 예약이 없는 방(퇴실). 연장(하루 더) · 확인 필요 · 비판매 · 판매 중지는 아니다.
  //       전에는 "공실"만 세어, 만실에 가까운 날(빈 방이 전부 "퇴실")에는 팔 수 있는 방이 0으로 보였다. 직접 추가 예약 · 재업로드로 입실이 생기면 "퇴실·입실"이 되어 바로 빠진다
  const vacOf = (id, s) => !!s && !s.ask && (s.stay === "공실" || (s.stay === "퇴실" && !((st.svc[id] || {}).ext))) && !nsOf(id) && !oooOf(id);
  // [web] 2026-12-04 "오늘 밤 공실"(팔 수 있는 방)은 프론트가 확인하는 일 → 프론트 · 관리 화면에만 보인다. 키핑 · 시설 화면은 전과 같다(칸 글자 "퇴실", 분류 "공실").
  //       화면 표시만 가르는 것이고 권한 장치가 아니다(객실 상태 자료는 모든 부서가 읽는다). 표시하는 곳은 모두 이 함수 하나를 거친다
  const showVac = () => (st.role === "FO" || OPS.isMgr(st.role)) && (!OPS.Auth || !!OPS.Auth.owner || OPS.Auth.dept === "FO" || OPS.isMgr(OPS.Auth.dept));
  const outVac = (id, s) => !!s && s.stay === "퇴실" && showVac() && vacOf(id, s);   // 나간 뒤 비는 방
  const nightVac = (id, s) => showVac() && vacOf(id, s);   // [web] 2026-12-10 객실 판 ①: 오늘 밤 비는 방(빈 방 + 들어올 예약 없이 나가는 방) — 빗금 무늬(프론트 · 관리)
  const nightLbl = () => (st.rdate === OPS.ymd(Date.now()) ? "오늘" : "이날") + " 밤 공실";
  const stayFull = (s, ov) => !s || !s.stay ? "" : s.ask ? "연박인지 퇴실인지 확인 필요" : ov ? "퇴실 · " + nightLbl() + "(들어올 예약 없음)" : stayName(s.stay);   // 설명 글·읽어 주는 글
  // [web] 2026-12-10 현황판 객실 판 ①(대표 지시 2026-12-09 14:20 · 14:33 UTC, 설계 docs/현황판-객실판-설계.md 3-1 · 3-2 · 6장 ③):
  //   판의 칸 = 손님 상태 셋만(투숙 중 · 퇴실 · 공실) + 꼬리표(오늘 입실 · 확인 필요). 청소 표기(청소 유형 · 요청 시간 · 단계 띠)는 「청소 · 재실」 표로만.
  //   기준 = 실제 행동: 퇴실 처리(co) 전 = 퇴실, 뒤 = 공실. [입실](0054)을 누르기 전까지 오늘 들어올 방은 "공실 · 입실 대기"(성함 없음 — 결정 157).
  //   공실 칸에는 점 하나: 초록 = 입실 가능(청소 · VIP 인스펙 끝남), 회색 = 아직
  // [web] 2026-12-18 결정 284("퇴실 개념 - 입실 개념 구별을 확실하게", 설계 docs/금일입실-284-설계메모.md 1장): 그날 방 상태 = 이 함수 하나.
  //   판 칸(boardSt) · 객실 창 [입실](ciBox) · 「오늘 입실」 목록(arrCard)이 모두 이것만 쓴다(원칙 4). 값:
  //   free 공실(퇴실 처리 뒤 포함) · due 퇴실 예정(퇴실 처리 전) · arrive 입실 예정 · in 투숙 중(입실 처리) · stay 투숙 중(연박 · 연장) · ask 확인 필요 · noshow 노쇼
  //   co · ext는 그날 객실 기록(x.s — 퇴실 방) 또는 roomSvc, ci · ns는 그날 roomSvc. ns(노쇼) 칸은 DB 규칙(질문 288) 전에는 쓰는 곳이 없다 → 늘 거짓
  function roomPhase(id, s, x) {
    if (!s || !s.stay) return null;
    const d = x ? (x.type === "out" ? x.s || {} : {}) : svcDay(id) || {}, co = !!d.co, ext = !!d.ext;
    if (s.ask) return "ask";
    if (s.stay === "연박" || ext) return "stay";
    if (s.stay === "퇴실") return co ? "free" : "due";
    if (s.stay === "퇴실·입실" && !co) return "due";
    if (s.stay === "입실" || s.stay === "퇴실·입실") return ciOf(id) ? "in" : nsDayOf(id) ? "noshow" : "arrive";
    return "free";
  }
  const PHASE = { free: ["free", ""], due: ["out", ""], arrive: ["free", "입실 대기"], in: ["in", ""], stay: ["in", ""], ask: ["in", "확인 필요"], noshow: ["free", "노쇼"] };
  const svcDay = id => { const d = st.svc[id]; return d && (d.date || st.rdate) === st.rdate ? d : null; };
  const nsDayOf = id => { const d = svcDay(id); return d && d.ns ? d.ns : null; };
  // [web] 2026-12-10 현황판 객실 판 ①(대표 지시 2026-12-09 14:20 · 14:33 UTC, 설계 docs/현황판-객실판-설계.md 3-1 · 3-2 · 6장 ③):
  //   판의 칸 = 손님 상태 셋만(투숙 중 · 퇴실 · 공실) + 꼬리표(입실 대기 · 확인 필요 · 노쇼). 청소 표기는 「청소 · 재실」 표로만.
  //   공실 칸에는 점 하나: 초록 = 입실 가능(청소 · VIP 인스펙 끝남), 회색 = 아직. 판정은 roomPhase(위).
  // [web] 2026-12-13 대표 결정(빨강 = 퇴실 처리 여부와 상관없이 정비 전): 글자 "퇴실"(처리 전) · "공실"(처리 뒤)로 구분
  function boardSt(id, s, x) {
    const p = roomPhase(id, s, x); if (!p) return null;
    const vipWait = vipDoc(id) && !((st.svc[id] || {}).vipOk);
    const ready = !vipWait && (x ? !!(x.s && x.s.done) || (x.type !== "out" && !OPS.Svc.hkTodo(x)) : true);
    const k = PHASE[p][0];
    return { k, w: BS_WORD[k], tag: PHASE[p][1], p, ready: k === "free" || k === "out" ? ready : null };
  }
  const ciOf = id => { const d = st.svc[id]; return d && d.ci && (d.date || st.rdate) === st.rdate ? d.ci : null; };   // 그날 [입실] 기록(roomSvc ci)
  // 판 성함(0054 guest_board): 프론트 · 관리 · OWNER 개인 계정만(키핑 · 시설 · 공용 PIN은 부르지도 않음), 투숙 중 = 들어온 손님 · 퇴실 = 나가는 손님. 0054가 없는 서버면 성함 자리만 없음
  //   2026-12-14: 한 방 · 같은 날 서로 다른 손님 줄이 둘 이상이면(예약표에서 바뀐 옛 줄이 남음) 이름 대신 "예약표 확인" — 틀린 이름을 보이지 않는다
  const bsName = (id, bs) => { if (!bs || bs.k === "free" || !OPS.Guest || !OPS.Guest.can()) return ""; const B = OPS.Guest.board(st.rdate), m = B && B.map && B.map[id]; return m && m.dup && m.dup[bs.k] ? GUEST_DUP : (m && m[bs.k]) || ""; };
  const GUEST_DUP = "예약표 확인";
  const guestDup = id => { if (!OPS.Guest || !OPS.Guest.can() || !OPS.Guest.board) return false; const B = OPS.Guest.board(st.rdate), m = B && B.map && B.map[id]; return !!(m && m.dup); };
  // 칸에 넣는 이름(6장 ①, 대표 정정 14:34 UTC "한국이름은 다보이게 영문이 길면 뭐 성만따서"): 한국 이름 전부 · 긴 영문은 성(쉼표 앞, 없으면 마지막 낱말) · 그래도 길면 CSS가 … 로 자름
  const bsNameFit = n => { n = String(n || "").trim(); if (!n || /[가-힣]/.test(n) || n.length <= 12) return n; const c = n.indexOf(","); return c > 0 ? n.slice(0, c).trim() : n.split(/\s+/).pop(); };
  const BS_WORD = { in: "투숙 중", out: "퇴실", free: "공실" }, BS_TINY = { in: "투숙", out: "퇴실", free: "공실" };
  const bsTiny = b => b.tag === "확인 필요" ? "확인" : BS_TINY[b.k];   // 좁은 칸(층 · 건물 배치도): 확정 전 객실은 "확인"
  // [web] 2026-12-13 대표 지시(Ops 6기 전달, 원문 "퇴실 o 은 진짜 아닌거같아"): 퇴실(처리 전) 칸에는 동그라미를 그리지 않는다 — 빨강 · 글자 "퇴실" · 빗금으로 충분
  const bsDot = b => b && b.ready != null && b.k !== "out" ? `<i class="bsd ${b.ready ? "ok" : "no"}" title="${b.ready ? "입실 가능" : "청소 · 인스펙 전"}" aria-hidden="true"></i>` : "";
  // [web] 2026-12-05 청소 유형 = 현장 청소표와 같은 단어 · 같은 색(대표 결정). 2026-11-26의 "퇴실 청소 · 전체 청소 · 일반 청소" 표기를 되돌렸다(저장 값은 처음부터 청소표 값이라 데이터는 그대로).
  //   색은 web.css의 .kd.out #CFE2F3 · .kd.full #00FFFF · .kd.lite #F7CAAC(검정 굵은 글자, 어두운 화면도 같은 색). 색만으로 구분하지 않도록 단어를 항상 같이 쓴다.
  //   past = 오늘 청소가 끝났거나 없는 방(완료 · 연장 · 청소 X): 색을 채우지 않고 테두리만 → 청소 단계 색(재실 청소 완료 파랑 · 입실 가능 초록)과 한 줄에서 헷갈리지 않는다. 현황판 칸에서는 아예 붙이지 않는다
  const KIND_CLS = { "객실청소": ["out", "퇴실한 객실 청소(청소표의 객실청소)"], "전체재실": ["full", "재실 · 침구·욕실·바닥까지 전체"], "재실청소": ["lite", "재실 · 쓰레기·수건·정리"] };
  const kindName = v => v || "";
  // [web] 2026-12-07 화면 글자만: 청소표의 "객실청소"는 화면에 "퇴실 청소"로 보인다(대표 결정 12-07 · Ops 전달). 저장 값 · 청소표 단어 · 색은 그대로
  const KIND_LABEL = { "객실청소": "퇴실 청소" };
  const kindLabel = k => KIND_LABEL[k] || k || "";
  const kindChip = (k, past) => KIND_CLS[k] ? `<span class="kd ${KIND_CLS[k][0]}${past ? " past" : ""}" title="${KIND_CLS[k][1]}">${esc(kindLabel(k))}</span>` : esc(k || "");
  const kindPast = x => !!(x && x.s && (x.s.done || x.s.ext || (x.type === "stay" && x.s.reply && x.s.reply.type === "refuse")));
  const kChip = x => x ? kindChip(x.kind, kindPast(x)) : "";
  // 요청 글에서 맨 앞의 청소 유형 단어는 뺀다(줄 앞의 색 꼬리표와 같은 말을 두 번 적지 않는다). "전체재실 + 수건 교체"처럼 다른 요청과 묶인 글은 그대로
  const reqTail = x => { const t = OPS.Svc.reqText(x); return !x || !KIND_CLS[x.kind] ? t : t === x.kind ? "" : t.startsWith(x.kind + " · ") ? t.slice(x.kind.length + 3) : t; };
  const NOTE_DEPTS = ["FO", "HK", "FM"];
  const floorOf = no => (no.length > 2 ? no.slice(0, -2) : "0");
  function roomTasks(M) {
    const by = new Map();
    st.tasks.forEach(t => {
      if (!Core.isOpen(t)) return;
      const id = OPS.Rooms.resolve(t, M);
      if (!id) return;
      if (!by.has(id)) by.set(id, []);
      by.get(id).push(t);
    });
    return by;
  }
  function hasNote(id) { const n = st.notes[id]; return !!(n && NOTE_DEPTS.some(d => n[d] && n[d].text)); }

  const SV_SHORT = { "VIP 인스펙 대기": "VIP 인스펙", "입실 가능": "입실 가능", "인스펙 대기": "인스펙 대기", "청소 중": "청소 중", "퇴실 완료·청소 대기": "청소 대기", "손님 아직 있음": "손님 아직 있음", "연장·청소 없음": "연장", "퇴실 전": "", "발송 전": "", "회신 대기": "", "요청 없음": "", "시간 확정": "재실 청소", "쓰레기·수건만": "요청만", "청소 없음": "청소 X", "무응답·청소 없음": "무응답", "완료": "청소 완료", "청소 완료": "청소 완료" };
  // 반영 상태: 실시간 연결인지, 마지막으로 바뀐 내용을 언제 받았는지, 저장 중인지
  function liveLine() {
    const db = Store.backend && st.store === "db";
    const f = dayDoc(st.rdate), r = f && f.src && f.src.reservation;
    const recv = st.lastRecv ? hm(st.lastRecv).split(" ")[1] : "";
    return `<p class="live ${db ? "on" : "off"}"><i aria-hidden="true"></i>${db ? `${st.readOnly ? "보기 전용(저장 안 됨) · " : ""}실시간 반영 중${recv ? ` · 마지막 변경 ${esc(recv)}` : ""}` : "이 기기에만 저장(다른 기기와 공유 안 됨)"}${st.saving ? " · 저장 중…" : st.lastSaved ? ` · 내 저장 ${esc(hm(st.lastSaved).split(" ")[1])}` : ""}${st.saveErr ? ` · <span class="warnt">저장 실패: ${esc(st.saveErr)}</span>` : ""}${r ? ` · 숙박 상태는 예약표 ${esc(hm(r.at))} 기준` : ""}</p>`;
  }

  // 공유 DB 연결 상태 안내(v0.18). 왜 안 열렸는지 기기 상황별로 말하고, 할 일을 순서대로 보인다
  const SHARE_URL = "https://claude.ai/artifact/Xyoi3xDnSBmPDBi1dHPMNw";
  const inApp = () => {
    const ua = navigator.userAgent || "";
    if (/KAKAOTALK/i.test(ua)) return "카카오톡";
    if (/NAVER\(inapp/i.test(ua)) return "네이버 앱";
    if (/\bLine\//i.test(ua)) return "라인";
    if (/Instagram/i.test(ua)) return "인스타그램";
    if (/FBAN|FBAV/i.test(ua)) return "페이스북";
    if (/BAND\//i.test(ua)) return "밴드";
    if (/DaumApps/i.test(ua)) return "다음 앱";
    return "";
  };
  const copyBox = () => `<div class="copyrow"><input type="text" id="connUrl" readonly value="${SHARE_URL}" aria-label="이 시스템 링크"><button type="button" class="btn" id="connCopy">링크 복사</button></div>`;
  function connBanner() {
    const c = $("conn"); if (!c) return;
    if (st.store === "db" && !st.readOnly) { c.hidden = true; c.innerHTML = ""; return; }
    c.hidden = false;
    if (!st.store) { c.className = "conn wait"; c.innerHTML = `<b>공유 DB에 연결하는 중…</b><span>최대 10초 걸립니다. 연결되면 다른 기기에서 올린 예약표와 기록이 그대로 나옵니다.</span>`; return; }
    if (st.store === "db" && st.readOnly) {
      const who = st.me ? (st.names[st.me.id] || "이 계정") : "이 계정";
      c.className = "conn local ro";
      c.innerHTML = `<b>보기 전용으로 연결되었습니다 — 여기서 누른 내용은 저장되지 않습니다</b>
        <span>공유 DB는 열렸지만 ${esc(who)}에게 기록 권한이 없습니다. 다른 사람이 올린 내용은 실시간으로 보입니다.</span>
        <ul><li>시스템 소유자에게 이 계정을 공유 메뉴에서 <b>편집자(이메일 초대)</b> 또는 <b>참여자</b>로 추가해 달라고 요청해 주십시오.</li>
        <li>추가된 뒤 다시 연결을 누르면 기록할 수 있습니다.</li></ul>
        <button type="button" class="btn main" id="connRetry">다시 연결</button>`;
      return;
    }
    c.className = "conn local";
    const app = inApp(), signedOut = !st.me;
    const steps = app
      ? `<li><b>${esc(app)} 안의 브라우저로 열려 있습니다.</b> 이 안에서는 claude.ai 로그인이 유지되지 않습니다.</li>
         <li>오른쪽 아래(또는 위) <b>⋯ / 공유 버튼 → "다른 브라우저로 열기"(아이폰은 "Safari로 열기")</b>를 눌러 주십시오.</li>
         <li>열린 브라우저에서 claude.ai에 로그인한 뒤 이 링크를 다시 열어 주십시오. 메뉴가 없으면 아래 링크를 복사해 Safari·Chrome 주소창에 붙여 넣습니다.</li>`
      : signedOut
      ? `<li><b>claude.ai에 로그인되어 있지 않습니다.</b> 화면 위쪽(또는 아래 안내 창)의 <b>로그인</b>을 눌러 로그인해 주십시오.</li>
         <li>로그인 후 자동으로 연결되지 않으면 다시 연결을 눌러 주십시오.</li>
         <li>계정이 없으면 claude.ai에서 무료로 만들 수 있습니다. 이메일 주소를 소유자에게 알려 주어야 기록 권한을 받을 수 있습니다.</li>`
      : `<li>로그인은 되어 있으나 공유 DB가 열리지 않았습니다. 인터넷 연결을 확인한 뒤 다시 연결을 눌러 주십시오.</li>
         <li>계속 안 되면 claude.ai 화면(브라우저 또는 Claude 앱)에서 링크를 열어 주십시오.</li>`;
    c.innerHTML = `<b>공유 DB에 연결되지 않았습니다 — 이 화면은 다른 기기와 연동되지 않습니다</b>
      <span>다른 기기에서 올린 예약표·기록이 보이지 않고, 여기서 저장한 내용도 이 브라우저에만 남습니다.</span>
      <ul>${steps}</ul>${app ? copyBox() : ""}
      <button type="button" class="btn main" id="connRetry">다시 연결</button>`;
  }
  function connCard(name) {
    if (!st.store) return `<section class="card later-box"><h2>${esc(name)}</h2><p class="sub">공유 DB에서 객실 목록을 불러오는 중입니다.</p></section>`;
    return `<section class="card later-box"><h2>${esc(name)}</h2><p class="sub">공유 DB에 연결되지 않아 객실 목록을 불러오지 못했습니다. 위 안내를 확인해 주십시오. 예시 객실은 연결된 뒤에도 객실이 하나도 없을 때만 보입니다.</p></section>`;
  }

  // ---------- 커맨드 센터(2026-12-18 대표 지시 "채팅방이랑 현황판을 그 건물 배치도로 결합" · 결정 295 · 306 · 323 · 324) ----------
  //   기록 흐름(web/chat.js)은 #view 밖 #ccChat에 붙어 있다 — 화면을 다시 그려도 쓰던 글 · 스크롤 · 커서가 그대로.
  //   보기: PC [채팅 크게 | 같이 | 현황판 크게](같이 = 기록 왼쪽 · 배치도 오른쪽, 306), 휴대폰 [채팅 | 현황판]. 고른 보기는 이 기기에 기억
  //   배치도 = 운영판과 같은 그림 한 벌(323), 할 일 있는 방만 살아 있음(열린 업무가 있는 방 = 테두리 + 숫자, 나머지 흐리게), 「현황판 크게」는 할 일 있는 층이 맨 위(324)
  const ccModes = () => fpPhone() ? [["chat", "채팅"], ["map", "현황판"]] : [["chat", "채팅 크게"], ["both", "같이"], ["map", "현황판 크게"]];
  const ccMode = () => { const v = mem.get("ccmode", ""), L = ccModes().map(x => x[0]); return L.includes(v) ? v : fpPhone() ? "chat" : "both"; };
  function ccPaint(on, gate) {
    const w = $("ccWrap"), bar = $("ccBar"), ch = $("ccChat"); if (!w || !bar || !ch) return;
    document.body.classList.toggle("cc-on", on);
    ["chat", "both", "map"].forEach(m => document.body.classList.toggle("cc-" + m, on && ccMode() === m));
    bar.hidden = !on; ch.hidden = !on || ccMode() === "map";
    if (!on) { if (OPS.Chat && OPS.Chat.detach) OPS.Chat.detach(); bar.innerHTML = ""; return; }
    const m = ccMode();
    bar.innerHTML = dropMsgHtml() + resvTop() + `<div class="ccseg"><h1 class="cct">${CC_ICO(22)}커맨드 센터</h1><div class="viewsw" role="group" aria-label="커맨드 센터 보기">${ccModes().map(([id, nm]) => `<button type="button" data-ccmode="${id}" aria-pressed="${m === id}">${nm}</button>`).join("")}</div></div>` + (gate ? bGateView() : barSum([dutyBar(), hvBar(), noteBar(), lostBar(), lgOwnerBar()]));
    if (m !== "map" && OPS.Chat && OPS.Chat.attach) OPS.Chat.attach(ch); else if (OPS.Chat && OPS.Chat.detach) OPS.Chat.detach();
  }
  function centerMap() {
    const m = ccMode(); if (m === "chat") return "";
    if (boardM() === DEMO && st.store !== "db") return connCard("운영판");
    const M = boardM(), by = roomTasks(M), blds = M.buildings.filter(b => st.rb === "all" || b.id === st.rb || !multiB());
    const C = fpCtx(M, by, new Set(), new Set(), ""); C.ops = true; C.alive = true;
    const jobs = (b, f) => fpRoomsOn(M, b, f).reduce((a, r) => a + ((by.get(OPS.Rooms.roomId(b, r.no)) || []).length ? 1 : 0), 0);
    const total = blds.reduce((a, bd) => a + OPS.Layout.floors(M, bd.id).reduce((x, f) => x + jobs(bd.id, f), 0), 0);
    const head = `<div class="ccmh"><b>할 일 있는 방 <span class="num">${total}</span>실</b><span class="sub">테두리 = 열린 업무 · 방을 누르면 객실 창</span></div>`;
    if (m === "map" || fpPhone()) {
      // 「현황판 크게」(PC) · 휴대폰 [현황판]: 모든 층, 할 일 있는 층이 맨 위(324)
      const fl = Array.from(new Set(blds.flatMap(bd => OPS.Layout.floors(M, bd.id)))).sort((x, y) => +y - +x);
      const has = f => blds.some(bd => OPS.Layout.floors(M, bd.id).includes(f) && jobs(bd.id, f));
      const order = fl.filter(has).concat(fl.filter(f => !has(f)));
      if (fpPhone()) return `<section class="card fpw ops cc">${head}${blds.map(bd => `<div class="opsbh"><b>${esc(bd.name)}</b></div>${order.filter(f => OPS.Layout.floors(M, bd.id).includes(f)).map(f => { const n = jobs(bd.id, f), on = st.ccOpen === bd.id + "|" + f; return `<div class="fpfl"><button type="button" class="fph" data-ccfl="${esc(bd.id + "|" + f)}" aria-expanded="${on}"><b class="num">${esc(f)}F</b>${opsThumb(M, bd.id, f, C)}<span class="fpn2 num">${n ? `<em class="ccjn">일 ${n}</em>` : ""} ${on ? "▴" : "▾"}</span></button>${on ? `<div class="fpx">${fpWings(M, bd.id, f).map(w => `${w.name ? `<p class="fpcap">${esc(w.name)}</p>` : ""}${fpGrid(bd.id, f, w, C, true)}`).join("")}</div>` : ""}</div>`; }).join("")}`).join("")}</section>`;
      const cols = `46px ${blds.map(bd => `minmax(0,${(OPS.PlanGeo && OPS.PlanGeo[bd.name] || { w: 1100 }).w}fr)`).join(" ")}`;
      return `<section class="card fpw ops cc">${head}<div class="opsscroll"><div class="opsgrid" style="min-width:${Math.round(blds.reduce((a, bd) => a + (OPS.PlanGeo && OPS.PlanGeo[bd.name] || { w: 1100 }).w * 0.42, 46))}px">${order.map(f => `<div class="opsr${has(f) ? "" : " quiet"}" style="grid-template-columns:${cols}"><span class="opsfn num">${esc(f)}F</span>${blds.map(bd => OPS.Layout.floors(M, bd.id).includes(f) ? `<div class="opsc">${fpGeoPlan(bd.id, f, fpWings(M, bd.id, f), C, true) || ""}</div>` : `<div class="opsc"></div>`).join("")}</div>`).join("")}</div></div></section>`;
    }
    // 「같이」(PC): 한 층 — 동 · 층 칩(할 일 수), 처음 = 할 일이 가장 많은 층
    const all = blds.flatMap(bd => OPS.Layout.floors(M, bd.id).map(f => ({ b: bd.id, f, n: jobs(bd.id, f) })));
    let cur = all.find(x => st.ccFloor && x.b + "|" + x.f === st.ccFloor) || all.slice().sort((x, y) => y.n - x.n || +y.f - +x.f)[0];
    if (!cur) return `<section class="card">${head}</section>`;
    const bn = (M.buildings.find(x => x.id === cur.b) || {}).name || "";
    const chipsB = blds.length > 1 ? `<div class="chips">${blds.map(bd => `<button type="button" data-ccfloor="${esc(bd.id + "|" + (all.filter(x => x.b === bd.id).sort((x, y) => y.n - x.n)[0] || { f: "" }).f)}" aria-pressed="${bd.id === cur.b}">${esc(bd.name)}</button>`).join("")}</div>` : "";
    const chipsF = `<div class="chips ccfl">${all.filter(x => x.b === cur.b).map(x => `<button type="button" data-ccfloor="${esc(x.b + "|" + x.f)}" aria-pressed="${x.f === cur.f}"><span class="num">${esc(x.f)}F</span>${x.n ? ` <em class="ccjn">${x.n}</em>` : ""}</button>`).join("")}</div>`;
    const wings = fpWings(M, cur.b, cur.f);
    return `<section class="card fpw ops cc">${head}${chipsB}${chipsF}<h3 class="cch3">${esc(bn)} <span class="num">${esc(cur.f)}F</span></h3><div class="opsc one">${fpGeoPlan(cur.b, cur.f, wings, C, true) || `<div class="fpwings">${wings.map(w => fpGrid(cur.b, cur.f, w, C, false)).join("")}</div>`}</div></section>`;
  }
  function boardView() {
    if (boardM() === DEMO && st.store !== "db") return connCard("운영판");
    const M = boardM(), demo = M === DEMO;
    const by = roomTasks(M);
    const q = st.rq.replace(/호$/, "").trim();
    const dates = Object.keys(st.days).sort();
    const today = OPS.ymd(Date.now());
    const dateChips = weekChips();
    const needIds = new Set(), hotIds = new Set();
    by.forEach((ts, id) => {
      if (ts.some(t => Core.needsAck(t, st.role))) needIds.add(id);
      if (ts.some(t => t.priority === "긴급")) hotIds.add(id);
    });
    if (st.role === "HK" && !demo) svcRows().forEach(x => { if (OPS.Svc.hkNeedsAck(x)) needIds.add(x.id); });
    if (st.role === "FO" && !demo) svcRows().forEach(x => { if (foSvcNeed(x)) needIds.add(x.id); });   // [web] 입실 가능·키핑 퇴실 확인 미확인
    const K = demo ? null : kpiSets(M, by, needIds, hotIds);
    const fset = st.bf && K ? (K.sets[st.bf] || new Set()) : null;
    const mode = fset ? "grid" : st.bMode;   // 숫자를 눌러 거를 때는 블록으로 본다
    // [web] 2026-12-03 알림·숫자·검색으로 고른 객실이 지금 동에는 없고 다른 동에만 있으면 그 동으로 넘어간다(본관을 보다가 신관 알림을 눌러도 바로 보이게)
    let bAway = "";
    if (multiB() && st.rb !== "all" && (fset || q)) {
      const hit = Object.values(M.rooms).filter(r => (!q || r.no.startsWith(q)) && (!fset || fset.has(OPS.Rooms.roomId(r.b, r.no))));
      if (hit.length && !hit.some(r => r.b === st.rb)) { if (bLocked()) bAway = bName(hit[0].b); else setRb(hit[0].b, false); }   // 근무 건물이 고정된 직원은 넘어가지 않고 알려만 준다
    }
    const blds = M.buildings.filter(b => st.rb === "all" || b.id === st.rb);
    // 현황판 한 칸 = 객실 하나의 모든 부서 상황: 숙박 상태 · 청소 단계 · 부서별 열린 업무 · 불출 · 긴급/미확인
    const svcBy = new Map(); if (!demo) svcRows().forEach(x => svcBy.set(x.id, x));
    const dBy = new Map(); if (st.rdate === today) st.deliv.filter(OPS.Desk.isOpen).forEach(d => dBy.set(d.roomId, (dBy.get(d.roomId) || 0) + 1));
    const prevIds = new Set(demo ? [] : prevOpen().filter(x => x.d.co).map(x => x.id));
    const meHK = st.role === "HK" ? myName() : "";   // [web] 키핑: 내 담당 방 테두리   // [web] 어제 퇴실 완료 후 입실 가능까지 못 간 객실(기록 없는 방은 표시 안 함)
    const tile = r => {
      const id = OPS.Rooms.roomId(r.b, r.no), s = roomState(id, st.rdate), ts = by.get(id) || [];
      const hot = hotIds.has(id), need = needIds.has(id), x = svcBy.get(id), stage = x ? SV_SHORT[OPS.Svc.status(x)] : "";
      const dc = { FO: 0, HK: 0, FM: 0 }; ts.forEach(t => { if (dc[t.toDept] != null) dc[t.toDept]++; });
      // [web] 2026-12-10 객실 판 ①: 칸 글자 = 손님 상태 셋(투숙 중 · 퇴실 · 공실) + 꼬리표, 공실은 입실 가능 점. 청소 표기는 「청소 · 재실」 표로만
      const bs = boardSt(id, s, x), ov = nightVac(id, s);   // 프론트 · 관리: 빗금 무늬만, 글자는 상태 그대로
      const gnm = bsName(id, bs), gfit = bsNameFit(gnm);
      const stHtml = bs ? `<b class="bsw">${esc(bs.w)}</b>${bs.tag ? `<span class="bst${bs.tag === "확인 필요" ? " ask" : ""}">${esc(bs.tag)}</span>` : ""}${bsDot(bs)}${gfit ? `<span class="bsg${gfit.length > 6 ? " sm" : ""}${gnm === GUEST_DUP ? " dup" : ""}" data-noi18n title="${esc(gnm === GUEST_DUP ? "이 방에 이 날짜 예약자 줄이 여러 건 — 예약표에서 확인" : gnm)}">${esc(gfit)}</span>` : ""}` : "";
      const stSay = bs ? [bs.w, bs.tag === "확인 필요" ? stayFull(s) : bs.tag, bs.ready == null ? "" : bs.ready ? "입실 가능" : "정비 필요(청소 · 인스펙 전)", ov ? nightLbl() + "(들어올 예약 없음)" : ""].filter(Boolean).join(" · ") : "";   // 읽어 주는 글은 전체 문장
      const nsr = nsOf(id);
      const cls = ["rt", bs ? "bs-" + bs.k : "", s && s.ask ? "st-ask" : "", ov && bs && bs.k !== "in" ? "bs-vac" : "", bs && bs.ready === false ? "bs-fix" : "", hot ? "hot" : "", meHK && isMine(id, meHK) ? "mine" : "", need ? "need" : "", nsr && !softNs(id) ? "ns" : "", vipDoc(id) ? (st.svc[id].vipOk ? "vip vipok" : "vip vipw") : ""].join(" ");
      const badges = ["FO", "HK", "FM"].filter(k => dc[k]).map(k => `<span class="dct dc-${k}" title="${esc((OPS.DEPTS.find(d => d.id === k) || {}).name || k)} 업무 ${dc[k]}건">${icon(k, 14)}${dc[k]}</span>`).join("")
        + (dBy.get(id) ? `<span class="dct dv">불출 ${dBy.get(id)}</span>` : "") + (hasNote(id) ? `<span class="dct nt">비고</span>` : "");
      return `<button type="button" class="${cls}" data-room="${esc(id)}" aria-label="${esc(r.building)} ${esc(r.no)}호${stSay ? ", " + esc(stSay) : ""}${hot ? ", 긴급" : ""}${vipDoc(id) ? (st.svc[id].vipOk ? ", VIP 인스펙 끝남" : ", VIP 인스펙 대기") : ""}${need ? ", 확인 필요" : ""}${ts.length ? ", 열린 업무 " + ts.length + "건" : ""}${coLate(x, st.rdate) ? ", 퇴실 시간 지남" : ""}">
        ${""/* [web] 2026-12-14 UHC 디자인 기준 v1 적용 3번(지시 4-3 · 4-4): 꼬리표(긴급 · 미확인 · 어제 미완료 · 판매 중지 · 비판매)는 번호 옆이 아니라 상태 · 성함 아래 보조 줄로 — 상태 글자가 번호 바로 아래 */}
        <span class="rtop"><span class="tn">${esc(r.no)}${(() => { const m = stayMk(s); return m ? `<i class="smk" title="${esc(m[1])}" aria-label="${esc(m[1])}">${m[0]}</i>` : ""; })()}${vipMark(id)}</span></span>
        <span class="ts">${stHtml}</span>
        ${(() => { const tg = hot ? `<span class="tf hot">긴급</span>` : need ? `<span class="tf need">미확인</span>` : prevIds.has(id) ? `<span class="tf prev" title="어제 퇴실 후 입실 가능까지 못 감">어제 미완료</span>` : oooOf(id) ? `<span class="tf nsr" title="${esc(oooOf(id).why)}">판매 중지</span>` : nsr && !(softNs(id) && !showVac()) ? `<span class="tf nsr${softNs(id) ? ' soft" title="예약표에서 숨긴 행 · 판매하지 않는 객실(투숙 · 청소는 일반 객실과 같음)' : ""}">${esc(nsr)}</span>` : ""; return tg || badges ? `<span class="tds">${tg}${badges}</span>` : ""; })()}
      </button>`;
    };
    const sections = blds.map(b => {
      let rooms = Object.values(M.rooms).filter(r => r.b === b.id);
      if (q) rooms = rooms.filter(r => r.no.startsWith(q));
      if (st.bNeed) rooms = rooms.filter(r => needIds.has(OPS.Rooms.roomId(r.b, r.no)) || by.has(OPS.Rooms.roomId(r.b, r.no)));
      if (fset) rooms = rooms.filter(r => fset.has(OPS.Rooms.roomId(r.b, r.no)));
      if (!rooms.length) return "";
      // [web] 판매 객실은 층별로, 비판매(창고·판매불가·기숙사·타 운영사)는 맨 아래 따로
      const nsAll = rooms.filter(r => nsOf(OPS.Rooms.roomId(r.b, r.no)));
      const nsRooms = nsAll.filter(r => !softNs(OPS.Rooms.roomId(r.b, r.no))).sort((a, c) => +a.no - +c.no);
      const saleRooms = rooms.filter(r => !nsOf(OPS.Rooms.roomId(r.b, r.no)));
      const floors = {};
      // [web] 2026-12-04 숨긴 행이지만 투숙 중인 호수는 제 층에(꼬리표 "비판매") — 판매 수에는 넣지 않는다
      saleRooms.concat(nsAll.filter(r => softNs(OPS.Rooms.roomId(r.b, r.no)))).forEach(r => { (floors[floorOf(r.no)] = floors[floorOf(r.no)] || []).push(r); });
      const fl = Object.keys(floors).sort((a, c) => +c - +a);
      const vacN = K && showVac() ? saleRooms.filter(r => K.sets["c-free"].has(OPS.Rooms.roomId(r.b, r.no))).length : 0;   // [web] 2026-12-04 이 동의 그날 밤 공실
      return `<section class="card bsec">${multiB() ? `<h2>${esc(b.name)} <span class="c">판매 ${saleRooms.filter(r => !oooOf(OPS.Rooms.roomId(r.b, r.no))).length}실</span>${saleRooms.some(r => oooOf(OPS.Rooms.roomId(r.b, r.no))) ? ` <span class="c nsc">판매 중지 ${saleRooms.filter(r => oooOf(OPS.Rooms.roomId(r.b, r.no))).length}</span>` : ""}${nsAll.length ? ` <span class="c nsc">비판매 ${nsAll.length}</span>` : ""}${vacN ? ` <button type="button" class="c vac" data-bf="c-free" aria-pressed="${st.bf === "c-free"}" aria-label="${esc(b.name)} ${nightLbl()} ${vacN}실(들어올 예약이 없는 방)${st.bf === "c-free" ? "" : ", 누르면 이 방만 보기"}">${nightLbl()} ${vacN}실</button>` : K && showVac() ? ` <span class="c vac0">${nightLbl()} 0실</span>` : ""}</h2>` : ""}
        ${fl.map(f => `<div class="floor"><span class="fl">${esc(f)}F</span><div class="tiles">${floors[f].sort((a, c) => +a.no - +c.no).map(tile).join("")}</div></div>`).join("")}
        ${nsRooms.length ? `<div class="floor nsfloor"><span class="fl">비판매</span><div class="tiles">${nsRooms.map(tile).join("")}</div></div>` : ""}
      </section>`;
    }).join("");
    return `<section class="card">
      <div class="rbar" style="margin-bottom:6px">
        <h2 style="margin:0">운영판</h2>
        ${""/* 2026-12-18 결정 307 = 가: 운영판 객실 그림은 배치도 하나 — [블록] · 이전 도면은 큰 단추에서 빼고 「예전 보기」 작은 줄로만(실제 코드 삭제는 남는 쪽에 기능이 다 있는지 시험한 뒤 마지막 PR) */}<span class="fpold sub">${mode === "fp" ? "" : `<button type="button" class="lnk" data-bmode="fp" aria-pressed="false">← 배치도로</button> · `}예전 보기 <button type="button" class="lnk" data-bmode="grid" aria-pressed="${mode === "grid"}">블록</button> · <button type="button" class="lnk" data-bmode="plan" aria-pressed="${mode === "plan"}">층</button> · <button type="button" class="lnk" data-bmode="stack" aria-pressed="${mode === "stack"}">건물 전체</button></span>
      </div>
      ${!demo ? catStrip(K) : ""}
      ${fset ? `<p class="bfline">「${esc(K.label[st.bf] || "")}」 객실 ${countIn(fset)}실만 보는 중 <button type="button" class="lnk" data-bf="${esc(st.bf)}">전체 보기</button></p>` : ""}
      ${!demo && (st.bf === "c-in" || (!st.bf && arrNight() && arrYesterday().length)) ? arrCard(K) : ""}
      ${bAway ? `<p class="bfline bawayl">찾는 객실은 ${esc(bAway)}에 있습니다. ${esc(bName(st.rb))} 근무 화면에서는 ${esc(bName(st.rb))}만 보입니다.</p>` : ""}
      <div class="rbar bfil${mode === "fp" ? " fpone" : ""}">
        <input id="rq" type="search" inputmode="numeric" placeholder="호수 검색" value="${esc(st.rq)}" aria-label="호수 검색">
        <div class="chips dates">${dateChips.map(x => `<button type="button" data-rdate="${esc(x)}" aria-pressed="${x === st.rdate}">${esc(x.slice(5).replace("-", "/"))}${x === today ? " 오늘" : ""}</button>`).join("")}</div>
        ${mode === "grid" || (mode === "fp" && !fpPhone()) ? bPick(() => `<div class="chips">${rbList(M).map(b => `<button type="button" data-rb="${esc(b.id)}" aria-pressed="${b.id === st.rb}">${esc(b.name)}</button>`).join("")}</div>`) : ""}
        ${mode === "grid" && !fset ? `<button type="button" class="chip tgc" id="bNeedBtn" aria-pressed="${!!st.bNeed}">업무 있는 객실만</button>` : ""}
      </div>
      ${demo ? `<p class="demo">예시 객실입니다. 관리자 역할의 설정 탭에서 객실을 등록하거나 예약표를 한 번 올리면 실제 객실로 바뀝니다.</p>` : ""}
      ${!demo ? (mode === "fp" ? fpWarn() : boardStatus()) : ""}
      ${mode === "fp" ? "" : `<details class="lgd" ${st.lgOpen ? "open" : ""}><summary>상태·표시 설명</summary>${!demo && dayDoc(st.rdate) ? `<div class="lgst">${dayNote(true)}${liveLine()}</div>` : ""}<p class="sub" style="margin:4px 0">객실을 누르면 객실 창이 열립니다(퇴실 처리 · 업무 · 기록).</p><div class="legend2"><span><span class="tf hot">긴급</span> 긴급 업무</span><span><span class="tf need">미확인</span> ${esc(OPS.deptName(st.role))} 화면에서 아직 안 본 것</span><span><span class="dct dc-FO">${icon("FO", 14)}1</span><span class="dct dc-HK">${icon("HK", 14)}1</span><span class="dct dc-FM">${icon("FM", 14)}1</span> 부서별 열린 업무(프론트·키핑·시설)</span><span><span class="dct dv">불출 1</span> 진행 중 불출</span></div><div class="legend2"><b>칸 = 손님 상태</b><span><i class="lgty bs-in"></i>투숙 중</span><span><i class="lgty bs-out"></i>퇴실(퇴실 처리 전)</span><span><i class="lgty bs-free"></i>공실 · <i class="bsd ok"></i>입실 가능</span><span><i class="lgty bs-fix"></i>정비 필요(오늘 퇴실 방 · 청소 · 인스펙 전 — 글자 "퇴실" = 퇴실 처리 전, "공실" = 처리 뒤 · 공실 칸은 빈 동그라미 <i class="bsd no"></i>)</span><span>"오늘 입실" = 오늘 들어올 손님(아직 입실 전) · "확인 필요" = 성함이 다른 연박(프론트가 확정하기 전)</span><span>청소 단계 · 청소 종류는 「청소 · 재실」 표에서 봅니다</span><span>기호: ⇄ 퇴실→입실(당일 재판매) · ↓ 입실 · ↑ 퇴실 · 재실은 기호 없음</span></div>${canStage() ? `<div class="legend2"><span>${st.role === "HK" ? "키핑" : "관리자"}: 칸을 우클릭(휴대폰은 길게 누르기)하면 청소 단계를 바로 바꿀 수 있습니다</span></div>` : ""}</details>`}
    </section>
    ${mode === "fp" ? fpView(M, by, needIds, hotIds, q, blds) : mode === "plan" ? planView(M, by, needIds, hotIds, q) : mode === "stack" ? stackView(M, by, needIds, hotIds, q) : (sections ? `<div class="bsecs${blds.length > 1 ? " two" : ""}">${sections}</div>` : `<div class="empty">해당하는 객실이 없습니다.</div>`)}`;
  }

  // ---------- 현황 숫자(v0.10) ----------
  // 숫자 하나 = 객실 묶음 하나. 누르면 객실판이 그 객실만 보여 준다.
  const inRb = id => { const r = boardM().rooms[id], b = curRb(); return !!r && (b === "all" || r.b === b); };
  const countIn = set => Array.from(set).filter(inRb).length;
  function kpiSets(M, by, needIds, hotIds) {
    const sets = {}, add = (k, id) => { (sets[k] = sets[k] || new Set()).add(id); };
    const now = Date.now();
    sets.need = new Set(needIds); sets.hot = new Set(hotIds); sets.late = new Set(); sets.mine = new Set();
    by.forEach((ts, id) => {
      if (ts.some(t => Core.isOverdue(t, now))) add("late", id);
      if (ts.some(t => t.toDept === st.role)) add("mine", id);
    });
    const day = dayDoc(st.rdate), hasDay = !!(day || manualOn(st.rdate));
    const rows = hasDay ? svcRows() : [];
    ["pre", "ing", "ready", "reply", "todo", "deliv"].forEach(k => { sets[k] = new Set(); });
    rows.forEach(x => {
      const s = x.s || {};
      if (x.type === "out" && !s.ext) {
        if (OPS.Svc.isReady(s)) add("ready", x.id); else if (s.co || s.done) add("ing", x.id); else add("pre", x.id);
      }
      if (OPS.Svc.foNeeds(x)) add("reply", x.id);
      if (OPS.Svc.hkTodo(x)) add("todo", x.id);
    });
    if (st.rdate === OPS.ymd(now)) st.deliv.forEach(d => {
      if (!d.roomId || !M.rooms[d.roomId]) return;
      if (d.fail && !d.cancel) add("reply", d.roomId);
      if (OPS.Desk.isOpen(d) && !d.go) add("deliv", d.roomId);
    });
    // [web] 분류별 보기: 숙박 상태 · 청소 단계 · 시설 하자 · 어제 미완료
    ["c-out", "c-in", "c-stay", "c-free", "c-cleaning", "c-insp", "c-ready", "c-defect", "c-prev"].forEach(k => { sets[k] = new Set(); });
    Object.keys(M.rooms).forEach(id => {
      const s = hasDay ? roomState(id, st.rdate) : null, stay = s && s.stay;
      if (stay === "퇴실" || stay === "퇴실·입실") add("c-out", id);
      if (stay === "입실" || stay === "퇴실·입실") add("c-in", id);
      if (stay === "연박") add("c-stay", id);
      if (showVac() ? vacOf(id, s) : stay === "공실") add("c-free", id);   // [web] 2026-12-04 그날 밤 공실(빈 방 + 나가고 들어올 예약 없는 방. 비판매 · 판매 중지 · 연장은 세지 않는다)
      if (openFm(id).length) add("c-defect", id);
    });
    rows.forEach(x => {
      const s = x.s || {};
      if (s.done || s.ext) { if (x.type === "out" && OPS.Svc.isReady(s) && !s.ext) add("c-ready", x.id); return; }
      if (s.cleaned) add("c-insp", x.id); else if (s.start) add("c-cleaning", x.id);
    });
    prevOpen().filter(x => x.d.co).forEach(x => add("c-prev", x.id));
    // [web] 미마감 알림용: 요청 시간이 지난 재실 · 오늘 입실 객실의 시설 하자 · 14시 넘어 아직 준비 안 된 당일 입실
    ["o-staylate", "o-indefect", "o-arrnot", "o-chk"].forEach(k => { sets[k] = new Set(); });
    // [web] 2026-12-04 성함이 다른 연박 · 확정 전(확인 필요): 프론트 할 일 맨 위 · 미마감 띠 · 운영 상황판 손볼 곳(11시 지나면 빨강)
    if (hasDay) Object.keys(M.rooms).forEach(id => { const s = roomState(id, st.rdate); if (s && s.ask) add("o-chk", id); });
    const nowMin = new Date(now).getHours() * 60 + new Date(now).getMinutes(), isToday = st.rdate === OPS.ymd(now);
    rows.forEach(x => {
      const s = x.s || {};
      if (isToday && x.type === "stay" && !s.done && OPS.Svc.stayWork(s) && s.reply && s.reply.window) { const end = OPS.Svc.windowStart((s.reply.window.split("~")[1] || "")); if (end < 24 * 60 && nowMin > end) add("o-staylate", x.id); }
      if (isToday && x.type === "out" && x.sameDayIn && !s.done && !s.ext && nowMin >= 12 * 60) add("o-arrnot", x.id);
    });
    // [web] 15시 입실 위험 예측: 남은 당일 입실 객실 vs 최근 1시간 완료 속도 × 남은 시간
    const risk = (() => {
      const left = sets["o-arrnot"].size, doneHr = rows.filter(x => x.type === "out" && x.s && x.s.done && x.s.done.at && now - x.s.done.at <= 3600000).length;
      const minsLeft = 15 * 60 - nowMin, exp = Math.floor(doneHr * Math.max(0, minsLeft) / 60);
      return { left, doneHr, minsLeft, short: isToday && left && nowMin >= 12 * 60 && minsLeft > 0 ? Math.max(0, left - exp) : 0 };
    })();
    sets["c-in"].forEach(id => { if (sets["c-defect"].has(id)) add("o-indefect", id); });
    sets["c-vip"] = new Set(); sets["o-vipwait"] = new Set();   // [web] VIP
    Object.keys(st.svc || {}).forEach(id => { if (!vipDoc(id) || !M.rooms[id]) return; add("c-vip", id); if (!st.svc[id].vipOk) add("o-vipwait", id); });
    const rc = OPS.Dash.ready(rows.filter(x => inRb(x.id)));
    ["ready", "clean", "wait", "pre"].forEach(k => { sets["rd-" + k] = new Set(rc.ids[k]); });
    const dn = OPS.deptName(st.role);
    const label = { "c-vip": "VIP 객실", "o-vipwait": "VIP 인스펙 안 끝남", "o-staylate": "요청 시간이 지난 재실 청소", "o-indefect": "오늘 입실 객실인데 시설 하자", "o-arrnot": "당일 입실인데 아직 입실 가능 아님(12시 이후)", "o-chk": "연박 확인 필요(성함이 다른 연박 · 프론트 확정 전)", "c-out": "오늘 퇴실", "c-in": "입실 예정", "c-stay": "재실", "c-free": showVac() ? nightLbl() + "(들어올 예약 없음 · 비판매·판매 중지 제외)" : "공실", "c-cleaning": "청소 중", "c-insp": "인스펙 대기", "c-ready": "입실 가능", "c-defect": "시설 하자(열린 시설 업무)", "c-prev": "어제 미완료", need: dn + " 확인 필요", hot: "긴급", late: "기한 초과", mine: "우리 부서 업무", pre: "퇴실 전", ing: "청소 대기·중", ready: "입실 가능", reply: "프론트가 답할 것", todo: "할 청소", deliv: "불출 출발 전",
      "rd-ready": "당일 입실 · 입실 가능", "rd-clean": "당일 입실 · 청소 중·인스펙 대기", "rd-wait": "당일 입실 · 퇴실 완료, 청소 대기", "rd-pre": "당일 입실 · 아직 퇴실 전" };
    return { sets, label, hasDay, rows, rc, risk, arr: OPS.Dash.arrivals(Object.keys(M.rooms).filter(inRb), id => roomState(id, st.rdate)), fresh: OPS.Dash.freshness(day, st.rdate, now) };
  }
  // 부서마다 그 부서가 행동할 숫자만. tone: 0이 아니면 그 색으로(글자로도 말한다)
  const KPI_BY_ROLE = {
    FO: [["reply", "hot"], ["need", "acc"], ["hot", "hot"], ["late", "warn"], ["pre"], ["ing"], ["ready", "ok"]],
    MG: [["need", "acc"], ["hot", "hot"], ["late", "warn"], ["reply", "hot"], ["pre"], ["ing"], ["ready", "ok"]],
    MN: [["need", "acc"], ["hot", "hot"], ["late", "warn"], ["reply", "hot"], ["pre"], ["ing"], ["ready", "ok"]],
    HK: [["need", "acc"], ["todo", "acc"], ["deliv", "warn"], ["hot", "hot"], ["pre"], ["ready", "ok"]],
    FM: [["need", "acc"], ["mine", "acc"], ["hot", "hot"], ["late", "warn"]]
  };
  const SVC_KEYS = new Set(["pre", "ing", "ready", "reply", "todo"]);
  const KPI_SHORT = { reply: "답할 것", need: "확인 필요", hot: "긴급", late: "기한 초과", mine: "우리 업무", pre: "퇴실 전", ing: "청소 대기·중", ready: "입실 가능", todo: "할 청소", deliv: "불출 대기" };
  // [web] 분류 칩: 누르면 그 분류 객실만(같은 st.bf 거르기 사용)
  const CATS = [["c-out", "퇴실"], ["c-in", "입실 예정"], ["c-stay", "재실"], ["c-free", "밤 공실"], ["c-defect", "시설 하자", "hot"], ["c-prev", "어제 미완료", "warn"], ["c-vip", "VIP", "acc"]];
  function catStrip(K) {
    if (!K) return "";
    return `<div class="cats" role="group" aria-label="분류별 보기">${CATS.map(([k, n0, tone]) => { const n = k === "c-free" && !showVac() ? "공실" : n0, c = countIn(K.sets[k] || new Set());
      return `<button type="button" class="cat ${c && tone ? "t-" + tone : ""}" data-bf="${k}" aria-pressed="${st.bf === k}" ${c || st.bf === k ? "" : "disabled"}>${esc(n)} <b>${c}</b></button>`; }).join("")}</div>`;
  }
  function kpiStrip(K) {
    const list = KPI_BY_ROLE[st.role].filter(([k]) => K.hasDay || !SVC_KEYS.has(k));
    const tile = ([k, tone]) => {
      const n = countIn(K.sets[k] || new Set());
      return `<button type="button" class="kpi ${n && tone ? "t-" + tone : ""}" data-bf="${k}" aria-pressed="${st.bf === k}" ${n ? "" : "disabled"} aria-label="${esc(K.label[k])} ${n}실${n ? ", 누르면 이 객실만 보기" : ""}"><b>${n}</b><span>${esc(KPI_SHORT[k])}</span></button>`;
    };
    return `<div class="kpis" role="group" aria-label="${esc(OPS.deptName(st.role))} 지금 숫자(객실 수)">${list.map(tile).join("")}</div>`;
  }
  // 입실 준비: 당일 퇴실 후 입실 객실이 어느 단계에 있는가(진행이 클수록 짙은 초록)
  const RD = [["ready", "입실 가능"], ["clean", "청소 중·인스펙 대기"], ["wait", "퇴실 완료·청소 대기"], ["pre", "아직 퇴실 전"]];
  function readyBar(rc, arr, fresh, opts) {
    const o = opts || {};
    const head = rc.total
      ? `<div class="rdyh"><span class="rdyn"><b>${rc.ready}</b> / ${rc.total}</span><span>당일 입실 객실 입실 가능${arr ? ` · 빈 방 입실 ${arr.empty}실 별도` : ""}${rc.ext ? ` · 연장 ${rc.ext}실 제외` : ""}</span></div>`
      : `<div class="rdyh"><span>${arr && arr.inn ? `오늘 입실 ${arr.inn}실은 모두 빈 방 입실이라 준비할 퇴실 객실이 없습니다.` : "당일 퇴실 후 입실하는 객실이 없습니다."}</span></div>`;
    const seg = rc.total ? `<div class="rdyb" role="img" aria-label="${RD.map(([k, n]) => n + " " + rc[k] + "실").join(", ")}">${RD.filter(([k]) => rc[k]).map(([k, n]) => `<span class="rs-${k}" style="flex-grow:${rc[k]}" title="${esc(n)} ${rc[k]}실"></span>`).join("")}</div>
      <div class="rdyl">${RD.map(([k, n]) => !rc[k] ? `<span class="rl-i zero"><i class="rs-${k}"></i>${esc(n)} <b>0</b></span>` : `<button type="button" class="rl-i" ${o.go ? `data-gotab="board" data-bfset="rd-${k}"` : `data-bf="rd-${k}" aria-pressed="${st.bf === "rd-" + k}"`}><i class="rs-${k}"></i>${esc(n)} <b>${rc[k]}</b></button>`).join("")}</div>` : "";
    const f = fresh || {};
    const when = f.at ? `예약표 ${esc(hm(f.at))} 기준` : "예약표 반영 없음(직접 추가 예약만)";
    const warn = f.stale ? ` <span class="warnt">어제 올린 예약표로 계산한 예정 값입니다. 오늘 예약표를 올려야 정확합니다.</span>` : "";
    return `${head}${seg}<p class="rdyf">${when} · 청소 단계는 실시간${warn}</p>`;
  }
  // ---------- 현황판(관리자 첫 화면) ----------
  // ---------- [web] 2026-11-29 HOTEL OPERATION CONTROL CENTER(운영 상황판) ----------
  // 원칙: 이미 있는 계산(kpiSets · OPS.Dash · 청소 기록 · 업무 · 근무)을 한 화면에 모은다. 새 수치를 만들지 않는다.
  //       예측은 하지 않는다(초기 운영): "필요 속도 = 남은 방 ÷ 남은 시간"과 "최근 1시간 실제 속도"만 나란히 보인다.
  //       표본이 적으면 숫자 대신 "데이터 부족(표본 N)"이라고 쓴다. 고정 구역: ① 상태 한 줄 ② 객실 ③ 손볼 곳 ④ 시간축 + 업무·시설·분석
  const CTL_ST = { pre: "퇴실 전·요청 전", wait: "청소 대기", ing: "청소 중", chk: "인스펙 대기", ok: "입실 가능", sok: "재실 청소 완료", x: "청소 X·연장", free: "공실", ns: "판매 제한·중지", none: "상태 없음" };   // [web] 현황판과 같은 신호등 단계(stgOf)
  const CTL_ORDER = ["pre", "wait", "ing", "chk", "ok"];
  const hhOf = t => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };
  function ctlData() {
    const M = boardM(), now = Date.now(), d0 = new Date(now), nowMin = d0.getHours() * 60 + d0.getMinutes(), today = OPS.ymd(now), isToday = st.rdate === today;
    const by = roomTasks(M), needIds = new Set(), hotIds = new Set();
    by.forEach((ts, id) => { if (ts.some(t => Core.needsAck(t, st.role))) needIds.add(id); if (ts.some(t => t.priority === "긴급")) hotIds.add(id); });
    const K = kpiSets(M, by, needIds, hotIds), rowBy = new Map(K.rows.map(x => [x.id, x]));
    const ids = Object.keys(M.rooms).filter(inRb), nsSet = new Set(ids.filter(id => nsOf(id))), oooL = ids.filter(id => !nsSet.has(id) && oooOf(id)), sale = ids.filter(id => !nsSet.has(id) && !oooOf(id));   // [web] 3단계-4 판매 중지는 판매 가능·점유율에서 뺌
    const stOf = id => !K.hasDay && !nsSet.has(id) ? "none" : stgOf(id, rowBy.get(id), roomState(id, st.rdate));
    const stMap = new Map(ids.map(id => [id, stOf(id)]));
    const lateSet = new Set(K.rows.filter(x => coLate(x, st.rdate)).map(x => x.id));   // [web] 3단계-6
    const outRows = K.rows.filter(x => x.type === "out" && !(x.s || {}).ext && inRb(x.id));
    const isRd = x => OPS.Svc.isReady(x.s || {}), readyAt = x => { const s = x.s || {}; return s.vip && s.vipOk ? Math.max(s.done.at, s.vipOk.at) : s.done.at; };
    const stage = {}; CTL_ORDER.forEach(k => { stage[k] = 0; }); outRows.forEach(x => { const k = stMap.get(x.id); if (stage[k] != null) stage[k]++; });
    const same = outRows.filter(x => x.sameDayIn), sameLeft = same.filter(x => !isRd(x)).length;
    const doneHr = outRows.filter(x => isRd(x) && now - readyAt(x) <= 3600000).length, minsLeft = 15 * 60 - nowMin;
    const need = isToday && sameLeft && minsLeft > 0 ? Math.ceil(sameLeft / (minsLeft / 60)) : 0;
    const occ = K.hasDay ? sale.filter(id => { const s = roomState(id, st.rdate); return s && (s.stay === "입실" || s.stay === "퇴실·입실" || s.stay === "연박"); }).length : null;
    // ③ 손볼 곳: 2 = 빨강, 1 = 호박. 같은 줄 안에서는 오래된 것부터
    const I = [], L = (b, no) => (multiB() ? (M.buildings.find(x => x.id === b) || {}).name + " " : "") + no;
    const room = id => M.rooms[id] || {};
    const hotT = st.tasks.filter(t => Core.isOpen(t) && t.priority === "긴급" && t.status !== "보류" && inBT(t, curRb()));   // [web] 2026-12-03 고른 동의 긴급만(위치 없는 업무는 두 동 모두)
    const lateT = st.tasks.filter(t => Core.isOverdue(t, now) && t.priority !== "긴급");
    if (K.hasDay && isToday) {
      (K.sets["o-indefect"] || new Set()).forEach(id => { if (!inRb(id)) return; const t = fmWorst(openFm(id)); const dok = (st.svc[id] || {}).defectOk; I.push({ tone: 2, kind: "입실 예정 객실 시설 하자", at: t ? t.createdAt : now, room: id, no: L(room(id).b, room(id).no), t: dok ? "하자 있는 채 입실 가능 · 오늘 입실" : "시설 하자 · 오늘 입실", d: dok ? "사유: " + dok.why : t ? t.title + " · " + fmPlanTxt(t) : "" }); });
      outRows.forEach(x => { const p = (x.s || {}).prio; if (p && p.time && !isRd(x) && nowMin > OPS.Svc.windowStart(p.time)) I.push({ tone: 2, kind: "우선 준비 시각 지남", at: p.at, room: x.id, no: L(x.r.b, x.r.no), t: `우선 준비 ${p.time} 지남`, d: CTL_ST[stMap.get(x.id)] }); });
      // [web] 2026-12-04 방치 방지: 확정이 늦으면 퇴실 청소가 15시 입실에 못 맞춘다 → 퇴실 시간(11시)이 지나면 빨강. 객실마다 한 줄(누르면 그 객실 확정 칸이 바로 열린다)
      (K.sets["o-chk"] || new Set()).forEach(id => { if (!inRb(id)) return; I.push({ tone: nowMin >= 11 * 60 ? 2 : 1, kind: "연박 확인 필요", at: 0, room: id, no: L(room(id).b, room(id).no), t: nowMin >= 11 * 60 ? "연박 확인 안 됨 · 11시 지남" : "연박 확인 필요", d: "성함이 다른 연박 · 프론트 확정 대기(정비 목록에서 빠져 있음)" }); });
      if (nowMin >= 15 * 60 && sameLeft) I.push({ tone: 2, kind: "15시 지남 · 준비 안 된 당일 입실", at: 0, set: "o-arrnot", no: sameLeft + "실", t: "15시 지남 · 입실 준비 안 됨", d: "당일 입실 객실" });
      (K.sets["o-vipwait"] || new Set()).forEach(id => { if (!inRb(id)) return; const v = st.svc[id] || {}; I.push({ tone: 1, kind: "VIP 인스펙 대기", at: (v.done && v.done.at) || now, room: id, no: L(room(id).b, room(id).no), t: "VIP 인스펙 대기", d: v.done ? Math.round((now - v.done.at) / 60000) + "분째" : "청소·인스펙 먼저" }); });
      outRows.forEach(x => { const s = x.s || {}; if (s.cleaned && !s.done && now - s.cleaned.at > 20 * 60000) I.push({ tone: 1, kind: "인스펙 대기 20분 넘음", at: s.cleaned.at, room: x.id, no: L(x.r.b, x.r.no), t: `인스펙 대기 ${Math.round((now - s.cleaned.at) / 60000)}분`, d: x.sameDayIn ? "당일 입실" : "퇴실 객실" }); });
      const sl = countIn(K.sets["o-staylate"] || new Set()); if (sl) I.push({ tone: 1, kind: "요청 시간 지난 재실", at: 1, set: "o-staylate", no: sl + "실", t: "요청 시간 지난 재실 청소", d: "키핑" });
      const rp = countIn(K.sets.reply || new Set()); if (rp) I.push({ tone: 1, kind: "프론트가 답할 것", at: 2, set: "reply", no: rp + "건", t: "프론트가 답할 것", d: "손님 아직 있음 · 불출 못 함" });
    }
    oooL.forEach(id => { const d = oooOf(id); if (Date.now() - d.at > 3 * 864e5) I.push({ tone: 1, kind: "판매 중지 3일 넘음", at: d.at, room: id, no: L(room(id).b, room(id).no), t: `판매 중지 ${oooDays(d)}일째`, d: d.why }); });
    if (K.hasDay && isToday) K.rows.forEach(x => { const v = x.s || {}; if (v.defectOk && OPS.Svc.isReady(v) && openFm(x.id).length && inRb(x.id) && !I.some(y => y.room === x.id)) I.push({ tone: 1, kind: "하자 있는 채 입실 가능", at: v.defectOk.at, room: x.id, no: L(x.r.b, x.r.no), t: "하자 있는 채 입실 가능", d: "사유: " + v.defectOk.why }); });
    const inI = id => I.some(x => x.room === id);   // 같은 객실이 이미 위에 있으면(예: 시설 하자 = 그 긴급 업무) 한 번만
    hotT.filter(t => !(t.roomId && inI(t.roomId))).forEach(t => I.push({ tone: 2, kind: "긴급 업무", at: t.createdAt, task: t.id, no: t.room || OPS.deptName(t.toDept), t: "긴급 · " + t.title, d: OPS.deptName(t.fromDept) + " → " + OPS.deptName(t.toDept) + " · " + t.status }));
    lateT.filter(t => !(t.roomId && inI(t.roomId))).forEach(t => I.push({ tone: 1, kind: "기한 초과 업무", at: t.dueAt || t.createdAt, task: t.id, no: t.room || OPS.deptName(t.toDept), t: "기한 초과 · " + t.title, d: OPS.deptName(t.toDept) + " · " + t.status }));
    I.sort((a, b) => b.tone - a.tone || a.at - b.at);
    const red = I.filter(x => x.tone === 2).length;
    let tone = "g";
    if (!K.hasDay) tone = "none";
    else if (red) tone = "r";
    else if (I.length || (isToday && nowMin >= 12 * 60 && sameLeft && need > doneHr)) tone = "a";
    const kinds = {}; I.forEach(x => { kinds[x.kind] = kinds[x.kind] || { n: 0, tone: x.tone }; kinds[x.kind].n++; });
    const top = Object.entries(kinds).sort((a, b) => b[1].tone - a[1].tone || b[1].n - a[1].n)[0];
    return { oooL, lateSet, M, K, now, nowMin, today, isToday, ids, sale, nsSet, stMap, outRows, stage, same, sameLeft, doneHr, minsLeft, need, occ, I, red, tone, top, isRd, readyAt,
      readyN: outRows.filter(isRd).length };
  }
  function ctlStatus(D) {
    const { K, tone, outRows, readyN, top, isToday, sameLeft, minsLeft, need, doneHr, nowMin } = D;
    const pill = { g: "순조", a: "주의", r: "위험", none: "자료 없음" }[tone];
    const main = !K.hasDay ? `${esc(st.rdate.slice(5).replace("-", "/"))} 예약표가 없어 객실 숫자를 낼 수 없습니다`
      : `${outRows.length ? `퇴실 <b>${outRows.length}</b>실 중 <b class="c-ok">${readyN}</b>실 입실 가능` : "오늘 퇴실 객실 없음"}${top ? ` · <b class="${top[1].tone === 2 ? "c-r" : "c-a"}">${esc(top[0])} ${top[1].n}</b>` : " · 지금 손볼 곳 없음"}`;
    const sub = !K.hasDay ? "설정에서 오늘 예약표를 올리면 바로 채워집니다." : isToday && sameLeft && minsLeft > 0
      ? `15시까지 남은 당일 입실 <b>${sameLeft}</b>실 · 필요 시간당 <b class="${need > doneHr ? "c-a" : ""}">${need}</b>실 · 최근 1시간 실제 <b>${doneHr}</b>실`
      : isToday && sameLeft && nowMin >= 15 * 60 ? `15시 지남 · 준비 안 된 당일 입실 <b class="c-r">${sameLeft}</b>실` : `당일 입실 ${K.rc.total}실 중 ${K.rc.ready}실 준비 완료`;
    return `<section class="ctl-st bband t-${tone}" aria-label="상태"><span class="ctl-pill">${esc(pill)}</span><div class="ctl-stt"><p class="ctl-main">${main}</p><p class="ctl-sub">${sub}</p></div>${ctlClock(D)}${K.hasDay ? bbNums(ctlNums(D)) : ""}</section>`;
  }
  // [web] 2026-12-07 첫 화면 임팩트(대표 "바로 추천안대로 구현"): 맨 위 띠에 큰 숫자 3개. 숫자는 ctlData()가 이미 낸 값만 쓴다(새 계산 없음).
  //   누르면 그 목록으로(객실 판 분류 · 운영 요약의 손볼 곳 · 객실 칸). 색은 디자인 기준 상태색만(완료 초록 · 위험 빨강 · 주의 호박)
  const CTL_URG = new Set(["긴급 업무", "기한 초과 업무", "입실 예정 객실 시설 하자"]);
  const bbNums = L => `<div class="bb-nums" role="group" aria-label="핵심 숫자">${L.map(x => `<button type="button" class="bb-n ${x.n ? x.tone || "" : "zero"}" ${x.attrs || "disabled"}><b>${x.n}${x.of != null ? `<small> / ${x.of}</small>` : ""}</b><span>${esc(x.label)}</span></button>`).join("")}</div>`;
  function ctlNums(D) {
    const urg = D.I.filter(x => CTL_URG.has(x.kind)).length, all = D.outRows.length;
    return [{ n: D.readyN, of: all, label: "입실 가능 / 퇴실", tone: all && D.readyN === all ? "ok" : "", attrs: `data-gotab="board" data-bfset="c-ready"` },
      { n: urg, label: "긴급·기한 초과", tone: "hot", attrs: `data-ctljump="iss"` },
      { n: D.oooL.length, label: "판매 중지", tone: "warn", attrs: `data-ctljump="rooms"` }];
  }
  function ctlClock(D) {
    const c = OPS.Conn ? OPS.Conn.state : st.store === "db" ? "ok" : "local", rx = st.lastRecv || 0, ago = rx ? Math.floor((D.now - rx) / 60000) : 0;
    const down = c === "down";
    return `<div class="ctl-clk ${down ? "down" : ""}"><b>${esc(hm(D.now).split(" ")[1])}</b><span><i class="ctl-dot ${c}"></i>${down ? `연결 끊김 · 마지막 갱신 ${rx ? esc(hm(rx).split(" ")[1]) + ` (${ago}분 전)` : "없음"}` : c === "local" ? "이 기기에만 저장" : `갱신 ${rx ? esc(new Date(rx).toTimeString().slice(0, 8)) : "-"}`}</span></div>`;
  }
  function ctlView() {
    if (boardM() === DEMO && st.store !== "db") return connCard("운영 요약");
    const D = ctlData(), { M, K, stMap, stage, I, now, isToday } = D, down = OPS.Conn && OPS.Conn.state === "down";
    const today = D.today, dates = weekChips();
    const tile = (n, label, sub, attrs, tone, kind) => `<button type="button" class="ctl-kpi ${kind ? "k-" + kind : ""} ${tone || ""}" ${attrs || "disabled"}><b>${n == null ? "—" : n}</b><span>${esc(label)}</span>${sub ? `<small>${sub}</small>` : ""}</button>`;
    const cnt = k => countIn(K.sets[k] || new Set());
    const saleN = D.sale.length, occP = D.occ == null || !saleN ? null : Math.round(D.occ / saleN * 100);
    const ov = `<section class="ctl-ov" aria-label="호텔 전체 현황">
      ${tile(D.ids.length, "전체 객실", D.nsSet.size ? `판매 제한 ${D.nsSet.size}` : "", "", "", "all")}
      ${tile(saleN, "판매 가능", D.oooL.length ? `판매 중지 ${D.oooL.length}` : "", "", "", "sale")}
      ${tile(occP == null ? null : occP + "%", "오늘 밤 점유율", D.occ == null ? "예약표 없음" : `${D.occ} / ${saleN}실`, "", "", "occ")}
      ${tile(K.hasDay ? cnt("c-out") : null, "퇴실", "", `data-gotab="board" data-bfset="c-out"`, "", "out")}
      ${tile(K.hasDay ? cnt("c-in") : null, "입실 예정", "", `data-gotab="board" data-bfset="c-in"`, "", "in")}
      ${tile(K.hasDay ? cnt("c-stay") : null, "연박(재실)", "", `data-gotab="board" data-bfset="c-stay"`, "", "stay")}
      ${tile(K.hasDay ? `${K.rc.ready}/${K.rc.total}` : null, "당일 입실 준비", "", `data-gotab="board" data-bfset="rd-ready"`, K.hasDay && K.rc.total && K.rc.ready === K.rc.total ? "ok" : "", "rd")}
      ${tile(cnt("c-vip"), "VIP", cnt("o-vipwait") ? `인스펙 대기 ${cnt("o-vipwait")}` : "", `data-gotab="board" data-bfset="c-vip"`, cnt("o-vipwait") ? "a" : "", "vip")}
      ${tile(D.red, "긴급 이슈", I.length - D.red ? `주의 ${I.length - D.red}` : "", "", D.red ? "r" : "", "hot")}
    </section>`;
    // ② 객실: 동마다 층을 위로 쌓는다(창문 = 객실)
    const blds = M.buildings.filter(b => curRb() === "all" || b.id === curRb());
    const bld = b => {
      const fl = {}; D.ids.filter(id => M.rooms[id].b === b.id).forEach(id => { const f = floorOf(M.rooms[id].no); (fl[f] = fl[f] || []).push(id); });
      const fs = Object.keys(fl).sort((a, c) => +c - +a);
      return `<div class="ctl-b"><div class="ctl-fls">${fs.map(f => `<div class="ctl-fl"><span class="ctl-fn">${esc(f)}F</span><div class="ctl-ws">${fl[f].sort((a, c) => +M.rooms[a].no - +M.rooms[c].no).map(id => { const k = stMap.get(id), r = M.rooms[id], dft = openFm(id).length, vip = !!vipDoc(id);
        const mk = stayMk(roomState(id, st.rdate)), late = D.lateSet.has(id), extra = (oooOf(id) ? " · 판매 중지(OOO) " + oooDays(oooOf(id)) + "일째: " + oooOf(id).why : "") + (mk ? " · " + mk[0] + " " + mk[1] : "") + (late ? " · 퇴실 시간 지남" : "") + (dft ? " · 시설 이상" : "") + (vip ? (st.svc[id].vipOk ? " · VIP 인스펙 끝남" : " · VIP 인스펙 대기") : "");
        return `<button type="button" class="cw cw-${k}${dft ? " dft" : ""}${vip ? (st.svc[id].vipOk ? " vip vipok" : " vip vipw") : ""}" data-room="${esc(id)}" title="${esc(r.building + " " + r.no + "호 · " + CTL_ST[k] + extra)}" aria-label="${esc(r.building + " " + r.no + "호 " + CTL_ST[k] + extra)}">${esc(r.no)}</button>`; }).join("")}</div></div>`).join("")}</div><div class="ctl-bn">${esc(b.name)} <small>${D.ids.filter(id => M.rooms[id].b === b.id).length}실</small></div></div>`;
    };
    const legend = ["pre", "wait", "ing", "chk", "ok", "sok", "x", "free", "ns"].map(k => `<span><i class="cw cw-${k}" aria-hidden="true"></i>${esc(CTL_ST[k])}</span>`).join("") + `<span><i class="cw cw-free dft" aria-hidden="true"></i>시설 이상</span><span><i class="cw cw-free vip" aria-hidden="true"></i>VIP</span><span>칸에 마우스를 올리면 ⇄ 퇴실→입실 · ↓ 입실 · ↑ 퇴실</span>`;
    const roomsZ = `<section class="ctl-z ctl-rooms" aria-label="객실 통합 관리"><h2>객실 <small>누르면 객실 상세</small></h2>${K.hasDay ? "" : `<p class="ctl-empty">예약표가 없어 숙박·청소 상태를 칠하지 않았습니다(판매 제한만 표시).</p>`}<div class="ctl-bs">${blds.map(bld).join("")}</div><div class="ctl-lg">${legend}</div></section>`;
    // ③ 손볼 곳
    const iss = I.slice(0, 5).map(x => `<button type="button" class="ctl-is t${x.tone}" ${x.room ? `data-room="${esc(x.room)}"` : x.task ? `data-open="${esc(x.task)}"` : `data-gotab="board" data-bfset="${esc(x.set)}"`}><b>${esc(x.no)}</b><span><em>${esc(x.t)}</em><small>${esc(x.d || "")}</small></span></button>`).join("");
    const issZ = `<section class="ctl-z ctl-iss" aria-label="손볼 곳"><h2>손볼 곳 <small>위험 순 · 최대 5</small></h2><button type="button" class="ctl-more ctl-rlink" data-tab="board">객실 전체는 운영판에서</button>${iss || `<p class="ctl-empty">지금 손볼 곳이 없습니다.</p>`}${I.length > 5 ? `<button type="button" class="ctl-more" data-gotab="work">외 ${I.length - 5}건</button>` : ""}</section>`;
    // 업무 흐름: 객실 정비 단계 + 부서별 업무
    const big = CTL_ORDER.filter(k => k !== "pre" && k !== "ok").sort((a, b) => stage[b] - stage[a])[0];
    const pipe = `<div class="ctl-pipe" role="list">${CTL_ORDER.map((k, i) => `${i ? `<span class="ctl-ar" aria-hidden="true">›</span>` : ""}<div class="ctl-pp cw-${k}${k === big && stage[k] >= 3 ? " jam" : ""}" role="listitem"><b>${stage[k]}</b><span>${esc(CTL_ST[k])}</span>${k === big && stage[k] >= 3 ? `<small>가장 많이 쌓임</small>` : ""}</div>`).join("")}</div>`;
    const Lo = OPS.Dash.deptLoad(st.tasks, now), C = dutyCounts();
    const pc = { 긴급: 0, 주의: 0, 일반: 0 }; st.tasks.filter(Core.isOpen).forEach(t => { pc[t.priority] = (pc[t.priority] || 0) + 1; });
    const carried = st.tasks.filter(t => Core.isOpen(t) && (t.carryCount || 0) > 0).length;
    const flowZ = `<section class="ctl-z ctl-flow" aria-label="업무 흐름"><h2>업무 흐름</h2>${K.hasDay ? `<h3>퇴실 객실 정비 ${D.outRows.length}실</h3>${pipe}` : ""}
      <h3>부서별 업무</h3><table class="ctl-t"><thead><tr><th>부서</th><th class="num">근무</th><th class="num">대기</th><th class="num">진행</th><th class="num">확인 대기</th><th class="num">보류</th><th class="num">기한 초과</th></tr></thead><tbody>
      ${["FO", "HK", "FM"].map(d => { const o = Lo[d] || {}; return `<tr><th><span class="dc dc-${d}">${icon(d, 14)}${esc(OPS.deptName(d))}</span></th><td class="num">${C[d] ? C[d].on.length : 0}</td><td class="num">${o.wait || 0}</td><td class="num">${o.doing || 0}</td><td class="num">${o.confirm || 0}</td><td class="num">${o.hold || 0}</td><td class="num ${o.late ? "c-a" : ""}">${o.late || 0}</td></tr>`; }).join("")}
      </tbody></table><p class="ctl-note">우선순위 P1 긴급 ${pc.긴급} · P2 주의 ${pc.주의} · P3 일반 ${pc.일반} (P1 = 긴급 · P2 = 주의 · P3 = 일반, P4는 결정 전) · 넘어온 업무 ${carried}건 · 근무는 "근무 시작"을 누른 사람</p></section>`;
    // 시설·이슈
    const fm = Core.sort(st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM"));
    const P = OPS.Dash.repeats(st.tasks, now, M, 30, 10);
    const fmZ = `<section class="ctl-z ctl-fm" aria-label="시설 및 이슈"><h2>시설 · 이슈 <small>열린 ${fm.length}건</small></h2>
      ${fm.length ? `<div class="ctl-list">${fm.slice(0, 5).map(t => `<button type="button" class="ctl-li ${t.priority === "긴급" ? "t2" : t.priority === "주의" ? "t1" : ""}" data-open="${esc(t.id)}"><b>${esc(t.room || "-")}</b><span>${esc(t.title)}</span><small>${esc(t.status)} · ${esc(D.now - t.createdAt < 864e5 ? Math.round((D.now - t.createdAt) / 60000) + "분" : Math.floor((D.now - t.createdAt) / 864e5) + "일")}</small></button>`).join("")}</div>${fm.length > 5 ? `<button type="button" class="ctl-more" data-gotab="work">외 ${fm.length - 5}건</button>` : ""}` : `<p class="ctl-empty">열린 시설 업무 없음</p>`}
      ${D.oooL.length ? `<h3>판매 중지(OOO) ${D.oooL.length}실</h3><div class="ctl-list">${D.oooL.slice().sort((a, b) => oooOf(a).at - oooOf(b).at).map(id => { const d = oooOf(id), r = M.rooms[id]; return `<button type="button" class="ctl-li ${Date.now() - d.at > 3 * 864e5 ? "t1" : ""}" data-room="${esc(id)}"><b>${esc(r.no)}</b><span>${esc(d.why)}</span><small>${oooDays(d)}일째 · ${esc(d.by || "")}</small></button>`; }).join("")}</div>` : ""}
      <p class="ctl-note">${P.enough ? `반복(최근 30일): ${P.rooms.slice(0, 3).map(x => esc(x.label) + " " + x.n + "건").join(" · ")}` : `반복 분석: 데이터 부족(최근 30일 이슈·수리 ${P.n}건, 10건부터 표시)`} · 사진·동영상 증빙: 저장소 준비 전</p></section>`;
    // 운영 분석(오늘 실제 기록, 표본이 적으면 표시 안 함)
    const minOf = (a, b) => Math.round((b - a) / 60000);
    const cl = D.outRows.filter(x => x.s.start && x.s.cleaned).map(x => minOf(x.s.start.at, x.s.cleaned.at)).filter(v => v >= 0 && v < 600);
    const iw = D.outRows.filter(x => x.s.cleaned && x.s.done).map(x => minOf(x.s.cleaned.at, x.s.done.at)).filter(v => v >= 0 && v < 600);
    const Rs = OPS.Dash.response(st.tasks, now, 7, 5);
    const stat = (label, arr) => `<div class="ctl-m"><span>${esc(label)}</span>${arr.length >= 5 ? `<b>${median(arr)}분</b><small>표본 ${arr.length}</small>` : `<b class="na">데이터 부족</b><small>표본 ${arr.length} · 5건부터</small>`}</div>`;
    const insZ = `<section class="ctl-z ctl-ins" aria-label="운영 분석"><h2>운영 분석 <small>오늘 실제 기록</small></h2><div class="ctl-ms">
      ${stat("1실 청소(시작→끝)", cl)}${stat("인스펙 대기(청소 끝→입실 가능)", iw)}
      ${(() => { const tr = snapTrend(D); return `<div class="ctl-m ctl-m2"><span>미처리 추이 · 전일 대비(열린 업무)</span>${tr.html}</div>`; })()}
      ${["HK", "FM"].map(d => `<div class="ctl-m"><span>${esc(OPS.deptName(d))} 응답(7일)</span>${Rs[d] && Rs[d].median != null ? `<b>${esc(OPS.Dash.dur(Rs[d].median))}</b><small>표본 ${Rs[d].n}</small>` : `<b class="na">데이터 부족</b><small>표본 ${Rs[d] ? Rs[d].n : 0}</small>`}</div>`).join("")}
      </div>${OPS.isMgr(st.role) ? `<button type="button" class="ctl-more" data-gotab="dash">통계 · 운영 기록 자세히</button>` : ""}</section>`;
    // ④ 시간축 07–22(실제 기록만): 입실 가능 누적 + 시간당 퇴실 처리 + 지금 · 15시
    const X = h => 44 + Math.max(0, Math.min(15, h - 7)) / 15 * 940, tot = Math.max(1, D.outRows.length), Y = v => 150 - v / tot * 128;
    const rts = D.outRows.filter(D.isRd).map(D.readyAt).filter(t => OPS.ymd(t) === st.rdate).sort((a, b) => a - b);
    let pts = `${X(7)},${Y(0)}`, n = 0; rts.forEach(t => { pts += ` ${X(hhOf(t)).toFixed(1)},${Y(n).toFixed(1)}`; n++; pts += ` ${X(hhOf(t)).toFixed(1)},${Y(n).toFixed(1)}`; });
    if (isToday) pts += ` ${X(hhOf(now)).toFixed(1)},${Y(n).toFixed(1)}`; else if (rts.length) pts += ` ${X(22)},${Y(n).toFixed(1)}`;
    const coH = {}; D.outRows.forEach(x => { const c = x.s && x.s.co; if (c && OPS.ymd(c.at) === st.rdate) { const h = new Date(c.at).getHours(); coH[h] = (coH[h] || 0) + 1; } });
    const coMax = Math.max(1, ...Object.values(coH));
    // [web] 2026-12-12 대표 지적("15시 입실 이랑 지금 2실 단어 겹쳐서"): 지금이 15시 바로 뒤(1시간 반 안)면 "15:00 입실"은 15시 선 왼쪽, "지금 n실"은 지금 선 오른쪽 — 글자끼리 · 글자와 선이 겹치지 않게
    const nearNow = isToday && X(hhOf(now)) > X(15) && X(hhOf(now)) - X(15) < 230;
    const svg = `<svg class="ctl-svg" viewBox="0 0 1000 178" role="img" aria-label="입실 가능 누적 ${n}실 / 퇴실 ${D.outRows.length}실">
      <line class="g" x1="44" y1="${Y(tot)}" x2="984" y2="${Y(tot)}"/><text class="tx" x="38" y="${Y(tot) + 4}" text-anchor="end">${D.outRows.length}</text><line class="ax" x1="44" y1="150" x2="984" y2="150"/>
      ${Object.keys(coH).map(h => `<rect class="co" x="${(X(+h) + 2).toFixed(1)}" y="${(150 - coH[h] / coMax * 40).toFixed(1)}" width="${(940 / 15 - 4).toFixed(1)}" height="${(coH[h] / coMax * 40).toFixed(1)}"><title>${h}시 퇴실 처리 ${coH[h]}실</title></rect>`).join("")}
      <polyline class="cv" points="${pts}"/>
      <line class="dl" x1="${X(15)}" y1="10" x2="${X(15)}" y2="150"/><text class="tx dlt" x="${nearNow ? X(15) - 6 : X(15) + 6}" y="22"${nearNow ? ` text-anchor="end"` : ""}>15:00 입실</text>
      ${isToday ? `<line class="nw" x1="${X(hhOf(now)).toFixed(1)}" y1="6" x2="${X(hhOf(now)).toFixed(1)}" y2="150"/><text class="tx nwt" x="${(X(hhOf(now)) + (nearNow ? 6 : -6)).toFixed(1)}" y="${nearNow ? 22 : 18}" text-anchor="${nearNow ? "start" : "end"}">지금 ${n}실</text>` : ""}
      ${[7, 9, 11, 13, 15, 17, 19, 21].map(h => `<text class="tx" x="${X(h)}" y="172" text-anchor="middle">${String(h).padStart(2, "0")}</text>`).join("")}</svg>`;
    const deptLine = ["FO", "HK", "FM"].map(d => `<span><b class="dc-t-${d}">${esc(OPS.deptName(d))}</b> 근무 ${C[d] ? C[d].on.length : 0}명 · 열린 업무 ${(Lo[d] || {}).open || 0}</span>`).join("");
    const timeZ = `<section class="ctl-z ctl-time" aria-label="시간축"><h2>오늘 정비 진행 <small>07–22시 · 실제 기록(예측 없음) · 선 = 입실 가능 누적, 막대 = 시간당 퇴실 처리</small></h2>${K.hasDay ? svg : `<p class="ctl-empty">예약표가 없어 그릴 수 없습니다.</p>`}<div class="ctl-dl">${deptLine}</div></section>`;
    const head = `<div class="ctl-h"><div><span class="ctl-en">HOTEL OPERATION CONTROL CENTER</span><h1>운영 요약</h1></div>
      <div class="chips dates">${dates.map(x => `<button type="button" data-rdate="${esc(x)}" aria-pressed="${x === st.rdate}">${esc(x.slice(5).replace("-", "/"))}${x === today ? " 오늘" : ""}</button>`).join("")}</div>
      ${bPick(() => `<div class="chips">${rbList(M, true).map(b => `<button type="button" data-ctlrb="${esc(b.id)}" aria-pressed="${b.id === curRb()}">${esc(b.name)}</button>`).join("")}</div>`)}
      <button type="button" class="ctl-tvb" data-ctl="tv" aria-pressed="${document.body.classList.contains("ctltv")}" title="${document.body.classList.contains("ctltv") ? "메뉴를 다시 보이게 합니다(Esc)" : "메뉴를 숨기고 한 화면에 크게 띄웁니다(벽 모니터용) · 끝낼 때 Esc"}">${document.body.classList.contains("ctltv") ? "✕ 전체 화면 끝내기" : "⛶ 전체 화면"}</button></div>`;
    return `<div class="ctl${down ? " is-down" : ""}">${head}${down ? `<div class="ctl-down" role="alert">연결 끊김 — 아래 숫자는 마지막 갱신 ${st.lastRecv ? esc(hm(st.lastRecv).split(" ")[1]) : "-"} 기준입니다. 자동으로 다시 연결합니다.</div>` : ""}
      ${ctlStatus(D)}${ov}<div class="ctl-grid">${roomsZ}${issZ}</div>${timeZ}<div class="ctl-grid3">${flowZ}${fmZ}${insZ}</div></div>`;
  }
  // [web] 2026-12-03 전체 화면(예전 이름 "TV 보기"): 스크롤 없이 한 화면(조작 없음). 넘치면 전체를 줄인다. 숫자 칸은 종류 색(k-*)
  function ctlFit() {
    const c = document.querySelector(".ctl"); if (!c) return;
    c.style.zoom = "";
    if (!document.body.classList.contains("ctltv") || st.tab !== "ctl") return;
    const h = c.scrollHeight, H = innerHeight - 16;
    if (h > H) c.style.zoom = String(Math.max(0.6, H / h).toFixed(3));
  }
  addEventListener("resize", () => { if (document.body.classList.contains("ctltv")) ctlFit(); });
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-ctl='tv']")) return;
    document.body.classList.toggle("ctltv"); render();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("ctltv") && !$("dlg").open) { document.body.classList.remove("ctltv"); render(); } });
  setInterval(() => { if (st.tab === "ctl" && !document.hidden && !$("dlg").open && !st.locked) render(); }, 30000);
  addEventListener("ops-conn", () => { if (st.tab === "ctl") soon(); });
  // ---------- [web] 2026-11-29 상황판 2단계: 부서 첫 화면 맨 위 "호텔 흐름 한 줄" + "지금 우리 부서 다음 할 일" ----------
  // 같은 계산(ctlData)을 쓰므로 상황판·현황판과 숫자가 다를 수 없다. 다음 할 일은 기존 버튼(data-svc·data-open·data-room)을 그대로 쓴다
  function hotelStrip(D) {
    const { K, tone, outRows, readyN, top } = D;
    const pill = { g: "순조", a: "주의", r: "위험", none: "자료 없음" }[tone];
    const txt = !K.hasDay ? "오늘 예약표가 없어 호텔 흐름을 낼 수 없습니다" : `${outRows.length ? `퇴실 ${outRows.length}실 중 <b>${readyN}</b>실 입실 가능` : "오늘 퇴실 없음"}${top ? ` · <b class="${top[1].tone === 2 ? "c-r" : "c-a"}">${esc(top[0])} ${top[1].n}</b>` : " · 손볼 곳 없음"}`;
    const bn = multiB() && st.rb !== "all" ? (st.master.buildings.find(b => b.id === st.rb) || {}).name || "" : "";
    const nums = roleNums(D);
    return `<div class="hstrip t-${tone}${nums ? " bband hs-big" : ""}" role="status"><span class="ctl-pill">${esc(pill)}</span><span class="hs-t">${nums ? `<b class="hs-ttl">${esc(nums.title)}</b><span class="hs-d"> · ` : ""}${bn ? esc(bn) : "호텔"} 지금 · ${txt}${nums ? "</span>" : ""}</span><button type="button" class="hs-go" data-tab="ctl">운영 요약</button>${nums ? bbNums(nums.L) : ""}</div>`;
  }
  // [web] 2026-12-07 직급별 맨 위: 시설은 "오늘 시설이 볼 것", 키핑은 남은 청소·입실 예정. 프론트·관리는 지금 띠 그대로(null)
  function roleNums(D) {
    const K = D.K, cnt = k => countIn(K.sets[k] || new Set());
    if (!K.hasDay) return null;
    if (st.role === "FM") {
      // 미마감 줄을 대신하므로 그 줄과 같은 범위로 센다: 근무 동이 고정된 직원은 그 동, 아니면 호텔 전체(다른 동 하자를 놓치지 않게) · 기한 초과도 함께
      const lk = bScoped(), now = Date.now(), M = boardM(), all = k => lk ? cnt(k) : (K.sets[k] || new Set()).size;
      const hot = st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM" && (t.priority === "긴급" || Core.isOverdue(t, now)) && t.status !== "보류" && (!lk || inBT(t, st.rb))).length;
      const ooo = lk ? D.oooL.length : Object.keys(M.rooms).filter(id => !nsOf(id) && oooOf(id)).length;
      return { title: lk ? "오늘 시설이 볼 것" : "오늘 시설이 볼 것 · 호텔 전체", L: [{ n: all("o-indefect"), label: "입실 예정 객실 하자", tone: "hot", attrs: `data-gotab="board" data-bfset="o-indefect"` },
        { n: hot, label: "긴급·기한 초과", tone: "hot", attrs: `data-tab="work"` }, { n: ooo, label: "판매 중지", tone: "warn", attrs: `data-tab="ctl"` }] };
    }
    if (st.role === "HK") {
      const left = D.outRows.length - D.readyN;
      return { title: "오늘 키핑이 볼 것", L: [{ n: left, of: D.outRows.length, label: "남은 퇴실 청소", tone: left ? "warn" : "ok", attrs: `data-tab="svc"` },
        { n: cnt("o-staylate"), label: "요청 시간 지난 재실", tone: "hot", attrs: `data-gotab="board" data-bfset="o-staylate"` },
        { n: cnt("c-in"), label: "입실 예정", tone: "", attrs: `data-gotab="board" data-bfset="c-in"` }] };
    }
    return null;
  }
  // [web] 2026-12-07 ERR-078: 시설 부서장 작업대 첫 화면에서는 맨 위 띠(오늘 시설이 볼 것)가 미마감 줄 · "다른 부서에서 온 것" 줄을 대신하고,
  //   긴급 줄은 건수와 이동 단추만 남긴다(같은 업무가 띠·미마감·다른 부서·다음 할 일로 4번 나오던 것 → 띠 숫자 + 다음 할 일 + 목록)
  const fmBandOn = () => st.role === "FM" && st.tab === "work" && !fieldSimple() && canCtl() && !st.locked && st.rdate === OPS.ymd(Date.now());
  // [web] 2026-12-03 다음 할 일: 맨 앞 한 건은 크게, 쌓인 일은 오른쪽에 종류별로 나눠 작게(줄마다 바로 처리하는 단추).
  //       위에서부터 처리하면 다음 것이 자동으로 올라온다(자동으로 넘어가는 화면은 누르는 순간 단추가 바뀌어 잘못 누르기 쉬워 쓰지 않음).
  //       본관·신관을 고르면(현황판·작업대와 같은 선택) 그 동 것만. 위치를 모르는 업무는 어느 동을 골라도 보인다(놓치지 않게)
  const qBtn = (attrs, txt) => `<button type="button" class="btn sm" ${attrs}>${esc(txt)}</button>`;
  function nextGroups(D, b) {
    const r = st.role, nowMin = D.nowMin, K = D.K, rows = K.rows, M = D.M;
    const inB = id => b === "all" || (M.rooms[id] || {}).b === b;
    const lab = x => (multiB() ? (M.buildings.find(q => q.id === x.r.b) || {}).name + " " : "") + x.r.no;
    const tNo = t => t.room ? (bTag(t) ? bTag(t) + " " : "") + t.room : "위치 없음";
    const G = [];
    if (r === "HK") {
      if (!K.hasDay) return null;
      const me = myName(), anyMine = me && rows.some(x => isMine(x.id, me));
      const pool = rows.filter(x => inB(x.id) && !(x.s && x.s.done) && (!anyMine || isMine(x.id, me)) && (x.type === "out" ? x.s && x.s.co && !x.s.ext : OPS.Svc.hkTodo(x)));
      const ing = pool.filter(x => x.type === "out" && x.s.start && !x.s.cleaned), sorted = ing.concat(OPS.Svc.hkSort(pool.filter(x => !ing.includes(x))));
      G.push({ k: "hk", label: "이어서 할 청소", items: sorted.map(x => {
        const s = x.s || {};
        const act = x.type === "out" ? (!s.start ? ["start", "청소 시작", "시작"] : !s.cleaned ? ["cleaned", "청소 끝 → 인스펙 대기", "청소 끝"] : ["done", "인스펙 완료 → 입실 가능", "인스펙 완료"]) : ["done", "청소 완료", "완료"];
        const why = s.prio ? `${s.prio.time} 입실 우선 준비라 먼저 합니다` : s.vip ? "VIP 객실이라 먼저 합니다" : x.type === "out" && x.sameDayIn ? "오늘 다시 손님이 들어오는 방이라 먼저 합니다" : x.type === "stay" ? `손님 요청 시간 ${(s.reply && s.reply.window) || "-"}` : "퇴실 순서대로";
        return { no: lab(x), t: (x.type === "out" ? (s.start && !s.cleaned ? "청소 중 — 끝나면 누르기" : s.cleaned ? "인스펙하기" : "청소하기") : "재실 청소"), why,
          btn: `<button type="button" class="btn main" data-svc="${act[0]}" data-id="${esc(x.id)}">${esc(act[1])}</button><button type="button" class="btn" data-room="${esc(x.id)}">객실 보기</button>`,
          sub: x.type === "out" ? (s.start && !s.cleaned ? "청소 중" : s.cleaned ? "인스펙" : "퇴실 청소") : "재실 청소", q: qBtn(`data-svc="${act[0]}" data-id="${esc(x.id)}"`, act[2]) };
      }) });
      // [web] 2026-12-08 키핑 부서장 · 책임: 린넨 사용량이 튄 날(설계 5-3 · 6-2). 다른 할 일 뒤(맨 마지막 묶음) · 0일이면 묶음이 비어 줄이 안 보임
      const spk = OPS.HkLinen && (b === st.rb || b === "all") && hkUseCan() && (!OPS.Auth || OPS.Auth.owner || OPS.Auth.head || OPS.Auth.lead) ? OPS.HkLinen.spikeDays(st.snaps) : 0;
      if (spk) G.push({ k: "lnspk", label: "린넨 사용량이 튄 날", n: spk, agg: true, items: [{ no: spk + "일", t: `린넨 사용량이 튄 날 ${spk}일(최근 14일)`, why: "점유 객실당 수건이 평소(최근 28일 가운데 값)보다 1.3배 넘게 많거나 0.7배보다 적은 날입니다. 미입력 · 고침이 많았는지 먼저 봅니다.",
        btn: `<button type="button" class="btn main" data-tab="desk">린넨 사용량 보기</button>`, sub: "재고 화면 「린넨 사용량」", q: qBtn(`data-tab="desk"`, "보기") }] });
      // [web] 2026-12-09 수건이 덜 돌아온 주(149 = 가 — 투입 − 회수가 앞 4주 평균보다 큼). 키핑 부서장 · 책임 · OWNER만, 없으면 묶음 없음
      const gap = OPS.HkLinen && OPS.HkLinen.gapAlert && (b === st.rb || b === "all") && hkUseCan() && (!OPS.Auth || OPS.Auth.owner || OPS.Auth.head || OPS.Auth.lead) ? OPS.HkLinen.gapAlert(st.snaps, OPS.HkLinen.todayOf()) : null;
      if (gap) G.push({ k: "lngap", label: "수건이 덜 돌아온 주", n: 1, agg: true, items: [{ no: gap.gap + "장", t: `수건이 덜 돌아온 주 ${gap.label} · 투입 − 회수 ${gap.gap}장(앞 ${gap.n}주 평균 ${gap.avg}장)`, why: "룸메이드가 센 투입과 회수의 차이입니다. 회수를 빠뜨렸는지 · 수건이 객실 밖으로 나갔는지 확인합니다(창고 실제 수량과는 대조하지 않음).",
        btn: `<button type="button" class="btn main" data-tab="desk">주별 보기</button>`, sub: "재고 화면 「린넨 사용량」 [주]", q: qBtn(`data-tab="desk"`, "보기") }] });
      // [web] 2026-12-09 폐기 확인 대기(설계 2-3): 확인하는 사람에게만, 24시간 넘은 건이 있으면 그 수를 함께
      if (OPS.LinenLedger && (b === st.rb || b === "all") && lgCan().review) { lgLoad(); const W = lgWait(), late = W.filter(s => OPS.LinenLedger.hoursSince(s.row.at, Date.now()) > OPS.LinenLedger.LATE_H).length;
        if (W.length) G.push({ k: "lgwait", label: "폐기 확인 대기", n: W.length, agg: true, items: [{ no: W.length + "건", t: `폐기 확인 대기 ${W.length}건${late ? ` · ${late}건은 24시간 넘음` : ""}`, why: "직원이 적은 폐기입니다. 맞으면 [모두 확인], 틀린 건만 [돌려보내기]. 확인해야 폐기 합계에 들어갑니다.",
          btn: `<button type="button" class="btn main" data-tab="desk">폐기 확인하기</button>`, sub: "재고 화면 「폐기」", q: qBtn(`data-tab="desk"`, "확인") }] }); }
      return { groups: G, idle: { t: anyMine ? `${me}님 담당 방에 지금 할 청소가 없습니다` : "지금 할 청소가 없습니다", why: "프론트가 퇴실 완료를 누르거나 재실 요청이 오면 여기에 뜹니다." } };
    }
    if (r === "FO") {
      const R = K.hasDay ? rows.filter(x => inB(x.id)) : [];
      const tItem = t => ({ no: tNo(t), t: t.title, why: `${OPS.kindName(t.kind)} · ${OPS.deptName(t.fromDept)}에서 보냄 · 지금 ${t.status}`, sub: t.title,
        btn: `<button type="button" class="btn main" data-open="${esc(t.id)}">업무 열기</button>`, q: qBtn(`data-open="${esc(t.id)}"`, "열기") });
      const ft = Core.sort(st.tasks.filter(t => t.toDept === "FO" && Core.isOpen(t) && t.status !== "완료 대기" && t.status !== "보류" && inBT(t, b)));
      // [web] 2026-12-04 성함이 다른 연박: 맨 위에서 한 번 눌러 확정(실제 퇴실 = 오늘 퇴실→입실 / 연박 맞음 = 재실). 확정 전에는 키핑 정비 목록에 없다
      const late = nowMin >= 11 * 60;
      G.push({ k: "chk", label: late ? "연박 확인 안 됨 · 11시 지남" : "연박 확인 필요", items: K.hasDay ? Array.from(K.sets["o-chk"] || []).filter(id => inB(id) && M.rooms[id]).sort().map(id => { const rr = M.rooms[id], fx = v => `data-stayfix="${v}" data-id="${esc(id)}"`; return { no: (multiB() ? rr.building + " " : "") + rr.no, t: "실제 퇴실인지, 연박이 맞는지 확정해 주십시오", why: (late ? "퇴실 시간(11시)이 지났습니다. " : "") + "예약표는 이어져 있지만 앞뒤 예약의 성함이 다릅니다. 확정하기 전에는 키핑 정비 목록에 올라가지 않습니다.",
        btn: `<button type="button" class="btn main" ${fx("out")}>실제 퇴실</button><button type="button" class="btn main" ${fx("stay")}>연박 맞음</button><button type="button" class="btn" data-room="${esc(id)}">객실 보기</button>`, sub: "실제 퇴실 / 연박", q: `<span class="nq-two">${qBtn(fx("out"), "퇴실")}${qBtn(fx("stay"), "연박")}</span>` }; }) : [] });
      G.push({ k: "reply", label: "키핑이 답을 기다림", items: R.filter(OPS.Svc.foNeeds).map(x => ({ no: lab(x), t: "키핑이 \"손님 아직 있음\"을 알렸습니다", why: "키핑이 방 앞에서 기다립니다. 레이트·연장·퇴실 완료 중 하나로 답해 주십시오.",
        btn: `<button type="button" class="btn main" data-room="${esc(x.id)}">객실 열고 답하기</button>`, q: qBtn(`data-room="${esc(x.id)}"`, "답하기") })) });
      G.push({ k: "def", label: "입실 객실 시설 하자", items: K.hasDay ? Array.from(K.sets["o-indefect"] || []).filter(id => inB(id) && M.rooms[id]).sort((a, b) => fmRoomBad(a) - fmRoomBad(b)).map(id => { const rr = M.rooms[id], pw = fmWorst(openFm(id)); return { no: (multiB() ? rr.building + " " : "") + rr.no, t: "오늘 입실 객실인데 시설 하자" + (pw ? " · " + fmPlanTxt(pw) : ""), why: "수리가 늦으면 다른 객실 배정(룸체인지)을 검토합니다.",
        btn: `<button type="button" class="btn main" data-room="${esc(id)}">객실 보기</button><button type="button" class="btn" data-tab="work">룸체인지</button>`, q: qBtn(`data-room="${esc(id)}"`, "보기") }; }) : [] });
      G.push({ k: "hot", label: "긴급 업무", items: ft.filter(t => t.priority === "긴급").map(tItem), more: `data-tab="work"` });
      G.push({ k: "ack", label: "입실 가능 확인", items: R.filter(x => OPS.Svc.foNeedsAck(x)).map(x => ({ no: lab(x), t: "입실 가능이 되었습니다", why: "확인을 누르면 키핑에 읽음이 남고, 손님 안내를 시작할 수 있습니다.",
        btn: `<button type="button" class="btn main" data-svc="foack" data-id="${esc(x.id)}">입실 가능 확인</button>`, q: qBtn(`data-svc="foack" data-id="${esc(x.id)}"`, "확인") })) });
      G.push({ k: "pre", label: "퇴실 시간 지남 · 퇴실 완료 전", more: `data-gotab="board" data-bfset="pre"`, items: nowMin >= 11 * 60 ? R.filter(x => x.type === "out" && !(x.s || {}).co && !(x.s || {}).ext && !(x.s || {}).late).map(x => ({ no: lab(x), t: "퇴실 시간이 지났는데 퇴실 완료 전", why: "손님이 나갔으면 퇴실 완료를, 늦게 나가면 레이트를 눌러야 키핑이 움직입니다.",
        btn: `<button type="button" class="btn main" data-room="${esc(x.id)}">객실 열기</button><button type="button" class="btn" data-gotab="board" data-bfset="pre">전체 보기</button>`, q: qBtn(`data-room="${esc(x.id)}"`, "열기") })) : [] });
      G.push({ k: "task", label: "받은 업무", items: ft.filter(t => t.priority !== "긴급").map(tItem), more: `data-tab="work"` });
      const noReq = K.hasDay && OPS.CTX.stayPolicy === "request" ? R.filter(x => x.type === "stay" && !(x.s || {}).reply && !OPS.Svc.ruleSkip(x)).length : 0;
      if (noReq) G.push({ k: "noreq", label: "재실 청소 요청 안 적음", n: noReq, agg: true, items: [{ no: noReq + "실", t: "재실 청소 요청을 아직 안 적은 객실", why: "요청을 적지 않으면 그 방은 정비하지 않습니다.",
        btn: `<button type="button" class="btn main" data-tab="svc">청소·재실에서 입력</button>`, sub: "청소·재실에서 한 번에", q: qBtn(`data-tab="svc"`, "입력") }] });
      return { groups: G, idle: { t: "지금 프론트가 먼저 할 일이 없습니다", why: "새 요청·확인할 것이 생기면 여기에 뜹니다." } };
    }
    if (r === "FM") {
      const inSet = K.sets["c-in"] || new Set();
      const fm = st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM" && t.status !== "완료 대기" && inBT(t, b));
      const rid = t => t.roomId || OPS.Rooms.resolve(t, M);
      const rank = t => (inSet.has(rid(t)) ? 0 : 2) + (t.priority === "긴급" ? 0 : 1);
      const sorted = fm.slice().sort((a, c) => (rank(a) - rank(c)) || (Core.sort([a, c])[0] === a ? -1 : 1));
      G.push({ k: "fm", label: "이어서 할 시설 업무", more: `data-tab="work"`, items: sorted.map(t => {
        const why = inSet.has(rid(t)) ? "오늘 손님이 들어오는 객실입니다. 15시 전에 끝나야 합니다." : t.priority === "긴급" ? "긴급 업무입니다." : "가장 오래 기다린 업무입니다.";
        return { no: t.room ? (bTag(t) ? bTag(t) + " " : "") + t.room : "-", t: t.title, why: why + ` (지금 ${t.status})`, sub: (t.priority === "긴급" ? "긴급 · " : "") + t.title,
          btn: `<button type="button" class="btn main" data-open="${esc(t.id)}">업무 열기</button>`, q: qBtn(`data-open="${esc(t.id)}"`, "열기") };
      }) });
      return { groups: G, idle: { t: "열린 시설 업무가 없습니다", why: "새 요청이 오면 화면 위 빨간 줄과 여기에 뜹니다." } };
    }
    return null;
  }
  const gN = g => g.n || g.items.length;
  // 예전과 같은 모양(맨 앞 한 건) + queue(남은 것, 종류별)
  function nextAction(D) {
    const R = nextGroups(D, st.rb); if (!R) return null;
    const groups = R.groups.filter(g => gN(g));
    const g0 = groups[0];
    if (!g0) return Object.assign({ done: true, queue: [] }, R.idle);
    const queue = groups.map(g => g === g0 ? (g.agg ? null : Object.assign({}, g, { items: g.items.slice(1), n: g.n ? g.n - 1 : 0 })) : g).filter(g => g && gN(g));
    return Object.assign({}, g0.items[0], { queue });
  }
  function deptTop() {
    if (st.locked || OPS.isMgr(st.role) || st.tab !== homeTab(st.role) || st.rdate !== OPS.ymd(Date.now()) || boardM() === DEMO) return "";
    let D; try { D = ctlData(); } catch (e) { return ""; }
    const n = nextAction(D);
    if (!n) return canCtl() ? hotelStrip(D) : "";
    const q = n.queue || [], qN = q.reduce((a, g) => a + gN(g), 0), SHOW = 3;
    // 동 고르기: 동마다 남은 일 수(맨 앞 한 건 포함)
    const cntB = id => { const R = nextGroups(D, id); return R ? R.groups.reduce((a, g) => a + gN(g), 0) : 0; };
    // 다른 동에 급한 일(키핑 답 기다림·입실 객실 하자·긴급 업무)이 있으면 그 단추에 빨간 표시 — 한 동만 보고 있어도 놓치지 않게
    const hotB = id => { const R = nextGroups(D, id); return R ? R.groups.filter(g => g.k === "chk" || g.k === "reply" || g.k === "def" || g.k === "hot").reduce((a, g) => a + gN(g), 0) : 0; };
    const bch = bPick(() => `<div class="chips nx-bc" role="group" aria-label="동 고르기">${rbList(D.M).map(bb => { const c = cntB(bb.id), h = bb.id !== st.rb && hotB(bb.id); return `<button type="button" data-rb="${esc(bb.id)}" aria-pressed="${bb.id === st.rb}" class="${h ? "hot" : ""}" ${h ? `title="급한 일 ${h}건"` : ""}>${esc(bb.name)}${c ? ` <b>${c}</b>` : ""}${h ? ` <i class="nb-hot">급함 ${h}</i>` : ""}</button>`; }).join("")}</div>`);
    // 휴대폰은 접어 둔다(펼치면 길어져 현황판이 한참 아래로 밀림). 펼침 여부는 다시 그려도 유지
    const qOpen = foldOpen("nxq", !(window.matchMedia && matchMedia("(max-width:760px)").matches));
    const qHtml = !q.length ? "" : `<details class="nx-q" data-fold="nxq" ${qOpen ? "open" : ""}><summary class="nx-qh">이어서 할 일 <b>${qN}</b>건 <span>· 위에서부터 처리하면 다음 것이 올라옵니다</span></summary><div class="nq-body">${q.map(g => `<div class="nq-g nq-${esc(g.k)}"><div class="nq-h"><b>${esc(g.label)}</b><span class="nq-n">${gN(g)}</span></div>
      <ul>${g.items.slice(0, (st.nqAll || {})[g.k] ? g.items.length : SHOW).map(x => `<li><span class="nq-no">${esc(x.no)}</span><span class="nq-s">${esc(x.sub || "")}</span>${x.q || ""}</li>`).join("")}</ul>${gN(g) > SHOW && !g.agg ? `<button type="button" class="lnk nq-more" data-nqall="${esc(g.k)}" aria-expanded="${!!(st.nqAll || {})[g.k]}">${(st.nqAll || {})[g.k] ? "접기" : `남은 ${gN(g) - SHOW}건 보기 ▾`}</button>` : ""}</div>`).join("")}</div></details>`;
    const card = `<section class="nextc ${n.done ? "idle" : ""} ${q.length ? "hasq" : ""}" aria-label="지금 우리 부서 다음 할 일"><div class="nx-top"><span class="nx-h">지금 ${esc(OPS.deptName(st.role))} 다음 할 일${multiB() && st.rb !== "all" ? ` · ${esc((D.M.buildings.find(bb => bb.id === st.rb) || {}).name || "")}만` : ""}</span>${bch}</div>
      <div class="nx-main"><div class="nx-b">${n.no ? `<b class="nx-no">${esc(n.no)}</b>` : ""}<div class="nx-t"><p>${esc(n.t)}</p><small>${esc(n.why)}</small></div></div>${n.btn ? `<div class="nx-a">${n.btn}</div>` : ""}</div>${qHtml}</section>`;
    return (canCtl() ? hotelStrip(D) : "") + card;   // [web] 2026-12-02 호텔 흐름 띠·운영 요약은 관리자·부서장만(일반 직원은 "다음 할 일"만) · 2026-12-08 프론트 전원 추가(canCtl)
  }
  function dashView() {
    const M = boardM(), demo = M === DEMO, now = Date.now(), D = OPS.Dash;
    const today = OPS.ymd(now);
    const T = D.totals(st.tasks, now), L = D.deptLoad(st.tasks, now);
    const by = roomTasks(M), needIds = new Set(), hotIds = new Set();
    by.forEach((ts, id) => { if (ts.some(t => Core.needsAck(t, st.role))) needIds.add(id); if (ts.some(t => t.priority === "긴급")) hotIds.add(id); });
    const K = demo ? null : kpiSets(M, by, needIds, hotIds);
    const go = (tab, extra) => `data-gotab="${tab}"${extra || ""}`;
    const kpi = (n, label, tone, attrs, title) => `<button type="button" class="kpi big ${n && tone ? "t-" + tone : ""}" ${attrs} title="${esc(title)}"><b>${n}</b><span>${esc(label)}</span></button>`;
    const taskKpis = `<div class="kpis big" role="group" aria-label="업무 숫자">
      ${kpi(T.hot, "긴급", "hot", go("work"), "긴급 열린 업무(보류 제외). 누르면 처리 대기")}
      ${kpi(T.late, "기한 초과", "warn", go("work"), "기한이 지난 열린 업무")}
      ${kpi(T.confirm, "완료 확인 대기", "acc", go("work"), "처리 부서가 끝냈다고 보고했고 요청 부서 확인이 남은 업무")}
      ${kpi(T.open, "열린 업무", "", go("work"), "접수·배정·진행·확인 대기·보류 전체")}
      ${kpi(T.hold, "보류", "", go("work"), "보류 중 업무")}
      ${kpi(T.doneToday, "오늘 완료", "ok", go("rooms"), "오늘 완료 처리된 업무. 누르면 보관함")}
    </div>`;
    // 현장 지금: 숫자마다 갈 화면이 있다
    const rows = K ? K.rows : [];
    const hkAck = rows.filter(OPS.Svc.hkNeedsAck).length, stayWait = rows.filter(x => x.type === "stay" && !(x.s || {}).reply).length;
    const dOpen = st.deliv.filter(OPS.Desk.isOpen), dSlow = dOpen.filter(d => now - d.at >= 30 * 60000).length, dFail = st.deliv.filter(d => d.fail && !d.cancel).length;
    const lostKeep = st.lost.filter(x => x.status === "보관").length;
    const line = (n, label, sub, attrs, tone) => `<button type="button" class="dline ${n && tone ? "t-" + tone : ""}" ${attrs}><b>${n}</b><span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><i aria-hidden="true">›</i></button>`;
    const fieldCard = `<section class="card"><h2>현장 지금</h2><p class="sub">누르면 처리하는 화면으로 갑니다.</p><div class="dlines">
      ${K && K.hasDay ? line(countIn(K.sets.reply), "프론트가 답할 것", "키핑 \"손님 아직 있음\" 알림 · 불출 \"못 함\"", go("board", ` data-bfset="reply"`), "hot") : ""}
      ${K && K.hasDay ? line(hkAck, "키핑 미확인", "새 퇴실 완료·재실 요청·우선 준비", go("svc"), "acc") : ""}
      ${K && K.hasDay ? line(stayWait, "재실 요청 미입력", "시간·청소 종류를 아직 안 적은 재실 객실(안 적으면 정비 안 함)", go("svc"), "") : ""}
      ${line(dOpen.length, "불출 진행 중", dSlow ? `30분 넘은 요청 ${dSlow}건` : "", go("work"), dSlow ? "warn" : "")}
      ${line(dFail, "불출 못 함(오늘)", "프론트가 고객에게 다시 안내", go("work"), "hot")}
      ${line(lostKeep, "분실물 보관 중", "", go("desk"), "")}
    </div>${K && !K.hasDay ? `<p class="sub" style="margin:10px 0 0">${esc(st.rdate.slice(5).replace("-", "/"))} 예약표가 없어 청소·재실 숫자는 뺐습니다.</p>` : ""}</section>`;
    const readyHtml = K && K.hasDay && (K.rc.total || K.arr.inn) ? `<section class="card rdy"><h2>입실 준비 <span class="sub" style="margin:0;font-weight:500">${esc(st.rdate.slice(5).replace("-", "/"))}${st.rdate === today ? " 오늘" : " 예정"}</span></h2>${readyBar(K.rc, K.arr, K.fresh, { go: true })}</section>` : "";
    // 부서별 열린 업무
    const depts = OPS.DEPTS.filter(d => d.id !== "MG"), max = Math.max(1, ...depts.map(d => L[d.id].open));
    const deptCard = `<section class="card"><h2>부서별 열린 업무</h2><p class="sub">받은 부서 기준. 막대 = 열린 업무 수.</p><div class="hbars">
      ${depts.map(d => { const o = L[d.id]; return `<button type="button" class="hb" ${go("work")} aria-label="${esc(d.name)} 열린 업무 ${o.open}건, 대기 ${o.wait}, 진행 ${o.doing}, 확인 대기 ${o.confirm}, 보류 ${o.hold}">
        <span class="hbl"><span class="dc dc-${d.id}">${icon(d.id, 16)}</span>${esc(d.name)}</span>
        <span class="hbt"><span class="hbf" style="width:${o.open ? Math.max(3, o.open / max * 100) : 0}%"></span><b>${o.open}</b></span>
        <span class="hbs">대기 ${o.wait} · 진행 ${o.doing} · 확인 대기 ${o.confirm} · 보류 ${o.hold}${o.hot ? ` · <span class="warnt">긴급 ${o.hot}</span>` : ""}${o.late ? ` · <span class="warnt">기한 초과 ${o.late}</span>` : ""}</span></button>`; }).join("")}
    </div></section>`;
    const old = D.oldest(st.tasks, 5);
    const oldCard = `<section class="card"><h2>오래 열린 업무</h2><p class="sub">보류 제외, 등록이 오래된 순. 누르면 업무를 엽니다.</p>${old.length ? `<div class="olist">${old.map(t => `<button type="button" class="ol" data-open="${esc(t.id)}"><span class="oa">${esc(D.dur(Math.round((now - t.createdAt) / 60000)))}</span><span class="ot"><span><span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${t.room ? esc((bTag(t) ? bTag(t) + " " : "") + t.room) + " · " : ""}${esc(t.title)}</span><small>${esc(OPS.deptName(t.toDept))} · ${esc(t.status)}</small></span></button>`).join("")}</div>` : `<div class="empty">열린 업무가 없습니다.</div>`}</section>`;
    // 응답 시간·반복
    const R = D.response(st.tasks, now, 7, 5);
    const respCard = `<section class="card"><h2>응답 시간 <span class="sub" style="margin:0;font-weight:500">최근 7일</span></h2><p class="sub">다른 부서가 보낸 업무가 등록부터 "시작"을 누를 때까지 걸린 시간의 가운데 값. 버튼을 누른 시각 기준이라 실제보다 늦게 잡힐 수 있습니다. 5건 미만이면 표시하지 않습니다.</p>
      <div class="resp">${depts.map(d => `<div class="rp"><span class="dc dc-${d.id}">${icon(d.id, 16)}</span><span class="rpn">${R[d.id].median == null ? `<span class="sub" style="margin:0">표본 ${R[d.id].n}건</span>` : `<b>${esc(D.dur(R[d.id].median))}</b><small>${R[d.id].n}건</small>`}</span></div>`).join("")}</div></section>`;
    const P = D.repeats(st.tasks, now, demo ? null : M, 30, 10);
    const rmax = Math.max(1, ...P.rooms.map(x => x.n)), cmax = Math.max(1, ...P.cats.map(x => x.n));
    const rank = (arr, mx, attr) => arr.length ? `<div class="hbars sm">${arr.map(x => `<${attr ? "button type=\"button\"" : "div"} class="hb" ${attr ? attr(x) : ""}><span class="hbl">${esc(x.label)}</span><span class="hbt"><span class="hbf" style="width:${Math.max(3, x.n / mx * 100)}%"></span><b>${x.n}</b></span></${attr ? "button" : "div"}>`).join("")}</div>` : `<div class="empty" style="padding:8px 0">두 번 이상 나온 객실이 없습니다.</div>`;
    const repCard = `<section class="card"><h2>반복 발생 <span class="sub" style="margin:0;font-weight:500">최근 30일 이슈·수리 ${P.n}건</span></h2>${P.enough ? `<div class="cols2"><div><h4 class="mini">객실</h4>${rank(P.rooms, rmax, x => `data-room="${esc(x.id)}" aria-label="${esc(x.label)}호 ${x.n}건, 누르면 객실 상세"`)}</div><div><h4 class="mini">분류</h4>${rank(P.cats, cmax)}</div></div>` : `<p class="sub" style="margin:0">기록이 10건 이상 쌓이면 표시합니다. 적은 표본의 순위는 우연과 구분되지 않습니다.</p>`}</section>`;
    const fresh = K ? K.fresh : {};
    const dates = weekChips();
    return `<section class="card dhead"><div class="rbar" style="margin:0"><h2 style="margin:0">통계</h2>
        <div class="chips dates">${dates.map(x => `<button type="button" data-rdate="${esc(x)}" aria-pressed="${x === st.rdate}">${esc(x.slice(5).replace("-", "/"))}${x === today ? " 오늘" : ""}</button>`).join("")}</div>
        ${bPick(() => `<div class="chips">${rbList(M).map(b => `<button type="button" data-rb="${esc(b.id)}" aria-pressed="${b.id === st.rb}">${esc(b.name)}</button>`).join("")}</div>`)}</div>
      <p class="sub" style="margin:8px 0 0">지금 <span data-now>${esc(hm(now))}</span> · 업무·청소·불출은 실시간${fresh.at ? ` · 객실 상태는 예약표 ${esc(hm(fresh.at))} 기준` : ""}${fresh.stale ? ` <span class="warnt">(어제 올린 예약표의 예정 값)</span>` : ""}${demo ? " · 객실 미등록이라 객실 숫자는 없습니다" : ""}</p></section>
      ${taskKpis}
      <div class="dgrid">${readyHtml}${fieldCard}${deptCard}${oldCard}${respCard}${repCard}</div>
      ${archStats()}
      ${snapCard()}${dutyCard()}${opsLogCard()}`;
  }

  function readyCard(K) {
    if (!K.hasDay) return "";
    if (!K.rc.total && !K.arr.inn) return "";
    return `<section class="card rdy"><h2>입실 준비 <span class="sub" style="margin:0;font-weight:500">${esc(st.rdate.slice(5).replace("-", "/"))}${st.rdate === OPS.ymd(Date.now()) ? " 오늘" : " 예정"}</span></h2>${readyBar(K.rc, K.arr, K.fresh)}</section>`;
  }

  // [web] 과거 청소표 이력: { 날짜: { main|annex: { 호수: 청소 종류 } } }. 전체 청소 날짜의 기준점이 된다(처음엔 지난 청소표를 올려서 맞춘다)
  function cleanHistory(cl, bm) {
    const h = {}, src = b => (bm.main === b ? "main" : bm.annex === b ? "annex" : b);
    const put = (date, kinds) => Object.entries(kinds || {}).forEach(([id, k]) => { const i = id.indexOf("-"); if (i < 0 || !date) return; const sk = src(id.slice(0, i)); ((h[date] = h[date] || {})[sk] = h[date][sk] || {})[id.slice(i + 1)] = k; });
    Object.values(st.days || {}).forEach(d => { if (d && d.cleanSheet) put(d.date || d.id, d.cleanSheet); });
    (cl || []).forEach(c => put(c.date, c.kinds));
    return h;
  }
  // [web] 예약표가 오래되면 경고(연장·조기 퇴실·객실 이동이 빠질 수 있다)
  // [web] 2026-12-09 예약표 자동 반영(0045, 10분마다). 켜져 있으면 "n시간 전 예약표" 경고 대신 이 줄을 쓴다.
  //   큰 변화 대기(결정 92 = 가): 프론트 · 관리에게 숫자(재실 · 퇴실 · 입실 전→후)와 [확인하고 반영] — 누르면 서버가 멈춰 둔 반영을 그대로 저장.
  //   멈춤(마지막 성공 30분 넘음 · 3번 연속 실패): 빨간 줄 + 원인(서버가 만든 글) + "예약표를 올려서 이어 가기". 정상이면 줄 없음.
  const RESV_STALE = 30 * 60000;
  function resvLine() {
    if (OPS.SB && (!st.sync || Date.now() - st.sync.at > 60000)) loadSync();
    const r = st.resvSync;
    if (!r || (!r.last_ok_at && !r.hold_at && !r.fail_streak)) return null;   // 연동 전 — 예전 경고
    if (r.hold_at) {
      const d = r.hold_diff || {}, b = d.before || {}, a = d.after || {}, ar = (k, t) => b[k] !== a[k] ? `${t} ${+b[k] || 0}→${+a[k] || 0}` : "";
      const nums = [ar("stay", "재실"), ar("out", "퇴실"), ar("inn", "입실"), d.lost ? `진행 중인 방 ${+d.lost}실이 빠짐` : ""].filter(Boolean).join(" · ");
      return canDrop()
        ? `<div class="stale resvhold" role="alert">⚠️ <b>예약표가 크게 바뀌어 자동 반영을 멈췄습니다</b>${nums ? ` · ${esc(nums)}` : ""}<br>예약표가 맞으면 → <button type="button" class="btn sm" data-resvok>확인하고 반영</button> · 틀렸으면 예약표를 고치면 10분 안에 다시 읽습니다</div>`
        : `<p class="stale" role="status">예약표가 크게 바뀌어 프론트가 확인하는 중입니다 — 확인 전까지는 지금 객실 상태 그대로</p>`;
    }
    const ok = r.last_ok_at ? Date.parse(r.last_ok_at) : 0;
    if (ok && Date.now() - ok <= RESV_STALE && (r.fail_streak || 0) < 3) return "";
    const why = r.fail_streak && r.last_msg ? esc(String(r.last_msg).slice(0, 140)) : "자동 반영 소식이 없습니다(예약표 스크립트 확인)";
    return `<p class="stale" role="alert">⚠️ <b>예약표 자동 반영 멈춤</b> · 마지막 성공 ${ok ? esc(hm(ok)) : "없음"} · ${why} — 그동안은 예약표를 올려서 이어 가세요</p>`;
  }
  async function resvConfirm(btn) {
    if (!OPS.SB) return;
    if (btn) btn.disabled = true;
    try {
      const { data, error } = await OPS.SB.rpc("gsheet_resv_confirm");
      if (error) { flash("반영 안 됨: " + (error.message || "다시 눌러 주십시오")); if (btn) btn.disabled = false; return; }
      flash(`예약표를 반영했습니다 · 바뀐 방 ${+(data && data.n) || 0}실 — 다음은 객실 상태를 확인하세요`);
      st.resvSync = null; st.sync = null; loadSync();
    } catch (e) { flash("반영 안 됨: 연결을 확인하고 다시 눌러 주십시오"); if (btn) btn.disabled = false; }
  }
  // [web] 2026-12-14 대표 결정 239(조건 3): 예약표 자동 반영 멈춤 · 큰 변화 대기는 프론트 · 관리 · OWNER 화면 맨 위에 크게(어느 메뉴에서든).
  //   그 사람들의 판 · 청소 화면 안에서는 같은 줄을 다시 그리지 않는다(맨 위 하나). 키핑 · 시설은 지금처럼 판 · 청소 화면 안 한 줄.
  function resvTop() {
    if (!canDrop() || !OPS.SB) return "";
    const rl = resvLine();
    return rl ? `<div class="resvtop">${rl}</div>` : "";
  }
  // [web] 2026-12-14 대표 결정 239(조건 2): 판 위에 "예약표 마지막 반영 n분 전" 늘 표시(정상일 때). 멈춤 · 대기는 위 경고가 대신.
  //   [지금 반영]은 두지 않음 — 예약표 연동은 회사 계정 스크립트가 보내는 방식(push)이라 OPS 서버가 지금 읽게 할 길이 없다(Ops에 제안만).
  function resvAgeLine() {
    const r = st.resvSync;
    if (!r || !r.last_ok_at || r.hold_at || resvLine() !== "") return "";
    const ok = Date.parse(r.last_ok_at), m = Math.max(0, Math.floor((Date.now() - ok) / 60000));
    return `<p class="sub resvage" role="status">예약표 마지막 반영 <b>${m < 1 ? "방금" : m + "분 전"}</b>(${esc(hm(ok))}) · 화면의 예약자 정보 = 최신 예약표 · 바꿀 것은 예약표에서 → 10분 안에 반영</p>`;
  }
  function staleLine() {
    const rl = resvLine(); if (rl !== null) return rl && canDrop() && OPS.SB ? "" : rl;
    const M = st.master, at = M && M.src && M.src.reservation && M.src.reservation.at;
    if (!at) return "";
    const h = Math.floor((Date.now() - at) / 3600e3);
    return h >= 6 ? `<p class="stale">예약표가 ${h}시간 전 것입니다(${esc(hm(at))}). 연장·조기 퇴실·객실 이동이 빠졌을 수 있으니 최신 예약표를 다시 올려 주십시오(권장: 10시·14시).</p>` : "";
  }
  // 객실 목록은 그대로 두고, 그날 상태(퇴실·입실·연박)만 예약표·청소표로 덧입힌다
  // [web] 현황판: 경고(어제 예약표·저장 실패·보기 전용·이 기기 전용·상태 없음)만 밖에 두고, 평상시 상태 줄은 "상태·표시 설명" 안으로
  // 배치도 보기: 경고(어제 예약표 · 예약표 멈춤 · 상태 없음)만 밖에, 평상시 반영 시각 · 연결은 배치도 상태등 줄(fpLamp) 하나로
  function fpWarn() { const d = dayDoc(st.rdate); return staleLine() + (!(d && (d.rooms || d.cleanSheet)) ? dayNote(true) : ""); }
  function boardStatus() {
    const d = dayDoc(st.rdate), db = Store.backend && st.store === "db";
    const warn = st.saveErr || st.readOnly || !db;
    return staleLine() + resvAgeLine() + (!(d && (d.rooms || d.cleanSheet)) ? dayNote(true) : "") + (warn ? liveLine() : "");
  }
  function dayNote(noStale) {
    const d = dayDoc(st.rdate);
    if (d && (d.rooms || d.cleanSheet)) {
      const src = d.src || {};
      return (noStale ? "" : staleLine()) + `<p class="sub" style="margin:0 0 6px">${esc(st.rdate.slice(5).replace("-", "/"))} 상태: ${[src.reservation ? "예약표 " + hm(src.reservation.at) : "", src.clean ? "청소표 " + hm(src.clean.at) : "", manualOn(st.rdate) ? "직접 추가 예약" : ""].filter(Boolean).map(esc).join(" · ")} 반영</p>`;
    }
    const last = Object.keys(st.days).filter(k => st.days[k] && (st.days[k].rooms || st.days[k].cleanSheet)).sort().pop();
    return `<p class="sub" style="margin:0 0 6px">${esc(st.rdate.slice(5).replace("-", "/"))} 숙박 상태가 아직 없습니다. 객실판은 그대로 쓰고, 예약표를 올리면 퇴실·입실·연박이 표시됩니다${last ? ` (마지막 반영 ${esc(last.slice(5).replace("-", "/"))})` : ""}.</p>`;
  }

  // ---------- 청소·재실(프론트 ↔ 키핑) ----------
  // [web] 2026-12-09 대표 결정 96 = 가: 오늘 · 어제는 기록 단추 그대로(야간 자정 넘긴 마무리), 이틀 전부터는 보기만.
  //   그 전 날짜 고침 = 부서장이 「감사 로그」에서 되돌리기(0039) — 새 고침 길을 만들지 않는다. 앞날(내일 · 예정)은 막지 않는다. 서버 규칙은 그대로(화면 · 누름 처리에서 막음)
  const PAST_LOCK_MSG = "이틀 전 날짜는 보기만입니다";
  const pastLockOf = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d < OPS.Stays.addDays(OPS.ymd(Date.now()), -1);
  const pastLock = () => pastLockOf(st.rdate);
  const pastBlock = () => { if (!pastLock()) return false; flash(PAST_LOCK_MSG); return true; };   // 누름 처리 맨 앞: 지난 화면(그려 둔 단추 · 엔터 저장)이 쓰지 못하게
  const pastNote = () => pastLock() ? `<p class="plock" role="status"><b>이틀 전 날짜는 보기만</b> — 고칠 것은 부서장이 「감사 로그」에서 되돌립니다</p>` : "";
  function svcSubscribe() {
    if (st.svcDate === st.rdate || !Store.backend) return;
    if (st.svcUnsub) { try { st.svcUnsub(); } catch (e) {} }
    st.svcDate = st.rdate; st.svc = {}; st.svcGot = "";
    st.svcUnsub = Store.watchWhere(COL.roomSvc, "date", st.rdate, list => {
      const o = {}; list.forEach(x => { if (x.roomId) o[x.roomId] = x; }); st.svc = o; st.svcGot = st.svcDate;   // svcGot = 이 날짜 청소 기록을 한 번이라도 받았다(배정 변경 표시의 기준을 그 전에 만들지 않게)
      if (st.tab === "svc" || st.tab === "board" || st.tab === "dash" || st.tab === "ctl" || st.openRoomId) soon();   // [web] 운영 상황판도
    }, e => flash("청소 기록 동기화 오류: " + (e && e.message || e)));
    // [web] 어제 기록도 함께(어제 입실 가능까지 못 간 퇴실 객실을 오늘 화면에 띄우려고). 오늘을 볼 때만
    if (st.svcPrevUnsub) { try { st.svcPrevUnsub(); } catch (e) {} st.svcPrevUnsub = null; }
    st.svcPrev = {};
    if (st.rdate === OPS.ymd(Date.now())) {
      st.svcPrevUnsub = Store.watchWhere(COL.roomSvc, "date", OPS.Rooms.addDays(st.rdate, -1), list => {
        const o = {}; list.forEach(x => { if (x.roomId) o[x.roomId] = x; }); st.svcPrev = o;
        if (st.tab === "svc" || st.tab === "board" || st.tab === "ctl") soon();
      }, () => {});
    }
  }
  // [web] 어제 퇴실 객실 중 입실 가능(또는 연장)까지 못 간 방. 어제 이 프로그램을 쓴 흔적이 있을 때만(안 쓴 날을 미완료로 오해하지 않게)
  function prevOpen() {
    const prev = OPS.Rooms.addDays(st.rdate, -1), P = st.svcPrev || {};
    if (st.rdate !== OPS.ymd(Date.now()) || !dayDoc(prev)) return [];
    if (!Object.values(P).some(x => x && (x.co || x.done))) return [];
    const M = boardM();
    return Object.keys(M.rooms).filter(id => { const s = roomState(id, prev); if (!s || (s.stay !== "퇴실" && s.stay !== "퇴실·입실")) return false; const d = P[id]; return !(d && (d.done || d.ext)); })
      .map(id => ({ id, r: M.rooms[id], d: P[id] || {} }));
  }
  function prevCard() {
    let list = prevOpen(); if (!list.length) return "";
    if (multiB() && st.svcB) list = list.filter(x => x.r.b === st.svcB);   // 위에서 고른 동만
    const sure = list.filter(x => x.d.co), none = list.filter(x => !x.d.co);
    if (!sure.length && !none.length) return "";
    const prev = OPS.Rooms.addDays(st.rdate, -1), stage = d => d.cleaned ? "인스펙 대기" : d.start ? "청소 중" : "청소 대기";
    return `<section class="card ${sure.length ? "prevc" : "prevn"}">${sure.length ? `<h2>어제(${esc(prev.slice(5).replace("-", "/"))}) 입실 가능까지 못 간 퇴실 객실 <span class="c">${sure.length}</span></h2>
      <p class="sub hint">퇴실 완료는 됐는데 인스펙(입실 가능)이 안 끝났습니다. 오늘 손님이 들어가기 전에 확인하고, 끝났으면 어제 화면에서 마무리하십시오.</p>
      <div class="prevl">${sure.slice(0, 40).map(x => `<button type="button" class="prevr" data-room="${esc(x.id)}"><b>${esc(rLabel(x.r))}</b><span>${esc(stage(x.d))}</span></button>`).join("")}</div>` : ""}
      ${none.length ? `<p class="sub prevnone">어제 퇴실 객실 중 <b>${none.length}실</b>은 이 프로그램에 퇴실·청소 기록이 없습니다(다른 방법으로 처리했을 수 있음).</p>` : ""}
      <div class="acts"><button type="button" class="btn ${sure.length ? "main" : ""}" data-rdate="${esc(prev)}">어제 화면 열기</button></div></section>`;
  }
  const svcRows = () => { const M = boardM(); return M === DEMO || !(dayDoc(st.rdate) || manualOn(st.rdate)) ? [] : autoReq(OPS.Svc.rows(M, id => roomState(id, st.rdate), st.svc, st.crules, st.rdate)); };
  // [web] 재실 요청 자동: 프론트가 직접 넣은 요청(청소 X 포함)이 없을 때 ① 청소표 메모의 시간 ② 설정이 "기본 정비"면 기본 시간대
  //       ③ 고정 청소 규칙(객실 상세에서 한 번 정해 둔 것)
  //       저장하지 않고 보여 줄 때 붙인다(프론트가 고치면 그때 저장). at 0 → 키핑 깜빡임 없음
  function autoReq(rows) {
    const dd = dayDoc(st.rdate) || {}, req = dd.requests || {}, reqAt = dd.requestsAt || {}, def = OPS.CTX.stayPolicy === "default";
    const [wf, wt] = (OPS.CTX.stayWin || "10:00~16:00").split("~");
    return rows.map(x => {
      // [web] 2026-12-18 결정 197 = 가(0060): 프론트가 넣은 요청이 있어도 청소표 시간이 그보다 나중에 바뀌었으면 청소표 시간을 보인다(보여 줄 때만)
      if (x.type === "stay" && x.s && x.s.reply && OPS.Svc.reqPick(x.s, req[x.id], reqAt[x.id]) === "sheet") {
        const q = req[x.id], r = x.s.reply, keep = r.type === "time";
        return Object.assign({}, x, { s: Object.assign({}, x.s, { reply: Object.assign({}, keep ? r : { type: "time", kinds: ["정비"], items: "" }, { type: "time", window: q.from + "~" + q.to, from: q.from, to: q.to, at: keep ? r.at : 0, by: "청소표", auto: "sheetNewer", opsAt: r.at || 0 }) }) });
      }
      if (x.type !== "stay" || (x.s && (x.s.reply || x.s.done))) return x;
      const q = req[x.id], from = q ? q.from : wf, to = q ? q.to : wt;
      // [web] 2026-12-04 ③ 고정 청소 규칙: 오늘이 규칙의 청소 날이면 요청으로 올리고(메모 = 고정 메모), 아니면 기본 정비도 넣지 않는다. 청소표 메모의 시간이 있으면 그것이 먼저
      const rl = x.rule || null;
      if (!q && rl && !rl.due) return x;
      if (!q && !rl && !def) return x;
      const src = q ? "sheet" : rl ? "rule" : "default";
      return Object.assign({}, x, { s: Object.assign({}, x.s, { reply: { type: "time", window: from + "~" + to, from, to, kinds: ["정비"], items: src === "rule" ? rl.memo : "", at: 0, by: src === "sheet" ? "청소표" : src === "rule" ? "고정 규칙" : "기본 정비", auto: src } }) });
    });
  }
  const autoChip = s => s && s.reply && s.reply.auto ? `<span class="chip auto" title="${s.reply.auto === "sheet" ? "청소표 메모의 시간" : s.reply.auto === "sheetNewer" ? "OPS에 넣은 요청보다 청소표 시간이 나중에 바뀌어 청소표 시간을 보입니다(OPS에서 다시 고치면 그 값이 보임)" : s.reply.auto === "rule" ? "객실 상세에서 정해 둔 고정 청소 규칙" : "설정: 재실 기본 정비"}">${s.reply.auto === "sheet" ? "청소표 요청" : s.reply.auto === "sheetNewer" ? "청소표(나중에 바뀜)" : s.reply.auto === "rule" ? "고정 규칙" : "기본 정비"}</span>` : "";
  // 고정 규칙으로 올라온 요청은 옆의 "고정: 수·금" 꼬리표가 같은 뜻이라 "고정 규칙" 꼬리표를 따로 붙이지 않는다(stayRow)
  // [web] 2026-12-04 고정 청소 규칙: 정하고 고치는 것 = 프론트 · 관리 화면(프론트 · 관리 부서 · SYSTEM OWNER). 서버도 같은 범위만 저장을 받는다(객실 목록과 같은 규칙)
  const canRule = () => showVac();
  // 프론트 목록의 줄에 붙이는 표시: 어떤 규칙인지(요일 · 매일 · 요청 있을 때만), 점검 제외 여부. 키핑 · 시설 화면에는 붙이지 않는다
  const ruleChip = x => x && x.rule && canRule() ? `<span class="chip auto" title="고정 청소 규칙${x.rule.memo ? " · 메모: " + esc(x.rule.memo) : ""}${x.rule.chk7 ? "" : " · 장기 투숙 점검 제외"}">고정: ${esc(OPS.Svc.ruleLabel(x.rule))}</span>` : x && x.fmemo && canRule() ? `<span class="chip auto" title="고정 메모만 등록한 객실(청소는 평소대로)">고정 메모</span>` : "";
  const SVC_CLS = { "입실 가능": "ok", "인스펙 대기": "go", "청소 중": "go", "손님 아직 있음": "warn", "연장·청소 없음": "off", "완료": "ok", "청소 완료": "ok", "시간 확정": "go", "쓰레기·수건만": "go", "퇴실 완료·청소 대기": "go", "회신 대기": "wait", "발송 전": "wait", "요청 없음": "wait", "퇴실 전": "wait", "청소 없음": "off", "무응답·청소 없음": "off" };
  const rLabel = r => { const ns = nsOf(OPS.Rooms.roomId(r.b, r.no)); return (multiB() ? (r.building || "") + " " : "") + r.no + (ns ? " · " + ns : ""); };   // [web] 비판매 객실은 이유를 붙인다
  // [web] 재실 청소 종류: 전체재실(체크인 기준 3박째마다·마지막 전체재실 기준, 빠지면 이월) / 재실청소(그 사이 날 간단 정비)
  const forceChip = x => (x && x.force ? `<span class="kd force" title="장기 투숙 점검: 요청이 없어도 전체재실">${esc(String(x.day))}일 점검</span>` : "") + (x && x.s && x.s.kindSet ? `<span class="kd set" title="${esc(whoLine(x.s.kindSet))}">직접 지정</span>` : "");
  const tyCls = x => x && x.type === "out" ? (x.sameDayIn ? "ty-out ty-oi" : "ty-out") : x && x.type === "stay" ? "ty-stay" : "";   // [web] 줄마다 퇴실·퇴입·재실 색

  const tAt = o => (o && o.at ? hm(o.at).split(" ")[1] : "");
  // [web] 청소·재실 요약 숫자. 아래 단락(foView·hkView)과 같은 기준으로 센다
  function svcCounts(list) {
    const S = OPS.Svc, st0 = list.filter(x => x.type === "stay"), ot = list.filter(x => x.type === "out");
    return {
      stay: st0.length,
      sNo: st0.filter(x => !x.s.reply && !x.s.done && !(canRule() && S.ruleSkip(x))).length,   // 고정 규칙으로 오늘 청소가 없는 객실: 프론트 · 관리 화면에서는 따로 센다(키핑 · 시설 화면은 전처럼 "요청 없음")
      sRule: canRule() ? st0.filter(x => S.ruleSkip(x)).length : 0,
      sReq: st0.filter(x => !x.s.done && S.stayWork(x.s)).length,
      sX: st0.filter(x => !x.s.done && x.s.reply && !S.stayWork(x.s)).length,
      sDone: st0.filter(x => x.s.done).length,
      sForce: st0.filter(x => S.forceDue && S.forceDue(x)).length,   // 장기 투숙 점검(요청이 없어도 전체 청소)
      out: ot.length,
      oPre: ot.filter(x => !x.s.co && !x.s.ext && !x.s.done).length,
      oIng: ot.filter(x => x.s.co && !OPS.Svc.isReady(x.s) && !x.s.ext).length,
      oRdy: ot.filter(x => OPS.Svc.isReady(x.s) && !x.s.ext).length,
      oExt: ot.filter(x => x.s.ext).length
    };
  }
  // [web] 요약 숫자 → 이동할 단락. 프론트·시설(foView)과 키핑(hkView)의 단락 이름이 다르다
  const SV_GO = {
    fo: { stay: "#sv-stay", force: "#sv-stay", sRule: "fo-s-rule", sNo: "fo-s-no", sReq: "fo-s-req", sX: "fo-s-req", sDone: "fo-s-done", out: "#sv-out", oPre: "fo-o-pre", oIng: "fo-o-ing", oRdy: "fo-o-rdy", oExt: "fo-o-ext" },
    hk: { stay: "#sv-stay", force: "#sv-stay", sNo: "hk-s-off", sReq: "hk-s-todo", sX: "hk-s-off", sDone: "hk-s-done", out: "#sv-out", oPre: "hk-o-pre", oIng: "hk-o-todo", oRdy: "hk-o-done", oExt: "hk-o-ext" }
  };
  function jumpTo(el, block) {
    if (!el) return false;
    const d = el.closest("details.secd"); if (d && !d.open) d.open = true;
    el.scrollIntoView({ block: block || "start", behavior: "smooth" });
    el.classList.remove("jump"); void el.offsetWidth; el.classList.add("jump");
    setTimeout(() => el.classList.remove("jump"), 1600);
    return true;
  }
  function svGo(k) {
    // [web] 2026-12-09 프론트 · 관리: 「재실 청소 요청」 목록을 없애서 재실 숫자 · 키핑 미확인은 청소표 카드를 그 방들로 거른다(퇴실 숫자는 아래 퇴실 단락으로 그대로)
    // [web] 2026-12-17 전체 점검: 키핑 부서장 · 하우스맨도 숫자를 누르면 위 표가 그 방들로 걸러진다(전에는 아래 옛 목록으로 6000px 넘게 내려가고, 그 단락이 없으면 숫자가 있어도 "해당하는 객실이 없습니다")
    if ($("ctCard") && (st.role === "HK" || !$("sv-stay")) && k in ctXF()) { st.ctF = k; st.bulk = false; render(); jumpTo($("ctCard")); return; }
    if (k === "ack") { jumpTo(document.querySelector("#view .srow.pend")); return; }
    const t = SV_GO[st.role === "HK" ? "hk" : "fo"][k]; if (!t) return;
    if (t[0] === "#") { jumpTo(document.querySelector(t)); return; }
    const d = document.querySelector(`details.secd[data-sec="${CSS.escape(t)}"]`);
    if (!d) { flash("해당하는 객실이 없습니다."); return; }
    if (!d.open) { d.open = true; mem.set("sec:" + t, "1"); }
    jumpTo(d);
  }

  // ---------- [web] 2026-12-08 청소 · 재실표 새 폼 1차(대표 결정 74 = 가 · docs/청소재실표-새폼-설계.md) ----------
  // 부서장 · 프론트 「청소 · 재실」 맨 위: 연동 줄 + 요약 칩 4개 + [표 | 판]. 표 = 청소표 줄 순서(객실청소 → 재실청소 → 전체재실 · 그 안에 객실구분),
  //   칸 = 호수 · 객실구분 · 청소 · 담당(+ 청소표와 다름) · 요청 · 상태 · 린넨(걷음 자리만) · 다음 단추 1개. 판 = 층마다 한 줄, 칸 = 객실, 누르면 방 창.
  //   단추는 기존 단계 단추(data-svc)를 그대로 쓴다 → 저장 · 린넨 자동 기록 · 서버 규칙(0032 프론트 처리)이 같다. 도어락 · 연락처 · 청소표(시트) 메모 원문은 넣지 않는다(2차: OPS에서 적는 청소 요청 메모만 보임).
  //   룸메이드(일반 · 업체) 화면은 그대로. 아래 기존 목록은 2차 PR에서 정리한다.
  // [web] 2026-12-09 새 폼 2차(대표 지시 2026-12-08 13:48 · 결정 87 = 가 · 88 = 가): 칸 순서를 구글 청소표처럼 호수 · 타입 · 청소 종류 · 담당 · 요청 시간 · 메모 · 상태 · 단추.
  //   타입 = 기준표(linenCfg/main)의 짧은 이름(short) 한 곳, 없으면 앞 4글자(전체 이름은 title). 요청 시간 = 따로 한 칸, 누르면 방 창(요청 입력은 거기 그대로).
  //   메모 = 기존 roomSvc 메모 칸(s.memo, OPS.Svc.setMemo) — 새 저장 칸 없음 · 표를 보는 사람이 그대로 적음(서버 규칙 0021 프론트 전용 칸 아님). 린넨 "걷음" 빈 자리 칸은 뺐다(채우는 코드가 없었음).
  //   휴대폰(600px 이하): 타입은 호수 옆 작게, 요청 시간 · 메모는 내용이 있을 때만 방 줄 바로 아래 한 줄(ctsub), 메모가 비면 방 줄 안 ✎ 하나(44px) — 한 화면에 방을 많이 보이게(Ops 검토 12/9)
  // [web] 2026-12-12 대표 지시(약 12:55 UTC "청소 재실 폼도 부서마다 다르게 나오는것같음 키핑 쪽 디자인으로 모두 고정해야함"): 청소표 표를 전체 화면을 쓰는 모든 부서가 본다
  //   (전: 프론트 · 관리 · 키핑 배정하는 사람만 — 하우스맨 · 시설 부서장은 표가 없었음). 단순 화면(룸메이드 · 시설 일반)은 그대로. 시설은 보기만(ctRo)
  //   로그인 없는 시험판의 키핑 전체 화면(부서장 표시 없음 = 예전 룸메이드 전체 화면)은 예전처럼 표 없음 — 로그인한 키핑 일반 직원은 단순 화면이라 표가 없고, 하우스맨만 전체 화면
  const ctShow = () => st.role === "FO" || OPS.isMgr(st.role) || (st.role === "FM" && !fieldSimple())
    || (st.role === "HK" && !fieldSimple() && (OPS.Auth ? true : (asgUi() || OPS.headOf("HK"))));
  const ctRo = () => st.role === "FM";
  const ctMemoCan = () => st.role === "FO" || OPS.isMgr(st.role) || (st.role === "HK" && (asgUi() || OPS.headOf("HK")));   // 청소표 메모 적는 사람(전과 같음 — 표를 새로 보게 된 하우스맨 · 시설은 메모 보기만)
  const ctRows = list => list.filter(x => x.type === "out" || (x.s && x.s.done) || OPS.Svc.hkTodo(x));
  const ctBlock = x => x.type === "out" && !(x.s && (x.s.co || x.s.done || x.s.ext)) && (OPS.Svc.foNeeds(x) || !!(x.s && x.s.stillIn));
  const ctLeft = x => !(x.s && (x.s.done || x.s.ext));
  const ctDone = x => x.type === "out" ? !!(x.s && x.s.done && !x.s.ext) : false;
  function ctNext(x) {   // [이름, data-svc] — 줄마다 다음 한 단계만
    const s = x.s || {};
    if (s.done || s.ext) return null;
    if (x.type !== "out") return ["청소 완료", "done"];
    if (!s.co) return st.role === "HK" ? ["퇴실 확인·시작", "hkcostart"] : ["퇴실 완료", "co"];
    if (!s.start) return ["청소 시작", "start"];
    if (!s.cleaned) return ["청소 끝", "cleaned"];
    return ["인스펙 끝", "done"];
  }
  const ctReq = x => { const s = x.s || {}; if (x.type === "out") return s.prio ? "입실 " + s.prio.time : s.late ? "레이트 " + s.late.time : ""; const r = s.reply; return !r ? "" : r.type === "time" ? (r.window || "") : r.type === "refuse" ? (r.items === "수건만" ? "수건만" : r.items ? "쓰레기·수건만" : "청소 X") : r.type === "none" ? "무응답" : "요청만"; };
  // [web] 2026-12-18 결정 326 = 가: 채팅 글로 넣은 요청(reply.cm)은 작은 「채팅」 표시 — 누르면 커맨드 센터의 그 글(OPS.Chat.open)
  const ctChat = x => { const r = x && x.s && x.s.reply; return r && r.cm && !r.auto ? ` <button type="button" class="lnk ctchat" data-chatgo="${+r.cm}" title="채팅 글에서 넣은 요청 — 누르면 그 글">채팅</button>` : ""; };
  const ctKind = (k, past) => KIND_CLS[k] ? `<span class="kd ${KIND_CLS[k][0]} ctk${past ? " past" : ""}" title="${esc(kindLabel(k))}"><span class="ctkl">${esc(kindLabel(k))}</span><span class="ctks" aria-hidden="true">${k === "객실청소" ? "퇴실" : k === "전체재실" ? "전체" : "재실"}</span></span>` : esc(k || "");   // 휴대폰은 짧은 이름(퇴실 · 재실 · 전체 — 배정 화면 층별 보기와 같은 말)
  // 짧은 타입: 기준표 한 곳(linenCfg/main.short = { 타입: 짧은 이름 }) → 없으면 앞 4글자. 실제 타입 이름은 저장소에 넣지 않는다(화면에서 넣음)
  const ctTypeFull = x => asgTypeOf(x) || lnTypeOf(x.r);
  // [web] 2026-12-11 대표 지적("청소표 1Ct정리 왜 안되었는지 ? 현재 청소표랑 맞춰서 타입 넣어야함"): 그날 청소표 객실구분이 없으면
  //   ① 전날 청소표 객실구분 글자 ② 예약표 긴 이름을 청소표 꼴로 줄인 것("C(2인실)" · "SD 2인", OPS.SeochoCT.typeLabel — 내일 청소표 자동 생성과 같은 함수) ③ 그 밖은 전처럼
  const prevSheetTypeOf = id => { const d = dayDoc(OPS.Rooms.addDays(st.rdate, -1)); const v = d && d.cleanType && d.cleanType[id]; return v ? String(v).trim() : ""; };
  const ctTypeLabel = x => { const raw = String((x.r && x.r.type) || "").trim(), CT = OPS.SeochoCT; if (!raw || !CT || !CT.typeLabel) return ""; let v = CT.typeLabel(raw, "main"); if (v === raw) v = CT.typeLabel(raw, "annex"); return v && v !== raw ? v : ""; };   // 본관 꼴("1C type…")과 신관 꼴("[…] Studio Double 2인")은 겹치지 않아 둘 다 시도(동 id가 지점마다 다를 수 있음)
  const ctTypeShort = x => { const sh = sheetTypeOf(x.id) || prevSheetTypeOf(x.id) || ctTypeLabel(x); if (sh) return sh; const v = lnShortRaw(lnTypeOf(x.r)).trim() || lnShortRaw(asgTypeOf(x)).trim(); return v ? Array.from(v).slice(0, LN_SHORT_MAX).join("") : Array.from(ctTypeFull(x)).slice(0, 4).join(""); };   // 청소표 객실구분이 있으면 줄이지 않고 그대로
  const ctMemoOf = x => { const m = x.s && x.s.memo; return m && m.text ? String(m.text) : ""; };
  const CT_MEMO_MAX = 300;   // OPS.Svc.setMemo의 clean(…, 300)과 같다
  function ctSort(L) {
    const ki = k => { const i = ASG_KINDS.indexOf(k); return i < 0 ? 9 : i; };
    return L.slice().sort((a, c) => ki(a.kind) - ki(c.kind) || (!asgTypeOf(a)) - (!asgTypeOf(c)) || asgTypeOf(a).localeCompare(asgTypeOf(c)) || a.r.no.localeCompare(c.r.no, "ko", { numeric: true }));
  }
  // [web] 2026-12-09 0041 청소표 자동 반영 줄(결정 39 "마지막 반영 n분 전 · 실패" 멈춤 경고 필수, 설계 0041 9장).
  //   서버 상태(sync_state, 0041 — 직원도 읽기 가능 · 파일 id 칸은 권한 없음)를 1분에 한 번 읽는다. 0041 전(표 없음) · 읽기 실패면 예전 줄 그대로.
  //   정상: "청소표 자동 반영 3분 전 · 바뀐 방 2". 마지막 성공 75분 넘음(결정 175 정시마다 1번) · 3번 연속 실패: 빨간 줄 + 원인(서버가 만든 글 — 시트 값 없음) + "청소표 올리기로 이어 가기".
  const SYNC_STALE = 75 * 60000;   // [web] 2026-12-10 대표 결정 175: 07~22시에는 청소표를 정시마다 1번 읽음 → 1시간 + 여유 15분(그 전 15분). 22~07시는 아래 밤 줄
  // [web] 2026-12-12 대표 정정(00:50 UTC "09:00~11시 사이로"): 09~11시(한국)에는 청소표를 5분마다 확인 → 멈춤 기준 20분(5분 × 4).
  //   09:00~09:20은 바로 전 정시(08시) 반영이 20분을 넘어도 정상이라 75분 그대로 — 09:20부터 20분. 11시 뒤는 다시 75분
  const syncStale = mK => mK >= 9 * 60 + 20 && mK < 11 * 60 ? 20 * 60000 : SYNC_STALE;
  async function loadSync() {
    if (!OPS.SB || st.syncBusy) return;
    st.syncBusy = true;
    const before = JSON.stringify([(st.sync && st.sync.row) || null, st.resvSync || null]);
    try {
      const { data, error } = await OPS.SB.from("sync_state").select("last_ok_at, last_try_at, last_code, last_msg, fail_streak, rooms_changed, sheet_date").eq("source", "clean").maybeSingle();
      st.sync = error ? { none: true, at: Date.now() } : { row: data || null, at: Date.now() };
      // [web] 2026-12-09 예약표 연동(0045): 같은 표의 resv 줄. 0045 전(칸 권한 없음 · 줄 없음)이면 null — 예전 경고 그대로
      const rv = await OPS.SB.from("sync_state").select("last_ok_at, last_code, last_msg, fail_streak, rooms_changed, hold_at, hold_diff").eq("source", "resv").maybeSingle();
      st.resvSync = rv && !rv.error ? rv.data || null : null;
    } catch (e) { st.sync = { none: true, at: Date.now() }; st.resvSync = null; }
    st.syncBusy = false;
    if (JSON.stringify([st.sync.row || null, st.resvSync || null]) !== before || (st.sync.row && st.tab === "svc")) soon();   // 바뀐 것이 없으면 다시 그리지 않음(0041 전 · 서버 없음) — 자동 반영 중이면 분 숫자 때문에 그림
    clearTimeout(st.syncTimer);   // 「청소 · 재실」을 펴 둔 동안은 1분마다 새로(분 숫자 · 멈춤 줄이 저절로 바뀌게)
    st.syncTimer = setTimeout(() => { if (st.tab === "svc" && !document.hidden) loadSync(); }, 60000);
  }
  // [web] 2026-12-16 결정 237 = 가(DB 규칙 0069): 청소표 날짜 칸이 파일 이름과 달랐지만 내용이 오늘 예약과 맞아 반영한 경우 → 노란 줄 하나 더.
  //   멈춤(빨간 줄)일 때는 멈춤 줄만. last_msg = 서버 함수가 만든 글(날짜 · 일치율 숫자만, 시트 값 없음)
  function syncLine() {
    const base = syncLine0(), r = st.sync && st.sync.row;
    if (!base || !r || r.last_code !== "datewarn" || /ctsync bad/.test(base)) return base;
    const m = r.last_msg ? esc(String(r.last_msg).slice(0, 160)) : "청소표 날짜 칸이 파일 이름과 다릅니다 — 내용이 오늘 예약과 맞아 반영했습니다";
    return base + `<p class="ctsync warn" role="status">⚠️ <b>청소표 날짜 칸 확인</b> · ${m}</p>`;
  }
  function syncLine0() {   // 자동 반영 상태 줄. 없으면 ""(예전 줄을 씀)
    if (!st.sync || Date.now() - st.sync.at > 60000) loadSync();
    const r = st.sync && st.sync.row;
    if (!r || st.rdate !== OPS.ymd(Date.now())) return "";
    const ok = r.last_ok_at ? Date.parse(r.last_ok_at) : 0, age = Date.now() - ok;
    // [web] 2026-12-10 대표 결정 172: 서울 00:00~07:00에는 오늘 청소표를 한 번 반영하면 07:00까지 다시 읽지 않는다(스크립트 하루 실행 한도).
    //   그 시간대에 오늘 파일을 오늘 반영했으면 멈춤 경고 대신 반영 시각을 보인다. 07:00이 지나도 소식이 없으면 그때부터 원래 멈춤 경고.
    const kst = ms => new Date(ms + 9 * 3600e3).toISOString(), nowK = kst(Date.now()), hK = +nowK.slice(11, 13), lim = syncStale(hK * 60 + +nowK.slice(14, 16));
    if (ok && age > SYNC_STALE && hK < 7 && kst(ok).slice(0, 10) === nowK.slice(0, 10) && String(r.sheet_date || "").slice(0, 10) === nowK.slice(0, 10) && (r.fail_streak || 0) < 3)
      return `<p class="ctsync" role="status">📄 청소표 새벽 반영 <b>${esc(hm(ok).split(" ")[1] || hm(ok))}</b> · 새벽에는 1번만 읽고 07:00부터 1시간마다(09~11시는 5분마다)</p>`;
    // [web] 2026-12-10 대표 답 "22시"(결정 175): 22시 뒤 ~ 새 청소표 전에는 확인하지 않는다 → 오래돼도 빨간 줄 없이 마지막 반영만(3번 연속 실패는 그대로 경고)
    if (ok && age > SYNC_STALE && (hK >= 22 || hK < 7) && (r.fail_streak || 0) < 3)
      return `<p class="ctsync" role="status">📄 청소표 마지막 반영 <b>${esc(hm(ok))}</b> · 밤(22~07시)에는 확인하지 않음 — 새 청소표가 생기면 1번, 07:00부터 1시간마다(09~11시는 5분마다)</p>`;
    if (ok && age <= lim && (r.fail_streak || 0) < 3) {   // 한두 번 실패(구글 순간 오류)는 빨간 줄 없이 — 75분(09:20~11시 20분) · 3번 연속 실패면 멈춤
      const m = Math.max(0, Math.round(age / 60000));
      return `<p class="ctsync" role="status">📄 청소표 자동 반영 <b>${m ? m + "분 전" : "방금"}</b>${r.rooms_changed ? ` · 마지막에 바뀐 방 ${r.rooms_changed}` : ""}</p>`;
    }
    if (!ok && !r.fail_streak) return "";   // 아직 한 번도 돌지 않음(연동 전) — 예전 줄
    const why = r.fail_streak && r.last_msg ? esc(String(r.last_msg).slice(0, 140)) : "자동 반영 소식이 없습니다(청소표 스크립트 확인)";
    return `<p class="ctsync bad" role="alert">⚠️ <b>청소표 자동 반영 멈춤</b> · 마지막 성공 ${ok ? esc(hm(ok)) : "없음"} · ${why} — 그동안은 청소표를 올려서 이어 가세요</p>`;
  }
  function ctSync() {   // 0041 전: 올린 시각 · 아직 안 올림. 0041 뒤 같은 자리에 "자동 반영 n분 전 · 바뀐 방 n" · 멈춤 줄(설계 0041 9장)
    const sl = syncLine(); if (sl) return sl;
    const dd = dayDoc(st.rdate) || {}, c = (dd.src || {}).clean;
    if (sheetMissing()) return `<p class="ctsync warn" role="status">📄 <b>오늘 청소표 아직 안 올림</b> · 올리면 담당 · 청소 종류가 바로 표에 들어옵니다</p>`;
    return `<p class="ctsync" role="status">📄 ${c ? `청소표 올림 <b>${esc(hm(c.at).split(" ")[1] || hm(c.at))}</b>` : "청소표 없음 — 예약표 기준"}</p>`;
  }
  // 표 거르기 가운데 요약 숫자에서 오는 것: [이름, 고르는 식]. svcCounts와 같은 기준(숫자와 걸러진 줄 수가 같다)
  function ctXF() {
    const S = OPS.Svc, sy = x => x.type === "stay", ou = x => x.type === "out";
    return {
      nreq: ["요청 없음", x => sy(x) && !x.s.done && !S.hkTodo(x)],   // 표의 칩: 청소표에 아직 없는 재실(요청 전 · 청소 X · 고정 규칙) — 누르고 [요청 입력]
      stay: ["재실", sy], sNo: ["요청 없음(입력 전)", x => sy(x) && !x.s.reply && !x.s.done && !(canRule() && S.ruleSkip(x))],
      sReq: ["청소 요청", x => sy(x) && !x.s.done && S.stayWork(x.s)], sX: ["청소 X", x => sy(x) && !x.s.done && !!x.s.reply && !S.stayWork(x.s)],
      sDone: ["재실 완료", x => sy(x) && !!x.s.done], sRule: ["고정 규칙", x => sy(x) && canRule() && S.ruleSkip(x)],
      force: [(+OPS.CTX.forceDays || 7) + "일 점검", x => !!(S.forceDue && S.forceDue(x))], ack: ["키핑 미확인", x => S.hkNeedsAck(x)],
      // [web] 2026-12-12 통일 2단계: 퇴실 숫자도 표를 그 방들로 거른다(전 퇴실 목록 단락과 같은 기준)
      out: ["퇴실", ou], oPre: ["퇴실 전", x => ou(x) && !x.s.co && !x.s.ext && !x.s.done && !S.foNeeds(x)], oIng: ["퇴실 완료·청소 중", x => ou(x) && !!x.s.co && !S.isReady(x.s) && !x.s.ext],
      oRdy: ["입실 가능", x => ou(x) && S.isReady(x.s) && !x.s.ext], oExt: ["연장", x => ou(x) && !!x.s.ext]
    };
  }
  function ctCard(list) {
    if (!ctShow() || !(dayDoc(st.rdate) || manualOn(st.rdate))) return "";
    const all = ctSort(ctRows(list)), v = mem.get("ctView", "table") === "board" ? "board" : "table";
    // [web] 2026-12-09 대표 지시(재실 청소 요청 목록 없앰): 청소표에 없는 재실(요청 전 · 청소 X · 고정 규칙)도 "요청 없음" 칩으로 이 표에서 본다.
    //   요약 숫자(재실 · 요청 없음 · 청소 요청 · 청소 X · 완료 · 고정 규칙 · N일 점검 · 키핑 미확인)를 누르면 이 표가 그 방들로 걸러진다(ctXF — svcCounts와 같은 기준)
    // [web] 2026-12-12 대표 지시(12/11 09:31 UTC "재실 문자 표 … 따로 빼지말고 위에 청소 재실 판에 같이"): 재실 안내(결정 15~17)를 이 표의 「안내」 칸으로.
    //   오늘 · 프론트 · 관리만(noteCan). 안 보낸 재실 방은 청소 요청 전이어도 표에 보인다(전 「재실 안내」 카드를 대신함)
    const NT = noteTbl(list), NS = NT ? new Set(NT.P.need.map(x => x.id)) : new Set(), NC = NT ? 9 : 8;
    const base = all.slice();   // 위 숫자 칩(남은 · 입실 가능 …)은 안내 줄을 더하기 전 기준 그대로
    if (NT) { const have = new Set(all.map(x => x.id)); list.forEach(x => { if (x.type === "stay" && !have.has(x.id) && (NS.has(x.id) || (x.s && x.s.sent))) all.push(x); }); all.splice(0, all.length, ...ctSort(all)); }
    const XF = ctXF(), f = st.ctF && (st.ctF in XF || ["left", "ok", "blk", "diff"].includes(st.ctF) || (st.ctF === "note" && NT)) ? st.ctF : "";
    const n = { left: base.filter(ctLeft).length, ok: base.filter(ctDone).length, blk: base.filter(ctBlock).length, diff: base.filter(x => sheetDiff(x.id)).length, nreq: list.filter(XF.nreq[1]).length };
    const pick = { left: ctLeft, ok: ctDone, blk: ctBlock, diff: x => !!sheetDiff(x.id), note: x => NS.has(x.id) }[f];
    const pl0 = pastLock(), fo = (st.role === "FO" || OPS.isMgr(st.role)) && !pl0, stays = list.filter(x => x.type === "stay");
    const bulk = fo && v === "table" && !!st.bulk, bsel = st.bulkSel || (st.bulkSel = new Set());
    if (fo) st.bulkIds = { no: stays.filter(x => !x.s.done && (!x.s.reply || (x.s.reply.auto && x.s.reply.auto !== "sheetNewer")) && !x.rule).map(x => x.id) };   // 고정 규칙 객실은 "전부 고르기"에 넣지 않는다(전 목록과 같음)
    const L = bulk ? ctSort(stays.filter(x => !x.s.done)) : XF[f] ? ctSort(list.filter(XF[f][1])) : pick ? (f === "note" ? all : base).filter(pick) : all;   // 남은 · 입실 가능 · 막힘 · 다름 = 원래 줄 기준
    const chip = (k, t, c) => `<button type="button" class="ctc ${k === "blk" && c ? "hot" : k === "diff" && c ? "warn" : ""}" data-ctf="${k}" aria-pressed="${f === k}" ${c || f === k ? "" : "disabled"}>${t} <b>${c}</b></button>`;
    const st0 = x => { const c0 = cleanStage(x), c = c0 && x.type === "stay" && !x.s.reply && !x.s.done && canRule() && OPS.Svc.ruleSkip(x) ? { k: "pre", t: OPS.Svc.status(x) } : c0; return c ? `<span class="ctst cs-${c.k}"><b aria-hidden="true">${CS[c.k][0]}</b>${esc(c.t)}</span>` : ""; };
    const who = x => { if (!pl && st.asgEdit && st.role !== "FO" && st.role !== "FM" && canAssignRoom(x.id)) return asgSel(x.id);   // [web] 2026-12-12 통일 2단계: 관리자 「담당 바꾸기」는 표 칸에서(전 퇴실 목록 그대로)
      const a = asgOf(x.id), d = sheetDiff(x.id); return `${a ? esc(a) : `<span class="ctnone">없음</span>`}${d ? ` <span class="ctdiff" title="청소표: ${esc(d.from || "담당 없음")}">청소표와 다름</span>` : ""}`; };
    const pl = pastLock() || ctRo();   // [web] 2026-12-12 시설 = 보기만(단계 · 메모 단추 없음) · [web] 2026-12-09 결정 96: 이틀 전 날짜 = 단계 단추 · 메모 단추 없음(메모 글은 그대로 보임)
    const btn = x => { if (!pl && x.type === "stay" && !(x.s && x.s.done) && !OPS.Svc.hkTodo(x)) return fo ? `<button type="button" class="btn ctgo" data-stepreq="${esc(x.id)}" aria-label="${esc(rLabel(x.r))}호 청소 요청 입력">요청 입력</button>` : "";   // 요청 전 · 청소 X 재실: 다음 할 일 = 요청 받기(방 창에서 입력)
      const a = pl ? null : ctNext(x); return a ? `<button type="button" class="btn ctgo" data-svc="${a[1]}" data-id="${esc(x.id)}">${esc(a[0])}</button>` : ""; };
    // 재실 줄 덧붙임(전 목록에 있던 것): 고정 규칙 꼬리표 · 요청 글(종류 · 메모 · 고정 메모). 데스크톱 = 메모 칸 안 맨 앞(2026-12-12 결정 193 = 가: 요청 시간 칸은 시각만 좁게 · 메모 칸 넓게), 휴대폰 = 방 줄 아래 한 줄
    // [web] 2026-12-18 결정 194 = 가(0060): 그날 청소표 메모 칸에 글이 있는 방 — 글은 OPS에 없으므로 "청소표 확인"만 알린다
    const memoFlag = (dayDoc(st.rdate) || {}).memoFlag || {};
    const shMemo = x => memoFlag[x.id] ? `<span class="chip auto ctshm" title="청소표 메모 칸에 글이 있습니다. 내용은 OPS에 저장하지 않으므로 청소표에서 확인하세요">오늘 청소표 메모 있음 — 청소표 확인</span>` : "";
    const xtra = x => { const sm = shMemo(x); if (x.type !== "stay") return sm ? `<span class="ctx">${sm}</span>` : ""; const rt = reqTail(x) || (!x.s.reply && x.fmemo ? "고정 메모: " + x.fmemo : ""), rc = ruleChip(x); return rc || rt || sm ? `<span class="ctx">${rc}${rt ? `<span class="w fmemo ctrt" data-noi18n>${esc(rt)}</span>` : ""}${sm}</span>` : ""; };
    const bkBox = x => bulk && x.type === "stay" && !x.s.done ? `<input type="checkbox" class="bkc" data-bulkid="${esc(x.id)}" ${bsel.has(x.id) ? "checked" : ""} aria-label="${esc(rLabel(x.r))} 고르기">` : "";
    const tyC = x => { const t = ctTypeFull(x), sh = ctTypeShort(x); return sh ? `<span class="ctty" title="${esc(t)}" data-noi18n>${esc(sh)}</span>` : ""; };
    const AUTO_T = { sheet: "청소표 메모의 시간", sheetNewer: "청소표 시간(OPS 요청보다 나중에 바뀜)", rule: "고정 청소 규칙", default: "재실 기본 정비" };   // 자동으로 들어온 요청(손님에게 직접 받은 것이 아님) — 글자 대신 밑줄 점선 · 읽어 주기(방 창에는 꼬리표)
    const reqB = (x, sub) => { const q = ctReq(x), au = x.type === "stay" && x.s.reply && x.s.reply.auto ? String(x.s.reply.auto) : ""; if (!q && sub) return ""; return `<button type="button" class="lnk ctreq${q ? "" : " none"}${au ? " auto" : ""}" data-room="${esc(x.id)}"${au ? ` data-auto="${esc(au)}" title="자동: ${esc(AUTO_T[au] || au)}"` : ""} aria-label="${esc(rLabel(x.r))}호 요청 시간 ${q ? esc(q) : "없음"}${au ? " (자동: " + esc(AUTO_T[au] || au) + ")" : ""} — 방 창에서 고침">${q ? `<span aria-hidden="true">⏰</span> ${esc(q)}` : "—"}</button>`; };
    const memoB = x => { const t = ctMemoOf(x), on = st.ctMemo === x.id; if (pl || !ctMemoCan()) return t ? `<span class="ctmemo ro" title="${esc(t)}"><span class="ctmt" data-noi18n>${esc(t)}</span></span>` : ""; return `<button type="button" class="lnk ctmemo${t ? "" : " none"}" data-ctmemo="${esc(x.id)}" aria-expanded="${on}" aria-label="${esc(rLabel(x.r))}호 청소 요청 메모 ${t ? "고치기: " + esc(t) : "적기"}"${t ? ` title="${esc(t)}"` : ""}>${t ? `<span class="ctmt" data-noi18n>${esc(t)}</span>` : `<span aria-hidden="true">✎</span><span class="ctmw"> 메모</span>`}</button>`; };
    const memoEd = x => pl || !ctMemoCan() || st.ctMemo !== x.id || st.ctMemoD !== st.rdate ? "" : `<tr class="ctmedr"><td colspan="${NC}"><form class="ctmed" id="ctmf" data-keep data-ctmemoform="${esc(x.id)}" autocomplete="off">
        <label for="ctmi">${esc(rLabel(x.r))}호 청소 요청 메모</label><input id="ctmi" type="text" maxlength="${CT_MEMO_MAX}" enterkeyhint="done" value="${esc(ctMemoOf(x))}" placeholder="비우고 저장하면 메모가 지워집니다">
        <p class="ctmwarn">손님 이름 · 연락처 · 비번은 적지 마세요</p>
        <div class="ctmacts"><button type="submit" class="btn main">저장</button><button type="button" class="btn" data-ctmemox="1">취소</button></div></form></td></tr>`;
    const ntC = x => NT ? noteCell(x, NT) : "";
    // [web] 2026-12-12 청소 · 재실 통일 2단계(대표 지시 "키핑 쪽 디자인으로 모두 고정", Ops 진행): 전 프론트 퇴실 목록에만 있던 단추를 표 줄로 옮긴다 — 목록은 없앰.
    //   줄 끝: 다음 단계(전과 같음) + 읽음(키핑 퇴실 확인 · 입실 가능) · 비번 제공 · 퇴실 완료 시각(누르면 취소) / 연장 취소 · [레이트·연장·우선] · 청소 단계 ▾
    //   줄 아래: 손님 아직 있음 답(자동으로 열림) · 레이트 · 연장 · 우선 입력 칸. 같은 단추(data-svc)라 저장 · 서버 규칙 그대로
    const foO = x => fo && x.type === "out";
    const foNeed = x => foO(x) && OPS.Svc.foNeeds(x), foA = x => foO(x) && st.role === "FO" && OPS.Svc.foNeedsAck(x), foC = x => foO(x) && st.role === "FO" && OPS.Svc.foCoNeedsAck(x);
    const foAct = x => { if (!foO(x)) return ""; const s = x.s || {}, hkCo = s.co && s.co.role && s.co.role !== "FO", coDept = hkCo ? OPS.deptName(s.co.role) : "", need = foNeed(x);
      // 전 퇴실 목록의 꼬리표(VIP · 당일 입실 · 시설 수리 중)도 이 줄에 — 줄의 단추 앞
      return `${vipChip(x.id)}${x.sameDayIn ? `<span class="chip in">당일 입실</span>` : ""}${fmChip(x.id)}${foC(x) ? `<button type="button" class="btn sm main" data-svc="foco" data-id="${esc(x.id)}">${esc(coDept)} 퇴실 확인 읽음</button>` : ""}${foA(x) ? `<button type="button" class="btn sm main" data-svc="foack" data-id="${esc(x.id)}">입실 가능 확인</button>` : ""}`
        + `${s.co ? `<button type="button" class="btn sm" data-svc="unco" data-id="${esc(x.id)}" title="누르면 퇴실 완료 취소">${hkCo ? esc(coDept) + " 퇴실 확인" : "퇴실 완료"} ${esc(tAt(s.co))}</button>` : s.ext ? `<button type="button" class="btn sm" data-svc="unext" data-id="${esc(x.id)}">연장 취소</button>` : ""}`
        + `${(x.rule || x.fmemo) && canRule() ? `<button type="button" class="chip warn chipb" data-room="${esc(x.id)}" title="이 객실에 고정 청소 규칙(${esc(x.rule ? OPS.Svc.ruleLabel(x.rule) : "메모만")})이 있습니다. 손님이 바뀌면 객실 상세에서 해제하십시오" aria-label="고정 규칙 있음 — 객실 상세 열기">고정 규칙 있음 ›</button>` : ""}`
        + `${need || s.done ? "" : `<button type="button" class="btn sm" data-svc="edit" data-id="${esc(x.id)}">레이트·연장·우선</button>`}<label class="tg"><input type="checkbox" data-svc="pw" data-id="${esc(x.id)}" ${s.pwGiven ? "checked" : ""}> 비번 제공</label>${stageMenuBtn(x, false)}`; };
    const foEd = x => { if (!foO(x)) return ""; const need = foNeed(x); if (!need && st.svcEdit !== x.id) return "";
      return `<tr class="ctmedr" data-ctfo="${esc(x.id)}"><td colspan="${NC}">${need ? `<div class="sx warnt">키핑이 ${esc(tAt(x.s.stillIn))}에 방문했는데 아직 손님이 있습니다. 레이트·연장·퇴실 완료 중 하나로 답해 주십시오.</div>` : ""}${foOutEd(x, need)}</td></tr>`; };
    const foPend = x => foNeed(x) || foA(x) || foC(x);
    const foUn = fo && st.role === "FO" ? L.filter(x => foA(x) || foC(x)) : [];
    let body;
    if (!L.length) body = `<div class="empty">${f ? "해당하는 방이 없습니다." : "오늘 청소할 방이 없습니다."}</div>`;
    else if (v === "table") body = `<div class="ctwrap"><table class="ct"><thead><tr><th>호수</th><th class="ctm">타입</th><th>청소<span class="ctm"> 종류</span></th><th>담당</th><th class="ctm ctreqc">요청 시간</th><th class="ctm ctmemoc">메모</th>${NT ? `<th class="ctm ctnh">안내</th>` : ""}<th>상태</th><th aria-label="다음 할 일"></th></tr></thead>${L.map(x => `<tbody class="ctgrp" data-ctroom="${esc(x.id)}"><tr class="${tyCls(x)}${foPend(x) ? " pend blinkrow" : ""}" data-ctrow="${esc(x.id)}"><td class="ctno">${bkBox(x)}<button type="button" class="lnk ctroom" data-room="${esc(x.id)}" aria-label="${esc(rLabel(x.r))}">${esc(x.r.no)}</button><span class="ctmo">${tyC(x)}</span></td><td class="ctm">${tyC(x)}</td><td>${ctKind(x.kind, x.type === "stay" && !x.s.done && !!x.s.reply && !OPS.Svc.stayWork(x.s))}${x.mis ? ` <span class="ctdiff" title="청소표 종류로 청소 · 정산합니다. 퇴실 · 재실은 예약표 기준 — 프론트가 확인">청소표와 예약표 다름</span>` : ""}</td><td class="ctwho">${who(x)}</td><td class="ctm ctreqc">${reqB(x)}${ctChat(x)}</td><td class="ctm ctmemoc">${xtra(x)}${memoB(x)}</td>${NT ? `<td class="ctm ctnc">${ntC(x)}</td>` : ""}<td>${st0(x)}</td><td class="ctgoc">${ctMemoOf(x) ? "" : `<span class="ctmo">${memoB(x)}</span>`}${btn(x)}</td></tr>${ctReq(x) || ctMemoOf(x) || xtra(x) || ntC(x) ? `<tr class="ctsub ${tyCls(x)}" data-ctsub="${esc(x.id)}"><td colspan="${NC}"><div class="ctsubi">${reqB(x, true)}${ctReq(x) ? ctChat(x) : ""}${xtra(x)}${ctMemoOf(x) ? memoB(x) : ""}${ntC(x) ? `<span class="ctnm">${ntC(x)}</span>` : ""}</div></td></tr>` : ""}${foO(x) ? `<tr class="ctsub ctfoa ${tyCls(x)}" data-ctfoa="${esc(x.id)}"><td colspan="${NC}"><div class="ctsubi ctfob">${foAct(x)}</div></td></tr>` : ""}${foEd(x)}${memoEd(x)}</tbody>`).join("")}</table></div>`;
    else { const F = new Map(); L.forEach(x => { const k = floorOf(x.r.no); (F.get(k) || F.set(k, []).get(k)).push(x); });
      body = `<div class="ctb">${[...F.keys()].sort((a, c) => +a - +c).map(k => `<div class="ctfl"><span class="ctfn">${esc(k)}층</span><div class="ctcells">${F.get(k).map(x => { const c = cleanStage(x) || { k: "pre", t: "" }, a = asgOf(x.id), d = sheetDiff(x.id);
        return `<button type="button" class="ctcell cs-${c.k}${d ? " d" : ""}" data-room="${esc(x.id)}" aria-label="${esc(rLabel(x.r))} ${esc(x.kind)} ${esc(c.t)}${a ? " 담당 " + esc(a) : " 담당 없음"}${d ? " 청소표와 다름" : ""}"><b>${esc(x.r.no)}</b><small>${esc(c.t)}</small><small>${a ? esc(a) : "담당 없음"}</small></button>`; }).join("")}</div></div>`).join("")}<p class="sub hint">칸을 누르면 그 방 창이 열립니다 · 주황 테두리 = 청소표와 다름</p></div>`; }
    return `<section class="card ctcard" id="ctCard"><div class="rbar"><h2 style="margin:0">청소표</h2><div class="chips ctv" role="group" aria-label="보기"><button type="button" data-ctv="table" aria-pressed="${v === "table"}">표</button><button type="button" data-ctv="board" aria-pressed="${v === "board"}">판</button></div></div>
      ${ctSync()}${NT ? noteHead(NT) : ""}${foUn.length ? `<div class="secacts"><button type="button" class="btn sm main" data-secack="fo" data-ids="${esc(foUn.map(x => x.id).join(","))}">읽지 않은 ${foUn.length}실 모두 확인</button></div>` : ""}<div class="ctchips" role="group" aria-label="걸러 보기">${chip("left", "남은", n.left)}${chip("ok", "입실 가능", n.ok)}${chip("blk", "막힘", n.blk)}${chip("diff", "청소표와 다름", n.diff)}${n.nreq || f === "nreq" ? chip("nreq", "요청 없음", n.nreq) : ""}${NT && (NS.size || f === "note") ? chip("note", "안내 안 보냄", NS.size) : ""}${XF[f] && f !== "nreq" ? `<button type="button" class="ctc" data-ctf="${f}" aria-pressed="true" aria-label="${esc(XF[f][0])} 거르기 풀기">${esc(XF[f][0])} <b>${L.length}</b> <span aria-hidden="true">✕</span></button>` : ""}</div>${bulk ? `<p class="sub" style="margin:4px 0"><b>여러 실 입력 중</b> — 재실 방을 고르고, 아래 줄에서 시간대를 정해 저장합니다.</p>` : ""}${body}${!fo || v !== "table" || !stays.length ? "" : !bulk ? `<div class="acts" style="margin:8px 0 0"><button type="button" class="btn" data-bulk="on">재실 여러 실 한꺼번에 입력</button></div>`
      : `<div class="bulkbar"><b>선택 ${bsel.size}실</b>
        <label class="tw">외출 시각<input type="time" id="bkF" value="${esc(st.bkF || "10:00")}"></label><span aria-hidden="true">~</span><label class="tw">복귀 예정 시각<input type="time" id="bkT" value="${esc(st.bkT || "12:00")}"></label>
        <button type="button" class="btn sm main" data-bulk="req" ${bsel.size ? "" : "disabled"}>선택 ${bsel.size}실 요청 저장</button><button type="button" class="btn sm" data-bulk="refuse" ${bsel.size ? "" : "disabled"}>선택 ${bsel.size}실 청소 X</button>
        <button type="button" class="lnk" data-bulk="allno">직접 입력 안 한 방 전부 고르기</button><button type="button" class="lnk" data-bulk="none">고르기 해제</button><button type="button" class="lnk" data-bulk="off">끝내기</button></div>`}</section>`;
  }

  // [web] 2026-12-09 청소표 메모 저장: 기존 roomSvc 메모 칸(OPS.Svc.setMemo) · 저장 버릇은 svcAct와 같다(저장 중 단추 막기 · st.svc 갱신 · 한 줄 알림 · 실패는 한국어로)
  function ctMemoOpen(id) {
    if (id && pastBlock()) return;   // [web] 2026-12-09 결정 96
    st.ctMemo = id || null; st.ctMemoD = st.rdate; render();   // 날짜를 바꾸면 열린 칸은 닫힌 것으로 본다
    if (!id) return;
    const i = $("ctmi"); if (!i) return;
    try { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } catch (e) {}
    try { $("ctmf").scrollIntoView({ block: "nearest" }); } catch (e) {}
  }
  async function ctMemoSave(f) {
    const id = f.dataset.ctmemoform, T = st.rdate, cur = st.svc[id] || null, room = boardM().rooms[id];
    const text = OPS.mask(String(($("ctmi") || {}).value || "").replace(/\s+/g, " ").trim()).slice(0, CT_MEMO_MAX), old = (cur && cur.memo && cur.memo.text) || "";
    if (!ctMemoCan()) { flash("청소표 메모는 프론트 · 관리자 · 키핑 부서장이 적습니다."); return; }
    if (pastBlock()) { st.ctMemo = null; render(); return; }   // [web] 2026-12-09 결정 96: 열어 둔 칸에서 엔터로 저장해도 막는다
    if (text === old) { ctMemoOpen(null); return; }   // 바뀐 것 없음 = 저장하지 않고 닫기
    const b = f.querySelector('button[type="submit"]'); if (b) { b.disabled = true; b.textContent = "저장 중…"; }
    try {
      const doc = await OPS.Svc.setMemo(T, id, cur, actor(), text);
      if (doc) st.svc[id] = Object.assign({ id: OPS.Svc.sid(T, id) }, doc);
      st.ctMemo = null; render();
      toast(`${room ? rLabel(room) + "호 " : ""}${text ? "청소 요청 메모 저장됨" : "청소 요청 메모 지움"} · 키핑 화면에도 보입니다`, "ok");
    } catch (e) {
      // [web] 2026-12-18 동시 사용 L2: 다른 사람이 먼저 메모를 바꿨으면 저장하지 않는다 — 지금 메모를 다시 읽어 보여 주고, 내가 쓴 글은 칸에 그대로 둔다(data-keep)
      if (e && e.conflict) {
        let now = null; try { now = await OPS.Store.get(OPS.COL.roomSvc, OPS.Svc.sid(T, id)); } catch (x) {}
        if (now) st.svc[id] = now;
        const nm = now && now.memo, m = `${room ? rLabel(room) + "호 " : ""}다른 사람이 방금 메모를 바꿔 저장하지 않았습니다. 지금 메모: ${nm && nm.text ? "“" + nm.text + "”" + (nm.by ? " (" + nm.by + ")" : "") : "없음"} — 내가 쓴 글은 칸에 그대로 있습니다. 합쳐서 다시 저장해 주십시오.`;
        render(); flash(m, (nm && nm.text) || ""); return;   // flash가 "다른 사람이 방금"을 보고 아래 알림(hot)도 같이 띄운다 · 남의 메모 글은 번역하지 않음
      }
      const m = (e && e.message) || String(e); flash(m); toast(m, "hot");
    }
    finally { if (b && b.isConnected) { b.disabled = false; b.textContent = "저장"; } }
  }
  document.addEventListener("submit", e => { const f = e.target; if (f && f.id === "ctmf") { e.preventDefault(); ctMemoSave(f); } });
  // [web] 2026-12-09 손님 장부 찾기: 글자마다 서버에 묻지 않고 [찾기] · Enter 때만(조회 기록 · 하루 100번 알림이 글자 수만큼 늘지 않게)
  document.addEventListener("submit", e => { const f = e.target; if (f && f.id === "gFind") { e.preventDefault(); st.gq = String(($("gq") || {}).value || "").trim(); st.gx = ""; st.gpg = 0; render(); } });
  // 손님 장부 기간 직접(0058: 1년까지). 날짜가 거꾸로이거나 1년을 넘으면 서버에 묻지 않고 한 줄로 알림
  document.addEventListener("submit", e => { const f = e.target; if (!f || f.id !== "gDates") return; e.preventDefault();
    const a = String(($("gf") || {}).value || ""), b = String(($("gt") || {}).value || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) { st.gMsg = "시작 · 끝 날짜를 모두 골라 주십시오."; render(); return; }
    if (b < a) { st.gMsg = "끝 날짜가 시작보다 앞입니다."; render(); return; }
    if (dDiff(a, b) > 366) { st.gMsg = "기간은 1년까지 볼 수 있습니다."; render(); return; }
    st.agp = "custom"; st.gf = a; st.gt = b; st.gx = ""; st.gpg = 0; st.gMsg = ""; render(); });

  function svcView() {
    const M = boardM();
    if (M === DEMO && st.store !== "db") return connCard("청소·재실");
    if (M === DEMO) return `<section class="card later-box"><h2>청소·재실</h2><p class="sub">객실이 등록되어야 씁니다. 관리자 역할의 설정 탭에서 객실을 등록하거나 예약표·청소표를 올려 주십시오.</p></section>`;
    const today = OPS.ymd(Date.now()), pl = pastLock();   // [web] 2026-12-09 결정 96: 이틀 전 날짜 = 보기만
    if (pl) { st.asgBoard = false; st.asgEdit = false; st.bulk = false; }
    if (st.asgBoard && asgUi()) { if (multiB() && (!st.svcB || !M.buildings.some(b => b.id === st.svcB))) st.svcB = M.buildings[0].id; return asgBoardView(); }   // [web] 2026-12-07 오늘 배정 화면
    const dates = weekChips();
    const d = dayDoc(st.rdate) || (manualOn(st.rdate) ? {} : null);
    let list = svcRows();
    const listAllB = list;   // [web] 키핑 "내 방"은 동과 상관없이 내 담당 전부
    const svq = String(st.svq || "").replace(/호$/, "").trim();   // [web] 호수 검색(앞자리 일치)
    // [web] 본관·신관을 한 목록에 섞지 않는다. 기본은 본관(첫 동)
    if (multiB()) { if (!st.svcB || !M.buildings.some(b => b.id === st.svcB)) st.svcB = M.buildings[0].id; list = list.filter(x => x.r.b === st.svcB); }
    if (svq) list = list.filter(x => x.r.no.startsWith(svq));
    const aw = st.asgWho || "";   // [web] 담당별 진행에서 이름을 누르면 그 사람 방만(동 상관없이)
    if (aw) list = listAllB.filter(x => aw === "__none" ? !asgOf(x.id) : isMine(x.id, aw));
    const sm = OPS.Svc.summary(list);
    // [web] 요약: 재실 줄 · 퇴실 줄로 나누고, 숫자를 누르면 아래 그 단락으로 바로 간다(접혀 있으면 펼침)
    const sv = svcCounts(list);
    const go = (k, label, n, cls) => `<button type="button" class="svn ${cls || ""}" data-svgo="${k}" ${n ? "" : "disabled"}>${esc(label)} <b>${n}</b></button>`;
    const ctOn = ctShow() && !!d;   // [web] 2026-12-08 새 폼: 표 카드를 보는 사람은 요약 숫자 · 동 숫자 · 설명을 표 아래로(첫 화면에 표가 먼저)
    const sumBlk = `      ${d ? `<div class="svsum">
        <div class="svl"><button type="button" class="svh stay" data-svgo="stay">재실 <b>${sv.stay}</b></button><div class="svi">${go("sNo", "요청 없음", sv.sNo, "nreq cs cs-pre")}${go("sReq", "청소 요청", sv.sReq, "cs cs-wait")}${go("sX", "청소 X", sv.sX, "cs cs-x")}${go("sDone", "완료", sv.sDone, "cs cs-ok")}${sv.sRule ? go("sRule", "고정 규칙", sv.sRule, "cs cs-x") : ""}${sv.sForce ? go("force", (+OPS.CTX.forceDays || 7) + "일 점검", sv.sForce, "force cs cs-wait") : ""}</div></div>
        <div class="svl"><button type="button" class="svh out" data-svgo="out">퇴실 <b>${sv.out}</b></button><div class="svi">${go("oPre", "퇴실 전", sv.oPre, "cs cs-pre")}${go("oIng", "퇴실 완료·청소 중", sv.oIng, "cs cs-ing")}${go("oRdy", "입실 가능", sv.oRdy, "cs cs-ok")}${sv.oExt ? go("oExt", "연장", sv.oExt, "cs cs-x") : ""}</div></div>
        ${sm.ack ? `<button type="button" class="needbtn svack" data-svgo="ack">키핑 미확인 <b>${sm.ack}</b> 보기</button>` : ""}
      </div>` : ""}
      ${d ? houseLine(multiB() ? st.svcB : null) : ""}${staleLine()}
      <details class="svhelp hint"><summary>처리 순서·청소 종류 설명</summary><p class="sub" style="margin:6px 0 0">${kindChip("전체재실")} 침구·욕실·바닥까지 전체. 체크인 후 ${(+OPS.CTX.stayCycle || 3) - 1}박 지난 날부터 ${+OPS.CTX.stayCycle || 3}일마다(지난 청소표의 마지막 전체재실 날 기준, 못 하면 다음 날로 이월) · <span class="kd force">${+OPS.CTX.forceDays || 7}일 점검</span> 요청이 없어도 ${+OPS.CTX.forceDays || 7}일째마다 전체재실 · ${kindChip("재실청소")} 그 사이 날 쓰레기·수건·정리 · ${kindChip("객실청소")} 퇴실한 객실(청소표의 객실청소). 색은 청소표와 같습니다. 청소표를 올리면 청소표 값이 우선입니다.</p>
        <ul class="sub svsteps"><li><b>재실</b> 외출 시각~복귀 예정 시각(모르면 "복귀 모름")·요청 종류 입력 → 키핑 확인 → 완료. 요청이 없으면 청소하지 않습니다.</li><li><b>퇴실</b> 퇴실 완료 → 키핑 확인 → 완료. 비밀번호를 제공한 객실은 퇴실 완료 때 비번 변경 업무가 생깁니다.</li></ul></details>`;
    const head = `<section class="card"><div class="rbar" style="margin-bottom:6px"><h2 style="margin:0">청소·재실</h2>
        <div class="chips dates">${dates.map(x => `<button type="button" data-rdate="${esc(x)}" aria-pressed="${x === st.rdate}">${esc(x.slice(5).replace("-", "/"))}${x === today ? " 오늘" : ""}</button>`).join("")}</div>
        ${bPick(() => `<div class="chips bldc">${M.buildings.map(b => { const n = svcRows().filter(x => x.r.b === b.id).length; return `<button type="button" data-svcb="${esc(b.id)}" aria-pressed="${b.id === st.svcB}">${esc(b.name)}${n ? ` <b>${n}</b>` : ""}</button>`; }).join("")}</div>`)}</div>
      ${pastNote()}
      ${d ? `<div class="svqrow"><input id="svq" type="search" inputmode="numeric" placeholder="호수 검색" value="${esc(st.svq || "")}" aria-label="청소·재실 호수 검색">${svq ? `<span class="sub" style="margin:0">「${esc(svq)}」 ${list.length}실</span>` : ""}</div>` : ""}
      ${ctOn ? "" : sumBlk}
    </section>`;
    const tools = !pl && (st.role === "FO" || OPS.isMgr(st.role)) ? frontTools(M) : "";
    const ctSum = ctOn ? `<section class="card svsumc" aria-label="재실 · 퇴실 요약">${sumBlk}</section>` : "";
    if (!d) return head + tools + `<div class="empty">${esc(st.rdate)} 객실 상태가 없습니다. 예약표를 반영하거나 예약을 직접 추가하면 재실·퇴실 목록이 생깁니다.</div>`;
    // [web] 2026-12-09 결정 96: 이틀 전 날짜는 부서와 상관없이 보기 전용 목록(시설 화면과 같은 foView 보기 전용) — 배정 · 안내 발송 · VIP 지정 · 여러 실 입력 · 예약표 도구 없음
    if (pl) return head + ctCard(list) + ctSum + `<section class="card"><h2 style="margin:0 0 6px">${esc(st.rdate.slice(5).replace("-", "/"))} 기록 보기</h2>${foView(list, true)}</section>` + csvBox("clean", "청소 완료 기록");
    if (st.role === "HK") {
      const hv = hkView(list, listAllB), mineNow = !st.asgWho && !!myName() && mem.get("hkMine", "1") === "1";
      // [web] "내 방"일 때 동 전체 숫자는 접어 둔다(내 목록이 첫 화면에 보이게)
      const h = mineNow ? `<details class="hfold"><summary>동 전체 현황 보기 (날짜·본관/신관·숫자)</summary>${head}</details>` : head;
      return hv.bar + h + inspWaitCard() + inspBossCard() + ctCard(list) + ctSum + asgCard(listAllB) + prevCard() + vipSection() + hv.body + csvBox("clean", "청소 완료 기록") + inspCsvBox();   // [web] 2026-12-08 CSV
    }   // [web] 키핑은 "내 방" 줄을 맨 위에
    // [web] 2026-12-12 대표 지시(청소 · 재실 폼 통일): 시설 부서장도 같은 청소표 표(보기만). 예전 「재실 청소 요청」 긴 목록은 없앰(12/9 대표 지시와 같은 방향)
    if (st.role === "FM") return head + `<p class="sub hint">시설은 보기만 합니다. 청소 중 발견한 시설 이상은 키핑이 객실에서 업무로 등록합니다.</p>` + ctCard(list) + ctSum;
    return head + inspWaitCard() + inspBossCard() + ctCard(list) + ctSum + asgCard(listAllB) + prevCard() + vipSection() + (ctOn ? "" : foView(list, false, ctOn)) + tools + csvBox("clean", "청소 완료 기록") + inspCsvBox();   // [web] 2026-12-08 CSV
  }

  // ---------- [web] 2026-12-07 린넨 투입 자동 기록(2026-12-06 대표 결정 · docs/린넨-재고-설계.md 3-1 · 3-2 ① · 3-4) ----------
  // 청소 끝 · 완료를 누르면 그 객실 인실(n인실)의 기본 수량이 도장 안에 같이 남는다(추가 누름 0). 다를 때만 [수량 고치기].
  // 기준표 한 곳(linenCfg/main): sets = 인실별 기본 수량 · types = 객실 타입 → 인실(0 = 해당 없음: 창고 등 — 2026-12-08 대표 결정: 타입 기준). 고치는 사람 = SYSTEM OWNER · 키핑 부서장(서버 규칙 0031).
  // 실제 수량 · 인실 값은 화면에서 넣는다(저장소에 넣지 않음). 기준표가 없거나 인실이 없는 방은 자동 기록하지 않고 그렇게 보여 준다(원칙 8).
  const LN_DOC = "main", LN_SHORT_MAX = 6, LN_CAPS = [1, 2, 3, 4, 5, 6];
  // [web] 2026-12-13 린넨 8품목(대표 지시 — 품목 목록은 web/hk-linen.js ITEMS 한 곳). 인실별 기본 수량(예전 표)은 수건 2품목만 — 침구는 타입마다 침대 · 토퍼가 달라 타입별 표(tsets)에서
  const LNH = OPS.HkLinen, LN_ITEMS = LNH.ITEMS.map(([k, n]) => [k, n]), LN_KEYS = LNH.KEYS, LN_TW = LNH.TW, LN_CAP_ITEMS = LN_ITEMS.filter(([k]) => LN_TW.includes(k));
  const lnNum = v => OPS.Svc.lnN(v);
  const lnCan = () => (OPS.Auth ? !!(OPS.Auth.owner || (OPS.headOf("HK") && OPS.Auth.kind === "personal")) : (OPS.isMgr(st.role) || st.role === "HK"));
  // (2026-12-08 대표 결정) 인실은 객실마다 따로 정하지 않고 객실 타입(예약표 시트의 타입)으로 안다: 기준표의 "타입 → 인실" 연결표.
  //   타입이 빈 방 · 인실을 정하지 않은 타입의 방 = 인실 모르는 방(자동 기록 안 함). 열쇠는 예약표 타입(sheetType) 우선 — 청소표를 올렸는지에 따라 바뀌는 type보다 흔들리지 않는다
  const lnTypeOf = r => String((r && (r.sheetType || r.type)) || "").replace(/\s+/g, " ").trim();
  const lnGuess = t => { const m = /([1-6])\s*인/.exec(t || ""); return m ? +m[1] : NS_TYPE.test(t || "") ? 0 : null; };   // 타입 이름의 "n인" · 창고 → 미리 채울 값. 부서장이 저장하기 전에는 쓰이지 않는다(원칙 8)
  const lnTypeRaw = t => { const c = st.lnCfg, n = t && c && c.types && Object.prototype.hasOwnProperty.call(c.types, t) ? c.types[t] : undefined; return n === 0 || LN_CAPS.includes(n) ? n : null; };   // null = 아직 안 정함
  const lnShortRaw = t => { const sh = st.lnCfg && st.lnCfg.short; return t && sh && Object.prototype.hasOwnProperty.call(sh, t) ? String(sh[t] || "") : ""; };   // [web] 2026-12-09 짧은 이름(없으면 "")
  const lnCapRaw = id => lnTypeRaw(lnTypeOf((boardM().rooms || {})[id]));
  const lnSetOf = n => { const c = st.lnCfg, s = c && c.sets && c.sets[n]; return s && typeof s === "object" ? { large: lnNum(s.large), small: lnNum(s.small) } : null; };
  // [web] 2026-12-13 타입별 기본 수량(8품목): linenCfg/main의 tsets = { 타입: { large, small, mq, tq, ms, ts, pc, dc } }. 있으면 인실별 표보다 먼저 쓴다
  const lnTSetOf = t => { const c = st.lnCfg, s = t && c && c.tsets && Object.prototype.hasOwnProperty.call(c.tsets, t) ? c.tsets[t] : null; if (!s || typeof s !== "object") return null; const v = {}; LN_KEYS.forEach(k => { v[k] = lnNum(s[k]); }); return v; };
  const lnHasSets = () => LN_CAPS.some(n => !!lnSetOf(n)) || !!(st.lnCfg && st.lnCfg.tsets && Object.keys(st.lnCfg.tsets).length);
  // 이 청소에 무엇을 넣는가(설계 3-4): 퇴실 · 전체 청소 = 수건 + 침구 / 일반 청소 = 수건만 / 요청만 = 고른 것(수건 교체 · 침구 교체)만
  function lnWant(x) {
    if (x.type === "out") return { tw: true, bed: true };
    const r = x.s && x.s.reply, ks = (r && r.kinds) || [], full = x.kind === "전체재실" || ks.includes("전체 정비");
    if (r && r.type !== "time") return { tw: ks.includes("수건 교체"), bed: ks.includes("침구 교체") };
    return { tw: true, bed: full || ks.includes("침구 교체") };
  }
  // 이 방 · 이 청소의 기본 투입. v가 없으면 why: "cfg"(기준표 없음) · "cap"(인실 모르는 방) · "na"(해당 없음으로 정한 방) · "set"(그 인실의 기본 수량 없음)
  //   [web] 2026-12-13 8품목: 타입별 표(tsets)가 있는 타입 = 8품목 기본값(이번 청소에 넣지 않는 품목은 0) · ts = 그 타입 표(침구 품목 해당 여부)
  //   없으면 예전 인실별 표 = 수건 2품목만 기본값, 침구 품목은 기본값 없음(룸메이드가 센 수만)
  function lnDef(x) {
    if (!st.lnCfg || !lnHasSets()) return { why: "cfg" };
    const n = lnCapRaw(x.id); if (n === 0) return { why: "na" };
    const w = lnWant(x), on = k => (LN_TW.includes(k) ? w.tw : w.bed), ts = lnTSetOf(lnTypeOf((boardM().rooms || {})[x.id]));
    if (ts) { const v = {}; LN_KEYS.forEach(k => { v[k] = on(k) ? ts[k] : 0; }); return { cap: n, v, ts }; }
    if (n == null) return { why: "cap" };
    const s = lnSetOf(n); if (!s) return { why: "set", cap: n };
    return { cap: n, v: { large: w.tw ? s.large : 0, small: w.tw ? s.small : 0 } };
  }
  const lnSame = (a, b) => !!a && !!b && LNH.ALL.every(k => lnNum(a[k]) === lnNum(b[k]));
  const lnTxt = v => LNH.txt(v);
  const lnOfStamp = s => (s && (s.ln === "std" || s.ln === "edit") ? Object.assign(LNH.vec(s), { mode: s.ln }) : null);
  // 지금 누르면 남을 값: 고친 값 > (퇴실 방) 청소 끝 때 남긴 값 > 기준표 기본값. 없으면 null(자동 기록 안 함)
  //   (2026-12-09 대표 지시 "린넨 투입량을 실제로 룸메이드가 직접 기입하는 걸로 전체 변경") 기준표 기본값을 자동으로 남기지 않는다 — 센 값(st.lnIn)만.
  //   std = 센 값이 기본값과 같음 · edit = 다름. 센 값이 없으면 null(미입력, 예: 프론트 · 관리자가 대신 누른 완료)
  function lnPick(x) {
    const d = lnDef(x), i = (st.lnIn || {})[x.id], e = i ? i.ln : (st.lnEdit || {})[x.id], c = x.type === "out" ? lnOfStamp(x.s && x.s.cleaned) : null;
    if (e) return Object.assign({ mode: !d.v || lnSame(e, d.v) ? "std" : "edit" }, e);   // 기본값이 없는 방(인실 모름)은 비교할 것이 없어 std
    if (c) return c;
    return null;
  }
  // [web] 2026-12-08 걷음(회수) 연결 — 계산은 web/hk-linen.js(OPS.HkLinen). 여기는 app.js 안쪽 값(투입 기본값 · 불출 · 예약표)을 넘기기만 한다
  //   숙박 시작 = 어제부터 거꾸로 예약표를 보아 처음 "입실 · 퇴실·입실"인 날 0시(최대 30일, 모르면 불출을 더하지 않음)
  const rcHas = () => !!OPS.HkLinen;
  let rcIdx = { src: null, m: new Map() };
  const rcDelivOf = id => { const L = st.delivAll || []; if (rcIdx.src !== L) { const m = new Map(); L.forEach(d => { if (d && d.roomId && d.done && !d.cancel) { if (!m.has(d.roomId)) m.set(d.roomId, []); m.get(d.roomId).push(d); } }); rcIdx = { src: L, m }; } return rcIdx.m.get(id) || []; };
  function rcSince(id) {
    for (let i = 1; i <= 30; i++) { const d = OPS.Rooms.addDays(st.svcDate, -i); if (!st.days[d]) return null; const s = roomState(id, d); if (s && (s.stay === "입실" || s.stay === "퇴실·입실")) return new Date(d + "T00:00:00").getTime(); if (!s || (s.stay !== "연박" && s.stay !== "입실")) return null; }
    return null;
  }
  const rcExtra = x => { if (!rcHas() || x.type !== "out") return null; const L = rcDelivOf(x.id); return L.length ? OPS.HkLinen.towels(L, x.id, rcSince(x.id)) : null; };
  const rcPick = x => { if (!rcHas()) return null; const i = (st.lnIn || {})[x.id], H = OPS.HkLinen, c = x.type === "out" ? H.ofStamp(x.s && x.s.cleaned) : null;
    if (!i && !(st.rcEdit || {})[x.id] && !c) return null;   // 2026-12-09: 센 값 없으면 회수도 남기지 않음(자동 기본값 없음)
    return H.pick({ def: lnDef(x).v || null, out: x.type === "out", extra: rcExtra(x), edit: i ? i.rc : (st.rcEdit || {})[x.id], cleaned: x.s && x.s.cleaned }); };
  // [web] 2026-12-09 린넨 직접 입력(설계 3-5): 누가 · 언제 세는가. 키핑이 [청소 끝](퇴실) · [완료](재실, 또는 청소 끝 없이 완료한 퇴실)를 누를 때.
  //   이번 청소에 넣는 품목이 하나도 없거나(요청만 · 수건/침구 없음) 해당 없는 방(창고 등)이면 세지 않는다
  function lnNeed(x, act) {
    if (!x || st.role !== "HK" || !OPS.HkLinen) return null;
    if (act === "done" && x.type === "out" && x.s && x.s.cleaned && x.s.cleaned.lnc) return null;   // 청소 끝 때 이미 셈
    if (!(act === "cleaned" || act === "done")) return null;
    const d = lnDef(x); if (d.why === "na" || d.why === "cfg") return null;   // 기준표가 아직 없으면 린넨 기능 자체가 꺼진 상태(예전 화면 그대로) — 부서장이 기준표를 넣으면 시작
    const w = lnWant(x); if (!w.tw && !w.bed) return null;
    const def = d.v || null, rcDef = def ? OPS.HkLinen.rcDefault(def, x.type === "out", rcExtra(x)) : null;
    // 품목마다 이번 청소에 들어가는가: 수건 = 수건 교체 · 침구 = 침구 교체, 타입별 표가 있으면 그 표에서 0인 침구 품목(그 방에 없는 침대 · 토퍼)은 "해당 없음 · 0"(결정 123)
    const want = {}; LN_KEYS.forEach(k => { want[k] = LN_TW.includes(k) ? w.tw : (w.bed && (!d.ts || d.ts[k] > 0)); });
    return { want, def, rcDef };
  }
  function lnMake(x, act) {
    const n = lnNeed(x, act); if (!n) return null;
    const nul = () => Object.fromEntries(LN_KEYS.map(k => [k, null]));
    return Object.assign({ id: x.id, act, title: rLabel(x.r), rc: nul(), ln: nul(), same: OPS.HkLinen.IN_MODE === "same" ? false : false }, n,
      { act: act === "cleaned" ? "청소 끝" : "완료", svcAct: act, room: x.r ? { no: x.r.no, b: x.r.b } : null, canDisc: !!(OPS.LinenLedger && lgCan().write) });
  }
  function lnCountOpen(x, act) {
    const C = lnMake(x, act); if (!C) return false;
    st.lnCnt = C;
    $("dlgBody").innerHTML = OPS.HkLinen.countDlg(st.lnCnt);
    if (!$("dlg").open) $("dlg").showModal();
    return true;
  }
  // [web] 2026-12-14 대표 결정 234 = 가 [린넨 추가 기입]: 정비 중 더 갈은 린넨을 키핑 전원(메이드 · 하우스맨 · 부서장)이 그 방에 더 적는다. 프론트가 대신 완료한 방도 키핑 몫(프론트 화면에는 단추 없음)
  //   보이는 곳 = 청소를 시작한(또는 끝낸) 방 줄 · 오늘 · 어제(이틀 전부터는 보기만, 결정 96). 기준표가 없어도 적을 수 있다(교체한 수만)
  const lnAddOk = x => !!(OPS.HkLinen && st.role === "HK" && !pastLock() && x && x.s && (x.s.start || x.s.cleaned || x.s.done));
  const lnAddBtn = (x, cls) => (lnAddOk(x) ? `<button type="button" class="${cls || "btn sm"} lnaddb" data-lnadd="${esc(x.id)}" title="정비 중 린넨을 더 갈았을 때">＋ 린넨</button>` : "");
  function lnAddOpen(id) {
    const x = svcRows().find(y => y.id === id); if (!x) return;
    st.lnAddD = { id, title: rLabel(x.r), v: {}, prev: OPS.HkLinen.addSum(st.svc[id]) };
    $("dlgBody").innerHTML = OPS.HkLinen.addDlg(st.lnAddD);
    if (!$("dlg").open) $("dlg").showModal();
  }
  document.addEventListener("click", async e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const ob = t.closest("[data-lnadd]"); if (ob) { e.stopPropagation(); lnAddOpen(ob.dataset.lnadd); return; }
    const D = st.lnAddD; if (!D || !t.closest("#dlg")) return;
    const pn = t.closest("[data-lnadd-n]"); if (pn) { const [k, v] = pn.dataset.lnaddN.split("."); D.v[k] = +v; $("dlgBody").innerHTML = OPS.HkLinen.addDlg(D); return; }
    if (t.closest("[data-lnadd-ok]")) {
      const id = D.id, T = st.svcDate, cur = st.svc[id] || null;
      try { const doc = await OPS.Svc.lnAdd(T, id, cur, actor(), D.v); st.svc[id] = Object.assign({ id: OPS.Svc.sid(T, id) }, doc); st.lnAddD = null; $("dlg").close(); render();
        toast(`✓ ${D.title} 린넨 추가 기입 · ${OPS.HkLinen.txt(OPS.HkLinen.vec(D.v))} → 오늘 투입 · 걷음 합계에 더해졌습니다`, "ok"); }
      catch (err) { flash(err.message || String(err)); }
    }
  });
  const lnWhy = d => (d.why === "cap" ? "인실 모르는 방 — 린넨 자동 기록 안 함" : d.why === "set" ? `${d.cap}인실 기본 수량 없음 — 린넨 자동 기록 안 함` : "");
  // 청소 줄의 린넨 한 줄(아직 완료 전인 방). 기준표가 아예 없으면 줄을 만들지 않는다(예전 화면 그대로 — 안내는 재고 화면 한 곳)
  function lnLine(x) {
    const d = lnDef(x), p = lnPick(x);
    if (d.why === "cfg" && !p) return "";
    if (d.why === "na" && !p) return "";
    if (!p) { const w = lnWant(x); return d.why === "na" || (!w.tw && !w.bed) ? "" : `<span class="lnl no">${workOn() && !(x.s && x.s.start) ? "린넨: [▶ 시작]을 누르면 걷은 것 · 넣은 것을 셉니다" : workOn() ? "린넨: 「청소 기록」에서 걷은 것 · 넣은 것을 셉니다" : x.type === "out" ? "린넨: [청소 끝]을 누르면 걷은 것 · 넣은 것을 셉니다" : "린넨: [완료]를 누르면 걷은 것 · 넣은 것을 셉니다"}${d.v ? ` <span class="sub">(<span>기본</span> <span data-noi18n>${esc(lnTxt(d.v))}</span>)</span>` : ""}</span>`; }   // 2026-12-09 직접 입력: 미리 채우지 않음
    return `<span class="lnl">린넨 <b data-noi18n>${esc(lnTxt(p))}</b>${p.mode === "edit" ? " (기본과 다름)" : ""}${rcHas() ? esc(OPS.HkLinen.lineTxt(rcPick(x), rcExtra(x))) : ""}</span>`;
  }
  const lnDoneTxt = s => { const l = lnOfStamp(s); return l ? ` · 린넨 ${lnTxt(l)}${l.mode === "edit" ? (s.lnc ? " (기본과 다름)" : " (고침)") : ""}${rcHas() ? OPS.HkLinen.lineTxt(OPS.HkLinen.ofStamp(s)) : ""}` : ""; };
  // [수량 고치기] 창: 품목마다 − 숫자 +. [이대로]를 눌러도 아직 저장되지 않는다 — 청소 끝 · 완료를 누를 때 도장과 함께 남는다
  function lnOpen(id) {
    const x = svcRows().find(y => y.id === id); if (!x) return;
    const d = lnDef(x), p = lnPick(x) || {};
    st.lnDraft = { id }; LN_KEYS.forEach(k => { st.lnDraft[k] = lnNum(p[k]); });
    const rp = rcHas() ? rcPick(x) : null; if (rcHas()) LN_KEYS.forEach(k => { st.lnDraft["r" + k] = rp ? lnNum(rp[k]) : 0; });   // [web] 2026-12-08 걷음 줄(web/hk-linen.js)
    const row = ([k, name]) => `<div class="lnr"><span>${name}</span><button type="button" class="btn lnpm" data-lnpm="${k}" data-d="-1" aria-label="${name} 하나 줄이기">−</button><b id="lnv-${k}" data-noi18n>${st.lnDraft[k]}</b><button type="button" class="btn lnpm" data-lnpm="${k}" data-d="1" aria-label="${name} 하나 늘리기">+</button></div>`;
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>린넨 수량 고치기</h3>
      <p class="fsttl"><b data-noi18n>${esc(rLabel(x.r))}</b></p>
      <p class="sub">${d.v ? `기본값: <span data-noi18n>${esc(lnTxt(d.v))}</span> (${d.cap}인실)` : esc(lnWhy(d) || "기준표가 없어 기본값이 없습니다.")}. 실제로 넣은 수와 다를 때만 고칩니다.</p>
      <div class="lnrs">${LN_ITEMS.map(row).join("")}</div>${rcHas() ? `<p class="fsttl">걷음(세탁으로 나감)</p><div class="lnrs">${LN_ITEMS.map(([k, name]) => row(["r" + k, name])).join("")}</div>` : ""}
      <div class="acts dacts"><button type="button" class="btn main" data-lnok="1">이대로</button>${d.v ? `<button type="button" class="btn" data-lnreset="1">기본값으로</button>` : ""}</div>
      <p class="sub hint">청소 끝 · 완료를 누를 때 이 수량이 함께 기록됩니다.</p>`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const ed = t.closest("[data-lnedit]"); if (ed) { e.stopPropagation(); lnOpen(ed.dataset.lnedit); return; }
    // [web] 2026-12-09 린넨 세기 창: 숫자 한 번 누르기 · 해당 없음 품목 [넣었음] · [회수와 같음] · [이대로 청소 끝/완료]
    if (st.lnCnt && t.closest("#dlg")) {
      const C = st.lnCnt, H = OPS.HkLinen, redraw = () => { if (st.work) workDraw(); else $("dlgBody").innerHTML = H.countDlg(C); };
      const pc = t.closest("[data-lnc]"); if (pc) { const [w, k, v] = pc.dataset.lnc.split("."); C[w][k] = +v; redraw(); return; }
      const na = t.closest("[data-lncna]"); if (na) { const k = na.dataset.lncna.split(".")[1]; C.want[k] = true; redraw(); return; }
      if (t.closest("[data-lncnaopen]")) { C.naOpen = true; redraw(); return; }   // 2026-12-14 접은 "해당 없음" 품목 펼치기
      const sm = t.closest("[data-lncsame]"); if (sm) { C.same = sm.dataset.lncsame === "1"; if (!C.same) C.diff = true; redraw(); return; }
      if (t.closest("[data-lncdiff]")) { C.diff = true; redraw(); return; }   // 2026-12-13 청소 기록 화면: 넣은 수 숫자 칸 펼치기
      if (t.closest("[data-lncok]")) { const v = H.countVal(C); (st.lnIn || (st.lnIn = {}))[C.id] = v; const id = C.id, act = C.svcAct; st.lnCnt = null; $("dlg").close(); svcAct(act, id); return; }
    }
    const pm = t.closest("[data-lnpm]"); if (pm && st.lnDraft) { const k = pm.dataset.lnpm; st.lnDraft[k] = lnNum(st.lnDraft[k] + (+pm.dataset.d)); const b = $("lnv-" + k); if (b) b.textContent = st.lnDraft[k]; return; }
    if (t.closest("[data-lnok]") && st.lnDraft) { const D = st.lnDraft; (st.lnEdit || (st.lnEdit = {}))[D.id] = Object.fromEntries(LN_KEYS.map(k => [k, D[k]])); if (D.rlarge != null) (st.rcEdit || (st.rcEdit = {}))[D.id] = Object.fromEntries(LN_KEYS.map(k => [k, D["r" + k]])); st.lnDraft = null; $("dlg").close(); render(); toast("수량을 고쳤습니다. 청소 끝 · 완료를 누르면 함께 기록됩니다.", "ok"); return; }
    if (t.closest("[data-lnreset]") && st.lnDraft) { if (st.lnEdit) delete st.lnEdit[st.lnDraft.id]; if (st.rcEdit) delete st.rcEdit[st.lnDraft.id]; st.lnDraft = null; $("dlg").close(); render(); toast("기본값으로 되돌렸습니다.", "ok"); return; }
  });
  document.addEventListener("submit", e => { const id = e.target && e.target.id; if (id === "lnSetForm") { e.preventDefault(); lnSetSave(); } else if (id === "lnTSetForm") { e.preventDefault(); lnTSetSave(); } else if (id === "lnTypeForm") { e.preventDefault(); lnTypeSave(); } });
  // 오늘 객실 투입(읽을 때 계산 — 설계 3-2 ①): 청소 완료 도장(없으면 청소 끝 도장)의 린넨 합. 도장은 있는데 린넨 표시가 없는 방 = 미입력
  function lnToday() {
    const o = Object.assign(LNH.vec(null), { rooms: 0, edit: 0, none: 0 });
    if (st.svcDate !== OPS.ymd(Date.now())) return null;
    Object.values(st.svc || {}).forEach(s => { const a = LNH.addSum(s); if (a) { LN_KEYS.forEach(k => { o[k] += a[k]; }); o.add = (o.add || 0) + a.n; }   // [web] 2026-12-14 [린넨 추가 기입](결정 234)도 투입 합에
      const stamp = s.done || s.cleaned; if (!stamp) return; const l = lnOfStamp(s.done) || lnOfStamp(s.cleaned); if (!l) { o.none++; return; } LNH.ALL.forEach(k => { o[k] += l[k]; }); o.rooms++; if (l.mode === "edit") o.edit++; });
    return o;
  }
  // [web] 2026-12-09 기본과 2개 넘게 다르게 센 방(설계 3-5 — 부서장 화면 모음). 직원이 센 값을 고치지 않고 부서장이 확인할 곳만 보인다
  function lnDevCard() {
    if (!OPS.HkLinen || !lnCan()) return "";
    const M = boardM(), L = OPS.HkLinen.devToday(st.svc, id => { const r = (M.rooms || {})[id]; return r ? (multiB() ? (r.building || "") + " " : "") + r.no : id; });
    return L.length ? `<div class="lndev" role="status"><p class="lnwarn">오늘 기본과 2개 넘게 다르게 센 방 <b>${L.length}</b>실 — 맞게 셌는지 확인합니다.</p><ul>${L.slice(0, 20).map(r => `<li><b data-noi18n>${esc(r.no)}</b> <span data-noi18n>${esc(r.txt)}</span>${r.by ? ` <span class="sub">${esc(r.by)}</span>` : ""}</li>`).join("")}</ul></div>` : "";
  }
  function lnMissing(M) { return Object.keys(M.rooms).filter(id => lnTypeRaw(lnTypeOf(M.rooms[id])) == null).map(id => M.rooms[id]); }
  // 지금 객실에 있는 타입 목록(방 수 많은 순): cur = 저장된 인실(null = 안 정함) · guess = 이름에서 미리 채울 값
  function lnTypes(M) {
    const c = {}; Object.values(M.rooms).forEach(r => { const t = lnTypeOf(r); if (t) c[t] = (c[t] || 0) + 1; });
    return Object.keys(c).sort((x, y) => c[y] - c[x] || x.localeCompare(y)).map(t => ({ t, n: c[t], cur: lnTypeRaw(t), guess: lnGuess(t), sh: lnShortRaw(t) }));
  }
  const lnRoomNos = L => `${L.slice(0, 30).map(r => (multiB() ? (r.building || "") + " " : "") + r.no).join(", ")}${L.length > 30 ? ` 외 ${L.length - 30}실` : ""}`;
  // 재고 화면의 「린넨 기준표」 카드: 인실별 기본 수량 + 객실 타입별 인실(타입 수만큼만 입력) + 인실 모르는 방 경고
  // bare = 「린넨 · 세탁」 화면의 기준 설정 접기 안: 오늘 투입 합계 · 경고는 화면 위쪽(수 적기 · 경고 줄)에 따로 나온다
  function lnCard(M, bare) {
    const can = lnCan(), has = !!st.lnCfg && lnHasSets(), miss = lnMissing(M), T = lnToday(), TY = lnTypes(M);
    const noType = miss.filter(r => !lnTypeOf(r)), noMap = miss.length - noType.length;
    const tot = T ? `<p class="lntot">오늘 객실 투입(청소 기록 합계): <b data-noi18n>${esc(lnTxt(T))}</b> · ${T.rooms}실${T.edit ? ` (고침 ${T.edit}실)` : ""}${T.none ? ` · <span class="warnt">미입력 ${T.none}실</span>` : ""}${T.add ? ` · 추가 기입 ${T.add}번` : ""}${OPS.HkLinen ? `<span class="lnrc">${esc(OPS.HkLinen.rcTodayTxt(OPS.HkLinen.rcToday(st.svc)))}</span>` : ""}</p>${lnDevCard()}` : "";   // [web] 2026-12-08 걷음 합계(web/hk-linen.js)
    const warn = !has ? `<p class="lnwarn" role="status">린넨 기준표 없음 — 청소 완료 때 린넨이 자동으로 기록되지 않습니다.${can ? " 아래 인실별 기본 수량을 넣어 주십시오." : " 키핑 부서장이 넣습니다."}</p>`
      : miss.length ? `<p class="lnwarn" role="status">인실 모르는 방 <b>${miss.length}</b>실 — 이 방들은 린넨을 자동으로 기록하지 않습니다.${noMap ? ` 인실을 정하지 않은 타입 ${noMap}실은 아래 표에서 정합니다.` : ""}${noType.length ? ` 타입이 빈 방 ${noType.length}실은 예약표에 타입을 적어 다시 올리면 채워집니다 <span class="hvnos" data-noi18n>(${esc(lnRoomNos(noType))})</span>.` : ""}</p>` : `<p class="okline">모든 객실의 인실을 압니다.</p>`;
    if (bare === "parts") return { tot, warn };
    const setRows = LN_CAPS.map(n => { const s = lnSetOf(n) || {}; return `<tr><th scope="row">${n}인실</th>${LN_CAP_ITEMS.map(([k, name]) => `<td>${can ? `<input type="number" inputmode="numeric" min="0" max="20" id="lns-${n}-${k}" value="${s[k] == null ? "" : s[k]}" aria-label="${n}인실 ${name}">` : `<span data-noi18n>${s[k] == null ? "—" : s[k]}</span>`}</td>`).join("")}</tr>`; }).join("");
    const cnt = {}; TY.forEach(y => { if (y.cur != null) cnt[y.cur] = (cnt[y.cur] || 0) + y.n; });
    const capSum = LN_CAPS.filter(n => cnt[n]).map(n => `${n}인실 ${cnt[n]}실`).concat(cnt[0] ? [`해당 없음 ${cnt[0]}실`] : []).join(" · ") || "아직 인실을 정한 타입이 없습니다";
    const capName = n => (n === 0 ? "해당 없음" : n + "인실");
    const tyRows = TY.map((y, i) => { const v = y.cur != null ? y.cur : y.guess, pre = y.cur == null && y.guess != null;
      return `<tr${y.cur == null ? ` class="lnty-no"` : ""}><th scope="row" data-noi18n>${esc(y.t)}</th><td><span data-noi18n>${y.n}</span>실</td><td>${can
        ? `<select id="lnty-${i}" data-lnty="${esc(y.t)}" aria-label="${esc(y.t)} 인실"><option value="">정하지 않음</option>${LN_CAPS.map(n => `<option value="${n}"${v === n ? " selected" : ""}>${n}인실</option>`).join("")}<option value="0"${v === 0 ? " selected" : ""}>해당 없음(창고 등)</option></select>${pre ? `<span class="lnpre">이름을 보고 미리 채움 — 저장해야 적용</span>` : ""}`
        : `<span>${y.cur == null ? "정하지 않음" : capName(y.cur)}</span>`}</td><td>${can
        ? `<input type="text" class="lnsh" id="lnsh-${i}" data-lnsh="${esc(y.t)}" maxlength="${LN_SHORT_MAX}" value="${esc(y.sh)}" placeholder="${esc(Array.from(y.t).slice(0, 4).join(""))}" aria-label="${esc(y.t)} 짧은 이름(청소표 타입 칸, ${LN_SHORT_MAX}자까지)">`
        : `<span data-noi18n>${y.sh ? esc(y.sh) : "—"}</span>`}</td></tr>`; }).join("");
    // [web] 2026-12-13 타입별 기본 수량(8품목) — 해당 없음(0인실)으로 정한 타입은 뺀다. 줄을 모두 비우면 그 타입 표를 지움(인실별 표로 돌아감)
    const TS = TY.filter(y => y.cur !== 0), tsOf = t => lnTSetOf(t);
    const tsRows = TS.map((y, i) => { const v = tsOf(y.t) || {}; return `<tr${tsOf(y.t) ? "" : ` class="lnty-no"`}><th scope="row" data-noi18n>${esc(y.t)}</th>${LN_ITEMS.map(([k, name]) => `<td>${can ? `<input type="number" inputmode="numeric" min="0" max="20" id="lnts-${i}-${k}" data-lnts="${esc(y.t)}" data-k="${k}" value="${v[k] == null ? "" : v[k]}" aria-label="${esc(y.t)} ${name}">` : `<span data-noi18n>${v[k] == null ? "—" : v[k]}</span>`}</td>`).join("")}</tr>`; }).join("");
    const tsLeft = TS.filter(y => !tsOf(y.t)).reduce((a, y) => a + y.n, 0);
    const tsBox = !TS.length ? `<p class="sub">객실 타입이 아직 없습니다. 예약표를 올리면 타입이 채워집니다.</p>`
      : `<form id="lnTSetForm" data-keep autocomplete="off"><div class="lntw"><table class="lnt lnts"><thead><tr><th scope="col">객실 타입</th>${LN_ITEMS.map(([, name]) => `<th scope="col">${esc(name)}</th>`).join("")}</tr></thead><tbody>${tsRows}</tbody></table></div>
        ${tsLeft ? `<p class="lnwarn" role="status">8품목 기본 수량을 정하지 않은 타입의 방 <b>${tsLeft}</b>실 — 이 방들은 수건만 기본값이 있고, 침구는 룸메이드가 센 수만 남습니다.</p>` : ""}
        ${can ? `<div class="acts"><button type="submit" class="btn main">타입별 기본 수량 저장</button></div><p class="sub hint">그 타입 방 하나에 넣는 수입니다. 그 방에 없는 침대 · 토퍼는 0 — 청소 때 "해당 없음 · 0"으로 미리 채워집니다. 줄을 모두 비우면 그 타입은 아래 인실별 표(수건만)를 씁니다.</p>` : ""}</form>`;
    const tyBox = !TY.length ? `<p class="sub">객실 타입이 아직 없습니다. 예약표를 올리면 타입이 채워집니다.</p>`
      : `<form id="lnTypeForm" data-keep autocomplete="off"><div class="lntw"><table class="lnt lnty"><thead><tr><th scope="col">객실 타입</th><th scope="col">방 수</th><th scope="col">인실</th><th scope="col">짧은 이름</th></tr></thead><tbody>${tyRows}</tbody></table></div>
        ${can ? `<div class="acts"><button type="submit" class="btn main">타입별 인실 저장</button></div><p class="sub hint">예약표에 적힌 객실 타입마다 한 번만 정합니다. 타입 이름에 "2인"처럼 숫자가 있으면 미리 채워 두었습니다 — 확인하고 저장해야 적용됩니다. 짧은 이름(${LN_SHORT_MAX}자까지)은 청소표의 타입 칸에 보이고, 비워 두면 앞 4글자가 보입니다.</p>` : ""}</form>`;
    return `<section class="card lncard" id="lnCard"><h2>린넨 기준표</h2>
      <p class="sub hint">룸메이드가 청소 때 센 수를 기록합니다. 여기 기본 수량은 참고 · 차이 표시용입니다(바스 · 페이스 타월, 매트리스 커버 퀸 · 싱글 × 침대 · 토퍼, 베개 커버, 이불 커버). 고치는 사람: 키핑 부서장 · SYSTEM OWNER.</p>
      ${bare ? "" : tot + warn}
      <h3 class="hvoh">객실 타입별 기본 수량 <small>8품목</small></h3>${tsBox}
      <h3 class="hvoh">인실별 기본 수량 <small>수건만 · 타입별 표가 없는 타입에 씀</small></h3>
      <form id="lnSetForm" data-keep autocomplete="off"><div class="lntw"><table class="lnt"><thead><tr><th></th>${LN_CAP_ITEMS.map(([, name]) => `<th scope="col">${name}</th>`).join("")}</tr></thead><tbody>${setRows}</tbody></table></div>
        ${can ? `<div class="acts"><button type="submit" class="btn main">기본 수량 저장</button></div><p class="sub hint">쓰지 않는 인실은 비워 둡니다. 퇴실 · 전체 청소는 수건 + 침구, 일반 청소는 수건만 셉니다.</p>` : ""}</form>
      <h3 class="hvoh">객실 타입별 인실</h3><p class="sub" data-noi18n>${esc(capSum)}</p>${tyBox}
      <div class="msg" id="lnMsg" aria-live="polite">${esc(st.lnMsg || "")}</div></section>`;
  }
  // [web] 2026-12-08 린넨 사용량(OCC) 카드를 보는 사람: SYSTEM OWNER · 키핑 부서장 · 키핑 책임 매니저 · 상세 등급(책임 매니저 · 프론트 · 관리 부서장) — 설계 6-3
  const hkUseCan = () => { const A = OPS.Auth; if (!A) return OPS.isMgr(st.role) || st.role === "HK"; return !!(A.owner || ((A.head || A.lead) && (A.dept === "HK" || A.dept === "FO" || A.dept === "MG"))); };
  // [web] 2026-12-14 대표 결정 231(①가 · ②가 · ③가): [더티룸]은 퇴실 정비에서만 — 메이드가 [청소 완료](청소 끝) 때 체크(청소 끝 도장 cleaned.dirty). 재실(연박)에서는 없앰. 정산 = 객실청소 1 + 배달 1
  // [web] 2026-12-08 [더티룸] — 완료 전: 이 기기에서 켜 두었다가 청소 완료와 함께 저장(추가 저장 0) · 완료 뒤 고치기: 키핑 부서장 · 책임 매니저 · OWNER(설계 docs/키핑정산-더티룸-설계.md 1-3)
  const dirtyFix = () => { const A = OPS.Auth; return A ? !!(A.owner || ((A.head || A.lead) && A.dept === "HK")) : (OPS.isMgr(st.role) || st.role === "HK"); };
  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-hkdirty]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.hkdirty, T = st.svcDate, cur = st.svc[id] || null;
    if (!(cur && (cur.done || cur.cleaned))) { const p = st.dirtyPick || (st.dirtyPick = {}); if (p[id]) delete p[id]; else p[id] = true; if (st.work) workDraw(); else render(); toast(p[id] ? "더티룸으로 표시했습니다 → 다음: [청소 완료]를 누르면 함께 기록됩니다(다시 누르면 꺼짐)." : "더티룸 표시를 껐습니다.", "ok"); return; }
    if (!dirtyFix()) { toast("완료한 방의 더티룸 표시는 키핑 부서장 · 책임 매니저가 고칩니다."); return; }
    const on = !OPS.HkLinen.isDirty(cur);
    try { const doc = await OPS.Svc.setDirty(T, id, cur, actor(), on); if (doc) st.svc[id] = Object.assign({ id: OPS.Svc.sid(T, id) }, doc); render(); toast(on ? "더티룸으로 기록했습니다 · 청소 정산에 배달 1이 더해집니다(객실청소 1 + 배달 1)." : "더티룸 표시를 취소했습니다 · 청소 정산에서 배달 1이 빠집니다.", "ok"); }
    catch (err) { flash(err.message || String(err)); }
  }, true);
  // [web] 2026-12-09 린넨 사용량 [일 | 주 | 월] 보기(대표 "린넨 관리 주별로") — 화면 상태만, 저장 없음
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-hkview]"); if (!t || !OPS.HkLinen) return;
    st.hkView = t.dataset.hkview; render();
  });
  // [web] 2026-12-08 린넨 CSV 내려받기(설계 docs/자료-내보내기-CSV-설계.md 3장 1 · 2번). 자료 · 기간 칩 → [CSV 내려받기]
  //   객실별 투입 · 걷음은 기간의 날짜마다 청소 기록을 "다 받았을 때만" 불러온다(loadDayStrict) — 하루라도 실패하면 파일을 만들지 않는다(원칙 8)
  document.addEventListener("click", async e => {
    const t = e.target.closest && e.target.closest("[data-hkcsvk],[data-hkcsvp],[data-hkcsv]"); if (!t || !OPS.HkLinen || !OPS.Csv) return;
    const c = st.hkCsv || (st.hkCsv = { k: "rc", p: "30" });
    if (t.dataset.hkcsvk) { c.k = t.dataset.hkcsvk; render(); return; }
    if (t.dataset.hkcsvp) { c.p = t.dataset.hkcsvp; render(); return; }
    if (c.busy) return;
    const H = OPS.HkLinen, [from, to] = H.csvRange(c.p, OPS.ymd(Date.now())), pt = (H.CSV_P.find(x => x[0] === c.p) || [])[1] || "";
    try {
      let rows, cols, title;
      if (c.k === "use") { rows = H.useRows(st.snaps, from, to); cols = H.USE_COLS; title = "린넨사용량"; }
      else if (c.k === "wk" || c.k === "mo") { rows = H.perRows(st.snaps, c.k === "wk" ? "w" : "m", from, to); cols = H.PER_COLS; title = c.k === "wk" ? "린넨주별" : "린넨월별"; }
      else {
        c.busy = true; render();
        const per = {}, M = boardM(), roomOf = id => { const r = (M.rooms || {})[id]; return r ? { bld: r.building || bName(r.b) || "", no: r.no } : null; };
        for (const d of H.dates(from, to)) per[d] = await loadDayStrict(COL.roomSvc, d, `${d} 청소 기록`);
        rows = H.rcRows(per, roomOf); cols = H.RC_COLS; title = "린넨투입걷음";
      }
      const r = OPS.Csv.download({ kind: "linen-" + c.k, title, from, to, cols, rows });
      toast(`✓ ${c.k === "use" ? "린넨 사용량" : (H.CSV_KINDS.find(x => x[0] === c.k) || [])[1] || ""} ${pt} · ${r.n}줄을 CSV로 저장했습니다(엑셀에서 열기).`, "ok");
    } catch (err) { flash((err && err.message) || String(err)); }
    finally { c.busy = false; render(); }
  });
  // [web] 2026-12-08 자료 내보내기(CSV) 2단계 — 청소 완료 · 불출 · 업무 이력 · 인수인계(설계 docs/자료-내보내기-CSV-설계.md 3장 4~7번)
  //   화면마다 OPS.Csv.box(기간 칩 + [CSV 내려받기]). 보는 사람 = 그 화면을 볼 수 있는 사람(+ 개인 계정, 결정 86). 줄 만들기는 web/csv-sets.js
  const csvOn = () => !!(OPS.Csv && OPS.CsvSets && OPS.Csv.allowed());
  const csvBox = (key, title) => (csvOn() ? OPS.Csv.box(key, title, ((st.csvP || {})[key]) || "7", !!(st.csvBusy || {})[key]) : "");
  const inspCsvBox = () => (OPS.HkInsp && inspBoss() && inspOn() ? csvBox("insp", "인스펙 기록") : "");
  const csvRoomOf = id => { const r = (boardM().rooms || {})[id]; return r ? { bld: r.building || bName(r.b) || "", no: r.no } : null; };
  const CSV_SETS = {
    clean: { title: "청소 완료", kind: "clean", load: async (from, to) => { const per = {}; for (const d of OPS.Csv.dates(from, to)) per[d] = await loadDayStrict(COL.roomSvc, d, `${d} 청소 기록`); return { cols: OPS.CsvSets.CLEAN_COLS, rows: OPS.CsvSets.cleanRows(per, csvRoomOf) }; } },
    deliv: { title: "불출", kind: "deliveries", load: async (from, to) => ({ cols: OPS.CsvSets.delivCols(), rows: OPS.CsvSets.delivRows(st.delivAll || [], from, to) }) },
    task: { title: "업무 이력", kind: "tasks", load: async (from, to) => ({ cols: OPS.CsvSets.TASK_COLS, rows: OPS.CsvSets.taskRows((st.tasks || []).filter(t => OPS.isMgr(st.role) || t.fromDept === st.role || t.toDept === st.role), from, to, bName) }) },
    insp: { title: "인스펙", kind: "insp", load: async (from, to) => { if (!inspBoss()) throw new Error("인스펙 기록은 키핑 부서장 · 책임 매니저가 내려받습니다."); const per = {}; for (const d of OPS.Csv.dates(from, to)) per[d] = await loadDayStrict(COL.roomSvc, d, `${d} 청소 기록`); const T = new Map(inspCfg().items.map(x => [x.id, x.t])); return { cols: OPS.CsvSets.INSP_COLS, rows: OPS.CsvSets.inspRows(per, csvRoomOf, k => T.get(k) || "") }; } },   // [web] 2026-12-09 인스펙 PR ③
    hv: { title: "인수인계", kind: "handovers", load: async (from, to) => ({ cols: OPS.CsvSets.HV_COLS, rows: OPS.CsvSets.hvRows(hvOf(st.role), from, to, hvRecv, bName, nameOf) }) },
    // [web] 2026-12-09 린넨 폐기 · 세탁 대조(보는 사람 = 그 카드를 보는 사람, 서버 규칙이 다시 막음). 기간만큼 서버에서 다시 받는다
    disc: { title: "린넨 폐기", kind: "linen-discard", load: async (from, to) => ({ cols: OPS.LinenLedger.CSV_COLS, rows: OPS.LinenLedger.csvRows(await lgApi().list(new Date(from + "T00:00:00").toISOString()), from, to, bName) }) },
    laundry: { title: "세탁 대조", kind: "laundry", load: async (from, to) => ({ cols: OPS.Laundry.CSV_COLS, rows: OPS.Laundry.csvRows(await OPS.Laundry.api(lwMe()).rows(from), from, to) }) }
  };
  document.addEventListener("click", async e => {
    const t = e.target.closest && e.target.closest("[data-csvp],[data-csvgo]"); if (!t || !csvOn()) return;
    if (t.dataset.csvp) { const [k, p] = t.dataset.csvp.split("|"); (st.csvP || (st.csvP = {}))[k] = p; render(); return; }
    const k = t.dataset.csvgo, S = CSV_SETS[k], busy = st.csvBusy || (st.csvBusy = {}); if (!S || busy[k]) return;
    const p = ((st.csvP || {})[k]) || "7", [from, to] = OPS.Csv.range(p, OPS.ymd(Date.now()));
    busy[k] = true; render();
    try { const x = await S.load(from, to), r = OPS.Csv.download({ kind: S.kind, title: S.title, from, to, cols: x.cols, rows: x.rows }); toast(`✓ ${S.title} ${OPS.Csv.periodName(p)} · ${r.n}줄을 CSV로 저장했습니다(엑셀에서 열기).`, "ok"); }
    catch (err) { flash((err && err.message) || String(err)); }
    finally { busy[k] = false; render(); }
  });
  const lnShortOf = v => Array.from(OPS.mask(String(v || "").replace(/\s+/g, " ").trim())).slice(0, LN_SHORT_MAX).join("");
  const lnBase = () => { const c = st.lnCfg || {}, a = actor(); return { propertyId: OPS.CTX.propertyId, sets: Object.assign({}, c.sets || {}), tsets: Object.assign({}, c.tsets || {}), types: Object.assign({}, c.types || {}), short: Object.assign({}, c.short || {}), at: Date.now(), by: a.name || "", uid: a.uid || "" }; };
  async function lnSetSave() {
    if (!lnCan()) return;
    const doc = lnBase(), sets = {};
    LN_CAPS.forEach(n => { const v = LN_CAP_ITEMS.map(([k]) => ($(`lns-${n}-${k}`) || {}).value); if (v.every(x => x == null || String(x).trim() === "")) return; sets[n] = Object.assign({}, (doc.sets || {})[n] || {}); LN_CAP_ITEMS.forEach(([k], i) => { sets[n][k] = lnNum(v[i]); }); });   // 예전 칸(침구 세트)은 지우지 않고 둔다
    doc.sets = sets;
    try { if (!(await saveIfSame(COL.linenCfg, LN_DOC, doc, { at: (st.lnCfg || {}).at }))) { flash(FIRST_MSG); toast(FIRST_MSG, "hot"); return; } st.lnCfg = Object.assign({ id: LN_DOC }, doc); st.lnMsg = ""; render(); toast(Object.keys(sets).length ? `✓ 인실별 기본 수량을 저장했습니다(${Object.keys(sets).map(n => n + "인실").join(" · ")}). 지금부터 청소 완료에 자동으로 기록됩니다.` : "기본 수량을 모두 비웠습니다. 린넨이 자동으로 기록되지 않습니다.", "ok"); }
    catch (e) { flash(e.message || String(e)); }
  }
  // [web] 2026-12-13 타입별 기본 수량(8품목) 저장: 표에 보이는 타입만 바꾼다(줄을 모두 비움 = 지움). 지금 객실에 없는 타입의 예전 값은 그대로
  async function lnTSetSave() {
    if (!lnCan()) return;
    const doc = lnBase(), rows = {}; let set = 0;
    document.querySelectorAll("#lnTSetForm input[data-lnts]").forEach(el => { const t = el.dataset.lnts; (rows[t] || (rows[t] = {}))[el.dataset.k] = el.value; });
    Object.keys(rows).forEach(t => { const r = rows[t]; if (LN_KEYS.every(k => r[k] == null || String(r[k]).trim() === "")) { delete doc.tsets[t]; return; } doc.tsets[t] = Object.fromEntries(LN_KEYS.map(k => [k, lnNum(r[k])])); set++; });
    try { if (!(await saveIfSame(COL.linenCfg, LN_DOC, doc, { at: (st.lnCfg || {}).at }))) { flash(FIRST_MSG); toast(FIRST_MSG, "hot"); return; } st.lnCfg = Object.assign({ id: LN_DOC }, doc); st.lnMsg = ""; render(); toast(`✓ 타입별 기본 수량을 저장했습니다(타입 ${set}개). 다음 청소부터 참고 수량으로 보입니다.`, "ok"); }
    catch (e) { flash(e.message || String(e)); }
  }
  // 타입별 인실 저장: 표에 보이는 타입만 바꾼다("정하지 않음" = 지움). 지금 객실에 없는 타입의 예전 값은 그대로 둔다(예약표를 다시 올리면 돌아올 수 있음)
  async function lnTypeSave() {
    if (!lnCan()) return;
    const M = boardM(), doc = lnBase(); let set = 0;
    document.querySelectorAll("#lnTypeForm select[data-lnty]").forEach(el => { const t = el.dataset.lnty, v = el.value; if (v === "") { delete doc.types[t]; return; } const n = parseInt(v, 10); if (n === 0 || LN_CAPS.includes(n)) { doc.types[t] = n; set++; } });
    document.querySelectorAll("#lnTypeForm input[data-lnsh]").forEach(el => { const t = el.dataset.lnsh, v = lnShortOf(el.value); if (v) doc.short[t] = v; else delete doc.short[t]; });   // [web] 2026-12-09 짧은 이름(청소표 타입 칸) — 비우면 지움(앞 4글자로 보임)
    try { if (!(await saveIfSame(COL.linenCfg, LN_DOC, doc, { at: (st.lnCfg || {}).at }))) { flash(FIRST_MSG); toast(FIRST_MSG, "hot"); return; } st.lnCfg = Object.assign({ id: LN_DOC }, doc); st.lnMsg = ""; render(); const left = lnMissing(M).length; toast(`✓ 타입별 인실을 저장했습니다(타입 ${set}개). ${left ? `인실 모르는 방 ${left}실이 남았습니다.` : "모든 객실의 인실을 압니다."}`, "ok"); }
    catch (e) { flash(e.message || String(e)); }
  }

  // ---------- [web] 2026-12-09 인스펙(룸메이드 청소 인스펙션) ----------
  //   설계: docs/객실점검-인스펙션-설계메모.md · 계산 · 그리기 = web/hk-insp.js(OPS.HkInsp) · 여기는 누름 처리 · 저장만.
  //   대표 결정(CLAUDE.md 2026-12-09): 136 = 나(매 청소 전 항목 하나씩, 시설 문제는 바로 시설 업무) · 140 = 가(화면만 먼저 — DB 변경 없음) · 145 = 가(이름 「인스펙」 — 143을 바꿈) · 144(문제는 시간 제한 없이 취소)
  //   저장: 결과 = 청소 기록(roomSvc) 문서의 insp 칸(완료 도장과 같은 저장 1번) · 항목 기준표 = linenCfg 모음의 문서 "insp"(0031: OWNER + 키핑 부서장만 저장).
  //   서버가 막지 않는 것(설계 5장): 전 항목을 눌러야 완료 — 화면에서만 지킨다. 보안 경계가 아니다.
  const inspCfg = () => OPS.HkInsp.norm(st.inspCfg);
  const inspOn = () => !!(OPS.HkInsp && st.inspCfg && OPS.HkInsp.ready(inspCfg()));
  const inspKind = x => (x.type === "out" ? "out" : "stay");
  // 룸메이드 단순 화면에서만 묻는다(부서장 · 프론트 전체 화면의 완료는 예전 그대로). 이번 청소의 점검 도장이 이미 있으면 다시 묻지 않는다
  // [web] 2026-12-12 대표 결정 217(원문 "부서장 하우스맨이 누를 수 있게"): 퇴실 방 최종 [인스펙 완료] = 키핑 부서장 · 하우스맨(Ops 해석: + 키핑 책임자 · OWNER).
  //   룸메이드는 청소하며 체크 → [✔ 체크 끝 · 인스펙 대기](inspM 저장) → 부서장 · 하우스맨이 「인스펙 대기」에서 그 목록을 보고 [✔ 인스펙 완료](insp). 재실 방은 그대로(룸메이드 [청소 완료] 1번)
  const inspFinal = () => { const A = OPS.Auth; return A ? !!(A.owner || (A.dept === "HK" && (A.head || A.lead || btrimT(A.title) === "하우스맨"))) : (OPS.isMgr(st.role) || (st.role === "HK" && !fieldSimple())); };
  const btrimT = t => String(t || "").trim();
  const inspWait = x => !!(x && x.type === "out" && OPS.HkInsp && OPS.HkInsp.waitFor(x.s || {}));
  const inspNeed = x => !!(x && st.role === "HK" && fieldSimple() && inspOn() && !pastLock() && !OPS.HkInsp.doneFor(x.s || {}) && !inspWait(x) && OPS.HkInsp.itemsFor(inspCfg(), inspKind(x)).length);
  const inspPre = id => { const x = svcRows().find(y => y.id === id); return !!(x && x.type === "out" && inspNeed(x) && OPS.HkInsp.itemsFor(inspCfg(), "out", "pre").length); };
  // 누른 답은 이 기기에 둔다(화면이 꺼지거나 새로 고쳐도 이어짐). 서버에는 끝낼 때 1번 — 항목마다 저장하면 방 하나에 기록이 수십 줄 생긴다
  const inspKey = id => "insp:" + st.rdate + ":" + id;
  function inspDraft(id) { try { const d = JSON.parse(mem.get(inspKey(id), "") || "null"); return d && d.ans && d.v === inspCfg().v ? d : null; } catch (e) { return null; } }
  const inspKeep = D => mem.set("insp:" + D.date + ":" + (D.dk || D.id), JSON.stringify({ v: D.v, t0: D.t0, ans: D.ans }));
  function inspDrop(id) { try { localStorage.removeItem("opsFrameUi:" + inspKey(id)); const keep = ":" + OPS.ymd(Date.now()) + ":", keep2 = ":" + OPS.ymd(Date.now() - 864e5) + ":"; Object.keys(localStorage).forEach(k => { if (k.indexOf("opsFrameUi:insp:") === 0 && k.indexOf(keep) < 0 && k.indexOf(keep2) < 0) localStorage.removeItem(k); }); } catch (e) {} }
  const inspRowTxt = x => { if (!inspNeed(x) || (x.type === "out" && !(x.s || {}).cleaned)) return ""; const d = inspDraft(x.id), t = d ? OPS.HkInsp.rowTxt(inspCfg(), inspKind(x), d.ans) : ""; return t ? `<div class="fsln fsip"><span class="lnl">${esc(t)}</span></div>` : ""; };   // 청소를 마친 뒤(퇴실 = 청소 끝 뒤)에만: "인스펙 12/33 · 이어 하기"
  // 끝나지 않은 시설 업무 수: 화면이 받은 목록 + 방금 이 창에서 만든 업무(목록에 아직 안 들어왔을 수 있다)
  function inspFmOpen(D) {
    const ids = new Set(openFm(D.id).map(t => t.id)), c = inspCfg();
    Object.keys(D.ans).forEach(k => { const a = D.ans[k], x = c.items.find(y => y.id === k); if (!x || x.to !== "fm" || a.a !== "bad" || !a.ref) return; const t = st.tasks.find(y => y.id === a.ref); if (!t || Core.isOpen(t)) ids.add(a.ref); });
    return ids.size;
  }
  // [web] 2026-12-09 인스펙 PR ②: [발견] 줄의 등록 칸 = 물건(선택) · 📷 사진 1장(선택, 0049) · 보관 위치(기본 = 린넨실 분실물 카트). 사진 칸은 아직 등록하지 않은 첫 [발견] 줄에만(한 번에 하나)
  const inspLostPick = D => { const c = inspCfg(), x = OPS.HkInsp.itemsFor(c, D.kind, D.phase === "pre" ? "pre" : undefined).find(y => y.to === "lost" && (D.ans[y.id] || {}).a === "bad" && !D.ans[y.id].ref); return x ? x.id : ""; };
  function inspDraw() { const D = st.insp; if (!D) return; if (st.work) { workDraw(); return; } D.fmOpen = inspFmOpen(D); const lp = inspLostPick(D); D.lostUi = { id: lp, places: OPS.Desk.PLACES, def: FS_LOST_PLACE, photo: lp ? phPickHtml("ip", "↓ [등록]을 누르면 사진과 함께 기록합니다", "form") : "" }; const b = $("dlgBody"), sc = b.scrollTop, ae = document.activeElement, nk = ae && ae.dataset ? ae.dataset.inspnote : ""; b.innerHTML = OPS.HkInsp.dlg(inspCfg(), D, rhEn()); b.scrollTop = sc; if (nk) { const el = b.querySelector(`[data-inspnote="${CSS.escape(nk)}"]`); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } } if (st.ipPhoto) phPickShow("ip"); }
  // 인스펙 창 자료(그리지 않음) — 인스펙 창 · 청소 작업 화면(2026-12-12)이 함께 쓴다
  function inspMake(x, phase) {
    const c = inspCfg(), kind = inspKind(x), pre = phase === "pre";
    if (!OPS.HkInsp.itemsFor(c, kind, pre ? "pre" : undefined).length) return null;
    const d = inspDraft(x.id) || { v: c.v, t0: Date.now(), ans: {} };
    Object.keys(d.ans).forEach(k => { delete d.ans[k].busy; });
    return { id: x.id, date: st.rdate, title: rLabel(x.r), kind, phase: pre ? "pre" : "", v: c.v, t0: d.t0, ans: d.ans, open: "", fmOpen: 0, busy: false };
  }
  function inspOpen(id, phase) {
    const x = svcRows().find(y => y.id === id); if (!x || !inspOn()) return false;
    if (ownStop(id)) return true;   // [web] 2026-12-09 결정 146: 남의 방은 인스펙도 [이 방 내가 할게요] 먼저(청소 단계 단추와 같은 안내)
    const D = inspMake(x, phase); if (!D) return false;
    st.insp = D;
    st.openId = null; st.openRoomId = null; phClear("ip");
    inspDraw();
    if (!$("dlg").open) $("dlg").showModal();
    return true;
  }
  // [X] 시설 항목 → 그 자리에서 시설 수리 업무(= [문제 알리기]와 같은 저장 · 같은 중복 검사). 같은 방 · 같은 제목이 열려 있으면 새로 만들지 않고 묶는다
  async function inspFm(itemId) {
    const D = st.insp, c = inspCfg(), x = c.items.find(y => y.id === itemId), r = D && boardM().rooms[D.id], A = D && D.ans[itemId]; if (!D || !x || !r || !A) return;
    const title = r.no + " " + x.t.slice(0, 40);
    A.busy = true; delete A.err; inspDraw();
    try {
      const dup = st.tasks.find(t => Core.isOpen(t) && t.title === title && (t.roomId || "") === D.id && t.kind === "repair" && t.toDept === "FM");
      if (dup) { A.ref = dup.id; A.dup = true; }
      else { const made = await Core.createTask({ title, detail: "인스펙에서 알림" + (x.sub ? " — " + x.sub : ""), room: r.no, building: r.b, roomId: D.id, kind: "repair", toDept: "FM", category: x.cat || "기타", priority: "일반" }, actor()); A.ref = made && made.id; if (made) (st.inspMade || (st.inspMade = {}))[made.id] = made; }
    } catch (e) { A.err = 1; toast(e.message || String(e), "hot"); }
    delete A.busy; inspKeep(D); if (st.insp === D) inspDraw();
  }
  // 점검 중 [취소](또는 X → O): 방금 만든 시설 업무를 「취소」로 바꾸고 그 항목을 안 누른 상태로 되돌린다. 시설이 이미 시작했으면 취소하지 못한다(서버 규칙: 진행 중 → 취소 없음)
  async function inspUndo(itemId) {
    const D = st.insp, A = D && D.ans[itemId]; if (!A || !A.ref || A.dup || A.busy) return false;
    const t = st.tasks.find(y => y.id === A.ref) || (st.inspMade || {})[A.ref];
    A.busy = true; inspDraw();
    let ok = false;
    try {
      if (t && Core.isOpen(t)) {
        if (!Core.canMove(t, "취소", st.role)) toast("시설이 이미 시작했습니다 — 시설에 직접 알려 주세요", "hot");
        else { await Core.move(t, "취소", actor(), "인스펙 문제 취소"); ok = true; }
      } else ok = true;
    } catch (e) { toast(e.message || String(e), "hot"); }
    delete A.busy;
    if (ok) { delete D.ans[itemId]; toast("✓ 취소했습니다 — 시설 업무도 취소됐습니다", "ok"); }
    inspKeep(D); if (st.insp === D) inspDraw();
    return ok;
  }
  async function inspAns(itemId, a) {
    const D = st.insp, c = inspCfg(), x = c.items.find(y => y.id === itemId); if (!D || !x || D.busy) return;
    const allDone = () => OPS.HkInsp.progress(c, OPS.HkInsp.itemsFor(c, D.kind), D.ans).done, was = allDone();
    // 2026-12-14 청소 기록 화면(재실 · 퇴실 청소 단계): 인스펙 마지막 항목을 누르면 ② 수건 · 린넨으로 옮긴다
    const toLinen = () => { if (st.work && st.insp === D && !was && allDone() && st.lnCnt && OPS.HkLinen.countWhy(st.lnCnt)) workFlash(document.querySelector("#dlgBody .wkln")); };
    const cur = D.ans[itemId] || {}; if (cur.busy) return;
    const zoneDone = () => { const z = OPS.HkInsp.progress(c, OPS.HkInsp.itemsFor(c, D.kind, D.phase === "pre" ? "pre" : undefined), D.ans).zones.find(v => v.id === x.z); return !!z && z.n === z.total; };
    if (a === "ok") {
      if (cur.a === "bad" && cur.ref && x.to === "fm" && !cur.dup) { if (!(await inspUndo(itemId))) return; }   // X → O: 방금 만든 시설 업무부터 취소
      D.ans[itemId] = { a: "ok" };
      D.open = zoneDone() ? "" : x.z;
    } else {
      if (cur.a === "bad") return;
      D.ans[itemId] = { a: "bad" }; D.open = x.z;
      if (x.to === "fm") { await inspFm(itemId); if (st.insp === D && zoneDone()) { D.open = ""; inspDraw(); } toLinen(); return; }
    }
    inspKeep(D); inspDraw(); toLinen();
  }
  // 분실물 [등록]: 지금의 「👜 분실물 발견」과 같은 기록(객실 · 날짜 · 발견자 자동, 보관 위치 기본값)
  async function inspLost(itemId) {
    const D = st.insp, A = D && D.ans[itemId], r = D && boardM().rooms[D.id]; if (!A || A.a !== "bad" || A.ref || A.busy || !r) return;
    const place = OPS.Desk.PLACES.includes(A.place) ? A.place : FS_LOST_PLACE, ph = inspLostPick(D) === itemId ? st.ipPhoto : null;
    A.busy = true; inspDraw();
    try {
      const d = await OPS.Desk.addLost({ roomId: D.id, b: r.b, no: r.no, building: r.building || "", item: OPS.mask(String(A.note || "").trim()).slice(0, 80) || "분실물 발견(물건 확인 필요)", place }, actor()); A.ref = d.id; A.place = place; delete A.note;
      if (ph) { const pr = await phAttachW("l", d.id, ph, r.no + " 분실물"); phClear("ip"); A.ph = pr === true ? 1 : 0; }   // 사진을 못 올려도 분실물 기록은 남는다(다시 올리기는 화면 위 줄)
    }
    catch (e) { toast(e.message || String(e), "hot"); }
    delete A.busy; inspKeep(D); if (st.insp === D) inspDraw();
  }
  // 맨 아래 단추: 시작 전 확인 = 닫기만 · 재실 = 청소 완료 · 퇴실 = 입실 가능(시설 업무가 열려 있으면 인스펙만 저장 — 입실 가능은 부서장이)
  async function inspEnd() {
    const D = st.insp, c = inspCfg(), H = OPS.HkInsp; if (!D || D.busy) return;
    if (D.phase === "pre") { if (H.blockWhy(c, H.itemsFor(c, D.kind, "pre"), D.ans)) return; inspKeep(D); st.insp = null; $("dlg").close(); render(); toast("✓ 확인했습니다 — 청소를 마치면 [인스펙 ▶]을 누르세요", "ok"); return; }
    const items = H.itemsFor(c, D.kind); if (H.blockWhy(c, items, D.ans)) return;
    const i = H.build(c, D.kind, items, D.ans, D.t0), id = D.id; if (!i) return;
    const only = D.kind === "only";   // [web] 2026-12-09 PR ③ 청소 없이 인스펙만(「인스펙 안 된 방」): 오늘 청소 기록 문서에 insp 칸만 남긴다(완료 도장 없음)
    if (only && D.date !== st.rdate) { toast("날짜가 바뀌었습니다 — 창을 닫고 「인스펙 안 된 방」을 다시 열어 주세요", "hot"); return; }
    if (D.kind === "out" && !inspFinal()) {   // 결정 217: 룸메이드 = 체크만 저장 → 인스펙 대기(입실 가능은 최종 인스펙 뒤)
      D.busy = true; inspDraw();
      try {
        const doc = await OPS.Svc.inspM(D.date, id, st.svc[id] || null, actor(), i);
        if (D.date === st.rdate) st.svc[id] = Object.assign({ id: OPS.Svc.sid(D.date, id) }, doc);
        inspDrop(D.dk || id); phClear("ip"); st.insp = null; $("dlg").close(); render();
        toast(`✓ ${D.title} 체크 저장 · ${H.sumTxt(i)} → 인스펙 대기(부서장 · 하우스맨이 확인)`, "ok");
      } catch (e) { D.busy = false; inspDraw(); toast(e.message || String(e), "hot"); }
      return;
    }
    if (only || (D.kind === "out" && inspFmOpen(D))) {
      D.busy = true; inspDraw();
      try {
        const doc = await OPS.Svc.insp(D.date, id, st.svc[id] || null, actor(), i);
        if (D.date === st.rdate) st.svc[id] = Object.assign({ id: OPS.Svc.sid(D.date, id) }, doc);
        inspDrop(D.dk || id); phClear("ip"); st.insp = null;
        if (only && st.inspOv) { render(); inspOverDraw(); const ov = inspOver(), left = ov && ov.list ? ov.list.length : 0; toast(`✓ ${D.title} 인스펙 끝 · ${H.sumTxt(i)} · ${left ? `남은 인스펙 안 된 방 ${left}실` : "인스펙 안 된 방이 없습니다"}`, "ok"); return; }
        $("dlg").close(); render();
        toast(only ? `✓ ${D.title} 인스펙 끝 · ${H.sumTxt(i)}` : `✓ ${D.title} 인스펙 끝 · ${H.sumTxt(i)} — 입실 가능은 부서장이 확인합니다`, "ok");
      } catch (e) { D.busy = false; inspDraw(); toast(e.message || String(e), "hot"); }
      return;
    }
    (st.inspIn || (st.inspIn = {}))[id] = i; st.insp = null; $("dlg").close();
    svcAct("done", id);
  }
  // 객실 기록의 청소 줄 꼬리: "점검 · 문제 2건(시설 1 · 키핑 1) [보기]"
  // ---------- [web] 2026-12-12 청소 작업 화면(대표 지시 02:40:56 UTC "룸메이드가 자기 담당 객실 청소 시작을 누르면 체크리스트와, 수건 비치 현황을 기록 할 수 있게") ----------
  //   룸메이드 단순 화면: [▶ 시작](퇴실 · 재실 모두) → 이 화면이 바로 열림 = ① 인스펙 항목 ② 수건 · 린넨(걷은 것 · 넣은 것) + 맨 아래 단추.
  //   창을 닫아도 누른 답은 이 기기에 남아 줄 단추로 이어 한다(인스펙 = 기존 기기 저장, 린넨 = 이 화면 기억).
  //   대표 결정 204(12/12 06:18 UTC "204 청소 끝까지만 각각 완료 처리 할 수있게 분리"): 퇴실 방은 단계마다 따로 완료 —
  //     ① [✔ 청소 완료] = 청소 끝만(수건 · 린넨을 다 세야 켜짐) → 같은 창에서 ② [✔ 인스펙 완료] = 인스펙만(항목을 다 눌러야 켜짐) → 줄에서 ③ [✔ 입실 가능].
  //     재실 방은 입실 가능 단계가 없어 [✔ 청소 완료] 1번 = 완료 + 린넨 + 인스펙(지금 재실 인스펙 창과 같은 규칙).
  //   결정 205 = 가: 기준표(인스펙 항목 · 린넨 기준표)가 아직 없으면 그 칸 대신 안내 한 줄, 완료는 막지 않는다.
  //   서버 · DB 변경 없음: 저장은 지금과 같은 청소 끝 · 완료 · 인스펙 도장(0020 · 0053 · 0059 검사 그대로).
  //   인스펙 항목 · 린넨 기준표가 둘 다 없으면 작업 화면을 쓰지 않는다(기록할 것이 없음 — 지금 화면 그대로: 시작 · 끝 · 완료)
  const workOn = () => st.role === "HK" && fieldSimple() && !pastLock() && (inspOn() || !!(OPS.HkLinen && st.lnCfg && lnHasSets()));
  function workOpen(id) {
    const x = svcRows().find(y => y.id === id); if (!x || !workOn()) return false;
    if (ownStop(id)) return true;
    const s = x.s || {}; if (!s.start || s.done) return false;   // 시작한 방 · 아직 안 끝난 방만
    const out = x.type === "out", insp = inspNeed(x) ? inspMake(x) : null;
    if (out && s.cleaned && !insp) return false;   // 청소 끝 · 인스펙도 끝(또는 인스펙 없음) → 줄의 [✔ 입실 가능]
    const act = out ? "cleaned" : "done", phase = out && s.cleaned ? "insp" : "clean";
    const keep = (st.workLn || {})[id];
    st.work = { id, act, title: rLabel(x.r), type: x.type, phase, busy: false };
    st.lnCnt = phase === "insp" ? null : keep && keep.id === id ? keep : lnMake(x, act);
    st.insp = insp;
    st.openId = null; st.openRoomId = null; phClear("ip");
    workDraw();
    if (!$("dlg").open) $("dlg").showModal();
    return true;
  }
  // 맨 아래 단추를 막는 이유(없으면 ""): 퇴실 청소 단계 = 수건만, 인스펙 단계 = 인스펙만, 재실 = 둘 다
  function workWhy() {
    const W = st.work; if (!W) return "";
    const c = inspCfg(), D = st.insp, out = W.type === "out";
    const iw = D ? OPS.HkInsp.blockWhy(c, OPS.HkInsp.itemsFor(c, D.kind), D.ans) : "", lw = st.lnCnt ? OPS.HkLinen.countWhy(st.lnCnt) : "";
    if (out) return W.phase === "insp" ? iw : lw;
    return iw || lw;
  }
  // [web] 2026-12-14 대표 지적 "인스펙 이후 청소완료가 아예 안 눌림": 꺼진 [청소 완료]를 누르면 아무 반응이 없었고, 누를 줄(수건)이 화면 밖이었다
  //   → 빠진 첫 곳(안 누른 인스펙 항목 · 할 일이 남은 문제 항목 · 안 누른 린넨 줄 · [회수와 같음])으로 옮기고 노랗게 잠깐 표시
  function workFlash(el) { if (!el) return; el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.remove("wkflash"); void el.offsetWidth; el.classList.add("wkflash"); setTimeout(() => el.classList.remove("wkflash"), 1600); }
  function workGo() {
    const W = st.work; if (!W || W.busy || !workWhy()) return;
    const c = inspCfg(), D = st.insp, out = W.type === "out", H = OPS.HkInsp;
    const iw = D && (!out || W.phase === "insp") ? H.blockWhy(c, H.itemsFor(c, D.kind), D.ans) : "";
    if (iw) {
      const P = H.progress(c, H.itemsFor(c, D.kind), D.ans);
      if (!P.done && P.next) { D.open = P.next; workDraw(); workFlash([...document.querySelectorAll("#dlgBody .ipz.open .ipr")].find(r => !r.classList.contains("ok") && !r.classList.contains("bad"))); return; }
      const bad = H.itemsFor(c, D.kind).find(x => D.ans[x.id] && D.ans[x.id].a === "bad" && !D.ans[x.id].ref && x.to !== "hk" && !(x.to === "note" && D.ans[x.id].note));
      if (bad) { D.open = bad.z; workDraw(); workFlash(document.querySelector(`#dlgBody [data-iprow="${CSS.escape(bad.id)}"]`)); }
      return;
    }
    workFlash(document.querySelector("#dlgBody .wkln .lncr.need") || document.querySelector("#dlgBody .wkln [data-lncsame=\"1\"]") || document.querySelector("#dlgBody .wkln"));
  }
  function workDraw() {
    const W = st.work; if (!W) return;
    const b = $("dlgBody"), sc = b.scrollTop, ae = document.activeElement, nk = ae && ae.dataset ? ae.dataset.inspnote : "";
    const D = st.insp, c = OPS.HkInsp ? inspCfg() : null, out = W.type === "out", ip = out && W.phase === "insp";
    if (D) { D.fmOpen = inspFmOpen(D); const lp = inspLostPick(D); D.lostUi = { id: lp, places: OPS.Desk.PLACES, def: FS_LOST_PLACE, photo: lp ? phPickHtml("ip", "↓ [등록]을 누르면 사진과 함께 기록합니다", "form") : "" }; }
    const P = D ? OPS.HkInsp.progress(c, OPS.HkInsp.itemsFor(c, D.kind), D.ans) : null;
    const why = workWhy(), whyZ = D && why && P && !P.done && (!out || ip) ? P.zones.find(v => v.n < v.total) : null;   // 인스펙이 남았으면 그 구역 이름도(인스펙 창과 같게)
    const fin = inspFinal(), end = W.busy ? "저장 중…" : ip ? (fin ? inspReadyLbl(W.id) : "✔ 체크 끝 · 인스펙 대기") : "✔ 청소 완료";
    const none = t => `<p class="lnwarn" role="status">${t}</p>`;
    const lead = ip ? (fin ? `청소 끝을 저장했습니다. 이제 ① 인스펙을 모두 누르고 [${inspReadyLbl(W.id)}]${openFm(W.id).length ? " → 시설 업무가 끝나면 부서장이 입실 가능" : " 1번이면 끝."}` : "청소 끝을 저장했습니다. 이제 ① 인스펙 항목을 모두 체크하고 [✔ 체크 끝 · 인스펙 대기] → 부서장 · 하우스맨이 확인합니다.")
      : out ? (fin ? `② 수건 · 린넨을 세고 [✔ 청소 완료] → ① 인스펙을 마치고 [${inspReadyLbl(W.id)}]. 창을 닫아도 누른 것은 남습니다.` : "② 수건 · 린넨을 세고 [✔ 청소 완료] → ① 인스펙 체크 → [✔ 체크 끝 · 인스펙 대기]. 창을 닫아도 누른 것은 남습니다.")
      : "① 인스펙 → ② 수건 · 린넨 → [✔ 청소 완료]. 창을 닫아도 누른 것은 남습니다.";
    const lw0 = st.lnCnt ? OPS.HkLinen.countWhy(st.lnCnt) : "";
    const lnSec = ip ? `<p class="okline">✓ 청소 끝 · 수건 · 린넨 기록함</p>` : st.lnCnt ? OPS.HkLinen.countDlg(st.lnCnt, true) : none("이 방은 린넨 기본 수량이 없어 세지 않습니다. 키핑 부서장이 「재고」 화면 린넨 기준표에서 넣습니다.");
    b.innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>청소 기록 <span class="ipc" data-noi18n>${esc(W.title)}</span></h3>
      <p class="sub">${lead}</p>
      <section class="wksec wkin${P && P.done ? " fin" : ""}"><h4>① 인스펙${P ? ` <span class="ipc" data-noi18n>${P.n} / ${P.total}</span>` : ""}</h4>${D ? OPS.HkInsp.dlg(c, D, rhEn(), true) : none("인스펙 항목이 아직 없습니다. 키핑 부서장이 「재고」 화면에서 넣으면 여기에 나옵니다.")}</section>
      <section class="wksec wkln${ip || (st.lnCnt && !lw0) ? " fin" : ""}"><h4>② 수건 · 린넨${!ip && st.lnCnt ? ` <span class="ipc">${lw0 ? "세는 중" : "✔ 다 셈"}</span>` : ""}</h4>${lnSec}</section>
      ${D && D.fmOpen && out ? `<p class="sub hint">끝나지 않은 시설 업무 <b data-noi18n>${D.fmOpen}</b>건 — 입실 가능은 부서장이 확인합니다.</p>` : ""}
      ${out && !ip && OPS.HkLinen ? `<p class="sub wkdirty">${OPS.HkLinen.dirtyBtn(W.id, !!(st.dirtyPick || {})[W.id])} <span>아주 더러운 방(더티룸)일 때만 · 청소 정산에 배달 1이 더해집니다</span></p>` : ""}
      <div class="acts dacts wkacts"><button type="button" class="btn main wkend" data-workend="1"${why || W.busy ? " disabled" : ""}>${end}</button></div>
      <p class="sub hint wkwhy" role="status">${why ? esc(why) + (whyZ ? ` — <span data-noi18n>${esc(whyZ.name)}</span>` : "") : "모두 기록했습니다."}</p>`;
    b.scrollTop = sc;
    if (nk) { const el = b.querySelector(`[data-inspnote="${CSS.escape(nk)}"]`); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
    if (st.ipPhoto) phPickShow("ip");
  }
  // 글을 적는 동안(다시 그리지 않고) 맨 아래 단추 · 안내만 고친다
  function workFoot() { const w = document.querySelector("#dlgBody .wkwhy"), bt = document.querySelector("#dlgBody .wkend"), why = workWhy(); if (bt) bt.disabled = !!why || !!(st.work && st.work.busy); if (w) w.textContent = why || "모두 기록했습니다."; }
  // 창을 닫을 때(× · 바깥): 린넨 센 값은 이 화면 기억에 둔다(인스펙 답은 누를 때마다 이미 기기에 저장됨)
  function workKeep() { const W = st.work; if (!W) return; if (st.lnCnt && st.lnCnt.id === W.id) (st.workLn || (st.workLn = {}))[W.id] = st.lnCnt; if (st.insp) inspKeep(st.insp); st.work = null; }
  async function workEnd() {
    const W = st.work; if (!W || W.busy || workWhy()) return;
    const id = W.id, x = svcRows().find(y => y.id === id); if (!x) return;
    const c = inspCfg(), H = OPS.HkInsp, D = st.insp, out = W.type === "out";
    // 퇴실 · 청소 단계: 청소 끝만(린넨 센 값과 함께). 인스펙 답은 기기에 남겨 같은 창의 인스펙 단계로 이어 간다
    if (out && W.phase === "clean") {
      if (st.lnCnt) (st.lnIn || (st.lnIn = {}))[id] = OPS.HkLinen.countVal(st.lnCnt);
      if (D) inspKeep(D);
      if (st.workLn) delete st.workLn[id];
      st.work = null; st.lnCnt = null; st.insp = null; $("dlg").close();
      await svcAct("cleaned", id);
      if (!(st.svc[id] || {}).cleaned) return;   // 저장 실패(안내는 svcAct가 띄움)
      if (inspNeed(svcRows().find(y => y.id === id))) workOpen(id);   // 같은 창에서 인스펙 단계로
      return;
    }
    const i = D ? H.build(c, D.kind, H.itemsFor(c, D.kind), D.ans, D.t0) : null; if (D && !i) return;
    // 퇴실 · 인스펙 단계: 인스펙만 저장(입실 가능은 줄의 [✔ 입실 가능] — 결정 204)
    if (out) {
      if (!i) return;
      W.busy = true; workDraw();
      if (!inspFinal()) {   // 결정 217: 룸메이드 = 체크만 저장 → 인스펙 대기
        try {
          const doc = await OPS.Svc.inspM(st.rdate, id, st.svc[id] || null, actor(), i);
          st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, doc); inspDrop(id); phClear("ip");
          st.work = null; st.insp = null; $("dlg").close(); render();
          toast(`✓ ${W.title} 체크 저장 · ${H.sumTxt(i)} → 인스펙 대기(부서장 · 하우스맨이 확인)`, "ok");
        } catch (e) { W.busy = false; workDraw(); toast(e.message || String(e), "hot"); }
        return;
      }
      try {
        const doc = await OPS.Svc.insp(st.rdate, id, st.svc[id] || null, actor(), i);
        st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, doc); inspDrop(id); phClear("ip");
        st.work = null; st.insp = null; $("dlg").close(); render();
      } catch (e) { W.busy = false; workDraw(); toast(e.message || String(e), "hot"); return; }
      await inspReady(id, W.title, i);   // 결정 223: 입실 가능도 함께(시설 업무가 남으면 빼고)
      return;
    }
    // 재실: [✔ 청소 완료] 1번 = 완료 + 린넨 + 인스펙
    if (st.lnCnt) (st.lnIn || (st.lnIn = {}))[id] = OPS.HkLinen.countVal(st.lnCnt);
    if (st.workLn) delete st.workLn[id];
    st.work = null; st.lnCnt = null; st.insp = null; $("dlg").close();
    if (i) (st.inspIn || (st.inspIn = {}))[id] = i;
    await svcAct("done", id);
    if (i && st.svc[id] && st.svc[id].done) inspDrop(id);
  }
  const inspHist = (rid, doc, bare) => { const i = OPS.HkInsp && OPS.HkInsp.ofStamp(doc); return i ? ` <span class="w rhip" style="display:inline">· ${bare ? "" : "인스펙 "}${esc(OPS.HkInsp.sumTxt(i))}</span>${i.bad.length ? ` <button type="button" class="lnk" data-inspview="${esc(rid)}|${esc(doc.date)}">보기</button>` : ""}` : ""; };
  function inspDoc(rid, date) { const c = rhC.get(rid), L = [(st.svc || {})[rid], (st.svcPrev || {})[rid]].concat((c && c.list) || []); return L.find(x => x && x.date === date && x.insp) || null; }
  // 문제 취소를 누를 수 있는 사람(144 · 결정 35 범위): 점검한 본인 · 키핑 부서장 · OWNER
  const inspCanUndo = i => (OPS.Auth ? !!(OPS.Auth.owner || OPS.headOf("HK") || (st.me && i.uid && i.uid === st.me.id)) : (st.role === "HK" || OPS.isMgr(st.role)));
  function inspView(rid, date) {
    const doc = inspDoc(rid, date), i = doc && OPS.HkInsp.ofStamp(doc), r = boardM().rooms[rid]; if (!i || !r) return;
    st.inspV = { rid, date };
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>인스펙 결과</h3><p class="fsttl"><b data-noi18n>${esc(rLabel(r))} · ${esc(date.slice(5).replace("-", "/"))}</b></p>${OPS.HkInsp.resultHtml(inspCfg(), i, inspCanUndo(i), nameOf(i.uid, i.by) || i.by || "")}
      <div class="acts dacts"><button type="button" class="btn" data-rh="${esc(rid)}">객실 기록으로</button></div>`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  // 끝낸 점검의 문제 하나 취소: 결과에 "취소(누가 · 언제)"를 붙이고(지우지 않음) 묶인 시설 업무도 「취소」로. 다른 사람이 먼저 알린 업무(d)에 묶인 문제는 업무를 건드리지 않는다
  async function inspCancel(itemId, el) {
    const V = st.inspV, doc = V && inspDoc(V.rid, V.date), i = doc && OPS.HkInsp.ofStamp(doc); if (!i || !inspCanUndo(i)) return;
    const b = i.bad.find(y => y.i === itemId && !y.x); if (!b) return;
    if (el) el.disabled = true;
    try {
      let tail = "";
      if (b.to === "fm" && b.ref && !b.d) {
        const t = st.tasks.find(y => y.id === b.ref);
        if (t && Core.isOpen(t)) { if (Core.canMove(t, "취소", st.role)) { await Core.move(t, "취소", actor(), "인스펙 문제 취소"); tail = " — 시설 업무도 취소됐습니다"; } else tail = " — 시설이 이미 시작한 업무는 그대로입니다. 시설에 직접 알려 주세요"; }
      }
      const ni = OPS.HkInsp.cancelBad(i, itemId, actor());
      const nd = await OPS.Svc.insp(V.date, V.rid, doc, actor(), ni, "인스펙 문제 취소");
      const full = Object.assign({ id: OPS.Svc.sid(V.date, V.rid) }, nd);
      if (V.date === st.rdate) st.svc[V.rid] = full; else if (st.svcPrev && st.svcPrev[V.rid] && st.svcPrev[V.rid].date === V.date) st.svcPrev[V.rid] = full;
      const c = rhC.get(V.rid); if (c && c.list) c.list = c.list.map(x => (x && x.date === V.date ? full : x));
      inspView(V.rid, V.date); render(); toast("✓ 문제를 취소했습니다" + tail, "ok");
    } catch (e) { if (el && el.isConnected) el.disabled = false; toast(e.message || String(e), "hot"); }
  }
  // 재고 화면의 「인스펙 항목」 카드(린넨 기준표 아래) — 고치는 사람 = 린넨 기준표와 같다(OWNER · 키핑 부서장)
  // [web] 2026-12-09 인스펙 PR ③ — 부서장이 먼저 보는 것(설계 docs/객실점검-인스펙션-설계메모.md 3-6 · 3-7)
  //   「오늘 인스펙」 한 줄(끝 n실 · 문제 n건) · 너무 빠른 인스펙 · 「인스펙 안 된 방 n실」(결정 142: 7일 · 키핑 부서장 · 책임 매니저 · OWNER) · 청소 없이 인스펙만 · CSV
  //   DB 변경 없음: 최근 N일 청소 기록(roomSvc)을 날짜별로 한 번씩 읽어 화면에서 계산하고 10분 동안 다시 읽지 않는다(4-4)
  const inspBoss = () => { if (fieldSimple()) return false; const A = OPS.Auth; return A ? !!(A.owner || ((A.head || A.lead) && A.dept === "HK")) : (OPS.isMgr(st.role) || st.role === "HK"); };
  const INSP_WK_MS = 6e5;
  function inspWkLoad() {
    const c = inspCfg(), today = OPS.ymd(Date.now()), W = st.inspWk;
    const e = st.inspWk = { at: Date.now(), today, days: c.days, docs: W && W.today === today && W.days === c.days ? W.docs : null, busy: true, err: "" };
    Promise.all(OPS.HkInsp.daysBack(today, c.days).filter(d => d !== today).map(d => loadDayStrict(COL.roomSvc, d, `${d} 청소 기록`)))
      .then(L => { e.docs = [].concat(...L); e.busy = false; }, er => { e.err = (er && er.message) || String(er); e.busy = false; })
      .then(() => { if (st.inspWk === e) { if (st.tab === "svc") soon(); if (st.inspOv && !st.insp && $("dlg").open) inspOverDraw(); } });
  }
  // null = 알리지 않음(꺼짐 · 오늘이 아님 · 켠 지 N일 전) · { busy } 읽는 중 · { err } 못 읽음 · { list } 인스펙 안 된 방(판매하는 방 · 판매 중지 방은 표시만)
  function inspOver() {
    const H = OPS.HkInsp, c = inspCfg(), today = OPS.ymd(Date.now());
    if (!inspOn() || st.rdate !== today || H.overdue(c, [], [], today) === null) return null;
    const W0 = st.inspWk;
    if (!W0 || W0.today !== today || W0.days !== c.days || (!W0.busy && Date.now() - W0.at > INSP_WK_MS)) inspWkLoad();
    const W = st.inspWk; if (!W.docs) return W.err ? { err: W.err } : { busy: true };
    const M = boardM(), rooms = Object.keys(M.rooms).filter(id => !nsOf(id)).map(id => ({ id }));
    const L = H.overdue(c, rooms, W.docs.filter(d => d && d.date !== today).concat(Object.values(st.svc || {})), today) || [];
    return { err: W.err || "", list: L.map(x => ({ id: x.id, r: M.rooms[x.id], ooo: !!oooOf(x.id) })).sort((a, b) => (a.r.b === b.r.b ? 0 : a.r.b < b.r.b ? -1 : 1) || String(a.r.no).localeCompare(String(b.r.no), "ko", { numeric: true })) };
  }
  const inspKindName = k => (k === "out" ? "퇴실 청소" : k === "stay" ? "재실 청소" : "인스펙만");
  const inspSec = i => { const t = OPS.HkInsp.took(i); return t == null ? "" : t < 60000 ? Math.max(1, Math.round(t / 1000)) + "초" : Math.round(t / 60000) + "분"; };
  // [web] 2026-12-12 결정 217 · ②(b): 「인스펙 대기」 — 룸메이드가 청소하며 체크한 퇴실 방. 키핑 부서장 · 하우스맨(+ 책임자 · OWNER)이 체크 목록을 보고 [✔ 인스펙 완료]
  function inspWaitCard() {
    if (!OPS.HkInsp || !inspOn() || !inspFinal() || pastLock() || !(st.role === "HK" || OPS.isMgr(st.role))) return "";
    const M = boardM(), H = OPS.HkInsp;
    const L = svcRows().filter(x => (!multiB() || !st.svcB || x.r.b === st.svcB || st.role !== "HK") && inspWait(x)).map(x => ({ x, m: H.waitFor(x.s) }))
      .sort((a, b) => (H.count(b.m).bad - H.count(a.m).bad) || (a.m.at - b.m.at));
    if (!L.length) return "";
    return `<section class="card ipwait" id="inspWait"><h2>인스펙 대기 <b data-noi18n>${L.length}</b>실</h2>
      <p class="sub hint">룸메이드가 청소하며 체크한 퇴실 방입니다. 줄을 눌러 체크 목록을 보고 [✔ 인스펙 완료 · 입실 가능] 1번(끝나지 않은 시설 업무가 있으면 입실 가능은 따로).</p>
      ${L.map(({ x, m }) => `<div class="srow"><div class="sh"><b class="sn" data-noi18n>${esc(rLabel(x.r))}</b><span>${esc(H.sumTxt(m))}</span>${H.fast(m) ? `<span class="chip wait">너무 빠름</span>` : ""}</div>
        <div class="sa"><span class="w"><span data-noi18n>${esc(whoLine(m, { short: true }))}</span></span><button type="button" class="btn sm main" data-inspfin="${esc(x.id)}">체크 보기 · 인스펙 ▶</button></div></div>`).join("")}</section>`;
  }
  // [web] 2026-12-15 대표 결정 223 = 가: 퇴실 방 [인스펙 완료](키핑 부서장 · 하우스맨 · 책임자 · OWNER)를 누르면 [입실 가능]도 함께(누름 1번 줄임).
  //   끝나지 않은 시설 업무가 있으면 입실 가능은 하지 않는다(지금처럼 부서장이 사유와 함께 따로 — 3단계-5). 입실 가능 저장은 지금 [✔ 입실 가능]과 같은 길(svcAct "done")
  async function inspReady(id, title, i) {
    if (openFm(id).length) { toast(`✓ ${title} 인스펙 완료 · ${OPS.HkInsp.sumTxt(i)} → 시설 업무가 남아 입실 가능은 부서장이 확인합니다`, "ok"); return; }
    await svcAct("done", id);
    const ok = !!(st.svc[id] || {}).done;
    toast(ok ? `✓ ${title} 인스펙 완료 · 입실 가능 · ${OPS.HkInsp.sumTxt(i)}` : `✓ ${title} 인스펙 완료 · ${OPS.HkInsp.sumTxt(i)} → 입실 가능은 저장하지 못했습니다 — 줄의 [✔ 입실 가능]을 눌러 주세요`, ok ? "ok" : "hot");
  }
  const inspReadyLbl = id => openFm(id).length ? "✔ 인스펙 완료" : "✔ 인스펙 완료 · 입실 가능";
  function inspFinOpen(id) {
    const x = svcRows().find(y => y.id === id), m = x && OPS.HkInsp.waitFor(x.s || {}); if (!x || !m) { toast("인스펙 대기 방이 아닙니다(이미 끝났거나 다시 청소 중)", "hot"); render(); return; }
    st.inspFin = { id, date: st.rdate, busy: false };
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>인스펙 — 룸메이드 체크</h3><p class="fsttl"><b data-noi18n>${esc(rLabel(x.r))} · ${esc(st.rdate.slice(5).replace("-", "/"))}</b></p>
      ${OPS.HkInsp.resultHtml(inspCfg(), m, false, nameOf(m.uid, m.by))}
      <p class="sub hint">방을 확인한 뒤 [${inspReadyLbl(id)}]를 누르면 체크 목록이 그대로 인스펙 결과가 되고${openFm(id).length ? "" : " 입실 가능이 함께 저장되며"}, 누른 사람이 기록됩니다.${openFm(id).length ? " 끝나지 않은 시설 업무가 있어 입실 가능은 따로 확인합니다." : ""} 다시 청소가 필요하면 담당에게 알려 주세요.</p>
      <div class="acts dacts"><button type="button" class="btn main" data-inspfinok="1">${inspReadyLbl(id)}</button><button type="button" class="btn" data-rh="${esc(id)}">객실 기록으로</button></div>`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  async function inspFinSave(el) {
    const F = st.inspFin; if (!F || F.busy) return;
    const x = svcRows().find(y => y.id === F.id), m = x && OPS.HkInsp.waitFor(x.s || {}); if (!x || !m || F.date !== st.rdate) { toast("인스펙 대기 방이 아닙니다 — 창을 닫고 다시 열어 주세요", "hot"); return; }
    F.busy = true; if (el) el.disabled = true;
    try {
      const i = { v: m.v, kind: m.kind, t0: m.t0, n: m.n, ok: m.ok, bad: m.bad };
      const doc = await OPS.Svc.insp(st.rdate, F.id, st.svc[F.id] || null, actor(), i, "인스펙 완료(룸메이드 체크 확인)");
      st.svc[F.id] = Object.assign({ id: OPS.Svc.sid(st.rdate, F.id) }, doc); st.inspFin = null; $("dlg").close(); render();
    } catch (e) { F.busy = false; if (el) el.disabled = false; toast(e.message || String(e), "hot"); return; }
    await inspReady(F.id, rLabel(x.r), m);
  }
  function inspBossCard() {
    if (!OPS.HkInsp || !inspBoss() || !inspOn()) return "";
    const H = OPS.HkInsp, M = boardM(), c = inspCfg(), today = OPS.ymd(Date.now()), isT = st.rdate === today;
    const L = Object.keys(st.svc || {}).map(id => ({ id, r: M.rooms[id], i: H.ofStamp(st.svc[id]) })).filter(x => x.r && x.i);
    const tot = { bad: 0, fm: 0, hk: 0, lost: 0, note: 0 }; L.forEach(x => { const n = H.count(x.i); Object.keys(tot).forEach(k => { tot[k] += n[k]; }); });
    const fastN = L.filter(x => H.fast(x.i)).length, open = !!st.ipbOpen && L.length > 0;
    L.sort((a, b) => (H.fast(b.i) - H.fast(a.i)) || (H.count(b.i).bad - H.count(a.i).bad) || (b.i.at - a.i.at));
    const parts = [["fm", "시설"], ["hk", "키핑"], ["lost", "분실물"], ["note", "글"]].filter(v => tot[v[0]]).map(v => `${v[1]} ${tot[v[0]]}`).join(" · ");
    const sum = L.length ? `끝 ${L.length}실 · ${tot.bad ? `문제 ${tot.bad}건(${parts})` : "문제 없음"}` : "아직 끝난 인스펙이 없습니다.";
    const rows = open ? L.map(x => `<div class="srow"><div class="sh"><b class="sn" data-noi18n>${esc(rLabel(x.r))}</b><span>${inspKindName(x.i.kind)}</span>${H.fast(x.i) ? `<span class="chip wait">너무 빠름</span>` : ""}</div>
        <div class="sa"><span class="w">${esc(H.sumTxt(x.i))} · <span data-noi18n>${esc(whoLine(x.i, { short: true }))}</span>${inspSec(x.i) ? " · " + inspSec(x.i) : ""}</span><button type="button" class="btn sm" data-inspview="${esc(x.id)}|${esc(st.rdate)}">보기</button></div></div>`).join("") : "";
    let ovH = "";
    if (isT) {
      const ov = inspOver();
      if (!ov) { const left = c.since ? c.days - Math.round((new Date(today + "T00:00:00") - new Date(c.since + "T00:00:00")) / 864e5) : 0; ovH = left > 0 ? `<p class="sub hint">「인스펙 안 된 방」은 인스펙을 켠 지 ${c.days}일 뒤부터 알립니다(${left}일 남음).</p>` : ""; }
      else if (ov.busy) ovH = `<p class="sub hint" role="status">인스펙 안 된 방 확인 중…</p>`;
      else if (!ov.list) ovH = `<p class="lnwarn" role="status">인스펙 안 된 방을 확인하지 못했습니다. <button type="button" class="btn sm" data-ipbre="1">다시 확인</button></p>`;
      else ovH = (ov.list.length ? `<button type="button" class="needbtn" data-ipbover="1">인스펙 안 된 방 ${ov.list.length}실 보기</button><p class="sub hint" style="margin:4px 0 0">최근 ${c.days}일 동안 인스펙 기록이 없는 방입니다.</p>` : `<p class="okline">최근 ${c.days}일 안에 모든 방을 인스펙했습니다.</p>`)
        + (ov.err ? `<p class="sub hint">방금 다시 확인하지 못해 조금 전 값입니다. <button type="button" class="lnk" data-ipbre="1">다시 확인</button></p>` : "");
    }
    return `<section class="card ipbc" id="inspBoss"><div class="rbar"><h2 style="margin:0">${isT ? "오늘 인스펙" : `<span data-noi18n>${esc(st.rdate.slice(5).replace("-", "/"))}</span> 인스펙`} <span class="c" data-noi18n>${L.length}</span></h2>${L.length ? `<button type="button" class="btn sm" data-ipbopen="1" aria-expanded="${open}">${open ? "접기" : "방별로 보기"}</button>` : ""}</div>
      <p class="sub ipbs" style="margin:4px 0 0">${sum}</p>
      ${fastN ? `<p class="lnwarn" role="status">너무 빠른 인스펙 ${fastN}실 — 항목을 읽지 않고 누른 것일 수 있습니다. [방별로 보기]에서 확인하세요.</p>` : ""}
      ${ovH}${open ? `<div class="ipbl">${rows}</div>` : ""}</section>`;
  }
  // 「인스펙 안 된 방」 목록 창: 방마다 [인스펙 ▶] = 청소 없이 인스펙만. 끝내면 이 목록으로 돌아온다
  function inspOverDraw() {
    const ov = inspOver(), c = inspCfg(), M = boardM(), V = st.inspOv || (st.inspOv = { b: "" });
    let L = (ov && ov.list) || [];
    const bs = multiB() ? M.buildings.filter(b => L.some(x => x.r.b === b.id)) : [];
    if (bs.length > 1) { if (!bs.some(b => b.id === V.b)) V.b = (bs.find(b => b.id === asgMyB()) || bs.find(b => b.id === st.svcB) || bs[0]).id; } else V.b = "";
    const all = L.length; if (V.b) L = L.filter(x => x.r.b === V.b);
    const stOf = id => { const s = roomState(id, st.rdate); return s ? s.stay || "" : dayDoc(st.rdate) ? "공실" : ""; };   // 오늘 예약 · 청소가 없는 방 = 공실
    const body = !ov ? `<p class="sub">지금은 알릴 방이 없습니다.</p>` : ov.busy ? `<p class="sub" role="status">확인 중…</p>` : !ov.list ? `<p class="lnwarn" role="status">확인하지 못했습니다. <button type="button" class="btn sm" data-ipbre="1">다시 확인</button></p>`
      : !all ? `<p class="okline">최근 ${c.days}일 안에 모든 방을 인스펙했습니다.</p>`
      : `${bs.length > 1 ? `<div class="seg2" role="group" aria-label="동">${bs.map(b => `<button type="button" data-ipob="${esc(b.id)}" aria-pressed="${b.id === V.b}"><span data-noi18n>${esc(b.name)}</span> <b data-noi18n>${ov.list.filter(x => x.r.b === b.id).length}</b></button>`).join("")}</div>` : ""}
        <div class="ipol">${L.map(x => { const s = stOf(x.id); return `<div class="srow"><div class="sh"><b class="sn" data-noi18n>${esc(rLabel(x.r))}</b>${s ? `<span class="chip">${esc(s)}</span>` : ""}${x.ooo ? `<span class="chip off">판매 중지</span>` : ""}</div><div class="sa"><span class="w">${inspDraft(x.id + "~only") ? "누르던 답이 있습니다 · 이어 하기" : ""}</span><button type="button" class="btn sm main" data-insponly="${esc(x.id)}">인스펙 ▶</button></div></div>`; }).join("")}</div>`;
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>인스펙 안 된 방 <span class="ipc" data-noi18n>${all}</span></h3>
      <p class="sub">최근 ${c.days}일 동안 인스펙 기록이 없는 방입니다. 청소가 없는 방은 [인스펙 ▶]으로 인스펙만 합니다. 손님이 있는 방(재실)은 청소 때 함께 합니다.</p>${body}`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  function inspOpenOnly(id) {
    const r = boardM().rooms[id], c = inspCfg(), today = OPS.ymd(Date.now());
    if (!r || !inspOn() || !inspBoss() || st.rdate !== today || !OPS.HkInsp.itemsFor(c, "only").length) return false;
    const dk = id + "~only", d = inspDraft(dk) || { v: c.v, t0: Date.now(), ans: {} };
    Object.keys(d.ans).forEach(k => { delete d.ans[k].busy; });
    st.insp = { id, dk, date: today, title: rLabel(r), kind: "only", phase: "", v: c.v, t0: d.t0, ans: d.ans, open: "", fmOpen: 0, busy: false };
    st.openId = null; st.openRoomId = null; phClear("ip");
    inspDraw();
    if (!$("dlg").open) $("dlg").showModal();
    return true;
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t || !OPS.HkInsp) return;
    if (t.closest("[data-ipbopen]")) { st.ipbOpen = !st.ipbOpen; render(); return; }
    if (t.closest("[data-ipbre]")) { if (inspBoss()) { inspWkLoad(); render(); if (st.inspOv && $("dlg").open) inspOverDraw(); } return; }
    if (t.closest("[data-ipbover]")) { if (inspBoss()) { st.openId = null; st.openRoomId = null; st.inspOv = { b: "" }; inspOverDraw(); } return; }
    const ob = t.closest("[data-ipob]"); if (ob && st.inspOv) { st.inspOv.b = ob.dataset.ipob; inspOverDraw(); return; }
    const on = t.closest("[data-insponly]"); if (on && st.inspOv) { inspOpenOnly(on.dataset.insponly); return; }
  });
  // [web] 2026-12-12 대표 결정 216 = 가(원문 "가", Ops 해석): 인스펙 항목은 고정 — 고치는 사람 = SYSTEM OWNER만. 키핑 부서장은 보기만(린넨 기준표는 그대로 부서장이 고침).
  //   서버(0031 linenCfg)는 아직 부서장 저장도 받는다 — 서버까지 막는 것은 새 DB 규칙(대표 승인 뒤)
  const inspCan = () => (OPS.Auth ? !!OPS.Auth.owner : lnCan());   // 로그인 없는 시험 모드는 예전과 같게(lnCan)
  const inspCard = () => (OPS.HkInsp ? OPS.HkInsp.cfgCard(st.inspCfg, st.inspEd, inspCan()) : "");
  const inspEdBase = () => OPS.HkInsp.norm(st.inspEd || st.inspCfg);
  async function inspSave(extra, okMsg) {
    if (!inspCan()) return;
    const H = OPS.HkInsp, doc = H.forSave(st.inspEd || st.inspCfg, st.inspCfg, extra, OPS.ymd(Date.now())), ck = H.check(doc);
    if (!ck.ok) { flash(ck.why + " — 모든 항목에 구역과 「문제일 때 가는 곳」을 정해야 저장됩니다."); toast(ck.why, "hot"); return; }
    try { if (!(await saveIfSame(COL.linenCfg, H.DOC, doc, { v: (st.inspCfg || {}).v }))) { flash(FIRST_MSG); toast(FIRST_MSG, "hot"); return; } st.inspCfg = Object.assign({ id: H.DOC }, doc); st.inspEd = null; render(); toast(okMsg(doc), "ok"); }
    catch (e) { flash(e.message || String(e)); }
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t || !OPS.HkInsp) return;
    const op = t.closest("[data-insp]"); if (op) { e.stopPropagation(); inspOpen(op.dataset.insp); return; }
    const wk = t.closest("[data-work]"); if (wk) { e.stopPropagation(); workOpen(wk.dataset.work); return; }   // 2026-12-12 청소 작업 화면 다시 열기
    if (st.work && t.closest("[data-workend]")) { workEnd(); return; }
    if (st.work && t.closest(".wkacts, .wkwhy")) { workGo(); return; }   // 2026-12-14 꺼진 [청소 완료](누름이 통과함) · 안내 줄을 누르면 빠진 곳으로
    const fo0 = t.closest("[data-inspfin]"); if (fo0) { inspFinOpen(fo0.dataset.inspfin); return; }
    if (t.closest("[data-inspfinok]")) { inspFinSave(t.closest("[data-inspfinok]")); return; }
    const vw = t.closest("[data-inspview]"); if (vw) { const [rid, date] = vw.dataset.inspview.split("|"); inspView(rid, date); return; }
    const cn = t.closest("[data-inspcancel]"); if (cn && st.inspV) { inspCancel(cn.dataset.inspcancel, cn); return; }
    if (st.insp && t.closest("#dlg")) {
      const an = t.closest("[data-inspa]"); if (an) { const [a, k] = an.dataset.inspa.split("."); inspAns(k, a); return; }
      const z = t.closest("[data-inspz]"); if (z) { st.insp.open = z.dataset.inspz; inspDraw(); return; }
      const un = t.closest("[data-inspundo]"); if (un) { inspUndo(un.dataset.inspundo); return; }
      const rt = t.closest("[data-inspretry]"); if (rt) { inspFm(rt.dataset.inspretry); return; }
      const lo = t.closest("[data-insplost]"); if (lo) { inspLost(lo.dataset.insplost); return; }
      if (t.closest("[data-inspend]")) { inspEnd(); return; }
    }
    if (!t.closest("#inspCard") || !inspCan()) return;
    const H = OPS.HkInsp;
    if (t.closest("[data-inspadd]")) { const r = H.addItems(inspEdBase(), H.parsePaste(($("inspPaste") || {}).value || "")); if (!r.added) { toast("새로 넣을 항목이 없습니다(같은 글은 건너뜁니다)", "hot"); return; } st.inspEd = r.cfg; const el = $("inspPaste"); if (el) el.value = ""; render(); toast(`항목 ${r.added}개를 넣었습니다 — 구역과 가는 곳을 확인하고 [항목 저장]을 누르세요`, "ok"); return; }
    if (t.closest("[data-insprevert]")) { st.inspEd = null; render(); return; }
    if (t.closest("[data-inspsave]")) { inspSave({ guide: ($("inspGuide") || {}).value, days: ($("inspDays") || {}).value }, d => `✓ 인스펙 항목을 저장했습니다(${H.check(d).n}개)${d.on ? "" : " — [인스펙 켜기]를 누르면 룸메이드 화면에 나옵니다"}`); return; }
    const on = t.closest("[data-inspon]"); if (on) { const v = on.dataset.inspon === "1"; if (!v && !confirm("인스펙을 끌까요? 룸메이드 화면에서 인스펙 창이 나오지 않습니다.")) return; inspSave({ on: v }, () => (v ? "✓ 인스펙을 켰습니다 — 지금부터 룸메이드가 청소를 마칠 때 인스펙 창이 나옵니다" : "인스펙을 껐습니다")); return; }
  });
  document.addEventListener("change", e => {
    const t = e.target; if (!t || !t.dataset || !OPS.HkInsp || !t.closest || !t.closest("#inspCard") || !inspCan()) return;
    if (t.dataset.inspf) { const [f, k] = t.dataset.inspf.split("."); st.inspEd = OPS.HkInsp.setField(inspEdBase(), f, k, t.type === "checkbox" ? t.checked : t.value); render(); return; }
    if (t.dataset.inspzf && t.value) { st.inspEd = OPS.HkInsp.zoneFrom(inspEdBase(), t.dataset.inspzf, t.value); render(); }
  });
  document.addEventListener("change", e => {
    const t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.inspplace && st.insp) { const D = st.insp, A = D.ans[t.dataset.inspplace]; if (A && A.a === "bad" && !A.ref && OPS.Desk.PLACES.includes(t.value)) { A.place = t.value; inspKeep(D); } return; }
    if (t.dataset.lostplace) { const x = st.lost.find(y => y.id === t.dataset.lostplace); if (!x) return; const to = t.value; Promise.resolve().then(() => OPS.Desk.placeLost(x, to, actor())).then(() => toast(`✓ ${x.no || ""} 분실물 보관 위치: ${to}`, "ok")).catch(err => { flash(err.message || String(err)); render(); }); }
  });
  document.addEventListener("input", e => { const t = e.target, D = st.insp; if (!D || !t || !t.dataset || !t.dataset.inspnote) return; const A = D.ans[t.dataset.inspnote]; if (A && A.a === "bad") { A.note = String(t.value || "").slice(0, OPS.HkInsp.NOTE_MAX); inspKeep(D); if (st.work) { workFoot(); return; } const w = document.querySelector("#dlgBody .ipwhy"), b = document.querySelector("#dlgBody .ipend"), c = inspCfg(), why = OPS.HkInsp.blockWhy(c, OPS.HkInsp.itemsFor(c, D.kind, D.phase === "pre" ? "pre" : undefined), D.ans); if (b) b.disabled = !!why; if (w && why) w.textContent = why; else if (w) w.textContent = "모두 확인했습니다."; } });

  // ---------- 불출·분실물(키핑·시설 톡방 대체) ----------
  const mins = at => Math.max(0, Math.round((Date.now() - at) / 60000));
  const D_CLS = { "요청": "wait", "가는 중": "go", "완료": "ok", "일부 완료": "go", "불가": "warn", "취소": "off" };
  // lockHide: 한 동만 보는 직원에게는 동 칸을 숨기고 근무 동으로 고정한다(불출 · 분실물). 미리 채운 객실이 다른 동이면 숨기지 않는다
  // [web] 2026-12-07 "전체"를 보는 중(프론트 · 하우스맨 · 관리)이라 기본 동이 없으면 동 칸을 비워 둔다 — 예전에는 조용히 첫 동(본관)이 골라져, 두 동에 다 있는 호수가 본관으로 잘못 갈 수 있었다(ERR-028).
  //       동을 비워 두어도 호수가 한 동에만 있으면 그 동으로 저장하고(묻지 않음), 두 동에 다 있으면 "동을 골라 주십시오"로 막는다
  function roomPick(prefix, M, pf, lockHide) {
    const blds = M.buildings || [], fx = lockHide && blds.length > 1 ? fixB() : "", sel = pf && pf.b || defB();
    const hide = !!fx && sel === fx;
    return `${blds.length > 1 ? hide ? `<input type="hidden" id="${prefix}B" value="${esc(fx)}">` : `<label class="f">동<select id="${prefix}B">${sel ? "" : `<option value="">동 고르기</option>`}${blds.map(b => `<option value="${esc(b.id)}" ${sel === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>` : ""}
      <label class="f">${hide ? `<span>호수 <span class="bfix">${esc(bName(fx))}</span></span>` : "호수"}<input id="${prefix}No" inputmode="numeric" list="${prefix}List" placeholder="예: 1512" required value="${esc(pf && pf.no || "")}"><datalist id="${prefix}List">${Array.from(new Set(Object.values(M.rooms).map(r => r.no))).sort((a, b) => +a - +b).map(n => `<option value="${esc(n)}">`).join("")}</datalist></label>`;
  }
  function readRoom(prefix) {
    const M = boardM();
    let b = $(prefix + "B") ? $(prefix + "B").value : (M.buildings[0] || {}).id;
    const no = String(+String($(prefix + "No").value).replace(/호$/, "").trim() || "");
    if (!b && M.buildings.length > 1) {
      const hit = M.buildings.filter(x => M.rooms[OPS.Rooms.roomId(x.id, no)]);
      if (hit.length === 1) b = hit[0].id;
      else throw new Error(hit.length ? `${no}호는 ${hit.map(x => x.name).join(" · ")}에 모두 있습니다. 동을 골라 주십시오.` : `${no}호는 객실 목록에 없습니다. 호수를 확인해 주십시오.`);
    }
    const id = OPS.Rooms.roomId(b, no), r = M.rooms[id];
    if (!r) throw new Error(((M.buildings.find(x => x.id === b) || {}).name || "") + " " + no + "호는 객실 목록에 없습니다. 동을 확인해 주십시오.");
    return { roomId: id, b, no, building: r.building || "" };
  }
  function delivRow(d) {
    const D = OPS.Desk, role = st.role, fo = role === "FO" || OPS.isMgr(role), hk = role === "HK" || OPS.isMgr(role);
    const lbl = x => (multiB() ? (x.building || "") + " " : "") + x.no;
      const stt = D.status(d), age = mins(d.at), slow = D.isOpen(d) && age >= 30;
      return `<div class="srow ${D.isOpen(d) && hk && !d.go ? "pend" : ""}">
        <div class="sh"><b class="sn">${esc(lbl(d))}</b>${D.isOpen(d) ? carryChip(d.at) : ""}<span class="chip ${D_CLS[stt] || ""}">${esc(stt)}</span>${foDChip(d)}${d.urgent ? `<span class="chip warn">긴급</span>` : ""}${d.due ? `<span class="chip k">${esc(d.due)}까지</span>` : ""}<span>${esc(D.line(d))}</span></div>
        <div class="sx">${esc(D.methodName(d.method))}${d.guestIn ? " · 손님 객실 안" : ""}${hk ? ` <span class="w" style="display:inline">/ ${esc(D.line(d, true))} · ${esc(D.methodName(d.method, true))}${d.guestIn ? " · guest in room" : ""}</span>` : ""}</div>
        <div class="sa"><span class="w ${slow ? "warnt" : ""}">요청 ${esc(whoLine(d, { short: true }))} (${age < 60 ? age + "분" : durTxt(age * 60000)} 전)${d.go ? ` · 출발 ${esc(whoLine(d.go, { short: true }))}` : ""}${d.done ? ` · 완료 ${esc(whoLine(d.done, { short: true }))}${d.done.note ? " (" + esc(d.done.note) + ")" : ""}` : ""}${d.fail ? ` · 불가(${esc(whoLine(d.fail, { short: true }))}): ${esc(d.fail.why)}` : ""}</span>
          ${D.isOpen(d) && hk ? `${d.go ? "" : `<button type="button" class="btn sm" data-desk="go" data-id="${esc(d.id)}">가는 중</button>`}<button type="button" class="btn sm main" data-desk="done" data-id="${esc(d.id)}">완료</button><button type="button" class="btn sm" data-desk="part" data-id="${esc(d.id)}">일부만</button><button type="button" class="btn sm" data-desk="fail" data-id="${esc(d.id)}">못 함</button>` : ""}
          ${D.isOpen(d) && role === "FO" ? `<button type="button" class="btn sm main" data-desk="fodone" data-id="${esc(d.id)}" title="하우스맨이 없는 시간에 프론트가 직접 갖다 드렸을 때 누릅니다">프론트가 처리 완료</button>` : ""}
          ${D.isOpen(d) && fo ? `<button type="button" class="lnk" data-desk="cancel" data-id="${esc(d.id)}">취소</button>` : ""}
          ${!D.isOpen(d) && !d.cancel && fo ? `<button type="button" class="lnk" data-desk="reopen" data-id="${esc(d.id)}">다시 요청</button>` : ""}</div>
        ${st.dNote === d.id ? `<div class="sedit"><input id="dn-${esc(d.id)}" maxlength="80" placeholder="${st.dNoteKind === "fail" ? "이유 예: 바스 타월 재고 없음 / no bath towel" : "한 것 예: 바스 타월 대신 페이스 타월 4"}"><div class="acts" style="margin:0"><button type="button" class="btn sm main" data-desk="${st.dNoteKind === "fail" ? "failok" : "partok"}" data-id="${esc(d.id)}">저장</button><button type="button" class="btn sm" data-desk="noteclose" data-id="${esc(d.id)}">닫기</button></div></div>` : ""}
      </div>`;
    }
  // [web] 불출 칸(작업대 보내기 안). 품목·수량·방법은 한/영으로 키핑 화면에 뜬다
  function delivForm(M) {
    const D = OPS.Desk;
    const num = (id, label, en) => `<label class="qcell" title="${esc(en)}"><span>${esc(label)}</span><input type="number" id="${id}" min="0" max="99" value="" placeholder="0" inputmode="numeric"></label>`;
    return `<p class="sub hint">객실 → 품목·수량 → 방법. 키핑 화면에 한/영으로 뜨고, 키핑이 완료를 누르면 보관함으로 갑니다.</p>
      <form id="dForm" class="new" data-keep autocomplete="off">
        <div class="row2">${roomPick("dq", M, st.sendRoom || null, true)}</div>
        <div class="qgrid">${D.ITEMS.map(i => num("di-" + i.id, i.ko, i.en)).join("")}</div>
        <div class="acts" style="flex-wrap:wrap;gap:6px 14px">${D.TASKS.map(t => `<label class="tg"><input type="checkbox" id="dt-${t.id}"> ${esc(t.ko)}</label>`).join("")}</div>
        <div class="row2"><label class="f">방법<select id="dMethod">${D.METHODS.map(m => `<option value="${m.id}">${esc(m.ko)}</option>`).join("")}</select></label>
          <label class="f">기한(선택)<input type="time" id="dDue"></label></div>
        <label class="f">기타(선택)<input id="dOther" maxlength="80" placeholder="예: 퀸 이불 시트 1"></label>
        <div class="acts" style="flex-wrap:wrap;gap:6px 14px"><label class="tg"><input type="checkbox" id="dIn"> 손님 객실 안</label><label class="tg"><input type="checkbox" id="dUrg"> 긴급</label></div>
        <button class="btn main" type="submit">${st.dForce ? "그래도 보내기" : "불출 보내기"}</button>
        <div class="msg ${st.dForce ? "err" : ""}" id="dMsg" aria-live="polite">${esc(st.dMsg)}</div></form>`;
  }
  // ---------- [web] 2026-12-09 세탁 대조(web/laundry.js · 0042 linen_laundry · 0046 laundry_prices) ----------
  //   보는 사람 · 적는 사람 = 키핑 부서장 · OWNER · 상세 등급(OWNER · 책임 매니저 · 프론트 · 관리 부서장) — 결정 52 · 66, 서버 private.linen_laundry_ok와 같음
  function lwCan() {
    const A = OPS.Auth;
    if (!A) { const ok = st.role === "HK" || OPS.isMgr(st.role); return { see: ok, write: ok, price: ok }; }
    const ok = !!(A.owner || (A.dept === "HK" && A.head) || settleCan.month(A));
    return { see: ok, write: ok, price: ok };
  }
  const lwMe = () => { const A = OPS.Auth; return { ok: lwCan().see, uid: A ? A.uid : "local:" + st.role, name: A ? A.name : myName(), branch: (A && A.branch) || (window.OPS_CONFIG && window.OPS_CONFIG.branch) || "SEOCHO" }; };   // settle_config 키는 지점 칸이 필요(서버 정책이 내 지점인지 다시 본다)
  async function lwLoad(force) {
    if (!OPS.Laundry || !lwCan().see) return;
    const g = st.lw || (st.lw = { rows: [], hist: [], at: 0, draft: {} }), who = lwMe().uid;
    if (g.who !== who) { g.who = who; g.at = 0; force = true; }
    if (g.loading || (!force && Date.now() - g.at < 60000)) return;
    g.loading = true;
    try { const A = OPS.Laundry.api(lwMe()), since = OPS.Laundry.addDays(OPS.ymd(Date.now()), -70); [g.rows, g.hist] = await Promise.all([A.rows(since), A.prices()]); g.err = ""; }
    catch (e) { g.err = (e && e.message) || String(e); }
    finally { g.at = Date.now(); g.loading = false; soon(); }
  }
  function lwCard() {
    if (!OPS.Laundry) return ""; const can = lwCan(); if (!can.see) return "";
    const g = st.lw || {}; if (!g.at || g.who !== lwMe().uid) { lwLoad(); return `<section class="card" id="lwCard"><h2>세탁 대조</h2><p class="sub">불러오는 중…</p></section>`; }
    if (Date.now() - g.at > 60000) lwLoad();
    return OPS.Laundry.card({ snaps: st.snaps, rows: g.rows, hist: g.hist, today: OPS.ymd(Date.now()), can, draft: g.draft, priceOpen: !!g.priceOpen, msg: g.err ? "세탁 기록을 불러오지 못했습니다 — " + g.err : "" })
      .replace(/<\/section>\s*$/, csvBox("laundry", "세탁 대조 기록") + "</section>");
  }
  document.addEventListener("input", e => { const id = e.target && e.target.id; if (st.lw && id && /^lw[vpm]-/.test(id)) st.lw.draft[id] = e.target.value; });
  async function lwDo(fn, okTxt) {
    try { await fn(); toast("✓ " + (typeof okTxt === "function" ? okTxt() : okTxt), "ok"); }   // 결과에 따라 바뀌는 문구는 저장 뒤에 만든다
    catch (err) { flash((err && err.message) || String(err)); }
    finally { render(); }
  }
  document.addEventListener("submit", e => {
    if (!e.target || !e.target.matches || !e.target.matches("[data-lwpricef]")) return; e.preventDefault();
    const LW = OPS.Laundry, from = ($("lwp-from") || {}).value || "", p = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) { flash("적용 시작일을 골라 주십시오."); return; }
    for (const k of LW.K3) { const v = ($("lwp-" + k) || {}).value; if (v === "" || !(+v >= 0)) { flash(`${LW.NAME[k]} 단가를 0 이상 숫자로 적어 주십시오.`); return; } p[k] = Math.round(+v); }
    const g = st.lw, hist = (g.hist || []).filter(h => h.from !== from).concat([{ from, prices: p }]).sort((a, b) => (a.from < b.from ? -1 : 1));
    lwDo(async () => { await LW.api(lwMe()).savePrices(hist); g.hist = hist; g.priceOpen = false; ["lwp-from"].concat(LW.K3.map(k => "lwp-" + k)).forEach(k => delete g.draft[k]); }, `세탁 단가를 저장했습니다(${from}부터). 이 날 뒤 저장하는 판부터 새 단가로 계산합니다.`);
  });
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-lwprice],[data-lwsave],[data-lwmon]"); if (!t || !OPS.Laundry || !st.lw) return;
    const LW = OPS.Laundry, g = st.lw;
    if (t.dataset.lwprice) { g.priceOpen = t.dataset.lwprice === "1"; render(); return; }
    if (t.dataset.lwsave) {
      const d = t.dataset.lwsave, o = LW.opsOf(st.snaps, d); if (!o) return;
      const v = {}; let any = false;
      for (const k of LW.K3) { const x = ($(`lwv-${d}-${k}`) || {}).value; if (x === "" || x == null) { v[k] = null; continue; } if (!(+x >= 0) || +x > 9999) { flash("업체 수량은 0~9999 숫자로 적습니다."); return; } v[k] = Math.round(+x); any = true; }
      if (!any) { flash("업체 명세의 수량을 한 칸 이상 적어 주십시오(모르는 품목은 비워 둡니다)."); return; }
      lwDo(async () => { const r = await LW.api(lwMe()).add({ period: d, b: "all", ops: Object.fromEntries(LW.K3.map(k => [k, o[k]])), vendor: v }); g.rows = (g.rows || []).concat(r); LW.K3.forEach(k => delete g.draft[`lwv-${d}-${k}`]);
        g.last = r; }, () => `${d.slice(5)} 세탁 대조를 저장했습니다 → ${g.last && g.last.diff_qty && LW.K3.some(k => g.last.diff_qty[k]) ? "차이가 있습니다(표의 결과 칸)." : "일치합니다."}`);
      return;
    }
    if (t.dataset.lwmon) {
      const m = t.dataset.lwmon, x = ($("lwm-amt") || {}).value;
      if (x === "" || !(+x >= 0)) { flash("업체 청구 금액을 0 이상 숫자로 적어 주십시오."); return; }
      lwDo(async () => { const r = await LW.api(lwMe()).add({ period: m, b: "all", vendor_amt: Math.round(+x) }); g.rows = (g.rows || []).concat(r); delete g.draft["lwm-amt"]; }, `${m} 업체 월 청구 금액을 저장했습니다.`);
    }
  });
  // ---------- [web] 2026-12-09 린넨 폐기 장부(web/linen-ledger.js · DB 규칙 0042 linen_log) ----------
  //   누가: 적기 = 키핑 개인 계정 · OWNER / 확인 · 돌려보내기 = 키핑 부서장 · OWNER · 프론트 책임 매니저(결정 54 · 57) / 취소 = 적은 본인(확인 전) · 키핑 부서장 · OWNER
  //   화면에서 막은 것은 서버(0042 트리거 · 정책)에서도 막는다. 계정 없는 시험판은 키핑 · 관리자 역할 = 부서장 권한(다른 시험판 화면과 같음)
  function lgMe() {
    const A = OPS.Auth;
    if (A) return { uid: A.uid || "", name: A.name || myName() || "", dept: A.dept, owner: !!A.owner, head: !!A.head, lead: !!A.lead, personal: A.kind === "personal" };
    return { uid: "local:" + (myName() || st.role), name: myName() || OPS.deptName(st.role) + " 근무자", dept: st.role, local: st.role === "HK" || OPS.isMgr(st.role) };
  }
  function lgCan() {
    const A = OPS.Auth, P = A && A.kind === "personal";
    if (!A) { const ok = st.role === "HK" || OPS.isMgr(st.role); return { write: ok, review: ok, cfg: ok, see: ok }; }
    const write = !!(A.owner || (P && A.dept === "HK")), review = !!(A.owner || (P && A.dept === "HK" && A.head) || (P && A.dept === "FO" && A.lead)), cfg = !!(A.owner || (A.dept === "HK" && A.head));
    return { write, review, cfg, see: write || review };
  }
  const lgApi = () => OPS.LinenLedger.api(lgMe());
  async function lgLoad(force) {
    if (!OPS.LinenLedger || !lgCan().see) return;
    const g = st.lg || (st.lg = { rows: [], at: 0 }), who = lgMe().uid;
    if (g.who !== who) { g.who = who; g.at = 0; g.rows = []; force = true; }   // 계정이 바뀌면 그 계정이 볼 수 있는 줄로 다시
    if (g.loading || (!force && Date.now() - g.at < 60000)) return;
    g.loading = true;
    try { g.rows = await lgApi().list(new Date(Date.now() - 45 * 864e5).toISOString()); g.ph = await lgPhotos(); g.at = Date.now(); g.err = ""; }
    catch (e) { g.err = (e && e.message) || String(e); g.at = Date.now(); }
    finally { g.loading = false; soon(); }
  }
  // [web] 2026-12-10 폐기 사진(DB 규칙 0055 · 결정 41 · 51 · 84): 사진이 붙은 폐기 id 모음. 서버 규칙이 볼 수 있는 사진만 목록에 돌려준다.
  //   목록을 못 받으면(규칙 적용 전 등) null — 그때는 "사진 없음"도 쓰지 않는다(틀린 말을 하지 않게)
  async function lgPhotos() {
    if (!phLive()) return new Set(Object.keys(phLocal).filter(k => /^d:/.test(k)).map(k => k.slice(2)));
    try { const L = await phStoreW().list(phBranch() + "/d", { limit: 1000 }); if (L.error) return null; return new Set((L.data || []).map(o => String(o && o.name || "").replace(/\.jpg$/i, "")).filter(Boolean)); }
    catch (e) { return null; }
  }
  function lgCard() {
    if (!OPS.LinenLedger) return "";
    const c = lgCan(); if (!c.see) return "";
    const g = st.lg || {}; if (!g.at || g.who !== lgMe().uid) { lgLoad(); return `<section class="card" id="lgCard"><h2>폐기</h2><p class="sub">불러오는 중…</p></section>`; }
    if (Date.now() - g.at > 60000) lgLoad();
    const M = boardM();
    return lgWithCsv(OPS.LinenLedger.card({ rows: g.rows || [], now: Date.now(), can: c, uid: lgMe().uid, busy: !!g.busy, ph: g.ph || null, msg: g.err ? "폐기 기록을 불러오지 못했습니다 — " + g.err : "",
      roomNo: r => { const x = Object.values(M.rooms || {}).find(y => y.no === r.room && (!r.b || y.b === r.b)); return x ? rLabel(x) : r.room; } }));
  }
  function lgMineFs() {
    if (!OPS.LinenLedger || !lgCan().write) return "";
    const g = st.lg || {}; if (!g.at || g.who !== lgMe().uid || Date.now() - g.at > 60000) lgLoad();
    return g.rows && g.rows.length ? OPS.LinenLedger.mine({ rows: g.rows, uid: lgMe().uid, ph: g.ph || null }) : "";
  }
  // [web] 2026-12-09 폐기 확인이 48시간 넘게 밀림 → SYSTEM OWNER 화면 맨 위 한 줄(설계 2-3). OWNER(시험판 = 관리자 역할)만 · 없으면 줄 없음
  const LG_OWNER_H = 48;
  function lgOwnerBar() {
    if (!OPS.LinenLedger || st.locked) return "";
    const own = OPS.Auth ? !!OPS.Auth.owner : OPS.isMgr(st.role); if (!own) return "";
    const g = st.lg || {}; if (!g.at || g.who !== lgMe().uid || Date.now() - g.at > 60000) lgLoad();
    const W = lgWait().filter(s => OPS.LinenLedger.hoursSince(s.row.at, Date.now()) > LG_OWNER_H);
    return W.length ? `<p class="lnwarn lgowner" role="status">폐기 확인이 ${LG_OWNER_H}시간 넘게 밀린 건 <b>${W.length}</b>건 — 키핑 부서장에게 확인을 부탁하거나 직접 확인합니다. <button type="button" class="lnk" data-tab="desk">폐기 보기</button></p>` : "";
  }
  // [web] 2026-12-09 주별 · 월별 보기의 폐기 · 세탁 비용 칸(설계 5-3-1): 그 카드를 볼 수 있는 사람에게만 · 불러온 것만(없으면 칸 없음)
  function useExt() {
    if (st.hkView !== "w" && st.hkView !== "m") return null;
    const o = {}, ymd = t => OPS.ymd(new Date(t).getTime());
    if (OPS.LinenLedger && lgCan().see && st.lg && st.lg.rows && st.lg.at) { o.disc = {}; OPS.LinenLedger.states(st.lg.rows).filter(x => x.st === "ok").forEach(x => { const d = ymd(x.row.at); o.disc[d] = (o.disc[d] || 0) + x.row.qty; }); }
    else if (OPS.LinenLedger && lgCan().see) lgLoad();
    if (OPS.Laundry && lwCan().see && st.lw && st.lw.at && !st.lw.err) {
      const L = OPS.Laundry, last = L.latest((st.lw.rows || []).filter(r => r.period.length === 10)); o.cost = {};
      (st.snaps || []).forEach(sn => { const d = sn && sn.date; if (!d) return; const op = L.opsOf(st.snaps, d), p = L.priceOn(st.lw.hist, d); if (!op && !last[d]) return;
        o.cost[d] = { exp: op && p ? L.K3.reduce((a, k) => a + op[k] * (+p[k] || 0), 0) : null, diff: last[d] && last[d].diff_amt != null ? last[d].diff_amt : null }; });
    } else if (OPS.Laundry && lwCan().see) lwLoad();
    return o.disc || o.cost ? o : null;
  }
  const lgWithCsv = html => (lgCan().see ? html.replace(/<\/section>\s*$/, csvBox("disc", "폐기 기록") + "</section>") : html);
  const lgWait = () => (st.lg && st.lg.rows ? OPS.LinenLedger.states(st.lg.rows).filter(s => s.st === "wait") : []);
  function lgDraw() { if (!st.lgD) return; st.lgD.photo = phPickHtml("lg", "↓ [저장]을 누르면 사진과 함께 저장합니다"); $("dlgBody").innerHTML = OPS.LinenLedger.dlg(st.lgD); if (st.lgPhoto) phPickShow("lg"); }   // 사진(0055)은 선택 — 칩을 눌러 다시 그려도 고른 사진은 그대로
  async function lgAdd(rows) {
    const g = st.lg || (st.lg = { rows: [], at: 0 }), out = [];
    for (const x of rows) { const r = await lgApi().add(x); out.push(r); g.rows = (g.rows || []).concat(r); }
    return out;
  }
  document.addEventListener("click", async e => {
    const t = e.target.closest && e.target.closest("[data-lgnew],[data-lgi],[data-lgq],[data-lgw],[data-lgsave],[data-lgall],[data-lgback],[data-lgvoid]");
    if (!t || !OPS.LinenLedger) return;
    const LL = OPS.LinenLedger, can = lgCan();
    if (t.dataset.lgnew) {
      if (!can.write) return;
      st.lgD = { item: mem.get("lgLast", "") || null, qty: 1, why: null, last: mem.get("lgLast", "") }; phClear("lg");
      // [web] 2026-12-09 린넨 세기 창에서 연 폐기(설계 2-2 "방 줄의 [폐기]"): 객실 · 동을 그 방으로 채우고, 저장하면 세기 창으로 돌아간다(센 값은 그대로)
      const C = t.dataset.lgroom && st.lnCnt && st.lnCnt.room;
      if (C) Object.assign(st.lgD, { room: /^[0-9A-Za-z\-]{1,10}$/.test(String(C.no || "")) ? String(C.no) : null, b: C.b, roomTxt: st.lnCnt.title, back: true });
      lgDraw(); if (!$("dlg").open) $("dlg").showModal(); return;
    }
    if (t.dataset.lgi && st.lgD) { st.lgD.item = t.dataset.lgi; lgDraw(); return; }
    if (t.dataset.lgq && st.lgD) { st.lgD.qty = Math.max(1, Math.min(50, st.lgD.qty + (+t.dataset.lgq))); lgDraw(); return; }
    if (t.dataset.lgw && st.lgD) { st.lgD.why = t.dataset.lgw; lgDraw(); return; }
    try {
      if (t.dataset.lgsave && st.lgD) {
        const D = st.lgD, b = D.b || (st.rb && st.rb !== "all" ? st.rb : "main");
        const [r] = await lgAdd([Object.assign({ b, kind: "discard", item: D.item, qty: D.qty, why: D.why }, D.room ? { room: D.room } : {})]);
        if (can.review) await lgAdd([{ b, kind: "ok", ref: r.id }]);   // 부서장이 자기가 적은 폐기는 바로 확인(설계 2-3)
        mem.set("lgLast", D.item); st.lgD = null;
        const ph = st.lgPhoto, pr = ph ? await phAttachW("d", r.id, ph, (D.room ? D.room + " " : "") + LL.NAME[D.item] + " 폐기") : null; phClear("lg");   // 폐기를 먼저 저장하고 사진을 올린다(사진 때문에 막히지 않게)
        if (D.back && st.lnCnt) { if (st.work) workDraw(); else $("dlgBody").innerHTML = OPS.HkLinen.countDlg(st.lnCnt); } else $("dlg").close();   // 세기 창에서 왔으면 세기 창으로(센 값 그대로)
        toast("✓ " + (can.review ? `${LL.NAME[D.item]} ${D.qty}장 폐기를 적고 확인했습니다(폐기 합계에 들어감).` : LL.savedTxt(D)) + phSaid(pr), pr === false ? "hot" : "ok"); render(); return;
      }
      if (t.dataset.lgall) {
        const W = lgWait(); if (!W.length) return;
        st.lg.busy = true; render();
        await lgAdd(W.map(s => ({ b: s.row.b, kind: "ok", ref: s.row.id })));
        toast(`✓ 폐기 ${W.length}건을 확인했습니다 → 이번 달 폐기 합계에 들어갔습니다.`, "ok"); return;
      }
      if (t.dataset.lgback) {
        const why = String(prompt("돌려보내는 사유를 짧게 적어 주십시오(40자, 손님 정보 · 전화번호는 적지 않습니다).") || "").trim().slice(0, 40);
        if (!why) { flash("사유가 없어 돌려보내지 않았습니다."); return; }
        const s = LL.states(st.lg.rows).find(x => x.row.id === t.dataset.lgback); if (!s) return;
        await lgAdd([{ b: s.row.b, kind: "back", ref: s.row.id, note: why }]);
        toast("✓ 돌려보냈습니다 → 적은 직원 화면에 사유가 보입니다.", "ok"); return;
      }
      if (t.dataset.lgvoid) {
        if (!confirm("이 폐기 기록을 취소할까요? 기록은 지워지지 않고 \"취소\"로 남습니다.")) return;
        const S = LL.states(st.lg.rows), s = S.find(x => x.row.id === t.dataset.lgvoid); if (!s) return;
        // 확인 · 돌려보냄이 있으면 그 처리를 먼저 취소(부서장), 아니면 기입 자체를 취소
        await lgAdd([{ b: s.row.b, kind: "void", ref: s.by ? s.by.id : s.row.id }]);
        toast(s.by ? "✓ 처리를 취소했습니다 → 다시 확인 대기로 돌아갑니다." : "✓ 폐기 기록을 취소했습니다(합계에서 빠짐).", "ok"); return;
      }
    } catch (err) { flash((err && err.message) || String(err)); }
    finally { if (st.lg) st.lg.busy = false; if (t.dataset.lgall || t.dataset.lgback || t.dataset.lgvoid) render(); }
  });
  // [web] 2026-12-17 대표 결정(업무 흐름 명확화 3번): 분실물은 보관함 한 곳 — 보관 중 목록 · 등록 칸은 보관함 「분실물」 맨 위(끝난 것은 그 아래)
  function lostCardHtml(M) {
    const D = OPS.Desk, role = st.role, fo = role === "FO" || OPS.isMgr(role), today = OPS.ymd(Date.now());
    const lbl = d => (multiB() ? (d.building || "") + " " : "") + d.no;
    const q = String(st.lq || "").trim();
    const lost = st.lost.filter(x => (!st.ld || x.date === st.ld) && (!q || String(x.no).startsWith(q) || String(x.item).includes(q))).sort((a, b) => b.at - a.at).slice(0, 40);   // ld = 발견일 하루만(검색 "10월 7일 518호 분실물"이 넣는다)
    const lostRow = x => { const nw = D.lostNew(x), keep = x.status === "보관";
      return `<div class="srow${nw ? " lnew" : ""}"><div class="sh"><b class="sn">${esc(lbl(x))}</b><span>${esc(x.item)}</span>${nw ? `<span class="chip wait">${fo ? "새 분실물" : "프론트 받기 전"}</span>` : ""}<span class="chip ${keep ? "go" : "off"}">${esc(x.status)}</span></div>
      <div class="sa"><span class="w">${esc(x.date.slice(5).replace("-", "/"))} 발견 · ${esc(x.place)} · 등록 ${esc(whoLine(x))}${x.seen ? ` · 받음 ${esc(whoLine(x.seen))}` : ""}${x.log && x.log[0] ? ` · ${esc(x.log[0].to)} ${esc(whoLine(x.log[0]))}` : ""}</span>${fo && nw ? `<button type="button" class="btn sm main" data-lostseen="${esc(x.id)}">받았음</button>` : ""}${fo && keep ? `<button type="button" class="btn sm" data-lost="고객 전달" data-id="${esc(x.id)}">고객 전달</button><button type="button" class="btn sm" data-lost="폐기" data-id="${esc(x.id)}">폐기</button>` : ""}${fo && x.status !== "보관" ? `<button type="button" class="lnk" data-lost="보관" data-id="${esc(x.id)}">보관으로 되돌리기</button>` : ""}</div>
      ${fo && keep ? `<div class="sa lpl"><label class="tw">보관 위치 <select data-lostplace="${esc(x.id)}" aria-label="보관 위치">${(D.PLACES.includes(x.place) ? D.PLACES : [x.place].concat(D.PLACES)).map(p => `<option${p === x.place ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>${x.seen ? `<button type="button" class="lnk" data-lostunseen="${esc(x.id)}">받았음 취소</button>` : ""}</div>` : ""}${phLostHtml(x)}</div>`; };
    const lostCard = `<section class="card" id="lostCard"><h2>분실물 <span class="c">${st.lost.filter(x => x.status === "보관").length}</span></h2><p class="sub hint">"그 객실 청소 때 발견된 것 있나요?"는 여기서 호수로 찾습니다. 보관 중인 것만 위에 나오고, 끝난 것(고객 전달 · 폐기)은 아래 목록에 있습니다. 고객 이름은 적지 않습니다. 사진 1장을 붙일 수 있습니다(선택).</p>${phBar()}
      <form id="lForm" class="new" data-keep autocomplete="off"><div class="row2">${roomPick("lq", M, null, true)}<label class="f">발견일<input type="date" id="lDate" value="${esc(today)}"></label></div>
        <div class="row2"><label class="f">물건<input id="lItem" maxlength="80" placeholder="예: 검정 충전기, 은색 반지" required></label><label class="f">보관 위치<select id="lPlace">${D.PLACES.map(p => `<option>${esc(p)}</option>`).join("")}</select></label></div>
        ${phPickHtml("l", "↓ [분실물 등록]을 누르면 사진과 함께 저장합니다", "form")}
        <button class="btn main" type="submit">분실물 등록</button>
        <div class="msg" id="lMsg" aria-live="polite">${esc(st.lMsg)}</div></form>
      <label class="f" style="margin-top:12px">찾기 (호수 또는 물건)<input id="lSearch" value="${esc(q)}" placeholder="예: 1209 또는 충전기"></label>
      ${st.ld ? `<p class="sub dayf"><span>발견일:</span> <b data-noi18n>${esc(mdTxt(st.ld))}</b> <span>하루만 보는 중</span> <button type="button" class="lnk" data-ld="">날짜 풀기</button></p>` : ""}
      ${lost.length ? `<div class="slist">${lost.map(lostRow).join("")}</div>` : `<div class="empty">${q || st.ld ? "찾는 분실물이 없습니다." : "등록된 분실물이 없습니다."}</div>`}</section>`;
    return lostCard;
  }
  function deskView() {
    const M = boardM();
    if (M === DEMO && st.store !== "db") return connCard("린넨 · 세탁");
    if (M === DEMO) return `<section class="card later-box"><h2>린넨 · 세탁</h2><p class="sub">객실이 등록되어야 씁니다. 관리자 설정에서 객실을 등록하거나 예약표를 올려 주십시오.</p></section>`;
    const D = OPS.Desk, role = st.role, hk = role === "HK" || OPS.isMgr(role);
    // 수건 재고
    const stockRow = b => {
      const x = st.stock[b.id];
      return `<div class="srow"><div class="sh"><b class="sn">${esc(b.name)}</b>${x ? `<span>바스 타월 <b>${x.big}</b>장 · 페이스 타월 <b>${x.small}</b>장</span>${x.dry ? `<span class="w" style="display:inline">${esc(x.dry)}</span>` : ""}<span class="w ${mins(x.at) > 180 ? "warnt" : ""}" style="display:inline">${esc(whoLine(x, { short: true }))} (${mins(x.at)}분 전)</span>` : `<span class="w" style="display:inline">오늘 아직 안 셈</span>`}</div>
        ${hk ? `<form class="acts" data-keep data-stock="${esc(b.id)}" style="display:flex;align-items:center;gap:6px;margin:6px 0 0;flex-wrap:wrap"><label class="tw">바스(장)<input type="number" id="sb-${esc(b.id)}" min="0" max="999" style="width:64px" value="${x ? x.big : ""}"></label><label class="tw">페이스(장)<input type="number" id="ss-${esc(b.id)}" min="0" max="999" style="width:64px" value="${x ? x.small : ""}"></label><input id="sd-${esc(b.id)}" maxlength="40" placeholder="세탁·건조 중 (예: 203호 바스 10)" value="${esc(x && x.dry || "")}" style="flex:1;min-width:140px;max-width:100%;box-sizing:border-box"><button class="btn sm main" type="submit">저장</button></form>` : ""}</div>`;
    };
    // [web] 2026-12-17 대표 결정(업무 흐름 명확화 3 · 5번): 숫자 두 칸을 나눠 보인다 — 린넨실 선반 수(직접 센 값) / 청소 기록 자동 합계. 단위(장) · 기준 글자를 늘 붙인다
    const P = lnCard(M, "parts");
    const autoLine = `<div class="lnauto"><h3 class="hvoh">청소 기록 자동 합계 <small>장 · 오늘 객실에 넣은 수 · 따로 적지 않음</small></h3>${P.tot || `<p class="sub">오늘 아직 청소 기록이 없습니다.</p>`}${P.warn}</div>`;
    const stock = `<section class="card" id="stockCard"><h2>① 린넨실 수 적기 <small>오늘</small></h2>
      <h3 class="hvoh">린넨실 선반에 지금 있는 수 <small>직접 센 값 · 장</small></h3>
      <p class="sub hint">키핑이 린넨실 선반을 세어 적으면 모두에게 보입니다. 3시간 넘게 갱신이 없으면 시간이 붉게 보입니다.</p><div class="slist">${(M.buildings || []).map(stockRow).join("")}</div><div class="msg" aria-live="polite">${esc(st.sMsg)}</div>
      ${autoLine}</section>`;
    // 하루 순서 ① 수 적기 → ② 세탁 대조 → ③ 폐기 확인 — 지금 할 일 하나를 맨 위에(원칙 6)
    const lw = lwCard(), lg = lgCard();
    const noCount = (M.buildings || []).filter(b => !st.stock[b.id]).length;
    const lgWait = OPS.LinenLedger && st.lg && st.lg.rows && lgCan().review ? OPS.LinenLedger.states(st.lg.rows).filter(x => x.st === "wait").length : 0;
    const steps = [hk ? ["stockCard", "① 수 적기", noCount ? `${noCount}동 남음` : "끝"] : null, lw ? ["lwCard", "② 세탁 대조", "명세 올 때"] : null, lg ? ["lgCard", "③ 폐기 확인", lgWait ? `${lgWait}건 대기` : "없음"] : null].filter(Boolean);
    const now = hk && noCount ? ["stockCard", `① 린넨실 수 적기 (${noCount}동)`, "② 세탁 대조"] : lgWait ? ["lgCard", `③ 폐기 확인 ${lgWait}건`, "끝 — 내일 아침 ① 수 적기"] : lw ? ["lwCard", "② 세탁 대조 (업체 명세가 왔으면)", "③ 폐기 확인"] : null;
    const bar = steps.length > 1 && now ? `<section class="card deskflow" aria-label="이 화면 순서"><p class="sub"><b>이 화면: 린넨 · 세탁</b> — 린넨실 수를 세고, 세탁 업체 수와 맞추고, 폐기를 확인하는 곳</p>
      <div class="chips">${steps.map(([id, n, v]) => `<button type="button" data-deskgo="${id}">${esc(n)} <small>${esc(v)}</small></button>`).join("")}</div>
      <p class="dfnow">지금 할 일 ▶ <button type="button" class="btn sm main" data-deskgo="${now[0]}">${esc(now[1])}</button> <span class="sub">→ 다음: ${esc(now[2])}</span></p></section>` : "";
    // [web] 불출 요청·처리는 작업대로 옮겼다. 분실물은 보관함으로(2026-12-17)
    const dOpen = st.deliv.filter(D.isOpen).length;
    const toHub = `<p class="sub" style="margin:12px 0">불출 요청과 처리는 <button type="button" class="lnk" data-tab="work">처리 대기</button>에서 합니다${dOpen ? ` · 지금 진행 중 ${dOpen}건` : ""}. 끝난 불출은 <button type="button" class="lnk" data-tab="rooms" data-ak="deliv">보관함</button>에 모입니다. 분실물은 <button type="button" class="lnk" data-tab="rooms" data-ak="lost">보관함 「분실물」</button>에서 등록 · 찾기 · 전달합니다.</p>`;
    const usage = OPS.HkLinen && hkUseCan() ? OPS.HkLinen.usageCard(st.snaps, OPS.Csv && OPS.Csv.allowed() ? Object.assign({ k: "rc", p: "30" }, st.hkCsv) : null, st.hkView, useExt()) : "";
    // 기준 설정(가끔 · 부서장): 린넨 기준표 3칸 + 인스펙 항목 — 접어 둔다. 기준표가 없고 고칠 수 있는 사람이면 펼쳐 둔다
    const setOpen = foldOpen("lnset", !(st.lnCfg && lnHasSets()) && lnCan());
    const sets = `<details class="fsfold deskset" data-fold="lnset"${setOpen ? " open" : ""}><summary><span>기준 설정</span> <small>기본 수량 · 인실 · 인스펙 항목 — 가끔 · 부서장</small></summary>${lnCard(M, true)}${inspCard()}</details>`;
    return bar + stock + lw + lg + usage + toHub + csvBox("deliv", "불출 기록") + sets;
  }
  async function deskSubmit(f) {
    const D = OPS.Desk, a = actor();
    if (f.id === "dForm") {
      try {
        const r = readRoom("dq");
        const items = {}; D.ITEMS.forEach(i => { items[i.id] = ($("di-" + i.id) || {}).value; });
        const tasks = {}; D.TASKS.forEach(t => { tasks[t.id] = ($("dt-" + t.id) || {}).checked; });
        const input = Object.assign(r, { items, tasks, other: $("dOther").value, method: $("dMethod").value, due: $("dDue").value, guestIn: $("dIn").checked, urgent: $("dUrg").checked });
        const dup = D.openFor(st.deliv, r.roomId);
        if (dup.length && st.dForce !== r.roomId) { st.dForce = r.roomId; throw new Error(`${r.no}호에 아직 안 끝난 요청이 있습니다: ${dup.map(d => D.line(d)).join(" / ")}. 추가 요청이면 한 번 더 눌러 주십시오.`); }
        await D.request(input, a);
        st.dForce = null; st.dMsg = `${r.no}호 불출을 보냈습니다.`; st.sendRoom = null;
        f.reset(); st.keep = null;
      } catch (e) { st.dMsg = e.message; if (!/아직 안 끝난/.test(e.message)) st.dForce = null; }
      render(); return true;
    }
    if (f.id === "lForm") {
      try {
        const r = readRoom("lq");
        const d = await D.addLost(Object.assign(r, { item: $("lItem").value, place: $("lPlace").value, date: $("lDate").value, photo: false }), a);
        const ph = st.lPhoto, pr = ph ? await phAttachW("l", d.id, ph, r.no + " 분실물") : null; phClear("l");   // [web] 2026-12-09 분실물 사진 1장(결정 106): 등록을 먼저 저장하고 사진을 올린다
        st.lMsg = `${r.no}호 분실물을 등록했습니다${phSaid(pr)}.`; f.reset();
      } catch (e) { st.lMsg = e.message; }
      render(); return true;
    }
    if (f.dataset.stock) {
      const b = f.dataset.stock;
      try { await D.setStock(OPS.ymd(Date.now()), b, { big: $("sb-" + b).value, small: $("ss-" + b).value, dry: $("sd-" + b).value }, a, st.stock[b]); st.sMsg = "재고를 저장했습니다."; }
      catch (e) { st.sMsg = e.message; }
      render(); return true;
    }
    return false;
  }
  async function deskAct(act, id) {
    const D = OPS.Desk, a = actor(), d = st.deliv.find(x => x.id === id);
    try {
      if (act === "toggleDone") { st.dDone = !st.dDone; render(); return; }
      if (!d) return;
      if (act === "go") await D.go(d, a);
      else if (act === "done") await D.done(d, a, "");
      else if (act === "fodone") {   // [web] 2026-12-07 ERR-087: 하우스맨이 없는 시간에 프론트가 직접 갖다 드린 불출. 완료 기록의 부서 = 프론트 → 키핑 화면에 「프론트 처리」
        if (st.role !== "FO" || !D.isOpen(d)) return;
        await D.done(d, a, ""); toast(`✓ ${d.no}호 불출 — 프론트 처리로 완료했습니다. 키핑 화면에 「프론트 처리」로 보입니다.`, "ok");
      }
      else if (act === "part" || act === "fail") { st.dNote = id; st.dNoteKind = act; render(); return; }
      else if (act === "noteclose") { st.dNote = null; render(); return; }
      else if (act === "partok") { const v = $("dn-" + id).value.trim(); if (!v) throw new Error("실제로 한 것을 적어 주십시오."); await D.done(d, a, v); st.dNote = null; }
      else if (act === "failok") { await D.fail(d, a, $("dn-" + id).value); st.dNote = null; }
      else if (act === "cancel") await D.cancel(d, a);
      else if (act === "reopen") await D.reopen(d, a);
    } catch (e) { flash(e.message || String(e)); }
  }

  // 투숙 객실 수: PMS 재실 수와 맞춰 보는 용도
  function houseLine(bOnly) {   // [web] bOnly: 청소·재실에서 고른 동만 센다(목록과 숫자를 맞춘다)
    const M = boardM(); let stay = 0, out = 0, inn = 0;
    const bf = bOnly || st.rb;
    Object.keys(M.rooms).forEach(id => {
      if (bf && bf !== "all" && M.rooms[id].b !== bf) return;
      const x = roomState(id, st.rdate); if (!x) return;
      if (x.stay === "연박") stay++;
      if (x.stay === "퇴실" || x.stay === "퇴실·입실") out++;
      if (x.stay === "입실" || x.stay === "퇴실·입실") inn++;
    });
    const tomorrow = st.rdate > OPS.ymd(Date.now());
    const bn = bOnly ? ((M.buildings || []).find(b => b.id === bOnly) || {}).name || "" : "";
    return `<p class="sub houseln" title="프로그램(PMS) 재실 수와 다르면 예약표를 확인해 주십시오.">${tomorrow ? "예정 · " : ""}${bn ? esc(bn) + " " : ""}투숙 <b>${stay + out}</b>실(전날 밤) → <b>${stay + inn}</b>실(오늘 밤) <span class="hlx">= 재실 ${stay} · 퇴실 ${out} · 입실 ${inn} · PMS와 다르면 예약표 확인</span></p>`;
  }

  // 프론트 도구: 예약표 반영 + 새 예약 직접 추가
  function frontTools(M) {
    const today = OPS.ymd(Date.now());
    const pf = st.addPrefill || {};
    const blds = M.buildings || [];
    const active = st.manual.filter(m => OPS.Stays.dayN(m.start) + (m.nights | 0) >= OPS.Stays.dayN(today)).sort((a, b) => a.start.localeCompare(b.start) || String(a.no).localeCompare(String(b.no)));
    const lastSrc = (() => { const k = Object.keys(st.days).filter(x => st.days[x] && st.days[x].src && st.days[x].src.reservation).sort().pop(); return k ? st.days[k].src.reservation : null; })();
    return `<div class="cols"><section class="card"><h2>예약표 반영</h2>
        <p class="sub hint">예약표(.xlsx)를 올리면 오늘 기준으로 투숙 중인 객실이 입실일과 관계없이 전부 반영됩니다(장기 투숙 포함). 내일은 예정 상태로 함께 계산됩니다. 이름·연락처·예약번호는 저장하지 않습니다.${lastSrc ? ` 마지막 반영: ${esc(hm(lastSrc.at))} ${esc(lastSrc.file)}` : ""}</p>
        <label class="btn main" style="display:inline-flex;align-items:center;cursor:pointer">예약표 · 청소표 올리기<input type="file" id="rFile" accept=".xlsx,.xlsm" multiple hidden></label> <span class="sub" style="margin:0 0 0 6px">또는 화면 아무 곳에 파일을 끌어다 놓기</span>
        <div class="msg" id="rMsg" aria-live="polite">${esc(st.rMsg)}</div></section>
      <section class="card"><h2>예약 추가</h2>
        <p class="resvonly" role="note">${esc(ADD_RESV_NOTE)}</p>
        <p class="sub hint">OPS에서 예약을 직접 넣지 않습니다(대표 결정 2026-12-14 — 화면의 예약자 정보 = 최신 예약표만). 예약표 자동 반영이 멈췄을 때는 예약표 파일을 위 [예약표 · 청소표 올리기]로 올립니다.</p>
        ${active.length ? `<h4 style="margin:14px 0 6px">예전에 직접 추가한 예약 <span class="c">${active.length}</span> <span class="sub" style="margin:0;font-weight:500">예약표에 있으면 정리 · 없으면 삭제</span></h4><div class="slist">${active.map(m => `<div class="srow"><div class="sh"><b class="sn">${esc((multiB() ? (m.building || "") + " " : "") + m.no)}</b><span>${esc(m.start.slice(5).replace("-", "/"))} 입실 · ${m.nights}박 → ${esc(OPS.Stays.addDays(m.start, m.nights).slice(5).replace("-", "/"))} 퇴실</span>${m.memo ? `<span class="w" style="display:inline">${esc(m.memo)}</span>` : ""}<button type="button" class="lnk" data-delstay="${esc(m.id)}">삭제</button></div><div class="w">${esc(whoLine(m))}</div></div>`).join("")}</div>` : ""}
      </section></div>`;
  }

  async function addStay() {
    if (pastBlock()) throw new Error(PAST_LOCK_MSG);   // [web] 2026-12-09 결정 96: 화면에서 숨긴 예약 추가 칸(지난 화면)에서 보내도 막는다
    const M = boardM();
    const b = $("asB") ? $("asB").value : (M.buildings[0] || {}).id;
    const no = String(+String($("asNo").value).replace(/호$/, "").trim() || "");
    const id = OPS.Rooms.roomId(b, no);
    const start = $("asStart").value, nights = Math.max(1, Math.min(60, parseInt($("asN").value, 10) || 0));
    st.addPrefill = { b, no, start, n: nights };
    if (!M.rooms[id]) throw new Error(((M.buildings.find(x => x.id === b) || {}).name || "") + " " + no + "호는 객실 목록에 없습니다.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error("입실일을 골라 주십시오.");
    const key = id + "|" + start + "|" + nights;
    const md = d => d.slice(5).replace("-", "/");
    const ck = OPS.Stays.check(d => baseState(id, d), st.manual.filter(m => m.roomId === id), start, nights);
    if (ck.dup === "manual") { st.forceAdd = null; throw new Error(`중복: ${no}호는 이미 직접 추가한 예약(${md(ck.with.start)} 입실 ${ck.with.nights}박)과 기간이 겹칩니다. 박수를 바꾸려면 그 예약을 삭제한 뒤 다시 넣어 주십시오.`); }
    if (ck.dup === "sheet") { st.forceAdd = null; throw new Error(`중복: 예약표에 ${no}호 ${md(start)} 입실이 이미 있습니다.`); }
    if (ck.nights.length && st.forceAdd !== key) {
      st.forceAdd = key;
      throw new Error(`${no}호는 예약표상 ${ck.nights.map(md).join(", ")} 밤에 투숙 중입니다. 조기 퇴실 등으로 비어 있는 것이 확인된 경우에만 한 번 더 눌러 추가하십시오.`);
    }
    const a = actor();
    await Store.set(COL.manualStays, id + "__" + start, { roomId: id, b, building: (M.buildings.find(x => x.id === b) || {}).name || "", no, start, nights, memo: OPS.mask(($("asMemo").value || "").trim()).slice(0, 60), by: a.name, uid: a.uid, role: a.role, at: Date.now(), propertyId: OPS.CTX.propertyId });
    st.forceAdd = null; st.addPrefill = null;
    st.addMsg = `${no}호 ${start.slice(5).replace("-", "/")} 입실 ${nights}박을 추가했습니다.`;
  }

  // [web] 2026-11-29 상태 색 통일: 청소·재실 칩도 현황판 띠와 같은 단계 색(cleanStage 하나로 정함). 어느 부서 화면이든 같은 상태 = 같은 색
  // [web] 2026-12-04 고정 규칙 문구("요청 시에만" · "청소 없는 날")는 프론트 · 관리 화면에만. 키핑 · 시설 화면은 전처럼 "요청 없음"
  function chip(x) { const t0 = OPS.Svc.status(x), t = (t0 === "요청 시에만" || t0 === "청소 없는 날") && !canRule() ? "요청 없음" : t0, c = cleanStage(x); return `<span class="chip ${c ? "cs cs-" + c.k : SVC_CLS[t] || ""}">${esc(t)}</span>`; }
  // [web] 읽음 표시: 프론트→키핑(퇴실 완료·재실 요청)은 "키핑 읽음", 키핑→프론트(입실 가능)는 "프론트 읽음"
  const rdWho = o => `${tAt(o)} ${nameOf(o.uid, o.by && o.by !== "(이름 없음)" ? o.by : "") || ""}`.trim();
  function foRead(x) {
    const s = x.s || {};
    if (x.type !== "out" || !s.done || s.ext) return "";
    if (OPS.Svc.foNeedsAck(x)) return `<span class="rdy-r no">프론트 읽지 않음</span>`;
    return s.foAck && s.foAck.at >= s.done.at ? `<span class="rdy-r yes">프론트 읽음 ${esc(rdWho(s.foAck))}</span>` : "";
  }
  function ackLine(x) {
    const s = x.s || {};
    if (OPS.Svc.hkNeedsAck(x)) return `<span class="rdy-r no">키핑 읽지 않음</span>`;
    if (s.done) return `<span class="w">완료 ${esc(whoLine(s.done, { short: true }))}${lnDoneTxt(s.done) || (s.done.small || s.done.large ? ` · 수건 작${s.done.small} 큰${s.done.large}` : "")}</span>${foRead(x)}`;
    if (s.hkAck) return `<span class="rdy-r yes">키핑 읽음 ${esc(rdWho(s.hkAck))}</span>`;
    return "";
  }

  // [web] 2026-12-09 재실 청소 요청 입력 칸(외출~복귀 · 복귀 모름 · 요청 종류 · 메모 · 저장 · 청소 X · 지우기 · 청소 종류). 칸 id(rf- · rt- · rn- · rk- · rm-)와 단추(data-svc)는 전과 같다 → 저장 · 검사 · 서버 규칙이 같다.
  //   대표 지시 2026-12-09("하단에 재실 청소요청은 따로 필요없어 이중화면이니까"): 프론트 · 관리 화면에서는 아래 목록 대신 방 창(청소표 호수를 누름) 안에서 연다. 고정 메모 추가 · 고치기(ERR-069)도 방 창에서 같다
  function stayReqEd(x) {
    const s = x.s || {}, r = s.reply || {};
    const sel0 = r.kinds || (s.reply ? [] : ["정비"]), sel = (x.base || x.kind) === "전체재실" && sel0.includes("전체 정비") ? sel0.concat("정비") : sel0;   // [web] 이미 전체 청소인 날에는 "전체 정비" 칸이 없으므로 "정비"로 보인다
    return `<div class="sedit req">
          <div class="acts" style="margin:0"><label class="tw">외출 시각<input type="time" id="rf-${esc(x.id)}" value="${esc(r.from || "")}"></label><span aria-hidden="true">~</span><label class="tw">복귀 예정 시각<input type="time" id="rt-${esc(x.id)}" value="${esc(r.to || "")}"></label><span class="reqk"><label class="tg noret" title="복귀 예정 시각을 모를 때: ${OPS.Svc.NORET_TO}까지 청소할 수 있는 것으로 저장합니다"><input type="checkbox" id="rn-${esc(x.id)}" data-noret="${esc(x.id)}" ${r.noRet ? "checked" : ""}> 복귀 모름 <small>(${OPS.Svc.NORET_TO}까지)</small></label></span></div>
          <div class="reqk" role="group" aria-label="요청한 청소">${OPS.Svc.REQ_KINDS.filter(k => k !== "전체 정비" || (x.base || x.kind) !== "전체재실").map((k, i) => `<label class="tg"><input type="checkbox" id="rk-${esc(x.id)}-${i}" name="rk-${esc(x.id)}" value="${esc(k)}" ${sel.includes(k) ? "checked" : ""}> ${esc(k === "정비" ? (x.base || x.kind) : k)}</label>`).join("")}</div>
          <input id="rm-${esc(x.id)}" placeholder="메모(선택) 예: 생수 2" value="${esc(r.items || "")}" maxlength="100">
          <div class="acts" style="margin:0"><button type="button" class="btn sm main" data-svc="req" data-id="${esc(x.id)}">저장</button><button type="button" class="btn sm" data-svc="refuse" data-id="${esc(x.id)}">청소 X</button>${s.reply && !s.reply.auto ? `<button type="button" class="btn sm" data-svc="clear" data-id="${esc(x.id)}">지우기</button>` : ""}<button type="button" class="btn sm" data-svc="close" data-id="${esc(x.id)}">닫기</button></div>
          <div class="acts kindsw" style="margin:0"><span class="sub" style="margin:0">청소 종류 ${kindChip(x.kind)}${OPS.Svc.reqFull(s) ? " (요청: 전체 정비 — 바꾸려면 위에서 \"전체 정비\"를 빼고 저장)" : s.kindSet ? " (직접 바꿈)" : ""}</span>${OPS.Svc.reqFull(s) ? "" : x.kind === "전체재실" ? `<button type="button" class="btn sm" data-svc="kindlite" data-id="${esc(x.id)}">재실청소로 변경</button>` : `<button type="button" class="btn sm" data-svc="kindfull" data-id="${esc(x.id)}">전체재실로 변경</button>`}${s.kindSet ? `<button type="button" class="lnk" data-svc="kindauto" data-id="${esc(x.id)}">자동(주기)으로 되돌리기</button>` : ""}</div>${fmAddLine(x)}</div>`;
  }
  // noStay = 「재실 청소 요청」 단락을 그리지 않는다(2026-12-09 대표 지시 — 청소표 카드와 이중 화면). 퇴실 단락은 그대로
  // [web] 퇴실 방 레이트 · 연장 · 우선 입력 칸(전 퇴실 목록 그대로 — 칸 id(lt- · pt-)와 단추(data-svc)가 같아 저장 · 검사 · 서버 규칙이 같다). 2026-12-12 청소표 표 줄에서도 같은 칸을 연다
  function foOutEd(x, need) {
    const s = x.s || {};
    return `<div class="sedit"><div class="acts" style="margin:0;flex-wrap:wrap">
            ${s.co ? "" : `<label class="tw">레이트<input type="time" id="lt-${esc(x.id)}" value="${esc(s.late ? s.late.time : "13:00")}"></label><button type="button" class="btn sm main" data-svc="late" data-id="${esc(x.id)}">레이트 지정</button>
            <button type="button" class="btn sm" data-svc="ext" data-id="${esc(x.id)}">연장(오늘 청소 없음)</button>`}
            <label class="tw">입실<input type="time" id="pt-${esc(x.id)}" value="${esc(s.prio ? s.prio.time : "15:00")}"></label><button type="button" class="btn sm" data-svc="prio" data-id="${esc(x.id)}">우선 준비</button>${s.prio ? `<button type="button" class="btn sm" data-svc="unprio" data-id="${esc(x.id)}">우선 해제</button>` : ""}
            ${need ? "" : `<button type="button" class="btn sm" data-svc="close" data-id="${esc(x.id)}">닫기</button>`}</div>
          <p class="sub hint" style="margin:6px 0 0">연장은 예약표에 적어야 다음 날부터 연박으로 잡힙니다(예약표에 적으면 10분 안에 반영).</p></div>`;
  }
  function foView(list, ro, noStay) {
    const stay = list.filter(x => x.type === "stay").sort((a, b) => (a.s.reply ? 1 : 0) - (b.s.reply ? 1 : 0) || (+a.r.no - +b.r.no));
    const out = list.filter(x => x.type === "out").sort((a, b) => (OPS.Svc.foNeeds(b) ? 1 : 0) - (OPS.Svc.foNeeds(a) ? 1 : 0) || (a.s.co ? 1 : 0) - (b.s.co ? 1 : 0) || (b.sameDayIn ? 1 : 0) - (a.sameDayIn ? 1 : 0) || (+a.r.no - +b.r.no));
    const ready = out.filter(x => x.s.done && !x.s.ext).length, ing = out.filter(x => !x.s.done && (x.s.start || x.s.cleaned)).length;
    const stayRow = x => {
      const s = x.s, editing = st.svcEdit === x.id && !ro, r = s.reply || {}, rt = reqTail(x) || (!s.reply && x.fmemo ? "고정 메모: " + x.fmemo : "");   // [web] 2026-12-05 요청이 "정비"뿐이면 요청 글이 곧 청소 유형 → 앞의 색 꼬리표와 같은 말이라 한 번만
      return `<div class="srow ${tyCls(x)} ${OPS.Svc.hkNeedsAck(x) ? "pend" : ""}">
        <div class="sh">${bulkBox(x)}<b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${foAsg(x.id)}${kChip(x)}${forceChip(x)}${chip(x)}${r.window ? `<span class="chip k">${esc(r.window)}</span>` : ""}${s.sent ? `<span class="chip ok notechip" title="재실 안내 ${esc(s.sent.via || "")}">안내 보냄 ${esc(tAt(s.sent))}</span>` : ""}${r.auto === "rule" && ruleChip(x) ? "" : autoChip(s)}${ro ? ruleChip(x) : ruleChipBtn(x)}${rt ? `<span class="w fmemo" style="display:inline">${esc(rt)}</span>` : ""}</div>
        <div class="sa">${stageMenuBtn(x, ro)}${ro ? "" : `<button type="button" class="btn sm ${s.reply ? "" : "main"}" data-svc="edit" data-id="${esc(x.id)}">${s.reply ? "요청 수정" : "요청 입력"}</button>`}${s.reply && !s.reply.auto ? `<span class="w">${esc(whoLine(s.reply, { short: true }))}</span>` : ""}${ackLine(x)}</div>
        ${editing ? stayReqEd(x) : ""}
        ${ro ? "" : fmEditBox(x)}
      </div>`;
    };
    const outRow = x => {
      const s = x.s, need = OPS.Svc.foNeeds(x), editing = (st.svcEdit === x.id || need) && !ro;
      const foA = !ro && st.role === "FO" && OPS.Svc.foNeedsAck(x);   // [web] 입실 가능을 프론트가 아직 안 읽음
      const foC = !ro && st.role === "FO" && OPS.Svc.foCoNeedsAck(x);   // [web] 키핑이 직접 퇴실 확인
      const hkCo = s.co && s.co.role && s.co.role !== "FO", coDept = hkCo ? OPS.deptName(s.co.role) : "";
      const stage = s.done ? "" : s.cleaned ? `청소 끝 ${tAt(s.cleaned)}` : s.start ? `청소 시작 ${tAt(s.start)}` : "";
      return `<div class="srow ${tyCls(x)} ${need || foA || foC ? "pend blinkrow" : OPS.Svc.hkNeedsAck(x) ? "pend" : ""}">
        ${hkCo && !s.done ? `<div class="sx">${esc(coDept)}에서 손님 퇴실을 확인했습니다(${esc(tAt(s.co))} · ${esc(nameOf(s.co.uid, s.co.by) || coDept)}). 프론트 퇴실 완료는 따로 누르지 않아도 됩니다.</div>` : ""}
        <div class="sh"><b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${foAsg(x.id)}${kChip(x)}${x.sameDayIn ? `<span class="chip in">당일 입실</span>` : ""}${fmChip(x.id)}${chip(x)}${s.prio ? `<span class="chip k">우선 ${esc(s.prio.time)}</span>` : ""}${s.late && s.co ? `<span class="chip k">레이트 ${esc(s.late.time)}</span>` : ""}${s.pwGiven ? `<span class="chip warn">비번 제공</span>` : ""}${(x.rule || x.fmemo) && canRule() ? (ro ? `<span class="chip warn" title="이 객실에 고정 청소 규칙(${esc(x.rule ? OPS.Svc.ruleLabel(x.rule) : "메모만")})이 있습니다. 손님이 바뀌면 객실 상세에서 해제하십시오">고정 규칙 있음</span>` : `<button type="button" class="chip warn chipb" data-room="${esc(x.id)}" title="이 객실에 고정 청소 규칙(${esc(x.rule ? OPS.Svc.ruleLabel(x.rule) : "메모만")})이 있습니다. 손님이 바뀌면 객실 상세에서 해제하십시오" aria-label="고정 규칙 있음 — 객실 상세 열기">고정 규칙 있음 ›</button>`) : ""}${stage ? `<span class="w" style="display:inline">${esc(stage)}</span>` : ""}</div>${miniSteps(x)}
        ${need ? `<div class="sx warnt">키핑이 ${esc(tAt(s.stillIn))}에 방문했는데 아직 손님이 있습니다. 레이트·연장·퇴실 완료 중 하나로 답해 주십시오.</div>` : ""}
        <div class="sa">${stageMenuBtn(x, ro)}${foC ? `<button type="button" class="btn sm main" data-svc="foco" data-id="${esc(x.id)}">${esc(coDept)} 퇴실 확인 읽음</button>` : ""}${foA ? `<button type="button" class="btn sm main" data-svc="foack" data-id="${esc(x.id)}">입실 가능 확인</button>` : ""}${ro ? "" : `<label class="tg"><input type="checkbox" data-svc="pw" data-id="${esc(x.id)}" ${s.pwGiven ? "checked" : ""}> 비번 제공</label>
          ${s.co ? `<button type="button" class="btn sm" data-svc="unco" data-id="${esc(x.id)}" title="누르면 퇴실 완료 취소">${hkCo ? coDept + " 퇴실 확인" : "퇴실 완료"} ${esc(tAt(s.co))}</button>` : s.ext ? `<button type="button" class="btn sm" data-svc="unext" data-id="${esc(x.id)}">연장 취소</button>` : `<button type="button" class="btn sm main" data-svc="co" data-id="${esc(x.id)}">퇴실 완료</button>`}
          ${need ? "" : `<button type="button" class="btn sm" data-svc="edit" data-id="${esc(x.id)}">레이트·연장·우선</button>`}`}${ackLine(x)}</div>
        ${editing ? foOutEd(x, need) : ""}
      </div>`;
    };
    // [web] 단락별로 나눠 제목을 누르면 펼치고 접는다
    const fo = st.role === "FO" && !ro;
    const sNo = stay.filter(x => !x.s.reply && !x.s.done && !(canRule() && OPS.Svc.ruleSkip(x))), sReq = stay.filter(x => x.s.reply && !x.s.done), sDn = stay.filter(x => x.s.done);
    const sRule = canRule() ? stay.filter(x => OPS.Svc.ruleSkip(x)) : [];   // [web] 2026-12-04 고정 규칙으로 오늘 청소가 없는 객실(요청 있을 때만 · 지정 요일이 아님) — "요청 없음"으로 세지 않는다
    const oAns = out.filter(x => OPS.Svc.foNeeds(x)), oPre = out.filter(x => !x.s.co && !x.s.ext && !x.s.done && !OPS.Svc.foNeeds(x));
    const oIng = out.filter(x => x.s.co && !OPS.Svc.isReady(x.s) && !x.s.ext), oRdy = out.filter(x => OPS.Svc.isReady(x.s) && !x.s.ext), oExt = out.filter(x => x.s.ext);   // [web] VIP 인스펙 대기는 아직 청소 중 쪽
    // [web] 여러 실 한꺼번에: 고른 방에 같은 시간대 요청 또는 청소 X
    const bulk = !ro && !!st.bulk, sel = st.bulkSel || (st.bulkSel = new Set());
    const bulkBar = ro ? "" : !bulk ? `<div class="acts" style="margin:6px 0"><button type="button" class="btn sm" data-bulk="on">여러 실 한꺼번에 입력</button></div>`
      : `<div class="bulkbar"><b>선택 ${sel.size}실</b>
        <label class="tw">외출 시각<input type="time" id="bkF" value="${esc(st.bkF || "10:00")}"></label><span aria-hidden="true">~</span><label class="tw">복귀 예정 시각<input type="time" id="bkT" value="${esc(st.bkT || "12:00")}"></label>
        <button type="button" class="btn sm main" data-bulk="req" ${sel.size ? "" : "disabled"}>선택 ${sel.size}실 요청 저장</button><button type="button" class="btn sm" data-bulk="refuse" ${sel.size ? "" : "disabled"}>선택 ${sel.size}실 청소 X</button>
        <button type="button" class="lnk" data-bulk="allno">직접 입력 안 한 방 전부 고르기</button><button type="button" class="lnk" data-bulk="none">고르기 해제</button><button type="button" class="lnk" data-bulk="off">끝내기</button></div>`;
    const bulkBox = x => bulk && x.type === "stay" && !x.s.done ? `<input type="checkbox" class="bkc" data-bulkid="${esc(x.id)}" ${sel.has(x.id) ? "checked" : ""} aria-label="${esc(rLabel(x.r))} 고르기">` : "";
    if (!noStay) st.bulkIds = { no: stay.filter(x => !x.s.done && (!x.s.reply || (x.s.reply.auto && x.s.reply.auto !== "sheetNewer")) && !x.rule).map(x => x.id) };   // 고정 규칙 객실은 "전부 고르기"에 넣지 않는다
    const stayCard = noStay ? "" : `<section class="card" id="sv-stay"><h2>재실 청소 요청 <span class="c">${stay.length}</span></h2>${bulk ? `<p class="sub" style="margin:4px 0"><b>여러 실 입력 중</b> — 아래에서 방을 고르고, 화면 아래 줄에서 시간대를 정해 저장합니다.</p>` : bulkBar}<p class="sub hint">${OPS.CTX.stayPolicy === "default" ? `요청이 없는 재실은 기본 정비(${esc(OPS.CTX.stayWin || "10:00~16:00")})로 키핑에 갑니다. 청소를 원하지 않는 객실만 "청소 X"로 남기십시오.` : "청소표의 재실 객실입니다. 손님의 외출 시각 · 복귀 예정 시각(모르면 \"복귀 모름\")과 요청 종류를 적으면 키핑 화면에 바로 뜹니다. 적지 않은 객실은 청소하지 않습니다. 청소표 메모에 시간이 있으면 자동으로 채웁니다."} 단락 제목을 누르면 펼치고 접습니다.</p>${stay.length
        ? secBlock("fo-s-no", "요청 없음(입력 전)", sNo, stayRow) + secBlock("fo-s-req", "요청함·정비 대기", sReq, stayRow) + (sRule.length ? secBlock("fo-s-rule", "고정 규칙 · 오늘 청소 없음", sRule, stayRow, { open: false, note: "손님이 요청하면 여기서 요청을 입력하십시오. 그날은 그 요청이 먼저입니다" }) : "") + secBlock("fo-s-done", "청소 완료", sDn, stayRow, { open: false })
        : `<div class="empty">재실 객실이 없습니다.</div>`}${bulk ? bulkBar : ""}</section>`;
    return stayCard + `<section class="card" id="sv-out"><h2>퇴실 <span class="c">${out.length}</span></h2><p class="sub">입실 가능 <b>${ready}</b>실 · 청소 중 ${ing}실.<span class="hint"> 먼저 필요한 객실은 "우선 준비"로 입실 시각을 걸면 키핑 목록 맨 위로 갑니다. 단락 제목을 누르면 펼치고 접습니다.</span></p>${out.length
        ? secBlock("fo-o-ans", "답할 것(손님 아직 있음)", oAns, outRow) + secBlock("fo-o-pre", "퇴실 전", oPre, outRow) + secBlock("fo-o-ing", "청소 중(퇴실 확인~인스펙 대기)", oIng, outRow, fo ? { unread: OPS.Svc.foCoNeedsAck, ackAct: "fo" } : {})
          + secBlock("fo-o-rdy", "입실 가능", oRdy, outRow, fo ? { open: false, unread: OPS.Svc.foNeedsAck, ackAct: "fo" } : { open: false }) + secBlock("fo-o-ext", "연장·청소 없음", oExt, outRow, { open: false })
        : `<div class="empty">퇴실 객실이 없습니다.</div>`}</section>`;
  }

  function hkView(list, allB) {
    // [web] 내 방: 청소표 담당(또는 부서장이 바꾼 담당)이 나인 방만 — 본관·신관 모두에서
    allB = allB || list;
    const me = myName(), all = list, mineOn = !st.asgWho && !!me && mem.get("hkMine", asgBoss() ? "0" : "1") === "1";   // 2026-12-06 키핑 부서장은 처음부터 전체(배정하는 사람). 직원은 내 방
    const mineList = me ? allB.filter(x => isMine(x.id, me)) : [];
    const myN = mineList.length, anyAsg = allB.some(x => asgOf(x.id)), noAsg = all.filter(x => !asgOf(x.id)).length;
    if (mineOn) list = mineList;
    const rowAsg = id => st.asgEdit && canAssignRoom(id) ? asgSel(id) : mineOn ? "" : asgChip(id);
    const personal = OPS.Auth && OPS.Auth.kind === "personal", names = asgNames();
    const mineBar = `<section class="card minebar"><div class="mrow">
        ${me ? `<span class="mme"><b>${esc(me)}</b>님 담당 <b>${myN}</b>실</span>${personal ? "" : `<button type="button" class="lnk" data-hkme="">이름 바꾸기</button>`}
          <div class="chips mchips"><button type="button" data-hkmine="1" aria-pressed="${mineOn}">내 방 <b>${myN}</b></button><button type="button" data-hkmine="0" aria-pressed="${!mineOn}">전체${multiB() ? " " + esc((boardM().buildings.find(b => b.id === st.svcB) || {}).name || "") : ""} <b>${all.length}</b></button></div>`
        : `<label class="f mpick">내 이름을 고르면 내 방만 봅니다<select id="hkMeSel"><option value="">이름 고르기</option>${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select></label>`}
        ${canAssign() ? `<button type="button" class="btn sm" data-asgedit="1" aria-pressed="${!!st.asgEdit}">${st.asgEdit ? "담당 바꾸기 끝" : "담당 바꾸기"}</button>` : ""}</div>
      ${!anyAsg ? `<p class="sub hint">오늘 청소표에 담당이 없습니다. 청소표 담당 칸에 이름을 적어 올리거나${canAssign() ? " \"담당 바꾸기\"로 정하십시오." : " 부서장에게 요청하십시오."}</p>`
        : me && !myN ? `<p class="sub warnt">${esc(me)} 이름으로 배정된 방이 없습니다. 청소표의 이름 표기를 확인하거나 "전체"를 보십시오.</p>`
        : canAssign() && noAsg ? `<p class="sub">담당이 없는 방 ${noAsg}실</p>` : ""}
      ${st.asgEdit ? asgTool() + `<p class="sub hint">방마다 담당을 고르면 바로 저장됩니다. "청소표대로"를 고르면 청소표 담당으로 돌아갑니다.</p>` : ""}</section>`;
    // v0.20: 단락(퇴실 청소·재실 청소) 안에서 할 것·퇴실 전·완료·요청 없음을 모두 보인다. 완료해도 사라지지 않는다.
    const n = [0, 1, 2, 3, 4, 5, 6, 8], byNo = (a, b) => (+a.r.no - +b.r.no);
    const row = x => {
      const s = x.s, need = OPS.Svc.hkNeedsAck(x);
      const what = x.type === "out" ? `퇴실 ${esc(tAt(s.co))}${s.prio ? ` · <b class="warnt">${esc(s.prio.time)} 입실 우선</b>` : x.sameDayIn ? ` · <b class="warnt">당일 입실</b>` : ""}${s.cleaned ? ` · 청소 끝 ${esc(tAt(s.cleaned))}` : s.start ? ` · 청소 중` : ""}` : !s.reply ? `<b class="warnt">${esc(String(x.day))}일째 점검(요청 없음, 프론트와 시간 맞추기)</b>` : s.reply.type === "time" ? `<b>${esc(s.reply.window)}</b>${s.reply.kinds && reqTail(x) ? ` · <span class="fmemo">${esc(reqTail(x))}</span>` : ""}` : "청소 X · 요청만";   // [web] 2026-12-05 청소 유형은 줄 앞의 색 꼬리표(kChip) 하나로
      // [web] 새로 온 줄도 바로 "청소 시작"(시작하면 확인도 같이 남는다)
      const stageBtn = x.type !== "out" ? "" : !s.start ? `<button type="button" class="btn sm main" data-svc="start" data-id="${esc(x.id)}">청소 시작</button>` : !s.cleaned ? `<button type="button" class="btn sm main" data-svc="cleaned" data-id="${esc(x.id)}">청소 끝 → 인스펙 대기</button>` : "";
      return `<div class="srow ${tyCls(x)} ${need ? "pend blinkrow" : ""}">
        <div class="sh"><b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${rowAsg(x.id)}${fmChip(x.id)}${kChip(x)}<span>${what}</span></div>${miniSteps(x)}
        ${s.reply && s.reply.items && !s.reply.kinds ? `<div class="sx">요청: ${esc(s.reply.items)}</div>` : ""}${s.memo && s.memo.text ? `<div class="sx">추가: ${esc(s.memo.text)}</div>` : ""}${x.type === "stay" && x.fmemo && !(s.reply && s.reply.type === "time" && s.reply.kinds) ? `<div class="sx fmemo">고정 메모: ${esc(x.fmemo)}</div>` : ""}
        <div class="sa">${need ? `<button type="button" class="btn sm main" data-svc="ack" data-id="${esc(x.id)}">확인</button>` : `<span class="w">확인 ${esc(tAt(s.hkAck))}</span>`}
          ${s.done ? "" : lnLine(x) || `<label class="tw">페이스<select id="ts-${esc(x.id)}">${n.map(v => `<option>${v}</option>`).join("")}</select></label><label class="tw">바스<select id="tl-${esc(x.id)}">${n.map(v => `<option>${v}</option>`).join("")}</select></label>`}
          ${stageBtn}${x.type === "out" && s.start && !s.cleaned && OPS.HkLinen ? OPS.HkLinen.dirtyBtn(x.id, !!(st.dirtyPick || {})[x.id]) : x.type === "out" && s.cleaned && OPS.HkLinen ? (dirtyFix() ? OPS.HkLinen.dirtyBtn(x.id, OPS.HkLinen.isDirty(s), "lnk") : OPS.HkLinen.isDirty(s) ? `<span class="chip">더티룸</span>` : "") : ""}${lnAddBtn(x)}<button type="button" class="btn sm ${x.type === "out" && s.cleaned ? "main" : ""}" data-svc="done" data-id="${esc(x.id)}">${x.type === "out" ? "인스펙 완료 → 입실 가능" : "청소 완료"}</button></div>
      </div>`;
    };
    // 퇴실 완료 전: 방문했는데 손님이 있으면 프론트에 알린다(톡방의 "아직 퇴실 안 하셨다고 합니다")
    const preRow = x => `<div class="srow ${tyCls(x)}"><div class="sh"><b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${rowAsg(x.id)}${kChip(x)}${chip(x)}${x.s.prio ? `<span class="chip k">${esc(x.s.prio.time)} 입실 우선</span>` : ""}</div>${miniSteps(x)}
      <div class="sa">${x.s.ext ? "" : `<button type="button" class="btn sm main" data-svc="hkcostart" data-id="${esc(x.id)}" title="손님이 나간 것을 확인했을 때만. 프론트에 알림이 갑니다">퇴실 확인·청소 시작</button>`}${x.s.stillIn && OPS.Svc.foNeeds(x) ? `<span class="w warnt">프론트 답 기다리는 중 (${esc(tAt(x.s.stillIn))} 알림)</span>` : `<button type="button" class="btn sm" data-svc="stillin" data-id="${esc(x.id)}">아직 손님 있음 → 프론트에 알림</button>`}</div></div>`;   // [web] 키핑 퇴실 확인
    const doneRow = x => { const r = x.s.reply; const what = x.type === "out" ? "퇴실" : r && r.window ? r.window + (r.kinds && reqTail(x) ? " · " + reqTail(x) : "") : "";
      return `<div class="srow donerow ${tyCls(x)}"><div class="sh"><b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${rowAsg(x.id)}${kChip(x)}${chip(x)}<span class="w" style="display:inline">${esc(what)}</span>${ackLine(x)}${(x.type === "out" || OPS.HkLinen && OPS.HkLinen.isDirty(x.s)) && OPS.HkLinen ? (dirtyFix() ? OPS.HkLinen.dirtyBtn(x.id, OPS.HkLinen.isDirty(x.s), "lnk") : OPS.HkLinen.isDirty(x.s) ? `<span class="chip">더티룸</span>` : "") : ""}${lnAddBtn(x, "lnk")}<button type="button" class="lnk" data-svc="undone" data-id="${esc(x.id)}">완료 취소</button></div></div>`; };
    const offRow = x => `<div class="srow donerow ${tyCls(x)}"><div class="sh"><b class="sn">${esc(rLabel(x.r))}</b>${vipChip(x.id)}${rowAsg(x.id)}${kChip(x)}${chip(x)}${x.type === "stay" && x.fmemo ? `<span class="w fmemo" style="display:inline">고정 메모: ${esc(x.fmemo)}</span>` : ""}</div></div>`;
    const outs = list.filter(x => x.type === "out"), stays = list.filter(x => x.type === "stay");
    const oTodo = OPS.Svc.hkSort(outs.filter(OPS.Svc.hkTodo));
    const oPre = outs.filter(x => !x.s.co && !x.s.ext && !x.s.done).sort(byNo);
    const oExt = outs.filter(x => x.s.ext && !x.s.done).sort(byNo);
    const oDone = outs.filter(x => x.s.done).sort((a, b) => b.s.done.at - a.s.done.at);
    const sTodo = OPS.Svc.hkSort(stays.filter(OPS.Svc.hkTodo));
    const sDone = stays.filter(x => x.s.done).sort((a, b) => b.s.done.at - a.s.done.at);
    const sOff = stays.filter(x => !x.s.done && !OPS.Svc.hkTodo(x)).sort(byNo);
    const prog = (d, all) => `<span class="prog" aria-label="완료 ${d} / ${all}"><i style="width:${all ? Math.round(d / all * 100) : 0}%"></i></span><span class="c">완료 ${d} / ${all}</span>`;
    return { bar: mineBar, body: `<section class="card" id="sv-out"><h2>퇴실 청소 ${prog(oDone.length, outs.length)}</h2><p class="sub hint">당일 입실·우선 준비 객실이 맨 위입니다. 깜빡이는 줄은 새로 들어온 내용이니 확인을 눌러 주십시오. 완료한 객실도 아래에 남습니다.</p>
        ${outs.length ? secBlock("hk-o-todo", "할 청소", oTodo, row, { unread: OPS.Svc.hkNeedsAck, ackAct: "ack" }) + secBlock("hk-o-pre", "퇴실 전", oPre, preRow, { note: "손님이 나간 것을 확인했으면 \"퇴실 확인·청소 시작\"을 누르십시오. 프론트가 퇴실 완료를 눌러도 할 청소로 올라갑니다" }) + secBlock("hk-o-done", "완료", oDone, doneRow, { open: false }) + secBlock("hk-o-ext", "연장·청소 없음", oExt, offRow, { open: false }) : `<div class="empty">오늘 퇴실 객실이 없습니다.</div>`}
        ${outs.length && !oTodo.length && !oPre.length && oDone.length ? `<p class="okline">퇴실 청소를 모두 마쳤습니다.</p>` : ""}</section>
      <section class="card" id="sv-stay"><h2>재실 청소 ${prog(sDone.length, sTodo.length + sDone.length)}</h2><p class="sub hint">요청 시간순입니다. ${OPS.CTX.stayPolicy === "default" ? "요청이 없는 재실은 기본 정비 시간대로 들어와 있습니다." : "요청이 없는 객실은 청소하지 않습니다."}</p>
        ${stays.length ? secBlock("hk-s-todo", "할 재실 청소", sTodo, row, { unread: OPS.Svc.hkNeedsAck, ackAct: "ack" }) + secBlock("hk-s-done", "완료", sDone, doneRow, { open: false }) + secBlock("hk-s-off", "요청 없음·청소 X", sOff, offRow, { open: false, note: "청소하지 않는 재실 객실" }) : `<div class="empty">오늘 재실 객실이 없습니다.</div>`}
        ${sTodo.length + sDone.length && !sTodo.length ? `<p class="okline">재실 청소 요청을 모두 마쳤습니다.</p>` : ""}</section>` };
  }

  // [web] 2026-12-07 청소 정산 자동: 완료를 누르는 순간 화면에 보이는 청소 종류(kChip과 같은 값) · 객실 마스터의 객실구분.
  //   청소 대상 목록에 없는 방은 종류를 추측하지 않고 비운다. 업체는 지점에 한 곳이라 여기 남기지 않는다(정산 화면이 설정에서 읽음)
  const doneSnapOf = (id, room) => { const x = svcRows().find(y => y.id === id); return { kind: x ? x.kind : "", rtype: sheetTypeOf(id) || (room && room.type) || "", ln: x ? lnPick(x) : null, rc: x && lnPick(x) ? rcPick(x) : null, lnc: x ? lncOf(x) : null, dirty: !!(x && x.type === "out" && (st.dirtyPick || {})[id]), insp: (st.inspIn || {})[id] || null }; };   // dirty = [더티룸](2026-12-08, 재실 방만)   // ln = 린넨 투입(기준표 기본값 또는 고친 값, 없으면 null)
  // 센 값(st.lnIn) → 도장의 lnc · 퇴실 방 완료는 청소 끝 도장의 lnc를 그대로
  const lncOf = x => { const i = (st.lnIn || {})[x.id]; if (i) return { m: i.m, dev: i.dev }; const c = x.type === "out" && x.s && x.s.cleaned && x.s.cleaned.lnc; return c || null; };
  async function svcAct(act, id, el) {
    // [web] 2026-12-09 결정 146: 룸메이드는 남의 방 청소 단계를 누를 수 없다(화면). 서버 0053이 들어오면 서버에서도 막는다
    if (OWN_ACTS.has(act) && ownStop(id)) return;
    // [web] 2026-12-09 린넨 직접 입력: 키핑이 청소 끝 · 완료를 누르면 먼저 세는 창(센 뒤 창의 [이대로 …]가 이 함수를 다시 부른다)
    if ((act === "cleaned" || act === "done") && !(st.lnIn || {})[id] && !pastBlock()) { const x0 = svcRows().find(y => y.id === id); if (lnCountOpen(x0, act)) return; }
    // [web] 2026-12-09 인스펙(대표 결정 136 = 나): 룸메이드가 완료를 누르면 린넨 세기 다음에 인스펙 창. 창의 맨 아래 단추가 이 함수를 다시 부른다
    if (act === "done" && !(st.inspIn || {})[id] && !pastLock()) { const x1 = svcRows().find(y => y.id === id); if (inspNeed(x1) && inspOpen(id)) return; }
    const cur = st.svc[id] || null, a = actor(), T = st.rdate, S = OPS.Svc;
    const room = boardM().rooms[id];
    if (act !== "close" && pastBlock()) { st.svcEdit = null; return; }   // [web] 2026-12-09 결정 96: 이틀 전 날짜는 보기만
    // [web] 내일(예정) 화면에서 퇴실·청소 단계를 누르면 그날 기록이 미리 생긴다 → 막는다(레이트·우선·연장 같은 예약은 허용)
    if (FO_ONLY_ACTS.has(act) && !(st.role === "FO" || OPS.isMgr(st.role))) { flash("청소 종류·재실 요청·VIP·레이트·연장·우선 준비는 프론트가 정합니다. 손님 요청은 프론트에 전달해 주십시오."); return; }
    if (TODAY_ONLY.has(act) && T > OPS.ymd(Date.now())) { flash("내일(예정) 화면입니다. 퇴실·청소 기록은 그날 화면에서 남겨 주십시오."); return; }
    // [web] 2026-11-30(3단계-5) 끝나지 않은 시설 업무가 있는 객실을 입실 가능으로: 막지는 않되 사유 필수(전에는 확인창).
    //   사유는 객실 기록(log)과 그 시설 업무 이력(댓글)에 남고, 운영 상황판 손볼 곳에 "하자 있는 채 입실 가능"으로 뜬다
    let defWhy = "", defFm = [];
    if (act === "done" && room) {
      const rs = roomState(id, T); defFm = openFm(id);
      if (rs && (rs.stay === "퇴실" || rs.stay === "퇴실·입실") && defFm.length) {
        defWhy = OPS.mask(String(prompt(`${room.no}호에 끝나지 않은 시설 업무 ${defFm.length}건이 있습니다.\n· ${defFm.slice(0, 3).map(t => t.title).join("\n· ")}\n\n그래도 입실 가능으로 바꾸려면 사유를 적어 주십시오(필수).\n예: 수리 완료 구두 확인 / 손님 동의 후 입실`) || "").trim()).slice(0, 120);
        if (!defWhy) { flash("사유가 없어 입실 가능으로 바꾸지 않았습니다."); return; }
      } else defFm = [];
    }
    // [web] 2026-12-02 누른 결과가 바로 보이게: 저장하는 동안 버튼을 막고(두 번 누름 방지), 끝나면 화면 아래에 "저장됨" 문구
    const btn = el && el.tagName === "BUTTON" && act !== "edit" && act !== "close" ? el : null, btnTxt = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "저장 중…"; }
    try {
      let doc = null;
      if (act === "takeover") {   // [web] 2026-12-09 결정 146: [이 방 내가 할게요] = 담당을 나(계정)로(기존 setAsg — 감사 기록 0039 자동, 원래 담당에게는 「배정 변경 표시」, 부서장에게는 "청소표와 다름")
        if (!ownGate()) return;
        if (hkAway(id)) { ownStop(id); return; }   // 2026-12-12 결정 200 = 가: 다른 동 방은 맡을 수도 없다
        if (T !== OPS.ymd(Date.now())) { flash("오늘 화면에서만 맡을 수 있습니다."); return; }
        const A = OPS.Auth; doc = await S.setAsg(T, id, cur, a, myName(), A && A.kind === "personal" ? A.uid : "");
        tabMem.set("fsAllM", "");   // 2026-12-17 맡은 뒤에는 내 방 목록으로 돌아간다
      }
      else if (act === "send") doc = await S.send(T, id, cur, a, noteVia());   // [web] 2026-12-07 재실 안내 발송: 수단 = 마지막에 고른 것
      else if (act === "unsend") doc = await S.unsend(T, id, cur, a);
      else if (act === "edit") { st.svcEdit = st.svcEdit === id ? null : id; render(); return; }
      else if (act === "close") { st.svcEdit = null; render(); return; }
      else if (act === "time") { doc = await S.replyTime(T, id, cur, a, $("sw-" + id).value, $("si-" + id).value); st.svcEdit = null; }
      else if (act === "req") { doc = await S.request(T, id, cur, a, { from: $("rf-" + id).value, to: $("rt-" + id).value, noRet: !!($("rn-" + id) || {}).checked, kinds: Array.from(document.querySelectorAll(`input[name="rk-${CSS.escape(id)}"]:checked`)).map(c => c.value), memo: $("rm-" + id).value }); st.svcEdit = null; }
      else if (act === "refuse") { doc = await S.replyRefuse(T, id, cur, a, ""); st.svcEdit = null; }
      else if (act === "none") { doc = await S.replyNone(T, id, cur, a); st.svcEdit = null; }
      else if (act === "clear") { doc = await S.clearReply(T, id, cur, a); st.svcEdit = null; }
      else if (act === "co") doc = await S.checkout(T, id, cur, a, room);
      else if (act === "unco") doc = await S.undoCheckout(T, id, cur, a);
      else if (act === "pw") doc = await S.setPwGiven(T, id, cur, a, el.checked);
      else if (act === "ack") doc = await S.ack(T, id, cur, a);
      else if (act === "foack") doc = await S.foAck(T, id, cur, a);
      else if (act === "foco") doc = await S.foCoAck(T, id, cur, a);
      else if (act === "hkco" || act === "hkcostart") doc = await S.hkCheckout(T, id, cur, a, room, act === "hkcostart");
      else if (act === "done") doc = await S.done(T, id, cur, a, ($("ts-" + id) || {}).value, ($("tl-" + id) || {}).value, doneSnapOf(id, room));
      else if (act === "undone") doc = await S.undoDone(T, id, cur, a);
      else if (act === "stillin") doc = await S.stillIn(T, id, cur, a);
      else if (act === "kindfull" || act === "kindlite" || act === "kindauto") doc = await S.setKind(T, id, cur, a, act === "kindfull" ? "전체재실" : act === "kindlite" ? "재실청소" : "");
      else if (act === "late") { doc = await S.late(T, id, cur, a, nearInput(el, "lt-" + id)); st.svcEdit = null; }
      else if (act === "ext") { doc = await S.ext(T, id, cur, a, true); st.svcEdit = null; }
      else if (act === "unext") doc = await S.ext(T, id, cur, a, false);
      else if (act === "prio") { doc = await S.prio(T, id, cur, a, nearInput(el, "pt-" + id)); st.svcEdit = null; }
      else if (act === "unprio") doc = await S.prio(T, id, cur, a, "");
      else if (act === "start") doc = await S.start(T, id, cur, a);
      else if (act === "vipset" || act === "vipclr") {
        if (!canVipReg()) { flash("VIP 지정은 프론트·관리자가 합니다. 손님 요청은 프론트에 전달해 주십시오."); return; }
        if (act === "vipclr") { if (!confirm(`${room ? room.no + "호 " : ""}VIP 지정을 해제할까요?`)) return; doc = await S.setVip(T, id, cur, a, null); }
        else {
          const box = el && el.closest(".vipbox"), note = box ? (box.querySelector(".vipnote") || {}).value || "" : "", scope = box ? (box.querySelector(".vipscope") || {}).value : "day";
          doc = await S.setVip(T, id, cur, a, note);
          if (scope === "stay") for (const d of vipDates(id)) if (d !== T) await S.setVip(d, id, null, a, note);
          flash(`${room ? room.no + "호 " : ""}VIP 지정${scope === "stay" ? ` (${vipDates(id).length}일)` : ""} — 키핑 부서장·관리자 인스펙 후 입실 가능`);
        }
      }
      else if (act === "vipok" || act === "vipun") { if (!canVip()) { flash("VIP 인스펙은 키핑 부서장·관리자가 합니다."); return; } doc = await S.vipOk(T, id, cur, a, act === "vipok"); }
      else if (act === "cleaned") { doc = await S.cleaned(T, id, cur, a, doneSnapOf(id, room)); if (doc && fieldSimple() && S.hkNeedsAck({ type: "out", s: doc })) doc = await S.ack(T, id, doc, a); }   // [web] 2026-12-06 단순 화면: 시작 · 끝을 누르면 새 내용 확인도 같이 남긴다
      if (doc && defWhy) {   // [web] 하자 있는 채 입실 가능: 객실 기록 + 업무 이력
        doc = await S.defectOk(T, id, doc, a, defWhy, defFm.map(t => t.id));
        for (const t of defFm) { try { await Core.comment(t, "하자 있는 채 입실 가능 처리 — 사유: " + defWhy, a); } catch (e2) {} }
      }
      if (doc) {
        st.svc[id] = Object.assign({ id: OPS.Svc.sid(T, id) }, doc);
        st.okMsg = act === "vipset" ? "" : act === "takeover" ? `✓ ${room ? rLabel(room) + "호 " : ""}내 담당이 됐습니다 → 이제 청소 단추를 누르세요(시작 전에 청소표 담당이 바뀌면 청소표대로 돌아갑니다)` : fieldSimple() ? fsOkText(act, id, room) : svcOkText(act, id, room, doc, T);
        if (act === "done" || act === "cleaned") { if (st.okMsg) st.okMsg += lnDoneTxt(doc && doc[act]); if (st.lnEdit) delete st.lnEdit[id]; if (st.rcEdit) delete st.rcEdit[id]; if (st.lnIn) delete st.lnIn[id]; if (act === "done" && st.inspIn && st.inspIn[id]) { if (st.okMsg) st.okMsg += " · 인스펙 " + OPS.HkInsp.sumTxt(st.inspIn[id]); delete st.inspIn[id]; inspDrop(id); } if (st.dirtyPick && st.dirtyPick[id]) { delete st.dirtyPick[id]; if (st.okMsg && doc && doc[act] && doc[act].dirty) st.okMsg += " · 더티룸(정산: 객실청소 1 + 배달 1)"; } }   // [web] 2026-12-07 린넨 투입: 누른 뒤 한 줄에 무엇이 기록됐는지 · 고친 값은 도장에 남았으니 비운다   // VIP 지정은 위에서 따로 알림
        render();
        const mvd = st.movedMsg; st.movedMsg = null;   // 저장 직후 다른 화면 갱신이 먼저 "옮겨졌습니다"를 띄웠으면 합친다
        if (st.okMsg && mvd && Date.now() - mvd.at < 2500 && st.okMsg.indexOf(mvd.mv) < 0) st.okMsg += " · " + mvd.mv;
        if (st.okMsg) toast(st.okMsg, "ok");
        st.okMsg = "";
        if ((act === "start" || act === "hkcostart") && doc.start && workOn()) workOpen(id);   // [web] 2026-12-12 청소 시작 → 작업 화면(인스펙 · 수건 · 완료 한 화면)
        else if ((act === "start" || act === "hkcostart") && doc.start && inspPre(id)) inspOpen(id, "pre");   // [web] 2026-12-09 인스펙: 「청소 시작 때」 항목(이전 손님 물건 등)은 시작 직후에 묻는다
      }
    } catch (e) { const m = e.message || String(e); flash(m); toast(m, "hot"); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = btnTxt; } }
  }
  // [web] 2026-12-02 청소·재실 저장 확인 문구: "214호 재실 요청 10:00~12:00 정비 — 저장됨 · 키핑 화면에 올라갔습니다"
  const SVC_OK_TAIL = {
    req: "키핑 화면에 올라갔습니다", time: "키핑 화면에 올라갔습니다", refuse: "오늘 이 객실은 청소하지 않습니다",
    co: "키핑에 청소할 객실로 올라갔습니다", hkco: "프론트에 알렸습니다", hkcostart: "프론트에 알렸습니다", stillin: "프론트에 알렸습니다",
    late: "키핑 화면에 레이트로 표시됩니다", ext: "오늘 청소 목록에서 빠집니다", prio: "키핑 화면 맨 위로 올라갑니다", foack: "키핑에 확인이 남았습니다", ack: "프론트에 확인이 남았습니다",
    kindfull: "키핑 화면에도 바뀝니다", kindlite: "키핑 화면에도 바뀝니다", kindauto: "키핑 화면에도 바뀝니다"
  };
  function svcOkText(act, id, room, doc, T) {
    const lg = (doc.log && doc.log[0]) || {}, no = room ? rLabel(room) + "호 " : "";
    let what = lg.act || "기록", tail = SVC_OK_TAIL[act] || "";
    if (act === "done") { const rw = svcRows().find(y => y.id === id); tail = (rw ? rw.type === "stay" : (roomState(id, T) || {}).stay === "연박") ? "" : "프론트에 입실 가능으로 알렸습니다"; }   // [web] ERR-067 재실 줄이면 알림 문구 없음
    if (act === "send" || act === "unsend") { const N = noteNow(); tail = !N || N.nodata ? "" : N.need.length ? `안 보낸 방 ${N.need.length}실 남음` : act === "send" ? "모두 보냈습니다" : ""; }   // [web] 2026-12-07 누른 뒤 다음이 무엇인지 한 줄
    if (T !== OPS.ymd(Date.now())) tail = (tail ? tail + " · " : "") + T.slice(5).replace("-", "/") + " 기록";
    return `✓ ${no}${what} — 저장됨${tail ? " · " + tail : ""}`;
  }

  // ---------- [web] 재실 요청 한꺼번에 · 청소·재실 호수 검색 ----------
  document.addEventListener("input", e => { if (e.target.id === "svq") { st.svq = e.target.value; render(); } });
  document.addEventListener("change", e => {
    const c = e.target.closest && e.target.closest("[data-bulkid]"); if (c) { const S0 = st.bulkSel || (st.bulkSel = new Set()); if (c.checked) S0.add(c.dataset.bulkid); else S0.delete(c.dataset.bulkid); render(); return; }
    if (e.target.id === "bkF") st.bkF = e.target.value; if (e.target.id === "bkT") st.bkT = e.target.value;
  });
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-bulk]"); if (!b) return;
    const a = b.dataset.bulk, sel = st.bulkSel || (st.bulkSel = new Set());
    if (a === "on") { st.bulk = true; sel.clear(); render(); return; }
    if (a === "off") { st.bulk = false; sel.clear(); render(); return; }
    if (a === "none") { sel.clear(); render(); return; }
    if (a === "allno") { ((st.bulkIds || {}).no || []).forEach(id => sel.add(id)); render(); return; }
    if (st.rdate > OPS.ymd(Date.now()) && a === "refuse") { /* 내일 거절도 미리 받을 수 있다 */ }
    if (pastBlock()) { st.bulk = false; sel.clear(); render(); return; }   // [web] 2026-12-09 결정 96
    const ids = [...sel], from = ($("bkF") || {}).value || st.bkF || "", to = ($("bkT") || {}).value || st.bkT || "";
    b.disabled = true; let ok = 0, err = "";
    for (const id of ids) {
      try {
        const doc = a === "req" ? await OPS.Svc.request(st.rdate, id, st.svc[id] || null, actor(), { from, to, kinds: ["정비"], memo: "" }) : await OPS.Svc.replyRefuse(st.rdate, id, st.svc[id] || null, actor(), "");
        st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, doc); ok++;
      } catch (x) { err = x.message || String(x); break; }
    }
    sel.clear(); render();
    const bm = err ? `${ok}실 저장 후 멈춤: ${err}` : `✓ ${ok}실 ${a === "req" ? from + "~" + to + " 요청" : "청소 X"} 저장했습니다.${a === "req" ? " 키핑 화면에 올라갔습니다." : ""}`;
    flash(bm); toast(bm, err ? "hot" : "ok");
  });
  // ---------- [web] VIP 객실(인스펙 필요) ----------
  // 지정: 프론트·관리자(그날만 또는 퇴실일까지. 2026-12-03부터 키핑 부서장 제외). 인스펙: 키핑 부서장·관리자. 빈 방 입실 VIP도 인스펙 대상
  // [web] 2026-12-03 VIP 지정·해제는 프론트·관리자만(키핑 부서장 제외 — 현장에서 들은 내용은 프론트에 전달하고 프론트가 반영). 서버 규칙 0021과 같음
  const canVipReg = () => st.role === "FO" || OPS.isMgr(st.role);   // [web] 2026-12-03 SYSTEM OWNER도 키핑 화면으로 보고 있으면 키핑과 같게(프론트·관리자 화면에서 지정)
  const canVip = () => !OPS.Auth || OPS.isMgr(st.role) || !!(OPS.Auth && (OPS.Auth.owner || OPS.headOf("HK")));
  const vipDoc = id => { const d = st.svc[id]; return d && d.vip ? d : null; };
  // [web] 2026-12-07 대표 "vip 가 눈에 잘 안띄는것도 … 현황판 + 운영판 둘다": VIP는 "어떤 손님인가"라 상태 표시(긴급·미확인 등)와 따로 늘 보인다.
  //   현황판 칸·운영 요약 칸 모두 --vip 한 색. 인스펙 대기 = 굵은 테두리 + 꽉 찬 꼬리표 + 모서리 삼각형, 끝남 = 얇은 테두리 + 빈 꼬리표 "VIP ✓"
  const vipMark = id => { const d = vipDoc(id); return d ? `<i class="vipm${d.vipOk ? " ok" : ""}" aria-hidden="true">VIP${d.vipOk ? " ✓" : ""}</i>` : ""; };
  const vipChip = id => { const d = vipDoc(id); return d ? `<span class="chip vip" title="${esc(d.vip.note || "VIP · 인스펙 필요")}">VIP${d.vipOk ? " ✓" : ""}</span>` : ""; };
  function vipState(id) {
    const d = st.svc[id] || {}; if (!d.vip) return null;
    if (d.vipOk) return { k: "ok", t: "VIP 인스펙 완료" };
    const rs = roomState(id, st.rdate) || {};
    if ((rs.stay === "퇴실" || rs.stay === "퇴실·입실") && !d.ext && !d.done) return { k: "wait", t: "청소·인스펙 먼저" };
    if (rs.stay === "연박" && !d.done) { const row = svcRows().find(x => x.id === id); if (row && OPS.Svc.hkTodo(row)) return { k: "wait", t: "재실 청소 먼저" }; }
    return { k: "go", t: "VIP 인스펙 대기" };
  }
  function vipDates(id) {   // 그날부터 이 투숙(또는 오늘 들어오는 투숙)의 퇴실 전날까지
    const t = OPS.Stays.dayN(st.rdate), L = roomSpans(id);
    const cur = L.find(x => OPS.Stays.dayN(x.start) === t) || L.find(x => OPS.Stays.dayN(x.start) <= t && t < OPS.Stays.dayN(x.co));
    if (!cur) return [st.rdate];
    const out = []; for (let d = st.rdate; OPS.Stays.dayN(d) < OPS.Stays.dayN(cur.co) && out.length < 31; d = OPS.Stays.addDays(d, 1)) out.push(d);
    return out.length ? out : [st.rdate];
  }
  // ---------- [web] 2026-11-30(3단계-4) 판매 중지(OOO) — 시설·관리자가 사유와 함께 지정. 판매 가능·점유율에서 빠지고 칸은 판매 제한(회색) ----------
  //   기록: 모음 "ooo", 문서 = 객실. 지정·해제는 바꾼 칸만 합치기 + log(누가·언제·사유)
  const COL_OOO = "ooo";
  const oooOf = id => { const d = (st.ooo || {})[id]; return d && d.on ? d : null; };
  const oooDays = d => Math.floor((Date.now() - d.at) / 864e5) + 1;   // 지정한 날 = 1일째
  const canOoo = () => st.role === "FM" || OPS.isMgr(st.role);
  async function oooSet(id, on, why, actor0) {
    const a = actor0 || actor(), w = OPS.mask(String(why || "").trim()).slice(0, 120), now = Date.now();
    if (on && !w) throw new Error("판매 중지 사유를 적어 주십시오.");
    const p = on ? { on: true, roomId: id, why: w, at: now, by: a.name || "", uid: a.uid || "", role: a.role, offAt: null, offBy: null, offWhy: null }
      : { on: false, roomId: id, offAt: now, offBy: a.name || "", offWhy: w };
    p.log = [{ at: now, by: a.name || "", role: a.role, act: on ? "판매 중지 지정" : "판매 중지 해제", why: w }];
    const S0 = Store.merge;
    if (S0) await S0(COL_OOO, id, p); else { const cur = Object.assign({}, (st.ooo || {})[id] || {}); delete cur.id; const lg = (cur.log || []); await Store.set(COL_OOO, id, Object.assign(cur, p, { log: p.log.concat(lg).slice(0, 20) })); }
  }
  function oooBox(id) {
    const d = oooOf(id);
    if (!d) return canOoo() ? `<div class="vipbox"><b>판매 중지(OOO)</b><span class="sub" style="margin:0">시설 조치로 팔 수 없는 객실. 판매 가능·점유율에서 빠집니다(사유 필수)</span><div class="vipf"><button type="button" class="btn sm" data-ooo="set" data-id="${esc(id)}">판매 중지 지정</button></div></div>` : "";
    return `<div class="vipbox ooo on"><b>판매 중지(OOO) · ${oooDays(d)}일째</b><span class="vipn">${esc(d.why)}</span><span class="sub" style="margin:0">지정 ${esc(hm(d.at))} ${esc(d.by || "")}</span>
      ${canOoo() ? `<div class="vipf"><button type="button" class="btn sm main" data-ooo="off" data-id="${esc(id)}">판매 중지 해제</button></div>` : ""}</div>`;
  }
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-ooo]"); if (!b) return;
    const id = b.dataset.id, r = boardM().rooms[id] || {};
    if (!canOoo()) { flash("판매 중지는 시설·관리자가 지정합니다."); return; }
    try {
      if (b.dataset.ooo === "set") { const w = prompt(`${r.no || ""}호 판매 중지(OOO) 사유(필수)\n예: 욕실 누수 수리 · 에어컨 교체 대기`); if (w == null) return; await oooSet(id, true, w); flash(`${r.no || ""}호 판매 중지`); }
      else { if (!confirm(`${r.no || ""}호 판매 중지를 해제할까요? 판매 가능 객실로 돌아갑니다.`)) return; await oooSet(id, false, "직접 해제"); flash(`${r.no || ""}호 판매 중지 해제`); }
    } catch (err) { flash(err.message || String(err)); }
  });
  // [web] 2026-12-04 고정 청소 규칙 · 고정 메모(객실 상세의 상자 하나. 새 화면 없음)
  //   한 번 정하면 날마다 같은 방식으로 재실 청소 요청이 올라오거나("요일 지정" · "매일") 빠진다("요청 있을 때만"). 예약표를 다시 올려도 유지된다(올리기가 건드리지 않는 cleanRules 문서)
  //   정하고 고치는 사람: 프론트 · 관리 · SYSTEM OWNER(화면 canRule · 서버는 객실 목록과 같은 규칙으로 키핑 · 시설의 저장을 거절). 키핑 · 시설 화면에는 이 상자가 없다
  const ruleEntry = id => { const f = (st.crules || {})[id]; return f && typeof f === "object" && OPS.Svc.RULE_MODES.includes(f.mode) ? f : null; };
  // [web] 2026-12-05 이 상자에도 현황판과 같은 청소 색(청소 단계 + 청소 유형)을 한 줄로 보인다(x = 그날 이 객실의 청소 줄. 청소 대상이 아니면 없음)
  //       고정 메모는 여러 줄 · 200자까지. 보여 줄 때 자르지 않고 줄바꿈으로 전부 보인다(저장 형식은 그대로 문자열)
  const RULE_MEMO_MAX = 200;
  const ruleMemoOf = v => OPS.mask(String(v || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()).slice(0, RULE_MEMO_MAX);
  function ruleBox(id, x) {
    if (!canRule()) return "";
    const today = `<span class="crst"><span class="sub" style="margin:0">${esc(st.rdate.slice(5).replace("-", "/"))} 청소</span>${x ? chip(x) + kChip(x) : `<span class="sub" style="margin:0">청소 대상 아님(공실·입실)</span>`}</span>`;
    const f = ruleEntry(id), on = !!(f && !f.off), T = OPS.ymd(Date.now()), S = OPS.Svc, n7 = +OPS.CTX.forceDays || 7;
    const md = d => String(d || "").slice(5).replace("-", "/");
    if (st.cruleEdit !== id) {
      if (!on) return `<div class="vipbox crule"><b>고정 청소 규칙 · 고정 메모</b><span class="sub" style="margin:0">장기 투숙처럼 날마다 같은 방식으로 청소하거나, 늘 같은 메모가 필요한 객실. 한 번 정하면 예약표를 다시 올려도 유지됩니다${f && f.off ? ` · 해제 ${esc(hm(f.at))} ${esc(f.by || "")}` : ""}</span><div class="vipf"><button type="button" class="btn sm" data-crule="edit" data-id="${esc(id)}">고정 규칙 정하기</button></div></div>`;
      const ended = f.to && f.to < T, wait = f.from && f.from > T;
      return `<div class="vipbox crule on"><b>${f.mode === "memo" ? "고정 메모(청소는 평소대로)" : "고정 청소 규칙 · " + esc(S.ruleLabel(f))}${f.chk7 === false ? ` · ${n7}일 점검 제외` : ""}</b>${today}${f.memo ? `<span class="vipn fmemo">${esc(f.memo)}</span>` : ""}
        <span class="sub" style="margin:0">${esc(md(f.from))}부터 ${f.to ? esc(md(f.to)) + "까지" : "해제할 때까지"} · 정함 ${esc(hm(f.at))} ${esc(f.by || "")}${ended ? ` · <b class="warnt">기간이 끝나 지금은 적용되지 않습니다</b>` : wait ? " · 아직 시작 전" : ""}</span>
        <div class="vipf"><button type="button" class="btn sm" data-crule="edit" data-id="${esc(id)}">바꾸기</button><button type="button" class="btn sm" data-crule="off" data-id="${esc(id)}">해제</button></div></div>`;
    }
    const m = on ? f.mode : "memo", days = on ? f.days || [] : [], LBL = { memo: "메모만(청소는 평소대로)", req: "요청 있을 때만", days: "요일 지정", daily: "매일" };
    return `<form class="vipbox crule on" id="cruleForm" data-id="${esc(id)}"><b>고정 청소 규칙</b>
      <div class="reqk" role="radiogroup" aria-label="청소 방식">${S.RULE_MODES.map(k => `<label class="tg"><input type="radio" name="crMode" value="${k}" ${m === k ? "checked" : ""}> ${LBL[k]}</label>`).join("")}</div>
      <div class="reqk" id="crDays" role="group" aria-label="청소 요일" ${m === "days" ? "" : "hidden"}>${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="tg"><input type="checkbox" name="crDay" value="${d}" ${days.includes(d) ? "checked" : ""}> ${S.WD[d]}</label>`).join("")}</div>
      <label class="tg" id="crChk7W" ${m === "memo" ? "hidden" : ""}><input type="checkbox" id="crChk7" ${on && f.chk7 === false ? "" : "checked"}> ${n7}일째 장기 투숙 점검(전체재실)도 적용</label>
      <div class="vipf"><textarea id="crMemo" maxlength="${RULE_MEMO_MAX}" rows="3" placeholder="고정 메모(선택) 예: 수건만 교체, 침구 주 1회" aria-label="고정 메모(여러 줄, ${RULE_MEMO_MAX}자까지)">${esc(on ? f.memo || "" : "")}</textarea><span class="sub crcnt" id="crCnt" style="margin:0" aria-live="polite">${(on ? f.memo || "" : "").length} / ${RULE_MEMO_MAX}자</span></div>
      <div class="vipf"><label class="tw">시작<input type="date" id="crFrom" value="${esc(on && f.from ? f.from : T)}" required></label><label class="tw">종료(선택)<input type="date" id="crTo" value="${esc(on && f.to ? f.to : "")}"></label></div>
      <span class="sub" style="margin:0">"메모만"은 목록과 청소 요청을 바꾸지 않고 메모만 보여 줍니다. 그날 프론트가 직접 넣은 요청(청소 X 포함)이 항상 먼저입니다. 메모는 키핑의 청소 목록에 함께 보입니다. 투숙객 이름 · 연락처는 적지 마십시오.</span>
      <div class="vipf"><button type="submit" class="btn sm main">저장</button><button type="button" class="btn sm" data-crule="cancel" data-id="${esc(id)}">취소</button></div></form>`;
  }
  async function ruleSave(id, v) {
    if (!canRule()) throw new Error("고정 청소 규칙은 프론트 · 관리자가 정합니다.");
    if (pastLock()) throw new Error(PAST_LOCK_MSG);   // [web] 2026-12-09 결정 96: 이틀 전 날짜 화면에서 연 고정 규칙 · 고정 메모는 저장하지 않는다
    const a = actor(), now = Date.now(), old = (st.crules || {})[id] || null;
    const act = v.off ? "해제" : old && !old.off ? "바꿈" : "정함";
    const e = Object.assign({}, old && typeof old === "object" ? old : {}, v, { by: a.name || "", uid: a.uid || "", role: a.role, at: now });
    e.hist = [{ at: now, by: a.name || "", uid: a.uid || "", act: act + (v.off ? "" : " · " + OPS.Svc.ruleLabel(e)) }].concat((old && old.hist) || []).slice(0, 5);   // 누가 언제 정하고 바꿨는지(최근 5번)
    if (v.off) e.off = true; else delete e.off;
    const patch = { [id]: e, propertyId: OPS.CTX.propertyId, updatedAt: now };
    if (Store.merge) await Store.merge(COL.property, "cleanRules", patch);
    else { const cur = Object.assign({}, (await Store.get(COL.property, "cleanRules")) || {}); delete cur.id; await Store.set(COL.property, "cleanRules", Object.assign(cur, patch)); }
    st.crules = Object.assign({}, st.crules || {}, patch);
    return act;
  }
  document.addEventListener("click", async e => {   // [web] 2026-12-04 운영 제외 해제(SYSTEM OWNER)
    const b = e.target.closest("[data-excl-off]"); if (!b) return;
    const id = b.dataset.exclOff, x = exclOf(id); if (!x) return;
    if (!confirm(`${x.no}호를 운영 제외에서 해제할까요? 운영판 · 청소 목록 · 객실 수에 바로 다시 나옵니다.`)) return;
    const say = t => { st.setMsg = t; const m = $("setMsg"); if (m) m.textContent = t; };
    try { await exclSave(id, null); say(`${x.no}호 운영 제외를 해제했습니다.`); render(); }
    catch (err) { say("저장하지 못했습니다: " + eWhy(err)); }
  });
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-crule]"); if (!b) return;
    const id = b.dataset.id, r = (st.master && st.master.rooms && st.master.rooms[id]) || {};
    if (!canRule()) { flash("고정 청소 규칙은 프론트 · 관리자가 정합니다."); return; }
    try {
      if (b.dataset.crule === "edit") st.cruleEdit = id;
      else if (b.dataset.crule === "cancel") st.cruleEdit = null;
      else if (b.dataset.crule === "off") { if (!confirm(`${r.no || ""}호 고정 청소 규칙을 해제할까요? 해제하면 오늘부터 다른 객실과 같은 기준으로 돌아갑니다.`)) return; await ruleSave(id, { off: true }); flash(`${r.no || ""}호 고정 청소 규칙 해제`); }
      render(); if (st.openRoomId === id && $("dlg").open) openRoom(id, true);
    } catch (err) { flash("저장하지 못했습니다: " + eWhy(err)); }
  });
  document.addEventListener("input", e => { if (e.target && e.target.id === "crMemo" && $("crCnt")) $("crCnt").textContent = e.target.value.length + " / " + RULE_MEMO_MAX + "자"; });
  document.addEventListener("change", e => { if (e.target && e.target.name === "crMode" && $("crDays")) { $("crDays").hidden = e.target.value !== "days"; if ($("crChk7W")) $("crChk7W").hidden = e.target.value === "memo"; } });
  document.addEventListener("submit", async e => {
    if (!e.target || e.target.id !== "cruleForm") return;
    e.preventDefault(); e.stopPropagation();
    const F = e.target, id = F.dataset.id, r = (st.master && st.master.rooms && st.master.rooms[id]) || {};
    try {
      const mode = (F.querySelector('input[name="crMode"]:checked') || {}).value, days = [...F.querySelectorAll('input[name="crDay"]:checked')].map(x => +x.value);
      const from = $("crFrom").value, to = $("crTo").value;
      if (!OPS.Svc.RULE_MODES.includes(mode)) throw new Error("청소 방식을 골라 주십시오.");
      if (mode === "days" && !days.length) throw new Error("청소할 요일을 하나 이상 골라 주십시오.");
      if (mode === "memo" && !String($("crMemo").value || "").trim()) throw new Error("메모를 적어 주십시오. 메모만 등록하는 방식입니다.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error("시작일을 골라 주십시오.");
      if (to && to < from) throw new Error("종료일이 시작일보다 빠릅니다.");
      await ruleSave(id, { mode, days: mode === "days" ? days : [], chk7: mode === "memo" ? true : $("crChk7").checked, memo: ruleMemoOf($("crMemo").value), from, to: to || "", off: false });
      st.cruleEdit = null; flash(`${r.no || ""}호 고정 청소 규칙 저장`);
      render(); if (st.openRoomId === id && $("dlg").open) openRoom(id, true);
    } catch (err) { flash(err && err.code === "42501" ? "고정 청소 규칙은 프론트 · 관리자만 저장할 수 있습니다." : (err && err.message) || String(err)); }
  });
  // ---------- [web] 2026-12-06 ERR-069 청소·재실 표에서 고정 메모 쓰기 · 고치기 ----------
  // 대표 지시: 메모가 보이는 자리(재실 줄)에서 바로 고친다. 값은 객실 상세의 고정 규칙 상자와 같은 곳(cleanRules) — 한 곳 관리.
  // 줄에서는 메모만 고친다. 청소 방식 · 요일 · 기간은 객실 상세에서(줄이 길어지지 않게). 쓰는 사람은 객실 상세와 같다(canRule = 프론트 · 관리자).
  const fmLive = id => { const f = ruleEntry(id), T = OPS.ymd(Date.now()); return f && !f.off && !(f.to && f.to < T) ? f : null; };   // 지금 적용 중이거나 시작 전인 규칙(끝난 것 · 해제한 것 제외)
  const ruleChipBtn = x => {   // 프론트 재실 줄의 꼬리표 = 누르면 그 줄에서 메모를 고친다
    if (!x || !(x.rule || x.fmemo) || !canRule()) return "";
    const lab = x.rule ? "고정: " + OPS.Svc.ruleLabel(x.rule) : "고정 메모";
    return `<button type="button" class="chip auto chipb" data-fmemo="edit" data-id="${esc(x.id)}" aria-expanded="${st.fmEdit === x.id}" aria-label="${esc(lab)} — 고정 메모 ${x.fmemo ? "고치기" : "적기"}" title="${x.rule ? "고정 청소 규칙" + (x.rule.chk7 ? "" : " · 장기 투숙 점검 제외") : "고정 메모만 등록한 객실(청소는 평소대로)"} · 누르면 메모를 고칩니다">${esc(lab)} ✎</button>`;
  };
  const fmAddLine = x => {   // 요청 입력 칸 맨 아래: 메모가 없는 방도 여기서 새로 적는다
    if (!canRule() || st.fmEdit === x.id) return "";
    return `<div class="acts fmadd" style="margin:0"><button type="button" class="btn sm" data-fmemo="edit" data-id="${esc(x.id)}">${x.fmemo ? "고정 메모 고치기" : "고정 메모 추가"}</button><span class="sub" style="margin:0">날마다 같은 메모가 필요한 객실 · 예약표를 다시 올려도 유지</span></div>`;
  };
  function fmEditBox(x) {
    if (st.fmEdit !== x.id || !canRule()) return "";
    const id = x.id, f = fmLive(id), memo = f ? String(f.memo || "") : "", md = d => String(d || "").slice(5).replace("-", "/");
    const what = !f ? "새 고정 메모 · 청소는 평소대로 · 오늘부터 해제할 때까지" : (f.mode === "memo" ? "청소는 평소대로" : "고정: " + OPS.Svc.ruleLabel(f)) + ` · ${md(f.from)}부터 ${f.to ? md(f.to) + "까지" : "해제할 때까지"} · 정함 ${hm(f.at)} ${f.by || ""}`;
    return `<form class="sedit fmed" data-fmform="${esc(id)}"><b>고정 메모 <span class="sub" style="margin:0;font-weight:500">${esc(what)}</span></b>
      <textarea id="fm-${esc(id)}" maxlength="${RULE_MEMO_MAX}" rows="3" placeholder="예: 수건만 교체, 침구 주 1회" aria-label="${esc(rLabel(x.r))} 고정 메모(여러 줄, ${RULE_MEMO_MAX}자까지)">${esc(memo)}</textarea>
      <span class="sub crcnt" id="fmc-${esc(id)}" style="margin:0" aria-live="polite">${memo.length} / ${RULE_MEMO_MAX}자</span>
      <span class="sub" style="margin:0">날마다 보이는 메모입니다(예약표를 다시 올려도 유지 · 키핑 청소 목록에 함께 보임). 오늘 하루만의 요청은 "요청 입력"에 적으십시오. 투숙객 이름 · 연락처는 적지 마십시오.${f && f.mode === "memo" ? " 메모를 모두 지우고 저장하면 고정 메모가 해제됩니다." : ""}</span>
      <div class="acts" style="margin:0"><button type="submit" class="btn sm main">고정 메모 저장</button><button type="button" class="btn sm" data-fmemo="cancel" data-id="${esc(id)}">닫기</button><button type="button" class="lnk" data-room="${esc(id)}">청소 방식 · 기간 바꾸기(객실 상세)</button></div></form>`;
  }
  // 저장: 적용 중(또는 시작 전) 규칙이 있으면 메모만 바꾸고 방식 · 요일 · 기간은 그대로. 없으면 "메모만" 규칙을 오늘부터 새로 만든다
  async function fmemoSave(id, text) {
    const memo = ruleMemoOf(text), f = fmLive(id), T = OPS.ymd(Date.now());
    if (f) {
      if (!memo && f.mode === "memo") { await ruleSave(id, { off: true }); return "off"; }
      await ruleSave(id, { memo, off: false }); return OPS.Svc.ruleOn(Object.assign({}, f, { memo }), st.rdate) ? "ok" : "later";
    }
    if (!memo) throw new Error("메모를 적어 주십시오.");
    await ruleSave(id, { mode: "memo", days: [], chk7: true, memo, from: T, to: "", off: false });
    return st.rdate >= T ? "ok" : "later";
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-fmemo]"); if (!b) return;
    if (!canRule()) { flash("고정 메모는 프론트 · 관리자가 적습니다."); return; }
    const id = b.dataset.id, open = b.dataset.fmemo === "edit" && st.fmEdit !== id;
    st.fmEdit = open ? id : null; render();
    if (open) { const t = $("fm-" + id); if (t) { try { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } catch (x) {} } }
  });
  document.addEventListener("input", e => { const t = e.target; if (t && t.tagName === "TEXTAREA" && /^fm-/.test(t.id || "")) { const c = $("fmc-" + t.id.slice(3)); if (c) c.textContent = t.value.length + " / " + RULE_MEMO_MAX + "자"; } });
  document.addEventListener("submit", async e => {
    const F = e.target; if (!F || !F.dataset || !F.dataset.fmform) return;
    e.preventDefault(); e.stopPropagation();
    const id = F.dataset.fmform, r = (st.master && st.master.rooms && st.master.rooms[id]) || {}, ta = F.querySelector("textarea"), btn = F.querySelector('button[type="submit"]');
    if (btn && btn.disabled) return;
    const f = fmLive(id);
    if (f && f.mode === "memo" && !ruleMemoOf(ta.value) && !confirm(`${r.no || ""}호 고정 메모를 지울까요? 지우면 이 객실의 고정 메모가 해제됩니다.`)) return;
    if (btn) { btn.disabled = true; btn.textContent = "저장 중…"; }
    try {
      const res = await fmemoSave(id, ta.value);
      st.fmEdit = null;
      flash(res === "off" ? `${r.no || ""}호 고정 메모 해제` : `${r.no || ""}호 고정 메모 저장` + (res === "later" ? " · 보고 있는 날짜에는 적용되지 않는 기간입니다" : ""));
      render();
    } catch (err) {
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = "고정 메모 저장"; }
      flash(err && err.code === "42501" ? "고정 메모는 프론트 · 관리자만 저장할 수 있습니다." : "저장하지 못했습니다: " + eWhy(err));
    }
  });
  function vipBox(id) {
    const d = st.svc[id] || {}, v = vipState(id), md = s0 => s0 ? hm(s0.at).split(" ")[1] + " " + (nameOf(s0.uid, s0.by) || s0.by || "") : "";
    if (!d.vip) return canVipReg() ? `<div class="vipbox"><b>VIP 객실 지정</b><span class="sub" style="margin:0">인스펙이 필요한 객실. 부서장·관리자 인스펙 전에는 입실 가능이 되지 않습니다</span>
      <div class="vipf"><input class="vipnote" maxlength="60" placeholder="메모(선택) 예: VIP 회원, 웰컴 과일 · 투숙객 이름 X"><select class="vipscope" aria-label="기간"><option value="day">${esc(st.rdate.slice(5).replace("-", "/"))} 하루만</option><option value="stay">퇴실일까지(${vipDates(id).length}일)</option></select><button type="button" class="btn sm main" data-svc="vipset" data-id="${esc(id)}">VIP 지정</button></div></div>` : "";
    return `<div class="vipbox on"><b>VIP · 인스펙 필요</b>${d.vip.note ? `<span class="vipn">${esc(d.vip.note)}</span>` : ""}<span class="sub" style="margin:0">지정 ${esc(md(d.vip))}</span>
      <div class="vipf"><span class="chip ${v.k === "ok" ? "in" : v.k === "go" ? "warn" : ""}">${esc(v.t)}${d.vipOk ? " · " + esc(md(d.vipOk)) : ""}</span>
      ${v.k === "go" ? (canVip() ? `<button type="button" class="btn sm main" data-svc="vipok" data-id="${esc(id)}">VIP 인스펙 완료</button>` : `<span class="sub" style="margin:0">키핑 부서장·관리자가 인스펙합니다</span>`) : ""}
      ${v.k === "ok" && canVip() ? `<button type="button" class="btn sm" data-svc="vipun" data-id="${esc(id)}">인스펙 취소</button>` : ""}
      ${canVipReg() ? `<button type="button" class="lnk" data-svc="vipclr" data-id="${esc(id)}">VIP 해제</button>` : ""}</div></div>`;
  }
  function vipSection() {
    const L = Object.keys(st.svc || {}).filter(id => vipDoc(id) && boardM().rooms[id]);
    if (!L.length) return "";
    const order = { go: 0, wait: 1, ok: 2 };
    L.sort((a, b) => order[vipState(a).k] - order[vipState(b).k] || String(a).localeCompare(b));
    const waitN = L.filter(id => vipState(id).k !== "ok").length;
    return `<section class="card vipsec"><h2>VIP 인스펙 <span class="c">${waitN ? `남음 ${waitN} / ` : ""}${L.length}</span></h2>
      <div class="slist">${L.map(id => { const v = vipState(id), d = st.svc[id], r = boardM().rooms[id];
        return `<div class="srow ${v.k === "go" ? "pend" : v.k === "ok" ? "donerow" : ""}"><div class="sh"><b class="sn">${esc(rLabel(r))}</b><span class="chip vip">VIP</span><span class="chip ${v.k === "ok" ? "in" : v.k === "go" ? "warn" : ""}">${esc(v.t)}</span>${d.vip.note ? `<span class="w" style="display:inline">${esc(d.vip.note)}</span>` : ""}</div>
          <div class="sa">${v.k === "go" && canVip() ? `<button type="button" class="btn sm main" data-svc="vipok" data-id="${esc(id)}">VIP 인스펙 완료</button>` : ""}<button type="button" class="btn sm" data-room="${esc(id)}">객실 열기</button></div></div>`; }).join("")}</div></section>`;
  }
  // ---------- [web] 미마감 알림: 부서마다 아직 끝나지 않은 일을 화면 위에 계속 띄운다 ----------
  // 오늘 화면을 볼 때만 센다. 누르면 그 객실만 현황판에서(할 청소는 청소·재실로). 탭 제목에도 숫자, 30분마다 남아 있으면 한 번 알림
  function boardSets() {
    const M = boardM(); if (M === DEMO) return null;
    const by = roomTasks(M), needIds = new Set(), hotIds = new Set();
    by.forEach((ts, id) => { if (ts.some(t => Core.needsAck(t, st.role))) needIds.add(id); if (ts.some(t => t.priority === "긴급")) hotIds.add(id); });
    if (st.role === "HK") svcRows().forEach(x => { if (OPS.Svc.hkNeedsAck(x)) needIds.add(x.id); });
    if (st.role === "FO") svcRows().forEach(x => { if (foSvcNeed(x)) needIds.add(x.id); });
    return kpiSets(M, by, needIds, hotIds);
  }
  // [web] 2026-12-17 대표 피드백 B(Ops 9기 전달, 원문 "긴급도와 업무 성격이 다른 항목들이 동일한 형태로 배열"): 미마감 줄을 긴급 / 중립 둘로.
  //   긴급 = 빨강 · 맨 앞, 중립(단순 확인) = 회색 · 작게. 누르면 그 업무 목록(기존 그대로), 숫자 = 실제 미처리 건수(기존 그대로).
  //   기준은 이 표 한 곳 — 바꿀 때는 여기만 고친다(Ops 제안 기준을 대표가 "그대로 진행"):
  //   · always    = 마감이 지난 일 · 긴급 시설 업무 · 프론트가 답할 것(2026-12-18 대표 결정 279 = 나) → 언제나 긴급
  //   · atCheckin = 입실 정비 관련 → 입실 시각(checkinMin) leadMin분 전부터 긴급
  //   · byTone    = 항목이 이미 가진 시간 규칙(입실 준비 속도 · 연박 확인 11시)이 빨강이 되면 긴급
  //   · 표에 없는 항목 = 중립
  const OB_URGENCY = { checkinMin: 15 * 60, leadMin: 120,
    always: ["hot", "late", "c-prev", "pre", "o-staylate", "hvlate", "reply"],
    atCheckin: ["o-indefect", "o-vipwait", "asgwait"],
    byTone: ["o-arrnot", "o-chk"] };
  function obUrgent(x, nowMin) {
    const id = x.k || x.id || "", U = OB_URGENCY;
    if (U.always.includes(id)) return true;
    if (U.atCheckin.includes(id)) return nowMin >= U.checkinMin - U.leadMin;
    if (U.byTone.includes(id)) return x.tone === "hot";
    return false;
  }
  function openItems() {
    if (st.rdate !== OPS.ymd(Date.now())) return [];
    const K = boardSets(); if (!K) return [];
    // [web] 2026-12-03 근무 건물이 고정된 직원은 그 건물 객실만 센다
    const lk = bScoped(), BM = boardM(), inRbId = id => !lk || !BM.rooms[id] || BM.rooms[id].b === st.rb;
    const n = k => (K.sets[k] ? (lk ? [...K.sets[k]].filter(inRbId).length : K.sets[k].size) : 0), nowMin = new Date().getHours() * 60 + new Date().getMinutes(), r = st.role;
    const it = (k, label, tone, tab, title) => ({ k, label, tone, n: n(k), tab: tab || "board", title: title || "" });
    // [web] 입실 준비: 12시부터 알림, 14시부터 또는 15시까지 못 맞출 것으로 보이면 빨강
    // [web] 2026-11-30(3단계-2) 예측("15시 N실 부족 예상") 대신 실제 숫자: 필요 시간당 N실(남은 당일 입실 ÷ 남은 시간) · 최근 1시간 실제 M실.
    //   빨강 = 12시 이후 필요 > 실제, 또는 15시 지남
    const rk = !lk ? K.risk || {} : (() => { const now = Date.now(), left = n("o-arrnot"), doneHr = svcRows().filter(x => x.r && x.r.b === st.rb && x.type === "out" && x.s && x.s.done && x.s.done.at && now - x.s.done.at <= 3600000).length; return { left, doneHr, minsLeft: 15 * 60 - nowMin }; })(), needHr = rk.left && rk.minsLeft > 0 ? Math.ceil(rk.left / (rk.minsLeft / 60)) : 0;
    const arrIt = () => it("o-arrnot", nowMin >= 15 * 60 ? "입실 준비 안 됨 · 15시 지남" : `입실 준비 안 됨 · 필요 시간당 ${needHr}실 · 최근 1시간 ${rk.doneHr || 0}실`, nowMin >= 15 * 60 || (nowMin >= 12 * 60 && needHr > (rk.doneHr || 0)) ? "hot" : "warn", "board", `15시까지 남은 당일 입실 ${rk.left || 0}실을 끝내려면 시간당 ${needHr}실이 필요합니다. 최근 1시간에 실제로 ${rk.doneHr || 0}실을 입실 가능으로 바꿨습니다.`);
    const fmOpen = st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM" && (!lk || inBT(t, st.rb))).length;
    let L = [];
    const chkIt = () => it("o-chk", nowMin >= 11 * 60 ? "연박 확인 안 됨 · 11시 지남" : "연박 확인 필요", r === "FO" || nowMin >= 11 * 60 ? "hot" : "warn", "board", "앞뒤 예약의 성함이 다른 연박입니다. 프론트가 실제 퇴실 / 연박 맞음으로 확정하기 전에는 정비 목록에 올라가지 않습니다.");
    if (r === "FO") L = [chkIt(), it("o-vipwait", "VIP 준비 안 됨", "hot"), it("reply", "답할 것", "hot"), it("o-indefect", "입실 예정 객실 하자", "hot"), it("c-prev", "어제 미완료", "hot"), arrIt(),
      nowMin >= 11 * 60 ? it("pre", "퇴실 시간 지남", "hot") : null, it("need", "확인 필요", "acc"), it("c-defect", "시설 하자 객실", "warn")];
    else if (r === "HK") {
      const me = myName(), mineLeft = me ? svcRows().filter(x => inRbId(x.id) && isMine(x.id, me) && !(x.s && (x.s.done || x.s.ext)) && (x.type === "out" || OPS.Svc.hkTodo(x))).length : 0;
      const myB = asgMyB(), waitN = asgBoss() ? svcRows().filter(x => inRbId(x.id) && (!myB || x.r.b === myB) && asgWait(x)).length : 0;
      L = [waitN ? { k: "", id: "asgwait", label: "배정 안 된 방", tone: "hot", n: waitN, tab: "svc", asg: 1, title: "퇴실이 확인됐거나 재실 청소를 할 방인데 담당이 없습니다. 누르면 담당 없는 방만 모아 배정합니다." } : null,
        me ? { k: "", label: "내 방 남음", tone: "acc", n: mineLeft, tab: "svc" } : null, it("o-vipwait", "VIP 인스펙 대기", "hot"), it("c-prev", "어제 미완료", "hot"), it("o-staylate", "요청 시간 지난 재실", "hot"), arrIt(),
        nowMin >= 11 * 60 ? it("o-chk", "연박 확인 대기(프론트)", "warn", "board", "프론트가 실제 퇴실인지 연박인지 확정하기 전이라 정비 목록에 없는 객실입니다.") : null,
        it("need", "새로 온 것", "acc"), it("todo", "할 청소", "acc", "svc"), it("c-insp", "인스펙 대기", "warn"), it("deliv", "불출 대기", "warn")];
    } else if (r === "FM") L = [it("o-indefect", "오늘 입실 객실 하자", "hot"), it("hot", "긴급", "hot"), it("late", "기한 초과", "hot"), { k: "", label: "열린 시설 업무", tone: "acc", n: fmOpen, tab: "work" }, it("need", "확인 필요", "acc")];
    else L = [chkIt(), it("o-vipwait", "VIP 인스펙 대기", "hot"), it("c-prev", "어제 미완료", "hot"), it("o-indefect", "입실 예정 객실 하자", "hot"), arrIt(), it("o-staylate", "요청 시간 지난 재실", "warn"), nowMin >= 11 * 60 ? it("pre", "퇴실 시간 지남", "warn") : null, { k: "", label: "열린 시설 업무", tone: "acc", n: fmOpen, tab: "work" }];
    if (hvBoss(r)) { const lateN = hvLate(r).length; if (lateN) L.push({ k: "", id: "hvlate", label: "받지 않은 인수인계", tone: "warn", n: lateN, tab: "shift", title: "다음 근무가 시작되고 1시간이 지났는데 아무도 받지 않은 인수인계입니다. 누르면 인수인계 기록으로 갑니다." }); }   // [web] 2026-12-07 인수인계 정리
    L = L.filter(x => x && x.n > 0).map(x => Object.assign(x, { urg: obUrgent(x, nowMin) }));
    return L.filter(x => x.urg).concat(L.filter(x => !x.urg));   // 긴급 먼저(같은 묶음 안 순서는 그대로)
  }
  let baseTitle = "";
  // [web] 2026-12-18 대표 결정 289(Ops 정리 — 설계 docs/업무채팅-웹푸시-설계메모.md 7장): 띠 = "지금 손대야 하고 기한이 지난 것"(긴급)만 빨강, 한 번에 최대 3개(+n 누르면 나머지).
  //   상태 숫자(퇴실 처리 · 입실 준비)는 진행 막대(예: 퇴실 처리 32/114)로 — 남은 숫자를 빨간 알림으로 보이지 않는다. 긴급 판정은 OB_URGENCY 그대로(결정 279).
  const OB_MAX = 3;
  // [web] 2026-12-18 대표 결정 298 = 가: 「중요」 고정(부서장이 채팅 글을 고정)은 이 띠와 한 묶음 — 긴급으로 맨 앞(최근 고정 먼저), 기존 긴급과 합쳐 최대 3개(+n).
  //   고정 저장 · 볼 사람 · 끝나면 자동 내림은 채팅(0074, 「업무 채팅 B」) 쪽 OPS.ChatPins.list()가 정한다. 없으면(채팅 전) 아무것도 안 함.
  //   근무 동이 고정된 직원은 다른 동 고정을 숨긴다. 누르면 OPS.ChatPins.open(id)(그 글 · 연결 업무).
  function chatPins() {
    const CP = OPS.ChatPins; if (!CP || typeof CP.list !== "function") return [];
    let A; try { A = CP.list() || []; } catch (e) { return []; }
    const lk = bScoped();
    return A.filter(x => x && x.id != null && x.label && (!lk || !x.b || x.b === st.rb))
      .sort((x, y) => (y.at || 0) - (x.at || 0))
      .map(x => ({ k: "", id: "pin", pin: String(x.id), label: "중요 · " + String(x.label).slice(0, 24), n: 1, urg: true,
        title: (x.title ? String(x.title).slice(0, 120) + " — " : "") + (x.by ? x.by + " 님이 고정" : "고정됨") + ". 누르면 그 글로 갑니다." }));
  }
  function openProg() {
    if (st.rdate !== OPS.ymd(Date.now()) || !(st.role === "FO" || OPS.isMgr(st.role))) return [];
    const K = boardSets(); if (!K) return [];
    const lk = bScoped(), BM = boardM(), inRb = id => !lk || !BM.rooms[id] || BM.rooms[id].b === st.rb;
    const cnt = k => K.sets[k] ? [...K.sets[k]].filter(inRb).length : 0, nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const P = [];
    const left = cnt("pre"), outAll = left + cnt("ing") + cnt("ready");
    if (outAll) P.push({ k: "pre", label: "퇴실 처리", short: "퇴실", done: outAll - left, all: outAll, late: nowMin >= 11 * 60 && left ? `퇴실 시간 지남 ${left}` : "", title: "오늘 퇴실 객실 중 퇴실을 확인한 방 / 전체. 11시가 지나도 남은 방은 막대 끝이 빨갛게 보입니다. 누르면 남은 방만." });
    // 입실 준비 = 당일 입실(같은 날 퇴실 → 입실) 객실 중 입실 가능이 된 방 / 전체 — 띠의 "입실 준비 안 됨"(o-arrnot)과 같은 방 묶음
    const same = svcRows().filter(x => x.type === "out" && x.sameDayIn && !(x.s && x.s.ext) && inRb(x.id));
    if (same.length) { const d = same.filter(x => x.s && x.s.done).length; P.push({ k: "o-arrnot", label: "입실 준비", short: "입실", done: d, all: same.length, late: nowMin >= 15 * 60 && d < same.length ? "15시 지남" : "", title: "당일 입실 객실(같은 날 퇴실 → 입실) 중 입실 가능이 된 방 / 전체(15시까지). 누르면 아직 준비 안 된 방만(12시부터)." }); }
    // 재실 안내 = 재실 객실 중 안내를 보낸 방 / 보낼 방(청소 완료 · 요청 받음 · 고정 규칙 방 제외 — 표와 같은 기준). 2026-12-18 Ops 지시: 따로 있던 줄(notebar)을 막대로 합침.
    //   마감(주간 근무 시작) 전 = "n/전체 · 마감까지", 지나서 남으면 막대 빨강 + 띠에 긴급 "재실 안내 안 보냄 n"(결정 15~17 · 16 마감 그대로). 청소·재실 화면에서는 표에 있어 띄우지 않음
    const N = st.tab === "svc" ? null : noteNow();
    if (N && !N.nodata && N.need.length + N.sent.length) {
      const due = OPS.CTX.dayStart || "", late = N.w === "late" && N.need.length;
      P.push({ k: "", note: 1, label: "재실 안내", short: "재실", done: N.sent.length, all: N.need.length + N.sent.length, need: N.need.length,
        late: late ? (due ? `마감 ${due} 지남` : "마감 지남") : "", due: !late && due && N.need.length ? `${due}까지` : "", title: "재실 객실 중 손님께 안내를 보낸 방 / 보낼 방. 누르면 안 보낸 방만 표로." });
    }
    return P;
  }
  function paintOpenBar() {
    let bar = $("openbar");
    if (!bar) { const a = $("alert"); if (!a || !a.parentNode) return; bar = document.createElement("div"); bar.id = "openbar"; bar.className = "openbar"; bar.setAttribute("role", "status"); a.parentNode.insertBefore(bar, a.nextSibling); }
    const off = st.locked || fieldSimple() || fmBandOn(), P = off ? [] : openProg(), inProg = new Set(P.map(x => x.k));
    // 진행 막대로 옮긴 것: 퇴실 처리(pre)는 띠에서 뺀다. 입실 준비(o-arrnot)는 긴급(빨강)일 때만 띠에 남긴다
    const L = off ? [] : chatPins().concat(openItems().filter(x => !(inProg.has(x.k) && (x.k === "pre" || !x.urg))));
    const NP = P.find(x => x.note); if (NP && NP.late) L.push({ k: "", note: 1, label: "재실 안내 안 보냄", n: NP.need, urg: true, title: `재실 안내 마감(${OPS.CTX.dayStart || ""})이 지났는데 아직 안 보낸 방입니다. 누르면 안 보낸 방만 표로.` });
    const U = L.filter(x => x.urg), N = L.filter(x => !x.urg), more = U.length > OB_MAX && !st.obMore ? U.length - OB_MAX : 0;
    const hot = U.reduce((a, x) => a + x.n, 0), tot = L.reduce((a, x) => a + x.n, 0);
    bar.hidden = !L.length && !P.length;
    bar.className = "openbar" + (hot ? " hot" : "") + (L.length && P.length ? " pgfold" : "") + (st.obProg ? " pgopen" : "");
    const btn = x => x.pin ? `<button type="button" class="ob hot obpin" data-pinopen="${esc(x.pin)}" title="${esc(x.title)}">${esc(x.label)}</button>` : `<button type="button" class="ob ${x.urg ? "hot" : "n"}" ${x.note ? `data-notego="1"` : `data-gotab="${x.tab}"`} ${x.k ? `data-bfset="${x.k}"` : ""} ${x.asg ? `data-asgnone="1"` : ""} ${x.title ? `title="${esc(x.title)}"` : ""}>${esc(x.label)} <b>${x.n}</b></button>`;
    const shownU = more ? U.slice(0, OB_MAX) : U;
    const prog = P.length ? `<div class="obp">${P.map(x => { const pc = Math.round(100 * x.done / x.all);
      return `<button type="button" class="obpg${x.late ? " late" : ""}" ${x.note ? `data-notego="1"` : `data-gotab="board" data-bfset="${x.k}"`} title="${esc(x.title)}"><span class="obpt"><span class="obl" data-s="${esc(x.short || x.label)}">${esc(x.label)}</span> <b>${x.done}/${x.all}</b>${x.late ? `<em> · ${esc(x.late)}</em>` : x.due ? `<span class="obdue"> · ${esc(x.due)}</span>` : ""}</span><i class="obbar" aria-hidden="true"><u style="width:${pc}%"></u></i></button>`; }).join("")}</div>` : "";
    bar.innerHTML = (L.length ? `<div class="obr obscroll"><b class="obh">${esc(OPS.deptName(st.role))} 미마감</b>${U.length ? `<span class="obk">지금 손댈 것</span>` : ""}${shownU.map(btn).join("")}${more ? `<button type="button" class="ob more" data-obmore="1" aria-expanded="false" title="긴급 ${U.length}개 중 ${OB_MAX}개만 보입니다">+${more}</button>` : U.length > OB_MAX ? `<button type="button" class="ob more" data-obmore="1" aria-expanded="true">접기</button>` : ""}${N.length && U.length ? `<span class="obsep" aria-hidden="true"></span>` : ""}${N.map(btn).join("")}${NP && !NP.late ? `<button type="button" class="ob n obnote" data-notego="1" title="${esc(NP.title)}">재실 안내 <b>${NP.done}/${NP.all}</b></button>` : ""}${P.some(x => !x.note) ? `<button type="button" class="ob obpgt" data-obprog="1" aria-expanded="${!!st.obProg}">${esc(P.filter(x => !x.note).map(x => (x.short || x.label) + " " + x.done + "/" + x.all).join(" · "))} ${st.obProg ? "▴" : "▾"}</button>` : ""}</div>` : "") + prog;
    if (!baseTitle) baseTitle = document.title;
    document.title = (tot ? `(${tot}) ` : "") + baseTitle;
    st.openSummary = { hot, tot, text: L.slice(0, 3).map(x => x.label + " " + x.n).join(" · ") };
    if (typeof fitHead === "function") fitHead();   // [web] 2026-12-14 v3.76: 띠가 생기고 없어질 때 붙은 높이(--stk) 다시
  }
  document.addEventListener("ops:chatpins", () => paintOpenBar());   // [web] 2026-12-18 결정 298: 고정이 바뀌면(채팅 쪽이 알림) 띠 다시
  setInterval(() => { const o = st.openSummary; if (o && o.hot && !st.locked && !document.hidden) flash(`${OPS.deptName(st.role)} 미마감 ${o.tot}건 — ${o.text}`); }, 30 * 60000);
  // ---------- [web] 담당(룸메이드): 청소표 담당 칸 + 부서장이 바꾼 것(앱이 우선) ----------
  const splitNames = v => String(v || "").split(/[\/,·&+]|\s{2,}/).map(x => x.trim()).filter(Boolean);
  const normName = v => String(v || "").replace(/\s+/g, "").toLowerCase();
  const sameName = (a, b) => { const x = normName(a), y = normName(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x)))); };
  function asgOf(id, date) {
    const d = date || st.rdate, sv = d === st.rdate ? st.svc[id] : null;
    if (sv && sv.asg !== undefined && sv.asg !== null) return sv.asg.name || "";
    const dd = dayDoc(d); return (dd && dd.assign && dd.assign[id]) || "";
  }
  const sheetAsg = id => { const dd = dayDoc(st.rdate); return (dd && dd.assign && dd.assign[id]) || ""; };
  // [web] 2026-12-06 3단계(배정 도구): 계정 목록에서 고른 담당은 asg.to(계정 id)에 함께 남긴다 → "내 방"은 이름 글자가 아니라 계정으로 가린다(이름이 비슷한 다른 사람에게 보이지 않음).
  //   청소표 담당 · 직접 적은 이름(asg.to 없음)은 지금처럼 이름으로 맞춘다
  const asgTo = id => { const sv = st.svc[id]; return (sv && sv.asg && sv.asg.to) || ""; };
  const isMine = (id, me) => { if (!me) return false; const to = asgTo(id), A = OPS.Auth;
    if (to && A && A.kind === "personal" && normName(me) === normName(A.name)) return to === A.uid;
    const al = nameAlias(me); return splitNames(asgOf(id)).some(n => al.some(m => sameName(n, m))); };
  // [web] 2026-12-10 결정 147 = 가: 키핑 계정의 "청소표 이름"(직원 관리에서 부서장이 맞춤)도 그 사람 이름으로 본다
  const nameAlias = me => { if (OPS.Auth && !st.rosterU) hkPeople();   // 계정 목록이 아직 없으면 불러오기를 건다(오면 다시 그림)
    const u = (st.rosterU || []).find(x => x.dept === "HK" && normName(x.name) === normName(me)); return u && u.clean && normName(u.clean) !== normName(me) ? [me, u.clean] : [me]; };
  function myName() { return OPS.Auth && OPS.Auth.kind === "personal" ? (OPS.Auth.name || "") : mem.get("hkMe", ""); }
  // [web] 2026-12-09 대표 결정 146 · 148 = 가: 룸메이드(키핑 개인 계정 · 일반 직원 · 하우스맨 아님 = 단순 화면 대상)는 담당이 정해진 남의 방은 보기만.
  //   방 판정 4가지(설계 docs/남의방-청소단추-146-설계.md 4-1): mine 내 방 · none 배정 대기 · unknown 담당 확인 안 됨(담당 이름이 어느 활성 키핑 계정과도 안 맞음 — 148 = 가: 막지 않고 꼬리표만)
  //   · other 남의 방(담당 이름이 다른 키핑 계정과 맞거나, 계정으로 정한 담당) → [이 방 내가 할게요]. 하우스맨 · 부서장 · 책임자 · 공용 계정 · 프론트는 판정하지 않음(지금대로)
  const ownGate = () => st.role === "HK" && fieldSimple();
  // 활성 키핑 계정 [{uid, name, clean}] — clean = 청소표 이름(0053, 결정 147). 계정 목록이 아직 안 왔으면 불러오기를 걸고 null(= 막지 않음)
  const hkAccts = () => { if (OPS.Auth && !st.rosterU) { hkPeople(); return null; }
    return OPS.Auth ? (st.rosterU || []).filter(u => u.dept === "HK").map(u => ({ uid: u.uid, name: u.name, clean: u.clean || "" }))
      : (st.staff || []).filter(x => x.active !== false && x.dept === "HK").map(x => ({ uid: "", name: x.name, clean: "" })); };
  const acctHas = (a, n) => sameName(a.name, n) || (!!a.clean && sameName(a.clean, n));
  function roomOwn(id) {
    const me = myName(), who = asgOf(id), A = OPS.Auth;
    if (me && isMine(id, me)) return { k: "mine", who };
    if (asgTo(id) && A && A.kind === "personal") return { k: "other", who };   // 계정으로 정한 담당(나 아님)
    const names = splitNames(who); if (!names.length) return { k: "none", who: "" };
    const acc = hkAccts(), meN = normName(me); if (!acc) return { k: "unknown", who };
    const notMe = a => A && A.kind === "personal" && a.uid ? a.uid !== A.uid : normName(a.name) !== meN;
    return names.some(n => acc.some(a => notMe(a) && acctHas(a, n))) ? { k: "other", who } : { k: "unknown", who };
  }
  // [web] 2026-12-12 결정 200 = 가: 키핑은 일반 직원 · 부서장 모두 근무 동(담당 동) 방만 다룬다. 다른 동 방 = 보기만(단추 0개) — 근무 동이 정해진 뒤에만(고르기 전에는 목록 자체가 안 나옴)
  const hkAway = id => { if (st.role !== "HK" || !multiB() || !bLocked()) return false; const w = workB(), r = ((boardM() || {}).rooms || {})[id]; return !!(w && r && r.b && r.b !== w); };
  const ownOf = id => hkAway(id) ? { k: "away", who: asgOf(id) } : ownGate() ? roomOwn(id) : { k: "mine", who: asgOf(id) };   // 판정 대상이 아니면 지금대로(모두 누를 수 있음)
  const OWN_ACTS = new Set(["hkco", "hkcostart", "start", "cleaned", "done", "undone", "stillin", "ack"]);   // 남의 방에서 막는 청소 단계 단추(서버 0053과 같은 범위 + 확인)
  // [web] 2026-12-11 대표 결정 181 = 가: 담당 없는 방(배정 대기)도 룸메이드는 [이 방 내가 할게요]를 먼저(두 명이 같은 방에 들어가는 것 막음). 148(담당 확인 안 됨 = 꼬리표만)은 그대로
  //   담당 없는 방은 개인 계정 룸메이드만(맡으면 담당이 그 계정으로 정해짐). 공용 PIN 계정 · 로그인 없는 1인 시험판은 "나"가 정해지지 않으므로 146처럼 지금대로 누른다
  // [web] 2026-12-12 결정 200 = 가 ④: 청소표 담당 이름이 어느 계정과도 안 맞는 방(unknown)도 개인 계정 룸메이드는 [이 방 내가 할게요] 먼저(148 "막지 않음"을 바꿈)
  const ownTake = o => o.k === "other" || ((o.k === "none" || o.k === "unknown") && !!(OPS.Auth && OPS.Auth.kind === "personal"));
  const ownStop = id => { const o = ownOf(id), r0 = boardM().rooms[id];
    if (o.k === "away") { flash(`${r0 ? rLabel(r0) + "호는 " : ""}다른 동 방입니다. 근무 동(${bName(workB())}) 방만 누를 수 있습니다.`); return true; }
    if (!ownTake(o)) return false;
    flash(o.k === "none" ? `${r0 ? rLabel(r0) + "호는 " : ""}배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요.` : `${r0 ? rLabel(r0) + "호는 " : ""}${o.who || "다른 직원"}님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요.`); return true; };   // 남의 방이면 안내하고 true(청소 단계 단추 · 인스펙 창이 같이 쓴다)
  const takeBtn = (id, cls) => `<button type="button" class="${cls || "btn sm main"}" data-svc="takeover" data-id="${esc(id)}">이 방 내가 할게요</button>`;
  // 키핑 부서장 알림(148 = 가, 설계 4-4): 오늘 청소표 담당 이름 중 어느 활성 키핑 계정과도 안 맞는 이름 · 오늘 청소표에 없는 키핑 계정
  function asgNameGap() {
    const acc = hkAccts(); if (!acc) return null;
    const dd = dayDoc(st.rdate), sheet = new Set(); Object.values((dd && dd.assign) || {}).forEach(v => splitNames(v).forEach(n => sheet.add(n)));
    const noAcc = [...sheet].filter(n => !acc.some(a => acctHas(a, n))), noSheetA = acc.filter(a => ![...sheet].some(n => acctHas(a, n)));
    return { noAcc, noSheet: noSheetA.map(a => a.name), noSheetA, sheetN: sheet.size };
  }
  function asgNames() {
    const set = new Set, dd = dayDoc(st.rdate);
    Object.values((dd && dd.assign) || {}).forEach(v => splitNames(v).forEach(n => set.add(n)));
    Object.values(st.svc || {}).forEach(x => { if (x && x.asg && x.asg.name) splitNames(x.asg.name).forEach(n => set.add(n)); });
    (st.staff || []).filter(x => x.active && x.dept === "HK").forEach(x => set.add(x.name));
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  const canAssign = () => !OPS.Auth || !!(OPS.Auth.owner || OPS.headOf("HK") || OPS.isMgr(st.role));
  // 팀장 직함에 동 이름이 있으면("본관 하우스키핑 팀장") 그 동만 배정한다. 직함에 동이 없는 부서장 · 관리자(OWNER)는 지금처럼 두 동 모두(배정 대리 · 서버 규칙 0029 전까지)
  const asgMyB = () => { const A = OPS.Auth; if (!A || A.owner || !OPS.headOf("HK") || !multiB()) return ""; const t = String(A.title || ""), b = boardM().buildings.find(x => t.startsWith(x.name + " ")); return b ? b.id : ""; };
  const asgBOk = b => canAssign() && (!asgMyB() || !b || b === asgMyB());
  const canAssignRoom = id => asgBOk((boardM().rooms[id] || {}).b);
  // 배정 안 된 방 알림 · 배정판을 보는 사람: 키핑 부서장(로그인) · 시험 모드는 staffTestHead=1
  const asgBoss = () => OPS.Auth ? !!(OPS.Auth.owner || OPS.headOf("HK")) : mem.get("staffTestHead", "") === "1";
  // 키핑 계정 목록(개인 계정). 로그인 없는 시험 모드는 직원 목록 이름(계정 id 없음)
  const hkPeople = () => { if (OPS.Auth && !st.rosterU && !st.rosterBusy) { st.rosterBusy = true; loadRoster().finally(() => { st.rosterBusy = false; }); }   // 로그인이 늦었거나 처음 불러오기에 실패했으면 여기서 다시
    return hkPeopleL(); };
  const hkPeopleL = () => (OPS.Auth ? (st.rosterU || []).filter(u => u.dept === "HK").map(u => ({ uid: u.uid, name: u.name, clean: u.clean || "" })) : (st.staff || []).filter(x => x.active !== false && x.dept === "HK").map(x => ({ uid: "", name: x.name }))).sort((a, b) => a.name.localeCompare(b.name));
  const pKey = u => u.uid ? "u:" + u.uid : u.name, pFind = k => hkPeople().find(u => pKey(u) === k) || null;
  // 오늘 청소할 방(퇴실 + 할 재실, 끝난 방 제외) — 배정 대상
  const asgWork = x => !(x.s && (x.s.done || x.s.ext)) && (x.type === "out" || OPS.Svc.hkTodo(x));
  // 지금 손댈 수 있는데 담당이 없는 방(퇴실 확인됨 · 할 재실) — 알림 기준(설계서 4-1)
  const asgWait = x => asgWork(x) && (x.type !== "out" || !!(x.s && x.s.co)) && !asgOf(x.id);
  // 어제 그 방의 담당(앱에서 정한 것 우선, 없으면 어제 청소표)
  const asgPrev = id => { const pv = (st.svcPrev || {})[id]; if (pv && pv.asg !== undefined && pv.asg !== null) return { name: pv.asg.name || "", to: pv.asg.to || "" };
    const dd = dayDoc(OPS.Rooms.addDays(st.rdate, -1)); return { name: (dd && dd.assign && dd.assign[id]) || "", to: "" }; };
  const foAsg = id => st.asgEdit && canAssignRoom(id) && st.role !== "FO" ? asgSel(id) : asgChip(id);   // [web] 관리자 청소·재실에서도 담당 바꾸기
  // [web] 담당별 진행: 청소할 방(퇴실·할 재실) 기준 완료/청소 중/남음. 남은 방이 평균의 1.5배 넘고 3실 이상이면 "밀림"
  function asgProgress(rows) {
    const work = rows.filter(x => (x.type === "out" && !(x.s && x.s.ext)) || (x.type === "stay" && (x.s.done || OPS.Svc.hkTodo(x))));
    const P = new Map(), add = (n, x) => { const p = P.get(n) || { n, all: 0, done: 0, ing: 0, out: 0 }; p.all++; if (x.s && x.s.done) p.done++; else if (x.s && x.s.start) p.ing++; if (x.type === "out" && !(x.s && x.s.done)) p.out++; P.set(n, p); };
    work.forEach(x => { const ns = splitNames(asgOf(x.id)); if (!ns.length) add("", x); else ns.forEach(n => add(n, x)); });
    const L = [...P.values()], named = L.filter(p => p.n), avg = named.length ? named.reduce((a, p) => a + (p.all - p.done), 0) / named.length : 0;
    L.forEach(p => { p.left = p.all - p.done; p.late = !!p.n && p.left >= 3 && p.left >= avg * 1.5; });
    return L.sort((a, b) => (!a.n) - (!b.n) || b.left - a.left || a.n.localeCompare(b.n));
  }
  function asgCard(rows) {
    if (!(st.role === "MG" || (st.role === "HK" && canAssign()))) return "";
    const L = asgProgress(rows); if (!L.length || !L.some(p => p.n)) return "";
    const who = st.asgWho || "", late = L.filter(p => p.late).length;
    return `<section class="card asgc"><details class="asgd" ${mem.get("asgOpen", "1") === "1" ? "open" : ""}><summary><h2 style="display:inline;margin:0">담당별 진행</h2> <span class="c">${L.filter(p => p.n).length}명</span>${late ? ` <span class="chip late">밀림 ${late}</span>` : ""}</summary>
      <p class="sub hint">청소할 방(퇴실 + 할 재실) 기준. 이름을 누르면 그 사람 방만 아래에 보입니다. 남은 방이 평균의 1.5배 넘으면 "밀림".</p>
      <div class="asgl">${L.map(p => `<button type="button" class="asgp ${p.late ? "late" : ""} ${who && who === p.n ? "on" : ""}" data-asgwho="${esc(p.n || "__none")}" aria-pressed="${!!who && who === (p.n || "__none")}"><b>${esc(p.n || "담당 없음")}</b><span class="prog"><i style="width:${p.all ? Math.round(p.done / p.all * 100) : 0}%"></i></span><small>완료 ${p.done}/${p.all}${p.ing ? ` · 청소 중 ${p.ing}` : ""}${p.left ? ` · 남음 ${p.left}` : ""}${p.late ? " · 밀림" : ""}</small></button>`).join("")}</div>
      <div class="acts" style="margin-top:8px">${who ? `<button type="button" class="btn sm" data-asgwho="">전체 보기</button>` : ""}${canAssign() && st.role === "MG" ? `<button type="button" class="btn sm" data-asgedit="1" aria-pressed="${!!st.asgEdit}">${st.asgEdit ? "담당 바꾸기 끝" : "담당 바꾸기"}</button>` : ""}</div></details></section>`;
  }
  document.addEventListener("click", e => { const w = e.target.closest("[data-asgwho]"); if (!w) return; const v = w.dataset.asgwho; st.asgWho = st.asgWho === v ? "" : v; render(); });
  document.addEventListener("toggle", e => { if (e.target.classList && e.target.classList.contains("asgd")) mem.set("asgOpen", e.target.open ? "1" : "0"); }, true);
  const asgChip = id => { const n = asgOf(id); return n ? `<span class="chip asg" title="담당">${esc(n)}</span>` : ""; };
  function asgSel(id) {
    const cur = asgOf(id), to = asgTo(id), sh = sheetAsg(id), sv = st.svc[id], over = !!(sv && sv.asg !== undefined && sv.asg !== null);
    const P = hkPeople(), pk = new Set(P.map(u => normName(u.name)));
    const names = asgNames().filter(n => !pk.has(normName(n))); if (cur && !pk.has(normName(cur)) && !names.some(n => n === cur)) names.unshift(cur);
    const selP = over && cur ? P.find(u => to ? u.uid === to : normName(u.name) === normName(cur)) : null;
    return `<select class="asgsel" data-asg="${esc(id)}" aria-label="${esc(rLabel(boardM().rooms[id]))} 담당">
      <option value="__sheet" ${!over ? "selected" : ""}>청소표대로${sh ? ` (${esc(sh)})` : " (없음)"}</option>
      <option value="" ${over && !cur ? "selected" : ""}>담당 없음</option>
      ${P.length ? `<optgroup label="키핑 직원">${P.map(u => `<option value="${esc(pKey(u))}" ${selP === u ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</optgroup>` : ""}
      ${names.length ? `<optgroup label="${P.length ? "계정 없는 이름" : "이름"}">${names.map(n => `<option value="${esc(n)}" ${over && !selP && cur === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>` : ""}
      <option value="__new">직접 입력…</option></select>`;
  }
  // 고른 값 → { name, to }. null = 청소표대로
  function asgPickOf(v) {
    if (v === "__sheet") return null;
    if (v === "") return { name: "", to: "" };
    const u = pFind(v); return u ? { name: u.name, to: u.uid } : { name: v, to: "" };
  }
  async function asgSet(id, v) {
    if (pastBlock()) { render(); return; }   // [web] 2026-12-09 결정 96
    if (!canAssign()) { flash("담당은 키핑 부서장·관리자가 바꿉니다."); return; }
    if (!canAssignRoom(id)) { flash("다른 동의 담당은 그 동 팀장이 정합니다."); render(); return; }
    let pk = asgPickOf(v);
    if (v === "__new") { const name = (prompt("담당 이름") || "").trim().slice(0, 20); if (!name) { render(); return; } pk = { name, to: "" }; }
    try { const doc = await OPS.Svc.setAsg(st.rdate, id, st.svc[id] || null, actor(), pk ? pk.name : null, pk ? pk.to : ""); st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, doc); render(); }
    catch (e) { flash(e.message || String(e)); }
  }
  // ---------- [web] 2026-12-07 오늘 배정(대표 결정: 키핑 부서장이 직접, 청소표 모양 그대로) ----------
  //   들어가는 곳 = 청소·재실 맨 위 「오늘 배정 · 담당 없음 n실」(담당 바꾸기 뒤에 숨기지 않는다).
  //   ① 사람을 누르고 ② 방 칸을 누르면 그 사람으로 바로 저장(1방 = 1번). 같은 사람 방을 다시 누르면 풀림 · 다른 사람 방은 한 번 물음.
  //   묶음 머리(청소 종류 · 객실구분 · 층)를 누르면 그 묶음의 담당 없는 방을 한꺼번에. "어제처럼 채우기"는 빈 칸만. 시스템이 대신 정하지 않는다.
  //   저장 형식은 그대로(asg name · to). 두 기기가 같은 방을 동시에 바꾸면 나중 것은 저장하지 않는다(ops_merge_if). 방금 한 것은 되돌릴 수 있다.
  const asgUi = () => (st.role === "HK" || OPS.isMgr(st.role)) && (OPS.Auth ? canAssign() : (OPS.isMgr(st.role) || asgBoss()));
  const ASG_KINDS = ["객실청소", "재실청소", "전체재실"];   // 청소표의 줄 순서
  // [web] 2026-12-09 결정 115 = 가: 그날 청소표 객실구분(cleanType, 시트 글자 그대로)이 있으면 그것 — 없으면 객실 정보 타입
  const sheetTypeOf = id => { const d = dayDoc(st.rdate); const v = d && d.cleanType && d.cleanType[id]; return v ? String(v).trim() : ""; };
  const asgTypeOf = x => sheetTypeOf(x.id) || String((x.r && x.r.type) || "").trim();
  const asgTypeShort = t => { const m = String(t || "").match(/^[^\s(（]+/); return m ? m[0].slice(0, 6) : ""; };
  // 사람 칩: 키핑 계정 + 계정이 없는 이름(청소표에만 있는 이름 · 직접 적은 이름)
  const asgPeople = () => { const P = hkPeople().slice(), has = new Set(P.map(u => normName(u.name))); asgNames().forEach(n => { if (!has.has(normName(n))) { has.add(normName(n)); P.push({ uid: "", name: n }); } }); return P; };
  const asgPerson = k => (k && asgPeople().find(u => pKey(u) === k)) || null;
  const asgIs = (id, u) => { const to = asgTo(id); return u.uid && to ? to === u.uid : splitNames(asgOf(id)).some(n => normName(n) === normName(u.name) || (!!u.clean && normName(n) === normName(u.clean))); };
  // 배정 화면에 나오는 방: 지금 동의 오늘 청소할 방(끝난 방 · 연장 제외)
  const asgBoardRows = () => asgToolRows().slice().sort((a, c) => (+a.r.no - +c.r.no) || a.r.no.localeCompare(c.r.no));
  // 내가 담당을 정할 수 있는 모든 동의 청소할 방(들어가는 단추의 "담당 없음 n실" · 다른 동에 남은 방 알림)
  const asgAllRows = () => svcRows().filter(x => asgWork(x) && asgBOk(multiB() ? x.r.b : "") && (!multiB() || !bLocked() || x.r.b === (fixB() || st.svcB)));   // 근무 동에 고정된 사람(키핑)은 그 동만
  const asgNoneB = () => { if (!multiB()) return ""; const N = asgAllRows().filter(x => !asgOf(x.id)); if (!N.length || N.some(x => x.r.b === st.svcB)) return ""; return N[0].r.b; };   // 지금 동은 다 정했는데 다른 동에 담당 없는 방이 있으면 그 동
  function asgOpen(toNone) {
    if (pastBlock()) return;   // [web] 2026-12-09 결정 96: 이틀 전 날짜에는 배정 화면을 열지 않는다
    st.asgBoard = true; st.asgEdit = false; st.asgWho = ""; st.tab = "svc";
    if (multiB()) { const my = asgMyB(), nb = asgNoneB(); if (my) st.svcB = my; else if (nb && !bLocked()) st.svcB = nb; }
    render(); asgTopFix();
    if (toNone) setTimeout(asgToNone, 80); else { try { window.scrollTo(0, 0); } catch (e) {} }   // 알림 단추는 누른 뒤 화면이 한 번 더 그려진다 → 그 뒤에 첫 빈 방으로
  }
  // 사람 줄이 붙는 자리: 머리 줄이 위에 붙어 있는 화면(PC)에서는 그 아래
  function asgTopFix() { try { const h = document.querySelector("header"), t = h && getComputedStyle(h).position === "sticky" ? Math.round(h.getBoundingClientRect().height) : 0; document.documentElement.style.setProperty("--asg-top", t + "px"); } catch (e) {} }
  window.addEventListener("resize", () => { if (st.asgBoard) asgTopFix(); });
  function asgToNone() { const n = document.querySelector("#asgBoard .asgtile.none"); if (!n) return; try { n.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} n.classList.remove("blink"); void n.offsetWidth; n.classList.add("blink"); try { n.focus({ preventScroll: true }); } catch (e) {} }
  function asgEntry() {
    if (pastLock() || !asgUi() || st.asgBoard || boardM() === DEMO) return "";
    const W = asgAllRows();
    if (!W.length) return "";
    const none = W.filter(x => !asgOf(x.id)).length, ppl = new Set(); W.forEach(x => splitNames(asgOf(x.id)).forEach(n => ppl.add(normName(n))));
    const day = st.rdate === OPS.ymd(Date.now()) ? "오늘" : st.rdate.slice(5).replace("-", "/");
    const diffN = W.filter(x => sheetDiff(x.id)).length;
    return `<button type="button" class="asge ${none ? "need" : "ok"}" data-asgopen="1">${none ? `<b>${esc(day)} 배정</b><span>담당 없음 <b class="n">${none}</b>실</span>` : `<b>${esc(day)} 배정 완료</b><span>${ppl.size}명 · ${W.length}실</span>`}<i aria-hidden="true">›</i></button>`
      // [web] 2026-12-09 같은 화면에 두 번 뜨던 "오늘 청소표 아직 안 올림": 배정 단추를 보는 사람(asgUi)은 늘 청소표 카드(ctCard)도 보므로 카드의 연동 줄(ctSync) 하나만 남긴다
      + (sheetMissing() && !ctShow() ? `<p class="asge-w" role="status"><b>오늘 청소표 아직 안 올림</b> · 배정을 끝낸 청소표를 올리면 담당이 그대로 들어옵니다</p>` : "")
      + (diffN ? `<button type="button" class="asgsd" data-asgopen="diff"><b>청소표와 다름</b><span><b class="n">${diffN}</b>실</span><i aria-hidden="true">›</i></button>` : "")
      + asgGapLine();
  }
  // [web] 2026-12-09 결정 148 = 가: 청소표 담당 이름 ↔ 키핑 계정이 안 맞는 수(부서장 · OWNER만). 이름 맞추기 방법(질문 147)은 답 뒤에 [맞추기]를 붙인다
  function asgGapLine() {
    if (!asgBoss() || st.rdate !== OPS.ymd(Date.now())) return "";
    const g = asgNameGap(); if (!g || !g.noAcc.length) return "";
    const show = g.noAcc.slice(0, 5).map(esc).join(" · ") + (g.noAcc.length > 5 ? ` 외 ${g.noAcc.length - 5}` : "");
    const head = `<b>청소표 이름 중 계정 없는 이름 ${g.noAcc.length}개</b>${g.noSheet.length ? ` · 오늘 청소표에 없는 키핑 계정 ${g.noSheet.length}개` : ""}`;
    // [web] 2026-12-11 대표 지시(09:15 UTC "룸메이드 배정 청소표 반영 시 그대로 아이디에 맞게 모두 배정 자동으로 되어야해"): 그 자리에서 [맞추기]
    //   이름마다 계정을 1번 고르면 그 계정의 청소표 이름(0053 · 결정 147)에 저장 → 같은 이름의 방이 그 계정 담당으로 바로 보인다(다음 청소표부터도 자동).
    //   저장은 기존 서버 함수 staff-admin(부서장 = 자기 부서 · OWNER만, 바꾼 기록 남음) — DB 변경 없음. 고를 계정 = 오늘 청소표에 이름이 없는 키핑 계정
    if (asgMatchOk() && g.noSheetA.some(a => a.uid)) {
      const opts = g.noSheetA.filter(a => a.uid).map(a => `<option value="${esc(a.uid)}">${esc(a.name)}${a.clean ? ` (지금 청소표 이름: ${esc(a.clean)})` : ""}</option>`).join("");
      const rows = g.noAcc.map(n => `<label class="asgmatch"><span data-noi18n>${esc(n)}</span> → <select data-asgmatch="${esc(n)}"><option value="">계정 고르기</option>${opts}</select></label>`).join("");
      return `<div class="asgap" role="status">${head}<br>아래에서 이름마다 그 사람의 계정을 고르면 바로 맞춰집니다(다음 청소표부터도 자동). 계정이 없는 사람은 「직원 관리」에서 계정을 만든 뒤 고릅니다.<div class="asgmatchs">${rows}</div></div>`;
    }
    return `<p class="asgap" role="status">${head}<br><span data-noi18n>${show}</span> — 이 이름의 방은 룸메이드 화면에 "담당 확인 안 됨"으로 보이고 누구나 누를 수 있습니다. 맞추기: 「직원 관리」 → 그 직원 [정보 수정] → <b>청소표 이름</b>에 위 이름 그대로 적기</p>`;
  }
  // [맞추기] 저장은 staff-admin을 부를 수 있는 사람만(OWNER · 키핑 부서장). 그 밖(관리자 등)은 지금처럼 안내 글
  const asgMatchOk = () => !!(OPS.Auth && OPS.callFn && OPS.Auth.kind === "personal" && (OPS.Auth.owner || OPS.headOf("HK")));
  async function asgMatch(name, uid) {
    const a = (st.rosterU || []).find(u => u.uid === uid); if (!a || !name) return;
    if (a.clean && !confirm(`${a.name} 계정의 청소표 이름이 지금 "${a.clean}"입니다. "${name}"(으)로 바꿀까요?`)) { render(); return; }
    const r = await OPS.callFn("staff-admin", { action: "update", user_id: uid, clean_name: name });
    if (!r || r.status !== 200) { flash("맞추지 못했습니다: " + ((r && r.data && r.data.error) || "다시 시도해 주십시오.")); render(); return; }
    a.clean = name; flash(`✓ "${name}" = ${a.name} 계정으로 맞췄습니다 → 그 방들이 ${a.name} 담당으로 보입니다.`);
    await loadRoster(); render();
  }
  function asgBoardView() {
    const M = boardM(), b = multiB() ? st.svcB : "", bn = b ? bName(b) : "", ok = asgBOk(b);
    const W = asgBoardRows(), P = asgPeople(), u = asgPerson(st.asgPick), none = W.filter(x => !asgOf(x.id)), allB = multiB() ? svcRows().filter(asgWork) : [];
    const sort = mem.get("asgSort", "sheet") === "floor" ? "floor" : "sheet", day = st.rdate === OPS.ymd(Date.now()) ? "오늘" : st.rdate.slice(5).replace("-", "/");
    // 사람별 맡은 방 수(이 동, 끝난 방 포함) — 방 수 + 퇴실 · 재실
    const all = svcRows().filter(x => (!b || x.r.b === b) && ((x.type === "out" && !(x.s && x.s.ext)) || (x.type === "stay" && ((x.s && x.s.done) || OPS.Svc.hkTodo(x)))));
    const cnt = p => { const L = all.filter(x => asgIs(x.id, p)); return { n: L.length, o: L.filter(x => x.type === "out").length, s: L.filter(x => x.type !== "out").length }; };
    const CH = new Map(); W.forEach(x => { const c = sheetDiff(x.id); if (c) CH.set(x.id, c); });
    const tile = x => { const n = asgOf(x.id), mine = !!u && asgIs(x.id, u), pend = asgPend.has(x.id), t = asgTypeShort(asgTypeOf(x)), chg = CH.has(x.id);
      return `<button type="button" class="asgtile ${n ? "" : "none"} ${mine ? "mine" : ""} ${pend ? "pend" : ""} ${chg ? "chg" : ""}" data-asgtile="${esc(x.id)}" ${ok ? "" : "disabled"} aria-label="${esc(rLabel(x.r))}호 ${esc(x.kind)} ${n ? "담당 " + esc(n) : "담당 없음"}${chg ? " · 청소표와 다름" : ""}"><b>${esc(x.r.no)}</b>${sort === "floor" ? `<small class="k k-${x.kind === "객실청소" ? "out" : x.kind === "전체재실" ? "full" : "lite"}">${esc(x.kind === "객실청소" ? "퇴실" : x.kind === "전체재실" ? "전체" : "재실")}</small>` : t ? `<small>${esc(t)}</small>` : ""}<span>${n ? esc(n) : "없음"}</span>${chg ? `<i class="asgc">다름</i>` : ""}</button>`; };
    const head = (key, label, L, big) => { const f = L.filter(x => !asgOf(x.id)).length; return `<button type="button" class="asgg ${big ? "big" : ""}" data-asggrp="${esc(key)}" ${ok ? "" : "disabled"} aria-label="${esc(label.replace(/<[^>]+>/g, ""))} ${L.length}실, 담당 없음 ${f}실 — 누르면 담당 없는 방을 한꺼번에 배정">${label} <b>${L.length}</b>${f ? `<small class="asgw"> · 없음 ${f}</small>` : `<small> · 다 정함</small>`}${ok && u && f ? `<span class="asgg-go">${esc(u.name)}에게 ${f}실 ›</span>` : ""}</button>`; };
    let body = "";
    if (sort === "floor") {
      const F = new Map(); W.forEach(x => { const f = floorOf(x.r.no); (F.get(f) || F.set(f, []).get(f)).push(x); });
      body = [...F.keys()].sort((a, c) => +a - +c).map(f => `<div class="asgsec">${head("f|" + f, esc(f) + "층", F.get(f), true)}<div class="asgtiles">${F.get(f).map(tile).join("")}</div></div>`).join("");
    } else {
      body = ASG_KINDS.map(k => { const K = W.filter(x => x.kind === k); if (!K.length) return "";
        const T = new Map(); K.forEach(x => { const t = asgTypeOf(x); (T.get(t) || T.set(t, []).get(t)).push(x); });
        const types = [...T.keys()].sort((a, c) => (!a) - (!c) || a.localeCompare(c));
        return `<div class="asgsec">${head("k|" + k, kindChip(k), K, true)}${types.map(t => `<div class="asgsub">${types.length > 1 || t ? head("t|" + k + "|" + t, esc(t || "객실구분 없음"), T.get(t), false) : ""}<div class="asgtiles">${T.get(t).map(tile).join("")}</div></div>`).join("")}</div>`; }).join("");
    }
    const chgL = W.filter(x => CH.has(x.id)).sort((a, c) => CH.get(c.id).at - CH.get(a.id).at);
    const chgHtml = chgL.length ? `<details class="asgchg" id="asgDiff" ${st.asgDiffOpen ? "open" : ""}><summary>청소표와 다름 <b>${chgL.length}</b>실 <small>OPS에서 바꿔 청소표 담당과 다른 방 · 청소표를 고쳐 다시 올리면 청소표대로 돌아갑니다(시작한 방 빼고)</small></summary><ul>${chgL.map(x => { const c = CH.get(x.id); return `<li><b>${esc(x.r.no)}</b> <span>청소표 ${esc(c.from || "담당 없음")} → 지금 ${esc(c.to || "담당 없음")}</span> <small>${esc(tAt(c))}${c.by ? " · " + esc(c.by) : ""}</small></li>`; }).join("")}</ul></details>` : "";
    const prevN = none.filter(x => asgPrev(x.id).name).length, un = st.asgUndo, ob = asgNoneB(), obN = ob ? allB.filter(y => y.r.b === ob && !asgOf(y.id)).length : 0;
    return `<section class="card asgb" id="asgBoard"><div class="rbar" style="margin-bottom:6px"><h2 style="margin:0">${esc(day)} 배정${bn ? ` · ${esc(bn)}` : ""}</h2></div>
      ${bPick(() => `<div class="chips bldc">${M.buildings.map(x => { const nb = allB.filter(y => y.r.b === x.id && !asgOf(y.id)).length; return `<button type="button" data-svcb="${esc(x.id)}" aria-pressed="${x.id === st.svcB}">${esc(x.name)}${nb ? `<small class="asgw"> · 없음 ${nb}</small>` : ""}</button>`; }).join("")}</div>`)}
      ${!ok ? `<p class="sub warnt">${esc(bn)}은 다른 팀장의 동입니다. 여기서는 보기만 합니다.</p>` : !W.length ? "" : u ? `<p class="sub asgb-how on"><b>${esc(u.name)}</b>님에게 줄 방을 누르십시오. 누르면 바로 저장됩니다 · 다시 누르면 풀립니다.</p>` : `<p class="sub asgb-how"><b>① 사람</b>을 누르고 <b>② 방</b>을 누르면 바로 저장됩니다.</p>`}
      ${!W.length ? `<div class="empty">${esc(bn)} ${esc(day)} 배정할 방이 없습니다.</div>` : `
      ${P.length ? `<div class="asgb-p" role="group" aria-label="누구에게 줄지 고르기">${P.map(p => { const c = cnt(p); return `<button type="button" class="asgpp" data-asgpick="${esc(pKey(p))}" aria-pressed="${!!u && pKey(u) === pKey(p)}" ${ok ? "" : "disabled"}><b>${esc(p.name)}</b><small>${c.n}실${c.n ? ` · 퇴실 ${c.o} · 재실 ${c.s}` : ""}</small></button>`; }).join("")}</div>` : `<p class="sub warnt">키핑 직원 계정이 없습니다. 설정 → 직원·권한에서 계정을 만들거나 가입 신청을 승인하십시오.</p>`}
      <div class="asgb-t"><div class="chips" role="group" aria-label="방 묶는 순서"><button type="button" data-asgsort="sheet" aria-pressed="${sort === "sheet"}">청소표 순서</button><button type="button" data-asgsort="floor" aria-pressed="${sort === "floor"}">층별 보기</button></div>
        ${ok && prevN ? `<button type="button" class="btn" data-asgprev="1" title="담당이 없는 방만 어제 그 방의 담당으로 채웁니다">어제처럼 채우기 <b>${prevN}</b>실</button>` : ""}</div>
      ${body}${chgHtml}
      <div class="asgb-foot">${none.length ? `<button type="button" class="btn asgnx" data-asgnext="1">담당 없음 <b>${none.length}</b>실 ›</button>` : ob ? `<button type="button" class="btn asgnx" data-svcb="${esc(ob)}">${esc(bName(ob))} 담당 없음 <b>${obN}</b>실 ›</button>` : `<span class="asgb-ok">모두 배정했습니다 · ${W.length}실</span>`}
        ${un ? `<button type="button" class="btn" data-asgundo="1" aria-label="방금 것 되돌리기${un.items.length > 1 ? ` ${un.items.length}실` : ""}"><span class="asgw-l">방금 것 </span>되돌리기${un.items.length > 1 ? ` (${un.items.length}실)` : ""}</button>` : ""}<button type="button" class="btn main" data-asgclose="1">배정 끝</button></div>`}</section>`;
  }
  // 2026-12-08 결정 28 · 33(배정 기준 = 구글 청소표): "청소표와 다름" = 이 날짜 청소표에 담당 칸이 있고, OPS에서 바꾼 담당(asg)이 청소표 담당과 다른 방.
  //   (전에는 "첫 배정 뒤 바뀜"을 방 기록 20줄에서 읽었다 → 지금 올린 청소표와 바로 비교. 기록 길이와 상관없다.) 저장 · DB 변경 없음
  function sheetDiff(id) {   // (이름 주의: 룸메이드 화면의 asgDiff()는 다른 함수)
    const sv = st.svc[id], dd = dayDoc(st.rdate);
    if (!sv || sv.asg === undefined || sv.asg === null || !(dd && dd.assign)) return null;
    const sh = sheetAsg(id), cur = sv.asg.name || "";
    return normName(cur) !== normName(sh) ? { from: sh, to: cur, at: sv.asg.at || 0, by: sv.asg.by || "" } : null;
  }
  // 오늘 청소표를 아직 안 올렸나(올리면 roomDays.src.clean이 생김)
  const sheetMissing = () => { const T = OPS.ymd(Date.now()); return st.rdate === T && !!dayDoc(T) && !((dayDoc(T).src || {}).clean); };
  // 청소표를 다시 올리면(결정 33): 이 날짜에 OPS에서 바꾼 담당 중 새 청소표와 다른 방을 청소표대로 되돌린다. 이미 시작한 방(시작 · 청소 끝 · 완료)은 그대로
  async function asgSheetReset(date, assign) {
    const out = { n: 0, keep: [] }; if (date !== st.svcDate) return out;
    for (const [id, sv] of Object.entries(st.svc || {})) {
      if (!sv || sv.asg === undefined || sv.asg === null || normName(sv.asg.name || "") === normName((assign || {})[id] || "")) continue;
      if (sv.start || sv.cleaned || sv.done) { out.keep.push(id); continue; }
      try { const doc = await OPS.Svc.setAsg(date, id, sv, actor(), null, "", { asg: sv.asg }); st.svc[id] = Object.assign({ id: OPS.Svc.sid(date, id) }, doc); out.n++; }
      catch (e) { out.keep.push(id); }
    }
    return out;
  }
  const asgPend = new Set();
  // 한 방 저장: 누른 순간 화면에 먼저 보이고(기다리지 않고 다음 방을 누를 수 있게) 저장이 안 되면 되돌린다. expect = 내가 본 담당 그대로일 때만
  async function asgPut(id, pk) {
    if (pastLock()) throw new Error(PAST_LOCK_MSG);   // [web] 2026-12-09 결정 96
    const cur0 = st.svc[id] || null, prev = cur0 && cur0.asg !== undefined ? cur0.asg : null, a = actor();
    asgPend.add(id);
    st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, cur0 || {}, { asg: pk ? { name: pk.name, to: pk.to || "", at: Date.now() } : null });
    render();
    try {
      let doc;
      try { doc = await OPS.Svc.setAsg(st.rdate, id, cur0, a, pk ? pk.name : null, pk ? pk.to : "", { asg: prev || null }); }
      catch (e) {
        if (!e.conflict) throw e;
        // 서버 값을 다시 읽는다: 담당이 내가 본 것과 같으면(시각 차이뿐) 한 번 더, 다르면 그 값을 보여 주고 저장하지 않는다
        const now = await Store.get(OPS.COL.roomSvc, OPS.Svc.sid(st.rdate, id)).catch(() => null), na = now && now.asg ? now.asg : null;
        if (((na && na.name) || "") !== ((prev && prev.name) || "") || ((na && na.to) || "") !== ((prev && prev.to) || "") || (!na) !== (!prev)) { st.svc[id] = now || cur0; const err = new Error(`${rLabel(boardM().rooms[id])}호는 다른 기기에서 방금 담당을 바꿨습니다(${(na && na.name) || "없음"}). 저장하지 않았습니다 — 화면을 확인하고 다시 눌러 주십시오.`); err.shown = true; throw err; }
        doc = await OPS.Svc.setAsg(st.rdate, id, now, a, pk ? pk.name : null, pk ? pk.to : "", { asg: na });
      }
      st.svc[id] = Object.assign({ id: OPS.Svc.sid(st.rdate, id) }, doc);
      return { id, prev, now: pk ? { name: pk.name || "", to: pk.to || "" } : null };
    } catch (e) { if (!e.shown) st.svc[id] = cur0 || undefined; if (st.svc[id] === undefined) delete st.svc[id]; throw e; }
    finally { asgPend.delete(id); }
  }
  async function asgPutAll(L, what) {   // L = [{ id, pk }]
    const done = []; let err = "";
    L.forEach(o => asgPend.add(o.id));   // 묶음이 저장되는 동안 그 방들을 다시 누르지 못하게
    for (const o of L) { try { done.push(await asgPut(o.id, o.pk)); } catch (e) { err = e.message || String(e); } }
    if (done.length) st.asgUndo = { what, items: done };
    render();
    if (err) flash(L.length > 1 ? `${what}: ${done.length}실 저장, ${L.length - done.length}실은 저장하지 못했습니다 — ${err}` : err);
    else if (L.length > 1 || /풀림|되돌/.test(what)) toast(L.length > 1 ? `${what}: ${done.length}실 ${/되돌/.test(what) ? "되돌렸습니다" : "배정했습니다"}.` : what, "ok");   // 한 방은 칸이 바로 바뀌므로 알림 글을 따로 띄우지 않는다(아래 줄을 가리지 않게)
  }
  function asgPaint(id) {
    if (asgPend.has(id)) return;
    if (!canAssign() || !canAssignRoom(id)) { flash("다른 동의 담당은 그 동 팀장이 정합니다."); return; }
    const u = asgPerson(st.asgPick), r = boardM().rooms[id];
    if (!u) { flash("먼저 위에서 사람을 누르십시오."); const p = document.querySelector("#asgBoard .asgb-p"); if (p) { p.classList.remove("nudge"); void p.offsetWidth; p.classList.add("nudge"); p.scrollIntoView({ block: "center", behavior: "smooth" }); } return; }
    const cur = asgOf(id);
    if (asgIs(id, u)) { asgPutAll([{ id, pk: sheetAsg(id) ? { name: "", to: "" } : null }], `${r.no}호 담당 풀림`); return; }   // 청소표에 이름이 있는 방은 "담당 없음"으로 덮어야 풀린다
    if (cur && !confirm(`${rLabel(r)}호는 ${cur}님 담당입니다.\n${u.name}님으로 바꿀까요?`)) return;
    asgPutAll([{ id, pk: { name: u.name, to: u.uid } }], `${r.no}호 → ${u.name}`);
  }
  function asgGroup(key) {
    if (!canAssign() || !asgBOk(multiB() ? st.svcB : "")) { flash("다른 동의 담당은 그 동 팀장이 정합니다."); return; }
    const u = asgPerson(st.asgPick); if (!u) { flash("먼저 위에서 사람을 누르십시오."); return; }
    const k = key.split("|"), W = asgBoardRows(), G = k[0] === "f" ? W.filter(x => floorOf(x.r.no) === k[1]) : k[0] === "k" ? W.filter(x => x.kind === k[1]) : W.filter(x => x.kind === k[1] && asgTypeOf(x) === (k[2] || ""));
    const name = k[0] === "f" ? k[1] + "층" : k[0] === "k" ? k[1] : `${k[1]} ${k[2] || "객실구분 없음"}`;
    const free = G.filter(x => !asgOf(x.id) && !asgPend.has(x.id)), other = G.filter(x => asgOf(x.id) && !asgIs(x.id, u) && !asgPend.has(x.id));
    let L = free;
    if (!free.length) { if (!other.length) { flash(`${name}: 새로 줄 방이 없습니다(모두 ${u.name}님 방).`); return; }
      if (!confirm(`${name} ${other.length}실은 모두 이미 담당이 있습니다.\n${u.name}님으로 바꿀까요?`)) return; L = other; }
    asgPutAll(L.map(x => ({ id: x.id, pk: { name: u.name, to: u.uid } })), `${u.name} · ${name}`);
  }
  function asgUndoLast() {
    const un = st.asgUndo; if (!un) return; st.asgUndo = null;
    const same = o => { const c = (st.svc[o.id] && st.svc[o.id].asg) || null; return o.now ? !!c && (c.name || "") === o.now.name && (c.to || "") === o.now.to : !c; };   // 그 뒤에 누가 다시 바꾼 방은 건드리지 않는다
    const T = un.items.filter(o => canAssignRoom(o.id)), L = T.filter(same).map(o => ({ id: o.id, pk: o.prev ? { name: o.prev.name || "", to: o.prev.to || "" } : null })), skip = un.items.length - L.length;
    if (!L.length) { render(); flash("되돌릴 방이 없습니다 — 그 뒤에 담당이 다시 바뀌었습니다."); return; }
    asgPutAll(L, L.length > 1 ? "되돌리기" : "되돌렸습니다").then(() => { st.asgUndo = null; render(); if (skip) flash(`${skip}실은 그 뒤에 담당이 다시 바뀌어 되돌리지 않았습니다.`); });
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest("[data-asgopen]")) { st.asgDiffOpen = t.closest("[data-asgopen]").dataset.asgopen === "diff"; asgOpen(false); if (st.asgDiffOpen) setTimeout(() => { const d = $("asgDiff"); if (d) try { d.scrollIntoView({ block: "center" }); } catch (e) {} }, 120); return; }
    if (t.closest("[data-asgclose]")) { st.asgBoard = false; render(); return; }
    const so = t.closest("[data-asgsort]"); if (so) { mem.set("asgSort", so.dataset.asgsort); render(); return; }
    const ti = t.closest("[data-asgtile]"); if (ti) { asgPaint(ti.dataset.asgtile); return; }
    const g = t.closest("[data-asggrp]"); if (g) { asgGroup(g.dataset.asggrp); return; }
    if (t.closest("[data-asgundo]")) { asgUndoLast(); return; }
    if (t.closest("[data-asgnext]")) asgToNone();
  });
  // ---------- [web] 2026-12-06 3단계: 배정판(한꺼번에 배정) — "담당 바꾸기"를 켠 키핑 부서장 화면 ----------
  //   ① 어제와 같게(담당 없는 방만 채움) ② 사람을 고르고 층을 누름 ③ 방 하나는 줄의 고르기 칸. 누르면 바로 저장되고, 이미 담당이 있는 방은 한 번 묻는다
  function asgTool() {
    if (!(st.asgEdit && canAssign())) return "";
    const b = multiB() ? st.svcB : "", bn = b ? bName(b) : "";
    if (!asgBOk(b)) return `<div class="asgt"><p class="sub warnt">${esc(bn)}은 다른 팀장의 동입니다. 여기서는 보기만 합니다.</p></div>`;
    const W = asgToolRows(), P = hkPeople(), pick = st.asgPick && pFind(st.asgPick) ? st.asgPick : "";
    if (!W.length) return `<div class="asgt"><p class="sub">${esc(bn)} 오늘 배정할 방이 없습니다.</p></div>`;
    const none = W.filter(x => !asgOf(x.id)), prevN = none.filter(x => asgPrev(x.id).name).length;
    const F = new Map(); W.forEach(x => { const f = floorOf(x.r.no), o = F.get(f) || { f, all: 0, none: 0 }; o.all++; if (!asgOf(x.id)) o.none++; F.set(f, o); });
    const floors = [...F.values()].sort((a, c) => +a.f - +c.f);
    return `<div class="asgt" id="asgTool"><h3>한꺼번에 배정${bn ? ` · ${esc(bn)}` : ""} <span class="c">청소할 방 ${W.length}실 · 담당 없음 <b class="${none.length ? "warnt" : ""}">${none.length}</b>실</span></h3>
      ${prevN ? `<div class="asgt-r"><button type="button" class="btn sm" data-asgprev="1">어제와 같게 <b>${prevN}</b>실</button><span class="sub hint">담당이 없는 방만 어제 그 방의 담당으로 채웁니다.</span></div>` : ""}
      ${P.length ? `<div class="asgt-r"><span class="asgt-l">① 누구에게</span><div class="chips">${P.map(u => `<button type="button" data-asgpick="${esc(pKey(u))}" aria-pressed="${pick === pKey(u)}">${esc(u.name)}</button>`).join("")}</div></div>
      <div class="asgt-r"><span class="asgt-l">② 어느 층</span><div class="chips">${floors.map(o => `<button type="button" data-asgfloor="${esc(o.f)}" ${pick ? "" : "disabled"}>${esc(o.f)}층 <b>${o.all}</b>${o.none ? `<small> · 없음 ${o.none}</small>` : ""}</button>`).join("")}${none.length ? `<button type="button" data-asgfloor="__none" ${pick ? "" : "disabled"}>담당 없는 방 전부 <b>${none.length}</b></button>` : ""}</div></div>
      <p class="sub hint">${pick ? `<b>${esc(pFind(pick).name)}</b>님에게 줄 층을 누르십시오. 누르면 바로 저장됩니다.` : "사람을 먼저 고르면 층 단추가 켜집니다."} 방 하나만 바꿀 때는 아래 줄의 고르기 칸을 쓰십시오.</p>`
      : `<p class="sub warnt">키핑 직원 계정이 없습니다. 설정 → 직원·권한에서 계정을 만들거나 가입 신청을 승인하십시오.</p>`}</div>`;
  }
  async function asgBulk(L, pk, what) {
    if (st.asgBusy || pastBlock()) return; st.asgBusy = true; let ok = 0, err = "";
    try { for (const x of L) { try { const p = typeof pk === "function" ? pk(x) : pk; const doc = await OPS.Svc.setAsg(st.rdate, x.id, st.svc[x.id] || null, actor(), p.name, p.to); st.svc[x.id] = Object.assign({ id: OPS.Svc.sid(st.rdate, x.id) }, doc); ok++; } catch (e) { err = e.message || String(e); } } }
    finally { st.asgBusy = false; }
    render(); if (err) flash(`${what}: ${ok}실 저장, ${L.length - ok}실은 저장하지 못했습니다 — ${err}`); else toast(`${what}: ${ok}실 배정했습니다.`, "ok");
  }
  const asgToolRows = () => { let L = svcRows(); if (multiB()) L = L.filter(x => x.r.b === st.svcB); return L.filter(asgWork); };
  document.addEventListener("click", e => {
    const pk = e.target.closest("[data-asgpick]"); if (pk) { st.asgPick = st.asgPick === pk.dataset.asgpick ? "" : pk.dataset.asgpick; render(); return; }
    const fl = e.target.closest("[data-asgfloor]"), pv = e.target.closest("[data-asgprev]");
    if (!fl && !pv) return;
    if (!canAssign() || !asgBOk(multiB() ? st.svcB : "")) { flash("다른 동의 담당은 그 동 팀장이 정합니다."); return; }
    const W = asgToolRows();
    if (pv) { const L = W.filter(x => !asgOf(x.id) && asgPrev(x.id).name); if (!L.length) return;
      if (st.asgBoard) asgPutAll(L.map(x => ({ id: x.id, pk: asgPrev(x.id) })), "어제처럼 채우기"); else asgBulk(L, x => asgPrev(x.id), "어제와 같게"); return; }
    const u = st.asgPick && pFind(st.asgPick); if (!u) { flash("사람을 먼저 고르십시오."); return; }
    const f = fl.dataset.asgfloor, T = f === "__none" ? W.filter(x => !asgOf(x.id)) : W.filter(x => floorOf(x.r.no) === f);
    const mineAlready = x => (u.uid && asgTo(x.id) === u.uid) || (!asgTo(x.id) && normName(asgOf(x.id)) === normName(u.name));
    const free = T.filter(x => !asgOf(x.id)), other = T.filter(x => asgOf(x.id) && !mineAlready(x));
    let L = free;
    if (other.length && confirm(`${f}층에 이미 담당이 있는 방 ${other.length}실이 있습니다.\n그 방도 ${u.name}님으로 바꿀까요?\n(취소 = 담당이 없는 ${free.length}실만 배정)`)) L = free.concat(other);
    if (!L.length) { flash(`${f === "__none" ? "담당 없는 방" : f + "층"}: 새로 배정할 방이 없습니다.`); return; }
    asgBulk(L, { name: u.name, to: u.uid }, `${u.name} · ${f === "__none" ? "담당 없는 방" : f + "층"}`);
  });
  // 미마감 줄의 "배정 안 된 방" → 오늘 배정 화면의 첫 빈 방(2026-12-07, 배정하는 길을 하나로). 배정 화면을 못 쓰는 경우만 예전처럼 담당 없는 방만 + 담당 바꾸기
  document.addEventListener("click", e => { if (!e.target.closest("[data-asgnone]")) return; if (asgUi()) { asgOpen(true); return; } st.asgWho = "__none"; st.asgEdit = true; st.tab = "svc"; render(); }, true);
  document.addEventListener("click", e => {
    const m = e.target.closest("[data-hkmine]"); if (m) { mem.set("hkMine", m.dataset.hkmine); render(); return; }
    if (e.target.closest("[data-hkme]")) { mem.set("hkMe", ""); render(); return; }
    if (e.target.closest("[data-asgedit]")) { st.asgEdit = !st.asgEdit; render(); }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "hkMeSel") { mem.set("hkMe", e.target.value); mem.set("hkMine", "1"); if (multiB() && !mem.get("rb:HK", "")) { const b = mineB(); if (b) setRb(b, false); } render(); return; }
    const a = e.target.closest && e.target.closest("select[data-asg]"); if (a) asgSet(a.dataset.asg, a.value);
    const m = e.target.closest && e.target.closest("select[data-asgmatch]"); if (m && m.value) asgMatch(m.dataset.asgmatch, m.value);
  });
  // [web] 누른 버튼 옆 입력칸 값(객실 상세와 목록에 같은 id가 동시에 있을 수 있어서 버튼 기준으로 찾는다)
  // ---------- [web] 시간 입력(한 곳에서 관리) ----------
  //   2026-12-02 브라우저 시간 칸(오전/오후·숫자 칸을 하나씩 눌러야 함) 대신 "시"·"분" 두 칸.
  //   2026-12-05(대표 결정) 숫자로 바로 치는 칸을 앞에 둔다: "1430" → 14:30 · "930" → 09:30 · "14" → 14:00(24시간제, 휴대폰은 숫자 키패드).
  //     시·분 고르기도 그대로 둔다(둘 중 편한 쪽). "빠른 선택" 단추는 없앴다. 분은 쳐 넣은 그대로(30분 단위 제한 없음. 고르기 칸은 10분 단위).
  //     틀린 값(25:00 · 14:75)은 칸 옆에 바로 알리고, 그 칸을 쓰는 저장 단추를 막는다(아래 tpkGuard).
  //   원래 입력칸(id·값 "HH:MM")은 숨겨 둔 채 그대로 쓴다 → 저장 코드는 바뀌지 않는다. 다시 그려도(화면·창) 자동으로 바꾼다
  const tp2 = n => String(n).padStart(2, "0");
  function tpParse(raw) {
    const t = String(raw == null ? "" : raw).trim(); if (!t) return { v: "" };
    let h, m, x;
    if ((x = /^(\d{1,2})\s*[:.시]\s*(\d{1,2})?\s*분?$/.exec(t))) { h = +x[1]; m = x[2] == null ? 0 : +x[2]; }
    else if (/^\d{1,2}$/.test(t)) { h = +t; m = 0; }
    else if (/^\d{3}$/.test(t)) { h = +t[0]; m = +t.slice(1); }
    else if (/^\d{4}$/.test(t)) { h = +t.slice(0, 2); m = +t.slice(2); }
    else return { err: "숫자로 적어 주십시오. 예: 1430 → 14:30" };
    if (h > 23) return { err: h + "시는 없습니다. 0~23시로 적어 주십시오(24시간제)" };
    if (m > 59) return { err: m + "분은 없습니다. 분은 00~59입니다" };
    return { v: tp2(h) + ":" + tp2(m) };
  }
  // [web] 2026-12-05 여러 실 한꺼번에 입력 줄(.bulkbar)도: 시간을 치는 중에 화면이 다시 그려져도 친 숫자와 틀린 값 알림이 남는다
  const KEEP_SEL = "form[data-keep], .sedit, .bulkbar";
  const tpkW = i => { const w = i && i.nextElementSibling; return w && w.classList.contains("tpkw") ? w : null; };
  const tpkErr = (w, msg, show) => { const e = w.querySelector(".tpke"), t = w.querySelector(".tpkt"); w.classList.toggle("bad", !!msg); w.dataset.err = msg || ""; t.setAttribute("aria-invalid", msg ? "true" : "false"); e.textContent = msg && show ? msg : ""; e.hidden = !(msg && show); };
  // 숨긴 칸의 값 → 고르기 칸(시·분)과 숫자 칸. keepText = 치고 있는 글자는 건드리지 않는다
  function tpkSync(i, keepText) {
    const w = tpkW(i); if (!w) return;
    const v = /^(\d{1,2}):(\d{2})/.exec(i.value || ""), hs = w.querySelector(".tpkh"), ms = w.querySelector(".tpkm");
    hs.value = v ? tp2(v[1]) : "";
    if (v) { if (![...ms.options].some(o => o.value === v[2])) ms.insertAdjacentHTML("beforeend", `<option value="${v[2]}">${v[2]}분</option>`); ms.value = v[2]; }
    ms.disabled = !v;
    if (!keepText) { w.querySelector(".tpkt").value = v ? tp2(v[1]) + ":" + v[2] : ""; tpkErr(w, ""); }
  }
  function tpkEnhance() {
    document.querySelectorAll('input[type="time"]:not(.tpk)').forEach(i => {
      const lb = i.getAttribute("aria-label") || ((i.closest("label") || {}).textContent || "").trim() || "시각";
      i.classList.add("tpk"); i.type = "hidden";
      let ho = `<option value="">시</option>`; for (let h = 0; h < 24; h++) ho += `<option value="${tp2(h)}">${tp2(h)}시</option>`;
      let mo = ""; for (let m = 0; m < 60; m += 10) mo += `<option value="${tp2(m)}">${tp2(m)}분</option>`;
      const w = document.createElement("span"); w.className = "tpkw";
      w.innerHTML = `<input class="tpkt" type="text" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="예: 1430"${i.id ? ` id="${esc(i.id)}-t"` : ""} aria-label="${esc(lb)} — 숫자로 입력(예: 1430은 14시 30분)"><select class="tpkh" aria-label="${esc(lb)} 시 고르기">${ho}</select><select class="tpkm" aria-label="${esc(lb)} 분 고르기">${mo}</select><span class="tpke" role="alert" hidden></span>`;
      i.after(w); tpkSync(i);
      const tw = i.closest("label.tw"); if (tw) tw.classList.add("tpkl");   // 이름표가 좁게 꺾이지 않게(휴대폰에서는 이름표를 칸 위로)
    });
  }
  // 값이 바뀌었음을 알린다(저장 코드 · 다른 칸이 듣는다). "복귀 예정 시각"을 직접 넣으면 "복귀 모름"을 푼다
  const tpkFire = i => { i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true }));
    if (/^rt-/.test(i.id)) { const n = $("rn-" + i.id.slice(3)); if (n && i.value !== OPS.Svc.NORET_TO) n.checked = false; } };
  const tpkSet = (i, v) => { if (!i) return; i.value = v; tpkSync(i); i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); };
  // 숫자 칸에 친 글자를 읽는다. done = 다 쳤다(칸을 떠남 · Enter): 맞으면 "14:30"으로 고쳐 적고, 틀리면 칸 옆에 알린다
  function tpkType(t, done) {
    const w = t.parentNode, i = w.previousElementSibling; if (!i || !i.classList.contains("tpk")) return;
    const r = tpParse(t.value), old = i.value;
    if (r.err) { i.value = ""; tpkSync(i, true); tpkErr(w, r.err, done || t.value.replace(/\D/g, "").length >= 4); }
    else { i.value = r.v; tpkSync(i, !done); if (!done) tpkErr(w, ""); }
    if (i.value !== old) tpkFire(i);
  }
  document.addEventListener("input", e => { const t = e.target; if (t && t.classList && t.classList.contains("tpkt")) tpkType(t, false); });
  document.addEventListener("focusout", e => { const t = e.target; if (t && t.classList && t.classList.contains("tpkt")) tpkType(t, true); });
  document.addEventListener("keydown", e => { const t = e.target; if (e.key === "Enter" && t && t.classList && t.classList.contains("tpkt")) tpkType(t, true); });
  document.addEventListener("change", e => {
    const sel = e.target.closest && e.target.closest(".tpkw select"); if (!sel) return;
    const w = sel.parentNode, i = w.previousElementSibling; if (!i || !i.classList.contains("tpk")) return;
    const h = w.querySelector(".tpkh").value, m = w.querySelector(".tpkm").value || "00";
    i.value = h ? h + ":" + m : ""; tpkSync(i); tpkFire(i);
  });
  // 틀린 시각이 적힌 채로는 저장하지 않는다(그 칸을 쓰는 단추 · 폼만 막는다. 닫기 · 청소 X 같은 다른 단추는 그대로)
  const tpkBadIn = (scope, re) => (scope ? [...scope.querySelectorAll(".tpkw.bad")] : []).find(w => !re || re.test((w.previousElementSibling || {}).id || "")) || null;
  function tpkBlock(w, e) {
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    tpkErr(w, w.dataset.err, true); const t = w.querySelector(".tpkt"); try { t.focus(); t.select(); } catch (e2) {}
    flash("시각을 다시 확인해 주십시오 — " + w.dataset.err);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button[data-svc], button[data-bulk]"); if (!b) return;
    const act = b.dataset.svc || "", lt = b.closest(".lt");
    const w = lt ? tpkBadIn(lt) : b.dataset.bulk === "req" ? tpkBadIn(b.closest(".bulkbar")) : act === "req" ? tpkBadIn(b.closest(".sedit"), /^r[ft]-/) : act === "late" ? tpkBadIn(b.closest(".sedit, .acts"), /^lt-/) : act === "prio" ? tpkBadIn(b.closest(".sedit, .acts"), /^pt-/) : null;
    if (w) tpkBlock(w, e);
  }, true);
  document.addEventListener("submit", e => { const w = e.target && e.target.querySelector && e.target.querySelector(".tpkw.bad"); if (w) tpkBlock(w, e); }, true);
  // [web] 2026-12-04(2단계 ③) "복귀 모름": 복귀 예정 시각을 20:00으로 채운다 · 요청 종류의 "정비"와 "전체 정비"는 하나만
  document.addEventListener("change", e => {
    const n = e.target.closest && e.target.closest("input[data-noret]");
    if (n) { if (n.checked) tpkSet($("rt-" + n.dataset.noret), OPS.Svc.NORET_TO); return; }
    const k = e.target.closest && e.target.closest('.reqk input[type=checkbox][name^="rk-"]');
    if (k && k.checked && (k.value === "정비" || k.value === "전체 정비")) document.querySelectorAll(`input[name="${CSS.escape(k.name)}"]`).forEach(o => { if (o !== k && (o.value === "정비" || o.value === "전체 정비")) o.checked = false; });
  });
  try { new MutationObserver(() => { if (document.querySelector('input[type="time"]:not(.tpk)')) tpkEnhance(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  // [web] 2026-12-04 ERR-027: 같은 묶음에 시간 칸이 둘(레이트 · 입실)이면 첫 칸을 읽어 우선 준비가 레이트 시각으로 저장됐다 → 단추의 자기 칸(id)을 먼저 읽는다
  const nearInput = (el, fallbackId) => { const w = el && el.closest && el.closest(".lt, .sedit, .acts"); const i = w && ((fallbackId && w.querySelector('[id="' + fallbackId + '"]')) || w.querySelector("input.tpk, input[type=time]")); return i ? i.value : ($(fallbackId) || {}).value || ""; };
  // [web] 오늘 화면에서만 기록하는 동작 / 객실의 끝나지 않은 시설 업무
  // [web] 2026-12-03 프론트(·관리자)만 하는 청소·재실 동작. 서버 규칙 0021이 같은 칸(vip·kindSet·reply·sent·late·ext·prio·pwGiven·foAck·foCoAck)을 막는다
  const FO_ONLY_ACTS = new Set(["send", "unsend", "time", "req", "refuse", "none", "clear", "pw", "late", "ext", "unext", "prio", "unprio", "kindfull", "kindlite", "kindauto", "vipset", "vipclr", "foack", "foco"]);
  const TODAY_ONLY = new Set(["send", "unsend", "vipok", "vipun", "co", "unco", "hkco", "hkcostart", "start", "cleaned", "done", "undone", "ack", "foack", "foco", "stillin"]);   // 재실 요청(내일 것 미리 받기)·레이트·우선·연장은 허용
  // [web] 2026-12-04 ERR-026: 비번 변경 업무는 시설로 가지만 "하자"가 아니다 → 하자 판단(수리 중 · 입실 가능 사유 · 손볼 곳)에서 뺀다
  const openFm = id => st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM" && t.kind !== "pwchange" && (t.roomId === id || OPS.Rooms.resolve(t, boardM()) === id));
  // ---------- [web] 2026-12-08 시설 조치 상태(대표 지시 "오늘 조치가능한지 조치했는지 조치 불가한지" · 설계 docs/현장직원-단순화면-설계.md 5-5) ----------
  //   시설 업무마다 조치 상태 하나: 시설 확인 전 · 오늘 조치 가능 · 조치 불가 · 조치함. 계산은 fmPlan 한 곳, 표시 세 곳(업무 줄 · 객실 꼬리표 · 입실 예정 객실 하자)이 모두 이 값을 쓴다.
  //   업무 상태(접수 · 진행 중 · 보류 …)와 자료는 그대로다 — 시설 업무를 보여 줄 때 이름만 조치 상태로 읽어 준다. 조치 불가 = 지금의 보류(이유 · 예정일은 이력에서, Core.holdOf).
  const FM_PLAN = { none: ["", "시설 확인 전"], today: ["✓", "오늘 조치 가능"], no: ["⛔", "조치 불가"], done: ["✔", "조치함"] };
  const FM_PLAN_BAD = { no: 0, none: 1, today: 2, done: 3 };   // 한 방에 여럿이면 가장 나쁜 것을 쓴다
  //   [오늘 가능]으로 고른 「오늘 조치 가능」은 누른 그날만이다(대표 결정 78 · 80 = 가). 날이 바뀌었는데 시작하지 않았으면 「시설 확인 전」으로 돌아가고 "넘김"을 붙인다(carry).
  //   [▶ 시작]으로 진행 중인 일은 날이 바뀌어도 「오늘 조치 가능」 그대로 두고 "어제 시작"만 붙인다(since) — 손대고 있는 일이 '안 함'처럼 보이지 않게. 이력은 어느 쪽도 지우지 않는다.
  //   누른 기록은 업무 이력에서 읽는다(planInfoMap). 이력을 받지 못하면(st.eventsErr) 업무 상태만으로 읽는다 — 진행 중 = 오늘 조치 가능.
  function fmPlan(t) {
    if (!t || t.toDept !== "FM" || t.status === "취소") return null;
    const s = t.status;
    if (s === "완료 대기" || s === "완료") return { k: "done" };
    if (s === "보류") return { k: "no" };
    const p = st.eventsErr ? null : planInfoMap().get(t.id) || null, today = OPS.ymd(Date.now());
    // 진행 중 = 시설이 손대고 있는 일 → 날이 바뀌어도 「오늘 조치 가능」 그대로. 시작한 날이 오늘이 아니면 "어제 시작"을 붙여 오래 끄는 일임을 밝힌다(since).
    if (s === "진행 중") { const at = (p && p.at) || t.startedAt || 0; return { k: "today", p, since: at && OPS.ymd(at) !== today ? at : 0 }; }
    // 접수 · 배정: [오늘 가능]을 누른 그날만. 다음 날은 「시설 확인 전」 + "넘김"(carry)
    if (!p || !p.pick) return { k: "none" };
    return OPS.ymd(p.at) === today ? { k: "today", p } : { k: "none", carry: p.at, p };
  }
  const fmDayTxt = at => OPS.ymd(at) === OPS.ymd(Date.now() - 864e5) ? "어제" : OPS.ymd(at).slice(5).replace("-", "/");
  const fmSinceTxt = at => fmDayTxt(at) + " 시작";
  // 넘김 글: "어제 '오늘 조치 가능' → 넘김" (이틀 넘게 지났으면 날짜)
  const fmCarryTxt = at => fmDayTxt(at) + " '오늘 조치 가능' → 넘김";
  // 글로(꼬리표 · 목록): "조치 불가 · 부품 대기 · 예정 12/10" · 짧게(short)는 이유를 빼고 "오늘 가능"
  function fmPlanTxt(t, short) {
    const p = fmPlan(t); if (!p) return "";
    let s = short && p.k === "today" ? "오늘 가능" : FM_PLAN[p.k][1];
    if (p.k === "no") { const h = Core.holdOf(t), v = h && h.hold ? FM_HOLD.find(x => x[0] === h.hold) : null;
      if (v && !short) s += " · " + v[2];
      if (h && holdEtaNeeded(h.hold)) s += h.eta ? " · 예정 " + etaTxt(h.eta) : " · 예정일 모름"; }
    return s;
  }
  // 업무 줄의 상태 이름 자리(시설 업무만). 이유 · 예정일은 뒤에 holdMeta가 붙인다
  // 「보류」를 화면에 쓸 때의 이름(대표 결정 79 — 한 화면에 같은 뜻 이름 하나): 시설 업무는 「조치 불가」.
  //   목록이 시설 업무뿐이면(시설 부서 화면) 「조치 불가」, 여러 부서가 섞이면(관리 화면) 둘 다 적고, 그 밖의 부서 화면은 「보류」 그대로. 저장되는 상태 이름은 바꾸지 않는다.
  const holdName = mixed => st.role === "FM" ? "조치 불가" : mixed ? "보류 · 조치 불가" : "보류";
  const fmWord = (t, label) => t && t.toDept === "FM" && label === "보류" ? "조치 불가" : label;
  const fmPlanSt = t => { const p = fmPlan(t); if (!p) return ""; const v = FM_PLAN[p.k]; return `<span class="st fmpl fmpl-${p.k}" data-plan="${p.k}" title="업무 상태: ${esc(t.status)}">${v[0] ? v[0] + " " : ""}${v[1]}</span>${p.carry ? ` · <span class="fmcarry">${esc(fmCarryTxt(p.carry))}</span>` : p.since ? ` · <span class="fmcarry">${esc(fmSinceTxt(p.since))}</span>` : ""}`; };
  const fmWorst = L => L.slice().sort((a, b) => FM_PLAN_BAD[fmPlan(a).k] - FM_PLAN_BAD[fmPlan(b).k] || a.createdAt - b.createdAt)[0] || null;
  const fmRoomBad = id => { const w = fmWorst(openFm(id)); return w ? FM_PLAN_BAD[fmPlan(w).k] : 9; };
  // 시설이 모두 끝냈다고 보고한 방(완료 대기만 남음)은 "수리 중"을 붙이지 않고 「조치함」만 — 고친 방을 "수리 중"으로 부르면 못 파는 방으로 읽힌다(2026-12-08 Ops 판단)
  const fmChip = id => { const L = openFm(id), n = L.length; if (!n) return ""; const w = fmWorst(L);
    if (fmPlan(w).k === "done") return `<span class="chip k fmc fmc-done" data-plan="done" title="시설이 끝냈다고 보고함 — 요청한 부서의 완료 확인 전">${FM_PLAN.done[1]}${n > 1 ? " " + n : ""}</span>`;
    return `<span class="chip warn fmc fmc-${fmPlan(w).k}" data-plan="${fmPlan(w).k}" title="끝나지 않은 시설 업무">수리 중${n > 1 ? " " + n : ""} · ${esc(fmPlanTxt(w, true))}</span>`; };
  // ---------- [web] 청소 단계: 현황판·배치도 띠(색만으로 구분하지 않게 기호와 글자를 함께) ----------
  const CS = { pre: ["○", "퇴실 전"], wait: ["●", "청소 대기"], ing: ["◐", "청소 중"], chk: ["◎", "인스펙 대기"], ok: ["✓", "입실 가능"], sok: ["✓", "청소 완료"], x: ["✕", "청소 X"] };   // [web] 2026-12-04 ERR-067 sok = 재실 청소 완료(입실 가능과 다른 색)
  function cleanStage(x) {
    if (!x) return null;
    const s = x.s || {};
    if (x.type === "out") {
      if (s.ext) return { k: "x", t: "연장" };
      if (s.done && OPS.Svc.vipWait(s)) return { k: "chk", t: "VIP 인스펙 대기" };
      if (s.done) return { k: "ok", t: "입실 가능" };
      if (s.cleaned) return { k: "chk", t: "인스펙 대기" };
      if (s.start) return { k: "ing", t: "청소 중" };
      if (s.co) return { k: "wait", t: "청소 대기" };
      if (OPS.Svc.foNeeds(x)) return { k: "pre", t: "손님 아직 있음" };
      return { k: "pre", t: s.late ? "레이트 " + s.late.time : "퇴실 전" };
    }
    if (s.done) return { k: "sok", t: "청소 완료" };   // [web] ERR-067 재실: 입실 가능(초록)이 아니라 청소 완료(파랑)
    if (OPS.Svc.stayWork(s)) return { k: "wait", t: s.reply.type === "time" ? "청소 대기" : "요청만" };
    if (OPS.Svc.forceDue(x)) return { k: "wait", t: x.day + "일 점검" };   // [web] 장기 투숙 점검(요청 없어도 전체 청소)
    if (!s.reply) return { k: "pre", t: "요청 전" };   // [web] 아직 손님 요청을 안 받은 재실(청소 안 함과 구분)
    return { k: "x", t: "청소 X" };
  }
  // [web] 2026-11-29 방 하나의 신호등 단계 — 현황판 칸·운영 상황판 칸·청소·재실이 모두 이것 하나로 색을 정한다
  //   pre 회색(퇴실 전·요청 전) · wait 빨강(청소 대기) · ing 노랑 깜빡임(청소 중) · chk 주황(인스펙 대기) · ok 형광 초록(입실 가능) · sok 파랑(재실 청소 완료) · x 빗금(청소 X·연장) · free 공실 · ns 판매 제한
  // [web] 2026-11-30(3단계-3) 숙박 종류는 색 없이 기호로: ⇄ 퇴실→입실(당일 재판매) · ↓ 입실 · ↑ 퇴실 · 재실·공실 없음
  const STAY_MK = { "퇴실·입실": ["⇄", "퇴실→입실(당일 재판매)"], "입실": ["↓", "입실"], "퇴실": ["↑", "퇴실"] };
  const stayMk = s => (s && STAY_MK[s.stay]) || null;
  // [web] 2026-11-30(3단계-6) 11시가 지났는데 퇴실 완료가 안 된 퇴실 객실(레이트 시각 전이면 제외)
  //   2026-12-02 칸의 빨간 테두리는 없앰(빨강 = 청소 대기 신호등과 겹쳐 헷갈림). 프론트 위쪽 "퇴실 시간 지남 N"과 칸 설명 글로만 알린다
  const coLate = (x, date) => { if (!x || x.type !== "out" || date !== OPS.ymd(Date.now())) return false; const s = x.s || {}; if (s.co || s.ext || s.done) return false;
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); if (m < 11 * 60) return false; return !(s.late && s.late.time && m < OPS.Svc.windowStart(s.late.time)); };
  const stgOf = (id, x, s) => (nsOf(id) && !softNs(id)) || oooOf(id) ? "ns" : x ? ((cleanStage(x) || {}).k || "free") : s && s.stay === "입실" ? (vipDoc(id) && !((st.svc[id] || {}).vipOk) ? "chk" : "ok") : "free";

  // ---------- [web] 우클릭·길게 누르기로 청소 단계 바꾸기(키핑만) + 되돌리기 ----------
  // 청소 단계를 바꿀 수 있는 사람: 키핑과 관리자(관리자 화면·지배인)
  function canStage() { return st.role === "HK" || OPS.isMgr(st.role); }
  // 관리자는 청소·재실(프론트 화면 모양)에서 줄마다 "청소 단계" 버튼으로 같은 메뉴를 연다
  function stageMenuBtn(x, ro) { return !ro && st.role !== "HK" && canStage() ? `<button type="button" class="btn sm" data-stagemenu="${esc(x.id)}" aria-haspopup="menu">청소 단계 ▾</button>` : ""; }
  // ---------- [web] 청소·재실 단락: 제목을 누르면 펼치고 접는다(기기마다 기억). 새로 온 줄이 있으면 펼쳐 두고 "이 단락 모두 확인" ----------
  function secBlock(key, title, arr, fn, o) {
    o = o || {};
    if (!arr.length) return "";
    const un = o.unread ? arr.filter(o.unread) : [];
    const saved = mem.get("sec:" + key, "");
    const open = un.length || (st.svcEdit && arr.some(x => x.id === st.svcEdit)) || (st.fmEdit && arr.some(x => x.id === st.fmEdit)) ? true : saved ? saved === "1" : o.open !== false;   // [web] 입력 중인 줄이 있으면 늘 펼친다
    return `<details class="secd" data-sec="${esc(key)}" ${open ? "open" : ""}><summary class="sech"><span class="sect">${esc(title)}</span><span class="c">${arr.length}</span>${un.length ? `<span class="unread">새 ${un.length}</span>` : ""}${o.note ? `<small>${esc(o.note)}</small>` : ""}</summary>`
      + (un.length && o.ackAct ? `<div class="secacts"><button type="button" class="btn sm main" data-secack="${esc(o.ackAct)}" data-ids="${esc(un.map(x => x.id).join(","))}">이 단락 모두 확인 (${un.length})</button></div>` : "")
      + `<div class="slist">${arr.map(fn).join("")}</div></details>`;
  }
  document.addEventListener("click", e => {
    const s = e.target.closest("details.secd > summary");
    if (s) { const d = s.parentNode; mem.set("sec:" + d.dataset.sec, d.open ? "0" : "1"); return; }   // 누른 뒤 상태(펼침↔접힘)를 기억
    const b = e.target.closest("[data-secack]");
    if (b) {
      b.disabled = true;
      const ids = String(b.dataset.ids || "").split(",").filter(Boolean), act = b.dataset.secack;
      (async () => { for (const id of ids) {
        const x = svcRows().find(y => y.id === id); if (!x) continue;
        if (act === "fo") { if (OPS.Svc.foCoNeedsAck(x)) await svcAct("foco", id); if (OPS.Svc.foNeedsAck(x)) await svcAct("foack", id); }
        else if (OPS.Svc.hkNeedsAck(x)) await svcAct(act, id);
      } })();
      return;
    }
    const m = e.target.closest("[data-stagemenu]");
    if (m) { const rc = m.getBoundingClientRect(); openCm(m.dataset.stagemenu, rc.left, rc.bottom + 4); e.stopPropagation(); }
  });
  // 프론트가 읽어야 할 청소 소식: 입실 가능 + 키핑이 직접 확인한 퇴실
  function foSvcNeed(x) { return OPS.Svc.foNeedsAck(x) || OPS.Svc.foCoNeedsAck(x); }
  const STAGE_ACTS = { hkcostart: "퇴실 확인·청소 시작으로 바꿨습니다. 프론트에 알림이 갑니다", hkco: "퇴실 확인으로 바꿨습니다. 프론트에 알림이 갑니다", start: "청소 시작으로 바꿨습니다", cleaned: "인스펙 대기로 바꿨습니다", done: "입실 가능으로 바꿨습니다. 프론트에 바로 알림이 갑니다", undone: "완료를 취소했습니다" };
  function stageMenu(x) {
    const s = x.s || {}, it = [];
    if (x.type === "out") {
      if (s.ext) return { it, note: "연장 객실은 오늘 청소하지 않습니다." };
      if (!s.co) return { it: [["hkcostart", "◐", "퇴실 확인 + 청소 시작"], ["hkco", "●", "퇴실 확인(청소는 나중에)"]], note: "프론트 퇴실 완료 전입니다. 손님이 나간 것을 확인했을 때만 누르십시오. 프론트에 알림이 갑니다." };
      if (s.done) it.push(["undone", "↺", "완료 취소"]);
      else {
        if (!s.start && !s.cleaned) it.push(["start", "◐", "청소 시작"]);
        if (!s.cleaned) it.push(["cleaned", "◎", "청소 끝(인스펙 대기)"]);
        it.push(["done", "✓", "입실 가능"]);
      }
    } else {
      if (s.done) it.push(["undone", "↺", "완료 취소"]);
      else if (OPS.Svc.hkTodo(x)) it.push(["done", "✓", "청소 완료"]);
      else return { it, note: "프론트 청소 요청이 없는 객실입니다." };
    }
    return { it };
  }
  let cmEl = null, lpT = 0, lpXY = null, lpFired = false;
  const closeCm = () => { if (cmEl) { cmEl.remove(); cmEl = null; } };
  function openCm(id, px, py) {
    closeCm();
    const M = boardM(), r = M && M.rooms[id]; if (!r) return;
    const x = svcRows().find(y => y.id === id), cs = cleanStage(x);
    const m = x ? stageMenu(x) : { it: [], note: "오늘 청소 대상 객실이 아닙니다." };
    cmEl = document.createElement("div"); cmEl.className = "cmenu"; cmEl.setAttribute("role", "menu"); cmEl.dataset.id = id;
    cmEl.innerHTML = `<p class="cmh">${esc(rLabel(r))}호${cs ? ` · 지금 <span class="lgc cs-${cs.k}"><b>${CS[cs.k][0]}</b>${esc(cs.t)}</span>` : ""}</p>`
      + m.it.map(([a, i, t]) => `<button type="button" role="menuitem" data-cm="${a}"><b aria-hidden="true">${i}</b>${esc(t)}</button>`).join("")
      + (m.note ? `<p class="cmn">${esc(m.note)}</p>` : "") + `<button type="button" role="menuitem" data-cm="close" class="cmx">닫기</button>`;
    document.body.appendChild(cmEl);
    const w = cmEl.offsetWidth, h = cmEl.offsetHeight;
    cmEl.style.left = Math.max(8, Math.min(px, innerWidth - w - 8)) + "px";
    cmEl.style.top = Math.max(8, Math.min(py, innerHeight - h - 8)) + "px";
    const f = cmEl.querySelector("[data-cm]"); if (f) f.focus({ preventScroll: true });
  }
  const cmTarget = el => {
    if (!canStage() || boardM() === DEMO || !el || !el.closest) return null;
    const t = el.closest("#view .rt[data-room], #view g.pr[data-room], #view .sk[data-room], #view .srow"); if (!t) return null;
    if (t.dataset && t.dataset.room) return t.dataset.room;
    const b = t.querySelector("[data-id]"); return b ? b.dataset.id : null;
  };
  document.addEventListener("contextmenu", e => {
    const id = cmTarget(e.target); if (!id) return;
    e.preventDefault(); clearTimeout(lpT);
    if (cmEl && cmEl.dataset.id === id) return;
    let px = e.clientX, py = e.clientY;
    if (!px && !py) { const rc = e.target.closest("[data-room], .srow").getBoundingClientRect(); px = rc.left + 20; py = rc.top + 20; }   // 키보드(메뉴 키·Shift+F10)
    if (lpXY) lpFired = true;
    openCm(id, px, py);
  });
  // 아이폰은 길게 눌러도 contextmenu가 오지 않아 직접 잰다
  document.addEventListener("touchstart", e => {
    const id = cmTarget(e.target); lpFired = false; clearTimeout(lpT); lpXY = null;
    if (!id || e.touches.length !== 1) return;
    lpXY = [e.touches[0].clientX, e.touches[0].clientY];
    lpT = setTimeout(() => { lpFired = true; if (!cmEl) { openCm(id, lpXY[0], lpXY[1]); try { navigator.vibrate && navigator.vibrate(15); } catch (err) {} } }, 550);
  }, { passive: true });
  document.addEventListener("touchmove", e => { if (lpXY && Math.hypot(e.touches[0].clientX - lpXY[0], e.touches[0].clientY - lpXY[1]) > 10) { clearTimeout(lpT); lpXY = null; } }, { passive: true });
  document.addEventListener("touchend", e => { clearTimeout(lpT); lpXY = null; if (lpFired && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener("click", e => {
    if (lpFired) { lpFired = false; if (!e.target.closest(".cmenu")) { e.preventDefault(); e.stopPropagation(); return; } }
    const b = e.target.closest(".cmenu [data-cm]");
    if (b) { e.preventDefault(); e.stopPropagation(); const id = cmEl.dataset.id, a = b.dataset.cm; closeCm(); if (a !== "close") stageAct(a, id); return; }
    if (cmEl && !e.target.closest(".cmenu")) { closeCm(); e.preventDefault(); e.stopPropagation(); return; }
    if (e.target.closest("#undoBtn")) { e.preventDefault(); e.stopPropagation(); undoStage(); }
  }, true);
  document.addEventListener("keydown", e => {
    if (!cmEl) return;
    if (e.key === "Escape") { closeCm(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { const bs = [...cmEl.querySelectorAll("[data-cm]")], i = bs.indexOf(document.activeElement); const n = bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length]; if (n) { n.focus(); e.preventDefault(); } }
  });
  addEventListener("scroll", () => closeCm(), true);
  addEventListener("resize", () => closeCm());
  { let ph = null; addEventListener("resize", () => { const p = fpPhone(); if (ph !== null && p !== ph && st.tab === "board" && st.bMode === "fp") render(); ph = p; }); }   // 배치도: PC ↔ 휴대폰 폭이 바뀌면 다시 그림

  let undoT = 0;
  async function stageAct(act, id) {
    if (!canStage()) { flash("청소 단계는 키핑과 관리자만 바꿀 수 있습니다."); return; }
    const before = st.svc[id] || null;
    await svcAct(act, id);
    const after = st.svc[id];
    if (!after || after === before) return;   // 저장 실패는 svcAct가 알린다
    st.undo = { id, before, after, act, date: st.rdate };
    let n = 6;
    let el = $("undoBar");
    if (!el) { el = document.createElement("div"); el.id = "undoBar"; el.className = "undobar"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    const r = boardM().rooms[id];
    const row = svcRows().find(y => y.id === id);   // [web] 2026-12-04 ERR-067 재실은 "청소 완료"만(입실 가능 · 프론트 알림 문구 없음)
    const msg = act === "done" && row && row.type === "stay" ? "청소 완료로 바꿨습니다" : act === "done" && OPS.Svc.vipWait(after) ? "인스펙 완료 — VIP 객실이라 부서장·관리자 VIP 인스펙 후 입실 가능이 됩니다" : STAGE_ACTS[act];   // [web] VIP는 아직 입실 가능 아님
    const paint = () => { el.innerHTML = `<span><b>${esc(rLabel(r))}호</b> ${esc(msg)}</span><button type="button" id="undoBtn">되돌리기 ${n}</button>`; };
    paint(); el.hidden = false; clearInterval(undoT);
    undoT = setInterval(() => { n--; if (n <= 0) { clearInterval(undoT); el.hidden = true; st.undo = null; } else paint(); }, 1000);
  }
  // [web] 2026-12-02 되돌리기(ERR-007): 그 동작이 바꾼 칸만 이전 값으로, 그사이 다른 사람이 그 칸을 안 바꿨을 때만 저장한다.
  //       예전에는 객실 기록 전체를 동작 전 사본으로 덮어써서, 6초 사이 다른 기기의 변경(퇴실 완료·VIP 등)이 사라졌고,
  //       날짜를 바꾼 뒤 누르면 다른 날짜 칸에 썼다. 날짜는 동작한 때의 날짜로 고정한다
  async function undoStage() {
    const u = st.undo; if (!u) return;
    st.undo = null; clearInterval(undoT); if ($("undoBar")) $("undoBar").hidden = true;
    const a = actor(), now = Date.now(), date = u.date || st.rdate, sid = OPS.Svc.sid(date, u.id);
    const META = new Set(["id", "log", "updatedAt", "date", "roomId", "propertyId"]), J = v => JSON.stringify(v == null ? null : v);
    const b0 = u.before || {}, a0 = u.after || {};
    const keys = Array.from(new Set(Object.keys(b0).concat(Object.keys(a0)))).filter(k => !META.has(k) && J(b0[k]) !== J(a0[k]));
    if (!keys.length) return;
    const patch = {}, expect = {};
    keys.forEach(k => { patch[k] = b0[k] == null ? null : b0[k]; expect[k] = a0[k] == null ? null : a0[k]; });
    const entry = { at: now, by: a.name || "", uid: a.uid || "", role: a.role, act: "되돌리기(" + (a0.log && a0.log[0] ? a0.log[0].act : u.act) + ")" };
    Object.assign(patch, { date, roomId: u.id, propertyId: OPS.CTX.propertyId, updatedAt: now, log: [entry] });
    try {
      if (Store.mergeIf) {
        if (!(await Store.mergeIf(COL.roomSvc, sid, patch, expect))) { flash("다른 사람이 먼저 이 객실을 바꿔서 되돌리지 않았습니다. 바뀐 화면을 확인해 주십시오."); render(); return; }
      } else if (Store.merge) await Store.merge(COL.roomSvc, sid, patch);
      else {   // 바꾼 칸만 저장하는 기능이 없는 예전 저장소: 예전 방식(통째로)
        const doc = Object.assign({}, a0, patch); delete doc.id; doc.log = [entry].concat(a0.log || []).slice(0, 20);
        await Store.set(COL.roomSvc, sid, doc);
      }
      flash("되돌렸습니다."); render();
    } catch (e) { flash(e.message || String(e)); }
  }

  // ---------- [web] 판매 / 비판매 객실 ----------
  // 객실 목록은 예약표에 줄이 있는 호수를 모두 담는다(창고·판매불가·직원 기숙사도 들어온다).
  // 비판매 = 예약표 타입이 창고·판매불가이거나, 룸 믹스에서 기숙사·타 운영사로 된 객실. 지우지 않고 따로 보여 주며 숫자에서 뺀다.
  const NS_TYPE = /창고|판매\s*불가/;
  function computeNS() {
    const out = new Map(), soft = new Set(), M = st.master; st.ns = out; st.nsSoft = soft;
    if (!M || !M.rooms) return;
    const at = {}; (st.mix && st.mix.buildings || []).forEach(mb => { const m = at[mb.name] = new Map(); mb.floors.forEach(f => f.rooms.forEach(x => m.set(x.no, { x, mb }))); });
    Object.entries(M.rooms).forEach(([id, r]) => {
      const t = String(r.type || "");
      if (NS_TYPE.test(t)) { out.set(id, /창고/.test(t) ? "창고" : "판매불가"); return; }
      const hit = at[r.building] && at[r.building].get(r.no);
      if (hit && hit.x.own === "other") { out.set(id, opName(hit.mb, hit.x.code)); return; }
      if (r.hid) { out.set(id, "비판매"); soft.add(id); }   // [web] 2026-12-04 예약표에서 숨긴 행(본사 사용 등): 판매 객실은 아니지만 투숙 · 청소는 일반 객실처럼 다룬다
    });
  }
  const nsOf = id => (st.ns && st.ns.get(id)) || "";
  const softNs = id => !!(st.nsSoft && st.nsSoft.has(id));   // 숨긴 행이라서 비판매인 호수(칸은 일반 객실처럼 그린다)
  const saleCount = (M, b) => Object.keys(M.rooms).filter(id => M.rooms[id].b === b && !nsOf(id) && !exclOf(id)).length;
  // ---------- [web] 룸 믹스: 건물 전체 객실 중 누가 운영하는지(설정에서 올린 엑셀) ----------
  const mixOf = name => (st.mix && st.mix.buildings || []).find(x => x.name === name) || null;
  const opName = (mb, code) => (mb.ops[code] && mb.ops[code].name) || code || "?";
  // 범례: 우리 객실 수, 운영사별 수, 객실 목록과 엑셀이 다른 객실
  function mixLegend(mb, rooms, b) {
    const M = boardM() === DEMO ? st.master : Object.assign({}, st.master, { rooms: Object.fromEntries(Object.entries(st.master.rooms).filter(([id]) => !exclOf(id))) }), ours = rooms.filter(x => M.rooms[OPS.Rooms.roomId(b, x.no)]);
    const cnt = {}; rooms.forEach(x => { if (M.rooms[OPS.Rooms.roomId(b, x.no)]) return; const k = exclOf(OPS.Rooms.roomId(b, x.no)) ? "운영 제외" : x.own === "ours" ? "목록 없음" : opName(mb, x.code); cnt[k] = (cnt[k] || 0) + 1; });
    const warn = ours.filter(x => x.own !== "ours");
    const acc = rooms.filter(x => x.acc);
    return `<div class="mixl"><span class="mk ours">우리 객실 <b>${ours.length}</b></span>${Object.entries(cnt).sort((a, c) => c[1] - a[1]).map(([k, n]) => `<span class="mk other">${esc(k)} <b>${n}</b></span>`).join("")}${acc.length ? `<span class="mk">♿ 장애인 객실 ${acc.map(x => esc(x.no)).join("·")}</span>` : ""}</div>
      ${warn.length ? `<p class="mixw">! 객실 목록(예약표)에는 있는데 룸 믹스에서는 우리 객실이 아닌 곳: ${warn.map(x => `${esc(x.no)}(${esc(opName(mb, x.code))})`).join(", ")}. 어느 쪽이 맞는지 확인해 주십시오.</p>` : ""}`;
  }
  // 건물 배치도: 층(위→아래) × 라인 표. 우리 객실은 오늘 상태, 타 운영사는 흐리게
  function stackView(M, by, needIds, hotIds, q) {
    if (!st.mix) return `<section class="card later-box"><h2>건물 배치도</h2><p class="sub">건물 전체(타 운영사 포함) 그림은 룸 믹스가 있어야 그립니다. 관리자 설정의 "룸 믹스"에서 Room_Mix 엑셀을 올려 주십시오.</p></section>`;
    const withMix = M.buildings.filter(x => mixOf(x.name));
    if (!st.pb || !withMix.some(x => x.id === st.pb)) st.pb = (withMix[0] || M.buildings[0] || {}).id;
    const b = st.pb, bn = (M.buildings.find(x => x.id === b) || {}).name || "", mb = mixOf(bn);
    const chips = bPick(() => `<div class="chips">${M.buildings.map(x => `<button type="button" data-pb="${esc(x.id)}" aria-pressed="${x.id === b}">${esc(x.name)}</button>`).join("")}</div>`);
    if (!mb) return `<section class="card">${chips}<p class="sub">${esc(bn)}은(는) 룸 믹스에 없습니다. 엑셀 시트 이름이 "${esc(bn)}"인지 확인해 주십시오.</p></section>`;
    const svcBy = new Map(); svcRows().forEach(x => svcBy.set(x.id, x));
    const L = mb.lines;
    const span = key => { const out = []; L.forEach(l => { const v = l[key] || ""; const last = out[out.length - 1]; if (last && last.v === v) last.n++; else out.push({ v, n: 1 }); }); return out; };
    const head = (key, cls) => `<tr class="${cls}"><th></th>${span(key).map(g => `<th colspan="${g.n}">${esc(g.v)}</th>`).join("")}</tr>`;
    const hasWing = L.some(l => l.wing);
    const cell = x => {
      if (!x) return `<td class="sk none"></td>`;
      const id = OPS.Rooms.roomId(b, x.no);
      if (!M.rooms[id] && hidIdle(id)) return `<td class="sk other" title="${esc(x.no)}호 · ${exclOf(id) ? "운영 제외 객실(설정에서 등록)" : "판매하지 않는 객실(예약표에서 숨긴 행 · 투숙 없음)"}"><b>${esc(x.no)}</b><small>-</small></td>`;   // [web] 2026-12-04
      if (!M.rooms[id]) return `<td class="sk other ${x.own === "ours" ? "lost" : ""}" title="${esc(x.no)}호 · ${esc(x.own === "ours" ? "우리 타입인데 객실 목록에 없음" : opName(mb, x.code))}${x.acc ? " · 장애인 객실" : ""}"><b>${esc(x.no)}</b><small>${esc(x.own === "ours" ? "?" : x.code)}</small></td>`;
      const s = roomState(id, st.rdate), ts = by.get(id) || [], sv = svcBy.get(id), bs = boardSt(id, s, sv);   // 2026-12-10 객실 판 ①: 청소 단계 기호 · 색 없이 손님 상태만
      const cls = ["sk", "ours", bs ? "bs-" + bs.k : "", nightVac(id, s) && bs && bs.k !== "in" ? "bs-vac" : "", bs && bs.ready != null ? (bs.ready ? "bsr" : "bsn bs-fix") : "", ts.length ? "has" : "", needIds.has(id) ? "need" : "", hotIds.has(id) ? "hot" : "", q && x.no.startsWith(q) ? "hit" : "", x.own !== "ours" ? "mixwarn" : ""].join(" ");
      return `<td class="${cls}" data-room="${esc(id)}" tabindex="0" title="${esc(x.no)}호 · ${esc(x.code)}${bs ? " · " + esc(bs.w) + (bs.tag ? " · " + esc(bs.tag) : "") + (bs.ready == null ? "" : bs.ready ? " · 입실 가능" : " · 정비 필요(청소 · 인스펙 전)") + (/ bs-vac /.test(" " + cls + " ") ? " · " + esc(nightLbl()) : "") : ""}${ts.length ? " · 열린 업무 " + ts.length : ""}"><b>${esc(x.no)}</b><small>${bs ? esc(bsTiny(bs)) : esc(x.code)}</small>${ts.length ? `<i class="skb">${ts.length}</i>` : ""}${x.acc ? `<i class="ska">♿</i>` : ""}</td>`;
    };
    const rows = mb.floors.map(f => { const at = new Map(f.rooms.map(x => [x.line, x])); return `<tr><th>${esc(f.f)}F</th>${L.map(l => cell(at.get(l.n))).join("")}</tr>`; }).join("");
    const fac = (mb.facilities || []).map(x => `<tr class="fac"><th>${esc(x.f)}</th><td colspan="${L.length}">${esc(x.text)}</td></tr>`).join("");
    const all = mb.floors.flatMap(f => f.rooms);
    return `<section class="card">${chips}
      <div class="skwrap"><table class="stack">
        <thead>${hasWing ? head("wing", "wg") : ""}${head("dir", "dr")}<tr class="ln"><th></th>${L.map(l => `<th>${l.n}<small>${esc(l.type)}</small></th>`).join("")}</tr>
          <tr class="ar"><th>㎡</th>${L.map(l => `<th>${l.area != null ? esc(String(l.area)) : ""}</th>`).join("")}</tr></thead>
        <tbody>${rows}${fac}</tbody></table></div>
      ${mixLegend(mb, all, b)}
      <p class="sub" style="margin-top:6px">진한 칸 = 우리 객실(오늘 숙박·청소 단계, 누르면 상세). 흐린 칸 = 타 운영사(약자: ${Object.entries(mb.ops).map(([k, v]) => esc(k) + " " + esc(v.name)).join(" · ")}). 라인 머리 글자는 분양 평면 타입입니다. 룸 믹스: ${esc(st.mix.file || "")} ${st.mix.at ? "· " + esc(hm(st.mix.at)) + " 올림" : ""}</p>
    </section>`;
  }
  // ---------- 배치도(2026-12-17 시안 v3.1 — 대표 결정 262~267 · "v3.1로 진행" · "구현은 최대한 빠르게 해야함") ----------
  //   칸 = 실제 층 배치(web/plan-seocho.js OPS.PlanGrid). 상태 = 객실 판과 같은 판정(boardSt) — 색 뜻(154) 그대로, 글자 함께.
  //   PC: 왼쪽 층 막대 + 동마다 실제 배치, 성함은 칸 안 짧게(263 · 규칙은 bsName 그대로). 휴대폰: 층 목록 → 누른 층만 펼침, 복도를 세로로(262), 성함은 방을 누르면.
  //   타 운영사(우리 객실 목록에 없는 칸) = 점선 자리 · 흐린 호수(264). 배치 자료가 없는 동(다른 지점)은 끝자리 순서 두 줄로 그린다.
  const FP_STARTED = new Set(["청소 중", "인스펙 대기", "VIP 인스펙 대기"]);
  const FP_KEYS = ["out", "ing", "rdy", "stay", "vac"], FP_LBL = { out: "퇴실 · 정비 전", ing: "정비 중", rdy: "입실 대기", stay: "투숙 중", vac: "공실" }, FP_SHORT = { out: "퇴실", ing: "정비", rdy: "입실대기", stay: "투숙", vac: "공실" };
  const fpPhone = () => !!(window.matchMedia && matchMedia("(max-width:600px)").matches);
  function fpSt(id, x) {
    const bs = boardSt(id, roomState(id, st.rdate), x);
    if (!bs) return { k: "none", w: "기록 없음", bs };   // 그날 예약표 줄이 없는 방
    if (bs.k === "in") return { k: "stay", w: bs.tag || "투숙 중", bs };
    if (bs.k === "out") return { k: "out", w: "퇴실", bs };
    if (!bs.ready) return x && FP_STARTED.has(OPS.Svc.status(x)) ? { k: "ing", w: "정비 중", bs } : { k: "out", w: "정비 전", bs };
    return bs.tag === "입실 대기" ? { k: "rdy", w: "입실 대기", bs } : { k: "vac", w: "공실", bs };
  }
  function fpWings(M, b, f) {
    const bn = (M.buildings.find(x => x.id === b) || {}).name || "", G = OPS.PlanGrid && OPS.PlanGrid[bn];
    if (G) return G.wings.filter(w => +f >= w.fl[0] && +f <= w.fl[1]).map(w => Object.assign({}, w, (G.floors && G.floors[f] && G.floors[f][w.name]) || {}));
    const sfx = Array.from(new Set(Object.values(M.rooms).filter(r => r.b === b).map(r => OPS.Layout.suffix(r.no)))).sort();
    const half = Math.max(1, Math.ceil(sfx.length / 2)), rooms = {};
    sfx.forEach((k, i) => { rooms[k] = i < half ? [i + 1, 1] : [i - half + 1, 3]; });
    return [{ name: "", from: 0, to: 99, cols: half, rows: 3, rooms, core: [], cor: [1, 2, half] }];
  }
  function fpCtx(M, by, needIds, hotIds, q) {
    const svcBy = new Map(); svcRows().forEach(x => svcBy.set(x.id, x));
    const meHK = st.role === "HK" ? myName() : "";
    const sOf = new Map();
    const stOf = id => { if (!sOf.has(id)) sOf.set(id, fpSt(id, svcBy.get(id))); return sOf.get(id); };
    // 2026-12-19 대표 결정 341 = 가: 키핑 부서장 · 하우스맨(단순 화면이 아닌 키핑)은 칸에 청소 단계(청소 중 · 인스펙 대기 · 입실 가능 등)를 함께 — 성함 대신(0028)
    const hkStg = st.role === "HK" && !fieldSimple() ? id => { const x = svcBy.get(id), k = x ? OPS.Svc.status(x) : ""; return k ? (SV_SHORT[k] != null ? SV_SHORT[k] : k) : ""; } : null;
    return { M, by, needIds, hotIds, q, stOf, meHK, svcBy, hkStg, phone: fpPhone(), typ: !fpPhone() && fpTypeOn() };
  }
  // [타입 보기](2026-12-17 대표 결정 277 = 가): 판 위 바꿔 보기 — 누르면 모든 칸의 성함 자리에 객실 타입. 프론트 · 관리 · OWNER 화면만(키핑 · 시설은 그대로), 고른 값은 그 기기에만
  const fpTypeOk = () => ["FO", "MG", "MN"].includes(st.role) || !!(OPS.Auth && OPS.Auth.owner);
  const fpTypeOn = () => fpTypeOk() && mem.get("fptype", "") === "1";
  // 칸 안 성함(결정 263): 한국 이름은 전부, 영문은 성 + 첫 글자("SMITH, JOHN" → "SMITH J."), 판 성함 규칙(볼 사람 · 예약표 확인)은 bsName 그대로
  const fpName = n => { n = String(n || "").trim(); if (!n || n === GUEST_DUP || /[가-힣]/.test(n)) return n; const c = n.indexOf(","); const [sur, giv] = c > 0 ? [n.slice(0, c), n.slice(c + 1)] : [n.split(/\s+/).pop(), n.split(/\s+/).slice(0, -1).join(" ")]; const g = giv.trim(); return sur.trim() + (g ? " " + g[0] + "." : ""); };
  const fpPos = (c, r, w, h, rot) => rot ? `grid-row:${c}/span ${w};grid-column:${r}/span ${h || 1}` : `grid-column:${c}/span ${w};grid-row:${r}/span ${h || 1}`;
  function fpCell(b, f, sfx, pos, C) {
    const no = f + sfx, id = OPS.Rooms.roomId(b, no), r = C.M.rooms[id];
    if (!r) return `<div class="fpc other" style="${pos}" aria-hidden="true"><span class="fpn">${esc(no)}</span>${C.ops ? `<span class="fpoth">타 운영사</span>` : ""}</div>`;   // 우리 객실 = OPS 객실 목록(property) 한 곳. 운영판은 흐린 호수 + 「타 운영사」(264 · 2026-12-18 대표 지시 — 우리 공실과 헷갈리지 않게)
    const S = C.stOf(id), ts = C.by.get(id) || [], hot = C.hotIds.has(id), need = C.needIds.has(id);
    const nm = fpName(bsName(id, S.bs)), flag = hot ? "긴급" : need ? "미확인" : oooOf(id) ? "판매 중지" : nsOf(id) ? "비판매" : "";
    const prevK = fpSeen.get(id); fpSeen.set(id, S.k);
    const cls = ["fpc", "s-" + S.k, prevK && prevK !== S.k && fpSeenDate === st.rdate ? "chg" : "", st.fpK && st.fpK !== S.k ? "dim" : "", hot ? "hot" : "", need ? "need" : "", C.meHK && isMine(id, C.meHK) ? "mine" : "", C.q && no.startsWith(C.q) ? "hit" : ""].filter(Boolean).join(" ");
    const stg = C.hkStg ? C.hkStg(id) : "";
    const say = [no + "호", S.w, stg, r.type, flag, ts.length ? "열린 업무 " + ts.length + "건" : ""].filter(Boolean).join(", ");
    if (C.alive) return `<button type="button" class="fpc ops s-${S.k}${ts.length ? " job live" : " dim"}" style="${pos}" data-room="${esc(id)}" aria-label="${esc(say)}"><span class="fpn">${esc(no)}</span>${ts.length ? `<b class="ccbdg num" aria-hidden="true">${ts.length}</b>` : ""}</button>`;   // 커맨드 센터: 할 일 있는 방만 살아 있음(테두리 + 숫자), 누르면 객실 창(휴대폰도 바로)
    if (C.ops && !C.phone) {   // 2026-12-18 대표 결정 328 = 가: PC 운영판 칸 = 블록처럼 — 바탕 상태 색 + 호수 + 상태 글자(투숙 중 · 퇴실 · 퇴실 완료 · 공실) + 성함(성함 규칙 0028 · 0050 · 229 · 263 그대로), 누르면 객실 창. 업무 · 긴급은 테두리 색(315)
      const bs = S.bs, word = !bs ? S.w : bs.k === "free" && bs.ready === false ? "퇴실 완료" : bs.w, tg = bs && bs.tag ? bs.tag : "";
      const sub = C.typ ? (r.type ? `<span class="fpnm fptyv">${esc(r.type)}</span>` : "") : C.hkStg ? (stg ? `<span class="fpnm fpstg">${esc(stg)}</span>` : "") : nm ? `<span class="fpnm" data-noi18n>${esc(nm)}</span>` : "";
      return `<button type="button" class="${cls} ops blk${ts.length ? " job" : ""}" style="${pos}" data-room="${esc(id)}" aria-label="${esc(say)}"><span class="fpn">${esc(no)}</span><span class="fpw2">${esc(word)}${tg ? `<em>${esc(tg)}</em>` : ""}</span>${sub}</button>`;
    }
    if (C.ops) return `<button type="button" class="${cls} ops${ts.length ? " job" : ""}" style="${pos}" ${C.phone ? `data-fps="${esc(id)}" aria-haspopup="dialog"` : `data-room="${esc(id)}"`} aria-label="${esc(say)}"><span class="fpn">${esc(no)}</span>${C.typ && r.type ? `<span class="fptyv">${esc(r.type)}</span>` : stg ? `<span class="fpstg">${esc(stg)}</span>` : ""}</button>`;   // 운영판(307 · 314 · 315 = 가): 호수 + 상태 색, [타입 보기]면 호수 + 타입, 업무 · 긴급은 테두리 색(숫자는 누르면)
    return `<button type="button" class="${cls}" style="${pos}" ${C.phone ? `data-fps="${esc(id)}" aria-haspopup="dialog"` : `data-room="${esc(id)}"`} aria-label="${esc(say)}"><span class="fpn">${esc(no)}</span>${ts.length ? `<b class="fpbdg num" aria-hidden="true">${ts.length}</b>` : ""}<span class="fpt"><i class="fpd" aria-hidden="true"></i><span>${esc(S.w || "—")}</span></span>${C.typ ? (r.type ? `<span class="fpnm fptyv">${esc(r.type)}</span>` : "") : nm ? `<span class="fpnm" data-noi18n>${esc(nm)}</span>` : ""}${flag ? `<span class="fpf"><b class="${hot ? "hot" : need ? "need" : ""}">${esc(flag)}</b></span>` : ""}</button>`;
  }
  function fpGrid(b, f, wg, C, rot) {
    const used = r => Object.values(wg.rooms).some(p => p[1] === r);
    if (rot && wg.cols === 1) {   // 세로로 선 작은 동(본관 B동): 돌리면 한 줄로 길어져 두 줄로 접는다
      const list = Object.entries(wg.rooms).sort((x, y) => x[1][1] - y[1][1]), cr = (wg.core[0] || [])[1] || 99;
      const top = list.filter(x => x[1][1] < cr), bot = list.filter(x => x[1][1] > cr);
      return `<div class="fpg" style="grid-template-columns:1fr 1fr;grid-template-rows:auto${wg.core.length ? " 20px" : ""}${bot.length ? " auto" : ""}">${top.map(([s], i) => fpCell(b, f, s, `grid-column:${i + 1};grid-row:1`, C)).join("")}${wg.core.length ? `<div class="fpcore" style="grid-column:1/span 2;grid-row:2">${esc(wg.core[0][4])}</div>` : ""}${bot.map(([s], i) => fpCell(b, f, s, `grid-column:${i + 1};grid-row:${wg.core.length ? 3 : 2}`, C)).join("")}</div>`;
    }
    const wide = wg.cols > 12;
    const tpl = rot ? `grid-template-columns:${Array.from({ length: wg.rows }, (_, i) => used(i + 1) ? "1fr" : "18px").join(" ")};grid-template-rows:repeat(${wg.cols},${wide ? "24px" : "48px"})`
      : `grid-template-columns:repeat(${wg.cols},${wide ? "32px" : "88px"});grid-template-rows:${Array.from({ length: wg.rows }, (_, i) => used(i + 1) ? "auto" : (wg.cor && wg.cor[1] === i + 1 ? "16px" : "20px")).join(" ")}`;
    return `<div class="fpg${rot ? " rot" : ""}${wide ? " wide" : ""}" style="${tpl}">${Object.keys(wg.rooms).map(s => { const [c, r, w] = wg.rooms[s]; return fpCell(b, f, s, fpPos(c, r, w || 1, 1, rot), C); }).join("")}${wg.core.map(([c, r, w, h, t]) => `<div class="fpcore" style="${fpPos(c, r, w, h, rot)}">${esc(t)}</div>`).join("")}${wg.cor ? `<div class="fpcor${rot ? " v" : ""}" style="${fpPos(wg.cor[0], wg.cor[1], wg.cor[2], 1, rot)}">복도</div>` : ""}</div>`;
  }
  // PC 배치도 = 실제 도면 좌표(web/plan-seocho.js PlanGeo) 그대로(2026-12-17 대표 지시 "실제 배치도와 동일하게"): 방 크기 · 위치 · 코어 · 복도를 도면대로.
  //   벽 · 복도 · 코어 = 진한 실선(SVG), 칸 = 그 자리에 놓은 같은 단추(fpCell). 이 층에 없는 라인(예: 2층 B동)은 PlanGrid 층 범위로 뺀다. 도면이 없는 동은 격자(fpGrid)로.
  function fpGeoPlan(b, f, wings, C, ops) {   // ops = 운영판 모든 층(321 = 가): 판 너비 고정 · 바깥 벽 · 아래 안내 줄 없음
    const bn = (C.M.buildings.find(x => x.id === b) || {}).name || "", G = OPS.PlanGeo && OPS.PlanGeo[bn];
    if (!G || !G.rooms) return "";
    const on = k => !wings.length || wings.some(w => w.rooms[k] || (+k >= w.from && +k <= w.to));
    const keys = Object.keys(G.rooms).filter(on); if (!keys.length) return "";
    const pc = (v, t) => (v / t * 100).toFixed(3) + "%";
    const pos = g => `position:absolute;left:${pc(g.x, G.w)};top:${pc(g.y, G.h)};width:${pc(g.w, G.w)};height:${pc(g.h, G.h)}`;
    const feats = (G.features || []).filter(x => x.type !== "label" || !/동$/.test(x.label) || wings.some(w => w.name === x.label));
    const svg = `<svg class="fpwall" viewBox="0 0 ${G.w} ${G.h}" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;top:0;left:0;width:100%;height:100%">
      ${feats.filter(x => x.type === "corridor").map(x => `<rect class="cor" x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}"/>`).join("")}
      ${keys.map(k => { const g = G.rooms[k]; return `<rect class="rm" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}"/>`; }).join("")}
      ${feats.filter(x => x.type === "core").map(x => `<rect class="core" x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}"/>`).join("")}${ops ? opsWalls(bn, G, keys, feats) : ""}</svg>`;
    const lab = feats.filter(x => x.label).map(x => `<span class="fpgl ${esc(x.type)}${ops && x.type === "label" && x.y < 10 ? " top" : ""}" style="${pos(x)}">${esc(x.label)}</span>`).join("");   // top = 판 맨 위 동 이름(본관 B동) — 운영판 바깥 벽 선과 겹치지 않게 맨 위에 작게(web/ops-board.css)
    const cor = feats.filter(x => x.type === "corridor" && x.w > x.h).map(x => `<span class="fpgl corridor" style="${pos(x)}">복도</span>`).join("");
    const minW = ops ? 0 : 760;   // PC 판 너비(약 1100)에 맞춰 줄여 그림 — 옆으로 밀지 않게. 아주 좁은 창에서만 옆으로 밂
    // 2026-12-18 대표 화면(Mac Safari): 칸이 판 밖(화면 전체)으로 쏟아짐 — 칸 위치의 기준(position:relative)을 CSS 파일(ui-a.css .fpgeo)에만 두면
    //   그 규칙이 안 먹는 경우(옛 CSS가 남은 브라우저 등) 칸이 화면 전체 기준으로 그려진다. 틀이 스스로 서도록 기준(relative) · 높이(너비 비율 padding — aspect-ratio가 없는 옛 Safari도)를 칸과 같은 inline에 둔다(시험 ui-fp-box)
    return `<div class="fpgeo" style="position:relative;width:100%;min-width:${minW}px"><i aria-hidden="true" style="display:block;padding-top:${(G.h / G.w * 100).toFixed(3)}%"></i>${svg}${cor}${lab}${keys.map(k => { const h = fpCell(b, f, k, pos(G.rooms[k]), C); return !ops && G.rooms[k].w * 1100 / G.w < 64 ? h.replace('class="fpc', 'class="fpc nar') : h; }).join("")}</div>${ops ? "" : `<p class="fpgeon">도면 = 대표 층 모양(층마다 다른 곳은 대표 층 자료가 오면 맞춤)</p>`}`;
  }
  // 운영판 바깥 벽(321 = 가): 본관은 A동(01~14) · B동(15~18) 두 덩어리, 그 밖은 한 덩어리. 좌표는 PlanGeo 그대로(plan-seocho.js는 고치지 않음)
  function opsWalls(bn, G, keys, feats) {
    const nl = feats.filter(x => x.type !== "label");
    const grp = bn === "본관" ? [keys.filter(k => +k <= 14).map(k => G.rooms[k]).concat(nl.filter(x => x.x > 200)), keys.filter(k => +k >= 15).map(k => G.rooms[k]).concat(nl.filter(x => x.type === "core" && x.x < 200))] : [keys.map(k => G.rooms[k]).concat(nl)];
    return grp.filter(L => L.length).map(L => { const a = Math.min(...L.map(g => g.x)) - 5, c = Math.min(...L.map(g => g.y)) - 5, e = Math.max(...L.map(g => g.x + g.w)) + 5, d = Math.max(...L.map(g => g.y + g.h)) + 5; return `<rect class="ow" x="${a}" y="${c}" width="${e - a}" height="${d - c}"/>`; }).join("");
  }
  // 층 고르기: 고른 층이 없으면 확인 필요 · 긴급 · 빨강(퇴실 · 정비 전)이 많은 층
  function fpFloor(M, b, C, store) {
    const floors = OPS.Layout.floors(M, b);
    if (C.q) { const hit = Object.values(M.rooms).find(r => r.b === b && r.no.startsWith(C.q)); if (hit) store[b] = OPS.Layout.floorOf(hit.no); }
    if (store[b] != null && (store[b] === "" || floors.includes(store[b]))) return { floors, f: store[b] };
    const sc = f => Object.values(M.rooms).filter(r => r.b === b && OPS.Layout.floorOf(r.no) === f).reduce((a, r) => { const id = OPS.Rooms.roomId(b, r.no); return a + (C.needIds.has(id) || C.hotIds.has(id) ? 100 : 0) + (C.stOf(id).k === "out" ? 1 : 0) + 0.01; }, 0);   // 같으면 우리 객실이 많은 층
    return { floors, f: floors.slice().sort((x, y) => sc(y) - sc(x) || +y - +x)[0] };
  }
  const fpRoomsOn = (M, b, f) => Object.values(M.rooms).filter(r => r.b === b && OPS.Layout.floorOf(r.no) === f).sort((a, c) => +a.no - +c.no);
  function fpStray(M, b, f, wings, C) {   // 배치 자료에 자리가 없는 우리 객실(이름 바뀜 · 새 방) — 빠뜨리지 않고 아래 줄에
    const stray = fpRoomsOn(M, b, f).filter(r => !wings.some(w => w.rooms[OPS.Layout.suffix(r.no)]));
    return stray.length ? `<div class="fpstray"><span class="sub">배치에 없는 객실</span>${stray.map(r => fpCell(b, f, OPS.Layout.suffix(r.no), "", C)).join("")}</div>` : "";
  }
  function fpBar(M, b, f, C) {
    const n = {}; fpRoomsOn(M, b, f).forEach(r => { const k = C.stOf(OPS.Rooms.roomId(b, r.no)).k; n[k] = (n[k] || 0) + 1; });
    return FP_KEYS.filter(k => n[k]).map(k => `<span class="s-${k}" style="flex:${n[k]}"></span>`).join("");
  }
  // 살아 있는 상태등 줄(시안 v3.1): "● 예약표 반영 n분 전 · 연동 정상" — 값은 기존 반영 시각(예약표 연동 last_ok_at → 없으면 올린 예약표 시각) · 연결 상태 그대로
  const fpSeen = new Map(); let fpSeenDate = "";   // 방금 상태가 바뀐 방 = 테두리가 3번 은은히 깜빡(같은 날짜를 보는 동안만)
  function fpLamp() {
    const r = st.resvSync, d = dayDoc(st.rdate), at = r && r.last_ok_at ? Date.parse(r.last_ok_at) : d && d.src && d.src.reservation && d.src.reservation.at;
    const m = at ? Math.max(0, Math.floor((Date.now() - at) / 60000)) : null;
    const db = Store.backend && st.store === "db", hold = !!(r && r.hold_at);
    const [k, link] = hold ? ["bad", "예약표 반영 멈춤 — 확인 필요"] : st.saveErr ? ["bad", "저장 실패 — 다시 연결"] : !db ? ["warn", "이 기기에만 저장"] : st.readOnly ? ["warn", "보기 전용"] : ["ok", "연동 정상"];
    const age = m == null ? "예약표 반영 기록 없음" : "예약표 반영 " + (m < 1 ? "방금" : m < 120 ? m + "분 전" : Math.floor(m / 60) + "시간 전");
    return `<p class="fplamp ${k}" role="status"><i aria-hidden="true"></i>${esc(age)} · ${esc(link)}</p>`;
  }
  // 휴대폰: 방을 누르면 아래에서 올라오는 카드(시안 v3.1 아이폰 쪽) — 호수 · 상태 · 성함(판 성함 규칙 그대로) · 타입 · 꼬리표 + [객실 창 열기]
  let fpBack = null;
  function fpSheetClose() { const w = document.getElementById("fpSheet"); if (!w) return; w.remove(); document.removeEventListener("keydown", fpSheetKey, true); if (fpBack && document.contains(fpBack)) fpBack.focus(); fpBack = null; }
  function fpSheetKey(e) { if (e.key === "Escape") { e.preventDefault(); fpSheetClose(); } }
  function fpSheetOpen(id, from) {
    fpSheetClose();
    const M = boardM(), r = M.rooms[id]; if (!r) return;
    const x = svcRows().find(v => v.id === id), S = fpSt(id, x), s = roomState(id, st.rdate);
    const ts = roomTasks(M).get(id) || [], nm = bsName(id, S.bs);
    const rows = [["상태", stayFull(s) || S.w || "—"], nm ? ["성함", nm] : null, r.type ? ["타입", r.type] : null, ts.length ? ["열린 업무", ts.length + "건"] : null, oooOf(id) ? ["판매 중지", oooOf(id).why || "예"] : null].filter(Boolean);
    const w = document.createElement("div"); w.id = "fpSheet"; w.className = "fpshw";
    w.innerHTML = `<div class="fpscrim" data-fpx></div><div class="fpsh s-${S.k}" role="dialog" aria-modal="true" aria-labelledby="fpShT"><div class="fpgrab" aria-hidden="true"></div>
      <div class="fpsht"><b id="fpShT" class="num">${esc(r.no)}</b><span class="fpshs"><i></i>${esc(S.w || "—")}</span></div>
      ${rows.map(([k, v]) => `<div class="fpshr"><span>${esc(k)}</span><b${k === "성함" ? " data-noi18n" : ""}>${esc(v)}</b></div>`).join("")}
      <div class="fpsha"><button type="button" class="btn" data-fpx>닫기</button><button type="button" class="btn main" data-room="${esc(id)}" data-fpgo>객실 창 열기</button></div></div>`;
    document.body.appendChild(w); fpBack = from || null;
    w.addEventListener("click", e => { if (e.target.closest("[data-fpx]")) fpSheetClose(); else if (e.target.closest("[data-fpgo]")) { fpBack = null; fpSheetClose(); } });   // 닫고 나서 문서의 [data-room] 처리가 객실 창을 연다
    document.addEventListener("keydown", fpSheetKey, true);
    requestAnimationFrame(() => { w.classList.add("on"); const c = w.querySelector("[data-fpgo]"); if (c) c.focus(); });
  }
  function fpTopWatch() {   // 큰 제목 → 위로 밀면 작은 흐림 머리줄
    const t = document.getElementById("fpTop"); if (!t) return;
    const on = () => { const el = document.getElementById("fpTop"); if (!el) { removeEventListener("scroll", on); return; } el.classList.toggle("small", el.getBoundingClientRect().top <= 0.5); };
    removeEventListener("scroll", fpTopWatch._h || on); fpTopWatch._h = on; addEventListener("scroll", on, { passive: true }); on();
  }
  function fpView(M, by, needIds, hotIds, q, blds) {
    if (fpSeenDate !== st.rdate) { fpSeen.clear(); }
    const C = fpCtx(M, by, needIds, hotIds, q), phone = fpPhone();
    C.ops = true;   // 운영판(2026-12-18 결정 307 · 321 · 322 = 가): 칸 = 호수 + 상태 색
    setTimeout(() => { fpSeenDate = st.rdate; }, 0);
    st.fpOpen = st.fpOpen || {};
    const cnt = {}; blds.forEach(b => Object.values(M.rooms).filter(r => r.b === b.id).forEach(r => { const k = C.stOf(OPS.Rooms.roomId(b.id, r.no)).k; cnt[k] = (cnt[k] || 0) + 1; }));
    const left = b => Object.values(M.rooms).filter(r => r.b === b && ["out", "ing"].includes(C.stOf(OPS.Rooms.roomId(b, r.no)).k)).length;   // 남은 방 = 퇴실 · 정비 전 + 정비 중
    const legend = `<div class="fpsum" role="group" aria-label="상태 — 누르면 그 상태 방만 진하게">${FP_KEYS.map(k => `<button type="button" class="s-${k}" data-fpk="${k}" aria-pressed="${st.fpK === k}" aria-label="${FP_LBL[k]} ${cnt[k] || 0}실"><span class="fpsl"><i></i><span class="fpll">${FP_LBL[k]}</span><span class="fpls">${FP_SHORT[k]}</span></span><b class="num">${cnt[k] || 0}</b></button>`).join("")}</div><div class="fpline">${fpLamp()}${fpTypeOk() && !phone ? `<button type="button" class="fptype" data-fptype aria-pressed="${fpTypeOn()}">타입 보기</button>` : ""}</div>`;
    if (phone) {
      // 322 = 가: 휴대폰 = 보기 전용 축소판 — 층 줄(번호 없는 작은 배치도 + 정비 끝 n/m), 누르면 그 층이 펼쳐짐(펼친 모양 = 결정 262). 판 위에 상태 바꾸는 단추 없음, 방을 누르면 아래 카드 → 객실 창
      return `<section class="card fpw ops"><div class="fptop" id="fpTop"><div class="fptr"><b class="fplt">운영판</b></div>${legend}</div>${blds.map(bd => {
        const b = bd.id, floors = OPS.Layout.floors(M, b);
        if (C.q) { const hit = Object.values(M.rooms).find(r => r.b === b && r.no.startsWith(C.q)); if (hit) st.fpOpen[b] = OPS.Layout.floorOf(hit.no); }
        const open = st.fpOpen[b] || "";
        return `<div class="opsbh"><b>${esc(bd.name)}</b><span class="sub num">남은 방 ${left(b)} · 층을 누르면 펼침</span></div><div class="fplist">${floors.map(f => {
          const on = f === open, rs = fpRoomsOn(M, b, f), done = rs.filter(r => !["out", "ing"].includes(C.stOf(OPS.Rooms.roomId(b, r.no)).k)).length;
          const wings = on ? fpWings(M, b, f) : [];
          return `<div class="fpfl"><button type="button" class="fph" data-fpo="${esc(b + "|" + f)}" aria-expanded="${on}" aria-label="${esc(bd.name)} ${esc(f)}층, 정비 끝 ${done}/${rs.length}"><b class="num">${esc(f)}F</b>${opsThumb(M, b, f, C)}<span class="fpn2 num">${done}/${rs.length} ${on ? "▴" : "▾"}</span></button>${on ? `<div class="fpx">${wings.map(w => `${w.name ? `<p class="fpcap">${esc(w.name)}</p>` : ""}${fpGrid(b, f, w, C, true)}`).join("")}${fpStray(M, b, f, wings, C)}<p class="sub fpnote">방을 누르면 객실 창(${C.hkStg ? "청소 · 투숙 · 업무" : "성함 · 투숙 · 업무"})</p></div>` : ""}</div>`;
        }).join("")}</div>`;
      }).join("")}</section>`;
    }
    // 321 = 가: PC = 실제 배치도 그대로 모든 층을 위아래로(층마다 한 줄에 본관 | 신관), 노트북처럼 좁으면 옆으로 밀어 봄
    const fl = Array.from(new Set(blds.flatMap(bd => OPS.Layout.floors(M, bd.id)))).sort((x, y) => +y - +x);
    const wOf = bd => { const G = OPS.PlanGeo && OPS.PlanGeo[bd.name]; return G ? G.w : 1100; };
    // 328 = 가(블록식 칸): 도면 1칸 단위 = 최소 0.62px — 가장 좁은 우리 방(본관 02 · 03 = 80)도 약 50px, 상태 글자는 낱말 단위로 줄바꿈. 대표 화면(창 약 1840px)은 옆으로 밀지 않음. 좁은 창은 옆으로 밀어 봄(321 = 가), 대가 = 한 화면 층 수가 줄어듦
    const cols = `46px ${blds.map(bd => `minmax(0,${wOf(bd)}fr)`).join(" ")}`, minW = Math.round(blds.reduce((a, bd) => a + wOf(bd) * 0.62, 46 + 14 * (blds.length - 1)));
    const cell = (bd, f) => { const b = bd.id; if (!OPS.Layout.floors(M, b).includes(f)) return `<div class="opsc"></div>`; const wings = fpWings(M, b, f);
      return `<div class="opsc">${fpGeoPlan(b, f, wings, C, true) || `<div class="fpwings">${wings.map(w => `<div>${w.name ? `<p class="fpcap">${esc(w.name)}</p>` : ""}${fpGrid(b, f, w, C, false)}</div>`).join("")}</div>`}${fpStray(M, b, f, wings, C)}</div>`; };
    return `<section class="card fpw ops">${legend}<div class="opsscroll"><div class="opsgrid" style="grid-template-columns:${cols};min-width:${minW}px">
      <div class="opsr hd" style="grid-template-columns:${cols}"><span></span>${blds.map(bd => `<span><b>${esc(bd.name)}</b> <span class="sub num">남은 방 ${left(bd.id)}</span></span>`).join("")}</div>
      ${fl.map(f => `<div class="opsr" style="grid-template-columns:${cols}"><span class="opsfn num">${esc(f)}F</span>${blds.map(bd => cell(bd, f)).join("")}</div>`).join("")}
    </div></div></section>`;
  }
  // 휴대폰 층 줄의 작은 배치도(번호 없음): PlanGeo 좌표 그대로 줄여 칸마다 상태 색. 도면이 없는 동은 점 줄
  function opsThumb(M, b, f, C) {
    const bn = (M.buildings.find(x => x.id === b) || {}).name || "", G = OPS.PlanGeo && OPS.PlanGeo[bn], wings = fpWings(M, b, f);
    if (!G || !G.rooms) return `<span class="fpdots" aria-hidden="true">${fpRoomsOn(M, b, f).map(r => `<i class="s-${C.stOf(OPS.Rooms.roomId(b, r.no)).k}"></i>`).join("")}</span>`;
    const sc = 40 / G.h, on = k => !wings.length || wings.some(w => w.rooms[k] || (+k >= w.from && +k <= w.to));
    const box = g => `left:${(g.x * sc).toFixed(1)}px;top:${(g.y * sc).toFixed(1)}px;width:${(g.w * sc).toFixed(1)}px;height:${(g.h * sc).toFixed(1)}px`;
    return `<span class="opsth" aria-hidden="true" style="width:${Math.round(G.w * sc)}px;height:40px">${Object.keys(G.rooms).filter(on).map(k => { const id = OPS.Rooms.roomId(b, f + k); return M.rooms[id] ? `<i class="s-${C.stOf(id).k}" style="${box(G.rooms[k])}"></i>` : `<i class="other" style="${box(G.rooms[k])}"></i>`; }).join("")}</span>`;
  }
  // ---------- 배치도 ----------
  function planView(M, by, needIds, hotIds, q) {
    const needIn = (b, f) => Array.from(needIds).filter(id => { const r = M.rooms[id]; return r && r.b === b && (f == null || OPS.Layout.floorOf(r.no) === f); }).length;
    if (!st.pb || !M.buildings.some(b => b.id === st.pb)) st.pb = (M.buildings.slice().sort((a, c) => needIn(c.id) - needIn(a.id))[0] || {}).id;
    const b = st.pb;
    // [web] 룸 믹스·도면 위치가 있으면 그 동의 모든 층·모든 라인을 그린다(타 운영사는 흐리게)
    const bn = (M.buildings.find(x => x.id === b) || {}).name || "", mb = mixOf(bn), geo = OPS.PlanGeo && OPS.PlanGeo[bn];
    const floors = Array.from(new Set(OPS.Layout.floors(M, b).concat(mb ? mb.floors.map(x => x.f) : []))).sort((x, y) => +y - +x);
    if (q) { const hit = Object.values(M.rooms).find(r => r.b === b && r.no.startsWith(q)); if (hit) st.pFloor[b] = OPS.Layout.floorOf(hit.no); }
    if (!st.pFloor[b] || !floors.includes(st.pFloor[b])) st.pFloor[b] = floors.slice().sort((x, y) => needIn(b, y) - needIn(b, x))[0];
    const f = st.pFloor[b];
    const L = geo ? OPS.Layout.get({ rooms: M.rooms, layouts: { [b]: { "기준": geo } } }, b, f) : OPS.Layout.get(M, b, f);
    const fr = mb ? (mb.floors.find(x => x.f === f) || { rooms: [] }) : { rooms: [] };
    const mixAt = new Map(fr.rooms.map(x => [x.no, x]));
    const others = geo ? fr.rooms.filter(x => !M.rooms[OPS.Rooms.roomId(b, x.no)] && geo.rooms[String(x.line).padStart(2, "0")]) : [];
    const svcBy = new Map(); svcRows().forEach(x => svcBy.set(x.id, x));   // [web] 청소 단계 띠
    const room = it => {
      const id = OPS.Rooms.roomId(b, it.no), s = roomState(id, st.rdate), ts = by.get(id) || [];
      const bs = boardSt(id, s, svcBy.get(id));   // 2026-12-10 객실 판 ①: 청소 단계 기호 · 띠 색 없이 손님 상태만(공실 = 입실 가능 점 색으로 아래 줄)
      const mx = mixAt.get(it.no), mixWarn = mx && mx.own !== "ours";   // [web] 객실 목록에는 있는데 룸 믹스에서는 우리 객실이 아님
      const cls = ["pr", bs ? "bs-" + bs.k : "", nightVac(id, s) && bs && bs.k !== "in" ? "bs-vac" : "", bs && bs.ready != null ? (bs.ready ? "bsr" : "bsn bs-fix") : "", ts.length ? "has" : "", needIds.has(id) ? "need" : "", hotIds.has(id) ? "hot" : "", q && it.no.startsWith(q) ? "hit" : "", it.stray ? "stray" : "", mixWarn ? "mixwarn" : ""].join(" ");
      const cx = it.x + it.w / 2;
      return `<g class="${cls}" data-room="${esc(id)}" role="button" aria-label="${esc(it.no)}호${ts.length ? ", 열린 업무 " + ts.length + "건" : ""}${needIds.has(id) ? ", 확인 필요" : ""}${bs ? ", " + esc(bs.w) + (bs.tag ? ", " + esc(bs.tag) : "") + (bs.ready == null ? "" : bs.ready ? ", 입실 가능" : ", 정비 필요(청소 · 인스펙 전)") + (/ bs-vac /.test(" " + cls + " ") ? ", " + esc(nightLbl()) : "") : ""}">
        <rect class="bg" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="6"/>
        <rect class="bar" x="${it.x + 1}" y="${it.y + it.h - 6}" width="${it.w - 2}" height="5" rx="2"/>
        <text class="no" x="${cx}" y="${it.y + it.h / 2 - 3}" text-anchor="middle">${esc(it.no)}</text>
        <text class="sy" x="${cx}" y="${it.y + it.h / 2 + 11}" text-anchor="middle">${bs ? esc(bsTiny(bs)) : ""}</text>
        ${ts.length ? `<circle class="bd" cx="${it.x + it.w - 4}" cy="${it.y + 4}" r="9"/><text class="bdt" x="${it.x + it.w - 4}" y="${it.y + 8}" text-anchor="middle">${ts.length}</text>` : ""}
        ${hasNote(id) ? `<circle class="nd" cx="${it.x + 8}" cy="${it.y + 8}" r="3.5"/>` : ""}
        ${mixWarn ? `<text class="mw" x="${it.x + 6}" y="${it.y + 16}">!</text>` : ""}${mx && mx.acc ? `<text class="acc" x="${it.x + it.w - 6}" y="${it.y + it.h - 14}" text-anchor="end">♿</text>` : ""}
      </g>`;
    };
    // [web] 타 운영사 칸: 흐리게, 누를 수 없음, 운영사 이름
    const other = x => {
      const g = geo.rooms[String(x.line).padStart(2, "0")], cx = g.x + g.w / 2;
      const idle = hidIdle(OPS.Rooms.roomId(b, x.no));   // [web] 2026-12-04 숨긴 행 + 투숙 없음
      const nm = exclOf(OPS.Rooms.roomId(b, x.no)) ? "운영 제외" : idle ? "비판매" : x.own === "ours" ? "목록 없음" : (mb.ops[x.code] && mb.ops[x.code].name) || x.code || "?";
      return `<g class="pr other ${x.own === "ours" && !idle ? "lost" : ""}" aria-label="${esc(x.no)}호 ${esc(nm)}"><title>${esc(x.no)}호 · ${esc(nm)}${x.acc ? " · 장애인 객실" : ""}</title>
        <rect class="bg" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="6"/>
        <text class="no" x="${cx}" y="${g.y + g.h / 2 - 3}" text-anchor="middle">${esc(x.no)}</text>
        <text class="sy" x="${cx}" y="${g.y + g.h / 2 + 12}" text-anchor="middle">${esc(g.w < 70 ? x.code : nm)}</text></g>`;
    };
    const feat = x => `<g class="pf ${esc(x.type || "")}"><rect x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}" rx="4"/>${x.label ? `<text x="${x.x + x.w / 2}" y="${x.y + x.h / 2 + 4}" text-anchor="middle">${esc(x.label)}</text>` : ""}</g>`;
    return `<section class="card">
      <div class="rbar">
        ${bPick(() => `<div class="chips">${M.buildings.map(x => `<button type="button" data-pb="${esc(x.id)}" aria-pressed="${x.id === b}">${esc(x.name)}${needIn(x.id) ? ` <b class="nb">${needIn(x.id)}</b>` : ""}</button>`).join("")}</div>`)}
      </div>
      <div class="chips fls">${floors.map(x => `<button type="button" data-pf="${esc(x)}" aria-pressed="${x === f}">${esc(x)}F${needIn(b, x) ? ` <b class="nb">${needIn(b, x)}</b>` : ""}</button>`).join("")}</div>
      <div class="pv" id="pv" data-key="${esc(b + "|" + f)}" data-w="${L.w}" data-h="${L.h}">
        <div class="pz" id="pz"><svg width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}" xmlns="http://www.w3.org/2000/svg">${L.features.map(feat).join("")}${others.map(other).join("")}${L.items.map(room).join("")}</svg></div>
        <div class="zb"><button type="button" data-zoom="in" aria-label="확대">+</button><button type="button" data-zoom="out" aria-label="축소">−</button><button type="button" data-zoom="fit" aria-label="화면 맞춤">맞춤</button></div>
      </div>
      ${mb ? mixLegend(mb, fr.rooms, b) : ""}
      <p class="sub" style="margin-top:8px">${geo ? "분양 도면의 라인 위치입니다(본관 B동은 세로로 세워 그림). " : ""}${!mb && geo ? "설정에서 룸 믹스를 올리면 타 운영사 객실도 흐리게 함께 보입니다. " : ""}${L.auto ? "간이 배치(가운데 엘리베이터, 좌우 객실, 동별로 이어 붙임)입니다. 실제 배치도 사진을 받으면 이 층 모양으로 바뀝니다. " : ""}${L.stray ? `배치도에 없는 객실 ${L.stray}개는 아래쪽에 따로 놓았습니다. ` : ""}두 손가락으로 확대·축소, 끌어서 이동, 객실을 누르면 상세가 열립니다.</p>
    </section>`;
  }
  function applyZoom() {
    const pz = $("pz"); if (!pz || !st.zoom) return;
    pz.style.transform = `translate(${st.zoom.x}px,${st.zoom.y}px) scale(${st.zoom.s})`;
  }
  function fitZoom(pv) {
    const W = +pv.dataset.w, H = +pv.dataset.h, vw = pv.clientWidth - 60, vh = pv.clientHeight;
    const s = Math.min(vw / W, vh / H, 2.2) * 0.96;
    return { key: pv.dataset.key, s, x: (vw - W * s) / 2, y: (vh - H * s) / 2, fit: s };
  }
  function zoomAt(f, cx, cy) {
    const z = st.zoom; if (!z) return;
    const ns = Math.max(z.fit * 0.6, Math.min(z.fit * 8, z.s * f));
    z.x = cx - (cx - z.x) * (ns / z.s); z.y = cy - (cy - z.y) * (ns / z.s); z.s = ns;
    applyZoom();
  }
  function initPlan() {
    const pv = $("pv"); if (!pv) return;
    // 보기 창 높이: 화면 폭에 맞췄을 때 읽을 만하면 그 높이로, 너무 작으면 화면 절반 높이로 두고 확대해서 연다
    const W = +pv.dataset.w, H = +pv.dataset.h, fw = pv.clientWidth / W;
    const vh = window.innerHeight || 800;
    pv.style.height = (fw >= 0.6 ? Math.max(220, Math.min(H * Math.min(fw, 2.2) * 0.96 + 24, vh * 0.62)) : Math.max(300, vh * 0.52)) + "px";
    if (!st.zoom || st.zoom.key !== pv.dataset.key) {
      st.zoom = fitZoom(pv);
      // 미확인 객실이 있으면 그쪽으로 확대(칸이 작을 때만)
      const need = pv.querySelector(".pr.hit") || pv.querySelector(".pr.need.hot") || pv.querySelector(".pr.need");
      if (st.zoom.s < 0.6) {
        // 칸이 너무 작으면 읽을 수 있는 크기로 확대: 미확인 객실이 있으면 그 자리, 없으면 층의 왼쪽 끝부터
        const ns = Math.min(0.95, st.zoom.fit * 3);
        const H = +pv.dataset.h;
        if (need) {
          const r = need.querySelector("rect.bg"); const x = +r.getAttribute("x") + +r.getAttribute("width") / 2, y = +r.getAttribute("y") + +r.getAttribute("height") / 2;
          st.zoom.s = ns; st.zoom.x = pv.clientWidth / 2 - x * ns; st.zoom.y = pv.clientHeight / 2 - y * ns;
        } else { st.zoom.s = ns; st.zoom.x = 8; st.zoom.y = (pv.clientHeight - H * ns) / 2; }
      }
    }
    applyZoom();
    if (pv.dataset.bound) return;
    pv.dataset.bound = "1";
    const pts = new Map();
    let start = null;
    pv.addEventListener("pointerdown", e => {
      if (e.target.closest(".zb")) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start = { moved: 0, x: st.zoom.x, y: st.zoom.y, s: st.zoom.s, pts: new Map(pts) };
      st.drag = { moved: 0 };
    });
    pv.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const rect = pv.getBoundingClientRect();
      const arr = Array.from(pts.values()), s0 = Array.from(start.pts.values());
      if (arr.length === 1 && s0.length >= 1) {
        const dx = arr[0].x - s0[0].x, dy = arr[0].y - s0[0].y;
        st.drag.moved = Math.max(st.drag.moved, Math.abs(dx) + Math.abs(dy));
        if (st.drag.moved > 8 && !pv.hasPointerCapture(e.pointerId)) { try { pv.setPointerCapture(e.pointerId); } catch (x) {} }
        st.zoom.x = start.x + dx; st.zoom.y = start.y + dy; applyZoom();
      } else if (arr.length >= 2 && s0.length >= 2) {
        const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        const ratio = d(arr[0], arr[1]) / Math.max(1, d(s0[0], s0[1]));
        const cx = (arr[0].x + arr[1].x) / 2 - rect.left, cy = (arr[0].y + arr[1].y) / 2 - rect.top;
        st.drag.moved = 99;
        const ns = Math.max(st.zoom.fit * 0.6, Math.min(st.zoom.fit * 8, start.s * ratio));
        st.zoom.x = cx - (cx - start.x) * (ns / start.s); st.zoom.y = cy - (cy - start.y) * (ns / start.s); st.zoom.s = ns; applyZoom();
      }
    });
    const end = e => {
      pts.delete(e.pointerId);
      if (pts.size) start = { x: st.zoom.x, y: st.zoom.y, s: st.zoom.s, pts: new Map(pts) };
      else start = null;
    };
    pv.addEventListener("pointerup", end);
    pv.addEventListener("pointercancel", end);
    pv.addEventListener("wheel", e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = pv.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });
  }

  // 객실 상세: 이슈 · 최근 24시간 인수인계 · 부서별 비고
  // ---------- 투숙 기간(입실일 ~ 퇴실일) ----------
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const dLabel = iso => { const d = new Date(iso + "T00:00:00Z"); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`; };
  // 예약표 기간 + 직접 추가 예약. 같은 입실일이면 예약표 것만 남긴다.
  function roomSpans(id) {
    const idx = st.stayIdx;
    const sheet = ((idx && idx.rooms) || {})[id] || [];
    const list = sheet.map(x => ({ start: x[0], co: x[1], mark: !!x[2], src: "sheet" }));
    st.manual.filter(m => m.roomId === id).forEach(m => {
      if (list.some(x => x.start === m.start)) return;
      list.push({ start: m.start, co: OPS.Stays.addDays(m.start, m.nights | 0), src: "manual", memo: m.memo || "" });
    });
    return list.sort((a, b) => a.start.localeCompare(b.start));
  }
  // [web] 2026-12-12 객실 창 「투숙 기간」을 「예약자 정보」 한 칸으로 합침(대표 2026-12-12 "투숙기간 정보 는 예약자 정보랑 통일시켜서 한 곳으로 … 다음 입실은 뺴버리자아예").
  //   보이는 것 = 성함 · 예약번호 · 연락처(프론트 · 관리 · OWNER 개인 계정만, 0028/0050 그대로) + 룸타입 · 투숙 날짜(모두). 다음 입실 · 전후 숙박 목록은 없앰.
  //   투숙 날짜 = 그날 묵는 숙박(없으면 그날 나가는 숙박). 예약자 정보 줄이 있으면 그 줄의 입실 · 퇴실.
  function staySpan(id, date) {
    const L = roomSpans(id), t = OPS.Stays.dayN(date);
    return L.find(x => OPS.Stays.dayN(x.start) <= t && t < OPS.Stays.dayN(x.co)) || L.find(x => OPS.Stays.dayN(x.co) === t) || null;
  }
  function stayRows(id, date, sp) {
    const idx = st.stayIdx, M = boardM(), r = M && M.rooms[id], t = OPS.Stays.dayN(date);
    const tp = `<div class="gl"><span class="gk">룸타입</span><span>${esc((r && r.type) || "—")}</span></div>`;
    let d;
    if (!sp) d = `<span class="w" style="display:inline">${!idx && !roomSpans(id).length ? "정보 없음 · 예약표를 반영하면 입실일~퇴실일이 나옵니다" : `${esc(dLabel(date))} 투숙 없음`}</span>`;
    else {
      const s0 = OPS.Stays.dayN(sp.start), c0 = OPS.Stays.dayN(sp.co), n = c0 - s0, k = t - s0 + 1;
      const now = c0 === t ? "오늘 퇴실" : s0 <= t && t < c0 ? `${k}박째` + (n - k ? ` · ${n - k}박 남음` : " · 오늘 밤이 마지막") : "";
      d = `<span class="sdt${sp.mark ? " mk" : ""}"><b>${esc(dLabel(sp.start))}</b> 입실 → <b>${esc(dLabel(sp.co))}</b> 퇴실 <span class="w" style="display:inline">${n}박${now ? " · " + now : ""}${sp.src === "manual" ? " · 직접 추가" : ""}${sp.mark ? " · 예약표 표기 칸(UHC·Miss 등)" : ""}${sp.memo ? " · " + esc(sp.memo) : ""}</span></span>`;
    }
    return tp + `<div class="gl"><span class="gk">투숙 날짜</span><span class="gv">${d}</span></div>` + (idx && !idx.borders ? `<p class="w">월 경계 표시를 읽지 못한 파일이라 월말·월초에 걸친 숙박은 둘로 나뉘어 보일 수 있습니다.</p>` : "");
  }
  const stayWhen = () => st.stayIdx ? `예약표 ${esc(hm(st.stayIdx.at))} 기준` : "직접 추가 예약만";
  // 예약자 정보를 볼 수 없는 계정(키핑 · 시설 · 공용 PIN 등) = 같은 칸에 룸타입 · 투숙 날짜만
  function stayOnlyBox(id) {
    return `<div class="gsbox" id="gStay"><h4>예약자 정보</h4><p class="sub gsub">${stayWhen()}</p>${stayRows(id, st.rdate, staySpan(id, st.rdate))}</div>`;
  }

  // [web] 2026-12-08 0028 예약자 정보(객실 창, 프론트 · 관리 · OWNER 개인 계정만). 값은 서버 함수로 받아 이 화면 메모리에만 잠깐 둔다
  //   이름 · 번호는 번역하지 않는다(data-noi18n). 연락처를 누르면 전화, [문자]는 재실 안내 문구가 채워진 문자 앱
  const G_NOTE = "안녕하세요. 오늘 객실 청소(재실 정비)를 원하시는 시간을 알려 주세요. Hello, please let us know what time you would like your room cleaned today.";
  const gMgr = () => !!(OPS.Auth && (OPS.Auth.owner || OPS.Auth.dept === "MG"));
  const gStaleLine = () => !gMgr() ? "" : (OPS.Guest.stale() ? `<p class="rhwarn" role="alert">예약자 정보 자동 삭제가 36시간 넘게 돌지 않았습니다. 화면에서는 지난 값을 지우고 있지만, SYSTEM OWNER에게 알려 주십시오.</p>` : "")
    + (OPS.Guest.coFail() ? `<p class="rhwarn" role="status">퇴실 시각 옮겨 적기 실패 ${OPS.Guest.coFail()}건(최근 7일). 그 예약은 퇴실 예정일 + 3개월에 연락처가 지워집니다. SYSTEM OWNER에게 알려 주십시오.</p>` : "");
  function gPhone(n, src) {
    const S = { resv: "예약표", clean: "청소표", manual: "직접" };
    return `<span class="gph"><a class="gtel" href="${esc(OPS.Guest.tel(n))}" data-noi18n>${esc(OPS.Guest.show(n))}</a><a class="btn sm" href="${esc(OPS.Guest.sms(n, G_NOTE))}" aria-label="문자 보내기">문자</a><span class="w" style="display:inline">${esc(S[src] || "")}</span></span>`;
  }
  // [web] 2026-12-11 [입실](현황판 객실 판 ② · 대표 답 2026-12-09 14:33 UTC "호수에 입실 을 눌러 체크인 완료 진행", 결정 157):
  //   오늘 들어올 방(입실 · 퇴실→입실은 퇴실 처리 뒤)에서 프론트가 1번 → 판이 "투숙 중"(+ 프론트 화면에 성함). 잘못 눌렀으면 [입실 취소](되돌리기 결정 35).
  //   저장 = 그날 roomSvc ci(누가 · 언제). 서버 규칙 0054가 키핑 · 시설의 저장을 막는다(0054 운영 적용 전에는 화면이 막음)
  const ciCan = () => (st.role === "FO" || OPS.isMgr(st.role)) && st.rdate === OPS.ymd(Date.now());
  function ciBox(id, s) {
    if (!ciCan() || !s || !s.stay || s.ask) return "";
    const ci = ciOf(id), p = roomPhase(id, s), arrive = s.stay === "입실" || s.stay === "퇴실·입실";   // 2026-12-18 결정 284: 판정은 roomPhase 한 곳
    if (ci) return `<div class="cibox ok" role="status"><b>✓ 입실</b> <span data-noi18n>${esc(tAt(ci))}</span> · 판에 "투숙 중"으로 보입니다 <button type="button" class="btn sm" data-cido="0" data-id="${esc(id)}">입실 취소</button></div>`;
    if (!arrive || p === "noshow") return "";
    if (p === "due") return `<div class="cibox"><span>오늘 들어올 손님이 있습니다. 나가는 손님의 퇴실 처리가 끝나면 [입실]을 누를 수 있습니다.</span></div>`;
    return `<div class="cibox"><button type="button" class="btn main" data-cido="1" data-id="${esc(id)}">입실</button><span>입실 대기 — 손님이 오면 [입실]을 누르세요 → 판에 "투숙 중" · 성함이 보입니다.</span></div>`;
  }
  // [web] 2026-12-18 결정 286 = 가: 06:00 전까지는 어제 날짜의 입실 줄도 [입실] · [노쇼](자정 넘어 도착 · 다음 날 아침 노쇼 처리). 그 뒤 남은 줄은 "확인 필요"로만
  const ARR_NIGHT_END = 6;
  const arrYd = () => OPS.Rooms.addDays(OPS.ymd(Date.now()), -1);
  const arrNight = () => new Date().getHours() < ARR_NIGHT_END;
  const svcOn = date => date === st.rdate ? st.svc : date === arrYd() && st.rdate === OPS.ymd(Date.now()) ? (st.svcPrev || {}) : null;
  async function ciDo(id, on, date) {
    if (!ciCan()) return;
    const T = date || st.rdate, M = svcOn(T);
    if (!M || (T !== st.rdate && !arrNight())) { flash("어제 입실 줄은 06:00 전까지만 처리합니다 — 지금은 객실 창 · 예약표에서 확인하세요."); return; }
    const S = OPS.Svc, a = actor(), cur = M[id] || null, r = boardM().rooms[id], no = r ? rLabel(r) + "호 " : "";
    try {
      const doc = on ? await S.checkin(T, id, cur, a) : await S.uncheckin(T, id, cur, a);
      if (doc) M[id] = doc;
      flash(on ? `✓ ${no}입실 — 판에 투숙 중으로 바뀌었습니다.` : `${no}입실을 취소했습니다 — 판에 다시 "공실 · 입실 대기"로 보입니다.`);
      if (OPS.Guest && OPS.Guest.clear) OPS.Guest.clear();
      if ($("dlg").open && st.openRoomId === id) openRoom(id, true);
      render();
    } catch (e) { flash("입실을 저장하지 못했습니다: " + ((e && e.message) || e)); }
  }
  // [web] 2026-12-18 결정 288 = 가(DB 규칙 0073): [노쇼] 1번 + 확인 1번 · [노쇼 취소]로 되돌림. 서버가 손님 정보 노쇼 시각으로 옮겨 적고(연락처 3개월 · 이름 1년 삭제 기준), 감사 기록이 남는다
  async function nsDo(id, on, date) {
    if (!ciCan()) return;
    const T = date || st.rdate, M = svcOn(T);
    if (!M || (T !== st.rdate && !arrNight())) { flash("어제 입실 줄은 06:00 전까지만 처리합니다 — 지금은 객실 창 · 예약표에서 확인하세요."); return; }
    const S = OPS.Svc, a = actor(), cur = M[id] || null, r = boardM().rooms[id], no = r ? rLabel(r) + "호 " : "";
    if (on && !confirm(`${no}노쇼로 처리합니다. 판에 "공실 · 노쇼"로 보이고, 손님 연락처는 3개월 · 성함 · 예약번호는 1년 뒤 자동으로 지워집니다. [노쇼 취소]로 되돌릴 수 있습니다.`)) return;
    try {
      const doc = on ? await S.noshow(T, id, cur, a) : await S.unnoshow(T, id, cur, a);
      if (doc) M[id] = doc;
      flash(on ? `${no}노쇼 처리 — 판에 "공실 · 노쇼". 다시 팔지는 예약표에서 정합니다.` : `${no}노쇼를 취소했습니다 — 다시 입실 대기입니다.`);
      if (OPS.Guest && OPS.Guest.clear) OPS.Guest.clear();
      render();
    } catch (e) { flash("노쇼를 저장하지 못했습니다: " + ((e && e.message) || e)); }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button[data-cido],button[data-nsdo]"); if (!b) return; e.preventDefault();
    if (b.dataset.cido != null) ciDo(b.dataset.id, b.dataset.cido === "1", b.dataset.date || "");
    else nsDo(b.dataset.id, b.dataset.nsdo === "1", b.dataset.date || "");
  });
  // ---------- 「오늘 입실」 목록(2026-12-18 대표 결정 284, 설계 docs/금일입실-284-설계메모.md 2 · 4 · 4-1장) ----------
  //   들어가는 곳: 현황판 [입실 예정] 숫자 → 판을 입실 예정으로 거를 때 판 위에 이 카드(새 메뉴 없음). 프론트 · 관리 · OWNER, 오늘 날짜만(ciCan).
  //   줄 = 호수 · 성함(장부 볼 사람만 — 0028 · 0050, 공용 PIN은 빈칸) · 박수 · 플랫폼 · 방 준비 · 윙스 대조 표시 · [입실](svc.checkin, 기존 data-cido).
  //   [노쇼] = 질문 288 = 가(DB 규칙 0073, 서버가 손님 정보 노쇼 시각으로 옮겨 적음). 결제 · 신분증은 윙스에서(OPS에 저장 안 함).
  //   윙스 대조: 파일을 이 기기 화면 안에서만 읽고(js/settle/sdb.js readWings) settle/db-recon.js compare로 맞춘다. 서버 저장 없음(결정 126 = 가),
  //   이 탭 sessionStorage에 방마다 맞음/다름 글(날짜 · 박수 · 호수 · 상태 · 플랫폼 — 성함 · 예약번호 없음)과 올린 시각만. 기준 = 예약표(Ops 10기 2026-12-18) → 다르면 "윙스 확인".
  const AR_WK = "opsArrWings:";
  // 고칠 곳 문구(한 곳 — Ops 10기 2026-12-18, 대표 답 "윙스는 자동연동 … 객실 배정만 사람이 수기로 / 1. 예약표시트에 배정을한다 > 윙스에 객실 배정 마무리"):
  //   예약의 존재 · 날짜 · 박수는 윙스가 자동이라 맞을 가능성이 높고, 객실 배정은 예약표가 먼저다. 칸마다 다른 문구, 모르는 칸은 other
  const ARR_FIX = { wonly: "예약표에 아직 배정 안 됨 — 예약표에 적기", lonly: "윙스에 없는 예약 — 취소 · 오기 확인", date: "예약표 확인", room: "윙스 객실 배정 확인",
    pre: "윙스 배정 전", other: "다름 — 예약표 · 윙스 중 맞는 쪽 확인" };
  const ARR_FIELD = { "입실일": "date", "퇴실일": "date", "박수": "date", "호수": "room" };
  const arrWings = () => { try { const v = JSON.parse(sessionStorage.getItem(AR_WK + st.rdate) || "null"); return v && v.marks ? v : null; } catch (e) { return null; } };
  const arrAge = ms => { const m = Math.max(0, Math.floor((Date.now() - ms) / 60000)); return m < 1 ? "방금" : m < 60 ? m + "분 전" : Math.floor(m / 60) + "시간 " + (m % 60) + "분 전"; };
  function arrGuests() {
    if (!OPS.Guest || !OPS.Guest.recon || OPS.Guest.off()) return null;
    const G = OPS.Guest.recon(arrYd() < st.rdate ? arrYd() : st.rdate, st.rdate);   // 어제 입실 줄(결정 286)도 같은 한 번에
    if (!G || G.err) return G;
    const map = {}; (G.rows || []).forEach(g => { if (g.state === "gone") return; const k = g.room + "|" + g.ci; if (!map[k] || map[k].state === "noshow") map[k] = g; });
    return Object.assign({ map }, G);
  }
  function arrList(K) {
    const M = boardM(), xs = new Map(); svcRows().forEach(x => xs.set(x.id, x));
    const bi = b => { const i = M.buildings.findIndex(z => z.id === b); return i < 0 ? 99 : i; };
    return Array.from(K.sets["c-in"] || []).filter(inRb).map(id => {
      const s = roomState(id, st.rdate), x = xs.get(id), bs = boardSt(id, s, x), r = M.rooms[id];
      return { id, r, s, x, bs, p: bs && bs.p, date: st.rdate };
    }).filter(o => o.r && o.p).sort((a, b) => bi(a.r.b) - bi(b.r.b) || +a.r.no - +b.r.no);
  }
  // 어제 입실인데 [입실] · [노쇼]가 없는 방(결정 286 = 가). 오늘 화면에서만. 판정은 roomPhase 규칙과 같게(어제 객실 기록 st.svcPrev)
  function arrYesterday() {
    if (st.rdate !== OPS.ymd(Date.now())) return [];
    const M = boardM(), yd = arrYd(), P = st.svcPrev || {};
    return Object.keys(M.rooms).filter(inRb).map(id => {
      const s = roomState(id, yd); if (!s || !(s.stay === "입실" || s.stay === "퇴실·입실") || s.ask) return null;
      const d = P[id] || {}; if (d.ci || d.ns || (s.stay === "퇴실·입실" && !d.co)) return null;
      return { id, r: M.rooms[id], s, p: "arrive", date: yd, yd: true };
    }).filter(o => o && o.r).sort((a, b) => +a.r.no - +b.r.no);
  }
  // 윙스 대조 권장 시각(결정 285 = 가): 설정 한 곳(settings.main.wingsAt, 없으면 기본). 지난 시각 뒤 아직 안 올렸으면 목록 위에 안내
  const ARR_WINGS_AT = ["14:00", "18:00", "22:30"];
  function arrWingsDue(W) {
    if (st.rdate !== OPS.ymd(Date.now())) return "";
    const L = ((st.settings && Array.isArray(st.settings.wingsAt) && st.settings.wingsAt.length ? st.settings.wingsAt : ARR_WINGS_AT)).filter(t => /^\d{2}:\d{2}$/.test(t)).sort();
    const now = new Date(), hm2 = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    const last = L.filter(t => t <= hm2).pop(); if (!last) return "";
    const at = new Date(now); at.setHours(+last.slice(0, 2), +last.slice(3), 0, 0);
    return W && W.at >= at.getTime() ? "" : last;
  }
  const ARR_DONE = new Set(["in", "noshow"]);
  function arrRow(o, K, G, W) {
    const g = G && G.map && G.map[o.id + "|" + o.date], nm = g && G.full && OPS.Guest.can() ? g.name || "" : "";
    const sp = staySpan(o.id, o.date), nights = g && g.nights != null ? +g.nights : sp ? OPS.Stays.dayN(sp.co) - OPS.Stays.dayN(sp.start) : null;
    const meta = [nights != null ? nights + "박" : "", g && g.platform ? g.platform : ""].filter(Boolean).join(" · ");
    const defect = !o.yd && K.sets["o-indefect"] && K.sets["o-indefect"].has(o.id);
    const rd = o.yd ? ["어제 입실", "wait"] : o.p === "due" ? ["퇴실 처리 전", "wait"] : defect ? ["시설 하자", "hot"] : o.bs.ready ? ["입실 가능", "ok"] : ["청소 · 인스펙 중", "wait"];
    const wm = W && !o.yd && W.marks[o.id], wHtml = !W || o.yd ? "" : wm && wm.ok ? `<span class="arr-w ok" title="윙스와 맞음">✓ 윙스</span>`
      : wm && wm.pre ? `<span class="arr-w un">${esc(ARR_FIX.pre)}</span>`
      : wm ? `<span class="arr-w no"><b>⚠ ${esc(wm.fix)}</b>${wm.t ? `<small>${esc(wm.t)}</small>` : ""}</span>` : `<span class="arr-w un">윙스 확인 전</span>`;
    const doc = (svcOn(o.date) || {})[o.id] || {}, ci = doc.ci, nsd = doc.ns, da = o.yd ? ` data-date="${esc(o.date)}"` : "", ok = !o.yd || arrNight();
    const act = o.p === "in" ? `<span class="arr-ok">✓ 입실 <span data-noi18n>${esc(tAt(ci))}</span></span><button type="button" class="btn sm" data-cido="0" data-id="${esc(o.id)}"${da}>입실 취소</button>`
      : o.p === "noshow" ? `<span class="arr-ns">노쇼 <span data-noi18n>${esc(tAt(nsd))}</span></span><button type="button" class="btn sm" data-nsdo="0" data-id="${esc(o.id)}"${da}>노쇼 취소</button>`
      : o.p === "due" ? `<span class="sub arr-wait">퇴실 처리 뒤 [입실]</span>`
      : !ok ? `<span class="sub arr-wait">확인 필요 — 객실 창 · 예약표</span>`
      : `<button type="button" class="btn main" data-cido="1" data-id="${esc(o.id)}"${da} aria-label="${esc(rLabel(o.r))}호 입실">입실</button><button type="button" class="btn sm" data-nsdo="1" data-id="${esc(o.id)}"${da} aria-label="${esc(rLabel(o.r))}호 노쇼">노쇼</button>`;
    return `<div class="arr-r p-${o.p}" role="listitem">
      <button type="button" class="arr-no" data-room="${esc(o.id)}" aria-label="${esc(rLabel(o.r))}호 객실 창 열기">${esc(rLabel(o.r))}</button>
      <span class="arr-nm" data-noi18n>${nm ? esc(nm) : `<span class="sub">${G && G.full === false ? "성함은 개인 계정에서" : "—"}</span>`}</span>
      <span class="arr-mt">${esc(meta || "—")}</span>
      <span class="arr-rd t-${rd[1]}">${esc(rd[0])}</span>
      ${wHtml}
      <span class="arr-act">${act}</span>
    </div>`;
  }
  // 들어가는 곳: [입실 예정]으로 거를 때 + 06:00 전 어제 입실 처리가 남았으면 거르지 않아도 판 위에(결정 286 — 오늘 입실이 0이어도 닿게). 06:00 뒤 "확인 필요"는 [입실 예정] 카드 안 + 업무방 05:30 자동 글(B 0079)
  function arrCard(K) {
    if (!ciCan() || !K) return "";
    const L = arrList(K), G = arrGuests(), W = arrWings(), Y = arrYesterday(), due = arrWingsDue(W);
    const todo = L.filter(o => !ARR_DONE.has(o.p)), done = L.filter(o => ARR_DONE.has(o.p));
    const r = st.resvSync, ok = r && r.last_ok_at ? Date.parse(r.last_ok_at) : 0;
    const rv = ok ? `예약표 <b>${arrAge(ok)}</b> 반영` : "예약표 반영 시각 모름";
    const wv = W ? `윙스 <b data-noi18n>${esc(hm(W.at))}</b> 올림(${W.kind === "today" ? "금일입실" : "전체 고객 목록"}) · 다름 <b>${W.diff}</b>${W.unT && W.unT.length ? ` · 배정 안 된 오늘 입실 <b>${W.unT.length}</b>` : ""}` : "윙스 대조 전";
    const gErr = G && G.err ? `<p class="sub">${esc(G.err)} — 성함 · 박수 없이 객실만 보입니다.</p>` : "";
    return `<section class="card arrcard" aria-labelledby="arrH">
      <div class="arrh"><h3 id="arrH">오늘 입실 <b>${L.length}</b>실 · 남음 <b>${todo.length}</b></h3>
        <label class="btn sm arrup">윙스 파일 올리기<input type="file" id="arrWf" accept=".xlsx,.xls" hidden></label></div>
      <p class="sub arrsync" role="status">${rv} · ${wv}</p>
      ${due ? `<div class="arrdue" role="status"><b>윙스 대조 시각입니다(${esc(due)})</b> — 윙스에서 금일입실 보고서를 받아 [윙스 파일 올리기]</div>` : ""}
      <p class="sub arrhint">손님이 오면 [입실], 오지 않으면 [노쇼] → 판에 바로 반영. 결제 · 신분증은 윙스에서. 윙스 파일 = 금일입실 보고서 · 전체 고객 목록 둘 다 됩니다(파일은 이 화면에서만 읽고 저장하지 않음).</p>
      ${W && W.unT && W.unT.length ? `<div class="arrun" role="alert"><b>배정 안 된 오늘 입실 ${W.unT.length}건</b> — 윙스에는 있고 예약표에 없음 → ${esc(ARR_FIX.wonly)}<p class="sub" data-noi18n>${esc(W.unT.join(", "))}</p></div>` : ""}
      ${gErr}
      ${Y.length ? (arrNight()
        ? `<div class="arryd"><h4>어제 입실 · 자정 넘어 도착 ${Y.length}실 <span class="sub">06:00까지 [입실] · [노쇼]</span></h4><div class="arrlist" role="list">${Y.map(o => arrRow(o, K, G, W)).join("")}</div></div>`
        : `<div class="arrun" role="alert"><b>어제 입실 처리 안 된 방 ${Y.length}실 — 확인 필요</b> → 객실 창 · 예약표에서 확인하세요<p class="sub">${Y.map(o => `<button type="button" class="lnk" data-room="${esc(o.id)}">${esc(rLabel(o.r))}</button>`).join(" · ")}</p></div>`) : ""}
      <div class="arrlist" role="list">${todo.length ? todo.map(o => arrRow(o, K, G, W)).join("") : `<p class="sub">남은 입실이 없습니다.</p>`}</div>
      ${done.length ? `<details class="arrdone"><summary>처리함 ${done.length}</summary><div class="arrlist" role="list">${done.map(o => arrRow(o, K, G, W)).join("")}</div></details>` : ""}
      ${W && W.wonlyT && W.wonlyT.length ? `<details class="arrwonly"><summary>윙스에만 있는 다른 날 예약 ${W.wonlyT.length}건 — ${esc(ARR_FIX.wonly)}</summary><p class="sub" data-noi18n>${esc(W.wonlyT.join(", "))}</p></details>` : ""}
      <div class="arrmiss"><button type="button" class="btn sm" data-arrmiss="1">목록에 없는 손님</button></div>
    </section>`;
  }
  // 윙스 객실번호가 빈 줄(사람이 윙스에 객실 배정을 옮기기 전) — readWings는 이 줄을 버리므로 따로 읽는다. 예약번호 · 입실일 · 퇴실일만(성함 · 금액 · 전화 안 읽음)
  function arrWingsNoRoom(wb, SDB) {
    const X = window.XLSX, ws = wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    const H = { res: ["예약번호", "Rsvn No"], room: ["객실번호", "Room No"], ci: ["입실일자", "Arr Date"], co: ["퇴실일자", "Dep Date"] };
    const t = v => (v == null ? "" : String(v)).trim();
    const iso = v => typeof v === "number" && v > 2e4 && v < 8e4 ? SDB.isoOfSerial(v) : (m => m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null)(t(v).match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/));
    for (let i = 0; i < Math.min(aoa.length, 15); i++) {
      const r = (aoa[i] || []).map(t), c = k => r.findIndex(x => H[k].includes(x));
      if (c("res") < 0 || c("room") < 0 || c("ci") < 0) continue;
      const C = { res: c("res"), room: c("room"), ci: c("ci"), co: c("co") };
      return aoa.slice(i + 1).map(x => x || []).filter(x => t(x[C.res]) && !t(x[C.room]).replace(/\D/g, ""))
        .map(x => ({ resNo: t(x[C.res]), ci: iso(x[C.ci]), co: iso(x[C.co]) })).filter(w => w.ci && w.co);
    }
    return [];
  }
  // 윙스 파일 → 오늘 입실 · 오늘 묵는 줄만 대조. 기준 = 예약표(OPS 목록 = 예약표 연동, 결정 239)
  async function arrWingsLoad(f) {
    const T = st.rdate, dN = OPS.Stays.dayN, R = window.SettleDbRecon, SDB = OPS.Settle && OPS.Settle.sdb;
    if (!R || !SDB) { flash("윙스 대조 도구를 불러오지 못했습니다. 화면을 새로 고친 뒤 다시 올려 주십시오."); return; }
    try {
      await OPS.Rooms.need("xlsx");
      const wb = window.XLSX.read(await f.arrayBuffer(), { type: "array" });
      const rd = SDB.readWings(wb);
      if (rd.error) { flash(rd.error); return; }
      const live = (ci, co) => ci === T || (ci < T && co > T);
      const Wf = rd.rows.filter(w => live(w.ci, w.co)), pre = arrWingsNoRoom(wb, SDB).filter(w => live(w.ci, w.co));   // pre = 윙스 객실번호 빈칸(배정 전)
      if (!Wf.length && !pre.length) { flash(`윙스 파일에 ${T.slice(5).replace("-", "/")} 입실 · 투숙 예약이 없습니다. 날짜를 확인해 주십시오.`); return; }
      const kind = Wf.concat(pre).every(w => w.ci === T) ? "today" : "all";
      const day = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
      let lo = Wf.concat(pre).map(w => w.ci).sort()[0]; const min = day(T, -62);
      if (lo < min) lo = min;
      const Lr = [];
      for (let a = lo; a <= T;) { const b0 = day(a, 30), b = b0 < T ? b0 : T; const d = await OPS.Guest.reconNow(a, b); Lr.push(...d.rows); a = day(b, 1); }   // 서버는 한 번에 62일 · 5000줄 → 31일씩
      const Lf = Lr.filter(g => g.state !== "gone" && live(g.ci, g.out));
      const res = R.compare(Wf, Lf);
      const k4 = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(-4);
      const preHit = l => pre.find(w => w.ci === l.ci && k4(w.resNo) && k4(w.resNo) === (l.resLast4 || k4(l.resKey)));
      const marks = {}, bad = new Set(), unT = [];
      const put = (id, fix, t) => { const m = marks[id]; marks[id] = m && m.fix ? { fix: m.fix === fix ? fix : ARR_FIX.other, t: [m.t, t].filter(Boolean).join(" / ") } : { fix, t }; };
      res.probs.forEach(p => {
        if (p.li < 0) { if (p.ci === T) unT.push(p.room); return; }   // 윙스에만(예약표에 아직 배정 안 됨)
        const l = Lf[p.li]; bad.add(p.li);
        if (p.wi < 0) { if (preHit(l)) { marks[l.room] = { pre: 1 }; return; } put(l.room, ARR_FIX.lonly, ""); return; }
        p.lines.forEach(x => put(l.room, ARR_FIX[ARR_FIELD[x.f]] || ARR_FIX.other, `${x.f} 예약표 ${x.s} · 윙스 ${x.w}`));
      });
      Lf.forEach((g, i) => {
        if (bad.has(i) || marks[g.room]) return;
        if (res.from && g.ci >= res.from && g.ci <= res.to) { if (g.state !== "noshow") marks[g.room] = { ok: 1 }; }   // 짝 맞고 다른 칸 없음
        else if (preHit(g)) marks[g.room] = { pre: 1 };   // 윙스 파일 입실일 범위 밖이지만 객실 배정 전 줄로 있음
      });
      // 객실 배정 전 윙스 줄이 예약표에도 없으면 = 배정 안 된 오늘 입실(호수 모름 → 예약번호 뒤 4자리로만 보임)
      pre.filter(w => w.ci === T && !Lf.some(l => l.ci === w.ci && k4(w.resNo) && (l.resLast4 || k4(l.resKey)) === k4(w.resNo))).forEach(w => unT.push("호수 없음 · 예약번호 …" + k4(w.resNo)));
      const wonlyT = res.probs.filter(p => p.li < 0 && p.ci !== T).map(p => p.room + " " + R.md(p.ci));
      const W = { at: Date.now(), kind, n: Wf.length + pre.length, diff: Object.values(marks).filter(m => m.fix).length, unT, wonlyT, marks };
      try { sessionStorage.setItem(AR_WK + T, JSON.stringify(W)); } catch (e) {}
      if (OPS.Audit) OPS.Audit.note("wings_check", { kind: "arrivals-" + kind, rows: W.n, n: W.diff + unT.length });
      flash(`윙스 대조 끝 — ${unT.length ? `배정 안 된 오늘 입실 ${unT.length}건 · ` : ""}다름 ${W.diff}건${W.diff || unT.length ? " → ⚠ 줄의 문구대로 확인하세요" : " · 모두 맞습니다"}`);
      render();
    } catch (e) { flash("윙스 파일을 읽지 못했습니다: " + ((e && e.message) || e)); }
  }
  document.addEventListener("change", e => { const t = e.target; if (t && t.id === "arrWf" && t.files && t.files[0]) { const f = t.files[0]; t.value = ""; arrWingsLoad(f); } });
  // [목록에 없는 손님](Ops 10기 2026-12-18, 결정 239): OPS에 직접 넣지 않는다 — 예약표에 먼저. 하루에 몇 번 빠졌는지 세려고 건수만 감사 기록
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button[data-arrmiss]"); if (!b) return; e.preventDefault();
    if (OPS.Audit) OPS.Audit.note("arrival_missing", { kind: "arrivals", n: 1 });
    flash("목록에 없는 손님 — 예약표에 먼저 적으세요 → 10분 안에 OPS 「오늘 입실」에 나옵니다. 그다음 [입실]을 누르세요.");
  });
  function guestBox(id) {
    if (!OPS.Guest || !OPS.Guest.can()) return stayOnlyBox(id);
    const x = OPS.Guest.peek(id, st.rdate);
    const head = `<h4>예약자 정보</h4><p class="sub gsub">${stayWhen()} · 성함 · 연락처는 프론트 · 관리만 봄 · 퇴실 1년(연락처 3개월) 뒤 자동 삭제</p>`;
    if (!x) return `<div class="gsbox" id="gBox">${head}<p class="w">불러오는 중…</p>${stayRows(id, st.rdate, staySpan(id, st.rdate))}</div>`;
    if (x.err) return `<div class="gsbox" id="gBox">${head}<p class="w">${esc(x.err)}</p>${stayRows(id, st.rdate, staySpan(id, st.rdate))}</div>`;
    const r = x.row, sp0 = staySpan(id, st.rdate);
    const sp = r ? Object.assign({}, sp0 && sp0.start === r.ci ? sp0 : {}, { start: r.ci, co: r.out }) : sp0;
    const sr = stayRows(id, st.rdate, sp);
    if (st.gEdit === id && sp) {
      const ph = r ? [r.phone1, r.phone2] : [];
      return `<div class="gsbox" id="gBox">${head}<form id="gForm" data-id="${esc(id)}" data-ci="${esc(sp.start)}" data-out="${esc(sp.co)}" data-ver="${r ? esc(String(r.version)) : ""}">
        <label>예약자명<input id="gName" maxlength="60" autocomplete="off" value="${esc((r && r.name) || "")}" data-noi18n></label>
        <label>예약번호<input id="gRes" maxlength="40" autocomplete="off" value="${esc((r && r.resNo) || "")}" data-noi18n></label>
        <label>연락처(주)<input id="gP1" inputmode="tel" maxlength="20" autocomplete="off" value="${esc(ph[0] || "")}" data-noi18n></label>
        <label>연락처(보조)<input id="gP2" inputmode="tel" maxlength="20" autocomplete="off" value="${esc(ph[1] || "")}" data-noi18n></label>
        <p class="sub">${esc(dLabel(sp.start))} 입실 → ${esc(dLabel(sp.co))} 퇴실 예약에 저장합니다. 업무 · 인수인계 · 비고에는 옮겨 적지 않습니다.</p>
        <div class="acts"><button class="btn main" type="submit">저장</button><button type="button" class="btn" data-gcancel="1">취소</button></div></form></div>`;
    }
    if (!r) return `<div class="gsbox" id="gBox">${head}${gStaleLine()}<p class="w">이 날짜 예약자 정보 없음${sp ? "" : " · 투숙 날짜가 없어 적을 수 없습니다"}</p>${sr}${sp ? `<button type="button" class="btn sm" data-gedit="${esc(id)}">적기</button>${invBtn(id, sp)}` : ""}</div>`;
    const ph = [[r.phone1, r.phone1Src], [r.phone2, r.phone2Src]].filter(z => z[0]);
    // [web] 2026-12-16 Ops 9기(#404 가드를 객실 창 · 재실 안내에도): 한 방 · 같은 날 손님 줄이 둘 이상이면 이름 · 번호 · 연락처를 보이지 않는다(틀린 손님에게 연락 방지)
    const dupLine = guestDup(id) ? `<p class="rhwarn" role="alert">이 방에 이 날짜 예약자 줄이 여러 건 있어 어느 손님인지 알 수 없습니다 — 예약표에서 확인해 주세요.</p>` : "";   // [web] 2026-12-14 Ops 6기 대표 지적(예약자 이름이 다른 방)
    const mvLine = r.movedFrom ? `<p class="rhwarn" role="status">예약표와 다름 — OPS에서 ${esc(r.movedFrom.split("-").pop())}호에서 옮긴 손님입니다. 예약표도 이 방으로 고쳐 주세요(고치면 이 줄이 사라집니다).</p>` : "";   // [web] 2026-12-11 결정 158 = 가
    return `<div class="gsbox" id="gBox">${head}${gStaleLine()}${dupLine}${mvLine}
      ${dupLine ? `<div class="gl gdup"><span class="gk">예약자</span><b>${GUEST_DUP}</b></div>` : `<div class="gl"><span class="gk">예약자</span><b data-noi18n>${esc(r.name || "—")}</b></div>
      <div class="gl"><span class="gk">예약번호</span><span data-noi18n>${esc(r.resNo || "—")}</span></div>
      <div class="gl"><span class="gk">연락처</span><span class="gv">${ph.length ? ph.map(z => gPhone(z[0], z[1])).join("") : `<span class="w" style="display:inline">${r.checkedOut ? "퇴실 처리 뒤 기한이 지나 지웠거나 " : ""}없음</span>`}</span></div>${r.msgId ? `
      <div class="gl gmsg"><span class="gk">메신저</span><span class="gv" data-noi18n>${esc(r.msgKind || "")} · ${esc(r.msgId)}</span></div>` : ""}`}
      ${sr}
      <button type="button" class="btn sm" data-gedit="${esc(id)}">고치기</button>${invBtn(id, sp)}</div>`;
  }
  // [web] 2026-12-15 [인보이스](결정 251~256, web/invoice.js): 이 방 · 이 날짜 예약자 정보로 채운 인보이스 창. 프론트 · 관리 · OWNER 개인 계정만(254)
  function invBtn(id, sp) {
    const X = window.OPS_INV, M = boardM(), rm = M && M.rooms[id];
    return X && X.btn ? X.btn(id, sp, { no: rm ? rm.no : "", type: (rm && rm.type) || "", date: st.rdate }) : "";
  }
  // [web] 2026-12-08 「최근 내 기록 [되돌리기]」 자리(web/mine.js가 채움). 서버 함수(0047)가 없거나 공용 계정이면 빈 글자
  const mineRoom = rid => { const M = boardM(), r = M && M.rooms[rid]; return r ? (multiB() && r.building ? r.building + " " : "") + r.no + "호" : ""; };
  // [web] 2026-12-09 「감사 로그」(web/auditlog.js)가 객실 번호(main-1201)를 "본관 1201호"로 읽을 때 쓰는 이름 · 동 목록(이름은 객실 정보 한 곳)
  window.OPS_ROOMS = { name: mineRoom, blds: () => ((boardM() || {}).buildings || []).map(x => ({ id: x.id, name: x.name })) };
  const mineHtml = (f, title) => { const X = window.OPS_MINE; if (!X) return ""; X.roomName = mineRoom; return X.slot(f, title); };
  function mineSlot(el, f, title) { const h = mineHtml(f, title); if (el && h) el.insertAdjacentHTML("beforeend", h); }
  function openRoom(id, refresh) {
    const M = boardM(); if (!M || !M.rooms[id]) return;
    const demo = M === DEMO;
    const r = M.rooms[id], s = roomState(id, st.rdate);
    const sameRoom = st.openRoomId === id;
    if (st.openRoomId !== id) st.gEdit = null;
    if (!refresh && st.rqRoom && st.rqRoom !== id) st.rqRoom = null;   // 다른 방 창을 새로 열면 재실 요청 칸은 닫힌 것으로 본다
    // [web] 2026-12-09 재실 요청 칸을 적는 중에 창이 다시 그려져도(내 다른 저장 · 다른 직원의 저장) 친 값 · 고른 종류 · 커서를 지킨다(목록에 있을 때와 같게)
    const keepRq = refresh && sameRoom ? (() => { const F = [...$("dlgBody").querySelectorAll(".sedit")]; if (!F.length) return null; const v = {}; F.forEach(f => f.querySelectorAll("input,select,textarea").forEach(i => { if (i.id) v[i.id] = i.type === "checkbox" ? i.checked : i.value; })); const ae = document.activeElement; return { v, focus: ae && F.some(f => f.contains(ae)) ? ae.id : "", sel: ae && "selectionStart" in ae ? [ae.selectionStart, ae.selectionEnd] : null }; })() : null;
    st.openRoomId = id; st.openId = null;
    const all = st.tasks.filter(t => OPS.Rooms.resolve(t, M) === id);
    const open = Core.sort(all.filter(t => Core.isOpen(t)));
    const svx = demo ? null : svcRows().find(y => y.id === id);   // [web] 이 객실 오늘 청소
    const since = Date.now() - 864e5;
    const ids = new Set(all.map(t => t.id)), byId = new Map(all.map(t => [t.id, t]));
    const ev = st.events.filter(e => ids.has(e.taskId) && e.at >= since && e.action !== "확인").sort((a, b) => b.at - a.at).slice(0, 20);
    const n = st.notes[id] || {};
    const keepTxt = refresh && st.noteEdit && $("noteTxt") ? $("noteTxt").value : null;
    // [web] 2026-12-04 고정 규칙을 적는 중에 화면이 다시 그려져도(다른 직원의 저장 · 시계) 고른 값 · 적던 메모를 잃지 않는다
    const cf = refresh ? $("cruleForm") : null, keepRule = cf && cf.dataset.id === id ? { mode: (cf.querySelector('input[name="crMode"]:checked') || {}).value, days: [...cf.querySelectorAll('input[name="crDay"]:checked')].map(x => x.value), chk7: $("crChk7").checked, memo: $("crMemo").value, from: $("crFrom").value, to: $("crTo").value, foc: document.activeElement && document.activeElement.id === "crMemo" } : null;
    // [web] 2026-12-08 레이트 · 우선 준비 칸에 시각을 치는 중에 창이 다시 그려져도(안내 글이 사라질 때 · 다른 직원의 저장) 친 글자 · 커서를 잃지 않는다.
    //   전에는 친 시각이 지워져 빈 칸으로 [우선 준비]를 누르면 "우선 해제"가 저장됐다. 그 칸의 저장 값이 바뀌었으면(내 저장 · 다른 직원의 저장) 새 값을 보여 준다.
    const keepLt = refresh && sameRoom ? [...$("dlgBody").querySelectorAll(".lt[data-k]")].map(w => { const t = w.querySelector(".tpkt"); return t ? { k: w.dataset.k, sv: w.dataset.sv, v: t.value, foc: document.activeElement === t, a: t.selectionStart, b: t.selectionEnd } : null; }).filter(Boolean) : [];
    const canEdit = d => st.role === d && !demo;
    if (!$("dlg").open) st.rhRoom = null;   // 객실 창을 새로 열면 객실 이력의 거르기 · 더 보기는 처음으로
    const pl = !demo && pastLock();   // [web] 2026-12-09 결정 96: 이틀 전 날짜에서 연 방 창 = 그날 기록 단추(연박 확정 · 청소 단계 · 요청 · VIP · 고정 규칙 · 예약 추가) 없음
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>
      ${demo ? `<p class="demo">예시 객실입니다. 실제 객실을 등록하면 이 자리에 그 객실 정보가 나옵니다.</p>` : ""}
      <h3>${multiB() ? esc(r.building) + " " : ""}${esc(r.no)}호 <span class="meta" style="font-weight:400">${esc(r.type || "")}${r.dong ? " · " + esc(r.dong) + "동" : ""}</span></h3>
      <div class="rs">${s && s.stay ? (s.ask ? `<span class="chip warn">확인 필요</span>` : `<span class="chip ${STAY_CLS[s.stay] || ""}">${esc(stayName(s.stay))}</span>${!demo && outVac(id, s) ? `<span class="chip free">${esc(nightLbl())} · 들어올 예약 없음</span>` : ""}`) : ""}${s && s.clean && !svx && !s.ask ? `${kindChip(s.clean)}${s.cleanFromSheet || !KIND_CLS[s.clean] ? "" : `<span class="w" style="display:inline">예상</span>`}` : ""}${s && s.flags && s.flags.length ? s.flags.map(f => `<span class="chip warn">${esc(f)}</span>`).join("") : ""}</div>
      ${pl ? pastNote() : demo ? "" : stayFixBox(id, s)}
      ${pl || demo ? "" : ciBox(id, s)}
      ${demo ? "" : guestBox(id)}
      <div class="acts">
        ${!demo ? `<button type="button" class="btn" id="roomNew">이 객실로 보내기</button>` : ""}
        ${tpSee() && !demo ? `<button type="button" class="btn" id="roomTpl">안내 보내기</button>` : ""}
        ${(st.role === "FO" || OPS.isMgr(st.role)) && !demo && !pl ? `<p class="resvonly" role="note">${esc(ADD_RESV_NOTE)}</p>` : ""}
      </div>
      ${demo || pl ? "" : roomStepper(svx, r)}
      ${demo ? "" : oooBox(id) + (pl ? "" : vipBox(id) + ruleBox(id, svx))}
      <h4>열린 업무 <span class="c">${open.length}</span>${open.length ? ` <button type="button" class="lnk" data-tab="work" style="font-weight:600">처리 대기에서 처리</button>` : ""}</h4>
      ${open.length ? `<div class="list">${open.map(t => { const nd = Core.needsAck(t, st.role), rc = readChip(t, st.events); return `<div class="task ${t.priority === "긴급" ? "hot" : ""} ${nd ? "need" : ""}" tabindex="0" data-open="${esc(t.id)}"><span class="t">${nd ? `<span class="unread">확인 필요</span> ` : ""}<span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${esc(t.title)}</span><span class="meta">${esc(OPS.kindName(t.kind))} · ${route(t)} · ${esc(t.status)} · ${esc(ago(t.createdAt))}${Core.isOverdue(t) ? ` · <span class="late">기한 초과</span>` : ""}${rc ? " · " + rc : ""}</span></div>`; }).join("")}</div>` : `<div class="w">열린 업무가 없습니다.</div>`}
      ${demo ? "" : roomHistory(id)}
      <h4>부서별 비고</h4>
      <div class="notes">${NOTE_DEPTS.map(d => { const x = n[d] || {}; const editing = st.noteEdit === d && canEdit(d);
        return `<div class="note ${canEdit(d) ? "mine" : ""}"><div class="nh"><b>${esc(OPS.deptName(d))}</b>${x.at ? `<span class="w" style="display:inline"> · ${esc(whoLine(Object.assign({ role: d }, x)))}</span>` : ""}${canEdit(d) && !editing ? `<button type="button" class="lnk" data-note-edit="${d}">${x.text ? "수정" : "쓰기"}</button>` : ""}</div>
        ${editing ? `<form id="noteForm" data-dept="${d}"><textarea id="noteTxt" maxlength="1000" rows="4">${esc(keepTxt != null ? keepTxt : x.text || "")}</textarea><div class="acts" style="margin:6px 0 0"><button class="btn main" type="submit">저장</button><button type="button" class="btn" data-note-cancel="1">취소</button></div></form>`
          : `<div class="nt">${x.text ? esc(x.text) : `<span class="w">비어 있음</span>`}</div>`}</div>`; }).join("")}</div>
      <p class="sub nguide">세 부서 모두 볼 수 있고, 각 부서는 자기 칸만 고칠 수 있습니다. 카드번호·비밀번호는 자동으로 가려집니다. 투숙객 이름·연락처는 적지 마십시오.</p>
      <h4>인수인계 정리 <span class="sub" style="font-weight:400">최근 24시간</span></h4>
      ${ev.length ? `<ol class="tl">${ev.map(e => { const t = byId.get(e.taskId); return `<li><b>${esc(e.action)}</b> ${esc(t ? t.title : "")}${e.to && e.action !== "댓글" ? ` <span class="w" style="display:inline">${esc(e.from ? e.from + " → " : "")}${esc(e.to)}</span>` : ""}${e.note ? `<br>${esc(e.note)}` : ""}<br><span class="w">${esc(whoLine(e))}</span></li>`; }).join("")}</ol>` : `<div class="w">최근 24시간 동안 이 객실의 처리 기록이 없습니다.</div>`}`;
    if (keepLt.length) {
      tpkEnhance();   // 시간 칸을 먼저 만들어 두어야 치던 글자를 되살릴 수 있다
      keepLt.forEach(k => {
        const w = $("dlgBody").querySelector('.lt[data-k="' + k.k + '"]'), t = w && w.dataset.sv === k.sv ? w.querySelector(".tpkt") : null; if (!t) return;
        if (t.value !== k.v) { t.value = k.v; tpkType(t, !k.foc); }
        if (k.foc) { try { t.focus(); t.setSelectionRange(k.a, k.b); } catch (e) {} }
      });
    }
    if (keepRq && $("dlgBody").querySelector(".sedit")) {
      tpkEnhance();
      Object.keys(keepRq.v).forEach(k => { const i = $(k); if (!i || !i.closest("#dlgBody .sedit")) return; if (i.type === "checkbox") i.checked = keepRq.v[k]; else i.value = keepRq.v[k]; });
      if (keepRq.focus && $(keepRq.focus)) { try { const f = $(keepRq.focus); f.focus(); if (keepRq.sel && "setSelectionRange" in f) f.setSelectionRange(keepRq.sel[0], keepRq.sel[1]); } catch (e) {} }   // 커서 먼저(치는 중인 시간 칸은 다 친 것으로 보지 않는다 — 목록에 있을 때와 같음)
      $("dlgBody").querySelectorAll(".sedit input.tpk").forEach(i => { const w = tpkW(i), t = w && w.querySelector(".tpkt"); if (t && t.value) tpkType(t, document.activeElement !== t); else tpkSync(i); });
      $("dlgBody").querySelectorAll(".sedit textarea").forEach(t => { const c = /^fm-/.test(t.id) && $("fmc-" + t.id.slice(3)); if (c) c.textContent = t.value.length + " / " + RULE_MEMO_MAX + "자"; });
    }
    if (keepRule && $("cruleForm")) {
      const F = $("cruleForm");
      F.querySelectorAll('input[name="crMode"]').forEach(x => { x.checked = x.value === keepRule.mode; });
      F.querySelectorAll('input[name="crDay"]').forEach(x => { x.checked = keepRule.days.includes(x.value); });
      $("crChk7").checked = keepRule.chk7; $("crMemo").value = keepRule.memo; if ($("crCnt")) $("crCnt").textContent = keepRule.memo.length + " / " + RULE_MEMO_MAX + "자"; $("crFrom").value = keepRule.from; $("crTo").value = keepRule.to;
      $("crDays").hidden = keepRule.mode !== "days"; if ($("crChk7W")) $("crChk7W").hidden = keepRule.mode === "memo";
      if (keepRule.foc) { const m = $("crMemo"); m.focus(); try { m.setSelectionRange(m.value.length, m.value.length); } catch (e) {} }
    }
    if (!demo) mineSlot($("dlgBody"), { room: id }, "이 객실 — 최근 내 기록");   // [web] 2026-12-08 잘못 누른 것 바로 되돌리기(0039 · 0047, 서버에 없으면 안 보임)
    if (!$("dlg").open) $("dlg").showModal();
    if (st.noteEdit && $("noteTxt") && !refresh) $("noteTxt").focus();
  }
  // [web] 2026-12-09 객실 이력 세 부서 공유(대표 원문 "호수 히스토리  전체 기록 > 하우스키핑 시설 프론트 전체 공유", 결정 38 = 가 — DB 변경 없음)
  //   한 객실의 업무 · 시설 조치 · 청소 · 불출 · 분실물을 한 줄기에 시간순으로. 프론트 · 키핑 · 시설이 같은 것을 본다.
  //   · 손님 정보(0028 예약자명 · 예약번호 · 연락처)는 넣지 않는다 — 여기서 읽는 문서들에는 그 칸이 없다. 청소 메모 본문 · 고정 메모도 넣지 않는다.
  //   · 지난 청소 기록은 이 방 것만 한 번 읽어 10분 기억한다(평소에는 오늘 · 어제만 받아 둔다). 못 읽어도 나머지 이력은 그대로 보인다.
  //   · 고장 사진은 "있음"만 알리고, [사진 보기]는 서버 규칙(0038)이 허용하는 사람에게만 보인다(올린 사람 · 시설 · 부서장급).
  //   · 30일 안에 같은 분류가 2번 이상이면 경고(예전 그대로).
  const RH_PAGE = 30, RH_TTL = 10 * 60e3, RH_WAIT = 15000, rhC = new Map();   // rhC: 객실 id → { at, list, err, busy }
  const RH_F = [["all", "전체"], ["clean", "청소"], ["fm", "시설"], ["task", "업무"], ["deliv", "불출"], ["lost", "분실물"]];
  const rhEn = () => mem.get("lang", "ko") === "en";
  const rhDur = ms => { const t = durTxt(ms); return rhEn() ? t.replace(/시간/g, "h").replace(/분/g, "min").replace(/일/g, "d") : t; };   // 걸린 시간(영어 화면은 단위만 바꾼다)
  const rhAt = at => { const y = new Date(at).getFullYear(); return (y !== new Date().getFullYear() ? y + "/" : "") + hm(at); };
  function rhLoad(id, force) {
    if (!Store.backend) return;
    const c = rhC.get(id);
    if (c && (c.busy || (!force && Date.now() - c.at < RH_TTL))) return;   // 못 읽은 것도 10분 안에는 저절로 다시 읽지 않는다([다시 읽기]만) — 실패 → 다시 그림 → 또 읽기가 맴돌지 않게
    const e = { at: Date.now(), list: c ? c.list : null, err: false, busy: true }; rhC.set(id, e);
    const fin = (list, err) => { if (!e.busy) return; e.busy = false; e.at = Date.now(); if (list) e.list = list; e.err = !!err; rhPaint(id); };
    setTimeout(() => fin(null, true), RH_WAIT);
    let p; try { p = Store.listWhere ? Store.listWhere(COL.roomSvc, "roomId", id) : Promise.resolve(Store.all(COL.roomSvc)).then(L => (L || []).filter(x => x.roomId === id)); } catch (x) { p = Promise.reject(x); }
    Promise.resolve(p).then(L => fin(Array.isArray(L) ? L : []), () => fin(null, true));
  }
  // 받아 온 것이 오면 이력 칸만 다시 그린다(객실 창 전체를 다시 그리면 적던 글 · 열어 본 사진이 사라진다)
  function rhPaint(id) { const el = $("rhBox"); if (el && el.dataset.id === id && $("dlg").open) el.outerHTML = roomHistory(id, { ro: el.dataset.ro === "1", op: el.dataset.op === "1" }); }
  function rhItems(id, withOpen) {
    const M = boardM(), items = [], ph = phMap(), dm = phDoneMap(), c = rhC.get(id);
    // [web] 2026-12-09 사진 보관함(대표 결정 107): 완료 사진 · 분실물 사진(0049)도 그 줄에서 바로 본다. ph = 지금 볼 수 있는 사진이 붙은 줄(「📷 사진만」 칩)
    const rhPhBtn = (key, name) => ` <button type="button" class="lnk rhph" data-phview="${key}">${name}</button><div class="phimg" id="phImg-${key}"></div>`;
    const all = st.tasks.filter(t => OPS.Rooms.resolve(t, M) === id), ids = new Set(all.map(t => t.id)), rep = {};
    st.events.forEach(e => { if (e.action === "완료 보고" && e.note && ids.has(e.taskId) && (!rep[e.taskId] || e.at > rep[e.taskId].at)) rep[e.taskId] = e; });
    all.filter(t => withOpen || !Core.isOpen(t)).forEach(t => {
      const fm = t.toDept === "FM", open = Core.isOpen(t), pe = ph[t.id], stTxt = fm ? fmPlanTxt(t) || t.status : t.status, rn = fm && rep[t.id] ? rep[t.id].note : "";
      const photo = !pe || pe.del ? "" : phOld(pe) || !phCan(pe) ? ` <span class="rhph" title="사진은 올린 사람 · 시설 · 부서장급만 볼 수 있습니다">📷 사진 있음</span>` : ` <button type="button" class="lnk rhph" data-phview="${esc(t.id)}">📷 사진 보기</button>`;
      const dn = (dm[t.id] || []).filter(x => !x.del && !phOld(x.e)).map(x => rhPhBtn(esc("t:" + t.id + "-" + x.n), "📷 완료 사진 보기")).join("");
      items.push({ k: fm ? "fm" : "task", at: t.doneAt || t.updatedAt || t.createdAt, open: t.id, ph: !!((pe && !pe.del && !phOld(pe)) || dn), tail: photo + (photo && !/사진 있음/.test(photo) ? `<div class="phimg" id="phImg-${esc(t.id)}"></div>` : "") + dn,
        h: `<b>${fm ? "시설" : esc(OPS.kindName(t.kind))}</b> <span data-noi18n>${esc(t.title)}</span>${t.category ? ` <span class="chip k" data-noi18n>${esc(t.category)}</span>` : ""} <span class="w" style="display:inline">${open ? "열림 · " : ""}${esc(stTxt)}${rn ? ` · <span data-noi18n>${esc(rn)}</span>` : ""}${t.doneAt ? ` · <span data-noi18n>${esc(rhDur(t.doneAt - t.createdAt))}</span>` : ""}</span>` });
    });
    // 청소: 받아 온 지난 기록 + 지금 화면이 받고 있는 날(오늘 · 어제)의 최신 값. 시작 · 청소 끝 · 완료 도장이 있는 날만(안내 · 요청만 있는 날은 청소 기록이 아니다)
    const days = new Map(); ((c && c.list) || []).forEach(x => { if (x && x.date) days.set(x.date, x); });
    [st.svcPrev && st.svcPrev[id], st.svc && st.svc[id]].forEach(x => { if (x && x.date) days.set(x.date, x); });
    days.forEach(x => { const sp = x.done || x.cleaned || x.start;
      if (!sp || !sp.at) { const io = OPS.HkInsp && OPS.HkInsp.ofStamp(x); if (io && io.kind === "only") items.push({ k: "clean", at: io.at, h: `<b>인스펙</b> <span class="w" style="display:inline">청소 없이 인스펙만${io.by ? ` · <span data-noi18n>${esc(nameOf(io.uid, io.by) || io.by)}</span>` : ""}</span>${inspHist(id, x, true)}` }); return; }   // [web] 2026-12-09 PR ③
      const kind = (x.done && x.done.kind) || (x.cleaned && x.cleaned.kind) || "", who = nameOf(sp.uid, sp.by) || sp.by || "";
      items.push({ k: "clean", at: sp.at, h: `<b>청소</b> ${kind ? kindChip(kind) : ""} <span class="w" style="display:inline">${x.done ? "완료" : x.cleaned ? "청소 끝 · 인스펙 대기" : "청소 중"}${who ? ` · <span data-noi18n>${esc(who)}</span>` : ""}${x.done && x.done.dirty ? " · 더티룸" : ""}</span>${inspHist(id, x)}` }); });
    (st.delivAll || []).filter(d => d.roomId === id).forEach(d => items.push({ k: "deliv", at: d.at, h: `<b>불출</b> <span data-noi18n>${esc(OPS.Desk.line(d, rhEn()))}</span> <span class="w" style="display:inline">${esc(OPS.Desk.status(d))}</span>` }));
    st.lost.filter(x => x.roomId === id).forEach(x => { const live = !!(x.photo && x.photoAt && !phOld({ at: x.photoAt }));
      items.push({ k: "lost", at: x.at, ph: live, tail: live ? rhPhBtn(esc("l:" + x.id), "📷 사진 보기") : "", h: `<b>분실물</b> <span data-noi18n>${esc(x.item)}</span> <span class="w" style="display:inline">${esc(x.status)} · ${esc(x.place)}</span>` }); });
    items.sort((a, b) => b.at - a.at);
    return { items, all };
  }
  // opt.ro = 이력만 보는 창(키핑 · 시설 일반 직원 단순 화면): 줄을 눌러 업무 창을 열지 않고, 아직 안 끝난 업무도 한 줄기에 같이 보인다
  function roomHistory(id, opt) {
    const ro = !!(opt && opt.ro), op = ro || !!(opt && opt.op), d30 = Date.now() - 30 * 864e5;   // op = 아직 안 끝난 업무도 한 줄기에(이력만 있는 창 — 객실 창에는 "열린 업무" 칸이 따로 있다)
    if (st.rhRoom !== id) { st.rhRoom = id; st.rhF = "all"; st.rhN = RH_PAGE; }
    rhLoad(id);
    const { items, all } = rhItems(id, op), c = rhC.get(id);
    const cnt = {}; items.forEach(x => { cnt[x.k] = (cnt[x.k] || 0) + 1; });
    const phN = items.filter(x => x.ph).length;
    const f = st.rhF === "ph" ? (phN ? "ph" : "all") : st.rhF !== "all" && cnt[st.rhF] ? st.rhF : "all", L = f === "all" ? items : f === "ph" ? items.filter(x => x.ph) : items.filter(x => x.k === f), n = Math.max(RH_PAGE, st.rhN || RH_PAGE);
    const cats = {}; all.filter(t => t.category && (t.createdAt || 0) >= d30).forEach(t => { cats[t.category] = (cats[t.category] || 0) + 1; });
    const rep = Object.entries(cats).filter(([, k]) => k >= 2);
    const chips = RH_F.filter(([k]) => k === "all" || cnt[k]).map(([k, name]) => `<button type="button" data-rhf="${k}" aria-pressed="${f === k}">${name} <b data-noi18n>${k === "all" ? items.length : cnt[k]}</b></button>`).join("")
      + (phN ? `<button type="button" data-rhf="ph" aria-pressed="${f === "ph"}">📷 사진만 <b data-noi18n>${phN}</b></button>` : "");
    const load = c && c.busy && !c.list ? `<p class="w rhload">지난 청소 기록 읽는 중…</p>` : c && c.err ? `<p class="w rhload">지난 청소 기록을 읽지 못했습니다 <button type="button" class="lnk" data-rhretry="1">다시 읽기</button></p>` : "";
    return `<div id="rhBox" data-id="${esc(id)}" data-ro="${ro ? 1 : 0}" data-op="${op ? 1 : 0}"><h4>객실 이력 <span class="sub" style="font-weight:400">업무 · 시설 · 청소 · 불출 · 분실물</span></h4>
      ${rep.length ? `<p class="rhwarn">반복: 최근 30일 <span data-noi18n>${rep.map(([k, m]) => esc(k) + (rhEn() ? " ×" + m : " " + m + "회")).join(", ")}</span>. 근본 원인 점검이 필요할 수 있습니다.</p>` : ""}
      ${items.length > 1 ? `<div class="chips rhf" role="group" aria-label="객실 이력 거르기">${chips}</div>` : ""}
      ${L.length ? `<ol class="tl rhist">${L.slice(0, n).map(x => `<li data-rhk="${x.k}">${x.open && !ro ? `<span class="rhl" data-open="${esc(x.open)}" tabindex="0" role="button">${x.h}</span>` : x.h}${x.tail || ""}<br><span class="w" data-noi18n>${esc(rhAt(x.at))}</span></li>`).join("")}</ol>` : `<div class="w">기록이 없습니다.</div>`}
      ${L.length > n ? `<button type="button" class="btn sm rhmore" data-rhmore="1">더 보기 <span data-noi18n>${L.length - n}</span></button>` : ""}${load}</div>`;
  }
  // 단순 화면의 방 번호 = 그 방 객실 이력 열기(줄마다 단추를 새로 늘리지 않는다). 객실을 모르는 줄(위치 없음)은 글자 그대로
  const rhBtn = (rid, numHtml) => rid && boardM() && boardM().rooms[rid] ? `<button type="button" class="fsnb" data-rh="${esc(rid)}" aria-label="객실 이력">${numHtml}<i><span class="rhw">기록</span> ›</i></button>` : numHtml;   // 시설 줄은 글 칸이 좁아(390px에서 150px) "기록" 글자를 빼고 ›만 보인다(web.css) — 글자가 있으면 네 자리 호수에서 줄이 하나 더 꺾인다
  // 이력만 보는 창 — 키핑 · 시설 일반 직원 단순 화면에서 방 번호를 누르면 열린다. 보기 전용(손님 칸 · 프론트 단추 없음)
  //   opt.click = 업무 검색에서 연 창(전체 화면 직원): 줄을 누르면 그 업무 창이 열린다. 단순 화면은 보기 전용 그대로
  function rhDlg(id, opt) {
    const M = boardM(), r = M && M.rooms[id]; if (!r) return;
    st.openId = null; st.openRoomId = null; if (!$("dlg").open) st.rhRoom = null;   // 창을 새로 열면 거르기 · 더 보기는 처음으로
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>
      <h3>${multiB() ? esc(r.building) + " " : ""}${esc(r.no)}호 <span class="meta" style="font-weight:400">${esc(r.type || "")}</span></h3>${roomHistory(id, opt && opt.click ? { op: true } : { ro: true })}`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-rhf], [data-rhmore], [data-rhretry], [data-rh]"); if (!t) return;
    if (t.dataset.rh) { rhDlg(t.dataset.rh); return; }
    const box = t.closest("#rhBox"); if (!box) return; const id = box.dataset.id;
    if (t.dataset.rhf) { st.rhF = t.dataset.rhf; st.rhN = RH_PAGE; }
    else if (t.dataset.rhmore) st.rhN = (st.rhN || RH_PAGE) + RH_PAGE;
    else if (t.dataset.rhretry) rhLoad(id, true);
    rhPaint(id);
  });
  // [web] 객실 상세의 단계 바: 지금 단계가 어디인지 보이고, 내 부서가 할 "다음 단계" 버튼 하나만 크게.
  // 같은 동작(퇴실 완료·청소 시작·인스펙 대기·입실 가능)을 청소·재실 목록과 똑같이 쓴다(따로 만든 흐름이 아님).
  // [web] 목록 줄에 붙이는 작은 단계 바(지금 어디인지만). 버튼은 그 줄의 버튼을 그대로 쓴다
  const OUT_STEPS = [["pre", "퇴실 전"], ["wait", "퇴실 완료"], ["ing", "청소 중"], ["chk", "인스펙 대기"], ["ok", "입실 가능"]];
  const outCur = s => s.done ? "ok" : s.cleaned ? "chk" : s.start ? "ing" : s.co ? "wait" : "pre";
  function miniSteps(x) {
    if (!x || x.type !== "out" || (x.s && x.s.ext)) return "";
    const ci = OUT_STEPS.findIndex(z => z[0] === outCur(x.s || {}));
    return `<ol class="steps mini" aria-label="단계 ${ci + 1}/5 ${esc(OUT_STEPS[ci][1])}">${OUT_STEPS.map(([k, t], i) => `<li class="cs-${k} ${i < ci ? "past" : i === ci ? "now" : ""}"><i>${i < ci ? "✓" : i + 1}</i><span>${esc(t)}</span></li>`).join("")}</ol>`;
  }
  // [web] 2026-12-09 방 창의 재실 정보(전 「재실 청소 요청」 목록 줄에 있던 것): 요청 글 · 자동 요청 출처 · 넣은 사람 · 고정 규칙 · VIP · 재실 안내 보냄(누르면 기록 · 취소)
  function stayInfo(x) {
    const s = x.s || {}, r = s.reply, rt = OPS.Svc.reqText(x) || (!r && x.fmemo ? "고정 메모: " + x.fmemo : ""), today = st.rdate === OPS.ymd(Date.now());
    const sent = s.sent ? `<span class="chip ok notechip" title="재실 안내 ${esc(s.sent.via || "")}">안내 보냄 ${esc(tAt(s.sent))}${s.sent.via ? " · " + esc(s.sent.via) : ""}</span>` : "";
    const sendB = noteCan() && today && !s.done ? (s.sent ? `<button type="button" class="lnk" data-svc="unsend" data-id="${esc(x.id)}" aria-label="${esc(x.r.no)}호 안내 보냄 취소">안내 보냄 취소</button>` : `<button type="button" class="btn sm" data-svc="send" data-id="${esc(x.id)}" aria-label="${esc(x.r.no)}호 안내 보냄">재실 안내 보냄</button>`) : "";
    const parts = [rt ? `<span class="w fmemo" data-noi18n>요청: ${esc(rt)}</span>` : "", r && r.auto === "rule" && ruleChip(x) ? "" : autoChip(s), canRule() ? ruleChipBtn(x) : "", r && !r.auto ? `<span class="w">${esc(whoLine(r, { short: true }))}</span>` : "", sent, sendB].filter(Boolean);
    return parts.length ? `<div class="stayinfo sh">${parts.join("")}</div>` : "";
  }
  function roomStepper(x, r) {
    if (!x) return `<div class="stepw"><p class="sub" style="margin:0">${esc(st.rdate.slice(5).replace("-", "/"))} 이 객실은 청소 대상이 아닙니다(공실·입실만).</p></div>`;
    const s = x.s || {}, role = st.role, mg = OPS.isMgr(role), fo = role === "FO" || mg, id = x.id;
    const own = ownOf(id), away = own.k === "away", other = !away && ownTake(own) && !s.done && !(x.type === "out" && s.ext), hk = (role === "HK" || mg) && !other && !away;   // [web] 2026-12-09 결정 146: 남의 방은 단계 단추 대신 [이 방 내가 할게요]
    const btn = (act, label, main, extra) => `<button type="button" class="btn ${main ? "main big" : "sm"}" data-svc="${act}" data-id="${esc(id)}"${extra || ""}>${esc(label)}</button>`;
    let steps, cur, next = "", side = [], note = "", rqEd = false;
    if (x.type === "out") {
      steps = OUT_STEPS; cur = outCur(s);
      if (s.ext) { note = "연장 객실입니다. 오늘은 청소하지 않습니다."; if (fo) side.push(btn("unext", "연장 취소")); }
      else if (cur === "pre") {
        if (fo) { next = btn("co", "손님 퇴실 → 퇴실 완료", true); side.push(`<span class="lt" data-k="late" data-sv="${esc(s.late ? s.late.time : "")}"><input type="time" id="lt-${esc(id)}" aria-label="레이트 체크아웃 시각">${btn("late", "레이트 체크아웃")}</span>`, btn("ext", "연장(오늘 청소 없음)")); }
        if (fo) side.push(`<span class="lt" data-k="prio" data-sv="${esc(s.prio ? s.prio.time : "")}"><input type="time" value="${esc(s.prio ? s.prio.time : "")}" aria-label="입실 시각(우선 준비)">${btn("prio", s.prio ? "우선 준비 " + s.prio.time + " 바꾸기" : "우선 준비(이른 입실)")}</span>`);   // [web] 객실 상세에서 바로
        else if (hk) { next = btn("hkcostart", "손님 나감 확인 → 청소 시작", true); side.push(btn("stillin", "손님이 아직 있음")); }
        if (s.late) note = `레이트 체크아웃 ${s.late.time}`;
      } else if (cur === "wait") {
        if (hk) next = btn("start", "청소 시작", true); else note = "키핑이 청소를 시작하면 다음 단계로 넘어갑니다.";
        if (fo && !s.start) side.push(btn("unco", "퇴실 완료 취소"));
      } else if (cur === "ing") { if (hk) next = btn("cleaned", "청소 끝 → 인스펙 대기", true); else note = "청소 중입니다."; }
      else if (cur === "chk") { if (hk) next = btn("done", "인스펙 완료 → 입실 가능", true); else note = "인스펙을 기다리고 있습니다."; }
      else { note = OPS.Svc.vipWait(s) ? "인스펙은 끝났고 VIP 인스펙을 기다립니다(아래 VIP 칸)." : "입실 가능합니다."; if (hk) side.push(btn("undone", "입실 가능 취소")); }
    } else {
      steps = [["req", "요청 입력"], ["todo", kindName(x.kind)], ["ok", "청소 완료"]];
      cur = s.done ? "ok" : OPS.Svc.hkTodo(x) ? "todo" : "req";
      rqEd = fo && st.svcEdit === id && st.rqRoom === id;   // 완료한 방도 고칠 수 있다(전 목록과 같음 — 요청을 다시 저장하면 완료가 풀림)   // [web] 2026-12-09 재실 청소 요청 입력 = 이 방 창 안(아래 목록을 없앰). 칸 안에 청소 종류 바꾸기가 있으므로 옆 단추는 뺀다
      if (!s.done && fo && !rqEd) side.push(x.kind === "전체재실" ? btn("kindlite", "재실청소로 바꾸기") : btn("kindfull", "전체재실로 바꾸기"));   // [web] 2026-12-03 청소 종류는 프론트·관리자만(서버 규칙 0021)
      if (s.kindSet && fo && !rqEd) side.push(btn("kindauto", "자동(주기)으로 되돌리기"));
      if (x.force && !s.done) side.push(`<span class="kd force">${esc(String(x.day))}일째 장기 투숙 점검</span>`);
      if (cur === "req") { note = s.reply ? "청소 X(" + OPS.Svc.status(x) + ") — 손님이 다시 요청하면 요청을 고치십시오." : "손님 요청(시간대)이 없으면 청소하지 않습니다."; if (fo && !rqEd) next = `<button type="button" class="btn main big" data-stepreq="${esc(id)}">${s.reply ? "청소 요청 고치기" : "청소 요청 입력하기"}</button>`; }
      else if (cur === "todo") { note = s.reply && s.reply.window ? "요청 시간 " + s.reply.window : ""; if (hk) next = btn("done", kindName(x.kind) + " 끝 → 청소 완료", true); if (fo && !rqEd) side.unshift(`<button type="button" class="btn sm" data-stepreq="${esc(id)}">${s.reply ? "요청 고치기" : "청소 요청 입력"}</button>`); }
      else { if (hk) side.push(btn("undone", "청소 완료 취소")); if (fo && !rqEd) side.push(`<button type="button" class="btn sm" data-stepreq="${esc(id)}">요청 고치기</button>`); }
    }
    if (away) { next = ""; note = `다른 동 방입니다 — 보기만 합니다. 근무 동(${bName(workB())}) 방만 누를 수 있습니다.`; }
    else if (other) { next = takeBtn(id, "btn main big"); note = own.k === "none" ? "배정 안 된 방입니다. 청소하려면 [이 방 내가 할게요]를 누르세요 — 담당이 나로 정해지고 부서장에게 보이고 기록이 남습니다." : `${own.who || "다른 직원"}님 담당 방입니다. 대신 하려면 [이 방 내가 할게요]를 누르세요 — 원래 담당과 부서장에게 보이고 기록이 남습니다.`; }
    else if (own.k === "unknown" && ownGate()) note = (note ? note + " · " : "") + `담당 확인 안 됨(${own.who}) — 청소표 이름과 맞는 계정이 없습니다.`;
    // [web] 2026-12-03 키핑이 현장에서 손님 요청(청소 추가·종류 변경·VIP 등)을 들으면 프론트에 업무로 전달 → 프론트가 반영
    if (role === "HK") side.push(`<button type="button" class="btn sm" id="roomToFo" title="청소 종류·재실 요청·VIP는 프론트가 정합니다">손님 요청 → 프론트에 전달</button>`);
    const ci = steps.findIndex(z => z[0] === cur);
    return `<div class="stepw"><div class="steph"><b>${esc(st.rdate.slice(5).replace("-", "/"))} ${x.type === "out" ? "퇴실" : "재실"}</b>${kChip(x)}<span class="sub" style="margin:0">담당 <b>${esc(asgOf(id) || "없음")}</b></span>${ackLine(x) ? `<span class="svcl">${ackLine(x)}</span>` : ""}</div>
      <ol class="steps">${steps.map(([k, t], i) => `<li class="cs-${({ req: "pre", todo: "wait", ok: "sok" })[k] || k} ${i < ci ? "past" : i === ci ? "now" : ""}"><i>${i < ci ? "✓" : i + 1}</i><span>${esc(t)}</span></li>`).join("")}</ol>
      ${next ? `<div class="stepn">${next}</div>` : ""}${note ? `<p class="sub stepnote">${esc(note)}</p>` : ""}${x.type === "stay" ? stayInfo(x) + (fo ? fmEditBox(x) : "") : ""}${rqEd ? stayReqEd(x) : ""}${side.length ? `<div class="steps2">${side.join("")}</div>` : ""}
      ${next || side.length ? `<p class="sub" style="margin:6px 0 0">잘못 누르면 화면 아래 "되돌리기"를 6초 안에 누르십시오. 목록으로 한꺼번에 처리하려면 <button type="button" class="lnk" id="goSvc">청소·재실</button>.</p>` : `<p class="sub" style="margin:6px 0 0">청소 단계는 프론트·키핑이 바꿉니다.</p>`}</div>`;
  }
  async function saveNote(dept, text) {
    if (st.role !== dept) throw new Error(OPS.deptName(st.role) + " 역할은 " + OPS.deptName(dept) + " 비고를 고칠 수 없습니다.");
    const id = st.openRoomId;
    const a = actor();
    const clean = OPS.mask(String(text || "").trim()).slice(0, 1000);
    // [2026-12-18 50명 동시 사용 점검 H1] 전에는 화면 사본을 통째로 덮어써(Store.set), 다른 부서가 0.1초 차이로 저장한 비고 · 이력이 사라졌다.
    //   이제 내 부서 칸 · updatedAt · hist만 보내고, "내가 본 updatedAt이 그대로일 때만" 합친다(서버 ops_merge_if, 0012).
    //   어긋나면 서버 값을 다시 읽어 그 위에 이력을 덧붙여 다시 보낸다 — 두 사람 비고 · 이력 줄이 모두 남는다. DB 변경 없음(0057 부서 칸 검사 그대로)
    const patchOf = (base, now) => ({ [dept]: { text: clean, by: a.name, uid: a.uid, at: now }, roomId: id, propertyId: OPS.CTX.propertyId, updatedAt: now,
      hist: [{ dept, by: a.name, uid: a.uid, at: now, len: clean.length }].concat((base && base.hist) || []).slice(0, 20) });
    const keep = (base, p) => { const doc = Object.assign({}, base || {}, p); delete doc.id; st.notes[id] = doc; };
    if (Store.mergeIf) {
      let base = st.notes[id] || null;
      for (let i = 0; i < 4; i++) {
        const p = patchOf(base, Date.now());
        let ok;
        try { ok = await Store.mergeIf(COL.roomNotes, id, p, { updatedAt: base && base.updatedAt != null ? base.updatedAt : null }); }
        catch (e) { if (!/PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")))) throw e; break; }
        if (ok) { keep(base, p); return; }
        base = await Store.get(COL.roomNotes, id);   // 그사이 다른 사람이 저장함 → 서버 값 위에 다시
      }
      if (Store.merge) { const fresh = await Store.get(COL.roomNotes, id), p = patchOf(fresh, Date.now()); await Store.merge(COL.roomNotes, id, p); keep(fresh, p); return; }
    }
    const cur = Object.assign({}, st.notes[id] || {}), p = patchOf(cur, Date.now());
    delete cur.id;
    await Store.set(COL.roomNotes, id, Object.assign(cur, p));
    st.notes[id] = cur;
  }

  // ---------- 설정 ----------
  const DEPT_W = OPS.DEPTS;
  function parseRooms(txt) {
    const out = [];
    String(txt || "").split(/[,\s]+/).filter(Boolean).forEach(tok => {
      const m = /^(\d{2,5})(?:-(\d{2,5}))?$/.exec(tok);
      if (!m) return;
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (b < a || b - a > 300) return;
      for (let n = a; n <= b; n++) out.push(String(n));
    });
    return Array.from(new Set(out));
  }
  // [web] 2026-12-02 설정 = 모든 직원: 내 화면(이 기기) · 처음 쓰는 분·용어집 / 관리자: 직원·계정 관리(가입 승인·부서장 지정) / SYSTEM OWNER: 지점·객실·분류
  function mySetCard() {
    const A = OPS.Auth, pb = id => { const b = $(id); return b ? `<button type="button" class="btn" data-proxy="${id}">${b.innerHTML}</button>` : ""; };
    const chk = (id, label, sub) => { const o = $(id); return o ? `<label class="setrow"><span><b>${esc(label)}</b><small>${esc(sub)}</small></span><input type="checkbox" data-pref="${id}" ${o.checked ? "checked" : ""}></label>` : ""; };
    return `<section class="card"><h2>내 화면 <span class="sub" style="margin:0;font-weight:500">이 기기에만 적용</span></h2>
      <div class="setbtns">${pb("themeBtn")}${pb("sizeBtn")}${pb("langBtn")}</div>
      ${chk("simpleUi", "쉬운 화면", "글자·버튼을 크게 하고 설명·통계를 숨깁니다. 기능과 기록은 같습니다")}
      ${chk("hideHint", "안내 문구 숨기기", "화면마다 반복되는 설명 글을 숨깁니다")}
      <label class="setrow"><span><b>알림 소리</b><small>${Snd.can ? "OPS를 보고 있을 때 새 업무 · 불출이 오면 소리가 납니다(긴급은 3번). 화면을 한 번 누른 뒤부터 납니다. " + SND_NOTE : "이 브라우저는 알림 소리를 낼 수 없습니다"}</small></span><input type="checkbox" data-snd="1" ${Snd.on() && Snd.can ? "checked" : ""} ${Snd.can ? "" : "disabled"}></label>
      ${Snd.can ? `<div class="setbtns"><button type="button" class="btn" data-sndtest="1">🔔 소리 들어 보기</button></div>` : ""}
      <div class="setbtns"><button type="button" class="btn" id="guideBtn">처음 쓰는 분 · 용어집</button>${A && A.kind === "personal" ? `<button type="button" class="btn" data-proxy="pin">내 PIN 바꾸기</button>` : ""}</div></section>`;
  }
  function acctCard() {
    const A = OPS.Auth; if (!A || !(A.admin || A.legacyOwner)) return "";
    if (A.kind !== "personal") return `<section class="card"><h2>직원·계정 관리</h2><p class="sub">부서 공용 계정에서는 직원을 관리할 수 없습니다. 개인 계정(이름 + PIN)으로 로그인하십시오.</p></section>`;
    const n = (window.OPS_STAFF && OPS_STAFF.pendingN) || 0, own = !!A.owner;
    return `<section class="card acctc ${n ? "has" : ""}"><h2>직원·계정 관리${n ? ` <span class="tbadge">${n}</span>` : ""}</h2>
      <p class="sub">${own ? "모든 부서" : esc(A.deptName) + " 부서"}의 직원 계정을 여기서 관리합니다.</p>
      <div class="acctg">
        <button type="button" class="btn ${n ? "main" : ""}" data-staffopen="staff"><b>가입 승인</b><small>${n ? `기다리는 신청 ${n}건` : "기다리는 신청 없음"} · 직원이 로그인 화면에서 "가입 신청"한 것</small></button>
        <button type="button" class="btn" data-staffopen="staff"><b>직원 목록 · 직함</b><small>직함을 고르면 권한이 정해집니다 · ${own ? "부서 이동 · " : ""}PIN 초기화 · 잠금 해제 · 비활성화</small></button>
        ${own ? `<button type="button" class="btn" data-staffopen="settings"><b>로그인 설정</b><small>자동 로그아웃 시간 · 부서 공용 PIN 끄기</small></button><button type="button" class="btn" data-staffopen="audit"><b>감사 로그</b><small>누가 언제 로그인·승인·변경했는지</small></button>` : ""}
      </div>
      <p class="sub hint">부서장은 자기 부서 신청을 승인하고 자기 부서 직원을 관리합니다. 부서장 직함(권한)은 관리자(OWNER)만 줄 수 있습니다.</p></section>`;
  }
  // [web] 2026-12-03 본관·신관 모두 보는 직원(야간매니저 등): 부서장은 자기 부서, SYSTEM OWNER는 모든 부서. 켜면 그 사람은 근무 건물이 고정되지 않는다
  // [web] 2026-12-07 누가 두 동을 보는지는 이제 부서 · 직함으로 정해진다(프론트 · 시설 · 하우스맨 = 두 동, 그 밖의 키핑 = 한 동) → 이 지정값(bothB)은 "프론트 야간 파트" 표시로만 쓴다.
  //       카드 이름 · 설명을 그 뜻에 맞추고 프론트 직원만 보인다(프론트 부서장 · 책임 매니저 · SYSTEM OWNER). 저장 칸 · 서버 규칙(0023 · 0025)은 그대로
  function bothCard() {
    if (!multiB()) return "";
    const A = OPS.Auth, own = !A || A.owner;
    if (A && !(A.owner || ((A.head || A.lead) && A.dept === "FO"))) return "";   // 2026-12-03 책임 매니저도 자기 부서만 켜고 끔(0025)
    if (A && A.kind !== "personal") return "";
    if (A && !st.rosterU && !st.rosterBusy) { st.rosterBusy = true; loadRoster().finally(() => { st.rosterBusy = false; }); }   // 처음 불러오기에 실패했거나 로그인이 늦으면 여기서 다시
    const list = A ? (st.rosterU || []).filter(u => u.dept === "FO")
      : (st.staff || []).filter(x => x.active !== false && x.dept === "FO").map(x => ({ uid: "test:" + x.name, name: x.name, dept: x.dept }));   // 로그인 없는 시험 모드: 직원 목록 이름
    const on = new Set((st.settings && st.settings.bothB) || []);
    const rows = list.slice().sort((a, b) => (on.has(b.uid) - on.has(a.uid)) || a.dept.localeCompare(b.dept) || a.name.localeCompare(b.name));
    return `<section class="card bothc"><h2>프론트 야간 파트 <span class="c">${list.filter(u => on.has(u.uid)).length}</span></h2>
      <p class="sub">야간 근무자만 켜 주십시오. 본관·신관을 누가 보는지는 여기서 정하지 않습니다 — 프론트 · 시설 · 키핑 하우스맨은 두 동 전체를 보고, 그 밖의 키핑(룸메이드 · 책임 매니저 · 부서장)은 근무 시작 때 고른 한 동만 봅니다(2026-12-07~). 직원·권한에서 직함 "야간 매니저"를 고르면 여기에도 자동으로 켜집니다.</p>
      <p class="sub bothn"><b>켜면 야간 파트로 봅니다.</b> 야간 기록(예약 오류·시설·컴플레인)을 야간 파트끼리 함께 보고, 앞 근무자가 남긴 건의 상태·처리 예정일도 바꿀 수 있습니다(건별 금액이 보입니다). 야간 근무자가 아니면 켜지 마십시오.</p>
      ${rows.length ? `<div class="bothl">${rows.map(u => `<label class="setrow"><span><b>${esc(u.name)}</b><small>${esc(OPS.deptName(u.dept))}</small></span><input type="checkbox" data-bothb="${esc(u.uid)}" ${on.has(u.uid) ? "checked" : ""}></label>`).join("")}</div>`
        : `<p class="sub">프론트 활성 개인 계정이 없습니다.</p>`}
      <div class="msg" id="bothMsg" aria-live="polite"></div></section>`;
  }
  // 직원·권한 창(web/staff.js)에서 가입 승인·직접 추가 때 "프론트 야간 파트"를 고르면 같은 지정값(bothB)에 넣는다
  //   2026-12-03 0025: 저장은 bothB 칸만 합친다(서버는 부서장 · 책임 매니저가 bothB 외 칸을 바꾸면 거절 — 화면에 남은 예전 설정 값이 함께 올라가 거절되지 않게)
  async function saveSetPatch(p) {
    const patch = Object.assign({}, p, { updatedAt: Date.now() });
    if (st.settings && Store.update) { await Store.update(COL.settings, "main", patch); applySettings(Object.assign({}, st.settings, patch)); }
    else await saveSettings(p);
  }
  const saveBothB = list => saveSetPatch({ bothB: list });
  window.OPS_BOTHB = {
    has: k => ((st.settings && st.settings.bothB) || []).includes(k),
    set: async (k, on) => { const L = new Set((st.settings && st.settings.bothB) || []); if (on) L.add(k); else L.delete(k); await saveBothB([...L]); render(); }
  };
  document.addEventListener("change", async e => {
    const c = e.target.closest && e.target.closest("[data-bothb]"); if (!c) return;
    const k = c.dataset.bothb, L = new Set((st.settings && st.settings.bothB) || []);
    if (c.checked) L.add(k); else L.delete(k);
    c.disabled = true;
    try { await saveBothB([...L]); const m = $("bothMsg"); if (m) m.textContent = "저장했습니다. 그 직원 화면에 바로 적용됩니다."; }
    catch (err) { c.checked = !c.checked; flash("저장 실패: " + eWhy(err)); }
    finally { c.disabled = false; render(); }
  });
  function settingsView() {
    const ac = acctCard(), top = `<div class="cols"><div>${mySetCard()}</div><div>${ac || (st.role !== "MG" ? `<section class="card"><h2>지점 · 객실 · 분류</h2><p class="sub">지점·객실·이슈 분류·룸 믹스 설정은 SYSTEM OWNER 화면에서 합니다. 직원 계정은 부서장 또는 SYSTEM OWNER가 관리합니다.</p></section>` : "")}${bothCard()}</div></div>`;
    if (st.role !== "MG") return top;
    const S = st.settings || {}, M = st.master;
    const blds = M && M.buildings ? M.buildings : [];
    return `${top}<h2 class="setsec">지점 · 객실 · 분류 <span class="sub" style="margin:0;font-weight:500">SYSTEM OWNER</span></h2><div class="cols"><div>
      <section class="card"><h2>지점</h2><p class="sub">모든 기록에 지점 표시가 붙습니다. 지점 표시는 나중에 다른 지점 데이터와 섞이지 않게 하는 기준입니다.</p>
        <form id="propForm" class="new">
          <div class="row2"><label class="f">지점 이름<input id="sName" maxlength="40" value="${esc(S.propertyName || "")}" placeholder="예: UH FLAT 서초"></label>
          <label class="f">지점 표시(영문·숫자)<input id="sPid" maxlength="20" value="${esc(S.propertyId || OPS.CTX.propertyId)}" pattern="[a-z0-9-]{1,20}"></label></div>
          <div class="row2"><label class="f">주간 근무 시작(자동 밝기 · 인수 기준 · 재실 안내 마감)<input id="sDay" type="time" value="${esc(S.dayStart || OPS.CTX.dayStart)}"></label>
          <label class="f">어두운 화면 시작(자동 밝기)<input id="sNight" type="time" value="${esc(S.nightStart || OPS.CTX.nightStart)}"></label></div>
          <div class="row2"><label class="f">전체재실 주기(일)<input id="sCycle" type="number" min="2" max="14" value="${esc(String(S.stayCycle || 3))}"></label>
          <label class="f">장기 투숙 점검(요청 없어도 전체재실, 일)<input id="sForce" type="number" min="3" max="30" value="${esc(String(S.forceDays || 7))}"></label></div>
          <div class="row2"><label class="f">재실 청소 기본<select id="sPolicy"><option value="request" ${S.stayPolicy !== "default" ? "selected" : ""}>요청한 방만 청소(지금 방식)</option><option value="default" ${S.stayPolicy === "default" ? "selected" : ""}>기본 정비 — 거절·시간 지정만 입력</option></select></label>
          <label class="f">기본 정비 시간대<span class="pair"><input id="sWinF" type="time" value="${esc((S.stayWin || "10:00~16:00").split("~")[0])}"><input id="sWinT" type="time" value="${esc((S.stayWin || "10:00~16:00").split("~")[1])}"></span></label></div>
          <p class="sub" style="margin:-4px 0 8px">청소표 메모에 적힌 시간(11~13·13시 등)은 어느 쪽이든 자동으로 재실 요청이 됩니다. "기본 정비"면 요청이 없는 재실도 기본 시간대로 키핑 할 일에 올라가고, 프론트는 "청소 X"나 다른 시간만 입력합니다(손님이 원치 않으면 꼭 청소 X).</p>
          <p class="sub" style="margin:-4px 0 8px">주기는 다음에 예약표를 올릴 때부터 적용됩니다. 처음 쓸 때는 지난 청소표를 몇 장 올려 두면 그 날짜를 기준으로 전체재실 날이 맞춰집니다.</p>
          <label class="f">비번 변경 담당 (비밀번호 제공 객실 퇴실 시)<select id="sPw">${OPS.DEPTS.filter(d => d.id !== "MG").map(d => `<option value="${d.id}" ${(S.pwDept || OPS.CTX.pwDept) === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
          <button class="btn main" type="submit">저장</button>
        </form></section>
      ${mixCard()}
      ${exclCard()}
      <section class="card"><h2>동과 객실 <span class="c" id="roomN">${M ? Object.keys(M.rooms).filter(id => !exclOf(id)).length : 0}실</span></h2>
        <p class="sub">${blds.length ? blds.map(b => { const n = Object.keys(M.rooms).filter(id => M.rooms[id].b === b.id && !exclOf(id)).length, sale = saleCount(M, b.id); return `${esc(b.name)} ${n}실(판매 ${sale}${n - sale ? " · 비판매 " + (n - sale) : ""})`; }).join(" · ") : "등록된 동이 없습니다."}${M && M.src && M.src.reservation ? ` · 예약표 ${esc(M.src.reservation.file)} (${esc(hm(M.src.reservation.at))})` : ""}</p>
        <form id="roomForm" class="new">
          <div class="row2"><label class="f">동<select id="rbSel"><option value="">새 동 만들기</option>${blds.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select></label>
          <label class="f">새 동 이름<input id="rbName" maxlength="12" placeholder="예: 본관 (한 동이면 비워 두기)"></label></div>
          <label class="f">객실 번호<input id="rbRooms" placeholder="예: 201-215, 301-315, 1001"></label>
          <button class="btn" type="submit">객실 추가</button>
        </form>
        <form id="wingForm" class="new" style="margin-top:14px">
          <p class="sub" style="margin:0">배치도 동 구분(예약표에 동 표기가 없을 때 사용). 호수 끝자리 범위로 적습니다.</p>
          <div class="row2"><label class="f">동<select id="wgB">${blds.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select></label>
          <label class="f">규칙<input id="wgRule" placeholder="예: A동 1-14, B동 15-18" value="${esc(blds.length && M.layouts && M.layouts[blds[0].id] && M.layouts[blds[0].id].wings ? M.layouts[blds[0].id].wings.map(w => w.name + " " + w.from + "-" + w.to).join(", ") : "")}"></label></div>
          <button class="btn" type="submit" ${blds.length ? "" : "disabled"}>저장</button>
        </form>
        <h2 style="margin-top:18px">예약표 가져오기</h2>
        <p class="sub">예약표(.xlsx)를 올리면 동·호수·타입이 만들어지고 오늘 기준 객실 상태(내일은 예정)가 반영됩니다. 평소에는 프론트가 청소·재실 탭에서 올립니다. 청소표는 객실 목록을 처음 만들 때만 선택적으로 씁니다. 이름·연락처·예약번호·코멘트는 저장하지 않습니다.</p>
        <label class="btn main" style="display:inline-flex;align-items:center;cursor:pointer">파일 선택<input type="file" id="rFile" accept=".xlsx,.xlsm" multiple hidden></label> <span class="sub" style="margin:0 0 0 6px">또는 화면에 끌어다 놓기(예약표·청소표)</span>
        <div class="msg" id="rMsg" aria-live="polite">${esc(st.rMsg)}</div>
      </section>
    </div><div>
      <section class="card"><h2>이슈 분류</h2><p class="sub">한 줄에 하나씩. 비우면 기본값(컴플레인 기록부 10종)으로 돌아갑니다.</p>
        <form id="catForm" class="new"><label class="f">분류<textarea id="sCats" rows="6">${esc((S.categories && S.categories.length ? S.categories : OPS.DEFAULT_CATEGORIES).join("\n"))}</textarea></label>
        <button class="btn" type="submit">저장</button></form></section>
      <section class="card"><h2>데이터 내보내기</h2><p class="sub">이 지점의 업무·이력·객실·설정·명부를 한 파일(JSON)로 받습니다. 백업과, 나중에 다른 저장소로 옮길 때 씁니다.</p>
        <button type="button" class="btn" id="exportBtn">내보내기</button></section>
      <div class="msg" id="setMsg" aria-live="polite">${esc(st.setMsg)}</div>
    </div></div>`;
  }
  // [web] 설정: 룸 믹스 올리기(관리자). 파일 내용은 DB(property 모음의 mix 문서)에만 저장한다
  function mixCard() {
    const X = st.mix, M = st.master;
    const cmp = X && M ? OPS.RoomMix.compare(X, M) : [];
    return `<section class="card"><h2>룸 믹스 (건물 전체 운영 현황)</h2>
      <p class="sub">본관·신관 시트가 있는 Room_Mix 엑셀을 올리면 층 배치도와 건물 배치도에 타 운영사 객실이 흐리게 함께 보입니다. 위탁 객실이 바뀌면 새 파일을 다시 올려 주십시오(이전 것을 덮어씁니다).</p>
      ${X ? `<p class="sub">지금: <b>${esc(X.file || "")}</b> · ${esc(hm(X.at))} · ${esc(X.by || "")}<br>${X.buildings.map(b => `${esc(b.name)} 전체 ${b.count.ours + b.count.other + b.count.unknown}실 = 우리 ${b.count.ours} + 타 운영사 ${b.count.other}${b.count.unknown ? ` + 모르는 코드 ${b.count.unknown}` : ""}`).join(" / ")}</p>
        ${cmp.map(c => c.missingBuilding ? `<p class="mixw">${esc(c.name)}: 객실 목록에 같은 이름의 동이 없습니다.</p>` : (c.notInList.length || c.notOurs.length) ? `<p class="mixw">${esc(c.name)} 대조: 객실 목록 ${c.listed}실 / 룸 믹스 우리 객실 ${c.ours}실.${c.notOurs.length ? ` 목록에만 있음(엑셀에선 타 운영사): ${c.notOurs.map(x => esc(x.no) + (x.code ? "(" + esc(x.code) + ")" : "")).join(", ")}.` : ""}${c.notInList.length ? ` 엑셀에만 있음: ${c.notInList.map(esc).join(", ")}.` : ""}</p>` : `<p class="sub">${esc(c.name)}: 객실 목록 ${c.listed}실과 룸 믹스 우리 객실이 일치합니다.</p>`).join("")}` : ""}
      <label class="btn">${X ? "새 룸 믹스 올리기" : "룸 믹스 엑셀 고르기"}<input type="file" id="mixFile" accept=".xlsx,.xls" hidden></label>
      <div class="msg" id="mixMsg" aria-live="polite">${esc(st.mixMsg || "")}</div></section>`;
  }
  async function loadMix(file) {
    const say = t => { st.mixMsg = t; const m = $("mixMsg"); if (m) m.textContent = t; };
    try {
      say("읽는 중…");
      const r = await OPS.RoomMix.readFile(file), a = actor();
      const doc = { file: r.file, at: Date.now(), by: a.name || "", uid: a.uid || "", propertyId: OPS.CTX.propertyId, buildings: r.buildings };
      await Store.set(COL.property, "mix", doc);
      st.mix = Object.assign({ id: "mix" }, doc);
      say("올렸습니다: " + r.buildings.map(b => `${b.name} 우리 ${b.count.ours} · 타 운영사 ${b.count.other}`).join(" / "));
    } catch (e) { say("룸 믹스를 읽지 못했습니다: " + eWhy(e)); }
    render();
  }
  // [web] 2026-12-04 운영 제외 객실 카드(SYSTEM OWNER만 보이고 저장). 사유는 짧게(이름 · 연락처는 가리고 저장)
  function exclCard() {
    if (!exclOk()) return "";
    const M = st.master, blds = M && M.buildings ? M.buildings : [], E = st.excl || {};
    const list = Object.keys(E).sort((a, b) => String(E[a].b).localeCompare(String(E[b].b)) || (+E[a].no - +E[b].no));
    return `<section class="card" id="exclCard"><h2>운영 제외 객실 <span class="c">${list.length}실</span></h2>
      <p class="sub">우리가 운영하지 않게 된 객실을 등록하면 운영판 · 청소 목록 · 객실 수에서 빠집니다. 예약표를 다시 올려도 유지됩니다. 지난 기록과 매출은 그대로 두고, 해제하면 바로 돌아옵니다.</p>
      ${list.length ? `<ul class="excll">${list.map(id => { const x = E[id]; return `<li><b>${esc((multiB() ? bName(x.b) + " " : "") + x.no)}호</b> <span class="sub" style="margin:0">${esc(x.why || "사유 없음")} · ${esc(hm(x.at || 0))} ${esc(x.by || "")}</span> <button type="button" class="btn sm" data-excl-off="${esc(id)}">해제</button></li>`; }).join("")}</ul>` : ""}
      <form id="exclForm" class="new">
        <div class="row2">${blds.length > 1 ? `<label class="f">동<select id="exB">${blds.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select></label>` : ""}
        <label class="f">객실 번호<input id="exNo" inputmode="numeric" maxlength="4" placeholder="예: 1611"></label></div>
        <label class="f">사유(선택)<input id="exWhy" maxlength="30" placeholder="예: 위탁 종료"></label>
        <button class="btn" type="submit" ${blds.length ? "" : "disabled"}>운영 제외로 등록</button>
      </form></section>`;
  }
  async function exclSave(id, add) {
    if (!exclOk()) throw new Error("운영 제외 객실은 SYSTEM OWNER만 바꿀 수 있습니다.");
    const E = Object.assign({}, st.excl || {});
    if (add) E[id] = add; else delete E[id];
    await saveSettings({ excl: E });
  }
  function applySettings(S) {
    st.settings = S || null;
    S = S || {};
    st.excl = S.excl && typeof S.excl === "object" && Object.keys(S.excl).length ? S.excl : null;   // [web] 2026-12-04 운영 제외 객실(SYSTEM OWNER가 등록)
    OPS.CTX.propertyId = S.propertyId || "p1";
    OPS.CTX.propertyName = S.propertyName || "";
    OPS.CTX.dayStart = S.dayStart || "08:00";   // [web] 주간 근무 시작 08:00
    OPS.CTX.nightStart = S.nightStart || "22:00";
    OPS.CTX.pwDept = S.pwDept || "FM";
    OPS.CTX.stayCycle = +S.stayCycle || 3; OPS.CTX.forceDays = +S.forceDays || 7;   // [web] 재실 전체 청소 주기 · 장기 투숙 점검
    OPS.CTX.stayPolicy = S.stayPolicy === "default" ? "default" : "request";   // [web] 재실: 요청한 방만 / 기본 정비(거절만 입력)
    OPS.CTX.stayWin = /^\d{2}:\d{2}~\d{2}:\d{2}$/.test(S.stayWin || "") ? S.stayWin : "10:00~16:00";
    OPS.CATEGORIES = S.categories && S.categories.length ? S.categories.slice() : OPS.DEFAULT_CATEGORIES.slice();
  }
  // [web] 2026-12-15 인보이스 발행처 정보(settings/main.invoice, 원칙 4 한 곳 · 서버 규칙 0032로 OWNER만 저장) — web/invoice.js가 읽고 OWNER가 저장
  window.OPS_SET = { get: () => st.settings || {}, save: p => saveSettings(p) };
  async function saveSettings(patch) {
    const prev = Object.assign({}, st.settings || {});
    delete prev.id;
    const next = Object.assign({}, prev, patch, { updatedAt: Date.now() });
    await mergeDoc(COL.settings, "main", prev, next);   // H3: 바꾼 칸만(같은 칸을 동시에 고치면 나중 것)
    applySettings(next);
  }
  async function exportAll() {
    const say = t => { st.setMsg = t; const m = $("setMsg"); if (m) m.textContent = t; };
    try {
      // v0.19: 청소 기록·불출·재고·분실물·비고·직접 추가 예약·숙박 기간도 백업에 넣는다
      const cols = [COL.tasks, COL.events, COL.property, COL.roomDays, COL.settings, COL.staff, COL.roomSvc, COL.roomNotes, COL.manualStays, COL.deliveries, COL.stock, COL.lostFound, COL.stayIndex];
      const data = {};
      for (const c of cols) data[c] = await Store.all(c);
      const out = { format: "ops-export", version: OPS.VERSION, propertyId: OPS.CTX.propertyId, propertyName: OPS.CTX.propertyName, exportedAt: new Date().toISOString(), data };
      const name = "ops-" + OPS.CTX.propertyId + "-" + OPS.ymd(Date.now()) + ".json";
      const blob = new Blob([JSON.stringify(out, null, 1)], { type: "application/json" });
      let dl = null;
      try { dl = window.claude && typeof window.claude.use === "function" ? await window.claude.use("downloads") : null; } catch (e) { dl = null; }
      if (dl) { await dl.save({ filename: name, data: blob }); }
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
      say(`내보냈습니다: ${name} (업무 ${data[COL.tasks].length}건, 이력 ${data[COL.events].length}건, 청소 기록 ${data[COL.roomSvc].length}건, 불출 ${data[COL.deliveries].length}건, 분실물 ${data[COL.lostFound].length}건)`);
    } catch (e) { say("내보내기 실패: " + eWhy(e)); }
  }

  // ---------- 이력 ----------
  function logView() {
    const byId = new Map(st.tasks.map(t => [t.id, t]));
    const mineT = t => OPS.isMgr(st.role) || (t && (t.fromDept === st.role || t.toDept === st.role));
    const ev = st.events.filter(e => mineT(byId.get(e.taskId))).sort((a, b) => b.at - a.at).slice(0, 150);
    const rows = ev.map(e => {
      const t = byId.get(e.taskId);
      const what = e.field ? `${esc(e.field)}: ${esc(e.from)} → ${esc(e.to)}` : e.from || e.to ? `${esc(e.from || "")}${e.from ? " → " : ""}${esc(e.to)}` : "";
      return `<tr><td class="st">${esc(hm(e.at))}</td><td>${esc(nameOf(e.uid, e.by))}<br><span class="sub">${esc(OPS.deptName(e.role))}</span></td><td>${esc(e.action)}</td><td>${t ? `<a href="#${esc(st.role.toLowerCase())}" data-open="${esc(t.id)}">${esc(t.room ? t.room + " · " : "")}${esc(t.title)}</a>` : "(삭제된 업무)"}</td><td>${what}${e.note ? `<br><span class="sub">${esc(e.note)}</span>` : ""}</td></tr>`;
    }).join("");
    return `<section class="card"><h2>변경 이력 <span class="c">${st.events.length}</span></h2><p class="sub">${OPS.isMgr(st.role) ? "모든 등록·상태 이동·수정·댓글. 최근 150건." : esc(OPS.deptName(st.role)) + "가 요청했거나 받은 업무의 이력만 보입니다. 최근 150건."}</p>
      ${ev.length ? `<div class="scroll"><table><thead><tr><th>시각</th><th>작성자</th><th>동작</th><th>업무</th><th>내용</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty">아직 기록이 없습니다.</div>`}</section>` + csvBox("task", "업무 이력");   // [web] 2026-12-08 CSV
  }

  // ---------- [web] 근무 인원: 부서별 총 인원 + 근무 시작/끝(기록은 추가만) ----------
  // 로그인이 아니라 사람이 누른 "근무 시작"·"근무 끝"으로 센다(공용 계정·켜 둔 기기 때문에 로그인은 사람 수가 아님).
  // 근무 끝을 안 누르면 시작 14시간 뒤 자동으로 끝난 것으로 본다(기록은 고치지 않고 계산만).
  const COL_DUTY = "duty", DUTY_MAX = 14 * 3600000, DUTY_DEPTS = ["FO", "HK", "FM"];
  const canSeeNames = () => !OPS.Auth || !!(OPS.Auth.owner || OPS.Auth.head || OPS.isMgr(st.role));
  async function loadRoster() {
    if (!(OPS.SB && OPS.Auth)) return;
    try {
      const { data } = await OPS.SB.from("profiles").select("user_id, name, clean_name, active, departments(code)").eq("active", true);   // clean_name = 청소표 이름(0053, 결정 147)
      const R = {}, U = []; (data || []).forEach(p => { const c = p.departments && p.departments.code; if (c && p.name) { (R[c] = R[c] || new Set()).add(p.name); if (p.user_id) U.push({ uid: p.user_id, name: p.name, clean: p.clean_name || "", dept: c }); } });
      st.roster = R; st.rosterU = U; soon();
    } catch (e) {}
  }
  // 부서 명단 = 개인 계정(활성) ∪ 직원 목록(활성). 같은 이름은 한 사람
  function members(dept) {
    const set = new Map(), add = n => { const k = normName(n); if (k && !set.has(k)) set.set(k, String(n).trim()); };
    ((st.roster || {})[dept] || []).forEach(add);
    (st.staff || []).filter(x => x.active !== false && x.dept === dept).forEach(x => add(x.name));
    return [...set.values()].sort((a, b) => a.localeCompare(b));
  }
  const dutyKey = e => e.uid && e.personal ? "u:" + e.uid : "n:" + e.dept + ":" + normName(e.name);
  // 사람별 근무 구간 [{key, dept, name, start, end(null이면 진행 중), auto}]
  function dutySpans(events, now) {
    const P = new Map(), out = [];
    (events || []).slice().sort((a, b) => a.at - b.at).forEach(e => {
      const k = dutyKey(e), cur = P.get(k);
      if (e.type === "start") { if (cur && !cur.end) { cur.end = Math.min(e.at, cur.start + DUTY_MAX); cur.auto = true; } const sp = { key: k, dept: e.dept, name: e.name, uid: e.uid, b: e.b || "", start: e.at, end: null }; P.set(k, sp); out.push(sp); }
      else if (e.type === "end" && cur && !cur.end) cur.end = e.at;
    });
    out.forEach(sp => { if (!sp.end && now - sp.start >= DUTY_MAX) { sp.end = sp.start + DUTY_MAX; sp.auto = true; } });
    return out;
  }
  const dutyEvents = () => Object.values(st.dutyBy || {}).flat();
  const onDuty = (now = Date.now()) => dutySpans(dutyEvents(), now).filter(sp => !sp.end);
  // 이 기기의 "나": 개인 계정이면 계정, 공용 계정이면 이 기기에서 고른 이름
  function dutyMe() {
    const A = OPS.Auth;
    if (A && A.kind === "personal") return { personal: true, uid: A.uid, name: A.name || "", dept: st.role };
    const n = mem.get("dutyMe:" + st.role, "") || (st.role === "HK" ? myName() : "") || (A && A.kind === "legacy" ? String(A.label || "").trim() : "");   // [web] 부서 공용 PIN은 계정 이름(예: 프론트) 그대로
    return n ? { personal: false, uid: "", name: n, dept: st.role } : null;
  }
  const myDuty = () => { const me = dutyMe(); if (!me) return null; const k = dutyKey(me); return onDuty().find(sp => sp.key === k) || null; };
  function dutyMark(type, who, b) { return oneAtATime("duty:" + type + ":" + (who ? who.uid || who.name : "me"), () => dutyMarkNow(type, who, b)); }
  async function dutyMarkNow(type, who, b) {   // b: 근무 건물(본관·신관, 근무 시작 때)
    const a = actor(), me = who || dutyMe();
    if (!me || !me.name) { flash("이름을 먼저 골라 주십시오."); return false; }
    try {
      await Store.add(COL_DUTY, { type, dept: me.dept, name: me.name, uid: me.uid || "", personal: !!me.personal, ...(b ? { b } : {}), at: Date.now(), date: OPS.ymd(Date.now()), by: a.name || "", byUid: a.uid || "", propertyId: OPS.CTX.propertyId });
      flash(`${me.name}${b ? " " + bName(b) : ""} 근무 ${type === "start" ? "시작" : "끝"} ${hm(Date.now()).split(" ")[1]}`, me.name);
      return true;
    } catch (e) { flash(e && e.saved ? e.message : "저장 실패: " + eWhy(e)); return !!(e && e.saved); }   // [web] saved: 주 저장은 됐고 딸린 일만 실패
  }
  // [web] 2026-12-03 근무 시작 버튼: 두 동이면 "본관 근무 시작" · "신관 근무 시작" 중 하나를 누른다(근무 건물이 함께 기록됨)
  //       2026-12-04 ERR-044: 키핑은 청소표의 내 담당 방이 있는(많은) 동을 미리 골라 둔다 — 그 동 단추만 진하게 + "내 담당 방", 다른 동도 누를 수는 있다
  const dutyRecB = () => { const t = asgMyB(); if (bOk(t)) return t; const b = mineB(); return bOk(b) ? b : ""; };   // 2026-12-07 직함에 동이 있는 팀장은 그 동을 먼저 권한다
  //       2026-12-18 결정 283: 키핑은 근무 동이 정해지면(담당 동 · 오늘 내 방이 한 동) 동 단추 없이 [근무 시작] 1번 = 그 동
  const dutyStartBtns = cls => { const ab = hkAutoB(); if (ab) return `<button type="button" class="btn ${cls || ""} main" data-duty="start" data-dutyb="${esc(ab)}">근무 시작 <small>${esc(bName(ab))}</small></button>`;
    const rec = multiB() ? dutyRecB() : ""; return multiB() && !allB() ? st.master.buildings.filter(b => !homeB() || b.id === homeB()).map(b => `<button type="button" class="btn ${cls || ""} ${!rec || b.id === rec ? "main" : ""}" data-duty="start" data-dutyb="${esc(b.id)}">${esc(b.name)} 근무 시작${b.id === rec ? " <small>(내 담당 방)</small>" : ""}</button>`).join("")
    : `<button type="button" class="btn ${cls || ""} main" data-duty="start">근무 시작</button>`; };
  // [web] 2026-12-02 비밀번호 제공 객실이 퇴실 완료됐는데 비번 변경 업무가 없으면(만들다 끊김 등) 1분마다 다시 만든다(ERR-010).
  //       퇴실 완료 뒤 1분이 지난 것만(누른 기기가 만드는 중일 수 있어서). 여러 기기가 해도 업무는 하나(정해진 id)
  function pwHeal() {
    if (!st.store || st.readOnly || st.locked || !OPS.Svc.needsPwTask) return;
    if (st.role !== "FO" && !OPS.isMgr(st.role)) return;   // 퇴실 완료를 맡는 프론트(·관리자) 기기만 — 업무의 요청 부서·완료 확인이 예전과 같게
    const T = OPS.ymd(Date.now()); if (st.svcDate !== T) return;
    const M = boardM(), a = actor();
    Object.keys(st.svc || {}).forEach(id => {
      const cur = st.svc[id];
      if (!OPS.Svc.needsPwTask(cur) || Date.now() - (cur.co.at || 0) < 60000 || !M.rooms[id]) return;
      oneAtATime("pw:" + id, () => OPS.Svc.ensurePwTask(T, id, cur, a, M.rooms[id])).catch(() => {});
    });
  }
  setInterval(pwHeal, 60000);
  // 오늘·어제 기록만 실시간으로 받는다(밤샘 근무 포함). 날짜가 바뀌면 다시 건다
  let dutyOff = [];
  function dutyWatch() {
    const t = OPS.ymd(Date.now()); if (st.dutyDay === t) return; st.dutyDay = t;
    dutyOff.forEach(f => { try { f(); } catch (e) {} }); st.dutyBy = {};
    const y = OPS.ymd(Date.now() - 864e5);
    dutyOff = [y, t].map(d => Store.watchWhere(COL_DUTY, "date", d, list => { st.dutyBy[d] = OPS.liveDocs(list); soon(); }, () => {}));
  }
  setInterval(() => { if (st.store) dutyWatch(); }, 60000);
  function dutyCounts() {
    const on = onDuty(), R = {};
    DUTY_DEPTS.concat(OPS.isMgr(st.role) ? ["MG"] : []).forEach(d => { R[d] = { on: on.filter(sp => sp.dept === d), all: members(d) }; });
    return R;
  }
  function dutyCard() {
    const r = st.role, me = dutyMe(), mine = myDuty(), C = dutyCounts(), names = canSeeNames();
    const pickNames = (me && me.name ? [me.name] : []).concat(members(r), r === "HK" ? asgNames() : []).filter((v, i, a) => a.findIndex(x => sameName(x, v)) === i);
    const meLine = mine ? `<p><b>${esc(mine.name)}</b> ${mine.b && multiB() ? esc(bName(workB() || mine.b)) + " " : ""}근무 중 · ${esc(hm(mine.start).split(" ")[1])}부터 <button type="button" class="btn sm" data-duty="end">근무 끝</button></p>`
      : `<div class="rbar">${me && me.personal ? `<b>${esc(me.name)}</b>` : `<label class="f" style="margin:0">이름<select id="dutyName"><option value="">이름 고르기</option>${pickNames.map(n => `<option ${me && sameName(me.name, n) ? "selected" : ""}>${esc(n)}</option>`).join("")}<option value="__new">직접 입력…</option></select></label>`}
        ${dutyStartBtns()}</div>`;
    const row = d => { const c = C[d]; return `<div class="dutyr"><span class="dc dc-${d}">${icon(d, 14)}${esc(OPS.deptName(d))}</span><b>${c.on.length}</b><span class="w">/ 전체 ${c.all.length || "?"}명</span>
      ${names && c.on.length ? `<div class="dutyn">${c.on.map(sp => `<span class="chip">${esc(sp.name)}${sp.b && multiB() ? ` <small>${esc(bName(sp.b))}</small>` : ""} ${esc(hm(sp.start).split(" ")[1])}${canSeeNames() ? ` <button type="button" class="lnk" data-dutyend="${esc(sp.key)}" aria-label="${esc(sp.name)} 근무 끝">끝</button>` : ""}</span>`).join("")}</div>` : ""}</div>`; };
    return `<section class="card dutyc" id="dutyCard"><h2>근무 인원</h2>${meLine}
      <div class="dutyl">${Object.keys(C).map(row).join("")}</div>
      <p class="sub hint">로그인이 아니라 "근무 시작"을 누른 사람만 셉니다. 근무 끝을 누르지 않으면 14시간 뒤 자동으로 끝납니다. 전체는 활성 계정·직원 목록 기준(명단에 없으면 "?")입니다.${names ? "" : " 이름은 부서장·관리자에게만 보입니다."}</p></section>`;
  }
  // [web] 2026-11-29 다른 부서에서 온 업무: 강한 표시(맨 위 빨간 줄 · 아래 알림 · 진동). 처음 불러온 것은 알리지 않고, 그 뒤 새로 온 것만.
  //   줄은 우리 부서가 확인(열기·확인·처리)할 때까지 남는다
  const inSeen = { tasks: null, deliv: null, lost: null };
  // 우리 부서로 온 것(다른 부서가 보냄) + 우리가 보낸 것의 완료 보고(다른 부서가 끝냄)만. 남의 부서끼리 주고받은 것은 넣지 않는다
  const incomingFor = r => st.tasks.filter(t => t.fromDept && t.toDept && t.fromDept !== t.toDept && Core.needsAck(t, r) && ((t.toDept === r && t.status !== "완료 대기") || (t.fromDept === r && t.status === "완료 대기")));
  // ---------- [web] 2026-12-07 앱 안 알림 소리(3단계 · CLAUDE.md 2026-12-06 대표 결정) ----------
  //   OPS를 보고 있을 때 새 업무 · 불출 · 긴급이 오면 진동과 함께 소리를 낸다(전에는 진동만, 아이폰은 진동도 없음).
  //   소리 파일 없이 브라우저가 만드는 짧은 음(WebAudio)이다. 보통 = 2음, 긴급 = 3음.
  //   브라우저 제약: 화면을 한 번 누른 뒤부터 난다 · 휴대폰 무음 모드에서는 안 날 수 있다 · 화면이 꺼지거나 다른 앱을 보면 안 난다(잠금 화면 알림은 웹 푸시가 맡는다).
  //   이 기기 설정(opsFrameUi:snd — 없음 = 켬, "off" = 끔). 설정 "내 화면"과 단순 화면 머리줄 🔔에서 끄고 켠다
  const SND_NOTE = "휴대폰 무음 모드이거나 화면이 꺼져 있으면 소리가 나지 않습니다.";
  const Snd = OPS.Snd = (() => {
    const AC = window.AudioContext || window.webkitAudioContext; let ctx = null;
    const o = { can: !!AC, count: 0, last: null, on: () => mem.get("snd", "") !== "off", ready: () => !!ctx && ctx.state === "running" };
    const unlock = () => { if (!AC) return; try { if (!ctx) ctx = new AC(); if (ctx.state === "suspended") ctx.resume(); } catch (e) {} };
    ["pointerdown", "keydown", "touchend"].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));   // 처음 누를 때 소리 길을 연다(브라우저 규칙)
    o.play = kind => {   // kind: "new"(2음) · "urgent"(3음 · 조금 크게) · "test"(들어 보기 = 2음)
      o.last = { kind, at: Date.now(), played: false };
      if ((kind !== "test" && !o.on()) || !ctx) return false;
      try {
        if (ctx.state === "suspended") ctx.resume();
        const seq = kind === "urgent" ? [[988, 0, .16], [988, .22, .16], [1319, .44, .3]] : [[784, 0, .14], [1047, .17, .24]];
        const t0 = ctx.currentTime + 0.02, vol = kind === "urgent" ? 0.5 : 0.35;
        seq.forEach(([f, at, len]) => { const os = ctx.createOscillator(), g = ctx.createGain(); os.type = "sine"; os.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len); os.connect(g); g.connect(ctx.destination); os.start(t0 + at); os.stop(t0 + at + len + 0.03); });
        o.last.played = true; o.count++; return true;
      } catch (e) { return false; }
    };
    return o;
  })();
  // 소리 켬 · 끔(이 기기). 켤 때는 바로 한 번 들려 준다(직원이 어떤 소리인지 알게) — 누르는 동작이라 소리 길도 같이 열린다
  function sndSet(on) {
    mem.set("snd", on ? "" : "off");
    if (on) { const ok = Snd.play("test"); toast(Snd.can ? `🔔 알림 소리 켬 — 새 업무 · 불출이 오면 ${ok ? "이 소리가" : "소리가"} 납니다. ${SND_NOTE}` : "이 브라우저는 알림 소리를 낼 수 없습니다. 화면 알림만 옵니다."); }
    else toast("🔕 알림 소리 끔 — 화면 알림만 옵니다(진동은 그대로).");
  }
  function buzz(kind) { try { if (navigator.vibrate) navigator.vibrate(kind === "urgent" ? [300, 120, 300, 120, 300] : [220, 120, 220]); } catch (e) {} Snd.play(kind === "urgent" ? "urgent" : "new"); }
  function incomingCheck(list) {
    const ids = new Set(list.map(t => t.id));
    if (!inSeen.tasks) { inSeen.tasks = ids; return; }
    const fresh = list.filter(t => !inSeen.tasks.has(t.id) && t.fromDept && t.fromDept !== st.role && t.toDept === st.role && Core.isOpen(t) && !bNeedPick() && (!bScoped() || inBT(t, scopeB())));   // 2026-12-07 키핑이 근무 동을 고르기 전에는 알리지 않는다(어느 동 것인지 모름 — 고른 뒤 목록 · 확인 필요로 보인다)
    inSeen.tasks = ids;
    if (!fresh.length || st.locked) return;
    const t = fresh[0];
    toast(`${OPS.deptName(t.fromDept)}에서 새 업무${fresh.length > 1 ? " " + fresh.length + "건" : ""}: ${t.room ? t.room + " " : ""}${t.title}`, "hot"); buzz(fresh.some(x => x.priority === "긴급") ? "urgent" : "new");
  }
  function incomingDeliv(list) {
    const ids = new Set(list.map(d => d.id));
    if (!inSeen.deliv) { inSeen.deliv = ids; return; }
    const fresh = list.filter(d => !inSeen.deliv.has(d.id) && OPS.Desk.isOpen(d) && d.role !== st.role && !bNeedPick() && (!bScoped() || inBD(d, scopeB())));
    inSeen.deliv = ids;
    if (!fresh.length || st.locked || st.role !== "HK") return;
    const d = fresh[0];
    toast(`새 불출${fresh.length > 1 ? " " + fresh.length + "건" : ""}: ${d.building || ""} ${d.no || ""} ${OPS.Desk.line(d)}`.replace(/\s+/g, " "), "hot"); buzz();
  }
  // [web] 2026-12-09 새 분실물(대표 지시 "분실물 등록도 룸메이드가 바로바로 넘길 수 있게"): 다른 부서가 등록한 분실물이 오면 프론트에 알림 · 소리 · 진동.
  //   맨 위 「새 분실물」 줄은 프론트가 [받았음]을 누를 때까지 남는다(처음 불러온 것은 소리 없이 줄만)
  const lostNewList = () => (st.lost || []).filter(x => OPS.Desk.lostNew(x) && (!bScoped() || inBD(x, scopeB()))).sort((a, b) => b.at - a.at);
  function incomingLost(list) {
    const ids = new Set(list.map(x => x.id));
    if (!inSeen.lost) { inSeen.lost = ids; return; }
    const fresh = list.filter(x => !inSeen.lost.has(x.id) && OPS.Desk.lostNew(x) && (!bScoped() || inBD(x, scopeB())));
    inSeen.lost = ids;
    if (!fresh.length || st.locked || st.role !== "FO") return;
    const x = fresh[0];
    toast(`새 분실물${fresh.length > 1 ? " " + fresh.length + "건" : ""}: ${multiB() ? (x.building || "") + " " : ""}${x.no || ""} ${x.item || ""} · ${x.place || ""}`.replace(/\s+/g, " "), "hot"); buzz();
  }
  function lostBar() {
    if (st.locked || fieldSimple() || !st.store || st.role !== "FO") return "";
    const L = lostNewList(); if (!L.length) return "";
    const lb = x => (multiB() ? (x.building || "") + " " : "") + (x.no || "");
    return `<div class="notebar lostbar" role="status"><div class="lbh"><b>👜 새 분실물 ${L.length}건</b><button type="button" class="btn sm" data-lostgo="1">보기</button></div>
      ${L.slice(0, 3).map(x => `<div class="lbr"><span><b data-noi18n>${esc(lb(x))}</b> <span data-noi18n>${esc(x.item || "")}</span> · ${esc(x.place || "")}${x.photo && x.photoAt ? " · 📷" : ""} <span class="w" style="display:inline">${esc(whoLine(x, { short: true }))}</span></span><button type="button" class="btn sm main" data-lostseen="${esc(x.id)}">받았음</button></div>`).join("")}${L.length > 3 ? `<div class="lbr"><span class="w" style="display:inline">외 ${L.length - 3}건 — [보기]에서 확인하세요</span></div>` : ""}</div>`;
  }
  async function lostSeen(id, btn) {
    const x = st.lost.find(y => y.id === id); if (!x || !OPS.Desk.lostNew(x)) return;
    if (btn) btn.disabled = true;
    try { await OPS.Desk.seenLost(x, actor()); const left = lostNewList().filter(y => y.id !== id).length; toast(`✓ ${x.no || ""} 분실물 받았습니다 · 보관 위치 ${x.place || ""}${left ? ` · 남은 새 분실물 ${left}건` : ""}`, "ok"); }
    catch (e) { if (btn && btn.isConnected) btn.disabled = false; toast(e.message || String(e), "hot"); }
  }
  function incomingBar() {
    if (st.locked || st.rdate !== OPS.ymd(Date.now()) || fmBandOn()) return "";   // [web] 2026-12-07 ERR-078: 시설 부서장 작업대는 받은 업무 목록이 같은 내용
    const L = Core.sort(incomingFor(st.role).filter(t => !bScoped() || inBT(t, scopeB())));   // 근무 건물이 있는 직원은 그 건물 것만(프론트가 다른 동을 보고 있어도 근무 동 것)
    if (!L.length) return "";
    return `<div class="inbar" role="alert"><b class="inh">다른 부서에서 온 것 ${L.length}</b><div class="inl">${L.slice(0, 3).map(t => `<button type="button" class="inb ${t.priority === "긴급" ? "hot" : ""}" data-open="${esc(t.id)}"><small>${esc(OPS.deptName(t.status === "완료 대기" ? t.toDept : t.fromDept))} →</small> ${t.room ? `<b>${esc(t.room)}</b> ` : ""}${esc(t.status === "완료 대기" ? "완료 확인: " + t.title : t.title)}</button>`).join("")}${L.length > 3 ? `<button type="button" class="inb more" data-tab="work">외 ${L.length - 3}건 · 처리 대기</button>` : ""}</div></div>`;
  }
  // [web] 2026-11-29 로그인하면 바로 "근무 시작" 창(근무마다 한 번). 관리자·잠금·교대 화면·다른 창이 열려 있으면 안 띄움.
  //   오늘 근무 기록을 받은 뒤에만 판단한다(받기 전에 물으면 이미 시작한 사람에게도 뜸)
  function dutyPrompt() {
    if (!st.store || st.locked || OPS.isMgr(st.role) || st.tab === "shift" || $("dlg").open) return;
    if (!(OPS.Auth || mem.get("dutyAskTest", "") === "1")) return;   // 실제 로그인(시험은 dutyAskTest)
    if (!st.dutyBy || st.dutyBy[OPS.ymd(Date.now())] === undefined) return;
    const mine = myDuty();
    if (mine) {   // [web] 2026-12-03 이미 근무 중(퇴근 전): 근무 시작은 다시 묻지 않고, 다시 로그인했을 때 근무 건물만 고른다(이 로그인에서 한 번)
      if (fieldSimple() || allB()) return;   // [web] 2026-12-06 시설은 동을 묻지 않는다 · 단순 화면은 내 방을 두 동 모두 한 목록에 보이므로 근무 건물을 다시 묻지 않는다(근무 시작 때 고른 동을 그대로 씀)
      if (homeB()) return;   // 0061 담당 동이 정해진 키핑 = 근무 동이 그 동으로 정해져 있어 묻지 않는다
      if (st.role === "HK" && (bOk(mine.b) || hkAutoB())) return;   // 2026-12-18 결정 283: 키핑은 한 동 고정 — 근무 시작 때 정한 동(또는 오늘 내 방의 동)을 그대로, 다시 묻지 않는다
      if (!multiB() || bOk(tabMem.get("workB:" + st.role)) || tabMem.get("bAsk:" + st.role)) return;
      tabMem.set("bAsk:" + st.role, "1");
      $("dlgBody").innerHTML = `<h3>근무 건물</h3>
        <div class="dstart"><span class="dc dc-${esc(st.role)}">${icon(st.role, 18)}${esc(OPS.deptName(st.role))}</span><p><b data-noi18n>${esc(mine.name)}</b>님, 근무 중입니다.<br>어느 건물에서 근무합니까?</p><span class="dtime">${esc(hm(mine.start).split(" ")[1])} 시작</span></div>
        <div class="acts dacts">${st.master.buildings.map(b => `<button type="button" class="btn ${b.id === mine.b ? "main" : ""}" data-workb="${esc(b.id)}">${esc(b.name)} 근무${b.id === mine.b ? " <small>(근무 시작 때)</small>" : ""}</button>`).join("")}</div>`;
      $("dlg").showModal(); return;
    }
    const k = "dutyAsk:" + st.role, ss = String(shiftStart());
    if (mem.get(k, "") === ss || mem.get("dutyHide", "") === ss) return;
    mem.set(k, ss);
    // 2026-11-29 사용자 요청: 이름을 고르지 않고 로그인한 이름 그대로 "근무 시작합니다" 한 화면. 이름을 모를 때(시험 모드 등)만 고르기
    const me = dutyMe();
    $("dlgBody").innerHTML = me && me.name ? `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>근무 시작</h3>
      <div class="dstart"><span class="dc dc-${esc(st.role)}">${icon(st.role, 18)}${esc(OPS.deptName(st.role))}</span><p><b data-noi18n>${esc(me.name)}</b>님,<br>근무를 시작합니다.</p><span class="dtime">${esc(hm(Date.now()).split(" ")[1])}</span></div>
      <div class="acts dacts">${dutyStartBtns()}<button type="button" class="btn" data-dutyask="later">나중에</button></div>`
      : `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>근무 시작 · ${esc(OPS.deptName(st.role))}</h3>
      <p class="sub">지금 ${esc(hm(Date.now()).split(" ")[1])}. 근무 시작을 누르면 근무 인원·운영 기록에 들어갑니다.</p>${dutyCard()}
      <div class="acts"><button type="button" class="btn" data-dutyask="later">나중에</button></div>`;
    $("dlg").showModal();
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-dutyask]")) { $("dlg").close(); render(); } });
  // [web] 2026-12-07 키핑: 근무 동을 고르기 전에는 목록 대신 이 안내만(하우스맨 · 관리 · OWNER 제외)
  //       근무 전 = "본관 근무 시작 · 신관 근무 시작"(근무 기록에 동이 남는다) · 근무 중인데 동 기록이 없음(예전 기록 · 대신 시작) = 동만 고른다(근무 기록은 그대로)
  const bPickBtns = cls => myDuty() ? st.master.buildings.filter(x => !homeB() || x.id === homeB()).map(b => `<button type="button" class="btn ${cls || ""} main" data-workb="${esc(b.id)}">${esc(b.name)} 근무</button>`).join("") : dutyStartBtns(cls);
  const bPickNote = () => `<p class="sub fspicknote" role="note">잘못 골랐으면 [근무 끝]을 누르고 다시 근무 시작을 누르면 됩니다.</p>`;   // 결정 283: 고르는 경우(내 방 없음 · 두 동 섞임)에만
  function bGateView() {
    const me = dutyMe();
    return `<section class="card bgate"><h2>근무 동을 골라 주세요</h2><p class="sub">오늘 내 방이 ${mineBs().length > 1 ? "두 동에 나뉘어 있어" : "아직 없어"} 근무 동을 정하지 못했습니다. 근무하는 동 하나를 고르면 그 동의 방과 업무가 보입니다.</p>
      <div class="acts">${me || myDuty() ? bPickBtns() : `<button type="button" class="btn main" data-tab="shift">근무 시작(이름 고르기)</button>`}</div>${bPickNote()}${hbAsk() ? hbAskMsg() : ""}</section>`;
  }
  // 근무 시작 전 알림(이 근무에서 닫으면 다시 안 뜸)
  // [web] 2026-12-17 흐름 명확화 2: 작업대에서 띠가 둘 이상이면 한 상자(.barsum)로 묶어 한 줄씩 붙인다 — 띠 안 단추 · 글 · 동작은 그대로(펼치려고 더 누를 것 없음)
  document.addEventListener("toggle", e => { if (e.target && e.target.classList && e.target.classList.contains("hubmore")) st.hubMore = e.target.open; }, true);   // [더 거르기]를 연 채로 두면 다시 그려도 열려 있다(이 화면을 쓰는 동안)
  function barSum(L) { const a = L.filter(Boolean); return st.tab === "work" && a.length > 1 ? `<div class="barsum">${a.join("")}</div>` : a.join(""); }
  function dutyBar() {
    if (st.locked || OPS.isMgr(st.role) || st.tab === "shift" || !st.store) return "";
    if (myDuty()) return "";
    const must = bScoped() && !workB();   // 근무 건물이 있는 직원은 건물을 고를 때까지 닫지 못한다
    if (!must && mem.get("dutyHide", "") === String(shiftStart())) return "";
    const me = dutyMe();
    return `<div class="dutybar"><span>근무 시작 전입니다${me ? ` (${esc(me.name)})` : ""}.${must ? " 근무 건물을 고르면 그 건물 화면만 보입니다." : ""}</span>${me ? dutyStartBtns("sm") : `<button type="button" class="btn sm main" data-tab="shift">근무 시작(이름 고르기)</button>`}${must ? "" : `<button type="button" class="lnk" data-duty="hide">닫기</button>`}</div>`;
  }
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-duty]"); const be = e.target.closest("[data-dutyend]");
    if (be) { const sp = onDuty().find(x => x.key === be.dataset.dutyend); if (sp && confirm(`${sp.name} 근무를 끝낼까요?`)) await dutyMark("end", { personal: sp.key.startsWith("u:"), uid: sp.uid, name: sp.name, dept: sp.dept }); render(); return; }
    if (!b) return;
    const a = b.dataset.duty;
    if (a === "hide") { mem.set("dutyHide", String(shiftStart())); render(); return; }
    if (a === "start") {
      const sel = $("dutyName");
      if (sel) { let v = sel.value; if (v === "__new") v = (prompt("이름") || "").trim().slice(0, 20); if (!v) { flash("이름을 골라 주십시오."); return; } mem.set("dutyMe:" + st.role, v); }
      const bb = b.dataset.dutyb || "";
      const started = await dutyMark("start", null, bb); if (started && bb) setWorkB(bb);
      if ($("dlg").open && $("dlgBody").querySelector("#dutyCard, .dstart")) $("dlg").close(); render();
      if (started) hvRecvOpen();   // [web] 2026-12-07 인수인계 정리: 근무 시작 → 받을 것이 있으면 "인수인계 받기" 창(없으면 창 없음)
      return;
    }
    // [web] 2026-12-07 인수인계 정리: 근무 끝 → 인수인계 창([인수인계하고 근무 끝]을 눌러야 근무가 끝난다).
    //       단순 화면(룸메이드 · 시설 일반 직원)은 그대로 1번에 끝 — 단순 화면 설계 승인안 "일반 직원에게는 남은 것 이유를 묻지 않는다. 인수인계는 부서장 · 책임 매니저 몫"
    if (a === "end") { if (fieldSimple()) { await dutyEndMine(); render(); } else hvSendOpen(); }
  });
  async function dutyEndMine() { const ok = await dutyMark("end"); if (ok) { tabMem.set("workB:" + st.role, ""); tabMem.set("bAsk:" + st.role, ""); } return ok; }   // 퇴근하면 근무 건물도 비운다(다음 근무 시작 때 다시 고름)
  document.addEventListener("click", e => { const w = e.target.closest("[data-workb]"); if (!w) return; setWorkB(w.dataset.workb); if ($("dlg").open) $("dlg").close(); render(); });

  // ---------- [web] 운영 기록: 몇 명이 근무했을 때 정비가 몇 시에 얼마나 끝났는지 + 고객 요청 처리 시간 ----------
  // 지난 날짜의 청소 기록·근무 기록은 그날 것만 한 번 받아 둔다(전체를 받지 않는다)
  function loadDay(col, date) {
    return new Promise(res => { let off = null, done = false; const fin = list => { if (done) return; done = true; res(OPS.liveDocs(list || [])); setTimeout(() => { try { off && off(); } catch (e) {} }, 0); };
      off = Store.watchWhere(col, "date", date, fin, () => fin([])); setTimeout(() => fin([]), 15000); });
  }
  const median = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2); };
  const hhm = t => t ? hm(t).split(" ")[1] : "";
  function dayStats(date, svcList, dutyList) {
    const dd = dayDoc(date) || {}, M = boardM(), rooms = {}, svc = {};
    if (M && M !== DEMO) Object.keys(M.rooms).forEach(id => { const rs = roomState(id, date); if (rs && rs.stay) rooms[id] = rs; });   // 직접 추가 예약까지 반영된 그날 상태
    (svcList || []).forEach(x => { const id = String(x.id || "").split("__")[1] || x.roomId; if (id) svc[id] = x; });
    const outIds = Object.keys(rooms).filter(id => /^퇴실/.test(rooms[id].stay || "") && !(svc[id] && svc[id].ext));
    const stayIds = Object.keys(rooms).filter(id => rooms[id].stay === "연박");
    const outDone = outIds.map(id => svc[id] && svc[id].done && svc[id].done.at).filter(Boolean).sort((a, b) => a - b);
    const stayDone = stayIds.filter(id => svc[id] && svc[id].done).length;
    const starts = Object.values(svc).map(x => x.start && x.start.at).filter(Boolean).sort((a, b) => a - b);
    const dur = Object.values(svc).filter(x => x.start && (x.cleaned || x.done)).map(x => Math.round(((x.cleaned || x.done).at - x.start.at) / 60000)).filter(m => m > 0 && m < 600);
    const reach = p => { const need = Math.ceil(outIds.length * p); return outIds.length && outDone.length >= need ? outDone[need - 1] : null; };
    const d0 = new Date(date + "T00:00:00").getTime(), d1 = d0 + 864e5;
    const spans = dutySpans(dutyList, d1).map(sp => ({ ...sp, end: sp.end || Math.min(Date.now(), sp.start + DUTY_MAX) }));
    const hk = spans.filter(sp => sp.dept === "HK"), hours = [];
    for (let h = 6; h <= 23; h++) { const t = d0 + h * 3600000 + 1800000; hours.push({ h, future: d0 + h * 3600000 > Date.now(), hk: hk.filter(sp => sp.start <= t && sp.end > t).length, out: outDone.filter(x => x <= d0 + (h + 1) * 3600000).length }); }
    const hkHours = hk.reduce((a, sp) => a + Math.max(0, Math.min(sp.end, d1) - Math.max(sp.start, d0)), 0) / 3600000;
    const sheetN = new Set(Object.values(dd.assign || {}).flatMap(splitNames).map(normName)).size;
    const inDay = t => t >= d0 && t < d1;
    const req = st.tasks.filter(t => t.kind === "request" && inDay(t.createdAt)), reqDone = req.filter(t => t.doneAt);
    const dv = (st.delivAll || []).filter(d => d.date === date && !d.cancel), dvDone = dv.filter(d => d.done && d.done.at);
    return { date, has: !!(dayDoc(date) || (svcList || []).length || (dutyList || []).length), out: outIds.length, outDone: outDone.length, stay: stayIds.length, stayDone, first: starts[0] || null, t50: reach(0.5), t90: reach(0.9), t100: reach(1), last: outDone[outDone.length - 1] || null,
      by: [12, 13, 14, 15].map(h => outDone.filter(x => x <= d0 + h * 3600000).length), cleanMin: median(dur),
      hkPeak: Math.max(0, ...hours.map(x => x.hk)), hkHours: Math.round(hkHours * 10) / 10, sheetN, fo: new Set(spans.filter(sp => sp.dept === "FO").map(sp => sp.key)).size, fm: new Set(spans.filter(sp => sp.dept === "FM").map(sp => sp.key)).size,
      perHr: hkHours >= 1 ? Math.round((outDone.length + stayDone) / hkHours * 10) / 10 : null, perHead: sheetN ? Math.round((outDone.length + stayDone) / sheetN * 10) / 10 : null,
      req: req.length, reqDone: reqDone.length, reqMin: median(reqDone.map(t => Math.round((t.doneAt - t.createdAt) / 60000))), reqOpen: req.filter(t => Core.isOpen(t)).length,
      dv: dv.length, dvDone: dvDone.length, dvMin: median(dvDone.map(d => Math.round((d.done.at - d.at) / 60000))), hours };
  }
  // ---------- [web] 2026-11-30(3단계-1) 하루 마감 스냅샷 ----------
  // 자정이 지나면 켜 있는 기기 중 하나가 "어제" 기록을 한 번 저장한다(정해진 id → 여러 기기가 동시에 해도 1건, 0012 addOnce).
  // 기록은 추가만(0013: 고치기·지우기는 SYSTEM OWNER만). 관리자는 "지금 마감 기록"으로 수동 저장(자동 기록을 대신하지 않음).
  // 저장: 퇴실·입실 가능 수, 50/90/100% 시각, 단계별 소요 시간(가운데 값·표본), 부서별 열린·완료·지연·등록 업무, 근무 인원.
  // 열린·지연 업무는 "기록 시각(at)" 기준 — 자정 직후가 아니라 다음 날 아침에 처음 켠 기기가 저장했으면 그 시각의 값이다
  const COL_SNAP = "daySnap";
  const snapMed = a => ({ m: median(a), n: a.length });
  // [web] 2026-12-03 ERR-009 마감 기록용 불러오기: 서버에서 그날 것을 "다 받았을 때만" 돌려준다.
  //       실패·15초 시간 초과·연결 끊김은 오류로 알린다. 예전에는 loadDay처럼 빈 목록으로 바꿔서, 청소 기록을 못 받은 날도
  //       "퇴실 N · 입실 가능 0" 같은 빈 마감 기록이 저장됐고(정해진 id라 다음 기기가 다시 저장할 수도 없음) 고칠 수도 없었다
  const SNAP_WAIT = 15000;
  function loadDayStrict(col, date, label) {
    const why = e => new Error(`${label}을 불러오지 못했습니다(${(e && e.message) || e})`);
    const timeout = new Promise((r, rej) => setTimeout(() => rej(new Error(`${label}을 ${SNAP_WAIT / 1000}초 안에 다 받지 못했습니다`)), SNAP_WAIT));
    if (Store.listWhere) return Promise.race([Store.listWhere(col, "date", date).then(OPS.liveDocs).catch(e => { throw why(e); }), timeout]);
    return Promise.race([timeout, new Promise((res, rej) => { let off = null, done = false; const end = (f, v) => { if (done) return; done = true; f(v); setTimeout(() => { try { off && off(); } catch (e) {} }, 0); };
      off = Store.watchWhere(col, "date", date, list => end(res, OPS.liveDocs(list)), e => end(rej, why(e))); setTimeout(() => end(rej, new Error("시간 초과")), SNAP_WAIT); })]);
  }
  async function snapBuild(date, kind) {
    const [svc, duty] = await Promise.all([loadDayStrict(COL.roomSvc, date, "청소 기록"), loadDayStrict(COL_DUTY, date, "근무 기록")]);
    const x = dayStats(date, svc, duty), now = Date.now(), a = actor();
    const d0 = new Date(date + "T00:00:00").getTime(), d1 = d0 + 864e5, inDay = t => t >= d0 && t < d1;
    const mins = (p, q) => svc.filter(v => v[p] && v[q]).map(v => Math.round((v[q].at - v[p].at) / 60000)).filter(m => m >= 0 && m < 600);
    const depts = {};
    ["FO", "HK", "FM"].forEach(d => {
      const ts = st.tasks.filter(t => t.toDept === d);
      depts[d] = { open: ts.filter(Core.isOpen).length, late: ts.filter(t => Core.isOverdue(t, now)).length, done: ts.filter(t => t.doneAt && inDay(t.doneAt)).length, created: ts.filter(t => inDay(t.createdAt)).length };
    });
    return { v: 1, kind: kind || "auto", date, at: now, by: a.name || "", role: a.role, propertyId: OPS.CTX.propertyId,
      out: x.out, ready: x.outDone, stay: x.stay, stayDone: x.stayDone, t50: x.t50, t90: x.t90, t100: x.t100, by15: x.by[3],
      stages: { wait: snapMed(mins("co", "start")), clean: snapMed(mins("start", "cleaned")), insp: snapMed(mins("cleaned", "done")) },
      depts, duty: { HK: x.hkPeak, hkHours: x.hkHours, FO: x.fo, FM: x.fm }, req: x.req, reqDone: x.reqDone, ooo: Object.values(st.ooo || {}).filter(o => o.on).length, ...(OPS.HkLinen ? OPS.HkLinen.snapFields(svc, snapOcc(date)) : {}) };
  }
  // [web] 2026-12-08 하루 마감에 점유 · 판매 객실(현황판과 같은 정의: 비판매 · 판매 중지 제외, 입실 · 퇴실·입실 · 연박 = 점유). 예약표가 없는 날은 null
  function snapOcc(date) {
    const M = boardM(); if (!st.days[date] || !M || !M.rooms) return null;
    const sale = Object.keys(M.rooms).filter(id => !nsOf(id) && !oooOf(id));
    return { sale: sale.length, occ: sale.filter(id => { const s = roomState(id, date); return s && (s.stay === "입실" || s.stay === "퇴실·입실" || s.stay === "연박"); }).length };
  }
  const snapAuto = () => (st.snaps || []).filter(s0 => s0.kind !== "manual").sort((p, q) => p.date < q.date ? -1 : 1);
  let snapBusy = false;
  async function snapTick() {
    if (snapBusy || !st.store || !st.snapReady || st.readOnly || boardM() === DEMO) return;
    const y = OPS.Rooms.addDays(OPS.ymd(Date.now()), -1);
    if ((st.snaps || []).some(s0 => s0.id === "snap__" + y)) return;
    if (!dayDoc(y) && !manualOn(y)) return;   // 그날 객실 자료가 없으면 저장하지 않는다(빈 기록 방지)
    snapBusy = true;
    try {
      const doc = await snapBuild(y, "auto");
      if (Store.addOnce) await Store.addOnce(COL_SNAP, "snap__" + y, doc);
      else if (!(st.snaps || []).some(s0 => s0.id === "snap__" + y)) await Store.set(COL_SNAP, "snap__" + y, doc);
      if (st.snapErr) { st.snapErr = null; soon(); }
    } catch (e) { st.snapErr = { date: y, at: Date.now(), msg: (e && e.message) || String(e) }; soon(); /* 저장하지 않고 10분 뒤 다시(ERR-009) */ }
    finally { snapBusy = false; }
  }
  setInterval(snapTick, 10 * 60000);
  async function snapManual() {
    const T = OPS.ymd(Date.now()), doc = await snapBuild(T, "manual"), id = "snapm__" + T + "__" + new Date().toTimeString().slice(0, 5).replace(":", "");
    if (Store.addOnce) { if (!(await Store.addOnce(COL_SNAP, id, doc))) throw new Error("같은 분에 이미 저장했습니다."); } else await Store.set(COL_SNAP, id, doc);
    return doc;
  }
  document.addEventListener("click", async e => {
    if (!e.target.closest("[data-snap='now']")) return;
    if (!OPS.isMgr(st.role)) { flash("마감 기록은 관리자가 저장합니다."); return; }
    try { const d = await snapManual(); flash(`마감 기록 저장(${d.date} ${hm(d.at).split(" ")[1]}, 수동) — 자정 자동 기록은 따로 남습니다`); } catch (err) { flash(`마감 기록을 저장하지 않았습니다: ${eWhy(err)}`); }
  });
  // 미처리 추이 · 전일 대비(자동 기록만). 2일 미만이면 "데이터 부족"
  function snapTrend(D) {
    const S = snapAuto(), last = S[S.length - 1], prev = S[S.length - 2];
    const L = OPS.Dash.deptLoad(st.tasks, Date.now()), openNow = ["FO", "HK", "FM"].reduce((a, d) => a + ((L[d] || {}).open || 0), 0);
    if (!last) return { enough: false, n: 0, html: `<b class="na">데이터 부족</b><small>마감 기록 0일 · 자정이 지나면 하루씩 쌓입니다</small>` };
    const openLast = ["FO", "HK", "FM"].reduce((a, d) => a + (last.depts[d] || {}).open, 0);
    const diff = openNow - openLast, sign = diff > 0 ? "+" + diff : String(diff);
    const spark = S.slice(-7).map(s0 => ["FO", "HK", "FM"].reduce((a, d) => a + (s0.depts[d] || {}).open, 0));
    const mx = Math.max(1, ...spark), bars = spark.map(v => `<i style="height:${Math.max(2, Math.round(v / mx * 26))}px" title="${v}"></i>`).join("");
    return { enough: S.length >= 2, n: S.length, last, prev,
      html: `<b>${openNow}건 <small class="${diff > 0 ? "c-a" : ""}">어제 마감 ${openLast} · ${sign}</small></b><span class="snapsp" aria-label="최근 ${spark.length}일 마감 때 열린 업무 ${spark.join(", ")}">${bars}</span><small>${S.length >= 2 ? `최근 ${spark.length}일 마감 기록` : "마감 기록 1일 — 추이는 2일부터"}</small>` };
  }
  function snapCard() {
    const S = snapAuto().slice(-14).reverse(), M = (st.snaps || []).filter(s0 => s0.kind === "manual").length;
    const t = v => v ? hm(v).split(" ")[1] : "-", m = o => o && o.m != null && o.n >= 3 ? o.m + "분" : `<span class="sub" style="margin:0">표본 ${o ? o.n : 0}</span>`;
    const rows = S.map((s0, i) => { const p = S[i + 1], o = ["FO", "HK", "FM"].reduce((a, d) => a + (s0.depts[d] || {}).open, 0), po = p ? ["FO", "HK", "FM"].reduce((a, d) => a + (p.depts[d] || {}).open, 0) : null;
      return `<tr><td>${esc(s0.date.slice(5).replace("-", "/"))}</td><td class="num">${s0.ready}/${s0.out}</td><td class="num">${t(s0.t100)}</td><td class="num">${m(s0.stages.clean)}</td><td class="num">${m(s0.stages.insp)}</td><td class="num">${o}${po == null ? "" : ` <small>(${o - po > 0 ? "+" : ""}${o - po})</small>`}</td><td class="num">${["FO", "HK", "FM"].reduce((a, d) => a + (s0.depts[d] || {}).late, 0)}</td><td class="num">${s0.duty.HK || 0}</td></tr>`; }).join("");
    return `<section class="card snapc"><h2>하루 마감 기록 <span class="c">${snapAuto().length}일</span></h2>
      <p class="sub hint">자정이 지나면 켜 있는 기기가 어제 기록을 한 번 저장합니다(추가만, 고칠 수 없음). 열린·지연 업무는 기록 시각 기준. 표본 3건 미만인 소요 시간은 숫자 대신 표본 수.${M ? ` 수동 기록 ${M}건은 표에 넣지 않습니다.` : ""}</p>
      ${st.snapErr && !(st.snaps || []).some(s0 => s0.id === "snap__" + st.snapErr.date) ? `<p class="sub warnt" role="status">${esc(st.snapErr.date.slice(5).replace("-", "/"))} 마감 기록 저장 보류: ${esc(st.snapErr.msg)}. 빈 기록을 남기지 않으려고 저장하지 않았고 10분마다 다시 시도합니다(${esc(hm(st.snapErr.at).split(" ")[1])} 확인).</p>` : ""}
      ${S.length ? `<div class="scroll"><table class="snapt"><thead><tr><th>날짜</th><th class="num">입실 가능/퇴실</th><th class="num">모두 끝</th><th class="num">1실 청소</th><th class="num">인스펙 대기</th><th class="num">열린 업무(전일 대비)</th><th class="num">지연</th><th class="num">키핑 최대</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="empty">아직 마감 기록이 없습니다. 오늘 자정이 지나면 첫 기록이 생깁니다.</p>`}
      ${OPS.isMgr(st.role) ? `<button type="button" class="btn sm" data-snap="now">지금 마감 기록(수동)</button>` : ""}</section>`;
  }
  const olog = () => st.olog || (st.olog = { n: 7, sel: "", data: {}, busy: false });
  async function ologLoad(dates) {
    const O = olog(); if (O.busy) return; O.busy = true;
    try { for (const d of dates) { if (O.data[d]) continue; const [svc, duty] = await Promise.all([loadDay(COL.roomSvc, d), loadDay(COL_DUTY, d)]); O.data[d] = { svc, duty, at: Date.now() }; } }
    finally { O.busy = false; soon(); }
  }
  function ologChart(x) {
    const W = 640, H = 180, L = 30, R = 34, T = 14, B = 26, n = x.hours.length, bw = (W - L - R) / n, maxHk = Math.max(1, x.hkPeak), maxOut = Math.max(1, x.out);
    const X = i => L + i * bw, Yh = v => H - B - v / maxHk * (H - T - B), Yo = v => H - B - v / maxOut * (H - T - B);
    const bars = x.hours.map((o, i) => `<rect x="${X(i) + 2}" y="${Yh(o.hk)}" width="${bw - 4}" height="${H - B - Yh(o.hk)}" class="ob-bar"><title>${o.h}시 키핑 근무 ${o.hk}명</title></rect>`).join("");
    const past = x.hours.filter(o => !o.future);   // 오늘은 지금 시각까지만 선을 긋는다
    const line = past.map((o, i) => `${i ? "L" : "M"}${X(i) + bw / 2},${Yo(o.out)}`).join(" ");
    const dots = past.map((o, i) => `<circle cx="${X(i) + bw / 2}" cy="${Yo(o.out)}" r="3" class="ob-dot"><title>${o.h + 1}시까지 퇴실 정비 완료 ${o.out}/${x.out}</title></circle>`).join("");
    const ticks = x.hours.filter((o, i) => i % 2 === 0).map(o => `<text x="${X(o.h - 6) + bw / 2}" y="${H - 8}" class="ob-t">${o.h}</text>`).join("");
    return `<svg class="ochart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(x.date)} 시간대별 키핑 근무 인원과 퇴실 정비 누적 완료">
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="ob-ax"/>${bars}<path d="${line}" class="ob-line"/>${dots}${ticks}
      <text x="${L - 4}" y="${T + 4}" class="ob-t" text-anchor="end">${maxHk}명</text><text x="${W - R + 4}" y="${T + 4}" class="ob-t">${maxOut}실</text></svg>
      <p class="olg"><span class="k bar"></span>키핑 근무 인원(시간대) <span class="k line"></span>퇴실 정비 누적 완료</p>`;
  }
  function opsLogCard() {
    const O = olog(), today = OPS.ymd(Date.now()), dates = [];
    for (let i = 0; i < O.n; i++) dates.push(OPS.ymd(Date.now() - i * 864e5));
    const live = d => d === today && st.rdate === today;   // 오늘을 보고 있으면 실시간 값
    const need = dates.filter(d => !live(d) && !O.data[d]);
    if (need.length && !O.busy) setTimeout(() => ologLoad(need), 0);
    const rows = dates.map(d => live(d) ? dayStats(d, Object.values(st.svc || {}).filter(x => String(x.id || "").startsWith(today + "__")), dutyEvents().filter(e => e.date === today)) : O.data[d] ? dayStats(d, O.data[d].svc, O.data[d].duty) : null);
    const sel = O.sel && dates.includes(O.sel) ? O.sel : today, xs = rows.find(x => x && x.date === sel);
    O.rows = rows.filter(Boolean);
    const f = v => v == null ? "—" : v, tm = t => t ? hhm(t) : "—", mn = m => m == null ? "—" : D2(m);
    const tr = x => !x.has ? `<tr class="nod"><td>${esc(x.date.slice(5).replace("-", "/"))}</td><td colspan="7">기록 없음(예약표·청소·근무 기록이 없는 날)</td></tr>` : `<tr class="${x.date === sel ? "on" : ""}" data-ologsel="${esc(x.date)}"><td>${esc(x.date.slice(5).replace("-", "/"))}</td><td>${x.hkPeak || "—"} / ${x.sheetN || "—"}</td><td>${x.outDone}/${x.out}</td><td>${tm(x.t50)} · ${tm(x.t90)} · ${tm(x.t100)}</td><td>${x.by.join(" · ")}</td><td>${f(x.perHr)}${x.perHead != null ? ` <small>(1인 ${x.perHead})</small>` : ""}</td><td>${x.req} <small>${mn(x.reqMin)}</small></td><td>${x.dv} <small>${mn(x.dvMin)}</small></td></tr>`;
    return `<section class="card olog" id="olog"><div class="rbar" style="margin:0"><h2 style="margin:0">운영 기록 <span class="sub" style="margin:0;font-weight:500">인원 · 정비 · 고객 요청</span></h2>
        <div class="chips">${[7, 14, 30].map(n => `<button type="button" data-ologn="${n}" aria-pressed="${O.n === n}">${n}일</button>`).join("")}</div><button type="button" class="btn sm" data-olog="csv">CSV 내려받기</button></div>
      ${xs ? `<h3 class="mini" style="margin-top:10px">${esc(sel.slice(5).replace("-", "/"))} 시간대별</h3>${ologChart(xs)}
        <p class="sub" style="margin:4px 0 0">키핑 근무 최대 <b>${xs.hkPeak}</b>명(근무 ${xs.hkHours}시간) · 청소표 담당 ${xs.sheetN}명 · 프론트 ${xs.fo} · 시설 ${xs.fm} | 퇴실 정비 ${xs.outDone}/${xs.out}실, 첫 시작 ${tm(xs.first)}, 50% ${tm(xs.t50)}, 90% ${tm(xs.t90)}, 끝 ${tm(xs.t100)}${xs.t100 ? "" : ` (마지막 완료 ${tm(xs.last)})`} · 1실 청소 ${mn(xs.cleanMin)} · 재실 정비 ${xs.stayDone}/${xs.stay} | 고객 요청 ${xs.req}건(완료 ${xs.reqDone}, 처리 ${mn(xs.reqMin)}${xs.reqOpen ? `, 열림 ${xs.reqOpen}` : ""}) · 불출 ${xs.dv}건(처리 ${mn(xs.dvMin)})</p>` : ""}
      <div class="scroll"><table class="ologt"><thead><tr><th>날짜</th><th>키핑 근무 최대 / 청소표 담당</th><th>퇴실 정비</th><th>50% · 90% · 끝</th><th>12·13·14·15시 완료</th><th>방/인·시간</th><th>고객 요청 <small>처리</small></th><th>불출 <small>처리</small></th></tr></thead>
      <tbody>${rows.map(x => x ? tr(x) : "").join("")}</tbody></table></div>
      ${need.length ? `<p class="sub">지난 ${need.length}일 기록을 불러오는 중…</p>` : ""}
      <p class="sub hint">처리 시간은 가운데 값(등록 → 완료). 근무 인원은 "근무 시작"을 누른 사람 기준이라, 누르지 않은 날은 청소표 담당 수로 비교하십시오. 방/인·시간 = (퇴실+재실 정비 완료) ÷ 키핑 근무 시간 합. 줄을 누르면 위 그래프가 그날로 바뀝니다.</p></section>`;
  }
  const D2 = m => m >= 60 ? Math.floor(m / 60) + "시간 " + (m % 60) + "분" : m + "분";
  function ologCsv() {
    const rows = (olog().rows || []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
    const H = ["날짜", "키핑근무최대", "키핑근무시간", "청소표담당", "프론트근무", "시설근무", "퇴실", "퇴실완료", "첫시작", "50%", "90%", "끝", "12시완료", "13시완료", "14시완료", "15시완료", "1실청소분", "재실", "재실완료", "방per인시간", "1인당", "고객요청", "요청완료", "요청처리분", "불출", "불출완료", "불출처리분"];
    const L = rows.map(x => [x.date, x.hkPeak, x.hkHours, x.sheetN, x.fo, x.fm, x.out, x.outDone, hhm(x.first), hhm(x.t50), hhm(x.t90), hhm(x.t100), ...x.by, x.cleanMin ?? "", x.stay, x.stayDone, x.perHr ?? "", x.perHead ?? "", x.req, x.reqDone, x.reqMin ?? "", x.dv, x.dvDone, x.dvMin ?? ""]);
    // [web] 2026-12-08 공통 함수(web/csv.js)로: 모양 그대로 + 엑셀 수식 막기 · 개인 계정만 · 감사 기록 자리. 파일 이름은 예전 그대로
    if (OPS.Csv) { try { OPS.Csv.download({ kind: "olog", title: "운영기록", file: `운영기록_${OPS.ymd(Date.now())}.csv`, cols: H.map((h, i) => ({ k: "c" + i, h, v: r => r[i] })), rows: L }); } catch (e) { flash(e.message || String(e)); } return; }
    const csv = "﻿" + [H].concat(L).map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `운영기록_${OPS.ymd(Date.now())}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  document.addEventListener("click", e => {
    const n = e.target.closest("[data-ologn]"); if (n) { olog().n = +n.dataset.ologn; render(); return; }
    const r = e.target.closest("[data-ologsel]"); if (r) { olog().sel = r.dataset.ologsel; render(); return; }
    if (e.target.closest('[data-olog="csv"]')) ologCsv();
  });

  // ---------- [web] 교대·인수인계 + 근무 마감(1차) ----------
  // 남은 것을 부서별로 자동으로 모으고, 다음 근무자에게 메모를 남긴다. 남은 것이 있으면 이유를 적어야 마감된다.
  // 기록(handovers)은 추가만 된다(DB에서도 고치기·지우기 막음).
  const COL_HV = "handovers";
  // ---------- [web] 2026-12-07 재실 안내 발송(대표 결정 ⑮⑯⑰) ----------
  //   재실 객실마다 [안내 보냄] 1번(수단은 마지막에 고른 것이 기본) → 누가 · 언제 · 수단이 청소 기록의 sent 칸에 남는다(0021: 프론트 · 관리만 쓰기). DB 변경 없음
  //   마감 = 야간 근무 끝 = 주간 근무 시작 시각(설정 한 곳, OPS.CTX.dayStart). 그 전 = 할 일 줄 · 그 뒤 = 경고 줄. 야간 근무 시작 시각부터는 그날 안내를 더 세지 않는다
  //   대상 = 오늘 재실 줄. 세지 않는 방 = 청소 완료 · 손님 요청을 사람이 이미 적은 방 · 고정 규칙으로 오늘 청소가 없는 방(보냈으면 눌러서 남길 수는 있다)
  //   연락처 · 문자 내용은 다루지 않는다(0028 전 — 번호는 청소표에서). 실제로 보냈는지는 확인하지 못한다(누른 기록을 믿는다)
  const NOTE_VIA = ["문자", "왓츠앱", "라인", "위챗", "전화"];
  const noteVia = () => { const v = mem.get("noteVia", ""); return NOTE_VIA.includes(v) ? v : NOTE_VIA[0]; };
  const noteCan = () => st.role === "FO" || OPS.isMgr(st.role);
  const noteWhy = x => { const s = x.s || {}; return s.done ? "청소 완료" : s.reply && (!s.reply.auto || s.reply.auto === "sheetNewer") ? "요청 받음" : OPS.Svc.ruleSkip(x) ? "고정 규칙 · 오늘 청소 없음" : ""; };
  const noteNo = x => (multiB() ? (x.r.building || bName(x.r.b) || "") + " " : "") + x.r.no;
  function noteParts(rows) {
    const P = { need: [], sent: [], off: [] }, ord = (a, b) => String(a.r.b).localeCompare(String(b.r.b)) || (+a.r.no - +b.r.no);
    rows.forEach(x => { if (x.type !== "stay") return; (x.s && x.s.sent ? P.sent : noteWhy(x) ? P.off : P.need).push(x); });
    P.need.sort(ord); P.off.sort(ord); P.sent.sort((a, b) => (b.s.sent.at || 0) - (a.s.sent.at || 0));
    return P;
  }
  // 지금 단계: "night" = 마감 전(자정 ~ 주간 근무 시작) · "late" = 마감 지남 · "off" = 야간 근무 시작 뒤(그날 안내는 더 세지 않는다)
  function noteWin(now = Date.now()) {
    const d = new Date(now), m = d.getHours() * 60 + d.getMinutes(), ds = hm2m(OPS.CTX.dayStart), ns = hm2m(OPS.CTX.nightStart);
    if (ds == null) return "late";
    return ns != null && ns > ds && m >= ns ? "off" : m >= ds ? "late" : "night";
  }
  // 첫 화면 줄 · 인수인계에 올릴 것. 다른 날을 보는 중이거나 청소 기록을 아직 못 받았으면 null = 모름(숫자를 지어내지 않는다)
  function noteNow() {
    const today = OPS.ymd(Date.now()), w = noteWin();
    if (!noteCan() || w === "off" || st.rdate !== today || boardM() === DEMO) return null;
    if (!(dayDoc(today) || manualOn(today))) return { w, nodata: true, need: [], sent: [], off: [] };
    if (st.svcGot !== today) return null;
    const sc = !OPS.isMgr(st.role) && bScoped() ? scopeB() : "";
    return Object.assign({ w, sc }, noteParts(svcRows().filter(x => !sc || x.r.b === sc)));
  }
  const noteDue = w => { const dl = OPS.CTX.dayStart || ""; return !dl || w === "off" ? "" : w === "late" ? ` · 마감 ${esc(dl)} 지남` : ` · ${esc(dl)}까지`; };
  // 어느 화면에서든 맨 위에 뜨는 줄(프론트 · 관리). 청소·재실 화면에는 카드가 있어 생략
  function noteBar() {
    if (st.locked || fieldSimple() || !st.store || st.tab === "svc") return "";
    const N = noteNow(); if (!N) return "";
    if (N.nodata) return `<div class="notebar" role="status"><span>재실 안내: 오늘 객실 상태(예약표)가 아직 없어 보낼 방을 알 수 없습니다.</span><button type="button" class="btn sm" data-tab="svc">청소·재실</button></div>`;
    return "";   // 2026-12-18 Ops 지시: 안 보낸 방 줄은 미마감 띠의 진행 막대 "재실 안내 n/전체"(마감 지나면 띠에 긴급)로 합침
  }
  // [web] 2026-12-12 「재실 안내」는 「청소 · 재실」 표 안으로(대표 지시 12/11 09:31 UTC). 전 카드의 기능: 안 보낸 수 · 마감 · 수단 · 방마다 [보냄] · 번호 · 보낸 방 [취소] · 보내지 않아도 되는 방
  //   noteTbl = 오늘 · 프론트 · 관리일 때 그 동 줄을 셋으로 나눔(noteParts 그대로). 다른 날 · 키핑 · 시설 = null(칸 없음)
  function noteTbl(list) {
    const today = OPS.ymd(Date.now());
    if (!noteCan() || st.rdate !== today) return null;
    const P = noteParts(list);
    if (!P.need.length && !P.sent.length && !P.off.length) return null;
    const GL = OPS.Guest && OPS.Guest.can() ? OPS.Guest.peekList(today) : null;
    return { P, GL, gm: (GL && GL.map) || {}, off: new Set(P.off.map(x => x.id)), w: noteWin() };
  }
  // 줄마다 「안내」 칸: 안 보냄 = 번호(0028, 누르면 전화) + [보냄] · 보냄 = ✓ 수단 시각 + [취소] · 보내지 않아도 됨 = 이유 + [보냄](눌러서 남길 수 있음)
  function noteCell(x, NT) {
    if (x.type !== "stay") return "";
    const no = esc(x.r.no), g = NT.gm[x.id], s = x.s || {};
    if (s.sent) return `<span class="notes1" title="${esc(nameOf(s.sent.uid, s.sent.by) || s.sent.by || "")}">✓ ${esc(s.sent.via || "")}${s.sent.via ? " " : ""}${esc(tAt(s.sent))}</span><button type="button" class="lnk notex" data-svc="unsend" data-id="${esc(x.id)}" aria-label="${no}호 안내 보냄 취소">취소</button>`;
    if (NT.off.has(x.id)) return `<span class="noteoff">${esc(noteWhy(x))}</span><button type="button" class="lnk" data-svc="send" data-id="${esc(x.id)}" aria-label="${no}호 안내 보냄">보냄</button>`;
    const ph = g && g.phone1 ? (guestDup(x.id) ? `<span class="gdup">${GUEST_DUP}</span>` : gPhone(g.phone1, g.phone1Src) + (g.phone2 ? gPhone(g.phone2, g.phone2Src) : "")) : "";   // [web] 2026-12-16 한 방에 손님 줄 2개 이상 → 번호 대신 「예약표 확인」
    return `${ph ? `<span class="notect">${ph}</span>` : ""}<button type="button" class="noteb1" data-svc="send" data-id="${esc(x.id)}" aria-label="${no}호 안내 보냄">보냄</button>`;
  }
  // 표 위 한 줄(id sv-note — 첫 화면 [보내기]가 여기로): 안 보낸 수 · 마감 · 수단 · 다른 동
  function noteHead(NT) {
    const P = NT.P, w = NT.w, via = noteVia(), sc = !OPS.isMgr(st.role) && bScoped() ? scopeB() : "", GL = NT.GL;
    const others = multiB() ? boardM().buildings.filter(b => b.id !== st.svcB && (!sc || b.id === sc)).map(b => ({ b, n: noteParts(svcRows().filter(x => x.r.b === b.id)).need.length })).filter(o => o.n) : [];
    return `<div class="ctnote ${P.need.length && w === "late" ? "late" : ""}" id="sv-note"><div class="ctnt"><b>재실 안내</b> ${P.need.length ? `안 보낸 방 <b class="c">${P.need.length}</b>실${noteDue(w)}` : `<span class="c" hidden>0</span>`}${P.sent.length ? ` · <span class="ntsent">보낸 방 <b>${P.sent.length}</b>실</span>` : ""}${P.off.length ? ` · 보내지 않아도 되는 방 ${P.off.length}실` : ""}</div>
      ${P.need.length ? `<p class="sub">손님께 안내를 보낸 뒤 그 방 줄의 [보냄]을 누르면 누가 · 언제 · 무엇으로 보냈는지 남습니다. ${GL && !GL.err ? "번호를 누르면 전화, [문자]는 안내 문구가 채워진 문자가 열립니다." : "번호는 청소표에서 봅니다."}</p>${GL && GL.err ? `<p class="w">${esc(GL.err)}</p>` : ""}${GL ? gStaleLine() : ""}` : P.sent.length ? `<p class="okline">✓ ${others.length ? esc(bName(st.svcB)) + " 방은 " : ""}모두 보냈습니다.</p>` : ""}
      ${P.need.length || P.off.length ? `<div class="chips notevia" role="group" aria-label="보낸 수단"><span class="nvl">수단</span>${NOTE_VIA.map(v => `<button type="button" data-notevia="${esc(v)}" aria-pressed="${v === via}">${esc(v)}</button>`).join("")}</div>` : ""}
      ${others.map(o => `<p class="sub" style="margin:4px 0"><button type="button" class="lnk" data-svcb="${esc(o.b.id)}">${esc(o.b.name)} 안 보낸 방 ${o.n}실 보기</button></p>`).join("")}
    </div>`;
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const v = t.closest("[data-notevia]");
    if (v) { if (NOTE_VIA.includes(v.dataset.notevia)) mem.set("noteVia", v.dataset.notevia); render(); return; }
    if (t.closest("[data-notego]")) {
      const N = noteNow(), x = N && N.need[0];
      st.tab = "svc"; st.bf = ""; st.asgBoard = false; st.svq = ""; st.asgWho = ""; st.ctF = x ? "note" : st.ctF;   // [web] 2026-12-12 안 보낸 방만 걸러 표로
      if (x) mem.set("ctView", "table");
      if (x && multiB()) st.svcB = x.r.b;
      render();
      const el = $("sv-note"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" });
    }
  });
  function roomLeft() {
    const rows = st.rdate === OPS.ymd(Date.now()) ? svcRows() : [];
    const s = x => x.s || {};
    return {
      all: rows,
      outNot: rows.filter(x => x.type === "out" && s(x).co && !s(x).done && !s(x).ext),
      outPre: rows.filter(x => x.type === "out" && !s(x).co && !s(x).done && !s(x).ext),
      stayNot: rows.filter(x => x.type === "stay" && !s(x).done && OPS.Svc.hkTodo(x)),
      vip: Object.keys(st.svc || {}).filter(id => vipDoc(id) && !st.svc[id].vipOk)
    };
  }
  // [web] 2026-12-07 ERR-037: "남은 것"은 내 몫만 센다. 이유 필수도 내 몫이 있을 때만.
  //   내 몫 = 우리 부서로 온 업무 가운데 지금 할 것(접수 · 진행 중) + 불출 + 객실(키핑 = 청소 · 점검, 프론트 = 퇴실 시각이 지난 퇴실 처리, VIP 인스펙)
  //   따로 = 상대 확인 기다림(완료 보고함) · 보류 · 다른 부서 몫 · 다른 동 · 아직 퇴실 시각 전 — 보여 주기만 하고 이유를 묻지 않는다
  //   동: 근무 동이 있는 일반 직원(bScoped)은 근무 동만. 키핑 일반 직원은 오늘 내 담당 방이 하나라도 있으면 내 방만(배정이 없으면 동 기준)
  const hvSolo = r => r === "HK" && (OPS.Auth ? OPS.Auth.kind === "personal" && OPS.Auth.role === "staff" && !(OPS.Auth.owner || OPS.Auth.head || OPS.Auth.lead || OPS.Auth.admin)
    : mem.get("staffTest", "") === "1" && mem.get("staffTestLead", "") !== "1" && mem.get("staffTestHead", "") !== "1");
  const iGa = w => { const c = String(w || "").charCodeAt(String(w || "").length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? "이" : "가"; };
  function leftParts(r) {
    const mgr = OPS.isMgr(r), R = roomLeft(), M = boardM(), mine = [], other = [];
    const sc = !mgr && bScoped() ? scopeB() : "";
    const inB = b => !sc || !b || b === sc, rb = x => (x.r && x.r.b) || "";
    const add = (L, label, n, tab, note) => { if (n) L.push({ label, n, tab, note: note || "" }); };
    const T = st.tasks.filter(t => Core.isOpen(t) && (mgr || t.toDept === r)), Tb = T.filter(t => inB(taskB(t)));
    const wait = Tb.filter(t => t.status === "완료 대기").length, hold = Tb.filter(t => t.status === "보류").length;
    add(mine, mgr ? "열린 업무(전 부서)" : "우리 부서로 온 열린 업무", Tb.length - wait - hold, "work", "접수 · 진행 중");
    const dl = st.deliv.filter(d => inB(d.b));
    add(mine, r === "FO" ? "키핑이 못 한 불출" : "진행 중 불출", r === "HK" || mgr ? dl.filter(OPS.Desk.isOpen).length : r === "FO" ? dl.filter(d => d.fail && !d.cancel).length : 0, "work");
    add(other, "상대 확인 기다림", wait, "work", "완료 보고를 했고 요청한 쪽의 확인을 기다립니다");
    add(other, holdName(mgr), hold, "work");
    add(other, "다른 동 업무", T.length - Tb.length, "work");
    // [web] 2026-12-07 ERR-089: 우리가 다른 부서로 보낸 일 가운데 아직 안 끝난 것 — 내 몫은 아니지만 다음 근무자가 알아야 한다(긴급은 호수까지). 인수인계 기록의 "따로 보는 것"에 함께 남는다
    if (r === "FO") {   // 프론트만: 24시간 교대로 인수인계를 주고받는 부서. 키핑 · 시설 일반 직원의 인수인계에는 넣지 않는다(부서 전체 몫이라 개인 인수인계가 늘어남)
      const sent = st.tasks.filter(t => t.fromDept === r && t.toDept && t.toDept !== r && Core.isOpen(t) && t.status !== "완료 대기" && inB(taskB(t)));
      const hot = sent.filter(t => t.priority === "긴급");
      if (sent.length) other.push({ key: "sent", label: "다른 부서로 보낸 일 · 아직 안 끝남", n: sent.length, tab: "work", note: hot.length ? `긴급 ${hot.length}건 포함` : "", nos: hot.slice(0, 30).map(t => (t.room || "위치 없음") + " " + OPS.deptName(t.toDept) + " 긴급") });
    }
    if (r !== "FM") {
      const me = myName(), hk = R.stayNot.concat(R.outNot);
      const solo = hvSolo(r) && !!me && R.all.some(x => isMine(x.id, me));   // 오늘 내 담당 방이 하나라도 있는 키핑 일반 직원(다 끝낸 뒤에도 내 방 기준 그대로)
      const own = x => inB(rb(x)) && (!solo || isMine(x.id, me));
      const due = x => coLate(x, st.rdate);
      if (r !== "FO") {
        add(mine, "청소 안 된 재실", R.stayNot.filter(own).length, "svc", "요청·기본 정비가 있는데 아직 완료 안 됨");
        add(mine, "퇴실 완료 후 아직 입실 가능 아님", R.outNot.filter(own).length, "svc", "청소 중·인스펙 대기");
        if (solo) add(other, "다른 직원 방 · 담당 없는 방", hk.filter(x => inB(rb(x)) && !isMine(x.id, me)).length, "svc");
      } else add(other, "키핑 몫 · 퇴실 완료 후 아직 입실 가능 아님", R.outNot.filter(x => inB(rb(x))).length, "svc", "청소 중·인스펙 대기");
      if (r !== "HK") {
        add(mine, "퇴실 시각이 지났는데 퇴실 처리 안 된 객실", R.outPre.filter(x => inB(rb(x)) && due(x)).length, "svc");
        add(other, "아직 퇴실 시각 전인 퇴실 객실", R.outPre.filter(x => inB(rb(x)) && !due(x)).length, "svc");
      }
      add(mine, "VIP 인스펙 안 끝남", R.vip.filter(id => inB((M.rooms[id] || {}).b)).length, "svc");
      if (r === "FO") {   // [web] 2026-12-07 재실 안내 발송: 안 보낸 방은 프론트의 남은 일 — 호수와 함께 인수인계에 남는다(noteNow가 근무 동만 센다)
        const N = noteNow();
        if (N && N.need.length) mine.push({ label: "재실 안내 안 보낸 방", n: N.need.length, tab: "svc", note: "", nos: N.need.slice(0, 400).map(noteNo) });
        // [web] 2026-12-18 결정 284(설계 메모 4-2): 오늘 입실인데 [입실](노쇼 칸이 생기면 [노쇼]도) 안 된 방 — 다음 근무가 받아 확인. DB 변경 없음(판정 = roomPhase)
        //   "따로 보는 것"에 둔다: 손님이 아직 안 온 것은 내가 못 한 일이 아니라 이유를 묻지 않는다(ERR-037 내 몫 기준). 18시 전 근무 끝에는 넣지 않는다(오후 입실 전이라 당연히 남음)
        if (M && M !== DEMO && M.rooms && st.rdate === OPS.ymd(Date.now()) && new Date().getHours() >= 18) {
          const arr = Object.keys(M.rooms).filter(id => inB(M.rooms[id].b) && roomPhase(id, roomState(id, st.rdate)) === "arrive").map(id => ({ id, r: M.rooms[id] }));
          if (arr.length) other.push({ label: "입실 처리 안 된 방", n: arr.length, tab: "board", note: "오늘 입실 손님 — 왔으면 [입실], 안 왔으면 다음 근무가 확인", nos: arr.slice(0, 400).map(noteNo) });
        }
      }
      if (sc) add(other, "다른 동 객실", (r === "FO" ? R.outPre : hk).filter(x => !inB(rb(x))).length, "svc");
    }
    const sum = L => L.reduce((a, x) => a + x.n, 0);
    return { mine, other, tot: sum(mine), oth: sum(other), sc, basis: r !== "FM" && hvSolo(r) && !!myName() && R.all.some(x => isMine(x.id, myName())) ? "내 담당 방" : sc ? bName(sc) : "" };
  }
  const hvOf = r => (st.handovers || []).filter(h => OPS.isMgr(r) || h.dept === r).sort((a, b) => b.at - a.at);
  function shiftView() {
    const r = st.role, P = leftParts(r), L = P.mine, tot = P.tot, hos = hvOf(r).slice(0, 20), S0 = shiftStart(), dn = OPS.deptName(r);
    const mine = hos.find(h => h.dept === r && h.at >= S0);
    const hvRow = (x, cls) => `<button type="button" class="hvi ${cls}" data-tab="${x.tab}"><b>${esc(x.label)}</b><span class="c">${x.n}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</button>`;
    const leftCard = `<section class="card"><h2>지금 남은 것 <span class="c">${tot}</span></h2><p class="sub hint">${esc(dn)}${iGa(dn)} 지금까지 할 수 있었는데 아직 끝내지 않은 것만 셉니다${P.basis ? `(${esc(P.basis)} 기준)` : ""}. 누르면 그 화면으로 갑니다.</p>
      ${L.length ? `<div class="hvl">${L.map(x => hvRow(x, "")).join("")}</div>` : `<p class="okline">남은 것이 없습니다.</p>`}
      ${P.other.length ? `<h3 class="hvoh">따로 보는 것 <span class="c">${P.oth}</span></h3><p class="sub hint">상대 확인을 기다리거나, 다른 부서 · 다른 동 몫이거나, 아직 때가 안 된 것입니다. 남은 것에 넣지 않고 이유도 묻지 않습니다.</p><div class="hvl">${P.other.map(x => hvRow(x, "oth")).join("")}</div>` : ""}</section>`;
    const onD = !!myDuty();
    const form = `<section class="card" id="hvEnd"><h2>근무 끝</h2>${mine ? `<p class="sub">이번 근무에 보낸 인수인계: ${esc(hm(mine.at))} · ${esc(nameOf(mine.uid, mine.by) || mine.by || "")}. 다시 보내면 새 기록이 더해집니다.</p>` : ""}
      <p class="sub">근무를 마칠 때 누릅니다. 남은 내 일과 메모가 다음 근무자에게 <b>인수인계</b>됩니다.${onD ? "" : " 근무 시작을 누르지 않았어도 인수인계를 남길 수 있습니다."}</p>
      <div class="acts"><button type="button" class="btn main" data-hvsend="1">근무 끝${tot ? ` · 남은 내 일 ${tot}건` : ""}</button></div></section>`;
    const list = `<section class="card"><h2>인수인계 기록 <span class="c">${hos.length}</span></h2>${hos.length ? `<div class="hvh">${hos.map(h => `<div class="hvr"><div class="sh"><b>${esc(hm(h.at))}</b> <span class="dc dc-${esc(h.dept)}">${icon(h.dept, 14)}${esc(OPS.deptName(h.dept))}</span> ${esc(nameOf(h.uid, h.by) || h.by || "")}${h.leftTotal ? ` · <span class="warnt">남긴 일 ${h.leftTotal}건</span>` : " · 남긴 일 없음"}${h.other && h.other.length ? ` · 따로 ${h.other.reduce((n, x) => n + (x.n || 0), 0)}건` : ""}</div>
        ${h.toAt ? `<div class="sx">받는 사람: ${esc(hvToText(h.dept, h.b || "", h.toAt))}</div>` : ""}${h.memo ? `<div class="sx">메모: <span data-noi18n>${esc(h.memo)}</span></div>` : ""}${h.why ? `<div class="sx">이유: ${esc(h.why)}</div>` : ""}${h.left && h.left.length ? `<div class="sx w">${h.left.map(x => esc(x.label) + " " + x.n + hvNos(x)).join(" · ")}</div>` : ""}${h.other && h.other.length ? `<div class="sx">따로: ${h.other.map(x => esc(x.label) + " " + x.n).join(" · ")}</div>` : ""}${hvStatus(h)}</div>`).join("")}</div>` : `<div class="empty">아직 인수인계 기록이 없습니다.</div>`}</section>`;
    return `<div class="cols"><div>${dutyCard()}${leftCard}${form}</div><div>${list}${csvBox("hv", "인수인계 기록")}</div></div>`;
  }
  function closeShift() { return oneAtATime("closeShift", closeShiftNow); }
  async function closeShiftNow() {
    const r = st.role, P = leftParts(r), L = P.mine, tot = P.tot, a = actor();
    const memo = OPS.mask(String(($("hvMemo") || {}).value || "").trim()).slice(0, 500), why = OPS.mask(String(($("hvWhy") || {}).value || "").trim()).slice(0, 300);
    if (tot && !why) { flash("남은 일이 있으면 넘기는 이유를 적어 주십시오."); if ($("hvWhy")) $("hvWhy").focus(); return; }
    try {
      const b = hvToB(), toAt = nextShiftStart(), onD = !!myDuty();
      await Store.add(COL_HV, Object.assign({ dept: r, date: OPS.ymd(Date.now()), at: Date.now(), shiftStart: shiftStart(), by: a.name || "", uid: a.uid || "", role: r, propertyId: OPS.CTX.propertyId, memo, why, leftTotal: tot, left: L.map(x => Object.assign({ label: x.label, n: x.n }, x.nos && x.nos.length ? { nos: x.nos } : {})), other: P.other.map(x => Object.assign({ label: x.label, n: x.n }, x.key ? { key: x.key } : {}, x.nos && x.nos.length ? { nos: x.nos } : {})), basis: P.basis, toAt, rule: 3 }, b ? { b } : {}));   // rule 2 = 내 몫만 셈(ERR-037) · rule 3 = 받는 사람(동 b · 다음 근무 toAt) + 받음 표시(2026-12-07 인수인계 정리)
      if (onD) await dutyEndMine();   // 인수인계를 남기면 근무 끝도 함께
      if ($("dlg").open && $("dlgBody").querySelector("#hvForm")) $("dlg").close();
      flash(`인수인계를 남겼습니다${tot ? ` (남긴 일 ${tot}건)` : ""}${onD ? " · 근무 끝" : ""}. 받는 사람: ${hvToText(r, b, toAt)} — 받으면 인수인계 기록에 "받음"으로 보입니다.`);
    } catch (e) { flash("인수인계 실패: " + eWhy(e)); }
    render();
  }
  document.addEventListener("submit", e => { if (e.target.id === "hvForm") { e.preventDefault(); closeShift(); } });
  // ---------- [web] 2026-12-07 인수인계 정리(대표 결정 — 이름은 근무 시작 · 근무 끝 · 인수인계 셋만) ----------
  //   보냄: [근무 끝] → 인수인계 창(남은 내 일 자동 + 이유 + 메모, 받는 사람 = 부서 · 동 · 다음 근무 시각) → [인수인계하고 근무 끝]
  //   받음: [근무 시작] → 받을 것이 있으면 "인수인계 받기" 창 → [확인했습니다] 1번 = 메모 읽음(handoffs.hv) + 넘겨받은 일 확인
  //   보낸 사람은 인수인계 기록에서 "받음: 이름 · 시각" / "아직 아무도 받지 않음"을 본다. 다음 근무 시작 1시간 뒤에도 그대로면 부서장 미마감 줄에 뜬다
  //   저장 이름(handovers · handoffs)과 추가만 되는 규칙은 그대로. 새 칸: handovers b · toAt · rule 3, handoffs hv — DB 변경 없음
  const nextClock = (hhmm, now) => { const mm = hm2m(hhmm); if (mm == null) return 0; const d = new Date(now); d.setHours(Math.floor(mm / 60), mm % 60, 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); };
  const nextShiftStart = (now = Date.now()) => { const L = [nextClock(OPS.CTX.dayStart, now), nextClock(OPS.CTX.nightStart, now)].filter(Boolean); return L.length ? Math.min(...L) : 0; };
  const HV_WIN = 18 * 3600000, HV_LATE = 3600000;
  const hvNos = x => x && Array.isArray(x.nos) && x.nos.length ? ` <small class="hvnos">(${esc(x.nos.slice(0, 30).join(", "))}${x.nos.length > 30 ? ` 외 ${x.nos.length - 30}실` : ""})</small>` : "";   // [web] 2026-12-07 남은 일에 붙는 호수(재실 안내 안 보낸 방)
  const hvSent = h => ((h && h.other) || []).filter(x => x && x.key === "sent" && x.n);   // [web] 2026-12-07 ERR-089 다른 부서로 보낸 일(아직 안 끝남) — 긴급이 있으면 받을 내용으로 친다
  const hvHas = h => !!(h && (h.memo || h.why || h.leftTotal || hvSent(h).some(x => x.nos && x.nos.length)));   // 받을 내용이 있는 인수인계(메모 · 이유 · 남긴 일)
  const hvRecv = h => (st.handoffs || []).filter(x => Array.isArray(x.hv) && x.hv.includes(h.id)).sort((a, b) => a.at - b.at)[0] || null;   // 이 인수인계를 받은 기록
  const hvToB = () => multiB() && bScoped() && bOk(scopeB()) ? scopeB() : "";   // 보내는 사람의 근무 동(동을 나누지 않는 부서는 빈칸 = 전체)
  // 받는 사람(글): 부서 · 동 · 다음 근무 시각. 사람 이름은 미리 알 수 없다(근무 시작을 누를 때 정해진다)
  const hvToText = (r, b, at) => [OPS.deptName(r), multiB() ? (b ? bName(b) : st.master.buildings.map(x => x.name).join("·") + " 전체") : "", at ? `다음 근무(${hm(at).split(" ")[1]}부터)` : "다음 근무"].filter(Boolean).join(" · ");
  // 내가 받을 인수인계: 우리 부서 · 내 동(동 기록이 없으면 부서 전체) · 최근 36시간(하루 쉬는 부서도 다음 근무자가 받게 — 부서장 알림과 같은 기간) · 아직 아무도 안 받음 · 내가 보낸 것 아님 · 내 근무 시작(또는 근무 바뀜)보다 앞
  function hvPending(r) {
    if (OPS.isMgr(r) || fieldSimple()) return [];
    const now = Date.now(), sc = bScoped() ? scopeB() : "", mine = myDuty(), S0 = shiftStart(), A = OPS.Auth;
    const own = h => !!(A && A.kind === "personal" && h.uid && h.uid === A.uid);
    return (st.handovers || []).filter(h => h.dept === r && h.at >= now - 2 * HV_WIN && h.at <= now && hvHas(h) && !hvRecv(h) && (!h.b || !sc || h.b === sc) && !own(h) && (!mine || mine.start >= h.at || S0 > h.at)).sort((a, b) => a.at - b.at);
  }
  // 받지 않은 채 다음 근무 시작 1시간이 지난 인수인계(부서장 · 관리 알림). 새 형식(rule 3)만 — 그 전 기록에는 받음 표시가 없다
  function hvLate(r) {
    const now = Date.now(), mgr = OPS.isMgr(r);
    return (st.handovers || []).filter(h => (mgr || h.dept === r) && h.rule >= 3 && hvHas(h) && !hvRecv(h) && h.at >= now - 2 * HV_WIN && now >= (h.toAt || nextShiftStart(h.at)) + HV_LATE);
  }
  // 받지 않은 인수인계 알림을 보는 사람: SYSTEM OWNER · 관리 · 그 부서 부서장. 로그인 없는 시험판은 staffTest=1(일반 직원 흉내)이면 안 보임(staffTestHead=1 이면 보임)
  const hvBoss = r => OPS.Auth ? !!(OPS.Auth.owner || OPS.isMgr(r) || OPS.headOf(r)) : (OPS.isMgr(r) || mem.get("staffTest", "") !== "1" || mem.get("staffTestHead", "") === "1");
  const hvStatus = h => { if (!(h.rule >= 3) || !hvHas(h)) return ""; const x = hvRecv(h); return x ? `<div class="sx hvst ok">받음: <span data-noi18n>${esc(nameOf(x.uid, x.by) || x.by || "")}</span> · ${esc(hm(x.at))}${x.proxy ? " (대신 확인)" : ""}</div>` : `<div class="sx hvst wait">아직 아무도 받지 않음</div>`; };
  const hvMemoHtml = (h, status) => `<div class="hvin"><div class="sh"><b data-noi18n>${esc(nameOf(h.uid, h.by) || h.by || "")}</b> <span class="w" style="display:inline">${esc(hm(h.at))}${h.b && multiB() ? " · " + esc(bName(h.b)) : ""}</span>${h.leftTotal ? ` · <span class="warnt">남긴 일 ${h.leftTotal}건</span>` : ""}</div>${h.memo ? `<div class="sx">메모: <span data-noi18n>${esc(h.memo)}</span></div>` : ""}${h.why ? `<div class="sx">이유: ${esc(h.why)}</div>` : ""}${h.left && h.left.length ? `<div class="sx w">${h.left.map(x => esc(x.label) + " " + x.n + hvNos(x)).join(" · ")}</div>` : ""}${hvSent(h).map(x => `<div class="sx w hvsent">${esc(x.label)} ${x.n}${hvNos(x)}</div>`).join("")}${status ? hvStatus(h) : ""}</div>`;
  // 내가 받을 것 전체: 인수인계(메모) + 넘겨받은 일(이번 근무 시작 전에 생겨 아직 안 끝난 것)
  function hvInParts(r) {
    if (OPS.isMgr(r) || fieldSimple()) return { hv: [], T: [], D: [], n: 0 };
    const C = carryOf(r, shiftStart(), hubParts(r)), hv = hvPending(r);
    return { hv, T: C.T, D: C.D, n: hv.length + C.T.length + C.D.length };
  }
  // 작업대 맨 위 「인수인계」 카드: 받을 것(메모 + 넘겨받은 일) + [확인했습니다] · 이번 근무에 이미 받은 메모 · 객실 미완료
  function hvInCard(r, carN, carHtml, carHint) {
    if (OPS.isMgr(r)) return "";
    const now = Date.now(), S0 = shiftStart(), sc = bScoped() ? scopeB() : "", pend = hvPending(r);
    // 받을 것은 아니지만 알아야 하는 것: 이번 근무에 받은 것 · 아직 아무도 받지 않은 것(내가 보낸 것 포함 — 보낸 사람이 받았는지 본다). 예전 형식은 지난 근무 것만
    const got = hvOf(r).filter(h => h.dept === r && hvHas(h) && !pend.includes(h) && h.at >= now - HV_WIN && (!h.b || !sc || h.b === sc) && (h.rule >= 3 ? (!hvRecv(h) || hvRecv(h).at >= S0) : h.at < S0)).slice(0, 3);
    const R = r === "FM" ? null : roomLeft();
    const rl = R ? [r !== "FO" && R.stayNot.length ? `청소 안 된 재실 ${R.stayNot.length}` : "", R.outNot.length ? `퇴실 후 입실 가능 아님 ${R.outNot.length}` : "", r !== "HK" && R.outPre.length && new Date().getHours() >= 12 ? `퇴실 처리 안 됨 ${R.outPre.length}` : ""].filter(Boolean) : [];
    const need = pend.length + carN;
    if (!need && !got.length && !rl.length) return "";
    return `<section class="card carryc" id="hvIn"><h2>${need ? "인수인계 받기" : "인수인계"}${need ? ` <span class="c">${need}</span>` : ""}</h2>
      ${pend.map(h => hvMemoHtml(h)).join("")}
      ${carN ? `<h3 class="hvoh">넘겨받은 일 <span class="c">${carN}</span></h3><p class="sub hint">${carHint}</p>${carHtml}` : ""}
      ${need ? `<div class="acts"><button type="button" class="btn main" data-handoff="1">확인했습니다</button></div><p class="sub hint">누르면 누가 받았는지 남고 보낸 사람에게 보입니다.${carN ? " 넘겨받은 일은 아래 목록으로 내려갑니다." : ""}</p>` : ""}
      ${got.map(h => hvMemoHtml(h, true)).join("")}
      ${rl.length ? `<p class="sub" style="margin:6px 0 0">객실 미완료: ${rl.map(esc).join(" · ")} <button type="button" class="lnk" data-tab="svc">청소·재실</button></p>` : ""}
      <div class="acts" style="margin-top:6px"><button type="button" class="btn sm" data-tab="shift">인수인계 기록</button></div></section>`;
  }
  // 근무 줄 자리: 근무 중인데 받지 않은 인수인계가 있으면 어느 화면에서든 알린다(작업대에는 카드가 있어 생략 · 인수인계 기록 화면에서는 근무 시작 전에도 보인다)
  function hvBar() {
    if (st.locked || OPS.isMgr(st.role) || fieldSimple() || !st.store || st.tab === "work" || st.rdate !== OPS.ymd(Date.now()) || (!myDuty() && st.tab !== "shift")) return "";
    const I = hvInParts(st.role), n = I.T.length + I.D.length; if (!I.n) return "";
    return `<div class="dutybar hvb" role="status"><span>받지 않은 인수인계가 있습니다${I.hv.length ? ` · 메모 ${I.hv.length}건` : ""}${n ? ` · 넘겨받은 일 ${n}건` : ""}.</span><button type="button" class="btn sm main" data-hvrecv="1">인수인계 받기</button></div>`;
  }
  // "인수인계 받기" 창: 앞 근무자 이름 · 시각 · 메모 · 넘겨받은 일 → [확인했습니다] 1번. 받을 것이 없으면 열지 않는다
  function hvRecvOpen() {
    const r = st.role, I = hvInParts(r); if (!I.n || st.locked || $("dlg").open) return false;
    const items = I.T.map(t => `${t.room ? `<b>${esc(t.room)}</b> ` : ""}${esc(t.title || "")}`).concat(I.D.map(d => `<b>${esc(((d.building || "") + " " + (d.no || "")).trim())}</b> ${esc(OPS.Desk.line(d))}`)), SHOW = 6;
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>인수인계 받기</h3>
      ${I.hv.length ? I.hv.map(h => hvMemoHtml(h)).join("") : `<p class="sub">앞 근무자가 남긴 메모는 없습니다.</p>`}
      ${items.length ? `<h4 class="hvh4">넘겨받은 일 <span class="c">${items.length}</span>${multiB() ? ` <small>(${esc(hoScope().map(hoBName).filter(Boolean).join("·"))} 몫)</small>` : ""}</h4><ul class="hvul">${items.slice(0, SHOW).map(x => `<li>${x}</li>`).join("")}${items.length > SHOW ? `<li class="w">외 ${items.length - SHOW}건</li>` : ""}</ul>` : ""}
      <div class="acts dacts"><button type="button" class="btn main" data-handoff="1">확인했습니다</button></div>
      <p class="sub hint">누르면 받은 사람과 시각이 기록되고 보낸 사람에게 보입니다.${items.length ? " 넘겨받은 일은 할 일 목록에 있습니다." : ""} 지금 닫아도 처리 대기 맨 위에 남아 있습니다.</p>`;
    $("dlg").showModal(); return true;
  }
  // 인수인계 창: [근무 끝]을 누르면 뜬다. 남은 내 일은 자동(ERR-037 내 몫) · 남은 일이 있으면 이유 필수(자주 쓰는 이유는 눌러서 채움) · 메모는 선택
  const HV_WHY = ["다음 근무에서 이어서", "손님 재실 · 외출 중", "부품 · 물품 대기", "시간 부족"];
  function hvSendOpen() {
    if (st.locked || !st.store) return;
    if (document.body.classList.contains("drawer")) drawer(false);   // 메뉴에서 눌렀으면 메뉴를 닫고 창을 띄운다
    const r = st.role, P = leftParts(r), tot = P.tot, onD = !!myDuty(), b = hvToB(), at = nextShiftStart();
    // 순서 = 누가 받나 → 무엇이 남았나 → 왜(눌러서 채움) → 메모 → 큰 단추 하나. 휴대폰에서 덜 내려가게 설명 글은 맨 아래로
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>인수인계</h3>
      <p class="hvto"><span>받는 사람</span> <b>${esc(hvToText(r, b, at))}</b></p>
      <h4 class="hvh4">남은 내 일 <span class="c">${tot}</span>${P.basis ? ` <small>(${esc(P.basis)} 기준)</small>` : ""}</h4>
      ${tot ? `<ul class="hvul">${P.mine.map(x => `<li><b>${esc(x.label)}</b> <span class="c">${x.n}</span>${hvNos(x)}</li>`).join("")}</ul>` : `<p class="okline">남은 내 일이 없습니다.</p>`}
      ${P.other.filter(x => x.key === "sent").map(x => `<p class="sub hvsent">${esc(x.label)} <b>${x.n}</b>${hvNos(x)} — 내 몫이 아니라 이유는 묻지 않습니다. 다음 근무자에게 함께 보입니다.</p>`).join("")}
      <form id="hvForm" class="hvf">
        ${tot ? `<p class="hvq">남은 일 ${tot}건을 넘기는 이유(필수)</p>
        <div class="chips hvwhy" role="group" aria-label="자주 쓰는 이유">${HV_WHY.map(w => `<button type="button" data-hvwhy="${esc(w)}">${esc(w)}</button>`).join("")}</div>
        <label class="f"><textarea id="hvWhy" maxlength="300" required aria-label="남은 일을 넘기는 이유" placeholder="예) 부품 대기, 손님 외출 중, 다음 근무에서 이어서"></textarea></label>` : ""}
        <label class="f">메모(선택)<textarea id="hvMemo" maxlength="500" placeholder="예) 1207호 23시 도착 예정, 1504호 리모컨 교체 부품 내일 입고"></textarea></label>
        <div class="acts dacts"><button type="submit" class="btn main">${onD ? "인수인계하고 근무 끝" : "인수인계 남기기"}</button></div></form>
      <p class="sub hint">누가 받는지는 미리 정해지지 않습니다. 다음 근무에서 근무 시작을 누른 사람이 받고, 받으면 인수인계 기록에 이름이 남습니다.</p>
      <p class="sub hint">인수인계 기록은 고치거나 지울 수 없습니다. 남은 일은 그대로 다음 근무자에게 넘어갑니다.</p>`;
    $("dlg").showModal();
  }
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest("[data-hvsend]")) { hvSendOpen(); return; }
    if (t.closest("[data-hvrecv]")) { if (!hvRecvOpen()) render(); return; }
    const w = t.closest("[data-hvwhy]"); if (w) { const ta = $("hvWhy"); if (ta) { const v = w.dataset.hvwhy, cur = ta.value.trim(); if (!cur.includes(v)) ta.value = (cur ? cur + ", " : "") + v; } }
  });

  function laterView(id) {
    const t = TABS.find(x => x.id === id);
    return `<section class="card later-box"><h2>${esc(t.name)}</h2><p class="sub">${esc(t.later)}에서 구현합니다. 데이터 자리는 이미 잡혀 있습니다.</p><ul>${LATER[id].map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>`;
  }

  // ---------- 그리기 ----------
  // ---------- 잠금 화면(v0.20) ----------
  // 로그인 화면으로 돌아가지 않는다. 큰 시계와 부서별 할 일 숫자만 보이고, 객실 번호·내용은 가린다.
  // 풀 때 "누가 씁니까"에서 부서를 고르면 바로 그 부서 화면으로 열린다. 보안 장치가 아니라 공용 기기 가림막이다.
  function lockOn(on) {
    if (on) findForget();   // 2026-12-07 업무 검색: 잠그면(로그아웃) "최근에 찾은 것"도 지운다
    if (on) naHandoff(false);   // 2026-12-06 잠그면 야간 검수(na/) 출입 표도 지운다
    if (on && OPS.Auth) { OPS.Auth.lock(); return; }   // [web] 잠금은 로그아웃(PIN 화면으로)
    st.locked = !!on; mem.set("locked", on ? "1" : "");
    if (on) { drawer(false); try { if ($("dlg").open) $("dlg").close(); } catch (e) {} st.svcEdit = null; }
    lockView(); if (!on) render();
  }
  function lockView() {
    const L = $("lock"), sh = document.querySelector(".shell"), hd = document.querySelector("header"), ft = document.querySelector("footer");
    if (!L) return;
    [sh, hd, ft].forEach(x => { if (x) x.inert = !!st.locked; });
    document.body.classList.toggle("locked", !!st.locked);
    if (!st.locked) { L.hidden = true; L.innerHTML = ""; return; }
    // v0.21: 첫 화면은 부서 고르기만. 숫자·객실 정보는 없다. 관리자는 오른쪽 위 전용 입구
    const showAdmin = adminOk();
    L.innerHTML = `<div class="lkbar">${showAdmin ? `<button type="button" class="lkadmin" data-unlock="MG">${icon("MG", 20)}<span>관리자</span></button>` : ""}</div>
      <div class="lk">
      <div class="lkhead"><b>OPS</b><span>${esc(OPS.CTX.propertyName ? OPS.CTX.propertyName + " · " : "")}통합 업무 시스템</span><span class="lkt" data-noi18n id="lockD"></span></div>
      <div class="gconl" aria-hidden="true"><span>LOCK</span>화면 잠김 — 부서를 고르면 다시 엽니다<b>대기<i class="gcur"></i></b></div>
      <p class="lkq">부서를 선택해 주십시오</p>
      <div class="lkd">${STAFF_DEPTS().map(d => `<button type="button" data-unlock="${d.id}" class="lk-${d.id}"><span class="ic">${icon(d.id, 48)}</span><b>${esc(d.name)}</b><small>${esc(d.en)}</small></button>`).join("")}</div>
      ${st.me ? `<p class="lkf">로그인: ${esc(nameOf(st.me.id, "") || "계정")}</p>` : ""}
    </div>`;
    L.hidden = false;
    tickClock();
  }
  function enterAs(r) {
    if (r === "MG" && !adminOk()) { flash("관리자 화면은 이 시스템 소유자만 들어갈 수 있습니다."); return; }
    st.locked = false; mem.set("locked", ""); try { sessionStorage.setItem("opsEntered", "1"); } catch (e) {}
    st.tab = homeTab(r); lockView(); switchRole(r); guideOnce();
  }
  // 실시간 수신이 한꺼번에 여러 번 와도 화면은 한 프레임에 한 번만 다시 그린다(v0.20). 숨긴 탭에서는 돌아올 때 그린다.
  let soonId = 0;
  function soon() { if (soonId) return; const f = () => { soonId = 0; render(); }; soonId = (window.requestAnimationFrame || (fn => setTimeout(fn, 16)))(f); }
  // [web] 2026-12-08 0028 예약자 정보가 서버에서 오면: 열린 객실 창(고치는 중이 아니면)과 재실 안내 카드를 다시 그린다
  if (OPS.Guest) OPS.Guest.onChange = () => { const d = $("dlg"); if (d && d.open && st.openRoomId && !st.gEdit && $("gBox")) openRoom(st.openRoomId, true); soon(); };
  function switchRole(r) { if (!canRole(r)) { flash(OPS.deptName(OPS.Auth.dept) + " 로그인은 다른 부서로 바꿀 수 없습니다. 잠금 후 해당 부서 계정으로 들어오십시오."); return; } st.role = r;   /* [web] */ fitTab(); mem.set("role", st.role); history.replaceState(history.state, "", "#" + st.role.toLowerCase()); st.formTo = null; render(); toTop(); }

  // ---------- 야간 검수(NIGHT AUDIT) 연결 ----------
  // [web] 2026-12-06 대표 지시("나이트 오딧 전체를 OPS에 반영, 한 곳에서"): claude.ai 아티팩트 새 창 → OPS 안의 na/ 화면.
  //   프론트·관리자에게 보임. 소유자 = 관리자용(관리 메뉴 포함), 그 밖 = 직원용. 이 기기에 12시간짜리 표(opsNA:v1)를 남겨 na/가 읽는다.
  //   한계: 화면에서만 나누는 것이고 야간 검수 자료는 그 기기 안에 저장된다(공용 서버 저장은 DB 규칙 승인 뒤).
  const NA_KEY = "opsNA:v1", NA_TTL = 12 * 3600e3;
  function naHandoff(show) {
    try {
      if (!show) { localStorage.removeItem(NA_KEY); return; }
      const name = (OPS.Auth && (OPS.Auth.name || OPS.Auth.label)) || OPS.deptName(st.role);
      localStorage.setItem(NA_KEY, JSON.stringify({ edition: adminOk() ? "full" : "staff", name, exp: Date.now() + NA_TTL }));
    } catch (e) {}
  }
  // [web] 2026-12-07 정산 메뉴별 볼 사람 — 판정은 메뉴마다 한 줄(settle/settle-store.js CAN · 서버 0033 등급과 같은 기준)
  //   [2026-12-08 대표 결정 82 = 가, DB 규칙 0043] DB 명단 · 청소 정산 · 일일 정산 = 프론트 전원 · 관리 부서 · OWNER(서버 settle_result_ok)
  //   월 정산 = OWNER · 책임 매니저 · 프론트 · 관리 부서장(서버 na_err_ok). 키핑 · 시설(부서장 포함) 제외. DB 명단은 공용 PIN 계정 제외
  // [web] 2026-12-08 키핑 정산 페이지(docs/키핑정산-더티룸-설계.md 2장, 대표 결정 44 · 64 · 65 · 66): 키핑 부서장(개인 계정)에게 「청소 · 세탁 정산」을 보기 전용으로 연다.
  //   서버 규칙(0042 · 0046: 키핑 부서장 청소 단가 읽기 · 청소 특이사항)이 들어오기 전에는 닫아 둔다(설계 2-4 "화면만 먼저 열지 않는다").
  //   0042 · 0046을 합칠 때 이 줄과 settle/settle-store.js HK_OPEN을 함께 true로 바꾼다(#186)
  const HK_SETTLE_OPEN = false;
  // [2026-12-18 대표 "내가 말한 설명은 윙스 청소표대조 16열 대조 이런것들"] 메뉴 이름 아래 기능 설명 줄(<small>)을 뺌 — 이름만
  const SETTLE_MENU = [
    ["db", "settle/db.html", "settleDbLink", "DB 명단"],
    ["clean", "settle/clean.html", "settleCleanLink", "청소 · 세탁 정산"],   // 이름 = 대표 결정 65
    ["daily", "settle/", "settleLink", "일일 정산"],
    ["month", "settle/month.html", "settleMonthLink", "월 정산"]];
  const settleCan = {
    daily: A => !!(A.owner || A.dept === "FO" || OPS.isMgr(A.dept)),
    db: A => A.kind !== "legacy" && !!(A.owner || A.dept === "FO" || OPS.isMgr(A.dept)),   // 예약자 성함 · 연락처를 다뤄 공용 PIN 계정은 뺌(0028 결정 25)
    clean: A => !!(A.owner || A.dept === "FO" || OPS.isMgr(A.dept)) || (HK_SETTLE_OPEN && A.kind !== "legacy" && !!A.head && A.dept === "HK"),
    month: A => !!(A.owner || A.lead || (A.head && (A.dept === "FO" || OPS.isMgr(A.dept))))
  };
  const settleWho = () => OPS.Auth ? OPS.Auth : { owner: false, dept: st.role, head: OPS.isMgr(st.role) || mem.get("staffTestHead", "") === "1", lead: mem.get("staffTestLead", "") === "1" };   // 로그인 없는 시험판: 화면 역할 + 시험 스위치
  function extLinks() {
    const box = $("extLinks"), h = $("extH"); if (!box) return;
    const showFo = !st.locked && (st.role === "FO" || OPS.isMgr(st.role));
    const hkSettle = HK_SETTLE_OPEN && !st.locked && st.role === "HK" && settleCan.clean(settleWho());   // 키핑 부서장: 「청소 · 세탁 정산」 하나만
    const show = showFo || hkSettle;
    box.hidden = !show; if (h) h.hidden = !show;
    naHandoff(showFo);
    if (!show) { box.innerHTML = ""; return; }
    if (!showFo) { box.innerHTML = SETTLE_MENU.filter(m => m[0] === "clean").map(m => `<a class="extlink" href="${m[1]}" id="${m[2]}"><span>${esc(m[3])}</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>`).join(""); return; }
    // [web] 2026-12-08 대표 결정 58 = 가 "지금 바로 숨김"(야간 검수 폐지 이관표 3단계): OPS 메뉴에서 "야간 검수" 링크만 뺀다.
    //   na/ 주소 · 코드 · 출입 표(naHandoff)는 그대로(급할 때 주소로 열림). 되돌리기 = 아래 NA_MENU를 true로 한 줄
    const NA_MENU = false;
    //   예외(기록 보존): 이 기기에 예전 야간 검수 기록(na/ 기기 저장)이 남아 있고 아직 "남은 기록 내보내기"를 하지 않았으면, 그 기기에서만 내보내기 링크 하나를 보인다(이관표 2단계)
    const naLeft = (() => { try { if (localStorage.getItem("uhcNaLeftoverDone")) return false; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ""; if (/^uhcLocalDb:v1:/.test(k) && (localStorage.getItem(k) || "{}").length > 2) return true; } } catch (e) {} return false; })();
    const naLeftHtml = naLeft ? `<a class="extlink" href="na/" id="naLeftLink"><span>야간 검수 남은 기록 내보내기<small>이 기기에 예전 기록이 남아 있습니다 — 열어서 [남은 기록 내보내기]를 눌러 주세요</small></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : "";
    box.innerHTML = (NA_MENU ? `<a class="extlink" href="na/" id="naLink"><span>야간 검수<small>${esc(adminOk() ? "관리자용 · 정산 대조 · 월 매출 · 청소 정산" : "정산 대조 · 월 매출 · 청소 정산")}</small></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : naLeftHtml)
      // [web] 2026-12-07 정산 메뉴 4개(대표 결정: 순서 DB 명단 → 청소 정산 → 일일 정산 → 월 정산, 각자 볼 수 있는 메뉴만). 들어가서도 서버 등급으로 다시 막는다(settle/settle-store.js CAN)
      + SETTLE_MENU.filter(m => settleCan[m[0]](settleWho())).map(m => `<a class="extlink" href="${m[1]}" id="${m[2]}"><span>${esc(m[3])}</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>`).join("");
  }

  // [web] 2026-11-29 화면 유지: 버튼을 누르거나 다른 기기가 저장해 목록이 다시 그려져도 보던 자리를 지킨다.
  //   전에는 키핑이 "청소 시작"을 누르면 그 줄이 다른 묶음으로 옮겨 가며 화면이 밀렸다(줄 위치 140px → -677px).
  //   보이는 첫 줄(방금 누른 줄 제외)을 기준점으로 잡아, 다시 그린 뒤 같은 자리로 맞춘다.
  const ANCHOR_SEL = "#view .srow, #view .rt[data-room], #view .task[data-open], #view .card > h2";
  const rowKey = el => { const k = el.dataset.room || el.dataset.open || (el.querySelector("[data-id]") || {}).dataset?.id || ""; const sn = el.querySelector(".sn, .tn"); return (k || "") + "|" + (sn ? sn.textContent.trim() : el.textContent.trim().slice(0, 24)); };
  function anchorCapture() {
    if (!(window.scrollY > 0)) return null;
    const els = document.querySelectorAll(ANCHOR_SEL), seen = {}, click = st.clickKey || "";
    // 방금 누른 줄이 있으면 그 바로 다음 줄을 기준으로(누른 줄이 위에서 빠져도 그 아래는 제자리)
    if (click) {
      const all = Array.from(els), ci = all.findIndex(el => rowKey(el) === click);
      if (ci >= 0) for (let i = ci + 1; i < all.length; i++) { const k = rowKey(all[i]); if (k === click) continue; const r = all[i].getBoundingClientRect(); if (!r.height) continue; if (r.top > innerHeight) break; const n = all.slice(0, i + 1).filter(el => rowKey(el) === k).length; return { k, n, top: r.top, click }; }
    }
    for (const el of els) {
      const k = rowKey(el), n = seen[k] = (seen[k] || 0) + 1, r = el.getBoundingClientRect();
      if (r.height && r.bottom > 0 && r.top >= -4 && k !== click) return { k, n, top: r.top, click };
    }
    return null;
  }
  function anchorRestore(a) {
    if (!a) return;
    const els = document.querySelectorAll(ANCHOR_SEL), seen = {};
    for (const el of els) { const k = rowKey(el), n = seen[k] = (seen[k] || 0) + 1; if (k === a.k && n === a.n) { const d = el.getBoundingClientRect().top - a.top; if (Math.abs(d) > 1) window.scrollBy(0, d); break; } }
    if (a.click) {   // 방금 누른 줄이 화면 밖으로 옮겨 갔으면 어디로 갔는지 알린다
      const el = Array.from(els).find(x => rowKey(x) === a.click);
      if (el) { const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) { const h = Array.from(document.querySelectorAll("#view h2, #view h3, #view h4, #view summary")).filter(x => x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && !x.contains(el)).pop(); const mv = `${h ? "'" + h.textContent.trim().replace(/\s+/g, " ").replace(/\s*\d+(\s*\/\s*\d+)?$/, "").slice(0, 24) + "' 묶음" : "목록 다른 곳"}으로 옮겨졌습니다`; if (st.okMsg) st.okMsg += " · " + mv;
          else if (okLast.text && Date.now() - okLast.at < 2500) { if (okLast.text.indexOf(mv) < 0) toast(okLast.text + " · " + mv, "ok"); }   // 저장 확인 문구가 떠 있으면 거기에 붙인다
          else { st.movedMsg = { mv, at: Date.now() }; toast(`${a.click.split("|")[1]} → ${mv}`); } } }
    }
  }
  // 화면 아래 고정 알림(스크롤해도 보임). 3.5초 뒤 사라진다
  let toastT = 0, noteT = 0, okLast = { text: "", at: 0 };
  // ---------- [web] 2026-12-02 공통 반응: 어느 화면이든 버튼을 눌러 저장이 일어나면 결과를 화면 아래에 알린다 ----------
  //   버튼마다 문구를 따로 만들지 않아도(작업대·재고·분실물·설정·업무 카드 …) "✓ '보내기' 등록되었습니다"가 뜬다.
  //   그 동작이 이미 자기 문구를 띄웠으면(청소·재실 확인 문구, 오류 안내 등) 겹쳐 띄우지 않는다. 화면 이동(메뉴·날짜·거르기) 버튼은 세지 않는다
  const btnLabel = b => (b.textContent || b.value || "").trim().replace(/\s+/g, " ").slice(0, 26);
  // ERR-050 다시 보내기: 화면이 다시 그려져 단추가 바뀌어도 같은 단추를 찾을 수 있게, 누를 때 그 단추의 id · data-* 값을 적어 둔다
  const btnSel = b => { try { const a = Array.from(b.attributes).filter(x => x.name === "id" || x.name.indexOf("data-") === 0); if (a.length) return b.tagName.toLowerCase() + a.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join(""); const f = b.closest("form[id]"); return f ? "#" + CSS.escape(f.id) + " " + b.tagName.toLowerCase() : ""; /* id · data-*가 없는 보내기 단추는 그 입력 묶음(form) 안에서 같은 글자의 단추 */ } catch (e) { return ""; } };
  const NAV_BTN = "[data-tab],[data-gotab],[data-rdate],[data-filter],[data-bf],[data-svcb],[data-rb],[data-ctlrb],[data-nqall],[data-laneall],[data-hf],[data-ak],[data-acd],[data-acf],[data-ap],[data-apd],[data-as],[data-ac],[data-ad],[data-ld],[data-amore],[data-agp],[data-gpg],[data-gq],[data-bmode],[data-pb],[data-pf],[data-fpf],[data-fpo],[data-ccmode],[data-ccfloor],[data-ccfl],[data-fps],[data-fpk],[data-zoom],[data-ctl],[data-room],[data-open],[data-guide],[data-ologn],[data-ologsel],[data-workb],[data-find],[data-findrec],#dropMsgX,.x,.x2,.wddb,#menuBtn,#whoBtn";
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button, input[type=submit]");
    if (!b || b.disabled || b.closest("header, .side, #lock, .wpop, .opstoast") || b.matches(NAV_BTN)) return;
    const row = b.closest(".srow, .task, .dlg"), sn = row && row.querySelector(".sn, .room");
    uClick = { at: Date.now(), label: btnLabel(b), where: sn ? sn.textContent.trim().replace(/\s+/g, " ").slice(0, 16) : "", el: b, sel: btnSel(b) };
    watchMsgs(uClick);
  }, true);
  document.addEventListener("submit", e => {   // 입력칸에서 Enter로 보낸 것도
    const f = e.target, b = f && f.querySelector && f.querySelector("button[type=submit], button:not([type]), input[type=submit]");
    if (Date.now() - uClick.at < 300) return;   // 버튼 누름으로 이미 잡았다
    uClick = { at: Date.now(), label: b ? btnLabel(b) : "", where: "", el: b || null, sel: b ? btnSel(b) : "" };
    watchMsgs(uClick);
  }, true);
  // 화면 안 안내 줄(.msg — "보냈습니다", "동을 골라 주십시오" 같은 결과)이 누른 뒤 바뀌면 그 문장을 화면 아래에도 띄운다(입력칸이 화면 밖이어도 보이게)
  const isErrText = t => /실패|오류|못 ?했|못합|않았|없습니다|아닙니다|주십시오|권한|막혔|만 (할|들어|바꿀|지정|저장)|합니다\.$|바꿉니다\.$/.test(t);
  const msgSnap = () => { const o = {}; document.querySelectorAll("#view .msg, #dlg .msg").forEach((m, i) => { o[m.id || "m" + i] = { t: m.textContent.trim(), err: m.classList.contains("err") }; }); return o; };
  let msgT = 0;
  function watchMsgs(c) {
    const before = msgSnap(); clearTimeout(msgT);
    const check = n => { msgT = setTimeout(() => {
      if (lastToast.at >= c.at) return;   // 이미 알렸다
      const now = msgSnap();
      for (const k in now) { const m = now[k]; if (m.t && before[k] && m.t !== before[k].t) { /* 누를 때 이미 있던 안내 줄만(새로 열린 칸의 지난 문구는 아님) */ const bad = m.err || isErrText(m.t); toast((bad ? "" : "✓ ") + m.t.slice(0, 160), bad ? "hot" : "ok"); return; } }
      if (n < 2) check(n + 1);
    }, n ? 900 : 450); };
    check(0);
  }
  const okWord = l => /취소/.test(l) ? "취소되었습니다" : /삭제|지우기|폐기|해제/.test(l) ? "삭제·해제되었습니다" : /등록|보내|추가|만들|올리/.test(l) ? "등록되었습니다" : /수정|변경|바꾸|바꿈/.test(l) ? "수정되었습니다" : /완료|마감|확인|처리|인수/.test(l) ? "처리되었습니다" : "저장되었습니다";
  (function fbStore() {
    const S0 = OPS.Store; if (!S0 || S0.__fb) return; S0.__fb = true;
    let pend = 0, okN = 0, errE = null, tm = 0, cur = null;
    const fin = () => {
      const c = cur, n = okN, err = errE; okN = 0; errE = null; cur = null;
      if (!c || lastToast.at >= c.at) return;   // 그 동작이 이미 알렸다
      if (err) toast(err.ko ? err.message : "저장되지 않았습니다: " + String(err.message || err).slice(0, 80), "hot");
      else if (n) toast(`✓ ${c.where ? c.where + " · " : ""}${c.label ? "'" + c.label + "' " : ""}${okWord(c.label)}`, "ok");
    };
    const track = p => {
      if (!p || typeof p.then !== "function" || !uClick.at || Date.now() - uClick.at > 3000) return p;   // 사람이 누른 직후의 저장만(자동 기록·실시간 반영 제외)
      cur = uClick; pend++;
      const c0 = cur;
      p.then(() => { okN++; }, err => { errE = err; if (err && err.ko) saveFail = { at: Date.now(), click: c0, retry: !!err.retry }; }).then(() => { pend--; if (!pend) { clearTimeout(tm); tm = setTimeout(fin, 1000); } });   // 화면 안내 줄(.msg)이 먼저 알릴 틈을 둔다
      return p;
    };
    // 2026-12-07 ERR-050: 어느 저장소(서버 · 이 기기)든 영어 원문 오류는 여기서 한국어 안내로 바꾼다. 원문은 err.raw · 콘솔
    const ko = (p, what) => p && typeof p.then === "function" ? p.then(v => v, e => { throw OPS.saveErr ? OPS.saveErr(e, what) : e; }) : p;
    ["add", "set", "update", "remove"].forEach(k => { const f = S0[k]; if (typeof f === "function") S0[k] = function () { return track(ko(f.apply(this, arguments), k === "remove" ? "삭제" : "저장")); }; });
    ["merge", "mergeIf", "addOnce"].forEach(k => {
      const d = Object.getOwnPropertyDescriptor(S0, k); if (!d || !d.get) return;
      Object.defineProperty(S0, k, { configurable: true, get() { const f = d.get.call(this); return f ? function () { return track(ko(f.apply(null, arguments), "저장")); } : f; } });
    });
  })();
  // ---------- [web] 2026-12-01 월정산 · 나이트 오딧 특이사항(관리자만) ----------
  // 나이트 오딧 "OPS로 자료 전달" 파일을 운영 DB에 모은다(자동 연결 없음). 2026-12-03부터 야간 직원이 "야간 기록"에서 직접 올린다(관리자도 여기서 올릴 수 있음). 계산은 js/naudit.js(OPS.NA)
  const NA = () => OPS.NA;
  st.na = { closes: [], clBusy: false, issues: [], imps: [], sales: [], sub: false, ready: false, ym: "", open: "", prev: null, msg: "", err: false, errBy: false, busy: false, slBusy: false };
  function naSub() {
    if (st.na.sub || !OPS.isMgr(st.role) || !NA()) return;
    if (!Store.backend) return;   // 저장소 연결 전(자정 뒤 스스로 다시 열려 이 탭에서 바로 시작할 때 · 2026-12-03): 여기서 받기를 걸면 시작이 통째로 멈춘다 → 연결된 뒤 다시 그릴 때 건다
    st.na.sub = true;
    const fail = e => { st.na.msg = "특이사항을 불러오지 못했습니다(관리자 계정인지 확인): " + ((e && e.message) || e); st.na.err = true; soon(); };
    // 기입 오류자는 따로 저장된다(naErr · DB 규칙 0024) → 읽어서 기록에 붙인다. 관리자 화면은 모두 보인다
    const join = () => { st.na.issues = NA().withErr(st.na.raw || [], st.na.errs || []); if (st.tab === "naudit") soon(); };
    Store.watch(NA().COL.issue, list => { st.na.raw = list; st.na.ready = true; join(); }, fail);
    Store.watch(NA().COL.err, list => { st.na.errs = list; join(); }, fail);
    Store.watch(NA().COL.imp, list => { st.na.imps = list; if (st.tab === "naudit") soon(); }, fail);
    if (OPS.Sales) Store.watch(OPS.Sales.COL, list => { st.na.sales = list; if (st.tab === "naudit") soon(); }, fail);
    if (OPS.Sales) Store.watch(OPS.Sales.CLOSE, list => { st.na.closes = list; if (st.tab === "naudit") soon(); }, fail);   // [web] 2026-12-03 정산 마감
  }
  const naYm = () => {
    if (st.na.ym) return st.na.ym;
    const d = new Date(); if (d.getDate() <= 10) d.setDate(0);   // 매달 10일까지는 지난달 정산을 먼저 보여 준다
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  };
  const naShift = (ym, k) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + k, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const NA_ST = { open: ["open", "●"], chk: ["chk", "◐"], hold: ["hold", "Ⅱ"], done: ["done", "✓"] };
  const naSt = (x, raw) => `<span class="na-st na-${NA_ST[x.s][0]}"><i aria-hidden="true">${NA_ST[x.s][1]}</i>${esc(raw && x.stRaw ? x.stRaw.replace("확인필요", "확인 필요").replace("보고필요", "보고 필요") : NA().STATE_LABEL[x.s])}</span>`;
  const naAmt = x => !x.amt ? "—" : x.dir ? NA().signed(x.dir === "-" ? -x.amt : x.amt) : NA().won(x.amt);
  const naAge = x => { const t = x.date ? new Date(x.date + "T00:00:00+09:00").getTime() : 0; const n = t ? Math.floor((Date.now() - t) / 864e5) : 0; return n > 0 ? n + "일째" : "오늘"; };
  const naGrp = (rows, title, sub) => `<section class="card na-grp"><h2>${esc(title)}${sub ? ` <small>${esc(sub)}</small>` : ""}</h2>
      ${rows.length ? `<table class="na-t"><thead><tr><th>${title === "채널별" ? "채널" : "유형"}</th><th class="num">건수</th><th class="num">금액 영향(원)</th><th class="num">미처리</th></tr></thead><tbody>
      ${rows.map(g => `<tr><td>${esc(g.k)}</td><td class="num">${g.n}</td><td class="num">${g.net || !g.undir ? (g.amt ? NA().signed(g.net) : "—") : NA().won(g.undir)}${g.undir && (g.net || g.amt !== g.undir) ? `<small class="na-ud">방향 미기록 ${NA().won(g.undir)}</small>` : g.undir ? `<small class="na-ud">방향 미기록</small>` : ""}</td><td class="num">${g.pend || ""}</td></tr>`).join("")}
      </tbody><tfoot><tr><td>합계</td><td class="num">${rows.reduce((a, g) => a + g.n, 0)}</td><td class="num">${(() => { const net = rows.reduce((a, g) => a + g.net, 0), ud = rows.reduce((a, g) => a + g.undir, 0), amt = rows.reduce((a, g) => a + g.amt, 0); return (net || !ud ? (amt ? NA().signed(net) : "—") : NA().won(ud)) + (ud && net ? `<small class="na-ud">방향 미기록 ${NA().won(ud)}</small>` : ""); })()}</td><td class="num">${rows.reduce((a, g) => a + g.pend, 0) || ""}</td></tr></tfoot></table>` : `<p class="sub">이 달 기록이 없습니다.</p>`}</section>`;
  // 처리 예정일(환불·정산처럼 끝나는 날이 정해진 건). 고르면 바로 저장. 지나면 "예정일 지남"으로 맨 위에 올라온다
  const naDueBox = x => x.s !== "done" || x.due ? `<p class="na-h">처리 예정일 <small>환불·정산처럼 끝나는 날을 아는 건만 · 고르면 바로 저장</small></p><div class="na-acts"><input type="date" class="na-due" data-nadue="${esc(x.id)}" value="${esc(x.due || "")}" aria-label="처리 예정일"></div>` : "";
  function naDetail(x) {
    const f = x.lastFile || x.firstFile || {}, F = NA().FIELD_LABEL, show = v => v == null || v === "" ? "없음" : String(v);
    const rows = [["내용", x.content], [x.src === "cp" ? "조치" : "", x.action], ["비고", x.remark],
      x.before != null ? ["정정 전 → 후", NA().won(x.before) + " → " + NA().won(x.after) + "원"] : x.dev === NA().OPS_DEV ? (x.src === "cp" ? ["", ""] : ["정정 전 → 후", "적지 않음"]) : ["정정 전 → 후", "나이트 오딧에 기록 없음(예전 파일)"],
      x.src === "cp" ? ["심각도 · 후속 조치", [x.sev, x.fu, x.fuDone].filter(Boolean).join(" · ")] : ["", ""],
      ["기록", [x.by, x.uBy && x.uBy !== x.by ? "수정 " + x.uBy : ""].filter(Boolean).join(" · ")],
      x.errBy ? ["기입 오류자", st.na.errBy ? x.errBy : "숨김(위 '기입 오류자 보기'를 누르면 보임)"] : ["", ""],
      (x.warn || []).length ? ["확인할 점", x.warn.join(" · ")] : ["", ""],
      x.dev === NA().OPS_DEV ? ["기록 방식", `OPS 야간 기록에서 직접 적음${x.inAt ? " · " + hm(x.inAt) : ""}`] : ["받은 파일", `${f.file || ""} · 보낸 사람 ${f.by || ""} · 기기 …${String(f.dev || "").slice(-6)}${f.at ? " · " + hm(f.at) : ""}${x.uid ? " · 직원이 OPS에 직접 올림" : ""}`]].filter(r => r[0]);
    // 2026-12-03: 파일로 받은 기록도 관리자가 여기서 상태를 바꾼다. 나이트 오딧 기록은 그 기기에만 있어, 2주 뒤 환불이 끝난 건을 다른 기기에서는 닫을 수 없기 때문(끝내는 곳 = OPS)
    const stBtns = `<p class="na-h">상태 바꾸기</p><div class="na-acts">${(x.src === "cp" ? NA().CPL.status : NA().RE_STATUS).map(v => `<button type="button" class="btn sm" data-nast="${esc(v)}" data-id="${esc(x.id)}" aria-pressed="${x.stRaw === v}">${esc(v.replace("확인필요", "확인 필요").replace("보고필요", "보고 필요").replace("처리완료", "처리 완료").replace("처리중", "처리 중"))}</button>`).join("")}</div>
      ${x.dev === NA().OPS_DEV ? "" : `<p class="sub na-sh">끝난 건은 여기서 바로 닫습니다. 나이트 오딧에서 같은 기록을 이보다 늦게 고쳐 다시 올리면 그 값으로 바뀝니다(이력에 남음).</p>`}` + naDueBox(x);
    const log = (x.log || []).map(l => `<li>${esc(hm(l.at))} ${esc(l.act)} · ${esc(l.who || "")}${l.file ? " · " + esc(l.file) : ""}${(l.ch || []).length ? `<br><small>${l.ch.map(([k, a, b]) => `${esc(F[k] || k)}: ${esc(show(a))} → ${esc(show(b))}`).join(" / ")}</small>` : ""}</li>`).join("");
    return `<div class="na-det"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(show(v))}</dd>`).join("")}</dl>${stBtns}${log ? `<p class="na-h">받은·정정 이력</p><ul class="na-log">${log}</ul>` : ""}</div>`;
  }
  function naView() {
    naSub();
    if (!NA()) return `<section class="card"><p>월정산 모듈을 불러오지 못했습니다. 새로고침해 주십시오.</p></section>`;
    if (!OPS.isMgr(st.role)) return `<section class="card"><p>관리자 전용 화면입니다.</p></section>`;
    const ym = naYm(), S = NA().month(st.na.issues, st.na.imps, ym), m = +ym.slice(5, 7);
    const O = NA().openAll(st.na.ready ? st.na.issues : [], Date.now(), ym);   // 달과 상관없이 아직 안 끝난 것 전부(보류 포함)
    const msg = st.na.msg ? `<div class="na-msg ${st.na.err ? "err" : ""}" role="status">${esc(st.na.msg)}</div>` : "";
    const P = st.na.prev;
    const prev = P ? `<section class="card na-prev"><h2>올릴 파일 확인</h2><table class="na-t"><thead><tr><th>파일</th><th>보낸 사람 · 기기</th><th>근무일</th><th class="num">새 기록</th><th class="num">바뀐 기록</th><th class="num">같은 기록</th></tr></thead><tbody>
        ${P.map(p => p.error ? `<tr><td>${esc(p.file)}</td><td colspan="5" class="na-bad">${esc(p.error)}</td></tr>` : `<tr><td>${esc(p.meta.file)}</td><td>${esc(p.meta.by)} · …${esc(p.meta.device.slice(-6))}</td><td>${esc(NA().mdOf(p.meta.shift))} 밤${p.meta.noIssue ? " · <b>이상 없음(0건)</b>" : ""}</td><td class="num">${p.n.new}</td><td class="num">${p.n.upd}</td><td class="num">${p.n.same}</td></tr>`).join("")}
        </tbody></table>${(() => { const ok = P.filter(p => !p.error), sk = ok.reduce((a2, p) => a2 + (p.meta.skipped || 0), 0), ba = ok.reduce((a2, p) => a2 + (p.meta.badAmt || 0), 0), dc = ok.reduce((a2, p) => a2 + (p.meta.dirConflict || 0), 0);
          return sk || ba || dc ? `<p class="na-warnline" role="status"><b>확인할 점</b>${sk ? ` · 건너뛴 줄 ${sk}개(고유번호나 날짜가 없음 — 저장되지 않음)` : ""}${ba ? ` · 금액을 읽지 못한 기록 ${ba}건(0원으로 들어감 — 나이트 오딧에서 숫자로 고쳐 다시 보내기)` : ""}${dc ? ` · 증감이 정정 전·후 금액과 다른 기록 ${dc}건(전·후 금액 기준으로 셈)` : ""}</p>` : ""; })()}
        <p class="sub">같은 기록은 건너뛰고, 나이트 오딧에서 고친 기록만 덮어씁니다(이전 값은 이력에 남음). 카드·연락처·투숙객 이름·예약번호는 가린 뒤 저장합니다.</p>
        <div class="na-acts"><button type="button" class="btn main" data-na="apply" ${P.some(p => !p.error) && !st.na.busy ? "" : "disabled"}>${st.na.busy ? "저장 중…" : "운영 DB에 저장"}</button><button type="button" class="btn" data-na="cancel">취소</button></div></section>` : "";
    const head = `<div class="na-bar">
        <span class="na-seg"><button type="button" data-na="prevm" aria-label="이전 달">‹</button><b>${ym.slice(0, 4)}년 ${m}월</b><button type="button" data-na="nextm" aria-label="다음 달">›</button></span>
        <label class="btn main na-up">${st.na.slBusy ? "예약표 읽는 중…" : "예약표 올리기"}<input type="file" id="slFile" accept=".xlsx,.xlsm" multiple hidden ${st.na.slBusy ? "disabled" : ""}></label>
        <label class="btn na-up">나이트 오딧 파일 올리기<input type="file" id="naFile" accept=".json,application/json" multiple hidden></label>
        <button type="button" class="btn" data-na="copy" ${S.total || O.n || slDoc(ym) ? "" : "disabled"}>보고서 복사</button>
        <button type="button" class="btn" data-na="xlsx" ${S.total || O.n || slDoc(ym) ? "" : "disabled"}>엑셀 내려받기</button>
      </div>`;
    const sales = slView(ym, S, O);
    const dueTxt = x => x.due ? `${NA().mdOf(x.due)} ${x.over ? "지남" : x.left === 0 ? "오늘" : "예정"}` : x.src === "re" ? "예정일 없음" : "";
    const oRows = st.na.allMore ? O.L : O.L.slice(0, 15);
    const openCard = !st.na.ready ? "" : `<section class="card na-all ${O.over ? "over" : ""}"><h2>아직 안 끝난 특이사항 전체 <small>모든 달 · 예정일 지난 것 → 오래된 것 순</small></h2>
        <p class="na-allv">${esc(NA().openHeadline(O))}</p>
        ${O.n ? `<p class="sub">이번 달 기록만이 아니라 지난달에 생겨 아직 안 끝난 건, "보류"로 둔 건까지 모두 모았습니다. 예: 취소는 됐는데 환불·정산이 뒤에 되는 건 — 끝날 때까지 예약표 매출과 플랫폼 정산이 안 맞습니다. 끝난 건은 줄을 눌러 상태를 <b>해결</b>로 바꾸면 여기서 빠집니다.</p>
        <p class="na-chips"><span>예약 오류 ${O.re}건</span><span>컴플레인 ${O.cp}건</span>${O.over ? `<span class="hot">예정일 지남 ${O.over}건</span>` : ""}${O.hold ? `<span>보류 ${O.hold}건</span>` : ""}${O.old30 ? `<span class="warn">30일 넘은 것 ${O.old30}건</span>` : ""}${O.noDue ? `<span>예정일 없는 예약 오류 ${O.noDue}건</span>` : ""}</p>
        <div class="na-list" role="list">${oRows.map(x => `<div class="na-row na-arow ${x.over ? "over" : ""} ${st.na.open === "o:" + x.id ? "on" : ""}" role="listitem"><button type="button" class="na-rb" data-naopen="o:${esc(x.id)}" aria-expanded="${st.na.open === "o:" + x.id}">
          <span class="na-c1">${esc(NA().mdOf(x.date))}<small>${x.age ? x.age + "일째" : "오늘"}</small></span><span class="na-c2">${esc(x.room || "-")}</span><span class="na-c3">${esc(x.src === "cp" ? (x.cat || "컴플레인") : x.ch)}</span><span class="na-c4">${esc(x.type)}</span><span class="na-c5 num">${naAmt(x)}</span><span class="na-c6 ${x.over ? "na-bad" : ""}">${esc(dueTxt(x))}</span><span class="na-c7">${naSt(x, true)}</span></button>
          ${st.na.open === "o:" + x.id ? naDetail(x) : ""}</div>`).join("")}</div>
        ${O.L.length > oRows.length ? `<button type="button" class="lnk" data-na="allmore">나머지 ${O.L.length - oRows.length}건 더 보기</button>` : ""}` : `<p class="sub">해결되지 않은 기록이 없습니다. 환불 대기처럼 처리까지 시간이 걸리는 건은 야간 기록에 적어 두면 끝날 때까지 여기에 남습니다.</p>`}</section>`;
    const naHead = `<h2 class="sl-sec">② 나이트 오딧 특이사항 <small>예약 오류·컴플레인</small></h2><p class="na-basis">${esc(NA().basisText(S))}</p>`;
    if (!st.na.ready) return head + msg + prev + sales + naHead + `<section class="card"><p class="sub">불러오는 중…</p></section>`;
    const verdict = `<section class="card na-o1"><p class="na-verdict">${esc(NA().headline(S))}</p>
        <p class="sub">예약 오류 ${S.re.length}건 · 컴플레인 ${S.cp.length}건${S.hold ? ` · 보류 ${S.hold}건` : ""}${S.top ? ` · 가장 많은 유형: ${esc(S.top.k)} ${S.top.n}건` : ""}${S.miss ? ` · <b class="na-bad">파일 안 받은 날 ${S.miss}일</b>` : ""}</p>
        ${S.undir ? `<p class="na-gap">방향 미기록 ${NA().won(S.undir)}원: 예전 나이트 오딧 파일에는 증감(+/−)이 없어 크기만 따로 더했습니다.</p>` : ""}</section>`;
    const kpis = `<div class="na-kpis na-o3">
        <div class="na-kpi"><span>총 건수</span><b>${S.total}</b><small>예약 오류 ${S.re.length} · 컴플레인 ${S.cp.length}</small></div>
        <div class="na-kpi"><span>금액 영향 합계</span><b>${S.hasDir ? NA().signed(S.net) : NA().won(S.undir)}</b><small>원${S.hasDir ? ` · 증가 +${NA().won(S.plus)} · 감소 −${NA().won(S.minus)}` : " · 방향 미기록"}${S.hasDir && S.undir ? ` · 방향 미기록 ${NA().won(S.undir)}` : ""}</small></div>
        <div class="na-kpi ${S.pend ? "hot" : ""}"><span>미처리</span><b>${S.pend}</b><small>미해결 ${S.pendBy.open} · 확인 필요 ${S.pendBy.chk}</small></div>
        <div class="na-kpi"><span>가장 많은 유형</span><b class="na-kt">${S.top ? esc(S.top.k) : "없음"}</b><small>${S.top ? `${S.top.n}건${S.top.amt ? " · " + NA().won(S.top.amt) + "원" : ""}` : ""}</small></div></div>`;
    const todo = `<section class="card na-o2"><h2>처리할 것 먼저 <small>미처리 → 금액 큰 것 → 오래된 것</small></h2>
        ${S.todo.length ? `<ol class="na-todo">${S.todo.slice(0, 10).map(x => `<li><button type="button" data-naopen="${esc(x.id)}">${naSt(x, true)}<span class="na-tt">${esc(NA().mdOf(x.date))} · ${esc(x.room ? x.room + "호" : "객실 미기재")} · ${esc(x.src === "cp" ? (x.cat || "컴플레인") : x.ch)} · ${esc(x.type)}</span><span class="na-amt num">${naAmt(x)}</span><span class="na-mm">${esc(naAge(x))}${x.by ? " · 기록 " + esc(x.by) : ""}${x.content ? " · " + esc(x.content.slice(0, 60)) : ""}</span></button></li>`).join("")}</ol>${S.todo.length > 10 ? `<p class="sub">외 ${S.todo.length - 10}건은 아래 상세 목록에</p>` : ""}` : `<p class="sub">미처리 없음</p>`}</section>`;
    const list = S.L.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.amt || 0) - (a.amt || 0));
    const detail = `<section class="card na-o5"><h2>상세 목록 <small>${list.length}건 · 줄을 누르면 메모·받은 파일·정정 이력</small></h2>
        <div class="na-acts"><button type="button" class="btn sm" data-na="errby" aria-pressed="${st.na.errBy}">${st.na.errBy ? "기입 오류자 숨기기" : "기입 오류자 보기"}</button></div>
        ${list.length ? `<div class="na-list" role="list">${list.map(x => `<div class="na-row ${st.na.open === x.id ? "on" : ""}" role="listitem"><button type="button" class="na-rb" data-naopen="${esc(x.id)}" aria-expanded="${st.na.open === x.id}">
          <span class="na-c1">${esc(NA().mdOf(x.date))}</span><span class="na-c2">${esc(x.room || "-")}</span><span class="na-c3">${esc(x.src === "cp" ? (x.cat || "컴플레인") : x.ch)}</span><span class="na-c4">${esc(x.type)}</span><span class="na-c5 num">${naAmt(x)}</span><span class="na-c6">${esc(x.by || "-")}</span><span class="na-c7">${naSt(x, true)}</span></button>
          ${st.na.open === x.id ? naDetail(x) : ""}</div>`).join("")}</div>` : `<p class="sub">이 달 기록이 없습니다.</p>`}</section>`;
    const days = S.days.map(d => `<div class="na-d na-${d.k}" title="${esc(d.iso)}"><b>${d.d}</b>${d.k === "miss" ? "안 받음" : d.k === "none" ? "이상 없음" : d.k === "got" ? d.n + "건" : d.k === "fut" ? "" : "—"}</div>`).join("");
    const imps = st.na.imps.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 12);
    const files = `<section class="card na-o6"><h2>받은 파일 현황 <small>${m}월 · 받은 날 ${S.gotDays}일 · 안 받은 날 ${S.miss}일</small></h2>
        <div class="na-cal">${days}</div>
        <p class="na-lg"><span><i class="na-sw got"></i>받음(그날 기록 수)</span><span><i class="na-sw none"></i>받음 · 이상 없음(0건)</span><span><i class="na-sw miss"></i>안 받음(기록·야간 마감·파일 모두 없음)</span><span><i class="na-sw pre"></i>— 첫 파일 이전</span></p>
        ${imps.length ? `<table class="na-t na-imps"><thead><tr><th>받은 때</th><th>파일 · 보낸 사람 · 기기</th><th>근무일</th><th class="num">새 / 바뀜 / 같음</th><th>올린 사람</th></tr></thead><tbody>
          ${imps.map(i => `<tr><td>${esc(hm(i.lastAt || i.at))}</td><td>${esc(i.file)} · ${esc(i.by)} · …${esc(String(i.dev || "").slice(-6))}${i.again ? ` · 다시 올림 ${i.again}회` : ""}</td><td>${esc(NA().mdOf(i.shift))} 밤${i.noIssue ? " · 이상 없음" : ""}</td><td class="num">${i.n ? `${i.n.new} / ${i.n.upd} / ${i.n.same}` : ""}</td><td>${esc(i.admin || (i.direct ? i.by || "" : ""))}${i.self ? " · 직원 직접" : i.direct ? " · 야간 마감" : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="sub">아직 받은 파일이 없습니다.</p>`}</section>`;
    if (!S.total && !st.na.imps.length) return head + msg + prev + sales + naHead + (O.n ? openCard : "") + `<section class="card"><p class="sub">${O.n ? "이 달 기록은 없습니다." : "아직 기록이 없습니다."} 야간 직원이 <b>야간 기록</b> 메뉴에서 적거나 나이트 오딧 파일을 올리면 바로 여기 나옵니다. 관리자가 받은 파일은 위 <b>나이트 오딧 파일 올리기</b>로 올립니다.</p></section>`;   // 비어 있으면 한 줄만
    return head + msg + prev + sales + naHead + openCard + `<div class="na-wrap">${verdict}${todo}${kpis}<div class="na-two na-o4">${naGrp(S.byType, "유형별", "")}${naGrp(S.byCh, "채널별", "예약 오류만")}</div>${detail}${files}</div>`;
  }
  async function naRead(files) {
    const ex = new Map(st.na.issues.map(x => [x.id, x])), out = [];
    for (const f of files) {
      try { const p = NA().parse(await f.text(), f.name); out.push(Object.assign(NA().plan(p, ex), { file: f.name, parsed: p })); }
      catch (e) { out.push({ file: f.name, error: e.message || String(e) }); }
    }
    st.na.prev = out; st.na.msg = ""; st.na.err = false; render();
  }
  async function naApply() {
    if (!st.na.prev || st.na.busy) return;
    st.na.busy = true; render();
    const who = (OPS.Auth && (OPS.Auth.name || OPS.Auth.label)) || actor().name || "관리자", tot = { new: 0, upd: 0, same: 0, conflict: 0, fail: 0, files: 0, again: 0 };
    try {
      for (const p of st.na.prev) {
        if (p.error) continue;
        const ex = new Map(st.na.issues.map(x => [x.id, x]));
        const fresh = NA().plan(p.parsed, ex);   // 미리 보기 뒤 다른 관리자가 먼저 올린 것까지 반영해 다시 계산
        const r = await NA().apply(Store, fresh, who);
        ["new", "upd", "same", "conflict", "fail"].forEach(k => { tot[k] += r[k] || 0; }); tot.files++; if (r.again) tot.again++;
        tot.skipped = (tot.skipped || 0) + (p.parsed.meta.skipped || 0); tot.badAmt = (tot.badAmt || 0) + (p.parsed.meta.badAmt || 0);
      }
      st.na.msg = `저장 완료 — 파일 ${tot.files}개 · 새 기록 ${tot.new} · 바뀐 기록 ${tot.upd} · 같은 기록 ${tot.same}${tot.again ? ` · 이미 받은 파일 ${tot.again}개(새 줄 안 만듦)` : ""}${tot.conflict ? ` · 동시에 바뀐 ${tot.conflict}건은 건너뜀(다시 올리면 반영)` : ""}${tot.fail ? ` · 실패 ${tot.fail}건` : ""}${tot.skipped ? ` · 건너뛴 줄 ${tot.skipped}개(고유번호·날짜 없음)` : ""}${tot.badAmt ? ` · 금액을 읽지 못한 기록 ${tot.badAmt}건(0원)` : ""}`;
      st.na.err = !!tot.fail; st.na.prev = null;
    } catch (e) { st.na.msg = "저장 실패: " + eWhy(e); st.na.err = true; }
    st.na.busy = false; render();
  }
  async function naXlsx() {
    const S = NA().month(st.na.issues, st.na.imps, naYm()), O = NA().openAll(st.na.issues, Date.now(), S.ym);
    await OPS.Rooms.need("xlsx");
    const X = window.XLSX, wb = X.utils.book_new(), sgn = x => x.amt ? (x.dir === "-" ? -x.amt : x.amt) : 0;
    const sum = [[NA().headline(S)], [NA().basisText(S)], [], ["총 건수", S.total], ["예약 오류", S.re.length], ["컴플레인", S.cp.length], ["미처리", S.pend], ["금액 영향(증감 기록분, 원)", S.net], ["방향 미기록 금액(원)", S.undir], [],
      ["유형", "건수", "금액 영향(원)", "방향 미기록(원)", "미처리"]].concat(S.byType.map(g => [g.k, g.n, g.net, g.undir, g.pend]), [[], ["채널(예약 오류)", "건수", "금액 영향(원)", "방향 미기록(원)", "미처리"]], S.byCh.map(g => [g.k, g.n, g.net, g.undir, g.pend]));
    const SD = slDoc(S.ym), SS = SD && OPS.Sales ? OPS.Sales.month(SD, S.ym, OPS.ymd(Date.now())) : null;   // [web] 월 매출(예약표)
    if (SS) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[OPS.Sales.headline(SS)], [slCloseLine(S.ym, SS)], [slBasis(SD)], [], ["플랫폼", "본관", "신관", "합계", "비중"]].concat(SS.rows.map(x => [x.k, Math.round(x.main), Math.round(x.annex), Math.round(x.tot), Math.round(x.share * 1000) / 10 + "%"]),
      [["객실 매출", Math.round((SS.byB.main || {}).rooms || 0), Math.round((SS.byB.annex || {}).rooms || 0), Math.round(SS.rooms)], ["기타 결제", Math.round((SS.byB.main || {}).misc || 0), Math.round((SS.byB.annex || {}).misc || 0), Math.round(SS.misc)], ["총 매출", Math.round(((SS.byB.main || {}).rooms || 0) + ((SS.byB.main || {}).misc || 0)), Math.round(((SS.byB.annex || {}).rooms || 0) + ((SS.byB.annex || {}).misc || 0)), Math.round(SS.total)], [], ["기타 결제 내역", "건수", "금액"]],
      SS.cats.map(c => [c.k, c.n, Math.round(c.amt)]), [[], ["특이사항"]], SS.notes.map(n => [n.t]))), "월 매출");
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sum), "특이사항 요약");
    const det = [["날짜", "객실", "채널", "구분", "유형", "증감", "금액(원)", "정정 전", "정정 후", "상태", "기록", "내용(가림)", "비고(가림)", "받은 파일"]].concat(S.L.map(x => [x.date, x.room, x.ch, x.src === "re" ? "예약 오류" : "컴플레인", x.type, x.dir || "미기록", sgn(x) || (x.dir ? 0 : x.amt), x.before, x.after, x.stRaw || NA().STATE_LABEL[x.s], x.by, x.content, x.remark, (x.lastFile || {}).file || ""]));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(det), "상세");
    // 2026-12-03 아직 안 끝난 것 전체(모든 달 · 보류 포함) — 달 시트에는 그 달 기록만 있어, 지난달에서 넘어온 건이 빠지지 않게 따로 둔다
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([[NA().openHeadline(O)], [`${O.today} 기준 · 달과 상관없이 해결되지 않은 기록 전부(미해결 · 확인 필요 · 보류)`], [],
      ["발생일", "며칠째", "객실", "채널", "구분", "유형", "증감", "금액(원)", "처리 예정일", "예정일 지남", "상태", "기록", "내용(가림)", "비고(가림)", "받은 방식"]].concat(O.L.map(x => [x.date, x.age, x.room, x.ch, x.src === "re" ? "예약 오류" : "컴플레인", x.type, x.dir || "미기록", sgn(x) || (x.dir ? 0 : x.amt), x.due || "", x.over ? "지남" : "", x.stRaw || NA().STATE_LABEL[x.s], x.by, x.content, x.remark, x.dev === NA().OPS_DEV ? "OPS 직접 기록" : (x.lastFile || {}).file || "파일"]))), "미결 전체");
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["날짜", "상태", "그날 기록"]].concat(S.days.map(d => [d.iso, { got: "받음", none: "받음(이상 없음)", miss: "안 받음", pre: "첫 파일 이전", fut: "" }[d.k], d.n]))), "받은 파일");
    const name = `나이트오딧_특이사항_${S.ym}.xlsx`, blob = new Blob([X.write(wb, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }
  document.addEventListener("click", async e => {
    const sb = e.target.closest("[data-nast]");
    if (sb && st.tab === "naudit") {
      const x = st.na.issues.find(i => i.id === sb.dataset.id); if (!x) return;
      try { const ok = await NA().setStatus(Store, x, sb.dataset.nast, nlWho()); toast(ok ? `상태를 "${sb.dataset.nast}"(으)로 바꿨습니다` : "이미 그 상태입니다", ok ? "ok" : ""); } catch (err) { toast("상태를 바꾸지 못했습니다: " + eWhy(err), "hot"); }
      render(); return;
    }
    const b = e.target.closest("[data-na], [data-naopen]"); if (!b || st.tab !== "naudit") return;
    if (b.dataset.naopen) { st.na.open = st.na.open === b.dataset.naopen ? "" : b.dataset.naopen; render(); return; }
    const a = b.dataset.na;
    if (a === "prevm" || a === "nextm") { st.na.ym = naShift(naYm(), a === "prevm" ? -1 : 1); st.na.open = ""; render(); }
    else if (a === "cancel") { st.na.prev = null; render(); }
    else if (a === "apply") naApply();
    else if (a === "errby") { st.na.errBy = !st.na.errBy; render(); }
    else if (a === "allmore") { st.na.allMore = true; render(); }
    else if (a === "close") slClose(b.dataset.b);
    else if (a === "unclose") slUnclose(b.dataset.b);
    else if (a === "copy") { const ym = naYm(), D = slDoc(ym), NS = NA().month(st.na.issues, st.na.imps, ym); const SM = D && OPS.Sales ? OPS.Sales.month(D, ym, OPS.ymd(Date.now())) : null; const ok = await copyText([SM ? OPS.Sales.reportText(SM, SM.blds.length ? slCloseLine(ym, SM) : "") : "", NS.total ? NA().reportText(NS) : "", NA().openText(NA().openAll(st.na.issues, Date.now(), ym))].filter(Boolean).join("\n\n")); toast(ok ? "보고서를 복사했습니다(요약 문장 + 표)" : "복사하지 못했습니다", ok ? "" : "hot"); }
    else if (a === "xlsx") { try { await naXlsx(); } catch (err) { toast("엑셀을 만들지 못했습니다: " + eWhy(err), "hot"); } }
  });
  // 처리 예정일: 고르면 바로 저장(관리자 화면 = 모든 기록, 야간 기록 화면 = 내 기록 · 야간 파트는 동료 기록도)
  document.addEventListener("change", async e => {
    const t = e.target; if (!t || !t.dataset || t.dataset.nadue == null || (st.tab !== "naudit" && st.tab !== "nlog")) return;
    const x = (st.tab === "naudit" ? st.na.issues : st.nl.list).find(i => i.id === t.dataset.nadue); if (!x) return;
    try { const ok = await NA().setDue(Store, x, t.value, nlWho()); if (ok) toast(t.value ? `처리 예정일을 ${NA().mdOf(t.value)}(으)로 적었습니다` : "처리 예정일을 지웠습니다", "ok"); } catch (err) { toast("처리 예정일을 저장하지 못했습니다: " + eWhy(err), "hot"); }
    render();
  });
  document.addEventListener("change", e => { if (e.target && e.target.id === "naFile" && e.target.files && e.target.files.length) { const fs = [...e.target.files]; e.target.value = ""; naRead(fs); } });
  document.addEventListener("change", e => { if (e.target && e.target.id === "slFile" && e.target.files && e.target.files.length) { const fs = [...e.target.files]; e.target.value = ""; slRead(fs); } });

  // ---------- [web] 2026-12-02 야간 기록 — 예약 오류·시설·컴플레인을 직원이 OPS에서 직접 적는다 ----------
  // 전에는 나이트 오딧에서 적고 → 파일로 내보내고 → 관리자가 OPS에 올렸다. 이제 적는 즉시 관리자 "월정산·특이사항"에 보인다.
  // 계산·검증·가림은 js/naudit.js(OPS.NA.fromForm). 직원은 자기가 적은 기록만 읽고 고친다(DB 규칙 0017). 금액 합계·다른 사람 기록은 보이지 않는다.
  // 2026-12-03: 나이트 오딧에서 적은 밤은 "OPS로 자료 전달" 파일을 직원이 여기서 직접 올린다(관리자에게 따로 보내지 않음). 올린 기록도 "내 기록"(계정 uid — DB 규칙 0022)
  st.nl = { kind: "re", edit: "", seq: 0, msg: "", err: false, busy: false, sub: false, ready: false, list: [], imps: [], all: [], impAll: [], errs: [], more: false };
  const nlWho = () => ({ uid: (OPS.Auth && OPS.Auth.uid) || (!OPS.Auth && mem.get("staffTestUid", "") ? "test:" + mem.get("staffTestUid", "") : "") || (st.me && st.me.id) || "local", name: (OPS.Auth && (OPS.Auth.name || OPS.Auth.label)) || actor().name || "근무자" });
  function nlSub() {
    if (st.nl.sub || !NA()) return;
    if (!Store.backend) return;   // 저장소 연결 전(자정 뒤 스스로 다시 열려 이 탭에서 바로 시작할 때 · 2026-12-03): 여기서 받기를 걸면 시작이 통째로 멈춘다 → 연결된 뒤 다시 그릴 때 건다
    st.nl.sub = true;
    const fail = e => { st.nl.msg = "야간 기록을 불러오지 못했습니다: " + eWhy(e); st.nl.err = true; soon(); };
    Store.watch(NA().COL.issue, list => { st.nl.all = list; st.nl.ready = true; nlScope(); if (st.tab === "nlog") soon(); }, fail);
    Store.watch(NA().COL.imp, list => { st.nl.impAll = list; nlScope(); if (st.tab === "nlog") soon(); }, fail);
    Store.watch(NA().COL.err, list => { st.nl.errs = list; nlScope(); if (st.tab === "nlog") soon(); }, fail);
  }
  // 2026-12-03 기입 오류자를 볼 수 있는 사람 = 관리자급(SYSTEM OWNER · 관리 부서 · 프론트 부서장) + 그 기록을 적은 본인. 야간 파트 동료에게는 보이지 않는다
  //   DB 규칙 0024의 private.na_err_ok()와 같은 조건 — 직급이 더 나뉘면(중간 등급) 여기와 그 함수 두 곳만 고친다. 시험: mem staffTestHead=1 이면 로그인 없이 부서장처럼
  const naErrOk = () => OPS.Auth ? !!(OPS.Auth.owner || OPS.isMgr(OPS.Auth.dept) || ((OPS.Auth.head || OPS.Auth.lead) && OPS.Auth.dept === "FO")) : (OPS.isMgr(st.role) || (st.role === "FO" && (mem.get("staffTestHead", "") === "1" || mem.get("staffTestLead", "") === "1")));   // 0025: 프론트 책임 매니저 추가
  const nlErrCan = x => naErrOk() || nlMine(x);
  // 2026-12-03 야간 파트 함께 보기(DB 규칙 0023과 같은 조건): 설정 "본관·신관 모두 보는 직원"에 켜진 프론트 개인 계정은 야간 파트 →
  //   야간 기록을 동료 것 · 관리자가 올린 것까지 함께 보고 상태 · 처리 예정일을 바꾼다. 그 밖의 직원은 전처럼 자기가 적거나 올린 기록만
  const nlMine = x => !!x.uid && x.uid === nlWho().uid;
  const nlTeam = () => inBoth() && (OPS.Auth ? OPS.Auth.dept === "FO" : st.role === "FO");
  function nlScope() {
    const L = st.nl, t = nlTeam();
    // 로그인한 뒤에 켜졌으면 동료 기록은 아직 내려받지 않은 상태 → 서버에서 다시 받는다(끄는 쪽은 아래 걸러 보기로 바로 적용)
    if (L.ready && L.team === false && t && Store.refresh) { Store.refresh(NA().COL.issue); Store.refresh(NA().COL.imp); }
    L.team = t;
    L.list = NA().withErr(t ? (L.all || []) : (L.all || []).filter(nlMine), L.errs || [], nlErrCan);
    L.imps = t ? (L.impAll || []) : (L.impAll || []).filter(nlMine);
  }
  const nlDow = iso => "일월화수목금토"[new Date(iso + "T00:00:00Z").getUTCDay()];
  // ---------- [web] 2026-12-07 시설 작업대 보강(대표 결정 ④): 야간 기록의 시설 건 → [시설에 수리 요청] 1번 ----------
  //   객실 · 분류 · 시각은 기록에서 자동으로 채운다. 야간 기록 문서에는 쓰지 않는다(수리 업무만 새로 생긴다).
  //   같은 건(같은 객실 · 같은 내용)의 열린 수리 업무가 있으면 다시 만들지 않는다. 내용은 가림(OPS.mask)을 거쳐 제목으로 간다.
  const NL_FM_CAT = ["냉방/난방", "수도/배관", "전기/조명", "전자기기/IT"];
  const nlFmTitle = x => OPS.mask(String(x.content || "").replace(/\s+/g, " ").trim()).slice(0, 80) || (x.typeRaw || "시설") + " 이상";
  const nlFmRoom = x => { const m = /^\d{1,5}$/.exec(String(x.room || "").replace(/호$/, "").trim()); return m ? String(+m[0]) : ""; };
  const nlFmHit = x => { const room = nlFmRoom(x), title = nlFmTitle(x); return st.tasks.filter(t => t.toDept === "FM" && t.kind === "repair" && (t.room || "") === room && t.title === title).sort((a, b) => b.createdAt - a.createdAt)[0] || null; };
  function nlFmBox(x) {
    const t = nlFmHit(x), open = t && Core.isOpen(t);
    return `<p class="na-h">시설 수리</p><div class="na-acts nl-fm">${open ? `<span class="chip go">수리 요청함 · ${esc(fmPlanTxt(t) || t.status)}</span><button type="button" class="btn sm" data-open="${esc(t.id)}">업무 보기</button>`
      : `<button type="button" class="btn sm main" data-nl="fmreq" data-id="${esc(x.id)}">시설에 수리 요청</button>${t ? `<span class="sub" style="margin:0">앞서 요청한 건: ${esc(t.status)} · ${esc(hm(t.createdAt))}</span>` : ""}`}</div>`;
  }
  async function nlFmReq(x, b) {
    if (b) b.disabled = true;
    try {
      const hit = nlFmHit(x);
      if (hit && Core.isOpen(hit)) { toast(`이미 수리 요청이 있습니다(${hit.status}). 다시 만들지 않았습니다.`, ""); return; }
      const no = nlFmRoom(x), M = boardM(), ids = no ? (M.buildings || []).map(bb => OPS.Rooms.roomId(bb.id, no)).filter(id => M.rooms[id]) : [], rid = ids.length === 1 ? ids[0] : "", r = rid ? M.rooms[rid] : null;
      await Core.createTask({ kind: "repair", toDept: "FM", title: nlFmTitle(x), room: no, building: r ? r.b : "", roomId: rid, category: NL_FM_CAT.includes(x.typeRaw) ? x.typeRaw : "",
        detail: `야간 기록 ${NA().mdOf(x.date)}${x.action ? " · 조치: " + OPS.mask(String(x.action)).slice(0, 200) : ""}`, priority: "일반" }, actor());
      toast(`✓ ${no ? no + "호 " : ""}시설에 수리 요청했습니다 — 시설 화면에 바로 뜹니다`, "ok");
    } catch (err) { toast("수리 요청을 보내지 못했습니다: " + (err && err.message || err), "hot"); }
    finally { if (b && b.isConnected) b.disabled = false; render(); }
  }
  function nlView() {
    if (!NA()) return `<section class="card"><p>야간 기록 모듈을 불러오지 못했습니다. 새로고침해 주십시오.</p></section>`;
    nlSub(); nlScope();
    const N = NA(), L = st.nl, shift = N.shiftOf(Date.now()), who = nlWho(), team = !!L.team;
    const ed = L.edit ? L.list.find(x => x.id === L.edit) : null, kind = ed ? ed.src : L.kind;
    const tg = ed ? "e" + ed.id.slice(-6) : kind + L.seq;   // 칸 이름을 바꿔 "입력 중 값 지키기"가 다른 기록의 값을 덮지 않게
    const v = (k, d) => esc(ed && ed[k] != null && ed[k] !== "" ? String(ed[k]) : (d || ""));
    const opt = (list, cur, lab) => list.map(o => `<option value="${esc(o)}"${o === cur ? " selected" : ""}>${esc(lab ? lab(o) : o)}</option>`).join("");
    const closed = L.imps.filter(i => i.shift === shift).sort((a2, b2) => (b2.lastAt || b2.at || 0) - (a2.lastAt || a2.at || 0))[0], nShift = L.list.filter(x => x.date === shift).length;
    const msg = L.msg ? `<div class="na-msg ${L.err ? "err" : ""}" role="status">${esc(L.msg)}</div>` : "";
    const head = `<section class="card nl-head"><div><p class="nl-k">지금 근무</p><p class="nl-shift">${esc(N.mdOf(shift))}(${nlDow(shift)}) 밤</p>
        <p class="sub">이 밤에 ${team ? "야간 파트가" : "내가"} 적거나 올린 기록 ${nShift}건 · ${closed ? `<b class="nl-ok">✓ 마감함</b> ${esc(hm(closed.lastAt || closed.at))}${closed.self ? " · 나이트 오딧 파일 올림" : closed.noIssue ? " · 이상 없음" : ` · ${closed.total}건`}${team && closed.uid !== who.uid ? " · " + esc((closed.direct ? closed.by : closed.lastAdmin || closed.admin || closed.by) || "관리자") : ""}` : `<b class="nl-wait">● 아직 마감 안 함</b>`}</p></div>
        <div class="nl-close"><button type="button" class="btn ${closed ? "" : "main"}" data-nl="close" ${L.busy ? "disabled" : ""}>${closed ? "마감 다시 하기" : nShift ? "야간 기록 마감" : "이상 없음으로 마감"}</button>
        <p class="sub">근무를 끝낼 때 한 번 누릅니다. 적을 일이 없던 밤도 눌러 주세요. 관리자 화면에 "이상 없음"으로 남습니다.</p></div></section>`;
    // 나이트 오딧에서 적은 밤: 파일을 여기서 올리면 끝(관리자에게 따로 보내지 않는다). 올리면 그 밤은 마감한 것으로 남는다
    const up = `<section class="card nl-up"><div><h2>나이트 오딧 파일 올리기 <small>나이트 오딧에서 적은 밤만</small></h2>
        <p class="sub">나이트 오딧 <b>OPS로 자료 전달</b>에서 만든 파일(.json)을 여기에 올립니다. 올리면 관리자 화면에 바로 보이고, 그 밤은 마감한 것으로 남습니다. 관리자에게 따로 보내지 않아도 됩니다. 같은 파일을 다시 올려도 겹치지 않습니다.</p></div>
        <label class="btn na-up ${L.busy ? "dis" : ""}">${L.busy ? "올리는 중…" : "파일 고르기"}<input type="file" id="nlFile" accept=".json,application/json" multiple hidden ${L.busy ? "disabled" : ""}></label></section>`;
    const seg = ed ? `<p class="nl-editing">고치는 중: ${esc(N.mdOf(ed.date))} · ${esc(ed.room ? ed.room + "호" : "객실 미기재")} · ${esc(ed.type)} <button type="button" class="lnk" data-nl="cancel">고치기 취소</button></p>`
      : `<div class="viewsw nl-sw" role="group" aria-label="기록 종류"><button type="button" data-nl="kind-re" aria-pressed="${kind === "re"}">예약 오류</button><button type="button" data-nl="kind-cp" aria-pressed="${kind === "cp"}">시설·컴플레인</button></div>`;
    const common = `<div class="row2"><label class="f">날짜<input type="date" id="nlDate_${tg}" value="${v("date", shift)}" required></label><label class="f">객실 번호<input id="nlRoom_${tg}" maxlength="30" inputmode="numeric" placeholder="예: 1015" value="${v("room")}"></label></div>`;
    const reForm = () => `${common}
        <div class="row2"><label class="f">유형<select id="nlType_${tg}">${opt(N.RE_TYPES, ed ? ed.typeRaw : "", o => o.slice(0, 1) + " " + N.reType(o))}</select></label>
          <label class="f">플랫폼<select id="nlCh_${tg}"><option value="">고르기</option>${opt(N.CH_FORM, ed ? ed.ch : "")}</select></label></div>
        <label class="f">내용<textarea id="nlContent_${tg}" maxlength="600" placeholder="예: 11/29 칸에 판매가로 적혀 있어 입금가로 고침" required>${v("content")}</textarea></label>
        <div class="row2"><label class="f">정정 전 금액(원)<input id="nlBefore_${tg}" inputmode="numeric" placeholder="예: 300000" value="${ed && ed.before != null ? ed.before : ""}"></label>
          <label class="f">정정 후 금액(원)<input id="nlAfter_${tg}" inputmode="numeric" placeholder="예: 250000" value="${ed && ed.after != null ? ed.after : ""}"></label></div>
        <p class="sub nl-hint">정정 전·후를 적으면 영향 금액과 증감은 자동으로 계산합니다. 전·후를 모르면 아래 두 칸만 적습니다.</p>
        <div class="row2"><label class="f">영향 금액(원)<input id="nlAmt_${tg}" inputmode="numeric" placeholder="전·후를 적었으면 비워 둠" value="${ed && ed.before == null && ed.amt ? ed.amt : ""}"></label>
          <label class="f">증감<select id="nlDir_${tg}">${[["", "모름"], ["증가", "매출 증가(+)"], ["감소", "매출 감소(−)"]].map(([a2, b2]) => `<option value="${a2}"${ed && ed.before == null && ((ed.dir === "+" && a2 === "증가") || (ed.dir === "-" && a2 === "감소")) ? " selected" : ""}>${b2}</option>`).join("")}</select></label></div>
        <div class="row2"><label class="f">상태<select id="nlSt_${tg}">${opt(N.RE_STATUS, ed ? ed.stRaw : "미해결", o => o.replace("확인필요", "확인 필요"))}</select></label>
          <label class="f">기입 오류자(알면 · 관리자만 봄)<input id="nlErrBy_${tg}" maxlength="20" placeholder="예약표에 잘못 적은 사람" value="${v("errBy")}"></label></div>
        <div class="row2"><label class="f">처리 예정일(환불·정산 날짜를 알면)<input type="date" id="nlDue_${tg}" value="${v("due")}"></label>
          <label class="f">비고<input id="nlRemark_${tg}" maxlength="200" value="${v("remark")}"></label></div>
        <p class="sub nl-hint">취소는 됐는데 환불·정산이 아직이면 유형 <b>⑪ 환불 대기</b>를 고르고 처리 예정일을 적습니다. 끝날 때까지 관리자 화면 "아직 안 끝난 특이사항"에 남고, 처리되면 아래 목록에서 상태를 <b>해결</b>로 바꿉니다.</p>`;
    const cpForm = () => `<div class="row2"><label class="f">날짜<input type="date" id="nlDate_${tg}" value="${v("date", shift)}" required></label><label class="f">시각(24시간제)<input type="time" id="nlTime_${tg}" value="${v("time")}"></label></div>
        <div class="row2"><label class="f">객실 번호<input id="nlRoom_${tg}" maxlength="30" inputmode="numeric" placeholder="예: 1015" value="${v("room")}"></label><label class="f">구분<select id="nlCat_${tg}">${opt(N.CPL.cats, ed ? ed.cat : "시설")}</select></label></div>
        <div class="row2"><label class="f">유형<select id="nlType_${tg}">${opt(N.CPL.types, ed ? ed.typeRaw : "")}</select></label><label class="f">심각도<select id="nlSev_${tg}">${opt(N.CPL.sevs, ed ? ed.sev : "일반")}</select></label></div>
        <label class="f">내용<textarea id="nlContent_${tg}" maxlength="600" placeholder="예: 객실 온수가 미지근하다는 전화 접수" required>${v("content")}</textarea></label>
        <label class="f">조치<input id="nlAction_${tg}" maxlength="300" placeholder="예: 시설팀 호출 후 1012호로 객실 변경" value="${v("action")}"></label>
        <div class="row2"><label class="f">상태<select id="nlSt_${tg}">${opt(N.CPL.status, ed ? ed.stRaw : "처리완료", o => o.replace("보고필요", "보고 필요").replace("처리완료", "처리 완료").replace("처리중", "처리 중"))}</select></label>
          <label class="f">후속 조치<select id="nlFu_${tg}">${opt(["불필요", "필요"], ed ? ed.fu : "불필요", o => o === "필요" ? "필요(다음 근무에서 마무리)" : o)}</select></label></div>
        <div class="row2"><label class="f">후속 조치 완료일<input type="date" id="nlFuDone_${tg}" value="${v("fuDone")}"></label><label class="f">비고<input id="nlRemark_${tg}" maxlength="200" value="${v("remark")}"></label></div>
        <p class="sub nl-hint">심각도는 처리 상태와 별개로 일 자체의 무게입니다. 경찰 인계 등 안전 사건은 상태 "보고 필요", 심각도 "긴급"으로 남깁니다.</p>`;
    const form = `<section class="card"><h2>${ed ? "기록 고치기" : kind === "re" ? "예약 오류 적기" : "시설·컴플레인 적기"}</h2>${seg}
        <form id="nlForm" class="new" data-keep data-kind="${kind}" data-tg="${tg}" autocomplete="off">${kind === "re" ? reForm() : cpForm()}
        <p class="sub nl-hint">투숙객 이름·전화·카드 번호는 적지 않습니다. 전화번호·예약번호처럼 긴 숫자는 저장할 때 자동으로 가립니다.</p>
        <button class="btn main" type="submit" ${L.busy ? "disabled" : ""}>${L.busy ? "저장 중…" : ed ? "고친 내용 저장" : "기록 저장"}</button></form></section>`;
    const since = N.kstYmd(Date.now() - 30 * 864e5);
    const mineAll = L.list.slice().sort((a2, b2) => String(b2.date).localeCompare(String(a2.date)) || (b2.cAt || 0) - (a2.cAt || 0));
    const rowsL = L.more ? mineAll : mineAll.filter(x => x.date >= since || x.s !== "done");   // 아직 안 끝난 건은 30일이 지나도 숨기지 않는다
    const nOpen = mineAll.filter(x => x.s !== "done").length, today = N.kstYmd(Date.now()), isFile = x => x.dev !== N.OPS_DEV;
    const stSel = x => (x.src === "cp" ? N.CPL.status : N.RE_STATUS).map(o => `<button type="button" class="btn sm" data-nl="st" data-v="${esc(o)}" data-id="${esc(x.id)}" aria-pressed="${x.stRaw === o}">${esc(o.replace("확인필요", "확인 필요").replace("보고필요", "보고 필요").replace("처리완료", "처리 완료").replace("처리중", "처리 중"))}</button>`).join("");
    const other = x => team && !nlMine(x), wr = x => x.by || (x.firstFile && x.firstFile.by) || (x.uid ? "" : "관리자가 올림");
    const list = `<section class="card ${team ? "nl-team" : ""}"><h2>${team ? "야간 파트 기록" : "내가 적거나 올린 기록"} <small>${rowsL.length}건${L.more ? "" : " · 최근 30일 + 아직 안 끝난 것"}${nOpen ? ` · 아직 안 끝난 것 ${nOpen}건` : ""}</small></h2>
        ${!L.ready ? `<p class="sub">불러오는 중…</p>` : rowsL.length ? `<div class="na-list" role="list">${rowsL.map(x => `<div class="na-row nl-row ${L.open === x.id ? "on" : ""}" role="listitem"><button type="button" class="na-rb" data-nl="open" data-id="${esc(x.id)}" aria-expanded="${L.open === x.id}">
          <span class="na-c1">${esc(N.mdOf(x.date))}</span><span class="na-c2">${esc(x.room || "-")}</span><span class="na-c3">${esc(x.src === "cp" ? (x.cat || "컴플레인") : x.ch)}</span><span class="na-c4">${esc(x.type)}${other(x) && wr(x) ? ` <small class="nl-by">${esc(wr(x))}</small>` : ""}</span><span class="na-c5 num">${naAmt(x)}</span><span class="na-c7">${naSt(x, true)}</span></button>
          ${L.open === x.id ? `<div class="na-det"><dl>${team ? `<dt>적은 사람</dt><dd>${esc(wr(x) || "미상")}${nlMine(x) ? " (나)" : !x.uid ? "" : " · 야간 파트 동료"}</dd>` : ""}<dt>내용</dt><dd>${esc(x.content || "없음")}</dd>${x.src === "cp" ? `<dt>조치</dt><dd>${esc(x.action || "없음")}</dd>` : ""}${x.remark ? `<dt>비고</dt><dd>${esc(x.remark)}</dd>` : ""}${x.src !== "cp" && x.errBy ? `<dt>기입 오류자</dt><dd>${esc(x.errBy)} <small class="nl-priv">관리자와 나만 봄</small></dd>` : ""}${x.due ? `<dt>처리 예정일</dt><dd>${esc(N.mdOf(x.due))}${x.s !== "done" && x.due < today ? " · 지남" : ""}</dd>` : ""}<dt>적은 때</dt><dd>${esc(hm(x.cAt || x.inAt || 0))}${x.uAt && x.uAt !== x.cAt ? " · 고침 " + esc(hm(x.uAt)) : ""}${isFile(x) ? " · 나이트 오딧 파일로 올림" : ""}</dd></dl>
            ${x.src === "cp" && x.cat === "시설" ? nlFmBox(x) : ""}<p class="na-h">상태 바꾸기</p><div class="na-acts">${stSel(x)}</div>${isFile(x) ? (x.src === "re" ? naDueBox(x) : "") + `<p class="sub na-sh">내용은 나이트 오딧에서 고친 뒤 파일을 다시 올립니다. 상태와 처리 예정일은 여기서 바꿉니다.</p>` : other(x) ? (x.src === "re" ? naDueBox(x) : "") + `<p class="sub na-sh">동료가 적은 기록입니다. 상태와 처리 예정일은 여기서 바꾸고, 내용은 적은 사람이 고칩니다.</p>` : `<div class="na-acts"><button type="button" class="btn sm" data-nl="edit" data-id="${esc(x.id)}">내용 고치기</button></div>`}</div>` : ""}</div>`).join("")}</div>
          ${!L.more && mineAll.length > rowsL.length ? `<button type="button" class="lnk" data-nl="more">30일보다 오래된 기록 ${mineAll.length - rowsL.length}건 더 보기</button>` : ""}`
          : `<div class="empty">아직 적거나 올린 기록이 없습니다.</div>`}
        <p class="sub">${team ? `야간 파트로 지정된 계정이라 야간 파트 동료가 적거나 올린 기록과 관리자가 올린 기록이 함께 보입니다. 앞 근무자가 남긴 "아직 안 끝난 것"은 처리되면 여기서 상태를 바꿔 주세요. 기입 오류자는 관리자와 적은 본인만 봅니다. 금액 합계와 월 매출은 관리자 "월정산·특이사항"에만 있습니다.` : `여기에는 내가 적거나 올린 기록만 보입니다. 전체 기록과 금액 합계는 관리자 "월정산·특이사항"에 모입니다.`}</p></section>`;
    return msg + head + up + form + list;
  }
  // 나이트 오딧 "OPS로 자료 전달" 파일을 직원이 직접 올린다. 같은 기록은 건너뛰고, 나이트 오딧에서 고친 기록만 덮어쓴다(이전 값은 이력에 남음)
  async function nlUpload(files) {
    const L = st.nl; if (L.busy) return;
    if (!L.ready) { L.msg = "기록을 불러오는 중입니다. 잠시 뒤 다시 올려 주세요."; L.err = true; render(); return; }
    L.busy = true; L.msg = ""; L.err = false; render();
    const who = nlWho(), tot = { files: 0, new: 0, upd: 0, same: 0, dup: 0, conflict: 0, fail: 0, skipped: 0, badAmt: 0, none: 0 }, bad = [], shifts = [];
    for (const f of files) {
      try {
        const p = NA().parse(await f.text(), f.name);
        const r = await NA().apply(Store, NA().plan(p, new Map(L.list.map(x => [x.id, x])), nlErrCan), who.name, { uid: who.uid });
        ["new", "upd", "same", "dup", "conflict", "fail"].forEach(k => { tot[k] += r[k] || 0; });
        tot.files++; tot.skipped += p.meta.skipped || 0; tot.badAmt += p.meta.badAmt || 0; if (p.meta.noIssue) tot.none++;
        if (p.meta.shift && !shifts.includes(p.meta.shift)) shifts.push(p.meta.shift);
      } catch (e) { bad.push((e && e.message) || String(e)); }
    }
    const parts = [];
    if (tot.files) parts.push(`올렸습니다 — 파일 ${tot.files}개(${shifts.sort().map(s => NA().mdOf(s) + " 밤").join(", ")})${tot.none && tot.none === tot.files ? " · 이상 없음(0건)" : ` · 새 기록 ${tot.new}건 · 고친 기록 ${tot.upd}건 · 이미 올린 기록 ${tot.same}건`}${tot.dup ? ` · 다른 사람이 먼저 올린 기록 ${tot.dup}건(겹쳐 저장하지 않음)` : ""}${tot.conflict ? ` · 동시에 바뀐 ${tot.conflict}건은 건너뜀(다시 올리면 반영)` : ""}${tot.fail ? ` · 저장 실패 ${tot.fail}건(다시 올려 주세요)` : ""}${tot.skipped ? ` · 건너뛴 줄 ${tot.skipped}개(고유번호·날짜 없음)` : ""}${tot.badAmt ? ` · 금액을 읽지 못한 기록 ${tot.badAmt}건(0원으로 들어감 — 나이트 오딧에서 숫자로 고쳐 다시 올리기)` : ""}. 관리자 화면에 바로 보입니다.`);
    if (bad.length) parts.push("올리지 못한 파일 — " + bad.join(" / "));
    L.msg = parts.join(" "); L.err = !!(bad.length || tot.fail);
    toast(tot.files && !L.err ? "나이트 오딧 파일을 올렸습니다" : bad.length && !tot.files ? "파일을 올리지 못했습니다" : "일부만 올렸습니다 — 안내를 확인해 주세요", L.err ? "hot" : "ok");
    L.busy = false; render();
  }
  document.addEventListener("change", e => { if (e.target && e.target.id === "nlFile" && e.target.files && e.target.files.length) { const fs = [...e.target.files]; e.target.value = ""; nlUpload(fs); } });
  async function nlSave(f) {
    const L = st.nl, tg = f.dataset.tg, kind = f.dataset.kind, g = k => ($("nl" + k + "_" + tg) || {}).value;
    const ed = L.edit ? L.list.find(x => x.id === L.edit) : null;
    if (L.busy) return;
    L.busy = true; L.msg = ""; L.err = false;
    try {
      const who = nlWho();
      const input = kind === "re" ? { date: g("Date"), room: g("Room"), type: g("Type"), platform: g("Ch"), content: g("Content"), amount: g("Amt"), dir: g("Dir"), before: g("Before"), after: g("After"), status: g("St"), remark: g("Remark"), errorBy: g("ErrBy"), due: g("Due") }
        : { date: g("Date"), time: g("Time"), room: g("Room"), category: g("Cat"), type: g("Type"), severity: g("Sev"), content: g("Content"), action: g("Action"), status: g("St"), followUp: g("Fu"), followUpDone: g("FuDone"), remark: g("Remark") };
      const rec = NA().fromForm(kind, input, who, Date.now(), ed);
      const r = await NA().saveDirect(Store, rec, who, ed);
      L.msg = r.kind === "same" ? "바뀐 내용이 없습니다." : `${NA().mdOf(rec.date)} ${rec.room ? rec.room + "호 " : ""}${kind === "re" ? "예약 오류" : "시설·컴플레인"} 기록을 ${ed ? "고쳤습니다" : "저장했습니다"}. 관리자 화면에 바로 보입니다.`;
      L.edit = ""; L.seq++; L.open = r.id;
      toast(ed ? "고친 내용을 저장했습니다" : "기록을 저장했습니다", "ok");
    } catch (e) { L.msg = (e && e.message) || String(e); L.err = true; toast(L.msg, "hot"); }
    L.busy = false; render();
  }
  document.addEventListener("submit", e => { if (e.target && e.target.id === "nlForm") { e.preventDefault(); nlSave(e.target); } });
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-nl]"); if (!b || st.tab !== "nlog") return;
    const a = b.dataset.nl, L = st.nl, x = b.dataset.id ? L.list.find(i => i.id === b.dataset.id) : null;
    if (a === "kind-re" || a === "kind-cp") { L.kind = a.slice(5); L.msg = ""; render(); }
    else if (a === "open") { L.open = L.open === b.dataset.id ? "" : b.dataset.id; render(); }
    else if (a === "more") { L.more = true; render(); }
    else if (a === "edit" && x && x.dev === NA().OPS_DEV && nlMine(x)) { L.edit = x.id; L.msg = ""; render(); const f = $("nlForm"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "start" }); }
    else if (a === "cancel") { L.edit = ""; L.msg = ""; render(); }
    else if (a === "fmreq" && x) { await nlFmReq(x, b); }
    else if (a === "st" && x) {
      try { const ok = await NA().setStatus(Store, x, b.dataset.v, nlWho()); toast(ok ? `상태를 "${b.dataset.v}"(으)로 바꿨습니다` : "이미 그 상태입니다", ok ? "ok" : ""); } catch (err) { toast("상태를 바꾸지 못했습니다: " + eWhy(err), "hot"); }
      render();
    } else if (a === "close") {
      if (L.busy) return;
      L.busy = true; render();
      try {
        const who = nlWho(), shift = NA().shiftOf(Date.now()), n = L.list.filter(i => i.date === shift).length;
        await NA().closeShift(Store, who, shift, n);
        L.msg = `${NA().mdOf(shift)} 밤 기록을 마감했습니다${n ? ` (${n}건)` : " (이상 없음)"}. 마감한 뒤에도 기록을 더 적거나 고칠 수 있습니다.`; L.err = false; toast("야간 기록을 마감했습니다", "ok");
      } catch (err) { L.msg = "마감하지 못했습니다: " + eWhy(err); L.err = true; toast(L.msg, "hot"); }
      L.busy = false; render();
    }
  });

  // ---------- [web] 2026-12-02 월 매출(예약표 기준) — 팀장·총괄용: 결과와 특이사항만 ----------
  // 계산은 js/sales.js(OPS.Sales). 저장은 달별 합계(salesMonth, 관리자만 — DB 규칙 0016). 이름·연락처·예약번호·코멘트 원문은 저장하지 않는다.
  const slDoc = ym => (st.na.sales || []).find(x => x.id === ym) || null;
  const slBasis = D => ["main", "annex"].filter(b => D && D[b]).map(b => `${OPS.Sales.BN[b]}: ${D[b].file || "예약표"} · ${D[b].at ? hm(D[b].at) : ""} 올림${D[b].by ? " · " + D[b].by : ""}`).join(" / ");
  function slView(ym, NS, NO) {
    if (!OPS.Sales) return "";
    const SL = OPS.Sales, m = +ym.slice(5, 7), D = slDoc(ym), W = SL.won, K = SL.short, today = OPS.ymd(Date.now());
    const S = D ? SL.month(D, ym, today) : null;
    const title = `<h2 class="sl-sec">① ${m}월 매출 <small>예약표 기준 · 플랫폼 + 기타 결제</small></h2>`;
    if (!S || !S.blds.length) return title + `<section class="card sl-card"><p class="sl-empty">아직 ${m}월 매출이 없습니다. 위 <b>예약표 올리기</b>로 예약표(2026(본관)·2026(신관) 시트가 있는 엑셀)를 올리면 플랫폼별 객실 매출과 기타 결제가 바로 나옵니다. 이 화면에서 올린 예약표는 객실 현황을 바꾸지 않습니다.</p></section>`;
    const two = S.blds.length > 1, one = two ? "" : SL.BN[S.blds[0]];
    const bb = b => S.byB[b] || { rooms: 0, misc: 0 };
    const pct = x => (x * 100 >= 10 ? Math.round(x * 100) : (Math.round(x * 1000) / 10)) + "%";
    // 플랫폼 색 = 예약표 칸 색 그대로(2026-12-03). 색표에 없는 이름은 회색 "그 밖"
    const cv = k => SL.colorOf(k) ? `--c:${SL.colorOf(k)};` : "", cc = k => SL.colorOf(k) ? "" : " sl-c0";
    const sw = k => `<i class="sl-sw${cc(k)}" style="${cv(k)}" aria-hidden="true"></i>`;
    // 한 줄 막대: 고정 순서(색 순서)로 이어 붙이고, 넓은 칸에만 비중 글자. 마우스를 올리면 이름·금액·비중
    const bar = (rows, total, cls, label) => {
      if (!total) return "";
      const by = {}; rows.forEach(x => { const s = SL.slotOf(x.k); (by[s] || (by[s] = { s, k: s ? x.k : "그 밖", v: 0, names: [] })).v += x.v; if (!s) by[s].names.push(x.k); });
      const segs = Object.values(by).filter(g => g.v > 0).sort((a, b) => (a.s || 99) - (b.s || 99));
      return `<div class="sl-bar2 ${cls}" role="img" aria-label="${esc(label)}: ${esc(segs.map(g => `${g.k} ${pct(g.v / total)}`).join(", "))}">${segs.map(g => {
        const sh = g.v / total, tip = `${g.k}${g.names.length ? " (" + g.names.join("·") + ")" : ""} · ${W(g.v)}원 · ${pct(sh)}`;
        const hex = g.s ? SL.colorOf(g.k) : "";
        return `<span class="sl-seg${hex ? (SL.lightBg(hex) ? " lt" : "") : " sl-c0 lt"}" data-ch="${esc(g.k)}" style="flex-grow:${g.v};${hex ? `--c:${hex};` : ""}" tabindex="0" data-tip="${esc(tip)}">${cls === "tall" && sh >= 0.07 ? `<b>${pct(sh)}</b>` : ""}</span>`;
      }).join("")}</div>`;
    };
    const rowsAll = S.rows.map(x => ({ k: x.k, v: x.tot }));
    const legend = (() => {
      const seen = new Set(), items = [];
      S.rows.forEach(x => { const s = SL.slotOf(x.k), key = s || "x"; if (seen.has(key)) return; seen.add(key); items.push(s ? { s, k: x.k } : { s: 0, k: "그 밖" }); });
      items.sort((a, b) => (a.s || 99) - (b.s || 99));
      return `<ul class="sl-legend">${items.map(i => `<li>${sw(i.k === "그 밖" ? "" : i.k)}${esc(i.k)}</li>`).join("")}</ul>`;
    })();
    const bldBars = two ? ["main", "annex"].map(b => {
      const rs = S.rows.map(x => ({ k: x.k, v: x[b] })).filter(x => x.v);
      return `<div class="sl-brow"><span class="sl-bname">${SL.BN[b]}</span>${bar(rs, bb(b).rooms, "thin", SL.BN[b] + " 플랫폼 비중")}<span class="sl-bval">${K(bb(b).rooms)}</span></div>`;
    }).join("") : "";
    // 전월 대비(지난달·이번 달 모두 끝난 달일 때만)
    const prevYm = naShift(ym, -1), PD = slDoc(prevYm), P = PD ? SL.month(PD, prevYm, today) : null;
    const done = today.slice(0, 7) > ym;
    const delta = P && P.total && done && P.blds.length === S.blds.length ? (S.total - P.total) / P.total : null;
    const deltaHtml = delta === null ? (done ? "" : `<span class="sl-prog">진행 중인 달 · 지금 잡힌 예약 기준</span>`)
      : `<span class="sl-delta ${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "▲" : "▼"} 지난달보다 ${Math.abs(Math.round(delta * 1000) / 10)}% ${delta >= 0 ? "늘었습니다" : "줄었습니다"} <small>(${prevYm.slice(5).replace(/^0/, "")}월 ${K(P.total)})</small></span>`;
    // 특이사항: 고칠 것 → 확인 → 참고. 첫 마디(— 앞)는 굵게, 나머지는 설명
    const notes = S.notes.slice();
    if (NS && NS.total) notes.push({ lv: NS.pend ? "warn" : "info", t: `나이트 오딧 특이사항 ${NS.total}건 · 미처리 ${NS.pend}건 — ${NA().amountText(NS)}. 아래 ②에서 처리할 것부터 확인` });
    if (NO && (NO.carried || NO.over)) notes.push({ lv: "warn", t: `아직 안 끝난 특이사항 ${NO.n}건(지난달 이전에서 넘어온 것 ${NO.carried}건${NO.over ? ` · 예정일 지남 ${NO.over}건` : ""}) — 끝나기 전에는 예약표 매출과 플랫폼 정산이 안 맞을 수 있음. 아래 ② 맨 위 "아직 안 끝난 특이사항 전체"에서 확인` });
    if (NS && NS.miss) notes.push({ lv: "warn", t: `나이트 오딧 파일을 안 받은 날 ${NS.miss}일 — 아래 ② 받은 파일 현황` });
    const RANK = { hot: 0, warn: 1, info: 2 }, LV = { hot: ["!", "고칠 것"], warn: ["▲", "확인"], info: ["i", "참고"] };
    notes.sort((a, b) => RANK[a.lv] - RANK[b.lv]);
    const fix = notes.filter(n => n.lv !== "info").length;
    const nLine = t => { const i = t.indexOf(" — "); return i > 0 ? `<b>${esc(t.slice(0, i))}</b><span>${esc(t.slice(i + 3))}</span>` : `<b>${esc(t)}</b>`; };
    const noteHtml = `<section class="card sl-card"><h2>특이사항 <small>${fix ? `확인할 것 ${fix}건` : "확인할 것 없음"}</small></h2>${notes.length ? `<ul class="sl-notes">${notes.map(n => `<li class="sl-n-${n.lv}"><span class="sl-lv ${n.lv}"><i aria-hidden="true">${LV[n.lv][0]}</i>${LV[n.lv][1]}</span><p>${nLine(n.t)}</p></li>`).join("")}</ul>` : `<p class="sub">특이사항이 없습니다.</p>`}</section>`;
    // 플랫폼 표: 색 점 · 본관 · 신관 · 합계 · 비중 막대(플랫폼 색)
    const rows = S.rows.map(x => `<tr><td><span class="sl-pn">${sw(x.k)}${esc(x.k)}</span></td>${two ? `<td class="num sl-b">${x.main ? W(x.main) : "—"}</td><td class="num sl-b">${x.annex ? W(x.annex) : "—"}</td>` : ""}<td class="num"><b>${W(x.tot)}</b></td><td class="sl-shc"><span class="sl-meter" aria-hidden="true"><i class="${cc(x.k).trim()}" style="${cv(x.k)}width:${Math.max(1.5, x.share * 100 / (S.rows[0].share || 1))}%"></i></span><span class="sl-shn">${pct(x.share)}</span></td></tr>`).join("");
    const table = `<div class="sl-scroll"><table class="na-t sl-t"><thead><tr><th>플랫폼</th>${two ? `<th class="num sl-b">본관</th><th class="num sl-b">신관</th>` : ""}<th class="num">${two ? "합계(원)" : one + "(원)"}</th><th>비중</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td>객실 매출</td>${two ? `<td class="num sl-b">${W(bb("main").rooms)}</td><td class="num sl-b">${W(bb("annex").rooms)}</td>` : ""}<td class="num">${W(S.rooms)}</td><td></td></tr>
      <tr><td>기타 결제</td>${two ? `<td class="num sl-b">${W(bb("main").misc)}</td><td class="num sl-b">${W(bb("annex").misc)}</td>` : ""}<td class="num">${W(S.misc)}</td><td></td></tr>
      <tr class="sl-tot"><td>총 매출</td>${two ? `<td class="num sl-b">${W(bb("main").rooms + bb("main").misc)}</td><td class="num sl-b">${W(bb("annex").rooms + bb("annex").misc)}</td>` : ""}<td class="num">${W(S.total)}</td><td></td></tr></tfoot></table></div>`;
    // 기타 결제: 항목별 막대(한 가지 색 — 예약표 기타 결제 줄 색). 두 동을 올렸으면 항목마다 본관·신관 금액도 보여 준다
    const cmax = S.cats.length ? S.cats[0].amt : 0;
    const misc = S.cats.length ? `<section class="card sl-card"><h2>기타 결제 <small>${S.miscN}건 · ${W(S.misc)}원 · 코멘트로 항목 분류</small></h2><ul class="sl-mlist${two ? " two" : ""}">${S.cats.map(c => `<li><span class="sl-mn">${esc(c.k)}</span><span class="sl-meter"><i class="sl-cm" style="width:${Math.max(1.5, c.amt / cmax * 100)}%"></i></span><span class="sl-mv">${W(c.amt)}원 <small>${c.n}건</small>${two ? `<small class="sl-mb">본관 ${c.main ? W(c.main) : "—"} · 신관 ${c.annex ? W(c.annex) : "—"}</small>` : ""}</span></li>`).join("")}</ul></section>` : "";
    // 판매·단가: 예약표 월 집계표 값(판매가능·판매완료 객실)이 있으면 예약표와 같은 식으로, 없으면 금액 칸 기준으로(0원으로 적힌 연박 칸 포함)
    const BK = S.book, pc1 = x => (Math.round(x * 1000) / 10) + "%";
    const vol = BK ? `<p class="sl-book"><b>판매완료 ${BK.sold.toLocaleString("ko-KR")}박</b><span>판매가능 ${BK.avail.toLocaleString("ko-KR")}박</span><span>OCC ${pc1(BK.occ)}</span><span>ADR ${W(BK.adr)}원</span><span>RevPAR ${W(BK.revpar)}원</span><small>예약표 월 집계표 기준 · ADR = 총 매출(객실 + 기타 결제) ÷ 판매완료 객실</small></p>`
      : S.nights ? `<p class="sl-book"><b>판매 ${S.nights.toLocaleString("ko-KR")}박</b><span>1박 평균 ${W(S.total / S.nights)}원</span><small>금액 칸 기준(예약표 월 집계표 값을 찾지 못함) · 0원으로 적힌 연박 칸 포함 · 1박 평균 = 총 매출 ÷ 판매 박</small></p>` : "";
    const hero = `<section class="card sl-card sl-hero"><div class="sl-hl"><span class="sl-hk">${m}월 총 매출</span><b class="sl-hv">${K(S.total)}<small>원</small></b><span class="sl-hx">${W(S.total)}원</span>${deltaHtml}</div>
      <dl class="sl-hs"><div><dt>객실 매출</dt><dd>${K(S.rooms)}<small>원</small></dd><dd class="sub">플랫폼 색 칸 합계(기타 결제 줄의 플랫폼 색 포함)</dd></div>
      <div><dt>기타 결제</dt><dd>${K(S.misc)}<small>원</small></dd><dd class="sub">${S.miscN}건</dd></div>
      <div class="${fix ? "hot" : ""}"><dt>확인할 것</dt><dd>${fix}<small>건</small></dd><dd class="sub">${fix ? "아래 특이사항" : "없음"}</dd></div></dl>${vol}</section>`;
    // 본관 · 신관 따로(2026-12-03): 예약표가 동별 시트라서, 각 시트의 월 집계표와 같은 순서·같은 식으로 나란히 보여 준다. 월 집계표 값이 없는 동은 "—"
    const bld = two ? (() => {
      const k = { main: SL.bldKpi(S, "main"), annex: SL.bldKpi(S, "annex") }, T = BK ? { total: S.total, sold: BK.sold, avail: BK.avail, occ: BK.occ, adr: BK.adr, revpar: BK.revpar } : { total: S.total, sold: 0 };
      const cols = [k.main, k.annex, T], n = v => v.toLocaleString("ko-KR"), row = (name, f, sub) => `<tr><td>${name}${sub ? `<small>${sub}</small>` : ""}</td>${cols.map((c, i) => `<td class="num${i === 2 ? " sl-bt" : ""}">${f(c)}</td>`).join("")}</tr>`;
      const need = f => c => c.sold ? f(c) : "—";
      return `<section class="card sl-card"><h2>본관 · 신관 <small>예약표 각 시트의 월 집계표와 같은 값</small></h2><div class="sl-scroll"><table class="na-t sl-bldt"><thead><tr><th>항목</th><th class="num">본관</th><th class="num">신관</th><th class="num">합계</th></tr></thead><tbody>
        ${row("달성매출", c => W(c.total), "원 · 객실 + 기타 결제")}${row("판매가능 객실", need(c => n(c.avail)), "박")}${row("판매완료 객실", need(c => n(c.sold)), "박")}${row("OCC", need(c => (c.occ * 100).toFixed(1) + "%"), "판매완료 ÷ 판매가능")}${row("ADR", need(c => W(c.adr)), "원 · 달성매출 ÷ 판매완료")}${row("RevPAR", need(c => W(c.revpar)), "원 · 달성매출 ÷ 판매가능")}
        </tbody></table></div>${cols.slice(0, 2).some(c => !c.sold) ? `<p class="sub">"—"는 올린 예약표에서 그 동의 월 집계표 값(판매가능·판매완료 객실)을 찾지 못한 칸입니다.</p>` : ""}</section>`;
    })() : "";
    const mix = `<section class="card sl-card"><h2>플랫폼 비중 <small>객실 매출 ${W(S.rooms)}원 · 가장 큰 곳 ${esc(S.rows[0] ? S.rows[0].k : "-")} ${S.rows[0] ? pct(S.rows[0].share) : ""}</small></h2>
      ${bar(rowsAll, S.rooms, "tall", "전체 플랫폼 비중")}${legend}${bldBars ? `<div class="sl-bld">${bldBars}</div>` : ""}
      ${table}<p class="na-basis sl-basis">${esc(slBasis(D))} · 칸이 시작하는 날의 달 기준 · 플랫폼은 칸 색(시트 하단 합계와 같은 색표), 색이 없으면 코멘트 · 화면의 플랫폼 색 = 예약표 칸 색 · 막대에 마우스를 올리면 금액</p></section>`;
    return title + slStatus(ym, S) + hero + bld + noteHtml + slCloseCard(ym, S, D) + mix + misc;
  }
  // ---------- [web] 2026-12-03 정산 마감: 마감한 때의 숫자를 따로 보관(차수 0차·1차·2차 …) → 그 뒤 예약표가 바뀌면 차이를 보여 준다 ----------
  // 마감 기록은 추가만(고치지 않음). 마지막 마감 취소는 SYSTEM OWNER만. DB 규칙 0019
  // 2026-12-03: 본관 · 신관 따로 마감(예약표가 동별 시트로 관리됨). 차수도 동마다 따로 센다. 기록 번호 = 달_동_c차수
  //   예전 방식(두 동 함께, bld 없음) 기록이 있으면 두 동 모두의 차수로 읽는다(그 동 숫자만 꺼내서)
  const slCloses = (ym, b) => (st.na.closes || []).filter(x => x.ym === ym && (x.bld ? x.bld === b : ((x.snap && x.snap.blds) || []).includes(b)))
    .map(x => x.bld ? x : Object.assign({}, x, { snap: OPS.Sales.snapB(x.snap, b), joint: true })).sort((p, q) => (p.n || 0) - (q.n || 0));
  const slEnded = ym => OPS.ymd(Date.now()).slice(0, 7) > ym;
  const sgn = n => (n > 0 ? "+" : n < 0 ? "−" : "") + OPS.Sales.won(n);
  // 한 동의 마감 상태: none(마감 안 함) · chg(마감 뒤 바뀜) · ok(마감 완료)
  function slB(ym, S, b) {
    const SL = OPS.Sales, C = slCloses(ym, b), last = C[C.length - 1], cur = SL.snapOf(S, b), df = last ? SL.diff(last.snap, cur) : null;
    return { b, C, last, cur, df, n: C.length, k: !last ? "none" : df && !df.same ? "chg" : "ok" };
  }
  function slStatus(ym, S) {
    const SL = OPS.Sales, m = +ym.slice(5, 7), X = S.blds.map(b => slB(ym, S, b)), two = X.length > 1, nm = x => two ? SL.BN[x.b] + " " : "";
    if (!X.some(x => x.last) && !slEnded(ym)) return `<p class="sl-state" role="status"><b><i aria-hidden="true">○</i>진행 중인 달</b><span>달이 끝난 뒤 마감할 수 있습니다.</span></p>`;
    const part = x => x.k === "none" ? `${nm(x)}아직 마감 안 함` : x.k === "chg" ? `${nm(x)}${x.last.n}차 마감 뒤 숫자가 바뀜(총 매출 ${x.df.d ? sgn(x.df.d) + "원" : "같음"}${x.df.rows.length ? ` · 바뀐 항목 ${x.df.rows.length}개` : ""})` : `${nm(x)}${x.last.n}차 마감 완료`;
    const allOk = X.every(x => x.k === "ok"), anyChg = X.some(x => x.k === "chg");
    if (allOk) return `<p class="sl-state ok" role="status"><b><i aria-hidden="true">■</i>${X.map(part).join(" · ")}</b><span>${X.map(x => `${nm(x)}${esc(hm(x.last.at))} · ${esc(x.last.by || "")}`).join(" / ")} · 마감 뒤 바뀐 것 없음</span></p>`;
    if (!two) { const x = X[0], chg = x.k === "chg";
      return `<p class="sl-state warn" role="status"><b><i aria-hidden="true">▲</i>${chg ? `${x.last.n}차 마감 뒤 숫자가 바뀜` : "아직 마감 안 함"}</b><span>${chg ? `총 매출 ${x.df.d ? sgn(x.df.d) + "원" : "같음"}${x.df.rows.length ? ` · 바뀐 항목 ${x.df.rows.length}개` : ""} — 아래 "정산 마감"에서 차이를 확인하고 다음 차수로 마감합니다.` : `${m}월 숫자를 확정하려면 아래 "정산 마감"에서 마감합니다.`}</span></p>`; }
    return `<p class="sl-state warn" role="status"><b><i aria-hidden="true">▲</i>${anyChg ? "마감 뒤 숫자가 바뀐 동이 있음" : "마감 안 한 동이 있음"}</b><span>${X.map(part).join(" · ")} — 아래 "정산 마감"에서 동별로 ${anyChg ? "차이를 확인하고 다음 차수로 마감합니다" : "마감합니다"}.</span></p>`;
  }
  // 보고서 복사에 넣는 한 줄(2026-12-03): 이 숫자가 몇 차 마감 기준인지 동별로. 보고서 숫자는 "지금 올린 예약표" 값이므로, 마감 뒤 바뀐 동은 그렇다고 밝힌다
  function slCloseLine(ym, S) {
    const SL = OPS.Sales, X = S.blds.map(b => slB(ym, S, b));
    if (!X.some(x => x.last) && !slEnded(ym)) return "정산 마감: 진행 중인 달(마감 전)";
    const part = x => `${SL.BN[x.b]} ${x.k === "none" ? "마감 전" : x.k === "chg" ? `${x.last.n}차 마감 뒤 바뀜(총 매출 ${x.df.d ? sgn(x.df.d) + "원" : "같음"} · 다음 차수 마감 전)` : `${x.last.n}차 마감 기준(${hm(x.last.at)} 마감)`}`;
    return `정산 마감: ${X.map(part).join(" · ")}${X.every(x => x.k === "ok") ? "" : " — 아래 숫자는 지금 올린 예약표 기준"}`;
  }
  function slCloseCard(ym, S, D) {
    const SL = OPS.Sales, W = SL.won, m = +ym.slice(5, 7), can = salesOk(), ended = slEnded(ym), two = S.blds.length > 1;
    const one = x => {
      const { b, C, last, cur, df, n } = x, BN = SL.BN[b], changed = x.k === "chg", ST = { none: ["▲", "아직 마감 안 함", "warn"], chg: ["▲", `${last ? last.n : 0}차 마감 뒤 숫자가 바뀜`, "warn"], ok: ["■", `${last ? last.n : 0}차 마감 완료`, "ok"] }[x.k];
      const hist = C.length ? `<div class="sl-scroll"><table class="na-t sl-ct"><thead><tr><th>차수</th><th>마감한 때</th><th>마감한 사람</th><th class="num">${BN} 총 매출(원)</th><th class="num">직전 차수 대비</th><th>메모</th></tr></thead><tbody>${C.map((c, i) => {
        const pd = i ? SL.diff(C[i - 1].snap, c.snap) : null;
        return `<tr><td><b>${c.n}차</b>${c.joint ? `<small> 두 동 함께</small>` : ""}</td><td>${esc(hm(c.at))}</td><td>${esc(c.by || "")}</td><td class="num">${W(c.snap.total)}</td><td class="num">${pd ? (pd.d ? sgn(pd.d) : "같음") : "—"}</td><td>${esc(c.note || "")}</td></tr>`; }).join("")}</tbody></table></div>` : `<p class="sub">아직 마감한 기록이 없습니다.</p>`;
      const dtab = changed ? `<p class="na-h">${BN} ${last.n}차 마감 뒤 바뀐 것 <small>기준 = ${last.n}차 마감 때 · 지금 = 마지막으로 올린 예약표</small></p>
        <div class="sl-scroll"><table class="na-t sl-ct sl-dt"><thead><tr><th>항목</th><th class="num">마감 때(원)</th><th class="num">지금(원)</th><th class="num">차이(원)</th></tr></thead><tbody>
        ${df.rows.map(r => `<tr><td>${esc(r.k)}</td><td class="num">${W(r.a)}</td><td class="num">${W(r.b)}</td><td class="num ${r.d > 0 ? "sl-up" : "sl-dn"}">${sgn(r.d)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td>${BN} 총 매출</td><td class="num">${W(last.snap.total)}</td><td class="num">${W(cur.total)}</td><td class="num">${df.d ? sgn(df.d) : "같음"}</td></tr></tfoot></table></div>
        ${df.sold ? `<p class="sub">판매완료 객실 ${df.sold > 0 ? "+" : "−"}${Math.abs(df.sold)}박</p>` : ""}` : "";
      const need = n > 0 && changed;   // 숫자가 바뀐 뒤의 다음 차수는 이유를 적는다
      const act = !can ? "" : !ended ? `<p class="sub">${m}월이 끝난 뒤 마감할 수 있습니다.</p>`
        : n > 0 && !changed ? `<p class="sub">마감 뒤 바뀐 것이 없어 다음 차수로 마감할 것이 없습니다.</p>`
        : `<div class="sl-cform">${n > 0 ? `<label class="f">${BN} 바뀐 이유(메모)<input id="slMemo_${b}" maxlength="200" placeholder="예: 1015호 11/29 금액 정정, 취소 수수료 추가"${need ? " required" : ""}></label>` : `<label class="f">${BN} 메모(선택)<input id="slMemo_${b}" maxlength="200" placeholder="예: 12/1 예약표 기준"></label>`}
          <button type="button" class="btn main" data-na="close" data-b="${b}" ${st.na.clBusy ? "disabled" : ""}>${st.na.clBusy === b ? "마감 중…" : `${m}월 ${BN} ${n}차 마감하기`}</button></div>`;
      const undo = last && adminOk() ? `<button type="button" class="lnk" data-na="unclose" data-b="${b}">${BN} 마지막 마감(${last.n}차) 취소</button>` : "";
      return `<div class="sl-cb" data-b="${b}"><h3>${BN} <span class="sl-cst ${ST[2]}"><i aria-hidden="true">${ST[0]}</i>${ST[1]}</span></h3>${hist}${dtab}${act}${undo}</div>`;
    };
    const log = ((D && D.log) || []).slice(0, 10);
    const logHtml = log.length ? `<details class="sl-log"><summary>예약표를 올려 ${m}월 숫자가 바뀐 이력 ${log.length}건</summary><ul>${log.map(l => `<li>${esc(hm(l.at))} · ${esc(l.who || "")} · ${esc(l.file || "")}<br><small>${Object.entries(l.ch || {}).map(([b, v]) => `${SL.BN[b] || b} ${v[0] == null ? "처음 올림" : W(v[0]) + "원 →"} ${W(v[1])}원${v[0] == null ? "" : ` (${sgn(v[1] - v[0])})`}`).join(" · ")}</small></li>`).join("")}</ul></details>` : "";
    const help = can && ended ? `<p class="sub">마감하면 그 동의 지금 숫자(플랫폼별 금액 · 기타 결제 · 판매완료)를 차수로 따로 보관합니다. ${two ? "본관과 신관은 따로 마감하고 차수도 따로 셉니다. " : ""}마감 뒤에도 예약표는 다시 올릴 수 있고, 바뀐 숫자는 여기서 차이로 보입니다.</p>` : "";
    return `<section class="card sl-card sl-close"><h2>정산 마감 <small>${two ? "본관 · 신관 따로 · " : ""}마감한 때의 숫자를 차수별로 보관합니다</small></h2><div class="sl-cbs${two ? " two" : ""}">${S.blds.map(b => one(slB(ym, S, b))).join("")}</div>${help}${logHtml}</section>`;
  }
  async function slClose(b) {
    const SL = OPS.Sales, ym = naYm(), D = slDoc(ym), S = D ? SL.month(D, ym, OPS.ymd(Date.now())) : null;
    if (!S || !S.byB[b] || !salesOk() || st.na.clBusy) return;
    const x = slB(ym, S, b), BN = SL.BN[b], inp = $("slMemo_" + b), memo = ((inp || {}).value || "").trim();
    if (!slEnded(ym)) { toast("달이 끝난 뒤 마감할 수 있습니다", "hot"); return; }
    if (x.last) { if (x.df.same) { toast(`${BN}: 마감 뒤 바뀐 것이 없습니다`, ""); return; } if (!memo) { toast(`${BN} 바뀐 이유(메모)를 적어 주세요`, "hot"); if (inp) inp.focus(); return; } }
    st.na.clBusy = b; render();
    try {
      const who = nlWho(), now = Date.now();
      const ok = await Store.addOnce(SL.CLOSE, SL.closeId(ym, x.n, b), { ym, bld: b, n: x.n, at: now, by: who.name, uid: who.uid, note: memo.slice(0, 200), snap: x.cur });
      st.na.msg = ok ? `${+ym.slice(5, 7)}월 ${BN} ${x.n}차 마감을 저장했습니다 — ${BN} 총 매출 ${SL.won(x.cur.total)}원.` : "다른 사람이 방금 같은 차수로 마감했습니다. 화면을 확인해 주세요."; st.na.err = !ok;
      toast(ok ? `${BN} ${x.n}차 마감을 저장했습니다` : "이미 마감된 차수입니다", ok ? "ok" : "hot");
    } catch (e) { st.na.msg = "마감하지 못했습니다: " + eWhy(e); st.na.err = true; toast(st.na.msg, "hot"); }
    st.na.clBusy = false; render();
  }
  async function slUnclose(b) {
    const SL = OPS.Sales, ym = naYm(), C = slCloses(ym, b), last = C[C.length - 1], BN = SL.BN[b] || "";
    if (!last || !adminOk()) return;
    if (!confirm(`${+ym.slice(5, 7)}월 ${BN} ${last.n}차 마감을 취소할까요? 보관한 ${last.n}차 숫자가 지워집니다.${last.joint ? "\n\n이 기록은 본관·신관을 함께 마감한 예전 방식 기록이라, 두 동의 " + last.n + "차가 함께 지워집니다." : ""}`)) return;
    try { await Store.remove(SL.CLOSE, last.id); st.na.msg = `${BN} ${last.n}차 마감을 취소했습니다.`; st.na.err = false; toast("마감을 취소했습니다", "ok"); }
    catch (e) { st.na.msg = "취소하지 못했습니다: " + eWhy(e); st.na.err = true; toast(st.na.msg, "hot"); }
    render();
  }
  async function slFromFile(f) {
    await OPS.Rooms.need("xlsx");
    let bytes = new Uint8Array(await f.arrayBuffer());
    if (OPS.isEncryptedOfficeFile && OPS.isEncryptedOfficeFile(bytes)) {
      await OPS.Rooms.need("forge");
      const pw = await askPassword(f.name);
      if (!pw) throw new Error(f.name + ": 암호가 걸린 파일입니다. 암호를 입력해 주십시오.");
      try { bytes = OPS.decryptOfficeFile(bytes, pw); } catch (e) { throw new Error(f.name + ": " + (/WRONG_PASSWORD/.test(e.message) ? "암호가 맞지 않습니다." : e.message)); }
    }
    const X = window.XLSX;
    const names = X.read(bytes, { type: "array", bookSheets: true }).SheetNames.filter(n => /^\d{4}\((본관|신관)\)$/.test(String(n).trim()));
    if (!names.length) throw new Error(f.name + ": 예약표(2026(본관)·2026(신관) 시트)가 아닙니다.");
    // [web] 2026-12-04 숨긴 행을 매출에서 빼기 전에: 필터가 켜진 채 저장한 시트인지 파일 원문에서 확인(못 읽으면 빼지 않는다)
    let noHid = {};
    try { await OPS.Rooms.need("jszip"); const hs = await OPS.Rooms.hiddenSheets(bytes); if (!hs) throw new Error("no"); ["main", "annex"].forEach(b => { if (Object.keys(hs).some(n => n.endsWith("(" + OPS.Rooms.BNAME[b] + ")") && hs[n].filter)) noHid[b] = "filter"; }); }
    catch (e) { noHid = { main: "unread", annex: "unread" }; }
    return OPS.Sales.fromWorkbook(X.read(bytes, { type: "array", sheets: names, cellNF: true, cellStyles: true }), X, { noHid });
  }
  // 달마다 동(본관·신관)별로 덮어쓴다. 올린 파일에 없는 동은 그대로 둔다. 시트 기간 안인데 금액이 없어진 달은 비운다.
  async function slSave(r, file) {
    const now = Date.now(), who = (OPS.Auth && (OPS.Auth.name || OPS.Auth.label)) || actor().name || "관리자";
    const have = new Map((await Store.all(OPS.Sales.COL)).map(x => [x.id, x]));
    const months = new Set(Object.keys(r.months));
    have.forEach((doc, ym) => r.blds.forEach(b => { const I = r.info[b]; if (doc[b] && I && I.from && ym >= I.from.slice(0, 7) && ym <= I.to.slice(0, 7)) months.add(ym); }));
    let n = 0; const chg = [], hid = [];   // [web] 2026-12-04 이미 있던 달의 총액이 바뀌면 올린 사람에게 바로 알린다(전 → 후) · 숨긴 행이라서 뺀 금액도 달마다 알린다
    for (const ym of [...months].sort()) {
      const patch = { ym };
      r.blds.forEach(b => {
        const B = (r.months[ym] || {})[b];
        if (!B && !((have.get(ym) || {})[b])) return;
        patch[b] = Object.assign(B || { rooms: {}, misc: { total: 0, n: 0, cats: {} }, miscPlat: {}, flags: {} }, { info: r.info[b], file, at: now, by: who });
      });
      if (Object.keys(patch).length > 1) {
        // [web] 2026-12-03 올리기 이력: 그 달 총액이 바뀐(또는 처음 올린) 동이 있을 때만 한 줄. 전: 이전 값이 남지 않아 지난달 숫자가 바뀌어도 알 수 없었다
        const old = have.get(ym) || {}, T = OPS.Sales.tot1, ch = {};
        r.blds.forEach(b => { if (!patch[b]) return; const a0 = old[b] ? T(old[b]) : null, b0 = T(patch[b]); if (a0 === null || Math.abs(b0 - a0) >= 1) ch[b] = [a0, Math.round(b0 * 100) / 100]; });
        if (Object.keys(ch).length) patch.log = [{ at: now, who, file, ch }];
        await Store.merge(OPS.Sales.COL, ym, patch); n++;
        Object.entries(ch).forEach(([b, v]) => { if (v[0] !== null) chg.push({ ym, b, a: v[0], z: v[1] }); });
        r.blds.forEach(b => { const H = patch[b] && patch[b].hid; if (H && Math.abs(H.amt) >= 1) hid.push({ ym, b, amt: H.amt, rooms: H.rooms || [] }); });
      }
    }
    return { n, chg, hid };
  }
  // 올리기 결과 한 줄: "숨긴 행 금액 제외 2건: 26년 11월 본관 120,000원(1216·1219호)". 많으면 앞 6개만
  const slHidText = hid => !hid || !hid.length ? "" : ` · 숨긴 행 금액 제외 ${hid.length}건: ${hid.slice(0, 6).map(h => `${+h.ym.slice(2, 4)}년 ${+h.ym.slice(5, 7)}월 ${OPS.Sales.BN[h.b] || h.b} ${OPS.Sales.won(h.amt)}원(${h.rooms.join("·")}호)`).join(", ")}${hid.length > 6 ? " 외" : ""}`;
  // 올리기 결과 한 줄: "매출이 바뀐 달 — 4월 본관 1,000 → 900원(−100)". 많으면 앞 6개만
  const slChgText = chg => !chg || !chg.length ? "" : ` · 매출이 바뀐 달 ${chg.length}건: ${chg.slice(0, 6).map(c => `${+c.ym.slice(2, 4)}년 ${+c.ym.slice(5, 7)}월 ${OPS.Sales.BN[c.b] || c.b} ${OPS.Sales.won(c.a)} → ${OPS.Sales.won(c.z)}원(${sgn(c.z - c.a)})`).join(", ")}${chg.length > 6 ? " 외" : ""} — 마감한 달은 마감 때 숫자가 차수로 보관되어 있고, 월정산 화면에서 차이를 볼 수 있습니다`;
  async function slRead(files) {
    if (!OPS.Sales || st.na.slBusy) return;
    if (!salesOk()) { st.na.msg = "월 매출은 관리자만 올릴 수 있습니다."; st.na.err = true; render(); return; }
    st.na.slBusy = true; st.na.msg = "예약표 읽는 중… 큰 파일은 수십 초 걸릴 수 있습니다."; st.na.err = false; render();
    const out = [];
    let err = false;
    for (const f of files) {
      try {
        await new Promise(res => setTimeout(res, 30));
        const r = await slFromFile(f);
        if (!r.blds.length) throw new Error(f.name + ": 날짜 줄·호수 열을 찾지 못했습니다.");
        const sv = await slSave(r, f.name), n = sv.n;
        const ym = naYm(), M = r.months[ym];
        out.push(`${f.name}: ${r.blds.map(b => OPS.Sales.BN[b]).join("·")} ${n}개월 매출 반영${M ? "" : ` (${+ym.slice(5, 7)}월 금액 없음)`}${slHidText(sv.hid)}${slChgText(sv.chg)}`);
      } catch (e) { out.push(e.message || String(e)); err = true; }
    }
    st.na.slBusy = false; st.na.msg = out.join(" / ") + " · 객실 현황은 바꾸지 않았습니다."; st.na.err = err; render();
  }


  // [web] 2026-12-07 영어 1차: 글 속 사람 이름(keep)은 번역하지 않게 data-noi18n으로 감싼다(이름 속 "시설" 같은 낱말이 바뀌어 이름이 망가지던 것)
  function setTxt(el, text, keep) {
    if (!keep || !String(text).includes(keep)) { el.textContent = text; return; }
    el.textContent = ""; String(text).split(keep).forEach((part, i) => { if (i) { const k = document.createElement("span"); k.setAttribute("data-noi18n", ""); k.textContent = keep; el.appendChild(k); } if (part) el.appendChild(document.createTextNode(part)); });
  }
  function toast(text, tone, keep) {
    let t = $("opsToast"); if (!t) { t = document.createElement("div"); t.id = "opsToast"; t.className = "opstoast"; t.setAttribute("role", "status"); }
    // 2026-12-07 ERR-050: 방금 저장이 실패했으면(saveFail) 이 알림은 사라지지 않고 [다시 보내기] · [닫기]를 단다.
    //   떠 있는 동안에는 사람이 새로 누른 것이 아니면 다른 알림이 덮지 않는다(자동 기록 · 실시간 반영 알림에 묻히지 않게). 그 알림은 아래 한 줄(.tn)로 같이 보인다
    const sf = saveFail && Date.now() - saveFail.at < 2500 && (tone === "hot" || isErrText(text)) ? saveFail : null;
    if (!sf && stick && uClick.at <= stick.at) {   // 그사이 온 알림(새 업무 · 불출 등)은 잃지 않게 실패 알림 안에 한 줄로 같이 보인다
      let n = t.querySelector(".tn"); if (!n) { n = document.createElement("span"); n.className = "tn"; t.appendChild(n); }
      setTxt(n, text, keep); lastToast = { at: Date.now(), tone: tone || "" }; clearTimeout(noteT); noteT = setTimeout(() => { if (n.parentNode) n.remove(); }, 8000);
      return;
    }
    const host = $("dlg") && $("dlg").open ? $("dlg") : document.body; if (t.parentNode !== host) host.appendChild(t);   // 열린 창(최상위 층) 위에서도 보이게
    if (tone === "ok") okLast = { text, at: Date.now() };
    lastToast = { at: Date.now(), tone: tone || "" };
    clearTimeout(toastT);
    if (sf) {
      saveFail = null; stick = { at: Date.now(), c: sf.click || null };
      t.textContent = ""; t.className = "opstoast on hot stick"; t.setAttribute("role", "alert");
      const s = document.createElement("span"); s.className = "tt"; setTxt(s, text, keep); t.appendChild(s);
      const mk = (id, label, fn) => { const b = document.createElement("button"); b.type = "button"; b.id = id; b.textContent = label; b.addEventListener("click", e => { e.stopPropagation(); fn(); }); t.appendChild(b); };
      if (sf.retry && stick.c && (stick.c.el || stick.c.sel)) mk("toastRetry", "다시 보내기", toastRetry);
      mk("toastClose", "닫기", toastOff);
      return;
    }
    stick = null; t.setAttribute("role", "status");
    setTxt(t, text, keep); t.className = "opstoast on" + (tone ? " " + tone : ""); toastT = setTimeout(() => { t.className = "opstoast"; }, tone === "hot" ? 6000 : tone === "ok" ? 5000 : 3500);
  }
  function toastOff() { stick = null; const t = $("opsToast"); if (t) { t.className = "opstoast"; t.textContent = ""; } }
  // [다시 보내기] = 방금 누른 그 단추를 한 번 더 누르는 것과 같다(같은 확인 · 같은 동시 누름 방어를 그대로 거친다. 새 저장 길을 만들지 않는다).
  //   화면이 바뀌어 그 단추가 없으면 누르지 않고 알린다 — 먼저 보낸 것이 이미 들어갔을 수 있다
  function toastRetry() {
    const c = stick && stick.c; toastOff(); if (!c) return;
    let el = c.el && c.el.isConnected && !c.el.disabled ? c.el : null;
    if (!el && c.sel) { try { el = Array.from(document.querySelectorAll(c.sel)).find(x => !x.disabled && btnLabel(x) === c.label) || null; } catch (e) {} }
    if (el) el.click(); else toast("화면이 바뀌었습니다. 이미 저장됐을 수 있으니 화면을 확인하고, 안 됐으면 그 단추를 다시 눌러 주세요.", "hot");
  }
  addEventListener("online", () => { const s = stick && $("opsToast") && $("opsToast").querySelector(".tt"); if (s && $("toastRetry")) s.textContent = "인터넷이 다시 연결됐습니다. [다시 보내기]를 눌러 주세요."; });
  document.addEventListener("pointerdown", e => { const b = e.target.closest("#view button"), row = b && b.closest(".srow, .task[data-open]"); st.clickKey = row ? rowKey(row) : ""; setTimeout(() => { st.clickKey = ""; }, 1500); }, true);
  // ---------- [web] 2026-12-06 3단계 ② 키핑 일반 직원(룸메이드) 단순 화면 ----------
  //   설계: docs/현장직원-단순화면-설계.md 3 · 4 · 6장. 메뉴 없이 "내 방 목록 + 큰 단추 1개 + 문제 알리기 · 도움"만 그린다.
  //   순서 · 할 일 판단은 OPS.Svc(hkSort · hkTodo · hkNeedsAck · foNeeds)를 그대로 쓰고, 저장도 기존 단추 동작(data-svc → svcAct · 6초 되돌리기)을 그대로 부른다. 여기는 그리기만 따로 둔다.
  //   보안 경계가 아니다(화면만 단순하게). 서버 규칙은 전체 화면과 같다.
  // 누가 단순 화면을 쓰나 — 이 함수 한 곳에서만 정한다: 키핑 일반 직원(개인 계정 · 책임 매니저 · 부서장 · OWNER 아님).
  //   불출(가져다주기)을 맡는 직함(하우스맨)은 단순 화면에 불출이 없으므로 전체 화면 그대로 둔다.
  //   로그인 없는 시험판: opsFrameUi:fieldSimpleTest=1 + 키핑 화면. staffTestLead · staffTestHead가 있으면 전체 화면
  function fieldSimple() {
    if (st.role !== "HK" && st.role !== "FM") return false;   // 2026-12-06 3단계 ③: 시설 일반 직원도 단순 화면(아래 "시설 단순 화면")
    const A = OPS.Auth;
    if (A) return A.kind === "personal" && A.role === "staff" && A.dept === st.role && !A.owner && !A.head && !A.lead && !A.admin && !(st.role === "HK" && FS_FULL_TITLES.includes(String(A.title || "").trim()));
    return mem.get("fieldSimpleTest", "") === "1" && mem.get("staffTestLead", "") !== "1" && mem.get("staffTestHead", "") !== "1";
  }
  // 내 담당 방만(본관 · 신관 모두).
  //   2026-12-07 배정이 없는 날(대표 답 2026-12-06 밤 · Ops 전달 — 12-04 결정 "배정 대기만, 전체 단추 없음"을 바꿈):
  //   "배정 대기" 안내 + [전체 방 보기]. 누르면 근무 동(근무 시작 전이면 두 동)의 오늘 방을 모두 보여 준다.
  //   내 담당 방이 1개라도 생기면 저절로 내 방만으로 돌아간다(전체 보기는 배정이 없을 때만). 이번 접속 · 오늘만 기억한다
  const fsAllOn = () => tabMem.get("fsAll") === OPS.ymd(Date.now());
  const fsAllMOn = () => tabMem.get("fsAllM") === OPS.ymd(Date.now());   // 2026-12-17 내 방이 있을 때 [전체 방 보기](따로 기억 — 배정 전 전체 보기가 배정 뒤까지 남지 않게)
  const fsScope = () => {
    if (bNeedPick()) return { L: [], all: false, any: false, pick: true };   // 2026-12-07 근무 동을 고르기 전에는 방을 보이지 않는다
    const wb = multiB() ? workB() : "", inWb = x => !wb || x.r.b === wb;
    const all0 = svcRows(), all = all0.filter(inWb), me = myName(), mine0 = me ? all0.filter(x => isMine(x.id, me)) : [], mine = mine0.filter(inWb);
    const away = mine0.length - mine.length;   // 다른 동에 배정된 내 방(잘못 배정 · 동을 잘못 고름) — 줄은 보이지 않고 건수만 알린다
    // 2026-12-17 전체 점검: 내 방이 있어도 [전체 방 보기]로 담당 없는 방을 맡을 수 있게(결정 181 · 200 [이 방 내가 할게요]) — 전에는 내 방이 하나라도 있으면 그 길이 없었다
    if (mine.length && fsAllMOn()) return { L: all, all: true, any: true, wb, away, mineN: mine.length };
    if (mine.length) return { L: mine, all: false, any: true, wb, away };
    if (!fsAllOn()) return { L: [], all: false, any: all.length > 0, wb, away };
    return { L: all, all: true, any: all.length > 0, wb, away };
  };
  const fsRows = () => fsScope().L;
  // ---------- [web] 2026-12-07 배정 변경 표시(룸메이드) — 업무 단톡 분석: 청소표 "바뀐 방 주황색 표시" 요청 ----------
  //   마지막으로 확인한 뒤 내 방 목록에 들어온 방 = "새로 배정됨 HH:MM", 빠진 방 = "다른 담당으로 바뀜" 한 줄. 방을 누르거나 OK를 누르면 사라진다.
  //   기준 = 이 기기에 적어 둔 "확인한 내 방"(오늘 · 사람별). 오늘 처음 목록을 볼 때 있던 방은 표시 없이 기준이 된다(첫 배정). 서버 저장 · DB 변경 없음.
  //   한계: 다른 기기에서 처음 열면 그 전 변경은 표시되지 않는다. 화면을 보고 있지 않으면 진동 · 알림도 없다(잠금 화면 알림은 웹 푸시 몫).
  const asgSeenMe = () => { const A = OPS.Auth; return A && A.kind === "personal" ? "u:" + A.uid : "n:" + normName(myName()); };
  function asgSeenGet() { try { const o = JSON.parse(mem.get("asgSeen", "") || "null"); return o && o.d === OPS.ymd(Date.now()) && o.me === asgSeenMe() && Array.isArray(o.ids) ? o : null; } catch (e) { return null; } }
  const asgSeenSet = ids => mem.set("asgSeen", JSON.stringify({ d: OPS.ymd(Date.now()), me: asgSeenMe(), ids: [...new Set(ids)] }));
  function asgDiff() {
    const me = myName(), none = { fresh: [], gone: [] };
    if (!me || st.rdate !== OPS.ymd(Date.now()) || st.svcGot !== st.rdate || !st.daysGot) return none;   // 자료가 다 오기 전에는 기준을 만들지 않는다(빈 목록이 기준이 되면 모든 방이 "새로 배정됨"이 된다)
    const rows = svcRows(), mine = rows.filter(x => isMine(x.id, me)), seen = asgSeenGet();
    if (!seen) { asgSeenSet(mine.map(x => x.id)); return none; }
    const S = new Set(seen.ids), M = new Set(mine.map(x => x.id)), by = new Map(rows.map(x => [x.id, x]));
    const gone = seen.ids.filter(id => !M.has(id) && by.has(id)).map(id => by.get(id));   // 오늘 목록에서 아예 사라진 방(예약표가 바뀜)은 배정 변경이 아니라서 알리지 않는다(기준에는 그대로 둔다 — 다시 나타나도 "새로 배정됨"이 아니다)
    return { fresh: mine.filter(x => !S.has(x.id)), gone };
  }
  let asgTold = "", fsFresh = new Set();
  const asgNos = L => L.length > 6 ? `${L.length}실` : L.map(x => x.r.no).join(" · ");
  const asgParts = D => [["새로 배정됨", D.fresh], ["다른 담당으로 바뀜", D.gone.filter(x => asgOf(x.id))], ["담당 없음으로 바뀜", D.gone.filter(x => !asgOf(x.id))]].filter(v => v[1].length);
  function asgTell(D) {   // 새로 생긴 변경만 한 번 알린다(진동 + 알림 글). 같은 내용으로 다시 그릴 때는 조용히
    const K = D.fresh.map(x => "+" + x.id).concat(D.gone.map(x => "-" + x.id)), old = new Set(asgTold.split(",")), grew = K.some(k => !old.has(k));
    asgTold = K.join(",");
    if (grew) { buzz(); toast("배정이 바뀌었습니다 · " + asgParts(D).map(v => `${v[0]} ${asgNos(v[1])}`).join(" · "), "hot"); }
  }
  function asgCardHtml(D) {
    if (!D.fresh.length && !D.gone.length) return "";
    return `<div class="fsasgc" role="alert" id="fsAsgChg"><span>🔁 ${asgParts(D).map(v => `<span class="fsc1"><span>${v[0]}</span> <b ${v[1].length > 6 ? "" : "data-noi18n"}>${esc(asgNos(v[1]))}</b></span>`).join(" ")}</span><button type="button" class="fsok" data-fsasgok="1">OK</button></div>`;
  }
  function asgSeenOk() { const me = myName(); asgSeenSet(svcRows().filter(x => isMine(x.id, me)).map(x => x.id)); }
  document.addEventListener("click", e => {
    if (!e.target.closest) return;
    if (e.target.closest("[data-fsasgok]")) { asgSeenOk(); render(); toast("✓ 확인했습니다", "ok"); return; }
    const r = e.target.closest(".fsrow.asgnew[data-fsrow]"); if (!r) return;   // 새로 배정된 방을 누르면 그 방의 표시가 사라진다
    const s = asgSeenGet(); if (s) asgSeenSet(s.ids.concat([r.dataset.fsrow]));
    if (!e.target.closest("button")) render();   // 단추를 눌렀으면 그 단추 동작이 다시 그린다
  });
  const fsNowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  // 들어가지 마세요(설계 4-3): 판매 중지 · 프론트 답 기다림 · 레이트 시각 전. 단순 화면은 확인 창 대신 단추를 막는다
  function fsBlock(x) {
    const s = x.s || {};
    if (oooOf(x.id)) return { k: "fix", t: "수리 중" };
    if (x.type !== "out" || s.co || s.done) return null;
    if (OPS.Svc.foNeeds(x)) return { k: "no", t: "프론트 답 기다림", sent: true };
    if (s.late && OPS.Svc.windowStart(s.late.time) > fsNowMin()) return { k: "no", t: "들어가지 마세요", at: s.late.time };
    return null;
  }
  function fsParts(L) {
    const S = OPS.Svc, live = L.filter(x => !(x.type === "out" && x.s.ext)), byNo = (a, b) => +a.r.no - +b.r.no;   // 연장 = 오늘 청소 없음 → 목록에서 뺀다
    return {
      todo: S.hkSort(live.filter(S.hkTodo)),   // 우선 · 얼리 → VIP → 당일 입실 → 퇴실 청소 → 재실 청소(전체 화면과 같은 순서)
      wait: live.filter(x => x.type === "out" && !x.s.co && !x.s.done).sort((a, b) => (a.s.prio ? 0 : 1) - (b.s.prio ? 0 : 1) || (a.sameDayIn ? 0 : 1) - (b.sameDayIn ? 0 : 1) || byNo(a, b)),
      done: live.filter(x => x.s.done).sort((a, b) => b.s.done.at - a.s.done.at),
      off: live.filter(x => x.type === "stay" && !x.s.done && !S.hkTodo(x)).sort(byNo)
    };
  }
  const FS_WORK = new Set(["정비", "전체 정비"]);
  function fsRow(x, twoB, view) {   // view = [전체 방 보기](배정 대기)를 로그인 계정이 볼 때: 보기만 — [이 방 내가 할게요] 말고는 단추 없음(결정 200 = 가). 로그인 없는 1인 시험판은 지금대로
    const s = x.s || {}, r = s.reply, id = esc(x.id), blk = fsBlock(x), need = OPS.Svc.hkNeedsAck(x), fm = openFm(x.id).length;
    const kinds = r && r.type === "time" ? (r.kinds || []) : [], only = kinds.length && !kinds.some(k => FS_WORK.has(k));   // 수건만 · 쓰레기만: 청소 종류 꼬리표 대신 요청 종류
    const kind = x.type === "out" ? `<span class="fsk">🚪 ${kChip(x)}</span>`
      : r && r.type === "refuse" ? `<span class="fsk">🚫 <span class="kd x">청소 X</span></span>`
      : only ? `<span class="fsk">🧺 <b>${esc(kinds.join(" + "))}</b></span>` : `<span class="fsk">🛏 ${kChip(x)}</span>`;
    const time = x.type === "out" ? (s.prio ? `<b class="fst pri">⭐ ${esc(s.prio.time)} 입실 우선</b>` : x.sameDayIn ? `<b class="fst pri">당일 입실</b>` : "")
      : r && r.type === "time" ? `<b class="fst">${esc(r.window || "")}</b>` : !r ? `<b class="fst">시간 미정</b>` : "";
    const extra = only ? [] : kinds.filter(k => !FS_WORK.has(k));
    // 사람이 쓴 글(요청 사항 · 추가 내용 · 고정 메모)은 원문 그대로 보인다(번역하지 않음, 설계 7-1)
    const notes = [r && r.noRet ? `<span>복귀 모름</span>` : "", extra.length ? `<span>+ ${esc(extra.join(" + "))}</span>` : "", r && r.items ? `<span data-noi18n>${esc(r.items)}</span>` : "",
      s.memo && s.memo.text ? `<span data-noi18n>✎ ${esc(s.memo.text)}</span>` : "", x.fmemo ? `<span class="fspin" data-noi18n>📌 ${esc(x.fmemo)}</span>` : "",
      ownGate() && roomOwn(x.id).k === "unknown" ? `<span class="fsunk">담당 확인 안 됨 · <b data-noi18n>${esc(asgOf(x.id))}</b></span>` : ""].filter(Boolean).join("");
    const B = (act, label, cls) => `<button type="button" class="fsgo ${cls || ""}" data-svc="${act}" data-id="${id}">${label}</button>`;
    const still = `<button type="button" class="fs2" data-svc="stillin" data-id="${id}">손님 있음 → 프론트</button>`;
    const WB = () => `<button type="button" class="fsgo ok" data-work="${id}">${inspDraft(x.id) || (st.workLn || {})[x.id] ? "기록 이어 하기 ▶" : "청소 기록 ▶"}</button>`;
    const fresh = fsFresh.has(x.id), fat = fresh ? tAt(s.asg) : "";
    let btn, state = "", cls = need ? "new" : "";
    const own = ownOf(x.id);   // [web] 2026-12-09 결정 146 · 148
    if (ownTake(own) && !s.done && !(x.type === "out" && s.ext)) { cls = "other"; state = own.k === "none" ? `<b class="fsst">👤 담당 없는 방</b>` : `<b class="fsst">👤 <span data-noi18n>${esc(own.who)}</span> 담당</b>`; btn = takeBtn(x.id, "fsgo"); }
    else if (view || own.k === "away") { cls = "other"; state = `<b class="fsst">👀 <span>보기만</span></b>`; btn = ""; }
    else if (blk) { cls = blk.k === "fix" ? "fix" : "no"; state = `<b class="fsst">${blk.k === "fix" ? "🔧" : "⛔"} ${esc(blk.t)}${blk.at ? ` · <span data-noi18n>${esc(blk.at)}</span> 이후 가능` : ""}</b>`; btn = blk.k === "no" && !blk.sent ? still : ""; }
    else if (x.type === "out" && !s.co) { cls = cls || "wait"; state = `<b class="fsst">⏳ 기다림</b>`; btn = B("hkcostart", "손님 나감 ▶ 시작", "wait") + still; }
    else if (x.type === "out") btn = !s.start ? B("start", "▶ 시작") : !s.cleaned ? (workOn() ? WB() : (OPS.HkLinen ? OPS.HkLinen.dirtyBtn(x.id, !!(st.dirtyPick || {})[x.id], "fs2") : "") + B("cleaned", "✔ 끝"))   // [web] 2026-12-12 시작한 방 = 청소 작업 화면(인스펙 · 수건 · 완료)
      : inspWait(x) && !inspFinal() ? (state = `<b class="fsst">🔎 <span>인스펙 대기 — 부서장 · 하우스맨 확인</span></b>`, "")   // 결정 217
      : inspNeed(x) ? (workOn() ? `<button type="button" class="fsgo ok" data-work="${id}">인스펙 ▶</button>` : `<button type="button" class="fsgo ok" data-insp="${id}">인스펙 ▶</button>`)   // [web] 2026-12-12 결정 204: 청소 끝 뒤 = 청소 기록 창의 인스펙 단계   // [web] 2026-12-09 인스펙: 청소 끝 → 점검(항목 하나씩) → 창 맨 아래 [입실 가능]
      : fm ? `<b class="fsst">🔧 수리 중 · 부서장 확인</b>` : B("done", "✔ 입실 가능", "ok");   // 끝나지 않은 시설 업무가 있으면 입실 가능은 사유가 필요 → 부서장이 전체 화면에서
    else btn = (!workOn() ? B("done", "✔ 청소 완료", "ok") : !s.start ? B("start", "▶ 시작") : WB());   // [web] 2026-12-12 재실 방도 [▶ 시작] → 작업 화면   // [web] 2026-12-08 [더티룸](재실 방, 더티룸일 때만 누름)
    return `<div class="fsrow ${cls} ${x.type === "out" && s.start && !s.cleaned ? "ing" : ""} ${fresh ? "asgnew" : ""}" data-fsrow="${id}">
      <div class="fsi">${fresh ? `<b class="fsasg">🆕 <span>새로 배정됨</span>${fat ? ` · <span data-noi18n>${esc(fat)}</span>` : ""}</b>` : ""}<div class="fsl">${twoB ? `<i class="fsbd fsbd-${esc(x.r.b)}">${esc(bName(x.r.b))}</i>` : ""}${rhBtn(x.id, `<b class="fsn" data-noi18n>${esc(x.r.no)}</b>`)}${vipChip(x.id)}${kind}${time}</div>${state}${fm && !blk ? `<span class="fsfm">🔧 수리 중</span>` : ""}${notes ? `<div class="fsx">${notes}</div>` : ""}${inspRowTxt(x)}${(/data-svc="(cleaned|done)"/.test(btn) || (workOn() && /data-svc="start"|data-work=/.test(btn))) && lnLine(x) ? `<div class="fsln">${lnLine(x)}</div>` : ""}</div>
      <div class="fsa">${btn}${cls !== "other" ? lnAddBtn(x, "fs2") : ""}</div></div>`;
  }
  // [web] 2026-12-09 인스펙(대표 답 144 "그냥 취소가능으로"): 끝난 방에 점검 문제가 남아 있으면 칩에 "문제 n건 ›" — 누르면 「인스펙 결과」([문제 취소]). 문제가 없으면 예전 칩 그대로
  const fsMini = (x, twoB) => {
    const i = x.s.done && OPS.HkInsp ? OPS.HkInsp.ofStamp(x.s) : null, n = i ? i.bad.filter(b => !b.x).length : 0;
    const inner = `${twoB ? `<i class="fsbd fsbd-${esc(x.r.b)}">${esc(bName(x.r.b))}</i>` : ""}<b data-noi18n>${esc(x.r.no)}</b>${x.s.done ? ` ✔ <span data-noi18n>${esc(tAt(x.s.done))}</span>` : " 🚫"}`;
    return n ? `<button type="button" class="fsm ok ipm" data-inspview="${esc(x.id)}|${esc(st.rdate)}">${inner} · <span>문제 ${n}건</span> ›</button>` : `<span class="fsm ${x.s.done ? "ok" : ""}">${inner}</span>`;
  };
  function fsView() {
    if (st.role === "FM") return fmView();
    const me = myName(), SC = fsScope(), L = SC.L, P = fsParts(L), duty = myDuty(), en = mem.get("lang", "ko") === "en";
    const twoB = multiB() && new Set(L.map(x => x.r.b)).size > 1, wb = duty && multiB() ? bName(workB() || duty.b) : "";
    const AD0 = SC.pick ? { fresh: [], gone: [] } : asgDiff(), inWb = x => !SC.wb || x.r.b === SC.wb, AD = { fresh: AD0.fresh.filter(inWb), gone: AD0.gone.filter(inWb) };   // 보이는 목록과 같은 범위(근무 동)만 알린다 — 다른 동의 내 방은 아래 "다른 동에 내 담당 방이 있습니다"가 알린다
    fsFresh = new Set(AD.fresh.map(x => x.id)); asgTell(AD);
    const news = SC.all ? [] : L.filter(OPS.Svc.hkNeedsAck);
    { const ids = news.map(x => x.id), seen = st.fsNewsSeen; st.fsNewsSeen = new Set(ids); if (seen && ids.some(id => !seen.has(id)) && !st.locked) buzz("new"); }   // 2026-12-07 새 내용 카드가 새로 생기면 소리 · 진동(설계 7-4)
    const left = P.todo.concat(P.wait).filter(x => !oooOf(x.id)).length;   // 판매 중지(수리 중) 객실은 남은 방에 세지 않는다(직원이 할 수 없는 방)
    const head = `<div class="fsh"><b class="fsme" data-noi18n>${esc(me || "")}</b>${wb ? `<span class="fswb">${esc(wb)}</span>` : ""}${fsVer()}<span class="fssp"></span>
        ${Snd.can ? `<button type="button" class="fshb snd" data-fssnd="1" data-noi18n aria-pressed="${Snd.on()}" aria-label="${Snd.on() ? "알림 소리 켜짐. 누르면 끔" : "알림 소리 꺼짐. 누르면 켬"}">${Snd.on() ? "🔔" : "🔕"}</button>` : ""}
        <button type="button" class="fshb" data-fslang="1" data-noi18n aria-label="English / 한국어">${en ? "한국어" : "EN"}</button>${duty ? `<button type="button" class="fshb end" data-duty="end">⏻ 근무 끝</button>` : ""}</div>
      ${!duty && dutyMe() ? `<div class="nowl fsnow" role="status"><span class="nowl-n"><b>지금 할 일 ▶</b> <span>근무 시작을 누르세요</span></span><span class="nowl-w">다음: 부서장이 방을 주면 「내 방」에 나옵니다</span></div>` : ""}
      ${(duty && !SC.pick) || !(dutyMe() || duty) ? "" : `<div class="fsduty">${bPickBtns()}</div>${multiB() && !hkAutoB() ? bPickNote() : ""}`}${hbAsk() ? hbAskMsg() : ""}`;
    const card = news.length ? `<div class="fsnews" role="alert"><span>🔔 새 내용 <b data-noi18n>${esc(news.map(x => x.r.no).join(" · "))}</b></span><button type="button" class="fsok" data-fsack="1">OK</button></div>` : "";
    const sum = `<div class="fssum${!duty && dutyMe() ? " dim" : ""}"><span>남은 방</span> <b>${left}</b><span class="dot">·</span><span>끝난 방</span> <b>${P.done.length}</b></div>`;
    const allBar = SC.all && L.length ? `<div class="fsallbar"><span><b>${SC.mineN ? "전체 방" : "배정 대기"}</b> · ${SC.wb ? esc(bName(SC.wb)) + " " : ""}전체 방입니다${OPS.Auth ? ` · <span>보기만</span>` : ""}</span><button type="button" data-fsall="0">← <span>뒤로</span></button></div>` : "";
    const awayNote = SC.away ? `<p class="fsaway" role="status">⚠ <span>다른 동에 내 담당 방이 있습니다</span> <b>${SC.away}</b> · <span>부서장에게 확인해 주세요</span></p>` : "";
    const body = SC.pick ? `<div class="fswait"><i>🏢</i><b>근무 동을 골라 주세요</b><span>고른 동의 방만 보입니다</span></div>`
      : !L.length ? `${awayNote}<div class="fswait"><i>⏳</i><b>배정 대기</b><span>부서장 배정 전입니다</span>${SC.any && !SC.all ? `<button type="button" class="fswall" data-fsall="1">전체 방 보기</button>` : ""}</div>`
      : `${awayNote}${allBar}${P.todo.map(x => fsRow(x, twoB, SC.all && !!OPS.Auth)).join("")}${P.wait.map(x => fsRow(x, twoB, SC.all && !!OPS.Auth)).join("")}
        ${!left && P.done.length ? `<p class="fsall">✔ 모두 끝났습니다</p>` : ""}
        ${!SC.all && P.wait.length + P.todo.length + P.done.length && svcRows().some(x => x.r.b === (SC.wb || x.r.b) && !isMine(x.id, me)) ? `<p class="fsall"><button type="button" class="fswall" data-fsall="2">전체 방 보기</button> <span class="sub">담당 없는 방 맡기</span></p>` : ""}
        ${P.off.length + P.done.length ? `<details class="fsfold" data-fold="hk"${foldOpen("hk", false) ? " open" : ""}><summary><span>청소 X</span> <b>${P.off.length}</b><span class="dot">·</span><span>끝난 방</span> <b>${P.done.length}</b></summary><div class="fsms">${P.off.concat(P.done).map(x => fsMini(x, twoB)).join("")}</div></details>` : ""}`;
    return `<div class="fs" id="fsView">${head}${phBar()}${asgCardHtml(AD)}${card}${sum}<div class="fslist">${body}</div>
      ${mineHtml({}, "최근 내 기록")}
      ${OPS.Auth ? `<p class="fsout"><button type="button" class="lnk" data-fslogout="1">로그아웃</button></p>` : ""}${fsVerBtn(en)}
      ${lgMineFs()}<div class="fsbar"><button type="button" class="fsrep" data-fsopen="rep">⚠ 문제 알리기</button>${OPS.LinenLedger && lgCan().write ? `<button type="button" class="fshelp" data-lgnew="1">🗑 폐기 적기</button>` : ""}<button type="button" class="fshelp" data-fsopen="help">🙋 도움</button></div></div>`;
  }
  // ---------- [web] 2026-12-07 고장 신고 사진 1장(대표 결정 ② · DB 규칙 0038) ----------
  //   [문제 알리기]로 시설 수리 업무를 만들 때 사진 1장을 붙일 수 있다(선택 — 안 붙이면 지금처럼 바로 보냄). 분실물 · 도움에는 붙지 않는다.
  //   파일: 비공개 저장 칸 fault-photos 의 "<지점>/<업무 id>.jpg"(업무마다 1장). 화면에서 긴 변 1280px JPEG로 줄여 올린다(서버도 JPEG · 1MB만 받음).
  //   업무 쪽 표시는 이력 한 줄("사진 첨부") — 업무 문서에 새 칸을 만들지 않는다.
  //   읽기 = 올린 사람 · 시설 · 부서장 · 책임 매니저 · SYSTEM OWNER, 올린 지 1년(365일) 안(서버 규칙 0038 + 0044가 막는다. 여기 phCan은 단추를 보일지만 정한다)
  //   (2026-12-08 대표 결정 84 = 다 "모든사진 1년": 처음 90일에서 바꿈. 기간은 아래 PH_DAYS 한 곳 + 서버 규칙 0044)
  //   1년 뒤: 서버가 읽기를 끊고, 파일은 그 뒤 누군가 로그인할 때 지운다(phPurge — 기기마다 하루 1번, 실패해도 화면을 막지 않음).
  //   한계: 아무도 로그인하지 않으면 파일은 남지만 읽을 수 없다. 0028 때 서버 예약 작업이 생기면 삭제를 거기로 옮기는 것이 후보(docs/현장직원-단순화면-설계.md 6-1).
  //   공유 DB에 연결되지 않은 화면(시험판)은 이 탭의 메모리에만 둔다(새로 고치면 사라짐).
  const PH_BUCKET = "fault-photos", PH_DAYS = 365, PH_PX = 1280, PH_BYTES = 1000000;
  const PH_NOTE = "손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요. 사진은 1년 뒤 자동으로 지워집니다.";
  const phBranch = () => String((window.OPS_CONFIG && window.OPS_CONFIG.branch) || "SEOCHO");
  const phPath = id => phBranch() + "/" + id + ".jpg";
  const phStore = () => (OPS.SB && OPS.SB.storage ? OPS.SB.storage.from(PH_BUCKET) : null);
  const phLocal = window.__phLocal = {};
  // [web] 2026-12-09 업무 사진(대표 결정 106 = 가 · DB 규칙 0049): 완료할 때 · 분실물을 등록할 때 사진 1장(선택 — 안 찍어도 완료 · 등록된다).
  //   파일: 비공개 저장 칸 work-photos 의 "<지점>/t/<업무 id>-<1~3>.jpg"(완료 1번에 1장 · 반려 뒤 다시 완료하면 새 1장 · 업무당 3장까지) · "<지점>/l/<분실물 id>.jpg"(분실물마다 1장)
  //   사진 열쇠: "<업무 id>" = 고장 신고(0038, 위) · "t:<업무 id>-<n>" = 완료 사진 · "l:<분실물 id>" = 분실물 사진
  //   기록: 완료 사진 = 업무 이력 한 줄("완료 사진", 몇 번째) · 분실물 사진 = 분실물 문서의 photo 칸. 지운 것도 남는다. 고장 신고 사진(0038)의 규칙 · 파일은 그대로
  const PHW_BUCKET = "work-photos", PHW_MAX = 3;
  const phStoreW = () => (OPS.SB && OPS.SB.storage ? OPS.SB.storage.from(PHW_BUCKET) : null);
  const phKey = k => { const m = /^([tld]):(.+)$/.exec(String(k || "")); return m ? { k: m[1], id: m[2] } : { k: "f", id: String(k || "") }; };
  const phLive = () => !!(OPS.SB && OPS.SB.storage);
  const phFile = k => { const x = phKey(k); return x.k === "f" ? { s: phStore(), p: phPath(x.id) } : { s: phStoreW(), p: phBranch() + "/" + x.k + "/" + x.id + ".jpg" }; };
  let phM = null, phMsrc = null, phD = null, phDsrc = null;
  // 업무 id → 가장 최근 "사진 첨부" 이력. 그 뒤에 "사진 삭제" 이력이 있으면 .del 에 붙인다(지운 뒤에는 보기 단추를 내고, 다시 붙일 수 있다)
  const phMap = () => {
    if (phMsrc !== st.events) {
      const a = {}, d = {};
      st.events.forEach(e => { if (e.action === "사진 첨부") { if (!a[e.taskId] || e.at > a[e.taskId].at) a[e.taskId] = e; } else if (e.action === "사진 삭제" && !/^완료 사진/.test(e.to || "")) { if (!d[e.taskId] || e.at > d[e.taskId].at) d[e.taskId] = e; } });
      phM = {}; Object.keys(a).forEach(id => { phM[id] = d[id] && d[id].at >= a[id].at ? Object.assign({}, a[id], { del: d[id] }) : a[id]; });
      phMsrc = st.events;
    }
    return phM;
  };
  const phHas = id => { const e = phMap()[id]; return !!(e && !e.del); };   // 지금 붙어 있는 사진이 있는가(지운 것은 없음으로 본다)
  // 업무 id → 완료 사진 줄들(번호순). 각 줄 = { e: "완료 사진" 이력, n: 몇 번째, del: 그 사진의 "사진 삭제" 이력 | undefined }
  const phDoneMap = () => {
    if (phDsrc !== st.events) {
      const a = {}, d = {};
      st.events.forEach(e => { if (e.action === "완료 사진") (a[e.taskId] = a[e.taskId] || []).push(e); else if (e.action === "사진 삭제" && /^완료 사진/.test(e.to || "")) d[e.taskId + "#" + (e.to || "").replace(/\D/g, "")] = e; });
      phD = {}; Object.keys(a).forEach(id => { phD[id] = a[id].map(e => ({ e, n: +e.to || 1, del: d[id + "#" + (+e.to || 1)] })).sort((x, y) => x.n - y.n); });
      phDsrc = st.events;
    }
    return phD;
  };
  const phDoneN = id => (phDoneMap()[id] || []).reduce((m, x) => Math.max(m, x.n), 0);   // 지금까지 쓴 번호(지운 것 포함 — 같은 이름을 다시 쓰지 않는다)
  const phOwner = () => (OPS.Auth ? !!OPS.Auth.owner : true);               // 1년 전에 지우기 = SYSTEM OWNER만(서버 규칙과 같은 범위)
  const phOld = e => Date.now() - e.at >= PH_DAYS * 864e5;
  const phUid = () => (st.me && st.me.id) || (OPS.Auth && OPS.Auth.uid) || "";
  const phCan = e => (OPS.Auth ? !!(OPS.Auth.owner || OPS.Auth.head || OPS.Auth.lead) || OPS.Auth.dept === "FM" || !!(e.uid && e.uid === phUid()) : true);   // 서버 규칙(0038)과 같은 범위: 올린 사람 · 시설 부서 · 부서장 · 책임 매니저 · SYSTEM OWNER
  // 업무 사진(0049)의 볼 사람 · 1년 전에 지울 사람. 서버 규칙이 막고, 여기는 단추를 보일지만 정한다.
  //   (2026-12-09 대표 결정 111 · 112) 완료 사진 · 분실물 사진 = 같은 지점 직원 모두가 본다 / 1년 전에 지우기 = 올린 사람 24시간 안 + 부서장 · SYSTEM OWNER
  const phDelCanW = e => (OPS.Auth ? !!(OPS.Auth.owner || OPS.Auth.head) : true) || !!(e && e.uid && e.uid === phUid() && Date.now() - e.at < 864e5);
  // 사진을 긴 변 1280px JPEG로 줄인다. 1MB를 넘으면 화질을 더 낮춘다
  async function phShrink(file) {
    if (!file || !/^image\//.test(file.type || "")) throw new Error("사진 파일이 아닙니다");
    let src;
    try { src = await createImageBitmap(file); }
    catch (e) { src = await new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error("사진을 읽지 못했습니다")); }; im.src = u; }); }
    const w = src.width, h = src.height; if (!w || !h) throw new Error("사진을 읽지 못했습니다");
    const k = Math.min(1, PH_PX / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); if (src.close) src.close();
    for (const q of [0.8, 0.65, 0.5, 0.35]) { const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", q)); if (b && b.size <= PH_BYTES) return b; }
    throw new Error("사진이 너무 큽니다");
  }
  async function phUpload(taskId, blob) {
    const s = phStore(); if (!s) { phLocal[taskId] = { blob, at: Date.now() }; return; }
    const { error } = await s.upload(phPath(taskId), blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(/exist|duplicate/i.test(error.message || "") ? "이 업무에는 이미 사진이 있습니다" : "사진을 올리지 못했습니다");
  }
  async function phGet(key) {
    if (!phLive()) { const x = phLocal[key]; if (!x) throw new Error("사진이 없습니다"); return x.blob; }
    const f = phFile(key), { data, error } = await f.s.download(f.p); if (error || !data) throw new Error("사진을 불러오지 못했습니다(볼 수 없는 사진이거나 지워졌습니다)");
    return data;
  }
  async function phUploadW(key, blob) {
    if (!phLive()) { if (phLocal[key]) throw new Error("이미 사진이 있습니다"); phLocal[key] = { blob, at: Date.now() }; return; }
    const f = phFile(key), { error } = await f.s.upload(f.p, blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(/exist|duplicate/i.test(error.message || "") ? "이미 사진이 있습니다" : "사진을 올리지 못했습니다");
  }
  // 완료 사진("t") · 분실물 사진("l")을 올리고 기록 한 줄. 완료 · 등록은 이미 저장된 뒤에 부른다(사진 때문에 막히지 않게). 실패하면 다시 올릴 수 있게 들고 있는다
  //   돌려주는 값: true = 붙임 · false = 못 올림(다시 올리기 줄이 뜬다) · "max" = 완료 사진 3장을 이미 다 씀
  async function phAttachW(kind, id, blob, label) {
    try {
      if (kind === "t") {
        let n = phDoneN(id) + 1, put = 0;
        if (n > PHW_MAX) { st.phRetry = null; return "max"; }
        for (; n <= PHW_MAX && !put; n++) { try { await phUploadW("t:" + id + "-" + n, blob); put = n; } catch (e) { if (!/이미/.test(e && e.message || "")) throw e; } }   // 파일만 올라가고 이력이 빠진 번호는 건너뛴다
        if (!put) { st.phRetry = null; return "max"; }
        await Core.donePhotoNote(id, actor(), put);
      } else if (kind === "d") { await phUploadW("d:" + id, blob); if (st.lg && st.lg.ph) st.lg.ph.add(String(id)); }   // [web] 2026-12-10 폐기 사진(0055): 따로 남길 기록 칸 없음 — 사진이 있는지는 저장 칸 목록으로 안다
      else { await phUploadW("l:" + id, blob); await OPS.Desk.lostPhoto(id, actor(), true); }
      st.phRetry = null; return true;
    } catch (e) { st.phRetry = { kind, id, blob, label: label || "", err: e && e.message || String(e) }; return false; }
  }
  const phSaid = r => (r === true ? " · 사진 1장 붙임" : r === "max" ? " · 사진은 3장까지라 붙이지 않았습니다" : r === false ? " · 사진은 올리지 못했습니다" : "");
  // 올리고 이력 한 줄. 실패하면 다시 올릴 수 있게 들고 있는다(업무는 이미 보내졌다)
  async function phAttach(taskId, blob, label) {
    try { await phUpload(taskId, blob); await Core.photoNote(taskId, actor()); st.phRetry = null; return true; }
    catch (e) { st.phRetry = { id: taskId, blob, label: label || "", err: e && e.message || String(e) }; return false; }
  }
  function phBar() {
    const r = st.phRetry; if (!r) return "";
    return `<div class="phbar" role="alert"><span>${r.label ? `<b data-noi18n>${esc(r.label)}</b> ` : ""}사진을 올리지 못했습니다. ${r.kind === "t" ? "완료는 저장했습니다." : r.kind === "l" ? "분실물은 등록했습니다." : r.kind === "d" ? "폐기는 적었습니다." : "업무는 보냈습니다."}</span><button type="button" class="btn sm main" data-phretry="1">다시 올리기</button><button type="button" class="lnk" data-phretry="0">사진 없이 두기</button></div>`;
  }
  // [문제 알리기] 창의 사진 칸(고장 알릴 때만 붙는다)
  // 사진 고르기 칸. slot "fs" = 창 안(문제 알리기 · 시설 완료 보고 · 업무 창) · "l" = 분실물 등록 칸(창과 함께 떠 있을 수 있어 따로 둔다). go = 고른 뒤 다음에 누를 것 한 줄
  const PH_SLOT = { fs: ["fsPhoto", "fsPhS"], l: ["lPhotoIn", "lPhS"], ip: ["ipPhotoIn", "ipPhS"], lg: ["lgPhotoIn", "lgPhS"] };   // ip = 인스펙 [발견] 줄 · lg = 폐기 적기 창(0055)
  const PH_NOTE_L = { form: "신분증 · 카드 앞면은 찍지 마세요.", tile: "분실물은 신분증 · 카드 앞면을 찍지 마세요." };   // 분실물 사진 칸에만(2026-12-09 결정 111 — 분실물 사진은 분실물 기록을 보는 사람 모두가 본다)
  const phPickHtml = (slot, go, lost) => { slot = slot || "fs"; st[slot + "PhGo"] = go || "↓ 그림을 누르면 사진과 함께 보냅니다";
    return `<div class="fsphoto"><label class="fsphb"><input type="file" id="${PH_SLOT[slot][0]}" data-phslot="${slot}" accept="image/*"${phNoCap() ? "" : ' capture="environment"'} hidden><span>📷 사진 1장(선택)</span></label><span class="fsphs" id="${PH_SLOT[slot][1]}"></span>
      <p class="sub fsphn">${PH_NOTE}${lost ? ` <b>${PH_NOTE_L[lost] || ""}</b>` : ""}</p></div>`; };
  function phPickShow(slot) {
    slot = slot || "fs"; const el = $(PH_SLOT[slot][1]); if (!el) return; const b = st[slot + "Photo"], uk = slot + "PhotoUrl";
    if (st[uk]) { URL.revokeObjectURL(st[uk]); st[uk] = ""; }
    if (slot === "fs") { const g = document.querySelector("#dlgBody .fsgrid"); if (g) g.classList.toggle("hasph", !!b); }   // 사진을 고르면 그림을 강조한다(다음에 누를 것이 하나로 보이게 — Ops 12-07)
    if (!b) { el.innerHTML = ""; return; }
    st[uk] = URL.createObjectURL(b);
    el.innerHTML = `<img src="${st[uk]}" alt="고른 사진" class="fsphi"><b>✓ 사진 1장</b><button type="button" class="lnk" data-phdrop="${slot}">빼기</button><span class="fsphgo">${esc(st[slot + "PhGo"] || "")}</span>`;
  }
  const phClear = slot => { slot = slot || "fs"; const uk = slot + "PhotoUrl"; st[slot + "Photo"] = null; if (st[uk]) { URL.revokeObjectURL(st[uk]); st[uk] = ""; } };
  try { new MutationObserver(() => { const el = $("lPhS"); if (el && st.lPhoto && !el.firstChild) phPickShow("l"); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  // 업무에 붙은 완료 사진 줄들(0049)
  const phLineW = t => (phDoneMap()[t.id] || []).map(x => {
    const key = esc("t:" + t.id + "-" + x.n), who = esc(whoLine(x.e));
    if (x.del) return `<div class="phv"><span>📷 완료 사진은 지워졌습니다</span> <span class="w">${esc(whoLine(x.del))}</span></div>`;
    if (phOld(x.e)) return `<div class="phv"><span>📷 완료 사진은 1년이 지나 지워졌습니다</span> <span class="w">${who}</span></div>`;
    return `<div class="phv"><button type="button" class="btn sm" data-phview="${key}">📷 완료 사진 보기</button> <span class="w">${who}</span>${phDelCanW(x.e) ? ` <button type="button" class="lnk" data-phdel="${key}">사진 지우기</button>` : ""}<div class="phimg" id="phImg-${key}"></div></div>`;
  }).join("");
  // 분실물에 붙은 사진 줄(0049). 옛 기록의 "사진 있음"(파일 없음)은 글자만
  const phLostHtml = x => {
    if (!x.photo) return x.photoDel ? `<div class="phv"><span>📷 사진은 지워졌습니다</span> <span class="w">${esc(whoLine(x.photoDel))}</span></div>` : "";
    if (!x.photoAt) return `<div class="phv"><span class="w">사진 있음(옛 기록 · 파일 없음)</span></div>`;
    const e = { at: x.photoAt, uid: x.photoUid, by: x.photoBy, role: x.photoRole }, key = esc("l:" + x.id);
    if (phOld(e)) return `<div class="phv"><span>📷 사진은 1년이 지나 지워졌습니다</span></div>`;
    return `<div class="phv"><button type="button" class="btn sm" data-phview="${key}">📷 사진 보기</button> <span class="w">${esc(whoLine(e))}</span>${phDelCanW(e) ? ` <button type="button" class="lnk" data-phdel="${key}">사진 지우기</button>` : ""}</div>`;
  };
  const phLine = t => phLineF(t) + phLineW(t);
  // 업무에 붙은 고장 신고 사진 줄(업무 창 · 시설 단순 화면)
  function phLineF(t) {
    const e = phMap()[t.id]; if (!e) return "";
    const who = esc(whoLine(e));
    if (e.del && !phOld(e)) return `<div class="phv"><span>📷 사진은 지워졌습니다</span> <span class="w">${esc(whoLine(e.del))}</span></div>`;
    if (phOld(e)) return `<div class="phv"><span>📷 사진은 1년이 지나 지워졌습니다</span> <span class="w">${who}</span></div>`;
    if (!phCan(e)) return `<div class="phv"><span>📷 사진 1장 · 올린 사람 · 시설 · 부서장급만 볼 수 있습니다</span> <span class="w">${who}</span></div>`;
    return `<div class="phv"><button type="button" class="btn sm" data-phview="${esc(t.id)}">📷 사진 보기</button> <span class="w">${who}</span>${phOwner() ? ` <button type="button" class="lnk" data-phdel="${esc(t.id)}">사진 지우기</button>` : ""}<div class="phimg" id="phImg-${esc(t.id)}"></div></div>`;
  }
  async function phView(id, b) {
    const box = $("phImg-" + id); if (b) b.disabled = true;
    try {
      const blob = await phGet(id), u = URL.createObjectURL(blob);
      if (box) { box.innerHTML = `<img src="${u}" alt="사진">`; }
      else { const K = phKey(id), t = K.k === "l" || K.k === "d" ? null : K.k === "t" ? st.tasks.find(x => x.id === K.id.replace(/-\d$/, "")) : fmT(id), L = K.k === "l" ? st.lost.find(x => x.id === K.id) : null;
        const D = K.k === "d" && st.lg ? (st.lg.rows || []).find(x => String(x.id) === K.id) : null, LL = OPS.LinenLedger;
        const ttl = D && LL ? `<p class="fsttl">${D.room ? `<b data-noi18n>${esc(D.room)}</b> ` : ""}<span>폐기</span> <span>${esc(LL.NAME[D.item] || D.item)}</span> <b data-noi18n>${D.qty}</b><span>장</span></p>` : t ? `<p class="fsttl">${t.room ? `<b data-noi18n>${esc(t.room)}</b> ` : ""}<span data-noi18n>${esc(t.title)}</span></p>` : L ? `<p class="fsttl"><b data-noi18n>${esc(L.no)}</b> <span>분실물</span> <span data-noi18n>${esc(L.item)}</span></p>` : "";
        $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>📷 사진</h3>${ttl}<div class="phimg"><img src="${u}" alt="사진"></div>`; st.openId = null; st.openRoomId = null; if (!$("dlg").open) $("dlg").showModal(); }
    } catch (e) { toast(e && e.message || String(e), "hot"); }
    finally { if (b && b.isConnected) b.disabled = false; }
  }
  // 지운 것을 업무 이력에 남기기("사진 삭제"). 이력 저장에 실패해도 파일 삭제는 끝난 것이므로, 못 남긴 것은 이 기기에 적어 두고 다음 로그인 때 다시 남긴다
  const phDelQ = () => { try { const v = JSON.parse(mem.get("phDelQ", "[]")); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  async function phDelFlush(add) {
    let q = phDelQ().concat(add || []); if (!q.length) return true;
    mem.set("phDelQ", JSON.stringify(q.slice(-500)));
    const left = [];
    for (const x of q) { try { if (x.l) await OPS.Desk.lostPhoto(x.l, actor(), false, x.why); else await Core.photoDelNote(x.id, actor(), x.why, x.k, x.w); } catch (e) { left.push(x); } }   // x.l = 분실물 사진 · x.w = "완료 사진 n"
    mem.set("phDelQ", JSON.stringify(left.slice(-500))); return !left.length;
  }
  // 1년 지난 사진 파일 지우기: 기기마다 하루 1번. 실패해도 조용히 넘어가고 다음 로그인 때 다시 한다
  //   지운 파일마다 그 업무 이력에 "사진 삭제 · 1년 지나 자동 삭제" 한 줄(실제로 이 기기가 지운 파일만 — 다른 기기가 먼저 지웠으면 그쪽이 남긴다)
  async function phPurge() {
    const s = phStore(), today = OPS.ymd(Date.now()); if (!s) return;
    try { await phDelFlush(); } catch (e) {}
    if (mem.get("phPurge", "") === today) return;
    try {
      const { data, error } = await s.list(phBranch(), { limit: 1000, sortBy: { column: "created_at", order: "asc" } }); if (error) return;
      const old = (data || []).filter(o => o && o.name && o.created_at && Date.now() - new Date(o.created_at).getTime() >= PH_DAYS * 864e5);
      if (old.length) {
        const r = await s.remove(old.map(o => phBranch() + "/" + o.name)); if (r && r.error) return;
        const gone = Array.isArray(r && r.data) ? new Set(r.data.map(o => String(o && o.name || "").split("/").pop())) : null;
        await phDelFlush(old.filter(o => !gone || gone.has(o.name)).map(o => ({ id: o.name.replace(/\.jpg$/i, ""), why: "1년 지나 자동 삭제", k: new Date(o.created_at).getTime() })));
      }
      // [web] 2026-12-09 업무 사진(0049)도 같은 방식. 저장 칸이 아직 없으면(규칙 적용 전) 조용히 넘어간다
      const sw = phStoreW();
      for (const dir of sw ? ["t", "l", "d"] : []) {   // d = 폐기 사진(0055) — 지운 기록을 남길 칸이 없어 파일만 지운다
        const base = phBranch() + "/" + dir, L = await sw.list(base, { limit: 1000, sortBy: { column: "created_at", order: "asc" } }); if (L.error) continue;
        const oldW = (L.data || []).filter(o => o && o.name && o.created_at && Date.now() - new Date(o.created_at).getTime() >= PH_DAYS * 864e5); if (!oldW.length) continue;
        const r = await sw.remove(oldW.map(o => base + "/" + o.name)); if (r && r.error) continue;
        if (dir === "d") continue;
        const gone = Array.isArray(r && r.data) ? new Set(r.data.map(o => String(o && o.name || "").split("/").pop())) : null;
        await phDelFlush(oldW.filter(o => !gone || gone.has(o.name)).map(o => { const m = /^(.+?)(?:-(\d))?\.jpg$/i.exec(o.name) || [];
          return dir === "t" ? { id: m[1], why: "1년 지나 자동 삭제", k: new Date(o.created_at).getTime(), w: "완료 사진 " + (m[2] || 1) } : { l: m[1], why: "1년 지나 자동 삭제" }; }));
      }
      mem.set("phPurge", today);
    } catch (e) {}
  }
  // SYSTEM OWNER가 1년 전에 지우기(잘못 찍힌 사진). 지운 것은 업무 이력에 남는다. 서버 규칙(0038)이 OWNER만 허락한다
  async function phDeleteW(key, K, b) {
    let e, tid, n;
    if (K.k === "t") { const m = /^(.+)-(\d)$/.exec(K.id); if (!m) return; tid = m[1]; n = +m[2]; const x = (phDoneMap()[tid] || []).find(y => y.n === n); if (!x || x.del) return; e = x.e; }
    else { const L = st.lost.find(y => y.id === K.id); if (!L || !L.photo || !L.photoAt) return; e = { at: L.photoAt, uid: L.photoUid }; }
    if (!phDelCanW(e)) return;
    if (!confirm("이 사진을 지울까요? 되돌릴 수 없습니다. 지운 것은 기록에 남습니다.")) return;
    if (b) b.disabled = true;
    try {
      if (phLive()) { const f = phFile(key), r = await f.s.remove([f.p]); if ((r && r.error) || (Array.isArray(r && r.data) && !r.data.length)) throw new Error("사진을 지우지 못했습니다"); }
      else delete phLocal[key];
      const ok = await phDelFlush([K.k === "t" ? { id: tid, why: "직접 삭제", k: e.at, w: "완료 사진 " + n } : { l: K.id, why: "직접 삭제" }]);
      toast(ok ? "✓ 사진을 지웠습니다 · 기록에 남겼습니다" : "✓ 사진을 지웠습니다 · 기록은 다음 로그인 때 남깁니다", ok ? "ok" : "");
    } catch (err) { toast(err && err.message || String(err), "hot"); }
    finally { if (b && b.isConnected) b.disabled = false; render(); }
  }
  async function phDelete(id, b) {
    const K = phKey(id); if (K.k !== "f") return phDeleteW(id, K, b);
    const e = phMap()[id]; if (!e || e.del || !phOwner()) return;
    if (!confirm("이 사진을 지울까요? 되돌릴 수 없습니다. 지운 것은 업무 이력에 남습니다.")) return;
    if (b) b.disabled = true;
    try {
      const s = phStore();
      if (s) { const r = await s.remove([phPath(id)]); if ((r && r.error) || (Array.isArray(r && r.data) && !r.data.length)) throw new Error("사진을 지우지 못했습니다"); }
      else delete phLocal[id];
      const ok = await phDelFlush([{ id, why: "직접 삭제", k: e.at }]);
      toast(ok ? "✓ 사진을 지웠습니다 · 업무 이력에 남겼습니다" : "✓ 사진을 지웠습니다 · 이력은 다음 로그인 때 남깁니다", ok ? "ok" : "");
    } catch (err) { toast(err && err.message || String(err), "hot"); }
    finally { if (b && b.isConnected) b.disabled = false; render(); }
  }
  window.__phPurge = phPurge;   // 점검(tools/qa/ui-faultphoto.js)에서 부른다. 서버 규칙이 지울 수 있는 파일을 정한다
  document.addEventListener("change", async e => {
    const t = e.target, slot = t && t.dataset && t.dataset.phslot; if (!slot || !PH_SLOT[slot]) return; const f = t.files && t.files[0]; if (!f) return;
    phDraftDrop();   // 사진이 왔다 = 화면이 다시 열리지 않았다
    try { st[slot + "Photo"] = await phShrink(f); } catch (err) { st[slot + "Photo"] = null; toast(err && err.message || String(err), "hot"); }
    t.value = ""; phPickShow(slot);
  });
  // ---------- [web] 2026-12-12 대표 검수 ① "휴대폰에서 분실물을 사진찍으니 메인화면으로 이동" ----------
  //   안드로이드는 카메라 앱으로 넘어갈 때 메모리가 모자라면 브라우저 탭을 내렸다가, 돌아오면 페이지를 처음부터 다시 연다.
  //   그때 열려 있던 창(문제 알리기 · 청소 기록 · 인스펙 · 업무 · 시설 완료 보고 · 폐기 적기)과 적던 칸이 사라져 첫 화면으로 보였다.
  //   → 📷을 누르는 순간 "어느 창 · 적던 칸"을 이 창(sessionStorage)에 적어 두고, 다시 열리면 15분 안이면 그 창을 다시 열고 칸을 채운다.
  //   찍은 사진 자체는 되살릴 수 없다(새로 열린 페이지에는 오지 않음) → 한 줄로 "사진을 한 번 더" 알리고,
  //   그 뒤로는 이 창에서 카메라 바로 열기(capture)를 빼서 휴대폰 카메라로 먼저 찍은 사진을 고를 수도 있게 한다.
  //   인스펙 답은 원래 이 기기에 남는다(inspKeep) · 린넨 센 값은 여기에 함께 적는다. 잠그면 지운다(web/auth.js lock).
  const PHD_KEY = "ops.phDraft", PHD_MS = 15 * 60e3, PHD_NOCAP = "ops.phNoCap";
  function phNoCap() { try { return sessionStorage.getItem("ops.phNoCap") === "1"; } catch (e) { return false; } }   // 함수 선언(그리기가 이 줄보다 먼저 돌 수 있음)
  function phDraftDrop() { try { sessionStorage.removeItem("ops.phDraft"); } catch (e) {} }
  function phDraftSave(slot) {
    try {
      const dlg = $("dlg"), inDlg = !!(dlg && dlg.open), body = $("dlgBody"), root = inDlg ? body : slot === "l" ? $("lForm") : null;
      let ctx = "";
      if (inDlg) {
        const fs = body && body.querySelector("[data-fssend]"), fm = body && body.querySelector("[data-fmpick]");
        if (fs) ctx = "fs:" + (fs.dataset.fskind || "rep");
        else if (fm && st.fmCtx) ctx = "fm:" + st.fmCtx;
        else if (st.work) { if (st.insp) inspKeep(st.insp); ctx = "work:" + st.work.id; }
        else if (st.insp) { inspKeep(st.insp); ctx = "insp:" + (st.insp.id || "") + ":" + (st.insp.phase || ""); }
        else if (st.lgD) ctx = "lg";
        else if (st.openId) ctx = "task:" + st.openId;
      } else if (slot === "l") ctx = "page";
      if (!ctx) return;
      const f = {};
      if (root) root.querySelectorAll("input[id], select[id], textarea[id]").forEach(e => { if (e.type !== "file" && e.type !== "hidden") f[e.id] = e.type === "checkbox" ? !!e.checked : e.value; });
      const W = st.work, ln = W && st.lnCnt && st.lnCnt.id === W.id ? st.lnCnt : null;
      sessionStorage.setItem(PHD_KEY, JSON.stringify({ r: st.role, at: Date.now(), slot, ctx, f, fsB: st.fsB || "", ln, lg: ctx === "lg" ? st.lgD : null }));
    } catch (e) {}
  }
  document.addEventListener("click", e => { const t = e.target; if (t && t.matches && t.matches("input[type=file][data-phslot]") && PH_SLOT[t.dataset.phslot]) phDraftSave(t.dataset.phslot); }, true);
  $("dlg").addEventListener("close", () => { if (!$("dlg").open) phDraftDrop(); });   // 창을 닫음(보냄 · ×) = 되살릴 것 없음
  document.addEventListener("submit", e => { if (e.target && e.target.id === "lForm") phDraftDrop(); }, true);
  function phDraftOpen(d, late) {   // 창을 다시 연다. 열 수 없으면 false(자료가 아직 안 왔을 수 있어 잠시 뒤 다시). late = 10초 넘게 기다림(고른 방이 없어도 연다)
    const c = String(d.ctx || ""), p = c.split(":");
    if (p[0] === "fs") { if (!Object.keys(boardM().rooms || {}).length) return false;
      const fr = d.f && d.f.fsRoom; if (fr && st.role !== "FM" && !late && !fsRows().some(x => x.id === fr)) return false;   // 고른 방이 목록에 올라온 뒤에 연다
      fsSheet(p[1] || "rep"); if (d.fsB) { st.fsB = d.fsB; document.querySelectorAll("#dlgBody [data-fsb]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.fsb === d.fsB))); } return true; }
    if (p[0] === "fm") { if (!fmT(p[2])) return false; fmOpen(p[1], p[2]); return true; }
    if (p[0] === "work") { const id = c.slice(5); if (!svcRows().some(y => y.id === id)) return false; if (d.ln && d.ln.id === id) (st.workLn || (st.workLn = {}))[id] = d.ln; return workOpen(id); }
    if (p[0] === "insp") { const id = p[1]; if (!svcRows().some(y => y.id === id)) return false; return inspOpen(id, p[2] || undefined); }
    if (p[0] === "lg") { if (!d.lg) return true; st.lgD = d.lg; lgDraw(); if (!$("dlg").open) $("dlg").showModal(); return true; }
    if (p[0] === "task") { const id = c.slice(5); if (!st.tasks.some(t => t.id === id)) return false; openTask(id); return true; }
    if (p[0] === "page") return !!$("lForm");
    return true;
  }
  (function phDraftBack() {
    let d = null; try { d = JSON.parse(sessionStorage.getItem(PHD_KEY) || "null"); } catch (e) {}
    if (!d) return;
    if (!d.at || Date.now() - d.at > PHD_MS) { phDraftDrop(); return; }
    let n = 0;
    const tryIt = () => {
      if (++n > 60) { phDraftDrop(); return; }   // 30초 안에 열 수 없으면 그만둔다(방이 사라짐 등)
      if (st.locked || d.r !== st.role || ($("dlg") && $("dlg").open)) { if (!st.locked && d.r !== st.role) { phDraftDrop(); return; } setTimeout(tryIt, 500); return; }
      let ok = false; try { ok = phDraftOpen(d, n > 20); } catch (e) { ok = false; }
      if (!ok) { setTimeout(tryIt, 500); return; }
      const root = String(d.ctx).indexOf("page") === 0 ? $("lForm") : $("dlgBody");
      if (root) Object.keys(d.f || {}).forEach(id => { const e = root.querySelector("#" + CSS.escape(id)); if (!e || e.type === "file") return; if (e.type === "checkbox") e.checked = !!d.f[id]; else e.value = d.f[id]; });
      if (String(d.ctx).indexOf("page") === 0 && root) { try { root.scrollIntoView({ block: "center" }); } catch (e) {} }
      phDraftDrop(); try { sessionStorage.setItem(PHD_NOCAP, "1"); } catch (e) {}
      document.querySelectorAll("input[type=file][data-phslot]").forEach(x => x.removeAttribute("capture"));
      toast("사진을 찍는 동안 휴대폰이 화면을 다시 열었습니다. 적던 내용은 그대로입니다 — 📷 사진을 한 번 더 골라 주세요(휴대폰 카메라로 먼저 찍은 사진도 고를 수 있습니다)", "", true);
    };
    setTimeout(tryIt, 300);
  })();
  document.addEventListener("click", async e => {
    const t = e.target.closest && e.target.closest("[data-phdrop], [data-phview], [data-phretry], [data-phdel]"); if (!t) return;
    if (t.dataset.phdel) { phDelete(t.dataset.phdel, t); return; }
    if (t.dataset.phdrop) { const sl = PH_SLOT[t.dataset.phdrop] ? t.dataset.phdrop : "fs"; phClear(sl); phPickShow(sl); return; }
    if (t.dataset.phview) { phView(t.dataset.phview, t); return; }
    if (t.dataset.phretry === "0") { st.phRetry = null; render(); return; }
    const r = st.phRetry; if (!r) return; t.disabled = true;
    const ok = (await (r.kind ? phAttachW(r.kind, r.id, r.blob, r.label) : phAttach(r.id, r.blob, r.label))) === true; render(); if (st.openId && $("dlg").open) openTask(st.openId, true); toast(ok ? "✓ 사진을 올렸습니다" : "사진을 올리지 못했습니다. 잠시 뒤 다시 눌러 주세요", ok ? "ok" : "hot");
  });
  // 문제 알리기 · 도움(설계 6장): 방은 마지막으로 누른 줄 → 청소 중인 방 → 첫 줄 순으로 미리 채운다. 그림 1번이면 저장(연 것까지 2번)
  //   분류는 OPS.DEFAULT_CATEGORIES와 맞춘다. 저장 값(제목 · 분류)은 한글 그대로
  const FS_REP = [["elec", "💡", "전기·조명", "전기/조명"], ["water", "🚿", "물·배관", "수도/배관"], ["air", "❄", "냉난방", "냉방/난방"], ["tv", "📺", "TV·기기", "전자기기/IT"], ["furn", "🪑", "가구·파손", "기타"], ["lost", "👜", "분실물 발견", ""]];
  const FS_HELP = [["help", "🙋", "도움 필요"], ["linen", "🧺", "린넨 부족"], ["amen", "🧴", "비품 부족"]];
  const FS_LOST_PLACE = "린넨실 분실물 카트";   // 분실물 등록 화면의 기본 보관 장소와 같다(js/desk.js PLACES 첫 칸)
  function fsSheet(kind) {
    if (st.role === "FM") return fmSheet(kind);
    const L = fsRows().filter(x => !(x.type === "out" && x.s.ext)), rep = kind === "rep", twoB = multiB() && new Set(L.map(x => x.r.b)).size > 1;
    const ing = L.find(x => x.type === "out" && x.s.start && !x.s.done), P = fsParts(L);
    const cur = L.some(x => x.id === st.fsRoom) ? st.fsRoom : ing ? ing.id : (P.todo[0] || P.wait[0] || L[0] || {}).id || "";
    const opts = L.slice().sort((a, b) => a.r.b.localeCompare(b.r.b) || +a.r.no - +b.r.no).map(x => `<option value="${esc(x.id)}" ${x.id === cur ? "selected" : ""} data-noi18n>${esc((twoB ? bName(x.r.b) + " " : "") + x.r.no)}</option>`).join("");
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>${rep ? "⚠ 문제 알리기" : "🙋 도움"}</h3>
      <label class="f fsroom"><span>방 고르기</span><select id="fsRoom">${rep ? "" : `<option value="">방 없음</option>`}${opts}</select></label>${rep ? phPickHtml("fs", "", "tile") : ""}
      <div class="fsgrid ${rep ? "" : "three"}">${(rep ? FS_REP : FS_HELP).map(v => `<button type="button" data-fssend="${v[0]}" data-fskind="${kind}"><i>${v[1]}</i><span>${esc(v[2])}</span></button>`).join("")}</div>
      <label class="f fsmemo"><span>메모(선택)</span><input id="fsMemo" maxlength="80" autocomplete="off"></label>`;
    st.openId = null; st.openRoomId = null; phClear();
    if (!$("dlg").open) $("dlg").showModal();
  }
  async function fsSend(kind, code, el) {
    const fm = st.role === "FM", pick = fm ? fmPickRoom() : { id: ($("fsRoom") || {}).value || "" };
    if (pick.err) { toast(pick.err, "hot"); return; }
    const a = actor(), id = pick.id, r = boardM().rooms[id] || null, memo = OPS.mask(String(($("fsMemo") || {}).value || "").trim()).slice(0, 80);
    const it = (kind === "rep" ? FS_REP : st.role === "FM" ? FM_HELP : FS_HELP).find(v => v[0] === code); if (!it) return;
    if (kind === "rep" && !r) { toast("방을 골라 주세요", "hot"); return; }
    const fin = msg => { if ($("dlg").open) $("dlg").close(); render(); toast(msg, "ok"); };
    if (el) el.disabled = true;
    try {
      if (code === "lost") {
        const d = await OPS.Desk.addLost({ roomId: id, b: r.b, no: r.no, building: r.building || "", item: memo || "분실물 발견(물건 확인 필요)", place: FS_LOST_PLACE }, a);
        const ph = st.fsPhoto, pr = ph ? await phAttachW("l", d.id, ph, r.no + " 분실물") : null; phClear();   // [web] 2026-12-09 분실물에도 사진 1장(결정 106). 기록을 먼저 남기고 사진을 올린다
        fin(`✓ ${r.no} 분실물 기록 · 프론트에 알렸습니다 · ${FS_LOST_PLACE}에 두세요${phSaid(pr)}`); return;   // 2026-12-09 프론트 화면 맨 위 「새 분실물」 줄에 바로 뜬다(인스펙 [발견] 줄과 같은 안내)
      }
      const title = (r ? r.no + " " : "") + it[2], rep = kind === "rep";
      const dup = st.tasks.find(t => Core.isOpen(t) && t.title === title && (t.roomId || "") === (r ? id : "") && (rep ? t.kind === "repair" && t.toDept === "FM" : t.toDept === st.role && t.fromDept === st.role));
      const ph = rep ? st.fsPhoto : null;   // [web] 2026-12-07 사진은 고장(시설 수리 업무)에만
      if (dup) {   // 같은 방 · 같은 내용이 아직 열려 있으면 다시 만들지 않는다. 사진이 아직 없으면 그 업무에 붙인다
        if (ph && !phHas(dup.id)) { const ok = await phAttach(dup.id, ph, title); phClear(); fin(`✓ ${title} — 이미 알렸습니다 · ${ok ? "사진을 붙였습니다" : "사진은 올리지 못했습니다"}`); return; }
        phClear(); fin(`✓ ${title} — 이미 알렸습니다`); return;
      }
      const made = await Core.createTask(Object.assign({ title, detail: memo, room: r ? r.no : "", building: r ? r.b : "", roomId: r ? id : "" },
        rep ? { kind: "repair", toDept: "FM", category: it[3], priority: "일반" } : { kind: "issue", toDept: st.role, priority: code === "help" ? "주의" : "일반", unread: true }), a);   // unread: 같은 부서 업무라도 부서장 화면에 "확인 필요"로 뜨게
      let tail = "";
      if (ph && made && made.id) { const ok = await phAttach(made.id, ph, title); tail = ok ? " · 사진 1장" : " · 사진은 올리지 못했습니다"; }
      phClear();
      fin(`✓ ${title} — ${rep ? (fm ? "목록에 넣었습니다" : "시설에 알렸습니다") : "부서장에게 알렸습니다"}${tail}`);
    } catch (e) { const m = e && e.message || String(e); toast(m, "hot"); }
    finally { if (el && el.isConnected) el.disabled = false; }
  }
  async function fsAckAll(el) {   // 새 내용 카드 OK: 내 방의 새 내용을 한 번에 확인(키핑 확인 hkAck — 전체 화면의 "확인"과 같은 기록)
    const a = actor(), T = st.rdate; if (el) el.disabled = true;
    try { for (const x of fsRows().filter(OPS.Svc.hkNeedsAck)) { const doc = await OPS.Svc.ack(T, x.id, st.svc[x.id] || null, a); if (doc) st.svc[x.id] = Object.assign({ id: OPS.Svc.sid(T, x.id) }, doc); } toast("✓ 확인했습니다", "ok"); }
    catch (e) { const m = e && e.message || String(e); flash(m); toast(m, "hot"); }
    render();
  }
  // ---------- [web] 2026-12-06 3단계 ③ 시설 일반 직원 단순 화면 ----------
  //   설계: docs/현장직원-단순화면-설계.md 5 · 6장. 시설로 온 열린 업무를 본관 · 신관 모두 한 목록에(긴급 → 오늘 입실 객실 → 받은 순), 줄마다 큰 단추 1개.
  //   저장은 기존 업무 동작(Core.move · Core.ack · 판매 중지 oooSet)을 그대로 부른다. 여기는 그리기와 "조치 · 이유 고르기"만 따로 둔다. 보안 경계가 아니다(화면만 단순하게).
  //   완료 보고는 되돌릴 수 없으므로(반려는 요청 부서만) 조치 그림을 한 번 더 고르게 한다 = 조치 기록(ERR-043). 보류는 이유 그림이 필수(ERR-047).
  //   "부품 필요 · 외부 업체"는 완료가 아니라 보류 이유로 둔다 — 고치지 못한 방이 "완료 보고"로 넘어가 프론트가 확인 · 판매하는 일을 막는다.
  const FM_CAT = { "전기/조명": ["💡", "전기·조명"], "수도/배관": ["🚿", "물·배관"], "냉방/난방": ["❄", "냉난방"], "전자기기/IT": ["📺", "TV·기기"] };   // 말은 문제 알리기 그림과 같게(사전 한 곳)
  const fmKind = t => t.kind === "pwchange" ? ["🔑", "비번 변경"] : FM_CAT[t.category] || (t.kind === "repair" ? ["🔧", "수리"] : ["📋", "요청"]);
  const FM_DONE = [["fix", "✔", "고침"], ["swap", "🔄", "부품 교체"], ["chk", "🔍", "점검 · 이상 없음"]];
  const FM_HOLD = [["part", "🧩", "부품 대기"], ["vendor", "🏢", "외부 업체"], ["guest", "🛏", "손님 있음"], ["next", "⏰", "다음 근무"]];
  const FM_HELP = [["help", "🙋", "도움 필요"], ["part", "🧩", "부품·자재 부족"]];
  const fmTasks = () => st.tasks.filter(t => Core.isOpen(t) && t.toDept === "FM");
  const fmT = id => st.tasks.find(x => x.id === id) || null;
  const fmRid = t => { const M = boardM(); return t.roomId && M.rooms[t.roomId] ? t.roomId : OPS.Rooms.resolve(t, M) || ""; };
  const fmLabel = t => (t.room ? t.room + " " : "") + fmKind(t)[1];
  const FM_MOVES = new Set(["시작", "재개", "반려", "다시 열기", "보류", "완료 보고", "완료", "접수로 되돌리기"]);
  const fmLastMove = t => { let e = null; (st.events || []).forEach(x => { if (x.taskId === t.id && FM_MOVES.has(x.action) && (!e || x.at > e.at)) e = x; }); return e; };
  // 이력에 남긴 "보류: 부품 기다림 · 메모"를 그림 + 말(사전에 있는 말) + 메모(원문 그대로)로 나눠 보인다
  const fmNote = (e, L, pre) => { if (!e || !e.note) return ""; const n = String(e.note), body = pre === "보류: " ? holdBody(n) : n.startsWith(pre) ? n.slice(pre.length) : n, hit = L.find(v => body === v[2] || body.startsWith(v[2] + " · "));
    return hit ? `${hit[1]} ${esc(hit[2])}${body.length > hit[2].length ? ` <span data-noi18n>· ${esc(body.slice(hit[2].length + 3))}</span>` : ""}` : `<span data-noi18n>${esc(n)}</span>`; };
  // ---------- [web] 2026-12-07 시설 작업대 보강(대표 결정 ④): 보류 이유 "부품 대기" · 예정일 ----------
  //   이유 코드 · 예정일은 업무 이력(추가만 되는 기록)에 남는다 — DB 변경 없음. 업무별 "지금 보류 정보"를 이력에서 읽어 Core에 넣는다(기한 초과 계산은 Core.isOverdue 한 곳).
  //   이력을 받지 못하면(st.eventsErr) 예정일을 알 수 없어 기한 초과가 덜 잡힌다 → 화면에 밝힌다(evWarn).
  const HOLD_ALIAS = { "부품 기다림": "부품 대기" };   // 2026-12-07 전 이력의 말
  const holdBody = n => { let b = String(n || ""); if (b.startsWith("보류: ")) b = b.slice(4); Object.keys(HOLD_ALIAS).forEach(k => { if (b === k || b.startsWith(k + " · ")) b = HOLD_ALIAS[k] + b.slice(k.length); }); return b; };
  let holdSrc = null, holdMap = new Map();
  function holdInfoMap() {
    if (holdSrc === st.events) return holdMap;
    holdSrc = st.events; holdMap = new Map();
    (st.events || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(e => {
      if (!e.taskId) return;
      if (e.action === "예정일") { const h = holdMap.get(e.taskId); if (h) { h.eta = e.eta || ""; if (e.hold) h.hold = e.hold; h.etaAt = e.at; h.etaBy = e.by || ""; h.etaUid = e.uid || ""; } return; }
      if (e.to === "보류") { const body = holdBody(e.note), hit = FM_HOLD.find(v => body === v[2] || body.startsWith(v[2] + " · ")); holdMap.set(e.taskId, { hold: e.hold || (hit ? hit[0] : ""), eta: e.eta || "", note: e.note || "", at: e.at, by: e.by || "", uid: e.uid || "" }); }
      else if (e.from === "보류" && e.to && e.to !== "보류") holdMap.delete(e.taskId);
    });
    return holdMap;
  }
  Core.setHoldInfo(id => holdInfoMap().get(id) || null);
  // [web] 2026-12-08 조치 판단(설계 5-5 가): 업무별 "마지막으로 오늘 하겠다고 한 때" — [오늘 가능](이력 "조치 판단") 또는 진행 중으로 바꾼 때(시작 · 재개 · 반려 · 다시 열기).
  //   보류 · 완료 보고 · 접수로 되돌리기 · 판단 취소가 그 뒤에 오면 지운다. fmPlan이 "그날인지"를 본다.
  let planSrc = null, planMap = new Map();
  function planInfoMap() {
    if (planSrc === st.events) return planMap;
    planSrc = st.events; planMap = new Map();
    (st.events || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(e => {
      if (!e.taskId) return;
      if (e.action === "조치 판단") { if (e.plan === "today") planMap.set(e.taskId, { at: e.at, by: e.by || "", uid: e.uid || "", pick: true }); else planMap.delete(e.taskId); return; }
      if (!e.to || e.to === e.from) return;
      if (e.to === "진행 중") planMap.set(e.taskId, { at: e.at, by: e.by || "", uid: e.uid || "", pick: false }); else planMap.delete(e.taskId);
    });
    return planMap;
  }
  const ETA_CHIPS = [[1, "내일"], [2, "모레"], [3, "3일 뒤"], [7, "1주 뒤"]];
  const etaAdd = n => OPS.ymd(Date.now() + n * 864e5);
  const etaTxt = eta => (eta ? eta.slice(5).replace("-", "/") : "");
  const holdEtaNeeded = code => code === "part" || code === "vendor";   // 예정일을 묻는 이유: 부품 대기 · 외부 업체
  // 보류 줄 뒤에 붙는 예정일 글(단순 화면): " · 예정 12/09" · " · 예정일 지남 12/05" · " · 예정일 모름"
  function holdEtaHtml(t) {
    const h = Core.holdOf(t); if (!h || !holdEtaNeeded(h.hold)) return "";
    return h.eta ? (Core.isOverdue(t) ? ` · <b class="etalate"><span>예정일 지남</span> <span data-noi18n>${esc(etaTxt(h.eta))}</span></b>` : ` · <span>예정</span> <span data-noi18n>${esc(etaTxt(h.eta))}</span>`) : ` · <span>예정일 모름</span>`;
  }
  // 전체 화면 업무 줄에 붙는 글(한 줄): "부품 대기 · 예정 12/09"
  function holdMeta(t) {
    const h = Core.holdOf(t); if (!h || !h.hold) return "";
    const v = FM_HOLD.find(x => x[0] === h.hold); if (!v) return "";
    return ` · <span class="holdm">${esc(v[2])}${holdEtaNeeded(h.hold) ? (h.eta ? " · 예정 " + esc(etaTxt(h.eta)) : " · 예정일 모름") : ""}</span>`;
  }
  // 이력을 받지 못했을 때: 보류 업무가 있으면 한 줄로 밝힌다
  const evWarn = () => st.eventsErr && st.tasks.some(t => t.status === "보류" || (t.toDept === "FM" && Core.isOpen(t))) ? `<p class="evwarn" role="status">업무 이력을 받지 못했습니다. 조치 상태와 예정일이 덜 보이고, 기한 초과 숫자가 덜 잡힐 수 있습니다.</p>` : "";
  function fmParts() {
    const L = fmTasks(), K = boardSets(), inSet = (K && K.sets && K.sets["c-in"]) || new Set(), rid = new Map(), rep = new Map();
    st.tasks.forEach(t => { if (t.toDept !== "FM") return; const id = fmRid(t); if (Core.isOpen(t)) rid.set(t.id, id);
      if (id && t.kind === "repair" && t.status !== "취소") { const a = rep.get(id) || []; a.push(t.createdAt); rep.set(id, a); } });
    const rank = t => t.priority === "긴급" ? 0 : (p => p.carry || p.since)(fmPlan(t) || {}) ? 0.5 : inSet.has(rid.get(t.id)) ? 1 : 2, byAt = (a, b) => a.createdAt - b.createdAt;
    return { rid, inSet,
      // 같은 객실 수리가 30일 안에 몇 번째인가(ERR-048). 불러온 업무 범위 안에서만 센다
      repN: t => { const id = rid.get(t.id); if (!id || t.kind !== "repair") return 0; const d30 = t.createdAt - 30 * 864e5; return (rep.get(id) || []).filter(at => at >= d30 && at <= t.createdAt).length; },
      live: L.filter(t => t.status !== "완료 대기" && t.status !== "보류").sort((a, b) => rank(a) - rank(b) || byAt(a, b)),
      hold: L.filter(t => t.status === "보류").sort(byAt),
      sent: L.filter(t => t.status === "완료 대기").sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)) };
  }
  const fmBd = t => { const b = multiB() ? taskB(t) : ""; return b ? `<i class="fsbd fsbd-${esc(b)}">${esc(bName(b))}</i>` : ""; };
  function fmRow(t, P) {
    const id = esc(t.id), rid = P.rid.get(t.id) || "", k = fmKind(t), hot = t.priority === "긴급", need = Core.needsAck(t, "FM"), ooo = rid && oooOf(rid);
    const ing = t.status === "진행 중", held = t.status === "보류", last = ing || held ? fmLastMove(t) : null, back = ing && last && last.action === "반려", n = P.repN(t);
    const hi = held ? Core.holdOf(t) : null, pl = fmPlan(t) || {}, picked = !ing && !held && pl.k === "today" && pl.p && pl.p.pick;
    const planLine = pl.carry ? `<b class="fsst carry">${esc(fmCarryTxt(pl.carry))}</b>` : pl.since ? `<b class="fsst carry">${esc(fmSinceTxt(pl.since))}</b>` : picked ? `<b class="fsst plan">✓ 오늘 조치 가능 · <span data-noi18n>${esc(nameOf(pl.p.uid, pl.p.by) || pl.p.by)} ${esc(hm(pl.p.at).split(" ").pop())}</span></b>` : "";
    const state = held ? `<b class="fsst">⛔ 조치 불가${last && last.action === "보류" && last.note ? " · " + fmNote(last, FM_HOLD, "보류: ") : ""}${holdEtaHtml(t)}</b>`
      : (back ? `<b class="fsst back">↩ 반려${last.note ? ` · <span data-noi18n>${esc(last.note)}</span>` : ""}</b>` : "") + planLine;
    const planBtn = held ? "" : pl.k === "none" ? `<button type="button" class="fs2" data-fmact="plan" data-id="${id}">오늘 가능</button>` : picked ? `<button type="button" class="fs2 plain" data-fmact="planoff" data-id="${id}">오늘 가능 취소</button>` : "";
    const go = ing ? `<button type="button" class="fsgo ok" data-fmopen="done" data-id="${id}">✔ 완료 보고</button>`
      : `<button type="button" class="fsgo ${held ? "wait" : ""}" data-fmact="start" data-id="${id}">${held ? "▶ 다시 시작" : "▶ 시작"}</button>`;
    const pe = phMap()[t.id], phBtn = pe && !pe.del && !phOld(pe) && phCan(pe) ? `<button type="button" class="fs2 plain" data-phview="${id}">📷 사진</button>` : "";
    const sub = `${phBtn}${held ? (hi && holdEtaNeeded(hi.hold) ? `<button type="button" class="fs2 plain" data-fmopen="eta" data-id="${id}">📅 예정일</button>` : "") : `<button type="button" class="fs2 plain" data-fmopen="hold" data-id="${id}">⛔ 조치 불가</button>`}${rid && canOoo() ? `<button type="button" class="fs2 ${ooo ? "plain" : ""}" data-fmopen="ooo" data-id="${id}">${ooo ? "✔ 판매 중지 풀기" : "🚫 방 못 씀"}</button>` : ""}`;
    return `<div class="fsrow fm ${hot ? "hot" : need ? "new" : held ? "wait" : ""} ${ing ? "ing" : ""}" data-fsrow="${id}" data-plan="${pl.k || ""}${pl.carry ? " carry" : pl.since ? " since" : ""}">
      <div class="fsi"><div class="fsl">${fmBd(t)}${rhBtn(rid, `<b class="fsn ${t.room ? "" : "none"}" ${t.room ? "data-noi18n" : ""}>${t.room ? esc(t.room) : "위치 없음"}</b>`)}<span class="fsk">${k[0]} <b>${esc(k[1])}</b></span>${hot ? `<b class="fspr">긴급</b>` : ""}</div>
        ${state}<div class="fsx"><span data-noi18n>${esc(t.title)}</span>${t.detail ? `<span data-noi18n>✎ ${esc(t.detail)}</span>` : ""}</div>
        <div class="fsmeta">${rid && P.inSet.has(rid) ? `<b class="fst pri">오늘 입실</b>` : ""}<span>${esc(ago(t.createdAt))}</span>${carryChip(t.createdAt)}${n >= 2 ? `<b class="fsrp">🔁 30일 ${n}번째</b>` : ""}${ooo ? `<span class="fsfm">🚫 판매 중지 중</span>` : ""}</div></div>
      <div class="fsa">${planBtn ? `<div class="fsg2">${go}${planBtn}</div>` : go}${sub ? `<div class="fsb">${sub}</div>` : ""}</div></div>`;
  }
  const fmMini = t => `<span class="fsm">${fmBd(t)}<b data-noi18n>${esc(t.room || "—")}</b> ${fmKind(t)[0]} <span>${esc(ago(t.updatedAt || t.createdAt))}</span></span>`;
  function fmView() {
    const me = myName(), P = fmParts(), duty = myDuty(), en = mem.get("lang", "ko") === "en", todo = P.live.concat(P.hold);
    const news = todo.filter(t => Core.needsAck(t, "FM"));
    const head = `<div class="fsh"><b class="fsme" data-noi18n>${esc(me || "")}</b>${fsVer()}<span class="fssp"></span>
        ${Snd.can ? `<button type="button" class="fshb snd" data-fssnd="1" data-noi18n aria-pressed="${Snd.on()}" aria-label="${Snd.on() ? "알림 소리 켜짐. 누르면 끔" : "알림 소리 꺼짐. 누르면 켬"}">${Snd.on() ? "🔔" : "🔕"}</button>` : ""}
        <button type="button" class="fshb" data-fslang="1" data-noi18n aria-label="English / 한국어">${en ? "한국어" : "EN"}</button>${duty ? `<button type="button" class="fshb end" data-duty="end">⏻ 근무 끝</button>` : ""}</div>
      ${duty || !dutyMe() ? "" : `<div class="fsduty">${dutyStartBtns()}</div>`}`;
    const card = news.length ? `<div class="fsnews" role="alert"><span>🔔 새 업무 <b>${news.length}</b></span><button type="button" class="fsok" data-fsack="1">OK</button></div>` : "";
    const sum = `<div class="fssum"><span>남은 일</span> <b>${todo.length}</b><span class="dot">·</span><span>확인 기다림</span> <b>${P.sent.length}</b></div>`;
    return `<div class="fs" id="fsView">${head}${phBar()}${card}${sum}${evWarn()}<div class="fslist">${todo.length ? todo.map(t => fmRow(t, P)).join("") : `<p class="fsall">✔ 지금 할 일이 없습니다</p>`}</div>
      ${P.sent.length ? `<details class="fsfold" data-fold="fmsent"${foldOpen("fmsent", false) ? " open" : ""}><summary><span>확인 기다림</span> <b>${P.sent.length}</b></summary><div class="fsms">${P.sent.map(fmMini).join("")}</div></details>` : ""}
      ${(F => F.n ? `<details class="fsfold fofold" data-fold="fofold"${foldOpen("fofold", false) ? " open" : ""}><summary><span>프론트가 대신 처리한 일</span> <b>${F.n}</b></summary><p class="sub hint">${FO_HINT}</p><div class="folist">${foRows(F)}</div></details>` : "")(foDoneFor("FM"))}
      ${mineHtml({}, "최근 내 기록")}
      ${OPS.Auth ? `<p class="fsout"><button type="button" class="lnk" data-fslogout="1">로그아웃</button></p>` : ""}${fsVerBtn(en)}
      <div class="fsbar"><button type="button" class="fsrep" data-fsopen="rep">⚠ 문제 알리기</button><button type="button" class="fshelp" data-fsopen="help">🙋 도움</button></div></div>`;
  }
  async function fmMove(t, to, note, okMsg, el, extra) {
    if (el) el.disabled = true;
    try { await Core.move(t, to, actor(), note, extra); if ($("dlg").open) $("dlg").close(); render(); toast(okMsg, "ok"); return true; }
    catch (e) { const m = e && e.message || String(e); if ($("dlg").open) $("dlg").close(); render(); toast(m, "hot"); return false; }
    finally { if (el && el.isConnected) el.disabled = false; }
  }
  async function fmAct(act, id, el) { const t = fmT(id); if (!t) return; if (act === "start") await fmMove(t, "진행 중", "", `✓ ${fmLabel(t)} ${t.status === "보류" ? "다시 시작했습니다" : "시작했습니다"}`, el);
    else if (act === "plan" || act === "planoff") { if (el) el.disabled = true;
      try { await Core.setPlan(t, actor(), act === "plan" ? "today" : ""); render(); toast(act === "plan" ? `✓ ${fmLabel(t)} — 오늘 조치 가능으로 알렸습니다` : `✓ ${fmLabel(t)} — 오늘 조치 가능을 취소했습니다`, "ok"); }
      catch (e) { render(); toast(e && e.message || String(e), "hot"); } finally { if (el && el.isConnected) el.disabled = false; } } }
  // 조치 · 이유 · 판매 중지 고르기 창. 그림 1번이면 저장
  function fmOpen(kind, id) {
    const t = fmT(id); if (!t) return; st.fmCtx = kind + ":" + id; const rid = fmRid(t), r = rid ? boardM().rooms[rid] : null, ooo = rid && oooOf(rid), tid = esc(id);   // fmCtx: 사진 찍다 화면이 다시 열리면 이 창을 다시 연다(phDraft)
    const grid = (L, k) => `<div class="fsgrid ${L.length === 4 ? "two" : ""}">${L.map(v => `<button type="button" data-fmpick="${k}" data-code="${v[0]}" data-id="${tid}"><i>${v[1]}</i><span>${esc(v[2])}</span></button>`).join("")}</div>`;
    const X = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>`, memo = `<label class="f fsmemo"><span>메모(선택)</span><input id="fsMemo" maxlength="80" autocomplete="off"></label>`;
    const ttl = `<p class="fsttl">${fmBd(t)}${t.room ? `<b data-noi18n>${esc(t.room)}</b> ` : ""}<span data-noi18n>${esc(t.title)}</span></p>`;
    const one = (code, ic, label) => `<button type="button" data-fmpick="ooo" data-code="${code}" data-id="${tid}"><i>${ic}</i><span>${label}</span></button>`;
    if (kind !== "eta" || t.status === "보류") st.fmHold = null;   // 예정일만 바꾸는 중이면 앞에서 고른 이유를 잊는다
    const etaBtns = `<div class="fsgrid two fseta">${ETA_CHIPS.map(([n, l]) => `<button type="button" data-fmpick="eta" data-code="${etaAdd(n)}" data-id="${tid}"><i>📅</i><span>${l}</span><small data-noi18n>${etaTxt(etaAdd(n))}</small></button>`).join("")}</div>
      <div class="fsgrid two fseta2"><label class="f fsdate"><span>날짜 고르기</span><input type="date" id="fsEta" min="${etaAdd(0)}" data-id="${tid}"></label><button type="button" data-fmpick="eta" data-code="" data-id="${tid}"><i>❔</i><span>모름</span></button></div>`;
    const h = kind === "eta" ? `${X}<h3>📅 예정일</h3>${ttl}<p class="sub">${t.status === "보류" ? "바뀐 예정일을 고르면 저장됩니다." : "언제 다시 할 수 있는지 고르면 저장됩니다."}</p>${etaBtns}`
      : kind === "done" ? `${X}<h3>✔ 완료 보고</h3>${ttl}<p class="sub">어떻게 했는지 고르면 저장됩니다.</p>${phDoneN(id) < PHW_MAX ? phPickHtml("fs", "↓ 그림을 누르면 사진과 함께 완료 보고합니다") : ""}${grid(FM_DONE, "done")}${memo}`
      : kind === "hold" ? `${X}<h3>⛔ 조치 불가</h3>${ttl}<p class="sub">오늘 못 하는 이유를 고르면 저장됩니다.</p>${grid(FM_HOLD, "hold")}${memo}`
      : kind === "ooo" && r ? `${X}<h3>${ooo ? "✔ 판매 중지 풀기" : "🚫 방 못 씀"}</h3>${ttl}<p class="sub">${ooo ? "이 객실을 다시 팔 수 있게 합니다." : "이 객실을 판매 중지로 바꿉니다. 프론트 운영판에 바로 보입니다."}</p><div class="fsgrid one">${ooo ? one("off", "✔", "판매 중지 풀기") : one("on", "🚫", "판매 중지")}</div>`
      : kind === "oooask" && r ? `${X}<h3>🚫 판매 중지 중</h3>${ttl}<p class="sub">이 객실은 판매 중지 중입니다. 수리가 끝났으면 풀어 주세요.</p><div class="fsgrid two">${one("off", "✔", "판매 중지 풀기")}<button type="button" data-fmpick="close"><i>⏳</i><span>그대로 두기</span></button></div>` : "";
    if (!h) return;
    $("dlgBody").innerHTML = h; st.openId = null; st.openRoomId = null; phClear();
    if (!$("dlg").open) $("dlg").showModal();
  }
  async function fmPick(kind, code, id, el) {
    if (kind === "close") { if ($("dlg").open) $("dlg").close(); return; }
    const t = fmT(id); if (!t) return;
    const memo = OPS.mask(String(($("fsMemo") || {}).value || "").trim()).slice(0, 80), tail = memo ? " · " + memo : "", rid = fmRid(t);
    if (kind === "done") { const v = FM_DONE.find(x => x[0] === code); if (!v || t.status !== "진행 중") return; const to = Core.finishTarget(t);
      const ph = st.fsPhoto, okMsg = `✓ ${fmLabel(t)} ${to === "완료" ? "완료했습니다" : "완료 보고 · 확인 기다림"}`;   // [web] 2026-12-09 완료 사진(결정 106): 완료를 먼저 저장하고 사진을 올린다
      const moved = await fmMove(t, to, "조치: " + v[2] + tail, okMsg, el);
      if (moved && ph) { const r = await phAttachW("t", t.id, ph, fmLabel(t)); phClear(); render(); toast(okMsg + phSaid(r), r === false ? "" : "ok"); }
      if (moved && rid && oooOf(rid) && canOoo()) fmOpen("oooask", id);   // 판매 중지 중인 방이면 풀지 묻는다(전체 화면과 같은 흐름)
      return; }
    if (kind === "hold") { const v = FM_HOLD.find(x => x[0] === code); if (!v) return;
      if (holdEtaNeeded(code)) { st.fmHold = { code, memo }; fmOpen("eta", id); return; }   // 부품 대기 · 외부 업체: 예정일을 한 번 더 고른다(모름도 됨). 아직 저장 전
      await fmMove(t, "보류", "보류: " + v[2] + tail, `✓ ${fmLabel(t)} — 조치 불가 · ${v[2]}`, el, { hold: code }); return; }
    if (kind === "eta") { const eta = /^\d{4}-\d{2}-\d{2}$/.test(code || "") ? code : "", H = st.fmHold, say = eta ? "예정 " + etaTxt(eta) : "예정일 모름"; st.fmHold = null;
      if (eta && eta < etaAdd(0)) { toast("지난 날짜는 예정일로 고를 수 없습니다.", "hot"); return; }
      if (t.status !== "보류") { const v = H && FM_HOLD.find(x => x[0] === H.code); if (!v) return;
        await fmMove(t, "보류", "보류: " + v[2] + (H.memo ? " · " + H.memo : ""), `✓ ${fmLabel(t)} — 조치 불가 · ${v[2]} · ${say}`, el, { hold: H.code, eta }); return; }
      if (el) el.disabled = true;
      try { const h0 = Core.holdOf(t); await Core.setEta(t, actor(), eta, (h0 && h0.hold) || ""); if ($("dlg").open) $("dlg").close(); render(); toast(`✓ ${fmLabel(t)} ${say}`, "ok"); }
      catch (e) { const m = e && e.message || String(e); if ($("dlg").open) $("dlg").close(); render(); toast(m, "hot"); }
      finally { if (el && el.isConnected) el.disabled = false; }
      return; }
    if (kind === "ooo") { const r = rid && boardM().rooms[rid]; if (!r || !canOoo()) return; const on = code === "on"; if (el) el.disabled = true;
      try { await oooSet(rid, on, on ? t.title : "시설 직원 해제: " + t.title); if ($("dlg").open) $("dlg").close(); render(); toast(`✓ ${r.no} ${on ? "판매 중지" : "판매 중지 풀림"}`, "ok"); }
      catch (e) { toast(e && e.message || String(e), "hot"); }
      finally { if (el && el.isConnected) el.disabled = false; } }
  }
  async function fmAckAll(el) {   // 새 업무 카드 OK: 시설로 온 새 업무를 한 번에 확인(전체 화면의 "확인"과 같은 기록)
    const a = actor(); if (el) el.disabled = true;
    try { for (const t of fmTasks().filter(x => Core.needsAck(x, "FM"))) await Core.ack(t, a); toast("✓ 확인했습니다", "ok"); }
    catch (e) { const m = e && e.message || String(e); flash(m); toast(m, "hot"); }
    render();
  }
  // 문제 알리기 · 도움(시설): 담당 방이 없으므로 호수를 적는다. 마지막으로 누른 업무의 방을 미리 채운다. 두 동에 다 있는 호수는 동을 반드시 고른다(ERR-070 · 원칙 5)
  function fmSheet(kind) {
    const rep = kind === "rep", t = fmT(st.fsRoom), rid = t ? fmRid(t) : "", r = rid ? boardM().rooms[rid] : null;
    st.fsB = r ? r.b : "";
    const bs = multiB() ? `<div class="chips fsbs" role="group" aria-label="동">${st.master.buildings.map(b => `<button type="button" data-fsb="${esc(b.id)}" aria-pressed="${st.fsB === b.id}">${esc(b.name)}</button>`).join("")}</div>` : "";
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>${rep ? "⚠ 문제 알리기" : "🙋 도움"}</h3>
      <label class="f fsroom"><span>${rep ? "호수" : "호수(없으면 비워 두기)"}</span><input id="fsNo" inputmode="numeric" maxlength="5" autocomplete="off" value="${r ? esc(r.no) : ""}"></label>${bs}${rep ? phPickHtml("fs", "", "tile") : ""}
      <div class="fsgrid ${rep ? "" : "two"}">${(rep ? FS_REP : FM_HELP).map(v => `<button type="button" data-fssend="${v[0]}" data-fskind="${kind}"><i>${v[1]}</i><span>${esc(v[2])}</span></button>`).join("")}</div>
      <label class="f fsmemo"><span>메모(선택)</span><input id="fsMemo" maxlength="80" autocomplete="off"></label>`;
    st.openId = null; st.openRoomId = null; phClear();
    if (!$("dlg").open) $("dlg").showModal();
  }
  function fmPickRoom() {
    const no = String(($("fsNo") || {}).value || "").trim(), M = boardM(); if (!no) return { id: "" };
    const hit = Object.keys(M.rooms).filter(k => String(M.rooms[k].no) === no);
    if (!hit.length) return { err: "없는 호수입니다" };
    if (hit.length === 1) return { id: hit[0] };
    const one = hit.find(k => M.rooms[k].b === st.fsB); return one ? { id: one } : { err: "동을 골라 주세요" };
  }
  // 저장 뒤 한 줄 알림(단순 화면): 호수 + 짧은 말. 사전에 있는 말만 쓴다
  const FS_OK = { start: "청소 시작", cleaned: "청소 끝", hkcostart: "손님 나감 · 청소 시작", stillin: "프론트에 알렸습니다", ack: "확인했습니다" };
  const fsOkText = (act, id, room) => `✓ ${room ? room.no + " " : ""}${act === "done" ? ((svcRows().find(y => y.id === id) || {}).type === "stay" ? "청소 완료" : "입실 가능") : FS_OK[act] || "저장됨"}`;
  document.addEventListener("pointerdown", e => { const r = e.target.closest && e.target.closest("[data-fsrow]"); if (r) st.fsRoom = r.dataset.fsrow; }, true);
  document.addEventListener("change", e => { const t = e.target; if (t && t.id === "fsEta" && /^\d{4}-\d{2}-\d{2}$/.test(t.value || "")) fmPick("eta", t.value, t.dataset.id, null); });   // [web] 2026-12-07 예정일 날짜 고르기
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-fssnd], [data-fslang], [data-fsopen], [data-fssend], [data-fsack], [data-fslogout], [data-fsall], [data-fmact], [data-fmopen], [data-fmpick], [data-fsb]"); if (!t) return;
    if (t.dataset.fsall) { const v = t.dataset.fsall; tabMem.set(v === "2" ? "fsAllM" : "fsAll", v !== "0" ? OPS.ymd(Date.now()) : ""); if (v === "0") tabMem.set("fsAllM", ""); render(); window.scrollTo(0, 0); return; }   // 배정이 없는 날 전체 방 보기 · 닫기
    if (t.dataset.fmact) { fmAct(t.dataset.fmact, t.dataset.id, t); return; }
    if (t.dataset.fmopen) { fmOpen(t.dataset.fmopen, t.dataset.id); return; }
    if (t.dataset.fmpick) { fmPick(t.dataset.fmpick, t.dataset.code, t.dataset.id, t); return; }
    if (t.dataset.fsb) { st.fsB = t.dataset.fsb; t.parentNode.querySelectorAll("[data-fsb]").forEach(x => x.setAttribute("aria-pressed", String(x === t))); return; }
    if (t.dataset.fssnd) { sndSet(!Snd.on()); render(); return; }   // 2026-12-07 알림 소리 켬 · 끔(이 기기)
    if (t.dataset.fslang) { $("langBtn").click(); render(); return; }   // 머리줄 언어 단추와 같은 동작(기기에 저장)
    if (t.dataset.fsopen) { fsSheet(t.dataset.fsopen); return; }
    if (t.dataset.fssend) { fsSend(t.dataset.fskind, t.dataset.fssend, t); return; }
    if (t.dataset.fsack) { if (st.role === "FM") fmAckAll(t); else fsAckAll(t); return; }
    if (t.dataset.fslogout) { if (OPS.Auth && OPS.Auth.lock) OPS.Auth.lock(); return; }
  });
  setInterval(() => { try { if (st.store && fieldSimple() && !document.hidden && !$("dlg").open && (st.role === "FM" ? fmTasks().length : fsRows().some(x => x.s && x.s.late && !x.s.co))) render(); } catch (e) {} }, 60000);   // 레이트 시각이 지나면 저절로 풀리게

  function render() {
    rbFix();
    if (st.tab !== "svc") st.asgBoard = false;   // [web] 오늘 배정 화면은 청소·재실 안에서만
    if (pastLock()) st.asgBoard = false;   // [web] 2026-12-09 결정 96: 이틀 전 날짜에는 배정 화면 없음
    const fsOn = fieldSimple();   // [web] 2026-12-06 키핑 일반 직원 단순 화면: 머리 · 메뉴 · 미마감 줄을 숨기고(CSS body.fsimple) 오늘 내 방 목록만 그린다
    document.body.classList.toggle("fsimple", fsOn);
    if (fsOn) { st.tab = st.role === "FM" ? "work" : "svc"; if (st.today && st.rdate !== st.today) st.rdate = st.today; }
    // [web] 2026-12-02 TV 보기(머리·메뉴·알림 숨김)는 운영 상황판에서만. 켠 채로 다른 화면(청소·재실 등)으로 가면 상단 메뉴가 통째로 사라지던 문제
    if (st.tab !== "ctl" && document.body.classList.contains("ctltv")) document.body.classList.remove("ctltv");
    renderHead();
    extLinks();
    connBanner();
    const mine = t => OPS.isMgr(st.role) || (t.toDept === st.role && t.status !== "완료 대기") || (t.fromDept === st.role && t.status === "완료 대기");
    const hot = fsOn || bNeedPick() ? [] : st.tasks.filter(t => Core.isOpen(t) && t.priority === "긴급" && t.status !== "보류" && mine(t) && (!bScoped() || inBT(t, scopeB())));   // 근무 건물이 있는 직원은 그 건물 긴급만
    const a = $("alert");
    a.style.display = hot.length ? "block" : "none";
    if (hot.length && fmBandOn()) a.innerHTML = `긴급 <b>${hot.length}</b>건 <button type="button" class="btn sm" data-open="${esc(hot[0].id)}">보기</button>`;   // [web] 2026-12-07 ERR-078: 건수 + 이동만
    else a.textContent = hot.length ? `긴급 ${hot.length}건: ` + hot.slice(0, 3).map(t => (t.room ? t.room + " " : "") + t.title).join(" / ") + (hot.length > 3 ? " 외" : "") : "";
    try { paintOpenBar(); } catch (e) {}   // [web] 미마감 알림
    try { homePaint(); } catch (e) {}   // 2026-12-19 홈 단추
    const keep = document.activeElement && document.activeElement.closest && document.activeElement.closest("#newForm") ? captureForm() : null;
    const rqFocus = document.activeElement && (document.activeElement.id === "rq" || document.activeElement.id === "svq" || document.activeElement.id === "lSearch" || document.activeElement.id === "aq" || document.activeElement.id === "tpq") ? document.activeElement.id : null;
    svcSubscribe();
    const keepD = keepInputs();
    // 현황판이 바탕화면. 다른 화면은 위에 "현황판" 돌아가기 줄을 붙인다
    const tabName = (TABS.find(t => t.id === st.tab) || {}).name || "";
    // 운영판 보기 전환(308 = 가): [배치도 | 청소표 | 운영 요약] — 볼 수 있는 것만, 둘 이상일 때
    const opsV = [["board", "배치도"], ["svc", "청소표"], ["ctl", "운영 요약"]].filter(([id]) => id === "ctl" ? canCtl() : TABS.some(t => t.id === id && tabOk(t)));
    const inOps = st.tab === "board" || st.tab === "ctl" || st.tab === "svc";
    const viewSw = inOps && opsV.length > 1 ? `<div class="viewsw" role="group" aria-label="운영판 보기">${opsV.map(([id, nm]) => `<button type="button" data-tab="${id}" aria-pressed="${st.tab === id}">${nm}</button>`).join("")}</div>` : "";
    const homeBar = h1 => `<div class="backbar ccback"><button type="button" class="home" data-home="1">${CC_ICO(20)}커맨드 센터</button><h1>${h1}</h1></div>`;   // 2026-12-19 홈 = 커맨드 센터(모든 화면) · h1은 이미 이스케이프한 글
    const back = ccHome() ? (inOps ? homeBar("운영판") + (st.tab === "svc" ? "" : viewSw) : homeBar(st.tab === "work" ? workTitle() : esc(tabName)))
      : inOps && viewSw ? (st.tab === "svc" ? "" : viewSw) : st.tab === "board" || st.tab === "ctl" ? "" : `<div class="backbar"><button type="button" class="home" data-tab="board"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>운영판</button><h1>${st.tab === "work" ? workTitle() : esc(tabName)}</h1></div>`;
    const anc = anchorCapture();
    const bGate = !fsOn && bNeedPick() && st.tab !== "settings" && st.tab !== "shift";   // 2026-12-07 키핑: 근무 동 고르기 전에는 목록 대신 안내
    const cc = !fsOn && st.tab === "center" && chatOn();
    ccPaint(cc, bGate);
    $("view").innerHTML = cc ? (bGate ? "" : centerMap()) : fsOn ? fsView() : dropMsgHtml() + resvTop() + back + (bGate ? bGateView() : (st.tab === "svc" ? asgEntry() + (inOps && viewSw ? viewSw : "") : "") + incomingBar() + (st.tab === "svc" && st.asgBoard && asgUi() ? "" : deptTop()) + barSum([dutyBar(), hvBar(), noteBar(), lostBar(), lgOwnerBar()])) + (bGate ? "" : st.tab === "ctl" ? ctlView() : st.tab === "dash" ? dashView() : st.tab === "naudit" ? naView() : st.tab === "nlog" ? nlView() : st.tab === "board" ? boardView() : st.tab === "svc" ? svcView() : st.tab === "desk" ? deskView() : st.tab === "work" ? hubView() : st.tab === "tpl" ? tplView() : st.tab === "log" ? logView() : st.tab === "rooms" ? archView() : st.tab === "settings" ? settingsView() : st.tab === "shift" ? shiftView() : laterView(st.tab));
    // [web] 2026-12-17 흐름 명확화 1: "이 화면 · 지금 할 일" 줄은 작업대 맨 위(제목 줄 바로 아래, 띠들보다 위)로 — 띠는 hubView보다 먼저 그려지므로 그린 뒤 옮긴다
    if (!fsOn && st.tab === "work") { const nl = $("view").querySelector(".hub .nowl"), bb = $("view").querySelector(".backbar"); if (nl) { if (bb) bb.after(nl); else $("view").prepend(nl); } }
    // [web] 2026-12-14 UHC 디자인 기준 v1 적용 2번(결정 246 = 가 "분류 칩 → 맨 위 요약 카드"): 현황판의 분류(.cats)를 화면 맨 위(보기 전환 바로 아래)로 옮겨 요약 카드로 보인다.
    //   같은 단추(data-bf)를 그대로 옮기므로 누르면 지금처럼 그 객실만 보인다(동작 · 숫자 · 시험 선택자 그대로). 판 안에는 남기지 않는다(같은 숫자 두 번 안 보임)
    if (st.tab === "board") { const cats = $("view").querySelector(".card .cats"), sw = $("view").querySelector(".viewsw"); if (cats) { cats.classList.add("sumcards"); if (sw) sw.after(cats); else $("view").prepend(cats); } }
    if (keep) restoreForm(keep);
    if (keepD) tpkEnhance();   // [web] 2026-12-05 시간 칸을 먼저 만들어 두어야 치던 숫자와 커서를 되살릴 수 있다
    restoreInputs(keepD); st.paintRb = st.rb;
    if (keepD) document.querySelectorAll(KEEP_SEL).forEach(f => f.querySelectorAll("input.tpk").forEach(i => { const w = tpkW(i), t = w && w.querySelector(".tpkt"); if (t && t.value) tpkType(t, document.activeElement !== t); else tpkSync(i); }));   // 치던 글자(틀린 값 알림 포함)를 그대로
    if ($("rcForm")) tplPaint();   // [web] 다시 그린 뒤에도 템플릿 미리 보기 유지
    try { anchorRestore(anc); } catch (e) {}
    if (rqFocus && $(rqFocus)) { const i = $(rqFocus); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    if (st.tab === "board" && st.bMode === "plan" && !st.bf) initPlan();
    if (st.tab === "board" && st.bMode === "fp") fpTopWatch(); else fpSheetClose();
    if ($("dlg").open && st.openId) openTask(st.openId, true);
    else if ($("dlg").open && st.openRoomId) openRoom(st.openRoomId, true);
    if (st.prefill && st.tab === "work" && ($("fRoom") || $("dqNo"))) {
      if ($("fRoom")) { if ($("fBld") && st.prefill.b) $("fBld").value = st.prefill.b; $("fRoom").value = st.prefill.no; $("fTitle").focus(); }
      else { if ($("dqB") && st.prefill.b) $("dqB").value = st.prefill.b; $("dqNo").value = st.prefill.no; }
      st.prefill = null;
    }
    if (st.locked) lockView();
    else try { dutyPrompt(); } catch (e) {}
    try { ctlFit(); } catch (e) {}
    viewSave();   // [web] ERR-068 새로고침 뒤 돌아올 자리
    histSync();   // [web] ERR-068 뒤로가기 기록
  }
  // [web] 2026-12-05 ERR-068: 적던 글이 있는데 새로고침 · 닫기 · 다른 주소로 나가려 하면 브라우저가 한 번 묻는다.
  //   "적던 글" = 사람이 직접 친 글 칸 가운데, 화면에 그려진 값(저장된 값)과 달라진 칸. 찾기 칸 · 시간 숫자 칸은 뺀다(잃어도 다시 치면 되는 값).
  //   한계: 휴대폰 브라우저(특히 아이폰)는 이 물음을 띄우지 않는 경우가 있다 — 막아 주는 장치가 아니라 한 번 더 알리는 장치.
  const typedIds = new Set(), NO_WARN_ID = /^(rq|svq|lSearch|aq|tpq)$/;
  document.addEventListener("input", e => { const t = e.target; if (e.isTrusted && t && t.id) typedIds.add(t.id); }, true);
  function dirtyInput() {
    return [...document.querySelectorAll("#view textarea, #view input, #dlg[open] textarea, #dlg[open] input")].some(i => {
      if (i.tagName === "INPUT" && !/^(text|tel|url|email|number|)$/.test(i.getAttribute("type") || "")) return false;
      if (NO_WARN_ID.test(i.id) || i.classList.contains("tpkt") || i.readOnly || i.disabled) return false;
      if (i.id && !typedIds.has(i.id)) return false;
      return i.value !== i.defaultValue && i.value.trim() !== "";
    });
  }
  window.addEventListener("beforeunload", e => { if (window.OPS_LEAVING || !dirtyInput()) return; e.preventDefault(); e.returnValue = ""; });
  // 입력 중인 폼(data-keep)은 다시 그려도 값과 커서를 지킨다(다른 사람이 저장하면 화면이 다시 그려짐)
  function keepInputs() {
    const forms = document.querySelectorAll(KEEP_SEL);   // [web] 2026-12-02 청소 요청 칸도: 시간을 고른 뒤 종류를 바꾸거나 다른 기기 변경으로 다시 그려도 고른 값 유지
    if (!forms.length) return null;
    const v = {}; forms.forEach(f => f.querySelectorAll("input,select,textarea").forEach(i => { if (i.id) v[i.id] = i.type === "checkbox" ? i.checked : i.value; }));
    return { v, focus: document.activeElement && document.activeElement.id, rb: st.paintRb };
  }
  function restoreInputs(k) {
    if (!k) return;
    // [web] 2026-12-04 ERR-028: 숨긴 동 칸(근무 동 고정)은 되살리지 않는다. 보는 동을 바꾸면 불출 · 분실물의 동 칸도 새 동을 따라간다
    const moved = k.rb !== undefined && k.rb !== st.rb;
    Object.keys(k.v).forEach(id => { const i = $(id); if (!i || !i.closest(KEEP_SEL)) return; if ((i.type === "hidden" || moved) && /^(dq|lq)B$/.test(id)) return; if (i.type === "checkbox") i.checked = k.v[id]; else i.value = k.v[id]; });
    if (k.focus && $(k.focus)) { try { $(k.focus).focus(); } catch (e) {} }
  }
  function captureForm() {
    const f = id => ($(id) || {}).value;
    return { bld: f("fBld"), room: f("fRoom"), cat: f("fCat"), title: f("fTitle"), detail: f("fDetail"), focus: document.activeElement.id };
  }
  function restoreForm(k) {
    if ($("fBld") && $("fBld").type !== "hidden") $("fBld").value = k.bld || "";
    if ($("fRoom")) $("fRoom").value = k.room || "";
    if ($("fCat")) $("fCat").value = k.cat || "";
    if ($("fTitle")) $("fTitle").value = k.title || "";
    if ($("fDetail")) $("fDetail").value = k.detail || "";
    if (k.focus && $(k.focus)) $(k.focus).focus();
  }

  // ---------- 상세 ----------
  function openTask(id, refresh) {
    const t = st.tasks.find(x => x.id === id);
    const dlg = $("dlg");
    if (!t) { if (dlg.open) dlg.close(); st.openId = null; return; }
    st.openId = id; if (!refresh) { st.backRoom = st.openRoomId || st.backRoom; } st.openRoomId = null;
    const ev = st.events.filter(e => e.taskId === id).sort((a, b) => a.at - b.at);
    const acts = Core.actions(t, st.role), fo = Core.foCan(t, st.role);
    const prevCmt = refresh && $("cmtText") ? $("cmtText").value : "";
    // [web] 2026-12-09 완료 사진(결정 106): 이 창에서 끝낼 수 있을 때(진행 중인 업무의 완료 · 프론트 처리)만 사진 칸을 보인다. 요청 부서의 "완료 확인"에는 없다
    const fin = t.status === "진행 중" && acts.some(a => a.to === "완료 대기" || a.to === "완료"), phIn = (fin || fo) && phDoneN(id) < PHW_MAX;
    if (!refresh) phClear();
    if (Core.needsAck(t, st.role)) Core.ack(t, actor()).catch(() => {});
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button>${st.backRoom ? `<button type="button" class="lnk" id="backRoom">← 객실로</button>` : ""}
      <h3><span class="pri ${esc(t.priority)}">${esc(t.priority)}</span>${t.room ? (bTag(t) ? esc(bTag(t)) + " " : "") + esc(t.room) + " · " : ""}${esc(t.title)}</h3>
      <div class="meta">${esc(OPS.kindName(t.kind))}${t.category ? " · " + esc(t.category) : ""} · ${route(t)} · ${fmPlanSt(t) ? fmPlanSt(t) + (t.status === "보류" ? holdMeta(t) : "") : `<b>${esc(t.status)}</b>`}${foChip(t)} · 등록 ${esc(whoLine({ uid: t.createdUid, by: t.createdBy, role: t.createdRole || t.fromDept, at: t.createdAt }))}${t.doneAt ? " · 완료 " + esc(hm(t.doneAt)) : ""}${readChip(t, st.events) ? " · " + readChip(t, st.events) : ""}</div>
      ${t.detail ? `<div class="detail">${esc(t.detail)}</div>` : ""}${phLine(t)}${phBar()}
      ${phIn ? phPickHtml("fs", fo && !fin ? "↓ [프론트가 처리 완료]를 누르면 사진과 함께 저장합니다" : "↓ 완료 단추를 누르면 사진과 함께 저장합니다") : ""}
      <div class="acts">${(fo ? `<button type="button" class="btn main" data-fodone="${esc(t.id)}">프론트가 처리 완료</button>` : "") + acts.map((a, i) => `<button type="button" class="btn ${i === 0 && !fo ? "main" : ""}" data-act="${esc(a.to)}" data-id="${esc(t.id)}">${esc(fmWord(t, a.label))}</button>`).join("") || `<span class="sub">${esc(OPS.deptName(st.role))} 역할에서 할 수 있는 동작이 없습니다.</span>`}</div>
      ${fo ? `<p class="sub hint fohint">${esc(OPS.deptName(t.toDept))}${iGa(OPS.deptName(t.toDept))} 없는 시간에 프론트가 직접 해결했을 때만 누릅니다. 누르면 이 업무가 끝나고 ${esc(OPS.deptName(t.toDept))} 화면에 「프론트 처리」로 남습니다.</p>` : ""}
      <form class="cmt" id="cmtForm"><input id="cmtText" placeholder="댓글·조치 내용" maxlength="1000" aria-label="댓글"><button class="btn" type="submit">남기기</button></form>
      <ol class="tl">${ev.map(e => `<li><b>${esc(e.action)}</b>${e.field ? ` ${esc(e.field)}: ${esc(e.from)} → ${esc(e.to)}` : e.to && e.action !== "댓글" ? ` <span class="w">${esc(e.from ? e.from + " → " : "")}${esc(e.to)}</span>` : ""}${e.note ? `<br>${esc(e.note)}` : ""}<br><span class="w">${esc(whoLine(e))}</span></li>`).join("")}</ol>`;
    if (prevCmt) $("cmtText").value = prevCmt;
    if (phIn) phPickShow();
    mineSlot($("dlgBody"), { doc_id: t.id }, "이 업무 — 최근 내 기록");   // [web] 2026-12-08 (0039 · 0047)
    if (!dlg.open) dlg.showModal();
  }

  // ---------- [web] 처음 쓰는 분: 부서별 3장 안내 + 용어집. 이 기기에서 그 부서로 처음 들어올 때 한 번 뜬다 ----------
  const GUIDE = {
    FO: [["운영판에서 오늘 보기", "위 분류(퇴실·입실 예정·공실·청소 중…)를 누르면 그 객실만 봅니다. 객실 칸을 누르면 퇴실 완료·업무 등록을 바로 합니다."],
      ["재실 요청은 청소·재실에서", "청소표 메모에 시간이 있으면 자동으로 들어옵니다. 나머지는 \"여러 실 한꺼번에 입력\"으로 같은 시간대를 한 번에 저장하고, 호수 검색으로 바로 찾습니다."],
      ["위 \"미마감\" 줄을 0으로", "VIP·답할 것·입실 준비 안 됨처럼 우리 부서가 아직 안 끝낸 것이 계속 보입니다. 누르면 그 객실로 갑니다."]],
    HK: [["내 이름 고르기", "청소·재실 첫 줄에서 내 이름을 고르면 청소표 담당 칸에 적힌 내 방만 보입니다."],
      ["청소 시작 → 청소 끝 → 인스펙 완료", "깜빡이는 줄은 새로 온 것입니다. 시작을 누르면 확인도 같이 남습니다. VIP 객실은 부서장 인스펙 뒤에 입실 가능이 됩니다."],
      ["고장·분실물은 객실에서", "객실을 열어 업무를 등록하면 시설로 바로 갑니다. 분실물은 보관함 「분실물」에 호수로 남깁니다."]],
    FM: [["처리 대기가 첫 화면", "시설로 온 업무가 긴급·오래된 순으로 있습니다. 시작 → 완료 보고를 누르면 보낸 부서가 확인합니다."],
      ["오늘 입실 객실 먼저", "위 미마감 줄의 \"오늘 입실 객실 하자\"가 가장 급합니다. 손님이 들어오기 전에 끝내야 합니다."],
      ["못 끝내면 이유 남기기", "부품 대기 등은 [조치 불가]로 두고 이유를 고릅니다. 다음 근무자가 이어 받습니다."]],
    MG: [["운영판·통계", "분류 숫자와 미마감 줄로 전체를 봅니다. 통계는 메뉴에 있습니다."],
      ["담당별 진행", "청소·재실 위 카드에서 누가 몇 실 남았는지, 밀린 사람이 누구인지 봅니다. 담당 바꾸기도 여기서 합니다."],
      ["인수인계", "근무를 마칠 때 근무 끝을 누르면 남은 내 일과 메모가 다음 근무자에게 인수인계됩니다. 받았는지는 인수인계 기록에서 봅니다."]]
  };
  const TERMS = [["퇴실→입실", "오늘 퇴실하고 같은 날 다른 손님이 들어오는 객실(당일 입실). 가장 먼저 준비합니다."], ["재실(연박)", "어제도 오늘도 묵는 손님. 요청 시간대에 청소합니다."], ["청소 X", "손님이 청소를 원하지 않음. 키핑 할 일에서 빠집니다."],
    ["퇴실 청소 · 전체재실 · 재실청소", "청소표와 같은 색입니다. 퇴실 청소(청소표의 객실청소)는 퇴실한 객실, 전체재실은 재실 객실을 침구까지 전체, 재실청소는 재실 객실의 쓰레기·수건·정리."], ["7일 점검", "요청이 없어도 7일째마다 하는 전체재실. 프론트와 시간을 맞춥니다."], ["인스펙 대기", "청소는 끝났고 확인(인스펙)만 남은 객실."],
    ["인스펙", "청소 뒤 부서장·관리자가 객실 상태를 확인하는 것. VIP 객실은 이게 끝나야 입실 가능."], ["입실 가능", "인스펙까지 끝나 손님을 받을 수 있는 객실."], ["우선 준비", "입실 시각을 걸어 키핑 목록 맨 위로 올리는 것."],
    ["불출", "수건·어메니티 등을 객실로 갖다 드리는 요청."], ["미마감", "우리 부서가 아직 끝내지 않은 일. 화면 위 줄에 계속 보입니다."], ["인수인계", "근무 끝을 누르면 남은 내 일과 메모를 다음 근무자에게 넘깁니다. 다음 근무자가 근무 시작 때 [확인했습니다]를 누르면 받은 사람이 남습니다."],
    ["비판매", "창고·판매불가·기숙사 등 손님을 받지 않는 객실."], ["처리 대기 · 보관함", "처리 대기는 지금 할 일, 보관함은 끝난 일과 지난 기록."], ["어제 미완료", "어제 퇴실 완료 뒤 입실 가능까지 못 간 객실."]];
  function guideView(tab) {
    const r = st.role === "MN" ? "MG" : st.role, cards = GUIDE[r] || GUIDE.FO;
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="닫기">×</button><h3>처음 쓰는 분 · ${esc(OPS.deptName(st.role))}</h3>
      <div class="seg2" role="group" aria-label="안내"><button type="button" data-guide="start" aria-pressed="${tab !== "terms"}">시작 안내</button><button type="button" data-guide="terms" aria-pressed="${tab === "terms"}">용어집</button></div>
      ${tab === "terms" ? `<dl class="terms">${TERMS.map(t => t.map(v => v.replace(/7일/g, (+OPS.CTX.forceDays || 7) + "일"))).map(t => `<div><dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd></div>`).join("")}<div><dt>칸 아래 띠(청소 단계)</dt><dd>${Object.keys(CS).map(k => `<span class="lgc cs-${k}"><b>${CS[k][0]}</b>${esc(CS[k][1])}</span>`).join(" ")}</dd></div></dl>`
        : `<ol class="gsteps">${cards.map(c => `<li><b>${esc(c[0])}</b><span>${esc(c[1])}</span></li>`).join("")}</ol><p class="sub">이 안내는 메뉴의 "처음 쓰는 분 · 용어집"에서 다시 볼 수 있습니다. 반복되는 설명 글은 메뉴의 "안내 문구 숨기기"로 숨길 수 있습니다.</p>`}
      <div class="acts"><button type="button" class="btn main" id="dlgX">알겠습니다</button></div>`;
    if (!$("dlg").open) $("dlg").showModal();
  }
  function guideOnce() { const k = "guided:" + st.role; if (st.locked || mem.get(k, "") === "1") return; mem.set(k, "1"); setTimeout(() => { if (!$("dlg").open) guideView("start"); }, 300); }
  document.addEventListener("click", e => {
    if (e.target.closest("#guideBtn")) { drawer(false); guideView("start"); return; }
    const g = e.target.closest("[data-guide]"); if (g) guideView(g.dataset.guide);
  });

  // ---------- [web] 2026-12-07 업무 검색 1차(AI 없음, 대표 결정 12-07): "무엇을 찾나요?" — 낱말로 화면을 찾아 바로 간다 ----------
  //   낱말 사전 · 찾기 계산은 js/search.js 한 곳(OPS.Search). 여기는 그리기 · 권한 거르기 · 이동만 한다. 서버 호출 없음.
  //   권한: 메뉴는 tabOk 그대로(안 보이는 메뉴는 결과에도 없다) · 야간 검수는 지금 옆 메뉴(#extLinks)에 그려진 링크만. 새 권한 규칙은 없다.
  //   적은 글자는 어디에도 남기지 않는다(손님 이름이 섞일 수 있다). "최근에 찾은 것"은 연 항목의 id만, 이 창(sessionStorage)에, 계정 · 부서별 칸으로 — 잠금 · 로그아웃 때 지운다.
  //   누름: 단추 1 + 결과 1 = 2번(글자 입력 제외). 머리 줄이 없는 현장 단순 화면(fsimple) · 잠금 화면에는 없다.
  //   익명 집계(DB 규칙 0037, 2026-12-07 대표 결정 — 낱말 · 건수 · 찾았는지, 누가 물었는지는 남기지 않음)는 아직 없다. 붙일 자리 = findGo(찾음) · 찾기 창을 닫을 때 결과를 누르지 않았으면(못 찾음). 그때까지 서버 호출 0.
  const FS = OPS.Search;
  const findU = () => FS.UI[mem.get("lang", "ko") === "en" ? "en" : "ko"];
  const findExt = id => { const b = $("extLinks"); return b && !b.hidden ? b.querySelector("a#" + id) : null; };
  const findOk = e => { const to = e.to; if (!tabOk(e)) return false; if (to.ext) return !!findExt(to.ext); if (to.guide) return true; const t = TABS.find(x => x.id === to.tab); return !!t && !t.hidden && !t.later && tabOk(t); };
  const findKey = () => "ops.find:" + (OPS.Auth && OPS.Auth.uid ? OPS.Auth.uid : "local:" + ($("myName").value.trim() || "-")) + ":" + st.role;
  const findIds = () => { try { const a = JSON.parse(sessionStorage.getItem(findKey()) || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string") : []; } catch (e) { return []; } };
  const findRemember = id => { try { sessionStorage.setItem(findKey(), JSON.stringify([id].concat(findIds().filter(x => x !== id)).slice(0, 5))); } catch (e) {} };
  function findForget() { try { Object.keys(sessionStorage).filter(k => k.indexOf("ops.find:") === 0).forEach(k => sessionStorage.removeItem(k)); } catch (e) {} }
  // 2026-12-08 호수 + 날짜 + 업무 종류(대표 결정 83): "10월 7일 518호 분실물" → 그 조건으로 거른 목록을 바로 연다. 풀이는 js/search.js parse 한 곳.
  //   가는 곳: 분실물 = 보관함 「분실물」의 보관 중 목록(찾기 칸 + 발견일) · 시설 수리 = 보관함 수리(찾기 칸 + 하루만 보기) · 청소 = 청소·재실의 그날 화면(호수 검색).
  //   호수 · 날짜는 그 화면의 거르기 값으로만 쓴다(이 탭의 메모리). "최근에 찾은 것"에는 남기지 않는다(적은 글자를 남기지 않는 규칙 그대로). 서버 호출 없음.
  const findRecOk = e => { const t = TABS.find(x => x.id === e.to.tab); return !!t && !t.hidden && !t.later && tabOk(t); };
  // 2026-12-09 호수 + 기록 · 이력 · 히스토리(또는 호수만) → 그 방의 「객실 이력」을 바로 연다(결정 38 · 83). 같은 호수가 두 동에 있으면 동마다 한 줄.
  //   여는 것은 이력만 있는 창(rhDlg) — 객실 창을 열면 예약자 정보(0028)를 읽게 되어 조회 기록이 남는다. 이력만 볼 때는 읽지 않는다. 없는 호수는 줄을 내지 않는다.
  const findHist = p => { if (!p.hist) return []; const M = boardM(), R = M && M !== DEMO ? M.rooms : {}; return Object.keys(R).filter(id => String(R[id].no) === p.room).slice(0, 4); };
  const findHistRow = id => { const U = findU(), en = U === FS.UI.en, r = boardM().rooms[id], bd = multiB() && r.building ? (en ? OPS.I18n.tr(r.building) : r.building) + " " : "";
    return `<button type="button" class="findi findrec" data-findroom="${esc(id)}" data-noi18n><b>${esc(bd + (en ? "Room " + r.no : r.no + "호") + " · " + U.hist)}</b><small>${esc(U.histSub)}</small></button>`; };
  function findHistGo(id) {
    const q = $("findQ"); if (!q || !findHist(findRecs(q.value).p).includes(id)) return;
    st.rhRoom = null; rhDlg(id, { click: true });   // 찾기 창 자리에 그 방의 이력 창이 열린다(창 제목 = 동 · 호수 — 무엇이 열렸는지 그 자리에서 보인다)
  }
  const findRecs = q => { const T = OPS.ymd(Date.now()), p = FS.parse(q, T); return { p, T, list: p.recs.map(FS.recById).filter(e => e && findRecOk(e)) }; };
  const findRecRow = (e, p, T) => { const en = findU() === FS.UI.en, t = TABS.find(x => x.id === e.to.tab); return `<button type="button" class="findi findrec" data-findrec="${esc(e.id)}" data-noi18n><b>${esc(FS.recTitle(e, p, en, T))}</b><small>${esc(FS.where(e, en, t ? t.name : ""))} · ${esc(findU().filt)}</small></button>`; };
  function findRecGo(id) {
    const q = $("findQ"), e = FS.recById(id); if (!q || !e || !findRecOk(e)) return;
    const { p, T } = findRecs(q.value); if (!p.recs.includes(id)) return;
    const U = findU(), en = U === FS.UI.en, md = p.date ? mdTxt(p.date) : "", rm = p.room ? (en ? "Room " + p.room : p.room + "호") : "";
    if (id === "rec-clean" && p.date && p.date !== T && !dayDoc(p.date)) { toast(md + " " + U.noDay, "hot"); return; }   // 그날 예약표 기록이 없으면 청소 화면을 그릴 수 없다(OPS를 쓰기 전 날짜 — 한계를 그대로 알린다)
    if ($("dlg").open) $("dlg").close();
    st.tab = e.to.tab; st.bf = "";
    if (id === "rec-lost") { st.ak = "lost"; st.lq = p.room; st.ld = p.date; }
    else if (id === "rec-repair") { st.ak = "repair"; st.as = "all"; st.ac = ""; st.aq = p.room; st.ad = p.date; st.aMore = false; if (p.date || p.room) st.ap = "all"; }
    else if (id === "rec-clean") { st.rdate = p.date || T; st.svq = p.room; st.asgBoard = false; st.asgWho = ""; }
    render(); toTop(); findAt(e.to.at);
    toast("✓ " + [rm, md].filter(Boolean).join(" · ") + " " + U.filtOk, "ok");   // 누른 뒤 한 줄(원칙 6): 무엇으로 걸렀는지
  }
  const findRow = e => { const en = findU() === FS.UI.en, t = TABS.find(x => x.id === e.to.tab); return `<button type="button" class="findi" data-find="${esc(e.id)}" data-noi18n><b>${esc(en ? e.en : e.ko)}</b><small>${esc(FS.where(e, en, t ? t.name : ""))}</small></button>`; };
  function findPaint() {
    const box = $("findList"), q = $("findQ"); if (!box || !q) return;
    const U = findU(), head = t => `<p class="findh" data-noi18n>${esc(t)}</p>`;
    if (FS.norm(q.value)) {
      const rc = findRecs(q.value), R = FS.find(q.value, { ok: findOk, max: Math.max(3, 6 - rc.list.length) });   // 걸러서 여는 줄이 먼저(호수 · 날짜를 적었을 때만 생긴다)
      const H = findHist(rc.p).map(findHistRow).join(""), recs = rc.list.map(e => findRecRow(e, rc.p, rc.T)).join(""), rest = (H ? R.filter(e => e.id !== "roomhist") : R).map(findRow).join("");   // 그 방 이력 줄이 있으면 "현황판에서 객실 누르기" 안내 줄은 뺀다
      const noRoom = rc.p.histTop && !H && boardM() !== DEMO ? `<p class="findh" data-noi18n>${esc((U === FS.UI.en ? "Room " + rc.p.room : rc.p.room + "호") + " · " + U.noRoom)}</p>` : "";   // "(호수) 기록"인데 그런 호수가 없으면 그렇다고 알린다(아래에는 기존 찾기 결과)
      box.innerHTML = H || recs || rest ? noRoom + (rc.p.histTop ? H + recs : recs + H) + rest : noRoom || `<p class="findnone" data-noi18n>${esc(U.none)}</p>`; return;
    }
    const rec = findIds().map(FS.byId).filter(e => e && findOk(e)).slice(0, 5);   // 지금 부서가 볼 수 없게 된 것은 뺀다
    const com = (FS.COMMON[st.role] || FS.COMMON.FO).map(FS.byId).filter(e => e && findOk(e) && !rec.includes(e)).slice(0, 6);
    box.innerHTML = (rec.length ? head(U.recent) + rec.map(findRow).join("") : "") + (com.length ? head(U.common) + com.map(findRow).join("") : "");
  }
  function findView() {
    if (!FS || st.locked) return;
    const U = findU();
    $("dlgBody").innerHTML = `<button type="button" class="x" id="dlgX" aria-label="${esc(U.close)}" data-noi18n>×</button><h3 id="findH" data-noi18n>${esc(U.title)}</h3>
      <input type="search" id="findQ" class="findq" placeholder="${esc(U.ph)}" aria-labelledby="findH" aria-controls="findList" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="60" autofocus data-noi18n>
      <div class="findl" id="findList"></div><p class="sub findnote" data-noi18n>${esc(U.note)}</p>`;
    findPaint();
    if (!$("dlg").open) $("dlg").showModal();
    $("findQ").focus();
  }
  function findGo(id) {
    const e = FS.byId(id); if (!e || !findOk(e)) return;
    const to = e.to;
    findRemember(e.id);   // 연 항목의 id만(적은 글자는 남기지 않는다)
    if (to.guide) { guideView(to.guide); return; }
    // 야간 검수: 옆 메뉴의 그 링크를 그대로 누른다. 창은 닫지 않는다 — 닫으면 뒤로가기 기록 정리(histSync의 한 칸 물리기)가 이 이동을 끊는다. 적은 글자만 지운다
    if (to.ext) { const a = findExt(to.ext); if (a) { if ($("findQ")) $("findQ").value = ""; a.click(); } return; }
    if ($("dlg").open) $("dlg").close();
    st.tab = to.tab; st.bf = to.bf || "";
    if (to.ak) { st.ak = to.ak; st.as = "all"; st.ac = ""; }   // 보관함 종류([data-ak]와 같게)
    if (to.send && sendTypes().some(x => x.id === to.send)) { st.sendType = to.send; st.sendPicked = true; st.formTo = null; st.fMsg = ""; st.dMsg = ""; }   // 작업대 "보내기" 종류(이 부서가 보낼 수 있는 것만)
    if (to.nl) { st.nl.kind = to.nl; st.nl.msg = ""; }   // 야간 기록 종류
    render(); toTop(); findAt(to.at);
  }
  // [web] 2026-12-12 대표 검수 ⑥ "pc 프론트에서 화면이 전환되진않음 검색할시 상단 고정": 분실물은 「재고·분실물」 맨 아래 칸이라
  //   메뉴는 바뀌어도 화면 맨 위(수건 재고)만 보여 바뀌지 않은 것처럼 보였다 → 찾은 칸(to.at)으로 내려 주고 잠깐 테두리로 표시한다
  function findAt(id) {
    if (!id) return;
    const go = () => { const el = $(id); if (!el) return; try { el.scrollIntoView({ block: "start", behavior: "instant" }); } catch (e) { el.scrollIntoView(); }
      el.classList.add("findhit"); setTimeout(() => { if (el.isConnected) el.classList.remove("findhit"); }, 2200); };
    requestAnimationFrame(go);
  }
  // 머리 단추 자리 = 밝기 단추 바로 왼쪽. 휴대폰에서는 내 계정 묶음(.me)이 메뉴 서랍으로 들어가므로(placeMe), 밝기 단추가 머리 줄에 없으면 머리 줄 오른쪽 끝에 남긴다
  function placeFind() {
    const f = $("findBtn"), tb = $("themeBtn"), top = document.querySelector(".top"); if (!f || !top) return;
    f.hidden = !FS;
    const U = FS ? findU() : null; if (U) { f.setAttribute("aria-label", U.title); f.title = U.title; const s = f.querySelector("span"); if (s) s.textContent = U.btn; }
    if (tb && (tb.parentNode === top || innerWidth > 600)) { if (f.nextElementSibling !== tb) tb.parentNode.insertBefore(f, tb); }
    else if (f.parentNode !== top) top.appendChild(f);
  }
  document.addEventListener("click", e => {
    if (e.target.closest("#findBtn")) { if (document.body.classList.contains("drawer")) drawer(false); findView(); return; }
    const f = e.target.closest("[data-find]"); if (f) { findGo(f.dataset.find); return; }
    const fh = e.target.closest("[data-findroom]"); if (fh) { findHistGo(fh.dataset.findroom); return; }
    const fr = e.target.closest("[data-findrec]"); if (fr) findRecGo(fr.dataset.findrec);
  });
  document.addEventListener("input", e => { if (e.target.id === "findQ") findPaint(); });
  document.addEventListener("keydown", e => {   // Enter = 첫 결과 열기(한글 조합 중 Enter는 글자 확정이므로 건너뛴다)
    if (e.key !== "Enter" || e.target.id !== "findQ" || e.isComposing || e.keyCode === 229 || !FS.norm(e.target.value)) return;
    e.preventDefault(); const b = document.querySelector("#findList [data-find], #findList [data-findrec], #findList [data-findroom]"); if (b) { if (b.dataset.findroom) findHistGo(b.dataset.findroom); else if (b.dataset.findrec) findRecGo(b.dataset.findrec); else findGo(b.dataset.find); }
  });

  // ---------- 동작 ----------
  async function doMove(id, to, btn) {
    const t = st.tasks.find(x => x.id === id);
    if (!t) return;
    if (to === "보류" && t.toDept === "FM") { fmOpen("hold", id); return; }   // [web] 2026-12-07 시설 작업대 보강: 시설 업무 보류는 이유(부품 대기면 예정일)를 고른다
    if (btn) btn.disabled = true;
    const ph = (to === "완료 대기" || to === "완료") && t.status === "진행 중" && st.openId === id && $("dlg").open ? st.fsPhoto : null;   // [web] 2026-12-09 완료 사진: 업무 창에서 고른 사진만(카드의 빠른 단추는 사진 없이)
    try {
      await Core.move(t, to, actor());
      const okMsg = `✓ ${t.room ? t.room + "호 " : ""}${t.title} → ${to}${to === "취소" ? "" : " — 저장됨"}`;
      toast(okMsg, "ok");
      if (ph) { const r = await phAttachW("t", id, ph, (t.room ? t.room + " " : "") + t.title); phClear(); if (st.openId === id && $("dlg").open) openTask(id, true); toast(okMsg + phSaid(r), r === false ? "" : "ok"); }
      await oooOffer(t, to);
    }
    catch (e) { flash(e.message); }
    finally { if (btn) btn.disabled = false; }
  }
  // [web] 3단계-4 시설 업무 완료 보고 때 그 객실이 판매 중지면 해제를 제안(보통 완료 · 프론트 처리 완료가 함께 씀)
  async function oooOffer(t, to) {
    const rid = t.roomId || OPS.Rooms.resolve(t, boardM());
    if ((to === "완료 대기" || to === "완료") && t.toDept === "FM" && rid && oooOf(rid) && canOoo()) {
      const r = boardM().rooms[rid] || {};
      if (confirm(`${r.no || ""}호는 판매 중지(OOO) 중입니다.\n사유: ${oooOf(rid).why}\n\n이 업무가 끝났으니 판매 중지를 해제할까요?`)) { await oooSet(rid, false, "시설 업무 완료: " + t.title); flash(`${r.no || ""}호 판매 중지 해제`); }
    }
  }
  // ---------- [web] 2026-12-05 ERR-068 ② 휴대폰 뒤로가기 ----------
  // 뒤로가기 = 열린 창(객실 상세 · 업무 · 대화 상자) 닫기 → 왼쪽 메뉴 닫기 → 이전 메뉴 → 첫 화면에서는 "한 번 더 누르면 나갑니다"(2초 안에 다시 눌러야 나감).
  // 브라우저 기록 한 칸 = 보던 모습 하나({메뉴, 창 열림, 왼쪽 메뉴 열림}). 주소(#부서)는 건드리지 않는다.
  //   · 맨 아래 칸 = "나가기 확인" 칸. 그 위에 보던 모습을 쌓는다. 첫 누름 전에는 쌓지 않는다(크롬은 누름 없이 쌓은 칸을 뒤로가기에서 건너뛴다).
  //   · 누른 직후의 변화만 새 칸으로 쌓고, 누름 없이 바뀐 모습(다른 기기 변경 · 자동 이동)은 지금 칸을 고쳐 쓴다.
  //   · 창을 화면에서 닫으면(닫기 단추 · Esc · 바깥 누름) 그 창의 칸을 스스로 한 칸 물린다.
  const HIST = { on: (() => { try { return typeof history.pushState === "function" && typeof history.replaceState === "function"; } catch (e) { return false; } })(),
    ready: false, boot: false, n: 0, last: null, baseT: "", pop: false, skip: 0, dirty: false, fwd: false, exitT: 0, skipT: 0 };
  // 2026-12-12 대표 지시(Ops 5기 02:4x UTC "모든 페이지에 뒤로가기 반영되어야해 …"): 단순 화면의 [전체 방 보기](fa)도 한 칸 — 뒤로가기 = 내 방 목록으로
  // 2026-12-12 대표 검수 ⑦(Ops 5기 진행 지시): 「감사 로그」 · 「직원·권한」 패널(web/auditlog.js · web/staff.js의 .sp)도 창처럼 한 칸 — 뒤로가기 = 패널 닫기
  const spOpen = () => document.querySelector("body > .sp:not([hidden])");
  const histNow = () => ({ t: st.tab, dlg: !!($("dlg") && $("dlg").open), dr: document.body.classList.contains("drawer"), fa: !!(fieldSimple() && (fsAllOn() || fsAllMOn())), sp: !!spOpen() });
  const histKey = v => v ? v.t + (v.dlg ? "|d" : "") + (v.dr ? "|m" : "") + (v.fa ? "|a" : "") + (v.sp ? "|p" : "") : "";
  const histOv = v => !!(v && (v.dlg || v.dr || v.sp));
  function spClose() { const p = spOpen(); if (!p) return false; const x = p.querySelector('[data-sp="close"], [data-al="close"]'); if (x) x.click(); else p.hidden = true; return true; }
  const histAct = () => { try { return !navigator.userActivation || navigator.userActivation.isActive; } catch (e) { return true; } };
  const histMine = s => !!(s && s.ops === 1);
  function histPut(push, v, i, ov) { const s = Object.assign({ ops: 1, i, ov: !!ov }, v); try { if (push) history.pushState(s, ""); else history.replaceState(s, ""); } catch (e) {} HIST.n = i; if (i === 1 && v.t) HIST.baseT = v.t; }
  { let c = null; try { c = history.state; } catch (e) {} if (HIST.on && histMine(c) && !c.guard) { HIST.ready = true; HIST.boot = true; HIST.n = c.i || 1; } }   // 새로고침: 쌓아 둔 기록 위에서 이어 간다
  function histArm() {   // 첫 누름: "나가기 확인" 칸 위에 지금 모습을 한 칸 쌓는다
    if (!HIST.on || HIST.ready || st.locked) return;
    const cur = history.state;
    if (!(histMine(cur) && cur.guard)) histPut(false, { guard: true }, 0);
    HIST.last = histNow(); histPut(true, HIST.last, 1, histOv(HIST.last)); HIST.ready = true;
  }
  ["pointerup", "keydown", "click"].forEach(ev => document.addEventListener(ev, e => { if (e.isTrusted) histArm(); }, true));
  function histBackOne() {
    HIST.skip++; clearTimeout(HIST.skipT);
    HIST.skipT = setTimeout(() => { if (HIST.skip) { HIST.skip = 0; HIST.dirty = false; HIST.last = null; histSync(); } }, 800);   // 물리기가 끝났다는 신호가 안 오면 풀어 준다
    try { history.back(); } catch (e) { HIST.skip = 0; }
  }
  function histFwdOne() {   // "나가기 확인" 칸 → 첫 화면 칸으로. 도착하면 histSync가 지금 모습을 그 위에 맞춘다
    HIST.skip++; HIST.dirty = true; clearTimeout(HIST.skipT);
    HIST.skipT = setTimeout(() => { if (HIST.skip) { HIST.skip = 0; HIST.dirty = false; HIST.last = null; histSync(); } }, 800);
    try { history.forward(); } catch (e) { HIST.skip = 0; HIST.dirty = false; }
  }
  function histSync() {
    if (!HIST.on || st.locked) return;
    let cur = null; try { cur = history.state; } catch (e) { return; }
    const v = histNow(), k = histKey(v);
    if (!HIST.ready) { if (!(histMine(cur) && cur.guard)) histPut(false, { guard: true }, 0); HIST.last = v; return; }
    if (HIST.pop) return;
    if (HIST.skip) { HIST.dirty = true; return; }
    if (HIST.boot) { HIST.boot = false; HIST.last = v; histPut(false, v, HIST.n, false); return; }
    if (histMine(cur) && cur.guard) {   // "나가기 확인" 칸에 서 있는 2초 사이에 메뉴를 누르면 그 위에 새로 쌓는다
      if (k !== histKey(HIST.last) && histAct()) { clearTimeout(HIST.exitT); histFwdOne(); }
      return;
    }
    if (!histMine(cur)) { HIST.last = v; histPut(false, v, HIST.n || 1, false); return; }   // 표식이 지워진 칸(주소만 바뀐 경우) → 다시 적는다
    const was = HIST.last || v;
    if (k === histKey(was)) return;
    HIST.last = v;
    if (histOv(was) && !histOv(v) && v.t === was.t && cur.ov) { histBackOne(); return; }   // 창만 닫힘 → 그 창의 칸을 물린다
    if (histOv(was) || !histAct()) { histPut(false, v, HIST.n, cur.ov && histOv(v)); return; }   // 창을 닫으며 메뉴를 옮김 · 누름 없이 바뀜 → 지금 칸을 고쳐 쓴다
    histPut(true, v, HIST.n + 1, histOv(v));   // 메뉴를 옮김 · 창을 엶 → 새 칸
  }
  window.addEventListener("popstate", e => {
    if (!HIST.on) return;
    const s = e.state;
    if (HIST.skip) {   // 창을 화면에서 닫아 스스로 한 칸 물린 것 — 화면은 이미 그 모습
      HIST.skip--; if (histMine(s) && !s.guard) HIST.n = s.i;
      if (!HIST.skip) { clearTimeout(HIST.skipT); if (HIST.dirty) { HIST.dirty = false; histSync(); } }
      return;
    }
    if (!histMine(s) || st.locked) return;
    if (s.guard) {
      HIST.n = 0; clearTimeout(HIST.exitT);
      // 브라우저가 가운데 칸을 건너뛰어(크롬: 누름 없이 쌓인 칸) 창이 열린 채 · 다른 메뉴인 채 맨 아래까지 온 경우: 나가기 안내가 아니라 첫 화면으로 되돌린다
      const d0 = $("dlg"), ov0 = !!(d0 && d0.open) || document.body.classList.contains("drawer") || !!spOpen(), base = HIST.baseT;
      const tabOff = !!base && base !== st.tab && TABS.some(t => t.id === base && tabOk(t));
      if (ov0 || tabOff) {
        HIST.pop = true;
        try { if (d0 && d0.open) d0.close(); spClose(); if (document.body.classList.contains("drawer")) drawer(false); if (tabOff) { st.tab = base; st.bf = ""; render(); toTop(); } } finally { HIST.pop = false; }
        HIST.last = histNow(); HIST.fwd = true; try { history.forward(); } catch (x) { HIST.fwd = false; }
        return;
      }
      toast("한 번 더 누르면 나갑니다");
      HIST.exitT = setTimeout(() => { let c = null; try { c = history.state; } catch (x) {} if (histMine(c) && c.guard) { HIST.fwd = true; try { history.forward(); } catch (x) { HIST.fwd = false; } } }, 2000);
      return;
    }
    clearTimeout(HIST.exitT);
    const dir = s.i < HIST.n ? -1 : 1, fwd = HIST.fwd; HIST.fwd = false; HIST.n = s.i;
    let changed = false; HIST.pop = true;
    try {
      const d = $("dlg");
      if (d && d.open && !s.dlg) { d.close(); changed = true; }
      if (!s.sp && spClose()) changed = true;   // 패널(감사 로그 · 직원·권한) 닫기
      if (document.body.classList.contains("drawer") && !s.dr) { drawer(false); changed = true; }
      if (s.t !== st.tab && TABS.some(t => t.id === s.t && tabOk(t))) { st.tab = s.t; st.bf = ""; changed = true; render(); toTop(); }   // 볼 수 없는 메뉴가 적힌 칸은 건너뛴다
      if (fieldSimple() && !!s.fa !== (fsAllOn() || fsAllMOn())) { if (s.fa) tabMem.set(fsScope().L.length && !fsAllOn() ? "fsAllM" : "fsAll", OPS.ymd(Date.now())); else { tabMem.set("fsAll", ""); tabMem.set("fsAllM", ""); } changed = true; render(); toTop(); }   // [전체 방 보기] 열기 · 닫기
    } finally { HIST.pop = false; }
    HIST.last = histNow(); histPut(false, HIST.last, s.i, s.ov && histOv(HIST.last));
    if (!changed && !fwd) { try { history.go(dir); } catch (x) {} }   // 바뀔 것이 없는 낡은 칸(다시 열 수 없는 창 등)은 한 칸 더
  });
  try { if ($("dlg")) new MutationObserver(() => histSync()).observe($("dlg"), { attributes: true, attributeFilter: ["open"] }); } catch (e) {}
  try {   // 패널이 열리고 닫힐 때(⑦): 패널은 body 바로 아래에 붙고(childList) hidden으로 열고 닫는다
    const isSp = n => !!(n && n.classList && n.classList.contains("sp"));
    new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(isSp))) histSync(); }).observe(document.body, { childList: true });
    new MutationObserver(ms => { if (ms.some(m => isSp(m.target))) histSync(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  } catch (e) {}

  function flash(text, keep) {
    const a = $("alert");
    a.style.display = "block"; setTxt(a, text, keep);
    setTimeout(render, 3500);
    const hotMsg = /다른 사람이 (방금|먼저)/.test(text);   // [web] 동시 누름으로 저장 안 됨 → 눈에 띄게
    const errish = isErrText(text), recent = Date.now() - uClick.at < 3000;
    if (saveFail && Date.now() - saveFail.at < 2500 && errish) toast(text, "hot", keep);   // 2026-12-07 ERR-050 저장 실패는 누른 지 오래됐어도(응답을 오래 기다린 뒤) 사라지지 않는 알림으로
    else if (hotMsg || recent || window.scrollY > 120 || ($("dlg") && $("dlg").open)) toast(text, hotMsg || (recent && errish) ? "hot" : recent ? "ok" : "", keep);   // [web] 2026-12-02 누른 직후면 늘 아래에도   // 스크롤해 있거나 창이 열려 있으면 위 알림이 안 보이므로 아래에도
  }

  // 부서·메뉴를 바꾸면 새 화면의 맨 위에서 시작한다(이전 화면의 스크롤 위치를 끌고 오지 않음)
  function toTop() {
    try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); }
    const v = $("view"); if (v) v.scrollTop = 0;
  }
  // 사이드바가 머리 바로 아래 붙도록 머리 높이를 잰다(글자 크게·줄바꿈에 따라 바뀜)
  // [web] 2026-12-14 UI 다듬기 v3.76 ①: 머리줄이 두 줄 이상(좁은 창 · Safari 확대 · 가+ · English)이면 따라오지 않게(html.hd-tall, web/web.css) — 붙은 머리줄 + 미마감 띠가 화면을 20~30% 덮던 것.
  //   --stk = 지금 화면 위에 붙어 있는 높이(머리줄 · 미마감 띠) → html scroll-padding-top(화면 안 이동이 그 밑으로 숨지 않게)
  function fitHead() {
    const hd = document.querySelector("header"), R = document.documentElement; if (!hd) return;
    const top = hd.querySelector(".top"), h = hd.getBoundingClientRect().height;
    const tall = innerWidth > 600 && !!top && (() => { const T = top.getBoundingClientRect().top; return [...top.children].some(c => { const r = c.getBoundingClientRect(); return r.height > 0 && r.top - T > 30; }); })();
    R.classList.toggle("hd-tall", tall);
    R.style.setProperty("--hh", h + "px");
    const ob = $("openbar"), obh = ob && !ob.hidden ? ob.getBoundingClientRect().height + 8 : 0;
    R.style.setProperty("--stk", Math.round((getComputedStyle(hd).position === "sticky" ? h : 0) + obh) + "px");
  }
  window.addEventListener("resize", fitHead);
  try { const ro = new ResizeObserver(fitHead); ro.observe(document.querySelector("header")); const ob = $("openbar"); if (ob) ro.observe(ob); } catch (e) {}
  // [web] 2026-12-07 업무 검색 단추가 머리 줄에 들어오면서: 휴대폰 폭에서 워드마크(UHC)가 제 칸에 다 안 들어가면 숨긴다(시계 위로 겹쳐 그려지지 않게). 자리가 나면 다시 보인다
  // 버전 번호를 누르면: 지금 보는 판이 언제 배포된 것인지 한 줄(문의 · 오류 신고 때 "몇 버전"인지 바로 말할 수 있게). 배포 시각 · 커밋은 OPS_V(배포 때 찍힘)에서 읽는다
  const verLine = () => { const en = mem.get("lang", "ko") === "en", m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})-([0-9a-f]{7})$/.exec(window.OPS_V || "");
    if (!m || OPS.VERSION === "dev") return en ? "Development page (not a deployed version)" : "개발용 화면입니다(배포한 판이 아님)";
    return en ? `${OPS.VERSION} · deployed ${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]} KST · ${m[6]}` : `${OPS.VERSION} · ${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]} 배포 · ${m[6]}`; };
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#verBtn, [data-ver]")) toast(verLine(), "ok"); });
  // 단순 화면(머리줄 없음): 맨 위 오른쪽 구석에 글자로만 보이고(누르는 것이 아님 — 360px 영어 화면 머리줄에는 44px 단추 자리가 없다), 누르는 곳은 맨 아래 "버전 v2.07"(44px)
  function fsVer() { return `<span class="fsverl" data-noi18n>${esc(OPS.VERSION)}</span>`; }
  function fsVerBtn(en) { return `<p class="fsout fsvp"><button type="button" class="lnk fsver" data-ver="1" data-noi18n>${en ? "Version " : "버전 "}${esc(OPS.VERSION)}</button></p>`; }
  const fitMark = () => { const mk = document.querySelector(".top>.mark"), wm = mk && mk.querySelector(".wm"); if (wm) mk.classList.toggle("nofit", wm.scrollWidth > mk.clientWidth + 1); };
  try { new ResizeObserver(fitMark).observe(document.querySelector(".top>.mark")); } catch (e) {}
  const drawer = on => { if (on) $("side").scrollTop = 0; document.body.classList.toggle("drawer", on); $("scrim").hidden = !on; $("menuBtn").setAttribute("aria-expanded", String(on)); setTimeout(histSync, 0); if (on) setTimeout(() => { const a = document.querySelector('#tabs [aria-selected="true"]') || $("sideX"); if (a) a.focus({ preventScroll: true }); }, 30); };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("drawer")) drawer(false); });
  document.addEventListener("click", e => {
    if (e.target.closest("#menuBtn") || e.target.closest("#whoBtn")) { drawer(!document.body.classList.contains("drawer")); return; }
    if (e.target.closest("#sideX") || e.target.id === "scrim") { drawer(false); return; }
    if (e.target.closest("#tabs [data-tab], #laterTabs [data-tab]")) drawer(false);
    { const ak = e.target.closest("[data-ak]"); if (ak && ak.dataset.tab) { st.ak = ak.dataset.ak; st.as = "all"; st.ac = ""; } }
    const ul = e.target.closest("[data-unlock]");
    if (ul) { enterAs(ul.dataset.unlock); return; }
    if (e.target.closest("#adminBtn")) { if (st.role === "MG") return; enterAs("MG"); return; }
    if (e.target.closest("#lockBtn")) { lockOn(true); return; }
    const r = e.target.closest("[data-role]");
    if (r) { if (r.dataset.role === "MG" && !adminOk()) { flash("관리자 화면은 이 시스템 소유자만 들어갈 수 있습니다."); return; } switchRole(r.dataset.role); return; }
    if (e.target.closest("[data-home]")) { e.preventDefault(); homeGo(); return; }   // 홈(커맨드 센터) — 2026-12-19
    const tb = e.target.closest("[data-tab]");
    if (tb) { st.tab = tb.dataset.tab; st.bf = ""; render(); toTop(); return; }
    const cj = e.target.closest("[data-ctljump]");   // [web] 2026-12-07 운영 요약 큰 숫자 → 같은 화면의 손볼 곳 · 객실 칸으로
    if (cj) { const z = document.querySelector(".ctl-" + cj.dataset.ctljump); if (z) z.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" }); return; }
    if (e.target.closest("[data-obprog]")) { st.obProg = !st.obProg; paintOpenBar(); return; }   // [web] 2026-12-18 휴대폰: 긴급 칩이 있을 때 진행 막대 줄은 눌러서 펼침(띠 높이 60px)
    { const cg = e.target.closest("[data-chatgo]"); if (cg) { e.preventDefault(); e.stopPropagation(); if (OPS.Chat && typeof OPS.Chat.open === "function") OPS.Chat.open(+cg.dataset.chatgo); return; } }   // [web] 2026-12-18 결정 326: 청소표 「채팅」 → 그 글
    { const pe = e.target.closest("[data-pinopen]"); if (pe) { const CP = OPS.ChatPins; if (CP && typeof CP.open === "function") CP.open(pe.dataset.pinopen); return; } }   // [web] 2026-12-18 결정 298 「중요」 고정 → 그 채팅 글
    if (e.target.closest("[data-obmore]")) { st.obMore = !st.obMore; paintOpenBar(); return; }   // [web] 2026-12-18 띠 긴급 최대 3개 · +n 펼치기
    const gt = e.target.closest("[data-gotab]");
    if (gt) { st.tab = gt.dataset.gotab; st.bf = gt.dataset.bfset || ""; render(); toTop(); return; }
    const bfb = e.target.closest("[data-bf]");
    if (bfb) { if (bfb.disabled) return; const k = bfb.dataset.bf; st.bf = st.bf === k ? "" : k; render(); return; }
    if (e.target.closest("#themeBtn")) { mem.set("theme", THEME_NEXT[mem.get("theme", "day")] || "day"); applyTheme(); return; }
    if (e.target.closest("#langBtn")) {
      // 영문 화면: 기기마다 저장. 한국어로 돌아갈 때는 새로 그려야 원래 글자가 돌아오므로 다시 불러온다
      const en = mem.get("lang", "ko") !== "en";
      mem.set("lang", en ? "en" : "ko"); mem.set("tab", st.tab);
      if (en) { OPS.I18n.set("en"); applyLang(); fitHead(); } else location.reload();
      return;
    }
    if (e.target.id === "clockRoll") { mem.set("tab", st.tab); location.reload(); return; }
    if (e.target.id === "dropMsgX") { st.dropMsg = null; render(); return; }
    if (e.target.id === "connCopy") {
      const inp = $("connUrl"); inp.focus(); inp.select();
      const ok = () => flash("링크를 복사했습니다. 다른 브라우저 주소창에 붙여 넣어 주십시오.");
      const old = () => { try { document.execCommand("copy") ? ok() : flash("길게 눌러 링크를 복사해 주십시오."); } catch (x) { flash("길게 눌러 링크를 복사해 주십시오."); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SHARE_URL).then(ok, old); else old();
      return;
    }
    if (e.target.id === "connRetry") { mem.set("tab", st.tab); location.reload(); return; }
    if (e.target.closest("#sizeBtn")) { mem.set("size", mem.get("size", "") === "lg" ? "" : "lg"); applyTheme(); fitHead(); return; }
    const ds = e.target.closest("[data-delstay]");
    if (ds) { Store.remove(COL.manualStays, ds.dataset.delstay).catch(err => flash(err.message)); st.addMsg = "삭제했습니다."; return; }
    const ge = e.target.closest("[data-gedit]");
    if (ge) { st.gEdit = ge.dataset.gedit; openRoom(st.openRoomId, true); if ($("gName")) $("gName").focus(); return; }
    if (e.target.closest("[data-gcancel]")) { st.gEdit = null; openRoom(st.openRoomId, true); return; }
    if (e.target.id === "roomAdd") { const r = boardM().rooms[st.openRoomId]; st.addPrefill = { b: r.b, no: r.no, start: st.rdate, n: 1 }; st.forceAdd = null; st.openRoomId = null; $("dlg").close(); st.tab = "svc"; render(); return; }
    const dk = e.target.closest("[data-desk]");
    if (dk) { deskAct(dk.dataset.desk, dk.dataset.id); return; }
    const lsn = e.target.closest("[data-lostseen]");   // [web] 2026-12-09 새 분실물 [받았음] · [보기] · 받았음 취소
    if (lsn) { lostSeen(lsn.dataset.lostseen, lsn); return; }
    const lun = e.target.closest("[data-lostunseen]");
    if (lun) { const x = st.lost.find(y => y.id === lun.dataset.lostunseen); if (x) OPS.Desk.unseenLost(x).then(() => toast("✓ 받았음을 취소했습니다 — 다시 「새 분실물」로 보입니다", "ok")).catch(err => flash(err.message)); return; }
    const dg = e.target.closest("[data-deskgo]");   // [web] 2026-12-17 「린넨 · 세탁」 순서 칩 · 지금 할 일 → 그 칸으로
    if (dg) { const el = $(dg.dataset.deskgo); if (el) { if (el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" }); el.classList.add("flashed"); setTimeout(() => el.classList.remove("flashed"), 1600); } return; }
    if (e.target.closest("[data-lostgo]")) { st.tab = "rooms"; st.ak = "lost"; st.lq = ""; st.ld = ""; render(); const el = document.querySelector("#lostCard .srow.lnew") || $("lostCard"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); return; }   // 등록 칸이 아니라 새 분실물 첫 줄이 화면 가운데 오게(위쪽 고정 줄에 가리지 않게)
    const lf = e.target.closest("[data-lost]");
    if (lf) { const x = st.lost.find(y => y.id === lf.dataset.id); if (x) OPS.Desk.setLost(x, lf.dataset.lost, actor()).catch(err => flash(err.message)); return; }
    const sfx = e.target.closest("[data-stayfix]");   // [web] 2026-12-04 성함이 다른 연박 확정(실제 퇴실 / 연박 맞음)
    if (sfx) { stayFixAct(sfx.dataset.id, sfx.dataset.stayfix); return; }
    const sv = e.target.closest("[data-svc]");
    if (sv && sv.tagName !== "INPUT") { if (STAGE_ACTS[sv.dataset.svc] && canStage()) stageAct(sv.dataset.svc, sv.dataset.id); else svcAct(sv.dataset.svc, sv.dataset.id, sv); return; }   // [web] 청소 단계는 되돌리기와 함께
    if (e.target.id === "goSvc") { st.openRoomId = null; $("dlg").close(); st.tab = "svc"; render(); return; }
    const sq = e.target.closest("[data-stepreq]");
    // [web] 청소 요청 입력하기(방 창 · 청소표 [요청 입력]): 2026-12-09부터 그 방 창 안에서 입력 칸을 펼치고 외출 시각에 커서를 둔다(아래 「재실 청소 요청」 목록을 없앰)
    if (sq) {
      const id = sq.dataset.stepreq; if (pastBlock() || !boardM().rooms[id]) return;
      const same = $("dlg").open && st.openRoomId === id;
      st.svcEdit = id; st.rqRoom = id; if (!same) { st.backRoom = null; st.noteEdit = null; }
      openRoom(id, same);
      setTimeout(() => { const t = $("rf-" + id + "-t") || $("rf-" + id); if (!t) return; try { t.focus({ preventScroll: true }); } catch (e2) {} try { t.closest(".sedit").scrollIntoView({ block: "nearest" }); } catch (e3) {} }, 50);
      return;
    }
    const ctm = e.target.closest("[data-ctmemo]");   // [web] 2026-12-09 청소표 메모: 누르면 그 줄 아래 작은 입력 칸(다시 누르면 닫힘)
    if (ctm) { ctMemoOpen(st.ctMemo === ctm.dataset.ctmemo ? null : ctm.dataset.ctmemo); return; }
    if (e.target.closest("[data-ctmemox]")) { ctMemoOpen(null); return; }
    const rvo = e.target.closest("[data-resvok]");   // [web] 2026-12-09 예약표 큰 변화 [확인하고 반영](0045)
    if (rvo) { resvConfirm(rvo); return; }
    const ctf = e.target.closest("[data-ctf]");
    if (ctf) { st.ctF = st.ctF === ctf.dataset.ctf ? "" : ctf.dataset.ctf; render(); return; }
    const ctv = e.target.closest("[data-ctv]");
    if (ctv) { mem.set("ctView", ctv.dataset.ctv); render(); return; }
    const sg = e.target.closest("[data-svgo]");
    if (sg) { svGo(sg.dataset.svgo); return; }
    const bm = e.target.closest("[data-bmode]");
    if (bm) { st.bMode = bm.dataset.bmode; mem.set("bmode", st.bMode); render(); return; }
    const pb = e.target.closest("[data-pb]");
    if (pb) { if (bLocked()) return; if (rbAllOk()) st.pb = pb.dataset.pb; else setRb(pb.dataset.pb); render(); return; }
    const fps = e.target.closest("[data-fps]");
    if (fps) { fpSheetOpen(fps.dataset.fps, fps); return; }
    const fpk = e.target.closest("[data-fpk]");
    if (fpk) { st.fpK = st.fpK === fpk.dataset.fpk ? "" : fpk.dataset.fpk; render(); return; }
    if (e.target.closest("[data-fptype]")) { mem.set("fptype", fpTypeOn() ? "" : "1"); render(); return; }
    const fpf = e.target.closest("[data-fpf]");
    if (fpf) { const [b, f] = fpf.dataset.fpf.split("|"); st.pFloor[b] = f; render(); return; }
    const ccm = e.target.closest("[data-ccmode]"); if (ccm) { mem.set("ccmode", ccm.dataset.ccmode); render(); return; }   // 커맨드 센터 보기
    const ccf = e.target.closest("[data-ccfloor]"); if (ccf) { st.ccFloor = ccf.dataset.ccfloor; render(); return; }
    const ccl = e.target.closest("[data-ccfl]"); if (ccl) { st.ccOpen = st.ccOpen === ccl.dataset.ccfl ? "" : ccl.dataset.ccfl; render(); return; }
    const fpo = e.target.closest("[data-fpo]");
    if (fpo) { const [b, f] = fpo.dataset.fpo.split("|"); st.fpOpen = st.fpOpen || {}; st.fpOpen[b] = st.fpOpen[b] === f || (st.fpOpen[b] == null && fpo.getAttribute("aria-expanded") === "true") ? "" : f; render(); return; }
    const pf = e.target.closest("[data-pf]");
    if (pf) { st.pFloor[st.pb] = pf.dataset.pf; render(); return; }
    const zb = e.target.closest("[data-zoom]");
    if (zb) { const pv = $("pv"); if (zb.dataset.zoom === "fit") { st.zoom = fitZoom(pv); applyZoom(); } else zoomAt(zb.dataset.zoom === "in" ? 1.3 : 1 / 1.3, pv.clientWidth / 2, pv.clientHeight / 2); return; }
    if (e.target.closest(".arow [data-phview]")) return;   // 보관함 「📷 사진」 줄 안의 [사진 보기] = 사진만 연다(줄의 업무 · 객실 창은 열지 않는다 — 사진 창은 phView가 연다)
    const rm = e.target.closest("[data-room]");
    if (rm && rm.closest("#pv") && st.drag && st.drag.moved > 8) { st.drag = null; return; }
    if (rm) { st.backRoom = null; st.noteEdit = null; openRoom(rm.dataset.room); return; }
    if (e.target.id === "backRoom") { const r = st.backRoom; st.backRoom = null; st.openId = null; openRoom(r); return; }
    if (e.target.id === "bNeedBtn") { st.bNeed = !st.bNeed; render(); return; }
    if (e.target.id === "roomToFo") {   // [web] 2026-12-03 키핑 → 프론트: 고객 요청, 받을 부서 프론트, 객실 채움
      const r = st.master.rooms[st.openRoomId];
      st.sendType = "request"; st.sendPicked = true; st.formTo = "FO"; st.fMsg = "";
      st.prefill = { b: r.b, no: r.no }; st.openRoomId = null; st.backRoom = null; $("dlg").close(); st.tab = "work"; render(); return;
    }
    if (e.target.id === "roomNew") {
      const r = st.master.rooms[st.openRoomId];
      st.prefill = { b: r.b, no: r.no }; st.openRoomId = null; st.backRoom = null; $("dlg").close(); st.tab = "work"; render(); return;
    }
    const ne = e.target.closest("[data-note-edit]");
    if (ne) { st.noteEdit = ne.dataset.noteEdit; openRoom(st.openRoomId); return; }
    if (e.target.closest("[data-note-cancel]")) { st.noteEdit = null; openRoom(st.openRoomId); return; }
    const sf = e.target.closest("[data-staff-toggle]");
    if (sf) { const x = st.staff.find(y => y.id === sf.dataset.staffToggle); if (x) Store.update(COL.staff, x.id, { active: !x.active }).catch(err => flash(err.message)); return; }
    if (e.target.id === "exportBtn") { exportAll(); return; }
    const rd = e.target.closest("[data-rdate]");
    if (rd) { st.rdate = rd.dataset.rdate; render(); return; }
    const svb = e.target.closest("[data-svcb]"); if (svb) { if (bLocked()) return; if (rbAllOk()) st.svcB = svb.dataset.svcb; else setRb(svb.dataset.svcb); render(); return; }
    const rbb = e.target.closest("[data-rb]");
    if (rbb) { if (bLocked()) return; setRb(rbb.dataset.rb); render(); return; }
    const crb = e.target.closest("[data-ctlrb]");
    if (crb) { st.ctlRb = crb.dataset.ctlrb; render(); return; }
    const nqa = e.target.closest("[data-nqall]");
    if (nqa) { st.nqAll = st.nqAll || {}; st.nqAll[nqa.dataset.nqall] = !st.nqAll[nqa.dataset.nqall]; render(); return; }
    const lna = e.target.closest("[data-laneall]");
    if (lna) { st.laneAll = st.laneAll || {}; st.laneAll[lna.dataset.laneall] = !st.laneAll[lna.dataset.laneall]; render(); return; }
    const ch = e.target.closest("[data-filter]");
    if (ch) { st.filter = ch.dataset.filter; render(); return; }
    // [web] 작업대: 종류 거르기 · 보낼 종류 고르기(적던 객실·내용은 그대로 옮긴다)
    // [web] 보관함 거르기
    const akb = e.target.closest("[data-ak]");
    if (akb && !akb.dataset.tab) { st.ak = akb.dataset.ak; st.ac = ""; st.aMore = false; render(); return; }
    { const x = e.target.closest("[data-acd]"); if (x) { st.acd = x.dataset.acd; st.chaMsg = ""; render(); return; } }   // 업무 대화 날짜
    { const x = e.target.closest("[data-acf]"); if (x) { st.acf = x.dataset.acf; render(); return; } }
    if (e.target.closest("[data-acdre]")) { chaDay = { ymd: "", rows: null, err: "", busy: false }; render(); return; }
    if (e.target.closest("[data-chacsv]")) { chaCsv(); return; }
    { const x = e.target.closest("[data-chago]"); if (x && OPS.Chat) { OPS.Chat.open(+x.dataset.chago); return; } }
    const apb = e.target.closest("[data-ap]"); if (apb) { st.ap = apb.dataset.ap; st.ad = ""; st.aMore = false; render(); return; }   // 기간을 고르면 하루만 보기(검색이 넣은 날짜)는 푼다
    const apdb = e.target.closest("[data-apd]"); if (apdb) { st.apd = apdb.dataset.apd; st.aMore = false; render(); return; }
    const agpb = e.target.closest("[data-agp]"); if (agpb) { st.agp = agpb.dataset.agp; st.gx = ""; st.gpg = 0; st.gMsg = ""; render(); return; }   // 손님 장부 기간
    const gpgb = e.target.closest("[data-gpg]"); if (gpgb) { st.gpg = Math.max(0, +gpgb.dataset.gpg || 0); st.gx = ""; render(); const t = document.querySelector("#view .gbook h2"); if (t && t.scrollIntoView) t.scrollIntoView({ block: "start" }); return; }   // 손님 장부 쪽 넘기기(100줄씩)
    const gqb = e.target.closest("[data-gq]"); if (gqb) { st.gq = ""; st.gx = ""; st.gpg = 0; render(); return; }
    const gxb = e.target.closest("[data-gx]"); if (gxb && !e.target.closest("a, button")) { st.gx = st.gx === gxb.dataset.gx ? "" : gxb.dataset.gx; render(); return; }   // 줄 펼치기 = 그때 guest_get(조회 기록)
    const adb = e.target.closest("[data-ad]"); if (adb) { st.ad = ""; st.aMore = false; render(); return; }
    const ldb = e.target.closest("[data-ld]"); if (ldb) { st.ld = ""; render(); return; }
    const asb = e.target.closest("[data-as]"); if (asb) { st.as = asb.dataset.as; render(); return; }
    const acb = e.target.closest("[data-ac]"); if (acb) { st.ac = st.ac === acb.dataset.ac ? "" : acb.dataset.ac; render(); return; }
    const arb = e.target.closest("[data-aroom]"); if (arb) { st.aq = arb.dataset.aroom; if (st.tab !== "rooms") { st.tab = "rooms"; toTop(); } render(); return; }
    if (e.target.closest("[data-amore]")) { st.aMore = true; render(); return; }
    const hf = e.target.closest("[data-hf]");
    if (hf) { st.hf = hf.dataset.hf; render(); return; }
    if (e.target.closest("[data-handoff]")) { handoff(); return; }
    const sd = e.target.closest("[data-send]");
    if (sd) { switchSend(sd.dataset.send, true); return; }
    const p = e.target.closest("[data-pri]");
    if (p) { st.formPri = p.dataset.pri; document.querySelectorAll("#fPri button").forEach(b => b.setAttribute("aria-pressed", b.dataset.pri === st.formPri)); return; }
    const fod = e.target.closest("[data-fodone]");
    if (fod) { e.stopPropagation(); foFinish(fod.dataset.fodone, fod); return; }
    const act = e.target.closest("[data-act]");
    if (act) { e.stopPropagation(); doMove(act.dataset.id, act.dataset.act, act); return; }
    if (e.target.id === "dlgX") { $("dlg").close(); return; }
    const op = e.target.closest("[data-open]");
    if (op) { e.preventDefault(); openTask(op.dataset.open); }
  });
  document.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".task, .arow[data-open], .rhl")) { e.preventDefault(); openTask(e.target.dataset.open); }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "mixFile" && e.target.files.length) { const f = e.target.files[0]; e.target.value = ""; loadMix(f); return; }
    if (e.target.id === "fKind") { st.formKind = e.target.value; st.formTo = null; const k = captureForm(); render(); restoreForm(k); }
    if (e.target.id === "fTo") st.formTo = e.target.value;
    if (e.target.id === "myPart") mem.set("part", e.target.value);
    if (e.target.id === "rOnly") { st.rOnly = e.target.checked; render(); }
    if (e.target.id === "rHide") { st.rHide = e.target.checked; render(); }
    if (e.target.id === "bNeed") { st.bNeed = e.target.checked; render(); }
    if (e.target.matches && e.target.matches("input[data-svc]")) svcAct(e.target.dataset.svc, e.target.dataset.id, e.target);
    if (e.target.id === "fBld" && $("roomList")) $("roomList").innerHTML = roomOptions();
    if (e.target.id === "rFile" && e.target.files.length) { const fs = Array.from(e.target.files); e.target.value = ""; importFiles(fs, !cleanOk()); }
  });
  $("myName").addEventListener("input", e => mem.set("name", e.target.value));
  applyTheme(); setInterval(applyTheme, 60000);
  // ---------- 현재 시각(실시간) ----------
  // 이 기기 시계 기준(프로그램의 "오늘" 판단과 같은 기준). 매초 갱신, 초가 바뀌는 순간에 맞춘다.
  // 자정이 지나면 화면의 "오늘"·오늘 불출 목록은 연 날짜에 머물러 있으므로 다시 열기를 안내한다.
  const openDay = OPS.ymd(Date.now());
  let lastTouch = Date.now(), rollDone = false;
  ["pointerdown", "keydown", "input"].forEach(ev => window.addEventListener(ev, () => { lastTouch = Date.now(); }, true));
  const WD_KO = ["일", "월", "화", "수", "목", "금", "토"], WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const p2 = n => String(n).padStart(2, "0");
  function tickClock() {
    const d = new Date(), en = mem.get("lang", "ko") === "en";
    if ($("clockT")) $("clockT").innerHTML = p2(d.getHours()) + ":" + p2(d.getMinutes()) + `<i class="cs">:${p2(d.getSeconds())}</i>`;   // 2026-12-07 초는 따로 감싼다: 휴대폰 폭에서는 숨겨 "무엇을 찾나요?" 단추 자리를 낸다(web.css .clock .cs)
    // 자동 잠금: 이 기기에서 정한 시간 동안 아무도 만지지 않으면(입력 중·창 열림이면 기다림)
    const al = +mem.get("autoLock", "0");
    if (al && !st.locked && Date.now() - lastTouch > al * 60000 && !($("dlg") && $("dlg").open) && !st.svcEdit) {
      const ae = document.activeElement;
      if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) lockOn(true);
    }
    if ($("lockD")) { $("lockD").textContent = p2(d.getHours()) + ":" + p2(d.getMinutes()) + " · " + (en ? (WD_EN[d.getDay()] + ", " + (d.getMonth() + 1) + "/" + d.getDate()) : ((d.getMonth() + 1) + "월 " + d.getDate() + "일 (" + WD_KO[d.getDay()] + ")")); }
    const day = (d.getMonth() + 1) + "/" + d.getDate() + " (" + (en ? WD_EN : WD_KO)[d.getDay()] + ")";
    const rolled = OPS.ymd(d) !== openDay;
    const cd = $("clockD");
    if (cd) {
      const key = day + rolled + en;
      if (cd.dataset.k !== key) {
        cd.dataset.k = key;
        cd.innerHTML = esc(day) + (rolled ? `<button type="button" class="roll" id="clockRoll" title="${en ? "The date changed. Reload to switch today's lists to the new day." : "날짜가 바뀌었습니다. 다시 열면 오늘 기준 목록으로 바뀝니다."}">${en ? "Reload" : "다시 열기"}</button>` : "");
      }
    }
    document.querySelectorAll("[data-now]").forEach(x => { x.textContent = hm(d.getTime()); });
    // v0.19: 켜 둔 현황판이 날짜가 바뀐 뒤에도 어제에 머물지 않게, 아무도 만지지 않은 지 3분이 지나면 스스로 다시 연다.
    // 입력 중·창이 열린 상태·저장 중이면 기다린다(쓰던 내용을 날리지 않는다).
    if (rolled && !rollDone && Date.now() - lastTouch > 3 * 60000 && !st.saving && !st.svcEdit && !($("dlg") && $("dlg").open)) {
      const ae = document.activeElement;
      if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) && !dirtyInput()) { rollDone = true; mem.set("tab", st.tab); location.reload(); }   // ERR-068 적던 글이 있으면 기다린다
    }
  }
  tickClock();
  (function loop() { tickClock(); setTimeout(loop, 1000 - (Date.now() % 1000) + 5); })();
  // 휴대폰에서는 이름·파트·밝기·언어·글자 크기를 머리에서 빼서 메뉴 서랍 안으로(현황판을 더 넓게)
  const placeMe = () => { const me = document.querySelector(".me"), narrow = innerWidth <= 600; const to = narrow ? $("sideMe") : document.querySelector(".top"); if (me && to && me.parentNode !== to) { to.appendChild(me); if (typeof fitHead === "function") fitHead(); } placeFind(); };
  placeMe(); addEventListener("resize", placeMe);
  document.addEventListener("toggle", e => { if (e.target.classList && e.target.classList.contains("lgd")) st.lgOpen = e.target.open; }, true);
  applyLang(); if (mem.get("lang", "ko") === "en") OPS.I18n.set("en");
  document.addEventListener("input", e => { if (e.target.id === "fTitle" && st.tab === "work") sendHint(e.target.value); if (e.target.id === "aq") { st.aq = e.target.value; render(); } if (e.target.id === "rq") { st.rq = e.target.value; render(); } if (e.target.id === "lSearch") { st.lq = e.target.value; render(); } });
  $("dlg").addEventListener("close", () => { st.openId = null; st.openRoomId = null; st.backRoom = null; st.noteEdit = null; if (st.rqRoom && st.svcEdit === st.rqRoom) st.svcEdit = null; st.rqRoom = null; if (st.fmEdit && !$("sv-stay")) st.fmEdit = null; });
  // [web] 2026-12-02 양식 제출: 같은 양식이 저장 중이면 다시 보내지 않고, 그동안 보내기 버튼을 잠근다(ERR-005)
  // [web] 2026-12-17 전체 점검(원칙 6 "누른 뒤 무엇이 됐는지 한 줄" · 원칙 5): 꼭 적어야 하는 칸(required)을 비운 채 누르면
  //   브라우저 말풍선(기기 · 언어마다 다르고 안 보일 때도 있음) 대신 그 양식 안에 한국어 한 줄 "「○○」을 먼저 적어 주세요" + 그 칸으로 옮김.
  //   한 번 누름에 첫 빈 칸 하나만 말함. 저장 · 서버 규칙은 그대로(빈 채로는 원래도 저장되지 않음) — 모든 양식에 한 곳에서 적용(원칙 4)
  const josa = (w, a, b) => { const c = String(w || "").trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? a : b) : a + "(" + b + ")"; };
  const fieldName = el => {
    const al = el.getAttribute("aria-label"); if (al) return al.trim();
    const lb = el.closest("label") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
    if (lb) { const c = lb.cloneNode(true); c.querySelectorAll("input,select,textarea,datalist,button,.bfix,.sp-c").forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, " ").replace(/\(선택\)/g, "").trim(); if (t) return t; }
    return (el.getAttribute("placeholder") || "이 칸").replace(/^예\)?:?\s*/, "").slice(0, 20);
  };
  let invAt = 0;
  document.addEventListener("invalid", e => {
    const el = e.target, f = el && el.form; if (!f) return;
    e.preventDefault();   // 기기마다 다른 말풍선 대신 아래 한 줄
    const now = Date.now(); if (now - invAt < 400) return; invAt = now;   // 한 번 누름에 첫 칸만
    const v = el.validity || {}, nm = fieldName(el), pick = el.tagName === "SELECT" || /date|time/.test(el.type || "");
    const en = document.documentElement.lang === "en", ne = en && OPS.I18n ? OPS.I18n.tr(nm) : nm;   // 영문 화면은 영어 한 줄(칸 이름은 사전으로)
    const say = en ? (v.valueMissing ? `Please ${pick ? "choose" : "fill in"} "${ne}" first` : v.tooShort ? `Please write more than ${el.minLength} characters in "${ne}"` : `Please check "${ne}"`)
      : v.valueMissing ? `「${nm}」${josa(nm, "을", "를")} 먼저 ${pick ? "골라" : "적어"} 주세요`
      : v.tooShort ? `「${nm}」${josa(nm, "을", "를")} ${el.minLength}글자 넘게 적어 주세요`
      : `「${nm}」 값을 확인해 주세요`;
    let box = f.querySelector(".msg[aria-live], .msg, [role=status]");
    if (!box) { box = document.createElement("p"); box.className = "msg err invmsg"; box.setAttribute("role", "alert"); const b = f.querySelector("button[type=submit], button:not([type])"); if (b) b.insertAdjacentElement("afterend", box); else f.appendChild(box); }
    box.textContent = say; box.classList.add("err");
    el.setAttribute("aria-invalid", "true"); el.addEventListener("input", () => el.removeAttribute("aria-invalid"), { once: true });
    try { el.focus({ preventScroll: true }); el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (x) { el.focus(); }
  }, true);
  document.addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, key = "submit:" + (f.id || (f.dataset && f.dataset.stock ? "stock:" + f.dataset.stock : "form"));
    if (busyNow.has(key)) return;
    const btns = Array.from(f.querySelectorAll ? f.querySelectorAll("button[type=submit], button:not([type]), input[type=submit]") : []);
    btns.forEach(b => { b.disabled = true; });
    oneAtATime(key, () => onSubmit(e)).catch(err => flash(err && err.message || String(err))).finally(() => btns.forEach(b => { if (b.isConnected) b.disabled = false; }));
  });
  async function onSubmit(e) {
    if (await deskSubmit(e.target)) return;
    if (e.target.id === "newForm") {
      const msg = $("fMsg");
      try {
        const bld = $("fBld") ? $("fBld").value : "";
        const roomTxt = $("fRoom").value.trim();
        let roomId = "";
        if (st.master && roomTxt) {
          const no = roomTxt.replace(/호$/, "");
          const hits = Object.keys(st.master.rooms).filter(id => st.master.rooms[id].no === String(+no) && /^\d{3,4}$/.test(no));
          if (!bld && hits.length > 1) throw new Error(no + "호는 " + hits.map(id => st.master.rooms[id].building).join("·") + "에 모두 있습니다. 동을 골라 주십시오.");
          roomId = OPS.Rooms.resolve({ room: roomTxt, building: bld }, st.master) || "";
          // [web] 숫자만 적었는데 없는 호수면 막는다(객실이 아닌 곳은 "로비"처럼 이름으로)
          if (!roomId && /^\d{2,5}\s*호?$/.test(roomTxt)) throw new Error(roomTxt.replace(/호$/, "") + "호는 등록된 객실이 아닙니다. 호수와 동을 확인해 주십시오. 객실이 아닌 곳이면 \"로비\"처럼 이름으로 적어 주십시오.");
        }
        // [web] 같은 객실·같은 종류의 열린 업무가 있으면 한 번 묻는다(같은 고장 중복 등록 방지)
        if (roomId) {
          const dup = st.tasks.filter(t => Core.isOpen(t) && t.roomId === roomId && t.kind === $("fKind").value);
          if (dup.length && !confirm(`이 객실에 같은 종류의 열린 업무가 ${dup.length}건 있습니다.\n· ${dup.slice(0, 3).map(t => t.title + " (" + t.status + ")").join("\n· ")}\n\n새로 보낼까요? (같은 일이면 취소하고 그 업무에 댓글을 남기십시오)`)) { st.fErr = false; st.fMsg = "보내지 않았습니다."; msg.className = "msg"; msg.textContent = st.fMsg; return; }
        }
        await Core.createTask({
          building: roomId ? roomId.split("-")[0] : bld, roomId,
          kind: $("fKind").value, toDept: $("fTo").value, room: $("fRoom").value,
          category: $("fCat") ? $("fCat").value : "", title: $("fTitle").value,
          detail: $("fDetail") ? $("fDetail").value : "", priority: st.formPri
        }, actor());
        st.formPri = "일반"; st.formTo = null;
        $("fTitle").value = ""; $("fRoom").value = ""; if ($("fDetail")) $("fDetail").value = ""; if ($("fBld")) $("fBld").value = defB();
        st.fErr = false; st.fMsg = st.tab === "work" ? "보냈습니다. 받는 부서 처리 대기에 바로 뜹니다." : "등록했습니다.";   // [web] 다시 그려도 남게
        msg.className = "msg"; msg.textContent = st.fMsg;
        st.sendPicked = false; st.sendRoom = null; sendHint("");
        $("fTitle").focus();
      } catch (err) { st.fErr = true; st.fMsg = err.message; msg.className = "msg err"; msg.textContent = err.message; }
    }
    const say = t => { st.setMsg = t; const m = $("setMsg"); if (m) m.textContent = t; };
    try {
      if (e.target.id === "addStay") {
        try { await addStay(); } catch (err) { st.addMsg = err.message; }
        render(); return;
      }
      if (e.target.id === "gForm") {   // [web] 2026-12-08 0028 예약자 정보 직접 고치기(서버 함수 guest_put)
        const F = e.target, btn = F.querySelector("button[type=submit]");
        const phones = [$("gP1").value, $("gP2").value].map(v => v.trim()).filter(Boolean);
        const bad = phones.find(v => !OPS.Guest.norm(v));
        if (bad) { flash("연락처는 숫자 8~16자리로 적어 주십시오(+ 가능)."); return; }
        if (btn) btn.disabled = true;
        try {
          await OPS.Guest.put({ room: F.dataset.id, ci: F.dataset.ci, out: F.dataset.out, name: $("gName").value.trim(), resNo: $("gRes").value.trim(),
            phones: phones.map(v => ({ n: OPS.Guest.norm(v), s: "manual" })) }, F.dataset.ver ? +F.dataset.ver : null);
          st.gEdit = null; flash("예약자 정보를 저장했습니다."); openRoom(st.openRoomId, true);
        } catch (err) { if (btn) btn.disabled = false; flash(err.message || "저장하지 못했습니다. 다시 눌러 주십시오."); }
        return;
      }
      if (e.target.id === "noteForm") {
        await saveNote(e.target.dataset.dept, $("noteTxt").value);
        st.noteEdit = null; openRoom(st.openRoomId); return;
      }
      if (e.target.id === "propForm") {
        const pid = $("sPid").value.trim().toLowerCase();
        if (!/^[a-z0-9-]{1,20}$/.test(pid)) throw new Error("지점 표시는 영문 소문자·숫자·하이픈 20자 이내입니다.");
        await saveSettings({ propertyName: $("sName").value.trim().slice(0, 40), propertyId: pid, dayStart: $("sDay").value, nightStart: $("sNight").value, pwDept: $("sPw").value, stayCycle: Math.max(2, Math.min(14, +$("sCycle").value || 3)), forceDays: Math.max(3, Math.min(30, +$("sForce").value || 7)) , stayPolicy: ($("sPolicy") || {}).value === "default" ? "default" : "request", stayWin: (($("sWinF") || {}).value || "10:00") + "~" + (($("sWinT") || {}).value || "16:00")});
        say("지점 설정을 저장했습니다."); render(); return;
      }
      if (e.target.id === "exclForm") {
        const M = st.master, b = $("exB") ? $("exB").value : ((M && M.buildings && M.buildings[0]) || {}).id, no = String(+String($("exNo").value).trim() || "");
        if (!M || !b || !no) throw new Error("객실 번호를 적어 주십시오.");
        const id = OPS.Rooms.roomId(b, no);
        if (!M.rooms[id]) throw new Error(`${bName(b)} ${no}호는 객실 목록에 없습니다. 번호를 확인해 주십시오.`);
        if (exclOf(id)) throw new Error(`${no}호는 이미 운영 제외입니다.`);
        const a = actor();
        await exclSave(id, { b, no, why: OPS.mask($("exWhy").value.trim()).slice(0, 30), by: a.name || "", uid: a.uid || "", at: Date.now() });
        say(`${bName(b)} ${no}호를 운영 제외로 등록했습니다. 운영판 · 청소 목록 · 객실 수에서 빠집니다(기록 · 매출은 그대로).`); render(); return;
      }
      if (e.target.id === "catForm") {
        const cats = Array.from(new Set($("sCats").value.split(/\r?\n/).map(x => x.trim().slice(0, 20)).filter(Boolean))).slice(0, 30);
        await saveSettings({ categories: cats });
        say("이슈 분류를 저장했습니다."); render(); return;
      }
      if (e.target.id === "staffForm") {
        const name = $("stName").value.trim().slice(0, 20);
        if (!name) throw new Error("이름을 적어 주십시오.");
        if (st.staff.some(x => x.name === name && x.dept === $("stDept").value)) throw new Error("같은 부서에 같은 이름이 이미 있습니다.");
        await Store.add(COL.staff, { name, dept: $("stDept").value, active: true, propertyId: OPS.CTX.propertyId, createdAt: Date.now() });
        say(name + " 님을 추가했습니다."); return;
      }
      if (e.target.id === "wingForm") {
        const b = $("wgB").value, txt = $("wgRule").value.trim();
        const rule = [];
        txt.split(",").map(x => x.trim()).filter(Boolean).forEach(part => {
          const m = /^(.+?)\s+(\d{1,2})\s*-\s*(\d{1,2})$/.exec(part);
          if (!m) throw new Error("규칙 형식: 'A동 1-14, B동 15-18'");
          rule.push({ name: m[1].trim().slice(0, 10), from: +m[2], to: +m[3] });
        });
        const M = JSON.parse(JSON.stringify(st.master)); delete M.id;
        M.layouts = M.layouts || {}; M.layouts[b] = Object.assign({}, M.layouts[b] || {});
        if (rule.length) M.layouts[b].wings = rule; else delete M.layouts[b].wings;
        M.updatedAt = Date.now();
        st.master = await saveMaster(st.master, M);   // H3: 서버 값 위에 바꾼 칸(layouts · updatedAt)만
        say(rule.length ? "배치도 동 구분을 저장했습니다." : "배치도 동 구분을 지웠습니다."); render(); return;
      }
      if (e.target.id === "roomForm") {
        const nums = parseRooms($("rbRooms").value);
        if (!nums.length) throw new Error("객실 번호를 적어 주십시오. 예: 201-215, 301");
        const M = st.master ? JSON.parse(JSON.stringify(st.master)) : { buildings: [], rooms: {} };
        delete M.id;
        let b = $("rbSel").value;
        if (!b) {
          const nm = $("rbName").value.trim().slice(0, 12) || (M.buildings.length ? "" : "본관");
          if (!nm) throw new Error("새 동 이름을 적어 주십시오.");
          if (M.buildings.some(x => x.name === nm)) throw new Error(nm + "은(는) 이미 있습니다. 위에서 골라 주십시오.");
          let i = 1; while (M.buildings.some(x => x.id === "b" + i)) i++;
          b = "b" + i; M.buildings.push({ id: b, name: nm });
        }
        const bn = (M.buildings.find(x => x.id === b) || {}).name || "";
        let added = 0;
        nums.forEach(no => { const id = OPS.Rooms.roomId(b, no); if (!M.rooms[id]) { M.rooms[id] = { b, building: bn, no, dong: "", type: "" }; added++; } });
        M.updatedAt = Date.now();
        st.master = await saveMaster(st.master, M);   // H3: 서버 값 위에 바꾼 칸(buildings · rooms · updatedAt)만
        say(`${bn} 객실 ${added}개를 추가했습니다${added < nums.length ? ` (이미 있던 ${nums.length - added}개 제외)` : ""}.`); render(); return;
      }
    } catch (err) { const m = err.message || String(err); if ($("setMsg")) say(m); else flash(m); return; }
    if (e.target.id === "cmtForm") {
      const t = st.tasks.find(x => x.id === st.openId);
      if (!t) return;
      try { await Core.comment(t, $("cmtText").value, actor()); $("cmtText").value = ""; }
      catch (err) { flash(err.message); }
    }
  }
  window.addEventListener("hashchange", () => {
    try { if (histMine(history.state) && history.state.guard) return; } catch (e) {}   // ERR-068 "나가기 확인" 칸의 옛 주소
    const h = location.hash.slice(1).toUpperCase();
    if (OPS.DEPTS.some(d => d.id === h) && h !== st.role && (h !== "MG" || adminOk()) && canRole(h)) { st.role = h; fitTab(); render(); }
  });

  function syncBadge() {
    const w = $("where"); if (!w || !st.store) return;
    const db = st.store === "db";
    w.className = "badge live " + (st.saveErr || st.readOnly ? "err" : db ? "db" : "");
    w.innerHTML = `<i aria-hidden="true"></i>${st.readOnly ? "보기 전용" : st.saveErr ? "저장 실패" : st.saving ? "저장 중…" : db ? "실시간" + (st.lastRecv ? " " + esc(hm(st.lastRecv).split(" ")[1]) : "") : "이 기기에만 저장"}`;
    w.title = db ? "공유 DB에 연결되어 다른 기기의 변경이 바로 반영됩니다. 시각은 마지막으로 변경을 받은 때." : "공유 DB에 연결되지 않아 이 브라우저에만 저장됩니다.";
    const ll = document.querySelector("p.live"); if (ll) ll.outerHTML = liveLine();
  }

  // ---------- 시작 ----------
  fitHead(); setTimeout(fitHead, 600);
  $("myPart").innerHTML = OPS.PARTS.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  $("myPart").value = mem.get("part", OPS.guessPart());
  $("myName").value = mem.get("name", "");
  // [web] 안내 문구 숨기기(이 기기만, 기본은 보임)
  { const hh = () => document.body.classList.toggle("nohint", mem.get("hideHint", "") === "1"); hh();
    if ($("hideHint")) { $("hideHint").checked = mem.get("hideHint", "") === "1"; $("hideHint").addEventListener("change", e => { mem.set("hideHint", e.target.checked ? "1" : ""); hh(); }); } }
  // [web] 2026-11-29 쉬운 화면(이 기기만): 화면 모양만 바꾼다(글자·버튼 크게, 설명·통계 숨김). 버튼·순서·저장은 보통 화면과 같다 → 기능 차이로 생기는 오류 없음, 추가 데이터 0
  { const sm = () => document.body.classList.toggle("simple", mem.get("simpleUi", "") === "1"); sm();
    if ($("simpleUi")) { $("simpleUi").checked = mem.get("simpleUi", "") === "1"; $("simpleUi").addEventListener("change", e => { mem.set("simpleUi", e.target.checked ? "1" : ""); sm(); render(); }); } }
  if ($("autoLock")) { $("autoLock").value = mem.get("autoLock", "0"); $("autoLock").addEventListener("change", e => { mem.set("autoLock", e.target.value); }); }
  render();
  (async () => {
    // 로그인한 사람(계정). 못 받으면 null → 이름 칸 입력을 쓴다
    try {
      const c = window.claude;
      UAPI = c && typeof c.use === "function" ? await Promise.race([c.use("user"), new Promise(r => setTimeout(() => r(null), 10000))]) : null;
      if (UAPI) {
        const id = await UAPI.id();
        if (id) {
          st.me = { id };
          try { const p = await UAPI.me(); if (p && p.name) st.names[id] = p.name; } catch (e) {}
          const nm = $("myName"); nm.placeholder = "로그인: " + (st.names[id] || "계정") + " (다른 표시 이름은 여기에)";
        }
        try { st.owner = typeof UAPI.isOwner === "function" ? !!(await UAPI.isOwner()) : false; } catch (e) { st.owner = false; }
        if (st.role === "MG" && !st.owner) { st.role = "FO"; mem.set("role", "FO"); history.replaceState(history.state, "", "#fo"); }
        extLinks(); renderHead(); if (st.locked) lockView();
      }
    } catch (e) { UAPI = null; }
    st.uReady = true;
    if (st.role === "MG" && !adminOk()) { st.role = "FO"; mem.set("role", "FO"); history.replaceState(history.state, "", "#fo"); }
    renderHead(); if (st.locked) lockView();
    const kind = await Store.init();
    st.store = kind;
    // 공유 DB가 열려도 계정의 공유 수준이 보기 전용이면 쓰기가 거절된다(플랫폼 규칙). 미리 묻고 화면에 알린다
    if (kind === "db" && UAPI && typeof UAPI.can === "function") {
      try { const w = await UAPI.can("data.write"); if (w === false) st.readOnly = true; st.canWrite = w; } catch (e) {}
    }
    // 저장·수신 시각을 기록해 "반영 중인지"를 화면에 보인다
    ["add", "set", "update", "remove"].forEach(m => {
      const orig = Store[m].bind(Store);
      Store[m] = async (...a) => {
        if (st.readOnly) { flash("보기 전용 계정이라 저장되지 않았습니다. 위 안내를 확인해 주십시오."); throw new Error("보기 전용 계정: 저장 권한 없음"); }
        st.saving = (st.saving || 0) + 1; syncBadge();
        try { const r = await orig(...a); st.lastSaved = Date.now(); st.saveErr = ""; return r; }
        catch (e) {
          // 권한을 미리 알 수 없었던 경우(null) 거절된 쓰기로 판단한다
          if (st.store === "db" && st.canWrite !== true && e && e.code === "invalid_argument") { st.readOnly = true; connBanner(); flash("이 계정에는 기록 권한이 없습니다. 위 안내를 확인해 주십시오."); }
          st.saveErr = (e && e.message) || String(e); throw e;
        }
        finally { st.saving--; syncBadge(); }
      };
    });
    ["watch", "watchWhere"].forEach(m => {
      const orig = Store[m].bind(Store);
      Store[m] = (...a) => { const i = a.findIndex(x => typeof x === "function"); const fn = a[i]; a[i] = list => { st.lastRecv = Date.now(); fn(list); syncBadge(); }; return orig(...a); };
    });
    const w = $("where");
    syncBadge(); render();
    $("foot").textContent = kind === "db"
      ? "기록은 이 페이지의 공유 DB에 저장됩니다. 1인 시험판이며 역할은 화면 위에서 바꿉니다. 실제 투숙객 정보는 넣지 마십시오."
      : "공유 DB에 연결되지 않아 이 브라우저에만 저장됩니다. 다른 기기에서는 보이지 않습니다.";
    const err = e => flash("실시간 동기화 오류: " + (e && e.message || e));
    Store.watch(COL_SNAP, list => { st.snaps = OPS.liveDocs(list); st.snapReady = true; snapTick(); if (st.tab === "ctl" || st.tab === "dash") soon(); }, err);   // [web] 3단계-1 하루 마감 스냅샷
    Store.watch(COL_OOO, list => { const o = {}; list.forEach(x => { if (x.roomId || x.id) o[x.roomId || x.id] = x; }); st.ooo = o; soon(); }, err);   // [web] 3단계-4 판매 중지
    Store.watch(COL.tasks, list => { st.tasks = list; try { incomingCheck(list); } catch (e) {} soon(); }, err);
    setTimeout(() => { phPurge(); }, 4000);   // [web] 2026-12-07 고장 신고 사진: 1년 지난 파일 지우기(기기마다 하루 1번, 화면을 막지 않음)
    Store.watch(COL.events, list => { st.events = OPS.liveDocs(list); st.eventsErr = false; if (st.tab === "log" || st.openId || st.tasks.some(t => t.status === "보류" || (t.toDept === "FM" && Core.isOpen(t)))) soon(); }, e => { st.eventsErr = true; err(e); });   // [web] 2026-12-07 보류 예정일은 이력에서 읽는다
    Store.watch(COL.settings, list => { applySettings(list.find(x => x.id === "main")); soon(); }, err);
    Store.watch(COL.manualStays, list => { st.manual = list; soon(); }, err);
    Store.watch(COL.stayIndex, list => { st.stayIdx = list.find(x => x.id === "main") || null; if (st.openRoomId && $("dlg").open) openRoom(st.openRoomId, true); }, err);
    // [web] 불출 = 오늘 것 + 날짜가 지나도 안 끝난 것(어젯밤 요청이 자정에 사라지지 않게). 재고 = 오늘 문서. 분실물은 전체(건수가 적다)
    // "오늘"은 앱을 켠 시각에 고정하지 않는다: 1분마다 날짜를 보고 바뀌면 다시 거른다
    Store.watch(COL.deliveries, list => { try { incomingDeliv(list); } catch (e) {} st.delivAll = list; dayFilter(); if (st.tab === "work" || st.tab === "rooms" || st.tab === "board" || st.tab === "dash" || st.tab === "ctl") soon(); }, err);
    Store.watch(COL.linenCfg, list => { st.lnCfg = (list || []).find(x => x.id === LN_DOC) || null; st.inspCfg = (list || []).find(x => x.id === "insp") || null; if (st.tab === "desk" || st.tab === "svc" || fieldSimple()) soon(); }, () => {});   // [web] 2026-12-07 린넨 기준표(없어도 화면은 그대로 — 자동 기록만 안 됨)
    Store.watch(COL.stock, list => { st.stockAll = list; dayFilter(); if (st.tab === "desk" || st.tab === "svc") soon(); }, err);
    Store.watch(COL_HO, list => { st.handoffs = OPS.liveDocs(list); if (st.tab === "work" || st.tab === "shift") soon(); }, err);
    dutyWatch(); loadRoster();   // [web] 근무 인원
    Store.watch(COL_HV, list => { st.handovers = OPS.liveDocs(list); if (st.tab === "work" || st.tab === "shift") soon(); }, err);   // [web] 근무 마감·인수인계   // [web] 인수 확인 기록
    setInterval(() => {
      const t = OPS.ymd(Date.now());
      if (t !== st.today) { const old = st.today; st.today = t; if (st.rdate === old) st.rdate = t; dayFilter(); render(); }
      else if (st.tab === "work") soon();   // "넘어온 것"은 근무 시작 시각이 지나면 바뀐다
    }, 60000);
    Store.watch(COL.lostFound, list => { st.lost = list; try { incomingLost(list); } catch (e) {} if (st.tab === "desk" || st.tab === "rooms" || st.tab === "dash" || st.openRoomId || st.role === "FO") soon(); }, err);
    Store.watch(COL.roomNotes, list => { const o = {}; list.forEach(x => { o[x.id] = x; }); st.notes = o; if (st.tab === "board" || st.openRoomId) soon(); }, err);
    Store.watch(COL.staff, list => { st.staff = list; soon(); }, err);
    Store.watch(COL.property, list => { const m = list.find(x => x.id === "main"); st.master = m && m.rooms ? m : null; st.mix = list.find(x => x.id === "mix") || null; st.crules = list.find(x => x.id === "cleanRules") || null; computeNS(); soon(); }, err);   // [web] mix = 룸 믹스(건물 전체 운영 현황)
    Store.watch(COL.roomDays, list => { const o = {}; list.forEach(x => { o[x.id] = x; }); st.days = o; st.daysGot = true; if (st.tab === "rooms" || st.tab === "board" || st.tab === "dash" || st.tab === "ctl") soon(); setTimeout(snapTick, 1500); /* [web] 객실 자료가 온 뒤 마감 기록 확인 */ }, err);
  })();
}
