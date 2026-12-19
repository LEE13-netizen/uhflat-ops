// 업무 채팅 글 해석 1차 규칙(js/chatparse.js, 결정 293 = 가 · 294 = 라) — 브라우저 없이 함수만 시험한다
//   ① 서버 함수 사본(supabase/functions/_shared/chatparse.js)이 원본과 같은 글자
//   ② 불출 · 하자 · 분실물 · 인수인계 · 해석 안 함 · 부정 · 호수 없음(need) · 시각/가격/수량은 호수 아님 · 두 동 같은 호수 = 근무 동 → 소속 동 → need bld
//   ⑤ 이미 한 불출(결정 331 = 가): "남겼어 · 놓고 왔어 · 넣어 둠" = deliv + done · 요청 말투("넣어 주세요")는 done 없음 · 하자 · 고침은 그대로
//   ③ 결과 모양(C와 맞춘 칸 이름) · 원문이 결과에 없음
const fs = require('fs'), path = require('path');
const ROOT = process.env.S && fs.existsSync(path.join(process.env.S, 'site/js')) ? path.resolve(fs.realpathSync(path.join(process.env.S, 'site/js')), '..') : path.resolve(__dirname, '..', '..');   // run-all은 시험을 임시 폴더로 복사해 돌림 → site/js 연결에서 저장소 자리를 찾음
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const P = require(path.join(ROOT, 'js/chatparse.js'));
const a = fs.readFileSync(path.join(ROOT, 'js/chatparse.js'), 'utf8'), b = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/chatparse.js'), 'utf8');
rec('① 서버 사본 = 원본', a === b, a === b ? '같음' : 'cp js/chatparse.js supabase/functions/_shared/chatparse.js 필요');
const rooms = ['main-1713', 'main-1203', 'main-1207', 'annex-1405', 'annex-1713', 'main-913'];
const C = [
  ['1713호 생수 3병 부탁드려요', { kind: 'deliv', rid: 'main-1713', items: [{ id: 'water', qty: 3 }] }],
  ['1713 water 3', { kind: 'deliv', room: '1713', items: [{ id: 'water', qty: 3 }], lang: 'en' }],
  ['1713 수건 교체', { kind: 'deliv', items: [{ id: 'swap', qty: 1 }] }],
  ['14시까지 1203 수건 2장 문고리', { kind: 'deliv', rid: 'main-1203', items: [{ id: 'big', qty: 2 }], how: 'hang' }],
  ['913 생수 세 병, 수건 2', { kind: 'deliv', items: [{ id: 'water', qty: 3 }, { id: 'big', qty: 2 }] }],
  ['1405 세면대 물 안 내려가요', { kind: 'defect', rid: 'annex-1405', items: [] }],
  ['1405 에어컨 안 켜져요 긴급', { kind: 'defect', urgent: true }],
  ['1207 충전기 두고 감', { kind: 'lost', rid: 'main-1207' }],
  ['다음 근무에 1203 확인 부탁', { kind: 'hand' }],
  ['1713 생수 3병 드렸어요', { kind: 'deliv', done: true }],   // 2026-12-19 결정 331 = 가: 이미 한 불출 = 완료로 기록(예전 기대값 none)
  ['1405 고쳤어요', { kind: 'none' }],
  ['생수 2병 부탁', { kind: 'none', need: 'room' }],
  ['점심 먹고 올게요', { kind: 'none' }],
  ['30,000원 결제 1203', { kind: 'none', room: '' }],
  ['10:30에 1713 생수', { kind: 'deliv', room: '1713' }],
  // 2026-12-18 대표 지시 "자유 글 정리" 2: 인사 · 짧은 답 = 대화(chat), 호수 · 요청이 먼저
  ['감사합니다', { kind: 'chat' }], ['넵!', { kind: 'chat' }], ['thank you', { kind: 'chat' }], ['ㅋㅋ', { kind: 'chat' }], ['확인했습니다', { kind: 'chat' }],
  ['1713 감사합니다, 수건 좀', { kind: 'deliv', room: '1713' }], ['수고하세요 생수 부탁', { kind: 'none', need: 'room' }]
];
let bad = [];
for (const [t, want] of C) {
  const g = P.parse(t, { rooms, bld: 'main' });
  const ok = Object.keys(want).every(k => JSON.stringify(g[k]) === JSON.stringify(want[k]));
  if (!ok) bad.push(t + ' → ' + JSON.stringify(g));
}
rec('② 낱말 규칙 ' + C.length + '문장', !bad.length, bad.join(' | ') || '모두 맞음');
const g1 = P.parse('1713 생수 3병', { rooms, bld: 'annex', home: 'main' }), g2 = P.parse('1713 생수 3병', { rooms }), g3 = P.parse('1713 생수 3병', { rooms, home: 'annex' }), g4 = P.parse('1405 생수 3병', { rooms });
rec('② 두 동 같은 호수: 근무 동 → 소속 동 → 못 정하면 need bld(rid 빈칸)', g1.rid === 'annex-1713' && !g1.need && g3.rid === 'annex-1713' && g2.rid === '' && g2.room === '1713' && g2.need === 'bld' && g2.kind === 'deliv' && g4.rid === 'annex-1405' && !g4.need,
  g1.rid + ' / ' + g3.rid + ' / "' + g2.rid + '" ' + g2.need + ' / ' + g4.rid);
const gx = P.parse('1713 마실 거 좀', { rooms, extra: [{ phrase: '마실 거', kind: 'deliv', item: 'water' }] }), gy = P.parse('1713 마실 거 좀', { rooms });
// ④ 청소 요청(대표 결정 326 = 가): 대표가 든 예 그대로 + 범위 · from만 · 오후로 보는 시각 · 내일 · 불출과 구분
const K = [
  ['1203호 재실정비 + 쓰레기 수거 요청', { kind: 'clean', rid: 'main-1203', kinds: ['정비', '쓰레기 수거'], from: '', to: '', only: '' }],
  ['1203 수건만', { kind: 'clean', rid: 'main-1203', kinds: [], only: 'towel' }],
  ['1203 재실 11~15', { kind: 'clean', from: '11:00', to: '15:00', kinds: ['정비'] }],
  ['1203 정비 11:00~18:00', { kind: 'clean', from: '11:00', to: '18:00' }],
  ['1203 청소 15~', { kind: 'clean', from: '15:00', to: '' }],
  ['1203 정비 3시부터', { kind: 'clean', from: '15:00', pm: true }],
  ['1203 청소 1~3', { kind: 'clean', from: '13:00', to: '15:00', pm: true }],
  ['1203 전체 재실 부탁', { kind: 'clean', kinds: ['전체 정비'] }],
  ['1203 청소 안 함', { kind: 'clean', only: 'none', kinds: [] }],
  ['1203 내일 재실 11~15', { kind: 'clean', need: 'check' }],
  ['1203 쓰레기 수거 부탁', { kind: 'deliv' }], ['1713 생수 3병', { kind: 'deliv' }], ['재실 11~15', { kind: 'none' }]
];
const kb = [];
for (const [t, want] of K) { const g = P.parse(t, { rooms, bld: 'main' }); if (!Object.keys(want).every(k => JSON.stringify(g[k]) === JSON.stringify(want[k]))) kb.push(t + ' → ' + JSON.stringify(g)); }
rec('④ 청소 요청 ' + K.length + '문장(326)', !kb.length, kb.join(' | ') || '모두 맞음');
rec('② 사람이 더한 사전(0078 chat_dict)도 같이 씀', gx.kind === 'deliv' && JSON.stringify(gx.items) === '[{"id":"water","qty":1}]' && gy.kind === 'none', JSON.stringify(gx.items) + ' / 없을 때 ' + gy.kind);
// ⑤ 이미 한 불출(결정 331 = 가)
const DN = [
  ['1111 생수 3 남겼어', { kind: 'deliv', rid: 'main-1111', done: true }], ['1111 생수 3병 놓고 왔어요', { kind: 'deliv', done: true }], ['1713 수건 2장 넣어 둠', { kind: 'deliv', done: true }],
  ['1713 생수 넣어 드렸어요', { kind: 'deliv', done: true }], ['1405 수건 걸어 뒀습니다', { kind: 'deliv', done: true }], ['1713 생수 갖다 놨어요', { kind: 'deliv', done: true }],
  ['1713 생수 3병 넣어 주세요', { kind: 'deliv', done: undefined }], ['1111 생수 3', { kind: 'deliv', done: undefined }], ['1713 고쳤어요', { kind: 'none' }],
  ['생수 3병 남겼어요', { kind: 'none', need: 'room', done: true }], ['1713 변기 막혔어요 수건 갖다 놨어요', { kind: 'defect' }]
];
const db = [];
for (const [t, want] of DN) { const g = P.parse(t, { rooms: rooms.concat(['main-1111']), bld: 'main' }); if (!Object.keys(want).every(k => JSON.stringify(g[k]) === JSON.stringify(want[k]))) db.push(t + ' → ' + JSON.stringify(g)); }
rec('⑤ 이미 한 불출 ' + DN.length + '문장(331)', !db.length, db.join(' | ') || '모두 맞음');
const keys = Object.keys(P.parse('1713 생수 3병', { rooms, bld: 'main' })).sort().join(',');
rec('③ 결과 칸(C와 같은 이름) · 원문 없음', keys === 'en,how,item,items,kind,ko,lang,ok,qty,rid,room,src,urgent' && !JSON.stringify(P.parse('1713 생수 3병 부탁', { rooms })).includes('부탁'), keys);
const f = R.filter(x => !x).length;
console.log(f ? `ui-chatparse: ${f}개 실패` : `ui-chatparse: ALL PASS (${R.length})`);
process.exit(f ? 1 : 0);
