// 2026-12-29 결정 596(0118): 청소표 메모 글 다듬기(OPS.Rooms.sheetMemo — 가림 · 길이)와 같은 줄 빼기(OPS.SheetMemo.strip). 값은 모두 지어낸 것
const root = process.argv[2] || __dirname + '/../..'; globalThis.OPS = {}; require(root + '/js/rooms.js'); require(root + '/web/sheet-memo.js');
const M = v => OPS.Rooms.sheetMemo(v), S = OPS.SheetMemo.strip; let bad = 0; const eq = (n, a, b) => { const ok = a === b; if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${n}${ok ? '' : ' — ' + JSON.stringify(a)}`); };
eq('정비 지시 · 시각 · 방 번호는 그대로', M('13시 체크아웃\r\n신 1901 → 신1902 룸이동\n11-15 · 12/25~12/28'), '13시 체크아웃\n신 1901 → 신1902 룸이동\n11-15 · 12/25~12/28');
eq('전화 · 해외 전화 · 카드 꼴', M('010-0000-0000 / +82 10 0000 0000 / 0000 0000 0000 0000'), '(연락처) / (연락처) / (연락처)');
eq('이메일', M('메일 fake.name+1@example.co.kr 로'), '메일 (이메일) 로');
eq('비번 꼴', M('비번 1234* / 비밀번호는 9999 / 1901호: 12345 / 문 4321*'), '비번 [가림] / 비밀번호는 [가림] / 1901호: [가림] / 문 [가림]');
eq('빈 글', M('  \n '), ''); eq('보이지 않는 글자', M('가\u202e나\u0007'), '가 나');
const L = M('가'.repeat(990) + '😀'.repeat(20)); eq('1,000자까지 · 잘렸다고 표시 · 글자가 반으로 안 잘림', L.length <= 1000 && L.endsWith('\n… (뒤는 청소표에서)') && !/[\ud800-\udbff](?![\udc00-\udfff])/.test(L), true);
eq('1,000자는 그대로', M('나'.repeat(1000)).length, 1000);
eq('같은 줄은 한 번만', S('욕실만 정비\n수건 문고리', ['수건 문고리']), '욕실만 정비'); eq('전부 같으면 없음(띄어쓰기 · 점 차이)', S('수건, 문고리.', ['수건 문고리']), '');
eq('고정 메모 머리만 남으면 뺌', S('★고정메모★\n침구 주 1회', ['침구 주 1회']), ''); eq('다른 글이면 그대로', S('가\n나', ['다', null]), '가\n나'); eq('일부만 겹치는 글은 지우지 않음', S('수건 문고리에', ['수건']), '수건 문고리에');
console.log('청소표 메모 시험: ' + (bad ? '실패' : '통과')); process.exit(bad ? 1 : 0);
