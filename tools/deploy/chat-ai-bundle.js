// 서버 함수 chat-ai(업무 채팅 AI 보조, 결정 294) 배포 묶음 — 저장소 파일을 글자 그대로 복사하고 지문을 낸다(운영 · 시험 같음)
//   사용: node tools/deploy/chat-ai-bundle.js <저장소> <출력 폴더>  → <출력>/supabase/functions/{chat-ai/index.ts, _shared/*}
//   로컬 형 검사: 이 묶음을 만든 뒤 <출력>/supabase/functions/chat-ai 에서 deno check index.ts
//   배포: entrypoint chat-ai/index.ts, verify_jwt 끔(함수가 x-ops-secret · 로그인 토큰을 직접 확인). 비밀 ANTHROPIC_API_KEY(대표가 직접). 운영 배포는 Ops 승인 뒤
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || 'chat-ai-bundle');
const names = ['chat-ai/index.ts', '_shared/common.ts', '_shared/chat-ai-core.js', '_shared/desk.js'].concat(fs.existsSync(path.join(ROOT, 'supabase/functions/_shared/chatparse.js')) ? ['_shared/chatparse.js'] : []);   // chatparse.js = 세션 B의 규칙 사본(PR #562, 있을 때만)
// desk.js는 이 함수가 쓰는 사전 부분(ITEMS · TASKS · METHODS · itemName · methodName)만 기계적으로 잘라 낸다 — 코드 줄은 글자 그대로
function trimDesk(src) {
  const L = src.split('\n'), b = L.findIndex(l => l.startsWith('  const methodName = '));
  if (b < 20 || !L[b - 1].startsWith('  const itemName = ')) { console.error('멈춤: desk.js 모양이 예상과 다름 — 이 스크립트를 고친다'); process.exit(1); }
  return [...L.slice(0, b + 1), '', '  OPS.Desk = { ITEMS, TASKS, METHODS, itemName, methodName };', '})(typeof window !== "undefined" ? window : globalThis);', ''].join('\n');
}
const all = crypto.createHash('sha256');
names.forEach(n => {
  // _shared/desk.js는 저장소에 두지 않는다 — 품목 사전 원본 js/desk.js(불출 화면과 한 곳)에서 잘라 만든다
  let s = fs.readFileSync(n === '_shared/desk.js' ? path.join(ROOT, 'js/desk.js') : path.join(ROOT, 'supabase/functions', n), 'utf8'); const p = path.join(OUT, 'supabase/functions', n);
  if (n === '_shared/desk.js') s = trimDesk(s);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s);
  const h = crypto.createHash('sha256').update(s).digest('hex'); all.update(n + '\0' + h + '\0');
  console.log(h.slice(0, 16) + '  ' + String(Buffer.byteLength(s)).padStart(6) + 'B  ' + n);
});
console.log('묶음 지문 ' + all.digest('hex').slice(0, 16) + ' — PR 설명 · 배포 기록에 적는다');
