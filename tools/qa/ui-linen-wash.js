// 2026-12-17 대표 결정 "10건 모두 진행"(docs/업무흐름-명확화-진단.md 3 · 4 · 5번) — 「린넨 · 세탁」 화면
//   ① 키핑(시험판 = 부서장 권한) 휴대폰: 메뉴 이름 「린넨 · 세탁」 · 맨 위 "이 화면 · 지금 할 일 ▶ ① 린넨실 수 적기 → 다음 ②" · 순서 칩 ① ② ③
//   ② 수건 숫자 두 칸: "린넨실 선반에 지금 있는 수(직접 센 값 · 장)" / "청소 기록 자동 합계(장)" · 입력 칸 이름 바스(장) · 페이스(장) · 화면에 큰/작은수건 없음
//   ③ 기준 설정(기본 수량 · 인실 · 인스펙 항목)은 접혀 있음 · 펼치면 린넨 기준표 · 인스펙 항목 카드
//   ④ [지금 할 일] 누르면 ① 칸으로 · 두 동 모두 적으면 지금 할 일이 ② 세탁 대조로 바뀜
//   ⑤ 분실물은 이 화면에 없고 보관함 「분실물」 맨 위(등록 칸 · 보관 중) — 등록하면 그 자리 목록에 · 끝난 것은 아래 「끝난 분실물」
//   ⑥ 프론트: 메뉴 이름 같음 · 보관함 「분실물」에서 [받았음] · 영어 화면 "Linen & Laundry" · 넘침 0 · 화면 오류 0
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const V = page => page.evaluate(() => {
  const v = document.getElementById('view'), t = v.innerText || '', side = document.querySelector('[data-tab="desk"]');
  const fold = document.querySelector('details[data-fold="lnset"]');
  return { t, menu: side ? side.textContent.trim() : '', over: document.documentElement.scrollWidth - innerWidth,
    bar: !!v.querySelector('.deskflow'), now: (v.querySelector('.deskflow .dfnow') || {}).textContent || '', chips: [...v.querySelectorAll('.deskflow [data-deskgo]')].map(b => b.dataset.deskgo),
    first: (v.querySelector('section.card:not(.deskflow)') || {}).id || '', lab: [...v.querySelectorAll('form[data-stock] label.tw')].map(l => l.textContent.trim()),
    fold: !!fold, foldOpen: !!(fold && fold.open), inFold: fold ? [...fold.querySelectorAll('section.card')].map(s => s.id) : [], lost: !!v.querySelector('#lostCard'),
    lostLink: !!v.querySelector('[data-tab="rooms"][data-ak="lost"]') };
});
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T10:00:00+09:00' });
  await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(900);
  let v = await V(page);
  rec('①-1 메뉴 이름 「린넨 · 세탁」(옛 「재고·분실물」 없음)', v.menu === '린넨 · 세탁' && !/재고·분실물/.test(v.t), v.menu);
  rec('①-2 맨 위 "이 화면: 린넨 · 세탁" · 지금 할 일 ▶ ① 린넨실 수 적기 → 다음: ② 세탁 대조 · 순서 칩 ① ② ③', v.bar && /이 화면: 린넨 · 세탁/.test(v.t) && /지금 할 일 ▶\s*① 린넨실 수 적기/.test(v.now) && /다음: ② 세탁 대조/.test(v.now) && v.chips.slice(0, 3).join() === 'stockCard,lwCard,lgCard', v.now + ' | ' + v.chips.join());
  rec('②-1 첫 카드 = ① 린넨실 수 적기 · "린넨실 선반에 지금 있는 수(직접 센 값 · 장)" · "청소 기록 자동 합계(장)" 두 칸', v.first === 'stockCard' && /린넨실 선반에 지금 있는 수\s*직접 센 값 · 장/.test(v.t) && /청소 기록 자동 합계\s*장 · 오늘 객실에 넣은 수/.test(v.t), v.first);
  rec('②-2 입력 칸 이름 = 바스(장) · 페이스(장) · 화면에 "큰수건 · 작은수건" 없음', v.lab.length >= 2 && v.lab.every((l, i) => l === (i % 2 ? '페이스(장)' : '바스(장)')) && !/큰수건|작은수건/.test(v.t), v.lab.join(','));
  rec('③-1 기준 설정은 접혀 있음(시험판 기준표 있음) · 안에 린넨 기준표 · 인스펙 항목', v.fold && v.inFold.includes('lnCard') && v.inFold.includes('inspCard'), JSON.stringify({ open: v.foldOpen, inFold: v.inFold }));
  rec('⑤-1 분실물 카드는 이 화면에 없음 · 보관함 「분실물」 링크', !v.lost && v.lostLink, JSON.stringify({ lost: v.lost, link: v.lostLink }));
  rec('⑥-1 휴대폰 넘침 0', v.over <= 2, v.over);
  // ④ [지금 할 일] → ① 칸 · 두 동 모두 적으면 ② 세탁 대조로
  await page.click('.deskflow .dfnow [data-deskgo]'); await page.waitForTimeout(900);
  const top = await page.evaluate(() => Math.round(document.getElementById('stockCard').getBoundingClientRect().top));
  rec('④-1 [지금 할 일] 누르면 ① 칸이 화면 위쪽에', top > -40 && top < 260, top);
  const forms = await page.locator('form[data-stock]').count();
  for (let i = 0; i < forms; i++) {
    const f = page.locator('form[data-stock]').nth(i);
    await f.locator('input[id^="sb-"]').fill(String(40 + i)); await f.locator('input[id^="ss-"]').fill(String(30 + i));
    await f.locator('button[type=submit]').click(); await page.waitForTimeout(600);
  }
  v = await V(page);
  rec('④-2 두 동 모두 적으면 지금 할 일 = ② 세탁 대조 · 줄에 "바스 타월 40장 · 페이스 타월 30장"', /지금 할 일 ▶\s*② 세탁 대조/.test(v.now) && /바스 타월 40장 · 페이스 타월 30장/.test(v.t), v.now);
  // ⑤ 보관함 「분실물」
  await page.click('#view [data-tab="rooms"][data-ak="lost"]'); await page.waitForTimeout(800);
  let a = await page.evaluate(() => { const v = document.getElementById('view'), c = v.querySelector('#lostCard'), cards = [...v.querySelectorAll('section.card')]; return { c: !!c, form: !!v.querySelector('#lForm'), firstCard: cards[0] ? cards[0].id : '', t: v.innerText, ak: (v.querySelector('[data-ak][aria-pressed="true"]') || {}).dataset ? v.querySelector('[data-ak][aria-pressed="true"]').dataset.ak : '' }; });
  rec('⑤-2 링크 → 보관함 「분실물」: 맨 위 분실물 카드(등록 칸) · 아래 「끝난 분실물」', a.ak === 'lost' && a.c && a.form && a.firstCard === 'lostCard' && /끝난 분실물/.test(a.t), JSON.stringify({ ak: a.ak, first: a.firstCard }));
  const no = await page.evaluate(() => { const o = document.querySelector('#lForm select, #lForm input[list]'); return o ? (o.tagName === 'SELECT' ? [...o.options].map(x => x.value).find(x => x) : '') : ''; });
  const roomIn = page.locator('#lForm input').first();
  if (await page.locator('#lForm select').count()) { await page.locator('#lForm select').first().selectOption({ index: 1 }).catch(() => {}); } else { await roomIn.fill('201'); }
  await page.fill('#lItem', '시험 우산'); await page.click('#lForm button[type=submit]'); await page.waitForTimeout(800);
  a = await page.evaluate(() => { const c = document.getElementById('lostCard'); return { t: c ? c.innerText : '', still: !!document.querySelector('#view [data-ak="lost"][aria-pressed="true"]') }; });
  rec('⑤-3 보관함에서 분실물 등록 → 같은 자리 목록에 "시험 우산" · 보관함 「분실물」 그대로', /시험 우산/.test(a.t) && a.still, String(no) + ' ' + a.t.slice(0, 120));
  rec('⑥-2 키핑 화면 오류 없음', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '0');
  await ctx.close();
  // ⑥ 프론트
  const f = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
  await closeDlg(f.page); await go(f.page, 'desk'); await f.page.waitForTimeout(800);
  const fv = await V(f.page);
  rec('⑥-3 프론트: 메뉴 이름 「린넨 · 세탁」 · 분실물 카드 없음 · 보관함 링크', fv.menu === '린넨 · 세탁' && !fv.lost && fv.lostLink, fv.menu);
  await go(f.page, 'rooms'); await f.page.click('#view [data-ak="lost"]'); await f.page.waitForTimeout(700);
  const fl = await f.page.evaluate(() => !!document.querySelector('#view #lostCard #lForm'));
  rec('⑥-4 프론트: 보관함 「분실물」 맨 위 등록 칸', fl, String(fl));
  await f.page.evaluate(() => { localStorage.setItem('opsFrameUi:lang', 'en'); }); await f.page.reload(); await f.page.waitForTimeout(900); await closeDlg(f.page);
  const en = await f.page.evaluate(() => { const s = document.querySelector('[data-tab="desk"]'); return s ? s.textContent.trim() : ''; });
  rec('⑥-5 영어 화면 메뉴 "Linen & Laundry"', /Linen & Laundry/.test(en), en);
  rec('⑥-6 프론트 화면 오류 없음', !errs(f.log).length, errs(f.log).slice(0, 2).join(' | ') || '0');
  await f.ctx.close(); await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})();
