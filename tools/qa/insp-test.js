// 인스펙 계산 시험(가짜 항목만). 사용: node insp-test.js <저장소 루트>
const path = require("path"), root = process.argv[2] || ".";
require(path.resolve(root, "web/hk-insp.js"));
const H = globalThis.OPS.HkInsp; let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log("FAIL " + m); } };
// 붙여넣기: 엑셀 표 통째(번호 | 글 | 빈 칸 | 빈 칸 | 번호 | 같은 글 …) + 머리 줄 + 빈 줄
const paste = ["번호\t점검 내역\t점검(O)\t특이 사항\t번호\t점검 내역\t점검(O)\t특이 사항",
  "1\t가짜 손님 물건 유무 (청소 전일 때만 확인)\t\t\t1\t가짜 손님 물건 유무 (청소 전일 때만 확인)", "2\t가짜 현관 전등\t\t\t2\t가짜 현관 전등", "", "3\t가짜 변기 물 내림(물 한 번 내려 보기)\tO",
  "4\t가짜 수건 비치", "5\t가짜 알 수 없는 것", "6\t가짜 현관 전등", "7\t기타 특이 사항"].join("\n");
const C = H.parsePaste(paste);
ok(C.length === 6, "붙여넣기 6줄(머리 · 빈 줄 · 겹친 글 제외): " + C.length);
ok(C[0].t === "가짜 손님 물건 유무" && C[0].sub === "청소 전일 때만 확인" && C[0].when === "pre" && C[0].to === "lost", "청소 전 항목 = 시작 때 · 분실물");
ok(C[1].to === "fm" && C[1].cat === "전기/조명", "전등 = 시설 · 전기");
ok(C[2].to === "fm" && C[2].cat === "수도/배관" && C[2].sub === "물 한 번 내려 보기" && C[2].when === "all", "변기 = 수도, 괄호 설명은 작은 글");
ok(C[3].to === "hk" && C[4].to === "" && C[5].to === "note", "수건 = 키핑 · 모름 = 미정 · 기타 특이 = 글");
ok(H.parsePaste("1. 가짜 하나\n2) 가짜 둘\n③ 가짜 셋").map(x => x.t).join("|") === "가짜 하나|가짜 둘|가짜 셋", "한 칸 붙여넣기 번호 떼기");
// 2026-12-13: 엑셀 · 구글 시트 복사(TSV) — 줄바꿈이 든 칸은 "…"로 감싸 여러 줄에 걸친다. 맨 위 안내 문장 · 양식 줄 · 오른쪽 같은 표
{ const xl = ['"[가짜 안내] 1. 가짜 먼저 할 일 / 2. 가짜 다음 일"\t\t\t\t', '확인날짜: / 몇호: / 점검자: / 청소 [ 전 ] / [ 후 ]\t\t\t\t확인날짜: / 몇호:',
    '\t점검 내역\t점검 (O)\t특이 사항\t\t점검 내역', '1\t가짜 벨 소리\t\t\t1\t가짜 벨 소리',
    '2\t"가짜 샤워 손잡이 흔들림 / \n가짜 유리 패드 유무"\t\t\t2\t"가짜 샤워 손잡이 흔들림 / \n가짜 유리 패드 유무"',
    '3\t"가짜 세탁기 작동 \n(청소 전일 때만 확인)"\t\t\t3\t"가짜 세탁기 작동 \n(청소 전일 때만 확인)"',
    '4\t"가짜 큰 ""따옴표"" 항목"\t\t\t\t'].join('\n');
  const P = H.parsePaste(xl);
  ok(P.length === 4 && P[0].t === '가짜 벨 소리' && P[1].t === '가짜 샤워 손잡이 흔들림 / 가짜 유리 패드 유무' && P[2].t === '가짜 세탁기 작동' && P[2].sub === '청소 전일 때만 확인' && P[2].when === 'pre' && P[3].t === '가짜 큰 "따옴표" 항목',
    '엑셀 복사: 여러 줄 칸 = 한 항목 · 괄호 = 작은 글 · "청소 전" = 시작 때 · 안내 문장 · 양식 줄 · 머리 줄 · 오른쪽 같은 표 빼기: ' + P.map(x => x.t + (x.sub ? '(' + x.sub + ')' : '') + ':' + x.when).join(' | ')); }
// 기준표에 더하기 · 구역 · 저장 검사
let { cfg, added } = H.addItems({}, C);
ok(added === 6 && cfg.items.length === 6 && new Set(cfg.items.map(x => x.id)).size === 6, "항목 6개 · id 겹침 없음");
ok(!H.check(cfg).ok && /구역/.test(H.check(cfg).why), "구역 없으면 저장 못 함");
cfg = H.zoneFrom(cfg, cfg.items[0].id, "현관"); cfg = H.zoneFrom(cfg, cfg.items[2].id, "화장실");
ok(cfg.zones.map(z => z.name).join() === "현관,화장실" && cfg.items.slice(0, 2).every(x => x.z === cfg.zones[0].id) && cfg.items.slice(2).every(x => x.z === cfg.zones[1].id), "여기부터 구역");
cfg = H.zoneFrom(cfg, cfg.items[5].id, "기타");
ok(cfg.zones.length === 3 && cfg.items[4].z === cfg.zones[1].id, "뒤쪽만 새 구역");
ok(!H.check(cfg).ok && /가는 곳/.test(H.check(cfg).why) && H.check(cfg).noTo === 1, "가는 곳 미정 1개 → 저장 못 함");
cfg.items[4].to = "hk"; cfg = H.norm(cfg);
ok(H.check(cfg).ok && !H.ready(cfg), "다 정하면 저장 가능 · 꺼져 있으면 점검 안 뜸");
cfg.on = true; cfg.since = "2026-12-01"; cfg.v = 3; cfg = H.norm(cfg);
ok(H.ready(cfg), "켜면 점검 뜸");
ok(H.addItems(cfg, C).added === 0, "같은 글 다시 붙여도 안 늘어남");
// 항목 고르기
ok(H.itemsFor(cfg, "out").length === 6 && H.itemsFor(cfg, "out", "pre").length === 1 && H.itemsFor(cfg, "out", "main").length === 5, "퇴실 6 = 시작 때 1 + 나머지 5");
cfg.items[3].when = "out"; cfg = H.norm(cfg);
ok(H.itemsFor(cfg, "stay").length === 4 && H.itemsFor(cfg, "stay", "pre").length === 0, "재실 = 모든 청소 항목만(141)");
ok(H.itemsFor(cfg, "only").length === 6, "점검만 = 전부");
cfg.items[4].off = true; cfg = H.norm(cfg);
ok(H.itemsFor(cfg, "out").length === 5, "안 씀 항목 제외");
// 진행 · 도장
const L = H.itemsFor(cfg, "out"), A = {};
ok(H.build(cfg, "out", L, A, 1000) === null && H.progress(cfg, L, A).left === 5, "하나도 안 누르면 저장 값 없음");
L.slice(0, 4).forEach(x => { A[x.id] = { a: "ok" }; });
let P = H.progress(cfg, L, A);
ok(P.n === 4 && !P.done && P.next === cfg.zones[2].id && H.build(cfg, "out", L, A, 1000) === null, "4/5 — 아직");
A[L[1].id] = { a: "bad", ref: "task-1" }; A[L[4].id] = { a: "bad", note: "가짜 메모" };
P = H.progress(cfg, L, A);
const I = H.build(cfg, "out", L, A, 1000);
ok(P.done && I && I.v === 3 && I.n === 5 && I.ok.length === 3 && I.bad.length === 2 && I.bad[0].to === "fm" && I.bad[0].ref === "task-1" && I.bad[1].to === "note" && I.bad[1].note === "가짜 메모", "도장 값");
ok(!JSON.stringify(I).includes("가짜 현관"), "도장에 항목 글 없음(id만)");
const S = { insp: Object.assign({ at: 1000 + 5 * 300, uid: "u1", by: "시험룸메이드" }, I) };
ok(H.ofStamp(S) && H.ofStamp({ insp: { kind: "x" } }) === null && H.ofStamp({}) === null, "도장 읽기");
ok(H.sumTxt(S.insp) === "문제 2건(시설 1 · 글 1)" && H.count(S.insp).fm === 1, "문제 문장");
ok(H.fast(S.insp) === true && H.fast(Object.assign({}, S.insp, { at: 1000 + 5 * 2000 })) === false && H.fast(Object.assign({}, S.insp, { t0: 0 })) === false, "너무 빠른 인스펙");
const X = H.cancelBad(S.insp, L[1].id, { uid: "u1", name: "시험룸메이드" });
ok(X && X.bad[0].x && X.bad[0].x.by === "시험룸메이드" && X.bad.length === 2 && H.sumTxt(X) === "문제 1건(글 1)" && H.cancelBad(X, L[1].id, {}) === null && S.insp.bad[0].x === undefined, "문제 취소 = 표시만(지우지 않음) · 두 번 안 됨 · 원본 그대로");
ok(H.sumTxt(H.cancelBad(X, L[4].id, {})) === "문제 없음", "다 취소하면 문제 없음");
// 인스펙 안 된 방
const rooms = [{ id: "r1" }, { id: "r2" }, { id: "r3" }], D = (roomId, date) => ({ roomId, date, insp: S.insp });
ok(H.overdue(cfg, rooms, [], "2026-12-05") === null, "켠 지 7일 전에는 알리지 않음");
const O = H.overdue(cfg, rooms, [D("r1", "2026-12-08"), D("r2", "2026-12-02"), { roomId: "r3", date: "2026-12-09" }], "2026-12-09");
ok(O && O.map(r => r.id).join() === "r2,r3" && O[0].last === "2026-12-02" && O[1].last === "", "7일 넘은 방 · 점검 없는 방(청소 기록만 있는 방 포함)");
ok(H.overdue(Object.assign({}, cfg, { on: false }), rooms, [], "2026-12-20") === null, "꺼져 있으면 알리지 않음");
// 2026-12-19 대표 지시(인스펙은 퇴실 정비만): 재실 · 전체재실 [청소 완료](done)도 돌봄 기록으로 센다 — 장기 연박 방이 늘 걸리지 않게(원래 결정 문구 "청소 없이 N일")
const O2 = H.overdue(cfg, rooms, [D("r1", "2026-12-08"), D("r2", "2026-12-02"), { roomId: "r2", date: "2026-12-08", done: { at: 1 } }, { roomId: "r3", date: "2026-12-09", start: { at: 1 } }], "2026-12-09");
ok(O2 && O2.map(r => r.id).join() === "r3", "재실 청소 완료(인스펙 없음)도 7일 안이면 빠짐 · 시작만 한 기록은 세지 않음");
ok(H.daysBack("2026-12-03", 7).join() === "2026-12-03,2026-12-02,2026-12-01,2026-11-30,2026-11-29,2026-11-28,2026-11-27", "읽을 날짜 7일");
// 결정 580 · 581 필수 항목: 저절로 O가 되는 길 없음
{ const c = H.norm({ on: true, v: 9, zones: [{ id: "z1", name: "가짜" }], items: [1, 2, 3, 4].map(n => Object.assign({ id: "m" + n, z: "z1", t: "가짜 " + n, to: "hk", when: "all" }, n < 3 ? { must: true } : n === 4 ? { must: "x" } : {})) }), Q = H.itemsFor(c, "out");
  ok(Q.filter(x => x.must).length === 2 && !("must" in Q[2]) && !("must" in Q[3]), "필수 = must:true만 · 일반에는 칸 없음");
  let F = H.fill(Q, {}); ok(!F.m1 && !F.m2 && F.m3.q === 1 && H.build(c, "out", Q, F, 1) === null && /필수 2개/.test(H.blockWhy(c, Q, F)) && H.needRow(Q, F).id === "m1", "한 번에 채우기가 필수를 건드리지 않음 · 저장 값 없음");
  ok(H.build(c, "out", Q, { m1: { a: "ok", q: 1 }, m2: { a: "ok" }, m3: { a: "ok" }, m4: { a: "ok" } }, 1) === null, "필수에 한 번에 채운 표시가 있으면 저장 값 없음");
  F = H.fill(Q, { m1: { a: "ok" }, m2: { a: "bad" } }); const B = H.build(c, "out", Q, F, 1); ok(B && B.all === 2 && B.bad.length === 1 && B.ok.length === 3 && H.blockWhy(c, Q, F) === "", "필수를 고르면 나머지 일반만 채움(all = 일반 수)");
  ok(H.forSave(c, c, {}, "2026-12-28").items.filter(x => x.must).length === 2, "저장해도 필수 칸이 남음"); }
// 이상한 문서
const N = H.norm({ on: 1, days: 999, items: [{ id: "BAD ID", t: "x" }, { id: "a1", t: "  가짜  " , to: "zz", when: "??", z: "없는구역" }, { id: "a1", t: "겹침" }], zones: "x" });
ok(N.items.length === 1 && N.items[0].to === "" && N.items[0].when === "all" && N.items[0].z === "" && N.days === 60 && N.zones.length === 0, "이상한 문서도 안전한 모양으로");
console.log(`결과: ${fail ? "실패 " + fail : "통과"} (${n}개)`); process.exit(fail ? 1 : 0);
