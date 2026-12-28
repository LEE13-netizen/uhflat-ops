# OPS 주소 QR — build-sheet.js의 ADDR을 읽어 두 책 그림으로 만들고, 다시 읽어 같은 주소인지 확인한다(다르면 실패)
# pip install segno opencv-python-headless 뒤: python3 tools/guide/shots/qr.py
import re, pathlib, sys, segno, cv2, numpy as np
R = pathlib.Path(__file__).resolve().parents[3]
A = re.search(r"const ADDR = '([^']+)'", (R / 'tools/guide/build-sheet.js').read_text(encoding='utf-8')).group(1)
for d in ('홈화면', 'Home-screen-en'):
    f = R / 'docs/사용가이드/책자' / (d + '-그림') / 'qr.png'
    segno.make(A, error='m', micro=False).save(str(f), scale=16, border=3)
    got = cv2.QRCodeDetector().detectAndDecode(cv2.imdecode(np.fromfile(str(f), np.uint8), cv2.IMREAD_GRAYSCALE))[0]
    print(d, got, 'OK' if got == A else '다름'); got == A or sys.exit(1)
