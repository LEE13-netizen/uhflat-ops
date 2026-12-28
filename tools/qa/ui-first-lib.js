// 첫 화면이 밖(jsDelivr · Google 글꼴)에 기대지 않는가(2026-12-28). 고치기 전: 로그인 도구나 글꼴 서버가 답하지 않으면 "불러오는 중…"에서 영영 멈추고 안내도 없었다.
//   ① jsDelivr · 글꼴이 모두 막혀도 로그인 화면이 뜸 ② 글꼴 서버가 답하지 않아도(매달림) 바로 뜸 ③ 글꼴이 늦게 와도 누를 단추가 움직이지 않음
//   ④ 저장소의 로그인 도구를 못 받음(거절 · 깨진 파일) → 안내 + [다시 불러오기], 누르면 뜸 ⑤ 답 없음 → 10초에 안내, 늦게 오면 안내가 사라지고 로그인 화면 ⑥ 느림(3초) → 안내 없이 뜸
//   ⑦ 정산 화면: 로그인 도구를 못 받으면 "로그인이 풀렸다"가 아니라 [다시 불러오기] ⑧ DB 명단: 암호 푸는 도구가 답하지 않아도 화면이 뜨고, 누를 때만 받음
// 로그인 도구는 진짜(web/vendor), 서버 응답만 대신 준다. 글꼴은 이 컴퓨터의 넓은 글꼴로 바꿔 줘 자리 흔들림을 크게 본다
const { chromium } = require('playwright'), fs = require('fs'), { execSync } = require('child_process');
const B = 'http://127.0.0.1:8765/', GATE = B + 'gate.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
let FONT = ''; try { FONT = execSync("fc-list : file | grep -iE '\\.(ttf|otf)' | grep -iE 'serif|mono' | grep -iE 'bold' | head -1").toString().split(':')[0].trim(); } catch (e) {}
const LIB = /web\/vendor\/supabase-js-/, HANG = () => {};
async function mk(b, { lib, font, cdn, vp } = {}) {
  const c = await b.newContext({ viewport: vp || { width: 390, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), asked = [];
  await c.route(/supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"staff":[]}' }));
  await c.route(/jsdelivr\.net/, r => { asked.push(r.request().url()); return cdn ? cdn(r) : r.abort(); });
  await c.route(/fonts\.(googleapis|gstatic)\.com/, r => font ? font(r) : r.abort());
  if (lib) await c.route(LIB, lib);
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); return { c, p, errs, asked };
}
const gate = p => p.evaluate(() => { const g = document.getElementById('gate'), w = document.getElementById('gWait'), b = document.getElementById('gRetry'), h = b ? b.getBoundingClientRect().height : 0;
  return { t: g ? g.innerText.replace(/\s+/g, ' ').trim() : '', login: !w && /프론트/.test(g ? g.innerText : ''), retry: h >= 44, over: document.documentElement.scrollWidth - innerWidth }; }).catch(() => ({ t: '' }));
const until = async (p, f, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await gate(p); if (f(v)) return Object.assign(v, { ms: Date.now() - t0 }); await p.waitForTimeout(60); } return Object.assign(v || {}, { ms: -1 }); };
const go = (p, u) => p.goto(u || GATE + '?env=staging', { waitUntil: 'commit' }).catch(() => {});

(async () => {
  const b = await chromium.launch();
  const TESTS = [
    async () => { const { c, p, errs, asked } = await mk(b); await go(p); const v = await until(p, x => x.login, 8000);
      rec('① jsDelivr · 글꼴이 모두 막혀도 로그인 화면이 뜸(밖에 묻지 않음 · 화면 오류 없음)', v.login && !asked.length && !errs.length, `${v.ms}ms · 밖에 물은 것 ${asked.length} · ${errs[0] || ''}`); await c.close(); },
    async () => { const { c, p } = await mk(b, { font: HANG }); await go(p); const v = await until(p, x => x.login, 8000);
      rec('② 글꼴 서버가 답하지 않아도 로그인 화면이 바로 뜸', v.login, `${v.ms}ms`); await c.close(); },
    ...[[390, 800], [1366, 900]].map(([w, h]) => async () => { if (!FONT) { console.log('[NOTE] ③ 건너뜀 — 시험 글꼴 없음'); return; }
      let on = 0; const css = ['Inter', 'Bodoni Moda'].map(f => `@font-face{font-family:"${f}";src:url(https://fonts.gstatic.com/x.ttf);font-weight:100 900;font-display:fallback}`).join('');
      const { c, p } = await mk(b, { vp: { width: w, height: h }, font: async r => { const g = /gstatic/.test(r.request().url()); if (!g) await new Promise(q => setTimeout(q, 2500)); else on++; return r.fulfill(g ? { path: FONT, contentType: 'font/ttf', headers: { 'access-control-allow-origin': '*' } } : { body: css, contentType: 'text/css' }); } });
      await go(p); await until(p, x => x.login, 8000); await p.waitForTimeout(500);
      const at = () => p.evaluate(() => [...document.querySelectorAll('#gate button')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [e.innerText.replace(/\s+/g, ' ').slice(0, 14), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
      const wm = () => p.evaluate(() => { const e = document.querySelector('#gate .glogo,#gate .gb-wm'); if (!e) return 0; const g = document.createRange(); g.selectNodeContents(e); return Math.round(g.getBoundingClientRect().width); });
      const a = await at(), w0 = await wm(); await p.waitForTimeout(b.browserType().name() === 'webkit' ? 7000 : 3200);   /* Safari 엔진은 뒤에서 받은 글꼴 CSS를 입힐 때 한 번 더 받아 두 배 걸린다(2.5초 늦음 → 5.3초에 입힘, 2026-12-28 잼) */ const z = await at(), w1 = await wm(), mv = a.filter((x, i) => !z[i] || [1, 2, 3, 4].some(k => Math.abs(x[k] - z[i][k]) > 1));
      rec(`③ 글꼴이 2.5초 늦게 와도 누를 단추가 움직이지 않음(폭 ${w})`, on > 0 && a.length >= 3 && a.length === z.length && !mv.length, `단추 ${a.length} · 움직임 ${JSON.stringify(mv.slice(0, 3))} · 글꼴 받음 ${on} · 로고 폭 ${w0} → ${w1}`); await c.close(); }),
    ...[['거절', r => r.abort()], ['깨진 파일', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'var a=1;' })], ['404', r => r.fulfill({ status: 404, body: 'no' })]].map(([n, f]) => async () => {
      let bad = true; const { c, p, errs } = await mk(b, { lib: r => bad ? f(r) : r.continue() }); await go(p); const v = await until(p, x => /불러오지 못했습니다/.test(x.t), 6000);
      rec(`④ 로그인 도구를 못 받음(${n}) → "화면을 불러오지 못했습니다" + 영어 + [다시 불러오기](44px 이상)`, v.ms >= 0 && v.retry && /could not be loaded/.test(v.t) && /Reload/.test(v.t) && v.over <= 0 && !errs.length, `${v.ms}ms · ${v.t} · ${errs[0] || ''}`);
      bad = false; await p.click('#gRetry').catch(() => {}); const z = await until(p, x => x.login, 8000); rec(`④ [다시 불러오기] 뒤 로그인 화면(${n})`, z.login, `${z.ms}ms`); await c.close(); }),
    async () => { let give; const { c, p, errs } = await mk(b, { lib: r => new Promise(q => { give = () => { r.continue(); q(); }; }) }); await go(p); const early = await until(p, x => x.retry, 7000), v = await until(p, x => x.retry, 6000);
      rec('⑤ 로그인 도구가 답하지 않음 → 7초까지는 그대로, 10초에 "평소보다 오래 걸립니다" + [다시 불러오기]', early.ms < 0 && v.retry && /오래 걸립니다/.test(v.t), v.t);
      give(); const z = await until(p, x => x.login, 8000); rec('⑤ 늦게라도 오면 안내가 사라지고 로그인 화면', z.login && !/오래 걸립니다/.test(z.t) && !errs.length, `${z.ms}ms · ${errs[0] || ''}`); await c.close(); },
    async () => { const { c, p } = await mk(b, { lib: async r => { await new Promise(q => setTimeout(q, 3000)); return r.continue(); } }); await go(p); let warn = 0; const t0 = Date.now(); let v = {}; while (Date.now() - t0 < 9000) { v = await gate(p); if (v.retry) warn++; if (v.login) break; await p.waitForTimeout(80); }
      rec('⑥ 로그인 도구가 3초 늦음 → 안내 없이 로그인 화면', v.login && !warn, `${Date.now() - t0}ms · 안내 ${warn}`); await c.close(); },
    async () => { let bad = true; const { c, p } = await mk(b, { lib: r => bad ? r.abort() : r.continue() }); await c.addInitScript(() => { ['prod', 'staging'].forEach(e => sessionStorage.setItem('ops-auth-' + e, '{"access_token":"x"}')); });
      await go(p, B + 'settle/index.html'); await p.waitForSelector('#stBlock', { timeout: 8000 }).catch(() => {}); const t = await p.evaluate(() => { const e = document.getElementById('stBlock'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
      rec('⑦ 정산: 로그인 도구를 못 받으면 "화면을 불러오지 못했습니다" + [다시 불러오기](로그인이 풀렸다고 하지 않음)', /불러오지 못했습니다/.test(t) && /다시 불러오기/.test(t) && !/로그인한 뒤/.test(t), t); await c.close(); },
    async () => { const { c, p, asked } = await mk(b, { cdn: HANG }); await go(p, B + 'settle/db.html'); const t0 = Date.now(); let t = ''; while (Date.now() - t0 < 6000) { t = await p.evaluate(() => document.body ? document.body.innerText.replace(/\s+/g, ' ') : '').catch(() => ''); if (/DB 명단/.test(t) && /윙스/.test(t)) break; await p.waitForTimeout(100); }
      rec('⑧ DB 명단: 암호 푸는 도구가 답하지 않아도 화면이 뜸 · 누르기 전에는 받지 않음', /DB 명단/.test(t) && /윙스/.test(t) && !asked.length, `${Date.now() - t0}ms · 밖에 물은 것 ${asked.length}`);
      const P = require('path'), ROOT = P.dirname(fs.realpathSync(P.join(process.env.S || P.resolve(__dirname, '..', '..'), process.env.S ? 'site/js' : 'js'))), X = require(ROOT + '/web/vendor/xlsx-0.20.3.full.min.js'), K = require(ROOT + '/tools/qa/office-encrypt.js')(X), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['시험']]), 'A');
      await p.setInputFiles('#pick2', { name: '잠긴파일.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(K.agile(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'qa-1')) }).catch(() => {}); await p.waitForSelector('#pw .pwbox', { timeout: 6000 }).catch(() => {});
      const put = async w => { await p.fill('#pw [data-pw]', w); await p.click('#pw .pwbox button'); for (let i = 0; i < 100; i++) { await p.waitForTimeout(100); const m = await p.evaluate(() => { const e = document.querySelector('#pw .pwbox [data-m]'); return e ? e.textContent : '(풀림)'; }); if (m && !/푸는 중/.test(m)) return m; } return '(끝나지 않음)'; };
      const bad = await put('x').catch(e => e.message), good = await put('qa-1').catch(e => e.message); rec('⑧ DB 명단: 잠긴 파일을 저장소 도구로 품(틀린 비밀번호는 안내) · 밖에 묻지 않음', /틀렸습니다/.test(bad) && good === '(풀림)' && !asked.length, `${bad} → ${good}`); await c.close(); },
  ];
  // 크로뮴은 한꺼번에, Safari 엔진은 하나씩(2026-12-28: 14개를 함께 열면 도구가 새로고침 뒤 화면을 가끔 놓쳐 엉뚱하게 실패 — 화면은 정상인 것을 따로 확인)
  if (b.browserType().name() === 'webkit') for (const t of TESTS) await t(); else await Promise.all(TESTS.map(t => t()));
  await b.close(); const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('ERR ' + (e && e.message)); process.exit(1); });
