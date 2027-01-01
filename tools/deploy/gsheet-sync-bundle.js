// 0041 서버 함수 gsheet-sync 배포 묶음 만들기 — 배포는 이 결과물로만 한다(운영 · 시험 같음).
//   왜: Supabase 배포 도구는 파일 내용을 통째로 받는데, 해석 코드 사본(_shared/seocho-ct.js · rooms.js)은 크다.
//       이 함수가 쓰는 부분(learnFromCleanSheet · cleanFrom · bmapOf)만 저장소 원본에서 기계적으로 잘라 낸다(주석 줄 "// [web]"만 뺌, 코드는 글자 그대로).
//       같은 저장소 판이면 언제 돌려도 같은 결과(지문이 같음) → 배포된 것을 다시 만들 수 있다.
//   사용: node tools/deploy/gsheet-sync-bundle.js <저장소> <출력 폴더>
//     → <출력>/supabase/functions/{gsheet-sync/index.ts, _shared/*} + 파일별 sha256 · 묶음 지문 출력.
//   확인: <출력>/tools/qa/gsheet-fn-smoke.ts 도 복사하므로 그 폴더에서 Deno 연습 실행을 돌리면 "배포할 그대로"를 시험한다.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'gsheet-sync-bundle');
const SH = path.join(ROOT, 'supabase/functions/_shared'), FN = path.join(ROOT, 'supabase/functions/gsheet-sync');
const rd = f => fs.readFileSync(f, 'utf8');
const die = m => { console.error('멈춤: ' + m); process.exit(1); };

function trimSeocho(src) {
  const L = src.split('\n');
  const a = L.indexOf('function reqTimeOf(memo) {'), b = L.findIndex(l => l.startsWith('function fixedSusp(block)'));
  if (a < 0 || b < a || !/^const EPOCH/.test(L[6]) || !/^const s = /.test(L[8])) die('seocho-ct.js 모양이 예상과 다름(잘라 낼 자리를 못 찾음) — 이 스크립트를 고친다');
  const body = L.slice(a, b).filter(l => !l.trimStart().startsWith('// [web]'));
  // 객실구분 줄이기(typeLabel) — 내일 청소표 자동 생성(clean-make-core)이 화면과 같은 함수를 쓴다(원칙 4). 혼자 쓰는 함수라 그대로 잘라 붙인다
  const t0 = L.indexOf('function typeLabel(type, b) {   // 혼자 쓰는 함수(모듈 위쪽 도우미 · 상수를 쓰지 않음 — 서버 묶음이 이 함수만 잘라 쓸 수 있게)');
  const t1 = t0 < 0 ? -1 : L.findIndex((l, i) => i > t0 && l === 'return {') - 1;   // typeLabel은 모듈 맨 끝(return { 바로 앞) — 그 앞 줄 '}'까지
  if (t0 < 0 || t1 < t0 || L[t1] !== '}') die('seocho-ct.js typeLabel을 찾지 못함 — 이 스크립트를 고친다');
  return ['/* 서버 배포판(2026-12-09): 서버 함수 gsheet-sync는 OPS.SeochoCT.learnFromCleanSheet만 쓴다. 저장소 원본은 supabase/functions/_shared/seocho-ct.js(= js/seocho-ct.js 사본) */',
    '(function (G) {', 'const OPS = G.OPS = G.OPS || {};', 'OPS.SeochoCT = function() {', ...L.slice(6, 9), ...body,
    ...L.slice(t0, t1 + 1), 'return {', 'learnFromCleanSheet: learnFromCleanSheet,', 'typeLabel: typeLabel', '};', '}();', '})(typeof window !== "undefined" ? window : globalThis);', ''].join('\n');
}
function trimRooms(src) {
  const i = src.indexOf('    // [web] 2026-12-29 결정 596(0118): 청소표 메모 글을 저장'), j = src.indexOf('    // [web] 2026-12-08 0028 예약자 정보'), k = src.indexOf('    // 파일 한 개를 읽어 종류를 판별한다');
  if (i < 0 || j < i || k < 0 || k > i || src.indexOf('    // 청소표: 그날 실제 청소 유형') < i) die('rooms.js 모양이 예상과 다름 — 이 스크립트를 고친다');
  return src.slice(0, k) + src.slice(i, j).trimEnd().replace(/,$/, '') + '\n  };\n})(typeof window !== "undefined" ? window : globalThis);\n';
}

const files = {
  'gsheet-sync/index.ts': rd(path.join(FN, 'index.ts')),
  '_shared/common.ts': rd(path.join(SH, 'common.ts')),
  '_shared/clean-sync-core.js': rd(path.join(SH, 'clean-sync-core.js')),
  '_shared/clean-make-core.js': rd(path.join(SH, 'clean-make-core.js')),
  '_shared/name-near.js': rd(path.join(SH, 'name-near.js')),
  '_shared/clean-adapter.js': rd(path.join(SH, 'clean-adapter.js')),
  '_shared/rooms.js': trimRooms(rd(path.join(SH, 'rooms.js'))),
  '_shared/seocho-ct.js': trimSeocho(rd(path.join(SH, 'seocho-ct.js'))),
  '_shared/settle-clean.js': rd(path.join(ROOT, 'js/settle/clean.js')),   // 저장소 원본 그대로(_shared/settle-clean.js는 저장소 안 연결용 껍데기)
};
// 배포 도구에 파일 내용을 그대로 옮겨 넣어야 해서 주석만 있는 줄 · 파일 맨 앞 설명 덩어리 · 빈 줄을 뺀다(코드 줄은 글자 그대로 — 2026-12-23)
const lean = t => t.replace(/^\/\*[\s\S]*?\*\/\n/, '').split('\n').filter(l => l.trim() && !/^\s*\/\//.test(l)).join('\n') + '\n';
Object.keys(files).forEach(n => { files[n] = lean(files[n]); });
const all = crypto.createHash('sha256');
Object.keys(files).sort().forEach(n => {
  const p = path.join(OUT, 'supabase/functions', n);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, files[n]);
  const h = crypto.createHash('sha256').update(files[n]).digest('hex');
  all.update(n + '\0' + h + '\0');
  console.log(h.slice(0, 16) + '  ' + String(Buffer.byteLength(files[n])).padStart(6) + 'B  ' + n);
});
fs.mkdirSync(path.join(OUT, 'tools/qa'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'tools/qa/gsheet-fn-smoke.ts'), path.join(OUT, 'tools/qa/gsheet-fn-smoke.ts'));
console.log('묶음 지문 ' + all.digest('hex').slice(0, 16) + ' — PR 설명 · 배포 기록에 적는다. 배포: entrypoint gsheet-sync/index.ts, verify_jwt 끔');
