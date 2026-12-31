// 0045 예약표 자동 반영 줄 · 큰 변화 [확인하고 반영] 시험(2026-12-09, 결정 92 = 가) — js/app.js resvLine · resvConfirm
//   서버 상태(sync_state resv 줄)를 흉내 낸다(로컬 판에는 서버가 없어 OPS.SB를 가짜로 끼움).
//   ① 정상(5분 전 성공) → 줄 없음 · 예전 "n시간 전 예약표" 경고도 없음 ② 큰 변화 대기 → 관리자 화면에 숫자 + [확인하고 반영] → 누르면 gsheet_resv_confirm 1번 · 한 줄 안내
//   ③ 키핑 화면 → 단추 없음(프론트가 확인 중 안내) ④ 40분 소식 없음 / 3번 실패 → 빨간 멈춤 줄 + "예약표를 올려서 이어 가기" ⑤ 0045 전(권한 오류) → 예전 경고 ⑥ 화면 오류 0
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', NOW = Date.parse(`${D}T10:10:00+09:00`);
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  const tab = async () => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(600); };
  // 가짜 서버: clean 줄은 없음, resv 줄 = row(err = 0045 전 권한 오류). rpc 호출은 기록
  const fake = async (row, err) => { await p.evaluate(([row, err]) => {
    window.__rpc = [];
    window.OPS.SB = { from: t => ({ select: () => ({ eq: (c, v) => ({ maybeSingle: async () => t !== 'sync_state' ? { data: null, error: null } : v === 'resv' ? (err ? { data: null, error: { code: '42501' } } : { data: row, error: null }) : { data: null, error: null } }) }) }),
      rpc: async n => { window.__rpc.push(n); return { data: { n: 12, propSkip: false }, error: null }; } };
    try { const M = JSON.parse(localStorage.getItem('opsFrame:v1:property')); } catch (e) {}
  }, [row, err]); await p.clock.fastForward(61000); await tab(); await tab(); };
  const stale = () => p.evaluate(() => [...document.querySelectorAll('#view .stale')].map(e => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), role: e.getAttribute('role'), btn: !!e.querySelector('[data-resvok]') })));
  const iso = ms => new Date(ms).toISOString(), now = () => p.evaluate(() => Date.now());
  // 예전 경고가 나오게: 객실 정보의 예약표 반영 시각을 9시간 전으로
  await p.evaluate(t => { const k = 'opsFrame:v1:property'; const M = JSON.parse(localStorage.getItem(k) || '{}'); const doc = Array.isArray(M) ? M[0] : M; }, NOW);
  await tab();
  await fake({ last_ok_at: iso(await now() - 5 * 60000 + 61000), fail_streak: 0, rooms_changed: 3 }); let L = await stale();
  rec('① 정상(5분 전 성공) → 예약표 줄 · 시간 경고 없음', !L.some(x => /예약표/.test(x.t)), JSON.stringify(L));
  await fake({ last_ok_at: iso(await now()), fail_streak: 0, hold_at: iso(await now()), hold_diff: { before: { stay: 40, out: 12, inn: 10 }, after: { stay: 9, out: 12, inn: 3 }, lost: 2 } }); L = await stale();
  const h = L.find(x => x.btn);
  rec('② 큰 변화 대기 → 관리자: 숫자(재실 40→9 · 입실 10→3 · 진행 중 2실) + [확인하고 반영]', !!h && /자동 반영을 멈췄습니다/.test(h.t) && /재실 40→9/.test(h.t) && /입실 10→3/.test(h.t) && !/퇴실 12→12/.test(h.t) && /진행 중인 방 2실/.test(h.t) && h.role === 'alert', JSON.stringify(L));
  await p.click('[data-resvok]'); await p.waitForTimeout(400);
  const calls = await p.evaluate(() => window.__rpc), msg = await p.evaluate(() => ((document.getElementById('opsToast') || {}).textContent || '') + ' ' + ((document.getElementById('alert') || {}).textContent || ''));   // 누른 직후 = 아래 알림(opsToast)
  rec('②-2 누르면 gsheet_resv_confirm 1번 · "반영했습니다 · 바뀐 방 12실 — 다음은 …" 한 줄', calls.join() === 'gsheet_resv_confirm' && /반영했습니다/.test(msg) && /12실/.test(msg) && /다음은/.test(msg), calls.join() + ' / ' + msg);
  // ②-3 견줄 객실 상태(오늘 · 어제)가 없으면 예약표를 고쳐도 저절로 안 풀림 → 안내가 다름. 있으면 예전 안내
  const heldRow = async () => ({ last_ok_at: iso(await now()), fail_streak: 0, hold_at: iso(await now()), hold_diff: { before: { stay: 40 }, after: { stay: 9 }, lost: 0 } });
  const rooms = async on => { await p.evaluate(async on => { const S = window.OPS.Store, t = Date.now(); for (const d of [window.OPS.ymd(t), window.OPS.ymd(t - 864e5)]) { const c = (await S.get('roomDays', d)) || {}; if (!on) (window.__rd = window.__rd || {})[d] = c.rooms; await S.set('roomDays', d, Object.assign({}, c, { rooms: on ? window.__rd[d] || { 'main-301': { stay: '연박' } } : {} })); } }, on); await p.waitForTimeout(400); };
  await rooms(false); await fake(await heldRow()); const n1 = (await stale()).find(x => x.btn); await rooms(true); await fake(await heldRow()); const n2 = (await stale()).find(x => x.btn);
  rec('②-3 견줄 판이 없는 멈춤: "25분쯤 뒤에 누르세요 · 저절로 풀리지 않습니다" · 판이 있으면 "보통 15분 안에(늦으면 25분쯤) 다시 읽습니다"', !!n1 && !!n2 && /25분쯤 뒤에 누르세요/.test(n1.t) && /멈춘 때 숫자: 재실 40→9/.test(n1.t) && !/멈춘 때 숫자/.test(n2.t) && !/15분 안에/.test(n1.t) && /보통 15분 안에\(늦으면 25분쯤\) 다시 읽습니다/.test(n2.t) && !/저절로/.test(n2.t), JSON.stringify([n1, n2]));
  // ②-4 손님 이름 · 연락처만 못 넣음: 작은 줄(멈춤 경고 아님) · 다시 들어가면 사라짐 · 멈춤과 겹치면 둘 다
  const gm = () => p.evaluate(() => { const e = [...document.querySelectorAll('#view .resvguest')]; return { n: e.length, t: e[0] ? e[0].textContent.trim() : '', fs: e[0] ? parseFloat(getComputedStyle(e[0]).fontSize) : 0, big: document.querySelectorAll('#view .resvtop').length, sw: document.documentElement.scrollWidth <= innerWidth }; });
  const gRow = async () => ({ last_ok_at: iso(await now()), fail_streak: 1, last_code: 'guest', last_msg: '객실 상태는 반영했지만 …' });
  await fake(await gRow()); const g1 = await gm(); await fake(Object.assign(await heldRow(), { last_code: 'guest' })); const g2 = await gm(); await fake({ last_ok_at: iso(await now()), fail_streak: 0 }); const g3 = await gm();
  rec('②-4 손님만 실패: 작은 한 줄 · 큰 경고 없음 · 멈춤이면 둘 다 · 다시 들어가면 사라짐', g1.n === 1 && /손님 이름 · 연락처를 넣지 못함 — 다음 자동 읽기에서 다시 넣습니다/.test(g1.t) && g1.big === 0 && g1.fs <= 14 && g1.sw && g2.n === 1 && g2.big === 1 && g3.n === 0, JSON.stringify([g1, g2, g3]));
  // ③ 키핑 부서장 화면: 단추 없음
  await p.evaluate(() => { location.hash = '#hk'; }); await p.waitForTimeout(500);
  const hk = p.locator('#lock button:visible', { hasText: '하우스키핑' }).first(); if (await hk.count()) await hk.click(); await p.waitForTimeout(500);
  await fake({ last_ok_at: iso(await now()), fail_streak: 0, hold_at: iso(await now()), hold_diff: { before: { stay: 40 }, after: { stay: 9 }, lost: 0 } }); L = await stale();
  const role = await p.evaluate(() => (window.OPS && window.OPS.__st && window.OPS.__st.role) || '');
  rec('③ 프론트 · 관리가 아니면 [확인하고 반영] 없음', !L.some(x => x.btn), JSON.stringify(L) + ' ' + role);
  await fake(await gRow()); const g4 = await gm(); rec('③-2 키핑 화면에는 손님 정보 실패 줄 없음', g4.n === 0, JSON.stringify(g4));
  await p.evaluate(() => { location.hash = '#mg'; }); await p.waitForTimeout(500);
  const k2 = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k2.count()) await k2.click(); await p.waitForTimeout(500);
  await fake({ last_ok_at: iso(await now() - 40 * 60000), fail_streak: 0 }); L = await stale();
  rec('④ 40분 소식 없음 → 빨간 멈춤 줄(alert) · 예약표를 올려서 이어 가기', L.some(x => /예약표 자동 반영 멈춤/.test(x.t) && /소식이 없습니다/.test(x.t) && /올려서 이어 가세요/.test(x.t) && x.role === 'alert'), JSON.stringify(L));
  await fake({ last_ok_at: iso(await now() - 2 * 60000), fail_streak: 3, last_msg: '예약표 머리 칸(동 · 호수 · 객실명 · 날짜 줄)이 바뀌어 읽지 못했습니다' }); L = await stale();
  rec('④-2 3번 연속 실패 → 서버 원인 글', L.some(x => /멈춤/.test(x.t) && /머리 칸/.test(x.t)), JSON.stringify(L));
  await fake(null, true); L = await stale();
  rec('⑤ 0045 전(권한 오류) → 예약표 자동 반영 줄 없음(예전 경고 규칙)', !L.some(x => /자동 반영/.test(x.t)), JSON.stringify(L));
  // ⑦~⑩ 2026-12-14 대표 결정 239(최신 예약표만): 판 위 "마지막 반영 n분 전" · 멈춤 경고 맨 위(프론트 · 관리 · OWNER) · 객실 변경 · 예약 추가 = 예약표 안내
  const go = async t => { await p.evaluate(t => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector(`[data-tab="${t}"]`); if (e) e.click(); }, t); await p.waitForTimeout(600); };
  await fake({ last_ok_at: iso(await now() - 7 * 60000), fail_streak: 0, rooms_changed: 2 }); await go('board');
  const age = await p.evaluate(() => { const e = document.getElementById('resvBtn'); return e.textContent + ' | ' + e.title; });   // 2026-12-27 지시 543: 판 위 줄 → 머리줄 칩
  rec('⑦ 정상: 머리줄 칩 "예약표 n분 전" · 마지막 반영 시각 · 24시간 자동 · 고치면 보통 15분, 늦으면 25분쯤', /^예약표 \d+분 전 \| 마지막 반영 .*\d\d:\d\d · 24시간 자동으로 읽음/.test(age) && /예약표를 고치면 보통 15분, 늦으면 25분쯤/.test(age), age);
  { const src = (await (await fetch('http://127.0.0.1:8765/js/app.js')).text()).split('\n').filter(l => !/^\s*\/\//.test(l)), raw = src.filter(l => /\d+분 (안에|뒤에?) (OPS|반영|다시 읽|새 방)/.test(l)); rec('⑦-2 예약표 반영 시간 글은 상수 한 곳(RESV_WAIT · RESV_IN)뿐 — 화면 글에 분 숫자를 직접 쓴 곳 0', raw.length === 0 && src.filter(l => /\$\{RESV_(IN|WAIT|LATE)\}/.test(l)).length >= 9, raw.join('\n').slice(0, 300)); }
  // 해 넘김(2026-12-23): 반영은 되고 있어도 확인할 것이 있으면 맨 위 한 줄 · 없으면 "2026년 예약표 기준"만
  const yr = async v => { await p.evaluate(async v => { const S = window.OPS.Store, c = (await S.get('stayIndex', 'main')) || {}; await S.set('stayIndex', 'main', Object.assign({}, c, { yr: v })); }, v); await p.waitForTimeout(400); };
  await yr({ src: 2025, warn: ['2026년 예약표를 읽지 못해 2025년 예약표로 반영합니다 <b>'] }); await go('work');
  const y1 = await p.evaluate(() => { const e = document.querySelector('#view .resvtop .resvyr'); return { t: e ? e.textContent.replace(/\s+/g, ' ').trim() : '', role: e && e.getAttribute('role'), sw: document.documentElement.scrollWidth <= innerWidth }; });
  rec('⑦-2 해 넘김 알림: 다른 메뉴에서도 화면 맨 위 한 줄(글자 그대로 · 넘침 없음)', /예약표 확인/.test(y1.t) && /읽지 못해/.test(y1.t) && /<b>/.test(y1.t) && y1.role === 'alert' && y1.sw, JSON.stringify(y1));
  await fake(await gRow()); await go('work'); const y3 = await p.evaluate(() => ({ yr: document.querySelectorAll('#view .resvtop .resvyr').length, g: document.querySelectorAll('#view .resvguest').length }));
  await fake(Object.assign(await gRow(), { last_ok_at: iso(await now() - 40 * 60000) })); await go('work'); const y4 = await p.evaluate(() => ({ stop: /자동 반영 멈춤/.test((document.querySelector('#view .resvtop') || {}).textContent || ''), g: document.querySelectorAll('#view .resvguest').length }));
  rec('⑦-4 해 넘김 알림 + 손님만 실패: 둘 다 보임 · 멈춤 경고일 때는 멈춤 줄만', y3.yr === 1 && y3.g === 1 && y4.stop && y4.g === 0, JSON.stringify([y3, y4]));
  await fake({ last_ok_at: iso(await now()), fail_streak: 0 });
  await yr({ src: 2025, warn: [] }); await go('board');
  await p.click('#resvBtn'); await p.waitForTimeout(150);
  const y2 = await p.evaluate(() => { const d = document.getElementById('dlg'), a = d.textContent; d.close(); return { a,  n: document.querySelectorAll('#view .resvyr').length }; });
  rec('⑦-3 확인할 것이 없으면 경고 없이 "2025년 예약표 기준"', /2025년 예약표 기준/.test(y2.a) && y2.n === 0, JSON.stringify(y2));
  await yr({ src: 2025, hold: 1, warn: [] }); await go('board'); await p.click('#resvBtn'); await p.waitForTimeout(200);
  const y5 = await p.evaluate(() => { const d = document.getElementById('dlg'), a = d.textContent; d.close(); return { a, n: document.querySelectorAll('#view .resvyr').length }; });
  rec('⑦-6 한 해 예약표만 쓰는 때(결정 624): "저절로 바뀜"이라고 하지 않음 · 경고 줄 없음', /2025년 예약표 기준입니다\. 2026년 예약표는 읽지 않습니다/.test(y5.a) && !/자동으로 바뀜/.test(y5.a) && y5.n === 0, y5.a.slice(0, 200));
  await yr(null);
  await fake({ last_ok_at: iso(await now() - 40 * 60000), fail_streak: 0 }); await go('work');
  const top = await p.evaluate(() => { const v = document.getElementById('view'), t = v.querySelector('.resvtop'); return { t: t ? t.textContent.replace(/\s+/g, ' ').trim() : '', first: !!t && v.firstElementChild === t, fs: t ? parseFloat(getComputedStyle(t.querySelector('.stale')).fontSize) : 0 }; });
  rec('⑧ 멈춤 · 관리자 · 다른 메뉴(처리 대기): 화면 맨 위 큰 경고(16px 이상)', /예약표 자동 반영 멈춤/.test(top.t) && top.first && top.fs >= 16, JSON.stringify(top));
  await go('board');
  const dupN = await p.evaluate(() => [...document.querySelectorAll('#view .stale')].filter(e => /자동 반영 멈춤/.test(e.textContent)).length);
  const noAge = await p.evaluate(() => !/예약표[^·]{0,20}\d+분 전/.test(document.getElementById('view').textContent) && document.getElementById('resvChip').dataset.k === 'stop');
  rec('⑧-2 판에서는 멈춤 경고 한 번만(맨 위) · 판 안에 "n분 전" 줄 없음 · 칩도 멈춤', dupN === 1 && noAge, `멈춤 줄 ${dupN} · n분 전 없음 ${noAge}`);
  await go('work');
  await p.evaluate(() => { document.querySelectorAll('details[data-fold]').forEach(d => d.open = true); }); await p.waitForTimeout(300);
  const fo = await p.evaluate(() => ({ note: [...document.querySelectorAll('#view .resvonly')].map(e => e.textContent.trim()), rc: !!document.querySelector('[data-rc="save"]') }));
  await go('svc');   // 예약 추가 칸(frontTools)은 「청소 · 재실」 화면에 있다
  Object.assign(fo, await p.evaluate(() => ({ add: !!document.getElementById('addStay'), note2: [...document.querySelectorAll('#view .resvonly')].map(e => e.textContent.trim()) })));
  fo.note = fo.note.concat(fo.note2);
  rec('⑨ 프론트 도구: 예약 추가 칸 없음 · "새 예약 · 워크인 · 연장은 예약표에" 안내 · 룸체인지 칸에 "객실 변경은 예약표에서" 안내(룸체인지 업무 등록 단추는 그대로)', !fo.add && fo.note.some(t => /예약표에 적으면/.test(t)) && fo.note.some(t => /객실 변경은 예약표에서/.test(t)) && fo.rc, JSON.stringify(fo));
  await go('board');
  await p.evaluate(() => { const e = document.querySelector('.rt[data-room]'); if (e) e.click(); }); await p.waitForTimeout(600);
  const dlg = await p.evaluate(() => { const B = document.getElementById('dlgBody'); return { add: !!B.querySelector('#roomAdd'), note: !!B.querySelector('.resvonly') }; }); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  rec('⑩ 객실 창: [이 객실 예약 추가] 없음 · 예약표 안내 한 줄', !dlg.add && dlg.note, JSON.stringify(dlg));
  rec('⑥ 화면 오류 없음', errs.length === 0, errs.join(' | '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: 통과'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
