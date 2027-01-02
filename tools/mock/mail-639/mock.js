// 메일 예약 자동 배정(실험 사본) 시안 — 이름 · 번호 · 금액 · 호수 · 타입 모두 지어낸 값. node tools/mock/mail-639/mock.js → png 4장
'use strict';
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), D = __dirname, CSS = /<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(D, '../../sheet-pilot/dialog.html'), 'utf8'))[1];
const N = ['HONG GILDONG', 'SAMPLE ANNA', 'TEST KENJI', 'DEMO MARIA', 'FAKE LIWEI', 'MOCK PETER', 'KIM GAJJA', 'EXAMPLE JOHN'];
const J = [ // 이름, 번호, 동, 타입, 입실, 퇴실, 박, 금액, 호수, 옮김, 연락처
  [0, '1800000001', '본관', 'A 타입', '1/7', '1/10', 3, '315,000', '904', 0, '010-0000-0001'], [1, '1800000018', '본관', 'B 타입', '1/8', '1/9', 1, '104,500', '1206', 0, ''], [2, '1800000025', '본관', 'B 타입', '1/8', '1/12', 4, '452,000', '707', 2, '+81 90-0000-0001'],
  [3, '1800000032', '신관', 'C 타입', '1/7', '1/8', 1, '98,000', '1511', 0, ''], [4, '1800000049', '신관', 'C 타입', '1/30', '2/2', 3, '276,000', '812', 0, ''], [5, '1800000056', '신관', 'D 타입', '1/15', '1/17', 2, '221,400', '1403', 1, '010-0000-0002']];
const MV = [['본관', 'MOVED ONE', '1700000011', '1/8~1/10', '707', '1107'], ['본관', 'MOVED TWO', '1700000028', '1/11~1/12', '707', '305'], ['신관', 'MOVED THREE', '1700000035', '1/15~1/16', '1403', '609']];
const extra = `.stage{width:1040px;min-height:720px;position:relative;padding-bottom:70px}footer{position:absolute}h2{margin-top:22px}.big{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}.b{display:inline-block;font-size:12px;font-weight:600;padding:1px 7px;border-radius:6px;border:1px solid #cfcfcf;margin-right:6px}.num{font-variant-numeric:tabular-nums}
.cp{min-height:32px;padding:0 10px;font-size:13px;border-radius:8px}.ck{display:inline-flex;gap:8px;align-items:center;min-height:36px;white-space:nowrap}.ck input{width:20px;height:20px;accent-color:#257c55}tr.dn td{color:#777;background:#fafafa}tr.dn .big{color:#777}td{vertical-align:middle}td select{min-height:36px;border-radius:8px;border:1px solid #cfcfcf;background:#fff;padding:0 6px}.bar{height:8px;border-radius:4px;background:#e6e6e6;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;background:#257c55}
.memo{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-items:start}.memo section{background:#fff;border:1px solid #e3e3e3;border-radius:10px;padding:14px}.memo h3{margin:0 0 2px;font-size:17px}.memo pre{margin:10px 0 0;padding:12px;background:#fffbe6;border:1px solid #eadf9f;border-radius:6px;font:13px/1.45 "Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR",sans-serif;white-space:pre-wrap}.memo .pick{border:2px solid #257c55}`;
const page = (b, w) => `<!DOCTYPE html><meta charset="utf-8"><style>${CSS}${extra}</style><div class="stage" style="width:${w || 1040}px">${b}</div>`;
const tel = x => x[10] || '<span class="mut">메일에 없음</span>';
const s1 = page(`<main style="padding-bottom:20px"><div class="say"><b>예약표 메모 — 지금 적는 아고다 폼 그대로</b><p class="mut">줄 순서와 빈 줄까지 같습니다. 직원 이름 자리만 「자동」입니다. 값은 모두 지어낸 것입니다.</p></div><div class="memo"><section><h3>기본</h3><span class="mut">메일에 연락처가 없을 때</span><pre>아고다 - 자동

예약 번호
1800000001

확정된 예약

투숙객 이름
HONG GILDONG

투숙객 거주 국가
대한민국

연락처 정보
체크인
2027년 1월 7일 목요일, 15:00

체크아웃
2027년 1월 10일 일요일, 11:00


예약 로그

예약 생성일(방콕, UTC+7)
2027년 1월 2일 토요일, 12:05

최종 변경:
2027년 1월 2일 토요일, 12:05


객실 및 투숙 인원

객실 종류 및 혜택
1 x 본관 A 타입

KRW 315,000</pre></section><section><h3>연락처가 있을 때</h3><span class="mut">지금처럼 맨 위에 번호</span><pre>010-0000-0001

아고다 - 자동

예약 번호
1800000001

확정된 예약

투숙객 이름
HONG GILDONG

투숙객 거주 국가
대한민국

연락처 정보
체크인
2027년 1월 7일 목요일, 15:00

체크아웃
2027년 1월 10일 일요일, 11:00


예약 로그

예약 생성일(방콕, UTC+7)
2027년 1월 2일 토요일, 12:05

최종 변경:
2027년 1월 2일 토요일, 12:05


객실 및 투숙 인원

객실 종류 및 혜택
1 x 본관 A 타입

KRW 315,000</pre></section><section><h3>손님 요청이 있을 때</h3><span class="mut">지금처럼 금액 바로 위</span><pre>아고다 - 자동

예약 번호
1800000001

확정된 예약

투숙객 이름
HONG GILDONG

투숙객 거주 국가
대한민국

연락처 정보
체크인
2027년 1월 7일 목요일, 15:00

체크아웃
2027년 1월 10일 일요일, 11:00


예약 로그

예약 생성일(방콕, UTC+7)
2027년 1월 2일 토요일, 12:05

최종 변경:
2027년 1월 2일 토요일, 12:05


객실 및 투숙 인원

객실 종류 및 혜택
1 x 본관 A 타입

요청 사항 및 참고 사항

특별 요청 사항
High floor

KRW 315,000</pre></section></div></main>`, 1120);
const s2 = page(`<main><div class="top"><b>아고다 메일 예약</b><button>메일 다시 가져오기</button><span class="mut">회사 메일함 · 최근 3일 · 읽기만 함</span></div>
<div class="say"><b>새 예약 8건</b> — 바로 넣을 수 있음 6건, 직접 볼 것 2건<p class="mut">메일 31통 중 22건은 이미 예약표에 있어 뺐습니다 · 취소 메일 1통</p></div>
<h2>이렇게 배정합니다 <small>호수는 바꿀 수 있습니다. 같은 동 · 같은 타입 빈방만 나옵니다</small></h2>
<table><tr><th>넣기</th><th>예약</th><th>날짜</th><th>동 · 타입</th><th>연락처</th><th>입금가</th><th>호수</th><th></th></tr>${J.map(x => `<tr><td><label class="ck"><input type="checkbox" checked></label></td><td>${N[x[0]]}<br><span class="mut num">${x[1]}</span></td><td class="n">${x[4]}~${x[5]} · ${x[6]}박${x[4].split('/')[0] !== x[5].split('/')[0] ? '<br><span class="mut">달이 바뀌어 두 칸</span>' : ''}</td><td class="n"><span class="b">${x[2]}</span>${x[3]}</td><td class="n num">${tel(x)}</td><td class="n num">${x[7]}</td><td class="n"><select><option>${x[8]}호</option></select></td><td class="n">${x[9] ? `<span class="mv">예약 ${x[9]}건 옮김</span>` : '<span class="mut">빈방</span>'}</td></tr>`).join('')}</table>
<h2>직접 볼 것 2건 <small>예약표에 넣지 않습니다</small></h2><table><tr><th>예약</th><th>날짜</th><th>동 · 타입</th><th>까닭</th></tr>
<tr><td>${N[6]}<br><span class="mut num">1800000063</span></td><td class="n">1/9~1/10 · 1박</td><td class="n"><span class="b">본관</span>A 타입</td><td class="no">1/9 밤에 같은 타입 빈방이 하나도 없음</td></tr><tr><td>${N[7]}<br><span class="mut num">1800000070</span></td><td class="n">1/20~1/22 · 2박</td><td class="n"><span class="b">신관</span>D 타입 × 2</td><td class="no">방이 2개인 예약 — 사람이 나눠 적어야 함</td></tr></table>
<h2>취소 메일 옴 · 확인 1건 <small>예약표는 그대로 둡니다</small></h2><table><tr><th>예약번호</th><th>예약표</th><th>할 일</th></tr><tr><td class="num">1700000042</td><td>본관 1002호 · 1/13~1/14</td><td>아고다에서 취소가 맞는지 보고 직접 비워 주세요</td></tr></table></main>
<footer><span class="mut">표가 맞으면 → [예약표에 넣기] · 다음은 윙스에 적을 호수 목록</span><button class="go">예약표에 넣기 6건</button></footer>`);
const wg = (b, n) => b === '신관' ? `<br><span class="mut num">윙스 번호 3${n.padStart(4, '0')}</span>` : '';
const row = (x, done) => `<tr class="${done ? 'dn' : ''}"><td class="n"><span class="b">${x[2]}</span><span class="big">${x[8]}</span>${wg(x[2], x[8])}</td><td class="n"><button class="cp">호수 복사</button></td><td>${N[x[0]]}<br><span class="num mut">${x[1]}</span></td><td class="n"><button class="cp">번호 복사</button></td><td class="n">${x[4]}~${x[5]} · ${x[6]}박</td><td class="n">${x[3]}</td><td><label class="ck"><input type="checkbox" ${done ? 'checked' : ''}>윙스에 적음${done ? ' <span class="mut">14:12</span>' : ''}</label></td></tr>`;
const s3 = page(`<main><div class="top"><b>윙스에 적을 호수</b><span class="seg"><button class="on">남은 것 7</button><button>모두 9</button></span><button>되돌리기</button></div>
<div class="say ok"><b>예약표에 6건을 넣었습니다.</b> 이제 윙스에 호수를 적어 주세요.<p class="mut">9개 중 2개 적음 · 창을 닫아도 이 목록은 그대로 남습니다</p><div class="bar"><i style="width:22%"></i></div></div>
<h2>① 먼저 윙스에서 바꿀 방 <small>자리를 비워야 새 예약이 들어갑니다 · 남은 것 3건</small></h2><table><tr><th>바꿀 호수</th><th></th><th>예약</th><th></th><th>날짜</th><th>윙스</th></tr>${MV.map(m => `<tr><td class="n"><span class="b">${m[0]}</span><span class="mut num">${m[4]} →</span> <span class="big mv">${m[5]}</span>${wg(m[0], m[5])}</td><td><button class="cp">호수 복사</button></td><td>${m[1]}<br><span class="num mut">${m[2]}</span></td><td><button class="cp">번호 복사</button></td><td class="n">${m[3]}</td><td><label class="ck"><input type="checkbox">윙스에서 바꿈</label></td></tr>`).join('')}</table>
<h2>② 새로 배정한 호수 <small>남은 것 4건</small></h2><table><tr><th>호수</th><th></th><th>예약</th><th></th><th>날짜</th><th>타입</th><th>윙스</th></tr>${J.slice(2).map(x => row(x, 0)).join('')}</table>
<details open><summary>윙스에 적음 2건</summary><table>${J.slice(0, 2).map(x => row(x, 1)).join('')}</table></details>
<h2>못 넣은 예약 2건 <small>사람이 배정해 주세요</small></h2><table><tr><td>${N[6]}<br><span class="mut num">1800000063</span></td><td class="n">1/9~1/10 · 1박</td><td class="no">1/9 밤에 같은 타입 빈방이 하나도 없음</td></tr><tr><td>${N[7]}<br><span class="mut num">1800000070</span></td><td class="n">1/20~1/22 · 2박</td><td class="no">방이 2개인 예약</td></tr></table></main>
<footer><span class="mut">다음 → ① 윙스에서 방 3건 바꾸기</span><button class="end">닫기</button></footer>`);
(async () => { const B = await chromium.launch(), p = await B.newPage({ viewport: { width: 1040, height: 720 }, deviceScaleFactor: 2 }); for (const [n, h, w] of [['1-메모폼', s1, 1120], ['2-확인표', s2, 1040], ['3-윙스호수', s3, 1040]]) { await p.setViewportSize({ width: w, height: 720 }); await p.setContent(h); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) console.log(n, '넘침', o); await p.screenshot({ path: path.join(D, n + '.png'), fullPage: true }); } await B.close(); })();
