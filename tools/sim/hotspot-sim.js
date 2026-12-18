/* 한 카드 동시 사용 시뮬레이션 — "같은 객실·같은 업무를 N명이 거의 동시에 누르면 무엇이 남는가"
   실제 엔진(js/model.js · core.js · svc.js · desk.js)을 그대로 불러, 기기마다 자기 화면 캐시 + 서버 반영 지연(휴대폰·와이파이)을 흉내 낸다.
   서버 규칙은 운영 DB와 같다: add = insert(새 id), set = 통째 저장(upsert), update = ops_patch(위쪽 키 병합),
   merge = ops_merge(바꾼 칸만, log는 앞에 덧붙이고 20개만), addOnce = 정해진 id로 insert(이미 있으면 실패 = 1건만),
   mergeIf = ops_merge_if(지금 값이 기대와 같을 때만 합침 — 0012).
   실행: node tools/sim/hotspot-sim.js [인원=50] [몰림 시간 ms=2000] [시드=7]
         NOFIX=1 이면 addOnce·mergeIf가 없는 예전 서버(=2026-11-28 운영)로 돌린다.
   결과: JSON. 화면(DOM)은 돌리지 않는다. */
process.env.TZ = "Asia/Seoul";
const vm = require("vm"), fs = require("fs"), path = require("path");
const { AsyncLocalStorage } = require("async_hooks"), ALS = new AsyncLocalStorage();   // 누가 누른 동작인지(엔진 안의 await를 넘어 이어짐)
const N = +(process.argv[2] || 50), BURST = +(process.argv[3] || 2000), SEED = +(process.argv[4] || 7);
const NOFIX = !!process.env.NOFIX;
const ROOT = path.join(__dirname, "..", "..");

let rs = SEED >>> 0;
const rnd = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const norm = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const logn = (med, p95) => med * Math.exp(Math.log(p95 / med) / 1.645 * norm());

let NOW = Date.parse("2026-12-02T10:00:00+09:00");
class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
const ctx = { console, Date: FakeDate, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Promise, Error, RegExp, parseInt, isNaN };
ctx.globalThis = ctx; ctx.window = ctx;
vm.createContext(ctx);
["js/model.js", "js/core.js", "js/svc.js", "js/desk.js"].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }));
const OPS = ctx.OPS;
const DATE = "2026-12-02";

// ---------- 서버 · 기기 ----------
let server, queue, clients, M, idn;
const CURc = () => ALS.getStore();
const clone = v => JSON.parse(JSON.stringify(v));
function reset() {
  server = {}; queue = []; clients = []; idn = 0;
  M = { writes: 0, rejected: 0, realtime: 0, byKind: {} };
}
const col = c => server[c] || (server[c] = new Map());
let seq = 0; const push = (t, fn) => queue.push({ t, fn, k: ++seq });   // 같은 시각이면 먼저 넣은 것부터
async function runQueue() {
  for (;;) {
    await new Promise(r => setImmediate(r));   // 엔진 안의 이어지는 await가 다 돌고 나서 다음 사건으로
    if (!queue.length) { await new Promise(r => setImmediate(r)); if (!queue.length) break; }
    queue.sort((a, b) => a.t - b.t || a.k - b.k);
    const e = queue.shift(); NOW = Math.max(NOW, e.t); await e.fn();
  }
}
function mkClient(i, dept) {
  const c = { id: dept + i, dept, cache: {}, lastRx: 0, net: dept === "HK" && i % 5 === 0 ? 4 : dept === "HK" ? 1.6 : 1 };
  c.actor = { name: c.id, uid: c.id, role: dept }; clients.push(c); return c;
}
const cget = (c, cl) => c.cache[cl] || (c.cache[cl] = new Map());
function deliver(cl, id, data) {   // 실시간: 구독한 모든 기기에 한 건씩(= 실시간 메시지 수). 기기마다 연결 하나라 순서는 지킨다
  clients.forEach(c => { M.realtime++; c.lastRx = Math.max(c.lastRx, NOW + logn(300 * c.net, 2500 * c.net)); push(c.lastRx, () => { if (data === null) cget(c, cl).delete(id); else cget(c, cl).set(id, clone(data)); }); });
}
function apply(cl, id, data, mode, expect) {
  const m = col(cl), old = m.get(id);
  let next;
  if (mode === "insert") { if (old) { M.rejected++; return false; } next = data; }
  else if (mode === "update") { if (!old) return false; if (expect && Object.keys(expect).some(k => JSON.stringify(old[k]) !== JSON.stringify(expect[k]))) { M.rejected++; return false; } next = Object.assign({}, old, data); }
  else if (mode === "mergeIf") { const base = old || {}, nz = v => JSON.stringify(v == null ? null : v); if (Object.keys(expect || {}).some(k => nz(base[k]) !== nz(expect[k]))) { M.rejected++; return false; } const p = Object.assign({}, data); if (Array.isArray(p.log)) p.log = p.log.concat((old && old.log) || []).slice(0, 20); next = Object.assign({}, old || { id }, p); }
  else if (mode === "merge") { const p = Object.assign({}, data); if (Array.isArray(p.log)) p.log = p.log.concat((old && old.log) || []).slice(0, 20); next = Object.assign({}, old || { id }, p); }
  else next = data;
  m.set(id, clone(next)); M.writes++; M.byKind[cl] = (M.byKind[cl] || 0) + 1;
  deliver(cl, id, next); return true;
}
// 엔진의 await는 서버 응답(왕복)을 기다린다: 보내기 지연 후 서버 반영, 결과가 돌아올 때 끝난다
const rtt = c => logn(150 * c.net, 1000 * c.net);
function send(c, fn) { return new Promise(res => { const d = rtt(c); push(NOW + d, () => { const r = fn(); push(NOW + d * 0.6, () => res(r)); }); }); }
// 이 기기 사본에 이력 덧붙이기 = 실제 저장 창구(web/store-supabase.js addLog)와 같게: 실시간 알림이 응답보다 먼저 와서 이미 사본에 있는 줄은 다시 붙이지 않는다
const addLog = (add, old) => { const have = new Set((old || []).slice(0, add.length + 5).map(x => JSON.stringify(x))); return add.filter(x => !have.has(JSON.stringify(x))).concat(old || []).slice(0, 20); };
ctx.OPS.Store = {
  async add(cl, data) { const c = CURc(), id = "s" + (++idn); cget(c, cl).set(id, Object.assign({ id }, data)); await send(c, () => apply(cl, id, Object.assign({ id }, data), "set")); return id; },
  async set(cl, id, data) { const c = CURc(); cget(c, cl).set(id, Object.assign({ id }, data)); await send(c, () => apply(cl, id, Object.assign({ id }, data), "set")); },
  async update(cl, id, patch) { const c = CURc(); const cur = cget(c, cl).get(id); if (cur) cget(c, cl).set(id, Object.assign({}, cur, patch)); await send(c, () => apply(cl, id, patch, "update")); },
  get merge() { return async (cl, id, patch) => { const c = CURc(); const cur = cget(c, cl).get(id) || { id }; const p = Object.assign({}, patch); if (Array.isArray(p.log)) p.log = addLog(p.log, cur.log); cget(c, cl).set(id, Object.assign({}, cur, p)); await send(c, () => apply(cl, id, patch, "merge")); }; },
  get addOnce() { return NOFIX ? undefined : async (cl, id, data) => { const c = CURc(); const ok = await send(c, () => apply(cl, id, Object.assign({ id }, data), "insert")); if (ok) cget(c, cl).set(id, Object.assign({ id }, data)); return ok; }; },
  get mergeIf() { return NOFIX ? undefined : async (cl, id, patch, expect) => { const c = CURc(); const ok = await send(c, () => apply(cl, id, patch, "mergeIf", expect)); if (ok) { const cur = cget(c, cl).get(id) || { id }; const p = Object.assign({}, patch); if (Array.isArray(p.log)) p.log = addLog(p.log, cur.log); cget(c, cl).set(id, Object.assign({}, cur, p)); } return ok; }; }
};
// 모든 기기가 서버 상태를 다 받은 상태에서 시작(= 화면이 최신)
function syncAll() { clients.forEach(c => Object.keys(server).forEach(cl => { const m = cget(c, cl); server[cl].forEach((v, k) => m.set(k, clone(v))); })); }
async function burst(list) {   // list: [{c, fn}] — 각자 BURST ms 안 아무 때나 누름. 누르는 순간 자기 화면(캐시) 값을 본다
  const errs = [];
  list.forEach(({ c, fn }) => push(NOW + rnd() * BURST, () => { ALS.run(c, async () => { try { await fn(c); } catch (e) { errs.push(e.message); } }); }));
  await runQueue();
  return errs;
}
const svcOf = (c, rid) => { const v = cget(c, "roomSvc").get(OPS.Svc.sid(DATE, rid)); if (!v) return null; const o = Object.assign({}, v); delete o.id; return o; };
const truth = rid => col("roomSvc").get(OPS.Svc.sid(DATE, rid)) || {};
const converged = cl => clients.every(c => { if (process.env.DBG) { const a = cget(c, cl); for (const [k, v] of col(cl)) if (JSON.stringify(a.get(k)) !== JSON.stringify(v)) { console.error('DIFF', c.id, cl, k, JSON.stringify(a.get(k)).slice(0, 300), '\nSRV', JSON.stringify(v).slice(0, 300)); break; } } const a = cget(c, cl); if (a.size !== col(cl).size) return false; for (const [k, v] of col(cl)) if (JSON.stringify(a.get(k)) !== JSON.stringify(v)) return false; return true; });
const ROOM = { b: "main", no: "305", building: "본관" }, RID = "main-305";
const errSummary = errs => { const o = {}; errs.forEach(e => { const k = e.slice(0, 60); o[k] = (o[k] || 0) + 1; }); return o; };

const R = { n: N, burstMs: BURST, seed: SEED, server: NOFIX ? "예전(addOnce·mergeIf 없음)" : "보완(0012)", cases: {} };
(async () => {
  // 1) 퇴실 완료를 N명이 동시에(비밀번호 제공 객실 → 비번 변경 업무)
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "FO");
  col("roomSvc").set(OPS.Svc.sid(DATE, RID), { pwGiven: true, date: DATE, roomId: RID }); syncAll();
  let errs = await burst(clients.map(c => ({ c, fn: c => OPS.Svc.checkout(DATE, RID, svcOf(c, RID), c.actor, ROOM) })));
  const pw = [...col("tasks").values()].filter(t => t.kind === "pwchange");
  R.cases["1 퇴실 완료 동시"] = { 누른사람: N, 비번변경업무: pw.length, 서버쓰기: M.writes, 실시간메시지: M.realtime, 거절: M.rejected, 기록log: (truth(RID).log || []).length, 최종퇴실완료자: (truth(RID).co || {}).by, 모든화면일치: converged("roomSvc") && converged("tasks"), 오류: errSummary(errs) };

  // 2) 같은 퇴실 객실 "청소 시작"을 N명(키핑)이 동시에
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "HK");
  col("roomSvc").set(OPS.Svc.sid(DATE, RID), { co: { at: NOW - 60000, by: "FO1", role: "FO" }, date: DATE, roomId: RID }); syncAll();
  errs = await burst(clients.map(c => ({ c, fn: c => OPS.Svc.start(DATE, RID, svcOf(c, RID), c.actor) })));
  const logN = (truth(RID).log || []).length;
  R.cases["2 청소 시작 동시(키핑)"] = { 누른사람: N, 서버쓰기: M.writes, 실시간메시지: M.realtime, 남은log: logN, 사라진log: N - logN, 최종시작자: (truth(RID).start || {}).by, 모든화면일치: converged("roomSvc"), 오류: errSummary(errs) };

  // 3) 서로 반대 동작: 절반은 "청소 완료(입실 가능)", 절반은 프론트 "퇴실 완료 취소"
  reset(); const hk3 = [], fo3 = []; for (let i = 1; i <= N / 2; i++) { hk3.push(mkClient(i, "HK")); fo3.push(mkClient(i, "FO")); }
  col("roomSvc").set(OPS.Svc.sid(DATE, RID), { co: { at: NOW - 3600000, by: "FO0", role: "FO" }, start: { at: NOW - 1800000, by: "HK0", role: "HK" }, cleaned: { at: NOW - 600000, by: "HK0", role: "HK" }, date: DATE, roomId: RID }); syncAll();
  // 화면 규칙대로: 키핑은 자기 화면에 퇴실 완료가 있어야 "입실 가능" 버튼이 보이고, 프론트는 아직 입실 가능이 아니어야 "퇴실 취소"가 보인다
  let skip3 = 0;
  errs = await burst(hk3.map(c => ({ c, fn: c => { const v = svcOf(c, RID) || {}; if (!v.co || v.done) { skip3++; return; } return OPS.Svc.done(DATE, RID, v, c.actor, 1, 1); } })).concat(fo3.map(c => ({ c, fn: c => { const v = svcOf(c, RID) || {}; if (!v.co || v.done) { skip3++; return; } return OPS.Svc.undoCheckout(DATE, RID, v, c.actor); } }))));
  const t3 = truth(RID);
  R.cases["3 반대 동작 동시(입실 가능 vs 퇴실 취소)"] = { 누른사람: N - skip3, 버튼이미사라짐: skip3, 거절: M.rejected, 오류: errSummary(errs), 최종: { 퇴실완료: !!t3.co, 입실가능: !!t3.done }, 모순상태: !t3.co && !!t3.done, 화면표시: OPS.Svc.status({ type: "out", s: t3 }), 모든화면일치: converged("roomSvc") };

  // 4) 재실 요청: 절반 "11~13 정비", 절반 "청소 X"
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "FO"); syncAll();
  errs = await burst(clients.map((c, i) => ({ c, fn: c => i % 2 ? OPS.Svc.request(DATE, RID, svcOf(c, RID), c.actor, { from: "11:00", to: "13:00", kinds: ["정비"], memo: "" }) : OPS.Svc.replyRefuse(DATE, RID, svcOf(c, RID), c.actor, "") })));
  const t4 = truth(RID).reply || {};
  R.cases["4 재실 요청 엇갈림(요청 vs 청소 X)"] = { 누른사람: N, 최종: t4.type === "time" ? "요청 " + t4.window : "청소 X", 마지막저장자: t4.by, 나머지는: "이력(log)에만 남음, 화면은 마지막 값", 모든화면일치: converged("roomSvc") };

  // 5) 추가 내용(메모)을 N명이 각자 다르게
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "FO"); syncAll();
  errs = await burst(clients.map(c => ({ c, fn: c => OPS.Svc.setMemo(DATE, RID, svcOf(c, RID), c.actor, "메모 " + c.id) })));
  R.cases["5 메모 동시 작성"] = { 작성: N, 남은메모: 1, 덮인메모: N - 1, 남은것: (truth(RID).memo || {}).text, 비고: "같은 칸은 마지막 저장이 이김(경고 없음)" };

  // 6) 같은 업무(시설): 1/3 "시작", 1/3 "완료 보고", 1/3 "보류" — 각자 화면은 "진행 중"
  reset(); const fm = []; for (let i = 1; i <= N; i++) fm.push(mkClient(i, "FM"));
  col("tasks").set("t1", { id: "t1", kind: "repair", title: "305 에어컨", status: "진행 중", fromDept: "HK", toDept: "FM", priority: "일반", ack: {}, createdAt: NOW - 3600000 }); syncAll();
  const moves = ["완료 대기", "보류", "완료 대기"];
  errs = await burst(fm.map((c, i) => ({ c, fn: c => OPS.Core.move(Object.assign({}, cget(c, "tasks").get("t1")), moves[i % 3], c.actor, "") })));
  const ev = [...col("taskEvents").values()].filter(e => e.taskId === "t1");
  const fin = col("tasks").get("t1");
  // 이력대로 따라가면 맞지 않는 이동(이미 바뀐 상태에서 출발한 이동)
  let cur6 = "진행 중", bad = 0; ev.slice().sort((a, b) => a.at - b.at).forEach(e => { if (e.from !== cur6) bad++; cur6 = e.to; });
  R.cases["6 업무 상태 동시 변경(시설)"] = { 누른사람: N, 반영된변경: ev.length, 거절된변경: M.rejected, 이력과맞지않는변경: bad, 최종상태: fin.status, 모든화면일치: converged("tasks"), 오류: errSummary(errs) };

  // 7) 같은 객실 불출(수건)을 N명이 각자 등록 — 화면의 "같은 객실 열린 요청" 확인창을 못 본 경우(동시)
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "FO"); syncAll();
  errs = await burst(clients.map(c => ({ c, fn: c => OPS.Desk.request({ roomId: RID, b: "main", building: "본관", no: "305", items: { big: 2 }, method: "hang" }, c.actor) })));
  R.cases["7 같은 객실 불출 동시 등록"] = { 등록: N, 생긴불출: col("deliveries").size, 비고: "화면은 등록 전 같은 객실 열린 요청을 확인창으로 묻지만, 몇 초 안의 동시 등록은 서로 못 봄" };

  // 8) 수건 재고를 N명이 각자 입력
  reset(); for (let i = 1; i <= N; i++) mkClient(i, "HK"); syncAll();
  errs = await burst(clients.map((c, i) => ({ c, fn: c => OPS.Desk.setStock(DATE, "main", { big: 100 + i, small: 200 + i }, c.actor, (() => { const v = cget(c, "stock").get(DATE + "__main"); if (!v) return null; const o = Object.assign({}, v); delete o.id; return o; })()) })));
  const s8 = col("stock").get(DATE + "__main");
  R.cases["8 수건 재고 동시 입력"] = { 입력: N, 최종값: s8.big + "/" + s8.small, 기록hist: (s8.hist || []).length, 비고: "마지막 입력이 이김. 재고는 '지금 센 값'이라 마지막 값이 맞는 것이 정상" };

  console.log(JSON.stringify(R, null, 1));
})();
