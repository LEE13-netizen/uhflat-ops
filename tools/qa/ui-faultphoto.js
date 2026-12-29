// 2026-12-07 고장 신고 사진 1장 (대표 결정 ② · DB 규칙 0038 · docs/현장직원-단순화면-설계.md 6-1 · js/app.js ph*)
//   ① [문제 알리기] 창에만 사진 칸(도움 창에는 없음) · 안내 문구 · 48px
//   ② 사진을 붙이지 않으면 전과 같이 그림 1번에 보냄(사진 기록 없음)
//   ③ 사진을 고르면 긴 변 1280px JPEG · 1MB 이하로 줄여 "지점/업무 id.jpg"로 올림(덮어쓰기 없음) + 이력 "사진 첨부" · [빼기]
//   ④ 같은 방 · 같은 내용이 열려 있으면 새로 만들지 않고, 사진이 없던 업무에만 사진을 붙임
//   ⑤ 분실물에는 사진을 붙이지 않음
//   ⑥ 올리기에 실패해도 업무는 보내지고, [다시 올리기] 줄이 남음
//   ⑦ 볼 사람: 시설 · 부서장급은 [사진 보기], 다른 부서 일반 직원은 볼 수 없다는 안내만 · 1년 지나면 "지워졌습니다"
//   ⑧ 1년 지난 파일 지우기: 기기마다 하루 1번, 1년 지난 것만
//      지운 것도 업무 이력에 "사진 삭제" 한 줄(2026-12-08 대표 지시 "모든걸 반영하고 기록"): 1년 자동 · SYSTEM OWNER 직접. 이력 저장 실패 → 다음에 다시 남김 · 같은 파일은 한 줄
//   ⑨ 영문 화면에 한글이 남지 않음 · 360px 넘침 없음
//   저장 칸(Storage)은 시험 안에서 대역으로 둔다 — 서버 규칙(누가 읽고 지우나)은 시험 DB에서 따로 확인한다. 이름은 지어낸 것
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const ROSTER = [['u-c', '박하나', 'HK'], ['u-h', '오본관', 'HK'], ['u-m', '최시설', 'FM'], ['u-f', '이프론', 'FO']];
// 로그인 대역 + 저장 칸 대역(올리기 · 내려받기 · 목록 · 지우기를 그대로 받아 적는다)
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const F = window.__fakeSt = window.__fakeSt || { files: {}, calls: [], fail: false };
  const api = bucket => ({
    async upload(path, blob, opt) { F.calls.push({ op: 'upload', bucket, path, type: opt && opt.contentType, upsert: opt && opt.upsert, size: blob.size });
      if (F.fail) return { data: null, error: { message: 'Failed to fetch' } };
      if (F.files[path]) return { data: null, error: { message: 'The resource already exists' } };
      F.files[path] = { blob, bucket, created_at: new Date(Date.now()).toISOString() }; return { data: { path }, error: null }; },
    async download(path) { F.calls.push({ op: 'download', bucket, path }); const f = F.files[path]; return f && f.bucket === bucket ? { data: f.blob, error: null } : { data: null, error: { message: 'Object not found' } }; },
    async list(folder) { F.calls.push({ op: 'list', bucket, path: folder }); return { data: Object.keys(F.files).filter(k => F.files[k].bucket === bucket && k.startsWith(folder + '/') && !k.slice(folder.length + 1).includes('/')).map(k => ({ name: k.slice(folder.length + 1), created_at: F.files[k].created_at })), error: null }; },   // 실제 저장 칸처럼: 그 저장 칸 · 그 폴더 바로 아래 파일만
    async remove(paths) { F.calls.push({ op: 'remove', bucket, paths: paths.slice() }); paths.forEach(p => { if (F.files[p] && F.files[p].bucket === bucket) delete F.files[p]; }); return { data: paths.map(name => ({ name })), error: null }; }
  });
  window.OPS.SB = { from: () => q, storage: { from: api } };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept || 'HK'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]).then(() => paint(page));
const zc = page => page.evaluate(() => { const v = window.OPS.PhotoView, on = v.on(); v.close(); return on; });   // 2026-12-29(605): [사진 보기]는 전체 화면 보기로 바로 열린다 → 열렸는지 보고 닫는다
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([id, v]) => Object.assign({ id }, v)), c);
const toastT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const fake = page => page.evaluate(() => { const F = window.__fakeSt, of = b => Object.keys(F.files).filter(k => F.files[k].bucket === b); return { files: of('fault-photos'), wfiles: of('work-photos'), calls: F.calls.slice() }; });   // files = 고장 신고 사진(0038) · wfiles = 업무 사진(0049)
const phEv = async (page, id) => (await col(page, 'taskEvents')).filter(e => e.action === '사진 첨부' && (!id || e.taskId === id));
// 큰 사진(3000×2000 PNG)을 화면 안에서 만들어 사진 칸에 넣는다(실제 휴대폰 사진 대신)
const bigPhoto = async page => Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); for (let i = 0; i < 300; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% ${30 + i % 40}%)`; x.fillRect((i * 97) % 3000, (i * 61) % 2000, 420, 310); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
const pick = async (page, buf) => { await page.setInputFiles('#fsPhoto', { name: 'photo.png', mimeType: 'image/png', buffer: buf }); await page.waitForTimeout(300);
  await page.waitForFunction(() => /✓ 사진 1장/.test((document.getElementById('fsPhS') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {}); };   // 2026-12-18: 고정 900ms 대신 사진 줄이기가 끝날 때까지(최대 6초) — 느린 기기 · CI에서 흔들리던 자리
const hangul = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return ['(없음)']; const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return (c.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 5); }, sel);

(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && k.startsWith('main-')).sort(); }, D);
  const [A, B, C, E] = info, no = id => id.split('-')[1];
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page);
  await page.evaluate(async ([D, ids]) => { const S = window.OPS.Svc, w = { role: 'HK', name: '오본관', uid: 'u-h' }; window.__guardRole = 'HK';
    for (const id of ids) { const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null; await S.setAsg(D, id, cur, w, '박하나', 'u-c'); } window.__guardRole = ''; }, [D, [A, B, C, E]]);
  await paint(page); await noDlg(page);
  await page.locator('#fsAsgChg [data-fsasgok]').click().catch(() => {}); await page.waitForTimeout(300);
  const png = await bigPhoto(page);

  // ---- ① 사진 칸은 [문제 알리기]에만
  await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(400);
  const helpHas = await page.locator('#dlg #fsPhoto').count();
  await page.evaluate(() => document.getElementById('dlg').close());
  await page.locator(`[data-fsrow="${A}"]`).click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  const box = await page.evaluate(() => { const l = document.querySelector('#dlg .fsphb'), n = document.querySelector('#dlg .fsphn'), i = document.getElementById('fsPhoto'); return { h: l ? Math.round(l.getBoundingClientRect().height) : 0, t: l ? l.textContent.trim() : '', note: n ? n.textContent.replace(/\s+/g, ' ').trim() : '', accept: i ? i.accept : '', n: document.querySelectorAll('#dlg [data-fssend]').length, over: document.documentElement.scrollWidth - innerWidth }; });
  rec('①-1 [문제 알리기] 창에 사진 칸 1개("📷 사진 1장(선택)" · 48px 이상) · [도움] 창에는 없음 · 그림 6칸 그대로', box.h >= 48 && /사진 1장\(선택\)/.test(box.t) && helpHas === 0 && box.n === 6 && box.accept === 'image/*' && box.over <= 0, JSON.stringify({ h: box.h, t: box.t, 도움: helpHas, 그림: box.n }));
  rec('①-2 안내 문구: 손님 얼굴 · 문서 · 도어락 화면을 찍지 않기 + 1년 뒤 자동으로 지워짐(2026-12-09 결정 106: 분실물에도 붙으므로 "고장을 알릴 때만"은 뺌)', /손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요/.test(box.note) && /사진은 1년 뒤 자동으로 지워집니다/.test(box.note) && !/고장을 알릴 때만/.test(box.note), box.note);

  // ---- ② 사진 없이: 전과 같이 그림 1번
  await page.selectOption('#fsRoom', A); await page.locator('[data-fssend="water"]').click(); await page.waitForTimeout(800);
  let tasks = await col(page, 'tasks'); const t0 = tasks.find(t => t.title === `${no(A)} 물·배관`);
  let f = await fake(page);
  rec('② 사진을 고르지 않으면 그림 1번에 시설 수리 업무(전과 같음) · 올리기 0 · 사진 기록 0', !!t0 && t0.kind === 'repair' && t0.toDept === 'FM' && /시설에 알렸습니다$/.test(await toastT(page)) && !f.calls.some(c => c.op === 'upload') && (await phEv(page)).length === 0, await toastT(page));

  // ---- ③ 사진 1장
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  await page.selectOption('#fsRoom', B); await pick(page, png);
  const pv = await page.evaluate(() => { const s = document.getElementById('fsPhS'); return { t: s ? s.textContent.replace(/\s+/g, ' ').trim() : '', img: !!(s && s.querySelector('img')), drop: s && s.querySelector('[data-phdrop]') ? Math.round(s.querySelector('[data-phdrop]').getBoundingClientRect().height) : 0 }; });
  const hl = await page.evaluate(() => { const g = document.querySelector('#dlg .fsgrid'), on = e => /\b2px\b/.test(getComputedStyle(e).boxShadow);   // 2px 테두리(옅은 그림자를 강조로 잘못 세지 않게)
    return { cls: g.classList.contains('hasph'), fault: [...g.querySelectorAll('button:not([data-fssend="lost"])')].filter(on).length, lost: on(g.querySelector('[data-fssend="lost"]')), lostOp: +getComputedStyle(g.querySelector('[data-fssend="lost"]')).opacity }; });
  rec('③-1 사진을 고르면 그 자리에 작은 그림 + "✓ 사진 1장" + [빼기](44px 이상)', pv.img && /✓ 사진 1장/.test(pv.t) && /빼기/.test(pv.t) && pv.drop >= 44, JSON.stringify(pv));
  const hl2 = async () => page.evaluate(() => document.querySelector('#dlg .fsgrid').classList.contains('hasph'));
  rec('③-1b 사진을 고른 상태: 그림 6칸 모두 강조(2026-12-09 결정 106: 분실물에도 사진이 붙음 — 흐리게 하지 않음) + "↓ 그림을 누르면 사진과 함께 보냅니다"', hl.cls && hl.fault === 5 && hl.lost && hl.lostOp === 1 && /↓ 그림을 누르면 사진과 함께 보냅니다/.test(pv.t), JSON.stringify(hl));
  await page.locator('#dlg [data-phdrop]').click(); await page.waitForTimeout(300);
  const pv2 = await page.evaluate(() => document.getElementById('fsPhS').textContent.trim());
  const hlOff = !(await hl2());
  await pick(page, png);
  rec('③-2 [빼기] → 사진 없음으로 돌아감(강조도 꺼짐) · 다시 고를 수 있음', pv2 === '' && hlOff && /✓ 사진 1장/.test(await page.evaluate(() => document.getElementById('fsPhS').textContent)), `빼기 뒤 "${pv2}"`);
  await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(1500);
  tasks = await col(page, 'tasks'); const t1 = tasks.find(t => t.title === `${no(B)} 전기·조명`); const toast1 = await toastT(page);
  f = await fake(page); const up = f.calls.filter(c => c.op === 'upload');
  const meta = t1 ? await page.evaluate(async path => { const x = window.__fakeSt.files[path]; if (!x) return null; const bm = await createImageBitmap(x.blob); return { type: x.blob.type, size: x.blob.size, w: bm.width, h: bm.height }; }, 'SEOCHO/' + t1.id + '.jpg') : null;
  rec('③-3 그림 1번 → 업무 보냄 + 사진 올림: 저장 칸 fault-photos · 이름 "지점/업무 id.jpg" · 덮어쓰기 없음(upsert false)', !!t1 && up.length === 1 && up[0].bucket === 'fault-photos' && up[0].path === 'SEOCHO/' + t1.id + '.jpg' && up[0].type === 'image/jpeg' && up[0].upsert === false, JSON.stringify(up[0] || {}));
  rec('③-4 올린 파일: JPEG · 긴 변 1280px(3000×2000 → 1280×853) · 1MB 이하', !!meta && meta.type === 'image/jpeg' && meta.w === 1280 && meta.h === 853 && meta.size <= 1000000, JSON.stringify(meta));
  const ev1 = t1 ? await phEv(page, t1.id) : [];
  rec('③-5 이력에 "사진 첨부"(누가 · 언제) 1줄 · 한 줄 안내 "… 시설에 알렸습니다 · 사진 1장"', ev1.length === 1 && ev1[0].by === '박하나' && ev1[0].note === '사진 1장' && /시설에 알렸습니다 · 사진 1장$/.test(toast1), `${ev1.length}줄 · ${toast1}`);

  // ---- ④ 같은 방 · 같은 내용
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  await page.selectOption('#fsRoom', B); await pick(page, png); await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(1000);
  tasks = await col(page, 'tasks'); f = await fake(page);
  rec('④-1 사진이 이미 있는 열린 업무: 새로 만들지 않고 사진도 다시 올리지 않음("이미 알렸습니다")', tasks.filter(t => t.title === `${no(B)} 전기·조명`).length === 1 && f.calls.filter(c => c.op === 'upload').length === 1 && /이미 알렸습니다$/.test(await toastT(page)), await toastT(page));
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  await page.selectOption('#fsRoom', A); await pick(page, png); await page.locator('[data-fssend="water"]').click(); await page.waitForTimeout(1500);
  tasks = await col(page, 'tasks'); f = await fake(page);
  rec('④-2 사진이 없던 열린 업무에는 그 업무에 사진을 붙임(업무는 그대로 1건)', tasks.filter(t => t.title === `${no(A)} 물·배관`).length === 1 && f.files.includes('SEOCHO/' + t0.id + '.jpg') && (await phEv(page, t0.id)).length === 1 && /이미 알렸습니다 · 사진을 붙였습니다$/.test(await toastT(page)), await toastT(page));

  // ---- ⑤ 분실물에도 붙는다(2026-12-09 결정 106 · 0049) — 고장 신고 사진 저장 칸에는 올리지 않고 업무 사진 저장 칸의 l/<분실물 id>.jpg
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  await page.selectOption('#fsRoom', C); await pick(page, png); await page.locator('#fsMemo').fill('검정 우산'); await page.locator('[data-fssend="lost"]').click(); await page.waitForTimeout(900);
  f = await fake(page); const lost = await col(page, 'lostFound');
  const lup = f.calls.filter(c => c.op === 'upload' && c.bucket === 'work-photos');
  rec('⑤ 분실물 발견 + 사진: 기록이 남고(photo = true · 누가 · 언제) 사진은 업무 사진 저장 칸의 l/<분실물 id>.jpg로 1번 · 고장 사진 저장 칸 올리기는 그대로 2번 · 업무 이력 "사진 첨부"는 그대로 2줄 · "사진 1장 붙임"', lost.length === 1 && lost[0].item === '검정 우산' && lost[0].photo === true && lost[0].photoAt > 0 && lost[0].photoBy === '박하나' && lup.length === 1 && lup[0].path === 'SEOCHO/l/' + lost[0].id + '.jpg' && lup[0].upsert === false && f.wfiles.length === 1 && f.calls.filter(c => c.op === 'upload' && c.bucket === 'fault-photos').length === 2 && (await phEv(page)).length === 2 && /분실물 기록 · .*사진 1장 붙임/.test(await toastT(page)), await toastT(page) + ' · ' + JSON.stringify(lup.map(c => c.path)));

  // ---- ⑥ 올리기 실패 → 업무는 보내지고 다시 올리기 줄
  await page.evaluate(() => { window.__fakeSt.fail = true; });
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
  await page.selectOption('#fsRoom', E); await pick(page, png); await page.locator('[data-fssend="air"]').click(); await page.waitForTimeout(1500);
  tasks = await col(page, 'tasks'); const t2 = tasks.find(t => t.title === `${no(E)} 냉난방`); const toast2 = await toastT(page);
  const bar = await page.evaluate(() => { const x = document.querySelector('#fsView .phbar'); return x ? { t: x.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(Math.min(...[...x.querySelectorAll('button')].map(e => e.getBoundingClientRect().height))) } : null; });
  rec('⑥-1 사진 올리기에 실패해도 업무는 보내짐 + 안내 "사진은 올리지 못했습니다" + 줄 [다시 올리기] [사진 없이 두기](44px 이상)', !!t2 && t2.status === '접수' && /사진은 올리지 못했습니다$/.test(toast2) && !!bar && /사진을 올리지 못했습니다. 업무는 보냈습니다/.test(bar.t) && /다시 올리기/.test(bar.t) && /사진 없이 두기/.test(bar.t) && bar.h >= 44 && (await phEv(page, t2.id)).length === 0, `${toast2} · ${bar ? bar.t : '줄 없음'}`);
  await page.evaluate(() => { window.__fakeSt.fail = false; });
  await page.locator('#fsView [data-phretry="1"]').click(); await page.waitForTimeout(1200);
  f = await fake(page);
  rec('⑥-2 [다시 올리기] 1번 → 같은 업무에 올라가고 이력 1줄 · 줄 사라짐', f.files.includes('SEOCHO/' + t2.id + '.jpg') && (await phEv(page, t2.id)).length === 1 && !(await page.locator('#fsView .phbar').count()) && /사진을 올렸습니다/.test(await toastT(page)), await toastT(page));

  // ---- ⑦ 볼 사람
  await page.evaluate(() => { window.OPS.Auth = null; location.hash = '#fm'; }); await page.waitForTimeout(300);   // 부서 바꾸기: 로그인 대역을 잠시 비워야 다른 부서 화면으로 넘어간다
  await login(page, { uid: 'u-m', name: '최시설', title: '시설 기사', dept: 'FM' }); await noDlg(page);
  const fmRow = page.locator('#fsView .fsrow', { hasText: `${no(B)}` }).filter({ hasText: '전기·조명' });
  const fmBtn = fmRow.locator('[data-phview]');
  const fb = await fmBtn.count() ? await fmBtn.evaluate(e => ({ t: e.textContent.trim(), h: Math.round(e.getBoundingClientRect().height) })) : null;
  await fmBtn.click().catch(() => {}); await page.waitForTimeout(900);
  const dv = await page.evaluate(() => { const d = document.getElementById('dlg'), z = document.getElementById('phZoom'), i = z && z.querySelector('img'); return { open: !!(z && z.open), img: !!i && !i.hidden, w: i ? i.naturalWidth : 0, t: z ? z.innerText.replace(/\s+/g, ' ').trim().slice(0, 60) : '' }; }); await zc(page);
  f = await fake(page);
  rec('⑦-1 시설 직원: 사진이 있는 줄에 [📷 사진](44px 이상) → 1번에 사진이 열림(내려받기 1번)', !!fb && /사진/.test(fb.t) && fb.h >= 44 && dv.open && dv.img && dv.w === 1280 && f.calls.filter(c => c.op === 'download').length === 1, `${JSON.stringify(fb)} · ${JSON.stringify(dv)}`);
  await noDlg(page);
  const noBtn = await page.locator('#fsView .fsrow', { hasText: '로비' }).locator('[data-phview]').count(), rowsPh = await page.locator('#fsView [data-phview]').count();
  rec('⑦-2 사진이 없는 업무 줄에는 단추가 없음(사진 있는 업무 3건에만)', noBtn === 0 && rowsPh === 3, `사진 단추 ${rowsPh}개`);
  // 전체 화면(업무 창): 프론트 일반 직원은 볼 수 없다는 안내만, 키핑 부서장은 [사진 보기]
  const openTask = async id => { await page.evaluate(id => { const el = document.querySelector(`[data-open="${id}"], [data-id="${id}"]`); if (el) el.click(); }, id); await page.waitForTimeout(600); return page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? { t: (d.querySelector('.phv') || { innerText: '' }).innerText.replace(/\s+/g, ' ').trim(), btn: !!d.querySelector('.phv [data-phview]') } : null; }); };
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.evaluate(() => { window.OPS.Auth = null; location.hash = '#fo'; }); await page.waitForTimeout(300);   // 부서 바꾸기: 로그인 대역을 잠시 비워야 다른 부서 화면으로 넘어간다
  await login(page, { uid: 'u-f', name: '이프론', title: '프론트', dept: 'FO' }); await noDlg(page);
  //   프론트 업무 목록에는 키핑 → 시설 업무가 나오지 않는다 → 객실 카드를 열어 그 방의 수리 업무를 누른다(프론트가 실제로 보는 길)
  await page.locator('[data-bfset="c-defect"]').first().click(); await page.waitForTimeout(700);
  await page.locator(`[data-room="${B}"]`).first().click(); await page.waitForTimeout(700);
  const foV = await openTask(t1.id);
  rec('⑦-3 다른 부서 일반 직원(프론트): 업무 창에 "사진 1장 · 올린 사람 · 시설 · 부서장급만 볼 수 있습니다" · 보기 단추 없음', !!foV && /올린 사람 · 시설 · 부서장급만 볼 수 있습니다/.test(foV.t) && !foV.btn, JSON.stringify(foV));
  await noDlg(page);
  await page.evaluate(() => { window.OPS.Auth = null; location.hash = '#hk'; }); await page.waitForTimeout(300);   // 부서 바꾸기: 로그인 대역을 잠시 비워야 다른 부서 화면으로 넘어간다
  await login(page, { uid: 'u-h', name: '오본관', title: '키핑 부서장', dept: 'HK', role: 'dept_admin', head: true }); await noDlg(page);
  await page.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await page.waitForTimeout(600);
  const hdV = await openTask(t1.id);
  await page.locator('#dlg .phv [data-phview]').click().catch(() => {}); await page.waitForTimeout(900);
  const hdZ = await zc(page); const hdImg = await page.evaluate(() => { const i = document.querySelector('#dlg .phimg img'); return i ? i.naturalWidth : 0; });
  rec('⑦-4 부서장: 업무 창에 [📷 사진 보기] + 올린 사람 → 누르면 전체 화면 보기 + 그 자리에 사진', hdZ && !!hdV && hdV.btn && /박하나/.test(hdV.t) && hdImg === 1280, `${JSON.stringify(hdV)} · 그림 ${hdImg}px`);
  // 2026-12-27: 사진을 연 채로 화면이 다시 그려져도(다른 직원의 일 · 예약표 연결 줄) 사진이 사라지지 않는다. 받는 중에 다시 그려져도 새 자리에 들어간다
  const redraw = async () => { await paint(page); await page.waitForTimeout(400); return page.evaluate(() => { const i = document.querySelector('#dlg .phimg img'); return i ? i.naturalWidth : 0; }); };
  const hdKeep = await redraw();
  rec('⑦-4c 사진을 연 채로 화면을 다시 그려도 사진이 그대로', hdKeep === 1280, `그림 ${hdKeep}px`);
  // 쓰던 글 · 커서 · 창 스크롤도 그대로(다시 그릴 때마다 댓글 칸의 커서가 빠지면 한글이 끊긴다)
  await page.setViewportSize({ width: 390, height: 420 }); await page.waitForTimeout(200);
  await page.evaluate(() => { const c = document.getElementById('cmtText'); c.focus(); c.value = '부품 기다리는 중'; c.setSelectionRange(2, 2); });
  const at = () => page.evaluate(() => { const c = document.getElementById('cmtText'), d = document.getElementById('dlg'), b = document.getElementById('dlgBody'); return { v: c && c.value, foc: document.activeElement === c, car: c && c.selectionStart, y: Math.round(Math.max(d.scrollTop, b.scrollTop)), max: Math.round(Math.max(d.scrollHeight - d.clientHeight, b.scrollHeight - b.clientHeight)) }; });
  await page.evaluate(() => { [document.getElementById('dlg'), document.getElementById('dlgBody')].forEach(x => { x.scrollTop = 120; }); });
  const w0 = await at(); await paint(page); await page.waitForTimeout(400); const w1 = await at();
  rec('⑦-4d 댓글을 쓰던 중 화면을 다시 그려도 글 · 커서 · 창 스크롤이 그대로', w0.max > 0 && w1.v === '부품 기다리는 중' && w1.foc && w1.car === 2 && Math.abs(w1.y - w0.y) <= 2, JSON.stringify([w0, w1]));
  await page.setViewportSize({ width: 1366, height: 900 });
  await noDlg(page);
  // 91일 지남(옛 기준 90일을 넘김): 아직 볼 수 있어야 한다(2026-12-08 결정 84 — 1년)
  const setAt = (id, days) => page.evaluate(async ([id, days]) => { const k = 'opsFrame:v1:taskEvents', all = JSON.parse(localStorage.getItem(k) || '{}'); const e = Object.entries(all).find(([, v]) => v.action === '사진 첨부' && v.taskId === id); window.__guardRole = 'MG'; await window.OPS.Store.update('taskEvents', e[0], { at: Date.now() - days * 864e5 }); window.__guardRole = ''; }, [id, days]);
  await setAt(t1.id, 91); await page.waitForTimeout(600);
  const midV = await openTask(t1.id);
  rec('⑦-4b 91일 된 사진(옛 기준 90일 지남): 아직 [📷 사진 보기]가 보임 · "지워졌습니다" 아님', !!midV && midV.btn && !/지워졌습니다/.test(midV.t), JSON.stringify(midV));
  await noDlg(page);
  // 1년 지남: 이력 시각을 366일 전으로 돌려 본다(서버가 읽기를 끊는 것은 시험 DB에서 확인)
  await page.evaluate(async id => { const k = 'opsFrame:v1:taskEvents', all = JSON.parse(localStorage.getItem(k) || '{}'); const e = Object.entries(all).find(([, v]) => v.action === '사진 첨부' && v.taskId === id); window.__guardRole = 'MG'; await window.OPS.Store.update('taskEvents', e[0], { at: Date.now() - 366 * 864e5 }); window.__guardRole = ''; }, t1.id);
  await page.waitForTimeout(600);
  const oldV = await openTask(t1.id);
  rec('⑦-5 1년이 지난 사진: "사진은 1년이 지나 지워졌습니다" · 보기 단추 없음(부서장도)', !!oldV && /사진은 1년이 지나 지워졌습니다/.test(oldV.t) && !oldV.btn, JSON.stringify(oldV));
  await noDlg(page);

  // ---- ⑧ 1년 지난 파일 지우기
  await page.evaluate(([a, b]) => { const F = window.__fakeSt, old = new Date(Date.now() - 366 * 864e5).toISOString(), edge = new Date(Date.now() - 364 * 864e5).toISOString(); F.files['SEOCHO/' + a + '.jpg'].created_at = old; F.files['SEOCHO/' + b + '.jpg'].created_at = edge; F.calls.length = 0; localStorage.removeItem('opsFrameUi:phPurge'); }, [t1.id, t0.id]);
  await page.evaluate(() => window.__phPurge()); await page.waitForTimeout(300);
  f = await fake(page); const rm = f.calls.filter(c => c.op === 'remove');
  rec('⑧-1 지우기: 지점 폴더 목록 1번 → 1년 지난 파일 1개만 지움(364일 된 파일 · 새 파일은 그대로)', f.calls.filter(c => c.op === 'list' && c.bucket === 'fault-photos').length === 1 && rm.length === 1 && rm[0].paths.length === 1 && rm[0].paths[0] === 'SEOCHO/' + t1.id + '.jpg' && f.files.length === 2 && f.files.includes('SEOCHO/' + t0.id + '.jpg'), `지움 ${JSON.stringify(rm.map(c => c.paths))} · 남은 파일 ${f.files.length}`);
  await page.evaluate(() => { window.__fakeSt.calls.length = 0; }); await page.evaluate(() => window.__phPurge()); await page.waitForTimeout(200);
  f = await fake(page);
  rec('⑧-2 같은 날 같은 기기에서는 다시 돌지 않음(하루 1번)', f.calls.length === 0, `호출 ${f.calls.length}`);
  // ---- ⑧-3~ 지운 것도 업무 이력에 남는다(taskEvents "사진 삭제" — 0039 감사 기록 대상)
  const delEv = async id => (await col(page, 'taskEvents')).filter(e => e.action === '사진 삭제' && (!id || e.taskId === id));
  let dlv = await delEv();
  rec('⑧-3 1년 지나 지운 파일의 업무 이력에 "사진 삭제 · 1년 지나 자동 삭제" 한 줄(지우지 않은 업무에는 없음)', dlv.length === 1 && dlv[0].taskId === t1.id && dlv[0].note === '1년 지나 자동 삭제' && /^phdel_/.test(dlv[0].id), JSON.stringify(dlv.map(e => [e.taskId === t1.id, e.note, e.by])));
  const again = await page.evaluate(async ([tid, eid]) => { const k = eid.split('_').pop(); return window.OPS.Core.photoDelNote(tid, { role: 'HK', name: '오본관', uid: 'u-h' }, '1년 지나 자동 삭제', k); }, [t1.id, dlv[0] ? dlv[0].id : 'x_0']);
  dlv = await delEv(t1.id);
  rec('⑧-4 같은 파일은 한 줄만(다른 기기가 같이 지워도 겹치지 않음 — 정해진 id)', again === false && dlv.length === 1, `다시 남기기 ${again} · 줄 ${dlv.length}`);
  //   이력 저장 실패: 파일은 지워지고, 못 남긴 것은 기기에 적어 두었다가 다음에 다시 남긴다
  f = await fake(page); const third = f.files.map(p => p.replace(/^SEOCHO\//, '').replace(/\.jpg$/, '')).find(id => id !== t0.id);
  await page.evaluate(id => { const F = window.__fakeSt; F.files['SEOCHO/' + id + '.jpg'].created_at = new Date(Date.now() - 370 * 864e5).toISOString(); F.calls.length = 0; localStorage.removeItem('opsFrameUi:phPurge'); window.__pdn = window.OPS.Core.photoDelNote; window.OPS.Core.photoDelNote = async () => { throw new Error('저장 실패(시험)'); }; }, third);
  await page.evaluate(() => window.__phPurge()); await page.waitForTimeout(300);
  f = await fake(page); let q1 = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrameUi:phDelQ') || '[]'));
  const failOk = !f.files.includes('SEOCHO/' + third + '.jpg') && (await delEv(third)).length === 0 && q1.length === 1 && q1[0].id === third;
  await page.evaluate(() => { window.OPS.Core.photoDelNote = window.__pdn; window.__fakeSt.calls.length = 0; }); await page.evaluate(() => window.__phPurge()); await page.waitForTimeout(300);
  f = await fake(page); q1 = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrameUi:phDelQ') || '[]')); dlv = await delEv(third);
  rec('⑧-5 이력 저장이 실패해도 파일은 지워짐 → 못 남긴 것은 다음에 다시 남김(저장 칸은 다시 건드리지 않음)', failOk && dlv.length === 1 && dlv[0].note === '1년 지나 자동 삭제' && q1.length === 0 && f.calls.length === 0, `실패 때 ${failOk} · 뒤에 줄 ${dlv.length} · 남은 대기 ${q1.length} · 저장 칸 호출 ${f.calls.length}`);
  //   직접 지우기 = SYSTEM OWNER만(서버 규칙 0038과 같은 범위). 부서장에게는 단추가 없다
  await openTask(t0.id); const hdDel = await page.locator('#dlg .phv [data-phdel]').count(); await noDlg(page);
  await page.evaluate(() => { window.OPS.Auth.owner = true; }); await paint(page); await noDlg(page);
  await openTask(t0.id); const owDel = await page.locator('#dlg .phv [data-phdel]').count();
  await page.locator('#dlg .phv [data-phdel]').click().catch(() => {}); await page.waitForTimeout(900);
  const asked = log.filter(x => /^dialog: /.test(x)).pop() || '';   // 확인 창은 ui-common이 받아 적고 [확인]을 누른다
  const delToast = await toastT(page); await noDlg(page);
  f = await fake(page); dlv = await delEv(t0.id); const afterV = await openTask(t0.id); await noDlg(page);
  rec('⑧-6 [사진 지우기]는 SYSTEM OWNER에게만 → 확인 1번 → 파일 지움 + 이력 "사진 삭제 · 직접 삭제" + "사진은 지워졌습니다"(보기 단추 없음)', hdDel === 0 && owDel === 1 && /지울까요/.test(asked) && !f.files.includes('SEOCHO/' + t0.id + '.jpg') && dlv.length === 1 && dlv[0].note === '직접 삭제' && !!afterV && /사진은 지워졌습니다/.test(afterV.t) && !afterV.btn && /사진을 지웠습니다/.test(delToast), `부서장 단추 ${hdDel} · OWNER 단추 ${owDel} · 줄 ${JSON.stringify(dlv.map(e => e.note))} · ${JSON.stringify(afterV)} · ${delToast}`);
  await page.evaluate(() => { window.OPS.Auth.owner = false; });
  // ---- ⑨ 영문 · 360px (룸메이드 화면)
  //   (맨 끝에 둔다: 영문 → 한국어로 돌아갈 때 화면을 새로 읽어 저장 칸 대역이 사라진다)
  await page.evaluate(() => { window.OPS.Auth = null; location.hash = '#hk'; }); await page.waitForTimeout(300);   // 부서 바꾸기: 로그인 대역을 잠시 비워야 다른 부서 화면으로 넘어간다
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
  await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(200);
  await page.locator('[data-fslang]').click(); await page.waitForTimeout(700);
  await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400); await pick(page, png);
  const ko = await hangul(page, '#dlgBody'), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), enT = await page.evaluate(() => document.querySelector('#dlg .fsphoto').textContent.replace(/\s+/g, ' ').trim());
  rec('⑨ 영문 화면: 사진 칸 · 안내에 한글이 남지 않음 · 360px 넘침 없음', ko.length === 0 && over <= 0 && /1 photo \(optional\)/.test(enT) && /after 1 year/.test(enT), ko.length ? '남은 한글: ' + ko.join(' | ') : enT.slice(0, 150));
  const errs = log.filter(x => /^pageerror|^error/.test(x) && !/favicon|net::ERR/.test(x));
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0건');
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n== 고장 신고 사진: ${R.length - fail}/${R.length} 통과 ==`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('시험 중단:', e); process.exit(2); });
