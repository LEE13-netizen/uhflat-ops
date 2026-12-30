// 2026-12-07 린넨 투입 기록 → 2026-12-09 대표 지시로 "룸메이드가 실제로 센 값을 직접 입력"으로 바꿈(Ops 질문 122 = 나 · 123 = 가 · 124 = 가) — DB 변경 없음
//   (2026-12-08 대표 결정) 인실은 객실 타입(예약표 시트의 타입)으로 안다 — 기준표의 "타입 → 인실" 연결표
//   ① 기준표가 없을 때: 화면은 예전 그대로(수건 고르는 칸) · 재고 화면에 "린넨 기준표 없음" · 완료해도 린넨 표시 없음(미입력) · 세기 창도 안 뜸
//   ② 기준표(재고 화면): 인실별 기본 수량 저장 · 객실 타입별 인실 · "인실 모르는 방 n실" 경고
//   (2026-12-22 대표 결정) 기본값 + 다를 때만: ③ [완료] = 기록 창(이 방 기본 한 줄 · [이상 없음 — 기본대로] · [다르게 넣었음]) → [이대로 완료] · 아무것도 안 누르면 막힘 · lnc.m = std(자동값) / diff + cnt(사람이 정한 칸)
//   ④ 투입을 다르게 · 기본과 2개 넘게 다르면 부서장 화면 모음 · 창을 닫으면 저장 안 됨 · 인실 모르는 방도 센 값이 남음
//   ⑤ 퇴실 방: [청소 끝]에서 세고 → [입실 가능] 때 그 값이 그대로 따라감(다시 세지 않음)
//   ⑥ 룸메이드 단순 화면(휴대폰 · 영문): [▶ 시작] → 「청소 기록」 창(2026-12-12 — 인스펙 · 수건 한 화면) → 세기 → [청소 완료] · 누른 뒤 한 줄 · 가로 넘침 없음
//   (2026-12-13 대표 지시) 품목 8개(바스 · 페이스 · 매트리스 커버 퀸/싱글 × 침대/토퍼 · 베개 커버 · 이불 커버), 기본 수량 = 객실 타입별 표(tsets) · 인실별 표는 수건만
//   ⑦ 재고 화면 "오늘 객실 투입" 합계 · 미입력 수 · 프론트는 기준표를 고칠 수 없음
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
  let card = await page.evaluate(() => { const c = document.getElementById('lnCard'); return c ? { warn: (document.querySelector('#stockCard .lnauto .lnwarn') || {}).textContent || '', inputs: c.querySelectorAll('#lnSetForm input').length, tot: (document.querySelector('#stockCard .lntot') || {}).textContent || '' } : null; });
  rec('①-3 재고 화면 「린넨 기준표」: "린넨 기준표 없음 — 자동으로 기록되지 않습니다" · 오늘 미입력 1실', card && /린넨 기준표 없음/.test(card.warn) && /자동으로 기록되지 않습니다/.test(card.warn) && /미입력 1실/.test(card.tot), card ? `${card.warn} / ${card.tot}` : '카드 없음');

  // ② 기준표 넣기
  rec('②-0 인실별 표는 수건 2칸만(침구 칸 없음)', !(await page.locator('#lns-2-bed').count()) && (await page.locator('#lnSetForm input').count()) === 12, '');
  await page.fill('#lns-2-large', '2'); await page.fill('#lns-2-small', '2');
  await page.fill('#lns-4-large', '4'); await page.fill('#lns-4-small', '4');
  await page.click('#lnSetForm button[type=submit]'); await page.waitForTimeout(500);
  let c = await cfg(page), tt = await toastT(page);
  rec('②-1 인실별 기본 수량 저장(쓴 인실만) · 누른 뒤 한 줄', c && JSON.stringify(c.sets) === JSON.stringify({ 2: { large: 2, small: 2 }, 4: { large: 4, small: 4 } }) && /인실별 기본 수량을 저장했습니다\(2인실 · 4인실\)/.test(tt) && /자동으로 기록됩니다/.test(tt), tt);
  const cnt = await page.evaluate(() => { const R = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms); return { total: R.length, annex: R.filter(r => r.b !== 'main').length, ns: R.filter(r => r.type).length, main: R.filter(r => r.b === 'main').length }; });
  const total = cnt.total, n2 = cnt.main - cnt.ns - 2;   // 본관 중 "시험 더블" = 본관 − 창고류 − S2 − 빈 타입 1
  let warn = await page.evaluate(() => (document.querySelector('#stockCard .lnauto .lnwarn') || {}).textContent || '');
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
  warn = await page.evaluate(() => (document.querySelector('#stockCard .lnauto .lnwarn') || {}).textContent || ''); ty = await tyT();
  rec('②-6 경고가 남은 것만: 인실을 정하지 않은 타입 n실(표에서 정함) + 타입이 빈 방 1실 · 저장된 타입에는 "미리 채움" 표시가 없어짐', new RegExp(`인실 모르는 방 ${cnt.annex + 1}실`).test(warn) && new RegExp(`인실을 정하지 않은 타입 ${cnt.annex}실`).test(warn) && /타입이 빈 방 1실/.test(warn) && !row(TY2).pre && row(TY2).v === '2' && row(TYF).v === '4', warn.slice(0, 170));
  const sum = await page.evaluate(() => [...document.querySelectorAll('#lnCard p.sub')].map(x => x.textContent).find(x => /인실 \d+실/.test(x)) || '');
  rec('②-7 타입별 인실 요약(인실마다 몇 실)', new RegExp(`2인실 ${n2}실 · 4인실 1실 · 해당 없음 ${cnt.ns}실`).test(sum), sum);
  // ②-7b 객실 타입별 기본 수량(8품목): 더블 = 퀸 침대 1 · 베개 2 · 이불 1 / 패밀리 = 싱글 침대 2 + 토퍼 2 · 베개 2 · 이불 2(퀸 없음 = 0)
  const tsSet = async (t, v) => { for (const k of Object.keys(v)) await page.fill(`#lnTSetForm input[data-lnts="${t}"][data-k="${k}"]`, String(v[k])); };
  const tsHead = await page.evaluate(() => [...document.querySelectorAll('#lnTSetForm thead th')].map(x => x.textContent.trim()).slice(1).join(','));
  await tsSet(TY2, { large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 });
  await tsSet(TYF, { large: 4, small: 4, mq: 0, tq: 0, ms: 2, ts: 2, pc: 2, dc: 2 });
  await page.click('#lnTSetForm button[type=submit]'); await page.waitForTimeout(500);
  c = await cfg(page); tt = await toastT(page);
  rec('②-7b 타입별 기본 수량 표: 8품목 머리 · 쓴 타입만 저장 · 창고(해당 없음) 줄 없음 · 누른 뒤 한 줄', tsHead === '바스 타월,페이스 타월,매트리스 커버 퀸(침대),매트리스 커버 퀸(토퍼),매트리스 커버 싱글(침대),매트리스 커버 싱글(토퍼),베개 커버,이불 커버'
    && c.tsets && JSON.stringify(c.tsets[TY2]) === JSON.stringify({ large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 }) && c.tsets[TYF].ms === 2 && Object.keys(c.tsets).length === 2 && !(await page.locator('#lnTSetForm input[data-lnts="창고"]').count())
    && /타입별 기본 수량을 저장했습니다\(타입 2개\)/.test(tt) && JSON.stringify(c.sets[2]) === JSON.stringify({ large: 2, small: 2 }), `${tsHead} / ${tt}`);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  rec('②-8 기준표 카드 가로 넘침 없음(데스크톱)', !over, '');

  // ③ 재실 청소 줄 · 세기 창
  await go(page, 'svc'); await page.waitForTimeout(700);
  r1 = await rowOf(page, S1); let r2 = await rowOf(page, S2);
  rec('③-1 일반 청소(더블): "린넨: [완료]를 누르고 [이상 없음] 1번 … (기본 바스 2 · 페이스 2)" — 침구는 0이라 안 보임 · [수량 고치기] 없음', r1 && /린넨: \[완료\]를 누르고 \[이상 없음\] 1번, 다르면 고칩니다/.test(r1.ln) && /기본 바스 2 · 페이스 2\)/.test(r1.ln) && !r1.edit && r1.sel === 0, r1 ? r1.ln : '줄 없음');
  rec('③-2 전체 청소(패밀리): 참고 기본 "바스 4 · 페이스 4 · 싱글 커버 2 · 싱글 토퍼 커버 2 · 베개 커버 2 · 이불 커버 2"', r2 && /기본 바스 4 · 페이스 4 · 싱글 커버 2 · 싱글 토퍼 커버 2 · 베개 커버 2 · 이불 커버 2/.test(r2.ln), r2 ? r2.ln : '줄 없음');
  const dlgT = p => p.evaluate(() => { const d = document.getElementById('dlg'), q = s => [...d.querySelectorAll(s)], ok = d.querySelector('[data-lncok]');
    return { open: d.open, t: d.textContent.replace(/\s+/g, ' '), ok: ok ? { dis: ok.disabled, t: ok.textContent.trim() } : null, pick: (d.querySelector('[data-lnpick][aria-pressed="true"]') || { dataset: {} }).dataset.lnpick || '', picks: q('[data-lnpick]').length, na: q('.lncr.na').length, stp: q('.lncr.stp').length,
      pads: q('.lnpad').length, h: q('[data-lnpick], .lnpad, [data-lnst]').map(x => Math.round(x.getBoundingClientRect().height)) }; });
  const tap = (p, sel) => p.locator('#dlg ' + sel).click();
  let taps = 0; const T1 = async (p, sel) => { taps++; await tap(p, sel); };
  await page.locator(`.srow [data-svc="done"][data-id="${S1}"]`).click(); taps = 1; await page.waitForTimeout(400);
  let dg = await dlgT(page);
  rec('③-3 [완료] → 기록 창(저장 전): "이 방 기본 바스 2 · 페이스 2" 한 줄 + 단추 둘(44px 이상) · 숫자 칸 0 · 아무것도 안 고르면 [이대로 완료] 막힘(안 적은 것과 이상 없음 구분)', dg.open && /린넨 기록/.test(dg.t) && /이 방 기본 바스 2 · 페이스 2/.test(dg.t) && dg.picks === 2 && dg.pick === '' && dg.pads === 0 && dg.stp === 0 && dg.h.every(h => h >= 44) && dg.ok && dg.ok.dis && !((await svcDoc(page, S1)) || {}).done, `${dg.ok && dg.ok.t} · ${dg.h}`);
  await T1(page, '[data-lnpick="std"]'); dg = await dlgT(page);
  rec('③-4 [이상 없음 — 기본대로] 1번 → [이대로 완료] 켜짐 · 고른 단추 글자가 읽힘(누른 뒤 :hover에도 바탕 ≠ 글자)', dg.pick === 'std' && !dg.ok.dis && (await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#dlg [data-lnpick].on')), l = x => { const m = x.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; }, a = l(c.color), b = l(c.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5; })), dg.t.slice(0, 200));
  // ③-4b 세기 창 안 [🗑 폐기 적기] → 이 방 · 동으로 적힘 → 저장하면 기록 창으로 돌아옴(고른 것 그대로)
  await tap(page, '[data-lgroom]'); await page.waitForTimeout(200);
  const dRoom = await page.evaluate(() => document.getElementById('dlgBody').textContent.replace(/\s+/g, ' '));
  await tap(page, '[data-lgi="large"]'); await tap(page, '[data-lgw="torn"]'); await tap(page, '[data-lgsave]'); await page.waitForTimeout(500);
  const lg = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenLog') || '[]').filter(r => r.kind === 'discard'));
  dg = await dlgT(page);
  rec('③-4b 세기 창 안 [폐기 적기] → 창 제목에 이 방 · 저장 = 객실 · 동 채운 폐기 · 기록 창으로 돌아오고 고른 것 그대로', /폐기 · 오염 · 분실 적기/.test(dRoom) && dRoom.includes(no(S1)) && lg.length === 1 && lg[0].room === no(S1) && lg[0].b === 'main' && lg[0].item === 'large' && /린넨 기록/.test(dg.t) && dg.pick === 'std', `${JSON.stringify(lg[0] || {}).slice(0, 140)} · 기록 창 ${/린넨 기록/.test(dg.t)} · 고른 것 ${dg.pick}`);
  await T1(page, '[data-lncok]'); await page.waitForTimeout(700);
  d = await svcDoc(page, S1);
  rec(`③-6 저장: 투입 std(2 · 2 · 0) · 회수(2 · 2 · 0) · lnc std(자동값 표시) · 사람이 정한 칸 0 — 한 방 누름 ${taps}번(완료 1 + 이상 없음 1 + 이대로 1, 바꾸기 전 5번)`, d && d.done && d.done.ln === 'std' && d.done.large === 2 && d.done.small === 2 && d.done.bed === undefined && d.done.mq === 0 && d.done.dc === 0 && d.done.rc && d.done.rc.large === 2 && d.done.rc.small === 2 && d.done.rc.pc === 0 && d.done.rc.m === 'std' && d.done.lnc && d.done.lnc.m === 'std' && d.done.lnc.dev.length === 0 && d.done.lnc.cnt.length === 0 && d.done.by && taps === 3, JSON.stringify(d && d.done));
  const doneT = await page.evaluate(id => { const x = [...document.querySelectorAll('.srow')].find(r => r.querySelector(`[data-id="${id}"]`)); return x ? x.textContent.replace(/\s+/g, ' ') : ''; }, S1);
  rec('③-7 완료된 줄에 무엇이 기록됐는지 · 기본값인지 보임', /린넨 바스 2 · 페이스 2 \(기본대로\)/.test(doneT), (doneT.match(/완료.{0,80}/) || [''])[0]);

  // ④ 다르게 넣음 · 기본과 크게 다름 · 닫으면 저장 안 됨 · 인실 모르는 방
  await page.locator(`.srow [data-svc="done"][data-id="${S3}"]`).click(); await page.waitForTimeout(400);
  await tap(page, '[data-lnpick="std"]'); await page.locator('#dlgX').click(); await page.waitForTimeout(300);
  rec('④-1 창을 닫으면(×) 완료도 린넨도 저장 안 됨', !((await svcDoc(page, S3)) || {}).done, '');
  await page.locator(`.srow [data-svc="done"][data-id="${S3}"]`).click(); await page.waitForTimeout(400);
  dg = await dlgT(page); const bed3 = /이 방 기본 바스 2 · 페이스 2 · 퀸/.test(dg.t) ? 1 : 0;   // 이 방의 청소 종류(청소표)에 따라 침구가 들어가는지(들어가면 더블 = 퀸 1 · 베개 2 · 이불 1)
  rec('④-2 다시 열면 처음부터(앞서 고른 것 없음)', dg.ok.dis && dg.pick === '', dg.ok.t);
  await tap(page, '[data-lnpick="diff"]'); dg = await dlgT(page);
  rec('④-3 [다르게 넣었음] → 품목마다 기본값이 채워진 −/+ 줄(44px 이상) · 아무것도 안 고치면 막힘("같으면 [이상 없음]") · 해당 없는 품목은 접힌 한 줄', dg.pick === 'diff' && dg.stp === (bed3 ? 5 : 2) && dg.h.every(h => h >= 44) && dg.ok.dis && dg.na === 1, `${dg.stp}줄 · ${dg.ok.t} · 접힌 줄 ${dg.na}`);
  await tap(page, '[data-lnst="ln.large.1"]'); await tap(page, '[data-lnst="ln.small.-1"]'); dg = await dlgT(page);
  rec('④-3b 넣은 수 +1 / −1 → 걷은 수는 기본값 그대로(2 · 2) — 두 값이 글로 보임', !dg.ok.dis && /걷은 수는 기본대로입니다/.test(dg.t) && /기록할 값 — 넣은 것 바스 3 · 페이스 1.*걷은 것 바스 2 · 페이스 2/.test(dg.t), dg.t.slice(-260));
  await tap(page, '[data-lnsplit]'); for (let i = 0; i < 3; i++) await tap(page, '[data-lnst="rc.large.1"]');
  dg = await dlgT(page);
  rec('④-3c [걷은 수도 다름] → 걷은 수만 따로(5) · 넣은 수 그대로(3)', /넣은 것 바스 3 · 페이스 1.*걷은 것 바스 5 · 페이스 2/.test(dg.t), dg.t.slice(-260));
  await tap(page, '[data-lncok]'); await page.waitForTimeout(700);
  d = await svcDoc(page, S3);
  rec('④-4 저장: 투입 edit(3 · 1) · 회수(5 · 2) · lnc diff · 사람이 정한 칸 = 바스 · 페이스 투입 + 바스 회수 3칸(침구는 기본대로) · 기본과 2개 넘게 다른 칸 = 회수 큰수건', d && d.done && d.done.ln === 'edit' && d.done.large === 3 && d.done.small === 1 && d.done.mq === bed3 && d.done.pc === 2 * bed3 && d.done.rc.large === 5 && d.done.rc.small === 2 && d.done.lnc.m === 'diff' && d.done.lnc.cnt.join() === 'ln.large,ln.small,rc.large' && JSON.stringify(d.done.lnc.dev) === '["rc.large"]', JSON.stringify(d && d.done));
  const rn = await page.evaluate(id => { const sw = document.querySelector('[data-rb="annex"], [data-rb="all"]'); return !!sw; }, N1);
  if (rn) { await page.locator('[data-rb="annex"]').first().click().catch(() => {}); await page.waitForTimeout(600); }
  let rN = await rowOf(page, N1);
  rec('④-5 인실을 정하지 않은 타입의 방(신관): 기본 없이 "린넨: [완료]를 누르고 …"', rN && /린넨: \[완료\]를 누르고/.test(rN.ln) && !/기본/.test(rN.ln), rN ? rN.ln : '줄 없음');
  await page.locator(`.srow [data-svc="done"][data-id="${N1}"]`).click(); await page.waitForTimeout(400);
  dg = await dlgT(page);
  rec('④-5b 그 방 창: "기본 수량 없음"으로 밝힘 · [이상 없음] 단추 없음 · 품목 숫자를 누를 때까지 막힘(0으로 몰래 안 남김)', /기본 수량 없음/.test(dg.t) && dg.picks === 0 && dg.pads === 16 && dg.ok.dis, `${dg.pads}칸 · ${dg.ok.t}`);
  await tap(page, '[data-lnc="ln.large.1"]'); await tap(page, '[data-lnc="ln.small.1"]'); await tap(page, '[data-lncok]'); await page.waitForTimeout(700);
  d = await svcDoc(page, N1);
  rec('④-6 그 방도 센 값이 남음(기본이 없어 비교 없음 · std)', !/기본 \d/.test(dg.t) && d && d.done && d.done.ln === 'std' && d.done.large === 1 && d.done.rc.large === 1 && d.done.lnc.m === 'each' && d.done.lnc.dev.length === 0, JSON.stringify(d && d.done));
  if (rn) { await page.locator('[data-rb="main"]').first().click().catch(() => {}); await page.waitForTimeout(600); }

  // ⑤ 퇴실 방: 청소 끝에서 세고 → 입실 가능 때 따라감
  let ro = await rowOf(page, O1);
  rec('⑤-1 퇴실 청소 중인 방: "린넨: [청소 끝]을 누르고 … (기본 바스 2 · 페이스 2 · 퀸 커버 1 · 베개 커버 2 · 이불 커버 1)"', ro && /린넨: \[청소 끝\]을 누르고/.test(ro.ln) && /기본 바스 2 · 페이스 2 · 퀸 커버 1 · 베개 커버 2 · 이불 커버 1/.test(ro.ln) && ro.acts.includes('cleaned'), ro ? ro.ln : '줄 없음');
  await page.locator(`.srow [data-svc="cleaned"][data-id="${O1}"]`).click(); await page.waitForTimeout(400);
  dg = await dlgT(page);
  let tapsO = 0; const TO = async sel => { tapsO++; await tap(page, sel); };
  await TO('[data-lnpick="diff"]'); await TO('[data-lnst="ln.pc.1"]'); await TO('[data-lncok]'); await page.waitForTimeout(700);
  d = await svcDoc(page, O1);
  rec(`⑤-2 [청소 끝] → 기록 창(더블 = 침구 3품목 들어감) → 베개만 +1 → 청소 끝 도장(넣은 베개 3 · 걷은 베개는 기본 2 그대로, 나머지 기본) — 누름 ${tapsO + 1}번(청소 끝 1 + 다르게 1 + 베개 +1 1 + 이대로 1, 바꾸기 전 8번)`, /이 방 기본 바스 2 · 페이스 2 · 퀸 커버 1 · 베개 커버 2 · 이불 커버 1/.test(dg.t) && d && d.cleaned && d.cleaned.ln === 'edit' && d.cleaned.pc === 3 && d.cleaned.mq === 1 && d.cleaned.tq === 0 && d.cleaned.large === 2 && d.cleaned.rc.pc === 2 && d.cleaned.lnc.m === 'diff' && d.cleaned.lnc.cnt.join() === 'ln.pc' && tapsO === 3 && !d.done, JSON.stringify(d && d.cleaned));
  ro = await rowOf(page, O1);
  rec('⑤-3 인스펙 대기 줄에 청소 끝 때 센 값이 그대로 보임', ro && /바스 2 · 페이스 2 · 퀸 커버 1 · 베개 커버 3 · 이불 커버 1 \(기본과 다름\)/.test(ro.ln), ro ? ro.ln : '');
  await page.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  await page.locator(`.srow [data-svc="done"][data-id="${O1}"]`).click(); await page.waitForTimeout(700);
  const reopen = await page.evaluate(() => document.getElementById('dlg').open);
  d = await svcDoc(page, O1);
  rec('⑤-4 [입실 가능] → 창 없이 완료 도장에 같은 값이 따라감(다시 세지 않음)', !reopen && d && d.done && d.done.ln === 'edit' && d.done.pc === 3 && d.done.large === 2 && d.done.small === 2 && d.done.lnc && d.done.lnc.m === 'diff' && d.done.lnc.cnt.join() === 'ln.pc' && d.done.rc.pc === 2, JSON.stringify(d && d.done));

  // ⑦ 재고 화면 합계 · 권한
  await go(page, 'desk'); await page.waitForTimeout(500);
  const tot = await page.evaluate(() => (document.querySelector('#stockCard .lntot') || {}).textContent || '');
  rec('⑦-1 오늘 객실 투입 합계 = 센 4실의 합 · 기본과 다름(고침) 2실 · 미입력 1실(기준표 전 완료)', new RegExp(`바스 8 · 페이스 6 · 퀸 커버 ${1 + bed3} · 베개 커버 ${3 + 2 * bed3} · 이불 커버 ${1 + bed3} · 4실`).test(tot) && /고침 2실/.test(tot) && /미입력 1실/.test(tot), tot);
  const dev = await page.evaluate(() => { const e = document.querySelector('#stockCard .lndev'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑦-1b 부서장 화면 모음: "기본과 2개 넘게 다르게 센 방 1실" · 그 방 · 회수 큰수건 5', /기본과 2개 넘게 다르게 센 방 1실/.test(dev) && dev.includes(no(S3)) && /회수 바스 타월 5/.test(dev), dev);
  const viol0 = await page.evaluate(() => (window.__guardViol || []).length);
  const eHk = errs(log);
  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00', keep: ctx });
  await fo.page.waitForTimeout(500); await closeDlg(fo.page); await go(fo.page, 'desk'); await fo.page.waitForTimeout(500);
  const fc = await fo.page.evaluate(async () => { const c = document.getElementById('lnCard'); let thrown = ''; const before = localStorage.getItem('opsFrame:v1:linenCfg');
    const f0 = window.fetch; window.fetch = (u, o) => (String(u).startsWith('/__guard') ? Promise.resolve() : f0(u, o));   // 일부러 내는 거절이라 점검 기록(srv.log)에는 남기지 않는다 — run-all은 그 기록을 실패로 센다
    try { await window.OPS.Store.set('linenCfg', 'main', { sets: {}, types: {} }); } catch (e) { thrown = e.message || String(e); } window.fetch = f0;
    return { card: !!c, inputs: c ? c.querySelectorAll('input,select,button[type=submit]').length : -1, vals: c ? [...c.querySelectorAll('#lnSetForm .lnt td')].map(x => x.textContent.trim()).slice(2, 4).join(',') + '|' + [...c.querySelectorAll('#lnTSetForm .lnt td')].slice(0, 8).map(x => x.textContent.trim()).join(',') : '', thrown, same: before === localStorage.getItem('opsFrame:v1:linenCfg'), viol: (window.__guardViol || []).length }; });
  rec('⑦-2 프론트: 기준표는 보이기만(입력 칸 · 단추 0) · 값은 읽힘', fc.card && fc.inputs === 0 && /^2,2\|/.test(fc.vals) && fc.vals.split('|')[1].split(',').length === 8, JSON.stringify(fc).slice(0, 200));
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
  // 영문으로 바꾼 뒤 세기 — 줄 · 창에 한글이 남지 않는지(수량 · 품목 글자 제외)
  await mb.page.locator('[data-fslang]').click(); await mb.page.waitForTimeout(900);
  let cd = await cardOf(S2);
  const enL = await mb.page.evaluate(id => { const l = document.querySelector('#fsView .fslnh, #fsView .fsnx .nowl-w'); /* 2026-12-19 결정 360 P1: 카드마다 있던 안내 줄은 목록 위 한 번 */ if (!l) return null; const k = l.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { t: l.textContent.replace(/\s+/g, ' ').trim(), ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | ') }; }, S2);
  rec('⑥-1 단순 화면(전체 청소 · 4인실, 영문): 목록 위 린넨 안내 한 줄 "Linen: tap [▶ Start] …"(P1) · 한글 없음 · 가로 넘침 없음', cd && cd.simple && enL && /Linen: tap \[▶ Start\]/.test(enL.t) && enL.ko === '' && cd.act === 'start' && !cd.over, enL ? `${enL.t} · 남은 한글: ${enL.ko || '없음'}` : JSON.stringify(cd));
  await mb.page.locator(`[data-fsrow="${S2}"] .fsgo[data-svc="start"]`).click(); await mb.page.waitForTimeout(700);
  const enD = await mb.page.evaluate(() => { const d = document.getElementById('dlg'); const k = d.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove());   /* 열린 창 층에 붙는 공통 저장 알림도 함께 본다(영문 번역 확인) */ return { open: d.open, ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | '), over: document.documentElement.scrollWidth > innerWidth + 1, w: Math.round(d.getBoundingClientRect().width) }; });
  rec('⑥-2 「청소 기록」 창(휴대폰 · 영문, 인스펙 항목 없음 안내 + 수건 칸): 한글이 남지 않음 · 가로 넘침 없음', enD.open && enD.ko === '' && !enD.over, `남은 한글: ${enD.ko || '없음'} · 폭 ${enD.w}`);
  await tap(mb.page, '[data-lnpick="diff"]'); await tap(mb.page, '[data-lnsplit]'); await tap(mb.page, '[data-lncnaopen]'); await mb.page.waitForTimeout(200);
  const enF = await mb.page.evaluate(() => { const d = document.getElementById('dlg'); const k = d.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | '), over: document.documentElement.scrollWidth > innerWidth + 1 || d.scrollWidth > d.clientWidth + 1 }; });
  rec('⑥-2b [다르게 넣었음] · [걷은 수도 다름] · 해당 없음까지 모두 펼친 창(휴대폰 · 영문): 한글이 남지 않음 · 가로 넘침 없음', enF.ko === '' && !enF.over, enF.ko || '없음');
  await tap(mb.page, '[data-lnpick="std"]'); await tap(mb.page, '[data-workend]'); await mb.page.waitForTimeout(800);
  d = await svcDoc(mb.page, S2); tt = await toastT(mb.page);
  rec('⑥-3 [▶ 시작] → [이상 없음] → [청소 완료] = 3번 · 6품목 기본값 저장(std · 회수 같음)', d && d.done && d.done.ln === 'std' && d.done.large === 4 && d.done.small === 4 && d.done.ms === 2 && d.done.ts === 2 && d.done.mq === 0 && d.done.rc.dc === 2 && d.done.lnc.m === 'std', JSON.stringify(d && d.done));
  rec('⑥-4 누른 뒤 한 줄에 무엇이 기록됐는지(영문)', /Cleaned|Done/.test(tt) && /Linen Bath 4 · Face 4 · Single cover 2 · Single topper cover 2 · Pillow cover 2 · Duvet cover 2/.test(tt), tt);
  // ⑧ 2026-12-23 재검수 B1: 타입별 표에서 일부 칸만 넣으면 빈칸 = "안 정함"(0이 아님) → 그 품목만 룸메이드에게 묻는다. 0은 사람이 0을 넣었을 때만
  await page.bringToFront(); await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(500);
  const N2 = as[1];
  await tsSet(TYA, { large: 2, small: 2, mq: 0 }); await page.click('#lnTSetForm button[type=submit]'); await page.waitForTimeout(500);
  c = await cfg(page); tt = await toastT(page);
  const zr = await page.evaluate(t => { const i = document.querySelector(`#lnTSetForm input[data-lnts="${t}"]`), r = i.closest('tr'); return { z: (r.querySelector('.lnz') || {}).textContent || '', pc: r.querySelector('[data-k="pc"]').value, w: (document.querySelector('#lnTSetForm .lnwarn') || {}).textContent || '' }; }, TYA);
  rec('⑧-1 바스 2 · 페이스 2 · 퀸 커버 0만 넣고 저장 → 그 3칸만 저장(빈칸은 0이 되지 않음) · 화면에도 빈칸 · "0으로 기록: 퀸 커버" · 안 정한 타입 경고', JSON.stringify(c.tsets[TYA]) === JSON.stringify({ large: 2, small: 2, mq: 0 }) && zr.pc === '' && /0으로 기록: 퀸 커버$/.test(zr.z) && /다 정하지 않은 방/.test(zr.w) && /빈칸이 있는 타입 1개/.test(tt), JSON.stringify([c.tsets[TYA], zr, tt]));
  await prep(page, [['FO', 'request', N2, { from: '11:00', to: '13:00', kinds: ['전체 정비'], memo: '' }]]);
  await go(page, 'svc'); await page.waitForTimeout(500); await page.locator('[data-rb="annex"]').first().click().catch(() => {}); await page.waitForTimeout(600);
  await page.locator(`.srow [data-svc="done"][data-id="${N2}"]`).click(); await page.waitForTimeout(400);
  dg = await dlgT(page);
  rec('⑧-2 그 타입 전체 청소: 바스 · 페이스는 기본, 안 정한 침구 5품목은 "기본 수량 없음"으로 센다 · [이상 없음]만으로는 못 끝냄 · 퀸 커버(0)는 묻지 않음', /이 방 기본 바스 2 · 페이스 2/.test(dg.t) && /기본 수량 없음/.test(dg.t) && dg.pads === 40 && dg.ok.dis, `${dg.pads}칸 · ${dg.t.slice(0, 200)}`);
  await tap(page, '[data-lnpick="std"]'); dg = await dlgT(page); const stillDis = dg.ok.dis;
  for (const [k, n] of [['tq', 0], ['ms', 0], ['ts', 0], ['pc', 2], ['dc', 1]]) await tap(page, `[data-lnc="ln.${k}.${n}"]`);
  await tap(page, '[data-lncok]'); await page.waitForTimeout(700); d = await svcDoc(page, N2);
  rec('⑧-3 [이상 없음] 뒤에도 막혀 있다가 5품목을 세면 완료 · 베개 2 · 이불 1이 실제로 센 값으로 남음', stillDis && d && d.done && d.done.large === 2 && d.done.pc === 2 && d.done.dc === 1 && d.done.rc.pc === 2 && d.done.lnc.cnt.includes('ln.pc') && !d.done.lnc.cnt.includes('ln.large'), JSON.stringify(d && d.done));
  const E = eHk.concat(errs(fo.log).filter(x => !/린넨 기준표 저장을 FO 부서/.test(x)), errs(mb.log));   // 프론트의 저장 시도는 일부러 낸 거절(⑦-3)
  rec('화면 오류 없음(키핑 · 프론트 · 단순 화면)', E.length === 0, E.slice(0, 3).join(' / ') || '0건');
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n린넨 직접 입력 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
