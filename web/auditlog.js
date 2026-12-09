/* [web] 2026-12-08 「감사 로그」 — 업무 감사 기록 보기 · 찾기 · 내려받기 · 되돌리기(DB 규칙 0039, 설계 docs/업무감사기록-0039-설계.md 5 · 6장)
   - 보는 사람(2026-12-09 대표 지시 · DB 규칙 0048, 결정 31을 바꿈): OWNER · 책임 매니저 · 프론트 부서장 = 이 지점 전체, 키핑 · 시설 부서장 = 자기 부서 기록.
     되돌리기 권한(결정 35)은 그대로 — 프론트 부서장도 다른 부서 사람 줄은 [되돌리기]가 없다. 서버 함수 audit_list가 다시 막는다(일반 직원 · 공용 계정 거절)
   - 서버에 audit_list가 없으면(0039 운영 적용 전) 메뉴 단추를 만들지 않는다(빈 단추 금지)
   - [되돌리기](결정 35 = 가): 누른 본인 · 그 줄을 누른 사람 부서의 부서장 · OWNER에게만 보인다. 미리 보기(방법 · 함께 저장한 기록 수) → 확인 → 되돌림.
     서버(audit_undo, 누른 사람 권한)가 권한 · 충돌("그 뒤에 ○○님이 바꿈")을 다시 판정하고, 못 하면 이유를 그대로 보여 준다
   - CSV: 공통 함수 web/csv.js(개인 계정만 · 최대 1년). 메모는 감사 기록에 남은 "가린 글" 그대로, 손님 정보 칸은 원래 값이 없다
   - 계정 동작(로그인 · 직원 관리, audit_logs)은 지금처럼 「직원·권한 → 감사 로그」 탭(OWNER) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const A = () => OPS.Auth || {};
  const sb = () => (OPS.SB && typeof OPS.SB.rpc === "function" ? OPS.SB : null);
  const DEPT = { FO: "프론트", HK: "키핑", FM: "시설", MG: "관리" };
  // 동작 종류(모음) — 서버 audit_col 등록과 같은 이름(supabase/migrations/0039_biz_audit.sql)
  const COLS = [["roomSvc", "청소 기록"], ["deliveries", "불출"], ["tasks", "업무"], ["taskEvents", "업무 이력"], ["handovers", "인수인계"], ["handoffs", "전달"],
    ["duty", "근무 시작 · 마감"], ["roomNotes", "객실 비고"], ["ooo", "판매 중지"], ["lostFound", "분실물"], ["stock", "재고"], ["linenCfg", "린넨 기준표"],
    ["roomDays", "객실 상태(예약표)"], ["manualStays", "직접 넣은 투숙"], ["property", "객실 · 지점 정보"], ["settings", "설정"], ["tpl", "고객 응대 템플릿"]];
  const METHOD = { R: "바뀐 칸을 전 값으로", P: "메모를 바로 전 글로", V: "저장 직전 판으로", C: "취소 기록을 남김(원래 기록은 그대로)" };
  const pad = x => String(x).padStart(2, "0");
  const kday = (d = new Date()) => { const t = new Date(d.getTime() + 9 * 3600e3); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); };
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const fmt = iso => { const t = new Date(new Date(iso).getTime() + 9 * 3600e3); return pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()) + " " + pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()); };
  const PERIODS = [["0", "오늘"], ["1", "어제"], ["7", "7일"], ["30", "30일"], ["x", "직접"]];
  // 전체 범위: 서버 답(st.all)이 먼저, 아직 없으면 화면 짐작(OWNER · 책임 매니저 · 프론트 부서장 — 0048)
  const allOf = me => typeof st.all === "boolean" ? st.all : !!(me.owner || me.lead || (me.head && me.dept === "FO"));
  const st = { all: null, avail: null, open: false, rows: [], more: false, busy: false, msg: "", err: false, f: { per: "7", from: "", to: "", dept: "", col: "", room: "", q: "", uid: "" } };

  const who = r => r.actor_name || (r.actor_kind === "legacy" ? "공용 계정(" + (DEPT[r.actor_dept] || r.actor_dept || "") + ")" : r.actor_kind === "system" ? "시스템" : "알 수 없음");
  const at = (o, p) => p.split(".").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), o);
  function show(v) {
    if (v === undefined) return "(없음)";
    if (v === null) return "(비움)";
    if (v && typeof v === "object" && v._m) return v.t != null ? "“" + v.t + "”" : "바뀜(값 기록 안 함)";
    if (typeof v === "object") { const s = JSON.stringify(v); return s.length > 60 ? s.slice(0, 57) + "…" : s; }
    return String(v);
  }
  // 바뀐 칸 "전 → 후"(이력 배열 log · hist · edits는 "이력 한 줄"로만)
  function changes(r) {
    if (r.too_big) return [(r.paths || []).length + "칸 바뀜(큰 저장 — 값은 판으로 보관)"];
    return (r.paths || []).slice(0, 6).map(p => /^(log|hist|edits)$/.test(p) ? "이력 한 줄 덧붙음" : p + ": " + show(at(r.before, p)) + " → " + show(at(r.after, p)))
      .concat((r.paths || []).length > 6 ? ["… 외 " + ((r.paths || []).length - 6) + "칸"] : []);
  }
  function canUndo(r) {
    const me = A(); if (me.kind !== "personal") return false;
    if (r.undone_by || r.op === "undo" || r.op === "note") return false;
    return !!me.owner || (r.actor_uid === me.uid && r.actor_kind === "personal") || (!!me.head && r.actor_dept === me.dept);
  }
  function range() {
    const f = st.f, t = kday();
    if (f.per === "x") return { from: f.from || t, to: f.to || t };
    if (f.per === "1") { const y = addDays(t, -1); return { from: y, to: y }; }
    return { from: addDays(t, -(+f.per > 0 ? +f.per - 1 : 0)), to: t };
  }
  function params(extra) {
    const f = st.f, r = range(), p = { from: r.from, to: r.to, limit: 100 };
    ["dept", "col", "room", "q", "uid"].forEach(k => { if (f[k]) p[k] = f[k]; });
    return Object.assign(p, extra || {});
  }
  async function rpc(fn, args) {
    const c = sb(); if (!c) throw new Error("서버에 연결되어 있지 않습니다.");
    const { data, error } = await c.rpc(fn, args);
    if (error) { const e = new Error(error.message && /[가-힣]/.test(error.message) ? error.message : "처리하지 못했습니다. 잠시 뒤 다시 해 주십시오."); e.code = error.code; throw e; }
    return data;
  }
  async function load(append, keep) {
    st.busy = true; render();
    try {
      const last = append && st.rows.length ? st.rows[st.rows.length - 1].id : null;
      const d = await rpc("audit_list", { p: params(last ? { before_id: last } : null) });
      const rows = (d && d.rows) || [];
      if (d && typeof d.all === "boolean") st.all = d.all;   // 2026-12-09 DB 규칙 0048: 전체를 볼 수 있는지는 서버가 정한다(OWNER · 책임 매니저 · 프론트 부서장)
      st.rows = append ? st.rows.concat(rows) : rows; st.more = rows.length >= 100; st.msg = keep || ""; st.err = false;
    } catch (e) { st.msg = e.message; st.err = true; }
    st.busy = false; render();
  }
  async function undo(id) {
    const r = st.rows.find(x => String(x.id) === String(id)); if (!r) return;
    try {
      const pv = await rpc("audit_undo", { p_id: +id, p_confirm: false });
      const lines = ["이 기록을 되돌립니다.", "", fmt(r.at) + " · " + who(r) + " · " + (r.label || ""), "방법: " + (METHOD[pv.method] || pv.method)];
      if (pv.siblings) lines.push("같은 때(±5초) 같은 사람이 함께 저장한 기록이 " + pv.siblings + "개 더 있습니다. 필요하면 차례로 되돌려 주십시오.");
      lines.push("", pv.note || "OPS 안의 기록만 되돌립니다.");
      if (!confirm(lines.join("\n"))) return;
      await rpc("audit_undo", { p_id: +id, p_confirm: true });
      await load(false, "되돌렸습니다. 이 일도 감사 기록에 남았습니다.");
    } catch (e) { st.msg = e.message; st.err = true; render(); }
  }
  async function csv() {
    if (!OPS.Csv || !OPS.Csv.download) { st.msg = "내려받기 기능을 불러오지 못했습니다."; st.err = true; render(); return; }
    const r = range(); st.busy = true; render();
    try {
      let rows = [], last = null;
      for (let i = 0; i < 40; i++) {   // 500줄씩 최대 2만 줄
        const d = await rpc("audit_list", { p: params(Object.assign({ limit: 500 }, last ? { before_id: last } : {})) });
        const got = (d && d.rows) || []; rows = rows.concat(got);
        if (got.length < 500) break; last = got[got.length - 1].id;
      }
      const out = OPS.Csv.download({ kind: "audit", title: "감사 로그", from: r.from, to: r.to, rows: rows.slice().reverse(),
        cols: [{ k: "at", h: "시각", v: x => fmt(x.at) }, { k: "who", h: "누가", v: who }, { k: "dept", h: "부서", v: x => DEPT[x.actor_dept] || x.actor_dept || "" },
          { k: "action", h: "동작", v: x => x.label || "" }, { k: "room", h: "객실", v: x => x.room || "" }, { k: "change", h: "바뀐 칸 전 → 후", v: x => changes(x).join(" / ") },
          { k: "undone", h: "되돌림", v: x => x.undone_by ? "되돌림됨(" + (x.undone_name || "") + " " + (x.undone_at ? fmt(x.undone_at) : "") + ")" : x.op === "undo" ? "되돌리기 기록" : "" }] });
      st.msg = "감사 로그 " + out.n + "줄을 CSV로 저장했습니다(엑셀에서 열기)."; st.err = false;
    } catch (e) { st.msg = e.message; st.err = true; }
    st.busy = false; render();
  }

  function render() {
    const box = document.getElementById("auditPanel"); if (!box || box.hidden) return;
    const f = st.f, me = A(), names = [...new Map(st.rows.filter(r => r.actor_uid).map(r => [r.actor_uid, who(r)])).entries()];
    if (f.uid && !names.some(n => n[0] === f.uid)) names.unshift([f.uid, "고른 사람"]);
    const all = allOf(me);
    const scope = all ? "이 지점 전체" : (DEPT[me.dept] || me.dept || "") + " 부서 기록(우리 부서 사람이 한 일 + 우리 부서 일을 다른 부서가 한 것)";
    box.innerHTML = `<div class="sp-head"><b>감사 로그</b><button type="button" class="x2" data-al="close" aria-label="닫기">×</button></div>
      <section class="sp-card"><p class="sp-g"><b>① 찾기</b>(사람 · 날짜 · 객실) → <b>② 줄 확인</b>(누가 · 언제 · 무엇을 · 전 → 후) → <b>③ 필요하면 [되돌리기]</b>. 보는 범위: ${esc(scope)}.${me.owner ? " 로그인 · 직원 관리 기록은 「직원·권한 → 감사 로그」 탭." : ""}</p>
        <div class="sp-tabs" role="group" aria-label="기간">${PERIODS.map(([v, t]) => `<button type="button" data-alp="${v}" aria-pressed="${f.per === v}">${t}</button>`).join("")}</div>
        <form id="alF" class="sp-form" autocomplete="off">
          ${f.per === "x" ? `<label>시작 <input type="date" name="from" value="${esc(f.from || kday())}"></label><label>끝 <input type="date" name="to" value="${esc(f.to || kday())}"></label>` : ""}
          <label>사람 <select name="uid"><option value="">모두</option>${names.map(([u, n]) => `<option value="${esc(u)}" ${f.uid === u ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          ${all ? `<label>부서 <select name="dept"><option value="">모두</option>${Object.keys(DEPT).map(d => `<option value="${d}" ${f.dept === d ? "selected" : ""}>${DEPT[d]}</option>`).join("")}</select></label>` : ""}
          <label>동작 종류 <select name="col"><option value="">모두</option>${COLS.map(([c, n]) => `<option value="${c}" ${f.col === c ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          <label>객실 <input name="room" value="${esc(f.room)}" maxlength="20" placeholder="예: main-1201"></label>
          <label>찾을 말 <input name="q" value="${esc(f.q)}" maxlength="40" placeholder="동작 · 객실 · 문서"></label>
          <button class="btn main" ${st.busy ? "disabled" : ""}>찾기</button>
          ${OPS.Csv && me.kind === "personal" ? `<button type="button" class="btn" data-al="csv" ${st.busy ? "disabled" : ""}>CSV 내려받기</button>` : ""}
        </form></section>
      ${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}">${esc(st.msg)}</p>` : ""}
      <section class="sp-card">${st.busy && !st.rows.length ? `<p class="sp-g">불러오는 중…</p>` : !st.rows.length ? `<p class="sp-g">이 조건에 맞는 기록이 없습니다.</p>` :
        `<ul class="al">${st.rows.map(r => `<li data-alid="${esc(r.id)}" class="${r.op === "undo" ? "al-u" : r.undone_by ? "al-x" : ""}">
          <div class="al-h"><b>${esc(fmt(r.at))}</b> · ${esc(who(r))}${r.actor_dept ? ` <span class="sp-c">${esc(DEPT[r.actor_dept] || r.actor_dept)}</span>` : ""} · <b>${esc(r.label || "")}</b>${r.room ? ` · ${esc(r.room)}` : ""}</div>
          <div class="al-c">${changes(r).map(c => `<div>${esc(c)}</div>`).join("")}</div>
          ${r.undone_by ? `<div class="sx off">되돌림됨(${esc(r.undone_name || "")} · ${esc(r.undone_at ? fmt(r.undone_at) : "")})</div>` : ""}
          ${canUndo(r) ? `<button type="button" class="btn sm" data-alundo="${esc(r.id)}">되돌리기</button>` : ""}</li>`).join("")}</ul>
        ${st.more ? `<button type="button" class="btn" data-al="more" ${st.busy ? "disabled" : ""}>더 보기</button>` : ""}`}</section>`;
  }
  function open() {
    let box = document.getElementById("auditPanel");
    if (!box) { box = document.createElement("div"); box.id = "auditPanel"; box.className = "sp"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "감사 로그"); document.body.appendChild(box); }
    box.hidden = false; st.open = true; render(); load(false);
  }
  document.addEventListener("click", e => {
    if (e.target.closest("#auditBtn")) { open(); return; }
    const box = document.getElementById("auditPanel"); if (!box || box.hidden || !box.contains(e.target)) return;
    const b = e.target.closest("[data-al]"), p = e.target.closest("[data-alp]"), u = e.target.closest("[data-alundo]");
    if (b && b.dataset.al === "close") { box.hidden = true; st.open = false; return; }
    if (b && b.dataset.al === "more") { load(true); return; }
    if (b && b.dataset.al === "csv") { csv(); return; }
    if (p) { st.f.per = p.dataset.alp; render(); if (st.f.per !== "x") load(false); return; }
    if (u) { undo(u.dataset.alundo); return; }
  });
  document.addEventListener("submit", e => {
    if (e.target.id !== "alF") return; e.preventDefault();
    const fd = new FormData(e.target); ["from", "to", "uid", "dept", "col", "room", "q"].forEach(k => { if (fd.has(k)) st.f[k] = String(fd.get(k) || "").trim(); });
    if (st.f.per === "x" && st.f.from && st.f.to && st.f.from > st.f.to) { const x = st.f.from; st.f.from = st.f.to; st.f.to = x; }
    load(false);
  });

  // 메뉴 단추: 개인 계정 · OWNER · 책임 매니저 · 부서장 + 서버에 audit_list가 있을 때만(0039 운영 적용 전에는 만들지 않음)
  async function probe() {
    try { await rpc("audit_list", { p: { limit: 1 } }); return true; } catch (e) { return false; }
  }
  G.OPS_AUDITLOG = {
    state: st, open,
    async mount() {
      const me = A();
      if (me.kind !== "personal" || !(me.owner || me.head || me.lead) || !sb()) return;
      if (st.avail === null) st.avail = await probe();
      if (!st.avail || document.getElementById("auditBtn")) return;
      const place = () => {
        const ap = document.querySelector("#acctDD .wpop") || document.querySelector(".me");
        if (!ap) { setTimeout(place, 300); return; }
        if (document.getElementById("auditBtn")) return;
        const btn = document.createElement("button"); btn.type = "button"; btn.className = "tgl"; btn.id = "auditBtn"; btn.textContent = "감사 로그";
        const lb = ap.querySelector("#lockBtn"); ap.insertBefore(btn, lb || null);
      };
      place();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
