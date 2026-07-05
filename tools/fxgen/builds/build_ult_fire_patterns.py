"""build_ult_fire_patterns.py - fire 大技の作り直し・4案(方向決め用).
共通の演出軸: 画面フラッシュ・多段 / 破片・粒子を大量 / 上空からの落下感。
S=128, NF=16, block=1。out/ に ult_fireA..D の sheet/frames/gif を出す。
方向確定後、選ばれた案のスタイルで全6属性を作る。"""
import sys, math, random, os
sys.path.insert(0, 'scripts')
from fxgen import Canvas, build, load_palette

S = 128; CX = 64; GY = 84; NF = 16; BLOCK = 2   # block=2: ドットを粗く(2px)
SMOKE_L = (106, 96, 104, 255); SMOKE_D = (58, 52, 60, 255)
ROCK_L = (107, 90, 84, 255); ROCK_M = (78, 64, 58, 255); ROCK_D = (46, 38, 34, 255)
PAL = [tuple(c) for c in load_palette('fire')] + [SMOKE_L, SMOKE_D, ROCK_L, ROCK_M, ROCK_D]
# idx: 1白 2淡黄 3金 4橙 5赤橙 6暗赤 7栗 8煙明 9煙暗 10岩明 11岩中 12岩暗
FIRE = [6, 5, 4, 3, 2, 1]           # cool->hot ramp
SMOKE = [9, 8, 7, 4]


def fire_licks(c, cx, cy, big, p, f, rise=0):
    for k in range(13):
        ang = -math.pi + k * (math.pi / 12); vert = 0.4 + 0.6 * abs(math.sin(ang))
        L = big * (0.7 - 0.18 * p) * vert
        bx = cx + math.cos(ang) * big * 0.32; by = cy + math.sin(ang) * big * 0.32 - rise
        c.tongue(int(bx), int(by), ang, big * 0.28, L, 4, 5, wob=k + f)
        c.tongue(int(bx), int(by), ang, big * 0.28, L * 0.8, 3, 3, wob=k + f)


def hotcore(c, cx, cy, big):
    hx = cx - int(big * 0.14); hy = cy - int(big * 0.16)
    c.disk(hx, hy, max(3, int(big * 0.2)), 2); c.disk(hx, hy, max(1, int(big * 0.1)), 1)


# ============ A: メテオストライク(単発直撃) ============
def A(f):
    c = Canvas(S)
    if f <= 4:  # 落下(5フレーム・長い尾)
        t = f / 5.0
        x = int(120 - 58 * t); y = int(2 + 74 * t); r = int(6 + t * 6)
        ang = math.atan2(74, -58)
        c.tongue(x, y, ang + math.pi, r, int(38 - f * 3), r + 3, 5, wob=f, wamp=2.8)
        c.tongue(x, y, ang + math.pi, int(r * 0.7), int(26 - f * 2), r, 3, wob=f + 2, wamp=1.6)
        random.seed(f)
        for _ in range(9):
            c.disk(x + random.randint(-6, 16), y - random.randint(6, 34), 1, random.choice([2, 3, 4, 5]))
        c.halo(x, y, r, int(r * 1.7), 5)
        c.orb(x, y, r, FIRE, ox=-int(r * 0.3), oy=-int(r * 0.3))
        c.chunk(x + 1, y + 1, max(2, r // 3), 12, 11)
        return c
    if f == 5:  # 特大フラッシュ(画面フラッシュ)
        c.halo(CX, GY - 6, 30, 74, 3)
        c.odither(CX, GY - 10, 62, 46, 2, dens=0.6, falloff=True)
        for k in range(22):
            c.tongue(CX, GY - 6, k * (2 * math.pi / 22), 10, 46, 4, 2, wob=k)
        c.disk(CX, GY - 6, 34, 2); c.disk(CX, GY - 6, 22, 1)
        return c
    if f <= 11:  # 巨大火球 + 衝撃波 + 大量破片
        p = (f - 6) / 5.0; pe = 1 - (1 - p) ** 2
        big = int(38 + pe * 22); cy = GY - int(big * 0.5); rise = pe * 6
        c.halo(CX, cy, big * 0.95, big * 1.25, 5)
        c.billow(CX, cy, big, FIRE, phase=f, lobes=9, rise=rise, spread=0.6, seed=3)
        fire_licks(c, CX, cy, big, p, f, rise)
        random.seed(f)
        for _ in range(4):
            px = CX + random.randint(-big // 2, big // 2); py = cy - int(big * 0.6) - random.randint(0, 12)
            c.orb(px, py, random.randint(3, 6), [5, 4, 3, 2], ox=-2, oy=-2)
        hotcore(c, CX, cy, big)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(50 + pe * 36), int(14 + pe * 9), 4, 5)
        c.ell_ring(CX, GY, int(32 + pe * 20), int(9 + pe * 6), 3, 4)
        c.scatter(CX, GY - 8, f - 5, 34, [2, 3, 4], seed=7, spread=2.8, rise=0.6, size_seq=[1, 1, 2])
        c.scatter(CX, GY - 6, f - 5, 14, [10, 11, 12], seed=11, spread=2.6, edge=12, gravity=1.3, size_seq=[1, 2, 2])
        return c
    # 煙上昇 + 落ちる残り火
    step = f - 11
    c.billow(CX, GY - 14 - step * 4, max(8, 20 - step * 3), SMOKE, phase=f, lobes=7, rise=step * 3, spread=0.72, seed=3, squash=0.6)
    c.scatter(CX, GY - 10, step + 2, 26, [2, 3, 4], seed=7, spread=2.9, rise=1.4)
    c.scatter(CX, GY - 4, step + 3, 10, [10, 11, 12], seed=11, spread=2.2, edge=12, gravity=1.6)
    c.b[GY + 3:, :] = 0
    return c


# ============ B: メテオシャワー(多段連撃) ============
METEORS = [(0, 30), (1, 96), (2, 52), (3, 78), (5, 40), (6, 88), (7, 64)]  # (start_f, target_x)

def B(f):
    c = Canvas(S)
    for mi, (t0, tx) in enumerate(METEORS):
        lf = f - t0
        if lf < 0 or lf > 8:
            continue
        big_hit = (tx == 64)
        if lf <= 3:  # 降下
            t = lf / 3.0
            sx = tx + 22; x = int(sx + (tx - sx) * t); y = int(2 + (GY - 6) * t); r = 4 + (2 if big_hit else 0)
            ang = math.atan2(GY - 6 - 2, tx - sx)
            c.tongue(x, y, ang + math.pi, r, 20 - lf * 3, r + 1, 5, wob=mi + f, wamp=2.2)
            c.orb(x, y, r, FIRE, ox=-1, oy=-2); c.chunk(x, y, 1, 12, 11)
            random.seed(mi + f)
            for _ in range(3):
                c.disk(x + random.randint(-3, 8), y - random.randint(4, 16), 1, random.choice([3, 4, 5]))
        else:  # 着弾バースト
            p = (lf - 4) / 4.0; pe = 1 - (1 - p) ** 2
            big = int((16 if big_hit else 10) + pe * (16 if big_hit else 10)); cy = GY - int(big * 0.45)
            if lf == 4:
                c.disk(tx, cy, int(big * 0.7), 2); c.disk(tx, cy, int(big * 0.4), 1)
            c.billow(tx, cy, big, FIRE, phase=f + mi, lobes=5, rise=pe * 3, spread=0.55, seed=mi + 1)
            hotcore(c, tx, cy, big)
            c.ell_ring(tx, GY, int((16 if big_hit else 10) + pe * 14), int(5 + pe * 3), 3, 5)
            c.scatter(tx, GY - 4, lf - 4, 14 if big_hit else 9, [2, 3, 4], seed=mi * 3, spread=2.6, rise=0.5, size_seq=[1, 1, 2])
            c.scatter(tx, GY - 3, lf - 4, 6, [10, 11, 12], seed=mi * 5, edge=12, spread=2.2, gravity=1.3)
    c.b[GY + 3:, :] = 0
    if f >= 13:  # 余韻の煙
        step = f - 13
        for sx in (40, 64, 88):
            c.billow(sx, GY - 12 - step * 3, max(6, 14 - step * 3), SMOKE, phase=f + sx, lobes=5, rise=step * 3, spread=0.7, seed=sx, squash=0.6)
        c.b[GY + 3:, :] = 0
    return c


# ============ C: 火柱噴火(縦スケール) ============
def C(f):
    c = Canvas(S)
    if f <= 2:  # 予兆: 地割れが光る + 火の粉上昇
        t = f / 3.0
        for a in (-2.5, -2.0, -1.57, -1.1, -0.6):
            c.line(CX, GY, int(CX + math.cos(a) * (34 * t + 6)), int(GY + math.sin(a) * (9 * t + 2)), 1, 4)
        c.ell_ring(CX, GY, int(18 + t * 12), int(6 + t * 3), 3, 5)
        random.seed(f)
        for _ in range(6 + f * 4):
            c.disk(CX + random.randint(-26, 26), GY - random.randint(0, int(10 + t * 22)), 1, random.choice([3, 4, 5]))
        return c
    if f == 3:  # 噴火の基部フラッシュ
        c.halo(CX, GY - 4, 20, 46, 3)
        for k in range(16):
            c.tongue(CX, GY - 4, k * (2 * math.pi / 16), 8, 28, 4, 2, wob=k)
        c.disk(CX, GY - 6, 24, 2); c.disk(CX, GY - 6, 14, 1)
        return c
    if f <= 11:  # 立ち上る特大火柱
        p = (f - 4) / 7.0; pe = 1 - (1 - p) ** 2
        H = int(22 + pe * 64); nseg = max(1, H // 13)
        for s in range(nseg):                                   # 縦に billow を積んで沸き立つ火柱
            sy = GY - 6 - s * 13
            w = int(22 - s * 2 + 4 * math.sin(f * 0.6 + s))
            c.billow(CX, sy, max(7, w), FIRE, phase=f + s * 2, lobes=5, rise=0, spread=0.5, seed=s + 2, squash=0.7)
        top = GY - H
        for k in range(7):                                      # 天辺の舌炎
            ang = -math.pi / 2 + (k - 3) * 0.4
            c.tongue(CX, top + 6, ang, 6, 18 * (0.6 + 0.4 * pe), 4, 5, wob=k + f)
        c.scatter(CX, GY - 10, f - 4, 24, [2, 3, 4], seed=7, spread=1.9, v=(8, 8), rise=2.6, size_seq=[1, 1, 2])  # 噴き上げ火の粉
        c.scatter(CX, GY - 8, f - 4, 10, [10, 11, 12], seed=11, edge=12, spread=1.6, v=(7, 7), rise=2.0, gravity=0.6)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(30 + pe * 16), int(9 + pe * 4), 3, 4)
        hotcore(c, CX, GY - 10, 24)
        return c
    # 崩れて煙
    step = f - 11
    c.billow(CX, GY - 22 - step * 5, max(8, 22 - step * 4), SMOKE, phase=f, lobes=7, rise=step * 4, spread=0.7, seed=3, squash=0.6)
    c.scatter(CX, GY - 12, step + 2, 20, [2, 3, 4], seed=7, spread=2.4, rise=1.4)
    c.b[GY + 3:, :] = 0
    return c


# ============ D: 火球降下→新星爆発 ============
def D(f):
    c = Canvas(S)
    ncy = GY - 18
    if f <= 5:  # 火球がゆっくり降下(6フレーム・尾を引く回転火球)
        t = f / 5.0
        x = int(CX + 14 * (1 - t)); y = int(4 + (ncy - 4) * t); r = int(7 + t * 5)   # 右上→左下へ落下
        c.tongue(x, y, -math.pi / 2 + 0.25, r, int(32 - f * 3), r + 2, 5, wob=f, wamp=2.6)   # 尾は右上へ(左右反転)
        c.tongue(x, y, -math.pi / 2 + 0.25, int(r * 0.7), int(22 - f * 2), r, 3, wob=f + 2, wamp=1.6)
        random.seed(f)
        for _ in range(8):
            c.disk(x + random.randint(-7, 9), y - random.randint(6, 32), 1, random.choice([2, 3, 4, 5]))
        c.halo(x, y, r, int(r * 1.7), 5)
        c.billow(x, y, r, FIRE, phase=f, lobes=6, rise=0, spread=0.5, seed=3)                # 沸き立つ火球
        c.chunk(x, y + 1, max(2, r // 3), 12, 11)                                            # 岩芯
        hotcore(c, x, y, r)
        return c
    if f == 6:  # ノヴァ閃光(ほぼ全画面)
        c.halo(CX, ncy, 20, 84, 3)
        c.odither(CX, ncy, 66, 54, 2, dens=0.58, falloff=True)
        for k in range(26):
            c.tongue(CX, ncy, k * (2 * math.pi / 26), 12, 56, 4, 2, wob=k)
        c.disk(CX, ncy, 40, 2); c.disk(CX, ncy, 26, 1)
        return c
    if f <= 12:  # 膨張ノヴァ: 明環拡大 + 中央火球 + 放射破片
        p = (f - 7) / 5.0; pe = 1 - (1 - p) ** 2
        R = int(18 + pe * 48)
        c.ring(CX, ncy, R, 3, 2); c.ring(CX, ncy, max(2, R - 3), 2, 3)        # 拡大する明環
        c.halo(CX, ncy, R * 0.5, R * 0.92, 5)
        big = int(30 - p * 10)
        c.billow(CX, ncy, max(8, big), FIRE, phase=f, lobes=8, rise=0, spread=0.6, seed=3)
        c.scatter(CX, ncy, f - 6, 42, [2, 3, 4], seed=7, spread=3.1, gravity=0.3, v=(9, 9), size_seq=[2, 1, 1])  # 放射破片(大量)
        c.scatter(CX, ncy, f - 6, 16, [10, 11, 12], seed=11, edge=12, spread=3.0, gravity=0.6, v=(8, 8))
        c.disk(CX, ncy, max(3, int(big * 0.3)), 1)
        return c
    # 霧散
    step = f - 12
    c.billow(CX, ncy - step * 3, max(6, 16 - step * 3), SMOKE, phase=f, lobes=6, rise=step * 3, spread=0.7, seed=3, squash=0.6)
    c.scatter(CX, ncy, step + 3, 24, [2, 3, 4], seed=7, spread=3.0, rise=0.6)
    return c


PATTERNS = [('A', A), ('B', B), ('C', C), ('D', D)]

if __name__ == '__main__':
    for name, fn in PATTERNS:
        build('ult_fire' + name, fn, PAL, S=S, nf=NF, block=BLOCK, outdir='out', gif_ms=115)
        print('built ult_fire' + name)
