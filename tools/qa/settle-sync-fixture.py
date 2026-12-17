# 정산 연동(결정 270) 대조용 가짜 자료 — 예약표 1개 + 플랫폼 파일 5개(아고다 · 부킹닷컴 · 여기어때 · FLAT 자체예약 · 익스피디아)
# 사용: python3 settle-sync-fixture.py <출력 폴더>
# 메모 꼴을 일부러 여러 가지로 둔다: 예약번호로 맞는 것 · 번호가 틀려 전화/이름으로 찾는 것(2차 대조) · 소유주 · 한 메모를 여러 방에 복사 ·
#   부킹/익스 결제 줄 · 날짜별 요금 줄 · 메모 없는 칸 · 가림표 이름 · 월 넘는 숙박 · 짧은 예약번호 한 줄.
# 이름 · 전화 · 예약번호는 모두 지어낸 값이다(실제 손님 · 직원 값 없음).
import sys, os, datetime as dt
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import PatternFill
out = sys.argv[1] if len(sys.argv) > 1 else "."
os.makedirs(out, exist_ok=True)
F = lambda h: PatternFill("solid", fgColor="FF" + h)
D0 = dt.date(2026, 10, 28); N = 50; COL0 = 11
col = lambda d: COL0 + (d - D0).days
d = lambda m, dd: dt.date(2026, m, dd)
AGC, BKC, YGC, EXC, FLC = "EA9999", "6D9EEB", "B6D7A8", "F6B26B", "FFE599"
wb = Workbook(); wb.remove(wb.active)

def sheet(name, rooms, cells):
    ws = wb.create_sheet(name)
    ws.cell(4, 4, "호수"); ws.cell(4, 2, "객실명")
    for i in range(N): ws.cell(4, COL0 + i, dt.datetime.combine(D0 + dt.timedelta(i), dt.time()))
    row = {no: 6 + i for i, no in enumerate(rooms)}
    for i, no in enumerate(rooms): ws.cell(6 + i, 4, no)
    for no, day, nights, amt, color, cm in cells:
        r, c = row[no], col(day)
        x = ws.cell(r, c, amt)
        if color: x.fill = F(color)
        if cm: x.comment = Comment(cm, "test")
        if nights > 1: ws.merge_cells(start_row=r, start_column=c, end_row=r, end_column=c + nights - 1)
    ms = 6 + len(rooms) + 1
    ws.cell(ms, 2, "[기타 결제 내역]"); ws.cell(ms, 3, "매출 반영")
    ws.cell(ms, col(d(11, 9)), 30000).comment = Comment("11/9 카드 분실료 30,000원 - 시험", "test")
    ws.cell(ms + 3, 3, "매출 미반영")
    return ws

MULTI = "아고다 - 시험\n예약 번호\n1800000150\n3 X 디럭스 트윈 (가짜)"
sheet("2026(본관)", [str(n) for n in range(501, 513)], [
    ("501", d(11, 3), 2, 240000, AGC, "아고다 - 시험\n\n예약 번호\n1800000101\n\n1 X 디럭스 (가짜)"),
    ("502", d(11, 4), 1, 130000, AGC, "아고다 - 시험\n예약 번호 1800000199\nKIM MINSU"),                  # 번호 틀림 → 이름 낱말로
    ("503", d(11, 5), 1, 255000, BKC, "부킹닷컴 - 시험\n예약자:이영희\n총 요금 ₩300,000\n수수료 및 기타 비용 ₩45,000"),   # 번호 없음 → 이름
    ("504", d(11, 6), 2, 510000, BKC, "부킹닷컴 - 시험\n4123450001\nBooking.com을 통한 결제 ₩600,000\n계좌이체 ₩90,000"),
    ("505", d(11, 8), 1, 88000, YGC, "여기어때 - 시험\n연락처 010-1234-5678"),                          # 번호 없음 → 전화
    ("506", d(11, 10), 1, 0, FLC, "소유주 - 시험\n010-9876-5432"),                                      # 소유주
    ("507", d(11, 12), 1, 100000, AGC, MULTI), ("508", d(11, 12), 1, 100000, AGC, MULTI), ("509", d(11, 12), 1, 100000, AGC, MULTI),
    ("510", d(11, 30), 2, 200000, BKC, "부킹닷컴 - 시험\n4123450002"),                                  # 월 넘음
    ("511", d(11, 14), 1, 70000, FLC, "FLAT - 시험\n#12346"),                                            # 짧은 번호 한 줄
    ("512", d(11, 16), 1, 95000, YGC, "여기어때 - 시험\n2611301530AB"),                                 # 파일 뒤 예약(순서)
    ("501", d(12, 2), 1, 120000, AGC, "아고다 - 시험\n예약 번호\n1800000160"),
    ("502", d(12, 3), 2, 260000, YGC, "여기어때 - 시험\n예약번호 2612011020XY\n박지성 010-5555-6666"),
])
sheet("2026(신관)", [str(n) for n in range(301, 309)], [
    ("301", d(11, 15), 1, 410000, EXC, "익스피디아 - 시험\n예약 ID 99000002\n총 고객 결제 금액 500,000\nExpedia Group 수수료 -90,000\n총 지불금 KRW 410,000"),
    ("302", d(11, 20), 3, 320000, AGC, "아고다 - 시험\n예약 번호\n1800000103\n2026-11-20\t100,000\n2026-11-21\t100,000\n2026-11-22\t120,000"),
    ("303", d(11, 25), 1, 90000, None, None),                                                         # 메모 없음
    ("304", d(11, 26), 1, 77000, AGC, "아고다 - 시험\n예약자 GILDONG HONG\n1800000177"),
    ("305", d(11, 27), 1, 66000, AGC, "아고다 - 시험\n예약 번호 1800000188\nK*"),
    ("306", d(12, 5), 1, 150000, AGC, "아고다 - 시험\n예약 번호\n1800000170"),
])
wb.save(os.path.join(out, "예약표_연동시험.xlsx"))

def plat(fname, head, rows):
    w = Workbook(); ws = w.active; ws.append(head)
    for r in rows: ws.append(r)
    w.save(os.path.join(out, fname))

plat("아고다.xlsx", ["BookingIDExternal_reference_ID", "ReferenceSellInclusive", "Customer_Name", "Total_inclusive_rate", "StayDateFrom", "StayDateTo", "Status"], [
    ["1800000101", 240000, "Tester One", 240000, "2026-11-03", "2026-11-05", "확정"],
    ["1800000102", 130000, "Minsu Kim", 130000, "2026-11-04", "2026-11-05", "확정"],
    ["1800000150", 300000, "Multi Room", 300000, "2026-11-12", "2026-11-13", "확정"],
    ["1800000103", 320000, "Rate Lines", 320000, "2026-11-20", "2026-11-23", "확정"],
    ["1800000104", 90000, "No Memo", 90000, "2026-11-25", "2026-11-26", "확정"],
    ["1800000105", 77000, "Gildong Hong", 77000, "2026-11-26", "2026-11-27", "확정"],
    ["1800000106", 66000, "K*", 66000, "2026-11-27", "2026-11-28", "확정"],
    ["1800000160", 120000, "Dec One", 120000, "2026-12-02", "2026-12-03", "확정"],
    ["1800000107", 50000, "Only Platform", 50000, "2026-11-18", "2026-11-19", "확정"],
])
plat("부킹닷컴.xlsx", ["예약 번호", "예약자", "체크인", "체크아웃", "요금", "수수료율", "수수료 금액", "예약 상태"], [
    ["4123456789", "이영희", "2026-11-05", "2026-11-06", 300000, "15%", 45000, "ok"],
    ["4123450001", "Pay Lines", "2026-11-06", "2026-11-08", 600000, "15%", 90000, "ok"],
    ["4123450002", "Month Edge", "2026-11-30", "2026-12-02", 235294, "15%", 35294, "ok"],
])
yg = [["Y%02d" % i, "2611%02d%02d10%02d" % (1 + i, 9 + i % 10, i), "", 50000 + i, "테스트%d" % i, "2026-11-%02d" % (1 + i), "", "0101111%04d" % i] for i in range(10)]
yg[0] = ["Y99", "2611071230", "", 88000, "최가짜", "2026-11-08", "", "01012345678"]
yg[1] = ["Y98", "2612011020XY", "", 260000, "박지성", "2026-12-03", "", "010-5555-6666"]
plat("여기어때.xlsx", ["파트너 예약번호", "통합예약번호", "-", "입금 예정 금액", "예약자", "입실 일시", "취소 일시", "연락처"], yg)
plat("FLAT.xlsx", ["예약ID", "브랜드명", "브랜치명", "총지불금액", "체크인", "예약상태", "휴대폰 번호"], [
    ["12345", "FLAT", "SEOCHO", 0, "2026-11-10", "확정", "010-9876-5432"],
    ["12346", "FLAT", "SEOCHO", 70000, "2026-11-14", "확정", "010-2222-3333"],
])
plat("익스피디아.xlsx", ["예약 ID", "확인 번호", "투숙객", "예약 금액", "체크인", "체크아웃", "상태"], [
    ["99000002", "C1", "Expedia Guest", 500000, "2026-11-15", "2026-11-16", "booked"],
])
print(out)
