/* 정산 화면 ↔ 예약표 연동 자료(결정 270 · DB 규칙 0072) — 일일 · 월 정산이 같이 쓴다.
   - fetch: 정산 줄(settle_sheet_read, 달 · 동마다 1묶음)과 대조 열쇠(settle_sheet_salt)를 읽는다. 열쇠는 이 화면 메모리에만.
   - amounts: 「예약표 금액」 표 — 시트 칸 금액(밤 단위 원장 nights, 유상 'sold'만)을 플랫폼 × 날짜로 더한다. 기타 결제(misc)는 따로 한 줄.
   - 손님 이름 · 연락처 · 메모 원문은 이 자료에 없다(구글 안에서 뺌, 결정 91 · 272). 예약번호는 가짜 번호 · 뒤 4자리만.
   - 연동 자료가 없거나 읽지 못하면 ok = false → 화면은 지금처럼 예약표 파일을 함께 올리게 한다(예비). */
(function (G) {
  "use strict";
  const ymAdd = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const kstYm = ms => new Date((ms || Date.now()) + 9 * 3600e3).toISOString().slice(0, 7);

  // yms: 읽을 달 목록 → { ok, parts:[{ym, bld, payload}], salt, synced(가장 늦은 반영 시각 ms), fps, err }
  async function fetch(S, yms) {
    const out = { ok: false, parts: [], salt: "", synced: 0, fps: [], err: "" };
    if (!S || !S.api || !S.api.sheetRead) { out.err = "연동 자료를 읽을 수 없는 판입니다"; return out; }
    try {
      for (const ym of yms) {
        const rows = await S.api.sheetRead(ym);
        (rows || []).forEach(r => {
          if (!r || !r.payload || !Array.isArray(r.payload.cells)) return;
          out.parts.push({ ym, bld: r.bld, payload: r.payload });
          const t = Date.parse(r.synced_at || "") || 0; if (t > out.synced) out.synced = t;
          if (r.fp) out.fps.push(ym + ":" + r.bld + ":" + r.fp);
        });
      }
      if (!out.parts.length) { out.err = "예약표 연동 자료가 아직 없습니다"; return out; }
      out.salt = await S.api.sheetSalt();
      if (!out.salt) { out.err = "대조 열쇠를 읽지 못했습니다"; out.parts = []; return out; }
      out.ok = true;
    } catch (e) { out.err = (e && e.message) || "연동 자료를 읽지 못했습니다"; out.parts = []; }
    return out;
  }

  // 반영 시각 글: "예약표 반영 14:02 (12분 전)"
  function ago(ms, now) {
    if (!ms) return "";
    const t = new Date(ms + 9 * 3600e3).toISOString().slice(11, 16), m = Math.max(0, Math.round(((now || Date.now()) - ms) / 60000));
    return "예약표 반영 " + t + " (" + (m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전") + ")";
  }

  // 「예약표 금액」 — ym 달, bld = "main" | "annex" | "all"
  //   → { days:["YYYY-MM-DD"…], rows:[{ch, by:{날짜: 원}, total, nights}], misc:{by, total}, dayTotal:{날짜: 원}, total, nights }
  function amounts(parts, ym, bld) {
    const end = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
    const days = []; for (let i = 1; i <= end; i++) days.push(ym + "-" + String(i).padStart(2, "0"));
    const rows = {}, dayTotal = {}, misc = { by: {}, total: 0 };
    let total = 0, nights = 0;
    parts.forEach(p => {
      if (p.ym !== ym || (bld !== "all" && p.bld !== bld)) return;
      (p.payload.nights || []).forEach(n => {
        const d = String(n[0]); if (d.slice(0, 7) !== ym || n[2] !== "sold") return;
        const a = Number(n[3]) || 0, ch = n[4] || "(채널 없음)", r = rows[ch] || (rows[ch] = { ch, by: {}, total: 0, nights: 0 });
        r.by[d] = (r.by[d] || 0) + a; r.total += a; r.nights++; dayTotal[d] = (dayTotal[d] || 0) + a; total += a; nights++;
      });
      if (!G.SettleBld && p.bld === "main" && (bld === "all" || bld === "main")) (p.payload.misc || []).forEach(m => {
        const d = String(m[0]), a = Number(m[1]) || 0; if (d.slice(0, 7) !== ym || !a) return;
        misc.by[d] = (misc.by[d] || 0) + a; misc.total += a; dayTotal[d] = (dayTotal[d] || 0) + a; total += a;
      });
    });
    // 기타 결제(결정 443): 전체 = 지금 값(본관 묶음 misc) 그대로, 본관 · 신관 = 동별 장부 칸(settle/bld.js — 화면에 있을 때)
    if (G.SettleBld) { const M = G.SettleBld.misc(parts.filter(p => p.ym === ym), d => d.slice(0, 7) === ym)[bld === "main" || bld === "annex" ? bld : "all"];
      Object.keys(M).forEach(d => { const a = M[d]; if (!a) return; misc.by[d] = (misc.by[d] || 0) + a; misc.total += a; dayTotal[d] = (dayTotal[d] || 0) + a; total += a; }); }
    const list = Object.values(rows).sort((a, b) => b.total - a.total || (a.ch < b.ch ? -1 : 1));
    return { ym, bld, days, rows: list, misc, dayTotal, total, nights };
  }

  G.SettleSheet = { fetch, ago, amounts, ymAdd, kstYm };
})(typeof window !== "undefined" ? window : globalThis);
