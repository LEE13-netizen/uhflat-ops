// 직원 한 명의 화면 = 실제 js/*.js · web/*.js · js/app.js를 node vm 안에서 그대로 돌린다(저장소 파일은 고치지 않음).
//   화면(DOM)은 linkedom, 시계 · 타이머는 가짜(world.now). 안쪽 함수는 app.js 끝에 읽기용 고리(window.__A)만 붙여 꺼낸다.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../../../..');

const { parseHTML } = require('linkedom');
const FILES = ["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","settle/bld.js","settle/sheet-mode.js","settle/notes.js","web/settle-notes.js","js/sales.js","web/roommix.js","web/plan-seocho.js","web/center-hero.js","web/room-plan.js","js/tpl.js","web/csv.js","web/csv-sets.js","web/hk-linen.js","web/room-stay.js","web/memo-words.js","web/sheet-memo.js","web/linen-ledger.js","web/laundry.js","web/stock.js","web/hk-insp.js","js/search.js","js/chatparse.js","js/clean-make-core.js","web/avail.js","web/photo-view.js","js/tetris.js","web/room-move.js","js/app.js","web/icons.js"];
const EXPORT = fs.readFileSync(path.join(__dirname, 'export.txt'), 'utf8').split(/\s+/).filter(Boolean);
const SRC = {};
const src = f => SRC[f] || (SRC[f] = (() => {
  let s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f === 'js/svc.js' && process.env.FIX) { // 고칠 방법 시험(메모리에서만): 재실 흐름 완료 도장을 퇴실 줄의 완료로 보지 않음 + [퇴실 완료] 때 따로 옮겨 적음
    const rep = (a, b) => { if (!s.includes(a)) throw new Error('고칠 자리 못 찾음 ' + a); s = s.replace(a, b); };
    rep('const isReady = s =>', 'const oldStay = s => !!(s && s.done && !s.cleaned && !(s.co && s.done.at >= s.co.at)); const cut = s => oldStay(s) ? Object.assign({}, s, { done: null, start: s.start && s.start.at > s.done.at ? s.start : null }) : s; const arch = s => oldStay(s) ? { stayDone: s.done, done: null, start: null } : {};\n  const isReady = s =>');
    rep('s: s.ext ? Object.assign({}, s, { ext: null }) : s };', 's: cut(s.ext ? Object.assign({}, s, { ext: null }) : s) };');
    rep('write(date, id, cur, { co: by(actor) }, actor, "퇴실 완료"', 'write(date, id, cur, Object.assign({ co: by(actor) }, arch(cur)), actor, "퇴실 완료"'); }
  if (f === 'js/svc.js' && process.env.FIX3) { // 결함 3 고칠 방법 시험(메모리에서만): A = 끝났으면 거절, B = 끝난 기록을 was로 옮기고 받음, C = 청소 X · 무응답은 끝난 기록을 그대로 두고, 요청만 B
    const F = process.env.FIX3, n0 = s.split(', done: null }, actor').length - 1; if (n0 < 4) throw new Error('고칠 자리 수 ' + n0);
    const L = s.split('\n').map(l => { if (!l.includes('done: null }, actor') || !l.includes('reply: by(actor')) return l; const no = /type: "(refuse|none)"/.test(l); const i = l.lastIndexOf(')' + (l.trimEnd().endsWith(';') ? ';' : ','));
      const ex = F === 'A' ? '{ done: null }' : '{ done: (cur && cur.done) || null }'; l = l.slice(0, i) + ', ' + ex + l.slice(i);
      return F === 'A' ? l.replace(', done: null }, actor', ' , ...a3(cur) }, actor') : F === 'C' && no ? l.replace(', done: null }, actor', ' }, actor') : l.replace(', done: null }, actor', ' , ...b3(cur) }, actor'); });
    s = L.join('\n').replace('  const REQ_KINDS = ', '  const a3 = c => { if (c && c.done) throw new Error("이미 끝난 방입니다"); return { done: null }; }; const b3 = c => c && c.done ? { done: null, start: null, was: Object.assign({}, c.was || {}, { done: c.done }, c.start ? { start: c.start } : {}) } : { done: null };\n  const REQ_KINDS = '); }
  if (process.env.MUT) { const m = require('./mut.js')[+process.env.MUT]; if (m[1] === f) { if (!s.includes(m[2])) throw new Error('심을 자리 못 찾음: ' + m[0]); s = s.replace(m[2], m[3]); } }
  if (f === 'js/app.js') { s = s.replace('function renderNow() {', 'function renderNow() { if (window.__quiet) return;'); const i = s.lastIndexOf('}'); s = s.slice(0, i) + `\nwindow.__A = { get OPSs(){ return OPS.Svc.status; }, get Svc(){ return OPS.Svc; }, ${EXPORT.map(n => `get ${n}(){ return typeof ${n} === "undefined" ? undefined : ${n}; }`).join(',')} };\n}` + s.slice(i + 1); }
  return new vm.Script(s, { filename: f });
})());
const HTML = (() => { const s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); return s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace('class="gated"', ''); })();

function makePage(world, user, oldLs) {
  const { window: W0, document } = parseHTML(HTML);
  const errors = [];
  // ---- 가짜 타이머(직원마다 따로, 시계는 모두 같은 world.now) ----
  let tid = 0; const timers = new Map();
  const T = { setTimeout: (f, ms, ...a) => { if (typeof f !== 'function') return 0; timers.set(++tid, { f, a, at: world.now + Math.max(0, +ms || 0) }); return tid; }, clearTimeout: i => timers.delete(i),
    setInterval: (f, ms, ...a) => { timers.set(++tid, { f, a, at: world.now + Math.max(1, +ms || 1), iv: Math.max(1, +ms || 1) }); return tid; }, clearInterval: i => timers.delete(i) };
  const store = new Map(Object.entries({ 'opsFrameUi:guided:FO': '1', 'opsFrameUi:guided:HK': '1', 'opsFrameUi:guided:FM': '1', 'opsFrameUi:guided:MG': '1', 'opsFrameUi:role': user.dept }));
  if (oldLs) for (let i = 0; i < oldLs.length; i++) store.set(oldLs.key(i), oldLs.getItem(oldLs.key(i)));
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear(), key: i => [...store.keys()][i], get length() { return store.size; } };
  const g = {}; if (process.env.DBG) g.__dbg = m => console.log(m);
  const listeners = {};
  const RealDate = Date;
  class FDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(world.now); } static now() { return world.now; } }
  Object.assign(g, {
    document, localStorage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, queueMicrotask, console: { log() {}, warn() {}, error(...a) { if (process.env.SIM_ERR) console.error(user.name, ...a); }, info() {}, debug() {} },
    ...T, requestAnimationFrame: f => T.setTimeout(() => f(world.now), 16), cancelAnimationFrame: T.clearTimeout, requestIdleCallback: f => T.setTimeout(f, 20),
    Date: FDate, performance: { now: () => world.now - world.t0 }, navigator: { userAgent: 'sim', onLine: true, language: 'ko-KR', vibrate() { return false; }, clipboard: { writeText: async () => {} } },
    innerWidth: user.w || 1366, innerHeight: 900, devicePixelRatio: 1, scrollX: 0, scrollY: 0, scrollTo() {}, scrollBy() {}, scroll() {}, confirm: () => true, alert() {}, prompt: () => null,
    matchMedia: q => { const m = /min-width:\s*(\d+)/.exec(q), x = /max-width:\s*(\d+)/.exec(q), w = user.w || 1366; return { matches: (m || x) ? (!m || w >= +m[1]) && (!x || w <= +x[1]) : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }; },
    location: { hash: '#' + user.dept.toLowerCase(), href: 'http://sim/', pathname: '/', search: '', origin: 'http://sim', hostname: 'sim', protocol: 'http:', reload() { g.__reload = true; }, replace() {}, assign() {} },
    history: { state: null, length: 1, pushState(s, t, u) { this.state = s; }, replaceState(s) { this.state = s; }, back() {}, forward() {}, go() {} },
    getComputedStyle: () => new Proxy({ getPropertyValue: () => '' }, { get: (o, k) => k in o ? o[k] : '' }), CSS: { escape: s => String(s).replace(/([^a-zA-Z0-9_\-\u0080-\uffff])/g, '\\$1') },
    addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, removeEventListener: (n, f) => { listeners[n] = (listeners[n] || []).filter(x => x !== f); }, dispatchEvent: e => { (listeners[e.type] || []).slice().forEach(f => { try { f(e); } catch (x) { errors.push(x); } }); return true; },
    fetch: async () => { throw new Error('Failed to fetch'); }, AudioContext: undefined, Notification: undefined, ResizeObserver: class { observe() {} disconnect() {} unobserve() {} }, IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    URL, URLSearchParams, Blob, TextEncoder, TextDecoder, AbortController, structuredClone, crypto: globalThis.crypto, Event: W0.Event, CustomEvent: W0.CustomEvent, Node: W0.Node, Element: W0.Element, HTMLElement: W0.HTMLElement, NodeFilter: W0.NodeFilter || { SHOW_TEXT: 4, SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2 }, getSelection: () => null, visualViewport: null, screen: { width: 1366, height: 900 }, isSecureContext: true
  });
  g.window = g; g.self = g; g.globalThis = g; g.top = g; g.parent = g;
  const rnd = world.rand; const ctx = vm.createContext(g);
  vm.runInContext('Math.random = () => window.__rnd()', Object.assign(g, { __rnd: () => rnd() }) && ctx);
  // linkedom에 없는 것 채우기
  Object.defineProperty(document, 'activeElement', { configurable: true, get: () => document.__ae || document.body, set: v => { document.__ae = v; } });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); try { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); } catch (e) {}
  // id 찾기가 가장 느려 찾은 것을 적어 둔다(떨어졌거나 id가 바뀌었으면 다시 찾음)
  const byId = new Map(), g0 = document.getElementById.bind(document); document.getElementById = id => { const e = byId.get(id); if (e && e.id === id && e.isConnected) return e; const x = g0(id); if (x) byId.set(id, x); else byId.delete(id); return x; };
  document.execCommand = () => true; document.elementFromPoint = () => null; if (!document.fonts) document.fonts = { ready: Promise.resolve(), addEventListener() {}, load: async () => [] };
  const EP = W0.Element.prototype, HP = W0.HTMLElement.prototype;
  // 사건: 잡기(capture) → 그 자리 → 올라가기 순서를 브라우저처럼(linkedom은 capture를 구분하지 않는다)
  const LS = EP.__LS || (EP.__LS = Symbol('ls'));
  const add = function (n, f, o) { if (!f) return; const cap = o === true || !!(o && o.capture), once = !!(o && o.once), L = (this[LS] || (this[LS] = {}))[n] || (this[LS][n] = []); if (!L.some(x => x.f === f && x.cap === cap)) L.push({ f, cap, once }); };
  const rem = function (n, f, o) { const cap = o === true || !!(o && o.capture), L = this[LS] && this[LS][n]; if (L) this[LS][n] = L.filter(x => x.f !== f || x.cap !== cap); };
  const disp = function (e) { const errors = (this.ownerDocument || this).__errs || [];
    const E = e.__sim || { __sim: null, type: e.type, bubbles: e.bubbles, cancelable: true, detail: 0, defaultPrevented: false, isTrusted: true }; E.__sim = E; E.target = E.target || this;
    let stop = false, now = false; E.preventDefault = () => { E.defaultPrevented = true; }; E.stopPropagation = () => { stop = true; }; E.stopImmediatePropagation = () => { stop = now = true; }; E.composedPath = () => path0;
    const path0 = []; for (let n = this; n; n = n.parentNode) path0.push(n);
    const fire = (n, cap, all) => { const L = n[LS] && n[LS][E.type]; E.currentTarget = n; if (!cap || all) { const h = n['on' + E.type]; if (typeof h === 'function' && !cap) try { h.call(n, E); } catch (x) { errors.push(x); } } if (L) for (const x of L.slice()) { if (now) break; if (!all && x.cap !== cap) continue; if (all && x.cap !== cap) continue; if (x.once) n[LS][E.type] = n[LS][E.type].filter(y => y !== x); try { const r = (x.f.handleEvent || x.f).call(n, E); if (r && r.catch) r.catch(er => errors.push(er)); } catch (er) { errors.push(er); } } };
    for (let i = path0.length - 1; i > 0 && !stop; i--) fire(path0[i], true); if (!stop) { fire(path0[0], true); if (!now) fire(path0[0], false); }
    if (E.bubbles) for (let i = 1; i < path0.length && !stop; i++) fire(path0[i], false);
    return !E.defaultPrevented; };
  const bind = o => { ['addEventListener', 'removeEventListener', 'dispatchEvent'].forEach((k, i) => Object.defineProperty(o, k, { configurable: true, writable: true, value: [add, rem, disp][i] })); };
  document.__errs = errors; bind(document); if (!EP.__bound) { EP.__bound = 1; bind(EP); bind(HP); }
  if (!EP.__sim) { EP.__sim = 1;
    // linkedom에 없는 입력칸 속성(값 · 고름 · 열림 · 양식)
    const pr = t => Object.getPrototypeOf(document.createElement(t)), def = (o, k, get, set) => Object.defineProperty(o, k, { configurable: true, get, set }), V = Symbol('v'), CK = Symbol('ck');
    const opt = o => o.hasAttribute('value') ? o.getAttribute('value') : o.textContent.trim();
    const Sp = pr('select'), Ip = pr('input'), Tp = pr('textarea'), Op = pr('option');
    const sel = s => { const O = [...s.querySelectorAll('option')]; return O.find(o => s[V] !== undefined ? o === s[V] : o.hasAttribute('selected')) || (s[V] === null ? null : O[0]) || null; };
    def(Sp, 'value', function () { const o = sel(this); return o ? opt(o) : ''; }, function (v) { this[V] = [...this.querySelectorAll('option')].find(o => opt(o) === String(v)) || null; });
    def(Sp, 'selectedIndex', function () { return [...this.querySelectorAll('option')].indexOf(sel(this)); }, function (i) { this[V] = this.querySelectorAll('option')[i] || null; }); def(Op, 'selected', function () { const s = this.closest('select'); return !!s && sel(s) === this; }, function (v) { const s = this.closest('select'); if (s && v) s[V] = this; }); def(Op, 'value', function () { return opt(this); }, function (v) { this.setAttribute('value', v); });
    def(Ip, 'value', function () { return this[V] !== undefined ? this[V] : this.getAttribute('value') !== null ? this.getAttribute('value') : (/^(checkbox|radio)$/.test(this.getAttribute('type') || '') ? 'on' : ''); }, function (v) { this[V] = v == null ? '' : String(v); }); def(Ip, 'defaultValue', function () { return this.getAttribute('value') || ''; }, function (v) { this.setAttribute('value', v); });
    def(Ip, 'checked', function () { return this.hasAttribute('checked'); }, function (v) { if (v && this.getAttribute('type') === 'radio') (this.closest('form') || this.ownerDocument).querySelectorAll('input[type="radio"]').forEach(x => { if (x !== this && x.getAttribute('name') === this.getAttribute('name')) x.removeAttribute('checked'); }); v ? this.setAttribute('checked', '') : this.removeAttribute('checked'); });
    def(Tp, 'value', function () { return this[V] !== undefined ? this[V] : this.textContent; }, function (v) { this[V] = v == null ? '' : String(v); }); def(Tp, 'defaultValue', function () { return this.textContent; });
    def(Ip, 'type', function () { return this.getAttribute('type') || 'text'; }, function (v) { this.setAttribute('type', v); }); def(pr('button'), 'type', function () { return this.getAttribute('type') || 'submit'; }, function (v) { this.setAttribute('type', v); });
    def(HP, 'open', function () { return this.hasAttribute('open'); }, function (v) { v ? this.setAttribute('open', '') : this.removeAttribute('open'); }); [pr('dialog'), pr('details')].forEach(o => { if (o !== HP) { def(o, 'open', function () { return this.hasAttribute('open'); }, function (v) { v ? this.setAttribute('open', '') : this.removeAttribute('open'); }); } });
    [Ip, Sp, Tp, pr('button')].forEach(o => { def(o, 'form', function () { const f = this.getAttribute('form'); return f ? this.ownerDocument.getElementById(f) : this.closest('form'); }); def(o, 'name', function () { return this.getAttribute('name') || ''; }, function (v) { this.setAttribute('name', v); }); def(o, 'disabled', function () { return this.hasAttribute('disabled'); }, function (v) { v ? this.setAttribute('disabled', '') : this.removeAttribute('disabled'); }); });
    def(pr('form'), 'elements', function () { const L = [...this.querySelectorAll('input,select,textarea,button')]; L.forEach(e => { const n = e.getAttribute('name') || e.id; if (n && !(n in L)) L[n] = e; }); return L; }); pr('form').requestSubmit = function () { this.dispatchEvent({ type: 'submit', bubbles: true }); }; pr('form').reset = function () { this.querySelectorAll('input,textarea,select').forEach(e => { delete e[V]; }); };
    Object.assign(EP, { scrollIntoView() {}, scrollTo() {}, scrollBy() {}, setPointerCapture() {}, releasePointerCapture() {}, animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }, getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20 }; }, getClientRects() { return [this.getBoundingClientRect()]; }, setSelectionRange() {}, select() {}, checkValidity() { return true; }, reportValidity() { return true; }, setCustomValidity() {} });
    HP.focus = function () { this.ownerDocument.__ae = this; }; HP.blur = function () { if (this.ownerDocument.__ae === this) this.ownerDocument.__ae = null; };
    ['offsetWidth', 'offsetHeight', 'clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'offsetTop', 'offsetLeft'].forEach(k => { if (!(k in EP)) Object.defineProperty(EP, k, { configurable: true, get() { return /Width|Height/.test(k) ? 100 : 0; } }); });
    ['scrollTop', 'scrollLeft'].forEach(k => { const s = Symbol(k); if (!(k in EP)) Object.defineProperty(EP, k, { configurable: true, get() { return this[s] || 0; }, set(v) { this[s] = v; } }); });
    HP.showModal = function () { this.setAttribute('open', ''); }; HP.show = HP.showModal; HP.close = function () { if (!this.hasAttribute('open')) return; this.removeAttribute('open'); const e = new W0.Event('close'); this.dispatchEvent(e); if (typeof this.onclose === 'function') this.onclose(e); };
    HP.click = function () { this.dispatchEvent({ type: 'click', bubbles: true }); };
  }
  const P = { user, g, ctx, document, errors, timers, W0,
    run(f) { return src(f).runInContext(ctx); },
    // 때가 된 타이머를 돈다(직원 화면을 한 번 "보는" 것). 같은 순간에 이어지는 것도 최대 k번
    async tick(k = 6) { for (let i = 0; i < k; i++) { const due = [...timers].filter(([, t]) => t.at <= world.now).sort((a, b) => a[1].at - b[1].at); if (!due.length) break;
      for (const [id, t] of due) { if (!timers.has(id)) continue; if (t.iv) t.at = world.now + t.iv; else timers.delete(id); try { const r = t.f(...t.a); if (r && r.catch) r.catch(e => errors.push(e)); } catch (e) { errors.push(e); } } await world.flush(); } } };
  return P;
}
module.exports = { makePage, FILES, ROOT };
