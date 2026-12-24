"""Python(numpy + Pillow): 가지 텍스처, 포장지 무늬, 오르골 음악을 굽는다.
사용법: python bake.py <출력 폴더>   (mp3 변환에 ffmpeg 필요)"""
import math, random, subprocess, sys, wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
random.seed(1225)


def branch():
    """전나무 가지. R=바늘잎 밝기, G=쌓인 눈, A=모양. 색은 셰이더가 입힌다."""
    S = 1024
    lum, snow, alpha = (Image.new("L", (S, S), 0) for _ in range(3))
    dl, ds, da = map(ImageDraw.Draw, (lum, snow, alpha))

    def needles(x0, y0, x1, y1, n, ln):
        ang = math.atan2(y1 - y0, x1 - x0)
        for i in range(n):
            t = (i + random.random()) / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for side in (-1, 1):
                a = ang + side * random.uniform(0.45, 1.0)
                l = ln * random.uniform(0.7, 1.15) * (1 - 0.35 * t)
                e = (x + math.cos(a) * l, y + math.sin(a) * l)
                w = random.choice((5, 6, 7))
                dl.line((x, y, *e), fill=random.randint(95, 255), width=w)
                da.line((x, y, *e), fill=255, width=w)
                if random.random() < 0.3:
                    m = (x + math.cos(a) * l * .55, y + math.sin(a) * l * .55)
                    ds.line((*m, *e), fill=random.randint(120, 230), width=w)
        for d in (dl, da):
            d.line((x0, y0, x1, y1), fill=70 if d is dl else 255, width=9)

    mid = S / 2
    twigs = []
    for i in range(15):
        t = 0.02 + i / 15 * 0.86
        x = t * S
        for side in (-1, 1):
            l = S * 0.47 * math.sin(math.pi * min(1, 0.2 + 0.8 * (1 - t))) ** 0.8 * (1 - 0.45 * t) * random.uniform(.85, 1.05)
            a = side * random.uniform(0.72, 0.9)
            twigs.append((x, mid, x + math.cos(a) * l, mid + math.sin(a) * l))
    random.shuffle(twigs)
    for q in twigs:
        needles(*q, 34, 46)
    needles(0, mid, S * .95, mid, 90, 54)
    for q in twigs + [(0, mid, S * .93, mid)] * 2:      # 가지 위에 얹힌 눈
        for _ in range(7):
            t = random.uniform(.25, 1); r = random.uniform(7, 19)
            x, y = q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t
            ds.ellipse((x - r * 1.4, y - r, x + r * 1.4, y + r), fill=255)
            da.ellipse((x - r * 1.4, y - r, x + r * 1.4, y + r), fill=255)
    snow = snow.filter(ImageFilter.GaussianBlur(3))
    la, aa = np.asarray(lum, float), np.asarray(alpha, float)
    la[aa < 8] = 150                                     # 가장자리 검은 테 방지
    rgba = np.dstack([la, np.asarray(snow, float), la * 0, aa]).astype("uint8")
    Image.fromarray(rgba).resize((512, 512), Image.LANCZOS).save(OUT / "branch.png", optimize=True)


def papers():
    """포장지 8종, 4x2 아틀라스"""
    T, K = 256, 2
    atlas = Image.new("RGB", (T * 4, T * 2))

    def star(d, x, y, r, c, n=5, inner=.42):
        d.polygon([(x + math.sin(k * math.pi / n) * r * (1 if k % 2 == 0 else inner),
                    y - math.cos(k * math.pi / n) * r * (1 if k % 2 == 0 else inner)) for k in range(2 * n)], fill=c)

    def flake(d, x, y, r, c):
        for k in range(6):
            a = k * math.pi / 3
            p = lambda s, b=0: (x + math.cos(a + b) * r * s, y + math.sin(a + b) * r * s)
            d.line((x, y, *p(1)), fill=c, width=7)
            for b in (-.38, .38):
                d.line((*p(.55), *p(.88, b)), fill=c, width=6)

    def grid(n):
        for j in range(n + 1):
            for i in range(-1, n + 1):
                yield (i + (j % 2) * .5 + .25) * T * K / n, (j + .25) * T * K / n, i + j

    base = ["#c4121f", "#0f7a3d", "#1546b8", "#d99a1c", "#f6f1e7", "#6f2aa8", "#0d8fa8", "#e2336b"]
    for q, c in enumerate(base):
        im = Image.new("RGB", (T * K, T * K), c); d = ImageDraw.Draw(im)
        W = T * K
        if q == 0:
            for x, y, _ in grid(5): d.ellipse((x - 17, y - 17, x + 17, y + 17), fill="#fff3e2")
        if q == 1:
            for i in range(-8, 16): d.polygon([(i * 64, 0), (i * 64 + 26, 0), (i * 64 + 26 + W // 2, W), (i * 64 + W // 2, W)], fill="#f0d27a")
        if q == 2:
            for x, y, _ in grid(3): flake(d, x, y, 60, "#e4f1ff")
        if q == 3:
            for x, y, _ in grid(4): star(d, x, y, 40, "#fff2c0")
        if q == 4:
            for i in range(-8, 16):
                d.polygon([(i * 84, 0), (i * 84 + 38, 0), (i * 84 + 38 - W // 2, W), (i * 84 - W // 2, W)], fill="#d21626")
        if q == 5:
            for x, y, _ in grid(4):
                for s in range(3): d.polygon([(x, y - 48 + s * 20), (x - 17 - s * 7, y - 10 + s * 20), (x + 17 + s * 7, y - 10 + s * 20)], fill="#f4c94a")
        if q == 6:
            for x, y, _ in grid(4): star(d, x, y, 42, "#ecfbff", 4, .3)
        if q == 7:
            for i in range(8):
                d.rectangle((i * 64, 0, i * 64 + 14, W), fill="#ffd9e4"); d.rectangle((0, i * 64 + 26, W, i * 64 + 40), fill="#a5123f")
        atlas.paste(im.resize((T, T), Image.LANCZOS), (q % 4 * T, q // 4 * T))
    atlas.save(OUT / "papers.png", optimize=True)


def music():
    """저작권이 끝난 캐럴 두 곡(징글벨, 고요한 밤)을 오르골 소리로 합성"""
    SR = 32000
    P = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
    f = lambda n: 440 * 2 ** ((P[n[:-1]] + 12 * (int(n[-1]) + 1) - 69) / 12)
    jb = ("E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 "
          "E5 1 D5 1 D5 1 E5 1 D5 2 G5 2 E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 "
          "F5 1 E5 1 E5 1 E5 .5 E5 .5 G5 1 G5 1 F5 1 D5 1 C5 4").split()
    jc = "C C C C F C D7 G C C C C F C G C".split()
    sn = ("G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 B4 3 C5 2 C5 1 G4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 "
          "G4 1.5 A4 .5 G4 1 E4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 F5 1.5 D5 .5 B4 1 C5 3 E5 3 "
          "C5 1 G4 1 E4 1 G4 1.5 F4 .5 D4 1 C4 6").split()
    sc = "C C C C G G C C F F C C F F C C G G C C C G C C".split()
    ch = {"C": "C3 E3 G3 C4", "F": "F3 A3 C4 F4", "G": "G2 D3 G3 B3", "D7": "D3 F#3 A3 C4"}
    b1, b2 = 60 / 176, 60 / 104
    L1, L2 = len(jc) * 4 * b1, len(sc) * 3 * b2
    total = L1 + 1.2 + L2 + 1.6
    buf = np.zeros(int((total + 4) * SR))

    def note(t, hz, dur, amp):
        n = int(min(3.2, dur) * SR); k = np.arange(n) / SR
        s = sum(a * np.sin(2 * np.pi * hz * m * k) * np.exp(-k * d)
                for m, a, d in ((1, 1, 1.9), (2, .35, 3), (3.01, .22, 5), (5.4, .12, 11), (8.9, .05, 20)))
        s *= np.minimum(1, k / .002) * np.minimum(1, (k[-1] - k) / .05)
        i = int(t * SR); buf[i:i + n] += s * amp

    def tune(seq, chords, beat, per, t0, octave):
        t = t0
        for n, l in zip(seq[::2], seq[1::2]):
            note(t, f(n) * octave, 3.2, .3); note(t, f(n) * octave * 2, 1.6, .07); t += float(l) * beat
        for i, c in enumerate(chords):
            ns = ch[c].split(); at = t0 + i * per * beat
            for j in range(per): note(at + j * beat, f(ns[[0, 2, 1, 3][j % 4]]) * 2 , 2, .1)
            note(at, f(ns[0]), 3, .16)

    tune(jb, jc, b1, 4, .05, 1)
    rng = np.random.default_rng(7)
    for i in range(len(jc) * 4):                         # 썰매 방울
        n = int(.12 * SR); k = np.arange(n) / SR
        s = np.diff(rng.standard_normal(n + 1)) * np.exp(-k * 38) * (.05 if i % 2 else .028)
        a = int((.05 + i * b1) * SR); buf[a:a + n] += s
    tune(sn, sc, b2, 3, L1 + 1.2, 2)
    wet = buf.copy()
    for d, g in ((.031, .3), (.047, .26), (.071, .22), (.113, .17), (.173, .12), (.251, .08)):   # 잔향
        k = int(d * SR); wet[k:] += buf[:-k] * g
    wet[: int(4 * SR)] += wet[int(total * SR):][: int(4 * SR)]
    wet = wet[: int(total * SR)]; wet *= .85 / np.abs(wet).max()
    with wave.open(str(OUT / "music.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((wet * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(OUT / "music.wav"), "-b:a", "72k", str(OUT / "music.mp3")], check=True)
    (OUT / "music.wav").unlink()
    print(f"music {total:.1f}s")


branch(); papers(); music()
