// 2026-12-07 업무 검색 1차(AI 없음) — 낱말 사전 · 찾기 계산 시험(js/search.js OPS.Search, 화면 없이 node에서)
//   ① "분실물 어디서 봐?" → 분실물 화면이 첫 결과(영어 lost · "Lost & found"도 같은 곳) ② 불출 · 수건 → 불출(처리 대기) ③ 인수인계 → 교대·인수인계
//   ④ 빈 칸 · 뜻 없는 글자 → 결과 없음(빈 칸일 때의 "최근 · 자주 찾는 것"은 화면 몫) ⑤ 최대 6개 · 같은 점수는 사전 순 · 권한 거르기(ok)를 먼저 한 뒤 자른다
//   ⑥ 사전 점검: id 겹침 없음 · 한국어/영어 제목 · 낱말 2개 이상 · 가는 곳이 실제 메뉴/상태 · 전화번호 · 긴 숫자(객실 번호 · 금액) 없음
// 사용: node tools/qa/search-test.js <저장소 경로>
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
global.window = global; global.OPS = {};
require(path.join(ROOT, 'js/search.js'));
const S = global.OPS.Search;
let fails = 0;
const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ids = q => S.find(q).map(e => e.id);

// 가는 곳 점검에 쓰는 실제 값: js/app.js에서 읽는다(메뉴 id · 보관함 종류 · 보내기 종류) — 사전이 없는 화면을 가리키면 여기서 잡힌다
const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const TABS = ['center', 'board', 'svc', 'rplan', 'work', 'tpl', 'desk', 'shift', 'nlog', 'rooms', 'dash', 'naudit', 'settings'];   // 메뉴에 보이는 것(숨김 · 준비 중 제외)
const inApp = TABS.filter(t => new RegExp('\\{ id: "' + t + '", name: "').test(app));
const block = name => { const m = new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\];').exec(app); return m ? m[1] : ''; };
const AK = [...block('ARCH_KINDS').matchAll(/\["([a-z]+)",/g)].map(m => m[1]).concat("parcel");   // 택배(2026-12-27)는 서버에 있을 때만 끼워 넣는 종류
const SEND = [...block('SEND_TYPES').matchAll(/id: "([a-z]+)"/g)].map(m => m[1]);
const BF = [...app.matchAll(/add\("(c-[a-z]+)"/g)].map(m => m[1]);

rec('① "분실물 어디서 봐?" → 첫 결과 = 분실물(보관함 「분실물」 — 2026-12-17 한 곳)', ids('분실물 어디서 봐?')[0] === 'lost' && S.byId('lost').to.tab === 'rooms' && S.byId('lost').to.ak === 'lost', ids('분실물 어디서 봐?').join(','));
rec('① 영어 "lost" · "Lost & found" · "where is lost and found" → 같은 곳', ['lost', 'Lost & found', 'where is lost and found'].every(q => ids(q)[0] === 'lost'), ['lost', 'Lost & found', 'where is lost and found'].map(q => ids(q)[0]).join(','));
rec('① 붙여 쓴 조사("분실물은 어디에 있나요") · 다른 말(두고 간 물건 · 유실물)도 분실물', ['분실물은 어디에 있나요', '손님이 두고 간 물건', '유실물'].every(q => ids(q)[0] === 'lost'), ['분실물은 어디에 있나요', '손님이 두고 간 물건', '유실물'].map(q => ids(q)[0]).join(','));
rec('② "불출" · "수건" · "towel" → 불출(처리 대기)', ['불출', '수건', 'towel'].every(q => ids(q)[0] === 'deliv') && S.byId('deliv').to.tab === 'work', ['불출', '수건', 'towel'].map(q => ids(q)[0]).join(','));
rec('② "수건 재고"는 재고가 먼저(긴 낱말이 높다)', ids('수건 재고')[0] === 'stock', ids('수건 재고').join(','));
rec('③ "인수인계" · "handover" → 교대·인수인계', ['인수인계', 'handover'].every(q => ids(q)[0] === 'handover') && S.byId('handover').to.tab === 'shift', ['인수인계', 'handover'].map(q => ids(q).join('/')).join(' · '));
rec('④ 빈 칸 · 빈칸만 · 물음표만 → 결과 없음', [undefined, '', '   ', '?'].every(q => S.find(q).length === 0), '0');
rec('④ 뜻 없는 글자 · 묻는 말만("어디서 봐?" · "how do i") → 결과 없음', ['ㅋㅋㅋ zzqx', 'asdfgh', '어디서 봐?', 'how do i', '화면'].every(q => S.find(q).length === 0), ['ㅋㅋㅋ zzqx', 'asdfgh', '어디서 봐?', 'how do i', '화면'].map(q => S.find(q).length).join(','));
rec('④ 영어는 낱말 단위로("fixture"는 fix가 아님 · "ost"는 lost가 아님) · 한 글자는 무시', S.find('fixture').length === 0 && S.find('ost').length === 0 && S.find('방').length === 0, 'ok');
{
  const many = S.find('rooms'), same = S.find('rooms').map(e => e.id).join(',');
  const order = S.ENTRIES.map(e => e.id), tie = ids('기록');   // 제목에 "기록"이 든 항목들 = 같은 점수
  rec('⑤ 최대 6개 · 같은 물음은 늘 같은 순서', many.length <= 6 && many.map(e => e.id).join(',') === same && S.find('객실', { max: 2 }).length <= 2, `${many.length}개 · ${same}`);
  const noLost = S.find('분실물', { ok: e => e.id !== 'lost' }).map(e => e.id);
  const only = S.find('rooms', { ok: e => e.id === 'set-rooms' }).map(e => e.id);
  rec('⑤ 권한 거르기(ok)는 자르기 전에: 막힌 항목은 안 나오고, 그 자리는 다음 항목이 채운다', !noLost.includes('lost') && noLost[0] === 'arch-lost' && only.join() === 'set-rooms', `${noLost.join(',')} · ${only.join(',')}`);
  rec('⑤ 같은 점수는 사전 순("기록" → 낱말 앞머리가 맞는 보관함 먼저, 그 뒤 제목에 기록이 든 항목이 사전에 적힌 순서로)', tie.length === 6 && tie[0] === 'arch' && tie.slice(1).join() === 'nlog-cp,arch-lost,arch-hand,arch-ooo,arch-photo' && tie.slice(1).every((id, i, a) => i === 0 || order.indexOf(a[i - 1]) < order.indexOf(id)), tie.join(','));
}
{
  const E = S.ENTRIES, dup = E.map(e => e.id).filter((x, i, a) => a.indexOf(x) !== i);
  rec('⑥ 사전 30~65개 · id 겹침 없음', E.length >= 30 && E.length <= 65 && dup.length === 0, `${E.length}개${dup.length ? ' · 겹침 ' + dup.join(',') : ''}`);
  const bad = E.filter(e => !e.ko || !e.en || !/[가-힣A-Z]/.test(e.ko) || /[가-힣]/.test(e.en) || !Array.isArray(e.w) || e.w.length < 2 || e.w.some(w => S.norm(w).length < 2)).map(e => e.id);
  rec('⑥ 모든 항목: 한국어 제목 · 영어 제목(한글 없음) · 낱말 2개 이상(각 2글자 이상)', bad.length === 0, bad.join(',') || '모두 맞음');
  const lang = E.filter(e => !e.w.some(w => /[가-힣]/.test(w)) || !(e.w.some(w => /^[a-z0-9 &\-']+$/i.test(w)) || /[a-z]/i.test(e.en))).map(e => e.id);
  rec('⑥ 모든 항목: 한국어 낱말과 영어 낱말이 함께 있음', lang.length === 0, lang.join(',') || '모두 맞음');
  rec('⑥ 시험이 아는 메뉴 · 보관함 종류 · 보내기 종류가 app.js에 그대로 있음', inApp.length === TABS.length && AK.length >= 8 && SEND.length >= 7 && BF.length >= 6, `메뉴 ${inApp.length}/${TABS.length} · 보관함 ${AK.join(',')} · 보내기 ${SEND.join(',')}`);
  const dest = E.filter(e => { const t = e.to || {};
    const kinds = ['tab', 'ext', 'guide', 'audit'].filter(k => t[k]).length;
    if (kinds !== 1) return true;
    if (t.tab && !TABS.includes(t.tab)) return true;
    if (t.guide && !['start', 'terms'].includes(t.guide)) return true;
    if (t.ext && !app.includes('"' + t.ext + '"')) return true;   // 옆 메뉴 정산 링크 id(app.js SETTLE_MENU에 적힌 것)
    if (t.ak && (t.tab !== 'rooms' || ![...AK, 'papa'].includes(t.ak))) return true;
    if (t.send && (t.tab !== 'work' || !SEND.includes(t.send))) return true;
    if (t.bf && (t.tab !== 'board' || !BF.includes(t.bf))) return true;
    if (t.nl && (t.tab !== 'nlog' || !['re', 'cp'].includes(t.nl))) return true;
    if (t.ctab && (t.tab !== 'center' || !['chat', 'arr', 'ntc', 'todo', 'alert'].includes(t.ctab))) return true;
    if (t.tq && t.tab !== 'tpl') return true;
    if (t.ctm && t.tab !== 'svc') return true;
    if (t.dp && t.tab !== 'board') return true;   // 도어락 비번 = 운영판에서 객실 누르기
    if (t.audit && !app.includes('$("auditBtn")')) return true;
    if (t.at && (!t.tab || !(app + fs.readFileSync(path.join(__dirname, '../../web/stock.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../../web/parcel.js'), 'utf8')).includes('id="' + t.at + '"'))) return true;   // 2026-12-12 검수 ⑥ 옮긴 뒤 내려 갈 칸 id(app.js에 그 칸이 있어야 함)
    return Object.keys(t).some(k => !['tab', 'ext', 'guide', 'ak', 'send', 'bf', 'nl', 'at', 'ctab', 'tq', 'ctm', 'dp', 'audit'].includes(k));
  }).map(e => e.id);
  rec('⑥ 모든 항목의 가는 곳이 실제 화면(메뉴 id · 보관함 종류 · 보내기 종류 · 현황판 거르기 · 야간 기록 종류 · 안내 창 · 정산 링크)', dest.length === 0, dest.join(',') || '모두 맞음');
  const en = Object.keys(S.TAB_EN).filter(k => !TABS.includes(k)), noEn = TABS.filter(k => !S.TAB_EN[k]);
  rec('⑥ 메뉴 영어 이름: 모든 메뉴에 있고 없는 메뉴는 없음', en.length === 0 && noEn.length === 0, `${en.join(',')} ${noEn.join(',')}`.trim() || '모두 맞음');
  const roles = E.filter(e => (e.roles && !e.roles.every(r => ['FO', 'HK', 'FM', 'MG', 'MN'].includes(r))) || (e.sub && (e.sub.length !== 2 || /[가-힣]/.test(e.sub[1])))).map(e => e.id);
  rec('⑥ 부서 제한(roles)은 있는 부서 id만 · 위치 글자(sub)는 [한국어, 영어]', roles.length === 0, roles.join(',') || '모두 맞음');
  const com = Object.keys(S.COMMON).filter(r => S.COMMON[r].length > 6 || S.COMMON[r].some(id => !S.byId(id)));
  rec('⑥ 자주 찾는 것: 부서별 최대 6 · 모두 사전에 있는 id · 프론트 · 키핑 · 시설 · 관리자', com.length === 0 && ['FO', 'HK', 'FM', 'MG', 'MN'].every(r => (S.COMMON[r] || []).length > 0), com.join(',') || 'ok');
  // 공개 저장소: 사전 파일에 전화번호 · 메일 · 4자리 넘는 숫자(객실 번호 · 금액)가 없다(주석의 날짜 2026-12-07 · 12-07은 뺀다)
  //   2026-12-08 안내 글의 예시 한 줄씩만 허락한다(대표 결정 83 원문의 예 "10월 7일 518호 분실물" — 이미 공개된 결정 기록의 글자). 그 밖의 세 자리 넘는 숫자는 그대로 막는다
  const src = fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8').replace(/2026-12-\d\d/g, '').replace(/12-\d\d/g, '').replace('(예: 10월 7일 518호 분실물)', '').replace('(e.g. 10/7 518 lost item)', '');
  const leak = (src.match(/\d{3,}|[\w.]+@[\w.]+\.\w+|원\b|₩/g) || []);
  rec('⑥ 사전 파일에 전화번호 · 메일 · 긴 숫자(객실 번호 · 금액) 없음', leak.length === 0, leak.slice(0, 5).join(',') || '없음');
  // where: 위치 한 줄(한국어 = 메뉴 이름을 받아서, 영어 = 사전의 영어 이름)
  const w1 = S.where(S.byId('lost'), false, '보관함'), w2 = S.where(S.byId('lost'), true, '보관함'), w3 = S.where(S.byId('settle-daily'), false, ''), w4 = S.where(S.byId('terms'), true, '');
  rec('⑥ 위치 한 줄: "메뉴 › 보관함 › 분실물" · 영어는 한글 없이', w1 === '메뉴 › 보관함 › 분실물' && w2 === 'Menu › Archive › Lost items' && w3 === '메뉴 › 정산' && !/[가-힣]/.test(w4), `${w1} | ${w2} | ${w3} | ${w4}`);
  const uk = Object.keys(S.UI.ko), ue = Object.keys(S.UI.en);
  rec('⑥ 화면 글자: 한국어 · 영어 같은 칸 · 영어에 한글 없음 · 못 찾았을 때는 "메뉴에서 찾아 주세요"만', uk.join() === ue.join() && ue.every(k => !/[가-힣]/.test(S.UI.en[k])) && /메뉴에서 찾아 주세요/.test(S.UI.ko.none) && S.UI.ko.title === '무엇을 찾나요?', uk.join(','));
}
{ // 2026-12-23 재검수 A16: 결과가 없거나 엉뚱한 곳이던 말 12개
  const want = { 인보이스: 'invoice', 영수증: 'invoice', 노쇼: 'arr', 와이파이: 'tpl-wifi', 공지: 'notice', DB명단: 'settle-db', 환불: 'tpl-refund', 연장: 'tpl-extend', 하자: 'send-repair', 주차: 'tpl-park', '내일 청소표': 'ctmake', '내일 청소표 어디서 만들어요?': 'ctmake', 체크인: 'arr' };
  const bad = Object.keys(want).filter(q => ids(q)[0] !== want[q]).map(q => q + '→' + ids(q).slice(0, 2).join('/'));
  rec('⑥-2 A16 인보이스 · 영수증 · 노쇼 · 와이파이 · 공지 · DB명단 · 환불 · 연장 · 하자 · 주차 · 내일 청소표 · 체크인 → 맞는 화면이 첫 결과', bad.length === 0, bad.join(',') || Object.keys(want).length + '가지 맞음');
  const noCc = S.find('체크인', { ok: e => e.to.tab !== 'center' }).map(e => e.id);
  rec('⑥-2 커맨드 센터가 없으면(채팅 서버 전) "체크인"은 전처럼 입실 예정 객실 · "청소표"는 그대로 청소표', noCc[0] === 'in' && ids('청소표')[0] === 'svc', noCc.join(','));
}
{ // 사전 파일은 순수 계산만: 화면 · 저장소 · 서버 · 바깥 주소를 만지지 않는다(주석은 빼고 본다)
  const code = fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const hit = (code.match(/document\b|localStorage|sessionStorage|indexedDB|fetch\s*\(|XMLHttpRequest|WebSocket|navigator\b|OPS\.Store|supabase|https?:\/\/|console\./g) || []);
  rec('⑦ js/search.js는 순수 계산만(화면 · 저장소 · 서버 · 바깥 주소를 쓰지 않음)', hit.length === 0, hit.slice(0, 5).join(',') || '없음');
  const a1 = S.find('분실물').map(e => e.id).join(), n0 = S.ENTRIES.length; S.find('수건'); S.find('zzz');
  rec('⑦ find는 사전을 바꾸지 않는다(여러 번 불러도 같은 답 · 항목 수 그대로)', S.find('분실물').map(e => e.id).join() === a1 && S.ENTRIES.length === n0, a1);
}

// ---- ⑧ 2026-12-08 호수 + 날짜 + 업무 종류(대표 결정 83): parse(묻는 말, 오늘) — 순수 계산 ----
//   시험의 호수는 꾸민 값(NO)이다. "오늘"은 고정(TODAY)해서 해 넘김을 본다
{
  const TODAY = '2026-12-08', NO = String(700 + 77), NO4 = String(1200 + 34);
  const P = q => S.parse(q, TODAY), sig = q => { const p = P(q); return [p.room, p.date, p.recs.join('+')].join('|'); };
  const eq = (q, want) => sig(q) === want;
  const all = 'rec-lost+rec-repair+rec-clean';
  const cases = [
    [`10월 7일 ${NO}호 분실물`, `${NO}|2026-10-07|rec-lost`], [`${NO}호 분실물`, `${NO}||rec-lost`], [`10/7 ${NO} 수리`, `${NO}|2026-10-07|rec-repair`],
    [`10.7 ${NO4}호 청소`, `${NO4}|2026-10-07|rec-clean`], [`2026-10-07 ${NO4}호 시설`, `${NO4}|2026-10-07|rec-repair`], [`2026년 10월 7일 ${NO}호 고장`, `${NO}|2026-10-07|rec-repair`],
    [`어제 ${NO}호 청소`, `${NO}|2026-12-07|rec-clean`], ['그제 분실물', '|2026-12-06|rec-lost'], [`room ${NO} lost 10/7`, `${NO}|2026-10-07|rec-lost`], [`lost item ${NO4} yesterday`, `${NO4}|2026-12-07|rec-lost`]
  ];
  const bad = cases.filter(([q, w]) => !eq(q, w)).map(([q]) => q + ' → ' + sig(q));
  rec('⑧ 호수 + 날짜 + 종류: "10월 7일 ○○○호 분실물" · "10/7 ○○○ 수리" · "해-월-일" · 어제 · 그제 · 영어', bad.length === 0, bad.join(' / ') || `${cases.length}가지 맞음`);
  rec('⑧ 해가 없는 날짜: 지난 날은 올해, 아직 오지 않은 날(12월 30일)은 지난해 · 오늘(12월 8일)은 올해', P(`12월 30일 ${NO}호`).date === '2025-12-30' && P(`12월 8일 ${NO}호`).date === '2026-12-08' && P(`1월 2일 ${NO}호`).date === '2026-01-02', [P(`12월 30일 ${NO}호`).date, P(`12월 8일 ${NO}호`).date, P(`1월 2일 ${NO}호`).date].join(','));
  rec('⑧ 없는 날 · 앞날은 날짜로 치지 않는다(13월 40일 · 2월 30일 · 해를 적은 내일을 지난해로 읽지 않음)', P(`13월 40일 ${NO}호`).date === '' && P(`2월 30일 ${NO}호`).date === '' && sig(`2026년 12월 9일 ${NO}호`) === `${NO}||${all}`, [sig(`13월 40일 ${NO}호`), sig(`2월 30일 ${NO}호`), sig(`2026년 12월 9일 ${NO}호`)].join(' / '));
  rec('⑧ 호수 · 날짜만 적으면 3가지 모두 · 다른 뜻 있는 낱말("수건")이 있으면 기록 줄 없음(기존 찾기에 맡김)', sig(NO4) === `${NO4}||${all}` && sig(`${NO}호 10월 7일`) === `${NO}|2026-10-07|${all}` && sig(`${NO}호 수건`) === `${NO}||` && sig(`${NO}번 방 고장`) === `${NO}||rec-repair`, [sig(NO4), sig(`${NO}호 수건`), sig(`${NO}번 방 고장`)].join(' / '));
  const none = ['분실물 어디서 봐?', '오늘 퇴실', '오늘 청소', '30일', '90일 보관함', '3층 청소', '100건', 'vip', NO + '00', '', undefined];
  const leak = none.filter(q => { const p = P(q); return p.room || p.date || p.recs.length; });
  rec('⑧ 호수 · 날짜가 없는 말은 그대로(걸러서 여는 줄 없음): "오늘 퇴실" · "30일" · "3층 청소" · 다섯 자리 숫자 · 빈 칸', leak.length === 0, leak.join(',') || `${none.length}가지 모두 없음`);
  rec('⑧ 기존 찾기 결과는 그대로("분실물 어디서 봐?" 첫 결과 = 분실물 · "오늘 퇴실" 첫 결과 = 오늘 퇴실 객실)', ids('분실물 어디서 봐?')[0] === 'lost' && ids('오늘 퇴실')[0] === 'out', ids('오늘 퇴실').join(','));
  const R3 = S.REC, tabsOk = R3.every(e => TABS.includes(e.to.tab) && (!e.to.ak || AK.includes(e.to.ak)));
  rec('⑧ 기록 종류 3가지: 가는 곳이 실제 메뉴 · 보관함 종류 · 한국어/영어 제목 · id가 사전과 겹치지 않음', R3.length === 3 && tabsOk && R3.every(e => e.ko && e.en && !/[가-힣]/.test(e.en) && !S.byId(e.id)) && R3.map(e => e.to.tab).join() === 'rooms,rooms,svc', R3.map(e => e.id + '→' + e.to.tab + (e.to.ak ? '/' + e.to.ak : '')).join(' · '));
  const p = P(`10월 7일 ${NO}호 분실물`), q = P(`12월 30일 ${NO}호 청소`);
  rec('⑧ 결과 줄 제목: "○○○호 · 10월 7일 · 분실물" · 영어 "Room ○○○ · 해-월-일 · Lost items" · 올해가 아니면 해를 적음', S.recTitle(S.recById('rec-lost'), p, false, TODAY) === `${NO}호 · 10월 7일 · 분실물` && S.recTitle(S.recById('rec-lost'), p, true, TODAY) === `Room ${NO} · 2026-10-07 · Lost items` && S.recTitle(S.recById('rec-clean'), q, false, TODAY) === `${NO}호 · 2025년 12월 30일 · 청소 기록`, S.recTitle(S.recById('rec-clean'), q, false, TODAY));
  // ---- ⑨ 2026-12-09 호수 + 기록 · 이력 · 히스토리 → 객실 이력 줄(결정 38 · 83)
  const hs = q => { const p = P(q); return [p.recs.join('+'), p.hist ? 'H' : '-', p.histTop ? 'T' : '-'].join('|'); };
  const hc = [
    [`${NO} 기록`, '|H|T'], [`${NO}호 히스토리`, '|H|T'], [`${NO}호 이력`, '|H|T'], [`room ${NO} history`, '|H|T'], [`${NO4}호 기록 보여줘`, '|H|T'],   // 기록 낱말만 → 객실 이력 줄 하나(맨 위)
    [NO, `${all}|H|-`], [`${NO}호`, `${all}|H|-`],                                              // 호수만 → 전처럼 3가지가 먼저, 객실 이력은 그 아래
    [`${NO}호 수리 기록`, 'rec-repair|H|-'], [`${NO}호 분실물`, 'rec-lost|-|-'],                 // 종류 낱말이 있으면 그 종류가 먼저. 기록 낱말이 없으면 객실 이력 줄 없음
    [`10월 7일 ${NO}호 기록`, `${all}|-|-`], [`어제 ${NO}호 이력`, `${all}|-|-`],                 // 날짜를 적으면 객실 이력 줄 없음(날짜 거르기가 없다) → 그날의 3가지
    [`${NO}호 수건`, '|-|-'], ['기록', '|-|-'], ['호수 히스토리', '|-|-'], ['logbook', '|-|-']    // 호수가 없거나 다른 낱말이면 없음
  ];
  const hbad = hc.filter(([q, w]) => hs(q) !== w).map(([q]) => q + ' → ' + hs(q));
  rec('⑨ 호수 + 기록 · 이력 · 히스토리 → 객실 이력 줄(맨 위) · 호수만 → 3가지 뒤 · 날짜가 있으면 없음 · 호수가 없으면 없음', hbad.length === 0, hbad.join(' / ') || `${hc.length}가지 맞음`);
  rec('⑨ 호수 없이 "호수 히스토리" · "방 기록" · "room history" → 사전의 「객실 이력」(현황판에서 객실 누르기 안내)이 첫 결과', ['호수 히스토리', '방 기록', '객실 히스토리', 'room history'].every(q => ids(q)[0] === 'roomhist') && S.byId('roomhist').to.tab === 'board' && ids('기록')[0] === 'arch', ['호수 히스토리', '방 기록', 'room history', '기록'].map(q => ids(q)[0]).join(','));
  rec('⑨ 화면 글자: 객실 이력 줄 이름 · 위치 글자가 한국어 · 영어에 있음 · 안내에 "기록" 예시', S.UI.ko.hist === '객실 이력' && !!S.UI.ko.histSub && S.UI.en.hist === 'Room history' && !/[가-힣]/.test(S.UI.en.histSub) && /기록/.test(S.UI.ko.note) && /history/.test(S.UI.en.note), S.UI.ko.hist + ' · ' + S.UI.en.hist);
  const snap = JSON.stringify(S.REC); P(`10월 7일 ${NO}호 분실물`); P('어제');
  rec('⑧ parse는 사전을 바꾸지 않는다 · 옛 사파리에 없는 뒤돌아보기(lookbehind) 정규식을 쓰지 않는다', JSON.stringify(S.REC) === snap && !/\(\?<[=!]/.test(fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8')), 'ok');
}
console.log('결과:', fails ? '실패 ' + fails : '통과');
process.exit(fails ? 1 : 0);
