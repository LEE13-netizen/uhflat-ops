// 「오늘 가능」(대표 결정 558 · 560 = A, web/avail.js · DB 규칙 0110) — 가짜 자료
//   ① 안 적은 아침: 근무 전 한 줄 → [적기] → 다섯 품목 → [오늘 수량 알리기] = 저장 1건 · 업무 대화 글 1개(프론트) · 다시 고치면 글 없음
//   ② 프론트: 글 쓰는 칸 위 한 줄(PC = 그 동 전부, 휴대폰 = 0 · 1만) · 글에 호수를 쓰면 그 동 · 누르면 회수 예정 호수 · 시각
//   ③ 불출 칸: 남은 수 · 0이어도 보낼 수 있음 · 접수하면 줄고 취소하면 돌아옴   ④ 채팅 결과 줄 남은 수 · 넘음
//   ⑤ 회수: 퇴실 → [회수함] · 일부만 · 취소 · "토퍼 회수했습니다" 글 → [회수함]   ⑥ 권한: 메이드 · 시설 · 프론트는 적기 없음   ⑦ 넘침 0 · 휴대폰 44
//   서버 허용/거절은 tools/qa/sql/0110-avail-guard-test.sql
const { open, chromium, go } = require('./ui-common.js'), fs = require('fs'), path = require('path'), Module = require('module');
const src = fs.readFileSync(path.join(__dirname, 'ui-chatmulti.js'), 'utf8'), m = new Module(path.join(__dirname, '_av.js')); m.filename = path.join(__dirname, '_av.js'); m.paths = module.paths;
m._compile(src.slice(0, src.indexOf('(async () => {\n  const b = await chromium.launch()')) + '\nmodule.exports={boot,withLinks,shut};', m.filename);
const { boot, withLinks, shut } = m.exports, R = [], rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : typeof note === 'string' ? note : JSON.stringify(note)).replace(/\s+/g, ' ').slice(0, 260)}`); };
const HK = { dept: 'HK', name: '시험키핑장', head: true, homeB: 'main' }, HM = { dept: 'HK', name: '시험하우스맨', title: '하우스맨', homeB: 'annex' }, FO = { dept: 'FO', name: '시험프론트' }, SHOT = process.env.SHOT558;
const txt = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, s);
const all = (p, c) => p.evaluate(c => JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'), c);
const lay = p => p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: innerWidth < 601 ? [...document.querySelectorAll('.av558 button,.avl1,.hm558 button,.avp button')].filter(e => e.offsetHeight && e.offsetHeight < 44).map(e => e.textContent) : [] }));
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + '/' + n + '.png' }); };
// 방 넷(두 동에 겹치지 않는 호수): 오늘 퇴실 r1 · r2 · 연박 r3 · 신관 퇴실 a1. 이미 나간 불출과 적은 수를 넣는다
async function seed(p, opt) {
  return p.evaluate(async opt => {
    const K = Object.keys((await OPS.Store.get('property', 'main')).rooms), f = (a, b) => K.filter(q => q.startsWith(a) && !K.includes(b + q.split('-')[1])), [r1, r2, r3, r4] = f('main-', 'annex-'), [a1] = f('annex-', 'main-');
    const T = OPS.ymd(Date.now()), H = 3600e3, now = Date.now(), day = await OPS.Store.get('roomDays', T) || { date: T, rooms: {} }, y = OPS.Stays.addDays(T, -2), t1 = OPS.Stays.addDays(T, 1);
    [[r1, '퇴실'], [r2, '퇴실'], [r3, '연박'], [r4, '연박'], [a1, '퇴실']].forEach(([r, s]) => { day.rooms[r] = Object.assign({}, day.rooms[r], { stay: s, ask: 0 }); }); delete day.id; await OPS.Store.backend.set('roomDays', T, day);
    const ix = await OPS.Store.get('stayIndex', 'main') || { rooms: {} }; [[r1, T], [r2, T], [a1, T], [r3, t1], [r4, t1]].forEach(([r, c]) => { ix.rooms[r] = [[y, c]]; }); delete ix.id; await OPS.Store.backend.set('stayIndex', 'main', ix);
    const dl = (id, r, items, h) => OPS.Store.backend.set('deliveries', id, { propertyId: 'x', date: T, roomId: r, b: r.split('-')[0], no: r.split('-')[1], building: '', items, tasks: {}, method: 'hang', at: now - h * H - 6e4, by: '시험', uid: 'u-fo1', role: 'FO', done: { at: now - h * H, by: '시험' } });
    await dl('dv1', r1, { topper: 1, pillow: 2 }, 30); await dl('dv2', r2, { topper: 1 }, 30); await dl('dv3', r3, { topper: 1 }, 30); await dl('dva', a1, { topper: 1 }, 30); await dl('dvold', r1, { topper: 5 }, 24 * 9);
    if (opt) for (const b of Object.keys(opt)) { const o = {}; Object.keys(opt[b]).forEach(i => { o['n_' + i] = { n: opt[b][i], at: now - H, by: '시험키핑장', uid: 'u' }; }); await OPS.Store.backend.set('stock', `avc__${b}__${T}`, Object.assign({ told: { at: now - H } }, o)); }
    await new Promise(r => setTimeout(r, 300)); return { r1, r2, r3, r4, a1, T };
  }, opt || null);
}
const CNT = { main: { topper: 4, blanket: 2, pillow: 6, mat: 5, scent: 1 }, annex: { topper: 0, blanket: 4, pillow: 3, mat: 2, scent: 2 } }, no = r => r.split('-')[1];
async function up(b, who, tab, opt, mobile) { const x = await boot(b, who, { mobile }); await withLinks(x.page); await shut(x.page); const r = await seed(x.page, opt); await go(x.page, tab); await x.page.waitForTimeout(400); await shut(x.page); await x.page.waitForTimeout(200); return Object.assign(x, { r }); }
const post = async (p, t) => { await p.evaluate(() => OPS.Chat.all(true)); await p.fill('#chatIn', t); await p.click('#chatSend'); await p.waitForTimeout(900); await p.evaluate(() => OPS.Chat.refresh().then(() => OPS.Chat.repaint())); await p.waitForTimeout(400); };
const T = {
  async morning(b) {
    const { page: p, ctx, log } = await up(b, HK, 'work'); let c = await txt(p, '.av558');
    rec('①-1 근무 시작 전 = 한 줄(펼치지 않음) · 지금 할 일', /아직 안 적음/.test(c) && /적기/.test(c) && !(await p.$('[data-avn]')) && /오늘 가능/.test(await txt(p, '.nowl') || ''), c + ' | ' + await txt(p, '.nowl'));
    await p.evaluate(() => { const T = OPS.ymd(Date.now()); return OPS.Store.add('duty', { type: 'start', dept: 'HK', name: '시험키핑장', uid: 'u-me', personal: true, b: 'main', at: Date.now(), date: T, by: '시험키핑장', byUid: 'u-me' }); }); await p.waitForTimeout(500); await shut(p);
    if (!(await p.$('[data-avn]'))) await p.click('.av558 [data-av="edit"]');
    const n = await p.$$eval('[data-avn]', L => L.map(e => e.dataset.avn)); rec('①-2 근무 중 = 다섯 품목 칸 · 담당 동만', n.join() === 'main|topper,main|blanket,main|pillow,main|mat,main|scent', n);
    for (const [i, v] of Object.entries(CNT.main)) await p.fill('#avn-main-' + i, String(v)); await p.click('[data-av="dec"][data-i="mat"]'); await p.click('[data-av="inc"][data-i="mat"]'); await shot(p, 'pc-morning');
    await p.click('.av558 [data-av="save"]'); await p.waitForTimeout(700);
    const st = await all(p, 'stock'), k = Object.keys(st).filter(x => /^avc__/.test(x)), s = st[k[0]] || {}, snd = await p.evaluate(() => window.__calls.filter(c => c[0] === 'chat_send').map(c => c[1]));
    rec('①-3 저장 1건 · date 칸 없음(예전 린넨실 수와 안 섞임)', k.length === 1 && s.n_topper.n === 4 && s.n_mat.n === 5 && s.told && !('date' in s), [k, s.n_topper, !!s.told]);
    rec('①-4 업무 대화 글 1개 · 프론트 · 회수 예정 · 대화로만', snd.length === 1 && /프론트에 알립니다 · 본관 오늘 가능/.test(snd[0].p_body) && /토퍼 4 · 이불 2 · 베개 6 · 발매트 5 · 발향기 1/.test(snd[0].p_body) && /토퍼 \+2 · 베개 \+2/.test(snd[0].p_body) && snd[0].p_parse.kind === 'chat', snd.map(x => x.p_body));
    c = await txt(p, '.av558'); rec('①-5 적은 뒤 = 접힌 요약', /토퍼 4/.test(c) && /고치기/.test(c) && !(await p.$('[data-avn]')), c);
    await p.click('.av558 [data-av="edit"]'); await p.click('[data-av="inc"][data-i="topper"]'); await p.click('.av558 [data-av="save"]'); await p.waitForTimeout(600);
    const n2 = await p.evaluate(() => window.__calls.filter(c => c[0] === 'chat_send').length), t2 = (await all(p, 'stock'))[k[0]]; rec('①-6 다시 고치면 수만 바뀌고 글은 없음', n2 === 1 && t2.n_topper.n === 5 && t2.n_blanket.at === s.n_blanket.at, [n2, t2.n_topper.n]);
    await p.click('.av558 [data-av="edit"]'); await p.click('.av558 [data-av="pick"]'); await p.click('[data-avon="iron"]'); await p.click('.av558 [data-av="pickok"]'); await p.waitForTimeout(400);
    rec('①-7 품목 고르기 → 스팀다리미 칸이 생김', await p.$('#avn-main-iron'), await txt(p, '.av558')); rec('①-8 화면 오류 0', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x))); await ctx.close();
  },
  async front(b) {
    const { page: p, ctx, r, log } = await up(b, FO, 'center', CNT); let l = await txt(p, '.avl1');
    { const f = await p.$eval('.avl1', e => ({ over: e.scrollWidth - e.clientWidth, hit: [...e.children].filter(x => !x.hidden).some((x, i, L) => i && x.getBoundingClientRect().left < L[i - 1].getBoundingClientRect().right - .5) })); rec('②-1 PC 한 줄 = 그 동 품목(0 · 1 먼저, 안 들어가면 +n) + 다른 동 0 · 겹침 · 잘림 0', /^오늘 가능 본관 발향기 1/.test(l) && /토퍼 4/.test(l) && /이불 2/.test(l) && /신관 토퍼 0/.test(l) && f.over <= 1 && !f.hit, [l, f]); } await shot(p, 'pc-line');
    await p.fill('#chatIn', no(r.a1) + ' 토퍼'); await p.waitForTimeout(150); l = await txt(p, '.avl1'); rec('②-2 글에 신관 호수를 쓰면 신관', /^오늘 가능 신관 토퍼 0/.test(l), l); await p.fill('#chatIn', '');
    await p.click('.avl1'); await p.waitForTimeout(150); const a = await txt(p, '.avp'); rec('②-3 누르면 두 동 표 · 회수 예정 호수 · 시각 · 예약표 안내', a && a.includes(`본관 ${no(r.r1)} 토퍼 1 · 베개 2 · 11:00 퇴실`) && a.includes(`신관 ${no(r.a1)}`) && !a.includes(no(r.r3)) && /예약표에만 적힌 요청은 빠져/.test(a) && !/고치기|적기/.test(a), a); await shot(p, 'pc-open');
    const g = await p.evaluate(() => { const a = document.querySelector('.avp').getBoundingClientRect(), l = document.querySelector('.avl1').getBoundingClientRect(), c = document.querySelector('#chatIn').getBoundingClientRect(); return { top: a.top, gap: l.top - a.bottom, wr: l.bottom <= c.top + 1 }; }); rec('②-4 펼친 표가 화면 안 · 글 쓰는 칸을 가리지 않음', g.top >= 0 && g.gap > -2 && g.wr, g);
    await p.click('.avl1');
    await post(p, no(r.r4) + ' 토퍼 1개 부탁드려요'); let c = await p.$$eval('.chres', L => L.map(e => e.innerText).filter(t => /토퍼/.test(t)).pop()); rec('④-1 채팅 결과 줄 = 남은 수 · 한 줄도 줄어듦', /오늘 3개 남음/.test(c || '') && /토퍼 3/.test(await txt(p, '.avl1')), [c, await txt(p, '.avl1')]);
    const av0 = await p.evaluate(() => { const I = OPS.Avail.snap().annex.I; return ['topper', 'blanket', 'pillow'].map(i => I[i].r && I[i].r.n); });
    await post(p, no(r.a1) + ' 토퍼 세트 2개 부탁드려요'); c = await p.$$eval('.chres', L => L.map(e => e.innerText).filter(t => /토퍼/.test(t)).pop()); const dv = Object.values(await all(p, 'deliveries')).filter(x => !x.done); rec('④-2 0개 = 넘은 수 · 막지 않음 · "토퍼 세트 2개" = 2', /2개 넘음/.test(c || '') && /퇴실 뒤 \+1/.test(c) && dv.length === 2 && dv.some(x => x.items.topper === 2 && x.items.blanket === 2 && x.items.pillow === 2), [c, dv.map(x => x.items)]);
    const av1 = await p.evaluate(() => { const I = OPS.Avail.snap().annex.I; return ['topper', 'blanket', 'pillow'].map(i => I[i].r && I[i].r.n); }); rec('④-2b 토퍼 세트 2개 = 토퍼 · 이불 · 베개 셋 다 2씩 줄고 결과 줄에 세 품목(561)', av0.some(x => x != null) && av0.every((x, i) => x == null ? av1[i] == null : av1[i] === x - 2) && /토퍼.*2.*이불.*2.*베개.*2/.test(c || ''), [av0, av1, c]);
    await post(p, no(r.r1) + ' 토퍼 회수했습니다'); rec('④-3 프론트의 회수 글 = 새 불출 안 만듦 · [회수함] 없음', Object.values(await all(p, 'deliveries')).filter(x => !x.done).length === 2 && !(await p.$('.chres [data-av="got"]')), '');
    await p.evaluate(async () => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:deliveries')), k = Object.keys(o).find(i => !o[i].done && o[i].items.topper === 1); await OPS.Desk.cancel(Object.assign({ id: k }, o[k]), { name: '시험', uid: 'u-me', role: 'FO' }); }); await p.waitForTimeout(400); rec('③-1 취소하면 돌아옴', /토퍼 4/.test(await txt(p, '.avl1')), await txt(p, '.avl1'));
    await go(p, 'work'); await p.waitForTimeout(400); await p.locator('button:visible', { hasText: /^불출$/ }).last().click(); await p.waitForTimeout(400);
    await p.evaluate(no => { document.getElementById('dqB').value = 'main'; document.getElementById('dqNo').value = no; document.getElementById('dqNo').dispatchEvent(new Event('input', { bubbles: true })); }, no(r.r4)); await p.fill('#di-topper', '1');
    const cell = () => p.$eval('#di-topper', e => e.closest('.qcell').innerText.replace(/\s+/g, ' ')); let q = await cell(), w = await txt(p, '.avn'); rec('③-2 불출 칸 = 오늘 4 · 퇴실 뒤 +2 · 보내면 3', /오늘 4 · 퇴실 뒤 \+2/.test(q) && /3개 남습니다/.test(w), [q, w]); await shot(p, 'pc-form');
    await p.fill('#di-topper', '6'); w = await txt(p, '.avn'); rec('③-3 넘으면 회수될 방을 알림 · 막지 않음', /4개뿐/.test(w) && w.includes(no(r.r1) + '호') && /그래도 보낼 수/.test(w), w);
    await p.evaluate(no => { document.getElementById('dqB').value = 'annex'; document.getElementById('dqNo').value = no; document.getElementById('dqNo').dispatchEvent(new Event('input', { bubbles: true })); }, no(r.a1)); q = await cell(); rec('③-4 신관을 고르면 신관 수', /오늘 0/.test(q), q);
    rec('③-5 발매트 · 발향기 칸', await p.$('#di-mat') && await p.$('#di-scent'), ''); rec('⑥-1 프론트에는 적는 카드 없음', !(await p.$('.av558')), ''); const y = await lay(p); rec('⑦-1 PC 옆 넘침 0 · 오류 0', y.over <= 0 && !log.some(x => /pageerror/.test(x)), [y, log.filter(x => /pageerror/.test(x))]); await ctx.close();
  },
  async phone(b) {
    const { page: p, ctx } = await up(b, FO, 'center', CNT, true); let l = await txt(p, '.avl1'); rec('②-5 휴대폰 = 두 동의 0 · 1만', /본관 발향기 1/.test(l) && /신관 토퍼 0/.test(l) && !/이불|베개/.test(l), l); await p.$eval('#chatInBox', e => window.scrollTo(0, scrollY + document.getElementById('chatPane').getBoundingClientRect().bottom - innerHeight + 8)); await p.waitForTimeout(150); { const g = await p.$eval('.avl1', e => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, h: innerHeight }; }); rec('②-7 휴대폰: 한 줄이 글 쓰는 칸 위에 보임', g.t > 200 && g.b < g.h, g); } await shot(p, 'phone-line');
    await p.click('.avl1'); await p.waitForTimeout(200); await shot(p, 'phone-open'); const y = await lay(p); rec('⑦-2 휴대폰 넘침 0 · 단추 44', y.over <= 0 && !y.small.length, y); await ctx.close();
    const z = await up(b, FO, 'center', null, true); rec('②-6 한 번도 안 적은 지점 = 한 줄 없음', !(await z.page.$('.avl1')), ''); await z.ctx.close();
  },
  async house(b) {
    const { page: p, ctx, r, log } = await up(b, HM, 'center', { main: CNT.main }, true); rec('①-9 하우스맨 휴대폰 첫 화면 위 한 줄', /아직 안 적음/.test(await txt(p, '.hm558') || ''), await txt(p, '.hm558')); await shot(p, 'phone-house');
    await p.click('.hm558 [data-av="dlg"]'); await p.waitForTimeout(200); await p.click('#avDlg [data-av="inc"][data-i="topper"]'); await p.click('#avDlg [data-av="inc"][data-i="topper"]'); await shot(p, 'phone-dlg'); const y = await lay(p); rec('⑦-3 적기 창 넘침 0 · 44 · 신관만', y.over <= 0 && !y.small.length && !(await p.$('#avDlg [data-avn^="main"]')), y);
    await p.click('#avDlg [data-av="save"]'); await p.waitForTimeout(600); const fold = await p.$$eval('#avDlg [data-av="fold"]', x => x.length), had = await p.$$eval('#avDlg [data-av="save"]', x => x.length); await p.click('#avDlg [data-av="close"]');
    rec('①-11 적은 뒤에도 창에는 [접기]가 없고 [닫기]로 닫힘', had === 1 && fold === 0 && !(await p.$('#avDlg[open]')), { had, fold }); const s = Object.keys(await all(p, 'stock')).filter(k => /^avc__annex/.test(k)); rec('①-10 적으면 그 줄이 사라짐', s.length === 1 && !(await p.$('.hm558')), await txt(p, '.hm558'));
    await p.evaluate(async ([r, T]) => { await OPS.Store.backend.set('roomSvc', T + '__' + r, { date: T, roomId: r, co: { at: Date.now(), by: '시험프론트' } }); }, [r.a1, r.T]); await p.waitForTimeout(500); rec('⑤-1 퇴실하면 첫 화면에 「회수 확인 1」', /회수 확인 1/.test(await txt(p, '.hm558') || ''), await txt(p, '.hm558'));
    await post(p, no(r.a1) + ' 토퍼 회수했습니다'); const bt = await p.$('.chres [data-av="got"]'); rec('⑤-2 회수 글 아래 [회수함]', !!bt, await p.$$eval('.chres', L => L.map(e => e.innerText))); if (bt) await p.click('.chres [data-av="got"]'); await p.waitForTimeout(600);
    const w = await all(p, 'stock'), a = w['avr__annex__dva']; rec('⑤-3 [회수함] = 회수 기록 1건 · 지금 가능 +1 · 불출 기록은 그대로', a && a.items.topper === 1 && a.how === 'all' && (await p.evaluate(() => OPS.Avail.snap().annex.I.topper.r.n)) === 3 && !(await all(p, 'deliveries')).dva.updatedAt, a); rec('⑤-4 오류 0', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x))); await ctx.close();
  },
  async back(b) {
    const { page: p, ctx, r } = await up(b, HK, 'work', CNT), n = () => p.evaluate(() => ({ t: OPS.Avail.snap().main.I.topper.r.n, p: OPS.Avail.snap().main.I.pillow.r.n, d: OPS.Avail.snap().main.I.topper.due }));
    await p.evaluate(async ([a, c, d, T]) => { const s = (r, o) => OPS.Store.backend.set('roomSvc', T + '__' + r, Object.assign({ date: T, roomId: r }, o)); await s(a, { co: { at: Date.now(), by: '시험' } }); await s(c, { rmChg: { at: Date.now(), by: '시험', to: d, why: 'etc', live: true } }); }, [r.r1, r.r3, r.r4, r.T]); await p.waitForTimeout(500);
    let c = await txt(p, '.av558'); rec('⑤-5 회수 확인 2(퇴실 · 룸체인지) · 지난 손님 것(5개)은 없음', /회수 확인 2/.test(c) && c.includes('룸체인지 → ' + no(r.r4) + '호') && !/토퍼 [56]/.test(c.split('회수 확인')[1]), c); await shot(p, 'pc-back');
    await p.click(`[data-av="mv"]`); await p.waitForTimeout(400); let v = await n(); rec('⑤-6 [새 방으로 가져감] = 창고 수 그대로', v.t === 4 && (await all(p, 'stock')).avr__main__dv3.to === r.r4, v);
    await p.click('[data-av="part"]'); await p.fill('#avp-pillow', '1'); await p.click('[data-av="partok"]'); await p.waitForTimeout(400); v = await n(); const w = (await all(p, 'stock')).avr__main__dv1; rec('⑤-7 일부만: 베개 1 회수 · 1 못 받음', v.t === 5 && v.p === 7 && w.lost.pillow === 1 && w.items.pillow === 1, [v, w.lost]);
    await p.click('.av558 .did summary'); await p.click('[data-av="undo"] >> nth=0'); await p.waitForTimeout(400); v = await n(); c = await txt(p, '.av558'); rec('⑤-8 회수 취소 → 다시 회수 확인으로', /회수 확인 1/.test(c), [v, c]);
    await p.click('.av558 [data-av="edit"]'); await p.click('.av558 [data-av="ext"]'); await p.selectOption('#avx-i', 'mat'); await p.fill('#avx-q', '2'); await p.click('[data-av="extok"]'); await p.waitForTimeout(400); const x = await p.evaluate(() => OPS.Avail.snap().main.I.mat); rec('⑤-9 직접 더한 회수 예정 +2 → [회수함] → 지금 가능 +2', x.due === 2, x.due); await p.click('[data-av="xgot"]'); await p.waitForTimeout(400); rec('⑤-10', (await p.evaluate(() => OPS.Avail.snap().main.I.mat.r.n)) === 7, ''); await ctx.close();
  },
  async widths(b) {   // ⑧ 새 배치(541)에서 폭마다: 한 줄이 채팅 칸 안 · 글 쓰는 칸 바로 위 · 겹침 · 잘림 없음 · 펼친 표가 화면 안
    const { page: p, ctx } = await up(b, FO, 'center', CNT);
    for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(450); await p.evaluate(() => { [...document.querySelectorAll('button')].filter(e => e.textContent.trim() === '다시 연결').forEach(e => { const c = e.closest('section,.card,.warnbox') || e.parentElement; c.style.display = 'none'; }); dispatchEvent(new Event('resize')); }); await p.waitForTimeout(400);
      if (await p.$('.avp')) await p.click('.avl1'); await shot(p, 'w' + w); await p.click('.avl1'); await p.waitForTimeout(150); await shot(p, 'w' + w + '-open');
      const g = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), l = r('.avl1'), c = r('#chatPane'), i = r('#chatIn'), o = r('.avp'), e = document.querySelector('.avl1'), K = [...e.children].filter(x => !x.hidden); return { hero: document.body.classList.contains('heroon'), inp: Math.round(i.bottom), pane: Math.round(c.width), feed: Math.round(r('#chatFeed').height), in: l.left >= c.left - 1 && l.right <= c.right + 1, above: l.bottom <= i.top + 1 && i.top - l.bottom < 30, vis: i.bottom <= innerHeight, over: e.scrollWidth - e.clientWidth, hit: K.some((x, n) => n && x.getBoundingClientRect().left < K[n - 1].getBoundingClientRect().right - .5), open: o.top >= 0 && o.bottom <= l.top + 1, side: document.documentElement.scrollWidth - innerWidth }; });
      rec('⑧ ' + w + '폭', g.in && g.above && g.vis && g.over <= 1 && !g.hit && g.open && g.side <= 0, Object.assign(g, { t: await txt(p, '.avl1') }));
    }
    await ctx.close();
  },
  async others(b) {
    for (const [n, w] of [['메이드', { dept: 'HK', name: '시험메이드', homeB: 'main' }], ['시설', { dept: 'FM', name: '시험시설' }]]) { const { ctx, page } = await open(b, { role: w.dept.toLowerCase(), mobile: true }); await page.evaluate(a => { OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', owner: false, head: false, lead: false, allowed: [a.dept] }, a); }, w); await seed(page, CNT); await page.waitForTimeout(400); rec('⑥-2 ' + n + ' 화면에는 없음', !(await page.$('.avl1,.av558,.hm558')), ''); await ctx.close(); }
  }
};
(async () => { const b = await chromium.launch(), only = process.argv[2]; await Promise.all(Object.keys(T).filter(k => !only || k === only).map(k => T[k](b).catch(e => rec(k + ' 멈춤', false, e.message)))); await b.close(); console.log(`결과: ${R.filter(Boolean).length}/${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1); })();
