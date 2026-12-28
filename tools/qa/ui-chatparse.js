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
// ⑦ 글에 쓴 동 · 현장 줄임(단톡 대조 2026-12-19 — 문장은 가짜): 글의 동이 근무 동보다 먼저, 큰·작·바스·페이스 + 숫자, big · large · small
{
  const RB = ['main-1405', 'annex-1405', 'main-1203', 'annex-1203', 'main-1204', 'annex-1204', 'main-914', 'annex-914', 'main-307', 'annex-307', 'main-1823', 'annex-1823'];
  const B = [
    ['신관 1405 수건 2장 부탁드립니다', { kind: 'deliv', rid: 'annex-1405', items: [{ id: 'big', qty: 2 }] }],
    ['신 1405 생수 2병', { kind: 'deliv', rid: 'annex-1405' }], ['신1405 생수 2', { kind: 'deliv', rid: 'annex-1405' }],
    ['new 914 - big 2 please', { kind: 'deliv', rid: 'annex-914', items: [{ id: 'big', qty: 2 }] }],
    ['main 307 2large please', { kind: 'deliv', rid: 'main-307', items: [{ id: 'big', qty: 2 }] }],
    ['new 1823 4small + ring the bell pls', { kind: 'deliv', rid: 'annex-1823', items: [{ id: 'small', qty: 4 }] }],
    ['본관 1405 생수 2', { kind: 'deliv', rid: 'main-1405' }, 'annex'], ['1405 생수 2', { kind: 'deliv', rid: 'annex-1405' }, 'annex'],
    ['신관 1405 큰 1 작 3 불출 부탁드립니다', { kind: 'deliv', items: [{ id: 'big', qty: 1 }, { id: 'small', qty: 3 }] }],
    ['본관 1203 큰수2 작수 2부탁드립니다', { kind: 'deliv', rid: 'main-1203', items: [{ id: 'big', qty: 2 }, { id: 'small', qty: 2 }] }],
    ['신관 1203 페이스2장 바스 2장 전달 가능할까요', { kind: 'deliv', items: [{ id: 'small', qty: 2 }, { id: 'big', qty: 2 }] }],
    ['신관 1405 변기 막혔어요', { kind: 'defect', rid: 'annex-1405' }],
    ['신관 1405 바스 4장 완료된 건이라 따로 진행 안 주셔도 됩니다', { kind: 'none' }], ['big!', { kind: 'chat' }], ['small', { kind: 'chat' }], ['접시 큰거 1개 1405', { kind: 'none' }], ['1405 작업 3시', { kind: 'none' }], ['본인 1405 생수', { kind: 'deliv', rid: 'main-1405' }]
  ];
  const bb = [];
  for (const [t, want, wb] of B) { const g = P.parse(t, { rooms: RB, bld: wb || 'main' }); if (!Object.keys(want).every(k => JSON.stringify(g[k]) === JSON.stringify(want[k]))) bb.push(t + ' → ' + JSON.stringify(g)); }
  const m1 = P.parseMany('신관 1203, 1204 생수 2병', { rooms: RB, bld: 'main' }), m2 = P.parseMany('신관 1203 생수 2, 본관 1204 수건 3', { rooms: RB, bld: 'main' });
  const mok = m1.kind === 'multi' && m1.list[1].rid === 'annex-1204' && m2.kind === 'multi' && m2.list[0].rid === 'annex-1203' && m2.list[1].rid === 'main-1204';
  if (!mok) bb.push('여러 건 동 → ' + JSON.stringify(m1.list && m1.list.map(x => x.rid)) + ' / ' + JSON.stringify(m2.list && m2.list.map(x => x.rid)));
  rec('⑦ 글에 쓴 동 · 현장 줄임 ' + (B.length + 2) + '문장', !bb.length, bb.join(' | ') || '모두 맞음');
}
// ⑧ 단톡 재생 F1 · F6(2026-12-20, 문장은 가짜 — 같은 꼴로 다시 씀): "분실물 · 세탁물 · 음식물 · 우편물 · 건물 · 물품"의 "물"은 생수가 아님,
//    방 번호 바로 뒤 "분실물 · 시계"는 단위가 아님, 호수만 쓴 글(사진 앞 한 줄)은 대화(AI · 확인 필요에 안 감)
{
  const RF = ['main-1201', 'main-1202', 'annex-1203', 'main-1203', 'annex-1210', 'main-613', 'main-1714'];
  const F = [
    ['본관 1201호 분실물 두고 갔다고 하십니다', { kind: 'lost', rid: 'main-1201', items: [] }],
    ['본관 1202호 세탁물입니다', { kind: 'none', items: [] }],
    ['신관 1203 주방 음식물 정리 부탁드립니다', { items: [] }],
    ['우편물 왔습니다', { kind: 'none', items: [] }], ['1202 물품 갯수 맞춰 주세요', { items: [] }],
    ['본관 1201 분실물', { kind: 'lost', rid: 'main-1201' }], ['본관 1201. 시계 있습니다', { kind: 'lost', rid: 'main-1201' }],
    ['본관 1202 물 4병 부탁드립니다', { kind: 'deliv', items: [{ id: 'water', qty: 4 }] }], ['본관 1202 수건 2 물 2', { kind: 'deliv', items: [{ id: 'water', qty: 2 }, { id: 'big', qty: 2 }] }],
    ['본관 1202 물2개', { kind: 'deliv', items: [{ id: 'water', qty: 2 }] }],
    ['본관 1202 세면대 물이 잘안내려갑니다', { kind: 'defect' }], ['본관 1202 화장실 물이 조금씩 세요', { kind: 'defect' }],
    ['신 1210', { kind: 'chat', rid: 'annex-1210' }], ['신1210', { kind: 'chat', rid: 'annex-1210' }], ['본관 613호', { kind: 'chat', rid: 'main-613' }],
    ['1714입니다', { kind: 'chat', room: '1714' }], ['신 1210 호', { kind: 'chat' }],
    ['신 1210 생수 2', { kind: 'deliv', rid: 'annex-1210' }], ['1201 30분 뒤', { kind: 'none', room: '' }]
  ];
  const fb = [];
  for (const [t, want] of F) { const g = P.parseMany(t, { rooms: RF }); if (!Object.keys(want).every(k => JSON.stringify(g[k]) === JSON.stringify(want[k]))) fb.push(t + ' → ' + JSON.stringify(g)); }
  rec('⑧ 단톡 재생 F1 · F6 ' + F.length + '문장', !fb.length, fb.join(' | ') || '모두 맞음');
}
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
// ⑥ 한 글에 요청 여러 개(결정 350 = 가, DB 규칙 0088): 실제 같은 긴 글 10개 — 빠진 요청 0
{
  const RM = []; for (const b of ['main', 'annex']) for (let fl = 2; fl <= 18; fl++) for (let n = 1; n <= 24; n++) RM.push(b + '-' + fl + String(n).padStart(2, '0'));
  const sum = r => (r.kind === 'multi' ? r.list : [r]).map(p => (p.room || '-') + ':' + p.kind + (p.items && p.items.length ? '(' + p.items.map(i => i.id + '×' + i.qty).join('+') + ')' : '') + (p.need ? '[' + p.need + ']' : '') + (p.urgent ? '!' : '')).join(' | ');
  const M = [
    ['1203 생수 2병, 1507 수건 3장, 1810 에어컨 안 돼요', '1203:deliv(water×2) | 1507:deliv(big×3) | 1810:defect'],
    ['1203 생수 2병 수건 3장\n1507 롤휴지 2개', '1203:deliv(water×2+big×3) | 1507:deliv(roll×2)'],
    ['1405 변기 막혔어요 / 1406 세면대 물 안 내려가요 / 1407 생수 4병', '1405:defect | 1406:defect | 1407:deliv(water×4)'],
    ['1712 지갑 두고 갔어요, 1713 생수 3병 급해요', '1712:lost | 1713:deliv(water×3)!'],
    ['1203 재실 11~15, 1204 수건만, 1205 청소 X', '1203:clean | 1204:clean | 1205:clean'],
    ['1203 생수 2병 그리고 1507 다리미 하나 그리고 1810 TV 안 켜져요', '1203:deliv(water×2) | 1507:deliv(iron×1) | 1810:defect'],
    ['1309 베개 2개, 1310 옷걸이 5개, 1311 쓰레기 수거, 1312 tissue 2', '1309:deliv(pillow×2) | 1310:deliv(hanger×5) | 1311:deliv(trash×1) | 1312:deliv(tissue×2)'],
    ['1203 생수 2, 1203 수건 2 부탁해요', '1203:deliv(water×2+big×2)'],   // 같은 방 = 1건(지금 모양)
    ['1203, 1204 생수 2병씩', '1203:deliv(water×2) | 1204:deliv(water×2)'],   // 쉼표로 나란한 호수도 둘 다 확인 필요(2026-12-22 Ops 11기 판단 — 한 방만 기록하면 다른 방이 빠짐)
    ['1203 생수 2병, 1204 수건 2장 11~15 사이', '1203:deliv(water×2) | 1204:deliv(big×2)'],
    ['1203 생수 2병, 1204 수건 2장, 11~15 사이에', '1203:deliv(water×2)[check] | 1204:deliv(big×2)[check]'],   // 누구 것인지 모르는 시각 = 건마다 확인 필요
    ['1203 생수 2병, 1204 수건 2장, 급해요', '1203:deliv(water×2)[check]! | 1204:deliv(big×2)[check]!'],   // 따로 떨어진 "급해요" = 모든 건 긴급 + 확인 필요
    ['1713 생수 3병', '1713:deliv(water×3)']
  ];
  const mb = [];
  for (const [t, want] of M) { const g = P.parseMany(t, { rooms: RM, bld: 'main' }); if (sum(g) !== want) mb.push(JSON.stringify(t) + ' → ' + sum(g)); }
  const one = P.parseMany('1713 생수 3병', { rooms: RM }), oneP = P.parse('1713 생수 3병', { rooms: RM });
  const many = P.parseMany(Array.from({ length: 12 }, (_, i) => (1201 + i) + ' 생수 1병').join(', '), { rooms: RM });
  rec('⑥ 한 글 여러 건 ' + M.length + '문장(350) · 한 건은 parse와 같음 · 10건 넘으면 over', !mb.length && JSON.stringify(one) === JSON.stringify(oneP) && many.list.length === 10 && many.over === 2,
    mb.join(' | ') || '모두 맞음');
}
// ⑦ 재고(결정 389 · 390~397, DB 규칙 0092): 한글 수 · 묻는 글 · 답장 짝짓기 · 호수 있는 불출 그대로 · 단위가 시각 · 호수 · 원이면 재고 아님
{
  const RM = ['main-1203', 'main-1713', 'annex-1405'], ASK = { kind: 'stock', ask: true, lines: [{ id: 'large' }, { id: 'small' }] };
  const S7 = (t, x) => { const g = P.parse(t, Object.assign({ rooms: RM, bld: 'main' }, x || {})); return g.kind === 'stock' ? (g.ask ? 'ask:' : '') + g.b + ':' + g.lines.map(l => l.id + (l.qty != null ? '=' + l.qty : '')).join(',') + (g.need ? '!' + g.need : '') : g.kind; };
  const T = [['수건 전체 재고 확인 부탁드립니다', {}, 'ask:main:large,small'], ['천 장 7백 장', { replyTo: ASK }, 'main:large=1000,small=700'], ['천장 7백장', { replyTo: ASK }, 'main:large=1000,small=700'],
    ['1,000 700', { replyTo: ASK }, 'main:large=1000,small=700'], ['천 장', { replyTo: ASK }, 'main:large=1000!check'],
    ['바스 1000 페이스 700 재고', {}, 'main:large=1000,small=700'], ['신관 바스 재고 1,200장', {}, 'annex:large=1200'], ['생수 3박스 남았어요', {}, 'main:water=3'],
    ['퀸 토퍼 커버 재고 1천2백', {}, 'main:tq=1200'], ['이불 커버 재고 천오백', {}, 'main:dc=1500'], ['이불 재고 몇 개?', {}, 'ask:main:blanket'],
    ['샴푸 리필 재고 18통', { stockItems: [{ id: 'xa', name: '샴푸 리필' }] }, 'main:xa=18'], ['바스 재고 1000', { bld: '' }, ':large=1000!bld'],
    ['1203 생수 2병', {}, 'deliv'], ['1713 수건 3장 부탁', {}, 'deliv'], ['오늘 매출 1000', {}, 'none'], ['바스 재고 1000원', {}, 'none'], ['1203호 재실 11~15', {}, 'clean']];
  const bad = T.filter(([t, x, w]) => S7(t, x) !== w).map(([t, x, w]) => JSON.stringify(t) + ' → ' + S7(t, x) + ' (기대 ' + w + ')');
  rec('⑦ 재고 ' + T.length + '문장(389) · 한글 수 ' + [P.stockNum('천'), P.stockNum('7백'), P.stockNum('1천2백'), P.stockNum('천오백'), P.stockNum('1만')].join('/'), !bad.length && P.stockNum('1천2백') === 1200 && P.stockNum('1만') === 10000, bad.join(' | ') || '모두 맞음');
}
// ⑦-2 재고 11품목(결정 505 · DB 규칙 0104) — 서버 품목표에 새 줄이 있을 때만. 이불 커버 S/Q를 안 쓰면 짐작하지 않고 확인 필요
{ const I = ['dcs', 'dcq', 'mcs', 'mcq', 'pds', 'pdq', 'pc', 'large', 'small', 'dfs', 'dfq'], g = (t, ids) => { const p = P.parse(t, { rooms: ['main-1203'], bld: 'main', now: '09:00', stockIds: ids }); return p.kind + ':' + (p.lines || []).map(l => l.id + (l.qty == null ? '' : '=' + l.qty)).join() + (p.need ? '!' + p.need : ''); };
  const T = [['본관 이불 커버 S 10 이불커버 퀸 20 매트 커버 S 30 매트커버Q 40 재고', 'stock:dcs=10,dcq=20,mcs=30,mcq=40'], ['본관 패드 싱글 5 패드 퀸 6 베개피 7 이불솜 s 8 이불솜 q 9 재고', 'stock:pds=5,pdq=6,pc=7,dfs=8,dfq=9'],
    ['본관 퀸 커버 40 퀸 토퍼 커버 30 재고', 'stock:mcq=70'], ['본관 이불 커버 재고 1500', 'stock:dc=1500!check'], ['본관 이불 커버 재고 몇 장?', 'stock:dcs,dcq']];
  const bad = T.filter(([t, w]) => g(t, I) !== w).map(([t, w]) => t + ' → ' + g(t, I) + ' (' + w + ')'); if (g('본관 퀸 커버 40 재고', ['large', 'mq']) !== 'stock:mq=40') bad.push('0104 전: ' + g('본관 퀸 커버 40 재고', ['large', 'mq']));
  rec('⑦-2 재고 11품목 ' + T.length + '문장 · 0104 전에는 옛 품목 그대로', !bad.length, bad.join(' | ') || '모두 맞음'); }
// ⑨ 수건 세트(2026-12-21 대표 결정 411 = 가): 1세트 = 바스 1 + 페이스 1, "수건"만 = 바스, 숫자 없는 "수건 셋" = 바스 3 + 확인 필요, 재고도 같은 규칙
{
  const S9 = t => { const g = P.parse(t, { rooms, bld: 'main' }); return g.kind === 'stock' ? 'stock:' + g.lines.map(l => l.id + '=' + l.qty).join(',') + (g.need ? '!' + g.need : '')
    : g.kind + ':' + g.items.map(i => i.id + '=' + i.qty).join(',') + (g.need ? '!' + g.need : ''); };
  const T = [['1203 수건 2셋', 'deliv:big=2,small=2'], ['1203 수건 2세트', 'deliv:big=2,small=2'], ['1203 towel 2 sets', 'deliv:big=2,small=2'], ['1203 2 sets of towels', 'deliv:big=2,small=2'],
    ['1203 수건 두 세트', 'deliv:big=2,small=2'], ['1203 수건 세트', 'deliv:big=1,small=1'], ['1203 바스 2 페이스 1', 'deliv:small=1,big=2'], ['1203 수건 3장', 'deliv:big=3'],
    ['1203 수건 셋', 'deliv:big=3!check'], ['1203 수건 2', 'deliv:big=2'], ['1203 생수 2세트', 'deliv:water=2'], ['1203 바스 타월 2세트', 'deliv:big=2'],
    ['1203 수건 2셋 생수 3병', 'deliv:water=3,big=2,small=2'], ['수건 2세트', 'none:!room'],
    ['본관 재고 수건 200세트', 'stock:large=200,small=200'], ['본관 재고 수건 200셋', 'stock:large=200,small=200'], ['본관 재고 수건 200', 'stock:large=200!check'], ['본관 재고 바스 1000 페이스 700', 'stock:large=1000,small=700']];
  const bad = T.filter(([t, w]) => S9(t) !== w).map(([t, w]) => JSON.stringify(t) + ' → ' + S9(t) + ' (기대 ' + w + ')');
  rec('⑨ 수건 세트 ' + T.length + '문장(411)', !bad.length, bad.join(' | ') || '모두 맞음');
}
// ⑩ 큰 수 · 못 읽은 수(2026-12-22 대표 지적 "생수100병이라 적은거 인식 오류" — 문장은 가짜): 99 초과 = 읽은 수 그대로 + 확인 필요, 못 읽으면 1로 하지 않고 확인 필요, 숫자 없으면 1
{
  const RT = ['main-1317', 'main-1203', 'main-1204', 'main-205', 'main-913'];
  const one = g => (g.room || '-') + ':' + g.kind + ':' + (g.items || []).map(i => i.id + '=' + i.qty).join(',') + (g.need ? '!' + g.need : '') + (g.qx ? '{' + g.qx.map(x => x.id + ':' + (x.n == null ? '?' : x.n)).join(',') + '}' : '');
  const S10 = t => { const g = P.parseMany(t, { rooms: RT, bld: 'main' }); return g.kind === 'multi' ? g.list.map(one).join(' | ') : g.kind === 'stock' ? 'stock:' + g.lines.map(l => l.id + '=' + l.qty).join(',') : one(g); };
  const W100 = '1317:deliv:water=100!check{water:100}';
  const T = [
    ['1317호 생수 100병', W100], ['1317호 생수 100병이요', W100], ['1317호 생수100병', W100], ['생수 100병 1317호', W100], ['1317호 100병 생수', W100], ['1317 생수 x100', W100], ['1317 생수 x 100', W100],
    ['1317호 생수 백 병', W100], ['1317호 생수 백병', W100], ['1317 100 bottles water', W100], ['1317 생수를 100병 부탁', W100],
    ['1317호 생수 1,000병', '1317:deliv:water=1000!check{water:1000}'], ['1317 생수 이백 병', '1317:deliv:water=200!check{water:200}'], ['1203 수건 100장', '1203:deliv:big=100!check{big:100}'],
    ['1203 수건 205매', '1203:deliv:big=205!check{big:205}'], ['1203 수건 100세트', '1203:deliv:big=100,small=100!check{big:100,small:100}'], ['1203 생수 100병 남겼어요', '1203:deliv:water=100!check{water:100}'],
    ['1203 바스 1000 페이스 700', '1203:deliv:small=700,big=1000!check{small:700,big:1000}'], ['1203 생수 100병 수건 2장', '1203:deliv:water=100,big=2!check{water:100}'],
    ['1203 생수 99병', '1203:deliv:water=99'], ['1203 생수 2', '1203:deliv:water=2'], ['1203 생수', '1203:deliv:water=1'], ['생수 1203호', '1203:deliv:water=1'], ['생수 1203', '1203:deliv:water=1'],
    ['1203 생수 열두 병', '1203:deliv:water=12'], ['1203 생수 세병', '1203:deliv:water=3'], ['1203 생수 이십 병', '1203:deliv:water=20'], ['1203 생수 500ml 2병', '1203:deliv:water=2'], ['1203 생수 14시까지', '1203:deliv:water=1'],
    ['1203 수건 3장 생수', '1203:deliv:water=1,big=3'], ['1203 3장 수건 2병 생수', '1203:deliv:water=2,big=3'], ['1203 수건 2 시트 2', '1203:deliv:big=2'],
    ['1203 생수 여러 병', '1203:deliv:water=1!check{water:?}'], ['1203 생수 2~3병', '1203:deliv:water=1!check{water:?}'], ['1203 생수 차가운 걸로 100병', '1203:deliv:water=1!check{water:?}'], ['1203 water a hundred bottles', '1203:deliv:water=1!check{water:?}'],
    ['1203, 1204 생수 2병', '1203:deliv:water=2!check | 1204:deliv:water=2!check'], ['1203 생수 1,000병, 1204 수건 2장', '1203:deliv:water=1000!check{water:1000} | 1204:deliv:big=2'],
    ['1203 생수 100병, 1204 수건 2장, 1317 에어컨 안 돼요', '1203:deliv:water=100!check{water:100} | 1204:deliv:big=2 | 1317:defect:'],
    ['1203 내선 5000 생수 2', '1203:deliv:water=2'], ['1203 bottle water 2', '1203:deliv:water=2'], ['1203 롤휴지', '1203:deliv:roll=1'], ['1203 수건 1,000세트', '1203:deliv:big=1000,small=1000!check{big:1000,small:1000}'], ['1203 생수 1.5L 6병', '1203:deliv:water=6'],
    ['1203 생수 하나 부탁', '1203:deliv:water=1'], ['1203 생수백병', '1203:deliv:water=100!check{water:100}'], ['1203 생수 99999999999병', '1203:deliv:water=99999999999!check{water:99999999999}'], ['1203 생수 0병', '1203:deliv:water=1!check{water:?}'],
    ['본관 재고 바스 1000 페이스 700', 'stock:large=1000,small=700'], ['생수 100병', '-:none:!room']
  ];
  const bad = T.filter(([t, w]) => S10(t) !== w).map(([t, w]) => JSON.stringify(t) + ' → ' + S10(t) + ' (기대 ' + w + ')');
  const both = P.parse('1317 생수 100병', { rooms: ['main-1317', 'annex-1317'] });
  if (both.need !== 'check') bad.push('두 동 같은 호수 + 큰 수 → ' + both.need + ' (기대 check: 동을 골라도 기록을 만들지 않음)');
  rec('⑩ 큰 수 · 못 읽은 수 ' + (T.length + 1) + '문장', !bad.length, bad.join('\n   ') || '모두 맞음');
}
// ⑪ 쉼표 없이 방이 둘인 글 · "물" 하자(2026-12-22 Ops 11기 — 문장은 가짜): 물건이 다른 방으로 가지 않게. ~ = 어느 방 것인지 모름(amb, 기록 안 만듦)
{
  const RT = ['main-1317', 'main-1203', 'main-1204', 'main-1205', 'main-205', 'main-1810', 'annex-1405', 'main-1405', 'annex-1203'];
  const one = g => (g.rid || g.room || '-') + ':' + g.kind + ':' + (g.items || []).map(i => i.id + '=' + i.qty).join(',') + (g.need ? '!' + g.need : '') + (g.amb ? '~' : '') + (g.done ? '+done' : '') + (g.urgent ? '^' : '');
  const S11 = t => { const g = P.parseMany(t, { rooms: RT, bld: 'main' }); return g.kind === 'multi' ? g.list.map(one).join(' | ') : g.kind === 'stock' ? 'stock:' + g.lines.map(l => l.id + '=' + l.qty).join(',') : one(g); };
  const A = 'main-1203', B = 'main-1204', AB = x => `${A}:${x}!check~ | ${B}:${x}!check~`;
  const T = [
    // 1. 호수마다 새 건
    ['1203 생수 2병 1204 수건 3장', `${A}:deliv:water=2 | ${B}:deliv:big=3`], ['1203호 생수 2병 1204호 수건 3장 부탁드려요', `${A}:deliv:water=2 | ${B}:deliv:big=3`],
    ['1203 water 2 1204 towel 3', `${A}:deliv:water=2 | ${B}:deliv:big=3`], ['생수 2병 1203 수건 3장 1204', `${A}:deliv:water=2 | ${B}:deliv:big=3`],
    ['1203 생수 2병 1204 에어컨 안 돼요 1205 수건만', `${A}:deliv:water=2 | ${B}:defect: | main-1205:clean:`], ['1203 생수 2병 1204 수건 3장 1203 휴지 1개', `${A}:deliv:roll=1,water=2 | ${B}:deliv:big=3`],
    ['신관 1405 생수 2병 본관 1204 수건 3장', `annex-1405:deliv:water=2 | ${B}:deliv:big=3`], ['본관 1204 수건 3장 신 1203 생수 2', `${B}:deliv:big=3 | annex-1203:deliv:water=2`],
    ['신관 1203 생수 2병 1405 수건 3장', 'annex-1203:deliv:water=2 | annex-1405:deliv:big=3'], ['1203 생수 100병 1204 수건 3장', `${A}:deliv:water=100!check | ${B}:deliv:big=3`],
    ['1203 생수 드렸고 1204 수건 2장 부탁', `${A}:deliv:water=1+done | ${B}:deliv:big=2`],
    ['1203 생수 2병 1204 수건 3장 드렸어요', `${A}:deliv:water=2!check | ${B}:deliv:big=3+done`], ['1203 생수 2병 1204 수건 3장 취소', `${A}:deliv:water=2!check | ${B}:none:!check`],   // 끝말이 두 방 모두의 것인지 모름 → 새 요청으로 만들지 않음
    ['긴급 1203 생수 2병 1204 수건 3장', `${A}:deliv:water=2!check^ | ${B}:deliv:big=3!check^`],
    // 2. 호수가 나란히 = 어느 방 것인지 모름
    ['1203 1204 생수 2병', AB('deliv:water=2')], ['1203호 1204호 생수 2병', AB('deliv:water=2')], ['1203이랑 1204 생수 2병', AB('deliv:water=2')], ['1203-1204 수건 2장', AB('deliv:big=2')],
    ['생수 2병 1203 1204', AB('deliv:water=2')], ['1203 1204, 생수 2병', AB('deliv:water=2')], ['1203 1204 에어컨 안 돼요', AB('defect:')], ['1203 and 1204 water 2', '-'],
    ['1203 1204 생수 2병 1205 수건 1장', AB('deliv:water=2') + ' | main-1205:deliv:big=1'], ['1203 생수 2병 1204', AB('deliv:water=2')], ['1203 수건 2장 1204로 갖다 주세요', AB('deliv:big=2')], ['수건 1203 2장 1204 3장', '-'],
    // 룸체인지 · 수량 · 재고는 그대로
    ['1203에서 1204로 옮겨 주세요', 'main-1203:none:!check | main-1204:none:!check'], ['1203에서 1204로 옮기고 생수 2병', AB('deliv:water=2')], ['1203 에어컨 고장 나서 1204로 옮김', `${A}:defect: | 1204:none:!check`],
    ['1203에서 1204로 옮겼어요, 1204 생수 2병', `main-1203:none:!check | ${B}:deliv:water=2`], ['1317 생수 100병', 'main-1317:deliv:water=100!check'], ['1317 생수 205병', 'main-1317:deliv:water=205!check'], ['1317 205 bottles water', 'main-1317:deliv:water=205!check'],
    ['본관 재고 바스 1203 페이스 1204', 'stock:large=1203,small=1204'], ['1203, 1204 생수 2병', AB('deliv:water=2')], ['1203\n1204\n생수 2병', AB('deliv:water=2')], ['1203/1204 생수 2병', AB('deliv:water=2')], ['1203 생수 2병, 1204', AB('deliv:water=2')], ['1203, 1204 생수 2병, 1205 수건 1장', AB('deliv:water=2') + ' | main-1205:deliv:big=1'],
    ['1203, 생수 2병, 1204 수건 3장', `${A}:deliv:water=2 | ${B}:deliv:big=3`], ['1203, 1204', '1203:none:!check | 1204:none:!check'.replace(/(120[34]):n/g, 'main-$1:n')],
    // 3. "물" 하자
    ['1810 에어컨 물 떨어져요', 'main-1810:defect:'], ['1810 천장에서 물이 떨어집니다', 'main-1810:defect:'], ['1810 물이 뚝뚝 떨어져요', 'main-1810:defect:'], ['1810 물이 안 나오네요', 'main-1810:defect:'], ['1810 샤워기 물 안나옴', 'main-1810:defect:'],
    ['1810 화장실 물이 차요', 'main-1810:defect:'], ['1810 바닥에 물이 고여 있어요', 'main-1810:defect:'], ['1810 물이 샙니다', 'main-1810:defect:'], ['1810 물 새요', 'main-1810:defect:'], ['1810 물이 잘 안 빠져요', 'main-1810:defect:'], ['1810 water dripping from aircon', 'main-1810:defect:'],
    ['1810 물이 차가워요', 'main-1810:defect:'], ['1810 물 안내려감', 'main-1810:defect:'],
    ['1810 물 떨어졌어요', 'main-1810:deliv:water=1!check'], ['1810 물 다 떨어졌어요', 'main-1810:deliv:water=1!check'], ['1810 물 쏟았어요', 'main-1810:deliv:water=1!check'],
    ['1810 물 떨어져서 2병 주세요', 'main-1810:deliv:water=1!check'], ['1810 생수 떨어졌어요', 'main-1810:deliv:water=1'], ['1810 물 2병', 'main-1810:deliv:water=2'], ['1810 물 세 병', 'main-1810:deliv:water=3'], ['1810 물 세병 부탁', 'main-1810:deliv:water=3'],
    ['1810 차가운 물 2병', 'main-1810:deliv:water=2'], ['1810 물 차가운 걸로 2병', 'main-1810:deliv:water=1!check'], ['1810 물 좀 주세요', 'main-1810:deliv:water=1'], ['1810 냉장고 물 떨어졌어요', 'main-1810:deliv:water=1!check'],
    ['1810 바닥에 물이 차 있어요', 'main-1810:defect:'], ['1810 티슈 2', 'main-1810:deliv:tissue=2'],
    ['1203 생수 2병 1810 에어컨 물 떨어져요', `${A}:deliv:water=2 | main-1810:defect:`]
  ];
  T.find(x => x[0].startsWith('1203 and'))[1] = AB('deliv:water=2');
  T.find(x => x[0].startsWith('수건 1203'))[1] = `${A}:deliv:big=2!check~ | ${B}:deliv:big=3!check~`;
  const bad = T.filter(([t, w]) => S11(t) !== w).map(([t, w]) => JSON.stringify(t) + ' → ' + S11(t) + ' (기대 ' + w + ')');
  rec('⑪ 방이 둘인 글 · "물" 하자 ' + T.length + '문장', !bad.length, bad.join('\n   ') || '모두 맞음');
}
// ⑫ 한 방 글에 하자와 물건이 같이(2026-12-22 Ops 11기 — 문장은 가짜): 물건이 아무 표시 없이 빠지지 않게. 따로 떨어진 요청 = 둘 다, 한 말에 섞였으면 물건은 확인 필요, 고장 난 물건 이름은 요청이 아님
{
  const RT = ['main-1203', 'main-1204', 'annex-1203'];
  const one = g => (g.rid || g.room || '-') + ':' + g.kind + ':' + (g.items || []).map(i => i.id + '=' + i.qty).join(',') + (g.need ? '!' + g.need : '') + (g.urgent ? '^' : '');
  const S12 = t => { const g = P.parseMany(t, { rooms: RT, bld: 'main' }); return g.kind === 'multi' ? g.list.map(one).join(' | ') : one(g); };
  const D = 'main-1203:defect:', W = q => D + ' | main-1203:deliv:' + q;
  const T = [
    ['1203 따뜻한 물이 안 나와요 생수 2병도 주세요', W('water=2')], ['1203 에어컨 안 돼요, 수건 3장 부탁드려요', W('big=3')], ['1203 에어컨 안 돼요 그리고 수건 좀 갖다 주세요', W('big=1')], ['1203 생수 2병 주세요 에어컨도 고장이에요', W('water=2')],
    ['1203 변기 막혔는데 휴지 2개도 부탁', W('roll=2')], ['1203 에어컨 안 돼요, 수건', W('big=1')], ['1203 aircon not working, water 2 please', W('water=2')], ['1203 에어컨 고장\n생수 100병', W('water=100!check')],
    ['신관 1203 에어컨 안 돼요 수건 2장 주세요', 'annex-1203:defect: | annex-1203:deliv:big=2'], ['1203 에어컨 안 돼요 수건 2장 주세요 급해요', 'main-1203:defect:^ | main-1203:deliv:big=2^'],
    ['1203 생수 2병 에어컨 고장', W('water=2!check')], ['1203 에어컨 고장 수건 3장', W('big=3!check')],
    ['1203 에어컨 안 돼요 수건 2장 주세요 1204 생수 1병', W('big=2') + ' | main-1204:deliv:water=1'],
    ['1203, 에어컨 안 돼요, 생수 2병', W('water=2')], ['1203 에어컨 안 돼요 수건은 있어요', D], ['1203 세탁기 고장 세제 필요', W('detergent=1!check')], ['1203 다리미 고장 교체 부탁', D],
    // 청소 · 분실물도 같은 한 곳 규칙
    ['1203 재실 정비 생수 2병도', 'main-1203:clean: | main-1203:deliv:water=2'], ['1203 재실 11~15, 수건 3장 추가 부탁', 'main-1203:clean: | main-1203:deliv:big=3'], ['1203 지갑 두고 감 생수 2병 주세요', 'main-1203:deliv:water=2 | main-1203:lost:'],
    ['1203 에어컨 고장이에요, 충전기 두고 감', D + ' | main-1203:lost:'], ['1203 에어컨 안 돼요 재실 청소 부탁드려요', D + ' | main-1203:clean:'], ['1203 지갑 두고 감, 재실 정비 부탁', 'main-1203:lost: | main-1203:clean:'],
    ['1203 우산 두고 감 생수 2병', 'main-1203:deliv:water=2 | main-1203:lost:!check'], ['1203 내일 재실 생수 2병', 'main-1203:clean:!check | main-1203:deliv:water=2!check'],
    ['1203 생수 2병 문 앞에 두고 가 주세요', 'main-1203:deliv:water=2'], ['1203호 재실정비 + 쓰레기 수거 요청', 'main-1203:clean:'], ['1203 재실 정비 이불 교체 부탁', 'main-1203:clean:'], ['1203 수건만', 'main-1203:clean:'], ['1203 청소기 고장', D], ['1203 에어컨 고장이에요 정비 부탁드려요', D],
    // 고장 난 물건 · 이미 한 일 · 수 없는 말 = 하자 하나 그대로
    ['1203 다리미 고장 났어요 교체해 주세요', D], ['1203 이불에서 냄새나요 바꿔 주세요', D], ['1203 수건걸이 파손', D], ['1203 변기 막혔어요 수건 갖다 놨어요', W('big=1')], ['1203 물이 안 나와요 확인 부탁드려요', D], ['1203 에어컨 물 떨어져요 빨리 부탁', D + '^'], ['1203 세면대 물이 안 내려가요 봐 주세요', D]
  ];
  const bad = T.filter(([t, w]) => S12(t) !== w).map(([t, w]) => JSON.stringify(t) + ' → ' + S12(t) + ' (기대 ' + w + ')');
  rec('⑫ 하자 + 물건 한 글 ' + T.length + '문장', !bad.length, bad.join('\n   ') || '모두 맞음');
}
// ⑬ 거절 · 취소 말(2026-12-23 재검수 A3 — 문장은 가짜): 거절을 요청으로 기록하지 않음. 반대 뜻("안 했어요 · 안 주셨대요")은 거절이 아님
// ⑭ 청소 시각(A4) · 이미 지난 시간(A11): 시각 하나 = from만, "전까지" = to만, 못 읽으면 확인 필요. now = 보낸 시각
{
  const RT = ['main-1203', 'main-1204', 'annex-1405', 'main-1405'];
  const one = g => g.kind + ':' + (g.kind === 'clean' ? [g.from + '~' + g.to + (g.pm ? 'pm' : ''), g.only || g.kinds.join('+')].join(' ') : (g.items || []).map(i => i.id + '=' + i.qty).join(',')) + (g.done ? '+done' : '') + (g.need ? '!' + g.need : '') + (g.why ? '/' + g.why : '');
  const S13 = (t, now) => { const g = P.parseMany('1203 ' + t, { rooms: RT, bld: 'main', now: now || '09:00' }); return g.kind === 'multi' ? g.list.map(one).join(' | ') : one(g); };
  const run = T => T.filter(([t, w, n]) => S13(t, n) !== w).map(([t, w, n]) => JSON.stringify(t) + (n ? ' @' + n : '') + ' → ' + S13(t, n) + ' (기대 ' + w + ')');
  const NO = 'clean:~ none', CL = 'clean:~ 정비', MIX = CL + '!check/mixed', TB = CL + '!check/time';
  const A3 = [
    ...['청소 안하셔도 돼요', '청소 안 하셔도 된대요', '정비 거부', '청소는 괜찮대요', '청소 괜찮다고 하십니다', '오늘 청소 필요없대요', '청소는 오늘 필요 없다고 하십니다', '재실 정비 안 하신대요', '청소 안 해 주셔도 됩니다', '청소 하지 말아 주세요', '청소 빼 주세요', '정비 원치 않으십니다', '재실 거부', 'no cleaning today', "don't clean the room", 'no need to clean', 'DND', '청소 X'].map(t => [t, NO]),
    ['청소 필요없고 수건만 2장', 'clean:~ towel'], ['청소는 괜찮고 수건 2장 주세요', NO + ' | deliv:big=2'], ['청소 말고 수건 2장', NO + ' | deliv:big=2'], ['청소 안 하셔도 되고 쓰레기만 버려 주세요', NO],
    // 반대 뜻 · 애매함
    ['청소 부탁드려요', CL], ['정비 필요하대요', CL], ['청소 안 했어요', MIX], ['청소 안 해줬대요', MIX], ['청소가 안 돼 있대요', MIX], ['청소 빼먹었대요', MIX], ['청소 괜찮을까요?', MIX], ['11시에 청소 괜찮대요', NO + '!check/mixed'], ['오전 청소 말고 오후 2시에 청소해 주세요', NO + '!check/mixed'], ['14시까지 dnd', NO + '!check/mixed'],
    ...['생수 필요없대요', '생수는 필요 없다고 하십니다', '수건 그만 주세요', '수건은 괜찮습니다', '생수 2병 필요없대요', '생수랑 수건 필요 없대요', '수건 안 주셔도 돼요', '생수 안 갖다 주셔도 된대요', '수건 거절', '수건 교체 안 하셔도 돼요', 'no more towels please', "don't need water", "don't need water and towels", '생수 넣지 말아 주세요', '수건 빼 주세요'].map(t => [t, 'chat:']),
    ['생수 말고 수건 2장', 'deliv:big=2'], ['생수 대신 수건 2장 주세요', 'deliv:big=2'], ['생수는 필요없고 수건 2장이요', 'deliv:big=2'], ['수건 2장 주시고 생수는 괜찮대요', 'deliv:big=2'], ['생수 2병, 수건은 필요없대요', 'deliv:water=2'], ['water instead of towels', 'deliv:water=1'],
    ['에어컨 고장이고 생수는 필요없대요', 'defect:'], ['에어컨 고장이에요 생수 말고 수건 2장 주세요', 'defect: | deliv:big=2'], ['재실 정비, 생수는 필요 없대요', CL],
    ['생수 2병 수건 필요없대요', 'deliv:water=2!check'], ['생수 2병 말고 3병 주세요', 'none:!check'], ['수건 2장 갖다 줄 필요 없대요', 'deliv:big=2!check'],
    ['수건 안 주셨대요', 'deliv:big=1'], ['수건 안 갖다 줬대요', 'deliv:big=1'], ['수건이 없대요', 'deliv:big=1'], ['생수 필요하대요', 'deliv:water=1'], ['수건 2장이면 괜찮대요', 'deliv:big=2'], ['생수 2병 괜찮을까요?', 'deliv:water=2'], ['생수 그만큼 더 주세요', 'deliv:water=1'], ['수건 2장 대신 전달했어요', 'deliv:big=2+done'],
    ['생수 못 드렸어요', 'deliv:water=1!check'], ['생수 안 넣었어요', 'deliv:water=1!check']
  ];
  const b3 = run(A3);
  rec('⑬ 거절 · 취소 말 ' + A3.length + '문장(A3) · 반대 뜻 포함', !b3.length, b3.join('\n   ') || '모두 맞음');
  const f = w => 'clean:' + w + ' 정비', PAST = '!check/past';
  const A4 = [
    ['14:00 재실정비', f('14:00~')], ['오후 2시 청소', f('14:00~')], ['청소 2시 반에', f('14:30~pm')], ['14시30분 정비', f('14:30~')], ['14시 전체재실', 'clean:14:00~ 전체 정비'], ['오전 9시 청소', f('09:00~')], ['2pm cleaning', f('14:00~')], ['cleaning after 3pm', f('15:00~')],
    ['15시 전까지 청소', f('~15:00')], ['청소 3시까지', f('~15:00pm')], ['오후 3시 이전 청소', f('~15:00')], ['clean by 3pm', f('~15:00')], ['15시 복귀 청소 부탁', f('~15:00')],
    ['오전 11시~오후 2시 재실', f('11:00~14:00')], ['오후 2~4시 청소', f('14:00~16:00')], ['11시부터 청소, 15시까지 끝내 주세요', f('11:00~15:00')], ['재실 11 ~ 15', f('11:00~15:00')], ['재실 11:30~13:30', f('11:30~13:30')], ['재실 11~13', f('11:00~13:00')],
    ...['11시 또는 14시 청소', '2시간 뒤 청소', '오후에 청소', '이따 청소', '3시 입실이라 청소 부탁', '25시 청소', '재실 15~11'].map(t => [t, TB]),
    ['지금 청소해 주세요', CL], ['재실정비 수건 2장', CL + ' | deliv:big=2'], ['재실 정비 생수 2~3병', CL],
    // A11: 22:40에 "11~13" = 지난 시간. 끝 시각 전이면 그대로, 시각 하나는 1시간 지나면 지난 것, 시간 없는 요청은 20:00부터 오늘 것인지 모름(PR 3)
    ['재실 11~13', f('11:00~13:00') + PAST, '22:40'], ['재실 11~13', f('11:00~13:00'), '12:50'], ['재실 11~13', f('11:00~13:00') + PAST, '13:00'], ['청소 15시부터', f('15:00~'), '16:30'], ['청소 15시부터', f('15:00~') + PAST, '20:00'], ['청소 15시 전까지', f('~15:00') + PAST, '15:10'],
    ['14:00 재실정비', f('14:00~'), '14:20'], ['14:00 재실정비', f('14:00~') + PAST, '15:00'], ['재실정비', CL + '!check/late', '22:40'], ['청소 안 함', NO + '!check/late', '22:40'], ['오늘 재실정비', CL, '22:40'], ['재실 11~13', f('11:00~13:00'), '01:10']
  ];
  const b4 = run(A4), bb = P.parse('1405 재실 11~13', { rooms: RT, now: '09:00' }), bp = P.parse('1405 재실 11~13', { rooms: RT, now: '22:40' }), sh = P.parseMany('1203 재실, 1204 수건 2장, 14시까지', { rooms: RT, bld: 'main', now: '09:00' });
  if (bb.need !== 'bld' || bp.need !== 'check') b4.push('두 동 같은 호수 → ' + bb.need + ' / 지난 시간이면 ' + bp.need);
  if (sh.list.map(x => x.need || '-').join() !== 'check,-') b4.push('누구 시각인지 모르는 "14시까지" → ' + JSON.stringify(sh.list.map(x => x.need)));
  rec('⑭ 청소 시각 · 지난 시간 ' + (A4.length + 2) + '문장(A4 · A11)', !b4.length, b4.join('\n   ') || '모두 맞음');
  // 긴 글에서 느려지지 않음(물건 · 시각 · 거절 말이 길게 이어진 1,000자)
  const t0 = Date.now(); ['수건 '.repeat(300), '수건 생수 '.repeat(150), '재실 '.repeat(300), '11:00 '.repeat(150), '수건 필요 없 '.repeat(60), 'towel '.repeat(160), '생수' + ' '.repeat(900) + 'x'].forEach(x => P.parseMany('1203 ' + x, { rooms: RT, bld: 'main' }));
  rec('⑮ 긴 글 7개 해석 시간 1초 안', Date.now() - t0 < 1000, (Date.now() - t0) + 'ms');
}
// ⑯ 흔한 하자 말(재검수 A9 — 문장은 가짜)과 반대 뜻 · ⑰ 쉼표 뒤를 안 띄운 호수 · 한 글에 두 동 같은 호수(A10)
{
  const ctx = { rooms: ['main-302', 'main-304', 'main-305', 'main-1203', 'annex-1203', 'main-1204'], bld: 'main', now: '09:00' }, L = g => g.kind === 'multi' ? g.list : [g];
  const D9 = `안됩니다|TV 안됩니다|에어컨 작동 안합니다|에어컨 작동이 안 돼요|리모컨 작동 불량|온수 안 나온대요|물이 아직 안 나와요|온수가 안 나왔대요|문 안 열린대요|문이 안 잠긴대요|창문이 안 닫힙니다|전등 나감|화장실 불 나갔어요|불이 나갔대요|전기 나갔어요|바퀴벌레 나왔대요|벌레 있어요|옆방 시끄럽대요|위층이 시끄러워요|와이파이 안 된대요|TV 안 나옵니다|불 안 켜진대요|버튼 안 눌린대요|의자 다리 부러졌어요|에어컨 안되네요|인터넷 안되고 있어요|세탁기가 안 되는데요`.split('|');
  const N9 = `아직 안 나왔어요|손님 아직 안 나와요|손님이 안 나오세요|게스트 안 나옴|손님 나감|나감|외출 나가셨어요|퇴실 안 됨|아직 퇴실 안 했어요|결제 안 돼요|레이트 체크아웃 안 됩니다|주차 안됩니다|문제 안 돼요|수건 더 주시면 안 되나요?|안되면 말씀해 주세요|온수 안 나오면 연락 주세요|시끄러울 수 있어요|벌레 잡았어요|이제 물 잘 나와요|안 나오던 물 이제 나와요|TV 잘 됩니다|준비 안 됐어요|손님이 불러서 나갔어요|등산 나가심|에어컨 고쳤어요|들어가면 안 됩니다|확인 안 됩니다`.split('|');
  const bd = D9.filter(x => { const g = P.parseMany('1203 ' + x, ctx); return g.kind !== 'defect' || g.need || g.rid !== 'main-1203'; });
  rec('⑯ 흔한 하자 말 ' + D9.length + '문장 = 시설(확인 필요 없음)', !bd.length, bd.join(' / ') || '모두 맞음');
  const bn = N9.filter(x => L(P.parseMany('1203 ' + x, ctx)).some(q => q.kind === 'defect' || (q.kind === 'deliv' && !q.need && !/수건/.test(x))));
  rec('⑯ 반대 뜻 ' + N9.length + '문장(손님이 안 나옴 · 퇴실 안 됨 · 고침 · 부탁)은 시설로 안 감 · 불출도 저절로 안 만듦', !bn.length, bn.join(' / ') || '모두 맞음');
  const one = q => q.kind + ' ' + (q.rid || q.room) + ((q.items || []).length ? ' ' + q.items.map(i => i.id + i.qty).join('+') : '') + (q.need ? '!' + q.need : '');
  const M10 = [
    ['302,304,305 생수 2병씩', ['302', '304', '305'].map(n => 'deliv main-' + n + ' water2')], ['302,304,305 생수 2병', ['302', '304', '305'].map(n => 'deliv main-' + n + ' water2!check')], ['302,304 에어컨 안됩니다', ['defect main-302!check', 'defect main-304!check']],
    ['302 생수 2병,304 수건 1장', ['deliv main-302 water2', 'deliv main-304 big1']],
    ['본관 1203 생수 2병, 신관 1203 수건 3장', ['deliv main-1203 water2', 'deliv annex-1203 big3']], ['본관 1203 생수 2병 신관 1203 수건 3장', ['deliv main-1203 water2', 'deliv annex-1203 big3']],
    ['본관 1203 신관 1203 생수 2병', ['deliv main-1203 water2!check', 'deliv annex-1203 water2!check']], ['본관 1203 생수 2병, 수건 1장, 신관 1203 휴지 2개', ['deliv main-1203 water2+big1', 'deliv annex-1203 roll2']],
    ['본관 1203 생수 2, 본관 1203 수건 1', ['deliv main-1203 water2+big1']], ['신관 1203 생수 2, 1203 수건 2', ['deliv annex-1203 water2+big2']],
    ['302,304개', ['none ']], ['302,000원', ['none ']]
  ];
  const bm = M10.filter(([t, w]) => L(P.parseMany(t, ctx)).map(one).join(' | ') !== w.join(' | ')).map(([t]) => t + ' → ' + L(P.parseMany(t, ctx)).map(one).join(' | '));
  // ⑲ 오늘이 아닌 날 · 늦은 요청(결정 326 "오늘 날짜만") · "씩" · 고쳐진 물(PR 3). 오늘 = 2026-12-23(수)
  const C19 = (t, now) => L(P.parseMany(t, Object.assign({}, ctx, { today: '2026-12-23', now: now || '09:00' }))).map(q => q.kind + (q.need ? '!' + q.need : '') + (q.why ? '/' + q.why : '')).join(' | '), DAY = 'clean!check/day';
  const M19 = [...['12/24 청소', '24일 청소', '12월 24일 재실 11~15', '12.24 청소', '다음주 청소', '토요일 청소', 'dec 24 cleaning', 'Saturday cleaning', '내일 청소', '12/24 청소 안 해도 돼요'].map(t => ['1203 ' + t, DAY]),
    ...['12/23 청소', '23일 청소', '수요일 청소', '24일 퇴실 오늘 청소', '24일까지 연박 청소', '매일 청소', '3일마다 청소', '11-15 청소'].map(t => ['1203 ' + t, 'clean']),
    ['내일 302 청소, 304 청소', DAY + ' | ' + DAY], ['302 오늘 청소, 304 내일 청소', 'clean | ' + DAY], ['12/24 1203 생수 2병', 'deliv'],
    ['1203 청소', 'clean!check/late', '20:30'], ['1203 수건만', 'clean!check/late', '23:10'], ['1203 오늘 청소', 'clean', '20:30'], ['1203 청소', 'clean', '19:50'], ['1203 청소', 'clean', '01:00'],
    ['302, 304 수건 2장씩 생수 1병', 'deliv!check | deliv!check'], ['302 304 조금씩 물 새요', 'defect!check | defect!check'], ['302, 304 각각 생수 2병', 'deliv | deliv'], ['302, 304, 305 water 2 each', 'deliv | deliv | deliv'],
    ['1203 크리스마스 청소', DAY], ['1203 크리스마스 이브 청소', DAY], ['1203 christmas cleaning', DAY], ['1203 설날에 청소', DAY], ['1203 크리스마스 장식 옆 청소', 'clean'],
    ['12/24 1203 청소', DAY], ['1203 생수 필요없이 수건만 2장', 'deliv'], ['1203 수건만 2장', 'deliv'], ['1203 수건만', 'clean'], ['1203 수건만 교체해 주세요', 'clean'], ['1203 청소 말고 수건만 2장', 'clean'], ['1203 생수 없이 수건 2장', 'deliv'],
    ['1203 물 이제 잘 나옵니다', 'none'], ['1203 안 나오던 물 이제 나와요', 'none'], ['1203 물 이제 잘 나와요 수건 2장 주세요', 'deliv'], ['1203 물이 잘 안 나와요', 'defect']];
  // ⑳ 재검수 다시 확인(2026-12-23): N1 청소는 빼고 쓰레기 · 침구만 · N2 안 부족 · 묻는 글 · A9 배터리 · 멈춤 — 반대 뜻(정말 요청인 글)과 함께
  { const K = t => L(P.parseMany(t, ctx)).map(q => q.kind + (q.kind === 'clean' ? '/' + q.only + '/' + q.kinds.join('+') : q.kind === 'deliv' ? ' ' + q.items.map(i => i.id + i.qty).join('+') : '') + (q.need ? '!' + q.need : '')).join(' | ');
    const T = [['본관 304 청소는 필요없고 쓰레기만 수거', 'clean/none/쓰레기 수거'], ['1203 청소 안 하고 쓰레기만 버려 주세요', 'clean/none/쓰레기 수거'], ['1203 청소는 괜찮고 쓰레기만 비워주세요', 'clean/none/쓰레기 수거'], ['1203 청소는 필요없고 분리수거만', 'clean/none/쓰레기 수거'], ['1203 청소 말고 침구만 교체', 'clean/none/침구 교체'],
      ['1203 청소 필요없고 수건만', 'clean/towel/'], ['1203 청소 안 해도 되고 휴지만 주세요', 'clean/none/ | deliv roll1'], ['1203 청소 안 하고 수건이랑 쓰레기만', 'clean/none/쓰레기 수거+수건 교체'], ['1203 청소 안 하고 휴지랑 쓰레기만', 'clean/none/쓰레기 수거!check'], ['1203 no cleaning, just trash', 'clean/none/쓰레기 수거'],
      ['1203 청소 필요없대요', 'clean/none/'], ['1203 청소하고 쓰레기도 수거', 'clean//정비+쓰레기 수거'], ['1203 쓰레기는 필요없대요', 'none'], ['1203 청소하고 쓰레기봉투 2개', 'clean//정비 | deliv bag2'],
      ['1203 수건 안 부족하대요', 'chat'], ['1203 수건 부족하지 않대요', 'chat'], ['1203 생수 충분해요', 'chat'], ['1203 수건 부족하대요', 'deliv big1'], ['1203 수건 모자라요', 'deliv big1'], ['1203 수건 충분하지 않아요', 'deliv big1'], ['1203 수건 충분히 주세요', 'deliv big1'], ['1203 생수 많이 주세요', 'deliv water1'],
      ['1203 청소 언제 되나요', 'chat'], ['1203 청소 끝났나요?', 'chat'], ['1203 수건 언제 와요', 'chat'], ['1203 청소 해 주실 수 있나요?', 'clean//정비'], ['1203 청소 가능할까요?', 'clean//정비'], ['1203 청소해 주세요 언제 되나요', 'clean//정비'], ['1203 청소 언제든 괜찮아요 부탁해요', 'clean//정비!check'], ['1203 수건 하나 받을 수 있을까요?', 'deliv big1'],
      ['1203 도어락 배터리 교체', 'defect'], ['1203 세탁기 멈춤', 'defect'], ['1203 세탁기가 멈췄어요', 'defect'], ['1203 전구 교체 부탁', 'defect'], ['1203 도어락 배터리 교체했어요', 'none'], ['1203 비 멈췄어요', 'none'], ['1203 수건 교체', 'deliv swap1'], ['1203 침구 교체 청소', 'clean//정비+침구 교체']];
    const b = T.filter(([t, w]) => K(t.replace('본관 304', '본관 1203')) !== w).map(([t]) => t + ' → ' + K(t.replace('본관 304', '본관 1203'))); rec('⑳ 재검수 다시 확인 N1 · N2 · A9 ' + T.length + '문장', !b.length, b.join(' / ') || '모두 맞음'); }
  // ㉑ 재검수 N3~N14(2026-12-23): 일부만 기록되면 남은 토막을 「이 부분은 기록 안 됨」으로 · 뜻이 반대 · 묻는 말 · 위험 말 = 긴급
  { const K = t => L(P.parseMany('1203 ' + t, ctx)).map(q => q.kind + (q.done ? '✓' : '') + (q.kind === 'clean' ? '/' + q.only + '/' + q.kinds.join('+') + (q.from ? ' ' + q.from : '') : q.kind === 'deliv' ? ' ' + q.items.map(i => i.id + i.qty).join('+') : '') + (q.urgent ? '^' : '') + (q.need ? '!' + q.need : '') + (q.left ? '[' + q.left + ']' : '')).join(' | ');
    const T = [['에어컨 소리 심하고 수건 2장도 부탁', 'defect | deliv big2'], ['청소는 3시쯤 수건은 지금 바로 2장', 'clean//정비 15:00 | deliv big2'], ['수건 부족하고 샤워기 물 새요', 'defect | deliv big1'], ['수건 두 장이랑 슬리퍼 부탁드려요', 'deliv big2 | none!check[슬리퍼]'], ['생수는 충분하고 커피 더 달래요', 'none!check[커피 더 달래요]'], ['생수 드렸고 에어컨 봐주세요', 'defect | deliv✓ water1'],
      ['수건 2장 회수해주세요', 'deliv collect1'], ['수건 가져가 주세요', 'deliv collect1'], ['이불 회수해 주세요', 'deliv blanket1!check'], ['수건 2장 가져다 주세요', 'deliv big2'], ['수건 수거하고 새 수건 2장 주세요', 'deliv collect1+big2'], ['방해금지라 청소 못 했어요', 'chat'], ['청소 못 받았대요 해 주세요', 'clean//정비'], ['청소는 됐대요 침대 시트만 교체', 'clean/none/침구 교체'], ['침대 시트 갈아주세요', 'clean//침구 교체'],
      ['수건은 됐고 생수만 2병', 'deliv water2'], ['수건 2장 줬는데 베개도 달래요', 'deliv pillow1'], ['수건 2장 줬는데 하나 더 달래요', 'deliv big1'], ['생수 추가 요금 있나요', 'chat'], ['생수 추가 부탁해요', 'deliv water1'], ['오늘 청소 되는지 물어보세요', 'chat'], ['수건 있는지 확인해 주시고 생수 2병 주세요', 'deliv water2'], ['지갑 두고 가셨고 청소 완료했어요', 'lost'], ['청소 다 했어요 인스펙 부탁드려요', 'chat'], ['청소 다 했어요', 'chat'], ['청소 했나요 안 했으면 해 주세요', 'clean//정비'],
      ['쓰레기가 많아요 치워주세요', 'deliv trash1'], ['쓰레기 많이 있어요 수거해주세요', 'deliv trash1'], ['인터넷이 너무 느려요', 'defect'], ['현관 센서등 계속 켜져 있어요', 'defect'], ['샴푸랑 바디워시 없대요', 'none[샴푸랑 바디워시 없대요]'], ['샴푸는 필요없대요', 'none'], ['우산 빌려달래요', 'none[우산 빌려달래요]'], ['체크아웃 2시로 해주세요', 'none[체크아웃 2시로 해주세요]'],
      ['전자레인지 안에 불꽃 튀어요', 'defect^'], ['콘센트에서 연기 나요', 'defect^'], ['타는 냄새 나요 수건도 2장 주세요', 'defect^ | deliv big2'], ['가스 냄새 나는지 확인 부탁', 'defect^'], ['누전된 것 같아요', 'defect^'], ['천장에서 물이 쏟아져요', 'defect^'], ['청소 연기해 주세요', 'clean//정비!check'], ['청소 3시로 미뤄 주세요', 'clean//정비 15:00'], ['불꽃놀이 언제 해요', 'none'],
      ['비데 물이 안 멈춰요 샴푸도 떨어졌대요', 'defect | none!check[샴푸도 떨어졌대요]'], ['생수 줬어요', 'deliv✓ water1'], ['생수 안 줬어요', 'deliv water1'], ['생수 줬으면 좋겠대요', 'deliv water1'], ['수건 10장 불출 완료', 'deliv✓ big10'], ['수건 2장 불출 부탁', 'deliv big2'], ['수건 2장 갖다드림', 'deliv✓ big2'], ['수건 2장 갖다드려 주세요', 'deliv big2'], ['청소 끝났고 생수 2병 채워놨어요', 'deliv✓ water2'],
      ['발수건 두장만 더', 'none[발수건 두장만 더]'], ['발수건이랑 수건 2장', 'deliv big2 | none!check[발수건]'], ['물티슈 하나 주세요', 'none[물티슈 하나 주세요]'], ['문이 안 잠겨요 그리고 슬리퍼 두 켤레요', 'defect | none!check[슬리퍼 두 켤레요]'], ['가습기 있는지 물어보셔서 하나 올려주세요', 'none[가습기 하나 올려주세요]'], ['생수 있는지 물어보셔서 2병 올려주세요', 'deliv water2'], ['가습기 있는지 물어보세요', 'none'],
      ['아기침대 넣어주세요', 'none[아기침대 넣어주세요]'], ['침대 시트에 피 묻어있어요', 'none[침대 시트에 피 묻어있어요]'], ['온수가 미지근하대요', 'defect'], ['온수 잘 나와요', 'none'], ['손님 화나셨어요', 'none[손님 화나셨어요]'], ['손님 방금 들어가셨어요', 'none']];
    const b = T.filter(([t, w]) => K(t) !== w).map(([t, w]) => t + ' → ' + K(t) + ' (기대 ' + w + ')'); rec('㉑ 재검수 N3~N14 ' + T.length + '문장', !b.length, b.join(' / ') || '모두 맞음');
    const g = P.parseMany('1203 생수 2병, 샴푸도 주세요, 1204 수건 3장', ctx).list || []; rec('㉑ 방이 둘인 글에서도 남은 토막이 그 방에', g.map(q => q.room + q.kind + (q.left || '')).join() === '1203deliv,1203none샴푸도 주세요,1204deliv', JSON.stringify(g.map(q => [q.room, q.kind, q.left])));
    // 잘못 뜨는 비율: 기록할 것이 다 기록됐거나 요청이 아닌 글(NO)에 「기록 안 됨」이 뜨면 아무도 안 봄 → 10% 아래로 지킴 · 놓침(YES)은 5% 아래(조용히 빠지는 쪽이 더 나쁨)
    const NO = `수건 2장 부탁드려요 감사합니다|생수 3병 갖다 주세요 손님이 기다리고 계세요|수건 두 장 문 앞에 놔 주세요|페이스 2장이랑 바스 2장 부탁드립니다|안녕하세요 생수 2병 부탁드려요|휴지 하나 주시고 벨은 누르지 말아 주세요|에어컨이 안 켜져요 빨리 봐 주세요|온수가 안 나와요 확인 부탁드려요|변기 막혔어요 급해요|세탁기 고장 났어요 오셔서 봐 주실 수 있나요|재실 청소 2시에 부탁드려요|청소 부탁드려요 손님 외출하셨어요|청소 필요 없으시대요 수건만 주세요|수건 2장 전달 완료했습니다|생수 2병 넣어 드렸어요|퇴실 완료했습니다|입실 완료|청소 끝났어요|인스펙 완료했습니다 확인 부탁드려요|손님이 방금 나가셨어요|손님 아직 안 나오셨어요|체크아웃 언제 하시나요|수건 2장 주시면 됩니다 감사합니다|이불 하나 추가로 부탁드려요 추우시대요|베개 두 개 더 필요하대요|지갑 두고 가셨어요 보관 부탁드려요|냄새 난대요 환기 부탁드려요|도어락 배터리 교체 부탁드려요|쓰레기 수거 부탁드립니다|수건 교체 부탁드려요 지금 안 계세요|세제 하나랑 휴지 두 개 가져다 주세요|옷걸이 5개 부탁드려요 3시까지요|생수 2병 문고리에 걸어 주세요 아기가 자고 있대요|TV 안 나와요 리모컨은 있어요|전등 하나가 나갔어요 저녁 전에 부탁드려요|수건 넉넉히 주세요|다리미 빌려 주실 수 있나요|생수는 됐대요|수건 필요 없으시대요 감사합니다|청소는 내일 해 달라고 하세요|오늘은 청소 안 해도 된대요|바스 3장 부탁드려요 두 분이세요|생수 4병이요 손님이 직접 받으신대요|수건 2장 프론트로 갖다 주세요|재실 정비 11시부터 3시 사이로 부탁드려요|화장실 물이 안 내려가요 지금 와 주세요|샤워기 물 새요 옆 방은 괜찮아요|인덕션이 안 켜져요 점검 부탁해요|쓰레기만 버려 주세요 청소는 괜찮대요|침구 교체 부탁드려요 음료를 쏟으셨대요|휴지 떨어졌대요|수건이 부족하대요 두 장만 더 주세요|벌레 나왔어요 약 좀 뿌려 주세요|손님께 연락 부탁드려요 수건 2장 갖다 드리고요|바스 2 페이스 2 부탁|큰거 2 작은거 2 주세요|이불 한 채 더 부탁드립니다|각티슈 하나 부탁드려요 늦어도 괜찮아요|수건 2장 30분 뒤에 부탁드려요|생수 2병이랑 휴지 1개 지금 가능할까요|방 정리 다 됐어요|네 알겠습니다 바로 갖다 드릴게요|생수 2병 아까 요청했는데 아직 안 왔대요|에어컨 소리가 심해요 잠을 못 주무셨대요|청소 언제 되는지 물어보세요|주차 요금 있나요|수건 회수 부탁드려요 문 앞에 내놨어요|청소하실 때 휴지도 하나 채워 주세요|토퍼 하나 깔아 주세요|난방이 안 돼요 많이 춥대요|창문이 안 닫혀요 바람 들어온대요|냉장고 소리가 너무 커요 확인 좀 해 주세요|드라이기 고장이에요 교체 부탁드려요|재실 청소 부탁드리고 수건 2장도 주세요|퇴실 청소 먼저 부탁드려요|다음 손님 3시 입실이에요 빨리 부탁드려요|생수 2병만 주시면 돼요 나머지는 괜찮대요|수건이랑 생수 부탁드려요 부재중이에요|생수 두 병 가져다 주시면 감사하겠습니다|손님께서 수건 석 장 요청하셨습니다|수건 2장 부탁드려요 벨 누르고 직접 드려 주세요|휴지 다 떨어졌다고 하세요 두 개 넣어 주세요|에어컨에서 이상한 소리 나요 한번 봐 주셔야 할 것 같아요|화장실 전등 깜빡거려요 고장인 것 같아요|세면대 막혔어요 손님 방에 계세요 바로 가 주실 수 있을까요|방 청소 부탁드립니다 1시 이후에 비어요|재실 정비 가능하신가요 손님 지금 나가셨어요|수건만 갈아 주시고 청소는 안 하셔도 된대요|쓰레기랑 수건만 부탁드려요|청소 취소해 주세요 손님 주무신대요|어제 요청한 이불 하나 아직 못 받으셨대요|생수 세 병 전달했습니다|베개 하나 갖다 드렸어요 손님 만족하세요|시설팀 다녀가셨고 에어컨 정상입니다|TV 고쳤습니다|청소 다 했어요 인스펙 부탁드려요|퇴실하셨어요 청소 들어가셔도 돼요|입실하셨습니다 특이사항 없습니다|네 확인했습니다 감사합니다|수고하셨습니다 내일 뵙겠습니다|손님 짐 있어요 아직 퇴실 전이에요|여권 두고 가셨어요 프론트에 맡겨 주세요|충전기 분실물 있어요 확인 부탁드려요|도어락이 안 열려요 손님 밖에 서 계세요 빨리요|온수가 미지근해요 조치 부탁드립니다|인터넷 자꾸 끊겨요 재부팅해도 똑같대요|세탁기 문이 안 열려요 빨래가 안에 있대요|수건 4장 욕실 앞에 놓아 주세요|이불 두 채 부탁드려요 네 분 투숙이세요|세제 좀 채워 주세요 하나도 없대요|바스 타월 한 장 바닥에 까신다고 하나 더 달라고 하세요|수건 2장 급한 건 아니고 저녁까지만 부탁드려요|생수 1병만 더 부탁해요 약 드셔야 한대요|휴지 2개 올려 보내 주세요 제가 받을게요|재실 청소 12시 이후로 부탁드려요 그 전에는 회의하신대요|방해금지 걸려 있어서 청소 못 했습니다|청소 거부하셨어요 문 앞에 수건만 두고 왔어요|체크아웃하셨는데 불이 켜져 있어요|수도에서 물 새는 소리 나요 야간에 확인 부탁드려요|변기 물이 계속 나와요 잠그는 법 알려 주세요|옷걸이 몇 개 더 있나요|생수 추가하면 돈 내나요|수건 어디에 있나요|이 방 오늘 몇 시에 나가세요|손님이 청소 언제 끝나냐고 물어보세요|수건 2장 요청 건 취소입니다|생수 말고 휴지만 두 개 주세요|바스 1장 페이스 1장 토퍼 하나 부탁드립니다|현관문 소리 난대요 경첩 확인해 주세요|환풍기 고장 신고합니다 손님 불편해하세요|침대 삐걱거린대요 시간 될 때 봐 주세요|커튼 봉이 떨어졌어요 고쳐 주세요|냉장고가 안 시원해요 점검 바랍니다|이불 커버 교체 부탁드려요 얼룩 있대요|쓰레기 좀 치워 주세요 문 앞에 내놓으셨대요|손님 도착하셨는데 방에서 냄새난대요|드라이기 하나 안 돼요 교체 가능한가요|바퀴벌레 나왔대요 손님이 놀라셨어요|수건 두 장 부탁드립니다 손님이 샤워하신대요|생수 2병이요 엘리베이터 앞에서 받으신대요|에어컨이 안 돼요 어제도 그랬대요|변기 물이 안 내려가요 휴지를 많이 넣으셨대요|청소 부탁드려요 강아지는 없어요|바스 2장 주세요 저번처럼요|이불 하나 주세요 소파에서 주무신대요|TV가 안 켜져요 전원 코드는 꽂혀 있대요|온수가 안 나와요 샤워 중이셨대요|수건 3장 부탁해요 수영장 가신대요|휴지 하나랑 생수 하나요 김 대리님이 전달 부탁하셨어요|도어락이 안 돼요 비밀번호는 맞게 누르셨대요|재실 청소 1시부터요 그때 점심 드시러 나가신대요|쓰레기 수거 부탁드려요 음식물이에요|베개 하나 주세요 목이 불편하시대요|생수 5병 부탁드려요 단체 손님이라서요|세제 하나 주세요 빨래 돌리신대요|수건 교체 부탁드려요 바닥에 쓰셨대요|드라이기가 안 돼요 어제 바꿔 드린 거예요|인터넷이 안 돼요 노트북만 안 된대요|냉장고에서 물 새요 바닥이 젖었대요|벌레 나왔어요 욕실 쪽이래요|수건 2장이요 조식 먹고 오신대요|생수 2병 부탁드려요 유료인 거 안내했어요|환풍기 소리가 커요 밤에 더 심하대요|침구 교체 부탁드려요 커피 흘리셨대요|이불 하나요 하얀색으로 부탁드려요|수건 4장 부탁드려요 큰 걸로요|청소 4시에 부탁드려요 그 전에는 재택근무 중이시래요|전등이 나갔어요 침대 옆 스탠드요|퇴실하셨어요 분실물은 없어요|좋은 아침입니다 오늘도 화이팅이요|네 지금 올라가겠습니다|키핑팀 고생 많으셨어요|방금 전달드렸습니다 손님이 고맙다고 하시네요|생수 두 병 문고리에 걸어뒀어요|입실 안내 끝났습니다|손님 통화했습니다 3시에 오신대요|에어컨 필터 청소했습니다|체크아웃 확인했습니다`.split('|');
    const YES = `수건 2장이랑 칫솔도 주세요|생수 2병 주시고 우산도 빌려 달래요|휴지 하나랑 샴푸 부탁드려요|에어컨 고장이에요 가습기도 하나 달래요|청소 부탁드리고 커피도 채워 주세요|수건 2장, 바디워시 부탁드려요|생수 3병 슬리퍼 2개 주세요|베개 하나 더 주시고 체크아웃 한 시간 늦춰 달래요|방이 춥대요 방 바꿔 달래요 수건도 2장 주세요|샴푸 없대요 수건도 부족하대요|면도기랑 수건 2장 주세요|재실 청소 해 주시고 유모차 빌려 달래요|수건은 충분하고 컵 두 개 주세요|전구 나갔어요 멀티탭도 필요하대요|수건 2장 드렸고 샴푸도 달래요|이불 하나 주시고 택시 불러 달래요|생수 2병 부탁드려요 그리고 그릇이 부족하대요|쓰레기 수거해 주시고 종량제도 하나 주세요|온수 안 나와요 환불 요청하셨어요|바스 2장이랑 로션 부탁|세제 하나 주시고 젓가락 두 개 주세요|변기 막혔고 뚫어뻥 달래요|각티슈랑 물티슈 주세요|침구 교체 부탁드리고 커튼도 바꿔 주세요|생수 2병하고 빨대 몇 개 주세요|수건 두 장 주시고 아기 침대도 필요하대요|청소하시면서 캡슐커피 채워 달래요|이불 하나 더 주시고 전기장판 있으면 달라고 하세요|에어컨 고장이고 선풍기라도 달래요|휴지 하나 면봉 한 통 부탁드려요|생수 4병 넣어 드렸고 와인잔 두 개 필요하대요|냄비랑 세제 부탁드려요|도어락 고장이에요 카드키도 새로 만들어 주세요|수건 2장 주시고 하루 연장 요청하셨어요|재실 청소 해 주시고 손톱깎이 빌려 달래요|베개 하나 주시고 택배 좀 보내 달래요|샤워기 물 새고 비누가 없대요|토퍼 하나랑 돗자리 부탁드려요|생수는 됐고 콜라 두 개 달래요|수건 3장 헤어캡 2개 부탁드려요|수건 2장이랑 헤어드라이어 부탁드려요|생수 1병 주시고 손님 택시비 영수증 재발행 부탁하셨어요|에어컨이 안 돼요 창틀에 먼지도 심하대요|청소 부탁드려요 화분에 물도 주세요|휴지 두 개, 면도기 하나요|베개 하나 주시고 옆방 음악이 거슬린대요|이불 하나요 그리고 전자레인지 접시가 없어요|온수 안 나와요 짐도 맡기고 싶으시대요|수건 3장 드렸고 와이파이 비번 알려 드려야 해요|재실 청소 2시요 냉장고 비워 달래요|생수 2병 여분 열쇠 하나 주세요|수건은 됐고 옷장 문이 삐뚤대요`.split('|');
    const f = t => L(P.parseMany('1203 ' + t, ctx)).some(q => q.left), x = NO.filter(f), y = YES.filter(t => !f(t)); rec(`㉑ 「이 부분은 기록 안 됨」 잘못 뜸 ${x.length}/${NO.length} · 놓침 ${y.length}/${YES.length}`, x.length / NO.length < 0.1 && y.length / YES.length < 0.05, x.concat(y).join(' / ')); }
  // ㉒ 재검수 ①(2026-12-23): 글에 쓴 동에 없는 호수 = 다른 동으로 안 넘김(D1) · 사람 안전 긴급 · 끝난 위험 · 묻는 말 · 조용히 빠짐
  { const RM = []; for (let f = 2; f <= 17; f++) for (let n = 1; n <= 18; n++) { const x = f + String(n).padStart(2, '0'); if (x !== '1206') RM.push('main-' + x); } for (let f = 2; f <= 18; f++) for (let n = 1; n <= 24; n++) { const x = f + String(n).padStart(2, '0'); if (x !== '915') RM.push('annex-' + x); }
    const B = ['수건 2장', '생수 2병이랑 슬리퍼 주세요', '에어컨 안 돼요 수건 2장', '청소 부탁', '14시 청소', '베개 드렸고 이불도 주세요', '생수 드렸어요', '지갑 두고 가셨어요', '샴푸 주세요', '타는 냄새 나요', '청소 필요없고 쓰레기만', '생수는 됐고 휴지만', '청소 끝났고 수건 주세요', '수건 100장', '누전 고쳤대요 수건 2장 주세요', '수건 2장 줬는데 베개도 달래요', '침대 시트 갈아주세요'];
    const bad = []; let n = 0; [['본관 1206', 'annex'], ['본 1206', 'annex'], ['main 1206', 'annex'], ['1206 본관', 'annex'], ['신관 915', 'main'], ['신 915', 'main']].forEach(([r, wrong]) => B.forEach(b => ['main', 'annex', ''].forEach(bld => ['', 'annex'].forEach(home => [r + ' ' + b, r + ' ' + b + ', ' + (wrong === 'annex' ? '신관' : '본관') + ' 1003 생수 1병', r + ' ' + b + '\n본관 304 휴지 1개'].forEach(t => { n++; L(P.parseMany(t, { rooms: RM, bld, home, now: '10:00' })).forEach(q => { if (q.rid === wrong + '-' + r.match(/\d+/)[0]) bad.push(t); }); })))));
    const one = P.parseMany('본관 1206 수건 2장', { rooms: RM, bld: 'annex' }); rec(`㉒ D1 쓴 동에 없는 호수: 다른 동으로 넘어감 ${bad.length}/${n} · 확인 필요 + 없는 동 표시`, !bad.length && one.need === 'check' && one.nobld === 'main' && !one.rid, bad.slice(0, 3).join(' / ') || JSON.stringify(one));
    const K = t => { const g = P.parseMany(t, { rooms: RM, bld: 'main', home: '', now: '10:00', today: '2026-12-23' }); return L(g).map(q => q.kind + (q.done ? '✓' : '') + (q.kind === 'deliv' ? ' ' + q.items.map(i => i.id + i.qty).join('+') : '') + (q.urgent ? '^' : '') + (q.need ? '!' + q.need : '') + (q.left ? '[' + q.left + ']' : '')).join(' | '); };
    const T = [['1208 어제 연기 났던 방 점검 끝났습니다', 'chat'], ['1208 점검 끝났는데 연기 나요', 'defect^'], ['1208 연기 나요 점검 끝나고 연락 주세요', 'defect^'], ['802 바닥에 물이 흥건해요', 'defect'], ['1711 변기 물이 계속 내려가요', 'defect'], ['1203 물 색깔이 이상해요', 'none[물 색깔이 이상해요]'], ['1203 커피포트에 물이 남아있어요', 'none[커피포트에 물이 남아있어요]'],
      ['1203 물', 'deliv water1'], ['1203 물도 필요하대요', 'deliv water1'], ['1203 물이랑 휴지 주세요', 'deliv water1+roll1'], ['1203 물 안 왔대요', 'deliv water1'], ['1203 물 세 병', 'deliv water3'], ['1203 물 말고 휴지', 'deliv roll1'], ['1203 물 빨리 주세요', 'deliv water1^'],
      ['1205 문 앞에 수건 내놨으니 가져가 달래요', 'deliv collect1'], ['1205 수건 문 앞에 내놨대요', 'deliv big1!check'], ['1205 이불 내놨으니 가져가 달래요', 'deliv blanket1!check'], ['1205 수건 내놨어요 새 수건 2장 주세요', 'deliv big2'], ['1205 쓰레기 내놨으니 가져가 달래요', 'deliv trash1'],
      ['본관 408 물 다섯병이요 아니 여섯병', 'deliv water5!check'], ['신관 1509 수건 갖다드렸나요', 'none'], ['1203 냄새 나요', 'defect'], ['1203 수건 하나요', 'deliv big1'], ['본관 505 청소 들어갑니다', 'chat'], ['1203 청소 들어가 주세요', 'clean'], ['신관 1111 보일러 점검 중이에요', 'none'], ['1203 보일러 점검 부탁드려요', 'defect'], ['본관 304 베개 전달했고 이불은 재고 없어서 못 드렸어요', 'deliv blanket1!check | deliv✓ pillow1'],
      ['본관 304 침수됐던 화장실 물 다 뺐습니다', 'chat'], ['본관 304 타는 냄새 확인했는데 이상 없습니다', 'chat'], ['본관 304 타는 냄새 확인했는데 계속 나요', 'defect^'], ['본관 304 탄내 나요 조치했는데 그대로예요', 'defect^'], ['1203 연기 났다가 멈췄어요', 'none!check[연기 났다가 멈췄어요]'], ['1203 타는 냄새 이상 없습니다 생수 2병 주세요', 'deliv water2'], ['본관 304 누전 차단기 교체 완료했습니다', 'chat'], ['본관 304 화재경보기 건전지 교체 완료', 'none'], ['본관 304 누전 때문에 어제 고쳤대요 수건 2장 주세요', 'deliv big2'], ['1203 에어컨 고쳤는데 다시 고장났어요', 'defect'],
      ['본관 304 바닥에 물이 넘쳐요', 'defect^'], ['본관 304 문이 안 열려서 손님이 안에 갇혔어요', 'defect^'], ['본관 304 손님이 쓰러지셨어요', 'defect^'], ['본관 304 유리 깨져서 피나요', 'defect^'], ['본관 304 폭발음 들렸대요', 'defect^'], ['본관 304 smoke in the room', 'defect^'], ['본관 304 화장실 침수됐어요', 'defect^'], ['3층 복도에서 탄내 나요', 'none^!room'],
      ['본관 903 수건 3장, 그리고 방 온도가 안 올라간대요', 'defect | deliv big3'], ['신관 1408 냉장고 소리 크대요 물도 한 병 주시고요', 'defect | deliv water1'], ['신관 509 도어락 삑삑거리고 수건 두장요', 'defect | deliv big2'], ['본관 1113 휴지 2개, 생수 3병, 샤워기 헤드 빠졌대요', 'defect | deliv roll2+water3'], ['본관 311 충전기 두고 나가셨고 이불도 얼룩 있어요', 'deliv blanket1!check | lost'], ['본관 412 이불 하나 추가하고 체크아웃 한 시간 늦춘대요', 'deliv blanket1 | none!check[체크아웃 한 시간 늦춘대요]'],
      ['본관 1210 창문 손잡이 헛돌아요', 'defect'], ['본관 1009 블라인드가 안 내려와요', 'defect'], ['본관 1611 아기 침대 가능한지 문의', 'none[아기 침대 가능한지 문의]'], ['신관 1105 짐 보관 저녁까지 부탁하셨어요', 'none[짐 보관 저녁까지 부탁하셨어요]'], ['신관 605 티비 화면 까맣게 나오고 리모컨도 안 먹어요', 'defect'], ['신관 1707 청소는 안 받으시고 물만 두 병 달라세요', 'clean | deliv water2'], ['본관 1410 손님이 고맙다고 전해달래요', 'none'], ['본관 210 생수 2리터짜리 1병', 'deliv water1'], ['신관 1502 이불 1개랑 컵이랑 슬리퍼 2켤레 부탁', 'deliv blanket1 | none!check[컵, 슬리퍼 2켤레]']];
    const b = T.filter(([t, w]) => K(t) !== w).map(([t, w]) => t + ' → ' + K(t) + ' (기대 ' + w + ')'); rec('㉒ 재검수 ① 틀린 기록 · 긴급 · 끝난 말 · 빠짐 ' + T.length + '문장', !b.length, b.join(' / ') || '모두 맞음'); }
  { const tq = t => (L(P.parseMany(t, ctx)).find(q => q.kind === 'clean') || {}).tq; const T = [['1203 청소 말고 수건만 2장', '수건만 2장'], ['1203 재실 수건만 3장', '수건만 3장'], ['1203 수건만', undefined]].filter(([t, w]) => tq(t) !== w).map(([t]) => t + ' → ' + tq(t)); rec('⑲ 수건만의 장수를 남김', !T.length, T.join(' / ') || '모두 맞음');
    const e = P.parseMany('1203 크리스마스 청소', Object.assign({}, ctx, { today: '2026-12-25' })); rec('⑲ 크리스마스 당일에는 오늘 청소', !e.need, String(e.need)); }
  const b19 = M19.filter(([t, w, n]) => C19(t, n) !== w).map(([t, w, n]) => t + (n ? ' @' + n : '') + ' → ' + C19(t, n));
  rec('⑲ 다른 날짜 · 늦은 청소 · "씩" · 고쳐진 물 ' + M19.length + '문장', !b19.length, b19.join(' / ') || '모두 맞음');
  { const g = P.parseMany('1203 물 이제 잘 나옵니다', Object.assign({}, ctx, { bld: '' })), h = P.parseMany('1203 화장실 물 필요없이 계속 나와요', Object.assign({}, ctx, { bld: '' }));
    rec('⑲ 두 동에 있는 호수로도 불출 아님(동 모름)', g.kind === 'none' && h.kind === 'defect' && h.need === 'bld', JSON.stringify([g.kind, h.kind, h.need])); }
  const M18 = [   // Ops 검토 문장 + 결정 472(더 · 추가 · 또 · 수를 안 씀)
    ['1203 침구 교체 안하고 수건만', 'clean/towel/'], ['1203 침구 교체하고 수건만', 'clean/towel/침구 교체'], ['1203 침구 안 갈아 줬어요 청소 요청', 'clean//정비,침구 교체'], ['1203 침구 교체 필요없고 정비만', 'clean//정비'],
    ['1203 화장실 물 필요없이 계속 나와요', 'defect'], ['1203 변기 물이 안 멈추고 흘러요', 'defect'], ['1203 화장실에 물 좀 주세요', 'deliv water1!'], ['1203 물 2병 주세요', 'deliv water2'], ['1203 화장실에 생수 놔주세요', 'deliv water1 nq'], ['1203 청소 취소 아니고 진행해 주세요', 'clean//정비!'],
    ['1203 생수 5병 더', 'deliv water5 more'], ['1203 생수 2병더주세요', 'deliv water2 more'], ['1203 생수 추가로 3병', 'deliv water3 more'], ['1203 생수 또 주세요', 'deliv water1 nq more'], ['1203 2 more towels', 'deliv big2 more'], ['1203 생수 주세요', 'deliv water1 nq'],
    ['302 304 생수 각각 2병', 'deliv water2 | deliv water2'], ['302 304 수건 방마다 3장', 'deliv big3 | deliv big3'], ['1203 생수 각각 2병', 'deliv water2'],
    ['1203 더블 이불 1개', 'deliv blanket1'], ['1203 추가 요금 없이 생수 1병', 'deliv water1'], ['1203 no more towels', 'chat']
  ], s18 = t => L(P.parseMany(t, ctx)).map(g => g.kind + (g.kind === 'clean' ? '/' + g.only + '/' + g.kinds.join(',') : g.kind === 'deliv' ? ' ' + g.items.map(i => i.id + i.qty).join('+') + (g.nq && !g.need ? ' nq' : '') + (g.more ? ' more' : '') : '') + (g.need ? '!' : '')).join(' | ');
  const b18 = M18.filter(([t, w]) => s18(t) !== w).map(([t]) => t + ' → ' + s18(t));
  rec('⑱ 안 하겠다는 청소 종류 · 안 잠기는 물 · 더/추가/또(472) ' + M18.length + '문장', !b18.length, b18.join(' / ') || '모두 맞음');
  rec('⑰ 쉼표 붙인 호수 · 두 동 같은 호수 ' + M10.length + '문장(금액 · 수량 쉼표는 호수 아님)', !bm.length, bm.join(' / ') || '모두 맞음');
}
const keys = Object.keys(P.parse('1713 생수 3병', { rooms, bld: 'main' })).sort().join(',');
rec('③ 결과 칸(C와 같은 이름) · 원문 없음', keys === 'en,how,item,items,kind,ko,lang,ok,qty,rid,room,src,urgent' && !JSON.stringify(P.parse('1713 생수 3병 부탁', { rooms })).includes('부탁'), keys);
const f = R.filter(x => !x).length;
// ⑬ 쉬운 영어 하자(2026-12-28 타워 전달: "toilet is blocked"가 시설 업무로 안 만들어짐) — 관사 · 동사 빠진 문장, 물건 요청 · 거절 · 다 했다는 말 · 사람 갇힘과 섞이지 않는지
{
  const RM = []; for (const b of ['main', 'annex']) for (let f = 2; f <= 18; f++) for (let n = 1; n <= 24; n++) RM.push(b + '-' + f + String(n).padStart(2, '0'));
  const X = { rooms: RM, bld: 'main', home: 'main' }, K = x => P.parseMany(x, X), it = r => (r.items || []).map(i => i.id + i.qty).join(' ');
  const BAD = ["Main 1006 toilet is blocked", "1006 toilet blocked", "1006 sink is blocked", "1006 toilet no flush", "1006 toilet not flushing", "1006 toilet flush no work", "1006 toilet overflow", "1006 toilet seat is loose", "1006 toilet water not stop", "1006 toilet keep running", "1006 sink water not going down", "1006 sink slow drain", "1006 drain blocked", "1006 shower drain is blocked", "1006 shower head broken", "1006 shower no hot water", "1006 water no come out", "1006 only cold water", "1006 water not hot", "1006 hot water no", "1006 water coming from ceiling", "1006 water coming down from aircon", "1006 aircon water dropping", "1006 water drop from ceiling", "1006 faucet can't turn off", "1006 low water pressure", "1006 water pressure weak", "1006 aircon no work", "1006 aircon not work", "1006 aircon is not cold", "1006 ac not cooling", "1006 aircon no cold", "1006 air conditioner not turn on", "1006 aircon very noise", "1006 aircon error", "1006 heater not working", "1006 room too cold heater no", "1006 room is too hot aircon weak", "1006 heating not on", "1006 light off", "1006 light is out", "1006 light no work", "1006 bathroom light not on", "1006 light bulb dead", "1006 light blinking", "1006 no power", "1006 no electricity", "1006 power off", "1006 electricity is out", "1006 outlet no power", "1006 socket not working", "1006 door can't open", "1006 can't open door", "1006 cannot open the window", "1006 door not open", "1006 door not close", "1006 door doesn't close", "1006 door lock no battery", "1006 door lock beeping", "1006 door is stuck", "1006 window stuck", "1006 window not close", "1006 door handle loose", "1006 door handle broken", "1006 door won't lock", "1006 curtain fell down", "1006 curtain is broken", "1006 blind stuck", "1006 tv no signal", "1006 tv black screen", "1006 tv not turn on", "1006 tv no sound", "1006 remote no work", "1006 remote control battery dead", "1006 wifi not connect", "1006 no wifi", "1006 internet slow", "1006 wifi no", "1006 fridge not cold", "1006 refrigerator not cold", "1006 fridge no work", "1006 fridge noise", "1006 washing machine stop", "1006 washer stuck", "1006 washing machine error", "1006 dryer not dry", "1006 styler no work", "1006 microwave no work", "1006 induction not work", "1006 kettle broken", "1006 hair dryer no work", "1006 cockroach", "1006 bug in bathroom", "1006 many bugs", "1006 insect in room", "1006 mosquito", "1006 ants in kitchen", "1006 bad smell", "1006 bathroom smells bad", "1006 mold on the wall", "1006 chair broken", "1006 bed is broken", "1006 table leg loose", "1006 mirror crack", "1006 glass is cracked", "1006 wallpaper coming off", "1006 ceiling wet", "1006 floor is wet water from toilet", "1006 fan making noise", "1006 strange noise", "1006 toilet clog", "1006 sink clog", "1006 toilet blocked with toilet paper", "1006 guest say aircon is not cold", "1006 hello the sink water is not going down please check", "1006 lamp fell down", "1006 window can not close", "1006 fridge is warm", "1006 key card no work", "1006 pls check aircon", "1006 toilet problem", "1006 something wrong with toilet", "1006 light bulb change please", "1006 remote battery please", "1006 aircon not working now", "1006 aircon is fine but tv not working", "1006 blackout", "1006 rat in room", "1006 water no come yet"];
  const OK = ["1006 hair dryer please", "1006 need remote", "1006 aircon ok now", "1006 aircon was not working, ok now", "1006 guest not come out", "1006 door open please", "1006 please open door", "1006 can't enter guest sleeping", "1006 guest didn't open door", "1006 don't open the door", "1006 turn off the light", "1006 aircon off", "1006 turned off aircon", "1006 no bugs", "1006 no smell", "1006 no leak", "1006 no smoking smell", "1006 water leak fixed", "1006 toilet brush need", "1006 how to use washing machine?", "1006 block the room", "1006 ok finish light off", "1006 finished. aircon off, light off", "1006 checkout door open light off", "1006 power off aircon", "1006 toilet is ok", "1006 bed wet", "1006 guest won't check out", "I am off tomorrow", "my phone is dead", "I'm stuck in traffic", "I am sick not working today"];
  const IT = [["1006 toilet paper 2", "deliv", "roll2"], ["1006 water 2", "deliv", "water2"], ["1006 cold water 2", "deliv", "water2"], ["1006 no towel", "deliv", "big1"], ["1006 light blanket 1", "deliv", "blanket1"], ["1006 dry towels 2", "deliv", "big2"], ["1006 no water needed", "chat", ""], ["1006 no towel needed", "chat", ""], ["1006 no need towel", "chat", ""], ["1006 window cleaning", "clean", ""], ["1006 cleaning finish lights off", "clean", ""], ["1006 stop cleaning", "clean", ""]];
  const m1 = BAD.filter(x => { const r = K(x); return r.kind !== 'defect' || r.rid !== 'main-1006' || it(r); }), m2 = OK.filter(x => { const r = K(x); return r.kind === 'defect' || r.kind === 'multi' || r.sos; }), m3 = IT.filter(([x, k, i]) => { const r = K(x); return r.kind !== k || it(r) !== i; });
  rec('⑬ 쉬운 영어 하자 ' + BAD.length + '문장 = 시설 업무', !m1.length, m1.slice(0, 5).join(' / ') || '모두');
  rec('⑬ 하자가 아닌 영어 ' + OK.length + '문장 = 시설 업무 아님 · 긴급 아님', !m2.length, m2.slice(0, 5).join(' / ') || '모두');
  rec('⑬ 영어 물건 요청 · 거절 · 청소는 그대로', !m3.length, m3.map(x => x[0]).slice(0, 5).join(' / ') || '모두');
  const w = K('1006 no water'); rec('⑬ "no water"만 쓴 글 = 물이 안 나오는지 생수가 없는지 모름 → 확인 필요', w.need === 'check', JSON.stringify([w.kind, w.need]));
  const M = [['1006 toilet blocked, need 2 towels', 'defect,deliv'], ['1006 water 2 and aircon no work', 'defect,deliv'], ['1006 aircon not working 1007 water 2', 'defect,deliv']].filter(([x, k]) => { const r = K(x); return r.kind !== 'multi' || r.list.map(y => y.kind).sort().join(',') !== k; });
  rec('⑬ 고장 + 물건을 함께 쓰면 두 건', !M.length, M.map(x => x[0]).join(' / ') || '모두');
  const E = ['guest stuck in the elevator', '1006 stuck in elevator', 'someone stuck in the lift', 'elevator stuck people inside', '1006 guest locked in bathroom', '1006 baby stuck in room', '1006 guest hurt'].filter(x => { const r = K(x); return !(r.urgent && r.sos === 'person'); });
  rec('⑬ 사람 갇힘 · 다침(영어) = 긴급', !E.length, E.join(' / ') || '모두');
  const c = K('cart stuck in elevator'); rec('⑬ 수레가 낀 것은 사람 긴급이 아님', !c.sos && !c.urgent, JSON.stringify([c.kind, c.need]));
  const t0 = Date.now(); K('1006 ' + 'the door is '.repeat(400) + 'water no '.repeat(300)); rec('⑬ 긴 글도 느려지지 않음', Date.now() - t0 < 1500, (Date.now() - t0) + 'ms');
}

console.log(f ? `ui-chatparse: ${f}개 실패` : `ui-chatparse: ALL PASS (${R.length})`);
process.exit(f ? 1 : 0);
