// 2026-12-07 업무 검색 1차(AI 없음) — 낱말 사전 · 찾기 계산 시험(js/search.js OPS.Search, 화면 없이 node에서)
//   ① "분실물 어디서 봐?" → 분실물 화면이 첫 결과(영어 lost · "Lost & found"도 같은 곳) ② 불출 · 수건 → 불출(작업대) ③ 인수인계 → 교대·인수인계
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
const TABS = ['board', 'svc', 'work', 'tpl', 'desk', 'shift', 'nlog', 'rooms', 'dash', 'naudit', 'settings'];   // 메뉴에 보이는 것(숨김 · 준비 중 제외)
const inApp = TABS.filter(t => new RegExp('\\{ id: "' + t + '", name: "').test(app));
const block = name => { const m = new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\];').exec(app); return m ? m[1] : ''; };
const AK = [...block('ARCH_KINDS').matchAll(/\["([a-z]+)",/g)].map(m => m[1]);
const SEND = [...block('SEND_TYPES').matchAll(/id: "([a-z]+)"/g)].map(m => m[1]);
const BF = [...app.matchAll(/add\("(c-[a-z]+)"/g)].map(m => m[1]);

rec('① "분실물 어디서 봐?" → 첫 결과 = 분실물(재고·분실물 메뉴)', ids('분실물 어디서 봐?')[0] === 'lost' && S.byId('lost').to.tab === 'desk', ids('분실물 어디서 봐?').join(','));
rec('① 영어 "lost" · "Lost & found" · "where is lost and found" → 같은 곳', ['lost', 'Lost & found', 'where is lost and found'].every(q => ids(q)[0] === 'lost'), ['lost', 'Lost & found', 'where is lost and found'].map(q => ids(q)[0]).join(','));
rec('① 붙여 쓴 조사("분실물은 어디에 있나요") · 다른 말(두고 간 물건 · 유실물)도 분실물', ['분실물은 어디에 있나요', '손님이 두고 간 물건', '유실물'].every(q => ids(q)[0] === 'lost'), ['분실물은 어디에 있나요', '손님이 두고 간 물건', '유실물'].map(q => ids(q)[0]).join(','));
rec('② "불출" · "수건" · "towel" → 불출(작업대)', ['불출', '수건', 'towel'].every(q => ids(q)[0] === 'deliv') && S.byId('deliv').to.tab === 'work', ['불출', '수건', 'towel'].map(q => ids(q)[0]).join(','));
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
  rec('⑤ 같은 점수는 사전 순("기록" → 낱말 앞머리가 맞는 보관함 먼저, 그 뒤 제목에 기록이 든 항목이 사전에 적힌 순서로)', tie.length === 6 && tie[0] === 'arch' && tie.slice(1).join() === 'nlog-re,nlog-cp,nlog-close,arch-lost,arch-hand' && tie.slice(1).every((id, i, a) => i === 0 || order.indexOf(a[i - 1]) < order.indexOf(id)), tie.join(','));
}
{
  const E = S.ENTRIES, dup = E.map(e => e.id).filter((x, i, a) => a.indexOf(x) !== i);
  rec('⑥ 사전 30~55개 · id 겹침 없음', E.length >= 30 && E.length <= 55 && dup.length === 0, `${E.length}개${dup.length ? ' · 겹침 ' + dup.join(',') : ''}`);
  const bad = E.filter(e => !e.ko || !e.en || !/[가-힣A-Z]/.test(e.ko) || /[가-힣]/.test(e.en) || !Array.isArray(e.w) || e.w.length < 2 || e.w.some(w => S.norm(w).length < 2)).map(e => e.id);
  rec('⑥ 모든 항목: 한국어 제목 · 영어 제목(한글 없음) · 낱말 2개 이상(각 2글자 이상)', bad.length === 0, bad.join(',') || '모두 맞음');
  const lang = E.filter(e => !e.w.some(w => /[가-힣]/.test(w)) || !(e.w.some(w => /^[a-z0-9 &\-']+$/i.test(w)) || /[a-z]/i.test(e.en))).map(e => e.id);
  rec('⑥ 모든 항목: 한국어 낱말과 영어 낱말이 함께 있음', lang.length === 0, lang.join(',') || '모두 맞음');
  rec('⑥ 시험이 아는 메뉴 · 보관함 종류 · 보내기 종류가 app.js에 그대로 있음', inApp.length === TABS.length && AK.length >= 8 && SEND.length >= 7 && BF.length >= 6, `메뉴 ${inApp.length}/${TABS.length} · 보관함 ${AK.join(',')} · 보내기 ${SEND.join(',')}`);
  const dest = E.filter(e => { const t = e.to || {};
    const kinds = ['tab', 'ext', 'guide'].filter(k => t[k]).length;
    if (kinds !== 1) return true;
    if (t.tab && !TABS.includes(t.tab)) return true;
    if (t.guide && !['start', 'terms'].includes(t.guide)) return true;
    if (t.ext && !app.includes('"' + t.ext + '"')) return true;   // 옆 메뉴 정산 링크 id(app.js SETTLE_MENU에 적힌 것)
    if (t.ak && (t.tab !== 'rooms' || !AK.includes(t.ak))) return true;
    if (t.send && (t.tab !== 'work' || !SEND.includes(t.send))) return true;
    if (t.bf && (t.tab !== 'board' || !BF.includes(t.bf))) return true;
    if (t.nl && (t.tab !== 'nlog' || !['re', 'cp'].includes(t.nl))) return true;
    return Object.keys(t).some(k => !['tab', 'ext', 'guide', 'ak', 'send', 'bf', 'nl'].includes(k));
  }).map(e => e.id);
  rec('⑥ 모든 항목의 가는 곳이 실제 화면(메뉴 id · 보관함 종류 · 보내기 종류 · 현황판 거르기 · 야간 기록 종류 · 안내 창 · 정산 링크)', dest.length === 0, dest.join(',') || '모두 맞음');
  const en = Object.keys(S.TAB_EN).filter(k => !TABS.includes(k)), noEn = TABS.filter(k => !S.TAB_EN[k]);
  rec('⑥ 메뉴 영어 이름: 모든 메뉴에 있고 없는 메뉴는 없음', en.length === 0 && noEn.length === 0, `${en.join(',')} ${noEn.join(',')}`.trim() || '모두 맞음');
  const roles = E.filter(e => (e.roles && !e.roles.every(r => ['FO', 'HK', 'FM', 'MG', 'MN'].includes(r))) || (e.sub && (e.sub.length !== 2 || /[가-힣]/.test(e.sub[1])))).map(e => e.id);
  rec('⑥ 부서 제한(roles)은 있는 부서 id만 · 위치 글자(sub)는 [한국어, 영어]', roles.length === 0, roles.join(',') || '모두 맞음');
  const com = Object.keys(S.COMMON).filter(r => S.COMMON[r].length > 6 || S.COMMON[r].some(id => !S.byId(id)));
  rec('⑥ 자주 찾는 것: 부서별 최대 6 · 모두 사전에 있는 id · 프론트 · 키핑 · 시설 · 관리자', com.length === 0 && ['FO', 'HK', 'FM', 'MG', 'MN'].every(r => (S.COMMON[r] || []).length > 0), com.join(',') || 'ok');
  // 공개 저장소: 사전 파일에 전화번호 · 메일 · 4자리 넘는 숫자(객실 번호 · 금액)가 없다(주석의 날짜 2026-12-07 · 12-07은 뺀다)
  const src = fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8').replace(/2026-12-\d\d/g, '').replace(/12-\d\d/g, '');
  const leak = (src.match(/\d{3,}|[\w.]+@[\w.]+\.\w+|원\b|₩/g) || []);
  rec('⑥ 사전 파일에 전화번호 · 메일 · 긴 숫자(객실 번호 · 금액) 없음', leak.length === 0, leak.slice(0, 5).join(',') || '없음');
  // where: 위치 한 줄(한국어 = 메뉴 이름을 받아서, 영어 = 사전의 영어 이름)
  const w1 = S.where(S.byId('lost'), false, '재고·분실물'), w2 = S.where(S.byId('lost'), true, '재고·분실물'), w3 = S.where(S.byId('settle-daily'), false, ''), w4 = S.where(S.byId('terms'), true, '');
  rec('⑥ 위치 한 줄: "메뉴 › 재고·분실물 › 분실물" · 영어는 한글 없이', w1 === '메뉴 › 재고·분실물 › 분실물' && w2 === 'Menu › Stock & Lost items › Lost items' && w3 === '메뉴 › 정산' && !/[가-힣]/.test(w4), `${w1} | ${w2} | ${w3} | ${w4}`);
  const uk = Object.keys(S.UI.ko), ue = Object.keys(S.UI.en);
  rec('⑥ 화면 글자: 한국어 · 영어 같은 칸 · 영어에 한글 없음 · 못 찾았을 때는 "메뉴에서 찾아 주세요"만', uk.join() === ue.join() && ue.every(k => !/[가-힣]/.test(S.UI.en[k])) && /메뉴에서 찾아 주세요/.test(S.UI.ko.none) && S.UI.ko.title === '무엇을 찾나요?', uk.join(','));
}
{ // 사전 파일은 순수 계산만: 화면 · 저장소 · 서버 · 바깥 주소를 만지지 않는다(주석은 빼고 본다)
  const code = fs.readFileSync(path.join(ROOT, 'js/search.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const hit = (code.match(/document\b|localStorage|sessionStorage|indexedDB|fetch\s*\(|XMLHttpRequest|WebSocket|navigator\b|OPS\.Store|supabase|https?:\/\/|console\./g) || []);
  rec('⑦ js/search.js는 순수 계산만(화면 · 저장소 · 서버 · 바깥 주소를 쓰지 않음)', hit.length === 0, hit.slice(0, 5).join(',') || '없음');
  const a1 = S.find('분실물').map(e => e.id).join(), n0 = S.ENTRIES.length; S.find('수건'); S.find('zzz');
  rec('⑦ find는 사전을 바꾸지 않는다(여러 번 불러도 같은 답 · 항목 수 그대로)', S.find('분실물').map(e => e.id).join() === a1 && S.ENTRIES.length === n0, a1);
}
console.log('결과:', fails ? '실패 ' + fails : '통과');
process.exit(fails ? 1 : 0);
