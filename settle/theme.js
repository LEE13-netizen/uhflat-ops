// [web] 2026-12-14 디자인 기준 v1 적용 8번(「UI 적용 C」, Ops 7기 허용 "정산도 밝기 단추를 따름")
//   정산 화면(새 탭)도 OPS 머리의 [밝기] 단추를 따른다. 값은 OPS가 저장한 것만 읽는다(이 화면에서 바꾸지 않음).
//   - opsFrameUi:theme = day(주간) · night(다크). 없거나 옛 값(auto)이면 다크 — 2026-12-23 대표 결정(처음 화면 = 블랙 · 그레이)
(function () {
  try {
    const g = k => localStorage.getItem("opsFrameUi:" + k);
    // 2026-12-17 대표 결정: [주간 모드 | 다크 모드] 둘만(자동 없음)
    document.documentElement.dataset.theme = g("theme") === "day" ? "light" : "dark";
  } catch (e) { document.documentElement.dataset.theme = "dark"; }
})();
