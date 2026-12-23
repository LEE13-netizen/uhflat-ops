/* 정산 공통 판정(재검수 ③, Ops 11기) — "다 읽고 다 대조했을 때만 정상 완료". 일일(daily.js) · 월(month-calc.js) 정산이 같은 함수 · 같은 말을 쓴다(원칙 4 · 6).
   c = { n: 올린 플랫폼 파일의 줄(취소 · 겹친 줄 제외, 월 정산은 그 달 예약), ok: 대조한 줄, no: 대조 못 한 줄, out: 범위 밖 줄(다른 달 — 판정에서 뺌, 수는 보임), fx: 원화 아닌 줄, noBld: 연동 묶음이 없는 동(신관 12월), unk · noCol: 모르는 상태 · 상태 칸 없는 파일, got · read · unread: 받은 · 읽은 · 못 읽은 파일 줄(settle/infile.js), miss: 예약표에 있는데 대조 못 한 예약(파일을 올린 플랫폼), problems: 불일치 수, compared: 양쪽을 맞춰 본 예약 수 }
   계산하지 않는다: 엔진 결과를 센 수만 받는다. 저장 상태는 DB가 받는 값(정상 완료 · 불일치 있음 · 확인 대기) 그대로. */
(function (G) {
  "use strict";
  const clean = c => !c.no && !c.unread && !c.unk && !c.noCol && !c.fx && !(c.noBld && c.noBld.length) && !c.miss && c.ok + (c.out || 0) === c.n;                                   // 받은 것을 모두 대조했나
  const status = c => (c.problems ? "불일치 있음" : c.compared && clean(c) ? "정상 완료" : "확인 대기");
  const text = (c, unit) => (c && c.got ? `받은 줄 ${c.got} · 읽은 줄 ${c.read} · 못 읽은 줄 ${c.unread}` + (c.n ? " · " : "") : "") + (c && c.n ? `올린 ${unit === "예약" ? `파일의 이 달 예약 ${c.n}건` : `${c.n}줄(취소 제외)`} 중 ${c.ok}${unit === "예약" ? "건" : "줄"} 대조` + (c.no ? ` · ${c.no}${unit === "예약" ? "건" : "줄"} 못 함` : "") + (c.out ? ` · ${c.out}줄은 범위 밖(다른 달)` : "") : "");
  G.SettleJudge = { clean, status, text };
})(typeof window !== "undefined" ? window : globalThis);
