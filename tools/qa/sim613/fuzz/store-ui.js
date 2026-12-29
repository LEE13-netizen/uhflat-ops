// 이 기기에 저장된 값 · 주소(#)가 망가졌을 때 화면이 뜨는지. S=<run-all 기록 폴더> node store-ui.js <조각> <조각 수>
const S = process.env.S, { open, chromium } = require(S + '/ui-common.js'); const [, , A, N] = process.argv;
const V = { '빈 글자': '', '깨진 JSON': '{"a":', 'null': 'null', '배열': '[1,null,"x"]', '숫자': '1e999', '글자': '"x"', '안이 null': '{"x":null,"2026-12-02":null,"main":null}', '안이 숫자': '{"x":5,"2026-12-02":7,"main":3}', '깊은 중첩': '['.repeat(3000) + ']'.repeat(3000) };
(async () => { const b = await chromium.launch(), out = {}; let n = 0;
  const see = async (p, log, nm) => { n++; const r = await p.evaluate(() => ({ t: document.body.innerText.replace(/\s+/g, ' ').trim().length, v: (document.getElementById('view') || {}).innerText ? document.getElementById('view').innerText.trim().length : 0 })).catch(e => ({ t: -1, v: -1 })); const er = log.filter(x => /pageerror/.test(x)); const q = r.v < 30 ? '★빈 화면(' + r.v + '자) ' : er.length ? '오류 · 화면은 뜸 ' : ''; if (q) (out[q + (er[0] || '')] = out[q + (er[0] || '')] || []).push(nm); };
  const roles = ['fo', 'hk', 'fm', 'mg'];
  { const { ctx, page } = await open(b, { role: 'fo' }); await page.waitForTimeout(500); var keys = await page.evaluate(() => [Object.keys(localStorage).filter(k => !/guided|bmode|introOff/.test(k)), Object.keys(sessionStorage)]); await ctx.close(); }
  const extra = ['opsFrameUi:role', 'opsFrameUi:theme', 'opsFrameUi:size', 'opsFrameUi:heroOld', 'opsFrameUi:tab', 'opsFrameUi:lang', 'opsSettleLocal:v1', 'opsSettleLocal:sheetSync', 'opsFrame:v1:linenLog', 'opsFrame:v1:laundry', 'opsSettleSay:v2', 'ops.chat.read.u-me'];
  const L = [...new Set([...keys[0], ...extra])].map(k => ['l', k]).concat(keys[1].map(k => ['s', k])), jobs = [];
  for (const [w, k] of L) for (const nm of Object.keys(V)) jobs.push({ w, k, nm }); for (const h of ['', 'XX', 'fo?x', '%', '%E0%A4%A', '<img src=x>', 'FO'.repeat(5000), 'constructor', '__proto__', '프론트', 'hk/../../', '\u202e']) jobs.push({ h });
  for (const q of ['?task=', '?task=없는번호', '?deliv=%00', '?chat=-1', '?papa=x', '?push=1e9', '?env=zzz', '?task=<b>&deliv=1']) jobs.push({ q });
  for (let i = +A; i < jobs.length; i += +N) { const j = jobs[i], role = roles[(i / N | 0) % 4]; const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const { page, log } = await open(b, { role, keep: ctx }).catch(e => ({})); if (!page) { out['열지 못함'] = [i]; continue; }
    log.length = 0; const url = page.url().split('#')[0];
    if (j.k) { await page.evaluate(([w, k, v]) => (w === 'l' ? localStorage : sessionStorage).setItem(k, v), [j.w, j.k, V[j.nm]]); await page.reload(); } else if (j.h !== undefined) { await page.goto('about:blank'); await page.goto(url + '#' + j.h); } else { await page.goto('about:blank'); await page.goto(url + j.q + '#' + role); }
    await page.waitForTimeout(500); const bt = page.locator('#lock button:visible').first(); if (await bt.count()) { await bt.click(); await page.waitForTimeout(400); }
    await see(page, log, role + ' ' + (j.k ? j.k + ' = ' + j.nm : j.h !== undefined ? '#' + j.h.slice(0, 20) : j.q)); await ctx.close(); }
  console.log(JSON.stringify({ n, total: jobs.length, out })); await b.close(); })();
