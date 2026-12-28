// 2026-12-28 대표 추가 지시(결정 580 · 581): 인스펙 항목 「필수」 · 「일반」
//   필수를 모두 직접 골라야 [나머지 이상 없음]이 켜지고, 안 누른 일반 항목만 O로 저장된다. 필수를 저절로 O로 채우는 길이 없어야 한다
//   ① 필수 0 = 577 그대로  ② 필수 3 · 5: 꼬리표 · 꺼진 단추 → 누르면 그 줄로 · 저장 0  ③ 필수를 X로  ④ 청소 시작 전에 묻는 항목이 필수
//   ⑤ 기준표가 바뀐 뒤 남아 있던 답(판이 오름 / 판은 그대로인데 한 번에 채운 답)  ⑥ OWNER 「인스펙 항목」 카드에서 필수 켜기 · 저장 · 다시 읽기  ⑦ 영어
//   항목 · 이름은 지어낸 값(실제 필수 항목과 상관없음)
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const ZN = ['가짜 현관', '가짜 욕실', '가짜 세탁', '가짜 조명', '가짜 침실', '가짜 부엌', '가짜 거실', '가짜 TV', '가짜 벽', '가짜 기타'];
const items = [...Array(36)].map((_, i) => ({ id: 'i' + (i + 1), z: 'z' + (Math.min(9, Math.floor(i * 10 / 36)) + 1), t: `가짜 항목 ${i + 1} 확인하기`, sub: i % 5 ? '' : '가짜 설명(손으로 만져 보기)', en: `Fake item ${i + 1}`, to: i < 26 ? 'fm' : i < 34 ? 'hk' : i === 34 ? 'lost' : 'note', cat: i < 26 ? '기타' : '', when: 'all' }));
const CFG = { id: 'insp', on: true, since: '2026-11-01', days: 7, v: 3, seq: 60, zones: ZN.map((name, i) => ({ id: 'z' + (i + 1), name })), items };
const FM = 'i2', HK = 'i28', LOST = 'i35', NOTE = 'i36';
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
// 닫힘 신호(close)는 늦게 온다 — 그때 화면이 창의 답을 기기에 다시 적으므로, 신호가 끝난 뒤에 다음으로(먼저 저장 칸을 바꾸면 옛 답이 덮어 ⑤-2가 때때로 실패했다)
const closeDlg = p => p.evaluate(() => new Promise(r => { const d = document.getElementById('dlg'); if (!d || !d.open) return r(); d.addEventListener('close', () => setTimeout(r, 0), { once: true }); d.close(); }));
const shot = (p, n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);
const view = p => p.evaluate(() => { const d = document.getElementById('dlg'), q = s => [...d.querySelectorAll(s)], a = d.querySelector('.ipallb'), e = d.querySelector('.wkend, .ipend'), rows = q('.ipr'), rb = rows.length && rows[rows.length - 1].getBoundingClientRect(), ab = a && a.getBoundingClientRect();
  return { open: d.open, n: rows.length, vis: rows.filter(r => r.getBoundingClientRect().height > 0).length, zones: q('.ipzh').length, zbtn: q('button.ipzh,[data-inspz]').length, ok: q('.ipr.ok').length, bad: q('.ipr.bad').length, all: a ? a.textContent.trim() : '', allDis: a ? a.disabled : null, sub: ((d.querySelector('.ipall .sub') || {}).textContent || '').trim(),
    end: e ? e.textContent.trim() : '', endDis: e ? e.disabled : null, after: !!(ab && rb && ab.top >= rb.bottom), pos: a ? getComputedStyle(a.parentElement).position : '', hint: !!d.querySelector('.ipalls'), why: ((d.querySelector('.wkwhy,.ipwhy') || {}).textContent || '').trim() }; });

(async () => {
  const b = await chromium.launch();
  const A = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' }); const P = A.page; P.setDefaultTimeout(6000); await P.setViewportSize({ width: 390, height: 780 });
  const tap = async (s, w = 200) => { await P.locator(s).first().click(); await P.waitForTimeout(w); };
  const outs = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).slice(0, 5); }, D);
  rec('⓪ 시험 자료: 36항목 · 10구역 · 본관 퇴실 5', outs.length === 5 && items.length === 36, outs.join(','));
  // 청소 끝까지 마친 방(인스펙 단계)으로 준비 — 첫 방만 시작 상태
  await P.evaluate(async ([D, L, c]) => { const S = OPS.Svc, St = OPS.Store, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, hk = { role: 'HK', name: '오메이드', uid: 'u-m' };
    const lc = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}'); lc.insp = c; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(lc)); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1');
    const run = async (w, id, fn) => { window.__guardRole = w.role; await fn((await St.get('roomSvc', D + '__' + id)) || null, w); };
    for (const id of L) { await run(fo, id, (x, w) => S.checkout(D, id, x, w, { no: id.split('-')[1], b: 'main' })); await run(hk, id, (x, w) => S.start(D, id, x, w)); if (id !== L[0]) await run(hk, id, (x, w) => S.cleaned(D, id, x, w, null)); }
    window.__guardRole = ''; }, [D, outs, CFG]);
  const enter = async () => { await P.reload(); await P.waitForTimeout(800); const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(400); } await closeDlg(P);
    const all = P.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await P.waitForTimeout(300); } };
  const openR = async id => { await P.locator(`[data-work="${id}"]`).first().click(); await P.waitForTimeout(250); };

  const setCfg = f => P.evaluate(f => { const A = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg')); const c = A.insp; c.items.forEach(x => { delete x.must; x.when = f.pre && f.pre.includes(x.id) ? 'pre' : 'all'; if (f.must.includes(x.id)) x.must = true; }); if (f.v) c.v = f.v; localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify(A)); }, f);
  const tapOff = async () => { await P.locator('.ipallb').first().click({ force: true }); await P.waitForTimeout(500); };   // aria-disabled라 Playwright는 '꺼짐'으로 보고 기다린다 — 실제 손가락 누름처럼 누름
  const mv = () => P.evaluate(() => { const d = document.getElementById('dlg'), a = d.querySelector('.ipallb'); return { open: d.open, tags: [...d.querySelectorAll('.ipmust')].map(x => x.closest('.ipr').dataset.iprow), lab: a ? a.textContent.trim() : '', off: a ? a.getAttribute('aria-disabled') === 'true' : null, sub: ((d.querySelector('.ipall .sub') || {}).textContent || '').trim(), ok: d.querySelectorAll('.ipr.ok').length, bad: d.querySelectorAll('.ipr.bad').length, fl: (d.querySelector('.wkflash') || { dataset: {} }).dataset.iprow || '', end: ((d.querySelector('.wkend, .ipend') || {}).textContent || '').trim() }; });
  const [O0, O1, O2, O3, O4] = outs; let v, d;
  await enter(); await openR(O1); v = await mv();
  rec('① 필수 0개(칸 없음): 꼬리표 없음 · [전체 이상 없음] 켜짐', !v.tags.length && v.lab === '전체 이상 없음' && !v.off, JSON.stringify(v)); await closeDlg(P);

  // ② 필수 3
  await setCfg({ must: ['i4', 'i20', 'i30'] }); await enter(); await openR(O1); v = await mv(); await shot(P, 'm1-must');
  rec('②-1 필수 3: 꼬리표 3줄 · 모두 빈칸 · 이름은 처음부터 [나머지 이상 없음] · 꺼짐 · "필수 3개를 먼저 골라 주세요"', v.tags.join() === 'i4,i20,i30' && !v.ok && v.lab === '나머지 이상 없음' && v.off && /필수 3개를 먼저/.test(v.sub), JSON.stringify(v));
  await tapOff(); v = await mv();
  rec('②-2 꺼진 단추를 누르면 저장하지 않고 첫 필수 줄로', v.open && v.fl === 'i4' && !v.ok && !(await svcDoc(P, O1)).inspM, JSON.stringify(v));
  await tap('[data-inspa="ok.i4"]'); await tap('[data-inspa="ok.i30"]'); await tapOff(); v = await mv();
  rec('②-3 하나 남으면 그 줄로 · "필수 1개"', v.fl === 'i20' && /필수 1개/.test(v.sub) && v.off && !(await svcDoc(P, O1)).inspM, JSON.stringify(v));
  await P.evaluate(() => document.querySelector('.ipallb').scrollIntoView({ block: 'center' })); await shot(P, 'm2-left');
  for (const th of ['light', 'dark']) { const c = await P.evaluate(async th => { document.documentElement.dataset.theme = th; await new Promise(r => setTimeout(r, 400)); document.getAnimations().forEach(x => { try { x.finish(); } catch (e) {} }); const b = document.querySelector('.ipallb'), g = getComputedStyle(b), cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), px = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }, L = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, f = L(px(g.color)), k = px(g.backgroundColor), h = L(k); return { r: (Math.max(f, h) + .05) / (Math.min(f, h) + .05), a: k[3], fg: g.color, bg: g.backgroundColor }; }, th); rec(`②-6 꺼진 단추 글자 대비 4.5 이상(${th})`, c.a === 255 && c.r >= 4.5, JSON.stringify(c)); }
  // ③ 필수를 X로(시설 업무) — 고른 것으로 침
  await tap('[data-inspa="bad.i20"]', 500); v = await mv();
  rec('③-1 필수를 X로 골라도 고른 것 → 단추 켜짐 · 안 누른 일반 33', !v.off && v.lab === '나머지 이상 없음' && /33개를 O로/.test(v.sub), JSON.stringify(v));
  await tap('.ipallb', 700); d = await svcDoc(P, O1);
  rec('③-2 저장: X 1(필수) 유지 · O 35 · 한 번에 33(일반만)', d.inspM && d.inspM.ok.length === 35 && d.inspM.bad.length === 1 && d.inspM.bad[0].i === 'i20' && d.inspM.all === 33, JSON.stringify(d.inspM && { ok: d.inspM.ok.length, bad: d.inspM.bad, all: d.inspM.all }));

  // ② 필수 5 · 모두 하나씩
  await setCfg({ must: ['i1', 'i9', 'i20', 'i30', 'i35'] }); await enter(); await openR(O2); v = await mv();
  rec('②-4 필수 5: 꼬리표 5 · 꺼짐', v.tags.length === 5 && v.off && /필수 5개/.test(v.sub), JSON.stringify(v));
  for (const k of ['i1', 'i9', 'i20', 'i30', 'i35']) await tap(`[data-inspa="ok.${k}"]`, 80);
  v = await mv(); await tap('.ipallb', 700); d = await svcDoc(P, O2);
  rec('②-5 5개를 고르면 켜짐 → 저장 O 36 · 한 번에 31 · 누름 6번', !v.off && d.inspM && d.inspM.ok.length === 36 && d.inspM.all === 31, JSON.stringify(d.inspM && { all: d.inspM.all }));

  // ⑤ 남아 있던 답: 판이 오르면 버림 · 판이 그대로면 사람이 누른 것만 남고, 한 번에 채운 것(q)은 필수에서 빈칸
  await openR(O3); await tap('[data-inspa="ok.i1"]', 100); await closeDlg(P);
  await setCfg({ must: ['i1', 'i2'], v: 4 }); await enter(); await openR(O3); v = await mv();
  rec('⑤-1 판이 오른 뒤: 옛 답은 버려져 필수 2개 모두 다시 고름', !v.ok && v.off && /필수 2개/.test(v.sub), JSON.stringify(v)); await closeDlg(P);
  await P.evaluate(([D, id]) => localStorage.setItem('opsFrameUi:insp:' + D + ':' + id, JSON.stringify({ v: 4, t0: Date.now(), ans: { i1: { a: 'ok', q: 1 }, i2: { a: 'ok' }, i3: { a: 'ok', q: 1 } } })), [D, O3]);
  await enter(); await openR(O3); v = await mv(); await tapOff(); const v5 = await mv();
  rec('⑤-2 판이 그대로인데 한 번에 채워졌던 답: 필수 i1은 빈칸(저장 막힘) · 직접 누른 i2는 그대로', v.off && /필수 1개/.test(v.sub) && v5.fl === 'i1' && v.ok === 2 && !(await svcDoc(P, O3)).inspM, JSON.stringify([v, v5])); await closeDlg(P);

  // ④ 청소 시작 전에 묻는 항목이 필수(O0 = 아직 청소 중 → 새로 시작할 방이 필요해 창만 엶)
  await setCfg({ must: ['i7'], pre: ['i7', 'i8'], v: 5 }); await enter();
  
  await P.evaluate(([D, id]) => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc')), x = L[D + '__' + id]; delete x.start; delete x.cleaned; localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(L)); }, [D, O4]);
  await enter(); await P.locator(`[data-fsrow="${O4}"] [data-svc="start"]`).first().click(); await P.waitForTimeout(700); v = await mv();
  rec('④-0 룸메이드 [▶ 시작] → 「청소 기록」에 필수 꼬리표 · 안내("필수 1개는 직접") · 아직 단추 없음', v.open && v.tags.join() === 'i7' && !v.lab && /「필수」 1개는 직접/.test(await P.evaluate(() => document.querySelector('.ipalls').textContent)), JSON.stringify(v)); await closeDlg(P);
  // 청소 중에 고른 필수 답은 인스펙 단계까지 이어진다
  await P.locator(`[data-work="${O4}"]`).first().click(); await P.waitForTimeout(250); await tap('[data-inspa="ok.i7"]'); await closeDlg(P);
  await P.evaluate(async ([D, id]) => { window.__guardRole = 'HK'; await OPS.Svc.cleaned(D, id, await OPS.Store.get('roomSvc', D + '__' + id), { role: 'HK', name: '오메이드', uid: 'u-m' }, null); window.__guardRole = ''; }, [D, O4]);
  await enter(); await openR(O4); v = await mv(); await tap('.ipallb', 700); d = await svcDoc(P, O4);
  rec('④-1 청소 중에 고른 「청소 시작 때」 필수 답이 남아 단추가 켜져 있고 저장됨(한 번에 35)', !v.off && v.ok === 1 && d.inspM && d.inspM.ok.length === 36 && d.inspM.all === 35, JSON.stringify(v));
  // 따로 뜨는 「청소 시작 전 확인」 창은 지금 화면에서 열리는 길이 없다(단순 화면은 늘 「청소 기록」) — 그림 함수만 본다
  const pr = await P.evaluate(() => { const H = OPS.HkInsp, c = H.norm(JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg')).insp), g = ans => { const t = document.createElement('div'); t.innerHTML = H.dlg(c, { title: 'x', kind: 'out', phase: 'pre', ans }, false); const x = t.querySelector('.ipallb'); return [t.querySelectorAll('.ipr').length, x.textContent, x.getAttribute('aria-disabled')]; }; return [g({}), g({ i7: { a: 'ok' } })]; });
  rec('④-2 「청소 시작 전 확인」 그림: 2항목 · 필수를 고르기 전 꺼짐 → 고르면 켜짐', JSON.stringify(pr) === JSON.stringify([[2, '나머지 이상 없음', 'true'], [2, '나머지 이상 없음', null]]), JSON.stringify(pr));

  // ⑦ 영어
  await setCfg({ must: ['i4', 'i20', 'i30'], v: 6 }); await enter(); await P.evaluate(() => OPS.I18n.set('en')); await P.waitForTimeout(300);
  const ko = () => P.evaluate(() => { const k = document.getElementById('dlg').cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | '); });
  await openR(O0); const k0 = await ko(); await closeDlg(P); await openR(O3); await P.waitForTimeout(200); const k1 = await ko(); const e = await P.evaluate(() => ({ tag: document.querySelector('.ipmust').textContent, b: document.querySelector('.ipallb').textContent, s: document.querySelector('.ipall .sub').textContent })); await shot(P, 'm3-en');
  rec('⑦ 영어: Must check · Rest is good · 한글 0', e.tag === 'Must check' && e.b === 'Rest is good' && /Answer the 3 must-check/.test(e.s) && !k0 && !k1, JSON.stringify([e, k0, k1]));
  for (const w of [390, 360]) { await P.setViewportSize({ width: w, height: 740 }); await P.waitForTimeout(100); const o = await P.evaluate(() => { const x = document.getElementById('dlg'); return x.scrollWidth - x.clientWidth; }); rec(`⑦-2 폭 ${w} 넘침 0`, o <= 1, o); }
  rec('화면 오류 0', !errs(A.log).length, errs(A.log).slice(0, 2).join(' | '));

  // ⑥ 기준표 카드(순수 함수 + 실제 카드 그림): OWNER만 고침
  const cd = await P.evaluate(() => { const H = OPS.HkInsp, s = JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg')).insp; let E = H.setField(s, 'must', 'i5', true); E = H.setField(E, 'must', 'i4', false); const o = H.norm(JSON.parse(JSON.stringify(H.forSave(E, s, {}, '2026-12-02'))));
    const m = o.items.filter(x => x.must).map(x => x.id).join(), t = document.createElement('div'); t.innerHTML = H.cfgCard(o, null, true); const r = document.createElement('div'); r.innerHTML = H.cfgCard(o, null, false);
    return { m, v: [s.v, o.v], box: t.querySelectorAll('[data-inspf^="must."]').length, on: [...t.querySelectorAll('[data-inspf^="must."]')].filter(x => x.checked).length, ro: r.querySelectorAll('input,select').length, roN: (r.innerHTML.match(/<b>필수<\/b>/g) || []).length }; });
  rec('⑥ 「인스펙 항목」 카드: 필수 켜기 · 끄기가 저장본에 남음 · 판 +1 · 칸 36 · 보기만인 사람은 고치는 칸 0', cd.m === 'i5,i20,i30' && cd.v[1] === cd.v[0] + 1 && cd.box === 36 && cd.on === 3 && cd.ro === 0 && cd.roN === 3, JSON.stringify(cd));
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n인스펙 필수 항목 시험: ${R.length}항목 중 통과 ${R.length - f} · 실패 ${f}`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
