// qa:skip 시계 옮기기(2026-12-31 대표 결정 621 = 가 — 오후 3시 뒤에만 실패하는 시험이 배포를 막은 뒤). node · vm 안 · 자식 node · 시험이 여는 브라우저 화면의 Date를 모두 옮긴다(시계는 그 뒤로 흐름)
//   ① 밖에서: QA_AT=2026-12-31T23:50:00+09:00 NODE_OPTIONS="--require $PWD/tools/qa/clock-at.js" node tools/qa/insp-test.js .   → 그 시각에 시작한 것처럼. 여러 시각 = tools/qa/clock-times.sh
//   ② 시험이 스스로 정함(맨 앞, playwright를 부르기 전): require((process.env.QA_DIR || __dirname) + '/clock-at.js').pin('2026-12-29T14:00:00+09:00');   → ①보다 먼저
//   시험이 page.clock.install 등으로 화면 시각을 정하면 그 화면은 그것이 먼저다. 둘 다 없으면 아무것도 안 함
const vm = require('vm'), M = require('module'), Real = Date; let off = null, src = '';
const make = () => `(() => { const R = globalThis.__qaDate || Date; Object.defineProperty(globalThis, '__qaDate', { value: R, configurable: true }); class D extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + ${off}); } static now() { return R.now() + ${off}; } }
    Object.defineProperty(D, 'name', { value: 'Date' }); globalThis.Date = new Proxy(D, { apply: () => new D().toString() }); })()`;
const wrapB = b => { const nc = b.newContext.bind(b); b.newContext = async o => { const c = await nc(o); await c.addInitScript(src); return c; };
  b.newPage = async o => { const c = await b.newContext(o), p = await c.newPage(); p.once('close', () => c.close().catch(() => {})); return p; }; return b; };
function hook() {
  const cc = vm.createContext; vm.createContext = (o, ...r) => { const own = o && o.Date; const c = cc(o, ...r); if (!own) vm.runInContext(src, c); return c; };   // Date를 넘겨받은 vm은 그 Date 그대로
  vm.runInNewContext = (code, o, opt) => vm.runInContext(code, vm.createContext(o || {}), opt);
  const load = M._load; let pw = null;
  M._load = function (id, ...r) {   // playwright를 부를 때만 — 브라우저가 여는 모든 창에 같은 시계를 먼저 넣는다
    const m = load.call(this, id, ...r); if (!/^playwright(-core)?$/.test(id) || pw === m) return m; pw = m;
    for (const k of ['chromium', 'webkit', 'firefox']) { const t = m[k]; if (t && t.launch) { const l = t.launch.bind(t); t.launch = async o => wrapB(await l(o)); } }
    return m;
  };
}
function set(o) { const first = off === null; off = o; src = make(); vm.runInThisContext(src); if (first) hook();
  process.env.QA_AT_OFF = String(off); if (!(process.env.NODE_OPTIONS || '').includes('clock-at.js')) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ''} --require "${__filename}"`.trim(); }   // 시험이 띄운 자식 node도 같은 시계
const parse = s => { const t = Real.parse(s); if (!(t > 0)) { console.error('clock-at: 시각을 읽지 못함 — ' + s); process.exit(3); } return t; };
exports.pin = s => set(parse(s) - Real.now());
if (process.env.QA_AT_OFF) set(+process.env.QA_AT_OFF); else if (process.env.QA_AT) set(parse(process.env.QA_AT) - Real.now());
