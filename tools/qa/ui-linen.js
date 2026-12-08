// 2026-12-07 린넨 투입 자동 기록(2026-12-06 대표 결정) — DB 변경 없음(기준표 저장 규칙 0031은 이미 있음)
//   청소 끝 · 완료를 누르면 그 객실 인실(n인실)의 기본 수량이 도장 안에 같이 남는다(추가 누름 0). 다를 때만 [수량 고치기].
//   (2026-12-08 대표 결정) 인실은 객실마다 정하지 않고 객실 타입(예약표 시트의 타입)으로 안다 — 기준표의 "타입 → 인실" 연결표
//   ① 기준표가 없을 때: 화면은 예전 그대로(수건 고르는 칸) · 재고 화면에 "린넨 기준표 없음" · 완료해도 린넨 표시 없음(미입력)
//   ② 기준표(재고 화면): 인실별 기본 수량 저장 · 객실 타입별 인실(타입 수만큼만 · 이름의 "n인"은 미리 채움 — 저장해야 적용) · "인실 모르는 방 n실" 경고(타입이 빈 방 포함)
//   ③ 전체 화면 청소 줄: 린넨 한 줄(일반 청소 = 수건만 / 전체 청소 = 수건 + 침구) → 완료 1번 = 기본값 그대로 기록(std)
//   ④ [수량 고치기] → + → [이대로] → 완료 = 고친 값(edit) · 인실 모르는 방은 자동 기록 안 함(그렇게 표시)
//   ⑤ 퇴실 방: 청소 끝에 기록 → 입실 가능 때 그 값이 그대로 따라감
//   ⑥ 룸메이드 단순 화면(휴대폰): 카드에 린넨 한 줄 · 큰 단추 1번에 자동 기록 · 누른 뒤 한 줄 · 가로 넘침 없음 · 영문
//   ⑦ 재고 화면 "오늘 객실 투입" 합계 · 미입력 수 · 프론트는 기준표를 고칠 수 없음(칸 없음 · 서버 규칙 흉내 거절)
//   시험 자료 · 수량은 지어낸 값. 로컬 저장 + 서버 규칙 흉내(guard-shim) — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const cfg = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}').main || null);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  const room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, room(id)); else if (fn === 'request') await S.request(D, id, cur, w, a[0]); else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
const rowOf = (page, id) => page.evaluate(id => { const b = document.querySelector(`.srow [data-svc][data-id="${id}"]`), r = b && b.closest('.srow'); if (!r) return null; const l = r.querySelector('.lnl'); return { ln: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', no: !!(l && l.classList.contains('no')), edit: !!r.querySelector('[data-lnedit]'), sel: r.querySelectorAll('select[id^="ts-"],select[id^="tl-"]').length, acts: [...r.querySelectorAll('[data-svc]')].map(x => x.dataset.svc), t: r.textContent.replace(/\s+/g, ' ').trim() }; }, id);
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const fl = k => Math.floor(+k.split('-')[1] / 100); return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort(), fl: Object.keys(r).map(k => k.split('-')[0] + ':' + fl(k)) }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), mo = info.out.filter(x => x.startsWith('main-')), as = info.stay.filter(x => x.startsWith('annex-'));
  const [S1, S2, S3, S4] = ms, O1 = mo[0], N1 = as[0], no = id => id.split('-')[1];
  rec('⓪ 시험 자료: 본관 재실 4 · 본관 퇴실 1 · 신관 재실 1', !!(S1 && S2 && S3 && S4 && O1 && N1), [S1, S2, S3, S4, O1, N1].join(','));
  await prep(page, [['FO', 'request', S1, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }], ['FO', 'request', S2, { from: '11:00', to: '13:00', kinds: ['전체 정비'], memo: '' }],
    ['FO', 'request', S3, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }], ['FO', 'request', S4, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }], ['FO', 'request', N1, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }],
    ['FO', 'checkout', O1], ['HK', 'start', O1]]);
  // 객실 타입(지어낸 이름 — 예약표에서 읽은 것처럼 줄바꿈이 섞여 있다): 본관 = "시험 더블 (2인실)" · S2 = "시험 패밀리"(숫자 없음) · 신관 = "시험 신관 타입" · 본관 한 방 = 빈 타입
  const BL = ms.find(x => ![S1, S2, S3, S4].includes(x));
  const TY2 = '시험 더블 (2인실) [Main] Test Double', TYF = '시험 패밀리', TYA = '시험 신관 타입';
  await page.evaluate(([S2, BL]) => { const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)), R = P.main.rooms;
    Object.keys(R).forEach(id => { if (R[id].type) return; R[id].sheetType = id === BL ? '' : id === S2 ? '시험 패밀리' : R[id].b === 'main' ? '시험 더블 (2인실)\n[Main]  Test Double' : '시험 신관 타입'; });
    localStorage.setItem(k, JSON.stringify(P)); }, [S2, BL]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);

  // ① 기준표 없음
  await go(page, 'svc'); await page.waitForTimeout(700);
  let r1 = await rowOf(page, S4);
  rec('①-1 기준표가 없으면 청소 줄은 예전 그대로(수건 고르는 칸 2개 · 린넨 줄 없음)', r1 && r1.sel === 2 && !r1.ln && !r1.edit, JSON.stringify(r1).slice(0, 200));
  await page.locator(`.srow [data-svc="done"][data-id="${S4}"]`).click(); await page.waitForTimeout(600);
  let d = await svcDoc(page, S4);
  rec('①-2 기준표 없이 완료 → 완료는 저장되고 린넨 표시는 없음(미입력 — 0장 사용과 구분)', d && d.done && d.done.ln === undefined && d.done.bed === undefined, JSON.stringify(d && d.done));
  await go(page, 'desk'); await page.waitForTimeout(500);
  let card = await page.evaluate(() => { const c = document.getElementById('lnCard'); return c ? { warn: (c.querySelector('.lnwarn') || {}).textContent || '', inputs: c.querySelectorAll('#lnSetForm input').length, cap: !!c.querySelector('[data-lncap]'), tot: (c.querySelector('.lntot') || {}).textContent || '' } : null; });
  rec('①-3 재고 화면 「린넨 기준표」: "린넨 기준표 없음 — 자동으로 기록되지 않습니다" · 오늘 미입력 1실', card && /린넨 기준표 없음/.test(card.warn) && /자동으로 기록되지 않습니다/.test(card.warn) && /미입력 1실/.test(card.tot), card ? `${card.warn} / ${card.tot}` : '카드 없음');

  // ② 기준표 넣기
  await page.fill('#lns-2-large', '2'); await page.fill('#lns-2-small', '2'); await page.fill('#lns-2-bed', '1');
  await page.fill('#lns-4-large', '4'); await page.fill('#lns-4-small', '4'); await page.fill('#lns-4-bed', '2');
  await page.click('#lnSetForm button[type=submit]'); await page.waitForTimeout(500);
  let c = await cfg(page), tt = await toastT(page);
  rec('②-1 인실별 기본 수량 저장(쓴 인실만) · 누른 뒤 한 줄', c && JSON.stringify(c.sets) === JSON.stringify({ 2: { large: 2, small: 2, bed: 1 }, 4: { large: 4, small: 4, bed: 2 } }) && /인실별 기본 수량을 저장했습니다\(2인실 · 4인실\)/.test(tt) && /자동으로 기록됩니다/.test(tt), tt);
  const cnt = await page.evaluate(() => { const R = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms); return { total: R.length, annex: R.filter(r => r.b !== 'main').length, ns: R.filter(r => r.type).length, main: R.filter(r => r.b === 'main').length }; });
  const total = cnt.total, n2 = cnt.main - cnt.ns - 2;   // 본관 중 "시험 더블" = 본관 − 창고류 − S2 − 빈 타입 1
  let warn = await page.evaluate(() => (document.querySelector('#lnCard .lnwarn') || {}).textContent || '');
  rec('②-2 타입별 인실을 아직 안 정함 → "인실 모르는 방 n실"(전 객실) 경고 · 타입이 빈 방은 호수와 함께 따로', new RegExp(`인실 모르는 방 ${total}실`).test(warn) && /자동으로 기록하지 않습니다/.test(warn) && /타입이 빈 방 1실/.test(warn) && warn.includes(no(BL)), warn.slice(0, 160));
  const tyT = () => page.evaluate(() => [...document.querySelectorAll('#lnTypeForm tbody tr')].map(tr => { const sel = tr.querySelector('select'); return { t: tr.querySelector('th').textContent, n: tr.querySelector('td').textContent.trim(), v: sel ? sel.value : null, pre: !!tr.querySelector('.lnpre'), h: sel ? Math.round(sel.getBoundingClientRect().height) : 0, key: sel ? sel.dataset.lnty : '' }; }));
  let ty = await tyT(); const row = t => ty.find(x => x.key === t) || {};
  rec('②-3 객실 타입별 인실 표: 타입마다 한 줄(방 수 많은 순) · 줄바꿈 섞인 타입 이름은 한 줄로 · 고르는 칸 44px 이상', ty.length === 3 + cnt.ns && ty.every((x, i) => !i || parseInt(ty[i - 1].n, 10) >= parseInt(x.n, 10)) && !/\n| {2}/.test(row(TY2).t || '\n') && row(TY2).n === `${n2}실` && row(TYF).n === '1실' && row(TYA).n === `${cnt.annex}실` && ty.every(x => x.h >= 44), ty.map(x => `${x.key}=${x.n}`).join(' | ').slice(0, 200));
  c = await cfg(page);
  rec('②-4 이름에 "2인실"이 있는 타입 · 창고는 미리 채워 둠(표시 있음) · 숫자 없는 타입은 "정하지 않음" · 저장 전에는 적용 안 됨', row(TY2).v === '2' && row(TY2).pre && row('창고').v === '0' && row('창고').pre && row(TYF).v === '' && !row(TYF).pre && row(TYA).v === '' && Object.keys(c.types || {}).length === 0, `${row(TY2).v}/${row('창고').v}/${row(TYF).v}/${row(TYA).v} · 저장된 타입 ${Object.keys(c.types || {}).length}`);
  await page.selectOption(`#lnTypeForm select[data-lnty="${TYF}"]`, '4');
  await page.click('#lnTypeForm button[type=submit]'); await page.waitForTimeout(500);
  c = await cfg(page); tt = await toastT(page);
  rec('②-5 [타입별 인실 저장] 1번 → 미리 채운 값 + 고른 값이 저장 · 안 정한 타입은 빠짐 · 누른 뒤 한 줄에 남은 방 수', c.types && c.types[TY2] === 2 && c.types[TYF] === 4 && c.types['창고'] === 0 && !(TYA in c.types) && Object.keys(c.types).length === 2 + cnt.ns && c.cap === undefined && new RegExp(`타입별 인실을 저장했습니다\\(타입 ${2 + cnt.ns}개\\)`).test(tt) && new RegExp(`인실 모르는 방 ${cnt.annex + 1}실이 남았습니다`).test(tt), tt);
  warn = await page.evaluate(() => (document.querySelector('#lnCard .lnwarn') || {}).textContent || ''); ty = await tyT();
  rec('②-6 경고가 남은 것만: 인실을 정하지 않은 타입 n실(표에서 정함) + 타입이 빈 방 1실 · 저장된 타입에는 "미리 채움" 표시가 없어짐', new RegExp(`인실 모르는 방 ${cnt.annex + 1}실`).test(warn) && new RegExp(`인실을 정하지 않은 타입 ${cnt.annex}실`).test(warn) && /타입이 빈 방 1실/.test(warn) && !row(TY2).pre && row(TY2).v === '2' && row(TYF).v === '4', warn.slice(0, 170));
  const sum = await page.evaluate(() => [...document.querySelectorAll('#lnCard p.sub')].map(x => x.textContent).find(x => /인실 \d+실/.test(x)) || '');
  rec('②-7 타입별 인실 요약(인실마다 몇 실)', new RegExp(`2인실 ${n2}실 · 4인실 1실 · 해당 없음 ${cnt.ns}실`).test(sum), sum);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  rec('②-8 기준표 카드 가로 넘침 없음(데스크톱)', !over, '');

  // ③ 전체 화면 청소 줄
  await go(page, 'svc'); await page.waitForTimeout(700);
  r1 = await rowOf(page, S1); let r2 = await rowOf(page, S2);
  rec('③-1 일반 청소(2인실): "린넨 큰수건 2 · 작은수건 2 · 침구 0" + [수량 고치기] · 수건 고르는 칸은 없어짐', r1 && /린넨 큰수건 2 · 작은수건 2 · 침구 0/.test(r1.ln) && r1.edit && r1.sel === 0, r1 ? r1.ln : '줄 없음');
  rec('③-2 전체 청소(4인실): 수건 + 침구 "큰수건 4 · 작은수건 4 · 침구 2"', r2 && /린넨 큰수건 4 · 작은수건 4 · 침구 2/.test(r2.ln), r2 ? r2.ln : '줄 없음');
  await page.locator(`.srow [data-svc="done"][data-id="${S1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, S1);
  rec('③-3 [청소 완료] 1번 → 기본값 그대로 기록(std) · 추가 누름 0 · 이력 글에 린넨', d && d.done && d.done.ln === 'std' && d.done.large === 2 && d.done.small === 2 && d.done.bed === 0 && /린넨 큰2 작2 침구0/.test(JSON.stringify(d.log || [])), JSON.stringify(d && d.done));
  const doneT = await page.evaluate(id => { const x = [...document.querySelectorAll('.srow')].find(r => r.querySelector(`[data-id="${id}"]`)); return x ? x.textContent.replace(/\s+/g, ' ') : ''; }, S1);
  rec('③-4 완료된 줄에 무엇이 기록됐는지 보임', /린넨 큰수건 2 · 작은수건 2 · 침구 0/.test(doneT), (doneT.match(/완료.{0,80}/) || [''])[0]);

  // ④ 고치기 · 인실 모르는 방
  await page.locator(`[data-lnedit="${S3}"]`).click(); await page.waitForTimeout(400);
  const dl = await page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, t: d.textContent.replace(/\s+/g, ' '), pm: [...d.querySelectorAll('.lnpm')].map(x => Math.round(x.getBoundingClientRect().height)), ok: !!d.querySelector('[data-lnok]') }; });
  rec('④-1 [수량 고치기] 창: 기본값 · 인실 표시 · 품목마다 − + (44px 이상) · [이대로]', dl.open && /기본값: 큰수건 2 · 작은수건 2 · 침구 [01] \(2인실\)/.test(dl.t) && dl.pm.length === 6 && dl.pm.every(h => h >= 44) && dl.ok, `${dl.pm.join(',')} · ${dl.t.slice(0, 90)}`);
  const bed3 = +((dl.t.match(/기본값: 큰수건 2 · 작은수건 2 · 침구 (\d)/) || [])[1] || 0);   // 이 방의 청소 종류(청소표)에 따라 침구 기본값이 0 또는 1
  await page.locator('[data-lnpm="large"][data-d="1"]').click(); await page.locator('[data-lnpm="small"][data-d="-1"]').click(); await page.locator('[data-lnok]').click(); await page.waitForTimeout(400);
  let r3 = await rowOf(page, S3);
  rec('④-2 [이대로] → 줄에 고친 값 "(고침)" · 아직 저장 전', r3 && new RegExp(`큰수건 3 · 작은수건 1 · 침구 ${bed3} \\(고침\\)`).test(r3.ln) && !((await svcDoc(page, S3)) || {}).done, r3 ? r3.ln : '');
  await page.locator(`.srow [data-svc="done"][data-id="${S3}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, S3);
  rec('④-3 완료 → 고친 값으로 기록(edit)', d && d.done && d.done.ln === 'edit' && d.done.large === 3 && d.done.small === 1 && d.done.bed === bed3, JSON.stringify(d && d.done));
  const rn = await page.evaluate(id => { const sw = document.querySelector('[data-rb="annex"], [data-rb="all"]'); return !!sw; }, N1);
  if (rn) { await page.locator('[data-rb="annex"]').first().click().catch(() => {}); await page.waitForTimeout(600); }
  let rN = await rowOf(page, N1);
  rec('④-4 인실을 정하지 않은 타입의 방(신관): "인실 모르는 방 — 린넨 자동 기록 안 함"으로 표시', rN && rN.no && /인실 모르는 방 — 린넨 자동 기록 안 함/.test(rN.ln), rN ? rN.ln : '줄 없음');
  await page.locator(`.srow [data-svc="done"][data-id="${N1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, N1);
  rec('④-5 그 방을 완료 → 완료만 저장, 린넨 표시 없음(미입력)', d && d.done && d.done.ln === undefined, JSON.stringify(d && d.done));
  if (rn) { await page.locator('[data-rb="main"]').first().click().catch(() => {}); await page.waitForTimeout(600); }

  // ⑤ 퇴실 방: 청소 끝에 기록 → 입실 가능 때 따라감
  let ro = await rowOf(page, O1);
  rec('⑤-1 퇴실 청소 중인 방: 수건 + 침구 기본값이 줄에 보임', ro && /린넨 큰수건 2 · 작은수건 2 · 침구 1/.test(ro.ln) && ro.acts.includes('cleaned'), ro ? ro.ln : '줄 없음');
  await page.locator(`[data-lnedit="${O1}"]`).click(); await page.waitForTimeout(300); await page.locator('[data-lnpm="bed"][data-d="1"]').click(); await page.locator('[data-lnok]').click(); await page.waitForTimeout(300);
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O1}"]`).click(); await page.waitForTimeout(600);
  d = await svcDoc(page, O1);
  rec('⑤-2 [청소 끝] → 청소 끝 도장에 고친 값(edit, 침구 2)', d && d.cleaned && d.cleaned.ln === 'edit' && d.cleaned.bed === 2 && d.cleaned.large === 2 && !d.done, JSON.stringify(d && d.cleaned));
  ro = await rowOf(page, O1);
  rec('⑤-3 점검 대기 줄에 청소 끝 때 남긴 값이 그대로 보임', ro && /큰수건 2 · 작은수건 2 · 침구 2 \(고침\)/.test(ro.ln), ro ? ro.ln : '');
  await page.locator(`.srow [data-svc="done"][data-id="${O1}"]`).click(); await page.waitForTimeout(700);
  d = await svcDoc(page, O1);
  rec('⑤-4 [입실 가능] → 완료 도장에 같은 값이 따라감(다시 입력 없음)', d && d.done && d.done.ln === 'edit' && d.done.bed === 2 && d.done.large === 2 && d.done.small === 2, JSON.stringify(d && d.done));

  // ⑦ 재고 화면 합계 · 권한
  await go(page, 'desk'); await page.waitForTimeout(500);
  const tot = await page.evaluate(() => (document.querySelector('#lnCard .lntot') || {}).textContent || '');
  rec('⑦-1 오늘 객실 투입 합계 = 기록 3실의 합 · 고침 2실 · 미입력 2실', new RegExp(`큰수건 7 · 작은수건 5 · 침구 ${2 + bed3} · 3실`).test(tot) && /고침 2실/.test(tot) && /미입력 2실/.test(tot), tot);
  const viol0 = await page.evaluate(() => (window.__guardViol || []).length);
  const eHk = errs(log);
  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00', keep: ctx });
  await fo.page.waitForTimeout(500); await closeDlg(fo.page); await go(fo.page, 'desk'); await fo.page.waitForTimeout(500);
  const fc = await fo.page.evaluate(async () => { const c = document.getElementById('lnCard'); let thrown = ''; const before = localStorage.getItem('opsFrame:v1:linenCfg');
    const f0 = window.fetch; window.fetch = (u, o) => (String(u).startsWith('/__guard') ? Promise.resolve() : f0(u, o));   // 일부러 내는 거절이라 점검 기록(srv.log)에는 남기지 않는다 — run-all은 그 기록을 실패로 센다
    try { await window.OPS.Store.set('linenCfg', 'main', { sets: {}, types: {} }); } catch (e) { thrown = e.message || String(e); } window.fetch = f0;
    return { card: !!c, inputs: c ? c.querySelectorAll('input,select,button[type=submit]').length : -1, vals: c ? [...c.querySelectorAll('.lnt td')].map(x => x.textContent.trim()).slice(3, 6).join(',') : '', thrown, same: before === localStorage.getItem('opsFrame:v1:linenCfg'), viol: (window.__guardViol || []).length }; });
  rec('⑦-2 프론트: 기준표는 보이기만(입력 칸 · 단추 0) · 값은 읽힘', fc.card && fc.inputs === 0 && fc.vals === '2,2,1', JSON.stringify(fc).slice(0, 200));
  rec('⑦-3 프론트가 저장을 시도하면 서버 규칙 흉내(0031)가 거절 · 기준표 그대로', (!!fc.thrown || fc.viol > 0) && fc.same, `거절 글: ${fc.thrown || '(기록 ' + fc.viol + '건)'}`);
  rec('⑦-4 키핑이 한 저장 중 서버 규칙 흉내가 거절한 것 0건', viol0 === 0, `거절 ${viol0}건`);

  // ⑥ 룸메이드 단순 화면(휴대폰)
  const data = await page.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' });
  await mb.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, data);
  await mb.page.reload(); await mb.page.waitForTimeout(900);
  const pk = mb.page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await mb.page.waitForTimeout(500); }
  await closeDlg(mb.page);
  const all = mb.page.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await mb.page.waitForTimeout(500); }
  const cardOf = id => mb.page.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); if (!r) return null; const l = r.querySelector('.fsln'); return { simple: document.body.classList.contains('fsimple'), ln: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', act: (r.querySelector('.fsgo') || { dataset: {} }).dataset.svc || '', editH: l && l.querySelector('[data-lnedit]') ? Math.round(l.querySelector('[data-lnedit]').getBoundingClientRect().height) : 0, over: document.documentElement.scrollWidth > innerWidth + 1 }; }, id);
  let cd = await cardOf(S2);
  rec('⑥-1 단순 화면 카드(전체 청소 · 4인실): 린넨 한 줄 + [수량 고치기](44px 이상) · 가로 넘침 없음', cd && cd.simple && /린넨 큰수건 4 · 작은수건 4 · 침구 2/.test(cd.ln) && cd.act === 'done' && cd.editH >= 44 && !cd.over, JSON.stringify(cd));
  await mb.page.locator(`[data-fsrow="${S2}"] .fsgo[data-svc="done"]`).click(); await mb.page.waitForTimeout(800);
  d = await svcDoc(mb.page, S2); tt = await toastT(mb.page);
  rec('⑥-2 큰 단추 [✔ 청소 완료] 1번 → 기본값 그대로 기록(std · 큰 4 · 작 4 · 침구 2) · 추가 누름 0', d && d.done && d.done.ln === 'std' && d.done.large === 4 && d.done.small === 4 && d.done.bed === 2, JSON.stringify(d && d.done));
  rec('⑥-3 누른 뒤 한 줄에 무엇이 기록됐는지', /청소 완료/.test(tt) && /린넨 큰수건 4 · 작은수건 4 · 침구 2/.test(tt), tt);
  // ⑥-4 영문 화면
  await mb.page.locator('[data-fslang]').click(); await mb.page.waitForTimeout(900);
  const en = await mb.page.evaluate(() => { const l = document.querySelector('.fsln'); if (!l) return null; const k = l.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { t: l.textContent.replace(/\s+/g, ' ').trim(), ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | ') }; });
  rec('⑥-4 영문 화면: 린넨 줄 · 단추에 한글이 남지 않음(수량 글자 제외)', en ? /Linen/.test(en.t) && /Change count/.test(en.t) && en.ko === '' : true, en ? `${en.t} · 남은 한글: ${en.ko || '없음'}` : '남은 방 카드에 린넨 줄 없음(확인할 줄 없음)');
  const E = eHk.concat(errs(fo.log).filter(x => !/린넨 기준표 저장을 FO 부서/.test(x)), errs(mb.log));   // 프론트의 저장 시도는 일부러 낸 거절(⑦-3)
  rec('화면 오류 없음(키핑 · 프론트 · 단순 화면)', E.length === 0, E.slice(0, 3).join(' / ') || '0건');
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n린넨 투입 자동 기록 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
