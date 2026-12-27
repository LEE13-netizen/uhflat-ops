// 2026-12-21 시험 운영 리허설 고침(docs/시험운영-따라가기-결과-20261221.md 7-3) — 화면만, DB 변경 없음
//   R1 PC(1100px 이상) 왼쪽 메뉴 줄에 [근무 끝] — 누르면 인수인계 창(전에는 [전체 메뉴] 서랍 안에만)
//   R3 이미 근무 중이면 근무 시작을 다시 쓰지 않음(두 번 누름 · 다시 로그인) · 담당 동이 있는 키핑은 근무 시작에 그 동이 함께 · 누른 직후 [근무 시작]이 다시 보이지 않음
//   R10 시설 업무 단계 안내: 제목 앞 호수가 두 번 나오지 않음 · "다음: …" 한 줄
//   시험 자료는 지어낸 값. 로컬 저장 + 서버 규칙 흉내(guard-shim)
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const duties = p => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}')).map(d => ({ t: d.type, b: d.b || '', uid: d.uid })));
const toastT = p => p.evaluate(() => { const a = document.getElementById('opsToast'), f = document.getElementById('alert'); return ((a ? a.textContent : '') + ' ' + (f && getComputedStyle(f).display !== 'none' ? f.textContent : '')).replace(/\s+/g, ' ').trim(); });

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---- R1 · R3: 프론트 개인 계정, PC 1440
  { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const { page: P, log } = await open(b, { role: 'fo', time: D + 'T09:00:00+09:00', keep: ctx });
    await P.evaluate(() => { OPS.Auth = { kind: 'personal', uid: 'u-f1', name: '시험프론트', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: ['FO'] }; });
    await P.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await P.waitForTimeout(700); await shut(P);
    const before = await P.evaluate(() => !!document.querySelector('#rail [data-duty="end"]'));
    await P.evaluate(() => { const e = [...document.querySelectorAll('[data-duty="start"]')].find(x => x.getBoundingClientRect().width > 0); if (e) e.click(); }); await P.waitForTimeout(80);
    const quick = await P.evaluate(() => [...document.querySelectorAll('[data-duty="start"]')].filter(x => x.getBoundingClientRect().width > 0).length);
    await P.waitForTimeout(900); await shut(P);
    const r1 = await P.evaluate(() => { const e = document.querySelector('#rail [data-duty="end"]'); if (!e) return null; const cell = e.closest('.dutycell'); const r = e.getBoundingClientRect(); return { vis: r.width > 0 && r.height >= 44 && getComputedStyle(e).visibility !== 'hidden', t: cell.textContent.replace(/\s+/g, ' ').trim(), drawer: document.body.classList.contains('drawer') }; });
    rec('R1-1 근무 시작 전에는 메뉴 줄에 [근무 끝] 없음 → 근무 시작 뒤 메뉴 줄(서랍 밖)에 [근무 끝](44px 이상, 근무 중 · 시작 시각)', !before && r1 && r1.vis && !r1.drawer && /근무 중.*\d\d:\d\d부터.*근무 끝/.test(r1.t), JSON.stringify(r1));
    rec('R3-1 [근무 시작]을 누른 바로 뒤에도 [근무 시작]이 다시 보이지 않음', quick === 0, `보이는 근무 시작 단추 ${quick}`);
    // 같은 근무 중에 [근무 시작]을 또 눌러도(다시 로그인 · 남은 단추) 기록은 1줄
    await P.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.dataset.duty = 'start'; x.id = 'qaStart'; document.body.appendChild(x); x.click(); }); await P.waitForTimeout(700);
    const d1 = (await duties(P)).filter(x => x.t === 'start'), t1 = await toastT(P);
    rec('R3-2 이미 근무 중이면 근무 시작을 다시 쓰지 않음(시작 기록 1줄) · "이미 근무 중입니다"', d1.length === 1 && /이미 근무 중/.test(t1), `${d1.length}줄 · ${t1.slice(0, 60)}`);
    await P.locator('#rail [data-duty="end"]').click(); await P.waitForTimeout(600);
    const hv = await P.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, memo: !!d.querySelector('#hvMemo') }; });
    rec('R1-2 메뉴 줄 [근무 끝] 1번 → 인수인계 창', hv.open && hv.memo, JSON.stringify(hv));
    await shut(P);
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close(); }
  // ---- R3: 담당 동이 있는 키핑 부서장 — 동 없는 [근무 시작]을 눌러도 담당 동이 함께 남음
  { const { ctx, page: P, log } = await open(b, { role: 'hk', time: D + 'T09:00:00+09:00' });
    await P.evaluate(() => { OPS.Auth = { kind: 'personal', uid: 'u-hh', name: '시험키핑장', owner: false, head: true, lead: false, dept: 'HK', homeB: 'main', hbKnown: true, allowed: ['HK'] }; });
    await P.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.dataset.duty = 'start'; document.body.appendChild(x); x.click(); }); await P.waitForTimeout(800); await shut(P);
    const d = await duties(P);
    rec('R3-3 담당 동(본관) 키핑 부서장: 근무 시작 기록에 동 = 본관(빠지지 않음)', d.length === 1 && d[0].b === 'main' && d[0].uid === 'u-hh', JSON.stringify(d));
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close(); }
  // ---- R10: 시설 업무 단계 안내
  { const { ctx, page: P, log } = await open(b, { role: 'fm', time: D + 'T10:00:00+09:00' });
    const no = await P.evaluate(async () => { const M = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), r = Object.values((M.main || {}).rooms || {})[2]; const g = window.__guardRole; window.__guardRole = 'FO';
      await OPS.Core.createTask({ kind: 'repair', title: r.no + ' 물·배관', room: r.no, building: 'main', toDept: 'FM', priority: '일반' }, { name: '시험프론트', uid: 'u-f1', role: 'FO' }); window.__guardRole = g || ''; return r.no; });
    await P.waitForTimeout(500); await shut(P);
    await P.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await P.waitForTimeout(700); await shut(P);
    const steps = [];
    for (let i = 0; i < 2; i++) {
      const lab = await P.evaluate(() => { const e = [...document.querySelectorAll('[data-act][data-id]')].find(x => x.getBoundingClientRect().width > 0 && /물·배관/.test((x.closest('.task, .srow, li, .card') || document.body).textContent)); if (!e) return ''; const t = e.dataset.act; e.click(); return t; });
      await P.waitForTimeout(700); steps.push({ to: lab, t: await toastT(P) });
    }
    const dup = steps.some(s => new RegExp(`${no}호 ${no}\\b`).test(s.t));
    const prog = steps.find(s => s.to === '진행 중'), wait = steps.find(s => s.to === '완료 대기');
    rec('R10 시설 안내: 호수 한 번("○○호 물·배관") · 진행 중 → "다음: 끝나면 [완료 보고]" · 완료 대기 → "[완료 확인]하면 끝납니다"', !dup && prog && /다음: 끝나면 \[완료 보고\]/.test(prog.t) && wait && /\[완료 확인\]하면 끝납니다/.test(wait.t), JSON.stringify(steps));
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close(); }
  rec('화면 오류 0', !errs.length, errs.slice(0, 2).join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `ui-pilot-fix: 실패 ${f}/${R.length}` : `ui-pilot-fix: 통과 ${R.length}/${R.length}`); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
