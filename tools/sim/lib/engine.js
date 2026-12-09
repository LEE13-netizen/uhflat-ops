/* 가상 시계 + 실제 엔진(js/model.js · core.js · svc.js · desk.js) 불러오기.
   화면(js/app.js)은 불러오지 않는다 — 화면에만 있는 규칙(근무 마감 · 인수인계 · 예약표 확인 창 등)은 ui-sim.js가 본다. */
process.env.TZ = "Asia/Seoul";
const vm = require("vm"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");

// 시간순 사건 줄(이진 힙). 같은 시각이면 넣은 순서대로 → 같은 seed면 같은 순서
function makeSched(t0) {
  let NOW = t0, seq = 0; const h = [];
  const less = (a, b) => a.t < b.t || (a.t === b.t && a.k < b.k);
  const up = i => { while (i) { const p = (i - 1) >> 1; if (!less(h[i], h[p])) break; [h[i], h[p]] = [h[p], h[i]]; i = p; } };
  const down = i => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && less(h[l], h[m])) m = l; if (r < h.length && less(h[r], h[m])) m = r; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } };
  return {
    now: () => NOW,
    at(t, fn) { h.push({ t: Math.max(t, NOW), k: seq++, fn }); up(h.length - 1); },
    size: () => h.length,
    // 끝 시각까지 사건을 하나씩 실행. 각 사건 뒤에 엔진의 await 이어짐(마이크로태스크)을 다 흘려보낸다
    async run(until, onErr) {
      while (h.length && h[0].t <= until) {
        const e = h[0]; const last = h.pop(); if (h.length) { h[0] = last; down(0); }
        NOW = e.t;
        try { const r = e.fn(); if (r && r.catch) r.catch(onErr || (() => {})); } catch (x) { if (onErr) onErr(x); }
        await new Promise(r => setImmediate(r));
      }
      NOW = Math.max(NOW, until);
    }
  };
}

function loadEngine(sched, Store) {
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [sched.now()])); } static now() { return sched.now(); } }
  const ctx = { console, Date: FakeDate, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Promise, Error, RegExp, parseInt, parseFloat, isNaN, isFinite, Intl, encodeURIComponent, decodeURIComponent };
  ctx.globalThis = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  ["js/model.js", "js/core.js", "js/svc.js", "js/desk.js"].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }));
  ctx.OPS.Store = Store;
  return ctx.OPS;
}
module.exports = { makeSched, loadEngine, ROOT };
