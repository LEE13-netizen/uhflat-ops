// 「객실 구조」(운영판 세 번째 보기, web/room-plan.js) + 운영판 순서 바꿈(2026-12-28 대표 지시) — 도면은 지어낸 것만 쓴다(실제 도면 자료는 저장소에 넣지 않음)
//   ① 커맨드 센터가 있으면: 운영판 = 청소표가 첫 보기 · 전환 줄 [청소표 | 운영 요약 | 객실 구조] · 메뉴에 배치도 없음 · 숫자(거르기)로 들어가면 배치도가 그대로 열리고 지금 자리로 보임
//   ② 커맨드 센터가 없으면(0074 전): 전처럼 배치도가 첫 보기
//   ③ 자료가 없으면 직원에게는 메뉴가 없고, 자료가 있으면 타입별 호수 목록 → 방 하나 · 이전/다음 · 찾기 · 뒤로가기 = 목록
//   ④ 키핑 부서장만 고침: 돌리기 → 저장 → 그 호수에만 · 다시 그려도(다른 직원의 저장) 고치던 것이 남음 · 프론트에는 고치기 단추 없음
//   ⑤ 객실 창 [객실 구조] 1번 → 그 방 · 화면을 떠나면 그림(캔버스)이 사라짐 · 휴대폰 넘침 0 · 화면 오류 0
const { open, chromium } = require('./ui-common.js');
const fs = require('fs'), path = require('path'), S = process.env.S;
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
const room = (over = {}) => Object.assign({ fp: box(0, 0, 4000, 7000), in: box(120, 120, 3880, 6880), area: 25, floor: 'wood', w: [[120, 4800, 2200, 4920], [2100, 4920, 2200, 6880]], s: [], g: [], win: [[600, -10, 3400, 130]], d: [[2700, 6870, 3600, 7010, '0-']], fl: [[120, 4920, 2100, 6880, 'bath']],
  f: [['tall', 3300, 3600, 3880, 4800, 'E'], ['wc', 700, 4920, 'N']], m: [['sofa', 140, 2900, 990, 4500, 'W'], ['ct', 1500, 3300, 2000, 3900]], beds: { T1: [['Q', 120, 500, 'W']], T2: [['S', 120, 300, 'W'], ['TS', 120, 1600, 'W', 1]] }, at: [2600, 5400] }, over);
const line = (n, t) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1).padStart(2, '0'), [t, [i * 4000, 0, (i + 1) * 4000, 7000], i % 2 ? 'x' : '']]));
const wing = (b, name, t) => ({ b, name, fl: [2, 18], turn: 0, rooms: line(24, t), except: {}, halls: [[0, 7000, 96000, 8500]], core: [], wells: [], open: [] });
// 도면 자료의 이름(지은이름…)과 코드(T1 …)는 어디에도 보이면 안 된다(607) — 보이는 이름은 예약표 글자(TYPES)에서만
const sale = { codes: { T1: ['지은이름 하나', { Q: 1 }], T2: ['지은이름 둘', { S: 1, TS: 1 }], T3: ['지은이름 셋', { S: 1 }] }, ops: [['Test Double', 'T1'], ['Test Twin', 'T2'], ['Sample', 'T3']], only: { 1405: 'T2', 705: 'T2' } };
const PLAN = { v: 1, unit: 'mm', src: { '본관': '지어낸 도면', '신관': '지어낸 도면' }, types: { '시A': room(), '시B': room({ area: 31 }) }, wings: { '본관 시험동': wing('본관', '시험동', '시A'), '신관': wing('신관', '', '시B') }, sale: { kinds: { Q: '퀸', S: '싱글', TQ: '퀸 토퍼', TS: '싱글 토퍼' }, '본관': sale, '신관': sale } };
const SH = (k, ko, en, n = 2) => `${k} type. ${ko} (${n}인실)\n[Test Building] ${en}`;
const TYPES = { 'main-1203': SH('9A', '가짜 하나', 'Test Double'), 'main-705': SH('9A', '가짜 하나', 'Test Double'), 'main-1101': SH('9B-1', '가짜 둘', 'Test Twin', 3), 'main-804': SH('9B', '가짜 셋', 'Sample Suite'), 'main-805': SH('9A', '가짜 넷', 'Sample Suite (Barrier Free)'), 'annex-1405': '[Test Wings] \nTest Double\n2인', 'annex-1406': '[Test Wings] \nTest Double\n2인', 'annex-1407': '시험 Sample 글' };
const three = () => { const f = path.join(S, 'node_modules/three/build/three.min.js'); if (!fs.existsSync(f)) { try { require('child_process').execSync('npm i three@0.149.0 --silent --no-audit --no-fund', { cwd: S, stdio: 'ignore', timeout: 120000 }); } catch (e) {} } return fs.existsSync(f) ? f : ''; };
const JS3 = three();
async function boot(b, { role = 'fo', auth, chat = true, data = true, mobile = false, dark = false } = {}) {
  const { ctx, page, log } = await open(b, { role, mobile });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/three@/, r => JS3 ? r.fulfill({ path: JS3, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await page.evaluate(([PLAN, TYPES, data, dark]) => { localStorage.setItem('opsFrameUi:theme', dark ? 'night' : 'day');
    const k = 'opsFrame:v1:', P = JSON.parse(localStorage.getItem(k + 'property')); Object.entries(TYPES).forEach(([id, t]) => { if (P.main.rooms[id]) P.main.rooms[id].sheetType = t; }); localStorage.setItem(k + 'property', JSON.stringify(P));
    if (data) localStorage.setItem(k + 'roomPlan', JSON.stringify({ on: { v: 1 }, main: { plan: PLAN } })); else localStorage.removeItem(k + 'roomPlan');
  }, [PLAN, TYPES, data, dark]);
  await page.reload(); await page.waitForTimeout(900);
  const NAME = { fo: '프론트', hk: '키핑', mg: '관리자' }[role], pick = page.locator('#lock button:visible', { hasText: NAME }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
  await page.evaluate(([auth, chat]) => { if (auth) OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', deptName: '', homeB: '', allowed: [auth.dept || 'FO'] }, auth);
    if (chat) OPS.Chat = Object.assign(OPS.Chat || {}, { state: () => ({ on: true }) }); OPS.RoomPlan.S.asked = false; dispatchEvent(new Event('ops-chat-on')); }, [auth || null, chat]);
  await page.waitForTimeout(700); await page.evaluate(() => { const x = document.getElementById('dlg'); if (x && x.open) x.close(); }); await page.waitForTimeout(500);
  return { ctx, page, log };
}
const tab = async (page, t) => { await page.evaluate(t => { const e = [...document.querySelectorAll(`[data-tab="${t}"]`)].find(x => x.offsetParent) || document.querySelector(`[data-tab="${t}"]`); if (e) e.click(); }, t); await page.waitForTimeout(500); };
const sw = page => page.evaluate(() => [...document.querySelectorAll('#view .viewsw[aria-label="운영판 보기"] button')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join('|'));
const ready = page => page.waitForFunction(() => { const s = OPS.RoomPlan.S, m = document.getElementById('rpMsg'), g = document.getElementById('rpGl'); return s.no && g && g.querySelector('canvas') && m.hidden && !document.getElementById('rpCard').hidden; }, null, { timeout: 60000, polling: 200 });
const txt = (page, q) => page.evaluate(q => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, q);
const errs = log => log.filter(x => /^(error|pageerror)/.test(x) && !/GPU|WebGL|GroupMarker|ERR_/i.test(x));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    { const { ctx, page, log } = await boot(b, { auth: { dept: 'FO', head: true } });
      const main = await page.evaluate(() => { const e = [...document.querySelectorAll('#rail .rm')].find(x => x.textContent.includes('운영판')); const t = e && e.dataset.tab; if (e) e.click(); return t; }); await page.waitForTimeout(600);
      rec('① 운영판을 누르면 청소표', main === 'svc' && await sw(page) === '청소표*|운영 요약|객실 구조', main + ' · ' + await sw(page));
      const menu = await page.evaluate(() => [...document.querySelectorAll('#tabs [data-tab]')].map(x => x.dataset.tab).join());
      rec('① 메뉴에 배치도 없음 · 객실 구조 있음', !/board/.test(menu) && /svc,rplan/.test(menu), menu);
      await tab(page, 'ctl'); rec('① 운영 요약 보기', await sw(page) === '청소표|운영 요약*|객실 구조', await sw(page));
      const g = await page.evaluate(() => { const e = document.querySelector('.ctl [data-gotab="board"]:not([disabled])'); if (e) e.click(); return !!e; }); await page.waitForTimeout(600);
      rec('① 숫자로 들어가면 배치도(거르기) 그대로 · 지금 자리로 보임', g && /\|배치도\*$/.test(await sw(page)) && await page.evaluate(() => !!document.querySelector('#view .bfline, #view .bsec')), await sw(page));
      await tab(page, 'svc'); rec('① 청소표로 돌아오면 배치도 칸은 사라짐', !/배치도/.test(await sw(page)), await sw(page));
      await tab(page, 'rplan'); await page.waitForTimeout(500);
      const L = await page.evaluate(() => [...document.querySelectorAll('.rpty')].map(x => x.querySelector('h3').innerText.replace(/\s+/g, ' ') + ' → ' + [...x.querySelectorAll('[data-rpno] b')].map(y => y.textContent).join()).join(' / '));
      rec('③ 타입별 호수 목록(본관) = 예약표 이름 · 시트의 타입 글자 순서(9A → 9B → 9B-1 → Barrier Free)', L.replace(/ ?(\d+실)/g, ' $1') === '9A type · Test Double 2실 → 1203,705 / 9B type · Sample Suite 싱글 1 1실 → 804 / 9B-1 type · Test Twin 싱글 1 + 싱글 토퍼 1 1실 → 1101 / 9A type · Sample Suite (Barrier Free) 싱글 1 1실 → 805', L);
      const sub = await page.evaluate(() => [...document.querySelector('.rpty').querySelectorAll('h4')].map(x => x.innerText.replace(/\s+/g, ' ')).join(' / ')); rec('607 같은 이름은 하나 · 그 아래 침대 구성으로 구분', sub.replace(/ ?(\d+실)/g, ' $1') === '퀸 1 1실 / 싱글 1 + 싱글 토퍼 1 1실', sub);
      const raw = () => page.evaluate(() => document.querySelector('.rphost').outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, x => (x.match(/aria-label="[^"]*"|>[^<]+</g) || []).join(' ')));
      const made = h => (h.match(/지은이름|\bT[123]\b|시[AB]|(^|[\s>",])[A-Z가-힣] 구조|타입, 전용/g) || []).join();
      rec('607 지은 이름 · 코드 · 구조 글자 0(목록, 읽어 주는 글 포함)', made(await raw()) === '', made(await raw()) || '0');
      await page.evaluate(() => { document.querySelector('[data-rpb="신관"]').click(); }); const A = await page.evaluate(() => [...document.querySelectorAll('.rpty h3 span')].map(x => x.textContent).join(' / ')); rec('607 신관 = 영어 이름만 · 모르는 꼴은 시트 글 그대로 한 줄', A === 'Test Double / 시험 Sample 글', A); await page.evaluate(() => { document.querySelector('[data-rpb="본관"]').click(); });
      if (JS3) {
        await page.click('[data-rpno="1203"]'); await ready(page);
        rec('③ 호수 → 방 하나만', await page.evaluate(() => { const i = OPS.RoomPlan.S; return i.no === '1203' && document.querySelectorAll('#rpGl canvas').length === 1 && !document.querySelector('.rplist').offsetParent; }), await txt(page, '#rpT') + ' · ' + (await txt(page, '#rpCard')).slice(0, 80));
        rec('607 방 카드 · 그림에도 지은 이름 · 코드 · 구조 0 · 판매 타입 = 예약표 이름', made(await raw()) === '' && /판매 타입 9A type · Test Double 침대 퀸 1/.test(await txt(page, '#rpCard')), made(await raw()) || (await txt(page, '#rpCard')).slice(0, 90));
        rec('④ 프론트 부서장에게는 고치기 단추 없음', await page.locator('[data-rp="edit"]').count() === 0, '고치기 0');
        await page.click('[data-rp="next"]'); await page.waitForTimeout(300); const n1 = await txt(page, '#rpT');
        await page.fill('#rpQ', '1405'); await page.press('#rpQ', 'Enter'); await page.waitForTimeout(400); const n2 = await txt(page, '#rpT'), c2 = await txt(page, '#rpCard');
        rec('③ 다음 호수 · 다른 건물 호수 찾기 · 같은 타입 이름이라도 예외 방은 다른 침대', /^705호/.test(n1) && /^1405호 신관/.test(n2) && /판매 타입 Test Double 침대 싱글 1 \+ 싱글 토퍼 1/.test(c2), n1 + ' · ' + n2 + ' · ' + c2.slice(0, 60));
        await page.goBack(); await page.waitForTimeout(500); rec('③ 뒤로가기 = 호수 목록', await page.evaluate(() => OPS.RoomPlan.S.no === '' && !!document.querySelector('.rplist').offsetParent), '목록');
        await page.evaluate(() => document.querySelector('[data-rpno="1405"], [data-rpno]').click()); await page.waitForTimeout(500); await tab(page, 'svc');
        rec('⑤ 화면을 떠나면 그림이 사라짐', await page.evaluate(() => !document.querySelector('#rpGl canvas') && !document.querySelector('.rphost')), '캔버스 0');
        await tab(page, 'ctl'); await page.evaluate(() => { const x = document.createElement('button'); x.dataset.room = 'main-705'; document.getElementById('view').append(x); x.click(); }); await page.waitForTimeout(600);
        const has = await page.locator('#dlg [data-rplan="main-705"]').count(); if (has) await page.click('#dlg [data-rplan="main-705"]'); await ready(page).catch(() => {});
        rec('⑤ 객실 창 [객실 구조] 1번 → 그 방', has === 1 && /^705호/.test(await txt(page, '#rpT')) && !(await page.evaluate(() => document.getElementById('dlg').open)), await txt(page, '#rpT'));
        await tab(page, 'svc'); await tab(page, 'rplan'); await page.waitForTimeout(400); const still = await page.evaluate(() => OPS.RoomPlan.S.no); await ready(page); await page.waitForTimeout(500);
        const m1 = await page.evaluate(() => document.getElementById('rpMsg').hidden); await page.evaluate(() => { const c = document.querySelector('#rpGl canvas'); (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(); }); await page.waitForTimeout(400);
        const m2 = await txt(page, '#rpMsg'); await page.click('[data-rp="back"]'); await page.waitForTimeout(200); await page.click('[data-rpno="1203"]'); await ready(page).catch(() => {}); const m3 = await page.evaluate(() => [document.getElementById('rpMsg').hidden, document.querySelectorAll('#rpGl canvas').length]);
        rec('⑤ 나갔다 와도 보던 방 · 거짓 알림 없음 · 그래픽이 멈추면 알리고 다시 열면 그려짐', still === '705' && m1 && /그래픽 메모리/.test(m2) && m3[0] && m3[1] === 1, JSON.stringify([still, m1, m2, m3]));
      // 예약표의 타입 글이 바뀌면(연동) 이름이 저절로 따라간다 — 방 카드도, 목록도
      await page.evaluate(async () => { const p = await OPS.Store.get('property', 'main'); p.rooms['main-1203'].sheetType = '9C type. 가짜 새 (2인실)\n[Test Building] New Test Double'; await OPS.Store.set('property', 'main', p); }); await page.waitForTimeout(1200); await page.evaluate(() => dispatchEvent(new Event('ops-chat-on'))); await page.waitForTimeout(600);
      const nw = await txt(page, '#rpCard'); await page.click('[data-rp="back"]'); await page.waitForTimeout(300); const nl = await txt(page, '#rpList'); rec('607 시트 글이 바뀌면 따라감(카드 · 목록)', /9C type · New Test Double/.test(nw) && /9C type · New Test Double/.test(nl) && /9A type · Test Double 싱글 1/.test(nl), nw.slice(0, 80));
      } else console.log('[NOTE] three.js를 받지 못해 입체 그림 확인은 건너뜀');
      rec('화면 오류 없음(프론트)', errs(log).length === 0, errs(log).slice(0, 2).join(' / ') || '0건'); await ctx.close(); }
    if (JS3) { const { ctx, page, log } = await boot(b, { role: 'hk', auth: { dept: 'HK', head: true, name: '시험키핑장', homeB: 'main' } });
      await tab(page, 'rplan'); await page.click('[data-rpno="1101"]'); await ready(page);
      rec('확인 안 된 침대는 말로 알림', /싱글 토퍼 자리는 확인이 필요합니다/.test(await txt(page, '#rpCard')), '알림');
      await page.click('[data-rp="edit"]'); await page.waitForTimeout(300);
      const pt = await page.evaluate(() => { const r = document.querySelector('.pr-it[data-i="0"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.click(...pt); await page.waitForTimeout(200);
      await page.click('[data-rp="rot"]'); await page.waitForTimeout(300);
      await page.evaluate(() => OPS.Store.set('stock', 'qa__x', { at: 1 })); await page.evaluate(() => dispatchEvent(new Event('ops-chat-on'))); await page.waitForTimeout(800);
      rec('④ 다시 그려도 고치던 것이 남음', await page.evaluate(() => OPS.RoomPlan.busy() && !!document.querySelector('[data-rp="save"]')), '고치는 중');
      await page.click('[data-rp="back"]'); rec('④ 저장 전에는 떠나지 않고 알림', /저장하거나 취소/.test(await txt(page, '.rpsay')) && await page.evaluate(() => OPS.RoomPlan.S.no === '1101'), await txt(page, '.rpsay'));
      await page.click('[data-rp="save"]'); await page.waitForTimeout(500);
      const D = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:roomPlan'))), X = D['main-1101'];
      rec('④ 저장 = 그 호수에만 · 침대 방향이 바뀜 · 누가 · 언제', !!X && X.beds[0][3] !== 'W' && X.code === 'T2' && X.by === '시험키핑장' && !!X.at && Object.keys(D).sort().join() === 'main,main-1101,on', JSON.stringify(X && X.beds));
      rec('④ 저장 뒤 이 호수 배치', /이 호수 배치/.test(await txt(page, '#rpCard')) && !/확인이 필요/.test(await txt(page, '#rpCard')), (await txt(page, '#rpCard')).slice(0, 90));
      await page.click('[data-rp="back"]'); await page.waitForTimeout(200); rec('④ 목록에 저장 표시 1', await page.evaluate(() => [...document.querySelectorAll('[data-rpno].ok')].map(x => x.dataset.rpno).join()) === '1101' && /배치 저장 1 \/ 8실/.test(await txt(page, '#rpFt')), await txt(page, '#rpFt'));
      const kr = () => page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.rphost'), 4), o = []; while (w.nextNode()) { const p = w.currentNode.parentElement; if (/[가-힣]/.test(w.currentNode.data) && p.getClientRects().length) o.push(w.currentNode.data.trim()); } return o.filter(x => !/지어낸|시험동/.test(x)); });
      await page.evaluate(() => { document.getElementById('langBtn').click(); }); await page.waitForTimeout(700); const k1 = await kr(); await page.click('[data-rpno="1101"]'); await ready(page); await page.waitForTimeout(400); const k2 = await kr(); await page.click('[data-rp="edit"]'); await page.waitForTimeout(400); const k3 = await kr();
      await page.click('[data-rp="cancel"]'); await page.waitForTimeout(300);const en2 = await txt(page, '#rpCard'); rec('607 영어 화면도 같은 이름', /9B-1 type · Test Twin/.test(en2), en2.slice(0, 80));
      rec('영어 화면: 목록 · 방 · 고치기에 한국어 0(지어낸 이름 빼고)', !k1.length && !k2.length && !k3.length, JSON.stringify([k1, k2, k3]));
      rec('화면 오류 없음(키핑)', errs(log).length === 0, errs(log).slice(0, 2).join(' / ') || '0건'); await ctx.close(); }
    { const { ctx, page } = await boot(b, { auth: { dept: 'FO' }, data: false }); await tab(page, 'svc'); rec('③ 자료가 없으면 직원에게는 안 보임', !/객실 구조/.test(await sw(page)) && await page.locator('#tabs [data-tab="rplan"]').count() === 0, await sw(page)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { role: 'mg', auth: { dept: 'MG', owner: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, data: false }); await tab(page, 'rplan'); await page.waitForTimeout(400);
      const f = path.join(S, 'plan-real.json'); fs.writeFileSync(f, JSON.stringify({ a: 1 })); await page.setInputFiles('#rpFile', f); await page.waitForTimeout(300); const bad = await txt(page, '.rpsay');
      fs.writeFileSync(f, JSON.stringify(PLAN)); await page.setInputFiles('#rpFile', f); await page.waitForTimeout(700);
      rec('자료 올리기 = SYSTEM OWNER · 틀린 파일은 저장 안 함', /도면 자료 파일이 아닙니다/.test(bad) && await page.locator('.rpty').count() > 0 && await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomPlan')); return !!d.on && !!d.main.plan; }), bad); await ctx.close(); }
    { const { ctx, page } = await boot(b, { auth: { dept: 'FO', head: true }, chat: false }); await page.evaluate(() => { OPS.Chat = null; dispatchEvent(new Event('ops-chat-on')); }); await tab(page, 'svc'); rec('② 커맨드 센터가 없으면 배치도가 첫 보기 그대로', /^배치도\|청소표\*\|운영 요약/.test(await sw(page)), await sw(page)); await ctx.close(); }
    if (JS3) for (const dark of [false, true]) { const { ctx, page, log } = await boot(b, { role: 'hk', auth: { dept: 'HK', head: true }, mobile: true, dark }); await tab(page, 'rplan'); const o1 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const small = await page.evaluate(() => [...document.querySelectorAll('.rphost button, .rphost input[type=text]')].filter(x => x.offsetParent).map(x => [x.textContent.trim() || x.getAttribute('aria-label'), x.getBoundingClientRect().height]).filter(x => x[1] < 43.5));
      await page.click('[data-rpno="705"]'); await ready(page); await page.waitForTimeout(300); const o2 = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, Math.round(innerHeight - document.querySelector('[data-rp="next"]').getBoundingClientRect().bottom), document.documentElement.dataset.theme]);
      await page.screenshot({ path: path.join(S, 'shots', `room-plan-m${dark ? '-dark' : ''}.png`) });
      rec(`⑤ 휴대폰(${dark ? '다크' : '주간'}) 넘침 0 · 단추 44px · [다음 호수]까지 한 화면`, o1 <= 0 && o2[0] <= 0 && o2[1] >= 0 && o2[2] === (dark ? 'dark' : 'light') && !small.length && !errs(log).length, JSON.stringify([o1, o2, small, errs(log).slice(0, 2)])); await ctx.close(); }
  } catch (e) { console.log('[ERROR] ' + (e.stack || e.message).slice(0, 700)); R.push(false); }
  await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
})();
