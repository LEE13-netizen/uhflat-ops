# 월 매출 시험용 예약표(가짜 자료) — 2026(본관)·2026(신관) 시트, 칸 색·코멘트·병합·하단 합계 수식·기타 결제 줄
# 사용: python3 sales-fixture.py <출력 폴더>  →  예약표_시험.xlsx
# 실제 예약표와 같은 모양: 4행 날짜, D열 호수, 칸 색 = 플랫폼, 코멘트 = 채널 줄("아고다 - 담당"), "매출 반영"~"매출 미반영" 사이 = 기타 결제
import sys, datetime as dt, os
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import PatternFill
out = sys.argv[1] if len(sys.argv) > 1 else "."
F = lambda hex6: PatternFill("solid", fgColor="FF" + hex6)
D0 = dt.date(2026, 10, 25); N = 50                      # 10/25 ~ 12/13
COL0 = 11                                                # K열부터 날짜
def col(d): return COL0 + (d - D0).days
wb = Workbook(); wb.remove(wb.active)

def sheet(name, rooms, cells, misc, fx_rows):
    ws = wb.create_sheet(name)
    ws.cell(4, 4, "호수"); ws.cell(4, 2, "객실명")
    for i in range(N): ws.cell(4, COL0 + i, dt.datetime.combine(D0 + dt.timedelta(i), dt.time()))
    for i, no in enumerate(rooms): ws.cell(6 + i, 4, no)
    row = {no: 6 + i for i, no in enumerate(rooms)}
    for no, d, nights, amt, color, cm in cells:
        r, c = row[no], col(d)
        x = ws.cell(r, c, amt)
        if color: x.fill = F(color)
        if cm: x.comment = Comment(cm, "test")
        if nights > 1: ws.merge_cells(start_row=r, start_column=c, end_row=r, end_column=c + nights - 1)
    ms = 6 + len(rooms) + 1
    ws.cell(ms, 2, "[기타 결제 내역]"); ws.cell(ms, 3, "매출 반영\n카드 : 합산 기입 O")
    for i, (d, amt, color, cm) in enumerate(misc):
        x = ws.cell(ms + i, col(d), amt); x.fill = F(color)
        if cm: x.comment = Comment(cm, "test")
    ws.cell(ms + 4, 3, "매출 미반영\n객실료 선결제건 : 합산기입 X")
    # 하단 합계 수식(색표 J열): 일부러 객실 첫 두 줄을 빼고 더한다(lo~hi)
    lo, hi = fx_rows
    legend = [("아고다", "EA9999"), ("부킹", "6D9EEB"), ("익스피디아", "F6B26B"), ("트립", "45818E"), ("디다", "8E7CC3")]
    base = ms + 8
    for i, (nm, hx) in enumerate(legend):
        lab = ws.cell(base + i, 10, nm); lab.fill = F(hx)
        for k in range(N):
            L = ws.cell(4, COL0 + k).column_letter
            ws.cell(base + i, COL0 + k, f"=sumBGColoredCells({L}{lo}:{L}{hi},$J${base + i})")
    return ws

d = lambda m, dd: dt.date(2026, m, dd)
AG = "아고다 - 시험\n\n예약 번호\n1800000001\n\n1 X 신관 스튜디오 더블룸 (1309728108)"
sheet("2026(신관)", ["301", "302", "303", "304", "305", "306", "307", "308"], [
    ("301", d(11, 3), 1, 70000, "EA9999", AG),                                     # 6행: 수식 범위(8~13행) 밖
    ("303", d(11, 5), 1, 300000, "EA9999", AG),                                    # 아고다
    ("304", d(11, 6), 3, 600000, "F6B26B", "익스피디아 - 시험\n예약 ID 99000001"),  # 익스피디아 3박(병합)
    ("305", d(11, 10), 1, 100000, "8E7CC3", AG),                                   # 색 디다 · 코멘트 아고다(다름)
    ("306", d(11, 12), 1, 80000, "999999", "아고다 - 시험"),                       # 플랫폼 색 아님 → 코멘트
    ("307", d(11, 14), 1, 50000, None, None),                                      # 색·코멘트 없음 → 미확인
    ("308", d(11, 30), 2, 200000, "6D9EEB", "부킹닷컴 - 시험"),                     # 11/30~12/1 한 칸(월 넘음)
    ("303", d(10, 30), 2, 150000, "EA9999", AG),                                   # 10월(다른 달)
], [
    (d(11, 1), 40000, "3D85C6", "11/1 서초 신관 카드 분실료 40,000원 카드 결제 완료 - 시험"),
    (d(11, 2), 20000, "3D85C6", "11/2 서초 신관 1시간 LCO 20,000원 카드 결제 완료 - 시험"),
    (d(11, 20), 487390, "EA9999", "@취소 수수료: KRW 487,390\n\n아고다 - 시험"),
], (8, 13))
sheet("2026(본관)", ["501", "502", "503"], [
    ("501", d(11, 8), 1, 150000, "45818E", "트립 - 시험"),
    ("502", d(11, 9), 2, 250000, "6D9EEB", "부킹 - 시험"),
], [], (6, 8))
os.makedirs(out, exist_ok=True)
p = os.path.join(out, "예약표_시험.xlsx"); wb.save(p); print(p)
