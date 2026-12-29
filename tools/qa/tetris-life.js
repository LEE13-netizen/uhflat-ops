/* 예약 테트리스 — 가장 나은 자리 고르기 · 호텔 하루하루 굴리기 시험(2026-12-29 대표 "가장 합리적인 방향으로 … 전부 시뮬레이션 굴려봐 수십만번 … 발생될 문제나 버그 등 전부 검수해")
   node tools/qa/tetris-life.js best <초> <씨앗>    작은 판: 모든 옮기기를 따로 해 본 정답지와 "가장 나은 안"을 견준다
   node tools/qa/tetris-life.js life <초> <씨앗>    30~200실을 날마다 굴린다: 도착했는데 정비 중 · 하자 · 소음 · 조기 퇴실 · 취소 · 새 예약 · 고정 · 그사이 예약이 바뀜 · 고치다 멈춤
   DAYS=180을 앞에 붙이면 한 호텔을 180일 동안 굴린다
   횟수 대신 초를 주면 그 시간만큼 돈다. 틀리면 씨앗을 찍고 종료 코드 1. 손님 값 없음 */
const W = require("./tetris-sweep.js"), T = global.OPS.Tetris, { rng, D, D0, check } = W, N = s => T.day(s) - D0, cp = x => JSON.parse(JSON.stringify(x));
const C = {}, bad = {}, add = (k, n) => { C[k] = (C[k] || 0) + (n == null ? 1 : n); }, no = (k, sd, x) => { bad[k] = (bad[k] || 0) + 1; if (bad[k] <= 2) console.error("✗ " + k + " 씨앗 " + sd + " " + (x || "")); };
// ── 빈틈 손해를 밤마다 세는 다른 방법으로: 빈 밤이 이어진 길이의 제곱
const holes = (L, end) => { let run = 0, n = 0; for (let d = 0; d <= end; d++) { if (d < end && !L.some(x => x[0] <= d && d < x[1])) run++; else { n += run * run; run = 0; } } return n; };
// 정답지: 옮길 수 있는 예약 가운데 1건, 2건 … 을 고르고, 같은 타입 모든 방에 넣어 본다
function truth(S, rq, end) {
  const R = Object.keys(S.rooms).filter(r => !(S.block || {})[r]), f = N(rq.from), st = {}, B = [], sf = (r, a, b) => ((S.soft || {})[r] || []).some(q => N(q[0]) < b && a < N(q[1])); let G = null;
  Object.keys(S.rooms).forEach(r => { st[r] = []; (S.stays[r] || []).forEach(x => { const a = N(x[0]), b = N(x[1]); if (b <= 0) return; if (r === rq.room && !x[2] && a <= f && f < b) { G = { r, a: f, b }; if (a < f) st[r].push([a, f]); } else if (!x[2] && a >= 0 && !(a === 0 && (S.inn || {})[r]) && b - a < T.LONG && !(S.fixed || {})[r + "|" + x[0]] && !sf(r, a, b) && S.rooms[r].type === S.rooms[rq.room].type) B.push({ r, a, b }); else st[r].push([a, b]); }); });
  const was = {}; Object.keys(S.rooms).forEach(r => { was[r] = holes(st[r].concat(B.filter(o => o.r === r).map(o => [o.a, o.b])), end); });
  const P = R.filter(r => S.rooms[r].type === S.rooms[rq.room].type), okTo = (o, r) => r !== o.r && !(!rq.oldOk && r === rq.room) && !sf(r, o.a, o.b); let best = null, nBest = 0;
  const month = (a, b) => D(a).slice(0, 7) !== D(b - 1).slice(0, 7), lt = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
  const lead = P.filter(r => r !== rq.room && !sf(r, G.a, G.b) && !(f === 0 && ((S.ready || {})[r] || "ready") !== "ready"));
  for (let k = 0; k <= 3 && !best; k++) for (const h of lead) (function pick(i, L) {
    if (L.length === k) { (function put(j, M) { if (j === k) { const occ = {}; Object.keys(st).forEach(r => { occ[r] = st[r].slice(); }); B.forEach(o => { const m = M.find(q => q.o === o); occ[m ? m.to : o.r].push([o.a, o.b]); }); occ[h].push([G.a, G.b]);
        const T1 = Array.from(new Set([rq.room, h].concat(M.flatMap(m => [m.o.r, m.to])))); for (const r of T1) { const q = occ[r].sort((a, b) => a[0] - b[0]); for (let z = 1; z < q.length; z++) if (q[z][0] < q[z - 1][1]) return; }
        let loss = 0; T1.forEach(r => { if (!rq.oldOk && r === rq.room) return; loss += was[r] + (r === rq.room ? holes0(occ, was, r, G, end) : 0) - holes(occ[r], end); });
        const v = [k, M.filter(m => m.o.a === 0).length, T1.length, loss, M.filter(m => month(m.o.a, m.o.b)).length + (month(G.a, G.b) ? 1 : 0), -Math.min.apply(null, M.map(m => m.o.a).concat(1e9))]; if (!best || lt(v, best)) best = v; nBest++; return; }
      for (const r of P) if (okTo(L[j], r)) put(j + 1, M.concat({ o: L[j], to: r })); })(0, []); return; }
    for (let q = i; q < B.length; q++) pick(q + 1, L.concat(B[q])); })(0, []);
  return { best, n: nBest };
}
const holes0 = () => 0;   // 비운 방은 손님이 빠진 모습이 기준(두 쪽 모두 같은 기준이라 순서에 영향 없음)
function best(sec, seed) { const t0 = Date.now(); for (let i = 0; Date.now() - t0 < sec * 1000; i++) { const sd = seed * 1e6 + i, f = rng(sd), z = W.board(f, { types: [["main", "A", 2, 3 + f.n(3)], ["main", "B", 4, f.n(3)]], days: 5 + f.n(9), gap: .1 + f() * .35, hole: 1 + f.n(4), nmax: 3 + f.n(6), fix: .06, dirty: .12, soft: .06 }); if (!z) continue; const [S, rq] = z; S.to = D(14 + f.n(30));
    const p = T.plan(S, Object.assign({}, rq, { ms: 20000, max: 3 })); if (p.fit.some(x => !x.note)) { add("바로 되는 방 있음");
      // 바로 되는 방의 순서도 밤마다 세어 견준다
      const end = N(S.to), g = S.stays[rq.room].find(x => !x[2] && x[0] <= rq.from && rq.from < x[1]), L = p.fit.filter(x => !x.note).map(x => { const o = S.stays[x.room].map(q => [N(q[0]), N(q[1])]); const E = Math.max(end, 30); return holes(o, E) - holes(o.concat([[N(rq.from), N(g[1])]]), E); }); for (let q = 1; q < L.length; q++) if (L[q] < L[q - 1]) { no("바로 되는 방 순서", sd, L.join()); break; } continue; }
    const w = truth(S, rq, Math.max(N(S.to), 30)); if (!p.plans.length || !w.best || !w.best[0]) { if (!!p.plans.length !== !!(w.best && w.best[0])) no("답 있고 없음이 다름", sd, JSON.stringify(w.best) + " / " + p.plans.length); add("답 없음"); continue; }
    const q = p.plans[0], c = check(S, rq, q); if (c.length) no("규칙 어김", sd, c[0]); if (q.count !== w.best[0]) no("건수가 더 적은 안이 있음", sd, q.count + " > " + w.best[0]);
    else { const v = [q.count, q.moves.filter(m => !m.lead && m.s === S.today).length, q.rooms, q.loss, q.edge, -q.soon], a = v.join(), b = w.best.join(); if (a !== b) no("더 나은 안이 있음", sd, a + " ← " + b); }
    add("안 " + q.count + "건"); add("정답지가 견준 안", w.n); } }

// ── 호텔 굴리기
const WHY = ["정비 중", "정비 중", "변심", "소음", "냄새", "온수 하자", "누수", "도어락 고장"];
function life(sec, seed) { const t0 = Date.now(); for (let i = 0; Date.now() - t0 < sec * 1000; i++) hotel(seed * 1e6 + i, t0 + sec * 1000); }
function hotel(sd, till) { const f = rng(sd), big = f() < .3, nT = 1 + f.n(big ? 8 : 4), rooms = {}, H = {}, full = .55 + f() * .43; let c = 0, id = 0; const LONG = +process.env.DAYS || 0, next = () => ++id;
  for (let t = 0; t < nT; t++) { const n = big ? 5 + f.n(25) : 1 + f.n(9); for (let k = 0; k < n; k++) { rooms["r" + c] = { b: t % 3 ? "main" : "annex", type: "T" + t, cap: 2 }; H["r" + c++] = []; } }
  const R = Object.keys(rooms), nn = () => { const u = f(); return u < .3 ? 1 : u < .75 ? 2 + f.n(3) : u < .95 ? 5 + f.n(7) : 13 + f.n(18); }, clear = (r, a, b, me) => !H[r].some(x => x !== me && x.a < b && a < x.b);
  R.forEach(r => { let d = -f.n(6); while (d < (LONG ? LONG + 30 : 45)) { if (f() > full) { d += 1 + f.n(4); continue; } const n = nn(); if (d + n > 0) H[r].push({ i: next(), a: d, b: d + n, fix: f() < .03 }); d += n; } });
  const block = {}, days = LONG || 20 + f.n(20), to = LONG ? LONG + 60 : 90;
  for (let t = 0; t < days && Date.now() < till; t++) { add("굴린 날"); const inn = {}, ready = {};
    Object.keys(block).forEach(r => { if (block[r] <= t) delete block[r]; });
    R.forEach(r => { H[r] = H[r].filter(x => x.b > t); const out = f() < .5; if (H[r].some(x => x.a === t)) { if (f() < .5) inn[r] = 1; } else if (H[r].some(x => x.a < t)) inn[r] = 1; if (!inn[r] && f() < .35) ready[r] = ["insp", "cleaning", "dirty", "dueout"][f.n(4)]; });
    for (let q = 0; q < 1 + f.n(3); q++) { const r = R[f.n(R.length)], a = t + f.n(30), b = a + nn(); if (!block[r] && clear(r, a, b)) { H[r].push({ i: next(), a, b, fix: f() < .03 }); add("새 예약"); } }
    if (f() < .3) { const r = R[f.n(R.length)], L = H[r].filter(x => x.a > t); if (L.length) { H[r].splice(H[r].indexOf(L[f.n(L.length)]), 1); add("취소"); } }
    if (f() < .2) { const r = R[f.n(R.length)], x = H[r].find(x => x.a < t && x.b > t + 1); if (x) { x.b = t + 1; add("조기 퇴실"); } }
    if (f() < .25) { const r = R[f.n(R.length)]; if (!block[r]) { block[r] = t + 1 + f.n(8); add("다른 방도 못 씀"); if (H[r].some(x => x.a <= t && t < x.b)) add("못 쓰는 방에 손님이 묵는 중"); } }
    R.forEach(r => { if (block[r]) { const x = H[r].find(x => x.a > t && x.a < block[r] && !x.fix && x.a <= t + 3); if (x && f() < .5) ahead(r, x, t, inn, ready); } });
    for (let q = 0; q < 1 + f.n(4); q++) step(t, inn, ready, q);
  }
  function snap(t, inn, ready) { const S = { today: D(t), to: D(to), rooms, stays: {}, block: {}, ready: cp(ready), inn: cp(inn), fixed: {}, soft: {} }; R.forEach(r => { H[r].sort((a, b) => a.a - b.a); S.stays[r] = H[r].map(x => [D(x.a), D(x.b)]); H[r].forEach(x => { if (x.fix) S.fixed[r + "|" + D(x.a)] = 1; }); if (block[r]) S.block[r] = "하자"; }); return S; }
  function step(t, inn, ready, q) { const why = WHY[f.n(WHY.length)], L = R.filter(r => H[r].some(x => x.a <= t && t < x.b) && !block[r] && (why !== "정비 중" || !inn[r])); if (!L.length) return; const r0 = L[f.n(L.length)], me = H[r0].find(x => x.a <= t && t < x.b), oldOk = why === "정비 중" || why === "변심", dead = !oldOk && why !== "소음"; if (why === "정비 중") ready[r0] = "cleaning";
    const S = snap(t, inn, ready), rq = { room: r0, from: D(t), oldOk }, key = JSON.stringify(S), a0 = Date.now(), p = T.plan(S, rq), ms = Date.now() - a0; C.가장오래 = Math.max(C.가장오래 || 0, ms); add("룸체인지"); add(why); if (JSON.stringify(S) !== key) no("받은 자료를 바꿈", sd);
    if (!p.done && !p.plans.length) add("시간 안에 못 찾음");
    if (p.fit.length) { add("바로 됨"); const h = p.fit[0].room; if (block[h] || (ready[h] && ready[h] !== "ready") || !clear(h, t, me.b)) no("바로 되는 방이 못 쓰는 방", sd); move(me, r0, h, t); inn[h] = 1; }
    else if (p.plans.length) { const P = p.plans[f.n(p.plans.length)]; add("옮겨서 됨"); add("옮긴 예약", P.count); const e = check(S, rq, P); if (e.length) no("규칙 어김", sd, e[0]); if (P.moves.some(m => m.to === m.from)) no("제자리로 옮김", sd); if (!oldOk && P.moves.some(m => m.to === r0)) no("하자 방에 넣음", sd);
      const u = f();
      if (u < .15) { // 그사이 누가 옮길 자리에 새 예약을 넣음 → 검사가 막아야 한다
        const m = P.moves[f.n(P.moves.length)], S2 = cp(S); let hitIt = false; for (let d = N(m.s); d < N(m.e); d++) if (!S2.stays[m.to].some(x => N(x[0]) <= d && d < N(x[1]))) { S2.stays[m.to].push([D(d), D(d + 1)]); hitIt = true; break; } if (hitIt) { add("그사이 새 예약"); if (T.verify(S2, P).ok) no("겹치는데 검사가 통과", sd); } return; }
      if (u < .25) { const m = P.moves.find(m => !m.lead); if (m) { const S2 = cp(S); S2.stays[m.from] = S2.stays[m.from].filter(x => x[0] !== m.s); add("그사이 취소"); if (T.verify(S2, P).ok) no("없는 예약인데 검사가 통과", sd); } return; }
      const G = []; P.steps.forEach((m, i) => { if (m.swap && i && P.steps[i - 1].swap && P.steps[i - 1].ring === m.ring) G[G.length - 1].push(m); else G.push([m]); }); const stop = u < .45 ? f.n(G.length) : G.length; let done = 0, lead = false;
      for (let g = 0; g < stop; g++) { const O = G[g].map(m => [m, H[m.from].find(x => m.lead ? x === me : x.a === N(m.s) && x.b === N(m.e))]); if (O.some(o => !o[1])) { no("순서대로 고치다 예약을 못 찾음", sd); return; } O.forEach(([m, x]) => { if (m.lead) { lead = true; if (x.a < t) H[m.from].push({ i: x.i, a: x.a, b: t, fix: true, old: 1 }); x.a = t; } H[m.from].splice(H[m.from].indexOf(x), 1); }); O.forEach(([m, x]) => { if (!clear(m.to, x.a, x.b)) no("순서대로 고치다 겹침", sd); H[m.to].push(x); done++; }); }
      const now = snap(t, inn, ready).stays, K = T.mark(S.stays, P.steps), ids = []; G.forEach((L, g) => L.forEach(() => ids.push(g < stop))); K.forEach((m, i) => { if (!m.see) { add("날짜로 알 수 없는 이동"); return; } add("체크한 이동"); if (T.moved(m, S.stays[m.to], S.stays[m.from])) no("고치기 전인데 끝났다고 함", sd); if (T.moved(m, now[m.to], now[m.from]) !== ids[i]) { if (ids[i]) no("고쳤는데 안 끝났다고 함", sd, m.see); else add("덜 고쳤는데 끝났다고 함"); } });
      if (stop < G.length) { add("고치다 멈춤"); if (!lead) { const S3 = snap(t, inn, ready), p3 = T.plan(S3, rq); if (p3.plans.length) { const e3 = check(S3, rq, p3.plans[0]); if (e3.length) no("멈춘 뒤 다시 찾은 안이 틀림", sd, e3[0]); add("멈춘 뒤 다시 찾음"); } else if (p3.fit.length) add("멈춘 뒤 바로 됨"); } } else { const to1 = P.to; inn[to1] = 1; delete inn[r0]; } }
    else { add("자리 없음"); }
    if (dead) { block[r0] = t + 1 + f.n(8); delete inn[r0]; }
    R.forEach(r => { const A = H[r].slice().sort((a, b) => a.a - b.a); for (let k = 1; k < A.length; k++) if (A[k].a < A[k - 1].b) { no("판에 겹친 예약", sd, r); H[r].splice(H[r].indexOf(A[k]), 1); } });
  }
  // 못 쓰는 방에 곧 올 손님을 미리 옮김(시작 날짜가 앞날)
  function ahead(r0, x, t, inn, ready) { const S = snap(t, inn, ready), rq = { room: r0, from: D(x.a), oldOk: false }, p = T.plan(S, rq); add("못 쓰는 방의 앞 예약"); const to = p.fit.length ? p.fit[0].room : ""; if (to) { if (block[to] || !clear(to, x.a, x.b)) no("앞 예약: 바로 되는 방이 못 쓰는 방", sd); add("앞 예약 바로 됨"); H[r0].splice(H[r0].indexOf(x), 1); H[to].push(x); return; }
    if (!p.plans.length) { add("앞 예약 자리 없음"); return; } const e = check(S, rq, p.plans[0]); if (e.length) no("앞 예약: 규칙 어김", sd, e[0]); add("앞 예약 옮겨서 됨"); const O = p.plans[0].moves.map(m => [m, H[m.from].find(q => m.lead ? q === x : q.a === N(m.s) && q.b === N(m.e))]); if (O.some(o => !o[1])) { no("앞 예약: 예약을 못 찾음", sd); return; } O.forEach(([m, q]) => H[m.from].splice(H[m.from].indexOf(q), 1)); O.forEach(([m, q]) => H[m.to].push(q)); }
  function move(x, a, b, t) { if (x.a < t) H[a].push({ i: x.i, a: x.a, b: t, fix: true, old: 1 }); H[a].splice(H[a].indexOf(x), 1); x.a = t; H[b].push(x); }
}
module.exports = { best, life, C, bad };
if (require.main === module) { const [m, sec, sd] = process.argv.slice(2); (m === "life" ? life : best)(+sec || 10, +sd || 1); console.log(m + " " + JSON.stringify(C) + " · 틀림 " + JSON.stringify(bad)); process.exit(Object.keys(bad).length ? 1 : 0); }
