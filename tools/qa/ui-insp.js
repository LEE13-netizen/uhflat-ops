// 2026-12-09 인스펙(룸메이드 청소 인스펙션) 1차 — 대표 결정 136 = 나 · 140 = 가(화면만, DB 변경 없음) · 141 · 144 · 145(이름 「인스펙」) (docs/객실점검-인스펙션-설계메모.md, web/hk-insp.js)
//   ① 기준표가 없을 때: 재고 화면 "인스펙 항목 없음" · 룸메이드 화면은 예전 그대로(인스펙 창 안 뜸)
//   ② 기준표(키핑 부서장): 붙여넣기 → 한 줄 = 한 항목 · "청소 전" = 「퇴실 · 청소 시작 때」 미리 고름 · 구역 · 가는 곳이 비면 저장 막힘 → 저장 → [인스펙 켜기]
//   ③ 프론트는 고칠 수 없음(칸 없음 · 서버 규칙 흉내 0031이 거절)
//   ⑧-A 남의 방(결정 146 · 2026-12-21): 목록에 없음 · 화면 밖에서 눌러도 창 안 열림 · 부서장 배정 뒤에는 나옴
//   (2026-12-12 대표 지시 02:40:56 UTC — 청소 시작을 누르면 체크리스트 · 수건을 그 자리에서: ④⑤⑥은 「청소 기록」 작업 화면 기준. 재실 = [▶ 시작] → [청소 완료] 1번, 퇴실 = 결정 204로 [청소 완료] · [인스펙 완료] · [입실 가능] 따로)
//   ④ (2026-12-19 대표 지시 "재실 정비나 전체정비에는 인스펙이 따로 안들어가도돼 기본 퇴실정비시에만") 재실 청소 = 인스펙 칸 없음 · [청소 완료]에 인스펙 기록 없음.
//      인스펙 동작(시설 [X] · 취소 · 메모)은 퇴실 방(청소 단계 창)에서: [X] 시설 항목 = 바로 시설 수리 업무 → [취소] = 업무 취소 → 다시 [X] → [✔ 청소 완료] = 완료 + 점검이 한 번에 저장
//   ⑤ 퇴실 청소: [▶ 시작] → 시작 전 확인(분실물 [발견] → [등록]) → [✔ 끝] → [인스펙 ▶] · "인스펙 n/m · 이어 하기"(새로 고쳐도 남음) → 키핑 메모 · 글 적기 → [✔ 입실 가능]
//   ⑥ 퇴실 청소 + 시설 문제: 맨 아래 단추 = [✔ 인스펙 끝](인스펙만 저장) → 줄은 "수리 중 · 부서장 확인"
//   ⑦ 영문 화면: 인스펙 창에 한글이 남지 않음(항목 글 · 구역 이름 제외) · 가로 넘침 없음 · 단추 높이 44px 이상
//   ⑧ 객실 기록: 청소 줄에 "인스펙 문제 n건" → [보기] → [문제 취소] = 취소 표시 + 시설 업무 취소
//   ⑨ 끄면 룸메이드 화면은 예전 그대로
//   시험 자료 · 항목은 지어낸 값("가짜 …"). 로컬 저장 + 서버 규칙 흉내(guard-shim) — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const cfg = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenCfg') || '{}').insp || null);
const tasks = page => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(([k, t]) => /가짜/.test(t.title)).map(([k, t]) => ({ id: t.id || k, title: t.title, status: t.status, kind: t.kind, toDept: t.toDept, roomId: t.roomId, category: t.category })));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const tap = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(260); };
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
// 인스펙 창 읽기
const dlgOf = page => page.evaluate(() => { const d = document.getElementById('dlg'), b = d.querySelector('.ipend, .wkend, .ipallb');   // 2026-12-28 결정 577: 안 누른 항목이 있으면 끝 단추 대신 목록 맨 아래 [전체 · 나머지 이상 없음]
 
  return { open: d.open, h: (d.querySelector('h3') || {}).textContent || '', cnt: (d.querySelector('.wksec.wkin h4 .ipc') || d.querySelector('.ipc') || {}).textContent || '', end: b ? b.textContent.trim() : '', dis: b ? b.disabled : null, why: (d.querySelector('.ipwhy, .wkwhy') || {}).textContent || '',
    zones: [...d.querySelectorAll('.ipz')].map(z => ({ name: z.querySelector('.ipzh b').textContent, n: z.querySelector('.ipzh span').textContent.trim(), open: z.classList.contains('open') })),
    rows: [...d.querySelectorAll('.ipr')].map(r => ({ id: r.dataset.iprow, t: r.querySelector('.ipq').textContent, btn: [...r.querySelectorAll('.ipb button')].map(x => x.textContent.trim()).join('/'), st: r.classList.contains('ok') ? 'ok' : r.classList.contains('bad') ? 'bad' : '', tail: ((r.querySelector('.ipl') || {}).textContent || '').replace(/\s+/g, ' ').trim() })) }; });
// 항목 글로 id 찾기(기준표에서)
const idOf = async (page, t) => { const c = await cfg(page); const x = c.items.find(y => y.t === t); return x ? x.id : ''; };
const PASTE = ['번호\t점검 내역\t점검(O)', '1\t가짜 현관 신발장 확인\tO', '2\t가짜 이전 손님 물건 유무 (청소 전일 때만 확인)\t', '3\t가짜 전등 켜짐 (스위치를 눌러 확인)\t', '', '4\t가짜 수건 채움\t', '5\t가짜 침대 밑 확인\t', '6\t가짜 기타 특이 사항\t', '3\t가짜 전등 켜짐 (스위치를 눌러 확인)\t'].join('\n');

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '')), stay: Object.keys(r).filter(k => r[k].stay && !/퇴실/.test(r[k].stay)) }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), mo = info.out.filter(x => x.startsWith('main-'));
  let [S1, S2, S3] = ms; const [O1, O2] = mo, O4 = mo[3], no = id => id.split('-')[1];   // 재실 방은 아래에서 단순 화면에 실제로 보이는 방으로 다시 고른다(확인 필요 방은 줄이 없다)
  rec('⓪ 시험 자료: 본관 재실 3 · 본관 퇴실 3', !!(S1 && S2 && S3 && O1 && O2 && O4), [S1, S2, S3, O1, O2, O4].join(','));
  await prep(page, [...ms.slice(0, 6).map(id => ['FO', 'request', id, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }]), ['FO', 'checkout', O1], ['FO', 'checkout', O2], ['FO', 'checkout', O4]]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);

  // ① 기준표 없음
  await go(page, 'desk'); await page.waitForTimeout(500);
  let card = await page.evaluate(() => { const c = document.getElementById('inspCard'); return c ? { warn: (c.querySelector('.lnwarn') || {}).textContent || '', save: c.querySelector('[data-inspsave]') ? c.querySelector('[data-inspsave]').disabled : null, on: c.querySelector('[data-inspon]') ? c.querySelector('[data-inspon]').disabled : null } : null; });
  rec('①-1 재고 화면 「인스펙 항목」: "인스펙 항목 없음" · [항목 저장] · [인스펙 켜기] 꺼짐', card && /인스펙 항목 없음/.test(card.warn) && card.save === true && card.on === true, JSON.stringify(card));

  // ② 붙여넣기 → 구역 · 가는 곳 → 저장 → 켜기
  await page.fill('#inspPaste', PASTE); await tap(page, '[data-inspadd]'); await page.waitForTimeout(300);
  let tb = await page.evaluate(() => [...document.querySelectorAll('#inspCard .ipt tbody tr:not(.ipzr)')].map(r => ({ t: r.querySelector('td span').textContent, sub: (r.querySelector('td small') || {}).textContent || '', to: r.querySelector('[data-inspf^="to."]').value, when: r.querySelector('[data-inspf^="when."]').value, no: r.classList.contains('ipno') })));
  let tt = await toastT(page);
  rec('②-1 붙여넣기: 머리 줄 · 번호 · 빈 줄 · 같은 글을 걸러 6항목 · 괄호 안은 작은 글', tb.length === 6 && tb[0].t === '가짜 현관 신발장 확인' && tb[2].sub === '스위치를 눌러 확인' && /항목 6개를 넣었습니다/.test(tt), `${tb.length}개 · ${tt}`);
  rec('②-2 미리 채움: "청소 전" = 퇴실 · 청소 시작 때 · 손님 물건 = 분실물 · 전등 = 시설 · 수건 = 키핑 · 특이 사항 = 글 적기 · 모르는 것 = 정하지 않음(노란 줄)', tb[1].when === 'pre' && tb[1].to === 'lost' && tb[2].to === 'fm' && tb[3].to === 'hk' && tb[5].to === 'note' && tb[0].to === '' && tb[0].no && tb[4].to === '', JSON.stringify(tb.map(x => [x.to, x.when])));
  await tap(page, '[data-inspsave]'); tt = await toastT(page);
  rec('②-3 구역 · 가는 곳이 비어 있으면 저장되지 않음(이유를 알려 줌)', (await cfg(page)) === null && /구역을 정하지 않은 항목 6개/.test(tt), tt);
  const selOf = async (attr, t) => page.evaluate(([attr, t]) => { const r = [...document.querySelectorAll('#inspCard .ipt tbody tr:not(.ipzr)')].find(x => x.querySelector('td span').textContent === t); return r ? r.querySelector(`[${attr}]`).getAttribute(attr) : ''; }, [attr, t]);
  const pick = async (attr, t, v) => { const a = await selOf(attr.split('^')[0], t); await page.selectOption(attr.includes('zf') ? `[data-inspzf="${a}"]` : `[data-inspf="${a}"]`, v); await page.waitForTimeout(220); };
  const pickF = async (f, t, v) => { const id = await page.evaluate(t => { const r = [...document.querySelectorAll('#inspCard .ipt tbody tr:not(.ipzr)')].find(x => x.querySelector('td span').textContent === t); return r.querySelector('[data-inspzf]').dataset.inspzf; }, t); if (f === 'z') await page.selectOption(`[data-inspzf="${id}"]`, v); else if (f === 'off') await page.locator(`[data-inspf="off.${id}"]`).setChecked(v); else await page.selectOption(`[data-inspf="${f}.${id}"]`, v); await page.waitForTimeout(220); };
  void pick;
  await pickF('z', '가짜 현관 신발장 확인', '현관'); await pickF('z', '가짜 수건 채움', '화장실');
  await pickF('to', '가짜 현관 신발장 확인', 'hk'); await pickF('to', '가짜 침대 밑 확인', 'hk'); await pickF('when', '가짜 침대 밑 확인', 'out');
  const heads = await page.evaluate(() => [...document.querySelectorAll('#inspCard .ipzr th')].map(x => x.textContent));
  rec('②-4 "여기부터 구역": 현관(3항목) · 화장실(3항목) 두 구역', heads.join(',') === '현관,화장실', heads.join(','));
  await page.fill('#inspGuide', '가짜 안내: 현관부터 안쪽으로'); await tap(page, '[data-inspsave]'); tt = await toastT(page);
  let c = await cfg(page);
  rec('②-5 저장: 항목 6 · 구역 2 · 판 1 · 아직 꺼짐 · 안내 한 줄', c && c.items.length === 6 && c.zones.length === 2 && c.v === 1 && c.on === false && /현관부터/.test(c.guide) && /인스펙 항목을 저장했습니다\(6개\)/.test(tt), `${tt} · v${c && c.v}`);
  await tap(page, '[data-inspon="1"]'); c = await cfg(page); tt = await toastT(page);
  rec('②-6 [인스펙 켜기]: 켜짐 · 켠 날 = 오늘 · 판 2', c && c.on === true && c.since === D && c.v === 2 && /인스펙을 켰습니다/.test(tt), `${tt} · since ${c && c.since}`);
  const st = await page.evaluate(() => (document.querySelector('#inspCard .okline') || {}).textContent || '');
  rec('②-7 카드 한 줄: "인스펙 켜짐 — 퇴실 청소 6항목 · 재실 청소 4항목"', /켜짐/.test(st) && /퇴실 청소 6항목/.test(st) && /재실 청소 4항목/.test(st), st);
  const viol0 = await page.evaluate(() => (window.__guardViol || []).length);
  rec('②-8 키핑이 한 저장 중 서버 규칙 흉내가 거절한 것 0건', viol0 === 0, `거절 ${viol0}건`);

  // ③ 프론트
  const data0 = await page.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property', 'tasks'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });
  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00' });
  const F404 = []; fo.page.on('response', r => { if (r.status() === 404) F404.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await fo.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); }, data0); await fo.page.reload(); await fo.page.waitForTimeout(900);
  const fpk = fo.page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await fpk.count()) { await fpk.click(); await fo.page.waitForTimeout(500); }
  await closeDlg(fo.page); await go(fo.page, 'desk'); await fo.page.waitForTimeout(500);
  const fc = await fo.page.evaluate(async () => { const c = document.getElementById('inspCard'), before = localStorage.getItem('opsFrame:v1:linenCfg'); let thrown = '';
    const f0 = window.fetch; window.fetch = (u, o) => (String(u).startsWith('/__guard') ? Promise.resolve() : f0(u, o));   // 일부러 내는 거절이라 점검 기록(srv.log)에는 남기지 않는다 — run-all은 그 기록을 실패로 센다(ui-linen ⑦-3과 같은 방식)
    try { await window.OPS.Store.set('linenCfg', 'insp', { on: false, items: [] }); } catch (e) { thrown = e.message || String(e); } finally { window.fetch = f0; }
    return { card: !!c, inputs: c ? c.querySelectorAll('input,select,textarea,button').length : -1, line: c ? (c.querySelector('.okline') || {}).textContent || '' : '', thrown, same: before === localStorage.getItem('opsFrame:v1:linenCfg'), viol: (window.__guardViol || []).length }; });
  rec('③-1 프론트: 카드는 상태 한 줄만(입력 칸 · 단추 0)', fc.card && fc.inputs === 0 && /켜짐/.test(fc.line), JSON.stringify(fc).slice(0, 200));
  rec('③-2 프론트가 저장을 시도하면 서버 규칙 흉내(0031)가 거절 · 기준표 그대로', (!!fc.thrown || fc.viol > 0) && fc.same, `거절 글: ${fc.thrown || '(기록 ' + fc.viol + '건)'}`);
  await fo.page.waitForTimeout(300);
  rec('③-3 일부러 낸 거절은 점검 기록(/__guard)으로 나가지 않음 — run-all 5-1이 실패로 세지 않게', F404.filter(u => u.startsWith('/__guard')).length === 0, `${F404.filter(u => u.startsWith('/__guard')).length}건`);
  // ③-4 결정 216 = 가(2026-12-12): 인스펙 항목은 고정 — 로그인한 키핑 부서장은 보기만(항목 목록 · 입력 칸 0), SYSTEM OWNER만 고치는 칸
  const asWho = async a => { await page.evaluate(a => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      if (a) { window.__sbKeep = window.__sbKeep || window.OPS.SB || null; window.OPS.SB = { from: () => q }; window.OPS.Auth = Object.assign({ kind: 'personal', owner: false, head: false, lead: false, admin: false, lock() {} }, a); }
      else { delete window.OPS.Auth; window.OPS.SB = window.__sbKeep || undefined; } }, a);
    await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; });
    await page.waitForTimeout(600); await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(500);
    // 키핑 부서장은 근무 동을 먼저 고른다(동 고르기 화면이면 본관)
    if (await page.evaluate(() => { const x = document.querySelector('#view [data-dutyb="main"], #view [data-workb="main"]'); if (x) x.click(); return !!x; })) { await page.waitForTimeout(700); await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(500); } };
  const cardOf = () => page.evaluate(() => { const c = document.getElementById('inspCard'); return c ? { inputs: c.querySelectorAll('input,select,textarea,button').length, rows: c.querySelectorAll('.ipt tbody tr:not(.ipzr)').length, txt: c.innerText.replace(/\s+/g, ' ') } : null; });
  await asWho({ dept: 'HK', role: 'dept_admin', head: true, admin: true, name: '가짜팀장', uid: 'u-hh', allowed: ['HK'] });
  const hc = await cardOf();
  rec('③-4 키핑 부서장(로그인): 인스펙 항목 보기만 — 목록은 보이고 입력 칸 · 단추 0 · "SYSTEM OWNER에게 요청"', !!hc && hc.inputs === 0 && hc.rows > 0 && /SYSTEM OWNER에게 요청/.test(hc.txt), hc ? JSON.stringify({ inputs: hc.inputs, rows: hc.rows }) : await page.evaluate(() => (document.getElementById('view') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 200)));
  await asWho({ dept: 'MG', role: 'super_admin', owner: true, admin: true, name: '관리자', uid: 'u-ow', allowed: ['FO', 'HK', 'FM', 'MG'] });
  const oc = await page.evaluate(() => { const c = document.getElementById('inspCard'); return c ? { save: !!c.querySelector('[data-inspsave]'), paste: !!c.querySelector('#inspPaste') } : null; });
  rec('③-5 SYSTEM OWNER(로그인): 고치는 칸 그대로([항목 저장] · 붙여 넣기)', !!oc && oc.save && oc.paste, JSON.stringify(oc));
  await asWho(null);

  // ④ 룸메이드 단순 화면(휴대폰) — 재실 청소
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' });
  await mb.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, data0);
  await mb.page.reload(); await mb.page.waitForTimeout(900);
  const pk = mb.page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await mb.page.waitForTimeout(500); }
  await closeDlg(mb.page);
  const all = mb.page.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await mb.page.waitForTimeout(500); }
  const P = mb.page;
  [S1, S2, S3] = await P.evaluate(ids => ids.filter(id => document.querySelector(`[data-fsrow="${id}"] .fsgo[data-svc="start"]`)), ms.slice(0, 6));
  rec('⓪-2 단순 화면에 보이는 본관 재실 방 3개를 고름', !!(S1 && S2 && S3), [S1, S2, S3].join(','));
  const rowOf = id => P.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); if (!r) return null; const g = r.querySelector('.fsgo'); return { simple: document.body.classList.contains('fsimple'), btn: g ? g.textContent.trim() : '', act: g ? (g.dataset.svc || (g.dataset.insp ? 'insp' : g.dataset.work ? 'work' : '')) : '', st: (r.querySelector('.fsst') || {}).textContent || '', ip: (r.querySelector('.fsip') || {}).textContent || '' }; }, id);
  const iid = {}; for (const t of ['가짜 현관 신발장 확인', '가짜 이전 손님 물건 유무', '가짜 전등 켜짐', '가짜 수건 채움', '가짜 침대 밑 확인', '가짜 기타 특이 사항']) iid[t] = await idOf(P, t);
  const A = (k, t) => `[data-inspa="${k}.${iid[t]}"]`;
  let r1 = await rowOf(S1);
  rec('④-1 단순 화면 재실 줄: 큰 단추 [▶ 시작] 1개(2026-12-12 재실 방에도 시작)', r1 && r1.simple && r1.act === 'start' && /시작/.test(r1.btn), JSON.stringify(r1));
  await tap(P, `[data-fsrow="${S1}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(500);
  let d0 = await svcDoc(P, S1), g = await dlgOf(P);
  const ipS = await P.evaluate(() => document.querySelectorAll('#dlg .wksec.wkin, #dlg [data-inspa], #dlg .wksteps').length);
  rec('④-2 재실 [▶ 시작] → 「청소 기록」 창: 인스펙 칸 · 단계 표시 없음(퇴실 정비만, 2026-12-19) · 아직 완료 저장 안 됨', g.open && /청소 기록/.test(g.h) && ipS === 0 && d0 && d0.start && !d0.done, `인스펙 칸 ${ipS}`);
  await tap(P, '[data-workend]'); await P.waitForTimeout(700);
  d0 = await svcDoc(P, S1);
  rec('④-3 재실 [✔ 청소 완료] → 완료 도장만 · 인스펙 기록 없음(린넨 기준표 없음 = 누를 것 없음)', d0 && d0.done && !d0.insp, JSON.stringify(d0 && { done: !!d0.done, insp: !!d0.insp }));
  // 인스펙 동작은 퇴실 방 O4의 「청소 기록」 창(청소 단계 — 답을 미리 눌러 둘 수 있음)
  await tap(P, `[data-fsrow="${O4}"] .fsgo`); await P.waitForTimeout(600);
  g = await dlgOf(P);
  const hts = await P.evaluate(() => [...document.querySelectorAll('#dlg .ipb button, #dlg .wkend')].map(x => Math.round(x.getBoundingClientRect().height)));
  rec('④-4 휴대폰: 단추 높이 44px 이상 · 가로 넘침 없음', g.open && Math.min(...hts) >= 44 && !(await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `가장 낮은 단추 ${Math.min(...hts)}px`);
  const openZ = t => P.evaluate(sel => { if (document.querySelector(sel)) return; const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => h.getAttribute('aria-expanded') !== 'true'); if (z) z.click(); }, A('ok', t));
  await openZ('가짜 현관 신발장 확인'); await P.waitForTimeout(200);
  await tap(P, A('ok', '가짜 현관 신발장 확인'));
  await tap(P, A('bad', '가짜 전등 켜짐')); await P.waitForTimeout(500);
  let tk = (await tasks(P)).filter(x => x.roomId === O4);
  const fmRow = () => P.evaluate(id => { const d = document.getElementById('dlg'); return ((d.querySelector(`[data-iprow="${id}"] .ipl`) || {}).textContent || '').replace(/\s+/g, ' ').trim(); }, iid['가짜 전등 켜짐']);
  rec('④-5 시설 항목 [X] → 그 자리에서 시설 수리 업무 1건(호수 + 항목 글 · 분류 전기/조명 · 접수)', tk.length === 1 && tk[0].title === no(O4) + ' 가짜 전등 켜짐' && tk[0].kind === 'repair' && tk[0].toDept === 'FM' && tk[0].category === '전기/조명' && tk[0].status === '접수', JSON.stringify(tk[0] || {}));
  await P.evaluate(() => { const z = [...document.querySelectorAll('#dlg .ipzh')].find(x => /현관/.test(x.textContent)); if (z && z.getAttribute('aria-expanded') !== 'true') z.click(); }); await P.waitForTimeout(250);
  let tl = await fmRow();
  rec('④-6 그 줄에 "✓ 시설에 알렸습니다 [취소]"', /시설에 알렸습니다/.test(tl) && /취소/.test(tl), tl);
  await tap(P, `[data-inspundo="${iid['가짜 전등 켜짐']}"]`); await P.waitForTimeout(500);
  tk = (await tasks(P)).filter(x => x.roomId === O4); tt = await toastT(P);
  rec('④-7 [취소](144: 시간 제한 없음) → 시설 업무 「취소」 · 그 항목은 안 누른 상태로 · 한 줄 안내', tk.length === 1 && tk[0].status === '취소' && /시설 업무도 취소됐습니다/.test(tt) && !(await P.evaluate(sel => { const b = document.querySelector(sel); return b && b.getAttribute('aria-pressed') === 'true'; }, A('bad', '가짜 전등 켜짐'))), `${tk[0] && tk[0].status} · ${tt}`);
  await openZ('가짜 전등 켜짐'); await P.waitForTimeout(200);
  await tap(P, A('bad', '가짜 전등 켜짐')); await P.waitForTimeout(500);
  tk = (await tasks(P)).filter(x => x.roomId === O4);
  rec('④-8 다시 [X] → 새 시설 업무(취소한 업무와 따로) — 열린 업무 1건', tk.length === 2 && tk.filter(x => x.status === '접수').length === 1, tk.map(x => x.status).join(','));
  await openZ('가짜 수건 채움'); await P.waitForTimeout(200);
  await tap(P, A('bad', '가짜 수건 채움')); await P.fill(`[data-inspnote="${iid['가짜 수건 채움']}"]`, '가짜 메모 수건 1장 부족'); await P.waitForTimeout(150);
  g = await dlgOf(P);
  rec('④-9 키핑 항목 [X] → 업무는 만들지 않고 메모 칸(선택)', (await tasks(P)).filter(x => x.roomId === O4).length === 2 && g.rows.some(x => x.st === 'bad'), g.zones.map(z => z.name + z.n).join(','));
  await closeDlg(P); await P.waitForTimeout(300);
  // ⑧(객실 기록 · 인스펙 결과 · 문제 취소)이 볼 옛 재실 인스펙 기록: 2026-12-19 전에 남은 기록(kind stay · 시설 문제 1 + 키핑 문제 1)을 그대로 만들어 둔다 — 옛 기록도 계속 보이고 취소돼야 한다
  await P.evaluate(async ([D, S1, ids]) => { const H = window.OPS.HkInsp, St = window.OPS.Store, who = { role: 'HK', name: '오본관', uid: 'u-t1' };
    window.__guardRole = 'HK'; const c = await St.get('linenCfg', H.DOC);
    const t = await window.OPS.Core.createTask({ kind: 'repair', title: S1.split('-')[1] + ' 가짜 전등 켜짐', room: S1.split('-')[1], building: 'main', roomId: S1, toDept: 'FM', category: '전기/조명', priority: '일반' }, who);
    const items = H.itemsFor(c, 'stay'), ans = {}; items.forEach(x => { ans[x.id] = { a: 'ok' }; });
    ans[ids.fm] = { a: 'bad', ref: t.id }; ans[ids.hk] = { a: 'bad', note: '가짜 메모 수건 1장 부족' };
    const i = H.build(c, 'stay', items, ans, Date.now() - 60000), cur = await St.get('roomSvc', D + '__' + S1);
    await window.OPS.Svc.insp(D, S1, cur, who, i); window.__guardRole = ''; }, [D, S1, { fm: iid['가짜 전등 켜짐'], hk: iid['가짜 수건 채움'] }]);
  const i1 = ((await svcDoc(P, S1)) || {}).insp;   // ⑧-3이 "점검한 사람 · 시각은 그대로"를 볼 기준
  await P.reload(); await P.waitForTimeout(900); await closeDlg(P);
  { const a2 = P.locator('[data-fsall="1"]'); if (await a2.count()) { await a2.first().click(); await P.waitForTimeout(500); } }

  // ⑤ 퇴실 청소(결정 204: 단계마다 따로) — [▶ 시작] → 「청소 기록」 → [✔ 청소 완료](청소 끝만) → 같은 창 [✔ 인스펙 완료](인스펙만) → 줄 [✔ 입실 가능]
  r1 = await rowOf(O1);
  await tap(P, `[data-fsrow="${O1}"] .fsgo`); await P.waitForTimeout(600);
  g = await dlgOf(P); d0 = await svcDoc(P, O1);
  rec('⑤-1 [▶ 시작] → 시작 저장 + 「청소 기록」 창(6항목 — 청소 시작 때 항목 포함) · 맨 아래 [✔ 청소 완료](린넨 기준표 없음 → 바로 켜짐)', d0 && d0.start && g.open && /청소 기록/.test(g.h) && T(g.cnt) === '0 / 6' && /청소 완료/.test(g.end) && !/입실 가능/.test(g.end) && g.dis === false, `${r1 && r1.btn} → ${T(g.h)} · ${T(g.cnt)} · ${g.end}`);
  await P.evaluate(() => { const z = [...document.querySelectorAll('#dlg .ipzh')].find(x => /현관/.test(x.textContent)); if (z && z.getAttribute('aria-expanded') !== 'true') z.click(); }); await P.waitForTimeout(250);
  await tap(P, A('bad', '가짜 이전 손님 물건 유무'));
  g = await dlgOf(P);
  rec('⑤-2 [발견] → 물건 칸(선택) + [등록]', g.rows.some(x => /등록/.test(x.tail)), `${T(g.why)}`);
  await P.fill(`[data-inspnote="${iid['가짜 이전 손님 물건 유무']}"]`, '가짜 우산'); await tap(P, `[data-insplost="${iid['가짜 이전 손님 물건 유무']}"]`); await P.waitForTimeout(500);
  const lost = await P.evaluate(id => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).filter(([k, x]) => x.roomId === id).map(([k, x]) => Object.assign({ id: k }, x)), O1);
  g = await dlgOf(P);
  rec('⑤-3 [등록] → 분실물 1건(객실 · 물건 · 보관 위치 기본값 · 상태 보관) · "✓ 분실물 기록 · …에 두세요"', lost.length === 1 && lost[0].item === '가짜 우산' && lost[0].status === '보관' && !!lost[0].place && g.rows.some(x => /분실물 기록/.test(x.tail)), JSON.stringify(lost[0] || {}));
  await closeDlg(P); await P.waitForTimeout(300);
  r1 = await rowOf(O1);
  rec('⑤-4 창을 닫으면 줄의 큰 단추 = [기록 이어 하기 ▶](청소 끝은 아직 저장 안 됨)', r1 && r1.act === 'work' && /이어 하기/.test(r1.btn) && !((await svcDoc(P, O1)) || {}).cleaned, JSON.stringify(r1));
  await P.reload(); await P.waitForTimeout(900); await closeDlg(P);
  const all2 = P.locator('[data-fsall="1"]'); if (await all2.count()) { await all2.first().click(); await P.waitForTimeout(500); }
  r1 = await rowOf(O1);
  rec('⑤-5 화면을 새로 고쳐도 누른 답이 남음([기록 이어 하기 ▶])', r1 && r1.act === 'work' && /이어 하기/.test(r1.btn), JSON.stringify(r1));
  await tap(P, `[data-work="${O1}"]`); await P.waitForTimeout(300);
  await tap(P, '[data-workend]'); await P.waitForTimeout(900);
  d0 = await svcDoc(P, O1); g = await dlgOf(P);
  rec('⑤-6 [✔ 청소 완료] → 청소 끝만 저장(인스펙 · 입실 가능 없음) · 같은 창이 인스펙 단계로 "1 / 6" · 문제 1개라 [나머지 이상 없음](결정 577)', d0 && d0.cleaned && !d0.done && !d0.insp && g.open && T(g.cnt) === '1 / 6' && g.end === '나머지 이상 없음' && g.dis === false, `${T(g.cnt)} · ${g.end}`);
  for (const t of ['가짜 현관 신발장 확인', '가짜 전등 켜짐', '가짜 수건 채움', '가짜 침대 밑 확인']) { await P.evaluate(sel => { if (!document.querySelector(sel)) { const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => h.getAttribute('aria-expanded') !== 'true' && !/✔/.test(h.textContent)); if (z) z.click(); } }, A('ok', t)); await P.waitForTimeout(200); await tap(P, A('ok', t)); }
  await P.evaluate(sel => { if (!document.querySelector(sel)) { const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent)); if (z) z.click(); } }, A('bad', '가짜 기타 특이 사항')); await P.waitForTimeout(200);
  await tap(P, A('bad', '가짜 기타 특이 사항'));
  g = await dlgOf(P);
  rec('⑤-7 글 적기 항목 [적기] → 글이 비면 맨 아래 단추 꺼짐("특이 사항 글을 적어 주세요")', g.dis === true && /특이 사항 글을 적어 주세요/.test(g.why), T(g.why));
  await P.fill(`[data-inspnote="${iid['가짜 기타 특이 사항']}"]`, '가짜 특이 사항 010-0000-0000'); await P.waitForTimeout(200);
  g = await dlgOf(P);
  rec('⑤-8 글을 적으면 켜짐', g.dis === false, T(g.why));
  await tap(P, '[data-workend]'); await P.waitForTimeout(1000);
  d0 = await svcDoc(P, O1); tt = await toastT(P); r1 = await rowOf(O1);
  const i2 = d0 && d0.inspM;
  rec('⑤-9 [✔ 체크 끝 · 인스펙 대기](결정 217) → 룸메이드 체크(inspM)만 저장(kind out · 6항목 · 문제 2 = 분실물(등록한 기록 묶임) + 글) · 최종 인스펙 · 입실 가능은 아직', d0 && d0.cleaned && !d0.done && !d0.insp && i2 && i2.kind === 'out' && i2.n === 6 && i2.bad.length === 2 && i2.bad.find(x => x.to === 'lost').ref === lost[0].id && !!i2.bad.find(x => x.to === 'note').note, JSON.stringify(i2 && { n: i2.n, bad: i2.bad.length }));
  rec('⑤-10 글에 적은 전화번호 꼴 숫자는 가려서 저장', i2 && !/0000-0000/.test(JSON.stringify(i2)), i2 && i2.bad.find(x => x.to === 'note').note);
  const r1t = await P.evaluate(id => ((document.querySelector(`[data-fsrow="${id}"]`) || {}).innerText || '').replace(/\s+/g, ' '), O1);
  rec('⑤-11 누른 뒤 한 줄: "✓ … 체크 저장 · 문제 2건 … → 인스펙 대기" · 줄 = "인스펙 대기 — 부서장 · 하우스맨 확인"(단추 없음)', /체크 저장/.test(tt) && /인스펙 대기/.test(tt) && r1 && !r1.btn && /인스펙 대기 — 부서장 · 하우스맨 확인/.test(r1t), `${tt} · ${r1t.slice(0, 80)}`);
  // 부서장 · 하우스맨(전체 화면 = 단순 화면 시험 표시를 끈 같은 기기): 「인스펙 대기」 → [체크 보기 · 인스펙 ▶] → [✔ 인스펙 완료]
  const asBoss = async on => { await P.evaluate(on => { if (on) localStorage.removeItem('opsFrameUi:fieldSimpleTest'); else localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, on); await P.reload(); await P.waitForTimeout(900);
    const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } await closeDlg(P);
    if (on) { await P.evaluate(() => { const x = document.querySelector('[data-workb="main"], [data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await P.waitForTimeout(600); await closeDlg(P); await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(700); }
    else { const a = P.locator('[data-fsall="1"]'); if (await a.count()) { await a.first().click(); await P.waitForTimeout(500); } } };
  await asBoss(true);
  const wcard = await P.evaluate(() => ((document.getElementById('inspWait') || {}).innerText || '').replace(/\s+/g, ' '));
  await P.locator(`[data-inspfin="${O1}"]`).click(); await P.waitForTimeout(400);
  const fdl = await P.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, t: d.innerText.replace(/\s+/g, ' '), ok: d.querySelectorAll('.ipok li').length, bad: d.querySelectorAll('.iprs li').length }; });
  rec('⑤-11b 부서장 · 하우스맨: 「인스펙 대기 1실」 → 체크 보기 창(문제 2건 줄 + ✓ 4개) · [✔ 인스펙 완료]', /인스펙 대기 1 ?실/.test(wcard) && fdl.open && fdl.bad === 2 && fdl.ok === 4 && /인스펙 완료/.test(fdl.t), `${wcard.slice(0, 60)} · 문제 ${fdl.bad} · ✓ ${fdl.ok}`);
  await P.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(900);
  d0 = await svcDoc(P, O1);
  // 2026-12-15 결정 223 = 가: [인스펙 완료]가 입실 가능까지(시설 업무 없음 — 문제 2 = 분실물 + 글)
  rec('⑤-11c [✔ 인스펙 완료 · 입실 가능] 1번 → 최종 인스펙(insp) = 룸메이드 체크 그대로(6항목 · 문제 2) + 입실 가능', /인스펙 완료 · 입실 가능/.test(fdl.t) && d0 && d0.insp && d0.insp.n === 6 && d0.insp.bad.length === 2 && d0.done && d0.log.some(l => /인스펙 완료\(룸메이드 체크 확인\)/.test(l.act)), d0 && d0.log.slice(0, 2).map(l => l.act).join(' / '));
  await asBoss(false);
  r1 = await rowOf(O1);
  rec('⑤-11d 룸메이드 줄에 [✔ 입실 가능]이 남지 않음(이미 완료) · 인스펙 창도 다시 뜨지 않음', !(r1 && r1.act === 'done') && !(await dlgOf(P)).open, r1 && r1.btn);
  rec('⑤-12 이 기기의 임시 답은 지움', (await P.evaluate(([D, id]) => localStorage.getItem('opsFrameUi:insp:' + D + ':' + id), [D, O1])) === null, '');

  // ⑥ 퇴실 + 시설 문제 → 인스펙 완료 뒤 줄은 "수리 중 · 부서장 확인"(입실 가능은 부서장)
  await tap(P, `[data-fsrow="${O2}"] .fsgo`); await P.waitForTimeout(600);
  await tap(P, '[data-workend]'); await P.waitForTimeout(900);
  const okAll = async (list) => { for (const [t, k] of list) { await P.evaluate(sel => { if (!document.querySelector(sel)) { const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent)); if (z) z.click(); } }, A(k, t)); await P.waitForTimeout(200); await tap(P, A(k, t)); } };
  await okAll([['가짜 현관 신발장 확인', 'ok'], ['가짜 이전 손님 물건 유무', 'ok'], ['가짜 전등 켜짐', 'bad']]); await P.waitForTimeout(500);
  await okAll([['가짜 수건 채움', 'ok'], ['가짜 침대 밑 확인', 'ok'], ['가짜 기타 특이 사항', 'ok']]);
  g = await dlgOf(P);
  const hint = await P.evaluate(() => [...document.querySelectorAll('#dlg p.hint')].map(x => x.textContent).join(' | '));
  rec('⑥-1 시설 문제가 열리면 "입실 가능은 부서장이 확인합니다" · 맨 아래 [✔ 체크 끝 · 인스펙 대기] 켜짐', g.dis === false && /체크 끝 · 인스펙 대기/.test(g.end) && /입실 가능은 부서장이 확인합니다/.test(hint), `${g.end} · ${T(hint).slice(0, 80)}`);
  await tap(P, '[data-workend]'); await P.waitForTimeout(1000);
  d0 = await svcDoc(P, O2); r1 = await rowOf(O2); tt = await toastT(P);
  rec('⑥-2 [✔ 체크 끝 · 인스펙 대기] → 룸메이드 체크만 저장(완료 도장 · 최종 인스펙 없음) · 한 줄 안내 "인스펙 대기"', d0 && d0.cleaned && d0.inspM && !d0.insp && !d0.done && /청소 중 인스펙 체크/.test(d0.log[0].act) && /인스펙 대기/.test(tt), `${d0 && d0.log[0].act} · ${tt}`);
  const rowTxt = await P.evaluate(id => (document.querySelector(`[data-fsrow="${id}"]`) || {}).textContent || '', O2);
  rec('⑥-3 그 줄에 [인스펙 ▶] · [청소 기록 ▶]이 다시 뜨지 않음 · "인스펙 대기"(최종 인스펙 · 입실 가능은 부서장)', !/인스펙 ▶/.test(rowTxt) && !/청소 기록/.test(rowTxt) && /인스펙 대기/.test(rowTxt), T(rowTxt).slice(0, 120));
  // 2026-12-15 결정 223: 시설 업무가 남은 방은 부서장 [✔ 인스펙 완료]가 입실 가능까지 하지 않는다(단추 이름도 "인스펙 완료"만)
  await asBoss(true);
  await P.locator(`[data-inspfin="${O2}"]`).click(); await P.waitForTimeout(400);
  const fd2 = await P.evaluate(() => ((document.querySelector('#dlg [data-inspfinok]') || {}).textContent || '').trim());
  await P.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(900);
  const d6 = await svcDoc(P, O2);
  rec('⑥-4 시설 업무가 남은 방: 부서장 단추 = [✔ 인스펙 완료](입실 가능 없음) → 인스펙만 저장 · 입실 가능 안 됨', fd2 === '✔ 인스펙 완료' && d6 && d6.insp && !d6.done, `${fd2} · done=${!!(d6 && d6.done)}`);
  await asBoss(false);

  // ⑦ 영문
  await tap(P, '[data-fslang]'); await P.waitForTimeout(900);
  await tap(P, `[data-work="${O4}"]`); await P.waitForTimeout(500);   // 2026-12-19: 재실은 인스펙이 없어 퇴실 방(④에서 누른 답이 남은 창)으로 본다
  const en = await P.evaluate(() => { const d = document.getElementById('dlg'); const k = d.cloneNode(true); k.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { open: d.open, h: d.querySelector('h3').textContent, ko: (k.textContent.match(/[가-힣][가-힣 ·]*/g) || []).join(' | '), ph: [...d.querySelectorAll('input[placeholder]')].map(x => x.placeholder).join('|'), over: document.documentElement.scrollWidth > innerWidth + 1, btn: [...d.querySelectorAll('.ipb button')].map(x => x.textContent.trim()).slice(0, 2).join('/'), end: d.querySelector('.ipend, .wkend').textContent.trim(), why: d.querySelector('.ipwhy, .wkwhy').textContent }; });
  rec('⑦-1 청소 기록 창(영문): 한글이 남지 않음(항목 글 · 구역 이름 제외) · 가로 넘침 없음', en.open && en.ko === '' && !en.over && /Cleaning record/.test(en.h), `남은 한글: ${en.ko || '없음'} · ${T(en.h)} · ${en.end} · ${T(en.why)} · 칸: ${en.ph}`);
  await closeDlg(P); await P.waitForTimeout(300);
  const enRow = await P.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"] .fsgo`); return r ? r.textContent : ''; }, O4);
  rec('⑦-2 창을 닫으면 청소 끝은 저장되지 않고 줄의 단추가 "Continue record ▶"', !((await svcDoc(P, O4)) || {}).cleaned && /Continue record/.test(enRow), enRow);
  await tap(P, '[data-fslang]'); await P.waitForTimeout(900);

  // ⑧ 끝난 방 칩 "문제 n건 ›" → 「인스펙 결과」 → [문제 취소] → [객실 이력으로] (점검한 본인 — 로그인 없는 시험판은 키핑 부서)
  await P.evaluate(() => { const f = document.querySelector('details.fsfold'); if (f) f.open = true; }); await P.waitForTimeout(200);
  const chipOf = () => P.evaluate(id => { const c = document.querySelector(`.fsm[data-inspview^="${id}|"]`); return c ? { t: c.textContent.replace(/\s+/g, ' ').trim(), h: c.getBoundingClientRect().height } : null; }, S1);
  let chip = await chipOf();
  const plain = await P.evaluate(id => { const c = [...document.querySelectorAll('.fsm')].find(x => !x.dataset.inspview && x.querySelector('b') && x.querySelector('b').textContent === id.split('-')[1] && /본관|Main/.test(x.textContent)); return c ? c.tagName : ''; }, O1);
  rec('⑧-0 끝난 방 칩에 "문제 2건 ›"(누르는 높이 44px 이상)', !!(chip && /문제 2건/.test(chip.t) && chip.h >= 44), JSON.stringify(chip) + ' · 다른 끝난 방 칩: ' + plain);
  await tap(P, `.fsm[data-inspview^="${S1}|"]`); await P.waitForTimeout(400);
  const rv = await P.evaluate(() => { const d = document.getElementById('dlg'); return { h: d.querySelector('h3').textContent, li: [...d.querySelectorAll('.iprs li')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), undo: d.querySelectorAll('[data-inspcancel]').length }; });
  rec('⑧-2 [보기] → 「인스펙 결과」: 문제 항목 글 · 가는 곳 · 메모 · [문제 취소] 2개', /인스펙 결과/.test(rv.h) && rv.li.length === 2 && /시설 가짜 전등 켜짐/.test(rv.li.join('|')) && /키핑 가짜 수건 채움 — 가짜 메모/.test(rv.li.join('|')) && rv.undo === 2, rv.li.join(' | '));
  await tap(P, `[data-inspcancel="${iid['가짜 전등 켜짐']}"]`); await P.waitForTimeout(700);
  d0 = await svcDoc(P, S1); tk = await tasks(P); tt = await toastT(P);
  const bx = d0.insp.bad.find(x => x.to === 'fm');
  rec('⑧-3 [문제 취소] → 지우지 않고 취소 표시(누가 · 언제) · 묶인 시설 업무도 「취소」 · 점검한 사람 · 시각은 그대로', bx && bx.x && bx.x.at > 0 && tk.find(x => x.id === bx.ref).status === '취소' && d0.insp.at === i1.at && /인스펙 문제 취소/.test(d0.log[0].act) && /시설 업무도 취소됐습니다/.test(tt), `${JSON.stringify(bx)} · ${tt}`);
  const rv2 = await P.evaluate(() => { const d = document.getElementById('dlg'); return { can: d.querySelectorAll('.iprs li.ipcan').length, undo: d.querySelectorAll('[data-inspcancel]').length, sum: (d.querySelector('p.sub') || {}).textContent || '' }; });
  rec('⑧-4 결과 창이 바로 바뀜: 취소한 줄은 줄 긋기 · 남은 [문제 취소] 1개 · "문제 1건(키핑 1)"', rv2.can === 1 && rv2.undo === 1 && /문제 1건\(키핑 1\)/.test(rv2.sum), T(rv2.sum));
  chip = await chipOf();
  rec('⑧-5 칩도 바로 "문제 1건 ›"', chip && /문제 1건/.test(chip.t), JSON.stringify(chip));
  await tap(P, '#dlg [data-rh]'); await P.waitForTimeout(800);
  const hist = await P.evaluate(() => { const li = [...document.querySelectorAll('#rhBox .rhist li')].find(x => /인스펙/.test(x.textContent)); return li ? li.textContent.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑧-1 [객실 이력으로] → 청소 줄: "… 인스펙 문제 1건(키핑 1) 보기"', /청소/.test(hist) && /인스펙 문제 1건\(키핑 1\)/.test(hist) && /보기/.test(hist), hist.slice(0, 160));
  await closeDlg(P);

  // ⑧-A 남의 방(대표 결정 146 — 룸메이드는 담당이 정해진 남의 방은 보기만): 목록에 없고(2026-12-21), 화면 밖에서 눌러도 창이 안 열린다. 부서장이 배정하면 나온다
  const O3 = info.out.filter(x => x.startsWith('main-') && ![O1, O2].includes(x))[0] || '';
  const ow = await open(b, { role: 'hk', mobile: true, time: D + 'T15:00:00+09:00' });
  const dataP = await P.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property', 'tasks'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });
  await ow.page.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); }, dataP); await ow.page.reload(); await ow.page.waitForTimeout(900); await closeDlg(ow.page);
  await prep(ow.page, [['FO', 'checkout', O3], ['HK', 'setAsg', O3, '최두리', 'u-d'], ['HK', 'start', O3], ['HK', 'cleaned', O3]]);
  await ow.page.evaluate(() => {   // 개인 계정 룸메이드(가짜 계정 · 가짜 이름) — ui-own-room과 같은 흉내
    const roster = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK'], ['u-d', '최두리', 'HK'], ['u-f', '이프론', 'FO']].map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() {} }, { uid: 'u-c', name: '박하나', title: '룸메이드' });
    const n = document.getElementById('myName'); if (n) n.value = '박하나';
  });
  const repaint = async () => { await ow.page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await ow.page.waitForTimeout(600); await closeDlg(ow.page); };
  await repaint();
  await tap(ow.page, '#fsView .fsduty [data-duty="start"][data-dutyb="main"]'); await ow.page.waitForTimeout(800); await closeDlg(ow.page);   // 개인 계정은 근무 동(본관)을 골라야 방이 보인다
  await repaint();   // 첫 그리기가 계정 목록을 불러오고, 그다음 그리기부터 남의 방 판정이 된다
  const rowO = () => ow.page.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); return r ? { cls: r.className, t: r.innerText.replace(/\s+/g, ' ').trim(), acts: [...r.querySelectorAll('[data-svc]')].map(x => x.dataset.svc), insp: r.querySelectorAll('[data-insp], [data-work]').length } : null; }, O3);   // 2026-12-12: 룸메이드 화면의 [인스펙 ▶] = 청소 기록 창(data-work)
  let ro = await rowO();
  rec('⑧-A1 남의 방(청소 끝 · 인스펙 대기)은 룸메이드 목록에 없음(2026-12-21 배정받은 방만)', !!O3 && !ro, ro ? `${ro.acts} | ${ro.t.slice(0, 80)}` : `줄 없음(${O3})`);
  await ow.page.evaluate(id => { const x = document.createElement('button'); x.type = 'button'; x.dataset.insp = id; x.id = 'qaInspX'; x.textContent = 'x'; document.getElementById('fsView').appendChild(x); x.click(); }, O3); await ow.page.waitForTimeout(400);
  const blkO = { open: (await dlgOf(ow.page).catch(() => ({ open: false }))).open, toast: await toastT(ow.page) };
  rec('⑧-A2 화면 밖에서 남의 방 인스펙을 눌러도 창이 안 열림 + 안내("…님 담당 방입니다 … 커맨드 센터로 요청")', !blkO.open && /최두리님 담당 방입니다/.test(blkO.toast) && /커맨드 센터/.test(blkO.toast), JSON.stringify(blkO));
  await ow.page.evaluate(() => { const x = document.getElementById('qaInspX'); if (x) x.remove(); });
  await prep(ow.page, [['HK', 'setAsg', O3, '박하나', 'u-c']]); await repaint();   // 부서장이 배정을 바꿈(2026-12-21: [이 방 내가 할게요] 없음)
  ro = await rowO(); const dO = await svcDoc(ow.page, O3);
  rec('⑧-A3 부서장이 나에게 배정 → 내 목록에 들어오고 [인스펙 ▶]이 나옴', dO && dO.asg && dO.asg.to === 'u-c' && ro && ro.insp === 1 && !ro.acts.includes('takeover'), ro ? `asg=${dO && dO.asg && dO.asg.to} · 인스펙 단추 ${ro.insp} · ${ro.acts}` : '줄 없음');
  await tap(ow.page, `[data-fsrow="${O3}"] [data-insp], [data-fsrow="${O3}"] [data-work]`); await ow.page.waitForTimeout(500);
  const opO = await dlgOf(ow.page).catch(() => ({ open: false }));
  rec('⑧-A4 내 방이 된 뒤 [인스펙 ▶] → 청소 기록 창의 인스펙 단계가 열림', opO.open && /청소 기록|인스펙/.test(opO.h) && /인스펙 (완료|대기)|이상 없음/.test(opO.end) && opO.rows.length > 0, `${opO.h} · 항목 ${opO.rows ? opO.rows.length : 0}`);
  await closeDlg(ow.page);
  const violO = await ow.page.evaluate(() => (window.__guardViol || []).length);
  rec('⑧-A5 남의 방 시험 중 서버 규칙 흉내가 거절한 것 0건 · 화면 오류 없음', violO === 0 && errs(ow.log).length === 0, `거절 ${violO}건 · 오류 ${errs(ow.log).slice(0, 2).join(' / ') || '0건'}`);

  // ⑨ 끄기 → 예전 그대로
  page.on('dialog', () => {});
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(500);
  await tap(page, '[data-inspon="0"]'); await page.waitForTimeout(300); c = await cfg(page);
  rec('⑨-1 [인스펙 끄기](확인 1번) → 꺼짐', c && c.on === false && c.since === '', JSON.stringify({ on: c && c.on, v: c && c.v }));
  const data1 = await page.evaluate(() => localStorage.getItem('opsFrame:v1:linenCfg'));
  await P.evaluate(v => localStorage.setItem('opsFrame:v1:linenCfg', v), data1); await P.reload(); await P.waitForTimeout(900); await closeDlg(P);
  const all3 = P.locator('[data-fsall="1"]'); if (await all3.count()) { await all3.first().click(); await P.waitForTimeout(500); }
  await tap(P, `[data-fsrow="${S3}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(700);   // 2026-12-21 결정 415: 재실도 [▶ 시작] 먼저
  await tap(P, `[data-fsrow="${S3}"] .fsgo[data-svc="done"]`); await P.waitForTimeout(700);
  d0 = await svcDoc(P, S3);
  rec('⑨-2 꺼져 있으면 [▶ 시작] → [청소 완료]로 바로 완료(인스펙 창 없음 · insp 없음)', d0 && d0.done && !d0.insp && !(await dlgOf(P).catch(() => ({ open: false }))).open, d0 && d0.log[0].act);

  const viol = await P.evaluate(() => (window.__guardViol || []).length);
  rec('룸메이드 화면의 저장 중 서버 규칙 흉내가 거절한 것 0건', viol === 0, `거절 ${viol}건`);
  const E = errs(log).concat(errs(fo.log).filter(x => !/린넨 기준표 저장을 FO 부서/.test(x) && !(/status of 404/.test(x) && F404.length && F404.every(u => u.startsWith('/__guard'))))   /* 시험판 서버 규칙 흉내가 거절을 알리는 신호(/__guard)는 오류가 아니다 */, errs(mb.log));
  rec('화면 오류 없음(키핑 · 프론트 · 단순 화면)', E.length === 0, (E.slice(0, 3).join(' / ') || '0건') + (F404.some(u => !u.startsWith('/__guard')) ? ' · 404: ' + F404.filter(u => !u.startsWith('/__guard')).join(', ').slice(0, 120) : ''));
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n인스펙 시험: ${R.length}항목 중 통과 ${R.length - fail} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
