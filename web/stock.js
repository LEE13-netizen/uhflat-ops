/* [web] 2026-12-21 재고 한 곳(대표 결정 389 넓힌 범위 · 390~397 = 가, 설계 docs/채팅-재고기록-389-설계메모.md v2) — 화면 1차
   - 서버: DB 규칙 0092(stock_items · stock_moves · stock_put · stock_fix · stock_item_put · stock_moves_list). 0092가 없는 DB(운영 적용 전)에서는
     함수가 없다는 응답을 받으면 이 카드 전체를 숨긴다(기존 「린넨 · 세탁」 화면 그대로 — 기록 손실 없음).
   - 셈(설계 2장 · 394 = 가): 린넨 총재고 = 마지막 실사 + 그 뒤 입고 − 그 뒤 폐기(확인된 것) · 비품 = 마지막 실사 + 그 뒤 입고 − 그 뒤 불출(완료).
     투입 · 회수(청소 도장)는 도는 양이라 칸으로만. 이미 있는 기록(불출 · 폐기 장부 · 하루 마감 기록)은 다시 입력받지 않고 그대로 센다(원칙 1 · 4).
   - 동별 투입 · 회수: 하루 마감 기록의 동별 칸(hk.bb — web/hk-linen.js snapFields가 2026-12-21부터 남김). 그 전 날은 "동별 자료 없음"으로 센다(원칙 8).
   - 쓰기(실사 · 입고 · 고침 · 기타 품목) = 재고 관리자(391: 키핑 부서장 · 책임 매니저 · 프론트 부서장 · OWNER, 키핑은 담당 동만). 서버가 다시 막는다.
   - 손님 정보 없음. 메모는 40자 · 긴 숫자 막음(서버). CSV = 개인 계정만(OPS.Csv). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => (n == null || n === "" ? "—" : Number(n).toLocaleString("ko-KR"));
  const UNITS = ["장", "개", "병", "롤", "박스", "통", "세트", "ea", "pcs"];
  const CATS = [["all", "전체"], ["linen", "린넨 8"], ["supply", "비품"], ["etc", "기타"]];
  const VIEWS = [["d", "일자별"], ["w", "주간"], ["m", "월간"]];
  const BLDS = [["main", "본관"], ["annex", "신관"]];
  const DELIV_KEY = { big: "large", small: "small" };   // 불출 품목 키 → 재고 키(바스 · 페이스는 린넨 키로 묶음)
  const LG_KEY = { large: "large", small: "small" };     // 폐기 장부(0042, 품목 5개) — 커버 묶음 3개는 8품목과 키가 달라 2차
  const S = { on: null, b: "main", view: "w", off: 0, cat: "all", items: [], moves: [], base: [], from: "", to: "", at: 0, busy: false, err: "", form: null, msg: "", draft: {} };

  const pad2 = x => String(x).padStart(2, "0"), ymdOf = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00"); t.setDate(t.getDate() + n); return ymdOf(t); };
  const today = () => (OPS.ymd ? OPS.ymd(Date.now()) : ymdOf(new Date()));
  const dayOf = at => ymdOf(new Date(typeof at === "number" ? at : Date.parse(at)));
  // 기간: d = 하루 · w = 월요일 시작 주 · m = 달. off = 0 이번, −1 지난 …
  function period(view, off, t) {
    t = t || today();
    if (view === "d") { const d = addDays(t, off); return { from: d, to: d, label: d.slice(5).replace("-", "/") }; }
    if (view === "m") { const x = new Date(t.slice(0, 8) + "01T00:00:00"); x.setMonth(x.getMonth() + off); const f = ymdOf(x); const e = new Date(x); e.setMonth(e.getMonth() + 1); e.setDate(0);
      return { from: f, to: ymdOf(e), label: f.slice(0, 7).replace("-", "년 ") + "월" }; }
    const d = new Date(t + "T00:00:00"), wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd + off * 7); const f = ymdOf(d), e = addDays(f, 6);
    return { from: f, to: e, label: `${f.slice(5).replace("-", "/")}~${e.slice(5).replace("-", "/")}` };
  }
  const missingFn = e => /PGRST202|42883|Could not find the function|does not exist/i.test(String((e && (e.code || "")) + " " + (e && e.message || "")));
  async function rpc(fn, args) {
    if (!OPS.SB) throw Object.assign(new Error("서버에 연결되지 않았습니다"), { code: "PGRST202" });
    const { data, error } = await OPS.SB.rpc(fn, args);
    if (error) { const x = new Error(error.message && /[가-힣]/.test(error.message) ? error.message : "저장하지 못했습니다 — 잠시 뒤 다시 눌러 주세요"); x.code = error.code; x.raw = error.message; throw x; }
    return data;
  }
  // 불러오기: 기간 사건 + "지금" 기준(내일부터 본 기준 = 지금까지 마지막 실사 + 그 뒤 입고)
  async function load(force, done) {
    if (S.busy || S.on === false) return;
    const p = period(S.view, S.off);
    if (!force && S.at && S.from === p.from && S.to === p.to && Date.now() - S.at < 60000) return;
    S.busy = true; S.from = p.from; S.to = p.to;   // 오류가 나도 같은 기간은 60초 안에 다시 부르지 않음(그리기 → 불러오기 끝없는 반복 막음)
    try {
      const t1 = addDays(today(), 1);
      const [a, b] = await Promise.all([rpc("stock_moves_list", { p_from: p.from, p_to: p.to }), rpc("stock_moves_list", { p_from: t1, p_to: t1 })]);
      Object.assign(S, { on: true, items: a.items || [], moves: a.moves || [], base: b.base || [], since: b, from: p.from, to: p.to, at: Date.now(), err: "" });
      // "지금" 계산에 쓰는, 기준 뒤 사건(고침 · 취소)은 기간 밖일 수 있어 지금까지 범위를 한 번 더 읽는다(기준이 있는 품목만, 최대 1년)
      const oldest = (S.base || []).reduce((m, x) => (!m || x.at < m ? x.at : m), "");
      if (oldest) { const f = dayOf(oldest), lim = addDays(today(), -365), c = await rpc("stock_moves_list", { p_from: f < lim ? lim : f, p_to: today() }); S.recent = c.moves || []; }
      else S.recent = [];
    } catch (e) { if (missingFn(e)) S.on = false; else { S.err = e.message || String(e); S.at = Date.now(); } }
    finally { S.busy = false; if (done) done(); }
  }
  // 사건 정리: count · in · note 줄마다 고침(fix) 마지막 값 · 취소(void) 반영
  function settle(moves) {
    const refs = {}; (moves || []).forEach(m => { if (m.ref) (refs[m.ref] || (refs[m.ref] = [])).push(m); });
    return (moves || []).filter(m => m.kind === "count" || m.kind === "in" || m.kind === "note").map(m => {
      const R = refs[m.id] || [], v = R.some(x => x.kind === "void"), fx = R.filter(x => x.kind === "fix").sort((a, b) => a.id - b.id).pop();
      return Object.assign({}, m, { qty: fx ? fx.qty : m.qty, fixed: !!fx, void: v });
    }).filter(m => !m.void);
  }
  // ctx = { snaps, deliv, lgStates(확인된 폐기 [{row}]) }
  function calc(ctx) {
    const b = S.b, P = settle(S.moves).filter(m => m.b === b), R = settle(S.recent || []).filter(m => m.b === b);
    const inP = (m, f, t) => { const d = dayOf(m.at); return d >= f && d <= t; };
    const deliv = (ctx.deliv || []).filter(d => d && d.done && !d.cancel && (d.b || String(d.roomId || "").split("-")[0]) === b);
    const disc = (ctx.lgOk || []).filter(s => s.row && s.row.b === b);
    const snapDays = (ctx.snaps || []).filter(s => s && s.kind !== "manual" && s.date >= S.from && s.date <= S.to);
    const bbDays = snapDays.filter(s => s.hk && s.hk.bb && s.hk.bb[b]);
    const rows = (S.items || []).filter(it => it.on && (S.cat === "all" || it.cat === S.cat)).map(it => {
      const k = it.id, lin = it.cat === "linen";
      const base = (S.base || []).find(x => x.b === b && x.item === k) || null;
      const delQ = (f, t, after) => deliv.reduce((n, d) => { const at = d.done.at; if ((after != null ? at > after : true) && (f ? dayOf(at) >= f && dayOf(at) <= t : true))
        Object.keys(d.items || {}).forEach(x => { if ((DELIV_KEY[x] || x) === k) n += +d.items[x] || 0; }); return n; }, 0);
      const disQ = (f, t, after) => disc.reduce((n, s) => (LG_KEY[s.row.item] === k && (after != null ? Date.parse(s.row.at) > after : true) && (f ? dayOf(s.row.at) >= f && dayOf(s.row.at) <= t : true) ? n + (+s.row.qty || 0) : n), 0);
      // 지금 계산 값 = 기준(마지막 실사 + 그 뒤 입고, 서버) − 그 뒤 폐기(린넨) / 불출(비품)
      const bAt = base ? Date.parse(base.at) : null;
      const now = base ? base.qty + (base.in_after || 0) - (lin ? disQ(null, null, bAt) : delQ(null, null, bAt)) : null;
      const lastC = R.filter(m => m.item === k && m.kind === "count").sort((a, c) => (a.at < c.at ? 1 : -1))[0] || null;
      const pin = P.filter(m => m.item === k && m.kind === "in" && inP(m, S.from, S.to)).reduce((n, m) => n + m.qty, 0);
      const pc = P.filter(m => m.item === k && (m.kind === "count" || m.kind === "note") && inP(m, S.from, S.to)).sort((a, c) => (a.at < c.at ? 1 : -1))[0] || null;
      const ln = lin ? bbDays.reduce((n, s) => n + (+((s.hk.bb[b].ln || {})[k]) || 0), 0) : null, rc = lin ? bbDays.reduce((n, s) => n + (+((s.hk.bb[b].rc || {})[k]) || 0), 0) : null;
      return { id: k, name: it.name, unit: it.unit, cat: it.cat, base, last: lastC, now, inP: pin, cntP: pc, disP: lin && LG_KEY[k] ? disQ(S.from, S.to) : null, delP: delQ(S.from, S.to), ln, rc, gap: lin && bbDays.length ? ln - rc : null };
    });
    return { rows, days: snapDays.length, bbDays: bbDays.length };
  }
  // 재고 관리자(391 = 가) — 화면에서 단추를 보일지만(서버가 다시 막음)
  function canMgr(b) {
    const A = OPS.Auth; if (!A || A.kind !== "personal") return false;
    if (A.owner) return true;
    const ok = (A.head && (A.dept === "HK" || A.dept === "FO")) || A.lead;
    return !!ok && (A.dept !== "HK" || !A.homeB || !b || A.homeB === b);
  }
  function seg(name, list, cur) { return `<span class="seg" role="group" aria-label="${esc(name)}">${list.map(([v, t]) => `<button type="button" data-stk="${esc(name)}|${esc(v)}" aria-pressed="${v === cur}">${esc(t)}</button>`).join("")}</span>`; }
  // 카드. ctx = { snaps, deliv, lgOk, bName(id) }
  function card(ctx) {
    if (S.on === false) return "";
    if (S.on === null && S.err) { load(false, ctx.render); return `<section class="card stkcard" id="stkCard"><h2>재고</h2><p class="sub">재고 기록을 불러오지 못했습니다 — 잠시 뒤 다시 엽니다. (${esc(S.err)})</p></section>`; }
    if (S.on === null) { load(false, ctx.render); return `<section class="card stkcard" id="stkCard"><h2>재고</h2><p class="sub">불러오는 중…</p></section>`; }
    load(false, ctx.render);
    const C = calc(ctx), p = period(S.view, S.off), mgr = (OPS.Stock.canMgr || canMgr)(S.b), bn = (BLDS.find(x => x[0] === S.b) || [])[1];
    const lastAny = C.rows.map(r => r.last).filter(Boolean).sort((a, c) => (a.at < c.at ? 1 : -1))[0];
    const top = `<p class="sub stkwhere">${esc(bn)} · 마지막 실사 ${lastAny ? `<b data-noi18n>${esc(dayOf(lastAny.at).slice(5).replace("-", "/"))}</b> ${esc(lastAny.by || "")}` : "<b>아직 없음</b> — [실사 적기]로 처음 센 값을 넣어 주세요"} · 투입 · 회수 · 불출 · 폐기는 이미 있는 기록에서 저절로 셉니다</p>`;
    const bar = `<div class="stkbar">${seg("b", BLDS, S.b)}${seg("view", VIEWS, S.view)}<span class="seg" role="group" aria-label="기간 옮기기"><button type="button" data-stk="off|-1" aria-label="이전">◀</button><button type="button" data-stk="off|0" aria-pressed="${S.off === 0}" data-noi18n>${esc(p.label)}</button><button type="button" data-stk="off|1" aria-label="다음"${S.off >= 0 ? " disabled" : ""}>▶</button></span>${seg("cat", CATS, S.cat)}</div>
      <div class="acts stkacts">${mgr ? `<button type="button" class="btn main" data-stk="form|count">실사 적기</button><button type="button" class="btn" data-stk="form|in">입고 적기</button><button type="button" class="btn" data-stk="form|item">기타 품목 더하기</button>` : ""}${OPS.Csv && OPS.Csv.allowed() ? `<button type="button" class="btn" data-stk="csv|1">CSV</button>` : ""}</div>`;
    const th = `<tr><th>품목</th><th>마지막 실사</th><th>+ 입고</th><th>− 폐기</th><th>− 불출</th><th>= 지금 계산</th><th>투입</th><th>회수</th><th>투입−회수</th></tr>`;
    const grp = c => `<tr class="grp"><td colspan="9">${esc((CATS.find(x => x[0] === c) || [])[1])}</td></tr>`;
    let lastCat = "";
    const tr = r => (S.cat === "all" && r.cat !== lastCat ? (lastCat = r.cat, grp(r.cat)) : "") + `<tr><td>${esc(r.name)}${r.cat === "etc" ? ` <span class="tag">기타</span>` : ""} <small class="sub">${esc(r.unit)}</small></td>
      <td>${r.last ? `${fmt(r.last.qty)}${r.last.src === "chat" ? ` <span class="tag">채팅</span>` : ""}` : "—"}</td><td>${fmt(r.inP || null)}</td><td>${r.cat === "linen" ? (r.disP == null ? `<small class="sub">2차</small>` : fmt(r.disP || null)) : "—"}</td>
      <td>${fmt(r.delP || null)}</td><td><b>${fmt(r.now)}</b></td><td>${r.ln == null ? "—" : fmt(r.ln)}</td><td>${r.rc == null ? "—" : fmt(r.rc)}</td><td>${r.gap == null ? "—" : fmt(r.gap)}</td></tr>`;
    const tbl = C.rows.length ? `<div class="tscroll"><table class="stktbl">${th}${C.rows.map(tr).join("")}</table></div>` : `<div class="empty">품목이 없습니다.</div>`;
    const note = `<p class="sub hint">지금 계산 = 마지막 실사 + 그 뒤 입고 − 그 뒤 폐기(린넨, 확인된 것) / 불출(비품). 입고 · 폐기 · 불출 칸은 고른 기간 합. 투입 · 회수는 하루 마감 기록의 동별 칸(${C.bbDays}/${C.days}일 있음${C.days > C.bbDays ? " — 없는 날은 이 기능 전" : ""}). 커버 폐기는 폐기 장부 품목이 달라 2차.</p>`;
    return `<section class="card stkcard" id="stkCard"><h2>재고 <small>${esc(bn)} · ${esc(p.label)}</small></h2>${top}${bar}${S.form ? form(C) : ""}${S.msg ? `<p class="msg" role="status">${esc(S.msg)}</p>` : ""}${S.err ? `<p class="msg err">${esc(S.err)}</p>` : ""}${tbl}${note}</section>`;
  }
  function form(C) {
    if (S.form === "item") return `<div class="stkform" data-keep><h3>기타 품목 더하기</h3><div class="row2"><label class="f">이름(2~20자)<input id="stkName" maxlength="20" placeholder="예: 샴푸 리필"></label><label class="f">단위<select id="stkUnit">${UNITS.map(u => `<option>${u}</option>`).join("")}</select></label></div>
      <p class="sub hint">손님 정보 · 호수 · 번호는 적지 마세요.</p><div class="acts"><button type="button" class="btn main" data-stk="save|item">더하기</button><button type="button" class="btn" data-stk="form|">닫기</button></div></div>`;
    const cnt = S.form === "count", bn = (BLDS.find(x => x[0] === S.b) || [])[1];
    const rowIn = r => `<tr><td>${esc(r.name)} <small class="sub">${esc(r.unit)}</small></td>${cnt ? `<td>${fmt(r.now)}</td>` : ""}<td><input type="number" inputmode="numeric" min="0" max="99999" data-stkq="${esc(r.id)}" value="${esc(S.draft[r.id] == null ? "" : S.draft[r.id])}" aria-label="${esc(r.name)} 수"></td>${cnt ? `<td data-stkd="${esc(r.id)}"></td>` : ""}</tr>`;
    return `<div class="stkform" data-keep><h3>${cnt ? "실사 적기" : "입고 적기"} · ${esc(bn)} · ${esc(today().slice(5).replace("-", "/"))}</h3>
      <p class="sub">${cnt ? "선반에서 센 값을 넣은 품목만 저장합니다. 옆에 지금 계산 값이 보이고, 다르면 차이가 남습니다." : "새로 들어온 수만 넣습니다(구매 · 세탁에서 돌아온 것)."}</p>
      <div class="tscroll"><table class="stktbl"><tr><th>품목</th>${cnt ? "<th>지금 계산</th>" : ""}<th>${cnt ? "센 값" : "들어온 수"}</th>${cnt ? "<th>차이</th>" : ""}</tr>${C.rows.map(rowIn).join("")}</table></div>
      <label class="f">메모(선택, 40자 · 손님 정보 · 긴 숫자 안 됨)<input id="stkNote" maxlength="40"></label>
      <div class="acts"><button type="button" class="btn main" data-stk="save|${cnt ? "count" : "in"}">${cnt ? "실사 저장" : "입고 저장"}</button><button type="button" class="btn" data-stk="form|">닫기</button></div></div>`;
  }
  // 누름 처리: 돌려줌 true = 처리함. h = { render, toast, setStockDoc(b, big, small) — 린넨실 수(ops_docs stock) 함께 맞춤(397 = 가) }
  async function onClick(t, h) {
    const v = t.dataset.stk; if (!v) return false;
    const [k, x] = v.split("|");
    if (k === "b" || k === "view" || k === "cat") { S[k] = x; if (k !== "cat") { S.off = 0; S.at = 0; } S.msg = ""; h.render(); return true; }
    if (k === "off") { S.off = x === "0" ? 0 : Math.min(0, S.off + +x); S.at = 0; h.render(); return true; }
    if (k === "form") { S.form = x || null; S.draft = {}; S.msg = ""; h.render(); return true; }
    if (k === "csv") { csv(h); return true; }
    if (k === "save") {
      try {
        if (x === "item") {
          const nm = (G.document.getElementById("stkName") || {}).value || "", u = (G.document.getElementById("stkUnit") || {}).value || "개";
          await rpc("stock_item_put", { p_id: null, p_name: nm.trim(), p_unit: u, p_on: true });
          S.form = null; S.msg = `✓ 「${nm.trim()}」 품목을 더했습니다 → 이제 실사 · 입고 · 채팅에서 고를 수 있습니다`;
        } else {
          const C = calc(h.ctx()), note = ((G.document.getElementById("stkNote") || {}).value || "").trim(), lines = [];
          G.document.querySelectorAll("[data-stkq]").forEach(i => { const q = String(i.value).trim(); if (q === "") return; const r = C.rows.find(y => y.id === i.dataset.stkq);
            lines.push(Object.assign({ item: i.dataset.stkq, qty: Math.max(0, Math.min(99999, parseInt(q, 10) || 0)) }, x === "count" && r && r.now != null ? { calc: r.now } : {}, note ? { note } : {})); });
          if (!lines.length) throw new Error("수를 하나 이상 넣어 주세요.");
          await rpc("stock_put", { p_kind: x, p_b: S.b, p_lines: lines });
          // 397 = 가: 린넨실 수 적기를 실사에 합침 — 바스 · 페이스를 셌으면 오늘 린넨실 수(기존 기록)도 같은 값으로
          const big = lines.find(l => l.item === "large"), small = lines.find(l => l.item === "small");
          let also = "";
          if (x === "count" && (big || small) && h.setStockDoc) { try { await h.setStockDoc(S.b, big ? big.qty : null, small ? small.qty : null); also = " · 린넨실 수도 맞춤"; } catch (e) { also = " · 린넨실 수는 못 맞춤(" + (e.message || e) + ")"; } }
          S.form = null; S.draft = {}; S.msg = `✓ ${x === "count" ? "실사" : "입고"} ${lines.length}품목 저장${also} → 표의 「지금 계산」이 새 값으로 바뀝니다`;
        }
        S.at = 0; await load(true);
      } catch (e) { S.msg = ""; S.err = e.message || String(e); }
      h.render(); return true;
    }
    return false;
  }
  function onInput(t) { if (t.dataset && t.dataset.stkq != null) { S.draft[t.dataset.stkq] = t.value; const d = G.document.querySelector(`[data-stkd="${t.dataset.stkq}"]`), row = t.closest("tr");
    if (d && row) { const now = parseInt((row.children[1] || {}).textContent.replace(/[^0-9-]/g, ""), 10), q = parseInt(t.value, 10); d.textContent = isNaN(now) || isNaN(q) ? "" : (q - now > 0 ? "+" : "") + (q - now); d.className = !isNaN(now) && !isNaN(q) && q !== now ? "bad" : ""; } return true; } return false; }
  // CSV: 고른 기간 날짜 × 품목(입고 · 실사 · 불출 · 폐기 · 투입 · 회수) — 손님 정보 없음
  function csv(h) {
    try {
      const ctx = h.ctx(), b = S.b, bn = (BLDS.find(x => x[0] === b) || [])[1], P = settle(S.moves).filter(m => m.b === b), rows = [];
      const items = (S.items || []).filter(it => it.on && (S.cat === "all" || it.cat === S.cat));
      for (let d = S.from; d <= S.to && d <= today(); d = addDays(d, 1)) {
        const sn = (ctx.snaps || []).find(s => s && s.kind !== "manual" && s.date === d), bb = sn && sn.hk && sn.hk.bb && sn.hk.bb[b];
        items.forEach(it => {
          const k = it.id, lin = it.cat === "linen";
          const cnt = P.filter(m => m.item === k && m.kind === "count" && dayOf(m.at) === d).pop(), inn = P.filter(m => m.item === k && m.kind === "in" && dayOf(m.at) === d).reduce((n, m) => n + m.qty, 0);
          const del = (ctx.deliv || []).filter(x => x && x.done && !x.cancel && (x.b || String(x.roomId || "").split("-")[0]) === b && dayOf(x.done.at) === d).reduce((n, x) => { Object.keys(x.items || {}).forEach(y => { if ((DELIV_KEY[y] || y) === k) n += +x.items[y] || 0; }); return n; }, 0);
          const dis = (ctx.lgOk || []).filter(s => s.row && s.row.b === b && LG_KEY[s.row.item] === k && dayOf(s.row.at) === d).reduce((n, s) => n + (+s.row.qty || 0), 0);
          rows.push({ date: d, bld: bn, item: it.name, unit: it.unit, count: cnt ? cnt.qty : "", inq: inn || "", del: del || "", dis: lin && LG_KEY[k] ? dis || "" : "", ln: lin && bb ? (bb.ln || {})[k] || 0 : "", rc: lin && bb ? (bb.rc || {})[k] || 0 : "" });
        });
      }
      const r = OPS.Csv.download({ kind: "stock-ledger", title: "재고", from: S.from, to: S.to, rows,
        cols: [{ k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "item", h: "품목" }, { k: "unit", h: "단위" }, { k: "count", h: "실사(센 값)", num: true }, { k: "inq", h: "입고", num: true },
          { k: "del", h: "불출", num: true }, { k: "dis", h: "폐기(확인)", num: true }, { k: "ln", h: "투입", num: true }, { k: "rc", h: "회수", num: true }] });
      S.msg = `✓ 재고 CSV ${r.n}줄 내려받음(${S.from} ~ ${S.to})`;
    } catch (e) { S.err = e.message || String(e); }
    h.render();
  }
  OPS.Stock = { S, period, settle, calc, card, onClick, onInput, load, canMgr, DELIV_KEY, LG_KEY };
})(typeof window !== "undefined" ? window : globalThis);
