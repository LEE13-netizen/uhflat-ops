// 2026-12-27 투숙 기간 기록(web/room-stay.js) 계산 시험 — 손님과 다툴 때 쓰는 화면이라 "틀린 것을 사실처럼" 보이지 않는지 본다. 자료는 모두 지어낸 것
process.env.TZ = 'Asia/Seoul';
const OPS = globalThis.OPS = { ymd: t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, Rooms: { addDays: (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return OPS.ymd(x.getTime()); } }, mask: x => x, CTX: {}, Store: {} };
require('../../js/desk.js'); require('../../web/hk-linen.js'); require('../../web/room-stay.js');
const T = s => new Date(s + ':00+09:00').getTime(), RS = OPS.RoomStay; let bad = 0;
const rec = (id, ok, n) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${n ? ' — ' + n : ''}`); };
const hk = (at, o) => Object.assign({ at: T(at), by: '가짜키핑', role: 'HK' }, o), fo = (at, o) => Object.assign({ at: T(at), by: '가짜프론트', role: 'FO' }, o);
const docs = { a: { '2026-12-01': { done: hk('2026-12-01T13:00', { kind: '객실청소', large: 9, small: 9, ln: 'std', lnc: { m: 'each' } }) },
  '2026-12-02': { start: hk('2026-12-02T10:12'), done: hk('2026-12-02T10:41', { kind: '재실청소', large: 2, small: 2, ln: 'std', lnc: { m: 'each' } }) },
  '2026-12-03': { reply: fo('2026-12-03T09:00', { type: 'refuse' }) },
  '2026-12-05': { done: hk('2026-12-05T11:00', { kind: '재실청소', large: 3, small: 1, ln: 'edit', lnc: { m: 'diff', cnt: ['ln.large'] } }), lnAdd: [hk('2026-12-05T12:00', { small: 1 })] } },
  b: { '2026-12-06': { done: hk('2026-12-06T12:00', { kind: '재실청소', large: 4, small: 4, ln: 'std', lnc: { m: 'std', cnt: [] } }) },
    '2026-12-07': { done: fo('2026-12-07T18:00', { kind: '재실청소', large: 0, small: 0 }) },
    '2026-12-08': { cleaned: hk('2026-12-08T13:00', { kind: '객실청소', large: 7, small: 7, ln: 'std', lnc: { m: 'each' } }) } } };
const dv = (roomId, at, items, o) => Object.assign({ roomId, at: T(at), items, tasks: {}, other: '', method: 'hang', by: 'x' }, o);
const deliv = [dv('a', '2026-12-01T10:00', { water: 9 }, { done: hk('2026-12-01T10:05') }), dv('a', '2026-12-02T14:02', { water: 2 }, { done: hk('2026-12-02T14:15'), other: '내부메모' }), dv('a', '2026-12-03T14:00', { water: 5 }, { done: hk('2026-12-03T14:05', { partial: true, note: '2병만' }) }),
  dv('a', '2026-12-04T14:00', { water: 5 }, { cancel: hk('2026-12-04T14:01') }), dv('a', '2026-12-04T15:00', { water: 5 }, { fail: hk('2026-12-04T15:10', { why: '없음' }) }), dv('a', '2026-12-06T09:00', { water: 7 }, { done: hk('2026-12-06T09:10') })];
// 12/1 15:00 a방 입실 → 12/5 14:00 b방으로 옮김 → 12/8 11:00 퇴실
const segs = [{ rid: 'a', ci: '2026-12-01', out: '2026-12-05', from: T('2026-12-01T15:00'), to: T('2026-12-05T14:00') }, { rid: 'b', ci: '2026-12-05', out: '2026-12-08', from: T('2026-12-05T14:00'), to: T('2026-12-08T11:00') }];
const mk = w => RS.build({ segs, docsOf: r => new Map(Object.entries(docs[r])), deliv, others: [], today: '2026-12-20', wait: () => w || '' });
const V = mk(), s = V.sum, D = d => V.days.find(x => x.d === d);
rec('입실~퇴실 날짜를 하루도 빼지 않음(룸체인지 포함 8일)', V.days.map(x => +x.d.slice(8)).join() === '1,2,3,4,5,6,7,8' && V.many);
rec('앞 손님 청소(입실 전) · 뒤 손님용 청소(퇴실 뒤)는 합계에 없음', s.clean === 4 && D('2026-12-01').rows[0].k === 'pre' && !D('2026-12-08').clean, s.clean);
rec('직접 센 수와 기본값을 따로 더함', JSON.stringify([s.hand.large, s.hand.small, s.auto.large, s.auto.small]) === '[5,3,4,5]', JSON.stringify([s.hand, s.auto]));
rec('수 기록 없는 완료(0 · 0만 있는 도장)는 "0장"이 아니라 기록 없음', s.noLn === 1 && D('2026-12-07').rows[0].c.ln === null);
rec('손님이 거절한 날은 "기록 없음"과 따로', s.no === 1 && s.none === 1 && D('2026-12-04').none && !D('2026-12-03').none);
rec('비품 합계: 전달 완료만(취소 · 못 드림 · 일부만 · 앞 손님 · 옮긴 뒤 옛 방 제외)', s.got.water === 2 && s.part === 1 && s.fail === 1, JSON.stringify(s.got));
rec('옛 기록(어떻게 적었는지 모름)은 센 수로 보지 않음', !Object.keys(RS.linen({ ln: 'std', large: 2, small: 2 }).hand).length && !Object.keys(RS.linen({ ln: 'edit', large: 2, small: 2 }).hand).length);
rec('못 읽었거나 읽는 중이면 "기록 없음"이라고 하지 않음', ['busy', 'err'].every(w => !mk(w).days.some(x => x.none)) && !/>청소 기록 없음</.test(RS.html(mk('err'), { name: x => x.by, room: r => r, kind: k => k })));
const k = RS.text(V, 'ko', r => r + '호'), e = RS.text(V, 'en', r => r);
rec('손님 글: 직원 이름 · 메모 · 방법 · 기본값 수 · 일부 전달 없음', !/가짜|내부메모|2병만|문고리|바스 타월 4|생수 5/.test(k), k.replace(/\n/g, ' / '));
rec('손님 글: 프론트가 대신 누른 청소는 시각 없음', /12\/7 b호 객실 청소$/m.test(k));
rec('영어 글에 한글 없음', !/[가-힣]/.test(e.replace(/Room [ab]/g, '')), e.split('\n')[1]);
rec('확인된 기록이 없으면 빈 글', RS.text(RS.build({ segs, docsOf: () => new Map(), deliv: [], others: [], today: '2026-12-20' }), 'ko', r => r) === '');
const DAY = '2026-12-03', cl = (rid, sheet, doc) => ({ rid, date: DAY, doc, req: null, sheet, deliv: [dv(rid, DAY + 'T14:00', { water: 1 }, {})], others: [] });
const C = RS.cells({ cells: [cl('a', '재실청소'), cl('b', ''), cl('c', '재실청소', { reply: fo(DAY + 'T09:00', { type: 'refuse', window: '', items: '' }) })] }), H = c => RS.cellsHtml([c], { head: '호수', label: x => x.rid, name: z => z.by, room: r => r, kind: k => k });
rec('하루 모아 보기: 청소표에 있는 방만 "청소 기록 없음", 청소표에 없는 방은 빈칸, 거절한 방은 따로', C.L.map(x => x.none).join() === 'true,false,false' && C.sum.none.length === 1 && C.sum.no === 1 && /청소 기록 없음/.test(H(C.L[0])) && !/청소 기록 없음/.test(H(C.L[1])) && /청소 안 함 요청/.test(H(C.L[2])) && !/청소 기록 없음/.test(H(C.L[2])));
// 554 못 들어감: 간 때마다 · 되돌린 것은 뺌 · 손님 글 · 채팅 자동 글 규칙(0075 · 0079)에 안 걸림
{ OPS.Svc = OPS.Svc || { NOENT: { dnd: '방해 금지', refuse: '손님이 거절', in: '안에 계심' } }; const lg = (t, act) => hk('2026-12-03T' + t, { act }), dd = { stillIn: hk('2026-12-03T13:00', { why: 'dnd' }), log: [lg('13:00', '못 들어감 · 방해 금지'), lg('11:05', '못 들어감 되돌림'), lg('11:04', '못 들어감 · 손님이 거절'), lg('10:00', '못 들어감 · 안에 계심')] };
  const N = RS.build({ segs: [{ rid: 'a', ci: '2026-12-02', out: '2026-12-05', from: T('2026-12-02T15:00'), to: T('2026-12-05T11:00') }], docsOf: () => new Map([['2026-12-03', dd]]), deliv: [], others: [], today: '2026-12-20' }), z = RS.text(N, 'ko', r => r), ze = RS.text(N, 'en', r => r);
  rec('못 들어감: 간 때마다(10:00 · 13:00), 되돌린 것은 뺌, "기록 없음"과 따로', N.days.find(x => x.d === '2026-12-03').rows.map(r => r.why).join() === '안에 계심,방해 금지' && N.sum.went === 1 && N.sum.none === 1, JSON.stringify(N.sum));
  rec('손님 글에 못 들어간 날(직원 이름 없음 · 영어에 한글 없음)', /방해 금지 표시가 있어 청소하지 못했습니다 13:00/.test(z) && !/가짜/.test(z) && /Do Not Disturb sign 13:00/.test(ze) && !/[가-힣]/.test(ze), z.replace(/\n/g, ' / '));
  const fs = require('fs'), M = __dirname + '/../../supabase/migrations/', rx = ['0075_work_chat_auto.sql', '0079_work_chat_arrivals.sql'].flatMap(f => [...fs.readFileSync(M + f, 'utf8').matchAll(/\(\d+, 'roomSvc', null, '([^']+)'/g)].map(m => new RegExp(m[1]))), acts = [...fs.readFileSync(__dirname + '/../../js/svc.js', 'utf8').matchAll(/"(못 들어감[^"]*)"/g)].map(m => m[1]).concat(['방해 금지', '손님이 거절', '안에 계심'].map(w => '못 들어감 · ' + w));
  rec('채팅 자동 글 규칙에 걸리는 이력 이름 없음', rx.length >= 14 && acts.length >= 5 && !acts.some(a => rx.some(r => r.test(a))), rx.length + '규칙 · ' + acts.join(' | ')); }
// 579 최종 청소표의 완료: OPS에 끝난 기록이 있으면 OPS만 · 시각 · 수 없음 · 메모에 청소 안 함은 세지 않음 · 입실 전 준비와 퇴실 뒤 청소는 합계에 없음
{ const SH = { a: { '2026-12-01': ['객실청소', 1], '2026-12-02': ['재실청소', 1], '2026-12-04': ['전체재실', 1], '2026-12-05': ['객실청소', 1] }, b: { '2026-12-05': ['객실청소', 1], '2026-12-07': ['재실청소', 0], '2026-12-08': ['객실청소', 1] } }, dc = { a: { '2026-12-02': docs.a['2026-12-02'], '2026-12-04': { start: hk('2026-12-04T10:00') } }, b: {} };
  const sheetOf = (d, r) => { const z = SH[r][d]; return z ? { kinds: [z[0]], st: z[1], who: '가짜담당' } : null; }, b = o => RS.build(Object.assign({ segs, docsOf: r => new Map(Object.entries(dc[r])), deliv: [], others: [], today: '2026-12-20' }, o)), S = b({ sheetOf }), O = b({}), G = d => S.days.find(x => x.d === d), h = { name: x => x.by, room: r => r, kind: k => k }, H = RS.html(S, h);
  rec('청소표 완료: OPS가 먼저(12/2는 OPS 줄만), 없는 날만 더함', G('2026-12-02').rows.map(r => r.k).join() === 'clean' && S.sum.clean === 2 && S.sum.sheet === 1 && O.sum.clean === 1, JSON.stringify(S.sum));
  rec('입실 전 준비(12/1 · 옮긴 날 새 방) = 「입실 전」, 나간 뒤 옛 방 · 퇴실일 객실청소는 없음', G('2026-12-01').rows[0].pre && G('2026-12-05').rows.map(r => r.k + r.rid + r.pre).join() === 'sheetbtrue' && !G('2026-12-08').rows.length, JSON.stringify(G('2026-12-05').rows));
  rec('시작만 누른 날: 시작은 그대로 + 「완료 · 청소표」, "완료 기록 없음"은 없음', G('2026-12-04').rows.map(r => r.k).join() === 'clean,sheet' && !/완료 기록 없음/.test(H));
  rec('메모에 청소 안 함: 청소로 세지 않고 "기록 없음"도 아님', S.sum.sx === 1 && !G('2026-12-07').clean && !G('2026-12-07').none && /메모는 청소 안 함/.test(H), S.sum.none);
  rec('화면에 담당 · 출처, 시각 · 수는 지어내지 않음', /완료 · 청소표<\/b> <span class="w">청소표 담당 <span data-noi18n>가짜담당/.test(H) && !/23:59|00:00/.test(H) && !S.sum.hand.large === !O.sum.hand.large);
  const k = RS.text(S, 'ko', r => r + '호'), e = RS.text(S, 'en', r => r);
  rec('손님 글: 청소표로 확인된 날은 날짜와 종류만, 안 한 날 · 담당 이름은 없음', /- 12\/4 a호 객실 전체 청소$/m.test(k) && !/12\/7|12\/1 |가짜담당/.test(k) && !/[가-힣]/.test(e.replace(/Room [ab]/g, '')), k.replace(/\n/g, ' / '));
  const c = (sd, doc) => ({ rid: 'a', date: DAY, doc, req: null, sheet: '재실청소', sd, deliv: [], others: [] }), Z = RS.cells({ cells: [c({ kinds: ['재실청소'], st: 1, who: '' }), c({ kinds: ['재실청소'], st: 0, who: '' }), c(null)] });
  rec('하루 모아 보기: 청소표로 끝난 방 · 안 한 방은 「기록 없는 방」에서 빠짐', Z.sum.sheet === 1 && Z.sum.sx === 1 && Z.sum.none.length === 1 && Z.sum.clean === 1);
  require('../../web/csv-sets.js'); const CS = OPS.CsvSets, R = CS.cleanRows({ '2026-12-02': [{ roomId: 'a', done: hk('2026-12-02T10:41', { kind: '재실청소' }) }, { roomId: 'b', start: hk('2026-12-02T10:00') }] }, id => ({ bld: '본관', no: id }), ['a', 'b'].map(id => ({ date: '2026-12-02', id, bld: '본관', no: id, kind: '재실청소', asg: '가짜담당' })));
  rec('CSV: 기록 출처 칸, OPS에 있으면 OPS 줄만, 청소표 줄은 시각 · 완료한 사람 빈칸', CS.CLEAN_COLS.some(x => x.h === '기록 출처') && R.map(x => x.no + x.src + x.done + x.doneBy).join() === 'aOPS10:41가짜키핑,b청소표', JSON.stringify(R.map(x => x.src))); }
// web/view-as.js(직원 화면 보기 636)는 값을 쓰지 않고 읽기 허용 목록에 함수 이름만 적음 — 그 목록 안의 이름 하나만 빼고 봄(목록 밖에서 쓰면 걸림)
{ const fs = require('fs'), Q = __dirname + '/../../', src = f => { const t = fs.readFileSync(Q + f, 'utf8'); return f === 'web/view-as.js' ? t.replace(/(const READ = new Set\(\("[^)]*?)\bclean_sheet_done\b/, '$1') : t; }, L = ['js', 'web', 'settle', 'supabase/functions', 'tools/gsheet-push'].flatMap(d => fs.readdirSync(Q + d, { recursive: true }).filter(f => /\.(js|ts|gs|html)$/.test(f)).map(f => d + '/' + f)).filter(f => /SheetDone|clean_sheet_done/.test(src(f))).sort();
  rec('이 값을 쓰는 파일은 둘뿐 — 정산 · 내일 청소표 · 린넨 · 채팅 · 서버 함수는 모름', L.join() === 'js/app.js,web/room-stay.js', L.join()); }
{ // 읽기 창구: 오늘은 묻지 않음 · 한 번만 읽음 · 못 읽으면 예전 그대로 · CSV는 반쪽을 만들지 않음
  const SD = OPS.SheetDone, y = OPS.Rooms.addDays(OPS.ymd(Date.now()), -1), t = OPS.ymd(Date.now()), calls = []; SD.read = async (...a) => { calls.push(a.join()); return { rows: [[y, 'main', '201', '재실청소', 0], [y, 'main', '201', '객실청소', 1]], days: [[y, 'main', 1], [y, 'annex', 0]] }; };
  (async () => { SD.day(t); SD.day(y); SD.day(y); await new Promise(r => setTimeout(r, 20));
    rec('오늘은 묻지 않고 같은 날은 한 번만 · 같은 호수 두 줄은 완료가 먼저 · 중간본이면 기다림', calls.length === 1 && SD.of(y, { b: 'main', no: '201' }).st === 1 && !SD.of(y, { b: 'annex', no: '201' }) && SD.wait(y), calls.join('|'));
    calls.length = 0; const m = await SD.range(OPS.Rooms.addDays(t, -70), t); rec('CSV 기간은 31일씩 · 오늘 제외', calls.length === 3 && calls[2].split(',')[1] === y && m.size === 1, calls.join('|'));
    SD.read = async () => { throw { code: 'PGRST202' }; }; const n = await SD.range(y, y); SD.read = async () => { throw { code: '57014' }; }; let er = ''; try { await SD.range(y, y); } catch (e) { er = e.message; } rec('CSV: 함수가 아직 없으면 예전처럼, 읽기 실패면 만들지 않음', n === null && /읽지 못했습니다/.test(er), er);
    console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0); })(); }
