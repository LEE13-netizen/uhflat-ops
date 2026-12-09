// [web] 2026-12-08 DB 규칙 0039: 화면에서만 일어나는 동작(CSV 내보내기 등)을 감사 기록에 한 줄 — 서버 함수 audit_note
//   쓰는 법: OPS.Audit && OPS.Audit.note("export", { kind: "linen-use", from, to, rows: n })   (docs/자료-내보내기-CSV-설계.md 2장)
//   받는 칸: kind · from · to · rows · n · target · room · dept · fmt(서버가 이 밖은 거절). 손님 이름 · 예약번호 · 연락처 · 메모 글은 넣지 않는다
//   기록이 실패해도 원래 동작(내려받기)은 막지 않는다. 서버에 함수가 없으면(0039 적용 전) 조용히 꺼진다
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  let off = false;
  OPS.Audit = {
    async note(act, info) {
      const c = OPS.SB;
      if (off || !c || typeof c.rpc !== "function") return null;
      try {
        const { data, error } = await c.rpc("audit_note", { p_act: String(act || ""), p: info || {} });
        if (error) { if (error.code === "PGRST202" || error.code === "42883") off = true; return null; }
        return data;
      } catch (e) { return null; }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
