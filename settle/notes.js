/* 특이사항 앞머리(유형 · 플랫폼) · 처리 예정일 — 쓰는 꼴과 읽는 꼴을 여기 한 곳에서만 정한다(대표 지시 537, 원칙 4). 새 저장 칸 없음.
   - settle_issues.cause = "[유형|플랫폼] 내용"(플랫폼 없으면 "[유형] 내용"), evidence_note = "처리 예정 YYYY-MM-DD"
   - 화면은 내용만 고치는 칸에 넣고 앞머리는 build()가 붙인다 → 사람이 앞머리를 지울 수 없다
   - 예전 글(앞머리 없음 · 직접 확인)은 유형 ""로 그대로 읽는다 */
(function (G) {
  "use strict";
  const TYPES = ["환불 대기", "금액 정정", "요율 변경", "현장 결제", "중복 입력", "예약 누락", "날짜 오입력", "방 배정", "정보 누락", "취소", "기타"];
  const HEAD = /^\[([^\[\]|]+)(?:\|([^\[\]|]+))?\] ?/, DUE = /^처리 예정 (\d{4}-\d{2}-\d{2})$/, MAX = 500;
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
  function parse(x) {
    const c = String((x && x.cause) || ""), m = c.match(HEAD), k = m && TYPES.includes(m[1]) ? m : null, d = String((x && x.evidence_note) || "").match(DUE);
    return { type: k ? k[1] : "", ch: k ? k[2] || "" : "", text: k ? c.slice(k[0].length) : c, due: d ? d[1] : "" };
  }
  // 유형별 건수(많은 것 먼저). 앞머리 없는 예전 글은 「유형 없음」
  function byType(rows) { const m = {}; (rows || []).forEach(x => { const t = parse(x).type || "유형 없음"; m[t] = (m[t] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  G.SettleNotes = { TYPES, MAX, room, build, parse, byType };
})(typeof window !== "undefined" ? window : globalThis);
