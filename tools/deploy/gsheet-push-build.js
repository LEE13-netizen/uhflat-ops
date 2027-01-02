// 보내기 스크립트(tools/gsheet-push/Code.gs)의 "예약표 해석 사본" 칸을 저장소 원본(js/seocho-ct.js)에서 기계적으로 다시 채운다.
//   왜: 대표 결정 91 = 나 — 예약표 메모는 구글 안 스크립트가 해석하고 결과만 OPS로 보낸다. 파일 올리기와 같은 결과가 나오도록
//       해석 코드는 손으로 옮기지 않고 원본의 readSheet · readStays · idKeys · guestOf · stayStart · stayEnd 줄을 글자 그대로 복사한다("// [web]" 주석 줄만 뺌).
//   사용: node tools/deploy/gsheet-push-build.js <저장소>          → Code.gs의 사본 칸을 고쳐 씀
//         node tools/deploy/gsheet-push-build.js <저장소> --check  → 사본이 원본과 다르면 실패(run-all 시험이 부름)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), CHECK = process.argv.includes('--check');
const GS = path.join(ROOT, 'tools/gsheet-push/Code.gs');
const A = '// ==== 예약표 해석 사본 시작', B = '// ==== 예약표 해석 사본 끝';
function block(src) {
  const L = src.split('\n');
  const a = L.findIndex(l => l.startsWith('const EPOCH')), b = L.findIndex(l => l.startsWith('function generate('));
  if (a < 0 || b < a || L.indexOf('function readSheet(ws) {') < a || L.indexOf('function guestOf(cm) {') < a || L.indexOf('function stayEnd(room, cell) {') > b) throw new Error('js/seocho-ct.js 모양이 예상과 다름 — gsheet-push-build.js를 고친다');
  const body = L.slice(a, b).filter(l => !l.trimStart().startsWith('// [web]'));
  return [A + ' — 자동 생성(tools/deploy/gsheet-push-build.js), 손으로 고치지 않는다. 원본 js/seocho-ct.js',
    'var CT_ = (function () {', ...body,
    'return { readStays: readStays, guestOf: guestOf, houseName: houseName, nameLabel: t => FL_LB.test(t) || NAME_LB.test(t) || NAME_LB2.test(t), contactOf: contactOf, msgOf: msgOf, msgShape: msgShape, resNoKnown: resNoKnown, cardLike: cardLike, otaOn: otaOn, stayStart: stayStart, stayEnd: stayEnd, addDays: addDays };', '})();', B].join('\n');
}
const gs = fs.readFileSync(GS, 'utf8'), want = block(fs.readFileSync(path.join(ROOT, 'js/seocho-ct.js'), 'utf8'));
const i = gs.indexOf(A), j = gs.indexOf(B);
if (i < 0 || j < i) { console.error('Code.gs에 사본 칸 표시가 없음'); process.exit(1); }
const next = gs.slice(0, i) + want + gs.slice(j + B.length);
if (CHECK) { if (next !== gs) { console.error('Code.gs 예약표 해석 사본이 js/seocho-ct.js와 다름 — node tools/deploy/gsheet-push-build.js . 를 돌린다'); process.exit(1); } console.log('예약표 해석 사본 = 원본'); }
else { fs.writeFileSync(GS, next); console.log('Code.gs 예약표 해석 사본 갱신 ' + want.split('\n').length + '줄'); }
