// 청소 · 재실표 새 폼 1차 시험 (2026-12-08 대표 결정 74 = 가, 테스트 데이터 · 12/2) — docs/청소재실표-새폼-설계.md
//   ① 관리자(부서장 시험) · 프론트 「청소 · 재실」 맨 위에 표 카드: 연동 줄 · 요약 칩 4개 · [표 | 판] · 청소표 줄 순서(객실청소 → 재실청소 → 전체재실)
//   ② 360px: 객실구분 · 요청 · 린넨 칸 숨김 · 가로 넘침 0 · 누르는 곳 44px 이상 / PC: 칸 모두 보임
//   ③ 요약 칩 = 걸러 보기(다시 누르면 풀림) ④ 줄 단추 하나로 단계가 넘어감: 퇴실 완료 → 청소 시작 → 청소 끝 → 점검 끝 → 입실 가능(단추 없음)
//   ⑤ OPS에서 바꾼 담당 = "청소표와 다름" ⑥ [판] = 층마다 한 줄 · 칸을 누르면 방 창 ⑦ 룸메이드(일반 직원) 화면에는 표 카드가 없음
//   ⑧ 표에 연락처 · 도어락 번호 꼴 글자 없음 · 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 0
// 이름은 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (hash, label, { w = 360, h = 780, head = true } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, head]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'day'); if (head) localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, head]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T10:10:00+09:00`) }); await p.goto(URL + hash); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: label }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
    return { p, ctx };
  };
  const card = p => p.evaluate(() => { const c = document.getElementById('ctCard'); if (!c) return null;
    const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
    const rows = [...c.querySelectorAll('tbody tr')].map(tr => ({ id: tr.dataset.ctrow, no: (tr.querySelector('.ctroom') || {}).textContent || '', kind: (tr.children[2] || {}).textContent.trim(), who: (tr.querySelector('.ctwho') || {}).textContent.replace(/\s+/g, ' ').trim(), st: (tr.querySelector('.ctst') || {}).textContent || '', go: (tr.querySelector('.ctgo') || {}).textContent || '' }));
    const ths = [...c.querySelectorAll('thead th')].map(th => ({ t: th.textContent.trim(), v: vis(th) }));
    const small = [...c.querySelectorAll('button')].filter(vis).filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 12));
    const vh = innerHeight, first = [...c.querySelectorAll('tbody tr, .ctcell')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh; }).length;
    return { sync: (c.querySelector('.ctsync') || {}).textContent || '', chips: [...c.querySelectorAll('.ctc')].map(e => e.textContent.replace(/\s+/g, ' ').trim()), view: [...c.querySelectorAll('[data-ctv]')].map(e => e.textContent + ':' + e.getAttribute('aria-pressed')), rows, ths, small, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cells: c.querySelectorAll('.ctcell').length, floors: [...c.querySelectorAll('.ctfn')].map(e => e.textContent), first, text: c.innerText, top: Math.round(c.getBoundingClientRect().top + scrollY) }; });

  // ---------- 관리자(부서장 시험) 360px ----------
  const { p } = await open('#mg', '관리자');
  let c = await card(p);
  rec('① 관리자 「청소 · 재실」에 표 카드(제목 · 연동 줄 · 칩 4 · [표 | 판] 기본 = 표)', !!c && c.chips.length === 4 && /^남은/.test(c.chips[0]) && /입실 가능/.test(c.chips[1]) && /막힘/.test(c.chips[2]) && /청소표와 다름/.test(c.chips[3]) && c.view.join() === '표:true,판:false' && /청소표/.test(c.sync), c && JSON.stringify({ sync: c.sync, chips: c.chips, view: c.view }));
  const KO = ['객실청소', '재실청소', '전체재실'], ki = k => { const i = KO.findIndex(x => k.includes(x) || (x === '객실청소' && /퇴실|객실/.test(k))); return i < 0 ? 9 : i; };
  const ord = c ? c.rows.map(r => ki(r.kind)) : [];
  rec('① 줄 순서 = 청소표 순서(객실청소 → 재실청소 → 전체재실)', !!c && c.rows.length > 3 && ord.every((v, i) => i === 0 || ord[i - 1] <= v), c && `${c.rows.length}줄 · ${[...new Set(c.rows.map(r => r.kind))].join(' → ')}`);
  rec('② 360px: 객실구분 · 요청 · 린넨 칸 숨김 · 호수 · 청소 · 담당 · 상태는 보임', !!c && c.ths.filter(x => x.v).map(x => x.t).join('|') === '호수|청소|담당|상태|' , c && c.ths.map(x => x.t + (x.v ? '' : '(숨김)')).join(' · '));
  rec('② 360px: 가로 넘침 0 · 카드 안 누르는 곳 44px 이상', !!c && c.over <= 0 && !c.small.length, c && `넘침 ${c.over}px · 작은 단추 ${c.small.length} ${c.small.slice(0, 4).join(',')}`);
  console.log(`[NOTE] 360px 측정: 표 카드 시작 ${c && c.top}px · 첫 화면에 보이는 줄 ${c && c.first} / 전체 ${c && c.rows.length}`);
  rec('⑧ 표에 연락처 · 도어락 번호 꼴 글자 없음', !!c && !/\d{2,3}-\d{3,4}-\d{4}|\+82|비번|도어락/.test(c.text), '');

  // ③ 칩 = 걸러 보기
  await p.evaluate(() => document.querySelector('#ctCard [data-ctf="left"]').click()); await p.waitForTimeout(400);
  const c3 = await card(p), nLeft = +((c3.chips[0].match(/(\d+)/) || [])[1] || -1);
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
      await p.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctgo`).click(); }, target.id); await p.waitForTimeout(700);
      await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) { const ok = d.querySelector('.btn.main'); if (ok) ok.click(); } }); await p.waitForTimeout(500);
    }
  }
  const last = steps[steps.length - 1] || '';
  rec('④ 단추 하나씩: 퇴실 완료 → 청소 시작 → 청소 끝 → 점검 끝 → 입실 가능(단추 없음)', !!target && steps.slice(0, 4).map(x => x.split('(')[0]).join('>') === '퇴실 완료>청소 시작>청소 끝>점검 끝' && /^-\(.*입실 가능/.test(last), steps.join(' → '));

  // ⑤ 청소표와 다름: 청소표 담당이 있는 날 문서에 OPS 담당을 다르게 넣는다
  const other = c.rows.find(r => r.id !== (target && target.id) && r.go);
  await p.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const St = window.OPS.Store, d = (await St.get('roomDays', D)) || {}; const o = Object.assign({}, d); delete o.id; o.assign = Object.assign({}, o.assign || {}, { [id]: '시험김' }); o.src = Object.assign({}, o.src || {}, { clean: { at: Date.now(), name: '시험.xlsx' } }); await St.set('roomDays', D, o);
    window.__guardRole = 'HK'; const cur = (await St.get('roomSvc', D + '__' + id)) || null; await window.OPS.Svc.setAsg(D, id, cur, { role: 'HK', name: '시험장', uid: 'u-t1' }, '급한수정', ''); window.__guardRole = g; }, [D, other.id]);
  await p.reload(); await p.waitForTimeout(800); await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
  const c5 = await card(p), r5 = c5.rows.find(r => r.id === other.id);
  rec('⑤ OPS에서 바꾼 담당 = "급한수정 청소표와 다름" · 칩 "청소표와 다름 1" · 연동 줄 = 청소표 올림 시각', !!r5 && /급한수정 청소표와 다름/.test(r5.who) && /청소표와 다름 1$/.test(c5.chips[3]) && /청소표 올림 \d\d:\d\d/.test(c5.sync), JSON.stringify({ who: r5 && r5.who, chip: c5.chips[3], sync: c5.sync }));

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
  const viol = await p.evaluate(() => (window.__guardViol || []).length);
  await p.context().close();

  // ---------- PC 관리자: 칸 모두 보임 ----------
  { const { p: q } = await open('#mg', '관리자', { w: 1280, h: 860 });
    await q.evaluate(() => { const e = document.querySelector('#ctCard [data-ctv="table"]'); if (e) e.click(); }); await q.waitForTimeout(400);
    const c7 = await card(q);
    rec('② PC: 호수 · 객실구분 · 청소 · 담당 · 요청 · 상태 · 린넨(걷음 자리) 칸 모두 보임', !!c7 && c7.ths.filter(x => x.v).map(x => x.t).join('|') === '호수|객실구분|청소|담당|요청|상태|린넨|' && /걷음/.test(c7.text), c7 && c7.ths.map(x => x.t + (x.v ? '' : '(숨김)')).join(' · '));
    console.log(`[NOTE] PC 1280: 첫 화면에 보이는 줄 ${c7 && c7.first} / 전체 ${c7 && c7.rows.length}`);
    await q.context().close(); }

  // ---------- 프론트 ----------
  { const { p: q } = await open('#fo', '프론트');
    const c8 = await card(q);
    rec('① 프론트 「청소 · 재실」에도 표 카드', !!c8 && c8.rows.length > 0, c8 && `${c8.rows.length}줄`);
    await q.context().close(); }

  // ---------- 룸메이드(부서장 아님) ----------
  { const { p: q } = await open('#hk', '키핑', { head: false });
    const has = await q.evaluate(() => !!document.getElementById('ctCard'));
    rec('⑦ 룸메이드(일반 직원) 화면에는 표 카드가 없음(지금 단순 화면 그대로)', !has, '');
    await q.context().close(); }

  rec('⑧ 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 없음', viol === 0 && !errs.length, `걸린 저장 ${viol} · ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
