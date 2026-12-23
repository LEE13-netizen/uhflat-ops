// 운영 상황판(HOTEL OPERATION CONTROL CENTER): 관리자 첫 화면 · 기존 숫자와 일치 · 실시간 반영 · 손볼 곳 · 객실 열기 · 연결 끊김 · TV · 휴대폰
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
async function progress(page) {   // 실제 엔진으로 일부 객실을 진행시킨다(퇴실 완료 → 청소 → 점검 → 입실 가능)
  await page.evaluate(async T => {
    const day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[T];
    const ids = Object.entries(day.rooms).filter(([id, s]) => s.stay === '퇴실·입실' || s.stay === '퇴실').map(([id]) => id);
    const cur = id => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null;
    const A = r => ({ name: 'qa', uid: '', role: r });
    for (const id of ids.slice(0, 30)) await OPS.Svc.checkout(T, id, cur(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] });
    for (const id of ids.slice(0, 20)) await OPS.Svc.start(T, id, cur(id), A('HK'));
    for (const id of ids.slice(0, 14)) await OPS.Svc.cleaned(T, id, cur(id), A('HK'));
    for (const id of ids.slice(0, 8)) await OPS.Svc.done(T, id, cur(id), A('HK'), 0, 0);
  }, T);
}
const num = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, sel);
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T13:00:00+09:00' });
    await progress(page); await page.waitForTimeout(400);
    const home = await page.locator('.ctl').count();
    rec('관리자 첫 화면 = 운영 상황판', home === 1, `상황판 ${home}`);
    // 기존 현황판 분류 숫자와 같은가(새로 계산하지 않음)
    const tile = label => page.evaluate(l => { const k = [...document.querySelectorAll('.ctl-kpi')].find(x => x.querySelector('span').textContent.trim() === l); return k ? k.querySelector('b').textContent.trim() : null; }, label);
    const ov = { out: await tile('퇴실'), inn: await tile('입실 예정'), stay: await tile('연박(재실)'), ready: await tile('퇴실→입실 준비') };
    const pipe = await page.evaluate(() => [...document.querySelectorAll('.ctl-pp b')].map(x => +x.textContent));
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(500);
    const cat = k => page.evaluate(k => { const e = document.querySelector(`[data-bf="${k}"] b`); return e ? e.textContent.trim() : null; }, k);
    const bd = { out: await cat('c-out'), inn: await cat('c-in'), stay: await cat('c-stay') };
    rec('전체 현황 숫자 = 현황판 분류 숫자', ov.out === bd.out && ov.inn === bd.inn && ov.stay === bd.stay, `퇴실 ${ov.out}/${bd.out} · 입실 예정 ${ov.inn}/${bd.inn} · 연박 ${ov.stay}/${bd.stay}`);
    const sum = pipe.reduce((a, x) => a + x, 0);
    rec('정비 단계 합 = 퇴실 객실 수', String(sum) === ov.out && pipe.length === 5, `단계 ${pipe.join('/')} 합 ${sum} · 퇴실 ${ov.out}`);
    // 실시간 반영: 키핑이 인스펙 완료 → 상황판 입실 준비 완료 +1, 그 객실 칸 색
    await page.evaluate(() => (document.querySelector('[data-tab="ctl"]') || (document.querySelector('[data-tab="board"]').click(), document.querySelector('[data-tab="ctl"]'))).click()); await page.waitForTimeout(400);
    const before = await page.evaluate(() => +document.querySelectorAll('.ctl-pp b')[4].textContent);
    const rid = await page.evaluate(() => { const e = document.querySelector('.cw.cw-chk[data-room]'); return e ? e.dataset.room : null; });
    await page.evaluate(async ([T, id]) => { const cur = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]; await OPS.Svc.done(T, id, cur, { name: 'qa', uid: '', role: 'HK' }, 0, 0); }, [T, rid]);
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => +document.querySelectorAll('.ctl-pp b')[4].textContent);
    const cls = await page.evaluate(id => (document.querySelector(`.cw[data-room="${id}"]`) || {}).className, rid);
    rec('실시간 반영(인스펙 완료 → 입실 준비 완료)', rid && after === before + 1 && /cw-ok/.test(cls), `${rid}: 준비 완료 ${before} → ${after} · 칸 ${cls}`);
    // 손볼 곳: 최대 5 + "외 N건"
    await page.evaluate(async () => { for (let i = 0; i < 7; i++) await OPS.Core.createTask({ kind: 'repair', title: '긴급 시험 ' + i, room: '', toDept: 'FM', priority: '긴급' }, { name: 'qa', uid: '', role: 'HK' }); });
    await page.waitForTimeout(500);
    const iss = await page.evaluate(() => ({ n: document.querySelectorAll('.ctl-is').length, more: (document.querySelector('.ctl-iss .ctl-more:not(.ctl-rlink)') || {}).textContent || '', pill: document.querySelector('.ctl-pill').textContent, tone: document.querySelector('.ctl-st').className }));
    rec('손볼 곳 최대 5 + 외 N건 · 긴급이면 "위험"', iss.n === 5 && /외 \d+건/.test(iss.more) && iss.pill === '위험', `${iss.n}개 · ${iss.more} · ${iss.pill}`);
    // 객실 칸 누르면 기존 객실 상세
    await page.locator('.cw[data-room]').first().click(); await page.waitForTimeout(400);
    const dlg = await page.evaluate(() => document.getElementById('dlg').open);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    rec('객실 칸 → 기존 객실 상세', dlg, `창 ${dlg}`);
    // 연결 끊김: 마지막 갱신 시각을 크게
    await page.evaluate(() => { window.OPS.Conn = { state: 'down' }; dispatchEvent(new Event('ops-conn')); }); await page.waitForTimeout(300);
    const down = await page.evaluate(() => { const d = document.querySelector('.ctl-down'); return d ? d.textContent : ''; });
    rec('연결 끊김 → 마지막 갱신 시각 표시', /연결 끊김.*마지막 갱신/.test(down), down.slice(0, 40));
    await page.evaluate(() => { delete window.OPS.Conn; dispatchEvent(new Event('ops-conn')); }); await page.waitForTimeout(200);
    // 2026-12-03 운영 요약 색: 검정 관제 화면 → 앱 밝은 화면 + 숫자 칸 종류 색 · 단추 이름 "전체 화면"
    // 2026-12-23 처음 화면이 다크라 [주간 모드]를 고른 상태에서 잰다(운영 요약만 따로 검정이 아니라 앱 모드를 따르는지)
    await page.evaluate(() => { if (document.documentElement.dataset.theme === 'dark') document.getElementById('themeBtn').click(); }); await page.waitForTimeout(150);
    const col = await page.evaluate(() => { const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
      // 2026-12-19 디자인 교정 B(전수표 S1 · v7 숫자 타일): 종류 색은 숫자 글자가 아니라 칸 오른쪽 위 점(::before)에 — 숫자는 글자색. 바탕은 .ctl 판을 없애 앱 바탕이 보이므로 처음 칠해진 조상 바탕으로 잰다
      const ks = [...document.querySelectorAll('.ctl-ov .ctl-kpi')].map(b => getComputedStyle(b, '::before').backgroundColor);
      let e = document.querySelector('.ctl'), bg = 'rgba(0, 0, 0, 0)'; while (e && /rgba\(0, 0, 0, 0\)|transparent/.test(bg = getComputedStyle(e).backgroundColor)) e = e.parentElement;
      return { bg: lum(bg), kinds: new Set(ks).size, btn: document.querySelector('[data-ctl="tv"]').textContent.trim() }; });
    rec('운영 요약: 밝은 바탕(검정 아님) · 숫자 칸 종류별 점 색 5가지 이상 · 단추 "전체 화면"', col.bg > 0.7 && col.kinds >= 5 && /전체 화면/.test(col.btn) && !/TV/.test(col.btn), `바탕 밝기 ${col.bg.toFixed(2)} · 종류 점 색 ${col.kinds}가지 · 단추 "${col.btn}"`);
    // 전체 화면(예전 TV 보기): 머리 숨김 + 한 화면
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.click('[data-ctl="tv"]'); await page.waitForTimeout(400);
    const tv = await page.evaluate(() => ({ head: getComputedStyle(document.querySelector('header')).display, fit: document.querySelector('.ctl').getBoundingClientRect().bottom <= innerHeight + 24, main: parseFloat(getComputedStyle(document.querySelector('.ctl-main')).fontSize) * (+document.querySelector('.ctl').style.zoom || 1) }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    rec('전체 화면: 메뉴 숨김 · 한 화면 · 상태 문장 28px 이상', tv.head === 'none' && tv.fit && tv.main >= 28, `머리 ${tv.head} · 한 화면 ${tv.fit} · 문장 ${tv.main.toFixed(1)}px`);
    rec('오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 휴대폰: 상태 → 손볼 곳 → 숫자, 건물 단면은 숨김, 가로 넘침 없음
    const { ctx, page } = await open(b, { role: 'mg', mobile: true, time: '2026-12-02T13:00:00+09:00' });
    const m = await page.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return { over: document.documentElement.scrollWidth > innerWidth + 1, rooms: getComputedStyle(document.querySelector('.ctl-rooms')).display, order: y('.ctl-st') < y('.ctl-iss') && y('.ctl-iss') < y('.ctl-ov') }; });
    rec('휴대폰: 상태 → 손볼 곳 → 숫자 · 건물 숨김 · 넘침 없음', !m.over && m.rooms === 'none' && m.order, JSON.stringify(m));
    await ctx.close();
  }
  { // 부서 첫 화면은 그대로
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    const ctl = await page.locator('.ctl').count();
    rec('키핑 첫 화면은 그대로(청소·재실)', ctl === 0 && (await page.locator('#sv-out, #sv-stay, .minebar').count()) > 0, `상황판 ${ctl}`);
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
