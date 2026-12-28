// 외부 스크립트 무결성(SRI) 확인 — 보안 점검 C1(2026-12-18, docs/보안점검-오픈전-20261218.md)
// ① 배포되는 파일(index.html · na · settle · js · web · tools/artifact-base · 서버 사본 rooms.js)의 외부 스크립트 주소는 모두
//    npm 원본 그대로 주는 jsDelivr(cdn.jsdelivr.net/npm/<패키지>@<판>/<경로>)여야 하고, 같은 줄에 sha384 해시가 있어야 한다.
//    cdnjs · unpkg 같은 다른 주소, 판 없는 주소(@latest 등), 해시 없는 주소는 실패.
// ② 해시는 npm에서 받은 같은 판 파일로 다시 계산해 맞춰 본다(인터넷의 CDN을 부르지 않음 — npm 원본 = jsDelivr 파일).
// 사용: node tools/qa/sri-test.js <저장소 뿌리> <npm 설치 폴더(이 시험이 필요한 판을 받음)>
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = process.argv[2] || path.resolve(__dirname, '../..');
const DIR = process.argv[3] || fs.mkdtempSync(path.join(require('os').tmpdir(), 'sri-'));
let fails = 0;
const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fails++; };

const SCAN = ['index.html', 'na', 'settle', 'js', 'web', 'tools/artifact-base', 'supabase/functions/_shared/rooms.js'];
const files = [];
const walk = p => { const s = fs.statSync(p); if (s.isDirectory()) fs.readdirSync(p).forEach(f => walk(path.join(p, f))); else if (/\.(html|js)$/.test(p)) files.push(p); };
SCAN.forEach(p => { const a = path.join(ROOT, p); if (fs.existsSync(a)) walk(a); });

const OTHER = /https:\/\/(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.skypack\.dev|esm\.sh)\/[^"'\s`)]+\.js/g;
const JSD = /https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@([0-9][^/"'\s]*)\/([^"'\s`)]+\.js)/g;
const uses = [];   // { file, line, pkg, ver, sub, sri }
for (const f of files) {
  const rel = path.relative(ROOT, f), lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(OTHER)) ok(false, `${rel}:${i + 1} jsDelivr(npm 원본)가 아닌 외부 스크립트 주소 — ${m[0].replace(/^https:\/\//, '').slice(0, 60)}`);
    for (const m of ln.matchAll(JSD)) {
      const after = ln.slice(m.index + m[0].length, m.index + m[0].length + 200), sri = (after.match(/sha384-[A-Za-z0-9+/=]{64}/) || [])[0];
      uses.push({ rel, line: i + 1, pkg: m[1], ver: m[2], sub: m[3], sri });
    }
  });
}
ok(uses.length > 0, `외부 스크립트 주소 ${uses.length}곳을 찾음`);
uses.filter(u => !/^\d+\.\d+\.\d+$/.test(u.ver)).forEach(u => ok(false, `${u.rel}:${u.line} 판이 고정되지 않음(${u.pkg}@${u.ver})`));
uses.filter(u => !u.sri).forEach(u => ok(false, `${u.rel}:${u.line} 무결성 해시(integrity sha384) 없음 — ${u.pkg}@${u.ver}`));

// npm에서 같은 판을 받아 해시를 다시 계산
const want = [...new Set(uses.filter(u => /^\d+\.\d+\.\d+$/.test(u.ver)).map(u => u.pkg + '@' + u.ver))];
const have = p => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'node_modules', p.slice(0, p.lastIndexOf('@')), 'package.json'), 'utf8')).version === p.slice(p.lastIndexOf('@') + 1); } catch (e) { return false; } };
const need = want.filter(p => !have(p));
if (need.length) {
  try { execFileSync('npm', ['i', '--no-save', '--ignore-scripts', '--silent', ...need], { cwd: DIR, stdio: 'ignore', timeout: 300000 }); }
  catch (e) { ok(false, 'npm에서 비교용 원본을 받지 못함: ' + need.join(' ')); }
}
for (const u of uses) {
  if (!u.sri || !/^\d+\.\d+\.\d+$/.test(u.ver)) continue;
  const f = path.join(DIR, 'node_modules', u.pkg, u.sub);
  if (!fs.existsSync(f)) { ok(false, `${u.rel}:${u.line} npm ${u.pkg}@${u.ver}에 ${u.sub} 파일이 없음(jsDelivr가 만든 파일일 수 있어 해시를 보장할 수 없음)`); continue; }
  const h = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(f)).digest('base64');
  ok(h === u.sri, `${u.rel}:${u.line} ${u.pkg}@${u.ver}/${u.sub} 해시가 npm 원본과 ${h === u.sri ? '같음' : '다름'}`);
}
// ③ 결정 305(2026-12-18): 엑셀 읽기 도구 xlsx는 CDN이 아니라 저장소 파일(web/vendor/xlsx-<판>.full.min.js — SheetJS 원본 cdn.sheetjs.com, Apache-2.0)만.
//    저장소 파일의 해시 = 받을 때 두 번 받아 확인한 원본 해시(아래 OFFICIAL), 그 파일을 부르는 곳의 integrity = 그 해시.
//    tools/artifact-base는 쓰지 않는 기록용 원본(DEVELOPMENT.md)이라 이 규칙에서 뺀다.
const OFFICIAL = { 'xlsx-0.20.3.full.min.js': 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT',   // https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js
  'supabase-js-2.45.4.umd.js': 'sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o',   // npm @supabase/supabase-js@2.45.4 dist/umd/supabase.js(MIT) — 2026-12-28 못 받으면 로그인 화면이 안 떠서
  'jszip-3.10.1.min.js': 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG',   // npm jszip@3.10.1 dist/jszip.min.js(MIT 또는 GPLv3) — 숨긴 행 읽기가 밖에 기대지 않게
  'node-forge-1.4.0.min.js': 'sha384-wX64sW+w67fcBkYc40eYEvKyZMtpFujAPnxJPPMvE6fT3WDOJDZOAAny4rWgoBYq' };   // npm node-forge@1.4.0 dist/forge.min.js(BSD-3 또는 GPLv2)
// 저장소로 옮긴 도구: [패키지, 저장소 파일 이름 꼴]. CDN에서 다시 부르면 실패. 야간 검수(na/)는 폐지 예정이라 xlsx 말고는 옮기지 않았다
const MOVED = [['xlsx', /(xlsx-\d+\.\d+\.\d+\.full\.min\.js)/g, []], ['@supabase/supabase-js', /(supabase-js-\d+\.\d+\.\d+\.umd\.js)/g, ['na/']],
  ['jszip', /(jszip-\d+\.\d+\.\d+\.min\.js)/g, ['na/']], ['node-forge', /(node-forge-\d+\.\d+\.\d+\.min\.js)/g, ['na/']]];
const LICENSE = { 'xlsx-': 'LICENSE-xlsx.txt', 'supabase-js-': 'LICENSE-supabase-js.txt', 'jszip-': 'LICENSE-jszip.txt', 'node-forge-': 'LICENSE-node-forge.txt' };
for (const [pkg, , skip] of MOVED) uses.filter(u => u.pkg === pkg && !['tools/artifact-base/'].concat(skip).some(d => u.rel.startsWith(d))).forEach(u => ok(false, `${u.rel}:${u.line} ${pkg}를 CDN(${u.pkg}@${u.ver})에서 부름 — 저장소 web/vendor 파일만(결정 305)`));
const VDIR = path.join(ROOT, 'web/vendor');
const vfiles = fs.existsSync(VDIR) ? fs.readdirSync(VDIR).filter(f => f.endsWith('.js')) : [];
for (const f of vfiles) {
  const h = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(VDIR, f))).digest('base64');
  ok(OFFICIAL[f] === h, `web/vendor/${f} 해시가 받아 둔 원본 해시와 ${OFFICIAL[f] === h ? '같음' : (OFFICIAL[f] ? '다름' : '없음(OFFICIAL에 적기)')}`);
}
for (const f of vfiles) { const k = Object.keys(LICENSE).find(x => f.startsWith(x)); ok(!!k && fs.existsSync(path.join(VDIR, LICENSE[k])), `web/vendor/${f} 라이선스 글이 함께 있음`); }
let vref = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  fs.readFileSync(f, 'utf8').split('\n').forEach((ln, i) => {
    for (const [, re] of MOVED) for (const m of ln.matchAll(re)) {
      vref++;
      const sri = (ln.slice(m.index, m.index + 300).match(/sha384-[A-Za-z0-9+/=]{64}/) || [])[0];
      ok(!!OFFICIAL[m[1]] && sri === OFFICIAL[m[1]], `${rel}:${i + 1} ${m[1]} integrity = 저장소 원본 해시`);
      ok(vfiles.includes(m[1]), `${rel}:${i + 1} web/vendor/${m[1]} 파일이 있음`);
    }
  });
}
ok(vref > 0, `저장소 도구를 부르는 곳 ${vref}곳`);
// 정적 <script> 태그는 crossorigin도 있어야 한다(없으면 SRI 확인을 못 해 브라우저가 거절)
for (const f of files.filter(f => f.endsWith('.html'))) {
  const rel = path.relative(ROOT, f);
  fs.readFileSync(f, 'utf8').split('\n').forEach((ln, i) => { if (/<script[^>]+integrity=/.test(ln)) ok(/crossorigin="anonymous"/.test(ln), `${rel}:${i + 1} integrity가 있는 <script>에 crossorigin="anonymous"`); });
}
console.log(fails ? 'SOME FAIL' : 'ALL PASS');
process.exit(fails ? 1 : 0);
