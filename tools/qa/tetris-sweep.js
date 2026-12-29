/* 예약 테트리스 대량 시험(2026-12-29 대표 "모든 경우의 수를" · "수십만번") — run-all에는 작은 몫만 들어간다
   node tools/qa/tetris-sweep.js all <방> <날> <조각> <조각수>      작은 판의 모든 배치 × 정답지
   node tools/qa/tetris-sweep.js mix <횟수> <씨앗> [ms]             여러 타입 · 특이사항 · 고정이 섞인 작은 판 × 정답지
   node tools/qa/tetris-sweep.js big <횟수> <씨앗> [ms]             실제와 비슷한 크기(방 60~230) — 매번 자동 검사
   node tools/qa/tetris-sweep.js use <횟수> <씨앗>                  언제 쓸모 있는지 — 같은 타입이 찬 정도 × 모양별로 바로 됨 / 옮기면 됨 / 없음
   실패하면 씨앗과 판을 그대로 찍는다. 시간이 넘어 못 끝낸 것(over)은 "답 없음"과 따로 센다 */
const path = require("path"); global.OPS = global.OPS || {}; require(path.join(__dirname, "../../js/tetris.js")); const T = global.OPS.Tetris;
const D0 = T.day("2027-01-01"), D = k => T.iso(D0 + k);
// ── 정답지: 날짜를 하루씩 넘기며 "그 밤 어느 방에 누가"의 모든 상태를 따라가 가장 적은 이동 수를 구한다(js/tetris.js와 다른 방법, 느림)
function truth(S, rq) {
  const R = Object.keys(S.rooms), from = T.day(rq.from) - D0, B = [], sf = (r, s, e) => ((S.soft || {})[r] || []).some(x => T.day(x[0]) - D0 < e && s < T.day(x[1]) - D0), bl = S.block || {}; let G = null, last = 0;
  R.forEach((r, i) => (S.stays[r] || []).forEach(x => { let s = T.day(x[0]) - D0, e = T.day(x[1]) - D0; if (e <= 0) return; const own = r === rq.room && !x[2] && s <= from && from < e;
    if (own) { if (s < from && from > 0) B.push({ i, s: Math.max(0, s), e: from, to: [i] }); G = { i, s: from, e, g: 1 }; B.push(G); }
    else { const fix = !!x[2] || s < 0 || (s === 0 && (S.inn || {})[r]) || e - s >= T.LONG || (S.fixed || {})[r + "|" + x[0]] || sf(r, s, e);
      B.push({ i, s: Math.max(0, s), e, to: fix ? [i] : R.map((q, j) => j).filter(j => j === i || (!bl[R[j]] && !(R[j] === rq.room && !rq.oldOk) && S.rooms[R[j]].b === S.rooms[r].b && S.rooms[R[j]].type === S.rooms[r].type && !sf(R[j], s, e))) }); }
    last = Math.max(last, e); }));
  const a = S.rooms[rq.room]; G.to = R.map((q, j) => j).filter(j => j !== G.i && !bl[R[j]] && S.rooms[R[j]].b === a.b && S.rooms[R[j]].type === a.type && !sf(R[j], G.s, G.e) && !(from === 0 && ((S.ready || {})[R[j]] || "ready") !== "ready"));
  let st = new Map([["", [R.map(() => -1), 0]]]);
  for (let d = 0; d < last; d++) { const nx = new Map(), add = B.map((b, k) => k).filter(k => B[k].s === d);
    for (const [occ, c] of st.values()) { const base = occ.map(k => k >= 0 && B[k].e > d ? k : -1);
      const go = (n, o, c) => { if (n === add.length) { const key = o.join(), w = nx.get(key); if (!w || w[1] > c) nx.set(key, [o.slice(), c]); return; } const b = B[add[n]]; for (const j of b.to) if (o[j] < 0) { o[j] = add[n]; go(n + 1, o, c + (b.g || j === b.i ? 0 : 1)); o[j] = -1; } };
      go(0, base, c); }
    st = nx; if (!st.size) return 99; }
  let m = 99; for (const [, c] of st.values()) m = Math.min(m, c); return m;
}
// ── 매번 자동 검사(화면 쪽 verify를 믿지 않고 여기서 다시)
function check(S, rq, p) {
  const t0 = T.day(S.today), bad = [], nights = {}, all = {}; Object.keys(S.rooms).forEach(r => (S.stays[r] || []).forEach(x => { if (T.day(x[1]) > t0) all[r + "|" + x[0] + "|" + x[1]] = x; }));
  const mv = {}; p.moves.forEach((m, i) => { const a = m.lead ? Object.keys(all).find(k => { const [r, s, e] = k.split("|"); return r === rq.room && s <= rq.from && rq.from < e; }) : m.from + "|" + m.s + "|" + m.e;
    if (!all[a] || mv[a]) { bad.push("없는 예약"); return; } mv[a] = m; const x = all[a], n = T.day(x[1]) - T.day(x[0]);
    if (S.rooms[m.from].type !== S.rooms[m.to].type || S.rooms[m.from].b !== S.rooms[m.to].b) bad.push("다른 타입으로 옮김"); if (!m.lead) { if (x[2]) bad.push("표기 칸을 옮김"); if (T.day(x[0]) < t0) bad.push("투숙 중을 옮김"); if (x[0] === S.today && (S.inn || {})[m.from]) bad.push("입실 끝난 손님을 옮김"); if (n >= T.LONG) bad.push("장박을 옮김"); if ((S.fixed || {})[m.from + "|" + x[0]]) bad.push("고정을 옮김");
      if (T.day(m.e) - T.day(m.s) !== n) bad.push("박수가 다름"); if (m.to === rq.room && !rq.oldOk) bad.push("하자 방에 넣음"); }
    else { if (m.e !== x[1] || m.s !== rq.from) bad.push("손님 박수가 다름"); if (rq.from === S.today && ((S.ready || {})[m.to] || "ready") !== "ready") bad.push("청소 안 된 방"); }
    if (S.block && S.block[m.to]) bad.push("막힌 방"); ((S.soft || {})[m.to] || []).concat((S.soft || {})[m.from] && !m.lead ? S.soft[m.from] : []).forEach(q => { if (q[0] < m.e && m.s < q[1]) bad.push("특이사항 칸"); }); });
  const put = (r, a, b) => { for (let d = Math.max(t0, a); d < b; d++) { const k = r + "|" + d; if (nights[k]) bad.push("겹침 " + k); nights[k] = 1; } }; let n0 = 0;
  Object.keys(all).forEach(k => { const [r] = k.split("|"), a = T.day(all[k][0]), b = T.day(all[k][1]), m = mv[k]; n0 += b - Math.max(t0, a); if (!m) put(r, a, b); else { if (m.lead) put(r, a, T.day(m.s)); put(m.to, T.day(m.s), b); } });
  if (Object.keys(nights).length !== n0) bad.push("밤 수가 달라짐"); if (p.moves.filter(m => m.lead).length !== 1 || p.moves.length !== p.count + 1 || p.steps.length !== p.moves.length) bad.push("건수");
  const rp = T.replay(S, p); if (!rp.ok) bad.push("순서: " + rp.bad[0]); return bad;
}
const C = { n: 0, ok: 0, over: 0, plans: 0, swap: 0, by: {}, fail: 0 }; let worst = 0;
function one(S, rq, tag, oracle) {
  C.n++; const t0 = Date.now(), p = T.plan(S, rq), dt = Date.now() - t0; worst = Math.max(worst, dt); const direct = p.fit.some(x => !x.note), k = direct ? 0 : p.plans.length ? p.plans[0].count : 99, bad = [];
  p.fit.forEach(f => { for (const x of S.stays[f.room] || []) if (x[0] < p.to && rq.from < x[1]) bad.push("바로 되는 방이 안 비었음"); if ((S.block || {})[f.room] || S.rooms[f.room].type !== S.rooms[rq.room].type || S.rooms[f.room].b !== S.rooms[rq.room].b) bad.push("바로 되는 방이 못 쓰는 방"); });
  [].concat(p.clean.map(x => x.room), p.near.map(x => x.room), p.split ? [p.split.a, p.split.b] : []).forEach(r => { if (S.rooms[r].type !== S.rooms[rq.room].type || S.rooms[r].b !== S.rooms[rq.room].b) bad.push("다른 타입을 권함"); });
  p.plans.forEach(x => { C.plans++; if (x.steps.some(s => s.swap)) C.swap++; check(S, rq, x).forEach(b => bad.push(b)); }); for (let i = 1; i < p.plans.length; i++) if (p.plans[i].count < p.plans[i - 1].count) bad.push("안 순서");
  const over = !p.done && !p.plans.length; if (over) C.over++;
  if (oracle && !over) { const w = truth(S, rq), lim = rq.max || T.MAX, b = w > lim ? 99 : w; if (p.done ? b !== k : k < b) bad.push("정답 " + b + " · 계산 " + k); }
  C.by[over ? "못 끝냄" : k === 99 ? "없음" : k] = (C.by[over ? "못 끝냄" : k === 99 ? "없음" : k] || 0) + 1;
  if (bad.length) { C.fail++; if (C.fail <= 5) console.error("✗ " + tag + " " + bad.slice(0, 3).join(" / ") + "\n  " + JSON.stringify({ S, rq })); } else if (!over) C.ok++;
}
const done = t => console.log(t + " · 돌림 " + C.n + " · 맞음 " + C.ok + " · 틀림 " + C.fail + " · 시간 넘음 " + C.over + " · 계획 " + C.plans + "(맞바꾸기 " + C.swap + ") · 이동 건수별 " + JSON.stringify(C.by) + " · 최대 " + worst + "ms");

function allBoards(nr, nd, sh, of) {
  const list = (d, first) => { if (d >= nd) return [[]]; const o = []; list(d + 1).forEach(x => o.push(x)); for (let e = d + 1; e <= nd; e++) list(e).forEach(x => o.push([[D(d), D(e)]].concat(x))); if (first) for (let e = 1; e <= nd; e++) list(e).forEach(x => o.push([[D(-1), D(e)]].concat(x))); return o; };
  const L = list(0, true), me = L.filter(x => x.length && x[0][0] === D(-1)), rooms = {}, ids = []; for (let i = 0; i < nr; i++) { ids.push("r" + i); rooms["r" + i] = { b: "main", type: "A", cap: 2 }; } let q = 0;
  const go = (i, from, st) => { if (i === nr) { if (q++ % of !== sh) return; me.forEach((m, j) => { const S = { today: D(0), to: D(80), rooms, stays: Object.assign({ r0: m }, st) }; one(S, { room: "r0", from: D(0), max: 20, ms: 1e9 }, `모두 ${nr}x${nd} #${q}/${j}`, true); one(S, { room: "r0", from: D(0), max: 20, ms: 1e9, oldOk: true }, `모두 ${nr}x${nd} #${q}/${j} 원래방`, true); }); return; }
    for (let k = from; k < L.length; k++) { st["r" + i] = L[k]; go(i + 1, k, st); } };   // 다른 방끼리는 이름만 바꾼 판을 한 번만(방 이름은 답에 영향 없음)
  go(1, 0, {}); return L.length;
}
function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.n = k => Math.floor(f() * k); return f; }
const NI = [[1, 231], [2, 126], [3, 142], [4, 133], [5, 60], [6, 59], [7, 47], [8, 30], [9, 21], [10, 20], [11, 13], [12, 13], [13, 5], [14, 8], [15, 5], [19, 6], [28, 2], [44, 1]], NS = NI.reduce((a, x) => a + x[1], 0);   // 운영 예약의 박수 분포(건수만)
const nightsOf = f => { let k = f.n(NS); for (const [n, c] of NI) { if (k < c) return n; k -= c; } return 1; };
function board(f, o) {
  const S = { today: D(0), to: D(80), rooms: {}, stays: {}, block: {}, ready: {}, inn: {}, fixed: {}, soft: {} }; let c = 0;
  o.types.forEach(([b, t, cap, n]) => { for (let i = 0; i < n; i++) S.rooms["r" + c++] = { b, type: t, cap }; });
  Object.keys(S.rooms).forEach(r => { const L = S.stays[r] = []; let d = -f.n(6); while (d < o.days) { if (f() < o.gap) { d += 1 + f.n(o.hole); continue; } const n = Math.min(o.nmax || 99, nightsOf(f)), mark = f() < .01; if (d + n > 0) { L.push(mark ? [D(d), D(d + n), 1] : [D(d), D(d + n)]); if (f() < o.fix) S.fixed[r + "|" + D(d)] = 1; if (d === 0 && f() < .3) S.inn[r] = 1; } d += n; }
    if (f() < .03) S.block[r] = "판매 중지"; if (f() < o.dirty) S.ready[r] = ["insp", "cleaning", "dirty", "dueout"][f.n(4)]; if (f() < o.soft) { const a = f.n(o.days); S.soft[r] = [[D(a), D(a + 1 + f.n(6))]]; } });
  const from = f() < .75 ? 0 : 1 + f.n(4), me = Object.keys(S.rooms).filter(r => S.stays[r].some(x => !x[2] && T.day(x[0]) <= D0 + from && D0 + from < T.day(x[1]))); if (!me.length) return null;
  return [S, { room: me[f.n(me.length)], from: D(from), oldOk: f() < .3 }];
}
function mix(N, seed, ms) { for (let i = 0; i < N; i++) { const sd = seed * 1e6 + i, f = rng(sd), z = board(f, { types: [["main", "A", 2, 2 + f.n(4)], ["main", "B", 4, f.n(3)], [f() < .5 ? "annex" : "main", "C", 2 + 2 * f.n(2), f.n(3)]], days: 5 + f.n(8), gap: .08 + f() * .3, hole: 2, nmax: 3 + f.n(8), fix: .06, dirty: .15, soft: .1 }); if (!z) { i--; seed += 1000; continue; } one(z[0], Object.assign(z[1], { ms, max: 8 }), "섞음 씨앗 " + sd, true); } }
function big(N, seed, ms) { for (let i = 0; i < N; i++) { const sd = seed * 1e6 + i, f = rng(sd), k = f() < .25 ? 1 : .35, n = x => Math.max(1, Math.round(x * k)); const z = board(f, { types: [["main", "1A", 4, n(4)], ["main", "1B", 2, n(28)], ["main", "1C", 2, n(27)], ["main", "1B1", 4, n(27)], ["main", "1D", 2, n(9)], ["annex", "SD", 2, n(83)], ["annex", "PF", 4, n(22)], ["annex", "FS", 4, n(11)], ["annex", "FT", 4, n(11)], ["annex", "ST", 2, n(10)]], days: 30, gap: [.02, .05, .1, .2, .4][f.n(5)], hole: 1 + f.n(4), fix: .02, dirty: .1, soft: .03 }); if (!z) { i--; seed += 1000; continue; } one(z[0], Object.assign(z[1], { ms }), "큰 판 씨앗 " + sd, false); } }
// 같은 타입 20실(적은 타입은 1~4실) 하나만 놓고, 손님이 묵을 밤의 같은 타입 점유율(손님 빼고)로 나눠 센다
const SHAPE = { "보통": {}, "장박 많음": { long: .3 }, "적은 타입(2~4실)": { few: 1 }, "연휴(3일 몰림)": { peak: 1 } };
function use(N, seed) { const O = {}; for (let i = 0; i < N; i++) { const sd = seed * 1e6 + i, f = rng(sd), nm = Object.keys(SHAPE)[i % 4], h = SHAPE[nm], R = h.few ? 2 + f.n(3) : 20, S = { today: D(0), to: D(80), rooms: {}, stays: {} }, gap = f() * .5, pk = 1 + f.n(8);
    for (let k = 0; k < R; k++) { const r = "r" + k, L = S.stays[r] = []; S.rooms[r] = { b: "main", type: "A", cap: 2 }; let d = -f.n(6); while (d < 30) { const near = h.peak && d >= pk && d < pk + 3; if (f() < (near ? .02 : gap)) { d++; continue; } const n = h.long && f() < h.long ? 14 + f.n(15) : nightsOf(f); if (d + n > 0) L.push([D(d), D(d + n)]); d += n; } }
    const me = Object.keys(S.rooms).filter(r => S.stays[r].some(x => T.day(x[0]) < D0 && T.day(x[1]) > D0)); if (!me.length) continue; const rq = { room: me[f.n(me.length)], from: D(0), ms: 800, oldOk: i % 8 > 3 }; const p = T.plan(S, rq), n = p.nights; C.n++; let c = 0; Object.keys(S.rooms).forEach(r => { if (r !== rq.room) S.stays[r].forEach(x => { c += Math.max(0, Math.min(T.day(x[1]) - D0, n) - Math.max(0, T.day(x[0]) - D0)); }); });
    p.plans.forEach(x => { C.plans++; if (check(S, rq, x).length) C.fail++; }); const pc = c / (n * (R - 1)) * 100, b = pc >= 100 ? "100%" : pc >= 90 ? "90~99%" : pc >= 70 ? "70~89%" : pc >= 50 ? "50~69%" : "50% 아래", q = O[nm + "|" + (rq.oldOk ? "원래 방 써도 됨" : "원래 방 못 씀") + "|" + b] = O[nm + "|" + (rq.oldOk ? "원래 방 써도 됨" : "원래 방 못 씀") + "|" + b] || [0, 0, 0, 0]; q[p.fit.length ? 0 : p.plans.length ? 1 : p.done ? 2 : 3]++; }
  C.ok = C.n - C.fail; console.log("USE " + JSON.stringify(O)); }
module.exports = { truth, check, board, rng, D, D0 };
if (require.main === module) { const [m, a, b, c, d] = process.argv.slice(2), t = Date.now(); if (m === "all") allBoards(+a, +b, +c || 0, +d || 1); else if (m === "use") use(+a, +b || 1); else if (m === "mix") mix(+a, +b || 1, +c || 5000); else big(+a, +b || 1, +c || 800); done(process.argv.slice(2).join(" ")); console.log("  걸린 시간 " + Math.round((Date.now() - t) / 1000) + "초"); process.exit(C.fail ? 1 : 0); }
