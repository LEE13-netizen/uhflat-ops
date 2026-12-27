// 2026-12-17 오픈 전 전체 자동 점검 B(프론트 · 관리 · OWNER) — 하루 업무 따라가기(가짜 자료, 로컬 1인 모드)
//   ① 메뉴 전부: 프론트 · 관리(로컬의 관리 = OWNER 화면) × PC 1366 · 휴대폰(iPhone 13) — 화면 오류 0 · 가로 넘침 0
//   ② 현황판 객실 창: 칸 종류별(투숙 · 퇴실 · 공실 · 입실 · 비판매 등) 한 개씩 — 창 넘침 0 · 오류 0, 판매 중지 단추는 관리만(결정 173)
//   ③ 프론트가 실제로 누르는 순서: [입실] → [입실 취소] → [손님 퇴실] → [재실 안내 보냄] — 누를 때마다 "✓ … 저장됨/바뀌었습니다" 한 줄, 오류 0
//   ④ 정산 4화면(DB 명단 · 청소 · 일일 · 월) × 결과 등급 · 상세 등급 × PC · 휴대폰 — 넘침 0 · 오류 0 · 휴대폰 입력 칸 높이 36px 이상
//   서버 규칙 흉내(guard-shim)에 걸린 저장은 run-all이 srv.log로 따로 실패 처리한다. WebKit은 이 환경 · CI에 없어 Chromium만(한계 — Ops 보고)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const noise = x => /favicon|net::|ERR_TUNNEL|Failed to load resource/.test(x);
// 화면(또는 열린 창) 넘침 · 작은 입력 칸
const chk = mob => {
  const W = innerWidth, d = document.querySelector('#dlg[open]'), root = d || document.body;
  const over = document.documentElement.scrollWidth > W + 1 || (d ? d.scrollWidth > d.clientWidth + 1 : false);
  const wide = [...root.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width && x.right > W + 2 && !e.closest('table, [class*="scroll"], .ctwrap, .tblw') && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map(e => (e.id ? '#' + e.id : '.' + String(e.className).split(' ')[0]) + ':' + Math.round(e.getBoundingClientRect().right));
  const small = mob ? [...root.querySelectorAll('button, a.btn, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])')].filter(e => { const x = e.getBoundingClientRect(); return x.width && x.height && x.height < 36 && !e.closest('[hidden]') && !e.classList.contains('lnk') && getComputedStyle(e).visibility !== 'hidden'; }).slice(0, 5).map(e => (e.textContent || e.id || e.tagName).trim().slice(0, 14) + ':' + Math.round(e.getBoundingClientRect().height)) : [];
  return { over, wide, small };
};
(async () => {
  const b = await chromium.launch();
  // ①② 메뉴 전부 · 객실 창
  for (const role of ['fo', 'mg']) for (const mobile of [false, true]) {
    const who = (role === 'fo' ? '프론트' : '관리(OWNER)') + (mobile ? ' 휴대폰' : ' PC');
    const { ctx, page, log } = await open(b, { role, mobile, time: '2026-12-02T10:00:00+09:00' });
    const mb = page.locator('#menuBtn'); if (await mb.isVisible().catch(() => false)) { await mb.click(); await page.waitForTimeout(400); }
    const tabs = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-tab]')].filter(e => e.getClientRects().length).map(e => e.dataset.tab))]);
    await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m && m.getAttribute('aria-expanded') === 'true') m.click(); });
    const bad = [];
    for (const t of tabs) {
      const n0 = log.length;
      // 메뉴를 다시 열어 그 항목을 누름(사람처럼 — 메뉴 밖 단추로만 보이는 항목은 메뉴 안 것을 누름)
      const hit = await page.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const m = document.getElementById('menuBtn'); if (m && m.getAttribute('aria-expanded') !== 'true' && innerWidth < 900) m.click();
        const e = [...document.querySelectorAll('[data-tab="' + x + '"]')].find(y => y.getClientRects().length) || document.querySelector('[data-tab="' + x + '"]'); if (!e) return false; e.click(); return true; }, t); await page.waitForTimeout(650);
      if (!hit) {   // 운영 요약(ctl)처럼 현황판 안에만 있는 단추는 현황판에서 누름
        const hit2 = await page.evaluate(x => { document.querySelector('[data-tab="board"]').click(); return true; }, t); await page.waitForTimeout(650);
        const hit3 = await page.evaluate(x => { const e = [...document.querySelectorAll('[data-tab="' + x + '"]')].find(y => y.getClientRects().length); if (!e) return false; e.click(); return true; }, t); await page.waitForTimeout(650);
        if (!hit2 || !hit3) { bad.push(t + ':메뉴 · 현황판 어디에도 없음'); continue; } }
      await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m && m.getAttribute('aria-expanded') === 'true' && innerWidth < 900) m.click(); });
      const r = await page.evaluate(chk, false), errs = log.slice(n0).filter(x => !noise(x));
      if (r.over || r.wide.length || errs.length) bad.push(t + ':' + JSON.stringify({ over: r.over, wide: r.wide, errs: errs.slice(0, 2) }));
    }
    rec(`① ${who}: 메뉴 ${tabs.length}개 모두 열림 · 화면 오류 0 · 가로 넘침 0`, tabs.length >= 8 && !bad.length, bad.join(' | ') || tabs.join(','));
    if (mobile) {   // 보관함 안내 문장 속 글자 단추([처리 대기] · [통계])도 누르는 칸 44px(2026-12-17 Ops 지시, 문장 줄 간격은 그대로)
      await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m && m.getAttribute('aria-expanded') !== 'true') m.click(); document.querySelector('[data-tab="rooms"]').click(); }); await page.waitForTimeout(700);
      await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m && m.getAttribute('aria-expanded') === 'true') m.click(); });
      const hs = await page.evaluate(() => [...document.querySelectorAll('p .lnk')].filter(e => e.getClientRects().length).map(e => e.textContent.trim() + ':' + Math.round(e.getBoundingClientRect().height)));
      rec(`① ${who}: 보관함 안내 문장 속 글자 단추 누르는 칸 44px 이상`, hs.length > 0 && hs.every(x => +x.split(':').pop() >= 44), hs.join(', '));
    }
    // ② 객실 창
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(800);
    const cells = await page.evaluate(() => { const by = {}; document.querySelectorAll('[data-room]').forEach(e => { if (!e.getClientRects().length) return; const k = e.className.replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' '); if (!by[k]) by[k] = e.dataset.room; }); return Object.values(by).slice(0, 8); });
    const bad2 = []; let stopBtn = 0;
    for (const id of cells) {
      const n0 = log.length;
      await page.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector(`[data-room="${CSS.escape(id)}"]`).click(); }, id); await page.waitForTimeout(600);
      const r = await page.evaluate(chk, mobile), errs = log.slice(n0).filter(x => !noise(x));
      if (await page.evaluate(() => [...document.querySelectorAll('#dlg[open] button')].some(e => e.getClientRects().length && /판매 중지 지정/.test(e.textContent)))) stopBtn++;
      if (r.over || r.wide.length || r.small.length || errs.length) bad2.push(id + ':' + JSON.stringify({ ...r, errs: errs.slice(0, 2) }));
    }
    rec(`② ${who}: 객실 창 ${cells.length}종(칸 종류별) — 창 넘침 0 · 오류 0${mobile ? ' · 입력 칸 · 단추 36px 이상' : ''}`, cells.length >= 4 && !bad2.length, bad2.join(' | ') || cells.join(','));
    rec(`② ${who}: [판매 중지 지정]은 관리만(결정 173 — 프론트 화면에 없음)`, role === 'mg' ? stopBtn === cells.length : stopBtn === 0, `보인 창 ${stopBtn}/${cells.length}`);
    await ctx.close();
  }
  // ③ 프론트가 누르는 순서
  { const { ctx, page, log } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T10:00:00+09:00' });
    const W = (ms = 600) => page.waitForTimeout(ms);
    const room = async id => { await page.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector('[data-tab="board"]').click(); }, id); await W(); await page.evaluate(id => document.querySelector(`[data-room="${CSS.escape(id)}"]`).click(), id); await W(); };
    const press = async re => { const t = await page.evaluate(r => { const e = [...document.querySelectorAll('#dlg[open] button')].find(x => x.getClientRects().length && new RegExp(r).test(x.textContent.trim())); if (!e) return ''; e.click(); return e.textContent.trim(); }, re); await W(900); return t; };
    const said = () => page.evaluate(() => document.body.innerText);
    const n0 = log.length;
    await room('main-1203'); const p1 = await press('^입실$'); const s1 = await said();
    rec('③ 프론트 휴대폰: 공실 · 입실 대기 방 [입실] 1번 → "✓ … 입실 — 판에 투숙 중" 한 줄', !!p1 && /✓ 본관 1203호 입실/.test(s1) && /투숙 중/.test(s1), p1 || '단추 없음');
    const p2 = await press('^입실 취소$'); const s2 = await said();
    rec('③ [입실 취소] 1번 → "입실을 취소했습니다 — 판에 다시 공실 · 입실 대기"', !!p2 && /입실을 취소했습니다/.test(s2), p2 || '단추 없음');
    await room('main-1201'); const p3 = await press('손님 퇴실'); const s3 = await said();
    rec('③ 퇴실 방 [손님 퇴실 → 퇴실] 1번 → "✓ 퇴실 완료 — 저장됨 · 키핑에 청소할 객실로"', !!p3 && /1201호 퇴실 완료 — 저장됨/.test(s3), p3 || '단추 없음');
    await room('main-1205'); const p4 = await press('재실 안내 보냄'); const s4 = await said();
    rec('③ 재실 방 [재실 안내 보냄] 1번 → "✓ 안내 보냄 — 저장됨 · 안 보낸 방 n실 남음"', !!p4 && /1205호 안내 보냄.*저장됨 · 안 보낸 방 \d+실 남음/.test(s4), p4 || '단추 없음');
    const errs = log.slice(n0).filter(x => !noise(x));
    rec('③ 누르는 동안 화면 오류 0', !errs.length, errs.slice(0, 3).join(' | ') || '없음');
    await ctx.close(); }
  // ⑤ 빈 칸으로 누르면(2026-12-17 버튼 자동 누르기 #466 결과): 양식 안 한국어 한 줄 "「○○」을/를 먼저 적어 주세요" + 그 칸으로(원칙 6 · 공통 처리)
  for (const role of ['fo', 'mg']) {
    const { ctx, page, log } = await open(b, { role, mobile: true, time: '2026-12-02T10:00:00+09:00' }); const n0 = log.length;
    const tryit = async (t, form, re) => { await page.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector('[data-tab="' + x + '"]').click(); }, t); await page.waitForTimeout(700);
      if (t === 'rooms') { await page.evaluate(() => { const k = document.querySelector('#view [data-ak="lost"]'); if (k) k.click(); }); await page.waitForTimeout(500); }   // 2026-12-17 분실물은 보관함 「분실물」
      await page.evaluate(([f, r]) => { const F = document.getElementById(f); const bt = F && [...F.querySelectorAll('button')].find(x => new RegExp(r).test(x.textContent)); if (bt) bt.click(); }, [form, re]); await page.waitForTimeout(500);
      return page.evaluate(f => { const F = document.getElementById(f), m = F && F.querySelector('.msg:not([hidden]), [role=alert]:not([hidden])'), a = document.activeElement; return { say: m && m.getClientRects().length ? m.textContent : '', inForm: !!(F && a && F.contains(a) && a.required) }; }, form); };
    const r = [await tryit('work', 'newForm', '보내기'), await tryit('rooms', 'lForm', '분실물 등록'), await tryit('nlog', 'nlForm', '기록 저장')];
    const errs = log.slice(n0).filter(x => !noise(x));
    rec(`⑤ ${role === 'fo' ? '프론트' : '관리(OWNER)'} 휴대폰: 빈 칸으로 [보내기] · [분실물 등록] · [기록 저장] → "「…」을/를 먼저 적어 주세요" 한 줄 + 그 빈 칸으로`, r.every(x => /^「.+」(을|를) 먼저 (적어|골라) 주세요$/.test(x.say) && x.inForm) && !errs.length, r.map(x => x.say + (x.inForm ? '' : ' (초점 아님)')).join(' / ') + (errs.length ? ' · ' + errs[0] : ''));
    if (role === 'fo') {   // 영문 화면: 같은 자리에 영어 한 줄(2026-12-17 Ops 확인 요청)
      await page.evaluate(() => OPS.I18n.set('en'));
      const tryEn = async (t, form) => { await page.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector('[data-tab="' + x + '"]').click(); }, t); await page.waitForTimeout(700);
      if (t === 'rooms') { await page.evaluate(() => { const k = document.querySelector('#view [data-ak="lost"]'); if (k) k.click(); }); await page.waitForTimeout(500); }   // 2026-12-17 분실물은 보관함 「분실물」
        await page.evaluate(f => { const F = document.getElementById(f), bt = F && F.querySelector('button[type=submit]'); if (bt) bt.click(); }, form); await page.waitForTimeout(500);
        return page.evaluate(f => { const F = document.getElementById(f), m = F && F.querySelector('.msg:not([hidden]), [role=alert]:not([hidden])'); return m && m.getClientRects().length ? m.textContent : ''; }, form); };
      const e = [await tryEn('work', 'newForm'), await tryEn('rooms', 'lForm'), await tryEn('nlog', 'nlForm')];
      rec('⑤ 프론트 영문 화면: 같은 세 단추 → \'Please fill in "…" first\' 영어 한 줄(한글 없음)', e.every(x => /^Please (fill in|choose) ".+" first$/.test(x) && !/[가-힣]/.test(x)), e.join(' / '));
    }
    await ctx.close();
  }
  // ④ 정산 4화면
  { const bad = [];
    for (const grade of ['staff', 'detail']) for (const mobile of [false, true]) for (const pg of ['db', 'clean', 'index', 'month']) {
      const ctx = await b.newContext(mobile ? { viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdnjs|jsdelivr/, r => r.abort());
      const p = await ctx.newPage(); const log = []; p.on('pageerror', e => log.push(e.message.slice(0, 120))); p.on('console', m => { if (m.type() === 'error') log.push(m.text().slice(0, 120)); });
      const res = await p.goto(`${BASE}settle/${pg}.html?grade=${grade}`).catch(() => null); await p.waitForTimeout(1100);
      const r = await p.evaluate(chk, mobile), errs = log.filter(x => !noise(x));
      if (!res || res.status() !== 200 || r.over || r.wide.length || r.small.length || errs.length) bad.push(`${pg}/${grade}/${mobile ? 'M' : 'D'}:` + JSON.stringify({ st: res && res.status(), ...r, errs }));
      await ctx.close();
    }
    rec('④ 정산 4화면 × 결과 · 상세 등급 × PC · 휴대폰 16가지 — 열림 · 넘침 0 · 오류 0 · 휴대폰 입력 칸 36px 이상', !bad.length, bad.join(' | ') || '16가지 모두'); }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(`\n하루 업무 따라가기(프론트 · 관리): ${R.length - f}/${R.length}`);
  process.exit(f ? 1 : 0);
})();
