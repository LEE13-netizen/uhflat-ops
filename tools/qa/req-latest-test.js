// 2026-12-18 대표 결정 197 = 가(DB 규칙 0060): 재실 요청 시간 = OPS 값과 청소표 값 중 더 나중에 바뀐 쪽(OPS.Svc.reqPick)
//   + 서버 · 파일 올리기 쪽 requestsAt 찍기는 0060 SQL · js/app.js가 하고, 여기서는 "보일 쪽 고르기" 규칙만 본다. 가짜 값만.
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = process.argv[2];
const ctx = { console, Date, Math, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const pick = ctx.OPS.Svc.reqPick;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const q = { from: '13:00', to: '15:00' }, ops = at => ({ reply: { type: 'time', window: '10:00~12:00', at } });
ok(pick(null, q, 5) === 'sheet' && pick({}, q, 0) === 'sheet', 'OPS 요청이 없으면 청소표(지금과 같음)');
ok(pick(ops(1000), q, 2000) === 'sheet', '청소표 시간이 OPS 저장보다 나중에 바뀜 → 청소표');
ok(pick(ops(3000), q, 2000) === 'ops', 'OPS가 더 나중에 고침 → OPS');
ok(pick(ops(2000), q, 2000) === 'ops', '같은 시각이면 OPS(사람이 넣은 값 먼저)');
ok(pick(ops(1000), q, undefined) === 'ops' && pick(ops(1000), q, 0) === 'ops', '청소표 쪽 시각이 없음(0060 전 자료 · 예전 파일 올리기) = 더 오래된 것 → OPS(적용한 날 표시가 뒤집히지 않음, Ops 10기 확인)');
ok(pick(ops(1000), undefined, 2000) === 'ops', '청소표에서 시간을 지움(시각만 찍힘 · 값 없음) + OPS 값 있음 → OPS(지운 것은 요청 취소가 아님)');
ok(pick(Object.assign(ops(1000), { done: { at: 1500 } }), q, 2000) === 'ops', '청소 완료한 방은 OPS 그대로');
ok(pick({ reply: { type: 'refuse', at: 1000 } }, q, 2000) === 'sheet', 'OPS "청소 X" 뒤에 청소표에 시간이 새로 적힘 → 청소표(더 나중)');
// 화면 연결(js/app.js autoReq): 고른 결과를 쓰는 곳이 있는지, 저장은 하지 않는지
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), ar = app.slice(app.indexOf('function autoReq(rows)'), app.indexOf('const autoChip'));
ok(/OPS\.Svc\.reqPick\(x\.s, req\[x\.id\], reqAt\[x\.id\]\) === "sheet"/.test(ar) && /auto: "sheetNewer"/.test(ar) && !/Store\.|saveDay|OPS\.Svc\.(req|write)\(/.test(ar), 'autoReq: 청소표가 더 나중이면 보여 줄 때만 바꿈(저장 없음) · 꼬리표 "청소표(나중에 바뀜)"');
ok(/requestsAt: rqAt, memoFlag: c\.memoFlag \|\| \{\}/.test(app), '파일 올리기: 요청 시간이 바뀐 방은 requestsAt을 찍고, 메모 있음은 파일 값 그대로');
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
