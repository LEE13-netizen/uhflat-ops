// 서버 함수 push-send(웹 푸시 보내기) 배포 묶음 — 저장소 파일을 글자 그대로 복사하고 지문을 낸다(운영 · 시험 같음)
//   사용: node tools/deploy/push-send-bundle.js <저장소> <출력 폴더>  → <출력>/supabase/functions/{push-send/index.ts, _shared/*}
//   배포: entrypoint push-send/index.ts, verify_jwt 끔(함수가 x-ops-secret · 로그인 토큰을 직접 확인 — 켜면 DB 트리거가 401). VAPID 키는 Vault에 그대로(배포가 바꾸지 않음). 운영 배포는 Ops 신호 뒤
//   되돌리기: 앞 커밋을 git worktree로 꺼내 같은 명령(push-check.js가 없던 판도 만들어짐) → 그 묶음을 배포
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'push-send-bundle');
const names = ['push-send/index.ts', '_shared/common.ts', '_shared/webpush.js', '_shared/push-check.js'].filter(n => n !== '_shared/push-check.js' || fs.existsSync(path.join(ROOT, 'supabase/functions', n)));
const all = crypto.createHash('sha256');
names.forEach(n => {
  const s = fs.readFileSync(path.join(ROOT, 'supabase/functions', n), 'utf8'), p = path.join(OUT, 'supabase/functions', n);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s);
  const h = crypto.createHash('sha256').update(s).digest('hex'); all.update(n + '\0' + h + '\0');
  console.log(h.slice(0, 16) + '  ' + String(Buffer.byteLength(s)).padStart(6) + 'B  ' + n);
});
console.log('묶음 지문 ' + all.digest('hex').slice(0, 16) + ' — PR 설명 · 배포 기록에 적는다');
