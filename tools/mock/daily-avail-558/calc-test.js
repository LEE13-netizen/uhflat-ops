// node tools/mock/daily-avail-558/calc-test.js — 계산 초안 검산
const { remain, due } = require("./calc.js"), A = require("assert"), c = { n: 5, at: 100 };
const d = (o, q = 1) => Object.assign({ items: { topper: q } }, o), T = (D, R) => remain(c, D, R, "topper").n;
[["적은 뒤 접수 → 줄어듦", T([d({ at: 110 })]), 4],
 ["적기 전에 접수했고 아직 안 나감 → 줄어듦(이미 약속)", T([d({ at: 90 })]), 4],
 ["적기 전에 나감 → 두 번 빼지 않음", T([d({ at: 80, done: { at: 90 } })]), 5],
 ["적기 전에 들고 출발, 적은 뒤 완료 → 두 번 빼지 않음", T([d({ at: 80, go: { at: 95 }, done: { at: 105 } })]), 5],
 ["접수 → 완료로 바뀌어도 그대로", T([d({ at: 110, done: { at: 120 } })]), 4],
 ["취소 → 돌아옴", T([d({ at: 110, cancel: { at: 120 } })]), 5],
 ["못 드림 → 돌아옴", T([d({ at: 110, go: { at: 112 }, fail: { at: 120 } })]), 5],
 ["적기 전에 들고 나갔다가 못 드리고 돌아옴 → 하나 늘어남", T([d({ at: 80, go: { at: 95 }, fail: { at: 120 } })]), 6],
 ["다시 요청(완료 · 불가 칸이 비워짐) → 다시 줄어듦", T([d({ at: 110, done: null, fail: null, go: null })]), 4],
 ["회수 → 늘어남", T([d({ at: 110, done: { at: 120 } })], [{ item: "topper", qty: 1, at: 130 }]), 5],
 ["적기 전 회수 → 두 번 더하지 않음", T([], [{ item: "topper", qty: 1, at: 90 }]), 5],
 ["두 사람이 동시에 마지막 하나 → −1로 드러남", remain({ n: 1, at: 100 }, [d({ at: 110 }), d({ at: 110 })], [], "topper").n, -1],
 ["다른 품목은 안 셈", T([{ at: 110, items: { water: 3 } }]), 5]
].forEach(([n, a, b]) => { A.strictEqual(a, b, n); console.log("ok", n); });
A.strictEqual(remain(null, [], [], "topper"), null); A.deepStrictEqual(remain(c, [d({ at: 110 })], [], "topper"), { n: 4, wait: 1, shelf: 5 }); console.log("ok 안 적은 동 = 숫자 없음 · 다음 날 처음 값 = 창고 수");
{ const D = [{ id: "a", roomId: "m-1", items: { topper: 1 }, at: 80, done: { at: 90 } }, { id: "b", roomId: "m-2", items: { topper: 1 }, at: 80, done: { at: 90 } }, { id: "c", roomId: "m-1", items: { topper: 1 }, at: 110 }], outs = { "m-1": "11:00" };
  A.strictEqual(due(D, [], outs, [], "topper").n, 1); console.log("ok 회수 예정 = 오늘 나가는 방에 이미 나간 것만(연박 · 아직 안 나간 불출은 아님)");
  A.strictEqual(due(D, [], outs, [{ item: "topper", qty: 2 }], "topper").n, 3); console.log("ok 직접 더한 것도 회수 예정에");
  const R = [{ dlv: "a", item: "topper", qty: 1, at: 130 }]; A.strictEqual(due(D, R, outs, [], "topper").n, 0); A.strictEqual(remain(c, D, R, "topper").n, remain(c, D, [], "topper").n + 1); console.log("ok [회수함] = 회수 예정 −1 · 지금 가능 +1"); }
