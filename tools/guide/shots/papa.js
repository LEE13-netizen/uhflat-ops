// PAPA 밴 예약(결정 545 · 550 · 551, web/papa.js) — 탭 · 배치도 표시 · 객실 창 · 방 고르기 · 배차 실패 · 1시간 전 띠 · 보관함. 자료는 모두 가짜
//   PAPA_SHOT = 그림을 둘 폴더(없으면 안 찍음)
const fs = require('fs'), path = require('path'), { chromium } = require('./ui-common.js');
const src = fs.readFileSync(path.join(__dirname, 'ui-hero.js'), 'utf8'), H = new Function('require', 'process', 'console', 'module', src.slice(0, src.indexOf('(async () => {')).replace("{ owner = true,", "{ role = 'fo', auth = null, owner = true,").replace("role: 'fo'", 'role').replace("Object.assign(OPS.Hero.MODE, { pc: 'owner', phone: 'owner' }); OPS.Hero.MAP = 'one';", '').replace('([owner, bld]) =>', '([owner, bld, auth]) =>').replace('[owner, bld]);', '[owner, bld, auth]);').replace("allowed: ['FO'], owner }", "allowed: ['FO'], owner }, auth || {}") + ';return {boot,on,floor,shut}')(require, { env: process.env.PAPA_SHOT ? { HERO_SHOT: '1' } : {} }, console, module);
const R = [], rec = (n, c, x) => { R.push(!!c); console.log(`[${c ? 'PASS' : 'FAIL'}] ${n}${c ? '' : ' — ' + String(x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700)}`); }, SHOT = process.env.PAPA_SHOT || '';
const T = '2026-12-02', T1 = '2026-12-03', b0 = { flag: [], rcode: null, why: null, may: null, mark: null, dir: 'out', booked: '2026-11-20', lead: 5, gci: null };
const RIDES = [{ id: 1, n: 9001, st: 'our', rooms: ['annex-1203'], bld: 'annex', kind: 'send', date: T, time: '10:40', airport: '인천 T1', flight: 'ZZ101', people: 3, bags: '4', car: 'papa' }, { id: 2, n: 9002, st: 'our', rooms: ['main-705'], bld: 'main', kind: 'send', date: T, time: '13:00', airport: '김포', flight: 'ZZ202', people: 2, bags: '캐리어 2', car: 'ext' },
  { id: 3, n: 9003, st: 'our', rooms: ['annex-1206'], bld: 'annex', kind: 'pickup', date: T, time: '15:20', airport: '인천 T2', flight: 'ZZ303', people: 4, bags: '5', car: 'wait' }, { id: 4, n: 9004, st: 'our', rooms: ['main-709'], bld: 'main', kind: 'send', date: T1, time: '03:30', airport: '인천 T1', flight: 'ZZ404', people: 2, bags: '3', car: 'papa' },
  { id: 5, n: 9005, st: 'check', why: 'noroom', rooms: [], may: 'annex-1206', mayBy: ['phone', 'name'], bld: 'annex', kind: 'pickup', date: T, time: '16:30', airport: '인천 T2', flight: 'ZZ505', people: 4, bags: '4', car: 'papa' }, { id: 6, n: 9006, st: 'check', why: 'stay', rooms: ['main-704'], bld: 'main', kind: 'send', date: T, time: '19:00', airport: '인천 T1', flight: 'ZZ606', people: 1, bags: '1', car: 'papa' },
  { id: 7, n: 9007, st: 'fail', rooms: ['annex-1207'], bld: 'annex', kind: 'send', date: T, time: '09:30', airport: '인천 T1', flight: 'ZZ707', people: 2, bags: '2', car: 'fail' }].map(x => Object.assign({}, b0, x));
async function papa(p, o) {
  o = o || {};
  await p.evaluate(([RIDES, o]) => {
    window.__pp = { calls: [], rows: o.rows || RIDES, sync: Object.assign({ okAt: new Date(Date.now() - 12 * 6e4).toISOString(), tryAt: null, code: null, held: false }, o.sync) };
    if (!o.noGuest) OPS.Guest = Object.assign({}, OPS.Guest, { can: () => true });
    const r0 = OPS.SB.rpc.bind(OPS.SB);
    OPS.SB.rpc = async (fn, a) => { if (!/^papa_/.test(fn)) return r0(fn, a); const W = window.__pp; W.calls.push(fn + (a && a.p_act ? ':' + a.p_act : ''));
      if (o.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.papa_list' } };
      const r = a && W.rows.find(x => x.id === a.p_id);
      if (fn === 'papa_list') return { data: { rows: a && a.p_from ? W.rows.concat([Object.assign({}, W.rows[0], { id: 90, st: 'other', why: 'notlist', rooms: ['annex-1217'], date: '2026-12-01', n: 8001 }), Object.assign({}, W.rows[0], { id: 91, st: 'gone', date: '2026-11-30', n: 8002 })]) : W.rows, sync: W.sync }, error: null };
      if (fn === 'papa_get') return { data: { name: '가짜손님', phone: '010-0000-0000', amount: '90,000', phoneGone: false }, error: null };
      if (fn === 'papa_pick_list') return { data: { name: '가짜손님', phone: '010-0000-0000', n: r.n, rows: [{ room: 'annex-1206', name: '가짜손님', ci: '2026-12-02', out: '2026-12-04', by: ['phone', 'name'] }, { room: 'annex-1208', name: 'SAMPLE A', ci: '2026-12-02', out: '2026-12-03', by: null }] }, error: null };
      if (fn === 'papa_act') { if (o.clash) return { data: null, error: { code: '40001', message: '가짜직원님이 이미 눌렀습니다. 바꾸려면 먼저 되돌려 주세요.' } };
        if (a.p_act === 'undo') Object.assign(r, r._0 || {}, { mark: null, markBy: null }); else { r._0 = r._0 || { st: r.st, rooms: r.rooms, why: r.why, may: r.may }; Object.assign(r, { st: a.p_act === 'pick' ? 'our' : 'other', rooms: a.p_room ? [a.p_room] : r.rooms, why: a.p_act === 'other' ? 'hand' : null, may: null, mark: a.p_act, markBy: '시험직원' }); } return { data: Object.assign({}, r), error: null }; }
      return { data: null, error: { code: 'x', message: 'no' } }; };
  }, [RIDES, o]);
  if (!(await p.evaluate(() => !!window.OPS_PAPA))) { await p.addStyleTag({ url: 'http://127.0.0.1:8765/web/papa.css' }); await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/papa.js' }); }
  await p.evaluate(() => window.OPS_PAPA.mount()); await p.waitForTimeout(500);
}
const mode = (p, m) => p.evaluate(m => document.querySelector(`[data-ccmode="${m}"]`).click(), m).then(() => p.waitForTimeout(400)), txt = (p, q) => p.evaluate(q => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, q), tap = (p, q) => p.evaluate(q => { const e = document.querySelector(q); if (!e) throw new Error('없음 ' + q); e.click(); }, q).then(() => p.waitForTimeout(300));
const size = p => p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('.pp button,#ppDlg button,#chatTabs button')].filter(e => e.offsetParent && !e.matches('.btn.sm') && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.trim().slice(0, 20)), cut: [...document.querySelectorAll('.pp .btn,.pp .seg button,#chatTabs button')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }));
const good = s => s.over <= 0 && !s.small.length && !s.cut.length, shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}.png` }); };
const H_task = p => p.evaluate(async () => { window.__guardRole = 'HK'; for (const no of ['1203', '1220']) await OPS.Core.createTask({ kind: 'etc', title: '시험', room: no, building: 'annex', toDept: 'FM', priority: '보통' }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); window.__guardRole = ''; }).then(() => p.waitForTimeout(400));
(async () => {
  const b0=await chromium.launch(); const nc=b0.newContext.bind(b0); b0.newContext=async o=>{const c=await nc(Object.assign({},o,{deviceScaleFactor:2}));await c.addInitScript(()=>{try{localStorage.setItem('opsFrameUi:theme','day')}catch(e){}});return c}; const b=b0, errs = [];
  const go = async (o, f) => { const { page, ctx, log } = await H.boot(b, o); try { await f(page); } catch (e) { rec('시험이 멈춤', false, e.stack); } errs.push(...log.filter(x => /pageerror|error:/.test(x) && !/net::|Failed to load/.test(x))); await ctx.close(); };

  await go({ owner: false, w: 1440 }, async p => { await papa(p); await mode(p,'both'); await tap(p,'[data-chtab="papa"]'); await p.evaluate(()=>{document.documentElement.dataset.theme='light';document.body.dataset.theme='light'}); await p.waitForTimeout(500);
   await p.evaluate(()=>{const e=document.querySelector('#chatTabP');e.style.width='400px';});
   await (await p.$('#chatTabs')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/papatab.png'}); await (await p.$('#chatTabP')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/papa1.png'});
   await p.evaluate(()=>[...document.querySelectorAll('[data-ppseg]')][1].click());await p.evaluate(()=>{document.documentElement.dataset.theme='light'}); await p.waitForTimeout(400); await (await p.$('#chatTabP')).screenshot({path:'/tmp/claude-0/s/845683449104/scratchpad/nb/papa2.png'}); });
  console.log(errs.slice(0,3)); await b.close()})();