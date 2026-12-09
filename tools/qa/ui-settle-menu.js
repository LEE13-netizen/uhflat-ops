// 정산 메뉴 순서 · 볼 사람(2026-12-07 대표 결정, 2026-12-08 결정 82 = 가 · DB 규칙 0043으로 바뀜)
//   순서 = DB 명단 → 청소 정산 → 일일 정산 → 월 정산, 각자 볼 수 있는 메뉴만.
//   DB 명단 · 청소 정산 · 일일 정산 = 프론트 전원 · 관리 부서 · OWNER / 월 정산 = OWNER · 책임 매니저 · 프론트 · 관리 부서장. 키핑 · 시설은 없음
//   ③ 청소 정산: 프론트 일반은 단가 · 업체를 보기만(입력 칸 · 저장 단추 없음), 책임 이상은 고침
//   ① OPS 메뉴(로그인 없는 시험판: 화면 역할 + 시험 스위치)에서 직급별로 보이는 정산 메뉴
//   ② 주소로 직접 들어오면(시험판 등급 흉내 ?grade=) 같은 기준으로 "권한 없음"
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const links = page => page.evaluate(() => { const b = document.getElementById('extLinks'); return b ? [...b.querySelectorAll('a.extlink')].map(a => a.id).filter(x => /^settle/.test(x)) : []; });
const ALL = ['settleDbLink', 'settleCleanLink', 'settleLink', 'settleMonthLink'];
(async () => {
  const b = await chromium.launch();
  const cases = [
    ['fo', null, ['settleDbLink', 'settleCleanLink', 'settleLink'], '프론트 일반 직원: DB 명단 · 청소 · 일일(월 정산 없음)'],
    ['fo', 'staffTestLead', ALL, '프론트 책임 매니저: 넷 다(순서 DB 명단 → 청소 → 일일 → 월)'],
    ['fo', 'staffTestHead', ALL, '프론트 부서장: 넷 다'],
    ['mg', null, ALL, '관리자 화면: 넷 다'],
    ['hk', 'staffTestHead', [], '키핑 부서장: 정산 메뉴 없음'],
    ['fm', null, [], '시설: 정산 메뉴 없음']
  ];
  for (const [role, sw, want, label] of cases) {
    const { ctx, page } = await open(b, { role });
    if (sw) {
      await page.evaluate(k => localStorage.setItem('opsFrameUi:' + k, '1'), sw);
      await page.reload(); await page.waitForTimeout(600);
      const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role];
      const pick = page.locator('#lock button:visible', { hasText: NAME }).first();
      if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    }
    const got = await links(page);
    rec(label, JSON.stringify(got) === JSON.stringify(want), got.join(' → ') || '없음');
    await ctx.close();
  }
  // 주소로 직접 들어오기
  const ctx = await b.newContext(); await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/, r => r.abort());
  const page = await ctx.newPage();
  const blocked = async (path, grade) => { await page.goto(BASE + 'settle/' + path + '?grade=' + grade); await page.waitForTimeout(500); return page.evaluate(() => { const e = document.getElementById('stBlock'); return e ? e.textContent : ''; }); };
  const P = [['', 'daily'], ['clean.html', 'clean'], ['db.html', 'db'], ['month.html', 'month']];
  for (const [p, m] of P) {
    const s = await blocked(p, 'staff'), d = await blocked(p, 'detail');
    const wantBlock = m === 'month';
    rec(`주소로 ${m}: 프론트 일반 = ${wantBlock ? '권한 없음' : '열림'} · 책임 이상 = 열림`, (wantBlock ? /권한 없음/.test(s) : !s) && !d, `일반 "${s.slice(0, 30)}" · 책임 "${d.slice(0, 20)}"`);
  }
  // ③ 청소 정산 단가 · 업체: 일반 = 보기만, 책임 이상 = 고침
  const priceUi = async grade => { await page.goto(BASE + 'settle/clean.html?grade=' + grade); await page.waitForTimeout(900);
    return page.evaluate(() => ({ inputs: document.querySelectorAll('#prices input[data-price]').length, save: !document.getElementById('priceAct').hidden,
      vendor: !document.getElementById('vendorAct').hidden, ro: !document.getElementById('priceRo').hidden, shown: (document.getElementById('prices').textContent || '').includes('원') })); };
  const ps = await priceUi('staff'), pd = await priceUi('detail');
  rec('청소 정산 단가 · 업체: 프론트 일반 = 보기만(입력 칸 0 · 저장 단추 · 업체 저장 숨김 · 안내 한 줄)', ps.inputs === 0 && !ps.save && !ps.vendor && ps.ro && ps.shown, JSON.stringify(ps));
  rec('청소 정산 단가 · 업체: 책임 이상 = 고침(입력 칸 · 저장 단추 보임)', pd.inputs > 0 && pd.save && pd.vendor && !pd.ro, JSON.stringify(pd));
  // 공용 PIN 계정: DB 명단만 막힘(예약자 성함 · 연락처, 0028 결정 25) · 청소 · 일일은 열림
  const lg = { db: await blocked('db.html', 'legacy'), clean: await blocked('clean.html', 'legacy'), daily: await blocked('', 'legacy') };
  rec('공용 계정: DB 명단 = 권한 없음(공용 계정 안내) · 청소 · 일일 = 열림', /공용 계정/.test(lg.db) && !lg.clean && !lg.daily, JSON.stringify(lg).slice(0, 120));
  const none = await blocked('', 'none');
  rec('주소로 일일 정산: 권한 없는 계정 = 권한 없음', /권한 없음/.test(none), none.slice(0, 30));
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
