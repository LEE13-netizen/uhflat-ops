// qa:skip 시계 옮기기(2026-12-31 대표 결정 621 = 가 — 오후 3시 뒤에만 실패하는 시험이 배포를 막은 뒤). 시험 파일은 고치지 않고 이 파일을 먼저 싣는다:
//   QA_AT=2026-12-31T23:50:00+09:00 NODE_OPTIONS="--require $PWD/tools/qa/clock-at.js" node tools/qa/insp-test.js .
//   → 그 시각에 시험을 시작한 것처럼 돈다(시계는 그 뒤로 흐름). node · vm 안 · 시험이 여는 브라우저 화면의 Date를 모두 옮긴다.
//   시험이 page.clock.install 등으로 스스로 시각을 정하면 그것이 먼저다. QA_AT이 없으면 아무것도 안 함. 여러 시각을 한꺼번에 = tools/qa/clock-times.sh
if (process.env.QA_AT) {
  const at = Date.parse(process.env.QA_AT); if (!(at > 0)) { console.error('clock-at: QA_AT을 읽지 못함 — ' + process.env.QA_AT); process.exit(3); }
  const off = +process.env.QA_AT_OFF || at - Date.now(); process.env.QA_AT_OFF = String(off);   // 시험이 띄운 자식 node도 같은 시계(다시 0부터 시작하지 않게)
  const src = `(() => { const R = Date; if (R.__qaAt) return; class D extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + ${off}); } static now() { return R.now() + ${off}; } }
    Object.defineProperty(D, 'name', { value: 'Date' }); Object.defineProperty(D, '__qaAt', { value: true }); globalThis.Date = new Proxy(D, { apply: () => new D().toString() }); })()`;
  const vm = require('vm'); vm.runInThisContext(src);
  const cc = vm.createContext; vm.createContext = (o, ...r) => { const own = o && o.Date; const c = cc(o, ...r); if (!own) vm.runInContext(src, c); return c; };   // Date를 넘겨받은 vm은 그 Date 그대로
  vm.runInNewContext = (code, o, opt) => vm.runInContext(code, vm.createContext(o || {}), opt);
  const M = require('module'), load = M._load; let pw = null;
  M._load = function (id, ...r) {   // playwright를 부를 때만 — 브라우저가 여는 모든 창에 같은 시계를 먼저 넣는다
    const m = load.call(this, id, ...r); if (!/^playwright(-core)?$/.test(id) || pw === m) return m; pw = m;
    for (const k of ['chromium', 'webkit', 'firefox']) { const t = m[k]; if (!t || !t.launch) continue; const wrap = b => { const nc = b.newContext.bind(b); b.newContext = async o => { const c = await nc(o); await c.addInitScript(src); return c; }; b.newPage = async o => { const c = await b.newContext(o), p = await c.newPage(); p.once('close', () => c.close().catch(() => {})); return p; }; return b; };
      const l = t.launch.bind(t); t.launch = async o => wrap(await l(o)); }
    return m;
  };
}
