// 커버리지 뽑기(미리 싣기): V8 정밀 커버리지 + 스크립트 원문 → 원문이 저장소 파일과 같거나 그 파일을 품고 있으면 그 파일 것으로 친다(vm · new Function · 화면 모두).
//   COV_ROOT = 저장소 사본, COV_OUT = 결과 json. 파일마다 [시작, 끝, 횟수>0] 구간
const fs = require('fs'), path = require('path'), ROOT = process.env.COV_ROOT, OUT = process.env.COV_OUT;
if (ROOT && OUT) {
  const FILES = {}; const walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|gs)$/.test(e.name) && !/vendor/.test(p)) FILES[p] = fs.readFileSync(path.join(ROOT, p), 'utf8'); } };
  ['js', 'web', 'settle', 'supabase/functions', 'tools/gsheet-push', 'na'].forEach(d => fs.existsSync(path.join(ROOT, d)) && walk(d));
  const acc = {}; const keyOf = {}; for (const f in FILES) { const k = FILES[f].length + '|' + FILES[f].slice(0, 200); (keyOf[k] = keyOf[k] || []).push(f); }
  const match = (src, url) => { const o = []; for (const f of (keyOf[src.length + '|' + src.slice(0, 200)] || [])) if (FILES[f] === src) o.push([f, 0]);
    if (o.length > 1 && url) { const u = o.filter(z => url.includes(z[0])); if (u.length) return u; } if (o.length) return o;
    if (src.length < 400) return o; for (const f in FILES) { const t = FILES[f]; if (t.length < 300 || t.length > src.length) continue; const i = src.indexOf(t); if (i >= 0) o.push([f, i]); } return o; };
  const cache = new Map();
  const paint = (src, url, fns) => { const ck = url + '|' + src.length + '|' + src.slice(0, 80) + src.slice(-80); let ms = cache.get(ck); if (!ms) cache.set(ck, ms = match(src, url)); if (!ms.length) return;
    const a = new Uint8Array(src.length); for (const fn of fns) for (const r of fn.ranges) a.fill(r.count > 0 ? 1 : 0, r.startOffset, Math.min(src.length, r.endOffset));
    for (const [f, off] of ms) { const n = FILES[f].length, z = acc[f] || (acc[f] = new Uint8Array(n)); for (let i = 0; i < n; i++) if (a[i + off]) z[i] = 1; } };
  const save = () => { const o = {}; for (const f in acc) { const z = acc[f], v = []; let s = -1; for (let i = 0; i <= z.length; i++) { if (z[i] && s < 0) s = i; else if (!z[i] && s >= 0) { v.push(s, i); s = -1; } } if (v.length) o[f] = v; }
    let p = OUT; if (fs.existsSync(p)) p = OUT.replace(/\.json$/, '.' + process.pid + '.json'); if (Object.keys(o).length) fs.writeFileSync(p, JSON.stringify(o)); };
  if (process.env.COV_BROWSER) {
    const pw = require('playwright'), T = pw.chromium, L = T.launch.bind(T), pend = new Set();
    const wrapPage = async p => { if (p.__cv) return p; p.__cv = 1; try { await p.coverage.startJSCoverage({ resetOnNavigation: false }); } catch (e) { return p; }
      const stop = async () => { if (p.__cs) return; p.__cs = 1; try { for (const e of await Promise.race([p.coverage.stopJSCoverage(), new Promise(z => setTimeout(() => z([]), 8000))])) if (e.source) paint(e.source, e.url, e.functions); } catch (e) { console.error("cov:", e.message); } };
      p.__stop = stop; pend.add(p); const c = p.close.bind(p); p.close = async (...a) => { await stop(); pend.delete(p); return c(...a); }; return p; };
    const wrapCtx = c => { if (c.__cv) return c; c.__cv = 1; const n = c.newPage.bind(c); c.newPage = async (...a) => wrapPage(await n(...a)); const cl = c.close.bind(c); c.close = async (...a) => { for (const p of c.pages()) if (p.__stop) await p.__stop(); return cl(...a); }; return c; };
    const wrapB = b => { const nc = b.newContext.bind(b), np = b.newPage.bind(b); b.newContext = async (...a) => wrapCtx(await nc(...a)); b.newPage = async (...a) => wrapPage(await np(...a)); const cl = b.close.bind(b); b.close = async (...a) => { for (const c of b.contexts()) for (const p of c.pages()) if (p.__stop) await p.__stop(); return cl(...a); }; return b; };
    T.launch = async (...a) => wrapB(await L(...a)); process.on('exit', save);
  } else {
    const ins = require('inspector'), s = new ins.Session(); s.connect(); const src = {}; let res;
    s.on('Debugger.scriptParsed', m => { src[m.params.scriptId] = m.params.url; });
    s.post('Debugger.enable'); s.post('Profiler.enable'); s.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
    process.on('exit', () => { s.post('Profiler.takePreciseCoverage', (e, r) => { res = r; }); for (const x of (res ? res.result : [])) { if (/^node:|node_modules/.test(x.url)) continue; let t = ''; s.post('Debugger.getScriptSource', { scriptId: x.scriptId }, (e, r) => { t = r ? r.scriptSource : ''; }); if (t) paint(t, x.url, x.functions); } save(); });
  }
}
