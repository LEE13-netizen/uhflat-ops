// 2026-12-12 청소 작업 화면 — 대표 지시(Ops 5기 02:40:56 UTC) "룸메이드가 자기 담당 객실 청소 시작을 누르면 체크리스트와, 수건 비치 현황을 기록 할 수 있게"
//   인스펙 항목과 린넨 기준표가 둘 다 있을 때(ui-insp = 인스펙만 · ui-linen = 린넨만 · ui-fieldsimple = 둘 다 없음은 각 시험)
//   ① 재실 방: [▶ 시작] 1번 → 「청소 기록」 창이 바로: ① 인스펙 ② 수건 · 린넨 · [청소 완료](다 채워야 켜짐 · 무엇이 남았는지 한 줄)
//   ② 창을 닫아도 센 수건 · 누른 답이 남음 → [기록 이어 하기 ▶]
//   ③ [청소 완료] 1번 = 완료 + 린넨(센 값) + 인스펙이 한 기록에
//   ④ 퇴실 방(결정 204 · 217): [▶ 시작] → 같은 창 → [✔ 청소 완료](청소 끝 + 린넨) → 같은 창 [✔ 체크 끝 · 인스펙 대기](룸메이드 체크 inspM)
//      → 부서장 · 하우스맨 「인스펙 대기」 [체크 보기 · 인스펙 ▶] → [✔ 인스펙 완료](insp) → 룸메이드 줄 [✔ 입실 가능]
//   ⑤ 누르는 횟수(퇴실 방, 항목 n개, 룸메이드): 시작 1 + 항목 n + 린넨 9(2026-12-13 8품목 · 타입별 표 없는 방) + 청소 완료 1 + 체크 끝 1 + 입실 가능 1(부서장 · 하우스맨 2번은 따로) — 전에는 시작 · 끝 · [이대로 청소 끝] · [인스펙 ▶] · 입실 가능 등 창 3개
//   ⑥ 휴대폰: 가로 넘침 0 · 단추 높이 44px 이상 · 화면 오류 0
//   시험 자료 · 항목은 지어낸 값("가짜 …"). 로컬 저장 + 서버 규칙 흉내(guard-shim) — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const snap = async (page, name) => { if (!process.env.SHOT) return; await page.screenshot({ path: `${process.env.SHOT}/${name}.png` }); };   // 전후 그림(PR용)
let taps = 0;
const tap = async (page, sel) => { await page.locator(sel).first().click(); taps++; await page.waitForTimeout(250); };
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' } };
  const room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, room(id)); else await S.request(D, id, cur, w, a[0]);
  }
  window.__guardRole = '';
}, [D, steps]);
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'), b = d.querySelector('.wkend');
  return { open: d.open, h: T0((d.querySelector('h3') || {}).textContent), secs: [...d.querySelectorAll('.wksec h4')].map(x => T0(x.textContent)), end: b ? T0(b.textContent) : '', dis: b ? b.disabled : null, why: T0((d.querySelector('.wkwhy') || {}).textContent),
    ip: d.querySelectorAll('[data-inspa]').length, ln: d.querySelectorAll('[data-lnc]').length, oldEnd: d.querySelectorAll('[data-inspend], [data-lncok]').length };
  function T0(s) { return String(s || '').replace(/\s+/g, ' ').trim(); } });
const PASTE = ['가짜 현관 확인', '가짜 이전 손님 물건 유무 (청소 전일 때만 확인)', '가짜 수건 채움'].join('\n');

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '')), stay: Object.keys(r).filter(k => r[k].stay && !/퇴실/.test(r[k].stay)) }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), [O1] = info.out.filter(x => x.startsWith('main-'));
  await prep(page, [...ms.slice(0, 6).map(id => ['FO', 'request', id, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }]), ['FO', 'checkout', O1]]);
  const cfg = await page.evaluate(async ([paste, D]) => { const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(paste)).cfg; c = H.zoneFrom(c, c.items[0].id, '현관'); c.items.forEach(x => { if (!x.to) x.to = 'hk'; }); const doc = H.forSave(c, null, { on: true }, D), ck = H.check(doc);
    await window.OPS.Store.set('linenCfg', H.DOC, doc);
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 1: { large: 1, small: 1, bed: 1 }, 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 }, 4: { large: 4, small: 4, bed: 2 } }, types: {}, short: {} });
    return { ok: ck.ok, why: ck.why || '', items: doc.items.map(x => ({ id: x.id, t: x.t, to: x.to, when: x.when })) }; }, [PASTE, D]);
  const iid = {}; cfg.items.forEach(x => { iid[x.t] = x.id; });
  rec('⓪ 시험 자료: 인스펙 3항목(1개는 청소 시작 때) + 린넨 기준표 · 본관 재실 · 퇴실 방', cfg.ok && cfg.items.length === 3 && ms.length >= 2 && !!O1, JSON.stringify(cfg).slice(0, 200));
  const data0 = await page.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property', 'tasks'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });

  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' });
  const P = mb.page;
  await P.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, data0);
  await P.reload(); await P.waitForTimeout(900);
  const pk = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await P.waitForTimeout(500); }
  await closeDlg(P);
  const all = P.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await P.waitForTimeout(500); }
  const [S1] = await P.evaluate(ids => ids.filter(id => document.querySelector(`[data-fsrow="${id}"] .fsgo[data-svc="start"]`)), ms.slice(0, 6));
  const A = (k, t) => `[data-inspa="${k}.${iid[t]}"]`;
  const openZones = () => P.evaluate(() => { const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => h.getAttribute('aria-expanded') !== 'true' && !/✔/.test(h.textContent)); if (z) z.click(); });
  const ans = async (k, t) => { if (!(await P.locator(A(k, t)).count())) { await openZones(); await P.waitForTimeout(200); } await tap(P, A(k, t)); };

  // ① 재실 방
  taps = 0;
  await tap(P, `[data-fsrow="${S1}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(400);
  let g = await dlg(P), d0 = await svcDoc(P, S1);
  rec('①-1 [▶ 시작] 1번 → 시작 저장 + 「청소 기록」 창이 바로(① 수건 · 린넨 · ② 인스펙 — 2026-12-19 결정 360 P4 실제 순서 · 맨 아래 단추 하나)', d0 && d0.start && !d0.done && g.open && /청소 기록/.test(g.h) && g.secs.length === 2 && /수건/.test(g.secs[0]) && /인스펙/.test(g.secs[1]) && g.ip > 0 && g.ln > 0 && g.oldEnd === 0, JSON.stringify(g));
  await snap(P, 'work-stay-open');
  rec('①-2 아무것도 안 누르면 [✔ 청소 완료] 꺼짐 · 남은 것을 한 줄로', g.dis === true && /청소 완료/.test(g.end) && /남은 항목/.test(g.why), `${g.end} · ${g.why}`);
  // ①-2b (2026-12-13 대표 지적 "인스펙 체크리스트 · 린넨 가독성 · 분리 안 됨") 두 단계 = 색 띠 카드 두 개 · 수건 숫자 = 한 줄(0~6 + 7+) · 넣은 수 숫자 칸은 접힘
  const lay = () => P.evaluate(() => { const d = document.getElementById('dlg'), q = s => [...d.querySelectorAll(s)];
    const tops = k => [...new Set(q(`[data-lnc^="rc.${k}."]`).map(x => Math.round(x.getBoundingClientRect().top)))].length;
    const bl = s => { const e = d.querySelector(s); return e ? getComputedStyle(e).borderLeftColor : ''; };
    return { cards: q('.wksec.wkin').length + ':' + q('.wksec.wkln').length, band: [...d.querySelectorAll('.wksec')].map(e => e.classList.contains('wkln') ? 'ln' : 'in').join() === 'ln,in' && q('.wksteps .wkst').length === 2 && ['.wksec.wkin', '.wksec.wkln'].every(x => parseFloat(getComputedStyle(d.querySelector(x)).borderLeftWidth) <= 1), rcLarge: q('[data-lnc^="rc.large."]').map(x => x.textContent.trim()).join(','), rows: tops('large'), ln: q('[data-lnc^="ln."]').length, diff: q('[data-lncdiff]').length, over: d.scrollWidth > d.clientWidth + 1 }; });
  let ly = await lay();
  rec('①-2b 수건 · 린넨 → 인스펙 순서 카드 두 개(v3 — 왼쪽 굵은 띠 없음, 위 단계 표시 2칸) · 큰수건 숫자 = 한 줄 0~6 + 7+ · 넣은 수 숫자 칸 접힘([다르게 넣었음 ▸]) · 가로 넘침 없음', ly.cards === '1:1' && ly.band && ly.rcLarge === '0,1,2,3,4,5,6,7+' && ly.rows === 1 && ly.ln === 0 && ly.diff === 1 && !ly.over, JSON.stringify(ly));
  await tap(P, '[data-lnc="rc.large.7"]'); ly = await lay();
  rec('①-2c [7+] → 7로 기록 + 7~10 칸이 열림', /7,8,9,10$/.test(ly.rcLarge) && (await P.evaluate(() => (document.querySelector('#dlg [data-lnc="rc.large.7"]') || {}).className || '')).includes('on'), ly.rcLarge);
  await tap(P, '[data-lnc="rc.large.2"]'); await tap(P, '[data-lncdiff]'); ly = await lay();
  rec('①-2d 다른 수로 고치면 다시 한 줄 · [다르게 넣었음 ▸] → 넣은 수 숫자 칸이 펼쳐짐', ly.rcLarge === '0,1,2,3,4,5,6,7+' && ly.ln > 0 && ly.diff === 0, JSON.stringify(ly));
  await ans('ok', '가짜 현관 확인'); await ans('ok', '가짜 수건 채움');
  g = await dlg(P);
  rec('①-3 인스펙을 다 눌러도 수건을 안 세면 꺼짐("걷은 수를 누르세요: 품목 이름")', g.dis === true && /걷은 수를 누르세요: .*타월/.test(g.why), g.why);
  // 2026-12-14 대표 지적 "인스펙 이후 청소완료가 아예 안 눌림": 꺼진 [청소 완료]를 누르면 빠진 첫 줄로 옮기고 노랗게 표시(전에는 무반응)
  await P.evaluate(() => { const d = document.getElementById('dlg'); d.scrollTop = 0; });
  await P.locator('#dlg .wkacts').click({ position: { x: 20, y: 10 } }); await P.waitForTimeout(700);
  const fl = await P.evaluate(() => { const e = document.querySelector('#dlg .lncr.wkflash, #dlg [data-lncsame].wkflash'), r = e && e.getBoundingClientRect(); return e ? { need: e.matches('.lncr.need, [data-lncsame]'), vis: r.top >= 0 && r.bottom <= innerHeight } : null; });
  rec('①-3b 꺼진 [✔ 청소 완료]를 누르면 → 빠진 린넨 줄로 옮겨 노랗게 표시(저장은 안 됨)', !!fl && fl.need && fl.vis && !((await svcDoc(P, S1)) || {}).done, JSON.stringify(fl));
  await tap(P, '[data-lnc="rc.large.2"]'); await tap(P, '[data-lnc="rc.small.2"]');
  // ② 닫았다 다시 열기
  await closeDlg(P); await P.waitForTimeout(300);
  const rowBtn = T(await P.evaluate(id => (document.querySelector(`[data-fsrow="${id}"] .fsgo`) || {}).textContent, S1));
  rec('②-1 창을 닫으면 완료 저장 없음 · 줄의 단추 = [기록 이어 하기 ▶]', !((await svcDoc(P, S1)) || {}).done && /이어 하기/.test(rowBtn), rowBtn);
  await tap(P, `[data-work="${S1}"]`);
  const kept = await P.evaluate(() => [...document.querySelectorAll('#dlg [data-lnc].on')].map(x => x.dataset.lnc));
  g = await dlg(P);
  rec('②-2 다시 열면 센 수건(큰 2 · 작은 2)과 누른 인스펙 답이 그대로', kept.includes('rc.large.2') && kept.includes('rc.small.2') && /2 \/ 2/.test(g.secs[1]), `${kept.join(',')} · ${g.secs[1]}`);
  // 2026-12-13 8품목: 침구는 6품목(타입별 표가 없는 방 = 침구가 들어가는 청소면 6줄 모두 셈)
  for (const k of ['mq', 'tq', 'ms', 'ts', 'pc', 'dc']) if (await P.locator(`[data-lnc="rc.${k}.0"]`).count()) await tap(P, `[data-lnc="rc.${k}.0"]`);   // 해당 없는 품목은 한 줄로 접힘(2026-12-14)
  await tap(P, '[data-lncsame="1"]');
  g = await dlg(P);
  rec('②-3 다 채우면 [✔ 청소 완료] 켜짐 · "모두 기록했습니다"', g.dis === false && /모두 기록했습니다/.test(g.why), `${g.end} · ${g.why}`);
  await snap(P, 'work-stay-full');
  const stayDirty = await P.locator('#dlg [data-hkdirty]').count();   // 2026-12-14 결정 231 ①: 재실 청소에는 [더티룸] 없음
  await tap(P, '[data-workend]'); await P.waitForTimeout(800);
  d0 = await svcDoc(P, S1);
  rec('③ [청소 완료] 1번 = 완료 + 린넨(센 값 · 회수와 같음) + 인스펙이 한 기록에', d0 && d0.done && d0.done.lnc && d0.done.lnc.m === 'same' && d0.done.large === 2 && d0.insp && d0.insp.kind === 'stay' && d0.insp.n === 2, JSON.stringify(d0 && { done: !!d0.done, lnc: d0.done && d0.done.lnc, insp: d0.insp && d0.insp.n }));

  // ④ 퇴실 방(결정 204: 청소 완료 · 인스펙 완료 · 입실 가능 따로)
  taps = 0;
  await tap(P, `[data-fsrow="${O1}"] .fsgo`); await P.waitForTimeout(500);
  g = await dlg(P);
  rec('④-1 퇴실 방 [▶ 시작] → 같은 창 · 청소 시작 때 항목 포함 3항목 · 단추 [✔ 청소 완료](수건을 세기 전 꺼짐 — 인스펙은 막지 않음)', g.open && /0 \/ 3/.test(g.secs[1]) && /청소 완료/.test(g.end) && !/입실 가능/.test(g.end) && g.dis === true && /걷은/.test(g.why), `${g.secs.join(' | ')} · ${g.end} · ${g.why}`);
  await ans('ok', '가짜 현관 확인'); await ans('ok', '가짜 이전 손님 물건 유무');
  for (const k of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { if (await P.locator(`[data-lnc="rc.${k}.2"]`).count()) await tap(P, `[data-lnc="rc.${k}.2"]`); }
  await tap(P, '[data-lncsame="1"]');
  const hts = await P.evaluate(() => [...document.querySelectorAll('#dlg .ipb button, #dlg .wkend, #dlg [data-lncsame]')].map(x => Math.round(x.getBoundingClientRect().height)));
  rec('⑥-1 휴대폰: 단추 높이 44px 이상 · 가로 넘침 없음', Math.min(...hts) >= 44 && !(await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `가장 낮은 단추 ${Math.min(...hts)}px`);
  // 2026-12-14 결정 231 ③: 퇴실 청소 단계 창에 [더티룸] — 켜고 [✔ 청소 완료] → 청소 끝 도장 cleaned.dirty(누름 수는 더티룸일 때만 +1이라 아래 ⑤ 셈에서 뺌)
  const wd = await P.locator('#dlg [data-hkdirty]').count(); if (wd) { await P.locator('#dlg [data-hkdirty]').first().click(); await P.waitForTimeout(300); }
  const wdOn = await P.evaluate(() => { const x = document.querySelector('#dlg [data-hkdirty]'); return x ? x.getAttribute('aria-pressed') : ''; });
  await tap(P, '[data-workend]'); await P.waitForTimeout(900);
  d0 = await svcDoc(P, O1); g = await dlg(P);
  rec('④-2b 청소 기록 창(퇴실 · 청소 단계)에 [더티룸] 1개 · 켜고 [✔ 청소 완료] → cleaned.dirty · 재실 청소 창에는 없음', wd === 1 && wdOn === 'true' && d0 && d0.cleaned && d0.cleaned.dirty === true && stayDirty === 0, `퇴실 ${wd} · ${wdOn} · 재실 ${stayDirty} · ${JSON.stringify(d0 && d0.cleaned && d0.cleaned.dirty)}`);
  rec('④-2 [✔ 청소 완료] = 청소 끝 + 린넨(청소 끝 도장)만 · 같은 창이 인스펙 단계([✔ 체크 끝 · 인스펙 대기], 2 / 3 — 누른 답 그대로)', d0 && d0.cleaned && d0.cleaned.lnc && !d0.done && !d0.insp && g.open && /체크 끝 · 인스펙 대기/.test(g.end) && /2 \/ 3/.test(g.secs[1]) && g.ln === 0, JSON.stringify(g).slice(0, 200));
  await snap(P, 'work-out-insp');
  await ans('ok', '가짜 수건 채움');
  await tap(P, '[data-workend]'); await P.waitForTimeout(900);
  d0 = await svcDoc(P, O1);
  const rowT = await P.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }, O1);
  rec('④-3 [✔ 체크 끝 · 인스펙 대기] = 룸메이드 체크(inspM · out · 3항목 · ✓ 3)만 · 최종 인스펙 · 입실 가능은 아직 · 줄 "인스펙 대기 — 부서장 · 하우스맨 확인"(단추 없음)', d0 && d0.inspM && d0.inspM.kind === 'out' && d0.inspM.n === 3 && d0.inspM.ok.length === 3 && !d0.insp && !d0.done && /인스펙 대기 — 부서장 · 하우스맨 확인/.test(rowT) && !(await P.locator(`[data-fsrow="${O1}"] .fsgo`).count()), JSON.stringify(d0 && { inspM: d0.inspM && d0.inspM.n, insp: !!d0.insp, done: !!d0.done }) + ' · ' + rowT.slice(0, 80));
  // 부서장 · 하우스맨(전체 화면 = 단순 화면 시험 표시를 끈 같은 기기): 「인스펙 대기」 → 체크 보기 → [✔ 인스펙 완료]
  const hv = async on => { await P.evaluate(on => { if (on) localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); else localStorage.removeItem('opsFrameUi:fieldSimpleTest'); }, on); await P.reload(); await P.waitForTimeout(900);
    const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } await closeDlg(P); };
  await hv(false);
  await P.evaluate(() => { const x = document.querySelector('[data-workb="main"], [data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await P.waitForTimeout(600); await closeDlg(P);
  await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(700);
  const wc = await P.evaluate(() => { const c = document.getElementById('inspWait'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });
  rec('④-4 부서장 · 하우스맨 화면 「인스펙 대기 1실」 · 그 방 줄 · 문제 없음', /인스펙 대기 1 ?실/.test(wc) && /문제 없음/.test(wc), wc.slice(0, 160));
  await P.locator(`[data-inspfin="${O1}"]`).click(); await P.waitForTimeout(400);
  const fd = await P.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, t: d.innerText.replace(/\s+/g, ' '), ok: d.querySelectorAll('.ipok li').length }; });
  rec('④-5 체크 보기 창: 룸메이드 체크 목록(항목 3개 · ✓ 3개 펼쳐 볼 수 있음) + [✔ 인스펙 완료]', fd.open && /항목 3개/.test(fd.t) && fd.ok === 3 && /인스펙 완료/.test(fd.t), fd.t.slice(0, 160));
  await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(900);
  d0 = await svcDoc(P, O1);
  // 2026-12-15 결정 223 = 가: [인스펙 완료]를 누르면 입실 가능도 함께(시설 업무가 없을 때)
  rec('④-6 [✔ 인스펙 완료 · 입실 가능] 1번 = 최종 인스펙(insp · 3항목 · 룸메이드 체크 그대로) + 입실 가능 · 대기 카드 사라짐', /인스펙 완료 · 입실 가능/.test(fd.t) && d0 && d0.insp && d0.insp.kind === 'out' && d0.insp.n === 3 && d0.inspM && d0.done && !(await P.locator('#inspWait').count()), JSON.stringify(d0 && { insp: d0.insp && d0.insp.n, done: !!d0.done }));
  await hv(true);
  const all2 = P.locator('[data-fsall="1"]'); if (await all2.count() && !(await P.locator(`[data-fsrow="${O1}"]`).count())) { await all2.first().click(); await P.waitForTimeout(500); }
  rec('④-7 룸메이드 줄에 [✔ 입실 가능]이 남지 않음(이미 완료)', !(await P.locator(`[data-fsrow="${O1}"] .fsgo[data-svc="done"]`).count()) && d0 && d0.done, d0 && d0.log[0].act);
  // 2026-12-13 8품목: 이 시험 방은 타입별 기본 수량 표가 없는 방 → 침구 6품목을 모두 셈(수건 2 + 침구 6 + 회수와 같음 1 = 9). 표가 있으면 그 방에 없는 품목은 "해당 없음"이라 줄어든다(ui-linen ⑤-2)
  rec('⑤ 룸메이드 누른 횟수(퇴실 방, 3항목, 타입별 표 없는 방): 시작 1 + 항목 3 + 린넨 9(수건 2 + 침구 6 + 회수와 같음 1) + 청소 완료 1 + 체크 끝 1 = 15번(창 하나, 입실 가능은 부서장 [인스펙 완료 · 입실 가능]에 함께 — 결정 223, 부서장 2번은 따로)', taps === 15, `${taps}번`);
  rec('⑥-2 화면 오류 없음 · 서버 규칙 흉내 거절 0건', errs(mb.log).length === 0 && errs(log).length === 0 && (await P.evaluate(() => (window.__guardViol || []).length)) === 0, errs(mb.log).concat(errs(log)).slice(0, 2).join(' | '));
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n청소 작업 화면 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
