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
    { k: "dirty", h: "더티룸" }, { k: "vip", h: "VIP" }, { k: "src", h: "기록 출처" }];
  // sheet = 최종 청소표의 완료(579) [{ date, bld, no, kind, asg, id }] — OPS에 끝난 기록이 없는 방만 넣는다. 시각 · 완료한 사람은 청소표에 없어 빈칸
  function cleanRows(perDate, roomOf, sheet) {
    const R = [], has = new Set();
    Object.keys(perDate).sort().forEach(date => (perDate[date] || []).flatMap(s => OPS.Svc && OPS.Svc.wasDocs ? OPS.Svc.wasDocs(s) : [s]).forEach(s => {   // 613: 한 방 두 청소(앞 손님 재실 + 퇴실)는 두 줄
      if (!s || !(s.done || s.cleaned)) return;
      const id = s.roomId || String(s.id || "").split("__")[1] || "", r = (roomOf && roomOf(id)) || {}, st = s.done || s.cleaned;
      const at = x => (s[x] && s[x].at) || null; has.add(date + "|" + id);
      R.push({ src: "OPS", date, bld: r.bld || "", no: r.no || id, kind: st.kind || "", rtype: st.rtype || "",
        co: hm(at("co")), start: hm(at("start")), cleaned: hm(at("cleaned")), done: hm(at("done")),
        asg: (s.asg && s.asg.name) || "", doneBy: (s.done && s.done.by) || "",
        waitMin: mins(at("co"), at("start")), cleanMin: mins(at("start"), at("cleaned")), inspMin: mins(at("cleaned"), at("done")),
        dirty: (s.done && s.done.dirty === true) || (s.cleaned && s.cleaned.dirty === true) ? "더티룸" : "", vip: s.vip ? "VIP" : "" });
    }));
    (sheet || []).forEach(x => { if (!has.has(x.date + "|" + x.id)) R.push({ src: "청소표", date: x.date, bld: x.bld, no: x.no, kind: x.kind, rtype: "", co: "", start: "", cleaned: "", done: "", asg: x.asg || "", doneBy: "", waitMin: "", cleanMin: "", inspMin: "", dirty: "", vip: "" }); });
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
    { k: "left", h: "넘긴 일", num: true }, { k: "hasMemo", h: "메모 있음" }, { k: "recvBy", h: "받은 사람" }, { k: "recvAt", h: "받은 시각" }, { k: "late", h: "받기까지(분)", num: true }, { k: "open", h: "안 끝난 내용", num: true }, { k: "end", h: "끝난 내용", num: true }];   // 결정 628: 내용은 줄 수만
  function hvRows(list, from, to, recvOf, bName, nameOf, more) {
    const dn = x => (OPS.deptName ? OPS.deptName(x) : x || "");
    return (list || []).filter(h => h && inRange(h.date || ymd(h.at), from, to)).sort((a, b) => a.at - b.at).map(h => {
      const r = recvOf ? recvOf(h) : null, m = more ? more(h) : null;
      return { date: h.date || ymd(h.at), at: hm(h.at), dept: dn(h.dept), bld: bName ? bName(h.b) : h.b || "", by: nameOf ? nameOf(h.uid, h.by) : h.by || "",
        left: h.leftTotal || 0, hasMemo: h.memo || h.why ? "예" : "", open: m ? m.open : "", end: m ? m.end : "", recvBy: m && m.who ? m.who : r ? (nameOf ? nameOf(r.uid, r.by) : r.by || "") : "", recvAt: r ? `${ymd(r.at)} ${hm(r.at)}` : "", late: r ? mins(h.at, r.at) : "" };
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

  // ⑨ 린넨실 수(2026-12-19 점검 C2, docs/린넨기록-CSV-점검-20261219.md) — stock 문서(날짜__동) 하나 = 한 줄. 세탁 메모(dry)는 뺀다(0039가 가리는 칸)
  const STOCK_COLS = [{ k: "date", h: "날짜" }, { k: "bld", h: "동" }, { k: "big", h: "바스 타월(장)", num: true }, { k: "small", h: "페이스 타월(장)", num: true },
    { k: "at", h: "센 시각" }, { k: "by", h: "센 사람" }, { k: "times", h: "그날 고친 횟수", num: true }];
  function stockRows(list, from, to, bName) {
    return (list || []).filter(x => x && inRange(x.date, from, to)).map(x => ({ date: x.date, bld: bName ? bName(x.b) : x.b || "", big: x.big, small: x.small,
      at: hm(x.at), by: x.by || "", times: Math.max(0, (Array.isArray(x.hist) ? x.hist.length : 1) - 1) }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.bld).localeCompare(String(b.bld), "ko")));
  }

  // ⑩ 분실물(C3 · 결정 85 = 가: 물건 설명 item은 뺀다) — 발견일이 기간 안
  const LOST_COLS = [{ k: "date", h: "발견일" }, { k: "bld", h: "동" }, { k: "no", h: "호수" }, { k: "place", h: "보관 위치" }, { k: "state", h: "상태" },
    { k: "photo", h: "사진" }, { k: "at", h: "등록 시각" }, { k: "by", h: "등록한 사람" }, { k: "seenBy", h: "프론트 받은 사람" }, { k: "seenAt", h: "받은 시각" },
    { k: "endDate", h: "처리일" }, { k: "endBy", h: "처리한 사람" }];
  function lostRows(list, from, to) {
    return (list || []).filter(x => x && inRange(x.date, from, to)).sort((a, b) => a.at - b.at).map(x => {
      const e = x.status !== "보관" && Array.isArray(x.log) ? x.log.find(l => l && l.to === x.status) : null;
      return { date: x.date, bld: x.building || "", no: x.no || "", place: x.place || "", state: x.status || "", photo: x.photo ? "있음" : "",
        at: `${ymd(x.at)} ${hm(x.at)}`, by: x.by || "", seenBy: x.seen ? x.seen.by || "" : "", seenAt: x.seen ? `${ymd(x.seen.at)} ${hm(x.seen.at)}` : "",
        endDate: e ? ymd(e.at) : "", endBy: e ? e.by || "" : "" };
    });
  }

  // ⑪ 컴플레인 · 예약 오류 모음(C3, 야간 기록 nightIssues) — 기록 날짜가 기간 안. 내용 · 조치 · 비고 · 처리자 · 기입 오류자 글은 뺀다(가려도 글 본문)
  const NA_COLS = [{ k: "date", h: "날짜" }, { k: "time", h: "시각" }, { k: "room", h: "객실" }, { k: "kind", h: "구분" }, { k: "cat", h: "분류" }, { k: "type", h: "유형" },
    { k: "sev", h: "심각도" }, { k: "ch", h: "플랫폼" }, { k: "dir", h: "증감" }, { k: "amt", h: "금액(원)", num: true }, { k: "state", h: "상태" },
    { k: "fu", h: "후속 조치" }, { k: "fuDone", h: "후속 완료일" }, { k: "due", h: "처리 예정일" }, { k: "writer", h: "적은 사람" }, { k: "how", h: "받은 방식" }];
  function naRows(list, from, to, direct) {
    const dir = x => (x.dir === "+" ? "증가" : x.dir === "-" ? "감소" : "");
    return (list || []).filter(x => x && inRange(x.date, from, to)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.cAt || 0) - (b.cAt || 0)).map(x => ({
      date: x.date, time: x.time || "", room: x.room || "", kind: x.src === "cp" ? "컴플레인 · 시설" : "예약 오류", cat: x.cat || "", type: x.src === "cp" ? x.typeRaw || "" : x.type || "",
      sev: x.sev || "", ch: x.ch || "", dir: dir(x), amt: x.src === "re" ? x.amt || 0 : "", state: x.stRaw || "", fu: x.fu || "", fuDone: x.fuDone || "", due: x.due || "",
      writer: x.by || (x.firstFile && x.firstFile.by) || "", how: direct && direct(x) ? "OPS에서 적음" : "파일로 올림" }));
  }

  OPS.CsvSets = { CLEAN_COLS, cleanRows, delivCols, delivRows, TASK_COLS, taskRows, HV_COLS, hvRows, INSP_COLS, inspRows, STOCK_COLS, stockRows, LOST_COLS, lostRows, NA_COLS, naRows };
})(typeof window !== "undefined" ? window : globalThis);
