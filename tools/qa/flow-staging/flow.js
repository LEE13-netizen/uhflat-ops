// qa:skip 시험 DB 실제 로그인 흐름 시험 — GitHub Actions에서만(결정 422 ②, 설계 docs/배포-안전장치-422.md 4 · 11장)
// 상태: 초안(2026-12-21). Ops 판단 B2 = 가 — Actions 수동 실행으로만 고치며 돌린다. 연속 3번 안정 통과 뒤 Ops가 Actions 변수 FLOW_ENFORCE=1을 켜야
//   정기 배포를 막는다(그 전엔 결과만 기록). 이 작업 환경은 시험 DB에 닿지 못해 이 파일은 아직 한 번도 돌지 않았다.
//
// 무엇: 배포 후보 화면(127.0.0.1에 띄움 → web/config.js 규칙으로 시험 DB)을 진짜 로그인으로 직급별 하루 이어서 누른다.
//   0 준비(프론트): 오늘 날짜 예약표에 시험 방 2개(퇴실 1 · 입실 1)만 덧붙임 — 다른 방은 건드리지 않음. 방은 FLOW_ROOMS 묶음에서 오늘 아직 안 쓴 쌍
//   1 프론트: 로그인 → 서약 → [근무 시작] → 입실 방 [입실] → 퇴실 방 [손님 퇴실]
//   2 키핑 부서장: 퇴실 방 담당 = qaflow-maid
//   3 룸메이드: 로그인 → [근무 시작] → 내 방 [▶ 시작] → 린넨 → [✔ 청소 완료](인스펙 항목이 있으면 모두 이상 없음)
//   4 키핑 부서장: 「인스펙 대기」에서 [✔ 인스펙 완료 · 입실 가능]
//   5 프론트: 커맨드 센터 채팅 "[배포 점검 …] <입실 방> 생수 2" → 불출 1건 · 채팅 "[배포 점검 …] <퇴실 방> 전등 고장" → 시설 업무 1건
//   6 룸메이드: 불출 [전달 완료] → 채팅 글에 ✓
//   7 시설: 로그인 → 시설 업무 [▶ 시작] → [✔ 완료 보고]
//   8 프론트: [근무 끝] 인수인계 1건
// 지킬 것: 시험 DB 주소가 아니면 멈춤 · 운영 DB 주소 요청은 막고 실패로 침 · PIN · 토큰 · 손님 값 출력 없음 · 화면 그림 안 남김(공개 저장소)
//   추가만 되는 기록(감사 · 서약 · 로그인)은 지우지 않음 · 채팅 글은 "[배포 점검 YYYYMMDD-HHMM]" 앞머리
// 쓰는 법(Actions): BASE=http://127.0.0.1:8765/ FLOW_ROOMS=main-1701,main-1702,... STG_FLOW_*_PIN=… node tools/qa/flow-staging/flow.js
// 끝 코드: 0 = 통과 · 1 = 실패(요약 줄에 몇 번째 단계 · 무엇) · 2 = 준비 안 됨(비밀 · 방 묶음 없음 — "흐름 시험 없음")
const { chromium } = require('playwright');
const fs = require('fs'), vm = require('vm'), path = require('path');
const STAGING_HOST = 'vgdavojjtfchdlfzngtk.supabase.co', PROD_HOST = 'vtlzettgvppkjrvipvyj.supabase.co';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const KST = () => new Date(Date.now() + 9 * 3600e3);
const D = KST().toISOString().slice(0, 10), STAMP = KST().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
const TAG = `[배포 점검 ${STAMP}]`;
const ACC = { fo: ['qaflow-fo', 'FO', 'STG_FLOW_FO_PIN'], maid: ['qaflow-maid', 'HK', 'STG_FLOW_MAID_PIN'], head: ['qaflow-hkhead', 'HK', 'STG_FLOW_HKHEAD_PIN'], fm: ['qaflow-fm', 'FM', 'STG_FLOW_FM_PIN'] };
const out = [], say = s => { out.push(s); console.log(s); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();

function guard() {
  const ctx = { location: { pathname: '/', search: '', hostname: '127.0.0.1' }, URLSearchParams, window: {} };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../../web/config.js'), 'utf8'), ctx);
  const c = ctx.window.OPS_CONFIG;
  if (!c || c.env !== 'staging' || new URL(c.supabaseUrl).host !== STAGING_HOST) { say('준비 안 됨: 127.0.0.1 화면이 시험 DB를 가리키지 않음 — 멈춤'); process.exit(1); }
  if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(BASE)) { say('준비 안 됨: BASE는 127.0.0.1 로컬 서버여야 함'); process.exit(1); }
  const miss = Object.values(ACC).filter(a => !process.env[a[2]]).map(a => a[2]);
  const pool = String(process.env.FLOW_ROOMS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (miss.length || pool.length < 2) { say(`흐름 시험 없음: ${miss.length ? '비밀 ' + miss.join(' · ') + ' 없음' : ''}${pool.length < 2 ? ' 시험 방 묶음(FLOW_ROOMS) 없음' : ''}`); process.exit(2); }
  return pool;
}

async function page(b, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
  const bad = [];
  await ctx.route(u => true, r => { const h = new URL(r.request().url()).host;
    if (h === PROD_HOST) { bad.push('운영 DB 요청 막음'); return r.abort(); }
    if (/^127\.0\.0\.1(:\d+)?$/.test(h) || h === STAGING_HOST || h === 'cdn.jsdelivr.net' || h === 'cdnjs.cloudflare.com') return r.continue();
    return r.abort(); });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160)));
  return { ctx, p, errs, bad };
}
async function login(P, who) {
  const [id, dept, sec] = ACC[who];
  await P.p.goto(BASE); await P.p.waitForSelector(`[data-gdept="${dept}"]`, { timeout: 20000 });
  await P.p.click(`[data-gdept="${dept}"]`); await P.p.fill('#gId', id);
  for (const d of process.env[sec]) await P.p.click(`.gpad [data-k="${d}"]`);   // 값은 출력하지 않는다
  await P.p.waitForSelector('#gPlChk', { timeout: 20000 });                      // 서약은 로그인마다(2026-12-17)
  await P.p.check('#gPlChk'); await P.p.click('#gPlGo');
  await P.p.waitForFunction(() => window.OPS && window.OPS.Core && window.OPS.Auth && window.OPS.Auth.kind === 'personal', null, { timeout: 30000 });
  await P.p.waitForTimeout(1500);
  const me = await P.p.evaluate(() => ({ id: window.OPS.Auth.login_id, dept: window.OPS.Auth.dept }));
  if (me.id !== id || me.dept !== dept) throw new Error(`로그인한 계정이 다름(${me.id}/${me.dept})`);
}
const noDlg = async P => { await P.p.waitForTimeout(300); await P.p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); };
const dutyStart = async P => { const s = P.p.locator('[data-duty="start"]:visible'); if (await s.count()) { await s.first().click(); await P.p.waitForTimeout(1200); await noDlg(P); } };
const press = async (P, re) => { const t = await P.p.evaluate(r => { const e = [...document.querySelectorAll('#dlg[open] button')].find(x => x.getClientRects().length && new RegExp(r).test(x.textContent.trim())); if (!e) return ''; e.click(); return e.textContent.trim(); }, re); await P.p.waitForTimeout(1500); return t; };
const openRoom = async (P, id) => { await noDlg(P); await P.p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await P.p.waitForTimeout(800);
  const ok = await P.p.evaluate(id => { const e = document.querySelector(`[data-room="${CSS.escape(id)}"]`); if (!e) return false; e.click(); return true; }, id); await P.p.waitForTimeout(800); return ok; };
const svc = (P, id) => P.p.evaluate(async ([D, id]) => (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, [D, id]);
const no = id => id.split('-').pop();

(async () => {
  const pool = guard();
  const b = await chromium.launch();
  const all = []; let step = 0, rooms = null;
  const run = async (name, fn) => { step++; const t0 = Date.now();
    try { const note = await fn(); say(`단계 ${step} · ${name} · 통과${note ? ' · ' + note : ''} (${Math.round((Date.now() - t0) / 1000)}초)`); }
    catch (e) { say(`단계 ${step} · ${name} · 실패 · ${T(e && e.message || e).slice(0, 200)}`); throw e; } };
  try {
    const FO = await page(b, false); all.push(FO);
    await run('프론트 로그인 · 서약', () => login(FO, 'fo'));
    await run('시험 방 고르기 · 오늘 예약표에 시험 방 2개 덧붙임', async () => {
      rooms = await FO.p.evaluate(async ([D, pool]) => {
        const St = window.OPS.Store, P = (await St.get('property', 'main')) || {}, known = P.rooms || {};
        const free = [];
        const day0 = ((await St.get('roomDays', D)) || {}).rooms || {};
        for (const id of pool) { if (!known[id]) continue; if (day0[id] && !day0[id].qaflow) continue;   // 다른 점검(427 등)이 오늘 쓰는 방은 건너뜀
          const s = await St.get('roomSvc', D + '__' + id); if (!s || !(s.co || s.ci || s.cleaned || s.start)) free.push(id); }
        if (free.length < 2) return { err: `오늘 쓸 시험 방이 모자람(남은 ${free.length}개 — FLOW_ROOMS를 늘리거나 내일)` };
        const [out, inn] = free;
        // 다른 방 줄은 건드리지 않는다: 그 문서를 같이 쓰는 다른 점검(427 등)의 저장을 덮지 않게, 내가 읽은 rooms가 서버에서 그대로일 때만 합친다(ops_merge_if) — 바뀌었으면 다시 읽고 최대 5번
        for (let i = 0; i < 5; i++) {
          const cur = await St.get('roomDays', D), old = (cur && cur.rooms) || null;
          const rooms = Object.assign({}, old || {}, { [out]: { stay: '퇴실', clean: '객실청소', flags: [], manual: true, qaflow: 1 }, [inn]: { stay: '입실', clean: '', flags: [], manual: true, qaflow: 1 } });
          if (!cur) { if (await St.addOnce('roomDays', D, { rooms })) return { out, inn }; continue; }
          if (await St.mergeIf('roomDays', D, { rooms }, { rooms: old })) return { out, inn };
        }
        return { err: '오늘 예약표 문서가 계속 바뀌어 시험 방을 덧붙이지 못함(다른 점검과 겹침)' };
      }, [D, pool]);
      if (rooms.err) throw new Error(rooms.err);
      return `퇴실 ${no(rooms.out)} · 입실 ${no(rooms.inn)}`;
    });
    await run('프론트 [근무 시작]', () => dutyStart(FO));
    await run('프론트 [입실]', async () => { if (!await openRoom(FO, rooms.inn)) throw new Error('판에 입실 방이 없음'); const t = await press(FO, '^입실$'); await noDlg(FO); const s = await svc(FO, rooms.inn); if (!t || !(s && s.ci)) throw new Error('입실 기록 없음'); });
    await run('프론트 [손님 퇴실]', async () => { if (!await openRoom(FO, rooms.out)) throw new Error('판에 퇴실 방이 없음'); const t = await press(FO, '손님 퇴실'); await noDlg(FO); const s = await svc(FO, rooms.out); if (!t || !(s && s.co)) throw new Error('퇴실 기록 없음'); });

    const HD = await page(b, true); all.push(HD);
    await run('키핑 부서장 로그인 · 퇴실 방 담당 = qaflow-maid', async () => { await login(HD, 'head'); await dutyStart(HD);
      const r = await HD.p.evaluate(async ([D, id]) => { const St = window.OPS.Store, A = window.OPS.Auth;
        const { data } = await window.OPS.SB.from('profiles').select('user_id,name').eq('login_id', 'qaflow-maid').maybeSingle();
        if (!data) return '룸메이드 계정을 찾지 못함';
        const cur = (await St.get('roomSvc', D + '__' + id)) || null;
        await window.OPS.Svc.setAsg(D, id, cur, { role: 'HK', name: A.name, uid: A.uid }, data.name, data.user_id); return ''; }, [D, rooms.out]);
      if (r) throw new Error(r); });

    const MD = await page(b, true); all.push(MD);
    await run('룸메이드 로그인 · [근무 시작] · 내 방에 퇴실 방', async () => { await login(MD, 'maid'); await dutyStart(MD);
      await MD.p.waitForSelector(`[data-fsrow="${rooms.out}"]`, { timeout: 20000 }); });
    await run('룸메이드 [▶ 시작] → 린넨 → [✔ 청소 완료]', async () => {
      await MD.p.locator(`[data-fsrow="${rooms.out}"] [data-svc="start"], [data-fsrow="${rooms.out}"] [data-work]`).first().click(); await MD.p.waitForTimeout(1200);
      for (const k of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = MD.p.locator(`#dlg [data-lnc="rc.${k}.1"]`); if (await l.count()) await l.first().click(); }
      const same = MD.p.locator('#dlg [data-lncsame="1"]'); if (await same.count()) await same.first().click();
      for (let round = 0; round < 3; round++) {
        const end = MD.p.locator('#dlg[open] .wkend'); if (!(await end.count())) break;
        for (let i = 0; i < 60; i++) { const n = await MD.p.evaluate(() => { const x = [...document.querySelectorAll('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])')][0]; if (x) { x.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 1; } return 0; }); if (!n) break; await MD.p.waitForTimeout(80); }
        if (await end.first().isDisabled()) throw new Error('[청소 완료]가 눌리지 않음: ' + T(await MD.p.evaluate(() => (document.querySelector('#dlg .wkwhy') || {}).textContent)));
        await end.first().click(); await MD.p.waitForTimeout(1500);
      }
      await noDlg(MD); const s = await svc(MD, rooms.out); if (!(s && s.cleaned)) throw new Error('청소 완료 기록 없음'); });

    await run('키핑 부서장 [✔ 인스펙 완료 · 입실 가능]', async () => { await HD.p.reload(); await HD.p.waitForTimeout(2500);
      const f = HD.p.locator(`[data-inspfin="${rooms.out}"]`); await f.first().waitFor({ timeout: 20000 }); await f.first().click(); await HD.p.waitForTimeout(500);
      await HD.p.locator('[data-inspfinok]').click(); await HD.p.waitForTimeout(1500); await noDlg(HD);
      const s = await svc(HD, rooms.out); if (!(s && s.insp && s.done)) throw new Error('입실 가능 기록 없음'); });

    let dlvTitle = '';
    await run('프론트 채팅 → 불출 1건 · 시설 업무 1건', async () => {
      await FO.p.evaluate(() => { const t = document.querySelector('[data-tab="center"], [data-tab="chat"]'); if (t) t.click(); }); await FO.p.waitForTimeout(1500);
      const send = async txt => { await FO.p.fill('#chatIn', txt); await FO.p.click('#chatSend'); await FO.p.waitForTimeout(3000); };
      await send(`${TAG} ${no(rooms.inn)} 생수 2`); await send(`${TAG} ${no(rooms.out)} 전등 고장`);
      const got = await FO.p.evaluate(async ([D, a, c]) => { const St = window.OPS.Store;
        const dl = ((await St.all('deliveries')) || []).filter(v => String(v.room || '') === a && !v.done && !v.cancel).map(v => [v.id, v]);
        const tk = ((await St.all('tasks')) || []).map(v => [v.id, v]).filter(([k, v]) => v.toDept === 'FM' && String(v.room || '') === c && !/완료|취소/.test(v.stage || ''));
        return { dl: dl.length, tk: tk.length, dt: dl[0] ? dl[0][0] : '' }; }, [D, no(rooms.inn), no(rooms.out)]);
      dlvTitle = got.dt; if (!got.dl || !got.tk) throw new Error(`불출 ${got.dl}건 · 시설 업무 ${got.tk}건`); return `불출 ${got.dl} · 시설 ${got.tk}`; });

    // 불출 완료: 화면 단추가 부르는 같은 함수(OPS.Desk.done — 같은 서버 저장 · 같은 동시 누름 방어). 단추 위치는 화면마다 달라 함수로 부른다(초안 — Actions에서 단추 누르기로 바꿀지 확인)
    await run('룸메이드 불출 [전달 완료] → 채팅 글 ✓', async () => {
      const r = await MD.p.evaluate(async id => { const d = await window.OPS.Store.get('deliveries', id); if (!d) return '불출 기록을 못 읽음(키핑 권한 확인)';
        const A = window.OPS.Auth; await window.OPS.Desk.done(d, { name: A.name, uid: A.uid, role: 'HK' }); const d2 = await window.OPS.Store.get('deliveries', id); return d2 && d2.done ? '' : '완료 기록 없음'; }, dlvTitle);
      if (r) throw new Error(r); });

    const FM = await page(b, true); all.push(FM);
    await run('시설 로그인 · 업무 [▶ 시작] → [✔ 완료 보고]', async () => { await login(FM, 'fm'); await dutyStart(FM);
      const row = FM.p.locator('.fsrow', { hasText: no(rooms.out) }); await row.first().waitFor({ timeout: 20000 });
      await row.first().locator('[data-fmact="start"]').click(); await FM.p.waitForTimeout(1200);
      const d = FM.p.locator('.fsrow', { hasText: no(rooms.out) }).first().locator('[data-fmopen="done"]'); await d.click(); await FM.p.waitForTimeout(800);
      const ok = FM.p.locator('#dlg[open] .btn.pri, #dlg[open] [data-fmok]'); if (await ok.count()) { await ok.first().click(); await FM.p.waitForTimeout(1500); } await noDlg(FM); });

    await run('프론트 [근무 끝] 인수인계', async () => { await noDlg(FO); const e = FO.p.locator('[data-duty="end"]:visible'); await e.first().click(); await FO.p.waitForTimeout(1000);
      const go = await press(FO, '근무 끝|인수인계'); if (!go) throw new Error('인수인계 창 단추 없음'); await noDlg(FO); });

    const errs = all.flatMap(x => x.errs), bad = all.flatMap(x => x.bad);
    if (bad.length) throw Object.assign(new Error('운영 DB로 가는 요청이 있었음(막음)'), { final: 1 });
    say(`화면 오류 ${errs.length}건${errs.length ? ': ' + errs.slice(0, 3).join(' / ') : ''}`);
    say('결과: 통과'); await b.close(); process.exit(0);
  } catch (e) {
    if (e && e.final) say('실패 · ' + e.message);
    say('결과: 실패'); await b.close().catch(() => {}); process.exit(1);
  }
})();
