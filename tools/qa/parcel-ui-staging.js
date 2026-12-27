// qa:skip 택배 화면(web/parcel.js) ↔ 시험 DB 실제 연결 확인 — 시험 DB 전용, 손으로 돌림(가짜 서버 시험은 ui-parcel.js)
//   시험 DB 주소(vgdavojjtfchdlfzngtk.supabase.co) 접속이 허용된 환경에서만. 가짜 계정은 parcel-staging.js와 같은 것(qapcl-fo)을 쓴다.
//   PCL_PIN=/저장소밖/pin(6자리 한 줄) SBJS=/…/supabase-js/dist/umd/supabase.js(2.45.4) node tools/qa/parcel-ui-staging.js
//   넣는 것: 이름만 있는 가짜 택배 2줄 + 가짜 송장 사진 1장. 손님 자료는 읽기만 하고 화면 · 로그에 옮기지 않는다(그림도 안 남김).
//   사진은 [찾아감] 10분 뒤 예약 작업이 지운다 → 끝에 나오는 SQL로 지워진 것을 보고 줄을 지운다.
const { chromium } = require('playwright'), fs = require('fs'), http = require('http'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), F = process.env.PCL_PIN, SB = process.env.SBJS, ID = process.env.PCL_ID || 'qapcl-fo', HOST = 'vgdavojjtfchdlfzngtk.supabase.co';
if (!F || path.resolve(F).startsWith(ROOT + path.sep)) throw new Error('PCL_PIN = 저장소 밖 파일 경로가 필요합니다');
if (!SB) throw new Error('SBJS = supabase.js 경로가 필요합니다');
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy, MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
let bad = 0; const say = (ok, t, x) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + (x === undefined || x === '' ? '' : ' — ' + x)); };
(async () => {
  const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}/index.html?env=staging`;
  const b = await chromium.launch({ proxy: PROXY ? { server: PROXY, bypass: '127.0.0.1,localhost' } : undefined });
  const lp = await b.newPage({ viewport: { width: 560, height: 360 } }); await lp.setContent('<body style="margin:0;background:#b98d5b"><div style="margin:34px;background:#fff;padding:22px;font:22px sans-serif"><b>FAKE LABEL</b><hr>TEST ONLY 000-0000-0000</div>'); const LABEL = await lp.screenshot({ type: 'jpeg' }); await lp.close();
  const cx = await b.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await cx.route(u => { const s = String(u); return !s.startsWith('http://127.0.0.1') && !s.startsWith('blob:') && !s.startsWith('data:') && new URL(s).host !== HOST; }, r => /supabase-js/.test(r.request().url()) ? r.fulfill({ path: SB, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await cx.addInitScript(() => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:introOff', '1'); } catch (e) {} });
  const p = await cx.newPage(), ids = [], err = [], imgs = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 160)));
  p.on('request', q => { const u = q.url(); if (/\/rpc\/parcel_add$/.test(u)) { try { ids.push(q.postDataJSON().p.id); } catch (e) {} } if (q.method() === 'GET' && /parcel-photos/.test(u)) imgs.push(new URL(u).searchParams.get('x')); });
  const txt = s => p.locator(s).first().innerText().catch(() => ''), until = async (s, re, ms = 15000) => { const t = Date.now(); let x = ''; while (Date.now() - t < ms) { x = await txt(s); if (re.test(x)) return x; await p.waitForTimeout(250); } return x; };
  // 로그인 직후에는 불러오는 화면(#gate)이 덮고 있고, 끝나면 첫 화면으로 돌아가며 「근무 시작」 창이 저절로 뜬다 → 다 끝나고 창이 3초 동안 안 뜰 때까지 기다린 뒤 누른다(근무 시작은 누르지 않음)
  const settle = async () => { await p.waitForFunction(() => { const g = document.getElementById('gate'); return !g || g.hidden; }, null, { timeout: 40000 }); let q = Date.now(); const t = q; while (Date.now() - q < 3000 && Date.now() - t < 25000) { if (await p.evaluate(() => { const d = document.querySelectorAll('dialog[open]'); d.forEach(x => x.close()); return d.length; })) q = Date.now(); await p.waitForTimeout(250); } };
  await p.addLocatorHandler(p.locator('#dlg [data-dutyask="later"]'), l => l.click());   // 그 뒤에 늦게 뜬 「근무 시작」 창은 [나중에]
  try {
    await p.goto(base); await p.waitForSelector('[data-gdept]', { timeout: 20000 }); if ((await p.evaluate(() => OPS_CONFIG.env)) !== 'staging' || !(await p.evaluate(h => OPS_CONFIG.supabaseUrl.includes(h), HOST))) throw new Error('시험 DB가 아님 — 멈춤');
    await p.click('[data-gdept="FO"]'); await p.fill('#gId', ID); await p.locator('#gDots').focus(); await p.keyboard.type(fs.readFileSync(F, 'utf8').trim(), { delay: 40 });
    if (await p.waitForSelector('text=동의하고 시작', { timeout: 20000 }).catch(() => null)) { await p.locator('input[type=checkbox]:visible').first().check(); await p.click('text=동의하고 시작'); }
    await p.waitForFunction(() => window.OPS && OPS.Auth && OPS.CTX && OPS.CTX.propertyId && OPS.Parcel, null, { timeout: 40000 }); await p.waitForFunction(() => OPS.Parcel.on(), null, { timeout: 20000 }).catch(() => {});
    say(await p.evaluate(() => OPS.Parcel.on()), '로그인 · 서버가 답해 「택배」 칸이 열림'); await settle();
    await p.evaluate(() => { const e = document.createElement('button'); e.dataset.ak = 'parcel'; e.dataset.tab = 'rooms'; document.body.appendChild(e); e.click(); e.remove(); }); await p.waitForSelector('#pcQ', { timeout: 10000 });
    const num = async () => +((await txt('#pcCard h2 .c')).match(/\d+/) || [0])[0], n0 = await num(), A = '가짜시험' + Date.now() % 1e6, B = A + '나';
    await p.fill('#pcQ', '1203'); await p.waitForTimeout(2500); say((await p.locator('#pcCand [data-pc]').count()) > 0, '호수로 찾기 답이 옴(내용은 적지 않음)');
    await p.fill('#pcQ', A); await p.waitForTimeout(2000); await p.locator('[data-pcfile="new"]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: LABEL });
    say(!/못|없습니다/.test(await until('#pcMsg', /함께 저장|못|없습니다/, 25000)) && await num() === n0 + 1, '송장 찍고 저장(진짜 저장소로 올림)', (await txt('#pcMsg')).replace(A, '(가짜)'));
    await p.fill('#pcQ', B); await p.waitForTimeout(2000); await p.locator('[data-pc="save"]').click(); await p.waitForTimeout(3000); say(await num() === n0 + 2, '사진 없이 저장');
    const g = p.locator('.pcg', { hasText: A }).filter({ hasNotText: B }), show = async () => { await g.locator('[data-pc="show"]').click(); await p.waitForTimeout(3500); return g.locator('.pcph').evaluate(e => e.naturalWidth).catch(() => 0); };
    const w1 = await show(); await g.locator('[data-pc="show"]').click(); const w2 = await show(); say(w1 === 560 && w2 === 560 && imgs.length === 2 && imgs[0] && imgs[0] !== imgs[1], '송장 보기 2번(볼 때마다 다른 주소)', w1 + ' · ' + w2);
    await g.locator('[data-pc="end"]').first().click(); say(/10분 뒤 지워/.test(await until('#pcMsgL', /찾아감/)) && await num() === n0 + 1, '찾아감 1번 · 숫자 줄어듦');
    await p.locator('[data-pc="undoall"]').click(); await until('#pcMsgL', /다시 보관/); say(await num() === n0 + 2 && await show() === 560, '되돌리기 · 사진이 다시 보임');
    await p.reload(); await p.waitForTimeout(1500); if (await p.waitForSelector('text=동의하고 시작', { timeout: 4000 }).catch(() => null)) { await p.locator('input[type=checkbox]:visible').first().check(); await p.click('text=동의하고 시작'); }
    await p.waitForFunction(() => window.OPS && OPS.Parcel && OPS.Parcel.on(), null, { timeout: 40000 }); await settle(); say(await p.evaluate(() => OPS.Parcel.count()) === n0 + 2, '새로고침 뒤에도 그대로 남아 있음');
  } catch (e) { say(false, '멈춤', String(e.message).split('\n')[0].slice(0, 200)); }
  // 정리: 넣은 것은 어떤 경우에도 「찾아감」으로 — 10분 뒤 예약 작업이 이름 · 사진을 지운다
  if (ids.length) { const r = await p.evaluate(async L => { const { data, error } = await OPS.SB.rpc('parcel_end', { p_ids: L, p_st: 'taken' }); return error ? 'err ' + error.message : (data.rows || []).filter(x => x.st !== 'held').length; }, [...new Set(ids)]).catch(e => 'err ' + e.message); say(r === new Set(ids).size, '정리: 넣은 택배 모두 끝냄', r); }
  say(!err.length, '화면 오류 없음', err.join(' | '));
  const q = [...new Set(ids)].map(x => `'${x}'`).join(',');
  if (q) console.log(`12분 뒤 시험 DB SQL:\n ① select id, st, wiped_at is not null as wiped, photo_path, who_name is null and who_phone is null and res_no is null as clean from private.parcel where id in (${q});  → 2줄 모두 wiped · clean = true, photo_path 빈칸\n ② delete from private.parcel where id in (${q}) and wiped_at is not null;\n ③ select count(*) from storage.objects where bucket_id = 'parcel-photos';  → 0`);
  console.log(bad ? `결과: 실패 ${bad}` : '결과: 통과'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
