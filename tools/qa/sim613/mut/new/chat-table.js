// 새 시험 초안(결정 613 ⑦): 채팅 글 → 무엇으로 읽히나(js/chatparse.js) 표. 정답은 사람이 글을 읽고 적은 것. 사용: node chat-table.js <저장소 뿌리>
global.window = global; const path = require('path'), ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../../../../..')); require(ROOT + '/js/chatparse.js'); const P = OPS.ChatParse;
const ctx = { rooms: ['main-1203', 'main-1204', 'annex-1810', 'main-1503', 'annex-1503'], now: '14:00', today: '2026-12-29' }, one = p => [p.rid || p.room || '-', p.kind, (p.items || []).map(x => x.id + x.qty).join('+'), p.from || '', p.to || '', (p.kinds || []).join('+'), p.only || '', p.need || '', p.urgent ? '급' : '', p.sos || ''].join('|').replace(/\|+$/, '');
const T = `1203 생수 3병 => main-1203|deliv|water3
본관 1503 바스 2 페이스 3 => main-1503|deliv|small3+big2
1503 생수 2 => 1503|deliv|water2|||||bld
신관 1503 생수 1 => annex-1503|deliv|water1
1503 신관 생수 1 => annex-1503|deliv|water1
본관 1203 생수 1 신관 1503 생수 2 => main-1203|deliv|water1 & annex-1503|deliv|water2
1203호 수건 2세트 => main-1203|deliv|big2+small2
1203 물 새요 => main-1203|defect
1203 물 안 나와요 => main-1203|defect
1203 물 떨어졌어요 => main-1203|deliv|water1|||||check
1810 변기 막힘 급해요 => annex-1810|defect|||||||급
1810 비번 안 눌려요 => annex-1810|defect
1203 toilet clogged => main-1203|defect
1203 AC not working => main-1203|defect
1203 재실정비 11:00~18:00 => main-1203|clean||11:00|18:00|정비
1203 정비 15~ => main-1203|clean||15:00||정비
1203 3시까지 정비 => main-1203|clean|||15:00|정비
1203 1시부터 3시 정비 => main-1203|clean||13:00|15:00|정비
1203 정비 오후 3시 => main-1203|clean||15:00||정비
1203 정비 9시~10시 => main-1203|clean||09:00|10:00|정비||check
1204 전체 정비 2시 => main-1204|clean||14:00||전체 정비
1204 수건만 => main-1204|clean|||||towel
1203 청소 안 함 => main-1203|clean|||||none
1203 침구 교체 요청 => main-1203|clean||||침구 교체
내일 1203 청소 => main-1203|clean||||정비||check
30일 1203 청소 => main-1203|clean||||정비||check
1203 12월 30일 정비 11시 => main-1203|clean||11:00||정비||check
1203 생수 2병 1204 수건 3장 => main-1203|deliv|water2 & main-1204|deliv|big3
1203 1204 생수 2병 => main-1203|deliv|water2|||||check & main-1204|deliv|water2|||||check
1203 1204 생수 두 병씩 => main-1203|deliv|water2 & main-1204|deliv|water2
1203, 1204 수건 3장씩 => main-1203|deliv|big3 & main-1204|deliv|big3
1203 생수 두 병이랑 변기 막혔어요 => main-1203|defect & main-1203|deliv|water2
1203 생수 2병, 정비 15시 => main-1203|clean||15:00||정비 & main-1203|deliv|water2
1203 변기 막힘, 15시에 청소해 주세요 => main-1203|defect & main-1203|clean||15:00||정비
1203 쓰레기 수거랑 생수 2병 => main-1203|deliv|trash1+water2
1203 베개랑 이불 두 개씩 => main-1203|deliv|pillow2+blanket2
토퍼 세트 1개 1203 => main-1203|deliv|topper1+blanket1+pillow1
1203 생수 1200병 => main-1203|deliv|water1200|||||check
1203 생수 백병 => main-1203|deliv|water100|||||check
1203 생수 25병 => main-1203|deliv|water25
1203 생수 열두 병 => main-1203|deliv|water12
1203 생수 일흔병 => main-1203|deliv|water70
1203 수건 다섯 장 => main-1203|deliv|big5
1203 2 waters please => main-1203|deliv|water2
1204 towel 3 => main-1204|deliv|big3
1203 생수 0병 => main-1203|deliv|water1|||||check
1203 생수 말고 수건 2장 => main-1203|deliv|big2
1203 생수 주지 마세요 => main-1203|chat
1203 이불 교체해드리고 왔습니다 => main-1203|chat
1203 생수 여섯병 급함 => main-1203|deliv|water6||||||급
1203 010-1234-5678 생수 2 => main-1203|deliv|water2
1203에서 지갑 발견 => main-1203|lost
1203 lost wallet => main-1203|lost
생수 3병 주세요 => -|none||||||room
9999 생수 1 => -|none||||||room
연기 나요 => -|none||||||room|급|fire
1810호 불났어요 => annex-1810|defect|||||||급|fire
1810 담배 연기 냄새 => annex-1810|defect
1810 화재경보기 울려요 => annex-1810|defect|||||||급|fire
1203 손님 다쳤어요 => main-1203|defect|||||||급|person
1503 엘리베이터에 사람이 갇혔어요 => 1503|defect||||||bld|급|person
감사합니다 => -|chat
thank you => -|chat
네 => -|chat
생수 재고 몇 개 있나요? => -|stock
본관 바스 700장 페이스 500장 남았습니다 => -|stock`;
let fail = 0, n = 0; T.split('\n').forEach(l => { const [t, w] = l.split(' => '), r = P.parseMany(t, ctx), g = (r.list || [r]).map(one).join(' & '); n++; if (g !== w) { fail++; console.log('[FAIL] ' + t + '\n   나온 것 ' + g + '\n   맞는 것 ' + w); } });
{ const s = P.parseMany('본관 바스 700장 페이스 500장 남았습니다', ctx), g = JSON.stringify((s.stock || {}).lines || s.lines || null); n++; if (!/700/.test(JSON.stringify(s)) || !/500/.test(JSON.stringify(s)) || !/"b":"main"/.test(JSON.stringify(s))) { fail++; console.log('[FAIL] 재고 글: 수와 동 ' + JSON.stringify(s).slice(0, 300)); } }
console.log(fail ? '실패 ' + fail + ' / ' + n : '통과 ' + n); process.exit(fail ? 1 : 0);
