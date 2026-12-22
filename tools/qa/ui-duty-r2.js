// 2026-12-22 시험 운영 2차 리허설 B2 · B3 — 근무 상태(가짜 자료 · 시험 · 운영 DB에 연결하지 않음)
//   B2 ① [근무 끝](인수인계하고 근무 끝) 직후 같은 사람에게 근무 시작 창이 다시 뜨지 않음 — 로그인 직후 주간 시작 기본값(07:00)과
//         설정을 받은 뒤 값(08:00)이 달라 "이번 근무에 이미 물었음" 표시가 어긋나던 것(08시대 리허설 재현과 같은 꼴)
//      ② 이 기기의 "물었음" 기록이 없어도(다른 탭 · 새 기기) 이번 근무에 근무 끝까지 한 사람에게는 자동 창 없음 · [근무 시작]은 띠로 그대로
//      ③ 다음 근무(야간 시작 뒤)에는 다시 물음
//   B3 ④ 근무 중 새로고침 — 근무 기록을 받기 전(늦게 옴)에는 "근무 시작 전입니다 [근무 시작]"이 한 번도 그려지지 않음 · 받은 뒤 근무 중 화면
//      ⑤ 그 사이 근무 시작이 눌려도(다른 길) 근무 기록이 겹치지 않음(받기 전에는 근무 시작을 쓰지 않음)
// 이름은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const ME = '박근무';
// 근무 기록(duty) 읽기를 ms만큼 늦추는 장치: js/store.js가 OPS.Store를 놓을 때 watchWhere("duty")를 감싼다
const DELAY = ms => { const O = window.OPS = window.OPS || {}; let v; Object.defineProperty(O, 'Store', { configurable: true, get() { return v; }, set(x) { v = x; if (!x || x.__dly) return; const w = x.watchWhere.bind(x); x.watchWhere = (c, f, val, fn, onErr) => c === 'duty' ? w(c, f, val, L => setTimeout(() => fn(L), ms), onErr) : w(c, f, val, fn, onErr); x.__dly = 1; } }); };
async function tab(ctx, time, { ask = true, delay = 0, clearAsk = false } = {}) {
  const p = await ctx.newPage(); await p.clock.install({ time: new Date(`${D}T${time}:00+09:00`) });
  await p.addInitScript(([me, ask, clearAsk]) => { ask ? localStorage.setItem('opsFrameUi:dutyAskTest', '1') : localStorage.removeItem('opsFrameUi:dutyAskTest'); localStorage.setItem('opsFrameUi:dutyMe:FO', me); localStorage.setItem('opsFrameUi:staffTest', '1'); if (clearAsk) { localStorage.removeItem('opsFrameUi:dutyAsk:FO'); localStorage.removeItem('opsFrameUi:dutyHide'); } }, [ME, ask, clearAsk]);
  if (delay) await p.addInitScript(DELAY, delay);
  // 화면에 "근무 시작 전입니다"가 한 번이라도 그려지면 센다(새로고침 직후 잠깐 보이는 것까지)
  await p.addInitScript(() => { window.__pre = 0; new MutationObserver(() => { if (document.querySelector('.dutybar') && /근무 시작 전입니다/.test(document.querySelector('.dutybar').textContent)) window.__pre++; }).observe(document, { subtree: true, childList: true, characterData: true }); });
  const log = []; p.on('pageerror', e => log.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL + '#fo'); await p.waitForTimeout(800);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(700); }
  p.__log = log; return p;
}
const dlgTxt = p => p.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? document.getElementById('dlgBody').innerText.replace(/\s+/g, ' ') : ''; });
const duty = p => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}')).filter(e => e.name === '박근무').sort((a, b) => a.at - b.at).map(e => e.type).join(','));
const endShift = async p => {
  if (!(await p.locator('#sideDuty [data-duty="end"]').isVisible().catch(() => false))) { const m = p.locator('#menuBtn:visible, #rail .rmenu:visible').first(); if (await m.count()) { await m.click(); await p.waitForTimeout(450); } }
  await p.locator('#sideDuty [data-duty="end"], #rail [data-duty="end"]').filter({ visible: true }).first().click(); await p.waitForTimeout(500);
  const w = p.locator('#hvWhy'); if (await w.count()) await w.fill('다음 근무에서 이어서');
  await p.locator('#hvForm button[type=submit]').click(); await p.waitForTimeout(900);
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, seed);

  // ① 08:10 로그인 → 근무 시작 창 → [근무 시작] → (설정을 받아 주간 시작 시각이 바뀜) → [근무 끝] → 창 다시 안 뜸
  const p = await tab(ctx, '08:10');
  const t0 = await dlgTxt(p);
  if (/근무를 시작합니다/.test(t0)) { await p.locator('#dlg [data-duty="start"]').first().click(); await p.waitForTimeout(700); }
  const ds0 = await p.evaluate(() => window.OPS.CTX.dayStart);
  await p.evaluate(() => { window.OPS.CTX.dayStart = window.OPS.CTX.dayStart === '08:00' ? '07:00' : '08:00'; });   // 로그인 직후 값 ↔ 설정 값이 다른 경우(07:00 ↔ 08:00)
  await endShift(p);
  const t1 = await dlgTxt(p), d1 = await duty(p);
  rec('B2 ① 08:10 근무 시작 → 주간 시작 시각이 바뀜(' + ds0 + ' ↔ 다른 값) → [인수인계하고 근무 끝] = 근무 시작 창 다시 안 뜸 · 기록 start,end', /근무를 시작합니다/.test(t0) && !/근무를 시작합니다/.test(t1) && d1 === 'start,end', JSON.stringify({ t0: t0.slice(0, 40), t1: t1.slice(0, 60), d1 }));
  await p.waitForTimeout(1500); const t1b = await dlgTxt(p);
  rec('B2 ① 조금 뒤 다시 그려도(실시간 · 시계) 창 없음', !/근무를 시작합니다/.test(t1b), t1b.slice(0, 60));
  await p.close();

  // ② 이 기기의 "물었음" 기록 없이(새 기기 흉내) 같은 근무 안 09:00 로그인 → 자동 창 없음, [근무 시작]은 띠에 그대로(직접 누르면 다시 시작할 수 있음)
  const q = await tab(ctx, '09:00', { clearAsk: true });
  const t2 = await dlgTxt(q), bar2 = await q.evaluate(() => { const e = document.querySelector('.dutybar'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  rec('B2 ② 이번 근무에 근무 끝까지 한 사람 = 새 기기에서도 자동 근무 시작 창 없음 · 띠 "근무 시작 전입니다 [근무 시작]"은 그대로', !/근무를 시작합니다/.test(t2) && /근무 시작 전입니다/.test(bar2) && /근무 시작/.test(bar2), JSON.stringify({ t2: t2.slice(0, 40), bar2: bar2.slice(0, 80) }));
  await q.close();

  // ③ 다음 근무(야간 22:00 뒤 22:10) = 다시 물음
  const r = await tab(ctx, '22:10');
  const t3 = await dlgTxt(r);
  rec('B2 ③ 다음 근무(22:10)에는 근무 시작 창이 다시 뜸', /근무를 시작합니다/.test(t3), t3.slice(0, 60));
  if (/근무를 시작합니다/.test(t3)) { await r.locator('#dlg [data-duty="start"]').first().click(); await r.waitForTimeout(700); }
  const d3 = await duty(r); await r.close();

  // ④ 근무 중(22:10 시작) 새로고침 — 근무 기록이 3초 늦게 옴: "근무 시작 전입니다"가 한 번도 그려지지 않고, 받은 뒤 근무 중([근무 끝])
  const s = await tab(ctx, '22:20', { delay: 3000 });
  const early = await s.evaluate(() => ({ pre: window.__pre, bar: !!document.querySelector('.dutybar'), startBtn: [...document.querySelectorAll('[data-duty="start"]')].filter(e => e.offsetParent).length, dlg: document.getElementById('dlg').open }));
  // ⑤ 그 사이 근무 시작을 누르는 길(다른 화면 단추)이 있어도 기록을 쓰지 않음
  await s.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.setAttribute('data-duty', 'start'); x.textContent = 'x'; document.body.appendChild(x); x.click(); setTimeout(() => x.remove(), 50); });
  await s.waitForTimeout(400); const fl = await s.evaluate(() => (document.getElementById('opsToast') || {}).textContent || '');
  await s.waitForTimeout(3500);
  const late = await s.evaluate(() => ({ pre: window.__pre, end: [...document.querySelectorAll('[data-duty="end"]')].filter(e => e.offsetParent || e.closest('#sideDuty')).length, dlg: document.getElementById('dlg').open ? document.getElementById('dlgBody').innerText.slice(0, 40) : '' }));
  const d5 = await duty(s);
  rec('B3 ④ 근무 기록 받기 전(3초): "근무 시작 전입니다" 0번 · 보이는 [근무 시작] 0 · 근무 시작 창 없음', early.pre === 0 && !early.bar && early.startBtn === 0 && !early.dlg, JSON.stringify(early));
  rec('B3 ④ 받은 뒤: 근무 중([근무 끝]) · "근무 시작 전입니다" 끝까지 0번 · 창 없음', late.pre === 0 && late.end >= 1 && !late.dlg, JSON.stringify(late));
  rec('B3 ⑤ 받기 전 근무 시작 누름 = 기록 안 씀(안내 한 줄) · 근무 기록 겹침 없음(start,end,start 그대로)', d3 === 'start,end,start' && d5 === d3 && /불러오는 중/.test(fl), JSON.stringify({ d3, d5, fl: fl.slice(0, 60) }));
  rec('화면 오류 없음', ![p, q, r, s].some(x => x.__log.length), [p, q, r, s].map(x => x.__log.join(' | ')).join(' / '));
  await s.close(); await ctx.close(); await b.close();
  const f = R.filter(x => !x).length; console.log(`\n결과: ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
})();
