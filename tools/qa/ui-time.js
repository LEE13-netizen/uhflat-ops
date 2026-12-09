// 시간 입력 시험 (2026-12-05 대표 결정 · 테스트 데이터 · 12/2)
//   · 숫자로 바로 치기: "1430" → 14:30 · "930" → 09:30 · "14" → 14:00(24시간제). 분은 쳐 넣은 그대로(30분 단위 제한 없음)
//   · 시·분 직접 고르기도 그대로(둘 다 됨) · "빠른 선택" 단추는 없음
//   · 틀린 값(25:00 · 14:75 · 글자)은 칸 옆에 바로 알리고 저장을 막음(그 칸을 쓰는 단추만)
//   · 저장 값 형식 "HH:MM" 그대로 · 이미 저장된 값은 그대로 보임 · "복귀 모름"(20:00) 유지 · 되돌리기
//   · 재실 요청(외출 · 복귀) · 레이트 · 우선 준비 · 여러 실 한꺼번에 · 객실 상세 · 설정 · 불출 기한 등 시간 칸 전부 같은 방식
const { open, chromium, go, setTime, typeTime } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const DAY = '2026-12-02';
const svcDoc = (page, id) => page.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || null, DAY + '__' + id);
const toastOf = page => page.evaluate(() => { const t = document.getElementById('opsToast'); return t ? { on: /\bon\b/.test(t.className), text: t.textContent } : { on: false, text: '' }; });
// 시간 칸 하나의 지금 모습: 숨긴 값 · 숫자 칸 글자 · 고르기 칸 · 틀림 표시 · 알림 글
const look = (page, id) => page.evaluate(k => { const i = document.getElementById(k), w = i && i.nextElementSibling; if (!w || !w.classList.contains('tpkw')) return null; const e = w.querySelector('.tpke'), t = w.querySelector('.tpkt');
  return { v: i.value, type: i.type, t: t.value, h: w.querySelector('.tpkh').value, m: w.querySelector('.tpkm').value, mo: [...w.querySelector('.tpkm').options].map(o => o.value).join(','), bad: w.classList.contains('bad'), err: e.hidden ? '' : e.textContent, im: t.getAttribute('inputmode'), ph: t.placeholder, fs: parseFloat(getComputedStyle(t).fontSize), foc: document.activeElement === t }; }, id);
const openEdit = async (page, id) => { if (!(await page.locator(`[id="rf-${id}"]`).count())) { await page.evaluate(k => document.querySelector(`#sv-stay [data-svc="edit"][data-id="${k}"]`).click(), id); await page.waitForTimeout(300); } };
const save = async (page, id) => { await page.locator(`.sedit [data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(500); };

(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo', time: DAY + 'T08:30:00+09:00' });
  await go(page, 'svc'); await page.waitForTimeout(500);
  const [A, B] = await page.evaluate(() => [...document.querySelectorAll('#sv-stay .srow')].filter(r => { const e = r.querySelector('[data-svc="edit"]'); return e && /요청 입력/.test(e.textContent); }).slice(0, 2).map(r => r.querySelector('[data-svc="edit"]').dataset.id));
  await openEdit(page, A);
  const rf = 'rf-' + A, rt = 'rt-' + A;

  // ---------- 1. 칸 모양 ----------
  const w0 = await look(page, rf);
  const cnt = await page.evaluate(() => ({ native: document.querySelectorAll('input[type=time]').length, pre: document.querySelectorAll('[data-tpre], .tpre').length, txt: document.querySelectorAll('.sedit .tpkw .tpkt').length, sel: document.querySelectorAll('.sedit .tpkw select').length, quick: /빠른 선택/.test(document.querySelector('.sedit').textContent) }));
  rec('1-1 시간 칸 = 숫자 칸 하나 + 시·분 고르기 두 칸(브라우저 시간 칸 없음) · 숫자 키패드(inputmode=numeric)', !!w0 && w0.type === 'hidden' && cnt.native === 0 && cnt.txt === 2 && cnt.sel === 4 && w0.im === 'numeric' && /1430/.test(w0.ph), JSON.stringify(cnt) + ' ' + (w0 && w0.im));
  rec('1-2 "빠른 선택" 단추가 없음', cnt.pre === 0 && !cnt.quick, `빠른 선택 단추 ${cnt.pre}개`);
  rec('1-3 고르기 칸의 분은 10분 단위(00~50)', w0.mo === '00,10,20,30,40,50', w0.mo);

  // ---------- 2. 숫자로 치기: 변환 규칙 ----------
  const conv = [['1430', '14:30'], ['930', '09:30'], ['14', '14:00'], ['9', '09:00'], ['0005', '00:05'], ['2359', '23:59'], ['14:05', '14:05'], ['7:5', '07:05'], ['14시 30분', '14:30'], ['1447', '14:47']];
  const got = [];
  for (const [raw, want] of conv) { await typeTime(page, rf, raw); const x = await look(page, rf); got.push({ raw, want, v: x.v, t: x.t, ok: x.v === want && x.t === want && !x.bad && x.h === want.slice(0, 2) && x.m === want.slice(3) }); }
  rec('2-1 "1430" → 14:30 · "930" → 09:30 · "14" → 14:00 · 24시간제 · 칸을 떠나면 "HH:MM"으로 고쳐 적힘 · 고르기 칸도 같은 값', got.every(x => x.ok), got.map(x => `${x.raw}→${x.v}${x.ok ? '' : '(틀림: 칸 "' + x.t + '")'}`).join(' · '));
  const odd = await look(page, rf);
  rec('2-2 30분 단위 제한 없음: 쳐 넣은 분(47분)이 그대로 · 고르기 칸에도 그 분이 생김', odd.v === '14:47' && odd.m === '47' && /47/.test(odd.mo), `${odd.v} · 분 칸 ${odd.mo}`);

  // ---------- 3. 틀린 값 ----------
  await typeTime(page, rf, '2500'); const b1 = await look(page, rf);
  rec('3-1 "2500": 칸 옆에 바로 알림(25시는 없음) · 값은 비움', b1.bad && /25시는 없습니다/.test(b1.err) && b1.v === '' && b1.t === '2500', `${b1.err} · 값 "${b1.v}"`);
  await typeTime(page, rf, '1475'); const b2 = await look(page, rf);
  rec('3-2 "1475": 칸 옆에 바로 알림(75분은 없음)', b2.bad && /75분은 없습니다/.test(b2.err) && b2.v === '', b2.err);
  await typeTime(page, rf, '24'); const b24 = await look(page, rf);
  await typeTime(page, rf, '오후2'); const b3 = await look(page, rf);
  rec('3-3 "24" · 글자("오후2")도 알림', b24.bad && /24시는 없습니다/.test(b24.err) && b3.bad && /숫자로/.test(b3.err), `${b24.err} / ${b3.err}`);
  // 틀린 채로 저장 → 막힘
  await typeTime(page, rf, '2500'); await typeTime(page, rt, '1500');
  await page.locator(`.sedit [data-svc="req"][data-id="${A}"]`).click(); await page.waitForTimeout(400);
  const t3 = await toastOf(page), d3 = await svcDoc(page, A), f3 = await look(page, rf);
  rec('3-4 틀린 시각이 있으면 저장되지 않음 · 화면 아래 안내 · 그 칸으로 커서', !(d3 && d3.reply) && /시각을 다시 확인/.test(t3.text) && f3.foc && f3.bad, `저장 ${!!(d3 && d3.reply)} · "${t3.text.slice(0, 50)}" · 커서 ${f3.foc}`);
  // 치는 중에는 조용히(두 글자 "25"는 "259"가 될 수 있음) → 다 치면 맞는 값
  await typeTime(page, rf, '25', false); const m1 = await look(page, rf);
  await page.locator(`[id="${rf}-t"]`).pressSequentially('9'); const m2 = await look(page, rf);
  rec('3-5 치는 중("25")에는 알림을 띄우지 않고 값만 비워 둠 → "259"가 되면 02:59', m1.v === '' && m1.err === '' && m2.v === '02:59' && !m2.bad, `"25": 값 "${m1.v}" 알림 "${m1.err}" → "259": ${m2.v}`);
  // 닫기 같은 다른 단추는 막지 않음
  await typeTime(page, rf, '2500');
  await page.locator(`.sedit [data-svc="close"][data-id="${A}"]`).click(); await page.waitForTimeout(300);
  rec('3-6 틀린 값이 있어도 "닫기"는 됨(저장만 막음)', (await page.locator(`[id="${rf}"]`).count()) === 0, '입력 칸 닫힘');

  // ---------- 4. 저장 · 기존 값 표시 · 고르기 · 되돌리기 ----------
  await openEdit(page, A);
  await typeTime(page, rf, '1015'); await typeTime(page, rt, '1445');
  await save(page, A);
  const d4 = await svcDoc(page, A);
  rec('4-1 숫자로 친 값 저장: 저장 형식 "HH:MM" 그대로(10:15~14:45)', !!(d4 && d4.reply) && d4.reply.from === '10:15' && d4.reply.to === '14:45' && d4.reply.window === '10:15~14:45', JSON.stringify(d4 && d4.reply && { from: d4.reply.from, to: d4.reply.to, w: d4.reply.window }));
  await openEdit(page, A);
  const e4 = await look(page, rf), e4t = await look(page, rt);
  rec('4-2 다시 열면 저장된 값이 그대로(숫자 칸 · 고르기 칸)', e4.t === '10:15' && e4.h === '10' && e4.m === '15' && e4t.t === '14:45' && e4t.m === '45', `${e4.t}(${e4.h}시 ${e4.m}분) ~ ${e4t.t}`);
  await setTime(page, rf, '11:30'); const s4 = await look(page, rf);
  rec('4-3 시·분을 직접 골라도 됨: 고르면 숫자 칸에도 같은 값', s4.v === '11:30' && s4.t === '11:30' && !s4.bad, `${s4.v} · 숫자 칸 "${s4.t}"`);
  await typeTime(page, rt, '2500'); await setTime(page, rt, '16:00'); const s5 = await look(page, rt);
  rec('4-4 틀린 값을 친 뒤 고르기로 바로잡으면 알림이 사라짐', s5.v === '16:00' && !s5.bad && s5.err === '' && s5.t === '16:00', JSON.stringify({ v: s5.v, bad: s5.bad }));
  await save(page, A);
  const d5 = await svcDoc(page, A);
  rec('4-5 고른 값 저장(11:30~16:00)', !!(d5 && d5.reply) && d5.reply.window === '11:30~16:00', d5 && d5.reply && d5.reply.window);
  // 되돌리기 ① 저장하지 않고 닫으면 저장된 값 그대로 ② 앞의 값을 다시 쳐서 저장 ③ "지우기"로 요청을 없앰
  await openEdit(page, A);
  await typeTime(page, rf, '0700'); await typeTime(page, rt, '0800');
  await page.locator(`.sedit [data-svc="close"][data-id="${A}"]`).click(); await page.waitForTimeout(300);
  const d6 = await svcDoc(page, A);
  await openEdit(page, A); const e6 = await look(page, rf), e6t = await look(page, rt);
  rec('4-6 되돌리기 ①: 시간을 고쳐 치고 저장하지 않고 닫으면 저장된 값 그대로 · 다시 열면 저장된 값이 보임', d6.reply.window === '11:30~16:00' && e6.t === '11:30' && e6t.t === '16:00', `저장 값 ${d6.reply.window} · 다시 연 칸 ${e6.t}~${e6t.t}`);
  await typeTime(page, rf, '1015'); await typeTime(page, rt, '1445'); await save(page, A);
  const d7 = await svcDoc(page, A);
  rec('4-7 되돌리기 ②: 앞의 값(10:15~14:45)을 다시 쳐서 저장하면 그 값으로', !!(d7 && d7.reply) && d7.reply.window === '10:15~14:45', d7 && d7.reply && d7.reply.window);
  await openEdit(page, A);
  const clr = page.locator(`.sedit [data-svc="clear"][data-id="${A}"]`), hasClr = await clr.count();
  if (hasClr) { await clr.click(); await page.waitForTimeout(500); }
  const d8 = await svcDoc(page, A);
  await openEdit(page, A); const e8 = await look(page, rf);
  rec('4-8 되돌리기 ③: "지우기"를 누르면 저장한 시간이 없어지고, 다시 열면 틀림 표시 없이 빈 칸', hasClr > 0 && !(d8 && d8.reply && d8.reply.window) && !!e8 && !e8.bad, `지우기 단추 ${hasClr} · 저장 값 ${JSON.stringify(d8 && d8.reply && d8.reply.window || '')} · 칸 "${e8 && e8.t}"`);
  await page.locator(`.sedit [data-svc="close"][data-id="${A}"]`).click(); await page.waitForTimeout(200);

  // ---------- 5. 복귀 모름 · 다시 그려져도 유지 ----------
  await openEdit(page, B);
  await typeTime(page, 'rf-' + B, '1040'); await page.check('#rn-' + B); await page.waitForTimeout(200);
  const n1 = await look(page, 'rt-' + B);
  rec('5-1 "복귀 모름": 복귀 예정 시각 20:00(숫자 칸 · 고르기 칸 모두)', n1.v === '20:00' && n1.t === '20:00' && n1.h === '20', JSON.stringify({ v: n1.v, t: n1.t }));
  await typeTime(page, 'rt-' + B, '1810'); const n2 = await page.isChecked('#rn-' + B);
  rec('5-2 복귀 예정 시각을 숫자로 치면 "복귀 모름"이 풀림', n2 === false && (await look(page, 'rt-' + B)).v === '18:10', `복귀 모름 ${n2}`);
  await typeTime(page, 'rt-' + B, '19', false);   // 치는 중(칸에 커서가 있는 채로) 화면이 다시 그려짐
  await page.evaluate(() => { document.querySelector('[data-tab="svc"]').click(); }); await page.waitForTimeout(400);
  const k1 = await look(page, 'rt-' + B), k0 = await look(page, 'rf-' + B);
  rec('5-3 치는 중 화면이 다시 그려져도 친 글자 · 커서 · 다른 칸 값 유지', !!k1 && k1.t === '19' && k1.v === '19:00' && k1.foc && k0.v === '10:40' && k0.t === '10:40', JSON.stringify({ rt: k1 && k1.t, v: k1 && k1.v, foc: k1 && k1.foc, rf: k0 && k0.v }));
  await typeTime(page, 'rt-' + B, '2590');
  await page.evaluate(() => { document.querySelector('[data-tab="svc"]').click(); }); await page.waitForTimeout(400);
  const k2 = await look(page, 'rt-' + B);
  rec('5-4 틀린 값 알림도 다시 그려진 뒤 그대로', !!k2 && k2.bad && k2.t === '2590' && /25시는 없습니다/.test(k2.err), JSON.stringify({ t: k2 && k2.t, err: k2 && k2.err }));
  await page.locator(`.sedit [data-svc="close"][data-id="${B}"]`).click(); await page.waitForTimeout(200);

  // ---------- 6. 다른 시간 칸도 같은 방식 ----------
  // 6-1 퇴실 줄: 레이트 · 우선 준비(입실)
  const O = await page.evaluate(() => { const r = [...document.querySelectorAll('#sv-out .srow')].find(x => x.querySelector('[data-svc="edit"]')); return r ? r.querySelector('[data-svc="edit"]').dataset.id : ''; });
  await page.evaluate(k => document.querySelector(`#sv-out [data-svc="edit"][data-id="${k}"]`).click(), O); await page.waitForTimeout(300);
  const o0 = await look(page, 'lt-' + O), p0 = await look(page, 'pt-' + O);
  await typeTime(page, 'lt-' + O, '2460'); await typeTime(page, 'pt-' + O, '1345');
  await page.locator(`.sedit [data-svc="late"][data-id="${O}"]`).click(); await page.waitForTimeout(400);
  const dl = await svcDoc(page, O), tl = await toastOf(page);
  rec('6-1 퇴실 줄의 레이트 · 입실 칸도 숫자 칸 + 고르기 · 틀린 레이트 시각은 저장되지 않음', !!o0 && !!p0 && o0.im === 'numeric' && !(dl && dl.late) && /시각을 다시 확인/.test(tl.text), `레이트 저장 ${!!(dl && dl.late)} · "${tl.text.slice(0, 40)}"`);
  await page.locator(`.sedit [data-svc="prio"][data-id="${O}"]`).click(); await page.waitForTimeout(500);
  const dp = await svcDoc(page, O);
  rec('6-2 레이트 칸이 틀려도 다른 칸을 쓰는 "우선 준비"는 저장됨(13:45) — 그 칸을 쓰는 단추만 막음', !!(dp && dp.prio) && dp.prio.time === '13:45' && !dp.late, JSON.stringify(dp && dp.prio && { time: dp.prio.time }));
  if (!(await page.locator(`[id="lt-${O}"]`).count())) { await page.evaluate(k => document.querySelector(`#sv-out [data-svc="edit"][data-id="${k}"]`).click(), O); await page.waitForTimeout(300); }
  await typeTime(page, 'lt-' + O, '1320'); await page.locator(`.sedit [data-svc="late"][data-id="${O}"]`).click(); await page.waitForTimeout(500);
  const dl2 = await svcDoc(page, O);
  rec('6-3 레이트를 "1320"으로 치면 13:20으로 저장', !!(dl2 && dl2.late) && dl2.late.time === '13:20', JSON.stringify(dl2 && dl2.late && { time: dl2.late.time }));
  // 6-4 여러 실 한꺼번에
  await page.evaluate(() => { const e = document.querySelector('[data-bulk="on"]'); if (e) e.click(); }); await page.waitForTimeout(300);
  const bk = await look(page, 'bkF'), bkPre = await page.evaluate(() => document.querySelectorAll('.bulkbar [data-tpre], .bulkbar .tpre').length);
  await page.evaluate(() => { const c = document.querySelector("#sv-stay .srow input.bkc"); if (c) c.click(); }); await page.waitForTimeout(200);
  await typeTime(page, 'bkF', '2700'); await typeTime(page, 'bkT', '1500');
  const before = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')).length);
  await page.evaluate(() => { const e = document.querySelector('.bulkbar [data-bulk="req"]'); if (e && !e.disabled) e.click(); }); await page.waitForTimeout(400);
  const after = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')).length), tb = await toastOf(page), bk2 = await look(page, 'bkF');
  rec('6-4 여러 실 한꺼번에 입력 줄도 같은 칸 · 빠른 선택 없음 · 틀린 시각이면 저장되지 않음', !!bk && bk.im === 'numeric' && bkPre === 0 && after === before && !!bk2 && bk2.bad, `빠른 선택 ${bkPre} · 저장된 방 수 ${before}→${after} · 틀림 표시 ${!!(bk2 && bk2.bad)} · 칸 ${JSON.stringify(bk && { im: bk.im, v: bk.v })} · "${tb.text.slice(0, 40)}"`);
  await page.evaluate(() => { const e = document.querySelector('[data-bulk="off"]'); if (e) e.click(); }); await page.waitForTimeout(200);
  // 6-5 객실 상세(현황판 칸 → 우선 준비)
  await go(page, 'board'); await page.waitForTimeout(400);
  const P = await page.evaluate(k => { const e = [...document.querySelectorAll('.bsec .rt')].find(t => t.querySelector('.kd.out') && t.dataset.room !== k && /퇴실 전/.test(t.textContent)); return e ? e.dataset.room : ''; }, O);
  await page.evaluate(k => document.querySelector('.rt[data-room="' + k + '"]').click(), P); await page.waitForTimeout(400);
  const dlgN = await page.evaluate(() => ({ lt: document.querySelectorAll('#dlg .lt .tpkw .tpkt').length, native: document.querySelectorAll('#dlg input[type=time]').length }));
  const pr = page.locator('#dlg .lt').last(), pt = pr.locator('.tpkt');
  const ptNow = () => page.evaluate(() => { const t = [...document.querySelectorAll('#dlg .lt .tpkt')].pop(); return t ? { t: t.value, foc: document.activeElement === t, bad: t.parentNode.classList.contains('bad') } : null; });
  await pt.click(); await pt.pressSequentially('2630'); await pt.evaluate(e => e.blur()); await page.waitForTimeout(150);
  await pr.locator('button[data-svc="prio"]').click(); await page.waitForTimeout(400);
  const dq1 = await svcDoc(page, P), tq1 = await toastOf(page);
  // 6-5b 2026-12-08: 틀린 시각 안내("시각을 다시 확인…")는 3.5초 뒤 사라지면서 화면 · 객실 창을 다시 그린다. 그때 고쳐 치던 시각이 지워지면 안 된다
  //   (전에는 지워졌다 → 빈 칸으로 [우선 준비]를 누르게 되어 저장이 안 되거나 "우선 해제"가 저장됨. 기계가 느릴 때 6-5가 가끔 실패하던 원인)
  await pt.fill(''); await pt.pressSequentially('14');   // 치는 중(커서가 칸에 있는 채로)
  await page.clock.runFor(4000); await page.waitForTimeout(150);   // 안내가 사라지는 시각을 지나게 한다 → 다시 그림
  const q1 = await ptNow();
  await pt.pressSequentially('10'); await pt.evaluate(e => e.blur());
  await page.waitForFunction(() => { const t = [...document.querySelectorAll('#dlg .lt .tpkt')].pop(); return !!t && t.value === '14:10'; }, null, { timeout: 5000 }).catch(() => {});
  const q2 = await ptNow();
  rec('6-5b 객실 상세: 시각을 치는 중에 창이 다시 그려져도(안내가 사라질 때) 친 글자 · 커서가 그대로 → 이어서 치면 14:10', !!q1 && q1.t === "14" && q1.foc && !!q2 && q2.t === "14:10" && !q2.bad, JSON.stringify({ 다시그린뒤: q1, 이어친뒤: q2 }));
  await pr.locator('button[data-svc="prio"]').click();
  await page.waitForFunction(k => { const d = (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k]; return !!(d && d.prio); }, DAY + '__' + P, { timeout: 5000 }).catch(() => {});   // 고정 대기 대신 저장될 때까지(최대 5초)
  const dq2 = await svcDoc(page, P), q3 = await ptNow();
  rec('6-5 객실 상세의 레이트 · 우선 준비 칸도 같은 방식: "2630"은 막히고 "1410"은 14:10으로 저장', dlgN.lt === 2 && dlgN.native === 0 && !(dq1 && dq1.prio) && /시각을 다시 확인/.test(tq1.text) && !!(dq2 && dq2.prio) && dq2.prio.time === '14:10', `칸 ${dlgN.lt} · 틀린 값 저장 ${!!(dq1 && dq1.prio)} · "${tq1.text.slice(0, 14)}" · ${dq2 && dq2.prio && dq2.prio.time}`);
  rec('6-5c 저장한 뒤 그 칸은 저장된 값(14:10)을 보여 줌 — 붙잡아 둔 글자가 새 값을 가리지 않음', !!q3 && q3.t === "14:10" && !q3.bad, JSON.stringify(q3));
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });

  // 6-6 설정(관리자): 폼 안의 시간 칸 — 틀린 값이면 폼 저장이 막힘
  const { page: mg } = await open(b, { role: 'mg', time: DAY + 'T08:40:00+09:00', keep: ctx });
  await mg.evaluate(() => { const t = document.querySelector('[data-tab="settings"]'); if (t) t.click(); }); await mg.waitForTimeout(500);
  const s0 = await look(mg, 'sDay');
  if (s0) {
    const set0 = await mg.evaluate(() => JSON.stringify((JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main || {})));
    await typeTime(mg, 'sDay', '2580');
    await mg.evaluate(() => { const f = document.getElementById('propForm'); const bt = f && f.querySelector('button[type=submit], button:not([type])'); if (bt) bt.click(); }); await mg.waitForTimeout(500);
    const set1 = await mg.evaluate(() => JSON.stringify((JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main || {}))), ts = await toastOf(mg);
    const all = await mg.evaluate(() => ({ native: document.querySelectorAll('input[type=time]').length, tpk: document.querySelectorAll('input.tpk').length, txt: document.querySelectorAll('.tpkw .tpkt').length }));
    rec('6-6 설정의 시간 칸(주간 시작 · 어두운 화면 시작 · 기본 정비 시간대)도 같은 방식 · 틀린 값이면 설정 저장이 막힘', s0.im === 'numeric' && all.native === 0 && all.tpk === all.txt && all.tpk >= 4 && set0 === set1 && /시각을 다시 확인/.test(ts.text), `시간 칸 ${all.tpk} · 숫자 칸 ${all.txt} · 저장 안 됨 ${set0 === set1} · "${ts.text.slice(0, 40)}"`);
  } else rec('6-6 설정의 시간 칸(화면에 없음)', false, '설정 화면에서 #sDay를 찾지 못함');

  // ---------- 7. 휴대폰 ----------
  const { ctx: mctx, page: m } = await open(b, { role: 'fo', time: DAY + 'T08:30:00+09:00', mobile: true });
  await go(m, 'svc'); await m.waitForTimeout(500);
  const M = await m.evaluate(() => { const r = [...document.querySelectorAll('#sv-stay .srow')].find(x => { const e = x.querySelector('[data-svc="edit"]'); return e && /요청 입력/.test(e.textContent); }); return r.querySelector('[data-svc="edit"]').dataset.id; });
  await m.evaluate(k => document.querySelector(`#sv-stay [data-svc="edit"][data-id="${k}"]`).click(), M); await m.waitForTimeout(300);
  await typeTime(m, 'rf-' + M, '2500');
  const mm = await m.evaluate(k => { const se = document.getElementById('rf-' + k).closest('.sedit'), w = document.getElementById('rf-' + k).nextElementSibling, t = w.querySelector('.tpkt'), r = t.getBoundingClientRect(), e = w.querySelector('.tpke').getBoundingClientRect();
    return { over: se.scrollWidth > se.clientWidth + 1, doc: document.documentElement.scrollWidth <= innerWidth + 1, h: Math.round(r.height), fs: parseFloat(getComputedStyle(t).fontSize), im: t.getAttribute('inputmode'), errIn: e.right <= innerWidth + 1 && e.width > 40 }; }, M);
  rec('7-1 휴대폰: 숫자 키패드(inputmode=numeric) · 글자 16px 이상(확대 안 됨) · 누르는 높이 40px 이상 · 알림 글이 화면 안 · 가로 넘침 없음', mm.im === 'numeric' && mm.fs >= 16 && mm.h >= 40 && mm.errIn && !mm.over && mm.doc, JSON.stringify(mm));
  await typeTime(m, 'rf-' + M, '930'); await typeTime(m, 'rt-' + M, '14');
  await m.locator(`.sedit [data-svc="req"][data-id="${M}"]`).click(); await m.waitForTimeout(500);
  const dm = await svcDoc(m, M);
  rec('7-2 휴대폰: "930" · "14"를 치고 저장 → 09:30~14:00', !!(dm && dm.reply) && dm.reply.window === '09:30~14:00', dm && dm.reply && dm.reply.window);
  await mctx.close();

  const bad = log.filter(x => /pageerror/.test(x));
  rec('화면 오류 없음', !bad.length, bad.join(' | ') || '없음');
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n== 시간 입력(숫자로 치기 + 고르기): ${pass}/${R.length} 통과 ==`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
