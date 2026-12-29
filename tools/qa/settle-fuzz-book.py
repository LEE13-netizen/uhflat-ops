# 정산 무작위 시험(597) — 지어낸 예약표(JSON, 표준 입력)를 진짜 xlsx(칸 색 · 메모 · 병합 · 날짜)로. 사용: python3 settle-fuzz-book.py <나갈 파일>
import sys, json, datetime as dt
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import PatternFill
b = json.load(sys.stdin); start = dt.date.fromisoformat(b["start"]); wb = Workbook(); wb.remove(wb.active); C0 = 11
def tab(name, cells, misc, base):
    ws = wb.create_sheet(name); ws.cell(4, 4, "호수"); ws.cell(4, 2, "객실명"); rooms = sorted(set(base + [c[0] for c in cells])); col = lambda d: C0 + (dt.date.fromisoformat(d) - start).days
    for i in range(b["days"]):
        x = ws.cell(4, C0 + i, dt.datetime.combine(start + dt.timedelta(i), dt.time())); x.number_format = "m/d"
    row = {no: 6 + i for i, no in enumerate(rooms)}
    for no in rooms: ws.cell(row[no], 4, no)
    for no, d, n, amt, color, memo in cells:
        x = ws.cell(row[no], col(d), amt)
        if color: x.fill = PatternFill("solid", fgColor="FF" + color)
        if memo: x.comment = Comment(memo, "t")
        if n > 1: ws.merge_cells(start_row=row[no], start_column=col(d), end_row=row[no], end_column=col(d) + n - 1)
    ms = 6 + len(rooms) + 1; ws.cell(ms, 2, "[기타 결제 내역]"); ws.cell(ms, 3, "매출 반영")
    for d, a in misc: ws.cell(ms, col(d), a).comment = Comment("시험 결제", "t")
    ws.cell(ms + 3, 3, "매출 미반영")
y = b["start"][:4]; tab(y + "(본관)", b["main"], b["misc"]["main"], [501, 502, 503, 504]); tab(y + "(신관)", b["annex"], b["misc"]["annex"], [301, 302]); wb.save(sys.argv[1])
