/* 특이사항 앞머리(유형 · 플랫폼) · 처리 예정일 — 쓰는 꼴과 읽는 꼴을 여기 한 곳에서만 정한다(대표 지시 537, 원칙 4). 새 저장 칸 없음.
   - settle_issues.cause = "[유형|플랫폼] 내용"(플랫폼 없으면 "[유형] 내용"), evidence_note = "처리 예정 YYYY-MM-DD"
   - 화면은 내용만 고치는 칸에 넣고 앞머리는 build()가 붙인다 → 사람이 앞머리를 지울 수 없다
   - 예전 글(앞머리 없음 · 직접 확인)은 유형 ""로 그대로 읽는다 */
(function (G) {
  "use strict";
  const TYPES = ["환불 대기", "금액 정정", "요율 변경", "현장 결제", "중복 입력", "예약 누락", "날짜 오입력", "방 배정", "정보 누락", "취소", "기타"];
  const HEAD = /^\[([^\[\]|]+)(?:\|([^\[\]|]+))?\] ?/, DUE = /^처리 예정 (\d{4}-\d{2}-\d{2})$/, MAX = 500, OFF = "잘못 적음";
  const plat = s => String(s || "").replace(/[\[\]|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);
  const realDay = d => { const t = Date.parse(d + "T00:00:00Z"); return /^\d{4}-\d{2}-\d{2}$/.test(d) && isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };
  const head = (type, ch) => { if (!TYPES.includes(type)) throw new Error("유형을 골라 주세요."); const c = plat(ch); return `[${type}${c ? "|" + c : ""}] `; };
  const room = (type, ch) => MAX - head(type, ch).length;   // 내용 칸 최대 글자 수
  // { type, ch, text, due } → 저장할 두 칸
  function build(o) {
    const h = head(o.type, o.ch), t = String(o.text || "").trim(), due = String(o.due || "").trim();
    if (!t) throw new Error("내용을 적어 주세요.");
    if (h.length + t.length > MAX) throw new Error(`내용은 ${MAX - h.length}자까지 적을 수 있습니다(지금 ${t.length}자).`);
    if (due && !realDay(due)) throw new Error("처리 예정일을 확인해 주세요.");
    return { cause: h + t, evidence_note: due ? "처리 예정 " + due : null };
  }
  // 「잘못 적음」(결정 61 · 35, 2026-12-27): 지우지 않고 evidence_note 앞에 "잘못 적음"을 붙인다(되돌리면 뗀다). 내용 · 상태는 그대로, 누가 · 언제 = 서버가 찍는 updated_by · updated_at, 바뀐 이력은 settle_issue_log
  //   표시가 붙은 줄은 건수 · 미처리에서 빠지고 어느 예약과도 짝이 되지 않는다(loose · SettleIssues.keyOf) → 그 예약의 차이가 다시 「확인 남음」으로
  const isOff = x => { const e = String((x && x.evidence_note) || ""); return e === OFF || e.indexOf(OFF + " · ") === 0; };
  const noteOf = x => { const e = String((x && x.evidence_note) || ""); return isOff(x) ? e.slice(OFF.length + 3) : e; };
  // 누를 수 있는 사람(결정 35): 적은 본인 · 부서장 · OWNER. 지금은 화면에서만 막는다(서버 규칙 제안 = docs/정산엔진-재설계.md)
  const canOff = (x, me) => !!me && !!(me.owner || me.head || (me.uid ? x.created_by === me.uid : x.created_by === "local"));
  function parse(x) {
    const c = String((x && x.cause) || ""), m = c.match(HEAD), k = m && TYPES.includes(m[1]) ? m : null, d = noteOf(x).match(DUE);
    return { type: k ? k[1] : "", ch: k ? k[2] || "" : "", text: k ? c.slice(k[0].length) : c, due: d ? d[1] : "" };
  }
  // 유형별 건수(많은 것 먼저). 앞머리 없는 예전 글은 「유형 없음」
  function byType(rows) { const m = {}; (rows || []).forEach(x => { const t = parse(x).type || "유형 없음"; m[t] = (m[t] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  // ---------- 「이상 없음」(대표 결정 539 = 가): 적을 일이 없던 날 = 누른 사람 · 때가 남는 한 줄. 취소도 한 줄 더(지우지 않음, 직접 확인과 같은 방식) ----------
  const NONE = "이상 없음 확인", UNDO = "이상 없음 확인 취소", FROM = "2026-12-28";   // FROM = 이 날부터 「아직 안 봄」을 센다(그 전에는 나이트 오딧에 적었음)
  const isNone = x => !x.room && !x.res_last4 && (x.cause === NONE || x.cause === UNDO);
  const isDirect = x => /^직접 확인(?: 취소)?: /.test(String((x && x.cause) || ""));
  const isNote = x => !isNone(x) && !isDirect(x), isReal = x => isNote(x) && !isOff(x);   // isReal = 사람이 적은 특이사항만(「미처리」도 이것만 셈), isNote = 「잘못 적음」까지
  const byAt = (a, b) => (Date.parse(a.created_at || 0) || 0) - (Date.parse(b.created_at || 0) || 0);
  // 그날 상태: note(적은 것 있음) / none(이상 없음) / todo(아직 안 봄). 특이사항을 적으면 「이상 없음」은 저절로 풀린다
  function day(rows, d) {
    const L = (rows || []).filter(x => String(x.occurred_on) === d), real = L.filter(isReal), last = L.filter(isNone).sort(byAt).pop();
    if (real.length) return { k: "note", n: real.length, open: real.filter(x => x.status !== "처리").length, row: null };
    return last && last.cause === NONE ? { k: "none", n: 0, open: 0, row: last } : { k: "todo", n: 0, open: 0, row: null };
  }
  const noneRow = (d, undo) => ({ occurred_on: d, kind: "daily", res_last4: null, room: null, amount_before: null, amount_after: null, cause: undo ? UNDO : NONE, action: null, evidence_note: null, status: "처리", run_id: null });
  // 어느 예약인지 고르지 않고 적은 것 · 이상 없음은 불일치 한 건을 설명한 것으로 세지 않는다(daystate.js)
  const loose = x => isNone(x) || isOff(x) || (!x.room && !x.res_last4 && !!parse(x).type);

  // ---------- 한 줄(일일 · 월 · 보관함이 같은 모양) ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = n => Math.round(n).toLocaleString("ko-KR") + "원", md = d => +String(d).slice(5, 7) + "/" + +String(d).slice(8, 10);
  const kst = n => new Date((n || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10);
  const ENG = { "값불일치": "금액 다름", "시트미기재": "플랫폼에만 있음", "플랫폼미확인": "파일에 없음", "취소건": "취소 반영 안 됨" };   // 불일치 줄에서 적은 것(앞머리 없음)의 이름
  function label(x) { const p = parse(x); if (p.type) return p; const m = p.text.match(/^(값불일치|시트미기재|플랫폼미확인|취소건) — /); return m ? Object.assign(p, { type: ENG[m[1]], text: p.text.slice(m[0].length) }) : p; }
  // o = { who, when, date(날짜 보임), busy, can([잘못 적음]을 누를 수 있음), offWho · offWhen(잘못 적음을 누른 사람 · 때) }
  function row(x, o) {
    const p = label(x), a = x.amount_before, b = x.amount_after, has = v => v !== null && v !== undefined, off = isOff(x), open = x.status !== "처리", over = !off && open && p.due && p.due < kst();
    const amt = has(a) && has(b) ? (parse(x).type ? `${won(a)} → ${won(b)}` : `예약표 ${won(a)} ↔ 파일 ${won(b)}`) : "";
    const head = [o.date ? `<b>${esc(md(x.occurred_on))}</b>` : "", p.type ? `<b>${esc(p.type)}</b>` : "", x.room ? esc(x.room) : p.type && !x.res_last4 ? "예약 없음" : "", esc(p.ch), x.res_last4 ? "…" + esc(x.res_last4) : "", amt].filter(Boolean).join(" · ");
    const sub = [x.action ? "조치: " + esc(x.action) : "", p.due ? `<span class="${over ? "nt-over" : ""}">처리 예정 ${esc(md(p.due))}${over ? " 지남" : ""}</span>` : "", esc(o.who || ""), esc(o.when || ""), x.kind === "month" ? "월 정산에서 적음" : "", off ? `<b>잘못 적음으로 바꿈: ${esc([o.offWho, o.offWhen].filter(Boolean).join(" · "))}</b>` : ""].filter(Boolean).join(" · ");
    const dis = o.busy === x.id ? " disabled" : "", btn = !x.id ? "" : off ? (o.can ? `<button type="button" class="btn sm" data-ntoff="${esc(x.id)}"${dis}>되돌리기</button>` : "") : `<button type="button" class="btn sm" data-ntst="${esc(x.id)}"${dis}>${open ? "처리로 바꾸기" : "미처리로"}</button>` + (o.can ? `<button type="button" class="btn sm" data-ntoff="${esc(x.id)}"${dis}>잘못 적음</button>` : "");
    return `<div class="nt-row${off ? " nt-off" : ""}" data-nt="${esc(x.id)}"><span class="nt-st ${off ? "x" : open ? "o" : "d"}">${off ? "취소" : open ? "미처리" : "처리"}</span><div class="nt-t">${head ? `<div>${head}</div>` : ""}<div class="nt-c">${esc(p.text)}</div><div class="nt-m">${sub}</div></div>${btn ? `<div class="nt-bs">${btn}</div>` : ""}</div>`;
  }
  // 상태 바꾸기: upd(id, version, patch) → 새 판. 성공하면 그 줄의 상태 · 판을 바꾼다
  async function flip(x, upd) { const to = x.status === "처리" ? "미처리" : "처리", r = await upd(x.id, x.version || 1, { status: to }); x.status = to; x.version = (r && r.version) || (x.version || 1) + 1; return to; }
  // 「잘못 적음」 ↔ 되돌리기: 성공하면 그 줄의 표시 · 판 · 누른 사람을 바꾼다 → 이제 「잘못 적음」인가
  async function flipOff(x, upd, uid) {
    const on = !isOff(x), old = noteOf(x), v = on ? OFF + (old ? " · " + old : "") : old || null; if (v && v.length > MAX) throw new Error("이 줄은 글이 길어 표시를 붙일 수 없습니다. 부서장에게 알려 주세요.");
    const r = await upd(x.id, x.version || 1, { evidence_note: v });
    x.evidence_note = v; x.version = (r && r.version) || (x.version || 1) + 1; x.updated_by = uid || x.updated_by; x.updated_at = (r && r.updated_at) || new Date().toISOString(); return on;
  }
  const offMsg = (d, on) => on ? `✓ ${d}「잘못 적음」으로 바꿨습니다 — 건수에서 뺐습니다. 아래 「잘못 적음」에서 되돌릴 수 있습니다` : `✓ ${d}특이사항을 되돌렸습니다 — 다시 건수에 들어갑니다`;
  // 맨 아래 접힌 줄: 잘못 적은 것(row(x) = 한 줄 HTML)
  const offBox = (list, row, open) => list.length ? `<details class="nt nt-offs"${open ? " open" : ""}><summary>잘못 적음 ${list.length}건</summary>${list.map(row).join("")}</details>` : "";
  G.SettleNotes = { isOff, isNote, canOff, flipOff, offMsg, offBox, TYPES, MAX, FROM, room, build, parse, label, byType, isNone, isDirect, isReal, loose, day, noneRow, row, flip, byAt, md, kst, esc };
})(typeof window !== "undefined" ? window : globalThis);
