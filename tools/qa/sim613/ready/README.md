# 입실 가능 판정 시험 (결정 613, 초안 브랜치 전용)

찾기 도구. 지어낸 자료만 쓰고 운영 · 시험 DB에 붙지 않는다.

- `judge.js` 서버 기록만으로 "손님이 쓴 뒤 퇴실 청소가 끝났나"를 따로 계산해 화면과 맞춰 본다. 고치기 전 · 뒤 코드에 같은 판정을 쓴다.
  쓰는 법: 브랜치 `claude/sim613-1`의 `tools/qa/sim613/flow`를 다른 폴더에 복사 → `more.js`를 이 파일로 바꿈 → `export.txt` 끝에 ` owedLoad` → `oracle.js`의 `nsCarryLoad(true)` 옆에서 `owedLoad()`도 부름 → `ROOT=<저장소> node sim.js …`
- `sum.js <결과 폴더>` 어긋난 수를 센다.
- `press.js <저장소>` 직원이 완료를 덜 누를 때 안마다 하루 몇 방을 놓치고 몇 방을 헛되이 막는지(지어낸 231실).
