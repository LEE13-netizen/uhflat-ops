// 휴대폰 스크롤(2026-12-28 대표 지시, 질문 570 "핸드폰 스크롤 화면 + 채팅방에 걸리면 좀 버벅거리거나 하는것 …")
//   ① 커맨드 센터 채팅 칸 끝에서 더 밀면 바깥 화면이 이어서 움직임 ② [이전 글]을 불러와도 보던 글이 제자리 ③ 다시 그릴 때 바뀌지 않은 글은 다시 해석하지 않고 그 칸도 그대로(밀던 손가락이 끊기지 않게)
//   ④ 다른 직원의 저장으로 화면을 다시 그려도 옆으로 밀어 둔 칸이 그대로 ⑤ 손가락이 닿아 있는 동안은 다시 그리지 않고, 떼면 한 번에 그림
//   ⑥ 주소창이 접히고 펴져도(화면 높이만 바뀜) 채팅 칸 높이 · 보던 글 자리가 그대로 ⑦ 커맨드 센터를 한 번 다시 그릴 때 객실 집계는 1번(전에는 4~7번), 다음 저장은 새 숫자로
//   걸린 시간(초)은 컴퓨터마다 달라 판정하지 않는다 — 움직인 거리 · 다시 해석한 횟수 · 새로 만든 칸 수만 센다. 손가락 = 실제 터치 이벤트(CDP, chromium만 — webkit에서는 건너뜀)
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 400)}`); };
const FO = { dept: 'FO', role: 'staff', allowed: ['FO'] }, W = 390, H = 844;
// 쪽 나눔이 되는 가짜 채팅 표(모두 지어낸 글). 같은 글이 되풀이되어도 글마다 따로 해석하는지 보려고 번호를 붙인다
const table = n => {
  const B = ['1713 생수 3병 부탁해요', '1203호 에어컨에서 소리가 나요 확인 부탁드려요', '네 확인했습니다', '1405 수건 2장 더 필요하다고 하셨어요'];
  const all = window.__all = Array.from({ length: n }, (_, i) => ({ id: i + 1, at: new Date(Date.parse('2026-12-02T00:50:00Z') - (n - i) * 60000).toISOString(), uid: i % 4 ? 'u-1' : 'u-me', name: '시험직원', dept: ['FO', 'HK', 'FM'][i % 3], kind: 'user', body: B[i % 4] + ' (' + (i + 1) + '번 글)', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null }));
  const q = () => { let lt = 1e9, gt = 0, lim = 1e9, asc = false; const o = { select: () => o, order: (c, x) => { asc = !!(x && x.ascending); return o; }, lt: (c, v) => { lt = v; return o; }, gt: (c, v) => { gt = v; return o; }, limit: v => { lim = v; return o; }, eq: () => o, in: () => o, gte: () => o, is: () => o, contains: () => o, maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (a, c) => { let d = window.__all.filter(x => x.id < lt && x.id > gt); if (!asc) d = d.slice().reverse(); return Promise.resolve({ data: d.slice(0, lim), error: null }).then(a, c); } }; return o; };
  let sb; Object.defineProperty(OPS, 'SB', { configurable: true, get: () => sb, set: v => { const f = v.from; v.from = t => t === 'chat_msgs' ? q() : f(t); const ch = v.channel; v.channel = (...a) => { const c = ch(...a), on = c.on; c.on = (k, o, fn) => { if (o && o.table === 'chat_msgs' && o.event === 'INSERT') window.__push = m => { window.__all.push(m); fn({ new: m }); }; return on(k, o, fn); }; return c; }; sb = v; } });
};
(async () => {
  if ((process.env.QA_BROWSER || 'chromium') !== 'chromium') { console.log('건너뜀: 터치 이벤트(CDP)는 chromium만'); return; }
  const b = await chromium.launch(), nc = b.newContext.bind(b);
  b.newContext = o => nc({ ...o, viewport: { width: W, height: H }, isMobile: true, hasTouch: true }).then(async c => { await c.addInitScript(`addEventListener('DOMContentLoaded', () => (${table})(200))`); return c; });
  try {
    const { ctx, page, log } = await boot(b, { auth: FO, w: W, h: H }); await goTab(page, 'center');
    await page.evaluate(() => { const x = document.querySelector('[data-ccmode="chat"]'); if (x) x.click(); }); await page.waitForTimeout(400);
    const cdp = await ctx.newCDPSession(page), T = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const swipe = async (y, d) => { await T('touchStart', [{ x: W / 2, y }]); for (let i = 1; i <= 8; i++) await T('touchMove', [{ x: W / 2, y: y + d * i / 8 }]); await page.waitForTimeout(90); await T('touchMove', [{ x: W / 2, y: y + d }]); await T('touchEnd', []); await page.waitForTimeout(200); };
    const at = () => page.evaluate(() => { const f = document.getElementById('chatFeed'); return { y: Math.round(scrollY), max: document.scrollingElement.scrollHeight - innerHeight, f: Math.round(f.scrollTop), fmax: f.scrollHeight - f.clientHeight, n: f.querySelectorAll('.chmsg').length, top: Math.round(f.getBoundingClientRect().top) }; });
    // ① 끝에서 이어짐
    let A = await at(); rec('준비: 글 80개 · 맨 끝에서 시작 · 화면은 더 내려갈 수 있음', A.n === 80 && A.fmax - A.f < 3 && A.max > 100, JSON.stringify(A));
    await swipe(H - 120, -250); let B = await at();
    rec('① 채팅 맨 끝에서 위로 밀면 바깥 화면이 이어서 내려감', B.y - A.y > 100, `화면 ${A.y} → ${B.y}`);
    await swipe(H - 330, 200); let C = await at(); rec('① 지난 글 보기: 채팅 안에서 아래로 끌면 지난 글(바깥은 그대로)', C.f < B.f - 100 && Math.abs(C.y - B.y) < 3, `채팅 ${B.f} → ${C.f} · 화면 ${B.y} → ${C.y}`);
    // ③ 다시 그리기: 해석 0번 · 칸 그대로
    const again = await page.evaluate(() => { const P = OPS.ChatParse, k = P.parseMany; let n = 0; P.parseMany = function () { n++; return k.apply(this, arguments); }; const f = document.getElementById('chatFeed'), L = [...f.children]; OPS.Chat.repaint(); const M = new Set(f.children); P.parseMany = k; return { n, kept: L.filter(x => M.has(x)).length, all: L.length }; });
    rec('③ 바뀐 것 없이 다시 그림: 글 해석 0번', again.n === 0, again.n + '번');
    rec('③ 바뀐 것 없이 다시 그림: 글 칸을 새로 만들지 않음', again.kept === again.all, `${again.kept} / ${again.all}`);
    const one = await page.evaluate(() => { const P = OPS.ChatParse, k = P.parseMany; const seen = new Set(); P.parseMany = function (t) { seen.add(t); return k.apply(this, arguments); }; const f = document.getElementById('chatFeed'), L = [...f.children], top = f.scrollTop; window.__push(Object.assign({}, window.__all[0], { id: 201, uid: 'u-1', body: '1510 휴지 2개 부탁해요 (새 글)', at: new Date(Date.now()).toISOString() })); const M = new Set(f.children); P.parseMany = k; return { seen: [...seen], kept: L.filter(x => M.has(x)).length, all: L.length, last: f.lastElementChild.textContent.includes('새 글'), move: Math.round(f.scrollTop - top) }; });
    rec('③ 새 글 1개가 오면 그 글만 해석', one.seen.length <= 1, one.seen.length + '개 글');
    rec('③ 새 글 1개가 오면 새 칸만 붙고 보던 자리는 그대로', one.last && one.all - one.kept <= 1 && Math.abs(one.move) < 2, JSON.stringify(Object.assign({}, one, { seen: 0 })));
    // 눌러서 잠긴 단추가 있는 칸은 다시 그리면 풀려야 함(저장 실패 뒤)
    const un = await page.evaluate(() => { const x = document.querySelector('#chatFeed button'); if (!x) return null; x.disabled = true; const id = x.closest('[data-cid]') && x.closest('[data-cid]').dataset.cid; OPS.Chat.repaint(); return !document.querySelector('#chatFeed button:disabled') + '|' + id; });
    rec('③ 눌러서 잠긴 단추는 다시 그리면 풀림', un === null || /^true/.test(un), un === null ? '단추 없음' : un);
    // ② 이전 글
    const old = await page.evaluate(async () => { const f = document.getElementById('chatFeed'); f.scrollTop = 0; const m = f.querySelector('.chmsg'), id = m.dataset.cid, y0 = m.getBoundingClientRect().top; await new Promise(r => setTimeout(r, 700)); const e = f.querySelector(`[data-cid="${id}"]`); return { id, y0: Math.round(y0), y1: Math.round(e.getBoundingClientRect().top), n: f.querySelectorAll('.chmsg').length, end: f.scrollHeight - f.scrollTop - f.clientHeight }; });
    rec('② 맨 위에서 이전 글이 붙어도 보던 글이 제자리(맨 아래로 튀지 않음)', old.n > 100 && Math.abs(old.y1 - old.y0) < 60 && old.end > 500, JSON.stringify(old));
    // ④ · ⑤ 다른 직원의 저장
    const other = t => page.evaluate(async t => { window.__guardRole = 'HK'; await OPS.Core.createTask({ kind: 'etc', title: t, room: '1010', building: '본관', toDept: 'FO', priority: '보통' }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); window.__guardRole = ''; }, t);
    const watch = () => page.evaluate(() => { window.__draw = 0; if (window.__mo) window.__mo.disconnect(); window.__mo = new MutationObserver(() => window.__draw++); window.__mo.observe(document.getElementById('view'), { childList: true }); }), draws = () => page.evaluate(() => window.__draw);
    await goTab(page, 'svc');
    const slide = await page.evaluate(() => { const e = [...document.querySelectorAll('#view .xscroll')].find(x => x.scrollWidth > x.clientWidth + 45); if (!e) return null; e.scrollLeft = 40; window.__sel = [...document.querySelectorAll('#view .xscroll')].indexOf(e); return e.className; });
    await page.waitForTimeout(150); await watch(); await other('시험 옆 자리'); await page.waitForTimeout(700);
    const left = await page.evaluate(() => { const e = document.querySelectorAll('#view .xscroll')[window.__sel]; return e ? Math.round(e.scrollLeft) : -1; });
    rec('④ 다른 직원이 저장해 다시 그려도 옆으로 민 칩 줄이 그 자리', slide && (await draws()) > 0 && left === 40, `${slide} · ${left}px · 다시 그림 ${await draws()}번`);
    await page.waitForTimeout(300); await watch(); await T('touchStart', [{ x: W / 2, y: 600 }]); for (let i = 1; i <= 6; i++) await T('touchMove', [{ x: W / 2, y: 600 - i * 20 }]);
    await other('시험 미는 중'); await page.waitForTimeout(700); const hold = await draws(); await T('touchEnd', []); await page.waitForTimeout(900); const after = await draws();
    rec('⑤ 손가락으로 미는 동안에는 다시 그리지 않음', hold === 0, hold + '번'); rec('⑤ 손가락을 떼면 밀린 것을 그림', after > 0, after + '번');
    await goTab(page, 'work'); rec('⑤ 미룬 저장이 화면에 나옴', await page.evaluate(() => document.getElementById('view').textContent.includes('시험 미는 중')), '');
    // ⑥ 주소창: 작은 화면 높이(svh)는 그대로인데 innerHeight만 84px 늘었다 줄어듦
    await goTab(page, 'center'); await page.evaluate(() => { const x = document.querySelector('[data-ccmode="chat"]'); if (x) x.click(); scrollTo(0, 200); }); await page.waitForTimeout(400);
    const bar = await page.evaluate(async () => { const c = document.getElementById('ccChat'), w = document.getElementById('ccWrap'), h0 = innerHeight, see = () => ({ h: Math.round(document.querySelector('.chatpane.embed').getBoundingClientRect().height), b: Math.round(c.getBoundingClientRect().bottom), v: w.style.getPropertyValue('--ccavail') }), out = [see()];
      let H = h0; Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => H });
      for (const d of [84, 0, 84]) { H = h0 + d; dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 120)); out.push(see()); } H = h0; dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 120)); return out; });
    rec('⑥ 주소창이 접히고 펴져도 채팅 칸 높이 · 자리 그대로', bar[0].h > 300 && bar.every(x => x.h === bar[0].h && x.b === bar[0].b && x.v === bar[0].v), JSON.stringify(bar));
    // ⑦ 집계 횟수
    for (const m of ['chat', 'map']) {
      const k = await page.evaluate(async m => { document.querySelector(`[data-ccmode="${m}"]`).click(); await new Promise(r => setTimeout(r, 300)); const D = OPS.Dash, f = D.ready; let n = 0; D.ready = function () { n++; return f.apply(this, arguments); }; document.querySelector(`[data-ccmode="${m}"]`).click(); const now = n; D.ready = f; return now; }, m);
      rec(`⑦ 다시 그리기 1번에 객실 집계 1번(${m})`, k === 1, k + '번');
    }
    const hotN = () => page.evaluate(() => { const e = [...document.querySelectorAll('#openbar .obf, #openbar .ob')].map(x => x.textContent).join(' '); return e.replace(/\s+/g, ' '); });
    const n0 = await hotN(); await page.evaluate(async () => { window.__guardRole = 'HK'; await OPS.Core.createTask({ kind: 'etc', title: '시험 긴급', room: '1010', building: '본관', toDept: 'FO', priority: '긴급' }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); window.__guardRole = ''; }); await page.waitForTimeout(700); const n1 = await hotN();
    rec('⑦ 다른 직원이 저장하면 띠 숫자가 새로 셈', n0 !== n1, `${n0.slice(0, 80)} → ${n1.slice(0, 80)}`);
    rec('화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '0');
    await ctx.close();
  } catch (e) { rec('시험 실행', false, e.stack); }
  await b.close(); console.log(`\n${R.filter(Boolean).length} / ${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1);
})();
