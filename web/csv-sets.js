/* [web] 2026-12-08 자료 내보내기(CSV) 2단계 — 청소 완료 · 불출 · 업무 이력 · 인수인계(설계 docs/자료-내보내기-CSV-설계.md 3장 4~7번) — DB 변경 없음
   줄 만들기만 한다(순수 함수). 화면 · 불러오기 · 권한은 app.js가, 파일은 OPS.Csv(web/csv.js)가 맡는다.
   빼는 칸(0028 조건 3 · 0039 4장 메모 목록): 청소 = 추가 내용 · 재실 요청 글 · 비번 제공 / 불출 = 기타 글 · 일부 완료 메모 · 못 함 사유 / 업무 = 상세 · 이력 메모 / 인수인계 = 메모 · 이유 */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const p2 = x => String(x).padStart(2, "0");
  const hm = t => { if (!t) return ""; const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };
  const ymd = t => { if (!t) return ""; const d = new Date(t); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
  const mins = (a, b) => (a && b && b >= a ? Math.round((b - a) / 60000) : "");
  const inRange = (d, from, to) => !!d && d >= from && d <= to;

  // ④ 청소 완료 — perDate = { 날짜: [roomSvc 문서] } · roomOf(id) = { bld, no, type("out"|"stay"|"") }
  const CLEAN_COLS = [
    { k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "no", h: "호수" }, { k: "kind", h: "청소 종류" }, { k: "rtype", h: "객실구분" },
    { k: "co", h: "퇴실 완료" }, { k: "start", h: "청소 시작" }, { k: "cleaned", h: "청소 끝" }, { k: "done", h: "완료(입실 가능)" },
    { k: "asg", h: "담당" }, { k: "doneBy", h: "완료한 사람" },
    { k: "waitMin", h: "퇴실→시작(분)", num: true }, { k: "cleanMin", h: "청소(분)", num: true }, { k: "inspMin", h: "점검(분)", num: true },
    { k: "dirty", h: "더티룸" }, { k: "vip", h: "VIP" }];
  function cleanRows(perDate, roomOf) {
    const R = [];
    Object.keys(perDate).sort().forEach(date => (perDate[date] || []).forEach(s => {
      if (!s || !(s.done || s.cleaned)) return;
      const id = s.roomId || String(s.id || "").split("__")[1] || "", r = (roomOf && roomOf(id)) || {}, st = s.done || s.cleaned;
      const at = x => (s[x] && s[x].at) || null;
      R.push({ date, bld: r.bld || "", no: r.no || id, kind: st.kind || "", rtype: st.rtype || "",
        co: hm(at("co")), start: hm(at("start")), cleaned: hm(at("cleaned")), done: hm(at("done")),
        asg: (s.asg && s.asg.name) || "", doneBy: (s.done && s.done.by) || "",
        waitMin: mins(at("co"), at("start")), cleanMin: mins(at("start"), at("cleaned")), inspMin: mins(at("cleaned"), at("done")),
        dirty: (s.done && s.done.dirty === true) || (s.cleaned && s.cleaned.dirty === true) ? "더티룸" : "", vip: s.vip ? "VIP" : "" });
    }));
    return R.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.bld + a.no).localeCompare(b.bld + b.no, "ko", { numeric: true })));
  }

  // ⑤ 불출 — 요청한 날짜가 기간 안인 것. 품목은 칸마다 수량(OPS.Desk.ITEMS 순서), 할 일은 "예"
  function delivCols() {
    const D = OPS.Desk || { ITEMS: [], TASKS: [] };
    return [{ k: "date", h: "날짜" }, { k: "at", h: "요청 시각" }, { k: "bld", h: "동" }, { k: "no", h: "호수" }]
      .concat(D.ITEMS.map(i => ({ k: "i_" + i.id, h: i.ko, num: true })), D.TASKS.map(t => ({ k: "t_" + t.id, h: t.ko })))
      .concat([{ k: "method", h: "방법" }, { k: "urgent", h: "급함" }, { k: "state", h: "상태" }, { k: "by", h: "요청한 사람" },
        { k: "doneAt", h: "처리 시각" }, { k: "doneBy", h: "처리한 사람" }, { k: "doneMin", h: "처리(분)", num: true }]);
  }
  function delivRows(list, from, to) {
    const D = OPS.Desk || { ITEMS: [], TASKS: [], status: () => "", methodName: x => x };
    return (list || []).filter(d => d && inRange(d.date || ymd(d.at), from, to)).sort((a, b) => a.at - b.at).map(d => {
      const o = { date: d.date || ymd(d.at), at: hm(d.at), bld: d.building || "", no: d.no || "", method: D.methodName ? D.methodName(d.method) : d.method || "",
        urgent: d.urgent ? "급함" : "", state: D.status ? D.status(d) : "", by: d.by || "",
        doneAt: d.done ? hm(d.done.at) : "", doneBy: d.done ? d.done.by || "" : "", doneMin: d.done ? mins(d.at, d.done.at) : "" };
      D.ITEMS.forEach(i => { o["i_" + i.id] = (d.items || {})[i.id] || ""; });
      D.TASKS.forEach(t => { o["t_" + t.id] = (d.tasks || {})[t.id] ? "예" : ""; });
      return o;
    });
  }

  // ⑥ 업무 이력 — 등록한 날짜가 기간 안. 제목은 남김(결정 60 = 가), 상세는 뺌
  const TASK_COLS = [
    { k: "date", h: "등록일" }, { k: "at", h: "등록 시각" }, { k: "kind", h: "종류" }, { k: "title", h: "제목" },
    { k: "from", h: "요청 부서" }, { k: "to", h: "처리 부서" }, { k: "bld", h: "동" }, { k: "room", h: "객실" },
    { k: "prio", h: "우선" }, { k: "state", h: "상태" }, { k: "by", h: "등록한 사람" },
    { k: "doneDate", h: "완료일" }, { k: "doneAt", h: "완료 시각" }, { k: "doneMin", h: "처리(분)", num: true }];
  function taskRows(list, from, to, bName) {
    const dn = x => (OPS.deptName ? OPS.deptName(x) : x || "");
    return (list || []).filter(t => t && inRange(t.date || ymd(t.createdAt), from, to)).sort((a, b) => a.createdAt - b.createdAt).map(t => ({
      date: t.date || ymd(t.createdAt), at: hm(t.createdAt), kind: OPS.kindName ? OPS.kindName(t.kind) : t.kind, title: t.title || "",
      from: dn(t.fromDept), to: dn(t.toDept), bld: bName ? bName(t.building) : t.building || "", room: t.room || "",
      prio: t.priority || "", state: t.status || "", by: t.createdBy || "",
      doneDate: ymd(t.doneAt), doneAt: hm(t.doneAt), doneMin: mins(t.createdAt, t.doneAt) }));
  }

  // ⑦ 인수인계 — 보낸 날짜가 기간 안. 메모 · 이유 본문은 뺌(있는지만)
  const HV_COLS = [
    { k: "date", h: "날짜" }, { k: "at", h: "보낸 시각" }, { k: "dept", h: "부서" }, { k: "bld", h: "동" }, { k: "by", h: "보낸 사람" },
    { k: "left", h: "넘긴 일", num: true }, { k: "hasMemo", h: "메모 있음" }, { k: "recvBy", h: "받은 사람" }, { k: "recvAt", h: "받은 시각" }, { k: "late", h: "받기까지(분)", num: true }];
  function hvRows(list, from, to, recvOf, bName, nameOf) {
    const dn = x => (OPS.deptName ? OPS.deptName(x) : x || "");
    return (list || []).filter(h => h && inRange(h.date || ymd(h.at), from, to)).sort((a, b) => a.at - b.at).map(h => {
      const r = recvOf ? recvOf(h) : null;
      return { date: h.date || ymd(h.at), at: hm(h.at), dept: dn(h.dept), bld: bName ? bName(h.b) : h.b || "", by: nameOf ? nameOf(h.uid, h.by) : h.by || "",
        left: h.leftTotal || 0, hasMemo: h.memo || h.why ? "예" : "", recvBy: r ? (nameOf ? nameOf(r.uid, r.by) : r.by || "") : "", recvAt: r ? `${ymd(r.at)} ${hm(r.at)}` : "", late: r ? mins(h.at, r.at) : "" };
    });
  }

  // ⑧ 인스펙(2026-12-09 인스펙 PR ③, 설계 docs/객실점검-인스펙션-설계메모.md 3-7) — perDate = { 날짜: [roomSvc 문서] } · itemOf(항목 id) = 항목 글(지운 항목은 "")
  //   뺀 칸: 메모 · 특이 사항 글 · 분실물 물건 글(0028 조건 3 · 결정 85). 취소한 문제는 수만 센다. "문제 항목"은 기준표의 항목 글(직원이 적은 글이 아님)
  const INSP_COLS = [
    { k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "no", h: "호수" }, { k: "kind", h: "종류" }, { k: "at", h: "끝낸 시각" }, { k: "by", h: "한 사람" },
    { k: "n", h: "항목 수", num: true }, { k: "bad", h: "문제 수", num: true }, { k: "fm", h: "시설", num: true }, { k: "hk", h: "키핑", num: true }, { k: "lost", h: "분실물", num: true }, { k: "etc", h: "특이 사항", num: true },
    { k: "what", h: "문제 항목" }, { k: "canc", h: "취소한 문제", num: true }, { k: "sec", h: "걸린 시간(초)", num: true }, { k: "fast", h: "너무 빠름" }];
  const INSP_KIND = { out: "퇴실 청소", stay: "재실 청소", only: "인스펙만" };
  function inspRows(perDate, roomOf, itemOf) {
    const H = OPS.HkInsp, R = []; if (!H) return R;
    Object.keys(perDate).sort().forEach(date => (perDate[date] || []).forEach(s => {
      const i = H.ofStamp(s); if (!i) return;
      const id = s.roomId || String(s.id || "").split("__")[1] || "", r = (roomOf && roomOf(id)) || {}, c = H.count(i), t = H.took(i);
      const live = (i.bad || []).filter(b => b && !b.x);
      R.push({ date, bld: r.bld || "", no: r.no || id, kind: INSP_KIND[i.kind] || "", at: hm(i.at), by: i.by || "", n: i.n || 0, bad: c.bad, fm: c.fm, hk: c.hk, lost: c.lost, etc: c.note,
        what: live.map(b => (itemOf && itemOf(b.i)) || "(지운 항목)").join(" / "), canc: (i.bad || []).length - live.length, sec: t == null ? "" : Math.max(1, Math.round(t / 1000)), fast: H.fast(i) ? "예" : "" });
    }));
    return R.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.bld + a.no).localeCompare(b.bld + b.no, "ko", { numeric: true })));
  }

  OPS.CsvSets = { CLEAN_COLS, cleanRows, delivCols, delivRows, TASK_COLS, taskRows, HV_COLS, hvRows, INSP_COLS, inspRows };
})(typeof window !== "undefined" ? window : globalThis);
