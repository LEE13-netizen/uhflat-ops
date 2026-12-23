// 다크 모드 전체 확인용 두 화면(일일 정산 · 보관함). 만드는 법: S=<시험 폴더> node tools/mock/black-3d-v1/extra.js [9|10]
//   일일 정산 가짜 자료: tools/qa/settle-sync-fixture.py → $S/ssfx, settle-sync-test.js(PARTS_OUT=$S/parts.json). 금액 · 예약번호 모두 시험 도구가 지어낸 값.
const fs = require('fs'), { scene, tab, chromium, S } = require('./scene.js'), HERE = __dirname + '/', only = process.argv[2] || '', css = fs.readFileSync(HERE + 'black.css', 'utf8');
const wait = (p, n) => p.waitForTimeout(n), black = p => p.addStyleTag({ content: css });
// 남은 푸른 기(무채색이어야 할 면 · 선 · 글자)와 대비 4.5 미만 글자
const tone = page => page.evaluate(() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), P = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const L = v => { const f = v.slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, mix = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), bg = e => { const st = []; for (; e; e = e.parentElement) { const c = P(getComputedStyle(e).backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] > .99) break; } } return st.reverse().reduce((b, c) => mix(c, b), [12, 12, 13, 1]); };
  const blue = {}, low = [], white = []; const nm = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  document.querySelectorAll('body *').forEach(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 2 || r.height < 2 || s.visibility === 'hidden') return;
    for (const [k, v] of [['면', s.backgroundColor], ['선', s.borderTopWidth !== '0px' ? s.borderTopColor : 'transparent'], ['글', e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) ? s.color : 'transparent']]) { const c = P(v); if (c[3] > .05 && c[2] - c[0] > 4 && Math.abs(c[1] - c[0]) < 40) blue[k + ' ' + v + ' ' + nm(e)] = (blue[k + ' ' + v + ' ' + nm(e)] || 0) + 1; }
    const c = P(s.backgroundColor); if (c[3] > .9 && L(c) > .7 && r.width * r.height > 900) white.push(nm(e) + ' ' + e.textContent.trim().slice(0, 12));
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) { const b = bg(e), f = mix(P(s.color), b), x = L(f), y = L(b), q = (Math.max(x, y) + .05) / (Math.min(x, y) + .05); if (q < 4.5 && !e.closest('[disabled]')) low.push(e.textContent.trim().slice(0, 14) + ' ' + q.toFixed(1) + ' ' + nm(e)); } });
  return { blue, white, low: low.slice(0, 12), over: document.documentElement.scrollWidth - innerWidth }; });
async function settle(b) {
  const D = JSON.parse(fs.readFileSync(S + '/parts.json')), months = {}; D.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 12 * 6e4).toISOString(), fp: 'f' + p.ym + p.bld }); });
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await c.route(/fonts\.|supabase/, r => r.abort());
  await c.addInitScript(s => { localStorage.setItem('opsSettleLocal:sheetSync', s); localStorage.setItem('opsFrameUi:theme', 'night'); }, JSON.stringify({ salt: D.salt, months }));
  const p = await c.newPage(); p.on('pageerror', e => console.log('[오류]', e.message)); await p.goto('http://127.0.0.1:8765/settle/index.html?grade=detail'); await wait(p, 1200);
  await p.evaluate(async l => { await window.__settleTake(l.map(([n, x]) => new File([new Uint8Array(x)], n))); }, D.plats.map(n => [n, [...fs.readFileSync(S + '/ssfx/' + n)]])); await wait(p, 1500);
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(e => e.textContent.trim() === '11/05'); x.click(); }); await wait(p, 700); return p;
}
(async () => { const b = await chromium.launch(); const M = {};
  for (const [n, name] of [['9', '9-settle-daily'], ['10', '10-archive']]) { if (only && only !== n) continue; let p;
    if (n === '9') p = await settle(b); else { p = (await scene(b)).page; await p.evaluate(async () => { window.__guardRole = 'MG'; const now = Date.now(), h = 36e5;
      const L = [['에어컨 물 떨어짐', '704', 'main', 'FM', 26, 1.2, '긴급'], ['도어 소음', '1216', 'annex', 'FM', 29, 3], ['TV 안 켜짐', '710', 'main', 'FM', 33, .7], ['욕실 전구 나감', '1203', 'annex', 'FM', 50, .5], ['베개 커버 얼룩', '1507', 'annex', 'HK', 54, .4], ['온수 약함', '512', 'main', 'FM', 75, 5, '긴급'], ['창문 잠금 헐거움', '908', 'annex', 'FM', 98, 2, '', '취소'], ['카드키 안 됨', '305', 'main', 'FM', 122, .3]];
      for (const [title, room, building, toDept, ago, dur, pr, stt] of L) { const t = await OPS.Core.createTask({ kind: 'issue', title, room, building, roomId: building + '-' + room, toDept, priority: pr || '일반' }, { role: 'FO', name: '시험직원', uid: 'u-me' }); const c = now - ago * h; await OPS.Store.update(OPS.CTX.C ? OPS.CTX.C.tasks : 'tasks', t.id, { status: stt || '완료', createdAt: c, doneAt: stt ? null : c + dur * h, updatedAt: c + dur * h, date: OPS.ymd(c) }); }
      window.__guardRole = ''; }).catch(e => console.log('[보관함]', e.message.slice(0, 200))); await wait(p, 500); await tab(p, 'rooms'); }
    await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: HERE + '0-now-' + name.slice(name.indexOf('-') + 1) + '.png' }); await p.evaluate(() => document.querySelectorAll('.arow .dct').forEach(e => e.style.setProperty('--dctc', getComputedStyle(e).backgroundColor))); await black(p); await wait(p, 400); await p.screenshot({ path: HERE + name + '.png' }); M[name] = await tone(p); }
  await b.close(); console.log(JSON.stringify(M, null, 1)); })();
