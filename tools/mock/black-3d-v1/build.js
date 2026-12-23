// 시안 그림 만들기: S=<시험 폴더> node tools/mock/black-3d-v1/build.js  → 이 폴더에 PNG · HTML, 잰 숫자는 화면에(인자 = now · 1 · 2 · 2b · 3 · m · 4 중 쉼표로)
const fs = require('fs'), { scene, tab, chromium, FLOOR, S } = require('./scene.js'), HERE = __dirname + '/', only = process.argv[2] || '';
const css = fs.readFileSync(HERE + 'black.css', 'utf8'), iso = fs.readFileSync(HERE + 'iso.js', 'utf8'), M = {};
// 화면을 스크립트 없는 HTML 한 장으로 남김(스타일은 그 시점 값을 안에 넣음)
async function save(page, name) {
  await page.screenshot({ path: HERE + name + '.png' });
  const html = await page.evaluate(() => { const st = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n'); const r = document.documentElement.cloneNode(true);
    r.querySelectorAll('script,style,link,template,noscript,#side,dialog,#gate,#lock').forEach(e => e.remove());
    document.querySelectorAll('textarea,input').forEach(e => { const id = e.id && r.querySelector('#' + e.id); if (id) { if (e.tagName === 'TEXTAREA') id.textContent = e.value; else id.setAttribute('value', e.value); } });
    const s = document.createElement('style'); s.textContent = st; r.querySelector('head').append(s); return '<!DOCTYPE html>\n' + r.outerHTML; });
  fs.writeFileSync(HERE + name + '.html', html.replace(/[ \t]+\n/g, '\n'));
}
const black = page => page.addStyleTag({ content: css });
// 지금 평면 배치도 DOM에서 그 층 칸을 읽음(같은 자료로 그림)
const readFloor = (page, b, f) => page.evaluate(([b, f]) => { const out = {}, any = document.querySelector(`.fpc[data-room^="${b}-${f}0"]`), g = any.closest('.fpgeo');
  g.querySelectorAll('.fpc').forEach(e => { const no = e.querySelector('.fpn').textContent, k = no.slice(-2); if (e.classList.contains('other')) { out[k] = { no, other: 1 }; return; }
    const w = e.querySelector('.fpw2'), em = w && w.querySelector('em'), tag = em ? em.textContent : '', main = w ? w.textContent.slice(0, w.textContent.length - tag.length) : '', n = e.querySelector('.ccbdg');
    out[k] = { no, k: (e.className.match(/\bs-(\w+)/) || [])[1], w: main === '공실' && tag ? tag : main, nm: (e.querySelector('.fpnm') || {}).textContent || '', hot: e.classList.contains('hot'), need: e.classList.contains('need'), job: n ? +n.textContent : e.classList.contains('job') ? 1 : 0 }; });
  return out; }, [b, f]);
// 글자 크기 · 가림 · 넘침 재기: 글자 상자 네 귀퉁이 + 가운데가 자기 방 윗면 위에 있는지(다른 방에 가려지면 가림, 자기 면 밖이면 넘침)
const measure = page => page.evaluate(() => { const r = { rooms: 0, noPx: 1e9, stPx: 1e9, nmPx: 1e9, noState: [], noName: [], over: [], hidden: [], minW: 1e9 };
  document.querySelectorAll('.iso .rm').forEach(g => { r.rooms++; const id = g.querySelector('.no').textContent; r.minW = Math.min(r.minW, +g.dataset.w); const px = (q) => { const e = g.querySelector(q); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
    r.noPx = Math.min(r.noPx, px('.no')); px('.w') ? r.stPx = Math.min(r.stPx, px('.w')) : r.noState.push(id); if (g.dataset.nm) { px('.nm') ? r.nmPx = Math.min(r.nmPx, px('.nm')) : r.noName.push(id); }
    const top = g.querySelector('.top'); let ov = 0, hid = 0; const svg = g.ownerSVGElement;
    g.querySelectorAll('.tx text').forEach(t => { const bb = t.getBBox(), m = t.getScreenCTM(); for (const [x, y] of [[0, .3], [1, .3], [0, .9], [1, .9], [.5, .5]]) { const p = new DOMPoint(bb.x + bb.width * x, bb.y + bb.height * y).matrixTransform(m), q = p.matrixTransform(top.getScreenCTM().inverse()); const sp = svg.createSVGPoint(); sp.x = q.x; sp.y = q.y; if (!top.isPointInFill(sp)) { ov = 1; continue; } const el = document.elementsFromPoint(p.x, p.y).filter(e => e.closest && e.closest('.iso svg') && e.tagName === 'polygon')[0]; if (el && el !== top) hid = 1; } });
    if (ov) r.over.push(id); if (hid) r.hidden.push(id); }); return r; });
const LG = '<li><i style="background:#FF6B62"></i>긴급</li><li><i style="background:#8A3230"></i>퇴실 · 정비 전</li><li><i style="background:#6E4F1B"></i>정비 중</li><li><i style="border:1px solid #E8A94A"></i>미확인</li><li><i class="nb">1</i>열린 업무</li><li><i style="border:1px solid #4FD08A"></i>입실 대기</li><li><i style="border:1px dashed #6E6F75"></i>타 운영사</li>';
async function ccPage(b, bld, o = {}) { const p = await scene(b, o); await tab(p.page, 'center'); await p.page.evaluate(b => { const x = [...document.querySelectorAll('.ccmh .chips button')].find(e => e.dataset.ccfloor.startsWith(b)); if (x && x.getAttribute('aria-pressed') !== 'true') x.click(); }, bld); await p.page.waitForTimeout(500);
  await p.page.evaluate(() => { scrollTo(0, 0); document.getElementById('view').scrollTop = 0; const t = document.getElementById('chatIn'); t.value = '1208 퇴실했어요'; const f = document.getElementById('chatFeed'); f.scrollTop = f.scrollHeight; if (document.activeElement) document.activeElement.blur(); }); return p; }
async function cc3d(page, b, pick, bn) {
  const cells = await readFloor(page, b, FLOOR[b]); await page.addScriptTag({ content: iso });
  await page.evaluate(([cells, bn, f, pick, LG, act]) => {
    const card = document.querySelector('#view .fpw.cc'), floors = [...card.querySelectorAll('.ccfl button')].map(x => { const n = x.querySelector('.ccjn'); return { f: x.dataset.ccfloor.split('|')[1], n: n ? +n.textContent : 0 }; });
    const chips = card.querySelector('.ccmh .chips').outerHTML, tt = card.querySelector('.ccmh>b').outerHTML; card.style.cssText = 'padding:14px 16px;box-sizing:border-box;overflow:hidden;height:' + (888 - card.getBoundingClientRect().top) + 'px'; card.parentElement.style.overflow = 'hidden';
    card.innerHTML = `<div class="ccmh" style="align-items:center">${tt}${chips}<span class="isoseg" style="margin-left:auto"><b>평면</b><b class="on">3D</b></span></div><div class="iso"></div>`;
    const h = card.querySelector('.iso'), W = h.clientWidth, H = card.getBoundingClientRect().bottom - h.getBoundingClientRect().top - 14, geo = OPS.PlanGeo[bn]; h.style.height = H + 'px';
    const mn = bn === '본관', font = window.__font || (mn ? { no: 14, w: 12, nm: 12 } : { no: 12.5, w: 10.5, nm: 10.5 });
    const base = { geo, name: bn, cells, pick, yaw: 13, tilt: mn ? 55 : 60, font };
    let s = 1, r; for (; s > .2; s -= .005) { r = ISO.draw({ ...base, scale: s, x: 0, y: 0 }); if (r.w <= W - 8 && r.h <= H - (mn ? 70 : 120)) break; }
    const oy = mn ? 24 : 40; r = ISO.draw({ ...base, scale: s, x: (W - r.w) / 2, y: oy });
    let extra = ''; const cw = 206, ct = H - 60 - 168, u = r.P(906, 150), v = r.P(884, 394), cl = v[0] - cw + 26;   // 카드는 건물 아래 빈 자리(방을 가리지 않음), 가는 줄은 1216과 계단 사이 통로로
    if (pick) extra = `<path class="ld" d="M${u}L${v}V${ct}"/><circle cx="${u[0]}" cy="${u[1]}" r="3" fill="#fff"/>`;
    h.innerHTML = `<svg width="${W}" height="${H}">${r.html}${ISO.stack({ floors, cur: f, x: mn ? W * .44 : 0, y: mn ? 8 : H - floors.length * 15 - 40, step: 15, w: 74 })}${extra}</svg><div class="bt" style="left:0;top:8px"><b>${bn} ${f}F</b></div><ul class="isolg" style="${mn ? 'left:0' : 'right:104px'};bottom:14px">${LG}</ul><div class="zm" style="right:0;bottom:0"><b>−</b><b>+</b></div>`;
    h.querySelectorAll('.rm').forEach(g => { const c = cells[g.dataset.k]; if (c.nm) g.dataset.nm = 1; });
    if (pick) { const c = cells[pick], k = document.createElement('div'); k.className = 'rcard'; k.innerHTML = `<h4>${c.no}</h4><p>상태<b>${c.w}</b></p><p>성함<b>${c.nm}</b></p><button>${act[1]}</button>`; h.append(k); k.style.left = cl + 'px'; k.style.top = ct + 'px'; }
    document.getElementById('chatIn').value = '';
    const sb = document.getElementById('chatSend'); sb.style.cssText = 'background:#1B1B1D!important;color:#A0A1A6!important';
  }, [cells, bn, FLOOR[b], pick, LG, ['손님 퇴실 확인', '퇴실 완료']]);
}
const run = async (n, fn) => { if (only && !only.split(',').includes(n)) return; const b = await chromium.launch(); try { await fn(b); } finally { await b.close(); } console.log('✓', n); };
(async () => {
  await run('now', async b => { let p = await ccPage(b, 'annex'); await p.page.screenshot({ path: HERE + '0-now-center.png' }); p = await scene(b, { w: 1920, hgt: 1080 }); await tab(p.page, 'board'); await p.page.evaluate(() => { const a = document.querySelector('.fpc[data-room^="annex-120"]').closest('.opsr'); const y = a.getBoundingClientRect().top + scrollY; scrollTo(0, y - 150); }); await p.page.waitForTimeout(400); await p.page.screenshot({ path: HERE + '0-now-board.png' });
    for (const [b2, f] of [['main', '7'], ['annex', '12']]) { const g = p.page.locator('.opsc', { has: p.page.locator(`.fpc[data-room="${b2}-${f}01"]`) }).first(); await p.page.evaluate(id => { const e = document.querySelector(`.fpc[data-room="${id}"]`).closest('.opsr'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 200); }, `${b2}-${f}01`); await p.page.waitForTimeout(200); await g.screenshot({ path: S + '/flat-' + b2 + '.png' }); } });
  await run('1', async b => { const p = await ccPage(b, 'annex'); await black(p.page); await p.page.waitForTimeout(400); await save(p.page, '1-center-black'); });
  await run('2', async b => { const p = await ccPage(b, 'annex'); await black(p.page); await p.page.waitForTimeout(300); await cc3d(p.page, 'annex', '08', '신관'); M['2 신관(커맨드 센터 1440)'] = await measure(p.page); await save(p.page, '2-center-3d'); });
  await run('2b', async b => { const p = await ccPage(b, 'main'); await black(p.page); await p.page.waitForTimeout(300); await cc3d(p.page, 'main', '', '본관'); M['2b 본관(커맨드 센터 1440)'] = await measure(p.page); await save(p.page, '2b-center-3d-main'); });
  await run('3', async b => { const p = await scene(b, { w: 1920, hgt: 1080 }), page = p.page; await tab(page, 'board'); const cm = await readFloor(page, 'main', FLOOR.main), ca = await readFloor(page, 'annex', FLOOR.annex); await black(page); await page.addScriptTag({ content: iso });
    await page.evaluate(([cm, ca, F, LG]) => { scrollTo(0, 0); const card = document.querySelector('#view .fpw.ops'); card.classList.add('d3'); const sc = card.querySelector('.opsscroll'), M = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms;
      const jobs = {}; document.querySelectorAll('.fpc[data-room]').forEach(e => { if (e.classList.contains('job')) { const [b, n] = e.dataset.room.split('-'), k = b + n.slice(0, -2); jobs[k] = (jobs[k] || 0) + 1; } });
      const fl = b => [...new Set(Object.values(M).filter(r => r.b === b).map(r => +r.no.slice(0, -2)))].sort((x, y) => y - x).map(f => ({ f: String(f), n: jobs[b + f] || 0 }));
      const left = [...card.querySelectorAll('.opsr.hd span')].map(e => (e.querySelector('.sub') || {}).textContent).filter(Boolean);
      const e0 = card.querySelector('.fpedge'); if (e0) e0.remove(); card.querySelector('.fpline').insertAdjacentHTML('beforeend', '<span class="isoseg" style="margin-left:12px"><b>평면</b><b class="on">3D</b></span>');
      const W = sc.clientWidth, H = 1080 - sc.getBoundingClientRect().top - 34; sc.innerHTML = '<div class="iso"></div>'; const h = sc.firstChild; h.style.height = H + 'px';
      const font = { no: 16, w: 13, nm: 13 }, T = { yaw: 12, tilt: 56, font };
      const s1 = .735, a = ISO.draw({ ...T, geo: OPS.PlanGeo['신관'], name: '신관', cells: ca, scale: s1, x: W - 1, y: 0 }), a2 = ISO.draw({ ...T, geo: OPS.PlanGeo['신관'], name: '신관', cells: ca, scale: s1, x: W - a.w - 6, y: 22 });
      const m = ISO.draw({ ...T, geo: OPS.PlanGeo['본관'], name: '본관', cells: cm, scale: s1, x: 0, y: 0 }), m2 = ISO.draw({ ...T, geo: OPS.PlanGeo['본관'], name: '본관', cells: cm, scale: s1, x: 6, y: H - m.h - 6 });
      const fm = fl('main'), fa = fl('annex');
      h.innerHTML = `<svg width="${W}" height="${H}">${m2.html}${a2.html}${ISO.stack({ floors: fm, cur: F.main, x: 0, y: 32, step: 13.5, w: 68 })}${ISO.stack({ floors: fa, cur: F.annex, x: W - 330, y: H - fa.length * 14 - 60, step: 14, w: 80 })}</svg><div class="bt" style="left:0;top:4px">본관 ${F.main}F<small>${left[0]}</small></div><div class="bt" style="left:${W - 300}px;top:${H - fa.length * 14 - 92}px">신관 ${F.annex}F<small>${left[1]}</small></div><ul class="isolg" style="right:110px;bottom:14px">${LG}</ul><div class="zm" style="right:0;bottom:0"><b>−</b><b>+</b></div>`;
      h.querySelectorAll('.rm').forEach(g => { const c = (/^12\d\d$/.test(g.querySelector('.no').textContent) ? ca : cm)[g.dataset.k]; if (c.nm) g.dataset.nm = 1; });
    }, [cm, ca, FLOOR, LG]); M['3 운영판 1920(본관 + 신관)'] = await measure(page); await save(page, '3-board-3d'); });
  // 글자만 키워 보면 얼마나 넘치는지 · 24방이 모두 우리 방일 때(가장 빽빽한 경우) — 그림은 남기지 않음
  await run('m', async b => { for (const [nm, f, full] of [['신관 24방 모두 · 10.5px', { no: 12.5, w: 10.5, nm: 10.5 }, true], ['신관 24방 모두 · 12px', { no: 13, w: 12, nm: 12 }, true], ['신관 24방 · 성함 빼고 12px', { no: 13, w: 12, nm: 12, x: 1 }, true]]) { const p = await ccPage(b, 'annex', { full, dsf: 1 }); await black(p.page); await p.page.evaluate(f => { window.__font = f; if (f.x) document.querySelectorAll('.fpnm').forEach(e => e.remove()); }, f); await cc3d(p.page, 'annex', '', '신관'); M['재기: ' + nm] = await measure(p.page); await p.ctx.close(); } });
  const cmp = async (b, name, w, h, L) => { const c = await b.newContext({ viewport: { width: w * 2 + 60, height: h + 84 }, deviceScaleFactor: 1 }), p = await c.newPage(); const img = f => 'data:image/png;base64,' + fs.readFileSync(HERE + f).toString('base64');
    await p.setContent(`<body style="margin:0;background:#2A2A2C;color:#fff;font:600 24px system-ui,sans-serif"><div style="display:flex;gap:20px;padding:20px">${L.map(([t, f]) => `<figure style="margin:0"><figcaption style="height:44px">${t}</figcaption><img src="${img(f)}" style="width:${w}px;display:block"></figure>`).join('')}</div>`); await p.waitForTimeout(500); await p.screenshot({ path: HERE + name + '.png' }); };
  await run('5', async b => { const c = await b.newContext({ viewport: { width: 2560, height: 870 }, deviceScaleFactor: 1 }), p = await c.newPage(), img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
    await p.setContent(`<body style="margin:0;background:#1B1B1D;color:#fff;font:600 22px system-ui,sans-serif"><div style="display:flex;gap:24px;padding:20px"><div style="width:900px"><div style="height:40px">지금 평면(같은 두 층 · 같은 크기 비율)</div><div style="font-size:15px;margin:6px 0">본관 7F</div><img src="${img(S + '/flat-main.png')}" style="zoom:.5;display:block"><div style="font-size:15px;margin:26px 0 6px">신관 12F</div><img src="${img(S + '/flat-annex.png')}" style="zoom:.5;display:block"></div><div><div style="height:40px">시안 3 · 3D</div><div style="width:1590px;height:790px;overflow:hidden;position:relative"><img src="${img(HERE + '3-board-3d.png')}" style="width:1920px;position:absolute;left:-262px;top:-290px"></div></div></div>`); await p.waitForTimeout(400); await p.screenshot({ path: HERE + '4-compare-floor.png' }); });
  await run('4', async b => { await cmp(b, '4-compare-center', 1440, 900, [['지금 다크 화면', '0-now-center.png'], ['시안 1 · 검정 메인', '1-center-black.png']]); await cmp(b, '4-compare-board', 1920, 1080, [['지금 평면 배치도', '0-now-board.png'], ['시안 3 · 3D 배치도', '3-board-3d.png']]); });
  const old = fs.existsSync(S + '/m-' + only) ? {} : {}; fs.writeFileSync(S + '/m-' + only + '.json', JSON.stringify(Object.assign(old, M), null, 1)); console.log(JSON.stringify(M));
})();
