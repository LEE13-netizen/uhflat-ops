// 0072 서버 함수 gsheet-settle 배포 묶음 — 배포는 이 결과물로만 한다(운영 · 시험 같음). 저장소 파일을 글자 그대로 복사하고 지문을 낸다.
//   사용: node tools/deploy/gsheet-settle-bundle.js <저장소> <출력 폴더>  → <출력>/supabase/functions/{gsheet-settle/index.ts, _shared/*}
//   배포: entrypoint gsheet-settle/index.ts, verify_jwt 끔(스크립트 비밀 머리글로 확인)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'gsheet-settle-bundle');
const names = ['gsheet-settle/index.ts', '_shared/common.ts', '_shared/settle-sync-core.js', '_shared/clean-settle-core.js'];
const all = crypto.createHash('sha256');
names.forEach(n => {
  const s = fs.readFileSync(path.join(ROOT, 'supabase/functions', n), 'utf8'), p = path.join(OUT, 'supabase/functions', n);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s);
  const h = crypto.createHash('sha256').update(s).digest('hex'); all.update(n + '\0' + h + '\0');
  console.log(h.slice(0, 16) + '  ' + String(Buffer.byteLength(s)).padStart(6) + 'B  ' + n);
});
console.log('묶음 지문 ' + all.digest('hex').slice(0, 16) + ' — PR 설명 · 배포 기록에 적는다');
