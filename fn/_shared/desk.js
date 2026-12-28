/* 현장 요청(서초 키핑·시설 톡방 11/2~11/25 분석 반영)
   1) 불출 요청: 프론트 → 키핑. 톡방에서 가장 많은 요청(수건·생수·휴지·베개…)이고,
      키핑의 "완료" 답장에 객실 번호가 거의 없어 어느 요청이 끝났는지 다시 묻는 일이 잦았다.
      → 요청 한 건 = 한 문서. 키핑이 그 요청에서 "완료"를 누른다. 프론트 확인 단계는 두지 않는다(건수가 많음).
      야간 키핑과 영어로 소통하는 경우가 많아 품목·방법은 한/영 함께 보인다.
   2) 수건 재고: 매일 "수건 수량 알려 주세요"를 묻던 것을 키핑이 숫자로 남기고 모두가 본다.
   3) 분실물: 객실·날짜·물건·보관 위치·상태. 고객 이름은 적지 않는다.
   저장: deliveries / stock(문서 id = 날짜__동id) / lostFound */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const S = () => OPS.Store, C = () => OPS.COL;

  const ITEMS = [
    { id: "big", ko: "바스 타월", en: "bath towel" },
    { id: "small", ko: "페이스 타월", en: "face towel" },
    { id: "water", ko: "생수", en: "water" },
    { id: "roll", ko: "롤휴지", en: "toilet paper" },
    { id: "tissue", ko: "각티슈", en: "tissue box" },
    { id: "pillow", ko: "베개", en: "pillow" },
    { id: "blanket", ko: "이불", en: "duvet" },
    { id: "topper", ko: "토퍼", en: "topper" },
    { id: "detergent", ko: "세제", en: "detergent" },
    { id: "bag", ko: "쓰레기봉투", en: "trash bag" },
    { id: "hanger", ko: "옷걸이", en: "hanger" },
    { id: "iron", ko: "스팀다리미", en: "steam iron" },
    { id: "mat", ko: "발매트", en: "bath mat" },   // 2026-12-27 결정 558 · 560: 「오늘 가능」 품목(대표가 말한 두 가지)
    { id: "scent", ko: "발향기", en: "scent diffuser" }
  ];
  // 수량이 아니라 할 일인 것
  const TASKS = [
    { id: "trash", ko: "쓰레기 수거", en: "collect trash" },
    { id: "swap", ko: "수건 교체", en: "replace towels" },
    { id: "collect", ko: "사용 수건 수거", en: "collect used towels" }
  ];
  const METHODS = [
    { id: "hang", ko: "문고리", en: "door handle" },
    { id: "hangbell", ko: "문고리+벨링", en: "door handle + ring bell" },
    { id: "hand", ko: "직접 전달(벨링)", en: "ring bell, hand to guest" },
    { id: "enter", ko: "부재중 입실", en: "guest out, enter room" },
    { id: "front", ko: "프론트로", en: "bring to front desk" }
  ];
  const itemName = (id, en) => { const x = ITEMS.concat(TASKS).find(i => i.id === id); return x ? (en ? x.en : x.ko) : id; };
  const methodName = (id, en) => { const x = METHODS.find(m => m.id === id); return x ? (en ? x.en : x.ko) : ""; };

  OPS.Desk = { ITEMS, TASKS, METHODS, itemName, methodName };
})(typeof window !== "undefined" ? window : globalThis);
