// 2026-12-07 시설 처리 대기 보강(대표 결정 ④) — DB 변경 없음
//   ① 야간 기록의 시설 건 → [시설에 수리 요청] 1번: 수리 업무가 생김(객실 · 분류 · 내용 자동, 입력 칸 0) · 야간 기록 문서는 그대로
//      열린 같은 건이 있으면 다시 만들지 않음 · 시설이 아닌 기록에는 단추 없음
//   ② 전체 화면(시설 부서장)에서 시설 업무를 보류로 바꿀 때도 이유(부품 대기 → 예정일)를 고름 · 줄에 "부품 대기 · 예정 MM/DD"
//   ③ 예정일이 지나면 기한 초과로 셈(계산 한 곳 Core.isOverdue) · 이력을 받지 못하면 화면에 밝힘
//   단순 화면(시설 일반 직원)의 보류 · 예정일은 ui-fieldsimple-fm.js가 본다. 시험 자료는 지어낸 값(seed)
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.createdAt || a.at || 0) - (b.createdAt || b.at || 0)), c);
const fid = (page, k) => page.evaluate(k2 => { const f = document.getElementById('nlForm'); return f ? 'nl' + k2 + '_' + f.dataset.tg : ''; }, k);
async function fill(page, vals) { for (const [k, v] of Object.entries(vals)) { const id = await fid(page, k); const el = page.locator('#' + id); const tag = await el.evaluate(e => e.tagName); if (tag === 'SELECT') await el.selectOption(v); else await el.fill(v); } }
async function until(page, read, ok, ms = 6000) { const t0 = Date.now(); for (;;) { const v = await read(page); if (ok(v) || Date.now() - t0 > ms) return v; await page.waitForTimeout(50); } }
const nlReady = page => until(page, p => p.evaluate(() => !!document.querySelector('.nl-head') && !!document.getElementById('nlForm')), Boolean);
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const fmBox = page => page.evaluate(() => { const b = document.querySelector('.nl-fm'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; return b ? { t: T(b), req: !!b.querySelector('[data-nl="fmreq"]'), open: !!b.querySelector('[data-open]'), h: Math.round((b.querySelector('button') || b).getBoundingClientRect().height) } : null; });
const errs = log => log.filter(x => /pageerror|^error/.test(x));
(async () => {
  const b = await chromium.launch();
  let taskId = '';
  { // ① 프론트 야간: 12/3 01:20 = 12/2 밤 근무
    const { ctx, page, log } = await open(b, { naOld: true, role: 'fo', time: '2026-12-03T01:20:00+09:00' });
    await go(page, 'nlog'); await nlReady(page);
    const room = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'), day = d['2026-12-03'] || d['2026-12-02'] || {}, ids = Object.keys(day.rooms || {}), cnt = {}; ids.forEach(i => { const n = i.split('-')[1]; cnt[n] = (cnt[n] || 0) + 1; }); const one = ids.find(i => cnt[i.split('-')[1]] === 1); return one ? { id: one, no: one.split('-')[1], b: one.split('-')[0] } : null; });
    rec('①-0 시험 자료: 한 동에만 있는 호수', !!room, room ? room.id : '없음');
    await page.click('[data-nl="kind-cp"]'); await page.waitForTimeout(300);
    await fill(page, { Room: room.no, Cat: '시설', Type: '수도/배관', Sev: '주의', Content: '온수가 미지근하다는 전화 010-1234-5678', Action: '객실에서 확인함' });
    await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(500);
    const I0 = await col(page, 'naIssue'), t0 = (await col(page, 'tasks')).length;
    let bx = await until(page, fmBox, v => !!v);
    rec('①-1 시설 기록을 펼치면 "시설 수리" 칸에 [시설에 수리 요청] 단추 1개(44px 이상)', bx && bx.req && !bx.open && /시설에 수리 요청/.test(bx.t) && bx.h >= 44, bx ? `${bx.t} · ${bx.h}px` : '칸 없음');
    await page.click('[data-nl="fmreq"]'); await page.waitForTimeout(700);
    const tk = (await col(page, 'tasks')).slice(t0), t = tk[0] || {}, toast = await toastT(page); taskId = t.id || '';
    rec('①-2 1번 누름 → 시설 수리 업무 1건(객실 · 동 · 분류 자동 · 보낸 부서 프론트) · 입력 칸 0', tk.length === 1 && t.toDept === 'FM' && t.kind === 'repair' && t.room === room.no && t.roomId === room.id && t.building === room.b && t.category === '수도/배관' && t.fromDept === 'FO' && t.status === '접수', JSON.stringify({ n: tk.length, to: t.toDept, kind: t.kind, room: t.room, rid: t.roomId, cat: t.category, st: t.status }));
    rec('①-3 제목 = 기록 내용(전화번호는 가려짐) · 설명에 "야간 기록 12/2"와 조치', /온수가 미지근하다는 전화/.test(t.title || '') && !/1234-5678/.test(t.title || '') && /야간 기록 12\/2/.test(t.detail || '') && /객실에서 확인함/.test(t.detail || ''), `${t.title} | ${t.detail}`);
    rec('①-4 누른 뒤 한 줄: 무엇이 됐고 어디에 뜨는지', /시설에 수리 요청했습니다/.test(toast) && /시설 화면에 바로 뜹니다/.test(toast), toast);
    const I1 = await col(page, 'naIssue');
    rec('①-5 야간 기록 문서는 그대로(수리 업무만 새로 생김)', JSON.stringify(I0) === JSON.stringify(I1), `기록 ${I0.length} → ${I1.length}`);
    bx = await fmBox(page);
    rec('①-6 단추 자리에 "수리 요청함 · 시설 확인 전" + [업무 보기] — 다시 누를 단추가 없음', bx && !bx.req && bx.open && /수리 요청함 · 시설 확인 전/.test(bx.t), bx ? bx.t : '칸 없음');
    await page.reload(); await page.waitForTimeout(900); await go(page, 'nlog'); await nlReady(page);
    await page.locator('.nl-row [data-nl="open"]').first().click(); await page.waitForTimeout(400);
    bx = await fmBox(page);
    rec('①-7 다시 열어도 같은 건으로 이어짐(같은 객실 · 같은 내용의 열린 수리 업무) · 업무 수 그대로', bx && !bx.req && /수리 요청함/.test(bx.t) && (await col(page, 'tasks')).length === t0 + 1, bx ? bx.t : '칸 없음');
    // 시설이 아닌 기록에는 단추가 없다
    await page.click('[data-nl="kind-re"]').catch(() => {}); await page.waitForTimeout(300);
    await fill(page, { Room: room.no, Type: '⑦ 이상값/오타', Ch: '아고다', Content: '금액 오타 확인', Amt: '50000' });
    await page.click('#nlForm button[type=submit]'); await page.waitForTimeout(500);
    const open2 = await page.evaluate(() => { const on = document.querySelector('.nl-row.on'); return on ? { fm: !!on.querySelector('.nl-fm'), t: on.textContent.replace(/\s+/g, ' ').slice(0, 60) } : null; });
    rec('①-8 시설이 아닌 기록(예약 오류)에는 수리 요청 칸이 없음', open2 && !open2.fm, open2 ? open2.t : '펼친 줄 없음');
    rec('①-9 서버 규칙 흉내에 걸린 저장 0 · 콘솔 오류 없음', !(await page.evaluate(() => (window.__guardViol || []).length)) && !errs(log).length, errs(log).slice(0, 2).join(' | ') || '없음');
    // ② 시설 부서장 전체 화면: 같은 저장소(같은 탭 묶음)에서 이어서
    const fm = await open(b, { naOld: true, role: 'fm', time: '2026-12-03T09:00:00+09:00', keep: ctx });
    const p2 = fm.page; await p2.waitForTimeout(500);
    const row = p2.locator(`.task[data-open="${taskId}"]`).first();
    rec('②-1 시설 화면에 그 수리 업무가 보임', await row.count() > 0, T(await row.textContent().catch(() => '')).slice(0, 80));
    await row.click(); await p2.waitForTimeout(500);
    const acts = await p2.evaluate(() => [...document.querySelectorAll('#dlg [data-act]')].map(e => e.dataset.act));
    if (acts.includes('진행 중')) { await p2.locator('#dlg [data-act="진행 중"]').first().click(); await p2.waitForTimeout(600); await p2.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await row.click(); await p2.waitForTimeout(500); }
    await p2.locator('#dlg [data-act="보류"]').first().click(); await p2.waitForTimeout(500);
    let sh = T(await p2.locator('#dlgBody').textContent().catch(() => '')), mid = (await col(p2, 'tasks')).find(x => x.id === taskId) || {};
    rec('②-2 전체 화면에서 [보류] → 이유 창(부품 대기 · 외부 업체 · 손님 있음 · 다음 근무) · 고르기 전에는 저장 안 됨', /부품 대기/.test(sh) && /외부 업체/.test(sh) && /손님 있음/.test(sh) && /다음 근무/.test(sh) && mid.status !== '보류', `${mid.status} | ${sh.slice(0, 80)}`);
    await p2.locator('#dlg [data-fmpick="hold"][data-code="part"]').click(); await p2.waitForTimeout(400);
    sh = T(await p2.locator('#dlgBody').textContent().catch(() => ''));
    rec('②-3 부품 대기 → 예정일 창(내일 · 모레 · 3일 뒤 · 1주 뒤 · 날짜 고르기 · 모름)', /예정일/.test(sh) && /내일/.test(sh) && /모레/.test(sh) && /1주 뒤/.test(sh) && /모름/.test(sh), sh.slice(0, 100));
    await p2.locator('#dlg [data-fmpick="eta"]').nth(1).click(); await p2.waitForTimeout(700);   // 모레 = 12/05
    const t2 = (await col(p2, 'tasks')).find(x => x.id === taskId) || {}, ev = (await col(p2, 'taskEvents')).filter(e => e.taskId === taskId), last = ev[ev.length - 1] || {};
    rec('②-4 누름 2번(이유 1 + 예정일 1) → 보류 · 이력에 이유 코드 · 예정일 · 누가(업무 문서에는 새 칸 없음)', t2.status === '보류' && last.hold === 'part' && last.eta === '2026-12-05' && !!last.by && !('eta' in t2) && !('hold' in t2), JSON.stringify({ st: t2.status, hold: last.hold, eta: last.eta, by: last.by }));
    await p2.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const c = document.querySelector('[data-filter="hold"]'); if (c) c.click(); }); await p2.waitForTimeout(500);
    const rowT = T(await p2.locator(`.task[data-open="${taskId}"]`).first().textContent().catch(() => ''));
    rec('②-5 보류 목록 줄에 "부품 대기 · 예정 12/05"', /부품 대기 · 예정 12\/05/.test(rowT), rowT.slice(0, 120));
    // ③ 기한 초과(계산 한 곳)
    const od = await p2.evaluate(id => { const C = window.OPS.Core, t = Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[id]), at = d => new Date(d + 'T10:00:00+09:00').getTime(); return [C.isOverdue(t, at('2026-12-04')), C.isOverdue(t, at('2026-12-05')), C.isOverdue(t, at('2026-12-06'))]; }, taskId);
    rec('③-1 예정일 전 · 당일은 기한 초과 아님 · 다음 날부터 기한 초과', od[0] === false && od[1] === false && od[2] === true, JSON.stringify(od));
    rec('③-2 서버 규칙 흉내에 걸린 저장 0 · 콘솔 오류 없음', !(await p2.evaluate(() => (window.__guardViol || []).length)) && !errs(fm.log).length, errs(fm.log).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`\n시설 처리 대기 보강: ${ok}/${R.length} 통과`); process.exit(ok === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
