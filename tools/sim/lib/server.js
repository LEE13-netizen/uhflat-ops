/* 가짜 서버 + 기기(직원 휴대폰)별 화면 사본. 시간은 시뮬레이터의 가상 시계(sched)로만 흐른다.
   - 저장 방식은 실제 서버 함수와 같은 규칙으로 흉내 낸다:
       set = 통째 저장, update = ops_patch(위쪽 칸 합치기, 문서 없으면 무시),
       merge = ops_merge(0008, 없으면 만들기, 이력 앞에 붙이고 20줄), mergeIf = ops_merge_if(0012, 저장 순간 서버 값과 비교),
       addOnce = 정해진 id로 한 번만, remove = 지우기.
   - 쓰기 규칙(0018 · 0020 · 0021 + 0009 지우기)은 actor(부서·부서장·OWNER)로 검사한다. tools/qa/guard-shim.js와 같은 규칙이며,
     guard-shim과 달리 부서장 예외(업무 상태 이동)도 흉내 낸다. 읽기 규칙(RLS)은 흉내 내지 않는다 → 시험 DB 시험(staging/probe.js)이 맡는다.
   - 저장은 기기 → 서버 지연(휴대폰·와이파이)을 두고, 서버에 반영된 순간 다른 기기에 실시간 전달(또 지연)한다.
     끊긴 기기는 저장이 "Failed to fetch"로 실패하고 실시간 전달을 놓친다. 다시 연결되면 전체를 다시 불러온다(store-supabase의 SUBSCRIBED → load). */
const FLOW = { "접수": ["배정", "진행 중", "보류", "취소"], "배정": ["진행 중", "접수", "보류", "취소"], "진행 중": ["완료 대기", "완료", "보류"], "완료 대기": ["완료", "진행 중"], "보류": ["진행 중", "접수", "취소"], "완료": ["진행 중"], "취소": [] };
const FREE = ["status", "updatedAt", "startedAt", "doneAt", "ack"];
const FO_ONLY = ["vip", "kindSet", "reply", "sent", "late", "ext", "prio", "pwGiven", "foAck", "foCoAck"];
const META = ["log", "updatedAt", "date", "roomId", "propertyId"];
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const canon = x => Array.isArray(x) ? x.map(canon) : (x && typeof x === "object") ? Object.keys(x).filter(k => x[k] !== undefined).sort().reduce((o, k) => (o[k] = canon(x[k]), o), {}) : x;
const same = (a, b) => JSON.stringify(canon(a == null ? null : a)) === JSON.stringify(canon(b == null ? null : b));
const strip = (d, keys) => { const o = Object.assign({}, d || {}); keys.forEach(k => delete o[k]); delete o.id; return o; };
const nRooms = d => (d && d.rooms && typeof d.rooms === "object") ? Object.keys(d.rooms).length : 0;

// 서버 쓰기 규칙. a = { dept: FO|HK|FM|MG, owner, head }. 거절 사유(문자열) 또는 null
function guard(a, c, id, old, neu, op) {
  if (a.owner) return null;
  const r = a.dept;
  if (op === "delete") return "지우기는 SYSTEM OWNER만(0009)";
  if (c === "tasks") {
    if (!old) {
      if ((neu.status || "") !== "접수") return "새 업무가 접수 상태가 아님";
      if (neu.fromDept !== r) return "요청 부서(" + neu.fromDept + ")가 내 부서(" + r + ")와 다름";
      return null;
    }
    if (!same(strip(neu, FREE), strip(old, FREE))) return "업무 내용 칸 변경";
    const s0 = old.status, s1 = neu.status;
    if (s1 !== s0) {
      if (!(FLOW[s0] || []).includes(s1)) return "허용되지 않는 상태 이동 " + s0 + "→" + s1;
      const fd = old.fromDept, td = old.toDept;
      const ok = (a.head && (r === td || r === fd)) || ((s0 === "완료 대기" || s0 === "완료") ? r === fd : s1 === "취소" ? r === fd : r === td);
      if (!ok) return r + " 부서가 " + s0 + "→" + s1;
    }
    return null;
  }
  if (c === "property" || c === "roomDays" || c === "stayIndex") {
    if (r !== "FO") return c + " 저장을 " + r + " 부서가 함";
    if (c === "property" && id === "main") { const n1 = nRooms(neu), n0 = old ? nRooms(old) : 0; if (n1 === 0 || n1 < n0) return "객실 목록 " + n0 + "→" + n1 + "(줄이기는 OWNER만)"; }
    return null;
  }
  if (c === "roomSvc") {
    const foBad = FO_ONLY.filter(k => old ? !same(old[k], neu[k]) : neu[k] != null);
    if (r !== "FO" && foBad.length) return "프론트만 바꾸는 칸(" + foBad.join(",") + ")을 " + r + " 부서가 바꿈";
    if (!old) return null;
    const o = Array.isArray(old.log) ? old.log : [], n = neu.log == null ? [] : neu.log;
    if (!Array.isArray(n)) return "이력이 목록이 아님";
    let k = -1;
    for (let i = 0; i <= Math.min(n.length, 3); i++) if (n.length - i <= o.length && n.length >= Math.min(o.length + i, 20) && same(n.slice(i), o.slice(0, n.length - i))) { k = i; break; }
    if (k < 0) return "이력을 고치거나 지움";
    if (k === 0 && !same(strip(neu, META), strip(old, META))) return "청소 상태를 바꾸면서 이력 없음";
    return null;
  }
  if (c === "settings") return a.head ? null : "설정 저장을 부서장이 아닌 " + r + "가 함";
  if (c === "staff") return "직원 목록 저장을 " + r + " 부서가 함";
  return null;
}

const { AsyncLocalStorage } = require("async_hooks");
function makeWorld(sched, rng, opt) {
  const als = new AsyncLocalStorage();   // 엔진 안에서 await가 이어져도 "누른 기기"를 잃지 않는다
  opt = opt || {};
  const server = {};                    // col -> Map(id -> data)
  const col = c => server[c] || (server[c] = new Map());
  const clients = [];
  const M = { writes: 0, rejected: [], failedOffline: 0, conflicts: 0, byCol: {}, realtime: 0 };
  const lat = c => rng.logn(180 * c.net, 1200 * c.net);

  function mkClient(id, profile) {
    const c = Object.assign({ id, cache: {}, net: 1, offUntil: 0, events: 0 }, profile);
    clients.push(c); return c;
  }
  const cget = (c, cl) => (c.cache[cl] || (c.cache[cl] = new Map()));
  const online = c => sched.now() >= c.offUntil;
  function deliver(cl, id, data, removed) {
    clients.forEach(c => sched.at(sched.now() + lat(c), () => {
      if (!online(c)) return;
      if (removed) cget(c, cl).delete(id); else cget(c, cl).set(id, clone(Object.assign({ id }, data)));
      c.events++; M.realtime++;
    }));
  }
  function reload(c) { Object.keys(server).forEach(cl => { const m = new Map(); col(cl).forEach((v, k) => m.set(k, clone(Object.assign({ id: k }, v)))); c.cache[cl] = m; }); }
  const mergeData = (old, patch) => { const o = Object.assign({}, old || {}), p = clone(patch || {}); if (Array.isArray(p.log)) p.log = p.log.concat(o.log || []).slice(0, 20); return Object.assign(o, p); };
  const expOk = (old, x) => Object.keys(x || {}).every(k => same((old || {})[k], x[k]));

  // 기기 → 서버 한 번 보내기. 끊겼으면 실패, 서버 규칙에 걸리면 거절(42501). 결과는 서버에 반영된 시각에 돌아온다
  function send(op, cl, id, payload, expect) {
    const c = als.getStore(); if (!c) throw new Error("누르는 기기 없음");
    return new Promise((resolve, reject) => {
      if (!online(c)) { M.failedOffline++; const e = new Error("Failed to fetch"); e.offline = true; return sched.at(sched.now() + 50, () => reject(e)); }
      const t = sched.now() + lat(c);
      sched.at(t, () => {
        if (!online(c) && rng.chance(0.5)) { M.failedOffline++; const e = new Error("Failed to fetch"); e.offline = true; return reject(e); }   // 보내는 도중 끊김
        const m = col(cl), old = m.get(id) || null;
        let next = null, ret;
        if (op === "set") next = Object.assign({}, payload);
        else if (op === "update") { if (!old) return resolve(undefined); next = Object.assign({}, old, payload); }
        else if (op === "merge") next = mergeData(old, payload);
        else if (op === "mergeIf") { if (!expOk(old, expect)) { M.conflicts++; return resolve(false); } next = mergeData(old, payload); ret = true; }
        else if (op === "addOnce") { if (old) return resolve(false); next = Object.assign({}, payload); ret = true; }
        else if (op === "remove") next = null;
        delete (next || {}).id;
        const why = guard(c.actor, cl, id, old, next, op === "remove" ? "delete" : "write");
        if (why) { M.rejected.push({ t: sched.now(), who: c.id, dept: c.actor.dept, cl, id, why }); const e = new Error("[서버 규칙] " + why); e.code = "42501"; return reject(e); }
        if (op === "remove") { m.delete(id); deliver(cl, id, null, true); }
        else { m.set(id, clone(next)); deliver(cl, id, next); cget(c, cl).set(id, clone(Object.assign({ id }, next))); }
        M.writes++; M.byCol[cl] = (M.byCol[cl] || 0) + 1;
        if (opt.onWrite) opt.onWrite({ t: sched.now(), who: c.id, op, cl, id, old, next });
        resolve(ret);
      });
    });
  }
  let idn = 0;
  const Store = {
    async add(cl, data) { const id = "s" + (++idn).toString(36).padStart(5, "0"); await send("set", cl, id, data); return id; },
    async set(cl, id, data) { return send("set", cl, id, data); },
    async update(cl, id, patch) { return send("update", cl, id, patch); },
    get merge() { return (cl, id, patch) => send("merge", cl, id, patch); },
    get mergeIf() { return (cl, id, patch, expect) => send("mergeIf", cl, id, patch, expect); },
    get addOnce() { return (cl, id, data) => send("addOnce", cl, id, data); },
    async remove(cl, id) { return send("remove", cl, id); },
    async get(cl, id) { const v = cget(als.getStore(), cl).get(id); return v ? clone(v) : null; },
    async list(cl) { return Array.from(cget(als.getStore(), cl).values()).map(clone); }
  };
  // fn을 기기 c가 누른 것으로 실행. 결과 {ok, value, err}
  function act(c, fn) {
    return als.run(c, async () => { try { const v = await fn(); return { ok: true, value: v }; } catch (e) { return { ok: false, err: e }; } });
  }
  return { server, col, clients, mkClient, cget, reload, Store, act, M, online, clone, guard };
}
module.exports = { makeWorld, guard, FO_ONLY, FLOW, same };
