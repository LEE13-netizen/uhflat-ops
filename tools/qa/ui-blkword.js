// 예약표에 「객실보수」처럼 적힌 밤(질문 606): 공실이 아니라 그 글자를 보이고, 오늘 밤 공실에 세지 않고, 룸체인지가 권하지 않는다. 모두 지어낸 자료
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = [], rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : typeof note === 'string' ? note : JSON.stringify(note)).slice(0, 400)}`); };
const D = '2026-12-02', A = 'main-1002', B = 'main-1003', C = 'main-1004', E = 'main-1001', SHOT = process.env.SHOT;
async function start(b, o) {
  const x = await boot(b, Object.assign({ busy: false, time: D + 'T10:00:00+09:00' }, o)), page = x.page;
  await page.evaluate(async ([D, A, B, C, E]) => {
    const g = window.__guardRole; window.__guardRole = 'MG';
    const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main, day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D], add = k => new Date(Date.parse(D) + k * 864e5).toISOString().slice(0, 10);
    for (const id of [A, B, C, E]) P.rooms[id] = Object.assign({}, P.rooms[id], { b: 'main', no: id.slice(5), type: '가짜 타입', hid: false });
    const put = (id, stay, flags) => { day.rooms[id] = { stay, clean: stay === '연박' ? '재실청소' : stay === '퇴실' ? '객실청소' : '', flags }; if (day.cleanSheet) delete day.cleanSheet[id]; };
    put(A, '연박', []); put(B, '공실', ['예약표 표기 객실보수']); put(C, '공실', []); put(E, '퇴실', ['예약표 표기 배정불가']);
    const rooms = Object.assign({}, { [A]: [[add(-1), add(4)]], [B]: [[add(-1), add(9), 1]], [E]: [[add(-2), D], [D, add(9), 1]] });
    await OPS.Store.set('property', 'main', P); await OPS.Store.set('roomDays', D, day); await OPS.Store.set('stayIndex', 'main', { from: add(-30), to: add(60), at: Date.now(), borders: true, rooms }); window.__guardRole = g;
  }, [D, A, B, C, E]);
  await page.waitForTimeout(500); return x;
}
(async () => {
  const b = await chromium.launch();
  for (const o of [{}, { w: 390, h: 844 }]) {
    const nm = o.w ? '휴대폰' : 'PC', { page, ctx, log } = await start(b, o);
    await goTab(page, 'board'); await page.waitForTimeout(600);
    if (o.w) { await page.evaluate(() => { const e = [...document.querySelectorAll('[data-fpo]')].find(x => /main/.test(x.dataset.fpo) && /10$/.test(x.dataset.fpo)); if (e) e.click(); }); await page.waitForTimeout(500); }
    const cell = id => page.evaluate(id => { const e = [...document.querySelectorAll(`[data-room="${id}"],[data-fps="${id}"]`)].find(x => x.offsetParent); return e ? { say: e.getAttribute('aria-label') || '', txt: e.innerText.replace(/\s+/g, ' '), cls: e.className } : null; }, id);
    const c = await cell(B), v = await cell(C), t = await cell(E);
    rec(`① ${nm} 운영판: 못 파는 방은 「객실보수」, 공실이라고 하지 않음`, c && /객실보수/.test(c.say) && !/공실/.test(c.say + c.txt) && /s-ooo/.test(c.cls), c);
    if (!o.w) rec('① PC 칸 글자도 「객실보수」', /객실보수/.test(c.txt), c.txt);
    rec(`① ${nm} 진짜 빈방은 그대로 공실`, v && /공실/.test(v.say) && /s-vac/.test(v.cls), v);
    rec(`① ${nm} 오늘 나가는 방은 퇴실(청소할 일이 가려지지 않음)`, t && /퇴실/.test(t.say) && /s-out/.test(t.cls), t);
    if (SHOT) await page.evaluate(i => [...document.querySelectorAll(`[data-room="${i}"],[data-fps="${i}"]`)].find(x => x.offsetParent).scrollIntoView({ block: 'center' }), B);
    if (SHOT) await page.screenshot({ path: `${SHOT}/blk-${nm}.png` });
    await page.evaluate(i => { const e = document.createElement('button'); e.dataset.room = i; document.getElementById('view').appendChild(e); e.click(); e.remove(); }, B); await page.waitForTimeout(400);
    const w = await page.evaluate(() => document.querySelector('#dlg .rs').innerText.replace(/\s+/g, ' ')); rec(`② ${nm} 객실 창: 객실보수, 공실 · 밤 공실이라고 하지 않음`, /객실보수/.test(w) && !/공실/.test(w), w);
    await page.evaluate(() => document.getElementById('dlg').close()); await page.waitForTimeout(200);
    await page.evaluate(i => { const e = document.createElement('button'); e.dataset.room = i; document.getElementById('view').appendChild(e); e.click(); e.remove(); }, A); await page.waitForTimeout(400);
    await page.evaluate(() => { const e = [...document.querySelectorAll('#dlg button')].find(x => /룸체인지/.test(x.innerText)); e.click(); }); await page.waitForTimeout(600);
    const m = await page.evaluate(() => (document.querySelector('.rmv') || { innerText: '' }).innerText.replace(/\s+/g, ' ')); rec(`③ ${nm} 룸체인지: 빈방 1004를 권하고 객실보수 1003 · 배정불가 1001은 권하지 않음`, /1004호/.test(m) && !/100[13]호/.test(m), m);
    const err = (log || []).filter(x => /pageerror|TypeError/.test(String(x))); rec(`④ ${nm} 화면 오류 없음`, !err.length, err); await ctx.close();
  }
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR]', e.message); process.exit(1); });
