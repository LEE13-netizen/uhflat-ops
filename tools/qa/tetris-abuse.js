/* 예약 테트리스 — 망가진 자료 · 응답 시간 분포 · 180일 굴리기 · 시험이 버그를 잡는지(2026-12-29 대표 "비정상적인 환경에서도 신뢰할 수 있는 시스템")
   node tools/qa/tetris-abuse.js junk <횟수> <씨앗>   겹친 예약 · 뒤집힌 날짜 · 0박 · 빈값 · 없는 방 · 표기 칸을 섞음 → 멈추지 않고, 낸 답이 규칙을 지키는지
   node tools/qa/tetris-abuse.js time <횟수> <씨앗>   238실 판에서 걸린 시간 P50 · P95 · P99 · 최대
   손님 값 없음. 틀리면 씨앗을 찍고 종료 코드 1 */
const W = require("./tetris-sweep.js"), T = global.OPS.Tetris, { rng, D } = W, C = {}, bad = {};
const add = k => { C[k] = (C[k] || 0) + 1; }, no = (k, sd, x) => { bad[k] = (bad[k] || 0) + 1; if (bad[k] <= 3) console.error("✗ " + k + " 씨앗 " + sd + " " + (x || "")); };
const N = s => T.day(s);
// 답 하나를 원본 줄로 다시 확인(계산 코드를 쓰지 않음): 옮긴 예약이 새 방의 남은 예약 · 표기와 겹치지 않음
function clash(S, P) {
  const st = {}; Object.keys(S.rooms).forEach(r => { st[r] = (S.stays[r] || []).filter(Boolean).map(x => [x[0], x[1], x[2]]); });
  for (const m of P.moves) { const i = st[m.from].findIndex(x => !x[2] && x[1] === m.e && (m.lead ? x[0] <= m.s : x[0] === m.s)); if (i < 0) return "없는 예약을 옮김"; const x = st[m.from].splice(i, 1)[0]; if (x[0] < m.s) st[m.from].push([x[0], m.s, 1]); }
  for (const m of P.moves) { if (!S.rooms[m.to]) return "없는 방"; if (S.block[m.to]) return "못 쓰는 방"; if (st[m.to].some(x => x[0] < m.e && m.s < x[1])) return "겹침 " + m.to; st[m.to].push([m.s, m.e]); }
  return "";
}
function junk(n, seed) {
  for (let i = 0; i < n; i++) { const sd = seed * 1e6 + i, f = rng(sd), k = 2 + f.n(9), rooms = {}, stays = {}, block = {}, ready = {}, inn = {}, soft = {}, fixed = {};
    for (let r = 0; r < k; r++) { const id = "r" + r; rooms[id] = { b: f() < .8 ? "main" : "annex", type: f() < .05 ? "" : f() < .8 ? "A" : "B", cap: f.n(5) }; let d = -5, L = []; while (d < 25) { const g = f.n(4), l = 1 + f.n(6); d += g; L.push([D(d), D(d + l)]); d += l; }
      if (f() < .4) for (let j = 0; j < 1 + f.n(3); j++) { const u = f.n(9), a = f.n(25) - 3; add("망가뜨림 " + u);
        if (u === 0) L.push([D(a), D(a + 1 + f.n(5))]); else if (u === 1) L.push([D(a + 3), D(a)]); else if (u === 2) L.push([D(a), D(a)]); else if (u === 3 && L.length) L.push(L[f.n(L.length)].slice()); else if (u === 4) L.push([D(a), D(a + 2), 1]); else if (u === 5) L = L.reverse(); else if (u === 6) stays[id + "x"] = [[D(0), D(3)]]; else if (u === 7) L = L.map(x => x.concat(0)); else soft[id] = [[D(a), D(a + 2)], [D(a + 1), D(a + 1)]]; }
      if (f() < .03) L = undefined; stays[id] = L; if (f() < .1) block[id] = "하자"; if (f() < .2) ready[id] = ["insp", "cleaning", "dirty", "dueout", "이상한값"][f.n(5)]; if (f() < .3) inn[id] = 1; }
    if (f() < .1) fixed["없는방|" + D(3)] = 1; const S = { today: D(0), to: f() < .1 ? "" : D(30), rooms, stays, block, ready, inn, soft, fixed }, rq = { room: f() < .02 ? "없는방" : "r" + f.n(k), from: D(0), oldOk: f() < .5, ms: 300 }; let g, p; const was = JSON.stringify(S);
    try { g = T.find(S, rq); p = T.plan(S, rq); } catch (e) { no("멈춤(오류)", sd, e.message); continue; }
    add("돌림"); if (JSON.stringify(S) !== was) no("받은 자료를 바꿈", sd);
    const me = ((stays[rq.room]) || []).filter(x => !x[2] && x[0] <= rq.from && rq.from < x[1]); if (g.none) { add("오늘 숙박 없음"); continue; }
    g.fit.forEach(x => { const q = (S.stays[x.room] || []); if (q.some(y => y[0] < y[1] && y[0] < g.to && rq.from < y[1])) no("바로 되는 방이 겹침", sd, x.room); if (block[x.room]) no("못 쓰는 방을 권함", sd); if (rooms[x.room].type !== rooms[rq.room].type || rooms[x.room].b !== rooms[rq.room].b) no("다른 타입을 권함", sd); });
    if (g.fit.length) add("바로 됨"); (p.plans || []).forEach(P => { add("옮기는 안"); const e = clash(S, P); if (e) no(e.split(" ")[0], sd, e); if (!me.length) no("없는 손님", sd); }); }
}
function time(n, seed) {
  const L = []; for (let i = 0; i < n; i++) { const f = rng(seed * 1e6 + i), types = []; let left = 238, t = 0; while (left > 0) { const c = Math.min(left, 4 + f.n(40)); types.push([t % 3 ? "main" : "annex", "T" + t++, 2, c]); left -= c; }
    const z = W.board(f, { types, days: 60, gap: f() * .3, hole: 1 + f.n(3), fix: .02, dirty: .15, soft: .03 }); if (!z) continue; const S = z[0], rq = z[1]; const a = process.hrtime.bigint(); T.find(S, rq); T.plan(S, rq); L.push(Number(process.hrtime.bigint() - a) / 1e6); }
  L.sort((a, b) => a - b); const q = p => +L[Math.min(L.length - 1, Math.floor(L.length * p))].toFixed(1); C.돌림 = L.length; C.ms = { P50: q(.5), P95: q(.95), P99: q(.99), 최대: +L[L.length - 1].toFixed(1), 평균: +(L.reduce((a, b) => a + b, 0) / L.length).toFixed(1) }; C.메모리MB = Math.round(process.memoryUsage().heapUsed / 1e6);
}
const [m, n, s] = process.argv.slice(2); (m === "time" ? time : junk)(+n || 20000, +s || 1); console.log(m + " " + JSON.stringify(C) + " · 틀림 " + JSON.stringify(bad)); process.exit(Object.keys(bad).length ? 1 : 0);
