// 2026-12-02 메뉴 정리: 메뉴 묶음 · 이력/운영 상황판 메뉴에서 빠짐 · 현황판 보기 전환(관리자) · 처리 대기 세 줄 · 보관함 = 끝난 기록 · 통계에 처리 분석 · 첫 화면 SYSTEM OWNER 작은 링크
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = 'http://127.0.0.1:8765/gate.html';
const STUB = `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},maybeSingle:async function(){return{data:null}},then:function(r){r({data:[]})}};return{rpc:async function(){return{data:{legacy:true},error:null}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}}},from:function(){return q}}}};`;
const menu = page => page.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab), grps: [...document.querySelectorAll('#tabs .tgrp')].map(x => x.textContent) }));
(async () => {
  const b = await chromium.launch();
  { // 첫 화면: 부서 3칸 + 맨 아래 작은 SYSTEM OWNER 링크
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.route('**/web/vendor/supabase-js-*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB }));
    await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, body: '{}' })); await ctx.route(/fonts/, r => r.abort());
    const page = await ctx.newPage(); await page.goto(GATE); await page.waitForTimeout(1000);
    const g = await page.evaluate(() => { const o = document.getElementById('gOwner'), t = document.querySelectorAll('.lkd [data-gdept]'), last = [...document.querySelectorAll('#gate .gbox *')].filter(e => e.getBoundingClientRect().height).pop();
      return { tiles: [...t].map(x => x.dataset.gdept).join(','), owner: !!o, fs: o ? parseFloat(getComputedStyle(o).fontSize) : 0, below: o ? o.getBoundingClientRect().top > t[t.length - 1].getBoundingClientRect().bottom : false }; });
    await page.click('#gOwner'); await page.waitForTimeout(250);
    const head = await page.evaluate(() => (document.querySelector('.gdh b') || {}).textContent);
    rec('첫 화면: 부서 3칸 · SYSTEM OWNER는 아래 작은 링크(14px 이하) → 누르면 OWNER 로그인', g.tiles === 'FO,HK,FM' && g.owner && g.fs <= 14 && g.below && head === 'SYSTEM OWNER', `${JSON.stringify(g)} · ${head}`);
    await ctx.close();
  }
  { // 관리자: 메뉴 묶음 · 운영 요약은 현황판 보기 전환
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T13:00:00+09:00' });
    const m = await menu(page);
    rec('메뉴: 이력·운영 상황판 없음 · 묶음 = 커맨드 센터 · 운영판 · 보관함(+ 1인 시험판만 설정 — 웹은 내 계정 → 설정, 311)', !m.tabs.includes('log') && !m.tabs.includes('ctl') && m.grps.join('|') === '커맨드 센터|운영판|보관함|설정', `${m.tabs.join(',')} · ${m.grps.join('|')}`);
    const home = await page.evaluate(() => ({ ctl: !!document.querySelector('.ctl'), sw: [...document.querySelectorAll('.viewsw button')].map(x => x.textContent + ':' + x.getAttribute('aria-pressed')).join(','), sel: (document.querySelector('#tabs [aria-selected="true"]') || {}).dataset?.tab }));
    rec('관리자 첫 화면 = 운영 요약(320) · 보기 전환 [배치도|청소표|운영 요약|객실 구조](308 · 2026-12-28, 커맨드 센터가 없는 시험판 = 배치도 먼저) · 메뉴는 배치도 선택', home.ctl && home.sw === '배치도:false,청소표:false,운영 요약:true,객실 구조:false' && home.sel === 'board', JSON.stringify(home));
    await page.click('.viewsw [data-tab="board"]'); await page.waitForTimeout(400);
    const bd = await page.evaluate(() => ({ grid: !document.querySelector('.ctl') && !!document.querySelector('#view .rt[data-room], #view [data-room]'), back: !!document.querySelector('.backbar') }));
    rec('보기 전환 → 객실 판(돌아가기 줄 없음)', bd.grid && !bd.back, JSON.stringify(bd));
    // 처리 대기: 부서별 표 맨 위 · 세 줄
    await page.evaluate(() => document.querySelector('[data-tab="work"]').click()); await page.waitForTimeout(400);
    const w = await page.evaluate(() => ({ first: (document.querySelector('#view section h2') || {}).textContent || '', lanes: [...document.querySelectorAll('.lane h2')].map(h => h.firstChild.textContent.trim()) }));
    rec('처리 대기(관리자): 맨 위 부서별 업무 현황 · 새로 옴 → 진행 중 → 완료 확인 대기', /부서별 업무 현황/.test(w.first) && w.lanes.join('|') === '새로 옴|진행 중|완료 확인 대기', `${w.first} · ${w.lanes.join('|')}`);
    // 보관함: 끝난 기록만 · 새 종류
    await page.evaluate(async () => {
      const a = { name: 'qa', uid: '', role: 'FO' };
      const t1 = await OPS.Core.createTask({ kind: 'issue', title: '보관함 시험 열린 것', room: '305', toDept: 'FM', priority: '일반' }, a);
      const t2 = await OPS.Core.createTask({ kind: 'issue', title: '보관함 시험 끝난 것', room: '306', toDept: 'FM', priority: '일반' }, a);
      const cur = id => Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')[id]);
      await OPS.Core.move(cur(t2.id), '취소', a);
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('[data-tab="rooms"]').click()); await page.waitForTimeout(400);
    const a = await page.evaluate(() => ({ kinds: [...document.querySelectorAll('[data-ak]')].map(x => x.textContent).join(','), txt: document.getElementById('view').innerText, state: document.querySelectorAll('[data-as]').length }));
    rec('보관함: 끝난 것만(열린 것 없음) · 진행 중 칩 없음 · 불출·분실물·인수인계·판매 중지', /보관함 시험 끝난 것/.test(a.txt) && !/보관함 시험 열린 것/.test(a.txt) && a.state === 0 && /분실물/.test(a.kinds) && /인수인계/.test(a.kinds) && /판매 중지/.test(a.kinds) && /^.*불출(?!\(오늘\))/.test(a.kinds), `${a.kinds} · 상태칩 ${a.state}`);
    for (const k of ['deliv', 'lost', 'hand', 'ooo']) { await page.click(`[data-ak="${k}"]`); await page.waitForTimeout(150); }
    await page.evaluate(() => document.querySelector('[data-tab="dash"]').click()); await page.waitForTimeout(400);
    const d = await page.evaluate(() => /업무 처리 분석/.test(document.getElementById('view').innerText));
    rec('통계: 업무 처리 분석(보관함에서 옮김)', d, String(d));
    rec('오류 없음(관리자)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 프론트 직원: 보기 전환 없음 · 처리 대기 세 줄 · 맡긴 것·프론트 도구는 접힘
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    const sw = await page.evaluate(() => window.OPS.Auth ? document.querySelectorAll('.viewsw').length : 0);   // 로컬 시험(로그인 없음)은 모두에게 보임 — 웹 로그인에서만 가린다
    await page.evaluate(() => document.querySelector('[data-tab="work"]').click()); await page.waitForTimeout(400);
    const w = await page.evaluate(() => ({ lanes: document.querySelectorAll('.lane').length, mgr: !!document.querySelector('.mgrt'), folds: [...document.querySelectorAll('details.fold > summary b')].map(x => x.textContent), folded: [...document.querySelectorAll('details.fold')].every(d => !d.open) }));
    const toolVis = await page.locator('#rcFromNo').isVisible().catch(() => false); w.toolOpen = toolVis;
    rec('프론트: 보기 전환 없음 · 세 줄 · 부서별 표 없음 · 맡긴 것/프론트 도구 접힘', sw === 0 && w.lanes === 3 && !w.mgr && w.folds.includes('프론트 도구') && w.folds.includes('다른 부서에 맡긴 것') && !w.toolOpen, `전환 ${sw} · ${JSON.stringify(w)}`);
    // 지금 접속 중(옆 메뉴): 형광 초록 점 · 나 표시 · 메뉴 폭 그대로 · 설정 탭에 내 화면·용어집
    await page.evaluate(() => { OPS.Auth = { kind: 'personal', uid: 'a', name: '김하늘', dept: 'HK', head: true }; OPS_PRESENCE._set([{ key: 'a', name: '김하늘', dept: 'HK', head: true, n: 1 }, { key: 'b', name: '이프론트', dept: 'FO', n: 2 }]); });
    const on = await page.evaluate(() => { const rows = [...document.querySelectorAll('#onlineBox .onp')]; return { h: document.getElementById('onH').textContent, n: rows.length, dot: getComputedStyle(rows[0].querySelector('i')).backgroundColor, w: rows.map(r => Math.round(r.getBoundingClientRect().width)), mine: rows.filter(r => r.classList.contains('mine')).length }; });
    rec('지금 접속 중: 2명 · 형광 초록 점 · 나 표시 · 줄 폭 같음', /지금 접속 중 2/.test(on.h) && on.n === 2 && on.dot === 'rgb(57, 255, 106)' && on.mine === 1 && on.w[0] === on.w[1], JSON.stringify(on));
    await page.evaluate(() => { delete OPS.Auth; document.querySelector('[data-tab="settings"]').click(); }); await page.waitForTimeout(400);
    const sv = await page.evaluate(() => ({ my: /내 화면/.test(document.getElementById('view').innerText), guide: !!document.querySelector('#view #guideBtn'), pref: document.querySelectorAll('[data-pref]').length, roster: /직원 명부/.test(document.getElementById('view').innerText), sideGuide: !!document.querySelector('.side #guideBtn') }));
    rec('설정 탭(모든 직원): 내 화면 · 용어집 · 쉬운 화면/안내 숨기기 · 직원 명부 없음 · 옆 메뉴엔 용어집 없음', sv.my && sv.guide && sv.pref === 2 && !sv.roster && !sv.sideGuide, JSON.stringify(sv));
    rec('오류 없음(프론트)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 키핑 일반 직원: 첫 화면(청소·재실)에 호텔 흐름 띠·운영 요약 버튼 없음 · 부서장은 보임
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T11:30:00+09:00' });
    const look = async head => { await page.evaluate(h => { OPS.Auth = { kind: 'personal', uid: 'k1', name: '시험키퍼', dept: 'HK', allowed: ['HK'], head: h, owner: false, admin: h }; document.querySelector('[data-tab="svc"]').click(); }, head); await page.waitForTimeout(400);
      return page.evaluate(() => ({ strip: document.querySelectorAll('#view .hstrip').length, ctlBtn: document.querySelectorAll('#view [data-tab="ctl"]').length, next: document.querySelectorAll('#view .nextc').length })); };
    // 2026-12-07 키핑은 근무 동을 골라야 화면이 나온다 — 고르기 전에는 "근무 동을 골라 주세요"만
    const pre = await look(false), gate = await page.evaluate(() => document.querySelectorAll('#view .bgate').length);
    rec('키핑 일반 직원: 근무 동을 고르기 전에는 고르기 카드만(다음 할 일 · 운영 요약 없음)', gate === 1 && pre.next === 0 && pre.strip === 0, `고르기 카드 ${gate} · ${JSON.stringify(pre)}`);
    await page.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'main'));
    const k = await look(false), h = await look(true);
    rec('키핑 일반 직원: 운영 요약 띠·버튼 없음(다음 할 일은 있음) · 부서장은 보임', k.strip === 0 && k.ctlBtn === 0 && k.next === 1 && h.strip === 1 && h.ctlBtn >= 1, `직원 ${JSON.stringify(k)} · 부서장 ${JSON.stringify(h)}`);
    rec('오류 없음(키핑)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
