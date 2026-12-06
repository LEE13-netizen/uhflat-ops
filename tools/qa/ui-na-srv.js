// 2026-12-06 야간 검수 2차(DB 규칙 0030) 화면 시험 — 시험판(로그인 없는 로컬 주소 = 기기 저장)에서 서버 규칙 흉내(guard-shim __naGuard)를 켜고 확인
//   ① 저장 연결(na/na-store.js)이 붙음 · 시험판 = 기기 저장 · 직원용도 팀 라운지가 저장 창구를 씀(claude.ai 댓글 아님)
//   ② 직원용: 라운지 글 올리기 → 목록에 보임 · 관리자 모음 저장 없음(규칙 흉내 위반 0)
//   ③ 관리자용: 팀 설정 열림 · 팀 PIN 저장은 거절(OPS 로그인으로 대신) · 메뉴 전부 열어도 규칙 위반 0
//   ④ 운영 주소에서 로그인 없이 열면 막는 것은 tools/qa/na-store-test.js(가짜 서버)에서 확인
const path = require('path');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const fs = require('fs');
const SHIM = [process.env.S && path.join(process.env.S, 'site', 'guard-shim.js'), path.join(__dirname, 'guard-shim.js'), path.join(__dirname, 'site', 'guard-shim.js')].find(p => p && fs.existsSync(p));   // run-all은 시험을 작업 폴더로, 검사기는 site/로 복사한다
const ticket = (page, ed, name) => page.evaluate(([e, n]) => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: e, name: n, exp: Date.now() + 6 * 3600e3 })), [ed, name]);
const tab = (page, t) => page.evaluate(x => { const b = document.querySelector('.sidebar-item[data-tab="' + x + '"]'); if (b) b.click(); return !!b; }, t);
const viol = page => page.evaluate(() => (window.__guardViol || []).slice());
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript({ path: SHIM });
  // ① ② 직원용
  await ticket(page, 'staff', '이프론트');
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  const st = await page.evaluate(() => ({ mode: window.NAStore && window.NAStore.state.mode, lounge: !!(typeof dbCap !== 'undefined' && dbCap && dbCap.__srvLounge), block: !!document.getElementById('opsNaBlock'), ed: document.body.className.match(/edition-(\w+)/)?.[1] }));
  rec('저장 연결 붙음 · 시험판 = 기기 저장 · 직원용 라운지 = 저장 창구', st.mode === 'local' && st.lounge && !st.block && st.ed === 'staff', JSON.stringify(st));
  await tab(page, 'talk'); await page.waitForTimeout(400);
  await page.fill('#loungeText', '야간 인수 확인 부탁드립니다 (시험)');
  await page.click('#loungeSend'); await page.waitForTimeout(800);
  const posted = await page.evaluate(() => ({ feed: (document.getElementById('loungeFeed') || {}).innerText || '', msg: (document.getElementById('loungeMsg') || {}).textContent || '' }));
  rec('직원용: 라운지 글 올림 → 목록(loungeFeed)에 보임 · claude.ai 댓글 안내 없음', /야간 인수 확인 부탁드립니다/.test(posted.feed) && !/claude\.ai 댓글/.test(posted.feed), posted.msg.slice(0, 40) + ' | ' + posted.feed.slice(0, 60).replace(/\n/g, ' '));
  let v = await viol(page);
  rec('직원용: 서버 규칙 흉내 위반 0(관리자 모음 저장 없음)', v.length === 0, v.join(' | ') || '0');
  // ③ 관리자용
  await ticket(page, 'full', '김소유');
  await page.goto(BASE + 'na/'); await page.waitForTimeout(3000);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.sidebar-item[data-tab]')].map(x => x.dataset.tab));
  for (const t of tabs) { await tab(page, t); await page.waitForTimeout(200); }
  v = await viol(page);
  rec('관리자용: 메뉴 ' + tabs.length + '개 열어도 규칙 위반 0', tabs.length >= 19 && v.length === 0, v.join(' | ') || '0');
  await tab(page, 'teamcfg'); await page.waitForTimeout(400);
  const pinErr = await page.evaluate(async () => { try { await dbCap.collection('teamConfig').doc('pin').set({ salt: 's', hash: 'h' }); return 'saved'; } catch (e) { return e.message; } });
  rec('관리자용: 팀 PIN 저장 거절(OPS 로그인으로 대신)', /팀 PIN|0030/.test(pinErr), pinErr.slice(0, 80));
  const ci = await page.evaluate(async () => { try { await dbCap.collection('teamConfig').doc('ciMap').set({ map: {}, updatedAt: Date.now() }); return 'ok'; } catch (e) { return e.message; } });
  rec('관리자용: 팀 칸 맞춤(ciMap) 저장됨', ci === 'ok', ci);
  const bad = log.filter(l => /pageerror/.test(l) && !/XLSX|Chart|forge|JSZip|Failed to load|net::/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
