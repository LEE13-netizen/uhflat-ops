// [MMDD 청소표 만들기] 단추 한 번(2026-12-24 대표 원문 "청소표 제작 너무 어려운데 ? 좀 훨씬 쉽게 해주면 안돼 ?") — 가짜 자료만
//   ① 서버 스위치가 꺼져 있으면(운영에서 켜기 전) 예전 화면 그대로 · 단추 없음  ② 켜면 큰 단추 하나 · 손으로 만들기는 접힘
//   ③ 누름 1번 → 만드는 중 → (10초 확인) → 만들었습니다 · 구글에서 열기 · 열어서 볼 것  ④ 멈춤 · 12분 · 거절 문구 = 까닭 + 다음 할 일  ⑤ 휴대폰 넘침 0 · 단추 44px 이상
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02', T = '2026-12-03', FID = 'f'.repeat(44);
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch();
  const run = async (w, on, row) => {
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T23:30:00+09:00', bmode: '' });
    await page.setViewportSize({ width: w, height: w < 600 ? 844 : 900 });
    await page.evaluate(([on, row, T]) => { window.OPS.Auth = { kind: 'personal', uid: 'u-x', name: '가짜', role: 'staff', dept: 'FO', allowed: ['FO'], owner: false, head: false, lead: false, admin: false };
      window.__ctmOne = on; const F = window.__ctmFakeMake = { row, n: 0, press: d => { if (F.deny) throw new Error(F.deny); F.n++; F.date = d; F.row = { status: 'wait', req_name: '가짜', req_at: new Date().toISOString() }; } }; }, [on, row || null, T]);
    await go(page, 'svc'); await page.waitForTimeout(700);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    await page.click('[data-ctm="open"]'); await page.waitForTimeout(900);
    return { ctx, page, log };
  };
  const txt = p => p.evaluate(() => { const c = document.getElementById('ctmCard'), m = c.querySelector('.ctm-man'), k = c.cloneNode(true); const x = k.querySelector('.ctm-man'); if (x) x.remove(); return { t: k.textContent.replace(/\s+/g, ' '), man: !!m, open: !!(m && m.open), big: [...c.querySelectorAll('.ctm-big')].map(e => ({ t: e.textContent, h: e.getBoundingClientRect().height, href: e.href || '' })) }; });
  const set = (p, row) => p.evaluate(r => { window.__ctmFakeMake.row = r; }, row), reopen = async p => { await p.click('[data-ctm="close"]'); await p.waitForTimeout(200); await p.click('[data-ctm="open"]'); await p.waitForTimeout(800); };
  { const { ctx, page } = await run(1440, false); const v = await txt(page);
    rec('① 꺼짐: 큰 단추 없음 · 접지 않은 예전 화면', !v.big.length && !v.man && /본관|객실 자료/.test(v.t), v.t.slice(0, 120)); await ctx.close(); }
  { const { ctx, page } = await run(1440, 'err'); let v = await txt(page);
    rec('① 스위치를 못 물음: 까닭 한 줄 + 손으로 만들기', !v.big.length && /단추를 확인하지 못했습니다/.test(v.t), v.t.slice(0, 120));
    await page.evaluate(() => { window.__ctmOne = true; }); await reopen(page); v = await txt(page); rec('① 다시 열면 단추가 나옴', v.big.length === 1, '');
    await page.evaluate(() => { window.__ctmOne = false; }); await page.click('.ctm-big'); await page.waitForTimeout(500); v = await txt(page);
    rec('① 열어 둔 사이 끔: 요청을 남기지 않고 손으로 만들기로', (await page.evaluate(() => window.__ctmFakeMake.n)) === 0 && !v.big.length && !v.man, v.t.slice(0, 120)); await ctx.close(); }
  // 로그인한 화면이 서버 함수에 묻는 것: 옛 서버(401) = 조용히 꺼짐 · 켜짐 · 끊김
  { const { ctx, page } = await run(1440, false); const got = await page.evaluate(async () => { const out = []; const keep = window.OPS.SB, ask = async r => { window.OPS.SB = { functions: { invoke: async (n, o) => { out.push([n, JSON.stringify(o.body)]); if (r instanceof Error) throw r; return r; } } }; const v = await window.OPS._ctmAsk(); window.OPS.SB = keep; return v; };
      return [await ask({ data: { on: true } }), await ask({ data: { on: false } }), await ask({ data: { on: 'true' } }), await ask({ error: { context: { status: 401 } } }), await ask({ error: { name: 'FunctionsFetchError' } }), await ask(new Error('x')), out[0].join()]; });
    rec('① 서버에 묻기: 켜짐 · 꺼짐 · 이상한 값 = 꺼짐 · 옛 서버 401 = 꺼짐 · 끊김 = 못 물음', got.join('|') === 'on|off|off|off|err|err|gsheet-sync,{"step":"switch"}', got.join('|')); await ctx.close(); }
  for (const w of [1440, 390]) { const { ctx, page, log } = await run(w, true); let v = await txt(page);
    rec(`② ${w}: 큰 단추 하나 [1203 청소표 만들기] · 손으로 만들기는 접힘`, v.big.length === 1 && v.big[0].t === '1203 청소표 만들기' && v.big[0].h >= 44 && v.man && !v.open, JSON.stringify(v.big));
    rec(`② ${w}: 누르기 전 할 일 한 줄(정산 · 린넨 먼저)`, /정산 · 린넨 탭과 예약표 메모의 연락처를 다 적은 뒤/.test(v.t), '');
    // 2026-12-24 대표 "진짜 최악인데" → 처음 보이는 글 = 제목 · 날짜 · 단추 · 한 줄 · 닫힌 손 방식 한 줄뿐
    const first = await page.evaluate(() => { const c = document.getElementById('ctmCard'); return { t: c.innerText.replace(/\s+/g, ' ').trim(), h: c.getBoundingClientRect().height }; });
    rec(`② ${w}: 처음 보이는 것 = 날짜 · 단추 하나 · 한 줄 · 「안 될 때 손으로 만들기」 닫힌 한 줄뿐`, first.t.replace(/[▾]/g, '').trim() === '내일 청소표 만들기 ‹ 12/3(목) › 닫기 1203 청소표 만들기 오늘 표의 정산 · 린넨 탭과 예약표 메모의 연락처를 다 적은 뒤 누르세요 안 될 때 손으로 만들기' && first.h < 320, first.h + ' ' + first.t);
    await page.click('.ctm-big'); await page.waitForTimeout(500); v = await txt(page);
    const n = await page.evaluate(() => [window.__ctmFakeMake.n, window.__ctmFakeMake.date]);
    rec(`③ ${w}: 누름 1번 → 요청 1번(12/3) · "만드는 중 · 최대 5분" · 단추가 사라져 두 번 못 누름`, n[0] === 1 && n[1] === T && /1203 청소표 만드는 중 · 최대 5분/.test(v.t) && !v.big.length, v.t.slice(0, 160));
    await set(page, { status: 'made', rows_main: 91, rows_annex: 136, done_at: new Date(Date.parse(D + 'T23:34:00+09:00')).toISOString(), msg: JSON.stringify({ f: FID, p: '402', o: '1203', g: '305,306', gn: 9, ...(w > 600 ? { c: 1 } : { k: '412,607', kn: 28, r: 1 }) }) });
    await page.clock.runFor(10500); await page.waitForTimeout(500); v = await txt(page);
    rec(`③ ${w}: 다시 누르지 않아도 10초 안에 "만들었습니다 · 본관 91실 · 신관 136실" · [구글에서 열기]`, /✓ 1203 청소표를 만들었습니다본관 91실 · 신관 136실/.test(v.t) && v.big.length === 1 && v.big[0].t === '구글에서 열기' && v.big[0].href === `https://docs.google.com/spreadsheets/d/${FID}/edit`, v.t.slice(0, 200));
    rec(`③ ${w}: ※확인은 접힌 한 줄로`, !!(await page.$('#ctmCard > .ctm-rv:not([open])')) && /※확인 \d+건 보기/.test(v.t), '');
    rec(`③ ${w}: 열어서 볼 것 = 비번 모르는 방 · 퇴실이라 옮기지 않은 고정 메모 · 새 표에 없는 방(외 7실) · ${w > 600 ? '연락처 못 넣음' : '연락처가 빈 방 28실'}`, /비번을 모르는 방 402/.test(v.t) && /퇴실이라 옮기지 않은 고정 메모 1203/.test(v.t) && /305 · 306 외 7실/.test(v.t) && (w > 600 ? /연락처를 넣지 못했습니다/.test(v.t) && !/연락처가 빈 방/.test(v.t) : /연락처가 빈 방 412 · 607 외 26실/.test(v.t) && !/연락처를 넣지 못했습니다/.test(v.t)), v.t.slice(150, 480));
    rec(`③ ${w}: 전날 표를 다시 못 읽었을 때만 늦은 완료 안내`, /늦은 완료 표시를 못 읽었습니다 ?— 21시 뒤에 끝낸 전체재실 방은 새 표에서 재실청소로/.test(v.t) === (w < 600), v.t.slice(150, 600));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    rec(`⑤ ${w}: 넘침 0 · 화면 오류 0`, over <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${over} ${log.filter(l => /pageerror/.test(l)).join(' ')}`);
    if (process.env.SHOT) await page.locator('#ctmCard').screenshot({ path: `${process.env.SHOT}/press-made-${w}.png` });
    if (w === 1440) {
      await page.click('.ctm-man > summary'); await page.waitForTimeout(300); await page.evaluate(() => window.__ctmFakeMake); await reopen(page);
      await set(page, { status: 'held', code: 'hold', msg: '예약표가 크게 바뀌어 확인을 기다리는 중 — 프론트가 [확인하고 반영] 뒤 다시' }); await reopen(page); v = await txt(page);
      rec('④ 멈춤: 까닭 + 다음 할 일 + [확인했으면 다시 만들기]', /만들지 않았습니다예약표가 크게 바뀌어/.test(v.t) && v.big[0].t === '확인했으면 다시 만들기', v.t.slice(0, 200));
      await set(page, { status: 'held', code: 'exists', msg: '그날 청소표가 이미 있습니다 — 덮어쓰지 않습니다' }); await reopen(page); v = await txt(page);
      rec('④ 이미 있음: 다시 만들기 단추 없이 "이미 있는 1203 청소표를 여세요"', /덮어쓰지 않습니다/.test(v.t) && /이미 있는 「1203 청소표」/.test(v.t) && !v.big.length, v.t.slice(0, 200));
      await set(page, { status: 'wait', req_at: new Date(Date.parse(D + 'T23:10:00+09:00')).toISOString() }); await reopen(page); v = await txt(page);
      rec('④ 12분 넘게 그대로 = 스크립트 멈춤 → 손으로 만들기 안내', /시간이 지나도 시작되지 않았습니다/.test(v.t) && /손으로 만들기/.test(v.t), v.t.slice(0, 200));
      await set(page, { status: 'wait', req_at: new Date(Date.parse(D + 'T14:10:00+09:00')).toISOString() }); await page.clock.setFixedTime(new Date(D + 'T14:20:00+09:00')); await reopen(page); v = await txt(page);
      rec('④ 낮에 누름(14:10): "15:00쯤 시작(낮에는 1시간에 한 번)" · 멈춤으로 보지 않음', /1203 청소표 접수 · 15:00쯤 시작/.test(v.t) && !/시작되지 않았습니다/.test(v.t), v.t.slice(0, 200)); await page.clock.setFixedTime(new Date(D + 'T23:40:00+09:00'));
      await set(page, null); await reopen(page); await page.evaluate(() => { window.__ctmFakeMake.deny = '내일 청소표는 야간 프론트(야간 시간) · 프론트 부서장 · OWNER만 만들 수 있습니다'; });
      await page.click('.ctm-big'); await page.waitForTimeout(500); v = await txt(page);
      rec('④ 서버 거절 문구를 그대로 보임 · 단추는 남음', /야간 프론트\(야간 시간\)/.test(v.t) && v.big.length === 1, v.t.slice(0, 200));
      await page.click('[data-ctm="next"]'); await page.waitForTimeout(700); v = await txt(page);
      rec('④ 다른 날짜: 단추 없음 + 까닭 한 줄', !v.big.length && /단추로 만들 수 없습니다/.test(v.t), v.t.slice(0, 200)); }
    await ctx.close(); }
  // ⑥ 637: 예약표가 오래 그대로라는 알림은 막지 않고 한 번 묻기만 — 취소 = 요청 0, 그래도 만들기 = 요청 1. 정상이면 묻지 않음(위 ③)
  for (const w of [1440, 390]) { const { ctx, page, log } = await run(w, true);
    await page.evaluate(() => { const at = m => new Date(Date.now() - m * 60e3).toISOString(), row = { last_ok_at: at(425), last_try_at: at(-1), fail_streak: 40, last_code: 'oldyear', last_msg: '쓰던 예약표가 7시간째 바뀌지 않았습니다 — 다른 예약표에 적기 시작했으면 알려 주세요' };
      window.OPS.SB = { from: t => ({ select: () => ({ eq: (c, v) => ({ maybeSingle: async () => ({ data: t === 'sync_state' && v === 'resv' ? row : null, error: null }) }) }) }) }; });
    await go(page, 'svc'); await page.clock.runFor(62000); await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    const line = await page.evaluate(() => [...document.querySelectorAll('.stale')].map(e => e.textContent).join(' | '));
    rec(`⑥ ${w}: 화면 위 = "예약표 확인 · 7시간째"(멈춤이라고 하지 않음)`, /예약표 확인 · 쓰던 예약표가 7시간째/.test(line) && !/자동 반영 멈춤/.test(line), line);
    await page.evaluate(() => { window.OPS.SB = null; });
    if (!(await page.$('#ctmCard'))) await page.click('[data-ctm="open"]'); await reopen(page); await page.click('.ctm-big'); await page.waitForTimeout(400);
    const dlg = () => page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.textContent.replace(/\s+/g, ' ') : ''; }), n = () => page.evaluate(() => window.__ctmFakeMake.n); const q = await dlg();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/press-quiet-${w}.png` });
    await page.click('#warnDlg [data-warn="0"]'); await page.waitForTimeout(400); const n0 = await n(), big = (await txt(page)).big.length;
    await page.click('.ctm-big'); await page.waitForTimeout(400); await page.click('#warnDlg [data-warn="1"]'); await page.waitForTimeout(600); const n1 = await n();
    rec(`⑥ ${w}: 누르면 한 번 물음 · 취소 = 요청 0 · 그래도 만들기 = 요청 1`, /예약표가 7시간째 그대로입니다/.test(q) && /그래도 만들까요\?/.test(q) && n0 === 0 && big === 1 && n1 === 1 && !log.some(l => /pageerror/.test(l)), [q, n0, big, n1].join(' / ')); await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
