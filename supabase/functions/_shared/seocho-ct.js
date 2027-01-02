/* 서초 예약표·청소표 해석 모듈 (UHC NIGHT AUDIT SEOCHO 관리자용 V0.61의 CT 모듈을 그대로 복사).
   원본: artifact 90f25fc5-966f-44ee-b5a5-9aa04ba54229, 버전 1795402629-1978. 원본은 수정하지 않는다.
   여기서는 객실 기준 정보와 그날의 퇴실·입실·연박·청소 유형만 꺼내 쓴다. 이름·연락처·예약번호는 저장하지 않는다(0028: guestOf로 꺼낸 값은 서버 함수로만 보낸다). */
(function (G) {
const OPS = G.OPS = G.OPS || {};
OPS.SeochoCT = function() {
const EPOCH = Date.UTC(1899, 11, 30);
const isoOfSerial = n => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);
const s = v => (v === null || v === undefined ? "" : String(v)).trim();
const addDays = (iso, n) => {
const d = new Date(iso + "T00:00:00Z");
d.setUTCDate(d.getUTCDate() + n);
return d.toISOString().slice(0, 10);
};
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const CH_RE = /(아고다|고다|트립|씨트립|익스|부킹|야놀자|여기어때|스테이션|디다|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)/;
const chOf = cm => {
const m = s(cm).match(CH_RE);
if (!m) return "";
const k = m[1];
return /고다/.test(k) ? "아고다" : /트립/.test(k) ? "트립" : /다트래블|디다/.test(k) ? "디다" : /비엔비|에어비앤비/.test(k) ? "에어비앤비" : k;
};
const OCC_TXT = /^(VIP|UHC|마케팅|본사|CELL|하자발생|무료숙박권|Miss)(?![A-Za-z0-9가-힣])/i;
const txtKey = t => (String(t || "").match(OCC_TXT) || [ "" ])[0].toUpperCase();
const BLDG = {
main: "본관",
annex: "신관"
};
const fnv = t => {
let h = 2166136261;
for (let i = 0; i < t.length; i++) {
h ^= t.charCodeAt(i);
h = Math.imul(h, 16777619) >>> 0;
}
return h.toString(36);
};
const kdate = t => {
const m = String(t || "").match(/(20\d{2})\s*[년.\/-]\s*(\d{1,2})\s*[월.\/-]\s*(\d{1,2})/);
return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};
const NAME_LB = /^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|투숙자\s*이름|고객\s*명|고객\s*이름|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?|guest\s*names|lead\s*guest|guest)$/i;
const NM_STOP = /^(예약번호|예약자명|예약자|예약정보|예약상태|예약내역|예약일|체크인|체크아웃|투숙객|투숙기간|고객|고객명|이름|성함|국적|요청사항|결제|입금|현장|숙박|예약확정|미확인|인쇄|도보|차량|확정|예약|객실|연박|연장|성인|아동|대한민국|미국|일본|중국|대만|확정된예약|연락처정보|없음|정보|요청|문의|조식|주차|none|na|ok|confirmed|booking|number|status|hotel|name|names|guest|guests|room|adult|adults|children|child|type|date|dates|double|twin|suite|studio|deluxe|standard|family|main|building|new|wings|only|free|wifi|expedia|agoda|trip|collect|bed|city|seoul|korea|address|hotel)$/i;
const MSG_LB = /^(왓츠앱|와츠앱|whats\s*app|카톡|카카오톡|카카오|위챗|wechat|라인|line)\s*[:：]?\s*(\S.{2,40})$/i;
function nameKey(v) {
v = String(v || "").trim();
if (!v || /\*|\d|@/.test(v)) return "";
v = v.split(/[,;]|\s+and\s+|&/i)[0].trim();
if (/[가-힣]/.test(v)) {
const n = v.replace(/[^가-힣]/g, "");
return n.length >= 2 && n.length <= 5 && !NM_STOP.test(n) ? n : "";
}
const t = v.toLowerCase().split(/[^a-z]+/).filter(x => x && !/^(mr|mrs|ms|miss|dr|mstr)$/.test(x));
if (t.length < 2 || t.length > 4 || t.some(x => NM_STOP.test(x)) || t.join("").length < 4) return "";
return t.sort().join(" ");
}
// [web] 2026-12-08 0028: 칸 메모에서 예약자명 · 예약번호 · 휴대폰 번호(원래 값)를 꺼낸다. 프론트 · 관리 · OWNER가 예약표를 올릴 때만 부르고,
//   결과는 서버 함수(guest_put_many)로만 보낸다. 객실 상태 · 기간 · 로그 · 이 기기 저장에는 넣지 않는다(지문 idKeys는 그대로)
// [web] 2026-12-09 카드번호 꼴은 예약번호 · 연락처 후보에서 뺀다(대표 질문 "카드번호 안 가져오지?"): 13~19자리 숫자 묶음(공백 · 하이픈 사이)이
//   Luhn 검사에 맞거나 4자리로 시작해 3묶음 이상이면 지운 뒤 읽는다. 휴대폰(3-4-4, 11자리)은 그대로
const CARD_RUN = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const luhnOk = d => { let t = 0; for (let i = d.length - 1, k = 0; i >= 0; i--, k++) { let n = +d[i]; if (k % 2) { n *= 2; if (n > 9) n -= 9; } t += n; } return t % 10 === 0; };
// 카드로 보는 것(플랫폼 모양에 안 맞을 때): 4자리로 시작한 3묶음 이상(카드 적는 꼴) · 또는 Luhn에 맞고 첫 자리가 카드사 번호대(3 · 4 · 5 · 6 · 9, 2221~2720)
const cardLike = v => { const d = String(v).replace(/\D/g, ""), g = String(v).trim().split(/[ -]+/); return d.length >= 13 && d.length <= 19 && ((g.length >= 3 && g[0].length === 4) || (luhnOk(d) && (/^[34569]/.test(d) || (+d.slice(0, 4) >= 2221 && +d.slice(0, 4) <= 2720)))); };
// [web] 2026-12-09 플랫폼별 예약번호 모양(한 곳 — 대표 지적 "플랫폼별 예약번호 구조가 있어"). 식은 정산 엔진 js/settle/recon.js(resNoOrderKey)와 같은 글자(시험이 대조).
//   날짜로 시작하는 모양(야놀자 · 여기어때 · 트립토파즈)은 그 날짜가 올해 ±(3년 전 ~ 1년 뒤) · 맞는 월일일 때만 — 카드번호(3~6으로 시작 = 30~69년)는 여기에 들 수 없다.
//   맞으면 예약번호로 확정(카드 거르기 예외). 코드에 모양이 없는 플랫폼은 카드 거르기 그대로.
//   (2026-12-09 정산 대조 세션 회신, Ops 전달 — 값 없이 모양만) 네이버 · 트래블로카 · 야놀자 주문번호 = 20YYMMDD로 시작하는 14~16자리, 트립닷컴(추정) · 웹베즈 = "1"로 시작하는 16자리,
//   디다트래블 DEB+15자리 · 에어비앤비 HM+영숫자 8 · 여기어때 영숫자 17 · 웹베즈 영문 6-숫자 9~10 · 아고다 9~10 · 부킹닷컴 · 네이버 10 · 스테이션 4~5(12자리 이하는 원래 카드 꼴이 아님). 익스피디아는 모양을 모름(카드 거르기 그대로)
const RESNO_SHAPES = [ [ "야놀자", /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d{6}$/, 1 ], [ "여기어때", /^(\d\d)(\d\d)(\d\d)(\d\d)\d{2}/, 1 ], [ "트립토파즈", /^\d(\d\d)(\d\d)(\d\d)[A-Z]\d{4,}$/, 1 ], [ "FLAT 자체예약", /^\d{3,6}$/, 0 ],
  [ "네이버 · 트래블로카 · 야놀자(주문번호)", /^20(\d\d)(\d\d)(\d\d)\d{6,8}$/, 1 ], [ "트립닷컴 · 웹베즈", /^1\d{15}$/, 0 ], [ "디다트래블", /^DEB\d{12,}$/, 0 ], [ "에어비앤비", /^HM[0-9A-Z]{8}$/, 0 ],
  [ "아고다 · 부킹닷컴 · 네이버 · 디다트래블", /^\d{8,10}$/, 0 ], [ "여기어때", /^(?=.*[A-Z])[0-9A-Z]{17}$/, 0 ], [ "웹베즈", /^[A-Z]{6}\d{9,10}$/, 0 ] ];
// 2026-12-22 대표 결정 432 = 가: 익스피디아 · 부킹닷컴 · 트립닷컴 예약번호 꼴 — 「플랫폼 - 직원」 줄에 그 플랫폼이 적힌 메모에서만 쓴다(플랫폼을 모르면 카드 거르기 그대로).
//   운영 OPS 손님 목록에 이미 잡힌 번호 모양(값 없이 길이만, 12/22): 익스 10자리 66 · 5자리 3 · 영숫자 17자리 1, 부킹 10 · 9 · 5자리, 트립 10 · 16자리.
//   익스피디아 일정 번호(Itinerary)는 13자리까지 쓰여 8~14자리로 넓힌다. 트립닷컴 주문번호는 10~19자리. 카드 거르기(noCard)가 먼저 돈 뒤라 카드번호는 여기까지 오지 않고, 그래도 카드 꼴이면 받지 않는다.
const OTA_RESNO = [ [ /익스|expedia/i, /^\d{8,14}$/ ], [ /부킹|booking/i, /^\d{8,11}$/ ], [ /트립|씨트립|trip\.?com|ctrip/i, /^\d{10,19}$/ ],
  // (2026-12-22 대표 "전부 읽게 해줘", Ops 11기 전달 — 432 범위 넓힘) 야놀자 · 에어비앤비 · 스테이션 등 모든 플랫폼. 길이는 진단(diagResNo) 못 찾은 칸 숫자 길이 기준
  [ /야놀자|yanolja/i, /^\d{10,16}$/ ], [ /에어비앤비|비엔비|airbnb/i, /^HM[0-9A-Z]{8,10}$/ ], [ /스테이션/, /^\d{5,10}$/ ], [ /아고다|고다|agoda/i, /^\d{8,11}$/ ],
  [ /여기어때/, /^[0-9A-Z]{10,20}$/ ], [ /디다|다트래블/, /^(DEB)?\d{10,20}$/ ], [ /웹베즈/, /^[0-9A-Z]{8,20}$/ ], [ /트래블로카/, /^\d{8,16}$/ ], [ /네이버/, /^\d{8,16}$/ ] ];
let OTA_ON = 1;
const otaOn = v => { OTA_ON = v ? 1 : 0; };   // 진단(diagResNo)이 고치기 전 · 뒤를 세려고만 끈다
// 그 플랫폼 꼴인가(head = 플랫폼 낱말이 든 글). 전화(0 · 82 시작) · 날짜(20YYMMDD · 19YYMMDD) · 카드 꼴은 아님
const otaResNo = (head, v) => { if (!OTA_ON || !head) return ""; const d = String(v || "").replace(/[\s-]/g, "").toUpperCase(); if (!d || /^0|^82\d{8,}$/.test(d) || /^(19|20)\d\d[01]\d[0-3]\d/.test(d)) return "";
  for (const [ch, re] of OTA_RESNO) if (ch.test(head) && re.test(d) && !cardLike(d)) return d; return ""; };
// 432 넓힘: 이름표 줄 — "Booking number: …" · "Order ID …" · "주문번호 …" · "예약 번호 #…" 등(어느 플랫폼이든). 값 = 숫자가 든 5~30자
const RES_LBL = /^(?:[^\d]{0,20}?)(예약\s*번호|예약\s*no\.?|주문\s*번호|확인\s*번호|booking\s*(?:number|no\.?|id|code|reference|ref\.?)|reservation\s*(?:number|no\.?|id|code)|confirmation\s*(?:number|no\.?|code|#)|order\s*(?:number|no\.?|id|#)|itinerary\s*(?:number|no\.?|#)?|res\.?\s*(?:no\.?|#))\s*[:：#.]?\s*#?\s*([A-Za-z0-9][A-Za-z0-9-]{4,29})\s*$/i;
const lblResNo = l => { if (!OTA_ON) return ""; const m = RES_LBL.exec(String(l || "")); if (!m) return ""; const v = m[2].replace(/-+$/, ""), d = v.replace(/-/g, "");
  if (!/\d/.test(v) || /^0\d{8,}$/.test(d) || (/^\d+$/.test(d) && /^(19|20)\d\d[01]\d[0-3]\d$/.test(d)) || cardLike(d)) return ""; return v; };
// (독립 검수 12/22, Ops 11기 전달) 해외 전화가 예약번호(1년 보관)로 저장되면 연락처 3개월 규칙을 벗어남 → 예약번호 판정보다 먼저 거른다
//   PH_CC = 국가번호 + 휴대폰 꼴(1 북미 · 86 중국 · 81 일본 · 66 태국 · 84 베트남 · 82 한국 · 852/853 · 886 · 65 · 60 · 62 · 63 · 61 · 44 · 7). 이름표 없는 숫자에만 쓴다
const PH_CC = /^(?:1[2-9]\d{9}|861[3-9]\d{9}|81[789]0\d{8}|66[689]\d{8}|84[35789]\d{8}|821\d{8,9}|85[23][5-9]\d{7}|8869\d{8}|65[89]\d{7}|601\d{8,9}|628\d{8,11}|639\d{9}|614\d{8}|447\d{9}|79\d{9})$/;
const RES_W = /(예약|주문|확인\s*번호|booking|reservation|confirmation|order|itinerary)/i, AMT_W = /(금액|요금|결제|객실료|숙박비|판매가|입금|total|amount|price|rate|krw|usd|원\b|₩|\$)/i;
// 메모 안에서 연락처로 읽히는 숫자(+ · 00 시작, 전화 낱말 줄, 전화 낱말 바로 다음 줄) — 예약번호 후보가 이것과 같으면(끝 9자리) 받지 않는다
const memoPhones = L => { const out = [], put = d => { if (d.length >= 8 && out.indexOf(d) < 0) out.push(d); };
  L.forEach((l, i) => { if (!l) return; let m; const re = /(\+|(?<!\d)00(?=[1-9]))?[\s(]*\d[\d\s().-]{6,22}\d/g;
    let pj = i - 1; while (pj >= 0 && !L[pj]) pj--; const prevLb = pj >= 0 && PH_LB.test(L[pj]) && !RES_W.test(L[pj]) && !/\d/.test(L[pj]);   // 이전 줄 = 번호 없는 전화 이름표만
    const lb = (PH_LB.test(l.replace(/\d[\d\s().-]+/g, " ")) && !RES_W.test(l)) || (prevLb && /^[+\d\s().-]+$/.test(l));
    while ((m = re.exec(l))) { let d = m[0].replace(/\D/g, ""); if (m[1] === "00") d = d.slice(2); if (m[1] || lb) put(d); } });
  return out; };
const samePh = (d, ph) => !!d && ph.some(p => p === d || (d.length >= 9 && p.length >= 9 && p.slice(-9) === d.slice(-9)));
function resNoKnown(v, nowMs) {
const s = String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
if (!s || s.length > 30) return "";
const yNow = new Date(nowMs || Date.now()).getUTCFullYear() % 100;
for (const [ch, re, dated] of RESNO_SHAPES) {
const m = re.exec(s);
if (!m) continue;
if (!dated) return ch;
const yy = +m[1], mm = +m[2], dd = +m[3];
if (yy >= yNow - 3 && yy <= yNow + 1 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) return ch;
}
return "";
}
// 2026-12-16(diagMemos: 메모에 "#4 #4 #4 #4" 꼴 줄): 4자리씩 띄어 쓴 13~19자리는 예약번호 모양과 겹쳐도 카드로 본다(플랫폼 예약번호는 이렇게 쓰지 않음 —
//   여기어때 모양은 끝 고정이 없어 23~27로 시작하는 카드번호를 예약번호로 볼 수 있었음)
const cardGrouped = v => { const g = String(v).trim().split(/[ -]+/), d = String(v).replace(/\D/g, ""); return g.length >= 3 && g[0].length === 4 && d.length >= 13 && d.length <= 19; };
const noCard = t => String(t).replace(CARD_RUN, m => cardLike(m) && (cardGrouped(m) || !resNoKnown(m)) ? " " : m);
// 2026-12-29 대표 결정 591 = 가: 이름을 못 읽던 메모 모양을 넓힌다. 틀린 이름이 빈칸보다 나쁘므로 애매하면 잡지 않는다. 예전에 찾던 이름은 그대로(끝의 「님」만 뗌)
//   NB_* = 이름이 아닌 말. 성씨 표는 띄어 쓴 이름("홍 길동") · 번호와 붙은 이름에만 쓴다
const NB_KO = /(추가|요청|포함|결제|입실|퇴실|체크|조식|수건|침대|객실|고층|저층|금연|흡연|환불|취소|레이트|얼리|여권|보증금|요금|할인|발송|완료|필요|가능|불가)|^(확인|예정|문자|안내|대표|직원|담당|매니저|부장|과장|팀장|사장|실장|주임|대리|프론트|본인|남편|아내|배우자|일행|동행|지인|가족|친구|손님|고객|투숙객|게스트|외국인|내국인|남자|여자|남성|여성|아기|유아|단체|한국|한국인|중국인|일본인|홍콩|마카오|태국|베트남|싱가포르|싱가폴|말레이시아|필리핀|인도|몽골|호주|캐나다|영국|독일|프랑스|러시아|스페인|이탈리아|본관|신관|전화|연락|연락처|휴대폰|핸드폰|카톡|라인|위챗|왓츠앱|이메일|메일|도착|늦은|당일|오전|오후|야간|새벽|내일|오늘|어제|청소|비번|비고|메모|특이사항|참고|주의|수기|구두|현금|카드|방문|번호|선불|후불|미정|공실|스위트|디럭스|스탠다드|트윈|더블|퀸|킹|싱글|온돌|패밀리)$/;
const NB_EN = /^(check|checkin|checkout|floor|please|request|requests|smoking|nonsmoking|arrival|arrive|departure|airport|pickup|baby|crib|cot|extra|towel|towels|pillow|pillows|breakfast|included|include|excluded|paid|payment|prepaid|credit|refund|refundable|view|quiet|near|connecting|adjoining|adjacent|together|honeymoon|birthday|anniversary|thank|thanks|night|nights|people|person|persons|pax|states|kingdom|zealand|taiwan|japan|thailand|vietnam|singapore|malaysia|indonesia|philippines|australia|canada|france|germany|russia|usa|customer|booker|confirmation|reservation|genius|parking|luggage|storage|upgrade|information|details|detail|total|contact|property|country|region|superior|premier|executive|residence|apartment|penthouse|loft|terrace|com|airbnb|bnb|kakaotalk|kakao|whatsapp|wechat|instagram|email|phone|mobile|language|chinese|japanese|korean|preferred|special|with|without|the|and|for|not|provided|cancelled|canceled|cancellation|policy|free|female|same|today|tomorrow|pending|virtual|card|visa|mastercard|amex|manager|staff|front|desk|hotel|flat|station|superhost|manual|walkin|hello|dear|sorry|review|message|instant)$/i;
const NB_PH = /hong\s*kong|south\s*africa|saudi\s*arabia|sri\s*lanka|^the\s/i;
const KO_SUR = /^(김|이|박|최|정|강|조|윤|장|임|한|오|서|신|권|황|안|송|류|유|전|홍|고|문|양|손|배|백|허|남|심|노|하|곽|성|차|주|우|구|민|진|나|지|엄|채|원|천|방|공|현|함|변|염|여|추|도|소|석|선|설|마|길|연|위|표|명|기|반|왕|금|옥|육|인|맹|제|모|탁|국|어|은|편|용|남궁|황보|제갈|사공|선우|서문|독고)$/;
const KO_SUR_W = /^(한|이|전|안|방|고|주|현|명|인|원|성|금|기|위|모|반|선|도|소|공|제|국|용|차|우|나|지|구|오|하)$/;   // 성씨이면서 흔한 낱말("이 고객" · "한 달간") — 머리줄 · 번호 바로 다음 줄일 때만
const KO_G2 = /^(고객|객실|손님|예약|번호|사람|정도|이상|이하|달간|주간|박만|박은|방은|방에|방만|분만|분이|분은|명만|침구|식사|기간|상태|사용|이용|대기|배정|이동|부탁|전달|드림|나옴|나감|있음|없음|안됨|안함|됩니|합니)$/;
const CJ_NO = /[房楼层層樓床餐巾早晚需请請要不有无無入退住店费費元已未加换換送接停车車客人名国國籍号號码碼电電话話日台港急层]/;   // 「早餐」 · 「高楼层」 · 「中国」 같은 요청 · 나라 말
const CJ_SUR = /^[王李张張刘劉陈陳杨楊黄黃赵趙吴吳周徐孙孫马馬朱胡郭何林罗羅郑鄭梁谢謝宋唐许許韩韓冯馮邓鄧曹彭曾肖田董袁潘蔡蒋蔣余于杜叶葉程苏蘇魏吕呂丁任沈姚卢盧姜崔钟鐘谭譚陆陸汪范石廖贾賈夏韦韋方邹鄒孟熊秦邱江尹薛段雷侯龙龍史陶黎贺賀顾顧毛郝龚龔邵万萬钱錢严嚴戴莫孔汤湯]/;
const NAME_LB2 = /^(성명|영문\s*(?:이름|성함|성명|명)|한글\s*(?:이름|성함|성명)|예약자\s*성[함명]|고객\s*성[함명]|투숙[객자]\s*성[함명]|투숙객\s*명|투숙객|투숙자|대표\s*투숙객(?:\s*이름)?|게스트(?:\s*이름|\s*명)?|방문자(?:\s*이름|\s*명)?|여행자(?:\s*이름|\s*명)?|투숙자\s*이름|고객\s*이름|name|full\s*name|booked\s*by|booker(?:'s)?(?:\s*name)?|customer(?:'s)?\s*name|main\s*guest|primary\s*guest|lead\s*guest|guest(?:'s)?|guest'?s?\s*names?|travell?er(?:'s)?(?:\s*name)?|姓名|客人姓名|入住人(?:姓名)?|氏名|お名前|宿泊者名)$/i;
const PLAT_W = "아고다|agoda|부킹닷컴|부킹|booking\\.?com|booking|익스피디아|익스|expedia|트립닷컴|씨트립|트립|trip\\.?com|ctrip|야놀자|yanolja|에어비앤비|에어비엔비|비엔비|airbnb|스테이션|여기어때|디다트래블|다트래블|디다|웹베즈|트래블로카|traveloka|네이버|올마이투어";
const HD_STAFF = new RegExp("^(?:" + PLAT_W + ")(?:닷컴|\\.com)?\\s*[-–—]\\s*[가-힣A-Za-z]{1,12}(?:\\s*(?:님|매니저))?$", "i"), HD_ONLY = new RegExp("^(?:" + PLAT_W + ")(?:닷컴|\\.com)?(?:\\s*[\\/·:]?\\s*[가-힣]{2,4})?$", "i"), HD_ANY = new RegExp("(?:" + PLAT_W + ")", "i");
const latKey = v => nameKey(String(v).replace(/[^\x00-\x7f]/g, ch => { const x = ch.normalize("NFD")[0]; return /[a-z]/i.test(x) ? x : /\p{L}/u.test(ch) ? "x" : ""; }));   // 악센트 · đ · ø 글자도 한 글자로 셈
const enBad = v => NB_PH.test(v) || v.split(/[^\p{L}]+/u).some(x => NB_EN.test(x));
// 2026-12-29 대표 지적("성함 오류"): 메모에 적힌 우리 호텔 이름은 손님 이름이 아니다(앞 글자 빠짐 · 띄어쓰기 · 대소문자 · 한글 표기 포함). 한글 「서초」만으로는 막지 않음(서초○ = 사람 이름일 수 있음)
const houseName = v => { v = String(v || ""); return /seocho|플랫|플렛|더\s*서초/i.test(v) || /^[\s"'(\[]*(?:u\W{0,2})?h\W{0,2}flat(?![a-z])/i.test(v); };
// 2026-12-29(diagNames): 부킹 회원 등급 「Genius」(Genius Level 1~3)가 이름 줄 끝이나 앞에 붙은 꼴 → 등급만 떼고 이름을 읽는다. 등급뿐이거나 할인 · 요금 글이면 이름 아님
const GEN_W = "genius(?:\\s*(?:level|lvl?\\.?)?\\s*[1-3])?", GEN_END = new RegExp("[\\s,·|/(\\[–—-]+" + GEN_W + "\\s*[)\\]]?$", "i"), GEN_TOP = new RegExp("^[(\\[]?" + GEN_W + "\\s*[)\\]]?[\\s,·|/–—-]+(?=\\p{L})", "iu"), GEN_ONLY = new RegExp("^[(\\[]?" + GEN_W + "[)\\]]?$", "i");
const genOff = v => { v = String(v || "").trim(); if (GEN_ONLY.test(v)) return ""; const n = v.replace(GEN_END, "").replace(GEN_TOP, "").trim(); return n !== v && /(?<![a-z])(discounts?|rates?|members?|membership|programs?|programme|benefits?|deals?|offers?|rewards?|level|loyalty|price|travell?ers?|booking)(?![a-z])/i.test(n) ? "" : n; };
// 이름표 First/Last name(앞에 Customer · Guest · Traveler 등이 붙은 것 포함). 붙은 것은 한 줄에 둘이 있어도 나눠 읽는다
const FL_PRE = "(?:(?:lead|main|primary)\\s+)?(?:customer|guest|travell?er|passenger)(?:['’]?s)?\\s*", FL_CUT = new RegExp("(?=(?<![a-z])(?<!(?:lead|main|primary)\\s+)" + FL_PRE + "(?:first|given|last|family|sur)\\s*name)", "i");
const FL_LB = new RegExp("^[\\s\\-•·*▶]*(" + FL_PRE + ")?(?:(first|given)|last|family|sur)\\s*name(?![a-z])\\s*(?:\\([^)]{0,30}\\))?[\\s:：=|–—-]*(.*)$", "i");
const flVal = v => { v = genOff(String(v || "").replace(/\s+/g, " ")); return v && v.length <= 40 && /^[\p{L}\p{M}'’ .-]+$/u.test(v) && !/(?<![a-z])name(?![a-z])/i.test(v) && !houseName(v) && !HD_ANY.test(v) && !NM_STOP.test(v.replace(/\s/g, "")) && !v.split(/[^\p{L}]+/u).some(x => NM_STOP.test(x) || NB_EN.test(x)) ? v : ""; };
// First/Last 이름표가 짝으로 있으면 다른 후보보다 먼저. 꼴: 두 줄 · 콜론 · 빈칸 · 탭 · 이름표 두 개 뒤에 값 두 개
function nameFL(L) {
let f = "", l = "", sf = 0, sl = 0, pre = 0, q = [];
const put = (first, v) => { v = flVal(v); if (first) f = f || v; else l = l || v; };
for (const t of L.flatMap(x => x.split(FL_CUT)).flatMap(x => x.split("\t")).map(x => x.trim()).filter(Boolean)) {
const m = FL_LB.exec(t);
if (!m) { if (q.length) put(q.shift(), t); continue; }
if (m[1]) pre = 1; if (m[2]) sf = 1; else sl = 1;
if (m[3]) { q = []; put(!!m[2], m[3]); } else q.push(!!m[2]);
}
return (f && l) || ((f || l) && pre && sf && sl) ? (f + " " + l).trim() : "";
}
// 한 줄이 사람 이름인가 → 이름 또는 "". o.lb = 이름표가 붙은 값, o.first = 머리줄 · 번호 바로 다음 줄, o.strict = 담당 없는 머리줄(더 좁게), o.air = 에어비앤비(이름 한 낱말만 보여 주는 곳)
function personOf(v, o) {
v = String(v || "").trim();
if (houseName(v)) return "";
const g0 = genOff(v), gen = g0 !== v;
v = g0.replace(/\s*[(（[]?\s*(?:외\s*)?\d{1,2}\s*(?:인|명|pax|people|persons?|guests?|adults?)\s*[)）\]]?$/i, "").trim();   // "… 2명" · "… 외 1명" · "… (2 guests)"
let tel = 0;
const t = v.replace(/[\s\/,|]*(?:\(?\+?\d[\d\s().-]{7,}\d)$/, ""); if (t !== v) { if (PH_LB.test(t)) return ""; v = t.trim(); tel = 1; }   // "이름 010-0000-0000"
if (!v || v.length > 60 || /[\d@#:：*?!~=<>\[\]{}₩$%]/.test(v)) return "";
const ho = /[가-힣]\s*님$/.test(v); if (ho) v = v.replace(/\s*님$/, "");
if (/[가-힣]/.test(v)) {
const n = v.replace(/\s+/g, ""), p = v.split(/\s+/);
if (!/^[가-힣]{2,5}$/.test(n) || NM_STOP.test(n) || NB_KO.test(n) || p.some(x => NB_KO.test(x) || (x.length > 1 && NM_STOP.test(x)))) return "";
if (p.length === 1) return o.lb || ho ? n.length <= 5 ? v : "" : o.strict || n.length > 4 || (tel && !KO_SUR.test(n[0])) ? "" : v;
if (gen && p.length === 2 && p[0].length === 2 && p[1].length === 1 && KO_SUR.test(p[1]) && !KO_G2.test(p[0])) return v;   // 「이름 성」 순서는 등급이 붙은 줄(= 부킹이 적은 손님 이름)일 때만
if (p.length !== 2 || !KO_SUR.test(p[0]) || p[1].length < 1 || p[1].length > 2 || KO_G2.test(p[1])) return "";
if (o.lb || ho || gen) return v;
return o.strict || p[1].length !== 2 || (KO_SUR_W.test(p[0]) && !o.first) ? "" : v;
}
if (/^[\p{Script=Latin}][\p{Script=Latin}\p{M}'’ .,\/-]*$/u.test(v)) {
v = v.replace(/[\s,.\/-]+$/, "");
if (enBad(v)) return "";
const c = v.split(",").map(x => x.trim());
if (c.length === 2) return /^\p{Lu}[\p{Lu}'’-]+$/u.test(c[0]) && /^\p{Lu}[\p{Lu}'’ -]+$/u.test(c[1]) && latKey(c.join(" ")) ? c.join(", ") : "";   // "SMITH, JOHN"(모두 큰 글자일 때만)
if (c.length > 2) return "";
const w = v.split(/[^\p{L}'’.-]+/u).filter(Boolean);
if (latKey(v)) return o.strict && !w.every(x => /^\p{Lu}/u.test(x)) ? "" : v;
const one = /^(?:(?:mr|mrs|ms|miss|dr)\.?\s+)?\p{L}[\p{L}'’-]{1,24}$/iu.test(v) && w.length <= 2 && /^\p{Lu}/u.test(w[w.length - 1]) && !w.some(x => NM_STOP.test(x));
return one && (o.lb || (w.length === 2 && !o.strict) || (o.air && o.first && w[0].length >= 3)) ? v : "";
}
if (/^\p{Lu}\p{L}+(?:[ -]\p{Lu}\p{L}+){1,3}$/u.test(v) && !/\p{Script=Latin}/u.test(v)) return v;   // 키릴 · 그리스 글자 두 낱말부터
const jh = /(?:さん|様|さま|先生|女士|小姐)$/.test(v), j = v.replace(/\s*(?:さん|様|さま|先生|女士|小姐)$/, "");
if (CJ_NO.test(j)) return "";
if (/^\p{Script=Han}{2,4}$/u.test(j) || /^\p{Script=Han}{1,3}[ 　]\p{Script=Han}{1,3}$/u.test(j)) return o.lb || jh || (o.first && !o.strict && CJ_SUR.test(j) && j.replace(/\s/g, "").length <= 3) ? j : "";
if (/^[\u30a0-\u30ff]{2,10}[ 　・·][\u30a0-\u30ff]{2,10}$/.test(j)) return j;   // 가타카나는 두 낱말일 때만("タオル" = 수건)
if (/^[\p{Script=Han}\u3040-\u30ff][\p{Script=Han}\u3040-\u30ff ・　]{1,14}$/u.test(j)) return o.lb || jh ? j : "";
return "";
}
// 예전 규칙이 이름을 못 찾았을 때만: ① 다른 이름표(성명 · Booked by · 姓名 …) · 이름표와 값 사이가 빈칸뿐인 줄 · First/Last name 두 줄 ② 머리줄 아래 이름 줄
function nameMore(L) {
const next = i => { let j = i + 1; while (j < L.length && !L[j]) j++; return L[j] || ""; };
let fn = "", ln = "";
for (let i = 0; i < L.length; i++) {
const l = L[i]; if (!l) continue;
const m = l.match(/^([^:：\t]{1,16}?)\s*(?:[:：]|\t|\s[-–—=]\s)\s*(.*)$/), k = (m ? m[1] : l).replace(/^[\s\-•·*▶]+/, "").trim(), val = m && m[2] ? m[2].split("\t")[0] : m || NAME_LB2.test(k) || NAME_LB.test(k) ? next(i) : "";
if (/^(first|given)\s*name$/i.test(k)) fn = personOf(val, { lb: 1 }); else if (/^(last|family|sur)\s*name$|^surname$/i.test(k)) ln = personOf(val, { lb: 1 });
else if (NAME_LB2.test(k) || NAME_LB.test(k)) { const p = personOf(val.split(/[;]/)[0], { lb: 1 }); if (p) return p; }
const sp = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자\s*성함|고객\s*명|고객\s*이름|성함|성명|guest\s*names?)\s+(.+)$/i); if (sp) { const p = personOf(sp[2], { lb: 1 }); if (p) return p; }
}
if (fn && ln) return fn + " " + ln;
let ci = L.findIndex(l => l.length <= 30 && (HD_STAFF.test(l) || (/ - /.test(l) && CH_RE.test(l)))), strict = 0;
if (ci < 0) { ci = L.findIndex(l => l.length <= 30 && HD_ONLY.test(l)); strict = 1; }
if (ci < 0) return "";
const staff = ((L[ci].match(/[-–—\/·:]\s*([^-–—\/·:]+)$/) || [])[1] || (strict ? L[ci].split(/\s+/)[1] : "") || "").replace(/\s*(님|매니저)$/, "").trim(), air = /에어비[앤엔]비|비엔비|airbnb/i.test(L[ci]);
let first = 1;
for (const v of L.slice(ci + 1).filter(Boolean).slice(0, strict ? 4 : 6)) {
if (HD_ANY.test(v)) break;   // 다른 머리줄이 나오면 그 아래는 다른 예약일 수 있음
if (staff && v.replace(/\s*(님|매니저)$/, "") === staff) { first = 0; continue; }
const p = personOf(v, { first, strict, air }); if (p) return p;
if (!/^[\d\s().+\-\/#~]+$/.test(v) && !/^[A-Z]{2,4}[0-9A-Z]{6,}$/.test(v)) first = 0;   // 번호 · 날짜만인 줄은 건너뛰어도 "바로 다음"으로 봄
}
return "";
}
function guestOf(cm) {
const out = { name: "", resNo: "", phones: [] };
if (!cm) return out;
const L = noCard(String(cm).normalize("NFC").replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, "")).split(/\r?\n/).map(x => x.trim());   // 591: 풀어 쓴 한글(맥) · 보이지 않는 글자
const PH = memoPhones(L), dg = v => String(v || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
const keep = (v, bare) => { const d = dg(v); if (!d || (/^\d+$/.test(d) && samePh(d, PH)) || (bare && PH_CC.test(d))) return ""; return v; };   // bare = 이름표 없는 숫자
const next = i => { let j = i + 1; while (j < L.length && !L[j]) j++; return L[j] || ""; };
const nm = v => { v = genOff(String(v || "").split(/[,;]/)[0].replace(/\s+/g, " ")); return v && v.length <= 60 && !/\d{4}/.test(v) && !houseName(v) ? v : ""; };
let first = "", last = "";
out.name = nm(nameFL(L));
L.forEach((l, i) => {
if (!l) return;
if (!out.name && NAME_LB.test(l.replace(/\s*[:：]$/, ""))) out.name = nm(next(i));
const il = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|고객\s*명|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?)\s*[:：]\s*(.+)$/i);
if (il && !out.name) out.name = nm(il[2]);
const tb = l.split("\t").map(x => x.trim()).filter(Boolean);
if (tb.length > 1) tb.forEach((t, j) => {
if (j + 1 >= tb.length) return;
if (!out.name && /^(guest\s*name\(?s?\)?|lead\s*guest|투숙객\s*이름|예약자\s*명)$/i.test(t)) out.name = nm(tb[j + 1]);
if (FL_LB.test(tb[j + 1])) return;   // 값 자리에 다른 이름표
if (/^customer\s*first\s*name$/i.test(t)) first = tb[j + 1];
if (/^customer\s*last\s*name$/i.test(t)) last = tb[j + 1];
if (!out.resNo && /^(예약\s*번호|booking\s*(number|no\.?|id)|reservation\s*(number|no\.?|id)|confirmation\s*(number|no\.?))$/i.test(t)) out.resNo = tb[j + 1].replace(/\s+/g, "").slice(0, 40);
});
if (!out.resNo && /^예약\s*번호\s*:?$/.test(l)) { const v = next(i).replace(/\s+/g, ""); if (/^[A-Za-z0-9-]{5,40}$/.test(v)) out.resNo = v; }
const rn = l.match(/^(예약\s*번호|booking\s*(?:number|no\.?|id)|reservation\s*(?:number|no\.?|id)|itinerary\s*(?:number|no\.?|#)?|confirmation\s*(?:number|no\.?|#))\s*[:：]\s*([A-Za-z0-9-]{5,40})$/i);   // 432: 익스피디아 Itinerary · Confirmation 이름표도
if (rn && !out.resNo) out.resNo = rn[2];
const p = l.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/);
if (p && out.phones.length < 2) { const n = p[1] + p[2] + p[3]; if (out.phones.indexOf(n) < 0) out.phones.push(n); }
});
if (!out.name && (first || last)) out.name = nm((first + " " + last).trim());
if (out.resNo && !keep(out.resNo, 0)) out.resNo = "";   // 이름표로 읽은 번호도 같은 메모의 연락처와 같으면 버림
// 2026-12-16(diagMemos 못 찾음 81건 — 직원이 손으로 적은 메모): 「플랫폼 - 직원」 줄(idKeys와 같은 판단) 뒤 6줄 안에서
//   이름 = 숫자 · 쌍점 · @ 없는 줄 중 영문 2~4낱말(트립 "성/이름" 포함) 또는 띄어쓰기 없는 한글 2~4자. 예약번호 = 플랫폼 모양에 맞는 줄만(resNoKnown)
if (!out.name || !out.resNo) {
const ci = L.findIndex(l => / - /.test(l) && CH_RE.test(l) && l.length <= 30);
if (ci >= 0) L.slice(ci + 1).filter(Boolean).slice(0, 6).forEach(v0 => {
const v = genOff(v0.replace(/\s*\(\d{4,12}\)\s*$/, ""));   // 이름 뒤 "(숫자)" 꼬리는 떼고 본다(트래블로카)
if (!out.resNo && /^[A-Za-z0-9-]{6,30}$/.test(v0) && /\d/.test(v0) && !/^\d{2,6}000$/.test(v0) && resNoKnown(v0)) out.resNo = keep(v0, 1);
if (!out.resNo && !AMT_W.test(v0) && !/\d,\d{3}/.test(v0) && !/^\d{2,6}000$/.test(v0)) { const lab = /^(?:#|no\.?|itinerary\s*#?|확인\s*번호|예약\s*번호)\s*[:：]?\s*/i.test(v0), o = otaResNo(L[ci], v0.replace(/^(?:#|no\.?|itinerary\s*#?|확인\s*번호|예약\s*번호)\s*[:：]?\s*/i, "")); if (o) out.resNo = keep(o, !lab); }   // 432: 그 플랫폼 꼴(위). 금액 꼴(5~9자리 숫자만 · 끝 000)은 받지 않음
if (out.name || /\d|[:：@]/.test(v) || v === (L[ci].split(" - ").pop() || "").trim()) return;   // 591: 머리줄의 담당 직원 이름이 다시 적힌 줄은 손님이 아님
const w = nm(v.replace(/\t.*/, ""));
if (!w || !nameKey(w) || NB_KO.test(w.replace(/\s*님$/, "")) || enBad(w)) return;   // 591: 「수건추가」 · "High floor" 같은 요청 글 · 나라 · 방 타입은 이름이 아님
if (/[가-힣]/.test(w) ? /^[가-힣]{2,4}$/.test(w) : /^[A-Za-z][A-Za-z' .\/-]{2,58}$/.test(w)) out.name = w;
});
}
if (!out.name) out.name = nameMore(L); else if (/^[가-힣][가-힣 ]{1,5}님$/.test(out.name) && !NM_STOP.test(out.name.replace(/\s*님$/, ""))) out.name = out.name.replace(/\s*님$/, "");   // 591
// 432 넓힘(2026-12-22 대표 "전부 읽게 해줘"): 「플랫폼 - 직원」 머리줄이 없거나 꼴이 달라도 — 진단에서 부킹 10자리 31 · 트립 16자리 22가 못 잡힘
//   ① 이름표 줄(어느 플랫폼이든) ② 플랫폼 낱말과 같은 줄의 번호("부킹 1234567890") ③ 메모의 플랫폼 낱말이 한 종류면 그 꼴에 맞는 숫자만인 줄
//   카드 거르기(noCard)가 먼저 돌았고, 전화 · 날짜 · 카드 꼴은 받지 않는다
if (!out.resNo && OTA_ON) {
for (const l of L) { const v = keep(lblResNo(l), 0); if (v) { out.resNo = v; break; } }
if (!out.resNo) for (const l of L) { const m = /(아고다|고다|agoda|부킹|booking(?:\.com)?|익스피디아|익스|expedia|트립닷컴|씨트립|트립|trip\.?com|ctrip|야놀자|yanolja|에어비앤비|airbnb|스테이션|여기어때|디다|웹베즈|트래블로카|네이버)\S*[\s:：#\-/]+#?\s*([A-Za-z]{0,3}\d[\d-]{3,22})\s*$/i.exec(l); if (m && !AMT_W.test(l) && !PH_LB.test(l.replace(m[1], " ")) && !/\d,\d{3}/.test(l)) { const o = keep(otaResNo(m[1], m[2]), 1); if (o) { out.resNo = o; break; } } }
if (!out.resNo) { const ws = OTA_RESNO.filter(([ch]) => ch.test(L.join(" "))); if (ws.length === 1) for (const l of L) { if (!/^#?\s*[A-Za-z0-9][A-Za-z0-9]{3,23}$/.test(l) || !/\d/.test(l) || (/^\d{5,9}$/.test(l) && /000$/.test(l))) continue; const o = keep(otaResNo(L.join(" "), l.replace(/^#\s*/, "")), 1); if (o) { out.resNo = o; break; } } }   // 하이픈 든 숫자만 줄 · 금액 꼴(끝 000) 줄은 이름표가 있을 때만
}
return out;
}
// [web] 2026-12-11 결정 189 = 가 · Ops 지시(손님 대부분 해외): 청소표 연락처 칸용 — 구글 안(testContacts)에서만 쓴다.
// [web]   서버로 보내는 guestOf.phones는 그대로 국내 휴대폰만(서버 검사 ^01…와 맞춤). 이 함수 결과는 OPS 서버로 보내지 않는다.
// [web]   번호: 국내 휴대폰 · "+" 또는 "00"으로 시작하는 해외 번호(10~15자리, +82 10…은 010…으로) · 연락처 이름표가 붙은 줄의 10~15자리.
// [web]   카드 꼴(0 · + 로 시작하는 국제 번호는 예외) · 예약번호(guestOf.resNo · 예약 · 주문 이름표 줄) · 20YYMMDD 날짜 꼴은 뺀다. 아이디(메신저 이름표 뒤 영문)와 이메일은 세기만 한다(칸에 쓸지는 대표 확인 전).
// [web]   수단: 메모에 먼저 나온 메신저 낱말(왓츠앱 · 라인 · 위챗 · 카톡 · 문자). 이메일은 플랫폼 양식에 늘 있어 다른 낱말이 없을 때만.
const VIA_WORDS = [ [ "왓츠앱", /왓츠앱|whats\s*app/i ], [ "라인", /(?<![가-힣])라인(?!업)|(?<![A-Za-z])(?:LINE|Line)(?![A-Za-z])/ ], [ "위챗", /위챗|we\s*chat|微信/i ], [ "카톡", /카톡|카카오\s*톡|kakao\s*talk/i ], [ "문자", /문자|(?<![A-Za-z])SMS(?![A-Za-z])/ ] ];
const PH_LB = /(연락처|연락|전화|휴대폰|핸드폰|phone|(?<![a-z])tel(?![a-z])|mobile|(?<![a-z])cell(?![a-z])|contact|whats\s*app|왓츠앱|we\s*chat|위챗|카톡|kakao|(?<![A-Za-z])line(?![a-z]))/i;
function contactOf(cm) {
const out = { phones: [], via: "", dom: 0, intl: 0, ids: 0, emails: 0, idList: [], emailList: [], cell: "", cellVia: "", kind: "none" };
if (!cm) return out;
const t = String(cm).replace(CARD_RUN, (x, at, all) => cardLike(x) && (cardGrouped(x) || !resNoKnown(x)) && !/^0/.test(x) && all[at - 1] !== "+" ? " " : x), rn = guestOf(cm).resNo.replace(/\D/g, ""), seen = [];   // 카드 거르기 + 예외: 0 · "+"로 시작하는 국제 번호(카드번호는 0으로 시작하지 않음)
const add = (d, show, k) => { if (seen.indexOf(d) >= 0 || out.phones.length >= 2) return; seen.push(d); out.phones.push(show); out[k]++; };
t.split(/\r?\n/).forEach(l => {
l = l.trim(); if (!l) return;
const lb = PH_LB.test(l), re = /(?:(\+|(?<!\d)00(?=[1-9]))[\s(]*|(?<![\d+]))\d[\d\s().-]{7,22}\d/g;   // "/"는 번호 사이 구분("010-… / 010-…")이라 한 번호로 묶지 않음
let m;
while ((m = re.exec(l))) {
const raw = m[0], plus = !!m[1];
let d = raw.replace(/\D/g, "");
if (plus && m[1] === "00") d = d.slice(2);
if (rn && d === rn) continue;
if (plus && /^8210\d{7,8}$/.test(d)) d = "0" + d.slice(2);
if (/^01[016789]\d{7,8}$/.test(d)) { add(d, d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4), "dom"); continue; }
if (d.length < 10 || d.length > 15) continue;
if (plus) { add(d, "+" + d, "intl"); continue; }
if (lb && !/(예약|주문|booking|reservation|confirmation|order)/i.test(l) && !/^20\d\d[01]\d[0-3]\d/.test(d)) add(d, raw.trim(), /^0[1-9]/.test(d) && d.length <= 11 ? "dom" : "intl");
}
const im = /(whats\s*app|왓츠앱|(?<![A-Za-z])line(?![a-z])|라인|we\s*chat|위챗|카톡|카카오\s*톡|kakao(?:\s*talk)?)\s*(?:(?:id|아이디)\s*[:：]?|[:：])\s*([A-Za-z][\w.\-]{2,29})/i.exec(l);
if (im && !/^id$/i.test(im[2])) { out.ids++; const w = im[1].toLowerCase().replace(/\s+/g, ""); out.idList.push({ v: im[2], via: /whats|왓츠/.test(w) ? "왓츠앱" : /line|라인/.test(w) ? "라인" : /wechat|위챗/.test(w) ? "위챗" : "카톡" }); }
});
out.emailList = t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || [];
out.emails = out.emailList.length;
let best = -1;
VIA_WORDS.forEach(([nm, re]) => { const i = t.search(re); if (i >= 0 && (best < 0 || i < best)) { best = i; out.via = nm; } });
if (!out.via && /이메일|(?<![A-Za-z])e-?mail(?![a-z])/i.test(t)) out.via = "이메일";
// [web] 연락처 칸에 넣을 글(2026-12-12 대표 답 191, 원문 "메신저 아이디, 연락처 있을시 기입 , 아무것도 없을시 메일 기입, 이것조차 없을 시 연락처 없음으로 기입"):
// [web]   ① 전화번호 · 메신저 아이디 — 번호 먼저, 합쳐 최대 2개(결정 26 주 · 보조), " / "로 나눔. 수단 = 메모의 메신저 낱말, 없고 아이디가 있으면 그 아이디의 메신저
// [web]   ② 둘 다 없으면 이메일 1개, 수단 "이메일" ③ 그것도 없으면 kind "none" — "연락처 없음"은 손님이 있는 방에만 부르는 쪽이 쓴다(공실 줄은 비움)
// [web] 2026-12-12 대표 답 210(원문 "한국 핸드폰 번호가 기입되어있는경우, 먼저 기입해주고"): 순서 = 한국 휴대폰(01x) → 메신저 아이디 → 그 밖 번호(해외 · 유선). 최대 2개 그대로
const kr = out.phones.filter(x => /^01[016789]\d{7,8}$/.test(x.replace(/\D/g, ""))), other = out.phones.filter(x => kr.indexOf(x) < 0);
const items = kr.slice(0, 2);
out.idList.forEach(x => { if (items.length < 2 && items.indexOf(x.v) < 0) items.push(x.v); });
other.forEach(x => { if (items.length < 2) items.push(x); });
// [web] 2026-12-12 실제 1212 청소표 대조(연락수단 칸이 연박 줄마다 다 차 있음): 메모에 메신저 낱말 · 아이디가 없으면 한국 휴대폰 = 문자, 해외 번호 = 왓츠앱(사람이 적는 방식)
if (items.length) { out.cell = items.join(" / "); out.kind = out.phones.length ? "phone" : "id"; out.cellVia = out.via && out.via !== "이메일" ? out.via : (out.idList[0] || {}).via || (kr.length ? "문자" : other.length ? "왓츠앱" : ""); }
else if (out.emailList.length) { out.cell = out.emailList[0]; out.kind = "mail"; out.cellVia = "이메일"; }
return out;
}
// 메신저 아이디(대표 결정 638, 원문 "위챗 477 카톡 jiny 이런식으로 들어가게") — OPS로 보낼 값 하나를 고른다. contactOf(전화 · 청소표 칸)는 건드리지 않는다.
//   msgShape = 값의 모양. 서버 resv-sync-core · 스크립트 msgOk_가 이 함수를 부르고, DB private.guest_msg_ok(0125)는 같은 식을 SQL로 적은 것(sql/msgid-shape-table.js가 비교).
//   ① 영문으로 시작 2~30자(2026-12 규칙의 값은 모두 그대로 받음 — 저장된 줄의 표 검사가 멈추지 않게) ② 숫자만 2~7자리 ③ 숫자로 시작하는 영문 아이디 ④ 한글 · 한자 · 가나 등 이름(세 낱말까지, 안내 글은 뺌). 숫자 8자리 이상(전화 · 카드)은 안 됨
const MS_L = "A-Za-z\\u00C0-\\u024F\\u0400-\\u04FF\\u0E00-\\u0E7F\\u1E00-\\u1EFF", MS_K = "\\u3005\\u3040-\\u30FF\\u3400-\\u9FFF", MS_W = "[" + MS_L + MS_K + "]";
const MS_KO = new RegExp("^[" + MS_L + MS_K + "\\uAC00-\\uD7A3]+( [" + MS_L + MS_K + "\\uAC00-\\uD7A3]+){0,2}$"), MS_NM = new RegExp("^" + MS_W + "[" + MS_L + MS_K + "0-9_.-]*( " + MS_W + "[" + MS_L + MS_K + "0-9_.-]*){0,2}$"), MS_K1 = new RegExp("^[" + MS_K + "]$");
const MS_NG = /(안내|완료|발송|전송|확인|요청|예정|없음|없어|없는|문의|연락|답장|답변|회신|보냄|보내|대기|추가|친구|가능|불가|필요|미기재|모름|추후|고객|손님|투숙|예약|취소|환불|결제|입금|입실|퇴실|체크|객실|호실|수건|침대|청소|조식|주차|번호|아이디|이름|성함|메시지|메세지|문자|전화|상담|안됨|안 됨|거절|차단|등록|오류|변경|연장|사용|으로|에서|에게|통해|내일|오늘|금일|도착|출발|시간)/;
function msgShape(v) {
if (typeof v !== "string" || v.length > 30 || /[0-9]{8}/.test(v)) return false;
if (/^[A-Za-z][A-Za-z0-9_.-]+$/.test(v) || /^[0-9]{2,7}$/.test(v) || /^[0-9]{1,7}[A-Za-z_][A-Za-z0-9_.-]{2,22}$/.test(v)) return true;
if (/[\uAC00-\uD7A3]/.test(v)) return v.length >= 2 && v.length <= 10 && MS_KO.test(v) && !MS_NG.test(v);
return (v.length >= 2 || MS_K1.test(v)) && MS_NM.test(v) && v.replace(/[^0-9]/g, "").length < 8;
}
//   msgOf(메모, 호수) = { id, kind } | null. 보는 자리 = [청소표 만들기](na/ 해석)와 같게: 줄 맨 앞의 메신저 낱말 — 플랫폼 머리줄 위는 어느 꼴이든, 아래는 한글 낱말이거나 콜론이 있을 때. 없으면 contactOf가 찾던 "낱말 ID: 아이디"(줄 중간)
//   낱말에 붙은 숫자 하나는 직원 번호(라인2-). 한글 이름 · 띄어 쓴 이름은 구분 기호(: -)나 직원 번호가 있을 때만. 자신 없으면 비운다(다른 글이 손님 연락처로 보이는 것이 더 나쁨)
const MO_HD = /^\s*[\\>*\d]*\s*(?:\*?연장\*?\s*)?(아고다|고다|트립닷컴|씨트립|트립|익스피디아|익스|부킹닷컴|부킹|야놀자|여기어때|스테이션|디다트래블|디다트레블|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)\s*[-–]/m;
const MO_LN = /^\s*[*<]?\s*(?:(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오)|(whats\s*app|wechat|line|kakao\s*talk|kakao)(?![A-Za-z]))(\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*([:：\-])?\s*(.+)$/i;
const MO_EN = /^(ok|okay|yes|no|none|null|na|nil|id|done|sent|send|sending|check|checked|confirm|confirmed|contact|contacted|message|messaged|messages|msg|call|called|talk|pay|page|channel|bank|friend|friends|unknown|please|pls|plz|guest|guests|customer|room|rooms|user|only|and|or|with|via|by|of|to|the|app|web|chat|group|add|added|later|pending|waiting|wait|reply|replied|read|unread|vip|late|early|arrive|arrives|arrival|checkin|checkout|request|requested)$/i;
const MO_END = /^(안내|발송|전송|완료|확인|연락|보냄|답장|회신|sent|done)/i, MO_CNT = /^\d+(nights?|days?|rooms?|guests?|people|persons?|adults?|hours?|pax|mins?|hrs?)$/i;
function msgOf(cm, no) {
if (!cm) return null;
const t = String(cm).normalize("NFC").replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ""), h = t.match(MO_HD), res = String(guestOf(cm).resNo || "").toUpperCase();
const kind = w => /whats|왓츠|와츠/i.test(w) ? "왓츠앱" : /line|라인/i.test(w) ? "라인" : /wechat|위챗/i.test(w) ? "위챗" : "카톡";
const good = (v, sep) => {
if (!msgShape(v) || v.split(" ").some(x => MO_EN.test(x)) || MO_CNT.test(v) || (res && v.toUpperCase() === res)) return false;
if (/^\d+$/.test(v)) return !(no && +v === +no) && !(v.length === 4 && (/^([01]\d|2[0-3])[0-5]\d$/.test(v) || /^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v))) && !/^2\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v);   // 이 방 호수 · 시각 · 날짜로 읽히면 비움
return sep || !/[\uAC00-\uD7A3 ]/.test(v);
};
const pick = (v, sep) => {
v = v.trim(); const i = v.replace(/^(?:id|아이디)(?:\s*[:：]\s*|\s+)/i, ""); if (i !== v) { v = i; sep = true; }
if (/[가-힣]\s*님$/.test(v)) v = v.replace(/\s*님$/, "");
if (good(v, sep)) return v;
const m = /^([^\s,(（\[\/|·]+)\s*(.*)$/.exec(v);   // "jiny 안내 완료" · "477 (발송)" → 앞의 아이디만
return m && m[2] && /^[A-Za-z0-9_.-]{2,}$/.test(m[1]) && !/^\d{1,2}$/.test(m[1]) && (/^[,(（\[\/|·]/.test(m[2]) || MO_END.test(m[2])) && good(m[1], sep) ? m[1] : "";
};
const top = (h ? t.slice(0, h.index) : "").split(/\r?\n/), L = top.map(l => [l, 1]).concat(t.split(/\r?\n/).map(l => [l, 0]));
for (const [l, up] of L) { const m = MO_LN.exec(l); if (!m || (!up && !m[1] && !/[:：]/.test(m[4] || ""))) continue; const v = pick(m[5], !!(m[3] || m[4])); if (v) return { id: v, kind: kind(m[1] || m[2]) }; }
const o = contactOf(cm).idList.filter(x => good(x.v, true))[0];
return o ? { id: o.v, kind: o.via } : null;
}
function idKeys(cm) {
const out = {
ids: [],
ci: "",
co: ""
};
if (!cm) return out;
const L = String(cm).split(/\r?\n/).map(x => x.trim());
const add = k => {
if (out.ids.indexOf(k) < 0 && out.ids.length < 24) out.ids.push(k);
};
const next = i => {
let j = i + 1;
while (j < L.length && !L[j]) j++;
return L[j] || "";
};
const addName = (v, strong) => {
v = String(v || "");
const parts = v.split(/[,;]/).slice(0, 3);
parts.forEach(p => {
const k = nameKey(p);
if (k) add((strong ? "n" : "q") + fnv(k));
});
};
let first = "", last = "";
L.forEach((l, i) => {
if (!l) return;
if (NAME_LB.test(l.replace(/\s*[:：]$/, ""))) addName(next(i), true);
const il = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|고객\s*명|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?)\s*[:：]\s*(.+)$/i);
if (il) addName(il[2], true);
const tb = l.split("\t").map(x => x.trim()).filter(Boolean);
if (tb.length > 1) tb.forEach((t, j) => {
if (j + 1 < tb.length && /^(guest\s*name\(?s?\)?|lead\s*guest|투숙객\s*이름|예약자\s*명)$/i.test(t)) addName(tb[j + 1], true);
if (j + 1 < tb.length && /^customer\s*first\s*name$/i.test(t)) first = tb[j + 1];
if (j + 1 < tb.length && /^customer\s*last\s*name$/i.test(t)) last = tb[j + 1];
});
const ms = l.match(MSG_LB);
if (ms) {
const id = ms[2].toLowerCase().replace(/\s+/g, "").replace(/^[:：]/, "");
if (id.length >= 3) add("m" + fnv(id));
}
if (/^예약\s*번호\s*:?$/.test(l)) {
const v = next(i).replace(/\D/g, "");
if (v.length >= 5) add("b" + fnv(v));
}
if (l === "체크인" && !out.ci) out.ci = kdate(next(i));
if (l === "체크아웃" && !out.co) out.co = kdate(next(i));
const rg = l.match(/(20\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2})\s*[-~∼]\s*(20\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2})/);
if (rg && !out.ci) {
out.ci = kdate(rg[1]);
out.co = kdate(rg[2]);
}
if (!out.ci && /\[(Main Building|New Wings|본관|신관)\]/i.test(l)) {
const ds = l.match(/20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/g);
if (ds && ds.length >= 2) {
const x = kdate(ds[0]), y = kdate(ds[1]), n = Math.round((Date.parse(y) - Date.parse(x)) / 864e5);
if (n >= 1 && n <= 90) {
out.ci = x;
out.co = y;
}
}
}
const p = l.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/);
if (p) add("p" + fnv((p[2] + p[3]).slice(-8)));
if (/^(?:\d{4}[ -]\d{4,6}[ -]\d{4,5}|\d{13,19})/.test(l)) return;
if (/20\d{2}\s*[-\/.년]\s*\d{1,2}|\d{1,2}:\d{2}/.test(l)) return;
(l.match(/(?<![\d-])\d{8,16}(?![\d-])/g) || []).forEach(x => {
if (!/^01[016789]/.test(x) && !/^20\d{6}$/.test(x)) add("b" + fnv(x));
});
});
if (first && last) addName(first + " " + last, true);
const ci = L.findIndex(l => / - /.test(l) && CH_RE.test(l) && l.length <= 30);
if (ci >= 0) {
const nx = L.slice(ci + 1).filter(Boolean).slice(0, 2);
for (const v of nx) {
const k = nameKey(v.replace(/\t.*/, ""));
if (k) {
add("q" + fnv(k));
break;
}
}
}
if (!out.ci) {
const DO = /^(20\d{2})\s*[년.\/-]\s*(\d{1,2})\s*[월.\/-]\s*(\d{1,2})\s*일?$/;
const D = L.filter(Boolean);
for (let i = 0; i + 1 < D.length; i++) {
if (!DO.test(D[i]) || !DO.test(D[i + 1])) continue;
const a = kdate(D[i]), c = kdate(D[i + 1]);
const n = Math.round((Date.parse(c) - Date.parse(a)) / 864e5);
const nx = D.slice(i + 2, i + 5);
const nl = nx.map(x => x.match(/^(\d{1,3})\s*박$/)).find(Boolean);
const ok = nl ? +nl[1] === n : nx.some(x => /^\[(본관|신관)\]|^\d{1,2}\s*객실$/.test(x));
if (n >= 1 && n <= 90 && ok) {
out.ci = a;
out.co = c;
break;
}
}
}
return out;
}
const ID_KIND = {
n: "이름",
q: "이름",
m: "메신저",
p: "전화",
b: "예약번호"
};
const pkey = x => (x[0] === "q" ? "n" : x[0]) + x.slice(1);
function sameIds(a, b, only) {
if (!a || !b || !a.ids || !b.ids) return [];
const bs = b.ids.map(pkey), k = {};
a.ids.forEach(x => {
if (only && only.indexOf(x[0]) < 0) return;
if (bs.indexOf(pkey(x)) >= 0) k[ID_KIND[x[0]]] = 1;
});
return Object.keys(k);
}
const samePerson = (a, b) => sameIds(a, b, "nqmp");
const sameBooking = (a, b) => sameIds(a, b, "b").length > 0;
function namesDiffer(a, b) {
if (!a || !b || !a.ids || !b.ids) return false;
const na = a.ids.filter(x => x[0] === "n" || x[0] === "q").map(pkey), nb = b.ids.filter(x => x[0] === "n" || x[0] === "q").map(pkey);
return na.length > 0 && nb.length > 0 && !na.some(x => nb.indexOf(x) >= 0);
}
const md = iso => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
function readStays(wb) {
const out = {
main: null,
annex: null
};
wb.SheetNames.forEach(n => {
const m = String(n).trim().match(/^(\d{4})\((본관|신관)\)$/);
if (!m || !wb.Sheets[n]) return;
const b = m[2] === "본관" ? "main" : "annex";
const r = readSheet(wb.Sheets[n]);
if (!r) return;
if (!out[b]) out[b] = {
rooms: {}
};
Object.entries(r).forEach(([room, x]) => {
const o = out[b].rooms[room] || (out[b].rooms[room] = {
dong: x.dong,
label: x.label,
cells: {}
});
if (!o.dong) o.dong = x.dong;
if (!o.label) o.label = x.label;
(o.rows = o.rows || {})[String(n).trim()] = x.row;   // [web] 2026-12-04 이 호수가 있는 시트 줄(숨긴 행 판정용 · 0부터)
Object.assign(o.cells, x.cells);
});
});
const seen = {};
[ "main", "annex" ].forEach(b => out[b] && Object.entries(out[b].rooms).forEach(([room, R]) => Object.values(R.cells).forEach(x => (x.ids || []).forEach(k => {
const kk = pkey(k), mk = kk[0] === "b" ? kk : kk + "|" + x.s.slice(0, 7);
(seen[mk] = seen[mk] || {})[b + room] = 1;
}))));
const common = {};
Object.keys(seen).forEach(k => {
if (Object.keys(seen[k]).length >= (k[0] === "b" ? 4 : 15)) common[k.split("|")[0]] = 1;
});
[ "main", "annex" ].forEach(b => out[b] && Object.values(out[b].rooms).forEach(R => Object.values(R.cells).forEach(x => {
if (x.ids) x.ids = x.ids.filter(k => !common[pkey(k)]);
})));
return out;
}
function readSheet(ws) {
const R = XLSX.utils.decode_range(ws["!ref"]);
const g = (r, c) => ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
let dateRow = -1, best = 0;
for (let r = 0; r <= Math.min(R.e.r, 12); r++) {
let n = 0;
for (let c = 0; c <= R.e.c; c += 7) {
const x = g(r, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) n++;
}
if (n > best) {
best = n;
dateRow = r;
}
}
if (dateRow < 0) return null;
const dc = {};
for (let c = 0; c <= R.e.c; c++) {
const x = g(dateRow, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) dc[c] = isoOfSerial(x.v);
}
let roomCol = -1, nameCol = -1, dongCol = -1;
for (let r = Math.max(0, dateRow - 2); r <= dateRow + 1; r++) for (let c = 0; c < 20; c++) {
const v = s((g(r, c) || {}).v);
if (v === "호수") roomCol = c;
if (v === "객실명") nameCol = c;
if (v === "동") dongCol = c;
}
if (roomCol < 0) return null;
const typeByRow = {};
(ws["!merges"] || []).forEach(m => {
if (nameCol >= 0 && m.s.c === nameCol && m.e.c === nameCol) {
const v = (g(m.s.r, nameCol) || {}).v;
for (let r = m.s.r; r <= m.e.r; r++) typeByRow[r] = v;
}
});
const span = {};
(ws["!merges"] || []).forEach(m => {
if (m.s.r === m.e.r && dc[m.s.c] !== undefined) span[m.s.r + "|" + m.s.c] = m.e.c;
});
const covered = {};
Object.keys(span).forEach(k => {
const [r, c] = k.split("|").map(Number);
for (let cc = c + 1; cc <= span[k]; cc++) covered[r + "|" + cc] = 1;
});
const out = {};
for (let r = dateRow + 1; r <= R.e.r; r++) {
const rv = s((g(r, roomCol) || {}).v);
const rm = /^(\d{3,4})\s*호?$/.exec(rv);
if (!rm) continue;
const cells = {};
Object.keys(dc).forEach(cs => {
const c = +cs;
if (covered[r + "|" + c]) return;
const x = g(r, c);
if (!x) return;
const end = span[r + "|" + c] !== undefined ? span[r + "|" + c] : c;
const occ = x.t === "n" || OCC_TXT.test(s(x.v));
if (!occ) return;
const cm = (x.c || []).map(k => k.t || "").join("\n");
let last = dc[c];
for (let cc = c; cc <= end; cc++) if (dc[cc]) last = dc[cc];
const ik = idKeys(cm);
cells[dc[c]] = {
s: dc[c],
e: last,
ch: chOf(cm),
ext: /연장/.test(cm),
txt: x.t === "n" ? "" : s(x.v),
z: x.t === "n" && x.v === 0,
a: x.t === "n" ? x.v : null,
cci: ik.ci,
cco: ik.co,
ids: ik.ids,
rc: [ r, c, end ]
};
Object.defineProperty(cells[dc[c]], "_cm", { value: cm, enumerable: false });   // [web] 0028: 메모 원문은 이 화면 메모리에만(저장 · JSON에 안 들어감)
});
out[String(+rm[1])] = {
dong: dongCol >= 0 ? s((g(r, dongCol) || {}).v) : "",
label: s(typeByRow[r] !== undefined ? typeByRow[r] : (g(r, nameCol) || {}).v),
cells: cells,
row: r
};
}
return out;
}
function cellAt(room, d) {
for (const k in room.cells) {
const x = room.cells[k];
if (x.s <= d && d <= x.e) return x;
}
return null;
}
function monthSplitApart(a, b) {
if (sameIds(a, b).length) return false;
if (a.cco && a.cco > b.s || b.cci && b.cci < b.s) return false;
return a.cco === b.s && b.cci === b.s;
}
// [web] 2026-12-30 결정 613(월 경계): 1일에 새로 시작한 칸이 앞 칸과 번호 · 성함 · 연락처가 하나도 안 겹치면 다른 손님 → 잇지 않는다("연장" 글자가 있으면 위에서 이미 이음).
// [web] 메모 날짜가 1일을 넘어도 끊는다(방을 옮긴 손님의 흔적 — 실제 예약표 확인). SPLIT_FROM 전의 숙박은 바꾸지 않는다(기존 데이터 유지).
const SPLIT_FROM = "2027-01-01";
function otherGuest(a, b) {
if (!a || !b || b.s < SPLIT_FROM || b.s.slice(8) !== "01" || b.ext || a.txt || b.txt || !a.ids || !b.ids) return false;
const no = x => x.ids.some(k => k[0] === "b");
return no(a) && no(b) && namesDiffer(a, b) && !sameIds(a, b).length;
}
function isLinked(a, b) {
if (b.brk) return false;   // [web] 2026-12-04 프론트가 "실제 퇴실"로 확정한 칸(성함이 다른 연박) — 앞 예약과 잇지 않는다 → 그날 퇴실·입실, 숙박 일수·청소 주기는 새 손님 입실일부터
if (b.ext) return true;
if (a.txt && b.txt && txtKey(a.txt) === txtKey(b.txt)) return true;
return b.s.slice(8) === "01" && (!b.ch || !a.ch || b.ch === a.ch) && !monthSplitApart(a, b) && !otherGuest(a, b);
}
function stayStart(room, cell) {
let cur = cell, hops = 0;
while (cur && hops < 40) {
const prev = cellAt(room, addDays(cur.s, -1));
if (!prev) break;
const linked = isLinked(prev, cur);
if (!linked) break;
cur = prev;
hops++;
}
return cur.s;
}
function stayEnd(room, cell) {
let cur = cell, hops = 0;
while (cur && hops < 40) {
const nx = cellAt(room, addDays(cur.e, 1));
if (!nx) break;
const linked = isLinked(cur, nx);
if (!linked) break;
cur = nx;
hops++;
}
return cur.e;
}
function generate(stays, T, history, master, hdone) {
history = history || {};
hdone = hdone || {};
master = master || {
main: {},
annex: {}
};
const Y = addDays(T, -1);
const res = {
date: T,
main: [],
annex: [],
stats: {}
};
const dupIx = {};
[ "main", "annex" ].forEach(b => stays[b] && Object.entries(stays[b].rooms).forEach(([room, R]) => {
const c = cellAt(R, Y);
if (!c || !c.ids) return;
c.ids.forEach(k => {
if (k[0] === "b") (dupIx[k] = dupIx[k] || []).push({
b: b,
room: room,
z: c.z,
a: c.a,
s: c.s,
e: c.e
});
});
}));
const inIx = {};
[ "main", "annex" ].forEach(b => stays[b] && Object.entries(stays[b].rooms).forEach(([room, R]) => {
const c = cellAt(R, T);
if (!c || c.s !== T || !c.ids) return;
c.ids.forEach(k => {
if (/[nqmp]/.test(k[0])) (inIx[pkey(k)] = inIx[pkey(k)] || []).push({
b: b,
room: room
});
});
}));
const hasIds = [ "main", "annex" ].some(b => stays[b] && Object.values(stays[b].rooms).some(R => Object.values(R.cells).some(x => x.ids)));
res.idCheck = hasIds;
[ "main", "annex" ].forEach(b => {
const S = stays[b];
if (!S) return;
Object.entries(S.rooms).forEach(([room, R]) => {
const last = cellAt(R, Y);
if (!last) return;
const ms = (master[b] || {})[room] || {};
const row = {
b: b,
room: room,
dong: ms.dong || R.dong || "",
label: ms.label || "",
c: ms.c,
u: ms.u,
sheetLabel: R.label,
kind: "",
day: null,
checkin: null,
checkout: null,
today: "",
flags: []
};
const end = stayEnd(R, last);
const startCell = cellAt(R, T);
if (end === Y) {
row.kind = "객실청소";
row.today = "당일";
if (!startCell) row.info = [ "오늘 들어올 예약 없음(예약표 기준)" ];
if (startCell && startCell.s === T) {
if (startCell.ch && last.ch && startCell.ch === last.ch && !startCell.txt && !last.txt) row.sameCh = true;
}
if (last.txt || startCell && startCell.txt) row.flags.push(`예약표 표기 "${startCell && startCell.txt || last.txt}" — 퇴실/재실 확인`);
row.risk = [];
if (last.txt && txtKey(last.txt) !== "UHC") row.risk.push(`예약표 ${last.txt} 표기 — 정말 퇴실인지`);
row.state = startCell && startCell.s === T ? "퇴실·입실" : "퇴실";
if (startCell && startCell.s === T && !startCell.brk && (!startCell.ch || !last.ch || startCell.ch === last.ch) && !monthSplitApart(last, startCell) && otherGuest(last, startCell)) row.apart = true;   // [web] 결정 613: 전에는 이어 보던 방 — 그날 하루 "같은 손님이면 [연박 맞음]"을 보인다
if (startCell && startCell.s === T && !last.txt && !startCell.txt) {
const ps = stayStart(R, last), p0 = last.cci && last.cci < ps ? last.cci : ps;
const pn = diff(p0, T), ne = startCell.cco && startCell.cci === startCell.s ? startCell.cco : addDays(stayEnd(R, startCell), 1), nn = diff(T, ne);
if (pn >= 5 && nn >= 5) row.risk.push(`${pn}박 장기 투숙 퇴실 날 같은 방에 ${nn}박 예약 체크인(${last.ch || "?"}→${startCell.ch || "?"}) — 같은 손님 재예약(연박)인지`);
}
if (last.ids) {
const mv = {};
last.ids.forEach(k => {
if (!/[nqmp]/.test(k[0]) || !inIx[pkey(k)]) return;
inIx[pkey(k)].forEach(o => {
if (o.b === b && o.room === room) return;
mv[BLDG[o.b] + o.room] = 1;
});
});
const ml = Object.keys(mv);
if (ml.length && ml.length <= 2) row.risk.push(`어제 손님과 같은 이름·연락처로 오늘 ${ml.join("·")} 체크인 — 방 이동(연박)인지`);
}
if (startCell && startCell.s === T && T.slice(8) === "01" && (!startCell.ch || !last.ch || startCell.ch === last.ch) && !startCell.ext) row.info = (row.info || []).concat([ `월경계 — 예약 상세상 어제 손님 ${md(T)} 퇴실·오늘 손님 ${md(T)} 체크인(다른 예약)` ]);
if (startCell && startCell.s === T && T.slice(8) === "01" && last.bl === "R" && startCell.bf === "R") row.risk.push(`빨간 테두리로 월 분할(같은 숙박) 표시인데 예약 상세상 다른 예약 — 퇴실인지 연박인지`);
if (startCell && startCell.s === T) {
const sm = sameIds(last, startCell);
if (sm.length) row.risk.push(`어제 손님과 오늘 손님의 ${sm.join("·")} 같음 — 퇴실 아니고 연박인지`);
if (startCell.cci && startCell.cci < T && startCell.cci >= addDays(T, -60)) row.risk.push(`오늘 예약 상세상 체크인 ${md(startCell.cci)} — 어제부터 묵던 손님인지`);
}
if (last.cco && last.cco > T && last.cco <= addDays(T, 120)) row.risk.push(`어제 손님 예약 상세상 ${md(last.cco)} 퇴실 — 예약표는 오늘 퇴실(조기퇴실·칸 나뉨 확인)`);
} else {
const ci = stayStart(R, last);
row.checkin = ci;
row.checkout = addDays(end, 1);
const d = diff(ci, T);
row.day = d;
let anchor = null, lastF = null;
for (let k = 1; k <= Math.min(d - 1, 31); k++) {
const dd = addDays(T, -k);
if (dd < ci) break;
const h = history[dd] && history[dd][b];
const dn = hdone[dd] && hdone[dd][b];
const marked = !!(dn && dn.full && dn.full[room]);
if (h && h[room] === "전체재실" || marked) {
lastF = dd;
if (!marked && dn && !dn.low && !dn.rooms[room]) break;
anchor = dd;
if (marked) row.marked = dd;
break;
}
}
if (!anchor && !lastF) {
const yd = hdone[Y] && hdone[Y][b];
const tg = yd && yd.tag && yd.tag[room];
if (tg && tg >= ci && tg < T) {
anchor = tg;
row.fromTag = tg;
}
}
const CY = (typeof OPS !== "undefined" && OPS.CTX && +OPS.CTX.stayCycle) || 3;   // [web] 전체 청소 주기(설정, 기본 3일)
const base = d % CY === CY - 1;
const lastTxt = txtKey(last.txt);
if (lastTxt === "UHC") {
row.kind = "전체재실";
row.info = [ "UHC 객실 — 매일 전체재실" ];
} else if (lastF && !anchor) {
row.kind = "전체재실";
row.carry = lastF;
row.info = [ `전체재실 이월 — ${lastF.slice(5)} 정비 안 됨` ];
} else if (anchor) {
const da = diff(anchor, T);
const byAnchor = da % CY === 0;
row.kind = byAnchor ? "전체재실" : "재실청소";
const ad = diff(ci, anchor);
if (ad % CY !== CY - 1) {
row.flags.push(`사이클 변경 — ${anchor.slice(5)} 전체재실 기준(원래 주기면 ${base ? "전체재실" : "재실청소"})`);
row.anchor = anchor;
}
} else {
row.kind = base ? "전체재실" : "재실청소";
}
if (d >= 3 && !row.carry && lastTxt !== "UHC") {
const a0 = row.anchor || anchor;
let due = null;
for (let k = 1; k <= Math.min(d - 1, 31); k++) {
const dd = addDays(T, -k);
if (dd <= ci) break;
const isDue = a0 ? diff(a0, dd) % CY === 0 && dd > a0 : diff(ci, dd) % CY === CY - 1;
if (isDue) {
due = dd;
break;
}
}
if (due && history[due] && history[due][b] && history[due][b][room] && history[due][b][room] !== "전체재실" && row.kind !== "전체재실" && !(hdone[due] && hdone[due][b] && hdone[due][b].full && hdone[due][b].full[room])) {
row.kind = "전체재실";
row.overdue = due;
row.info = (row.info || []).concat([ `전체재실 예정일 ${due.slice(5)}에 ${history[due][b][room]}로 적혀 오늘 전체재실(이월)` ]);
} else if (due && !(history[due] && history[due][b])) row.flags.push(`직전 전체재실 예정일 ${due.slice(5)} 청소표 없음 — 그날 실제로 했는지 확인`); else if (due && history[due][b][room] && history[due][b][room] !== "전체재실") row.flags.push(`${due.slice(5)} 전체재실 예정이었는데 ${history[due][b][room]}로 적힘 — 사이클 확인`);
}
const yh = history[Y] && history[Y][b] && history[Y][b][room];
if (yh === "전체재실" && row.kind === "전체재실" && !row.carry && lastTxt !== "UHC") row.flags.push("어제도 전체재실");
if (lastTxt === "MISS" || txtKey(startCell && startCell.txt) === "MISS") row.flags.push("예약표 Miss 표기 — 실제 투숙·빈방 확인");
if (yh === "객실청소" && ci < Y) row.flags.push("어제는 객실청소(퇴실)로 적힘 — 예약 연결 확인");
row.risk = [];
if (lastTxt === "MISS" || txtKey(startCell && startCell.txt) === "MISS") row.risk.push("예약표 Miss — 실제 투숙인지");
else if (last.txt && lastTxt !== "UHC") row.risk.push(`예약표 ${last.txt} 표기 — 실제 투숙인지`);
if (yh === "객실청소" && ci < Y) row.risk.push("어제 청소표엔 퇴실 — 계속 묵는지");
if (startCell && startCell.s === T && startCell.ext && startCell.ch && last.ch && startCell.ch !== last.ch && !samePerson(last, startCell).length) row.risk.push(`예약표 연장 표시인데 채널이 바뀜(${last.ch}→${startCell.ch}) — 같은 손님인지`);
const sg = hdone[Y] && hdone[Y][b] && hdone[Y][b].sig && hdone[Y][b].sig[room];
if (sg) row.risk.push(`어제 메모 '${sg}' — 계속 묵는지`);
row.state = "연박";
if (startCell && startCell !== last && startCell.s === T) {
const sp = samePerson(last, startCell);
if (sp.length && !sameBooking(last, startCell)) row.risk.push(`어제·오늘 칸이 다른 예약인데 손님 ${sp.join("·")} 같음(${last.ch || "?"}→${startCell.ch || "?"}) — 연박(연장) 맞는지`);
}
if (startCell && startCell !== last && startCell.s === T && T.slice(8) === "01" && !startCell.ext && !(last.txt && startCell.txt)) {
const known = S.borders && last.bl !== undefined && startCell.bf !== undefined;
const redAny = known && (last.bl || startCell.bf);
const evid = sameIds(last, startCell).length || last.cco && last.cco > T || startCell.cci && startCell.cci < T;
if (known && !redAny) row.risk.push(`월초 칸 나뉨인데 빨간 테두리로 묶여 있지 않음 — 같은 숙박(월 분할)인지 확인`); else if (!known && !evid) row.risk.push(`월이 바뀌며 예약표 칸이 나뉨 — 같은 예약인지(예약 상세로 확인 안 됨)`);
}
if (startCell && startCell !== last && startCell.s === T && namesDiffer(last, startCell) && !sameBooking(last, startCell)) row.risk.push(`연박으로 이어졌지만 앞뒤 예약 성함이 다름(${last.ch || "?"}→${startCell.ch || "?"}) — 예약자만 다른 연박인지, 실제 퇴실인지`);
if (startCell && startCell !== last && startCell.s === T && namesDiffer(last, startCell) && !sameBooking(last, startCell)) row.nameDiff = true;   // [web] 2026-12-04 연박으로 확정하지 않고 "확인 필요"로 둔다(프론트가 실제 퇴실 / 연박 맞음으로 확정)
if (last.cco && last.e >= T && last.cco <= T && last.cco >= addDays(last.s, 1)) row.risk.push(`예약 상세상 ${md(last.cco)} 퇴실 — 예약표 칸이 더 길게 칠해짐(오늘 퇴실인지)`);
const endCell = cellAt(R, end);
if (endCell && endCell.cco && endCell.cco !== row.checkout && endCell.cco > T && endCell.cco <= addDays(T, 120) && !endCell.ext) row.flags.push(`예약 상세 퇴실일 ${md(endCell.cco)} ≠ 예약표 ${md(row.checkout)} — 퇴실일 확인`);
row.lastFull = lastTxt === "UHC" ? null : anchor || null;
}
if (last.ids) {
const same = {}, other = {};
last.ids.forEach(k => {
if (k[0] !== "b" || !dupIx[k]) return;
dupIx[k].forEach(o => {
if (o.b === b && o.room === room) return;
if (o.z || last.z) return;
if (o.a !== null && o.a === last.a && o.s === last.s && o.e === last.e) same[BLDG[o.b] + o.room] = 1; else other[BLDG[o.b] + o.room] = 1;
});
});
const sl = Object.keys(same), dl = Object.keys(other).filter(k => !same[k]);
if (sl.length && sl.length <= 3) row.risk.push(`같은 예약번호·같은 금액·같은 날짜가 ${sl.join("·")}에도 적힘 — 중복 기입인지(실제 투숙 방 확인)`);
if (dl.length && dl.length <= 3 && last.s === Y) row.flags.push(`같은 예약번호가 ${dl.join("·")}에도 있음(금액·날짜 다름) — 여러 객실 예약이면 정상`);
}
if (!row.label) {
row.flags.push("객실구분 미확인(청소표 기록 없음)");
}
res[b].push(row);
});
const KO = {
"재실청소": 0,
"전체재실": 1,
"객실청소": 2
};
const KA = {
"객실청소": 0,
"재실청소": 1,
"전체재실": 2
};
res[b].sort((p, q) => b === "main" ? KO[p.kind] - KO[q.kind] || (p.u || 999) - (q.u || 999) || +p.room - +q.room : KA[p.kind] - KA[q.kind] || (p.u || 999) - (q.u || 999) || +p.room - +q.room);
const st = {
"객실청소": 0,
"재실청소": 0,
"전체재실": 0,
"당일": 0,
flags: 0
};
res[b].forEach(x => {
st[x.kind]++;
if (x.today) st.당일++;
if (x.flags.length) st.flags++;
});
res.stats[b] = st;
});
return res;
}
// [web] 메모에서 재실 요청 시간 읽기. 날짜(11/24)·호수(1512호)·※확인 줄은 먼저 지운다. 6~22시만, 끝이 없으면 시작+2시간
function reqTimeOf(memo) {
const t = String(memo || "").replace(/※확인[^\n]*/g, " ").replace(/\(\s*전체[^)]*\)/g, " ").replace(/\d{1,2}\s*\/\s*\d{1,2}/g, " ").replace(/\d{3,4}\s*호/g, " ").replace(/오후\s*(\d{1,2})/g, (x, h) => String(+h < 12 ? +h + 12 : +h)).replace(/오전\s*(\d{1,2})/g, "$1");
const hh = (h, m) => { h = +h; m = m === undefined ? 0 : +m; return h >= 6 && h <= 22 && m >= 0 && m < 60 ? String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") : ""; };
const plus2 = v => { const h = Math.min(23, +v.slice(0, 2) + 2); return String(h).padStart(2, "0") + v.slice(2); };
let m = t.match(/(?:^|[^\d:])(\d{1,2})(?::(\d{2}))?\s*시?\s*[~∼～\-]\s*(?:(\d{1,2})(?::(\d{2}))?\s*시?)?/);
if (m) { const f = hh(m[1], m[2]); if (f) { let to = m[3] !== undefined ? hh(m[3], m[4]) : ""; if (!to || to <= f) to = plus2(f); return { from: f, to: to }; } }
m = t.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?!\d)/) || t.match(/(?:^|[^\d])(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
if (m) { const f = hh(m[1], m[2]); if (f) return { from: f, to: plus2(f) }; }
return null;
}
function learnFromCleanSheet(wb) {
const out = {
date: {},
master: {
main: {},
annex: {}
},
kinds: {
main: {},
annex: {}
},
memos: {
main: {},
annex: {}
},
done: {
main: { rooms: {}, low: false, full: {}, tag: {}, sig: {}, ok: {} },
annex: { rooms: {}, low: false, full: {}, tag: {}, sig: {}, ok: {} }
},
order: {
main: [],
annex: []
},
cols: {
main: {},
annex: {}
},
contact: {
main: {},
annex: {}
},
contactCols: {
main: null,
annex: null
},
assign: {
main: {},
annex: {}
},
requests: {
main: {},
annex: {}
},
memo: {
main: {},
annex: {}
}
};
[ [ "청소표(본관)", "main" ], [ "청소표(신관)", "annex" ] ].forEach(([sn, b]) => {
const ws = wb.Sheets[sn];
if (!ws) return;
const R = XLSX.utils.decode_range(ws["!ref"]);
const g = (r, c) => ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
let hr = -1, col = {};
for (let r = 0; r <= Math.min(R.e.r, 20) && hr < 0; r++) {
const m = {};
for (let c = 0; c <= Math.min(R.e.c, 30); c++) {
const v = s((g(r, c) || {}).v);
if (v) m[v] = c;
}
if (m["호수"] !== undefined && m["청소"] !== undefined) {
hr = r;
col = m;
}
}
if (hr < 0) return;
for (let r = 0; r < hr; r++) for (let c = 0; c < 6; c++) {
const x = g(r, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) {
out.date[b] = isoOfSerial(x.v);
r = hr;
break;
}
}
const kc = col["청소"], memoC = b === "main" ? kc + 1 : col["비고"] !== undefined ? col["비고"] : kc + 1;
const L = c => XLSX.utils.encode_col(c);
let nK = 0, nDone = 0;
const cI = col["연락처"], cT = col["연락수단"], cS = col["발송확인"];
if (cI !== undefined && cT === cI + 1) out.contactCols[b] = {
id: L(cI),
type: L(cT),
sent: cS === cI + 2 ? L(cS) : null
};
out.cols[b] = {
first: hr + 2,
B: "B",
kind: L(kc),
memo: L(memoC),
done: L(memoC + 1),
last: L(memoC + 3)
};
for (let r = hr + 1; r <= R.e.r; r++) {
const rm = s((g(r, col["호수"]) || {}).v);
if (!/^\d{3,4}$/.test(rm)) continue;
const room = String(+rm);
out.order[b].push(room);
const num = c => {
if (c === undefined) return undefined;
const x = g(r, c);
return x && x.t === "n" ? x.v : x && /^\d+$/.test(s(x.v)) ? +s(x.v) : undefined;
};
const m = {
label: s((g(r, col["객실구분"]) || {}).v) || undefined,
u: num(col["UH기준"])
};
if (b === "main") {
m.c = num(col["청소기준"]);
m.dong = s((g(r, col["동"]) || {}).v) || undefined;
}
out.master[b][room] = m;
if (out.contactCols[b]) {
const ci = s((g(r, cI) || {}).v), ct = s((g(r, cT) || {}).v), cs = out.contactCols[b].sent ? s((g(r, cS) || {}).v) : "";
if (ci || ct || cs) out.contact[b][room] = {
id: ci,
type: ct,
sent: cs
};
}
const k = s((g(r, kc) || {}).v);
if (k) out.kinds[b][room] = k;
// [web] 담당(룸메이드 이름): 머리글 "담당" 열, 없으면 메모/비고 오른쪽 두 번째 칸(완료·담당·확인 순). 직원 이름만, 숫자·시간은 버린다
const ac = col["담당"] !== undefined ? col["담당"] : memoC + 2;
const who = s((g(r, ac) || {}).v).replace(/\s+/g, " ");
if (who && /[가-힣A-Za-z]/.test(who) && !/^\d/.test(who) && who.length <= 20) out.assign[b][room] = who;
const memo = s((g(r, memoC) || {}).v);
if (memo && k) out.memo[b][room] = (g(r, memoC) || {}).raw || memo;   // [web] 메모 칸 글(결정 194 → 596, 0118) — 가리고 줄이는 곳은 OPS.Rooms.sheetMemo
const tm = memo.match(/\(\s*전체\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\)/);
if (tm && out.date[b]) {
let yy = +out.date[b].slice(0, 4);
const mo = +tm[1], dy = +tm[2], cm = +out.date[b].slice(5, 7);
if (mo > cm + 1) yy--;
if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) out.done[b].tag[room] = `${yy}-${String(mo).padStart(2, "0")}-${String(dy).padStart(2, "0")}`;
}
if (/^(재실청소|전체재실)$/.test(k)) {
// [web] 재실 요청 시간: 메모/비고에 적힌 시간(11~13 · 13:00 · 13시 · 12~) = 그 시간에 정비해 달라는 요청(야간 검수 청소 정산 기준과 같음)
const rq = reqTimeOf(memo);
if (rq) out.requests[b][room] = rq;
const sm = memo.replace(/※확인[^\n]*/g, "").match(/조기\s*퇴실|퇴실\s*완|퇴실\s*함|퇴실\s*했|체크\s*아웃\s*(?:완|함|했)|미\s*체크인|노\s*쇼|입실\s*예정|방\s*이동|객실\s*이동|룸\s*무브|룸\s*체인지/);
if (sm) out.done[b].sig[room] = sm[0].replace(/\s+/g, "");
}
if (/^(객실청소|재실청소|전체재실)$/.test(k)) {
nK++;
const side = [ 1, 2, 3 ].map(o => s((g(r, memoC + o) || {}).v));
if (/^(노\s*쇼|no\s*-?\s*show)\s*(확인|처리|방|객실)?[.!]?$/i.test(side[0].trim())) (out.done[b].ns = out.done[b].ns || {})[room] = 1;   // [web] 642: 완료 칸에 「노쇼」라고만 적은 방. 「노쇼X」 · 「노쇼 아님」 · 「노쇼→입실」처럼 다른 말이 붙으면 노쇼로 보지 않는다(잘못 빼는 쪽이 더 위험)
if (/완료/.test(side[0])) { nDone++; out.done[b].ok[room] = 1; }   // [web] 2026-12-10 결정 177 = 다: 방별 완료 칸(전날 전체재실 넘김 판단, 0056)
if (side.some(v => /전체/.test(v))) out.done[b].full[room] = 1;
if (k === "전체재실") {
const extra = side.some(v => /^추가(건|청소|정비|요청)?$/.test(v));
let ok = extra;
const CLm = G.OPS && G.OPS.Settle && G.OPS.Settle.clean;   // 청소 정산 판정(js/settle/clean.js) — 있을 때만(2026-12-11 결정 180: 원본의 CL이 이 파일에 없어 판정이 돌지 않던 것을 고침)
if (CLm) { out.done[b].judged = 1; try { ok = ok || CLm.serviceJudge("전체", memo).status === "count"; } catch (e) {} }
if (ok) out.done[b].rooms[room] = 1;
}
}
const fx = fixedBlock(memo);
if (fx) out.memos[b][room] = fx;
}
out.done[b].low = nK >= 20 && nDone / nK < .3;
});
return out;
}
const FIXED_MARK = /★\s*고정|고정\s*메모|고정\s*★|\[\s*고정\s*\]|<\s*고정\s*>/;
function fixedBlock(memo) {
const L = String(memo || "").split(/\r?\n/);
const i = L.findIndex(l => FIXED_MARK.test(l));
if (i < 0) return "";
const keep = [ L[i].trim() ];
L.slice(i + 1).forEach(l => {
const t = l.trim();
if (t) keep.push(t);
});
return keep.join("\n");
}
function fixedSusp(block) {
return String(block || "").split("\n").slice(1).map(t => t.trim()).filter(t => t && (/^\d{1,2}\s*[\/.월]\s*\d{1,2}/.test(t) || /^[\d\s:~∼\-시분()]+$/.test(t) || /오늘|금일|내일|미체크인|노쇼/.test(t) || /^\d{1,2}\s*(:\d{2})?\s*시?\s*[~∼\-]/.test(t) && !/매일|고정|항상|요일|월수금|화목/.test(t)));
}
const cellTxt = v => {
const t = v === undefined || v === null ? "" : String(v);
return /[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
function tsv(rows, b, part, memos) {
memos = memos || {};
return rows.map(x => {
const memo = memos[x.room] || "";
if (b === "main") return [ x.today, x.c, x.u, x.dong, +x.room, x.label, x.kind, memo ].map(cellTxt).join("\t");
if (part === 1) return [ x.today, x.u, x.room ].map(cellTxt).join("\t");
return [ x.label, x.kind, memo ].map(cellTxt).join("\t");
}).join("\n");
}
async function readMonthBorders(bytes, wb, stays) {
if (typeof JSZip === "undefined" || !bytes || !stays) return false;
const zip = await JSZip.loadAsync(bytes);
const txt = async p => {
const f = zip.file(p);
return f ? await f.async("string") : "";
};
const wbx = await txt("xl/workbook.xml"), rels = await txt("xl/_rels/workbook.xml.rels"), sty = await txt("xl/styles.xml");
if (!wbx || !sty) return false;
const relT = {};
rels.replace(/<Relationship\b[^>]*>/g, t => {
const id = (t.match(/Id="([^"]+)"/) || [])[1], tg = (t.match(/Target="([^"]+)"/) || [])[1];
if (id && tg) relT[id] = tg.replace(/^\/?xl\//, "").replace(/^\//, "");
return t;
});
const bsec = (sty.match(/<borders[^>]*>([\s\S]*?)<\/borders>/) || [])[1] || "";
const borders = bsec.match(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g) || [];
const isRed = (b, side) => {
const m = b.match(new RegExp("<" + side + "\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/" + side + ">)"));
if (!m || !/style="/.test(m[1] || "")) return false;
const c = (m[2] || "").match(/rgb="([0-9A-Fa-f]{6,8})"/);
return !!c && /FF0000$/i.test(c[1]);
};
const bMark = borders.map(b => {
const t = isRed(b, "top"), bo = isRed(b, "bottom");
return t && bo ? "R" : t || bo ? "r" : "";
});
const xsec = (sty.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || "";
const xfs = xsec.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
const xMark = xfs.map(x => bMark[+((x.match(/borderId="(\d+)"/) || [])[1] || 0)] || "");
let any = false;
for (const [n, b] of [ [ "본관", "main" ], [ "신관", "annex" ] ]) {
const S = stays[b];
if (!S) continue;
const sm = wbx.match(new RegExp('<sheet\\b[^>]*name="[^"]*\\(' + n + '\\)"[^>]*>'));
if (!sm) continue;
const rid = (sm[0].match(/r:id="([^"]+)"/) || [])[1];
const path = rid && relT[rid] ? "xl/" + relT[rid] : "";
if (!path) continue;
const want = {}, cols = new Set();
Object.values(S.rooms).forEach(R => Object.values(R.cells).forEach(x => {
if (!x.rc) return;
if (/-01$/.test(x.s)) {
want[x.rc[0] + "|" + x.rc[1]] = [ x, "bf" ];
cols.add(x.rc[1]);
}
if (addDays(x.e, 1).slice(8) === "01") {
want[x.rc[0] + "|" + x.rc[2]] = [ x, "bl" ];
cols.add(x.rc[2]);
}
}));
if (!cols.size) continue;
const colL = {};
cols.forEach(c => colL[XLSX.utils.encode_col(c)] = c);
const xml = await txt(path);
const re = /<c r="([A-Z]+)(\d+)"([^>]*)>/g;
let m;
while (m = re.exec(xml)) {
const c = colL[m[1]];
if (c === undefined) continue;
const w = want[(+m[2] - 1) + "|" + c];
if (!w) continue;
const si = (m[3].match(/\ss="(\d+)"/) || [])[1];
w[0][w[1]] = si ? xMark[+si] || "" : "";
}
Object.values(want).forEach(([x, k]) => {
if (x[k] === undefined) x[k] = "";
});
S.borders = true;
any = true;
}
return any;
}
// [web] 2026-12-11 청소표 객실구분 꼴로 줄이기(결정 115 · 대표 지적 "1Ct정리" — 청소표에 객실구분 글자가 없을 때만 쓴다).
//   본관 "1C type. FLAT STUDIO+ (2인실)…" → "C(2인실)"(인실 글자가 없으면 타입 기본 인실), 신관 "[New Wings] Studio Double 2인" → "SD 2인". 모르면 원래 글자.
//   화면(js/app.js 「청소 · 재실」 표 타입 칸)과 내일 청소표 자동 생성(서버 clean-make-core)이 같은 이 함수 하나를 쓴다(원칙 4)
function typeLabel(type, b) {   // 혼자 쓰는 함수(모듈 위쪽 도우미 · 상수를 쓰지 않음 — 서버 묶음이 이 함수만 잘라 쓸 수 있게)
const MAIN_CAP = { "A": 4, "B-1": 4, "B": 2, "C": 2, "D": 2 };
const t = String(type == null ? "" : type).trim();
if (!t) return "";
if (b === "main") {
const m = /^1\s*(A|B-1|B|C|D)\s*type/i.exec(t);
if (!m) return t;
const k = m[1].toUpperCase(), n = /\((\d)\s*인실\)/.exec(t);
return k + "(" + (n ? n[1] : MAIN_CAP[k]) + "인실)";
}
const a = /\]\s*([A-Za-z]+)\s+([A-Za-z]+)\s+(\d)\s*인/.exec(t);
return a ? a[1][0].toUpperCase() + a[2][0].toUpperCase() + " " + a[3] + "인" : t;
}
return {
stayStart: stayStart,
typeLabel: typeLabel,
stayEnd: stayEnd,
readMonthBorders: readMonthBorders,
readStays: readStays,
generate: generate,
learnFromCleanSheet: learnFromCleanSheet,
guestOf: guestOf,
houseName: houseName,
nameLabel: t => FL_LB.test(t) || NAME_LB.test(t) || NAME_LB2.test(t),
otaOn: otaOn,
contactOf: contactOf,
msgOf: msgOf,
msgShape: msgShape,
resNoKnown: resNoKnown,
cardLike: cardLike,
fixedSusp: fixedSusp,
tsv: tsv,
BLDG: BLDG,
addDays: addDays
};
}();
})(typeof window !== "undefined" ? window : globalThis);
