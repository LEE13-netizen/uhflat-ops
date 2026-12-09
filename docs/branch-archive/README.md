# 정리한 브랜치 보관 기록

- 작성: 2026-12-04 · 기준: main `a8d8bbe`
- 목적: 오래된 작업 브랜치를 지우기 전에, **main에 없는 변경을 이 폴더에 원본 그대로(패치 파일) 남긴다.** 브랜치를 지워도 이 파일로 내용을 다시 볼 수 있다.
- 패치 파일은 코드 변경만 담고 있다(비밀 키·손님 정보 없음 — 키·토큰·연락처 형식 검색 0건, 야간 자료 JSON은 문자열 교체 규칙뿐임을 직접 확인).

## 1. main에 없는 변경이 있던 브랜치 (다 그룹, 4개)

| 브랜치 | 마지막 커밋 | 날짜(UTC) | 내용 | main 반영 | 패치 |
|---|---|---|---|---|---|
| `claude/nifty-noether-bu1qzd` | `4d634a2472fe104b44b588cc9d9352ef77ba8f49` | 2026-12-02 12:33 | 예약표 메모 → 퇴실 시각 자동(레이트 체크아웃 "13시 레이트"·"LCO 12:00", 24시간 스테이 14시 퇴실 + 14시 입실 우선 준비) · 메모판(부서끼리 자유 메모) · 교대 기록을 메모판 안으로 | **없음.** main은 레이트 체크아웃을 사람이 고르는 방식만 있다. 메모판도 없다 | [nifty-noether-4d634a2.patch](nifty-noether-4d634a2.patch) |
| `claude/eager-wozniak-pzqcur` | `cad46b65bb2fb6cd224324d9fdc532c2c780d41c` | 2026-11-27 23:39 | 24시 스테이 인식(예약표 메모 한/영 · 하늘색 숫자 · 두 칸 병합 1박 보정 · 퇴실 시각), 현황판 "24H" 표시, "퇴실 시간 지남" 알림, 야간 검수 페이지용 같은 수정(`tools/qa/na-patch`) | **없음.** main 코드에 24시 스테이 인식(`h24`)이 없다 | [eager-wozniak-cad46b6.patch](eager-wozniak-cad46b6.patch) |
| `claude/festive-feynman-26af6y` | `0548b96493a4b69473afbd0ddf626cfb6457ccf7` | 2026-11-27 03:48 | 숙박 상태 표기 "퇴·입" → "퇴실→입실", 표시 설명 뜻풀이, 당일 입실 오판정 수정 | **있음(다시 만듦).** main `js/app.js`의 `STAY_SHORT`·`STAY_NAME`에 "퇴실→입실"(2026-12-03), 당일 입실 오판정은 PR #2 | [festive-feynman-0548b96.patch](festive-feynman-0548b96.patch) |
| `claude/inspiring-hopper-j1wxe1` | `c2b6d599d1df56cfb85cebf3eb5df1c25ccdbdce` | 2026-11-27 12:35 | 상단 메뉴 펼침이 미마감 알림 줄(`.openbar`)에 가려지던 문제 | **있음(다른 방법).** main `web/web.css`에서 알림 줄을 헤더 아래 층(`z-index:15`, `top:var(--hh)`)으로 내림 | [inspiring-hopper-c2b6d59.patch](inspiring-hopper-c2b6d59.patch) |

### 빠진 두 기능에 대한 판단(결정 필요)
- 24시 스테이 인식과 예약표 메모의 레이트 체크아웃 자동 반영은 main에 **없다.** 지금은 프론트가 레이트 체크아웃을 직접 넣어야 하고, 넣지 않으면 11시 기준으로 "퇴실 시간 지남"이 잡힌다.
- 최종 범위(2026-12-03 확정) 밖이므로 지금 다시 넣지 않는다. 현장에서 24시 스테이·레이트 체크아웃 누락이 실제로 문제가 되면 오류로 등록해 판단한다.
- 다시 쓸 때는 패치를 그대로 적용하지 않는다(main보다 160~195개 커밋 뒤라 충돌). 패치를 읽고 지금 코드에 맞게 새로 만든다.

## 2. main에 모두 들어가 있던 브랜치 (나 그룹, 6개)

main에 없는 커밋 0개(또는 같은 내용이 이미 main에 있음). 보관할 변경이 없어 커밋 번호만 남긴다.

| 브랜치 | 마지막 커밋 | 비고 |
|---|---|---|
| `claude/ops-project-continuation-nbxwhn` | `4e3da6f7b0a4e38de177147f7628e3cbcd7648d6` | |
| `claude/lucid-hamilton-pa3w9y` | `86545ce2daf1931d4e038605694f3c95da1bdfdd` | |
| `claude/bold-dirac-hs1uhz` | `8d17328648325fcea2c7a30a0bd8fd4e7034d90d` | |
| `claude/youthful-faraday-0anglg` | `117819229c038b5ffde0792afbc0b92bf9a2b2d6` | PR #32 |
| `claude/nifty-lamport-yzh43z` | `2c502c1a128b6b91d564b19ca80b229b678c205d` | 백업 세션(쉬는 중) |
| `claude/determined-dirac-e6skk4` | `f0c24f1978fbafccaf7fe8954e00964c2b4036c8` | 남은 커밋 1개는 PR #45로 main에 들어감 |

이미 지운 것(2026-12-04): `claude/compassionate-keller-wzjbf0`(`30aeda5`, PR #21) · `claude/linen-design-ratio`(`6e25bf0`, PR #27).

## 3. 다시 보는 방법
- 패치 내용 보기: 이 폴더의 `.patch` 파일을 연다.
- 지운 브랜치 되살리기: GitHub의 해당 PR 화면에서 **Restore branch**(PR이 있는 것만). PR이 없는 브랜치는 이 폴더의 패치가 유일한 사본이다.
