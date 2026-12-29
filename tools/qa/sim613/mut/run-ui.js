// 화면 시험을 돌림(site.sh로 띄운 작업폴더 위에서). run-all과 같은 판정: 끝값 · [FAIL]/[ERROR]/errors 줄 · 서버 규칙에 걸린 저장(__guard)
//   사용: node run-ui.js <작업폴더(u0)> <사본(w0)> <동시 수> <커버리지 폴더|-> <결과 tsv> [시험…]
const { spawn, execSync } = require('child_process'), fs = require('fs'), path = require('path'), NG = execSync('npm root -g').toString().trim();
exports.run = (n, U, R, cov, tmo = 600) => new Promise(z => { const auth = n === 'ui-auth-tab' || n === 'ui-pledge', port = /127.0.0.1:(\d+)/.exec(fs.readFileSync(path.join(U, 'ui-common.js'), 'utf8'))[1], G0 = guard(U);
  const env = Object.assign({}, process.env, { S: U, NODE_PATH: NG, GATE_URL: `http://127.0.0.1:${port}/gate.html` }); if (cov) Object.assign(env, { COV_BROWSER: '1', COV_ROOT: R, COV_OUT: path.join(cov, n + '.json'), NODE_OPTIONS: '--require ' + path.join(__dirname, 'cov-hook.js') });
  const t0 = Date.now(); let out = ''; const p = spawn('node', auth ? [path.join(R, 'tools/qa', n + '.js'), path.join(U, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')] : [path.join(U, n + '.js')], { cwd: U, env, detached: true });
  const add = d => { if (out.length < 2e6) out += d; }; p.stdout.on('data', add); p.stderr.on('data', add); let to = 0; const k = setTimeout(() => { to = 1; try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {} }, tmo * 1000);
  p.on('close', c => { clearTimeout(k); try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {} const bad = (out.match(/^(\[(FAIL|ERROR)\]|errors).*$/gm) || []); z({ n, rc: to ? 'T' : c, bad: bad.length, first: (bad[0] || (c ? out.slice(-250) : '')).replace(/\s+/g, ' ').slice(0, 250), guard: guard(U) - G0, s: (Date.now() - t0) / 1000, pass: (out.match(/^\[PASS\]/gm) || []).length }); }); });
const guard = U => { try { return (fs.readFileSync(path.join(U, 'srv.log'), 'utf8').match(/__guard/g) || []).length; } catch (e) { return 0; } };
exports.list = R => execSync('bash tools/qa/run-all.sh --list', { cwd: R }).toString().split('\n').filter(x => /^ui-/.test(x));
if (require.main === module) (async () => { const [U, R, J, C, O, ...names] = process.argv.slice(2).map((x, i) => i < 2 ? path.resolve(x) : x), cov = C === '-' ? '' : path.resolve(C); if (cov) fs.mkdirSync(cov, { recursive: true });
  const W = {}; fs.readFileSync(path.join(R, 'tools/qa/shard-weights.tsv'), 'utf8').split('\n').forEach(l => { const [a, b] = l.split('\t'); W[a] = +b; });
  const L = (names.length ? names : exports.list(R)).sort((a, b) => (W[b] || 20) - (W[a] || 20)); let i = 0;
  await Promise.all([...Array(+J)].map(async () => { while (i < L.length) { const r = await exports.run(L[i++], U, R, cov); fs.appendFileSync(O, [r.n, r.rc, r.bad, r.guard, r.pass, r.s.toFixed(1), r.first].join('\t') + '\n'); } })); })();
