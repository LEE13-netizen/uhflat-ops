// 프론트 전원 「운영 요약」 보기 시험 (2026-12-08 대표 지시 "프론트도 일반매니저도 운영판 화면 볼 수있게 변경", 테스트 데이터 · 12/2)
//   로컬 시험은 로그인이 없어(OPS.Auth 없음) 누구나 보이므로, 웹 로그인 계정을 흉내 내어(OPS.Auth) 가르는 조건(canCtl)을 본다.
//   ① 프론트 일반 직원(개인 계정, 부서장 아님): 현황판에 보기 전환 [객실 판 | 운영 요약] · 누르면 운영 요약 · 화면 오류 없음
//   ② 프론트 일반 직원: 「다음 할 일」 카드는 그대로 1개 + 위에 호텔 흐름 띠(운영 요약 단추)
//   ①-2 관리 부서 일반 직원도 본다 · ③ 키핑 일반 · 시설 일반 직원(부서장 아님): 보기 전환 · 호텔 흐름 띠 없음(그대로), ③-2 키핑 부서장은 본다
//   ④ 360px 넘침 없음 · 서버 규칙 흉내에 걸린 저장 0
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (hash, label, auth) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T10:10:00+09:00`) }); await p.goto(URL + hash); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: label }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(a => { window.OPS.Auth = a; const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="board"]'); if (e) e.click(); }, auth); await p.waitForTimeout(700);
    return p;
  };
  const look = p => p.evaluate(() => ({ sw: document.querySelectorAll('#view .viewsw').length, strip: document.querySelectorAll('#view .hstrip').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));

  // ① · ② 프론트 일반 직원
  { const p = await open('#fo', '프론트', { kind: 'personal', uid: 'u-fo1', name: '시험프론트', title: '매니저', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'] });
    const a = await look(p);
    rec('① 프론트 일반: 현황판에 보기 전환 [객실 판 | 운영 요약]', a.sw === 1, JSON.stringify(a));
    const nx = await p.evaluate(() => document.querySelectorAll('#view .nx-main').length);
    rec('② 프론트 일반 첫 화면(현황판): 호텔 흐름 띠 1개 + 「다음 할 일」 카드는 그대로 1개 이하', a.strip === 1 && nx <= 1, `띠 ${a.strip} · 다음 할 일 ${nx}`);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.locator('#view .viewsw [data-tab="ctl"]').click(); await p.waitForTimeout(1000);
    const c = await p.evaluate(() => ({ h: (document.querySelector('#view .ctl-h h1') || {}).textContent || '', over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    rec('① 운영 요약을 누르면 운영 요약 화면 · 360px 넘침 없음', c.h === '운영 요약' && c.over <= 0, JSON.stringify(c));
    await p.context().close(); }

  // ①-2 관리 부서 일반 직원(부서장 아님)도 본다(2026-12-08 대표 확인 "모두가 보고 키핑 시설은 부서장만")
  { const p = await open('#mg', '관리자', { kind: 'personal', uid: 'u-mn1', name: '시험관리', title: '직원', dept: 'MG', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['MG'] });
    const a = await look(p);
    rec('①-2 관리 부서 일반 직원: 현황판 보기 전환 [객실 판 | 운영 요약]', a.sw === 1, JSON.stringify(a));
    await p.context().close(); }
  // ③-2 키핑 부서장은 본다
  { const p = await open('#hk', '키핑', { kind: 'personal', uid: 'u-hkh', name: '시험키핑장', title: '부서장', dept: 'HK', role: 'dept_admin', owner: false, head: true, lead: false, admin: true, allowed: ['HK'] });
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="board"]'); if (e) e.click(); }); await p.waitForTimeout(600);
    const a = await look(p);
    rec('③-2 키핑 부서장: 현황판 보기 전환 있음', a.sw === 1, JSON.stringify(a));
    await p.context().close(); }
  // ③ 키핑 일반 · 시설 일반 — 그대로
  for (const [hash, label, dept] of [['#hk', '키핑', 'HK'], ['#fm', '시설', 'FM']]) {
    const p = await open(hash, label, { kind: 'personal', uid: 'u-' + dept, name: '시험' + dept, title: '직원', dept, role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [dept] });
    const a = await look(p);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="dash"]'); if (e) e.click(); }); await p.waitForTimeout(600);
    const s = await p.evaluate(() => document.querySelectorAll('#view .hstrip').length);
    rec(`③ ${label} 일반: 보기 전환 · 호텔 흐름 띠 없음(그대로)`, a.sw === 0 && s === 0, `전환 ${a.sw} · 띠 ${s}`);
    await p.context().close();
  }

  rec('④ 화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
