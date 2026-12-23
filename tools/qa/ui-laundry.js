// 2026-12-09 날짜별 세탁 비용 검수 · 저장(설계 docs/키핑-린넨세탁-고도화-설계.md 4장 · 0042 linen_laundry · 0046 laundry_prices) — 시험판은 이 기기 저장 + 서버 트리거와 같은 계산
//   ① 키핑(시험판 = 부서장 권한): 재고 화면 「세탁 대조」 · 단가 없음 경고 → [단가 고치기] → 저장
//   ② 날짜 한 줄: 우리 수(하루 마감 걷음) · 업체 칸 비어 있음(미리 채우지 않음) · 예상 금액 → 업체 수 적고 [저장] → 차이 · 금액(업체가 비운 품목은 비교 안 함)
//   ③ 같은 날 다시 저장 = 새 판("고침 1회") · 7일 누적 차이 · 업체 숫자 안 적은 날 n일
//   ④ 지난달 월 합계 금액 저장 · 차이
//   ⑤ 프론트 일반 계정 · 키핑 일반 계정: 카드 없음 / 프론트 부서장(상세 등급): 보임
//   ⑥ 「청소 · 세탁 정산」(settle/clean.html, 상세 등급): 같은 계산 · 같은 숫자를 읽기만(입력 칸 · 저장 단추 0)
//   (2026-12-14 결정 235 = 나 · DB 규칙 0067) 품목 8개(바스 · 페이스 · 매트리스 커버 4종 · 베개 · 이불 커버) — 하루 마감 기록의 품목별 칸(hk.rc.it)
//   단가 · 수량은 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const BASE = 'http://127.0.0.1:8765/';
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const toastT = p => p.locator('#opsToast.on').textContent().catch(() => '');
const day = i => { const t = new Date(Date.UTC(2026, 10, 1 + i)); return t.toISOString().slice(0, 10); };   // 11-01 ~ 12-01
// 2026-12-17 가짜 하루 마감 기록은 다시 열 때 앱보다 먼저 넣는다(addInitScript, 부를 때마다 한 번만). 떠 있는 화면에 직접 넣으면 그 화면의
//   "어제 마감 기록 자동 저장"(js/app.js snapTick)이 늦게 돌 때 이 기기 저장소의 메모리 사본(js/store.js cache)을 통째로 다시 써 넣은 자료를 지움(#514와 같은 원인)
const seedInit = (p, k, v) => { const t = 's' + Math.random().toString(36).slice(2); return p.addInitScript(([k, v, t]) => { if (sessionStorage.getItem('__seed_' + t)) return; sessionStorage.setItem('__seed_' + t, '1'); localStorage.setItem(k, v); }, [k, JSON.stringify(v), t]); };
const snaps = () => { const o = {}; for (let i = 0; i < 31; i++) { const d = day(i); o['snap__' + d] = { id: 'snap__' + d, v: 1, kind: 'auto', date: d, at: Date.UTC(2026, 10, 2 + i), hk: { v: 1, occ: 40, sale: 50, ln: { large: 40, small: 40, bed: 10, rooms: 40, edit: 0 }, rc: { large: 40, small: 30, bed: 10, rooms: 40, edit: 0, it: { large: 40, small: 30, mq: 4, tq: 0, ms: 2, ts: 2, pc: 2, dc: 0 } }, none: 0 } }; } return o; };
const card = p => p.evaluate(() => { const c = document.getElementById('lwCard'); if (!c) return null; const tr = d => { const r = c.querySelector(`tr[data-lwday="${d}"]`); return r ? { t: r.textContent.replace(/\s+/g, ' ').trim(), inputs: [...r.querySelectorAll('input')].map(i => i.value) } : null; };
  return { t: c.textContent.replace(/\s+/g, ' ').trim(), r1201: tr('2026-12-01'), r1130: tr('2026-11-30'), priceBtn: !!c.querySelector('[data-lwprice="1"]'), rows: c.querySelectorAll('tr[data-lwday]').length }; });
const auth = async (p, o) => { await p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); }, o);
  await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await p.waitForTimeout(400); await closeDlg(p); };
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await seedInit(page, 'opsFrame:v1:daySnap', snaps());
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(900);
  let c = await card(page);
  rec('①-1 재고 화면 「세탁 대조」 · 단가 없음 경고 · 최근 14일 줄 · [단가 고치기]', c && /단가 없음 — 금액 계산이 안 됩니다/.test(c.t) && c.rows === 14 && c.priceBtn, c && c.t.slice(0, 200));
  rec('②-1 날짜 줄: 우리 수 40 / 30 / 4 / 0 / 2 / 2 / 2 / 0(8품목) · 업체 칸 8개는 비어 있음(미리 채우지 않음)', c && c.r1201 && /40 \/ 30 \/ 4 \/ 0 \/ 2 \/ 2 \/ 2 \/ 0/.test(c.r1201.t) && c.r1201.inputs.join(',') === ',,,,,,,', c && JSON.stringify(c.r1201));
  await page.click('#lwCard [data-lwprice="1"]'); await page.waitForTimeout(300);
  await page.fill('#lwp-from', '2026-11-01'); for (const [k, v] of [['large', 100], ['small', 50], ['mq', 300], ['tq', 300], ['ms', 300], ['ts', 300], ['pc', 300], ['dc', 300]]) await page.fill('#lwp-' + k, String(v));
  await page.click('#lwCard form[data-lwpricef] button[type=submit]'); await page.waitForTimeout(600);
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:laundryPrices') || '[]'));
  c = await card(page);
  rec('①-2 [단가 저장] → 판 1개(11-01부터) · 단가 줄 · 예상 금액 = 40×100 + 30×50 + 침구 10장(퀸 4 · 싱글 2 · 싱글 토퍼 2 · 베개 2)×300 = 8,500원', hist.length === 1 && hist[0].from === '2026-11-01' && hist[0].prices.large === 100 && /8,500원/.test(c.r1201.t), `${JSON.stringify(hist)} / ${c.r1201.t}`);
  // ② 업체 수: 큰 38 · 작 30 · 침구 비움
  await page.fill('#lwv-2026-12-01-large', '38'); await page.fill('#lwv-2026-12-01-small', '30');
  await page.click('#lwCard [data-lwsave="2026-12-01"]'); await page.waitForTimeout(600);
  let rows = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:laundry') || '[]'));
  c = await card(page); let tt = await toastT(page);
  const r0 = rows[0] || {};
  rec('②-2 [저장] → 판 1 · 업체 비운 침구는 비교 안 함 · 차이 바스 −2 · 금액 −200원 · 누른 뒤 한 줄', rows.length === 1 && r0.rev === 1 && JSON.stringify(r0.diff_qty) === '{"large":-2,"small":0}' && r0.diff_amt === -200 && r0.ops_amt === 8500 && /차이 바스 −2/.test(c.r1201.t) && /안 적음 6품목/.test(c.r1201.t) && /−200원/.test(c.r1201.t) && /차이가 있습니다/.test(tt), `${JSON.stringify(r0).slice(0, 200)} / ${tt}`);
  // ③ 다시 저장 → 새 판
  await page.fill('#lwv-2026-12-01-large', '40'); for (const [k, v] of [['mq', 4], ['tq', 0], ['ms', 2], ['ts', 2], ['pc', 2], ['dc', 0]]) await page.fill('#lwv-2026-12-01-' + k, String(v));
  await page.click('#lwCard [data-lwsave="2026-12-01"]'); await page.waitForTimeout(600);
  rows = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:laundry') || '[]')); c = await card(page);
  rec('③-1 같은 날 다시 저장 = 새 판(rev 2, 앞 판 남음) · 8품목 모두 적음 = "일치" · "고침 1회"', rows.length === 2 && rows[1].rev === 2 && /일치/.test(c.r1201.t) && !/안 적음/.test(c.r1201.t) && /고침 1회/.test(c.r1201.t), c.r1201.t);
  // 재검수 C11: 하나만 적고 같아도 「일치」가 아니다 — 0을 적은 품목은 적은 것
  const c11 = await page.evaluate(() => { const L = OPS.Laundry, K = L.K3, ops = Object.fromEntries(K.map((k, i) => [k, i === 3 ? 0 : 5])), d = L.addDays(OPS.ymd(Date.now()), -1), see = v => { const r = L.compute({ period: d, rev: 1, ops, vendor: v }, []), x = document.createElement('div');
    x.innerHTML = L.card({ snaps: [], rows: [r], hist: [], today: OPS.ymd(Date.now()), can: { see: true } }); return { res: x.querySelector(`tr[data-lwday="${d}"]`).textContent, part: !!x.querySelector('#lwPart'), sum: x.querySelector('.lwsum').textContent }; };
    return { one: see({ [K[0]]: 5 }), all: see(ops), noZero: see(Object.assign({}, ops, { [K[3]]: null })) }; });
  rec('③-1b (C11) 1품목만 적고 같음 = 「일치」 아님 · "안 적음 7품목" · 누적도 "안 적음 7품목" / 8품목 = 「일치」 / 우리 0인 품목도 비우면 안 적음', !/일치/.test(c11.one.res) && /안 적음 7품목/.test(c11.one.res) && c11.one.part && /안 적음 7품목/.test(c11.one.sum) && /일치/.test(c11.all.res) && !c11.all.part && !/안 적음/.test(c11.all.sum) && /안 적음 1품목/.test(c11.noZero.res), JSON.stringify(c11));

  await page.fill('#lwv-2026-11-30-large', '43'); await page.click('#lwCard [data-lwsave="2026-11-30"]'); await page.waitForTimeout(600); c = await card(page);
  rec('③-2 7일 누적 차이 = 큰수건 +3장 · +300원 · "업체 숫자를 안 적은 날 5일" · 일부만 적은 날 1일', /7일 누적 차이\(업체 − 우리\): 바스 \+3장 · 페이스 0장 · 퀸 커버 0장 · 퀸 토퍼 커버 0장 · 싱글 커버 0장 · 싱글 토퍼 커버 0장 · 베개 커버 0장 · 이불 커버 0장 · 300원/.test(c.t) && /업체 숫자를 안 적은 날 5일/.test(c.t) && /일부 품목만 적은 날 1일/.test(c.t), c.t.slice(0, 260));
  // ④ 월 합계(지난달 11월: 30일 × 8,500 = 255,000)
  await page.fill('#lwm-amt', '250000'); await page.click('#lwCard [data-lwmon]'); await page.waitForTimeout(600); c = await card(page);
  rec('④ 지난달 월 합계: 우리 예상 255,000원 · 업체 250,000원 · 차이 −5,000원', /우리 예상 255,000원 · 업체 250,000원 · 차이\(업체 − 우리\) −5,000원/.test(c.t), (c.t.match(/지난달.{0,120}/) || [''])[0]);
  // ④-2 CSV: 판마다 한 줄(고친 판 포함) · 달 판 · 메모 칸 없음
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#lwCard [data-csvp="laundry|30"]').then(() => page.waitForTimeout(200)).then(() => page.click('#lwCard [data-csvgo="laundry"]'))]);
  let csv = []; if (dl) csv = require('fs').readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
  rec('④-2 세탁 대조 CSV: 판 3줄(12-01 판 1 · 2, 11-30) + 지난달 달 판 · 머리줄에 차이 금액 · 메모 칸 없음', csv.length === 5 && /"차이 금액"/.test(csv[0]) && !/메모|note/.test(csv[0]) && csv.filter(l => l.startsWith('"2026-12-01"')).length === 2 && csv.some(l => l.startsWith('"2026-11",')), `${csv.length}줄 ${csv.slice(0, 3).join(' | ').slice(0, 200)}`);
  // ④-3 「린넨 사용량」 [주] 표에 폐기(확인) · 세탁 예상 금액 · 업체 차이 칸(11-30~12-06 주: 11-30 · 12-01 = 8,500원 × 2 · 차이 = 11-30 +300 · 12-01 0)
  await page.click('#hkUse [data-hkview="w"]'); await page.waitForTimeout(800);
  const wk = await page.evaluate(() => { const c = document.getElementById('hkUse'); const h = [...c.querySelectorAll('table thead th')].map(x => x.textContent.trim()); const r = [...c.querySelectorAll('table tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim())).find(r => r[0] === '11-30~12-06'); return { h, r }; });
  const ix = k => wk.h.indexOf(k);
  rec('④-3 주별 보기: 폐기(확인) · 세탁 예상 금액 17,000원 · 업체 차이 300원', ix('폐기(확인)') > 0 && wk.r && wk.r[ix('세탁 예상 금액')] === '17,000원' && wk.r[ix('업체 차이')] === '300원', JSON.stringify(wk).slice(0, 300));
  // ⑤ 권한
  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00', keep: ctx }); const fp = fo.page;
  await closeDlg(fp); await auth(fp, { dept: 'FO', uid: 'u-fo', name: '프론트일반', allowed: ['FO'] }); await go(fp, 'desk'); await fp.waitForTimeout(800);
  rec('⑤-1 프론트 일반: 「세탁 대조」 없음', (await card(fp)) === null, '');
  await auth(fp, { dept: 'FO', uid: 'u-foh', name: '프론트부서장', head: true, role: 'dept_admin', allowed: ['FO'] }); await go(fp, 'board'); await go(fp, 'desk'); await fp.waitForTimeout(900);
  c = await card(fp);
  rec('⑤-2 프론트 부서장(상세 등급): 보임 · 저장된 단가 · 판이 그대로', c && /바스 100원/.test(c.t) && /일치/.test(c.r1201 ? c.r1201.t : ''), c ? c.t.slice(0, 160) : '없음');
  await page.bringToFront(); await auth(page, { dept: 'HK', uid: 'u-hk1', name: '룸메이드1' });
  const hkStaff = await page.evaluate(() => !!document.getElementById('lwCard'));
  rec('⑤-3 키핑 일반 계정: 「세탁 대조」 없음', !hkStaff, '');
  // ⑥ 정산 화면(같은 기기 저장을 읽음)
  const sp = await ctx.newPage(); const sErr = []; sp.on('pageerror', e => sErr.push(String(e)));
  await sp.goto(BASE + 'settle/clean.html?grade=detail'); await sp.waitForTimeout(1500);
  const sv = await sp.evaluate(() => { const b = document.getElementById('lauBody'), c = document.getElementById('lauCard'); return b ? { hidden: c.hidden, t: b.textContent.replace(/\s+/g, ' ').trim(), inputs: b.querySelectorAll('input, button').length, r: (b.querySelector('tr[data-lwday="2026-12-01"]') || {}).textContent || '' } : null; });
  rec('⑥ 「청소 · 세탁 정산」 세탁 비용 대조: 같은 숫자(7일 누적 +3장 · 12-01 일치 · 고침 1회) · 입력 칸 · 단추 0 · 오류 없음', sv && !sv.hidden && /바스 \+3장/.test(sv.t) && /일치/.test(sv.r) && /고침 1회/.test(sv.r) && sv.inputs === 0 && !sErr.length, sv ? `${sv.t.slice(0, 140)} · 입력 ${sv.inputs} · 오류 ${sErr.join('|')}` : '없음');
  const E = errs(log).concat(errs(fo.log));
  rec('화면 오류 없음', E.length === 0, E.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? '\nALL PASS' : '\n[FAIL] 일부');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
