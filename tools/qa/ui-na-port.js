// 2026-12-06 야간 검수(NIGHT AUDIT)를 OPS 안으로(대표 지시: "나이트 오딧 전체를 OPS에 반영, 한 곳에서")
//   ① (2026-12-08 숨김 → 2026-12-22 결정 437 = 가로 다시 보임) OPS 메뉴에 "야간 검수" 링크(na/, claude.ai 새 창 아님)  ② 소유자 = 관리자용, 그 밖 = 직원용 표가 이 기기에 남음
//   ③ na/는 표가 있으면 OPS 이름으로 바로 들어옴(이름·PIN 입구 없음), 관리자용만 관리 메뉴  ④ 표가 없거나 지났으면 "OPS에서 엽니다"
//   ⑤ 공개 저장소: 고정 PIN·개인 연락처가 파일에 없음  ⑥ 화면 오류 없음(외부 도구 주소가 막힌 것은 제외)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const asAuth = (page, owner) => page.evaluate(o => {
  window.OPS.Auth = { kind: 'personal', uid: o ? 'u-own' : 'u-fo', name: o ? '김소유' : '이프론트', dept: o ? 'MG' : 'FO', role: 'staff', owner: o, head: false, lead: false, admin: o, allowed: o ? ['FO', 'HK', 'FM', 'MG'] : ['FO'] };
}, owner);
const rerender = page => page.evaluate(() => { const t = [...document.querySelectorAll('[data-tab]')].find(x => x.offsetParent); if (t) t.click(); });
const hand = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsNA:v1') || 'null'));
async function naState(page) {
  return page.evaluate(() => {
    const vis = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const gate = document.getElementById('entryGate');
    return { block: !!document.getElementById('opsNaBlock'), back: !!document.getElementById('opsBackLink'), gateHidden: !gate || gate.classList.contains('hidden') || getComputedStyle(gate).display === 'none', adminTab: vis('sideBtnStaff'), recon: !!document.getElementById('sideBtnRecon'), edition: document.body.className.match(/edition-(\w+)/)?.[1] || '', title: document.title };
  });
}
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  // 잠그면 출입 표가 지워진다(로컬 시험판: 잠금 화면 · 운영: web/auth.js 로그아웃에서도 지움)
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'staff', name: 'x', exp: Date.now() + 1e6 })));
  const lk = await page.evaluate(() => { const b = document.querySelector('[data-lock], #lockBtn, .lockbtn'); if (b) { b.click(); return true; } return false; });
  await page.waitForTimeout(400);
  if (lk) rec('잠금: 야간 검수 출입 표 지움', await page.evaluate(() => localStorage.getItem('opsNA:v1') === null), '');
  else console.log('[NOTE] 잠금 단추를 찾지 못해 잠금 시험은 건너뜀');
  if (lk) { const p2 = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await p2.count()) { await p2.click(); await page.waitForTimeout(500); } }
  // ① ② 프론트 일반 직원
  await asAuth(page, false); await rerender(page); await page.waitForTimeout(400);
  const link = await page.evaluate(() => { const a = document.getElementById('naLink'); return a ? a.getAttribute('href') : null; });
  const ext = await page.evaluate(() => [...document.querySelectorAll('#extLinks a')].map(a => a.href).filter(h => /claude\.ai/.test(h)).length);
  // 2026-12-08 대표 결정 58 = 가로 숨겼다가, 2026-12-22 결정 437 = 가: OPS 「내일 청소표 만들기」 화면이 생길 때까지 다시 보임(야간 프론트 청소표 만들기)
  const settleN = await page.evaluate(() => [...document.querySelectorAll('#extLinks a')].filter(a => /^settle/.test(a.id)).length);
  const naTxt = await page.evaluate(() => (document.getElementById('naLink') || {}).textContent || '');
  rec('프론트: 메뉴에 "야간 검수"(na/ · 내일 청소표 만들기 안내) · 정산 메뉴는 그대로 · claude.ai 연결 없음', link === 'na/' && /내일 청소표 만들기/.test(naTxt) && ext === 0 && settleN >= 1, `야간 검수 링크=${link} · 정산 메뉴 ${settleN}개 · claude.ai 연결 ${ext}개`);
  // 메뉴 링크가 보이는 동안 "남은 기록 내보내기" 링크는 따로 띄우지 않는다(같은 na/ — 한 화면 한 이름)
  await page.evaluate(() => localStorage.setItem('uhcLocalDb:v1:reservationErrors', JSON.stringify({ r1: { date: '2026-12-01' } })));
  await rerender(page); await page.waitForTimeout(300);
  const left1 = await page.evaluate(() => { const a = document.getElementById('naLeftLink'); return a ? a.getAttribute('href') : null; });
  await page.evaluate(() => localStorage.setItem('uhcNaLeftoverDone', JSON.stringify({ at: Date.now() })));
  await rerender(page); await page.waitForTimeout(300);
  const left2 = await page.evaluate(() => !!document.getElementById('naLeftLink'));
  await page.evaluate(() => { localStorage.removeItem('uhcLocalDb:v1:reservationErrors'); localStorage.removeItem('uhcNaLeftoverDone'); });
  await rerender(page); await page.waitForTimeout(300);
  const left3 = await page.evaluate(() => !!document.getElementById('naLeftLink'));
  const naStill = await page.evaluate(() => !!document.getElementById('naLink'));
  rec('메뉴 "야간 검수"가 보이는 동안 "남은 기록 내보내기" 링크는 겹쳐 띄우지 않음(기록 있음 · 내보낸 뒤 · 없음 모두)', left1 === null && !left2 && !left3 && naStill, `남음=${left1} · 내보낸 뒤=${left2} · 없음=${left3} · 야간 검수 링크=${naStill}`);
  let h = await hand(page); const left = await page.evaluate(x => x - Date.now(), h ? h.exp : 0);   // 시험 시계(page.clock) 기준
  rec('프론트: 직원용 표 · 이름 · 12시간', !!h && h.edition === 'staff' && h.name === '이프론트' && left > 11 * 3600e3 && left <= 12 * 3600e3 + 5e3, JSON.stringify(h && { e: h.edition, n: h.name, h: Math.round(left / 36e5) }));
  // ③ 직원용으로 열기
  await page.goto(BASE + 'na/');   // 메뉴 링크와 같은 주소
  await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(2500);
  let s = await naState(page);
  rec('직원용: OPS 이름으로 바로 들어옴(입구 없음) · 막힘 없음 · OPS로 돌아가기', !s.block && s.gateHidden && s.back && s.recon, JSON.stringify(s));
  rec('직원용: 관리 메뉴(예약 기입자 누계 등) 안 보임', s.edition === 'staff' && s.adminTab === false, `edition=${s.edition} 관리 메뉴=${s.adminTab}`);
  // ② 소유자
  await page.goto(BASE + 'local.html#mg'); await page.waitForTimeout(800);
  const pick = page.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
  await asAuth(page, true); await rerender(page); await page.waitForTimeout(400);
  h = await hand(page);
  rec('소유자: 관리자용 표', !!h && h.edition === 'full' && h.name === '김소유', JSON.stringify(h && { e: h.edition, n: h.name }));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(3000);
  s = await naState(page);
  rec('관리자용: 들어옴 · 관리 메뉴 보임', !s.block && s.gateHidden && s.edition === 'full' && s.adminTab === true, JSON.stringify(s));
  // ③-2 관리자용 메뉴 전부 열기(19개) — 탭마다 화면 오류 없이 열림
  const errs0 = log.length;
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.sidebar-item[data-tab]')].map(x => x.dataset.tab));
  const opened = [];
  for (const t of tabs) {
    const ok = await page.evaluate(x => { const btn = document.querySelector('.sidebar-item[data-tab="' + x + '"]'); if (!btn) return false; btn.click(); return true; }, t);
    await page.waitForTimeout(250); if (ok) opened.push(t);
  }
  const tabErr = log.slice(errs0).filter(l => /pageerror/.test(l) && !/XLSX|Chart|forge|JSZip|Failed to load|net::/.test(l));
  rec('관리자용: 메뉴 ' + tabs.length + '개 모두 열림 · 오류 없음', tabs.length >= 19 && opened.length === tabs.length && tabErr.length === 0, `${opened.length}/${tabs.length} ${tabErr.slice(0, 2).join(' | ')}`);
  // ④ 표 없음 · 지난 표
  await page.evaluate(() => localStorage.removeItem('opsNA:v1')); await page.reload(); await page.waitForTimeout(1500);
  s = await naState(page);
  rec('표 없음: "OPS에서 엽니다" 막음', s.block === true, JSON.stringify(s));
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '옛표', exp: Date.now() - 1000 }))); await page.reload(); await page.waitForTimeout(1500);
  s = await naState(page);
  rec('지난 표: 막음(관리자용으로 열리지 않음)', s.block === true, JSON.stringify(s));
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'owner', name: 'x', exp: Date.now() + 1e6 }))); await page.reload(); await page.waitForTimeout(1500);
  s = await naState(page);
  rec('모르는 판 값: 막음', s.block === true, JSON.stringify(s));
  // ⑤ 공개 저장소에 넣으면 안 되는 값
  const txt = await page.evaluate(async () => (await fetch('/na/index.html')).text());
  const pin = /NIGHT_LOG_PIN\s*=\s*["']\d+/.test(txt), phone = /01[016789]-?\d{3,4}-?\d{4}/.test(txt), art = /window\.claude\.use\("user"\)/.test(txt);
  rec('na/ 파일: 고정 PIN·휴대폰 번호 없음', !pin && !phone, `PIN ${pin} · 번호 ${phone}`);
  rec('na/ 파일: 아티팩트 밖에서는 claude.ai 기능 없이 동작(원본 분기 유지)', art && /else dbCap = makeLocalDb\(\)/.test(txt), '');
  // ⑥ 화면 오류(외부 도구가 막혀 생기는 것 제외)
  const bad = log.filter(l => /pageerror/.test(l) && !/XLSX|Chart|forge|JSZip|Failed to load|net::/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
