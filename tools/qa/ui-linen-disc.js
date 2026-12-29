// 2026-12-09 린넨 폐기 장부 화면(설계 docs/키핑-린넨세탁-고도화-설계.md 2장 · DB 규칙 0042 linen_log) — 시험판은 이 기기 저장 + 서버 규칙 흉내
//   ① 키핑(시험판 = 부서장 권한): 재고 화면 「폐기」 · [폐기 적기] → 품목 · 수량 · 사유(글 입력 0) → 저장 = 자기 확인까지(합계에 바로)
//   ② 키핑 일반 계정: 적기만 · 확인 단추 없음 · 내 기록만 보임 · 확인 전 [취소] 가능 · 단순 화면 아래 [🗑 폐기 적기]
//   ③ 프론트 책임 계정: "폐기 확인 대기 n건" · [모두 확인] 1번 → 이번 달 합계 · [돌려보내기] + 사유 → 적은 직원에게 "돌려보냄: 사유"
//   ④ 프론트 일반 계정: 카드 없음 · 서버 규칙 흉내가 확인을 거절
//   ⑤ 24시간 넘은 대기 = 붉은 줄 · 키핑 부서장 "다음 할 일"에 "폐기 확인 대기"
//   ⑦ 폐기 사진(DB 규칙 0055 · 결정 41 · 51 · 84): 적기 창 ④ 사진(선택) · 안내 문구 · 칩을 눌러도 고른 사진 유지 · 저장 → "사진 1장 붙임" · 줄에 [📷 사진 보기] / 사진 없이 적은 줄 = "사진 없음"
//   자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const toastT = p => p.locator('#opsToast.on').textContent().catch(() => '');
const card = p => p.evaluate(() => { const c = document.getElementById('lgCard'); if (!c) return null; c.querySelectorAll('details').forEach(d => { d.open = true; });
  return { t: c.textContent.replace(/\s+/g, ' ').trim(), newBtn: !!c.querySelector('[data-lgnew="1"]'), all: (c.querySelector('[data-lgall]') || {}).textContent || '', backs: c.querySelectorAll('[data-lgback]').length, voids: c.querySelectorAll('[data-lgvoid]').length, late: c.querySelectorAll('.lgrow.late').length }; });
const logRows = p => p.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenLog') || '[]'));
// 시험에서는 로그인 대신 OPS.Auth를 바꿔 끼운다 → 실제 로그인처럼 화면을 다시 그리게 저장 하나를 흘린다(ui-linen-spike와 같은 방식)
const auth = async (p, o) => { await p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); }, o);
  await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await p.waitForTimeout(400); await closeDlg(p); };
const reload = async (p, tab) => { await p.reload(); await p.waitForTimeout(900); await closeDlg(p); if (tab) { await go(p, tab); await p.waitForTimeout(700); } };
const mineT = p => p.evaluate(() => { const m = document.querySelector('.lgmine'); if (!m) return null; m.open = true; return { t: m.textContent.replace(/\s+/g, ' ').trim(), voids: m.querySelectorAll('[data-lgvoid]').length }; });
async function write(p, item, qty, why) {
  await closeDlg(p);
  const nb = p.locator('#lgCard [data-lgnew], .fsbar [data-lgnew]').first(); await nb.waitFor({ timeout: 5000 }); await nb.click(); await p.waitForTimeout(300);
  await p.locator(`#dlg [data-lgi="${item}"]`).click();
  for (let i = 1; i < qty; i++) await p.locator('#dlg [data-lgq="1"]').click();
  await p.locator(`#dlg [data-lgw="${why}"]`).click();
  await p.locator('#dlg [data-lgsave]').click(); await p.waitForTimeout(500);
}
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  await reload(page, 'desk');
  let c = await card(page);
  rec('①-1 재고 화면에 「폐기 · 오염 · 분실 (폐수건 · 찢어진 커버)」 카드 · 적기 단추', c && /폐기 · 오염 · 분실 \(폐수건 · 찢어진 커버\)/.test(c.t) && c.newBtn, c && c.t.slice(0, 120));
  await page.locator('#lgCard [data-lgnew="1"]').click(); await page.waitForTimeout(300);
  const dg = await page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, inputs: d.querySelectorAll('input:not([type=file]), textarea').length, save: (d.querySelector('[data-lgsave]') || {}).textContent, dis: (d.querySelector('[data-lgsave]') || {}).disabled, chipsH: [...d.querySelectorAll('.lgchip')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
  rec('①-2 적기 창: 글 입력 칸 0 · 품목 · 사유 단추 44px 이상 · 고르기 전 [저장] 막힘("품목을 고르세요")', dg.open && dg.inputs === 0 && dg.chipsH.every(h => h >= 44) && dg.dis && /품목을 고르세요/.test(dg.save), JSON.stringify(dg));
  await closeDlg(page);
  await write(page, 'large', 2, 'torn');
  let L = await logRows(page), tt = await toastT(page); c = await card(page);
  rec('①-3 시험판 키핑(부서장 권한): 저장 = 폐기 + 자기 확인 2줄 · 이번 달 합계 "바스 타월 2"', L.length === 2 && L[0].kind === 'discard' && L[0].qty === 2 && L[0].why === 'torn' && L[1].kind === 'ok' && L[1].ref === L[0].id && /바스 타월 2/.test(c.t) && /확인했습니다/.test(tt), `${L.map(r => r.kind).join(',')} · ${tt}`);

  // ①-4 CSV(결정 85 · 86): 기간 칩 → [CSV 내려받기] · 사유 글(메모 본문) 칸 없음
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('#lgCard [data-csvgo="disc"]')]);
  let csv = []; if (dl) csv = require('fs').readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
  rec('①-4 폐기 CSV: 머리줄 + 1줄(바스 타월 · 2 · 찢어짐 · 확인) · 파일 이름 UHC_linen-discard · 메모 칸 없음', csv.length === 2 && /"품목"/.test(csv[0]) && !/메모|note/.test(csv[0]) && /"바스 타월","2","찢어짐","확인"/.test(csv[1]) && /^UHC_linen-discard_/.test(dl ? dl.suggestedFilename() : ''), `${dl && dl.suggestedFilename()} · ${csv.join(' | ').slice(0, 220)}`);
  // ② 키핑 일반 계정(단순 화면이 열림)
  await auth(page, { dept: 'HK', uid: 'u-hk1', name: '룸메이드1' }); await go(page, 'svc'); await page.waitForTimeout(600); await closeDlg(page);
  await write(page, 'small', 1, 'stain'); await write(page, 'dc', 1, 'dirty');
  L = await logRows(page); tt = await toastT(page);
  rec('②-1 키핑 일반: 적기만(확인 줄 없음) · 누른 뒤 한 줄 "… 폐기를 적었습니다. 부서장이 확인하면 반영됩니다."', L.length === 4 && L.slice(2).every(r => r.kind === 'discard' && r.by_uid === 'u-hk1') && /부서장이 확인하면 반영됩니다/.test(tt), tt);
  let m = await mineT(page);
  rec('②-2 키핑 일반: 확인 단추 없음 · "내가 적은 폐기 · 오염 · 분실 확인 대기 2" · 확인 전 [취소] 2개(남의 기록 · 부서장 확인 줄은 안 보임)', m && /내가 적은 폐기 · 오염 · 분실 확인 대기 2/.test(m.t) && m.voids === 2 && !(await page.$('[data-lgall]')), m && m.t.slice(0, 200));
  // 확인 창(confirm)은 ui-common이 받아들인다
  await page.locator('.lgmine [data-lgvoid]').first().click(); await page.waitForTimeout(500);
  L = await logRows(page);
  rec('②-3 확인 전 내 기록 [취소] → 지우지 않고 "취소" 줄 추가', L.length === 5 && L[4].kind === 'void', L.map(r => r.kind).join(','));
  const fake = await page.evaluate(async () => { const id = JSON.parse(localStorage.getItem('opsFrame:v1:linenLog'))[2].id; try { await window.OPS.LinenLedger.api({ uid: 'u-hk1', dept: 'HK', personal: true }).add({ b: 'main', kind: 'ok', ref: id }); return 'saved'; } catch (e) { return e.message; } });
  rec('②-4 키핑 일반이 확인을 보내면 규칙 흉내가 거절', /부서장 · 프론트 책임 매니저 · OWNER/.test(fake), fake);
  // 단순 화면 단추
  const mb = await open(b, { role: 'hk', mobile: true, time: D + 'T14:00:00+09:00', keep: ctx });
  await mb.page.evaluate(() => localStorage.setItem('opsFrameUi:fieldSimpleTest', '1')); await mb.page.reload(); await mb.page.waitForTimeout(900);
  const pk = mb.page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await mb.page.waitForTimeout(500); }
  await closeDlg(mb.page);
  const fsb = await mb.page.evaluate(() => { const x = document.querySelector('.fsbar [data-lgnew]'); return x ? { t: x.textContent.trim(), h: Math.round(x.getBoundingClientRect().height), over: document.documentElement.scrollWidth > innerWidth + 1 } : null; });
  rec('②-5 단순 화면(휴대폰) 아래 [🗑 폐기 · 오염 · 분실](여는 창과 같은 낱말) · 44px 이상 · 가로 넘침 없음', fsb && /폐기 · 오염 · 분실/.test(fsb.t) && fsb.h >= 44 && !fsb.over, JSON.stringify(fsb));
  // 넓은 글꼴 = 기기마다 글자 폭이 달라 글자 사이를 1px 벌려 흉내(2026-12-22 GitHub 글꼴에서 영어 360px 세 줄 → 마지막 내용 13px 가림)
  for (const wide of [0, 1, 2]) for (const lang of ['ko', 'en']) for (const w of [360, 390]) {
    await mb.page.setViewportSize({ width: w, height: 780 }); await mb.page.evaluate(l => localStorage.setItem('opsFrameUi:lang', l), lang); await mb.page.reload(); await mb.page.waitForTimeout(900); await closeDlg(mb.page);
    if (wide) { await mb.page.addStyleTag({ content: wide === 1 ? '.fsbar button{letter-spacing:1px!important}' : '.fsbar button.fslg{font-size:30px!important}' }); await mb.page.waitForTimeout(150); }
    const br = await mb.page.evaluate(() => { const bar = document.querySelector('.fsbar'), B = [...bar.querySelectorAll('button')]; scrollTo(0, 1e6); const last = [...document.querySelectorAll('#fsView > *')].filter(x => x !== bar && !bar.contains(x) && x.getBoundingClientRect().height).pop();
      return { t: B.map(x => x.textContent.trim()), h: B.map(x => Math.round(x.getBoundingClientRect().height)), rows: new Set(B.map(x => Math.round(x.getBoundingClientRect().top))).size,
        cut: B.filter(x => { const r = document.createRange(); r.selectNodeContents(x); const a = r.getBoundingClientRect(), c = x.getBoundingClientRect(); return a.left < c.left - 1 || a.right > c.right + 1 || a.top < c.top - 1 || a.bottom > c.bottom + 1; }).length, over: document.documentElement.scrollWidth > innerWidth + 1, hid: Math.round(last.getBoundingClientRect().bottom - bar.getBoundingClientRect().top) }; });
    rec(`②-5b ${lang} ${w}px${['', ' 넓은 글꼴', ' 아주 큰 글자'][wide]}: 아래 단추 3개 — 글자 잘림 없음 · 44px 이상 · 넘침 없음 · 마지막 내용이 단추에 안 가림`, br.t.length === 3 && (lang === 'ko' ? /폐기 · 오염 · 분실/ : /Linen issue/).test(br.t[1]) && !br.cut && !br.over && br.h.every(h => h >= 44 && (wide === 2 || h <= 76)) && br.hid <= 0, JSON.stringify(br));
    //SHOT
  }
  await mb.page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'ko'));

  // ③ 프론트 책임 계정(프론트 창)
  const fo = await open(b, { role: 'fo', time: D + 'T15:00:00+09:00', keep: ctx }); const fp = fo.page;
  await closeDlg(fp); await auth(fp, { dept: 'FO', uid: 'u-fol', name: '프론트책임', lead: true, allowed: ['FO'] }); await go(fp, 'desk'); await fp.waitForTimeout(900);
  c = await card(fp);
  rec('③-1 프론트 책임: "폐기 확인 대기 1건" · [모두 확인 (1건)] · [돌려보내기] · 폐기 적기 없음(타지점 불출 적기만 — 책임 매니저 = 재고 관리자)', c && /폐기 확인 대기 1건/.test(c.t) && /모두 확인 \(1건\)/.test(c.all) && c.backs === 1 && !c.newBtn, c && c.t.slice(0, 200));
  await fp.evaluate(() => { window.prompt = () => '사진과 수량이 다름'; });
  await closeDlg(fp); await fp.locator('#lgCard [data-lgback]').click(); await fp.waitForTimeout(600);
  L = await logRows(fp);
  rec('③-2 [돌려보내기] + 사유 → back 줄(사유 남음)', L[L.length - 1].kind === 'back' && L[L.length - 1].note === '사진과 수량이 다름', JSON.stringify(L[L.length - 1]));
  await go(page, 'desk').catch(() => {}); await go(page, 'svc').catch(() => {}); await page.evaluate(() => { const g = window.OPS && 0; }); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await page.bringToFront();   // 다른 창이 앞에 있으면 화면 다시 그리기(requestAnimationFrame)가 멈춘다
  await auth(page, { dept: 'HK', uid: 'u-hk1', name: '룸메이드1' }); await go(page, 'svc'); await page.waitForTimeout(900); await closeDlg(page);
  m = await mineT(page);
  rec('③-3 적은 직원 단순 화면에 "돌려보냄: 사진과 수량이 다름"(펼쳐진 채)', m && /돌려보냄: 사진과 수량이 다름/.test(m.t), m && m.t.slice(0, 260));
  await write(page, 'large', 3, 'foreign');
  await fp.bringToFront(); await fp.reload(); await fp.waitForTimeout(900); await closeDlg(fp); await auth(fp, { dept: 'FO', uid: 'u-fol', name: '프론트책임', lead: true, allowed: ['FO'] }); await go(fp, 'desk'); await fp.waitForTimeout(900);
  await closeDlg(fp); await fp.locator('#lgCard [data-lgall]').click(); await fp.waitForTimeout(700);
  c = await card(fp); tt = await toastT(fp);
  rec('③-4 [모두 확인] 1번 → 대기 0 · 이번 달 합계 바스 타월 5(2 + 3)', c && /확인할 폐기가 없습니다/.test(c.t) && /바스 타월 5/.test(c.t) && /폐기 1건을 확인했습니다/.test(tt), `${tt} / ${c && c.t.slice(0, 160)}`);

  // ④ 프론트 일반
  await auth(fp, { dept: 'FO', uid: 'u-fo', name: '프론트일반', allowed: ['FO'] }); await go(fp, 'board'); await go(fp, 'desk'); await fp.waitForTimeout(700);
  c = await card(fp);
  rec('④ 프론트 일반: 「폐기」 카드 없음', c === null, c ? c.t.slice(0, 80) : '없음');

  // ⑤ 24시간 넘은 대기 · 부서장 다음 할 일
  await page.bringToFront();
  await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenLog')); L.push({ id: 'll-old', b: 'main', kind: 'discard', item: 'small', qty: 1, why: 'dirty', by_uid: 'u-hk2', by_name: '룸메이드2', by_dept: 'HK', at: new Date(Date.now() - 30 * 3600000).toISOString() }); localStorage.setItem('opsFrame:v1:linenLog', JSON.stringify(L)); localStorage.removeItem('opsFrameUi:fieldSimpleTest'); });   // ②-5에서 켠 단순 화면 시험 표시를 끈다(같은 기기 저장)
  await reload(page);   // 계정 없는 시험판 키핑 = 부서장 권한(근무 동 고르기 없이 — 계정 있는 부서장의 동 고르기는 ui-bwork가 본다)
  await go(page, 'desk'); await page.waitForTimeout(900);
  c = await card(page);
  rec('⑤-1 24시간 넘은 확인 대기 = 붉은 줄 · 안내에 "1건은 24시간 넘음"', c && c.late === 1 && /1건은 24시간 넘음/.test(c.t), c ? c.t.slice(0, 160) : await page.evaluate(() => document.getElementById('view').textContent.replace(/\s+/g, ' ').slice(0, 160)));
  await go(page, 'svc'); await page.waitForTimeout(600);
  const nx = await page.evaluate(() => { const n = document.querySelector('.nextc'); if (!n) return ''; n.querySelectorAll('details').forEach(d => { d.open = true; }); return n.textContent.replace(/\s+/g, ' '); });
  rec('⑤-2 키핑(부서장 권한) "다음 할 일"에 "폐기 확인 대기 1건 · 1건은 24시간 넘음"', /폐기 확인 대기 1건 · 1건은 24시간 넘음/.test(nx), nx.slice(-200));
  // ⑥ 48시간 넘게 밀린 확인 → SYSTEM OWNER(시험판 = 관리자 역할) 화면 맨 위 한 줄 · 키핑에게는 그 줄 없음
  await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('opsFrame:v1:linenLog')); L.push({ id: 'll-old2', b: 'main', kind: 'discard', item: 'large', qty: 1, why: 'torn', by_uid: 'u-hk2', by_name: '룸메이드2', by_dept: 'HK', at: new Date(Date.now() - 50 * 3600000).toISOString() }); localStorage.setItem('opsFrame:v1:linenLog', JSON.stringify(L)); });
  const mg = await open(b, { role: 'mg', time: D + 'T16:00:00+09:00', keep: ctx }); await closeDlg(mg.page); await mg.page.waitForTimeout(900);
  const ob = await mg.page.evaluate(() => { const e = document.querySelector('.lgowner'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑥-1 관리자(OWNER): 맨 위 "폐기 확인이 48시간 넘게 밀린 건 1건" · [폐기 보기]', /폐기 확인이 48시간 넘게 밀린 건 1건/.test(ob) && /폐기 보기/.test(ob), ob);
  await page.bringToFront(); await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  rec('⑥-2 키핑: 그 줄 없음(키핑은 다음 할 일 「폐기 확인 대기」로 봄)', !(await page.$('.lgowner')), '');
  // ⑦ 폐기 사진(0055): 시험판은 이 기기에 사진을 둔다(서버 규칙은 tools/qa/sql/0055-*.sql이 본다)
  await go(page, 'desk'); await page.waitForTimeout(700);
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); for (let i = 0; i < 120; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% 50%)`; x.fillRect((i * 97) % 1600, (i * 61) % 1200, 300, 200); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.locator('#lgCard [data-lgnew="1"]').click(); await page.waitForTimeout(300);
  const pd = await page.evaluate(() => { const d = document.getElementById('dlg'); return { inp: !!d.querySelector('#lgPhotoIn[type=file]'), t: d.textContent.replace(/\s+/g, ' ') }; });
  rec('⑦-1 적기 창: ④ 사진(선택 — 없어도 저장됩니다) · 안내 "손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요"', pd.inp && /④ 사진/.test(pd.t) && /없어도 저장됩니다/.test(pd.t) && /손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요/.test(pd.t), pd.t.slice(-160));
  await page.setInputFiles('#lgPhotoIn', { name: 'photo.png', mimeType: 'image/png', buffer: png }); await page.waitForTimeout(900);
  await page.locator('#dlg [data-lgi="pc"]').click(); await page.locator('#dlg [data-lgw="torn"]').click(); await page.waitForTimeout(200);
  const kept = await page.evaluate(() => (document.getElementById('lgPhS') || {}).textContent || '');
  rec('⑦-2 사진 고른 뒤 품목 · 사유를 눌러 창을 다시 그려도 "✓ 사진 1장" 그대로', /사진 1장/.test(kept), kept);
  await page.locator('#dlg [data-lgsave]').click(); await page.waitForTimeout(800);
  tt = await toastT(page);
  const ph = await page.evaluate(() => Object.keys(window.__phLocal || {}).filter(k => /^d:/.test(k)));
  c = await card(page);
  const vb = await page.$$('#lgCard [data-phview^="d:"]');
  rec('⑦-3 저장 → 폐기 먼저 저장 후 사진(d:<폐기 id>) · 알림 "사진 1장 붙임" · 그 줄에 [📷 사진 보기]', ph.length === 1 && /사진 1장 붙임/.test(tt) && vb.length === 1 && /사진 보기/.test(c.t), `${ph.join(',')} · ${tt}`);
  await vb[0].click(); await page.waitForTimeout(700);
  const z7 = await page.evaluate(() => { const v = window.OPS.PhotoView, on = v.on(); v.close(); return on; });   // 605: 전체 화면 보기로 바로 열림
  const img = await page.evaluate(() => { const i = document.querySelector('#lgCard .phimg img'); return i ? i.naturalWidth : 0; });
  rec('⑦-4 [📷 사진 보기] → 전체 화면 보기 + 그 자리에 사진(긴 변 1280px로 줄임)', z7 && img > 0 && img <= 1280, img);
  await write(page, 'small', 1, 'dirty'); c = await card(page);
  rec('⑦-5 사진 없이 적은 폐기 = "사진 없음"(결정 51) · 사진 단추는 여전히 1개', /사진 없음/.test(c.t) && (await page.$$('#lgCard [data-phview^="d:"]')).length === 1, c.t.slice(-200));
  // ⑧ (2026-12-22 결정 463 · DB 규칙 0096) 구분: 오염 · 분실 · 타지점 불출
  const n0 = (await logRows(page)).length, op = async () => { await closeDlg(page); await page.locator('#lgCard [data-lgnew="1"]').click(); await page.waitForTimeout(250); };
  await op();
  const d8 = await page.evaluate(() => { const d = document.getElementById('dlg'), q = s => [...d.querySelectorAll(s)]; return { f: q('[data-lgf]').map(x => x.textContent), on: (d.querySelector('[data-lgf].on') || {}).textContent, items: q('[data-lgi]').length, why: q('[data-lgw]').map(x => x.textContent).join(), h: q('.lgchip').map(x => x.getBoundingClientRect().height) }; });
  rec('⑧-1 적기 창: 구분 폐기 · 오염 · 분실(기본 폐기 — 폐기는 누름 수 그대로) · 품목 8 · 사유 "오염(못 씀)"으로 구분 · 44px 이상', d8.f.join() === '폐기,오염,분실' && d8.on === '폐기' && d8.items === 8 && /오염\(못 씀\)/.test(d8.why) && d8.h.every(h => Math.round(h) >= 44), JSON.stringify(d8).slice(0, 260));
  await page.locator('#dlg [data-lgf="soil"]').click(); await page.locator('#dlg [data-lgi="mq"]').click(); await page.locator('#dlg [data-lgq="1"]').click();
  const why8 = await page.locator('#dlg [data-lgw]').count(); await page.locator('#dlg [data-lgsave]').click(); await page.waitForTimeout(500);
  L = await logRows(page); tt = await toastT(page);
  rec('⑧-2 오염: 사유 안 물음 · 확인 줄 없이 1줄만(부서장이어도) · "세탁해 다시 쓰므로 재고는 그대로"', why8 === 0 && L.length === n0 + 1 && L[n0].flow === 'soil' && L[n0].item === 'mq' && L[n0].qty === 2 && !('why' in L[n0]) && /재고는 그대로/.test(tt), JSON.stringify(L[n0]) + tt);
  await op(); await page.locator('#dlg [data-lgf="lost"]').click(); await page.locator('#dlg [data-lgi="ts"]').click(); await page.locator('#dlg [data-lgsave]').click(); await page.waitForTimeout(500);
  L = await logRows(page); tt = await toastT(page);
  rec('⑧-3 분실: 부서장이 적으면 바로 확인 · "총재고에서 빠짐"', L.length === n0 + 3 && L[n0 + 1].flow === 'lost' && L[n0 + 2].kind === 'ok' && L[n0 + 2].flow === 'lost' && /총재고에서 빠짐/.test(tt), tt);
  await closeDlg(page); await page.locator('#lgCard [data-lgnew="out"]').click(); await page.waitForTimeout(250);
  await page.locator('#dlg [data-lgi="large"]').click(); await page.locator('#dlg [data-lgq="10"]').click(); await page.locator('#dlg [data-lgq="10"]').click(); await page.locator('#dlg [data-lgb="annex"]').click();
  const s1 = await page.locator('#dlg [data-lgsave]').evaluate(x => [x.disabled, x.textContent]); await page.locator('#dlg [data-lgdest]').pressSequentially('가짜 지점');
  const s2 = await page.locator('#dlg [data-lgsave]').evaluate(x => [x.disabled, x.textContent]); await page.locator('#dlg [data-lgsave]').click(); await page.waitForTimeout(500);
  L = await logRows(page); c = await card(page);
  rec('⑧-4 타지점 불출: 받는 곳을 적어야 [저장] · +10 두 번 = 20장 · 고른 동(신관)으로 저장 · 줄에 "타지점 불출 … → 가짜 지점"', s1[0] && /받는 곳을 적으세요/.test(s1[1]) && !s2[0] && L[n0 + 3].flow === 'out' && L[n0 + 3].qty === 20 && L[n0 + 3].b === 'annex' && L[n0 + 3].dest === '가짜 지점' && !L[n0 + 3].why && /타지점 불출 바스 타월 20장 → 가짜 지점/.test(c.t), `${s1} / ${JSON.stringify(L[n0 + 3])}`);
  rec('⑧-5 이번 달 줄: 폐기 합계와 따로 "오염 2장 · 분실 1장 · 타지점 불출 20장"', /오염 2장 · 분실 1장 · 타지점 불출 20장/.test(c.t), (c.t.match(/이번 달.{0,120}/) || [''])[0]);
  const deny = await page.evaluate(async id => { const o = []; const A = OPS.LinenLedger.api({ uid: 'x', dept: 'HK', personal: true, head: true }); try { await A.add({ b: 'main', kind: 'ok', ref: id }); o.push('됨'); } catch (e) { o.push(e.message); } try { await OPS.LinenLedger.api({ uid: 'x', dept: 'HK', personal: true }).add({ b: 'main', kind: 'discard', flow: 'out', item: 'large', qty: 1, dest: '가짜 지점' }); o.push('됨'); } catch (e) { o.push(e.message); } return o; }, L[n0].id);
  rec('⑧-6 규칙 흉내: 오염 확인 거절 · 메이드의 타지점 불출 거절', /오염은 확인하지 않습니다/.test(deny[0]) && /타지점 불출은 키핑 부서장/.test(deny[1]), deny.join(' / '));
  // 0096이 없는 서버(운영 적용 전): 예전 칸만 읽고 · 예전 품목 5개 · 새 칸을 보내지 않음
  const old = await page.evaluate(async () => { const LL = OPS.LinenLedger, keep = OPS.SB, sel = []; let ins = null;
    const q = cols => { sel.push(cols); const res = /flow/.test(cols) ? { data: null, error: { code: '42703', message: 'column linen_log.flow does not exist' } } : { data: [{ id: 'o1', b: 'main', kind: 'discard', item: 'cover_d', qty: 1, why: 'torn', by_uid: 'x', at: new Date().toISOString() }], error: null }; const o = { gte: () => o, order: () => o, limit: async () => res, single: async () => ({ data: ins, error: null }) }; return o; };
    OPS.SB = { from: () => ({ select: q, insert: x => { ins = x; return { select: q }; } }) };
    const rows = await LL.api({ uid: 'x' }).list('2020-01-01'), on = LL.flowOn(), btn = LL.btnName(), html = LL.dlg({ flow: 'discard', item: null, qty: 1 }), row = LL.rowOf({ flow: 'discard', item: 'cover_d', qty: 1, why: 'torn' }, 'main'); await LL.api({ uid: 'x' }).add(row);
    OPS.SB = keep; return { n: rows.length, on, btn, items: (html.match(/data-lgi=/g) || []).length, f: /data-lgf/.test(html), ins: Object.keys(ins).join(), sel: sel.map(x => /flow/.test(x)).join() }; });
  rec('⑧-7 0096 없는 서버: 새 칸 읽기가 거절되면 예전 칸으로 다시 읽음 · 품목 5 · 구분 없음 · 새 칸 안 보냄 · 단추 이름도 그대로', /폐기 적기/.test(old.btn) && old.n === 1 && !old.on && old.items === 5 && !old.f && old.ins === 'b,kind,item,qty,why' && old.sel === 'true,false,false', JSON.stringify(old));
  const E = errs(log).concat(errs(mb.log), errs(fo.log), errs(mg.log));
  rec('화면 오류 없음', E.length === 0, E.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? '\nALL PASS' : '\n[FAIL] 일부');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
