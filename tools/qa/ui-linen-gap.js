// 2026-12-09 창고 재고 대조 알림(대표 149 = 가 — 새 입력 0 · DB 변경 없음): 주별 "투입 − 회수"(룸메이드가 센 값)
//   ① [주] 표에 "투입 − 회수" 칸 · 최근 4주 합 + "창고 실제 수량과는 대조하지 않습니다"
//   ② 지난 주(다 끝난 주)가 앞 4주 평균보다 크면 카드 맨 위 경고 + 키핑 "다음 할 일"에 「수건이 덜 돌아온 주」
//   ③ 평소와 같으면 경고 · 묶음 없음(빈 줄 금지) · 키핑 일반 계정에는 안 보임
//   ④ 주별 합계 CSV에 "투입 − 회수"
//   하루 마감 기록 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';   // 수요일 → 다 끝난 지난 주 = 11-23~11-29
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const day = i => { const t = new Date(Date.UTC(2026, 9, 26 + i)); return t.toISOString().slice(0, 10); };   // 10-26(월) ~
// 평소: 하루 투입 큰 40 작 40, 회수 큰 39 작 39 → 하루 2장 · 주 14장. big=true면 11-23~11-29 주만 회수 큰 35 작 35 → 하루 10장 · 주 70장
const snaps = big => { const o = {}; for (let i = 0; i < 37; i++) { const d = day(i), wk = d >= '2026-11-23' && d <= '2026-11-29', rc = big && wk ? 35 : 39;
  o['snap__' + d] = { id: 'snap__' + d, v: 1, kind: 'auto', date: d, at: Date.UTC(2026, 9, 27 + i), hk: { v: 1, occ: 40, sale: 50, ln: { large: 40, small: 40, bed: 10, rooms: 40, edit: 0 }, rc: { large: rc, small: rc, bed: 10, rooms: 40, edit: 0 }, none: 0 } }; } return o; };
// 2026-12-17 가짜 하루 마감 기록은 다시 열 때 앱보다 먼저 넣는다(addInitScript, 부를 때마다 한 번만). 떠 있는 화면에 직접 넣으면 그 화면의
//   "어제 마감 기록 자동 저장"(js/app.js snapTick)이 늦게 돌 때 이 기기 저장소의 메모리 사본(js/store.js cache)을 통째로 다시 써 넣은 자료를 지움(#514와 같은 원인)
const seedInit = (p, k, v) => { const t = 's' + Math.random().toString(36).slice(2); return p.addInitScript(([k, v, t]) => { if (sessionStorage.getItem('__seed_' + t)) return; sessionStorage.setItem('__seed_' + t, '1'); localStorage.setItem(k, v); }, [k, JSON.stringify(v), t]); };
const seed = (p, big) => seedInit(p, 'opsFrame:v1:daySnap', snaps(big));   // 부른 뒤 곧바로 reload
const card = p => p.evaluate(() => { const c = document.getElementById('hkUse'); if (!c) return null; return { t: c.textContent.replace(/\s+/g, ' ').trim(), warn: [...c.querySelectorAll('.lnwarn')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
  rows: [...c.querySelectorAll('table tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim())), head: [...c.querySelectorAll('table thead th')].map(x => x.textContent.trim()) }; });
const nextTxt = p => p.evaluate(() => { const c = document.querySelector('.nextc'); if (!c) return ''; c.querySelectorAll('details').forEach(d => { d.open = true; }); return c.innerText.replace(/\s+/g, ' ').trim(); });
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await seed(page, true); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'desk'); await page.waitForTimeout(600);
  await page.click('#hkUse [data-hkview="w"]'); await page.waitForTimeout(300);
  let c = await card(page);
  const gi = c ? c.head.indexOf('투입 − 회수') : -1, w23 = c && c.rows.find(r => r[0] === '11-23~11-29'), w16 = c && c.rows.find(r => r[0] === '11-16~11-22');
  rec('①-1 [주] 표에 "투입 − 회수" 칸 · 11-23 주 70 · 11-16 주 14', gi > 0 && w23 && w23[gi] === '70' && w16 && w16[gi] === '14', `칸 ${gi} · ${JSON.stringify(w23)} · ${JSON.stringify(w16)}`);
  rec('①-2 최근 4주 투입 − 회수 합 · "창고에 실제로 남은 수량과는 대조하지 않습니다"', c && /최근 4주 투입 − 회수\(청소 기록 합계, 돌아오지 않은 수건 — \[이상 없음\] 방은 기본값\) \d+장/.test(c.t) && /창고에 실제로 남은 수량과는 대조하지 않습니다/.test(c.t), (c && (c.t.match(/최근 4주.{0,80}/) || [''])[0]));
  rec('②-1 카드 맨 위 경고: "수건이 덜 돌아온 주 — 11-23~11-29 투입 − 회수 70장(앞 4주 평균 14장보다 많음)"', c && /수건이 덜 돌아온 주 — 11-23~11-29 투입 − 회수 70장\(앞 4주 평균 14장보다 많음\)/.test(c.warn), c && c.warn);
  await go(page, 'svc'); await page.waitForTimeout(500);
  let t = await nextTxt(page);
  rec('②-2 키핑(부서장 권한) "다음 할 일"에 「수건이 덜 돌아온 주」 · [주별 보기]', /수건이 덜 돌아온 주 11-23~11-29 · 투입 − 회수 70장\(앞 4주 평균 14장\)/.test(t), t.slice(-220));
  // ④ CSV
  await go(page, 'desk'); await page.waitForTimeout(500);
  await page.click('#hkUse [data-hkcsvk="wk"]'); await page.waitForTimeout(200); await page.click('#hkUse [data-hkcsvp="30"]'); await page.waitForTimeout(200);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#hkUse [data-hkcsv="go"]')]);
  let lines = []; if (dl) lines = require('fs').readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').split('\r\n').filter(Boolean);
  rec('④ 주별 합계 CSV에 "투입 − 회수" 칸 · 11-23 주 70', /"투입 − 회수"/.test(lines[0] || '') && lines.some(l => l.startsWith('"11-23~11-29"') && /,"?70"?,/.test(l)), `${lines.length}줄 ${(lines[0] || '').slice(0, 160)}`);
  // ③ 평소와 같음 → 경고 · 묶음 없음
  await seed(page, false); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'desk'); await page.waitForTimeout(500); await page.click('#hkUse [data-hkview="w"]'); await page.waitForTimeout(300);
  c = await card(page); await go(page, 'svc'); await page.waitForTimeout(500); t = await nextTxt(page);
  rec('③-1 평소와 같은 주 → 경고 없음 · 다음 할 일 묶음 없음', c && !/수건이 덜 돌아온 주/.test(c.warn) && !/수건이 덜 돌아온 주/.test(t), `${c && c.warn} / ${t.slice(-100)}`);
  await seed(page, true); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await page.evaluate(() => { window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], uid: 'u-x', name: '키핑일반', lock() {} }; });
  await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(600); await closeDlg(page);
  t = await nextTxt(page);
  rec('③-2 키핑 일반 계정: 「수건이 덜 돌아온 주」 안 보임', !/수건이 덜 돌아온 주/.test(t) && !/수건이 덜 돌아온 주/.test(await page.evaluate(() => document.body.innerText)), t.slice(-100));
  rec('화면 오류 없음', errs(log).length === 0, errs(log).slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? '\nALL PASS' : '\n[FAIL] 일부');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
