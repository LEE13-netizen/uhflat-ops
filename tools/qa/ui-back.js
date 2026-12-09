// ERR-068 ②(2026-12-05 대표 지시): 휴대폰 뒤로가기 = 열린 창 닫기 → 왼쪽 메뉴 닫기 → 이전 메뉴 → 첫 화면에서는 "한 번 더 누르면 나갑니다"
//   브라우저 기록을 실제로 뒤로 물려 가며 본다(page.goBack). 시험 브라우저는 크롬 계열 — 아이폰 사파리의 옆으로 밀기는 여기서 볼 수 없다.
const { chromium } = require('playwright'); const C = require('./ui-common.js');
let pass = 0, fail = 0;
const rec = (name, ok, detail) => { console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail !== undefined ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };
const look = page => page.evaluate(() => {
  let v = null; try { v = JSON.parse(sessionStorage.getItem('ops.view') || 'null'); } catch (e) {}
  const d = document.getElementById('dlg'), t = document.getElementById('opsToast'), h = document.querySelector('.backbar h1');
  return { tab: v ? v.t : '', title: h ? h.textContent.trim() : '', dlg: !!(d && d.open), drawer: document.body.classList.contains('drawer'), toast: t && /\bon\b/.test(t.className) ? t.textContent : '', hs: history.state, hash: location.hash, inApp: /local\.html/.test(location.href) };
}).catch(() => ({ tab: '', title: '', dlg: false, drawer: false, toast: '', hs: null, hash: '', inApp: false }));
const back = async (page, wait = 450) => { await page.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => {}); await page.waitForTimeout(wait); };
const tile = page => page.locator('#view [data-room]').filter({ visible: true }).first();
const openRoom = async page => { await tile(page).click(); await page.waitForTimeout(450); };
const sum = s => JSON.stringify({ tab: s.tab, dlg: s.dlg, drawer: s.drawer, i: s.hs && s.hs.i, guard: !!(s.hs && s.hs.guard) });

(async () => {
  const b = await chromium.launch();
  const errs = [];

  // ---------- 1. 휴대폰(프론트): 메뉴를 옮긴 뒤 뒤로가기 ----------
  const { page, log } = await C.open(b, { role: 'fo', mobile: true });
  const s0 = await look(page);
  rec('1-1 처음에는 기록을 쌓지 않음(맨 아래 = "나가기 확인" 칸) · 주소 #fo', !!s0.hs && s0.hs.guard === true && s0.hash === '#fo', sum(s0));
  await C.go(page, 'svc'); const a1 = await look(page);
  await C.go(page, 'desk'); const a2 = await look(page);
  rec('1-2 (준비) 현황판 → 청소·재실 → 재고·분실물로 옮김 — 메뉴를 열고 닫는 것은 따로 쌓이지 않음(옮긴 메뉴마다 한 칸)', a1.tab === 'svc' && a1.hs.i === 2 && a2.tab === 'desk' && a2.hs.i === 3 && !a2.drawer, `${sum(a1)} → ${sum(a2)}`);
  await back(page); const a3 = await look(page);
  rec('1-3 뒤로가기 한 번: 이전 메뉴(청소·재실) — 앱 밖으로 나가지 않음', a3.inApp && a3.tab === 'svc' && a3.title === a1.title, `${a3.title} · ${sum(a3)}`);
  await back(page); const a4 = await look(page);
  rec('1-4 뒤로가기 또 한 번: 그 앞 메뉴(현황판)', a4.inApp && a4.tab === 'board' && !a4.title, sum(a4));
  await back(page); const a5 = await look(page);
  rec('1-5 첫 화면에서 뒤로가기: 나가지 않고 "한 번 더 누르면 나갑니다" 안내', a5.inApp && a5.tab === 'board' && /한 번 더 누르면 나갑니다/.test(a5.toast), `"${a5.toast}" · ${sum(a5)}`);
  await page.waitForTimeout(2400); const a6 = await look(page);
  rec('1-6 2초 안에 다시 누르지 않으면 원래대로(다음 뒤로가기도 다시 안내부터)', a6.inApp && !!a6.hs && !a6.hs.guard && a6.hs.i === 1 && a6.tab === 'board', sum(a6));
  await back(page); const a7 = await look(page);
  rec('1-7 다시 뒤로가기: 또 안내만(나가지 않음)', a7.inApp && /한 번 더 누르면 나갑니다/.test(a7.toast), `"${a7.toast}"`);
  rec('1-8 뒤로가기를 여러 번 해도 부서 주소(#fo)는 그대로', a3.hash === '#fo' && a4.hash === '#fo' && a5.hash === '#fo' && a7.hash === '#fo', [a3.hash, a4.hash, a5.hash, a7.hash].join(' '));
  // 안내가 떠 있는 2초 사이에 메뉴를 누르면 그대로 쓴다
  await C.go(page, 'svc'); const a8 = await look(page);
  await back(page); const a9 = await look(page);
  rec('1-9 안내가 떠 있는 사이 메뉴를 옮기면 그 메뉴로 · 뒤로가기는 다시 이전 메뉴', a8.tab === 'svc' && a9.inApp && a9.tab === 'board', `${sum(a8)} → ${sum(a9)}`);

  // ---------- 2. 창(객실 상세) ----------
  await openRoom(page); const d1 = await look(page);
  rec('2-1 (준비) 현황판에서 객실 칸을 눌러 객실 상세 창을 엶', d1.dlg && d1.tab === 'board', sum(d1));
  await back(page); const d2 = await look(page);
  rec('2-2 창이 열린 채 뒤로가기: 창만 닫힘 · 메뉴는 그대로(현황판)', d2.inApp && !d2.dlg && d2.tab === 'board' && !!d2.hs && !d2.hs.guard && d2.hs.i === d1.hs.i - 1, sum(d2));
  await openRoom(page); const d3 = await look(page);
  await page.locator('#dlgX').click(); await page.waitForTimeout(500); const d4 = await look(page);
  rec('2-3 창을 닫기 단추로 닫으면 그 창의 기록도 물려 둠(다음 뒤로가기가 헛돌지 않음)', d3.dlg && !d4.dlg && d4.hs.i === d2.hs.i && !d4.hs.dlg, `${sum(d3)} → ${sum(d4)}`);
  await openRoom(page); await page.keyboard.press('Escape'); await page.waitForTimeout(500); const d5 = await look(page);
  rec('2-4 Esc로 닫아도 같음', !d5.dlg && d5.hs.i === d2.hs.i, sum(d5));
  for (let k = 0; k < 4; k++) { await openRoom(page); await page.locator('#dlgX').click(); await page.waitForTimeout(350); }
  const d6 = await look(page);
  rec('2-5 창을 여러 번 열고 닫아도 기록이 쌓이지 않음', !d6.dlg && d6.hs.i === d2.hs.i, sum(d6));
  await C.go(page, 'svc'); await C.go(page, 'board'); await openRoom(page); const d7 = await look(page);
  await back(page); const d8 = await look(page); await back(page); const d9 = await look(page);
  rec('2-6 메뉴를 옮긴 뒤 연 창: 뒤로가기 1번 = 창 닫힘, 2번 = 이전 메뉴(청소·재실)', d7.dlg && !d8.dlg && d8.tab === 'board' && d9.tab === 'svc', `${sum(d8)} → ${sum(d9)}`);

  // 크롬은 사람이 누르지 않고 쌓인 기록을 뒤로가기에서 건너뛴다 → 가운데 칸을 건너 맨 아래 칸에 떨어지는 경우를 흉내 낸다(두 칸을 한 번에 물림)
  await C.go(page, 'board'); await openRoom(page); const j0 = await look(page);
  await page.evaluate(n => history.go(-n), j0.hs.i); await page.waitForTimeout(900); const j1 = await look(page);
  rec('2-7 창이 열린 채 맨 아래 칸까지 한 번에 물려도: 나가기 안내가 아니라 창을 닫고 첫 화면으로 돌아옴(앱 안)', j0.dlg && j1.inApp && !j1.dlg && !!j1.hs && !j1.hs.guard && j1.hs.i === 1 && !/한 번 더/.test(j1.toast), `${sum(j0)} → ${sum(j1)} · 안내 "${j1.toast}"`);
  await C.go(page, 'svc'); const j2 = await look(page);
  await page.evaluate(n => history.go(-n), j2.hs.i); await page.waitForTimeout(900); const j3 = await look(page);
  rec('2-8 다른 메뉴에서 맨 아래 칸까지 한 번에 물려도: 첫 화면(현황판)으로 돌아옴 — 화면과 기록이 어긋나지 않음', j2.tab === 'svc' && j3.inApp && j3.tab === 'board' && !!j3.hs && j3.hs.i === 1, `${sum(j2)} → ${sum(j3)}`);
  await C.go(page, 'svc');

  // ---------- 3. 왼쪽 메뉴(서랍) ----------
  await page.locator('#menuBtn').click(); await page.waitForTimeout(450); const m1 = await look(page);
  await back(page); const m2 = await look(page);
  rec('3-1 왼쪽 메뉴가 열린 채 뒤로가기: 메뉴만 닫힘', m1.drawer && m2.inApp && !m2.drawer && m2.tab === m1.tab, `${sum(m1)} → ${sum(m2)}`);
  await page.locator('#menuBtn').click(); await page.waitForTimeout(450);
  { const vp = page.viewportSize(); await page.mouse.click(vp.width - 6, Math.round(vp.height / 2)); }   // 메뉴 바깥(어두운 곳)을 눌러 닫는다
  await page.waitForTimeout(500); const m3 = await look(page);
  rec('3-2 왼쪽 메뉴를 화면에서 닫으면 그 기록도 물려 둠', !m3.drawer && m3.hs.i === m2.hs.i, sum(m3));

  // ---------- 4. 새로고침 뒤에도 이어짐 · 누름 없이 바뀐 것은 쌓지 않음 · 볼 수 없는 메뉴는 건너뜀 ----------
  await C.go(page, 'desk'); const r0 = await look(page);
  await page.reload(); await page.waitForTimeout(900); const r1 = await look(page);
  await back(page); const r2 = await look(page);
  rec('4-1 새로고침한 뒤에도 뒤로가기가 이전 메뉴로', r1.tab === 'desk' && r1.hs.i === r0.hs.i && r2.inApp && r2.tab === 'svc', `${sum(r1)} → ${sum(r2)}`);
  const n0 = await look(page);
  // 시험 도구가 화면에 명령을 넣는 것 자체가 "사람이 누른 직후"로 잡히므로, 화면 안의 6초 뒤 타이머로 바꾼다(누른 지 5초가 지나면 브라우저가 누른 직후로 보지 않는다)
  await page.evaluate(() => { setTimeout(() => { document.querySelector('[data-tab="board"]').click(); }, 6000); });
  await page.waitForTimeout(6700); const n1 = await look(page);
  rec('4-2 사람이 누르지 않고 바뀐 화면은 기록을 새로 쌓지 않음(지금 칸만 고쳐 씀)', n1.tab === 'board' && n1.hs.i === n0.hs.i && n1.hs.t === 'board', `${sum(n0)} → ${sum(n1)}`);
  await C.go(page, 'svc');
  await page.evaluate(() => { const s = Object.assign({}, history.state, { t: 'dash' }); history.replaceState(s, ''); });   // 이 부서가 볼 수 없는 메뉴(통계)가 적힌 칸
  await page.evaluate(() => sessionStorage.setItem('qaMark', '1'));
  await C.go(page, 'desk'); const p0 = await look(page);
  await back(page, 900); const p1 = await look(page);
  rec('4-3 볼 수 없는 메뉴가 적힌 기록은 열지 않고 건너뜀(권한 밖 화면이 뒤로가기로 열리지 않음)', p0.tab === 'desk' && p1.inApp && p1.tab !== 'dash' && p1.tab !== 'desk' && !/통계/.test(p1.title), `${sum(p0)} → ${sum(p1)}`);

  // ---------- 5. 두 번 연달아 누르면 나감 ----------
  for (let k = 0; k < 8; k++) { const s = await look(page); if (!s.inApp || (s.hs && s.hs.guard)) break; await back(page, 250); }
  const x1 = await look(page);
  await back(page, 600); const x2 = await look(page);
  rec('5-1 안내가 뜬 뒤 2초 안에 한 번 더 누르면 앱에서 나감', x1.inApp && !!x1.hs && x1.hs.guard === true && !x2.inApp, `안내 칸 ${!!(x1.hs && x1.hs.guard)} → 앱 안 ${x2.inApp}`);
  errs.push(...log.filter(x => !/^dialog:/.test(x)));
  await page.context().close();

  // ---------- 6. 데스크톱(프론트) · 키핑 ----------
  const dk = await C.open(b, { role: 'fo' });
  await C.go(dk.page, 'svc'); await C.go(dk.page, 'board'); await openRoom(dk.page);
  await back(dk.page); const k1 = await look(dk.page); await back(dk.page); const k2 = await look(dk.page);
  rec('6-1 데스크톱도 같음: 창 닫힘 → 이전 메뉴', k1.inApp && !k1.dlg && k1.tab === 'board' && k2.tab === 'svc', `${sum(k1)} → ${sum(k2)}`);
  errs.push(...dk.log.filter(x => !/^dialog:/.test(x))); await dk.page.context().close();
  const hk = await C.open(b, { role: 'hk', mobile: true });
  await C.go(hk.page, 'board'); await back(hk.page); const h1 = await look(hk.page); await back(hk.page); const h2 = await look(hk.page);
  rec('6-2 키핑(휴대폰): 현황판 → 뒤로가기 = 첫 화면(청소·재실) → 한 번 더 = 안내', h1.inApp && h1.tab === 'svc' && h2.inApp && /한 번 더 누르면 나갑니다/.test(h2.toast), `${sum(h1)} · "${h2.toast}"`);
  errs.push(...hk.log.filter(x => !/^dialog:/.test(x))); await hk.page.context().close();

  rec('화면 오류 없음', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : '없음');
  console.log(`\n== ERR-068 ② 뒤로가기: ${pass}/${pass + fail} 통과 ==`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
