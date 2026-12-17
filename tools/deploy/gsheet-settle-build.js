// 정산 연동 스크립트(tools/gsheet-push/Settle.gs)의 "정산 엔진 사본" 칸을 저장소 원본(js/settle/recon.js)에서 글자 그대로 다시 채운다.
//   왜: 결정 270 · 272 — 예약표는 구글 안에서 정산 엔진 그대로 읽고 정산 값만 OPS로 보낸다. 파일 올리기와 같은 결과가 나오도록 엔진을 손으로 옮기지 않는다.
//   사용: node tools/deploy/gsheet-settle-build.js <저장소>          → Settle.gs의 사본 칸을 고쳐 씀
//         node tools/deploy/gsheet-settle-build.js <저장소> --check  → 사본이 원본과 다르면 실패(run-all 시험이 부름)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), CHECK = process.argv.includes('--check');
const GS = path.join(ROOT, 'tools/gsheet-push/Settle.gs');
const A = '// ==== 정산 엔진 사본 시작', B = '// ==== 정산 엔진 사본 끝';
const src = fs.readFileSync(path.join(ROOT, 'js/settle/recon.js'), 'utf8').replace(/\s+$/, '');
const want = A + ' — 자동 생성(tools/deploy/gsheet-settle-build.js), 손으로 고치지 않는다. 원본 js/settle/recon.js\n' + src + '\n' + B;
const gs = fs.readFileSync(GS, 'utf8'), i = gs.indexOf(A), j = gs.indexOf(B);
if (i < 0 || j < i) { console.error('Settle.gs에 사본 칸 표시가 없음'); process.exit(1); }
const next = gs.slice(0, i) + want + gs.slice(j + B.length);
if (CHECK) { if (next !== gs) { console.error('Settle.gs 정산 엔진 사본이 js/settle/recon.js와 다름 — node tools/deploy/gsheet-settle-build.js . 를 돌린다'); process.exit(1); } console.log('정산 엔진 사본 = 원본'); }
else { fs.writeFileSync(GS, next); console.log('Settle.gs 정산 엔진 사본 갱신 ' + src.split('\n').length + '줄'); }
