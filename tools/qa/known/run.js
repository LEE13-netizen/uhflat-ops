// 사용: node run.js [점검 폴더] [k01 …]  — README.md
const fs = require('fs'), path = require('path'), L = require('./lib.js');
const a = process.argv.slice(2), U = a[0] && fs.existsSync(path.join(a[0], 'ui-common.js')) ? path.resolve(a.shift()) : '', only = a.map(x => x.slice(0, 3));
(async () => { let ui, browser, bad = 0; const n = {}; if (U) { process.env.S = U; ui = require(path.join(U, 'ui-common.js')); browser = await ui.chromium.launch(); }
  for (const f of fs.readdirSync(__dirname).filter(x => /^k\d+.*\.js$/.test(x)).sort()) { const k = require('./' + f); if ((only.length && !only.includes(k.id)) || (process.env.KNOWN_UI && !k.ui)) continue; let st, got = '';
    if (k.ui && !U) st = '안 돌림(점검 폴더 없음)'; else try { const r = await k.run(Object.assign({ ui, browser }, L)); st = r.ok ? '고쳐짐' : '아직 있음'; got = r.got; } catch (e) { st = '재현 못 함'; got = e instanceof L.Pre ? '준비: ' + e.message : String(e.stack || e).slice(0, 300); }
    n[st] = (n[st] || 0) + 1; if (st.startsWith('안 돌림')) continue; const ok = !k.fixed || st === '고쳐짐'; if (!ok) bad++;   // 고친 것이 되돌아오면(재현 준비가 어긋나도) 실패. 아직 안 고친 것은 알리기만
    console.log(`[${!ok ? 'FAIL' : k.fixed ? 'PASS' : 'NOTE'}] ${k.id} ${st} — ${k.title}${got ? ' | ' + String(got).replace(/\s+/g, ' ').slice(0, 260) : ''}${!k.fixed && st === '고쳐짐' ? ' → fixed: true로 바꾸세요' : ''}`); }
  if (browser) await browser.close(); console.log('합계', JSON.stringify(n)); process.exit(bad ? 1 : 0); })();
