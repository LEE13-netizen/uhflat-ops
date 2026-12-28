// 서버 쓰기 규칙(supabase/migrations/0018_ops_write_guard.sql · 0020_roomsvc_log_guard.sql · 0021_roomsvc_fo_only.sql)을 화면 시험(로컬 저장 모드)에서 그대로 흉내 낸다.
// run-all.sh가 local.html에서 js/store.js 바로 뒤에 넣는다. 화면이 정상 동작 중에 서버 규칙에 걸리는 저장을 하면
//   ① 서버처럼 저장을 거절하고(오류) ② 시험 서버 기록(srv.log)에 "__guard" 요청을 남긴다 → run-all이 모아서 실패로 센다.
// 로컬 모드에는 로그인이 없으므로 "지금 부서" = 화면 주소의 #부서(없으면 마지막으로 고른 부서). SYSTEM OWNER(MG) = 소유자(검사 안 함).
// 로컬 모드에는 부서장이 없으므로 부서장 예외는 흉내 내지 않는다(실제보다 엄격 = 놓치는 쪽이 아님).
// 야간 검수(na/) 서버 규칙 0030 흉내: na/na-store.js가 시험판(기기 저장)에서 서버 모음에 쓰기 전에 부른다. 화면 시험이 addInitScript로 넣는다
//   관리자 모음(teamConfig · staffAttrConfig) = 관리자용 판(OWNER)만 · 팀 설정은 ciMap만(팀 PIN 없음) · 라운지 고치기 = OWNER만 · 라운지 글 1~3,000자
window.__naGuard = function (op, c, id, data, staff) {
  let why = null;
  if ((c === "teamConfig" || c === "staffAttrConfig") && staff) why = "관리자 모음(" + c + ") 저장을 직원용 판이 함";
  else if (c === "teamConfig" && op !== "delete" && id !== "ciMap") why = "팀 설정 " + id + " 저장(0030: ciMap만, 팀 PIN 없음)";
  else if ((c === "lounge" || c === "loungeReplies") && op === "update" && staff) why = "라운지 고치기를 직원용 판이 함(OWNER만)";
  else if ((c === "lounge" || c === "loungeReplies") && op === "add") { const t = String((data && data.text) || ""); if (!t || t.length > 3000) why = "라운지 글 길이 " + t.length; }
  if (!why) return;
  const msg = "na/" + c + "/" + id + ": " + why;
  (window.__guardViol = window.__guardViol || []).push(msg);
  try { console.error("[서버 규칙 0030] " + msg); } catch (e) {}
  try { fetch("/__guard?" + encodeURIComponent(location.pathname + " " + msg), { cache: "no-store" }).catch(() => {}); } catch (e) {}
  const err = new Error("[서버 규칙 0030] " + why); err.code = "42501"; throw err;
};
(function () {
  const S = window.OPS && window.OPS.Store;
  if (!S) return;
  const FLOW = { "접수": ["배정", "진행 중", "보류", "취소"], "배정": ["진행 중", "접수", "보류", "취소"], "진행 중": ["완료 대기", "완료", "보류"], "완료 대기": ["완료", "진행 중"], "보류": ["진행 중", "접수", "취소"], "완료": ["진행 중"], "취소": [] };
  const FREE = ["status", "updatedAt", "startedAt", "doneAt", "ack"];
  const FO_ONLY = ["vip", "kindSet", "reply", "sent", "late", "ext", "prio", "pwGiven", "foAck", "foCoAck"];
  const ROLES = ["FO", "HK", "FM", "MG", "MN"];
  const role = () => {
    // 시험 준비 단계에서 다른 부서 이름으로 미리 넣을 때(page.evaluate) window.__guardRole = 그 부서. 실제 서버에서도 그 부서 직원이 넣는 것과 같다
    if (ROLES.includes(window.__guardRole)) return window.__guardRole;
    const h = (location.hash || "").slice(1).toUpperCase();
    if (ROLES.includes(h)) return h;
    let m = ""; try { m = (localStorage.getItem("opsFrameUi:role") || "").toUpperCase(); } catch (e) {}
    return ROLES.includes(m) ? m : "FO";
  };
  const canon = x => Array.isArray(x) ? x.map(canon) : (x && typeof x === "object") ? Object.keys(x).filter(k => x[k] !== undefined).sort().reduce((o, k) => (o[k] = canon(x[k]), o), {}) : x;
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  const strip = (d, keys) => { const o = Object.assign({}, d || {}); keys.forEach(k => delete o[k]); delete o.id; return o; };
  const nRooms = d => (d && d.rooms && typeof d.rooms === "object") ? Object.keys(d.rooms).length : 0;
  window.__guardViol = [];
  function check(c, id, old, neu) {
    const r = role();
    if (r === "MG" || r === "MN") return null;
    if (c === "linenCfg") {   // 0031 린넨 기준표: SYSTEM OWNER · 키핑 부서장(개인 계정)만. 로그인 없는 시험판은 키핑 부서만
      const A = window.OPS && window.OPS.Auth;
      if (!(A ? (A.owner || (A.head && A.dept === "HK" && A.kind === "personal")) : r === "HK")) return "린넨 기준표 저장을 " + r + " 부서(키핑 부서장 아님)가 함";
      return null;
    }
    if (c === "roomPlan") {   // 0112 객실 구조: 도면 자료(on · main) = SYSTEM OWNER, 호수 배치 = OWNER · 키핑 부서장(개인 계정). 로그인 없는 시험판은 관리자 · 키핑만
      const A = window.OPS && window.OPS.Auth, owner = A ? !!A.owner : false, room = /^(main|annex)-\d{3,4}$/.test(id);
      if (!(owner || (room && (A ? A.head && A.dept === "HK" && A.kind === "personal" : r === "HK")))) return "객실 구조 " + id + " 저장을 " + r + " 부서가 함";
      return null;
    }
    if (c === "tasks") {
      if (!old) {
        if ((neu.status || "") !== "접수") return "새 업무가 접수 상태가 아님(" + neu.status + ")";
        if (neu.fromDept !== r) return "요청 부서(" + neu.fromDept + ")가 지금 부서(" + r + ")와 다름";
      } else {
        if (!same(strip(neu, FREE), strip(old, FREE))) {
          const ks = Object.keys(Object.assign({}, old, neu)).filter(k => !FREE.includes(k) && k !== "id" && !same(old[k], neu[k]));
          return "업무 내용 칸 변경(" + ks.join(",") + ")";
        }
        const s0 = old.status, s1 = neu.status;
        if (s1 !== s0) {
          if (!(FLOW[s0] || []).includes(s1)) return "허용되지 않는 상태 이동 " + s0 + "→" + s1;
          const fd = old.fromDept, td = old.toDept;
          const ok = (s0 === "완료 대기" || s0 === "완료") ? r === fd : s1 === "취소" ? r === fd : (r === td || (r === "FO" && ["진행 중", "완료 대기", "완료"].includes(s1)));   // 0032 프론트: 다른 부서가 받은 업무도 시작(재개) · 완료
          if (!ok) return r + " 부서가 " + s0 + "→" + s1 + "(요청 " + fd + "·받음 " + td + ")";
        }
      }
    } else if (c === "property" || c === "roomDays" || c === "stayIndex") {
      if (r !== "FO") return c + " 저장을 " + r + " 부서가 함";
      if (c === "property" && id === "main") { const n1 = nRooms(neu), n0 = old ? nRooms(old) : 0; if (n1 === 0 || n1 < n0) return "객실 목록 " + n0 + "→" + n1; }
    } else if (c === "roomSvc") {
      // 0021: 청소 종류·재실 요청·VIP·레이트·연장·우선 준비·비번 제공·프론트 확인 칸은 프론트(관리자 포함)만
      const foBad = FO_ONLY.filter(k => old ? !same(old[k] == null ? null : old[k], neu[k] == null ? null : neu[k]) : neu[k] != null);
      if (r !== "FO" && foBad.length) return "프론트만 바꾸는 칸(" + foBad.join(",") + ")을 " + r + " 부서가 바꿈";
      if (!old) return null;
      // 0020: 청소 기록 이력은 앞에 덧붙이기만(한 번에 3줄까지, 오래된 줄은 20줄을 넘을 때만 빠짐), 상태를 바꾸면 이력 한 줄 이상
      const o = Array.isArray(old.log) ? old.log : [], n = neu.log == null ? [] : neu.log;
      if (!Array.isArray(n)) return "청소 기록 이력이 목록이 아님";
      let k = -1;
      for (let i = 0; i <= Math.min(n.length, 3); i++) if (n.length - i <= o.length && n.length >= Math.min(o.length + i, 20) && same(n.slice(i), o.slice(0, n.length - i))) { k = i; break; }
      if (k < 0) return "청소 기록 이력을 고치거나 지움";
      const META = ["log", "updatedAt", "date", "roomId", "propertyId"];
      if (k === 0 && !same(strip(neu, META), strip(old, META))) {
        const ks = Object.keys(Object.assign({}, old, neu)).filter(x => !META.includes(x) && x !== "id" && !same(old[x], neu[x]));
        return "청소 상태를 바꾸면서 이력 없음(" + ks.join(",") + ")";
      }
    } else if (c === "tpl" || c === "tplVar") {
      // 템플릿 규칙(DB 0027_tpl_front_only. docs/노션-대체-설계.md 2-8): 쓰기·고치기 = 프론트 부서장 + SYSTEM OWNER. 고친 이력(edits)은 줄이지 않음(10개를 넘을 때만 오래된 것이 빠짐)
      const A = window.OPS && window.OPS.Auth;
      if (!(A && (A.owner || (A.head && A.dept === "FO")))) return "템플릿 저장을 " + r + " 부서(프론트 부서장 아님)가 함";
      if (old) {
        const o = Array.isArray(old.edits) ? old.edits : [], n = Array.isArray(neu.edits) ? neu.edits : null;
        if (!n) return "템플릿 고친 이력이 목록이 아님";
        let ok = false;
        for (let k = 0; k <= 1 && !ok; k++) ok = n.length - k <= o.length && n.length >= Math.min(o.length + k, 10) && same(n.slice(k), o.slice(0, n.length - k));
        if (!ok) return "템플릿 고친 이력을 고치거나 지움";
      }
    } else if (c === "settings") {
      // 0093(결정 410): 운영 제외 객실(excl)만은 프론트 부서장 개인 계정도. 그 밖의 칸 · 다른 계정은 지금처럼 거절(흉내는 요약)
      const A = window.OPS && window.OPS.Auth, ks = Object.keys(Object.assign({}, old || {}, neu || {})).filter(k => !["updatedAt", "id"].includes(k) && !same((old || {})[k], (neu || {})[k]));
      if (A && A.head && A.dept === "FO" && A.kind === "personal" && ks.length && ks.every(k => k === "excl")) return neu.excl == null || (typeof neu.excl === "object" && !Array.isArray(neu.excl)) ? null : "운영 제외 객실 형식이 올바르지 않음";
      return "설정 저장을 " + r + " 부서(부서장 아님)가 함";
    }
    else if (c === "staff") return "직원 목록 저장을 " + r + " 부서가 함";
    return null;
  }
  function deny(c, id, why) {
    const msg = c + "/" + id + ": " + why;
    window.__guardViol.push(msg); try { console.error("[서버 규칙 0018·0020·0021] " + msg); } catch (e) {}
    try { fetch("/__guard?" + encodeURIComponent(location.pathname + " #" + role() + " " + msg), { cache: "no-store" }).catch(() => {}); } catch (e) {}
    const err = new Error("[서버 규칙 0018·0020·0021] " + why); err.code = "42501"; throw err;
  }
  const cur = async (c, id) => { try { const b = S.backend; if (!b || !b.get) return null; let v = await b.get(c, id); if (v) { v = Object.assign({}, v); delete v.id; } return v || null; } catch (e) { return null; } };
  const mergeData = (old, patch) => { const o = Object.assign({}, old || {}), p = JSON.parse(JSON.stringify(patch || {})); if (Array.isArray(p.log)) p.log = p.log.concat(o.log || []).slice(0, 20); return Object.assign(o, p); };
  const exp = (old, x) => Object.keys(x || {}).every(k => JSON.stringify((old || {})[k] == null ? null : old[k]) === JSON.stringify(x[k] == null ? null : x[k]));
  const orig = { add: S.add, set: S.set, update: S.update, addOnce: Object.getOwnPropertyDescriptor(S, "addOnce") };
  S.add = async function (c, d) { const why = check(c, "(새)", null, d); if (why) deny(c, "(새)", why); return orig.add.call(this, c, d); };
  S.set = async function (c, id, d) { const old = await cur(c, id), why = check(c, id, old, d); if (why) deny(c, id, why); return orig.set.call(this, c, id, d); };
  S.update = async function (c, id, p) { const old = await cur(c, id); if (old) { const why = check(c, id, old, Object.assign({}, old, p)); if (why) deny(c, id, why); } return orig.update.call(this, c, id, p); };
  const wrapGetter = (name, mk) => { const d = Object.getOwnPropertyDescriptor(S, name); if (!d) return; Object.defineProperty(S, name, { configurable: true, get() { const f = d.get ? d.get.call(this) : d.value; return typeof f === "function" ? mk(f.bind(this)) : f; } }); };
  wrapGetter("merge", f => async (c, id, p) => { const old = await cur(c, id), why = check(c, id, old, mergeData(old, p)); if (why) deny(c, id, why); return f(c, id, p); });
  wrapGetter("mergeIf", f => async (c, id, p, x) => { const old = await cur(c, id); if (exp(old, x)) { const why = check(c, id, old, mergeData(old, p)); if (why) deny(c, id, why); } return f(c, id, p, x); });
  // 지우기: 서버는 SYSTEM OWNER만(ops guard delete). 템플릿 모음만 흉내 낸다(다른 모음의 지우기는 기존대로 검사 안 함)
  const origRemove = S.remove;
  if (origRemove) S.remove = async function (c, id) { if ((c === "tpl" || c === "tplVar") && role() !== "MG" && role() !== "MN" && !(window.OPS && window.OPS.Auth && window.OPS.Auth.owner)) deny(c, id, "템플릿 지우기를 " + role() + " 부서(SYSTEM OWNER 아님)가 함"); return origRemove.call(this, c, id); };
  wrapGetter("addOnce", f => async (c, id, d) => { const old = await cur(c, id); if (!old) { const why = check(c, id, null, d); if (why) deny(c, id, why); } return f(c, id, d); });
})();
// 시험에서 배치도(board)로 가기: 2026-12-28부터 커맨드 센터가 있으면 메뉴에 「배치도」가 없다. 많은 시험의 이동 도구가 [data-tab="board"]를 찾아 누르고, 없으면 조용히 지나가 엉뚱한 화면을 볼 수 있다
//   → 시험판에만 보이지 않는 단추를 문서 맨 끝에 둔다(메뉴 #tabs · #rail · #view 안에는 넣지 않으므로 "메뉴에 없음"을 보는 시험은 그대로 맞다)
addEventListener("DOMContentLoaded", () => { const b = document.createElement("button"); b.hidden = true; b.id = "qaBoard"; b.dataset.tab = "board"; document.body.append(b); });
window.__qaBoard = () => (document.querySelector('#tabs [data-tab="board"]') || document.querySelector('#view [data-tab="board"]') || document.getElementById("qaBoard")).click();
