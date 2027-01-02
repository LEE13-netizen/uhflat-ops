// 0045 서버 함수 gsheet-resv 배포 묶음 — 배포는 이 결과물로만 한다(운영 · 시험 같음). 저장소 파일을 글자 그대로 복사하고 지문을 낸다.
//   사용: node tools/deploy/gsheet-resv-bundle.js <저장소> <출력 폴더>  → <출력>/supabase/functions/{gsheet-resv/index.ts, _shared/*}
//   배포: entrypoint gsheet-resv/index.ts, verify_jwt 끔(스크립트 비밀 머리글로 확인)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'gsheet-resv-bundle');
// seocho-ct.js는 이 함수가 쓰는 부분(EPOCH ~ generate 끝: 해석 · 지문 · stayStart · stayEnd · generate · guestOf)만 기계적으로 잘라 낸다("// [web]" 주석 줄만 뺌, 코드는 글자 그대로)
function trimSeocho(src) {
  const L = src.split('\n');
  const a = L.findIndex(l => l.startsWith('const EPOCH')), b = L.indexOf('function reqTimeOf(memo) {');
  if (a !== 6 || b < a || L.findIndex(l => l.startsWith('function generate(')) > b) { console.error('멈춤: seocho-ct.js 모양이 예상과 다름 — 이 스크립트를 고친다'); process.exit(1); }
  return ['/* 서버 배포판(gsheet-resv): OPS.SeochoCT의 generate · stayStart · stayEnd · guestOf만. 원본 supabase/functions/_shared/seocho-ct.js(= js/seocho-ct.js) */',
    ...L.slice(0, 6), ...L.slice(a, b).filter(l => !l.trimStart().startsWith('// [web]')),
    'return { stayStart: stayStart, stayEnd: stayEnd, readStays: readStays, generate: generate, guestOf: guestOf, msgShape: msgShape, resNoKnown: resNoKnown, cardLike: cardLike, BLDG: BLDG, addDays: addDays };', '}();', '})(typeof window !== "undefined" ? window : globalThis);', ''].join('\n');
}
const names = ['gsheet-resv/index.ts', '_shared/common.ts', '_shared/seocho-ct.js', '_shared/rooms.js', '_shared/resv-sync-core.js'];
const all = crypto.createHash('sha256');
names.forEach(n => {
  let s = fs.readFileSync(path.join(ROOT, 'supabase/functions', n), 'utf8'); const p = path.join(OUT, 'supabase/functions', n);
  if (n === '_shared/seocho-ct.js') s = trimSeocho(s);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s);
  const h = crypto.createHash('sha256').update(s).digest('hex'); all.update(n + '\0' + h + '\0');
  console.log(h.slice(0, 16) + '  ' + String(Buffer.byteLength(s)).padStart(6) + 'B  ' + n);
});
console.log('묶음 지문 ' + all.digest('hex').slice(0, 16) + ' — PR 설명 · 배포 기록에 적는다');
