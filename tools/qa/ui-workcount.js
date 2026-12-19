// 2026-12-19 대표 지시(원문 "프론트 처리완료 9개가 뜨는 이유는 ?" · "이거랑 + 채팅방 예시 글자 없애줘")
//   ① 메뉴 「처리 대기」 숫자 · 화면 제목 숫자 = 그 계정 「처리 대기」 화면에 실제로 보이는 남은 줄 수
//      (예전: Core.needsAck로 세어 프론트는 다른 부서끼리(키핑 → 시설) 업무 9건까지 숫자에 들어감, 화면 목록은 0)
//   ③ 2026-12-19 대표 지적(메뉴 서랍 「처리 대기 없음」인데 부서 카드 10): 부서 카드 숫자 = 메뉴 단추 숫자, 처리 대기와 같은 계산
//   ② 업무 채팅 입력 칸 예시 글자("예: 1713 생수 …") 없음 · 손님 정보 안내 한 줄은 그대로
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const HK = { name: 'qa키핑', uid: '', role: 'HK' };

// 키핑 → 시설 9건(손님 방 · 위치 없음 섞음) + 키핑 → 프론트 fo건
async function seed(page, fo) {
  await page.evaluate(async ([HK, fo]) => {
    window.__guardRole = 'HK';
    try {
      for (let i = 0; i < 9; i++) await OPS.Core.createTask({ kind: 'repair', title: '시험 수리 ' + (i + 1), room: '', toDept: 'FM', priority: i === 0 ? '긴급' : '일반' }, HK);
      for (let i = 0; i < fo; i++) await OPS.Core.createTask({ kind: 'issue', title: '시험 문의 ' + (i + 1), room: '', toDept: 'FO', priority: '일반' }, HK);
    } finally { window.__guardRole = ''; }
  }, [HK, fo]);
  await page.waitForTimeout(700);
}
// 메뉴 숫자 · 제목 · 화면 줄 수(넘어온 것 카드 + 세 줄의 머리 숫자 — 6장 넘으면 접히므로 줄 대신 머리 숫자를 셈)
async function read(page) {
  await go(page, 'work'); await page.waitForTimeout(300);
  return page.evaluate(() => {
    const tb = document.querySelector('#tabs [data-tab="work"]');
    const badge = tb && tb.querySelector('.tbadge') ? +tb.querySelector('.tbadge').textContent : 0;
    const h1 = [...document.querySelectorAll('#view h1, #view .homebar h1, #view .hbt')].map(e => e.textContent.trim()).find(x => /처리 대기/.test(x)) || '';
    const lanes = [...document.querySelectorAll('.lanes .lane h2 .c')].reduce((a, e) => a + (+e.textContent || 0), 0);
    const carry = [...document.querySelectorAll('.carryc')].filter(c => !/오래 넘어간/.test(c.textContent)).reduce((a, c) => a + c.querySelectorAll('.task, .hubd').length, 0);
    const role = (document.querySelector('#roles [data-role][aria-pressed="true"]') || {}).dataset || {};
    const card = document.querySelector('#roles [data-role][aria-pressed="true"] .n'), mb = document.getElementById('menuBadge');
    return { badge, tabTxt: tb ? tb.textContent.trim() : '', h1, rows: lanes + carry, role: role.role || '', card: card ? +card.textContent : 0, menu: mb && !mb.hidden ? +mb.textContent : 0 };
  });
}

(async () => {
  const b = await chromium.launch();
  const cases = [
    { role: 'fo', fo: 0, want: 0, name: '프론트 · 다른 부서끼리 9건만' },
    { role: 'fo', fo: 2, want: 2, name: '프론트 · 프론트 몫 2건' },
    { role: 'hk', fo: 0, want: 0, name: '키핑 · 시설에 맡긴 9건(③ 맡긴 것)만' },
    { role: 'fm', fo: 0, want: 9, name: '시설 · 받은 9건' },
    { role: 'mg', fo: 2, want: 11, name: '관리자 · 열린 업무 전체 11건' },
  ];
  for (const c of cases) {
    const { ctx, page, log } = await open(b, { role: c.role, time: '2026-12-02T10:00:00+09:00' });
    const before = await read(page);
    await seed(page, c.fo);
    const a = await read(page);
    const n = a.badge - before.badge, rows = a.rows - before.rows;
    rec(`① ${c.name}: 메뉴 숫자 = 화면 줄 수 = ${c.want} · 제목 같은 숫자`,
      n === c.want && rows === c.want && a.badge === a.rows && (a.badge ? new RegExp('처리 대기\\s*' + a.badge).test(a.h1) && new RegExp('처리 대기\\s*' + a.badge).test(a.tabTxt) : /처리 대기 없음/.test(a.h1) && /처리 대기 없음/.test(a.tabTxt)),
      `전 ${JSON.stringify(before)} · 후 ${JSON.stringify(a)}`);
    if (c.role !== 'mg') rec(`③ ${c.name}: 메뉴 서랍 부서 카드 숫자 = 메뉴 단추 숫자 · 늘어난 만큼 = 처리 대기 줄 수(다른 부서끼리 업무는 안 셈)`,
      a.role && a.card === a.menu && a.card - before.card === c.want && a.menu - before.menu === c.want, `전 카드 ${before.card} · 메뉴 ${before.menu} → 후 카드 ${a.card} · 메뉴 ${a.menu} (${a.role})`);
    rec(`  ${c.name}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 200));
    await ctx.close();
  }
  // ② 업무 채팅 입력 칸: 예시 글자 없음(한국어 · 영어 사전), 안내 한 줄 그대로
  {
    const { ctx, page } = await open(b, { role: 'fo' });   // 시험 서버가 내주는 파일 그대로 읽음
    const [chat, i18n] = await page.evaluate(() => Promise.all(['web/chat.js', 'js/i18n.js'].map(f => fetch(f, { cache: 'no-store' }).then(r => r.text()))));
    await ctx.close();
    const ph = (chat.match(/id="chatIn"[^>]*placeholder="([^"]*)"/) || [])[1];
    rec('② 채팅 입력 칸 예시 없음(예: · 호수 · 품목 없음) · aria-label 있음 · 손님 정보 안내 한 줄 그대로',
      ph !== undefined && !/예[:)]|\d{3,}|생수/.test(ph) && /id="chatIn"[^>]*aria-label="업무 대화 글"/.test(chat) && /손님 연락처 · 카드 정보는 올리지 마세요/.test(chat), `placeholder "${ph}"`);
    rec('② 영어 사전에도 옛 예시 없음', !/1713 생수 3병 부탁해요|e\.g\. 1713 water/.test(i18n) && i18n.includes(`["${ph}", `), '');
  }
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`\n처리 대기 숫자 · 채팅 예시: ${ok}/${R.length} 통과`); process.exit(ok === R.length ? 0 : 1);
})();
