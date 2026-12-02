"""스탬프 미션 QR 그림(wsc/print/qr/*.png)을 만든다.

QR 카드와 관람객 읽기자료는 이 그림을 가져다 쓰고, make_reading.js가 인쇄 파일로 만든다.

사용법: python3 wsc/tools/make_qr.py   (필요: pip install qrcode pillow)
결과: wsc/print/qr/start.png, jang.png, kepler.png, newton.png, curie.png, johnson.png
"""
import os
import qrcode

BASE = "https://153nsm.github.io/test/wsc/"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "print", "qr")

QRS = [
    ("start", BASE),
    ("jang", BASE + "?lab=jang"),
    ("kepler", BASE + "?lab=kepler"),
    ("newton", BASE + "?lab=newton"),
    ("curie", BASE + "?lab=curie"),
    ("johnson", BASE + "?lab=johnson"),
]


def save_plain_qr(name, url):
    # 여백 포함 정사각형 QR (모듈 20px)
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=20, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    qr.make_image(fill_color="black", back_color="white").save(os.path.join(OUT, name + ".png"))


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, url in QRS:
        save_plain_qr(name, url)
    print("saved", len(QRS), "QR images to", os.path.normpath(OUT))


if __name__ == "__main__":
    main()
