// ERR-069 (2026-12-06 대표 지시): 청소·재실 표에서 고정 메모 쓰기 · 고치기 (테스트 데이터 · 12/2 수요일)
//   A. 프론트 재실 줄: 메모 없는 방은 "요청 입력"을 열면 "고정 메모 추가" → 줄 안에서 적고 저장 / 꼬리표(고정 메모 ✎)를 누르면 바로 고침
//      값은 객실 상세의 고정 규칙 상자와 같은 곳(한 곳 관리) · 키핑 목록에도 그대로 / 청소 방식이 있는 규칙은 메모만 바뀌고 방식 · 요일 · 기간은 그대로
//      메모만 등록한 방에서 다 지우고 저장 = 묻고 해제 / 닫기 = 저장 안 함 / 적는 중 화면이 다시 그려져도 유지 / 200자
//   B. 끝난 규칙 · 시작 전 규칙 / 퇴실 줄의 "고정 규칙 있음"은 객실 상세로 / 키핑 · 시설 화면에는 쓰는 단추 없음 · 관리자는 있음
//   C. 휴대폰 폭: 누르기 · 저장 단추가 화면 안 · 적던 글이 있으면 떠나기 전 물음
// 시험의 메모 글은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const base = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const RD = base.roomDays[D].rooms;
const stays = Object.keys(RD).filter(k => RD[k].stay === '연박' && k.startsWith('main')).sort();
const outs = Object.keys(RD).filter(k => (RD[k].stay === '퇴실' || RD[k].stay === '퇴실·입실') && k.startsWith('main')).sort();
const no = id => id.split('-')[1];
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = [];
const NM = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' };
const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
const mkCtx = async (b, seed, mobile) => { const ctx = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, hasTouch: !!mobile, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed); return ctx; };
const open = async (ctx, role) => { const p = await ctx.newPage(); p.dlg = []; p.say = true; p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => { p.dlg.push(d.type() + ': ' + d.message().slice(0, 80)); if (p.say) d.accept(); else d.dismiss(); });
  await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: NM[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600); return p; };
const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
const jsClick = async (p, sel) => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, sel); await p.waitForTimeout(350); };
const svc = async p => { await tab(p, 'svc'); await jsClick(p, '[data-svcb="main"]'); await p.evaluate(() => document.querySelectorAll('details.secd').forEach(d => { d.open = true; })); await p.waitForTimeout(150); };
// 재실 줄 · 퇴실 줄(호수로 찾는다)
const row = (p, id, sec = '#sv-stay') => p.locator(sec + ' .srow').filter({ has: p.locator('.sn', { hasText: new RegExp('(^|\\D)' + no(id) + '(\\D|$)') }) }).first();
const rules = p => p.evaluate(() => ((JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).cleanRules) || {});
const toastOf = p => p.evaluate(() => { const t = document.getElementById('opsToast'), a = document.getElementById('alert'); return ((t && t.textContent) || '') + ' | ' + ((a && a.style.display !== 'none' && a.textContent) || ''); });
const putRule = (p, id, e) => p.evaluate(async ([id, e]) => { const St = window.OPS.Store, patch = { [id]: Object.assign({ at: Date.now(), by: '시험' }, e) }; if (St.merge) await St.merge('property', 'cleanRules', patch); else { const cur = (await St.get('property', 'cleanRules')) || {}; delete cur.id; await St.set('property', 'cleanRules', Object.assign(cur, patch)); } }, [id, e]);
const M1 = '수건만 교체\n침구 주 1회';
// 2026-12-09 「재실 청소 요청」 목록을 없앰(대표 지시): 프론트 · 관리의 재실 "줄" = 청소표 호수를 눌러 연 방 창(.stepw — 꼬리표 · 요청 칸 · 고정 메모 칸이 여기). 퇴실 줄은 그대로 #sv-out
const C = require('./ui-common.js');
// 2026-12-20 대표 결정 378 = 가: 고정 메모 · 고정 청소 규칙은 객실 창이 아니라 청소표 표의 ✎ 창(그 줄 아래)에서 고친다 → "줄" = 그 ✎ 창
const rw = async (p, id) => {
  await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const on = await p.evaluate(id => !!document.querySelector(`#ctCard tbody[data-ctroom="${id}"] form[data-ctmemoform]`), id);
  if (!on) {
    if (!(await p.locator(`#ctCard tr[data-ctrow="${id}"]`).count())) { await jsClick(p, '[data-svgo="stay"]'); }
    await jsClick(p, `#ctCard tbody[data-ctroom="${id}"] [data-ctmemo="${id}"]`); await p.waitForTimeout(250);
  }
  return p.locator(`#ctCard tbody[data-ctroom="${id}"] tr.ctmedr`).filter({ has: p.locator('form[data-ctmemoform]') }).first();
};
const openReq = async (p, id) => { await rw(p, id); };   // 2026-12-20: 고정 메모 추가 단추는 요청 입력 칸이 아니라 ✎ 창에

(async () => {
  const b = await chromium.launch();
  const seed = JSON.parse(JSON.stringify(base)); seed.settings = { main: { stayPolicy: 'default', stayWin: '10:00~16:00' } };
  const [r1, r2, r3, r4, r5, r6] = stays;
  // ================= A. 프론트(데스크톱) =================
  {
    const ctx = await mkCtx(b, seed); const fo = await open(ctx, 'fo');
    await svc(fo);
    const a = (await rw(fo, r1));
    rec('A1 메모 없는 방(청소표 ✎ 창): 꼬리표 단추 · 입력 칸이 없음', await a.count() === 1 && !(await a.locator('.sh [data-fmemo]').count()) && !(await a.locator('.fmed').count()), `✎ 창 ${await a.count()}`);
    await openReq(fo, r1);
    const add = (await rw(fo, r1)).locator('.fmadd [data-fmemo="edit"]');
    rec('A2 ✎ 창에 "고정 메모 추가"가 보임', await add.count() === 1 && /고정 메모 추가/.test(await add.innerText()), await add.count() ? await add.innerText() : '없음');
    await add.click(); await fo.waitForTimeout(300);
    const ta = fo.locator(`[id="fm-${r1}"]`);
    const foc = await fo.evaluate(() => (document.activeElement || {}).id || '');
    rec('A3 누르면 줄 안에 입력 칸이 열리고 커서가 들어감(빈 칸 · 0 / 200자)', await ta.count() === 1 && await ta.inputValue() === '' && foc === 'fm-' + r1 && /^0 \/ 200자/.test(await fo.locator(`[id="fmc-${r1}"]`).innerText()), `커서 ${foc}`);
    // 빈 채로 저장 → 막고 알려 줌
    await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(400);
    rec('A4 빈 채로 저장하면 저장하지 않고 알려 줌', !(await rules(fo))[r1] && /메모를 적어 주십시오/.test(await toastOf(fo)) && await ta.count() === 1, await toastOf(fo));
    await ta.click(); await fo.keyboard.type(M1, { delay: 8 });
    rec('A5 글자 수가 치는 대로 바뀜', (await fo.locator(`[id="fmc-${r1}"]`).innerText()).startsWith(M1.length + ' / 200자'), await fo.locator(`[id="fmc-${r1}"]`).innerText());
    // 적는 중 화면이 다시 그려져도 유지
    await fo.evaluate(() => { document.querySelector('[data-svcb="main"]').click(); }); await fo.waitForTimeout(400);
    rec('A6 적는 중 화면이 다시 그려져도 적던 글 유지', await ta.count() === 1 && await ta.inputValue() === M1, JSON.stringify(await ta.count() ? await ta.inputValue() : null));
    await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e1 = (await rules(fo))[r1] || {};
    rec('A7 저장: "메모만" 규칙이 오늘부터 생김(줄바꿈 그대로) · 누가 정했는지 남음', e1.mode === 'memo' && e1.memo === M1 && e1.from === D && !e1.to && !e1.off && (e1.hist || []).length === 1 && /정함/.test(e1.hist[0].act), JSON.stringify({ mode: e1.mode, memo: e1.memo, from: e1.from, hist: (e1.hist || []).map(h => h.act) }));
    const chip = (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]');
    rec('A8 저장 뒤: 입력 칸이 닫히고 줄에 누를 수 있는 "고정 메모" 꼬리표 · 저장 알림', !(await fo.locator('.fmed').count()) && await chip.count() === 1 && /고정 메모/.test(await chip.innerText()) && /고정 메모 저장/.test(await toastOf(fo)), `${await chip.count() ? await chip.innerText() : '꼬리표 없음'} · ${await toastOf(fo)}`);
    // 한 곳 관리: 객실 상세 · 키핑 목록
    const box = await (await rw(fo, r1)).locator('.crule').innerText();
    rec('A9 ✎ 창의 고정 규칙 상자에 같은 메모(한 곳 관리)', /고정 메모\(청소는 평소대로\)/.test(box) && box.includes('수건만 교체') && box.includes('침구 주 1회'), box.replace(/\s+/g, ' ').slice(0, 120));
    const hctx = await mkCtx(b, seed); await hctx.addInitScript(v => { try { localStorage.setItem('opsFrame:v1:property', v); } catch (e) {} }, await fo.evaluate(() => localStorage.getItem('opsFrame:v1:property')));
    const hk = await open(hctx, 'hk'); await svc(hk);
    const hkTxt = await hk.locator('#view').innerText();
    rec('A10 키핑 목록에 메모가 보이고, 쓰는 단추는 없음', hkTxt.includes('수건만 교체') && !(await hk.locator('[data-fmemo]').count()) && !(await hk.locator('.fmed').count()), `단추 ${await hk.locator('[data-fmemo]').count()}`);
    await hctx.close();
    // 꼬리표를 눌러 고치기
    await svc(fo); await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    rec('A11 꼬리표를 누르면 지금 메모가 든 입력 칸이 열림', await ta.count() === 1 && await ta.inputValue() === M1 && await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').getAttribute('aria-expanded') === 'true', JSON.stringify(await ta.count() ? await ta.inputValue() : null));
    await ta.press('Control+End'); await fo.keyboard.type(' · 생수 2', { delay: 8 });
    await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e2 = (await rules(fo))[r1] || {};
    rec('A12 고쳐 저장: 메모만 바뀌고 시작일 · 방식 그대로 · 바꾼 기록 추가', e2.memo === M1 + ' · 생수 2' && e2.mode === 'memo' && e2.from === D && (e2.hist || []).length === 2 && /바꿈/.test(e2.hist[0].act), JSON.stringify({ memo: e2.memo, hist: (e2.hist || []).map(h => h.act) }));
    // 닫기 = 저장 안 함
    await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300); await ta.fill('저장하지 않을 글');
    await (await rw(fo, r1)).locator('.fmed [data-fmemo="cancel"]').click(); await fo.waitForTimeout(300);
    await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    rec('A13 닫기: 저장하지 않고, 다시 열면 저장된 메모', (await rules(fo))[r1].memo === M1 + ' · 생수 2' && await ta.inputValue() === M1 + ' · 생수 2', await ta.inputValue());
    // 꼬리표를 다시 누르면 닫힘
    await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    rec('A14 꼬리표를 다시 누르면 입력 칸이 닫힘', !(await fo.locator('.fmed').count()), `입력 칸 ${await fo.locator('.fmed').count()}`);
    // 200자
    await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    const ml = await ta.getAttribute('maxlength'); await ta.fill('가'.repeat(230));
    await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    rec('A15 200자까지만 저장', ml === '200' && ((await rules(fo))[r1].memo || '').length === 200, `칸 한도 ${ml} · 저장 ${((await rules(fo))[r1].memo || '').length}자`);
    // 메모만 등록한 방: 다 지우고 저장 → 물음. 아니오 = 그대로
    await (await rw(fo, r1)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    fo.say = false; fo.dlg.length = 0; await ta.fill(''); await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(500);
    const keptOn = !(await rules(fo))[r1].off && await fo.locator('.fmed').count() === 1;
    rec('A16 메모만 등록한 방에서 다 지우고 저장: 해제할지 묻고, 아니오면 그대로', fo.dlg.length === 1 && /고정 메모를 지울까요/.test(fo.dlg[0]) && keptOn, fo.dlg.join(' / '));
    fo.say = true; fo.dlg.length = 0; await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e3 = (await rules(fo))[r1] || {};
    rec('A17 예 = 고정 메모 해제(기록은 남음) · 줄의 꼬리표 사라짐', e3.off === true && /해제/.test((e3.hist || [{}])[0].act || '') && !(await (await rw(fo, r1)).locator('.sh [data-fmemo]').count()) && /고정 메모 해제/.test(await toastOf(fo)), JSON.stringify({ off: e3.off, hist: (e3.hist || []).map(h => h.act) }));
    // 해제한 방에 다시 적기 = 새 "메모만" 규칙
    await openReq(fo, r1);
    await (await rw(fo, r1)).locator('.fmadd [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    const empty0 = await ta.inputValue(); await ta.fill('다시 적은 메모'); await (await rw(fo, r1)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e4 = (await rules(fo))[r1] || {};
    rec('A18 해제한 방에 다시 적기: 빈 칸에서 시작 · 새 고정 메모로 저장', empty0 === '' && !e4.off && e4.mode === 'memo' && e4.memo === '다시 적은 메모' && e4.from === D, JSON.stringify({ off: e4.off, memo: e4.memo, from: e4.from }));
    // 청소 방식이 있는 규칙: 메모만 바뀌고 방식 · 요일 · 점검 · 기간은 그대로
    await putRule(fo, r2, { mode: 'days', days: [3, 5], chk7: false, memo: '원래 메모', from: '2026-12-01', to: '2026-12-20' });
    await fo.reload(); await fo.waitForTimeout(700); await svc(fo);
    const c2 = (await rw(fo, r2)).locator('.sh [data-fmemo="edit"]');
    const c2t = await c2.count() ? await c2.innerText() : '';
    await c2.click(); await fo.waitForTimeout(300);
    const ta2 = fo.locator(`[id="fm-${r2}"]`), v2 = await ta2.inputValue();
    await ta2.fill('바꾼 메모'); await (await rw(fo, r2)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e5 = (await rules(fo))[r2] || {};
    rec('A19 요일 규칙 줄: 꼬리표 "고정: …"을 눌러 메모만 바꿈 — 방식 · 요일 · 점검 제외 · 기간 그대로', /^고정: /.test(c2t) && v2 === '원래 메모' && e5.memo === '바꾼 메모' && e5.mode === 'days' && JSON.stringify(e5.days) === '[3,5]' && e5.chk7 === false && e5.from === '2026-12-01' && e5.to === '2026-12-20' && !e5.off, JSON.stringify({ chip: c2t, memo: e5.memo, mode: e5.mode, days: e5.days, chk7: e5.chk7, from: e5.from, to: e5.to }));
    // 청소 방식이 있는 규칙에서 메모를 비우면: 묻지 않고 메모만 비움(규칙 유지)
    fo.dlg.length = 0; await (await rw(fo, r2)).locator('.sh [data-fmemo="edit"]').click(); await fo.waitForTimeout(300); await ta2.fill('');
    await (await rw(fo, r2)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e6 = (await rules(fo))[r2] || {};
    rec('A20 요일 규칙 줄에서 메모를 비우고 저장: 묻지 않고 메모만 비움 · 규칙은 유지', fo.dlg.length === 0 && e6.memo === '' && e6.mode === 'days' && !e6.off && await (await rw(fo, r2)).locator('.sh [data-fmemo="edit"]').count() === 1, JSON.stringify({ dlg: fo.dlg.length, memo: e6.memo, off: e6.off }));
    // ================= B. 끝난 규칙 · 시작 전 규칙 · 퇴실 줄 · 권한 =================
    await putRule(fo, r3, { mode: 'daily', days: [], chk7: true, memo: '끝난 규칙의 메모', from: '2026-11-01', to: '2026-11-30' });
    await putRule(fo, r4, { mode: 'days', days: [1], chk7: true, memo: '', from: '2026-12-10', to: '' });
    if (outs[0]) await putRule(fo, outs[0], { mode: 'memo', days: [], chk7: true, memo: '퇴실 방 메모', from: '2026-12-01', to: '' });
    await fo.reload(); await fo.waitForTimeout(700); await svc(fo);
    rec('B1 끝난 규칙 · 시작 전 규칙의 줄에는 꼬리표가 없음', !(await (await rw(fo, r3)).locator('.sh [data-fmemo]').count()) && !(await (await rw(fo, r4)).locator('.sh [data-fmemo]').count()), '');
    await openReq(fo, r3); await (await rw(fo, r3)).locator('.fmadd [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    const ta3 = fo.locator(`[id="fm-${r3}"]`), v3 = await ta3.inputValue(); await ta3.fill('새로 적은 메모'); await (await rw(fo, r3)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e7 = (await rules(fo))[r3] || {};
    rec('B2 끝난 규칙의 방: 빈 칸에서 시작 · 오늘부터 "메모만" 규칙으로 새로 저장(끝난 날짜를 이어 쓰지 않음)', v3 === '' && e7.mode === 'memo' && e7.memo === '새로 적은 메모' && e7.from === D && !e7.to && !e7.off, JSON.stringify({ v3, mode: e7.mode, from: e7.from, to: e7.to }));
    await openReq(fo, r4); await (await rw(fo, r4)).locator('.fmadd [data-fmemo="edit"]').click(); await fo.waitForTimeout(300);
    const ta4 = fo.locator(`[id="fm-${r4}"]`), what4 = await (await rw(fo, r4)).locator('.fmed b').innerText(); await ta4.fill('시작 전 메모'); await (await rw(fo, r4)).locator('.fmed button[type=submit]').click(); await fo.waitForTimeout(600);
    const e8 = (await rules(fo))[r4] || {};
    rec('B3 시작 전 규칙의 방: 규칙(요일 · 시작일)은 그대로 두고 메모만 저장 · 아직 적용 전이라고 알려 줌', /12\/10부터/.test(what4) && e8.mode === 'days' && JSON.stringify(e8.days) === '[1]' && e8.from === '2026-12-10' && e8.memo === '시작 전 메모' && /적용되지 않는 기간/.test(await toastOf(fo)), `${what4.replace(/\s+/g, ' ').slice(0, 70)} · ${await toastOf(fo)}`);
    await fo.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
    if (outs[0]) {
      await fo.locator(`#ctCard tbody[data-ctroom="${outs[0]}"] .ctmb`).click(); await fo.waitForTimeout(300);   // 603: [⋯] → [고정 규칙 보기]
      const oc = fo.locator(`#ctCard tbody[data-ctroom="${outs[0]}"] .ctedb button[data-ctmemo]`);   // 2026-12-12 통일 2단계: 프론트 퇴실 줄 = 청소표 표 줄 · 2026-12-20 378: 누르면 ✎ 창
      const n = await oc.count(); if (n) { await oc.click(); await fo.waitForTimeout(400); }
      rec('B4 퇴실 줄의 "고정 규칙 있음"을 누르면 청소표 ✎ 창(해제하는 자리)이 열림', n === 1 && (await fo.locator(`#ctCard tbody[data-ctroom="${outs[0]}"] .ctmedr .crule`).innerText()).includes('퇴실 방 메모'), '');
      await fo.evaluate(() => document.getElementById('dlg').close());
    } else console.log('[NOTE] B4 건너뜀 — 시험 자료에 본관 퇴실 객실이 없음');
    // 권한: 시설(보기만) · 관리자
    const prop = await fo.evaluate(() => localStorage.getItem('opsFrame:v1:property'));
    for (const [role, want] of [['fm', 0], ['mg', 1]]) {
      const c2x = await mkCtx(b, seed); await c2x.addInitScript(v => { try { localStorage.setItem('opsFrame:v1:property', v); } catch (e) {} }, prop);
      const p2 = await open(c2x, role); await svc(p2);
      const nb = role === 'fm' ? await p2.locator('#view [data-fmemo], #sv-stay [data-fmemo]').count() : (await openReq(p2, r3), await p2.locator('#ctCard .ctmedr [data-fmemo]').count());
      rec(`B5 ${NM[role]} 화면: 고정 메모 쓰는 단추 ${want ? '있음' : '없음'}`, want ? nb > 0 : nb === 0, `단추 ${nb}`);
      if (want) {
        await (await rw(p2, r3)).locator('.sh [data-fmemo="edit"]').click(); await p2.waitForTimeout(300);
        await p2.locator(`[id="fm-${r3}"]`).fill('관리자가 고친 메모'); await (await rw(p2, r3)).locator('.fmed button[type=submit]').click(); await p2.waitForTimeout(600);
        rec('B6 관리자도 줄에서 고쳐 저장', ((await rules(p2))[r3] || {}).memo === '관리자가 고친 메모', ((await rules(p2))[r3] || {}).memo);
      }
      await c2x.close();
    }
    // 권한 밖 계정이 누름을 흉내 내도(단추가 없는데 저장 요청) 저장되지 않음
    {
      const c3 = await mkCtx(b, seed); await c3.addInitScript(v => { try { localStorage.setItem('opsFrame:v1:property', v); } catch (e) {} }, prop);
      const p3 = await open(c3, 'hk'); await svc(p3);
      const before = JSON.stringify(await rules(p3));
      await p3.evaluate(id => { const f = document.createElement('form'); f.dataset.fmform = id; f.innerHTML = '<textarea>몰래 적는 글</textarea><button type="submit">x</button>'; document.getElementById('view').appendChild(f); f.querySelector('button').click(); }, r5);
      await p3.waitForTimeout(500);
      rec('B7 키핑 계정에서 저장 요청을 흉내 내도 저장되지 않음', JSON.stringify(await rules(p3)) === before, await toastOf(p3));
      await c3.close();
    }
    await ctx.close();
  }
  // ================= C. 휴대폰 폭 =================
  {
    const ctx = await mkCtx(b, seed, true); const fo = await open(ctx, 'fo');
    await putRule(fo, r5, { mode: 'memo', days: [], chk7: true, memo: '휴대폰 메모', from: '2026-12-01', to: '' });
    await fo.reload(); await fo.waitForTimeout(700); await svc(fo);
    const chip = (await rw(fo, r5)).locator('.sh [data-fmemo="edit"]'); await chip.scrollIntoViewIfNeeded();
    const cb = await chip.boundingBox();
    await chip.tap(); await fo.waitForTimeout(400);
    const ta = fo.locator(`[id="fm-${r5}"]`);
    rec('C1 휴대폰: 꼬리표가 누를 만한 크기(높이 28 이상)이고, 누르면 입력 칸이 열림', !!cb && cb.height >= 28 && await ta.count() === 1 && await ta.inputValue() === '휴대폰 메모', JSON.stringify(cb));
    await ta.tap(); await fo.keyboard.press('Control+End'); await fo.keyboard.type('\n둘째 줄', { delay: 8 });
    const sb = (await rw(fo, r5)).locator('.fmed button[type=submit]'); await sb.scrollIntoViewIfNeeded();
    const g = await fo.evaluate(id => { const f = document.querySelector('form[data-fmform="' + id + '"]'), b2 = f.querySelector('button[type=submit]'), r = b2.getBoundingClientRect(), t = f.querySelector('textarea').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, top: e === b2 || b2.contains(e), taW: Math.round(t.width), vw: innerWidth, over: document.documentElement.scrollWidth > innerWidth + 1, font: parseFloat(getComputedStyle(f.querySelector('textarea')).fontSize) }; }, r5);
    rec('C2 휴대폰: 저장 단추가 화면 안 · 가려지지 않음 · 입력 칸이 폭에 맞음(옆으로 넘치지 않음) · 글자 16px(누를 때 화면이 확대되지 않음)', g.inView && g.top && !g.over && g.taW > 250 && g.taW <= g.vw && g.font >= 16, JSON.stringify(g));
    // 적던 글이 있으면 떠나기 전 물음(ERR-068 ②와 같은 장치)
    fo.dlg.length = 0; await fo.reload(); await fo.waitForTimeout(700);
    rec('C3 적던 글이 있는 채 새로고침하면 떠나기 전 물음', fo.dlg.some(x => /^beforeunload/.test(x)), fo.dlg.join(' / ') || '물음 없음');
    await svc(fo); await (await rw(fo, r5)).locator('.sh [data-fmemo="edit"]').tap(); await fo.waitForTimeout(400);
    await ta.tap(); await fo.keyboard.press('Control+End'); await fo.keyboard.type('\n둘째 줄', { delay: 8 });
    await (await rw(fo, r5)).locator('.fmed button[type=submit]').tap(); await fo.waitForTimeout(600);
    rec('C4 휴대폰: 저장됨(줄바꿈 그대로)', ((await rules(fo))[r5] || {}).memo === '휴대폰 메모\n둘째 줄', JSON.stringify(((await rules(fo))[r5] || {}).memo));
    fo.dlg.length = 0; await fo.reload(); await fo.waitForTimeout(700);
    rec('C5 저장한 뒤 새로고침은 묻지 않음', !fo.dlg.length, fo.dlg.join(' / ') || '물음 없음');
    await ctx.close();
  }
  await b.close();
  rec('Z 화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  const fail = R.filter(x => !x).length;
  console.log(`\n== ui-fmemo: ${R.length - fail}/${R.length} 통과 ==`);
  console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
