// 키핑 정산 페이지 = 「청소 · 세탁 정산」(docs/키핑정산-더티룸-설계.md 2장, 대표 결정 44 · 64 · 65 · 66)
//   ① 이름: OPS 메뉴 · 화면 제목 「청소 · 세탁 정산」
//   ② 프론트 일반: 청소 특이사항 카드 보임 · 넣으면 목록에 나옴 · 파일 대조 보임 · 세탁 대조 카드 안 보임
//   ③ 상세 등급: 세탁 대조 카드("준비 중") 보임
//   ④ 키핑 부서장: 서버 규칙(0042) 전에는 문이 닫혀 "권한 없음" / 시험판 ?hkopen=1 로 미리 열면 보기 전용(단가 입력 칸 0 · 파일 대조 없음 · 실행 저장 없음) + 특이사항 넣기 + 세탁 카드
//   가짜 자료만 쓴다(시험판 = 이 기기 저장)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch();
  { // ① OPS 메뉴 이름(프론트)
    const { ctx, page } = await open(b, { role: 'fo' });
    const t = await page.evaluate(() => { const a = document.getElementById('settleCleanLink'); return a ? a.textContent : ''; });
    rec('OPS 메뉴 이름 「청소 · 세탁 정산」', /청소 · 세탁 정산/.test(t), t.slice(0, 40) || '없음');
    await ctx.close();
  }
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/, r => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const go = async q => { await page.goto(BASE + 'settle/clean.html' + q); await page.waitForTimeout(1200); };
  const ui = () => page.evaluate(() => ({ block: (document.getElementById('stBlock') || {}).textContent || '', title: document.title, h1: (document.querySelector('h1') || {}).textContent || '',
    iss: !document.getElementById('issCard').hidden, lau: !document.getElementById('lauCard').hidden, cmp: !document.getElementById('cmpWrap').hidden,
    inputs: document.querySelectorAll('#prices input[data-price]').length, save: !document.getElementById('priceAct').hidden,
    runs: (() => { try { const d = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /settle/i.test(k) && /runs/.test(localStorage.getItem(k) || '')) || '') || '{}'); return (d.runs || []).length; } catch (e) { return -1; } })() }));
  // ② 프론트 일반
  await go('?grade=staff'); let u = await ui();
  rec('화면 제목 「청소 · 세탁 정산」', /청소 · 세탁 정산/.test(u.title) && /청소 · 세탁 정산/.test(u.h1), u.h1);
  rec('프론트 일반: 특이사항 카드 · 파일 대조 보임, 세탁 대조 안 보임', u.iss && u.cmp && !u.lau && !u.block, JSON.stringify({ iss: u.iss, cmp: u.cmp, lau: u.lau }));
  await page.fill('#issRoom', '1201'); await page.fill('#issCause', '시험: 1201 재실 청소 청소표와 다름'); await page.fill('#issAction', '업체 확인');
  await page.click('#issSave'); await page.waitForTimeout(800);
  const li = await page.evaluate(() => [document.getElementById('issMsg').textContent, document.getElementById('issList').textContent]);
  rec('프론트 일반: 청소 특이사항 저장 → 목록에 나옴', /저장됨/.test(li[0]) && /1201/.test(li[1]) && /청소표와 다름/.test(li[1]), li.join(' | ').slice(0, 90));
  await page.fill('#issCause', ''); await page.click('#issSave'); await page.waitForTimeout(300);
  const emptyMsg = await page.evaluate(() => document.getElementById('issMsg').textContent + '|' + document.getElementById('issCause').validity.valid);
  rec('빈 내용은 저장 안 됨(필수 칸)', /false/.test(emptyMsg), emptyMsg);
  // ③ 상세 등급
  await go('?grade=detail'); u = await ui();
  rec('상세 등급: 세탁 대조 카드("준비 중") 보임 · 단가 고침', u.lau && u.inputs > 0 && u.save, JSON.stringify({ lau: u.lau, inputs: u.inputs }));
  // ④ 키핑 부서장
  await go('?grade=hkhead'); u = await ui();
  rec('키핑 부서장(0042 전): 문 닫힘 = 권한 없음', /권한 없음/.test(u.block), u.block.slice(0, 40));
  await go('?grade=hkhead&hkopen=1'); u = await ui();
  rec('키핑 부서장(미리 열기): 보기 전용 — 단가 입력 칸 0 · 저장 단추 숨김 · 파일 대조 숨김', !u.block && u.inputs === 0 && !u.save && !u.cmp, JSON.stringify({ inputs: u.inputs, save: u.save, cmp: u.cmp }));
  rec('키핑 부서장(미리 열기): 특이사항 카드 · 세탁 대조 카드 보임', u.iss && u.lau, JSON.stringify({ iss: u.iss, lau: u.lau }));
  await page.fill('#issCause', '시험: 키핑 부서장 특이사항'); await page.click('#issSave'); await page.waitForTimeout(800);
  const hm = await page.evaluate(() => document.getElementById('issMsg').textContent);
  rec('키핑 부서장(미리 열기): 청소 특이사항 남기기 됨', /저장됨/.test(hm), hm);
  // 휴대폰 폭
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(300);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  rec('휴대폰 폭(375): 가로로 밀리지 않음', m.sw <= m.cw, JSON.stringify(m));
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 2).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
