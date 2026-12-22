/* 정산 특이사항 되읽기(2026-12-22 대표 지시, Ops 11기 전달) — 일일 · 월 화면이 저장한 특이사항(settle_issues)을 다시 보인다.
   읽는 범위 = 서버 규칙 그대로(0033 · 0036 · 0043: daily = 결과 등급, month = 상세 등급, 발생일 달 = period). 새 저장 · 새 칸 없음.
   손님 정보: 객실 · 예약번호 뒤 4자리만(저장 때와 같음). 원인 · 조치 글은 저장된 그대로(서버가 긴 숫자를 이미 거절). */
(function (G) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const yms = dates => [...new Set((dates || []).filter(Boolean).map(d => String(d).slice(0, 7)))].sort();
  // 줄 맞춤 열쇠 — 저장 때(index.html · month.html putIssue)와 같은 꼴: 객실 글자 그대로 · 예약번호 영숫자 끝 4자리
  const roomKey = r => /^[0-9A-Za-z가-힣 \-]{1,20}$/.test(String(r || "")) ? String(r) : "";
  const last4 = no => String(no || "").replace(/[^A-Za-z0-9]/g, "").slice(-4);
  const key = (date, room, l4) => [String(date || ""), roomKey(room), String(l4 || "")].join("|");
  const keyOf = x => key(x.occurred_on, x.room, x.res_last4);
  // 불러오기: 고른 날짜들의 달을 읽어 kinds만 · 날짜 순 · 적은 사람 이름
  async function load(S, dates, kinds) {
    if (!S || !S.api || S.mode === "nologin") return { rows: [], names: {}, err: null };
    try {
      const parts = await Promise.all(yms(dates).map(m => S.api.listIssues(m)));
      const rows = [].concat(...parts).filter(x => !kinds || kinds.includes(x.kind))
        .sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : String(a.created_at || "") < String(b.created_at || "") ? -1 : 1));
      const names = S.api.names ? await S.api.names(rows.map(x => x.created_by)).catch(() => ({})) : {};
      return { rows, names, err: null };
    } catch (e) { return { rows: [], names: {}, err: e }; }
  }
  const whoOf = (x, names, me) => x.created_by && me && me.uid === x.created_by ? "나" : x.created_by === "local" ? "이 기기" : names[x.created_by] || "직원";
  const whenOf = x => { const t = Date.parse(x.created_at || ""); if (!isFinite(t)) return ""; const k = new Date(t + 9 * 3600e3).toISOString(); return k.slice(5, 10).replace("-", "/") + " " + k.slice(11, 16); };
  const KIND = { daily: "일일", month: "월" };
  // 한 줄: 「적음」 · 누가 · 언제 · 원인 · 조치(opts.where = 날짜 · 객실 · 뒤 4자리도 앞에)
  function line(x, names, me, opts) {
    const o = opts || {};
    const where = o.where ? `<b>${esc(String(x.occurred_on).slice(5).replace("-", "/"))}</b>${x.room ? " · " + esc(x.room) : ""}${x.res_last4 ? " · …" + esc(x.res_last4) : ""}${o.kind && KIND[x.kind] ? ` · <span class="sub">${KIND[x.kind]}</span>` : ""} · ` : "";
    return `<div class="is-line"><span class="is-tag">적음</span>${where}<span class="sub">${esc(whoOf(x, names, me))}${whenOf(x) ? " · " + esc(whenOf(x)) : ""}</span><br>원인: ${esc(x.cause)}${x.action ? `<br><span class="sub">조치: ${esc(x.action)}</span>` : ""}</div>`;
  }
  // 줄별 묶음: 열쇠 → [특이사항]
  function byKey(rows) { const m = new Map(); (rows || []).forEach(x => { const k = keyOf(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }
  G.SettleIssues = { load, line, key, keyOf, byKey, last4, roomKey, yms, esc };
})(typeof window !== "undefined" ? window : globalThis);
