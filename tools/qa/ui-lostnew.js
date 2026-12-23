// 2026-12-09 인스펙 PR ② — 분실물 사진 · 보관 위치 + 프론트 「새 분실물」 · [받았음] (대표 지시 "분실물 등록도 룸메이드가 바로바로 넘길 수 있게", docs/객실점검-인스펙션-설계메모.md 3-4 · 4-3)
//   (2026-12-12 — 룸메이드는 [▶ 시작] → 「청소 기록」 창 안의 인스펙에서 [발견])
//   ① 룸메이드 인스펙 [발견] 줄: 물건(선택) · 보관 위치(기본 = 린넨실 분실물 카트) · 📷 사진 1장(선택) · "신분증 · 카드 앞면은 찍지 마세요" · [등록]
//   ② 사진을 고른 뒤 다른 항목을 눌러도 고른 사진이 남음 → [등록] = 분실물 기록 + 사진 1장(업무 사진 저장 칸 l/<분실물 id>.jpg) · "프론트에 알렸습니다 · ○○에 두세요"
//   ③ 사진 없이 [등록](기본 보관 위치) · 사진을 못 올려도 분실물 기록은 남음
//   ④ 프론트 맨 위 「새 분실물 n건」: 처음 불러온 것은 소리 없이 줄만 · 새로 온 것은 알림 + 진동 · 프론트가 직접 등록한 것은 세지 않음
//   ⑤ [받았음] 1번 = 받은 사람 · 시각 기록(상태 보관 그대로) + 한 줄 안내 · [보기] = 분실물 카드(꼬리표 「새 분실물」) · 보관 위치 고침 · 받았음 취소
//   ⑥ 키핑 화면에는 줄 · [받았음] 없음 · 영문 화면에 한글이 남지 않음 · 휴대폰 가로 넘침 없음
//   시험 자료 · 항목은 지어낸 값("가짜 …"). 로컬 저장 + 서버 규칙 흉내(guard-shim) + 사진 저장 흉내 — 실제 서버 · 실제 계정은 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const tap = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(280); };
const lostOf = page => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).map(([k, x]) => Object.assign({ id: k }, x)));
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
// 사진 저장 흉내(ui-workphoto와 같은 모양): 업무 사진 저장 칸에 올린 파일 이름을 모은다. fail = true면 올리기 실패
const fakeSt = page => page.evaluate(() => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const F = window.__fakeSt = { files: {}, fail: false };
  const api = bucket => ({
    async upload(path, blob) { if (F.fail) return { data: null, error: { message: 'Failed to fetch' } }; if (F.files[path]) return { data: null, error: { message: 'The resource already exists' } }; F.files[path] = { bucket, size: blob.size }; return { data: { path }, error: null }; },
    async download() { return { data: new Blob(['x'], { type: 'image/jpeg' }), error: null } },
    async list() { return { data: [], error: null }; }, async remove() { return { data: [], error: null }; }
  });
  window.OPS.SB = { from: () => q, storage: { from: api } };
});
const files = page => page.evaluate(() => Object.keys(window.__fakeSt.files).filter(k => window.__fakeSt.files[k].bucket === 'work-photos'));
const photo = async page => Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); for (let i = 0; i < 120; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% ${30 + i % 40}%)`; x.fillRect((i * 97) % 1600, (i * 61) % 1200, 300, 220); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
const dlgRow = (page, id) => page.evaluate(id => { const r = document.querySelector(`#dlg [data-iprow="${id}"]`); if (!r) return null; const sel = r.querySelector('[data-inspplace]'), l = r.querySelector('.ipl');
  return { tail: l ? l.textContent.replace(/\s+/g, ' ').trim() : '', note: !!r.querySelector('[data-inspnote]'), place: sel ? sel.value : null, places: sel ? [...sel.options].map(o => o.textContent) : [], photo: !!r.querySelector('#ipPhotoIn'), img: !!r.querySelector('.fsphs img'), warn: (r.querySelector('.fsphn') || {}).textContent || '', reg: !!r.querySelector('[data-insplost]') }; }, id);
const bar = page => page.evaluate(() => { const c = document.querySelector('[data-obfold="lost"][aria-expanded="false"]'); if (c) c.click();   // 결정 473: 카드 대신 띠 칩 「새 분실물 n ▾」 → 누르면 펼침
  const b = document.querySelector('.lostbar'); if (!b) return null;
  return { head: (b.querySelector('.lbh b') || {}).textContent || '', go: !!b.querySelector('[data-lostgo]'), rows: [...b.querySelectorAll('.lbr')].map(r => ({ t: r.textContent.replace(/\s+/g, ' ').trim(), id: (r.querySelector('[data-lostseen]') || { dataset: {} }).dataset.lostseen || '' })), h: [...b.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
const hangul = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return ['(없음)']; const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n], option').forEach(x => x.remove()); return (c.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 5); }, sel);
const PASTE = ['가짜 이전 손님 물건 유무 (청소 전일 때만 확인)', '가짜 두고 간 물건 확인', '가짜 손님 물건 서랍 확인', '가짜 수건 채움'].join('\n');

(async () => {
  const b = await chromium.launch();
  // ⓪ 키핑(전체 화면)에서 기준표 저장 · 방 준비
  const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '')), stay: Object.keys(r).filter(k => r[k].stay && !/퇴실/.test(r[k].stay)) }; }, D);
  const ms = info.stay.filter(x => x.startsWith('main-')), mo = info.out.filter(x => x.startsWith('main-')), [O1] = mo, no = id => id.split('-')[1];
  // 2026-12-19 대표 지시 "인스펙은 퇴실 정비만" — 인스펙 [발견] 시험은 퇴실 방(퇴실 처리 끝난 방)으로, 재실 방은 인스펙 칸이 없음을 확인
  await prep(page, [...ms.slice(0, 6).map(id => ['FO', 'request', id, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }]), ...mo.slice(0, 6).map(id => ['FO', 'checkout', id])]);
  const cfg = await page.evaluate(async ([paste, D]) => { const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(paste)).cfg; c = H.zoneFrom(c, c.items[0].id, '현관'); const doc = H.forSave(c, null, { on: true }, D), ck = H.check(doc);
    await window.OPS.Store.set('linenCfg', H.DOC, doc); return { ok: ck.ok, why: ck.why || '', items: doc.items.map(x => ({ id: x.id, t: x.t, to: x.to, when: x.when })) }; }, [PASTE, D]);
  const iid = {}; cfg.items.forEach(x => { iid[x.t] = x.id; });
  rec('⓪ 시험 자료: 기준표 4항목(분실물 3 · 키핑 1, 첫 항목은 청소 시작 때) · 본관 재실 방 · 퇴실 처리한 퇴실 방', cfg.ok && cfg.items.filter(x => x.to === 'lost').length === 3 && cfg.items[0].when === 'pre' && ms.length >= 1 && mo.length >= 3, JSON.stringify(cfg.items.map(x => [x.to, x.when])) + ' ' + cfg.why);
  const data0 = await page.evaluate(() => { const o = {}; ['roomSvc', 'linenCfg', 'property', 'tasks'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });

  // ① 룸메이드 단순 화면(휴대폰) — 퇴실 방 [▶ 시작] → 「청소 기록」 창의 ② 인스펙
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00' });
  const P = mb.page;
  await P.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }, data0);
  await P.reload(); await P.waitForTimeout(900);
  const pk = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await P.waitForTimeout(500); }
  await closeDlg(P);
  const all = P.locator('[data-fsall="1"]'); if (await all.count()) { await all.first().click(); await P.waitForTimeout(500); }
  await fakeSt(P);
  // ⓪-1 재실 방: [▶ 시작] → 「청소 기록」 창에 인스펙 · 분실물 [발견] 칸이 없음(2026-12-19 인스펙은 퇴실 정비만)
  const [SS] = await P.evaluate(ids => ids.filter(id => document.querySelector(`[data-fsrow="${id}"] .fsgo[data-svc="start"]`)), ms.slice(0, 6));
  if (SS) { await tap(P, `[data-fsrow="${SS}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(600); }
  const stayDlg = await P.evaluate(() => ({ open: document.getElementById('dlg').open, insp: document.querySelectorAll('#dlg [data-inspa], #dlg .wkin, #dlg [data-insplost]').length, ln: !!document.querySelector('#dlg .wkln') }));
  rec('⓪-1 재실 방 「청소 기록」 창: 수건 · 린넨만 — 인스펙 · 분실물 [발견] 칸 없음', !!SS && stayDlg.open && stayDlg.ln && stayDlg.insp === 0, JSON.stringify(stayDlg));
  await closeDlg(P); await P.waitForTimeout(300);
  const [S1, S2] = await P.evaluate(ids => ids.filter(id => document.querySelector(`[data-fsrow="${id}"] .fsgo[data-svc="start"]`)), mo.slice(1, 6));   // 퇴실 방 [▶ 시작] → 「청소 기록」(① 수건 · 린넨 → ② 인스펙)
  const A = (k, t) => `[data-inspa="${k}.${iid[t]}"]`, L2 = '가짜 두고 간 물건 확인', L3 = '가짜 손님 물건 서랍 확인';
  await tap(P, `[data-fsrow="${S1}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(600);
  await tap(P, A('bad', L2));
  let r = await dlgRow(P, iid[L2]);
  rec('①-1 [발견] → 등록 칸: 물건(선택) · 보관 위치(기본 = 린넨실 분실물 카트, 5곳) · 📷 사진 1장(선택) · [등록]', r && r.note && r.place === '린넨실 분실물 카트' && r.places.length === 5 && r.photo && r.reg, JSON.stringify(r).slice(0, 220));
  rec('①-2 사진 칸에 "신분증 · 카드 앞면은 찍지 마세요" 한 줄(결정 111)', r && /신분증 · 카드 앞면은 찍지 마세요/.test(r.warn), r && T(r.warn));
  await tap(P, A('bad', L3));
  const r3 = await dlgRow(P, iid[L3]);
  rec('①-3 [발견]이 두 줄이면 사진 칸은 아직 등록하지 않은 첫 줄에만(한 번에 하나) · 둘째 줄은 물건 · 보관 위치 · [등록]', (await P.evaluate(() => document.querySelectorAll('#dlg #ipPhotoIn').length)) === 1 && r3 && !r3.photo && r3.note && r3.place === '린넨실 분실물 카트' && r3.reg, JSON.stringify(r3).slice(0, 160));
  const hts = await P.evaluate(() => [...document.querySelectorAll('#dlg .ipl select, #dlg .ipl .btn, #dlg .ipl .fsphb')].map(x => Math.round(x.getBoundingClientRect().height)));
  rec('①-4 휴대폰: 등록 칸의 단추 · 고르기 칸 높이 44px 이상 · 가로 넘침 없음', Math.min(...hts) >= 44 && !(await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `가장 낮은 것 ${Math.min(...hts)}px`);

  // ② 물건 · 보관 위치 · 사진 → 다른 항목을 눌러도 남음 → [등록]
  const png = await photo(P);
  await P.fill(`[data-inspnote="${iid[L2]}"]`, '가짜 지갑'); await P.selectOption(`[data-inspplace="${iid[L2]}"]`, '본관 프론트');
  await P.setInputFiles('#ipPhotoIn', { name: 'photo.png', mimeType: 'image/png', buffer: png }); await P.waitForSelector('#dlg .fsphs img', { state: 'attached', timeout: 8000 }).catch(() => {}); await P.waitForTimeout(300);
  await tap(P, A('ok', '가짜 수건 채움'));
  r = await dlgRow(P, iid[L2]);
  rec('②-1 사진을 고른 뒤 다른 항목을 눌러도 고른 사진 · 물건 · 보관 위치가 남음', r && r.img && r.place === '본관 프론트' && (await P.inputValue(`[data-inspnote="${iid[L2]}"]`)) === '가짜 지갑', JSON.stringify(r).slice(0, 160));
  await tap(P, `[data-insplost="${iid[L2]}"]`); await P.waitForTimeout(700);
  let lost = await lostOf(P), x1 = lost.find(x => x.item === '가짜 지갑'), fl = await files(P);
  r = await dlgRow(P, iid[L2]);
  rec('②-2 [등록] → 분실물 기록(객실 · 발견자 · 고른 보관 위치 · 상태 보관) + 사진 1장(l/<분실물 id>.jpg · 누가 · 언제)', !!x1 && x1.roomId === S1 && x1.place === '본관 프론트' && x1.status === '보관' && x1.role === 'HK' && x1.photo === true && !!x1.photoAt && !x1.seen && fl.length === 1 && fl[0].endsWith('/l/' + x1.id + '.jpg'), JSON.stringify(x1 || {}).slice(0, 200) + ' ' + fl.join());
  rec('②-3 누른 뒤 한 줄: "✓ 분실물 기록 · 프론트에 알렸습니다 · 본관 프론트에 두세요 · 사진 1장 붙임"', r && /✓ 분실물 기록 · 프론트에 알렸습니다 · 본관 프론트에 두세요 · 사진 1장 붙임/.test(r.tail) && !r.reg, r && r.tail);
  const r3b = await dlgRow(P, iid[L3]);
  rec('②-4 첫 줄을 등록하면 사진 칸이 다음 [발견] 줄로 옮겨 감(앞에서 고른 사진은 따라가지 않음)', r3b && r3b.photo && !r3b.img, JSON.stringify(r3b).slice(0, 160));

  // ③ 사진 없이 [등록](기본 위치) · 사진 올리기 실패
  await tap(P, `[data-insplost="${iid[L3]}"]`); await P.waitForTimeout(500);
  lost = await lostOf(P); const x2 = lost.find(x => x.roomId === S1 && x.id !== x1.id); r = await dlgRow(P, iid[L3]);
  rec('③-1 사진 · 물건 없이 [등록] 1번 → 기록(물건 = "분실물 발견(물건 확인 필요)" · 린넨실 분실물 카트 · 사진 없음) · 안내에 사진 글 없음', !!x2 && /물건 확인 필요/.test(x2.item) && x2.place === '린넨실 분실물 카트' && x2.photo === false && /린넨실 분실물 카트에 두세요/.test(r.tail) && !/사진/.test(r.tail) && (await files(P)).length === 1, JSON.stringify(x2 || {}).slice(0, 160) + ' · ' + (r && r.tail));
  await tap(P, '[data-workend]'); await P.waitForTimeout(600); await closeDlg(P);
  await tap(P, `[data-fsrow="${S2}"] .fsgo[data-svc="start"]`); await P.waitForTimeout(600);
  await tap(P, A('bad', L2)); await P.fill(`[data-inspnote="${iid[L2]}"]`, '가짜 충전기');
  await P.setInputFiles('#ipPhotoIn', { name: 'photo.png', mimeType: 'image/png', buffer: png }); await P.waitForSelector('#dlg .fsphs img', { state: 'attached', timeout: 8000 }).catch(() => {}); await P.waitForTimeout(300);
  await P.evaluate(() => { window.__fakeSt.fail = true; });
  await tap(P, `[data-insplost="${iid[L2]}"]`); await P.waitForTimeout(700);
  lost = await lostOf(P); const x3 = lost.find(x => x.item === '가짜 충전기'); r = await dlgRow(P, iid[L2]);
  rec('③-2 사진을 못 올려도 분실물 기록은 남음(사진 없음) · "사진은 올리지 못했습니다"', !!x3 && x3.roomId === S2 && x3.photo === false && /분실물 기록/.test(r.tail) && /사진은 올리지 못했습니다/.test(r.tail), JSON.stringify(x3 || {}).slice(0, 140) + ' · ' + (r && r.tail));
  await P.evaluate(() => { window.__fakeSt.fail = false; });
  await closeDlg(P); await P.waitForTimeout(300);
  rec('③-3 창을 닫으면 화면 위에 사진 [다시 올리기] 줄', await P.evaluate(() => !!document.querySelector('#fsView [data-phretry]')), T(await P.evaluate(() => (document.querySelector('#fsView .phbar, #fsView [data-phretry]') || {}).textContent || '')));
  // ③-3b 재실 중 분실물은 [⚠ 문제 알리기] → 「👜 분실물 발견」으로 등록(인스펙이 없어도 같은 기록)
  await tap(P, '#fsView [data-fsopen="rep"]'); await P.waitForTimeout(400);
  await P.selectOption('#fsRoom', SS); await P.fill('#fsMemo', '가짜 모자');
  await tap(P, '#dlg [data-fssend="lost"]'); await P.waitForTimeout(700);
  lost = await lostOf(P); const x4 = lost.find(x => x.item === '가짜 모자'); const t4 = await toastT(P);
  rec('③-3b 재실 방 분실물: [⚠ 문제 알리기] → 「👜 분실물 발견」 1번 → 분실물 기록(그 방 · 린넨실 분실물 카트) + "프론트에 알렸습니다"', !!x4 && x4.roomId === SS && x4.place === '린넨실 분실물 카트' && x4.status === '보관' && /프론트에 알렸습니다/.test(t4), JSON.stringify(x4 || {}).slice(0, 140) + ' · ' + t4);
  await P.evaluate(id => localStorage.setItem('opsFrame:v1:lostFound', JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).filter(([k]) => k !== id)))), x4 && x4.id);   // 아래 프론트 시험(3건 · 4건)은 인스펙 [발견] 3건 기준이라 이 한 건은 지운다
  // 영문 화면: 등록 칸에 한글이 남지 않는다(항목 글 제외)
  await P.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await P.reload(); await P.waitForTimeout(900); await closeDlg(P);
  const all2 = P.locator('[data-fsall="1"]'); if (await all2.count()) { await all2.first().click(); await P.waitForTimeout(500); }
  await tap(P, `[data-work="${S2}"]`); await P.waitForTimeout(500);
  if (!(await P.evaluate(id => !!document.querySelector(`#dlg [data-iprow="${id}"]`), iid[L3]))) { const z = P.locator('#dlg [data-inspz]').first(); if (await z.count()) { await z.click(); await P.waitForTimeout(300); } }
  await tap(P, A('bad', L3)); await P.waitForTimeout(300);
  const hg = await hangul(P, '#dlg .ipzb');
  rec('③-4 영문 화면: 등록 칸(등록한 줄 · 새 줄)에 한글이 남지 않음(항목 글 · 고르기 칸 제외)', hg.length === 0, hg.join(' | '));
  const opt = await P.evaluate(id => { const s = document.querySelector(`#dlg [data-inspplace="${id}"]`); return s ? { v: s.value, t: [...s.options].map(o => o.textContent.trim()) } : null; }, iid[L3]);
  rec('③-5 영문 화면: 보관 위치는 영어로 보이고 저장 값은 한글 그대로', opt && opt.v === '린넨실 분실물 카트' && opt.t.every(t => !/[가-힣]/.test(t)), JSON.stringify(opt));
  await closeDlg(P);
  rec('③-6 룸메이드 화면: 오류 없음', errs(mb.log).length === 0, errs(mb.log).slice(0, 2).join(' | '));
  const lostJson = await P.evaluate(() => localStorage.getItem('opsFrame:v1:lostFound') || '{}');

  // ④ 프론트(전체 화면): 처음 불러온 것은 소리 없이 줄만
  const fo = await open(b, { role: 'fo', time: D + 'T14:30:00+09:00' });
  const F = fo.page;
  await F.evaluate(([d, lf]) => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrame:v1:lostFound', lf); }, [data0, lostJson]);
  await F.reload(); await F.waitForTimeout(900);
  const fpk = F.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await fpk.count()) { await fpk.click(); await F.waitForTimeout(500); }
  await closeDlg(F);
  await F.evaluate(() => { window.__vib = []; try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.__vib.push(p); return true; } }); } catch (e) {} });
  let B = await bar(F), t0 = await toastT(F);
  rec('④-1 프론트 맨 위 「👜 새 분실물 3건」 + [보기] · 방마다 한 줄(호수 · 물건 · 보관 위치 · 📷 · 등록한 사람) + [받았음]', B && /새 분실물 3건/.test(B.head) && B.go && B.rows.length === 3 && B.rows.every(x => x.id && /받았음/.test(x.t)) && B.rows.some(x => x.t.includes(no(S1)) && /가짜 지갑/.test(x.t) && /본관 프론트/.test(x.t) && /📷/.test(x.t) && /오본관|키핑/.test(x.t)), JSON.stringify(B).slice(0, 300));
  rec('④-2 처음 불러온 것은 알림 · 진동 없이 줄만', !/새 분실물/.test(t0) && (await F.evaluate(() => window.__vib.length)) === 0, t0 || '(알림 없음)');
  // 새로 온 것(키핑이 등록) → 알림 + 진동 · 프론트가 직접 등록한 것은 세지 않음
  await F.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'HK'; await window.OPS.Desk.addLost({ roomId: id, b: 'main', no: id.split('-')[1], building: '본관', item: '가짜 우산', place: '린넨실 분실물 카트', date: D }, { role: 'HK', name: '박하나', uid: 'u-c' }); window.__guardRole = g || ''; }, [D, O1]);
  await F.waitForTimeout(500);
  B = await bar(F); t0 = await toastT(F);
  rec('④-3 키핑이 새로 등록 → 알림 "새 분실물: … 가짜 우산 · 린넨실 분실물 카트" + 진동 · 줄은 4건(3줄 + "외 1건")', /새 분실물: .*가짜 우산 · 린넨실 분실물 카트/.test(t0) && (await F.evaluate(() => window.__vib.length)) === 1 && /새 분실물 4건/.test(B.head) && B.rows.length === 4 && /외 1건/.test(B.rows[3].t) && /가짜 우산/.test(B.rows[0].t), `${t0} · ${B && B.head}`);
  await F.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'FO'; await window.OPS.Desk.addLost({ roomId: id, b: 'main', no: id.split('-')[1], building: '본관', item: '가짜 프론트 접수 반지', place: '본관 프론트', date: D }, { role: 'FO', name: '이프론', uid: 'u-f' }); window.__guardRole = g || ''; }, [D, O1]);
  await F.waitForTimeout(500);
  B = await bar(F);
  rec('④-4 프론트가 직접 등록한 분실물은 「새 분실물」에 세지 않음 · 진동도 없음', /새 분실물 4건/.test(B.head) && (await F.evaluate(() => window.__vib.length)) === 1, B && B.head);
  rec('④-5 줄의 단추 높이 44px 이상 · 가로 넘침 없음', Math.min(...B.h) >= 44 && !(await F.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `가장 낮은 단추 ${Math.min(...B.h)}px`);

  // ⑤ [받았음] · [보기] · 보관 위치 고침 · 받았음 취소
  const first = B.rows[0].id;
  await tap(F, `.lostbar [data-lostseen="${first}"]`); await F.waitForTimeout(500);
  lost = await lostOf(F); let y = lost.find(x => x.id === first); B = await bar(F); t0 = await toastT(F);
  rec('⑤-1 [받았음] 1번 → 받은 사람 · 시각 기록 · 상태는 보관 그대로 · 끝난 날(updatedAt) 안 생김', y && y.seen && y.seen.at > 0 && y.seen.role === 'FO' && !!y.seen.by && y.status === '보관' && !y.updatedAt, JSON.stringify(y && y.seen));
  rec('⑤-2 누른 뒤 한 줄: "✓ … 분실물 받았습니다 · 보관 위치 … · 남은 새 분실물 3건" · 줄은 3건', /✓ .*분실물 받았습니다 · 보관 위치 린넨실 분실물 카트 · 남은 새 분실물 3건/.test(t0) && /새 분실물 3건/.test(B.head) && B.rows.length === 3, `${t0} · ${B.head}`);
  await tap(F, '.lostbar [data-lostgo]'); await F.waitForTimeout(600);
  const card = () => F.evaluate(() => { const c = document.getElementById('lostCard'); if (!c) return null; const top = c.getBoundingClientRect().top;
    return { top: Math.round(top), rows: [...c.querySelectorAll('.srow')].map(r => ({ t: r.textContent.replace(/\s+/g, ' ').trim(), nw: !!r.querySelector('.chip.wait'), seen: (r.querySelector('[data-lostseen]') || { dataset: {} }).dataset.lostseen || '', un: (r.querySelector('[data-lostunseen]') || { dataset: {} }).dataset.lostunseen || '', place: (r.querySelector('[data-lostplace]') || {}).value || '', pid: (r.querySelector('[data-lostplace]') || { dataset: {} }).dataset.lostplace || '' })) }; });
  let C = await card();
  rec('⑤-3 [보기] → 분실물 카드로 이동 · 새 분실물 3줄에 꼬리표 「새 분실물」 + [받았음](줄 순서는 전과 같이 최근 것부터) · 받은 줄에는 "받음 ○○" + [받았음 취소]', C && C.top < 500 && C.rows.length === 5 && C.rows.filter(x => x.nw && x.seen).length === 3 && C.rows.filter(x => !x.nw).every(x => !x.seen) && C.rows.some(x => x.un === first && /받음 /.test(x.t)) && /가짜 프론트 접수 반지/.test(C.rows[0].t), JSON.stringify(C && C.rows.map(x => [x.nw, !!x.seen, !!x.un])));
  const tgt = C.rows.find(x => /가짜 충전기/.test(x.t));
  await F.selectOption(`[data-lostplace="${tgt.pid}"]`, '신관 프론트'); await F.waitForTimeout(500);
  lost = await lostOf(F); y = lost.find(x => x.id === tgt.pid); t0 = await toastT(F);
  rec('⑤-4 보관 위치가 다르면 그 자리에서 고침 → 기록 + 누가 · 전 위치 · 한 줄 안내(상태 이력 log는 그대로)', y && y.place === '신관 프론트' && y.placeFix && y.placeFix.from === '린넨실 분실물 카트' && y.placeFix.role === 'FO' && (y.log || []).length === 0 && /분실물 보관 위치: 신관 프론트/.test(t0), JSON.stringify(y && [y.place, y.placeFix]) + ' ' + t0);
  for (const x of C.rows.filter(x => x.seen)) { await tap(F, `#lostCard [data-lostseen="${x.seen}"]`); await F.waitForTimeout(350); }
  B = await bar(F); C = await card(); t0 = await toastT(F);
  rec('⑤-5 카드에서 남은 것을 모두 [받았음] → 맨 위 줄 사라짐 · 꼬리표 없음 · 마지막 안내에는 "남은" 글 없음 · 누른 줄이 자리를 옮기지 않음', B === null && C.rows.every(x => !x.nw) && /분실물 받았습니다/.test(t0) && !/남은 새 분실물|옮겨졌습니다/.test(t0), t0);
  await tap(F, `#lostCard [data-lostunseen="${first}"]`); await F.waitForTimeout(500);
  lost = await lostOf(F); y = lost.find(x => x.id === first); t0 = await toastT(F); await F.evaluate(() => document.querySelector('#tabs [data-tab="board"]').click()); await F.waitForTimeout(400); B = await bar(F);   // 결정 473: 칩은 일하는 화면(운영판)에서
  rec('⑤-6 [받았음 취소] → 받은 기록 지움 · 다시 「새 분실물 1건」 · 한 줄 안내', y && !y.seen && B && /새 분실물 1건/.test(B.head) && /받았음을 취소했습니다/.test(t0), `${t0} · ${B && B.head}`);
  // 고객 전달로 끝내면 새 분실물에서 빠진다(받지 않았어도)
  await F.evaluate(async id => { const x = (await window.OPS.Store.get('lostFound', id)); await window.OPS.Desk.setLost(Object.assign({ id }, x), '고객 전달', { role: 'FO', name: '이프론', uid: 'u-f' }); }, first);
  await F.waitForTimeout(500);
  rec('⑤-7 [고객 전달]로 끝낸 분실물은 「새 분실물」에서 빠짐', (await bar(F)) === null, '');
  // 영문 화면
  await F.evaluate(async id => { await window.OPS.Desk.setLost(Object.assign({ id }, await window.OPS.Store.get('lostFound', id)), '보관', { role: 'FO', name: '이프론', uid: 'u-f' }); }, first);
  await F.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await F.reload(); await F.waitForTimeout(900); await closeDlg(F);
  await bar(F); const hb = (await hangul(F, '.lostbar')).concat(await hangul(F, '#openbar .obf'));
  rec('⑤-8 영문 화면: 「새 분실물」 줄에 한글이 남지 않음(호수 · 물건 글 · 사람 이름 제외)', (await bar(F)) !== null && hb.filter(t => !/오본관|박하나|본관|신관/.test(t)).length === 0, hb.join(' | '));
  rec('⑤-9 프론트 화면: 오류 없음 · 서버 규칙 흉내 거절 0건', errs(fo.log).length === 0 && (await F.evaluate(() => (window.__guardViol || []).length)) === 0, errs(fo.log).slice(0, 2).join(' | '));

  // ⑥ 키핑 전체 화면: 줄 없음 · 카드에 꼬리표는 보이되 [받았음] · 보관 위치 고르기 없음 / 프론트 휴대폰: 가로 넘침 없음
  const lf2 = await F.evaluate(() => localStorage.getItem('opsFrame:v1:lostFound'));
  await page.evaluate(lf => localStorage.setItem('opsFrame:v1:lostFound', lf), lf2); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'rooms'); await page.click('#view [data-ak="lost"]'); await page.waitForTimeout(500);   // 2026-12-17 분실물은 보관함 「분실물」
  const hkv = await page.evaluate(() => { const c = document.getElementById('lostCard'); return { bar: !!document.querySelector('.lostbar'), chip: c ? [...c.querySelectorAll('.chip.wait')].map(x => x.textContent.trim()) : null, seen: c ? c.querySelectorAll('[data-lostseen], [data-lostplace], [data-lostunseen]').length : -1, got: c ? (c.textContent.match(/받음 /g) || []).length : -1 }; });
  rec('⑥-1 키핑 화면: 맨 위 줄 없음 · 분실물 카드에 꼬리표 「프론트 받기 전」 1개 · 받은 것은 "받음 ○○"(보낸 쪽이 받았는지 봄) · [받았음] · 보관 위치 고르기 없음', !hkv.bar && hkv.chip && hkv.chip.join() === '프론트 받기 전' && hkv.seen === 0 && hkv.got === 3, JSON.stringify(hkv));
  const fm = await open(b, { role: 'fo', mobile: true, time: D + 'T15:00:00+09:00' });
  await fm.page.evaluate(([d, lf]) => { for (const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('opsFrame:v1:lostFound', lf); }, [data0, lostJson]);
  await fm.page.reload(); await fm.page.waitForTimeout(900);
  const mpk = fm.page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await mpk.count()) { await mpk.click(); await fm.page.waitForTimeout(500); }
  await closeDlg(fm.page);
  const mB = await bar(fm.page);
  rec('⑥-2 프론트 휴대폰: 「새 분실물 3건」 줄 · 단추 44px 이상 · 가로 넘침 없음', mB && /새 분실물 3건/.test(mB.head) && Math.min(...mB.h) >= 44 && !(await fm.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), mB && `${mB.head} · ${Math.min(...mB.h)}px`);
  rec('⑥-3 키핑 전체 화면 · 프론트 휴대폰: 오류 없음', errs(log).length === 0 && errs(fm.log).length === 0, errs(log).concat(errs(fm.log)).slice(0, 2).join(' | '));

  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n결과: ${pass}/${R.length} ${pass === R.length ? '통과' : '실패'}`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
