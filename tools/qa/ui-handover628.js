// 2027-01-01 대표 결정 628 = 가(그림 승인 "그림대로 만들기") 인수인계 — 화면만, DB 변경 없음. 시험 자료는 지어낸 값
//   ① 적는 순간 근무 중인 사람에게 바로(주간→미들 · 미들→야간 · 야간→주간 세 경우) ② 사람마다 확인 ③ 한 줄 더 → 본 사람에게도 다시
//   ④ 끝남: 한 명이 누르면 모두에게서 내려감 · 되돌리기 ⑤ 72시간 경계 · 부서장 띠 ⑥ 다른 부서 · 키핑 다른 동에는 안 보임 ⑦ 적는 창(저장 모양 · 동 · 누름 수) ⑧ 예전 기록 · 넘겨받은 일 ⑨ 영어 · 휴대폰
const { open, chromium } = require('./ui-common.js'); const fs = require('fs'), S = process.env.S;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : typeof note === 'string' ? note : JSON.stringify(note)).replace(/\s+/g, ' ').slice(0, 900)}`); };
const T = s => new Date(s + ':00+09:00').getTime(), D = '2026-12-02', errs = [];
const hv = (at, by, memo, o) => Object.assign({ dept: 'FO', role: 'FO', date: at.slice(0, 10), at: T(at), by, nm: by, uid: '', memo, why: '', leftTotal: 0, left: [], other: [], rule: 4, sh: 'day' }, o);
const seen = (at, by, ids, o) => Object.assign({ dept: 'FO', role: 'FO', at: T(at), by, nm: by, uid: '', k: 'seen', hv: ids, items: [] }, o);
const du = (at, by, o) => Object.assign({ type: 'start', dept: 'FO', name: by, uid: '', at: T(at), date: at.slice(0, 10) }, o);
const W = (p, ms) => p.waitForTimeout(ms);
const col = (p, c) => p.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => a.at - b.at), c);
const clk = (p, a, v, ms = 450) => p.evaluate(([a, v]) => { const e = document.createElement('i'); e.dataset[a] = v; document.getElementById('view').append(e); e.click(); e.remove(); }, [a, v]).then(() => W(p, ms));
const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e && !e.hidden && e.getBoundingClientRect().height ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
(async () => {
  const b = await chromium.launch(), seed0 = fs.readFileSync(S + '/data/seed.json', 'utf8');
  const scr = async (time, me, docs, o = {}) => {   // 한 사람의 화면 하나
    const ctx = await b.newContext({ viewport: o.phone ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: !!o.phone, hasTouch: !!o.phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), s = Object.assign(JSON.parse(seed0), docs), r = o.role || 'fo';
    await ctx.addInitScript(([s, me, r, o]) => { if (localStorage.getItem('z')) return; localStorage.setItem('z', '1'); for (const k in s) localStorage.setItem('opsFrame:v1:' + k, JSON.stringify(s[k])); const U = Object.assign({ ['dutyMe:' + r]: me, ['guided:' + r]: '1', staffTest: '1' }, o.ui); for (const k in U) localStorage.setItem('opsFrameUi:' + k, U[k]); }, [s, me, r.toUpperCase(), { ui: o.ui || {} }]);
    const { page: p, log } = await open(b, { role: r, keep: ctx, time: time + ':20+09:00' }); p.on('close', () => errs.push(...log.filter(x => /pageerror/.test(x)))); await W(p, 300); p.end = () => p.close().then(() => ctx.close()); return p;
  };
  const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
  // ① 세 경우
  const A = async () => { for (const [n, at, st, now] of [['주간 17:00 → 미들(14:00 시작) 17:01', '2026-12-02T17:00', '2026-12-02T14:00', '2026-12-02T17:01'], ['미들 23:00 → 야간(22:50 시작) 23:01', '2026-12-02T23:00', '2026-12-02T22:50', '2026-12-02T23:01'], ['야간 08:00 → 주간(07:50 시작) 08:01', '2026-12-02T08:00', '2026-12-02T07:50', '2026-12-02T08:01']]) {
      const p = await scr(now, '받는이', { handovers: { h1: hv(at, '앞사람', '공지 확인 바람') }, duty: { d: du(st, '받는이') } }), t = await txt(p, '#hvNew'); rec('① ' + n + ': 글까지 바로 보임', /새 인수인계 1/.test(t) && /공지 확인 바람/.test(t) && /앞사람 · 오늘/.test(t), t); await p.end(); } };
  // ② ③ ④ 화면을 켜 둔 채로
  const B = async () => {
    const docs = { handovers: { h0: hv('2026-12-01T17:00', '박주간', '로비 공사 안내') }, handoffs: { s0: seen('2026-12-01T17:01', '이미들', ['h0']) }, duty: { a: du('2026-12-02T14:00', '이미들'), c: du('2026-12-02T14:05', '강미들') } };
    const p = await scr('2026-12-02T17:00', '이미들', docs);
    rec('② 이미 본 것은 안 뜸(안 끝났어도)', !(await txt(p, '#hvNew')));
    await p.evaluate(d => { window.__guardRole = 'FO'; return OPS.Store.add('handovers', d); }, hv('2026-12-02T17:00', '박주간', '1207호 23시 도착\n[시설] 리모컨 부품 내일')); await W(p, 400);
    const t1 = await txt(p, '#hvNew'), to = await txt(p, '#opsToast');
    rec('① 켜 둔 화면에 새로고침 없이: 카드(두 줄 = 두 건) + 풍선', /새 인수인계 2/.test(t1) && /1207호 23시 도착/.test(t1) && /리모컨 부품 내일/.test(t1) && /새 인수인계 2건/.test(to), t1 + ' | ' + to);
    await p.click('#hvNew [data-hvseen]'); await W(p, 400);
    const ho = (await col(p, 'handoffs')).pop(), h1 = (await col(p, 'handovers')).pop();
    rec('② [확인했습니다] 1번 → 내 화면에서 내려감 · 본 기록에 이름과 글 id · 넘겨받은 일은 확인한 것으로 적지 않음(k)', !(await txt(p, '#hvNew')) && ho.nm === '이미들' && ho.k === 'seen' && ho.hv.join() === h1.id, ho);
    await clk(p, 'tab', 'shift'); const o1 = await txt(p, '#hvOpen');
    rec('② 안 끝난 인수인계 3 · 본 사람과 아직 안 본 근무자', /안 끝난 인수인계 3/.test(o1) && /본 사람: 이미들 17:00/.test(o1) && /아직 안 봄: 강미들\(근무 중\)/.test(o1), o1);
    // 다른 사람이 봐도 그대로
    await p.evaluate(() => { document.querySelector('#hvOpen [data-hvit$=".0"]:nth-of-type(2) [data-hvline]').click(); }); await W(p, 300); await p.fill('#hvLineTx', '23시 30분으로\n늦어짐 010-1234-5678'); await p.click('#hvLineForm [type=submit]'); await W(p, 500);
    const ln = (await col(p, 'handoffs')).find(x => x.k === 'line') || {};
    rec('③ [한 줄 더 적기] → 그 건 밑에 남음 · 글은 items 칸(감사 기록이 번호를 가리는 칸) · 쓴 사람에게는 새것으로 안 뜸', ln.of === h1.id && ln.ln === 0 && /^23시 30분으로 늦어짐/.test(ln.items) && !ln.memo && /23시 30분으로/.test(await txt(p, '#hvOpen')) && !(await txt(p, '#hvNew')), ln);
    const all = { handovers: Object.fromEntries((await col(p, 'handovers')).map(x => [x.id, x])), handoffs: Object.fromEntries((await col(p, 'handoffs')).map(x => [x.id, x])), duty: docs.duty };
    const q = await scr('2026-12-02T17:05', '강미들', all), tq = await txt(q, '#hvNew'), nq = await q.evaluate(() => [document.querySelectorAll('#hvNew li').length, document.querySelectorAll('#hvNew [data-hvseen]').length]);
    rec('② 이미들이 확인해도 강미들 화면에는 남아 있음(어제 것까지 3건) · 화면 위에는 2건만, [확인했습니다] 대신 [모두 읽기 · 외 1건]', /새 인수인계 3/.test(tq) && /모두 읽기 · 외 1건/.test(tq) && nq.join() === '2,0', tq + nq);
    await q.click('#hvNew [data-hvrecv]'); await W(q, 300); const dq = await txt(q, '#dlg'); await q.click('#dlg [data-handoff]'); await W(q, 500);
    rec('② 받기 창에서 3건을 모두 읽고(덧글 포함) 확인 → 카드 내려감', /23시 30분으로/.test(dq) && /로비 공사/.test(dq) && !(await txt(q, '#hvNew')), dq);
    await q.evaluate(d => { window.__guardRole = 'FO'; return OPS.Store.add('handoffs', d); }, { dept: 'FO', role: 'FO', at: T('2026-12-02T17:06'), by: '이미들', nm: '이미들', uid: '', k: 'line', of: h1.id, ln: 1, items: '부품 왔음' }); await W(q, 400);
    const t3 = await txt(q, '#hvNew'); rec('③ 덧글이 더해지면 이미 확인한 사람에게 그 건만 다시', /새 인수인계 1/.test(t3) && /부품 왔음/.test(t3) && !/1207호/.test(t3), t3); await q.end();
    // ④ 끝남
    await p.evaluate(() => { const x = document.querySelector('#hvOpen [data-hvdone]'); x.click(); x.click(); }); await W(p, 500);
    const en = (await col(p, 'handoffs')).filter(x => x.k === 'end'), e1 = await txt(p, '#hvEnded');
    rec('④ [끝남] 1번(두 번 눌러도 기록 하나) → 안 끝난 것 2 · 끝난 인수인계에 누가 · 언제', en.length === 1 && en[0].of === 'h0' && /안 끝난 인수인계 2/.test(await txt(p, '#hvOpen')) && /로비 공사 안내.*끝남: .*이미들 · 오늘 17:0/.test(e1), e1);
    const z = await scr('2026-12-02T22:55', '최야간', Object.assign({}, all, { handoffs: Object.assign({}, all.handoffs, { e: en[0] }), duty: { n: du('2026-12-02T22:50', '최야간') } })), tz = await txt(z, '#hvNew');
    rec('④ 끝난 것은 아직 안 본 사람에게도 안 뜸 · 나머지는 다음 근무로 이어짐', /새 인수인계 2/.test(tz) && !/로비 공사/.test(tz), tz); await clk(z, 'tab', 'shift'); rec('④ 다른 직원에게는 [되돌리기]가 없음(결정 35)', /로비 공사/.test(await txt(z, '#hvEnded')) && !(await z.locator('#hvEnded [data-hvreopen]').count())); await z.end();
    await p.click('#hvEnded [data-hvreopen]'); await W(p, 400); rec('④ 누른 본인 [되돌리기] → 다시 안 끝난 것 3', /안 끝난 인수인계 3/.test(await txt(p, '#hvOpen')) && !(await txt(p, '#hvEnded'))); await p.end();
  };
  // [근무 시작] · 넘겨받은 일 · 예전 기록
  const C = async () => {
    const docs = { handovers: { h1: hv('2026-12-02T17:00', '박주간', '1207호 23시 도착', { leftTotal: 2, why: '손님 재실', left: [{ label: '우리 부서로 온 열린 업무', n: 2 }] }), old: hv('2026-12-02T16:00', '옛사람', '예전 모양 글', { rule: 3, nm: undefined, sh: undefined }), me: hv('2026-12-01T07:55', '최야간', '내가 적은 것', { sh: 'night' }) },
      tasks: { t1: { propertyId: 'p1', kind: 'request', title: '짐 보관 확인', detail: '', room: '', building: '', roomId: '', fromDept: 'HK', toDept: 'FO', priority: '일반', status: '접수', createdAt: T('2026-12-02T10:00'), updatedAt: T('2026-12-02T10:00'), createdBy: '가' } },
      handoffs: { l: { dept: 'FO', role: 'FO', at: T('2026-12-02T22:30'), by: '이미들', nm: '이미들', uid: '', k: 'line', of: 'h1', ln: 0, items: '늦는다고 함' } }, duty: {} };
    const p = await scr('2026-12-02T22:52', '최야간', docs, { ui: { dutyAskTest: '1' } });
    rec('근무 시작 전에는 카드가 뜨지 않음', !(await txt(p, '#hvNew'))); await p.evaluate(() => document.querySelector('#dlg [data-duty=start]').click()); await W(p, 800);
    const d = await txt(p, '#dlg');
    rec('⑧ [근무 시작] → 인수인계 받기: 처음 보는 2(새 글 + 예전 모양) · 남긴 일과 이유 · 이미 확인한 1(내가 적은 것) · 넘겨받은 일(덧글 기록이 있어도 사라지지 않음)', /인수인계 받기/.test(d) && /처음 보는 내용 2/.test(d) && /늦는다고 함/.test(d) && /예전 모양 글/.test(d) && /남긴 일 2건 · 이유: 손님 재실/.test(d) && /이미 확인한 내용 1건/.test(d) && /짐 보관 확인/.test(d), d);
    await p.click('#dlg [data-handoff]'); await W(p, 600); const H = (await col(p, 'handoffs')).filter(x => x.hv);
    rec('⑧ [확인했습니다] 1번: 글 3개(글 2 · 덧글 1) + 넘겨받은 일이 함께 · 카드도 내려감', H.length === 1 && H[0].hv.slice().sort().join() === 'h1,l,old' && !H[0].k && H[0].items.some(x => x.id === 't1') && !(await txt(p, '#hvNew')) && !(await txt(p, '.dutybar.hvb')), H);
    await p.end();
  };
  const E = async () => {
    // ⑤ 72시간
    const o = { ui: { staffTest: '', staffTestHead: '1' } }, docs = { handovers: { a: hv('2026-11-29T16:59', '가', '오래된 것'), c: hv('2026-11-29T17:02', '나', '아직 아닌 것') }, duty: {} };
    const p = await scr('2026-12-02T17:00', '정부장', docs, o), bar = await p.evaluate(() => document.getElementById('openbar').textContent); await clk(p, 'tab', 'shift'); const t = await txt(p, '#hvOpen');
    rec('⑤ 3일(72시간) 넘은 것만 표시 · 부서장 띠 1', /3일 넘은 인수인계\s*1/.test(bar) && /3일 넘음(공통)? ?(공통 )?오래된 것/.test(t) && (t.match(/3일 넘음/g) || []).length === 1, (bar.match(/.{0,20}3일.{0,20}/)||['없음'])[0] + ' | ' + t); await p.end();
    const q = await scr('2026-12-02T17:00', '직원', docs); rec('⑤ 일반 직원 띠에는 없음', !/3일 넘은/.test(await q.evaluate(() => document.getElementById('openbar').textContent))); await q.end();
    // ⑥ 키핑: 프론트 것 · 다른 동 것은 안 보임
    const k = { dept: 'HK', role: 'HK' }, kd = { handovers: { f: hv('2026-12-02T16:00', '프', '프론트 글'), m: hv('2026-12-02T16:00', '키1', '본관 글', { ...k, b: 'main' }), n: hv('2026-12-02T16:00', '키2', '신관 글', { ...k, b: 'annex' }) }, duty: { a: du('2026-12-02T09:00', '키핑A', { dept: 'HK', b: 'main' }) } };
    const h = await scr('2026-12-02T17:00', '키핑A', kd, { role: 'hk' }), th = await txt(h, '#hvNew'); rec('⑥ 키핑은 자기 동 글만', /본관 글/.test(th) && !/신관 글|프론트 글/.test(th), th); await h.end();
    const m = await scr('2026-12-02T17:00', '키핑A', kd, { role: 'hk', ui: { fieldSimpleTest: '1' } }); rec('⑥ 룸메이드 단순 화면에는 인수인계 없음(그대로)', !(await txt(m, '#hvNew'))); await m.end();
  };
  const F = async phone => {   // ⑦ 적는 창
    const docs = { handovers: { g: hv('2026-12-01T17:00', '이미들', '정수기 점검 기다림') }, duty: { a: du('2026-12-02T08:00', '박주간'), c: du('2026-12-02T14:00', '이미들') } }, n = phone ? '휴대폰' : 'PC';
    const p = await scr('2026-12-02T17:00', '박주간', docs, { phone }); const nos = await p.evaluate(() => { const R = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms), c = {}; R.forEach(r => (c[r.no] = c[r.no] || []).push(r.b)); const k = Object.keys(c).filter(x => x.length >= 3); return { two: k.find(x => c[x].length > 1), one: k.find(x => c[x].length === 1 && c[x][0] === 'annex') || k.find(x => c[x].length === 1), m: c }; });
    await p.evaluate(() => [...document.querySelectorAll('.dutycell [data-duty="end"]')].find(x => x.getBoundingClientRect().width).click()); await W(p, 500); let d = await txt(p, '#dlg');
    rec(`⑦ ${n}: 받는 사람 = 지금 근무 중 1명 + 다음 근무자(이름까지) · 이어지는 내용이 먼저 보임`, /지금 근무 중 1명 \+ 다음 근무자/.test(d) && /이미들 — 바로 보입니다/.test(d) && /이어지는 내용 1/.test(d) && /정수기/.test(d), d);
    await p.fill('#hvMemo', `${nos.two}호 손님 늦게 도착\n${nos.one}호 짐 보관\n010-1234-5678 로 연락, 2000원 받음`); await W(p, 150);
    const ask = await p.evaluate(() => [...document.querySelectorAll('.hask')].map(x => x.textContent)); rec(`⑦ ${n}: 두 동에 다 있는 호수만 묻는다`, ask.length === 1 && ask[0].startsWith(nos.two + '호는'), { ask, two: nos.two, one: nos.one });
    await p.click('.hask [data-hvpb="annex"]'); await p.click('#hvGoOn [data-hvdone]'); await W(p, 400);
    const keep = await p.evaluate(() => [document.getElementById('hvMemo').value.length > 20, document.getElementById('hvGoOn').textContent.trim(), (document.querySelector('.hask [aria-pressed=true]') || {}).textContent, document.getElementById('dlg').open]); rec(`⑦ ${n}: 창 안에서 [끝남] → 그 줄만 내려가고 쓰던 글은 그대로`, keep[0] && !keep[1] && keep[2] === '신관' && keep[3], keep);
    const sz = await p.evaluate(() => { const d = document.getElementById('dlg'); return { over: d.scrollWidth - d.clientWidth, h: Math.min(...[...d.querySelectorAll('button:not(.x),textarea')].filter(x => x.getBoundingClientRect().height).map(x => Math.round(x.getBoundingClientRect().height))) }; }); rec(`⑦ ${n}: 가로 넘침 0 · 누르는 칸 44px 이상`, sz.over <= 0 && sz.h >= 44, sz);
    if (await p.locator('[data-hvwhy]').count()) await p.locator('[data-hvwhy]').first().click(); await p.click('#hvForm [type=submit]'); await W(p, 700);
    const h = (await col(p, 'handovers')).pop(), dt = (await col(p, 'duty')).filter(x => x.type === 'end');
    rec(`⑦ ${n}: 저장 = rule 4 · 줄마다 동 · 근무 이름(주간) · 받을 근무 23시 · 근무 끝도 함께`, h.rule === 4 && h.sh === 'day' && h.nm === '박주간' && JSON.stringify(h.lb) === JSON.stringify(['annex', nos.m[nos.one][0], '']) && new Date(h.toAt + 9 * 36e5).getUTCHours() === 23 && dt.length === 1, h); await p.end();
  };
  const G = async () => {   // ⑨ 영어 · 휴대폰 카드
    const docs = { handovers: { h: hv('2026-12-02T17:00', '박주간', '아주 긴 글 '.repeat(20)) }, duty: { a: du('2026-12-02T14:00', '이미들') } };
    const p = await scr('2026-12-02T17:05', '이미들', docs, { phone: 1 }); await p.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await p.reload(); await W(p, 1200); const t = await txt(p, '#hvNew'), ov = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, Math.round(document.querySelector('#hvNew .btn.main').getBoundingClientRect().height)]);
    rec('⑨ 휴대폰 · 영어: 가로 넘침 0 · 단추 56px 이상 · 화면 말은 영어, 쓴 글은 그대로', ov[0] <= 0 && ov[1] >= 56 && /New handover/.test(t) && /아주 긴 글/.test(t) && /박주간/.test(t), t.slice(0, 120) + ' ' + ov); await p.end();
    const c = await scr('2027-01-01T00:10', '이미들', { handovers: { h: hv('2026-12-31T23:00', '박주간', '해 넘긴 글', { sh: 'mid' }) }, duty: { a: du('2026-12-31T22:50', '이미들') } }), tc = await txt(c, '#hvNew'); rec('해를 넘긴 야간: 어제 글로 보임', /해 넘긴 글/.test(tc) && /미들 박주간 · 어제 23:00/.test(tc), tc); await c.end();
  };
  for (const r of await Promise.allSettled([A(), B(), C(), E(), F(false), F(true), G()])) if (r.status === 'rejected') rec('시험이 중간에 멈춤', false, String(r.reason).slice(0, 300));
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3)); await b.close(); const f = R.filter(x => !x).length; console.log(`\n인수인계 628: ${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
