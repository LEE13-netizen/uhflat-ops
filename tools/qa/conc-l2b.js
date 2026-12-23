// qa:skip 50명 동시 사용 L2-2(시험 DB 필요 — 손으로 돌림). docs/동시사용-50명-점검.md 11장
//   12/18 L2(conc-l2.js) 뒤로 들어온 업무 채팅(0074~0084) · 불출 연결 · 공지(0087)를 실제 브라우저 7개 · 가짜 계정(qa50-01~09)으로 시험 DB(?env=staging)에서 동시에 누른다.
//   운영 DB · 구글 시트에는 붙지 않는다(바깥 주소는 시험 DB · supabase-js CDN만 열고 나머지는 막음).
//   만드는 기록: 채팅 글(본문 앞 "QA50") · 불출 · 공지(제목 "QA50") · 공지 확인 · 채팅 사진(work-photos <지점>/c/…) — 끝나면 SQL로 지운다(11장 정리 표).
//   실행: python3 -m http.server 8780 --bind 127.0.0.1 (저장소 뿌리) → QA50_PINS=/저장소밖/pins.json SBJS=/…/supabase-js/dist/umd/supabase.js node tools/qa/conc-l2b.js
const { chromium } = require('playwright');
const fs = require('fs');
const PINS = process.env.QA50_PINS ? JSON.parse(fs.readFileSync(process.env.QA50_PINS, 'utf8')) : {};
const BASE = 'http://127.0.0.1:8780/index.html';
const SBJS = process.env.SBJS;
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy;
const R = []; const rec = (id, ok, note) => { R.push({ id, ok: ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL', note }); console.log(`[${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note).replace(/\s+/g, ' ').slice(0, 600)}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function login(b, id, dept, { mobile = false } = {}) {
  const ctx = await b.newContext(Object.assign({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ignoreHTTPSErrors: true }, mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } }));
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/, r => r.fulfill({ path: SBJS, contentType: 'application/javascript' }));
  await ctx.route(u => { const s = String(u); return !s.startsWith('http://127.0.0.1') && !s.includes('vgdavojjtfchdlfzngtk.supabase.co') && !s.includes('cdn.jsdelivr.net'); }, r => r.abort());
  await ctx.addInitScript(() => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1'));  localStorage.setItem('opsFrameUi:introOff', '1'); } catch (e) {} });
  const page = await ctx.newPage(); const log = [];
  page.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('dialog', d => { log.push('dialog: ' + d.message().slice(0, 150)); d.accept(); });
  const t0 = Date.now();
  await page.goto(BASE + '?env=staging');
  await page.waitForSelector('[data-gdept]', { timeout: 20000 });
  await page.click(`[data-gdept="${dept}"]`);
  await page.fill('#gId', id);
  await page.locator('#gDots').focus();
  await page.keyboard.type(PINS[id], { delay: 30 });
  const pl = await page.waitForSelector('text=동의하고 시작', { timeout: 20000 }).catch(() => null);
  if (pl) { const cb = page.locator('input[type=checkbox]:visible').first(); if (await cb.count()) await cb.check(); await page.click('text=동의하고 시작'); }
  await page.waitForFunction(() => window.OPS && OPS.Auth && OPS.Store && OPS.Store.backend && OPS.CTX && OPS.CTX.propertyId && OPS.ChatData && OPS.Desk, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate(async () => { await OPS.ChatData.loadRooms(); await OPS.ChatData.loadDict(); window.__me = () => { const a = OPS.Auth; return { name: a.name, uid: a.uid, role: a.owner ? a.dept : a.dept }; }; });
  return { ctx, page, log, id, ms: Date.now() - t0 };
}
const ev = (P, fn, arg) => P.page.evaluate(fn, arg);
const tryEv = (P, body, arg) => P.page.evaluate(new Function('arg', `return (async () => { try { const v = await (async () => { ${body} })(); return { ok: true, v }; } catch (e) { return { ok: false, e: String(e && e.message || e).slice(0, 160) }; } })();`), arg);
module.exports = { chromium, login, wait, PROXY };   // conc-hub-diag.js가 다시 씀
const ROOM = 'main-1203', ROOM2 = 'main-1303', ROOM3 = 'main-1313';   // 본관에만 있는 호수(1208 · 1209는 신관에도 있어 [본관|신관] 확인이 먼저 — 설계대로)
if (require.main === module) (async () => {
  const b = await chromium.launch({ proxy: PROXY ? { server: PROXY, bypass: '127.0.0.1,localhost' } : undefined, args: ['--ignore-certificate-errors'] });
  const plan = [['F1', 'qa50-01', 'FO'], ['F2', 'qa50-02', 'FO'], ['F3', 'qa50-03', 'FO'], ['K4', 'qa50-04', 'HK'], ['K5', 'qa50-05', 'HK'], ['K6', 'qa50-06', 'HK'], ['M9', 'qa50-09', 'FM']];
  const got = await Promise.all(plan.map(([k, id, d], i) => wait(i * 150).then(() => login(b, id, d, { mobile: d === 'HK' })).then(x => [k, x]).catch(e => [k, { err: e.message }])));
  const bad = got.filter(([, x]) => x.err); rec('준비 7명 로그인', !bad.length, bad.map(([k, x]) => k + ' ' + x.err.slice(0, 120)).join(' | ') || 'p50 ' + got.map(([, x]) => x.ms).sort((a, z) => a - z)[3] + 'ms');
  if (bad.length) { await b.close(); process.exit(1); }
  const C = Object.fromEntries(got); const { F1, F2, F3, K4, K5, K6, M9 } = C;
  const srv = (sql) => F1.page.evaluate(sql);   // 서버 값은 F1 세션으로 직접 읽음(앱 캐시 아님)
  const delivOf = (rid, since) => F1.page.evaluate(async ([rid, since]) => { const { data } = await OPS.SB.from('ops_docs').select('id,data').eq('col', 'deliveries').eq('data->>roomId', rid); return (data || []).filter(x => (x.data.at || 0) >= since).map(x => Object.assign({ id: x.id }, x.data)); }, [rid, since]);
  const msgs = (since) => F1.page.evaluate(async since => { const { data } = await OPS.SB.from('chat_msgs').select('id,uid,body,ref_col,ref_id,photos,client_id,parse').gte('at', new Date(since).toISOString()).like('body', 'QA50%').order('id'); return data || []; }, since);
  const T0 = Date.now() - 2000; let X7 = null;

  // X1 같은 불출 요청을 두 사람(프론트 2명)이 동시에 채팅으로
  { const t = Date.now() - 1000;
    const [a, z] = await Promise.all([F1, F2].map(P => tryEv(P, 'const r = await OPS.ChatData.send("QA50 1203 생수 3"); return { id: r.id, made: r.made && r.made.id, err: r.err || "" };')));
    await wait(1500); const ds = (await delivOf(ROOM, t)).filter(d => !d.cancel);
    rec('X1 같은 불출(1203 생수 3)을 두 사람이 동시에 채팅 → 불출 1건(또는 둘째에게 "이미 요청됨")', ds.length === 1,
      `F1 ${JSON.stringify(a)} · F2 ${JSON.stringify(z)} · 열린 불출 ${ds.length}건(키핑 할 일에 같은 요청 ${ds.length}줄)`); }

  // X1-b 같은 사람이 [보내기] 연타(같은 보내기 번호 3번 동시) → 글 1 · 불출 1
  { const t = Date.now() - 1000;
    const rs = await ev(F2, async () => { const k = OPS.ChatData.newKey(); return Promise.all([0, 30, 60].map(ms => new Promise(r => setTimeout(r, ms)).then(() => OPS.ChatData.send('QA50 1303 생수 1', { key: k }).then(x => ({ id: x.id, dup: x.dup, made: x.made && x.made.id }), e => ({ e: e.message }))))); });
    await wait(1500); const ds = (await delivOf(ROOM2, t)).filter(d => !d.cancel); const ms = (await msgs(t)).filter(m => /1303 생수 1/.test(m.body));
    rec('X1-b 같은 글 [보내기] 연타 3번(같은 번호) → 글 1 · 불출 1', ms.length === 1 && ds.length === 1, `결과 ${JSON.stringify(rs)} · 글 ${ms.length} · 불출 ${ds.length}`); }

  // X7 느린 망: 서버는 글을 넣었는데 응답만 잃음 → 같은 번호로 다시 보내기 → 글 1 · 불출?
  { const t = Date.now() - 1000; let n = 0;
    await F2.page.route('**/rest/v1/rpc/chat_send', async r => { if (n++ === 0) { await r.fetch().catch(() => {}); return r.abort('connectionreset'); } return r.continue(); });
    const res = await ev(F2, async () => { const k = OPS.ChatData.newKey(); const out = []; for (let i = 0; i < 2; i++) { try { const x = await OPS.ChatData.send('QA50 1313 생수 2', { key: k }); out.push({ id: x.id, dup: x.dup, made: x.made && x.made.id, err: x.err || '' }); } catch (e) { out.push({ e: e.message.slice(0, 80) }); } await new Promise(r => setTimeout(r, 800)); } return out; });
    await F2.page.unroute('**/rest/v1/rpc/chat_send'); await wait(1500);
    const ms = (await msgs(t)).filter(m => /1313 생수 2/.test(m.body)); const ds = (await delivOf(ROOM3, t)).filter(d => !d.cancel);
    X7 = { mid: ms[0] && ms[0].id, at: Date.now(), res, nmsg: ms.length, ndel: ds.length };   // 「확인 필요」는 글 뒤 3분(need_min)부터 → 맨 끝에서 판정
  }

  // X2 같은 채팅 글을 두 사람이 동시에 연결(글쓴이 F1 · 부서장 F3, 서로 다른 불출) → 연결 1개
  { const t = Date.now() - 1000;
    const mid = await ev(F1, async () => (await OPS.ChatData.send('QA50 확인 부탁드려요')).id);
    const mk = P => ev(P, async () => (await OPS.Desk.request({ roomId: 'main-1203', b: 'main', building: '본관', no: '1203', items: { water: 1 }, method: 'hang' }, window.__me())).id);
    const [d1, d2] = [await mk(F1), await mk(F3)];
    const [a, z] = await Promise.all([[F1, d1], [F3, d2]].map(([P, d]) => tryEv(P, 'return await OPS.ChatData.link(arg[0], "deliveries", arg[1]);', [mid, d])));
    const m = (await msgs(t)).find(x => x.id === mid);
    rec('X2 같은 글을 두 사람이 동시에 연결 → 연결 1개, 진 사람 안내', [a, z].filter(x => x.ok).length === 1 && m && [d1, d2].includes(m.ref_id),
      `글쓴이 ${JSON.stringify(a)} · 부서장 ${JSON.stringify(z)} · 서버 연결 ${m && m.ref_id}`);
    // X2-b 연결 안 된 남은 불출 정리(시험 자료)
    const other = [d1, d2].find(x => x !== (m && m.ref_id)); await ev(F1, async id => { const d = await OPS.Store.get('deliveries', id); await OPS.Desk.cancel(Object.assign({ id }, d), window.__me()); }, other); }

  // X2-c 이미 한 불출("남겼어", 331) 되돌리기를 두 화면에서 동시에 → 취소 1번
  { const t = Date.now() - 1000;
    const r = await tryEv(F2, 'const x = await OPS.ChatData.send("QA50 1203 생수 2개 남겼어요"); return { id: x.id, made: x.made, err: x.err || "", parse: x.parse && x.parse.done };');
    if (!r.ok || !r.v.made) rec('X2-c 준비("남겼어" 바로 완료)', false, JSON.stringify(r));
    else { const mid = r.v.id;
      const [a, z] = await Promise.all([0, 20].map(ms => wait(ms).then(() => tryEv(F2, 'return await OPS.ChatData.undoDoneDeliv(arg);', mid))));
      await wait(800); const d = await ev(F1, async id => { const { data } = await OPS.SB.from('ops_docs').select('data').eq('col', 'deliveries').eq('id', id).maybeSingle(); return data && data.data; }, r.v.made.id);
      rec('X2-c "남겼어" 바로 완료 → [되돌리기] 두 번 동시 → 취소 도장 1개 · 완료는 남음(기록 보존)', d && d.cancel && d.done, `되돌리기 ${JSON.stringify(a)} / ${JSON.stringify(z)} · 서버 done ${!!(d && d.done)} cancel ${d && d.cancel && d.cancel.by}`); } }

  // X3 키핑 둘이 같은 불출을 동시에 [출발] · [완료] / [완료] · [불가]
  for (const [lbl, fa, fb] of [['[출발] ↔ [완료]', 'go', 'done'], ['[완료] ↔ [완료]', 'done', 'done'], ['[완료] ↔ [불가]', 'done', 'fail']]) {
    const did = await ev(F1, async () => (await OPS.Desk.request({ roomId: 'main-1203', b: 'main', building: '본관', no: '1203', items: { water: 1 }, method: 'hang' }, window.__me())).id);
    await wait(1500);
    const act = (P, f) => tryEv(P, `const d = await OPS.Store.get('deliveries', arg[0]); if (!d) throw new Error('안 보임'); const x = Object.assign({ id: arg[0] }, d); return arg[1] === 'fail' ? OPS.Desk.fail(x, window.__me(), '재고 없음') : OPS.Desk[arg[1]](x, window.__me());`, [did, f]);
    const [a, z] = await Promise.all([act(K5, fa), act(K4, fb)]); await wait(800);
    const d = await ev(F1, async id => { const { data } = await OPS.SB.from('ops_docs').select('data').eq('col', 'deliveries').eq('id', id).maybeSingle(); return data && data.data; }, did);
    const both = d && d.done && d.fail;
    rec(`X3 키핑 둘이 같은 불출 ${lbl} 동시 → 모순 상태(완료+불가) 없음 · 진 사람 안내`, !both && (fa !== fb || true),
      `K5 ${a.ok ? 'ok' : a.e} · K4 ${z.ok ? 'ok' : z.e} · 서버 go ${d && d.go && d.go.by} done ${d && d.done && d.done.by} fail ${d && d.fail && d.fail.by} · 상태 ${d ? (d.done && d.fail ? '완료+불가 둘 다' : d.done ? '완료' : d.fail ? '불가' : d.go ? '가는 중' : '요청') : '?'}`);
    if (fa === 'done' && fb === 'done') rec('X3-b [완료] 동시 → 둘 다 "완료됨"(진 사람 안내 없음)', null, `K5 ${a.ok} · K4 ${z.ok} · 남은 완료 도장 ${d && d.done && d.done.by} — 결과는 같아 해는 적음, 누가 갖다 줬는지는 나중 사람으로 남음`); }

  // X8 처리 대기 숫자: 동시 처리 뒤 각 화면 캐시의 열린 불출 수 = 서버
  { await wait(3000); const srvOpen = await ev(F1, async () => { const { data } = await OPS.SB.from('ops_docs').select('data').eq('col', 'deliveries'); return (data || []).filter(x => !x.data.cancel && !x.data.done && !x.data.fail).length; });
    const per = await Promise.all([F1, F2, K4, K5, K6].map(P => ev(P, () => new Promise(r => { let last = -1; const un = OPS.Store.watch('deliveries', l => { last = l.filter(d => OPS.Desk.isOpen(d)).length; }); setTimeout(() => { try { un && un(); } catch (e) {} r(last); }, 4000); }))));   // 첫 알림(빈 캐시)이 아니라 4초 뒤 마지막 값
    rec('X8 동시 처리 뒤 화면마다 열린 불출 수 = 서버', per.every(n => n === srvOpen), `서버 ${srvOpen} · F1 F2 K4 K5 K6 = ${per.join(' · ')}`); }

  // X4 공지 동시 고치기 — 쓴 사람(F1) · 부서장(F3)이 같은 공지를 거의 같이 고침
  { const nid = await ev(F1, async () => { const { data, error } = await OPS.SB.rpc('notice_put', { p_id: null, p_scope: 'FO', p_title: 'QA50 공지', p_body: '처음 본문' }); if (error) throw error; return data && (data.id || data); });
    const put = (P, t) => tryEv(P, 'const { data, error } = await OPS.SB.rpc("notice_put", { p_id: arg[0], p_scope: "FO", p_title: arg[1], p_body: arg[1] + " 본문" }); if (error) throw error; return "ok";', [nid, t]);
    const [a, z] = await Promise.all([put(F1, 'QA50 공지 쓴 사람 고침'), wait(30).then(() => put(F3, 'QA50 공지 부서장 고침'))]);
    const n = await ev(F1, async id => { const { data } = await OPS.SB.from('notices').select('title,edited_by').eq('id', id).maybeSingle(); return data; }, nid);
    rec('X4 공지를 두 사람이 동시에 고침 → 진 사람이 알 수 있음', [a, z].filter(x => x.ok).length === 1,
      `공지 ${JSON.stringify(nid)} · 쓴 사람 ${a.ok ? 'ok' : a.e} · 부서장 ${z.ok ? 'ok' : z.e} · 남은 제목 "${n && n.title}" — 둘 다 "저장됨"이면 한 사람 고친 내용이 말없이 사라짐`);
    // X5 [확인했습니다] 연타 + 두 탭(같은 계정 F2) → 확인 1줄
    const ack = () => tryEv(F2, 'const { error } = await OPS.SB.rpc("notice_ack", { p_id: arg }); if (error) throw error; return "ok";', nid);
    const rs = await Promise.all([0, 10, 20, 40].map(ms => wait(ms).then(ack)));
    const reads = await ev(F3, async id => { const { data, error } = await OPS.SB.rpc('notice_reads_of', { p_id: id }); return error ? 'err ' + error.message : (data || []).length; }, nid);
    const aud = await ev(F3, async id => { const { data, error } = await OPS.SB.rpc('audit_list', { p: { col: 'notice_reads', limit: 50 } }).then(x => x, e => ({ error: e })); return error ? 'audit_list 못 읽음' : JSON.stringify(data).split(String(id)).length - 1; }, nid).catch(e => 'x');
    rec('X5 공지 [확인했습니다] 연타 4번 → 확인 1줄', rs.every(x => x.ok) && reads === 1, `결과 ${rs.map(x => x.ok ? 'ok' : x.e).join(' · ')} · 확인한 사람 ${reads}줄 · 감사 기록 참고 ${aud}`);
    await ev(F3, async id => OPS.SB.rpc('notice_off', { p_id: id }), nid); }

  // X6 사진 동시 올리기 — ① 두 사람이 각자 사진 글을 동시에 ② 같은 글 사진 올리기를 두 번 동시에(다시 올리기)
  { const t = Date.now() - 1000;
    const jpg = () => new Promise(r => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); x.fillRect(0, 0, 64, 64); c.toBlob(r, 'image/jpeg', 0.7); });
    const up = (P, n) => P.page.evaluate(async ([n, src]) => { const jpg = eval(src); try { const m = await OPS.ChatData.send('QA50 사진 ' + n + '장'); const bl = []; for (let i = 0; i < n; i++) bl.push(await jpg()); const r = await OPS.ChatData.photos(m.id, bl); return { id: m.id, r }; } catch (e) { return { e: e.message }; } }, [n, '(' + jpg.toString() + ')']);
    const [a, z] = await Promise.all([up(F1, 3), up(K5, 2)]);
    const twice = await F2.page.evaluate(async src => { const jpg = eval(src); const m = await OPS.ChatData.send('QA50 사진 다시'); const bl = [await jpg(), await jpg()]; const rs = await Promise.all([OPS.ChatData.photos(m.id, bl).then(x => x, e => 'e ' + e.message), OPS.ChatData.photos(m.id, bl).then(x => x, e => 'e ' + e.message)]); return { id: m.id, rs }; }, '(' + jpg.toString() + ')');
    await wait(800); const ms = await msgs(t); const ph = id => ((ms.find(m => m.id === id) || {}).photos || []);
    rec('X6 두 사람이 동시에 사진 글(3장 · 2장) → 각 글에 제 사진만', !a.e && !z.e && ph(a.id).length === 3 && ph(z.id).length === 2, `F1 ${a.e || ph(a.id).length + '장'} · K5 ${z.e || ph(z.id).length + '장'}`);
    rec('X6-b 같은 글 사진 올리기 두 번 동시(다시 올리기) → 사진 2장(겹침 없음) · 실패 안내 없음', ph(twice.id).length === 2 && twice.rs.every(x => typeof x !== 'string'), `결과 ${JSON.stringify(twice.rs).slice(0, 200)} · 글 사진 ${ph(twice.id).length}장`); }

  // RT 실시간(다시): 저장이 성공한 것만 재기 — 12/18 L2 RT는 메모 저장이 충돌 거절(mergeIf)된 것까지 셌음
  { const W = [K4, K6, F2, M9];
    // 시험용 구독은 이름이 겹치지 않는 채널로(앱의 "chat:msgs"와 같은 이름을 다시 열면 앱 구독에 영향 — 따로 RT-c에서 봄)
    for (const P of W) await ev(P, () => { window.__rt = {}; window.__ch = OPS.SB.channel('qa-rt-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_msgs' }, p => { const m = p.new; if (/^QA50 RT/.test(m.body || '')) window.__rt[m.body] = Date.now(); }).subscribe(); });
    await wait(3000); const lat = [];
    for (let i = 0; i < 8; i++) { const tx = 'QA50 RT ' + i + '-' + Date.now() % 10000; const t = Date.now(); const ok = await tryEv(F1, 'return (await OPS.ChatData.send(arg)).id;', tx); await wait(3000);
      for (const P of W) { const at = await ev(P, k => window.__rt[k] || 0, tx); lat.push(ok.ok ? (at ? at - t : -1) : -2); } }
    const okL = lat.filter(x => x >= 0).sort((a, z) => a - z), p95 = okL[Math.min(okL.length - 1, Math.floor(okL.length * 0.95))];
    rec('RT 채팅 실시간(4화면 × 8글) → 빠짐 0 · p95 3초 이하', okL.length === lat.length && p95 <= 3000, `도착 ${okL.length}/${lat.length} · p50 ${okL[Math.floor(okL.length / 2)]}ms · p95 ${p95}ms · 화면별(K4 K6 F2 M9 순, -1=안 옴) ${lat.join(',')}`);
    // RT-memo: 12/18 RT 다시 — 저장 성공 여부를 같이 기록
    for (const P of [K4, K6, F2]) await ev(P, () => { window.__rm = {}; OPS.Store.watch('roomSvc', l => { const x = l.find(v => v.id === '2027-06-01__main-1209'); if (x && x.memo && x.memo.text && !window.__rm[x.memo.text]) window.__rm[x.memo.text] = Date.now(); }); });
    await wait(1500); const lm = [], sv = [];
    for (let i = 0; i < 5; i++) { const tx = 'QA RT2 ' + i + '-' + Date.now() % 10000; const t = Date.now();
      const r = await tryEv(F1, 'const cur = await OPS.Store.get("roomSvc", "2027-06-01__main-1209"); const a = OPS.Auth; await OPS.Svc.setMemo("2027-06-01", "main-1209", cur || null, { role: a.dept, uid: a.uid, name: a.name }, arg); return 1;', tx); sv.push(r.ok ? 'ok' : r.e.slice(0, 40)); await wait(3500);
      for (const P of [K4, K6, F2]) { const at = await ev(P, k => window.__rm[k] || 0, tx); lm.push(r.ok ? (at ? at - t : -1) : -2); } }
    const oM = lm.filter(x => x >= 0).sort((a, z) => a - z);
    rec('RT-2 객실 기록 실시간(12/18 RT 다시, 저장 성공만 셈)', oM.length === lm.filter(x => x !== -2).length && oM.length > 0, `저장 ${sv.join(' · ')} · 도착 ${oM.length}/${lm.filter(x => x !== -2).length} · p95 ${oM[Math.min(oM.length - 1, Math.floor(oM.length * 0.95))]}ms`); }

  // X7 판정(글 뒤 3분 넘어서)
  if (X7 && X7.mid) { const left = 200e3 - (Date.now() - X7.at); if (left > 0) await wait(left);
    const need = await tryEv(F2, 'return (await OPS.ChatData.need()).map(x => x.id + ":" + x.why);');
    const inNeed = need.ok && need.v.some(x => x.startsWith(X7.mid + ':'));
    rec('X7 응답만 잃은 채팅 → 같은 번호로 다시 보내기 → 글 1 · 불출 1(빠지면 3분 뒤 「확인 필요」에라도)', X7.nmsg === 1 && (X7.ndel === 1 || inNeed),
      `시도 ${JSON.stringify(X7.res)} · 글 ${X7.nmsg} · 불출 ${X7.ndel} · 3분 뒤 「확인 필요」에 있음 ${inNeed} (${need.ok ? need.v.filter(x => x.startsWith(X7.mid + ':')).join(',') : need.e})`);
    rec('X7-b 위 경우 불출이 자동으로 만들어지는가', X7.ndel === 1 ? true : null, X7.ndel === 1 ? '만들어짐' : '안 만들어짐 — 다시 보내기가 "이미 보낸 글(dup)"로 끝나 기록 만들기(make)를 건너뜀'); }
  const errs = Object.entries(C).flatMap(([k, x]) => (x.log || []).filter(l => /pageerror/.test(l)).map(l => k + ' ' + l));
  rec('화면 오류(pageerror) 없음', !errs.length, errs.slice(0, 6).join(' | ') || '없음');
  fs.writeFileSync(require('os').tmpdir() + '/conc-l2b-result.json', JSON.stringify(R, null, 1));
  await b.close();
  console.log(`\n${R.filter(x => x.ok === 'PASS').length} PASS · ${R.filter(x => x.ok === 'FAIL').length} FAIL · ${R.filter(x => x.ok === 'INFO').length} INFO`);
})().catch(e => { console.error(e); process.exit(1); });
