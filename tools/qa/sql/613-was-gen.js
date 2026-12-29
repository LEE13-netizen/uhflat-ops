// 613: 화면 저장 함수(js/svc.js)가 실제로 보내는 저장을 그대로 뽑아 SQL 시험에 넣는다(손으로 적은 흉내가 아님). 쓰는 곳: 613-was-local.sh
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.resolve(__dirname, '../../..');
const c = { console, JSON, Math, setTimeout, clearTimeout }; let now = Date.now() - 3 * 36e5; class Dt extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return (now += 1000); } } c.Date = Dt; c.window = c; c.globalThis = c; vm.createContext(c);
for (const f of ['js/model.js', 'js/store.js', 'js/core.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
const O = c.OPS, V = O.Svc, B = O.Store.makeLocalBackend((m => ({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }))({})); O.CTX.propertyId = 'SEOCHO'; O.Store.useBackend(B);
const out = []; let who = '', step = ''; const mi = B.mergeIf.bind(B), mg = B.merge.bind(B);
let inIf = 0; B.mergeIf = async (col, k, p, e) => { out.push({ who, step, k, p, e }); inIf = 1; try { return await mi(col, k, p, e); } finally { inIf = 0; } }; B.merge = async (col, k, p) => { if (!inIf) out.push({ who, step, k, p, e: null }); return mg(col, k, p); };
const D = process.argv[2], R = { fo: 'FO', hk: 'HK', hm: 'HK', hkh: 'HK', pin: 'HK' }, act = w => ({ role: R[w], name: w === 'pin' ? '' : 't.' + w, uid: w }), ln = (k, n) => ({ kind: k, rtype: 'A', ln: { mode: 'edit', large: n, small: n } });
(async () => { const X = ['hk', 'hm', 'hkh', 'fo', 'pin'];
  for (let i = 0; i < X.length; i++) { const w = X[i], no = '970' + (i + 1), r = 'main-' + no, k = V.sid(D, r), g = () => B.get('roomSvc', k), go = async (x, s, f) => { who = x; step = s; await f(act(x), await g()); };
    V.left = () => false; V.outNow = () => false;
    await go(w, '재실 시작', (a, d) => V.start(D, r, d, a)); await go(w, '재실 완료', (a, d) => V.done(D, r, d, a, 0, 0, ln('재실청소', 2))); out.push({ who: '', step: '예약표 퇴실', k: r, p: {}, e: null }); V.outNow = () => true;
    await go('fo', '퇴실 완료', (a, d) => V.checkout(D, r, d, a, { no, b: 'main' })); await go('fo', '퇴실 완료 취소', (a, d) => V.undoCheckout(D, r, d, a)); await go('fo', '퇴실 완료(다시)', (a, d) => V.checkout(D, r, d, a, { no, b: 'main' }));
    await go(w, '★ 퇴실 정비 시작(옛 기록 옮김)', (a, d) => V.start(D, r, d, a)); await go(w, '청소 끝', (a, d) => V.cleaned(D, r, d, a, ln('객실청소', 5))); await go('hkh', '입실 가능', (a, d) => V.done(D, r, d, a, 0, 0, ln('객실청소', 5)));
    await go('fo', '입실', (a, d) => V.checkin(D, r, d, a)); await go('fo', '룸체인지로 비움', (a, d) => V.roomChg(D, r, d, a, 'main-9799', 'mind', true)); V.left = () => true;
    await go(w, '★ 또 정비 시작(이어 붙임)', (a, d) => V.start(D, r, d, a)); await go(w, '청소 끝', (a, d) => V.cleaned(D, r, d, a, ln('객실청소', 3))); await go('hkh', '입실 가능', (a, d) => V.done(D, r, d, a, 0, 0, ln('객실청소', 3))); }
  process.stdout.write(JSON.stringify(out)); })().catch(e => { console.error(e); process.exit(1); });
