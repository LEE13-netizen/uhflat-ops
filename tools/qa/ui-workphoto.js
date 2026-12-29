// 2026-12-09 업무 사진 — 완료 · 분실물 등록에 사진 1장(선택) (대표 결정 106 = 가 · DB 규칙 0049 · docs/업무사진-0049-설계메모.md · js/app.js ph*W)
//   ① 시설 [✔ 완료 보고] 창: 사진 칸이 있고, 안 찍으면 전과 같이 2번(완료 보고 → 조치 그림)에 끝남(사진 기록 없음)
//   ② 사진을 고르면 완료를 먼저 저장하고 "지점/t/업무 id-1.jpg"로 올림(JPEG · 1MB 이하 · 덮어쓰기 없음) + 이력 "완료 사진" 한 줄
//   ③ 올리기에 실패해도 완료는 저장되고 [다시 올리기] 줄이 남음
//   ④ 업무당 3장까지: 3장을 다 쓴 업무의 완료 보고 창에는 사진 칸이 없음
//   ⑤ 업무 창(전체 화면): 끝낼 수 있을 때만 사진 칸 — 프론트 처리에는 있고, 요청 부서의 "완료 확인"에는 없음. 붙은 사진은 [📷 완료 사진 보기]
//   ⑥ 분실물 등록(재고·분실물): 「사진 있음」 체크 대신 사진 1장 — "지점/l/분실물 id.jpg" + 분실물 기록에 photoAt · photoBy. 안 붙이면 전과 같음
//   ⑦ 옛 기록(체크만 한 "사진 있음")은 글자로만 보임 · 사진 지우기: 올린 사람(24시간 안)은 지울 수 있고 지운 것이 기록에 남음
//   ⑧ 1년 지난 업무 사진: 로그인 때 지우고 이력에 "사진 삭제 · 완료 사진 n"
//   ⑨ 영문 화면에 한글이 남지 않음 · 360px 넘침 없음 · 단추 44px 이상
//   볼 사람 = 분실물 기록을 볼 수 있는 사람 모두(결정 111) · 1년 전 지우기 = 올린 사람 24시간 안 + 부서장 · OWNER(결정 112) · 분실물 사진 칸에 "신분증 · 카드 앞면은 찍지 마세요"
//   저장 칸(Storage)은 시험 안에서 대역으로 둔다 — 서버 규칙은 시험 DB에서 따로 확인한다(tools/qa/sql). 이름은 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const login = (page, o) => page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const F = window.__fakeSt = window.__fakeSt || { files: {}, calls: [], fail: false };
  try { Object.assign(F.files, JSON.parse(sessionStorage.getItem('__seedFiles') || '{}')); } catch (e) {}
  const api = bucket => ({
    async upload(path, blob, opt) { F.calls.push({ op: 'upload', bucket, path, type: opt && opt.contentType, upsert: opt && opt.upsert, size: blob.size });
      if (F.fail) return { data: null, error: { message: 'Failed to fetch' } };
      if (F.files[path]) return { data: null, error: { message: 'The resource already exists' } };
      F.files[path] = { blob, bucket, created_at: new Date(Date.now()).toISOString() }; return { data: { path }, error: null }; },
    async download(path) { F.calls.push({ op: 'download', bucket, path }); const f = F.files[path]; return f && f.bucket === bucket ? { data: f.blob || new Blob(['x'], { type: 'image/jpeg' }), error: null } : { data: null, error: { message: 'Object not found' } }; },
    async list(folder) { F.calls.push({ op: 'list', bucket, path: folder }); return { data: Object.keys(F.files).filter(k => F.files[k].bucket === bucket && k.startsWith(folder + '/') && !k.slice(folder.length + 1).includes('/')).map(k => ({ name: k.slice(folder.length + 1), created_at: F.files[k].created_at })), error: null }; },
    async remove(paths) { F.calls.push({ op: 'remove', bucket, paths: paths.slice() }); const gone = paths.filter(p => F.files[p] && F.files[p].bucket === bucket); gone.forEach(p => delete F.files[p]); return { data: gone.map(name => ({ name })), error: null }; }
  });
  window.OPS.SB = { from: () => q, storage: { from: api } };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FM', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept || 'FM'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, o).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([id, v]) => Object.assign({ id }, v)), c);
const task = async (page, title) => (await col(page, 'tasks')).find(t => t.title === title) || null;
const evs = async (page, id, action) => (await col(page, 'taskEvents')).filter(e => e.taskId === id && (!action || e.action === action));
const toastT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const fake = page => page.evaluate(() => { const F = window.__fakeSt, of = b => Object.keys(F.files).filter(k => F.files[k].bucket === b); return { files: of('fault-photos'), wfiles: of('work-photos'), calls: F.calls.slice() }; });
const sheet = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ').trim() : ''; });
const hangul = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return ['(없음)']; const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return (c.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 5); }, sel);
const bigPhoto = async page => Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); for (let i = 0; i < 300; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% ${30 + i % 40}%)`; x.fillRect((i * 97) % 3000, (i * 61) % 2000, 420, 310); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
const pick = async (page, sel, buf) => { await page.setInputFiles(sel, { name: 'photo.png', mimeType: 'image/png', buffer: buf }); await page.waitForSelector('.fsphs img', { state: 'attached', timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300); };   // 큰 사진을 줄이는 데 걸리는 시간은 기기마다 다르다 — 미리보기가 뜰 때까지 기다린다
const clickRow = async (page, title, sel) => { const r = page.locator('.fsrow', { hasText: title }); await r.locator(sel).first().click(); await page.waitForTimeout(600); };
const seedTasks = (page, titles, rid) => page.evaluate(async ([titles, rid]) => {
  const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, p = rid.split('-');
  window.__guardRole = 'FO';
  for (const title of titles) await C.createTask({ kind: 'repair', title, category: '기타', priority: '일반', toDept: 'FM', room: p[1], building: p[0], roomId: rid }, fo);
  window.__guardRole = '';
}, [titles, rid]);

(async () => {
  const b = await chromium.launch();
  let png, rid;
  { // ================= 시설 일반 직원(휴대폰 · 단순 화면) =================
    const { ctx, page, log } = await open(b, { role: 'fm', mobile: true, time: D + 'T10:00:00+09:00' });
    rid = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort()[0]; }, D);
    await seedTasks(page, ['사진 없이 완료', '사진 붙여 완료', '올리기 실패', '세 장 다 씀'], rid);
    await login(page, { uid: 'u-m', name: '최시설', title: '시설 기사' }); await noDlg(page);
    png = await bigPhoto(page);
    for (const t of ['사진 없이 완료', '사진 붙여 완료', '올리기 실패', '세 장 다 씀']) await clickRow(page, t, '[data-fmact="start"]');

    // ---- ① 사진 칸 · 안 찍으면 전과 같이
    await clickRow(page, '사진 없이 완료', '[data-fmopen="done"]');
    let sh = await sheet(page);
    const box = await page.evaluate(() => { const l = document.querySelector('#dlg .fsphb'), i = document.getElementById('fsPhoto'); return { has: !!l && !!i, h: l ? Math.round(l.getBoundingClientRect().height) : 0, acc: i ? i.accept : '' }; });
    rec('①-1 완료 보고 창에 사진 칸(선택) · 찍지 말 것 안내 · 44px 이상', box.has && box.h >= 44 && /사진 1장\(선택\)/.test(sh) && /손님 얼굴/.test(sh) && /도어락/.test(sh) && /1년/.test(sh) && !/고장을 알릴 때만/.test(sh), `높이 ${box.h} · ${sh.slice(0, 90)}`);
    const c0 = (await fake(page)).calls.length;
    await page.locator('[data-fmpick="done"][data-code="fix"]').click(); await page.waitForTimeout(900);
    let t = await task(page, '사진 없이 완료'), f = await fake(page);
    rec('①-2 사진 없이 조치 그림 1번 → 완료 보고(2번에 끝) · 올리기 0 · "완료 사진" 이력 없음', t.status === '완료 대기' && f.calls.slice(c0).filter(c => c.op === 'upload').length === 0 && (await evs(page, t.id, '완료 사진')).length === 0, `${t.status} · ${await toastT(page)}`);

    // ---- ② 사진과 함께 완료
    await clickRow(page, '사진 붙여 완료', '[data-fmopen="done"]'); await pick(page, '#fsPhoto', png);
    const pv = await page.evaluate(() => { const s = document.getElementById('fsPhS'); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
    rec('②-1 사진을 고르면 미리보기 · [빼기] · "그림을 누르면 사진과 함께 완료 보고합니다" · 아직 저장 안 됨', /✓ 사진 1장/.test(pv) && /빼기/.test(pv) && /사진과 함께 완료 보고합니다/.test(pv) && (await task(page, '사진 붙여 완료')).status === '진행 중' && (await fake(page)).wfiles.length === 0, pv);
    await page.locator('[data-fmpick="done"][data-code="swap"]').click(); await page.waitForTimeout(1300);
    t = await task(page, '사진 붙여 완료'); f = await fake(page); let ev = await evs(page, t.id, '완료 사진');
    const up = f.calls.filter(c => c.op === 'upload').pop() || {};
    rec('②-2 완료 보고가 저장되고 사진은 work-photos "지점/t/업무 id-1.jpg" · JPEG · 1MB 이하 · 덮어쓰기 없음', t.status === '완료 대기' && up.bucket === 'work-photos' && up.path === `SEOCHO/t/${t.id}-1.jpg` && up.type === 'image/jpeg' && up.upsert === false && up.size > 0 && up.size <= 1048576 && f.wfiles.length === 1 && f.files.length === 0, `${t.status} · ${up.bucket}/${(up.path || '').replace(t.id, '<id>')} · ${up.size}B`);
    rec('②-3 이력 "완료 사진" 1줄(누가 · 몇 번째) · 안내 한 줄에 "사진 1장 붙임"', ev.length === 1 && ev[0].by === '최시설' && ev[0].to === '1' && /사진 1장 붙임/.test(await toastT(page)), `${ev.length}줄 · ${await toastT(page)}`);

    // ---- ③ 올리기 실패
    await page.evaluate(() => { window.__fakeSt.fail = true; });
    await clickRow(page, '올리기 실패', '[data-fmopen="done"]'); await pick(page, '#fsPhoto', png);
    await page.locator('[data-fmpick="done"][data-code="fix"]').click(); await page.waitForTimeout(1300);
    t = await task(page, '올리기 실패'); const tt = await toastT(page);
    const bar = await page.evaluate(() => { const e = document.querySelector('.phbar'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
    rec('③-1 올리기에 실패해도 완료는 저장 · "사진은 올리지 못했습니다" · [다시 올리기] 줄', t.status === '완료 대기' && /올리지 못했습니다/.test(tt) && /완료는 저장했습니다/.test(bar) && /다시 올리기/.test(bar) && (await evs(page, t.id, '완료 사진')).length === 0, `${t.status} · ${bar}`);
    await page.evaluate(() => { window.__fakeSt.fail = false; });
    await page.locator('.phbar [data-phretry="1"]').first().click(); await page.waitForTimeout(1200);
    f = await fake(page);
    rec('③-2 [다시 올리기] 1번 → 올라가고 이력 1줄 · 줄이 사라짐', f.wfiles.includes(`SEOCHO/t/${t.id}-1.jpg`) && (await evs(page, t.id, '완료 사진')).length === 1 && !(await page.locator('.phbar').count()), `${f.wfiles.length}장 · ${await toastT(page)}`);

    // ---- ④ 업무당 3장까지
    t = await task(page, '세 장 다 씀');
    await page.evaluate(async id => { const C = window.OPS.Core, w = { role: 'FM', name: '최시설', uid: 'u-m' }; window.__guardRole = 'FM'; for (const n of [1, 2, 3]) await C.donePhotoNote(id, w, n); window.__guardRole = ''; }, t.id);
    await paint(page);
    await clickRow(page, '세 장 다 씀', '[data-fmopen="done"]');
    rec('④ 사진 3장을 다 쓴 업무의 완료 보고 창에는 사진 칸이 없음(완료는 그대로 됨)', !(await page.locator('#dlg #fsPhoto').count()) && (await page.locator('#dlg [data-fmpick="done"]').count()) === 3, await sheet(page).then(s => s.slice(0, 60)));
    await noDlg(page);

    // ---- ⑨ 영문 · 360px
    await page.evaluate(async rid => { const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, p = rid.split('-'); window.__guardRole = 'FO'; await C.createTask({ kind: 'repair', title: '영문 확인', category: '기타', priority: '일반', toDept: 'FM', room: p[1], building: p[0], roomId: rid }, fo); window.__guardRole = ''; }, rid);
    await paint(page); await clickRow(page, '영문 확인', '[data-fmact="start"]');
    await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(200);
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(700);
    await clickRow(page, '영문 확인', '[data-fmopen="done"]'); await pick(page, '#fsPhoto', png);
    const ko = await hangul(page, '#dlgBody'), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), enT = await page.evaluate(() => document.querySelector('#dlg .fsphoto').textContent.replace(/\s+/g, ' ').trim());
    rec('⑨-1 영문 완료 보고 창: 사진 칸 · 안내에 한글이 남지 않음 · 360px 넘침 없음', ko.length === 0 && over <= 0 && /1 photo \(optional\)/.test(enT), ko.length ? '남은 한글: ' + ko.join(' | ') : enT.slice(0, 160));
    await page.locator('[data-fmpick="done"][data-code="fix"]').click(); await page.waitForTimeout(1300);
    const enToast = await toastT(page);
    rec('⑨-2 영문 안내 한 줄에 한글이 남지 않음', !/[가-힣]/.test(enToast.replace(/영문 확인/g, '')) && /photo/i.test(enToast), enToast);
    const errs = log.filter(x => /^pageerror|^error/.test(x) && !/favicon|net::ERR/.test(x));
    rec('시설 화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0건');
    await ctx.close();
  }
  { // ================= 프론트(전체 화면) =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
    await seedTasks(page, ['프론트가 대신 처리', '확인만 하는 업무'], rid);
    // "확인만 하는 업무" = 시설이 사진과 함께 완료 보고해 둔 것(프론트는 완료 확인만)
    const ids = await page.evaluate(async () => { const C = window.OPS.Core, S = window.OPS.Store, fm = { role: 'FM', name: '최시설', uid: 'u-m' };
      const all = Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).map(([id, v]) => Object.assign({ id }, v)), t = all.find(x => x.title === '확인만 하는 업무'), a = all.find(x => x.title === '프론트가 대신 처리');
      window.__guardRole = 'FM'; let cur = await C.move(t, '진행 중', fm, ''); cur = await C.move(Object.assign({}, t, cur || {}, { status: '진행 중' }), '완료 대기', fm, '조치: 고침'); await C.donePhotoNote(t.id, fm, 1); window.__guardRole = '';
      return { t: t.id, a: a.id }; });
    await login(page, { uid: 'u-f', name: '이프론', title: '프론트', dept: 'FO' }); await noDlg(page);
    await page.evaluate(id => { window.__fakeSt.files[`SEOCHO/t/${id}-1.jpg`] = { blob: new Blob(['x'], { type: 'image/jpeg' }), bucket: 'work-photos', created_at: new Date(Date.now()).toISOString() }; }, ids.t);
    png = await bigPhoto(page);
    await go(page, 'work'); await page.waitForTimeout(400);

    // ---- ⑤ 업무 창
    await page.locator(`[data-open="${ids.t}"]`).first().click(); await page.waitForTimeout(600);
    let sh = await sheet(page);
    rec('⑤-1 완료 확인을 기다리는 업무 창: 사진 칸 없음 · [📷 완료 사진 보기]가 보임', !(await page.locator('#dlg #fsPhoto').count()) && (await page.locator('#dlg [data-phview]').count()) === 1 && /완료 사진 보기/.test(sh), sh.slice(0, 80));
    await page.locator('#dlg [data-phview]').click(); await page.waitForTimeout(600); const z5 = await page.evaluate(() => { const v = window.OPS.PhotoView, on = v.on(); v.close(); return on; });   // 605: 전체 화면 보기로 바로 열림
    const dl = (await fake(page)).calls.filter(c => c.op === 'download').pop() || {};
    rec('⑤-2 누르면 전체 화면 보기 + 그 자리에 사진(work-photos에서 읽음)', z5 && dl.bucket === 'work-photos' && dl.path === `SEOCHO/t/${ids.t}-1.jpg` && (await page.locator('#dlg .phimg img').count()) === 1, `${dl.bucket}/${(dl.path || '').replace(ids.t, '<id>')}`);
    await noDlg(page);
    await page.locator(`[data-open="${ids.a}"]`).first().click(); await page.waitForTimeout(600);
    rec('⑤-3 프론트 처리할 수 있는 업무 창: 사진 칸이 있음', (await page.locator('#dlg #fsPhoto').count()) === 1 && (await page.locator('#dlg [data-fodone]').count()) === 1, (await sheet(page)).slice(0, 60));
    await pick(page, '#fsPhoto', png);
    const pv = await page.evaluate(() => { const s = document.getElementById('fsPhS'); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
    await page.locator('#dlg [data-fodone]').click(); await page.waitForTimeout(1400);
    let t = await task(page, '프론트가 대신 처리'), f = await fake(page), ev = await evs(page, t.id, '완료 사진');
    rec('⑤-4 사진을 고르고 [시설 대신 해결함] 1번 → 끝남 + 사진 1장 + 이력', /대신 해결함/.test(pv) && /완료/.test(t.status) && f.wfiles.includes(`SEOCHO/t/${t.id}-1.jpg`) && ev.length === 1 && ev[0].by === '이프론', `${t.status} · ${pv.slice(0, 50)} · ${await toastT(page)}`);
    await noDlg(page);

    // ---- ⑥ 분실물 등록
    await go(page, 'rooms'); await page.click('#view [data-ak="lost"]'); await page.waitForTimeout(500);   // 2026-12-17 분실물은 보관함 「분실물」 한 곳
    const no = rid.split('-')[1];
    const form = await page.evaluate(() => ({ chk: !!document.getElementById('lPhoto'), inp: !!document.getElementById('lPhotoIn'), pick: (document.querySelector('#lForm') || {}).textContent || '', hint: (document.querySelector('#lostCard .hint') || {}).textContent || '' }));
    const lNote = await page.evaluate(() => { const e = document.querySelector('#lForm .fsphn'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    rec('⑥-1 분실물 등록 칸: 「사진 있음」 체크 대신 사진 1장(선택) · "신분증 · 카드 앞면은 찍지 마세요" 한 줄', !form.chk && form.inp && /사진[^.]{0,12}선택/.test(form.pick.replace(/\s+/g, ' ')) && /고객 이름은 적지 않습니다/.test(form.hint) && /신분증 · 카드 앞면은 찍지 마세요/.test(lNote) && /손님 얼굴/.test(lNote), lNote.slice(0, 110));
    const fill = async item => { if (await page.locator('#lqB').count()) await page.selectOption('#lqB', 'main'); await page.fill('#lqNo', no); await page.fill('#lItem', item); };
    await fill('시험 우산'); await page.click('#lForm button[type=submit]'); await page.waitForTimeout(800);
    let L = (await col(page, 'lostFound')).find(x => x.item === '시험 우산'); f = await fake(page);
    rec('⑥-2 사진 없이 등록 → 전과 같이 저장(photo 아님 · 파일 없음)', !!L && L.photo === false && !L.photoAt && !f.wfiles.some(k => k.includes('/l/')), `${L && L.status} · ${await page.locator('#lMsg').textContent()}`);
    await fill('시험 충전기'); await pick(page, '#lPhotoIn', png);
    const lpv = await page.evaluate(() => { const s = document.getElementById('lPhS'); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
    await page.click('#lForm button[type=submit]'); await page.waitForTimeout(1400);
    L = (await col(page, 'lostFound')).find(x => x.item === '시험 충전기'); f = await fake(page);
    const lm = await page.locator('#lMsg').textContent();
    rec('⑥-3 사진과 함께 등록 → "지점/l/분실물 id.jpg" + 기록에 photoAt · photoBy · 안내에 "사진 1장 붙임"', /✓ 사진 1장/.test(lpv) && !!L && L.photo === true && !!L.photoAt && L.photoBy === '이프론' && f.wfiles.includes(`SEOCHO/l/${L.id}.jpg`) && /사진 1장 붙임/.test(lm), `${lm} · ${lpv.slice(0, 40)}`);
    const rowT = sel => page.evaluate(item => { const r = [...document.querySelectorAll('.srow')].find(x => x.textContent.includes(item)); return r ? r.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
    let rt = await rowT('시험 충전기');
    rec('⑥-4 분실물 줄에 [📷 사진 보기](사진 없는 줄에는 없음)', /📷 사진 보기/.test(rt) && !/사진 보기/.test(await rowT('시험 우산')), rt.slice(0, 110));

    // ---- ⑦ 옛 기록 · 지우기
    await page.evaluate(async () => { window.__guardRole = 'FO'; await window.OPS.Store.set('lostFound', 'lold000001', { id: 'lold000001', no: '9', roomId: '', building: 'main', item: '시험 옛 반지', place: '프론트', date: '2026-12-01', status: '보관', photo: true, at: Date.now() - 864e5, by: '김야간', role: 'FO', log: [] }); window.__guardRole = ''; });
    await paint(page);
    rt = await rowT('시험 옛 반지');
    rec('⑦-1 옛 기록의 "사진 있음"(파일 없음)은 글자로만 — 단추 없음', /사진 있음\(옛 기록 · 파일 없음\)/.test(rt) && !/사진 보기/.test(rt), rt.slice(0, 110));
    // 지우기 단추: 일반 직원에게는 남이 올린 사진의 [사진 지우기]가 없고, 부서장에게는 있다
    //   (올린 본인 24시간은 계정 번호로 가리는데 시험 화면에는 계정 번호가 없어 여기서 확인하지 못한다 — 서버 규칙 시험에서 확인)
    const delStaff = await page.locator('.srow', { hasText: '시험 충전기' }).locator('[data-phdel]').count();
    await page.evaluate(() => { window.OPS.Auth.head = true; window.OPS.Auth.role = 'head'; }); await paint(page);
    const delHead = await page.locator('.srow', { hasText: '시험 충전기' }).locator('[data-phdel]').count();
    rec('⑦-2a [사진 지우기]는 부서장에게만 보임(남이 올린 사진 · 일반 직원에게는 없음)', delStaff === 0 && delHead === 1, `일반 ${delStaff} · 부서장 ${delHead}`);
    await page.locator('.srow', { hasText: '시험 충전기' }).locator('[data-phdel]').click(); await page.waitForTimeout(1000);
    L = (await col(page, 'lostFound')).find(x => x.item === '시험 충전기'); f = await fake(page); rt = await rowT('시험 충전기');
    rec('⑦-2b [사진 지우기] → 확인 1번 · 파일 삭제 · 기록에 누가 · 왜 · 줄에 "사진은 지워졌습니다"', L.photo === false && !!L.photoDel && L.photoDel.by === '이프론' && L.photoDel.why === '직접 삭제' && !f.wfiles.includes(`SEOCHO/l/${L.id}.jpg`) && /사진은 지워졌습니다/.test(rt) && L.item === '시험 충전기' && L.status === '보관' && log.some(x => /^dialog: 이 사진을 지울까요/.test(x)), `${rt.slice(0, 90)} · ${await toastT(page)}`);
    const errs = log.filter(x => /^pageerror|^error/.test(x) && !/favicon|net::ERR/.test(x));
    rec('프론트 화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0건');
    await ctx.close();
  }
  { // ================= 다른 부서 일반 직원 · 1년 지난 사진 =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
    await seedTasks(page, ['오래된 완료'], rid);
    const tid = await page.evaluate(async () => { const C = window.OPS.Core, S = window.OPS.Store, fm = { role: 'FM', name: '최시설', uid: 'u-m' };
      const t = Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).map(([id, v]) => Object.assign({ id }, v)).find(x => x.title === '오래된 완료');
      window.__guardRole = 'FM'; await C.donePhotoNote(t.id, fm, 1); window.__guardRole = 'FO';
      await S.set('lostFound', 'lnew000001', { id: 'lnew000001', no: '9', roomId: '', building: 'main', item: '시험 지갑', place: '프론트', date: '2026-12-02', status: '보관', photo: true, photoAt: Date.now(), photoBy: '이프론', photoUid: 'u-f', photoRole: 'FO', at: Date.now(), by: '이프론', uid: 'u-f', role: 'FO', log: [] });
      window.__guardRole = '';
      sessionStorage.setItem('__seedFiles', JSON.stringify({ [`SEOCHO/t/${t.id}-1.jpg`]: { bucket: 'work-photos', created_at: new Date(Date.now() - 366 * 864e5).toISOString() }, 'SEOCHO/l/lnew000001.jpg': { bucket: 'work-photos', created_at: new Date(Date.now()).toISOString() } }));
      return t.id; });
    await login(page, { uid: 'u-k', name: '한키핑', title: '키핑 부서장', dept: 'HK', role: 'head', head: true }); await noDlg(page);
    await page.evaluate(() => { localStorage.removeItem('opsFrameUi:phPurge'); return window.__phPurge(); }); await page.waitForTimeout(400);   // 로그인 뒤 하루 1번 도는 지우기를 바로 부른다
    const f = await fake(page), ev = await evs(page, tid, '사진 삭제');
    const rm = f.calls.filter(c => c.op === 'remove' && c.bucket === 'work-photos');
    rec('⑧ 1년 지난 완료 사진: 로그인 때 그 파일만 지우고 이력에 "사진 삭제 · 완료 사진 1"(1년이 안 된 분실물 사진은 그대로)', rm.length === 1 && rm[0].paths.length === 1 && rm[0].paths[0] === `SEOCHO/t/${tid}-1.jpg` && f.wfiles.includes('SEOCHO/l/lnew000001.jpg') && ev.length === 1 && ev[0].to === '완료 사진 1' && /1년/.test(ev[0].note || ''), `지움 ${rm.map(c => c.paths.length).join(',') || 0} · 이력 ${ev.length}줄 ${ev[0] ? ev[0].to + ' · ' + ev[0].note : ''}`);
    // 결정 111: 분실물 사진은 분실물 기록을 볼 수 있는 사람 모두가 본다 — 다른 부서(키핑) 사람에게도 [📷 사진 보기]
    //   (키핑 · 시설 일반 직원의 단순 화면에는 분실물 목록이 없다 — 그쪽은 객실 이력에서 보게 되며 사진 보관함 PR ③에서 확인한다)
    await go(page, 'rooms'); await page.waitForTimeout(500);
    await page.locator('[data-duty="start"][data-dutyb="main"]').first().click().catch(() => {}); await page.waitForTimeout(900); await noDlg(page);   // 키핑은 근무 동을 골라야 화면이 열린다
    await go(page, 'rooms'); await page.click('#view [data-ak="lost"]').catch(() => {}); await page.waitForTimeout(600);   // 2026-12-17 분실물은 보관함 「분실물」
    const hkRow = await page.evaluate(() => { const r = [...document.querySelectorAll('.srow')].find(x => x.textContent.includes('시험 지갑')); return r ? { view: !!r.querySelector('[data-phview]'), del: !!r.querySelector('[data-phdel]'), t: r.innerText.replace(/\s+/g, ' ').trim() } : null; });
    rec('⑦-3 다른 부서(키핑 부서장)도 분실물 사진을 봄(결정 111) · 부서장이라 [사진 지우기]도 있음(결정 112)', !!hkRow && hkRow.view && hkRow.del, hkRow ? hkRow.t.slice(0, 100) : '줄 없음');
    const errs = log.filter(x => /^pageerror|^error/.test(x) && !/favicon|net::ERR/.test(x));
    rec('키핑 화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0건');
    await ctx.close();
  }
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n== 업무 사진: ${R.length - fail}/${R.length} 통과 ==`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('시험 중단:', e); process.exit(2); });
