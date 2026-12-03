/* 일반 설정 · 직원·권한 (관리자 전용 창)
   - 프로그램 관리자: 모든 직원, 부서 관리자 지정·해제, 부서 이동, 일반 설정, 감사 로그
   - 부서 관리자: 자기 부서 일반 직원(추가·정보 수정·PIN 초기화·잠금 해제·비활성화)
   - 부서 공용 '프로그램 관리자' 계정: 개인 프로그램 관리자 계정을 처음 한 번 만들기
   권한 검사는 서버 함수(staff-admin)가 한다. 이 화면은 결과만 보여 준다. */
(function () {
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ROLE = { super_admin: "SYSTEM OWNER", dept_admin: "부서장", staff: "매니저" };   // [2026-12-03 0025] 직급 3등급: 매니저 · 책임 매니저(staff + lead) · 부서장 — 모두 자기 부서만
  const roleName = s => s.role === "staff" && s.lead ? "책임 매니저" : ROLE[s.role];   // [web] 부서장 = 자기 부서 직원·권한 관리 · 책임 매니저 지정
  const ACTION = { login: "로그인", login_locked: "로그인 잠금", pin_changed: "PIN 변경", pin_reset: "PIN 초기화", unlock: "잠금 해제", staff_create: "직원 추가", staff_update: "직원 정보 수정", staff_activate: "재활성화", staff_deactivate: "비활성화", staff_move_dept: "부서 이동", staff_delete: "직원 삭제", staff_set_role: "권한 변경", settings_update: "설정 변경", bootstrap_super_admin: "프로그램 관리자 계정 생성", ops_reset: "초기화(보관 후 비우기)", ops_restore: "초기화 되살리기", ops_reset_denied: "초기화 거절(PIN)", ops_restore_denied: "되살리기 거절(PIN)", signup_request: "가입 신청", signup_approve: "가입 승인", signup_reject: "가입 거절" };
  // [web] 초기화(보관 후 비우기): 고를 수 있는 항목. 분실물·처리 이력·인수 확인·직원·설정·객실 목록은 대상이 아니다
  const RESET_COLS = [["roomSvc", "청소·재실 기록(퇴실 완료·청소 단계·재실 요청·VIP·담당 변경)"], ["deliveries", "불출"], ["tasks", "업무(이슈·요청·수리) — 처리 이력은 남음"], ["roomNotes", "객실 비고"], ["manualStays", "직접 추가한 예약"], ["stock", "수건 재고"], ["roomDays", "날짜별 객실 상태(예약표·청소표 반영분)"], ["stayIndex", "투숙 기간(예약표)"]];
  const rs = { counts: null, batches: null, msg: "", err: false, busy: false };
  async function resetCall(body) { const r = await window.OPS.callFn("ops-reset", body); if (r.status !== 200) throw new Error((r.data && r.data.error) || "처리하지 못했습니다."); return r.data; }
  async function resetLoad() { try { rs.counts = (await resetCall({ action: "preview" })).counts || {}; rs.batches = (await resetCall({ action: "batches" })).batches || []; } catch (e) { rs.msg = e.message; rs.err = true; } render(); }
  function resetCard() {
    const n = k => rs.counts ? (rs.counts[k] || 0) : "…", fmtB = b => new Date(b.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return `<section class="sp-card sp-reset"><h3>초기화 <span class="sp-c">보관 후 비우기 · SYSTEM OWNER 본인 PIN 필요</span></h3>
      <p class="sp-g">고른 기록을 <b>지우지 않고 보관함으로 옮긴 뒤</b> 화면에서 비웁니다. 아래 "보관된 초기화"에서 언제든 되살릴 수 있습니다.<br>
      <b>절대 비우지 않는 것</b>: 분실물 · 처리 이력 · 인수 확인 · 직원 계정 · 설정 · 객실 목록 · 의견함. 실행하면 감사 로그에 남습니다.</p>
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
  // 부서별 직급 목록(고르거나 직접 적을 수 있음)
  const TITLES = {
    FO: ["인턴", "프론트 사원", "주임", "대리", "프론트 매니저", "프론트 팀장"],
    HK: ["룸메이드", "하우스맨", "인스펙터", "주임", "하우스키핑 팀장"],
    FM: ["시설 기사", "주임", "시설 팀장"],
    MG: ["대표", "관리자"]
  };
  const titleLists = () => Object.keys(TITLES).map(c => `<datalist id="spT-${c}">${TITLES[c].map(t => `<option value="${esc(t)}">`).join("")}</datalist>`).join("");
  const st = { open: false, data: null, depts: [], logs: null, msg: "", err: false, shown: null, tab: "staff" };
  const fmt = t => { if (!t) return ""; const d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const A = () => window.OPS.Auth;
  // [web] 2026-12-03 프론트 야간 파트 = 운영 설정(ops_docs settings/main)의 bothB(계정 id 목록)에 넣는다 — 설정 화면 "본관·신관 모두 보는 직원"과 같은 값
  const bothHas = uid => !!(window.OPS_BOTHB && window.OPS_BOTHB.has(uid));
  async function setNight(uid, deptCodeFinal) {
    if (deptCodeFinal !== "FO") { st.msg += " (야간 파트는 프론트만 지정합니다. 다른 부서는 설정의 '본관·신관 모두 보는 직원'에서 켜 주십시오.)"; render(); return; }
    try { if (!window.OPS_BOTHB) throw new Error("화면을 새로 고친 뒤 다시 해 주십시오"); await window.OPS_BOTHB.set(uid, true); st.msg += " 프론트 야간 파트로 지정해 본관·신관을 모두 봅니다."; }
    catch (e) { st.msg += " 다만 야간 파트 지정은 저장하지 못했습니다(" + (e && e.message || e) + "). 설정의 '본관·신관 모두 보는 직원'에서 켜 주십시오."; st.err = true; }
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
    st.depts = data || [];
  }
  async function loadLogs() {
    const { data, error } = await window.OPS.SB.from("audit_logs").select("at, actor_id, action, target_id, before, after").order("at", { ascending: false }).limit(60);
    if (error) throw new Error("감사 로그를 읽지 못했습니다.");
    st.logs = data || [];
  }
  const deptName = id => (st.depts.find(d => d.id === id) || {}).name || "";
  const deptCode = id => (st.depts.find(d => d.id === id) || {}).code || "";
  const nameOf = id => { const s = st.data && st.data.staff.find(x => x.user_id === id); return s ? s.name : (id ? id.slice(0, 8) : "시스템"); };

  function status(s) {
    const g = s.guard || {};
    if (s.pending) return `<span class="sx wait">승인 대기</span>`;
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
        <form id="spBoot" class="sp-form"><label>이름 <span class="sp-c">로그인 아이디</span><input name="name" required maxlength="20" placeholder="예: 홍길동"></label><label>직급<input name="title" required maxlength="30" list="spT-MG"></label><button class="btn main">만들기</button></form>${titleLists()}</section>`;
    } else if (st.data) {
      const tabs = [["staff", "직원·권한"]].concat(sup ? [["settings", "일반 설정"], ["audit", "감사 로그"]] : []);
      body = `<div class="sp-tabs">${tabs.map(([k, n]) => `<button type="button" data-sptab="${k}" aria-pressed="${st.tab === k}">${n}</button>`).join("")}</div>`;
      if (st.tab === "staff") {
        const pend = st.data.staff.filter(x => x.pending), pv = id => (st.pv || {})[id] || {};   // pv: 목록을 다시 불러와도 적던 직급·부서·권한 유지
        body += `<section class="sp-card sp-pend" id="spPend"><h3>가입 신청 · 승인 대기${pend.length ? `<span class="sp-n">${pend.length}</span>` : ""}</h3>
          <p class="sp-g">직원이 로그인 화면에서 부서를 고르고 <b>이름 + PIN</b>으로 신청한 것입니다. 본인이 맞는지 확인하고 승인하십시오. 승인하면 바로 그 이름과 PIN으로 들어옵니다. 모르는 이름은 거절하십시오(계정이 지워집니다).${sup ? "" : " 부서장은 자기 부서 신청만 보입니다."}</p>
          ${pend.length ? `<div class="scroll"><table class="sp-t"><thead><tr><th>이름</th><th>신청 부서</th><th>신청 시각</th><th>직급</th>${sup ? "<th>권한</th>" : ""}<th></th></tr></thead><tbody>
          ${pend.map(s => `<tr data-pu="${s.user_id}"><td><b>${esc(s.name)}</b> <span class="sp-c">${esc(s.login_id)}</span></td>
            <td>${sup ? `<select class="sp-pd" aria-label="부서">${st.depts.filter(d => ["FO", "HK", "FM"].includes(d.code)).map(d => `<option value="${esc(d.code)}" ${(pv(s.user_id).dept ? pv(s.user_id).dept === d.code : d.id === s.dept_id) ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>` : esc(deptName(s.dept_id))}</td>
            <td>${fmt(s.created_at)}</td>
            <td><input class="sp-pt" maxlength="30" list="spT-${esc(deptCode(s.dept_id))}" placeholder="골라 주십시오" value="${esc(pv(s.user_id).title != null ? pv(s.user_id).title : s.title || "")}" aria-label="직급">
              ${sup || deptCode(s.dept_id) === "FO" ? `<label class="sp-chk sp-nt"><input type="checkbox" class="sp-pn" ${pv(s.user_id).night ? "checked" : ""}> 프론트 야간 파트 <span class="sp-c">본관·신관 모두</span></label>` : ""}</td>
            ${sup ? `<td><select class="sp-pr" aria-label="권한"><option value="staff">매니저</option><option value="dept_admin" ${pv(s.user_id).role === "dept_admin" ? "selected" : ""}>부서장</option></select></td>` : ""}
            <td class="sp-a"><button type="button" class="btn sm main" data-sp="approve" data-u="${s.user_id}">승인</button><button type="button" class="btn sm sp-del" data-sp="reject" data-u="${s.user_id}">거절</button></td></tr>`).join("")}
          </tbody></table></div>` : `<p class="sp-g">승인 대기 중인 신청이 없습니다.</p>`}${titleLists()}</section>
          <details class="sp-card"><summary><b>직원 직접 추가</b> <span class="sp-c">예외 — 보통은 직원이 가입 신청하고 여기서 승인</span></summary>
          <p class="sp-g">휴대폰이 없거나 직접 신청하기 어려운 직원만 여기서 만듭니다. 저장하면 <b>임시 PIN이 한 번만</b> 나옵니다 — 직원에게 직접 전하고, 직원은 첫 로그인 때 자기 PIN으로 바꿉니다.</p>
          <form id="spAdd" class="sp-form">
            ${sup ? `<label>부서<select name="dept_code" id="spDept">${st.depts.filter(d => d.code !== "MN").map(d => `<option value="${esc(d.code)}">${esc(d.name)}</option>`).join("")}</select></label>` : `<label>부서<input value="${esc(deptName(st.data.me.dept_id))}" disabled></label>`}
            <label>이름<input name="name" required maxlength="20" placeholder="예: 홍길동"></label>
            <label>직급<input name="title" id="spTitle" required maxlength="30" list="spT-${esc(sup ? (st.depts[0] || {}).code || "FO" : deptCode(st.data.me.dept_id))}" placeholder="골라 주십시오"></label>
            ${sup ? `<label>권한<select name="role"><option value="staff">매니저</option><option value="dept_admin">부서장</option></select></label>` : ""}
            <label>아이디 <span class="sp-c">같은 이름이 있을 때만</span><input name="login_id" maxlength="20" placeholder="비우면 이름 (예: 홍길동2)"></label>
            <label class="sp-chk" id="spNightL" ${(sup ? (st.depts.filter(d => d.code !== "MN")[0] || {}).code : deptCode(st.data.me.dept_id)) === "FO" ? "" : "hidden"}><input type="checkbox" name="night" value="1"> 프론트 야간 파트 <span class="sp-c">본관·신관 모두 보기</span></label>
            <button class="btn main">추가</button></form></details>
          <section class="sp-card"><h3>직원 목록 <span class="sp-c">${st.data.staff.filter(x => !x.pending).length}명</span></h3>
          <div class="scroll"><table class="sp-t"><thead><tr><th>이름</th><th>아이디</th><th>부서</th><th>권한</th><th>상태</th><th>최근 로그인</th><th></th></tr></thead><tbody>
          ${st.data.staff.filter(x => !x.pending).map(s => {
            const self = s.user_id === st.data.me.user_id, isSup = s.role === "super_admin";
            const locked = s.guard && (s.guard.admin_lock || (s.guard.locked_until && new Date(s.guard.locked_until) > new Date()));
            const acts = isSup ? "" : [
              `<button type="button" class="btn sm" data-sp="edit" data-u="${s.user_id}">정보 수정</button>`,
              `<button type="button" class="btn sm" data-sp="reset_pin" data-u="${s.user_id}">PIN 초기화</button>`,
              locked ? `<button type="button" class="btn sm" data-sp="unlock" data-u="${s.user_id}">잠금 해제</button>` : "",
              self ? "" : `<button type="button" class="btn sm" data-sp="set_active" data-u="${s.user_id}" data-v="${!s.active}">${s.active ? "비활성화" : "재활성화"}</button>`,
              sup && !self ? `<button type="button" class="btn sm" data-sp="set_role" data-u="${s.user_id}" data-v="${s.role === "dept_admin" ? "staff" : "dept_admin"}">${s.role === "dept_admin" ? "부서장 해제" : "부서장 지정"}</button>` : "",
              s.role === "staff" && s.active && !self ? `<button type="button" class="btn sm sp-lead" data-sp="set_lead" data-u="${s.user_id}" data-v="${!s.lead}">${s.lead ? "책임 매니저 해제" : "책임 매니저 지정"}</button>` : "",
              self ? "" : `<button type="button" class="btn sm sp-del" data-sp="delete" data-u="${s.user_id}">삭제</button>`,
              sup && !self ? `<select class="sp-mv" data-sp="move_dept" data-u="${s.user_id}" aria-label="부서 이동">${st.depts.filter(d => d.code !== "MN" || d.id === s.dept_id).map(d => `<option value="${esc(d.code)}" ${d.id === s.dept_id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>` : ""
            ].join("");
            return `<tr class="${s.active ? "" : "sp-off"}"><td><b>${esc(s.name)}</b>${s.title ? ` <span class="sp-c">${esc(s.title)}</span>` : ""}${bothHas(s.user_id) ? ` <span class="sx ok sp-both" title="설정의 '본관·신관 모두 보는 직원'에 켜져 있음">본관·신관 모두</span>` : ""}</td><td>${esc(s.login_id)}</td><td>${esc(deptName(s.dept_id))}</td><td>${roleName(s)}</td><td>${status(s)}${s.guard && s.guard.failed_count ? ` <span class="sp-c">실패 ${s.guard.failed_count}</span>` : ""}</td><td>${fmt(s.guard && s.guard.last_login_at)}</td><td class="sp-a">${acts}</td></tr>`;
          }).join("")}</tbody></table></div>
          <p class="sp-g">비활성화해도 그 직원이 남긴 업무 기록은 지워지지 않습니다. 잠금: 누적 10회 실패 15분, 15회 30분, 그 이상은 여기서 잠금 해제.</p></section>`;
      } else if (st.tab === "settings") {
        const s = st.data.settings || {};
        if (rs.counts == null && !rs.loading) { rs.loading = true; resetLoad(); }
        body += `<section class="sp-card"><h3>일반 설정</h3><form id="spSet" class="sp-form">
          <label>자동 로그아웃(분)<input name="idle_logout_min" type="number" min="1" max="1440" value="${esc(s.idle_logout_min || 30)}"></label>
          <label class="sp-chk"><input type="checkbox" name="legacy_dept_login" ${s.legacy_dept_login ? "checked" : ""}> 부서 공용 PIN(4자리) 로그인 허용 — 끄면 <b>즉시</b> 로그인 화면에서 공용 PIN이 사라지고, 이미 공용 PIN으로 열려 있는 기기도 기록을 읽고 쓰지 못합니다</label>
          <label class="sp-chk"><input type="checkbox" disabled ${s.otp_required ? "checked" : ""}> 관리자 2단계 인증(OTP) — 보류</label>
          <button class="btn main">저장</button></form>
          <p class="sp-g">부서 관리자는 직원·권한 탭에서 직원별로 지정·해제합니다. 화면 조작이 없으면 설정한 시간 뒤 자동으로 로그인 화면으로 돌아갑니다.</p></section>` + resetCard();
      } else {
        body += `<section class="sp-card"><h3>감사 로그 <span class="sp-c">최근 60건</span></h3>${st.logs ? `<div class="scroll"><table class="sp-t"><thead><tr><th>시각</th><th>누가</th><th>무엇을</th><th>대상</th></tr></thead><tbody>
          ${st.logs.map(l => `<tr><td>${fmt(l.at)}</td><td>${esc(nameOf(l.actor_id))}</td><td>${esc(ACTION[l.action] || l.action)}</td><td>${esc(l.target_id && l.target_id !== l.actor_id ? (l.before && l.before.name && l.action === "staff_delete" ? l.before.name : nameOf(l.target_id)) : "")}${l.after && l.after.login_id ? " (" + esc(l.after.login_id) + ")" : ""}</td></tr>`).join("")}</tbody></table></div>` : "불러오는 중…"}</section>`;
      }
    } else body = `<p class="sp-g">불러오는 중…</p>`;
    box.innerHTML = `<div class="sp-head"><b>일반 설정 · 직원·권한</b><button type="button" class="x2" data-sp="close" aria-label="닫기">×</button></div>
      ${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}">${esc(st.msg)}</p>` : ""}
      ${st.shown ? `<div class="sp-pin"><span>${esc(st.shown.name)} 임시 PIN</span><b>${esc(st.shown.pin)}</b><span>아이디 <b>${esc(st.shown.login_id || "")}</b> · 이 화면을 닫으면 다시 볼 수 없습니다</span><button type="button" class="btn sm" data-sp="hidepin">확인했습니다</button></div>` : ""}
      ${body}`;
  }

  async function act(fn, okMsg) {
    st.msg = "처리 중…"; st.err = false; render();
    try { const r = await fn(); st.msg = okMsg || "처리했습니다."; await load(); paintBadge(); if (st.tab === "audit") await loadLogs(); return r; }
    catch (e) { st.msg = e.message; st.err = true; }
    finally { render(); }
  }

  function open(tab) {
    if (tab) st.tab = tab;
    let box = document.getElementById("staffPanel");
    if (!box) { box = document.createElement("div"); box.id = "staffPanel"; box.className = "sp"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "일반 설정 · 직원·권한"); document.body.appendChild(box); }
    box.hidden = false; st.open = true; st.msg = ""; render();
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
        if (q(".sp-pr")) body.role = q(".sp-pr").value;
        const night = !!(q(".sp-pn") && q(".sp-pn").checked), fd = body.dept_code || deptCode(s && s.dept_id);
        const r = await act(() => call(body), (s ? s.name : "") + " 승인했습니다. 이제 그 이름과 PIN으로 들어올 수 있습니다.");
        if (r && night) await setNight(u, fd);
      }
      paintBadge(); return;
    }
    if (a === "reset_pin") {
      if (!confirm((s ? s.name : "") + " 직원의 PIN을 초기화합니다. 지금 PIN은 쓸 수 없게 됩니다.")) return;
      const r = await act(() => call({ action: "reset_pin", user_id: u }), "PIN을 초기화했습니다.");
      if (r && r.temp_pin) { st.shown = { name: s ? s.name : "", pin: r.temp_pin, login_id: s && s.login_id }; render(); }
    } else if (a === "unlock") await act(() => call({ action: "unlock", user_id: u }), "잠금을 풀었습니다.");
    else if (a === "set_active") { const v = b.dataset.v === "true"; if (!v && !confirm((s ? s.name : "") + " 직원을 비활성화합니다. 로그인된 기기도 끊깁니다. 기록은 남습니다.")) return; await act(() => call({ action: "set_active", user_id: u, active: v }), v ? "다시 쓸 수 있게 했습니다." : "비활성화했습니다."); }
    else if (a === "delete") {
      if (!confirm((s ? s.name : "") + " 직원을 삭제합니다.\n\n· 로그인 계정과 직원 정보가 지워지며 되돌릴 수 없습니다.\n· 그동안 남긴 업무 기록과 작성자 이름은 그대로 남습니다.\n· 잠시 쉬는 직원이면 삭제 대신 '비활성화'를 쓰십시오.")) return;
      await act(() => call({ action: "delete", user_id: u }), "삭제했습니다.");
    }
    else if (a === "set_lead") await act(() => call({ action: "set_lead", user_id: u, lead: b.dataset.v === "true" }), b.dataset.v === "true" ? "책임 매니저로 지정했습니다. 그 직원이 다시 로그인하면 적용됩니다." : "책임 매니저를 해제했습니다. 그 직원이 다시 로그인하면 적용됩니다.");
    else if (a === "set_role") await act(() => call({ action: "set_role", user_id: u, role: b.dataset.v }), "권한을 바꿨습니다.");
    else if (a === "edit") {
      const name = prompt("이름", s ? s.name : ""); if (name === null) return;
      const opts = TITLES[deptCode(s && s.dept_id)] || [];
      const title = prompt("직급" + (opts.length ? " (예: " + opts.join(", ") + ")" : ""), s ? s.title : ""); if (title === null) return;
      const login_id = prompt("로그인 아이디(보통 이름과 같게. 같은 이름이 있으면 홍길동2처럼)", s ? (s.login_id === (s.name || "").replace(/\s+/g, "") ? name.replace(/\s+/g, "") : s.login_id) : ""); if (login_id === null) return;
      await act(() => call({ action: "update", user_id: u, name, title, login_id }), "정보를 바꿨습니다.");
    }
  });
  // 승인 대기 줄에 적는 값 기억(다시 그려도 유지)
  const keepPv = e => { const tr = e.target.closest && e.target.closest("#spPend tr[data-pu]"); if (!tr) return false; const q = c => tr.querySelector(c); st.pv = st.pv || {}; st.pv[tr.dataset.pu] = { title: q(".sp-pt") ? q(".sp-pt").value : null, dept: q(".sp-pd") ? q(".sp-pd").value : "", night: !!(q(".sp-pn") && q(".sp-pn").checked), role: q(".sp-pr") ? q(".sp-pr").value : "" }; return true; };
  document.addEventListener("input", keepPv);
  document.addEventListener("change", async e => {
    if (keepPv(e)) return;
    if (e.target.id === "spDept") { const t = document.getElementById("spTitle"); if (t) { t.setAttribute("list", "spT-" + e.target.value); t.value = ""; } const nl = document.getElementById("spNightL"); if (nl) { nl.hidden = e.target.value !== "FO"; if (nl.hidden) nl.querySelector("input").checked = false; } return; }
    const sel = e.target.closest && e.target.closest("select[data-sp=move_dept]"); if (!sel) return;
    if (!confirm("부서를 옮깁니다.")) { render(); return; }
    await act(() => call({ action: "move_dept", user_id: sel.dataset.u, dept_code: sel.value }), "부서를 옮겼습니다.");
  });
  document.addEventListener("submit", async e => {
    const f = e.target; if (!f.closest || !f.closest("#staffPanel")) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    if (f.id === "spAdd" || f.id === "spBoot") {
      const r = await act(() => call(Object.assign({ action: f.id === "spBoot" ? "bootstrap" : "create" }, v)), f.id === "spBoot" ? "프로그램 관리자 계정을 만들었습니다. 잠금 후 개인 아이디로 로그인하십시오." : "직원을 추가했습니다.");
      if (r && r.temp_pin) { st.shown = { name: v.name, pin: r.temp_pin, login_id: r.login_id }; render(); }
      if (r && r.user_id && v.night && f.id === "spAdd") await setNight(r.user_id, v.dept_code || deptCode(st.data && st.data.me.dept_id));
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
  function paintBadge() {
    if (st.data) pendN = st.data.staff.filter(x => x.pending).length;
    if (window.OPS_STAFF) window.OPS_STAFF.pendingN = pendN;
    if (sentN !== pendN) { sentN = pendN; dispatchEvent(new Event("ops-pending")); }   // 앱이 메뉴 "설정" 숫자·설정 탭을 다시 그린다
    const sb = document.getElementById("staffBtn"); if (sb) sb.innerHTML = (A().kind === "legacy" ? "관리자 계정 만들기" : "직원·권한") + (pendN ? `<span class="wbadge" title="가입 승인 대기">${pendN}</span>` : "");
    const ab = document.querySelector("#acctDD .wddb");
    if (ab) { let x = ab.querySelector(".wbadge"); if (pendN) { if (!x) { x = document.createElement("span"); x.className = "wbadge"; ab.insertBefore(x, ab.lastChild); } x.textContent = pendN; x.title = "가입 승인 대기 " + pendN + "건"; } else if (x) x.remove(); }
  }
  async function countPending() {
    if (!A() || A().kind !== "personal" || !A().admin) return;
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
      b.textContent = A().kind === "legacy" ? "관리자 계정 만들기" : "직원·권한";
      const lb = document.getElementById("lockBtn");
      if (lb && lb.parentNode) lb.parentNode.insertBefore(b, lb); else me.appendChild(b);
      setTimeout(countPending, 1500); setInterval(countPending, 5 * 60000);
    }
  };
})();
