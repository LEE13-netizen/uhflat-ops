// 2026-12-04 2단계 ③ 재실 요청 입력
//   · 시간 칸 이름: 시작 → "외출 시각", 끝 → "복귀 예정 시각"
//   · "복귀 모름"(20:00까지): 복귀 예정 시각을 20:00으로 채우고 표시(noRet)를 남김 → 프론트 · 키핑 줄에 "복귀 모름"
//   · 요청 종류 "전체 정비": 그날 그 방의 청소 종류가 전체 청소가 됨(이미 전체 청소인 날에는 칸이 없음)
const { open, chromium, go, setTime } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const DAY = '2026-12-02';
const svcDoc = (page, id) => page.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || null, DAY + '__' + id);
const rowOf = (page, id) => page.locator('#sv-stay .srow, .srow', { has: page.locator(`[data-svc="edit"][data-id="${id}"], [data-id="${id}"]`) }).first();
const toastOf = page => page.evaluate(() => { const t = document.getElementById('opsToast'); return t ? { on: /\bon\b/.test(t.className), text: t.textContent } : { on: false, text: '' }; });
const errs = log => log.filter(x => /^(error|pageerror)/.test(x));
const one = s => String(s || '').replace(/\s+/g, ' ').trim();
const kinds = (page, id) => page.evaluate(k => [...document.querySelectorAll(`input[name="rk-${k}"]`)].map(i => ({ v: i.value, on: i.checked, t: i.parentNode.textContent.trim() })), id);
const pick = (page, id, v, on) => page.evaluate(([k, val, o]) => { const i = [...document.querySelectorAll(`input[name="rk-${k}"]`)].find(x => x.value === val); if (i && i.checked !== o) i.click(); }, [id, v, on]);
const openEdit = async (page, id) => { if (!(await page.locator(`#rf-${id}`).count())) { await rowOf(page, id).locator('[data-svc="edit"]').click(); await page.waitForTimeout(300); } };
const save = async (page, id) => { await page.locator(`.sedit [data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(500); };
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo', time: DAY + 'T08:30:00+09:00' });
  await go(page, 'svc'); await page.waitForTimeout(500);
  // 일반 청소인 재실 객실 3개(A · B · C)와 이미 전체 청소인 재실 객실 1개(F)
  const ids = await page.evaluate(() => { const rows = [...document.querySelectorAll('#sv-stay .srow')].filter(r => { const e = r.querySelector('[data-svc="edit"]'); return e && /요청 입력/.test(e.textContent); });
    const id = r => r.querySelector('[data-svc="edit"]').dataset.id;
    return { lite: rows.filter(r => r.querySelector('.kd.lite')).map(id).slice(0, 3), full: rows.filter(r => r.querySelector('.kd.full')).map(id).slice(0, 1) }; });
  const [A, B, C] = ids.lite, F = ids.full[0];

  // ---------- 1. 칸 이름 ----------
  await openEdit(page, A);
  const f1 = await page.evaluate(k => { const se = document.getElementById('rf-' + k).closest('.sedit'); const lab = id => { const l = document.getElementById(id).closest('label'); return l ? [...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('') : ''; };
    return { from: lab('rf-' + k), to: lab('rt-' + k), noret: (se.querySelector('.noret') || {}).textContent || '', has: !!document.getElementById('rn-' + k) }; }, A);
  rec('1-1 시간 칸 이름 = "외출 시각" · "복귀 예정 시각"', f1.from === '외출 시각' && f1.to === '복귀 예정 시각', JSON.stringify(f1));
  rec('1-2 "복귀 모름 (20:00까지)" 칸이 있음', f1.has && /복귀 모름/.test(f1.noret) && /20:00까지/.test(f1.noret), one(f1.noret));
  const k1 = await kinds(page, A);
  rec('1-3 요청 종류에 "전체 정비"가 있음 · 처음에는 "정비"(일반)만 골라져 있음', k1.some(x => x.v === '전체 정비' && !x.on) && k1.some(x => x.v === '정비' && x.on), k1.map(x => (x.on ? '■' : '□') + x.t).join(' '));

  // ---------- 2. 복귀 모름 ----------
  await setTime(page, 'rf-' + A, '10:00');
  await page.check('#rn-' + A); await page.waitForTimeout(200);
  const rtA = await page.inputValue('#rt-' + A);
  rec('2-1 "복귀 모름"을 누르면 복귀 예정 시각이 20:00으로 채워짐', rtA === '20:00', `복귀 예정 시각 ${rtA}`);
  // 적는 중 화면이 다시 그려져도 유지
  await page.evaluate(() => { document.querySelector('[data-tab="svc"]').click(); }); await page.waitForTimeout(400);
  const keptA = await page.evaluate(k => ({ rn: (document.getElementById('rn-' + k) || {}).checked, rf: (document.getElementById('rf-' + k) || {}).value, rt: (document.getElementById('rt-' + k) || {}).value }), A);
  rec('2-2 적는 중 화면이 다시 그려져도 외출 시각 · 복귀 모름 유지', keptA.rn === true && keptA.rf === '10:00' && keptA.rt === '20:00', JSON.stringify(keptA));
  await save(page, A);
  const dA = await svcDoc(page, A), rowA = one(await rowOf(page, A).innerText());
  rec('2-3 저장: 10:00~20:00 · 복귀 모름 표시', !!(dA && dA.reply && dA.reply.from === '10:00' && dA.reply.to === '20:00' && dA.reply.noRet === true && dA.reply.window === '10:00~20:00'), JSON.stringify(dA && dA.reply && { w: dA.reply.window, noRet: dA.reply.noRet, kinds: dA.reply.kinds }));
  rec('2-4 프론트 줄에 "복귀 모름"이 보임', /10:00~20:00/.test(rowA) && /복귀 모름/.test(rowA), rowA.slice(0, 110));
  // 다시 열면 복귀 모름이 골라져 있고, 복귀 예정 시각을 직접 고르면 풀림
  await openEdit(page, A);
  const reA = await page.isChecked('#rn-' + A);
  await setTime(page, 'rt-' + A, '15:00'); await page.waitForTimeout(200);
  const offA = await page.isChecked('#rn-' + A);
  rec('2-5 다시 열면 "복귀 모름"이 골라져 있고 · 복귀 예정 시각을 직접 고르면 풀림', reA === true && offA === false, `다시 열었을 때 ${reA} · 15:00 고른 뒤 ${offA}`);
  await save(page, A);
  const dA2 = await svcDoc(page, A), rowA2 = one(await rowOf(page, A).innerText());
  rec('2-6 직접 고른 시각으로 저장하면 복귀 모름 표시가 없어짐', !!(dA2 && dA2.reply && dA2.reply.to === '15:00' && !dA2.reply.noRet) && !/복귀 모름/.test(rowA2), JSON.stringify(dA2 && dA2.reply && { w: dA2.reply.window, noRet: !!dA2.reply.noRet }));
  // 빠른 선택을 누르면 풀림
  await openEdit(page, A);
  await page.check('#rn-' + A); await page.waitForTimeout(150);
  await page.locator(`.sedit [data-tpre="11:00~13:00"][data-f="rf-${A}"]`).click(); await page.waitForTimeout(200);
  const preA = { rn: await page.isChecked('#rn-' + A), rt: await page.inputValue('#rt-' + A) };
  rec('2-7 빠른 선택(11~13시)을 누르면 "복귀 모름"이 풀리고 13:00', preA.rn === false && preA.rt === '13:00', JSON.stringify(preA));
  await page.locator(`.sedit [data-svc="close"][data-id="${A}"]`).click(); await page.waitForTimeout(200);

  // ---------- 3. 막히는 경우 ----------
  await openEdit(page, B);
  await setTime(page, 'rf-' + B, '10:00');
  await save(page, B);
  const t1 = await toastOf(page), dB0 = await svcDoc(page, B);
  rec('3-1 복귀 예정 시각도 "복귀 모름"도 없으면 저장 안 됨 · 안내에 "복귀 모름"', !(dB0 && dB0.reply) && /복귀 예정 시각/.test(t1.text) && /복귀 모름/.test(t1.text), `"${t1.text.slice(0, 60)}"`);
  await setTime(page, 'rf-' + B, '20:30'); await page.check('#rn-' + B); await page.waitForTimeout(150);
  await save(page, B);
  const t2 = await toastOf(page), dB1 = await svcDoc(page, B);
  rec('3-2 외출 시각이 20:00 이후인데 "복귀 모름" → 저장 안 됨 · 직접 고르라고 안내', !(dB1 && dB1.reply) && /20:00 이후/.test(t2.text), `"${t2.text.slice(0, 60)}"`);

  // ---------- 4. 전체 정비 ----------
  await setTime(page, 'rf-' + B, '11:00'); await setTime(page, 'rt-' + B, '13:00');
  await pick(page, B, '전체 정비', true); await page.waitForTimeout(150);
  const k4 = await kinds(page, B);
  rec('4-1 "전체 정비"를 고르면 "정비"(일반)는 풀림(둘 중 하나만)', k4.find(x => x.v === '전체 정비').on && !k4.find(x => x.v === '정비').on, k4.map(x => (x.on ? '■' : '□') + x.t).join(' '));
  await pick(page, B, '수건 교체', true);
  await save(page, B);
  const dB = await svcDoc(page, B), rowB = await rowOf(page, B).evaluate(r => ({ full: !!r.querySelector('.kd.full'), lite: !!r.querySelector('.kd.lite'), t: r.innerText.replace(/\s+/g, ' ') }));
  rec('4-2 저장: 요청 종류 = 전체 정비 + 수건 교체(정비는 따로 저장하지 않음)', !!(dB && dB.reply) && JSON.stringify(dB.reply.kinds) === JSON.stringify(['전체 정비', '수건 교체']), JSON.stringify(dB && dB.reply && dB.reply.kinds));
  rec('4-3 그 방의 청소 종류가 "전체 청소"로 바뀌고 요청 글에 "전체 정비"', rowB.full && !rowB.lite && /전체 정비 \+ 수건 교체/.test(rowB.t), rowB.t.slice(0, 110));
  await openEdit(page, B);
  const sw = await page.evaluate(k => { const se = document.getElementById('rf-' + k).closest('.sedit'), w = se.querySelector('.kindsw'); return { t: w ? w.textContent.replace(/\s+/g, ' ') : '', btn: w ? w.querySelectorAll('button').length : -1 }; }, B);
  rec('4-4 아래 "청소 종류" 줄: 전체 청소(요청: 전체 정비) · 바꾸기 단추 없음(눌러도 안 바뀌는 단추를 두지 않음)', /전체 청소/.test(sw.t) && /요청: 전체 정비/.test(sw.t) && sw.btn === 0, JSON.stringify(sw));
  await page.locator(`.sedit [data-svc="close"][data-id="${B}"]`).click(); await page.waitForTimeout(200);

  // 이미 전체 청소인 방: "전체 정비" 칸이 없고 "정비" 이름이 전체재실
  if (F) {
    await openEdit(page, F);
    const kF = await kinds(page, F);
    rec('4-5 이미 전체 청소인 날의 방에는 "전체 정비" 칸이 없음("정비" 칸이 곧 전체 청소)', !kF.some(x => x.v === '전체 정비') && kF.some(x => x.v === '정비' && /전체/.test(x.t)), kF.map(x => (x.on ? '■' : '□') + x.t).join(' '));
    await page.locator(`.sedit [data-svc="close"][data-id="${F}"]`).click(); await page.waitForTimeout(200);
  } else rec('4-5 이미 전체 청소인 날의 방(시험 자료에 없음 — 건너뜀)', true, '시험 자료에 전체 청소 재실 객실이 없음');

  // 전체 정비 + 복귀 모름을 함께(C)
  await openEdit(page, C);
  await setTime(page, 'rf-' + C, '09:30'); await page.check('#rn-' + C); await pick(page, C, '전체 정비', true);
  await save(page, C);
  const dC = await svcDoc(page, C);
  rec('4-6 전체 정비 + 복귀 모름 함께 저장', !!(dC && dC.reply && dC.reply.noRet && dC.reply.window === '09:30~20:00') && JSON.stringify(dC.reply.kinds) === JSON.stringify(['전체 정비']), JSON.stringify(dC && dC.reply && { w: dC.reply.window, noRet: dC.reply.noRet, kinds: dC.reply.kinds }));

  // 전체 정비를 빼면 일반 청소로 돌아옴(B)
  await openEdit(page, B);
  await pick(page, B, '정비', true); await page.waitForTimeout(150);
  const k5 = await kinds(page, B);
  await save(page, B);
  const dB2 = await svcDoc(page, B), rowB2 = await rowOf(page, B).evaluate(r => ({ full: !!r.querySelector('.kd.full'), lite: !!r.querySelector('.kd.lite') }));
  rec('4-7 "정비"(일반)로 바꿔 저장하면 "전체 정비"가 풀리고 일반 청소로 돌아옴', !k5.find(x => x.v === '전체 정비').on && !!(dB2 && dB2.reply) && !dB2.reply.kinds.includes('전체 정비') && dB2.reply.kinds.includes('정비') && rowB2.lite && !rowB2.full, JSON.stringify({ kinds: dB2 && dB2.reply && dB2.reply.kinds, row: rowB2 }));

  // ---------- 5. 여러 실 한꺼번에 입력 줄 이름 ----------
  await page.locator('[data-bulk="on"]').first().click(); await page.waitForTimeout(300);
  const bk = await page.evaluate(() => { const lab = id => { const e = document.getElementById(id), l = e && e.closest('label'); return l ? [...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('') : ''; }; return { f: lab('bkF'), t: lab('bkT') }; });
  rec('5-1 여러 실 한꺼번에 입력 줄도 "외출 시각" · "복귀 예정 시각"', bk.f === '외출 시각' && bk.t === '복귀 예정 시각', JSON.stringify(bk));
  await page.locator('[data-bulk="off"]').first().click().catch(() => {}); await page.waitForTimeout(200);
  const foErr = errs(log);
  await page.close();

  // ---------- 6. 키핑 화면 ----------
  const hk = await open(b, { role: 'hk', time: DAY + 'T09:00:00+09:00', keep: ctx });
  const p = hk.page; await go(p, 'svc'); await p.waitForTimeout(600);
  const hkRow = id => p.locator('.srow', { has: p.locator(`[data-id="${id}"]`) }).first().evaluate(r => ({ full: !!r.querySelector('.kd.full'), t: r.innerText.replace(/\s+/g, ' ') })).catch(() => null);
  const hC = await hkRow(C), hA = await hkRow(A);
  rec('6-1 키핑 줄(전체 정비 + 복귀 모름): 전체 청소 · 09:30~20:00 · "복귀 모름" · "전체 정비"', !!hC && hC.full && /09:30~20:00/.test(hC.t) && /복귀 모름/.test(hC.t) && /전체 정비/.test(hC.t), hC ? hC.t.slice(0, 120) : '줄 없음');
  rec('6-2 키핑 줄(복귀 모름을 푼 방): "복귀 모름" 없음', !!hA && /10:00~15:00/.test(hA.t) && !/복귀 모름/.test(hA.t), hA ? hA.t.slice(0, 100) : '줄 없음');
  const noForm = await p.locator('input[data-noret]').count();
  rec('6-3 키핑 화면에는 요청 입력 칸이 없음(프론트만 입력)', noForm === 0, `복귀 모름 칸 ${noForm}개`);
  rec('화면 오류 없음(프론트 · 키핑)', !foErr.length && !errs(hk.log).length, [...foErr, ...errs(hk.log)].slice(0, 3).join(' | ') || '없음');
  await ctx.close();

  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`\n== 2단계 ③ 재실 요청 입력: ${R.length - bad}/${R.length} 통과 ==`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
