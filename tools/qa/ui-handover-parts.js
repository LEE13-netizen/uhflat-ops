// 2026-12-21 결정 207 = 가(인수인계 · 청소 · 시설 · 이슈 네 칸) — 리허설 R12에서 구현이 빠진 것을 찾아 만듦. Ops 11기 판단 가: 저장은 memo 한 칸 + 줄 맨 앞 머리표(DB 변경 없음)
//   ① [근무 끝] 창에 네 칸(모두 선택) · 남은 글자 수(합계 1000자) · 넘으면 저장 안 함
//   ② 저장 = memo 한 칸 "인수인계 글\n[청소] …\n[이슈] …"(빈 칸 없음 · 카드번호 가림 그대로)
//   ③ 받는 쪽 「인수인계 받기」 창 · 인수인계 기록 · 보관함 「인수인계」: 칸별로 나뉘어 보이고 빈 칸은 안 보임
//   ④ 머리표 없는 옛 기록은 「인수인계」 칸으로 그대로 · 글 안 줄이 머리표로 시작해도 칸이 잘못 나뉘지 않음
//   시험 자료는 지어낸 값(seed)
const { chromium, go } = require('./ui-common.js');
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const hvs = p => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:handovers') || '{}')).sort((a, b) => a.at - b.at));
async function tab(ctx, time, me) {
  const p = await ctx.newPage(); await p.clock.install({ time: new Date(`${D}T${time}:00+09:00`) });
  await p.addInitScript(me => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:FO', me); localStorage.setItem('opsFrameUi:staffTest', '1'); ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); }, me);
  const log = []; p.on('pageerror', e => log.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.goto(URL + '#fo'); await p.waitForTimeout(800);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(700); }
  p.__log = log; return p;
}
(async () => {
  const b = await chromium.launch(), S = process.env.S, fs = require('fs'), seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, seed);
  const errs = [];
  // 옛 한 칸 기록(머리표 없음)을 하나 먼저 — 오전 근무가 남긴 것
  { const p = await tab(ctx, '09:00', '박오전');
    await p.evaluate(async D => { await OPS.Store.add('handovers', { dept: 'FO', date: D, at: Date.now() - 3600000, shiftStart: Date.now() - 7200000, by: '옛근무', uid: '', role: 'FO', memo: '옛 메모 한 칸 그대로', why: '', leftTotal: 0, left: [], other: [], rule: 3, propertyId: OPS.CTX.propertyId }); }, D);
    errs.push(...p.__log); await p.close(); }
  const p = await tab(ctx, '17:50', '박주간');
  { const x = p.locator('#dlg [data-duty="start"]').first(); if (await x.count()) { await x.click(); await p.waitForTimeout(800); } }
  await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  if (!(await p.evaluate(() => !!document.querySelector('.dutycell [data-duty="end"]')))) { await p.evaluate(() => { const e = [...document.querySelectorAll('[data-duty="start"]')].find(x => x.getBoundingClientRect().width > 0); if (e) e.click(); }); await p.waitForTimeout(900); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); }
  await p.evaluate(() => { const e = document.querySelector('.dutycell [data-duty="end"]'); e.click(); }); await p.waitForTimeout(600);
  const f = await p.evaluate(() => { const d = document.getElementById('dlg'); return { labs: [...d.querySelectorAll('.hvmf')].map(l => l.childNodes[0].textContent.trim()), ids: [...d.querySelectorAll('.hvmf textarea')].map(t => t.id), left: (d.querySelector('#hvLeft') || {}).textContent || '' }; });
  rec('① [근무 끝] 창: 네 칸(인수인계 · 청소 · 시설 · 이슈) · 「인수인계」 칸 id는 예전 그대로(#hvMemo) · 남은 글자 1000자', f.labs.join(',') === '인수인계,청소,시설,이슈' && f.ids[0] === 'hvMemo' && /남은 글자 1000자/.test(f.left), JSON.stringify(f));
  await p.fill('#hvMemo-fm', 'x'.repeat(1001)); await p.waitForTimeout(150);
  const over = await p.evaluate(() => document.getElementById('hvLeft').textContent);
  if (await p.locator('#hvWhy').count()) { await p.locator('[data-hvwhy]').first().click(); }
  await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(500);
  rec('① 합계 1000자를 넘으면 "n자 넘음" · 저장 안 함', /\d+자 넘음/.test(over) && (await hvs(p)).length === 1, over);
  await p.fill('#hvMemo-fm', '');
  await p.fill('#hvMemo', '1207호 23시 도착 예정\n[청소] 이 줄은 글 안에서 머리표로 시작');
  await p.fill('#hvMemo-clean', '1504호 재실 15시 이후. 카드번호 1234-5678-9012-3456');
  await p.fill('#hvMemo-issue', '1203호 소음 불만');
  await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(800);
  const L = await hvs(p), h = L[L.length - 1] || {};
  rec('② 저장 = memo 한 칸 · 줄 맨 앞 머리표([청소] · [이슈]) · 빈 칸([시설]) 없음 · 카드번호 가림 · 글 안 머리표 줄은 앞에 빈칸', L.length === 2 && /^1207호 23시 도착 예정\n \[청소\] 이 줄은/.test(h.memo) && /\n\[청소\] 1504호 재실/.test(h.memo) && /\n\[이슈\] 1203호 소음 불만$/.test(h.memo) && !/\[시설\]/.test(h.memo) && !/9012/.test(h.memo) && !h.parts, JSON.stringify(h.memo));
  await go(p, 'shift'); await p.waitForTimeout(400);
  const recs = await p.evaluate(() => [...document.querySelectorAll('.hvr')].map(r => [...r.querySelectorAll('.hvpart')].map(x => x.textContent.replace(/\s+/g, ' ').trim())));
  const newR = recs.find(x => x.some(t => /1207호/.test(t))) || [], oldR = recs.find(x => x.some(t => /옛 메모/.test(t))) || [];
  rec('③ 인수인계 기록: 칸별 줄(인수인계 · 청소 · 이슈, 시설 없음) · 글 안 머리표 줄은 「인수인계」 칸에 남음', newR.length === 3 && /^인수인계 1207호/.test(newR[0]) && /\[청소\] 이 줄은/.test(newR[0]) && /^청소 1504호/.test(newR[1]) && /^이슈 1203호/.test(newR[2]), JSON.stringify(newR));
  rec('④ 머리표 없는 옛 기록은 「인수인계」 칸 하나로', oldR.length === 1 && /^인수인계 옛 메모 한 칸 그대로$/.test(oldR[0]), JSON.stringify(oldR));
  // 보관함 「인수인계」
  await go(p, 'rooms'); await p.waitForTimeout(400);
  await p.evaluate(() => { const c = [...document.querySelectorAll('[data-ak]')].find(x => x.dataset.ak === 'hand'); if (c) c.click(); }); await p.waitForTimeout(500);
  const ar = await p.evaluate(() => document.getElementById('view').innerText.replace(/\s+/g, ' '));
  rec('③ 보관함 「인수인계」: "인수인계: … · 청소: … · 이슈: …"(시설 없음)', /인수인계: 1207호/.test(ar) && /청소: 1504호/.test(ar) && /이슈: 1203호/.test(ar) && !/시설: /.test(ar), (ar.match(/인수인계: 1207[^]{0,120}/) || [''])[0]);
  errs.push(...p.__log); await p.close();
  // 받는 쪽(야간 22:10)
  const q = await tab(ctx, '22:10', '김야간');
  { const x = q.locator('#dlg [data-duty="start"]').first(); if (await x.count()) { await x.click(); await q.waitForTimeout(900); } }
  const rv = await q.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? { h3: (d.querySelector('h3') || {}).textContent || '', parts: [...d.querySelectorAll('.hx li .t')].map(x => x.textContent.replace(/\s+/g, ' ').trim()) } : null; });
  rec('③ 받는 쪽 「인수인계 받기」 창: 한 줄이 한 건 · 칸 이름이 붙고 빈 칸(시설)은 안 보임', rv && /인수인계 받기/.test(rv.h3) && rv.parts.some(t => /^공통청소1504호/.test(t) || /^(본관|신관|동 모름)청소1504호/.test(t)) && rv.parts.some(t => /^(공통|본관|신관|동 모름)이슈1203호/.test(t)) && !rv.parts.some(t => /시설/.test(t)), JSON.stringify(rv));
  errs.push(...q.__log);
  rec('화면 오류 0', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `ui-handover-parts: 실패 ${n}/${R.length}` : `ui-handover-parts: 통과 ${R.length}/${R.length}`); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
