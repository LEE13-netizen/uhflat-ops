/* 보관함 「특이사항」(대표 지시 537 · 결정 538) — 일일 · 월 정산에서 적은 특이사항(settle_issues)을 기간 · 상태 · 호수로 찾기 + CSV.
   읽는 범위 = 서버 규칙 그대로(daily = 프론트 전원, month = 상세 등급). 여기서는 상태(미처리 · 처리)만 바꾼다. 한 줄 모양 = settle/notes.js(일일 · 월 정산과 같음).
   CSV: 내용 본문 없음(web/csv.js 공통 규칙), 예약번호는 뒤 4자리만, 개인 계정만 */
(function (G) {
  "use strict";
  const OPS = G.OPS, N = G.SettleNotes, esc = N.esc, S = { p: "m0", from: "", to: "", f: "all", q: "", rows: [], names: {}, key: "", busy: false, err: "", msg: null, flip: "", all: false, at: 0 };
  const PAGE = 1000, CAP = 60, mEnd = ym => ym + "-" + String(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()).padStart(2, "0"), ymAdd = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
  const range = () => { const ym = N.kst().slice(0, 7), m = S.p === "m1" ? ymAdd(ym, -1) : ym; return S.p === "pick" ? [S.from, S.to] : [m + "-01", mEnd(m)]; };
  const kor = e => { const m = String((e && e.message) || e), c = e && e.code; return c === "40001" || /먼저 고쳤/.test(m) ? "다른 직원이 먼저 고쳤습니다. [다시 불러오기]를 누른 뒤 다시 바꿔 주세요." : /마감/.test(m) ? "마감된 달입니다. 상태는 관리자가 바꿀 수 있습니다." : c === "42501" || /row-level|permission/i.test(m) ? "이 일은 권한이 있는 직원만 할 수 있습니다." : /fetch|network/i.test(m) ? "인터넷 연결을 확인해 주세요." : m; };
  const LK = "opsSettleLocal:v1", local = () => { try { return JSON.parse(localStorage.getItem(LK) || "null") || { issues: [] }; } catch (e) { return { issues: [] }; } };
  const api = () => OPS.SB ? {
    async list(a, b) { const out = []; for (let i = 0; ; i += PAGE) { const { data, error } = await OPS.SB.from("settle_issues").select("*").in("kind", ["daily", "month"]).gte("occurred_on", a).lte("occurred_on", b).order("occurred_on").order("id").range(i, i + PAGE - 1); if (error) throw error; out.push(...(data || [])); if (!data || data.length < PAGE) return out; } },
    async names(ids) { if (!ids.length) return {}; const { data } = await OPS.SB.from("profiles").select("user_id, name").in("user_id", ids); const o = {}; (data || []).forEach(r => { o[r.user_id] = r.name; }); return o; },
    async upd(id, v, patch) { const { data, error } = await OPS.SB.from("settle_issues").update(patch).eq("id", id).eq("version", v).select("id, version"); if (error) throw error; if (!data || !data.length) { const e = new Error("먼저 고쳤습니다"); e.code = "40001"; throw e; } return data[0]; }
  } : {   // 로그인 없는 시험판: 정산 화면 시험판과 같은 기기 저장
    async list(a, b) { return (local().issues || []).filter(x => ["daily", "month"].includes(x.kind) && x.occurred_on >= a && x.occurred_on <= b); },
    async names() { return {}; },
    async upd(id, v, patch) { const d = local(), x = d.issues.find(i => i.id === id); if (!x || x.version !== v) { const e = new Error("먼저 고쳤습니다"); e.code = "40001"; throw e; } Object.assign(x, patch, { version: v + 1 }); localStorage.setItem(LK, JSON.stringify(d)); return { id, version: v + 1 }; }
  };
  const good = ([a, b]) => /^\d{4}-\d{2}-\d{2}$/.test(a || "") && /^\d{4}-\d{2}-\d{2}$/.test(b || "") && a <= b && (Date.parse(b) - Date.parse(a)) / 864e5 < 366;
  async function load(redraw, force) {
    const r = range(), k = r.join("~"); if (!good(r) || S.busy || (!force && S.key === k && Date.now() - S.at < 60e3)) return;   // 다시 열면 1분마다 새로(다른 직원이 적은 것)
    S.busy = true; const same = S.key === k; S.key = k; S.at = Date.now(); if (!same) { S.rows = []; S.all = false; } S.err = "";
    try { const A = api(), L = (await A.list(r[0], r[1])).filter(N.isNote); S.names = Object.assign(S.names, await A.names([...new Set([].concat(...L.map(x => [x.created_by, x.updated_by])).filter(x => x && !S.names[x]))]).catch(() => ({}))); S.rows = L; } catch (e) { S.err = kor(e); }
    S.busy = false; if (range().join("~") !== k) load(redraw); redraw();
  }
  const when = x => at(x.created_at), at = v => { const t = Date.parse(v || ""); if (!isFinite(t)) return ""; const k = new Date(t + 9 * 3600e3).toISOString(); return k.slice(5, 10).replace("-", "/") + " " + k.slice(11, 16); };
  const nm = u => (OPS.Auth && u && u === OPS.Auth.uid ? "나" : u === "local" ? "이 기기" : S.names[u] || "직원"), who = x => nm(x.created_by);
  const me = () => { const A = OPS.Auth; return A ? { uid: A.uid, owner: A.owner, head: A.head && (A.dept === "FO" || A.dept === "MG") } : { head: true }; };   // 부서장 = 프론트 · 관리(정산을 보는 부서, settle-store.js와 같음)
  const row = x => N.row(x, { date: true, who: who(x), when: when(x), busy: S.flip, can: N.canOff(x, me()), offWho: nm(x.updated_by), offWhen: at(x.updated_at) });
  const inQ = () => { const q = S.q.replace(/\s|호/g, ""); return S.rows.filter(x => !q || String(x.room || "").replace(/\s/g, "").includes(q)).sort((a, b) => (a.occurred_on > b.occurred_on ? -1 : a.occurred_on < b.occurred_on ? 1 : N.byAt(b, a))); };
  const shown = () => inQ().filter(x => S.f === "off" ? N.isOff(x) : !N.isOff(x) && (S.f === "all" || (S.f === "open") === (x.status !== "처리")));
  function listHtml() {
    const L = shown(), V = S.all ? L : L.slice(0, CAP);
    return L.length ? V.map(row).join("") + (L.length > V.length ? `<button type="button" class="btn" data-ntb="all">나머지 ${L.length - V.length}건 더 보기</button>` : "") : `<p class="sub">${S.busy ? "불러오는 중…" : S.err ? "" : S.rows.length ? "맞는 특이사항이 없습니다." : "이 기간에 적은 특이사항이 없습니다."}</p>`;
  }
  const count = () => { const A = inQ(), Q = A.filter(N.isReal), o = Q.filter(x => x.status !== "처리").length; return [Q.length, o, Q.length - o, A.length - Q.length]; };
  const chips = () => { const c = count(), b = (k, t) => `<button type="button" class="btn" data-ntb="f:${k}" aria-pressed="${S.f === k}">${t}</button>`; return b("all", "전체 " + c[0]) + b("open", "미처리 " + c[1]) + b("done", "처리 " + c[2]) + (c[3] || S.f === "off" ? b("off", "잘못 적음 " + c[3]) : ""); };
  function html(o) {
    load(o.redraw); const r = range(), P = (k, t) => `<button type="button" class="btn" data-ntb="p:${k}" aria-pressed="${S.p === k}">${t}</button>`;
    return `<section class="card nt-arch"><div class="nt-h"><h2>특이사항</h2><span class="sub">일일 · 월 정산에서 적은 것</span><span class="nt-sp"></span><a class="btn" href="settle/">일일 정산에서 적기 ▶</a></div>
      <div class="nt-flt"><div class="nt-ch">${P("m0", "이번 달")}${P("m1", "지난달")}${P("pick", "기간 고르기")}</div>${S.p === "pick" ? `<input type="date" id="ntFrom" aria-label="시작 날짜" value="${esc(S.from)}"><input type="date" id="ntTo" aria-label="끝 날짜" value="${esc(S.to)}">` : ""}</div>
      <div class="nt-flt"><div class="nt-ch" id="ntChips">${chips()}</div><input id="ntQ" aria-label="호수 찾기" placeholder="호수 찾기" autocomplete="off" style="width:150px" value="${esc(S.q)}"><span class="nt-sp"></span>${OPS.Csv && OPS.Csv.allowed() ? '<button type="button" class="btn" data-ntb="csv">CSV 내려받기</button>' : ""}</div>
      ${S.p === "pick" && !good(r) ? `<p class="nt-msg err">${r[0] && r[1] ? "시작 날짜가 끝 날짜보다 앞이어야 하고, 한 번에 1년까지 볼 수 있습니다" : "시작 날짜와 끝 날짜를 골라 주세요"}</p>` : ""}${S.err ? `<p class="nt-msg err">! ${esc(S.err)} <button type="button" class="btn sm" data-ntb="again">다시 불러오기</button></p>` : ""}${S.msg ? `<p class="nt-msg ${S.msg[0]}" role="status">${esc(S.msg[1])}</p>` : ""}
      ${o.detail ? "" : '<p class="sub">월 정산에서 적은 것은 부서장 · 책임 매니저에게만 보입니다</p>'}<div id="ntL">${listHtml()}</div></section>`;
  }
  const COLS = [{ k: "d", h: "날짜", v: x => x.occurred_on }, { k: "src", h: "적은 곳", v: x => (x.kind === "month" ? "월 정산" : "일일 정산") }, { k: "type", h: "유형", v: x => N.label(x).type || "유형 없음" }, { k: "ch", h: "플랫폼", v: x => N.label(x).ch }, { k: "room", h: "객실", v: x => x.room || "" }, { k: "r4", h: "예약번호 뒤 4자리", v: x => x.res_last4 || "" },
    { k: "a", h: "정정 전(원)", v: x => x.amount_before, num: true }, { k: "b", h: "정정 후(원)", v: x => x.amount_after, num: true }, { k: "st", h: "상태", v: x => (N.isOff(x) ? "취소(잘못 적음)" : x.status === "처리" ? "처리" : "미처리") }, { k: "due", h: "처리 예정일", v: x => N.parse(x).due }, { k: "by", h: "적은 사람", v: who }, { k: "at", h: "적은 때", v: when }];
  async function click(e, redraw) {
    const b = e.target.closest("[data-ntb],[data-ntst],[data-ntoff]"); if (!b) return false; S.msg = null;
    if (b.dataset.ntoff) { if (S.flip) return true; const x = S.rows.find(r => r.id === b.dataset.ntoff); if (!x) return true; S.flip = x.id; redraw(); try { const on = await N.flipOff(x, api().upd, (OPS.Auth && OPS.Auth.uid) || "local"), md = N.md(x.occurred_on) + " "; S.msg = ["ok", on ? N.offMsg(md, on).replace("아래 「잘못 적음」에서", "[잘못 적음]을 눌러") : N.offMsg(md, on)]; } catch (er) { S.msg = ["err", "! " + kor(er)]; } S.flip = ""; redraw(); return true; }
    if (b.dataset.ntst) { if (S.flip) return true; const x = S.rows.find(r => r.id === b.dataset.ntst); if (!x) return true; S.flip = x.id; redraw(); try { const to = await N.flip(x, api().upd); S.msg = ["ok", `✓ ${N.md(x.occurred_on)} 특이사항을 ${to}로 바꿨습니다`]; } catch (er) { S.msg = ["err", "! " + kor(er)]; } S.flip = ""; redraw(); return true; }
    const [k, v] = b.dataset.ntb.split(":");
    if (k === "p") { S.p = v; if (v === "pick" && !S.from) { S.from = N.kst().slice(0, 8) + "01"; S.to = N.kst(); } } else if (k === "f") S.f = v; else if (k === "all") S.all = true;
    else if (k === "again") { S.err = ""; load(redraw, true); }
    else if (k === "csv") { const r = range(); try { const d = OPS.Csv.download({ kind: "settle-notes", title: "특이사항", from: r[0], to: r[1], cols: COLS, rows: shown().slice().reverse() }); S.msg = ["ok", `✓ 특이사항 ${d.n}줄을 CSV로 저장했습니다(내용 글은 들어 있지 않습니다)`]; } catch (er) { S.msg = ["err", "! " + (er.message || er)]; } }
    redraw(); return true;
  }
  function input(e, redraw) {
    if (e.target.id === "ntQ") { S.q = e.target.value; const D = G.document; D.getElementById("ntL").innerHTML = listHtml(); D.getElementById("ntChips").innerHTML = chips(); return true; }   // 치는 동안 글자 칸은 그대로 둔다
    if (e.type === "change" && (e.target.id === "ntFrom" || e.target.id === "ntTo")) { S[e.target.id === "ntFrom" ? "from" : "to"] = e.target.value; redraw(); return true; }
    return false;
  }
  OPS.SettleNotesBox = { html, click, input, COLS, state: S };
})(typeof window !== "undefined" ? window : globalThis);
