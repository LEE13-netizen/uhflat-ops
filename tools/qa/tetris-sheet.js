/* 예약표 옮기기 시험 — 메모리 안 가짜 시트(2026-12-29). 제품 기능이 아니다: OPS는 예약표에 쓰지 않는다(실험은 사본에서만)
   node tools/qa/tetris-sheet.js <횟수> <씨앗>
   가짜 시트가 흉내 내는 구글 규칙(사본에서 본 것): 합친 칸을 일부만 건드리면 거절 · 묶음은 모두 되거나 하나도 안 됨 ·
   붙여 넣으면 값 · 메모 · 색 · 선 · 합침이 함께 옴 · 선은 이웃 칸과 같이 씀 · 합친 칸의 위아래 선은 첫 칸에만 적힘 */
const path = require("path"), W = require("./tetris-sweep.js"), T = global.OPS.Tetris, { D, D0 } = W;
const THIN = "thin", THICK = "thick", copy = x => JSON.parse(JSON.stringify(x));
// ── 가짜 시트
const OPP = { t: ["b", -1, 0], b: ["t", 1, 0], l: ["r", 0, -1], r: ["l", 0, 1] };
function Sheet(nr, nc) { return { nr, nc, c: Array.from({ length: nr }, () => Array.from({ length: nc }, () => ({ v: "none", n: "", bg: "", t: THIN, b: THIN, l: THIN, r: THIN }))), m: {} }; }   // m: "줄,첫칸" → 끝칸
const mAt = (s, r, c) => { for (let a = c; a >= 0; a--) { const z = s.m[r + "," + a]; if (z) return z > c ? [a, z] : null; } return null; };
const whole = (s, r, a, z) => { for (let c = a; c < z; c++) { const m = mAt(s, r, c); if (m && (m[0] < a || m[1] > z)) throw Error("합친 칸의 일부"); } };
const line = (s, r, c, k, v) => { s.c[r][c][k] = v; const o = OPP[k], q = (s.c[r + o[1]] || [])[c + o[2]]; if (q) q[o[0]] = v; };
function merge(s, r, a, z) { if (z - a < 2) return; whole(s, r, a, z); s.m[r + "," + a] = z; for (let c = a; c < z; c++) { const q = s.c[r][c]; if (c > a) { q.v = ""; q.n = ""; q.l = null; q.t = null; q.b = null; } if (c < z - 1) q.r = null; } }
function apply(book, reqs) { const w = copy(book); reqs.forEach(q => { const s = w[q.on]; if (!s || q.on === "keep") throw Error("쓸 수 없는 탭"); const [r, a, z] = q.at; if (r < 0 || r >= s.nr || a < 0 || z > s.nc || a >= z) throw Error("범위 밖");
  if (q.do === "unmerge") { whole(s, r, a, z); for (let c = a; c < z; c++) delete s.m[r + "," + c]; }
  else if (q.do === "paste") { const f = w.keep, fr = q.from; whole(s, r, a, z); whole(f, fr, a, z); for (let c = a; c < z; c++) delete s.m[r + "," + c]; for (let c = a; c < z; c++) { const x = f.c[fr][c], y = s.c[r][c]; y.v = x.v; y.n = x.n; y.bg = x.bg; if (!q.nolines) ["t", "b", "l", "r"].forEach(k => line(s, r, c, k, x[k])); if (f.m[fr + "," + c]) s.m[r + "," + c] = f.m[fr + "," + c]; } }
  else if (q.do === "lines") for (let c = a; c < z; c++) { ["t", "b"].forEach(k => q[k] && line(s, r, c, k, q[k])); if (q.l && c === a) line(s, r, c, "l", q.l); if (q.r && c === z - 1) line(s, r, c, "r", q.r); if (q.iv && c < z - 1) line(s, r, c, "r", q.iv); }
  else throw Error("모르는 요청"); if (q.do !== "unmerge" && !q.nolines) torn(s, r, a, z, k => q.do === "paste" || q[k]); }); return w; }
const seen = (s, r, c, k) => { const own = (r, c, k) => { const q = (s.c[r] || [])[c]; if (!q) return null; if (q[k]) return q[k]; if (k === "t" || k === "b") { const m = mAt(s, r, c); return m ? s.c[r][m[0]][k] : null; } return null; }, o = OPP[k]; return own(r, c, k) || own(r + o[1], c + o[2], o[0]); };   // 눈에 보이는 선
// 위아래 이웃이 더 긴 합친 칸이면, 그 일부만 선을 바꾼 순간 나머지 선이 지워진다(2026-12-29 사본에서 봄)
function torn(s, r, a, z, on) { [["t", -1, "b"], ["b", 1, "t"]].forEach(([k, d, o]) => { if (!on(k) || !s.c[r + d]) return; [a, z - 1].forEach(c => { const m = mAt(s, r + d, c); if (!m || (m[0] >= a && m[1] <= z)) return; const v = s.c[r][Math.max(a, m[0])][k]; for (let x = m[0]; x < m[1]; x++) if ((x < a || x >= z) && s.c[r][x][k] !== v) { s.c[r][x][k] = null; s.c[r + d][x][o] = null; } }); }); }
// 마지막에 선을 다시 긋는다: 건드린 줄의 위아래 경계마다, 양쪽 합친 칸이 모두 온전히 들어가는 폭으로 한 번에. 굵기는 원래 그 자리의 선(섞여 있으면 많은 쪽)
function repaint(keep, now, rows, a0, z0) { const R = [], B = {}; rows.forEach(r => { B[r - 1] = 1; B[r] = 1; }); Object.keys(B).map(Number).forEach(r => { let c = a0; while (c < z0) { let a = c, z = c + 1; for (let ch = 1; ch;) { ch = 0; for (const q of [r, r + 1]) for (const x of [a, z - 1]) { const m = q >= 0 && q < now.nr && mAt(now, q, x); if (m && (m[0] < a || m[1] > z)) { a = Math.min(a, m[0]); z = Math.max(z, m[1]); ch = 1; } } }
    let k = 0; for (let x = a; x < z; x++) if ((r < 0 ? seen(keep, 0, x, "t") : seen(keep, r, x, "b")) === THICK) k++; const w = k * 2 > z - a ? THICK : THIN, p = R[R.length - 1]; if (p && p.at[0] === r && p.at[2] === a && p.b === w) p.at[2] = z; else R.push({ do: "lines", at: [r, a, z], b: w }); c = z; } });
  R.slice().forEach(q => { if (q.at[0] + 1 < now.nr) R.push({ do: "lines", at: [q.at[0] + 1, q.at[1], q.at[2]], t: q.b }); });
  return R.filter(q => q.at[0] >= 0); }
// ── 쓰기 요청(사본 실험 3판과 같은 순서): 합침 풀기 → 비는 칸을 none으로 → 보관해 둔 칸에서 옮길 칸을 붙임 → 선 다시
function write(keep, mv) { const R = [], ar = {}, vs = {}; mv.forEach(m => { for (let c = m.a; c < m.z; c++) ar[m.rt + "," + c] = 1; });
  const v = []; mv.forEach(m => { whole(keep, m.rf, m.a, m.z); let p = null; for (let c = m.a; c <= m.z; c++) { const q = c < m.z && !ar[m.rf + "," + c]; if (q) vs[m.rf + "," + c] = 1; if (q && p === null) p = c; if (!q && p !== null) { v.push([m.rf, p, c]); p = null; } } });
  const none = (r, c) => { const q = (keep.c[r] || [])[c]; return !!q && q.v === "none" && !mAt(keep, r, c); }, occ = (r, c) => !none(r, c) && !vs[r + "," + c]; 
  mv.forEach(m => R.push({ do: "unmerge", at: [m.rf, m.a, m.z] }));
  v.forEach(([r, a, z]) => { for (let c = a; c < z; c++) { let best = -1; for (let q = 0; q < keep.nr; q++) if (none(q, c) && (best < 0 || Math.abs(q - r) < Math.abs(best - r))) best = q; if (best < 0) throw Error("본보기 없음"); R.push({ do: "paste", at: [r, c, c + 1], from: best, nolines: true }); }
    const u = { do: "lines", at: [r, a, z], iv: THIN }; if (!occ(r, a - 1)) u.l = THIN; if (!occ(r, z)) u.r = THIN; R.push(u); });
  mv.forEach(m => R.push({ do: "paste", at: [m.rt, m.a, m.z], from: m.rf }));
  return R.concat(tail(keep, R, mv)); }
const span = mv => [Array.from(new Set(mv.flatMap(m => [m.rf, m.rt]))), Math.min(...mv.map(m => m.a)), Math.max(...mv.map(m => m.z))], tail = (keep, R, mv) => repaint(keep, apply({ live: keep, keep }, R.map(q => Object.assign({ on: "live" }, q))).live, ...span(mv));
// 되돌리기: 건드린 칸을 보관해 둔 모양의 칸 단위(합친 칸은 통째로)로 나눠 none 먼저 · 투숙 나중
function undo(keep, live, mv) { const R = [], on = {}; mv.forEach(m => [m.rf, m.rt].forEach(r => { for (let c = m.a; c < m.z; c++) on[r + "," + c] = [r, c]; }));
  mv.forEach(m => R.push({ do: "unmerge", at: [m.rt, m.a, m.z] })); const u = {}; Object.keys(on).forEach(k => { const [r, c] = on[k], q = mAt(keep, r, c) || [c, c + 1]; u[r + "," + q[0]] = [r, q[0], q[1]]; });
  const L = Object.keys(u).map(k => u[k]), n = L.filter(x => keep.c[x[0]][x[1]].v === "none"), s = L.filter(x => keep.c[x[0]][x[1]].v !== "none"); n.concat(s).forEach(x => R.push({ do: "paste", at: x, from: x[0] }));
  return R.concat(repaint(keep, keep, ...span(mv))); }
const same = (x, y, mv) => { for (const m of mv) for (const r of [m.rf, m.rt]) for (let c = m.a; c < m.z; c++) { const p = x.c[r][c], q = y.c[r][c]; if (p.v !== q.v || p.n !== q.n || (x.m[r + "," + c] || 0) !== (y.m[r + "," + c] || 0)) return false; } return true; };   // 쓰기 직전 검사
const face = s => JSON.stringify([s.c.map(r => r.map(q => [q.v, q.n, q.bg])), Object.keys(s.m).sort().map(k => k + ":" + s.m[k])]), lines = s => { const o = []; for (let r = 0; r < s.nr; r++) for (let c = 0; c < s.nc; c++) o.push(["t", "b", "l", "r"].map(k => { const m = mAt(s, r, c); return m && ((k === "l" && c > m[0]) || (k === "r" && c < m[1] - 1)) ? "·" : seen(s, r, c, k); }).join()); return o; };
// ── 판을 시트로: 달이 바뀌는 날에서 칸을 나눠 적는다(예약표와 같게). 두 파일(연말)이면 그 날부터 다른 파일
const C = { n: 0, plans: 0, moves: 0, nights: 0, cross: 0, busy: 0, broke: 0, half: 0, mid: 0, bad: 0 };
function draw(S, cut, nc, off, f, moved) { const ids = Object.keys(S.rooms), s = Sheet(ids.length, nc); ids.forEach((r, i) => { const up = ids[i - 1], k = !up || S.rooms[up].type !== S.rooms[r].type; if (k) for (let c = 0; c < nc; c++) line(s, i, c, "t", THICK); });
  let n = 0; const L = []; ids.forEach((r, i) => (S.stays[r] || []).forEach(x => L.push({ r, i, x, n: ++n })));
  L.forEach(({ r, i, x, n }) => { const to = moved && moved[r + "|" + x[0]], row = to ? ids.indexOf(to) : i, a0 = T.day(x[0]) - D0 + off, z0 = T.day(x[1]) - D0 + off; [[a0, Math.min(z0, cut)], [Math.max(a0, cut), z0]].forEach(([a, z], h) => { if (a >= z) return; for (let c = a; c < z; c++) { const q = s.c[row][c]; q.bg = "색" + n % 7; q.v = ""; q.n = ""; } const q = s.c[row][a]; q.v = x[2] ? "배정불가" : n * 1000 + h; q.n = x[2] ? "" : "메모" + n + (h ? "-2" : ""); merge(s, row, a, z); }); });
  return s; }
function part(s, a, z) { const o = Sheet(s.nr, z - a); for (let r = 0; r < s.nr; r++) for (let c = a; c < z; c++) o.c[r][c - a] = copy(s.c[r][c]); Object.keys(s.m).forEach(k => { const [r, c] = k.split(",").map(Number); if (c >= a && c < z) o.m[r + "," + (c - a)] = s.m[k] - a; }); return o; }
function one(S, rq, f, tag) { C.n++; const p = T.plan(S, rq); const bad = []; if (!p.plans.length) return;
  const own = S.stays[rq.room].find(x => !x[2] && x[0] <= rq.from && rq.from < x[1]); if (own[0] !== rq.from) { C.mid++; return; }   // 묵는 중에 옮기는 손님은 칸과 금액을 나눠 적어야 해서 사람 몫
  const ids = Object.keys(S.rooms), off = 8; let end = 0; ids.forEach(r => S.stays[r].forEach(x => { end = Math.max(end, T.day(x[1]) - D0); })); const nc = end + off + 2, cut = off + 1 + f.n(Math.max(1, end)), two = f() < .3;
  const g = draw(S, cut, nc, off, f); p.plans.forEach(x => { C.plans++; const mvd = {}; x.moves.forEach(m => { mvd[m.from + "|" + m.s] = m.to; }); const want = draw(S, cut, nc, off, f, mvd);
    const all = x.moves.map(m => ({ rf: ids.indexOf(m.from), rt: ids.indexOf(m.to), a: T.day(m.s) - D0 + off, z: T.day(m.e) - D0 + off })); C.moves += all.length; all.forEach(m => { C.nights += m.z - m.a; });
    const rng = two ? [[0, cut], [cut, nc]] : [[0, nc]], done = []; if (two && all.some(m => m.a < cut && m.z > cut)) C.cross++;
    rng.forEach(([a, z]) => { const mv = all.map(m => ({ rf: m.rf, rt: m.rt, a: Math.max(m.a, a) - a, z: Math.min(m.z, z) - a })).filter(m => m.a < m.z); if (!mv.length) return; const live = part(g, a, z), keep = copy(live), exp = part(want, a, z); let R;
      try { R = write(keep, mv); } catch (e) { if (/본보기/.test(e.message)) { C.nomodel = (C.nomodel || 0) + 1; return; } bad.push("요청 " + e.message); return; }
      let after; try { after = apply({ live, keep }, R.map(q => Object.assign({ on: "live" }, q))).live; } catch (e) { bad.push("쓰기 " + e.message); return; }
      if (face(after) !== face(exp)) bad.push("쓴 결과가 다름"); const la = lines(after), le = lines(exp), nl = la.filter((q, i) => q !== le[i]).length; if (nl) bad.push("선 " + nl + "곳");
      const sum = s => s.c.flat().reduce((n, q) => n + (typeof q.v === "number" ? q.v : 0), 0); if (sum(after) !== sum(live)) bad.push("금액 합계");
      const cnt = (s, c) => { const o = {}; ids.forEach((r, i) => { const t = S.rooms[r].type; o[t] = (o[t] || 0) + (s.c[i][c].v === "none" ? 1 : 0); }); return o; }, lead = x.moves.find(m => m.lead), ft = S.rooms[lead.from].type, tt = S.rooms[lead.to].type, ln = [T.day(lead.s) - D0 + off - a, T.day(lead.e) - D0 + off - a];
      for (let c = 0; c < z - a; c++) { const p0 = cnt(live, c), p1 = cnt(after, c); Object.keys(p0).forEach(t => { const d = ft !== tt && c >= ln[0] && c < ln[1] ? (t === ft ? 1 : t === tt ? -1 : 0) : 0; if (p1[t] - p0[t] !== d) bad.push("타입별 빈방 수"); }); }
      let back; try { back = apply({ live: after, keep }, undo(keep, after, mv).map(q => Object.assign({ on: "live" }, q))).live; } catch (e) { bad.push("되돌리기 " + e.message); return; } if (face(back) !== face(live)) bad.push("되돌린 뒤 다름"); const lb = lines(back), l0 = lines(live); if (lb.some((q, i) => q !== l0[i])) bad.push("되돌린 뒤 선");
      // 끼어들기: 옮길 칸을 누가 고쳤으면 멈춰야 하고, 상관없는 칸이면 그대로 되고 되돌린 뒤에도 남아야 한다
      const m0 = mv[f.n(mv.length)], hit = copy(live); hit.c[f() < .5 ? m0.rf : m0.rt][m0.a].n += "끼어듦"; if (same(keep, hit, mv)) bad.push("끼어든 것을 못 찾음"); C.busy++;
      const touch = {}; mv.forEach(m => [m.rf, m.rt].forEach(r => { for (let c = m.a; c < m.z; c++) touch[r + "," + c] = 1; })); const r1 = f.n(live.nr), c1 = f.n(live.nc); if (!touch[r1 + "," + c1] && live.c[r1][c1].v === "none") { const h = copy(live); h.c[r1][c1].v = "딴 사람"; if (!same(keep, h, mv)) bad.push("상관없는데 멈춤"); else { const y = apply({ live: h, keep }, R.map(q => Object.assign({ on: "live" }, q))).live, z1 = apply({ live: y, keep }, undo(keep, y, mv).map(q => Object.assign({ on: "live" }, q))).live; if (y.c[r1][c1].v !== "딴 사람" || z1.c[r1][c1].v !== "딴 사람") bad.push("남의 글을 지움"); } }
      // 묶음 가운데 하나가 틀리면 하나도 바뀌지 않는다 · 다른 탭(보관 탭)에는 못 쓴다
      const bk = { live, keep }, b0 = JSON.stringify(bk), R2 = R.map(q => Object.assign({ on: "live" }, q)); R2.splice(f.n(R2.length + 1), 0, f() < .5 ? { on: "live", do: "unmerge", at: [999, 0, 1] } : { on: "keep", do: "unmerge", at: [0, 0, 1] }); let th = 0; try { apply(bk, R2); } catch (e) { th = 1; } if (!th || JSON.stringify(bk) !== b0) bad.push("일부만 바뀜"); C.broke++;
      done.push([live, back]); }); if (done.length === 2) C.half++; });   // 두 파일: 첫 파일만 쓰고 멈춘 경우 = 첫 파일을 되돌리면 처음과 같음(위에서 파일마다 확인)
  if (bad.length) { C.bad++; if (C.bad <= 4) console.error("✗ " + tag + " " + Array.from(new Set(bad)).slice(0, 5).join(" / ")); } }
module.exports = { apply, write, undo, Sheet, merge, face, lines };
if (require.main === module) { const N = +process.argv[2] || 2000, sd0 = (+process.argv[3] || 1) * 1e6, t = Date.now(); for (let i = 0; i < N; i++) { const f = W.rng(sd0 + i), z = W.board(f, { types: [["main", "A", 2, 3 + f.n(5)], ["main", "B", 4, 1 + f.n(4)]], days: 6 + f.n(14), gap: .1 + f() * .3, hole: 3, nmax: 13, fix: .03, dirty: .1, soft: .05 }); if (z) { const x = z[0].stays[z[1].room].find(x => !x[2] && x[0] <= z[1].from && z[1].from < x[1]); if (x[0] >= z[0].today && f() < .9) z[1].from = x[0]; one(z[0], z[1], f, "씨앗 " + (sd0 + i)); } }
  console.log(`tetris-sheet ${N} · 판 ${C.n} · 옮긴 계획 ${C.plans} · 예약 ${C.moves}건 ${C.nights}밤 · 두 파일에 걸침 ${C.cross} · 끼어들기 ${C.busy} · 틀린 묶음 ${C.broke} · 묵는 중(사람 몫) ${C.mid} · 본보기 빈칸 없음 ${C.nomodel || 0} · 틀림 ${C.bad} · ${Math.round((Date.now() - t) / 1000)}초`); process.exit(C.bad ? 1 : 0); }
