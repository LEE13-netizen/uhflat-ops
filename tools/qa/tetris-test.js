/* 방 찾기 · 연쇄 이동 계산(js/tetris.js) 시험 — 가짜 자료만. 설계 docs/테트리스-595-설계.md */
const path = require("path"); global.OPS = {}; require(path.join(__dirname, "../../js/tetris.js"));
const T = global.OPS.Tetris; let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.error("  ✗ " + m); } };
const D = k => T.iso(T.day("2027-01-01") + k), TODAY = D(0);
const room = (type, cap, b) => ({ b: b || "main", type: type || "A", cap: cap || 2 });
const mk = (rooms, stays) => ({ today: TODAY, to: D(80), rooms, stays });

{ // 1. 남은 박수가 통째로 비는 방만 · 같은 타입만 · 딱 맞는 자리 먼저
  const S = mk({ r1: room(), r2: room(), r3: room(), r4: room("B", 4), r5: room("C", 1) }, {
    r1: [[D(-1), D(5)]], r2: [[D(3), D(4)]], r3: [[D(-2), D(0)], [D(5), D(7)]], r4: [], r5: [] });
  const f = T.find(S, { room: "r1", from: D(0) });
  ok(f.nights === 5 && f.to === D(5), "남은 박수 5박");
  ok(f.fit.map(x => x.room).join() === "r3", "3박째 예약이 있는 방 · 다른 타입(더 큰 방도)은 뺌: " + f.fit.map(x => x.room));
}
{ // 2. 하루라도 겹치면 안 됨, 퇴실일 = 입실일은 됨
  const S = mk({ r1: room(), r2: room(), r3: room() }, { r1: [[D(0), D(3)]], r2: [[D(2), D(5)]], r3: [[D(3), D(5)]] });
  ok(T.find(S, { room: "r1", from: D(0) }).fit.map(x => x.room).join() === "r3", "퇴실일과 입실일이 같은 날은 겹침이 아님");
}
{ // 3. 못 쓰는 방 · 청소 상태
  const S = mk({ r1: room(), r2: room(), r3: room(), r4: room(), r5: room() }, { r1: [[D(-1), D(2)]], r2: [], r3: [], r4: [], r5: [] });
  S.block = { r2: "판매 중지" }; S.ready = { r3: "cleaning", r4: "insp", r5: "dueout" };
  const f = T.find(S, { room: "r1", from: D(0) });
  ok(f.fit.length === 0, "청소 안 끝난 방은 바로 들어갈 방이 아님");
  ok(f.clean.map(x => x.room).join() === "r4,r3,r5", "먼저 청소하면 되는 방 = 인스펙 대기 → 청소 중 → 퇴실 전: " + f.clean.map(x => x.room));
  ok(T.find(S, { room: "r1", from: D(1) }).fit.length === 3, "내일부터 옮기면 오늘 청소 상태는 안 봄");
}
{ // 4. 한 건 옮겨 자리 만들기 + 고칠 순서(빈자리로 가는 것 먼저)
  const S = mk({ r1: room(), r2: room(), r3: room() }, { r1: [[D(-1), D(5)]], r2: [[D(2), D(4)]], r3: [[D(-3), D(1)], [D(4), D(9)]] });
  const p = T.plan(S, { room: "r1", from: D(0) });
  ok(p.plans.length >= 1 && p.plans[0].moves.length === 2, "다른 예약 1건 + 손님");
  ok(p.plans[0].steps[0].from === "r2" && p.plans[0].steps[0].to === "r3" && p.plans[0].steps[1].to === "r2", "순서: r2 예약을 먼저 비움");
  ok(T.verify(S, p.plans[0]).ok, "따로 검사");
}
{ // 5. 투숙 중 · 고정 · 장박 · 표기 칸은 옮기지 않음(같은 자리의 보통 예약은 옮겨짐)
  const R = { r1: room(), r2: room(), r3: room() }, go = (st, x) => T.plan(Object.assign(mk(R, { r1: [[D(-1), D(5)]], r2: st, r3: [[D(-1), D(1)]] }), x), { room: "r1", from: D(0) }).plans.length;
  ok(go([[D(2), D(4)]], {}) === 1, "보통 예약은 옮김");
  [["투숙 중", [[D(-1), D(1)], [D(1), D(2), 1]], {}], ["표기 칸", [[D(2), D(4), 1]], {}], ["고정", [[D(2), D(4)]], { fixed: { ["r2|" + D(2)]: 1 } }], ["장박", [[D(2), D(30)]], {}]].forEach(([t, st, x]) => ok(go(st, x) === 0, t + "은 그대로"));
  const T0 = x => T.plan(Object.assign(mk(R, { r1: [[D(-1), D(3)]], r2: [[D(0), D(2)]], r3: [[D(2), D(4), 1]] }), x), { room: "r1", from: D(0) }).plans.length;
  ok(T0({}) === 1 && T0({ inn: { r2: 1 } }) === 0, "오늘 입실: 입실 전이면 옮기고, 입실이 끝났으면 그대로");
}
{ // 6. 답이 없으면 없다고 하고 가까운 대안
  const S = mk({ r1: room(), r2: room(), r3: room() }, { r1: [[D(-1), D(5)]], r2: [[D(4), D(30)]], r3: [[D(-1), D(3)]] });
  S.ready = {};
  const p = T.plan(S, { room: "r1", from: D(0) });
  ok(!p.plans.length && p.done, "답 없음을 끝까지 보고 말함");
  ok(p.near[0].room === "r2" && p.near[0].nights === 4 && p.near[0].short === 1, "하루 모자란 방");
  ok(p.split && p.split.a === "r2" && p.split.b === "r3", "중간에 한 번 옮기는 길");
}
{ // 7. 서로 맞바꾸는 경우 = 두 칸 함께
  const S = mk({ r1: room(), r2: room() }, { r1: [[D(2), D(5)]], r2: [[D(2), D(5)]] });
  const p = T.plan(S, { room: "r1", from: D(2), oldOk: true });
  ok(p.plans.length === 1 && p.plans[0].steps.every(s => s.swap), "맞바꾸기 표시");
  ok(!T.plan(S, { room: "r1", from: D(2) }).plans.length, "원래 방을 못 쓰면(하자) 맞바꾸지 않음");
}
{ // 8. 자료 끝을 넘는 투숙은 확인 못 함
  const S = mk({ r1: room(), r2: room() }, { r1: [[D(70), D(90)]], r2: [] });
  ok(T.find(S, { room: "r1", from: D(70) }).beyond === true, "자료 범위 밖");
}
{ // 8-1. 같은 타입 안에서만(2026-12-29 대표) · 직접 적은 호수의 경고 까닭(결정 600)
  const S = mk({ r1: room("A"), r2: room("B", 4), r3: room("A", 2, "annex"), r4: room(" "), r5: room("A ") }, { r1: [[D(-1), D(2)]], r2: [], r3: [], r4: [], r5: [[D(0), D(1)]] }), p = T.plan(S, { room: "r1", from: D(0) });
  ok(!p.fit.length && !p.plans.length && p.peers === 1 && p.unknown === 1 && p.full.join() === D(0), "다른 타입 · 다른 동 · 타입 모르는 방은 비어 있어도 권하지 않음, 꽉 찬 밤 = 까닭"); ok(!p.near.length && !p.split, "나눠 옮기기도 같은 타입만");
  ok(["r2", "r3", "r4", "r5"].map(r => T.kind(S, "r1", r).why).join() === "type,type,unknown," && T.kind(S, "r2", "r1").why === "small", "경고 까닭: 다른 타입 · 모름 · 없음(공백만 다름) · 더 작은 방");
  ok(!T.verify(S, { moves: [{ from: "r1", to: "r2", s: D(0), e: D(2), lead: true }] }).ok, "검사기: 손님 본인도 같은 타입만");
}
{ // 8-2. 검사기가 실제로 잡는지
  const S = mk({ r1: room(), r2: room() }, { r1: [[D(1), D(3)]], r2: [[D(2), D(4)]] });
  const v = T.verify(S, { moves: [{ from: "r1", to: "r2", s: D(1), e: D(3) }] }); ok(!v.ok && v.clash.length === 1, "겹치는 계획은 거절");
  ok(!T.verify(S, { moves: [{ from: "r1", to: "r2", s: D(0), e: D(3) }] }).ok, "없는 예약을 옮기는 계획은 거절");
}
{ // 8-3. 특이사항 칸(예약표 분홍 — 2026-12-29 대표): 맨 아래 + 꼬리표, 옮길 자리로는 쓰지 않음
  const S = mk({ r1: room(), r2: room(), r3: room() }, { r1: [[D(-1), D(3)]], r2: [], r3: [] }); S.soft = { r2: [[D(1), D(2)]] };
  let f = T.find(S, { room: "r1", from: D(0) }).fit; ok(f.length === 2 && f[0].room === "r3" && !f[0].note && f[1].room === "r2" && f[1].note, "특이사항 방은 맨 아래");
  S.stays.r3 = [[D(1), D(4)]]; const p = T.plan(S, { room: "r1", from: D(0) }); ok(p.fit.length === 1 && p.fit[0].note && !p.plans.length, "특이사항 방만 남아도 다른 예약을 그리로 옮기지 않음");
  S.rooms.r4 = room(); S.stays.r3 = [[D(1), D(2)]]; S.stays.r4 = [[D(2), D(4)]]; S.soft.r3 = [[D(1), D(2)]]; ok(!T.plan(S, { room: "r1", from: D(0) }).plans.some(x => x.moves.some(m => m.from === "r3" || (m.to === "r2" && m.s < D(2) && m.e > D(1)))), "특이사항이 붙은 예약은 저절로 옮기지 않음");
  ok(!T.verify(S, { moves: [{ from: "r3", to: "r4", s: D(1), e: D(2) }] }).ok, "검사기도 거절");
}
{ // 8-4. 대량 시험이 찾은 것(2026-12-29): 한 예약이 둘과 맞바꿀 때 묶음에서 하나가 빠져, 적힌 순서대로 고치면 겹쳤다
  const S = mk({ r0: room(), r1: room() }, { r0: [[D(-1), D(3)]], r1: [[D(1), D(2)], [D(2), D(3)]] }), p = T.plan(S, { room: "r0", from: D(0), oldOk: true });
  ok(p.plans.length === 1 && p.plans[0].steps.length === 3 && p.plans[0].steps.every(x => x.swap && x.ring === 1), "셋을 한 묶음으로"); ok(T.replay(S, p.plans[0]).ok, "순서대로 고쳐도 겹치지 않고 되돌리면 처음과 같음");
}
{ // 9. 작은 문제 3,000개를 전수로 푼 답과 비교(가장 적은 건수가 맞는지 · 답 없음이 맞는지)
  let seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % k;
  const brute = (S, rq) => { // 옮길 수 있는 예약마다 갈 방을 모두 시도
    const L = []; Object.keys(S.stays).forEach(r => S.stays[r].forEach(x => L.push({ r, s: T.day(x[0]), e: T.day(x[1]) })));
    const t0 = T.day(TODAY), g = L.find(x => x.r === rq.room && x.s <= T.day(rq.from) && x.e > T.day(rq.from)), RS = Object.keys(S.rooms), fr = T.day(rq.from); let best = 99;
    const fixed = L.filter(x => x !== g && x.s < t0), mv = L.filter(x => x !== g && x.s >= t0);
    const place = [], hit = (r, s, e) => place.some(p => p.r === r && p.s < e && s < p.e); fixed.forEach(x => place.push(x));
    if (g.s < fr) place.push({ r: g.r, s: g.s, e: fr }); place.push({ r: g.r, s: fr, e: 1e9 });   // 원래 방은 못 씀(하자)
    const go = (i, c) => { if (c >= best) return; if (i === mv.length) { best = c; return; } const x = mv[i];
      [x.r].concat(RS.filter(r => r !== x.r)).forEach(r => { if (hit(r, x.s, x.e) && !(r === g.r && r === x.r && !place.some(p => p.r === r && p.e !== 1e9 && p.s < x.e && x.s < p.e))) return; place.push({ r, s: x.s, e: x.e }); go(i + 1, c + (r !== x.r)); place.pop(); }); };
    RS.forEach(r => { if (r === g.r || hit(r, fr, g.e)) return; place.push({ r, s: fr, e: g.e }); go(0, 0); place.pop(); });
    return best; };
  let hitN = 0, none = 0, maxk = 0; const cnt = {};
  for (let q = 0; q < 3000; q++) {
    const R = {}, st = {}; for (let i = 0; i < 4 + (q % 3 === 0); i++) { R["r" + i] = room(); st["r" + i] = []; let d = i ? rnd(4) - 1 : -1; for (let k = 0; k < 4; k++) { const l = 1 + rnd(q % 2 ? 3 : 4); if (d < 7) st["r" + i].push([D(d), D(d + l)]); d += l + (rnd(3) ? 0 : 1 + rnd(2)); } }
    if (T.day(st.r0[0][1]) <= T.day(TODAY)) st.r0[0][1] = D(2), st.r0 = st.r0.slice(0, 1);
    const S = mk(R, st), rq = { room: "r0", from: D(0), max: 9, ms: 5000 }, p = T.plan(S, rq), b = brute(S, rq), k = p.fit.length ? 0 : p.plans.length ? p.plans[0].moves.length - 1 : 99;
    ok(k === b, "문제 " + q + ": 계산 " + k + " · 전수 " + b); cnt[b] = (cnt[b] || 0) + 1; if (b === 99) none++; else { hitN++; maxk = Math.max(maxk, b); }
    p.plans.forEach(x => ok(T.verify(S, x).ok, "문제 " + q + " 겹침 0"));
  }
  console.log("  전수 비교 3,000문제: 답 있음 " + hitN + " · 없음 " + none + " · 가장 많이 옮긴 답 " + maxk + "건 · 건수별 " + JSON.stringify(cnt));
}
{ // 2026-06-09 대표 "가장 합리적인 방향으로": 비워 줄 예약은 이미 고치는 방부터, 그다음 빈틈이 적은 방(길게 빈 방은 남긴다)
  const ty = { b: "main", type: "A", cap: 2 }, R = {}; ["a1", "a2", "a3", "a4"].forEach(r => { R[r] = ty; }); const st = { a1: [["2026-06-05", "2026-06-09"], ["2026-06-11", "2026-06-13"], ["2026-08-29", "2026-09-01"]], a2: [["2026-06-08", "2026-06-24"], ["2026-06-26", "2026-06-27"]], a3: [["2026-06-06", "2026-06-09"], ["2026-06-11", "2026-06-13"], ["2026-06-26", "2026-06-27"]], a4: [["2026-06-08", "2026-06-13"], ["2026-06-16", "2026-06-21"], ["2026-06-21", "2026-06-26"]] };
  const S = { today: "2026-06-08", to: "2026-09-09", rooms: R, stays: st }, p = T.plan(S, { room: "a2", from: "2026-06-08", oldOk: true }), q = p.plans[0] || { moves: [] }; ok(q.to === "a4" && q.rooms === 2 && q.moves.every(m => ["a2", "a4"].includes(m.to)), "두 방끼리만 바꿈(다른 두 방은 안 건드림)");
  const p2 = T.plan(S, { room: "a2", from: "2026-06-08", oldOk: false }); ok(p2.plans.every(x => x.moves.every(m => m.to !== "a2")), "하자 방에는 넣지 않음");
  const f = T.plan({ today: "2026-06-08", to: "2026-09-09", rooms: R, stays: { a2: [["2026-06-08", "2026-06-11"]], a3: [["2026-06-11", "2026-06-13"]], a1: [], a4: [["2026-07-01", "2026-07-03"]] } }, { room: "a2", from: "2026-06-08", oldOk: true }); ok(f.fit[0].room === "a3", "바로 되는 방: 길게 빈 방보다 딱 맞는 방 먼저");
}
{ // 진행 체크(2026-12-29 시뮬레이션에서 찾음)
  // 진행 체크: 맞바꾼 예약이 더 길어도 · 날짜가 같으면 모름
  const A = { a: [["2026-06-08", "2026-06-10"]], b: [["2026-06-08", "2026-06-13"]] }, K = T.mark(A, [{ from: "a", to: "b", s: "2026-06-08", e: "2026-06-10", lead: true }, { from: "b", to: "a", s: "2026-06-08", e: "2026-06-13" }]), Z = { a: A.b, b: A.a };
  ok(K.every(m => !T.moved(m, A[m.to], A[m.from]) && T.moved(m, Z[m.to], Z[m.from])), "맞바꾼 예약이 더 길어도 체크"); const E = { a: A.a, b: A.a }; ok(T.mark(E, [{ from: "a", to: "b", s: "2026-06-08", e: "2026-06-10", lead: true }, { from: "b", to: "a", s: "2026-06-08", e: "2026-06-10" }]).every(m => m.see === ""), "날짜가 같은 맞바꾸기는 모름으로"); }
console.log("tetris-test: " + (n - bad) + "/" + n + (bad ? " 실패" : " 통과")); process.exit(bad ? 1 : 0);
