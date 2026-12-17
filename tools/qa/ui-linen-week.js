// 2026-12-09 린넨 사용량 [일 | 주 | 월] 보기 + 주별 · 월별 CSV(대표 "린넨 관리 주별로" — DB 변경 없음, 하루 마감 기록 hk 칸만)
//   ① 기본 = [일](기존 날짜 표 그대로) · 단추 [일][주][월] 셋
//   ② [주]: 월~일 묶음 · 점유 객실당 = 주 투입 합 ÷ 주 점유 합 · 자료 없는 날 수 표시 · 튄 날 수
//   ③ [월]: 달 묶음 합계
//   ④ CSV 자료 칩에 "주별 합계" · "월별 합계" — 내려받은 파일 줄 = 화면과 같은 계산(주는 잘리지 않음)
//   하루 마감 기록 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const day = i => { const t = new Date(Date.UTC(2026, 10, 10 + i)); return t.toISOString().slice(0, 10); };   // 11-10(화) ~ 12-01(화)
// 22일: 11-10 ~ 12-01. 11-12는 자료 없음(hk 칸 없음). 평일 점유 40 · 투입 큰 40 작 40, 주말(토 · 일) 점유 50 · 투입 큰 60 작 60
// 2026-12-17 가짜 하루 마감 기록은 다시 열 때 앱보다 먼저 넣는다(addInitScript, 부를 때마다 한 번만). 떠 있는 화면에 직접 넣으면 그 화면의
//   "어제 마감 기록 자동 저장"(js/app.js snapTick)이 늦게 돌 때 이 기기 저장소의 메모리 사본(js/store.js cache)을 통째로 다시 써 넣은 자료를 지움(#514와 같은 원인)
const seedInit = (p, k, v) => { const t = 's' + Math.random().toString(36).slice(2); return p.addInitScript(([k, v, t]) => { if (sessionStorage.getItem('__seed_' + t)) return; sessionStorage.setItem('__seed_' + t, '1'); localStorage.setItem(k, v); }, [k, JSON.stringify(v), t]); };
const snaps = () => { const o = {};
  for (let i = 0; i < 22; i++) { const d = day(i), wd = new Date(d + 'T00:00:00Z').getUTCDay(), we = wd === 0 || wd === 6, occ = we ? 50 : 40, ln = we ? 60 : 40;
    o['snap__' + d] = i === 2 ? { id: 'snap__' + d, v: 1, kind: 'auto', date: d, at: Date.UTC(2026, 10, 11 + i) }
      : { id: 'snap__' + d, v: 1, kind: 'auto', date: d, at: Date.UTC(2026, 10, 11 + i), hk: { v: 1, occ, sale: 60, ln: { large: ln, small: ln, bed: 10, rooms: occ, edit: 0 }, rc: { large: ln, small: ln, bed: 10, rooms: occ, edit: 0 }, none: 0 } }; }
  return o; };
const card = page => page.evaluate(() => { const c = document.getElementById('hkUse'); if (!c) return null;
  return { txt: c.innerText.replace(/\s+/g, ' ').trim(), views: [...c.querySelectorAll('[data-hkview]')].map(b => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
    rows: [...c.querySelectorAll('table tbody tr')].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, ' ').trim())), per: !!c.querySelector('table.hkper'),
    kinds: [...c.querySelectorAll('[data-hkcsvk]')].map(b => b.textContent.trim()) }; });
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await seedInit(page, 'opsFrame:v1:daySnap', snaps());
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'desk'); await page.waitForTimeout(600);
  let c = await card(page);
  rec('① 기본 [일] · 단추 일 · 주 · 월', c && c.views.join(',') === '일*,주,월' && !c.per && c.rows.length === 14, c && `${c.views} · 줄 ${c.rows.length}`);
  // ② 주
  await page.click('#hkUse [data-hkview="w"]'); await page.waitForTimeout(300);
  c = await card(page);
  // 주 11-23(월)~11-29(일): 평일 5일 × 40 + 주말 2일 × 50 = 300 점유, 투입 5×80 + 2×120 = 640 → 2.13
  const w1124 = c && c.rows.find(r => r[0] === '11-23~11-29');
  // 주 11-09~11-15: 자료는 11-10부터, 11-12 자료 없음 → 5일 · 자료 없음 1일
  const w1110 = c && c.rows.find(r => r[0] === '11-09~11-15');
  rec('② [주]: 월~일 묶음 · 점유 300 · 투입 640 · 점유 객실당 2.13', c && c.per && w1124 && w1124[1] === '300' && w1124[2] === '640' && /^2\.13/.test(w1124[3]), JSON.stringify(w1124));
  rec('② [주]: 자료 없는 날 표시("5일 · 자료 없음 1일") · 첫 줄 = 이번 주(11-30~12-06)', w1110 && /5일 · 자료 없음 1일/.test(w1110[w1110.length - 1]) && c.rows[0][0] === '11-30~12-06', JSON.stringify(w1110));
  rec('② [주]: 안내 "최근 8주" · 폐기 · 세탁 비용 칸 안내(부서장 권한이면 칸 설명)', c && /최근 8주/.test(c.txt) && /폐기 = 부서장이 확인한 것만|폐기 · 세탁 비용 칸은 키핑 부서장 · 상세 등급에게만/.test(c.txt), c && c.txt.slice(-160));
  // ③ 월
  await page.click('#hkUse [data-hkview="m"]'); await page.waitForTimeout(300);
  c = await card(page);
  const nov = c && c.rows.find(r => r[0] === '2026-11');
  // 11월: 11-10~11-30 = 21일 중 자료 20일. 주말(토 · 일) = 11-14,15,21,22,28,29 = 6일, 평일 자료 = 15 - 1(11-12) = 14일
  //  점유 = 14×40 + 6×50 = 860, 투입 = 14×80 + 6×120 = 1840 → 2.14
  rec('③ [월]: 11월 점유 860 · 투입 1840 · 2.14 · 12월 줄 따로', nov && nov[1] === '860' && nov[2] === '1840' && /^2\.14/.test(nov[3]) && c.rows.some(r => r[0] === '2026-12'), JSON.stringify(c && c.rows));
  // ④ CSV
  rec('④ CSV 자료 칩: 객실별 투입 · 걷음 · 날짜별 사용량 · 주별 합계 · 월별 합계', c && c.kinds.join(',') === '객실별 투입 · 걷음,날짜별 사용량,주별 합계,월별 합계', c && c.kinds.join(','));
  await page.click('#hkUse [data-hkcsvk="wk"]'); await page.waitForTimeout(200);
  await page.click('#hkUse [data-hkcsvp="30"]'); await page.waitForTimeout(200);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#hkUse [data-hkcsv="go"]')]);
  let rows = [];
  if (dl) { const p = await dl.path(); rows = require('fs').readFileSync(p, 'utf8').replace(/^﻿/, '').split('\r\n').filter(Boolean); }
  // 30일 = 11-03 ~ 12-02 → 자료 있는 주 4개(11-09 · 11-16 · 11-23 · 11-30), 잘리지 않은 주 합계
  rec('④ 주별 합계 CSV: 머리줄 + 주 4줄 · 11-23 주 투입 640', rows.length === 5 && /"기간"/.test(rows[0]) && rows.some(l => l.startsWith('"11-23~11-29"') && /"640"|,640,/.test(l)), `${rows.length}줄 ${rows.slice(0, 3).join(' | ').slice(0, 200)}`);
  rec('화면 오류 없음', errs(log).length === 0, errs(log).slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? '\n[PASS] 전체' : '\n[FAIL] 일부');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
