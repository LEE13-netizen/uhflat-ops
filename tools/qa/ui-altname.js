// 대표 결정 632 · 633(2027-01-01, DB 규칙 0122): 청소표에 한 글자 다르게 적힌 담당 이름. 지어낸 이름 · 가짜 자료만, 서버는 대역(SQL은 0122-clean-alts-local-test.sql, 찾기는 name-near-test.js)
//   ① 자동(auto) 표기 방이 룸메이드 「내 방」에 · 물음(ask)은 안 나옴 ② 배정 화면: 물을 것 먼저 · [맞음] · [아님] · [되돌리기] 1번 ③ 사람 칩이 한 사람에 하나(청소표 이름 · 다른 표기)
//   ④ 누르는 사람: 키핑 부서장 자기 동 · OWNER만 ⑤ 0122 없는 서버 = 예전 그대로 ⑥ 정확한 이름이 먼저 · 계정 둘 ⑦ 부서장이 누른 것이 켜 둔 휴대폰에 새로고침 없이 ⑧ 청소표 글자 그대로 · 다른 동 안 먹음
//   SHOT=폴더 를 주면 그림도 남긴다
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02', SHOT = process.env.SHOT || '';
const ROS = [['u-h', '오본관', null, 'main'], ['u-a', '아르빈', null, 'main'], ['u-a2', 'Arvin T', '아르빈', 'main'], ['u-b', '하나', null, 'main'], ['u-c', '박두리', '두리', 'main'], ['u-n', '신관인', null, 'annex']];
const ALT = [{ b: 'main', n: '아르번', k: '아르빈', s: 'auto' }, { b: 'main', n: '한나', k: '하나', s: 'ask' }];
const login = (page, me, roster, alts) => page.evaluate(([me, roster, alts]) => {
  window.__alts = alts; window.__rpc = []; window.__rpcErr = '';
  const ros = () => roster.map(([user_id, name, clean_name]) => ({ user_id, name, clean_name, active: true, departments: { code: 'HK' } }));
  OPS.SB = { rpc: async (n, a) => { window.__rpc.push([n, a]); if (n !== 'clean_alt_set') return { data: null, error: { message: 'x' } }; if (window.__rpcErr) return { error: { message: window.__rpcErr } };
    window.__alts = window.__alts.map(x => x.b === a.p_b && x.n === a.p_n && x.k === a.p_k ? { ...x, s: a.p_s } : x); return { data: null, error: null }; },
    from: t => { const res = () => t === 'clean_alts' ? (window.__alts ? { data: window.__alts } : { data: null, error: { code: '42P01', message: 'none' } }) : { data: t === 'profiles' ? ros() : [] };
      const q = { select() { return q; }, eq() { return q; }, order() { return q; }, in() { return q; }, limit() { return q; }, then(a, b) { return Promise.resolve(res()).then(a, b); } }; return q; } };
  OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', title: '룸메이드', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], homeB: 'main', lock() {} }, me);
  return OPS.rosterReload();
}, [me, roster || ROS, alts === undefined ? ALT : alts]);
const HEAD = { uid: 'u-h', name: '오본관', title: '본관 하우스키핑 팀장', role: 'dept_admin', head: true, admin: true };
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); };
const sheet = (page, f) => page.evaluate(async ([D, f]) => { sessionStorage.setItem('ops.workB:HK', 'main'); const g = window.__guardRole; window.__guardRole = 'FO'; const S = OPS.Store, d = await S.get('roomDays', D), o = b => Object.keys(d.rooms).filter(k => k.startsWith(b + '-') && /퇴실/.test(d.rooms[k].stay)).sort();
  const m = o('main'), a = o('annex'); d.assign = {}; m.forEach((k, i) => { d.assign[k] = ['아르빈', '하나', '두리'][i % 3]; }); d.assign[m[0]] = '아르번'; d.assign[m[1]] = '한나'; d.assign[m[3]] = '아르번'; a.forEach(k => { d.assign[k] = '아르번'; }); Object.assign(d.assign, f || {}); await S.set('roomDays', D, d); window.__guardRole = g || ''; return { m, a }; }, [D, f]);
const near = page => page.evaluate(() => [...document.querySelectorAll('#asgBoard .asgnr1')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
const chips = page => page.evaluate(() => [...document.querySelectorAll('#asgBoard .asgpp')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
const board = async page => { await noDlg(page); await go(page, 'svc'); await noDlg(page); await page.locator('#view .asge').click(); await page.waitForTimeout(500); await noDlg(page); };
const shot = async (page, n) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${n}.png` }); };
(async () => {
  const b = await chromium.launch(), logs = [];
  const boot = async (o, me, roster, alts, f) => { const x = await open(b, Object.assign({ role: 'hk', time: D + 'T09:20:00+09:00' }, o)); logs.push(x.log); await login(x.page, me, roster, alts); const ids = await sheet(x.page, f); await x.page.waitForTimeout(500); return Object.assign(x, { ids }); };
  await Promise.all([
    (async () => { // 부서장 PC
      const { page, ids } = await boot({}, HEAD); await board(page);
      let n = await near(page), c = await chips(page);
      rec('② 물을 것 먼저 · 자동은 아래 · 호수가 보임', n.length === 2 && /^「한나」 = 하나님 맞나요\? .*호 맞음 아님$/.test(n[0]) && /^「아르번」 → 아르빈님으로 봄 .*호 · .*호 아님$/.test(n[1]), n.join(' | '));
      rec('③ 사람 칩: 한 사람에 하나(아르번 · 두리 칩 없음, 한나는 아직 따로)', !c.some(x => /^(아르번|두리) /.test(x)) && c.some(x => /^한나 1실/.test(x)) && c.filter(x => /^박두리 /.test(x)).length === 1, c.join(' | '));
      const N = ids.m.length, cntA = ids.m.filter((k, i) => i % 3 === 0).length;
      rec('③ 아르빈 칩의 방 수 = 맞는 표기 + 다른 표기', c.some(x => x.startsWith(`아르빈 ${cntA}실`)) && c.some(x => x.startsWith(`Arvin T ${cntA}실`)), `${cntA}실 · 전체 ${N}실`);
      rec('⑧ 방 칸 글자는 청소표에 적힌 그대로', /아르번/.test(await page.locator(`#asgBoard [data-asgtile="${ids.m[0]}"]`).innerText()), '아르번');
      rec('② 아래 줄 = 확인할 이름 1개', /확인할 이름 1개/.test((await page.locator('.asgb-foot').innerText()).replace(/\s+/g, ' ')), '');
      await shot(page, 'pc');
      await page.evaluate(() => { window.__rpcErr = '다른 동의 이름은 그 동 부서장이 정합니다'; }); await page.locator('.asgnr1.ask .btn.main').click(); await page.waitForTimeout(400);
      rec('② 서버가 거절하면 그대로 두고 까닭을 보임', (await near(page))[0].startsWith('「한나」 =') && /다른 동의 이름/.test(await page.evaluate(() => document.body.innerText)), '');
      await page.evaluate(() => { window.__rpcErr = ''; window.__rpc = []; }); await page.locator('.asgnr1.ask .btn.main').click(); await page.waitForTimeout(500);
      let rpc = await page.evaluate(() => window.__rpc.filter(x => x[0] === 'clean_alt_set')); n = await near(page); c = await chips(page);
      rec('② [맞음] 1번 → 저장 1번 · 「→ 하나님으로 봄」 · 칩이 합쳐짐', rpc.length === 1 && JSON.stringify(rpc[0][1]) === JSON.stringify({ p_b: 'main', p_n: '한나', p_k: '하나', p_s: 'ok' }) && n.some(x => /「한나」 → 하나님/.test(x)) && !c.some(x => /^한나 /.test(x)), n.join(' | '));
      await page.locator('.asgnr1', { hasText: '아르번' }).locator('.btn').click(); await page.waitForTimeout(500); n = await near(page);
      rec('② [아님] 1번 → 「다른 사람」 + [되돌리기] · 그 방은 계정과 안 맞는 담당으로', n.some(x => /「아르번」 ≠ 아르빈님과 다른 사람 .*되돌리기/.test(x)) && (await chips(page)).some(x => /^아르번 2실/.test(x)) && /계정과 안 맞는 담당 2실/.test((await page.locator('.asgb-foot').innerText()).replace(/\s+/g, ' ')), n.join(' | '));
      await page.locator('.asgnr1.no .btn').click(); await page.waitForTimeout(500); rec('② [되돌리기] 1번 → 다시 봄', (await near(page)).some(x => /「아르번」 → 아르빈님/.test(x)), '');
      await page.locator('#asgBoard [data-asgpick="u:u-c"]').click(); await page.waitForTimeout(200); rec('③ 청소표 이름을 따로 정한 직원을 고르면 그 방들이 그 사람 방으로 표시', await page.locator('#asgBoard .asgtile.mine').count() === ids.m.filter((k, i) => i % 3 === 2).length, '');
    })(),
    (async () => { // 부서장 휴대폰: 크기 · 넘침 · 영어 · 글자 크게
      const { page } = await boot({ mobile: true }, HEAD); await board(page);
      const fit = () => page.evaluate(() => ({ o: document.documentElement.scrollWidth - innerWidth, h: [...document.querySelectorAll('.asgnr1 .btn')].map(e => Math.round(e.getBoundingClientRect().height)), out: [...document.querySelectorAll('.asgnr1 *')].filter(e => e.getBoundingClientRect().right > e.closest('.asgnr1').getBoundingClientRect().right + 1).length }));
      let f = await fit(); rec('② 휴대폰: 넘침 0 · 단추 44px 이상', f.o <= 0 && !f.out && Math.min(...f.h) >= 44, JSON.stringify(f));
      await page.evaluate(() => document.querySelector('.asgnr').scrollIntoView({ block: 'center' })); await shot(page, 'phone');
      await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'EN'); if (e) e.click(); else OPS.setLang && OPS.setLang('en'); }); await page.waitForTimeout(600);
      const t = await near(page); rec('⑤-2 영어 화면: 이름은 그대로, 나머지는 영어', t.length === 2 && t.every(x => !/[가-힣]/.test(x.replace(/한나|하나|아르번|아르빈/g, ''))), t.join(' | '));
    })(),
    (async () => { // 룸메이드
      const { page, ids } = await boot({ mobile: true }, { uid: 'u-a', name: '아르빈' }); await noDlg(page);
      const mine = () => page.evaluate(() => [...document.querySelectorAll('[data-fs],[data-fsr],.fsr,.fsrow,[data-room]')].map(e => e.innerText).join(' ') + ' ' + document.body.innerText);
      const no = id => id.split('-')[1], t = await mine();
      rec('① 자동 표기 방(아르번)이 「내 방」에 나옴', t.includes(no(ids.m[0])) && t.includes(no(ids.m[3])), `${no(ids.m[0])} · ${no(ids.m[3])}`);
      rec('① 남의 방(한나 · 하나)은 안 나옴 · 다른 동 아르번 방도 안 나옴', !new RegExp(`\\b${no(ids.m[1])}\\b`).test(t), no(ids.m[1]));
    })(),
    (async () => { // 켜 둔 룸메이드 휴대폰 · [맞음]이 새로고침 없이
      const { page, ids } = await boot({ mobile: true }, { uid: 'u-b', name: '하나' }); await noDlg(page); const no = ids.m[1].split('-')[1], has = async () => new RegExp(`\\b${no}\\b`).test(await page.evaluate(() => document.body.innerText));
      const a = await has(); await page.evaluate(() => { window.__alts = window.__alts.map(x => x.s === 'ask' ? { ...x, s: 'ok' } : x); }); await page.clock.runFor(61000); await page.waitForTimeout(500);
      rec('⑦ 물음일 때는 안 나오고, 부서장이 누르면 1분 안에 새로고침 없이 나옴', !a && await has(), no);
    })(),
    (async () => { // 0122 없는 서버
      const { page, log } = await boot({}, HEAD, null, null); await board(page); const c = await chips(page);
      rec('⑤ 0122 없는 서버: 줄 없음 · 적힌 이름대로(예전 그대로) · 오류 없음', (await near(page)).length === 0 && c.some(x => /^아르번 2실/.test(x)) && !log.some(x => /^(error|pageerror)/.test(x)), c.join(' | '));
    })(),
    (async () => { // 정확한 이름이 먼저 · 임시 청소표 이름
      const { page } = await boot({}, HEAD, ROS.concat([['u-x', '아르번', null, 'main']])); await board(page);
      rec('⑥ 그 이름의 직원이 생기면 줄이 사라지고 그 직원 방', !(await near(page)).some(x => /아르번/.test(x)) && (await chips(page)).some(x => /^아르번 2실/.test(x)), '');
      await login(page, HEAD, ROS.map(r => r[0] === 'u-a' ? ['u-a', '아르빈', '아르번', 'main'] : r)); await page.waitForTimeout(500); const c = await chips(page);
      rec('⑥ 임시로 「청소표 이름」에 그 표기를 적은 계정: 칩 하나 · 두 표기 모두 그 사람 방', !(await near(page)).some(x => /아르번/.test(x)) && !c.some(x => /^아르번 /.test(x)) && c.some(x => /^아르빈 [1-9]/.test(x)), c.join(' | '));
    })(),
    (async () => { // 누르는 사람: 책임 매니저(부서장 아님)는 배정판은 보지만 이름은 못 정함 · OWNER는 정함
      const O = { uid: 'u-o', name: '고관리', dept: 'MG', role: 'super_admin', owner: true, admin: true, homeB: '', allowed: ['FO', 'HK', 'FM', 'MG'] };
      const { page } = await boot({ role: 'mg' }, O); await board(page); const a = await page.locator('[data-altset]').count(), la = (await near(page)).length;
      await page.evaluate(() => { OPS.Auth.owner = false; OPS.Auth.head = true; OPS.Auth.dept = 'HK'; OPS.Auth.homeB = 'annex'; return OPS.rosterReload(); }); await page.evaluate(() => { window.__alts = window.__alts.concat([{ b: 'main', n: '없는표기', k: '하나', s: 'ok' }]); return OPS.rosterReload(); }); await page.waitForTimeout(600);
      const b2 = await page.locator('[data-altset]').count();
      rec('④ OWNER는 누를 수 있음(3) · 담당 동이 다른 부서장에게는 본관 단추가 없음', la === 2 && a === 3 && b2 === 0, `${a} · ${b2}`);
    })(),
  ]);
  rec('화면 오류 없음', !logs.flat().some(x => /^(error|pageerror)/.test(x)), logs.flat().filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' / '));
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `실패 ${f}` : `통과 ${R.length}`); process.exit(f ? 1 : 0);
})();
