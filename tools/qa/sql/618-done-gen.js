// 618: 화면 저장 함수(js/svc.js)가 실제로 보내는 저장을 그대로 뽑아 SQL 시험에 넣는다. 쓰는 곳: 618-done-local.sh
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.resolve(__dirname, '../../..');
const c = { console, JSON, Math, setTimeout, clearTimeout }; let now = Date.now() - 3 * 36e5; class Dt extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return (now += 1000); } } c.Date = Dt; c.window = c; c.globalThis = c; vm.createContext(c);
for (const f of ['js/model.js', 'js/store.js', 'js/core.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
const O = c.OPS, V = O.Svc, B = O.Store.makeLocalBackend((m => ({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }))({})); O.CTX.propertyId = 'SEOCHO'; O.Store.useBackend(B); V.left = V.outNow = () => false;
const out = []; let who = '', step = '', inIf = 0; const mi = B.mergeIf.bind(B), mg = B.merge.bind(B), D = process.argv[2], r = 'main-9701', k = V.sid(D, r), g = () => B.get('roomSvc', k);
B.mergeIf = async (col, id, p, e) => { out.push({ who, step, k: id, p, e }); inIf = 1; try { return await mi(col, id, p, e); } finally { inIf = 0; } }; B.merge = async (col, id, p) => { if (!inIf) out.push({ who, step, k: id, p, e: null }); return mg(col, id, p); };
const act = w => ({ role: w === 'fo' ? 'FO' : 'HK', name: 't.' + w, uid: w }), ln = n => ({ kind: '재실청소', rtype: 'A', ln: { mode: 'edit', large: n, small: n } }), rq = { from: '15:00', to: '16:00', kinds: ['정비'] };
(async () => { const go = async (x, s, f) => { who = x; step = s; const d = await g(); await f(act(x), d); };
  await go('hkh', '재실 완료', (a, d) => V.done(D, r, d, a, 0, 0, ln(2)));
  out.push({ who: 'fo', step: '✗ 안 끝난 줄 알고 저장(늦은 화면)', k, p: { reply: { type: 'refuse', uid: 'fo' } }, e: { done: null }, no: 1 });
  await go('fo', '다시 청소 요청', (a, d) => V.request(D, r, d, a, rq, true)); await go('fo', '요청 지우기 → 앞 완료가 제자리', (a, d) => V.clearReply(D, r, d, a)); await go('fo', '다시 청소 요청(또)', (a, d) => V.request(D, r, d, a, rq, true)); await go('hkh', '재실 시작', (a, d) => V.start(D, r, d, a)); await go('hkh', '두 번째 완료', (a, d) => V.done(D, r, d, a, 0, 0, ln(5)));
  /* 되돌린 것도 감사 기록에 남는지는 SQL 쪽에서 확인 */
  await go('fo', '세 번째 요청', (a, d) => V.request(D, r, d, a, rq, true)); await go('hkh', '세 번째 완료', (a, d) => V.done(D, r, d, a, 0, 0, ln(3))); process.stdout.write(JSON.stringify(out)); })().catch(e => { console.error(e); process.exit(1); });
