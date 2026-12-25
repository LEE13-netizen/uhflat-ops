/* 정산 공통 판정(재검수 ③, Ops 11기) — "다 읽고 다 대조했을 때만 정상 완료". 일일(daily.js) · 월(month-calc.js) 정산이 같은 함수 · 같은 말을 쓴다(원칙 4 · 6).
   c = { n: 올린 플랫폼 파일의 줄(취소 · 겹친 줄 제외, 월 정산은 그 달 예약), ok: 대조한 줄, no: 대조 못 한 줄, out: 범위 밖 줄(다른 달 — 판정에서 뺌, 수는 보임), fx: 원화 아닌 줄, noBld: 연동 묶음이 없는 동(신관 12월), unk · noCol: 모르는 상태 · 상태 칸 없는 파일, got · read · unread: 받은 · 읽은 · 못 읽은 파일 줄(settle/infile.js), miss: 예약표에 있는데 대조 못 한 예약(파일을 올린 플랫폼), problems: 불일치 수, compared: 양쪽을 맞춰 본 예약 수 }
   계산하지 않는다: 엔진 결과를 센 수만 받는다. 저장 상태는 DB가 받는 값(정상 완료 · 불일치 있음 · 확인 대기) 그대로. */
(function (G) {
  "use strict";
  const clean = c => !(c.badF && c.badF.length) && !c.no && !c.unread && !c.unk && !c.noCol && !c.fx && !c.neg && !(c.noBld && c.noBld.length) && !c.miss && c.ok + (c.out || 0) === c.n;                                   // 받은 것을 모두 대조했나
  // 한 판정(재검수 ③ 2차, Ops 11기): 저장 상태 · 화면 앞머리 · 다음 할 일 · 날짜 요약이 모두 이 결과를 쓴다. 확실히 맞다고 할 수 없는 까닭이 하나라도 있으면 「정상 완료」가 아니다
  //   o = { problems, compared, lines(파일 줄), miss(예약표에 있는데 못 맞춘 예약), days: [대조한 날의 날짜 상태 — settle/daystate.js], more: [{ t 까닭, fix 다음 할 일 }] }
  //   → { k: "ok" | "bad" | "wait", status(DB 값), wait: [{ t, fix }], why, fix }
  function verdict(o) {
    const L = o.lines || {}, I = G.SettleInfile, wait = [], add = (t, fix) => { if (t && !wait.some(x => x.t === t)) wait.push({ t, fix }); };
    if (!o.compared) add("대조한 예약 0건", "날짜 · 파일이 맞는지 보고 다시 올리기");
    if (I) I.why(L).forEach(t => add(t, I.fix(L)));
    if (L.no) add(`올린 파일 ${L.no}줄 대조 못 함`, "그 달 예약표 파일을 함께 올리기");
    if (o.miss) add(`예약표에 있는데 대조 못 함 ${o.miss}건`, "예약표 메모에 예약번호 적기(「대조 못 함」 예약)");
    if (L.n !== undefined && !L.no && !clean(L) && !wait.length) add("올린 파일에 대조하지 못한 줄이 있음", "날짜 · 파일이 맞는지 보고 다시 올리기");
    (o.more || []).forEach(x => add(x.t, x.fix));
    const M = new Map(), md = d => +d.slice(5, 7) + "/" + +d.slice(8, 10);
    (o.days || []).forEach(s => (s.k === "pre" ? s.miss : []).concat((s.rest || []).map(x => `${x.ch} 설명 안 됨`)).forEach(t => { if (!(I && I.dup(t)) && !wait.some(x => /^(구분 없는|채널 모름|글자로 적힌)/.test(t) && x.t.slice(0, 4) === t.slice(0, 4))) M.set(t, (M.get(t) || []).concat(s.d)); }));
    M.forEach((ds, t) => add(`${t}(${ds.slice(0, 3).map(md).join(" · ")}${ds.length > 3 ? ` 외 ${ds.length - 3}일` : ""})`, / 파일 없음$/.test(t) ? "빠진 플랫폼 파일을 함께 올리기" : /파일 기간 밖/.test(t) ? "그 날짜까지 든 플랫폼 파일로 다시 올리기" : /채널 모름/.test(t) ? "예약표 메모에 플랫폼 · 예약번호 적기" : /글자로 적힌/.test(t) ? "예약표 칸을 숫자로 고치기" : /구분 없는/.test(t) ? "예약표 칸에 플랫폼 색이나 메모 넣기" : "표에서 그 날짜 확인하기"));
    const k = o.problems ? "bad" : wait.length ? "wait" : "ok";
    return { k, status: k === "ok" ? "정상 완료" : k === "bad" ? "불일치 있음" : "확인 대기", wait, why: wait.map(x => x.t).join(" · "), fix: wait.length ? wait[0].fix : "" };
  }
  // 두 엔진(일일 · 월)이 같은 예약을 말하나: 예약번호 뒤 4자리가 같으면 같은 예약, 번호가 없으면 같은 날 · 겹치는 방
  const nums = r => String(r || "").split(/\s*[·,]\s*/).map(x => x.replace(/[^0-9]/g, "")).filter(Boolean);
  const same = (a, b) => (a.l4 && b.l4 ? a.l4 === b.l4 : a.d === b.d && nums(a.room).some(x => nums(b.room).includes(x)));
  // 「플랫폼 파일에 없음」이 사실은 지난달 파일을 봐야 하는 예약인가(2026-12-24 11월 실제 자료 — 달을 넘겨 묵는 예약이 매달 거짓 불일치로 나왔다)
  //   o = { ci 예약표의 첫 날, room, ch, M 보는 달, parts 예약표 묶음, chKey } → 찾을 달("10월") 또는 ""
  //   2026-12-24(실제 자료 2차): 지난달 예약표로 확인되면(칸이 지난달에 시작 · 전날 같은 방 · 같은 플랫폼, 다른 예약번호가 아님) 파일이 언제부터 들었는지와 상관없이 「지난달부터 묵은 예약」 — 파일에 지난달 체크인 줄이 섞여 있어도 매달 1일이 거짓 불일치로 나오지 않게
  //   확실함(sure) = 칸이 지난달에 시작 · 전날 같은 방 · 같은 플랫폼. nop = 그 달 1일에 시작하는데 지난달 예약표가 없음 → 확인 못 함
  function prevFile(o) {
    const K = o.chKey || (x => x), rm = nums(o.room), day = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), m1 = o.M + "-01";
    if (!o.ci) return ""; const mon = d => +d.slice(5, 7) + "월";
    let ad = o.ci; const N = []; (o.parts || []).forEach(p => (p.payload.nights || []).forEach(n => { if (n[2] === "sold" && rm.includes(String(Number(n[1])))) N.push(n); }));
    N.forEach(n => { if (String(n[0]).slice(0, 10) === o.ci && n[6] && String(n[6]).slice(0, 10) < ad) ad = String(n[6]).slice(0, 10); });
    if (ad < m1) { o.sure = true; return mon(ad); }   // sure = 예약표로 확인됨(짐작 아님)
    { if (ad !== m1) return ""; const pm = day(m1, -1).slice(0, 7), had = (o.parts || []).some(p => p.ym === pm && (p.payload.nights || []).length);
      if (!had) { o.nop = true; return mon(day(m1, -1)); }   // 지난달 예약표가 없음 → 1일 예약은 확인할 수 없음(불일치로 세지 않고 「확인 못 함」으로 보임)
      const now = N.filter(n => String(n[0]).slice(0, 10) === m1).map(n => n[8]).filter(Boolean);
      return N.some(n => String(n[0]).slice(0, 10) === day(m1, -1) && K(String(n[4] || "")) === o.ch && !(n[8] && now.length && !now.includes(n[8]))) ? (o.sure = true, mon(day(m1, -1))) : ""; }
  }
  // 돈은 맞고 예약번호만 틀린 꼴(2026-12-24 실제 자료): 같은 날 두 방 칸에 같은 번호가 적혀 있고, 파일에는 번호가 다른 예약이 방 수만큼 있음.
  //   cells = 방마다 예약표 금액, files = 파일 예약마다 금액 → 하나씩 1원 안에서 모두 짝이 맞을 때만 true(금액이 다르면 진짜 불일치로 둠)
  const paired = (cells, files) => { if (cells.length < 2 || cells.length !== files.length) return false; const s = x => x.slice().sort((a, b) => a - b), a = s(cells), b = s(files); return a.every((v, i) => v > 0 && Math.abs(v - b[i]) < 1); };
  const numWhy = (rooms, x, ys) => `돈은 맞고 예약번호만 다릅니다 — ${rooms.join(" · ")} 칸에 같은 번호(…${x})가 적혀 있는데 파일에는 …${[x].concat(ys).join(" · …")} ${ys.length + 1}건이 있습니다 → 예약표 메모에서 한 칸의 번호를 …${ys.join(" · …")}(으)로 고쳐 주세요`;
  const status = c => (c.problems ? "불일치 있음" : c.compared && clean(c) ? "정상 완료" : "확인 대기");
  const text = (c, unit) => (c && c.got ? `받은 줄 ${c.got} · 읽은 줄 ${c.read} · 못 읽은 줄 ${c.unread}` + (c.n ? " · " : "") : "") + (c && c.n ? `올린 ${unit === "예약" ? `파일의 이 달 예약 ${c.n}건` : `${c.n}줄(취소 제외)`} 중 ${c.ok}${unit === "예약" ? "건" : "줄"} 대조` + (c.no ? ` · ${c.no}${unit === "예약" ? "건" : "줄"} 못 함` : "") + (c.out ? ` · ${c.out}줄은 범위 밖(다른 달)` : "") : "");
  G.SettleJudge = { paired, numWhy, verdict, same, clean, status, text, prevFile };
})(typeof window !== "undefined" ? window : globalThis);
