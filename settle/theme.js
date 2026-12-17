// [web] 2026-12-14 디자인 기준 v1 적용 8번(「UI 적용 C」, Ops 7기 허용 "정산도 밝기 단추를 따름")
//   정산 화면(새 탭)도 OPS 머리의 [밝기] 단추를 따른다. 값은 OPS가 저장한 것만 읽는다(이 화면에서 바꾸지 않음).
//   - opsFrameUi:theme = day(밝게 고정) · night(어둡게 고정) · auto
//   - auto면 OPS가 마지막으로 정한 밝기(opsFrameUi:themeNow, js/app.js applyTheme)를 쓴다. 그것도 없으면 지금처럼 기기 설정(light-dark)
(function () {
  try {
    const g = k => localStorage.getItem("opsFrameUi:" + k);
    // 2026-12-17 대표 결정: [주간 모드 | 다크 모드] 둘만(자동 없음, 기본 주간) — night만 어둡게
    document.documentElement.dataset.theme = g("theme") === "night" ? "dark" : "light";
  } catch (e) {}
})();
