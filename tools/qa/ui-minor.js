// 미성년 투숙(대표 결정 641, web/minor.js, DB 규칙 0126) — 화면 시험. 서버 답 · 이름 · 글 · 파일은 모두 지어낸 것
//   ① 서버에 없으면 · 공용 PIN · 키핑이면 칸 없음 ② 등록 → 보내기 → 보냄 ③ 휴대폰 공유에 글 + 파일 그대로 · 닫으면 보냄 아님 ④ PC는 복사 + 내려받기 뒤 [보냈습니다]
//   ⑤ 글 · 파일이 없으면 못 보냄, 파일 넣기는 대표만 ⑥ 등록 취소는 본인 · 부서장 · 대표 ⑦ 넘침 · 44px ⑧ 이 기기에 안 남음. MN_SHOT = 그림 폴더
const { open, chromium } = require('./ui-common.js'); const R = [], SH = process.env.MN_SHOT || '';
const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${ok ? '' : ' — ' + String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const KO = '안녕하세요. {호텔}입니다.\n서류 네 가지를 보내 주세요.\n1. 동의서\n2. 가족관계증명서', EN = 'Hello from {호텔}.\nPlease send four documents.';
const fake = (page, o) => page.evaluate(async ([o, KO, EN]) => {
  const C = window.__c = [], D = window.__d = { row: o.row || { on: false }, form: o.noForm ? null : { name: '가짜동의서.png', mime: 'image/png', b64: btoa('PNGDATA-FAKE') }, fail: '' };
  const ok = d => ({ data: JSON.parse(JSON.stringify(d)), error: null }), er = (code, message) => ({ data: null, error: { code, message } });
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  OPS.SB = { from: () => q, auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) }, async rpc(fn, a) {
    if (!/^minor_/.test(fn)) return er('PGRST202', 'Could not find the function'); C.push([fn, a && a.p_act, a && a.p_lang, a && a.p_room, a && a.p_ci]); if (o.off) return er('PGRST202', 'Could not find the function');
    if (D.fail) { const m = D.fail; D.fail = ''; return er('42501', m); }
    if (fn === 'minor_get') return ok(D.row); if (fn === 'minor_form') return ok(D.form);
    if (fn === 'minor_form_put') { D.form = { name: a.p_name, mime: a.p_mime, b64: a.p_b64 }; return ok(D.form); }
    const at = new Date().toISOString(); if (a.p_act === 'reg') D.row = { on: true, at, by: o.name, uid: o.uid, sentAt: null }; else if (a.p_act === 'off') D.row = { on: false }; else Object.assign(D.row, { sentAt: at, sentBy: o.name, lang: a.p_lang }); return ok(D.row); } };
  OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, lock() {} }, { allowed: [o.dept] }, o);
  const can = o.kind !== 'legacy' && o.dept !== 'HK'; OPS.Guest = Object.assign({}, OPS.Guest, { can: () => can, peek: () => ({ row: null }) });
  if (!o.noText && !window.__tpl) { window.__tpl = 1; const g0 = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('tpl', 'tminor', { title: '미성년자 투숙 안내', cat: '예약 안내', tags: [], body: { all: { ko: KO, en: EN } }, reviewed: true, at: 1, by: '가짜' }); window.__guardRole = g0; }
  window.__copied = ''; navigator.clipboard && (navigator.clipboard.writeText = async t => { window.__copied = t; });
}, [o, KO, EN]);
const FO = { uid: 'u-1', name: '박가짜', dept: 'FO' };
const room = async (page, id) => { await page.evaluate(id => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const e = document.createElement('button'); e.dataset.room = id; document.body.appendChild(e); e.click(); e.remove(); }, id || 'annex-1006'); await page.waitForTimeout(600); };
const txt = (page, s) => page.locator(s).innerText({ timeout: 1500 }).catch(() => ''), calls = (page, f) => page.evaluate(f => window.__c.filter(c => c[0] === f), f);
const tap = async (page, a) => { await page.locator(`[data-mn="${a}"]`).last().click({ timeout: 3000 }); await page.waitForTimeout(450); };
const size = page => page.evaluate(() => { const B = [...document.querySelectorAll('#mnBox button,#mnDlg button,#mnDlg label')].filter(e => e.offsetParent), d = document.querySelector('#mnDlg[open]') || document.getElementById('dlg'); return { over: Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth), small: B.filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.innerText), out: B.filter(e => e.getBoundingClientRect().right > innerWidth + 1).length }; });
const good = s => s.over <= 0 && !s.small.length && !s.out, shot = (page, n) => SH && page.screenshot({ path: `${SH}/${n}.png` });
(async () => {
  const b = await chromium.launch(), bad = [];
  const go = async (mobile, f) => { const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T11:18:00+09:00', mobile }); await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }); try { await f(page, ctx); } catch (e) { rec('시험이 멈춤', false, e.stack); } bad.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); };
  const share = (page, how) => page.evaluate(how => { window.__sh = []; navigator.canShare = o => !!(o && o.files && o.files.length); navigator.share = async o => { window.__sh.push({ text: o.text, name: o.files[0].name, body: await o.files[0].text() }); if (how) throw Object.assign(new Error('x'), { name: how }); }; }, how || '');
  await Promise.all([
    go(false, async page => {
      await fake(page, Object.assign({ off: 1 }, FO)); await room(page); rec('① 0126 전에는 칸 없음', !(await page.locator('#mnBox').count()) && /예약자 정보/.test(await txt(page, '#dlg')), await txt(page, '#dlg'));
    }),
    go(false, async page => { for (const [n, o] of [['공용 PIN', { kind: 'legacy' }], ['키핑', { dept: 'HK' }]]) { await fake(page, Object.assign({}, FO, o)); await room(page); rec(`① ${n}: 칸 없음 · 서버를 부르지 않음`, !(await page.locator('#mnBox').count()) && !(await page.evaluate(() => window.__c.length)), ''); } }),
    go(false, async page => {   // PC
      await fake(page, FO); await room(page); let h = await txt(page, '#mnBox'); await page.evaluate(() => { document.querySelector('#gBox .btn').__same = 1; }); rec('② 등록 전: 어느 손님 · 몇 년생부터인지 · 단추 하나', /2008년생이거나 더 어린 손님/.test(h) && /12\/1 입실 손님/.test(h) && await page.locator('#mnBox button').count() === 1, h);
      await tap(page, 'reg'); h = await txt(page, '#mnBox'); rec('② 등록 → 안내 안 보냄 · 누가 언제 · 다음 단추 · 받을 서류', /안내 안 보냄/.test(h) && /11:18 박가짜/.test(h) && /안내와 동의서 보내기/.test(h) && /가족관계증명서/.test(h), h); rec('② 등록해도 객실 창의 다른 단추는 그대로(다시 그리지 않음)', await page.evaluate(() => document.querySelector('#gBox .btn').__same === 1), ''); await shot(page, 'pc-reg');
      await tap(page, 'open'); h = await txt(page, '#mnDlg'); rec('④ 창: 템플릿 글(호텔 이름 채움) · 파일 이름', !/\{호텔\}/.test(h) && /서류 네 가지/.test(h) && /가짜동의서\.png/.test(h) && !/파일 바꾸기/.test(h), h); rec('⑦ PC 넘침 · 44px', good(await size(page)), JSON.stringify(await size(page)));
      await page.evaluate(() => { const k = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dl = this.download; return k.call(this); }; }); const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null); await tap(page, 'send'); const f = await dl; h = await txt(page, '#mnDlg'); await shot(page, 'pc-send');
      rec('④ PC: 글 복사 + 파일 그대로 받기 · 아직 보냄 아님', f && await page.evaluate(() => window.__dl) === '가짜동의서.png' && require('fs').readFileSync(await f.path(), 'utf8') === 'PNGDATA-FAKE' && /서류 네 가지/.test(await page.evaluate(() => window.__copied)) && /붙여 보낸 뒤/.test(h) && !(await calls(page, 'minor_act')).some(c => c[1] === 'sent'), [f && f.suggestedFilename(), f && await f.path(), await page.evaluate(() => window.__copied), h].join(' | '));
      await tap(page, 'sent'); h = await txt(page, '#mnBox'); rec('④ [보냈습니다] → 창이 닫히고 ✓ 안내 보냄', /✓ 안내 보냄/.test(h) && /박가짜 · 한국어/.test(h) && /다시 보내기/.test(h) && !(await page.locator('#mnDlg[open]').count()), h); await shot(page, 'pc-sent');
      await tap(page, 'open'); await page.locator('#mnDlg [data-l="en"]').click(); await page.waitForTimeout(200); h = await txt(page, '#mnDlg .mnt'); rec('② 영어로 바꾸면 영어 글', /Please send four/.test(h), h); await tap(page, 'close');
      await page.evaluate(() => { window.__d.fail = '등록한 가짜님이나 부서장만 취소할 수 있습니다.'; }); await tap(page, 'off'); h = await txt(page, '#mnBox'); rec('⑥ 서버가 거절하면 까닭을 보임 · 등록 그대로', /부서장만 취소/.test(h) && /안내 보냄/.test(h), h);
      await tap(page, 'off'); h = await txt(page, '#mnBox'); rec('⑥ 본인은 등록 취소', /등록을 취소했습니다/.test(h) && /미성년 손님 등록/.test(h), h);
      const k = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage))); rec('⑧ 이 기기에 등록 · 파일이 안 남음', !/가짜동의서|PNGDATA|minor_/.test(k) && !/mn[A-Z]/.test(Object.keys(JSON.parse(k.split('}{')[0] + (k.split('}{')[1] ? '}' : ''))).join()), '');
    }),
    go(false, async page => {
      await fake(page, Object.assign({ row: { on: true, at: '2026-12-02T01:00:00Z', by: '이가짜', uid: 'u-9' } }, FO)); await room(page); rec('⑥ 남이 등록한 것에는 [등록 취소] 없음', /이가짜/.test(await txt(page, '#mnBox')) && !(await page.locator('[data-mn="off"]').count()), await txt(page, '#mnBox'));
      await page.evaluate(() => { OPS.Auth.head = true; }); await room(page); rec('⑥ 부서장에게는 있음', await page.locator('[data-mn="off"]').count() === 1, '');
    }),
    go(false, async page => {
      await fake(page, Object.assign({ noText: 1, noForm: 1, row: { on: true, at: '2026-12-02T01:00:00Z', by: '이가짜', uid: 'u-9' } }, FO)); await room(page); await tap(page, 'open'); let h = await txt(page, '#mnDlg');
      rec('⑤ 글 · 파일이 없으면 까닭을 말하고 못 보냄 · 프론트는 파일 넣기 없음', /안내 글이 아직 없습니다/.test(h) && /대표 계정에서/.test(h) && await page.locator('[data-mn="send"]').isDisabled() && !(await page.locator('#mnFile').count()), h);
      await fake(page, { uid: 'u-0', name: '최대표', dept: 'MG', owner: true, noForm: 1, row: { on: true, at: '2026-12-02T01:00:00Z', by: '이가짜', uid: 'u-9' } }); await room(page); await tap(page, 'open');
      await page.locator('#mnFile').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await page.waitForTimeout(300); rec('⑤ 다른 종류의 파일은 받지 않음', /PNG · JPG · PDF/.test(await txt(page, '#mnDlg')) && !(await calls(page, 'minor_form_put')).length, await txt(page, '#mnDlg'));
      await page.locator('#mnFile').setInputFiles({ name: '빈양식.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-fake') }); await page.waitForTimeout(500); h = await txt(page, '#mnDlg'); rec('⑤ 대표가 파일을 한 번 넣으면 바로 보낼 수 있음', /빈양식\.pdf/.test(h) && /넣었습니다/.test(h) && !(await page.locator('[data-mn="send"]').isDisabled()) && await page.evaluate(() => atob(window.__d.form.b64)) === '%PDF-fake', h);
    }),
    go(true, async page => {   // 휴대폰
      await fake(page, FO); await room(page); await tap(page, 'reg'); await page.locator('#mnBox').scrollIntoViewIfNeeded(); rec('⑦ 휴대폰 객실 창 넘침 · 44px', good(await size(page)), JSON.stringify(await size(page))); await shot(page, 'm-reg');
      await share(page, 'AbortError'); await tap(page, 'open'); rec('⑦ 휴대폰 창 넘침 · 44px', good(await size(page)), JSON.stringify(await size(page))); await shot(page, 'm-dlg');
      await tap(page, 'send'); let h = await txt(page, '#mnDlg'); rec('③ 공유 창을 닫으면 보냄으로 적지 않음', /공유 창을 닫았습니다/.test(h) && !(await calls(page, 'minor_act')).some(c => c[1] === 'sent'), h);
      await share(page); await tap(page, 'send'); const s = await page.evaluate(() => window.__sh[0]); h = await txt(page, '#mnDlg'); rec('③ 공유 창에 글과 파일을 함께 · 파일은 그대로', s && /서류 네 가지/.test(s.text) && s.name === '가짜동의서.png' && s.body === 'PNGDATA-FAKE', JSON.stringify(s)); rec('③ 글이 빠졌을 때 할 일을 알림', /글이 빠졌으면/.test(h), h); await shot(page, 'm-send');
      await tap(page, 'sent'); await page.locator('#mnBox').scrollIntoViewIfNeeded(); h = await txt(page, '#mnBox'); rec('③ [보냈습니다] → ✓ 안내 보냄', /✓ 안내 보냄/.test(h), h); await shot(page, 'm-sent'); rec('⑦ 보낸 뒤 넘침 · 44px', good(await size(page)), JSON.stringify(await size(page)));
    }),
  ]);
  rec('화면 오류 0', !bad.length, bad.join(' | ')); await b.close(); console.log(R.every(Boolean) ? `ALL PASS (${R.length})` : `FAILED ${R.filter(x => !x).length}/${R.length}`); process.exit(R.every(Boolean) ? 0 : 1);
})();
