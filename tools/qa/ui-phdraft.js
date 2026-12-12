// 2026-12-12 대표 검수 ① "휴대폰에서 분실물을 사진찍으니 메인화면으로 이동" (js/app.js phDraft*)
//   안드로이드가 카메라 앱으로 갈 때 탭을 내렸다가 다시 열면(= 페이지 다시 불러오기) 열려 있던 창이 사라져 첫 화면으로 보였다.
//   ① 📷을 누르고 → 페이지 다시 불러오기 → [문제 알리기] 창이 다시 열리고 고른 방 · 메모가 그대로 · 한 줄 안내 · 카메라 바로 열기(capture) 뺌
//   ② 되살린 창에서 사진을 고르고 👜 분실물 → 분실물 기록 + 사진 1장(기록 유실 없음)
//   ③ 📷을 누른 뒤 창을 닫으면(×) 되살릴 것 없음 · 15분 넘은 것도 되살리지 않음
//   ④ 휴대폰 가로 넘침 없음 · 화면 오류 없음
//   시험 자료는 지어낸 값. 로컬 저장 + 사진 저장 흉내 — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const login = page => page.evaluate(() => {
  const roster = [['u-c', '박하나', 'HK'], ['u-h', '오본관', 'HK']].map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const F = window.__fakeSt = window.__fakeSt || { files: {} };
  const api = bucket => ({
    async upload(path, blob) { if (F.files[path]) return { data: null, error: { message: 'The resource already exists' } }; F.files[path] = { bucket, size: blob.size }; return { data: { path }, error: null }; },
    async download() { return { data: new Blob(['x'], { type: 'image/jpeg' }), error: null }; },
    async list() { return { data: [], error: null }; }, async remove() { return { data: [], error: null }; }
  });
  window.OPS.SB = { from: () => q, storage: { from: api } };
  window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', title: '룸메이드', name: '박하나', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], uid: 'u-c', lock() {} };
  const n = document.getElementById('myName'); if (n) n.value = '박하나';
}).then(() => page.evaluate(async () => { try { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; return ''; } catch (e) { return 'paint fail ' + e.message + ' ' + location.hash + ' ' + !!window.OPS.Store.backend + ' ' + document.body.className + ' ' + (document.getElementById('lock') || {}).hidden; } })).then(x => { if (x) console.log(x); });   // 다시 그리기
const ready = async page => { for (let i = 0; i < 15; i++) { await login(page).catch(() => {}); await page.waitForTimeout(400); if (await page.locator('[data-fsopen="rep"]').count()) return true; } return false; };   // 첫 화면(단순 화면)이 그려질 때까지
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const dlgState = page => page.evaluate(() => { const d = document.getElementById('dlg'), r = document.getElementById('fsRoom'), m = document.getElementById('fsMemo'), i = document.getElementById('fsPhoto');
  return { open: !!(d && d.open), sheet: !!document.querySelector('#dlgBody [data-fssend="lost"]'), room: r ? r.value : '', memo: m ? m.value : '', cap: i ? i.hasAttribute('capture') : null, over: document.documentElement.scrollWidth - innerWidth }; });
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const tapPhoto = async page => { const fc = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null); await page.locator('#dlg .fsphb').click(); await fc; await page.waitForTimeout(150); };   // 카메라 앱으로 감(파일은 오지 않음)

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
  await ready(page); await closeDlg(page);
  const ids = await page.evaluate(D => Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}).filter(k => k.startsWith('main-') && /퇴실/.test(((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {})[k].stay)).sort(), D);
  const B = ids[2];
  // 근무 시작(본관) + 방 4개 배정(ui-faultphoto와 같은 준비) → [문제 알리기] 방 고르기에 내 방이 보임
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click({ timeout: 5000 }); await page.waitForTimeout(800); await closeDlg(page);
  await page.evaluate(async ([D, ids]) => { const S = window.OPS.Svc, w = { role: 'HK', name: '오본관', uid: 'u-h' }; window.__guardRole = 'HK';
    for (const id of ids) { const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null; await S.setAsg(D, id, cur, w, '박하나', 'u-c'); } window.__guardRole = ''; }, [D, ids.slice(0, 4)]);
  await ready(page); await closeDlg(page); await page.locator('#fsAsgChg [data-fsasgok]').click().catch(() => {}); await page.waitForTimeout(300);

  // ---- ① 📷 → 다시 불러오기 → 창 · 칸 되살림
  await page.evaluate(() => { const b = document.querySelector('[data-fsopen="rep"]'); if (b) b.click(); }); await page.waitForTimeout(400);
  const has = await page.locator('#dlg #fsRoom').count();
  if (has) { await page.selectOption('#fsRoom', B, { timeout: 3000 }); await page.fill('#fsMemo', '가짜 검정 충전기'); }
  const capBefore = (await dlgState(page)).cap;
  await tapPhoto(page);
  const saved = await page.evaluate(() => sessionStorage.getItem('ops.phDraft') || '');
  rec('①-0 [문제 알리기] 창 · 📷을 누르면 이 창(sessionStorage)에 "어느 창 · 적던 칸"을 적어 둠(카메라 바로 열기 capture 있음)', has === 1 && /"ctx":"fs:rep"/.test(saved) && capBefore === true, JSON.stringify({ 창: has, capBefore, saved: saved.slice(0, 120) }));
  await page.reload(); await page.waitForTimeout(300); await ready(page); await page.waitForTimeout(1800);
  let s = await dlgState(page), t = await toastT(page);
  rec('①-1 다시 열린 뒤 [문제 알리기] 창이 다시 열리고 고른 방 · 메모가 그대로', s.open && s.sheet && s.room === B && s.memo === '가짜 검정 충전기', JSON.stringify(s));
  rec('①-2 한 줄 안내 "화면을 다시 열었습니다 … 사진을 한 번 더" · 그 뒤로 카메라 바로 열기(capture) 뺌(앨범에서도 고를 수 있게)', /화면을 다시 열었습니다/.test(t) && /사진을 한 번 더/.test(t) && s.cap === false, t);
  rec('①-3 되살린 뒤 저장해 둔 것은 지움(한 번만 되살림)', !(await page.evaluate(() => sessionStorage.getItem('ops.phDraft'))), '');

  // ---- ② 되살린 창에서 사진 + 👜 분실물 = 기록 + 사진
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 400, 300); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.setInputFiles('#fsPhoto', { name: 'p.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(700);
  await page.locator('#dlg [data-fssend="lost"]').click(); await page.waitForTimeout(1000);
  const lost = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).map(([k, x]) => Object.assign({ id: k }, x)));
  const L = lost.find(x => x.roomId === B && /가짜 검정 충전기/.test(x.item || '')), files = await page.evaluate(() => Object.keys((window.__fakeSt || {}).files || {}));
  rec('② 되살린 창에서 사진 + 👜 = 분실물 기록 1건(방 · 물건 그대로) + 사진 1장(l/<분실물 id>)', !!L && files.some(f => L && f.indexOf(L.id) >= 0), JSON.stringify({ 기록: !!L, files, toast: await toastT(page) }));

  // ---- ③ 창을 닫으면 · 15분 넘으면 되살리지 않음
  await page.evaluate(() => { const b = document.querySelector('[data-fsopen="rep"]'); if (b) b.click(); }); await page.waitForTimeout(400);
  await tapPhoto(page); await page.locator('#dlg #dlgX').click(); await page.waitForTimeout(200);
  const gone = !(await page.evaluate(() => sessionStorage.getItem('ops.phDraft')));
  await page.reload(); await page.waitForTimeout(300); await ready(page); await page.waitForTimeout(1500);
  s = await dlgState(page);
  rec('③-1 📷 뒤 × 로 닫으면 저장해 둔 것을 지우고 다시 열어도 창이 뜨지 않음', gone && !s.open, JSON.stringify({ gone, s }));
  await page.evaluate(() => { const b = document.querySelector('[data-fsopen="rep"]'); if (b) b.click(); }); await page.waitForTimeout(400);
  await tapPhoto(page);
  await page.evaluate(() => { const d = JSON.parse(sessionStorage.getItem('ops.phDraft')); d.at -= 16 * 60e3; sessionStorage.setItem('ops.phDraft', JSON.stringify(d)); });
  await page.reload(); await page.waitForTimeout(300); await ready(page); await page.waitForTimeout(1500);
  s = await dlgState(page);
  rec('③-2 15분이 넘은 것은 되살리지 않고 지움', !s.open && !(await page.evaluate(() => sessionStorage.getItem('ops.phDraft'))), JSON.stringify(s));

  // ---- ④
  rec('④ 휴대폰 가로 넘침 없음 · 화면 오류 없음', s.over <= 0 && !log.some(x => /pageerror|^error/.test(x)), log.filter(x => /pageerror|^error/.test(x)).slice(0, 3).join(' | '));
  await b.close();
  const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} 통과`); process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
