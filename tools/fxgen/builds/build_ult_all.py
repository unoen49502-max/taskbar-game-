"""build_ult_all.py - 大技の作り直し・残り5属性(ice/thunder/dark/holy/neutral).
fire と同じ品質基準・演出軸(落下→フラッシュ→多段爆発→大量破片)。
2系統を出力: メテオ系(meteor=降下→単発大爆発) と 連撃系(combo=多数を時間差で降らせる多段ヒット)。
S=128, NF=16, block=2(粗2px)。out/ に ult_<el>_meteor / ult_<el>_combo。既定で assets/effects へ emit。
使い方: `python builds/build_ult_all.py [属性...] [--no-emit]` (属性省略で全5属性)。
"""
import sys, math, random, os
sys.path.insert(0, 'scripts')
from fxgen import Canvas, build, load_palette

S = 128; CX = 64; GY = 84; NF = 16; BLOCK = 2
SMOKE_L = (106, 96, 104, 255); SMOKE_D = (58, 52, 60, 255)
ROCK_L = (107, 90, 84, 255); ROCK_M = (78, 64, 58, 255); ROCK_D = (46, 38, 34, 255)


def ext(pal, extra):
    return [tuple(c) for c in pal] + [tuple(c) for c in extra]

NEUTRAL_PAL = [
    (0, 0, 0, 0), (255, 255, 255, 255), (255, 246, 214, 255), (247, 208, 120, 255),
    ROCK_L, ROCK_M, ROCK_D, SMOKE_L, SMOKE_D, (34, 28, 26, 255),
]


# ---- shared bits ----
def bolt(c, x0, y0, x1, y1, seg, val, seed, spread=3, r=1):
    random.seed(seed); x, y = x0, y0; n = max(1, seg)
    for i in range(n):
        tx = x0 + (x1 - x0) * (i + 1) / n + random.randint(-spread, spread)
        ty = y0 + (y1 - y0) * (i + 1) / n
        c.line(int(x), int(y), int(tx), int(ty), r, val); x, y = tx, ty


def glowbolt(c, x0, y0, x1, y1, seg, seed, spread=3, dim=4, hot=1):
    bolt(c, x0, y0, x1, y1, seg, dim, seed, spread, r=2)
    bolt(c, x0, y0, x1, y1, seg, hot, seed, spread, r=1)


def flash_star(c, cx, cy, R, spikes, tcol, hi=1, mid=2, halo_c=3, n=24):
    c.halo(cx, cy, R * 0.4, R, halo_c)
    for k in range(n):
        c.tongue(cx, cy, k * (2 * math.pi / n), 10, spikes, tcol, mid, wob=k)
    c.disk(cx, cy, int(R * 0.55), mid); c.disk(cx, cy, int(R * 0.33), hi)


def clean_bolt(c, x0, y0, x1, y1, segs, seed, jitter=8, glow=4, core=1, branches=0):
    """整った稲妻: 端で揺れが収束するジグザグ。太い青グロー + 細い白コアの2パス。"""
    random.seed(seed)
    pts = [(x0, y0)]
    for i in range(1, segs):
        t = i / segs
        taper = 1 - abs(2 * t - 1)                       # 端で0・中央で最大=綺麗な弧
        mx = x0 + (x1 - x0) * t + random.uniform(-jitter, jitter) * taper
        my = y0 + (y1 - y0) * t
        pts.append((mx, my))
    pts.append((x1, y1))
    for r, val in ((1, glow), (0, core)):               # グロー(太)→コア(細)
        for i in range(len(pts) - 1):
            c.line(int(pts[i][0]), int(pts[i][1]), int(pts[i + 1][0]), int(pts[i + 1][1]), r, val)
    for b in range(branches):                            # 上品な枝(先細り・短い)
        j = 1 + (b * (len(pts) - 2)) // max(1, branches)
        bx, by = pts[min(j, len(pts) - 1)]
        random.seed(seed * 13 + b)
        ang = random.uniform(-1.1, 1.1) + (math.pi / 2)
        ex = bx + math.cos(ang) * random.uniform(10, 20); ey = by + abs(math.sin(ang)) * random.uniform(8, 16)
        clean_bolt(c, int(bx), int(by), int(ex), int(ey), 3, seed * 17 + b, jitter=4, glow=glow, core=core)


def light_sword(c, x, tipY, length, bright=1, mid=2, guard=3):
    """下向きの光の剣(刃+鍔+柄)。tipY=切っ先の y、length=全長。"""
    topY = max(0, tipY - length)
    c.line(x, topY + 3, x, tipY, 1, mid)                 # 刃(太・淡)
    c.line(x, topY + 3, x, tipY, 0, bright)              # 芯(白)
    c.disk(x, tipY, 0, bright)                           # 切っ先
    c.line(x - 4, topY + 3, x + 4, topY + 3, 0, guard)   # 鍔
    c.line(x, topY, x, topY + 3, 0, mid); c.disk(x, topY, 1, guard)  # 柄・柄頭


# ============================================================ ICE
def ice_D(f):  # C型: 氷塊が地面から生成・せり上がる(落下しない)
    c = Canvas(S)
    if f <= 2:  # 予兆: 地面に霜が広がる + 冷気立ち上る + ヒビ
        t = f / 3.0
        c.ell_ring(CX, GY, int(20 + t * 16), int(6 + t * 4), 3, 4)
        c.odither(CX, GY - 4, int(20 + t * 10), int(8 + t * 3), 4, dens=0.4, falloff=True)
        for a in (-2.6, -2.0, -1.57, -1.1, -0.5):
            c.line(CX, GY, int(CX + math.cos(a) * (28 * t + 6)), int(GY + math.sin(a) * (8 * t + 2)), 1, 5)
        random.seed(f)
        for _ in range(5 + f * 4):
            c.disk(CX + random.randint(-30, 30), GY - random.randint(0, int(8 + t * 20)), 1, random.choice([2, 3]))
        return c
    if f == 3:  # 噴出の基部フラッシュ(冷)
        flash_star(c, CX, GY - 4, 42, 32, 3, hi=1, mid=2, halo_c=3, n=22)
        return c
    if f <= 12:  # 氷塊＋鋭い氷柱が下からせり上がる。波紋(地面リング)は先に=氷の後ろへ。コントラスト控えめ
        p = (f - 4) / 7.0; pe = 1 - (1 - p) ** 2; gp = min(1, p * 1.4)
        c.ell_ring(CX, GY, int(42 + pe * 20), int(12 + pe * 5), 5, 6)   # 波紋(背面)・中間トーン
        random.seed(2)                                       # 足元の氷塊(角ばったブロック)・白を抑えめ
        for bx, bs in [(CX - 30, 5), (CX - 16, 7), (CX - 1, 8), (CX + 14, 7), (CX + 28, 6), (CX + 40, 4)]:
            by = GY - int(bs * 1.6 * gp)
            c.chunk(bx, by, int(bs * gp) + 2, 4, 6); c.chunk(bx, by - 1, max(1, int(bs * gp) - 1), 3, 6)
        back = [(CX - 30, 26, -6), (CX - 8, 40, -9), (CX + 16, 30, -7), (CX + 34, 20, -5)]
        for bx, h, dy in back:                               # 奥の氷柱(小・暗)。ハイライトを白→淡青に
            c.shard(bx, GY + dy, h, 4, gp, 5, 7, 4, lean=(bx - CX) * 0.04)
        front = [(CX - 20, 42, 2), (CX - 2, 62, 3), (CX + 16, 48, 2), (CX + 30, 34, 1)]
        for bx, h, dy in front:                              # 手前の氷柱(大)。face4/edge6/hi3=コントラスト低め
            c.shard(bx, GY + dy, h, 5, gp, 4, 6, 3, lean=(bx - CX) * 0.04)
        c.outline(6)                                         # アウトラインを最暗(7)→中暗(6)に=コントラスト低下
        random.seed(f)                                       # きらめきのみ(靄は無し)
        for _ in range(9):
            c.disk(random.randint(CX - 40, CX + 40), random.randint(GY - 60, GY - 4), 1, 2)
        c.scatter(CX, GY - 8, f - 3, 14, [2, 3, 4], seed=9, spread=2.0, edge=6, rise=2.0, v=(7, 7))
        return c
    step = f - 12
    c.ell_ring(CX, GY, 44 + step * 5, 11, 3, 5)
    c.scatter(CX, GY - 14, step, 28, [2, 3, 4], seed=9, spread=2.9, edge=6, gravity=1.2)
    c.odither(CX, GY - 10 - step * 3, max(6, 18 - step * 4), max(4, 11 - step * 2), 4, dens=0.32, falloff=True)
    c.b[GY + 3:, :] = 0
    return c


# ============================================================ THUNDER
def thunder_D(f):
    c = Canvas(S)
    if f <= 5:  # 雷雲帯電 → 綺麗な主雷撃が降りてくる
        if f <= 2:  # 帯電
            c.odither(CX, 12, 40 - f * 4, 12, 5, dens=0.5, falloff=True)
            random.seed(f)
            for _ in range(3 + f * 2):
                c.disk(random.randint(CX - 30, CX + 30), random.randint(4, 22), 1, 2)
        else:  # 主雷撃が下へ伸びる(整ったジグザグ + 白コア)
            ey = int(24 + (GY - 24) * (f - 2) / 3.0)
            clean_bolt(c, CX, 2, CX, ey, 7, seed=5, jitter=9, glow=4, core=1, branches=2)
            c.disk(CX, ey, 3, 1); c.halo(CX, ey, 4, 13, 3)
        return c
    if f == 6:  # 着弾閃光
        flash_star(c, CX, GY - 6, 48, 46, 2, hi=1, mid=2, halo_c=3, n=26)
        return c
    if f <= 12:  # 電撃バースト: 電球 + 電撃リング + 綺麗な枝雷 + 火花
        p = (f - 7) / 5.0; pe = 1 - (1 - p) ** 2
        c.ell_ring(CX, GY, int(40 + pe * 30), int(12 + pe * 8), 4, 4)
        c.ell_ring(CX, GY, int(24 + pe * 18), int(7 + pe * 5), 3, 3)
        c.halo(CX, GY - 6, 8, int(26 - p * 6), 4)
        c.billow(CX, GY - 6, int(16 - p * 4), [4, 3, 2, 1], phase=f * 1.6, lobes=5, spread=0.5, seed=2)
        for k in range(5):                                   # 整った枝雷(本数を絞り上品に)
            ang = -math.pi + (k + 0.5) * (math.pi / 5)
            ex = CX + math.cos(ang) * (46 + pe * 18); ey = GY - 6 + math.sin(ang) * (28 + pe * 10)
            clean_bolt(c, CX, GY - 6, int(ex), int(ey), 4, seed=f * 7 + k, jitter=5, glow=4, core=1)
        c.b[GY + 3:, :] = 0
        c.scatter(CX, GY - 6, f - 6, 16, [1, 2, 3], seed=8, spread=3.0, rise=0.5)
        return c
    step = f - 12
    if step % 2 == 0:
        c.ell_ring(CX, GY, 42 + step * 4, 9, 3, 4)
        c.scatter(CX, GY - 6, step + 2, 12, [2, 3], seed=8, spread=2.8, rise=0.7)
    return c


# ============================================================ DARK
def dark_D(f):
    c = Canvas(S); ncy = GY - 14
    if f <= 5:  # 虚無球がゆっくり降下
        t = f / 5.0
        x = int(CX + 14 * (1 - t)); y = int(4 + (ncy - 4) * t); r = int(6 + t * 5)
        c.tongue(x, y, -math.pi / 2 + 0.25, r, int(26 - f * 2), r, 5, wob=f, wamp=1.8)
        random.seed(f)
        for _ in range(6):
            c.disk(x + random.randint(-7, 8), y - random.randint(4, 28), 1, random.choice([2, 3, 4]))
        c.halo(x, y, r, int(r * 1.7), 5)
        c.billow(x, y, r, [6, 5, 4, 3, 2, 1], phase=f, lobes=6, spread=0.5, seed=4)
        return c
    if f == 6:  # 呪詛フラッシュ
        flash_star(c, CX, ncy, 44, 40, 3, hi=1, mid=2, halo_c=4)
        return c
    if f <= 12:  # 闇塊爆発: 沸き立つ塊 + 触手 + 回転リング
        p = (f - 7) / 5.0; pe = 1 - (1 - p) ** 2
        big = int(30 + math.sin(min(1, p) * math.pi) * 12); cy = ncy
        c.halo(CX, cy, big * 0.9, big * 1.25, 5)
        c.billow(CX, cy, big, [6, 5, 4, 3, 2, 1], phase=f * 1.1, lobes=8, rise=p * 4, spread=0.55, seed=4)
        c.ell_ring(CX, cy, int(big * 1.15), int(big * 0.7), 3, 5)
        for k in range(9):
            ang = k * (2 * math.pi / 9) + p * 2.6
            c.tongue(CX, cy, ang, big * 0.5, big * 0.72, 4, 5, wob=k + f, wamp=3.6)
            c.tongue(CX, cy, ang, big * 0.5, big * 0.62, 3, 3, wob=k + f, wamp=3.6)
        c.disk(CX, cy, max(3, int(big * 0.26)), 2); c.disk(CX, cy, max(1, int(big * 0.12)), 1)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(42 + pe * 26), int(12 + pe * 8), 4, 6)
        c.scatter(CX, cy, f - 6, 24, [2, 3, 4], seed=5, spread=3.0, gravity=0.4, v=(8, 8))
        return c
    step = f - 12
    c.odither(CX, ncy, max(5, 24 - step * 6), max(4, 17 - step * 5), 5, dens=0.55, falloff=True)
    c.disk(CX, ncy, max(1, 12 - step * 4), 3)
    return c


# ============================================================ HOLY
SWORD_XS = [CX - 44, CX - 30, CX - 16, CX - 2, CX + 12, CX + 26, CX + 40]
SKY_Y = [30, 24, 32, 22, 30, 24, 32]

def magic_circle(c, cx, cy, r, spin):  # 上空の魔法陣(二重リング + 回転する刻印)
    c.ell_ring(cx, cy, r, int(r * 0.34), 2, 2)
    c.ell_ring(cx, cy, int(r * 0.62), int(r * 0.21), 1, 1)
    for k in range(12):
        a = k * (2 * math.pi / 12) + spin
        c.disk(int(cx + math.cos(a) * r), int(cy + math.sin(a) * r * 0.34), 1, 3)

def holy_D(f):  # 上空に魔法陣 → 光の剣が多数生成 → 一斉に落下
    c = Canvas(S)
    if f <= 2:  # 魔法陣が出現・展開
        t = f / 2.0
        magic_circle(c, CX, 18, int(12 + t * 26), f * 0.3)
        return c
    if f <= 5:  # 光の剣が上空に整列して生成(輝きが増す)
        magic_circle(c, CX, 18, 38, f * 0.3)
        gl = min(1.0, (f - 2) / 3.0)
        for i, x in enumerate(SWORD_XS):
            light_sword(c, x, SKY_Y[i], int(6 + 14 * gl))
        random.seed(f)                                       # 陣から降る光粒
        for _ in range(6):
            c.disk(CX + random.randint(-30, 30), random.randint(24, 40), 1, 3)
        return c
    if f <= 12:  # 一斉に落下 → 着弾
        p = (f - 6) / 6.0
        magic_circle(c, CX, 18, 38, f * 0.3) if f <= 8 else None
        pe = 1 - (1 - p) ** 2
        for i, x in enumerate(SWORD_XS):
            prog = min(1.0, p * 1.25 + i * 0.02)
            tipY = int(SKY_Y[i] + (GY - SKY_Y[i]) * prog)
            light_sword(c, x, tipY, 18)
            if tipY >= GY - 3:                               # 着弾: 小フラッシュ + 短い縦光(剣ごと)
                c.disk(x, GY - 2, 3, 2); c.disk(x, GY - 2, 1, 1)
                c.ell_ring(x, GY, int(5 + pe * 5), int(2 + pe * 2), 3, 4)
                c.tongue(x, GY - 3, -math.pi / 2, 2, int(9 * pe), 2, 1)
        c.ell_ring(CX, GY, int(42 + pe * 22), int(13 + pe * 6), 4, 4)  # 地面リング(全体・中央の塊は作らない)
        random.seed(f)
        for _ in range(10):
            c.disk(random.randint(CX - 46, CX + 46), random.randint(GY - 30, GY - 2), 1, 1)
        c.b[GY + 4:, :] = 0
        return c
    step = f - 12  # 余韻: 光粒が舞い上がる
    c.ell_ring(CX, GY, 44 + step * 4, 10, 3, 4)
    c.scatter(CX, GY - 12, step + 1, 22, [1, 2, 3], seed=4, spread=2.7, rise=1.8)
    return c


# ============================================================ NEUTRAL
def neutral_D(f):
    c = Canvas(S)
    if f <= 5:  # 巨岩がゆっくり降下
        t = f / 5.0
        x = int(CX + 14 * (1 - t)); y = int(4 + (GY - 6 - 4) * t); r = int(6 + t * 5)
        c.odither(x, y - r, r, r + 2, 8, dens=0.5, falloff=True)               # 土煙の尾
        c.chunk(x, y, r, 4, 6); c.chunk(x, y - 1, max(1, r - 2), 5, 6)
        c.chunk(x + 2, y + 1, max(1, r - 3), 5, 6); c.disk(x, y + r, 1, 9)
        return c
    if f == 6:  # 着弾フラッシュ + 砂塵
        flash_star(c, CX, GY - 2, 44, 34, 3, hi=1, mid=2, halo_c=3, n=22)
        c.odither(CX, GY - 8, 34, 16, 7, dens=0.5, falloff=True)
        return c
    if f <= 12:  # 多重衝撃波 + 湧き上がる土煙 + 岩片
        p = (f - 7) / 5.0; pe = 1 - (1 - p) ** 2
        dbig = int(22 + pe * 12)
        c.billow(CX, GY - int(dbig * 0.35), dbig, [9, 8, 7, 4], phase=f * 0.9, lobes=9,
                 rise=pe * 5, spread=0.72, seed=6, squash=0.5)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(42 + pe * 42), int(13 + pe * 10), 4, 3)
        c.ell_ring(CX, GY, int(28 + pe * 28), int(8 + pe * 7), 3, 2)
        c.ell_ring(CX, GY, int(16 + pe * 16), int(5 + pe * 4), 2, 1)
        c.scatter(CX, GY - 6, f - 6, 26, [4, 5, 6], seed=7, spread=2.9, edge=9, gravity=1.2, size_seq=[1, 1, 2])
        return c
    step = f - 12
    c.ell_ring(CX, GY, 54 + step * 5, 10, 3, 3)
    c.billow(CX, GY - 12 - step * 3, max(8, 24 - step * 5), [9, 8, 7], phase=f, lobes=7,
             rise=step * 3, spread=0.7, seed=6, squash=0.55)
    c.b[GY + 3:, :] = 0
    return c


# ============================================================ 連撃(combo): 多数を時間差で降らせる多段ヒット
RAMP = [6, 5, 4, 3, 2, 1]            # 暗縁→明中心(load_palette 4属性 共通; 1=最明,7=最暗)
SMOKE2 = [9, 8]                      # ext(pal,[SMOKE_L,SMOKE_D]) の煙(暗→明)
COMBO_SHOTS = [(0, 34), (1, 92), (2, 58), (3, 80), (4, 46), (6, 70), (7, 62)]  # (start_f, tx); tx==62 が本命(大)


def make_combo(fall, burst, smoke, smoke_seed):
    """時間差で複数の飛来体を降らせる共通ドライバ。fall=降下描画, burst=着弾描画(属性別)。"""
    def gen(f):
        c = Canvas(S)
        for mi, (t0, tx) in enumerate(COMBO_SHOTS):
            lf = f - t0
            if lf < 0 or lf > 8:
                continue
            bh = (tx == 62)                                   # 本命ヒット=大きめ
            if lf <= 3:                                       # 降下(右上→着弾点へ)
                t = lf / 3.0; sx = tx + 20
                x = int(sx + (tx - sx) * t); y = int(2 + (GY - 6) * t)
                r = 4 + (2 if bh else 0)
                fall(c, x, y, r, t, tx, mi, f, bh)
            else:                                             # 着弾バースト
                lp = (lf - 4) / 4.0; pe = 1 - (1 - lp) ** 2
                big = int((15 if bh else 9) + pe * (15 if bh else 9))
                cy = GY - int(big * 0.45)
                burst(c, tx, cy, big, lf, lp, pe, mi, f, bh)
        c.b[GY + 3:, :] = 0
        if f >= 13:                                           # 余韻の煙
            step = f - 13
            for sx in (46, 64, 82):
                c.billow(sx, GY - 12 - step * 3, max(6, 14 - step * 3), smoke,
                         phase=f + sx, lobes=5, rise=step * 3, spread=0.7, seed=smoke_seed + sx, squash=0.6)
            c.b[GY + 3:, :] = 0
        return c
    return gen


# ---- ICE 連撃: 氷柱が次々に降り砕ける ----
def ice_fall(c, x, y, r, t, tx, mi, f, bh):
    c.odither(x, y - r - 3, r, r + 3, 4, dens=0.32, falloff=True)      # 冷気の尾
    c.chunk(x, y, r, 4, 6); c.chunk(x, y - 1, max(1, r - 2), 3, 6)     # 氷塊
    c.disk(x, y - 1, max(1, r // 2), 2)                                # ハイライト

def ice_burst(c, tx, cy, big, lf, lp, pe, mi, f, bh):
    if lf == 4:
        c.disk(tx, cy, int(big * 0.6), 2); c.disk(tx, cy, int(big * 0.34), 1)
    c.ell_ring(tx, GY, int((13 if bh else 9) + pe * 13), int(4 + pe * 3), 4, 6)
    c.billow(tx, cy, big, RAMP, phase=f + mi, lobes=5, rise=pe * 2, spread=0.5, seed=mi + 1)
    for k in range(5 if bh else 3):                                    # 砕けた氷片
        ang = -math.pi + (k + 0.5) * (math.pi / (5 if bh else 3))
        ex = int(tx + math.cos(ang) * big * (0.7 + pe * 0.4)); ey = int(cy + math.sin(ang) * big * 0.4)
        c.chunk(ex, ey, max(1, int(3 * pe)), 3, 6); c.disk(ex, ey - 1, 1, 2)
    c.scatter(tx, GY - 4, lf - 4, 12 if bh else 8, [2, 3, 4], seed=mi * 3, spread=2.6, rise=0.4, size_seq=[1, 1, 2])


# ---- THUNDER 連撃: 多点同時多発の落雷 ----
def thunder_fall(c, x, y, r, t, tx, mi, f, bh):
    clean_bolt(c, tx, 2, tx, y, 6, seed=mi * 7 + f, jitter=7, glow=4, core=1, branches=1 if bh else 0)
    c.disk(tx, y, 2 if bh else 1, 1); c.halo(tx, y, 3, 10, 3)

def thunder_burst(c, tx, cy, big, lf, lp, pe, mi, f, bh):
    if lf == 4:
        flash_star(c, tx, GY - 4, int(big * 1.4), 20, 2, hi=1, mid=2, halo_c=3, n=14)
    c.ell_ring(tx, GY, int((14 if bh else 9) + pe * 12), int(4 + pe * 3), 4, 4)
    c.halo(tx, cy, 5, int(14 - lp * 4), 4)
    c.billow(tx, cy, max(6, int(big * 0.8)), RAMP, phase=f * 1.5 + mi, lobes=5, spread=0.5, seed=mi + 2)
    for k in range(4 if bh else 2):                                    # 枝雷
        ang = -math.pi + (k + 0.5) * (math.pi / (4 if bh else 2))
        ex = tx + math.cos(ang) * (big + pe * 12); ey = GY - 6 + math.sin(ang) * (big * 0.5 + pe * 6)
        clean_bolt(c, tx, GY - 6, int(ex), int(ey), 4, seed=f * 5 + mi * 3 + k, jitter=4, glow=4, core=1)
    c.scatter(tx, GY - 5, lf - 4, 12 if bh else 7, [1, 2, 3], seed=mi * 4, spread=3.0, rise=0.5)


# ---- DARK 連撃: 虚無球が次々に落ちて弾ける ----
def dark_fall(c, x, y, r, t, tx, mi, f, bh):
    c.tongue(x, y, -math.pi / 2 + 0.2, r, int(18 - t * 8), r, 5, wob=mi + f, wamp=1.6)
    c.halo(x, y, r, int(r * 1.6), 5)
    c.billow(x, y, r, RAMP, phase=f + mi, lobes=6, spread=0.5, seed=mi + 3)

def dark_burst(c, tx, cy, big, lf, lp, pe, mi, f, bh):
    if lf == 4:
        flash_star(c, tx, cy, int(big * 1.3), 18, 3, hi=1, mid=2, halo_c=4, n=14)
    c.halo(tx, cy, big * 0.8, big * 1.15, 5)
    c.billow(tx, cy, big, RAMP, phase=f * 1.1 + mi, lobes=7, rise=pe * 3, spread=0.55, seed=mi + 3)
    for k in range(6 if bh else 4):                                    # 触手
        ang = k * (2 * math.pi / (6 if bh else 4)) + lp * 2.2
        c.tongue(tx, cy, ang, big * 0.5, big * 0.7, 4, 5, wob=k + f, wamp=3.0)
    c.disk(tx, cy, max(2, int(big * 0.24)), 2); c.disk(tx, cy, max(1, int(big * 0.11)), 1)
    c.ell_ring(tx, GY, int((13 if bh else 9) + pe * 12), int(4 + pe * 3), 3, 6)
    c.scatter(tx, cy, lf - 4, 14 if bh else 8, [2, 3, 4], seed=mi * 3, spread=2.8, gravity=0.4)


# ---- HOLY 連撃: 光の剣が次々に振り下ろされる ----
def holy_fall(c, x, y, r, t, tx, mi, f, bh):
    light_sword(c, tx, y, int(14 + (6 if bh else 0)))

def holy_burst(c, tx, cy, big, lf, lp, pe, mi, f, bh):
    if lf == 4:
        c.disk(tx, GY - 2, int(big * 0.5), 2); c.disk(tx, GY - 2, int(big * 0.28), 1)
    c.tongue(tx, GY - 3, -math.pi / 2, 3, int((10 if bh else 7) * (1 - lp)), 2, 1)   # 縦光
    c.ell_ring(tx, GY, int((12 if bh else 8) + pe * 12), int(4 + pe * 3), 3, 4)
    c.halo(tx, GY - 4, 4, int(12 - lp * 4), 3)
    c.scatter(tx, GY - 4, lf - 4, 12 if bh else 7, [1, 2, 3], seed=mi * 3, spread=2.6, rise=1.0)


# ---- NEUTRAL 連撃: 岩が雨あられと降り砕ける ----
def neutral_fall(c, x, y, r, t, tx, mi, f, bh):
    c.odither(x, y - r - 3, r, r + 3, 7, dens=0.4, falloff=True)       # 土煙の尾(明smoke=見える)
    c.chunk(x, y, r + 1, 5, 6); c.chunk(x, y - 1, max(1, r - 1), 4, 6) # 岩(下地ROCK_M・上面ROCK_L)
    c.disk(x, y - 1, 1, 2)                                             # ハイライト

def neutral_burst(c, tx, cy, big, lf, lp, pe, mi, f, bh):
    if lf == 4:
        c.odither(tx, GY - 6, int(big * 1.3), int(big * 0.8), 7, dens=0.5, falloff=True)
    c.billow(tx, GY - int(big * 0.35), big, [8, 7, 4, 3], phase=f + mi, lobes=7, rise=pe * 4, spread=0.66, seed=mi + 6, squash=0.5)  # 湧く土煙(smoke→rock→gold)
    c.ell_ring(tx, GY, int((14 if bh else 9) + pe * 18), int(4 + pe * 4), 4, 3)  # 多重衝撃波(明)
    c.ell_ring(tx, GY, int((9 if bh else 6) + pe * 10), int(3 + pe * 2), 3, 2)
    c.scatter(tx, GY - 6, lf - 4, 14 if bh else 9, [4, 5, 6], seed=mi * 5, spread=2.8, edge=6, gravity=1.3, size_seq=[1, 1, 2])


PAL = {
    'ice': ext(load_palette('ice'), [SMOKE_L, SMOKE_D]),
    'thunder': ext(load_palette('thunder'), [SMOKE_L, SMOKE_D]),
    'dark': ext(load_palette('dark'), [SMOKE_L, SMOKE_D]),
    'holy': ext(load_palette('holy'), [SMOKE_L, SMOKE_D]),
    'neutral': NEUTRAL_PAL,
}
METEOR_FN = {'ice': ice_D, 'thunder': thunder_D, 'dark': dark_D, 'holy': holy_D, 'neutral': neutral_D}
COMBO_FN = {
    'ice': make_combo(ice_fall, ice_burst, SMOKE2, 90),
    'thunder': make_combo(thunder_fall, thunder_burst, SMOKE2, 91),
    'dark': make_combo(dark_fall, dark_burst, SMOKE2, 92),
    'holy': make_combo(holy_fall, holy_burst, SMOKE2, 93),
    'neutral': make_combo(neutral_fall, neutral_burst, [8, 7], 94),
}

ASSETS = os.path.join('..', '..', 'assets', 'effects')

if __name__ == '__main__':
    do_emit = '--no-emit' not in sys.argv           # 既定でassets/effectsへ出力(FX Labで即確認)
    only = [a for a in sys.argv[1:] if not a.startswith('--')]  # 属性を絞れる(省略で全5属性)
    import shutil
    for el in (only or ['ice', 'thunder', 'dark', 'holy', 'neutral']):
        for kind, table in (('meteor', METEOR_FN), ('combo', COMBO_FN)):
            key = 'ult_' + el + '_' + kind
            build(key, table[el], PAL[el], S=S, nf=NF, block=BLOCK, outdir='out', gif_ms=115)
            print('built ' + key)
            if do_emit and os.path.isdir(ASSETS):
                shutil.copy(os.path.join('out', key + '_sheet.png'), os.path.join(ASSETS, key + '_sheet.png'))
                print('  emitted -> assets/effects/' + key + '_sheet.png')
