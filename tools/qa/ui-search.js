// 2026-12-07 업무 검색 1차(AI 없음, 대표 결정 12-07) — 화면 시험: 머리 줄 "무엇을 찾나요?" 단추 → 찾기 창 → 결과를 누르면 그 화면으로
//   ① 단추는 머리 줄 오른쪽, 밝기 단추 바로 왼쪽(휴대폰은 머리 줄 오른쪽 끝) · 44px 이상 · 머리 줄 한 줄 · 넘침 없음
//   ② 열면 입력 칸에 커서 · "분실물 어디서 봐?" → 첫 결과 분실물 → 누르면 창이 닫히고 보관함 「분실물」 화면(누름 2번) · Enter = 첫 결과
//   ③ 권한: 안 보이는 메뉴는 결과에도 없다(키핑: 템플릿 · 야간 기록 · 통계 · 정산 없음 / 프론트: 통계 없음 / 관리자: 통계 있음)
//   ④ 화면 안 상태까지: 보관함 종류 · 현황판 거르기 · 보내기 종류 · 야간 기록 종류 · 용어집 창 · 정산 링크(일일 정산)
//   ⑤ 최근에 찾은 것: 연 항목의 id만 이 창(sessionStorage)에, 계정 · 부서별 칸으로 · 최대 5 · 부서를 바꾸면 안 보임 · 잠그면 지움
//      적은 글자는 어디에도 없다(localStorage · sessionStorage) · 찾기 창을 써도 localStorage는 그대로 · 서버 요청 0
//   ⑥ 영문 화면: 제목 · 위치가 영어로, 한글로 물어도 찾음 ⑦ 현장 단순 화면 · 잠금 화면에는 단추가 없다
//   실제 서버 · 실제 계정으로는 확인하지 않는다(로컬 저장소). 웹 로그인 머리 줄(web/header.js)에서의 자리는 이 시험이 보지 않는다
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const SHOT = process.env.SHOT;
const T = '2026-12-02T10:00:00+09:00';
const openFind = async page => { await page.click('#findBtn'); await page.waitForTimeout(250); };
const type = async (page, q) => { await page.fill('#findQ', ''); await page.locator('#findQ').pressSequentially(q, { delay: 8 }); await page.waitForTimeout(120); };
const list = page => page.evaluate(() => ({
  open: document.getElementById('dlg').open, heads: [...document.querySelectorAll('#findList .findh')].map(x => x.textContent),
  rows: [...document.querySelectorAll('#findList [data-find]')].map(b => ({ id: b.dataset.find, t: b.querySelector('b').textContent, w: b.querySelector('small').textContent, h: Math.round(b.getBoundingClientRect().height) })),
  none: (document.querySelector('#findList .findnone') || {}).textContent || '' }));
const ask = async (page, q) => { await type(page, q); return (await list(page)).rows.map(r => r.id); };
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.waitForTimeout(150); };
const pick = async (page, q, id) => { await openFind(page); await type(page, q); await page.click(`#findList [data-find="${id}"]`); await page.waitForTimeout(450); };
const tabNow = page => page.evaluate(() => ({ dlg: document.getElementById('dlg').open, sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab || '', h1: (document.querySelector('.backbar h1') || {}).textContent || '', txt: document.getElementById('view').innerText.slice(0, 4000) }));
const store = page => page.evaluate(() => { const dump = s => { const o = {}; for (let i = 0; i < s.length; i++) o[s.key(i)] = s.getItem(s.key(i)); return o; }; return { l: dump(localStorage), s: dump(sessionStorage) }; });
const findKeys = s => Object.keys(s).filter(k => k.indexOf('ops.find:') === 0);
// 결과가 모두 "지금 보이는 곳"인가: 메뉴에 그려진 탭 · 옆 메뉴에 그려진 정산 링크 · 안내 창
const allowed = page => page.evaluate(() => {
  const tabs = [...document.querySelectorAll('#tabs [data-tab], .wgo[data-tab]')].map(b => b.dataset.tab), ext = [...document.querySelectorAll('#extLinks a')].map(a => a.id);
  return [...document.querySelectorAll('#findList [data-find]')].filter(b => { const to = OPS.Search.byId(b.dataset.find).to; return !(to.guide || (to.ext && ext.includes(to.ext)) || (to.tab && tabs.includes(to.tab))); }).map(b => b.dataset.find);
});
const QS = ['템플릿', '예약 오류', '야간 기록', '통계', '월정산', '정산', '일일 정산', '청소 정산', '월 정산', 'db 명단', 'settlement', '재실 안내', '예약표', '룸체인지', '컴플레인', '마감', '기록', 'rooms', '설정', '분석', '매출', 'template', 'stats'];
const sweep = async page => { const bad = [], seen = new Set(); for (const q of QS) { (await ask(page, q)).forEach(id => seen.add(id)); (await allowed(page)).forEach(id => bad.push(q + '→' + id)); } return { bad, seen }; };

(async () => {
  const b = await chromium.launch();
  { // ================= 프론트 · 데스크톱 =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: T });
    const net = []; page.on('request', r => net.push(r.url()));
    await ctx.route('**/settle/', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>settle</title><p id="stStub">settle</p>' }));
    const h = await page.evaluate(() => { const f = document.getElementById('findBtn'), t = document.getElementById('themeBtn'), r = f.getBoundingClientRect(), cs = getComputedStyle(f);
      return { vis: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden', w: Math.round(r.width), h: Math.round(r.height), inHead: !!f.closest('header .top'), beforeTheme: f.nextElementSibling === t, label: f.getAttribute('aria-label'), txt: f.textContent.trim(), right: r.left > innerWidth / 3 || f.closest('.me') !== null }; });
    rec('① 머리 줄에 단추: 보임 · 44px 이상 · 밝기 단추 바로 왼쪽 · 이름 "무엇을 찾나요?"', h.vis && h.h >= 44 && h.w >= 44 && h.inHead && h.beforeTheme && h.label === '무엇을 찾나요?' && h.txt === '무엇을 찾나요?', JSON.stringify(h));
    const before = await store(page); net.length = 0;
    await openFind(page);
    const o = await page.evaluate(() => ({ open: document.getElementById('dlg').open, focus: document.activeElement && document.activeElement.id, title: (document.querySelector('#dlgBody h3') || {}).textContent, ph: document.getElementById('findQ').placeholder, type: document.getElementById('findQ').type }));
    const l0 = await list(page);
    rec('② 누르면 찾기 창: 제목 "무엇을 찾나요?" · 입력 칸에 커서 · 보기 글자', o.open && o.focus === 'findQ' && o.title === '무엇을 찾나요?' && /분실물/.test(o.ph), JSON.stringify(o));
    rec('② 빈 칸: "자주 찾는 것"만(최대 6) · 처음에는 "최근에 찾은 것" 없음', l0.heads.join('|') === '자주 찾는 것' && l0.rows.length > 0 && l0.rows.length <= 6 && l0.rows[0].id === 'lost', `${l0.heads.join('|')} · ${l0.rows.map(r => r.id).join(',')}`);
    await type(page, '분실물 어디서 봐?');
    const l1 = await list(page);
    rec('② "분실물 어디서 봐?" → 첫 결과 = 분실물 · 위치 "메뉴 › 보관함 › 분실물" · 최대 6개', l1.rows.length > 0 && l1.rows.length <= 6 && l1.rows[0].id === 'lost' && l1.rows[0].t === '분실물' && l1.rows[0].w === '메뉴 › 보관함 › 분실물', JSON.stringify(l1.rows.slice(0, 2)));
    if (SHOT) await page.screenshot({ path: SHOT + '/search-d1366.png' });
    await page.click('#findList [data-find="lost"]'); await page.waitForTimeout(450);
    const g1 = await tabNow(page);
    rec('② 결과를 누르면 창이 닫히고 보관함 「분실물」 화면', !g1.dlg && g1.sel === 'rooms' && g1.h1 === '보관함' && /분실물/.test(g1.txt), `창 ${g1.dlg} · 메뉴 ${g1.sel} · ${g1.h1}`);
    const after = await store(page), typed = /어디서|분실물 어디|봐\?/;
    const fk = findKeys(after.s);
    // 찾기와 상관없이 화면이 스스로 고쳐 쓰는 칸 둘은 값 비교에서 뺀다: 야간 검수 출입 표(다시 그릴 때마다 만료 시각 exp만 새로 적음) · 하루 마감 스냅샷(시계에 맞춰 스스로 저장)
    const BG = k => k === 'opsNA:v1' || k === 'opsFrame:v1:daySnap', noExp = v => { try { const o = JSON.parse(v); delete o.exp; return JSON.stringify(o); } catch (e) { return v; } };
    const lsDiff = Object.keys(after.l).filter(k => after.l[k] !== before.l[k] && !BG(k)).concat(Object.keys(before.l).filter(k => !(k in after.l)));
    const naSame = noExp(after.l['opsNA:v1'] || '') === noExp(before.l['opsNA:v1'] || '');
    rec('⑤ 찾기 창을 써도 localStorage는 그대로(새 칸 없음 · 값 그대로 — 화면이 스스로 고쳐 쓰는 야간 검수 출입 표 만료 시각 · 하루 스냅샷은 제외) · 적은 글자는 어디에도 없음', lsDiff.length === 0 && naSame && Object.keys(after.l).length === Object.keys(before.l).length + (('opsFrame:v1:daySnap' in after.l) && !('opsFrame:v1:daySnap' in before.l) ? 1 : 0) && !typed.test(JSON.stringify(after.l)) && !typed.test(JSON.stringify(after.s)) && !Object.keys(after.l).some(k => /find|search/i.test(k)), lsDiff.length ? '바뀐 칸: ' + lsDiff.slice(0, 4).join(',') : `칸 ${Object.keys(after.l).length}개 그대로`);
    rec('⑤ 남는 것은 연 항목의 id뿐: sessionStorage 한 칸(ops.find:계정:부서) = ["lost"]', fk.length === 1 && /^ops\.find:local:.*:FO$/.test(fk[0]) && after.s[fk[0]] === '["lost"]', `${fk.join(',')} = ${after.s[fk[0]]}`);
    // 글꼴 조각은 세지 않는다: 결과 줄에 처음 나오는 한글 글자를 그릴 때 브라우저가 구글 글꼴 조각(.woff2)을 받는다(인터넷이 되는 자동 점검에서만 생김).
    // 주소에는 글자 범위 번호만 있고 적은 글자는 없다 — 아래에서 "어느 요청 주소에도 적은 글자 없음"을 따로 확인한다. 서버(Supabase) · 그 밖의 바깥 주소는 그대로 0이어야 한다.
    const FONT = u => /^https:\/\/fonts\.(gstatic|googleapis)\.com\//.test(u);
    const out = net.filter(u => !FONT(u)), dec = u => { try { return decodeURIComponent(u); } catch (e) { return u; } };
    rec('⑤ 찾는 동안 서버 · 바깥 요청 0(글꼴 조각 제외) · 어느 요청 주소에도 적은 글자 없음', out.length === 0 && !net.some(u => typed.test(dec(u))), out.slice(0, 3).join(' | ') || `0건(글꼴 조각 ${net.length}건 제외)`);
    // 다시 열면 최근에 찾은 것
    await openFind(page);
    const l2 = await list(page);
    rec('⑤ 다시 열면 "최근에 찾은 것"이 "자주 찾는 것" 위에 · 같은 항목은 한 번만', l2.heads.join('|') === '최근에 찾은 것|자주 찾는 것' && l2.rows[0].id === 'lost' && l2.rows.filter(r => r.id === 'lost').length === 1, `${l2.heads.join('|')} · ${l2.rows.map(r => r.id).join(',')}`);
    // Enter = 첫 결과
    await type(page, '인수인계'); await page.keyboard.press('Enter'); await page.waitForTimeout(450);
    const g2 = await tabNow(page);
    rec('② Enter = 첫 결과 열기("인수인계" → 교대·인수인계)', !g2.dlg && g2.sel === 'shift', `창 ${g2.dlg} · 메뉴 ${g2.sel}`);
    await page.goBack().catch(() => {}); await page.waitForTimeout(500);
    const bk = await tabNow(page);
    rec('② 찾아서 옮긴 뒤 뒤로가기 = 바로 전 화면(보관함 「분실물」) · 창이 다시 열리지 않음', !bk.dlg && bk.sel === 'rooms' && /local\.html/.test(page.url()), `창 ${bk.dlg} · 메뉴 ${bk.sel}`);
    await page.evaluate(() => document.querySelector('#tabs [data-tab="shift"]').click()); await page.waitForTimeout(350);
    // 못 찾음
    await openFind(page); await type(page, 'zzqx 없는말');
    const l3 = await list(page);
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    const still = await tabNow(page);
    rec('② 맞는 것이 없으면 한 줄 안내("메뉴에서 찾아 주세요")만 · Enter를 눌러도 아무 데도 안 감', l3.rows.length === 0 && /찾지 못했습니다/.test(l3.none) && /메뉴에서 찾아 주세요/.test(l3.none) && still.dlg && still.sel === 'shift', l3.none);
    // 권한(프론트)
    const tplFo = await ask(page, '템플릿'), reFo = await ask(page, '예약 오류'), stFo = await ask(page, '통계'), naFo = await ask(page, '월정산');
    const swFo = await sweep(page);
    rec('③ 프론트: 템플릿 · 예약 오류(일일 정산) · 특이사항은 나오고, 관리자 전용(통계 · 정산 마감)은 안 나옴', tplFo[0] === 'tpl' && reFo[0] === 'nlog-re' && !stFo.includes('dash') && !naFo.includes('naudit-mg') && !swFo.seen.has('dash') && !swFo.seen.has('naudit-mg'), `템플릿 ${tplFo.join(',')} · 예약 오류 ${reFo.join(',')} · 통계 ${stFo.join(',') || '없음'} · 월정산 ${naFo.join(',') || '없음'}`);
    rec('③ 프론트: 여러 물음의 모든 결과가 지금 메뉴에 보이는 곳', swFo.bad.length === 0, swFo.bad.slice(0, 4).join(' | ') || `${swFo.seen.size}개 항목 모두 보이는 곳`);
    await closeDlg(page);
    // 화면 안 상태
    await pick(page, '판매 중지', 'arch-ooo');
    const a1 = await page.evaluate(() => ({ sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab, ak: (document.querySelector('[data-ak][aria-pressed="true"]') || { dataset: {} }).dataset.ak }));
    await pick(page, '오늘 퇴실', 'out');
    const a2 = await page.evaluate(() => ({ sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab, line: (document.querySelector('.bfline') || {}).textContent || '' }));
    await pick(page, '수리 요청', 'send-repair');
    const a3 = await page.evaluate(() => ({ sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab, send: (document.querySelector('[data-send][aria-pressed="true"]') || { dataset: {} }).dataset.send }));
    await pick(page, '컴플레인', 'nlog-cp');
    const a4 = await page.evaluate(() => ({ sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab, kind: (document.querySelector('[data-nl^="kind-"][aria-pressed="true"]') || { dataset: {} }).dataset.nl }));
    rec('④ 화면 안 상태까지: 보관함 › 판매 중지 · 현황판 「오늘 퇴실」만 · 처리 대기 보내기 = 수리 · 야간 기록 = 시설·컴플레인', a1.sel === 'rooms' && a1.ak === 'ooo' && a2.sel === 'board' && /오늘 퇴실/.test(a2.line) && a3.sel === 'work' && a3.send === 'repair' && a4.sel === 'nlog' && a4.kind === 'kind-cp', JSON.stringify([a1, a2, a3, a4]));
    await pick(page, '용어집', 'terms');
    const g3 = await page.evaluate(() => ({ dlg: document.getElementById('dlg').open, terms: !!document.querySelector('#dlgBody dl.terms'), find: !!document.getElementById('findQ') }));
    rec('④ 용어집: 같은 창이 용어집으로 바뀜', g3.dlg && g3.terms && !g3.find, JSON.stringify(g3));
    await closeDlg(page);
    // 최근 5개 · 가장 최근이 위
    await openFind(page);
    const l4 = await list(page), recN = l4.heads[0] === '최근에 찾은 것' ? l4.rows.findIndex(r => r.id === (l4.rows.slice(5)[0] || {}).id) : -1;
    const s4 = await store(page), k4 = findKeys(s4.s)[0], ids4 = JSON.parse(s4.s[k4] || '[]');
    rec('⑤ 최근에 찾은 것: 최대 5 · 가장 최근이 위(7개를 열었어도 5개만 남음)', ids4.length === 5 && ids4.join() === 'terms,nlog-cp,send-repair,out,arch-ooo' && l4.rows.slice(0, 5).map(r => r.id).join() === ids4.join(), `${ids4.join(',')} · 화면 ${l4.rows.slice(0, 5).map(r => r.id).join(',')}`);
    rec('⑤ 지금까지 적은 글자(판매 중지 · 수리 요청 · 컴플레인 …)는 저장소 어디에도 없음(항목 id만)', !/판매 중지|수리 요청|컴플레인|오늘 퇴실|용어집|인수인계|zzqx/.test(JSON.stringify(s4.s)) && !/zzqx|없는말/.test(JSON.stringify(s4.l)), Object.keys(s4.s).join(','));
    await closeDlg(page);
    // 부서를 바꾸면 다른 사람 목록이 안 보인다
    await page.evaluate(() => document.querySelector('#roles [data-role="HK"]').click()); await page.waitForTimeout(500);
    await openFind(page);
    const l5 = await list(page);
    rec('⑤ 같은 기기에서 부서를 바꾸면(키핑) 프론트의 "최근에 찾은 것"이 안 보임', l5.heads.join('|') === '자주 찾는 것' && l5.rows[0].id === 'svc', `${l5.heads.join('|')} · ${l5.rows.map(r => r.id).join(',')}`);
    // 권한이 없어진 항목은 최근 목록에서도 빠진다(키핑 칸에 프론트 전용 id가 들어 있어도)
    await closeDlg(page);
    await page.evaluate(() => { const k = Object.keys(sessionStorage).find(x => /^ops\.find:.*:FO$/.test(x)).replace(/:FO$/, ':HK'); sessionStorage.setItem(k, JSON.stringify(['tpl', 'lost', 'dash', 'settle-daily', 'nlog-re', 'no-such-id'])); });
    await openFind(page);
    const l6 = await list(page), recRows = l6.heads[0] === '최근에 찾은 것' ? l6.rows.slice(0, l6.rows.findIndex(r => r.id === 'svc') < 0 ? 1 : l6.rows.findIndex(r => r.id === 'svc')) : [];
    rec('⑤ 지금 부서가 볼 수 없는 항목(템플릿 · 통계 · 일일 정산 · 야간 기록)은 최근 목록에서도 빠짐', l6.heads[0] === '최근에 찾은 것' && recRows.map(r => r.id).join() === 'lost' && !l6.rows.some(r => ['tpl', 'dash', 'settle-daily', 'nlog-re'].includes(r.id)), l6.rows.map(r => r.id).join(','));
    await closeDlg(page);
    // 프론트로 돌아오면 그대로 · 일일 정산 링크로 이동
    await page.evaluate(() => document.querySelector('#roles [data-role="FO"]').click()); await page.waitForTimeout(500);
    await openFind(page);
    const l7 = await list(page);
    const naIds = await ask(page, '일일 정산');
    const href = await page.evaluate(() => (document.querySelector('#extLinks a#settleLink') || {}).href || '');
    rec('⑤ 프론트로 돌아오면 프론트 목록 그대로 · ④ "일일 정산" → 옆 메뉴에 그려진 정산 링크가 첫 결과', l7.rows[0].id === 'terms' && naIds[0] === 'settle-daily' && /\/settle\/$/.test(href), `${l7.rows.slice(0, 3).map(r => r.id).join(',')} · ${naIds.join(',')} · ${href}`);
    // 잠그면 지운다(로그인 없는 시험판의 잠금 = 부서 고르기 화면)
    await closeDlg(page);
    await page.evaluate(() => document.getElementById('lockBtn').click()); await page.waitForTimeout(400);
    const lk = await page.evaluate(() => { const f = document.getElementById('findBtn'), r = f.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { locked: document.body.classList.contains('locked'), inert: document.querySelector('header').inert, covered: !(top === f || f.contains(top)), keys: Object.keys(sessionStorage).filter(k => k.indexOf('ops.find:') === 0), inLock: !!document.querySelector('#lock #findBtn, #lock [data-find]') }; });
    rec('⑦ 잠금 화면: 단추를 누를 수 없음(머리 줄 잠김 · 잠금 화면에 가려짐) · ⑤ "최근에 찾은 것" 칸을 모두 지움', lk.locked && lk.inert && lk.covered && !lk.inLock && lk.keys.length === 0, JSON.stringify(lk));
    // 다시 들어와 일일 정산으로 이동
    await page.locator('#lock button:visible', { hasText: '프론트' }).first().click(); await page.waitForTimeout(500);
    await openFind(page); await type(page, '일일 정산');
    await Promise.all([page.waitForURL(/\/settle\/$/, { timeout: 5000 }).catch(() => {}), page.click('#findList [data-find="settle-daily"]')]);
    rec('④ 일일 정산 결과를 누르면 그 링크의 주소(settle/)로 이동', /\/settle\/$/.test(page.url()), page.url());
    rec('화면 오류 없음(프론트 · 데스크톱)', !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 키핑 · 시설: 안 보이는 메뉴는 결과에도 없다 =================
    for (const [role, name] of [['hk', '키핑'], ['fm', '시설']]) {
      const { ctx, page, log } = await open(b, { role, time: T });
      await openFind(page);
      const tpl = await ask(page, '템플릿'), re = await ask(page, '예약 오류'), nl = await ask(page, '야간 기록'), st = await ask(page, '통계'), na = await ask(page, '일일 정산'), rv = await ask(page, '예약표'), rc = await ask(page, '룸체인지');
      const sw = await sweep(page), front = ['tpl', 'nlog-re', 'nlog-cp', 'nlog-close', 'dash', 'naudit', 'naudit-mg', 'settle-db', 'settle-clean', 'settle-daily', 'settle-month', 'staynote', 'resv', 'roomchange'];
      const leak = front.filter(id => sw.seen.has(id) || [tpl, re, nl, st, na, rv, rc].some(a => a.includes(id)));
      rec(`③ ${name}: 프론트 전용(템플릿 · 야간 기록 · 예약표 · 룸체인지 · 재실 안내 · 정산 4개) · 관리자 전용(통계 · 월정산)은 어떤 물음에도 안 나옴`, leak.length === 0 && tpl.length === 0, leak.join(',') || `템플릿 ${tpl.length} · 예약 오류 ${re.join(',') || '없음'} · 통계 ${st.join(',') || '없음'} · 야간 검수 ${na.join(',') || '없음'}`);
      rec(`③ ${name}: 여러 물음의 모든 결과가 지금 메뉴에 보이는 곳 · 분실물 · 불출은 찾음`, sw.bad.length === 0 && (await ask(page, '분실물'))[0] === 'lost' && (await ask(page, '수건'))[0] === 'deliv', sw.bad.slice(0, 4).join(' | ') || `${sw.seen.size}개 항목`);
      if (role === 'hk') {   // 키핑은 불출을 보낼 수 없다(받는 쪽) → 처리 대기로만 가고 보내기 종류는 건드리지 않는다
        await page.click('#findList [data-find="deliv"]'); await page.waitForTimeout(450);
        const d = await page.evaluate(() => ({ sel: (document.querySelector('#tabs [aria-selected="true"]') || { dataset: {} }).dataset.tab, sendDeliv: !!document.querySelector('[data-send="deliv"]'), dlg: document.getElementById('dlg').open }));
        rec('④ 키핑 "수건" → 처리 대기(불출 보내기 종류는 키핑에게 없으므로 그대로)', d.sel === 'work' && !d.sendDeliv && !d.dlg, JSON.stringify(d));
      }
      rec(`화면 오류 없음(${name})`, !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 2).join(' | ') || '없음');
      await ctx.close();
    }
  }
  { // ================= 관리자: 통계 · 월정산이 나온다 =================
    const { ctx, page, log } = await open(b, { role: 'mg', time: T });
    await openFind(page);
    const l0 = await list(page);
    const st = await ask(page, '통계'), na = await ask(page, '월정산'), mr = await ask(page, '월 매출'), iss = await ask(page, '특이사항'), sw = await sweep(page);
    rec('③ 관리자: "통계" → 통계 · "월정산" · "월 매출" → 월 정산 · "특이사항" → 보관함 특이사항 · 자주 찾는 것도 관리자용', st[0] === 'dash' && na[0] === 'settle-month' && mr[0] === 'settle-month' && iss.includes('naudit') && l0.rows[0].id === 'dash' && sw.bad.length === 0, `${st.join(',')} · ${na.join(',')} · ${mr.join(',')} · ${iss.join(',')} · ${l0.rows.map(r => r.id).join(',')}`);
    await type(page, '통계'); await page.click('#findList [data-find="dash"]'); await page.waitForTimeout(450);
    const g = await tabNow(page);
    rec('③ 관리자: 누르면 통계 화면', !g.dlg && g.sel === 'dash', `메뉴 ${g.sel}`);
    rec('화면 오류 없음(관리자)', !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 영문 화면 =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: T });
    await page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await page.reload(); await page.waitForTimeout(900);
    const pk = page.locator('#lock button:visible').first(); if (await pk.count()) { await pk.click(); await page.waitForTimeout(400); }
    const hb = await page.evaluate(() => { const f = document.getElementById('findBtn'); return { label: f.getAttribute('aria-label'), txt: f.textContent.trim(), lang: document.documentElement.lang }; });
    await openFind(page);
    const o = await page.evaluate(() => ({ title: document.querySelector('#dlgBody h3').textContent, ph: document.getElementById('findQ').placeholder, x: document.getElementById('dlgX').getAttribute('aria-label') }));
    const l0 = await list(page);
    await type(page, 'lost');
    const l1 = await list(page);
    await type(page, '분실물');
    const l2 = await list(page);
    const ko = []; for (const q of ['lost', 'towel', 'handover', 'settings', 'archive', 'repair', 'night', 'zzqx']) { await type(page, q); const t = await page.evaluate(() => document.getElementById('dlgBody').innerText + ' ' + document.getElementById('findQ').placeholder); const m = t.match(/[가-힣]+/g); if (m) ko.push(q + ':' + m.slice(0, 2).join('/')); }
    await type(page, '');
    const t0 = await page.evaluate(() => (document.getElementById('dlgBody').innerText.match(/[가-힣]+/g) || []).slice(0, 3).join('/'));
    rec('⑥ 영문 화면: 단추 · 제목 · 보기 글자 · "Often used"가 영어', hb.lang === 'en' && hb.label === 'What are you looking for?' && hb.txt === 'Find' && o.title === 'What are you looking for?' && !/[가-힣]/.test(o.ph) && o.x === 'Close' && l0.heads.join('|') === 'Often used' && l0.rows[0].t === 'Lost & found', `${hb.txt} · ${o.title} · ${o.ph} · ${l0.heads.join('|')}`);
    rec('⑥ 영문 화면: "lost" → Lost & found · "Menu › Archive › Lost items" · 한글로 물어도("분실물") 같은 결과', l1.rows[0].id === 'lost' && l1.rows[0].t === 'Lost & found' && l1.rows[0].w === 'Menu › Archive › Lost items' && l2.rows[0].id === 'lost' && l2.rows[0].t === 'Lost & found', JSON.stringify(l1.rows[0]));
    rec('⑥ 영문 화면: 찾기 창에 한글이 남지 않음(결과 · 위치 · 못 찾음 안내 · 빈 칸 목록)', ko.length === 0 && !t0, ko.concat(t0 || []).join(' | ') || '없음');
    if (SHOT) { await type(page, 'towel'); await page.screenshot({ path: SHOT + '/search-en.png' }); }
    await type(page, 'lost'); await page.keyboard.press('Enter'); await page.waitForTimeout(450);
    const g = await tabNow(page);
    rec('⑥ 영문 화면: Enter → 보관함 「분실물」 화면', !g.dlg && g.sel === 'rooms', `메뉴 ${g.sel}`);
    rec('화면 오류 없음(영문)', !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 휴대폰(390px) =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: T });
    const m0 = await page.evaluate(() => { const f = document.getElementById('findBtn'), r = f.getBoundingClientRect(), top = document.querySelector('header .top'), tr = top.getBoundingClientRect(), wm = document.querySelector('.mark .wm'), c = document.getElementById('clock').getBoundingClientRect(), w = wm.getBoundingClientRect();
      const kids = [...top.children].filter(e => e.getBoundingClientRect().width > 0);
      return { vw: innerWidth, w: Math.round(r.width), h: Math.round(r.height), inTop: f.parentNode === top, last: kids[kids.length - 1] === f, right: Math.round(innerWidth - r.right), topH: Math.round(tr.height), over: document.documentElement.scrollWidth > innerWidth + 1, inView: r.left >= 0 && r.right <= innerWidth + 1,
        wm: getComputedStyle(wm).display !== 'none' && getComputedStyle(wm).visibility !== 'hidden', wmClear: !c.width || w.right <= c.left + 1, drawer: document.body.classList.contains('drawer'),   // 시계가 숨은 폭(OWNER 419px 이하, 2026-12-23 E7)은 겹칠 것이 없음
        squeezed: kids.filter(e => e.tagName === 'BUTTON' && (e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 44)).map(e => e.id) }; });
    rec('① 휴대폰(390px): 단추가 머리 줄 오른쪽 끝에 보임 · 44×44 이상 · 머리 줄 한 줄(90px 이하) · 옆으로 넘치지 않음', m0.vw === 390 && m0.inTop && m0.last && m0.w >= 44 && m0.h >= 44 && m0.topH <= 90 && !m0.over && m0.inView && m0.right <= 24 && !m0.drawer, JSON.stringify(m0));
    rec('① 휴대폰: 다른 머리 단추가 44px 아래로 찌그러지지 않음 · 워드마크가 보이고 시계와 겹치지 않음', m0.squeezed.length === 0 && m0.wm && m0.wmClear, JSON.stringify({ squeezed: m0.squeezed, wm: m0.wm, wmClear: m0.wmClear }));
    if (SHOT) await page.screenshot({ path: SHOT + '/search-m390-head.png', clip: { x: 0, y: 0, width: 390, height: 120 } });
    // 누름 수 세기: 진짜 누름(click)만
    await page.evaluate(() => { window.__taps = 0; document.addEventListener('click', e => { if (e.isTrusted) window.__taps++; }, true); });
    await page.tap('#findBtn'); await page.waitForTimeout(300);
    const m1 = await page.evaluate(() => { const q = document.getElementById('findQ'), d = document.getElementById('dlg').getBoundingClientRect(); return { open: document.getElementById('dlg').open, focus: document.activeElement === q, fs: parseFloat(getComputedStyle(q).fontSize), qh: Math.round(q.getBoundingClientRect().height), over: document.documentElement.scrollWidth > innerWidth + 1, dl: Math.round(d.left), dr: Math.round(innerWidth - d.right) }; });
    await page.locator('#findQ').pressSequentially('분실물 어디서 봐?', { delay: 8 }); await page.waitForTimeout(150);
    const l1 = await list(page);
    const m2 = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, inside: [...document.querySelectorAll('#findList [data-find]')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }), wide: document.getElementById('dlgBody').scrollWidth > document.getElementById('dlgBody').clientWidth + 1 }));
    if (SHOT) await page.screenshot({ path: SHOT + '/search-m390.png' });
    rec('② 휴대폰: 창이 열리고 입력 칸에 커서 · 글자 16px 이상(누를 때 화면이 확대되지 않음) · 입력 칸 44px 이상 · 창이 화면 안', m1.open && m1.focus && m1.fs >= 16 && m1.qh >= 44 && !m1.over && m1.dl >= 0 && m1.dr >= 0, JSON.stringify(m1));
    rec('② 휴대폰: 결과 줄 44px 이상 · 옆으로 넘치지 않음 · 첫 결과 분실물', l1.rows.length > 0 && l1.rows.every(r => r.h >= 44) && l1.rows[0].id === 'lost' && !m2.over && m2.inside && !m2.wide, `${l1.rows.map(r => r.id + ':' + r.h).join(',')} · ${JSON.stringify(m2)}`);
    await page.tap('#findList [data-find="lost"]'); await page.waitForTimeout(450);
    const g = await tabNow(page), taps = await page.evaluate(() => window.__taps), over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    rec('② 휴대폰: 누름 2번(단추 1 + 결과 1, 글자 입력 제외)으로 보관함 「분실물」 화면 · 넘침 없음', taps === 2 && !g.dlg && g.h1 === '보관함' && /분실물/.test(g.txt) && !over, `누름 ${taps}번 · ${g.h1}`);
    // 어두운 화면: 글자와 바탕이 구분됨(색을 변수로만 썼는지)
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.tap('#findBtn'); await page.waitForTimeout(300);
    await page.locator('#findQ').pressSequentially('수건', { delay: 8 }); await page.waitForTimeout(150);
    const dk = await page.evaluate(() => { const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; }; const b2 = document.querySelector('#findList [data-find]'), q = document.getElementById('findQ');
      return { rowBg: lum(getComputedStyle(b2).backgroundColor), rowInk: lum(getComputedStyle(b2.querySelector('b')).color), qBg: lum(getComputedStyle(q).backgroundColor), qInk: lum(getComputedStyle(q).color) }; });
    if (SHOT) await page.screenshot({ path: SHOT + '/search-m390-dark.png' });
    rec('어두운 화면: 결과 줄 · 입력 칸이 어두운 바탕 + 밝은 글자', dk.rowBg < 0.3 && dk.rowInk > 0.6 && dk.qBg < 0.3 && dk.qInk > 0.6, JSON.stringify(dk));
    await closeDlg(page);
    // 현장 단순 화면(키핑 일반 직원): 머리 줄이 없으므로 단추도 없다
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); localStorage.setItem('opsFrameUi:hkMe', '박하나'); }); await page.reload(); await page.waitForTimeout(900);
    const pk = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await page.waitForTimeout(500); }
    const fs = await page.evaluate(() => { const f = document.getElementById('findBtn'), r = f.getBoundingClientRect(); return { fsimple: document.body.classList.contains('fsimple'), fsView: !!document.getElementById('fsView'), vis: r.width > 0 && r.height > 0, inFs: !!document.querySelector('#fsView #findBtn, #fsView [data-find]') }; });
    rec('⑦ 현장 단순 화면(키핑 일반 직원): 머리 줄과 함께 단추도 안 보임 · 단순 화면 안에 넣지 않음', fs.fsimple && fs.fsView && !fs.vis && !fs.inFs, JSON.stringify(fs));
    rec('화면 오류 없음(휴대폰)', !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const ok = R.every(Boolean);
  console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`);
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
