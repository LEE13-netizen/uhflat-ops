/* 일반 설정 · 직원·권한 (관리자 전용 창)
   - 프로그램 관리자: 모든 직원, 부서 관리자 지정·해제, 부서 이동, 일반 설정, 감사 로그
   - 부서 관리자: 자기 부서 일반 직원(추가·정보 수정·PIN 초기화·잠금 해제·비활성화)
   - 책임자(2027-01-01 대표 지시): 자기 부서 가입 신청 승인 · 거절만(키핑은 자기 동)
   - 부서 공용 '프로그램 관리자' 계정: 개인 프로그램 관리자 계정을 처음 한 번 만들기
   권한 검사는 서버 함수(staff-admin)가 한다. 이 화면은 결과만 보여 준다. */
(function () {
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 2026-12-12 0061 담당 동(결정 200): 건물 목록은 업무 화면이 읽은 객실 마스터에서(OPS.buildingList). 한 동뿐인 지점이면 칸을 보이지 않는다
  const hbList = () => (window.OPS && OPS.buildingList ? OPS.buildingList() : []), hbName = id => (hbList().find(b => b.id === id) || {}).name || id;
  // 키핑 부서장은 동마다 한 명(대표 2026-12-12 "각각 신관 본관. 각동마다 상주"): 담당 동이 정해진 키핑 부서장은 자기 동으로만 정한다(서버 staff-admin도 같은 검사)
  const hbMine = () => (window.OPS && OPS.Auth && (OPS.Auth.head || OPS.Auth.lead) && OPS.Auth.dept === "HK" && OPS.Auth.homeB ? OPS.Auth.homeB : "");
  const hbOpts = () => (hbMine() ? hbList().filter(b => b.id === hbMine()) : hbList());
  // [2026-12-03 0025] 권한 3등급(모두 자기 부서만) + 관리자. [2026-12-04 대표 결정] 화면 이름: 일반 · 책임자(staff + lead) · 부서장 · 관리자(OWNER). 저장 값은 그대로
  const ROLE = { super_admin: "관리자(OWNER)", dept_admin: "부서장", staff: "일반" };
  const roleName = s => s.role === "staff" && s.lead ? "책임자" : ROLE[s.role];   // [web] 부서장 = 자기 부서 직원·권한 관리 · 책임자 지정
  const GRADE = { staff: "일반", lead: "책임자", dept_admin: "부서장", super_admin: "관리자(OWNER)" };
  const gradeOf = s => s.role === "staff" && s.lead ? "lead" : s.role;
  const ACTION = { login: "로그인", login_locked: "로그인 잠금", pin_changed: "PIN 변경", pin_reset: "PIN 초기화", unlock: "잠금 해제", staff_create: "직원 추가", staff_update: "직원 정보 수정", clean_alt: "청소표 비슷한 이름 맞춤", staff_activate: "재활성화", staff_deactivate: "비활성화", staff_move_dept: "부서 이동", staff_delete: "직원 삭제(30일 지나 실제 삭제)", staff_delete_scheduled: "직원 삭제 예정", staff_delete_cancelled: "직원 삭제 되돌리기", staff_set_role: "권한 변경", staff_set_lead: "책임자 지정·해제", settings_update: "설정 변경", bootstrap_super_admin: "프로그램 관리자 계정 생성", ops_reset: "초기화(보관 후 비우기)", ops_restore: "초기화 되살리기", ops_reset_denied: "초기화 거절(PIN)", ops_restore_denied: "되살리기 거절(PIN)", signup_request: "가입 신청", signup_approve: "가입 승인", signup_reject: "가입 거절" };
  // [web] 초기화(보관 후 비우기): 고를 수 있는 항목. 분실물·처리 이력·인수 확인·직원·설정·객실 목록은 대상이 아니다
  const RESET_COLS = [["roomSvc", "청소표 기록(퇴실 완료·청소 단계·재실 요청·VIP·담당 변경)"], ["deliveries", "불출"], ["tasks", "업무(이슈·요청·수리) — 처리 이력은 남음"], ["roomNotes", "객실 비고"], ["manualStays", "직접 추가한 예약"], ["stock", "수건 재고"], ["roomDays", "날짜별 객실 상태(예약표·청소표 반영분)"], ["stayIndex", "투숙 기간(예약표)"]];
  const rs = { counts: null, batches: null, msg: "", err: false, busy: false };
  async function resetCall(body) { const r = await window.OPS.callFn("ops-reset", body); if (r.status !== 200) throw new Error((r.data && r.data.error) || "처리하지 못했습니다."); return r.data; }
  async function resetLoad() { try { rs.counts = (await resetCall({ action: "preview" })).counts || {}; rs.batches = (await resetCall({ action: "batches" })).batches || []; } catch (e) { rs.msg = e.message; rs.err = true; } render(); }
  function resetCard() {
    const n = k => rs.counts ? (rs.counts[k] || 0) : "…", fmtB = b => new Date(b.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return `<section class="sp-card sp-reset"><h3>초기화 <span class="sp-c">보관 후 비우기 · SYSTEM OWNER 본인 PIN 필요</span></h3>
      <p class="sp-g">고른 기록을 <b>지우지 않고 보관함으로 옮긴 뒤</b> 화면에서 비웁니다. 아래 "보관된 초기화"에서 언제든 되살릴 수 있습니다.<br>
      <b>절대 비우지 않는 것</b>: 분실물 · 처리 이력 · 인수인계 기록 · 직원 계정 · 설정 · 객실 목록 · 의견함. 실행하면 감사 로그에 남습니다.</p>
      ${rs.msg ? `<p class="sp-msg ${rs.err ? "err" : ""}">${esc(rs.msg)}</p>` : ""}
      <form id="spReset" class="sp-form sp-resetf">
        <fieldset class="sp-cols"><legend>비울 항목</legend>${RESET_COLS.map(([k, t]) => `<label class="sp-chk"><input type="checkbox" name="col" value="${k}" ${k === "stayIndex" || k === "roomDays" ? "" : "checked"}> ${esc(t)} <span class="sp-c">${n(k)}건</span></label>`).join("")}</fieldset>
        <label>확인 문구 <span class="sp-c">"전체 초기화"라고 적기</span><input name="confirm" autocomplete="off" placeholder="전체 초기화"></label>
        <label>내 PIN<input name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="6자리"></label>
        <button class="btn sp-del" ${rs.busy ? "disabled" : ""}>보관 후 초기화</button></form>
      <h3 style="margin-top:16px">보관된 초기화</h3>
      ${rs.batches == null ? `<p class="sp-g">불러오는 중…</p>` : !rs.batches.length ? `<p class="sp-g">아직 없습니다.</p>` : `<div class="scroll"><table class="sp-t"><thead><tr><th>시각</th><th>건수</th><th>항목</th><th></th></tr></thead><tbody>${rs.batches.map(b => `<tr><td>${esc(fmtB(b))}</td><td>${b.n}</td><td>${esc(Object.keys(b.cols || {}).map(k => ((RESET_COLS.find(x => x[0] === k) || [k, k])[1].split("(")[0]) + " " + b.cols[k]).join(", "))}</td><td>${b.restored ? `<span class="sp-c">되살림</span>` : `<form class="sp-form sp-restoref" data-batch="${esc(b.batch)}"><input name="pin" type="password" inputmode="numeric" maxlength="6" placeholder="내 PIN" autocomplete="off"><button class="btn sm">되살리기</button></form>`}</td></tr>`).join("")}</tbody></table></div>`}
    </section>`;
  }
  // [2026-12-04 대표 결정] 직함은 부서별 고정 목록에서 고르고, 직함을 고르면 권한 등급이 자동으로 정해진다(docs/운영투입-감사-기준.md 6장).
  //   g = 권한 등급(staff 일반 · lead 책임자 · dept_admin 부서장 · super_admin 관리자), night = 프론트 야간 파트(본관·신관 모두, 설정 bothB)
  //   권한을 실제로 주는 것은 서버 함수(staff-admin)다: 부서장 지정은 관리자(OWNER)만, 책임자 지정은 부서장(자기 부서)·관리자(OWNER).
  //   관리자(OWNER) 계정은 이 화면에서 만들지 못한다(처음 한 번 만들기 전용) → 관리 부서에 추가하는 계정은 일반 권한
  const TITLES = {
    FO: [{ t: "매니저", g: "staff" }, { t: "야간 매니저", g: "staff", night: true }, { t: "총괄매니저", g: "lead" }, { t: "총괄 팀장", g: "dept_admin" }],
    // 2026-12-06 대표 지시: 키핑 팀장은 동마다 1명 → 직함도 "본관 · 신관 하우스키핑 팀장"으로 나눈다. 예전 "하우스키핑 팀장"은 목록에 없는 예전 직함으로 다룬다(권한은 그대로 · 직원 목록에 "직함 다시 고르기")
    // 이 파일은 로그인 전에 읽히고 js/model.js(직함 글자)는 로그인 뒤에 읽힌다(index.html OPS_APP_SCRIPTS) → 읽는 순간이 아니라 쓸 때 본다. 시험 tools/qa/ui-realorder.js
    HK: [{ t: "룸메이드", g: "staff" }, { get t() { return window.OPS.EZ_TITLE; }, g: "staff" }, { t: "하우스맨", g: "staff" }, { t: "본관 하우스키핑 팀장", g: "dept_admin" }, { t: "신관 하우스키핑 팀장", g: "dept_admin" }],
    FM: [{ t: "시설 매니저", g: "staff" }, { t: "시설 팀장", g: "dept_admin" }],   // 2027-01-01 대표 지시 "시설 매니저 만들기"(2026-12-04 "시설 팀장만"을 바꿈) → 시설 팀장 · 책임자도 승인
    MG: [{ t: "관리자", g: "super_admin" }]
  };
  // 634 「룸메이드 간편」: 이 직함이면 휴대폰이 간편 화면으로 고정된다. 간편 화면에는 동을 고르는 칸이 없어 담당 동이 있어야 한다
  const isEz = v => String(v || "").trim() === window.OPS.EZ_TITLE, EZ_NOTE = " · 글자가 크고 단추가 적은 화면 · 인스펙 체크 없이 부서장 · 하우스맨이 방을 직접 봄";
  const ezNoB = (dc, title, hb) => dc === "HK" && isEz(title) && !hb && !hbMine() && hbList().length > 1;
  const ezAskB = f => { f.querySelectorAll(".sp-ezb").forEach(n => n.remove()); const el = f.elements.home_b; el.insertAdjacentHTML("afterend", `<span class="sp-c warn sp-ezb" role="alert">「${esc(window.OPS.EZ_TITLE)}」은(는) 담당 동을 먼저 골라 주십시오</span>`); el.focus(); };   // 다시 그리지 않아 적던 값이 남음
  const titleOf = (dept, title) => (TITLES[dept] || []).find(x => x.t === title) || null;
  const leadMe = () => { const me = A(); return !!(me && me.lead && me.kind === "personal"); };   // 책임자 = 가입 승인만 하는 작은 창
  const supMe = () => { const me = A(); return !!(me && me.owner && me.kind === "personal"); };
  // 이 로그인이 줄 수 있는 직함만(권한 밖의 직함은 보이지 않는다): 부서장 = 일반·책임자까지, 관리자(OWNER) = 부서장까지. 관리 부서는 "관리자" 하나(권한은 일반으로 만들어짐)
  const grantable = dept => (TITLES[dept] || []).filter(x => dept === "MG" ? supMe() : x.g === "staff" || (x.g === "lead" && !leadMe()) || (x.g === "dept_admin" && supMe()));
  const GORD = { staff: 0, lead: 1, dept_admin: 2, super_admin: 3 };
  const downNote = (from, to) => GORD[to] < GORD[from] ? "\n※ 권한이 낮아집니다. 그 직원이 지금 쓰는 단추 일부(승인 · 배정 · 설정 등)가 보이지 않게 됩니다." : "";
  const newGrade = (dept, x) => !x ? "" : dept === "MG" ? "staff" : x.g;   // 새로 만들거나 바꿀 때 실제로 주는 등급
  const noTitle = dept => !grantable(dept).length;   // 내가 줄 수 있는 직함이 없는 부서(지금은 없음 — 직함 목록이 부서장뿐인 부서가 생기면)
  const gradeNote = (dept, title) => { const x = titleOf(dept, title); return noTitle(dept) && !x ? "이 부서의 직함은 관리자(OWNER)만 줄 수 있습니다. 관리자에게 요청하십시오" : !x ? "직함을 고르면 권한이 정해집니다" : "권한: " + GRADE[newGrade(dept, x)] + (x.night ? " · 프론트 야간 파트" : "") + (isEz(x.t) ? EZ_NOTE : "") + (dept === "MG" ? " · 관리자(OWNER) 권한은 여기서 줄 수 없습니다" : ""); };
  // 직함 고르기 칸. cur가 목록에 없으면(예전에 적은 직함) 맨 위에 "그대로 두기"로 보여 준다
  const titleSel = (dept, cur, attrs) => { const L = grantable(dept), has = L.some(x => x.t === cur);
    return `<select ${attrs} aria-label="직함"><option value="${has || !cur ? "" : esc(cur)}">${has || !cur ? "직함 고르기" : esc(cur) + " (그대로 두기)"}</option>${L.map(x => `<option value="${esc(x.t)}" ${x.t === cur ? "selected" : ""}>${esc(x.t)}</option>`).join("")}</select>`; };
  // 정보 수정의 권한 안내: 직함을 그대로 두면 지금 권한 그대로(직함 기준과 다르면 함께 보여 줌), 바꾸면 그 직함의 권한
  const editNote = (s, v) => { const dc = deptCode(s.dept_id), x = titleOf(dc, v); if (v !== (s.title || "")) return gradeNote(dc, v);
    return "지금 권한: " + roleName(s) + (x && newGrade(dc, x) !== gradeOf(s) ? " (직함 기준: " + GRADE[newGrade(dc, x)] + ")" : !x && v ? " · 예전 직함 — 목록에서 다시 골라 주십시오" : ""); };
  // 직함에 맞춰 권한을 맞춘다(승인·추가·수정 뒤). 실패하면 무엇이 안 됐는지 알려 준다. cur = 지금 저장된 { role, lead }
  async function applyGrade(uid, dept, x, cur) {
    const g = newGrade(dept, x), wantRole = g === "dept_admin" ? "dept_admin" : "staff", wantLead = g === "lead";
    let role = cur.role, lead = !!cur.lead;
    try {
      if (role !== wantRole) { await call({ action: "set_role", user_id: uid, role: wantRole }); role = wantRole; lead = false; }   // 서버가 권한을 바꿀 때 책임자 표시를 끈다
      if (role === "staff" && lead !== wantLead) await call({ action: "set_lead", user_id: uid, lead: wantLead });
    } catch (e) { throw new Error("직함은 저장했지만 권한(" + GRADE[g] + ")은 맞추지 못했습니다: " + (e && e.message || e) + " — 직원 목록의 권한 단추로 맞춰 주십시오."); }
  }
  // 직함을 다시 골라야 하는 계정인가(목록에 없는 직함 · 빈칸, 또는 직함 기준 권한과 지금 권한이 다름). 관리자(OWNER) · 관리 부서 제외
  const oddOf = s => { if (s.role === "super_admin") return false; const dc = deptCode(s.dept_id); if (dc === "MG") return false; const tx = titleOf(dc, s.title); return !tx || newGrade(dc, tx) !== gradeOf(s); };
  const st = { open: false, data: null, depts: [], logs: null, msg: "", err: false, shown: null, tab: "staff" };
  const fmt = t => { if (!t) return ""; const d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const A = () => window.OPS.Auth;
  // [web] 2026-12-03 프론트 야간 파트 = 운영 설정(ops_docs settings/main)의 bothB(계정 id 목록)에 넣는다 — 설정 화면 "본관·신관 모두 보는 직원"과 같은 값
  const bothHas = uid => !!(window.OPS_BOTHB && window.OPS_BOTHB.has(uid));
  async function setNight(uid, deptCodeFinal) {
    if (deptCodeFinal !== "FO") { st.msg += " (야간 파트는 프론트만 지정합니다.)"; render(); return; }
    try { if (!window.OPS_BOTHB) throw new Error("화면을 새로 고친 뒤 다시 해 주십시오"); await window.OPS_BOTHB.set(uid, true); st.msg += " 프론트 야간 파트로 지정했습니다."; }
    catch (e) { st.msg += " 다만 야간 파트 지정은 저장하지 못했습니다(" + (e && e.message || e) + "). 설정의 '프론트 야간 파트'에서 켜 주십시오."; st.err = true; }
    render();
  }

  async function call(body) {
    const r = await window.OPS.callFn("staff-admin", body);
    if (r.status !== 200) throw new Error(r.data && r.data.error || "처리하지 못했습니다.");
    return r.data;
  }
  async function load() {
    if (A().kind !== "personal") { st.data = null; return; }
    st.data = await call({ action: "list" });
    const { data } = await window.OPS.SB.from("departments").select("id, code, name").order("sort");
    if (data && data.length) st.depts = data;   // 다시 읽다 실패하면 앞서 읽은 부서 목록을 그대로 쓴다(승인 결과 글이 묻히지 않게)
    if (window.OPS.rosterReload) await window.OPS.rosterReload();   // 결정 574: 방금 승인 · 수정한 청소표 이름까지 담긴 계정 목록(다른 동 계정 포함)
    // 2026-12-28: 부서 · 계정 목록까지 와야 표를 그린다. 전에는 승인 대기 수를 세며 먼저 받은 목록만으로 그려, 느린 망에서 "이 부서의 직함은 관리자(OWNER)만…"이라는 틀린 안내가 보이고 「청소표 이름」 칸이 없었다(시험 DB에서 확인)
    st.ready = st.depts.length > 0; if (!st.ready) throw new Error("부서 목록을 읽지 못했습니다. 이 창을 닫았다가 다시 열어 주십시오.");
    if (A().view && st.data && st.data.staff) { const v = A(); st.data.settings = undefined; st.data.staff = st.data.staff.filter(x => { return deptCode(x.dept_id) === v.dept && (!v.homeB || !x.home_b || x.home_b === v.homeB) && (!v.lead || x.pending); }); }   // 636: 서버는 대표로 답한다 → staff-admin list와 같은 기준
    // 휴대폰 알림 켠 직원(대표 결정 487 · DB 규칙 0103) — OWNER · 부서장만, 0103 없는 서버면 카드 없음
    try { const r = await window.OPS.SB.rpc("push_coverage"); st.cov = r.error ? null : r.data; } catch (e) { st.cov = null; }
  }
  async function loadLogs() {
    const { data, error } = await window.OPS.SB.from("audit_logs").select("at, actor_id, action, target_id, before, after").order("at", { ascending: false }).limit(60);
    if (error) throw new Error("계정 기록을 읽지 못했습니다.");
    st.logs = data || [];
  }
  const deptName = id => (st.depts.find(d => d.id === id) || {}).name || "";
  const deptCode = id => (st.depts.find(d => d.id === id) || {}).code || "";
  const nameOf = id => { const s = st.data && st.data.staff.find(x => x.user_id === id); return s ? s.name : (id ? id.slice(0, 8) : "시스템"); };

  // ---- 2026-12-28 대표 결정 574 = 가: 가입 승인 때 「청소표 이름」도 고른다(키핑만). 시스템이 이름을 대신 정하지 않는다 — 똑같을 때만 저절로 맞고, 나머지는 사람이 고른다
  const nn = v => String(v == null ? "" : v).replace(/\s+/g, "").toLowerCase();
  const sheetInfo = () => { try { return (window.OPS.sheetNames && window.OPS.sheetNames()) || null; } catch (e) { return null; } };
  // 이 이름(계정 이름 · 청소표 이름)을 이미 쓰는 다른 활성 키핑 계정. 부서장 목록에는 다른 동 계정이 없어 업무 화면의 계정 목록도 함께 본다
  function cnOwner(name, uid, si) {
    const k = nn(name); if (!k) return null;
    const mine = (st.data && st.data.staff) || [], known = new Set(mine.map(x => x.user_id));
    const L = mine.filter(x => x.active && !x.pending && deptCode(x.dept_id) === "HK").map(x => ({ uid: x.user_id, name: x.name, clean: x.clean_name }))
      .concat((((si || sheetInfo() || {}).acc) || []).filter(x => !known.has(x.uid)).map(x => ({ uid: x.uid, name: x.name, clean: x.clean, away: true })))
      .concat(mine.filter(x => x.pending && deptCode(x.dept_id) === "HK").map(x => ({ uid: x.user_id, name: x.name, wait: true })));   // 승인을 기다리는 다른 신청자의 이름도(그 사람 것일 수 있음)
    return L.find(a => a.uid !== uid && (nn(a.name) === k || nn(a.clean) === k)) || null;
  }
  // 2026-12-28: 청소표 위 「계정 없는 이름」 상자를 없애며 그 상자에만 있던 것 두 가지를 여기로 — ① 청소표에서 아직 계정이 없는 이름(누르면 칸에 채워짐, 저장은 사람이) ② 두 계정이 같은 이름을 쓰는 중
  const cnFree = s => { const si = sheetInfo(), L = ((si || {}).names || []).filter(x => !cnOwner(x.n, "", si)), hb = s.home_b || hbMine(); if (!L.length) return "";
    const near = L.filter(x => !hb || !x.b.length || x.b.includes(hb)), show = near.concat(L.filter(x => !near.includes(x)));
    return `<div class="sp-cnf"><span class="sp-c">${si.today ? "오늘" : esc(si.date.slice(5).replace("-", "/"))} 청소표에서 아직 계정이 없는 이름 ${show.length}개 — 누르면 「청소표 이름」 칸에 채워집니다</span><div>${show.map(x => `<button type="button" class="btn sm" data-sp="cnfill" data-v="${esc(x.n)}" data-noi18n>${esc(x.n)}</button>`).join("")}</div></div>`; };
  const cnTwin = s => { if (!s.active || s.pending || deptCode(s.dept_id) !== "HK") return ""; const si = sheetInfo(), o = [s.clean_name, s.name].filter(Boolean).map(n => ({ n, o: cnOwner(n, s.user_id, si) })).find(x => x.o && !x.o.wait);
    return o ? ` <span class="sx wait sp-twin" title="${esc(cnDup(o.n, o.o))}">「<span data-noi18n>${esc(o.n)}</span>」 <span data-noi18n>${esc(o.o.name)}</span> 계정도 씀 — 같은 방이 보임</span>` : ""; };
  // 결정 632(0122): 이 직원으로 기억한 다른 표기(고치는 곳은 「오늘 배정」)
  const cnAlt = s => { if (!s.active || s.pending || deptCode(s.dept_id) !== "HK" || !window.OPS.cleanAlts) return ""; const K = [s.name, s.clean_name].filter(Boolean).map(nn), L = [...new Set(window.OPS.cleanAlts().filter(a => (a.s === "auto" || a.s === "ok") && K.includes(a.k) && (!s.home_b || s.home_b === a.b)).map(a => a.n))];
    return L.length ? ` <span class="sp-c sp-alt">비슷한 표기: <span data-noi18n>${esc(L.join(" · "))}</span></span>` : ""; };
  const cnDup = (n, o) => o.wait ? `「${n}」은(는) 승인을 기다리는 다른 신청자의 이름과 같습니다. 같은 사람인지 확인하세요 — 둘 다 쓰면 두 사람에게 같은 방이 보입니다.` : `「${n}」은(는) 이미 ${o.name} 계정이 쓰는 이름입니다. 그대로 두면 두 사람에게 같은 방이 보입니다. ${o.away ? "그 계정을 안 쓰면 그 동 부서장이나 관리자(OWNER)에게 비워 달라고 하세요." : "안 쓰는 계정이면 아래 직원 목록 [정보 수정]에서 청소표 이름을 비우세요."}`;
  // 고른 값: auto(가입 이름이 청소표에 그대로 있음) · ""(안 고름) · same(이름과 같음) · type(직접 적기) · n:<청소표 이름>
  function cnPick(s, si) {
    if (((si || {}).names || []).some(x => nn(x.n) === nn(s.name))) return { k: "auto", name: "" };
    const p = (st.pv || {})[s.user_id] || {}, v = p.cs || "";
    return v === "type" ? { k: "type", name: String(p.ct || "").trim() } : v.slice(0, 2) === "n:" ? { k: "name", name: v.slice(2) } : { k: v, name: "" };
  }
  function cnNote(s, title, si) {
    const p = cnPick(s, si), n = p.name || (p.k === "auto" || p.k === "same" ? s.name : ""), o = n ? cnOwner(n, s.user_id, si) : null;
    if (o) return `<span class="sp-cnn warn">${esc(cnDup(n, o))}</span>`;
    if (p.k === "auto") return `<span class="sp-cnn">「${esc(s.name)}」 방이 바로 보입니다</span>`;
    if (p.k === "same") return `<span class="sp-cnn">청소표 담당 칸에 「${esc(s.name)}」(으)로 적어야 방이 보입니다</span>`;
    if (n) return `<span class="sp-cnn">「${esc(n)}」 방이 이 직원에게 보입니다</span>`;
    return title && !window.OPS.isMaidTitle(title) ? `<span class="sp-cnn">방을 직접 맡지 않으면 안 정해도 됩니다</span>` : `<span class="sp-cnn warn">청소표 이름을 안 정하면 방이 안 보입니다</span>`;
  }
  function cnCell(s, title, si) {
    const p = cnPick(s, si), hb = s.home_b || hbMine(), L = (si && si.names) || [], free = [], taken = [];
    if (p.k === "auto") return `<span class="sx ok sp-cna">✓ 이름과 같음</span>${cnNote(s, title, si)}`;
    L.forEach(x => { const o = cnOwner(x.n, s.user_id, si); (o ? taken : free).push({ n: x.n, b: x.b, o }); });
    const near = free.filter(x => !hb || !x.b.length || x.b.includes(hb)), far = free.filter(x => !near.includes(x)), cur = p.k === "name" ? "n:" + p.name : p.k;
    const op = (v, t) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(t)}</option>`, grp = (t, G, f) => (G.length ? `<optgroup label="${esc(t)}">${G.map(x => op("n:" + x.n, f ? f(x) : x.n)).join("")}</optgroup>` : "");
    const day = si && si.date ? (si.today ? "오늘" : si.date.slice(5).replace("-", "/")) + " 청소표" : "";
    // 고른 이름이 그 사이 청소표에서 빠졌어도 고른 값은 남긴다(조용히 풀리지 않게)
    const lost = p.k === "name" && !L.some(x => x.n === p.name) ? op(cur, p.name) : "";
    return `<select class="sp-cs" aria-label="${esc(s.name)} 청소표 이름">${op("", "청소표 이름 고르기")}${lost}${grp(day + (hb && hbList().length > 1 ? " · " + hbName(hb) : ""), near)}${grp(day + " · 다른 동", far)}${op("same", "이름과 같음 (" + s.name + ")")}${op("type", "직접 적기")}${grp("이미 다른 계정이 쓰는 이름", taken, x => `${x.n} (${x.o.wait ? "승인 대기" : x.o.name})`)}</select>
      ${p.k === "type" ? `<input class="sp-ct" maxlength="20" autocomplete="off" aria-label="${esc(s.name)} 청소표 이름 직접 적기" placeholder="담당 칸에 적히는 그대로" value="${esc(((st.pv || {})[s.user_id] || {}).ct || "")}">` : ""}${cnNote(s, title, si)}`;
  }
  // 승인은 됐는데 이름만 저장하지 못했을 때: 정해질 때까지 남는 한 줄 + [다시]
  const cnFail = () => { const f = st.cnFail, s = f && st.data && st.data.staff.find(x => x.user_id === f.uid); return s && s.active && !s.pending && !s.clean_name ? f : null; };
  const cnFailBar = () => { const f = cnFail(); return f ? `<div class="sp-msg err sp-cnf" role="alert"><span>${esc(f.name)} — 승인은 됐지만 청소표 이름 「${esc(f.clean)}」은(는) 저장하지 못했습니다. [다시]를 누르면 이름만 저장합니다. <span class="sp-c">${esc(f.why)}</span></span><button type="button" class="btn sm" data-sp="cnretry">다시</button></div>` : ""; };

  function status(s) {
    const g = s.guard || {};
    if (s.pending) return `<span class="sx wait">승인 대기</span>`;
    if (s.delete_at) return `<span class="sx hot">삭제 예정(${Math.max(0, Math.ceil((new Date(s.delete_at) - new Date()) / 86400000))}일 남음)</span>`;   // 0039: 30일 안 되돌리기
    if (!s.active) return `<span class="sx off">비활성</span>`;
    if (g.admin_lock) return `<span class="sx hot">잠김(관리자 해제)</span>`;
    if (g.locked_until && new Date(g.locked_until) > new Date()) return `<span class="sx hot">잠김 ~${fmt(g.locked_until)}</span>`;
    if (s.must_change_pin) return `<span class="sx wait">임시 PIN</span>`;
    return `<span class="sx ok">사용 중</span>`;
  }

  function render() {
    const box = document.getElementById("staffPanel"); if (!box) return;
    const me = A(), sup = me.owner && me.kind === "personal";
    let body = "";
    if (me.kind === "legacy" && me.legacyOwner) {
      body = `<section class="sp-card"><h3>개인 프로그램 관리자 계정 만들기</h3>
        <p class="sp-g">처음 한 번만 합니다. 만든 뒤에는 이 계정(부서 공용)이 아니라 <b>개인 아이디</b>로 로그인해 직원을 등록합니다. 임시 PIN은 한 번만 보이니 바로 적어 두십시오.</p>
        <form id="spBoot" class="sp-form"><label>이름 <span class="sp-c">로그인 아이디</span><input name="name" required maxlength="20" placeholder="예: 홍길동"></label><label>직함<select name="title"><option value="관리자">관리자</option></select></label><button class="btn main">만들기</button></form></section>`;
    } else if (st.data && st.ready) {
      const tabs = [["staff", "직원·권한"]].concat(sup ? [["settings", "일반 설정"], ["audit", "계정 기록"]] : []);
      body = leadMe() ? "" : `<div class="sp-tabs">${tabs.map(([k, n]) => `<button type="button" data-sptab="${k}" aria-pressed="${st.tab === k}">${n}</button>`).join("")}</div>`;
      if (st.tab === "staff") {
        const addDept = sup ? (st.addDept && st.depts.some(d => d.code === st.addDept) ? st.addDept : (st.depts.filter(d => d.code !== "MN")[0] || {}).code || "FO") : deptCode(st.data.me.dept_id);
        const pend = st.data.staff.filter(x => x.pending), pv = id => (st.pv || {})[id] || {};   // pv: 목록을 다시 불러와도 고른 직함·부서 유지
        const pd = s => sup && pv(s.user_id).dept ? pv(s.user_id).dept : deptCode(s.dept_id);   // 승인할 부서(관리자가 바꿀 수 있음)
        const pt = s => { const t = pv(s.user_id).title != null ? pv(s.user_id).title : s.title || ""; return titleOf(pd(s), t) && grantable(pd(s)).some(x => x.t === t) ? t : ""; };
        const si = pend.some(x => pd(x) === "HK") ? sheetInfo() : null, cnCol = pend.some(x => pd(x) === "HK");   // 결정 574: 키핑 신청이 있을 때만 「청소표 이름」 칸
        body += `<section class="sp-card sp-pend" id="spPend"><h3>가입 신청 · 승인 대기${pend.length ? `<span class="sp-n">${pend.length}</span>` : ""}</h3>
          <p class="sp-g">직원이 로그인 화면에서 부서를 고르고 <b>이름 + PIN</b>으로 신청한 것입니다. 본인이 맞는지 확인하고 <b>직함을 고른 뒤</b> 승인하십시오. 직함에 따라 권한이 자동으로 정해집니다. 승인하면 바로 그 이름과 PIN으로 들어옵니다. 모르는 이름은 거절하십시오(계정이 지워집니다).${sup ? "" : leadMe() ? " 우리 부서 신청만 보입니다. PIN 초기화 · 비활성화 같은 다른 계정 일은 부서장이나 관리자(OWNER)에게 요청하십시오." : " 부서장은 자기 부서 신청만 보입니다."}</p>
          ${pend.length ? `<div class="scroll"><table class="sp-t"><thead><tr><th>이름</th><th>신청 부서</th><th>신청 시각</th><th>직함 → 권한</th>${cnCol ? "<th>청소표 이름</th>" : ""}<th></th></tr></thead><tbody>
          ${pend.map(s => `<tr data-pu="${s.user_id}"><td><b>${esc(s.name)}</b> <span class="sp-c">${esc(s.login_id)}</span></td>
            <td>${sup ? `<select class="sp-pd" aria-label="부서">${st.depts.filter(d => ["FO", "HK", "FM"].includes(d.code)).map(d => `<option value="${esc(d.code)}" ${(pv(s.user_id).dept ? pv(s.user_id).dept === d.code : d.id === s.dept_id) ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>` : esc(deptName(s.dept_id))}</td>
            <td class="sp-at">${fmt(s.created_at)}</td>
            <td>${titleSel(pd(s), pt(s), 'class="sp-pt"')}<span class="sp-c sp-gr">${esc(gradeNote(pd(s), pt(s)))}</span></td>
            ${cnCol ? (pd(s) === "HK" ? `<td class="sp-cnc">${cnCell(s, pt(s), si)}</td>` : `<td class="sp-cnc none"></td>`) : ""}
            <td class="sp-a"><button type="button" class="btn sm main" data-sp="approve" data-u="${s.user_id}" ${noTitle(pd(s)) ? "disabled" : ""}>승인</button><button type="button" class="btn sm sp-del" data-sp="reject" data-u="${s.user_id}">거절</button></td></tr>`).join("")}
          </tbody></table></div>` : `<p class="sp-g">승인 대기 중인 신청이 없습니다.</p>`}</section>
          ${leadMe() ? "" : `${covCard()}
          <details class="sp-card" id="spAddBox" ${st.addOpen ? "open" : ""}><summary><b>직원 직접 추가</b> <span class="sp-c">예외 — 보통은 직원이 가입 신청하고 여기서 승인</span></summary>
          <p class="sp-g">휴대폰이 없거나 직접 신청하기 어려운 직원만 여기서 만듭니다. 저장하면 <b>임시 PIN이 한 번만</b> 나옵니다 — 직원에게 직접 전하고, 직원은 첫 로그인 때 자기 PIN으로 바꿉니다.</p>
          <form id="spAdd" class="sp-form">
            ${sup ? `<label>부서<select name="dept_code" id="spDept">${st.depts.filter(d => d.code !== "MN").map(d => `<option value="${esc(d.code)}" ${d.code === addDept ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>` : `<label>부서<input value="${esc(deptName(st.data.me.dept_id))}" disabled></label>`}
            <label>이름<input name="name" required maxlength="20" placeholder="예: 홍길동"></label>
            <label>직함 <span class="sp-c" id="spGrade">${esc(gradeNote(addDept, st.addTitle || ""))}</span>${titleSel(addDept, titleOf(addDept, st.addTitle || "") ? st.addTitle : "", 'name="title" id="spTitle" required')}</label>
            <label>아이디 <span class="sp-c">같은 이름이 있을 때만</span><input name="login_id" maxlength="20" placeholder="비우면 이름 (예: 홍길동2)"></label>
            ${addDept === "HK" && hbList().length > 1 ? `<label>담당 동 <span class="sp-c">이 동 방만 누를 수 있습니다</span><select name="home_b">${hbMine() ? "" : `<option value="">동 고르기</option>`}${hbOpts().map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select></label>` : ""}
            <button class="btn main" ${noTitle(addDept) ? "disabled" : ""}>추가</button></form></details>
          <section class="sp-card"><h3>직원 목록 <span class="sp-c">${st.data.staff.filter(x => !x.pending).length}명</span>${(n => n ? ` <span class="sx wait sp-tfixn">직함 다시 고를 직원 ${n}명</span>` : "")(st.data.staff.filter(x => !x.pending && oddOf(x)).length)}</h3>
          <div class="scroll"><table class="sp-t"><thead><tr><th>이름</th><th>아이디</th><th>부서</th><th>권한</th><th>상태</th><th>최근 로그인</th><th></th></tr></thead><tbody>
          ${st.data.staff.filter(x => !x.pending).map(s => {
            const self = s.user_id === st.data.me.user_id, isSup = s.role === "super_admin";
            const locked = s.guard && (s.guard.admin_lock || (s.guard.locked_until && new Date(s.guard.locked_until) > new Date()));
            const acts = isSup ? "" : [
              `<button type="button" class="btn sm" data-sp="edit" data-u="${s.user_id}">정보 수정</button>`,
              `<button type="button" class="btn sm" data-sp="reset_pin" data-u="${s.user_id}">PIN 초기화</button>`,
              locked ? `<button type="button" class="btn sm" data-sp="unlock" data-u="${s.user_id}">잠금 해제</button>` : "",
              self ? "" : s.delete_at ? `<button type="button" class="btn sm" data-sp="undelete" data-u="${s.user_id}">삭제 되돌리기</button>`
                : `<button type="button" class="btn sm" data-sp="set_active" data-u="${s.user_id}" data-v="${!s.active}">${s.active ? "비활성화" : "재활성화"}</button>`,
              sup && !self ? `<button type="button" class="btn sm" data-sp="set_role" data-u="${s.user_id}" data-v="${s.role === "dept_admin" ? "staff" : "dept_admin"}">${s.role === "dept_admin" ? "부서장 해제" : "부서장 지정"}</button>` : "",
              s.role === "staff" && s.active && !self ? `<button type="button" class="btn sm sp-lead" data-sp="set_lead" data-u="${s.user_id}" data-v="${!s.lead}">${s.lead ? "책임자 해제" : "책임자 지정"}</button>` : "",
              self || s.delete_at ? "" : `<button type="button" class="btn sm sp-del" data-sp="delete" data-u="${s.user_id}">삭제</button>`,
              sup && !self ? `<select class="sp-mv" data-sp="move_dept" data-u="${s.user_id}" aria-label="부서 이동">${st.depts.filter(d => d.code !== "MN" || d.id === s.dept_id).map(d => `<option value="${esc(d.code)}" ${d.id === s.dept_id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>` : ""
            ].join("");
            // 직함이 고정 목록에 없거나(예전에 적은 직함 · 빈칸) 직함 기준 권한과 지금 권한이 다르면 알려 준다(관리 부서 제외)
            const dc = deptCode(s.dept_id), tx = titleOf(dc, s.title), oddT = isSup || dc === "MG" ? "" : !tx ? "직함 다시 고르기" : newGrade(dc, tx) !== gradeOf(s) ? `직함 기준(${GRADE[newGrade(dc, tx)]})과 다름` : "";
            const oddTip = !oddT ? "" : !tx ? "직함을 고정 목록에서 다시 골라 주십시오. 고르기 전까지 권한은 지금 그대로입니다" : `이 직함의 기준 권한은 ${GRADE[newGrade(dc, tx)]}입니다. 직함을 다시 고르면 맞춰집니다`;
            // 2026-12-06 표시를 누르면 바로 그 줄의 정보 수정이 열린다(풍선 글은 휴대폰에서 보이지 않음). 부서장 직함은 관리자(OWNER)만 줄 수 있어, 부서장 줄은 관리자(OWNER)에게만 단추
            const odd = !oddT ? "" : supMe() || s.role === "staff" ? `<button type="button" class="sx wait sp-tfix" data-sp="tfix" data-u="${s.user_id}" title="${esc(oddTip)}">${esc(oddT)} ›</button>` : `<span class="sx wait sp-tfix" title="${esc(oddTip)} · 관리자(OWNER)가 바꿉니다">${esc(oddT)}</span>`;
            const editRow = st.edit === s.user_id && !isSup ? `<tr class="sp-editr"><td colspan="7"><form id="spEdit" class="sp-form" data-u="${s.user_id}"><label>이름<input name="name" required maxlength="20" value="${esc(s.name)}"></label>
              <label>직함 <span class="sp-c" id="spEGrade">${esc(editNote(s, s.title || ""))}</span>${titleSel(dc, s.title || "", 'name="title" id="spETitle"')}</label>
              <label>아이디 <span class="sp-c">보통 이름과 같게</span><input name="login_id" maxlength="20" value="${esc(s.login_id)}"></label>
              ${dc === "HK" ? `<label>청소표 이름 <span class="sp-c">구글 청소표 담당 칸에 적히는 그대로 · 이름과 같으면 비움</span><input name="clean_name" maxlength="20" value="${esc(s.clean_name || "")}" placeholder="${esc(s.name)}"></label>${cnFree(s)}` : ""}
              ${dc === "HK" && hbList().length > 1 ? `<label>담당 동 <span class="sp-c">이 동 방만 누를 수 있습니다</span><select name="home_b">${hbMine() ? "" : `<option value="">정하지 않음</option>`}${hbOpts().map(b => `<option value="${esc(b.id)}" ${s.home_b === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>` : ""}
              <button class="btn main">저장</button><button type="button" class="btn" data-sp="edit_close">취소</button></form></td></tr>` : "";
            return `<tr class="${s.active ? "" : "sp-off"}"><td><b>${esc(s.name)}</b>${s.title ? ` <span class="sp-c">${esc(s.title)}</span>` : ""}${s.clean_name && deptCode(s.dept_id) === "HK" ? ` <span class="sp-c sp-cn">청소표: ${esc(s.clean_name)}</span>` : ""}${cnAlt(s)}${cnTwin(s)}${deptCode(s.dept_id) === "HK" && hbList().length > 1 && s.active ? (s.home_b ? ` <span class="sp-c sp-hb">${esc(hbName(s.home_b))}</span>` : ` <span class="sx wait sp-hb">담당 동 없음</span>`) : ""}${odd}${bothHas(s.user_id) ? ` <span class="sx ok sp-both" title="설정의 '프론트 야간 파트'에 켜져 있음">야간 파트</span>` : ""}</td><td>${esc(s.login_id)}</td><td>${esc(deptName(s.dept_id))}</td><td>${roleName(s)}</td><td>${status(s)}${s.guard && s.guard.failed_count ? ` <span class="sp-c">실패 ${s.guard.failed_count}</span>` : ""}</td><td>${fmt(s.guard && s.guard.last_login_at)}</td><td class="sp-a">${acts}</td></tr>${editRow}`;
          }).join("")}</tbody></table></div>
          <p class="sp-g">비활성화해도 그 직원이 남긴 업무 기록은 지워지지 않습니다. 잠금: PIN을 10번 틀리면 30분, 그 뒤 5번 틀릴 때마다 다시 30분. 시간이 지나면 저절로 풀리고, 급하면 [잠금 해제].</p></section>`}`;
      } else if (st.tab === "settings") {
        const s = st.data.settings || {};
        if (rs.counts == null && !rs.loading) { rs.loading = true; resetLoad(); }
        body += `<section class="sp-card"><h3>일반 설정</h3><form id="spSet" class="sp-form">
          <label>자동 로그아웃(분)<input name="idle_logout_min" type="number" min="1" max="1440" value="${esc(s.idle_logout_min || 30)}"></label>
          <label class="sp-chk"><input type="checkbox" name="legacy_dept_login" ${s.legacy_dept_login ? "checked" : ""}> 부서 공용 PIN(4자리) 로그인 허용 — 끄면 <b>즉시</b> 로그인 화면에서 공용 PIN이 사라지고, 이미 공용 PIN으로 열려 있는 기기도 기록을 읽고 쓰지 못합니다</label>
          <label class="sp-chk"><input type="checkbox" disabled ${s.otp_required ? "checked" : ""}> 관리자 2단계 인증(OTP) — 보류</label>
          <button class="btn main">저장</button></form>
          <p class="sp-g">부서장은 직원·권한 탭에서 직함으로 정합니다(직원별 지정·해제 단추도 있습니다). 화면 조작이 없으면 설정한 시간 뒤 자동으로 로그인 화면으로 돌아갑니다.</p></section>` + resetCard();
      } else {
        body += `<section class="sp-card"><h3>계정 기록 <span class="sp-c">최근 60건</span></h3>${st.logs ? `<div class="scroll"><table class="sp-t"><thead><tr><th>시각</th><th>누가</th><th>무엇을</th><th>대상</th></tr></thead><tbody>
          ${st.logs.map(l => `<tr><td>${fmt(l.at)}</td><td>${esc(nameOf(l.actor_id))}</td><td>${esc(ACTION[l.action] || l.action)}</td><td>${esc(l.target_id && l.target_id !== l.actor_id ? (l.before && l.before.name && l.action === "staff_delete" ? l.before.name : nameOf(l.target_id)) : "")}${l.after && l.after.login_id ? " (" + esc(l.after.login_id) + ")" : ""}</td></tr>`).join("")}</tbody></table></div>` : "불러오는 중…"}</section>`;
      }
    } else body = st.err ? "" : `<p class="sp-g" role="status">불러오는 중…</p>`;
    box.innerHTML = `<div class="sp-head"><b>${leadMe() ? "가입 승인" : "일반 설정 · 직원·권한"}</b><button type="button" class="x2" data-sp="close" aria-label="닫기">×</button></div>
      ${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}">${esc(st.msg)}</p>` : ""}
      ${cnFailBar()}
      ${st.shown ? `<div class="sp-pin"><span>${esc(st.shown.name)} 임시 PIN</span><b>${esc(st.shown.pin)}</b><span>아이디 <b>${esc(st.shown.login_id || "")}</b> · 이 화면을 닫으면 다시 볼 수 없습니다</span><button type="button" class="btn sm" data-sp="hidepin">확인했습니다</button></div>` : ""}
      ${body}`;
  }

  // 휴대폰 알림 켬 n / 전체 m + 안 켠 직원 이름(결정 487). 기기 종류 · 주소는 받지도 보이지도 않는다
  function covCard() {
    const c = st.cov; if (!c || !c.total) return "";
    const DN = { FO: "프론트", HK: "키핑", FM: "시설", MG: "관리" }, off = (c.people || []).filter(x => !x.on);
    const scope = c.scope === "all" ? "전체" : (DN[c.dept] || "우리 부서") + (c.dept === "HK" ? (c.noHomeB ? " 전체(담당 동 없음 — 내 담당 동을 정하면 그 동만)" : c.b ? " · " + hbName(c.b) : "") : "");
    return `<section class="sp-card" id="spPush"><h3>휴대폰 알림 켬 <b>${c.on}</b> / 전체 ${c.total} <span class="sp-c">${esc(scope)}</span></h3>
      ${c.scope === "all" && (c.byDept || []).length > 1 ? `<p class="sp-g">${c.byDept.map(d => `${esc(DN[d.dept] || d.dept || "부서 없음")} ${d.on}/${d.total}`).join(" · ")}</p>` : ""}
      ${off.length ? `<p class="sp-g"><b>안 켠 직원 ${off.length}명</b>: ${off.map(x => esc(x.name)).join(" · ")}</p>` : `<p class="sp-g">모두 켰습니다.</p>`}
      <p class="sp-g">켬 = 최근 30일 안에 이 직원의 기기가 알림을 켠 상태입니다(머리줄 [잠금 화면 알림] → [알림 받기]). 켰어도 휴대폰 설정에서 알림을 막으면 오지 않을 수 있습니다. 긴급 알림(사람 · 불)은 켠 기기에만 휴대폰으로 갑니다.</p></section>`;
  }
  async function act(fn, okMsg) {
    st.msg = "처리 중…"; st.err = false; st.msgAdd = ""; render();
    try { const r = await fn(); st.msg = (okMsg || "처리했습니다.") + (st.msgAdd || "") + (r && r.warn ? " 다만 " + r.warn : ""); st.err = !!(r && r.warn); await load(); paintBadge(); if (st.tab === "audit") await loadLogs(); return r; }
    catch (e) { st.msg = e.message; st.err = true; }
    finally { render(); }
  }

  function open(tab) {
    if (tab) st.tab = tab;
    let box = document.getElementById("staffPanel");
    if (!box) { box = document.createElement("div"); box.id = "staffPanel"; box.className = "sp"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "일반 설정 · 직원·권한"); document.body.appendChild(box); }
    box.hidden = false; st.open = true; st.msg = ""; st.err = false; render();
    load().then(render).catch(e => { st.msg = e.message; st.err = true; render(); });
  }

  document.addEventListener("click", async e => {
    const box = document.getElementById("staffPanel");
    if (e.target.closest("#staffBtn")) { open(); return; }
    const so = e.target.closest("[data-staffopen]"); if (so) { open(so.dataset.staffopen); return; }   // 설정 탭의 "직원·계정 관리"에서
    if (!box || box.hidden || !box.contains(e.target)) return;
    const t = e.target.closest("[data-sptab]");
    if (t) { st.tab = t.dataset.sptab; st.msg = ""; render(); if (st.tab === "audit") { await loadLogs().catch(err => { st.msg = err.message; st.err = true; }); render(); } return; }
    const b = e.target.closest("button[data-sp]"); if (!b) return;
    const a = b.dataset.sp, u = b.dataset.u;
    if (a === "close") { box.hidden = true; st.open = false; st.shown = null; return; }
    if (a === "hidepin") { st.shown = null; render(); return; }
    const s = st.data && st.data.staff.find(x => x.user_id === u);
    if (a === "approve" || a === "reject") {
      const tr = b.closest("tr"), q = c => tr && tr.querySelector(c);
      if (a === "reject") { if (!confirm((s ? s.name : "") + " 가입 신청을 거절합니다. 신청한 계정이 지워집니다.")) return; await act(() => call({ action: "reject", user_id: u }), (s ? s.name : "") + " 가입 신청을 거절했습니다."); }
      else {
        const body = { action: "approve", user_id: u, title: q(".sp-pt") ? q(".sp-pt").value : "" };
        if (q(".sp-pd")) body.dept_code = q(".sp-pd").value;
        const fd = body.dept_code || deptCode(s && s.dept_id), x = titleOf(fd, body.title);
        if (!x) { st.msg = (s ? s.name + " — " : "") + "직함을 골라 주십시오. 직함에 따라 권한이 정해집니다."; st.err = true; render(); return; }
        if (ezNoB(fd, x.t, s && s.home_b)) { st.msg = `${s.name} — 담당 동이 비어 있어 「${x.t}」(으)로 바로 승인할 수 없습니다. 「룸메이드」로 승인한 뒤 직원 목록 [정보 수정]에서 담당 동과 「${x.t}」을(를) 골라 주십시오.`; st.err = true; render(); return; }
        const g = newGrade(fd, x);
        if (g === "dept_admin") body.role = "dept_admin";   // 부서장 지정은 서버가 관리자(OWNER)에게만 허용
        const cn = fd === "HK" && s ? cnPick(s, sheetInfo()) : { k: "", name: "" };   // 결정 574: 승인한 뒤 고른 청소표 이름을 이어서 저장(안 골라도 승인됨)
        const cnMsg = !cn.k || (cn.k === "type" && !cn.name) ? (fd === "HK" && window.OPS.isMaidTitle(x.t) ? " 청소표 이름은 아직 안 정했습니다 — 직원 목록 [정보 수정]에서 정하면 방이 보입니다." : "") : "";
        const lead = leadMe(); if (lead && cn.name) body.clean_name = cn.name;   // 책임자는 승인 뒤 계정을 고칠 수 없어 이름을 승인과 함께 저장
        const r = await act(async () => { const d = await call(body);
          if (cn.name && lead) st.msgAdd = ` 청소표 이름 「${cn.name}」(으)로 맞췄습니다.`; else if (cn.name) { try { await call({ action: "update", user_id: u, clean_name: cn.name }); st.msgAdd = ` 청소표 이름 「${cn.name}」(으)로 맞췄습니다.`; } catch (e) { st.cnFail = { uid: u, name: s.name, clean: cn.name, why: e && e.message || String(e) }; } }
          if (g === "lead") await applyGrade(u, fd, x, { role: "staff", lead: false }); return d; },
          (s ? s.name : "") + " 승인했습니다(" + x.t + " · 권한 " + GRADE[g] + (hbMine() && s && !s.home_b ? " · 담당 동 " + hbName(hbMine()) : "") + "). 이제 그 이름과 PIN으로 들어올 수 있습니다." + cnMsg);   // 0061: 서버가 승인한 부서장의 동으로 정함
        if (r && x.night) await setNight(u, fd);
        if (r && st.pv) delete st.pv[u];
      }
      paintBadge(); return;
    }
    if (a === "cnfill") { const i = document.querySelector('#spEdit input[name="clean_name"]'); if (i) { i.value = b.dataset.v; i.focus(); } return; }
    if (a === "cnretry") { const f = cnFail(); if (f) await act(() => call({ action: "update", user_id: f.uid, clean_name: f.clean }), `${f.name} — 청소표 이름 「${f.clean}」(으)로 맞췄습니다.`); return; }
    if (a === "reset_pin") {
      if (!confirm((s ? s.name : "") + " 직원의 PIN을 초기화합니다. 지금 PIN은 쓸 수 없게 됩니다.")) return;
      const r = await act(() => call({ action: "reset_pin", user_id: u }), "PIN을 초기화했습니다.");
      if (r && r.temp_pin) { st.shown = { name: s ? s.name : "", pin: r.temp_pin, login_id: s && s.login_id }; render(); }
    } else if (a === "unlock") await act(() => call({ action: "unlock", user_id: u }), "잠금을 풀었습니다.");
    else if (a === "set_active") { const v = b.dataset.v === "true"; if (!v && !confirm((s ? s.name : "") + " 직원을 비활성화합니다. 로그인된 기기도 끊깁니다. 기록은 남습니다.")) return; await act(() => call({ action: "set_active", user_id: u, active: v }), v ? "다시 쓸 수 있게 했습니다." : "비활성화했습니다."); }
    else if (a === "delete") {
      if (!confirm((s ? s.name : "") + " 직원을 삭제합니다.\n\n· 지금 바로 로그인할 수 없게 되고, 30일 뒤 로그인 계정과 직원 정보가 지워집니다.\n· 30일 안에는 [삭제 되돌리기]로 다시 쓸 수 있습니다.\n· 그동안 남긴 업무 기록과 작성자 이름은 그대로 남습니다.\n· 잠시 쉬는 직원이면 삭제 대신 '비활성화'를 쓰십시오.")) return;
      await act(() => call({ action: "delete", user_id: u }), "삭제 예정으로 바꿨습니다. 30일 뒤 지워지며, 그 전에는 [삭제 되돌리기]로 다시 쓸 수 있습니다.");
    }
    else if (a === "undelete") await act(() => call({ action: "undelete", user_id: u }), "삭제를 되돌렸습니다. 다시 그 이름과 PIN으로 들어올 수 있습니다.");
    else if (a === "set_lead") await act(() => call({ action: "set_lead", user_id: u, lead: b.dataset.v === "true" }), b.dataset.v === "true" ? "책임자로 지정했습니다. 그 직원이 다시 로그인하면 적용됩니다." : "책임자를 해제했습니다. 그 직원이 다시 로그인하면 적용됩니다.");
    else if (a === "set_role") await act(() => call({ action: "set_role", user_id: u, role: b.dataset.v }), "권한을 바꿨습니다.");
    else if (a === "edit" || a === "tfix") { st.edit = a === "tfix" ? u : st.edit === u ? null : u; st.msg = ""; render(); const f = document.getElementById("spEdit"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "nearest" });
      if (a === "tfix" && f) { const sel = document.getElementById("spETitle"); if (sel) try { sel.focus({ preventScroll: true }); } catch (e) {} } }
    else if (a === "edit_close") { st.edit = null; render(); }
  });
  // 승인 대기 줄에 적는 값 기억(다시 그려도 유지)
  const keepPv = e => { const tr = e.target.closest && e.target.closest("#spPend tr[data-pu]"); if (!tr) return false; const q = c => tr.querySelector(c); st.pv = st.pv || {}; const was = st.pv[tr.dataset.pu] || {};
    st.pv[tr.dataset.pu] = { title: q(".sp-pt") ? q(".sp-pt").value : null, dept: q(".sp-pd") ? q(".sp-pd").value : "", cs: q(".sp-cs") ? q(".sp-cs").value : was.cs || "", ct: q(".sp-ct") ? q(".sp-ct").value : was.ct || "" }; return true; };
  // 청소표 이름을 직접 적는 칸은 다시 그리지 않고 안내만 바꾼다(다시 그리면 바로 누른 [승인]이 사라져 두 번 눌러야 한다)
  const cnTyping = e => { if (!(e.target.classList && e.target.classList.contains("sp-ct"))) return false; const tr = e.target.closest("tr[data-pu]"), s = tr && st.data && st.data.staff.find(x => x.user_id === tr.dataset.pu), n = tr && tr.querySelector(".sp-cnn"), t = tr && tr.querySelector(".sp-pt"); if (s && n) n.outerHTML = cnNote(s, t ? t.value : "", sheetInfo()); return true; };
  document.addEventListener("input", e => { if (keepPv(e)) cnTyping(e); });
  document.addEventListener("toggle", e => { if (e.target && e.target.id === "spAddBox") st.addOpen = e.target.open; }, true);   // 다시 그려도 "직원 직접 추가"가 접히지 않게
  document.addEventListener("change", async e => {
    if (keepPv(e)) { if (cnTyping(e)) return; const cs = e.target.classList.contains("sp-cs") && e.target.value === "type" ? e.target.closest("tr").dataset.pu : ""; render();
      if (cs) { const i = document.querySelector(`#spPend tr[data-pu="${cs}"] .sp-ct`); if (i) i.focus(); }
      return; }   // 직함·부서를 고르면 권한 안내와 직함 목록을 다시 그린다
    if (e.target.id === "spDept" || e.target.id === "spTitle") {   // 직접 추가: 부서를 바꾸면 그 부서의 직함 목록으로, 직함을 고르면 권한 안내
      const f = e.target.form, keep = {}; if (f) new FormData(f).forEach((v, k) => { keep[k] = v; });
      if (e.target.id === "spDept") { st.addDept = e.target.value; st.addTitle = ""; } else st.addTitle = e.target.value;
      render();
      const nf = document.getElementById("spAdd"); if (nf) ["name", "login_id", "home_b"].forEach(k => { if (nf.elements[k] && keep[k] != null) nf.elements[k].value = keep[k]; });
      return;
    }
    if (e.target.id === "spETitle") {   // 정보 수정: 고른 직함의 권한 안내
      const s = st.data && st.data.staff.find(x => x.user_id === st.edit), g = document.getElementById("spEGrade");
      if (s && g) g.textContent = editNote(s, e.target.value);
      return;
    }
    const sel = e.target.closest && e.target.closest("select[data-sp=move_dept]"); if (!sel) return;
    if (!confirm("부서를 옮깁니다.")) { render(); return; }
    await act(() => call({ action: "move_dept", user_id: sel.dataset.u, dept_code: sel.value }), "부서를 옮겼습니다.");
  });
  document.addEventListener("submit", async e => {
    const f = e.target; if (!f.closest || !f.closest("#staffPanel")) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    if (f.id === "spAdd" || f.id === "spBoot") {
      const boot = f.id === "spBoot", dc = boot ? "MG" : v.dept_code || deptCode(st.data && st.data.me.dept_id), x = boot ? null : titleOf(dc, v.title);
      if (!boot && !x) { st.msg = "직함을 골라 주십시오. 직함에 따라 권한이 정해집니다."; st.err = true; render(); return; }
      if (!boot && ezNoB(dc, v.title, v.home_b)) { ezAskB(f); return; }
      const g = boot ? "" : newGrade(dc, x);
      if (g === "dept_admin") v.role = "dept_admin";   // 부서장 지정은 서버가 관리자(OWNER)에게만 허용
      const r = await act(async () => { const d = await call(Object.assign({ action: boot ? "bootstrap" : "create" }, v)); if (g === "lead" && d && d.user_id) await applyGrade(d.user_id, dc, x, { role: "staff", lead: false }); return d; },
        boot ? "프로그램 관리자 계정을 만들었습니다. 잠금 후 개인 아이디로 로그인하십시오." : "직원을 추가했습니다(" + x.t + " · 권한 " + GRADE[g] + ").");
      if (r && r.temp_pin) { st.shown = { name: v.name, pin: r.temp_pin, login_id: r.login_id }; render(); }
      if (r && r.user_id && x && x.night) await setNight(r.user_id, dc);
      if (r && !boot) { st.addTitle = ""; render(); }
    } else if (f.id === "spEdit") {
      // [2026-12-04] 정보 수정: 이름·직함·아이디를 한 번에. 직함을 바꾸면 그 직함의 권한으로 맞춘다(권한이 바뀌면 한 번 묻는다). 직함을 그대로 두면 권한도 그대로
      const u = f.dataset.u, s = st.data && st.data.staff.find(z => z.user_id === u); if (!s) return;
      const dc = deptCode(s.dept_id), x = titleOf(dc, v.title), changed = v.title !== (s.title || "");
      if (!v.title) { st.msg = "직함을 골라 주십시오."; st.err = true; render(); return; }
      if (ezNoB(dc, v.title, v.home_b)) { ezAskB(f); return; }   // 적던 값이 지워지지 않게 다시 그리지 않음
      const g = x ? newGrade(dc, x) : "", differs = !!x && g !== gradeOf(s);
      let move = false;
      if (differs && changed) { if (!confirm(`${s.name} 직함을 "${x.t}"(으)로 바꾸면 권한이 ${roleName(s)} → ${GRADE[g]}(으)로 바뀝니다.${downNote(gradeOf(s), g)}\n그 직원이 다시 로그인하면 적용됩니다. 바꿀까요?`)) return; move = true; }
      else if (differs) move = confirm(`${s.name}: 직함 "${x.t}"의 기준 권한은 ${GRADE[g]}인데 지금 권한은 ${roleName(s)}입니다.${downNote(gradeOf(s), g)}\n기준에 맞출까요?\n(취소 = 권한은 그대로 두고 나머지만 저장)`);
      const wasNight = !!(titleOf(dc, s.title) || {}).night;
      // 0053 결정 147: 키핑 직원만 청소표 이름(clean_name)을 함께 보낸다. 빈칸 = 서버가 지움(계정 이름으로 맞춤)
      const cd = dc === "HK" && s.active && String(v.clean_name || "").trim() && nn(v.clean_name) !== nn(s.clean_name) ? cnOwner(v.clean_name, u) : null;   // 결정 574: 이미 다른 계정이 쓰는 이름이면 저장은 하고 알려 준다
      const r = await act(async () => { const d = await call(Object.assign({ action: "update", user_id: u, name: v.name, title: v.title, login_id: v.login_id }, dc === "HK" ? Object.assign({ clean_name: v.clean_name || "" }, hbList().length > 1 ? { home_b: v.home_b || "" } : {}) : {})); if (move) await applyGrade(u, dc, x, { role: s.role, lead: s.lead }); return cd ? Object.assign({}, d, { warn: cnDup(String(v.clean_name).trim(), cd) }) : d; },
        "정보를 바꿨습니다." + (move ? " 권한: " + GRADE[g] + "." : "") + (changed && isEz(v.title) !== isEz(s.title) && dc === "HK" ? ` ${s.name} 휴대폰은 OPS를 다시 열면 ${isEz(v.title) ? "간편 화면" : "보통 화면"}으로 바뀝니다.` : ""));
      if (r) {
        st.edit = null;
        if (changed && x && x.night && !bothHas(u)) await setNight(u, dc);
        else if (changed && wasNight && !(x && x.night) && bothHas(u)) { try { await window.OPS_BOTHB.set(u, false); st.msg += " 프론트 야간 파트를 껐습니다."; } catch (e) { st.msg += " 다만 야간 파트 끄기는 저장하지 못했습니다. 설정의 '프론트 야간 파트'에서 꺼 주십시오."; st.err = true; } }
        render();
      }
    } else if (f.id === "spReset" || f.classList.contains("sp-restoref")) {
      // [web] 초기화 · 되살리기
      const isReset = f.id === "spReset", fd = new FormData(f), pin = String(fd.get("pin") || "");
      const body = isReset ? { action: "reset", pin, confirm: String(fd.get("confirm") || ""), cols: fd.getAll("col") } : { action: "restore", pin, batch: f.dataset.batch };
      if (isReset && !confirm(`고른 ${body.cols.length}개 항목을 보관함으로 옮기고 화면에서 비웁니다. 진행할까요?`)) return;
      rs.busy = true; rs.msg = "처리 중…"; rs.err = false; render();
      try {
        const r = await resetCall(body);
        rs.msg = isReset ? `초기화했습니다: ${Object.entries(r.counts || {}).map(([k, v]) => ((RESET_COLS.find(x => x[0] === k) || [k, k])[1].split("(")[0]) + " " + v + "건").join(", ")}. 보관함에서 되살릴 수 있습니다.` : `되살렸습니다: ${r.restored}건${r.skipped ? ` (같은 자리에 새 기록이 있어 ${r.skipped}건은 새 기록 유지)` : ""}.`;
        rs.err = false; rs.counts = null; rs.loading = false;
      } catch (err) { rs.msg = err.message; rs.err = true; }
      rs.busy = false; render(); if (!rs.err) { rs.loading = true; resetLoad(); }
    } else if (f.id === "spSet") {
      const was = !!(st.data.settings || {}).legacy_dept_login;
      if (was && !v.legacy_dept_login) {
        const n = st.data.staff.filter(x => x.active && !x.pending).length, np = st.data.staff.filter(x => x.pending).length;
        if (!confirm(`부서 공용 PIN 로그인을 끕니다.\n\n· 개인 계정(승인됨): ${n}명${np ? `\n· 아직 승인 안 한 신청: ${np}건 — 먼저 승인하십시오` : ""}\n· 공용 PIN으로 열려 있는 기기는 바로 기록을 읽고 쓰지 못합니다.\n\n모든 근무자가 개인 계정으로 들어올 수 있는지 확인했습니까?`)) return;
      }
      await act(() => call({ action: "settings", idle_logout_min: Number(v.idle_logout_min), legacy_dept_login: !!v.legacy_dept_login }), "설정을 저장했습니다.");
    }
  });

  // 승인 대기 건수: 직원·권한 버튼과 내 계정 메뉴에 빨간 숫자(관리자만). 5분마다 다시 센다
  let pendN = 0, sentN = -1;
  const btnName = () => A().kind === "legacy" ? "관리자 계정 만들기" : leadMe() ? "가입 승인" : "직원·권한";
  function paintBadge() {
    if (st.data) pendN = st.data.staff.filter(x => x.pending).length;
    if (window.OPS_STAFF) window.OPS_STAFF.pendingN = pendN;
    if (sentN !== pendN) { sentN = pendN; dispatchEvent(new Event("ops-pending")); }   // 앱이 메뉴 "설정" 숫자·설정 탭을 다시 그린다
    const sb = document.getElementById("staffBtn"); if (sb) sb.innerHTML = btnName() + (pendN ? `<span class="wbadge" title="가입 승인 대기">${pendN}</span>` : "");
    const ab = document.querySelector("#acctDD .wddb");
    if (ab) { let x = ab.querySelector(".wbadge"); if (pendN) { if (!x) { x = document.createElement("span"); x.className = "wbadge"; ab.insertBefore(x, ab.lastChild); } x.textContent = pendN; x.title = "가입 승인 대기 " + pendN + "건"; } else if (x) x.remove(); }
  }
  async function countPending() {
    if (!A() || A().kind !== "personal" || !(A().admin || A().lead)) return;
    try { const d = await call({ action: "list" }); pendN = (d.staff || []).filter(x => x.pending).length; if (!st.open) st.data = d; } catch (e) {}
    paintBadge();
  }

  window.OPS_STAFF = {
    pendingN: 0, open,
    mount() {
      const me = document.querySelector(".me");
      if (!me) { setTimeout(() => this.mount(), 300); return; }
      if (document.getElementById("staffBtn")) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "tgl"; b.id = "staffBtn";
      b.textContent = btnName();
      const lb = document.getElementById("lockBtn");
      if (lb && lb.parentNode) lb.parentNode.insertBefore(b, lb); else me.appendChild(b);
      setTimeout(countPending, 1500); setInterval(countPending, 5 * 60000);
    }
  };
})();
