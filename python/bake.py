"""Python(numpy + Pillow): 가지 텍스처, 포장지 무늬, 오르골 음악을 굽는다.
사용법: python bake.py <출력 폴더>   (mp3 변환에 ffmpeg 필요)"""
import math, random, subprocess, sys, wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
random.seed(1225)


def branch():
    """전나무 가지. R=바늘잎 밝기, G=쌓인 눈, B=눈의 굴곡, A=모양. 색은 셰이더가 입힌다."""
    S = 2048
    lum, snow, alpha = (Image.new("L", (S, S), 0) for _ in range(3))
    dl, ds, da = map(ImageDraw.Draw, (lum, snow, alpha))

    def needle(x, y, a, l, w, v):
        """밑동이 굵고 끝이 뾰족한 바늘잎. 끝으로 갈수록 밝다"""
        c, s = math.cos(a), math.sin(a); n = (-s * w / 2, c * w / 2)
        da.polygon([(x + n[0], y + n[1]), (x + c * l * .8 + n[0] * .8, y + s * l * .8 + n[1] * .8), (x + c * l, y + s * l), (x + c * l * .8 - n[0] * .8, y + s * l * .8 - n[1] * .8), (x - n[0], y - n[1])], fill=255)
        for k in range(4):
            p, q = k / 4, (k + 1.15) / 4
            dl.line((x + c * l * p, y + s * l * p, x + c * l * q, y + s * l * q), fill=int(v * (.5 + .5 * q)), width=max(3, int(w + 2)))
        dl.line((x - n[0] * .4, y - n[1] * .4, x + c * l * .9, y + s * l * .9), fill=min(255, int(v * 1.25)), width=2)  # 잎맥의 빛

    def twig(x0, y0, x1, y1, n, ln):
        ang = math.atan2(y1 - y0, x1 - x0)
        for d, w in ((da, 13), (dl, 13)):
            d.line((x0, y0, x1, y1), fill=255 if d is da else 58, width=w)
        order = [(i, side) for i in range(n) for side in (-1, 1, 0)]
        random.shuffle(order)
        for i, side in order:
            t = (i + random.random()) / n
            a = ang + (side * random.uniform(.38, .95) if side else random.uniform(-.3, .3))
            needle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, a, ln * random.uniform(.7, 1.15) * (1 - .35 * t), random.uniform(6, 9), random.randint(80, 225))
        needle(x1, y1, ang, ln * .8, 8, 230)

    mid, twigs = S / 2, []
    for i in range(17):
        t = .02 + i / 17 * .88
        for side in (-1, 1):
            l = S * .43 * math.sin(math.pi * (.13 + .83 * t)) ** .85 * (1 - .28 * t) * random.uniform(.8, 1.08)
            a = side * random.uniform(.68, .92)
            twigs.append((t * S, mid, t * S + math.cos(a) * l, mid + math.sin(a) * l))
    random.shuffle(twigs)
    for q in twigs:
        twig(*q, 44, 84)
        for t in (.45, .68):                             # 잔가지
            L = math.hypot(q[2] - q[0], q[3] - q[1]) * .3; a = math.atan2(q[3] - q[1], q[2] - q[0]); x, y = q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t
            for s in (-1, 1): twig(x, y, x + math.cos(a + s * .75) * L, y + math.sin(a + s * .75) * L, 14, 66)
    twig(0, mid, S * .95, mid, 110, 96)
    for q in twigs + [(0, mid, S * .93, mid)] * 2:       # 가지를 따라 소복이 얹힌 눈: 작은 덩이가 모여 불규칙한 띠가 된다
        at, reach, L = random.uniform(.2, .5), random.uniform(.3, .55), math.hypot(q[2] - q[0], q[3] - q[1])
        nx, ny = -(q[3] - q[1]) / L, (q[2] - q[0]) / L
        for _ in range(int(L / 7)):
            u = random.random(); t = min(1, at + u * reach); k = math.sin(math.pi * min(.98, max(.04, u))) ** .6
            o = random.gauss(0, 13) * k; r = random.uniform(5, 17) * (.4 + .6 * k)
            x, y = q[0] + (q[2] - q[0]) * t + nx * o, q[1] + (q[3] - q[1]) * t + ny * o
            for d in (ds, da): d.ellipse((x - r * 1.25, y - r, x + r * 1.25, y + r), fill=255)
    height = np.asarray(snow.filter(ImageFilter.GaussianBlur(11)), float) + .5 * np.asarray(snow.filter(ImageFilter.GaussianBlur(4)), float)
    shade = np.clip(150 + (np.roll(height, 5, 0) - np.roll(height, -5, 0)) * -1.5 + (height - 230) * .35, 40, 255)
    snow = snow.filter(ImageFilter.GaussianBlur(3))
    la, aa = np.asarray(lum, float).copy(), np.asarray(alpha, float)
    la[aa < 8] = 130                                     # 가장자리 검은 테 방지
    rgba = np.dstack([la, np.asarray(snow, float), shade, aa]).astype("uint8")
    Image.fromarray(rgba).resize((1024, 1024), Image.LANCZOS).save(OUT / "branch.webp", quality=88, method=5, exact=True)


def papers():
    """포장지 8종, 4x2 아틀라스"""
    T, K = 512, 1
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
    atlas.save(OUT / "papers.webp", quality=90, method=5)


def music():
    """전통 캐럴 We Wish You a Merry Christmas를 오르골, 종, 썰매 방울 소리로 합성"""
    SR, beat = 32000, 60 / 162
    P = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
    f = lambda n: 440 * 2 ** ((P[n[:-1]] + 12 * (int(n[-1]) + 1) - 69) / 12)
    # 세 박자, 사장조. 두 도막 모두 여린내기 한 박으로 시작한다
    wish = ("D4 1 G4 1 G4 .5 A4 .5 G4 .5 F#4 .5 E4 1 E4 1 E4 1 A4 1 A4 .5 B4 .5 A4 .5 G4 .5 F#4 1 D4 1 D4 1 "
            "B4 1 B4 .5 C5 .5 B4 .5 A4 .5 G4 1 E4 1 D4 .5 D4 .5 E4 1 A4 1 F#4 1 G4 2").split()
    tidings = ("D4 1 G4 1 G4 1 G4 1 F#4 2 F#4 1 G4 1 F#4 1 E4 1 D4 2 A4 1 B4 1 A4 1 G4 1 D5 1 D4 1 D4 .5 D4 .5 E4 1 A4 1 F#4 1 G4 2").split()
    ch = {"G": "G2 B3 D4", "C": "C3 C4 E4", "A7": "A2 C#4 G4", "D": "D3 A3 F#4", "B7": "B2 A3 D#4", "Em": "E3 B3 G4", "Am": "A2 C4 E4"}
    wc, tc = "G C A7 D B7 Em Am G".split(), "G D A7 D G G Am G".split()
    song = [(wish, wc, 1), (tidings, tc, 1), (wish, wc, 2), (tidings, tc, 1), (wish, wc, 2)]
    for seq, chords, _ in song: assert sum(map(float, seq[1::2])) == len(chords) * 3
    total = sum(len(c) * 3 for _, c, _ in song) * beat
    buf = np.zeros(int((total + 4) * SR))

    def note(t, hz, dur, amp, kind="box"):
        n = int(min(3.2, dur) * SR); k = np.arange(n) / SR
        parts = {"box": ((1, 1, 1.9), (2, .35, 3), (3.01, .22, 5), (5.4, .12, 11), (8.9, .05, 20)),
                 "bell": ((1, 1, 1.3), (2.0, .6, 1.8), (2.76, .35, 3), (5.4, .16, 6)),
                 "pluck": ((1, 1, 3.2), (2, .5, 5), (3, .28, 7), (4, .12, 10))}[kind]
        s = sum(a * np.sin(2 * np.pi * hz * m * k) * np.exp(-k * d) for m, a, d in parts)
        s *= np.minimum(1, k / .002) * np.minimum(1, (k[-1] - k) / .05)
        i = int(t * SR); buf[i:i + n] += s * amp

    t0 = 0.0
    for seq, chords, voices in song:
        t = t0
        for n, l in zip(seq[::2], seq[1::2]):
            note(t, f(n) * 2, 2.4, .30); note(t, f(n), 1.6, .13, "pluck")
            if voices == 2: note(t, f(n) * 4, 1.8, .06, "bell")
            t += float(l) * beat
        for i, c in enumerate(chords):                   # 쿵짝짝 반주. 마지막 마디의 셋째 박은 다음 도막의 여린내기
            low, *high = ch[c].split(); at = t0 + (1 + i * 3) * beat
            note(at, f(low), 1.6, .24, "pluck")
            for j in (1, 2):
                if i == 6 and j == 2: low, *high = ch["D"].split(); note(at + 2 * beat, f(low), 1, .2, "pluck")
                if i == 7 and j == 2: continue
                for h in high: note(at + j * beat, f(h), .8, .075, "pluck")
        t0 = t
    rng = np.random.default_rng(7)
    for i in range(int(round(total / beat)) * 2):        # 썰매 방울
        n = int(.12 * SR); k = np.arange(n) / SR
        s = np.diff(rng.standard_normal(n + 1)) * np.exp(-k * 38) * (.045 if i % 6 == 2 else .024 if i % 2 == 0 else .012)
        a = int(i * beat / 2 * SR); buf[a:a + n] += s
    wet = buf.copy()
    for d, g in ((.031, .3), (.047, .26), (.071, .22), (.113, .17), (.173, .12), (.251, .08)):   # 잔향
        k = int(d * SR); wet[k:] += buf[:-k] * g
    end = int(total * SR); tail = wet[end:]; wet = wet[:end]; wet[: len(tail)] += tail   # 끝의 울림을 앞에 포개어 끊김 없이 되풀이한다
    wet *= .85 / np.abs(wet).max()
    with wave.open(str(OUT / "music.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((wet * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(OUT / "music.wav"), "-b:a", "88k", str(OUT / "music.mp3")], check=True)
    (OUT / "music.wav").unlink()
    print(f"music {total:.1f}s")


if __name__ == "__main__":
    only = sys.argv[2:] or ["branch", "papers", "music"]
    for name in only: globals()[name]()
