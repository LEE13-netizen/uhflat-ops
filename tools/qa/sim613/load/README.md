# 613-6 성능 · 동시 사용 · 장기 운영 · 끊김 (찾기 전용)
이 컴퓨터 안 PostgreSQL(supabase/migrations 전부)과 실제 index.html만 쓴다. 운영 · 시험 서버 접속 없음, 값은 모두 지어낸 것.
바탕(server · page · world · seed · pg-up · clock)은 「613 ③」(claude/sim613-3 tools/qa/sim613/ui)에서 가져와 고침.

준비: `npm i pg ws`(SIM_NM), `SIM_PG=/tmp/pglocal-load SIM_PGPORT=55616 bash pg-up.sh` → `node seed.js` → `node trace.js 125`(화면이 보내는 요청 기록) → `node day.js ops_day`(하루를 진짜 규칙으로) → `node hist.js ops_h30 1 30` …(과거로 복사) → `bash pg-real.sh`(작은 서버처럼)
- `load.js DB 10,25,50 초 결과` 단계 부하 · `show.py` 표
- `faults.js` 저장 요청마다 끊김 6가지 · `h2retry.js` 브라우저가 저장을 스스로 다시 보내는지
- `screen.js` 처음 여는 시간(망 · CPU) · `soak.js` 8시간 켜 둔 화면(가상 시간) · `recover.js` 끊김 뒤 되돌아오기
- `chaos.js` 장애 14가지 · `gdead.js` 연동 멈춤 · `photo.js` 사진 · `draft.js` 못 보낸 글 · `rtback.js` 재시작 뒤 늦음 · `openfm.js` 안 끝난 시설 업무 수와 그리는 시간 · `fill.py` 표 채우기 · 결과 = `결과.md`
