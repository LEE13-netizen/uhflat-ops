// 청소 · 재실표 새 폼 1차 시험 (2026-12-08 대표 결정 74 = 가, 테스트 데이터 · 12/2) — docs/청소재실표-새폼-설계.md
//   ① 관리자(부서장 시험) · 프론트 「청소 · 재실」 맨 위에 표 카드: 연동 줄 · 요약 칩 4개 · [표 | 판] · 청소표 줄 순서(객실청소 → 재실청소 → 전체재실)
//   ② 360px: 객실구분 · 요청 · 린넨 칸 숨김 · 가로 넘침 0 · 누르는 곳 44px 이상 / PC: 칸 모두 보임
//   ③ 요약 칩 = 걸러 보기(다시 누르면 풀림) ④ 줄 단추 하나로 단계가 넘어감: 퇴실 완료 → 청소 시작 → 청소 끝 → 인스펙 끝 → 입실 가능(단추 없음)
//   ⑤ OPS에서 바꾼 담당 = "청소표와 다름" ⑥ [판] = 층마다 한 줄 · 칸을 누르면 방 창 ⑦ 룸메이드(일반 직원) 화면에는 표 카드가 없음
//   ⑧ 표에 연락처 · 도어락 번호 꼴 글자 없음 · 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 0
// 2차(2026-12-09, 대표 지시 2026-12-08 13:48 · 결정 87 = 가): ⑨ 칸 순서 = 호수 · 타입 · 청소 종류 · 담당 · 요청 시간 · 메모 · 상태 · 단추(린넨 빈 자리 칸 없음)
//   ⑩ 표에서 청소 요청 메모 적기 · 지우기(기존 roomSvc 메모 칸) · 안내 한 줄 · 가림(OPS.mask) · 360px에서 입력 칸이 화면 안 · 다시 그려도 친 글 유지
//   ⑪ 짧은 타입 = 기준표(linenCfg/main.short) 한 곳 · 없으면 앞 4글자 · 기준표 화면에서 짧은 이름 저장(다른 저장이 지우지 않음)
//   ⑫ 요청 시간 칸을 누르면 방 창 ⑬ "오늘 청소표 아직 안 올림"이 한 화면에 한 번만
// 이름 · 타입 · 메모는 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const chipT = (c, re) => c.chips.find(x => re.test(x)) || '';   // 칩은 자리가 아니라 이름으로 찾는다
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (hash, label, { w = 360, h = 780, head = true } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, head]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); if (head) localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, head]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T10:10:00+09:00`) }); await p.goto(URL + hash); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: label }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
    return { p, ctx };
  };
  const card = p => p.evaluate(() => { const c = document.getElementById('ctCard'); if (!c) return null;
    const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
    const rows = [...c.querySelectorAll('tbody tr[data-ctrow]')].map(tr => ({ id: tr.dataset.ctrow, no: (tr.querySelector('.ctroom') || {}).textContent || '', kind: (tr.querySelector('.ctkc') || {}).textContent.trim(), who: (tr.querySelector('.ctwho') || {}).textContent.replace(/\s+/g, ' ').trim(), st: (tr.querySelector('.ctst') || {}).textContent || '', go: (tr.querySelector('.ctgo') || {}).textContent || '' }));
    const ths = [...c.querySelectorAll('thead th')].map(th => ({ t: th.innerText.trim(), v: vis(th) }));
    const small = [...c.querySelectorAll('button')].filter(vis).filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 12));
    const vh = innerHeight, first = [...c.querySelectorAll('tbody tr[data-ctrow], .ctcell')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh; }).length;
    return { sync: (c.querySelector('.ctsync') || {}).textContent || '', chips: [...c.querySelectorAll('.ctc')].map(e => e.textContent.replace(/\s+/g, ' ').trim()), view: [...c.querySelectorAll('[data-ctv]')].map(e => e.textContent + ':' + e.getAttribute('aria-pressed')), rows, ths, small, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cells: c.querySelectorAll('.ctcell').length, floors: [...c.querySelectorAll('.ctfn')].map(e => e.textContent), first, text: c.innerText, top: Math.round(c.getBoundingClientRect().top + scrollY) }; });

  // ---------- 관리자(부서장 시험) 360px ----------
  const { p } = await open('#mg', '관리자');
  let c = await card(p);
  rec('① 관리자 「청소 · 재실」에 표 카드(제목 · 연동 줄 · 칩 남은 · 입실 가능(+ 청소표에 없는 재실이 있으면 「요청 없음」, 2026-12-09) · [표 | 판] 기본 = 표)', !!c && /* 2026-12-23 결정 473: 안내 안 보냄(마감 지남)이 맨 앞 · 0인 「막힘 · 청소표와 다름」 칩은 숨김 */ chipT(c, /^남은 \d/) && chipT(c, /^입실 가능 \d/) && !c.chips.some(x => /^(막힘|청소표와 다름) 0$/.test(x)) && c.view.join() === '표:true,판:false' && /청소표/.test(c.sync), c && JSON.stringify({ sync: c.sync, chips: c.chips, view: c.view }));
  const KO = ['객실청소', '재실청소', '전체재실'], ki = k => { const i = KO.findIndex(x => k.includes(x) || (x === '객실청소' && /퇴실|객실/.test(k))); return i < 0 ? 9 : i; };
  const ord = c ? c.rows.map(r => ki(r.kind)) : [];
  rec('① 줄 순서 = 청소표 순서(객실청소 → 재실청소 → 전체재실)', !!c && c.rows.length > 3 && ord.every((v, i) => i === 0 || ord[i - 1] <= v), c && `${c.rows.length}줄 · ${[...new Set(c.rows.map(r => r.kind))].join(' → ')}`);
  rec('② 360px: 당일 · 동 · 객실구분 · 메모 칸 숨김(방 줄 아래 한 줄로) · 호수 · 청소 · 완료 · 담당은 보임(2026-12-19 결정 335 = 가: 청소표 순서 완료 → 담당)', !!c && c.ths.filter(x => x.v).map(x => x.t).join('|') === '호수|청소|진행|담당' ,   /* 2026-12-14 UHC 기준 v1 적용 6(Ops 7기 판단 가): 휴대폰은 한 방 = 두 줄 — 줄 끝 단추가 둘째 줄로 가서 빈 「다음 할 일」 머리 칸은 숨김 */ c && c.ths.map(x => x.t + (x.v ? '' : '(숨김)')).join(' · '));
  rec('② 360px: 가로 넘침 0 · 카드 안 누르는 곳 44px 이상', !!c && c.over <= 0 && !c.small.length, c && `넘침 ${c.over}px · 작은 단추 ${c.small.length} ${c.small.slice(0, 4).join(',')}`);
  console.log(`[NOTE] 360px 측정: 표 카드 시작 ${c && c.top}px · 첫 화면에 보이는 줄 ${c && c.first} / 전체 ${c && c.rows.length}`);
  rec('⑧ 표에 연락처 · 도어락 번호 꼴 글자 없음(프론트 [비번 제공] 체크 이름은 번호가 아님 — 2026-12-12 통일 2단계)', !!c && !/\d{2,3}-\d{3,4}-\d{4}|\+82|비번|도어락/.test(c.text.replace(/비번 제공/g, '')), '');
  { const w = await p.evaluate(() => ({ n: (document.getElementById('view').innerText.match(/오늘 청소표 아직 안 올림/g) || []).length, asg: !!document.querySelector('#view [data-asgopen]'), sync: (document.querySelector('#ctCard .ctsync') || {}).textContent || '' }));
    rec('⑬ 청소표를 안 올린 날 "오늘 청소표 아직 안 올림"이 한 화면에 한 번만(배정 단추 아래 줄 없음 · 표 카드 연동 줄에 있음)', w.n === 1 && w.asg && /오늘 청소표 아직 안 올림/.test(w.sync), JSON.stringify(w)); }

  // ③ 칩 = 걸러 보기
  await p.evaluate(() => document.querySelector('#ctCard [data-ctf="left"]').click()); await p.waitForTimeout(400);
  const c3 = await card(p), nLeft = +((chipT(c3, /^남은/).match(/(\d+)/) || [])[1] || -1);
  rec('③ [남은 n] → 끝난 방이 빠지고 n줄 · 칩이 눌린 상태', c3.rows.length === nLeft && c3.rows.every(r => !/입실 가능|청소 완료/.test(r.st)), `${c3.rows.length}줄 / 칩 ${nLeft}`);
  await p.evaluate(() => document.querySelector('#ctCard [data-ctf="left"]').click()); await p.waitForTimeout(400);
  rec('③ 한 번 더 누르면 걸러 보기 풀림', (await card(p)).rows.length === c.rows.length, '');

  // ④ 줄 단추 하나로 단계 넘기기(퇴실 방, 아직 퇴실 완료 전)
  const target = c.rows.find(r => r.go === '퇴실 완료');
  const steps = [];
  if (target) {
    for (let i = 0; i < 5; i++) {
      const r = (await card(p)).rows.find(x => x.id === target.id); steps.push(`${r.go || '-'}(${r.st})`);
      if (!r.go) break;
      await p.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
      await p.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctgo`).click(); }, target.id); await p.waitForTimeout(700);
      await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) { const ok = d.querySelector('.btn.main'); if (ok) ok.click(); } }); await p.waitForTimeout(500);
    }
  }
  const last = steps[steps.length - 1] || '';
  rec('④ 단추 하나씩: 퇴실 완료 → 청소 시작 → 청소 끝 → 인스펙 끝 → 입실 가능(단추 없음)', !!target && steps.slice(0, 4).map(x => x.split('(')[0]).join('>') === '퇴실 완료>청소 시작>청소 끝>인스펙 끝' && /^-\(.*입실 가능/.test(last), steps.join(' → '));

  // ⑤ 청소표와 다름: 청소표 담당이 있는 날 문서에 OPS 담당을 다르게 넣는다
  const other = c.rows.find(r => r.id !== (target && target.id) && r.go);
  await p.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const St = window.OPS.Store, d = (await St.get('roomDays', D)) || {}; const o = Object.assign({}, d); delete o.id; o.assign = Object.assign({}, o.assign || {}, { [id]: '시험김' }); o.src = Object.assign({}, o.src || {}, { clean: { at: Date.now(), name: '시험.xlsx' } }); await St.set('roomDays', D, o);
    window.__guardRole = 'HK'; const cur = (await St.get('roomSvc', D + '__' + id)) || null; await window.OPS.Svc.setAsg(D, id, cur, { role: 'HK', name: '시험장', uid: 'u-t1' }, '급한수정', ''); window.__guardRole = g; }, [D, other.id]);
  await p.reload(); await p.waitForTimeout(800); await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
  const c5 = await card(p), r5 = c5.rows.find(r => r.id === other.id);
  rec('⑤ OPS에서 바꾼 담당 = "급한수정 청소표와 다름" · 칩 "청소표와 다름 1" · 연동 줄 = 청소표 올림 시각', !!r5 && /급한수정 청소표와 다름/.test(r5.who) && /청소표와 다름 1$/.test(chipT(c5, /^청소표와 다름/)) && /청소표 올림 \d\d:\d\d/.test(c5.sync), JSON.stringify({ who: r5 && r5.who, chip: chipT(c5, /^청소표와 다름/), sync: c5.sync }));

  // ⑥ [판]
  await p.evaluate(() => document.querySelector('#ctCard [data-ctv="board"]').click()); await p.waitForTimeout(500);
  const c6 = await card(p);
  rec('⑥ [판]: 층마다 한 줄 · 칸 수 = 표 줄 수 · 다름 칸은 테두리 · 360px 넘침 0 · 칸 44px 이상', c6.view.join() === '표:false,판:true' && c6.cells === c.rows.length && c6.floors.length >= 2 && c6.over <= 0 && !c6.small.length && (await p.locator('#ctCard .ctcell.d').count()) === 1, `층 ${c6.floors.join(',')} · 칸 ${c6.cells} · 작은 ${c6.small.length}`);
  console.log(`[NOTE] 360px 판: 첫 화면에 보이는 칸 ${c6.first} / 전체 ${c6.cells}`);
  await p.evaluate(() => document.querySelector('#ctCard .ctcell').click()); await p.waitForTimeout(700);
  const dlg = await p.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open); });
  rec('⑥ 판의 칸을 누르면 방 창이 열림', dlg, '');
  await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await p.reload(); await p.waitForTimeout(800); await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
  rec('⑥ 고른 보기(판)는 이 기기에 기억됨', (await card(p)).view.join() === '표:false,판:true', '');
  const viol = await p.evaluate(() => (window.__guardViol || []).length); let viol2 = 0;
  await p.context().close();

  // ---------- PC 관리자: 칸 모두 보임 ----------
  { const { p: q } = await open('#mg', '관리자', { w: 1280, h: 860 });
    await q.evaluate(() => { const e = document.querySelector('#ctCard [data-ctv="table"]'); if (e) e.click(); }); await q.waitForTimeout(400);
    const c7 = await card(q);
    rec('⑨ PC: 칸 순서 = 구글 청소표(2026-12-19 결정 335 = 가) 당일 · (동) · 호수 · 객실구분 · 청소 · 메모 · 완료 · 담당 · 확인(+ 프론트 연락처 · 연락수단 · 발송확인) · 린넨 빈 자리(걷음) 칸 없음', !!c7 && /^당일\|(동\|)?호수\|객실구분\|청소\|(메모|비고)\|진행\|담당\|확인(\|연락처\|연락수단\|발송확인)?$/.test(c7.ths.filter(x => x.v).map(x => x.t).join('|')) && !/걷음/.test(c7.text) && !(await q.locator('#ctCard .ctslot').count()), c7 && c7.ths.map(x => x.t + (x.v ? '' : '(숨김)')).join(' · '));
    console.log(`[NOTE] PC 1280: 첫 화면에 보이는 줄 ${c7 && c7.first} / 전체 ${c7 && c7.rows.length}`);
    await q.context().close(); }

  // ---------- 2차: 짧은 타입 · 메모 · 요청 시간(관리자 = 부서장 시험, 360px) ----------
  const TA = '타입A 스탠다드 더블', TB = '타입B패밀리트윈';   // 지어낸 타입 이름
  { const { p: q } = await open('#mg', '관리자');
    const ids = await q.evaluate(([TA, TB]) => { const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)), R = P.main.rooms;
      Object.keys(R).forEach(id => { if (R[id].type) return; R[id].sheetType = (+id.split('-')[1] % 2 ? TB : TA); }); localStorage.setItem(k, JSON.stringify(P));
      localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify({ main: { id: 'main', sets: {}, types: {}, short: { [TA]: 'A더블' } } }));
      return Object.keys(R); }, [TA, TB]);
    // 재실 방 하나에 요청 시간(프론트가 넣은 것처럼)
    const stayId = await q.evaluate(async D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const id = Object.keys(r).find(k => k.startsWith('main-') && /연박|재실/.test(r[k].stay || '')); if (!id) return '';
      const g = window.__guardRole; window.__guardRole = 'FO'; const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null; await window.OPS.Svc.request(D, id, cur, { role: 'FO', name: '직원1', uid: 'u-f1' }, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }); window.__guardRole = g; return id; }, D);
    await q.reload(); await q.waitForTimeout(900); await q.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    const sub = await q.evaluate(() => { const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
      return [...document.querySelectorAll('#ctCard tbody tr[data-ctrow]')].map(tr => { const id = tr.dataset.ctrow, s = document.querySelector(`#ctCard tr[data-ctsub="${CSS.escape(id)}"]`), ty = tr.querySelector('.ctno .ctty'), m = [...document.querySelectorAll(`#ctCard [data-ctmemo="${CSS.escape(id)}"]`)].find(vis);
        return { id, sub: vis(s), ty: ty ? ty.textContent : '', title: ty ? ty.title : '', memo: m ? m.textContent.trim() : '', mh: m ? Math.round(m.getBoundingClientRect().height) : 0, h: Math.round(tr.getBoundingClientRect().height + (vis(s) ? s.getBoundingClientRect().height : 0)) }; }); });
    const no = id => +id.split('-')[1];
    const aRow = sub.find(x => x.id.startsWith('main-') && no(x.id) % 2 === 0), bRow = sub.find(x => x.id.startsWith('main-') && no(x.id) % 2 === 1);
    rec('⑪ 짧은 타입: 기준표에 짧은 이름이 있으면 그 이름(전체 이름은 title) · 없으면 앞 4글자', !!aRow && aRow.ty === 'A더블' && aRow.title === TA && !!bRow && bRow.ty === '타입B패' && bRow.title === TB, JSON.stringify({ a: aRow && [aRow.ty, aRow.title], b: bRow && [bRow.ty, bRow.title] }));
    rec('⑩ 360px: 아래 줄은 요청 시간 · 메모 내용이 있을 때만 · 메모가 비면 방 줄 안 ✎ 하나(44px 이상) · 타입은 호수 옆', sub.length > 3 && sub.every(x => x.mh >= 44 && x.ty) && sub.filter(x => x.sub).length < sub.length, `${sub.length}실 · 아래 줄 ${sub.filter(x => x.sub).length} · 단추 높이 최소 ${Math.min(...sub.map(x => x.mh))}px`);
    const hs = sub.map(x => x.h).sort((a, c) => a - c);
    console.log(`[NOTE] 360px 방 하나 높이(방 줄 + 아래 줄) 가운데 값 ${hs[hs.length >> 1]}px · 1차(방 줄만) 53px`);
    // ⑫ 요청 시간
    if (stayId) { const rq = await q.evaluate(id => { const b = document.querySelector(`#ctCard tr[data-ctsub="${CSS.escape(id)}"] .ctreq`), pc = document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctreq`); return { sub: b ? b.textContent.trim() : '', pc: pc ? pc.textContent.trim() : '', room: b ? b.dataset.room : '' }; }, stayId);
      await q.evaluate(id => document.querySelector(`#ctCard tr[data-ctsub="${CSS.escape(id)}"] .ctreq`).click(), stayId); await q.waitForTimeout(600);
      const dl = await q.evaluate(() => { const d = document.getElementById('dlg'); const o = !!(d && d.open); if (o) d.close(); return o; });
      rec('⑫ 요청 시간 = 따로 한 칸(11:00~13:00) · 누르면 그 방 창(요청 입력은 방 창 그대로)', /11:00\s*~\s*13:00/.test(rq.sub) && /11:00\s*~\s*13:00/.test(rq.pc) && rq.room === stayId && dl, JSON.stringify(rq) + ' 창 ' + dl); }
    else rec('⑫ 요청 시간: 시험 자료에 재실 방 없음', false, '');
    // ⑩ 메모 적기: [✎ 메모] → 적기 → [저장] = 2번 누름
    const M = aRow.id, memoDoc = () => q.evaluate(([D, id]) => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}).memo || null, [D, M]);
    await q.locator(`#ctCard [data-ctmemo="${M}"]:visible`).click(); await q.waitForTimeout(400);
    const ed = await q.evaluate(() => { const f = document.getElementById('ctmf'), i = document.getElementById('ctmi'); if (!f) return null; const r = f.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, focus: document.activeElement === i, max: i.maxLength, warn: [...f.querySelectorAll('.ctmwarn')].map(e => e.textContent.trim()), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...f.querySelectorAll('button,input')].filter(e => e.getBoundingClientRect().height < 44).length }; });
    rec('⑩ [✎ 메모] → 그 줄 아래 입력 칸이 360px 화면 안 · 바로 칠 수 있음 · 300자 · 안내 한 줄 "손님 이름 · 연락처 · 비번은 적지 마세요" · 넘침 0 · 44px', !!ed && ed.top >= 0 && ed.bottom <= ed.vh && ed.focus && ed.max === 300 && ed.warn.length === 1 && ed.warn[0] === '손님 이름 · 연락처 · 비번은 적지 마세요' && ed.over <= 0 && !ed.small, JSON.stringify(ed));
    await q.fill('#ctmi', '수건 2장 더');
    await q.evaluate(() => document.querySelector('#ctCard [data-ctv="table"]').click()); await q.waitForTimeout(300);   // 화면이 다시 그려져도
    const kept = await q.evaluate(() => (document.getElementById('ctmi') || {}).value || '');
    rec('⑩ 치는 중에 화면이 다시 그려져도 친 글 그대로', kept === '수건 2장 더', kept);
    await q.fill('#ctmi', '수건 2장 더 · 도어코드 1234 · 오후 2시 이후');
    await q.locator('#ctmf button[type=submit]').click(); await q.waitForTimeout(600);
    let md = await memoDoc(); const shown = await q.evaluate(id => { const b = [...document.querySelectorAll(`#ctCard [data-ctmemo="${CSS.escape(id)}"]`)].find(e => e.getClientRects().length); return { t: b ? b.textContent.trim() : '', title: b ? b.title : '', ed: !!document.getElementById('ctmf'), toast: (document.querySelector('#opsToast') || {}).textContent || '' }; }, M);
    rec('⑩ [저장] → 기존 메모 칸(roomSvc memo)에 저장 · 도어 코드 꼴은 가림 · 표에 글(전체는 title) · 입력 칸 닫힘 · 한 줄 알림 · 누름 2번', !!md && md.text === '수건 2장 더 · 도어코드 [가림] · 오후 2시 이후' && shown.t === md.text && shown.title === md.text && !shown.ed && /메모 저장됨/.test(shown.toast), JSON.stringify({ md, shown }));
    // 취소 = 바뀌지 않음
    await q.locator(`#ctCard [data-ctmemo="${M}"]:visible`).click(); await q.waitForTimeout(300);
    await q.fill('#ctmi', '저장하지 않을 글'); await q.locator('#ctmf [data-ctmemox]').click(); await q.waitForTimeout(400);
    const md2 = await memoDoc();
    rec('⑩ [취소] → 저장하지 않고 닫힘', md2 && md2.text === md.text && !(await q.locator('#ctmf').count()), md2 && md2.text);
    // 지우기 = 비우고 저장
    await q.locator(`#ctCard [data-ctmemo="${M}"]:visible`).click(); await q.waitForTimeout(300);
    await q.fill('#ctmi', ''); await q.locator('#ctmf button[type=submit]').click(); await q.waitForTimeout(600);
    const md3 = await memoDoc(), t3 = await q.evaluate(id => [...document.querySelectorAll(`#ctCard [data-ctmemo="${CSS.escape(id)}"]`)].find(e => e.getClientRects().length).textContent.trim(), M);
    const log3 = await q.evaluate(([D, id]) => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}).log || [], [D, M]);
    rec('⑩ 비우고 [저장] → 메모 지워짐(null) · 표는 "✎ 메모" · 이력 2줄(추가 내용)', md3 === null && /✎/.test(t3) && log3.filter(x => x.act === '추가 내용').length === 2, JSON.stringify({ md3, t3, log: log3.map(x => x.act).slice(0, 3) }));
    viol2 += await q.evaluate(() => (window.__guardViol || []).length);
    await q.context().close(); }

  // ---------- 2차 PC: 긴 메모 전부 보임(608) · 기준표 짧은 이름 저장 ----------
  { const { p: q } = await open('#mg', '관리자', { w: 1280, h: 860 });
    await q.evaluate(([TA, TB]) => { const k = 'opsFrame:v1:property', P = JSON.parse(localStorage.getItem(k)), R = P.main.rooms;
      Object.keys(R).forEach(id => { if (R[id].type) return; R[id].sheetType = (+id.split('-')[1] % 2 ? TB : TA); }); localStorage.setItem(k, JSON.stringify(P));
      localStorage.setItem('opsFrame:v1:linenCfg', JSON.stringify({ main: { id: 'main', sets: { 2: { large: 2, small: 2, bed: 1 } }, types: {}, short: { [TA]: 'A더블' } } })); }, [TA, TB]);
    await q.reload(); await q.waitForTimeout(900); await q.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    await q.evaluate(() => { const e = document.querySelector('#ctCard [data-ctv="table"]'); if (e) e.click(); }); await q.waitForTimeout(300);
    const id0 = await q.evaluate(() => document.querySelector('#ctCard tbody tr[data-ctrow]').dataset.ctrow);
    const LONG = '시험 메모 ' + '수건과 휴지 보충 부탁 '.repeat(12);
    await q.locator(`#ctCard tr[data-ctrow="${id0}"] [data-ctmemo]:visible`).click(); await q.waitForTimeout(300);
    await q.fill('#ctmi', LONG); await q.locator('#ctmf button[type=submit]').click(); await q.waitForTimeout(600);
    const el = await q.evaluate(id => { const b = document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctmemoc [data-ctmemo]`), t = b && b.querySelector('.ctmt'); return t ? { ov: getComputedStyle(t).overflow, cut: [t, b, b.closest('td')].some(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1), txt: t.innerText.replace(/\s+/g, ' ').trim(), title: b.title.length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth } : null; }, id0);
    const L1 = LONG.replace(/\s+/g, ' ').trim();   // 2026-12-29 608: 말줄임 없음 — 긴 글도 표에서 끝까지 보인다
    rec('⑩ PC: 메모 칸 = 긴 글도 끝까지 보임(말줄임 · 잘림 없음, 608) · 전체 글은 title(300자까지) · 가로 넘침 0', !!el && el.ov === 'visible' && !el.cut && el.txt === L1 && el.title === Math.min(300, L1.length) && el.over <= 0, JSON.stringify(el));
    for (const w of [360, 390]) { await q.setViewportSize({ width: w, height: 800 }); await q.waitForTimeout(500);
      const ph = await q.evaluate(() => { const t = [...document.querySelectorAll('#ctCard .ctsub .ctmt')].find(e => e.getClientRects().length && /시험 메모/.test(e.textContent)); if (!t) return null; const b = t.closest('.ctmemo'), r = b.getBoundingClientRect(); return { ov: getComputedStyle(t).overflow, cut: [t, b].some(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1), txt: t.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(r.width), h: Math.round(r.height), over: document.documentElement.scrollWidth - innerWidth }; });
      rec(`⑩ 휴대폰(${w}): OPS 메모도 끝까지 보임(608) · 글 칸 150px 이상 · 누르는 칸 44 · 가로 넘침 0`, !!ph && ph.ov === 'visible' && !ph.cut && ph.txt === L1 && ph.w >= 150 && ph.h >= 44 && ph.over <= 0, JSON.stringify(ph));
      if (process.env.CTFORM_SHOT) await q.locator('#ctCard .ctsub:visible').first().screenshot({ path: `${process.env.CTFORM_SHOT}/ph-${w}.png` }); }
    await q.setViewportSize({ width: 1280, height: 860 }); await q.waitForTimeout(500);
    // 기준표 화면(재고)에서 짧은 이름 저장
    await q.evaluate(() => { const e = document.querySelector('[data-tab="desk"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    await q.evaluate(() => { const d = document.querySelector('details[data-fold="lnset"]'); if (d) d.open = true; }); await q.waitForTimeout(400);   // 2026-12-17 「린넨 · 세탁」: 기준표는 「기준 설정」 접기 안
    const tf = await q.evaluate(() => { const f = document.getElementById('lnTypeForm'); return f ? { th: [...f.querySelectorAll('thead th')].map(x => x.textContent.trim()), inputs: [...f.querySelectorAll('input[data-lnsh]')].map(i => ({ k: i.dataset.lnsh, v: i.value, max: i.maxLength, h: Math.round(i.getBoundingClientRect().height) })) } : null; });
    rec('⑪ 기준표 「객실 타입별 인실」에 짧은 이름 칸(6자 · 44px) · 저장된 값이 들어 있음', !!tf && tf.th.join('|') === '객실 타입|방 수|인실|짧은 이름' && tf.inputs.some(x => x.k === TA && x.v === 'A더블') && tf.inputs.some(x => x.k === TB && x.v === '') && tf.inputs.every(x => x.max === 6 && x.h >= 44), JSON.stringify(tf).slice(0, 300));
    await q.evaluate(TB => { const i = document.querySelector(`#lnTypeForm input[data-lnsh="${CSS.escape(TB)}"]`); i.value = ' B트윈1234 '; }, TB);
    await q.click('#lnTypeForm button[type=submit]'); await q.waitForTimeout(500);
    const cf1 = await q.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}').main || {});
    await q.fill('#lns-3-large', '3'); await q.fill('#lns-3-small', '3'); await q.click('#lnSetForm button[type=submit]'); await q.waitForTimeout(500);
    const cf2 = await q.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}').main || {});
    rec('⑪ [타입별 인실 저장] → 짧은 이름 저장(6자까지 · 앞뒤 빈칸 뺌) · 그 뒤 [기본 수량 저장]이 짧은 이름을 지우지 않음', JSON.stringify(cf1.short) === JSON.stringify({ [TA]: 'A더블', [TB]: 'B트윈123' }) && JSON.stringify(cf2.short) === JSON.stringify(cf1.short) && !!(cf2.sets && cf2.sets[3]), JSON.stringify({ s1: cf1.short, s2: cf2.short }));
    await q.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    const tb = await q.evaluate(TB => { const t = [...document.querySelectorAll('#ctCard tr[data-ctrow] .ctty')].find(x => x.title === TB); return t ? t.textContent : ''; }, TB);
    rec('⑪ 저장한 짧은 이름이 바로 표의 타입 칸에', tb === 'B트윈123', tb);
    viol2 += await q.evaluate(() => (window.__guardViol || []).length);
    await q.context().close(); }

  // ---------- 프론트 ----------
  { const { p: q } = await open('#fo', '프론트');
    const c8 = await card(q);
    rec('① 프론트 「청소 · 재실」에도 표 카드', !!c8 && c8.rows.length > 0, c8 && `${c8.rows.length}줄`);
    await q.context().close(); }

  // ---------- 키핑 부서장: 메모 저장(서버 규칙 0021 프론트 전용 칸이 아님 → 걸리지 않음) ----------
  { const { p: q } = await open('#hk', '키핑');
    await q.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'main')); await q.reload(); await q.waitForTimeout(800);   // 근무 동 = 본관
    await q.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    const id = await q.evaluate(() => { const b = [...document.querySelectorAll('#ctCard [data-ctmemo]')].find(e => e.getClientRects().length); return b ? b.dataset.ctmemo : ''; });
    if (id) { await q.locator(`#ctCard [data-ctmemo="${id}"]:visible`).click(); await q.waitForTimeout(300); await q.fill('#ctmi', '키핑 시험 메모'); await q.locator('#ctmf button[type=submit]').click(); await q.waitForTimeout(600); }
    const r = await q.evaluate(([D, id]) => ({ m: (((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}).memo || {}).text || '', v: (window.__guardViol || []).length }), [D, id]);
    rec('⑩ 키핑 부서장도 표에서 메모 저장 · 서버 규칙 흉내에 걸리지 않음', !!id && r.m === '키핑 시험 메모' && r.v === 0, JSON.stringify(r));
    await q.context().close(); }

  // ---------- 룸메이드(부서장 아님) ----------
  { const { p: q } = await open('#hk', '키핑', { head: false });
    const has = await q.evaluate(() => !!document.getElementById('ctCard'));
    rec('⑦ 룸메이드(일반 직원) 화면에는 표 카드가 없음(지금 단순 화면 그대로)', !has, '');
    await q.context().close(); }

  rec('⑧ 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 없음', viol === 0 && viol2 === 0 && !errs.length, `걸린 저장 ${viol + viol2} · ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
