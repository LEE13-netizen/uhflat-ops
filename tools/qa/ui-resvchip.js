// 머리줄 예약표 칩 (2026-12-27 대표 지시 543 "예약표 연동표 최근 시간을 최상댄에 공유 해줘야할듯 버전 옆에다 … 드래그하면 반영가능하거나 우측에 업로드 모양") — js/app.js resvNow · paintResv
//   ① 모든 부서 · 모든 메뉴에서 버전 옆 "예약표 5분 전", 누르지 않아도 분 숫자가 바뀜 ② 화면만 멈춘 때(요청이 끝나지 않음 · 망 끊김 · 숨은 탭)는 "확인 중" — 절대 "멈춤"이 아님(ui-synchang과 같은 상황)
//   ③ 정말 멈춘 때 · 큰 변화 대기 ④ 누르면 정확한 시각 · 24시간 자동 · 구글 시트에서 받는 법 · 올리기(프론트 · 관리만) ⑤ 끌고 오면 칩이 커짐 · 칩 위/다른 곳 어디에 놓아도 같은 올리기
//   ⑥ 올린 뒤 "방금(파일)" → 다음 자동 읽기가 오면 자동 시각 ⑦ 이미 더 새 예약표가 반영된 뒤의 옛 파일은 한 번 묻는다 ⑧ 같은 시각이 화면에 두 번 나오지 않음(결정 520)
//   ⑨ 진짜 로그인 머리줄: 320 · 360 · 390px 한국어 · 영어에서 한 줄 · 겹침 없음 · 잘림 없음 · 44px ⑩ 룸메이드 · 시설 단순 화면
// 시험 파일 · 이름은 모두 지어낸 값. 못 보는 것: 실제 휴대폰 · 실제 구글 시트에서 받은 파일
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX = null; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) {}
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', GATE = 'http://127.0.0.1:8765/gate.html', NOW = Date.parse(`${D}T14:10:00+09:00`), MIN = 60000;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 330)}`); };
const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' };
const errs = [];

// 가짜 예약표: 지금 객실 상태와 거의 같게(크게 바뀜 창이 뜨지 않게) 만든다 — rooms = { 호수: '연박' | '퇴실' | '입실' }
function book(rooms) {
  const serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5), D0 = '2026-11-20', N = 30, C0 = 10, ws = {}, merges = [];
  const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  Object.entries(rooms).forEach(([no, k], i) => { const r = 5 + i; set(r, 3, { t: 's', v: no });
    const put = (d, n, id) => { const c = C0 + serial(d) - serial(D0); set(r, c, { t: 'n', v: 100000, c: [{ a: 'test', t: `부킹닷컴 - 시험\nTEST GUEST\n예약 번호\n${id}` }] }); if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } }); };
    if (k === '연박') put('2026-11-30', 6, 4100000000 + i); if (/퇴실/.test(k)) put('2026-11-30', 2, 4200000000 + i); if (/입실/.test(k)) put(D, 3, 4300000000 + i); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 6 + Object.keys(rooms).length, c: C0 + N } }); ws['!merges'] = merges;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)'); return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}
const chip = p => p.evaluate(() => { const c = document.getElementById('resvChip'), vis = e => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden', b = document.getElementById('resvBtn'), u = document.getElementById('resvUp');
  return { on: vis(c), k: c ? c.dataset.k || '' : '', t: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', tip: b ? b.title : '', up: vis(u) }; });

(async () => {
  const b = await chromium.launch();
  const open = async (role, w = 1366, h = 900) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await require('./ui-common.js').localLibs(ctx);
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('기본 창: ' + d.message().slice(0, 60)); d.accept(); });
    await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: NAME[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(500);
    await p.evaluate(() => {   // 가짜 서버(ui-synchang과 같음)
      window.__m = { mode: 'ok', n: 0, okAt: null, x: {} };
      const ans = src => { const m = window.__m; m.n++; if (m.mode === 'hang') return new Promise(() => {}); if (m.mode === 'net') return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } });
        const at = new Date(m.okAt || Date.now() - 5 * 60000).toISOString(); return Promise.resolve({ data: src === 'resv' ? Object.assign({ last_ok_at: at, fail_streak: 0, rooms_changed: 0, hold_at: null }, m.x) : { last_ok_at: at, last_try_at: at, fail_streak: 0, rooms_changed: 0, sheet_date: '2026-12-02' }, error: null }); };
      window.OPS.SB = { from: t => ({ select: () => ({ eq: (c, v) => ({ maybeSingle: () => t === 'sync_state' ? ans(v) : Promise.resolve({ data: null, error: null }) }) }) }) };
    });
    return { ctx, p };
  };
  const mode = (p, m, x) => p.evaluate(([m, x]) => { Object.assign(window.__m, { mode: m, n: 0 }, x || {}); }, [m, x]);
  const go = async (p, t) => { await p.evaluate(t => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector(`[data-tab="${t}"]`); if (e) e.click(); }, t); await p.waitForTimeout(200); };
  const step = async (p, min) => { await p.clock.fastForward(min * MIN); await p.waitForTimeout(150); };
  const roomsOf = p => p.evaluate(d => JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[d].rooms, D);
  // 진짜 끌어다 놓기 흉내: phase = 'enter' | 'leave' | 'drop'
  const drag = (p, phase, f, sel) => p.evaluate(([phase, f, sel]) => { const dt = new DataTransfer(); if (f) { const bin = f.b64 ? Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)) : new Uint8Array([1]); dt.items.add(new File([bin], f.name, { lastModified: f.at || Date.now() })); } else dt.items.add(new File([new Uint8Array([1])], 'x.xlsx'));
    (sel ? document.querySelector(sel) : document.body).dispatchEvent(new DragEvent(phase === 'drop' ? 'drop' : 'drag' + phase, { bubbles: true, cancelable: true, dataTransfer: dt })); }, [phase, f, sel]);

  // ---------- ① 모든 부서 · 모든 메뉴 ----------
  for (const role of ['fo', 'mg', 'hk', 'fm']) { const { ctx, p } = await open(role), seen = [];
    const tabs = await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-tab]')].map(e => e.dataset.tab))]);
    for (const t of tabs) { await go(p, t); if (t === tabs[0]) await p.waitForTimeout(400); const c = await chip(p); if (!(c.on && c.k === 'ok' && /^예약표 5분 전$/.test(c.t))) seen.push(t + ':' + JSON.stringify(c)); }
    const c = await chip(p), near = await p.evaluate(() => { const v = document.getElementById('verBtn').getBoundingClientRect(), r = document.getElementById('resvChip').getBoundingClientRect(); return { gap: Math.round(r.left - v.right), dy: Math.abs((v.top + v.bottom) / 2 - (r.top + r.bottom) / 2) }; }).catch(() => ({}));
    rec(`① ${NAME[role]}: 메뉴 ${tabs.length}개 어디서나 "예약표 5분 전" · 버전 바로 옆`, tabs.length > 1 && !seen.length && near.gap >= 0 && near.gap <= 24 && near.dy < 6, seen.slice(0, 2).join(' ') || JSON.stringify([c, near]));
    const want = role === 'fo' || role === 'mg'; rec(`① ${NAME[role]}: 올리기 단추 ${want ? '있음' : '없음(시각만)'}`, c.on && c.up === want, JSON.stringify(c));
    await ctx.close(); }

  // ---------- ② ③ 거짓 "멈춤" 없음 · 정말 멈춤 ----------
  { const { ctx, p } = await open('fo'); await go(p, 'board'); await step(p, 1.1);
    await p.evaluate(() => { window.__m.okAt = Date.now(); }); await step(p, 1.05); const m1 = (await chip(p)).t; for (let i = 0; i < 3; i++) await step(p, 1.05); const m4 = (await chip(p)).t;
    rec('① 아무것도 누르지 않아도 분 숫자가 바뀜', /[12]분 전/.test(m1) && /[45]분 전/.test(m4), m1 + ' → ' + m4);
    await mode(p, 'ok', { okAt: null }); await step(p, 1.1);
    for (const [m, nm] of [['hang', '요청이 끝나지 않음'], ['net', '망 끊김']]) { const L = []; await mode(p, m); for (let i = 0; i < 45; i++) { await step(p, 1); L.push(await chip(p)); } const last = L[44];
      await mode(p, 'ok'); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await step(p, 1.2); await step(p, 0.5); const back = await chip(p);
      rec(`② ${nm} 45분: 한 번도 "멈춤" 아님 · "확인 중" → 돌아오면 저절로 정상`, !L.some(x => /멈춤/.test(x.t) || x.k === 'stop') && last.k === 'chk' && /확인 중/.test(last.t) && back.k === 'ok' && /[56]분 전/.test(back.t), JSON.stringify([last, back])); }
    const hide = on => p.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true); await step(p, 50); await mode(p, 'hang'); await hide(false); await p.waitForTimeout(200); const h1 = await chip(p); await step(p, 0.3); await mode(p, 'ok'); await step(p, 0.6); const h2 = await chip(p);
    rec('② 50분 숨은 탭으로 돌아온 순간: "확인 중"(멈춤 아님) → 곧 정상', h1.k === 'chk' && h2.k === 'ok', JSON.stringify([h1, h2]));
    await p.evaluate(() => { window.__m.okAt = Date.now() - 70 * 60000; }); await step(p, 1.1); await step(p, 0.3); const s1 = await chip(p), warn = await p.evaluate(() => /예약표 자동 반영 멈춤/.test(document.getElementById('view').textContent));
    rec('③ 정말 멈춘 때(방금 읽은 값이 40분 넘음): 칩 "멈춤 · 1시간 전" + 아래 경고 줄 그대로', s1.k === 'stop' && /멈춤/.test(s1.t) && /1시간 전/.test(s1.t) && warn, JSON.stringify([s1, warn]));
    await p.evaluate(() => { window.__m.okAt = null; window.__m.x = { hold_at: new Date(Date.now() - 60000).toISOString(), hold_diff: { before: { stay: 50 }, after: { stay: 10 } } }; }); await step(p, 1.1); await step(p, 0.3); const s2 = await chip(p);
    rec('③ 크게 바뀌어 기다리는 때: 칩 "확인 필요" + [확인하고 반영] 줄 그대로', s2.k === 'hold' && /확인 필요/.test(s2.t) && await p.evaluate(() => !!document.querySelector('#view [data-resvok]')), JSON.stringify(s2));
    await p.evaluate(() => { window.__m.x = {}; }); await step(p, 1.1); await step(p, 0.3);
    // ---------- ⑧ 같은 시각은 한 곳 ----------
    const dup = await p.evaluate(() => { const v = document.getElementById('view').textContent; return { age: document.querySelectorAll('#view .resvage').length, txt: (v.match(/예약표[^·\n]{0,20}(\d+분 전|방금)/g) || []), lamp: (document.querySelector('.fplamp') || {}).textContent || '' }; });
    rec('⑧ 현황판 안에는 같은 "예약표 n분 전"이 또 나오지 않음(결정 520)', dup.age === 0 && !dup.txt.length && !/분 전/.test(dup.lamp), JSON.stringify(dup));
    // ---------- ④ 누르면 ----------
    await p.click('#resvBtn'); await p.waitForTimeout(200);
    const dg = await p.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, t: d.textContent.replace(/\s+/g, ' '), up: !!d.querySelector('[data-resvpick]') }; }), tip = (await chip(p)).tip;
    rec('④ 누르면: 정확한 시각 · 24시간 자동 · 보통 15분, 늦으면 25분쯤 · 구글 시트에서 받는 법 · [파일 고르기]', dg.open && /12\/2 \d\d:\d\d/.test(dg.t) && /24시간 자동/.test(dg.t) && /보통 15분, 늦으면 25분쯤/.test(dg.t) && /파일 → 다운로드 → Microsoft Excel/.test(dg.t) && dg.up, JSON.stringify(dg));
    rec('④ 마우스를 올리면 나오는 글에도 시각 · 24시간 안내', /\d\d:\d\d/.test(tip) && /24시간 자동/.test(tip) && /보통 15분, 늦으면 25분쯤/.test(tip), tip);
    await ctx.close();
    const h = await open('hk'); await go(h.p, 'svc'); await h.p.waitForTimeout(300); await h.p.click('#resvBtn'); await h.p.waitForTimeout(200);
    const hd = await h.p.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, up: !!d.querySelector('[data-resvpick]'), t: d.textContent.replace(/\s+/g, ' ') }; });
    rec('④ 키핑: 시각 · 안내만, 올리기 없음', hd.open && !hd.up && /24시간 자동/.test(hd.t) && !/다운로드/.test(hd.t), JSON.stringify(hd));
    await h.p.evaluate(() => document.getElementById('dlg').close()); await drag(h.p, 'enter'); await h.p.waitForTimeout(100);
    rec('⑤ 키핑이 끌고 오면: 칩이 커지지 않음 · "올릴 수 없습니다" 안내 그대로', await h.p.evaluate(() => !document.querySelector('.dzchip') && /프론트·관리자만/.test(document.getElementById('dropzone').textContent)), '');
    await h.ctx.close(); }

  // ---------- ⑤ ⑥ ⑦ 끌어다 놓기 · 올린 뒤 ----------
  if (!XLSX) console.log('[NOTE] ⑤~⑦ 일부 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못함');
  { const { ctx, p } = await open('fo'); await go(p, 'board'); await step(p, 1.1);
    const c0 = await p.evaluate(() => { const r = document.getElementById('resvChip').getBoundingClientRect(); return { w: r.width, x: r.left, y: r.top, h: r.height }; });
    await drag(p, 'enter'); await p.waitForTimeout(150);
    const z = await p.evaluate(() => { const e = document.querySelector('.dzchip'); if (!e) return null; const r = e.getBoundingClientRect(), n = [...document.querySelectorAll('#dropzone *')].filter(x => !x.children.length && /여기에 놓으면/.test(x.textContent)).length; return { t: e.textContent.replace(/\s+/g, ' ').trim(), w: r.width, x: r.left, y: r.top, r: r.right, h: r.height, n, all: document.getElementById('dropzone').textContent }; });
    rec('⑤ 파일을 끌고 오면 칩 자리에서 커진 "여기에 놓으면 바로 반영" · 화면 어디에 놓아도 된다는 안내 · "여기"는 한 곳', !!z && /여기에 놓으면 바로 반영/.test(z.t) && z.w > c0.w && z.h >= c0.h && Math.abs(z.x - c0.x) <= 12 && z.r <= 1366 && z.n === 1 && /화면 어디에 놓아도/.test(z.all), JSON.stringify([c0, z]));
    await drag(p, 'leave'); await p.waitForTimeout(100); rec('⑤ 파일이 화면 밖으로 나가면 원래대로', await p.evaluate(() => document.getElementById('dropzone').hidden && !((document.querySelector('.dzchip') || {}).offsetWidth)), '');
    await drag(p, 'drop', { name: 'memo.txt' }, '#resvChip'); await p.waitForTimeout(300);
    rec('⑤ 칩 위에 엑셀이 아닌 파일: 지금 안내 그대로', await p.evaluate(() => /엑셀 파일\(\.xlsx\)이 아닙니다: memo\.txt/.test((document.querySelector('.dropmsg') || {}).textContent || '')), '');
    if (XLSX) {
      const rooms = await roomsOf(p), same = Object.fromEntries(Object.entries(rooms).filter(([id, x]) => /^main-/.test(id) && x.stay && x.stay !== '공실').map(([id, x]) => [id.slice(5), x.stay])), ans = async nm => { for (let i = 0; i < 40; i++) { const st = await p.evaluate(() => ({ go: !!document.getElementById('rvGo') && document.getElementById('dlg').open, old: !!(document.getElementById('warnDlg') || {}).open, msg: (document.querySelector('.dropmsg') || {}).textContent || '' })); if (st.go) { await p.click('#rvGo'); } else if (st.old || st.msg.includes('예약표 ' + nm)) return st; await p.waitForTimeout(200); } return {}; };
      const b64 = book(same), now = () => p.evaluate(() => Date.now()), srcAt = () => p.evaluate(d => (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[d].src || {}).reservation || {}, D);
      await drag(p, 'drop', { name: '예약표_시험.xlsx', b64, at: await now() }, '#resvChip'); await ans('예약표_시험.xlsx'); await p.waitForTimeout(400);
      const f1 = await chip(p), s1 = await srcAt();
      rec('⑥ 칩 위에 놓으면 바로 반영 · 칩 "예약표 방금(파일)"', s1.file === '예약표_시험.xlsx' && f1.k === 'file' && /^예약표 방금 ?\(파일\)$/.test(f1.t), JSON.stringify([f1, s1]));
      await step(p, 3.1); const f2 = await chip(p);
      rec('⑥ 자동 읽기(5분 전 것)가 아직 옛것이면 파일 시각 그대로 "3분 전(파일)"', f2.k === 'file' && /3분 전 ?\(파일\)/.test(f2.t), JSON.stringify(f2));
      await p.evaluate(() => { window.__m.okAt = Date.now(); }); await step(p, 1.1); const f3 = await chip(p); await p.click('#resvBtn'); await p.waitForTimeout(200); const dt = await p.evaluate(() => { const d = document.getElementById('dlg'), t = d.textContent.replace(/\s+/g, ' '); d.close(); return t; });
      rec('⑥ 그 뒤 자동 읽기가 오면 자동 시각으로 · 창에는 "지금 객실 상태 = 올린 파일"을 밝힘(예약표가 그대로면 자동 읽기가 다시 쓰지 않음)', f3.k === 'ok' && /^예약표 (방금|1분 전)$/.test(f3.t) && /올린 파일/.test(dt) && /예약표_시험\.xlsx/.test(dt), JSON.stringify([f3, dt.slice(0, 200)]));
      // 옛 파일: 자동 읽기가 이미 더 새 예약표를 반영함
      const T = await now(); await p.evaluate(async ([d, at]) => { const S = window.OPS.Store, v = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[d]; window.__guardRole = 'FO'; await S.set('roomDays', d, Object.assign({}, v, { src: Object.assign({}, v.src, { reservation: { file: '구글 연동', at } }) })); window.__guardRole = ''; }, [D, T]); await p.waitForTimeout(400);
      const raw = JSON.stringify(await roomsOf(p));
      await drag(p, 'drop', { name: '예약표_옛것_시험.xlsx', b64, at: T - 20 * MIN }); const o = await ans('예약표_옛것_시험.xlsx'); const wt = await p.evaluate(() => (document.getElementById('warnDlg') || {}).textContent || '');
      rec('⑦ 자동 읽기보다 먼저 받은 파일이면 한 번 묻는다(받은 시각 · 자동 반영 시각)', !!o.old && /13:\d\d|14:\d\d/.test(wt) && /나중에 자동으로 읽은 예약표/.test(wt) && /새로 받은 파일이 맞나요/.test(wt), wt);
      if (o.old) { await p.click('#warnDlg [data-warn="0"]'); await p.waitForTimeout(500); }
      rec('⑦ [취소]면 아무것도 바뀌지 않음', JSON.stringify(await roomsOf(p)) === raw && (await srcAt()).file === '구글 연동', JSON.stringify(await srcAt()));
      // 올리기 단추 = 같은 올리기
      const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), p.click('#resvUp')]);
      if (fc) { await fc.setFiles([{ name: '예약표_단추_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b64, 'base64') }]); await p.waitForTimeout(400); const a = await ans('예약표_단추_시험.xlsx'); if (a.old) await p.click('#warnDlg [data-warn="1"]'); await ans('예약표_단추_시험.xlsx'); }
      const s3 = await srcAt(); rec('⑤ 올리기 그림 단추 → 파일 고르기 → 같은 반영', !!fc && s3.file === '예약표_단추_시험.xlsx', JSON.stringify(s3));
    }
    await ctx.close(); }

  // ---------- ⑨ ⑩ 진짜 로그인 머리줄(가짜 Supabase) ----------
  const STUB = (dept, role, home) => `(function(){var PROF={user_id:'u-qa',login_id:'qa',name:'시험직원',title:'',role:'${role}',active:true,must_change_pin:false,dept_id:1,departments:{code:'${dept}',name:'시험'},lead:false,home_b:'${home}'};
function row(s){var at=new Date(Date.now()-(window.__ago||38)*60000).toISOString();return s==='resv'?{last_ok_at:at,fail_streak:0,rooms_changed:0,hold_at:null}:null}
function q(tbl){var one=false,s='';var p=new Proxy(function(){},{get:function(t,k){if(k==='then'){var v=tbl==='profiles'?(one?PROF:[PROF]):tbl==='sync_state'?row(s):(one?null:[]);return function(r,j){return Promise.resolve({data:v,error:null}).then(r,j)}}
if(k==='maybeSingle'||k==='single')return function(){one=true;return p};if(k==='eq')return function(c,v){if(c==='source')s=v;return p};return function(){return p}},apply:function(){return p}});return p}
function ch(){var c={on:function(){return c},subscribe:function(f){setTimeout(function(){f&&f('SUBSCRIBED')},30);return c},unsubscribe:function(){},send:function(){}};return c}
window.supabase={createClient:function(){var u={id:'u-qa',email:'qa@x',app_metadata:{}},s={user:u,access_token:'t'};return{auth:{getSession:async function(){return{data:{session:s}}},getUser:async function(){return{data:{user:u}}},onAuthStateChange:function(){return{data:{subscription:{unsubscribe:function(){}}}}},signOut:async function(){return{}},setSession:async function(){return{}}},
from:q,rpc:function(){return q('rpc')},channel:ch,removeChannel:function(){},removeAllChannels:function(){},functions:{invoke:async function(){return{data:null,error:null}}},storage:{from:function(){return q('st')}}}}};})();`;
  const real = async (dept, role, w, lang, size) => {
    const mob = w <= 600, ctx = await b.newContext({ viewport: { width: w, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: mob });
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB(dept, role, dept === 'HK' ? 'main' : '') }));
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await ctx.route(/supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"staff":[]}' }));   // 직원 목록 함수도 이 응답을 받음
    await ctx.addInitScript(([l, sz]) => { window.OPS_REL = '8.95'; sessionStorage.setItem('ops-last-staging', String(Date.now())); sessionStorage.setItem('ops.pledge:u-qa', '3'); localStorage.setItem('opsFrameUi:lang', l); if (sz) localStorage.setItem('opsFrameUi:size', sz); ['FO', 'HK', 'FM', 'MG'].forEach(x => localStorage.setItem('opsFrameUi:guided:' + x, '1')); }, [lang, size || '']);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(GATE + '?env=staging');
    await p.waitForFunction(() => { const g = document.getElementById('gate'), v = document.getElementById('view'); return (!g || g.hidden || getComputedStyle(g).display === 'none') && v && v.children.length; }, null, { timeout: 25000 }).catch(() => {});
    await p.waitForTimeout(900); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(150); return { ctx, p };
  };
  const heads = [320, 360, 390].flatMap(w => ['ko', 'en'].flatMap(l => [['FO', 'staff', w, l], ['MG', 'super_admin', w, l]])).concat([['FO', 'staff', 390, 'ko', 'lg'], ['FO', 'staff', 768, 'ko'], ['FO', 'staff', 1024, 'ko'], ['FO', 'staff', 1280, 'ko'], ['MG', 'super_admin', 1440, 'en'], ['FO', 'staff', 1440, 'ko']]);
  // room = 오른쪽 끝 여유. 휴대폰마다 글꼴 폭이 달라(GitHub 글꼴은 이 칩이 7px 넓음) 딱 맞으면 넘친다 → 5px 넘게 남아야 함
  const runHead = async a => { const [dept, role, w, l, size] = a, { ctx, p } = await real(...a);
    const h = await p.evaluate(() => { const top = document.querySelector('.top'), T = top.getBoundingClientRect(), k = [...top.children].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && e.id !== 'verLbl' && getComputedStyle(e).visibility !== 'hidden'; }).map(e => [e.id || e.className, e.getBoundingClientRect()]);
      const hit = []; k.forEach(([a, r], i) => k.slice(i + 1).forEach(([c, s]) => { if (r.left < s.right - 1 && r.right > s.left + 1 && r.top < s.bottom - 1 && r.bottom > s.top + 1) hit.push(a + '×' + c); }));
      const bt = document.getElementById('resvBtn'), r = bt ? bt.getBoundingClientRect() : { width: 0 }, cut = bt ? [bt, ...bt.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.className) : ['없음'];
      return { t: bt ? bt.innerText.replace(/\s+/g, ' ').trim() : '', w: Math.round(r.width), h: Math.round(r.height), hit, cut, out: k.filter(([, r]) => r.right > innerWidth + 1 || r.left < -1).map(x => x[0]), room: Math.round(innerWidth - Math.max(...k.map(x => x[1].right))), H: Math.round(T.height), over: document.documentElement.scrollWidth - innerWidth, fs: bt ? Math.min(...[...bt.querySelectorAll('span,b')].filter(e => e.getBoundingClientRect().width).map(e => parseFloat(getComputedStyle(e).fontSize))) : 0 }; });
    const phone = w <= 600, okT = l === 'en' ? /^(Sheet|Bookings) 38 ?m/.test(h.t) && !/[가-힣]/.test(h.t) : /^예약표 38분 전$/.test(h.t);
    rec(`⑨ ${dept} ${w}px ${l}${size ? ' 글자 크게' : ''}: 뜻이 남는 글자 · 잘림 · 겹침 · 화면 밖 없음${phone ? ' · 한 줄 · 44px' : ''}`, okT && !h.hit.length && !h.cut.length && !h.out.length && h.over <= 0 && h.fs >= 10.5 && (!phone || (h.room >= 5 && h.H <= (size ? 90 : 76) && h.w >= 44 && h.h >= 44)), JSON.stringify(h));
    if (dept === 'MG' && w === 320) { const L = await p.evaluate(async ws => { const t = document.querySelector('#resvBtn .rst'), o = []; for (const x of ws) { t.textContent = x; await new Promise(r => requestAnimationFrame(r)); o.push([x, Math.round(innerWidth - document.getElementById('themeBtn').getBoundingClientRect().right), document.querySelector('.top').getBoundingClientRect().height <= 76]); } return o; }, l === 'en' ? ['59m', '47h', 'stopped', 'checking', 'loading', 'none'] : ['59분 전', '47시간 전', '확인 필요', '기록 없음', '읽는 중…']);
      rec(`⑨-2 ${dept} ${w}px ${l}: 가장 긴 상태 글자에서도 머리줄이 화면 안`, L.every(x => x[1] >= 4 && x[2]), JSON.stringify(L)); }
    if (w === 320) {
      // 폭마다(2026-12-27 #935 점검: GitHub 글꼴에서 320px 영어가 1px 넘침 — 여유 4px로 조임): 경계 폭 350 · 380 앞뒤 포함
      const W = []; for (const v of l === 'en' ? [320, 330, 340, 350, 351, 355, 360] : [341, 345, 350, 351, 355, 360, 370, 380, 381]) { await p.setViewportSize({ width: v, height: 800 }); await p.waitForTimeout(80); W.push(await p.evaluate(async ws => { const t = document.querySelector('#resvBtn .rst'), B = document.getElementById('resvBtn'); let m = [99, '']; for (const x of ws) { t.textContent = x; await new Promise(r => requestAnimationFrame(r)); const T = document.querySelector('.top').getBoundingClientRect(), R = Math.max(...[...document.querySelectorAll('.top > *')].filter(e => e.getBoundingClientRect().width).map(e => e.getBoundingClientRect().right)), b = B.getBoundingClientRect(), g = Math.round(innerWidth - R), ok = T.height <= 76 && b.width >= 44 && b.height >= 44 && B.scrollWidth <= B.clientWidth + 1; if (!ok) return [innerWidth, -99, x]; if (g < m[0]) m = [g, x]; } return [innerWidth, ...m]; }, l === 'en' ? ['59m', 'stopped', 'checking', 'loading'] : ['59분 전', '47시간 전', '확인 필요', '읽는 중…'])); }
      rec(`⑨-3 ${dept} ${l}: 폭 ${W[0][0]}~${W[W.length - 1][0]}에서 가장 긴 상태 글자도 여유 4px · 한 줄 · 44px · 잘림 없음`, W.every(x => x[1] >= 4), JSON.stringify(W)); }
    await ctx.close(); };
  for (let i = 0; i < heads.length; i += 4) await Promise.all(heads.slice(i, i + 4).map(runHead));
  await Promise.all([['HK', 'staff', 320, 'ko'], ['HK', 'staff', 360, 'en'], ['FM', 'staff', 320, 'en'], ['FM', 'staff', 390, 'ko']].map(async a => { const { ctx, p } = await real(...a);
    const h = await p.evaluate(() => { const f = document.querySelector('.fsh'), e = f && f.querySelector('.fsresv'); if (!e) return null; const r = e.getBoundingClientRect(), hit = [...f.querySelectorAll('button,.fsme')].filter(x => { const s = x.getBoundingClientRect(); return s.width && s.left < r.right && s.right > r.left && s.top < f.querySelector('.fsverl').getBoundingClientRect().bottom && s.bottom > r.top; }).length; return { t: e.textContent.trim(), in: r.left >= 0 && r.right <= innerWidth, hit, over: document.documentElement.scrollWidth - innerWidth, fs: parseFloat(getComputedStyle(e).fontSize), one: r.height < 20 }; });
    rec(`⑩ ${a[0]} 일반 직원 단순 화면 ${a[2]}px ${a[3]}: 맨 위 버전 옆에 시각(글자) · 겹침 · 넘침 없음`, !!h && (a[3] === 'en' ? /38 ?m/.test(h.t) && !/[가-힣]/.test(h.t) : /예약표 38분 전/.test(h.t)) && h.in && !h.hit && h.over <= 0 && h.one && h.fs >= 11, JSON.stringify(h)); await ctx.close(); }));
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' / '));
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
