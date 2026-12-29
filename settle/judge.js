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
    (o.days || []).forEach(s => (s.k === "pre" ? s.miss : []).concat((s.rest || []).map(x => `${x.ch} 설명 안 됨`)).forEach(t => { if (!(I && I.dup(t)) && !(/^예약 \d+건 대조 못 함\(/.test(t) && wait.some(x => /^대조 못 한 예약/.test(x.t))) && !wait.some(x => /^(구분 없는|채널 모름|글자로 적힌)/.test(t) && x.t.slice(0, 4) === t.slice(0, 4))) M.set(t, (M.get(t) || []).concat(s.d)); }));
    M.forEach((ds, t) => add(`${t}(${ds.slice(0, 3).map(md).join(" · ")}${ds.length > 3 ? ` 외 ${ds.length - 3}일` : ""})`, / 파일 없음$/.test(t) ? "빠진 플랫폼 파일을 함께 올리기" : /파일 기간 밖/.test(t) ? "그 날짜까지 든 플랫폼 파일로 다시 올리기" : /채널 모름/.test(t) ? "예약표 메모에 플랫폼 · 예약번호 적기" : /글자로 적힌/.test(t) ? "예약표 칸을 숫자로 고치기" : /구분 없는/.test(t) ? "예약표 칸에 플랫폼 색이나 메모 넣기" : "표에서 그 날짜 확인하기"));
    const k = o.problems ? "bad" : wait.length ? "wait" : "ok";
    return { k, status: k === "ok" ? "정상 완료" : k === "bad" ? "불일치 있음" : "확인 대기", wait, why: wait.map(x => x.t).join(" · "), fix: wait.length ? wait[0].fix : "" };
  }
  // 두 엔진(일일 · 월)이 같은 예약을 말하나: 예약번호 뒤 4자리가 같으면 같은 예약, 번호가 없으면 같은 날 · 겹치는 방
  const nums = r => String(r || "").split(/\s*[·,]\s*/).map(x => x.replace(/[^0-9]/g, "")).filter(Boolean);
  //   뒤 4자리가 같아도 날짜도 다르고 방도 하나도 안 겹치면 다른 예약(결정 601 ③, 10번)
  const same = (a, b) => (a.l4 && b.l4 ? a.l4 === b.l4 && (a.d === b.d || !nums(a.room).length || !nums(b.room).length || nums(a.room).some(x => nums(b.room).includes(x))) : a.d === b.d && nums(a.room).some(x => nums(b.room).includes(x)));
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
      if (!had) { o.nop = true; return mon(day(m1, -1)); }   // 지난달 예약표가 없음 → 1일 예약은 확인할 수 없음(불일치로 세지 않고 「대조 못 함」으로 보임)
      const now = N.filter(n => String(n[0]).slice(0, 10) === m1).map(n => n[8]).filter(Boolean);
      return N.some(n => String(n[0]).slice(0, 10) === day(m1, -1) && K(String(n[4] || "")) === o.ch && !(n[8] && now.length && !now.includes(n[8]))) ? (o.sure = true, mon(day(m1, -1))) : ""; }
  }
  // 숙박이 예약표 자료가 없는 달에 걸친 예약(2026-12-27, Ops 확인): 우리가 가진 칸이 자료가 있는 끝 달까지 빈틈없이 이어지고 금액 합이 파일 총액을 넘지 않으면, 나머지 밤 · 금액은 그 없는 달에 적혀 있을 수 있다 → 맞다고도 틀리다고도 할 수 없음(「대조 못 함」)
  //   o = { ci, co 파일의 숙박, cells: [{ d, n }] 예약표 칸, S 칸 합, P 파일 총액, tol, has(달) = 그 달 예약표 자료가 있나 } → "2월" · "10월 · 2월" 또는 ""(자료가 다 있음 · 칸이 끝 달까지 안 이어짐 · 금액이 넘침 = 그대로 불일치)
  const dAdd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), mAdd = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
  function edge(o) {
    const C = (o.cells || []).filter(c => c.d).map(c => ({ d: c.d, e: dAdd(c.d, c.n || 1) })).sort((a, b) => (a.d < b.d ? -1 : 1)); if (!C.length || !o.ci || !o.co || o.co <= o.ci) return "";
    let a = C[0].d.slice(0, 7), b = a; if (!o.has(a)) return ""; while (a > o.ci.slice(0, 7) && o.has(mAdd(a, -1))) a = mAdd(a, -1); while (b < o.co.slice(0, 7) && o.has(mAdd(b, 1))) b = mAdd(b, 1);
    const lo = a + "-01", hi = mAdd(b, 1) + "-01", pre = o.ci < lo, post = o.co > hi; if (!pre && !post) return "";
    let end = C[0].e; if (C[0].d !== (pre ? lo : o.ci)) return ""; for (const c of C) { if (c.d > end) return ""; if (c.e > end) end = c.e; }
    if ((end > hi ? hi : end) !== (post ? hi : o.co) || !(Number(o.S) <= Number(o.P) + Math.max(0.5, o.tol || 0))) return "";
    return [pre ? +mAdd(a, -1).slice(5) + "월" : "", post ? +mAdd(b, 1).slice(5) + "월" : ""].filter(Boolean).join(" · ");
  }
  const edgeWhy = m => `숙박이 ${m}에 걸쳐 있는데 ${m} 예약표 자료가 없습니다 → ${m} 예약표가 들어오면 다시 대조합니다(지금은 맞다고도 틀리다고도 할 수 없음)`;
  // 묶음에서 "그 달 그 동 예약표 자료가 있나"
  const hasOf = (parts, bld) => { const S = new Set((parts || []).filter(p => (!bld || p.bld === bld) && (p.payload.nights || []).length).map(p => p.ym)); return m => S.has(m); };
  // 돈은 맞고 예약번호만 틀린 꼴(2026-12-24 실제 자료): 같은 날 두 방 칸에 같은 번호가 적혀 있고, 파일에는 번호가 다른 예약이 방 수만큼 있음.
  //   cells = 방마다 예약표 금액, files = 파일 예약마다 금액 → 하나씩 1원 안에서 모두 짝이 맞을 때만 true(금액이 다르면 진짜 불일치로 둠)
  const paired = (cells, files) => { if (cells.length < 2 || cells.length !== files.length) return false; const s = x => x.slice().sort((a, b) => a - b), a = s(cells), b = s(files); return a.every((v, i) => v > 0 && Math.abs(v - b[i]) < 1); };
  const numWhy = (rooms, x, ys) => `돈은 맞고 예약번호만 다릅니다 — ${rooms.join(" · ")} 칸에 같은 번호(…${x})가 적혀 있는데 파일에는 …${[x].concat(ys).join(" · …")} ${ys.length + 1}건이 있습니다 → 예약표 메모에서 한 칸의 번호를 …${ys.join(" · …")}(으)로 고쳐 주세요`;
  const status = c => (c.problems ? "불일치 있음" : c.compared && clean(c) ? "정상 완료" : "확인 대기");
  const text = (c, unit) => (c && c.got ? `받은 줄 ${c.got} · 읽은 줄 ${c.read} · 못 읽은 줄 ${c.unread}` + (c.n ? " · " : "") : "") + (c && c.n ? `올린 ${unit === "예약" ? `파일의 이 달 예약 ${c.n}건` : `${c.n}줄(취소 제외)`} 중 ${c.ok}${unit === "예약" ? "건" : "줄"} 대조` + (c.no ? ` · ${c.no}${unit === "예약" ? "건" : "줄"} 못 함` : "") + (c.out ? ` · ${c.out}줄은 범위 밖(다른 달)` : "") : "");
  // 돈은 맞고 예약표 글자만 고칠 예약(2026-12-25 Ops 11기: 빨강은 돈이 다르거나 한쪽에만 있는 것만, 이런 줄은 주황). 정산을 막는 것은 같다 → { fix: 고칠 것 한마디 } 또는 null
  //   일일: r = 엔진 줄, l4(번호) = 뒤 4자리
  const has = v => v !== null && v !== undefined && v !== "", tail = (l4, v) => String(v || "").split(/\s*,\s*/).filter(Boolean).map(x => "…" + l4(x)).join(" · ");
  // 두 번호를 나란히: 뒤 4자리가 같으면 다른 자리가 보일 때까지(6~8자리). 연동 자료의 다른 번호는 뒤 4자리만 알므로 그렇게 적는다
  function pair(l4, a, b) {
    const f = l4.full || l4, x = String(f(a) || ""), y = String(f(b) || ""); if (/,/.test(String(a)) || /,/.test(String(b)) || !x || !y || x.slice(-4) !== y.slice(-4)) return tail(l4, a) + " → " + tail(l4, b);
    for (let n = 6; n <= 8; n++) if (x.length >= n && y.length >= n && x.slice(-n) !== y.slice(-n)) return `…${x.slice(-n)} → …${y.slice(-n)}`;
    return `…${x.slice(-4)} → …${y.length > 4 ? y.slice(-8) : y}(뒤 4자리는 같고 앞자리가 다름)`;
  }
  function softDay(r, l4) {
    const n = String(r.note || ""), t = String(r.basis || ""), s = r.sheetAmount, p = r.platformAmount, D = d => +String(d).slice(5, 7) + "/" + +String(d).slice(8, 10);
    if (/^(취소건|시트미기재|플랫폼미확인|값불일치)$/.test(r.status) || /중복|취소|불일치|분할 의심/.test(n)) return null;
    if (r.status !== "일치" && !(has(s) && has(p) && Math.abs(Number(s) - Number(p)) < 1)) return null;   // 「일치」 = 엔진이 예약 전체 금액이 맞다고 한 줄
    if (r.__fix && Math.abs(Number(s) - Number(p)) < 1) return { fix: r.__fix };
    if (r.status === "예약번호 고치기") return { fix: `메모 번호 ${tail(l4, r.resNo)} → ${tail(l4, (r.__res || []).join(","))}(한 칸만)` };
    if (r.errKind === "예약번호 오기입" && has(r.sheetResNo)) return { fix: `메모 번호 ${pair(l4, r.sheetResNo, r.resNo)}` };
    if (r.errKind === "예약번호 누락") return { fix: `메모에 예약번호 ${tail(l4, r.resNo)} 적기` };
    let m = /시트엔 플랫폼이 "([^"]+)"/.exec(t); if (r.errKind && m) return { fix: `메모 플랫폼 ${m[1]} → ${r.channel}` };
    if (/플랫폼명/.test(r.errKind || "")) return { fix: `메모에 플랫폼 ${r.channel} 적기` };
    m = /^\[채널 오기입 의심\] 시트 코멘트엔 "([^"]+)".*?"([^"]+)" 채널 DB/.exec(t); if (m) return { fix: `메모 플랫폼 ${m[1]} → ${m[2]}` };
    const e = r.stayErr; if (e) return { fix: `날짜 · 박수 확인: 예약표 ${D(e.sci)} ${e.sn}박 · 파일 ${D(e.pci)} ${e.pn}박` };
    return { fix: "" };
  }
  //   월: r = 엔진 줄. 두 달로 나눈 금액만 다르고 합은 맞는 예약도 여기
  function softMonth(r, l4) {
    if (r.status === "NUM") return { fix: r.fixTxt || "" };
    if (r.kind !== "unit" || r.cancelled || !/^(INFO|MANUAL|SPLIT|SPLIT_ERR|ZERO)$/.test(r.status) || !has(r.Stot) || !has(r.P) || Math.abs(r.Stot - r.P) > (r.tolU || 0) + 0.5) return null;
    if (/^SPLIT/.test(r.status)) return { fix: "달마다 나눈 금액만 확인" };
    const sp = r.u && r.u.secondPass, T = (r.issues || []).map(i => String(i.msg || "")).join("\n"); let m;
    if (sp && sp.kind === "diff" && sp.sheetRes) return { fix: `메모 번호 ${pair(l4, sp.sheetRes, r.resNo)}` };
    if (sp && sp.kind === "weak") return { fix: `메모에 예약번호 ${tail(l4, r.resNo)} 적기` };
    if ((m = /시트 채널 표기 "([^"]+)" ↔ 플랫폼 파일 "([^"]+)"/.exec(T))) return { fix: `메모 플랫폼 ${m[1]} → ${m[2]}` };
    if ((m = /체크인 날짜 불일치 — 시트 (\S+) ↔ 플랫폼 (\S+)/.exec(T))) return { fix: `체크인 확인: 예약표 ${m[1].slice(5).replace("-", "/")} · 파일 ${m[2].slice(5).replace("-", "/")}` };
    if ((m = /표기는 \S+ \((\d+)박\) ↔ 플랫폼 \S+ \((\d+)박\)/.exec(T))) return { fix: `박수 확인: 예약표 ${m[1]}박 · 파일 ${m[2]}박` };
    return { fix: "" };
  }
  // 월 엔진은 번호가 다르고 이름도 못 찾으면 한 예약을 「파일에만」 · 「예약표에만」 두 줄로 낸다. 일일이 같은 방 · 같은 날 · 같은 금액의 번호 오기입으로 찾았으면(q) 그 예약표 쪽 줄(p)은 같은 예약
  const twin = (q, p) => !!q.soft && !!q.rno && q.date === p.checkin && nums(q.room).join() === nums(p.rooms).join() && Math.abs((q.sheetAmount || 0) - (p.sheet || 0)) < 1;
  // 불일치 수를 돈 문제와 표기로 나눈 한마디 → { hard, soft, text }
  const tally = list => { const S = (list || []).filter(p => p.soft), soft = S.length, hard = (list || []).length - soft, w = S.filter(p => p.wings || p.wname).length; return { hard, soft, text: [hard ? `불일치 ${hard}건` : "", soft ? "금액은 맞음" : "", soft - w ? `예약표 고칠 것 ${soft - w}건` : "", w ? `윙스 고칠 것 ${w}건` : ""].filter(Boolean).join(" · ") }; };
  G.SettleJudge = { edge, edgeWhy, hasOf, softDay, softMonth, twin, tally, paired, numWhy, verdict, same, clean, status, text, prevFile };
})(typeof window !== "undefined" ? window : globalThis);
