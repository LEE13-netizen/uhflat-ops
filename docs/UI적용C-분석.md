# UI 적용 C — 분석 메모(8 정산 · 9 보관함 · 감사 로그 · 설정 · 직원 창 · 10 로그인 · 잠금 · 서약 · 남은 옛 값)

작성 2026-12-14 · 「UI 적용 C」 세션 · 기준 main `bd21690`(#414 합친 뒤) · **분석만 — 화면 코드 변경 없음, DB 변경 없음.**
근거: `docs/UHC-디자인기준-v1.md` 8장(적용 순서 8 · 9 · 10), CLAUDE.md 결정 241 = 가 · 242 = 나 → 244 = 나(브랜드 B) · 245 = 가 · 246 = 가.
시작 조건: 1번 PR(토큰 + 머리줄, 「UI 디자인 다듬기 v3.76」 세션)이 main에 들어간 뒤 Ops 알림.

## 0. 요약(먼저 정해야 할 것 3)
1. **정산 4화면은 web.css를 읽지 않는다.** `settle/*.html` 4장이 각자 `<style>` 안에 `:root` 토큰을 따로 갖고 있다(같은 내용 복사 4벌, `light-dark()` · `--brand #1A1A1A` · 옛 값). → 1번 PR의 새 토큰이 정산 화면에 **저절로 닿지 않는다.** 원칙 4(한 곳)에 맞추려면 토큰을 파일 하나(예: `web/tokens.css`)로 빼서 정산 화면도 `<link>`로 읽는 것이 맞다 → **v3.76 세션에 요청할 일**(공통 토큰은 그쪽 담당). 안 되면 정산 4장 `:root`를 손으로 새 값으로 맞춰야 한다(복사 5벌째 — 비권장).
2. **정산 화면은 밝기 단추(`data-theme`)를 따르지 않는다.** 4장 모두 `color-scheme: light dark`만 있어 기기 설정만 따른다(지금 동작). 토큰 파일을 같이 쓰면 이 차이도 함께 풀리지만 "기능 변화"로 볼 수 있어 Ops 확인 필요.
3. **`.sp-*`(감사 로그 · 직원 창 패널)는 `web/feedback.js`(의견 보내기 패널)도 같이 쓴다.** 내 범위 밖 화면도 같이 바뀐다. 바꿔도 되는지 Ops 확인.

## 1. 화면별 구조 · 바꿀 선택자

### 8. 정산 4화면 — `settle/index.html`(일일) · `db.html`(DB 명단) · `clean.html`(청소 · 세탁) · `month.html`(월)
- 구조: 각 쪽이 독립 HTML(OPS 메뉴에서 새 쪽으로 엶, `js/app.js:6952`). 머리 `header .top`(뒤로 · 제목 · 사용자) → `main .wrap` 안 `.card` 여러 개.
- 첫 `<style>`(9~84행)은 **4장이 글자까지 같다**(clean만 45행 근처 건수표 · 인쇄 블록이 더 있음). 둘째 `<style>`은 쪽마다 다름.
- 바꿀 선택자(정산 쪽 안에서만 유효 — 공통 부품과 이름이 같아도 web.css와 섞이지 않음):
  - 토큰: `:root` 전체(위 0-1 결정에 따라 링크 또는 값 교체)
  - 머리: `header` · `.top` · `.top a.back` · `.top h1` · `.top .who` → 디자인 기준 1장(인쇄물 로고 짝 · 지점 이름)
  - 카드 · 요약: `.card` · `.card h2` · `.sub` · `.big`(숫자 3칸) · `.grid`(db · clean · month) · `.verdict.ok/.bad/.wait` · `.note` · `.err`
  - 표: `table` · `th,td` · `.scroll` · `table.mon` · `tr.over/.sum` · `td.bad` · `.cost` · `.phd`
  - 단추 · 입력: `.btn` · `.btn.main` · `.btn.sm` · `.seg`(고른 것 = `--c-btn` 브랜드 — 이미 244와 같은 방향) · `.sel select` · `.pwbox input` · `.dv input` · `.probs textarea`
  - 목록: `.files li` · `.probs li` · `.rcl>li`(WINGS 대조, 결정 138 시안 모양 유지) · `.rch` · `.rcd` · `.pill`(캡슐 999px → 기준 2-3 "캡슐 안 씀"이면 모서리 6)
  - `clean.html` 세탁 대조 `#lauBody`: **색 값이 글자로 박힘**(`#b42318` · `#1a7f37` · `#f0c36d` · `#fff8e6` · `#e5e5e5`) → 토큰으로(남은 옛 값 정리 대상).
- 인쇄: `clean.html` `@media print`(A4 가로 1장/동, 결정 100) — `#printSheet` 표 선 `#999` · 글자 9~13px. **인쇄 결과는 그대로 두고** 화면 쪽만 바꾼다. 전후 비교 = 인쇄 미리보기 PDF 그림.
- 손대지 않을 것: `settle/*-calc.js` · `daily.js` · `db-recon.js` · `settle-store.js` · `js/settle/*.js`(계산 · 저장 · CSV · 엑셀). `js/settle/recon.js`의 플랫폼 색 `#6AA84F` 등 19개는 **예약표 칸 색을 알아보는 자료 값**이라 디자인 색이 아니다 — 바꾸면 월 매출 계산이 틀어짐. "남은 옛 값 정리"에서 제외.

### 9-1. 보관함 — `js/app.js` `archView()` 1143 · `guestArch()` 1093(손님 장부) · `archStats()` 1210
- 쓰는 클래스 45개. 자기 것: `.abar` `.acat` `.alist` `.am` `.aph`(사진) `.ar` `.arow` `.dayf` `.gbook` 아래 `.gt`(표) `.grow` `.gdet` `.gdr` `.gdates` `.gpager` `.gcnt` `.gnm` `.gty` `.gtw` `.gst` `.gpf` …(대부분 web.css 2342 근처 · 275 근처).
- 공통(고치지 않음): `.card` `.btn` `.chip(s)` `.sub` `.hint` `.lnk` `.empty` `.msg` `.num` `.sm` `.c`.
- 기능에 닿는 곳: 손님 장부 줄 누르면 전체 예약번호(조회 기록, 결정 182) — `tr.grow[aria-expanded]` 모양만. `.gpager` 100줄 쪽 넘기기(183). 칩 순서 · 이름 그대로.
- 대표 지시(12/11 "보관함은 중요도 순서 및 깔끔하게") — **순서 변경은 이번 범위가 아님**(지시 = 기능 · 순서 그대로). 필요하면 Ops가 따로.

### 9-2. 감사 로그 — `web/auditlog.js`(render 287) / 9-4. 직원 창 — `web/staff.js`(render 114)
- 둘 다 전체 화면 패널 `.sp`(web.css 235~) + `.sp-head` `.sp-tabs` `.sp-card` `.sp-form` `.sp-g` `.sp-c` `.sp-msg`. 감사 로그 자기 것 `.al` `.al-c` `.al-h` `.al-w` `.sx` `.x2`, 직원 창 자기 것 `.sp-a` `.sp-pend` `.sp-pin` `.sp-tfix` `.sp-editr` `.sp-del` `.sp-chk` `.wbadge` 등 30여 개.
- `.sp-tabs button[aria-pressed=true]`가 청록(`--accent`) 바탕 · 캡슐 → 244("고른 칩 = 브랜드")에 맞추면 브랜드 바탕 · 모서리 8.
- **공유 주의**: `.sp` `.sp-c` `.sp-form`은 `web/feedback.js`(의견 패널)도 씀 → 위 0-3.
- 기능에 닿는 곳: 감사 로그 [되돌리기] · 거르기 · CSV, 직원 창 가입 승인 · 삭제(30일 되돌리기) · PIN 초기화 — 모양만, 단추 순서 · 이름 그대로. 뒤로가기 = 패널 닫기(`js/app.js:8742`) 그대로.

### 9-3. 설정 — `js/app.js` `settingsView()` 6028
- 거의 공통 부품만(`.card` `.f` `.row2` `.new` `.cols` `.btn`) → **1번 PR 토큰 · 공통 부품이 들어오면 대부분 저절로 바뀐다.** 자기 것은 `.setsec` `.excll` `.mixw` `.pair` 4개 + 인라인 `style=` 9곳(색 값 없음, 여백 · 굵기).
- 할 일이 적음 → 9번 PR 안에서 인라인 `style=` 정리 정도.

### 10-1. 로그인 · 잠금 — `web/auth.js` `#gate`
- 웹판의 "잠금"은 로그아웃 → 같은 로그인 화면(`js/app.js:6897` `OPS.Auth.lock()`). `js/app.js` `lockView()`(6902, `.lk*`)는 **로그인 없는 시험판 전용** — 웹판에서는 안 보임(59행 `if (OPS.Auth) st.locked = false`). 같이 맞출지는 작은 일, 기본은 같이 맞춤.
- 구조: `.gsplit` = 왼쪽 `.gbrand`(`.gb-wm` UHC · `.gb-co` · `.gb-fac` · `.gb-tt` · `.gb-sys` 상태) + 오른쪽 `.gmain .gbox`(`.ghead` 시계 · 언어 → 부서 `.lkd` 단추 → 이름 · PIN `.gform` `.gid` `.gdots` `.gpad` → 가입 신청 `.gsuh` `.gdone` → PIN 변경). 클래스 45개, 전부 이 화면 것.
- 디자인 기준 1장: 로그인 = 로고 짝 크게 + `HOTEL INTEGRATED MANAGEMENT`. 지금 `.gb-wm`은 "임시 글자 워드마크"라 로고 짝(세리프 UHC + 세로 선 #B08A5B + OPERATION / SYSTEM)으로 바꾸는 곳.
- 시험 영향: `tools/qa/ui-brand.js`가 `.gb-fac` 표시 · 띠 높이 · 순서를 잼 → 모양을 바꾸면 이 시험 기대값도 같이 고쳐야 할 수 있음(PR에 밝힘). `ui-loginen.js`(영어) · `ui-auth-tab.js`(탭 순서)는 글자 · 순서라 그대로 통과해야 함.

### 10-2. 서약 — 화면 `web/auth.js` 216~233 · 문구 `web/pledge.js`
- **`web/pledge.js`는 열지도 않는다**(문구 · 판 번호 — 바뀌면 전 직원 재동의). 바꾸는 것은 web.css 27~40행 `.gpl` `.gpl-t` `.gpl-top` `.gpl-l` `.gpl-n` `.gpl-c` `.gpl-go` `.gpl-v`뿐.
- `.gpl-go`(동의하고 시작)가 청록 바탕 → 244 주 단추 = 브랜드. `.gpl-top` 빨간 왼쪽 띠(경고 뜻) 그대로.
- 확인: `tools/qa/ui-pledge.js`가 제목 · 판 번호 화면 = 서버 대조 — 글자 diff 0을 PR에 `git diff --stat web/pledge.js` = 없음으로 밝힘.

### 10-3. 남은 옛 색 값
- 범위 밖 제외: `na/`(없앨 예정) · `js/settle/recon.js` 플랫폼 색(자료 값) · 인쇄 전용 `#999`.
- 대상: `settle/*.html` `:root` 4벌 · `clean.html #lauBody` 5개 · 그 밖은 1~9번 PR이 끝난 뒤 `grep -oE "#[0-9a-fA-F]{6}"`로 다시 세어 남은 것만(지금 web.css+index.html 191종 — 대부분 1~7번 몫).

## 2. 기능에 닿을 수 있는 곳(지킬 것)
| 곳 | 위험 | 막는 법 |
|---|---|---|
| 정산 표 `white-space:nowrap` · `tabular-nums` | 숫자 줄바꿈 · 자리 어긋남 | 그대로 둠, 360px 그림으로 확인 |
| `clean.html` 휴대폰/PC 전환(`@media(max-width:700px)` `#monTables`/`#shPhone`, 결정 99) | 바꾸면 휴대폰에 31칸 표 | 경계값 그대로 |
| 인쇄 `body.prsheet` | 인쇄 1장/동 깨짐 | 인쇄 블록 손 안 댐, 전후 PDF 그림 |
| `.block`(권한 없음 가림막) | 가림막이 비치면 권한 밖 화면 노출 | 바탕 불투명 그대로 |
| `[hidden]{display:none!important}` | 숨김 풀림 | 그대로 |
| 로그인 `.gpad` 숫자판 · `.gdots` | 누르는 크기 줄면 PIN 실수 | 높이 44 이상 유지 |
| `.gpl-c:has(input:checked)` | 체크 상태가 안 보임 | 고른 상태 모양 유지(브랜드 선) |

## 3. PR 나누기(시작 신호 뒤)
- 8번: 정산 4장(토큰 링크 또는 값 맞춤 + 머리 + 카드 · 표 · 단추) — 1개 PR, 4장 × 360 · 768 · 1280 그림 + 청소 인쇄 PDF 전후.
- 9번: 보관함 · 감사 로그 · 직원 창 · 설정 — 1개 PR(크면 보관함 / 패널 둘로).
- 10번: 로그인 · 잠금 · 서약 + 남은 옛 값 — 1개 PR.
- 각 PR: `bash tools/qa/run-all.sh` "결과: 통과" · 넘침 0 · 대비 4.5 · 가짜 자료 그림.
